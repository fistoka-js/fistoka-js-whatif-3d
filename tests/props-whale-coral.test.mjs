// whale and coral: size, colour, glow, motion, blow, polyps and bleach checks in Node (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const VARIANTS = [...['blue', 'humpback', 'sperm', 'orca'].map(kind => ['whale', { kind }]), ...['staghorn', 'brain', 'fan', 'table', 'reef'].map(kind => ['coral', { kind }])];
const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params = {}) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const own = (type, extra) => new THREE.Color(catalog.props[type].meta.ownColor(extra)).getHex();

test('every variant is finite, under 15000 triangles, inside a tight box and the same after a jump in time; colour and glow reach the living parts only; dispose frees all', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, list = meshes(inst), box = measure(inst).clone(), got = new THREE.Box3(), v = new THREE.Vector3();
    const tris = list.reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count / 3, 0); assert.ok(tris <= 15000, `${tag}: ${tris} triangles`);
    const sized = list.filter(o => o.name !== 'blow');                      // the spout is outside the size box on purpose (noBounds)
    for (let t = 0.07; t < 24; t += 0.83) {
      pose(inst, t, { polyps: 1 });
      for (const o of sized) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z), `${tag} at ${t}: not a number`); got.expandByPoint(v); }
    }
    assert.ok(box.clone().expandByScalar(0.02).containsBox(got), `${tag}: ${JSON.stringify(got)} leaves ${JSON.stringify(box)}`);
    const a = box.getSize(new THREE.Vector3()), b = got.getSize(new THREE.Vector3()); for (const q of 'xyz') assert.ok(a[q] - b[q] < 3, `${tag}: the box is ${a[q] - b[q]} too big along ${q}`);
    const all = () => list.flatMap(o => [...o.matrixWorld.elements, ...o.geometry.attributes.position.array]); pose(inst, 7.3); const there = all(); pose(inst, 2.1); pose(inst, 7.3); assert.ok(all().every((x, i) => x === there[i]), `${tag}: not the same after a jump`);

    const parts = new Set(list.flatMap(o => [o.geometry, o.material])), mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()), freed = new Set();
    const living = type === 'whale' ? [list.find(o => o.name === 'skin').material] : [...new Set(list.filter(o => !['polyps', 'rock'].includes(o.name)).map(o => o.material))];
    inst.setColor(0x123456); assert.deepEqual(mats.filter((m, i) => m.color.getHex() !== was[i]), living, `${tag}: colour reaches more or less than the living parts`);
    inst.setColor(own(type, extra)); assert.deepEqual(mats.map(m => m.color.getHex()), was, `${tag}: the natural colour does not come back`);
    inst.setGlow(1); for (const m of living) assert.ok(m.emissiveIntensity > 0.3 && m.emissiveIntensity <= 0.6, `${tag}: glow ${m.emissiveIntensity}`);
    inst.setGlow(0); for (const m of living) assert.equal(m.emissiveIntensity, 0);
    for (const x of parts) x.addEventListener('dispose', () => freed.add(x)); inst.dispose(); assert.equal(freed.size, parts.size, `${tag}: ${parts.size - freed.size} parts not freed`);
  }
});

test('materials with one compiled shader (same cache key) have the same shader text over all variants and all bleach values', () => {
  const text = new Map();
  for (const [type, extra] of VARIANTS) for (const bleach of [0, 1]) {
    const inst = build(type, extra); pose(inst, 1, { bleach });
    for (const { material: m } of meshes(inst)) {
      const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, key = m.type + m.customProgramCacheKey(); m.onBeforeCompile(s);
      const all = s.vertexShader + s.fragmentShader; assert.equal(text.get(key) ?? all, all, `${type} ${JSON.stringify(extra)}: ${key}`); text.set(key, all);
    }
    inst.dispose();
  }
  assert.equal([...text.keys()].filter(k => /whale-|coral-/.test(k)).length, 4 + 1 + 5);       // whale kinds, the whale eye, coral parts (staghorn, brain, fan, table, polyp)
});

test('whale: the whole skin is closed, and the fluke beats up and down (like a whale), not side to side (like a fish)', () => {
  for (const kind of ['blue', 'humpback', 'sperm', 'orca']) {
    const inst = build('whale', { kind }), skin = meshes(inst).find(o => o.name === 'skin'), idx = skin.geometry.index.array, edges = new Map();
    for (let i = 0; i < idx.length; i += 3) for (let q = 0; q < 3; q++) { const a = idx[i + q], b = idx[i + (q + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; edges.set(k, (edges.get(k) || 0) + 1); }
    assert.ok([...edges.values()].every(n => n % 2 === 0), `${kind}: open edge`);
    // as in the shark test: in motion no edge stretches far and almost no skin turns inside out (the bend turns normals in x-y here, not x-z)
    const vec = attr => { const a = skin.geometry.attributes[attr]; return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i)); }, rest = vec('aC'), pairs = [...edges.keys()].map(k => k.split('_').map(Number));
    const far = Math.max(...pairs.map(([a, b]) => rest[a].distanceTo(rest[b]))); assert.ok(far < 6, `${kind}: a rest edge is ${far} long`);
    for (const t of [0.4, 1.1, 2.9, 5.3]) {
      inst.update(t, { params: {} }); const p = vec('position'), n = vec('normal'); let bad = 0, all = 0; const max = Math.max(...pairs.map(([a, b]) => p[a].distanceTo(p[b]))); assert.ok(max < far * 1.35, `${kind} at ${t}: an edge is ${max} long`);
      for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], f = p[b].clone().sub(p[a]).cross(p[c].clone().sub(p[a])), s = f.length(); all += s; if (f.dot(n[a].clone().add(n[b]).add(n[c])) < 0) bad += s; }
      assert.ok(bad / all < 0.002, `${kind} at ${t}: ${bad / all} of the skin faces inward`);
    }
    const fluke = meshes(inst).find(o => o.name === 'fluke'), p = fluke.geometry.attributes.position, ys = [], zs = [];
    for (let t = 0; t < 6; t += 0.2) { inst.update(t, { params: {} }); let tip = 0; for (let i = 1; i < p.count; i++) if (Math.abs(p.getZ(i)) > Math.abs(p.getZ(tip))) tip = i; ys.push(p.getY(tip)); zs.push(Math.abs(p.getZ(tip))); }
    const span = l => Math.max(...l) - Math.min(...l); assert.ok(span(ys) > 4 && span(zs) < 0.5 * span(ys), `${kind}: fluke tip moves ${span(ys)} up and down, ${span(zs)} sideways`);
    inst.dispose();
  }
});

test('whale: blow 0 shows no spout; blow 1 sends mist up from the head, above the body', () => {
  for (const kind of ['blue', 'humpback', 'sperm', 'orca']) {
    const inst = build('whale', { kind }), puffs = meshes(inst).filter(o => o.name === 'blow'), skin = meshes(inst).find(o => o.name === 'skin');
    pose(inst, 3, { blow: 0 }); assert.ok(puffs.every(o => !o.visible || !o.parent.visible), `${kind}: spout shows at blow 0`);
    pose(inst, 3, { blow: 1 }); assert.ok(puffs[0].parent.visible, `${kind}: no spout at blow 1`);
    skin.geometry.computeBoundingBox(); const top = skin.geometry.boundingBox.max.y, high = puffs.filter(o => o.position.y > top + 1).length;
    assert.ok(high > puffs.length / 3, `${kind}: only ${high} of ${puffs.length} puffs above the back`);
    inst.dispose();
  }
});

test('coral: polyps pull in at 0 and reach out and sway at 1; bleach drives the shader to white; the fan sways in the current', () => {
  for (const kind of ['staghorn', 'brain', 'table', 'reef']) {
    const inst = build('coral', { kind }), polyps = meshes(inst).find(o => o.name === 'polyps'), p = polyps.geometry.attributes.position, len = () => { let s = 0; for (let i = 0; i < p.count; i += 4) s += Math.hypot(p.getX(i + 3) - p.getX(i), p.getY(i + 3) - p.getY(i), p.getZ(i + 3) - p.getZ(i)); return s / (p.count / 4); };
    pose(inst, 1, { polyps: 0 }); const shut = len(); pose(inst, 1, { polyps: 1 }); const open = len(), at1 = Array.from(p.array); pose(inst, 2.2, { polyps: 1 });
    assert.ok(shut < 0.1 && open > 0.6, `${kind}: tentacles ${shut} long pulled in, ${open} out`);
    assert.ok(Array.from(p.array).some((x, i) => Math.abs(x - at1[i]) > 0.1), `${kind}: polyps do not sway`);
    for (const bleach of [0, 1]) {
      pose(inst, 1, { bleach }); const m = meshes(inst).find(o => o.name === kind || o.name === 'brain').material, s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s);
      assert.equal(s.uniforms.uBleach.value, bleach, `${kind}: bleach uniform`); assert.match(s.fragmentShader, /lay\(vec3\(0\.95, 0\.94, 0\.9\)[^;]*uBleach\)/, `${kind}: no white bleach layer`);
    }
    inst.dispose();
  }
  const fan = build('coral', { kind: 'fan' }), g = meshes(fan)[0].geometry.attributes.position; pose(fan, 0); const a = Array.from(g.array); pose(fan, 1.5);
  assert.ok(Array.from(g.array).some((x, i) => i % 3 === 2 && Math.abs(x - a[i]) > 0.5), 'the fan does not sway');
  assert.ok(!meshes(fan).some(o => o.name === 'polyps'), 'the docs say no polyps are drawn on the fan'); fan.dispose();
});

test('whale: the nose stays well off both the front and the three-quarter camera, so the outline reads', () => {
  for (const kind of ['blue', 'humpback', 'sperm', 'orca']) {
    const inst = build('whale', { kind }); inst.object.updateMatrixWorld(true);
    const nose = new THREE.Vector3(1, 0, 0).transformDirection(meshes(inst).find(o => o.name === 'skin').matrixWorld), az = Math.atan2(nose.x, nose.z) * 180 / Math.PI;
    for (const camera of [0, 35]) assert.ok(az - camera > 55 && az - camera < 125, `${kind}: nose ${az - camera} degrees from the camera`);
    inst.dispose();
  }
});
