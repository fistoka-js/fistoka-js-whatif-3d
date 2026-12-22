# STATUS

## Main route from 22 Dec 2026 (read this first)

- Jacob approved a new style on 22 Dec: **one custom 3D scene per topic**, made in Claude Code on this PC, with no paid API. **What to do next: [NEXT-STEPS.md](NEXT-STEPS.md).** How to make a video: [docs/CUSTOM-SCENES.md](docs/CUSTOM-SCENES.md).
- **The old prop pipeline is retired as the main route.** Its voice step (with word timings) and sound mix are still used (`tools/custom/revoice.py`, `tools/custom/mix.sh`). Captions are now drawn by `shows/_scene-starter/stage.js`. The upload code (`pipeline/upload.py`) is kept for later and nothing in `tools/custom/` calls it.
- Everything below is older history. "Retired route" marks what no longer applies.

Older update: 2026-12-15 (overnight work of 14-15 Dec, up to commit `781fbd5`; the sections below the first block still describe 1-2 Dec unless marked). Task numbers match PLAN.md. The master plan is PLAN.md, section "Path to the automated channel".

## Where work stopped on 15 Dec (retired route)
Sources for this block: `git log`, `git status -sb`, `OVERNIGHT.md` (the night's log), `kit/catalog.json` (counts), and Jacob's chat message for the to-do list. Checked 15 Dec 2026.

### Repairs and cost work (15 Dec, daytime; newer than the overnight block below)
Done after the overnight work, all committed (`git log`):
- Cost estimate: `bccb93a`. In files mode the repeated system part of each call is priced as a cache read, as api mode bills it, so estimates are lower than before. Bubbles writer estimate, recomputed from its prompt files: old method $0.6911, new $0.5703 (source: the last entries of `OVERNIGHT.md`, "Wave results").
- Arrow edge room: `6f18e2e`. The QA check for arrows measures the room needed from the arrowhead's real size, replacing a fixed 54 px.
- Critic stop rule: `759ffd8`. If a repair leaves more failing sentences and transitions than the best version so far, the critic stops with no further repair call, keeps the best version, and `review.md` says why.
- Storyboard: `968086f`. One review repair by default (was 2). Arrows drawn near the planned props count toward the storyboard flow. The flow repair message shows the exact form to use.
- Dropped: a storyboard "no visible change" check was built and then removed. Measured benefit 0: every such error came from shows made before the storyboard step. It would have forced an extra repair on one past board. Source for the drop and its reason: `OVERNIGHT.md`, entry D2.

### Overnight 14-15 Dec 2026 (older than the daytime block above)
Jacob's to-do list for the night (his chat message): cut repairs per video; category kits; richer menu descriptions; missing-prop flow; remake the thermometer video; remake the bubbles video; grow the prop library; cleanup. Jacob asked for swarms, commits but no push, no paid runs.

Done (all committed, none pushed):
- Cut repairs per video: `d8bacb5`. The writer now fills a missing dial "to" and a misplaced action "offset" in code, checks 6-scene storyboards, and counts errors per attempt. Replay of 30 past first show replies: zero-error first try went from 15 to 18; "to" errors from 45 to 0; offset errors from 3 to 0 (OVERNIGHT.md).
- Category kits and richer menu lines: `32988c1`. The storyboard prop menu is grouped under 12 category kits, with a size guard (menu 31,895 characters then).
- Missing-prop flow: `67c837c` (tool `tools/props_wanted.py` turns `NEEDS-PROPS.md` and `props_wanted` into prop build requests) and its crash fix `7a3acdc`. Builds are started by Claude, never by the pipeline.
- Arrow fix: `ede9497`. QA now fails an arrow whose head is out of frame; the writer prompt says to aim arrows at a prop inside the camera focus.
- Storyboard reviewer fixes: `9dd3d27`. The reviewer sees the menu line of every prop the board uses; `bubble_dome` and `bubble_cluster` drop the shape param; the thermometer summary names its scale.
- Repairs no longer fail the whole run: `c8ad144`. After the last storyboard repair, open reviewer problems go on as notes instead of failing. Repair prompts list earlier fixes to keep.
- Prop library: `4e38481` (tornado, rainbow, telescope, solar_panel, bridge, and a "cube" bubble shape), `0fde1f8` (wind_turbine, microscope, candle, hot_air_balloon, crop_field, mouse), `781fbd5` (bubble can stretch, turn into a cube and go lumpy, then return to round; this was the first missing-prop build).
- Thermometer video remade (exit 0): QA passed, 0 show errors on the first try, storyboard accepted with 1 open problem (S17 "37 °C"). Critic: 8 of 19 failed before repair, 3 of 19 after 2 repairs (old version: 5 of 19, then 1 of 19). Stand-in models differ each run, so this comparison is noisy (OVERNIGHT.md).
- Bubbles video remake: MADE (exit 0). QA pass, 58 s, -15.9 LUFS. Storyboard accepted with 2 open problems (S3, S8). Critic: 7 of 21 sentences failed; both critic repairs were rolled back (one made it worse, one failed the picture check). The new bubble shapes (cube, stretch, lumps) show. Old replies are in `tmp/before-remake/`.
- Cleanup: old versions of both remade shows are backed up in `tmp/before-remake/`. A separate cleanup step is not recorded in OVERNIGHT.md: unknown.

Decisions taken overnight without Jacob (he can overturn any of them):
- Category kits are one storyboard call with the menu grouped under kit headings, not an extra "pick kits" call (an extra call costs money and time on every video).
- Missing props: a tool writes the build requests; Claude (a swarm) builds them; the pipeline never builds props itself.
- After the last storyboard repair, if no central gap is left, the writer carries on with the last board and passes the open problems to the show call as notes, instead of failing the run (`c8ad144`). Before this, 2 failed repairs stopped the whole run after the paid calls were made.
- The story.stillness and "sentence has no visible change" errors are NOT fixed by code, on purpose: a code fix would add meaningless motion.

Fixed (cause):
- The stale "Picture check (QA): warn" line with -20.1 LUFS in `review.md` came from the writer's picture check measuring an old video on disk. The writer now passes `--no-video` (`pipeline/writer.py` run_qa), so new `review.md` files show the right result. Old `review.md` files (e.g. the thermometer remake) still show the stale line.

Still open (retired route):
- story.stillness (13 shows) and "sentence has no visible change" (12) are now the top remaining first-try error cause (33 errors counted over 22 non-copy shows after the fix). Left for Jacob to decide.
- A repair can undo an earlier round's fix (thermometer S17). Repair prompts now list earlier fixes (`c8ad144`), but this is not proven fixed.
- The bubbles "balance" shot has an orange arrow head off the right edge (x 575 of 540): a real cut-off arrow that the new QA check found (OVERNIGHT.md).
- Small notes: the `props_wanted` brief can end with ".."; a bubble wobble scales only the shell, so a highlight can touch the outline at lumps 1. (The misleadingly named storyboard test is now `test_blocking_problem_after_default_one_repair_carries_on_as_open_notes` and checks the open notes.)
- The real paid cost and time run still needs Jacob (PLAN.md Phase C). No real cost number yet.
- Remaining prop wish list: unknown now (the old wish-list counts in `HANDOFF.md` are outdated).

Measured numbers:
- Props in `kit/catalog.json`: 175 (counted 17 Dec with a Python `len(d['props'])` on `kit/catalog.json`: 175 props, 16 environments; the same 175 names are the 175 files `kit/props/*.js` other than `index.js`, counted with `ls`; earlier count 172 on 16 Dec, 156 on 15 Dec; OVERNIGHT.md's baseline said 145, and the pasted handoff said 66 (OVERNIGHT.md: "not 66 as the handoff said"); both outdated).
- pytest: 475 passed (15 Dec, after the last commit).
- Node props, catalogue and bubble tests: 375 passed (15 Dec).
- The full `npm test` was NOT rerun clean overnight. Low free memory (under about 2 GB) made the browser tests fail or skip. Last full results: 761 tests, 751 pass, 9 skipped, 1 fail before any change (all 10 non-passes were memory); 830 tests after wave 2 where the only failures and skips were memory. Gallery, render and QA test files passed 30 of 30 when run alone.
- Not pushed: `main` is 10 commits ahead of `origin/main` (`git status -sb`, 15 Dec). The 10 overnight commits are `d8bacb5`, `4e38481`, `32988c1`, `67c837c`, `ede9497`, `0fde1f8`, `9dd3d27`, `c8ad144`, `7a3acdc`, `781fbd5`. Every push needs a new yes from Jacob.
- Untracked or changed but not ours to commit (`git status -s`, 15 Dec, before this edit): `HANDOFF.md`, `OVERNIGHT.md`, `shows/hail-v2/`, `shows/how-can-hail-form-on-a-warm-day/` (Jacob's), a changed `queue/music-last.json`, and the test videos `shows/how-does-a-thermometer-know-the/` and `shows/why-are-bubbles-round/` (left uncommitted on purpose). STATUS.md and PLAN.md show as changed too (this edit).

### Older notes (1-2 Dec), partly superseded
- Phase B2 is done (2 Dec: Jacob prefers the new scripts). **Next is PLAN.md Phase B3.** (Retired route: see NEXT-STEPS.md.) Phase B is the quality sign-off in free files mode: new topics run end to end with the storyboard and critic on, Jacob watches, and his notes go into `pipeline/prompts/critic_rubric_notes.md`.
- **B3 was paused (2 Dec, Jacob); whether it is still paused is unknown (Jacob's 14-15 Dec to-do list did not mention it).** One topic tried (hail), three versions. Jacob: version 2 (`shows/hail-v2`, local only) is clearly better than version 3, including the first 15 seconds and the hair dryer's placement and background (the new `hair_dryer` prop itself is good). Version 3 got no accepted critic repair. No more videos for now (weekly usage limit).
- Phase A is done (step 1: this file; step 2: README counts, KNOWN-PROBLEMS, the note under DECISIONS item 9; step 3: the critic cost estimate in `docs/WRITER.md`; step 4, the pending-topic swap: five old topics moved to `queue/samples/`, and Jacob picked five new ones, now in `queue/pending/` with the Sun topic, 6 pending). Steps come as separate commits. Check `git log` for them.
- The writer now has a storyboard step and a picture critic (sections below). Neither has been tried with a real paid model. Only files mode (a Claude Code session answers the prompts) has been used.
- SUPERSEDED by the 15 Dec counts above: tests: pytest 396 passed (measured 2 Dec 2026 on the working tree with the uncommitted Phase B2 changes); `npm test` (measured 1 Dec 2026 on `8e25ec8`) 387 tests, 387 pass, 0 fail, 0 skipped.
- SUPERSEDED (see the 15 Dec "Not pushed" line above; `git status -sb` is the source): pushed: `origin/main` is at `0084564`. `1e6cf21` (critic notes, second desert run), `8e25ec8` (PLAN.md) and the later Phase A commits are local only; check `git status -sb`. GitHub repo: `fistoka-js/fistoka-js-whatif-3d`. Every push needs a new yes from Jacob.
- The approved chameleon video for side-by-side comparison: `E:\Youtube Project\youtube-3d-pipeline\kit\render\chameleon-1080-stage2-final.mp4` (61 s, 1080x1920, Andrew +12% voice at about -32 LUFS). Read only; never write in that folder.

## Jacob's priority order (13 Nov; items 2-5 are retired route)
1. Keep this file up to date.
2. Finish round 2 until the chameleon rebuilt in the new kit is about as good as the approved video (stills and frame grids side by side, and measure voice and loudness). This comes before extra props.
3. DONE 17 Nov: three new sample videos on different topics, each made by the pipeline from a one-line topic. They were redone later (see "Sample videos").
4. DONE 17 Nov (acceptance test with a fresh Sonnet helper still open): task 9 docs for a weaker model: README, how the pipeline works, how to add a prop or environment, how to ask Sonnet or Opus to change something, known problems.
5. Leftovers from his decisions: music logistics, the -16 / -20 loudness comparison files, a Kokoro voice sample, prepared paid-test commands (see DECISIONS-FOR-JACOB.md, "Jacob's answers").

At about 90% usage: finish what is in flight, update this file and DECISIONS-FOR-JACOB.md, end cleanly.

## Done (committed)
- Audit, plan, contract: `AUDIT.md`, `PLAN.md`, `docs/SPEC.md`. Items for Jacob: `DECISIONS-FOR-JACOB.md`.
- Task 1 engine, task 2 audio, task 3 render, task 4 catalogue, task 5 picture checks.
- **Task 6, the writer.** Topic, script, fact check, voice, storyboard, storyboard review, show file, with repair loops, fallback and a free "files" mode. The script prompt and the fact-check module reuse the existing pipeline's.
- **Task 7, runner + upload + workflow.** `python -m pipeline.run` runs every step and resumes after a failure. Upload is always private and refuses unless the channel ID matches `settings.yaml`. Workflow is manual-only. Since 26 Nov (`44dfb5d`) `run.py` uploads only with a fresh passing QA of the final video.
- **First end-to-end test (task 8, first pass).** Two topics went from a one-line topic to a finished, mixed video with no hand editing. A fresh Sonnet helper played the paid model and saw only the prompt files. Moon needed 0 repair rounds, sky needed 1. Each run took about 2.5 minutes of machine time.
- Task 9 docs (17 Nov): `README.md`, `docs/HOW-IT-WORKS.md`, `docs/ASKING-CLAUDE.md`, `docs/KNOWN-PROBLEMS.md`, `docs/AUTHORING.md`, `docs/SPEC.md`. Not yet followed by a fresh Sonnet helper (the acceptance test).
- Prop-author doc fixes (`afcfd97`, 18 Nov): `docs/AUTHORING.md` and `docs/PROP-BRIEF.md` were corrected against the code (stage-space coordinates, `update(t, state)`, camera moves, shot length, the catalogue command, a control-character check).
- **Round 2 and part 5.** Engine dials, persistent subjects, the "dive" transition, the chameleon props (`lattice`, `layer_stack`, `light_wave`, `tuner`), `--story-rules`, the chameleon rebuilt from a show file. Part 3b (`36b2c0a`, 13 Nov) added: a crash fix, camera `fill` and `glide`, icon `size`, colour and longer `until`, studio background `haze` (a hazy backdrop, not a prop), a smoother camera "up" during glides, the picture check using each prop's real outline, and a closer chameleon rebuild. Writer rules are listed in "Writer rules" below.

## Storyboard step (18 Nov, `75c3233`; changed 26 and 30 Nov)
- Order now: script, fact check, voice, **storyboard**, **storyboard review**, show, checks.
- The storyboard call writes a strict per-sentence visual plan (scene, objects with look and placement, what changes, camera, on-screen text with start and end, flow directions, gaps with stand-ins, hook answer, hero, ending) to `storyboard.json` and a plain `storyboard.md`.
- A separate review call acts as a skeptical story editor: what is shown must match what is said, the hook question must be answered, every named object must be shown or flagged, flows must be physically right, text must stay long enough. A central gap uses the NEEDS-PROPS stop (exit 3). Other gaps go to `props_wanted` and a "Props wanted" list in `review.md`. Review repairs run up to 1 time by default (was 2; commit `968086f`; settable via `storyboard_repairs`). If the reviewer still lists problems after the last repair, the run carries on: those problems go to the show call as open notes (`writer.json` `storyboard.open_problems`; `c8ad144`). The run still fails (exit 1) only when the code check still finds problems or the last reply or review cannot be read.
- Labels and text end with their shot, so the prompts tell the director to repeat them in the next shot.
- The show step gets the approved storyboard. A code check feeds the repair loop (planned props present, planned text on screen near its phrase, wires and arrows flowing the planned way).
- 26 Nov (`9b6f05a`): Jacob preferred the round 3 storyboards. A second prop is used only when the words name or imply it. "Change" must be a visible event on a named object. No 3 sentences in a row with the same picture. The reviewer checks per sentence that the picture matches the words. General facts live in an optional per-prop and per-environment `notes` field, carried into the catalogue by `tools/catalog.mjs`.
- 26 Nov (`8cee77e`): every prop carries an `inside` tag (see-through, cutaway, solid or open) so the writer does not put particles inside a solid prop.
- 30 Nov (`ce6ca4c`): review problems carry `blocking` true or false (missing counts as blocking). Only blocking problems fail the storyboard. Polish notes go to `review.md`.
- 30 Nov (`bcafca5`): the review and repair prompts say a text's `ends` is a sentence number, not seconds (a reviewer had read `ends: 4` as 4 seconds).
- Settings: `storyboard` default true and `storyboard_repairs` default 1 (both in `pipeline/writer.py`; not in `settings.yaml`). With `storyboard` off the old behaviour is unchanged.
- Not tried with a real paid model.

## Picture critic (27 to 30 Nov)
- New run step `critic`, after `qa` (`6e242b8`). It takes frames per sentence and per shot start, makes one judge call (6 rules plus Jacob's notes in `pipeline/prompts/critic_rubric_notes.md`), then repairs the show (rounds and keep-best below), validates, re-renders and judges again. Files-mode resume and `--from-step` work. An unreadable reply waits for a fixed reply.
- 30 Nov (`7af02f6`): up to 2 repair rounds, and the best version is kept. A repair whose rebuild fails QA is not judged (no wasted call). Its QA findings go to the next repair. At the end the best QA-passing version is kept, or the original is restored.
- 30 Nov (`0084564`): the repair call sees the frames of the failing sentences and transitions from the last judged video. In api mode they are attached. In files mode they are listed. Each is labelled. A missing frame is skipped with a note.
- Settings: `critic: true` and `critic_repairs: 2` (in `settings.yaml` and `pipeline/settings.py`). `critic_repairs: 0` judges without repairing.
- The storyboard prompt now sees each prop's params, inside tag and notes. `NEEDS-PROPS.md` carries a build plan per missing prop for Jacob to approve. `story.subject` and the space-environment rule are warnings now, and the critic judges them.
- Not tried with a real paid model. There is no real cost number yet; `docs/WRITER.md` has an estimate (PLAN.md Phase A step 3). The pipeline now records and shows the cost per video itself, so the first paid run (needs Jacob's yes) gives the real number.

### Jacob's notes from the ice and desert test runs
- They are standing rules in `pipeline/prompts/critic_rubric_notes.md`, added in `b6a8699` (ice, 30 Nov), `b38fe9b` (desert, 30 Nov) and `1e6cf21` (second desert run, 30 Nov; `1e6cf21` is local only, after `0084564`). In short:
  - Ice run: people form shapes themselves (no separate ring drawn over them). A floating thing sits partly under the waterline. A surface freeze shows a water surface with ice forming on it. A bar graph for comparing amounts is good. Molecules locking into a lattice on cue is good.
  - Desert run: the thermometer moves on the words that name an extreme. The sky darkens on words about night. Ground layers use the terrain prop's soil cross-section. No props swinging back and forth without a reason.
  - Second desert run: the terrain cross-section as a side-to-side backdrop with the main prop in front is good. Props in front of it are fully visible above the surface. A prop changes on the words for that change, never on an unrelated line.
- The ice and desert test runs used scratch show folders (`shows/zz-*/`), which are git-ignored, so their results are not in git.
- The notes file is the standing record. The critic has only been tested with a Claude Code session answering the files, not with the real API model.

## Props and environments
- Superseded by the current counts in `kit/catalog.json` (see "Props in `kit/catalog.json`" near the top). The 1 Dec numbers below are old.
- Counted on 1 Dec: the catalogue (`kit/catalog.json`) lists 74 props and 14 environments. `kit/props/` has 74 prop files plus `index.js` and a `lib` folder. `kit/envs/` has 14 environment files plus `index.js` and a `lib` folder. (PLAN.md says 75 prop files. The README now says 74 props and 14 environments.)
- 7 new environments (29 Nov, `e383695`, cave tweak `b5f420c`): desert, arctic, street, forest, beach, cave, mountains. Each has a ground for props, and notes on which topics it suits. Options: desert, beach and mountains `time` (day or sunset); arctic and street `time` (day or night); forest `season` (summer or autumn); cave `skylight` (a daylight shaft, on or off). The writer is told to pick the background that matches the place, and studio or lab only for abstract mechanism scenes. Approved shows render identically. The older 7 are space, studio, sky, underwater, micro, lab and planet_surface.
- New props, all in `kit/props/` and the catalogue: `marshmallow` (23 Nov, toast and squish), `magma_chamber` (23 Nov, cutaway volcano), `haze` (the prop `kit/props/haze.js`, not the studio background haze), `debris`, `hail`, `sparks` (26 Nov; particles are now only for tiny things), `crater`, `bullet` (29 Nov).
- Reworked: `rock` (chiselled boulder, own glow), `arrow` (flat 2D-style), `iceberg` (angular by default; `tank: true` shows the bulk under a soft see-through sea with no box), `planet` (ocean bump: `ocean`, `ocean_lon`, `ocean_lat`, `ocean_color`), `lattice` (arrangement `hex` for ice), `lightning` (`from`/`to` runs the bolt from the cloud underside to a target). Brain uses `pulse` and house uses `lit`. The battery has a small "-" mark on its base cap.
- Checks added (`44dfb5d`): QA fails solid props that overlap on screen and touch in 3D. A story rule on ground life in a space shot is a warning (`6e242b8`), and the critic judges it. The writer auto-fixes too-short text without using the review repair, and retries low-memory QA and flags it.

## Longer scripts and bigger captions (18 Nov, `eabff15`)
- Scripts are 180 to 195 words (aim 186). The voice is about 55 to 59 s, capped at 60 s. Up to 62 s is accepted with a note. Over 62 s fails clearly. A word floor stops the shorten step (and a rewrite after it) from cutting a script too short. The floor is checked in code with a 5-word tolerance.
- The script ends with the payoff that answers the hook and then a spoken "comment your answer below" line. The beat rules check it.
- The video keeps a 2.5 s tail after the last word. `demo-sky` and `demo-dial` keep 0.4 and the gallery pins 0.4. The longest video is 64.5 s.
- Captions: font about 15 percent bigger, raised about 7 percent of the frame. The safe area at the bottom is 28 percent. Caption chunks are at most 19 characters, so they cannot wrap to 3 rows.
- A new test checks every non-scratch show folder, with tests for the floor, the 62 s rule and the tail constants.
- That commit's review hit the 8-round cap with no known code bug. The last pass was checked by diff only.

## Sample videos
In `E:\Youtube Project\whatif-3d\shows\`.
- **Current set (round 3 storyboards with the newer props, restored 26 Nov, `51cb0b7`).** Jacob preferred the round 3 storyboards (commit `342b0e0`) but the newer props. Each folder was restored from `342b0e0` (script, voice, words, notes) and its `show.json` rebuilt on that story. The newer storyboard files were dropped, because they described the newer scripts. Commit-time checks: `--story-rules` 0 warnings, QA pass for all three.
  - `volcano-erupt` ("Why do volcanoes erupt?"): `magma_chamber` cutaway, grassy night background, gauge above the volcano, eruption spray and plume, rising magma and pressure shown. Script 161 words, voice 51.50 s. Video `shows\volcano-erupt\out\volcano-erupt-final.mp4`.
  - `earth-stops-spinning` ("What if Earth stopped spinning?"): the ocean bump climbs to the north pole on the front face, a row of small rocks at the equator for dry land, a real marshmallow prop. Script 175 words, voice 51.17 s. Video `shows\earth-stops-spinning\out\earth-stops-spinning-final.mp4`.
  - `battery-bulb` ("How does a battery light a bulb?"): the out wire leaves near the battery base (the minus end), the return wire goes to the plus cap, bigger pedal and wheel analogy. Script 169 words, voice 52.49 s. Video `shows\battery-bulb\out\battery-bulb-final.mp4`.
  - Word counts and voice lengths are from the 17 Nov round 3 run that `51cb0b7` restored. These scripts are shorter than the new 180 to 195 target.
  - Each folder has a frame grid at `shows\<slug>\out\stills\sheet.jpg`. The `out` folders are not in git, so I did not re-check that the videos on disk match the restored shows.
  - The writer prompts were changed on 26 Nov to match (`f45f4e1`): electrons leave the negative end of the battery, and `test_prompt_rules` pins it.
- Round 1 samples: `moon-gone\out\moon-gone-final-music.mp4` (39 s, -16 LUFS, with music) and `sky-blue\out\sky-blue-final-music.mp4` (38 s). Frame grids: `moon-gone\out\stills\sheet.jpg`, `sky-blue\out\stills\sheet.jpg`. The old kit's sky-blue for comparison: `E:\Youtube Project\_fable_work\out\sky-blue-head.mp4`.
- `shows\black-hole-light\NEEDS-PROPS.md`: "How does a black hole bend light?" stopped at the script step with code 3 (no prop can show light bending).
- Jacob's verdict on the first samples (by 12 Nov, `8746f8d`): the pictures do not match the script well; not as good as the chameleon video. The samples are slideshows of objects; the chameleon video follows one changing mechanism. Details: PLAN.md, "Round 2 finding".
- Jacob's verdict on the round 2 samples (17 Nov): he likes the look, the colours and one consistent hero prop. He asked for a real wire in the battery video, no bounce from pulses, Earth that really stops, longer videos, and less shaking and swelling. These led to the wire prop (`39b78fe`), the pulse and shake caps, the planet `spin` tip and the longer scripts.
- Nobody has listened to the audio of any sample. No record in git or the files of Jacob's watch of the restored set beyond his choice in `51cb0b7`. Earth's stopping cannot be checked from stills.

## Writer rules (still current)
- 24 Nov prompt rules: the script must deliver its hook, circuit wires circulate, particles inside props, and every unit number gets text on screen (`af39fe2`). Planet ocean bump placement so it reads as a swell (`4391698`).
- The script call asks for a beat list: for each sentence, the subject on screen, what visibly changes, and the dial that drives it. Beat word checks use a short fixed list of exact phrases (Jacob's decision, 16 Nov).
- A sentence with no visible change gets at most one rewrite per run. The same check runs after a fact-check redraft and after a shorten (reworded text from a shorten is fact-checked again before it is voiced).
- A pulse or shake is emphasis only and does not count as a visible change. The prompt caps pulses at 3 and shakes at 2 per video, never twice in a row on one prop.
- Model-written shows are checked with `--story-rules`. A show is "ok" only with no errors, no "too many scenes" warning, no "no persistent subject" warning, and at least one dial bound to two or more things.
- If no prop can show the mechanism (`feasible: false`), the writer writes `NEEDS-PROPS.md`, exits with code 3, and the topic goes to `queue/needs-props/`.
- A fallback (slideshow) show counts as a failed topic in `run.py` unless `--allow-fallback` is given, and upload refuses a fallback show.
- Files mode (no API) works. A fresh agent must read the whole worked example; `docs/WRITER.md` says so.
- Script shape (Phase B2, done 2 Dec): hook = ONE short question, payoff answers it, the comment line comes last; `shape_problems` (which includes the comment-last check; `hook_and_comment_problems` covers the hook and an early comment request) sends a script back for a rewrite if not. Jacob's own writing notes live in `pipeline/prompts/script_notes.md` and are read by the script step and the storyboard reviewer.
- Wire prop (`39b78fe`, 17 Nov): `kit/props/wire.js`, a cable between two points with a `lift` bend, a floor clamp, end caps, an animatable `current` that sends charge dots along it, recolouring and labels at the middle. Auto-framing includes the lift. The circuit facts (battery 0.79 x its size tall to the cap top, bulb exactly its size, filament 0.65 x) live in the per-prop `notes` (for example `kit/props/battery.js`). `tests/part3b.test.mjs` checks them against the real props and `tests/py/test_prompt_rules.py` checks the prompt side. Leftovers are in `docs/KNOWN-PROBLEMS.md`.

## Not done

**22 Dec:** still open: the public or private question; no second channel, no `channel_id`, no upload, nothing on Instagram or Facebook; scheduling (now on this PC, with Jacob approving); confirming the music source. Retired route: Phases B to D, the paid API run, everything about GitHub workflow runs, and the prop-pipeline leftovers below.

- The repo public or private question (PLAN.md Q1) is still open: Jacob has not answered.
- Phase B onward (PLAN.md): the quality sign-off, one paid API run, scheduling, publishing, and the rest of Phases C to G.
- Never run for real (details in PLAN.md, "Never run for real"): no paid API call, `produce.yml` and `render-test.yml` have never run on GitHub, no upload (the second channel does not exist and `channel_id` is empty), nobody has listened to the sound effects.
- Missing for hands-off running (details in PLAN.md, "Missing"): no schedule, private uploads only, no music on GitHub runs, the workflow does not commit `shows/<slug>/`, no topic supply, no real cost number yet (the pipeline records it; needs one paid run), nothing posted to Instagram or Facebook.
- Work from Jacob's answers, none started: music files for GitHub runs, loudness as one named setting plus a -16 and a -20 comparison file, the paid-test commands, committing `shows/<slug>/` from the workflow, checking `docs/CHANNEL_SETUP.md`, a Kokoro sample.
- Check `E:\Youtube Project\notes\project-notes-3d-and-animation.md` against AUDIT.md. The lead read a summary only. It may change the Audio Library redistribution concern and the note about the 2D track decision.
- Docs acceptance test (a fresh Sonnet adds a prop and a show from the docs only): not done.
- Chameleon render in `shows/chameleon/out/` is stale. `chameleon-final.mp4` is dated 13 Nov and `show.json` changed on 17 Nov.
- Still visibly different from the approved chameleon video after round 2 part 3b (lead's opinion from frames, 13 Nov, not re-checked since): no leaf backdrop, no section headings at the top, smaller tuner, darker middle backgrounds, smaller chameleons in the "emotions" part. Notes: `docs/briefs/part3b-open-review.md`.
- Jacob's watch of the restored round 3 samples is not recorded (see "Sample videos").
- Caption stills were not re-checked on the `eabff15` code (memory was under 2 GB then). The browser tests skip on low free memory (`checkFreeRam` in `tests/browser.test.mjs` and `tests/gallery.test.mjs`); the 1 Dec `npm test` run passed all 387 with 0 skipped, so they ran on current code.

## Known problems
The list lives in `docs/KNOWN-PROBLEMS.md` (grouped: writer, engine and props, picture checks, audio, workflow). It includes the wire dark wedge, the missing wire label test, and the RAM item.
- Removed from `docs/KNOWN-PROBLEMS.md` on 1 Dec as fixed: both repos only on this PC (pushed 13 Nov, `DECISIONS-FOR-JACOB.md` items 1 and 2; `git remote -v` shows the `origin` for this repo); the `qa.mjs` crash counted as a normal step (`44dfb5d`: `run.py` now fails the step when no new `qa.json` is written); floating props sinking into the ground (`061d965`, 12 Nov: `show_system.md` tells the writer to lift `[floats]` props); plain rocks (`318f01b`, new rock prop). Reworded: the picture-check wait on low memory (retry added in `44dfb5d`). The old 2-chunk render test line was a duplicate marked superseded, so it was dropped with no fix commit.

## How to continue

Now: read [NEXT-STEPS.md](NEXT-STEPS.md) and [docs/CUSTOM-SCENES.md](docs/CUSTOM-SCENES.md). The paragraph below is the 15 Dec instruction (retired route).

First read the "Overnight 14-15 Dec 2026" block at the top and `OVERNIGHT.md` (check whether the bubbles remake finished). Then say: "Read STATUS.md and PLAN.md. Phase B of PLAN.md is next: quality sign-off in free files mode. Phase A is done: `queue/pending/` holds 6 topics (the Sun one and five that Jacob picked). Jacob sets the number of topics and watches each one. Do not run anything paid. Pushes need a new yes from Jacob each time."

## History
Older statements, replaced by the sections above.
- Critic first design (`6e242b8`, 27 Nov): one repair call, rolled back if QA failed or the verdict got worse. `7af02f6` replaced it with 2 rounds and keep-best.
- 25 Nov remakes of the three sample topics (`26a63bd` Earth, `40825ee` battery, `76ce5d2` volcano) were replaced by the round 3 restore `51cb0b7`. The restored set is the 17 Nov round 3 version, `342b0e0`.
- Older test counts, all superseded: 150 to 302 pytest and 227 to 337 `npm test` between 12 and 26 Nov. Current counts are at the top. The catalogue was 65 props and 7 environments at task 4; it later became 74 and 14 (superseded: see "Props in `kit/catalog.json`" near the top for the current counts).
- Older push note (`origin/main` at `7ae363f`): replaced by the "Pushed" line at the top.
- Storyboard repair default: 2, then 1 (`9b6f05a`, 26 Nov), then 2 again (`ce6ca4c`, 30 Nov). Same commit `9b6f05a`: the "1 or 2 supporting props per scene" rule was removed and one-video recipes left `show_system.md`.
- Ground life in a space shot was a story-rule error (`44dfb5d`) before it became a warning. Brain `glow` and house `glow` were renamed `pulse` and `lit`. Video tail was 0.4 s and bottom safe area 24 percent before `eabff15`.
- Script length target: 150 to 175 words and a 55 s cap (16 Nov), 165 to 180 (17 Nov), 180 to 195 with a 60 s cap (18 Nov, `eabff15`).
- Doc fixes that sat in "Not done" until 1 Dec were all made by `afcfd97`. The old list said 8 problems but wrote down only 7; all 7 are fixed.
