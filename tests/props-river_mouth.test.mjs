// river_mouth: builds in Node and stays finite, land at the back stands above the sea at the front, the water moves (and stops with flow 0),
// specks 0 shows none and 1 shows many that end up in the sea, the same after a jump in time, writer text present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.river_mouth.meta;
const build = extra => catalog.props.river_mouth.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const pose = (inst, t, specks) => { inst.update(t, { params: { specks } }); inst.object.updateMatrixWorld(true); };
const [land, sea, river, specks] = [0, 1, 2, 3];
const part = (inst, i) => inst.object.children[i];
const verts = o => { const out = [], v = new THREE.Vector3(), a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.push(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).clone()); return out; };
const colors = o => Array.from(o.geometry.attributes.color.array);
const shown = inst => { const o = part(inst, specks), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), out = [];
  for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.decompose(p, q, s); if (s.x > 0) out.push(p.clone()); } return out; };

test('river_mouth: finite, a flat square size box with land and sea running on past it, land at the back above the sea at the front', () => {
  const inst = build({});
  for (const t of [0, 0.7, 5.3]) { pose(inst, t, 1); for (const i of [land, sea, river]) assert.ok(verts(part(inst, i)).every(v => [v.x, v.y, v.z].every(Number.isFinite)), `part ${i} t${t}`); }
  const b = inst.bounds.getSize(new THREE.Vector3()), all = new THREE.Box3().setFromObject(inst.object);
  assert.ok(b.x === 1 && b.z === 1 && b.y < 0.3, `size box not a flat unit square: ${b.toArray()}`);
  assert.ok(all.min.x < -3.5 && all.max.x > 3.5 && all.min.z < -7 && all.max.z > 2, 'land and sea do not run on past the box (the edge would show)');
  assert.ok(all.min.y >= inst.bounds.min.y - 1e-6 && all.max.y <= inst.bounds.max.y + 1e-6, 'something pokes above or below the size box');
  const top = verts(part(inst, land)).filter(v => v.y > -0.149);
  const back = top.filter(v => v.z < -0.3 && v.z > -3 && Math.abs(v.x) > 0.35), front = verts(part(inst, sea)).filter(v => v.z > 0.3 && v.y > -0.149);
  assert.ok(back.every(v => v.y > 0.03), 'the land at the back is not above the sea');
  assert.ok(front.every(v => Math.abs(v.y) < 0.012), 'the sea at the front is not at sea level');
  assert.ok(top.filter(v => v.z > 0.3).every(v => v.y < -0.02), 'land pokes through the sea');
  inst.dispose();
});

test('river_mouth: the water moves, flow 0 holds it still, and it is the same after a jump', () => {
  const inst = build({}); pose(inst, 1, 0); const r1 = colors(part(inst, river)), s1 = verts(part(inst, sea)).map(v => v.y);
  pose(inst, 1.3, 0); assert.notDeepEqual(colors(part(inst, river)), r1, 'the river does not flow'); assert.notDeepEqual(verts(part(inst, sea)).map(v => v.y), s1, 'no waves');
  pose(inst, 1, 0); assert.deepEqual(colors(part(inst, river)), r1, 'not the same after a jump');
  const still = build({ flow: 0 }); pose(still, 1, 1); const a = colors(part(still, river)), sp = shown(still); pose(still, 3, 1);
  assert.deepEqual(colors(part(still, river)), a, 'flow 0 still flows'); assert.deepEqual(shown(still).map(p => p.z), sp.map(p => p.z), 'flow 0 still moves the specks');
  inst.dispose(); still.dispose();
});

test('river_mouth: specks 0 = none; 1 = many, riding the river and spreading into the sea, with a milky plume', () => {
  const inst = build({});
  pose(inst, 2, 0); assert.equal(shown(inst).length, 0, 'specks 0 still shows specks'); const clear = colors(part(inst, sea));
  pose(inst, 2, 1); const all = shown(inst);
  assert.ok(all.length > 120, `only ${all.length} specks`);
  assert.ok(all.some(p => p.z < -0.2) && all.some(p => p.z > 0.25), 'specks do not run from the river into the sea');
  assert.ok(all.every(p => Math.abs(p.x) < 0.5 && Math.abs(p.z) < 0.5), 'a speck leaves the piece');
  pose(inst, 2, 0.3); assert.ok(shown(inst).length < 0.45 * all.length, 'specks 0.3 shows too many');
  pose(inst, 2, 1); assert.notDeepEqual(colors(part(inst, sea)), clear, 'no plume in the sea');
  inst.dispose();
});

test('river_mouth: writer text is present and says how to span the frame', () => {
  assert.ok(meta.summary.length < 140 && /river/i.test(meta.summary) && /sea/i.test(meta.summary));
  assert.ok(/side to side/.test(meta.notes) && /size 3/.test(meta.notes) && /0\.15 x size/.test(meta.notes) && /specks/.test(meta.notes));
  for (const [k, p] of [...Object.entries(meta.params), ...Object.entries(meta.animatable)]) assert.ok(p.doc && p.doc.length < 200, `${k} doc`);
  assert.deepEqual(Object.keys(meta.animatable), ['specks']);
  assert.equal(meta.floats, false);
});
