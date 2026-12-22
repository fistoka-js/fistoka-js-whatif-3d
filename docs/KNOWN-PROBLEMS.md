# Known problems

Moved from `STATUS.md` on 2026-11-17. When you fix one, delete it here and say so in `STATUS.md`.

## Writer

- `tools/lib/story-rules.mjs` lines 11-12 have an out-of-date comment about how `writer.py` calls the validator (it says no flag, and mentions two prompt examples). Fix: update the comment.
- Words per second do not agree. `docs/AUDIO.md` says aim for 2.6 to 3.0, the writer prompt plans at 3.3, and the chameleon worked example's voice runs at about 2.7 (165 words, 60.6 s); the script target is now 180 to 195 words (aim 186). Real voiced scripts may run longer than planned. Fix: pick one number and use it in both places.
- No paid LLM call has been made. The cost per video (about $0.28 typical and about $0.96 worst case with the storyboard step, which is on by default; about $0.18 and $0.70 without it; none of these include the picture critic) is an estimate (see `docs/WRITER.md`). There is no real number yet because no paid run has been made. The pipeline now records the cost of every paid call itself and shows it per video (`Cost for this video` in `review.md`, and on the `finished:` line), so the first paid run gives the real number. That run needs Jacob's yes.
- `pipeline/prompts/qa_repair_user.md` does not mention the story rules or the dial rule, so a picture-check repair that breaks them is thrown away and the earlier show is kept. Fix: add those rules to the prompt.
- In `pipeline/run.py` the writer step checks a fallback by `status`, while upload checks `fallback_note`. It works today, but it is two different fields.
- Out of scope from round 8: `pipeline/prompts/show_system.md` line 44 says label text up to 32 characters and line 82 says under 22 characters (older lines). Fix: make them agree.
- Sample videos (`shows/moon-gone`, `shows/sky-blue`) are first-pass quality.

## Engine and props

- `tools/validate.mjs` runs the story rules only once there are no other errors, so story problems reach the model one repair round late. This matters because a run gets only three repairs.
- Weak props (from the contact sheets): heart looks like a valentine, bird flock, plant cell, bomb blast, magnet field lines (dotted), palm tree, asteroid cluster. Fix: rebuild with `docs/ASKING-CLAUDE.md` (Opus).
- A changing heart rate mid-shot makes the beat skip once.
- Out of scope from round 8: `tools/lib/story-rules.mjs` line 47 (`sentencesOf`) splits sentences differently from Python `sentences()` in `pipeline/voice.py` (`pipeline/writer.py` only aliases it). The JS split has no abbreviation list (so "U.S." ends a sentence) and does not end a sentence at "…" or at a closing curly quote after the mark ("stop.”"); Python does both. Plain "..." also differs: JS always ends a sentence at "...", while Python ends at "..." or "…" only when the next word starts with a capital letter ("wait... the coast" is one sentence in Python, two in JS). So S numbers and story-rules sentence indexes can disagree.
- Added 17 Nov, wire: a width 0.2 wire shows a small dark wedge inside its bends when zoomed in (cause not found).
- Added 17 Nov, wire: the label side-choice change in `overlay.js` has no automated test.
- A colour dial from blue to orange passes through grey in the middle (seen on the microwave ball at 4.5 s, 30.5 s and 48.5 s), so the change reads as "gets dull".

## Picture checks

- The writer's picture check waits and tries again when memory is low (3 tries, 60 seconds apart), but it is skipped if memory is still low after that. (Retry added in `44dfb5d`.)
- Picture checks cannot tell when a prop is hidden behind the ground or another object.
- Picture checks cannot see fading (a half-faded label counts as visible) and use boxes larger than the real shapes.
- The microwave sheet frame at 40.5 s is almost black with faint marbles. Nobody has checked whether this is a dip transition or a bug.

## Audio

- Nobody has listened to the sound effects.
- Music loops with a hard cut if the track is shorter than the video.

## Workflow

- `.github/workflows/produce.yml` treats exit code 3 (needs props) as a red run, so a run where every topic needs props shows as a failure.
- With less than 2 GB of memory free (machine memory, not code), the full `npm test` fails 2 browser tests: the gallery test and the 2-chunk render test (a RAM guard stops them). Both pass when run alone with more free RAM. Check free RAM first, close other programs and run again. If Chrome is missing the render test also cannot run.
