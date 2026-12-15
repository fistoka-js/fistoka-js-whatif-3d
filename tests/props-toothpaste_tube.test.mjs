// toothpaste_tube: builds at every look and squeeze, stays inside its size box, squeeze changes the picture smoothly and only through the params, writer-facing text is honest.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import * as direct from '../kit/props/toothpaste_tube.js';

// The prop is built from its own file so this test also works before an integrator registers it.
const mod = catalog.props.toothpaste_tube ?? direct, M = mod.meta;
const defaults = Object.fromEntries(Object.entries(M.params).map(([k, p]) => [k, p.default]));
const build = extra => mod.build({ ...defaults, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const LOOKS = [{}, { cap: true }, { cap: false, stripe: false }, { cap: false, stripe: true, color: '#ffffff', paste: '#33ccaa', stripeColor: '#2244ff' }, { cap: true, stripe: false, color: '#000000' }];
const pose = (inst, t, squeeze) => { inst.update(t, { params: { squeeze } }); inst.object.updateMatrixWorld(true); };
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const picture = inst => meshes(inst).flatMap(o => [o.visible ? 1 : 0, ...(o.visible ? o.geometry.attributes.position.array : []), ...(o.visible && o.geometry.attributes.color ? o.geometry.attributes.color.array : [])]);
const ribbon = inst => meshes(inst).find(o => o.geometry.attributes.color);
const verts = o => { const p = o.geometry.attributes.position, v = new THREE.Vector3(), out = []; for (let i = 0; i < p.count; i++) out.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone()); return out; };

test('meta: complete, short summary, honest notes, one animatable squeeze 0..1', () => {
  assert.equal(M.name, 'toothpaste_tube');
  assert.ok(M.summary.length < 110 && M.floats === false);
  for (const [k, p] of Object.entries(M.params)) assert.ok(p.doc && 'default' in p, k);
  assert.deepEqual(Object.keys(M.animatable), ['squeeze']);
  assert.deepEqual([M.animatable.squeeze.min, M.animatable.squeeze.max, M.animatable.squeeze.default], [0, 1, 0]);
  assert.match(M.notes, /cap=false/); assert.match(M.notes, /cap=true/); assert.match(M.notes, /nothing comes out/);
  assert.match(M.params.cap.doc, /no paste can come out/); assert.match(M.animatable.squeeze.doc, /only with cap=false/);
});

test('every look and squeeze: finite, at most 15000 triangles, inside the size box, on the floor, same after a jump', () => {
  for (const look of LOOKS) {
    const inst = build(look), name = JSON.stringify(look), box = measure(inst).clone().expandByScalar(1e-4);
    assert.ok(Math.abs(box.min.y) < 0.002, name + ' on the floor');
    for (const s of [0, 0.001, 0.05, 0.3, 0.5, 0.8, 1, ...Array.from({ length: 40 }, (_, i) => (i + 0.5) / 40)]) {
      pose(inst, 1 + s, s);
      assert.ok(countTriangles(inst.object) <= 15000, `${name} ${countTriangles(inst.object)} triangles`);
      for (const o of meshes(inst)) if (o.visible) for (const v of verts(o)) assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} squeeze ${s} ${v.toArray()}`);
    }
    pose(inst, 3, 0.4); const a = picture(inst); pose(inst, 50, 1); pose(inst, 0, 0); pose(inst, 3, 0.4);
    assert.deepEqual(picture(inst), a, name + ' after a jump');
    inst.dispose();
  }
});

test('squeeze: nothing out at 0, ribbon grows, tube flattens, smooth, pure in t; cap on never shows paste', () => {
  const inst = build({ cap: false }), rib = ribbon(inst), reach = () => verts(rib).reduce((m, v) => Math.max(m, v.x), -9), top = () => meshes(inst).filter(o => o !== rib && o.geometry.attributes.position.count > 1000).reduce((m, o) => Math.max(m, ...verts(o).filter(v => v.x < -0.1).map(v => v.y)), 0);
  pose(inst, 0, 0); assert.equal(rib.visible, false, 'nothing out at 0');
  let prevReach = 0, prevTop = 9, prev = null;
  for (let i = 1; i <= 20; i++) {
    const s = i / 20; pose(inst, 0, s); assert.ok(rib.visible);
    const r = reach(), tp = top(); assert.ok(r >= prevReach - 0.01 && tp <= prevTop + 1e-6, `monotonic at ${s}`); prevReach = r; prevTop = tp;
    const cur = verts(ribbon(inst)); if (prev) assert.ok(cur.every((v, j) => v.distanceTo(prev[j]) < 0.35), `smooth at ${s}`); prev = cur;
  }
  assert.ok(reach() > 0.75 && top() < 0.06, 'full squeeze: long ribbon, flat tube');
  pose(inst, 0, 0.6); const a = picture(inst); pose(inst, 77.7, 0.6); assert.deepEqual(picture(inst), a, 'same picture at another t');
  const capped = build({ cap: true }); pose(capped, 0, 1); assert.equal(ribbon(capped).visible, false, 'cap on: no paste');
});

test('stripe colours reach the ribbon only when stripe is on', () => {
  const colours = look => { const inst = build({ cap: false, ...look }); pose(inst, 0, 1); const c = ribbon(inst).geometry.attributes.color.array; return new Set(Array.from(c, v => v.toFixed(3)).reduce((acc, v, i, all) => i % 3 ? acc : [...acc, all.slice(i, i + 3).join()], [])).size; };
  assert.equal(colours({ stripe: false }), 1); assert.equal(colours({ stripe: true }), 2);
});
