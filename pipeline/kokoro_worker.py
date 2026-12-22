"""Kokoro voice, run as a separate program under .venv312 (Kokoro needs Python 3.12; the main .venv is 3.14).

voice.py starts it like this:  .venv312\\Scripts\\python.exe -I pipeline\\kokoro_worker.py job.json
job.json: {"text", "voice", "speed", "lang_code", "wav", "words"}. It writes a 24 kHz mono wav to "wav"
and the word list [{"text","start","end"}] (seconds) to "words". Nothing from pipeline/ is imported here,
and kokoro is imported only inside main(), so the 3.14 tests can import kokoro_words().
"""
import json
import sys
import unicodedata
import wave

KOKORO_HZ = 24000


def _has_word(text):
    """True if the token has a letter or digit (same test as voice._key: punctuation tokens are dropped)."""
    t = unicodedata.normalize("NFKD", text)
    return any(c.isalnum() and not unicodedata.combining(c) for c in t)


def kokoro_words(chunks):
    """Raw word events from Kokoro chunks [(tokens, seconds)]: token times restart in every chunk. Punctuation
    tokens are dropped; a word without a time takes the end of the word before it."""
    words, offset, last = [], 0.0, 0.0
    for tokens, seconds in chunks:
        for t in tokens:
            if not _has_word(t.text):
                continue
            start = last if t.start_ts is None else offset + t.start_ts
            last = max(start, start if t.end_ts is None else offset + t.end_ts)
            words.append({"text": t.text, "start": start, "end": last})
        offset += seconds
    return words


def main(job_path):
    import numpy as np
    from kokoro import KPipeline
    with open(job_path, encoding="utf-8") as f:
        job = json.load(f)
    pipe = KPipeline(lang_code=job["lang_code"], repo_id="hexgrad/Kokoro-82M")
    chunks, audio = [], []
    for r in pipe(job["text"], voice=job["voice"], speed=float(job["speed"])):
        samples = r.audio.numpy()
        audio.append(samples)
        chunks.append((r.tokens, len(samples) / KOKORO_HZ))
    if not audio:
        raise RuntimeError("Kokoro returned no audio")
    pcm = (np.clip(np.concatenate(audio), -1, 1) * 32767).astype("<i2")
    with wave.open(job["wav"], "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(KOKORO_HZ)
        w.writeframes(pcm.tobytes())
    words = kokoro_words(chunks)
    if not words:
        raise RuntimeError("Kokoro returned no word timings")
    with open(job["words"], "w", encoding="utf-8") as f:
        json.dump(words, f)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
