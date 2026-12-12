// A square patch of ground or water (x and z from -0.5 to 0.5) with a wall round its edge, so it reads as a slab of sea or land.
// Exports: gridSlab(n, floorY) -> { geo, update(heightFn), paint(topFn, floorColor) }.
// update(fn) sets the top height y = fn(x, z) and recomputes the normals; paint(fn, c) sets the colour of the top (fn(x, z, y) -> THREE.Color) and the wall's bottom edge (c).

import * as THREE from 'three';

export function gridSlab(n, floorY) {
  const vg = (n + 1) * (n + 1), loop = [];
  for (let i = 0; i < n; i++) loop.push(i);                         // z = -0.5 edge
  for (let j = 0; j < n; j++) loop.push(j * (n + 1) + n);           // x = +0.5 edge
  for (let i = n; i > 0; i--) loop.push(n * (n + 1) + i);           // z = +0.5 edge
  for (let j = n; j > 0; j--) loop.push(j * (n + 1));               // x = -0.5 edge
  const L = loop.length, total = vg + 2 * L;
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3), index = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = (j * (n + 1) + i) * 3; pos[k] = i / n - 0.5; pos[k + 2] = j / n - 0.5; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + n + 1, c = a + 1, d = b + 1;
    index.push(a, b, c, c, b, d);
  }
  for (let k = 0; k < L; k++) {
    const t0 = vg + k, t1 = vg + (k + 1) % L, b0 = vg + L + k, b1 = vg + L + (k + 1) % L;
    index.push(t0, b0, t1, t1, b0, b1);
    pos[b0 * 3] = pos[loop[k] * 3]; pos[b0 * 3 + 1] = floorY; pos[b0 * 3 + 2] = pos[loop[k] * 3 + 2];
    pos[t0 * 3] = pos[loop[k] * 3]; pos[t0 * 3 + 2] = pos[loop[k] * 3 + 2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  return {
    geo,
    update(fn) {
      for (let v = 0; v < vg; v++) pos[v * 3 + 1] = fn(pos[v * 3], pos[v * 3 + 2]);
      for (let k = 0; k < L; k++) pos[(vg + k) * 3 + 1] = pos[loop[k] * 3 + 1];
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingBox(); geo.computeBoundingSphere();
    },
    paint(fn, floorColor) {
      const c = new THREE.Color();
      for (let v = 0; v < vg; v++) fn(pos[v * 3], pos[v * 3 + 2], pos[v * 3 + 1]).toArray(col, v * 3);
      for (let k = 0; k < L; k++) {
        c.fromArray(col, loop[k] * 3).toArray(col, (vg + k) * 3);
        floorColor.toArray(col, (vg + L + k) * 3);
      }
      geo.attributes.color.needsUpdate = true;
    },
  };
}
