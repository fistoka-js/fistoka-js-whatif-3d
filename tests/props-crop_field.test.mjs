// crop_field: triangles, finite matrices inside bounds, grow raises plants, wheat ripens, wind sways, same after a time jump.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const build = crop => catalog.props.crop_field.build({ crop, soil: '#5a3b24' },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const pose = (inst, t, grow, wind) => { inst.update(t, { params: { grow, wind } }); inst.object.updateMatrixWorld(true); };
const insts = inst => { const l = []; inst.object.traverse(o => { if (o.isInstancedMesh) l.push(o); }); return l; };
const tris = inst => { let n = 0; inst.object.traverse(o => { if (o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); }); return n; };
const tops = inst => { let y = -1, v = new THREE.Vector3(), m = new THREE.Matrix4(); for (const o of insts(inst)) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m); assert.ok(Number.isFinite(v.x + v.y + v.z)); y = Math.max(y, v.y); } return y; };
const reach = inst => { let x = 0, z = 0, v = new THREE.Vector3(), m = new THREE.Matrix4(); for (const o of insts(inst)) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m); x = Math.max(x, Math.abs(v.x)); z = Math.max(z, Math.abs(v.z)); } return { x, z }; };
const sig =inst => insts(inst).map(o => Array.from(o.instanceMatrix.array).reduce((a, b) => a + b, 0)).join();

test('both crops: at most 15000 triangles, finite, inside bounds (y, and x/z even at wind 1), grow raises plants, same after a jump', () => {
  for (const crop of ['wheat', 'corn']) {
    const inst = build(crop);
    assert.ok(tris(inst) <= 15000, `${crop}: ${tris(inst)} triangles`);
    pose(inst, 0, 0, 0); const low = tops(inst);
    pose(inst, 0, 1, 0); const high = tops(inst);
    assert.ok(high > low + 0.2, `${crop}: grow 0 top ${low}, grow 1 top ${high}`);
    for (let k = 0; k <= 30; k++) { pose(inst, k * 0.7, (k % 5) / 4, (k % 3) / 2); assert.ok(tops(inst) <= inst.bounds.max.y, `${crop}: above bounds`); }
    for (const grow of [0.5, 1]) for (let k = 0; k < 20; k++) {
      pose(inst, k * 0.37, grow, 1); const r = reach(inst);
      assert.ok(r.x <= inst.bounds.max.x && r.z <= inst.bounds.max.z, `${crop}: past the soil at wind 1, x ${r.x} z ${r.z}`);
    }
    pose(inst, 3.3, 0.6, 0.8); const a = sig(inst); pose(inst, 50.1, 0.2, 0.1); pose(inst, 3.3, 0.6, 0.8);
    assert.equal(sig(inst), a, `${crop}: not the same after a jump`);
  }
});

test('wind sways plants; wheat turns gold only near the end', () => {
  for (const crop of ['wheat', 'corn']) {
    const inst = build(crop);
    pose(inst, 2, 1, 0); const calm = sig(inst); pose(inst, 2, 1, 1); assert.notEqual(sig(inst), calm, `${crop}: wind does nothing`);
  }
  const inst = build('wheat'), stalk = insts(inst)[0].material;
  pose(inst, 0, 0.5, 0); const green = stalk.color.clone(); pose(inst, 0, 1, 0);
  assert.ok(stalk.color.r > green.r + 0.3 && stalk.color.g > 0.6 * stalk.color.r, 'wheat not gold at grow 1');
});
