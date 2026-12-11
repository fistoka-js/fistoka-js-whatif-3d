// A smooth, rounded, lumpy ball of ice (radius about 1), for round_hail and round_hailstone. lump = how far the radius may vary (0.1 = 10%); keep it low on coarse meshes or the outline gets straight sides.
// Exports: roundIce(detail, rng, lump) -> indexed BufferGeometry with smooth normals.

import * as THREE from 'three';
import { fbm } from './noise.js';

export function roundIce(detail, rng, lump = 0.1) {
  const src = new THREE.IcosahedronGeometry(1, detail), p = src.attributes.position;
  // Icosahedra come with every corner copied per face; weld them so the normals are smooth (rounded, not faceted).
  const seen = new Map(), verts = [], index = [];
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(c => Math.round(c * 1e4)).join(',');
    if (!seen.has(k)) { seen.set(k, verts.length / 3); verts.push(p.getX(i), p.getY(i), p.getZ(i)); }
    index.push(seen.get(k));
  }
  src.dispose();
  // Broad soft lumps: the radius follows smooth noise over the direction, so the outline is not a perfect ball.
  const seed = Math.floor(rng() * 1000), v = new THREE.Vector3();
  for (let i = 0; i < verts.length; i += 3) {
    v.fromArray(verts, i);
    v.multiplyScalar(1 + lump * (2 * fbm(seed, v.x * 1.3 + 7, v.y * 1.3 + 7, v.z * 1.3 + 7, 2) - 1)).toArray(verts, i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
