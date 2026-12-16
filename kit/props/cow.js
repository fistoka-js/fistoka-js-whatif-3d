// Prop: cow. A chunky, toy-like dairy cow standing on all four legs; the head can lower to graze and the tail swishes.
// Exports: meta, build(params, ctx). Faces +x, about 1.9 units high (horns excluded). Everything that moves is a pure function of t.
// Sources opened: none (no files or web pages read for this prop). All sizes, colours and the patch pattern are by eye, stylised:
//   legs are straight tubes, the body is a blend of three egg shapes, the head is one egg plus a pink muzzle. Not an anatomy model.
// What moves: "graze" tips the head and neck down about the shoulder (0 = head up, 1 = nose near the ground, with a small chewing
//   nod); "swish" swings the tail side to side (0 = hangs still, 1 = a wide swish, about 1.33 s per swing, the lower half lags).
//   Always on at any setting: tiny head nod and ear flicks. The legs and body never move: it does not walk.
// Colour: the coat is painted into vertex colours at build time, so "color" cannot change during a shot.

import * as THREE from 'three';
import { noise3, smoothstep } from './lib/noise.js';

export const meta = {
  name: 'cow',
  summary: 'A cow standing in a field. Animate "graze" (head down to eat) and "swish" (tail swing). It stays put.',
  notes: 'Faces +x (rotate it to turn it). Does not walk or moo. The patch pattern differs for each prop id, but is fixed for the whole show.',
  tags: ['animal', 'everyday', 'nature'],
  floats: false,
  params: {
    color: { type: 'color', default: '#1f1b1a', doc: 'colour of the patches (coat "patched") or of the whole coat (coat "solid")' },
    coat: { type: 'enum', values: ['patched', 'solid'], default: 'patched', doc: 'patched = white with big patches (dairy cow); solid = one colour all over, lighter belly and legs' },
    horns: { type: 'bool', default: false, doc: 'short horns' },
  },
  animatable: {
    graze: { min: 0, max: 1, default: 0, doc: 'head position: 0 = head up looking ahead, 1 = head down, nose by the grass, chewing' },
    swish: { min: 0, max: 1, default: 0.5, doc: 'tail swing: 0 = hangs still, 1 = wide side-to-side swish' },
  },
};

const PINK = 0xe9a3a0, DARK = 0x2a2220, HORN = 0xe8dcc0, WHITE = new THREE.Color(0xf4efe6);
const PIVOT = [0.9, 1.2, 0];                  // the shoulder: the head group turns about this point
const TAIL_AT = [-1.07, 1.32, 0];
const GRAZE_MAX = 0.82;                       // radians below the standing angle; the tests check the nose stays above the floor
const W_TAIL = Math.PI * 2 * 0.75;            // 9 swings in 12 s

export function build(params, ctx) {
  const geos = [], mats = [], group = new THREE.Group();
  const seed = Math.floor(ctx.rng() * 900) + 1;
  const col = new THREE.Color(ctx.color(params.color)), solidCoat = params.coat === 'solid';
  const belly = col.clone().lerp(new THREE.Color(0xf0e4cf), 0.55);
  const coat = ctx.mat.solid(0xffffff, { rough: 0.8, rim: 0.2, main: false }); coat.vertexColors = true; mats.push(coat);
  const flat = (c, o = {}) => { const m = ctx.mat.solid(c, { rough: 0.6, main: false, ...o }); mats.push(m); return m; };

  // Coat colour at a point in cow space: the same function for every part, so patches run across joins.
  const paint = (x, y, z) => {
    if (solidCoat) return col.clone().lerp(belly, smoothstep(0.7, 0.35, y) * 0.9);
    const n = 0.7 * noise3(seed, x * 1.5, y * 1.5, z * 1.5) + 0.3 * noise3(seed + 7, x * 3.1, y * 3.1, z * 3.1);
    const k = smoothstep(0.5, 0.56, n) * smoothstep(0.42, 0.55, y);   // no patches on the lower legs: white socks
    return WHITE.clone().lerp(col, k);
  };
  // Bake a transformed copy of a unit shape into cow space, paint it, then move it so `pivot` is its origin.
  const piece = (g, pos, scale, rot, parent, pivot, paintFn, material) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    g.applyMatrix4(m);
    if (paintFn) {
      const P = g.attributes.position, C = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const c = paintFn(P.getX(i), P.getY(i), P.getZ(i)); C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    }
    g.translate(-pivot[0], -pivot[1], -pivot[2]); g.computeVertexNormals(); geos.push(g);
    const o = new THREE.Mesh(g, material); parent.add(o); return o;
  };
  const ball = (w, h) => new THREE.SphereGeometry(1, w, h), tube = (r0, r1, h, s = 14) => new THREE.CylinderGeometry(r1, r0, h, s, 1);
  const O = [0, 0, 0], Z = [0, 0, 0];

  // Body: barrel, rump and chest blended. Legs: a thick tube, hoof, and for the hind legs a rounded thigh.
  piece(ball(36, 24), [0, 1.0, 0], [1.1, 0.56, 0.5], Z, group, O, paint, coat);
  piece(ball(30, 20), [-0.72, 1.03, 0], [0.45, 0.5, 0.46], Z, group, O, paint, coat);
  piece(ball(30, 20), [0.68, 1.02, 0], [0.45, 0.55, 0.47], Z, group, O, paint, coat);
  piece(ball(16, 12), [-0.5, 0.56, 0], [0.22, 0.15, 0.2], Z, group, O, null, flat(PINK));                  // udder
  const hoofMat = flat(DARK, { rough: 0.5 });
  for (const [x, zs] of [[0.64, 1], [0.64, -1], [-0.68, 1], [-0.68, -1]]) {
    const z = 0.27 * zs, hind = x < 0;
    piece(tube(0.115, 0.17, 0.95), [x, 0.5, z], [1, 1, 1], Z, group, O, paint, coat);
    piece(tube(0.135, 0.12, 0.12), [x, 0.06, z], [1, 1, 1], Z, group, O, null, hoofMat);
    if (hind) piece(ball(20, 14), [x - 0.05, 0.85, z * 1.12], [0.3, 0.38, 0.2], Z, group, O, paint, coat);
  }

  // Head group: neck, head, muzzle, eyes, ears, optional horns. Pivot = the shoulder.
  const head = new THREE.Group(); head.position.set(...PIVOT); group.add(head);
  piece(ball(24, 16), [1.2, 1.2, 0], [0.45, 0.34, 0.31], [0, 0, -0.1], head, PIVOT, paint, coat);               // neck
  piece(ball(26, 18), [1.74, 1.08, 0], [0.36, 0.26, 0.23], [0, 0, -0.5], head, PIVOT, paint, coat);              // head
  piece(ball(20, 14), [2.03, 0.94, 0], [0.17, 0.15, 0.18], [0, 0, -0.5], head, PIVOT, null, flat(PINK));        // muzzle
  const nose = flat(DARK, { rough: 0.9 }), eye = flat(0x0e0b0a, { rough: 0.2 });
  for (const s of [1, -1]) {
    piece(ball(8, 6), [2.14, 0.98, 0.08 * s], [0.025, 0.025, 0.025], Z, head, PIVOT, null, nose);              // nostrils
    piece(ball(10, 8), [1.8, 1.2, 0.18 * s], [0.045, 0.05, 0.045], Z, head, PIVOT, null, eye);                // eyes
  }
  const ears = [1, -1].map(s => {
    const e = new THREE.Group(), at = [1.55, 1.2, 0.23 * s]; e.position.set(at[0] - PIVOT[0], at[1] - PIVOT[1], at[2]); head.add(e);
    piece(ball(12, 8), [1.57, 1.2, 0.33 * s], [0.09, 0.05, 0.15], [0.3 * s, 0, 0], e, at, paint, coat);
    return { e, s };
  });
  if (params.horns) for (const s of [1, -1]) {
    piece(new THREE.ConeGeometry(0.045, 0.3, 10), [1.62, 1.42, 0.14 * s], [1, 1, 1], [0.7 * s, 0, 0.2], head, PIVOT, null, flat(HORN, { rough: 0.45 }));
  }

  // Tail: two joints so the lower half can lag the upper half. Thin tubes with a tuft of the patch colour at the tip.
  const tail = new THREE.Group(); tail.position.set(...TAIL_AT); group.add(tail);
  piece(tube(0.03, 0.04, 0.5, 8), [-1.07, 1.07, 0], [1, 1, 1], Z, tail, TAIL_AT, paint, coat);
  const tail2 = new THREE.Group(); tail2.position.set(0, -0.5, 0); tail.add(tail2);
  const j2 = [TAIL_AT[0], TAIL_AT[1] - 0.5, 0];
  piece(tube(0.022, 0.03, 0.46, 8), [-1.07, 0.6, 0], [1, 1, 1], Z, tail2, j2, paint, coat);
  piece(ball(12, 10), [-1.07, 0.3, 0], [0.065, 0.16, 0.065], Z, tail2, j2, null, flat(solidCoat ? col : DARK, { rough: 0.9 }));

  function update(t, state) {
    const p = state.params || {}, g = Math.min(1, Math.max(0, p.graze ?? 0)), sw = Math.min(1, Math.max(0, p.swish ?? 0.5));
    const nibble = Math.sin(Math.PI * 2 * 1.5 * t) * 0.045 * g, nod = Math.sin(Math.PI * 2 * 0.25 * t) * 0.02 * (1 - g);
    head.rotation.z = 0.14 - (GRAZE_MAX + 0.14) * g + nibble + nod;     // 0.14 = head carried a little high when not grazing
    for (const { e, s } of ears) e.rotation.x = s * 0.18 * Math.max(0, Math.sin(Math.PI * 2 * (0.5 * t + 0.25 * (s + 1)))) ** 6 + 0.04 * s;
    const ph = Math.sin(W_TAIL * t);
    tail.rotation.x = 0.35 * sw * ph + 0.02 * Math.sin(Math.PI * 2 * 0.25 * t);
    tail.rotation.z = 0.08 + 0.06 * sw * Math.cos(W_TAIL * t);
    tail2.rotation.x = 0.5 * sw * Math.sin(W_TAIL * t - 1.0);
  }
  update(0, { params: { graze: 0, swish: 0.5 } });
  // One fixed box over every pose, so the prop never changes size while it moves.
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  const grab = o => { if (o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); box.union(tmp); } o.children.forEach(grab); };
  for (const graze of [0, 0.5, 1]) for (const swish of [0, 1]) for (const t of [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1, 1.17, 1.33]) {
    update(t, { params: { graze, swish } }); group.updateMatrixWorld(true); grab(group);
  }
  update(0, { params: { graze: 0, swish: 0.5 } }); group.updateMatrixWorld(true);
  return { object: group, update, bounds: box, dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); } };
}
