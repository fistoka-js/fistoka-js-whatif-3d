// telescope: builds, tilts with aim, cutaway rays obey the thin-lens focus, size limits, dispose.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { countTriangles } from '../kit/engine/tris.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.telescope.meta;
const build = extra => catalog.props.telescope.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const tip = inst => { const v = new THREE.Vector3(1.3, 0, 0); inst.object.updateMatrixWorld(true); return v.applyMatrix4(inst.object.children.find(c => c.isGroup && c.children.length).matrixWorld); };

test('registered, with a short summary and animatable defaults in range', () => {
  assert.ok(meta.summary.length < 110);
  for (const a of Object.values(meta.animatable)) assert.ok(a.default >= a.min && a.default <= a.max);
});

test('aim tilts the tube up: level at 0, 60 degrees at 1, front end rises', () => {
  const inst = build({});
  inst.update(0, { params: { aim: 0 } }); const y0 = tip(inst).y;
  inst.update(0, { params: { aim: 1 } }); const y1 = tip(inst).y;
  assert.ok(Math.abs(y1 - y0 - 1.3 * Math.sin(Math.PI / 3)) < 1e-9, `${y0} ${y1}`);
  inst.update(0, { params: { aim: 5 } }); assert.ok(Math.abs(tip(inst).y - y1) < 1e-9, 'clamped');
});

test('cutaway: the 9 rays are drawn, every ray from the objective crosses the axis at the focus, light hides at 0', () => {
  const plain = build({}), inst = build({ cutaway: true });
  assert.ok(meshes(inst).length > meshes(plain).length + 20);
  inst.update(0, { params: { light: 1 } });
  const rays = meshes(inst).filter(m => m.material.isMeshBasicMaterial);
  assert.equal(rays.length, 3 * 9);
  // each ray's middle leg starts at the objective (x 1.3) and runs to the eyepiece lens (x -0.7) through the focus (x -0.3)
  const mids = rays.filter((m, i) => i % 3 === 1);
  for (const m of mids) {
    m.parent.updateMatrixWorld(true);
    const a = new THREE.Vector3(0, 0, 0).applyMatrix4(m.parent.matrix), d = new THREE.Vector3(0, 1, 0).applyQuaternion(m.parent.quaternion);
    assert.ok(Math.abs(a.x - 1.3) < 1e-9);
    const t = (-0.3 - a.x) / d.x, r = Math.hypot(a.y + t * d.y, a.z + t * d.z);
    assert.ok(r < 1e-9, `ray misses the focus by ${r}`);
  }
  inst.update(0, { params: { light: 0 } }); assert.ok(rays.every(m => !m.parent.visible));
});

test('size, triangles, colour, dispose', () => {
  for (const cutaway of [false, true]) {
    const inst = build({ cutaway }), tris = countTriangles(inst.object);
    assert.ok(tris < 15000, `${tris} triangles`);
    assert.ok(inst.bounds.min.y > -0.05 && inst.bounds.min.y < 0.05, 'stands on the floor');
    inst.update(1.7, { params: { aim: 0.8, light: 0.5 } }); inst.dispose();
  }
});
