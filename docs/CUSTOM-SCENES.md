# How to make one video in the house style

One custom 3D scene per topic, made in Claude Code on this computer. No paid services.
In the commands, `<slug>` is the show's folder name under `shows/`. Run them from the project folder.

**The review process below is shorter than the standing rule.** The standing rule is two clear reviews
in a row. This shorter one (one full review, one last check) was used on the night of 22 Dec 2026.
Jacob has not yet approved it as permanent.

## One command

The engine made its first real video, "Why do cats purr?" (56.8 s), on 23 Dec 2026. It ran from 19:47 to 22:22,
including stops for low memory, repairs to the engine and one extra round of check and polish.
The engine runs steps 1 to 12 below by itself. Claude does the writing, building and reviewing on the Max plan:

`.\.venv\Scripts\python.exe -m pipeline.engine "<topic>"`

- It stops with a plain message when something is wrong. Run the same command again to go on.
- It needs 2 GB of free memory whenever it draws or renders. Only one Chrome runs at a time in the whole project, so
  it may first wait for its turn. Both waits together last up to 8 minutes each time. Closing Chrome helps.
- `--status <slug>` says how far a show is. `--dry-run` shows the steps and prompts and starts nothing.
- **Up to three topics at once**, with one command:
  `.\.venv\Scripts\python.exe -m pipeline.together "<topic 1>" "<topic 2>" ["<topic 3>"]`
  It starts one engine per topic. Every line on screen starts with the name of its video, and at the end there is one
  result line per video. If one video stops, the others go on. Run the same command again to go on after a stop.
  Each video starts only after the one before it has picked its ending type or has stopped. A video that stopped
  before it picked gets only the ending types that the others have left, so no two have the same ending.
  Closing the window ends all of them. Whether this saves time overall has not been measured.
  This command takes only topics. When a video's message asks for `--accept-changes` or `--from-step`, wait until
  the other videos have ended, then give that option to that one video's own command (`-m pipeline.engine "<topic>"`).
  Until they have ended, one of them may still pick the same ending type. The video remembers which videos it was made
  with. If its script has an ending type that one of them picked first, it stops and says so. Run the same command
  again, and Claude goes over the script once more with the ending types that are left.
- Change nothing else in the project folder meanwhile. While Claude works, the engine watches the whole project.
  It ignores only the folders of the videos started with it in the same `pipeline.together` command, also when you run
  it alone later (after an interrupted run, also those of the videos started with that run). If any other file changes (another show, `shows/_parts`, `shows/_scene-starter`, the pipeline, the docs), it cannot tell who did
  it and stops (exit code 6). So do not run a separate engine command for a different topic while one is running.
- `--from-step <name>` does that step and everything after it again. Every step before it must have finished, otherwise
  the engine says which one is missing and does nothing. If that run stops, the message says whether to leave
  `--from-step` out the next time or to keep it.
- Before every review, the sound mix and the word DONE, it checks that the video was made from the scene and words as
  they are now. If not, or if the video is gone, it renders again. If only a finished video is gone, it mixes again.
- If you change the script, sources, direction, voice files or scene by hand, the same command names the file and
  goes back to the first step that relied on it. A changed script gets a new fact check and a new voice.
- If a file changed that a Claude step may not touch, the engine stops until you have looked at it. When it is
  right as it is, add `--accept-changes` once. With videos made together, change no file until the others have ended.
- The video ends up in the show's `out` folder as `<slug>-final.mp4` and `<slug>-final-phone.mp4`. When something is
  done again, the old ones are kept as `<slug>-old-1.mp4` and `<slug>-old-1-phone.mp4` (then 2, 3 and so on).
- Afterwards, add the video's row to the table in `tools/custom/script-rules.md`. The engine prints the two types.
  With videos made together, wait until the others made with it have ended before you add the row.

## Steps

1. **Topic and script.** About 200 words, 50 to 57 seconds. Save it as `shows/<slug>/script.txt`.
   List where the facts come from in `shows/<slug>/SOURCES.md`.
   Follow the writing rules in `tools/custom/script-rules.md`: line one is a question, the script says early what we are watching and why it matters,
   and about two thirds to three quarters of the way through it asks a second question and then answers it.
2. **Fact check, before any voice is made.** A separate helper checks every claim and gives a source
   for each. On 22 Dec it changed all six scripts it checked. Two examples:
   - Sun: "18 million km off its path" was really the distance flown.
   - Roman concrete: the crack-healing study was on a wall on land, not in the sea.
3. **Voice.** Free Edge voice. If it returns no audio, run it again.
   `.\.venv\Scripts\python.exe tools/custom/revoice.py <slug>`
4. **Build the scene.** Give the builder `tools/custom/build-brief.md` plus a short direction for the topic.
   Ready-made pieces (eye, volcano, cloud, sea, arm and more) are in `shows/_parts/`; see its README.
   Something new to look at every 2 to 3 seconds: a cut, a new object, or a clear change or action, not just a drifting camera.
   The model is the mosquito video, approved by Jacob on 25 Dec 2026: 24 shots in 55.7 seconds, 2.3 seconds on average. 18 of them last
   under 3 seconds and five last 3.1 to 3.5. The closing shot lasts 5.0, and the mosquito starts to land again in it after about 1.8.
5. **Check, render, pull frames** (see `shows/_scene-starter/README.md`):
   `node shows/_scene-starter/render.mjs <slug> check`
   `node shows/_scene-starter/render.mjs <slug> video`
   `node shows/_scene-starter/render.mjs <slug> frames`
6. **Flash scan** (finds one-frame flickers). It says "no flashes" or lists times; scores under about 35 were caption
   words changing on 22 Dec, so look at the higher ones:
   `.\.venv\Scripts\python.exe tools/custom/flash.py <slug>`
7. **One full review**, by a helper that did not build the video.
8. **Fix everything** the review found.
9. **One last check**, by another helper.
10. **One final polish**: a helper fixes everything the last check found.
11. **The lead looks** at 24 frames spread over the video.
12. **Sound.** Pick a track from `assets/music/tracks.yaml`, never one marked `unusable`. Use its
    `start_at` as the start. In Git Bash:
    `bash tools/custom/mix.sh <slug> <track file> <start>`
    This makes `<slug>-final.mp4` and a smaller `<slug>-final-phone.mp4` in the show's `out` folder.
13. **Jacob watches it** with sound on.

## Put this list in every review

These findings came back again and again:

- A change does not happen on the word that names it.
- A label stays under a second, or points at nothing.
- A dull stretch: 4 seconds or more with nothing new to look at. A stretch a little over 3 seconds is not a fault: apart from its
  closing shot, the mosquito video's longest shot is 3.5 seconds.
- The subject is not recognisable in the first frame.
- Something jumps in one frame at a cut.
- Something looks like a face.
- Anatomy is the wrong way round.
- A disclaimer label is on screen ("not to scale" and the like). There should be none.

## Practical notes

- Put the show's name in every scratch file name. Two mix-ups happened without this.
- Only one render per show at a time. Across shows, the renderer itself lets only one Chrome run at a time.
- Six builders worked at once on this 16 GB computer, with waits for free memory.
- Never commit the video files. GitHub refuses files over 100 MB. `shows/.gitignore` keeps them out.

## What it cost

These are API prices, worked out with `tools/custom/cost.py <log files>` from the helper logs of 22 Dec.
On the Max plan there is no extra bill. The main session's own cost is **not** included.

| Video | Fact check | Build | Review | Fixes | Last check | Polish | Total |
|---|---|---|---|---|---|---|---|
| dna | $0.59 | $3.53 | $0.52 | $2.27 | $0.46 | $3.02 | $10.39 |
| ocean | $0.59 | $3.84 | $0.53 | $2.73 | $0.51 | $3.71 | $11.91 |
| octopus | $0.80 | $6.49 | $0.45 | $2.83 | $0.46 | $3.21 | $14.24 |
| tan | $0.56 | $5.04 | $0.41 | $4.35 | $0.45 | $2.66 | $13.47 |
| sun | $0.68 | $5.33 | $0.43 | $8.23 | $0.41 | $2.24 | $17.32 |
| roman | $0.93 | $8.48 | $0.44 | $4.38 | $0.45 | $5.01 | $19.69 |

Average of the six: $14.50.
The engine's cat video cost $24.36 at API prices according to the engine's own record, script to final look, including the extra round; it is not worked out the same way as the table.
