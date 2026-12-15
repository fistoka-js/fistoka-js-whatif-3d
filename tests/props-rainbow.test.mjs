// rainbow: real optics angles, 7 bands, reveal range, secondary bow, build/dispose in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { ANGLES } from '../kit/props/rainbow.js';

const { meta, build } = catalog.props.rainbow;
const make = extra => build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });

test('rainbow: primary red edge 42 deg, secondary red edge 50.4 deg, Alexander band between them', () => {
  assert.equal(ANGLES.primary[1], 42);
  assert.equal(ANGLES.secondary[0], 50.4);
  assert.deepEqual(ANGLES.alexander, [ANGLES.primary[1], ANGLES.secondary[0]]);
  assert.ok(ANGLES.secondary[0] / ANGLES.primary[1] > 1.19 && ANGLES.secondary[0] / ANGLES.primary[1] < 1.21);
});

test('rainbow: 7 colours, red first and violet last, reveal 0..1 animatable', () => {
  const inst = make({}), u = inst.object.children[0].material.uniforms;
  assert.equal(u.uCols.value.length, 7);
  assert.ok(u.uCols.value[0].r > 0.7 && u.uCols.value[0].g < 0.3);
  assert.ok(u.uCols.value[6].b > u.uCols.value[6].g);
  assert.deepEqual([meta.animatable.reveal.min, meta.animatable.reveal.max], [0, 1]);
  inst.dispose();
});

test('rainbow: reveal grows the arc, 0 hides it, out-of-range is clamped; single bow is smaller', () => {
  const dbl = make({}), single = make({ bow: 'single' }), m = dbl.object.children[0];
  for (const [r, shown, v] of [[0, false, 0], [0.4, true, 0.4], [1, true, 1], [2, true, 1], [-1, false, 0]]) {
    dbl.update(1, { params: { reveal: r } });
    assert.equal(m.visible, shown, `reveal ${r}`);
    assert.equal(m.material.uniforms.uReveal.value, v);
  }
  assert.equal(dbl.object.children[0].material.uniforms.uDouble.value, 1);
  assert.equal(single.object.children[0].material.uniforms.uDouble.value, 0);
  assert.ok(single.bounds.max.x < dbl.bounds.max.x);
  assert.ok(Math.abs(single.bounds.max.x - 0.5 * 44 / 42) < 1e-9 && single.bounds.min.y === 0);
  dbl.dispose(); single.dispose();
});

test('rainbow: update is a pure function of t and reveal', () => {
  const inst = make({}), u = inst.object.children[0].material.uniforms;
  inst.update(3.3, { params: { reveal: 0.6 } });
  const a = [u.uT.value, u.uReveal.value];
  inst.update(9, { params: { reveal: 0.1 } }); inst.update(3.3, { params: { reveal: 0.6 } });
  assert.deepEqual([u.uT.value, u.uReveal.value], a);
  inst.dispose();
});
