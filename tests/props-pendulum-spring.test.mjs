// pendulum and spring: physics (period, energy, forces, wire length, proportion), size, time jumps, colour, glow and shader checks in Node (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { G, period, motion } from '../kit/props/pendulum.js';
import { STEP, bounce, wave } from '../kit/props/spring.js';

const VARIANTS = [{ kind: 'simple', trail: true, arrows: true }, { kind: 'simple', angle: 90, length: 0.4, damping: 0.1 }, { kind: 'cradle' }, { kind: 'cradle', balls: 3, angle: 90, length: 0.4 }, { kind: 'double', trail: true, arrows: true }, { kind: 'double', angle: 60, damping: 0.1 }, { kind: 'clock' }].map(e => ['pendulum', e])
  .concat(['compression', 'extension', 'ruler', 'slinky'].map(kind => ['spring', { kind }]), [1, 4].map(weights => ['spring', { kind: 'hanging', weights }]));
const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default ?? null])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, load = 0.5) => { inst.update(t, { params: { load } }); inst.object.updateMatrixWorld(true); };
const named = (inst, name) => meshes(inst).filter(o => o.name === name);
const centre = o => { o.geometry.computeBoundingSphere(); return o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld); };
function corners(inst) { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; }
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} should be ${b} (within ${tol})`);
const rad = d => d * Math.PI / 180, bobs = kind => ({ kind, angle: null, length: 1, damping: 0 });

test('every variant: finite, at most 15000 triangles, inside a tight box at every time and load, the same after a jump', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, box = measure(inst).clone().expandByScalar(1e-4), got = new THREE.Box3(), v = new THREE.Vector3();
    const tris = meshes(inst).reduce((n, o) => n + o.geometry.index.count / 3, 0); assert.ok(tris <= 15000, `${tag}: ${tris} triangles`);
    for (let k = 0; k <= 70; k++) {
      pose(inst, k * 0.831, k % 3 ? (k % 13) / 12 : 1); const p = corners(inst); assert.ok(p.every(Number.isFinite), `${tag}: not a number`);
      for (let i = 0; i < p.length; i += 3) got.expandByPoint(v.set(p[i], p[i + 1], p[i + 2]));
      assert.ok(box.containsBox(got), `${tag}: leaves its box at ${k}: ${JSON.stringify(got)} ${JSON.stringify(box)}`);
    }
    const a = box.getSize(new THREE.Vector3()), b = got.getSize(new THREE.Vector3()); for (const q of 'xyz') assert.ok(a[q] - b[q] < (extra.kind === 'double' ? 0.45 : 0.16), `${tag}: the box is ${a[q] - b[q]} too big along ${q}`);
    if (extra.kind !== 'extension') near(box.min.y, 0, 0.01, tag + ' stands on the floor');
    pose(inst, 3.3, 0.62); const there = corners(inst); pose(inst, 59.1, 0.2); pose(inst, 3.3, 0.62); assert.deepEqual(corners(inst), there, `${tag}: not the same after a jump`);
    inst.update(1); inst.dispose();
  }
});

test('faces point outwards: the shading of every face agrees with the side it is seen from', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra); pose(inst, 1.1, 0.4); const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    for (const o of meshes(inst)) {
      const p = o.geometry.attributes.position, N = o.geometry.attributes.normal, ix = o.geometry.index.array; let bad = 0, all = 0;
      for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); b.cross(c); n.fromBufferAttribute(N, ix[i]).add(c.fromBufferAttribute(N, ix[i + 1])).add(c.fromBufferAttribute(N, ix[i + 2])); const s = b.length(); all += s; if (b.dot(n) < 0) bad += s; }
      assert.ok(bad <= 0.01 * all, `${type} ${JSON.stringify(extra)} ${o.name}: ${(bad / all).toFixed(3)} of the surface faces inwards`);
    }
    inst.dispose();
  }
});

test('simple pendulum: the drawn ball keeps the exact period at 5, 40, 60 and 90 degrees, on its thread, with constant energy', () => {
  near(period(1, rad(60)) / (2 * Math.PI * Math.sqrt(1 / G)), 1.07318, 1e-5, 'published ratio at 60 degrees (J. Denker, av8n.com)');
  for (const [angle, length] of [[5, 1], [40, 0.5], [60, 1], [90, 1]]) {
    const inst = build('pendulum', { angle, length }), ball = named(inst, 'ball')[0], x = t => { pose(inst, t); return ball.getWorldPosition(new THREE.Vector3()).x; }, cross = [];
    for (let t = 0, was = x(0); cross.length < 3; t += 0.01) { const now = x(t + 0.01); if (was * now < 0 || now === 0) { let a = t, b = t + 0.01; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (x(m) * was > 0) a = m; else b = m; } cross.push(a); } was = now; }
    near(cross[2] - cross[0], period(length, rad(angle)), 2e-4, `period at ${angle} degrees`); inst.dispose();
    const M = motion({ ...bobs('simple'), angle, length }), E = t => { const [q, w] = M.at(t); return length * length * w * w / 2 + G * length * (1 - Math.cos(q)); };
    for (let t = 0; t < 70; t += 0.37) near(E(t) / E(0), 1, 1e-6, `energy at ${angle} degrees, ${t} s`);
  }
  // Drag: small swings shrink as e^(-damping t), and energy never grows; no jump where the table ends.
  const M = motion({ ...bobs('simple'), angle: 4, damping: 0.05 }), E = t => { const [q, w] = M.at(t); return w * w / 2 + G * (1 - Math.cos(q)); }; let last = E(0);
  for (let t = 0.1; t < 60; t += 0.1) { assert.ok(E(t) <= last + 1e-12); last = E(t); } near(Math.sqrt(E(40) / E(0)), Math.exp(-0.05 * 40), 0.003, 'size after 40 s');
  for (const c of [0.005, 0.05]) { const D = motion({ ...bobs('simple'), damping: c }); near(D.at(180 - 1e-6)[0], D.at(180 + 1e-6)[0], 0.02, 'end of the table'); }
});

test('simple pendulum: at its lowest point the ball, and the gravity arrow, end well above base and clamp foot at every length', () => {
  for (const length of [0.4, 0.7, 1]) for (const arrows of [false, true]) {
    const inst = build('pendulum', { length, arrows }); pose(inst, period(length, rad(40)) / 4);
    const low = name => { const b = new THREE.Box3(); for (const o of named(inst, name)) b.expandByObject(o, true); return b; }, p = named(inst, 'stand')[0].geometry.attributes.position; let foot = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.2) foot = Math.max(foot, p.getY(i));
    near(foot, 0.054, 0.001, 'top of the clamp foot'); near(low('ball').getCenter(new THREE.Vector3()).x, 0, 1e-3, 'lowest point');
    assert.ok(low('ball').min.y > foot + 0.15, `${length}: ball at ${low('ball').min.y}`); if (arrows) assert.ok(low('gravity').min.y > foot + 0.1, `${length}: arrow ends at ${low('gravity').min.y}`);
    inst.dispose();
  }
});

test('arrows never reach the base (its top is at 0.036) and never leave the size box, also after 3 minutes when the motion runs backwards', () => {
  const cases = [...[60, 120, 180].flatMap(angle => [0.4, 1].map(length => ({ kind: 'double', angle, length }))), { kind: 'double', angle: 180, damping: 0.01 }, { kind: 'double', angle: 180, damping: 0.1 }, { kind: 'simple', angle: 90, length: 0.4 }, { kind: 'simple', angle: 90, damping: 0.1 }];
  for (const extra of cases) {
    const inst = build('pendulum', { ...extra, arrows: true }), tag = JSON.stringify(extra), box = inst.bounds.clone().expandByScalar(1e-6), parts = meshes(inst).filter(o => /^(velocity|gravity|tension)/.test(o.name)), v = new THREE.Vector3();
    assert.ok(parts.length >= 2);
    // The named times are the deepest dips of the stand that was too low.
    for (const t of [1.28, 11.63, 24.81, 81.42, 139.94, 249.04, 321.54, 344.62, ...Array.from({ length: 1200 }, (_, i) => i * 0.3)]) {
      pose(inst, t); for (const o of parts) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(v.y > 0.036 && box.containsPoint(v), `${tag}: ${o.name} at ${v.toArray()} at ${t} s`); }
    }
    inst.dispose();
  }
});

test('simple pendulum: the trail is as wide as the swing at that moment and shrinks without a jump', () => {
  for (const damping of [0, 0.1, 0.5]) {
    const inst = build('pendulum', { trail: true, damping, angle: 80 }), M = motion({ ...bobs('simple'), angle: 80, damping }), wide = t => { pose(inst, t); const g = named(inst, 'trail')[0].geometry; g.computeBoundingBox(); return g.boundingBox.max.x; };
    let last = wide(0), turns = 0; near(last, Math.sin(rad(80)), 0.008, 'trail at the start');
    for (let t = 0.01; t < 20; t += 0.01) {
      const x = wide(t), [q, w] = M.at(t); assert.ok(x < last + 1e-5 && last - x < 0.02, `${damping}: trail from ${last} to ${x} at ${t} s`); last = x;
      assert.ok(x > Math.abs(Math.sin(q)) - 1e-5, `${damping}: the ball is beyond its trail at ${t} s`);
      if (Math.sign(w) !== Math.sign(M.at(t - 0.01)[1])) { turns++; near(x, Math.abs(Math.sin(q)), 0.008, `${damping}: trail at the turn at ${t} s`); }
    }
    assert.ok(turns > 10); inst.dispose();
  }
});

test('arrows: gravity down, tension along the thread with m (g cos a + v^2 / L), velocity along the path', () => {
  const inst = build('pendulum', { angle: 75, arrows: true }), M = motion({ ...bobs('simple'), angle: 75 }), tip = n => new THREE.Vector3(0, 0.08, 0).applyMatrix4(named(inst, n)[0].matrixWorld), g = 0.32 / G;
  for (const t of [0.1, 0.4, 0.63, 1.3, 2]) {
    pose(inst, t); const ball = named(inst, 'ball')[0].getWorldPosition(new THREE.Vector3()), [q, w] = M.at(t), d = tip('gravity').sub(ball); near(d.x, 0, 1e-6, 'gravity sideways'); near(d.y, -0.32, 1e-6, 'gravity');
    const T = tip('tension').sub(ball), size = (G * Math.cos(q) + w * w) * g; near(T.x, -Math.sin(q) * size, 1e-5, 'tension x'); near(T.y, Math.cos(q) * size, 1e-5, 'tension y');
    const V = tip('velocity').sub(ball), h = 1e-4; pose(inst, t + h); const later = named(inst, 'ball')[0].getWorldPosition(new THREE.Vector3()).sub(ball).divideScalar(h); near(V.x, later.x * 0.11, 2e-4, 'velocity x'); near(V.y, later.y * 0.11, 2e-4, 'velocity y');
  }
  inst.dispose();
});

test('cradle: as many balls swing out as came in, they never overlap and keep clear of frame and threads', () => {
  for (const balls of [1, 2, 3, 4]) {
    const inst = build('pendulum', { kind: 'cradle', balls }), T = period(1, rad(40)), at = t => { pose(inst, t); return named(inst, 'ball').map(o => o.getWorldPosition(new THREE.Vector3())); }, rest = [-2, -1, 0, 1, 2].map(i => i * 0.2);
    const out = p => p.map((v, i) => Math.sign(Math.abs(v.x - rest[i]) < 1e-6 ? 0 : v.x - rest[i]));
    assert.deepEqual(out(at(0)), rest.map((_, i) => (i < balls ? -1 : 0))); assert.deepEqual(out(at(T / 2)), rest.map((_, i) => (i >= 5 - balls ? 1 : 0))); near(at(T / 2)[4].x - 0.4, Math.sin(rad(40)), 1e-5, 'goes as far as it came');
    for (let t = 0; t < T; t += 0.01) { const p = at(t); for (let i = 1; i < 5; i++) assert.ok(p[i].distanceTo(p[i - 1]) >= 0.2 - 1e-9, `${balls} balls overlap at ${t}`); }
    inst.dispose();
  }
  // The outermost thread swings past the front post (radius 0.011 at x 0.63, z 0.2); the thread goes from the rail to the ball.
  for (const L of [0.4, 1]) for (let a = 5; a <= 90; a += 1) { const s = Math.sin(rad(a)), u = 0.23 / ((L - 0.092) * s); if (u < 1) assert.ok(0.2 * u > 0.0135, `thread meets the post at ${a} degrees`); }
});

test('double pendulum: energy holds for three minutes, the equations fit the motion, close starts drift apart', () => {
  const M = motion(bobs('double')), l = 0.5, E = ([p, q, v, w]) => l * l * (v * v + w * w / 2 + v * w * Math.cos(p - q)) - G * l * (2 * Math.cos(p) + Math.cos(q)), e0 = E(M.at(0));
  for (let t = 0; t < 180; t += 0.1237) near(E(M.at(t)), e0, 2e-3, `energy at ${t}`);
  // Newton for the outer weight: what is left after gravity must point along its rod.
  for (const t of [0.5, 2.2, 7.7, 31]) { const s = M.at(t), [, , a, b] = M.rate(s), [p, q, v, w] = s, ax = l * (a * Math.cos(p) - v * v * Math.sin(p) + b * Math.cos(q) - w * w * Math.sin(q)), ay = l * (a * Math.sin(p) + v * v * Math.cos(p) + b * Math.sin(q) + w * w * Math.cos(q)) + G; near(ax * Math.cos(q) + ay * Math.sin(q), 0, 1e-9, 'force across the rod'); }
  const near2 = motion({ ...bobs('double'), angle: 120.01 }); let far = 0; for (let t = 0; t < 30; t += 0.1) far = Math.max(far, Math.abs(Math.sin(M.at(t)[1]) - Math.sin(near2.at(t)[1]))); near(Math.sin(M.at(0.5)[1]), Math.sin(near2.at(0.5)[1]), 0.002, 'same at first'); assert.ok(far > 1, 'chaos');
  const a = M.at(179.999), b = M.at(180.001); near(a[0], b[0], 0.05, 'turn round at 3 minutes');
});

// Length of the wire, and the smallest distance between two pieces of it at least half a turn apart.
function wire(inst, per) {
  const p = inst.object.userData.path, n = p.length / 3, d = (i, j) => Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]); let long = 0, gap = 1e9;
  for (let i = 1; i < n; i++) long += d(i, i - 1); for (let i = 0; i < n; i++) for (let j = i + Math.round(per / 2); j < Math.min(n, i + 2.6 * per); j++) gap = Math.min(gap, d(i, j)); return { long, gap };
}

test('spring: the wire keeps its length, the coils never meet and get slimmer when pulled; ends are flat', () => {
  for (const [kind, per, thick, tol] of [['compression', 384 / 8.5, 0.044, 2e-4], ['extension', 36, 0.041, 1e-3], ['ruler', 24, 0.015, 1e-3], ['slinky', 25, 0.011, 1e-3]]) {
    const inst = build('spring', { kind }); let first = 0;
    for (let k = 0; k <= 16; k++) { pose(inst, kind === 'slinky' ? 3.6 + k * 0.19 : 0, kind === 'slinky' ? 1 : k / 16); const { long, gap } = wire(inst, per); first ||= long; near(long / first, 1, tol, `${kind}: wire length at step ${k}`); assert.ok(gap >= thick * 0.999, `${kind}: coils ${gap} apart, wire ${thick} thick, step ${k}`); }
    inst.dispose();
  }
  const inst = build('spring', {}), w = load => { pose(inst, 0, load); const g = named(inst, 'spring')[0].geometry; g.computeBoundingBox(); return g.boundingBox; }, middle = () => { const p = inst.object.userData.path, i = 3 * 192; return Math.hypot(p[i], p[i + 2]); }, a = w(0).clone(), slim = middle(), b = w(1).clone(), wide = middle(), m = w(0.5).clone();
  near(wide, Math.sqrt(slim ** 2 + (0.118 ** 2 - 0.0515 ** 2) / 4 / Math.PI ** 2), 1e-9, 'wider when squeezed'); near(a.max.y - m.max.y, m.max.y - b.max.y, 1e-6, 'squeezed in proportion'); near(a.min.y, 0, 1e-6, 'foot');
  const g = named(inst, 'spring')[0].geometry, n = g.attributes.normal, p = g.attributes.position, top = g.boundingBox.max.y; let flat = [0, 0]; for (let i = 0; i < n.count; i++) { if (n.getY(i) < -0.9999 && Math.abs(p.getY(i)) < 1e-6) flat[0]++; if (n.getY(i) > 0.9999 && Math.abs(p.getY(i) - top) < 1e-6) flat[1]++; }
  assert.ok(flat[0] > 60 && flat[1] > 60, `flat ends ${flat}`); inst.dispose();
});

test('hanging weight: the drawn weight bounces with 2 pi sqrt(m / k), twice the mass takes 1.41 times as long, load changes only the size', () => {
  near(bounce(3).period / (2 * Math.PI * Math.sqrt(4 * STEP / G)), 1, 1e-12, 'period'); near(bounce(3).period / bounce(1).period, Math.SQRT2, 1e-12, 'twice the mass');
  for (const weights of [1, 2, 4]) {
    const inst = build('spring', { kind: 'hanging', weights }), T = bounce(weights).period, y = (t, load = 1) => { pose(inst, t, load); return named(inst, 'hanger')[0].getWorldPosition(new THREE.Vector3()).y; }, mid = y(0, 0);
    assert.ok(y(0) < mid && y(T / 2) > mid); near(y(T / 4), mid, 1e-6, 'passes the middle'); near(y(T), y(0), 1e-6, 'comes back'); near(y(0.3, 0.5) - mid, (y(0.3) - mid) / 2, 1e-6, 'load only scales it');
    const h = 0.002, a = (y(0.2 + h) + y(0.2 - h) - 2 * y(0.2)) / h / h; near(a / (y(0.2) - mid), -G / bounce(weights).stretch, 0.05, 'pull back in proportion to the distance'); inst.dispose();
  }
});

test('ruler: every weight stretches the spring 10 cm more, and the pointer is at the drawn mark; the hook rests on the rod', () => {
  const inst = build('spring', { kind: 'ruler' }), marks = named(inst, 'marks')[0].geometry.attributes.position, lines = []; for (let i = 0; i < marks.count; i += 4) { const x = [0, 1, 2, 3].map(k => marks.getX(i + k)), y = [0, 1, 2, 3].map(k => marks.getY(i + k)); lines.push([Math.max(...x) - Math.min(...x), (Math.max(...y) + Math.min(...y)) / 2, Math.max(...y) - Math.min(...y)]); }
  let was = 0, hook = null; for (let n = 0; n <= 4; n++) {
    pose(inst, 0, n / 4); const y = named(inst, 'pointer')[0].getWorldPosition(new THREE.Vector3()).y; if (n) near(was - y, STEP, 1e-6, `weight ${n}`); was = y; assert.equal(named(inst, 'weight').filter(o => o.visible && o.scale.x > 0.99).length, n);
    assert.ok(lines.some(([w, at, h]) => w > 0.01 && h < 0.004 && Math.abs(at - y) < 1e-6), `no mark at the pointer with ${n} weights`);
    const p = inst.object.userData.path; let up = -1; for (let i = 1; i < p.length; i += 3) up = Math.max(up, p[i]); hook ??= up; near(up, hook, 1e-9, 'the top hook stays on the rod');
  }
  let prev = null; for (let k = 0; k <= 2000; k++) { pose(inst, 0, k / 2000); const y = named(inst, 'pointer')[0].getWorldPosition(new THREE.Vector3()).y; if (prev !== null) assert.ok(prev - y > -1e-9 && prev - y < 0.004, `jump at ${k / 2000}`); prev = y; }
  inst.dispose();
});

test('slinky: the far end stands still, the squeeze runs to it in 1.2 s, no jump in time', () => {
  const thick = t => { let best = [0, 0]; for (let i = 0; i < 400; i++) { const s = (wave(i / 400, t, 1) - wave((i + 1) / 400, t, 1)) * 400; if (s > best[1]) best = [i / 400, s]; } return best; };
  const a = thick(0.6), b = thick(1.0); near((b[0] - a[0]) / 0.4, 1 / 1.2, 0.02, 'speed'); assert.ok(a[1] > 0.4 && a[1] < 0.75);
  for (let t = 0; t < 8; t += 0.004) { assert.equal(wave(1, t, 1), 0); for (const x of [0, 0.3, 0.8]) assert.ok(Math.abs(wave(x, t + 0.004, 1) - wave(x, t, 1)) < 0.003, `jump at ${t}`); }
});

test('colour reaches only ball or spring, in any order with glow; glow is gentle and goes back; dispose frees all', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), tag = `${type} ${JSON.stringify(extra)}`, list = meshes(inst), parts = new Set(list.flatMap(o => [o.geometry, o.material])), mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()), freed = new Set(), main = list.find(o => o.name === (type === 'spring' ? 'spring' : 'ball')).material;
    inst.setColor(0x123456); assert.deepEqual(mats.filter((m, i) => m.color.getHex() !== was[i]), [main], tag); inst.setGlow(1); assert.equal(main.emissive.getHex(), 0x123456); assert.ok(main.emissiveIntensity > 0.2 && main.emissiveIntensity <= 0.4);
    inst.setColor(0x654321); assert.equal(main.emissive.getHex(), 0x654321); inst.setGlow(0); assert.equal(main.emissiveIntensity, 0);
    for (const m of mats) if (m.envMap) parts.add(m.envMap); for (const x of parts) x.addEventListener('dispose', () => freed.add(x)); inst.dispose(); assert.equal(freed.size, parts.size, tag);
  }
});

test('materials with one compiled shader (same cache key) have the same shader text over all variants', () => {
  const text = new Map();
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra);
    for (const { material: m } of meshes(inst)) {
      const lib = THREE.ShaderLib[m.isMeshBasicMaterial ? 'basic' : 'standard'], s = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }, key = m.type + m.customProgramCacheKey(); m.onBeforeCompile(s);
      const all = s.vertexShader + s.fragmentShader; assert.equal(text.get(key) ?? all, all, `${type} ${JSON.stringify(extra)}: ${key}`); text.set(key, all);
    }
    inst.dispose();
  }
});
