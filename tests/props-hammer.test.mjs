// hammer: every handle and swing value builds in Node; triangle limit; stays inside its bounds; swing is smooth, rotates
// about the handle end, and is a pure function of t and swing; writer-facing text present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const P = catalog.props.hammer, defaults = Object.fromEntries(Object.entries(P.meta.params).map(([k, p]) => [k, p.default]));
const build = extra => P.build({ ...defaults, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, swing) => { inst.update(t, { params: { swing } }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const headPos = inst => { const b = new THREE.Box3().setFromObject(inst.object); return b.getCenter(new THREE.Vector3()); };

test('every handle and swing: finite, at most 15000 triangles, inside bounds, the same after a jump', () => {
  for (const handle of P.meta.params.handle.values) {
    const inst = build({ handle }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) <= 15000, `${handle}: too many triangles`);
    for (const s of [0, 0.1, 0.33, 0.5, 0.9, 1]) for (const t of [0, 4.2]) {
      pose(inst, t, s); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${handle} swing ${s}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${handle} swing ${s}: leaves its bounds`);
    }
    pose(inst, 3.3, 0.7); const there = corners(inst); pose(inst, 9.1, 0.1); pose(inst, 3.3, 0.7);
    assert.deepEqual(corners(inst), there, `${handle}: not the same after a jump`);
    pose(inst, 1, 0.5); const a = corners(inst); pose(inst, 80, 0.5); assert.deepEqual(corners(inst), a, `${handle}: depends on t`);
    inst.dispose();
  }
});

test('swing turns about the handle end (the butt stays put) and moves the head smoothly from back to struck', () => {
  const inst = build({});
  const butt = s => { pose(inst, 0, s); return corners(inst).reduce((m, _, i, c) => (i % 3 === 0 && c[i + 1] < 0.002 && Math.hypot(c[i], c[i + 2]) < 0.1 ? m + 1 : m), 0); };
  assert.ok(butt(0) > 0 && butt(1) > 0, 'handle end moved away from the origin');
  let prev = null, steps = [];
  for (let k = 0; k <= 20; k++) { pose(inst, 0, k / 20); const c = headPos(inst); if (prev) steps.push(c.distanceTo(prev)); prev = c.clone(); }
  assert.ok(Math.max(...steps) < 0.12, `jump between close swing values: ${Math.max(...steps)}`);
  pose(inst, 0, 0); const x0 = headPos(inst).x; pose(inst, 0, 1); const x1 = headPos(inst).x;
  assert.ok(x0 < -0.1 && x1 > 0.2, `head should go from left (${x0}) to right (${x1})`);
  pose(inst, 0, 0.33); assert.ok(Math.abs(headPos(inst).x) < 0.2, 'default swing is upright');
  inst.dispose();
});

test('writer-facing text is present', () => {
  assert.ok(P.meta.summary.length > 20 && P.meta.summary.length < 140);
  assert.ok(P.meta.animatable.swing.doc.length > 10);
  for (const p of Object.values(P.meta.params)) assert.ok(p.doc.length > 5);
});
