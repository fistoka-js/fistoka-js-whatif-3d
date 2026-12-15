// microscope: builds, focus slides the tube toward the slide, light drives lamp and beam, lens count, cutaway, size, dispose.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { countTriangles } from '../kit/engine/tris.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.microscope.meta;
const build = extra => catalog.props.microscope.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };

test('registered, with a short summary and animatable defaults in range', () => {
  assert.ok(meta.summary.length < 110);
  for (const a of Object.values(meta.animatable)) assert.ok(a.default >= a.min && a.default <= a.max);
});

test('focus moves the tube down toward the slide, clamped; the beam follows the objective tip', () => {
  const inst = build({}), head = inst.object.getObjectByName('head'), beam = inst.object.getObjectByName('beam');
  inst.update(0, { params: { focus: 0 } }); const y0 = head.position.y, top0 = beam.position.y + beam.scale.y;
  inst.update(0, { params: { focus: 1 } }); const y1 = head.position.y, top1 = beam.position.y + beam.scale.y;
  assert.ok(Math.abs(y0) < 1e-12); assert.ok(y1 < -0.04 && y1 > -0.1, `${y1}`);
  assert.ok(Math.abs((top0 - top1) - (y0 - y1)) < 1e-9);
  assert.ok(top1 > 0.85 + 0.02, 'tip stays above the slide');
  inst.update(0, { params: { focus: 9 } }); assert.equal(head.position.y, y1);
});

test('light 0 switches the beam and lamp off, light 1 switches them on', () => {
  const inst = build({}), beam = inst.object.getObjectByName('beam');
  inst.update(0, { params: { light: 0 } }); assert.ok(!beam.visible); assert.equal(beam.material.opacity, 0);
  inst.update(0, { params: { light: 1 } }); assert.ok(beam.visible && beam.material.opacity > 0.2);
});

test('2 or 3 objectives; cutaway adds the beam inside the tube and lenses', () => {
  const head = n => build({ objectives: n }).object.getObjectByName('head');
  assert.equal(head('3').children.length - head('2').children.length, 1);
  assert.ok(meshes(build({ cutaway: true })).length > meshes(build({})).length + 2);
});

test('size, triangles, stands on the floor, dispose', () => {
  for (const cutaway of [false, true]) {
    const inst = build({ cutaway }), tris = countTriangles(inst.object);
    assert.ok(tris < 15000, `${tris} triangles`);
    assert.ok(Math.abs(inst.bounds.min.y) < 0.05, 'stands on the floor');
    inst.update(1.7, { params: { focus: 0.8, light: 0.5 } }); inst.dispose();
  }
});
