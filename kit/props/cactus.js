// Prop: cactus. A saguaro (trunk with up to 4 arms) or a round barrel cactus: pleated green body, tufts of spines, optional flowers.
// Exports: meta, build(params, ctx). Animate "water" (pleats swell when it drinks, fold deeper when dry) and "bloom" (flower buds open).
// Science: the pleats are an accordion: a cactus stores water in its stem, which swells and shrinks along the folds (Wikipedia "Saguaro").
// By eye: all sizes, the 10 pleats, the number of spines, arm positions (a real saguaro has 0 to 25 arms and 12 to 30 pleats).

import * as THREE from 'three';

export const meta = {
  name: 'cactus',
  summary: 'Pleated spiny desert cactus: saguaro with arms or round barrel, optional flowers. Animate water, bloom.',
  tags: ['nature', 'plants', 'desert', 'water'],
  floats: false,
  params: {
    color: { type: 'color', default: '#4b8f57', doc: 'body colour (blue-green)' },
    kind: { type: 'enum', values: ['saguaro', 'barrel'], default: 'saguaro', doc: 'tall saguaro column with arms, or a short round barrel cactus' },
    arms: { type: 'int', min: 0, max: 4, default: 2, doc: 'saguaro only: number of upturned arms (0 = a plain column); ignored for barrel' },
    flowers: { type: 'bool', default: false, doc: 'flowers on the top of the trunk and arm tips (barrel: a ring on top); they need "bloom" to open' },
    flower_color: { type: 'color', default: '#fff3dc', doc: 'petal colour (saguaro white; barrel flowers are often yellow)' },
  },
  animatable: {
    water: { min: 0, max: 1, default: 1, doc: 'how full of water (1 = plump, shallow pleats; 0 = shrunken, deep folds, about 30 percent thinner)' },
    bloom: { min: 0, max: 1, default: 1, doc: 'flowers (needs flowers: true; 0 = small closed buds, 1 = wide open); no effect without flowers' },
  },
  notes: 'Spines are short, pale and the same on every kind; the plant stands still (only the flowers sway very slightly). Arms 1 and 2 point left and right in the front view, arms 3 and 4 point toward and away from the camera; rotate the prop to turn them. It cannot show a cut-open stem, roots or the inside.',
};

const TAU = Math.PI * 2, SMOOTH = x => x * x * (3 - 2 * x);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// A pleated tube along a flat path. prof = [[s, radius], ...] (s = distance along the path); ring i has centre C[i], in-plane normal N[i], tangent T[i].
function makeTube(path, prof, ribs, per) {
  const B = path.bin, A = ribs * per, M = prof.length, C = [], N = [], T = [];
  for (const [s] of prof) { const p = path.at(s); C.push(p.c); T.push(p.t); N.push(B.clone().cross(p.t)); }
  const groove = Array.from({ length: A }, (_, j) => Math.pow(0.5 - 0.5 * Math.cos(ribs * TAU * j / A), 2));
  const pos = new Float32Array(M * A * 3), col = new Float32Array(M * A * 3), idx = [];
  for (let i = 0; i < M - 1; i++) for (let j = 0; j < A; j++) {
    const a = i * A + j, b = i * A + (j + 1) % A, c = (i + 1) * A + j, d = (i + 1) * A + (j + 1) % A;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
  const rad = w => ({ rf: 0.7 + 0.3 * w, dp: 0.1 + 0.3 * (1 - w) });
  const tube = { geo, C, N, T, A, M, per, prof,
    surf(i, j, w, out = V()) { // point on the skin at ring i, angle index j
      const { rf, dp } = rad(w), a = TAU * j / A, r = prof[i][1] * rf * (1 - dp * groove[j]);
      return out.copy(C[i]).addScaledVector(N[i], r * Math.cos(a)).addScaledVector(B, r * Math.sin(a));
    },
    shape(w) {
      const { dp } = rad(w), v = V();
      for (let i = 0; i < M; i++) for (let j = 0; j < A; j++) {
        tube.surf(i, j, w, v); v.toArray(pos, (i * A + j) * 3);
        const k = 1 - 0.3 * groove[j] * (0.5 + dp * 2); col.fill(k, (i * A + j) * 3, (i * A + j) * 3 + 3);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
      geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
    } };
  return tube;
}

// Body samples along the path, then a round cap (quarter circle) of the final radius.
const profile = (len, n, r0, r1) => {
  const p = [[0, 0]];
  for (let k = 0; k <= n; k++) p.push([0.02 + (len - 0.02) * k / n, r0 + (r1 - r0) * k / n]);
  for (let k = 1; k <= 4; k++) { const f = k / 4 * Math.PI / 2; p.push([len + r1 * Math.sin(f), r1 * Math.cos(f)]); }
  return p;
};
const straight = { bin: V(0, 0, 1), at: s => ({ c: V(0, s, 0), t: V(0, 1, 0) }) };
// Arm: out sideways from height h to x = reach, a rounded elbow of radius re, then straight up.
const armPath = (h, reach, re) => ({ bin: V(0, 0, 1), at: s => {
  const h1 = reach - re, arc = Math.PI / 2 * re;
  if (s <= h1) return { c: V(s, h, 0), t: V(1, 0, 0) };
  if (s <= h1 + arc) { const q = (s - h1) / re; return { c: V(h1 + re * Math.sin(q), h + re - re * Math.cos(q), 0), t: V(Math.cos(q), Math.sin(q), 0) }; }
  return { c: V(reach, h + re + s - h1 - arc, 0), t: V(0, 1, 0) };
} });

const ARMS = [ // [height on trunk, turn (rad), reach, rise, radius]
  [0.45, 0, 0.32, 0.4, 0.075], [0.64, Math.PI, 0.28, 0.28, 0.068], [0.33, Math.PI * 0.55, 0.24, 0.2, 0.06], [0.52, Math.PI * 1.5, 0.25, 0.22, 0.06],
];

export function build(params, ctx) {
  const group = new THREE.Group(), geos = [], mats = [], barrel = params.kind === 'barrel', flowers = !!params.flowers;
  const bodyMat = ctx.mat.solid(ctx.color(params.color), { rough: 0.6 }); bodyMat.vertexColors = true; mats.push(bodyMat);
  const spineMat = ctx.mat.solid(0xf3e8c4, { rough: 0.5, main: false }); spineMat.side = THREE.DoubleSide; mats.push(spineMat);
  const petalMat = ctx.mat.solid(ctx.color(params.flower_color), { rough: 0.45, main: false }); mats.push(petalMat);
  const eyeMat = ctx.mat.solid(0xf2b705, { rough: 0.5, main: false }); mats.push(eyeMat);

  // Parts: each has a tube, a holder group placing it, tuft rings, and flower spots.
  const parts = [];
  const add = (tube, holder, tuftEvery, flowerSpots) => {
    const m = new THREE.Mesh(tube.geo, bodyMat); holder.add(m); geos.push(tube.geo);
    const rings = [], rmax = Math.max(...tube.prof.map(p => p[1]));
    for (let i = 2; i < tube.M - 5; i += tuftEvery) if (tube.prof[i][1] > 0.55 * rmax) rings.push(i);
    if (barrel) for (const i of [tube.M - 5]) if (!rings.includes(i)) rings.push(i);
    parts.push({ tube, holder, tufts: rings.flatMap(i => Array.from({ length: tube.A / tube.per }, (_, k) => ({ i, j: k * tube.per }))), flowerSpots });
  };
  if (barrel) {
    const H = 0.7, R = 0.32, prof = [[0, 0]];
    for (let k = 0; k <= 22; k++) { const w = -0.9 + 1.9 * k / 22; prof.push([(w + 1) / 2 * H, R * Math.sqrt(Math.max(0, 1 - w * w))]); }
    prof.push([H, 0]);
    add(makeTube(straight, prof, 14, 4), group, 2, [2, 2, 2, 2, 2].map((n, k) => [prof.length - 4, Math.round(56 * (k / 5 + 0.04))]));
  } else {
    const Lb = 1, R = 0.115;
    add(makeTube(straight, profile(Lb, 30, R * 1.04, R * 0.96), 10, 6), group, 3, [0, 1, 2, 3].map(k => [34, Math.round(60 * (k / 4 + 0.05))]));
    for (const [h, turn, reach, rise, r] of ARMS.slice(0, params.arms)) {
      const re = 0.09, holder = new THREE.Group(); holder.rotation.y = turn; group.add(holder);
      add(makeTube(armPath(h, reach, re), profile(reach - re + Math.PI / 2 * re + rise, 22, r, r * 0.95), 8, 3), holder, 5, [[25, 0], [25, 12]]);
    }
  }

  // Spines: three thin pyramids per tuft, in one mesh.
  const spines = []; // { part, i, j, kind, len }
  for (const p of parts) for (const tf of p.tufts) for (let k = 0; k < 3; k++) spines.push({ p, tf, k, len: (barrel ? 0.07 : 0.05) * (0.8 + 0.4 * ctx.rng()) });
  const sGeo = new THREE.BufferGeometry(), sPos = new Float32Array(spines.length * 12), sIdx = [];
  spines.forEach((_, n) => sIdx.push(n * 4, n * 4 + 1, n * 4 + 3, n * 4 + 1, n * 4 + 2, n * 4 + 3, n * 4 + 2, n * 4, n * 4 + 3));
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sGeo.setIndex(sIdx); geos.push(sGeo);
  const spineMesh = new THREE.Mesh(sGeo, spineMat); group.add(spineMesh);
  const flat = []; // spine mesh lives in the group: each part's holder transform is applied when writing
  const FLW = []; // flowers: { part, spot, holder group, petals[] }
  if (flowers) {
    const pg = new THREE.SphereGeometry(1, 6, 3); pg.scale(0.027, 0.058, 0.01); pg.translate(0, 0.058, 0); geos.push(pg);
    const eg = new THREE.SphereGeometry(0.02, 6, 4); geos.push(eg);
    for (const p of parts) for (const [i, j] of p.flowerSpots) {
      const g = new THREE.Group(); p.holder.add(g);
      const petals = Array.from({ length: 6 }, (_, k) => { const h = new THREE.Group(); h.rotation.y = k * TAU / 6; const m = new THREE.Mesh(pg, petalMat); h.add(m); g.add(h); return m; });
      g.add(new THREE.Mesh(eg, eyeMat)).position.y = 0.01;
      FLW.push({ p, i, j, g, petals });
    }
  }

  const tmp = { a: V(), n: V(), s: V(), q: V() }, up = V(0, 1, 0);
  let lastW = null;
  function reshape(w) {
    for (const p of parts) { p.tube.shape(w); p.holder.updateMatrix(); }
    const t = tmp;
    spines.forEach((sp, n) => {
      const { tube, holder } = sp.p, { i, j } = sp.tf;
      tube.surf(i, j, w, t.a); t.n.copy(t.a).sub(tube.C[i]).normalize().addScaledVector(tube.T[i], barrel ? 0.5 : 0.25).normalize();
      t.s.crossVectors(tube.T[i], t.n).normalize();
      const dir = t.q.copy(t.n).multiplyScalar(1).addScaledVector(t.s, (sp.k - 1) * 0.55).addScaledVector(tube.T[i], sp.k === 1 ? 0.3 : 0.1).normalize();
      const w0 = 0.0035, o = n * 12, P = [t.a.clone().addScaledVector(t.s, w0), t.a.clone().addScaledVector(t.s, -w0).addScaledVector(tube.T[i], w0), t.a.clone().addScaledVector(t.s, -w0).addScaledVector(tube.T[i], -w0), t.a.clone().addScaledVector(dir, sp.len)];
      P.forEach((v, m) => { v.applyMatrix4(holder.matrix); v.toArray(sPos, o + m * 3); });
    });
    sGeo.attributes.position.needsUpdate = true; sGeo.computeVertexNormals(); sGeo.computeBoundingSphere(); sGeo.computeBoundingBox();
    for (const f of FLW) { // flowers sit on the skin and look outward and up
      const { tube } = f.p, { i, j } = f;
      tube.surf(i, j, w, t.a); t.n.copy(t.a).sub(tube.C[i]).normalize().multiplyScalar(0.5).addScaledVector(tube.T[i], 0.9).normalize();
      f.g.position.copy(t.a); f.g.quaternion.setFromUnitVectors(up, t.n);
    }
    lastW = w;
  }
  function update(t, state) {
    const pr = state.params || {}, w = pr.water ?? 1, b = pr.bloom ?? 1;
    if (w !== lastW) reshape(w);
    const e = SMOOTH(Math.min(1, Math.max(0, b)));
    FLW.forEach((f, n) => {
      f.g.scale.setScalar((barrel ? 1.2 : 1) * (0.6 + 0.4 * e));
      f.petals.forEach((m, k) => { m.rotation.z = 0.12 + 1.1 * e + 0.05 * e * Math.sin(t * 1.1 + n * 1.7 + k); });
    });
  }
  reshape(1); update(0, { params: { water: 1, bloom: 1 } });
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group).expandByScalar(0.01);
  update(0, { params: { water: 1, bloom: 1 } });
  return { object: group, update, bounds, dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); } };
}
