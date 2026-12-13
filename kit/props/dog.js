// Prop: dog. Two breeds with one continuous skin each: a German shepherd (upright ears) and a beagle (hanging ears), standing,
// walking on the spot or sitting. Exports: meta, build(params, ctx). Everything that moves is a pure function of t.
// The dog faces +x and is drawn 27 units high at the withers (the top of the shoulders), whatever its breed.
// Sources opened: German shepherd: length 10 to height 9, skull and muzzle equally long, ears upright, moderately pointed and set high,
//   almond eyes, tail to the hock in a slight sabre curve, black and tan: United Kennel Club breed standard, German Shepherd Dog.
//   Beagle: slightly longer than tall, square-cut muzzle, ears set low, close to the head (real ones, drawn out, reach nearly to the end of the nose; these are shorter),
//   large eyes well apart, short brushed tail set fairly high, black, white and tan: United Kennel Club breed standard, Beagle.
//   Walks on four toes: Wikipedia "Dog anatomy". Walk RH, RF, LH, LF (the usual walk of four-legged mammals): PMC4100729.
// By eye: the length and thickness of each bone, the face, the sitting pose, and the rates of panting, wagging and walking.

import * as THREE from 'three';
import { smin, segment } from './lib/solidMesh.js';
import { strap } from './lib/sweep.js';
import { sampledBounds } from './lib/sampled-bounds.js';
import { quadruped, walkLegs, eyes, lids, blob, mirror, wave, spline, pawAt, pricked } from './lib/quadruped.js';

export const meta = {
  name: 'dog',
  summary: 'A realistic dog, German shepherd or beagle: standing, walking on the spot or sitting, wagging its tail, panting or not.',
  tags: ['animal', 'nature'],
  floats: false,
  params: {
    color: { type: 'color', default: '#c08447', doc: 'colour of the tan fur; black and white patches stay' },
    breed: { type: 'enum', values: ['shepherd', 'beagle'], default: 'shepherd', doc: 'shepherd = upright ears, black back; beagle = hanging ears, black, white and tan' },
    pose: { type: 'enum', values: ['standing', 'walking', 'sitting'], default: 'standing', doc: 'walking stays on the spot' },
    panting: { type: 'bool', default: true, doc: 'mouth open with the tongue out; false = mouth shut' },
  },
  animatable: {},
};

// Skeletons, as in cat.js: [shoulder blade, shoulder, elbow, wrist, paw, toe] and [hip, knee, hock, paw, toe].
const STAND = {
  trunk: [[-13.6, 21.7, 0], [-7.5, 22, 0], [1, 21.2, 0], [11, 20.4, 0]], neck: [[9, 22.2, 0], [15.2, 26.8, 0]], head: { at: [17.8, 28.8, 0], pitch: 0, yaw: 0 },
  tail: Array.from({ length: 15 }, (_, i) => [-15.5 - i * 1.2, 22.6, 0]),
  legs: mirror([[7.2, 24, 2.2], [12.2, 18.2, 2.9], [7.8, 13.4, 3.1], [8.6, 5, 2.8], [9.7, 1.35, 2.7], [12, 1, 2.7]], [[-11, 20.6, 2.5], [-6.6, 13.8, 3.2], [-15, 7.5, 2.8], [-13.7, 1.35, 2.8], [-11.4, 1, 2.8]]),
};
const SIT = {
  trunk: [[-10.5, 3.2, 0],[-7.4, 8.1, 0], [-2.6, 15, 0], [3.4, 21.8, 0]], neck: [[2.4, 23, 0], [6.8, 28.8, 0]], head: { at: [9.2, 31, 0], pitch: 0, yaw: 0 },
  legs: mirror([[1.2, 24.4, 2.1], [6.8, 20, 2.8], [3.6, 14, 3], [5, 4.9, 2.5], [6, 1.35, 2.4], [8.3, 1, 2.4]], [[-7.4, 5.2, 3], [-1.2, 8.4, 5.9], [-7.6, 1.35, 5.6], [-1.6, 1.25, 5.4], [0.7, 1, 5.5]]),
};

const BREEDS = {
  shepherd: {
    eye: [2.05, 0.75, 1.25], gaze: [0.8, 0.1, 0.59], r: 0.95, open: [0.5, 0.66], nose: [8.75, -0.15],
    ear: { at: [-0.8, 2, 1.75], to: [-0.5, 7.4, 2.55], face: [0.9, 0.05, 0.42], swing: [0, 0, 0.7], k: 0.8, ...pricked(5.4, 1.7) },
    head(x, y, z) {
      let d = blob(x, y, z, [-0.5, 0.4, 0], [3.7, 3, 3.1]);
      d = smin(d, blob(x, y, z, [0.5, -1, 1.4], [2.7, 1.9, 1.65]), 1.4);
      d = smin(d, segment(x, y, z, [2.2, 0, 0.45], [7.5, -0.6, 0.4], 1.65, 1.2), 1.3);
      d = smin(d, blob(x, y, z, [5.5, -1.15, 0.7], [2.9, 0.95, 1.1]), 0.6);
      return smin(d, segment(x, y, z, [2, 1.45, 0.85], [0.8, 1.6, 1.8], 0.6, 0.5), 1);
    },
    jaw: [6.9, 0.95, 0.68], neck: [4.5, 3.1], tail: u => 1.25 + 1.5 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.08)) - 0.75 * u, brush: [1200, 2], legs: 1, trunk: 1,
    tails: {
      up: t => spline([[-15, 22.8, 0], [-18.4, 20.4, 0.9 * wave(t, 24)], [-20.4, 15.5, 2.4 * wave(t, 24, -0.5)], [-21.6, 10.8, 3.8 * wave(t, 24, -0.9)], [-23.6, 7, 4.8 * wave(t, 24, -1.3)]], 14),
      floor: t => spline([[-11.2, 3.7, 0], [-15.2, 2.5, 0.9 * wave(t, 24)], [-19.6, 2.3, 2.6 * wave(t, 24, -0.5)], [-24, 2.1, 4.4 * wave(t, 24, -0.9)], [-28, 2, 5.8 * wave(t, 24, -1.3)]], 14),
    },
  },
  beagle: {
    eye: [2.1, 0.5, 1.5], gaze: [0.82, 0.04, 0.57], r: 1.2, open: [0.68, 0.8], nose: [7.75, -0.2],
    ear: {
      at: [-1.1, 1, 2.75], to: [0.9, -5.2, 4.7], face: [0.25, 0.25, 1], swing: [0.5, 0, 0.9], k: 0.3,
      shape(h, y, z) { const k = Math.min(1, Math.max(0, h / 6.8)), w = 1.1 + 1.15 * Math.sin(Math.PI * (0.12 + 0.62 * k)); return (Math.hypot(Math.max(0, h - 5), Math.max(0, -h), Math.max(0, Math.hypot(y * 2.6, z) - w + 1.4)) - 1.4) * 0.45; },
      inside: () => 0, hangs: true,
    },
    head(x, y, z) {
      let d = blob(x, y, z, [-0.6, 0.6, 0], [3.9, 3.2, 3]);
      d = smin(d, blob(x, y, z, [0.5, -0.9, 1.5], [2.7, 2, 1.7]), 1.4);
      d = smin(d, segment(x, y, z, [2.2, -0.2, 0.5], [6.5, -0.65, 0.5], 1.6, 1.2), 1);
      d = smin(d, blob(x, y, z, [5, -1.4, 0.75], [2.6, 1.2, 1]), 0.6);
      return smin(d, segment(x, y, z, [2.1, 1.5, 0.95], [0.9, 1.6, 2], 0.6, 0.5), 1);
    },
    jaw: [6, 1.05, 0.8], neck: [4.6, 3.2], tail: u => 1.3 - 0.3 * u * u, spots: [{ bone: 'tail', at: [1, 0, 0], m: 1.8, r: 1.6 }], brush: [400, 0.6, 8, -0.8], legs: 1.14, trunk: 1.06,
    tails: {
      up: t => spline([[-15, 23.4, 0], [-17.6, 25.4, 0.8 * wave(t, 24)], [-19.4, 29, 2 * wave(t, 24, -0.4)], [-19.6, 33, 3.2 * wave(t, 24, -0.8)], [-18.4, 36.4, 4.2 * wave(t, 24, -1.2)]], 14),
      floor: t => spline([[-11.2, 4, 0], [-14.8, 2.8, 0.8 * wave(t, 24)], [-18.2, 3.6, 2.2 * wave(t, 24, -0.4)], [-20.8, 5.6, 3.6 * wave(t, 24, -0.8)], [-22.4, 8.2, 4.6 * wave(t, 24, -1.2)]], 14),
    },
  },
};

// Painted on the standing dog: rump x -15, chest x 14, head round (17.8, 28.8), tail from x -15.5 back.
const COAT = `
void coat(vec3 p, vec2 flag) {
  vec3 h = p - vec3(17.8, 28.8, 0.0); float az = abs(p.z), hz = abs(h.z), ear = smoothstep(0.35, 0.65, flag.y);
  float head = max(ear, smoothstep(-5.0, -3.0, h.x) * smoothstep(-5.5, -3.5, h.y + 0.3 * h.x)), leg = (1.0 - smoothstep(13.0, 17.0, p.y)) * (1.0 - head), tail = smoothstep(-15.0, -17.0, p.x) * smoothstep(16.5, 19.5, p.y) *(1.0 - head);
  vec3 q = mix(vec3(p.x * 1.0, p.yz * 4.0), vec3(p.x * 4.0, p.y * 1.0, p.z * 4.0), leg); q = mix(q, vec3(h.x * 2.0, h.yz * 5.0), head);
  float fur = 0.45 * n3(q) + 0.55 * n3(q * 2.3 + 7.0), edge = 1.6 * (n3(p * 0.7) - 0.5) + 0.9 * (fur - 0.5);
  gT = vec3(0.62 + 0.72 * fur + 0.2 * (n3(p * 0.3) - 0.5)); vec3 black = vec3(0.018, 0.016, 0.015) * (0.5 + 1.6 * fur), white = vec3(0.86, 0.83, 0.77) * (0.82 + 0.3 * fur);
  float dark = 0.0, pale = 0.0, m = h.x - NOSE.x;
#if BREED == 0
  gTurn = max(step(flag.y, -0.5), 0.6 * tail);
  dark = smoothstep(-0.6, 0.8, p.y - 18.6 - 1.2 * sin(p.x * 0.25 + 2.0) + edge) * (1.0 - smoothstep(10.5, 13.0, p.x + edge)) * (1.0 - head);
  dark = max(dark, smoothstep(-0.5, 0.6, p.x - 8.0 + edge) * smoothstep(21.5, 24.5, p.y) * (1.0 - head) * smoothstep(2.6, 0.8, az) * 0.9);
  dark = max(dark, tail * smoothstep(-0.8, 0.8, p.y - 20.8 + edge + 3.0 * smoothstep(-25.0, -31.0, p.x)));
  dark = max(dark, head * (1.0 - ear) * smoothstep(-0.5, 0.7, h.x - 3.8 + 0.6 * edge + 0.9 * min(h.y, 0.0)));                              // mask
  dark = max(dark, head * (1.0 - ear) * (1.0 - smoothstep(0.6, 1.5, abs(hz - 0.2))) * smoothstep(0.7, 1.4, h.y) * 0.55); dark = max(dark, ear * 0.75);
  float belly = (1.0 - smoothstep(15.0, 20.0, p.y)) * smoothstep(12.5, 15.0, p.y) * (1.0 - smoothstep(0.8, 3.8, az)) * (1.0 - smoothstep(6.0, 13.0, p.x)) * (1.0 - head);
  gT *= 1.0 + 0.6 * belly; pale = max(0.25 * belly,(1.0 - smoothstep(6.0, 9.0, p.y)) * 0.35 * (1.0 - head));
#else
  dark = smoothstep(-0.6, 0.6, p.y - 18.2 - 1.6 * sin(p.x * 0.3 + 0.6) + edge) * (1.0 - smoothstep(7.5, 9.5, p.x + edge)) * (1.0 - head) * (1.0 - smoothstep(-25.5, -26.5, p.x + edge));
  pale = (1.0 - smoothstep(-0.5, 0.5, p.y - 15.2 - 1.3 * sin(p.x * 0.35) - 4.0 * (1.0 - smoothstep(1.2, 3.0, az)) + edge)) * (1.0 - head);
  pale = max(pale, smoothstep(-0.4, 0.5, p.x - 11.3 - 0.3 * (p.y - 19.0) + edge) * (1.0 - smoothstep(24.0, 27.0, p.y)) * (1.0 - head)); pale = max(pale, tail * smoothstep(-26.0, -27.0, p.x + edge));
  gT *= 1.0 - 0.22 * smoothstep(0.2, 0.9, flag.y);                                            // the flap is a little darker
  pale = max(pale, head * (1.0 - ear) * smoothstep(-0.2, 0.25, max(h.x - 4.3 - 0.35 * abs(h.y + 1.0) + 0.4 * edge, min(0.42 - hz - 0.05 * h.x, h.x) + 0.1 * edge)));
#endif
  lay(black, dark); lay(white, pale);
  lay(vec3(0.36, 0.2, 0.16), 0.8 * smoothstep(0.3, 0.9, flag.x));
  float face = head * (1.0 - ear), nose = face * (1.0 - smoothstep(0.82, 1.0, length((h - vec3(NOSE.x - 0.1, NOSE.y, 0.0)) / vec3(0.85, 0.75, 0.9))));
  float hole = face * step(NOSE.x, h.x) * (1.0 - smoothstep(0.12, 0.2, length(vec2(hz - 0.34, (h.y - NOSE.y + 0.05) * 1.2))));
  float gape = PANT * clamp(h.x - 1.6, 0.0, 7.0) * 0.27, lip = -2.05 + 0.12 * cos(h.x * 1.2);                                          // how far the jaw hangs here
  float mouth = face * step(2.0, h.x) * (PANT > 0.5 ? smoothstep(0.0, 0.18, lip + 0.12 - h.y) * smoothstep(0.0, 0.18, h.y - lip + gape - 0.05) * (1.0 - smoothstep(JAW - 0.12, JAW + 0.1, hz)) : 0.0);
  float line = face * step(2.0, h.x) * step(h.x, NOSE.x - 0.5) * (1.0 - smoothstep(0.05, 0.14, abs(h.y - lip))) * (1.0 - PANT * 0.3);
  lay(vec3(0.012), max(nose, line)); lay(vec3(0.16, 0.02, 0.022), mouth); lay(vec3(0.002), hole); gWet = max(nose * 0.9, mouth * 0.6);
  float tx = p.x > 0.0 ? p.x - 11.2 : p.x + 12.2, toe = (1.0 - smoothstep(1.5, 2.1, p.y)) * smoothstep(0.0, 0.5, tx) * (1.0 - head), tz = abs(az - (p.x > 0.0 ? 2.7 : 2.8));
  lay(vec3(0.02), 0.6 * toe * (1.0 - smoothstep(0.03, 0.14, min(tz, abs(tz - 0.84)))));
  float claw = toe * smoothstep(tz < 0.84 ? 2.75 : 2.05, tz < 0.84 ? 2.95 : 2.25, tx) * (1.0 - smoothstep(0.14, 0.24, abs(tz - (tz < 0.84 ? 0.42 : 1.2)))); lay(vec3(0.02), claw);
}`;
const IRIS = `
vec3 iris(float y, float z, float r) {
  vec3 c = vec3(0.2, 0.075, 0.02) * (0.7 + 0.6 * n3(vec3(atan(y, z) * 6.0, r * 3.0, 1.0)));
  c = mix(c, vec3(0.3, 0.26, 0.23), smoothstep(0.84, 0.9, r)); c *= 1.0 - 0.8 * (1.0 - smoothstep(0.0, 0.14, abs(r - 0.78)));
  return mix(c, vec3(0.003), 1.0 - smoothstep(0.37, 0.42, r));
}`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { pose } = params, Q = BREEDS[params.breed], walking = pose === 'walking', sitting = pose === 'sitting', open = params.panting ? 1 : 0;
  const step = walkLegs(STAND.legs, { T: 1, reach: 5, lift: 2.6, duty: 0.64 }), base = sitting ? SIT : STAND, tail = Q.tails[sitting ? 'floor' : 'up'];
  const at = t => {
    const bob = walking ? 0.25 * Math.sin(4 * Math.PI * t) : 0, look = walking ? 0.08 * wave(t, 2) : 0.36 * wave(t, 1) * Math.abs(wave(t, 1)), ear = params.breed === 'beagle' ? 0.12 * wave(t, 6) : 0.5 * Math.max(0, wave(t, 3)) ** 10;
    return { ...base, trunk: base.trunk.map(([x, y, z], i) => [x, y + bob * (i < 2 ? 1 : -1), z]), neck: base.neck.map(([x, y, z], i) => [x, y - bob * (1 - i), z]),
      head: { at: [base.head.at[0], base.head.at[1] + 0.12 * wave(t, 4), 0], yaw: look, pitch: -0.08 + 0.04 * wave(t, 2, 1), tilt: 0.12 * Math.max(0, wave(t, 1, 3.6)) ** 2 },
      tail: tail(t), ears: [ear, -ear], legs: walking ? step(t) : base.legs };
  };
  const [jx, j0, j1] = Q.jaw, drop = open * 1.35, s = v => v.toFixed(3), L = Q.legs, eye = { at: Q.eye, gaze: Q.gaze, r: Q.r, open: Q.open, slant: 0.2, iris: IRIS, key: 'dog' };
  const dog = quadruped({
    color: params.color, key: `dog-${params.breed}-${open}`, rest: { ...base, tail: tail(0) }, stand: STAND, folded: sitting && 'H', at, breath: t => open ? 0.07 * wave(t, 30) : 0.11 * wave(t, 4),
    size: {
      trunk: [[[3, -0.5, 0], [6, 4.6, 4]], [[4.2, -0.3, 0], [7.6, 4.8, 4.1]], [[5.2, -1.3, 0], [8.2, 6.6, 4.5]]].map(([c, r]) => [c, r.map((v, i) => i ? v * Q.trunk : v)]), neck: Q.neck, tail: Q.tail,
      fore: [[2.4 * L, 1.9, 0.8], [1.9, 1.75, 0.9], [1.6 * L, 1.05 * L], [1.1 * L, 1.1 * L]], hind: [[4.5, 2.6, 0.72], [2.3, 1.1 * L, 0.9], [1.15 * L, 1.1 * L]], paw: (x, y, z) => pawAt(x, y, z),
    },
    k: { trunk: 3, neck: 4, head: 2, tail: 1.6, leg: 2.6, joint: 1.1, paw: 0.8 },
    headAt(x, y, zz) {
      const z = Math.abs(zz); let d = Q.head(x, y, z);
      d = smin(d, segment(x, y, z, [1, -2.1, 0.9], [jx, -2.15 - drop, 0.2], j0, j1), open ? 0.35 : 0.5);             // lower jaw
      return smin(d, blob(x, y, z, [...Q.nose, 0], [0.62, 0.6, 0.8]), 0.25);
    },
    carve: (d, p) => lids(d, p, eye),
    ear: Q.ear, brush: Q.brush, headR: 10, trunkR: 8.5, limbR: 3.6, soft: 0.8, rough: 0.8,
    step: 1, spots: [{ bone: 'head', at: [3.4, -0.2, 0], m: 2.2, r: 9 }, { bone: 'ear', at: [4.4, 0, 0], m: 2.4, r: 2.2 }, { bone: 'paw', at: [0.8, 0, 0], m: 2.3, r: 2.4 }, ...Q.spots || []],
    coat: `#define BREED ${params.breed === 'beagle' ? 1 : 0}\n#define PANT ${open}.0\n#define JAW ${s(j1 + 0.2)}\n#define NOSE vec2(${Q.nose.map(s)})\n` + COAT,
  }, ctx, keep);
  const lid = eyes(dog, eye, ctx, keep);

  // The tongue lies on the lower jaw and hangs over its tip; it bobs with each breath.
  const tongue = open && strap(THREE, 16, 12), lick = t => {
    const b = 0.5 + 0.5 * wave(t, 30), c = new THREE.CatmullRomCurve3([[2.6, -2.2, 0], [4.8, -2.45, 0], [jx, -2.4, 0], [jx + 1.25 + 0.2 * b, -3.3 - 0.1 * b, 0], [jx + 1.45 + 0.3 * b, -4.9 - 0.5 * b, 0]].map(p => new THREE.Vector3(...p)));
    tongue.set(u => c.getPoint(u).toArray(), u => { const e = Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.78) / 0.22) ** 2)); return [(0.62 + 0.3 * u) * e, 0.2 * Math.sqrt(e)]; }, [0, 0, 1]);
  };
  if (open) { keep(tongue.geo); dog.head.add(new THREE.Mesh(tongue.geo, keep(ctx.mat.solid(0xe0687a, { rough: 0.35 })))); }

  const group = new THREE.Group(); group.add(dog.group); group.rotation.y = -0.6;         // turned a little, so face and side both show
  const update = t => { dog.update(t); lid.value = Math.max(0, wave(t, 3, 1.2)) ** 60; if (open) lick(t); };
  const bounds = sampledBounds(THREE, group, update, Array.from({ length: 96 }, (_, i) => i / 8 + (i % 8) / 64), 0.25); bounds.min.y += 0.25;         // no gap under the feet
  return {
    object: group, bounds, update,
    setColor(hex) { ctx.mat.setColor(dog.skin, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
