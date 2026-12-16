// tent: triangle limit, bounds, finite, same after a jump; door param opens the flap smoothly and purely in t; writer text (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as tent from '../kit/props/tent.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const defaults = Object.fromEntries(Object.entries(tent.meta.params).map(([k, p]) => [k, p.default]));
const build = extra => tent.build({ ...defaults, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const DOORS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

test('every shape and door value: finite, at most 15000 triangles, inside its box, the same after a jump', () => {
  for (const shape of tent.meta.params.shape.values) {
    const inst = build({ shape }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) <= 15000, `${shape}: too many triangles`);
    for (const door of DOORS) for (const t of [0, 1.7, 6.2, 11.9]) {
      pose(inst, t, { door }); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${shape} door ${door}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${shape} door ${door} t${t}: leaves its box`);
    }
    pose(inst, 3.3, { door: 0.5 }); const there = corners(inst); pose(inst, 9.1, { door: 1 }); pose(inst, 3.3, { door: 0.5 }); assert.deepEqual(corners(inst), there, `${shape}: not the same after a jump`);
    inst.dispose();
  }
});

test('door: the flap swings out smoothly; shut is the same at any time', () => {
  const inst = build({}), flap = meshes(inst).find(o => o.parent !== inst.object);
  const frontZ = () => { const b = new THREE.Box3().setFromObject(flap); return -(b.min.x + b.max.x) / 2; }; // flap centre moves left
  let prev = -Infinity;
  for (const door of [0, 0.2, 0.4, 0.6, 0.8, 1]) { pose(inst, 0, { door }); const z = frontZ(); assert.ok(z > prev, `door ${door}: flap not further open`); prev = z; }
  let last = null;
  for (let door = 0; door <= 1.0001; door += 0.01) { pose(inst, 2, { door }); const z = frontZ(); if (last !== null) assert.ok(Math.abs(z - last) < 0.03, `door ${door}: jumps`); last = z; }
  pose(inst, 0, { door: 0 }); const shut0 = corners(inst); pose(inst, 5.5, { door: 0 }); assert.deepEqual(corners(inst), shut0, 'shut flap moves with time');
  pose(inst, 0, { door: 1 }); const open0 = corners(inst); pose(inst, 5.5, { door: 1 }); assert.notDeepEqual(corners(inst), open0, 'open flap has no idle sway');
  inst.dispose();
});

test('writer-facing text is present and honest', () => {
  assert.equal(tent.meta.name, 'tent');
  assert.ok(tent.meta.summary.length > 20 && tent.meta.summary.length < 110, 'summary length');
  for (const p of [...Object.values(tent.meta.params), ...Object.values(tent.meta.animatable)]) assert.ok(p.doc && p.doc.length > 5, 'param doc');
  assert.deepEqual(Object.keys(tent.meta.animatable), ['door']);
});
