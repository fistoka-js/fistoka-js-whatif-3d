// egg and popcorn: size, cooking, popping, colour, glow and shader checks in Node (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const VARIANTS = [...['white', 'brown', 'speckled'].map(kind => ['egg', { kind }]), ...['cutaway', 'boiled', 'fried'].map(view => ['egg', { view }]),
  ...['butterfly', 'mushroom'].flatMap(kind => ['single', 'cutaway', 'tub'].map(view => ['popcorn', { kind, view }]))];
const KEY = { egg: 'cook', popcorn: 'pop' };
const build = (type, extra, seed = 5) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(seed), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh && !o.userData.noBounds) l.push(o); }); return l; };
const pose = (inst, type, t, k) => { inst.update(t, { params: { [KEY[type]]: k } }); inst.object.updateMatrixWorld(true); };
// Every corner in the prop's own axes; skip = names left out.
function corners(inst, skip = []) {
  const out = [], v = new THREE.Vector3();
  for (const o of meshes(inst)) if (!skip.includes(o.name)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); }
  return out;
}
const uniforms = inst => meshes(inst).map(o => { const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; o.material.onBeforeCompile(s); return Object.entries(s.uniforms).filter(([, u]) => typeof u.value === 'number').map(([k, u]) => [k, u.value]); });

test('every variant is finite, light enough, stands on the floor inside its tight box, and looks the same after a time jump', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, box = measure(inst), seen = new THREE.Box3(); let tris = 0;
    inst.object.traverse(o => { if (o.isMesh) tris += o.geometry.index.count / 3; }); assert.ok(tris <= 15000, `${tag}: ${tris}`);
    for (let i = 0; i <= 33; i++) {
      pose(inst, type, i * 1.3, i / 33); const c = corners(inst), p = new THREE.Vector3(); let low = 1e9;
      for (let k = 0; k < c.length; k += 3) { p.fromArray(c, k); assert.ok(Number.isFinite(p.x + p.y + p.z), tag); seen.expandByPoint(p); low = Math.min(low, p.y); }
      assert.ok(Math.abs(low) < 0.02, `${tag}: lowest point ${low} at ${i / 33}`);
    }
    assert.ok(box.clone().expandByScalar(1e-4).containsBox(seen), `${tag} ${JSON.stringify([box, seen])}`);
    const slack = box.getSize(new THREE.Vector3()).sub(seen.getSize(new THREE.Vector3())); assert.ok(Math.max(slack.x, slack.y, slack.z) < 0.15, `${tag}: loose box`);
    pose(inst, type, 3.3, 0.62); const was = [corners(inst), uniforms(inst)]; pose(inst, type, 9.1, 0.2); pose(inst, type, 3.3, 0.62); assert.deepEqual([corners(inst), uniforms(inst)], was, tag);
    inst.dispose();
  }
});

test('popping never jumps: no corner moves far in a small step of pop, and the hull is shut until it splits', () => {
  for (const [, extra] of VARIANTS.filter(([t, e]) => t === 'popcorn' && e.view !== 'tub')) {
    const inst = build('popcorn', extra), skip = ['starch', 'cut face'], rest = (pose(inst, 'popcorn', 0, 0), corners(inst, skip)); let was = rest, most = 0;
    for (let i = 1; i <= 400; i++) {
      pose(inst, 'popcorn', 0, i / 400); const now = corners(inst, skip); for (let k = 0; k < now.length; k++) most = Math.max(most, Math.abs(now[k] - was[k])); was = now;
      if (i === 139) for (let k = 0; k < now.length; k++) assert.ok(Math.abs(now[k] - rest[k]) < 1e-6);
    }
    assert.ok(most < 0.06, `${extra.kind} ${extra.view}: ${most}`); inst.dispose();
  }
});

test('before the hull splits the crumpled foam waits inside the kernel, behind the cut face', () => {
  for (const [, extra] of VARIANTS.filter(([t, e]) => t === 'popcorn' && e.view !== 'tub')) for (const seed of [1, 3]) {
    const inst = build('popcorn', extra, seed); pose(inst, 'popcorn', 0, 0.3); const P = name => meshes(inst).filter(o => o.name === name).map(o => new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position));
    const foam = P('flake')[0], hull = P('hull').reduce((a, b) => a.union(b)); assert.ok(hull.containsBox(foam), JSON.stringify(extra)); if (extra.view === 'cutaway') assert.ok(foam.max.z < -0.01, `${foam.max.z}`);
    let tris = 0; inst.object.traverse(o => { if (o.isMesh) tris += o.geometry.index.count / 3; }); assert.ok(tris <= 15000, `seed ${seed}: ${tris}`); inst.dispose();
  }
  for (const kind of ['butterfly', 'mushroom']) for (let seed = 1; seed < 13; seed++) { const inst = build('popcorn', { kind, view: 'tub' }, seed), tris = meshes(inst).reduce((a, o) => a + o.geometry.index.count / 3, 0); assert.ok(tris <= 15000, `tub ${kind} seed ${seed}: ${tris}`); inst.dispose(); }
});

test("the egg's outline is 59 by 44 mm, blunt at one end", () => {
  const inst = build('egg', {}), c = corners(inst); let x = 0, y = 0, at = 0; for (let k = 0; k < c.length; k += 3) { x = Math.max(x, Math.abs(c[k])); if (c[k + 1] > y) { y = c[k + 1]; at = c[k]; } }
  assert.ok(Math.abs(2 * x - 5.905) < 0.02 && Math.abs(y - 4.406) < 0.02, `${2 * x} ${y}`); assert.ok(at < -0.1, `widest at ${at}`); inst.dispose();
});

test('colour reaches one material; glow is gentle and goes back; dispose frees all', () => {
  const MAIN = { whole: 'shell', cutaway: 'shell', boiled: 'yolk', fried: 'yolk', single: 'hull', tub: 'tub' };
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, all = []; inst.object.traverse(o => { if (o.isMesh) all.push(o); });
    const parts = new Set(all.flatMap(o => [o.geometry, o.material])), mats = [...parts].filter(m => m.isMaterial && m.emissive), was = mats.map(m => m.color.getHex()), freed = new Set();
    const view = type === 'popcorn' && extra.view === 'cutaway' ? 'single' : extra.view ?? 'whole'; inst.setColor(0x123456); assert.deepEqual(mats.filter((m, i) => m.color.getHex() !== was[i]), [all.find(o => o.name === MAIN[view]).material], tag);
    inst.setGlow(1); for (const m of mats) assert.ok(m.emissiveIntensity > 0.1 && m.emissiveIntensity <= 0.4, tag); inst.setGlow(0); for (const m of mats) assert.equal(m.emissiveIntensity, 0);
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
