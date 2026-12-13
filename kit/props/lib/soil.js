// Shared by seed_sprout and mushroom: a block of garden soil cut open at the front, with crumbs and small stones. Shapes and colours by eye.
// Exports: soilBlock(ctx, keep, { w, h, d, stones, dent, nx, ny, seed }) -> Mesh. The cut face lies at z = 0 (relief about 0.03), the ground at y = 0, the flat
// underside at y = -h, the back at z = -d. stones = [[x, y, size]] lie half sunk in the cut face; dent = [x, y, radius, depth], a hollow in it.

import * as THREE from 'three';
import { hash, noise3, fbm, smoothstep } from './noise.js';
import { bumpy } from './bumpy.js';

// Grains of every size: light and dark crumbs (cells), each a little raised, on finer noise. aS.y = 1 on stones, aS.z = their shade.
const COAT = `void coat(vec3 p, vec2 flag) {
  float a = 9.0, b = 9.0, id = 0.0; vec3 q = p * 17.0 + 2.4 * vec3(n3(p * 7.0), n3(p * 7.0 + 9.0), n3(p * 7.0 + 17.0)) + 0.8 * vec3(n3(p * 29.0), n3(p * 29.0 + 5.0), 0.0), c = floor(q);
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) { vec3 e = c + vec3(i, j, k); vec3 o = e + 0.15 + 0.7 * vec3(h31(e), h31(e + 7.3), h31(e + 3.9)); float d = distance(o, q); if (d < a) { b = a; a = d; id = h31(e + 1.7); } else if (d < b) b = d; }
  float fine = n3(p * 46.0), mid = n3(p * 3.1), lump = n3(p * 12.0), loose = smoothstep(0.35, 0.75, id), gap = mix(1.0, smoothstep(0.0, 0.5, b - a), loose), stone = flag.x;
  gT = vec3((0.82 + 0.26 * loose) * (0.72 + 0.28 * gap) * (0.6 + 0.8 * fine) * (0.7 + 0.6 * lump) * (0.82 + 0.36 * mid)) * mix(1.0, 0.74, smoothstep(-0.9, 0.0, p.y));
  gBump = 0.008 * gap * loose + 0.012 * fine + 0.022 * lump;
  lay(vec3(0.5, 0.4, 0.3) * (0.7 + 0.5 * fine), 0.35 * step(0.93, id) * gap);
  if (stone > 0.5) { lay(mix(vec3(0.30, 0.27, 0.24), vec3(0.52, 0.47, 0.41), flag.y) * (0.78 + 0.22 * n3(p * 9.0) + 0.2 * n3(p * 60.0)), 1.0); gBump = 0.004 * n3(p * 30.0); }
}`;

// A ball of n subdivisions with shared corners: { at: [[x, y, z]], ix }.
function ball(n) {
  const g = new THREE.IcosahedronGeometry(1, n), p = g.attributes.position, at = [], ix = [], seen = new Map();
  for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], k = q.map(v => v.toFixed(3)).join(); if (!seen.has(k)) { seen.set(k, at.length); at.push(q); } ix.push(seen.get(k)); }
  g.dispose(); return { at, ix };
}

export function soilBlock(ctx, keep, { w, h, d, stones = [], dent = null, nx = 24, ny = 20, seed = 3 }) {
  const pos = [], sh = [], idx = [], X = w / 2;
  // One push outwards for each place, the same on both faces that meet there, so the edges stay closed; none at the back and the underside.
  const bump = (x, y, z) => smoothstep(-d, -d * 0.6, z) * smoothstep(-h, -h + 0.35, y) * (fbm(seed, x * 2.6, y * 2.6, z * 2.6, 3) - 0.5);
  const hollow = (x, y) => (dent ? dent[3] * (1 - smoothstep(0.35 * dent[2], dent[2], Math.hypot(x - dent[0], y - dent[1]))) : 0);
  const place = (x, y, z) => { const b = bump(x, y, z), e = x / X; return [x + (Math.abs(e) > 0.999 ? 0.16 * b * Math.sign(e) : 0), y + (y > -1e-6 ? 0.17 * b : 0), z + (z > -1e-6 ? 0.09 * b - hollow(x, y) : 0)]; };
  const sheet = (n, m, at) => {
    const o = pos.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { pos.push(...place(...at(i / n, j / m))); sh.push(1, 0, 0); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = o + i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  sheet(nx, ny, (u, v) => [(2 * u - 1) * X, (v - 1) * h, 0]);
  sheet(nx, 8, (u, v) => [(2 * u - 1) * X, 0, -v * d]);
  sheet(8, ny, (u, v) => [X, (v - 1) * h, -u * d]); sheet(8, ny, (u, v) => [-X, (v - 1) * h, (u - 1) * d]);
  sheet(1, 1, (u, v) => [(1 - 2 * u) * X, (v - 1) * h, -d]); sheet(1, 1, (u, v) => [(2 * u - 1) * X, -h, (v - 1) * d]);
  const small = ball(0), big = ball(1);
  const lump = (b, c, r, s, stone, shade) => {                     // a ball pushed in and out and flattened
    const o = pos.length / 3;
    for (const q of b.at) { const k = 0.62 + 0.75 * noise3(s, q[0] * 1.3 + 5, q[1] * 1.3 + 5, q[2] * 1.3 + 5); pos.push(...c.map((v, a) => v + r[a] * k * q[a])); sh.push(shade, stone, hash(s + 2)); }
    for (const i of b.ix) idx.push(o + i);
  };
  for (const [k, [x, y, r]] of stones.entries()) lump(big, [x, y, -0.25 * r], [r * (1 + 0.4 * hash(k)), r * (0.7 + 0.3 * hash(k + 9)), r * 0.75], seed + k * 3, 1, 1);
  for (let k = 0; k < 46; k++) {                                   // loose crumbs, on the ground and a few on the face
    const x = (hash(seed + k * 1.7) * 2 - 1) * X * 0.94, top = k < 34, r = 0.022 + 0.06 * hash(k + 8.8) ** 2;
    const [a, b, c] = place(x, top ? 0 : -0.1 - hash(k + 3.1) * (h - 0.35), top ? -(0.04 + 0.9 * hash(k + 20.3)) * d : 0);
    lump(small, top ? [a, b + 0.15 * r, c] : [a, b, c + 0.1 * r], [r * 1.2, r * 0.8, r], seed + k * 7.7, 0, 0.9 + 0.3 * hash(k + 1));
  }
  const geo = keep(new THREE.BufferGeometry());
  for (const [n, a] of [['position', pos], ['aC', pos], ['aS', sh]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, keep(bumpy(ctx.mat.solid(0x6b4a32, { rough: 0.95, rim: 0.04 }), 'soil', COAT))); m.name = 'soil';
  return m;
}
