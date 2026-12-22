from types import SimpleNamespace

import pytest

from pipeline import voice, writer
from pipeline.kokoro_worker import kokoro_words


def tok(text, start, end):
    return SimpleNamespace(text=text, start_ts=start, end_ts=end)


def test_kokoro_words_offset_by_chunk_drop_punctuation_and_fill_missing_times():
    chunks = [([tok("Warm", 0.3, 0.6), tok(",", 0.6, 0.7), tok("air", None, None)], 2.0),
              ([tok("rises", 0.2, 0.9), tok(".", 0.9, 1.0)], 1.5)]
    words = kokoro_words(chunks)
    assert [w["text"] for w in words] == ["Warm", "air", "rises"]
    assert words[1]["start"] == words[1]["end"] == 0.6
    assert (words[2]["start"], words[2]["end"]) == (2.2, 2.9)
    assert [w["text"] for w in voice.align_words("Warm, air rises.", words)] == ["Warm,", "air", "rises."]


WORDS = [{"text": "Ice", "start": 0.1, "end": 0.4}, {"text": "melts.", "start": 0.5, "end": 0.9},
         {"text": "Why?", "start": 1.1, "end": 1.4}, {"text": "Salt!", "start": 1.6, "end": 2.0},
         {"text": "Done.", "start": 2.2, "end": 2.6}]


def test_pauses_go_midway_at_sentence_ends_and_move_later_words_exactly():
    cuts, moved = voice.pause_plan(WORDS, "script text", 0.15, 0.45)
    assert [round(c, 3) for c, _ in cuts] == [1.0, 1.5, 2.1]       # not after the last sentence
    assert all(0.15 <= p <= 0.45 for _, p in cuts)
    added = [0, 0, cuts[0][1], cuts[0][1] + cuts[1][1], cuts[0][1] + cuts[1][1] + cuts[2][1]]
    for w, m, a in zip(WORDS, moved, added):
        assert abs(m["start"] - (w["start"] + a)) < 0.0006 and abs(m["end"] - (w["end"] + a)) < 0.0006
        assert m["text"] == w["text"]
    assert voice.pause_plan(WORDS, "script text", 0.15, 0.45) == (cuts, moved)    # same script, same pauses
    assert voice.pause_plan(WORDS, "other text", 0.15, 0.45)[0] != cuts


def test_pauses_skip_abbreviations_and_a_mid_sentence_ellipsis_like_the_captions():
    text = "Dr. Smith said wait... the U.S. coast is cold. Yes."
    words = [{"text": t, "start": i * 0.4, "end": i * 0.4 + 0.3} for i, t in enumerate(text.split())]
    cuts, _ = voice.pause_plan(words, text, 0.15, 0.45)
    assert [round(c, 3) for c, _ in cuts] == [3.55]                 # only after "cold." (ends 3.5, "Yes." starts 3.6)
    assert [len(s) for s in writer.sentences(words)] == [9, 1]      # the captions split it the same way
    assert writer.script_sentences("He waited... Then it fell.") == ["He waited...", "Then it fell."]


def test_polish_is_skipped_when_the_loudness_cannot_be_measured(tmp_path, monkeypatch, capsys):
    mp3 = tmp_path / "v.mp3"
    for levels in ([{"lufs": float("-inf")}], [{"lufs": -28.0}, {"lufs": float("-inf")}]):   # paused, or after the compressor
        mp3.write_bytes(b"original")
        cmds, it = [], iter(levels)
        monkeypatch.setattr(voice.audio_util, "run", lambda cmd: cmds.append(" ".join(map(str, cmd))) or ("", "RMS level dB: -40.0"))
        monkeypatch.setattr(voice, "_insert_silence", lambda *a: None)
        monkeypatch.setattr(voice.audio_util, "measure", lambda p: next(it))
        assert voice.polish(mp3, WORDS, "script text", dict(voice.SETTINGS)) == WORDS    # times not moved
        assert mp3.read_bytes() == b"original" and not any("inf" in c for c in cmds)
        assert "polish skipped" in capsys.readouterr().err


def test_silence_is_inserted_at_the_cut_with_soft_edges(tmp_path):
    import array, wave
    src, dst = tmp_path / "a.wav", tmp_path / "b.wav"
    with wave.open(str(src), "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(1000)
        w.writeframes(array.array("h", [1000] * 100).tobytes())
    voice._insert_silence(src, dst, [(0.05, 0.02)])                 # 20 silent samples at sample 50
    with wave.open(str(dst), "rb") as r:
        pcm = array.array("h", r.readframes(r.getnframes()))
    assert len(pcm) == 120 and set(pcm[50:70]) == {0}
    assert pcm[0] == 1000 and pcm[45] == 500 and pcm[75] == 500 and pcm[119] == 1000


def test_polish_lowers_the_limiter_ceiling_when_the_mp3_peaks_go_over(tmp_path, monkeypatch):
    cmds = []
    monkeypatch.setattr(voice.audio_util, "run", lambda cmd: cmds.append(" ".join(map(str, cmd))) or ("", "RMS level dB: -40.0"))
    monkeypatch.setattr(voice, "_insert_silence", lambda *a: None)
    levels = iter([{"lufs": -28.0}, {"lufs": -18.0},                       # paused, then after the compressor
                   {"lufs": -16.0, "true_peak": -1.2}, {"lufs": -16.0, "true_peak": -1.6}])   # the two mp3s
    monkeypatch.setattr(voice.audio_util, "measure", lambda p: next(levels))
    voice.polish(tmp_path / "v.mp3", WORDS, "script text", dict(voice.SETTINGS))
    limits = [float(c.split("alimiter=limit=")[1].split(":")[0]) for c in cmds if "alimiter" in c]
    first = voice.SETTINGS["polish_limit_db"]
    assert limits == pytest.approx([10 ** (first / 20), 10 ** ((first - 0.4) / 20)])   # 0.3 dB over, so 0.3 + 0.1 lower
    assert "volume=-25.00dB" in [c for c in cmds if "alimiter" in c][0]       # room tone: -65 wanted, -40 measured


def test_kokoro_failure_falls_back_to_the_edge_voice_and_rate(tmp_path, monkeypatch):
    calls = []

    def broken_kokoro(*a):
        raise RuntimeError("no torch")

    def fake_edge(text, v, rate, mp3):
        calls.append((v, rate))
        mp3.write_bytes(b"")
        return [{"text": "Hello", "start": 0.0, "end": 0.4}, {"text": "there", "start": 0.5, "end": 0.9}]

    monkeypatch.setattr(voice, "kokoro_synthesize", broken_kokoro)
    monkeypatch.setattr(voice, "edge_synthesize", fake_edge)
    monkeypatch.setattr(voice.audio_util, "probe_duration", lambda p: 1.0)
    settings = dict(writer.DEFAULTS, tts_provider="kokoro")
    stats = voice.make_voice("Hello there.", tmp_path, voice=settings["voice"], rate=settings["rate"],
                             settings=settings)
    assert calls == [("en-US-AndrewNeural", "+12%")]
    assert stats["provider_used"] == "edge"
    assert "no torch" in stats["fallback_reason"]


def test_defaults_keep_the_old_hash_and_kokoro_or_polish_change_it():
    import hashlib
    old = hashlib.sha256("s".encode("utf-8")).hexdigest()
    assert writer._fingerprint("s") == old
    assert writer._fingerprint("s", writer.DEFAULTS) == old
    kokoro = writer._fingerprint("s", dict(writer.DEFAULTS, tts_provider="kokoro"))
    assert kokoro != old
    assert writer._fingerprint("s", dict(writer.DEFAULTS, tts_provider="kokoro", kokoro_voice="am_michael")) != kokoro
    assert writer._fingerprint("s", dict(writer.DEFAULTS, polish=True)) != old


def test_settings_file_reads_the_voice_keys(tmp_path):
    p = tmp_path / "settings.yaml"
    p.write_text("other: 1\nwriter:\n  tts_provider: kokoro\n  polish: true\n  polish_lufs: -16.0\n"
                 "  pause_max: 0.5  # longer\n  kokoro_python: .venv312/Scripts/python.exe\n", encoding="utf-8")
    s = writer.load_settings(p)
    assert s["tts_provider"] == "kokoro" and s["polish"] is True
    assert s["polish_lufs"] == -16.0 and isinstance(s["polish_lufs"], float)
    assert s["pause_max"] == 0.5 and s["kokoro_python"] == ".venv312/Scripts/python.exe"
    assert s["kokoro_voice"] == "bm_fable"                                         # not in the file: default


def test_a_fallback_voice_is_kept_on_later_runs_until_voice_stats_is_deleted(tmp_path):
    settings = dict(writer.DEFAULTS, tts_provider="kokoro")
    engine = {"works": False, "calls": 0}

    def voice_fn(script, folder, s):
        engine["calls"] += 1
        used = "kokoro" if engine["works"] else "edge"
        (folder / "words.json").write_text(used, encoding="utf-8")
        return {"duration": 1.0, "provider_used": used}

    def run_once():                                   # one writer run: the voice is asked for three times
        before = engine["calls"]
        for exact in (False, True, True):
            stats = writer._voice_if_needed(tmp_path, "Hello there.", voice_fn, settings, exact=exact)
        return engine["calls"] - before, stats["provider_used"], (tmp_path / "words.json").read_text(encoding="utf-8")

    assert run_once() == (1, "edge", "edge")          # first run: Kokoro fails, the Edge voice is saved
    engine["works"] = True
    assert run_once() == (0, "edge", "edge")          # next run: the Edge voice is kept, Kokoro is not tried
    (tmp_path / "voice.stats.json").unlink()          # what review.md tells Jacob to do to get Kokoro
    assert run_once() == (1, "kokoro", "kokoro")


def test_the_cli_refuses_a_folder_the_writer_has_voiced(tmp_path, capsys, monkeypatch):
    (tmp_path / "script.txt").write_text("Hello there.", encoding="utf-8")
    (tmp_path / "voice.stats.json").write_text("{}", encoding="utf-8")
    monkeypatch.setattr(voice, "make_voice", lambda *a, **k: pytest.fail("must not voice"))
    assert voice.main([str(tmp_path)]) == 2
    assert "voice.stats.json" in capsys.readouterr().out
    assert sorted(p.name for p in tmp_path.iterdir()) == ["script.txt", "voice.stats.json"]


def test_an_unknown_tts_provider_is_an_error(tmp_path):
    with pytest.raises(ValueError, match="edge, kokoro"):
        voice.make_voice("Hello there.", tmp_path, settings=dict(writer.DEFAULTS, tts_provider="Kokoro"))


def test_an_unknown_tts_provider_stops_the_writer_before_any_model_call(tmp_path):
    calls = []
    with pytest.raises(ValueError, match="edge, kokoro"):
        writer.write("topic", "slug", settings=dict(writer.DEFAULTS, tts_provider="Kokoro"),
                     complete=lambda *a, **k: calls.append(a), shows_dir=tmp_path)
    assert calls == [] and not (tmp_path / "slug").exists()
