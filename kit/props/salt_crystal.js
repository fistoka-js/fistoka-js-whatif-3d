// Prop: salt_crystal. A small heap of table salt seen up close: many little translucent-white cubic grains (the real NaCl
// crystal shape), each a slightly different size, squashed a little differently and tipped at its own angle, with faint
// pale edges; a few stray grains lie round the heap.
// Exports: meta, build(params, ctx). All grains share one instanced cube; the faint edges are one merged line set.

import * as THREE from 'three';

export const meta = {
  name: 'salt_crystal',
  summary: 'A little heap of salt grains: many small translucent-white cubes with faint edges, as table salt looks up close.',
  notes: 'Salt grains are tiny cubes: use this for salt, sodium chloride, or any cubic crystal. "count" = how many grains (1 = one big cube crystal). Sits on the ground.',
  tags: ['object', 'chemistry', 'crystal'],
  floats: false,
  params: {
    color: { type: 'color', default: '#f2f6fb', doc: 'colour of the grains (white by default)' },
    count: { type: 'int', min: 1, max: 200, default: 90, doc: 'how many grains (1 = a single big cube crystal)' },
  },
  animatable: {},
};

// Box axes (3 unit vectors as arrays) of a rotation.
const axes = q => { const el = new THREE.Matrix4().makeRotationFromQuaternion(q).elements; return [[el[0], el[1], el[2]], [el[4], el[5], el[6]], [el[8], el[9], el[10]]]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Exact oriented-box overlap (separating-axis test, 15 axes): true if the two boxes cut into each other by more than 1e-6.
const overlaps = (A, ha, ax, ay, az, B, hb, bx, by, bz) => {
  const t = [bx - ax, by - ay, bz - az], L = [...A, ...B];
  for (const u of A) for (const w of B) { const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = Math.hypot(...c); if (m > 1e-6) L.push(c.map(x => x / m)); }
  for (const l of L) {
    let ra = 0, rb = 0;
    for (let i = 0; i < 3; i++) { ra += ha[i] * Math.abs(dot(A[i], l)); rb += hb[i] * Math.abs(dot(B[i], l)); }
    if (Math.abs(dot(t, l)) >= ra + rb - 1e-6) return false;
  }
  return true;
};

export function build(params, ctx) {
  const n = Math.max(1, Math.min(200, params.count | 0));
  const mat = ctx.mat.solid(ctx.color(params.color), { rough: 0.2, rim: 0.7, transparent: true, opacity: 0.78 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x9fb2c8, transparent: true, opacity: 0.55 });
  const cube = new THREE.BoxGeometry(1, 1, 1), edgeSrc = new THREE.EdgesGeometry(cube);
  const grains = new THREE.InstancedMesh(cube, mat, n);
  // Grain size shrinks as there are more of them, so the heap stays about the same size (one grain = one big cube).
  const g = n === 1 ? 1 : Math.min(0.2, 0.62 / Math.sqrt(n)), R = 0.5 - g * 0.6, placed = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), tint = new THREE.Color();
  const ep = edgeSrc.attributes.position, lines = new Float32Array(n * ep.count * 3), v = new THREE.Vector3();
  const zero = new THREE.Vector3(), corners = [];
  for (let c = 0; c < 8; c++) corners.push(new THREE.Vector3(c & 1 ? 0.5 : -0.5, c & 2 ? 0.5 : -0.5, c & 4 ? 0.5 : -0.5));
  // Height range [low, high] of the grain's box along the vertical line through (x, z), or null if the line misses it. inv = world-to-box matrix.
  const span = (inv, x, z) => {
    const o = new THREE.Vector3(x, 0, z).applyMatrix4(inv), d = new THREE.Vector3(inv.elements[4], inv.elements[5], inv.elements[6]);   // d = world "up" in the box's own frame
    let t0 = -1e9, t1 = 1e9;
    for (const ax of ['x', 'y', 'z']) {
      if (Math.abs(d[ax]) < 1e-9) { if (Math.abs(o[ax]) > 0.5) return null; continue; }
      const u = (-0.5 - o[ax]) / d[ax], w = (0.5 - o[ax]) / d[ax];
      t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
    }
    return t0 <= t1 ? [t0, t1] : null;
  };
  for (let i = 0; i < n; i++) {
    const stray = n > 8 && i >= n - Math.round(n * 0.08);                        // the last few lie loose round the heap
    const a = ctx.rng() * Math.PI * 2;
    let r = stray ? R * (1.0 + 0.25 * ctx.rng()) : R * ctx.rng() * 0.92;      // more near the middle, so the heap has a full top
    const k = n === 1 ? 1 : g * (0.65 + 0.6 * ctx.rng());
    sc.set(k * (0.9 + 0.2 * ctx.rng()), k * (0.85 + 0.25 * ctx.rng()), k * (0.9 + 0.2 * ctx.rng()));
    e.set(n === 1 ? 0.25 : (ctx.rng() - 0.5) * 1.2, ctx.rng() * Math.PI, n === 1 ? 0.15 : (ctx.rng() - 0.5) * 1.2); q.setFromEuler(e);
    // Each grain drops straight down until a real corner of it touches the top of a grain below (or a corner of that grain
    // touches its underside), or it reaches the floor, so none hang in mid-air. If that spot is piled higher than the low
    // cone the heap should have, slide the grain outward until it fits.
    const drop = rr => {                                                          // where the grain comes to rest at radius rr, and which grain holds it up
      const rot = new THREE.Matrix4().compose(zero, q, sc), cs = corners.map(c => c.clone().applyMatrix4(rot)), hy = Math.max(...cs.map(c => -c.y));
      const px = Math.cos(a) * rr, pz = Math.sin(a) * rr, own = new THREE.Matrix4().compose(p.set(px, 0, pz), q, sc).invert();
      let cy = hy, sup = null;
      for (const s of placed) {
        if (Math.hypot(px - s.x, pz - s.z) > k + s.k) continue;
        for (const c of cs) { const t = span(s.inv, px + c.x, pz + c.z); if (t && t[1] - c.y > cy) { cy = t[1] - c.y; sup = s; } }
        for (const w of s.cs) { const t = span(own, w.x, w.z); if (t && w.y - t[0] > cy) { cy = w.y - t[0]; sup = s; } }
      }
      // Exact check (separating-axis test): lift the grain until it truly overlaps none, so edges cannot cut through edges either.
      // Two convex boxes overlap along a vertical line over one stretch only, so find its top end and rest the grain there.
      const A = axes(q), h = [sc.x / 2, sc.y / 2, sc.z / 2], rad = sc.length() / 2;
      const near = placed.filter(s => Math.hypot(px - s.x, pz - s.z) <= rad + s.rad);
      const hit = (s, y) => overlaps(A, h, px, y, pz, s.A, s.h, s.x, s.y, s.z);
      for (let moved = true, pass = 0; moved && pass < 50; pass++) {
        moved = false;
        for (const s of near) {
          if (!hit(s, cy)) continue;
          let lo = cy, st = 0.01, hi = cy + st;
          while (hit(s, hi)) { lo = hi; st *= 2; hi += st; }
          for (let b = 0; b < 30; b++) { const mid = (lo + hi) / 2; if (hit(s, mid)) lo = mid; else hi = mid; }
          cy = hi; sup = s; moved = true;
        }
      }
      return { px, pz, cy, hy, sup };
    };
    let d = drop(r);
    while (!(n === 1 || stray || d.cy - d.hy <= 0.34 * Math.max(0, 1 - r / R) || r > R * 1.1)) d = drop(r += R * 0.04);
    // A grain that lands on another is turned to the same lie (spun about that grain's most upright axis), so it sits flat on a
    // face of it instead of balancing on a corner.
    // If another grain ends up holding it instead, shift it a little and try again (a few times).
    let flat = false;
    for (let t = 0; t < 8 && !flat && d.sup && d.cy > d.hy + 1e-6; t++) {
      const sup = d.sup, ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => new THREE.Vector3(...v).applyQuaternion(sup.q)).sort((u, w) => Math.abs(w.y) - Math.abs(u.y))[0];
      q.copy(sup.q).premultiply(new THREE.Quaternion().setFromAxisAngle(ax, ctx.rng() * Math.PI * 2));
      d = drop(r);
      flat = d.sup === sup;
      if (!flat) d = drop(r += (ctx.rng() - 0.3) * R * 0.08);
    }
    // Still only balanced on a corner: slide it outward until it lies on the floor instead.
    while (d.sup && !flat && d.cy > d.hy + 1e-6 && r < R * 1.4) d = drop(r += R * 0.04);
    const { px, pz, cy } = d;
    p.set(px, cy, pz); m4.compose(p, q, sc);
    placed.push({ x: px, y: cy, z: pz, A: axes(q), h: [sc.x / 2, sc.y / 2, sc.z / 2], rad: sc.length() / 2, k, q: q.clone(), inv: m4.clone().invert(), cs: corners.map(c => c.clone().applyMatrix4(m4)) });
    grains.setMatrixAt(i, m4);
    grains.setColorAt(i, tint.setScalar(0.88 + 0.12 * ctx.rng()));               // some grains a touch greyer, as real salt
    for (let j = 0; j < ep.count; j++) v.fromBufferAttribute(ep, j).multiplyScalar(1.004).applyMatrix4(m4).toArray(lines, (i * ep.count + j) * 3);
  }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(lines, 3));
  const group = new THREE.Group(); group.add(grains, new THREE.LineSegments(eg, edgeMat));
  grains.computeBoundingBox(); grains.computeBoundingSphere(); eg.computeBoundingBox();
  return {
    object: group,
    bounds: eg.boundingBox.clone(),   // the edge lines trace every grain (the engine would otherwise measure the one shared unit cube)
    setColor(hex) { mat.color.setHex(hex); },
    dispose() { cube.dispose(); edgeSrc.dispose(); eg.dispose(); mat.dispose(); edgeMat.dispose(); },
  };
}
