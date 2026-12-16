// refrigerator: every style/stock builds, triangle limit, parts stay in the box (doors may swing out), doors open smoothly and are pure in t, freezer door only on top_freezer, writer text present (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import * as fridge from '../kit/props/refrigerator.js';

const D = Object.fromEntries(Object.entries(fridge.meta.params).map(([k, p]) => [k, p.default]));
const build = extra => fridge.build({ ...D, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const tris = inst => meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const inDoor = o => { for (let p = o; p; p = p.parent) if (/^door_/.test(p.name)) return true; return false; };
const inPuffs = o => { for (let p = o; p; p = p.parent) if (p.userData.noBounds) return true; return false; };
const corners = (inst, keep = () => true) => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) if (o.visible && keep(o)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const door = (inst, name) => { let d; inst.object.traverse(o => { if (o.name === name) d = o; }); return d; };
const STYLES = fridge.meta.params.style.values, STOCKS = fridge.meta.params.stock.values;
const GRID = [0, 0.3, 0.7, 1].flatMap(open => [0, 1].map(freezer_open => ({ open, freezer_open })));

test('every style and stock: finite, at most 15000 triangles, body inside bounds, doors within one fridge width of the box, same after a jump', () => {
  for (const style of STYLES) for (const stock of STOCKS) {
    const inst = build({ style, stock }), b = inst.bounds, wide = b.clone().expandByScalar(0.9), v = new THREE.Vector3(), tag = `${style}/${stock}`;
    assert.ok(tris(inst) <= 15000, `${tag}: ${tris(inst)} triangles`);
    for (const p of GRID) for (const t of [0, 1.7, 6.2]) {
      pose(inst, t, p);
      const all = corners(inst); assert.ok(all.every(Number.isFinite), `${tag}: not a number`);
      const fixed = corners(inst, o => !inDoor(o) && !inPuffs(o)), tight = b.clone().expandByScalar(1e-4);
      for (let i = 0; i < fixed.length; i += 3) assert.ok(tight.containsPoint(v.set(fixed[i], fixed[i + 1], fixed[i + 2])), `${tag}: body leaves bounds`);
      const solid = corners(inst, o => !inPuffs(o));
      for (let i = 0; i < solid.length; i += 3) assert.ok(wide.containsPoint(v.set(solid[i], solid[i + 1], solid[i + 2])), `${tag} ${JSON.stringify(p)}: a door swings too far`);
    }
    pose(inst, 3.3, GRID[5]); const there = corners(inst); pose(inst, 9.1, GRID[2]); pose(inst, 3.3, GRID[5]);
    assert.deepEqual(corners(inst), there, `${tag}: not the same after a jump`);
    inst.dispose();
  }
});

test('closed: nothing sticks out of the bounds; open: the door swings out smoothly toward the camera on the left', () => {
  const inst = build({}), v = new THREE.Vector3();
  pose(inst, 1, { open: 0, freezer_open: 0 });
  const tight = inst.bounds.clone().expandByScalar(1e-4), c = corners(inst, o => !inPuffs(o));
  for (let i = 0; i < c.length; i += 3) assert.ok(tight.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), 'closed fridge leaves its bounds');
  const free = door(inst, 'door_fridge'), tip = () => { pose(inst, 1, { open: tip.o, freezer_open: 0 }); return new THREE.Box3().setFromObject(free); };
  let prevZ = -Infinity, prevAngle = 0;
  for (let i = 0; i <= 20; i++) {
    tip.o = i / 20; const z = tip().max.z, a = -free.rotation.y;
    assert.ok((z >= prevZ - 1e-9 || a > 1.3) && a >= prevAngle - 1e-9, `open ${tip.o}: not smooth/monotonic`); assert.ok(a - prevAngle < 0.12, `open ${tip.o}: angle jumps`); prevZ = z; prevAngle = a;
  }
  assert.ok(prevAngle > 1.8 && prevAngle < 2.2, 'fully open is about 112 degrees');
  assert.ok(tip().max.z > inst.bounds.max.z + 0.4, 'open door should reach well out in front');
  assert.ok(tip().min.x < inst.bounds.min.x, 'open door should reach out to the left');
});

test('open lights the lamp and shows cold air; shut hides the air; freezer_open only moves the freezer door', () => {
  const inst = build({}), liners = new Set(meshes(inst).map(o => o.material).filter(m => m.emissive && m.emissive.getHex() === 0x6fc0ff));
  const puffs = meshes(inst).filter(inPuffs).map(o => o.parent);
  pose(inst, 1, { open: 0, freezer_open: 0 }); assert.ok([...liners].every(m => m.emissiveIntensity === 0), 'lamp off when shut'); assert.ok(puffs.every(g => !g.visible), 'no cold air when shut');
  const shut = door(inst, 'door_fridge').rotation.y, frz = door(inst, 'door_freezer').rotation.y;
  pose(inst, 1, { open: 1, freezer_open: 0 }); assert.ok([...liners].some(m => m.emissiveIntensity > 0.3), 'lamp on when open'); assert.ok(puffs.some(g => g.visible), 'cold air when open');
  assert.notEqual(door(inst, 'door_fridge').rotation.y, shut); assert.equal(door(inst, 'door_freezer').rotation.y, frz);
  pose(inst, 1, { open: 0, freezer_open: 1 }); assert.equal(door(inst, 'door_fridge').rotation.y, shut); assert.notEqual(door(inst, 'door_freezer').rotation.y, frz);
  inst.dispose();
  const one = build({ style: 'single' }); assert.equal(door(one, 'door_freezer'), undefined, 'single has no freezer door');
  pose(one, 1, { open: 0, freezer_open: 1 }); assert.ok(door(one, 'door_fridge').rotation.y === 0, 'freezer_open is ignored on single'); one.dispose();
});

test('stock changes the food only: empty < sparse < full in triangles; the idle cold air moves with t', () => {
  const n = s => tris(build({ stock: s }));
  assert.ok(n('empty') < n('sparse') && n('sparse') < n('full'), 'stock order');
  const inst = build({}), at = t => { pose(inst, t, { open: 1 }); return corners(inst).join(); };
  assert.notEqual(at(0.5), at(1.1), 'cold air should drift'); assert.equal(at(0.5), at(0.5));
});

test('writer-facing text: summary, notes, every param and animatable documented, defaults in range', () => {
  const m = fridge.meta;
  assert.ok(m.summary.length < 110 && m.notes.length > 200 && /LEFT/.test(m.notes) && /NOT/.test(m.notes), 'summary/notes');
  for (const p of [...Object.values(m.params), ...Object.values(m.animatable)]) assert.ok(p.doc && p.doc.length > 10);
  for (const a of Object.values(m.animatable)) assert.ok(a.default >= a.min && a.default <= a.max);
  assert.equal(m.floats, false);
});
