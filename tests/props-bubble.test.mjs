// bubble: round by default, shape "cube" gives a see-through cube; stretch / cube / lumps morph it (Node, no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const build = extra => catalog.props.bubble.build({ color: '#ffffff', shape: catalog.props.bubble.meta.params.shape.default, ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });

const shell = i => i.object.children[0];
const geoSize = i => { const g = shell(i).geometry; g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()); };
const volume = g => {
  const p = g.attributes.position, ix = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let V = 0;
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); V += a.dot(b.cross(c)); }
  return V / 6;
};

// History: until the stretch/cube/lumps morph, shape "cube" was a RoundedBoxGeometry of edge 1 with a fixed 1.41 box.
// It is now the morphing skin at cube 1 (same volume as the round bubble, so edge about 0.81), framed the same way.
test('default shape is the old sphere of diameter 1 with no size box; cube has equal sides; transparent and not depth-writing', () => {
  assert.equal(catalog.props.bubble.meta.params.shape.default, 'sphere');
  const sph = build({}), cub = build({ shape: 'cube' });
  sph.update(0);
  assert.equal(shell(sph).geometry.type, 'SphereGeometry');
  assert.equal(sph.bounds, undefined);
  const a = geoSize(sph), b = geoSize(cub);
  assert.ok(Math.abs(a.x - 1) < 1e-6 && Math.abs(a.y - 1) < 1e-6, JSON.stringify(a));
  assert.ok(Math.abs(b.x - b.y) < 1e-6 && Math.abs(b.x - b.z) < 1e-6, JSON.stringify(b));
  assert.notEqual(shell(cub).geometry.type, 'SphereGeometry');
  for (const i of [sph, cub]) { assert.equal(shell(i).material.transparent, true); assert.equal(shell(i).material.depthWrite, false); i.dispose(); }
});

test('every starting shape fits its size box, even turned about the vertical, and so does the round shape it can end as', () => {
  for (const p of [{ shape: 'cube' }, { cube: 0.5 }, { cube: 1 }, { stretch: 0.5 }, { stretch: 1 }, { lumps: 1 }, { stretch: 1, cube: 1, lumps: 1 }]) {
    const i = build(p), s = i.bounds.getSize(new THREE.Vector3());
    assert.ok(Math.abs(s.x - s.y) < 1e-9 && Math.abs(s.x - s.z) < 1e-9 && s.x >= 1, JSON.stringify(p));
    for (const yaw of [0, Math.PI / 4, Math.PI / 2, 2.2]) {
      i.update(0); i.object.rotation.y = yaw; i.object.updateMatrixWorld(true);
      const geo = new THREE.Box3().setFromObject(shell(i), true);   // precise: every vertex, not the turned corner box
      // the 2.5% wobble may poke out a little
      assert.ok((geo.max.x - geo.min.x) / s.x < 1.03 && (geo.max.y - geo.min.y) / s.y < 1.04, `${JSON.stringify(p)} yaw ${yaw}`);
    }
    i.update(1, { params: { stretch: 0, cube: 0, lumps: 0 } });
    assert.equal(shell(i).geometry.type, p.shape ? 'BufferGeometry' : 'SphereGeometry', `${JSON.stringify(p)} set to 0`);
    i.dispose();
  }
  // on stage (scaled so the box = size) the cube edge is ~0.73 of the size (raw build edge ~0.81); turned 45 degrees it is as wide as its box, like the old 0.71
  const c = build({ cube: 1 }), e = geoSize(c).x / c.bounds.getSize(new THREE.Vector3()).x;
  assert.ok(e > 0.69 && e < 0.75, String(e)); c.dispose();
});

test('morph keeps the volume, makes a long thin sausage, and shape "cube" is the same as cube 1', () => {
  const round = build({ cube: 1e-3 }), V0 = volume(shell(round).geometry);
  for (const p of [{ stretch: 1 }, { cube: 1 }, { lumps: 1 }, { stretch: 0.5, cube: 0.5, lumps: 0.5 }]) {
    const i = build(p), V = volume(shell(i).geometry);
    assert.ok(Math.abs(V / V0 - 1) < 0.05, `${JSON.stringify(p)} volume ${V / V0}`); i.dispose();
  }
  const saus = build({ stretch: 1 }), s = geoSize(saus);
  assert.ok(s.x / s.y > 2.5 && s.x > 1.5 && s.y < 0.7, JSON.stringify(s));
  const a = build({ shape: 'cube' }), b = build({ cube: 1 });
  assert.deepEqual([...shell(a).geometry.attributes.position.array], [...shell(b).geometry.attributes.position.array]);
  assert.ok(a.bounds.equals(b.bounds));
  // update with no state keeps the starting shape; a set moves it
  b.update(0); assert.equal(shell(b).geometry.type, 'BufferGeometry');   // the morphing skin
  const x0 = geoSize(b).x; b.update(1, { params: { cube: 0.5 } }); assert.ok(geoSize(b).x > x0);
  for (const i of [round, saus, a, b]) i.dispose();
});

test('bubble_dome and bubble_cluster offer no shape (they cannot draw a cube); a stray shape "cube" still builds round shells', () => {
  for (const name of ['bubble_dome', 'bubble_cluster']) {
    const p = catalog.props[name];
    assert.equal(p.meta.params.shape, undefined, name);
    assert.ok(p.meta.params.color, name);
    const i = p.build({ color: '#ffffff', shape: 'cube' }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
    i.update(0, { params: { stretch: 1, cube: 1, lumps: 1 } });   // their own skins ignore the bubble's shape params
    assert.equal(i.bounds, undefined, name);   // a cube bubble would bring its own size box
    i.object.traverse(o => { if (o.isMesh) assert.notEqual(o.geometry.type, 'BufferGeometry', name); });   // never the bubble's morphing skin
    i.dispose();
  }
  assert.ok(catalog.props.bubble.meta.params.shape);   // the whole bubble keeps it
});
