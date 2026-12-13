// Shared by shark and elephant: a smooth skin for a distance function, with evenly spread points, plus skin bumps drawn in the shader.
// Exports: evenSkin(f, { lo, hi, step, back, pull }) -> { P: points, N: normals, idx, around: neighbours of each point },
//          tightBounds(object, poseAt, times, pad) -> Box3 round every point at those times (sampledBounds is looser for a turned object),
//          bumpy(m, key) -> the painted() material m, whose coat() may also set gH, the height of the skin (in the prop's own units).
// back turns a place in the mesher's room into a real place (see focus in quadruped.js), so thin parts can get more triangles.

import * as THREE from 'three';
import { slope, solidMesh } from './solidMesh.js';

const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

export function evenSkin(f, { lo, hi, step, back = p => p, pull = 0.4 }) {
  const P = [], idx = [], id = new Map(), at = (x, y, z) => f(...back([x, y, z]));
  for (const q of solidMesh(at, lo, hi, step).skin) { if (!id.has(q)) { id.set(q, P.length); P.push(back(q)); } idx.push(id.get(q)); }
  const around = P.map(() => new Set());
  for (let i = 0; i < idx.length; i += 3) for (let q = 0; q < 3; q++) { const a = idx[i + q], b = idx[i + (q + 1) % 3]; around[a].add(b); around[b].add(a); }
  // Each point slides toward the middle of its neighbours and back onto the surface.
  for (let r = 0; r < 4; r++) for (let i = 0; i < P.length; i++) {
    const p = P[i], m = [0, 0, 0]; for (const o of around[i]) for (let q = 0; q < 3; q++) m[q] += P[o][q] / around[i].size;
    for (let q = 0; q < 3; q++) p[q] += (m[q] - p[q]) * 0.5;
    for (let z = 0; z < 2; z++) { const g = slope(f, p, 0.06), s = Math.max(-pull, Math.min(pull, f(...p) / Math.max(0.2, g[0] ** 2 + g[1] ** 2 + g[2] ** 2))); for (let q = 0; q < 3; q++) p[q] -= g[q] * s; }
  }
  // A triangle folded back in a tight crease opens as its corners move to the middle of their neighbours.
  const N = P.map(p => unit(slope(f, p, 0.12)));
  for (let r = 0; r < 12; r++) {
    const bad = new Set(), mean = P.map(() => [0, 0, 0]);
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(q => P[idx[i + q]]), u = b.map((v, q) => v - a[q]), w = c.map((v, q) => v - a[q]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; let s = 0;
      for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { s += m[q] * N[idx[i + k]][q]; mean[idx[i + k]][q] += m[q]; }
      if (s < 0) for (let k = 0; k < 3; k++) bad.add(idx[i + k]);
    }
    if (!bad.size) break;
    for (const i of bad) { N[i] = unit(mean[i]); const p = [0, 0, 0]; for (const o of around[i]) for (let q = 0; q < 3; q++) p[q] += P[o][q] / around[i].size; P[i] = p; }
  }
  return { P, N, idx, around };
}

export function tightBounds(object, poseAt, times, pad = 0) {
  const box = new THREE.Box3(), p = new THREE.Vector3();
  for (const t of times) {
    poseAt(t); object.updateMatrixWorld(true);
    object.traverse(o => { if (o.isMesh) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) box.expandByPoint(p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); });
  }
  poseAt(0); object.updateMatrixWorld(true);
  return box.expandByScalar(pad);
}

// The light follows gH as three.js does with a bump map; the size of the prop on screen is taken out by comparing vC with the view.
export function bumpy(m, key) {
  const paint = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    paint(s);
    s.fragmentShader = 'float gH = 0.0;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 bx = -dFdx(vViewPosition), by = -dFdy(vViewPosition), r1 = cross(by, normal), r2 = cross(normal, bx); float det = dot(bx, r1), big = (length(bx) + length(by)) / max(1e-6, length(dFdx(vC)) + length(dFdy(vC)));
  vec3 flat0 = normal; normal = normalize(abs(det) * normal - sign(det) * (dFdx(gH) * r1 + dFdy(gH) * r2) * big);
  normal = normalize(mix(flat0, normal, smoothstep(0.05, 0.5, dot(flat0, normalize(vViewPosition))))); }          // seen at a slant, bumps only sparkle`);
  };
  m.customProgramCacheKey = () => 'kit-animal-' + key;
  return m;
}
