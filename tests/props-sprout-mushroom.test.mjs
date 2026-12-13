// seed_sprout and mushroom: size, growth, colour, glow, spores and shader checks in Node (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const VARIANTS = [...['bean', 'pea'].flatMap(kind => [true, false].map(soil => ['seed_sprout', { kind, soil }])),
  ...['fly_agaric', 'button', 'glowing'].flatMap(kind => [[false, false], [true, false], [false, true], [true, true]].map(([cut, more]) => ['mushroom', { kind, cut, mycelium: more, spores: more }]))];
const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, growth) => { inst.update(t, { params: { growth } }); inst.object.updateMatrixWorld(true); };
// Every corner of every mesh in the prop's own axes, one long list; skip = names left out.
function corners(inst, skip = []) {
  const out = [], v = new THREE.Vector3();
  for (const o of meshes(inst)) if (!skip.includes(o.name)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); }
  return out;
}

test('every variant: finite, at most 15000 triangles, inside a tight box at every growth and time, the same after a jump', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, box = measure(inst).clone().expandByScalar(1e-4), got = new THREE.Box3(), v = new THREE.Vector3();
    const tris = meshes(inst).reduce((n, o) => n + o.geometry.index.count / 3, 0); assert.ok(tris <= 15000, `${tag}: ${tris} triangles`);
    for (let k = 0; k <= 90; k++) {                                // at growth 1 long enough to meet the furthest spores
      const g = k < 31 ? k / 30 : 1, t = k * 1.37; pose(inst, t, g); const p = corners(inst);
      for (let i = 0; i < p.length; i += 3) got.expandByPoint(v.set(p[i], p[i + 1], p[i + 2]));
      assert.ok(p.every(Number.isFinite), `${tag}: not a number at growth ${g}`); assert.ok(box.containsBox(got), `${tag}: leaves its box at growth ${g}, time ${t}: ${JSON.stringify(got)} ${JSON.stringify(box)}`);
    }
    const a = box.getSize(new THREE.Vector3()), b = got.getSize(new THREE.Vector3()); for (const q of 'xyz') assert.ok(a[q] - b[q] < 0.15, `${tag}: the box is ${a[q] - b[q]} too big along ${q}`);
    pose(inst, 3.3, 0.62); const there = corners(inst); pose(inst, 9.1, 0.2); pose(inst, 3.3, 0.62); assert.deepEqual(corners(inst), there, `${tag}: not the same after a jump`);
    inst.update(1); inst.dispose();
  }
});

test('growth never jumps: in tiny steps of 1/480 no point moves further than 0.06 (the props are 2 to 6 high)', () => {
  for (const [type, extra] of VARIANTS.filter(([, e]) => e.soil !== false && !e.mycelium && !e.cut)) {
    const inst = build(type, extra); let was = null, worst = [0, 0];
    // A leaf stalk is a thin round tube whose corners may turn round its own axis, which cannot be seen.
    for (let k = 0; k <= 480; k++) { pose(inst, 1, k / 480); const p = corners(inst, ['soil', 'leaf stalk']); if (was) for (let i = 0; i < p.length; i += 3) { const d = Math.hypot(p[i] - was[i], p[i + 1] - was[i + 1], p[i + 2] - was[i + 2]); if (d > worst[0]) worst = [d, k / 480]; } was = p; }
    assert.ok(worst[0] < 0.06, `${type} ${JSON.stringify(extra)}: a point moves ${worst[0]} at growth ${worst[1]}`); inst.dispose();
  }
});

test('the sprout: shoot and root are one closed tube at every growth, and the seed leaves stay on it; the pea seed stays below the ground, the bean seed leaves it', () => {
  for (const kind of ['bean', 'pea']) {
    const inst = build('seed_sprout', { kind }), list = meshes(inst), axis = list.find(o => o.name === 'skin'), seeds = list.filter(o => o.name === 'seed leaf'), v = new THREE.Vector3(), at = (o, i) => v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld).clone();
    const middle = o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    for (let g = 0; g <= 1; g += 0.05) {
      pose(inst, 2, g); const n = axis.geometry.attributes.position.count / 10, rings = Array.from({ length: n }, (_, i) => at(axis, i * 10).add(at(axis, i * 10 + 4)).multiplyScalar(0.5));
      rings.forEach((p, i) => i && assert.ok(p.distanceTo(rings[i - 1]) < 0.11, `${kind} at ${g}: a gap of ${p.distanceTo(rings[i - 1])} in the tube`));
      for (const s of seeds) { let near = 9; for (let i = 0; i < s.geometry.attributes.position.count; i++) { const p = at(s, i); for (const r of rings) near = Math.min(near, p.distanceTo(r)); } assert.ok(near < 0.12, `${kind} at ${g}: a seed leaf is ${near} from the stem`); }
    }
    pose(inst, 0, 1); for (const s of seeds) assert.equal(middle(s).y > 0.5, kind === 'bean'); if (kind === 'pea') for (const s of seeds) assert.ok(new THREE.Box3().setFromObject(s).max.y < 0);
    inst.dispose();
  }
});

test('the bean never sinks: the middle of its seed leaves only rises until they stand clear of the ground', () => {
  const inst = build('seed_sprout', { kind: 'bean' }), seeds = meshes(inst).filter(o => o.name === 'seed leaf'), v = new THREE.Vector3(); let top = -9;
  for (let k = 0; k <= 70; k++) {
    pose(inst, 0, k / 100); let y = 0, n = 0; for (const o of seeds) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++, n++) y += v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).y;
    assert.ok(y / n > top - 0.01, `at growth ${k / 100} the seed is at ${y / n}, it was at ${top}`); top = Math.max(top, y / n);
  }
  assert.ok(top > 0.5); inst.dispose();
});

test('the bean hook breaks the ground first: when it shows, the whole seed is still below the surface and lower than the hook', () => {
  const inst = build('seed_sprout', { kind: 'bean' }), list = meshes(inst), top = n => Math.max(...list.filter(o => o.name === n).map(o => new THREE.Box3().setFromObject(o, true).max.y));
  let g = 0; do pose(inst, 0, g += 0.005); while (top('skin') < 0.05);
  const hook = top('skin'), seed = Math.max(top('seed coat'), top('seed leaf')); assert.ok(g > 0.4 && g < 0.55, `the hook shows at growth ${g}`);
  assert.ok(seed < 0 && seed < hook - 0.08, `growth ${g}: hook at ${hook}, seed at ${seed}`); inst.dispose();
});

test('the button gills glow in the colour of this very frame after a jump (the engine calls setGlow before update)', () => {
  const inst = build('mushroom', { kind: 'button' }), gill = meshes(inst).find(o => o.name === 'gills').material;
  for (const g of [0.3, 1, 0.6]) { inst.setGlow(1); pose(inst, 1, g); assert.equal(gill.emissive.getHex(), gill.color.getHex(), `growth ${g}`); }
  inst.dispose();
});

test('fungus threads stay in the soil; spores stay in the box all the way round their loop', () => {
  for (const kind of ['fly_agaric', 'button']) {
    const inst = build('mushroom', { kind, cut: true, mycelium: true, spores: true }), of = n => meshes(inst).find(o => o.name === n), top = new THREE.Box3().setFromObject(of('threads'), true).max.y;
    assert.ok(top < -0.08, `${kind}: a thread reaches ${top}`);
    for (let t = 0; t < 9; t += 0.03) { pose(inst, t, 1); assert.ok(inst.bounds.containsBox(of('spores').geometry.boundingBox), `${kind}: a spore leaves the box at ${t}`); }
    inst.dispose();
  }
});

test('the pea shoot comes out between the seed leaves: no corner of it inside one, none of its edges through the coat; it starts inside the seed', () => {
  const inst = build('seed_sprout', { kind: 'pea' }), list = meshes(inst), of = n => list.filter(o => o.name === n), [axis] = of('skin'), p = axis.geometry.attributes.position, seeds = of('seed leaf'), ray = new THREE.Raycaster(), NR = 44, A = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Vector3(), inv = new THREE.Matrix4();
  const size = [0.43, 0.43, 0.42], mid = [0.27, 0.06];             // KIND.pea
  for (let k = 8; k <= 50; k++) {
    const g = k / 50; pose(inst, 0, g);
    for (let i = NR + 1; i < p.count / 10; i++) for (let j = 0; j < 9; j++) {
      B.fromBufferAttribute(p, i * 10 + j).applyMatrix4(axis.matrixWorld); A.fromBufferAttribute(p, i * 10 - 10 + j).applyMatrix4(axis.matrixWorld);
      seeds.forEach((o, n) => { q.copy(B).applyMatrix4(inv.copy(o.matrixWorld).invert()); const x = (q.x - mid[0]) / size[0], y = (q.y - mid[1]) / size[1], z = n ? -q.z : q.z; assert.ok(Math.hypot(x, y, z / size[2]) > 0.99 || z < 0.013 + 0.035 * (1 - x * x - y * y), `growth ${g}: ring ${i} lies inside a seed leaf`); });
      const l = A.distanceTo(B); if (l > 1e-6) { ray.set(A, B.sub(A).divideScalar(l)); ray.far = l; assert.equal(ray.intersectObjects(of('seed coat')).length, 0, `growth ${g}: ring ${i} goes through the coat`); }
    }
  }
  const out = g => { pose(inst, 0, g); B.fromBufferAttribute(p, p.count - 1).applyMatrix4(axis.matrixWorld).applyMatrix4(inv.copy(seeds[0].matrixWorld).invert()); return Math.hypot((B.x - mid[0]) / size[0], (B.y - mid[1]) / size[1]); };
  assert.ok(out(0.3) < 1 && out(0.48) > 1.1); inst.dispose();
});

test('colour reaches only cap, or shoot and leaves; glow is gentle and goes back; dispose frees all', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, list = meshes(inst), parts = new Set(list.flatMap(o => [o.geometry, o.material])), mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()), freed = new Set();
    inst.setColor(0x123456); assert.deepEqual(mats.filter((m, i) => m.color.getHex() !== was[i]), [list.find(o => o.name === 'skin').material], tag);
    const rest = mats.map(m => m.emissiveIntensity * (m.emissive.getHex() ? 1 : 0)); inst.setGlow(1); mats.forEach((m, i) => { const d = m.emissiveIntensity - rest[i]; assert.ok(d > 0.2 && d <= 0.4, `${tag}: glow ${d}`); });
    inst.setGlow(0); mats.forEach((m, i) => assert.equal(m.emissiveIntensity, rest[i]));
    if (extra.kind === 'glowing') assert.deepEqual(new Set(list.filter(o => o.material.emissiveIntensity > 0 && o.name !== 'spores').map(o => o.name)), new Set(['skin', 'gills']), tag);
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
