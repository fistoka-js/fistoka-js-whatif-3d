// candle: triangle limit, bounds, finite, same after a jump; burn shortens it and grows drips; flame 0 = out with smoke (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const build = extra => catalog.props.candle.build({ ...Object.fromEntries(Object.entries(catalog.props.candle.meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) if (o.visible && o.parent.visible) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const maxY = inst => { const c = corners(inst); let m = -Infinity; for (let i = 1; i < c.length; i += 3) m = Math.max(m, c[i]); return m; };
const GRID = [0, 0.25, 0.5, 1].flatMap(burn => [0, 0.1, 0.5, 1].map(flame => ({ burn, flame })));

test('every shape and pose: finite, at most 15000 triangles, inside its box, the same after a jump', () => {
  for (const shape of ['pillar', 'taper']) {
    const inst = build({ shape }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + o.geometry.index.count / 3, 0) <= 15000, `${shape}: too many triangles`);
    for (const p of GRID) for (const t of [0, 1.7, 6.2]) {
      pose(inst, t, p); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${shape} ${JSON.stringify(p)}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${shape} ${JSON.stringify(p)} t${t}: leaves its box`);
    }
    pose(inst, 3.3, GRID[5]); const there = corners(inst); pose(inst, 9.1, GRID[2]); pose(inst, 3.3, GRID[5]); assert.deepEqual(corners(inst), there, `${shape}: not the same after a jump`);
    inst.dispose();
  }
});

test('burn: the wax gets shorter and the drips get longer; flame 0 hides the flame and shows smoke', () => {
  const inst = build({});
  let prev = Infinity;
  for (const burn of [0, 0.25, 0.5, 0.75, 1]) { pose(inst, 1, { burn, flame: 1 }); const y = maxY(inst); assert.ok(y < prev, `burn ${burn}: not shorter`); prev = y; }
  const drips = o => o.name === 'drip' && o.visible;
  pose(inst, 1, { burn: 0, flame: 1 }); assert.equal(meshes(inst).filter(drips).length, 0, 'drips at burn 0');
  pose(inst, 1, { burn: 0.6, flame: 1 }); assert.ok(meshes(inst).filter(drips).length >= 3, 'no drips at burn 0.6');
  const tube = meshes(inst).find(o => o.geometry.type === 'TubeGeometry'), flameGroup = meshes(inst).find(o => o.geometry.type === 'LatheGeometry').parent;
  pose(inst, 1, { burn: 0, flame: 0 }); assert.ok(tube.visible && !flameGroup.visible && tube.material.opacity > 0.2, 'out: smoke only');
  pose(inst, 1, { burn: 0, flame: 1 }); assert.ok(!tube.visible && flameGroup.visible, 'lit: flame only');
  inst.dispose();
});
