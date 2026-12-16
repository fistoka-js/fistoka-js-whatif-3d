// cow: builds for every coat/horns setting, at most 15000 triangles, stays inside its box in every pose, pure in t;
// graze lowers the head, swish swings the tail, both change the picture smoothly; writer-facing text is present (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const M = catalog.props.cow.meta;
const build = extra => catalog.props.cow.build({ ...Object.fromEntries(Object.entries(M.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => {
  const out = [], v = new THREE.Vector3();
  for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); }
  return out;
};
const MIN_Y = c => { let m = Infinity; for (let i = 1; i < c.length; i += 3) m = Math.min(m, c[i]); return m; };
// Largest corner that moved, between two poses.
const moved = (a, b) => { let m = 0; for (let i = 0; i < a.length; i += 3) m = Math.max(m, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2])); return m; };
const GRID = [0, 0.3, 0.7, 1].flatMap(graze => [0, 0.5, 1].map(swish => ({ graze, swish })));

test('every coat and horns setting: finite, at most 15000 triangles, inside its box, nose above the floor, same after a jump', () => {
  for (const coat of M.params.coat.values) for (const horns of [false, true]) {
    const inst = build({ coat, horns }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3(), tag = `${coat} horns ${horns}`;
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) <= 15000, `${tag}: too many triangles`);
    for (const p of GRID) for (const t of [0, 0.4, 1.7, 6.2, 11.9]) {
      pose(inst, t, p); const c = corners(inst);
      assert.ok(c.every(Number.isFinite), `${tag} ${JSON.stringify(p)}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${tag} ${JSON.stringify(p)} t${t}: leaves its box`);
      assert.ok(MIN_Y(c) > -0.02, `${tag} ${JSON.stringify(p)} t${t}: goes through the floor (${MIN_Y(c)})`);
    }
    pose(inst, 3.3, GRID[5]); const there = corners(inst); pose(inst, 9.1, GRID[2]); pose(inst, 3.3, GRID[5]);
    assert.deepEqual(corners(inst), there, `${tag}: not the same after a jump`);
    inst.dispose();
  }
});

test('graze lowers the head smoothly; swish swings the tail smoothly and not at 0', () => {
  const inst = build({}), headG = inst.object.children.find(c => c.isGroup && c.position.y === 1.2), v = new THREE.Vector3();
  // Lowest point of the head group (neck, head, muzzle, ears).
  const headY = g => { pose(inst, 2, { graze: g, swish: 0 }); let m = Infinity; headG.traverse(o => { if (o.isMesh) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) m = Math.min(m, v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).y); }); return m; };
  let prev = headY(0);
  assert.ok(prev > 0.6, 'head up: lowest head point is at ' + prev);
  for (const g of [0.25, 0.5, 0.75, 1]) { const y = headY(g); assert.ok(y < prev, `graze ${g}: head not lower`); prev = y; }
  assert.ok(prev < 0.3, 'graze 1: head near the floor, at ' + prev);
  pose(inst, 2, { graze: 0, swish: 0 }); const a = corners(inst); pose(inst, 2, { graze: 0.02, swish: 0 }); assert.ok(moved(a, corners(inst)) < 0.05, 'graze 0.02 jumps');
  // swish: with 0 the tail hardly moves between two times; with 1 it swings a lot, and a small step in time is a small step in the picture.
  pose(inst, 0.2, { graze: 0, swish: 0 }); const s0a = corners(inst); pose(inst, 0.5, { graze: 0, swish: 0 }); const s0b = corners(inst);
  pose(inst, 0.2, { graze: 0, swish: 1 }); const s1a = corners(inst); pose(inst, 0.5, { graze: 0, swish: 1 }); const s1b = corners(inst);
  assert.ok(moved(s0a, s0b) < 0.1, 'swish 0: tail still moves a lot: ' + moved(s0a, s0b));
  assert.ok(moved(s1a, s1b) > 0.3, 'swish 1: tail barely moves: ' + moved(s1a, s1b));
  let prevC = null;
  for (let t = 0; t < 4; t += 1 / 30) { pose(inst, t, { graze: 1, swish: 1 }); const c = corners(inst); if (prevC) assert.ok(moved(prevC, c) < 0.12, `t${t.toFixed(2)}: jumps between frames`); prevC = c; }
  inst.dispose();
});

test('the legs and body stay still; the picture is a pure function of t; the patch pattern is fixed for a seed', () => {
  const a = build({}), b = build({});
  pose(a, 1.1, { graze: 1, swish: 1 }); pose(a, 7, { graze: 1, swish: 1 }); pose(b, 7, { graze: 1, swish: 1 });
  assert.deepEqual(corners(a), corners(b), 'depends on earlier calls');
  const legs = meshes(a).filter(o => o.geometry.type === 'CylinderGeometry' && o.parent === a.object);
  assert.ok(legs.length >= 8, 'legs and hooves are plain parts of the body');
  const colours = inst => meshes(inst)[0].geometry.attributes.color.array.slice();
  assert.deepEqual(colours(a), colours(b), 'same seed gives same patches');
  a.dispose(); b.dispose();
});

test('writer-facing text: summary, notes, tags, every param documented, animatables in range', () => {
  assert.ok(M.summary && M.summary.length < 110 && M.summary.length > 20, 'summary length ' + M.summary.length);
  assert.match(M.notes, /walk/i); assert.ok(M.tags.includes('animal'));
  for (const [k, p] of Object.entries({ ...M.params, ...M.animatable })) assert.ok(p.doc && p.doc.length > 10, `${k}: doc`);
  for (const [k, p] of Object.entries(M.animatable)) assert.ok(p.min <= p.default && p.default <= p.max, `${k}: default in range`);
  assert.deepEqual(Object.keys(M.animatable).sort(), ['graze', 'swish']);
  assert.equal(M.floats, false);
});
