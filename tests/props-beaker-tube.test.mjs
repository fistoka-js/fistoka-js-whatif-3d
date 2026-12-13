// beaker and test_tube: true scale, liquid inside the glass, draw order, size limits, colour, glow, dispose, shader keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { SPECS } from '../kit/props/beaker.js';
import { SPEC } from '../kit/props/test_tube.js';
import { cavity } from '../kit/props/lib/labGlass.js';

const VARIANTS = [
  ...['beaker', 'conical_flask', 'cylinder'].flatMap(kind => [{ bubbling: 'gentle' }, { bubbling: 'boiling' }, { oil: true, bubbling: 'boiling' }].map(x => ['beaker', { kind, ...x }])),
  ...['none', 'rack', 'clamp'].flatMap(holder => ['none', 'fizz', 'cabbage', 'limewater'].map(kind => ['test_tube', { holder, kind }]))];
const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const pose = (inst, t, fill, reaction) => { inst.update(t, { params: { fill, reaction } }); inst.object.updateMatrixWorld(true); };
const points = o => { const p = o.geometry.attributes.position, q = o.geometry.attributes.aQ, out = []; for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i), q ? q.getZ(i) : 0]); return out; };
// everything on screen as numbers: places, uniforms, colours
const picture = inst => meshes(inst).flatMap(o => [o.visible ? 1 : 0, ...(o.visible ? o.geometry.attributes.position.array : []), ...[o.material].flatMap(m => [...(m.color ? m.color.toArray() : []), ...(m.emissive ? m.emissive.toArray() : [])])]);

test('finite, at most 15000 triangles, inside the size box, same after a jump, at every fill and reaction', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = JSON.stringify([type, extra]), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(Math.abs(box.min.y) < 0.002, name + ' stands on the floor');
    for (const fill of [0, 0.01, 0.4, 1]) for (const re of type === 'beaker' ? [0] : [0, 0.2, 0.5, 0.8, 1]) {
      pose(inst, 0.7 + fill * 9 + re * 3, fill, re);
      assert.ok(countTriangles(inst.object) <= 15000, `${name} ${countTriangles(inst.object)} triangles`);
      for (const o of meshes(inst)) if (o.visible) for (const p of points(o)) { v.set(p[0], p[1], p[2]).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} ${o.name} fill ${fill} reaction ${re}`); }
    }
    pose(inst, 3.3, 0.6, 0.45); const a = picture(inst); pose(inst, 40, 0.1, 1); pose(inst, 3.3, 0.6, 0.45);
    assert.deepEqual(picture(inst), a, name + ' after a jump');
    inst.dispose();
  }
});

test('the scale is true: each mark holds its volume, and fill stands at that mark (middle of the meniscus)', () => {
  for (const [kind, S] of Object.entries(SPECS)) {
    const cav = cavity(S.inner), inst = build('beaker', { kind }), liquid = meshes(inst).find(o => o.name === 'liquid');
    for (const ml of [S.marks[0], S.ml / 2, S.ml]) {
      let sum = 0; const y = cav.height(ml), n = 20000; for (let i = 0; i < n; i++) sum += Math.PI * cav.r(cav.floor + (y - cav.floor) * (i + 0.5) / n) ** 2 * (y - cav.floor) / n / 1000;
      assert.ok(Math.abs(sum - ml) < 0.002 * S.ml, `${kind} ${ml} ml: ${sum}`);
      pose(inst, 0, ml / S.ml); const p = points(liquid); assert.ok(Math.abs(p[p.length - 1][1] - y) < 0.05, `${kind} middle of the surface`);
      assert.ok(Math.max(...p.map(q => q[1])) > y + 1, 'the liquid climbs the glass');
    }
    const brim = cav.volume(cav.top); assert.ok(brim > S.ml * 1.05, `${kind} brim ${brim}`);
  }
  const brim = cavity(SPEC.inner).volume(149); assert.ok(brim > 52 && brim < 60, `tube brim ${brim} ml, makers say about 55`);
});

test('liquid, foam and bubbles stay inside the glass', () => {
  for (const [type, extra] of VARIANTS.filter(([, x]) => !x.holder || x.holder === 'none')) {
    const S = type === 'beaker' ? SPECS[extra.kind] : SPEC, cav = cavity(S.inner), inst = build(type, extra);
    for (let k = 0; k < 40; k++) {
      pose(inst, k * 0.37, [0.05, 0.3, 0.7, 1][k % 4], (k % 11) / 10);
      const water = meshes(inst).find(o => o.name === 'liquid'), seen = points(water), K = water.geometry.attributes.aK;
      seen.forEach(([x, y, z], i) => { if (!K.getX(i) && y > cav.floor + 1) assert.ok(cav.r(y) - Math.hypot(x, z) < 0.8, `${type} ${JSON.stringify(extra)} liquid ${(cav.r(y) - Math.hypot(x, z)).toFixed(2)} mm from the glass at ${y.toFixed(1)}`); });
      for (const o of meshes(inst)) if (o.visible && /^(liquid|oil|foam|bubbles|settled)/.test(o.name)) for (const [x, y, z, r] of points(o)) {
        const s = o.scale.x; assert.ok(Math.hypot(x, z) * s + r <= cav.r(y) - 0.04 && y - r >= cav.floor + 0.1 - (o.name === 'settled solid' ? 0.2 : 0) && y + r < cav.top - 1, `${type} ${JSON.stringify(extra)} ${o.name} at ${[x, y, z, r].map(v => v.toFixed(2))}, glass ${cav.r(y).toFixed(2)}`);
      }
    }
  }
});

test('see-through parts share one depth, so they are drawn in the order they were made, also after time has passed', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra); pose(inst, 2, 0.8, 0.5);
    for (const g of new Set(meshes(inst).filter(o => o.name === 'glass near').map(o => o.parent))) {
      const see = g.children.filter(o => o.material.transparent), z = see.map(o => o.geometry.boundingSphere.center.toArray().join());
      assert.equal(new Set(z).size, 1, 'one depth');
      const order = [...see].sort((a, b) => a.id - b.id).map(o => o.name), at = n => order.indexOf(n);
      assert.ok(at('glass far') === 0 && at('glass near') === order.length - 1 && at('liquid underside') < at('liquid') && at('bubbles') < at('glass near inside') && (at('oil') < 0 || at('liquid') < at('oil')), order.join());
    }
  }
});

test('no jump: level, foam, white layer and bubbles move smoothly', () => {
  for (const [type, extra] of [['beaker', { bubbling: 'boiling' }], ['test_tube', { kind: 'fizz' }], ['test_tube', { kind: 'limewater' }]]) {
    const inst = build(type, extra); let last = null;
    for (let i = 0; i <= 600; i++) {
      pose(inst, 5 + i / 240, 0.6, i / 600); const now = meshes(inst).filter(o => o.visible && /^(liquid|foam|settled|bubbles)/.test(o.name)).map(o => [o.name, points(o)]);
      if (last) for (const [n, p] of now) { const q = (last.find(x => x[0] === n) || [])[1]; if (q) p.forEach((v, j) => { if (Math.max(v[3], q[j][3]) > 0.35 || n !== 'bubbles') assert.ok(Math.hypot(v[0] - q[j][0], v[1] - q[j][1], v[2] - q[j][2]) < 2.5, `${type} ${n} jumps at step ${i}`); }); }
      last = now;
    }
  }
});

test('reactions in the right order: purple to red; milky, then clear with a white layer; foam up and down', () => {
  const of = inst => { const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; meshes(inst).find(o => o.name === 'liquid').material.onBeforeCompile(s); return s.uniforms; };
  const cab = build('test_tube', { kind: 'cabbage' }), u = of(cab), top = () => u.uLevel.value;
  pose(cab, 1, 0.6, 0); assert.ok(u.uFront.value > top() + 12); pose(cab, 1, 0.6, 1); assert.ok(u.uFront.value < -12); assert.ok(u.uC2.value.r > 3 * u.uC2.value.b);
  const lime = build('test_tube', { kind: 'limewater' }), w = of(lime), bed = meshes(lime).find(o => o.name === 'settled solid');
  pose(lime, 1, 0.6, 0); assert.ok(w.uCloud.value === 0 && !bed.visible); pose(lime, 1, 0.6, 0.38); assert.ok(w.uCloud.value > 0.9 && !bed.visible); pose(lime, 1, 0.6, 1); assert.ok(bed.visible && w.uFront.value < 0);
  const fizz = build('test_tube', { kind: 'fizz' }), foam = meshes(fizz).find(o => o.name === 'foam'), top0 = cavity(SPEC.inner).height(0.6 * SPEC.ml), high = r => { pose(fizz, 1, 0.6, r); return foam.visible ? Math.max(...points(foam).map(p => p[1])) : 0; };
  assert.ok(high(0) === 0 && high(0.5) > top0 + 25 && high(1) < high(0.5) - 15);
});

test('colour and glow reach only the liquid (middle tube in the rack); dispose frees all', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra); pose(inst, 1, 0.6, 0); const all = meshes(inst).filter(o => o.material.color), was = all.map(o => o.material.color.getHex());
    inst.setColor(0x123456); inst.setGlow(1); pose(inst, 1, 0.6, 0);
    const main = all.filter((o, i) => o.material.color.getHex() !== was[i]); assert.ok(main.length && main.every(o => /^liquid/.test(o.name)), type + JSON.stringify(extra) + main.map(o => o.name));
    const lit = all.filter(o => o.material.emissive.r > 0 && /^(liquid|oil)/.test(o.name)); assert.ok(lit.length >= 2 && new Set(lit.map(o => o.parent)).size === 1);
    inst.setGlow(0); assert.ok(lit.every(o => o.material.emissive.r === 0));
    const things = new Set(meshes(inst).flatMap(o => [o.geometry, o.material])); let freed = 0; things.forEach(x => x.addEventListener('dispose', () => freed++));
    inst.dispose(); assert.equal(freed, things.size, type + JSON.stringify(extra));
  }
});

test('one shader text per cache key', () => {
  const seen = new Map();
  for (const [type, extra] of VARIANTS) for (const { material: m } of meshes(build(type, extra))) {
    if (m.isShaderMaterial) continue;
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s);
    const key = m.type + m.customProgramCacheKey(), text = s.vertexShader + s.fragmentShader;
    assert.equal(seen.get(key) ?? text, text, key); seen.set(key, text);
  }
});
