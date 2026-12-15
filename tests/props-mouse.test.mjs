// mouse: builds in every pose, within the triangle budget, finite and above the floor, run moves the legs, breathe moves the body, dispose.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.mouse.meta;
const build = pose => catalog.props.mouse.build({ color: '#a9a39b', pose },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const sig = inst => { inst.object.updateMatrixWorld(true); return meshes(inst).map(o => o.matrixWorld.elements.join(',')).join('|'); };

test('registered, short summary, animatable defaults in range', () => {
  assert.ok(meta.summary.length < 110);
  assert.deepEqual(meta.params.pose.values, ['stand', 'run', 'sit']);
  for (const a of Object.values(meta.animatable)) assert.ok(a.default >= a.min && a.default <= a.max);
});

test('every pose: under 15000 triangles, finite, nothing below the floor, same after a jump in time', () => {
  for (const pose of meta.params.pose.values) {
    const inst = build(pose), v = new THREE.Vector3();
    const tris = meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
    assert.ok(tris <= 15000, `${pose}: ${tris}`);
    let minY = Infinity;
    for (let k = 0; k < 12; k++) {
      inst.update(k * 0.4, { params: { run: k % 2, breathe: 1 } }); inst.object.updateMatrixWorld(true);
      for (const o of meshes(inst)) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z)); minY = Math.min(minY, v.y); } }
    }
    assert.ok(minY > -0.06, `${pose}: lowest point ${minY}`);
    inst.update(1.7, { params: { run: 1, breathe: 1 } }); const a = sig(inst);
    inst.update(5.1, { params: { run: 1, breathe: 1 } }); inst.update(1.7, { params: { run: 1, breathe: 1 } });
    assert.equal(sig(inst), a);
  }
});

test('run 0 holds the stand-pose feet still, run 1 swings them; breathe 0 holds the body, breathe 1 moves it', () => {
  const inst = build('stand');
  inst.update(0.3, { params: { run: 0, breathe: 0 } }); const a = sig(inst);
  inst.update(1.1, { params: { run: 0, breathe: 0 } }); assert.equal(sig(inst) === a, false, 'tail should still wave');
  inst.update(0.3, { params: { run: 0, breathe: 0 } }); const still = sig(inst);
  inst.update(0.3, { params: { run: 1, breathe: 0 } }); assert.notEqual(sig(inst), still);
  inst.update(0.3, { params: { run: 0, breathe: 0 } });
  const y0 = new THREE.Box3().setFromObject(inst.object).max.y;
  inst.update(0.3, { params: { run: 0, breathe: 1 } }); const y1 = new THREE.Box3().setFromObject(inst.object).max.y;
  assert.notEqual(y0, y1);
});

test('dispose does not throw', () => { build('sit').dispose(); });
