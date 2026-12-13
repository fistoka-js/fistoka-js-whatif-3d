// Prop: cat. A house cat with one continuous skin: standing, walking on the spot, sitting or lying, in three coats.
// Exports: meta, build(params, ctx). Everything that moves is a pure function of t. Lengths in cm, the cat faces +x.
// Sources opened: shoulder height 27 cm, and the lateral walk (hind foot, then the fore foot of the same side), the only gait its cats chose, on the floor and on a narrow bar:
//   Galvez-Lopez, Maes and Abourachid 2011, "The search for stability on narrow supports", Zoology 114; order RH, RF, LH, LF: Fig. 1 of PMC4100729.
//   Head and body about 46 cm (here 40 cm, nose to rump, with the head up), tail about 30 cm, slit pupils, face whiskers: Wikipedia "Cat".
//   Walks on its toes, claws hidden in sheaths when relaxed (so none show), triangular ears: Wikipedia "Cat anatomy". Four load-bearing toe pads: Wikipedia "Paw".
//   Tabby: thin curved vertical stripes, "M" on the forehead, lines from the eyes, marks round legs and tail: Wikipedia "Tabby cat".
// Not drawn: the small fifth claw on the inside of the fore leg. By eye: the length and thickness of each leg bone, the face, joint angles, step time and all small movements.

import * as THREE from 'three';
import { smin, segment } from './lib/solidMesh.js';
import { sweep, merge } from './lib/sweep.js';
import { sampledBounds } from './lib/sampled-bounds.js';
import { quadruped, walkLegs, eyes, lids, blob, mirror, wave, spline, pawAt, pricked } from './lib/quadruped.js';

export const meta = {
  name: 'cat',
  summary: 'A realistic house cat: standing, walking on the spot, sitting or lying, with a plain, tabby or tuxedo coat.',
  tags: ['animal', 'nature'],
  floats: false,
  params: {
    color: { type: 'color', default: '#d98a45', doc: 'fur colour; stripes are a darker shade of it' },
    coat: { type: 'enum', values: ['solid', 'tabby', 'tuxedo'], default: 'tabby', doc: 'plain, striped, or with white chest, belly, paws and muzzle' },
    pose: { type: 'enum', values: ['standing', 'walking', 'sitting', 'lying'], default: 'standing', doc: 'walking stays on the spot' },
  },
  animatable: {},
};

// Skeletons. Legs are [shoulder blade, shoulder, elbow, wrist, paw, toe] and [hip, knee, heel, paw, toe]; z is for the left side.
const STAND = {
  trunk: [[-15, 21.4, 0], [-8, 21.3, 0], [0.5, 20.6, 0], [10.5, 20.2, 0]], neck: [[9.4, 22, 0], [14.6, 25.6, 0]], head: { at: [17.6, 27.2, 0], pitch: 0, yaw: 0 },
  tail: Array.from({ length: 19 }, (_, i) => [-16.5 - i * 1.6, 22.6, 0]),
  legs: mirror([[7.2, 24, 2.3], [11.2, 18.8, 2.9], [7.4, 13.6, 3.1], [8.8, 4.1, 2.6], [10, 1.35, 2.5], [12.1, 1, 2.5]], [[-11.8, 20.6, 2.5], [-7, 14, 3.2], [-15, 7.2, 2.7], [-13.4, 1.35, 2.6], [-11.2, 1, 2.6]]),
};
const SIT = {
  trunk: [[-9.5, 2.9, 0],[-6.6, 7.6, 0], [-2.2, 14, 0], [4.4, 20.4, 0]], neck: [[2.6, 22, 0], [5.8, 27.4, 0]], head: { at: [8, 30, 0], pitch: 0, yaw: 0 },
  legs: mirror([[1.2, 23.4, 2], [5.2, 18.6, 2.7], [3.4, 13.4, 2.8], [5, 3.9, 2.1], [5.9, 1.35, 2], [8, 1, 2]], [[-6.6, 4.8, 3], [-1.4, 7.8, 5.6], [-8.2, 1.3, 5.2], [-2.2, 1.25, 5], [0, 1, 5.1]]),
};
const LIE = {
  trunk: [[-15, 4.4, 0], [-8.5, 5.1, 0], [-0.5, 5.3, 0], [8.8, 6.6, 0]], neck: [[7, 8.8, 0], [11.4, 13.8, 0]], head: { at: [13.8, 16.2, 0], pitch: 0, yaw: 0 },
  legs: mirror([[4.2, 10.4, 2.4], [9.2, 5.8, 3.2], [4.6, 2, 4], [13.6, 1.3, 3], [16.2, 1.1, 2.6], [18.3, 1, 2.5]], [[-10.5, 5, 3], [-3, 6.6, 5], [-11.5, 1.3, 5.6], [-5.4, 1.25, 5.8], [-3.2, 1, 5.8]]),
};
const tails = {
  up: t => spline([[-16.2, 22.4, 0], [-20.5, 21.8, 0.3 * wave(t, 4)], [-24.5, 24, 1.1 * wave(t, 4, -0.5)], [-26.4, 30, 1.9 * wave(t, 4, -1)], [-27.5, 36, 2.6 * wave(t, 4, -1.5)], [-31, 40, 3.2 * wave(t, 4, -2)]], 18),
  round: t => { const k = Math.max(0, wave(t, 3)) ** 2; return spline([[-10.8, 3, 0], [-14, 1.5, 3], [-11.5, 1.2, 7.6], [-5, 1.1, 10], [1.5, 1.1, 9.6], [6.6, 1.2 + 1.2 * k, 7.6 + 0.8 * k]], 18); },
  side: t => { const k = Math.max(0, wave(t, 3)) ** 2; return spline([[-16.6, 4, 0], [-20.4, 1.5, 2], [-20, 1.2, 7], [-14, 1.1, 10], [-7.5, 1.1, 10.8], [-1.5, 1.2 + 1.4 * k, 10 + k]], 18); },
};

// The head, in its own axes (x forward, y up), z taken as positive on both sides.
function headAt(x, y, zz) {
  const z = Math.abs(zz);
  let d = blob(x, y, z, [-0.4, 0.5, 0], [4.3, 3.75, 3.95]);
  d = smin(d, blob(x, y, z, [0.8, -1.4, 2], [2.3, 1.9, 1.9]), 1.2);                          // cheeks
  d = smin(d, segment(x, y, z, [2.6, 1.1, 0], [4.75, -0.75, 0], 1.05, 0.62), 1);             // bridge of the nose
  d = smin(d, segment(x, y, z, [2.9, 1.75, 1.2], [1.6, 2, 2.8], 0.5, 0.5), 1);               // brow
  d = smin(d, blob(x, y, z, [3.75, -1.75, 0.85], [1.55, 0.95, 1.12]), 0.45);                 // whisker pads
  d = smin(d, blob(x, y, z, [3.35, -2.55, 0], [1.45, 0.85, 1.15]), 0.5);                      // chin
  return smin(d, blob(x, y, z, [5.05, -0.95, 0], [0.5, 0.42, 0.55]), 0.2);                   // nose leather
}
const EYE = { at: [2.08, 0.5, 1.66], gaze: [0.84, 0.05, 0.54], r: 1.4, open: [0.8, 1.02], slant: 0.28 }, carve = (d, p) => lids(d, p, EYE);
const EAR = { at: [-0.1, 2.5, 2.2], to: [-0.5, 7.6, 3.75], face: [0.86, 0.1, 0.5], swing: [0, 0, 0.6], k: 0.7, ...pricked(5, 2) };

// The coat, painted on the standing cat: x -16 (rump) to 10 (chest), head round (17.6, 27.2), tail from x -16.5 back.
const COAT = `
void coat(vec3 p, vec2 flag) {
  vec3 h = p - vec3(17.6, 27.2, 0.0); float az = abs(p.z), hz = abs(h.z);
  float head = smoothstep(-5.0, -3.0, h.x) * smoothstep(-5.5, -3.8, h.y), leg = (1.0 - smoothstep(14.0, 17.5, p.y)) * (1.0 - head), tail = smoothstep(-16.5, -18.5, p.x) * smoothstep(17.0, 20.0, p.y);
  vec3 q = mix(vec3(p.x * 1.1, p.yz * 5.0), vec3(p.x * 5.0, p.y * 1.1, p.z * 5.0), leg); q = mix(q, vec3(h.x * 2.2, h.yz * 5.5), head);
  float fur = 0.45 * n3(q) + 0.55 * n3(q * 2.3 + 7.0), soft = n3(p * 0.35);
  gT = vec3(0.62 + 0.72 * fur + 0.16 * (soft - 0.5));
  float under = (1.0 - smoothstep(15.0, 20.0, p.y)) * smoothstep(13.0, 15.5, p.y) * smoothstep(-15.0, -9.0, p.x) * (1.0 - smoothstep(0.8, 3.8, az));
#if COAT != 2
  under *= 1.0 - smoothstep(5.0, 12.0, p.x);                                                                              // on the tuxedo it runs on into the bib
#endif
  float muzzle = head * (1.0 - smoothstep(1.0, 1.5, length((h - vec3(3.9, -2.2, 0.0)) / vec3(1.5, 1.15, 1.75))));
#if COAT == 1
  float wob = 1.6 * n3(p * vec3(0.16, 0.22, 0.3)), bar = 0.0;
  float side = sin(2.1 * (p.x + wob * 1.3 + 0.35 * sin(p.y * 0.35)) ) + 0.5 * (n3(p * vec3(0.5, 0.25, 0.4)) - 0.5);
  bar = smoothstep(0.25, 0.65, side) * smoothstep(15.0, 18.5, p.y) * (1.0 - head) * (1.0 - tail) * (0.55 + 0.45 * smoothstep(0.35, 0.6, n3(p * vec3(0.4, 0.5, 0.2) + 3.0)));
  bar = max(bar, smoothstep(0.3, 0.7, sin(p.y * 2.3 + p.x * 0.5 + wob)) * leg * smoothstep(2.6, 4.5, p.y) * 0.85);
  bar = max(bar, smoothstep(0.0, 0.5, sin(p.x * 1.75)) * tail); bar = max(bar, smoothstep(-42.0, -44.0, p.x));
  bar = max(bar, (1.0 - smoothstep(0.5, 1.1, az)) * smoothstep(23.5, 24.8, p.y) * (1.0 - head) * (1.0 - tail));
  float top = smoothstep(1.5, 2.2, h.y) * smoothstep(3.2, 2.2, h.x), v = min(abs(hz - 0.42 - 0.1 * h.y + 0.1 * h.x), abs(hz - 1.45 - 0.12 * (3.0 - h.y)));
  bar = max(bar, head * top * (1.0 - smoothstep(0.14, 0.3, v)));                                                         // the M and its lines
  float cheek = min(abs(h.y - 0.35 + 0.25 * (2.4 - h.x)), abs(h.y + 1.35 + 0.1 * (2.0 - h.x)));
  bar = max(bar, head * (1.0 - smoothstep(0.12, 0.3, cheek)) * smoothstep(2.6, 3.0, hz) * smoothstep(3.0, 2.2, h.x));
  gT *= mix(vec3(1.12, 1.08, 1.04), vec3(0.52, 0.4, 0.32), clamp(bar, 0.0, 1.0) * (0.8 + 0.3 * fur) * (1.0 - smoothstep(0.1, 0.6, under))) * (1.0 + 0.7 * under);
  lay(vec3(0.95, 0.76, 0.52) * (0.8 + 0.35 * fur), under * 0.3);                                                         // the belly: cream, still in the colour of the coat
  float pale = max(muzzle,head * smoothstep(0.5, 2.0, h.x) * (1.0 - smoothstep(0.75, 1.05, length((h - vec3(3.3, 0.6, 0.0)) / vec3(9.0, 1.25, 1.0) - vec3(0.0, 0.0, sign(h.z) * 2.2)))) * 0.5);
  lay(vec3(0.9, 0.82, 0.7) * (0.8 + 0.35 * fur), pale * 0.85);
#elif COAT == 2
  float edge = 0.8 * (n3(p * 0.9) - 0.5) + 0.35 * (fur - 0.5);
  float bib = smoothstep(0.0, 0.25, 1.0 - length((p - vec3(14.0, 19.0, 0.0)) / vec3(6.5, 7.5, 3.4)) + 0.25 * edge) * (1.0 - head);
  float sock = 1.0 - smoothstep(-0.2, 0.2, p.y - (p.x > 0.0 ? 4.6 : 6.6) - edge);
  float blaze = head * smoothstep(-0.06, 0.08, 0.08 * edge + max(1.0 - length((h - vec3(4.0, -2.3, 0.0)) / vec3(2.6, 1.8, 2.3)), min(0.3 - hz * 0.5 - 0.1 * max(h.y, 0.0), h.x - 2.0)));
  lay(vec3(0.95, 0.93, 0.9) * (0.82 + 0.28 * fur), max(max(bib, sock), max(smoothstep(0.3, 0.6, under + 0.3 * edge), blaze)));
#else
  gT *= 1.0 + 0.14 * max(under, muzzle);
#endif
  float skin = smoothstep(0.3, 0.9, flag.x) * (0.75 + 0.25 * n3(h * 4.0));
  lay(vec3(0.8, 0.42, 0.35), skin * 0.85);
  vec3 no = (h - vec3(5.2, -0.8, 0.0)) / vec3(0.75, 0.42, 0.28 + 0.32 * smoothstep(-1.2, -0.6, h.y));                      // nose leather
  float nose = head * (1.0 - smoothstep(0.85, 1.05, length(no))), hole = head * (1.0 - smoothstep(0.1, 0.17, length(vec2(hz - 0.3, (h.y + 0.95) * 1.5)))) * step(4.9, h.x);
  float mouth = head * step(3.0, h.x) * max((1.0 - smoothstep(0.04, 0.1, hz)) * step(h.y, -1.15) * step(-2.15, h.y), (1.0 - smoothstep(0.05, 0.13, abs(h.y + 2.2 - 0.3 * (hz - 0.2) * step(0.2, hz)))) * step(hz, 1.5));
  lay(vec3(0.7, 0.32, 0.3), nose); lay(vec3(0.04, 0.014, 0.012), max(hole, mouth * 0.85)); gWet = nose * 0.7;
  float toe = (1.0 - smoothstep(1.5, 2.1, p.y)) * smoothstep(0.0, 0.5, p.x > 0.0 ? p.x - 11.3 : p.x + 12.0), tz = abs(az - (p.x > 0.0 ? 2.5 : 2.6));
  lay(vec3(0.02), 0.55 * toe * (1.0 - smoothstep(0.03, 0.14, min(tz, abs(tz - 0.84)))));
}`;
const IRIS = `
vec3 iris(float y, float z, float r) {
  vec3 c = mix(vec3(0.5, 0.56, 0.1), vec3(0.8, 0.52, 0.09), smoothstep(0.55, 0.18, r)) * (0.65 + 0.5 * n3(vec3(atan(y, z) * 7.0, r * 3.0, 1.0)));
  c *= 1.0 - 0.8 * smoothstep(0.58, 0.72, r);
  return mix(c, vec3(0.004), 1.0 - smoothstep(-0.015, 0.02, abs(z) - 0.19 * (1.0 - y * y / 0.32)));                       // slit pupil
}`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { pose } = params, walking = pose === 'walking', T = 1;
  const step = walkLegs(STAND.legs, { T, reach: 5, lift: 2.6, duty: 0.64 });
  const base = { standing: STAND, walking: STAND, sitting: SIT, lying: LIE }[pose], tail = { sitting: tails.round, lying: tails.side }[pose] || tails.up;
  const at = t => {
    const look = walking ? 0.1 * wave(t, 2) : 0.34 * wave(t, 1) * Math.abs(wave(t, 1)) + 0.05 * wave(t, 5), flick = (n, ph) => 0.7 * Math.max(0, wave(t, n, ph)) ** 12, bob = walking ? 0.25 * Math.sin(4 * Math.PI * t / T) : 0;
    return { ...base, trunk: base.trunk.map(([x, y, z], i) => [x, y + bob * (i < 2 ? 1 : -1), z]), neck: base.neck.map(([x, y, z], i) => [x, y - bob * (1 - i), z]),
      head: { at: [base.head.at[0], base.head.at[1] + 0.12 * wave(t, 4), 0], yaw: look, pitch: -0.06 + 0.05 * wave(t, 2, 1), tilt: 0.06 * wave(t, 1, 2) },
      tail: tail(t), ears: [flick(3, 0.4), -flick(2, 2.4)], legs: walking ? step(t) : base.legs };
  };
  const cat = quadruped({
    color: params.color, key: 'cat-' + params.coat, rest: { ...base, tail: tail(0) }, stand: STAND, folded: { sitting: 'H', lying: 'FH' }[pose], at, breath: t => 0.11 * wave(t, 4),
    size: {
      trunk: [[[3.6, -0.3, 0], [6.2, 4.7, 4.1]], [[4.2, -0.5, 0], [7.4, 4.9, 4.2]], [[4.6, -0.8, 0], [8, 5.9, 4.5]]], neck: [3.7, 2.7], tail: u => 1.45 - 0.45 * u,
      fore: [[2.3, 1.7, 0.8], [1.7, 1.6, 0.9], [1.65, 1.05], [1.05, 1.05]], hind: [[4.4, 2.6, 0.72], [2.3, 1.05, 0.9], [1.1, 1.05]], paw: pawAt,
    },
    k: { trunk: 3, neck: 4, head: 2.2, tail: 1.6, leg: 2.6, joint: 1.1, paw: 0.8 }, headAt, ear: EAR, carve, headR: 8.6, trunkR: 7.5, limbR: 3.4, soft: 0.8,
    step: 1, spots: [{ bone: 'head', at: [1.6, 0.6, 0], m: 2.2, r: 9 }, { bone: 'ear', at: [4.4, 0, 0], m: 2.4, r: 2.4 }, { bone: 'paw', at: [0.8, 0, 0], m: 2.3, r: 2.4 }],
    coat: `#define COAT ${['solid', 'tabby', 'tuxedo'].indexOf(params.coat)}\n` + COAT,
  }, ctx, keep);

  const lid = eyes(cat, { ...EYE, iris: IRIS, key: 'cat' }, ctx, keep), hairs = [];
  for (const s of [1, -1]) {
    const hair = (a, b, c, r = 0.05) => { const w = sweep(THREE, 6, 3, u => r * (1 - 0.8 * u)), m = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c)); w.set(u => m.getPoint(u).toArray()); hairs.push(w.geo); };
    for (let i = 0; i < 8; i++) { const row = i % 4, far = i > 3 ? 1 : 0, y = -1.25 - 0.3 * row; hair([4.2 - 0.5 * far, y, s * 1.65], [4.4 - far, y + 0.5 - 0.3 * row, s * 5], [2.6 - 1.3 * far, y + 0.3 - 0.95 * row, s * (8.6 - 0.5 * row + 0.5 * far)]); }
    for (let i = 0; i < 3; i++) hair([2.7, 2.1, s * (1.5 + 0.25 * i)], [3.6, 3.6, s * (1.9 + 0.5 * i)], [3.2, 5.2 - 0.4 * i, s * (2.4 + 1.1 * i)], 0.035);
  }
  cat.head.add(new THREE.Mesh(keep(merge(THREE, hairs)), keep(ctx.mat.solid(0xf4f1ea, { rough: 0.5, rim: 0.3 }))));

  const group = new THREE.Group(); group.add(cat.group); group.rotation.y = -0.6;         // turned a little, so face and side both show
  const update = t => { cat.update(t); lid.value = Math.max(0, wave(t, 4, 1.2)) ** 40; };
  const bounds = sampledBounds(THREE, group, update, Array.from({ length: walking ? 60 : 36 }, (_, i) => walking ? i / 5 + (i % 12) / 60 : i / 3), 0.25); bounds.min.y += 0.25;         // no gap under the feet
  return {
    object: group, bounds, update,
    setColor(hex) { ctx.mat.setColor(cat.skin, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
