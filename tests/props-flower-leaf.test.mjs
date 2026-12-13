// The flower and the leaf: every variant builds well, blooms without petals cutting each other, and shares shaders safely.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { buildProp, measure } from '../kit/engine/stage.js';
import { resolve, WORDS } from './helpers.mjs';

function built(type, extra) {
  const { show, errors } = resolve({ format: 1, title: 't', voice: { audio: 'voice.mp3', words: 'words.json' }, shots: [{ id: 'only', env: 'space', props: [{ id: 'it', type, ...extra }] }] }, WORDS.slice(0, 24)); assert.deepEqual(errors, []);
  return buildProp(show.shots[0].props[0], show.shots[0], catalog, '#ffe14d').inst;
}
const VARIANTS = [['flower', { kind: 'rose' }], ['flower', { kind: 'sunflower' }], ['flower', { kind: 'tulip' }], ['flower', { cut: true }], ['leaf', { view: 'section' }],
  ...['maple', 'oak', 'beech'].flatMap(kind => ['green', 'autumn'].map(season => ['leaf', { kind, season }]))];
const pose = (inst, t, dial) => { inst.update(t, { params: { bloom: dial, stomata: dial } }); inst.object.updateMatrixWorld(true); };
const meshesOf = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const DIAL = [0, 0.05, 0.33, 0.61, 0.85, 1];

test('flower, leaf: finite, under 15000 triangles, inside a close box at every time and bloom, the same after a jump in time; colour, glow and dispose', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = built(type, extra), tag = `${type} ${JSON.stringify(extra)}`, box = measure(inst).clone(), all = new THREE.Box3(), meshes = meshesOf(inst), parts = new Set(meshes.flatMap(o => [o.geometry, o.material])), freed = new Set(), v = new THREE.Vector3(), size = box.getSize(new THREE.Vector3());
    assert.ok(meshes.reduce((n, o) => n + o.geometry.index.count / 3, 0) < 15000, `${tag}: triangles`);
    for (let k = 0; k < 24; k++) {
      pose(inst, 0.07 + k * 0.53, DIAL[(k * 5) % 6]); let low = 1e9;
      for (const o of meshes) { const P = o.geometry.attributes.position, N = o.geometry.attributes.normal; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z + N.getX(i) + N.getY(i) + N.getZ(i)), tag); low = Math.min(low, v.y); all.expandByPoint(v); } }
      if (type === 'flower' && !extra.cut) assert.ok(Math.abs(low - box.min.y) < 0.01 * size.y, `${tag}: lowest point ${low - box.min.y} from the floor`);
    }
    assert.ok(box.clone().expandByScalar(2e-3 * Math.max(...size.toArray())).containsBox(all), `${tag}: ${JSON.stringify(all)} leaves ${JSON.stringify(box)}`);
    const used = all.getSize(new THREE.Vector3()); for (const k of 'xyz') assert.ok(used[k] > 0.9 * size[k], `${tag}: box too big along ${k}: ${used[k]} of ${size[k]}`);
    const snap = (t, d) => { pose(inst, t, d); return meshes.flatMap(o => [...o.matrixWorld.elements, ...o.geometry.attributes.position.array.slice(0, 600)]); }, there = snap(7.3, 0.4); snap(2.1, 0.9); assert.ok(snap(7.3, 0.4).every((x, i) => x === there[i]), `${tag}: not the same after a jump`);

    const mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()); inst.setColor(0x123456); const changed = new Set(mats.filter((m, i) => m.color.getHex() !== was[i]));
    for (const o of meshes) assert.equal(changed.has(o.material), /^(petals|blade|cells|guard cells)$/.test(o.name), `${tag}: ${o.name}`);
    inst.setGlow(1); for (const m of mats) assert.ok(m.emissiveIntensity > 0.3 && m.emissiveIntensity < 0.6, `${tag}: glow ${m.emissiveIntensity}`);
    inst.setGlow(0); for (const m of mats) assert.equal(m.emissiveIntensity, 0);
    for (const m of mats) { const s = shader(m); for (const u of Object.values(s.uniforms)) if (u.value?.isTexture) parts.add(u.value); }
    for (const x of parts) x.addEventListener('dispose', () => freed.add(x)); inst.dispose(); assert.equal(freed.size, parts.size, `${tag}: parts not freed`);
  }
});

function shader(m) { const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s); return s; }
test('flower, leaf: materials with the same cache key have the same shader text, which keeps the pattern under a glow', () => {
  const text = new Map();
  for (const [type, extra] of VARIANTS) { const inst = built(type, extra); for (const { material: m } of meshesOf(inst)) { const s = shader(m), id = m.customProgramCacheKey(), t = s.vertexShader + s.fragmentShader; assert.match(t, /totalEmissiveRadiance = diffuseColor\.rgb/); if (!text.has(id)) text.set(id, t); assert.ok(text.get(id) === t, `${type} ${JSON.stringify(extra)}: "${id}" stands for two shaders`); } inst.dispose(); }
  assert.ok(text.size > 18, `${text.size} shaders`);
});

// Splits a mesh into its separate sheets and returns how often a side of one sheet passes through a triangle of another, and the deepest place.
export function crossings(geometries) {
  const tris = [], edges = []; let sheet = 0;
  for (const g of geometries) {
    const I = g.index.array, P = g.attributes.position.array, up = Array.from({ length: P.length / 3 }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let i = 0; i < I.length; i += 3) { up[root(I[i + 1])] = root(I[i]); up[root(I[i + 2])] = root(I[i]); }
    const at = i => [P[3 * i], P[3 * i + 1], P[3 * i + 2]], seen = new Set();
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], id = sheet + root(a); tris.push({ id, p: [at(a), at(b), at(c)] }); for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = x < y ? x * 1e6 + y : y * 1e6 + x; if (!seen.has(k)) { seen.add(k); edges.push({ id, p: [at(x), at(y)] }); } } }
    sheet += 1e6;
  }
  const S = 0.4, cells = new Map(), span = (p, k) => [Math.floor(Math.min(...p.map(q => q[k])) / S), Math.floor(Math.max(...p.map(q => q[k])) / S)];
  const each = (p, fn) => { const [a, b, c] = [0, 1, 2].map(k => span(p, k)); for (let x = a[0]; x <= a[1]; x++) for (let y = b[0]; y <= b[1]; y++) for (let z = c[0]; z <= c[1]; z++) fn(`${x},${y},${z}`); };
  tris.forEach(t => each(t.p, k => { if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let count = 0, spot = null;
  for (const e of edges) {
    const near = new Set(); each(e.p, k => { for (const t of cells.get(k) || []) if (t.id !== e.id) near.add(t); }); const d = sub(e.p[1], e.p[0]);
    for (const t of near) { const u = sub(t.p[1], t.p[0]), v = sub(t.p[2], t.p[0]), h = cross(d, v), q = dot(u, h); if (Math.abs(q) < 1e-12) continue; const s = sub(e.p[0], t.p[0]), a = dot(s, h) / q; if (a < 1e-4 || a > 0.9999) continue; const r = cross(s, u), b = dot(d, r) / q, w = dot(v, r) / q; if (b > 1e-4 && a + b < 0.9999 && w > 1e-4 && w < 0.9999) { count++; spot = [t.p[0], e.p[0]]; } }
  }
  return { count, spot };
}
test('flower: petals, sepals and bracts never cut through each other, from bud to full flower', () => {
  for (const extra of [{ kind: 'rose' }, { kind: 'sunflower' }, { kind: 'tulip' }]) {
    const inst = built('flower', extra), sheets = meshesOf(inst).filter(o => /^(petals|sepals)$/.test(o.name)).map(o => o.geometry);
    for (const b of [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1]) { pose(inst, 1, b); const { count, spot } = crossings(sheets); assert.equal(count, 0, `${extra.kind} at bloom ${b}: ${count} places, such as ${JSON.stringify(spot)}`); }
    inst.dispose();
  }
});

// What a straight line hits first among the named meshes, in their own frame: the name, or null.
const firstHit = (inst, names, from, way, far) => {
  const ray = new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...way), 0, far), hits = meshesOf(inst).filter(o => names.includes(o.name)).flatMap(o => { const m = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); return ray.intersectObject(m).map(h => [h.distance, o.name]); });
  return hits.sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
};
test('leaf section: the guard cells stay joined to the cells beside them; only the pore opens, and shut means shut', () => {
  const inst = built('leaf', { view: 'section' });
  for (const open of [0, 0.3, 0.6, 1]) {
    pose(inst, 0, open); const holes = [];
    for (const [cx, zs] of [[-2, [-0.05, -0.2, -0.4]], [2, [-2, -2.4, -2.8]]]) for (const z of zs) for (let d = -0.8; d < 0.801; d += 0.02) if (!firstHit(inst, ['guard cells', 'epidermis'], [cx + d, -1, z], [0, 1, 0], 1.8)) holes.push(Math.abs(d));
    if (!open) assert.equal(holes.length, 0, `shut, but open at ${holes.map(d => d.toFixed(2))} from the middle`);
    else assert.ok(holes.length && Math.max(...holes) < 0.18 * open + 0.01, `stomata ${open}: open as far as ${Math.max(...holes).toFixed(2)} from the middle`);
  }
  inst.dispose();
});
test('flower: a closed tulip or sunflower bud shows nothing but its petals or its green bracts from above', () => {
  for (const [kind, skin, from, wide] of [['tulip', 'petals', 0.05, 1.4], ['sunflower', 'sepals', 0.35, 2.6]]) {                  // from = the dimple where the tips meet
    const inst = built('flower', { kind }); pose(inst, 0, 0); let bad = 0, n = 0;
    for (let r = from; r < wide; r += 0.1) for (let k = 0; k < 24; k++) { const a = k * 0.2618 + r; n++; if (firstHit(inst, ['petals', 'sepals', 'disc', 'pistil and stamens'], [r * Math.cos(a), 12, r * Math.sin(a)], [0, -1, 0], 20) !== skin) bad++; }
    assert.ok(bad <= 0.01 * n, `${kind}: ${bad} of ${n} lines look into the bud`); inst.dispose();
  }
});
