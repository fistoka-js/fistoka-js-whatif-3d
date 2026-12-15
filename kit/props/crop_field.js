// Prop: crop_field. A patch of farmland: rows of wheat or corn on brown soil. grow 0..1 (bare soil with sprouts to
// full plants; wheat turns gold at the end), wind 0..1 (plants sway in a wave along the rows). Exports: meta, build.

import * as THREE from 'three';

export const meta = {
  name: 'crop_field',
  summary: 'A patch of farmland with rows of wheat or corn; grow it from sprouts, wave it in wind. Farming, food, weather.',
  tags: ['nature', 'food'],
  floats: false,
  params: {
    crop: { type: 'enum', values: ['wheat', 'corn'], default: 'wheat', doc: 'wheat (gold ears) or corn (tall, with cobs)' },
    soil: { type: 'color', default: '#5a3b24', doc: 'soil colour' },
  },
  animatable: {
    grow: { min: 0, max: 1, default: 1, doc: 'growth (0 = bare soil with tiny sprouts, 1 = full plants; wheat turns gold near the end)' },
    wind: { min: 0, max: 1, default: 0.3, doc: 'wind (0 = still, 1 = strong waves rolling along the rows)' },
  },
};

const ROWS = 6, COLS = 9, SX = 0.1, SZ = 0.125, SOIL_H = 0.08, BASE = SOIL_H + 0.015;
const H = { wheat: 0.5, corn: 0.62 };
const clamp = x => Math.min(1, Math.max(0, x));
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const UP = new THREE.Vector3(0, 1, 0);

export function build(params, ctx) {
  const corn = params.crop === 'corn', Hm = H[corn ? 'corn' : 'wheat'], rng = ctx.rng;
  const group = new THREE.Group(), geos = [], mats = [];
  const mat = (c, o) => { const m = ctx.mat.solid(c, { main: false, ...o }); mats.push(m); return m; };
  const box = (w, h, d, m, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); group.add(o); };
  const soilCol = ctx.color(params.soil);
  box(1, SOIL_H, 0.9, mat(soilCol, { rough: 0.95, rim: 0.05 }), 0, SOIL_H / 2, 0);
  const ridge = mat(new THREE.Color(soilCol).lerp(new THREE.Color(0xb08a60), 0.3), { rough: 0.95, rim: 0.05 });
  const zs = [...Array(ROWS)].map((_, r) => (r - (ROWS - 1) / 2) * SZ);
  for (const z of zs) box(1, 0.03, 0.07, ridge, 0, SOIL_H + 0.015 / 2 + 0.0075, z);
  const inst = (geo, m, n) => { geos.push(geo); const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; group.add(o); return o; };
  const N = ROWS * COLS;
  const plants = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    plants.push({ x: (c - (COLS - 1) / 2) * SX + (rng() - 0.5) * 0.02, z: zs[r] + (rng() - 0.5) * 0.02, j: rng(), az: rng() * 6.28, ph: rng() * 0.6 });
  }
  const tall = (g, y0) => { const g2 = g.clone(); g2.translate(0, y0, 0); return g2; };
  let parts;   // instanced meshes, per crop
  if (corn) {
    const stalkM = mat(0x7bb043), leafM = mat(0x4f9d33, { rough: 0.6 }), cobM = mat(0xb7d65a), tasM = mat(0xd6c47a);
    parts = {
      stalk: inst(tall(new THREE.CylinderGeometry(0.007, 0.013, 1, 6), 0.5), stalkM, N),
      leaf: inst(new THREE.BoxGeometry(0.035, 0.004, 0.2).translate(0, 0, 0.1), leafM, N * 4),
      cob: inst(new THREE.CapsuleGeometry(0.024, 0.09, 2, 6).translate(0, 0.07, 0), cobM, N),
      tas: inst(new THREE.ConeGeometry(0.012, 0.13, 5).translate(0, 0.065, 0), tasM, N * 3),
    };
    parts.mats = { cobM };
  } else {
    const stalkM = mat(0x6fae3a), earM = mat(0x8bbd4a);
    parts = {
      stalk: inst(tall(new THREE.CylinderGeometry(0.004, 0.008, 1, 4, 1, true), 0.5), stalkM, N * 4),
      ear: inst(new THREE.CylinderGeometry(0.005, 0.015, 0.1, 5).translate(0, 0.05, 0), earM, N * 4),
    };
    parts.mats = { stalkM, earM };
    for (const p of plants) p.st = [0, 1, 2, 3].map(() => {
      const tilt = 0.08 + rng() * 0.1, phi = rng() * 6.28, d = new THREE.Vector3(Math.sin(tilt) * Math.cos(phi), Math.cos(tilt), Math.sin(tilt) * Math.sin(phi));
      return { d, q: new THREE.Quaternion().setFromUnitVectors(UP, d), dx: (rng() - 0.5) * 0.03, dz: (rng() - 0.5) * 0.03, len: 0.85 + rng() * 0.15 };
    });
  }
  const bounds = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.45), new THREE.Vector3(0.5, BASE + Hm * 1.12, 0.45));
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), qs = new THREE.Quaternion(),
    qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), L = new THREE.Vector3(), ez = new THREE.Euler(), ex = new THREE.Euler();
  const GOLD = new THREE.Color(0xdcb445), EGOLD = new THREE.Color(0xe8be4a);
  // Place one instance: local offset l and local rotation ql in the swaying plant frame (qs), at the plant's base.
  const put = (mesh, k, p, l, ql, sx, sy, sz) => {
    L.copy(l).applyQuaternion(qs); P.set(p.x + L.x, BASE + L.y, p.z + L.z); Q.copy(qs).multiply(ql); S.set(sx, sy, sz);
    mesh.setMatrixAt(k, M.compose(P, Q, S));
  };
  const IDENT = new THREE.Quaternion(), V0 = new THREE.Vector3();
  return {
    object: group,
    bounds,
    update(t, state) {
      const g = clamp(state.params.grow), w = clamp(state.params.wind), ripe = ss(0.72, 1, g);
      if (corn) { parts.mats.cobM.color.setHex(0xb7d65a).lerp(new THREE.Color(0xf0c93a), ss(0.6, 1, g)); }
      else { parts.mats.stalkM.color.setHex(0x6fae3a).lerp(GOLD, ripe); parts.mats.earM.color.setHex(0x8bbd4a).lerp(EGOLD, ripe); }
      let ns = 0, nl = 0, nc = 0, nt = 0;
      plants.forEach(p => {
        const gg = clamp(g + (p.j - 0.5) * 0.2 * Math.sin(Math.PI * g)), h = 0.1 + 0.9 * gg, thick = 1 + (1 - h) * (corn ? 0.8 : 1.5);
        const ph = 7 * p.x - 4.5 * t + p.ph, wave = 0.5 + 0.5 * Math.sin(ph);
        // lean is capped so the tips stay over the soil (0.36 leaves room for stalk tilt and the ear)
        const a = Math.min(w * (0.08 + 0.3 * wave * h) + 0.02 * Math.sin(1.3 * t + 5 * p.x + 3 * p.z), Math.asin(clamp((0.36 - p.x) / (Hm * h * 1.12))));
        qs.setFromEuler(ez.set(0.4 * w * 0.2 * Math.sin(ph * 1.3 + 1), 0, -a));
        if (!corn) {
          const e = 0.0001 + ss(0.35, 0.7, g);
          for (const s of p.st) {
            const Ls = Hm * h * s.len;
            put(parts.stalk, ns, p, L.set(s.dx, 0, s.dz), s.q, thick, Ls, thick);
            const tip = new THREE.Vector3(s.dx, 0, s.dz).addScaledVector(s.d, Ls - 0.03 * e);
            put(parts.ear, ns, p, tip, s.q, Math.max(e, 0.0001), Math.max(e, 0.0001), Math.max(e, 0.0001)); ns++;
          }
        } else {
          const Ls = Hm * h;
          put(parts.stalk, ns++, p, V0, IDENT, thick, Ls, thick);
          for (let k = 0; k < 4; k++) {
            const ls = 0.0001 + ss(0.08 + 0.1 * k, 0.5 + 0.1 * k, g);
            qa.setFromAxisAngle(UP, p.az + k * 2.4); qb.setFromEuler(ex.set(-(0.9 - 0.15 * k), 0, 0));
            put(parts.leaf, nl++, p, L.set(0, (0.3 + 0.17 * k) * Ls, 0), qa.clone().multiply(qb), ls, 1, ls * (0.4 + 0.6 * h));
          }
          const c = 0.0001 + ss(0.55, 0.85, g);
          qa.setFromAxisAngle(UP, p.az); qb.setFromEuler(ex.set(0.5, 0, 0));
          put(parts.cob, nc++, p, L.set(0.02 * Math.sin(p.az), 0.55 * Ls, 0.02 * Math.cos(p.az)), qa.clone().multiply(qb), c, c, c);
          const tz = 0.0001 + ss(0.8, 1, g);
          for (let k = 0; k < 3; k++) {
            qa.setFromAxisAngle(UP, k * 2.1 + p.az); qb.setFromEuler(ex.set(0.45, 0, 0));
            put(parts.tas, nt++, p, L.set(0, Ls, 0), qa.clone().multiply(qb), tz, tz, tz);
          }
        }
      });
      for (const k of Object.keys(parts)) if (k !== 'mats') parts[k].instanceMatrix.needsUpdate = true;
    },
    dispose() { geos.forEach(x => x.dispose()); mats.forEach(m => m.dispose()); },
  };
}
