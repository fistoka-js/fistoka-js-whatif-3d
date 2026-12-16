// magnifying_glass: builds for every kind and extreme, bounds match, the glint follows its two animatables smoothly, pure in t, dispose.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as mod from '../kit/props/magnifying_glass.js';
import * as mat from '../kit/engine/materials.js';
import { countTriangles } from '../kit/engine/tris.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = mod.meta, KINDS = meta.params.kind.values, COLORS = ['#d9a21b', '#000000', '#ffffff', '#e5383b'];
const build = extra => mod.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = (inst, all = true) => { const out = []; inst.object.traverse(o => { if (o.isMesh && (all || !o.userData.noBounds)) out.push(o); }); return out; };
const pose = (inst, t, glint, sweep) => { inst.update(t, { params: { glint, sweep } }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const o of meshes(inst, false)) { const p = o.geometry.attributes.position.array, e = o.matrixWorld.elements;
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = e[k] * p[i] + e[4 + k] * p[i + 1] + e[8 + k] * p[i + 2] + e[12 + k]; assert.ok(Number.isFinite(v)); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } } return { lo, hi }; };
const glints = inst => meshes(inst).filter(m => m.name === 'glint');
const snap = inst => [...glints(inst), ...inst.object.children[0].children.filter(o => o.isSprite)].map(o => [o.visible, ...o.position.toArray(), ...o.scale.toArray(), o.material.color.r]).flat();

test('meta: short summary, notes, docs, animatable defaults in range', () => {
  assert.equal(meta.name, 'magnifying_glass');
  assert.ok(meta.summary.length < 110 && meta.notes.length > 40);
  assert.ok(meta.floats);
  for (const p of Object.values(meta.params)) assert.ok(p.doc && 'default' in p);
  for (const a of Object.values(meta.animatable)) assert.ok(a.min <= a.default && a.default <= a.max && a.doc);
});

test('every kind, colour and animatable extreme: finite, under 15000 triangles, inside its bounds, bounds tight', () => {
  for (const kind of KINDS) for (const color of COLORS) {
    const inst = build({ kind, color }), tris = countTriangles(inst.object);
    assert.ok(tris < 15000, `${kind} ${tris} triangles`);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const [i, [g, s]] of [[0, 0], [1, 0], [1, 1], [0.5, 0.5], [0, 1]].entries()) for (let k = 0; k < 24; k++) {
      pose(inst, 0.37 * k + i, g, s); const c = corners(inst);
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c.lo[a]); hi[a] = Math.max(hi[a], c.hi[a]); }
    }
    const size = Math.max(...inst.bounds.getSize(new THREE.Vector3()).toArray());
    for (let a = 0; a < 3; a++) {
      assert.ok(lo[a] > inst.bounds.min.getComponent(a) - 2e-3 * size && hi[a] < inst.bounds.max.getComponent(a) + 2e-3 * size, `${kind} axis ${a} outside bounds`);
      assert.ok(lo[a] < inst.bounds.min.getComponent(a) + 0.03 * size && hi[a] > inst.bounds.max.getComponent(a) - 0.03 * size, `${kind} axis ${a} bounds loose`);
    }
    inst.dispose();
  }
});

test('handle runs down to the right of the lens', () => {
  for (const kind of KINDS) {
    const inst = build({ kind }); pose(inst, 0, 0.5, 0.5);
    const b = new THREE.Box3().setFromObject(meshes(inst).find(m => m.name === 'grip'));
    const c = b.getCenter(new THREE.Vector3()); assert.ok(c.x > 0.5 && c.y < -0.5, `${kind} grip at ${c.toArray()}`);
  }
});

test('glint: 0 hides it, brightness rises smoothly with glint, the streak slides smoothly with sweep and dims at the edges', () => {
  const inst = build({});
  pose(inst, 1, 0, 0.3); assert.ok(glints(inst).every(m => !m.visible) && !inst.object.children[0].children.find(o => o.isSprite).visible, 'all hidden at glint 0');
  let prev = 0;
  for (let i = 0; i <= 20; i++) { pose(inst, 1, i / 20, 0.3); const v = glints(inst)[0].material.color.r; assert.ok(v >= prev - 1e-12 && v - prev < 0.08, `brightness step ${prev} -> ${v}`); prev = v; }
  let p0 = null, edge = [];
  for (let i = 0; i <= 40; i++) {
    pose(inst, 1, 1, i / 40); const m = glints(inst)[0], p = m.position.clone();
    if (p0) assert.ok(p.distanceTo(p0) < 0.05 && p.distanceTo(p0) > 0, `position jump at ${i}`);
    p0 = p; edge.push(m.material.color.r);
  }
  assert.ok(edge[20] > edge[0] && edge[20] > edge[40], 'dimmer at the very edges');
  // both ends of every streak stay inside the lens circle (radius 0.6)
  for (let i = 0; i <= 40; i++) { pose(inst, 2, 1, i / 40); for (const m of glints(inst).filter(g => g.visible)) { const h = m.scale.y / 2, c = m.position; for (const sg of [-1, 1]) assert.ok(Math.hypot(c.x + sg * h * Math.SQRT1_2, c.y + sg * h * Math.SQRT1_2) <= 0.6, `streak leaves the lens at sweep ${i / 40}`); } }
});

test('pure function of t and the animatables: a jump in time equals a fresh build; the idle motion changes the picture', () => {
  const a = build({}), b = build({});
  for (const t of [0.3, 5, 11.1, 2]) pose(a, t, 0.8, 0.4);
  pose(a, 7.3, 0.6, 0.2); pose(b, 7.3, 0.6, 0.2);
  assert.deepEqual(snap(a), snap(b)); assert.deepEqual(a.object.children[0].rotation.toArray(), b.object.children[0].rotation.toArray());
  const before = snap(b); pose(b, 8.9, 0.6, 0.2); assert.notDeepEqual(snap(b), before);
});

test('setColor changes the rim only, not the glass or grip; dispose frees everything', () => {
  const inst = build({ kind: 'classic' }); inst.setColor(0x123456);
  for (const m of meshes(inst)) assert.equal(m.material.color.getHex() === 0x123456, m.name === 'rim' || m.name === 'ferrule', m.name);
  const freed = new Set(); let n = 0;
  for (const m of meshes(inst)) { for (const x of [m.geometry, m.material, m.material.map]) if (x && !freed.has(x)) { freed.add(x); n++; x.addEventListener('dispose', () => freed.delete(x)); } }
  inst.dispose(); assert.ok(n > 6 && freed.size === 0, `${freed.size} of ${n} still alive`);
});
