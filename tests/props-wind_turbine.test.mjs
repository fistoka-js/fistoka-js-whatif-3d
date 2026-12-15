// wind_turbine: builds cheap, rpm turns the blades (and nothing else moves with it at 0), cutaway adds the inside parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.wind_turbine.meta;
const build = extra => catalog.props.wind_turbine.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const run = (inst, t, rpm) => { inst.update(t, { params: { rpm } }); inst.object.updateMatrixWorld(true); };
const rotor = inst => inst.object.children.find(c => c.isGroup && c.children.length === 4);

test('registered, rpm animatable 0..30, default 15 turns a minute', () => {
  assert.equal(meta.animatable.rpm.default, 15); assert.equal(meta.animatable.rpm.max, 30); assert.ok(meta.params.cutaway);
  assert.match(meta.animatable.rpm.doc, /Do NOT animate rpm/);
  assert.ok(meta.summary.length < 110);
});

test('builds cheap; cutaway adds meshes; stands on the floor', () => {
  const a = build({}), b = build({ cutaway: true });
  for (const i of [a, b]) { run(i, 1, 15); assert.ok(countTriangles(i.object) < 15000); assert.ok(Math.abs(new THREE.Box3().setFromObject(i.object).min.y) < 0.01); }
  assert.ok(meshes(b).length > meshes(a).length + 10);
  assert.equal(meshes(b).filter(o => o.material.transparent).length, 1, 'one glass nacelle');
  a.dispose(); b.dispose();
});

test('rpm: 15 turns a minute is a quarter turn in 1 s; 0 stands still; a pure function of t', () => {
  const i = build({});
  run(i, 1, 15); assert.ok(Math.abs(rotor(i).rotation.z + Math.PI / 2) < 1e-9);
  run(i, 5, 0); assert.ok(Math.abs(rotor(i).rotation.z) === 0);
  run(i, 1, 15); assert.ok(Math.abs(rotor(i).rotation.z + Math.PI / 2) < 1e-9);
  i.dispose();
});

test('cutaway: generator coils glow with rpm, generator turns faster than the blades', () => {
  const i = build({ cutaway: true }), coil = meshes(i).find(o => o.material.emissive && o.material.metalness === 0.6 && o.material.color.getHex() === 0xc8742f).material;
  run(i, 1, 0); assert.equal(coil.emissiveIntensity, 0);
  run(i, 1, 30); assert.ok(coil.emissiveIntensity > 0.8);
  const fast = i.object.children.find(c => c.isGroup && c.children.length === 6 && Math.abs(c.rotation.z) > Math.PI);
  assert.ok(fast, 'a part turning faster than the blades');
  i.dispose();
});
