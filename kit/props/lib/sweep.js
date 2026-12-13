// Shared by the body props: a tube along any path whose radius can change along its length (airways, roots, axons,
// flagella), and a merge of many small geometries into one mesh (fewer draw calls).
// Exports: sweep(THREE, nSeg, nRad, radius(u)) -> { geo, set(point(u) -> [x, y, z], radius?) }  (u runs 0..1 along the
//            tube; call set again any frame to move the path, optionally with a new radius(u): positions, normals and
//            bounds are rewritten in place),
//          tube(THREE, pts, r0, r1, nSeg, nRad) -> geometry along a smooth curve through pts, radius r0 tapering to r1,
//          strap(THREE, nSeg, nRad) -> { geo, set(point(u), half(u) -> [across, thick], side) }: a tube with an oval cross-section
//            (tongue, insect legs), across = along the direction side,
//          merge(THREE, geos) -> one indexed BufferGeometry (position, normal, uv) and disposes the parts.
// Normals of sweep and tube point straight out from the path (the radius slope is ignored unless sweep gets round = true), so tubes have
// no seam; those of strap come from its faces, so they do follow the slope.

// round = true tilts the normals along the radius slope, so a tube that closes to a point (a dome) is lit as a dome.
export function sweep(THREE, nSeg, nRad, radius, round = false) {
  const n = (nSeg + 1) * (nRad + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let i = 0; i <= nSeg; i++) for (let j = 0; j <= nRad; j++) { const k = i * (nRad + 1) + j; uv[2 * k] = i / nSeg; uv[2 * k + 1] = j / nRad; }
  for (let i = 0; i < nSeg; i++) for (let j = 0; j < nRad; j++) {
    const a = i * (nRad + 1) + j, b = a + nRad + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);     // counter-clockwise seen from outside, so the faces point the way the normals do
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const rs = Array.from({ length: nSeg + 1 }, (_, i) => radius(i / nSeg));
  const P = [], T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), tmp = new THREE.Vector3();
  for (let i = 0; i <= nSeg; i++) P.push(new THREE.Vector3());
  function set(point, newRadius) {
    if (newRadius) for (let i = 0; i <= nSeg; i++) rs[i] = newRadius(i / nSeg);
    for (let i = 0; i <= nSeg; i++) P[i].fromArray(point(i / nSeg));
    for (let i = 0; i <= nSeg; i++) {
      T.subVectors(P[Math.min(nSeg, i + 1)], P[Math.max(0, i - 1)]).normalize();
      if (i === 0) { tmp.set(Math.abs(T.y) < 0.9 ? 0 : 1, Math.abs(T.y) < 0.9 ? 1 : 0, 0); N.crossVectors(T, tmp).normalize(); }
      else N.addScaledVector(T, -N.dot(T)).normalize();     // carry the frame along the path (no sudden twist)
      B.crossVectors(T, N);
      const i0 = Math.max(0, i - 1), i1 = Math.min(nSeg, i + 1), ds = P[i1].distanceTo(P[i0]), slope = round && ds > 0 ? (rs[i1] - rs[i0]) / ds : 0;
      for (let j = 0; j <= nRad; j++) {
        const a = (j / nRad) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (i * (nRad + 1) + j) * 3;
        const nx = c * N.x + s * B.x, ny = c * N.y + s * B.y, nz = c * N.z + s * B.z;
        if (slope) { const tx = nx - T.x * slope, ty = ny - T.y * slope, tz = nz - T.z * slope, l = Math.hypot(tx, ty, tz); nor[k] = tx / l; nor[k + 1] = ty / l; nor[k + 2] = tz / l; }
        else { nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz; }
        pos[k] = P[i].x + rs[i] * nx; pos[k + 1] = P[i].y + rs[i] * ny; pos[k + 2] = P[i].z + rs[i] * nz;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    geo.computeBoundingBox(); geo.computeBoundingSphere();
  }
  return { geo, set };
}

// Ends that shrink to a point are closed; the rounding of the ends comes from half(u).
export function strap(THREE, nSeg, nRad) {
  const n = (nSeg + 1) * nRad, pos = new Float32Array(n * 3), idx = [], geo = new THREE.BufferGeometry();
  for (let i = 0; i < nSeg; i++) for (let j = 0; j < nRad; j++) { const a = i * nRad + j, b = i * nRad + (j + 1) % nRad; idx.push(a, b, a + nRad, b, b + nRad, a + nRad); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, k) => k % 2 ? (k >> 1) % nRad / nRad : Math.floor((k >> 1) / nRad) / nSeg), 2)); geo.setIndex(idx);
  const T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(), side0 = new THREE.Vector3();
  function set(point, half, side) {
    const P = Array.from({ length: nSeg + 1 }, (_, i) => new THREE.Vector3(...point(i / nSeg))); side0.set(...side);
    for (let i = 0; i <= nSeg; i++) {
      T.subVectors(P[Math.min(nSeg, i + 1)], P[Math.max(0, i - 1)]).normalize(); N.crossVectors(T, side0).normalize(); S.crossVectors(N, T);
      const [a, b] = half(i / nSeg);
      for (let j = 0; j < nRad; j++) { const w = j / nRad * 2 * Math.PI, c = a * Math.cos(w), s = b * Math.sin(w), k = (i * nRad + j) * 3; pos[k] = P[i].x + c * S.x + s * N.x; pos[k + 1] = P[i].y + c * S.y + s * N.y; pos[k + 2] = P[i].z + c * S.z + s * N.z; }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
  }
  return { geo, set };
}

// A tapering tube along a smooth curve through pts ([[x, y, z], ...]).
export function tube(THREE, pts, r0, r1, nSeg = 8, nRad = 6) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const s = sweep(THREE, nSeg, nRad, u => r0 + (r1 - r0) * u);
  s.set(u => curve.getPoint(u).toArray());
  return s.geo;
}

export function merge(THREE, geos) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of geos) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, ov * 2);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.array[i] + ov;
    else for (let i = 0; i < c; i++) idx[oi + i] = ov + i;
    oi += g.index ? g.index.count : c; ov += c;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
