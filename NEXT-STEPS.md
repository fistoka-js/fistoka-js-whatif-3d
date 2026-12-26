# Next steps for the new style

Written 22 Dec 2026. Jacob approved the new style that day: one custom 3D scene per topic, made in Claude Code on this PC, with no paid API. This list replaces the older phase order in PLAN.md.
"Jacob" marks what only Jacob can do. Everything else is Claude's.
Updated 25 Dec 2026. Jacob watched the first ten videos that day. Pupils, Volcano, Hail, Tan, Sun and Roman are approved as they are, and the cat video (purr) is finished and approved.
Updated 26 Dec 2026. Jacob approved seven new videos that day, with his own cloned voice.

## 1. Finish and save (now)
- [x] Chameleon: new legs, walking rival, ending, sound
- [x] Size labels ("not to scale" and the like) removed from volcano and hail
- [x] Shared starter (`shows/_scene-starter/`): faults fixed and starter extended
- [x] Six scripts fact-checked and corrected
- [x] dna, ocean, octopus, tan, sun and roman videos finished, with sound
- [x] Volcano: arrows at 16 s moved clear of the screen edges and the GAS label
- [x] Jacob watched the first ten videos. New or changed afterwards: DNA (new video, replaces the old one), Ocean (new video, replaces the old one), Octopus (new opening), Chameleon (front legs moved to the shoulders) and Mosquito (new test video)
- [x] Jacob approved those five videos (25 Dec 2026)
- [x] Pacing of the Mosquito video (approved 25 Dec 2026) built into the video maker: something new on screen every 2 to 3 seconds, and a second question about two thirds in (commit f51b07f). The seven videos of 26 Dec 2026 were made with it
- [ ] Labels seen fully visible for under half a second on earlier renders: chameleon ORANGE and RED, octopus IRON, BRAIN, DELIVER and BIG HEART, roman NEW CRYSTAL. Not rechecked
- Sun runs 60.9 s. Jacob approved it with no edit. The risk remains: a Short over one minute with an active music claim is blocked (`docs/YOUTUBE-RULES.md`)
- Known small gaps in `pipeline/engine.py`, two rare ways a hand-edited script can miss the fact check: an answer kept after a stop for a missing file, and an edit made after Ctrl+C during the shortening
- [x] Older uncommitted changes (writer, voice, prompts) reviewed, tested and committed. Eleven old test shows, notes and scratch files stay on this PC only
- [x] New style committed: starter, scenes, scripts, sources, recipe, tools. No videos, voices or music
- [x] Pushed to GitHub with Jacob's yes (22 Dec 2026, and again 25 Dec 2026)
- [x] The video maker can make up to three videos at once (commit 10c20c0)
- [x] Seven new videos made and approved by Jacob (26 Dec 2026): thermometer, bubbles, salt-ice, battery, black-hole, moon and earth-stops (each is `shows/<name>-custom`)
  - Finished files with Jacob's voice: `E:\Youtube Project\chatterbox-test\dubbed\<name>-custom.mp4`
  - The music in them is 19 dB under the voice, the pipeline's own default (`pipeline/mix.py`, line 29)
  - The scenes of thermometer, bubbles, salt-ice and battery still name the `purr` sound (a real cat). It was taken out only in the finished mix, by `E:\Youtube Project\chatterbox-test\remix2.py`. Before one of these four is made again, its `purr` events must go first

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
- [ ] Voice: Jacob decided on 25 Dec 2026 to publish with his own cloned voice (Chatterbox, free) instead of the Andrew voice, and said no paid voices. The seven videos of 26 Dec 2026 have it. Whether the Andrew voice may be used for earning is unanswered: no permission was found (`docs/YOUTUBE-RULES.md`, 7b)
- [x] "Computer-generated voice" line is in all nineteen descriptions (Microsoft requires telling viewers for its voices). `pipeline/upload.py` can add its own line: use only one of the two
- [ ] Jacob: confirm the music files came from the YouTube Audio Library
- [x] YouTube's current rules checked: `docs/YOUTUBE-RULES.md`. From 1 Feb 2027 new channels need 1,000 subscribers and 20 million Shorts views in 90 days for ad money (10 million until then)
- [x] Titles, descriptions, tags and cover moments written: `docs/VIDEO-DETAILS.md` (each description says the voice is computer-generated)

## 4. First batch
- [x] Six more topics, giving 10 videos with the first four. Cat purring and Mosquito make 12, and the seven of 26 Dec 2026 make 19
- [x] Cost of the six new ones recorded in `docs/CUSTOM-SCENES.md`
- [ ] Upload as private, Jacob watches, then publishes
- [ ] Post on a steady schedule, for example 3 a week

## 5. Learn, then automate
- [ ] After about 10 videos, look at where viewers swipe away and what they finish, and change the recipe to match
- [ ] Compare with the Pexels channel
- [x] Update PLAN.md and STATUS.md: retire the old prop pipeline as the main route, keep its voice, sound mix, captions and upload parts
- [ ] Have Claude start videos on a schedule on this PC, with Jacob approving before anything goes public
- [ ] Later: Instagram and Facebook Reels, then long videos
