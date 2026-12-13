// mushroom: fly agaric, button mushroom or a group of small glowing ones, from the closed button to the open cap (growth), whole or cut lengthwise,
// with threads in the ground and drifting spores. Exports: meta, build(params, ctx).
// Everything is one outline turned round the stalk: the cap's upper side, the flesh line under it and the edge of the gills, so the parts always join
// and the cut face is the same outline filled in. growth changes the outline; only spores and a very small nod depend on t.
// Fly agaric (red cap 5-30 cm, round, then half a ball, then a plate; white warts, scraps of the veil, that keep their size while the cap grows; free white gills; stalk
// 5-20 cm by 1-2 cm, white ring, bulb with 2-4 rings of veil scraps; starts as a white egg; yellowish layer under the skin; white spores): Wikipedia "Amanita
// muscaria". Button mushroom (pale grey-brown cap 5-10 cm with broad flat scales; crowded gills pink, then red-brown, then dark brown; stalk up to 6 cm by 1-2 cm,
// thick narrow ring; dark brown spores): Wikipedia "Agaricus bisporus". Glowing (cap up to 3 cm with radial grooves and small rounded teeth, 17-32 long gills,
// thin white translucent stalk up to 3 cm on a small disc, in groups on dead wood; cap and gills glow pale green, stalk and threads hardly; white spores): Wikipedia "Mycena
// chlorophos". The veil that covers the gills tears from the cap's edge and leaves the ring; threads (mycelium) below; spores fall as fine powder: Wikipedia "Mushroom".
// Cut button mushroom: white firm flesh that stains pinkish, then brownish; gills free from the stalk, close, with many short ones between, pink, then dark brown: MushroomExpert "Agaricus bisporus".
// By eye: the warts as flat uneven flakes (Wikipedia calls them pyramid-shaped), how the gills' plates and the flesh look on the cut face, exact proportions, timing, the number of gills of the two larger kinds, the shape of the threads, the nod.

import * as THREE from 'three';
import { hash, noise3, smoothstep as ss } from './lib/noise.js';
import { sweep, tube, merge } from './lib/sweep.js';
import { bumpy } from './lib/bumpy.js';
import { tightBounds } from './lib/arthropod.js';
import { soilBlock } from './lib/soil.js';

export const meta = {
  name: 'mushroom',
  summary: 'A mushroom with gills, ring and natural skin: fly agaric, button mushroom or glowing ones; can grow, be cut, drop spores.',
  notes: 'growth: 0 closed button, 0.6 veil tears, 1 open cap.',
  tags: ['nature', 'fungus', 'science'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'cap colour; default is the natural one' },
    kind: { type: 'enum', values: ['fly_agaric', 'button', 'glowing'], default: 'fly_agaric', doc: 'glowing = small green group on a twig' },
    cut: { type: 'bool', default: false, doc: 'cut lengthwise, flesh and gills visible' },
    mycelium: { type: 'bool', default: false, doc: 'threads, in a cut soil block (glowing: on the twig)' },
    spores: { type: 'bool', default: false, doc: 'spores drift from the gills' },
  },
  ownColor: p => KINDS[p.kind].color,
  animatable: { growth: { min: 0, max: 1, default: 1, doc: '0 button, 1 open' } },
};

const TAU = 2 * Math.PI, clamp = v => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k;
// Pairs are [closed, open]. R = cap radius, H = its half height, turn = how far the cap's edge reaches round (over 1.57 = curled in), tall = stalk, thick = flesh,
// deep = gills; stalk = radius at the top and at the foot; foot = radius and half height of the bulb; ring = distance below the cap, width, drop; lean = bend.
const KINDS = {
  fly_agaric: { color: '#c8201a', R: [0.5, 1.55], H: [0.62, 0.66], turn: [2.3, 1.52], tall: [0.72, 3], thick: [0.34, 0.27], deep: [0.05, 0.27], stalk: [0.17, 0.21], foot: [0.42, 0.34], gills: 88, ring: [[0.1, 0.5], 0.27, 0.36], lean: 0.1, tops: 56 },
  button: { color: '#dccbb2', R: [0.6, 1.45], H: [0.5, 0.74], turn: [2.25, 1.75], tall: [0.75, 1.75], thick: [0.36, 0.34], deep: [0.05, 0.25], stalk: [0.29, 0.31], foot: [0.36, 0.3], gills: 88, ring: [[0.1, 0.42], 0.13, 0.05], lean: 0.04, tops: 56 },
  glowing: { color: '#a6e58a', R: [0.28, 0.95], H: [0.34, 0.36], turn: [1.95, 1.42], tall: [0.5, 2], thick: [0.12, 0.07], deep: [0.03, 0.13], stalk: [0.034, 0.045], foot: [0.1, 0.05], gills: 48, lean: 0.22, tops: 48 },
};

// p.xy = place on the cap seen from above (length 1 at the edge), p.z = height.
const CAP = {
  fly_agaric: `void coat(vec3 p, vec2 flag) {
  float u = length(p.xy), a = n3(vec3(p.xy * 7.0, 1.0)), b = n3(vec3(p.xy * 38.0, 2.0)), ray = n3(vec3(p.xy / max(u, 0.05) * 26.0, u * 2.0));
  gT = vec3(1.0, 1.0, 1.0) * (0.86 + 0.2 * a + 0.08 * b); gT = mix(gT, gT * vec3(1.12, 1.9, 1.2), smoothstep(0.55, 1.0, u) * (0.45 + 0.5 * a)); gT *= 1.0 - 0.16 * smoothstep(0.86, 0.97, u) * ray;
  float veil = smoothstep(0.0, 0.16, uVeil * 1.25 - n3(vec3(p.xy * 11.0, 7.0)) * 0.7 - 0.3 * b); lay(vec3(0.93, 0.90, 0.80) * (0.88 + 0.14 * b), veil);
  gWet = 0.55 * (1.0 - veil); gBump = 0.001 * b + 0.002 * a + 0.02 * veil + 0.006 * ray * smoothstep(0.86, 0.97, u);
}`,
  button: `void coat(vec3 p, vec2 flag) {
  float u = length(p.xy), b = n3(vec3(p.xy * 46.0, 2.0)), c = n3(vec3(p.xy * 6.0, 5.0)), q = 0.6 * n3(vec3(p.xy * 17.0 + 2.0 * c, 1.0)) + 0.4 * n3(vec3(p.xy * 39.0, 4.0));
  float scale = smoothstep(0.4, 0.72, q + 0.25 * (0.65 - u) + 0.25 * (c - 0.5)); gT = mix(vec3(1.12, 1.12, 1.14), vec3(0.74, 0.64, 0.52), scale * 0.7) * (0.9 + 0.16 * b); gBump = 0.006 * scale + 0.002 * b;
}`,
  glowing: `void coat(vec3 p, vec2 flag) {
  float u = length(p.xy), b = n3(vec3(p.xy * 12.0, 2.0)), r = 0.5 + 0.5 * cos(atan(p.y, p.x) * 24.0), k = smoothstep(0.2, 0.6, u);
  gT = mix(vec3(0.72, 0.68, 0.62), vec3(1.0), smoothstep(0.0, 0.4, u)) * (0.9 + 0.14 * b) * (1.0 - 0.28 * k * (1.0 - r)); gWet = 0.6; gBump = 0.018 * k * r;
}` };
const GILL = 'void coat(vec3 p, vec2 flag) { float n = n3(p * 9.0), m = n3(vec3(p.x * 40.0, p.y * 6.0, p.z * 40.0)); gT = vec3(1.0, 0.98, 0.95) * mix(0.7, 1.08, flag.x) * (0.9+ 0.08 * n + 0.06 * m); }';
// Stalk, ring and twig: fibres along p.y; flag.x = dirt at the foot.
const STALK = 'void coat(vec3 p, vec2 flag) { float a = n3(vec3(p.x * 24.0, p.y * 2.2, p.z * 24.0)), b = n3(vec3(p.x * 60.0, p.y * 9.0, p.z * 60.0)), c = n3(p * 5.0); gT = vec3(0.86 + 0.14 * a + 0.08 * b) * mix(vec3(1.0), vec3(0.97, 0.92, 0.82), c); lay(vec3(0.45, 0.34, 0.22), 0.5 * flag.x * smoothstep(0.4, 0.8, b * 0.6 + c * 0.5)); gBump = 0.012 * a + 0.004 * b; }';
// A flat scrap of veil: p.xy = place on it, p.z = its number, flag.x = 0 at the rim .. 1 where it lies flat. The rim is eaten away unevenly.
const WART = 'void coat(vec3 p, vec2 flag) { float a = n3(vec3(p.xy * 24.0, p.z * 3.7)), b = n3(vec3(p.xy * 70.0, p.z * 1.3)), in_ = flag.x - 0.12 - 0.5 * a - 0.36 * b; if (in_ < 0.0) discard; gT = vec3(1.0, 0.975, 0.91) * (0.82 + 0.16 * a + 0.1 * b) * mix(0.93, 1.0, smoothstep(0.0, 0.35, in_)); gBump = 0.006 * a + 0.004 * b + 0.004 * smoothstep(0.0, 0.4, in_); }';
const BARK = 'void coat(vec3 p, vec2 flag) { float a = n3(vec3(p.x * 2.5, p.y * 14.0, p.z * 14.0)), b = n3(vec3(p.x * 14.0, p.y * 30.0, p.z * 30.0)), c = n3(p * 3.0); gT = vec3(0.6 + 0.6 * a * b + 0.3 * c); lay(vec3(0.62, 0.5, 0.36) * (0.75 + 0.35 * b), flag.x); gBump = (0.03 * a + 0.012 * b) * (1.0 - 0.7 * flag.x); }';
// The cut face: p.x across, p.y up, p.z = depth below the cap's skin; flag.x: 0 flesh, 1 gill, 2 stalk; flag.y: flesh: 1 at the gills, gill: 1 at its free edge, stalk: 0 at the top.
const FACE = `void coat(vec3 p, vec2 flag) {
  float n = n3(vec3(p.xy * 5.0, 1.0)), fib = n3(vec3(p.x * 34.0, p.y * 3.0, 2.0)), sp = n3(vec3(p.xy * 30.0, 3.0));
  gT = vec3(0.93 + 0.05 * n + 0.04 * sp);
  if (uBrown > 0.5) {                                              // button mushroom: spongy flesh, and the gills' plates one behind the other
    float wool = n3(vec3(p.xy * 17.0, 5.0)), fine = n3(vec3(p.xy * 85.0, 6.0)), pale = 0.9 + 0.08 * wool + 0.07 * fine;
    if (flag.x > 1.5) { float pith = 1.0 - smoothstep(0.05, 0.17, abs(p.x) + 0.05 * wool); gT = vec3(pale) * mix(vec3(1.0), vec3(0.94, 0.89, 0.81), (0.35 + 0.65 * pith) * (1.0 - fib) * flag.y); gBump = 0.004 * fib + 0.0005 * fine; }
    else if (flag.x > 0.5) {
      float q = p.x * 42.0 + sign(p.x) * 3.6 * flag.y * flag.y + 1.4 * n3(vec3(p.x * 5.0, 1.0, 8.0)), id = floor(q), d = abs(fract(q) - 0.5), full = h31(vec3(id, 3.0, 5.0)), end = full > 0.5 ? 2.0 : 0.35 + 0.8 * full;      // every other plate is a short one
      if (flag.y > 0.93 + 0.14 * n3(vec3(p.x * 30.0, 2.0, 9.0)) - 0.06 * full) discard;
      float plate = (1.0 - smoothstep(0.2, 0.42, d)) * (1.0 - smoothstep(end - 0.06, end + 0.04, flag.y));
      lay(uGill * mix(vec3(0.6), vec3(1.75, 1.62, 1.55) * (0.8 + 0.4 * full), plate) * (0.88 + 0.24 * sp), 1.0); lay(vec3(0.8, 0.7, 0.62), 0.5 * (1.0 - smoothstep(0.0, 0.14, flag.y))); gBump = 0.002 * plate;
    } else {
      gT = vec3(pale) * mix(vec3(1.0), vec3(0.9, 0.8, 0.72), 0.75 * smoothstep(0.8, 1.0, flag.y + 0.08 * wool)) * mix(vec3(1.0), vec3(0.97, 0.92, 0.85), smoothstep(0.45, 0.75, n)); gBump = 0.003 * wool + 0.0005 * fine;
      lay(uCap * 0.8, 1.0 - smoothstep(0.014, 0.03, p.z + 0.008 * wool));
    }
  } else if (flag.x > 1.5) gT *= 1.0 - 0.14 * (1.0 - fib) * flag.y; else if (flag.x > 0.5) { lay(uGill * (0.74 + 0.16 * n3(vec3(p.xy * vec2(9.0, 3.0), 4.0))) * (0.72 + 0.28 * smoothstep(0.0, 0.14, flag.y)), 1.0); }
  else { lay(vec3(0.95, 0.74, 0.22), uYellow * (1.0 - smoothstep(0.04, 0.075, p.z))); lay(uCap, 1.0 - smoothstep(0.018, 0.03, p.z)); }
}`;

// Sheets of points moved when growth changes: rows i, columns j. at(i, j) -> [place, aC, aS].
function grid(n, m, flip) {
  const geo = new THREE.BufferGeometry(), idx = [], k = (n + 1) * (m + 1);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(...(flip ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, b, b + 1, a + 1])); }
  for (const name of ['position', 'aC', 'aS']) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * k), 3));
  geo.setIndex(idx);
  return { geo, set(at, round) {                                   // round: the last column lies on the first, so they share one normal
    const { position: p, aC, aS } = geo.attributes; let o = 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++, o++) { const [q, c, s] = at(i, j); p.setXYZ(o, ...q); aC.setXYZ(o, ...c); aS.setXYZ(o, ...s); }
    p.needsUpdate = aC.needsUpdate = aS.needsUpdate = true; geo.computeVertexNormals();
    if (round) { const N = geo.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3(); for (let i = 0; i <= n; i++) { const a = i * (m + 1), b = a + m; v.fromBufferAttribute(N, a).add(w.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } }
    geo.computeBoundingBox(); geo.computeBoundingSphere();
  } };
}

// One mushroom standing at y = 0. Returns { group, pose(g), under(f, a, g) } ; under = a place between the gills, for the spores.
function fungus(K, kind, cut, mats, add, seed) {
  const group = new THREE.Group(), fly = kind === 'fly_agaric', glow = kind === 'glowing', A0 = cut ? Math.PI : 0, A1 = TAU;
  let S = {};                                                      // the outline at the present growth
  function outline(g) {
    const up = ss(0.08, 0.72, g), wide = ss(0.15, 1, g), turn = ss(0.4, 1, g), v = (p, k) => mix(p[0], p[1], k);
    S = { R: v(K.R, wide), H: v(K.H, wide), turn: v(K.turn, turn), tall: v(K.tall, up), thick: v(K.thick, wide), deep: v(K.deep, ss(0.3, 0.95, g)), open: wide, g };
    S.rim = S.R / Math.sin(Math.min(S.turn, Math.PI / 2)); S.mid = S.tall + S.thick - S.H;
    const inner = Math.min(0.9, 1.3 * K.stalk[0] + (fly ? 0.07 : 0.03)); S.u0 = Math.asin(Math.min(1, inner / S.rim)) / S.turn;
  }
  const stem = y => {                                              // radius of the stalk at height y
    const [a, b] = K.stalk, [r, h] = K.foot, k = y / S.tall, base = mix(b, a, clamp(k)), e = (y - h) / h, bulb = Math.abs(e) < 1 ? r * Math.sqrt(1 - e * e) : 0;
    const body = y < h ? bulb : Math.max(bulb, base) + 0.25 * Math.min(base, r) * Math.exp(-(((y - 1.85 * h) / (0.35 * h)) ** 2)) * (r > 1.3 * b ? 1 : 0);
    return body + 0.22 * a * Math.exp(-(S.tall - y) / (0.5 * a)) * (y > h ? 1 : 0);
  };
  const bent = (x, y, z) => [x + K.lean * (Math.min(y, S.tall) / K.tall[1]) ** 2, y, z];
  const round = (r, y, a, u) => { const k = 1 + S.open * u * (0.03 * Math.sin(2 * a + 1 + seed) + 0.02 * Math.sin(3 * a + 2.2 * seed) + (glow ? 0.018 * Math.cos(24 * a) * ss(0.85, 1, u) : 0)); return bent(r * k * Math.cos(a), y + S.open * u * u * 0.035 * S.R * Math.sin(3 * a + seed * 2), r * k * Math.sin(a)); };
  // [r, y] at u (0 = middle, 1 = edge) and w below the cap's surface.
  const capAt = (u, w) => { const a = u * S.turn, s = Math.sin(a), c = Math.cos(a), nx = s / S.rim, ny = c / S.H, l = Math.hypot(nx, ny); return [Math.max(0, S.rim * s - w * nx / l), S.mid + S.H * c - w * ny / l]; };
  const flesh = u => (S.thick - 0.03) * Math.max(0, 1 - u * u) ** 0.8 + 0.03;
  const gill = (u, start = S.u0) => S.deep * ss(start, start + (start > S.u0 ? 0.3 : 0.12), u) * (1 - 0.85 * ss(0.8, 1, u));
  const XS = glow ? [1, 0.97, 0.85, 0.62, 0.36, 0.14, 0, -1] : [1, 0.98, 0.92, 0.8, 0.62, 0.44, 0.26, 0.12, 0, -1];      // where the gills' rows lie, from the cap's edge to their inner end; -1 = inside the stalk

  const tops = cut ? K.tops / 2 : K.tops, rows = glow ? 12 : 16, ns = (glow ? 10 : 20) * (cut ? 0.6 : 1), top = grid(rows, tops), stalk = grid(19, ns, true); add(top.geo, mats.cap, group, 'skin'); add(stalk.geo, mats.stalk, group, 'stalk');
  const cols = [], n = cut ? K.gills / 2 : K.gills, pitch = (A1 - A0) / n;       // per gill: foot, edge, foot
  if (cut) cols.push([A0, 0, 0]);
  for (let k = 0; k < n; k++) for (const [f, e] of [[0.18, 0], [0.5, 1], [0.82, 0]]) cols.push([A0 + (k + f) * pitch, e, k]);
  cols.push(cut ? [A1, 0, 0] : [cols[0][0] + TAU, 0, 0]);
  const comb = grid(XS.length, cols.length - 1, false); add(comb.geo, mats.gill, group, 'gills');
  const wraps = K.ring ? grid(10, cut ? 32 : 60, false) : null; if (wraps) add(wraps.geo, mats.veil, group, 'ring');
  const faces = cut ? [grid(1, 40, true), grid(1, 40, true), grid(20, 1)] : []; faces.forEach(f => add(f.geo, mats.face, group, 'cut face'));

  // Scraps of the outer veil: thin flat flakes, a few large, most small. Each: [on the cap?, place along (u or height), angle, size, height, number].
  const scraps = [];
  if (fly) {
    for (let k = 0; k < 66; k++) { const u = 0.03 + 0.93 * Math.sqrt((k + 0.4 + 0.5 * (hash(k) - 0.5)) / 66); scraps.push([true, u, k * 2.39996 + 0.5 * (hash(k + 4) - 0.5), (0.055 + 0.15 * hash(k + 8) ** 2) * (1 - 0.35 * u), 0.014 + 0.012 * hash(k + 12), k]); }
    for (let q = 0; q < 3; q++) for (let k = 0; k < 15; k++) scraps.push([false, 0.4 + 0.125 * q + 0.05 * (hash(k + 20 * q) - 0.5), (k + 0.5 * hash(k + q) + 0.5 * q) / 15 * TAU, 0.045 + 0.06 * hash(k + q * 9), 0.018, 90 + q * 15 + k]);
  }
  const some = scraps.filter(([, , a]) => !cut || Math.sin(a) < 0.02), SIDES = 6, wp = new Float32Array(some.length * (2 * SIDES + 1) * 3), ws = new Float32Array(wp.length), wi = [];
  some.forEach((_, k) => { const o = k * (2 * SIDES + 1); for (let j = 0; j < SIDES; j++) { const n = (j + 1) % SIDES; ws.set([1, 0, 0], 3 * (o + j)); ws.set([1, 1, 0], 3 * (o + SIDES + j)); wi.push(o + j, o + n, o + SIDES + j, o + n, o + SIDES + n, o + SIDES + j, o + SIDES + j, o + SIDES + n, o + 2 * SIDES); } ws.set([1, 1, 0], 3 * (o + 2 * SIDES)); });
  const warts = new THREE.BufferGeometry(), wc = new Float32Array(wp.length);
  if (some.length) { warts.setAttribute('position', new THREE.BufferAttribute(wp, 3)); warts.setAttribute('aC', new THREE.BufferAttribute(wc, 3)); warts.setAttribute('aS', new THREE.BufferAttribute(ws, 3)); warts.setIndex(wi); add(warts, mats.wart, group, 'warts'); }

  const V = (a = [0, 0, 0]) => new THREE.Vector3(...a), P = V(), X = V(), Y = V(), N = V(), q = V();
  function pose(g) {
    outline(g);
    top.set((i, j) => { const u = i / rows, a = A0 + (A1 - A0) * j / tops, [r, y] = capAt(u, 0); return [round(r, y, a, u), [u * Math.cos(a), u * Math.sin(a), y], [1, 0, 0]]; }, !cut);
    const foot = 2 * K.foot[1], high = i => (i < 10 ? foot * (1 - Math.cos(Math.PI / 2 * i / 10)) : foot + (S.tall - foot) * (i - 10) / 9);
    stalk.set((i, j) => { const y = high(i), a = A0 + (A1 - A0) * j / ns, r = stem(y) * (1 + 0.04 * Math.sin(3 * a + y * 2) + 0.02 * Math.sin(7 * a)); return [bent(r * Math.cos(a), y, r * Math.sin(a)), [r * Math.cos(a), y, r * Math.sin(a)], [1, glow ? 0 : 1 - ss(0.1, 0.5, y), 0]]; }, !cut);
    comb.set((i, j) => {
      const x = i ? XS[i - 1] : 1, u = x < 0 ? S.u0 * 0.5 : S.u0 + (1 - S.u0) * x, [a0, edge, k] = cols[j], short = k % 2 ? S.u0 + (1 - S.u0) * (0.3 + 0.35 * hash(k)) : S.u0, d = i && edge ? gill(u, short) : 0;
      const a = a0 + (edge || !cut || (j && j < cols.length - 1) ? pitch * 0.05 * Math.sin(4 * u + k * 2) : 0), [r, y] = capAt(u, i ? flesh(u) + d : 0); return [round(r, y, a, u), [r * Math.cos(a), y, r * Math.sin(a)], [1, edge ? 1 : i < 3 ? 0.7 : 0.15, 0]];
    }, !cut);
    if (wraps) {                                                   // from the stalk to the cap's edge; column by column it tears off there and drops to a ring
      const [gap, wide, drop] = K.ring, ya = S.tall - mix(...gap, ss(0.2, 0.9, g)), ra = stem(ya) * 0.97, [er, ey] = capAt(1, 0.025), m = cut ? 32 : 60, fat = fly ? 0.012 : 0.035;
      wraps.set((i, j) => {                                        // rows 0-4 upper side, 6-10 underside; 4, 5 and 6 lie on the edge, so that each side keeps its own light there
        const a = A0 + (A1 - A0) * j / m, k = ss(0, 0.2, g - 0.46 - 0.14 * noise3(5, 3 + 2.2 * Math.cos(a), 3 + 2.2 * Math.sin(a), 1)), back = i > 5, f = Math.min(1, (back ? 10 - i : i) / 4), rag = 0.1 * noise3(8, 4 + 4 * Math.cos(a), 4 + 4 * Math.sin(a), 2);
        const e = round(er, ey, a, 1), c = bent(0, ya, 0), far = Math.hypot(e[0] - c[0], e[2]), rr = ra + wide * (1 + 0.16 * Math.sin(8 * a + 1) + rag), ry = ya - drop * (1 - rag) - 0.03 * Math.sin(5 * a);
        const bx = mix(far, rr, k), by = mix(e[1], ry, k), mx = mix((ra + far) / 2, ra + wide * 0.75, k), my = mix((ya + ey) / 2, ya + 0.03, k), w = 1 - f, r = w * w * ra + 2 * w * f * mx + f * f * bx, y = w * w * ya + 2 * w * f * my + f * f * by - (back && f < 1 ? fat : 0);      // full thickness up to the edge: closer, its two sides show through each other
        return [[c[0] + r * Math.cos(a), y, r * Math.sin(a)], [r * Math.cos(a), y, r * Math.sin(a)], [1, 0, 0]];      // painted at its true size: a squeezed place makes the relief many times too steep
      }, !cut);
    }
    if (cut) {
      const side = j => { const x = j / 20 - 1; return [Math.abs(x), x < 0 ? Math.PI : TAU]; }, lift = (p, z) => [p[0], p[1], z];
      faces[0].set((i, j) => { const [u, a] = side(j), w = i ? 0 : flesh(u), [r, y] = capAt(u, w), p = round(r, y, a, u); return [lift(p, 0.004), [p[0], y, w], [1, 0, 1 - i]]; });
      faces[1].set((i, j) => { const [x, a] = side(j), u = S.u0 + (1 - S.u0) * x, w = flesh(u) + (i ? 0 : gill(u)), [r, y] = capAt(u, w), p = round(r, y, a, u); return [lift(p, 0.002), [p[0], y, w], [1, 1, 1 - i]]; });
      // The middle of that strip would cross the stalk: it has no height there, as the gills start at u0.
      // In the button mushroom the stalk's flesh runs on into the cap's, in front of the gills.
      const end = S.tall + (kind === 'button' ? 0.08 : 0);
      faces[2].set((i, j) => { const y = i < 10 ? high(i) : high(10) + (end - high(10)) * (i - 10) / 10, a = j ? TAU : Math.PI, r = stem(y) * (1 + 0.04 * Math.sin(3 * a + y * 2) + 0.02 * Math.sin(7 * a)); return [bent(r * Math.cos(a), y, kind === 'button' ? 0.003 : 0), [r * Math.cos(a), y, 1], [1, 2, ss(0, 0.35, S.tall - y)]]; });
    }
    some.forEach(([onCap, l, a, size, tall, id], k) => {
      const at = (d, e) => { if (onCap) { const u = l + d, [r, y] = capAt(u, 0); return round(r, y, a + e, u); } const r = stem(l + d); return bent(r * Math.cos(a + e), l + d, r * Math.sin(a + e)); };
      P.set(...at(0, 0)); X.set(...at(0.01, 0)).sub(P).normalize(); Y.set(...at(0, 0.02)).sub(P).normalize(); N.crossVectors(Y, X).normalize(); if (!onCap) N.negate(); Y.crossVectors(N, X);
      // bx, by = how strongly the skin curves along X and along Y there, so that a flat scrap follows it.
      const t = l * S.turn, w = Math.hypot(S.rim * Math.cos(t), S.H * Math.sin(t)), bx = onCap ? S.rim * S.H / w ** 3 : 2.8, by = onCap ? S.H / (S.rim * w) : 2.4;
      const o = k * (2 * SIDES + 1), put = (j, x, y, z) => { wc.set([x, y, id], 3 * (o + j)); q.copy(P).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(N, z - (bx * x * x + by * y * y) / 2); if (cut) q.z = Math.min(0, q.z); q.y = Math.max(0, q.y); q.toArray(wp, 3 * (o + j)); };
      for (let j = 0; j < SIDES; j++) { const b = (j + 0.7 * (hash(id * 5 + j) - 0.5)) / SIDES * TAU, r = size * (0.9 + 0.6 * hash(id * 7 + j)), c = Math.cos(b) * (0.8 + 0.4 * hash(id + 31)), s = Math.sin(b); put(j, r * c, r * s, -0.004); put(SIDES + j, 0.62 * r * c, 0.62 * r * s, tall * (0.7 + 0.5 * hash(id + j))); }
      put(2 * SIDES, 0, 0, tall);
    });
    if (some.length) { warts.attributes.position.needsUpdate = true; warts.computeVertexNormals(); warts.computeBoundingBox(); warts.computeBoundingSphere(); }
  }
  return { group, pose, under(f, a) { const u = mix(S.u0 + 0.1, 0.95, f), [r, y] = capAt(u, flesh(u) + gill(u)); return round(r, y, a, u); } };
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind, cut } = params, K = KINDS[kind], glow = kind === 'glowing', group = new THREE.Group();
  const lit = (color, rough, rim, key, paint, uniforms = {}, opts = {}) => { const m = keep(bumpy(ctx.mat.solid(color, { rough, rim, ...opts }), key, paint, uniforms)); m.side = THREE.DoubleSide; return m; };
  const light = glow ? { emissive: 0.5 } : {}, veil = { value: 0 }, cap = lit(ctx.color(params.color ?? K.color), 0.5, 0.15, 'mushroom-cap-' + kind, CAP[kind], kind === 'fly_agaric' ? { uVeil: veil } : {}, light);
  const gill = lit(glow ? 0xc4f2a8 : 0xfbf0d4, 0.6, 0.08, 'mushroom-gill', GILL, {}, kind === 'fly_agaric' ? { emissive: 0.16 } : light), pale = glow ? 0xeef2e4 : 0xf7f1e4;
  const mats = { cap, gill, stalk: lit(pale, 0.6, 0.15, 'mushroom-stalk', STALK), veil: lit(pale, 0.65, 0.08, 'mushroom-stalk', STALK, {}, { emissive: 0.3 }), wart: kind === 'fly_agaric' ? lit(0xfbf3dd, 0.7, 0.1, 'mushroom-wart', WART) : null, face: cut ? lit(0xfbf6ea, 0.7, 0.02, 'mushroom-face', FACE, { uCap: { value: cap.color }, uGill: { value: gill.color }, uYellow: { value: kind === 'fly_agaric' ? 1 : 0 }, uBrown: { value: kind === 'button' ? 1 : 0 } }) : null };
  const add = (geo, mat, parent, name) => { const m = new THREE.Mesh(keep(geo), mat); m.name = name; parent.add(m); return m; };

  // [x, height of the foot, size, growth it lags behind, turn]
  const log = 0.27, stand = glow ? [[0.1, log - 0.02, 1, 0, 0], [-0.98, log - 0.03, 0.62, 0.12, 2], [1.12, log - 0.03, 0.5, 0.3, 4]] : [[0, params.mycelium ? -0.3 : 0, 1, 0, 0]];
  const all = stand.map(([x, y, s, lag, seed]) => { const f = fungus(K, kind, cut, mats, add, seed); f.group.position.set(x, y, 0); f.group.scale.setScalar(s); if (!cut) f.group.rotation.y = seed; f.lag = lag; f.seed = seed; f.foot = y; group.add(f.group); return f; });
  const threads = [], rand = k => hash(k * 1.37 + 5);
  if (glow) {
    const bark = lit(0x6f5038, 0.9, 0.06, 'mushroom-bark', BARK), s = sweep(THREE, 30, 16, () => log), P = s.geo.attributes.position;
    s.set(u => [-1.6 + 3.2 * u, 0, 0.05 * Math.sin(4 * u)], u => log * (0.92 + 0.12 * noise3(3, u * 7, 0, 0)) * (u < 0.001 || u > 0.999 ? 0.02 : u < 0.04 || u > 0.96 ? 0.9 : 1));
    const c = new Float32Array(3 * P.count), f = new Float32Array(3 * P.count).fill(0);
    for (let i = 0; i < P.count; i++) { const end = i < 34 || i >= P.count - 34, k = end ? 1 : 1 + 0.16 * (noise3(9, P.getX(i) * 3 + 9, P.getY(i) * 7 + 9, P.getZ(i) * 7 + 9) - 0.5); P.setXYZ(i, P.getX(i) + (i < 34 ? -1 : i >= P.count - 34 ? 1 : 0) * 0.12 * (noise3(2, P.getY(i) * 9 + 5, P.getZ(i) * 9 + 5, 0) - 0.5), Math.max(-log, P.getY(i) * k), P.getZ(i) * k); c.set([P.getX(i), P.getY(i), P.getZ(i)], 3 * i); f.set([1, i < 17 || i >= P.count - 17 ? 1 : 0, 0], 3 * i); }
    s.geo.setAttribute('aC', new THREE.BufferAttribute(c, 3)); s.geo.setAttribute('aS', new THREE.BufferAttribute(f, 3)); s.geo.computeVertexNormals(); add(s.geo, bark, group, 'twig');
  }
  if (params.mycelium) {
    if (!glow) { const b = soilBlock(ctx, keep, { w: 3, h: 1.5, d: 1.5, nx: 20, ny: 10, seed: 8, stones: [[-1.15, -0.4, 0.14], [1.1, -1.05, 0.17], [0.95, -0.25, 0.07], [-0.6, -1.25, 0.1]] }); b.position.z = -0.05; group.add(b); }
    // A thread walks on from (x, y) in direction a and forks twice. On the twig y is the angle round it; in the soil a thread that reaches ROOF, below the
    // lowest dips of the ground, turns down again.
    const ROOF = -0.14;
    const walk = (x, y, a, len, r, id, depth) => {
      const pts = [], n = 6; let d = a;
      for (let i = 0; i <= n; i++) { const X = Math.max(-1.42, Math.min(1.42, x)); pts.push(glow ? [X, (log + 0.004) * Math.sin(y), (log + 0.012) * Math.cos(y) + 0.05 * Math.sin(4 * (X + 1.6) / 3.2)] : [X, Math.max(-1.44, y), 0.005 + 0.012 * Math.sin(5 * x + id)]); if (i === 2 && depth) walk(x, y, d + 0.55 * (rand(id) > 0.5 ? 1 : -1), len * 0.62, r * 0.75, id * 3 + 1, depth - 1); if (i === 4 && depth > 1) walk(x, y, d - 0.5 * (rand(id) > 0.5 ? 1 : -1), len * 0.45, r * 0.7, id * 3 + 2, 0); d += 0.7 * (rand(id * 11 + i) - 0.5); x += Math.cos(d) * len / n; y += Math.sin(d) * len / n; if (!glow && y > ROOF && Math.sin(d) > 0) { y = ROOF; d = Math.cos(d) < 0 ? Math.PI + 0.2 : -0.2; } }
      threads.push(tube(THREE, pts, r, r * 0.3, 8, 4));
    };
    if (glow) for (let k = 0; k < 9; k++) walk(-1.1 + 0.28 * k, 1.1, -1.57 + 1.1 * (rand(k) - 0.5), 1 + 0.5 * rand(k + 3), 0.01, 10 + k, 1);
    else for (let k = 0; k < 9; k++) { const a = -Math.PI * (0.06 + 0.88 * (k + 0.5) / 9) + 0.15 * (rand(k) - 0.5); walk(0.2 * Math.cos(a), -0.12 + 0.12 * Math.sin(a), a, 1.05 + 0.3 * rand(k + 3), 0.017, 10 + k, 1); }
    add(merge(THREE, threads), keep(ctx.mat.solid(0xf3ead6, { rough: 0.7, rim: 0.1 })), group, 'threads');
  }
  // Spores: specks far smaller than anything else, each on its own endless loop: out of the gills, slowly down, carried off to the right.
  const N = 130, SPAN = 9, dust = params.spores ? new THREE.BufferGeometry() : null, dp = new Float32Array(N * 12), tet = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]];
  if (dust) {
    const ix = []; for (let k = 0; k < N; k++) { const o = 4 * k; ix.push(o, o + 1, o + 3, o, o + 2, o + 1, o, o + 3, o + 2, o + 1, o + 2, o + 3); }
    dust.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dust.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 12).map((_, i) => tet[Math.floor(i / 3) % 4][i % 3] / 1.732), 3)); dust.setIndex(ix);
    add(dust, keep(ctx.mat.solid(kind === 'button' ? 0x4a3020 : 0xfffbf0, { rough: 0.8, rim: 0, emissive: kind === 'button' ? 0 : 0.5 })), group, 'spores');
  }
  if (glow) for (const f of all) { const s = ctx.mat.glowSprite(0x7dff7a, 2.6, 0.22); keep(s.material); s.position.y = 2; f.halo = s; f.group.add(s); }

  let was = null;
  function pose(t, g) {
    if (g !== was) {
      was = g; veil.value = 1 - ss(0.02, 0.3, g);
      if (kind === 'button') gill.color.setHex(0xe9b3a4).lerp(new THREE.Color(0x8a4b3a), ss(0.5, 0.85, g)).lerp(new THREE.Color(0x4a2c20), 0.75 * ss(0.8, 1, g));
      if (kind === 'button' && gill.userData.baseEmissive !== undefined) gill.emissive.copy(gill.color);      // the engine sets the glow before this frame's colour is known
      for (const f of all) { const own = clamp(g - f.lag * g); f.pose(own); if (f.halo) f.halo.position.y = mix(...K.tall, ss(0.08, 0.72, own)); }
    }
    for (const f of all) { const nod = (glow ? 0.022 : 0.005) * Math.sin(1.1 * t + f.seed); f.group.rotation.z = nod; f.group.position.y = f.foot + (glow ? 0 : 0.6 * Math.abs(nod)); }      // lifted a hair, so that the foot never dips into the floor
    if (!dust) return;
    const ripe = ss(0.7, 0.95, g), low = params.mycelium && !glow ? 0.06 : 0.04;
    for (let k = 0; k < N; k++) {
      const f = all[glow ? k % 5 % 3 : 0], s = f.group.scale.x, p = (((t / SPAN + hash(k + 0.5)) % 1) + 1) % 1, b = f.under(Math.sqrt(hash(k + 2)), cut ? Math.PI * (1 + hash(k + 4)) : TAU * hash(k + 4)).map(v => v * s);
      const x = b[0] + f.group.position.x + 1.1 * p * p + 0.07 * Math.sin(5 * p + k), fall = (b[1] + f.group.position.y - low) * (0.55 + 0.4 * hash(k + 6)) * p ** 0.8, y = b[1] + f.group.position.y - fall, z = b[2] + 0.08 * Math.sin(4 * p + 2 * k);
      const r = ripe * (0.0045 + 0.0045 * hash(k + 8)) * Math.min(1, 8 * p, 5 * (1 - p)); for (let j = 0; j < 4; j++) dp.set([x + r * tet[j][0], y + r * tet[j][1], z + r * tet[j][2]], 3 * (4 * k + j));
    }
    dust.attributes.position.needsUpdate = true; dust.computeBoundingBox(); dust.computeBoundingSphere();
  }
  const steps = []; for (let g = 0; g < 24; g++) steps.push([1.4, g / 24]); for (let i = 0; i < 4; i++) steps.push([1.43 * i, 1]);
  // The spores drift fast, but all start again after SPAN: their whole path in fine steps, for a ripe cap at several ages.
  const drift = new THREE.Box3(); if (dust) for (const g of [0.75, 0.8, 0.85, 0.9, 0.95, 1]) for (let i = 0; i < 180; i++) { pose(i * SPAN / 180, g); drift.union(dust.boundingBox); }
  const bounds = tightBounds(group, s => pose(...(s || [0, 1])), steps, 0.02); bounds.union(drift.isEmpty() ? bounds : drift.expandByScalar(0.02)); bounds.min.y = glow ? -log : params.mycelium ? -1.5 : 0;
  return {
    object: group, bounds, setColor(h) { for (const f of all) ctx.mat.setColor(f.group.children[0], h); },
    setGlow(v) { ctx.mat.setGlow(group, 0.5 * v); },
    update(t, state) { pose(t, clamp(state?.params?.growth ?? params.growth ?? 1)); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
