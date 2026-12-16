// ice_glaze: builds in Node for every kind and extreme, bounds match, freeze and melt change the picture smoothly, pure in t, cheap, writer text present.
// Imports the file directly (not through the registry) so it also runs before the integrator registers the prop.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as mod from '../kit/props/ice_glaze.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const { meta } = mod;
const build = extra => mod.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const run = (inst, freeze, melt) => { inst.update(1.7, { params: { freeze, melt } }); inst.object.updateMatrixWorld(true); };
const film = inst => inst.object.children.find(c => c.name === 'ice');
const pix = inst => Uint8Array.from(film(inst).material.map.image.data);
const diff = (a, b) => { let s = 0; for (let i = 3; i < a.length; i += 4) s += Math.abs(a[i] - b[i]); return s; };

test('writer text: summary under 110 chars, enum values, animatables documented', () => {
  assert.ok(meta.summary.length < 110);
  assert.deepEqual(meta.params.kind.values, ['road', 'slab', 'leaf']);
  for (const [k, a] of Object.entries(meta.animatable)) assert.ok(a.doc && a.max === 1 && a.min === 0, k);
  for (const p of Object.values(meta.params)) assert.ok(p.doc);
  assert.match(meta.notes, /not a block/);
});

test('builds for every kind at every extreme, cheap, bounds inside a sane box', () => {
  for (const kind of meta.params.kind.values) for (const [f, m] of [[0, 0], [1, 0], [0.5, 0.5], [1, 1]]) {
    const i = build({ kind }); run(i, f, m);
    assert.ok(countTriangles(i.object) < 15000);
    const box = new THREE.Box3().setFromObject(i.object);
    assert.ok(i.bounds.min.distanceTo(box.min) < 1e-6 && i.bounds.max.distanceTo(box.max) < 1e-6, kind + ' bounds match');
    i.dispose();
  }
});

test('freeze grows the film smoothly; melt then removes it; pure function of the params', () => {
  const i = build({ kind: 'road' }); let prev = null, prevCover = -1;
  for (let k = 0; k <= 20; k++) {
    run(i, k / 20, 0); const p = pix(i), cover = p.reduce((s, v, n) => s + (n % 4 === 3 ? v : 0), 0);
    assert.ok(cover >= prevCover, 'coverage never shrinks as freeze rises');
    if (prev) assert.ok(diff(prev, p) < 0.2 * 255 * 256 * 256, 'small step, small change');
    prev = p; prevCover = cover;
  }
  const full = pix(i); run(i, 1, 0.5); const half = pix(i); run(i, 1, 1); const gone = pix(i);
  assert.ok(diff(full, half) > 0 && diff(half, gone) > 0);
  assert.ok(film(i).visible);
  run(i, 0, 0); assert.ok(!film(i).visible, 'freeze 0 shows bare surface');
  run(i, 1, 0.5); assert.deepEqual(pix(i), half, 'same params give the same picture');
  const j = build({ kind: 'road' }); j.update(0, { params: { freeze: 1, melt: 0.5 } }); j.update(9, { params: { freeze: 1, melt: 0.5 } });
  assert.deepEqual(pix(j), half, 'time does not change it');
  i.dispose(); j.dispose();
});

test('after full melt every texel is at most a dim water film (no ice white left); glossier surface', () => {
  const i = build({ kind: 'slab' }); run(i, 1, 0); const r0 = i.object.children[0].material[2].roughness; run(i, 1, 1);
  const p = pix(i); let maxA = 0; for (let k = 3; k < p.length; k += 4) maxA = Math.max(maxA, p[k]);
  assert.ok(maxA > 0 && maxA < 255 * 0.95);
  assert.ok(i.object.children[0].material[2].roughness < r0);
  i.dispose();
});

test('setColor tints the surface, setGlow does not throw, missing params use defaults', () => {
  const i = build({ kind: 'leaf' }); i.setColor(0xff0000); i.setGlow(1); i.update(0, {}); i.update(1, { params: {} });
  assert.equal(i.object.children[0].material[0].color.getHex(), 0xff0000);
  i.dispose();
});
