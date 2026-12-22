# How to make one video in the house style

One custom 3D scene per topic, made in Claude Code on this computer. No paid services.
In the commands, `<slug>` is the show's folder name under `shows/`. Run them from the project folder.

**The review process below is shorter than the standing rule.** The standing rule is two clear reviews
in a row. This shorter one (one full review, one last check) was used on the night of 22 Dec 2026.
Jacob has not yet approved it as permanent.

## Steps

1. **Topic and script.** About 200 words, 50 to 58 seconds. Save it as `shows/<slug>/script.txt`.
   List where the facts come from in `shows/<slug>/SOURCES.md`.
   Follow the writing rules in `tools/custom/script-rules.md`.
2. **Fact check, before any voice is made.** A separate helper checks every claim and gives a source
   for each. On 22 Dec it changed all six scripts it checked. Two examples:
   - Sun: "18 million km off its path" was really the distance flown.
   - Roman concrete: the crack-healing study was on a wall on land, not in the sea.
3. **Voice.** Free Edge voice. If it returns no audio, run it again.
   `.\.venv\Scripts\python.exe tools/custom/revoice.py <slug>`
4. **Build the scene.** Give the builder `tools/custom/build-brief.md` plus a short direction for the topic.
   Ready-made pieces (eye, volcano, cloud, sea, arm and more) are in `shows/_parts/`; see its README.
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
- A dull stretch of 5 seconds or more with the same framing.
- The subject is not recognisable in the first frame.
- Something jumps in one frame at a cut.
- Something looks like a face.
- Anatomy is the wrong way round.
- A disclaimer label is on screen ("not to scale" and the like). There should be none.

## Practical notes

- Put the show's name in every scratch file name. Two mix-ups happened without this.
- Only one render per show at a time.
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
