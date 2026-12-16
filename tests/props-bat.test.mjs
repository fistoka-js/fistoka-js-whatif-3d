// bat: every species and pose builds in Node, stays finite and inside its bounds at every flap/spread, flap and spread change the picture smoothly, same after a jump in time, writer text present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.bat.meta;
const build = extra => catalog.props.bat.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const KINDS = ['fruit', 'big-eared'].flatMap(species => ['flying', 'hanging'].map(p => ({ species, pose: p })));
const GRID = [0, 0.5, 1].flatMap(flap => [0, 0.3, 0.7, 1].map(spread => ({ flap, spread })));

test('bat: every kind and pose is finite, at most 15000 triangles, inside its bounds, the same after a jump', () => {
  assert.equal(KINDS.length, 4);
  for (const kind of KINDS) {
    const inst = build(kind), tag = JSON.stringify(kind), box = inst.bounds.clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) <= 15000, `${tag}: triangles`);
    const seen = new THREE.Box3();
    for (const p of GRID) for (const t of [0, 0.19, 0.5, 1.37, 6.2]) {
      pose(inst, t, p); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${tag} ${JSON.stringify(p)}: not a number`);
      for (let i = 0; i < c.length; i += 3) { v.set(c[i], c[i + 1], c[i + 2]); seen.expandByPoint(v); assert.ok(box.containsPoint(v), `${tag} ${JSON.stringify(p)} t${t}: leaves its bounds`); }
    }
    const big = inst.bounds.getSize(new THREE.Vector3()), got = seen.getSize(new THREE.Vector3());
    assert.ok(got.x > 0.6 * big.x && got.y > 0.6 * big.y && got.z > 0.6 * big.z, `${tag}: bounds far bigger than the shape`);
    pose(inst, 3.3, GRID[5]); const there = corners(inst); pose(inst, 9.1, GRID[2]); pose(inst, 3.3, GRID[5]); assert.deepEqual(corners(inst), there, `${tag}: not the same after a jump`);
    inst.dispose();
  }
});

test('bat: flap and spread change the picture, smoothly', () => {
  const inst = build({}), far = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
  pose(inst, 0.15, { flap: 0, spread: 1 }); const still = corners(inst); pose(inst, 0.15, { flap: 1, spread: 1 }); assert.ok(far(still, corners(inst)) > 0.1, 'flap does nothing');
  pose(inst, 0.15, { flap: 0, spread: 1 }); pose(inst, 0.55, { flap: 0, spread: 1 }); assert.ok(far(still, corners(inst)) < 1e-9, 'flap 0 still moves');
  pose(inst, 0.15, { flap: 1, spread: 0 }); const folded = corners(inst); assert.ok(far(still, folded) > 0.1, 'spread does nothing');
  for (const key of ['flap', 'spread']) { // a small step in the value or in t moves nothing by more than a small amount
    let prev = null; for (let k = 0; k <= 20; k++) { pose(inst, 0.3, { flap: 1, spread: 1, [key]: k / 20 }); const c = corners(inst); if (prev) assert.ok(far(prev, c) < 0.12, `${key}: jumps`); prev = c; }
  }
  let prev = null; for (let k = 0; k <= 120; k++) { pose(inst, k / 60, { flap: 1, spread: 1 }); const c = corners(inst); if (prev) assert.ok(far(prev, c) < 0.16, 'beat: jumps between frames'); prev = c; }
  const wide = box => box.getSize(new THREE.Vector3()).length();
  pose(inst, 0.15, { flap: 0, spread: 1 }); const open = wide(new THREE.Box3().setFromObject(inst.object, true)); pose(inst, 0.15, { flap: 0, spread: 0 });
  assert.ok(wide(new THREE.Box3().setFromObject(inst.object, true)) < 0.7 * open, 'folded wings are not much smaller');
  inst.dispose();
});

test('bat: writer text is present and says what it cannot do', () => {
  assert.ok(meta.summary.length < 110 && /bat/i.test(meta.summary) && /flap/i.test(meta.summary));
  assert.ok(/sound|echo/i.test(meta.notes) && /fixed/i.test(meta.notes), 'notes name the limits');
  for (const [k, p] of [...Object.entries(meta.params), ...Object.entries(meta.animatable)]) assert.ok(p.doc && p.doc.length < 200, `${k} doc`);
  assert.deepEqual(Object.keys(meta.animatable).sort(), ['flap', 'spread']);
  assert.equal(typeof meta.floats, 'function'); assert.equal(meta.floats({ pose: 'flying' }), true); assert.equal(meta.floats({ pose: 'hanging' }), false);
});
