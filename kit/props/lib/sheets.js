// Shared by flower and leaf: collects many small curved sheets and tubes into one mesh whose points can be moved again every frame.
// Exports: Sheets(THREE) -> { grid(nu, nv, at(u, v) -> [x, y, z], info(u, v) -> [aC x, y, z, shade, flag, flag], round), geo(), move() }.
//   u, v run 0..1; the front of a sheet is on the side of du x dv. round joins v = 1 to v = 0 (a tube). info feeds painted() in quadruped.js.
//   move() calls every at() again and works out the normals; geo() builds the geometry (once).

export function Sheets(THREE) {
  const parts = [], idx = []; let count = 0, geo = null;
  const move = () => {
    const P = geo.attributes.position; let k = 0;
    for (const { nu, nv, cols, at } of parts) for (let i = 0; i <= nu; i++) for (let j = 0; j < cols; j++) { const p = at(i / nu, j / nv); P.array[k++] = p[0]; P.array[k++] = p[1]; P.array[k++] = p[2]; }
    P.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
  };
  return {
    move,
    grid(nu, nv, at, info, round = false) {
      const cols = round ? nv : nv + 1, k = (i, j) => count + i * cols + (round ? j % nv : j);
      const point = i => { const a = at(i / nu, 0); return [0.23, 0.61, 1].every(v => at(i / nu, v).every((x, d) => Math.abs(x - a[d]) < 1e-5)); }, ends = [point(0), point(nu)];   // a pointed end needs half as many triangles
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (i || !ends[0]) idx.push(k(i, j), k(i + 1, j), k(i, j + 1)); if (i < nu - 1 || !ends[1]) idx.push(k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)); }
      count += (nu + 1) * cols; parts.push({ nu, nv, cols, at, info });
    },
    geo() {
      geo = new THREE.BufferGeometry(); const C = new Float32Array(count * 3), S = new Float32Array(count * 3); let k = 0;
      for (const { nu, nv, cols, info } of parts) for (let i = 0; i <= nu; i++) for (let j = 0; j < cols; j++, k += 3) { const a = info(i / nu, j / nv); C.set(a.slice(0, 3), k); S.set([a[3] ?? 1, a[4] ?? 0, a[5] ?? 0], k); }
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); geo.setAttribute('aC', new THREE.BufferAttribute(C, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(S, 3));
      geo.setIndex(idx); move(); return geo;
    },
  };
}
