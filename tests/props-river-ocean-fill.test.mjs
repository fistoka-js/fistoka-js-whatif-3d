// river and ocean_surface fill the whole frame: the land/sea runs on far past the size box, the far edges fade into a dark haze, old params still work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../kit/engine/registry.js';

async function mk(name, params) {
  const THREE = await import('three'), mat = await import('../kit/engine/materials.js'), { makeRng } = await import('../kit/engine/rng.js');
  return catalog.props[name].build(params, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
}
const meshes = o => { const m = []; o.traverse(x => { if (x.geometry && x.geometry.getAttribute('position')) m.push(x); }); return m; };

for (const [name, params, update] of [['ocean_surface', { color: '#2b8fd6' }, { wave: 0.3 }], ['river', {}, {}]]) {
  test(`${name}: runs on past the size box, finite, far edge fades to dark, still animates`, async () => {
    const inst = await mk(name, params); inst.update(1, { params: update });
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const m of meshes(inst.object)) {
      const p = m.geometry.attributes.position, c = m.geometry.attributes.color;
      for (let i = 0; i < p.count; i++) {
        assert.ok([p.getX(i), p.getY(i), p.getZ(i), c.getX(i), c.getY(i), c.getZ(i)].every(Number.isFinite), 'finite');
        minX = Math.min(minX, p.getX(i)); maxX = Math.max(maxX, p.getX(i)); minZ = Math.min(minZ, p.getZ(i)); maxZ = Math.max(maxZ, p.getZ(i));
      }
    }
    assert.ok(minX < -3 && maxX > 3 && minZ < -20 && maxZ > 4, `${name} edge would show: x ${minX}..${maxX} z ${minZ}..${maxZ}`);
    const top = meshes(inst.object)[0].geometry, p = top.attributes.position, c = top.attributes.color;
    let far = 1e9, near = 0;   // the far back corner is dark, the middle is brighter
    for (let i = 0; i < p.count; i++) { const l = c.getX(i) + c.getY(i) + c.getZ(i); if (p.getZ(i) < -30) far = Math.min(far, l); if (Math.abs(p.getX(i)) < 0.1 && Math.abs(p.getZ(i)) < 0.1) near = Math.max(near, l); }
    assert.ok(far < 0.5 && far < near, `far edge not faded: far ${far} near ${near}`);
    assert.ok(inst.bounds, 'framing box kept');
    const tris = meshes(inst.object).reduce((n, m) => n + m.geometry.index.count / 3, 0);
    assert.ok(tris <= 15000, `${tris} triangles, over the 15,000 budget`);
    inst.dispose();
  });
}

test('river: the water lies on top of the land all along its length (no land poking through it, no gaps, not floating)', async () => {
  const inst = await mk('river', {}); inst.update(2.3, { params: {} });
  const [land, water] = meshes(inst.object).map(m => m.geometry);
  // The land's top grid is (n+1) x (n+1) points in rows of one z each (the columns follow the river, so x differs row to row);
  // find the land height under a point by the grid triangle (a b c, c b d, as gridSlab splits each cell) it falls in.
  const lp = land.attributes.position, n = Math.round(-5 + Math.sqrt(24 + lp.count));   // count = (n+1)^2 + 8n
  const zs = Array.from({ length: n + 1 }, (_, j) => lp.getZ(j * (n + 1)));
  const P = (i, j) => { const k = j * (n + 1) + i; return [lp.getX(k), lp.getY(k), lp.getZ(k)]; };
  const inTri = (x, z, A, B, C) => {
    const d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]);
    const u = ((x - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (z - A[2])) / d, v = ((B[0] - A[0]) * (z - A[2]) - (x - A[0]) * (B[2] - A[2])) / d;
    return u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9 ? A[1] + u * (B[1] - A[1]) + v * (C[1] - A[1]) : null;
  };
  const landY = (x, z) => {
    let j = 0; while (j < n - 1 && zs[j + 1] < z) j++;
    for (let i = 0; i < n; i++) {
      const y = inTri(x, z, P(i, j), P(i, j + 1), P(i + 1, j)) ?? inTri(x, z, P(i + 1, j), P(i, j + 1), P(i + 1, j + 1));
      if (y !== null) return y;
    }
    return null;
  };
  const wp = water.attributes.position, across = 9;
  let buried = 0, floating = 0, missed = 0;
  for (let s = 0; s < wp.count / across; s++) for (const u of [2, 4, 6]) {
    const k = s * across + u, y = landY(wp.getX(k), wp.getZ(k));
    if (y === null) missed++;
    else if (y > wp.getY(k) - 0.0015) buried++;
    else if (wp.getY(k) - y > 0.045) floating++;
  }
  assert.equal(missed, 0, `${missed} water points with no land under them`);
  assert.equal(buried, 0, `${buried} water points buried under the land`);
  assert.equal(floating, 0, `${floating} water points floating above their channel`);
  inst.dispose();
});

test('river: in and round the size box the land is at the ground (a prop beside the box is not buried); behind it land and river rise, so the river runs downhill toward +z', async () => {
  const inst = await mk('river', {}); inst.update(0, { params: {} });
  const [land, water] = meshes(inst.object).map(m => m.geometry), floor = inst.bounds.min.y;
  const top = (-5 + Math.sqrt(24 + land.attributes.position.count) + 1) ** 2;   // the land's top grid: count = (n + 1)² + 8n
  let near = 0, far = 0;
  for (const g of [land, water]) {
    const p = g.attributes.position;
    for (let i = 0; i < (g === land ? top : p.count); i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      if (z >= -0.7) { near++; assert.ok(y <= floor + 0.015 && y >= floor - 1e-6, `land or water ${y - floor} above the ground at x ${x} z ${z}`); }
      else if (z <= -3.6) { far++; assert.ok(y >= floor + 0.3, `far land or water only ${y - floor} above the ground at x ${x} z ${z}`); }
    }
  }
  assert.ok(near > 3000 && far > 100, `points near ${near}, far ${far}`);
  const wp = water.attributes.position, across = 9;   // the water's centre line, back to front: never uphill
  for (let s = 1; s < wp.count / across; s++) assert.ok(wp.getY(s * across + 4) <= wp.getY((s - 1) * across + 4) + 1e-9, `the river climbs at z ${wp.getZ(s * across + 4)}`);
  inst.dispose();
});
