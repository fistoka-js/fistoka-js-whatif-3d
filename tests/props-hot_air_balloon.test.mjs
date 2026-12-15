// Tests of the hot_air_balloon prop: it builds, the flame grows with heat, the envelope goes see-through with cutaway.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { meta, build } from '../kit/props/hot_air_balloon.js';

const make = (params = {}) => {
  const d = Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default]));
  return build({ ...d, ...params }, { mat, rng: makeRng('a'), color: c => new THREE.Color(c).getHex(), accent: '#fff' });
};
const st = (heat, cutaway) => ({ opacity: 1, params: { heat, cutaway } });
const meshes = (o, fn) => o.traverse(n => n.isMesh && fn(n));

test('builds, floats, animatables are heat and cutaway', () => {
  assert.equal(meta.floats, true);
  assert.deepEqual(Object.keys(meta.animatable), ['heat', 'cutaway']);
  const p = make();
  assert.ok(p.bounds.getSize(new THREE.Vector3()).y > 0.9);
  p.dispose();
});

test('heat grows the flame; heat 0 hides it', () => {
  const p = make();
  const flame = () => { let h = 0; meshes(p.object, m => { if (m.geometry.type === 'ConeGeometry') h = Math.max(h, m.scale.y); }); return h; };
  p.update(1, st(0, 0)); const off = flame();
  p.update(1, st(1, 0)); const on = flame();
  assert.ok(on > off * 3, `flame ${off} -> ${on}`);
  p.dispose();
});

test('cutaway makes the envelope see-through and shows the warm air only when hot', () => {
  const p = make();
  let env; meshes(p.object, m => { if (m.geometry.type === 'BufferGeometry' && m.geometry.attributes.color) env = m; });
  p.update(1, st(1, 0)); assert.equal(env.material.opacity, 1);
  p.update(1, st(1, 1)); assert.ok(env.material.opacity < 0.4 && env.material.transparent);
  let air = null; p.object.traverse(n => { if (n.renderOrder === 1 && n.isGroup) air = n; });
  assert.ok(air.visible);
  p.update(1, st(0, 1)); assert.ok(!air.visible);
  p.dispose();
});

test('same time and values give the same pose (pure function of t)', () => {
  const a = make(), b = make();
  a.update(7, st(0.7, 0.5)); a.update(3.3, st(0.7, 0.5)); b.update(3.3, st(0.7, 0.5));
  assert.equal(a.object.children[0].position.y, b.object.children[0].position.y);
});

test('odd panel count rounds up to even so colours alternate at the seam', () => {
  const col = n => { let c; meshes(make({ panels: n }).object, m => { if (m.geometry.attributes.color) c = Array.from(m.geometry.attributes.color.array); }); return c; };
  assert.deepEqual(col(5), col(6));
  assert.deepEqual(col(15), col(16));
});
