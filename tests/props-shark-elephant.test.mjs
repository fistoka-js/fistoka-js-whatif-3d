// shark and elephant: size, colour, motion, feet, trunk and skin checks in Node (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { STEP, footAt } from '../kit/props/elephant.js';

const VARIANTS = [...['african', 'asian'].flatMap(kind => ['standing', 'walking', 'spraying'].map(pose => ['elephant', { kind, pose }])),
  ...['great_white', 'hammerhead', 'whale_shark'].flatMap(kind => [false, true].map(mouth_open => ['shark', { kind, mouth_open }]))];
const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
// All points of a mesh at time t, in the animal's own axes (x forward, y up, z left).
const points = (inst, name, attr = 'position') => meshes(inst).filter(o => o.name === name).flatMap(o => {
  const a = o.geometry.attributes[attr], m = new THREE.Matrix4().copy(inst.object.children[0].matrixWorld).invert().multiply(o.matrixWorld); return Array.from({ length: a.count }, (_, i) => { const p = new THREE.Vector3().fromBufferAttribute(a, i); return attr === 'position' ? p.applyMatrix4(m) : p; });
});
const pose = (inst, t) => { inst.update(t, { params: {} }); inst.object.updateMatrixWorld(true); };

test('every variant is finite, under 15000 triangles, inside a tight box and the same after a jump in time; colour reaches only the skin; a glow keeps the pattern; dispose frees all', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, list = meshes(inst), box = measure(inst).clone(), got = new THREE.Box3(), v = new THREE.Vector3();
    const tris = list.reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count / 3, 0); assert.ok(tris <= 15000, `${tag}: ${tris} triangles`);
    for (let t = 0.07; t < 24; t += 0.83) {
      pose(inst, t); let low = 1e9;
      for (const o of list) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z), `${tag} at ${t}: not a number`); got.expandByPoint(v); low = Math.min(low, v.y); }
      if (type === 'elephant') assert.ok(Math.abs(low) < 0.02, `${tag} at ${t}: lowest point is ${low} from the floor`);
    }
    assert.ok(box.clone().expandByScalar(0.02).containsBox(got), `${tag}: ${JSON.stringify(got)} leaves ${JSON.stringify(box)}`);
    const a = box.getSize(new THREE.Vector3()), b = got.getSize(new THREE.Vector3()); for (const q of 'xyz') assert.ok(a[q] - b[q] < 3, `${tag}: the box is ${a[q] - b[q]} too big along ${q}`);
    const all = () => list.flatMap(o => [...o.matrixWorld.elements, ...o.geometry.attributes.position.array]); pose(inst, 7.3); const there = all(); pose(inst, 2.1); pose(inst, 7.3); assert.ok(all().every((x, i) => x === there[i]), `${tag}: not the same after a jump`);

    const parts = new Set(list.flatMap(o => [o.geometry, o.material])), mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()), freed = new Set(); inst.setColor(0x123456);
    assert.deepEqual(mats.filter((m, i) => m.color.getHex() !== was[i]), [list.find(o => o.name === 'skin').material], `${tag}: colour reaches more than the skin`);
    inst.setGlow(1); for (const m of mats) { assert.ok(m.emissiveIntensity > 0.3 && m.emissiveIntensity <= 0.6, `${tag}: glow ${m.emissiveIntensity}`); }
    inst.setGlow(0); for (const m of mats) assert.equal(m.emissiveIntensity, 0);
    for (const x of parts) x.addEventListener('dispose', () => freed.add(x)); inst.dispose(); assert.equal(freed.size, parts.size, `${tag}: ${parts.size - freed.size} parts not freed`);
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
  assert.equal([...text.keys()].filter(k => /elephant-|shark-/.test(k)).length, 2 + 6 + 1);          // elephant kinds, shark kinds with mouth shut and open, the shark's eye
});

test('the skin has no holes, no triangle that bridges two parts, and none that is stretched far or turned inside out in motion', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, skin = meshes(inst).find(o => o.name === 'skin'), idx = skin.geometry.index.array, edges = new Map();
    for (let i = 0; i < idx.length; i += 3) for (let q = 0; q < 3; q++) { const a = idx[i + q], b = idx[i + (q + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; edges.set(k, (edges.get(k) || 0) + 1); }
    assert.ok([...edges.values()].every(n => n % 2 === 0), `${tag}: open edge`);
    const rest = points(inst, 'skin', 'aC'), long = type === 'shark' ? 6.5 : 5; let far = 0; for (const k of edges.keys()) { const [a, b] = k.split('_').map(Number); far = Math.max(far, rest[a].distanceTo(rest[b])); } assert.ok(far < long, `${tag}: a rest edge is ${far} long`);
    for (const t of [0.4, 1.1, 2.9, 5.3]) {
      pose(inst, t); const p = points(inst, 'skin'), n = points(inst, 'skin', 'normal'); let max = 0, bad = 0, all = 0; for (const k of edges.keys()) { const [a, b] = k.split('_').map(Number); max = Math.max(max, p[a].distanceTo(p[b])); } assert.ok(max < long * 1.35, `${tag} at ${t}: an edge is ${max} long`);
      for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], f = p[b].clone().sub(p[a]).cross(p[c].clone().sub(p[a])), s = f.length(); all += s; if (f.dot(n[a].clone().add(n[b]).add(n[c])) < 0) bad += s; }
      assert.ok(bad / all < 0.002, `${tag} at ${t}: ${bad / all} of the skin faces inward`);
    }
    inst.dispose();
  }
});

test('elephant: feet land hind then fore on one side, then on the other; a foot on the floor moves back at one speed and is never lifted or sunk; nails 4 and 3 (African), 5 and 4 (Asian)', () => {
  const lands = ['RH', 'RF', 'LH', 'LF'].map(n => { for (let t = STEP.T; t < 2 * STEP.T + 0.01; t += 0.01) if (footAt(n, t).down && !footAt(n, t - 0.01).down) return t - STEP.T; });
  assert.ok(lands.every((t, i) => Math.abs(((t - i * STEP.T / 4) % STEP.T + STEP.T) % STEP.T) < 0.02), `lands at ${lands}`);
  for (const kind of ['african', 'asian']) {
    const inst = build('elephant', { kind, pose: 'walking' });
    for (const name of ['RH', 'RF', 'LH', 'LF']) {
      const many = { F: [4, 5], H: [3, 4] }[name[1]][kind === 'asian' ? 1 : 0], nails = meshes(inst).find(o => o.name === 'nails' + name); assert.equal(nails.geometry.index.count % many, 0); assert.equal(nails.geometry.index.count / many, meshes(inst).find(o => o.name === 'nailsRH').geometry.index.count / { african: 3, asian: 4 }[kind]);
      const skin = points(inst, 'skin', 'aC'), sole = skin.flatMap((p, i) => Math.abs(p.x - (name[1] === 'F' ? 13.5 : -16.5)) < 2.5 && Math.abs(p.z - (name[0] === 'L' ? 7 : -7)) < 2.5 && p.y < 0.01 ? [i] : []); assert.ok(sole.length > 2, `${kind} ${name}: no sole`);
      const speed = 2 * STEP.reach / { F: 0.72, H: 0.66 }[name[1]] / STEP.T;
      for (let t = 0; t < STEP.T; t += 0.1) {
        const now = footAt(name, t), then = footAt(name, t + 0.04); pose(inst, t); const a = points(inst, 'skin'); if (now.down) assert.ok(sole.every(i => a[i].y > -0.02), `${kind} ${name} at ${t}: sunk`);
        if (!now.down || !then.down || now.roll || then.roll) continue;
        assert.ok(sole.every(i => Math.abs(a[i].y) < 0.02), `${kind} ${name} at ${t}: the sole is off the floor`);
        pose(inst, t + 0.04); const b = points(inst, 'skin'); for (const i of sole) assert.ok(Math.abs((a[i].x - b[i].x) / 0.04 - speed) < 0.05 * speed && Math.abs(a[i].z - b[i].z) < 0.02, `${kind} ${name} at ${t}: the foot slides`);
      }
    }
    inst.dispose();
  }
});

test('elephant: the trunk stays clear of the tusks, the legs and the floor', () => {
  for (const [type, extra] of VARIANTS.slice(0, 6)) {
    const inst = build(type, extra), tag = JSON.stringify(extra), rest = points(inst, 'skin', 'aC'), flag = points(inst, 'skin', 'aS'), along = rest.map(p => (p.x - 38.5) * Math.cos(-0.6) + (p.y - 45.5) * Math.sin(-0.6));
    const trunk = rest.flatMap((_, i) => flag[i].y > 0.95 && along[i] > 13 ? [i] : []), legs = rest.flatMap((p, i) => p.x < 24 && p.y < 34 ? [i] : []); assert.ok(trunk.length > 300 && legs.length > 300);
    for (let t = 0.1; t < 12; t += 0.9) {
      pose(inst, t); const p = points(inst, 'skin'), tusks = points(inst, 'tusks'), near = (set, name, gap) => { let d = 1e9; for (const i of trunk) for (const q of set) d = Math.min(d, p[i].distanceToSquared(q)); assert.ok(Math.sqrt(d) > gap, `${tag} at ${t}: trunk ${Math.sqrt(d)} from the ${name}`); };
      near(tusks, 'tusks', 0.5); near(legs.map(i => p[i]), 'legs', 3); for (const i of trunk) assert.ok(p[i].y > 0.4, `${tag} at ${t}: trunk at ${p[i].y} above the floor`);
    }
    inst.dispose();
  }
});

// The ear stands outside the skin, seen from the side, at every time. Before the lobe was bent outward it sank 2.7 in (walking, t = 9).
test('elephant: the ears clear the shoulder and the forelegs', () => {
  for (const [type, extra] of VARIANTS.slice(0, 6)) {
    const inst = build(type, extra), tag = JSON.stringify(extra), idx = meshes(inst).find(m => m.name === 'skin').geometry.index.array;
    for (let t = 0.2; t < 12; t += 0.4) {
      pose(inst, t); const p = points(inst, 'skin'), ears = points(inst, 'ear');
      for (const [side, from] of [[1, 0], [-1, ears.length / 2]]) {
        const free = []; for (let i = 3; i < 9; i++) for (let j = 5; j < 32; j++) free.push(ears[from + i * 35 + j]);            // outer sheet, without the root and its ends
        const x0 = Math.min(...free.map(q => q.x)), x1 = Math.max(...free.map(q => q.x)), y0 = Math.min(...free.map(q => q.y)); let gap = 1e9;
        for (let k = 0; k < idx.length; k += 3) {
          const a = p[idx[k]], b = p[idx[k + 1]], c = p[idx[k + 2]]; if (a.z * side < 3 || Math.max(a.x, b.x, c.x) < x0 || Math.min(a.x, b.x, c.x) > x1 || Math.max(a.y, b.y, c.y) < y0) continue;
          const d = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y); if (!d) continue;
          for (const q of free) { const u = ((q.x - a.x) * (c.y - a.y) - (c.x - a.x) * (q.y - a.y)) / d, v = ((b.x - a.x) * (q.y - a.y) - (q.x - a.x) * (b.y - a.y)) / d; if (u >= 0 && v >= 0 && u + v <= 1) gap = Math.min(gap, side * (q.z - a.z - u * (b.z - a.z) - v * (c.z - a.z))); }
        }
        assert.ok(gap > 0.3 && gap < 1e9, `${tag} at ${t}: ear ${gap} from the skin`);
      }
    }
    inst.dispose();
  }
});

// Before: the middle of the upper lip stood 1 higher than its sides, with hard corners, and the side of the lower lip zigzagged by 0.32.
test('whale shark: both lips of the open mouth are smooth', () => {
  const inst = build('shark', { kind: 'whale_shark', mouth_open: true }); pose(inst, 0); const p = points(inst, 'skin'), rest = points(inst, 'skin', 'aC'), idx = meshes(inst).find(m => m.name === 'skin').geometry.index.array, low = i => Math.abs(rest[i].y - p[i].y) > 1e-3;      // the lower jaw keeps its closed place in aC
  // The furthest point (by far) where the edges of one jaw cross the plane axis = at.
  const reach = (jaw, axis, at, far) => { let m = -1e9; for (let k = 0; k < idx.length; k++) { const i = idx[k], j = idx[k % 3 < 2 ? k + 1 : k - 2], a = rest[i], b = rest[j]; if (low(i) !== jaw || low(j) !== jaw || (a[axis] - at) * (b[axis] - at) >= 0) continue; m = Math.max(m, far(a.clone().lerp(b, (at - a[axis]) / (b[axis] - a[axis])))); } return m; };
  const jag = l => Math.max(...l.slice(1, -1).map((v, i) => Math.abs(l[i] + l[i + 2] - 2 * v)));
  const upper = Array.from({ length: 33 }, (_, i) => reach(false, 'z', -7.99 + i / 2, q => q.x > 44 ? -q.y : -1e9)), side = Array.from({ length: 16 }, (_, i) => reach(true, 'x', 41 + 0.4 * i, q => q.z));
  assert.ok(jag(upper) < 0.1, `upper lip: ${upper}`); assert.ok(jag(side) < 0.2, `lower lip: ${side}`); inst.dispose();
});

test('shark: every fin grows out of the body (its first ring lies on the skin), the tail swings much wider than the snout', () => {
  for (const [type, extra] of VARIANTS.slice(6)) {
    const inst = build(type, extra), tag = JSON.stringify(extra); pose(inst, 0.3); const skin = points(inst, 'skin');
    for (const name of ['dorsal', 'pectoral', 'pelvic', 'dorsal2', 'anal']) for (const o of meshes(inst).filter(m => m.name === name)) { const a = o.geometry.attributes.position; for (let i = 0; i < 18; i++) { const p = new THREE.Vector3().fromBufferAttribute(a, i); assert.ok(Math.min(...skin.map(q => q.distanceTo(p))) < 2, `${tag}: ${name} hovers`); } }
    const rest = points(inst, 'skin', 'aC'), tip = p => p.x - Math.abs(p.z), snout = rest.reduce((a, p, i) => tip(p) > tip(rest[a]) ? i : a, 0); let front = 0, back = 0;
    for (let t = 0; t < 4; t += 0.1) { pose(inst, t); front = Math.max(front, Math.abs(points(inst, 'skin')[snout].z - rest[snout].z)); back = Math.max(back, Math.abs(points(inst, 'tail').reduce((a, b) => a.x < b.x ? a : b).z)); }
    assert.ok(back > 3 * front && back > 4, `${tag}: the snout swings ${front}, the tail ${back}`); inst.dispose();
  }
});
