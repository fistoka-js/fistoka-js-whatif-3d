// chair: both looks build in Node, stay inside their box at every spin and tilt, same after a jump, move smoothly, writer text present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as chair from '../kit/props/chair.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { measure } from '../kit/engine/stage.js';

const defaults = Object.fromEntries(Object.entries(chair.meta.params).map(([k, p]) => [k, p.default]));
const build = extra => chair.build({ ...defaults, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const GRID = [0, 0.3, 1].flatMap(spin => [0, 0.5, 1].map(tilt => ({ spin, tilt })));

test('both looks: finite, at most 15000 triangles, inside the box at every spin and tilt, standing on the floor, same after a jump', () => {
  for (const look of chair.meta.params.look.values) {
    const inst = build({ look }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) <= 15000, `${look}: too many triangles`);
    for (const p of GRID) for (const t of [0, 4.4]) {
      pose(inst, t, p); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${look} ${JSON.stringify(p)}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${look} ${JSON.stringify(p)}: leaves its box`);
    }
    pose(inst, 0, { spin: 0, tilt: 0 });
    assert.ok(Math.abs(Math.min(...corners(inst).filter((_, i) => i % 3 === 1)) - box.min.y) < 1e-3, `${look}: does not stand on the box floor`);
    pose(inst, 1, GRID[4]); const there = corners(inst); pose(inst, 8, GRID[2]); pose(inst, 1, GRID[4]); assert.deepEqual(corners(inst), there, `${look}: not the same after a jump`);
    pose(inst, 9, GRID[4]); assert.deepEqual(corners(inst), there, `${look}: depends on t`);
    inst.dispose();
  }
});

test('spin and tilt move the picture smoothly and by the documented amount', () => {
  for (const look of ['wooden', 'office']) {
    const inst = build({ look });
    for (const name of ['spin', 'tilt']) {
      pose(inst, 0, { spin: 0, tilt: 0 }); let prev = corners(inst), far = 0; const first = prev;
      for (let s = 1; s <= 20; s++) {
        pose(inst, 0, { spin: 0, tilt: 0, [name]: s / 20 }); const now = corners(inst);
        let step = 0; for (let i = 0; i < now.length; i++) step = Math.max(step, Math.abs(now[i] - prev[i]));
        assert.ok(step < 0.2, `${look} ${name}: a jump of ${step} between two 5% steps`);
        for (let i = 0; i < now.length; i++) far = Math.max(far, Math.abs(now[i] - first[i]));
        prev = now;
      }
      assert.ok(far > 0.1, `${look} ${name} 0 to 1 hardly changes the picture`);
    }
    pose(inst, 0, { spin: 1, tilt: 0 }); const turn = corners(inst); pose(inst, 0, { spin: 0, tilt: 0 }); const start = corners(inst);
    assert.ok(turn.every((x, i) => Math.abs(x - start[i]) < 1e-5), `${look}: spin 1 is not back at the start`);
    pose(inst, 0, { spin: 5, tilt: -3 }); assert.ok(corners(inst).every(Number.isFinite), `${look}: out-of-range values break it`);
    inst.dispose();
  }
});

test('the writer-facing text is there and honest', () => {
  const m = chair.meta;
  assert.equal(m.name, 'chair'); assert.ok(m.summary.length < 110, 'summary too long');
  for (const k of ['look', 'color']) assert.ok(m.params[k].doc && m.params[k].default !== undefined, `param ${k}`);
  for (const k of ['spin', 'tilt']) { const a = m.animatable[k]; assert.ok(a.doc && a.default >= a.min && a.default <= a.max, `animatable ${k}`); }
  for (const w of ['wooden', 'office', 'spin', 'tilt', 'person']) assert.ok(m.notes.includes(w), `notes miss ${w}`);
});
