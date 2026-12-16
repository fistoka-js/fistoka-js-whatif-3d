# PIPELINE: from topic to private upload

```
python -m pipeline.run [--topic "..."] [--slug s] [--from-step name] [--no-upload] [--llm api|files] [--allow-fallback]
```

Takes the oldest topic in `queue/pending/` (or `--topic`), makes a video, optionally uploads it as **private**. Does at most 3 topics per run (`max_topics_per_run` in `settings.yaml`); a topic that fails or cannot be shown does not stop the next one.

## Steps and where files land (`shows/<slug>/`)

| # | step | command behind it | output |
|---|---|---|---|
| 1 | writer | `python -m pipeline.writer` (docs/WRITER.md) | `script.txt`, `voice.mp3`, `words.json`, `storyboard.json`, `storyboard.md`, `show.json`, `review.md`, `writer.json` |
| 2 | timeline | `tools/validate.mjs`, `tools/timeline.mjs` | `out/timeline.json` |
| 3 | render | `tools/render.mjs` | `out/<slug>.mp4` (picture + raw voice) |
| 4 | mix | `python -m pipeline.mix` | `out/<slug>-final.mp4` (sound effects, optional music, loudness) |
| 5 | qa | `tools/qa.mjs --video` | `out/qa.json`, `out/qa-sheet.jpg` |
| 6 | critic | `pipeline/critic.py` (below) | `out/critic/` (frames `s01.jpg`..., `t01.jpg`..., `critic.json`, `show.before.json` and `show.repair1.json`/`show.repair2.json` after a repair) |
| 7 | review | the runner | a "Pipeline run" block in `review.md` (length, loudness, QA, picture critic, upload) |
| 8 | upload | `pipeline/upload.py` | `upload.json` (private video id) |

## The picture critic (step `critic`, after qa)

Every video is checked picture by sentence before the owner sees it. From the final mp4 the step grabs one frame at the middle of each spoken sentence (sentences = the writer's own split, `writer.sentences()`: a word ending in `.` `?` `!` or `…`, optionally followed by closing quotes or brackets, ends a sentence; abbreviations such as `U.S.` and `Dr.` do not) and one frame 0.15 s after each shot start (jpgs in `out/critic/`: sentence frames 540 px wide, shot-start frames 280 px wide), and makes ONE LLM call with the frames (api mode attaches the images; files mode writes `llm/NN-critic.prompt.md` listing the frame files, and waits for `llm/NN-critic.reply.md`, exit 4, like the writer). The prompt is `pipeline/prompts/critic_system.md` (six rules: MATCH, REAL THING, CHANGE, PHYSICAL, SIZE, CLEAN, plus leftovers on transitions) and the owner's standing notes in `pipeline/prompts/critic_rubric_notes.md` (edit that file to change the owner's taste). The reply is JSON per sentence `{n, verdict pass|fail, problems[]}` plus `transitions[]`. The reply must cover every sentence and transition asked about; a partial reply is treated as unreadable (not counted). In api mode the judge call is asked once more before the run stops.

If any sentence (or transition) fails, up to two repair rounds run. In a round, one repair call (`critic-repair`, round 2 `critic-repair2`: the show prompt's catalogue, `show.json`, the failing sentences with their problems, the frames of the failing sentences and transitions (the same `sNN.jpg`/`tNN.jpg` the judge saw, from the last judged video, so round 2 sees the frames of the video judged after round 1; attached as images in api mode, listed as paths in an IMAGES section in files mode; a missing frame is skipped with a note), the picture check's findings when the last rebuild failed qa, the notes) writes a new `show.json`; it must pass `validate.mjs --story-rules` and the story checks or the old show is kept (`critic.json` says why; the next round, if any, tries again). Then timeline, render, mix and qa run again. If qa fails, the critic does not look at that video (no paid call on a video qa rejected); first one layout-only fix runs (`critic-qafix`, round 2 `critic-qafix2`: the writer's qa-repair prompt with the show, the spoken words and the qa findings, no frames; it is not an extra repair round and runs at most once per round; it must pass the same checker and story checks, else the repaired show is kept as it was), then timeline, render, mix and qa run again. If that passes, the critic looks as in a normal round (`critic-after`, round 2 `critic-after2`), and `show.repairN.json` holds the fixed show; if it still fails (or the fix was rejected), the latest qa findings go to the next round's repair and the best version is kept as before; if the fix's rebuild itself crashes, the critic's repaired show is restored (`show.json` and `show.repairN.json`), the round's original qa findings go to the next round, and the end-of-run rollback rebuilds the video if the repaired show is not kept (`critic.json`: `qa_fixed`/`qa_fix_note`/`qa_fix_rebuilt`/`qa_fix_rebuild_error`/`qa_fix_done` per round, and `review.md` says whether the fix made it pass). If qa passes at once the critic looks once more (`critic-after`, round 2 `critic-after2`), and a second round runs only if something still fails. If a repair leaves more failing sentences + transitions than the best version so far, the critic stops (no further repair call), keeps the best version, and `review.md` says why. A rebuild that fails outright ends the rounds. At the end the best version stays: the original or a repair that passed qa, whichever has the fewest failing sentences + transitions (ties: the later one); any other version is copied back into `show.json` and rebuilt (`critic.json` gets `kept` (0 = the original) and `rolled_back` (why) only when this happens; they are absent when the last repair is the best). The owner's original show is saved once as `out/critic/show.before.json` and never overwritten; each applied repair as `show.repair1.json` / `show.repair2.json`. Settings (`settings.yaml`): `critic: false` turns the step off; `critic_repairs: 0` judges without repairing, `1` allows one round (default 2; two rounds is the most). The verdict never blocks the upload: QA still gates it, the owner reads the "Picture critic" lines in `review.md` (failed sentences before and after each repair, and what was kept and why).

Cost: every paid critic call (each judge try, each repair, each judge after a repair) is priced as soon as it returns and added to `costs` in `critic.json` (same fields as the writer's `calls`; files mode is priced as the writer's `model` and marked estimate). A call that fails before any reply exists (network or API error) is not priced; a reply that was refused or cut off at max_tokens was billed and is priced. `review.md` shows the critic's cost and one line `Cost for this video` (writer + critic), and `pipeline.run` prints the same total on the `finished:` line. A critic that starts again after finishing keeps the earlier costs. `--from-step writer` makes a new version of the show: it deletes `writer.json` (the writer's costs) and `out/critic/` (the critic's costs), so both counts start again on purpose. `Cost for this video` is therefore the cost of the version on disk, not all the money ever spent on the topic.

The two story warnings `story.subject` (no prop on screen 30% of the time) and `story.env` (ground life in space) no longer force a writer repair; the critic judges them.

Music: a track can be picked only if it has a row in `assets/music/LEDGER.csv`, the mp3 exists, and `assets/music/tracks.yaml` lists it without `unusable: true`; with no such track there is no music. The last used track is left out (unless it is the only one), a track tagged with the script's `music_mood` (`writer.json`) comes first, and ties are broken by a fixed choice from the slug. The mix starts the track at its `start_at`. The show keeps its track in `shows/<slug>/music.json`, so a re-mix (also the critic's) uses the same one, but a run from the writer step deletes it so the new script's mood picks again; the last newly used track is in `queue/music-last.json`, which the workflow commits with the queue. GitHub runs have no mp3 files yet, so they make videos without music.
A picture check of `fail` stops the upload (the video is kept). `warn` is allowed; look at `out/qa-sheet.jpg`.
If the writer only made the fallback show (`writer.json` status `fallback`, "fallback: not good enough to publish"), the topic fails (`queue/failed/`, with that note) and nothing is rendered. `--allow-fallback` renders it anyway, for local testing only (never set it in the GitHub workflow); the upload step still refuses any show whose `writer.json` has a `fallback_note`. To try such a topic again, run the writer again with `--from-step writer` (moving it back to `pending/` alone fails at once, because the old fallback result is still there). With `--allow-fallback --no-upload` a queued topic ends in `done/`.
One log per show: `out/run.log`. The console shows one line per step.

## Resuming

A step is skipped when its output exists and is newer than its inputs. So after a failure, fix the cause and run again; it continues at the step that failed. To redo a step and everything after it: `--from-step render` (names: writer, timeline, render, mix, qa, critic, review, upload). Upload is never repeated once `upload.json` exists; delete that file only if you deleted the video on YouTube.

## Queue folders (`queue/`)

| folder | meaning |
|---|---|
| `pending/` | waiting, oldest `added` date first |
| `in-progress/` | being made now, or stopped half way (files mode waiting for a reply, or the run was cut off). The next run resumes these first |
| `done/` | video made (and uploaded unless `--no-upload`) |
| `failed/` | a step failed; the file holds `reason` and `log_tail`. To try again, move it back to `pending/` |
| `needs-props/` | the writer says the catalogue cannot show it; `shows/<slug>/NEEDS-PROPS.md` lists what is missing |
| `samples/` | the four already-made sample topics and the black-hole topic (needs props), kept for reference; the runner never reads this folder |

With `--topic` the queue is not touched.

## Exit codes

0 a video was finished. 1 nothing was made and at least one topic failed (even if others needed props). 2 bad command. 3 nothing was made, none failed, and every topic tried needed props. 4 files mode is waiting for a reply file (run the same command again after adding it). 5 queue empty. 6 upload refused by the channel guard or the login, or the show's `llm/` folder was copied from another show (topic goes back to `pending/`; fix `settings.yaml` or the login, or delete the show's `llm/` and `out/` folders (or copy shows with `python -m pipeline.copy_show`), then run again).

## Upload rules

Always private. Before uploading it asks YouTube which channel the saved login belongs to and refuses unless that equals `channel_id` in `settings.yaml` (empty = refuse). Setup: docs/CHANNEL_SETUP.md.

## GitHub workflow (`.github/workflows/produce.yml`)

Manual only (Actions tab, Run workflow; inputs `upload` and `topic`). **Untested: the repo is pushed, but the workflow had never been run as of 1 Dec 2026.** It installs the standard Ubuntu ffmpeg, runs tests, runs the pipeline, saves the final video, `review.md`, QA sheet and log as a downloadable artifact for 7 days, and commits back the `queue/` changes and each show's small files (script, voice, words, show file, storyboard, writer, music and upload records, review.md; never `out/`, `llm/` or music). A run where every topic needs new props shows a warning, not a failure.
