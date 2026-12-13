// A frog: green frog, red-eyed tree frog or strawberry poison dart frog; sitting, leaping or calling.
// Sources: Wikipedia "Frog" (four fingers, five toes, eardrum behind the eye, moist skin, toe pads of climbing frogs, throat pumps air into the
// lungs, vocal sac = skin under the throat), "Lithobates clamitans" (green head, brown or green body, skin folds down the back, white belly
// with black mottling, yellow throat and large eardrum of the male), "Agalychnis callidryas" (bright green, red slitted eyes, blue and yellow
// sides, orange webbed feet), "Vocal sac"; Animal Diversity Web "Lithobates clamitans" (dark stripes on the legs), "Oophaga pumilio" (bright red
// with blue legs, dark eyes, toes not webbed, chirps); Illinois Natural History Survey "Green Frog" (no outer pouches: only the throat swells);
// PMC8216972 and other jump studies (crouch, take-off with the hind legs, flight, landing on the forelegs, hind legs folded under again).
// By eye, not measured: proportions, joint angles, timing (the leap is slowed down). Upright or level pupil of each kind: level is the commonest
// shape in frogs (Science News 2021, 78 % of species); the tree frog's slit is drawn upright, its direction had no good source.
//
// Lengths: the body is about 10 long, x = forward, y = up, z = the frog's left (+) and right (-). The body is one solid shape; each leg is a
// tube laid through its joints every frame, so a folded leg can touch the body and itself without tearing. Where a leg meets the body, the
// points of both are moved onto the same blended surface, so there is no seam.

import * as THREE from 'three';
import { smin, slope, segment, solidMesh } from './lib/solidMesh.js';
import { blob, focus, painted, wave } from './lib/quadruped.js';
import { bumpy } from './lib/bumpy.js';

export const meta = {
  name: 'frog',
  summary: 'A realistic frog (green, red-eyed tree or poison dart frog): sitting with a breathing throat, leaping, or calling.',
  tags: ['animal', 'nature'],
  floats: false,
  notes: 'leaping: one leap on the spot every 3 s (in the air from 1.85 to 2.45 s).',
  params: {
    color: { type: 'color', default: null, doc: 'main skin colour (default: natural); markings and belly stay' },
    kind: { type: 'enum', values: ['green', 'red_eyed', 'poison_dart'], default: 'green', doc: 'which frog' },
    pose: { type: 'enum', values: ['sitting', 'leaping', 'calling'], default: 'sitting', doc: 'calling = throat blown up' },
  },
  ownColor: p => KINDS[p.kind].color,
  animatable: {},
};

// slim = thickness of the body, limb = of the legs; eye [place, ball, hump]; pad = size of the toe pads; web = how far the webs reach; sac = how far the throat swells.
const KINDS = {
  green: { color: '#5c8a2e', slim: 1, limb: 1, eye: [[3.15, 1.2, 1.42], 0.74, 0.86], pad: 0, web: 0.62, sac: 0.42, rough: 0.34 },
  red_eyed: { color: '#4caf1c', slim: 0.86, limb: 0.66, eye: [[3.25, 1.2, 1.42], 0.9, 0.95], pad: 1, web: 0.6, sac: 1, rough: 0.3 },
  poison_dart: { color: '#cf2410', slim: 0.92, limb: 0.74, eye: [[3.2, 1.05, 1.36], 0.7, 0.78], pad: 0.6, web: 0, sac: 1, rough: 0.28 },
};
const mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The body and head, in their own axes.
function bodyOf(K, kind) {
  const m = K.slim, [E, ball, hump] = K.eye;
  return (x, y, zz) => {
    const z = Math.abs(zz);
    let d = blob(x, y, z, [-1, 0, 0], [3.9, 1.75 * m, 2.45 * m]);
    d = smin(d, blob(x, y, z, [1.3, -0.1, 0], [2.4, 1.55 * m, 2.2 * m]), 1);
    d = smin(d, blob(x, y, z, [-1.5, 0.75 * m, 0], [1.7, 1.15, 1.2]), 0.9);                            // the hump of the back
    d = smin(d, blob(x, y, z, [2.95, 0.12, 0], [2.55, 1.18, 2.12]), 0.9);                             // the wide flat head
    d = smin(d, blob(x, y, z, [4.35, 0.1, 0], [1.45, 0.82, 1.3]), 0.9);
    d = smin(d, Math.hypot(x - E[0] + 0.12, y - E[1] + 0.1, z - E[2] + 0.22) - hump, 0.5);
    if (kind === 'green') d = smin(d, Math.min(segment(x, y, z, [2.3, 1.25, 1.75], [-0.8, 1.42, 1.5], 0.1, 0.14), segment(x, y, z, [-0.8, 1.42, 1.5], [-3.5, 1.02, 1.15], 0.14, 0.08)), 0.3);
    return d;
  };
}

// The paint. p = the place on the sitting frog in the body's axes. flag.x: 0 body, 1 hind leg, 2 foreleg, 3 toes and webs, 4 fingers; flag.y = how far down the leg or toe; on the body: how near the root of a leg.
const COAT = `
void coat(vec3 p, vec2 flag) {
  float az = abs(p.z), body = 1.0 - step(0.5, flag.x), hind = step(0.5, flag.x) * step(flag.x, 1.5), fore = step(1.5, flag.x) * step(flag.x, 2.5), digit = step(2.5, flag.x);
  float big = n3(p * 0.9), mid = n3(p * 2.4 + 5.0), fine = n3(p * 9.0);
  gT = vec3(0.84 + 0.2 * big + 0.14 * mid); gWet = 0.35 + 0.4 * mid;
  float root = body * flag.y, low = body * (1.0 - root) * smoothstep(0.1, -0.75, p.y + 0.25 * (mid - 0.5) + 0.1 * smoothstep(2.0, 4.0, p.x)), top = body * smoothstep(0.2, 1.1, p.y);
  float throat = smoothstep(1.2, 2.2, p.x) * low;
  // The wide mouth, the nostrils and the eardrum.
  float my = -0.2 - 0.02 * (5.5 - p.x) + 0.2 * smoothstep(2.4, 1.4, p.x) * -1.0, md = p.y - my, jaw = body * smoothstep(1.45, 1.75, p.x);
  float mouth = jaw * (1.0 - smoothstep(0.02, 0.075, abs(md)));
  float hole = body * (1.0 - smoothstep(0.07, 0.12, length(vec2(p.x - 5.1, 1.25 * (az - 0.55))))) * step(0.25, p.y);
  vec2 ear = vec2(p.x - EARX, p.y - EARY); float er = length(ear) / EARR, side = body * step(1.2, az);
#if KIND == 0
  float green = smoothstep(0.8, 2.6, p.x + 0.8 * (big - 0.5));
  gT *= mix(vec3(0.92, 0.62, 0.48), vec3(1.08, 1.08, 0.9), green * body);
  float blot = smoothstep(0.62, 0.7, n3(p * vec3(0.85, 0.85, 0.95) + 20.0)) * (1.0 - low) * body * smoothstep(2.4, 1.0, p.x);
  float bars = (hind + fore) * smoothstep(0.35, 0.55, sin(flag.y * 34.0 + 1.4 * mid)) * (0.55 + 0.45 * mid);
  gT *= 1.0 - 0.62 * max(blot, bars);
  vec3 pale = vec3(0.8, 0.79, 0.66) * (1.0 - 0.75 * smoothstep(0.6, 0.68, n3(p * 1.7 + 3.0)) * (1.0 - throat));
  lay(mix(pale, vec3(0.82, 0.68, 0.16), throat * 0.85), low);
  lay(vec3(0.62, 0.6, 0.3), jaw * 0.45 * smoothstep(0.0, 0.1, md) * (1.0 - smoothstep(0.22, 0.34, md)));
  gT *= 1.0 + 0.35 * body * (1.0 - smoothstep(0.08, 0.2, abs(az - (p.x > -0.8 ? mix(1.5, 1.75, (p.x + 0.8) / 3.1) : mix(1.5, 1.15, (-0.8 - p.x) / 2.7))))) * step(0.8, p.y) * step(p.x, 2.3);
  lay(vec3(0.3, 0.2, 0.08) * (0.8 + 0.4 * fine), side * (1.0 - smoothstep(0.9, 0.98, er))); lay(vec3(0.5, 0.42, 0.18), side * (1.0 - smoothstep(0.2, 0.34, er)) * 0.6);
  lay(vec3(0.05, 0.035, 0.02), side * 0.75 * (1.0 - smoothstep(0.05, 0.12, abs(er - 0.97))));
  lay(vec3(0.3, 0.27, 0.1) * (0.7 + 0.5 * mid), digit * 0.45);
#elif KIND == 1
  float flank = body * (1.0 - root) * smoothstep(1.2, 0.4, p.x) * smoothstep(-4.3, -3.6, p.x) * smoothstep(0.5, 0.36, p.y) * smoothstep(-0.95, -0.8, p.y);
  lay(vec3(0.86, 0.8, 0.62), low);
  float bar = smoothstep(0.62, 0.8, abs(fract(p.x * 1.15 + 0.12 * p.y + 0.1 * big) - 0.5) * 2.0);
  lay(mix(vec3(0.045, 0.1, 0.42), vec3(0.85, 0.7, 0.16), max(bar, smoothstep(0.26, 0.34, p.y))), flank);
  lay(vec3(0.8, 0.24, 0.02) * (0.9 + 0.2 * mid), max(digit, max(hind, fore) * smoothstep(0.84, 0.93, flag.y)));
  gT *= 1.0 - 0.14 * side * (1.0 - smoothstep(0.05, 0.16, abs(er - 0.95)));
#else
  float spot = smoothstep(0.74, 0.79, n3(p * 2.1 + 11.0)) * body * top; lay(vec3(0.015, 0.01, 0.012), spot);
  vec3 blue = vec3(0.035, 0.085, 0.34) * (0.75 + 0.5 * big); blue = mix(blue, vec3(0.008, 0.01, 0.025), smoothstep(0.55, 0.66, n3(p * 3.0 + 4.0)) * 0.85);
  lay(blue, max(digit, max(hind * smoothstep(0.17, 0.25, flag.y + 0.06 * (mid - 0.5)), fore * smoothstep(0.34, 0.46, flag.y + 0.1 * (mid - 0.5)))));
  gT *= 1.0 - 0.2 * low; gT *= 1.0 - 0.16 * side * (1.0 - smoothstep(0.05, 0.18, abs(er - 0.95)));
#endif
  float blown = body * uSac * (1.0 - smoothstep(1.0, 1.9, length(vec3(p.x - 3.0, p.y + 1.1, p.z))));
  gT *= 1.0 + 0.35 * blown; gF *= 1.0 + 0.2 * blown;                                                     // stretched skin is paler
  mouth *= smoothstep(1.0, 1.1, er); lay(vec3(0.03, 0.02, 0.012), max(mouth * 0.85, hole)); gWet = max(gWet, 0.75 * low);
  gBump = GRAIN * (n3(p * 5.5) + 0.5 * n3(p * 12.0 + 3.0)) * (1.0 - 0.7 * digit) * (1.0 - blown) - 0.03 * mouth + 0.03 * smoothstep(1.05, 0.9, er) * side * EARUP;
}`;
const DEFS = {
  green: { KIND: 0, EARX: '1.5', EARY: '0.32', EARR: '0.82', GRAIN: '0.03', EARUP: '1.0' },
  red_eyed: { KIND: 1, EARX: '1.85', EARY: '0.35', EARR: '0.42', GRAIN: '0.012', EARUP: '0.6' },
  poison_dart: { KIND: 2, EARX: '1.8', EARY: '0.3', EARR: '0.36', GRAIN: '0.022', EARUP: '0.6' },
};
const IRIS = {      // q: x = forward, y = up, 1 = edge of what shows
  green: 'vec3 iris(vec2 q) { float r = length(q); vec3 c = mix(vec3(0.62, 0.44, 0.12), vec3(0.16, 0.09, 0.03), smoothstep(0.35, 0.9, r)) * (0.6 + 0.8 * n3(vec3(q * 9.0, 1.0))); return mix(c, vec3(0.004), 1.0 - smoothstep(-0.04, 0.04, length(q * vec2(1.65, 2.7)) - 0.9)); }',
  red_eyed: 'vec3 iris(vec2 q) { float r = length(q); vec3 c = mix(vec3(0.78, 0.025, 0.008), vec3(0.3, 0.004, 0.003), smoothstep(0.4, 1.0, r)) * (0.8 + 0.4 * n3(vec3(q * 8.0, 1.0))); return mix(c, vec3(0.004), 1.0 - smoothstep(-0.04, 0.04, length(q * vec2(5.0, 1.45)) - 0.85)); }',
  poison_dart: 'vec3 iris(vec2 q) { return mix(vec3(0.035, 0.02, 0.014), vec3(0.003), 1.0 - smoothstep(-0.05, 0.05, length(q * vec2(1.3, 1.8)) - 0.9)); }',
};

// One leap: at each moment the height and tilt of the body, where the toes' root and the heel are, how far the foot is tipped, and the same for the hand.
// The ground runs back under the frog while it pushes off and while it lands; feet that touch it go with it.
const SIT = { y: 0, tilt: 0.46, P: [-1.2, 0.3, 4.75], heel: [-0.95, 0.2, -0.26], foot: 0, W: [2.95, 0.27, 2.35], hand: 0 };
const LEAP = [
  [0, SIT], [1.25, SIT], [1.5, { ...SIT, tilt: 0.36 }],
  [1.62, { y: 1.2, tilt: 0.62, P: [-4, 0.3, 4.6], heel: [-0.45, 0.85, -0.26], foot: 0, W: [2.3, 1.7, 2.4], hand: -0.8 }],
  [1.74, { y: 3.2, tilt: 0.72, P: [-7.4, 1.35, 4.2], heel: [0.35, 0.9, -0.2], foot: -0.36, W: [1.3, 3.5, 2.6], hand: -1.8 }],
  [1.81, { y: 4.3, tilt: 0.62, P: [-9.6, 3.5, 3.6], heel: [0.6, 0.78, -0.18], foot: -1.2, W: [0.95, 4.6, 2.7], hand: -2.2 }],
  [1.89, { y: 5.2, tilt: 0.47, P: [-10.9, 4.7, 3], heel: [0.78, 0.6, -0.15], foot: -2.4, W: [0.7, 5.5, 2.7], hand: -2.4 }],
  [2.08, { y: 6, tilt: 0.1, P: [-10.6, 6.4, 2.9], heel: [0.92, 0.35, -0.1], foot: -2.9, W: [1.9, 6.4, 2.9], hand: -1.6 }],
  [2.3, { y: 4.6, tilt: -0.28, P: [-7, 6, 4.2], heel: [0.5, 0.85, 0], foot: -2, W: [4.4, 4, 2.6], hand: -0.7 }],
  [2.46, { y: 2.2, tilt: -0.24, P: [-3.6, 4.2, 4.9], heel: [-0.5, 0.8, -0.2], foot: -0.9, W: [5, 0.27, 2.45], hand: 0 }],
  [2.6, { y: 0.75, tilt: 0.12, P: [-1.7, 1.5, 4.9], heel: [-0.9, 0.42, -0.26], foot: -0.25, W: [3.6, 0.27, 2.4], hand: 0 }],
  [2.74, { ...SIT, y: 0.05, tilt: 0.4 }], [2.9, SIT], [3, SIT],
];
// A smooth curve through keys that never overshoots, so what stands still on the floor stays there.
function keyed(keys, t) {
  let i = 1; while (i < keys.length - 1 && t > keys[i][0]) i++;
  const at = j => keys[Math.min(keys.length - 1, Math.max(0, j))], [t0, a] = at(i - 1), [t1, b] = at(i), d = t1 - t0, k = Math.min(1, Math.max(0, (t - t0) / d)), k2 = k * k, k3 = k2 * k;
  const one = get => {
    const v = [-2, -1, 0, 1].map(o => get(at(i + o)[1])), ts = [-2, -1, 0, 1].map(o => at(i + o)[0]), s = [0, 1, 2].map(j => (v[j + 1] - v[j]) / Math.max(1e-6, ts[j + 1] - ts[j])), m = (p, q) => (p * q <= 0 ? 0 : 2 * p * q / (p + q));
    return (2 * k3 - 3 * k2 + 1) * v[1] + (k3 - 2 * k2 + k) * d * m(s[0], s[1]) + (3 * k2 - 2 * k3) * v[2] + (k3 - k2) * d * m(s[1], s[2]);
  };
  return Object.fromEntries(Object.keys(a).map(q => [q, Array.isArray(b[q]) ? b[q].map((_, c) => one(o => o[q][c])) : one(o => o[q])]));
}

// The middle joint between a and b with bone lengths m and n, bent toward pole. Too far apart: the leg is straight.
function bend(a, b, m, n, pole) {
  const v = sub(b, a), d = Math.hypot(...v), u = unit(v), D = Math.min(d, (m + n) * 0.995), x = (D * D + m * m - n * n) / (2 * D), h = Math.sqrt(Math.max(0, m * m - x * x)), w = unit(add(pole, u, -dot(pole, u)));
  return add(add(a, u, x * d / D), w, h);
}

// A tube's rings along the joints J, each inner corner rounded over c. The plan [bone, share] of each ring never changes, only the place.
const plan = bones => bones.flatMap((n, b) => Array.from({ length: n }, (_, i) => b + i / n));
function along(J, c, q) {                                                                      // q: whole numbers are joints
  const n = J.length - 1, b = Math.min(n - 1, Math.floor(q)), k = q - b, near = k > 0.5 ? b + 1 : b, w = 0.2;
  const line = (i, x) => add(J[i], sub(J[i + 1], J[i]), x), cut = (i, o) => Math.min(0.45, c / Math.max(0.1, Math.hypot(...sub(J[o], J[i]))));
  if (near > 0 && near < n && Math.abs(q - near) < w) {
    const x = (q - near + w) / (2 * w), p = add(J[near], sub(J[near - 1], J[near]), cut(near, near - 1)), r = add(J[near], sub(J[near + 1], J[near]), cut(near, near + 1));
    return [0, 1, 2].map(e => (1 - x) ** 2 * p[e] + 2 * x * (1 - x) * J[near][e] + x * x * r[e]);
  }
  const s = b > 0 ? cut(b, b + 1) : 0, e = b < n - 1 ? 1 - cut(b + 1, b) : 1, s0 = b > 0 ? w : 0, e0 = b < n - 1 ? 1 - w : 1;
  return line(b, mix(s, e, (k - s0) / (e0 - s0)));
}

const HIP = [-3.15, 0.3, 1.05], ARM = [1.55, -0.6, 1.45], BONES = { thigh: 4.35, shin: 4.4, heel: 2.3, upper: 1.9, fore: 1.95 };
// Half thickness of the legs at [joint number, r].
const HIND = [[0, 1.0], [0.25, 1.12], [0.55, 0.98], [0.85, 0.66], [1, 0.58], [1.2, 0.62], [1.45, 0.76], [1.75, 0.5], [2, 0.38], [2.5, 0.31], [2.9, 0.36], [3, 0.34]];
const FORE = [[0, 0.72], [0.35, 0.62], [0.8, 0.46], [1, 0.45], [1.35, 0.55], [1.7, 0.4], [1.92, 0.31], [2, 0.32]];
const table = (T, q) => { for (let i = 1; i < T.length; i++) if (q <= T[i][0]) return mix(T[i - 1][1], T[i][1], ss(T[i - 1][0], T[i][0], q)); return T[T.length - 1][1]; };
// Toes and fingers: [turned outward, length], the inner one first. The fourth toe is the longest.
const TOES = [[-0.82, 1.5], [-0.48, 2.2], [-0.14, 3.1], [0.2, 4], [0.58, 2.9]], FINGERS = [[-0.75, 1.15], [-0.25, 1.2], [0.25, 1.65], [0.75, 1.25]];

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind, pose } = params, K = KINDS[kind], f = bodyOf(K, kind), leaping = pose === 'leaping', calling = pose === 'calling';
  const { g, back } = focus(f, [{ c: [3.4, 0.3, 0], m: 1.35, r: 2.6 }]), room = [[-6.3, -3.2, -4], [8.2, 4.2, 4]];
  const ids = new Map(), rest = [], idx = [], aC = [], aS = [];
  for (const p of solidMesh(g, room[0], room[1], 0.31).skin) { if (!ids.has(p)) { ids.set(p, rest.length); rest.push(back(p)); } idx.push(ids.get(p)); }
  const nB = rest.length, nrm = rest.map(p => unit(slope(f, p, 0.02)));
  for (const p of rest) { aC.push(...p); aS.push(1 - 0.16 * ss(0, 1.6, -p[1]), 0, 0); }

  // Tubes: each is { at(point index ring) } with NR points round every ring. They are filled in below, every frame.
  const tubes = [], addTube = (rings, NR, part, down) => {
    const first = aS.length / 3;
    for (let i = 0; i < rings; i++) for (let j = 0; j < NR; j++) { aS.push(1, part, down(i)); aC.push(0, 0, 0); if (i < rings - 1) { const a = first + i * NR + j, b = first + i * NR + (j + 1) % NR; idx.push(a, b, a + NR, b, b + NR, a + NR); } }
    const T = { first, rings, NR }; tubes.push(T); return T;
  };
  const hindPlan = [...plan([10, 9, 6]), 3, 3.06, 3.1, 3.12], forePlan = [...plan([9, 8]), 2, 2.08, 2.13, 2.15], SEG = 8, DN = 7, legs = [];
  for (const s of [1, -1]) {
    legs.push({ s, tube: addTube(hindPlan.length, 12, 1, i => Math.min(1, hindPlan[i] / 3)), toes: TOES.map(() => addTube(SEG + 3, DN, 3, i => i / SEG)), webs: [] });
    legs.push({ s, front: true, tube: addTube(forePlan.length, 11, 2, i => Math.min(1, forePlan[i] / 2)), toes: FINGERS.map(() => addTube(SEG + 3, DN, 4, i => i / SEG)), webs: [] });
  }
  const U = 5, V = 4;
  if (K.web) for (const L of legs) if (!L.front) for (let i = 0; i < 4; i++) for (const up of [1, -1]) {
    const first = aS.length / 3; L.webs.push({ i, up, first });
    for (let u = 0; u <= U; u++) for (let v = 0; v <= V; v++) { aS.push(0.92, 3, 0.5 * u / U); aC.push(0, 0, 0); if (u < U && v < V) { const a = first + u * (V + 1) + v, b = a + V + 1; if (up * L.s > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  }
  const n = aS.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), geo = keep(new THREE.BufferGeometry()); geo.setIndex(idx);
  const uSac = { value: 0 }, skin = keep(bumpy(ctx.mat.solid(ctx.color(params.color ?? K.color), { rough: K.rough, rim: 0.18 }), 'frog-' + kind, Object.entries(DEFS[kind]).map(([k, v]) => `#define ${k} ${v}\n`).join('') + COAT, { uSac }));
  for (const [name, a] of [['position', pos], ['normal', nor], ['aC', new Float32Array(aC)], ['aS', new Float32Array(aS)]]) geo.setAttribute(name, new THREE.BufferAttribute(a, 3));
  const group = new THREE.Group(), body = new THREE.Mesh(geo, skin); group.add(body);

  // The eyes: balls in the humps of the head; lid 1 = shut.
  const [E, er] = K.eye, lid = { value: 0 }, ball = keep(new THREE.SphereGeometry(er, 22, 14)), eyes = []; ball.rotateX(Math.PI / 2);
  ball.setAttribute('aC', ball.attributes.position.clone()); ball.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3));
  for (const s of [1, -1]) {
    const m = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.4, rim: 0.04, main: false }), 'frog-eye-' + kind, IRIS[kind] + `
void coat(vec3 p, vec2 flag) {
  vec2 q = vec2(p.x * uSide, p.y) / uSize; float r = length(q) / 0.8, h = q.y; lay(iris(q / 0.86) * (1.0 - smoothstep(1.02, 1.14, r)), 1.0);
  lay(vec3(1.0), 0.95 * (1.0 - smoothstep(0.06, 0.11, length(q - vec2(0.2, 0.36)))));
  float shut = max(step(mix(0.8, -0.1, uLid), h), step(h, mix(-0.86, -0.1, uLid))); lay(uFur * 0.8, shut); gWet = 1.0 - 0.6 * shut;
}`, { uLid: lid, uSide: { value: s }, uSize: { value: er }, uFur: { value: skin.color } })), e = new THREE.Mesh(ball, m);
    e.name = 'eye'; e.matrixAutoUpdate = false; eyes.push({ e, s, turn: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.3, s > 0 ? 0.45 : Math.PI - 0.45, -0.38 * s, 'YXZ')).setPosition(E[0], E[1], E[2] * s) }); group.add(e);
  }

  let base = 0;                                                                                 // height of the body's middle when it sits with its rump on the floor
  { const c = Math.cos(SIT.tilt), s = Math.sin(SIT.tilt); for (const p of rest) base = Math.max(base, -(p[0] * s + p[1] * c)); base += 0.02; }
  const M = new THREE.Matrix4(), put = (i, p) => { pos[3 * i] = p[0]; pos[3 * i + 1] = Math.max(0, p[1]); pos[3 * i + 2] = p[2]; };
  const own = new Float32Array(n * 3), fixed = new Uint8Array(n);                                // normals of the blended places, worked out from the shapes
  function tubeAt(T, pts, radius, flat = null) {                                                 // flat = [direction, how much of the thickness stays along it]
    let N = null;
    for (let i = 0; i < T.rings; i++) {
      const t = unit(sub(pts[Math.min(T.rings - 1, i + 1)], pts[Math.max(0, i - 1)]));
      N = N ? unit(add(N, t, -dot(N, t))) : unit(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); const B = cross(t, N), r = radius(i);
      for (let j = 0; j < T.NR; j++) { const a = j / T.NR * 2 * Math.PI; let o = add([N[0] * Math.cos(a), N[1] * Math.cos(a), N[2] * Math.cos(a)], B, Math.sin(a)); if (flat) o = add(o, flat[0], dot(o, flat[0]) * (flat[1](i) - 1)); put(T.first + i * T.NR + j, add(pts[i], o, r)); }
    }
  }

  function poseAt(t) {
    const c = ((t % 3) + 3) % 3, Q = leaping ? keyed(LEAP, c) : { ...SIT, y: 0.02 + 0.02 * wave(t, 4), tilt: SIT.tilt + 0.012 * wave(t, 2) }, cs = Math.cos(Q.tilt), sn = Math.sin(Q.tilt), Y = base + Q.y;
    const out = p => [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs + Y, p[2]], into = p => [p[0] * cs + (p[1] - Y) * sn, -p[0] * sn + (p[1] - Y) * cs, p[2]], turned = v => [v[0] * cs - v[1] * sn, v[0] * sn + v[1] * cs, v[2]];
    // The throat: small quick breaths, or blown up for the call.
    const blow = calling ? ss(0.3, 0.95, c) * (1 - ss(2.1, 2.65, c)) * (1 - 0.06 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 6 * c))) * K.sac : 0, pump = (leaping ? 1 - ss(1.2, 1.4, c) + ss(2.85, 3, c) : 1 - blow) * (0.5 + 0.5 * wave(t, 20)) * 0.15;
    const C0 = [3, -0.35, 0], R = mix(0.75, 1.95, blow) + pump, drop = mix(0.05, 0.95, blow);
    fixed.fill(0); uSac.value = blow;
    const roots = legs.map(L => { const { s, front } = L, z = v => [v[0], v[1], v[2] * s], A = front ? ARM : HIP, H = out(z([A[0], A[1] * K.slim, A[2] * K.slim])); let J;
      if (front) { const W = z(Q.W); J = [H, bend(H, W, BONES.upper, BONES.fore, [-0.75, -0.1, 0.75 * s]), W]; }
      else { const P = z(Q.P), heel = add(P, unit(z(Q.heel)), BONES.heel); J = [H, bend(H, heel, BONES.thigh, BONES.shin, [0.6, 0.45, 0.75 * s]), heel, P]; }
      return Object.assign(L, { J, blendR: q => table(front ? FORE : HIND, q) * K.limb }); });
    const rootDist = (L, p) => { const a = L.J[0], v = sub(L.J[1], a), l2 = dot(v, v), k = Math.min(0.8, Math.max(0, dot(sub(p, a), v) / l2)); return Math.hypot(...sub(p, add(a, v, k))) - L.blendR(k); };
    // The blend is widest at the root and ends before the knee or elbow, so a folded leg lies against the flank without growing into it.
    const width = L => (L.front ? 0.9 : 1.1) * Math.sqrt(K.limb), fadeAt = (L, q) => { const reach = L.front ? 1 : 0.8; return 1 - ss(0.45 * reach, reach, q); };
    const share = (L, p) => { const a = L.J[0], v = sub(L.J[1], a); return Math.max(0, dot(sub(p, a), v) / dot(v, v)); };
    // Body points: the throat, then the blend with the roots of the legs.
    for (let i = 0; i < nB; i++) {
      let p = rest[i];
      const v = sub(p, C0), l = Math.hypot(...v), u = [v[0] / l, v[1] / l, v[2] / l];
      if (u[1] < 0.1) { const b = u[1] * -drop, far = b + Math.sqrt(Math.max(0, b * b - drop * drop + R * R)), d = -smin(-l, -far * ss(0.1, -0.25, u[1]), 0.3); if (d > l) p = add(C0, u, d); }
      let w = out(p);
      for (const L of roots) {
        const k = width(L) * fadeAt(L, share(L, w)); if (k < 0.05) continue; let d = rootDist(L, w); if (d > k || d < -0.75 * k) continue;
        const nb = turned(nrm[i]), g0 = unit(slope((...q) => rootDist(L, q), w, 0.03)), amount = ss(-0.75 * k, -0.12 * k, d);
        let o = 0; for (let it = 0; it < 4; it++) { const q = add(w, nb, o), fl = rootDist(L, q), v2 = smin(o, fl, k); o -= v2 / Math.max(0.55, 0.5 * (1 + dot(nb, g0))); }
        o = Math.max(0, o) * amount * (1 - ss(0.45, 1, o)); w = add(w, nb, o); d = rootDist(L, w); const wb = Math.min(1, Math.max(0, 0.5 + (d - o) / (2 * k))), m = unit([0, 1, 2].map(q => nb[q] * wb + g0[q] * (1 - wb)));
        fixed[i] = 1; own.set(m, 3 * i);
      }
      put(i, w);
    }
    for (const L of roots) {
      const { tube: T, J, s, front } = L, pl = front ? forePlan : hindPlan, last = J.length - 1, tip = unit(sub(J[last], J[last - 1])), c0 = front ? 0.5 : 0.75;
      tubeAt(T, pl.map(q => (q <= last ? along(J, c0, q) : add(J[last], tip, (q - last) * 2.4))), i => (pl[i] <= last ? L.blendR(pl[i]) : L.blendR(last) * Math.sqrt(Math.max(0, 1 - ((pl[i] - last) * 2.4 / (front ? 0.36 : 0.288)) ** 2))));
      // The root of the leg runs into the body.
      const k = width(L), reach = front ? 1 : 0.8;
      for (let i = 0; i < T.rings && pl[i] < reach; i++) {
        const ax = along(J, c0, pl[i]), kk = k * fadeAt(L, pl[i]);
        for (let j = 0; j < T.NR; j++) {
          const id = T.first + i * T.NR + j, w = [pos[3 * id], pos[3 * id + 1], pos[3 * id + 2]], nl = unit(sub(w, ax)), fb = q => f(...into(q)), d = fb(w); if (kk < 0.05 || d > kk || d < -0.75 * kk) continue;
          const g0 = turned(unit(slope(f, into(w), 0.03))), amount = ss(-0.75 * kk, -0.12 * kk, d);
          let o = 0; for (let it = 0; it < 4; it++) o -= smin(o, fb(add(w, nl, o)), kk) / Math.max(0.55, 0.5 * (1 + dot(nl, g0)));
          o = Math.max(0, o) * amount * (1 - ss(0.45, 1, o)); const q = add(w, nl, o), wl = Math.min(1, Math.max(0, 0.5 + (fb(q) - o) / (2 * kk))); put(id, q); fixed[id] = 1; own.set(unit([0, 1, 2].map(e => nl[e] * wl + g0[e] * (1 - wl))), 3 * id);
        }
      }
      // Toes and fingers, spread on the floor, closer together and trailing in the air.
      const tipA = front ? Q.hand : Q.foot, yaw = (front ? -0.35 : 0.42) * s, D0 = [Math.cos(tipA) * Math.cos(yaw), Math.sin(tipA), Math.cos(tipA) * Math.sin(yaw)], S0 = [-Math.sin(yaw), 0, Math.cos(yaw)], Up = cross(S0, D0), spread = mix(1, 0.5, ss(0, 1.8, -tipA)), root = J[last], high = front ? 0.27 : 0.3;
      const toe = (i, u) => { const [a0, len] = (front ? FINGERS : TOES)[i], a = a0 * s * spread * (front ? 1 : 1.15), dir = add([D0[0] * Math.cos(a), D0[1] * Math.cos(a), D0[2] * Math.cos(a)], S0, Math.sin(a)), r = 0.17 * Math.sqrt(K.limb) * (1 - 0.35 * u);
        return add(add(root, dir, len * u), Up, (r * 0.95 - high) * ss(0, 0.4, u) + 0.12 * Math.sin(Math.PI * u) * ss(0.1, 0.5, u)); };
      L.toes.forEach((T2, i) => {
        const len = (front ? FINGERS : TOES)[i][1], us = Array.from({ length: SEG + 3 }, (_, j) => (j <= SEG ? j / SEG : 1 + [0, 0.05, 0.065][j - SEG] / len * 1.2)), rr = 0.17 * Math.sqrt(K.limb), pad = 0.24 * K.pad;
        const rad = j => { const u = us[j]; if (j > SEG) return (rr * 0.6 + pad) * [1, 0.72, 0.02][j - SEG]; return rr * (1 - 0.35 * u) * (1 + 0.16 * Math.exp(-(((u - 0.45) / 0.07) ** 2)) + 0.14 * Math.exp(-(((u - 0.72) / 0.06) ** 2))) + pad * ss(1 - 0.5 / len, 1 - 0.12 / len, u); };
        tubeAt(T2, us.map(u => toe(i, u)), rad, [Up, j => (pad ? mix(1, 0.5, ss(1 - 0.5 / len, 1 - 0.1 / len, us[j])) : 0.85)]);
      });
      for (const { i, up, first } of L.webs) for (let u = 0; u <= U; u++) for (let v = 0; v <= V; v++) {
        const b = v / V, len = mix(TOES[i][1], TOES[i + 1][1], b), e = K.web * (1 - 0.9 * b * (1 - b)) * u / U, a = toe(i, e * Math.min(1, TOES[i + 1][1] * 1.25 / TOES[i][1])), d = toe(i + 1, e * Math.min(1, TOES[i][1] * 1.25 / TOES[i + 1][1]));
        put(first + u * (V + 1) + v, add(add(a, sub(d, a), b), Up, 0.02 * up - 0.05 * Math.sin(Math.PI * b) * Math.min(1, len)));
      }
    }
    return { cs, sn, Y, near: p => Math.max(...roots.map(L => Math.max(1 - ss(-0.1, 0.75, rootDist(L, out(p))), 1 - ss(0.8, L.front ? 1.2 : 2.2, Math.hypot(...sub(out(p), L.J[0])))))) };
  }

  const A = new THREE.Vector3(), ix = geo.index.array;
  const update = t => {
    const { cs, sn, Y } = poseAt(t); nor.fill(0);
    for (let i = 0; i < ix.length; i += 3) {
      const a = 3 * ix[i], b = 3 * ix[i + 1], c = 3 * ix[i + 2], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { nor[q] += x; nor[q + 1] += y; nor[q + 2] += z; }
    }
    for (let i = 0; i < n; i++) if (fixed[i]) { nor[3 * i] = own[3 * i]; nor[3 * i + 1] = own[3 * i + 1]; nor[3 * i + 2] = own[3 * i + 2]; } else A.fromArray(nor, 3 * i).normalize().toArray(nor, 3 * i);
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
    M.set(cs, -sn, 0, 0, sn, cs, 0, Y, 0, 0, 1, 0, 0, 0, 0, 1); for (const { e, turn } of eyes) e.matrix.multiplyMatrices(M, turn);
    lid.value = Math.max(0, wave(t, 2, 1.9)) ** 60;
  };
  // Each point of the legs remembers where it is on the sitting frog, so the pattern goes with it.
  { const { cs, sn, Y, near } = poseAt(0), a = geo.attributes.aC, b = geo.attributes.aS; for (let i = 0; i < nB; i++) b.setZ(i, near(rest[i]));
    for (let i = nB; i < n; i++) a.setXYZ(i, pos[3 * i] * cs + (pos[3 * i + 1] - Y) * sn, -pos[3 * i] * sn + (pos[3 * i + 1] - Y) * cs, pos[3 * i + 2]); }

  group.rotation.y = -0.65;
  const all = new THREE.Group(); all.add(group);                                               // the box is measured round the turned frog
  const bounds = new THREE.Box3(); for (let i = 0; i < 60; i++) { update(leaping ? i / 20 : i / 5); bounds.expandByObject(all, true); }
  update(0); bounds.expandByScalar(0.12); bounds.min.y = 0;
  return {
    object: all, bounds, update,
    setColor(hex) { ctx.mat.setColor(body, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
