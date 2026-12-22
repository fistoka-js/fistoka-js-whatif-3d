# PLAN (written 2026-11-11 by Fable; path to the automated channel added 2026-11-30; music, writing and voice added 2026-12-01; updated 19 Dec)

## Main route from 22 Dec 2026 (read this before anything below)

- Jacob approved a new style on 22 Dec: **one custom 3D scene per topic**, made in Claude Code on this PC, with no paid API. The to-do list is [NEXT-STEPS.md](NEXT-STEPS.md). The recipe is [docs/CUSTOM-SCENES.md](docs/CUSTOM-SCENES.md). Tools are in `tools/custom/`, the shared starter in `shows/_scene-starter/`, reusable pieces in `shows/_parts/`.
- **The old prop pipeline is retired as the main route.** The rest of this file is kept as history. "Retired route" marks what no longer applies.
- **Still used from the old pipeline:** the voice step (`pipeline/voice.py`, run by `tools/custom/revoice.py`) with its word timings, and the sound mix of voice, music and sound effects (`pipeline/mix.py`, run by `tools/custom/mix.sh`).
- **Captions:** the new route draws its own (`shows/_scene-starter/stage.js`), timed by those word timings.
- **Upload:** `pipeline/upload.py` is kept for later. Nothing in `tools/custom/` calls it.
- **Changed since the 19 Dec block below:** `main` was pushed on 22 Dec (NEXT-STEPS.md), and the Kokoro voice and polish work is committed, both off by default (`d95dd52`).

Read this first. Then `STATUS.md` (its text says 15 Dec 2026; git shows its last commit on 17 Dec). The "Where things stand" section below starts with a 19 Dec block. Under it is the 30 Nov check, with an overnight block of 15 Dec; its "(1 Dec: ...)" notes say what changed by 1 Dec. Older lines that 19 Dec replaced are marked "superseded".

## The goal (from Jacob's decisions, not invented here)

- **3D Shorts are the main video type** (29 Oct). They are tested on **their own second YouTube channel**, next to the Pexels channel "Curious Cortex", as a two-channel test (30 Oct).
- **The channel runs by itself.** It should script, make and post faceless videos automatically and earn from views. The budget is about **US$30 a month** in total (16 Nov). YouTube comes first. Instagram and Facebook Reels come later and get the same file. TikTok pays nothing in Canada, so it is for audience only and comes last (`claude/alternatives-analysis-2026-11-16.md` in the Claude Project).
- **Quality bar:** chameleon-level videos, where one mechanism changes on the spoken words and is not a slideshow. Fully automatic runs only make topics the kit can really show. Other topics go to `queue/needs-props/`, and their props are built in regular Claude Code sessions (DECISIONS-FOR-JACOB.md item 7c). (Retired route: the kit-only topics, `queue/needs-props/` and prop sessions.)
- **Later:** long-form videos from the same engine, once Shorts run with no one touching them. Long-form is where views pay meaningfully.

## Where things stand

**19 Dec 2026 (sources: `git log`, `git status -sb`, `kit/catalog.json`, `docs/PIPELINE.md`, `pytest`, `shows/`):**
- **Commits:** 88 since 1 Dec (`git log --since=2026-12-01`). `main` is 19 commits ahead of `origin/main`; nothing has been pushed.
- **Tests:** pytest `tests/py`: 576 passed on 19 Dec (supersedes 366 and 475 below). `npm test`: not run on 19 Dec.
- **Props:** `kit/catalog.json` lists 175 props, 16 environments and 18 actions, counted 19 Dec (supersedes 74 and 156 below). Growth since 1 Dec: animals, body, kitchen, optics, ocean and salt props, with the ocean-salt batch (river_mouth, rain, sea_cutaway) in `55af8eb` and the calm-sea fixes in `72ceb59`.
- **Checks before the render:** `tools/lib/prerender-rules.mjs` now names 8 story rules, among them `story.below-floor` (props sunk below the floor, `ec81a01`), `story.leftover`, `story.ground-layer`, `story.inside-ground` and `story.background-leftover`. The writer prompts and the critic notes mention them.
- **Picture preview (new, `d1fc22e`, 18 Dec):** a step `preview` now runs between `timeline` and `render`. It runs the picture critic and its repairs on still pictures, so a bad show is caught before the long render. A show that still fails stops with exit 7 and names the failing sentences. The critic after the render now also fails closed: a failing video is never marked finished and never uploaded. Described in `docs/PIPELINE.md` and `docs/HOW-IT-WORKS.md`. **It has not yet run on a real show.** Each video now pays at least two judge calls (preview and critic) instead of one; the real cost is unknown.
- **Music (Phase B1):** the mood-matched pick and per-track start point exist (`be3c780`, 1 Dec; `pipeline/music.py`, `pipeline/mix.py`). 15 tracks are in `assets/music/LEDGER.csv`; 5 are marked `unusable` in `assets/music/tracks.yaml`: 4 switched off by Jacob as too dark (1 and 2 Dec, commits `7a07a03`, `ecda1b0`), and 1 already off before that with no reason recorded. The ledger still says the Audio Library source is inferred and the owner has not confirmed it. The mp3 files are ignored by git, so GitHub runs have no music yet.
- **Voice (uncommitted work, not by this session):** `git status` shows changes in `pipeline/voice.py`, `settings.yaml` and `tests/py/test_voice_align.py`, and new files `pipeline/kokoro_worker.py` and `tests/py/test_voice_kokoro.py`. By the files: a setting `tts_provider` (edge or kokoro; the file says edge) in a new `writer:` block; Kokoro would run on this computer under a separate Python 3.12 (`.venv312`) and the Edge voice is the fallback if it fails; an optional "polish" (pauses, equaliser, compression, loudness, room tone) that is off. The committed voice is still Edge TTS `en-US-AndrewNeural`. Whether this work is finished or reviewed is unknown. The Edge licence risk stays.
- **Test videos (in `shows/`, not in git):** `notes-salt-orig` and `notes-ocean2`, each with known picture failures (below, Phase B3).
- **Phases C, D, E, F and G:** not started. Nothing is pushed, no paid run, no workflow run, no channel, no upload (`git log` shows no commit that starts any of them; `channel_id` and the workflows were not checked again on 19 Dec).

### Older status (30 Nov, with later notes; checked 2026-11-30 against the GitHub repo at commit `0084564`)

**Built and working (checked in a fresh clone, 30 Nov):**
- (Superseded by the 19 Dec block: pytest is now 576.) `npm test`: 387 of 387 passed. pytest: 365 passed, 1 deselected (network) on 30 Nov; on 1 Dec, 366 passed with nothing deselected (`.venv/Scripts/python.exe -m pytest tests/py -q`). The working tree stays clean after the tests (the catalogue regenerates the same).
- (Superseded: 175 props and 16 environments on 19 Dec.) Kit: 74 prop files and 14 environments (`kit/props/` held 74 prop files plus `index.js` on 30 Nov, so 75 was wrong). The 7 added on 29 Nov are desert, arctic, street, forest, beach, cave and mountains. The README still says 65 props and 7 environments. (1 Dec: README now says 74 and 14, `f671470`.)
- Writer: script, then fact check, then voice, then **storyboard**, then **storyboard review**, then show file, with repair loops (added 18 Nov). As of 30 Nov, only blocking review problems fail the storyboard, and it gets 2 repair rounds.
- **Picture critic** (27 to 30 Nov): it looks at one frame per sentence of the finished video and judges it against 6 rules plus Jacob's own notes (`pipeline/prompts/critic_rubric_notes.md`). Then it repairs and re-renders up to 2 times and keeps the best version. Repair calls now see the failing frames.
- Runner (`pipeline.run`) with a queue, resume and private upload behind a wrong-channel guard. GitHub workflow `produce.yml` (manual trigger only).
- Samples: volcano-erupt, earth-stops-spinning and battery-bulb are on their round 3 storyboards with the newer props (26 Nov, Jacob's choice). Jacob also ran ice and desert test topics locally and turned his notes into critic rules (30 Nov). Those test folders are not in git.

**Never run for real (built, but proven only with fakes or in files mode):**
- No paid API call has been made. `settings.yaml` is set to `llm_mode: files`, which means a Claude Code session answers the prompts. The GitHub workflow runs `--llm api`.
- The GitHub workflow has never run. Neither has `render-test.yml`.
- No upload has been made. The second channel does not exist yet, and `channel_id` in `settings.yaml` is empty, so every upload is refused.
- Nobody has listened to the sound effects.

**Missing for a channel that runs by itself:**
- No schedule. Both workflows are manual only.
- Uploads are always **private**. Someone has to publish each video by hand in YouTube Studio.
- **No music at all yet** in the 3D videos (sound effects only). There is no track library, the pick is not by mood, and there is no route for GitHub runs. Now Phase B1, Jacob's priority.
- **The writing needs better hooks and endings** (Jacob, 1 Dec). Now Phase B2.
- The workflow does not commit `shows/<slug>/`, which Jacob approved on 13 Nov (DECISIONS item 7b). Scripts and voices disappear with the 7-day artifact.
- No way to supply topics. Six topics were in `queue/pending/` from 12 Nov. On 1 Dec, `22bfb3e` moved the four made sample topics and "black hole bends light" (known to need props) to `queue/samples/`, and `40117e8` added the five topics Jacob picked. `queue/pending/` now holds those five and "what if the sun vanished for a week" from 12 Nov (`85c3f42`). There is no topic suggester and no warning when the queue runs low. The Pexels repo has both.
- No real cost per video exists yet, because no paid run has been made. The pipeline now records and shows the cost of every paid call (`Cost for this video` in `review.md`), so the first paid run, which needs Jacob's yes, gives the real number. Until then, the estimate in `docs/WRITER.md` (about $0.28 typical on Sonnet with the storyboard) now has a picture critic estimate too (`fa077bd`, ESTIMATE rows): about $0.35 typical and about $1.62 worst case, both with the storyboard. The critic adds a judge call with images and up to 2 repairs, each with another judge call, plus up to 2 extra renders.
- Nothing posts to Instagram or Facebook.

**Overnight 14-15 Dec 2026 (source: `git log`, `OVERNIGHT.md`; 10 local commits, none pushed; on 19 Dec it is 19 commits ahead, still none pushed):**
- Done: cut repairs per video (`d8bacb5`); category kits and richer menu lines (`32988c1`); missing-prop tool `tools/props_wanted.py` (`67c837c`, fix `7a3acdc`); out-of-frame arrow check in QA (`ede9497`); storyboard reviewer sees prop menu lines (`9dd3d27`); open reviewer problems no longer fail the run after the last repair (`c8ad144`); props `4e38481`, `0fde1f8`, `781fbd5` (catalogue now 156 props, counted 15 Dec, so the "74 prop files" line above is superseded); thermometer video remade (see STATUS.md).
- Bubbles video remake made (see STATUS.md). The story.stillness and "sentence has no visible change" story-rule errors are the top remaining first-try error cause; left for Jacob. The stale "Picture check (QA): warn" loudness line in `review.md` (-20.1 LUFS shown, final file is -16 LUFS); both remake videos show the same stale loudness line (bubbles -20.3 shown, final -15.9). The real paid cost and time run needs Jacob (Phase C). The full `npm test` was not rerun clean overnight (low free memory); pytest 475 passed and node props/catalogue/bubble tests 375 passed on 15 Dec.

**Out of date or inconsistent (docs, not code):**
- `STATUS.md` ends on 17 Nov. (1 Dec: fixed in `3240efd`.)
- The repo is **public** on GitHub, but DECISIONS item 9 still says private. See open question Q1. (1 Dec: STATUS no longer says private; its line 103 says Q1 is open.)
- The README's prop and environment counts are out of date. `docs/KNOWN-PROBLEMS.md` still says "both repos exist only on this PC" (they were pushed on 13 Nov). STATUS's "Not done" list still includes the doc fixes that `afcfd97` made on 18 Nov. (1 Dec: fixed in `f671470` and `3240efd`.)
- `produce.yml` exits red on code 3 (every topic needs props). This is a known problem.

## Path to the automated channel (in order)

Each phase needs the one before it unless it says otherwise. Order agreed 1 Dec: A, then B1 (music), then B2 (writing), then B3 (sign-off). Voice is later. "Jacob" means only Jacob can do it: pushes, paid calls, accounts, secrets and uploads. (22 Dec: this phase order is replaced by [NEXT-STEPS.md](NEXT-STEPS.md).)

### Phase A: tidy up (free, Claude Code, about one session), DONE 1 Dec
1. Bring `STATUS.md` up to date with 18 to 30 Nov: storyboard, critic, new environments and props, the restored round 3 samples, and the ice and desert runs.
2. Fix the stale docs listed above: README counts, KNOWN-PROBLEMS, STATUS's "Not done" list, and DECISIONS item 9 once Q1 is answered.
3. Add the critic's calls to the cost table in `docs/WRITER.md`, marked as an estimate.
4. Replace the 6 old pending topics with new ones. Move the four that were already made and the black-hole topic out of `pending/`, or keep them as known tests if Jacob prefers.
- Done when: STATUS matches the repo, and the tests still pass.
- Done 1 Dec: step 1 is `3240efd`; step 2 is `f671470` (README and KNOWN-PROBLEMS; DECISIONS item 9 waits for Q1, which is still open); step 3 is `fa077bd`; step 4 is `22bfb3e` and `40117e8`.

### Phase B1: music (PRIORITY, Jacob 1 Dec; starts right after Phase A)
**Status 19 Dec (from `git log` and the files):** steps 1 and 2 are done locally (`be3c780`, 1 Dec): 15 ledgered tracks, a mood-matched pick that avoids the last track, and a start point per track; 5 tracks are marked unusable: 4 were switched off by Jacob as too dark (1 and 2 Dec, `7a07a03`, `ecda1b0`), and 1 (`laniakea.mp3`) was already unusable at `be3c780` with no reason recorded. Still open: Jacob's confirmation of which files are Audio Library (the ledger says "inferred ... owner has not confirmed"), step 3 (GitHub route, Q7) and whether Jacob approved the level by ear (no file says so; unknown). The text below is the original 1 Dec plan; "Today" means 1 Dec.

**22 Dec:** the music files and the mix are still used (`tools/custom/mix.sh`), and confirming the Audio Library source is still open (NEXT-STEPS.md, section 3). The pick by the runner and the GitHub route are retired route.

Today the 3D videos have sound effects only. `pipeline/mix.py` already mixes a music bed (19 dB under the voice, 1 s fade in, 2 s fade out) when the runner finds a track listed in `assets/music/LEDGER.csv`. What is missing:
1. **Tracks.** Reuse the YouTube Audio Library tracks Jacob already downloaded for the Pexels repo (`music/` there, with measured `start_at`, `gain_db` and mood tags in `music/tracks.yaml`). Only Audio Library tracks, never the Pixabay-looking files (DECISIONS item 4). **Jacob confirms which files are Audio Library**, and each gets one ledger row. Leave out tracks that `tracks.yaml` marks `unusable`.
2. **Pick by mood, not by name.** The runner now picks "by a fixed choice from the slug". Instead:
   - the script step returns a `music_mood` (a short fixed list, the way the Pexels repo does it);
   - the picker scores each track's tags against that mood (Pexels: +10 for a match) and avoids the track used last time;
   - the mix starts each track at its measured `start_at` (mix.py has one global `music_start` today).
   Copy the logic. Do not change the Pexels repo.
3. **Get the files to GitHub runs** without committing them, because this repo is public. Proposal (Jacob decides, Q7): a small **private** repo (for example `fistoka-js/music-library`) holding the mp3s, `tracks.yaml` and the ledger. The workflow checks it out with a read-only token stored as a secret. Alternatives: a private release asset, or no music on GitHub runs.
4. **Listen.** Remix the three round 3 samples (volcano, earth, battery) with music and no other changes. Jacob listens for track choice, level under the voice and a clean start and end. A track shorter than the video loops with a hard cut (KNOWN-PROBLEMS), so check the track lengths too.
- Done when: every new video gets a mood-matched, ledgered track locally, Jacob approves the level by ear, and the GitHub route is decided. The route is built in Phase D.

### Phase B2: better writing (hooks and endings; Jacob 1 Dec) — retired route (done 2 Dec; new scripts follow `tools/custom/script-rules.md`)
The script prompt (`pipeline/prompts/script_system.md`) came from the Pexels pipeline. All later tuning went into the pictures. Two concrete weaknesses compared with the research below:
- **The hook is answered too early.** The prompt's own example settles the belief in sentence 2 ("That's the thing, they actually don't."), and step 2 ("Here is what really happens") follows right after. That closes the viewer's question in the first seconds.
- **The ending is a new question,** not the payoff of the first one.
Steps:
1. Turn the research below into prompt rules. Keep every existing rule (length, one subject, a visible change per sentence, facts, deliver the hook):
   - the hook opens one specific question in the first sentence (short, naming the subject);
   - the body explains the mechanism but holds back the full answer;
   - a second, smaller question opens about a third of the way in;
   - the payoff answers the hook in plain words near the end;
   - then ONE call to action, the comment question, after the payoff, never before it.
   Optional, to test: a last line that leads back into the first line, so a replay feels continuous.
2. Add `pipeline/prompts/script_notes.md`: Jacob's standing notes on writing, read by the script step and the storyboard reviewer the same way `critic_rubric_notes.md` works for pictures. Start it from the research. Jacob can add his own sources and notes to it at any time.
3. Add checks the writer can test in code where possible (for example: the payoff sentence names the hook's subject; the comment line comes after it). Everything else goes to the storyboard reviewer.
4. Regenerate the same 3 sample topics' scripts only (files mode). Jacob compares old and new scripts side by side before anything is rendered.
- DONE 2 Dec (e21b7f6; Jacob compared the three scripts and prefers the new ones).
- Done when: Jacob prefers the new scripts. Real proof comes later, from YouTube's "viewed vs. swiped away" and retention numbers once the channel is live (Phase F).

### Phase B3: quality sign-off in free files mode (Jacob watches) — retired route
Needs B1 and B2.
1. Run 3 to 5 new topics end to end (`pipeline.run --llm files --no-upload`) with music, the new script rules, the storyboard and the critic on, and with no hand edits. **This is a proposal; Jacob sets the number.**
2. Jacob watches each one and adds standing notes to `critic_rubric_notes.md` (pictures) or `script_notes.md` (words). Fix the prompts or props only for problems that come up more than once.
3. Write down the bar in this file. For example: "N fresh topics in a row that Jacob would publish as they are."
- Done when: the bar is met. **This is the main gate.** Paying per video only makes sense after it.
- Dependency: the critic's judgement has only been tested with Claude Code answering the files. Phase C checks it with the real API model.
- **Status 19 Dec: this is the current phase.** The bar is set by Q2 (ideally 10 fresh publishable videos in a row, 5 at the least). Videos met so far: none are recorded as publishable in this file. Test videos now (in `shows/`, not in git), with the failures still open (from the critic, as given on 19 Dec):
  - `notes-salt-orig`: the road floats like a slab in white fog on the arctic environment (sentences 1, 14 and 15); the ice cube stays whole and the scale hardly tips (sentence 10); two people overlap (sentence 11).
  - `notes-ocean2`: in sentence 8 the pot and stove are tiny, the vapour is faint and no salt is left behind; transition 11 has smeared clouds and a blocky sea band.
  - The new preview step (`d1fc22e`) has not yet run on a real show.
  - Next steps, in order: (1) fix the floating road slab on arctic in the system, not by hand edits; (2) rerun salt and ocean through the preview step; (3) fresh topics toward the bar.

### Voice: later (Jacob 1 Dec)
Not part of Phase B. Kept on the list:
- the Kokoro comparison sample (DECISIONS item 3);
- the words-per-second mismatch (KNOWN-PROBLEMS);
- Edge TTS's missing commercial licence.
Pick it up before monetisation matters, or earlier if Jacob hears a problem.
- **Status 19 Dec:** the committed voice is Edge TTS `en-US-AndrewNeural` (`pipeline/voice.py` at HEAD; `4c63752`, 3 Dec, undid an earlier Kokoro switch). Another session has uncommitted Kokoro and "polish" work (see the 19 Dec block above); this file does not call it done. The Kokoro comparison sample is therefore partly addressed in code but nothing is decided. The Edge licence risk stays.
- **22 Dec:** still applies. The next step is testing Azure's Andrew voice with a paid-tier account (NEXT-STEPS.md, section 3).

### Phase C: one paid API run (Jacob runs it) — not started on 19 Dec — retired route
(The cost estimate in step 1 does not yet include the preview step's extra judge calls, see Risks.)
1. Prepare the single command and a cost estimate that includes the critic (DECISIONS items 7 and 7a, still to do). Jacob runs it at the `!` prompt. Still open on 15 Dec: the real cost and time run needs Jacob. Note: `c8ad144` changed the last storyboard repair. If the board passed the code check and has no central gap, the run carries on with the reviewer's open problems as notes instead of failing.
2. Measure the real cost per call from `writer.json` and the critic's cost lines. Compare it with files mode on the same topic.
3. Optional, prepared but not run: Haiku for the script and fact check with Sonnet for the show (7a option b), and Haiku for everything (7a option c).
- Done when: there is a measured cost per video, and Jacob has chosen a model mix that fits the $30 budget (see "Money").

### Phase D: first real GitHub run, with no upload (Jacob pushes and sets a secret) — not started on 19 Dec — retired route
(`d1fc22e` changed `.github/workflows/produce.yml` by one comment line only: it now says exit code 7 (a topic failed the picture critic, even if another video was made) turns the run red; no logic changed. The 60-minute timeout must now also cover the preview step.)
1. Before the run, make the workflow changes:
   - Commit `shows/<slug>/` back to the repo (item 7b), but never `out/` or music.
   - Treat exit code 3 as a non-failure, or as a warning.
   - Check that the 60-minute timeout covers the worst case (writer, then up to 3 renders and 3 mixes and QAs when the critic repairs twice).
2. Decide how GitHub runs get music (item 4, still to do: a private repo with the files, a release asset, or no music on the 3D channel). The files must never go into this repo while it is public.
3. Jacob pushes, adds the `ANTHROPIC_API_KEY` secret, and runs `produce.yml` with upload off. Look at the artifact: the video, `review.md`, the QA sheet and the log.
- Done when: one green run, a video as good as a local one, and measured minutes. A public repo gets 4-vCPU runners with free, unlimited minutes. A private one gets 2 vCPU and about 2,000 minutes a month.

### Phase E: the channel and the first upload (Jacob) — not started on 19 Dec
**22 Dec:** still applies: create the channel, set `channel_id`, check the guard, upload privately. The GitHub workflow parts (the `YOUTUBE_TOKEN_B64` secret, "Run the workflow", "uploaded from GitHub") are retired route.
1. Create the second channel and pick its name. The Pexels channel is also being renamed, so choose both names together.
2. Follow `docs/CHANNEL_SETUP.md` steps 3 to 6: log in, set `channel_id`, check the guard, add the `YOUTUBE_TOKEN_B64` secret, and set the Google consent screen to "In production" so the login does not expire every 7 days.
3. Run the workflow with upload on, then publish the private video by hand.
- Done when: a video uploaded from GitHub sits privately on the right channel.

### Phase F: hands-off running — not started on 19 Dec
**22 Dec:** the goal still applies in a new form: Claude starts videos on a schedule on this PC, and Jacob approves before anything goes public (NEXT-STEPS.md, section 5). The GitHub `cron`, the topic suggester for the catalogue, the missing props and the critic checks below are retired route.
1. **Schedule:** add a `cron` to `produce.yml` at the cadence Jacob chooses (Q4). Keep it away from the Pexels run times, and keep the no-push-on-run-morning rule.
2. **Publishing:** keep private uploads with manual publishing, or switch to scheduled public publishing (Q3). Truly hands-off needs the second option. It is also the riskiest one, because nobody looks at a video before viewers do.
3. **Topic supply:** port the Pexels repo's queue-low warning and its topic suggester (a GitHub issue with checkboxes, then an "add-to-queue" label). Ask it for topics the catalogue can show.
4. **Missing props** (tool half done 15 Dec: `67c837c`, `7a3acdc`; first build was the bubble morphs, `781fbd5`): a regular Claude Code session builds the most-requested items from `queue/needs-props/`, using the "build a missing mechanism" prompt in `docs/ASKING-CLAUDE.md` (item 7c).
5. **Safety nets:** an Anthropic spending limit, a GitHub issue when a run fails or every topic needs props, and a weekly look at `review.md` critic lines.
- Done when: the channel posts on schedule for a few weeks, and Jacob's only jobs are ticking topics and the occasional prop session.

### Phase G: growth (only after F is stable) — not started on 19 Dec
1. Cross-post the same file to Instagram and Facebook Reels. Upload-Post costs about $16 to $24 a month in the 16 Nov analysis, so check the price again before buying. TikTok comes last.
2. Compare the two channels (Pexels and 3D) on views and watch time, as the two-channel test intended.
3. Long-form videos from the same engine.

## Open questions for Jacob

**22 Dec:** Q1, Q4, Q5 and Q6 are still open (in Q6, paid writer calls are retired route). Q2 was the bar for Phase B (retired route). Q3: NEXT-STEPS.md has Jacob approving before anything goes public. Q7: the GitHub music route is retired route; which tracks are Audio Library is still open.

- **Q1.** The repo is public, but your 13 Nov answer was "stay private". Was that on purpose? Public means free 4-vCPU runners, but music and secrets must never be committed. If it should be private, switch it back in Settings.
  - Answer (Jacob, 2 Dec): prefers private; public is acceptable. Not changed yet: Jacob switches it. Claude works on the local folder, so privacy does not limit it.
- **Q2.** What is the quality bar for Phase B (how many fresh topics in a row, publishable as they are)?
  - Answer (Jacob, 2 Dec): ideally 10 fresh publishable videos in a row; 5 is the acceptable minimum.
- **Q3.** Should videos stay private with you publishing by hand, or be published on a schedule automatically?
- **Q4.** How often should it post (videos per week), and at what time?
- **Q5.** What is the second channel's name, and when will you create it?
- **Q6.** How should the ~$30 a month be split? Cross-posting may take $16 to $24 of it, which leaves little for paid writer calls if they turn out above the estimate.
- **Q7.** How should music reach GitHub runs: a private music repo (proposed in Phase B1), a private release asset, or none on GitHub? And which of the Pexels repo's tracks are YouTube Audio Library tracks?
  - Jacob, 2 Dec: open to a music library. Claude's suggestion, not yet decided: once the repo is private, commit the approved tracks into it (no second repo, no extra token). Never while the repo is public.

## Risks

**22 Dec:** the cost, preview step, GitHub time and prompt tuning risks are retired route. Platform policy, the Edge licence, low memory and music licensing still apply.

- **No real cost number yet** (no paid run; the pipeline now records it, so the first paid run gives it), and the critic makes the cost bigger. If Sonnet with the critic ends up well above the estimate, the budget forces Haiku (weaker shows) or fewer critic repairs.
- **Preview step cost (19 Dec):** every video now pays at least two judge calls (preview and critic); the preview alone can use up to 3 judge calls and 2 repair calls (`docs/PIPELINE.md`). The cost figures in `docs/WRITER.md` and this file were made before it, so they are too low by an amount that is unknown. The step has not run on a real show.
- **GitHub time:** a critic repair re-renders the whole video, so the worst case is 3 renders in one job. It is untested against the 60-minute limit.
- **The prompts are tuned on a few topics** (chameleon, volcano, battery, Earth, ice, desert). New topics may show new failures, and that is what Phase B is for.
- **Platform policy:** YouTube's "inauthentic content" rules target repetitive, templated AI videos. Variety in props and environments and real explanations are the defence. Publishing on a schedule without anyone looking adds risk.
- **Edge TTS has no commercial licence** (DECISIONS item 3). Kokoro is a sample still to be made, so it is not yet a ready fallback. (19 Dec: uncommitted Kokoro code exists in the working folder, not committed or confirmed.)
- **Low memory on the PC** makes local QA and the browser tests skip or fail. GitHub runners avoid this.
- **Music licensing:** only Audio Library tracks with a ledger line, and never in a public repo.

## Small leftovers (not blocking the path)

**22 Dec:** items about the critic, story rules, preview step, prop-made shows (hail, chameleon rebuild) and task 9 docs are retired route. The rest stay listed.

- OPEN (15 Dec, from `OVERNIGHT.md`): decide what to do about story.stillness and "sentence has no visible change" errors (Jacob); fix the stale "Picture check (QA): warn" loudness line in `review.md`; check the bubbles "balance" shot arrow that runs off the right edge.
- OPEN (19 Dec): `settings.yaml`, `README.md`, `docs/WRITER.md` and `docs/KNOWN-PROBLEMS.md` do not yet mention the preview step (a search for "preview" found nothing in them), nor the preview's extra judge-call cost.
- RULE (HANDOFF, as given for this update; this sentence is not yet in `HANDOFF.md`): make no edits to `pipeline/`, `tools/lib/` or the prompts while a pipeline run is live.
- POSTPONED (Jacob, 2 Dec; do not start until asked): fix the hail pictures, starting from `shows/hail-v2` (local only), which Jacob rated clearly better than version 3.

- The -16 and -20 LUFS comparison files and the Kokoro sample (DECISIONS items 3 and 5).
- Check the exported project notes against AUDIT.md (item 10).
- The docs acceptance test (task 9 below).
- The visual gaps of the chameleon rebuild, and its stale render.
- `docs/KNOWN-PROBLEMS.md` items: the writer's words-per-second mismatch and so on.

## Script research (1 Dec, for Phase B2)

Sources found by chat Claude. Jacob may add his own. Points are paraphrased, and figures from marketing blogs are their own claims, not checked.
- **Curiosity is a gap.** In Loewenstein's 1994 "The Psychology of Curiosity", curiosity comes from attention focused on a gap in what we know. It needs some starting knowledge: we are not curious about things we know nothing about. Small, specific gaps make the strongest pull. So the hook should name a familiar thing and ask one sharp question about it. (PBS NOVA summary: pbs.org/wgbh/nova/article/how-to-stimulate-curiosity/)
- **The first one to two seconds decide the swipe.** Shorts guides agree on this: the first frame plus the first line is the hook. vidIQ suggests a spoken hook of about 5 to 10 words. The first frame must show what the words say; one case study blames lost viewers on a first frame that contradicted the narration. (vidiq.com/blog/post/viral-video-hooks-youtube-shorts/, hookproof blog)
- **Open loops.** Open a question early and close it late. A second, smaller loop opened partway through keeps attention in the middle. Closing loops is what separates this from clickbait: the gap must close inside the video. (descript.com curiosity-gap guide, socialync open-loops guide)
- **Endings: payoff, then (optionally) loop, then one call to action.** Answer the opening question in plain words; this is the part most often squeezed out when a script runs long. Put any request after the payoff, never before it, and use one request rather than a stack. (kineclip.com, how to end a short video)
- **Loop endings.** Shorts replay automatically, so a last line that leads back into the first can win rewatches. It must still make sense on the first watch. Replays are not guaranteed to raise views, so test it. (vidiq.com looping guide; faceless.so loop guide)
- **How to measure it once live:** YouTube Studio's "Viewed (vs. swiped away)" for Shorts measures the hook. Average percentage viewed and the retention graph measure the middle and the end. (support.google.com/youtube/answer/9314355)

---

# Original plan (11 Nov) and history, kept for reference

## The decision

**Change substantially, in a new folder.** New repo: `E:\Youtube Project\whatif-3d` (local git, nothing pushed).

- The old 3D repo (`youtube-3d-pipeline`) is left exactly as it is. The approved chameleon video keeps working there. Another session's unfinished sky-blue work is untouched.
- The Pexels repo is never touched.
- Proven ideas are carried over: narration clock, word anchors, a data file per video, a checker with readable messages, headless-Chrome rendering in chunks, the caption style.
- Replaced: the scene library. Why: see AUDIT.md sections 3 and 9 (1 of 36 topics without new code; a "Moon" that is a grey Earth).

## Trade-offs (honest)

| | Keep the old kit | New kit (chosen) |
|---|---|---|
| New topic cost | days of new scene code | a new data file, if the props exist; one small prop file if not |
| Chameleon video | plays as is | stays in the old repo; the chameleon model can be ported later as one prop |
| Work thrown away | none | the 12 scene modules and their tests are not reused (engine ideas are) |
| Risk | known code | new code with less mileage; mitigated by tests, picture checks and sample videos |
| Docs | 1,300-line README | short docs, catalogue generated from code |

What I am giving up: pixel-exact proof that nothing changed. In its place: unit tests, a determinism test, automatic picture checks on every render, and looking at real frames.

## How the new kit is shaped (one paragraph)

A video is a `show.json`: a list of **shots**. Each shot picks an **environment** (space, sky, studio...), places **props** (planet, sun, particles, arrow, label...) by slot name, gives one **camera** instruction (the engine frames the props itself, above the captions), and lists **actions** tied to spoken phrases ("when the narrator says 'vanished', the moon disappears"). The full contract is `docs/SPEC.md`.

## Tasks

Status is tracked in STATUS.md (the live file; its text says 15 Dec 2026, last commit 17 Dec); the status column below is from 30 Nov. "Working" = the test named here passes and I have looked at real output.

| # | Task | Who | Working means | Status (30 Nov) |
|---|---|---|---|---|
| 1 | Engine core: page, shots, anchors, actions, camera auto-framing, captions, overlays, checker, still tool, timeline tool, catalogue generator, starter props/envs, demo show | Opus | `node --test tests/` passes; demo show validates; I have looked at the contact sheet and it reads as 3D | DONE (11 Nov) |
| 2 | Audio: Edge voice + exact word times, own-made sound effects, mix, loudness, mux | Sonnet | pytest passes; a mixed MP4 measures at the target loudness | DONE (11 Nov) |
| 3 | Render tool (chunked, MP4) + prop gallery tool | Sonnet | a full 1080x1920 MP4 of the demo; time measured, also with 2 workers as a GitHub proxy | DONE (12 Nov); GitHub timing still unmeasured (Phase D) |
| 4 | Prop library, in batches (space; earth and nature; micro and physics; everyday objects and figures; info-graphics) and more environments | Sonnet x3-4 in parallel | every prop appears in the gallery image and I have looked at it; catalogue regenerated | DONE, and grown: 74 props, 14 environments by 29 Nov |
| 5 | QA tool: black/frozen frames, props out of frame, text collisions, audio/video length, contact sheet | Sonnet | catches each deliberately broken test show | DONE; overlap checks added 26 Nov |
| 6 | Writer: topic → script → show.json using the catalogue; checker-driven repair loop; safe fallback. Paid API calls are behind one function and mocked in tests | Opus or Sonnet | mocked tests pass; a helper acting as "the LLM" with only the real prompt produces a valid show for 2 topics | DONE in files mode; storyboard step added 18 Nov, picture critic 27-30 Nov; never run on the paid API (Phase C) |
| 7 | Pipeline runner + private upload with wrong-channel guard + GitHub workflow (manual trigger only) | Sonnet | dry run end to end with `--no-upload`; guard unit test refuses a wrong channel | DONE locally; workflow never run (Phase D), no upload yet (Phase E) |
| 8 | Sample videos: sky-blue remake (direct comparison with the old one), one "what if", one more | me + helpers | MP4 paths in STATUS.md; QA passes; I have watched frames and measured audio | DONE: round 3 samples restored with newer props 26 Nov; ice and desert test runs 30 Nov |
| 9 | Docs written 2026-11-17; acceptance test (a fresh Sonnet helper adds a new prop and a new show using only the docs) still open. Docs for a weaker model: README, AUTHORING, HOW-IT-WORKS (one page), ASKING-CLAUDE, KNOWN-PROBLEMS | me + Sonnet | a fresh Sonnet helper adds a new prop and a new show using only the docs | PARTLY: docs written; acceptance test open; stale docs fixed 1 Dec (Phase A) |

Order: 1 and 2 run now, in parallel (they share no files). 3, 4, 5 start when 1 lands. 6 and 7 after the catalogue has grown. 8 and 9 throughout.

## Rules I am working under

- Jacob's safety rules (secrets, no paid calls, no uploads, no push, only inside `E:\Youtube Project`). Every helper gets `docs/HELPER-RULES.md`.
- Helpers do not commit. I commit, staging files by name.
- Usage: I re-read the usage file before each batch of helpers and stop starting work near 90%.
- Anything needing Jacob goes in DECISIONS-FOR-JACOB.md and work continues around it.

## Cost per video (estimate until the first paid run)

- Voice, render, mix, sound effects: free.
- LLM: the 11 Nov estimate was **about $0.18 typical, about $0.70 worst case per video on a Sonnet-class model**, less on Haiku. `docs/WRITER.md` since raised it to about $0.28 typical and $0.96 worst case with the storyboard step (18 Nov). **Neither figure includes the picture critic** (27 Nov: one judge call with images, plus up to 2 repair calls and 2 more judge calls). Not measured yet: no paid run has been made. The pipeline now records and shows the real cost of each video itself (`Cost for this video` in `review.md`), so the one paid test run in Phase C, which only Jacob can approve, gives the real number.
- GitHub minutes: still not measured on GitHub (Phase D). The local proxy measured 126 s for a 55 s video on 2 CPUs (`docs/RENDERING.md`). A critic repair adds a full re-render.

## Round 2 finding (2026-11-12): the kit can show things, but not yet explain them

Jacob watched the first two sample videos and said the pictures do not match the script well and they are not as good as the chameleon video. I compared all three at one frame per second (frames only; I did not listen). VERIFIED by looking:

- **Chameleon:** one subject (the crystal lattice) stays on screen for 20 seconds and changes on each clause. A single number, keyed at 13 spoken words in the prototype's code, drives the lattice spacing, its colour, the small chameleon's skin, the light wave and the background.
- **Our samples:** a new object for each sentence, which then sits still for 4 to 6 seconds (a person standing while the narrator talks about stars; a white sun; a bar chart; a sailboat for "why is the sky blue"). The scripts have the same fault: a list of separate facts, not one chain of cause and effect.
- The automatic picture check gave sky-blue a "pass". It checks framing and collisions, not whether the picture follows the words.

**What I got wrong:** I measured the kit by how many topics need no new code. That is only half the test. The other half is whether the kit can do what the approved video does. It cannot yet: the show format has no way to keep a subject across shots, no shared value that several things follow, and no change that runs from one word to another.

**Decision:** add those three things to the engine (additions, not another restart; the props, environments, render, audio and pipeline all stay), port the chameleon video's own mechanisms (lattice, skin layers, light wave, tuner) from the old kit, and prove it by **rebuilding the chameleon video in the new kit and comparing it second by second with the approved one**. Then teach the writer to plan script and pictures together around one mechanism, and add checker rules that fail a slideshow. Full brief: `docs/briefs/round2-improvements.md`.

**Honest limit:** the chameleon video's quality came from code written for that one topic. A kit gets close only for topics whose central mechanism exists as a prop. Topics without one should be set aside, not faked with icons. See DECISIONS-FOR-JACOB.md item 7c.

Order now: round 2 parts 1-5, and three new samples are done; task 9 docs were written 2026-11-17, and the acceptance test (a fresh Sonnet helper adds a new prop and a new show using only the docs) is still open.
