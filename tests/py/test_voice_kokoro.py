from types import SimpleNamespace

from pipeline import voice


def tok(text, start, end):
    return SimpleNamespace(text=text, start_ts=start, end_ts=end)


def test_kokoro_words_offset_by_chunk_drop_punctuation_and_fill_missing_times():
    chunks = [([tok("Warm", 0.3, 0.6), tok(",", 0.6, 0.7), tok("air", None, None)], 2.0),
              ([tok("rises", 0.2, 0.9), tok(".", 0.9, 1.0)], 1.5)]
    words = voice.kokoro_words(chunks)
    assert [w["text"] for w in words] == ["Warm", "air", "rises"]
    assert words[1]["start"] == words[1]["end"] == 0.6
    assert (words[2]["start"], words[2]["end"]) == (2.2, 2.9)
    assert [w["text"] for w in voice.align_words("Warm, air rises.", words)] == ["Warm,", "air", "rises."]


def test_a_changed_voice_or_rate_is_voiced_again():
    from pipeline import writer
    a = writer._fingerprint("s", {"voice": "am_michael", "rate": "+22%"})
    assert a != writer._fingerprint("s", {"voice": "en-US-AndrewNeural", "rate": "+22%"})
    assert a != writer._fingerprint("s", {"voice": "am_michael", "rate": "+12%"})
