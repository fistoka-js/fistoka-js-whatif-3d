// apple and bread_loaf: size, triangle limit, rise and browning, colour, glow, dispose and shader checks in Node (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const VARIANTS = [...['red', 'green', 'striped'].flatMap(kind => [false, true].map(cut => ['apple', { kind, cut }])),
  ...['sourdough', 'tin', 'baguette'].flatMap(kind => [false, true].map(cut => ['bread_loaf', { kind, cut }]))];
const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const tris = inst => meshes(inst).reduce((n, o) => n + o.geometry.index.count / 3, 0);
const animated = type => type === 'apple' ? [0, 0.3, 0.6, 1].map(browning => ({ browning })) : [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1].map(rise => ({ rise }));

test('every variant: finite, at most 15000 triangles, inside its box at every stage, the same after a jump, standing on the floor', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, box = measure(inst).clone().expandByScalar(1e-4), got = new THREE.Box3(), v = new THREE.Vector3();
    assert.ok(tris(inst) <= 15000, `${tag}: ${tris(inst)} triangles`);
    for (const p of animated(type)) {
      pose(inst, 1.3, p); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${tag}: not a number`);
      for (let i = 0; i < c.length; i += 3) got.expandByPoint(v.set(c[i], c[i + 1], c[i + 2]));
      assert.ok(box.containsBox(got), `${tag} ${JSON.stringify(p)}: leaves its box ${JSON.stringify(got)} ${JSON.stringify(box)}`);
    }
    assert.ok(Math.abs(box.min.y) < 0.05, `${tag}: min y ${box.min.y}`);
    const sa = box.getSize(new THREE.Vector3()), sb = got.getSize(new THREE.Vector3()); assert.ok(sa.x - sb.x < 0.4 && sa.y - sb.y < 0.4, `${tag}: box too loose`);
    const q = animated(type)[2]; pose(inst, 3.3, q); const there = corners(inst); pose(inst, 9.1, animated(type)[1]); pose(inst, 3.3, q); assert.deepEqual(corners(inst), there, `${tag}: not the same after a jump`);
    inst.dispose();
  }
});

test('rise never jumps: in steps of 1/400 no point moves more than 0.1 cm; the stages come in the order dough, proved, scored, sprung, browned', () => {
  for (const kind of ['sourdough', 'tin', 'baguette']) {
    const inst = build('bread_loaf', { kind }), sizes = []; let was = null, worst = 0;
    for (let k = 0; k <= 400; k++) {
      pose(inst, 1, { rise: k / 400 }); const p = corners(inst);
      if (was) for (let i = 0; i < p.length; i += 3) worst = Math.max(worst, Math.hypot(p[i] - was[i], p[i + 1] - was[i + 1], p[i + 2] - was[i + 2]));
      was = p; if (k % 100 === 0) sizes.push(new THREE.Box3().setFromObject(inst.object).getSize(new THREE.Vector3()).x);
    }
    assert.ok(worst < 0.1, `${kind}: a point moves ${worst}`); for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] >= sizes[i - 1] - 1e-6, `${kind}: shrinks ${sizes}`);
    inst.dispose();
  }
});

test('apple: the stalk grows out of the flesh (its lowest point is inside), the cut face is flat at z 0 and the rest lies behind it', () => {
  for (const kind of ['red', 'green', 'striped']) {
    const whole = build('apple', { kind }), skin = meshes(whole).find(o => o.name === 'skin'), stalk = meshes(whole).find(o => o.name === 'stalk'), a = stalk.geometry.attributes.position;
    let low = 0; for (let i = 1; i < a.count; i++) if (a.getY(i) < a.getY(low)) low = i;
    const p = new THREE.Vector3().fromBufferAttribute(a, low), ray = new THREE.Raycaster(p, new THREE.Vector3(1, 0, 0)); skin.material.side = THREE.DoubleSide;
    assert.equal(ray.intersectObject(skin).length % 2, 1, `${kind}: the stalk's foot is outside the apple`); whole.dispose();
    const half = build('apple', { kind, cut: true }), flesh = meshes(half).find(o => o.name === 'flesh').geometry.attributes.position;
    for (let i = 0; i < flesh.count; i++) assert.ok(Math.abs(flesh.getZ(i)) < 1e-4, `${kind}: face not flat`);
    for (const o of meshes(half)) for (let b = o.geometry.attributes.position, i = 0; i < b.count; i++) assert.ok(b.getZ(i) < 1e-4, `${kind}: ${o.name} in front of the cut`);
    half.dispose();
  }
});

test('colour reaches only the skin or crust; glow is gentle and goes back; dispose frees all', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, list = meshes(inst), parts = new Set(list.flatMap(o => [o.geometry, o.material])), mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()), freed = new Set();
    inst.setColor(0x123456); assert.deepEqual(mats.filter((m, i) => m.color.getHex() !== was[i]), [list.find(o => o.name === 'skin').material], tag);
    const rest = mats.map(m => m.emissiveIntensity * (m.emissive.getHex() ? 1 : 0)); inst.setGlow(1); mats.forEach((m, i) => { const d = m.emissiveIntensity - rest[i]; assert.ok(d > 0.2 && d <= 0.4, `${tag}: glow ${d}`); });
    inst.setGlow(0); mats.forEach((m, i) => assert.equal(m.emissiveIntensity, rest[i]));
    for (const x of parts) x.addEventListener('dispose', () => freed.add(x)); inst.dispose(); assert.equal(freed.size, parts.size, tag);
  }
});

test('materials with one compiled shader (same cache key) have the same shader text over all variants', () => {
  const text = new Map();
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra);
    for (const { material: m } of meshes(inst)) {
      const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, key = m.type + m.customProgramCacheKey(); m.onBeforeCompile(s);
      const all = s.vertexShader + s.fragmentShader; assert.equal(text.get(key) ?? all, all, `${type} ${JSON.stringify(extra)}: ${key}`); text.set(key, all);
    }
    inst.dispose();
  }
});

test('bread: the dough puffs up while proving (all kinds) and never gets lower as it rises', () => {
  for (const kind of ['sourdough', 'baguette', 'tin']) {
    const inst = build('bread_loaf', { kind }), h = r => { pose(inst, 0, { rise: r }); return new THREE.Box3().setFromObject(inst.object).getSize(new THREE.Vector3()).y; };
    let last = 0; for (let i = 0; i <= 200; i++) { const y = h(i / 200); assert.ok(y >= last - 1e-6, `${kind}: height falls at rise ${i / 200}`); last = y; }
    assert.ok(h(0.35) > 1.2 * h(0), `${kind}: proving ${h(0)} to ${h(0.35)} cm`); assert.ok(h(1) > 1.2 * h(0.35), `${kind}: oven spring ${h(0.35)} to ${h(1)} cm`);
  }
});

test('apple: the thin ring on the cut face follows the skin colour, also after a jump, and goes back to its own', () => {
  const inst = build('apple', { kind: 'red', cut: true }), flesh = meshes(inst).find(o => o.name === 'flesh').material;
  const ring = () => { const s = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>' }; flesh.onBeforeCompile(s, {}); return s.uniforms.uSkin.value.getHex(); };
  const own = ring(); inst.setColor(0x2a5bd7); inst.update(5, { params: { browning: 0.5 } }); const blue = ring();
  assert.notEqual(blue, own); assert.ok((blue & 255) > ((blue >> 16) & 255), 'ring is blue-ish');
  inst.setColor(new THREE.Color('#a3141c').getHex()); assert.equal(ring(), own);
});
