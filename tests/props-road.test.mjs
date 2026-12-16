// road: builds for every look and line colour, stays cheap, bounds are the street, glaze is smooth and a pure function of t, writer text is present.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as road from '../kit/props/road.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const { meta } = road;
const defaults = Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default]));
const build = extra => road.build({ ...defaults, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const icy = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh && o.material.transparent) out.push(o); }); return out; };
const uni = inst => { const m = icy(inst)[0].material, s = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <color_fragment>#include <emissivemap_fragment>' }; m.onBeforeCompile(s); return s.uniforms; };

test('meta: name, short summary, writer text, glaze animatable', () => {
  assert.equal(meta.name, 'road');
  assert.ok(meta.summary.length < 110);
  assert.ok(meta.notes.includes('size') && meta.notes.includes('Not a junction'));
  assert.deepEqual(meta.params.look.values, ['dry', 'wet', 'icy']);
  assert.ok(meta.animatable.glaze.doc && meta.animatable.glaze.min === 0 && meta.animatable.glaze.max === 1 && meta.animatable.glaze.default === 0);
  for (const p of Object.values(meta.params)) assert.ok(p.doc && p.default !== undefined);
});

test('builds for every look x lines x glaze extreme, cheap, bounds are the street', () => {
  for (const look of meta.params.look.values) for (const lines of meta.params.lines.values) {
    const i = build({ look, lines });
    for (const g of [0, 0.5, 1]) {
      i.update(1, { params: { glaze: g } }); i.object.updateMatrixWorld(true);
      assert.ok(countTriangles(i.object) < 15000);
    }
    const sz = i.bounds.getSize(new THREE.Vector3());
    assert.ok(Math.abs(sz.x - 5) < 1e-6 && sz.x > sz.z && sz.z > sz.y && i.bounds.min.y >= -1e-9, 'long, flat, on the floor');
    const box = new THREE.Box3().setFromObject(i.object);
    assert.ok(i.bounds.containsBox(box.expandByScalar(-1e-9)), 'bounds hold every part');
    i.dispose();
  }
});

test('glaze: ice shows only when glaze > 0 (or look icy), grows smoothly, pure function of t and params', () => {
  const i = build({ look: 'dry' }), u = uni(i), vis = () => icy(i).every(m => m.visible);
  i.update(2, { params: { glaze: 0 } }); assert.equal(icy(i).filter(m => m.visible).length, 0);
  let prev = -1;
  for (let k = 1; k <= 10; k++) { i.update(2, { params: { glaze: k / 10 } }); assert.ok(vis()); assert.ok(u.uGlaze.value > prev); assert.ok(u.uGlaze.value - Math.max(prev, 0) < 0.11); prev = u.uGlaze.value; }
  i.update(3, { params: { glaze: 0.4 } }); const a = u.uGlaze.value, t3 = u.uT.value;
  i.update(9, { params: { glaze: 1 } }); i.update(3, { params: { glaze: 0.4 } });
  assert.equal(u.uGlaze.value, a); assert.equal(u.uT.value, t3);
  i.update(0, {}); assert.equal(u.uGlaze.value, 0, 'no state means no glaze');
  const ic = build({ look: 'icy' }), ui = uni(ic); ic.update(0, { params: { glaze: 0 } });
  assert.equal(ui.uGlaze.value, 1); assert.ok(icy(ic).every(m => m.visible));
  ic.update(0, { params: { glaze: 7 } }); assert.equal(ui.uGlaze.value, 1, 'clamped');
});

test('wet look shines and is smoother than dry; main colour follows the color param', () => {
  const w = build({ look: 'wet' }), d = build({ look: 'dry', color: '#ff0000' });
  assert.equal(uni(w).uShine.value, 1); assert.equal(uni(d).uShine.value, 0);
  const asphalt = o => { let m = null; o.object.traverse(x => { if (x.isMesh && x.material.userData.main) m = x.material; }); return m; };
  assert.ok(asphalt(w).roughness < asphalt(d).roughness);
  assert.equal(asphalt(d).color.getHex(), 0xff0000);
  mat.setColor(d.object, 0x0000ff); assert.equal(asphalt(d).color.getHex(), 0x0000ff);
});

test('lines none removes the paint meshes; white and yellow add them', () => {
  const count = i => { let n = 0; i.object.traverse(o => { if (o.isMesh) n++; }); return n; };
  assert.ok(count(build({ lines: 'none' })) < count(build({ lines: 'white' })));
  assert.equal(count(build({ lines: 'yellow' })), count(build({ lines: 'white' })));
});
