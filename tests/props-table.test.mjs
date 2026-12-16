// table: builds in Node for both looks and colours, stays inside its box, triangle limit, drawer moves smoothly toward +z and is a pure function of t, writer text present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const mod = catalog.props.table ?? await import('../kit/props/table.js'); // direct import until the integrator registers it
const build = extra => mod.build({ ...Object.fromEntries(Object.entries(mod.meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, drawer) => { inst.update(t, { params: { drawer } }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const maxZ = inst => { const c = corners(inst); let m = -Infinity; for (let i = 2; i < c.length; i += 3) m = Math.max(m, c[i]); return m; };

test('every look and colour: at most 15000 triangles, finite, inside its box, flat top at the stated height', () => {
  for (const look of mod.meta.params.look.values) for (const color of ['#b9854f', '#2a2e33', '#ffffff']) {
    const inst = build({ look, color }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ?? o.geometry.attributes.position).count / 3, 0) <= 15000, `${look}: too many triangles`);
    for (const d of [0, 0.3, 1]) for (const t of [0, 2.2, 9]) {
      pose(inst, t, d); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${look} drawer ${d}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${look} drawer ${d} t${t}: leaves its box`);
    }
    pose(inst, 0, 0); const c = corners(inst); let top = -Infinity; for (let i = 1; i < c.length; i += 3) top = Math.max(top, c[i]);
    assert.ok(Math.abs(top - { kitchen: 0.58, lab: 0.5 }[look]) < 0.005, `${look}: top at ${top}, notes say otherwise`);
    inst.dispose();
  }
});

test('drawer: slides out toward +z in smooth steps, and the same t and drawer give the same picture', () => {
  for (const look of ['kitchen', 'lab']) {
    const inst = build({ look });
    let prev = -Infinity;
    for (let i = 0; i <= 10; i++) { pose(inst, 1, i / 10); const z = maxZ(inst); assert.ok(z >= prev - 1e-9, `${look}: not growing`); if (i) assert.ok(z - prev < 0.02, `${look}: jump at ${i}`); prev = z; }
    pose(inst, 3, 1); assert.ok(Math.abs(inst.object.children.find(o => o.isGroup).position.z - { kitchen: 0.14, lab: 0.12 }[look]) < 1e-6, `${look}: drawer travel is not what the notes say`);
    pose(inst, 3.3, 0.6); const there = corners(inst); pose(inst, 9.1, 0.1); pose(inst, 3.3, 0.6); assert.deepEqual(corners(inst), there, `${look}: not the same after a jump`);
    inst.dispose();
  }
});

test('writer text: summary short, notes give the top height, drawer documented', () => {
  const m = mod.meta;
  assert.ok(m.summary.length < 110 && m.floats === false);
  assert.match(m.notes, /0\.58/); assert.match(m.notes, /0\.50/);
  assert.ok(m.animatable.drawer.doc && m.params.look.doc && m.params.color.doc);
});
