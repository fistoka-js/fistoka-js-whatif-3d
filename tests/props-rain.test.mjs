// rain: builds in Node, streaks stay finite and inside the box, amount 0 shows none and 1 shows many long streaks, the fall moves and is the same after a jump in time, writer text present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.rain.meta;
const build = extra => catalog.props.rain.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
// Each shown streak: its centre and its length (instance y scale).
const streaks = (inst, t, amount, floor) => {
  inst.update(t, { params: { amount }, floor });
  const out = [], m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let i = 0; i < inst.object.count; i++) { inst.object.getMatrixAt(i, m); m.decompose(p, q, s); if (s.y > 0) out.push({ p: p.clone(), len: s.y }); }
  return out;
};

test('rain: finite, inside its box at any slant, amount 0 = none, 1 = many long streaks', () => {
  for (const slant of [-1, 0, 0.1, 1]) {
    const inst = build({ slant }), box = inst.bounds.clone().expandByScalar(1e-6);
    for (const t of [0, 0.13, 0.5, 2.7, 9.4]) for (const s of streaks(inst, t, 1, null)) {
      assert.ok([s.p.x, s.p.y, s.p.z, s.len].every(Number.isFinite), 'not a number');
      for (const dy of [-s.len / 2, s.len / 2]) assert.ok(box.containsPoint(new THREE.Vector3(s.p.x, s.p.y + dy, s.p.z)), `slant ${slant} t${t}: leaves its box`);
    }
    inst.dispose();
  }
  const inst = build({});
  assert.equal(streaks(inst, 1, 0).length, 0, 'amount 0 still rains');
  const all = streaks(inst, 1, 1), drizzle = streaks(inst, 1, 0.2);
  assert.ok(all.length >= 250, `only ${all.length} streaks`);
  assert.ok(drizzle.length > 30 && drizzle.length < 0.35 * all.length, 'amount 0.2 is not a drizzle');
  assert.ok(all.filter(s => s.len > 0.07).length > 0.6 * all.length, 'streaks too short to read on a phone');
  inst.dispose();
});

test('rain: falls fast, reaches a ground below its box, and is the same after a jump', () => {
  const inst = build({}), a = streaks(inst, 1, 1).map(s => s.p.y), b = streaks(inst, 1.05, 1).map(s => s.p.y);
  const fell = a.filter((y, i) => b[i] < y).length;
  assert.ok(fell > 0.8 * a.length, 'streaks do not fall');
  let low = 0; for (let t = 0; t < 2; t += 0.05) low = Math.min(low, ...streaks(inst, t, 1, -1.2).map(s => s.p.y - s.len / 2));
  assert.ok(low < -1.1, 'does not reach the ground');
  const there = streaks(inst, 3.3, 0.6); streaks(inst, 9.1, 1); assert.deepEqual(streaks(inst, 3.3, 0.6), there, 'not the same after a jump');
  const still = build({ speed: 0 }); assert.deepEqual(streaks(still, 0.5, 1), streaks(still, 2.5, 1), 'speed 0 still moves');
  inst.dispose(); still.dispose();
});

test('rain: writer text is present and says where to put it', () => {
  assert.ok(meta.summary.length < 140 && /rain/i.test(meta.summary));
  assert.ok(/cloud/i.test(meta.notes) && /amount/.test(meta.notes) && /"rain" stays 0/.test(meta.notes));
  for (const [k, p] of [...Object.entries(meta.params), ...Object.entries(meta.animatable)]) assert.ok(p.doc && p.doc.length < 200, `${k} doc`);
  assert.deepEqual(Object.keys(meta.animatable), ['amount']);
  assert.equal(meta.floats, true);
});
