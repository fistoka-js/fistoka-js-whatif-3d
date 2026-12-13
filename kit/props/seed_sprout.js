// seed_sprout: a bean or a pea germinating, driven by growth 0..1: dry seed, swelling, coat splitting, root with hairs and side roots,
// hooked shoot rising and straightening, leaves opening. Exports: meta, build(params, ctx).
// The plant is one line from the root tip through the collar (fixed in the ground) to the shoot tip, drawn as one tube, so it has no gaps; the
// seed, the leaves and the hairs hang on that line. All of it is a pure function of growth and t.
// Order (water taken up, swelling, coat breaks, radicle first; bean: the hypocotyl bends into a hook and pulls the seed leaves up; pea: the epicotyl makes
// the hook, the seed leaves stay below): Wikipedia "Germination"; 7 CFR 201.56-6 (USDA seedling rules), which also says that the bud comes out from between
// the seed leaves (written there for beans; no source found that says it of the pea) and that the pea's stem is arched near its tip. Radicle, taproot, side roots: OpenStax Biology 2e,
// 30.3. Root hairs only in the zone of maturation, behind the tip: Wikipedia "Root hair". Bean seed kidney-shaped, often mottled, later leaves of three
// leaflets: Wikipedia "Phaseolus vulgaris"; its first two leaves simple, opposite, with a deeply heart-shaped base: MSU thesis, d.lib.msu.edu/etd/8004.
// Micropyle beside the hilum, the oval scar: open.edu/openlearncreate, id 199924. Pea: nearly round seed, leaves of two leaflets with a tendril: Wikipedia
// "Pea"; two nodes with scale leaves, first true leaf at the third, stipules clasping the stem: saskpulse.com, pea growth staging guide.
// By eye: all sizes and timing, colours, that the root leaves beside the hilum, seed leaves turning greenish, how the coat peels back, that the pea's seed
// leaves part only at the stem and its hook bends away from them, the hollow in the soil round the pea, the turn of the shoot towards the viewer, the sway.

import * as THREE from 'three';
import { hash, noise3, smoothstep as ss } from './lib/noise.js';
import { sweep } from './lib/sweep.js';
import { painted } from './lib/quadruped.js';
import { bumpy } from './lib/bumpy.js';
import { tightBounds } from './lib/arthropod.js';
import { soilBlock } from './lib/soil.js';

export const meta = {
  name: 'seed_sprout',
  summary: 'A seed germinating: swelling, coat splitting, root with hairs, hooked shoot, first leaves. Set or animate growth.',
  notes: 'growth: 0.2 root out, 0.5 hook, 0.9 upright, 1 true leaves.',
  tags: ['plant', 'nature', 'science'],
  floats: p => !p.soil,
  floatsNote: 'stands on the ground with soil, floats without',
  params: {
    color: { type: 'color', default: '#5da836', doc: 'shoot and leaves' },
    kind: { type: 'enum', values: ['bean', 'pea'], default: 'bean', doc: 'bean lifts its seed leaves; pea keeps them in the soil' },
    soil: { type: 'bool', default: true, doc: 'cut-open soil block, root visible' },
  },
  animatable: { growth: { min: 0, max: 1, default: 1, doc: '0 dry seed, 1 seedling' } },
};

const TAU = 2 * Math.PI, clamp = v => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k;
const YAW = 0.8, NR = 44, NS = 58, RAD = 9;                      // turn of the pea's split towards the viewer, rings of root and shoot

// Root: the place at depth s below the collar never moves; the root only gets longer.
const rootAt = s => [0.13 * Math.sin(1.9 * s + 0.3) * s / (0.5 + s), -s, 0.04 * Math.sin(2.3 * s)];
const rootLength = (K, g) => 0.03 + 0.8 * ss(0.08, 0.42, g) + K.late * ss(0.28, 1, g);
// Side roots: [start on the main root, angle round it, full length].
const SIDE = Array.from({ length: 11 }, (_, k) => [0.14 + 0.115 * k + 0.05 * hash(k + 2), (k % 2 ? Math.PI : 0) + 1.5 * (hash(k * 3.3) - 0.5), (0.95 - 0.045 * k) * (0.8 + 0.35 * hash(k + 7))]);
const sideAt = (k, l, deep) => {
  const [s, a] = SIDE[k], p = rootAt(s), o = l * (1 - 0.2 * l), w = 0.035 * Math.sin(8 * l + k * 2) * Math.min(1, 4 * l);
  return [p[0] + Math.cos(a) * o, p[1] - 0.3 * l - 0.28 * l * l + w, p[2] + Math.sin(a) * o * deep + w];
};
const sideLength = (k, L) => SIDE[k][2] * ss(0.5, 1.75, L - SIDE[k][0]);

// deep = depth of the collar, late = how much the root still grows after the start, shoot = length from the collar to the seed leaves (bean) or the tip (pea), hook = length of the hook, bend = its turn, tip = length above the seed leaves;
// size, mid = half sizes and middle of the seed in its own frame, curve = how hollow, pole = direction in which the root leaves it.
const KIND = {
  bean: {
    // The hook is bent nearly right round before it meets the surface, so it breaks through first and the seed hangs below and behind it; the stem rises fast enough meanwhile that the seed does not sink.
    deep: 1.04, late: 1.16, shoot: g => 0.1 + 2.76 * ss(0.15, 0.8, g), hook: 0.81, bend: g => 1.92 + 1.33 * ss(0.34, 0.54, g) - 3.25 * ss(0.5, 0.9, g), tip: g => 0.05 + 0.75 * ss(0.62, 1, g),
    size: [0.6, 0.38, 0.3], mid: [0.4, 0.15], curve: 0.17, pole: [-0.62, -0.78], color: 0xd9b48c,
  },
  pea: {
    deep: 0.78, late: 1.4, shoot: g => 0.08 + 3.1 * ss(0.3, 1, g), hook: 0.5, bend: g => -2.7 * ss(0.3, 0.5, g) * (1 - ss(0.54, 0.78, g)), tip: () => 0,      // away from the seed, out of the split
    size: [0.43, 0.43, 0.42], mid: [0.27, 0.06], curve: 0, pole: [-0.75, -0.66], color: 0xc9c98a,
  },
};
// A point of the seed's surface from a direction: x along the seed, y away from its hollow side, z across the two halves.
const seedAt = (K, [x, y, z], out = 0) => { const [a, b, c] = K.size, f = 1 + 0.06 * (1 - x ** 4) * (K.curve ? 1 : 0); return [K.mid[0] + (a + out) * x, K.mid[1] + (b + out) * y * f + K.curve * (0.35 - x * x), (c + out) * z * f]; };

const PLANT = `void coat(vec3 p, vec2 flag) {
  if (flag.x < 0.5) {                                            // a tube: p.x = length above the collar, p.yz = place across it, flag.y = distance from the root tip
    float up = p.x, n = n3(vec3(p.yz * 56.0, up * 2.2)), m = n3(vec3(p.yz * 18.0, up * 14.0));
    gT = vec3(1.16, 1.1, 1.25) * (0.9 + 0.14 * n); gT = mix(gT, vec3(1.5, 1.25, 1.9), 0.55 * (1.0 - uGreen));
    vec3 root = vec3(0.9, 0.82, 0.64) * (0.86 + 0.1 * m + 0.08 * n); root = mix(root, vec3(0.86, 0.70, 0.42), 0.6 * (1.0 - smoothstep(0.02, 0.12, flag.y)) * step(up, 0.0));
    lay(root, 1.0 - smoothstep(uDeep - 0.53, uDeep + 0.27, up)); gBump = 0.003 * n + 0.002 * m;
  } else {                                                       // a leaf: p.x along the midrib 0..1, p.y across, flag.y = its youth
    float y = abs(p.y), q = (p.x - y * 0.75) * 8.0, f = abs(fract(q) - 0.5) * 2.0, w = 0.012 + 0.016 * (1.0 - p.x);
    float mid = 1.0 - smoothstep(w * 0.5, w * 1.6, y), side = smoothstep(0.82, 0.97, f) * (1.0 - smoothstep(0.25, 0.6, y) * 0.6), net = n3(vec3(p.xy * 34.0, 2.0));
    float back = gl_FrontFacing ? 0.0 : 1.0; float far = 1.0 - smoothstep(0.02, 0.06, fwidth(q)), dip = 0.4 * smoothstep(0.6, 1.0, f) * (1.0 - smoothstep(0.25, 0.6, y) * 0.6) * far; side *= far; gTurn = 2.5 * back;      // side veins lie in wide soft dips and fade before they get thinner than a pixel, else they sparkle; the underside is lit as if turned to the viewer, because the lamps sit above
    gT = vec3(0.78, 0.88, 0.75) * (0.84 + 0.2 * net + 0.16 * n3(vec3(p.xy * 5.0, 1.0))); gT = mix(gT, vec3(1.1, 1.12, 1.3), 0.35 * flag.y); gT = mix(gT, vec3(2.0, 1.8, 1.9) * (0.9 + 0.2 * net), 0.8 * back);      // light shines through: the underside is not dark
    gT = mix(gT, vec3(1.35, 1.25, 1.5), max(0.6 * mid, 0.16 * side)); gBump = (0.007 * (1.0 - dip) * smoothstep(0.0, 0.08, y) + 0.003 * net) * (1.0 - 2.0 * back);
  }
}`;
// Bean: mottled, with the pale oval hilum in a dark ring on the hollow side. Pea: plain, small dark hilum. flag.x = 1 near the torn edge.
const SHELL = { bean: `void coat(vec3 p, vec2 flag) {
  float a = n3(p * vec3(6.0, 9.0, 9.0) + 2.0 * n3(p * 4.0)), b = n3(p * vec3(17.0, 24.0, 24.0)), m = smoothstep(0.5, 0.62, a + 0.25 * (b - 0.5));
  gT = vec3(0.95 + 0.1 * b); lay(vec3(0.33, 0.10, 0.05) * (0.8 + 0.4 * b), 0.85 * m);
  float h = length((p.xz - vec2(0.2, 0.0)) / vec2(0.13, 0.06)), low = 1.0 - smoothstep(-0.12, -0.02, p.y);
  lay(vec3(0.16, 0.06, 0.03), low * (1.0 - smoothstep(1.2, 1.5, h))); lay(vec3(0.9, 0.84, 0.72), low * (1.0 - smoothstep(0.75, 0.95, h)));
  if (!gl_FrontFacing) lay(vec3(0.78, 0.62, 0.44) * (0.85 + 0.2 * b), 0.9); gWet = 0.35 * (1.0 - flag.x); gBump = 0.004 * n3(p * 30.0) * flag.x;
}`, pea: `void coat(vec3 p, vec2 flag) {
  float b = n3(p * 16.0), c = n3(p * 5.0); gT = vec3(0.86 + 0.16 * b + 0.12 * c); float h = length((p.xz - vec2(0.12, 0.0)) / vec2(0.075, 0.035)), low = 1.0 - smoothstep(-0.25, -0.15, p.y);
  lay(vec3(0.2, 0.14, 0.07), low * (1.0 - smoothstep(0.8, 1.1, h))); if (!gl_FrontFacing) lay(vec3(0.8, 0.76, 0.55), 0.8); gBump = 0.006 * c + 0.004 * n3(p * 30.0) * flag.x;
}` };
const MEAT = `void coat(vec3 p, vec2 flag) { float n = n3(p * 7.0), m = n3(p * 30.0); gT = vec3(0.92 + 0.1 * n + 0.05 * m); lay(vec3(0.50, 0.60, 0.22) * (0.85 + 0.25 * n), uTurn * (0.35 + 0.3 * n)); gBump = 0.006 * n; }`;

// A sheet of (n + 1) x (m + 1) points that is moved every frame: at(u, v) -> place; flag(u, v) -> [aC, aS], the place and flags for the paint.
function grid(n, m, flip) {
  const idx = [], k = (n + 1) * (m + 1), geo = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(...(flip ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, b, b + 1, a + 1])); }
  for (const name of ['position', 'aC', 'aS']) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * k), 3));
  geo.setIndex(idx);
  return { geo, set(at, flag) {
    const { position: p, aC, aS } = geo.attributes; let o = 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++, o++) { p.setXYZ(o, ...at(i / n, j / m)); const [c, s] = flag(i / n, j / m); aC.setXYZ(o, ...c); aS.setXYZ(o, ...s); }
    p.needsUpdate = aC.needsUpdate = aS.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
  } };
}

// Leaf outlines, as the distance from the foot of the blade to its edge in direction a (0 = towards the tip); reach = largest a.
const HEART = { reach: Math.PI, edge: a => { const k = Math.abs(a); return 0.46 + 0.54 * Math.exp(-((k / 0.42) ** 1.35)) - 0.06 * Math.exp(-(((k - 0.95) / 0.4) ** 2)) - 0.3 * ss(2.5, 3.14, k); } };
const OVAL = { reach: 1.5, edge: a => { const c = Math.cos(a), s = Math.sin(a), b = 0.31; return c * b * b / (b * b * c * c + 0.25 * s * s); } };
const CLASP = { reach: 2.5, edge: a => (0.3 + 0.7 * Math.exp(-((Math.abs(a) / 0.6) ** 2))) * (1 - 0.6 * ss(1.7, 2.5, Math.abs(a))) };

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, pea = params.kind === 'pea', K = KIND[params.kind], soil = !!params.soil;
  const group = new THREE.Group(), shoot = new THREE.Group(), node = new THREE.Group(), root = new THREE.Group();
  const green = { uGreen: { value: 1 }, uDeep: { value: K.deep } }, turn = { uTurn: { value: 0 } };
  const lit = (color, rough, rim, key, paint, uniforms, both) => { const m = keep(bumpy(ctx.mat.solid(color, { rough, rim, emissive: both ? 0 : 0.16 }), key, paint, uniforms)); if (both) m.side = THREE.DoubleSide; return m; };
  const plant = lit(ctx.color(params.color), 0.5, 0.1, 'sprout-plant', PLANT, green, true);
  const shell = lit(K.color, 0.5, 0.12, 'sprout-shell-' + params.kind, SHELL[params.kind], {}, true), meat = lit(pea ? 0xd2cf7e : 0xf0e2b4, 0.55, 0.15, 'sprout-meat', MEAT, turn);
  const white = keep(painted(ctx.mat.solid(0xf4ecd8, { rough: 0.5, rim: 0.25 }), 'sprout-hair', 'void coat(vec3 p, vec2 flag) {}'));
  const add = (geo, mat, parent, name) => { const m = new THREE.Mesh(keep(geo), mat); m.name = name; parent.add(m); return m; };
  const paintTube = (s, at) => {                                   // at(u, cos, sin) -> aC
    const uv = s.geo.attributes.uv, n = uv.count, c = new Float32Array(3 * n), f = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) { const a = uv.getY(i) * TAU; c.set(at(uv.getX(i), 0.05 * Math.cos(a), 0.05 * Math.sin(a)), 3 * i); f[3 * i] = f[3 * i + 2] = 1; }
    s.geo.setAttribute('aC', new THREE.BufferAttribute(c, 3)); s.geo.setAttribute('aS', new THREE.BufferAttribute(f, 3)); return s;
  };
  if (soil) group.add(soilBlock(ctx, keep, { w: 3.1, h: 3.25, d: 1.5, dent: pea ? [-0.02, -0.72, 0.62, 0.42] : null, stones: [[-1.15, -0.62, 0.15], [1.34, -1.42, 0.16], [-0.95, -2.55, 0.23], [0.85, -2.72, 0.14], [1.28, -2.2, 0.1], [-1.3, -1.75, 0.12], [0.62, -0.28, 0.07], [-0.5, -0.3, 0.06]] }));
  group.add(root, shoot); root.position.set(0, -K.deep,soil ? 0.06 : 0); shoot.position.copy(root.position); shoot.add(node);

  // The tube from the root tip (u = 0) through the collar to the shoot tip (u = 1).
  const axis = paintTube(sweep(THREE, NR + NS, RAD, () => 0.05, true), () => [0, 0, 0]), skin = add(axis.geo, plant, root, 'skin');
  const sides = SIDE.map(() => paintTube(sweep(THREE, 14, 5, () => 0.02, true), (u, c, d) => [-1 - 0.6 * u, c, d])); for (const s of sides) add(s.geo, plant, root, 'side root');

  // Root hairs: thin bent cones, [host (-1 = main root), place on it, angle, length, bend].
  const hairs = []; for (let k = 0; k < 290; k++) hairs.push([-1, 0.12 + 2 * (k + hash(k)) / 290, k * 2.4 + hash(k + 5), 0.11 + 0.13 * hash(k + 1), 2.4 * (hash(k + 9) - 0.5)]);
  for (let k = 0; k < 110; k++) hairs.push([k % 11, 0.12 + 0.75 * hash(k + 31), k * 2.4, 0.06 + 0.06 * hash(k + 1), hash(k + 9) - 0.5]);
  const fur = new THREE.BufferGeometry(), hp = new Float32Array(hairs.length * 21), hn = new Float32Array(hairs.length * 21), hi = [];
  hairs.forEach((_, k) => { const o = 7 * k; for (let j = 0; j < 3; j++) { const n = (j + 1) % 3; hi.push(o + j, o + n, o + 3 + j, o + n, o + 3 + n, o + 3 + j, o + 3 + j, o + 3 + n, o + 6); } });
  for (const [n, a] of [['position', hp], ['normal', hn], ['aC', new Float32Array(hp.length)], ['aS', new Float32Array(hp.length).fill(1)]]) fur.setAttribute(n, new THREE.BufferAttribute(a, 3));
  fur.setIndex(hi); add(fur, white, root, 'root hairs');

  // The seed: two seed leaves with a flat inner face, and a coat in two halves whose opening starts where the root comes out.
  const halves = [1, -1].map(q => {
    const h = new THREE.Group(); node.add(h);
    const leaf = grid(16, 18, q > 0), at = (u, v) => { const a = Math.PI * u, b = TAU * v, d = [-Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)], p = seedAt(K, d); return [p[0], p[1], q * (d[2] > 0 ? p[2] + 0.008 : 0.008 + 0.035 * (1 - d[0] ** 2 - d[1] ** 2))]; };
    leaf.set(at, (u, v) => [at(u, v), [1, 0, 0]]); add(leaf.geo, meat, h, 'seed leaf');
    const coat = grid(10, 16, q < 0); add(coat.geo, shell, h, 'seed coat'); return { h, q, coat };
  });

  // Leaves and their stalks. Every blade is a fan round the foot of its midrib.
  const blade = (shape, rows = 5, cols = 22) => { const s = grid(rows, cols); s.shape = shape; add(s.geo, plant, shoot, 'leaf'); return s; };
  const stalk = (n = 8) => { const s = paintTube(sweep(THREE, n, 6, () => 0.02, true), (u, c, d) => [1.2 + 0.5 * u, c, d]); add(s.geo, plant, shoot, 'leaf stalk'); return s; };
  const V = (...a) => new THREE.Vector3(...a), P = V(), M = V();
  // from = foot, out = direction of the midrib, up = its upper side; fold 1 = closed like a book; droop bends the tip down.
  function lay(b, from, out, up, size, fold, droop, young, seed) {
    const X = out.clone().normalize(), Y = V().crossVectors(up, X).normalize(), Z = V().crossVectors(X, Y), { edge, reach } = b.shape, c = Math.cos(1.5 * fold), s = Math.sin(1.5 * fold);
    const flat = (u, v) => { const w = 2 * v - 1, a = Math.sign(w) * Math.abs(w) ** 1.6 * reach, r = u * edge(a); return [r * Math.cos(a), r * Math.sin(a)]; };      // more points near the tip, where the edge is sharpest
    b.set((u, v) => {
      const [x, y] = flat(u, v), k = Math.abs(y), wave = (1 - fold) * (u * u * 0.035 * Math.sin(9 * x + 5 * Math.sign(y) + seed) + 0.22 * k - 0.55 * k * k), a = droop * x;
      const z = k * s + wave * c, w = Math.sign(y) * (k * c - wave * s), along = droop ? Math.sin(a) / droop : x, down = droop ? (1 - Math.cos(a)) / droop : 0;
      P.copy(from).addScaledVector(X, size * (along + z * Math.sin(a))).addScaledVector(Y, size * w).addScaledVector(Z, size * (z * Math.cos(a) - down)); return [P.x, P.y, P.z];
    }, (u, v) => [[...flat(u, v), seed], [1, 1, young]]);
  }
  const bend = (s, a, b, c, r0, r1) => s.set(u => { const k = 1 - u; return [0, 1, 2].map(q => k * k * a.getComponent(q) + 2 * u * k * b.getComponent(q) + u * u * c.getComponent(q)); }, u => mix(r0, r1, u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.8) / 0.2) ** 4)));
  const pair = pea ? [] : [1, -1].map(q => ({ q, b: blade(HEART, 7, 36), s: stalk() })), buds = [1, -1].map(q => [blade(pea ? OVAL : HEART, 4, 14), q]);
  const compound = pea ? [[0.6, 1], [0.84, -1]].map(([f, q], k) => ({ f, q, k, s: stalk(), leaflets: [1, -1].map(() => blade(OVAL)), stipules: [1, -1].map(() => blade(CLASP, 4, 16)), tendril: stalk(20) })) : [];
  const scales = pea ? [[0.3, -1], [0.46, 1]].map(([f, q]) => ({ f, q, b: blade(CLASP, 3, 12) })) : [];

  // Radius of the tube at s above the collar (below it s < 0): widest at the collar, a dome at both tips.
  const cap = (d, e) => (d < e ? Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2)) : 1);
  function radius(s, L, g, S, dome) {
    const young = 0.42 + 0.58 * ss(0.1, 0.5, g);
    if (s < 0) return young * mix(0.088, 0.042, clamp(-s / 2.1)) * mix(0.75, 1, ss(0, 0.9, L + s)) * cap(L + s, Math.min(0.11, L));
    return young * (pea ? mix(0.085, 0.04, Math.sqrt(s / S)) : mix(0.088, 0.066, s / S)) * cap(S - s, dome);
  }
  let was = null;
  function below(g) {                                              // root, hairs and coat: they depend on growth alone
    if (g === was) return; was = g;
    const L = rootLength(K, g), deep = soil ? 0.3 : 0.95;
    sides.forEach((s, k) => { const l = sideLength(k, L) + 0.002, r = Math.min(0.03, 0.15 * l); s.set(u => sideAt(k, l * u, deep), u => r * mix(1.05, 0.6, u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.85) / 0.15) ** 2))); });
    const p = V(), T = V(), A = V(), B = V(), out = V(), across = V(), front = V(0, 0, 1);
    hairs.forEach(([host, s, a, len, curl], k) => {
      const l = host < 0 ? s : s * SIDE[host][2], end = host < 0 ? L : sideLength(host, L), far = end - l, at = Math.min(l, end), on = x => (host < 0 ? rootAt(x) : sideAt(host, x, deep));
      const size = host < 0 ? len * ss(0.2, 0.6, far) * (1 - ss(1.35, 1.9, far)) : len * ss(0.08, 0.3, far) * (1 - 0.6 * ss(0.5, 0.9, far));
      p.fromArray(on(at)); T.fromArray(on(at + 0.01)).sub(p).normalize(); A.crossVectors(T, front).normalize(); B.crossVectors(T, A);
      out.copy(A).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); across.crossVectors(T, out);
      const r = (host < 0 ? radius(-at, L, g) : 0.02) * 0.8 * Math.min(1, size / 0.01), w = Math.min(0.0055, size * 0.1);
      for (let j = 0; j < 7; j++) {
        const h = j < 3 ? 0 : j < 6 ? 0.55 : 1, b = j % 3 * TAU / 3, o = 3 * (7 * k + j), t = j < 6 ? w * (1 - 0.4 * h) : 0, c = Math.cos(b), d = Math.sin(b);
        M.copy(p).addScaledVector(out, r + size * h).addScaledVector(T, size * 0.3 * curl * h * h + t * d).addScaledVector(across, size * 0.5 * curl * h * h + t * c);
        M.toArray(hp, o); hn[o] = across.x * c + T.x * d; hn[o + 1] = across.y * c + T.y * d; hn[o + 2] = across.z * c + T.z * d;
      }
    });
    fur.attributes.position.needsUpdate = fur.attributes.normal.needsUpdate = true; fur.computeBoundingBox(); fur.computeBoundingSphere();
    // The coat tears at the root's opening, first along the seam between the halves, then peels back (bean) or stays split round the seed leaves (pea).
    const tear = ss(0.05, 0.2, g), peel = ss(0.4, 0.86, g), [px, py] = K.pole, pl = Math.hypot(px, py), fat = mix(0.87, 1, ss(0.01, 0.12, g));
    for (const { q, coat, h } of halves) {
      h.scale.setScalar(fat);
      const from = v => { const seam = Math.exp(-((v / 0.13) ** 2)) + 0.8 * Math.exp(-(((1 - v) / 0.13) ** 2)), n = noise3(4, v * 7 + (q > 0 ? 0 : 9), 1, 0) - 0.5; return Math.min(3.1, tear * (0.2 + 0.55 * seam + 0.22 * n) + peel * (pea ? 0.5 + 0.9 * seam + 0.5 * n : 2.25 + 0.5 * n + (q > 0 ? 0 : 0.35))); };
      const dir = (u, v) => { const f = from(v), past = (Math.PI - f) * u, a = f + past, b = Math.PI * v, c = Math.cos(a), s = Math.sin(a), e = s * Math.cos(b); return [[(c * px - e * py) / pl, (c * py + e * px) / pl, q * s * Math.sin(b)], past]; };
      coat.set((u, v) => {
        const [d, past] = dir(u, v), p = seedAt(K, d, 0.014 + 0.05 * Math.min(1, tear * 0.5 + peel) * Math.exp(-past / 0.16) * (0.5 + noise3(2, v * 9, q + 1, 0)) + 0.02 * peel * noise3(6, d[0] * 6 + 9, d[1] * 6 + 9, d[2] * 6 + 9));
        p[2] += q * 0.004; return p;
      }, (u, v) => { const [d, past] = dir(u, v); return [seedAt(K, d), [1, tear * Math.exp(-past / 0.25), 0]]; });
    }
  }
  function pose(t, g) {
    below(g);
    const L = rootLength(K, g), H = K.shoot(g), S = H + K.tip(g), th = K.bend(g), hook = Math.min(K.hook, H), N = 150, air = ss(0.7, 0.95, g), wind = air * (0.045 * Math.sin(1.3 * t) + 0.02 * Math.sin(2.9 * t + 1));
    green.uGreen.value = ss(0.5, 0.85, g); turn.uTurn.value = pea ? 0 : ss(0.58, 0.95, g);
    const line = []; let x = 0, y = 0;
    for (let i = 0; i <= N; i++) {                                // walk up the shoot: [x, y, direction]; the hook is a turn spread over its last part
      const s = S * i / N, a = th * ss(H - hook, H, s) + 0.1 * Math.sin(1.5 * s) * ss(0, 0.8, s) * air + wind * Math.max(0, s - K.deep) / 2;
      line.push([x, y, a]); x += Math.sin(a) * S / N; y += Math.cos(a) * S / N;
    }
    const on = s => { const i = Math.min(N - 1e-6, Math.max(0, s / S * N)), k = Math.floor(i), f = i - k; return line[k].map((v, q) => mix(v, line[k + 1][q], f)); };
    const spin = pea ? YAW - 0.3 * ss(0.6, 0.98, g) :-ss(0.6, 0.98, g), cs = Math.cos(spin), sn = Math.sin(spin); shoot.rotation.y = spin;
    const ac = axis.geo.attributes.aC, as = axis.geo.attributes.aS, place = i => (i < NR ? -L * (1 - (i / NR) ** 1.6) : S * (1 - (1 - (i - NR) / NS) ** 1.15)), ring = u => place(Math.round(u * (NR + NS)));
    axis.set(u => { const s = ring(u); if (s < 0) return rootAt(-s); const [a, b] = on(s); return [a * cs, b, -a * sn]; }, u => radius(ring(u), L, g, S, Math.min(0.06, S / 3)));
    for (let i = 0, o = 0; i <= NR + NS; i++) for (let j = 0; j <= RAD; j++, o++) { const s = place(i), b = j / RAD * TAU; ac.setXYZ(o, s, 0.08 * Math.cos(b), 0.08 * Math.sin(b)); as.setXYZ(o, 1, 0, L + s); } ac.needsUpdate = as.needsUpdate = true;
    // The seed hangs at the end of the bean's hypocotyl, or stays at the pea's collar.
    const [nx, ny, na] = pea ? [0, 0, Math.PI / 2] : on(H); node.position.set(nx, ny, 0);
    node.rotation.set(pea ? 0 : -0.75 * (1 - ss(0.4, 0.68, g)), pea ? YAW - spin : 0, Math.PI / 2 - na, 'ZXY');      // turned a little, so that the root's opening and the torn seam face the viewer
    // The bean's seed leaves open away from the stem; the pea's part at the stem, as wide as the shoot is thick, and still touch at the far end.
    const part = ss(0.12, 0.34, g), open = pea ? -0.1 * part : 0.06 * ss(0.2, 0.4, g) + 1.02 * ss(0.66, 0.93, g);
    for (const { h, q } of halves) { h.rotation.y = -q * (open + 0.012 * air * Math.sin(1.7 * t + q)); h.position.z = q * (pea ? 0.085 * part : 0.035 * ss(0.2, 0.6, g)); }

    const at = s => { const [a, b, c] = on(s); return { p: V(a, b, 0), d: V(Math.sin(c), Math.cos(c), 0), n: V(Math.cos(c), -Math.sin(c), 0) }; }, W = V(0, 0, 1), flutter = k => air * 0.05 * Math.sin(1.9 * t + k), lit = V(-sn, 0, cs).multiplyScalar(0.75 * ss(0.75, 1, g));      // lit: open leaves turn their upper side a little to the front
    // The direction that leans a away from the shoot at f, to its side q, turned z round the shoot.
    const aim = (f, q, a, z = 0) => f.d.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.n, q * Math.sin(a) * Math.cos(z)).addScaledVector(W, q * Math.sin(a) * Math.sin(z)), up = Math.PI / 2, end = at(S - 0.02);
    if (!pea) {
      const grow = ss(0.6, 1, g), spread = ss(0.74, 1, g);
      for (const { q, b, s } of pair) {
        const a = 0.06 + 0.95 * spread + flutter(q), c = a + 0.5 * spread, z = -0.6, len = 0.02 + 0.5 * grow, out = aim(end, q, a, z), tip = end.p.clone().addScaledVector(out, len);      // z: round the stem, about across the seed leaves
        bend(s, end.p, end.p.clone().addScaledVector(aim(end, q, a * 0.5, z), len * 0.5), tip, mix(0.02, 0.04, grow), mix(0.012, 0.028, grow));
        lay(b, tip.addScaledVector(out, -0.02), aim(end, q, c, z), aim(end, q, c - up, z).add(lit), mix(0.1, 1.35, grow), 1 - 0.88 * spread, 0.6 * spread, 1 - spread, q + 3);
      }
      for (const [b, q] of buds) { const a = 0.12 + 0.2 * spread; lay(b, end.p, aim(end, q, a, 1.5), aim(end, q, a - up, 1.5), mix(0.05, 0.27, grow), 0.8, 0, 1, q); }
      return;
    }
    for (const { f, q, b } of scales) { const k = ss(0.35, 0.75, g), r = at(f * S); lay(b, r.p.clone().addScaledVector(r.n, q * 0.04 * k), aim(r, q, 0.35), aim(r, q, 0.35 - up), mix(0.03, 0.19, k), 0.35, 0, 0.6, q); }
    for (const { f, q, k, s, leaflets, stipules, tendril } of compound) {
      const grow = ss(0.5 + 0.08 * k, 0.94 + 0.06 * k, g), spread = ss(0.62 + 0.08 * k, 0.96 + 0.04 * k, g), r = at(f * S), a = 0.08 + 0.85 * spread + flutter(k), len = mix(0.03, 0.55 - 0.12 * k, grow), z = q > 0 ? 0.75 : 0.25, size = mix(0.06, 1.2 - 0.2 * k, grow);
      const out = aim(r, q, a, z), tip = r.p.clone().addScaledVector(out, len), top = aim(r, q, a - up, z), side = V().crossVectors(top, out).normalize();
      bend(s, r.p, r.p.clone().addScaledVector(aim(r, q, a * 0.6, z), len * 0.5), tip, mix(0.01, 0.03, grow), mix(0.008, 0.02, grow));
      leaflets.forEach((b, i) => { const e = i ? -1 : 1, o = out.clone().multiplyScalar(Math.cos(0.95 * spread)).addScaledVector(side, e * Math.sin(0.95 * spread)); lay(b, tip.clone().addScaledVector(out, -0.015), o, top.clone().add(lit), size, 0.95 - 0.85 * spread, 0.5 * spread, 0.8 - 0.8 * spread, k + e); });
      stipules.forEach((b, i) => { const e = i ? -1 : 1, o = aim(r, q, 0.3 + 0.5 * spread, z).addScaledVector(side, e * (0.15 + 0.6 * spread)).normalize(); lay(b, r.p.clone().addScaledVector(side, e * 0.035 * grow), o, top, size * 0.62, 0.5 - 0.4 * spread, 0.3 * spread, 0.6 - 0.5 * spread, e); });
      const tl = mix(0.02, 0.75 - 0.1 * k, grow), pts = [tip.clone()];     // the tendril: straight on, then a coil that tightens
      for (let i = 0, ang = 0; i < 20; i++) { ang += 0.1 * spread + 0.4 * spread * ss(6, 18, i); pts.push(pts[i].clone().addScaledVector(out, tl / 20 * Math.cos(ang)).addScaledVector(top, tl / 20 * Math.sin(ang)).addScaledVector(side, tl / 20 * 0.25)); }
      tendril.set(u => pts[Math.round(20 * u)].toArray(), u => mix(0.016, 0.007, u) * mix(0.4, 1, grow) * (u > 0.99 ? 0 : 1));
    }
    for (const [b, q] of buds) { const k = ss(0.4, 1, g), a = 0.1 + 0.2 * k; lay(b, end.p.clone().addScaledVector(end.d, -0.03), aim(end, q, a, 0.4), aim(end, q, a - up, 0.4), mix(0.05, 0.3, k), 0.75, 0, 1, q); }
  }
  const steps = []; for (let g = 0; g <= 40; g++) for (const t of g < 28 ? [0] : [1.1, 3.5, 0.4]) steps.push([t, g / 40]);
  const bounds = tightBounds(group, s => pose(...(s || [0, 1])), steps, 0.03); if (soil) bounds.min.y = -3.25;
  return {
    object: group, bounds, setColor(h) { ctx.mat.setColor(skin, h); },
    setGlow(v) { ctx.mat.setGlow(group, 0.5 * v); },
    update(t, state) { pose(t, clamp(state?.params?.growth ?? params.growth ?? 1)); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
