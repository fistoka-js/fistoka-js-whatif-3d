// Prop: stomach. A J-shaped stomach seen from the front: the esophagus stub comes down into the top, the rounded fundus
// bulges up beside it, the body curves down and round to the narrow antrum, a pinched pylorus and a short duodenum stub.
// Blood vessels run along the outer (greater) curve with small branches over the front. Squeezing waves ("churn") run
// down the stomach toward the pylorus, as in digestion.
// Exports: meta, build(params, ctx). The churn is a pure function of t.

import * as THREE from 'three';
import { sweep } from './lib/sweep.js';

export const meta = {
  name: 'stomach',
  summary: 'A J-shaped stomach with an esophagus stub, pylorus and blood vessels; squeezing waves churn down it.',
  notes: 'Esophagus at the top, the J curves down to the pylorus on the left. churn 0 = still, 1 = strong waves.',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#e07f78', doc: 'stomach wall colour' },
  },
  animatable: {
    churn: { min: 0, max: 1, default: 0.5, doc: 'strength of the squeezing (digestion) waves: 0 still, 1 strong' },
  },
};

// The centre line of the J, fundus top to duodenum stub, and the radius along it (u = 0..1 by length).
const PATH = new THREE.CatmullRomCurve3([[0.06, 0.4], [0.15, 0.3], [0.19, 0.12], [0.16, -0.08], [0.07, -0.25], [-0.09, -0.31],
  [-0.23, -0.25], [-0.31, -0.14], [-0.345, -0.06], [-0.35, 0.03]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
const DOME = 0.1;      // the fundus is a half-sphere over the first 0.1 of the path (0.136 long, radius 0.135)
const RAD = [[DOME, 0.135], [0.2, 0.17], [0.42, 0.155], [0.6, 0.12], [0.75, 0.085], [0.84, 0.06],
  [0.875, 0.04], [0.9, 0.055], [0.975, 0.05], [1, 0.0]];
function baseRadius(u) {
  let i = 1; while (i < RAD.length - 1 && RAD[i][0] < u) i++;
  const [u0, r0] = RAD[i - 1], [u1, r1] = RAD[i], k = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)));
  const s = k * k * (3 - 2 * k);
  return u < DOME ? RAD[0][1] * Math.sqrt(Math.max(0, 1 - ((DOME - u) / DOME) ** 2)) : u > 0.975 ? 0.05 * Math.sqrt(Math.max(0, 1 - ((u - 0.975) / 0.025) ** 2)) : r0 + (r1 - r0) * s;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  body.scale.z = 0.78;                                   // a little flatter front to back, as a real stomach is
  const wall = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.45, rim: 0.32 }));
  const red = keep(ctx.mat.solid(0xc22f3c, { rough: 0.4, main: false })), blue = keep(ctx.mat.solid(0x4a62c8, { rough: 0.4, main: false }));
  const lumen = keep(ctx.mat.solid(0x8e3a3a, { rough: 0.8, main: false }));

  const P = Array.from({ length: 121 }, (_, i) => PATH.getPointAt(i / 120));
  const pointAt = u => P[Math.round(u * 120)];
  // Outward side of the J (greater curvature), turned a little toward the viewer so the vessels show from the front.
  const outAt = u => { const t = PATH.getTangentAt(Math.min(1, Math.max(0, u))); return new THREE.Vector3(-t.y, t.x, 0).multiplyScalar(0.94).add(new THREE.Vector3(0, 0, 0.34)).normalize(); };
  const OUT = Array.from({ length: 121 }, (_, i) => outAt(i / 120));

  const stomach = sweep(THREE, 120, 30, baseRadius, true); keep(stomach.geo);
  body.add(new THREE.Mesh(stomach.geo, wall));

  // Esophagus stub entering the top (the cardia), with its cut end showing the inner lining.
  // It starts inside the wall on the inner (lesser) side of the top, just left of the fundus, and rises a little to the left.
  const ci = 10, inner = new THREE.Vector3(OUT[ci].x, OUT[ci].y, 0).normalize().negate();
  const cardia = P[ci].clone().addScaledVector(inner, baseRadius(ci / 120) * 0.55);
  const eso = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.042, 0.05, 0.24, 18, 1, true)), wall);
  eso.rotation.z = 0.3; eso.position.copy(cardia).add(new THREE.Vector3(-Math.sin(0.3), Math.cos(0.3), 0).multiplyScalar(0.12)); body.add(eso);
  const cap = new THREE.Mesh(keep(new THREE.CircleGeometry(0.041, 18)), lumen);
  cap.rotation.x = -Math.PI / 2; cap.position.y = 0.12; eso.add(cap);
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.041, 0.006, 6, 18)), wall);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; eso.add(ring);

  // Vessels: an artery and a vein along the greater curve, and small branches reaching over the front.
  const vessels = [];
  const addVessel = (mat, r, n, path) => { const s = sweep(THREE, n, 5, u => r * (1 - 0.6 * u)); keep(s.geo); body.add(new THREE.Mesh(s.geo, mat)); vessels.push({ s, path }); };
  const along = (u0, u1, lift, shift) => (R, v) => {
    const u = u0 + (u1 - u0) * v, i = Math.round(u * 120), o = OUT[i], p = P[i];
    const d = new THREE.Vector3(0, 0, 1).multiplyScalar(shift).add(o).normalize();
    return p.clone().addScaledVector(d, R(u) + lift).toArray();
  };
  addVessel(red, 0.009, 50, along(0.12, 0.86, 0.006, 0));
  addVessel(blue, 0.011, 50, along(0.1, 0.84, 0.006, 0.14));
  for (let k = 0; k < 8; k++) {
    const u = 0.2 + k * 0.075;
    addVessel(k % 2 ? blue : red, 0.006, 8, (R, v) => {
      const i = Math.round(Math.min(1, u + 0.03 * v) * 120), p = P[i], o = OUT[i];
      const d = o.clone().lerp(new THREE.Vector3(0, 0, 1), 0.15 + 0.7 * v).normalize();
      return p.clone().addScaledVector(d, R(u + 0.03 * v) + 0.005).toArray();
    });
  }

  // Squeezing waves: narrow rings that travel from the body to the pylorus, a new one every 1.5 s (each takes 3 s), strongest in the antrum.
  // Each wave fades in and out over its trip (zero at both ends), so nothing jumps when it restarts.
  function radiusAt(u, t, churn) {
    let squeeze = 0;
    for (let k = 0; k < 2; k++) {
      const p = (((t / 3 + k * 0.5) % 1) + 1) % 1, c = 0.3 + p * 0.6;
      squeeze += Math.exp(-(((u - c) / 0.045) ** 2)) * Math.min(1, (u - 0.25) / 0.3) * Math.min(1, 3 * Math.sin(Math.PI * p));
    }
    return baseRadius(u) * (1 - 0.2 * churn * Math.max(0, squeeze));
  }
  let last = null;
  function pose(t, churn) {
    const key = churn === 0 ? 'still' : t + '/' + churn;
    if (key === last) return; last = key;
    const R = u => radiusAt(u, t, churn);
    stomach.set(u => pointAt(u).toArray(), R);
    for (const v of vessels) v.s.set(w => v.path(R, w));
  }
  pose(0, 0); group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group).expandByScalar(0.004);
  return {
    object: group,
    bounds,
    update(t, state) { pose(t, state.params.churn ?? 0.5); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
