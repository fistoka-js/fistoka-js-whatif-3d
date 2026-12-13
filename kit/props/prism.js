// Prop: prism. A polished glass prism on a stand that splits a white ray into its colours; or a lens that joins them again; or total reflection in a right-angled prism.
// Exports: meta, build(params, ctx), KINDS, layout(kind, angle). instance.rays() -> the legs of every colour, for the tests.
// Every colour is followed by Snell's law at every face, see lib/optics.js. Glass: spectrum and rejoin Schott N-SF11 (heavy flint), the right-angled prism and the lens
// Schott N-BK7; refractiveindex.info. The index difference between the colours is drawn 2 x the real one (fan 20 instead of 9 degrees wide).
// Joining: the lens brings the parted colours together at one place, and there they are white again: Newton, Opticks, book 1, part 2, prop. XI (Project Gutenberg 33504).
// A second, inverted prism only makes the colours parallel again, side by side, so it is not offered.
// turn_90 one total reflection, as in a periscope (Wikipedia "Periscope"); turn_180 two, in and out through the long face, as in binoculars (Wikipedia "Porro prism").
// By eye: sizes, stand, how wide the ray is, the light on the board lying as a band (a ray from an upright slit), how fast the light runs.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { glass, ND, WAVES, trace, line, Light, glassMat, lensGlass, sameDepth } from './lib/optics.js';

export const meta = {
  name: 'prism',
  summary: 'A glass prism splitting a white ray into the rainbow, joining it back to white, or reflecting light inside.',
  notes: 'Light comes from the left; colour spread drawn 2x real. Background is not bent by the glass.',
  tags: ['science', 'light', 'glass', 'optics', 'rainbow'],
  floats: false,
  params: {
    color: { type: 'color', default: '#e6f7f3', doc: 'tint of the glass' },
    kind: { type: 'enum', values: ['spectrum', 'rejoin', 'turn_90', 'turn_180'], default: 'spectrum', doc: 'rejoin = a lens makes white again; turn_90 = periscope mirror, turn_180 = as in binoculars' },
  },
  animatable: {
    progress: { min: 0, max: 1, default: 1, doc: 'how far the light has come' },
    angle: { min: -12, max: 25, default: 0, doc: 'turns the prism (not rejoin); spectrum: from about 4 violet starts to be reflected inside, from 22 all light is reflected inside; turn kinds: above 5 light leaks out (turn_180 also below -5)' },
  },
};

const RAD = Math.PI / 180, DEPTH = 0.8, BOARD = 0.06, rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
const around = (r, degs) => degs.map(a => [r * Math.cos(a * RAD), r * Math.sin(a * RAD)]);
// Corners counter-clockwise round the middle of the prism, at angle 0. in: direction of the incoming ray, aim: a point it passes; box: x0, x1 where rays end; y: height of the middle.
// Equilateral, side 1: the ray meets the upper left face at 70 degrees from its normal, rising by 15 degrees.
const RISE = 15, TURN = 180 + RISE - 70, side = around(1 / Math.sqrt(3), [TURN - 60, TURN + 60, TURN + 180]), KX = [-0.95, 1.3];
export const KINDS = {
  spectrum: { corners: side, dir: [Math.cos(RISE * RAD), Math.sin(RISE * RAD)], aim: around(0.2887, [TURN])[0], y: 1.02, box: KX, glass: 'SF11', turn: 1 },
  rejoin: { corners: side, dir: [Math.cos(RISE * RAD), Math.sin(RISE * RAD)], aim: around(0.2887, [TURN])[0], y: 1.575, box: KX, glass: 'SF11', turn: 0, lens: { R: 0.4, h: 0.26, edge: 0.03, away: 0.6 } },
  turn_90: { corners: [[-0.42, 0.42], [-0.42, -0.42], [0.42, -0.42]], dir: [1, 0], aim: [0, 0.02], y: 1.3, box: KX, glass: 'BK7', turn: -1 },
  turn_180: { corners: [[-0.3, 0.6], [-0.3, -0.6], [0.3, 0]], dir: [1, 0], aim: [0, 0.27], y: 1.2, box: KX, glass: 'BK7', turn: -1 },
};

// Where the lens of rejoin stands: on the middle of the fan, facing it.
export function layout(kind, angle = 0) {
  const K = KINDS[kind], corners = K.corners.map(p => rot(p, K.turn * angle * RAD)), body = { n: glass[K.glass], faces: corners.map((p, i) => line(p, corners[(i + 1) % 3])) };
  const s = (K.aim[0] - K.box[0]) / K.dir[0], from = [K.box[0], K.aim[1] - s * K.dir[1]];
  // a ray in the air ends on the board, or fades out at the sides and at the top
  const end = (p, d) => { const t = Math.min(d[0] > 0 ? (K.box[1] - p[0]) / d[0] : d[0] < 0 ? (K.box[0] - p[0]) / d[0] : Infinity, d[1] > 0 ? (0.75 - p[1]) / d[1] : Infinity), c = d[1] < 0 ? (BOARD - K.y - p[1]) / d[1] : Infinity; return { t: Math.min(t, c), card: c <= t }; };
  const out = { K, corners, body, from, end, bodies: [body] };
  if (K.lens) {
    const last = nm => { const l = trace([body], from, K.dir, nm, end); return l[l.length - 1]; }, a = last(WAVES[0]), b = last(WAVES[WAVES.length - 1]);
    let d = [a.d[0] + b.d[0], a.d[1] + b.d[1]]; const l = Math.hypot(...d); d = [d[0] / l, d[1] / l];
    const m = [(a.a[0] + b.a[0]) / 2, (a.a[1] + b.a[1]) / 2]; out.lens = { at: [m[0] + d[0] * K.lens.away, m[1] + d[1] * K.lens.away], d };
  }
  return out;
}

// The prism: flat polished faces exactly where the rays turn, the edges ground off a little (aE = 1: they catch the light).
function prismGeometry(corners) {
  const cut = 0.022, b = 0.012, flat = [];
  corners.forEach((p, i) => { for (const q of [corners[(i + 2) % 3], corners[(i + 1) % 3]]) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); flat.push([p[0] + (q[0] - p[0]) * cut / l, p[1] + (q[1] - p[1]) * cut / l]); } });
  const H = DEPTH / 2, pos = [], nor = [], aE = [], k = 1 - b / 0.28, ring = (z, s) => flat.map(p => [p[0] * s, p[1] * s, z]), A = new THREE.Vector3(), B = new THREE.Vector3(), O = new THREE.Vector3();
  const face = (pts, e) => { O.set(...pts[0]); A.set(...pts[1]).sub(O); B.set(...pts[2]).sub(O); const m = A.clone().cross(B).normalize(); for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { pos.push(...p); nor.push(m.x, m.y, m.z); aE.push(e); } };
  const r = [ring(H, k), ring(H - b, 1), ring(-H + b, 1), ring(-H, k)];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const q = (i + 1) % 6; face([r[j][i], r[j + 1][i], r[j + 1][q], r[j][q]], j === 1 && i % 2 ? 0 : 1); }
  face(r[0], 0); face([...r[3]].reverse(), 0);
  const g = new THREE.BufferGeometry(); for (const [n, a, w] of [['position', pos, 3], ['normal', nor, 3], ['aE', aE, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, w)); return g;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, L0 = layout(params.kind), K = L0.K, C = new THREE.Vector3(0, K.y, 0), object = new THREE.Group(), body = new THREE.Group();
  object.add(body); body.rotation.y = -0.35;
  const tint = { color: { value: new THREE.Color(ctx.color(params.color)) }, glow: { value: 0 } }, geo = keep(prismGeometry(K.corners)), n = L0.body.n;
  const planes = [...L0.body.faces.map(f => { const m = f.normal(); return new THREE.Vector4(m[0], m[1], 0, m[0] * f.a[0] + m[1] * f.a[1]); }), new THREE.Vector4(0, 0, 1, DEPTH / 2), new THREE.Vector4(0, 0, -1, DEPTH / 2)];
  const face = f => { const m = new THREE.Mesh(geo, keep(glassMat({ n: n(ND), planes, far: f, tint }))); m.name = f ? 'glass far' : 'glass'; return m; };
  let light, lens = null; const far = face(true), middle = () => { light = new Light(WAVES.length * 14, 0.034); made.push(...light.parts); };   // made in the order they are drawn
  if (!K.lens) middle(); else { lens = lensGlass({ ...K.lens, n: glass.BK7, tint, middle }); lens.shape(K.lens.R); made.push(...lens.parts); L0.bodies.push(lens.body(L0.lens.at, L0.lens.d)); }
  const near = face(false);
  const seen = [far, ...(lens ? [lens.far] : []), ...light.meshes, ...(lens ? [lens.near] : []), near]; sameDepth(seen, C);

  // stand: white board, post behind, a round plate that holds the prism at its back
  const metal = keep(ctx.mat.solid(0x30363d, { rough: 0.35, metal: 0.5, rim: 0.2, main: false })), paper = keep(ctx.mat.solid(0xd9d9d4, { rough: 0.9, rim: 0, main: false })), stand = new THREE.Group();
  const rod = (a, b, r, R = r) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), m = new THREE.Mesh(keep(new THREE.CylinderGeometry(R, r, d.length(), 28)), metal); m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.name = 'stand'; stand.add(m); return m; };
  const s = new THREE.Shape(), [x0, x1, z, r] = [K.box[0], K.box[1], 0.62, 0.06], bv = 0.01;
  s.absarc(x1 - r, z - r, r - bv, 0, Math.PI / 2); s.absarc(x0 + r, z - r, r - bv, Math.PI / 2, Math.PI); s.absarc(x0 + r, r - z, r - bv, Math.PI, 1.5 * Math.PI); s.absarc(x1 - r, r - z, r - bv, 1.5 * Math.PI, 2 * Math.PI);
  const bg = keep(new THREE.ExtrudeGeometry(s, { depth: BOARD - 2 * bv, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: 8 })); bg.rotateX(-Math.PI / 2); bg.translate(0, bv, 0);
  const board = new THREE.Mesh(bg, paper); board.name = 'board'; const back = -DEPTH / 2, pz = back - 0.11;
  rod([0, BOARD, pz], [0, K.y + 0.07, pz], 0.028); rod([0, BOARD, pz], [0, BOARD + 0.03, pz], 0.075, 0.06); rod([0, K.y, pz - 0.05], [0, K.y, back - 0.03], 0.045); rod([0, K.y, back - 0.035], [0, K.y, back], 0.09, 0.09);
  if (lens) {
    const P = L0.lens, at = [P.at[0], P.at[1] + K.y, 0], h = K.lens.h, ring = new THREE.Mesh(keep(new THREE.LatheGeometry([[h + 0.002, -0.025], [h + 0.028, -0.025], [h + 0.032, 0], [h + 0.028, 0.025], [h + 0.002, 0.025], [h + 0.002, -0.025]].map(p => new THREE.Vector2(...p)), 48)), metal);
    ring.position.set(...at); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...P.d, 0)); ring.name = 'stand'; stand.add(ring);
    rod([at[0], at[1], -h - 0.02], [at[0], at[1], pz], 0.018); rod([at[0] + 0.02, at[1], pz], [0, at[1], pz], 0.018); rod([0, at[1] - 0.045, pz], [0, at[1] + 0.045, pz], 0.045);
    lens.place(new THREE.Matrix4().makeRotationZ(Math.atan2(P.d[1], P.d[0])).setPosition(P.at[0], P.at[1], 0));
  }
  body.add(board, stand, ...seen);

  let turned = NaN, legs = [], longest = 0;
  const turn = a => {
    if (K.turn === 0) a = 0; if (a === turned) return; turned = a; const L = a ? layout(params.kind, a) : L0;
    legs = WAVES.map(w => trace(L.bodies, L.from, K.dir, w, L.end)); for (const m of [far, near]) m.rotation.z = K.turn * a * RAD;
    light.white(legs, { z0: -0.17, z1: 0.17 });
  };
  const pose = (t, p, a) => { turn(Math.min(meta.animatable.angle.max, Math.max(meta.animatable.angle.min, a))); light.uniforms.uFront.value = p * (longest + 0.2); light.uniforms.uT.value = t; light.meshes.forEach(m => { m.visible = p > 0.001; }); };
  const A = meta.animatable, steps = [...Array.from({ length: K.turn ? 38 : 0 }, (_, i) => i - 12), 0];
  // one length for all angles, or the front of the light would jump while the prism turns
  for (const a of steps) { turn(a); for (const l of legs.flat()) longest = Math.max(longest, l.s1); }
  const bounds = tightBounds(object, a => pose(0, 1, a), steps); pose(0, 1, A.angle.default);
  return {
    object, bounds, rays: () => legs,
    setColor(h) { tint.color.value.setHex(h); },
    setGlow(g) { tint.glow.value = g; light.uniforms.uGain.value = 1 + 0.4 * g; },
    update(t, state) { pose(t, state?.params?.progress ?? A.progress.default, state?.params?.angle ?? A.angle.default); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
