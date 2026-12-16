// turtle: builds in Node for both kinds and every param extreme, under the triangle budget, finite, box holds every pose, limbs and head move smoothly and only with t, writer text present.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import * as turtle from '../kit/props/turtle.js';

const meta = turtle.meta;
const build = (kind, color = null) => turtle.build({ kind, color }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const sig = inst => { inst.object.updateMatrixWorld(true); return meshes(inst).map(o => o.matrixWorld.elements.map(v => v.toFixed(5)).join(',')).join('|'); };
const at = (inst, t, move, hide) => { inst.update(t, { params: { move, hide } }); return sig(inst); };

test('meta: short summary, writer notes, kinds, animatable defaults in range, floats by kind', () => {
  assert.ok(meta.summary.length < 110);
  assert.match(meta.notes, /sea turtle cannot/);
  assert.deepEqual(meta.params.kind.values, ['sea', 'land']);
  for (const a of Object.values(meta.animatable)) { assert.ok(a.doc && a.default >= a.min && a.default <= a.max); }
  assert.equal(meta.floats({ kind: 'sea' }), true); assert.equal(meta.floats({ kind: 'land' }), false);
});

test('both kinds, all extremes: under 15000 triangles, finite, bounds hold every pose, same after a jump in time', () => {
  for (const kind of meta.params.kind.values) {
    const inst = build(kind), v = new THREE.Vector3(), box = inst.bounds.clone().expandByScalar(0.001);
    const tris = meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
    assert.ok(tris <= 15000, `${kind}: ${tris}`);
    for (const [m, h] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) for (let k = 0; k < 10; k++) {
      inst.update(k * 0.37, { params: { move: m, hide: h } }); inst.object.updateMatrixWorld(true);
      for (const o of meshes(inst)) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 5) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z)); assert.ok(box.containsPoint(v), `${kind} m${m} h${h} t${k}: ${v.toArray()}`); } }
    }
    const a = at(inst, 1.7, 1, 0); at(inst, 5.1, 1, 0.4); assert.equal(at(inst, 1.7, 1, 0), a, kind + ' not a pure function of t');
  }
});

test('move 0 holds the limbs still, move 1 swings them; hide pulls the head back and in; each changes the picture smoothly', () => {
  for (const kind of meta.params.kind.values) {
    const inst = build(kind), limbPos = m => at(inst, 0.9, m, 0);
    assert.notEqual(limbPos(1), limbPos(0), kind + ' move changes nothing');
    const A = at(inst, 0.9, 0, 0), B = at(inst, 0.9, 0.05, 0), C = at(inst, 0.9, 1, 0);
    assert.notEqual(A, B); const d = (x, y) => x.split('|').reduce((s, e, i) => s + e.split(',').reduce((q, n, j) => q + Math.abs(+n - +y.split('|')[i].split(',')[j]), 0), 0);
    assert.ok(d(A, B) < d(A, C), kind + ' move not smooth');
    const H0 = at(inst, 0.9, 0, 0), H1 = at(inst, 0.9, 0, 0.1), H2 = at(inst, 0.9, 0, 1);
    assert.ok(d(H0, H1) > 0 && d(H0, H1) < d(H0, H2), kind + ' hide not smooth');
  }
  // the head ends up inside the shell box when hidden
  for (const kind of meta.params.kind.values) {
    const inst = build(kind); at(inst, 0, 0, 1); inst.object.updateMatrixWorld(true);
    const sh = new THREE.Box3(), hd = new THREE.Box3(); const shell = meshes(inst).find(o => o.name === 'shell'); sh.setFromObject(shell);
    const neck = inst.object.children[0].children.find(o => o.children.length >= 2 && o.type === 'Group'); hd.setFromObject(neck.children[1]);
    assert.ok(hd.max.x <= sh.max.x - 0.03, `${kind}: head ${hd.max.x} shell ${sh.max.x}`);
  }
});

test('colour: shell takes the colour; dispose does not throw', () => {
  const inst = build('land', '#123456'); const shell = meshes(inst).find(o => o.name === 'shell');
  assert.equal(shell.material.color.getHex(), new THREE.Color('#123456').getHex());
  inst.dispose();
});
