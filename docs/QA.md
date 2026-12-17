# QA: the automatic picture check

```
node tools/qa.mjs <slug> [--video path | --no-video] [--json] [--step 0.5]
```

Opens the show once in the browser (540x960), draws it every `--step` seconds plus: every shot's middle, 0.1 s after its start,
0.1 s before its end, and 0.3 s after each action that has a prop (or is a `focus`). Then it applies the rules below.
Result: `pass`, `warn` or `fail`. Exit code 0 = pass or warn, 1 = fail (or the show cannot play), 2 = bad command.
Always written: `shows/<slug>/out/qa.json` and `shows/<slug>/out/qa-sheet.jpg` (one tile per shot middle, labelled with the shot id,
outlined red when the shot has a FAIL and yellow for a WARN). The human reviewer looks at the sheet.
If `--video` is not given and `shows/<slug>/out/<slug>.mp4` exists, the video checks run on it. `--no-video` skips the video
checks. The writer's own picture check uses it, because it runs before render and mix: any `out/<slug>.mp4` then is an old,
unmixed render (voice only, about -20 LUFS), which used to give a false loudness WARN in review.md.
Runtime is about 10 to 20 s for a 60 s show.

## Reading the output

```
FAIL shot "pinball" at 28.4 s: prop "ball2" is 70% outside the frame (box x 900..1300 of 540, ...). Fix: move it toward the centre ...
```

Level, shot id, first time it was seen, what is wrong with the measured numbers, `(seen in N samples)` if it repeats, then a `Fix:` hint
written in show-file terms (`"at"`, `"size"`, `"until"`, camera `"framing"`). Repeats of the same problem are joined into one line.
`--json` prints the same as data: `{ result, samples, findings: [{level, code, shot, time, what, measured, fix, hits}], measured, files }`.
All numbers in boxes are pixels of the 540x960 sampling size.

## The checks (thresholds are in the table `T` at the top of `tools/lib/qa-rules.mjs`)

| code | level | meaning |
|---|---|---|
| `black` | FAIL | mean brightness under 5% of full scale for more than 1.0 s, and almost no bright pixels (under 0.15%) outside captions/overlays, so a dark space scene with a lit subject is not "black" |
| `frozen` | FAIL | samples 0.5 s apart differ by under 0.3/255 on average for more than 2.5 s; captions and overlays are masked out so changing captions cannot hide a frozen picture |
| `arrow-outside` | FAIL | an arrow's head point (`head` from `__boxes`, the screen position of its "to" end) is outside the frame, or so close to an edge that the drawn head would cross it (see "Arrow head room" below), or under half of the arrow's length (`tail` to `head`) is inside the frame. Any sample, but not while the arrow flies in/out (0.3 s after `appear`/`disappear`) or while a continuing shot's camera glides in. Arrows only: beams and wires may cross the frame on purpose |
| `prop-outside` | FAIL | a prop that an action points at (or that is in the camera `focus`, at the shot middle) has under 60% inside the frame, measured on the better of its box and its real shape (the `shape` rectangle from `__boxes`, clipped to the box), so it never fails where the box alone passes; the message names which one (`box` or `shape`) it printed. Not checked 0.3 s after `appear`/`disappear` (the prop is flying in or out), and not for beams/arrows (their box is a line's bounding box and they often leave the frame on purpose) |
| `prop-in-captions` | WARN | more than 40% of a prop's real shape (clipped to its box; its box when the page gave no shape, or when the shape clipped to the box has no area) is inside the caption zone (bottom 28%) |
| `subject-small` | WARN | at the shot middle, all visible props together cover under 6% of the frame (beams/arrows not counted) |
| `nothing-visible` | FAIL | no prop, label, text, counter or icon visible in any sample of a shot (the caption alone does not count) |
| `empty-stretch` | WARN | nothing visible for more than 1.5 s inside a shot |
| `text-overlap` | FAIL / WARN | two of label, text, counter, icon, caption overlap by 20% or more of the smaller box: FAIL if seen in 2+ samples, else WARN; 2% to 20%: WARN. Tilted `stamp` texts are shrunk to their real shape first |
| `text-outside` | FAIL / WARN | more than 5% of a text box is outside the frame (FAIL if seen in 2+ samples). The engine shrinks long text to fit, so this rarely fires |
| `label-covers-prop` | WARN | a label covers more than 35% of the prop it belongs to |
| `prop-overlap` | FAIL / WARN | the real shapes (clipped to their boxes) of two visible solid props (catalogue `inside: solid` from `tools/catalog.mjs`, except fire, cloud, an iceberg with `tank`, and the flat ground layers things rest on: ocean_surface, road, ice_glaze, puddle, crop_field, river) overlap by 25% or more of the smaller one: FAIL if seen in 2+ samples of the shot, else WARN. Not judged: see-through, cutaway, open and line props, hidden props, a prop under 15% of the other's area (an attachment; not when its 3D box lies deep inside the big one's, in its middle 60%: a moon swallowed by a planet), a prop still flying in/out (appear/disappear + 0.3 s), and a pair one of which a `move` in the same shot is carrying (until 0.3 s after the move ends; a pair still fused after that is judged). Also not judged, in that shot or any later continuing shot of the scene: a mover whose latest move is `onto` the other, for the whole drop, at samples where the target is not calm (a scale ramp on it running, or a squash held), and after that while its bottom has not sunk into the target by more than 0.1 of the target's height since the first calm sample after landing; a target size ramp (new `to`) running across the landing, or starting before that first calm sample, ends this rest and the pair is judged. Two round props whose boxes only touch at a corner reach about 9% |
| `idle` | WARN | a shot with camera `still` or `drift` has no action for more than 7 s (a pulse or shake does not end the quiet stretch) |
| `too-many-overlays` | WARN | more than 3 labels/texts/counters/icons visible at once |
| `video-length` | FAIL | video length differs from `voice.mp3` length plus the tail (the ending after the last word) by more than 0.5 s |
| `video-size` / `video-fps` / `video-audio` | FAIL | not 1080x1920 / not 30 fps / no audio stream |
| `video-loudness` | WARN | integrated loudness (ffmpeg ebur128) outside -18..-13 LUFS; the measured value is in `qa.json` under `measured.video.lufs` |
| `show-invalid`, `video-missing`, `video-unreadable`, `page-problem` | FAIL / WARN | the show does not validate, `--video` file missing/unreadable, or the page logged an error |

### Arrow head room (how `arrow-outside` decides, and what was measured)

The old rule was a fixed 10% of the frame width (54 px of 540) on every side. That was never measured, and it was wrong both ways: in `why-are-bubbles-round` it failed two sideways arrows (heads at x 497 and x 41) that were whole, because an arrow's head sticks out far sideways but hardly at all forwards.

Measured on 320 renders at 540x960 (arrow prop drawn to plain points, magenta pixels counted; thickness 0.02, 0.07, 0.12, 0.3; close, medium and wide framing; front and three-quarter camera; lengths 0.4 and 1.2; pointing left, right, up and down):

- Past the head point, in the direction the arrow points, the drawing reaches at most 3.9 px. The tip is the head point.
- Sideways the head reaches its half width, which is about 2 x the thickness in world units, so it depends on how big the camera makes it: 5 px (thin, wide shot) up to 330 px (thickness 0.3, very close). At the usual thickness 0.07 it was 17 to 92 px. No single number fits.
- The arrow's own screen box (`x, y, w, h` from `__boxes`) includes the head, so half of its short side is the head's half width for an arrow that points along an axis (the usual case). On the 320 renders it was never more than 18% too small (three-quarter view, thick arrows), so the rule uses 1.2 times it.
- For a slanted arrow the box's short side grows with the arrow's length, so half of it is far too big: a 45 degree arrow with a 299 x 290 box would have needed 129 px of room and failed 100 px from the edge although it was whole. So the short side is not used on the sides the arrow points toward. There the rule uses how far the box reaches past the head point. The box holds the whole drawing, so this is never too small, and the arrow's length lies behind the head, so it does not grow with it. Checked on 336 more renders (pointing at 0, 5, 10, 20, 30, 45, 60, 70, 80, 85, 90, 135, 200 and 290 degrees; thickness 0.02, 0.07, 0.3; lengths 0.15, 0.4, 1.2; front and three-quarter; some tilted toward the camera): the head's real pixels never reached further than the box did (closest: 0.4 px less). For a front-view 45 degree arrow (thickness 0.07, close framing) the box reaches 47 to 48 px past the head point, so such an arrow needs about 48 px, not the old 129. The rule also takes the smaller of this and the sideways need (below), because the head never reaches further ahead than sideways; on the same renders that was never too small either (closest: 0.4 px).
- Still too strict: the box is the arrow's 3D box drawn on screen, so its empty corners can stick out past the head. In three-quarter view with a long arrow tilted toward the camera (thickness 0.07, length 1.2) it reached up to 166 px past the head point where the head itself reached 5 to 33 px, so such an arrow can FAIL up to about 150 px from an edge it points at although it is whole. Fixing that needs the arrow's real outline from the page (`propShapeRect` in `kit/engine/stage.js` skips arrows today).

The rule now (constants `ARROW_HEAD_WIDTH_SAFETY` = 1.2 and `ARROW_TIP_REACH_PX` = 8 in `T`), for each edge:

- an edge the arrow points toward (left or right by its sideways direction, top or bottom by its up/down direction): the head point must be at least as far from it as the box reaches past the head point that way (but no more than the sideways need below), and never under 8 px (3.9 measured plus about 4 for rounding) along the arrow's direction;
- any other edge: at least `1.2 x half the short side of the box` across the arrow's direction plus the 8 px along it.

An arrow pointing straight left or right can therefore sit 41 px from the side edge, but not 41 px from the top edge if its head is 78 px wide. An arrow with no usable tail is treated as pointing every way (the second line on all four edges). Known limit: on an edge the arrow does not point toward, the rule counts only the head's sideways half width, not how far the head's back corners reach toward the tail. Those corners sit up to 5.5 x the thickness, and on a short arrow up to 60% of its length, behind the tip (`kit/props/arrow.js`), so an edge behind the head can clip them while more than half of the arrow is still inside and the rule passes. The 54 px rule caught only the ones within 54 px of the head point. The cases to check this by eye are: a head just inside the margin, a head cut off by the edge, an arrow 41 px from the side edge, and three 45 degree arrows (100 px and 55 px from the left edge, which pass; one with its tip past the edge, which fails).

## Story rules (no browser)

With `--story-rules` (default: `STORY_RULES_DEFAULT` in `tools/lib/story-rules.mjs`, now off; `--no-story-rules` turns them off),
`qa.mjs` also reports the story rules of SPEC §14, the same ones `node tools/validate.mjs shows/<slug> --story-rules` prints:

| code | level | meaning |
|---|---|---|
| `story-coverage` | FAIL | a spoken sentence (`. ? !`; under 1 s joined to the next) in which no prop state change starts and no dial bound to a visible prop moves |
| `story-stillness` | FAIL / WARN | a stretch of the narration over 3.5 s (FAIL) or 2.5 s (WARN) in which no prop changes (camera, spin, bob, orbit, pulse, shake and overlays do not count) |
| `story-env` | WARN (the picture critic judges it) | a ground-life prop (dinosaur, tree, house, fish, bird; `EARTHBOUND` in `tools/lib/story-rules.mjs`) in a shot whose environment (also inherited through `"continue"`) is `space`; once per scene and prop. A person (astronaut) is fine |
| `story-subject` | WARN | more than 6 scenes (shots without `"continue"`), or no prop on screen for 30% of the video |
| `story.leftover` | ERROR | in a continuing shot, a prop declared in an earlier shot of the scene has its latest `"appear"` or `"disappear"` (anywhere earlier in the scene) started by 0.15 s after the cut. If that latest one is a `"disappear"` and the prop is still visible at that frame, the critic's frame shows it part-faded or part-shrunk. A later `"appear"` that started by 0.15 s after the cut cancels it. Fix: the `"disappear"` must finish before the cut: put it in the shot before with an `"at"` and a short `"over"` so that start plus `over` is under the shot's start time (the message gives the numbers), or start it earlier. Measured on 17 critic-judged show versions: this pattern matched 39 of the 49 transition frames the critic failed for leftovers. From `tools/lib/prerender-rules.mjs`, reported only by `validate.mjs` (not by `qa.mjs`) |
| `story.ground-layer` | ERROR | a ground patch on a background that already has that ground: `road` or `ice_glaze` on `street`, `ocean_surface`, `river` or `sea_cutaway` on `ocean`; once per scene and prop. It reads as a slab or box lying on the background's own road or sea. Fix: drop the prop, or change `env` (for example `sky` or `studio`). Measured: these 4 pairs appeared in 23 critic-judged sentence frames and all 23 failed. The fifth pair, `sea_cutaway` on `ocean`, was added in `5d22dff` and is not in that count. From `tools/lib/prerender-rules.mjs`, reported only by `validate.mjs` (not by `qa.mjs`) |
| `story.inside-ground` | ERROR | a standing prop (not floating, not stage-space) stands on a ground prop's area. The ground props are `river`, `river_mouth`, `ocean_surface`, `sea_cutaway`, `road` and `ice_glaze`. Flagged when both are on screen and the prop is inside that area at 3 or more of the shot's 9 sample times (evenly spaced across the shot); once per scene, prop and ground. Allowed: ships and icebergs on water (`river`, `river_mouth`, `ocean_surface`, `sea_cutaway`); cars, people, crowds, puddles, salt crystals and ice cubes on a `road` or `ice_glaze`; floating props (rain, clouds) and other ground props. A `river_mouth` is the whole floor, so every standing prop in its shot counts as inside it. Fix: move the prop off the ground (its `at` outside the ground's size box, or beside it), or show it in a shot without that ground. From `tools/lib/prerender-rules.mjs`, reported only by `validate.mjs` (not by `qa.mjs`) |
| `story.background-leftover` | ERROR | in a continuing shot (`continue`) where a ground prop comes in or goes out at the cut, an older prop that is still on screen on both sides of the cut is flagged when that shot does nothing with it (no action in the shot, not declared in it). "Comes in or goes out" means the ground prop's visibility differs between half a second before the cut (not earlier than the start of the shot before) and 0.15 s after it. Once per prop per shot. A ground prop that changes at the cut is not flagged itself, but one that stays on screen with nothing to do is. A new scene (no `continue`) is not checked. Fix: make the older prop `disappear` in the shot before, finished before the cut; or give it an action in the new shot if it belongs in the new picture; or start a new scene at that cut (remove `continue` and give `env`). From `tools/lib/prerender-rules.mjs`, reported only by `validate.mjs` (not by `qa.mjs`) |

The codes `story.leftover`, `story.ground-layer`, `story.inside-ground` and `story.background-leftover` come from `tools/lib/prerender-rules.mjs`. Only `node tools/validate.mjs shows/<slug> --story-rules` prints them; `qa.mjs` does not run that file and never prints these four codes.

Example (the committed sky-blue sample): `FAIL shot "violet" at 24.8 s: the sentence "Then why isn't the sky violet?" (24.81-26.39 s) has no visible change ...`.

## How the page is used

Only the documented hooks: `__ready`/`__error` (via `openShow`), `__boxes(t)` (props, labels, texts, counts, icons, caption), and the
screenshot after it. A label's own prop is found from its box id `<shot>:<action path>` (e.g. `myth:shots[0].actions[3]`) matched to the
resolved show (`kit/engine/show.js`, action `path`). If that id format changes, `label-covers-prop` and the readable names in messages stop working;
everything else keeps working.

## Adding a check

1. Write a pure function in `tools/lib/qa-rules.mjs`: `(show, samples, frame) => findings`. Make findings with `mk(level, code, shot, time, what, measured, fix, key)`;
   same `key` = joined into one line. Put every number in the `T` table with a one-line comment.
2. Call it in `runQa` in `tools/qa.mjs` (the `all = [...]` list). If it needs a new measurement per sample, add it where the sample is built (`sampleShow`).
3. Test it in `tests/qa.test.mjs` on made-up samples (see `sample(...)`, `box(...)`), and, if it needs a real picture, add `tests/fixtures/qa/<name>.show.json`
   (the test helper `qa(name)` copies it into a temporary `shows/qa-tmp-<name>/` folder with the demo voice and the first 24 demo words, 7 s).
4. Add a row to the table above.
