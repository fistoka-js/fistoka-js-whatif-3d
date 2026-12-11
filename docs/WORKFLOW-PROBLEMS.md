# Workflow problems: hail picture fix and critic-cost work (10-11 Dec 2026)

This file lists what went wrong in the fixer and skeptic loop. It is written for Jacob. Each section has: what happened, the evidence, the cause, and one short possible fix.

## The loop, in short

- The fixer changes things.
- A brand-new skeptic then reviews the work. It sees only the task and the list of changed files.
- Any PROBLEMS verdict resets the clear count to 0.
- The loop ends after 2 CLEAR verdicts in a row. The cap is 8 rounds.
- Fix rounds and skeptics run on Sonnet. Opus is used only for the first build of something visual.

## What the two tasks looked like

- Hail task: fix the pictures of shows/hail-v2 in a copy, shows/hail-v4, and build two new rounded-ice props, round_hail and round_hailstone. Nothing is committed.
  - The skeptics found 3, 3, 6, 4, 2, 2 and 3 problems. That is 7 skeptic rounds and 0 clear.
  - The main conversation miscounted. It told Jacob the 7th round was "round 8". The loop was stopped there.
  - There were 9 fixer runs, plus one follow-up message to a fixer.
- Critic-cost task (committed as 24e1c95): 4 fix rounds and 5 skeptic rounds. The last two skeptics flagged only nitpicks.

## 1. Copying a show folder copied its old AI replies

What happened: the first render of hail-v4 came out identical to hail-v2.

Evidence:
- hail-v4 was copied from hail-v2, including the llm/ folder.
- In free "files" mode the critic replays any reply file with the expected name.
- It replayed v2's critic-repair reply. That overwrote the fixer's new show.json with v2's.
- The new show.json had md5 abad38e1, which matched v2's.
- The fixer's real edit survived only in out/critic/show.before.json.

Cause: there is no safe "copy a show" step. Files mode cannot tell a stale reply from a fresh one.

Possible fix: a copy step that skips llm/ and out/.

## 2. Fixers were never told to read the automatic picture check

What happened: one fixer made a change that silently broke the picture check.

Evidence:
- The fixer enlarged the crop trees. out/qa.json then "failed": trees overlapped by 54% and 58%.
- Because QA failed, the critic was skipped.
- The fixer's report did not mention any of this.
- The main conversation caught it by reading review.md line 126 and qa.json.

Cause: the fixer brief does not say to read out/qa.json after a render.

Possible fix: add "read out/qa.json and report every fail or warn" to the fixer brief.

## 3. Some picture rules conflict, so fixes flip-flop

The rules pull in opposite directions:
- "A hailstone is far smaller than trees, cars and clouds" against "visible on a phone".
- "When it must be big, show it close up with nothing beside it" against "hail falls out of a cloud / always with its cloud in the shot".

Evidence:
- Pelt stone size went 0.045, then 0.028, then 0.012, then 0.035. After that the car and trees were scaled up instead.
- Droplets went from a big ball hanging low, to a tight lump, to a band.
- Clouds were added and removed across rounds (c7, c12, c6).
- The final review still flags a falling stone with no cloud at 37.5-41.5 s, which breaks rule 23.

Cause: the rules cannot all be met at once, so each fixer picked a different side.

Possible fix: Jacob decides which rule wins in each clash, and the rule text says so.

## 4. A fresh skeptic each round re-checks everything, so visual work never converges

Evidence:
- Each skeptic samples different frames at different sizes.
- Reviewers called the same stones "angular chunks" in one round and "rounded lumps" in the next.
- They re-flag problems inherited from v2.
- Decisions Jacob already made had to be written into each skeptic brief, or they were flagged again.
- Result: 7 rounds, 0 clear.

Cause: every skeptic starts from nothing and judges by eye, so two clear verdicts in a row are very unlikely on picture work.

Possible fix: a fixed list of frames and sizes for skeptics, plus a short "already decided" list in every brief.

## 5. Fixers cannot see while editing, and one change ripples into others

Evidence:
- Spreading the trees made the camera pull back, so the stones got smaller. The camera frames shots automatically.
- A camera "glide" made a falling stone look like it rose on "falls".
- Each check needs a render of about 90 s (an estimate) plus frame extraction.

Cause: the fixer edits text and cannot see the result until a full render. Automatic framing links shots to each other.

Possible fix: a quick single-shot preview render for fixers.

## 6. Fixers check fewer frames than skeptics

Evidence, from fixer reports:
- The 48.2 s frame was not looked at.
- A contact sheet was made but not opened.
- Sizes were estimated by eye, because no pixel tool (PIL) was installed.

Cause: no agreed minimum set of frames to look at, and no measuring tool.

Possible fix: install a pixel tool and list the frames every fixer must open.

## 7. No tool measures the triangle budget

Evidence:
- A fixer computed 13,600 triangles for the 170-stone hook shot.
- The final skeptic measured 16,150. Each stone still draws a 15-triangle streak cone even at streak 0.
- docs/PROP-BRIEF.md:11 says aim under about 15,000 triangles per prop. 16,150 is over that.
- The comment at kit/props/round_hail.js:17 says "near 14k". That number is wrong.

Cause: counts were done by hand, and the hidden streak cone was missed.

Possible fix: a small script that prints triangles per prop for a given shot.

## 8. Sonnet runs fix rounds that need visual judgement

Evidence: the global rules put Opus only on the first visual build. Every later fix round and every skeptic ran on Sonnet, including rounds that were purely about how pictures look.

Cause: the model rule is written around "first build", not around "judging pictures".

Possible fix: use Opus for fix rounds that depend on looking at frames.

## 9. The rules on rounds and nitpicks are unclear and were applied inconsistently

Evidence:
- "Round" is not defined. It could mean skeptic runs or fixer runs. The hail task had 7 skeptic runs but 9 fixer runs.
- The global rule says any PROBLEMS verdict resets the count to 0. A memory note says to skip pointless nitpicks.
- In the critic-cost task, the last two skeptics flagged only nitpicks. The main conversation counted them as clear, because of the memory note. Strictly, the global rule says they reset the count.
- In the hail task, nitpicks were not counted as clear.
- The main conversation's round count was off by one ("round 8" for the 7th).

Cause: two rules say different things, and nobody keeps the count in writing.

Possible fix: define "round" as one skeptic run, and say in one line whether nitpick-only reports count as CLEAR.

## 10. Stale outputs mislead

Evidence:
- When the critic waits for a reply file in files mode, review.md and out/critic/critic.json are not rewritten.
- They kept describing an older run. For example they said "critic skipped (the picture check failed)" after QA had passed.

Cause: the files are only written when the critic actually runs.

Possible fix: write a "waiting for reply" note into review.md when the critic waits.

## 11. Fixers changed line endings by accident

Evidence:
- sed edits turned CRLF files into LF. They had to be restored.
- Two fixer reports contradicted each other on whether hail-v4/show.json is LF or CRLF.
- Checked now: it is CRLF (1613 CR characters, counted with `tr -cd '\r'`).

Cause: sed rewrites line endings, and fixers did not check afterwards.

Possible fix: tell fixers to edit with the Edit tool, not sed, and to count CR characters before and after.

## 12. Out-of-scope notes pile up with nowhere to go

These are still open:
- pipeline/prompts/show_system.md:83 still names only the old hail props.
- docs/KNOWN-PROBLEMS.md:9 and PLAN.md lines 35, 150 and 232-235 still say critic cost is unmeasured.
- `--from-step writer` deletes the critic's saved costs.
- The writer's tips for the new props were trimmed to fit a catalog size limit. The limit in tests/catalog.test.mjs was raised from 67800 to 69800.

Cause: fixers report these notes in passing, and no file collects them.

Possible fix: one "out of scope" list in docs/KNOWN-PROBLEMS.md that the main conversation updates at the end of each task.

## 13. A fixer's own claims are not proof

Evidence: an earlier fixer reported show.json as LF when it was CRLF.

Cause: fixers describe what they believe, not always what they measured.

Possible fix: the main conversation spot-checks one or two claims from each fixer report with a command.

## Hail video: still open

The last review ended with 3 problems:
- Shot "freeze", 18.05-20.87 s: droplet d1 looks like a second ball glued to the stone. QA warns of 52% overlap. This is not present in v2.
- Shots "leave" and "land", 37.5-41.5 s: a falling stone with no cloud in the shot (rule 23).
- kit/props/round_hail.js:17: the comment's triangle count is wrong. The measured figure is 16,150 for 170 stones.
