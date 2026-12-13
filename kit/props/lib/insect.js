// Shared by bee and ant: hard blended body parts, jointed legs and feelers, compound eyes.
// Exports: shell(f, lo, hi, step, spots, tips) -> geometry of one blended part, painted in its own coordinates (see painted in quadruped.js);
//            spots = finer mesh there (see focus), but coarser 1 to 2 r away; tips = the ends of thin points, where one corner of the mesh is put,
//          limb(half) -> { geo, set(joints) }: a tube through the joints, with short bends at each one; half = [[across, thick] per joint],
//          leg(root, hip, foot, [thigh, shin, toes], rise) -> the joints of a leg whose knee points up and whose foot is at foot,
//          plane(joints) -> the direction across a leg (for limb.set), hairs(geo, n, long, rng, where) -> geometry of up to n thin hairs on a surface,
//          lens(ctx, color) -> the material of a compound eye: thousands of small facets, drawn as a fine honeycomb.
// Shapes are drawn in units of about 1 mm.

import * as THREE from 'three';
import { slope, openness, solidMesh, toGeo } from './solidMesh.js';
import { strap } from './sweep.js';
import { focus, painted } from './quadruped.js';

export function shell(f, lo, hi, step, spots = [], tips = []) {
  const { g, back } = focus(f, spots), seen = new Map(), far = spots.reduce((v, s) => v + 0.43 * (s.m - 1) * s.r, 0);
  const tris = solidMesh(g, lo.map(v => v - far), hi.map(v => v + far), step).skin.map(q => { if (!seen.has(q)) seen.set(q, back(q)); return seen.get(q); });
  for (const t of tips) { const far = p => Math.hypot(...p.map((v, q) => v - t[q])), near = tris.reduce((a, b) => far(b) < far(a) ? b : a); t.forEach((v, q) => { near[q] = v; }); }       // the mesher cuts thin ends off flat
  const geo = toGeo(THREE, tris, { normal: p => slope(f, p, step / 6) }), at = geo.attributes.position, shade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) shade[3 * i] = 0.45 + 0.55 * openness((x, y, z) => 4 * f(x / 4, y / 4, z / 4), [4 * at.getX(i), 4 * at.getY(i), 4 * at.getZ(i)]);
  geo.setAttribute('aC', at.clone()); geo.setAttribute('aS', new THREE.BufferAttribute(shade, 3));
  return geo;
}

// Rings sit close together round each joint, so the tube bends there without folding into itself.
export function limb(half, nRad = 6) {
  const n = half.length - 1, u = [];
  for (let i = 0; i < n; i++) u.push(...(i ? [i + 0.12] : [0, 0.02]), i + 0.3, i + 0.65, ...(i < n - 1 ? [i + 0.88] : [i + 0.9, i + 1]));
  const tube = strap(THREE, u.length - 1, nRad), m = tube.geo.attributes.position.count;
  tube.geo.setAttribute('aC', new THREE.BufferAttribute(Float32Array.from({ length: m * 3 }, (_, k) => k % 3 ? 0 : u[Math.floor(k / 3 / nRad)]), 3));       // aC.x = how far along, in joints
  tube.geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(m * 3).fill(1), 3));
  const at = k => u[Math.round(k * (u.length - 1))], mix = (A, v) => { const i = Math.min(n - 1, Math.floor(v)), q = v - i; return A[i].map((a, c) => a + (A[i + 1][c] - a) * q); };
  const swollen = v => { const q = v - Math.floor(v), i = Math.min(n - 1, Math.floor(v)), e = v === 0 || v === n ? 0.05 : 1; return mix(half, v).map(w => w * e * (i > 0 && i < 3 ? 1 + 0.16 * Math.sin(Math.PI * q) : 1)); };
  return { geo: tube.geo, set(J, side = [0, 1, 0]) { tube.set(k => mix(J, at(k)), k => swollen(at(k)), side); } };
}

export const lens = (ctx, color) => painted(ctx.mat.solid(color, { rough: 0.3, rim: 0.35 }), 'facets', `
void coat(vec3 p, vec2 flag) {
  vec3 d = normalize(p) * 24.0; vec2 q = vec2(d.y, d.x) * vec2(1.0, 0.5774), a = abs(fract(vec2(q.x + q.y, q.x - q.y)) - 0.5);       // two crossed line sets read as tiny cells
  gT *= 0.7 + 0.5 * smoothstep(0.02, 0.2, 0.5 - max(a.x, a.y)); gWet = 0.6;
}`);

export function leg(root, hip, foot, [a, b, toes], rise) {
  const dx = foot[0] - hip[0], dz = foot[2] - hip[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, up = Math.sin(rise) * toes;
  const r = l - Math.cos(rise) * toes, y = foot[1] + up - hip[1], d = Math.min(Math.hypot(r, y), (a + b) * 0.999), k = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - k * k)), w = Math.hypot(r, y);
  const kr = (r * k - y * h) / w, ky = (y * k + r * h) / w;
  return [root, hip, [hip[0] + ux * kr, hip[1] + ky, hip[2] + uz * kr], [hip[0] + ux * r, foot[1] + up, hip[2] + uz * r], foot];
}
export const plane = J => { const [a, b] = [J[1], J[J.length - 1]]; return [a[2] - b[2], 0, b[0] - a[0]]; };

// Each hair is one thin triangle, lit like the surface under it. where(p) -> length factor, 0 = none there.
export function hairs(geo, n, long, rng, where = () => 1) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, total = I.count / 3, sum = new Float32Array(total), v = [0, 1, 2].map(() => new THREE.Vector3()), pos = [], nor = [], col = [];
  for (let i = 0; i < total; i++) { v.forEach((q, k) => q.fromBufferAttribute(P, I.getX(3 * i + k))); sum[i] = (sum[i - 1] || 0) + v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).length(); }
  for (let h = 0; h < n; h++) {
    const want = rng() * sum[total - 1]; let lo = 0, hi = total - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < want) lo = m + 1; else hi = m; }
    let a = rng(), b = rng(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const w = [1 - a - b, a, b], p = new THREE.Vector3(), m = new THREE.Vector3();
    w.forEach((x, k) => { const i = I.getX(3 * lo + k); p.addScaledVector(v[k].fromBufferAttribute(P, i), x); m.addScaledVector(v[k].fromBufferAttribute(N, i), x); });
    const size = long * (0.6 + 0.6 * rng()) * where(p); m.normalize(); const q = [rng(), rng(), rng()].map(x => x - 0.5); if (!size) continue;
    const tip = m.clone().add(new THREE.Vector3(...q).multiplyScalar(0.8)).normalize(), side = new THREE.Vector3(q[1], q[2], -q[0]).cross(tip).normalize().multiplyScalar(long * 0.05), tone = 0.75 + 0.45 * rng();
    p.addScaledVector(m, -0.03 * long);
    for (const c of [p.clone().add(side), p.clone().sub(side), p.clone().addScaledVector(tip, size)]) { pos.push(...c.toArray()); nor.push(...m.toArray()); col.push(tone, tone, tone); }
  }
  const out = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  return out;
}
