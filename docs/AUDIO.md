# AUDIO

Code: `pipeline/voice.py`, `sfx.py`, `mix.py`, `audio_util.py`. Tests: `tests/py/` (run `.venv\Scripts\python -m pytest tests/py -m "not network"`; add `-m network` for the real Edge test).

## Voice and word timings (`voice.py`)
- `python -m pipeline.voice <folder>` reads `script.txt`, writes `voice.mp3` and `words.json` in that folder. It refuses a folder that already has `voice.stats.json` (the writer manages that voice); use a scratch folder.
- Code: `make_voice(text, out_dir, voice="en-US-AndrewNeural", rate="+12%", settings=None)` returns `{duration, word_count, words_per_second, longest_pause, provider_used}`. `settings` (the writer settings) may choose Kokoro and polish; an unknown `tts_provider` (anything but `edge` or `kokoro`) is an error.
- Timings come from the engine's own word events (Edge WordBoundary, or Kokoro token times), no Whisper. Edge's words have no punctuation, so each one is matched back to the script's whitespace tokens, which keep their punctuation (`ocean.`, `That's`). Pure-punctuation tokens (`—`) join the previous word (`first —`). Edge splitting `10,000` or `two-thirds` into pieces, or merging words, is handled. Any other mismatch raises `AlignmentError` showing both word lists around the problem; nothing is guessed.
- `words.json`: `[{"text","start","end"}]`, seconds, 3 decimals.
- Retries: 3 attempts, waiting 1 s then 2 s.
- The stats also say `provider_used` (`edge` or `kokoro`) and, if Kokoro failed, `fallback_reason`.

### Kokoro (voice made on this computer)
- Licence: Kokoro-82M (hexgrad), Apache-2.0, installed in `.venv312` only. Sources: PyPI `kokoro` 0.9.4 metadata (Apache License 2.0) and the Hugging Face model card `hexgrad/Kokoro-82M` (license: apache-2.0).
- Switch: `tts_provider: kokoro` in the `writer:` section of `settings.yaml` (one line; `edge` is the default). Voice `kokoro_voice: bm_fable` (British), `kokoro_speed: 1.0`. Do not switch to `am_michael` (American): it reads about 2.8 words per second at speed 1.0, but the writer accepts at most 62 s (`max_seconds` 60 plus 2) and never shortens below 180 words, so normal-length runs would end with "the voice is too long". Measured 18 Dec 2026: `shows/why-is-the-ocean-salty` (194 words) took 55.15 s with `bm_fable` (60.03 s with polish) and 68.85 s with `am_michael` (73.73 s with polish); `shows/zz-ch2-ice` (183 words) took 63.8 s with `am_michael`. At the 180-word floor, `am_michael` comes out at about 63 to 64 s, over the 62 s limit.
- Kokoro needs Python 3.12, so it runs as a separate program under `.venv312` (`pipeline/kokoro_worker.py`, path in `kokoro_python`). It is tried once. If it fails for any reason, a warning is printed, the Edge voice and rate are used instead, and review.md says so. That show then keeps its Edge voice on later runs (Kokoro is not tried again for it), so the storyboard and show stay matched to the voice's timings. To get Kokoro for it, delete the show's `voice.stats.json` and run `python -m pipeline.run --topic "<this topic>" --slug <this slug> --from-step writer --no-upload` (a plain run skips the writer when `writer.json` says ok and `show.json` exists, so it would not voice it again; `--topic` is needed because a finished show is no longer in the queue, and `--no-upload` keeps the upload step from running). This voices it again before the later steps, so it is best done before the storyboard and show exist. If they already exist: in files mode, the saved storyboard and show replies are replayed and will not match the new voice; in api mode they are made again (and paid for again).
- Try it on one folder: `python -m pipeline.voice <folder> --provider kokoro [--polish]`. Use a scratch folder with only `script.txt`: the command refuses a folder that already has `voice.stats.json` (exit code 2, nothing written), because the writer manages that folder's voice and the saved stats would no longer match the new `voice.mp3` and `words.json`.

### Polish (off by default)
`polish: true` in the `writer:` section (or `--polish`) works on either voice, before the length is measured: an uneven extra pause at each sentence end (`pause_min` to `pause_max` seconds, the same every time for the same script; word times in `words.json` move with it), a measured gain that brings the voice to `polish_lufs` (so the compressor works the same on a quiet or a loud engine), EQ, light compression (threshold -10 dB, ratio 2: only the loudest syllables), then one plain gain back to `polish_lufs` (-16) with a fast peak limiter (`polish_limit_db`, -2.0; it runs at 4x the sample rate so it also catches peaks between samples) holding the short peaks, so true peaks stay at or under `polish_true_peak` (-1.5), and last a very quiet room tone made by ffmpeg (`room_tone_db`, -65, is its RMS level in dBFS before the mp3 encode: the code measures the filtered noise and sets its gain to match; added after the gain, so its level is the same for every engine. The mp3 encode makes it quieter: pauses in finished voices measured about 1 to 4 dB lower, -65.9 to -68.8). The finished mp3 is measured and the gain corrected (up to 6 tries, until it is within 0.1 LU and its true peak is at or under the ceiling), because the limiter and the mp3 encoder each change the loudness a little; if the mp3's peaks go over, the limiter ceiling is lowered by that much. Every value is a line in `settings.yaml`. The pauses make the voice longer, so a full script can pass the 60 s limit. With polish off, Edge output is the same as before. A show is voiced again when any of these changes: the provider, the Kokoro voice or speed, turning polish on or off, or (while polish is on) any `pause_*`, `eq_*`, `comp_*`, `room_*` or `polish_*` setting. With the defaults, old shows are not voiced again. In files mode, the saved storyboard and show replies are replayed and will not match the new voice; in api mode they are made again (and paid for again).

Script rules: pauses come from punctuation (comma short, full stop longer, `...` and `—` give a beat). Aim for 2.6 to 3.0 words per second. One idea per sentence. Write numbers the way you want them read.

### Swapping the TTS provider
The engine is chosen by `tts_provider` in the `writer:` section. To add one: write a function that writes the mp3 and returns `[{"text","start","end"}]` (seconds, one entry per spoken word), like `edge_synthesize()` and `kokoro_synthesize()` in `voice.py`; add its name to `TTS_PROVIDERS` in `voice.py` (the allowed `tts_provider` values, checked at the start of a writer run and in `make_voice()`, and the CLI's `--provider` choices); and add a branch for it in `make_voice()`, next to the Kokoro one. Alignment, polish and stats are shared. If the new engine has no word times, you must derive them yourself.

## Sound effects (`sfx.py`)
Ten sounds, all 48 kHz mono 16-bit, peak -3 dBFS. Nine are made with numpy only: whoosh, pop, tick, chime, shimmer, rumble, buzz, rise, thud. 5 ms fade in, 20 ms fade out, licence: own work. Fixed seeds, so output is identical every run. Regenerate with `python -m pipeline.sfx` (rewrites the nine and `SOURCES.csv` with sha256; keeps `purr.wav` and its row).

`purr` is a real cat, 2.75 s, one breath cycle (loud half, then soft half): "cat purring loop.wav" by soundofsong, https://freesound.org/people/soundofsong/sounds/650575, licence CC0 1.0. It cannot be regenerated by `sfx.py`, so keep the file. It was cut from the site's hq mp3 preview (kept in `assets/sfx/originals/`) with `ffmpeg -i assets/sfx/originals/purr-freesound-650575.mp3 -ac 1 -af "aresample=48000,highpass=f=40,lowpass=f=4000,atrim=31.56:34.31,asetpts=PTS-STARTPTS,afade=t=in:d=0.09,afade=t=out:st=2.5:d=0.25,volume=19.627dB" -c:a pcm_s16le -bitexact purr.wav`. For a continuous purr, start each repeat 2.5 s after the last.

## Music
Optional. See `assets/music/README.md`. Looped or trimmed to the video length, fades in 1 s and out 2 s, sits 19 LUFS under the voice. The runner picks the track (`pipeline/music.py`, see `docs/PIPELINE.md`) and passes its `start_at` from `assets/music/tracks.yaml` as `--music-start`. The part before that point is cut off first: the level is measured from the start point to the end of the file, and a track too short for the video loops back to the start point, not to the beginning of the file. A start at or past the end of the file is treated as 0. The `gain_db` in `tracks.yaml` is not used.

## Mix and loudness (`mix.py`)
`python -m pipeline.mix --video V --voice A --timeline T --out O [--music M] [--music-start S] [--words W] [--no-sfx]`

Inputs: `timeline.json` = `{"duration", "shots": [{id,start,end}], "events": [{"t": 3.21, "sfx": "pop"}]}`.
1. The voice is the reference (its LUFS is measured).
2. Music and each sfx are set relative to it. Sfx level is its RMS (stand-in for LUFS, since clips are too short to gate).
3. Sfx rules, in time order: drop an event less than 0.25 s after the last kept one; drop an event whose name was already kept within 1.0 s. Events on a spoken word (needs `--words`) get 3 dB less. `purr` is the exception: always 9 dB under the voice, on a word or not. Unknown sfx names are skipped and listed in the report.
4. Everything is summed, padded or trimmed to the video length, then two-pass `loudnorm` to the target (linear, no squashing), AAC 192k 48 kHz stereo, muxed with `-c:v copy` (video never re-encoded).
5. Next to the output: `<out>.ffmpeg.log` (all commands) and `<out>.filter.txt` (the filter graph).

### Settings (top of `mix.py`, pass a dict to override)
| key | default | meaning |
|---|---|---|
| sfx | True | False = no effects |
| music_below_voice_db | 19 | music under voice, LUFS |
| sfx_below_voice_db | 16 | sfx under voice |
| sfx_over_word_extra_db | 3 | extra quieting over a spoken word |
| purr_below_voice_db | 9 | purr under voice, no extra quieting on a word |
| sfx_min_gap | 0.25 | min seconds between kept events |
| sfx_same_name_gap | 1.0 | min seconds between the same sfx |
| music_start | 0.0 | seconds into the music file; `--music-start` overrides it |
| music_fade_in / out | 1.0 / 2.0 | seconds |
| target_lufs | -16 | final loudness |
| loudness_range | 50 | LRA target (high keeps loudnorm linear) |
| true_peak | -1.5 | ceiling, dBTP |
| audio_bitrate | 192k | AAC |
| sample_rate | 48000 | Hz |

`measure(path)` returns `{"lufs","true_peak","duration"}`.

## Known limits
- Music loops with a hard cut at the seam (use a track longer than the video).
- Sfx RMS, not true LUFS; very short sounds are approximate.
- `loudnorm` linear mode needs headroom; very peaky mixes fall back to dynamic mode.
- Edge TTS needs internet and is an unofficial service; it can change.
- Works with the ffmpeg that Ubuntu ships (the filter text is passed inline).
