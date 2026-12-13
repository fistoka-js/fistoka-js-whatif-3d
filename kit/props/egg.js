// egg: a hen's egg, whole, cut open lengthwise, boiled and halved, or fried; cook takes it from clear white and runny yolk to set. Exports: meta, build(params, ctx).
// Units are cm. The shapes never change; cook and time only drive the paint (and how far the cut yolk bulges), so every value is a whole picture.
// Sources. Outline: Huegelschaeffer's egg formula, as given in PMC9545997 (blunt end at -x). Length 59.05 and width 44.06 mm, width/length 74.78 %: "The Comparison of Weight and Shape-related Traits in
// Eggs from Different Chicken Genotypes" (AGRIS). Shell 0.39-0.40 mm (PMC7936192 search summary). Illinois Extension "Eggs structure": several thousand pores, two membranes, air cell, most of the white is thick,
// yolk 31 % of the weight (gives the yolk's size here), chalazae = two twisted whitish cords on opposite sides. Penn State "The parts of the egg": more pores at the large end; chalaza at the small end two twisted strands, at the
// large end one. Alberta agriculture "Have you thought about an egg lately": germinal disc 2-3 mm. Wikipedia "Egg as food": air cell at the larger end, yolk colour follows the hen's food, white sets at 60-73 C, yolk at 61-70 C.
// Wikibooks "Cookbook:Egg": white starts to set at 61-63 C, yolk thickens at 65 C and is firm at 70-77 C, the last of the white stiffens at 80 C; thin white outside, thick white round the yolk.
// Read only as search summaries, not on the page itself: the size and shell thickness papers, Penn State and Alberta.
// So the white clouds first and the yolk sets after it, each from the warm outside inwards. By eye: cook as a share of that warm-up (not time or degrees), the bulge of the cut yolk, place and outline of the thick white,
// size of the air cell, speckles, fried outline, height and brown edge. cook changes nothing on the whole egg.

import * as THREE from 'three';
import { noise3, smoothstep as ss } from './lib/noise.js';
import { bumpy } from './lib/bumpy.js';
import { tube, merge } from './lib/sweep.js';
import { tightBounds } from './lib/arthropod.js';

export const meta = {
  name: 'egg',
  summary: "A hen's egg: whole, cut open with yolk and clear white, boiled half, or fried; the white and yolk can set.",
  notes: 'cook: 0 raw, 0.5 white set and yolk runny, 1 firm; nothing on whole. boiled: 0 soft yolk, 1 hard. fried: use the high camera, set cook.',
  tags: ['food', 'animal', 'science'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'shell (boiled, fried: yolk); default natural' },
    kind: { type: 'enum', values: ['white', 'brown', 'speckled'], default: 'brown', doc: 'shell' },
    view: { type: 'enum', values: ['whole', 'cutaway', 'boiled', 'fried'], default: 'whole', doc: 'boiled = peeled half' },
  },
  ownColor: p => (p.view === 'boiled' || p.view === 'fried' ? YOLK : SHELL[p.kind]),
  animatable: { cook: { min: 0, max: 1, default: 0, doc: '0 raw, 1 firm' } },
};

const SHELL = { white: '#efe9dd', brown: '#c58a5c', speckled: '#dcc7a0' }, YOLK = '#f7a10d';
const TAU = 2 * Math.PI, clamp = v => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k;
const LONG = 5.905, WIDE = 4.406, SHIFT = 0.3, THICK = 0.045;
const YR = 1.6, YX = -0.12, YY = 0.1;                                             // yolk: radius and place
const radius = x => WIDE / 2 * Math.sqrt(Math.max(0, (LONG * LONG - 4 * x * x) / (LONG * LONG + 8 * SHIFT * x + 4 * SHIFT * SHIFT)));
// The outline at angle q (0 blunt end, pi small end), moved in by d: [x, r].
function line(q, d = 0) {
  const at = v => { const x = -LONG / 2 * Math.cos(v); return [x, radius(x)]; }, [x, r] = at(q); if (!d) return [x, r];
  const a = at(Math.max(0, q - 0.01)), b = at(Math.min(Math.PI, q + 0.01)), tx = b[0] - a[0], ty = q < 0.01 || q > Math.PI - 0.01 ? 0 : b[1] - a[1], l = q < 0.01 || q > Math.PI - 0.01 ? 0 : Math.hypot(tx, ty);
  return l ? [x + d * ty / l, Math.max(0, r - d * tx / l)] : [x + (q < 1 ? d : -d), 0];
}

// Shell: p = place, flag.x = 1 on the broken edge and the inside.
const SKIN = `void coat(vec3 p, vec2 flag) {
  float px = max(length(fwidth(p)), 1e-5), a = n3(p * 0.9 + 3.0), b = n3(p * 4.0 + 9.0), c = n3(p * 26.0), pore = 0.0, spot = 0.0, big = smoothstep(2.9, -2.9, p.x);
  vec3 g = p * 7.0, gi = floor(g); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) { vec3 o = gi + vec3(float(i), float(j), float(k)); float h = h31(o + 2.0); if (h > 0.35 + 0.4 * big) continue;
    vec3 m = o + 0.2 + 0.6 * vec3(h31(o + 11.0), h31(o + 23.0), h31(o + 37.0)); pore = max(pore, 1.0 - smoothstep(0.08, 0.20, length(g - m))); }
  pore *= 1.0 - smoothstep(0.010, 0.030, px);
  if (uSpots > 0.5) { for (int s = 0; s < 2; s++) { float f = s == 0 ? 2.1 : 5.5; vec3 q = p * f + 0.55 * vec3(n3(p * 5.0), n3(p * 5.0 + 7.0), n3(p * 5.0 + 13.0)) + 5.0, qi = floor(q); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) { vec3 o = qi + vec3(float(i), float(j), float(k)); float h = h31(o + 5.0); if (h > 0.5) continue;
    vec3 m = o + 0.2 + 0.6 * vec3(h31(o + 41.0), h31(o + 53.0), h31(o + 67.0)); float r = 0.14 + 0.36 * h31(o + 71.0), e = max(0.05, px * f); spot = max(spot, (1.0 - smoothstep(r - e, r + e, length(q - m))) * (0.55 + 0.45 * h31(o + 83.0))); } } }
  gT = vec3(0.90 + 0.16 * a) * (0.96 + 0.08 * b) * (0.985 + 0.03 * c); gT = mix(gT, gT * vec3(1.06, 1.0, 0.92), b); gT *= mix(vec3(1.0), vec3(0.46, 0.34, 0.27), spot * 0.85);
  gT *= 1.0 - 0.17 * pore; gBump = 0.0030 * c * (1.0 - smoothstep(0.015, 0.04, px)) - 0.0045 * pore + 0.008 * b;
  if (flag.x > 0.5) { gT = vec3(0.0); gF = vec3(0.95, 0.91, 0.84) * (0.94 + 0.08 * b); gBump = 0.003 * c; gTurn = 0.45; }       // turned to the eye, so the hollow shell is not dark
}`;
// White. p.xy = place; flag = [share of the way from the warm outside to the yolk, distance to the edge]. uPan = 1 for the fried egg.
const WHITE = `void coat(vec3 p, vec2 flag) {
  float px = max(length(fwidth(p.xy)), 1e-5), a = n3(vec3(p.xy * 1.3, 2.0)), b = n3(vec3(p.xy * 5.0, 4.0)), c = n3(vec3(p.xy * 16.0, 8.0)), set = smoothstep(0.0, 1.0, (uCook - 0.06 - 0.28 * (flag.x + 0.25 * (a - 0.5))) / 0.15);
  vec2 y = p.xy - vec2(${YX}, ${YY}); float thick, ring = length(y);
  if (uPan > 0.5) thick = 1.0 - smoothstep(2.35, 2.6, ring + 0.5 * (a - 0.5)); else { vec2 q = vec2(p.x * 0.78 + 0.05, p.y * 1.16 - 0.06); thick = 1.0 - smoothstep(2.10, 2.22, length(q) + 0.16 * (a - 0.5)); }
  float bound = thick * (1.0 - thick) * 4.0, inner = 1.0 - smoothstep(1.66, 1.84, ring + 0.1 * (a - 0.5)), wave = (1.0 - set) * (0.5 + 0.5 * sin(uTime * 1.9 + p.x * 2.6 + 3.0 * a) * sin(uTime * 1.3 + p.y * 3.1));
  vec3 raw = mix(vec3(0.93, 0.95, 0.82), vec3(0.97, 0.96, 0.86), thick), done = vec3(0.985, 0.972, 0.94) * (0.96 + 0.05 * b);
  gT = vec3(0.0); gF = mix(raw, done, set); gA = mix(0.15 + 0.13 * thick * (1.0 - 0.5 * inner) + 0.22 * bound + 0.05 * b, 1.0, set); gWet = mix(1.0, 0.45, set); gTurn = 0.4 * set;
  gBump = (1.0 - set) * (0.05 * a + 0.012 * b + 0.020 * wave + 0.03 * thick) + set * (0.006 * b + 0.002 * c);
  if (uPan < 0.5) { gF = mix(mix(vec3(0.74, 0.78, 0.52), vec3(0.84, 0.84, 0.60), thick), done, set); gA = mix(gA + 0.10 + 0.12 * (1.0 - smoothstep(0.0, 0.5, flag.y)), 1.0, set); }     // before the pale shell the jelly needs a tint to show
  if (uPan > 0.5) { float crisp = smoothstep(0.55, 1.0, uCook) * (1.0 - smoothstep(0.0, 0.20 + 0.30 * b, flag.y + 0.10 * c)), blister = 0.5 * b * b * (1.0 - thick) * set;
    gF = mix(gF, mix(vec3(0.86, 0.62, 0.30), vec3(0.48, 0.24, 0.08), smoothstep(0.35, 0.9, c + 0.3 * crisp)), crisp * 0.9); gBump += 0.05 * blister; gWet = max(gWet, 0.75 * set); }
  else { float film = 1.0 - smoothstep(0.028, 0.034 + px, flag.y); gF = mix(gF, vec3(0.97, 0.94, 0.88), film); gA = max(gA, film * 0.9); }
}`;
// Yolk. p = place from the yolk's middle; flag.x = share of the way from the warm side to the last part that sets; flag.y = 1 where the cut runs (a crumbly face once firm).
const YELLOW = `void coat(vec3 p, vec2 flag) {
  float r = length(p), a = n3(p * 2.2), b = n3(p * 9.0), c = n3(p * 24.0), set = smoothstep(0.0, 1.0, (uCook - 0.52 - 0.30 * (flag.x + 0.12 * (a - 0.5))) / 0.18), ring = 0.5 + 0.5 * sin(r * 26.0 + 2.0 * a);
  gT = mix(vec3(1.0, 0.90, 0.75) * (0.94 + 0.10 * a), vec3(1.0, 1.10, 1.0), set); lay(vec3(1.0, 0.76, 0.24) * (0.94 + 0.10 * b), set * 0.62);
  gT *= 1.0 - 0.015 * ring * flag.y * (1.0 - set); gWet = 1.0 - 0.95 * set; gTurn = 0.15 + 0.3 * set; gBump = mix(0.010 * a, (0.008 * b + 0.004 * c) * flag.y + 0.003 * b, set);
  vec2 g = p.xy - vec2(0.22, ${YR * 0.62}); float d = length(g * vec2(1.0, 1.15)) + 0.02 * (b - 0.5), disc = uDisc * (1.0 - smoothstep(0.07, 0.15, d)) * step(0.0, p.z), halo = uDisc * (1.0 - smoothstep(0.0, 0.07, abs(d - 0.20))) * step(0.0, p.z);
  lay(vec3(1.0, 0.95, 0.78), disc * 0.85 * (1.0 - set)); lay(vec3(1.0, 0.86, 0.45), halo * 0.35 * (1.0 - set));
}`;
const CORD = `void coat(vec3 p, vec2 flag) { float b = n3(p * 14.0); gT = vec3(0.0); gF = vec3(0.98, 0.97, 0.92) * (0.88 + 0.14 * b); gWet = 0.8; gBump = 0.004 * b; }`;

// rows x cols points from at(j, i) -> { p, c (paint place), s (shade, flag.x, flag.y) }, as one sheet.
function grid(rows, cols, at, flip) {
  const pos = [], aC = [], aS = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const { p, c = p, s = [1, 0, 0] } = at(j / rows, i / cols); pos.push(...p); aC.push(...c); aS.push(...s); if (j < rows && i < cols) { const k = j * (cols + 1) + i; idx.push(...(flip ? [k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1] : [k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2])); } }
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['aC', aC], ['aS', aS]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  g.setIndex(idx); g.computeVertexNormals();
  // points that lie on each other (the seam of a ring, a pole) share one normal, so no line shows
  const N = g.attributes.normal, same = (a, b) => [0, 1, 2].every(c => Math.abs(pos[3 * a + c] - pos[3 * b + c]) < 1e-6), v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) { const a = j * (cols + 1), b = a + cols, all = same(a, a + 1) ? Array.from({ length: cols + 1 }, (_, i) => a + i) : same(a, b) ? [a, b] : []; v.set(0, 0, 0); for (const i of all) v.add(w.fromBufferAttribute(N, i)); v.normalize(); for (const i of all) N.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

export function build(params, ctx) {
  const object = new THREE.Group(), stand = new THREE.Group(), made = [], view = params.view; object.add(stand);
  const keep = x => { made.push(x); return x; }, cook = { value: 0 }, time = { value: 0 }, own = ctx.color(params.color ?? meta.ownColor(params));
  const lit = (color, rough, rim, key, paint, uniforms = {}, main = false, opts = {}) => { const m = keep(bumpy(ctx.mat.solid(color, { rough, rim, main, ...opts }), 'egg-' + key, paint, uniforms)); m.side = THREE.DoubleSide; return m; };
  const add = (geo, mat, name) => { const o = new THREE.Mesh(keep(geo), mat); o.name = name; stand.add(o); return o; };
  let main, yolk, flat = null;

  // The clear white: one see-through sheet whose highlights stay bright, however clear it is; its edge seen from the side is less clear.
  const white = (pan, uniforms) => {
    const m = lit(0xffffff, 0.5, 0, 'white', WHITE, { uCook: cook, uTime: time, uPan: { value: pan }, ...uniforms }, false, { transparent: true }), was = m.onBeforeCompile;
    m.depthWrite = false; m.onBeforeCompile = s => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ float see = diffuseColor.a, shine = clamp(max(max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g), reflectedLight.directSpecular.b) * 1.6, 0.0, 1.0), slant = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0) * 0.45;
  diffuseColor.a = opacity * clamp(max(see / max(opacity, 1e-4), slant) + shine, 0.0, 1.0); }
#include <opaque_fragment>`); }; return m;
  };
  const yellow = disc => lit(view === 'cutaway' ? ctx.color(YOLK) : own, 0.75, 0.12, 'yolk', YELLOW, { uCook: view === 'boiled' ? soft : cook, uDisc: { value: disc } }, view !== 'cutaway'), soft = { value: 0.5 };
  // a disc of rings round the yolk's middle, bulging by up + the ball's back half
  const cutYolk = disc => {
    const bulge = 0.5, ball = add(grid(14, 48, (v, u) => { const r = v * YR, a = u * TAU, z = bulge * Math.sqrt(Math.max(0, 1 - v * v)); return { p: [r * Math.cos(a), r * Math.sin(a), z], c: [r * Math.cos(a), r * Math.sin(a), Math.max(0.001, z)], s: [1, 1 - v, 1] }; }), yellow(disc), 'yolk'); ball.position.set(YX, YY, 0.004);
    const back = add(grid(10, 36, (v, u) => { const r = YR * Math.cos(v * Math.PI / 2), a = -u * TAU; return { p: [r * Math.cos(a), r * Math.sin(a), -YR * Math.sin(v * Math.PI / 2)], s: [1, 0, 0] }; }), ball.material, 'yolk back'); back.position.set(YX, YY, 0); flat = ball; return ball.material;
  };
  // The cut face of everything inside: from the air cell (or the blunt end) to the small end.
  const INSIDE = THICK + 0.02, A0 = view === 'cutaway' ? 0.62 : 0, sag = (v, k) => (A0 ? 0.2 * (1 - k * k) * (1 - v) ** 4 : 0);
  const cutFace = mat => {
    const rows = 56, cols = 28, rim = Array.from({ length: 121 }, (_, i) => line(mix(A0, Math.PI, i / 120), INSIDE));
    return add(grid(rows, cols, (v, u) => {
      const k = 2 * u - 1, [x0, r] = line(mix(A0, Math.PI, v), INSIDE), p = [x0 + sag(v, k), k * r, 0], far = Math.hypot(p[0] - YX, p[1] - YY);
      const gap = Math.min(...rim.map(([x, q]) => Math.hypot(p[0] - x, Math.abs(p[1]) - q)), A0 ? Math.abs(p[0] - rim[0][0] - sag(0, p[1] / rim[0][1])) : 9);
      p[2] = 0.05 * (1 - ss(0, 0.22, gap)) * (view === 'cutaway' ? 1 : 0); return { p, s: [1, gap / (gap + Math.max(0.001, far - YR) + 1e-6), v === 0 || v === 1 || u === 0 || u === 1 ? 0 : gap] };
    }), mat, 'white');
  };

  if (view === 'whole' || view === 'cutaway') {
    main = lit(own, 0.62, 0.2, 'shell', SKIN, { uSpots: { value: params.kind === 'speckled' ? 1 : 0 } }, true);
    const half = view === 'cutaway', a0 = half ? Math.PI : 0, span = half ? Math.PI : TAU, ring = (q, a, d, s) => { const [x, r] = line(q, d); return { p: [x, r * Math.cos(a), r * Math.sin(a)], s: [1, s, 0] }; };
    add(grid(64, half ? 36 : 96, (v, u) => ring(v * Math.PI, a0 + u * span, 0, 0)), main, 'shell');
    if (half) {
      add(grid(40, 36, (v, u) => ring(v * Math.PI, a0 + u * span, THICK, 1), true), main, 'inner shell');
      for (const side of [1, -1]) add(grid(90, 1, (v, u) => { const [x, r] = line(v * Math.PI, u * THICK); return { p: [x, side * r, 0], s: [1, 1, 0] }; }, side > 0), main, 'shell edge');
      const film = keep(ctx.mat.solid(0xf3ebdc, { rough: 0.5, rim: 0.1, main: false })); film.side = THREE.DoubleSide;
      add(grid(8, 24, (v, u) => { const [x, r] = line(A0, INSIDE), a = Math.PI + u * Math.PI; return { p: [x + sag(0, v), v * r * Math.cos(a), v * r * Math.sin(a) - 0.002] }; }), film, 'air cell film');
      cutYolk(1);
      // chalazae: one strand at the blunt end, two twisted ones at the small end
      const cord = (from, to, strands) => Array.from({ length: strands }, (_, s) => tube(THREE, Array.from({ length: 26 }, (_, i) => { const k = i / 25, a = k * 15 + s * Math.PI, w = (strands > 1 ? 0.075 : 0.06) * Math.sin(Math.PI * Math.min(1, k * 1.2 + 0.1)) ; return [mix(from[0], to[0], k), mix(from[1], to[1], k) + w * Math.cos(a) + 0.05 * Math.sin(k * 5), from[2] + w * Math.sin(a)]; }), 0.055, 0.025, 34, 6));
      const cords = merge(THREE, [...cord([YX + YR - 0.06, YY, -0.16], [2.45, 0.08, -0.16], 2), ...cord([YX - YR + 0.06, YY, -0.16], [-2.12, 0.02, -0.16], 1)]);
      const at = cords.attributes.position; cords.setAttribute('aC', at.clone()); cords.setAttribute('aS', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, () => [1, 0, 0]).flat(), 3)); add(cords, lit(0xffffff, 0.5, 0.1, 'cord', CORD), 'chalazae');
      cutFace(white(0)).renderOrder = 2;
    }
  } else if (view === 'boiled') {
    const skin = white(0, { uCook: { value: 1 } });
    // the peeled outside, with the dent the air cell leaves at the blunt end
    const geo = grid(48, 40, (v, u) => { const [x, r] = line(v * Math.PI, INSIDE), a = Math.PI + u * Math.PI, dent = 0.3 * (1 - ss(0.1, 0.95, v * Math.PI)); return { p: [x + dent, r * Math.cos(a), r * Math.sin(a)], s: [1, 0, 9] }; });
    const back = keep(ctx.mat.solid(0xf7f2e6, { rough: 0.42, rim: 0.12, main: false })); back.side = THREE.DoubleSide; add(geo, back, 'outside');
    const face = cutFace(skin), P = face.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const q = Math.acos(Math.min(1, Math.max(-1, -P.getX(i) / (LONG / 2)))); P.setX(i, P.getX(i) + 0.3 * (1 - ss(0.1, 0.95, q))); }
    main = cutYolk(0); stand.rotation.x = -0.75;
  } else {
    // fried: a thin sheet round the yolk, lying flat; y is up, paint places are x and z seen from above
    const seed = 3 + Math.floor(ctx.rng() * 40), reach = a => 3.35 * (1 + 0.42 * (noise3(seed, 1.1 * Math.cos(a) + 5, 1.1 * Math.sin(a) + 5, 0) - 0.5) + 0.12 * (noise3(seed, 4 * Math.cos(a) + 9, 4 * Math.sin(a) + 9, 2) - 0.5) + 0.035 * (noise3(seed, 12 * Math.cos(a) + 19, 12 * Math.sin(a) + 19, 2) - 0.5));
    const top = (d, far, x, z) => { const t = 1 - ss(2.0, 2.75, far + 0.5 * (noise3(seed, x * 0.9, z * 0.9, 4) - 0.5)); return 0.09 * Math.sqrt(clamp(d / 0.14)) + 0.035 * noise3(seed, x * 2.6, z * 2.6, 1) * ss(0, 0.4, d) + 0.2 * t + 0.16 * (1 - ss(YR - 0.1, YR + 0.35, far)); };
    const sheet = add(grid(34, 120, (v, u) => { const a = u * TAU, k = 1 - (1 - v) ** 1.5, r = k * reach(a), x = r * Math.cos(a), z = r * Math.sin(a), d = reach(a) - r, far = Math.hypot(x, z); return { p: [x, 0.004 + top(d, far, x, z), z], c: [x + YX, z + YY, 0], s: [1, ss(0, reach(a) - YR, d), d] }; }, true), white(1), 'white'); sheet.renderOrder = 2;
    main = yellow(1); const dome = (v, u) => { const r = YR * Math.sin(v * Math.PI / 2), h = Math.cos(v * Math.PI / 2), a = u * TAU; return { p: [r * Math.cos(a), 0.16 + 1.0 * Math.pow(h, 0.86), r * Math.sin(a)], c: [r * Math.cos(a), -r * Math.sin(a), h + 0.001], s: [1, h, 0] }; }; add(grid(20, 56, dome, true), main, 'yolk');
    add(grid(1, 56, (v, u) => { const a = u * TAU, r = YR * mix(1, 0.94, v); return { p: [r * Math.cos(a), 0.16 * (1 - v), r * Math.sin(a)], s: [1, 0, 0] }; }, true), main, 'yolk foot');
  }

  const pose = k => { cook.value = k; soft.value = mix(0.5, 1, k); if (flat) flat.scale.z = mix(1, 0.04, ss(0.55, 0.98, view === 'boiled' ? soft.value : k)); };
  pose(0); const low = tightBounds(object, () => {}, [0], 0).min.y; stand.position.y = -low;
  const bounds = tightBounds(object, pose, [0, 0.5, 1], 0.01); bounds.min.y = 0;
  return {
    object, bounds,
    setColor: hex => { main.color.setHex(hex); main.userData.rimColor.value.setHex(hex).lerp(new THREE.Color(0xffffff), 0.6); },
    setGlow: v => { for (const x of made) if (x.isMaterial) { x.emissive.copy(x.color); x.emissiveIntensity = v * (x === main ? 0.35 : 0.2); } },
    update(t, state) { time.value = t; pose(clamp(state?.params?.cook ?? params.cook ?? 0)); },
    dispose: () => made.forEach(x => x.dispose()),
  };
}
