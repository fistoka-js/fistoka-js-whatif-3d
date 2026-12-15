// solar_panel: builds, stays cheap, power lights the cells and the cable pulses, tilt turns the panel, cutaway adds the four layers.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const meta = catalog.props.solar_panel.meta;
const build = extra => catalog.props.solar_panel.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const run = (inst, t, power, tilt) => { inst.update(t, { params: { power, tilt } }); inst.object.updateMatrixWorld(true); };
const cellMat = inst => meshes(inst).find(o => o.material.emissive && o.material.color.getHex() === new THREE.Color('#16337a').getHex() || false)?.material;
const panelOf = inst => inst.object.children.find(c => c.isGroup);

test('registered, with power and tilt animatable', () => {
  assert.ok(meta.animatable.power && meta.animatable.tilt && meta.params.cutaway);
  assert.ok(meta.summary.length < 110);
});

test('builds cheap, both with and without the cutaway; cutaway adds meshes', () => {
  const a = build({}), b = build({ cutaway: true });
  for (const i of [a, b]) { run(i, 1, 0.5, 0.5); assert.ok(countTriangles(i.object) < 15000); }
  assert.ok(meshes(b).length > meshes(a).length);
  assert.equal(meshes(b).filter(o => o.material.transparent).length, 1, 'one glass layer');
  a.dispose(); b.dispose();
});

test('power: cells glow only when power > 0, cable pulses and plug tip appear', () => {
  const i = build({}), cm = cellMat(i), sprites = []; i.object.traverse(o => { if (o.isSprite) sprites.push(o); });
  assert.ok(cm); assert.equal(sprites.length, 4);
  run(i, 2, 0, 0.5); assert.equal(cm.emissiveIntensity, 0); assert.ok(sprites.every(s => !s.visible));
  run(i, 2, 1, 0.5); assert.ok(cm.emissiveIntensity > 0.3); assert.ok(sprites.every(s => s.visible));
  const p1 = sprites[1].position.clone(); run(i, 2.5, 1, 0.5); assert.ok(p1.distanceTo(sprites[1].position) > 0.05, 'pulse moves');
  run(i, 2, 1, 0.5); assert.ok(p1.distanceTo(sprites[1].position) < 1e-9, 'pure function of t');
});

test('power: glow follows the cell colour param', () => {
  const i = build({ color: '#3a1a8a' }), cm = meshes(i).find(o => o.material.color.getHex() === new THREE.Color('#3a1a8a').getHex()).material;
  run(i, 2, 1, 0.5);
  assert.ok(cm.emissive.r > cm.emissive.g, 'purple glow, not the old fixed blue (it had g above r)');
  assert.ok(cm.emissive.b > cm.emissive.r);
});

test('tilt: panel angle grows with tilt, 15 to 80 degrees', () => {
  const i = build({}); run(i, 0, 0.5, 0); const lo = panelOf(i).rotation.x; run(i, 0, 0.5, 1); const hi = panelOf(i).rotation.x;
  assert.ok(Math.abs(lo - 15 * Math.PI / 180) < 1e-9 && Math.abs(hi - 80 * Math.PI / 180) < 1e-9);
});
