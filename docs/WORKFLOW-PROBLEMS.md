# Workflow problems: hail picture fix and critic-cost work (10-11 Dec 2026)

This file lists what went wrong in how the helpers worked. It is written for Jacob. Each problem has: what happened, the evidence, the cause, one short possible fix, and a status.

Status words:
- FIXED: done, with the commit that did it.
- DECIDED: Jacob decided; the choice is written down.
- OPEN: still to do.

Words used below:
- Fixer: the helper that changes files. Skeptic: the brand-new helper that then reviews the work.
- Critic: the pipeline step that looks at the finished video's pictures and says which sentences have a bad picture.
- Picture check (also called QA): the automatic check the pipeline runs on every finished video. Its result is saved in `out/qa.json` in the show's folder. It says pass, warn or fail.
- Files mode: the free way to run the pipeline. It writes each question for the AI model into a file and waits for someone to save the answer in a reply file, instead of paying for an API call (a paid request sent to the AI model's online service).
- Sonnet and Opus: two AI models. Sonnet is the cheaper one, Opus the stronger one.

## The loop, in short

- The fixer changes things.
- A brand-new skeptic then reviews the work. It sees only the task and the list of changed files.
- The main conversation judges each finding. A PROBLEMS report where it keeps a finding resets the clear count to 0. If it skips every finding, the report counts as CLEAR.
- The loop ends after 2 CLEAR verdicts in a row. A round is one skeptic run. The cap is 8 rounds.
- Skeptics and other fix rounds run on Sonnet. Opus is used for the first build of something visual and for every fix round of a visual task.
- (This is the loop as of 2026-12-11. The problems below describe how it worked before.)

## What the two tasks looked like

- Hail task: fix the pictures of shows/hail-v2 in a copy, shows/hail-v4, and build two new rounded-ice props, round_hail and round_hailstone. Nothing is committed.
  - The skeptics found 3, 3, 6, 4, 2, 2 and 3 problems. That is 7 skeptic rounds and 0 clear.
  - The main conversation miscounted. It told Jacob the 7th round was "round 8". The loop was stopped there.
  - There were 9 fixer runs, plus one follow-up message to a fixer.
- Critic-cost task (committed as 24e1c95): 4 fix rounds and 5 skeptic rounds. The last two skeptics flagged only nitpicks.

## 1. Copying a show folder copied its old AI replies

Status: FIXED in 8702b3e. Part of it is still OPEN (see the end of this section).

What happened: the first render of hail-v4 came out identical to hail-v2.

Evidence:
- hail-v4 was copied from hail-v2, including the llm/ folder (where the reply files live).
- In files mode the critic replays any reply file with the expected name.
- It replayed v2's critic-repair reply. That overwrote the fixer's new show.json with v2's.
- The new show.json had the same md5 as v2's (abad38e1). An md5 is a fingerprint of a file's contents, so the same fingerprint means the same file.
- The fixer's real edit survived only in out/critic/show.before.json.

Cause: there was no safe "copy a show" step. Files mode cannot tell a stale reply from a fresh one.

The fix (8702b3e):
- New command `python -m pipeline.copy_show SRC DST`. It never copies llm/, out/, review.md or upload.json.
- In files mode the pipeline now stops (exit code 6, the number the pipeline returns when it stops for that reason) when a show's llm folder carries another show's name tag (the file llm/.owner).

The rule "never copy a show folder by hand" was added to docs/HELPER-RULES.md later, in b6819a4.

Still OPEN: shows made before this fix have no name tag. shows/hail-v4 still holds a hand-copied llm folder with no tag, so its llm/ and out/ folders must be deleted before the hail work starts again.

## 2. Fixers were never told to read the automatic picture check

Status: FIXED in b6819a4 (rule in docs/HELPER-RULES.md). The same rule was added to Jacob's global fixer instructions, which live outside this repo.

What happened: one fixer made a change that silently broke the picture check.

Evidence:
- The fixer enlarged the crop trees. out/qa.json then "failed": trees overlapped by 54% and 58%.
- Because the picture check failed, the critic was skipped.
- The fixer's report did not mention any of this.
- The main conversation caught it by reading review.md line 126 and qa.json.

Cause: the fixer brief did not say to read out/qa.json after a render.

Possible fix (done): "read out/qa.json and report every fail or warn" is now in the rules.

## 3. Some picture rules conflict, so fixes flip-flop

Status: DECIDED by Jacob. The wording is in pipeline/prompts/critic_rubric_notes.md lines 22-23 (commit 023d09c).

The rules pulled in opposite directions:
- "A hailstone is far smaller than trees, cars and clouds" against "visible on a phone".
- "When it must be big, show it close up with nothing beside it" against "hail falls out of a cloud / always with its cloud in the shot". (That second rule is line 23 of pipeline/prompts/critic_rubric_notes.md, Jacob's picture rule that hail comes out of a cloud.)

Evidence:
- Pelt stone size went 0.045, then 0.028, then 0.012, then 0.035. After that the car and trees were scaled up instead.
- Droplets went from a big ball hanging low, to a tight lump, to a band.
- Clouds were added and removed across rounds (c7, c12 and c6 are ids of clouds in show.json; only c6 is still in the current files).
- The final review still flags a falling stone with no cloud at 37.5-41.5 s, which breaks the cloud rule.

Cause: the rules could not all be met at once, so each fixer picked a different side.

What Jacob decided: in a wide shot, one stone need not be readable on a phone, because the shower is the subject. In a close-up, no cloud is needed in the picture when an earlier shot showed it.

## 4. A fresh skeptic each round re-checks everything, so visual work never converges

Status: partly FIXED on 2026-12-11. Jacob said yes and the rules were added to his global rules (outside this repo; no commit id here). Every skeptic now gets the base version and the list of accepted decisions, and a problem already in the base version is only an out-of-scope note. For visual tasks a fixed list of frames (shot and time) is set before the first skeptic, and every skeptic looks at exactly those frames in the new and the base version. Still OPEN: these rules are new and not yet tried on a visual task. Skeptics still judge by eye, so we do not know yet if two clear verdicts in a row will happen.

Evidence:
- Each skeptic samples different frames at different sizes.
- Reviewers called the same stones "angular chunks" in one round and "rounded lumps" in the next.
- They re-flag problems inherited from v2.
- Decisions Jacob already made had to be written into each skeptic brief, or they were flagged again.
- Result: 7 rounds, 0 clear.

Cause: every skeptic starts from nothing and judges by eye, so two clear verdicts in a row are very unlikely on picture work.

Possible fix: a fixed list of frames and sizes for skeptics, plus a short "already decided" list in every brief.

## 5. Fixers cannot see while editing, and one change ripples into others

Status: OPEN. The global rule changes of 2026-12-11 do not answer this one. No quick preview render exists for fixers.

Evidence:
- Spreading the trees made the camera pull back, so the stones got smaller. The camera frames shots automatically.
- A camera "glide" (a slow camera move) made a falling stone look like it rose on "falls".
- Each check needs a render of about 90 s (an estimate) plus frame extraction.

Cause: the fixer edits text and cannot see the result until a full render. Automatic framing links shots to each other.

Possible fix: a quick single-shot preview render for fixers.

## 6. Fixers check fewer frames than skeptics

Status: partly FIXED. Sizes are now measured (f574dae, tools/measure.mjs). Also partly FIXED on 2026-12-11 (added to Jacob's global rules, outside this repo): for visual tasks a fixed list of frames is set before the first skeptic, every skeptic looks at those frames, and after a render the main conversation checks out/qa.json and the frames itself. Still OPEN: no rule tells the fixer to open that same list of frames. The new rules are not yet tried on a visual task.

Evidence, from fixer reports:
- The 48.2 s frame was not looked at.
- A contact sheet (one picture with many small frames) was made but not opened.
- Sizes were estimated by eye, because no pixel tool (PIL, a Python picture library) was installed. (Fixed since: `node tools/measure.mjs <slug>` prints each prop's size in final video pixels.)

Cause: no agreed minimum set of frames to look at, and no measuring tool.

Possible fix (still open): list the frames every fixer and skeptic must open.

## 7. No tool measured the triangle budget

Status: FIXED in f574dae. The new tool is tools/measure.mjs, described in docs/AUTHORING.md.

Evidence:
- A fixer computed 13,600 triangles for the 170-stone hook shot (the opening shot, which goes with the script's first sentence, the question meant to hook the viewer).
- The final skeptic measured 16,150. Each stone still draws a 15-triangle streak cone (the speed streak behind it) even when the streak is 0.
- docs/PROP-BRIEF.md:11 says aim under about 15,000 triangles per prop. 16,150 is over that.
- The new tool measured the hail-v4 opening shot's round_hail prop at 16150 triangles, over the 15000 limit. So the old "near 14k" figure in the comment at kit/props/round_hail.js:17 was wrong. (In the working copy that comment now says 16150.)

Cause: counts were done by hand, and the hidden streak cone was missed.

Fix: `node tools/measure.mjs <slug>` prints real triangle counts and on-screen sizes. The helper rules now say to run it and not to estimate.

## 8. Sonnet runs fix rounds that need visual judgement

Status: FIXED on 2026-12-11: added to Jacob's global rules on 2026-12-11 (outside this repo). Opus now runs the first build of something visual and every fix round of a visual task. Skeptics and other fix rounds stay on Sonnet. The rule is new and not yet tried on a visual task.

Evidence: the global rules put Opus only on the first visual build. Every later fix round and every skeptic ran on Sonnet, including rounds that were purely about how pictures look.

Cause: the model rule is written around "first build", not around "judging pictures".

Possible fix: use Opus for fix rounds that depend on looking at frames.

## 9. The rules on rounds and nitpicks are unclear and were applied inconsistently

Status: partly FIXED on 2026-12-11: added to Jacob's global rules on 2026-12-11 (outside this repo). A round is now one skeptic run, and the cap is 8 rounds. The main conversation judges each finding and keeps only those that can cause real harm, a wrong result, or wrong words Jacob or a viewer will read. A PROBLEMS report where every finding was skipped counts as CLEAR, and skipped findings are listed for Jacob at the end. Still OPEN: the rules do not say the count must be kept in writing. The rules are new and not yet tried.

Evidence:
- "Round" is not defined. It could mean skeptic runs or fixer runs. The hail task had 7 skeptic runs but 9 fixer runs.
- The global rule says any PROBLEMS verdict resets the count to 0. A memory note says to skip pointless nitpicks.
- In the critic-cost task, the last two skeptics flagged only nitpicks. The main conversation counted them as clear, because of the memory note. Strictly, the global rule says they reset the count.
- In the hail task, nitpicks were not counted as clear.
- The main conversation's round count was off by one ("round 8" for the 7th).

Cause: two rules say different things, and nobody keeps the count in writing.

Possible fix: define "round" as one skeptic run, and say in one line whether nitpick-only reports count as CLEAR.

## 10. Stale outputs mislead

Status: FIXED in 005b6ff. The text below is kept as history.

Evidence (how it used to behave):
- When the critic waits for a reply file in files mode, review.md and out/critic/critic.json were not rewritten.
- They kept describing an older run. For example they said "critic skipped (the picture check failed)" after the picture check had passed.

Cause: the files were only written when the critic actually ran.

Fix: the pipeline now says "waiting for a reply file" instead of showing an old result.

## 11. Fixers changed line endings by accident

Status: FIXED on 2026-12-11: added to Jacob's global rules on 2026-12-11 (outside this repo). The fixer instructions now say: keep line endings, edit with the Edit tool only, never sed or the shell, and count line endings before and after. The skeptic instructions say to measure line endings from the file on disk before claiming anything about them. The main conversation also checks the fixer's line-ending claim itself. The rule is not in this repo's own rule files (docs/HELPER-RULES.md and CLAUDE.md); a search of both found no line-ending rule.

Background: a text file marks the end of each line in one of two ways, CRLF (the Windows way) or LF. Some tools switch one for the other without saying. Then git (the tool that tracks file changes) shows every line of the file as changed, even though only the line endings differ.

Evidence:
- sed (a command-line text-editing tool) turned CRLF files into LF. They had to be restored.
- Two fixer reports contradicted each other on whether hail-v4/show.json uses LF or CRLF.
- Checked then: it is CRLF (1613 CR characters, which are the carriage-return marks that CRLF line endings contain, counted with the command `tr -cd '\r'`, which keeps only those marks so they can be counted).

Cause: sed rewrites line endings, and fixers did not check afterwards.

Possible fix: tell fixers to edit with the Edit tool, not sed, and to count CR characters before and after.

## 12. Out-of-scope notes pile up with nowhere to go

Status of each note:
- pipeline/prompts/show_system.md:83 still names only the old hail props. OPEN on purpose: held until the hail work starts again.
- docs/KNOWN-PROBLEMS.md:9, PLAN.md lines 35, 150 and 232-235, and STATUS.md lines 52 and 108 said critic cost is unmeasured. FIXED in this change: they now say there is no real number yet (no paid run), and that the pipeline records the cost itself.
- `--from-step writer` (re-run from the writing step) deletes the critic's saved costs. DECIDED: this is on purpose. It makes a new version of the show, so the writer's and the critic's cost counts both start again. Documented in docs/PIPELINE.md.
- The writer's tips for the new props were trimmed to fit a catalog size limit. The limit in tests/catalog.test.mjs was raised from 67800 to 69800. OPEN (no decision recorded).

Cause: fixers report these notes in passing, and no file collects them.

Possible fix: one "out of scope" list in docs/KNOWN-PROBLEMS.md that the main conversation updates at the end of each task.

## 13. A fixer's own claims are not proof

Status: FIXED on 2026-12-11: added to Jacob's global rules on 2026-12-11 (outside this repo). Before any skeptic starts, the main conversation now checks the fixer's claims itself from real output: files changed, tests, line endings, and after a render out/qa.json and the frames. The rule is new and not yet tried.

Evidence: an earlier fixer reported show.json as LF when it was CRLF.

Cause: fixers describe what they believe, not always what they measured.

Possible fix: the main conversation spot-checks one or two claims from each fixer report with a command.

## Hail video: still open

Status: OPEN. The last review ended with 3 problems:
- Shot "freeze", 18.05-20.87 s: droplet d1 (a blue ball prop in that shot in show.json) looks like a second ball glued to the stone. The picture check warns of 52% overlap. This is not present in v2.
- Shots "leave" and "land", 37.5-41.5 s: a falling stone with no cloud in the shot (the cloud rule from section 3; the later decision about close-ups may cover it, which is unchecked).
- kit/props/round_hail.js:17: the comment's triangle count was wrong. The measured figure is 16,150 for 170 stones. The working copy of that comment now says 16150; it is not committed.
