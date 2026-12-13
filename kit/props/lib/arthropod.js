// Shared by spider and butterfly: hair that carries the pattern of the skin it grows on, hair that rides on moving legs, and a size box that fits closely.
// Exports: coated(geo, aC, shade) -> geo with the two attributes painted() needs (see quadruped.js); aC(i) -> [x, y, z] of vertex i,
//          fur(geo, n, long, rng, where, wide) -> hairs() of insect.js, painted with the colour found at the root of each hair,
//          legFur(limbs, n(l), ring, rng, size(u, l)) -> { geo, set(floor) }: n hairs on each limb, moved to the limbs' present shape by set; ring = corners
//            in one ring of the limb, size gives [length, width, how far it stands off], floor = height no hair may go below,
//          jointed(half, ring, per) -> { geo, set(joints, side) }: like limb() of insect.js, but every bend is a round one, with a slight waist at the joint;
//            half = radius per joint, per = rings per part, W = how round the bends are (below 0.5); the last part ends in a round tip,
//          onto(f, from, to) -> the point where the line from outside to inside meets the surface of f,
//          tightBounds(object, poseAt, times, pad) -> box round every corner of every visible mesh, posed at every time.
//            The engine applies the turn of object itself to the box, so turn a group inside it, not object, or the box gets loose.

import * as THREE from 'three';
import { hairs } from './insect.js';
import { strap } from './sweep.js';

export function coated(geo, aC, shade = () => 1) {
  const n = geo.attributes.position.count, c = new Float32Array(n * 3), s = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c.set(aC(i), 3 * i); s[3 * i] = shade(i); }
  geo.setAttribute('aC', new THREE.BufferAttribute(c, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(s, 3));
  return geo;
}

export function fur(geo, n, long, rng, where = () => 1, wide = 1) {
  const g = hairs(geo, n, long, rng, where), P = g.attributes.position, tone = g.attributes.color, mid = (h, k) => (P.array[9 * h + k] + P.array[9 * h + 3 + k]) / 2;
  coated(g, i => { const h = Math.floor(i / 3); return [mid(h, 0), mid(h, 1), mid(h, 2)]; }, i => tone.getX(i));
  for (let h = 0; wide !== 1 && h < P.count / 3; h++) for (let k = 0; k < 3; k++) { const m = mid(h, k); for (const j of [0, 3]) P.array[9 * h + j + k] = m + (P.array[9 * h + j + k] - m) * wide; }
  g.deleteAttribute('color'); return g;
}

export function legFur(limbs, n, ring, rng, size) {
  const list = [], aC = [], tone = [];
  for (const l of limbs) {
    const C = l.g.geo.attributes.aC, rings = C.count / ring, total = C.getX(C.count - 1);
    for (let h = 0; h < n(l); h++) {
      const at = rng() * total; let k = 0; while (k < rings - 2 && C.getX((k + 1) * ring) < at) k++;
      const u0 = C.getX(k * ring), u1 = C.getX((k + 1) * ring), f = (at - u0) / (u1 - u0), j = Math.floor(rng() * ring), [long, wide, off] = size(at, l), w = 0.75 + 0.4 * rng();
      list.push({ l, k, j, f, long: long * (0.6 + 0.6 * rng()), wide, off: off * (0.7 + 0.6 * rng()), bend: rng() - 0.5 });
      for (let i = 0; i < 3; i++) { aC.push([at, l.n, j]); tone.push(w); }
    }
  }
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(list.length * 9), nor = new Float32Array(list.length * 9);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); coated(geo, i => aC[i], i => tone[i]);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3();
  return { geo, set(floor = -1e9) {
    list.forEach(({ l, k, j, f, long, wide, off, bend }, h) => {
      const P = l.g.geo.attributes.position, M = l.g.geo.attributes.normal;
      a.fromBufferAttribute(P, k * ring + j); b.fromBufferAttribute(P, (k + 1) * ring + j); N.fromBufferAttribute(M, k * ring + j).lerp(T.fromBufferAttribute(M, (k + 1) * ring + j), f).normalize();
      T.subVectors(b, a).normalize(); a.lerp(b, f).addScaledVector(N, -0.02 * long); S.crossVectors(N, T); T.addScaledVector(N, off).addScaledVector(S, bend * 0.7).normalize(); S.crossVectors(N, T).normalize();
      b.copy(a).addScaledVector(T, long); b.y = Math.max(floor, b.y);
      for (let i = 0; i < 3; i++) { const o = 9 * h + 3 * i, q = i === 2 ? b : a, w = i === 2 ? 0 : (i ? -wide : wide); pos[o] = q.x + S.x * w; pos[o + 1] = Math.max(floor, q.y + S.y * w); pos[o + 2] = q.z + S.z * w; nor[o] = N.x; nor[o + 1] = N.y; nor[o + 2] = N.z; }
    });
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
  } };
}

export function jointed(half, ring = 8, per = 4, W = 0.42) {
  const n = half.length - 1, u = [0, ...Array.from({ length: n * per - 1 }, (_, i) => 0.02 + (i + 0.5) / per), n - 0.12, n - 0.03, n], tube = strap(THREE, u.length - 1, ring);
  const mix = (A, v) => { const w = Math.min(n, Math.max(0, v)), i = Math.min(n - 1, Math.floor(w)), q = w - i; return Array.isArray(A[i]) ? A[i].map((a, c) => a + (A[i + 1][c] - a) * q) : A[i] + (A[i + 1] - A[i]) * q; };
  const at = k => u[Math.round(k * (u.length - 1))], soft = (J, v) => { const w = Math.min(W, v, n - v), a = mix(J, v - w), b = mix(J, v), c = mix(J, v + w), d = mix(J, v - w / 2), e = mix(J, v + w / 2); return b.map((x, i) => (a[i] + c[i] + 2 * (d[i] + x + e[i])) / 8); };
  const size = v => { const near = Math.abs(v - Math.round(v)), r = mix(half, v) * (v > 0.5 && v < n - 0.5 ? 1 - 0.13 * Math.exp(-((near / 0.13) ** 2)) : 1) * (v === 0 ? 0.05 : v === n ? 0.1 : v > n - 0.05 ? 0.6 : v > n - 0.2 ? 0.92 : 1); return [r, r]; };
  coated(tube.geo, i => [u[Math.floor(i / ring)], 0, i % ring]);
  return { geo: tube.geo, set(J, side) { tube.set(k => soft(J, at(k)), k => size(at(k)), side); } };
}

export function onto(f, from, to) {
  let a = 0, b = 1; const at = v => from.map((x, k) => x + (to[k] - x) * v);
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (f(...at(m)) > 0) a = m; else b = m; }
  return at(a);
}

export function tightBounds(object, poseAt, times, pad = 0) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], meshes = []; object.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const t of times) {
    poseAt(t); object.updateMatrixWorld(true);
    for (const o of meshes) {
      const e = o.matrixWorld.elements, p = o.geometry.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = e[k] * p[i] + e[4 + k] * p[i + 1] + e[8 + k] * p[i + 2] + e[12 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    }
  }
  poseAt(0); object.updateMatrixWorld(true);
  return new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)).expandByScalar(pad);
}
