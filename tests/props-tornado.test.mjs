// Tornado prop: finite, light, stands on the floor, rope is thinner than the full funnel, same picture after a time jump, dispose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

function make() {
  const mod = catalog.props.tornado, p = {};
  for (const [k, s] of Object.entries(mod.meta.params)) p[k] = s.default;
  return mod.build(p, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => c });
}
const solidMeshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
function pose(inst, t, strength, spin) { inst.update(t, { opacity: 1, params: { strength, spin } }); inst.object.updateMatrixWorld(true); }
function box(inst) {
  const b = new THREE.Box3(), v = new THREE.Vector3();
  for (const m of solidMeshes(inst)) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) b.expandByPoint(v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)); }
  return b;
}
function sig(inst) { const o = []; inst.object.traverse(c => o.push(c.visible, ...c.position.toArray(), c.rotation.x, c.rotation.y, c.rotation.z, ...c.scale.toArray())); return o; }

test('tornado: registered with two animatables, finite, under 15000 triangles', () => {
  assert.deepEqual(Object.keys(catalog.props.tornado.meta.animatable), ['strength', 'spin']);
  const inst = make();
  let tris = 0; for (const m of solidMeshes(inst)) tris += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3;
  assert.ok(tris < 15000, `triangles ${tris}`);
  for (const [s, sp] of [[0, 0], [0, 3], [0.5, 1], [1, 0], [1, 3]]) for (let t = 0; t < 12; t += 1.7) {
    pose(inst, t, s, sp);
    for (const x of sig(inst)) assert.ok(typeof x === 'boolean' || Number.isFinite(x));
  }
});

test('tornado: funnel stays on the ground, rope is thinner than the full funnel', () => {
  const inst = make(); const wid = {};
  for (const s of [0, 1]) {
    pose(inst, 3, s, 1);
    const funnel = inst.object.children[0], b = new THREE.Box3().setFromObject(funnel);
    assert.ok(b.min.y > -0.02 && b.min.y < 0.1, `foot height ${b.min.y}`);
    wid[s] = b.max.x - b.min.x;
  }
  assert.ok(wid[0] < wid[1] * 0.6, `rope ${wid[0]} vs full ${wid[1]}`);
});

test('tornado: same picture after a time jump; spin 0 freezes the turning', () => {
  const inst = make();
  pose(inst, 3.3, 0.7, 1.5); const a = sig(inst);
  pose(inst, 9.1, 0.2, 0.5); pose(inst, 3.3, 0.7, 1.5);
  assert.deepEqual(sig(inst), a);
  const f = inst.object.children[0].children[0].children[0].children[0]; // first segment, tilt group
  pose(inst, 1, 1, 0); const r1 = f.children[0].rotation.y; pose(inst, 5, 1, 0);
  assert.equal(f.children[0].rotation.y, r1);
});

test('tornado: dispose frees everything', () => {
  const inst = make(), freed = new Set();
  for (const m of solidMeshes(inst)) { m.geometry.addEventListener('dispose', () => freed.add(m.geometry)); const mm = m.material; mm.addEventListener('dispose', () => freed.add(mm)); }
  inst.dispose();
  assert.ok(freed.size >= 4);
});
