// elephant: an African or Asian elephant with a moving trunk and ears. One skin for body, legs, head and trunk; the ears and tail wear the same material.
// Units: 1 = about 5.3 cm, 60 at the shoulder; x = forward, y = up from the floor, z = the animal's left (+) and right (-).
// Sources: Wikipedia "Elephant" (belly sloping on the African, level or sagging on the Asian), "African bush elephant" (concave back, ears over the whole shoulder, up to 2 m x 1.5 m, two-fingered trunk,
// tusks curved out and forward) and "Asian elephant" (convex or level back, highest at the head, two bumps on the forehead, small ears with the top edge folded to the side, one finger, 5 nails on a forefoot
// and 4 on a hind foot, large tusks on bulls only); IFAW "African and Asian elephants" (4 and 3 nails on the African, ears like the map of Africa, smaller and straighter Asian tusks, smoother Asian skin);
// Schulz et al. 2024, Royal Society Open Science (trunk wrinkles run across, more of them on top, closer toward the tip); San Diego Zoo library (pink or white blotches on ears and trunk base of Asian elephants);
// Hutchinson et al. 2006, J. Exp. Biol. 209:3812 (a hind foot lands, then the forefoot of that side, then the other side; a forefoot is down longer than a hind foot); Elephant Aid International (tail hairs along its edges near the tip).
// scienceinsights.org "Do Elephants Have Toes?" (nails are flattened remnants of hooves).
// By eye, not sourced: nail outline, ear folds, water drops, joint angles, step length and timing, trunk and ear movements, the number of wrinkles drawn, exact proportions.

import * as THREE from 'three';
import { smin, smax, segment, openness } from './lib/solidMesh.js';
import { blob, painted, eyes, lids, wave, focus } from './lib/quadruped.js';
import { evenSkin, tightBounds, bumpy } from './lib/evenSkin.js';
import { sweep, merge } from './lib/sweep.js';

export const meta = {
  name: 'elephant',
  summary: 'A realistic elephant, African or Asian: standing, walking on the spot, or spraying water from its raised trunk.',
  tags: ['animal', 'nature'],
  floats: false,
  params: {
    color: { type: 'color', default: '#8f8780', doc: 'skin colour' },
    kind: { type: 'enum', values: ['african', 'asian'], default: 'african', doc: 'african: big ears, hollow back; asian: small ears, round back, two-domed head' },
    pose: { type: 'enum', values: ['standing', 'walking', 'spraying'], default: 'standing', doc: 'walking stays on the spot' },
  },
  animatable: {},
};

const lerp = (a, b, k) => a + (b - a) * k, ease = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const PIVOT = [22, 46, 0];                                            // the head turns round this point in the neck
// The trunk at rest is straight, ROOT + s * DIR, and is bent from there. UP = its upper side.
const ROOT = [38.5, 45.5, 0], SLANT = -0.6, DIR = [Math.cos(SLANT), Math.sin(SLANT)], UP = [-DIR[1], DIR[0]], LONG = 45;
const thick = s => { const u = Math.min(1, Math.max(0, s / LONG)); return 1.75 + 4.5 * (1 - u) ** 2.1; };
// Legs: [top, wrist or knee, ankle] on the left side and their thickness there and at the sole. duty = share of a step the foot is down.
const LEG = {
  F: { J: [[13, 39], [13.9, 17], [13, 5.2]], r: [7.4, 4.7, 4.3, 5.3], z: 7, duty: 0.72 },
  H: { J: [[-16, 38], [-14, 23.5], [-17, 5.2]], r: [8.4, 5.3, 3.9, 4.9], z: 6.8, duty: 0.66 },
};
const ORDER = { RH: 0, RF: 0.25, LH: 0.5, LF: 0.75 }, NAMES = Object.keys(ORDER);      // when each foot lands, in steps
export const TUSK = {
  african: [[37, 42, 4.7], [40.5, 35.5, 6.6], [45.5, 30, 8.2], [52, 28, 8.6], [57.5, 29.5, 7.6]],
  asian: [[37, 42, 4.7], [40, 36, 6.4], [43.5, 30.5, 7.6], [47.5, 26.8, 8.2], [51, 25.2, 8]],
};
const EYE = { at: [36.2 - PIVOT[0], 47.6 - PIVOT[1], 6.35], gaze: [0.42, -0.04, 0.9], r: 1.35, open: [0.72, 1], slant: 0.2 };

// The animal as distance functions, at rest. Every part keeps its own, so the skin knows what moves it.
function shapes(asian) {
  const body = asian
    ? (x, y, z) => smin(smin(blob(x, y, z, [11, 41, 0], [14, 15.5, 11.5]), blob(x, y, z, [-2, 42, 0], [16, 16.5, 13.2]), 7), blob(x, y, z, [-16, 40.5, 0], [12, 14, 11.3]), 7)
    : (x, y, z) => smin(smin(blob(x, y, z, [12, 43.5, 0], [12.5, 16.5, 11.3]), blob(x, y, z, [-3, 38.8, 0], [18, 16, 12.9]), 7), blob(x, y, z, [-15, 39.2, 0], [13.5, 14.9, 11.6]), 8);
  const head = (x, y, zz) => {
    const z = Math.abs(zz), [a, b] = TUSK.african;
    let d = segment(x, y, z, [16, asian ? 46 : 45.5, 0], [28, asian ? 48.5 : 47, 0], 11, 8.5);
    d = smin(d, blob(x, y, z, [31, asian ? 49 : 48, 0], [8.6, 10, 7.6]), 3);
    d = asian ? smin(d, blob(x, y, z, [30.5, 57.5, 3.5], [5.6, 6, 4]), 2.4) : smin(d, blob(x, y, z, [32, 52.5, 0], [6.8, 6.6, 6]), 3);       // forehead
    d = smin(d, blob(x, y, z, [34.5, 50, 5.4], [3.4, 1.5, 1.8]), 1.6);                                                                     // brow
    d = smin(d, segment(x, y, z, [a[0] - 1, a[1] + 1, a[2] - 0.6], [0, 1, 2].map(q => lerp(a[q], b[q], 0.85)), 3.3, 2.1), 1.8);            // the sheath of the tusk
    d = smin(d, segment(x, y, z, [27, 41, 0], [33.5, 34.5, 0], 5.6, 2.4), 2);                                                              // lower jaw and pointed lip
    return smin(d, segment(x, y, z, [30, 54, 6.4], [30, 41, 6.6], 1.5, 1.2), 1.5);                                                         // where the ear grows
  };
  const trunk = (x, y, z) => {
    const s = (x - ROOT[0]) * DIR[0] + (y - ROOT[1]) * DIR[1], n = (x - ROOT[0]) * UP[0] + (y - ROOT[1]) * UP[1];
    if (s < -5) return Math.hypot(Math.hypot(n, z), s + 5) - thick(0);
    let d = smax((Math.hypot(n, z * 0.94) - thick(s)) * 0.95, s - LONG, 0.5);
    if (s < LONG - 6) return d;
    d = smin(d, blob(s, n, z, [LONG + 0.2, 1.35, 0], asian ? [2.3, 0.6, 0.75] : [1.7, 0.6, 0.85]), 0.5);
    d = smin(d, asian ? blob(s, n, z, [LONG - 0.2, -1.2, 0], [0.9, 0.6, 1.3]) : blob(s, n, z, [LONG + 0.1, -1.35, 0], [1.5, 0.6, 0.85]), 0.5);
    return smax(d, -blob(s, n, Math.abs(z), [LONG + 0.2, 0, 0.62], [1.1, 0.66, 0.46]), 0.4);        // nostrils
  };
  const legs = Object.fromEntries(NAMES.map(name => {
    const { J: [a, b, c], r, z: w } = LEG[name[1]], zz = name[0] === 'L' ? w : -w, A = [...a, zz], B = [...b, zz], C = [...c, zz], S = [c[0] + 0.5, 1, zz];
    return [name, [(x, y, z) => segment(x, y, z, A, B, r[0], r[1]), (x, y, z) => segment(x, y, z, B, C, r[1], r[2]), (x, y, z) => smax(segment(x, y, z, C, S, r[2], r[3]), -y, 1.2)]];
  }));
  const skin = (x, y, z) => {
    let d = smin(body(x, y, z), head(x, y, z), 4); if (x > 24) d = smin(d, trunk(x, y, z), x < 46 ? 2.2 : 0.3);
    if (x < 26) for (const n of NAMES) if ((n[0] === 'L') === z > 0 || Math.abs(z) < 4) { const [u, l, f] = legs[n]; d = smin(d, smin(smin(u(x, y, z), l(x, y, z), 2.5), f(x, y, z), 1.2), 3.5); }
    return smax(x > 30 && y > 42 && y < 53 ? lids(d, [x - PIVOT[0], y - PIVOT[1], z], EYE) : d, -y, 1.2);
  };
  return { parts: [body, head, trunk, ...NAMES.flatMap(n => legs[n])], skin, body };
}

// More room for the head, and more and more along the trunk, whose end is thin: x is stretched and the rest grows round the trunk's axis.
const GROW = [[22, 1], [34, 1.5], [46, 1.6], [69, 2.4], [76, 5]];
const grow = x => { for (let i = 1; i < 5; i++) if (x < GROW[i][0]) return lerp(GROW[i - 1][1], GROW[i][1], Math.max(0, (x - GROW[i - 1][0]) / (GROW[i][0] - GROW[i - 1][0]))); return 5; };
const ROOM = (() => { const X = [0]; for (let i = 1; i <= 640; i++) X.push(X[i - 1] + 0.1 * grow(21.95 + i * 0.1)); return X; })();
const axis = x => ROOT[1] + Math.log(1 + Math.exp((x - ROOT[0]) / 2)) * 2 * DIR[1] / DIR[0];
const real = ([x, y, z]) => {
  let r = x; if (x > 22) { let a = 0, b = 640; while (b - a > 1) { const m = (a + b) >> 1; if (ROOM[m] < x - 22) a = m; else b = m; } r = 22 + 0.1 * (a + (x - 22 - ROOM[a]) / (ROOM[b] - ROOM[a])); }
  return [r, axis(r) + (y - ROOT[1]) / grow(r), z / grow(r)];
};
const wide = ([x, y, z]) => [x > 22 ? 22 + ROOM[Math.round((x - 22) * 10)] : x, ROOT[1] + (y - axis(x)) * grow(x), z * grow(x)];

// Where a foot is at time t: flat on the floor, moving back at one speed, it rolls up over its toes at the end, swings forward and lands.
export const STEP = { T: 2.4, reach: 9 };
export function footAt(name, t) {
  const { duty } = LEG[name[1]], ph = (((t / STEP.T - ORDER[name]) % 1) + 1) % 1, { reach } = STEP, speed = 2 * reach / duty;
  if (ph < duty) return { x: reach - speed * ph, y: 0, roll: 0.5 * ease((ph / duty - 0.8) / 0.2), down: true };
  const v = (ph - duty) / (1 - duty), s = -speed * (1 - duty);
  return { x: -reach * (2 * v ** 3 - 3 * v * v + 1) + s * (v ** 3 - 2 * v * v + v) + reach * (3 * v * v - 2 * v ** 3) + s * (v ** 3 - v * v), y: 3.4 * 16 * (v * (1 - v)) ** 2, roll: (0.5 + (name[1] === 'F' ? 0.5 : 0.2) * Math.sin(Math.PI * Math.min(1, v / 0.7))) * (1 - ease(v / 0.85)), down: false };
}

// Skin paint. Wrinkles are lines of noise: a net on the body, across the trunk (more on its upper side, closer toward the tip). gH = height.
const COAT = `
float crack(float v, float w) { return 1.0 - smoothstep(0.0, w, abs(2.0 * v - 1.0)); }
float seen(vec3 q) { return 1.0 - smoothstep(0.35, 1.1, max(length(dFdx(q)), length(dFdy(q)))); }
void coat(vec3 p, vec2 flag) {
  vec2 d = p.xy - vec2(${ROOT[0]}, ${ROOT[1]}); float s = dot(d, vec2(${DIR.map(v => v.toFixed(5))})), n = dot(d, vec2(${UP.map(v => v.toFixed(5))}));
  float tr = flag.x * smoothstep(-4.0, 5.0, s), ear = flag.y, body = 1.0 - max(tr, ear), rough = AFRICAN > 0.5 ? 1.0 : 0.55;
  float big = n3(p * 0.11), mid = n3(p * 0.45 + 7.0), fine = n3(p * 2.1);
  gT = vec3(0.80 + 0.20 * big + 0.16 * mid + 0.10 * fine); gT *= mix(vec3(1.0), vec3(1.05, 0.98, 0.90), smoothstep(0.45, 0.8, n3(p * 0.16 + 3.0)));
  vec3 warp = vec3(n3(p * 0.5), n3(p * 0.5 + 11.0), n3(p * 0.5 + 23.0)) * 2.2;
  vec3 q1 = p * vec3(0.30, 0.42, 0.34) + warp * 0.55, q2 = p * vec3(0.85, 1.15, 0.95) + warp, q3 = p * 2.3 + warp;
  float net = 0.75 * crack(n3(q1), 0.16) * seen(q1) + 0.7 * crack(n3(q2), 0.22) * seen(q2) * (0.4 + 0.9 * mid) + 0.4 * crack(n3(q3 + 5.0), 0.3) * seen(q3);
  float bend = (1.0 - smoothstep(0.0, 5.0, abs(p.y - 17.0 - 6.0 * step(p.x, 0.0)))) * step(p.y, 30.0);
  float knee = bend * crack(fract(p.y * 0.95 + 1.6 * n3(p * vec3(0.35, 0.2, 0.35))), 0.35) * smoothstep(0.3, 0.6, n3(p * 0.4 + 9.0));
  float row = s * (0.72 + 0.010 * s) + 1.7 * n3(vec3(p.z * 0.42, s * 0.14, n * 0.42)) + 0.5 * n3(p * 1.1), id = floor(row), on = h31(vec3(id, 3.0, 1.0));
  float part = smoothstep(0.18, 0.45, n3(vec3(p.z * 0.55 + id * 3.7, n * 0.55, id * 1.9))), top = smoothstep(-0.9, 0.1, n / max(1.0, 1.8 * (1.0 - s / 60.0)));
  float ring = crack(fract(row), 0.34 + 0.25 * on) * part * mix(0.35, 1.0, top) * (0.55 + 0.45 * on) * (1.0 - smoothstep(0.25, 0.7, fwidth(row)));
  float leg = body * (1.0 - smoothstep(14.0, 30.0, p.y)), soft = (0.22 * crack(n3(q1 * 1.7), 0.14) * seen(q1 * 1.7) + 0.5 * crack(n3(q2 * 1.5), 0.26) * seen(q2 * 1.5) + 0.45 * crack(n3(q3 * 1.4 + 5.0), 0.4) * seen(q3 * 1.4)) * (0.5 + 0.8 * mid) * (body + 0.75 * ear) * (0.35 + 0.65 * rough);      // fine creases of body and ears
  float lines = (0.28 * leg + 0.22 * tr) * net * rough + 0.55 * knee * body + tr * ring * (1.0 - 0.9 * smoothstep(${LONG - 1.2}, ${LONG - 0.3}, s));
  gH = -0.20 * lines - 0.06 * soft + (0.02 + 0.04 * tr) * fine * seen(p * 2.1); gT *= 1.0 - 0.36 * clamp(lines, 0.0, 1.0) - 0.15 * soft;
  gT *= mix(1.0, 0.72, (1.0 - smoothstep(0.0, 9.0, p.y)) * body * (0.5 + 0.5 * mid)); gTurn = 1.0 - smoothstep(0.6, 2.0, p.y);
  float tip = length(vec3(s - ${LONG}.2, n, abs(p.z) - 0.62) * vec3(0.6, 1.0, 1.3)); lay(vec3(0.05, 0.03, 0.03), flag.x * (1.0 - smoothstep(0.45, 0.75, tip)));
  if (AFRICAN < 0.5) {
    float where = max(ear * (1.0 - smoothstep(18.0, 34.0, p.x + 6.0 * mid)), tr * (1.0 - smoothstep(0.0, 24.0, s)) * 0.7);
    float spots = smoothstep(0.50, 0.72, 0.5 * n3(p * 0.3 + 31.0) + 0.3 * n3(p * 1.1 + 17.0) + 0.2 * n3(p * 3.1) + 0.16 * where - 0.04) * where;
    lay(vec3(0.62, 0.36, 0.30) * (0.85 + 0.3 * fine) * (1.0 - 0.3 * clamp(lines, 0.0, 1.0)), 0.75 * spots);
  }
}`;

// Ears: rim = the edge of the left ear in its own plane, from the top of its root round to the bottom (a = backward, b = up from the root's middle).
// lobe = how far the lower part bends outward, so it clears the shoulder and the foreleg at every step.
const EARS = {
  african: { root: [6.6, -5.4], at: [30.2, 47.6, 7.1], out: 0.42, flap: 0.36, fold: 1.2, lobe: 4.2, rim: [[0, 6.6], [3, 11.8], [8.6, 14.8], [15, 14.7], [20.6, 11.9], [24.2, 7], [25.4, 1], [24.2, -5.4], [21, -11.4], [16.6, -16.4], [12.2, -19.8], [8.4, -20.6], [5.6, -18.2], [3.6, -13.6], [1.6, -8.8], [0, -5.4]] },
  asian: { root: [5, -4.6], at: [30.2, 48, 7.1], out: 0.46, flap: 0.3, fold: 3.4, lobe: 2.8, rim: [[0, 5], [3, 8], [7.4, 8.8], [11.6, 7.4], [14.6, 4.2], [15.7, 0], [15, -4.6], [12.9, -9], [10.2, -12.6], [7.4, -14.8], [5, -14], [3, -10.8], [1.3, -7.2], [0, -4.6]] },
};
const NU = 8, NV = 34, crease = (u, v) => 1 - 2.6 * Math.sin(v * 19 + 0.9 * u) - 1.2 * Math.sin(v * 31 - 2 * u + 1);      // folds that run out from the root and grow toward the free edge; where the ear is nearest the shoulder they bend outward
function ear(kind, side) {
  const E = EARS[kind], rim = new THREE.SplineCurve(E.rim.map(p => new THREE.Vector2(...p))).getSpacedPoints(NV), W = NV + 1, sheet = (NU + 1) * W, pos = new Float32Array(sheet * 6), idx = [], edge = [];
  for (const back of [0, 1]) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = back * sheet + i * W + j, q = [a, a + W, a + 1, a + 1, a + W, a + W + 1]; if (back !== (side < 0 ? 1 : 0)) q.reverse(); idx.push(...q); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(sheet * 6), 3)); geo.setIndex(idx);
  for (let b = 0; b < 2; b++) for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) edge.push(i / NU);
  // open(u) = how far the ear stands out from the head at that share of its width.
  const set = open => {
    const lean = [0], far = [0];
    for (let i = 1; i <= NU; i++) { const w = open((i - 0.5) / NU); lean.push(lean[i - 1] + Math.sin(w) / NU); far.push(far[i - 1] + Math.cos(w) / NU); }
    for (let j = 0; j <= NV; j++) {
      const v = j / NV, r = lerp(E.root[0], E.root[1], v), { x: A, y: B } = rim[j], free = ease(v / 0.12) * ease((1 - v) / 0.12) * A / 25, top = Math.max(0, 1 - v / 0.45) * ease(v / 0.16), low = ease((v - 0.42) / 0.26) * ease((1 - v) / 0.16);
      for (let i = 0; i <= NU; i++) {
        const u = i / NU, over = top * ease((u - 0.62) / 0.38), th = 0.75 * (1 - u) ** 1.5 + 0.24 * (1 - u ** 4);
        const z = A * lean[i] + u * u * (crease(u, v) * free - 1.1 * Math.sin(Math.PI * v)) + E.lobe * u * low + E.fold * over + 0.5 * Math.sin(Math.PI * u) - 1.2 * (1 - u) ** 2;
        for (let s = 0; s < 2; s++) { const q = 3 * (i * W + j + s * sheet); pos[q] = E.at[0] - A * far[i] + 0.8 * (1 - u); pos[q + 1] = E.at[1] + lerp(r, B, u ** 0.9) - E.fold * 0.35 * over; pos[q + 2] = side * (E.at[2] + z + (s ? -th : th) * 0.5); }
      }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();      // the faces meet in a thin edge and keep their own normals: normals turned outward there catch the rim light as a pale hem
    geo.computeBoundingBox(); geo.computeBoundingSphere();
  };
  return { geo, set, edge };
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind, pose } = params, asian = kind === 'asian', walking = pose === 'walking', spraying = pose === 'spraying', group = new THREE.Group(), head = new THREE.Group();
  const { parts, skin: f, body } = shapes(asian), zoom = focus(() => 0, [1, -1].flatMap(s => [
    { c: wide([PIVOT[0] + EYE.at[0] + 0.6, PIVOT[1] + EYE.at[1], s * (EYE.at[2] + 0.8)]), m: 2.1, r: 4 },
    ...['F', 'H'].map(k => ({ c: [LEG[k].J[2][0] + 0.5, 1.5, s * LEG[k].z], m: 1.4, r: 5.5 }))]));
  const { P, N, idx, around } = evenSkin(f, { lo: [-33, -3, -27], hi: [150, 77, 27], step: 2.36, back: q => real(zoom.back(q)), pull: 0.6 }), n = P.length;
  P.forEach((p, i) => { if (p[1] < 0.5 && N[i][1] < -0.8) p[1] = 0; });        // flat soles

  // Which parts move each point: 0 body, 1 head, 2 trunk, then three for each leg. Only neighbours share a point; then smoothed over the skin.
  const near = (a, b) => { if (a > b) [a, b] = [b, a]; return a === b || (b < 3 ? b - a === 1 : a > 2 ? Math.floor(a / 3) === Math.floor(b / 3) && b - a === 1 : a === 0 && b % 3 === 0); };
  let W = P.map(p => { const d = parts.map(g => g(...p)), m = d.indexOf(Math.min(...d)); let sum = 0; const w = Float32Array.from(d, (v, j) => { const x = near(m, j) ? Math.exp(-(v - d[m]) / 1.4) : 0; sum += x; return x; }); return w.map(v => v / sum); });
  for (let r = 0; r < 7; r++) W = W.map((w, i) => { const s = w.map(v => v * 0.5), c = 0.5 / around[i].size; for (const o of around[i]) for (let j = 0; j < w.length; j++) s[j] += W[o][j] * c; return s; });
  P.forEach(([x, y, z], i) => { if (y > 6) return; const k = 1 - ease((y - 2.5) / 3.5), own = 5 + 3 * NAMES.indexOf((z > 0 ? 'L' : 'R') + (x > 0 ? 'F' : 'H')); W[i] = W[i].map((v, j) => lerp(v, j === own ? 1 : 0, k)); });      // a sole moves as one piece
  const list = W.map(w => { const l = []; let s = 0; w.forEach((v, j) => { if (v > 0.004) { l.push([j, v]); s += v; } }); for (const e of l) e[1] /= s; return l; });
  const along = P.map(p => (p[0] - ROOT[0]) * DIR[0] + (p[1] - ROOT[1]) * DIR[1]);

  const geo = keep(new THREE.BufferGeometry()), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), aC = new Float32Array(n * 3), aS = new Float32Array(n * 3);
  P.forEach((p, i) => { aC.set(p, 3 * i); aS[3 * i] = 0.45 + 0.55 * openness(f, p); aS[3 * i + 1] = Math.min(1, W[i][2] * 1.3); });
  const attr = (g, name, a) => g.setAttribute(name, new THREE.BufferAttribute(a, 3)); attr(geo, 'position', pos); attr(geo, 'normal', nor); attr(geo, 'aC', aC); attr(geo, 'aS', aS); geo.setIndex(idx);
  const key = 'elephant-' + kind, mat = keep(bumpy(painted(ctx.mat.solid(ctx.color(params.color), { rough: 0.86, rim: 0.2 }), key, `#define AFRICAN ${asian ? '0.0' : '1.0'}\n` + COAT), key)), mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'skin'; mesh.frustumCulled = false; head.name = 'head'; head.matrixAutoUpdate = false; group.add(mesh, head);

  // On the head: eyes, tusks, ears. Everything there is placed as on the resting animal, so the group only turns round PIVOT.
  const face = new THREE.Group(); face.position.set(...PIVOT); head.add(face);
  const iris = `vec3 iris(float y, float z, float r) { vec3 c = mix(vec3(0.15, 0.075, 0.03), vec3(0.07, 0.033, 0.014), smoothstep(0.25, 0.6, r)); c *= 0.8 + 0.4 * n3(vec3(atan(y, z) * 5.0, r * 3.0, 1.0)); c = mix(c, vec3(0.30, 0.22, 0.18), smoothstep(0.62, 0.72, r)); return mix(vec3(0.01), c, smoothstep(0.24, 0.3, r)); }`;
  const lid = eyes({ head: face, mat, stand: PIVOT }, { ...EYE, key: 'elephant', iris }, ctx, keep);
  // A tube round the line of each tusk, from u0 to u1 of its length.
  const round = (u0, u1, pieces, radius) => [1, -1].map(s => { const c = new THREE.CatmullRomCurve3(TUSK[kind].map(([x, y, z]) => new THREE.Vector3(x, y, z * s))), w = sweep(THREE, pieces, 10, k => radius(lerp(u0, u1, k)), true); w.set(k => c.getPoint(lerp(u0, u1, k)).toArray()); return w.geo; });
  const thickT = u => (asian ? 1.2 : 1.45) * Math.sqrt(Math.max(0, 1 - u ** 5)) * (1 - 0.5 * u), tusks = round(0.2, 1, 10, thickT);      // what lies before 0.2 is inside the head
  // The skin ends round the tusk in a soft even rim: the skin mesh alone is too coarse there and would end in a zigzag.
  const end = asian ? 0.315 : 0.28, rimGeo = keep(merge(THREE, round(end - 0.08, end, 3, u => { const k = (end - u) / 0.08; return k < 0.01 ? thickT(u) - 0.15 : thickT(u) + 0.3 + 0.3 * k; })));
  attr(rimGeo, 'aC', rimGeo.attributes.position.array.slice()); attr(rimGeo, 'aS', new Float32Array(rimGeo.attributes.position.count * 3).map((_, i) => i % 3 ? 0 : 0.9)); const tuskRim = new THREE.Mesh(rimGeo, mat); tuskRim.name = 'tuskRim'; head.add(tuskRim);
  const ivory = new THREE.Mesh(keep(merge(THREE, tusks)), keep(ctx.mat.solid(0xe9dfc6, { rough: 0.38, rim: 0.2 }))); ivory.name = 'tusks'; head.add(ivory);
  const E = EARS[kind], ears = [1, -1].map(s => {
    const e = ear(kind, s); keep(e.geo); e.set(() => E.out); const c = e.geo.attributes.position.array.slice(), a = new Float32Array(c.length); 
    e.edge.forEach((u, i) => { a[3 * i] = (0.72 + 0.28 * ease(u * 3)) * (1 - 0.3 * u * ease(0.5 + (i < e.edge.length / 2 ? -1 : 1) * crease(u, i % (NV + 1) / NV) / 5)); a[3 * i + 2] = ease(u * 3.5); });      // the hollows of the folds get less light
    attr(e.geo, 'aC', c); attr(e.geo, 'aS', a); const m = new THREE.Mesh(e.geo, mat); m.name = 'ear'; head.add(m); return e;
  });

  // Tail: a thin tube; its hairs sit along the front and back edge of the last part.
  const tail = sweep(THREE, 16, 8, u => 1.9 * (1 - u) ** 1.4 + 0.62, true), count = tail.geo.attributes.position.count * 3, tailMesh = new THREE.Mesh(keep(tail.geo), mat); tailMesh.name = 'tail'; group.add(tailMesh);
  const tailAt = t => { const sway = 0.5 * wave(t, 3) + 0.2 * wave(t, 7, 1); return u => [-21 - 9.3 * Math.sin(Math.min(1, u * 2.2) * Math.PI / 2) + 1.2 * u * u + 0.8 * u * wave(t, 2, 1), 50 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 3)) - 32 * u, 7 * u * u * Math.sin(sway - 0.9 * u)]; };
  tail.set(tailAt(0)); attr(tail.geo, 'aC', tail.geo.attributes.position.array.slice()); attr(tail.geo, 'aS', new Float32Array(count).map((_, i) => i % 3 ? 0 : 0.85));
  const hairs = [], R = () => ctx.rng() - 0.5;
  for (let i = 0; i < 48; i++) { const side = i % 2 ? 1 : -1, y = 1 + 6 * ctx.rng(), l = 4.5 + 3 * ctx.rng(), z = 0.5 * R(), q = side * (0.9 + 1.3 * ctx.rng()), w = sweep(THREE, 2, 3, u => 0.15 * (1 - 0.75 * u)); w.set(u => [side * 0.3 + q * Math.sin(u * 1.5), y - l * u, z * (1 + 1.5 * u)]); hairs.push(w.geo); }
  const tuft = new THREE.Mesh(keep(merge(THREE, hairs)), keep(ctx.mat.solid(0x1d1917, { rough: 0.6, rim: 0.2 }))); tuft.name = 'tuft'; group.add(tuft);

  // Nails: broad, flat plates that follow the front of each foot, their borders sunk in the skin. toe = the front edge of the sole, over which the foot rolls.
  const horn = keep(ctx.mat.solid(0xb5a58d, { rough: 0.6, rim: 0.2 })), many = asian ? { F: 5, H: 4 } : { F: 4, H: 3 }, feet = Object.fromEntries(NAMES.map(name => {
    const L = LEG[name[1]], c = [L.J[2][0] + 0.4, (name[0] === 'L' ? 1 : -1) * L.z], k = many[name[1]], gap = k > 4 ? 0.56 : 0.64, g = [];
    for (let i = 0; i < k; i++) {
      const off = Math.abs(i - (k - 1) / 2), nail = new THREE.PlaneGeometry(2, 2, 6, 4), p = nail.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const m = Math.sign(p.getX(j)) * Math.abs(p.getX(j)) ** 0.5, h = Math.sign(p.getY(j)) * Math.abs(p.getY(j)) ** 0.5, edge = Math.max(Math.abs(m), Math.abs(h)) > 0.99;      // a flat plate, then a steep border with round corners
        const u = m * Math.sqrt(1 - 0.36 * h * h), v = h * Math.sqrt(1 - 0.36 * m * m), a =(i - (k - 1) / 2) * gap - u * gap * (0.49 - 0.02 * off), y = 1.6 + v * (1.35 - 0.1 * off), dx = Math.cos(a), dz = Math.sin(a); let r0 = 2, r1 = 9;
        for (let q = 0; q < 24; q++) { const r = (r0 + r1) / 2; if (f(c[0] + dx * r, y, c[1] + dz * r) < 0) r0 = r; else r1 = r; }
        const r = r0 + (edge ? -0.3 : 0.26 - 0.1 * (u * u + v * v)); p.setXYZ(j, c[0] + dx * r, y, c[1] + dz * r);
      }
      nail.computeVertexNormals(); g.push(nail);
    }
    const m = new THREE.Mesh(keep(merge(THREE, g)), horn); m.name = 'nails' + name; m.matrixAutoUpdate = false; group.add(m);
    const nails = m.geometry.attributes.position, sole = P.filter(p => p[1] < 3 && p[0] > c[0] && p[0] < c[0] + 8 && Math.abs(p[2] - c[1]) < 8).concat(Array.from({ length: nails.count }, (_, i) => [nails.getX(i), nails.getY(i)]));
    return [name, { mesh: m, toe: L.J[2][0] + 0.5 + L.r[3] * 0.82, sole }];
  }));

  // The bent trunk: where its axis is and which way it points at each half unit, from its slant a and its turn to the left b there.
  const trunkAt = t => {
    const sway = wave(t, walking ? 5 : 2), slow = wave(t, 1, 0.7), curl = 0.5 + 0.5 * wave(t, 2, 2), F = [[...ROOT, SLANT, 0]]; let [x, y, z] = ROOT;
    for (let i = 1; i <= 96; i++) {
      const s = i / 2, u = s / LONG;
      const a = spraying ? (s < 10 ? lerp(SLANT, 0.35, ease(s / 10)) : lerp(0.35, 2.5, ease((s - 10) / (LONG - 8)))) + (0.07 * wave(t, 3) + 0.05 * wave(t, 7, 1)) * ease(s / 20)
        : lerp(SLANT, -1.68, ease((s + 1) / 15)) + 0.05 * sway * ease((s - 8) / 20) + (0.6 + 0.8 * curl) * ease((s - 25) / 18);
      const b = (spraying ? 0.1 * slow : 0.2 * slow + (walking ? 0.13 : 0.065) * sway) * ease((s - 10) / 22) * u;
      x += 0.5 * Math.cos(a) * Math.cos(b); y += 0.5 * Math.sin(a) * Math.cos(b); z += 0.5 * Math.sin(b); F.push([x, y, z, a, b]);
    }
    return F;
  };
  const nod = t => (spraying ? 0.1 : 0) + 0.025 * wave(t, 2, 0.5) + (walking ? 0.02 * wave(t, 10) : 0), bob = t => walking ? [0, 0.35 * wave(t, 20, 0.6), 0.5 * wave(t, 5, 1.1)] : [0, 0, 0];
  const headMatrix = t => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, 0.05 * wave(t, 1, 0.2), nod(t), 'YZX')).setPosition(...PIVOT.map((v, q) => v + bob(t)[q])).multiply(new THREE.Matrix4().makeTranslation(...PIVOT.map(v => -v)));
  const tipAt = t => { const [x, y, z, a, b] = trunkAt(t)[LONG * 2]; return { p: new THREE.Vector3(x, y, z).applyMatrix4(headMatrix(t)).toArray(), a: a + nod(t), b }; };

  // Water: each drop leaves the tip at its own moment of a 4 s round and falls; it is drawn as a small stretched drop with three long sides, pointed at both ends.
  const DROPS = 190, FALL = 95, ROUND = 4, side3 = [0, 1, 2, 0].map(q => [0, Math.cos(q * 2.0944), Math.sin(q * 2.0944)]), unitBall = [0, 1, 2].flatMap(q => [[1, 0, 0], side3[q], side3[q + 1], [-1, 0, 0], side3[q + 1], side3[q]].flat());
  const drops = spraying ? Array.from({ length: DROPS }, (_, i) => { const t0 = 0.3 + 1.4 * (i + ctx.rng()) / DROPS; return { t0, v: 33 + 10 * ctx.rng(), a: R() * 0.3, b: R() * 0.34, r: 0.13 + 0.2 * ctx.rng() ** 2 }; }) : [];
  let water = null;
  if (spraying) {
    const g = keep(new THREE.BufferGeometry()); attr(g, 'position', new Float32Array(DROPS * unitBall.length)); attr(g, 'normal', new Float32Array(DROPS * unitBall.length));
    water = new THREE.Mesh(g, keep(ctx.mat.solid(0xd8f2ff, { rough: 0.08, rim: 1, transparent: true, opacity: 0.85 }))); water.name = 'water'; water.frustumCulled = false; group.add(water);
  }
  function setWater(t) {
    const { position: w, normal: turned } = water.geometry.attributes, round = Math.floor(t / ROUND) * ROUND, rest = tipAt(t).p;
    drops.forEach((d, i) => {
      const age = t - round - d.t0; let c = rest, r = 0, v = [0, 1, 0];
      if (age > 0 && age < 2) {
        const T = tipAt(round + d.t0), e = T.a + d.a, up = Math.sin(e) * d.v, vx = Math.cos(e) * d.v, vz = Math.sin(T.b + d.b) * d.v, p = [T.p[0] + vx * age, T.p[1] + up * age - FALL * age * age / 2, T.p[2] + vz * age];
        if (p[1] > 1.5 && body(...p) > 0 && (parts[1](...p) > 0 || age < 0.1)) { c = p; v = [vx, up - FALL * age, vz]; r = d.r * Math.min(1, age * 12); }
      }
      const A = new THREE.Vector3(...v).normalize(), B = new THREE.Vector3(0, 0, 1).cross(A).normalize(), D = A.clone().cross(B), p = new THREE.Vector3();      // long axis along the flight
      for (let k = 0; k < unitBall.length; k += 3) {
        const o = i * unitBall.length + k; p.set(0, 0, 0).addScaledVector(A, unitBall[k]).addScaledVector(B, unitBall[k + 1]).addScaledVector(D, unitBall[k + 2]).toArray(turned.array, o);
        p.addScaledVector(A, unitBall[k] * 3).multiplyScalar(r); w.array[o] = c[0] + p.x; w.array[o + 1] = c[1] + p.y; w.array[o + 2] = c[2] + p.z;
      }
    });
    w.needsUpdate = turned.needsUpdate = true; water.geometry.computeBoundingBox(); water.geometry.computeBoundingSphere();
  }

  // A move that takes the bone a-b to A-B: turned in the plane of the leg, then shifted; dz0 and dz1 = how far its ends go sideways.
  const bone = (a, b, A, B, dz0, dz1) => { const w = Math.atan2(B[1] - A[1], B[0] - A[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(w), s = Math.sin(w), k = (dz1 - dz0) / (b[1] - a[1]); return [c, -s, 0, A[0] - c * a[0] + s * a[1], s, c, 0, A[1] - s * a[0] - c * a[1], 0, k, 1, dz0 - k * a[1]]; };
  // The move of a trunk point whose place along the axis is s: turned with the axis there (w in the plane, then b to the side), then with the head (H).
  const along1 = (F, s, H) => {
    const g = Math.min(95.99, s * 2), e = Math.floor(g), [x, y, z, a, b] = F[e].map((v, q) => lerp(v, F[e + 1][q], g - e)), c = Math.cos(a - SLANT), d = Math.sin(a - SLANT), fx = Math.cos(a), fy = Math.sin(a), k = Math.cos(b) - 1, sb = Math.sin(b);
    const lean = [[1 + k * fx * fx, k * fx * fy, -sb * fx], [k * fx * fy, 1 + k * fy * fy, -sb * fy], [sb * fx, sb * fy, 1 + k]], K = lean.map(([p, q, r]) => [p * c + q * d, -p * d + q * c, r]), from = [ROOT[0] + s * DIR[0], ROOT[1] + s * DIR[1]], to = [x, y, z], out = [];
    K.forEach((r, q) => r.push(to[q] - r[0] * from[0] - r[1] * from[1]));
    for (let q = 0; q < 3; q++) for (let o = 0; o < 4; o++) out.push(H[4 * q] * K[0][o] + H[4 * q + 1] * K[1][o] + H[4 * q + 2] * K[2][o] + (o === 3 ? H[4 * q + 3] : 0));
    return out;
  };

  function update(t) {
    const H = headMatrix(t), e = H.elements, B = bob(t), moves = [[1, 0, 0, B[0], 0, 1, 0, B[1], 0, 0, 1, B[2]], [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], null];
    head.matrix.copy(H); head.matrixWorldNeedsUpdate = true;
    for (const name of NAMES) {
      const L = LEG[name[1]], [a, k, c] = L.J, foot = feet[name], s = walking ? footAt(name, t) : { x: 0, y: 0, roll: 0 }, r = 0.5, cs = Math.cos(s.roll), sn = Math.sin(s.roll);
      // The foot rolls forward over its rounded toe edge (radius about r); its lowest point stays exactly on the floor until it swings.
      const o = [foot.toe, r], sunk = s.roll ? foot.sole.reduce((m, p) => Math.min(m, r - (p[0] - o[0]) * sn + (p[1] - o[1]) * cs), 1e9) : 0, O = [foot.toe + s.x + r * s.roll, r + s.y - sunk], low = [cs, sn, 0, O[0] - o[0] * cs - o[1] * sn, -sn, cs, 0, O[1] + o[0] * sn - o[1] * cs, 0, 0, 1, 0], C = [low[0] * c[0] + low[1] * c[1] + low[3], low[4] * c[0] + low[5] * c[1] + low[7]];
      const A = [a[0] + B[0] + 0.22 * s.x, a[1] + B[1]], l1 = Math.hypot(k[0] - a[0], k[1] - a[1]), l2 = Math.hypot(c[0] - k[0], c[1] - k[1]), dx = C[0] - A[0], dy = C[1] - A[1], l = Math.hypot(dx, dy), d = Math.min(l, (l1 + l2) * 0.9995), q = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - q * q));
      const K = [A[0] + (dx * q - dy * h) / l, A[1] + (dy * q + dx * h) / l];            // wrist and knee bend forward
      moves.push(bone(a, k, A, K, B[2], B[2] * 0.4), bone(k, c, K, C, B[2] * 0.4, 0), low);
      foot.mesh.matrix.set(...low, 0, 0, 0, 1); foot.mesh.matrixWorldNeedsUpdate = true;
    }
    const F = trunkAt(t), m = new Float32Array(12), puff = 0.25 * wave(t, 3);
    for (let i = 0; i < n; i++) {
      m.fill(0); const p = P[i], v = N[i]; let l = 0;
      for (const [j, w] of list[i]) { const k = j !== 2 ? moves[j] : along[i] > 0 ? along1(F, along[i], moves[1]) : moves[1]; for (let c = 0; c < 12; c++) m[c] += k[c] * w; }
      const up = puff * W[i][0] * ease((p[1] - 22) / 10), y = p[1] + v[1] * up, z = p[2] + v[2] * up;
      for (let r = 0; r < 3; r++) { pos[3 * i + r] = m[4 * r] * p[0] + m[4 * r + 1] * y + m[4 * r + 2] * z + m[4 * r + 3]; const w = nor[3 * i + r] = m[4 * r] * v[0] + m[4 * r + 1] * v[1] + m[4 * r + 2] * v[2]; l += w * w; }
      for (let r = 0; r < 3; r++) nor[3 * i + r] /= Math.sqrt(l) || 1;
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
    ears.forEach((e, i) => e.set(u => E.out + E.flap * (0.5 - 0.5 * Math.cos(2 * Math.PI / 3 * t + 0.25 * i - 1.5 * u)) * (0.6 + 0.4 * wave(t, 1, i)) * (0.5 + 0.8 * u)));      // the rim follows the root
    lid.value = Math.max(0, wave(t, 3, 1.2)) ** 40;
    const line = tailAt(t), at = u => { const p = line(u); return [p[0] + B[0], p[1] + B[1], p[2] + B[2] * (1 - u)]; }, a = at(0.8), b = at(1); tail.set(at);
    tuft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize()); tuft.position.set(...b);
    if (water) setWater(t);
  }
  group.rotation.y = -0.6;                                                // turned a little, so face and side both show
  const holder = new THREE.Group(); holder.add(group);                    // the size box lies straight in this one
  const bounds = tightBounds(holder, update, Array.from({ length: 48 }, (_, i) => i / 4 + 0.013 * (i % 5)), 0.5); bounds.min.y = 0;
  return {
    object: holder, bounds, update,
    setColor(hex) { ctx.mat.setColor(mesh, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
