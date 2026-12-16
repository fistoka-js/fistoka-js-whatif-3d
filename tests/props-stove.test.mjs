// stove: triangle limit, bounds, finite, pure in t; each burner's heat changes only its own burner, smoothly (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const mod = catalog.props.stove, BURNERS = Object.keys(mod.meta.animatable), KINDS = mod.meta.params.kind.values;
const build = extra => mod.build({ ...Object.fromEntries(Object.entries(mod.meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params, opacity: 1 }); inst.object.updateMatrixWorld(true); };
const all = v => Object.fromEntries(BURNERS.map(b => [b, v]));
// A number summary of everything that can change the picture: visible mesh transforms and material colours.
const look = inst => { const out = []; for (const o of meshes(inst)) { const m = o.material, e = m.emissive ? m.emissive.getHex() + ':' + m.emissiveIntensity : '';
  out.push([o.visible, ...o.matrixWorld.elements, m.opacity, m.color.getHex(), e].join()); } inst.object.traverse(o => { if (o.isSprite) out.push(o.material.opacity); }); return JSON.stringify(out); };
const burnerLook = (inst, b) => { const [x, z] = { back_left: [-1, -1], back_right: [1, -1], front_left: [-1, 1], front_right: [1, 1] }[b];
  return JSON.stringify(meshes(inst).filter(o => o.visible && Math.sign(o.matrixWorld.elements[12]) === x && Math.sign(o.matrixWorld.elements[14]) === z && Math.abs(o.matrixWorld.elements[14]) < 0.3).map(o => [o.matrixWorld.elements.join(), o.material.emissiveIntensity, o.material.opacity])); };

test('meta: writer-facing text and four burners', () => {
  assert.ok(mod.meta.summary.length < 110 && mod.meta.notes.includes('NO pot'));
  assert.deepEqual(BURNERS, ['back_left', 'back_right', 'front_left', 'front_right']);
  for (const k of KINDS) assert.ok(mod.meta.params.kind.doc.includes(k.split(' ')[0]));
});

test('every kind and burner extreme: finite, at most 15000 triangles, inside its box, the same after a jump', () => {
  for (const kind of KINDS) {
    const inst = build({ kind }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) <= 15000, `${kind}: too many triangles`);
    for (const p of [all(0), all(1), all(0.5), { back_left: 1, back_right: 0, front_left: 0.2, front_right: 0.9 }]) for (const t of [0, 1.7, 6.2, 11.9]) {
      pose(inst, t, p);
      for (const o of meshes(inst)) { if (!o.visible || o.userData.noBounds) continue; const a = o.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z), `${kind}: not a number`); assert.ok(box.containsPoint(v), `${kind} ${JSON.stringify(p)} t${t}: leaves its box`); } }
    }
    pose(inst, 3.3, all(0.6)); const there = look(inst); pose(inst, 9.1, all(0.1)); pose(inst, 3.3, all(0.6)); assert.equal(look(inst), there, `${kind}: not the same after a jump`);
    inst.dispose();
  }
});

test('heat: each burner changes the picture smoothly, and only its own burner', () => {
  for (const kind of KINDS) {
    const inst = build({ kind });
    for (const b of BURNERS) {
      const others = Object.fromEntries(BURNERS.filter(o => o !== b).map(o => [o, 0.3]));
      pose(inst, 2, { ...others, [b]: 0 }); const off = look(inst), offOwn = burnerLook(inst, b);
      pose(inst, 2, { ...others, [b]: 1 }); assert.notEqual(look(inst), off, `${kind} ${b}: heat does nothing`);
      for (const o of BURNERS.filter(o => o !== b)) { pose(inst, 2, { ...others, [b]: 0 }); const a = burnerLook(inst, o); pose(inst, 2, { ...others, [b]: 1 }); assert.equal(burnerLook(inst, o), a, `${kind}: ${b} changes ${o}`); }
      let prev = offOwn;
      for (let i = 1; i <= 20; i++) { pose(inst, 2, { ...others, [b]: i / 20 }); const cur = burnerLook(inst, b); assert.notEqual(cur, prev, `${kind} ${b} step ${i}: no change`); prev = cur; }
    }
    inst.dispose();
  }
});

test('gas flames are hidden at 0 and grow with heat; electric coil and induction rings glow only when heated', () => {
  const g = build({ kind: 'gas' }), cones = () => meshes(g).filter(o => o.geometry.type === 'ConeGeometry');
  pose(g, 1, all(0)); assert.ok(cones().every(o => !o.parent.visible), 'flames at 0');
  pose(g, 1, all(0.5)); const h5 = Math.max(...cones().map(o => o.parent.scale.y)); pose(g, 1, all(1)); assert.ok(Math.max(...cones().map(o => o.parent.scale.y)) > h5, 'flames not taller at 1');
  for (const kind of ['electric', 'induction']) {
    const inst = build({ kind }), glow = () => Math.max(...meshes(inst).map(o => (o.material.emissive && o.material.emissive.getHex() ? o.material.emissiveIntensity : 0)));
    pose(inst, 1, all(0)); assert.equal(glow(), 0, `${kind}: glows when off`); pose(inst, 1, all(1)); assert.ok(glow() > 1, `${kind}: no glow at 1`);
  }
});

test('opacity: glows follow state.opacity', () => {
  const inst = build({}); inst.update(1, { params: all(1), opacity: 0 });
  inst.object.traverse(o => { if (o.isSprite) assert.equal(o.material.opacity, 0); });
});
