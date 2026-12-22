"""Narration + exact word timings.

make_voice() turns script text into voice.mp3 and words.json. The engine is the "tts_provider"
setting: Edge TTS (online, the default) or Kokoro (see below).
Word times come from the engine's own word events (no Whisper). Edge's word text
has no punctuation, so align_words() maps Edge's words back onto the script's own
whitespace-separated tokens (which keep their punctuation, for captions).

Kokoro (free, runs on this computer): set "tts_provider: kokoro" in the writer: section of
settings.yaml. Kokoro needs Python 3.12, so it runs as a separate program under .venv312
(pipeline/kokoro_worker.py). If Kokoro fails for any reason, a warning is printed and the Edge
voice is made instead; the stats say which one was used ("provider_used").

Polish (off by default, "polish: true" turns it on): adds a slightly uneven extra pause at each
sentence end (word times move with it), then a gain to the target loudness, EQ, compression,
loudness to -16 LUFS with a peak limiter, and last a very quiet room tone. With polish off, Edge output
is exactly what it was before.

To add another TTS engine: write a function that writes the mp3 and returns a list of
{"text", "start", "end"} dicts (seconds), like edge_synthesize() and kokoro_synthesize(); add its
name to TTS_PROVIDERS (the allowed "tts_provider" values, checked by writer.write() and make_voice(),
and the CLI's --provider choices); and add a branch for it in make_voice(), next to the Kokoro one.
Alignment, polish and measuring are shared.

CLI:  python -m pipeline.voice <folder> [--provider kokoro|edge] [--polish]
It refuses a folder that already has voice.stats.json (the writer manages that voice and would
keep the old stats); use a scratch folder, or delete voice.stats.json and run the writer.
"""
import array
import asyncio
import hashlib
import json
import math
import random
import re
import subprocess
import sys
import tempfile
import time
import unicodedata
import wave
from pathlib import Path

from . import audio_util

DEFAULT_VOICE = "en-US-AndrewNeural"
DEFAULT_RATE = "+12%"
ATTEMPTS = 3
REPO = Path(__file__).resolve().parents[1]
KOKORO_TIMEOUT = 600                # seconds; the first run loads torch and may download the voice file
POLISH_HZ = 48000
MP3_BITRATE = "128k"

# Voice settings. writer.DEFAULTS includes these, and settings.yaml (writer: section) can change them.
SETTINGS = {
    "tts_provider": "edge",         # edge (online, default) or kokoro (on this computer, needs .venv312)
    "kokoro_voice": "bm_fable",     # British; am_michael is the American alternative
    "kokoro_speed": 1.0,            # 1.0 = normal speed
    "kokoro_python": ".venv312/Scripts/python.exe",   # relative to the repo folder
    "polish": False,                # off: the voice is used exactly as the engine made it
    "pause_min": 0.15,              # seconds of extra silence at a sentence end (a random length between these)
    "pause_max": 0.45,
    "eq_highpass_hz": 80.0,         # removes rumble below this
    "eq_cut_hz": 300.0,             # gentle cut of boxy low-mids
    "eq_cut_db": -2.0,
    "eq_cut_q": 1.0,
    "eq_presence_hz": 4000.0,       # gentle lift for clarity
    "eq_presence_db": 2.0,
    "eq_presence_q": 1.0,
    "comp_threshold_db": -10.0,     # compressor: only parts louder than this are turned down (light: the loud syllables)
    "comp_ratio": 2.0,
    "comp_attack_ms": 3.0,
    "comp_release_ms": 60.0,
    "comp_makeup_db": 2.0,
    "room_tone_db": -65.0,          # very quiet soft noise under the finished voice, so pauses are not dead silent: its RMS level in dBFS before the mp3 encode (about 1 to 4 dB lower in the finished mp3's pauses)
    "room_tone_lowpass_hz": 1000.0, # the room tone keeps only sound below this (a soft hush, no hiss)
    "polish_lufs": -16.0,           # loudness target (also the level the voice is brought to before the compressor)
    "polish_true_peak": -1.5,       # peak ceiling, dBTP
    "polish_limit_db": -2.0,    # limiter ceiling for the loudest moments, dB; under polish_true_peak to leave room
    "polish_limit_attack_ms": 0.5,  # limiter: fast, so it only touches the short peaks
    "polish_limit_release_ms": 3.0,
}
POLISH_KEYS = [k for k in SETTINGS if k == "polish" or k.startswith(("pause_", "eq_", "comp_", "room_", "polish_"))]


class AlignmentError(ValueError):
    """The engine's words could not be matched to the script's words."""


# ---------------------------------------------------------------- alignment

def _key(text):
    """Letters and digits only, lowercase, accents removed. Punctuation vanishes."""
    t = unicodedata.normalize("NFKD", text)
    return "".join(c for c in t.lower() if c.isalnum() and not unicodedata.combining(c))


def _script_tokens(script_text):
    """Whitespace tokens as [text, key]. Pure-punctuation tokens join a neighbour."""
    out = []
    pending_prefix = ""
    for tok in script_text.split():
        k = _key(tok)
        if k:
            out.append([pending_prefix + tok, k])
            pending_prefix = ""
        elif out:
            out[-1][0] += " " + tok          # "nothing" + "—"  ->  "nothing —"
        else:
            pending_prefix += tok + " "      # script starts with a symbol
    return out


def _context(items, idx, label):
    lo, hi = max(0, idx - 4), min(len(items), idx + 5)
    parts = [("[[" + items[n] + "]]") if n == idx else items[n] for n in range(lo, hi)]
    return f"  {label}: " + " ".join(parts)


def align_words(script_text, edge_words):
    """Return [{"text","start","end"}] with script text and engine timings.

    edge_words: list of {"text", "start", "end"} in seconds, spoken order.
    One script token may be several Edge words ("two-thirds" -> "two","thirds") and
    one Edge word may cover several script tokens; both are handled. Anything else
    raises AlignmentError showing both sequences near the problem.
    """
    toks = _script_tokens(script_text)
    edge = [dict(w, key=_key(w["text"])) for w in edge_words]
    edge = [w for w in edge if w["key"]]     # Edge sometimes emits bare punctuation
    out = []
    i = j = 0

    def fail(why):
        raise AlignmentError(
            f"Cannot align script to engine words ({why}).\n"
            + _context([t[0] for t in toks], min(i, len(toks) - 1), "script")
            + "\n"
            + _context([w["text"] for w in edge], min(j, max(len(edge) - 1, 0)), "voice ")
        )

    while i < len(toks):
        if j >= len(edge):
            fail("engine ran out of words")
        text, tk = toks[i]
        ek = edge[j]["key"]
        if tk == ek:
            out.append({"text": text, "start": edge[j]["start"], "end": edge[j]["end"]})
            i += 1
            j += 1
        elif tk.startswith(ek):                      # token = several Edge words
            acc, jj = ek, j + 1
            while acc != tk:
                if jj >= len(edge) or not tk.startswith(acc + edge[jj]["key"]):
                    fail("script word does not match the engine words")
                acc += edge[jj]["key"]
                jj += 1
            out.append({"text": text, "start": edge[j]["start"], "end": edge[jj - 1]["end"]})
            i += 1
            j = jj
        elif ek.startswith(tk):                      # Edge word = several tokens
            group, acc, ii = [toks[i]], tk, i + 1
            while acc != ek:
                if ii >= len(toks) or not ek.startswith(acc + toks[ii][1]):
                    fail("engine word does not match the script words")
                acc += toks[ii][1]
                group.append(toks[ii])
                ii += 1
            total = sum(len(g[1]) for g in group)
            t0, span = edge[j]["start"], edge[j]["end"] - edge[j]["start"]
            done = 0
            for g in group:
                a = t0 + span * done / total
                done += len(g[1])
                out.append({"text": g[0], "start": a, "end": t0 + span * done / total})
            i = ii
            j += 1
        else:
            fail("words differ")
    if j < len(edge):
        fail("engine has extra words after the script ended")
    return [{"text": w["text"], "start": round(w["start"], 3), "end": round(w["end"], 3)}
            for w in out]


# ---------------------------------------------------------------- providers

async def _edge_stream(text, voice, rate, mp3_path):
    import edge_tts
    comm = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(mp3_path, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7          # 100-ns units -> seconds
                words.append({"text": chunk["text"], "start": start,
                              "end": start + chunk["duration"] / 1e7})
    return words


def edge_synthesize(text, voice, rate, mp3_path):
    """Edge TTS: write mp3_path, return raw word events [{"text","start","end"}]."""
    words = asyncio.run(_edge_stream(text, voice, rate, str(mp3_path)))
    if not words:
        raise RuntimeError("Edge returned no word timings")
    return words


def kokoro_synthesize(text, voice, speed, mp3_path, settings):
    """Kokoro, run under .venv312 by pipeline/kokoro_worker.py: write mp3_path, return raw word events."""
    python = REPO / settings.get("kokoro_python", SETTINGS["kokoro_python"])
    with tempfile.TemporaryDirectory() as tmp:
        job = {"text": text, "voice": voice, "speed": float(speed), "lang_code": voice[0],   # 'b' British, 'a' American
               "wav": str(Path(tmp) / "kokoro.wav"), "words": str(Path(tmp) / "words.json")}
        (Path(tmp) / "job.json").write_text(json.dumps(job), encoding="utf-8")
        # -I: without it Python puts pipeline/ first on the path, and pipeline/queue.py hides the real queue module
        p = subprocess.run([str(python), "-I", str(REPO / "pipeline" / "kokoro_worker.py"), str(Path(tmp) / "job.json")],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=KOKORO_TIMEOUT)
        if p.returncode != 0:
            tail = "\n".join(p.stderr.strip().splitlines()[-3:])
            raise RuntimeError(f"Kokoro worker failed ({p.returncode}): {tail}")
        audio_util.run([audio_util.ffmpeg_bin(), "-y", "-v", "error", "-i", job["wav"],
                        "-b:a", MP3_BITRATE, str(mp3_path)])
        return json.loads(Path(job["words"]).read_text(encoding="utf-8"))


TTS_PROVIDERS = ("edge", "kokoro")              # every allowed "tts_provider" setting


def _with_retries(fn, *args):
    last = None
    for attempt in range(ATTEMPTS):
        try:
            return fn(*args)
        except Exception as e:                      # network errors come in many types
            last = e
            if attempt < ATTEMPTS - 1:
                time.sleep(2 ** attempt)            # 1 s, then 2 s
    raise RuntimeError(f"TTS failed after {ATTEMPTS} attempts: {last}") from last


# ---------------------------------------------------------------- main API

def word_stats(words, duration):
    speech = words[-1]["end"] - words[0]["start"] if words else 0
    gaps = [b["start"] - a["end"] for a, b in zip(words, words[1:])]
    return {
        "duration": round(duration, 3),
        "word_count": len(words),
        "words_per_second": round(len(words) / speech, 2) if speech > 0 else 0,
        "longest_pause": round(max(gaps), 3) if gaps else 0,
    }


# Common abbreviations end in "." but do not end a sentence ("U.S. scientists", "Dr. Lee"). The script
# prompt asks for none ("US", "Doctor"); a real sentence that ends in one joins the next sentence.
# Here (not in writer) because writer imports this module; writer uses these same names.
ABBREVIATIONS = {"u.s.", "u.k.", "dr.", "mr.", "mrs.", "ms.", "st.", "prof.", "e.g.", "i.e.", "etc.", "vs."}


def sentences(words):
    """Group words.json entries into sentences (lists of words). Captions, storyboard and the polish
    pauses all use this, so they agree on where a sentence ends."""
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        if w["text"].lower() in ABBREVIATIONS or re.fullmatch(r"(?:[A-Za-z]\.){2,}", w["text"]):
            continue
        if not re.search(r"[.!?…][\"')\]}”’»]*$", w["text"]):
            continue
        # "wait... the coast" goes on; an ellipsis ends a sentence only before a capital letter
        nxt = words[i + 1]["text"].lstrip("\"'([{“‘«") if i + 1 < len(words) else ""
        if re.search(r"(\.\.\.|…)[\"')\]}”’»]*$", w["text"]) and nxt and not nxt[:1].isupper():
            continue
        out.append(cur)
        cur = []
    if cur:
        out.append(cur)
    return out


def pause_plan(words, script_text, pause_min, pause_max):
    """Extra silence at each sentence end except the last: returns ([(cut_seconds, pause_seconds)], moved words).
    Sentence ends are the ones sentences() finds. A cut sits midway between the sentence's last word and the
    next word. Lengths are random between pause_min and pause_max, but the same every time for the same
    script (seeded from its text)."""
    ends, n = set(), 0
    for sent in sentences(words)[:-1]:
        n += len(sent)
        ends.add(n - 1)                             # index of the sentence's last word
    rng = random.Random(hashlib.sha256(script_text.encode("utf-8")).hexdigest())
    cuts, moved, added = [], [], 0.0
    for i, w in enumerate(words):
        moved.append({**w, "start": round(w["start"] + added, 3), "end": round(w["end"] + added, 3)})
        if i in ends:
            pause = round(rng.uniform(float(pause_min), float(pause_max)) * POLISH_HZ) / POLISH_HZ   # whole samples
            cuts.append(((w["end"] + words[i + 1]["start"]) / 2, pause))
            added += pause
    return cuts, moved


def _insert_silence(src_wav, dst_wav, cuts):
    """Mono 16-bit wav: add silence at each cut, with a 10 ms fade on both sides so the joins do not click."""
    with wave.open(str(src_wav), "rb") as r:
        params, pcm = r.getparams(), array.array("h", r.readframes(r.getnframes()))
    fade = params.framerate // 100
    out, pos = array.array("h"), 0
    for cut, pause in cuts:
        at = min(round(cut * params.framerate), len(pcm))
        for i in range(max(pos, at - fade), min(len(pcm), at + fade)):
            pcm[i] = int(pcm[i] * min(1.0, abs(i - at) / fade))
        out += pcm[pos:at] + array.array("h", bytes(2 * round(pause * params.framerate)))
        pos = at
    out += pcm[pos:]
    with wave.open(str(dst_wav), "wb") as w:
        w.setparams(params)
        w.writeframes(out.tobytes())


def polish(mp3, words, script_text, s):
    """Pauses, gain to the target, EQ, compression, loudness with a peak limiter, then room tone.
    Rewrites mp3; returns the words with moved times. If the loudness cannot be measured (audio under
    about 0.4 s reads as -inf), prints a warning and returns the words unchanged with the mp3 untouched."""
    original = words
    cuts, words = pause_plan(words, script_text, s["pause_min"], s["pause_max"])
    lin = lambda db: 10 ** (float(db) / 20)                      # ffmpeg wants these as plain gain factors
    seed = int(hashlib.sha256(script_text.encode("utf-8")).hexdigest()[:8], 16)
    chain = (f"highpass=f={s['eq_highpass_hz']},"
             f"equalizer=f={s['eq_cut_hz']}:t=q:w={s['eq_cut_q']}:g={s['eq_cut_db']},"
             f"equalizer=f={s['eq_presence_hz']}:t=q:w={s['eq_presence_q']}:g={s['eq_presence_db']},"
             f"acompressor=threshold={lin(s['comp_threshold_db'])}:ratio={s['comp_ratio']}"
             f":attack={s['comp_attack_ms']}:release={s['comp_release_ms']}:makeup={lin(s['comp_makeup_db'])}")
    # Room tone: pink noise without the rumble the voice EQ also removes (so its level is steady over short
    # stretches) and without hiss. Pink noise and the filters leave it much quieter than its amplitude (about
    # 20 dB at the defaults), so 10 s of it are measured and a gain sets its RMS level to room_tone_db.
    room = (f"anoisesrc=color=pink:amplitude=0.1:sample_rate={POLISH_HZ}:seed={seed},"
            f"highpass=f={s['eq_highpass_hz']},lowpass=f={s['room_tone_lowpass_hz']}")
    ff = audio_util.ffmpeg_bin()
    _, err = audio_util.run([ff, "-hide_banner", "-nostats", "-f", "lavfi", "-i", room, "-t", "10", "-af",
                             "astats=measure_overall=RMS_level:measure_perchannel=none", "-f", "null", "-"])
    room += f",volume={float(s['room_tone_db']) - float(re.search(r'RMS level dB: (-?[\d.]+)', err).group(1)):.2f}dB"
    with tempfile.TemporaryDirectory() as tmp:
        raw, paused, pre = (Path(tmp) / n for n in ("raw.wav", "paused.wav", "pre.wav"))
        audio_util.run([ff, "-y", "-v", "error", "-i", str(mp3), "-ac", "1", "-ar", str(POLISH_HZ),
                        "-c:a", "pcm_s16le", str(raw)])
        _insert_silence(raw, paused, cuts)
        # Engines differ in loudness (raw Kokoro is much quieter than Edge), so a plain gain first brings the
        # voice to the target loudness: the compressor then works the same on every engine. Float, so no clipping.
        target = float(s["polish_lufs"])
        level = audio_util.measure(paused)["lufs"]
        if not math.isfinite(level):            # an infinite gain would turn the voice into a full-scale square wave
            print(f"WARNING: polish skipped: the voice's loudness reads as {level} LUFS (too short to measure); "
                  "the unpolished voice is kept", file=sys.stderr)
            return original
        gain = target - level
        audio_util.run([ff, "-y", "-v", "error", "-i", str(paused), "-af",
                        f"aformat=sample_fmts=flt,volume={gain:.2f}dB,{chain}", "-c:a", "pcm_f32le", str(pre)])
        # One plain gain sets the final loudness, and a limiter holds the few loudest moments under
        # polish_limit_db so the peaks stay under polish_true_peak (loudnorm's uneven adaptive mode is not used).
        # The room tone is mixed in after both, so its level is room_tone_db whatever the engine.
        # The limiter and the mp3 encoder each change the loudness a little: measure the mp3, correct the gain, again.
        # The mp3's true peaks land a little differently from run to run (measured with a plain 48 kHz limiter:
        # -1.67 to -1.34 dBTP for the same script), so if they go over polish_true_peak the ceiling is lowered by that much.
        level = audio_util.measure(pre)["lufs"]
        if not math.isfinite(level):
            print(f"WARNING: polish skipped: the processed voice's loudness reads as {level} LUFS; "
                  "the unpolished voice is kept", file=sys.stderr)
            return original
        lift, ceiling = 0.0, float(s["polish_limit_db"])
        for _ in range(6):
            lift += target - level
            audio_util.run([ff, "-y", "-v", "error", "-i", str(pre), "-filter_complex",
                            f"[0:a]volume={lift:.2f}dB,aresample={4 * POLISH_HZ},alimiter=limit={lin(ceiling)}"
                            f":attack={s['polish_limit_attack_ms']}:release={s['polish_limit_release_ms']}:level=0:latency=1,"
                            f"aresample={POLISH_HZ}[v];"     # 4x rate: the limiter also catches peaks between samples
                            f"{room}[n];[v][n]amix=inputs=2:duration=first:normalize=0",
                            "-b:a", MP3_BITRATE, str(mp3)])     # level=0: no auto gain; latency=1: no time shift
            got = audio_util.measure(mp3)
            level = got["lufs"]
            over = got["true_peak"] - float(s["polish_true_peak"])
            if abs(target - level) <= 0.1 and over <= 0:
                break
            if over > 0:
                ceiling -= over + 0.1
        if abs(target - level) > 0.5 or got["true_peak"] > float(s["polish_true_peak"]):
            print(f"WARNING: the polished voice is {level} LUFS with peaks at {got['true_peak']} dBTP "
                  f"(asked: {target} LUFS, peaks at most {s['polish_true_peak']})", file=sys.stderr)
    return words


def check_provider(settings):
    """A typo in tts_provider must not quietly give the Edge voice: raise a clear ValueError."""
    p = settings.get("tts_provider", SETTINGS["tts_provider"])
    if p not in TTS_PROVIDERS:
        raise ValueError(f"tts_provider is {p!r}; it must be one of: {', '.join(TTS_PROVIDERS)}")


def make_voice(script_text, out_dir, voice=DEFAULT_VOICE, rate=DEFAULT_RATE, settings=None):
    """Write voice.mp3 and words.json into out_dir. Return the stats dict (with "provider_used").
    voice and rate are the Edge voice and rate. settings (writer settings) may choose Kokoro and polish."""
    s = {**SETTINGS, **(settings or {})}
    check_provider(s)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    script_text = re.sub(r"\s+", " ", script_text).strip()
    if not script_text:
        raise ValueError("script is empty")
    mp3 = out_dir / "voice.mp3"
    used, reason, words = "edge", None, None
    if s["tts_provider"] == "kokoro":
        try:                                     # one try only: a local engine does not get better by waiting
            raw = kokoro_synthesize(script_text, s["kokoro_voice"], s["kokoro_speed"], mp3, s)
            words = align_words(script_text, raw)
            used = "kokoro"
        except Exception as e:
            reason = " ".join(f"{type(e).__name__}: {e}".split())[:500]     # one line, for review.md
            print(f"WARNING: Kokoro failed, using the Edge voice instead. {reason}", file=sys.stderr)
    if words is None:
        raw = _with_retries(edge_synthesize, script_text, voice, rate, mp3)
        words = align_words(script_text, raw)       # raises AlignmentError, never guesses
    if s["polish"]:
        words = polish(mp3, words, script_text, s)   # before measuring, so the length check sees the final file
    (out_dir / "words.json").write_text(json.dumps(words, ensure_ascii=False, indent=1),
                                        encoding="utf-8")
    stats = word_stats(words, audio_util.probe_duration(mp3))
    stats["provider_used"] = used
    if reason:
        stats["fallback_reason"] = reason
    return stats


def main(argv):
    import argparse
    ap = argparse.ArgumentParser(prog="python -m pipeline.voice")
    ap.add_argument("folder")
    ap.add_argument("--provider", choices=list(TTS_PROVIDERS))
    ap.add_argument("--polish", action="store_true")
    a = ap.parse_args(argv)
    from . import writer                        # settings live in writer (settings.yaml, writer: section)
    settings = writer.load_settings()
    if a.provider:
        settings["tts_provider"] = a.provider
    if a.polish:
        settings["polish"] = True
    folder = Path(a.folder)
    script = folder / "script.txt"
    if not script.exists():
        print(f"missing {script}")
        return 2
    if (folder / "voice.stats.json").exists():
        print(f"{folder} already has voice.stats.json, so the writer manages its voice and this command "
              "would leave the saved stats out of step with voice.mp3 and words.json. Nothing was written. "
              "To re-voice it: delete voice.stats.json and run the writer. Or use a scratch folder.")
        return 2
    stats = make_voice(script.read_text(encoding="utf-8"), folder, voice=settings["voice"],
                       rate=settings["rate"], settings=settings)
    print(json.dumps(stats, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
