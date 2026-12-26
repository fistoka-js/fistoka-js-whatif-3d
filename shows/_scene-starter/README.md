# _scene-starter: shared stage for custom three.js Shorts

Taken from shows/pupils-custom. A show then needs only `shows/<slug>/words.json` and `shows/<slug>/scene/scene.js` (`frames` also needs `timing.txt`).
`stage.js` holds everything not about the topic: helpers, renderer, camera, soft environment map, bloom, overlay tools
(text, label, arrow, circle, measure), captions in the pupils look, and `run()`. Every frame is a pure function of t.

    node "E:/Youtube Project/whatif-3d/shows/_scene-starter/render.mjs" <slug> stills 0,3.5,9 [width] [name]  -> out/sheet-<name>.jpg
    node ".../render.mjs" <slug> video [start end]  -> out/<slug>.mp4 (no sound) + out/timeline.json for pipeline/mix.py
    node ".../render.mjs" <slug> check              -> problems with times; "CHECK OK" + exit 0 when clean, else exit 1

    node ".../render.mjs" <slug> frames             -> 24 review frames + sheet1.jpg, sheet2.jpg of out/<slug>.mp4 in out/review

A `<slug>.new-<number>.mp4` is a finished video that could not take its normal name (file in use, or replaced by another run meanwhile; exit 1).

Only one Chrome runs at a time in the whole project: a command waits for its turn (it holds port 47391 on 127.0.0.1 while
it has Chrome, and the port is freed however it ends). Then, with under 2 GB memory free, it waits for memory. Both waits
together last at most 8 minutes, the turn at most 7 of them; exit 4 = no turn in time, exit 3 = still too little memory
(`frames` needs neither).
Several shows can be worked on at once; their Chrome work takes turns. A partial `video 10 12` writes `<slug>-10-12.mp4`, not
the full mp4. `video` renders to a temp file, checks frame count and size (1080x1920) with ffprobe, then renames; on failure
the old mp4 stays and exit is 1. Page errors during `video` keep the mp4 but exit 1. `frames` needs `timing.txt` (one
`0.10-2.25 text` line per sentence, at most 22) and gives each sentence, plus the first and last frame, at least one picture.
`check` replaces out/qa.json for these shows (none is written). It samples 4 times a second at full size with the
video's own drawing code and flags: text or labels overlapping each other or the caption; outside the safe area
(40 px sides, 150 top, 300 bottom); average brightness under 20 or over 235 for 1 s or more; picture above the
captions unchanged for over 0.8 s; first and last frame clearly different; page errors; your selfCheck messages; an
event sound with no file in assets/sfx; a missed `expect`. Arrows, circles and the measure bar drawn with the helpers
count too (against text, labels, captions and the safe area, not against each other).

Every video frame (30 a second) of every `text` and `label` is also checked, so each word must be readable. "Fully visible" is opacity 0.9 or more:
- Never readable: opacity stays under 0.5 for the whole video (also 0 all the time). Check fails.
- Too short: fully visible for under 0.8 s in one appearance. `WARNING`, check does not fail.
- Blinks: gone, then back within 2 s. `WARNING`, check does not fail.

Look at a still for each `WARNING`: the times are measured, whether it hurts is your call. The same text drawn twice at once counts as one.
Every other text is checked on its own, except a counter: texts that differ only in their numbers count as one when one replaces the other
on the very next frame and the two are never asked for in the same frame (a `text`, `label` or `measure` call at opacity 0 still asks).
A leading minus ("-5", "−5") is part of the number. A label your scene skips with an `if` is seen only by `expect`.
Accepted limit: if an `if` swaps STEP 1 for STEP 2 with no gap, they count as one counter. Fade with opacity instead.
Accepted limit: two counters with the same unit on screen at once count as one, so a faint second one is missed.
This word check runs `draw3D` and `overlay` for every frame but skips every `renderer.render` call, so words must not depend on what is drawn.

## Word times, expect, grows
Times come from the spoken words, so a scene survives re-voicing. They work at the top of scene.js. Case and punctuation
are ignored; an unknown word or phrase is an error.
```js
import { run, at, end, atPhrase, END, grows } from '/starter/stage.js';
const rise = at('turns'), done = end('orange'), again = at('skin', 2), dive = atPhrase('dive into its skin'), DUR = END + .6;
const height = t => ss(rise, done, t);                              // may only grow
run({ duration: DUR, draw3D, expect: [['HEART', at('heart') + .5]], // the label (or text) HEART must be on screen then
  selfCheck: () => grows('height', height, rise, DUR) });           // several: [...grows(a), ...grows(b)]
```
Check cannot notice by itself that something shrinks: each thing that may only grow needs its own `grows` line, over all the time it is
on screen, given the size that is really drawn (after every factor), not only the curve behind it. It tests 30 times a second.

## Example scene: shows/<slug>/scene/scene.js
```js
import { THREE, run, look, V, ss, rng, envMap, label, text, measure, proj, words, TAU, PI } from '/starter/stage.js';
const DUR = +(words[words.length - 1].end + .6).toFixed(2);
const scene = new THREE.Scene(); scene.environment = envMap; scene.background = new THREE.Color('#3d6a96');
const sun = new THREE.DirectionalLight('#ffffff', 2.5); sun.position.set(3, 5, 4); scene.add(sun);
const geo = new THREE.SphereGeometry(1, 96, 48), p = geo.attributes.position, r = rng(7), bump = Array.from({ length: 6 }, () => V(r() - .5, r() - .5, r() - .5).normalize());
for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).normalize(); v.multiplyScalar(1 + bump.reduce((a, b) => a + .12 * Math.max(0, v.dot(b)) ** 3, 0)); p.setXYZ(i, v.x, v.y, v.z); }
geo.computeVertexNormals();
const stone = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#e4f1ff', roughness: .3, clearcoat: 1 })); scene.add(stone);
const fade = (t, a) => ss(a, a + .6, t) * (1 - ss(DUR - 1, DUR - .4, t));   // in at a, out before the end so the video loops
run({
  duration: DUR,
  shots: [['wide', 0], ['close', DUR / 2]],                       // [id, start]; each shot ends where the next starts
  events: [[.2, 'whoosh', 'open'], [DUR / 2, 'whoosh', 'closer']], // [t, sound name from assets/sfx, why]
  draw3D: t => {                                                  // set every changing thing from t, return the scene
    stone.rotation.set(.4, TAU * 4 * t / DUR, 0);                 // whole turns, so the end matches the start
    look(V(0, .6, 12 - 3 * Math.sin(PI * t / DUR)), V(0, 0, 0));
    return scene; },
  overlay: t => {                                                 // 1080x1920 pixels; words only via text/label/measure
    text('ICE FROM A WARM SKY', 540, 260, 64, '#ffffff', 'center', fade(t, .3));
    label('HAILSTONE', 300, 420, 'center', [-.5, .75, 0], '#ffe14d', fade(t, 2));   // anchor: [x, y] pixels or [x, y, z] world
    const [x0] = proj(-1, -1.3, 0), [x1, y] = proj(1, -1.3, 0); measure(x0, x1, y, '2 cm', ss(8, 9, t) * (1 - ss(14, 14.6, t)));
  },
  selfCheck: () => DUR > 50 ? [] : ['duration under 50 s'],      // problem strings; [] when fine
});
```
Never call `g.fillText` directly: check cannot see it. Draw arrows and circles with `arrow`/`circle`, or check cannot see
them. Check does not see leader lines or 3D cords.

## Checklist: mistakes made on the pupils video
- [ ] Bright enough at every key moment, not only on average.
- [ ] The picture never contradicts the words (light comes up, so the pupil must shrink, not stay wide).
- [ ] No change finishes before its words are spoken: start the move on the word (times in words.json).
- [ ] Effect sizes true to life, not exaggerated.
- [ ] Labels, arrows and cords clear of the captions and the frame edges.
- [ ] Realistic picture: no emoji or flat cartoons on top of it.
- [ ] Every leader line ends on the thing it names.
- [ ] Never a still picture for a second.
- [ ] Labels big enough to read on a phone (50 px or more).
- [ ] After making anything bigger in a fix, run check again and look at the edges.
- [ ] Labels follow the starter's rules: only through `label`/`text`, 50 px, inside the safe area, clear of captions.
- [ ] Limbs, joints and organs bend and sit the anatomically correct way (check a source).
- [ ] A change starts on the word that names it (`at('word')`).
- [ ] A repaired shot is viewed again together with the cuts around it.
- [ ] Nothing said to be "the same" changes shape.
- [ ] A quantity that only grows never shrinks on screen (`grows`).
- [ ] No pop-in or teleporting between shots.
