// whale: a blue whale, a humpback, a sperm whale or an orca, swimming on the spot with up-and-down strokes of its flat tail, and able to blow a spout.
// Units: the whale is about 100 long; x = forward (the snout is at 50), y = up, z = the whale's right (+) and left (-). Built like the shark: one skin, fins growing out of it.
// Sources. Wikipedia "Cetacea": the fluke is set flat and beats up and down, unlike a fish's tail; one blowhole on toothed whales, two on baleen whales; the blow differs between kinds.
//   "Blue whale": slender, broad U-shaped head, small sickle-shaped dorsal fin near the tail, thin long flippers, 60-88 throat grooves, mottled grey-blue, paler below, blow 9-12 m on a 30 m whale.
//   "Humpback whale": flippers about one third of the length, bumps (tubercles) on the head and on the front edge of the flippers, 14-35 throat grooves from the jaw tip to the navel,
//   short dorsal fin from nearly none to small and curved, black above, black and white below, flippers white or white below. NOAA Fisheries "Humpback whale": flukes up to 18 ft
//   (5.5 m) wide on a 14-15 m whale, trailing edge serrated, white on the underside varies. "Sperm whale": block-shaped head a quarter to a third of the length, narrow lower jaw set
//   underneath, no dorsal fin but a hump and ridges on the rear third, wrinkled back, one S-shaped blowhole at the front shifted to the left, blow 2 m or more forward and left at 45
//   degrees, thick triangular flukes, proportionally the largest. "Orca": black with sharp white areas: lower jaw and belly, flank patches, an oval patch behind and above the eye,
//   white under the fluke, a grey saddle behind the dorsal fin; male dorsal fin about 1.8 m on a 6-8 m body; large rounded paddle flippers.
// By eye, not sourced: all other proportions and outlines, colours, where eye, mouth and blowholes sit, the number of grooves, knobs and ridges drawn, swimming speed and wave,
//   the humpback and orca blow, how far the sperm whale's blow leans left (Wikipedia gives only "forward and left"). No open mouth, so no baleen or teeth.

import * as THREE from 'three';
import { smin, openness } from './lib/solidMesh.js';
import { blob, painted } from './lib/quadruped.js';
import { evenSkin, tightBounds, bumpy } from './lib/evenSkin.js';

export const meta = {
  name: 'whale',
  summary: 'A realistic swimming whale: blue, humpback, sperm whale or orca; tail beats up and down, can blow a spout.',
  notes: 'Faces right, side on. Swims on the spot; "move" makes it travel. Its centre is at "at", so above a floor (studio, a seabed) lift it, y about 0.7, or it sinks into the floor. blow 0 -> 1 shows the spout above the blowhole (use it at the water surface only).',
  tags: ['animal', 'nature', 'water'],
  floats: true,
  params: {
    color: { type: 'color', default: null, doc: 'colour of the back (default: natural); belly and markings stay' },
    kind: { type: 'enum', values: ['blue', 'humpback', 'sperm', 'orca'], default: 'humpback', doc: 'humpback: long white flippers; sperm: block head; orca: black and white' },
  },
  ownColor: p => KINDS[p.kind].color,
  animatable: { blow: { min: 0, max: 1, default: 0, doc: 'spout from the blowhole: 0 = none, 1 = full blow' } },
};

const lerp = (a, b, k) => a + (b - a) * k, clamp01 = k => Math.min(1, Math.max(0, k)), ease = k => { k = clamp01(k); return k * k * (3 - 2 * k); };
// A smooth curve through rows [place, value, value, ...] (as in shark.js).
function table(rows) {
  const r = rows[0][0] < rows[rows.length - 1][0] ? rows : rows.slice().reverse(), n = r.length - 1;
  return x => {
    let i = 0; while (i < n - 1 && x > r[i + 1][0]) i++;
    const a = r[i], b = r[i + 1], p = r[Math.max(0, i - 1)], q = r[Math.min(n, i + 2)], h = b[0] - a[0], k = clamp01((x - a[0]) / h);
    return a.slice(1).map((v, j) => { const c = j + 1, m0 = i ? (b[c] - p[c]) / (b[0] - p[0]) * h : b[c] - v, m1 = i < n - 1 ? (q[c] - v) / (q[0] - a[0]) * h : b[c] - v; return (2 * k ** 3 - 3 * k * k + 1) * v + (k ** 3 - 2 * k * k + k) * m0 + (3 * k * k - 2 * k ** 3) * b[c] + (k ** 3 - k * k) * m1; });
  };
}

// body rows [x, top, bottom, half width]; fins as in shark.js (edge rows [share of the height, front x, back x]); fluke rows [distance from the middle, front x, back x];
// lumps = extra blobs [centre, radii]; mouth [x at the tip, y there, x at the corner, y there, sag]; holes = blowholes [x, y, z]; blow = [height, spread, lean forward, lean left].
const KINDS = {
  blue: {
    color: '#4e6f8f', nose: 4,
    body: [[50, 0.6, -2.6, 3.6], [47, 2.4, -4.6, 7], [42, 3.8, -6.4, 8.4], [34, 5.4, -8.4, 9.2], [22, 6.6, -9.6, 9.6], [8, 6.8, -9.2, 9.2], [-8, 6, -7.2, 7.6], [-22, 4.4, -4.8, 5.2], [-32, 3.2, -3.2, 3.2], [-38, 2.7, -2.4, 1.9], [-42, 2.2, -1.8, 1], [-45, 1.4, -1.1, 0.3]],
    fins: [{ name: 'flipper', dir: [-0.5, 0.86], from: -4.5, high: 13, thick: 0.1, edge: [[0, 25, 19], [0.3, 24, 19.2], [0.7, 21.5, 18.6], [1, 18.6, 18]] },
      { name: 'dorsal', dir: [1, 0], from: 3, high: 2.6, thick: 0.12, edge: [[0, -18, -24.5], [0.5, -21.4, -25], [1, -25, -26]] }],
    fluke: { thick: 0.12, saw: 0, edge: [[0, -39, -47], [3, -40.5, -50.2], [6.5, -43.5, -52.6], [9.5, -47, -54], [12, -51, -54.4], [13, -53.6, -54.4]] },
    eye: { x: 30.5, y: -3.2, r: 0.55, iris: 0x2a1d16 }, mouth: [50, -1.6, 30, -4.2, 1.2], grooves: [62, -2], holes: [[37.5, 4.7, 0.7], [37.5, 4.7, -0.7]], blow: [38, 3, 0, 0], wave: [0.3, 5, 3], T: 5,
  },
  humpback: {
    color: '#2b2f36', nose: 3.5,
    body: [[50, 0.4, -2.8, 3.6], [46, 2.6, -6, 7.2], [40, 4.4, -8.6, 9.4], [30, 6.8, -11, 11], [16, 8.4, -11.6, 11.2], [2, 8.6, -10.2, 10.4], [-12, 7.2, -7.4, 8], [-24, 4.8, -4.4, 5], [-33, 3.3, -2.8, 3], [-39, 2.5, -1.9, 1.6], [-42.5, 1.9, -1.3, 0.7], [-45, 1.2, -0.8, 0.25]],
    fins: [{ name: 'flipper', dir: [-0.42, 0.9], from: -6.5, high: 31, thick: 0.11, bumps: 9, edge: [[0, 25, 15.5], [0.15, 24.2, 16.4], [0.5, 19.5, 14.6], [0.8, 14.5, 11.4], [1, 10.4, 9.6]] },
      { name: 'dorsal', dir: [1, 0], from: 3, high: 3.4, thick: 0.14, edge: [[0, -7, -15], [0.5, -10.5, -15], [1, -14, -15.6]] }],
    fluke: { thick: 0.12, saw: 0.22, edge: [[0, -38.5, -47], [4, -40.5, -50.4], [9, -44.5, -53.2], [14, -49.5, -54.6], [17, -53.4, -55], [18.5, -56.2, -56.6]] },
    lumps: [[[-11, 7.6, 0], [9, 2.2, 2.1]]],
    eye: { x: 30, y: -4, r: 0.6, iris: 0x2a1d16 }, mouth: [50, -1.8, 29.5, -5, 1.8], grooves: [24, 1], holes: [[36.5, 5.4, 0.7], [36.5, 5.4, -0.7]], blow: [20, 4.5, 0, 0], wave: [0.3, 5.5, 3], T: 4.5,
  },
  sperm: {
    color: '#4d4f55', nose: 3.2,
    body: [[50, 5.4, -4.6, 5.6], [47.5, 7.6, -6.4, 7.6], [40, 8.4, -6.8, 8.4], [28, 8.6, -7.4, 8.8], [16, 8.8, -9.4, 9.4], [2, 8, -9.6, 9], [-12, 6.4, -7.2, 7], [-24, 4.2, -4.6, 4.4], [-33, 3, -2.8, 2.6], [-39, 2.4, -1.9, 1.4], [-42.5, 1.8, -1.3, 0.6], [-45, 1.2, -0.8, 0.22]],
    fins: [{ name: 'flipper', dir: [-0.45, 0.89], from: -6, high: 7.5, thick: 0.13, edge: [[0, 20, 14.5], [0.5, 19.4, 14.2], [0.85, 17.6, 14.6], [1, 16.4, 15.6]] }],
    fluke: { thick: 0.17, saw: 0, edge: [[0, -38, -46.5], [4, -40, -49.6], [9, -43.6, -52.4], [14, -48.4, -54], [17.5, -52.6, -54.6], [19, -55.2, -55.6]] },
    lumps: [[[-14, 7.2, 0], [5, 1.8, 2.4]], [[-21, 5.1, 0], [2.2, 1, 1.4]], [[-25.5, 4, 0], [1.9, 0.9, 1.2]], [[-29.5, 3.2, 0], [1.6, 0.8, 1]], [[-33, 2.5, 0], [1.4, 0.7, 0.9]]],
    jaw: [[47, -5.8, 0], [24, -7.6, 0], 1.7, 2.3],
    eye: { x: 22, y: -2.6, r: 0.5, iris: 0x2a1d16 }, mouth: [47, -5.2, 24, -6.6, 0], grooves: [0, 0], holes: [[49.3, 5.4, -2.4]], blow: [13, 2.6, 0.45, 0.35], wave: [0.3, 5, 3], T: 5,
  },
  orca: {
    color: '#16181c', nose: 3,
    body: [[50, 1, -2.4, 2.4], [46.5, 3.6, -5, 5.6], [40, 6.4, -8, 8.8], [30, 8.8, -10.4, 10.8], [16, 10.2, -11.4, 11.4], [2, 9.8, -10.4, 10.6], [-12, 8, -7.6, 8.2], [-24, 5.4, -4.8, 5], [-33, 3.4, -2.8, 2.6], [-39, 2.6, -1.9, 1.4], [-42.5, 1.9, -1.3, 0.6], [-45, 1.2, -0.8, 0.22]],
    fins: [{ name: 'flipper', dir: [-0.55, 0.84], from: -7, high: 13, thick: 0.1, edge: [[0, 27, 19], [0.3, 27.4, 17.4], [0.7, 26, 16.6], [0.9, 24.2, 17.6], [1, 22, 19.6]] },
      { name: 'dorsal', dir: [1, 0], from: 5, high: 25, thick: 0.09, edge: [[0, 10, -6], [0.2, 7.6, -3.8], [0.5, 4.2, -1.4], [0.8, 1, -0.4], [1, -1.2, -1.4]] }],
    fluke: { thick: 0.12, saw: 0, edge: [[0, -38.5, -46.5], [3, -40, -49.4], [7, -43.4, -51.8], [11, -47.6, -53], [13, -51.2, -53.2], [14, -53.4, -53.6]] },
    eye: { x: 37.5, y: 0.4, r: 0.6, iris: 0x2a1d16 }, mouth: [50, -0.9, 36, -1.6, 0.4], grooves: [0, 0], holes: [[33, 8, 0]], blow: [9, 2.4, 0, 0], wave: [0.35, 6, 2.8], T: 2.6,
  },
};

function shapes(K) {
  const at = table(K.body), x0 = K.body[0][0], x1 = K.body[K.body.length - 1][0], N = 1200, LUT = Array.from({ length: N + 1 }, (_, i) => {
    const x = lerp(x1, x0, i / N), [t, b, w] = at(x), k = x > x0 - K.nose ? Math.sqrt(Math.max(0, 1 - ((x - x0 + K.nose) / K.nose) ** 2)) : 1; return [(t + b) / 2, Math.max(0.02, (t - b) / 2 * k), Math.max(0.02, w * k), (t - b) / 2];
  });
  const look = x => { const g = clamp01((x - x1) / (x0 - x1)) * N, e = Math.min(N - 1, Math.floor(g)), q = g - e; return LUT[e].map((v, i) => lerp(v, LUT[e + 1][i], q)); };
  const body = (x, y, z) => {
    const [c, h, w] = look(x), u = (y - c) / h, v = z / w, k = Math.hypot(u, v); let d = k < 0.05 ? -Math.min(h, w) : k * (k - 1) / Math.hypot(u / h, v / w); d = Math.max(d, -Math.min(h, w));
    if (x > x0) d = Math.hypot(Math.max(0, d), x - x0); else if (x < x1) d = Math.hypot(Math.max(0, d), x - x1);
    for (const [c3, r] of K.lumps || []) d = smin(d, blob(x, y, z, c3, r), 1.4);
    if (K.jaw) { const [a, b, r0, r1] = K.jaw, s = clamp01((a[0] - x) / (a[0] - b[0])), yy = lerp(a[1], b[1], s); d = smin(d, Math.hypot(Math.max(0, x - a[0], b[0] - x), (y - yy) / 1.2, z) - lerp(r0, r1, s), 1.6); }      // the sperm whale's narrow lower jaw under the head
    return d;
  };
  return { body, look };
}

// Skin paint. flag.x = place round the body (1 = top, -1 = belly) or, on a fin, which face (1 = upper or outer); flag.y = part (0 body, 1 flipper, 2 dorsal fin, 3 fluke).
const COAT = `
void coat(vec3 p, vec2 flag) {
  float a = abs(p.z), v = flag.x, grain = n3(p * 5.0), mid = n3(p * 0.45), big = n3(p * 0.12 + 4.0), fin = step(0.5, flag.y), fluke = step(2.5, flag.y);
  gT = vec3(0.88 + 0.14 * big + 0.08 * mid + 0.04 * grain) * mix(1.0, 0.82, smoothstep(0.2, 1.0, v) * (1.0 - fin)); gWet = 0.35; gH = 0.012 * grain;
  float side = sqrt(max(0.0, 1.0 - v * v)), ang = atan(side, -v);                 // 0 under the belly, up to pi on the back
  float pale = 0.0;
#if KIND == 0
  pale = smoothstep(-0.2, -0.7, v) * (1.0 - fin);
  vec2 q = vec2(p.x * 0.55, ang * 7.0 * (p.z < 0.0 ? -1.0 : 1.0)) + 0.6 * vec2(n3(p * 0.7), n3(p * 0.7 + 3.0)); vec2 f = fract(q) - 0.5, c = floor(q);
  float m1 = 0.5 * n3(p * vec3(0.3, 0.6, 0.6)) + 0.3 * n3(p * 1.1 + 2.0) + 0.2 * n3(p * 2.7 + 5.0), mott = smoothstep(0.5, 0.75, m1), dark = smoothstep(0.55, 0.75, 0.6 * n3(p * vec3(0.4, 0.8, 0.8) + 9.0) + 0.4 * n3(p * 2.0 + 1.0));   // soft marbling, not spots
  lay(vec3(0.56, 0.64, 0.72), 0.3 * mott * (1.0 - pale)); gT *= 1.0 - 0.2 * dark * (1.0 - pale);
  lay(vec3(0.66, 0.71, 0.70) * (0.92 + 0.1 * mid), 0.85 * pale);
#elif KIND == 1
  float under = (1.0 - fin) * smoothstep(-0.35, -0.75, v + 0.25 * (n3(p * vec3(0.25, 0.6, 0.6)) - 0.5)) * (1.0 - smoothstep(-8.0, 4.0, -p.x));
  lay(vec3(0.86, 0.87, 0.86) * (0.9 + 0.1 * mid), under * smoothstep(0.35, 0.6, n3(p * 0.3 + 7.0) + 0.25));
  float white = step(0.5, flag.y) * (1.0 - step(1.5, flag.y)) * mix(1.0, smoothstep(0.55, 0.3, n3(p * 0.35)), step(0.0, v) * smoothstep(17.0, 12.0, p.x));    // the flipper: white, with black blotches above near the body
  white = max(white, fluke * step(v, 0.0) * smoothstep(0.35, 0.55, n3(p * vec3(0.3, 0.3, 0.45) + 2.0) + 0.12 * (1.0 - a / 18.0)));
  lay(vec3(0.9, 0.9, 0.88) * (0.92 + 0.08 * mid), white);
  vec2 kq = vec2((p.x - 36.0) / 2.5, p.z / 2.3); vec2 kc = floor(kq + 0.5), kf = kq - kc + 0.18 * vec2(h31(vec3(kc, 5.0)), h31(vec3(kc, 6.0))) - 0.09;
  float some = step(0.3, h31(vec3(kc, 7.0))), knob = some * exp(-dot(kf, kf) / 0.03) * step(0.5, v) * step(abs(kc.y), 2.0) * step(0.0, kc.x) * step(kc.x, 5.0) * (1.0 - fin);                     // rows of knobs on top of the head
  float jaw = some * exp(-dot(kf, kf) / 0.03) * step(abs(p.y - (MOUTH_Y(p.x) - 1.1)), 0.9) * step(32.0, p.x) * step(1.0, a) * (1.0 - fin);           // and along the lower jaw
  gH += 0.25 * max(knob, jaw); gT *= 1.0 + 0.5 * max(knob, jaw);
#elif KIND == 2
  float back = smoothstep(-0.3, 0.3, v) * (1.0 - fin) * smoothstep(20.0, 10.0, p.x);
  float w1 = n3(p * vec3(0.5, 1.6, 1.0)), w2 = n3(p * vec3(1.2, 3.2, 2.0) + 5.0); gH += back * (0.35 * abs(w1 - 0.5) + 0.12 * abs(w2 - 0.5)) - 0.1 * back;
  lay(vec3(0.55, 0.55, 0.56), 0.35 * smoothstep(-0.4, -0.9, v) * (1.0 - fin));
  lay(vec3(0.82, 0.82, 0.8), (1.0 - smoothstep(-6.6, -5.6, p.y)) * step(24.0, p.x) * (1.0 - fin));                   // pale lining of the narrow jaw
#elif KIND == 3
  float belly = smoothstep(-0.45, -0.6, v - 0.18 * smoothstep(20.0, 40.0, p.x)) * (1.0 - fin) * smoothstep(-13.0, -7.0, p.x);
  float jawW = (1.0 - fin) * step(36.0, p.x) * step(p.y, MOUTH_Y(p.x) - 0.15);
  float flank = (1.0 - fin) * smoothstep(-0.2, -0.5, v - 0.75 * exp(-pow((p.x + 13.0) / 7.0, 2.0))) * smoothstep(-33.0, -27.0, p.x) * (1.0 - smoothstep(-1.0, 3.0, p.x));
  vec2 e = (vec2(p.x, p.y) - vec2(EYE.x - 6.0, EYE.y + 2.2 - 0.15 * (p.x - EYE.x + 6.0))) / vec2(5.5, 1.4); float eyeP = (1.0 - smoothstep(0.85, 1.0, length(e))) * step(2.0, a) * (1.0 - fin);
  float saddle = smoothstep(0.55, 0.8, v) * (1.0 - smoothstep(-8.0, -5.0, p.x)) * smoothstep(-20.0, -14.0, p.x) * (1.0 - fin);   // just behind the fin root (x -6), grey from x -8 to -14
  lay(vec3(0.44, 0.45, 0.47), 0.8 * saddle);
  lay(vec3(0.93, 0.93, 0.91), max(max(belly, jawW), max(flank, eyeP)));
  lay(vec3(0.93, 0.93, 0.91), fluke * step(v, 0.0));
#endif
  // throat grooves: lines along the underside from the jaw tip back to the navel
  float gr = (1.0 - fin) * smoothstep(1.25, 0.9, ang) * smoothstep(GROOVES.y - 6.0, GROOVES.y, p.x) * step(0.5, GROOVES.x);
  float line = 1.0 - smoothstep(0.0, 0.28, abs(fract(ang * GROOVES.x / 2.5 + 0.08 * n3(p * 0.4)) - 0.5));
  gH -= 0.22 * line * gr; gT *= 1.0 - 0.22 * line * gr;
  // mouth line and blowholes
  float ml = (1.0 - smoothstep(0.08, 0.26, abs(p.y - MOUTH_Y(p.x)))) * step(MOUTH.z, p.x) * step(1.0, a) * (1.0 - fin);
  gH -= 0.2 * ml; lay(vec3(0.05, 0.045, 0.05), 0.9 * ml);
  float hole = 0.0;
  for (int i = 0; i < HOLES; i++) { vec3 h = HOLE[i]; vec2 d = vec2((p.x - h.x) / 1.1, (p.z - h.z) / 0.32); d.y += 0.5 * d.x * d.x * sign(h.z + 0.001) * HOLE_BEND; hole = max(hole, (1.0 - smoothstep(0.6, 1.0, length(d))) * step(h.y - 2.5, p.y)); }
  gH -= 0.25 * hole; lay(vec3(0.03, 0.03, 0.035), hole);
}`;

const vec = (...v) => `vec${v.length}(${v.map(x => (+x).toFixed(4)).join(', ')})`;

export function build(params, ctx) {
  const kind = KINDS[params.kind] ? params.kind : 'humpback', K = KINDS[kind], made = [], keep = x => { made.push(x); return x; }, group = new THREE.Group(), { body, look } = shapes(K);
  const flesh = [];                                                     // every mesh bends with the body: { geo, rest, nor, flex }
  function add(name, geo, mat, flex) {
    const m = new THREE.Mesh(keep(geo), mat), p = geo.attributes.position, n = geo.attributes.normal; m.name = name; m.frustumCulled = false; group.add(m);
    flesh.push({ geo, rest: p.array.slice(), nor: n.array.slice(), flex }); return m;
  }
  const geoOf = (P, N, idx, C, S) => { const g = new THREE.BufferGeometry(), f = a => new THREE.BufferAttribute(new Float32Array(a.flat()), 3); g.setAttribute('position', f(P)); if (N) g.setAttribute('normal', f(N)); g.setIndex(idx); if (!N) g.computeVertexNormals(); if (C) { g.setAttribute('aC', f(C)); g.setAttribute('aS', f(S)); } return g; };

  // Body: the mesher's room is squeezed lengthwise, so the long body gets long triangles.
  const SQ = 0.6, { P, N, idx } = evenSkin(body, { lo: [-29, -15, -14], hi: [32, 13, 14], step: 1.25, back: q => [q[0] / SQ, q[1], q[2]], pull: 0.4 });
  const S = P.map(p => { const [c, , , h] = look(p[0]); return [0.55 + 0.45 * openness(body, p), Math.max(-1, Math.min(1, (p[1] - c) / h)), 0]; });
  const [mx, my, mx2, my2, sag] = K.mouth, holes = K.holes.length;
  const coat = `#define KIND ${Object.keys(KINDS).indexOf(kind)}\n#define MOUTH ${vec(mx, my, mx2)}\n#define MOUTH_Y(x) (mix(${my2.toFixed(3)}, ${my.toFixed(3)}, ((x) - ${mx2.toFixed(3)}) / ${(mx - mx2).toFixed(3)}) - ${sag.toFixed(3)} * sin(3.1416 * clamp(((x) - ${mx2.toFixed(3)}) / ${(mx - mx2).toFixed(3)}, 0.0, 1.0)))
#define GROOVES ${vec(...K.grooves)}\n#define EYE ${vec(K.eye.x, K.eye.y)}\n#define HOLES ${holes}\n#define HOLE_BEND ${kind === 'sperm' ? '1.0' : '0.0'}\nconst vec3 HOLE[${holes}] = vec3[](${K.holes.map(h => vec(...h)).join(', ')});\n` + COAT;
  const key = 'whale-' + kind, mat = keep(bumpy(painted(ctx.mat.solid(ctx.color(params.color || K.color), { rough: 0.5, rim: 0.22 }), key, coat), key)), main = add('skin', geoOf(P, N, idx, P, S), mat);

  // Fins: wing sections stacked outward from the body, flaring into it at the root (as in shark.js). The humpback's flipper has bumps along its front edge.
  const RING = 18, wing = c => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1015 * c ** 4);
  const weave = (rows, flip) => { const t = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < RING; j++) { const a = i * RING + j, b = i * RING + (j + 1) % RING, q = [a, b, a + RING, b, b + RING, a + RING]; t.push(...(flip ? q.reverse() : q)); } return t; };
  for (const F of K.fins) for (const side of F.dir[1] ? [1, -1] : [1]) {
    const edge = table(F.edge), D = [0, F.dir[0], F.dir[1] * side], l = Math.hypot(...D), d = D.map(v => v / l), M = [0, -d[2], d[1]].map(v => v * side), k = Math.min(1.5, F.high * 0.22), hs = [-0.03, 0.06 * k, 0.2 * k, 0.45 * k, 0.75 * k, k];
    const n8 = F.bumps ? 26 : F.high > 10 ? 12 : 6; for (let i = 1; i <= n8; i++) hs.push(lerp(k, F.high, (i / n8) ** 0.9));
    const p = [], base = [], s3 = [], flex = [];
    for (const h of hs) for (let j = 0; j < RING; j++) {
      const s = clamp01(h / F.high), [lead0, trail] = edge(s), lead = lead0 + (F.bumps ? 0.55 * Math.max(0, Math.sin(Math.PI * F.bumps * s)) ** 2 * ease(s / 0.15) : 0), w = j / RING * 2 * Math.PI, c = (1 - Math.cos(w)) / 2, chord = lead - trail, half = (wing(c) * F.thick * chord + 0.05) * Math.sqrt(Math.max(0, 1 - s ** 8)), up = Math.sin(w) >= 0 ? 1 : -1;
      const g = h < k ? k * (1 - Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, h) / k) ** 2))) : 0, n = [Math.cos(w) * 2 * F.thick, Math.sin(w)], nl = Math.hypot(...n), x = lead - chord * c + g * n[0] / nl, m = half * up * (Math.abs(Math.sin(w)) < 1e-6 ? 0 : 1) + g * n[1] / nl, o = [x, F.from + m * M[1], m * M[2]];
      let a = 0, b = 30; for (let r = 0; r < 18; r++) { const q = (a + b) / 2; if (body(x, o[1] + d[1] * q, o[2] + d[2] * q) < 0) a = q; else b = q; }
      const q = [x, o[1] + d[1] * (a + h), o[2] + d[2] * (a + h)]; p.push(q); base.push(h <= 0 ? [1, 0, 0].map((_, e) => { const v = [0, 0, 0]; v[e] = 0.05; return body(q[0] + v[0], q[1] + v[1], q[2] + v[2]) - body(q[0] - v[0], q[1] - v[1], q[2] - v[2]); }) : null);
      s3.push([0.97, 0, F.name === 'flipper' ? 1 : 2]); flex.push([s * s, F.name === 'flipper' ? 1 : 0, M, F.high]);
    }
    const g = geoOf(p, null, weave(hs.length, side < 0 === (F.dir[0] > 0)), p, s3), nor = g.attributes.normal.array;
    const top = 3 * (8 * RING + 4); if (nor[top + 1] * M[1] + nor[top + 2] * M[2] < 0) { g.setIndex(weave(hs.length, side < 0 !== (F.dir[0] > 0))); g.computeVertexNormals(); }          // outward, whichever way the fin points
    base.forEach((b, i) => { if (!b) return; const q = Math.hypot(...b); for (let e = 0; e < 3; e++) g.attributes.normal.array[3 * i + e] = b[e] / q; });
    const sa = g.attributes.aS.array, na = g.attributes.normal.array; for (let i = 0; i < p.length; i++) sa[3 * i + 1] = F.name === 'flipper' ? (na[3 * i + 1] >= 0 ? 1 : -1) : 1;
    add(F.name, g, mat, flex);
  }
  {                                                                     // the fluke: flat (its span runs across, along z), a wing from one tip to the other; the thin tail stock sinks into its middle
    const F = K.fluke, edge = table(F.edge), H = F.edge[F.edge.length - 1][0], rows = 27, p = [], s3 = [], flex = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < RING; j++) {
      const u = i / (rows - 1) * 2 - 1, e = (u + 0.25 * Math.sin(Math.PI * u) / Math.PI), aa = Math.abs(e) * H, [lead, trail0] = edge(aa), trail = trail0 + F.saw * Math.sin(aa * 1.7) * ease(aa / 4), w = j / RING * 2 * Math.PI, c = (1 - Math.cos(w)) / 2, chord = lead - trail;
      const x = lead - chord * c, half = (wing(c) * F.thick * chord + 0.05) * Math.sqrt(Math.max(0, 1 - (aa / H) ** 10)) * (1 + 1.3 * Math.exp(-((aa / 2.6) ** 2))), y = look(Math.max(-45, x))[0];
      p.push([x, y + (Math.abs(Math.sin(w)) < 1e-6 ? 0 : Math.sign(Math.sin(w))) * half, e * H]); s3.push([0.95, Math.sin(w) >= 0 ? 1 : -1, 3]); flex.push([(aa / H) ** 2, 0, [0, 1, 0], 10]);
    }
    const g = geoOf(p, null, weave(rows, false), p, s3), q = 3 * (Math.floor(rows * 0.75) * RING + 4); if (g.attributes.normal.array[q + 1] < 0) { g.setIndex(weave(rows, true)); g.computeVertexNormals(); }
    add('fluke', g, mat, flex);
  }

  // Eyes: small dark balls set in the skin just above the corner of the mouth.
  const E = K.eye, iris = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.4, rim: 0 }), 'whale-eye', `void coat(vec3 p, vec2 flag) { float r = length(p.xy); lay(mix(vec3(0.01), uIris, smoothstep(0.35, 0.5, r) * (1.0 - smoothstep(0.8, 0.95, r))), 1.0); lay(vec3(0.95, 0.93, 0.88), smoothstep(0.93, 1.0, r)); gWet = 1.0; }`, { uIris: { value: new THREE.Color(E.iris) } }));
  for (const s of [1, -1]) {
    let a = 0, b = 16; for (let r = 0; r < 24; r++) { const q = (a + b) / 2; if (body(E.x, E.y, q) < 0) a = q; else b = q; }
    const g = new THREE.SphereGeometry(1, 16, 12).rotateX(Math.PI / 2), c = g.attributes.position.clone(); g.setAttribute('aC', c); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(c.count * 3).map((_, i) => i % 3 ? 0 : 1), 3));
    const dz = body(E.x, E.y, a) - body(E.x, E.y, a - 0.4), dx = body(E.x + 0.2, E.y, a) - body(E.x - 0.2, E.y, a), dy = body(E.x, E.y + 0.2, a) - body(E.x, E.y - 0.2, a), n = new THREE.Vector3(dx, dy, dz).normalize();
    g.scale(E.r, E.r, E.r * 0.5); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)).setPosition(E.x - n.x * E.r * 0.15, E.y - n.y * E.r * 0.15, a - n.z * E.r * 0.15));
    if (s < 0) { const p = g.attributes.position, m = g.attributes.normal, i = g.index.array; for (let q = 0; q < p.count; q++) { p.setZ(q, -p.getZ(q)); m.setZ(q, -m.getZ(q)); } for (let q = 0; q < i.length; q += 3) [i[q], i[q + 1]] = [i[q + 1], i[q]]; }
    add('eye', g, iris);
  }

  // Swimming: an up-and-down wave runs from head to tail and grows on the way; the middle line keeps its length and carries everything along.
  const W = 2 * Math.PI / K.T, STEPS = 110, [A0, A1, POW] = K.wave, line = new Float32Array((STEPS + 1) * 4);
  const place = (x, y, z, out) => { const g = Math.min(STEPS - 0.001, Math.max(0, 50 - x)), e = Math.floor(g), q = g - e, o = 4 * e, c = lerp(line[o + 2], line[o + 6], q), s = lerp(line[o + 3], line[o + 7], q); out[0] = lerp(line[o], line[o + 4], q) - s * y + Math.max(0, x - 50); out[1] = lerp(line[o + 1], line[o + 5], q) + c * y; out[2] = z; out[3] = c; out[4] = s; return out; };
  const tmp = [0, 0, 0, 0, 0];
  function swim(t) {
    const lift = x => { const u = clamp01((50 - x) / 100); return (A0 + A1 * u ** POW) * Math.sin(W * t + 0.05 * x); };
    for (let i = 0, x = 50, gone = 50; i <= STEPS; i++) {
      const y = lift(x), dy = (lift(x + 0.2) - lift(x - 0.2)) / 0.4, l = Math.hypot(1, dy); line[4 * i] = gone; line[4 * i + 1] = y; line[4 * i + 2] = 1 / l; line[4 * i + 3] = dy / l; x -= 1; gone -= 1 / l;
    }
    const slow = Math.sin(W * t / 2 + 0.6), lag = Math.sin(W * t - 1.2);
    for (const { geo, rest, nor, flex } of flesh) {
      const p = geo.attributes.position.array, n = geo.attributes.normal.array;
      for (let i = 0; i < rest.length; i += 3) {
        let x = rest[i], y = rest[i + 1], z = rest[i + 2]; const f = flex && flex[i / 3];
        if (f) { const b = f[0] * f[3] * (f[1] ? 0.06 * slow : 0.05 * lag); y += b * f[2][1] * (f[1] ? Math.sign(f[2][1]) : 1); z += b * f[2][2] * (f[1] ? Math.sign(f[2][1]) : 1); }
        place(x, y, z, tmp); p[i] = tmp[0]; p[i + 1] = tmp[1]; p[i + 2] = tmp[2];
        const c = tmp[3], s = tmp[4]; n[i] = c * nor[i] - s * nor[i + 1]; n[i + 1] = s * nor[i] + c * nor[i + 1]; n[i + 2] = nor[i + 2];
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
    }
  }
  group.rotation.set(0, 0.15, 0, 'YZX');                                 // nearly side on, so the outline reads from both the front and three-quarter cameras
  const holder = new THREE.Group(); holder.add(group);
  const bounds = tightBounds(holder, swim, Array.from({ length: 24 }, (_, i) => i / 24 * 2 * K.T), 0.5);

  // The blow: puffs of mist rise from the blowhole(s), spread and fade; they leave it one after another, so the column churns. Not counted in the measured mesh box (noBounds), so a forward-leaning spout does not shrink the whale in the frame.
  const [BH, BS, fwd, left] = K.blow, dir = new THREE.Vector3(fwd, 1, -left).normalize(), puffGeo = keep(new THREE.IcosahedronGeometry(1, 1)), puffMat = keep(ctx.mat.solid(0xf4f8fa, { rough: 0.9, rim: 0.4, main: false, transparent: true, opacity: 0.55 }));
  puffMat.depthWrite = false;
  const mist = ctx.mat.noBounds(new THREE.Group()), puffs = Array.from({ length: 44 }, (_, i) => { const m = new THREE.Mesh(puffGeo, puffMat); m.name = 'blow'; mist.add(m); return { m, hole: K.holes[i % holes], at: (i + 0.5) / 44 + 0.3 * (ctx.rng() - 0.5) / 44, jx: ctx.rng() - 0.5, jz: ctx.rng() - 0.5, r: 0.7 + 0.6 * ctx.rng() }; });
  group.add(mist);
  const RISE = 1.6, base = new THREE.Vector3();
  function update(t, state) {
    swim(t);
    const b = clamp01(state?.params?.blow ?? params.blow ?? 0); mist.visible = b > 0.01;
    if (!mist.visible) return;
    for (const P of puffs) {
      const s = ((P.at + t / RISE) % 1 + 1) % 1, h = BH * s * (0.45 + 0.55 * b), spread = BS * (0.3 + 1.7 * s) * (0.5 + 0.5 * b);
      place(P.hole[0], P.hole[1] - 0.4, P.hole[2], tmp); base.set(tmp[0], tmp[1], tmp[2]);
      P.m.position.copy(base).addScaledVector(dir, h).add({ x: P.jx * spread, y: 0, z: P.jz * spread });
      P.m.scale.setScalar(P.r * (1.1 + spread * 0.6) * b * Math.sin(Math.PI * Math.min(1, s * 1.15)) ** 0.6);
    }
  }
  // A spout asked for at build time is framed with the whale, else a forward-leaning spout falls outside the frame.
  if ((params.blow ?? 0) > 0.01) bounds.union(tightBounds(holder, t => update(t, null), Array.from({ length: 12 }, (_, i) => i / 12 * RISE), 0));
  return {
    object: holder, bounds, update,
    setColor(hex) { ctx.mat.setColor(main, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
