// bubble: round by default, shape "cube" gives a see-through cube (Node, no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const build = extra => catalog.props.bubble.build({ color: '#ffffff', shape: catalog.props.bubble.meta.params.shape.default, ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });

test('default shape is a sphere of diameter 1; cube is a unit cube, transparent and not depth-writing', () => {
  assert.equal(catalog.props.bubble.meta.params.shape.default, 'sphere');
  const sph = build({}), cub = build({ shape: 'cube' });
  const box = i => { i.update(0); i.object.updateMatrixWorld(true); return new THREE.Box3().setFromObject(i.object).getSize(new THREE.Vector3()); };
  const a = box(sph), b = box(cub);
  assert.ok(Math.abs(a.x - 1) < 0.1 && Math.abs(a.y - 1) < 0.1, JSON.stringify(a));
  assert.ok(Math.abs(b.x - 1) < 0.1 && Math.abs(b.y - 1) < 0.1 && Math.abs(b.z - 1) < 0.1, JSON.stringify(b));
  const shell = i => i.object.children[0];
  assert.equal(shell(sph).geometry.type, 'SphereGeometry');
  assert.notEqual(shell(cub).geometry.type, 'SphereGeometry');
  for (const i of [sph, cub]) { assert.equal(shell(i).material.transparent, true); assert.equal(shell(i).material.depthWrite, false); i.dispose(); }
});

test('cube bubble fits the framing ball: its size box is 1.41 wide, so even turned 45 degrees it is no wider; sphere has no size box', () => {
  const sph = build({}), cub = build({ shape: 'cube' });
  assert.equal(sph.bounds, undefined);
  const s = cub.bounds.getSize(new THREE.Vector3());
  for (const v of [s.x, s.y, s.z]) assert.ok(Math.abs(v - Math.SQRT2) < 1e-9, JSON.stringify(s));
  cub.update(0); cub.object.updateMatrixWorld(true);
  const geo = new THREE.Box3().setFromObject(cub.object.children[0]);
  // turned 45 degrees about y, the unit cube is SQRT2 wide (plus the 2.5% wobble): inside the 1.41 box with a small margin
  assert.ok(cub.bounds.containsBox(geo), JSON.stringify(geo));
  assert.ok(Math.SQRT2 * (geo.max.x - geo.min.x) / s.x < 1.03);
  sph.dispose(); cub.dispose();
});

test('bubble_dome and bubble_cluster offer no shape (they cannot draw a cube); a stray shape "cube" still builds round shells', () => {
  for (const name of ['bubble_dome', 'bubble_cluster']) {
    const p = catalog.props[name];
    assert.equal(p.meta.params.shape, undefined, name);
    assert.ok(p.meta.params.color, name);
    const i = p.build({ color: '#ffffff', shape: 'cube' }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
    i.update(0);
    assert.equal(i.bounds, undefined, name);   // a cube bubble would bring its own size box
    i.object.traverse(o => { if (o.isMesh) assert.notEqual(o.geometry.type, 'RoundedBoxGeometry', name); });
    i.dispose();
  }
  assert.ok(catalog.props.bubble.meta.params.shape);   // the whole bubble keeps it
});
