// penguin and owl: size, colour, motion, feet, skin and wing checks in Node (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import * as penguin from '../kit/props/penguin.js';
import * as owl from '../kit/props/owl.js';

const VARIANTS = ['penguin', 'owl'].flatMap(type => { const { kind, pose } = catalog.props[type].meta.params; return kind.values.flatMap(k => pose.values.map(p => [type, k, p])); });
const made = new Map();                                                         // every variant is built once and shared by the tests; the last test frees them
const build = (type, kind, pose) => made.get(type + kind + pose) ?? made.set(type + kind + pose, catalog.props[type].build({ color: null, kind, pose }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() })).get(type + kind + pose);
const meshes = (inst, name) => { const l = []; inst.object.traverse(o => { if (o.isMesh && (!name || o.name === name)) l.push(o); }); return l; };
const pose = (inst, t) => { inst.update(t, { params: {} }); inst.object.updateMatrixWorld(true); };
const each = (o, fn, v = new THREE.Vector3()) => { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) fn(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld), i); };

test('penguin, owl: finite, under 15000 triangles, inside a tight box, on the floor, the same after a jump in time', () => {
  for (const [type, kind, p] of VARIANTS) {
    const inst = build(type, kind, p), tag = `${type} ${kind} ${p}`, list = meshes(inst), box = measure(inst).clone(), got = new THREE.Box3(), stands = !/swimming|flying|perched/.test(p);
    const tris = list.reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count / 3, 0); assert.ok(tris <= 15000, `${tag}: ${tris} triangles`);
    assert.equal(catalog.props[type].meta.floats({ pose: p }), !stands, tag);
    for (let t = 0.03; t < 12; t += 0.29) {
      pose(inst, t); let low = 1e9;
      for (const o of list) each(o, v => { if (!Number.isFinite(v.x + v.y + v.z)) assert.fail(`${tag} at ${t}: ${o.name} is not a number`); got.expandByPoint(v); low = Math.min(low, v.y); });
      if (stands) assert.ok(low > -0.02 && low < 0.1, `${tag} at ${t}: lowest point ${low}`);
    }
    assert.ok(box.clone().expandByScalar(0.01).containsBox(got), `${tag}: ${JSON.stringify(got)} leaves ${JSON.stringify(box)}`);
    const a = box.getSize(new THREE.Vector3()), b = got.getSize(new THREE.Vector3()); for (const q of 'xyz') assert.ok(a[q] - b[q] < 0.9, `${tag}: the box is ${a[q] - b[q]} too big along ${q}`);
    const all = () => list.flatMap(o => [...o.matrixWorld.elements, ...o.geometry.attributes.position.array]); pose(inst, 7.3); const there = all(); pose(inst, 2.1); pose(inst, 7.3); assert.ok(all().every((x, i) => x === there[i]), `${tag}: not the same after a jump`);
    pose(inst, 0); const start = all(); pose(inst, 12); assert.ok(all().every((x, i) => Math.abs(x - start[i]) < 1e-3), `${tag}: the 12 s loop jumps`);
  }
});

test('penguin, owl: materials that share a shader key have the same shader text', () => {
  const text = new Map();
  for (const v of VARIANTS) {
    const inst = build(...v);
    for (const { material: m } of meshes(inst)) {
      const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, key = m.type + m.customProgramCacheKey(); m.onBeforeCompile(s);
      const all = s.vertexShader + s.fragmentShader; assert.equal(text.get(key) ?? all, all, `${v}: ${key}`); text.set(key, all);
    }
  }
  assert.equal([...text.keys()].filter(k => /penguin|owl/.test(k)).length, 5 + 7);                  // penguin: 3 coats, eye, foot; owl: 3 coats, eye, 2 kinds of toes, branch
});

test('penguin, owl: the skin is closed, no triangle bridges two parts or is stretched far, at rest or in motion', () => {
  for (const [type, kind, p] of VARIANTS) {
    const inst = build(type, kind, p), tag = `${type} ${kind} ${p}`, { geometry: g } = meshes(inst, 'skin')[0], idx = g.index.array, edges = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), P = g.attributes.position;
    for (let i = 0; i < idx.length; i += 3) for (let q = 0; q < 3; q++) { const x = idx[i + q], y = idx[i + (q + 1) % 3], k = Math.min(x, y) * 1e5 + Math.max(x, y); edges.set(k, (edges.get(k) || 0) + 1); }
    assert.ok([...edges.values()].every(n => n % 2 === 0), `${tag}: open edge`);
    for (const t of [0, 0.3, 0.9, 1.3, 2.2, 2.4, 3, 10.6]) { pose(inst, t); let far = 0; for (const k of edges.keys()) far = Math.max(far, a.fromBufferAttribute(P, Math.floor(k / 1e5)).distanceTo(b.fromBufferAttribute(P, k % 1e5))); assert.ok(far < 5, `${tag} at ${t}: an edge is ${far} long`); }
  }
});

test('penguin: the flippers never cut the body; waddling, one foot is always flat on its place and never slides', () => {
  for (const [type, kind, p] of VARIANTS) if (type === 'penguin') {
    const inst = build(type, kind, p), g = meshes(inst, 'skin')[0].geometry, P = g.attributes.position, S = g.attributes.aS, C = g.attributes.aC, A = penguin.shape(penguin.KINDS[kind], p === 'swimming', p === 'swimming' ? 1.32 : 0);
    const out = []; for (let i = 0; i < P.count; i++) if (S.getY(i) > 0.99 && C.getY(i) < 22) out.push(i); assert.ok(out.length > 300, `${kind} ${p}: ${out.length} flipper points`);
    for (let t = 0; t < 12; t += p === 'standing' ? 0.25 : 1 / 8) { pose(inst, t); for (const i of out) { const q = [P.getX(i), P.getY(i), P.getZ(i)], d = Math.min(A.torso(...q), A.head(...q)); if (d < 0.15) assert.fail(`${kind} ${p} at ${t}: flipper ${d} from the body`); } }
    if (p === 'waddling') {
      const feet = meshes(inst, 'foot'), home = [null, null]; let both = 0;
      for (let t = 0; t < 2.4; t += 1 / 24) {
        pose(inst, t); const flat = feet.map((o, k) => { let low = 1e9; each(o, v => { low = Math.min(low, v.y); }); const at = o.matrixWorld.elements; assert.ok(low > -0.01, `${kind} at ${t}: a foot ${low} under the floor`); if (low > 0.001) { both++; return false; } home[k] ??= [...at]; assert.ok(at.every((x, i) => Math.abs(x - home[k][i]) < 1e-3), `${kind} at ${t}: a foot slides`); return true; });
        assert.ok(flat[0] || flat[1], `${kind} at ${t}: no foot on the floor`);
      }
      assert.ok(both > 20, `${kind}: the feet hardly lift`);
    }
  }
});

// The head turns, the back does not: skin far below the neck stays where it is (flying owl, swimming penguin).
test('flying owl, swimming penguin: the back and rump skin does not follow the head turn', () => {
  for (const [type, kind, p] of VARIANTS) if ((type === 'owl' && p === 'flying') || (type === 'penguin' && p === 'swimming')) {
    const inst = build(type, kind, p), P = meshes(inst, 'skin')[0].geometry.attributes.position; pose(inst, 0);
    const rest = Float32Array.from(P.array), low = []; for (let i = 0; i < P.count; i++) if (rest[3 * i + 1] < 14 && Math.abs(rest[3 * i + 2]) < 3) low.push(i);
    assert.ok(low.length > 100, `${type} ${kind}: ${low.length} back points`);
    let far = 0; for (let t = 0.25; t < 12; t += 0.25) { pose(inst, t); for (const i of low) far = Math.max(far, Math.hypot(P.getX(i) - rest[3 * i], P.getY(i) - rest[3 * i + 1], P.getZ(i) - rest[3 * i + 2])); }
    assert.ok(far < 0.3, `${type} ${kind}: the back slides ${far}`);
  }
});

test('penguin: swimming, the two feet never touch each other', () => {
  const v = new THREE.Vector3();
  for (const kind of penguin.meta.params.kind.values) {
    const inst = build('penguin', kind, 'swimming'), feet = meshes(inst, 'foot');
    for (let t = 0; t < 12; t += 1 / 8) {
      pose(inst, t); const z = feet.map(o => { let lo = 1e9, hi = -1e9; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const q = v.fromBufferAttribute(a, i).applyMatrix4(o.parent.matrix).z; lo = Math.min(lo, q); hi = Math.max(hi, q); } return [lo, hi]; });
      assert.ok(z[0][0] > z[1][1] || z[1][0] > z[0][1], `${kind} at ${t}: the feet cross`);
    }
  }
});

// In the swimmer's own axes up in the water is -x and forward is +y.
test('penguin: swimming, a falling flipper has its front edge down and a rising one up, on both sides', () => {
  for (const kind of penguin.meta.params.kind.values) {
    const inst = build('penguin', kind, 'swimming'), g = meshes(inst, 'skin')[0].geometry, P = g.attributes.position, S = g.attributes.aS, up = l => -l.reduce((s, i) => s + P.getX(i), 0) / l.length;
    for (const m of [1, -1]) {
      pose(inst, 0); const band = []; for (let i = 0; i < P.count; i++) if (S.getY(i) > 0.99 && P.getZ(i) * m > 12 && P.getZ(i) * m < 15) band.push(i);
      const ys = band.map(i => P.getY(i)), hi = Math.max(...ys), lo = Math.min(...ys), front = band.filter((_, k) => ys[k] > hi - 1), rear = band.filter((_, k) => ys[k] < lo + 1); assert.ok(front.length > 5 && rear.length > 5, `${kind}: ${front.length} and ${rear.length} edge points`);
      for (const [t, way] of [[0, 1], [0.75, -1], [1.5, 1], [2.25, -1]]) { pose(inst, t); const tilt = up(front) - up(rear); assert.ok(tilt * way > 0.4, `${kind} side ${m} at ${t}: front edge ${tilt} above the back edge, flipper ${way > 0 ? 'rising' : 'falling'}`); }
    }
  }
});

test('penguin: swimming, the end of each foot where the ankle is sits inside the leg', () => {
  const v = new THREE.Vector3();
  for (const kind of penguin.meta.params.kind.values) {
    const inst = build('penguin', kind, 'swimming'), A = penguin.shape(penguin.KINDS[kind], true, 1.32);
    for (let t = 0; t < 12; t += 1 / 8) {
      pose(inst, t); for (const o of meshes(inst, 'foot')) {
        // The toes trail, so the ankle is the foremost part: no part of the foot ahead of the end of the leg may show outside the bird.
        const a = o.geometry.attributes.position; let n = 0, top = -1e9, far = -1e9;
        for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.parent.matrix); top = Math.max(top, v.y); if (v.y > 0.6) { n++; far = Math.max(far, A.torso(v.x, v.y, v.z)); } }
        assert.ok(n > 20 && top > 1, `${kind} at ${t}: the foot does not reach into the leg (${n} points, up to ${top})`); assert.ok(far < 0.1, `${kind} at ${t}: the ankle sticks ${far} out of the leg`);
      }
    }
  }
});

test('owl: 10 primaries, 14 secondaries and 12 tail feathers; a beating wing only sinks into the body at its root; the folded wing lies outside the body; the eyes turn with the head', () => {
  const v = new THREE.Vector3(), M = new THREE.Matrix4(), COUNT = 24;                                     // points of one feather
  for (const kind of Object.keys(owl.KINDS)) {
    const inst = build('owl', kind, 'flying'), wing = meshes(inst, 'wing')[0], skin = meshes(inst, 'skin')[0], P = wing.geometry.attributes.position, S = wing.geometry.attributes.aS, A = owl.shape(owl.KINDS[kind], 1.3, -1.5, true), one = P.count / 2;
    let big = 0; for (let i = 0; i < one; i += COUNT) if (S.getY(i) === 10) big++; assert.equal(big, 24); assert.equal(meshes(inst, 'tail')[0].geometry.attributes.position.count, 12 * COUNT);
    for (let t = 0; t < 2; t += 1 / 24) {
      pose(inst, t); M.copy(skin.matrixWorld).invert().multiply(wing.matrixWorld);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); const d = Math.min(A.trunk(v.x, v.y, v.z), A.head(v.x, v.y, v.z)), n = Math.floor(i % one / COUNT); if (d < (n > 0 && n < 24 ? 0 : -1.2)) assert.fail(`${kind} at ${t}: feather ${n} is ${d} inside the body`); }
    }
    // Folded, the long feathers lie over the base of the tail without cutting through it, and stay off the body, on the ground too.
    for (const p of ['perched', 'standing']) {
      const inst2 = build('owl', kind, p), K = owl.KINDS[kind], C = owl.shape(K, 0, -K.leg - (p === 'perched' ? 0 : 1.9), false), ray = new THREE.Ray(), hit = new THREE.Vector3(); let low = 9;
      const tris = o => { const a = o.geometry.attributes, ix = o.geometry.index.array, out = []; for (let i = 0; i < ix.length; i += 3) if (a.aS.getY(ix[i]) !== 11) out.push([0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(a.position, ix[i + k]))); return out; };
      const cuts = (a, b) => [0, 1, 2].some(k => { const to = a[(k + 1) % 3]; ray.origin.copy(a[k]); ray.direction.subVectors(to, a[k]).normalize(); return ray.intersectTriangle(...b, false, hit) && hit.distanceTo(a[k]) < to.distanceTo(a[k]); });
      const w = tris(meshes(inst2, 'wing')[0]), l = tris(meshes(inst2, 'tail')[0]); assert.ok(!w.some(a => l.some(b => cuts(a, b) || cuts(b, a))), `${kind} ${p}: the wing cuts the tail`);
      const a = meshes(inst2, 'wing')[0].geometry.attributes; for (let i = 0; i < a.position.count; i++) if (a.aC.getX(i) > 0.6 && a.aS.getY(i) === 10) low = Math.min(low, C.trunk(a.position.getX(i), a.position.getY(i), a.position.getZ(i))); assert.ok(low > 0, `${kind} ${p}: folded flight feathers ${low} in the body`);
    }
    const still = build('owl', kind, 'perched'), W = meshes(still, 'wing')[0].geometry.attributes, B = owl.shape(owl.KINDS[kind], 0, -owl.KINDS[kind].leg, false); let min = 9;
    for (let i = 0; i < W.position.count; i++) if (W.aC.getX(i) > 0.6 && W.aS.getY(i) === 10) min = Math.min(min, B.trunk(W.position.getX(i), W.position.getY(i), W.position.getZ(i))); assert.ok(min > 0, `${kind}: folded flight feathers ${min} in the body`);
    const eye = meshes(still, 'eye')[0], head = eye.parent, rest = eye.matrix.clone(); for (const t of [1, 9, 3]) { pose(still, t); assert.deepEqual(eye.matrix.elements, rest.elements); } assert.ok(head.matrix.elements[0] < 0.6);
  }
});

test('penguin, owl: colour reaches only the plumage, the glow is gentle and leaves eyes, beak and feet alone, dispose frees everything', () => {
  for (const [type, kind, p] of VARIANTS) {
    const inst = build(type, kind, p), tag = `${type} ${kind} ${p}`, list = meshes(inst), skin = meshes(inst, 'skin')[0].material, parts = new Set(list.flatMap(o => [o.geometry, o.material])), mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex());
    assert.equal(skin.color.getHex(), new THREE.Color(catalog.props[type].meta.ownColor({ kind })).getHex(), tag);
    inst.setColor(0x123456); assert.deepEqual(mats.filter((m, i) => m.color.getHex() !== was[i]), [skin], tag);
    for (const o of list) assert.equal(o.material === skin, ['skin', 'tail', 'crest', 'wing', 'tuft'].includes(o.name), `${tag}: ${o.name}`);
    inst.setGlow(1); for (const m of mats) assert.ok(m === skin ? m.emissiveIntensity > 0.3 && m.emissiveIntensity <= 0.6 : m.emissive.getHex() === 0, `${tag}: glow ${m.emissiveIntensity}`);
    inst.setGlow(0); assert.equal(skin.emissiveIntensity, 0);
    const freed = new Set(); for (const x of parts) x.addEventListener('dispose', () => freed.add(x)); inst.dispose(); assert.equal(freed.size, parts.size, `${tag}: ${parts.size - freed.size} parts not freed`);
  }
});
