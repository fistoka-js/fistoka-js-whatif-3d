// The place environments (desert, arctic, street, forest, beach, cave, mountains): each has a ground, topic notes,
// builds the same thing twice from the same seed, keeps its meshes light, and update() is a pure function of t.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const PLACES = ['desert', 'arctic', 'street', 'forest', 'beach', 'cave', 'mountains', 'ocean', 'riverside'];
const build = (name, params, seed = 3) => catalog.envs[name].build(params, { THREE, mat, scale: 1, rng: makeRng(seed), color: () => 0x2ec4b6 });
const defaults = name => Object.fromEntries(Object.entries(catalog.envs[name].meta.params).map(([k, s]) => [k, s.default]));
const cam = { position: [0, 1, 6], target: [0, 0, 0], distance: 6 };
const count = o => { let n = 0, tris = 0; o.traverse(c => { if (c.isMesh) { n++; tris += (c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3 * (c.isInstancedMesh ? c.count : 1); } }); return { n, tris }; };
const snapshot = o => { const out = []; o.traverse(c => { if (c.isMesh) out.push(c.position.toArray().join(','), c.geometry.attributes.position.count); }); return out.join('|'); };

for (const name of PLACES) {
  test(`place env ${name}: ground, topic notes, deterministic, light`, () => {
    const meta = catalog.envs[name].meta;
    assert.equal(meta.ground(defaults(name)), true, 'props stand on a ground');
    assert.match(meta.notes, /Suits /, 'notes say which topics it suits');
    const a = build(name, defaults(name)), b = build(name, defaults(name));
    assert.equal(snapshot(a.object), snapshot(b.object), 'same seed, same scene');
    const { n, tris } = count(a.object);
    assert.ok(n < 400 && tris < 120000, `${n} meshes, ${tris} triangles`);
    a.update(2.5, cam); b.update(2.5, cam);
    assert.equal(snapshot(a.object), snapshot(b.object), 'update is a pure function of t');
    a.update(2.5, cam);
    assert.equal(snapshot(a.object), snapshot(b.object), 'same t again, same picture');
  });
}

test('street night has emissive lit windows and lamps; arctic aurora only at night', () => {
  const night = build('street', { time: 'night' }), day = build('street', { time: 'day' });
  const emissive = o => { let k = 0; o.traverse(c => { if (c.isMesh && [].concat(c.material).some(m => m.emissiveMap)) k++; }); return k; };
  assert.ok(emissive(night.object) > 10 && emissive(day.object) === 0);
  const sprites = o => { let k = 0; o.traverse(c => { if (c.isSprite) k++; }); return k; };
  assert.ok(sprites(night.object) > sprites(day.object));
  const ribbons = o => { let k = 0; o.traverse(c => { if (c.isMesh && c.material.blending === THREE.AdditiveBlending) k++; }); return k; };
  assert.equal(ribbons(build('arctic', { time: 'day', aurora: true }).object), 0);
  assert.equal(ribbons(build('arctic', { time: 'night', aurora: false }).object), 0);
  assert.equal(ribbons(build('arctic', { time: 'night', aurora: true }).object), 3);
});

test('desert sun param moves the sun and the key light; cave skylight adds a beam', () => {
  const low = build('desert', { time: 'day', sun: 0 }), high = build('desert', { time: 'day', sun: 1 });
  assert.ok(high.lights[0].position.y > low.lights[0].position.y);
  const add = o => { let k = 0; o.traverse(c => { if (c.isMesh && c.material.blending === THREE.AdditiveBlending) k++; }); return k; };
  assert.ok(add(build('cave', { skylight: true }).object) > add(build('cave', { skylight: false }).object));
});
