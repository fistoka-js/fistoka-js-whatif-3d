// frying_pan: triangle limit, bounds, finite, same after a jump; heat drives the glow; cook drives the egg white; contents show the right parts (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const P = () => catalog.props.frying_pan;
const build = extra => P().build({ ...Object.fromEntries(Object.entries(P().meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) if (o.visible && !o.userData.noBounds) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const GRID = [0, 0.3, 1].flatMap(heat => [0, 0.5, 1].map(cook => ({ heat, cook })));
const CONTENTS = P().meta.params.contents.values;

test('writer-facing text: summary short, params and animatables documented', () => {
  const m = P().meta;
  assert.ok(m.summary.length < 140 && m.summary.includes('heat'));
  for (const p of [...Object.values(m.params), ...Object.values(m.animatable)]) assert.ok(p.doc && p.doc.length > 10);
});

test('every contents and pose: finite, at most 15000 triangles, inside its box, the same after a jump', () => {
  for (const contents of CONTENTS) {
    const inst = build({ contents }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + o.geometry.index.count / 3, 0) <= 15000, `${contents}: too many triangles`);
    for (const p of GRID) for (const t of [0, 1.7, 6.2]) {
      pose(inst, t, p); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${contents} ${JSON.stringify(p)}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${contents} ${JSON.stringify(p)} t${t}: leaves its box`);
    }
    pose(inst, 3.3, GRID[5]); const mt = meshes(inst).map(o => [o.visible, o.material.opacity, o.material.emissiveIntensity]);
    pose(inst, 9.1, GRID[2]); pose(inst, 3.3, GRID[5]);
    assert.deepEqual(meshes(inst).map(o => [o.visible, o.material.opacity, o.material.emissiveIntensity]), mt, `${contents}: not the same after a jump`);
    inst.dispose();
  }
});

test('heat: glow grows smoothly with heat and is zero when cold', () => {
  const inst = build({}), glow = () => { const o = meshes(inst).filter(m => m.userData.noBounds); return o.reduce((s, m) => s + m.material.opacity, 0); };
  pose(inst, 1, { heat: 0, cook: 1 }); assert.equal(glow(), 0, 'cold: no glow');
  let prev = 0;
  for (let h = 0.1; h <= 1.0001; h += 0.1) { pose(inst, 1, { heat: h, cook: 1 }); const g = glow(); assert.ok(g > prev, `heat ${h}: glow not growing`); prev = g; }
  pose(inst, 1, { heat: 0.5, cook: 1 }); const a = glow(); pose(inst, 1.01, { heat: 0.5, cook: 1 }); assert.ok(Math.abs(glow() - a) < 0.05, 'flicker too jumpy');
  inst.dispose();
});

test('contents: oil shows the film, egg shows white and yolk, empty shows neither; cook changes the white only', () => {
  const vis = inst => meshes(inst).filter(o => o.visible && !o.userData.noBounds).length;
  const counts = CONTENTS.map(c => { const i = build({ contents: c }); pose(i, 1, { heat: 0, cook: 1 }); return vis(i); });
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2], `empty < oil < egg parts: ${counts}`);
  const egg = build({ contents: 'egg' }), white = meshes(egg).find(o => o.geometry.type === 'LatheGeometry' && o.material.transparent && o.visible);
  pose(egg, 1, { heat: 0, cook: 0 }); const raw = white.material.opacity; pose(egg, 1, { heat: 0, cook: 1 }); assert.ok(raw < white.material.opacity, 'cook 1 more opaque than cook 0');
  const empty = build({}); pose(empty, 1, { heat: 0, cook: 0 }); const a = corners(empty); pose(empty, 1, { heat: 0, cook: 1 }); assert.deepEqual(corners(empty), a, 'cook does nothing without egg');
});
