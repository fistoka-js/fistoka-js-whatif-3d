// cactus: every kind and param extreme builds in Node, stays in its box and under the triangle limit; water and bloom change the picture smoothly and are pure functions of t; writer text present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const P = catalog.props.cactus, DEF = Object.fromEntries(Object.entries(P.meta.params).map(([k, p]) => [k, p.default]));
const build = extra => P.build({ ...DEF, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const tris = inst => meshes(inst).reduce((n, o) => n + o.geometry.index.count / 3, 0);
const dist = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
const KINDS = [{ kind: 'saguaro', arms: 0 }, { kind: 'saguaro', arms: 2 }, { kind: 'saguaro', arms: 4, flowers: true }, { kind: 'barrel' }, { kind: 'barrel', flowers: true }];
const GRID = [0, 0.5, 1].flatMap(water => [0, 0.5, 1].map(bloom => ({ water, bloom })));

test('every kind and extreme: finite, at most 15000 triangles, inside its box, the same after a jump', () => {
  for (const k of KINDS) {
    const inst = build(k), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(tris(inst) <= 15000, `${JSON.stringify(k)}: ${tris(inst)} triangles`);
    for (const p of GRID) for (const t of [0, 1.7, 6.2]) {
      pose(inst, t, p); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${JSON.stringify(k)} ${JSON.stringify(p)}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${JSON.stringify(k)} ${JSON.stringify(p)} t${t}: leaves its box`);
    }
    pose(inst, 3.3, GRID[4]); const there = corners(inst); pose(inst, 9.1, GRID[2]); pose(inst, 3.3, GRID[4]);
    assert.deepEqual(corners(inst), there, `${JSON.stringify(k)}: not the same after a jump`);
    inst.dispose();
  }
});

test('water changes the body smoothly (thinner and more folded when dry); bloom moves only flowers, smoothly', () => {
  const inst = build({ arms: 2, flowers: true }); let prev = null, total = 0;
  for (const water of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) { pose(inst, 1, { water, bloom: 1 }); const c = corners(inst); if (prev) { const d = dist(prev, c); assert.ok(d < 0.03, `water step jumps ${d}`); total += d; } prev = c; }
  assert.ok(total > 0.03, 'water changes nothing');
  prev = null; total = 0;
  for (const bloom of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) { pose(inst, 1, { water: 1, bloom }); const c = corners(inst); if (prev) { const d = dist(prev, c); assert.ok(d < 0.05, `bloom step jumps ${d}`); total += d; } prev = c; }
  assert.ok(total > 0.05, 'bloom changes nothing');
  // bloom does not touch the body: without flowers the picture does not change at all
  const plain = build({ flowers: false }); pose(plain, 1, { water: 1, bloom: 0 }); const a = corners(plain); pose(plain, 1, { water: 1, bloom: 1 });
  assert.deepEqual(corners(plain), a, 'bloom changed a cactus without flowers');
  inst.dispose(); plain.dispose();
});

test('writer text: summary, notes, every param and animatable documented', () => {
  const m = P.meta;
  assert.ok(m.summary.length < 110 && m.notes && m.notes.length > 20);
  for (const [k, s] of [...Object.entries(m.params), ...Object.entries(m.animatable)]) assert.ok(s.doc, `${k} has a doc`);
  assert.deepEqual(Object.keys(m.animatable), ['water', 'bloom']);
});
