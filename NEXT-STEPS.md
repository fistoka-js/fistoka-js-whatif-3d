# Next steps for the new style

Written 22 Dec 2026. Jacob approved the new style that day: one custom 3D scene per topic, made in Claude Code on this PC, with no paid API. This list replaces the older phase order in PLAN.md.
"Jacob" marks what only Jacob can do. Everything else is Claude's.

## 1. Finish and save (now)
- [x] Chameleon: new legs, walking rival, ending, sound
- [x] Size labels ("not to scale" and the like) removed from volcano and hail
- [x] Shared starter (`shows/_scene-starter/`): faults fixed and starter extended
- [x] Six scripts fact-checked and corrected
- [x] dna, ocean, octopus, tan, sun and roman videos finished, with sound
- [x] Volcano: arrows at 16 s moved clear of the screen edges and the GAS label
- [ ] Labels fully visible for under half a second: chameleon ORANGE and RED, dna NEW, octopus IRON, BRAIN, DELIVER and BIG HEART, roman NEW CRYSTAL. Fix together with what Jacob notes when watching
- [ ] Sun runs 60.9 s. Shorten it to under 60 s: a Short over one minute with an active music claim is blocked (`docs/YOUTUBE-RULES.md`)
- [ ] Jacob: watch pupils, volcano, hail, chameleon, dna, ocean, octopus, tan, sun, roman and purr ("Why do cats purr?") with sound on, and note anything to change
- [ ] Cat video, still found by the engine's final look: LARYNX label too dim at 6.87 s, and its line ends on the windpipe, not on the voice box; vocal folds blurry and too bright at 9.67 s; GAP label points at the rings at 18.27 s; plain lab scene at 22.7 s; leg wrap looks like a sleeve at 40.8 s; hand at the shoulder, not the throat, at 0 s; kitten's ears odd at 35.1 s. Fix together with what Jacob notes when watching
- [x] Older uncommitted changes (writer, voice, prompts) reviewed, tested and committed. Eleven old test shows, notes and scratch files stay on this PC only
- [x] New style committed: starter, scenes, scripts, sources, recipe, tools. No videos, voices or music
- [x] Pushed to GitHub with Jacob's yes (22 Dec 2026)

## 2. Make it repeatable
- [x] Write one "make a video" recipe: `docs/CUSTOM-SCENES.md`
- [ ] Jacob: approve the shorter review rule for videos (one full review and one last check, instead of two clean reviews in a row), then put it in the rules
- [x] Automatic checks: labels that never show, are too short or blink; arrows over captions or labels. Shrinking is caught only where a scene has a `grows` line
- [x] Reusable pieces saved in `shows/_parts/`: eye, chameleon, volcano, rock and lava, bubbles, cloud, hailstone, light ray, DNA, sea, arm
- [x] Script rules: `tools/custom/script-rules.md`
- [x] One command that runs the whole process: `pipeline/engine.py` (how to use it: `docs/CUSTOM-SCENES.md`, "One command"). Made its first real video on 23 Dec 2026
- [x] Jacob: run `claude auth login` once in a terminal, so the engine can start Claude
- [x] Make the first real video with the engine, start to finish, and fix what goes wrong

## 3. Get ready to publish
- [ ] Jacob: create the second YouTube channel (name, picture, description) and give Claude its channel ID
- [ ] Jacob: open a paid-tier Azure account for the voice (about $0.50 a month for 30 videos)
- [ ] Test Azure's Andrew: does it sound the same, and does it give word timings for the captions? Jacob approves it by ear
- [x] "Computer-generated voice" line is in all ten descriptions (Microsoft requires telling viewers). `pipeline/upload.py` can add its own line: use only one of the two
- [ ] Jacob: confirm the music files came from the YouTube Audio Library
- [x] YouTube's current rules checked: `docs/YOUTUBE-RULES.md`. From 1 Feb 2027 new channels need 1,000 subscribers and 20 million Shorts views in 90 days for ad money (10 million until then)
- [ ] Re-voice the finished videos with the licensed voice
- [x] Titles, descriptions, tags and cover moments written: `docs/VIDEO-DETAILS.md` (each description says the voice is computer-generated)

## 4. First batch
- [x] Six more topics, giving 10 videos with the first four
- [x] Cost of the six new ones recorded in `docs/CUSTOM-SCENES.md`
- [ ] Upload as private, Jacob watches, then publishes
- [ ] Post on a steady schedule, for example 3 a week

## 5. Learn, then automate
- [ ] After about 10 videos, look at where viewers swipe away and what they finish, and change the recipe to match
- [ ] Compare with the Pexels channel
- [x] Update PLAN.md and STATUS.md: retire the old prop pipeline as the main route, keep its voice, sound mix, captions and upload parts
- [ ] Have Claude start videos on a schedule on this PC, with Jacob approving before anything goes public
- [ ] Later: Instagram and Facebook Reels, then long videos
