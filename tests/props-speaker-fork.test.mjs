// Tests of the sound_wave_speaker and tuning_fork props: size, bounds, time jumps, smooth motion, the longitudinal wave (dots only move along x, spacing = wavelength, cone and wave agree), prongs in opposite directions, colour, glow, dispose, shader keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { WAVE, FIXED, amp, push, field } from '../kit/props/sound_wave_speaker.js';
import { SWING, shape, tipOffset } from '../kit/props/tuning_fork.js';

const VARIANTS = [['sound_wave_speaker', { kind: 'box' }], ['sound_wave_speaker', { kind: 'box', finish: 'black', pitch: 'high' }], ['sound_wave_speaker', { kind: 'driver', pitch: 'low' }], ['sound_wave_speaker', { kind: 'cutaway' }], ['sound_wave_speaker', { kind: 'cutaway', waves: false, tracers: false }],
  ['tuning_fork', {}], ['tuning_fork', { mount: 'box', waves: true }], ['tuning_fork', { waves: true, pitch: 'high' }]];
const build = (type, extra) => { const { meta, build } = catalog.props[type]; return build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() }); };
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const pose = (inst, t, params) => { inst.update(t, { params, opacity: 1 }); inst.object.updateMatrixWorld(true); };
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const picture = inst => { const out = []; inst.object.traverse(o => { out.push(+shown(o)); if (!shown(o)) return; out.push(...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()); const m = o.material; if (!m) return; if (m.color) out.push(m.opacity, ...m.color.toArray()); if (o.isInstancedMesh) out.push(...o.instanceMatrix.array, ...o.geometry.attributes.aInfo.array); else if (o.isMesh) out.push(...o.geometry.attributes.position.array.slice(0, 150)); }); return out; };
const dotsOf = inst => meshes(inst).find(o => o.isInstancedMesh);
const marked = o => { const M = o.instanceMatrix.array, I = o.geometry.attributes.aInfo.array, out = []; for (let i = 0; i < o.count; i++) if (I[2 * i + 1]) out.push([M[16 * i + 12], M[16 * i] / 2]); return out; };   // the red tracer dots: [x, radius]
const states = type => { const out = []; for (let i = 0; i <= 10; i++) for (const k of [0, 0.4, 1]) out.push([i * 0.137, type === 'tuning_fork' ? { ring: k } : { volume: k }]); return out; };

test('finite, at most 15000 triangles, on the floor, inside the bounds in every state, same picture after a time jump', () => {
  const v = new THREE.Vector3(), M = new THREE.Matrix4();
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = type + JSON.stringify(extra), box = measure(inst).expandByScalar(0.004); assert.ok(Math.abs(inst.bounds.min.y) < 1e-6, name);
    let low = 1;
    for (const [t, p] of states(type)) {
      pose(inst, t, p); assert.ok(countTriangles(inst.object) <= 15000, name + countTriangles(inst.object));
      for (const o of meshes(inst)) if (shown(o)) {
        if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); v.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} dot ${i} ${JSON.stringify(p)} ${v.toArray()}`); } continue; }
        const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 2) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} ${o.name} ${JSON.stringify(p)} ${v.toArray()}`); low = Math.min(low, v.y); }
      }
    }
    assert.ok(Math.abs(low) < 0.003, name + low);
    const [t, p] = states(type)[14], [t2, p2] = states(type)[29]; pose(inst, t, p); const was = picture(inst); pose(inst, t2 + 40, p2); pose(inst, t, p); assert.deepEqual(picture(inst), was, name);
  }
});

test('speaker wave: dots only move along x, never pass each other, spacing = wavelength, travels at wavelength x frequency, cone and wave leave together', () => {
  for (const pitch of ['low', 'mid', 'high']) {
    const lam = WAVE.lambda[pitch], k = 2 * Math.PI / lam, F = field(pitch);
    for (const t of [0, 0.13, 0.4]) {
      assert.ok(Math.abs(push(pitch, 1, t, 0.1 + lam) - push(pitch, 1, t, 0.1)) < 1e-12, 'one wavelength apart: same push');
      assert.ok(Math.abs(push(pitch, 1, t + 0.1, 0.1 + lam * WAVE.freq * 0.1) - push(pitch, 1, t, 0.1)) < 1e-12, 'travels at lambda x frequency');
    }
    assert.ok(amp(pitch) * k <= WAVE.kMax + 1e-12 && amp(pitch) <= WAVE.aMax + 1e-12);
    // Neighbours keep their order (x + push is strictly rising) and the crowded bands are several times as dense as the thin ones.
    let top = 0, low = 9; const dx = 0.0005;
    for (let i = 0; i < 40; i++) { const t = i * 0.0173; for (let x = WAVE.xs; x < WAVE.xs + WAVE.bands * lam; x += 0.001) { const slope = 1 + (push(pitch, 1, t, x + dx) - push(pitch, 1, t, x)) / dx; assert.ok(slope > 0.2, `${pitch} order ${slope}`); top = Math.max(top, 1 / slope); low = Math.min(low, 1 / slope); } }
    assert.ok(top > (pitch === 'low' ? 1.8 : 2.5) && low < 0.8, `${pitch}: densest ${top} thinnest ${low}`);
    const xs = F.map(f => f[0]), ys = F.map(f => f[1].toFixed(5));
    assert.ok(F.length > 1500 && F.every(f => Number.isFinite(f[0] + f[1] + f[2]) && f[4] >= 0 && f[4] <= 1) && Math.min(...xs) >= WAVE.xs - 1e-9 && Math.max(...xs) <= WAVE.xs + WAVE.bands * lam + 1e-9, 'field');
    assert.ok(new Set(ys).size > 0.9 * F.length && F.filter(f => f[3]).length === 5, 'scattered, not in rows');
  }
  // The built prop: the dots only change in x between frames, the cone moves exactly like the wave at the cone plane, volume 0 = still.
  for (const kind of ['box', 'driver', 'cutaway']) {
    const inst = build('sound_wave_speaker', { kind }), o = dotsOf(inst), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3();
    pose(inst, 0.2, { volume: 0.7 }); const was = Array.from({ length: o.count }, (_, i) => { o.getMatrixAt(i, M); return a.setFromMatrixPosition(M).toArray(); });
    pose(inst, 0.3, { volume: 0.7 }); let moved = 0;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); b.setFromMatrixPosition(M); assert.ok(Math.abs(b.y - was[i][1]) < 1e-9 && Math.abs(b.z - was[i][2]) < 1e-9, 'sideways'); moved = Math.max(moved, Math.abs(b.x - was[i][0])); }
    assert.ok(moved > 0.001, 'moves');
    const cone = inst.object.children[0].children[0]; pose(inst, 0.2, { volume: 0.7 }); assert.ok(Math.abs(cone.position.x - push('mid', 0.7, 0.2, WAVE.xr)) < 1e-12, 'cone = wave at the cone plane');
    pose(inst, 0.2, { volume: 0 }); assert.ok(Math.abs(cone.position.x) < 1e-12);
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); assert.ok(Math.abs(b.setFromMatrixPosition(M).x - field('mid')[i][0]) < 1e-6, 'rest places at volume 0'); }
  }
  // tracers: off means off from the first frame, before any update.
  for (const tracers of [true, false]) { const o = dotsOf(build('sound_wave_speaker', { tracers })), r = marked(o).map(m => m[1]); assert.equal(r.length, 5); assert.ok(r.every(v => (v > 0) === tracers), `tracers ${tracers}: ${r}`); }
});

test('cut-open driver: nothing that moves goes into a part that stays (magnet, plates, yoke, collar, flange, gasket) at any time or volume', () => {
  const inst = build('sound_wave_speaker', { kind: 'cutaway', waves: false }), rig = inst.object.children[0], v = new THREE.Vector3();
  const inside = (L, a, r) => { let c = false, d = 9; for (let i = 0; i < L.length; i++) { const [a0, r0] = L[i], [a1, r1] = L[(i + 1) % L.length]; if ((r0 > r) !== (r1 > r) && a < (a1 - a0) * (r - r0) / (r1 - r0) + a0) c = !c; const l2 = (a1 - a0) ** 2 + (r1 - r0) ** 2, u = l2 ? Math.max(0, Math.min(1, ((a - a0) * (a1 - a0) + (r - r0) * (r1 - r0)) / l2)) : 0; d = Math.min(d, Math.hypot(a - a0 - u * (a1 - a0), r - r0 - u * (r1 - r0))); } return c && d > 0.0003; };
  const [g0, g1] = [FIXED['top plate'][0][0], FIXED['top plate'][1][0]], pole = FIXED.yoke.filter(p => p[1] === 0).map(p => p[0]), coil = meshes(inst).find(o => o.name === 'coil'); coil.geometry.computeBoundingBox();
  assert.ok(Math.abs(Math.max(...pole) - g1) < 0.002, 'pole piece level with the top plate');
  for (const s of [-WAVE.aMax, 0, WAVE.aMax]) assert.ok(coil.geometry.boundingBox.min.x + s < g0 + 1e-6 && coil.geometry.boundingBox.max.x + s > g1 - 1e-6, `coil fills the gap at ${s}`);
  let checked = 0;
  for (const vol of [1, 0.5, 0.2]) for (let i = 0; i < 24; i++) {
    pose(inst, i / 24 / WAVE.freq, { volume: vol });
    for (const o of meshes(inst)) if (['cone', 'dust cap', 'former', 'coil', 'spider', 'surround'].includes(o.name)) {
      const p = o.geometry.attributes.position; for (let j = 0; j < p.count; j++) {
        v.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld); rig.worldToLocal(v); const r = Math.hypot(v.y, v.z);
        if ((o.name === 'surround' && r > 0.069) || (o.name === 'spider' && r > 0.0495)) continue;
        checked++; for (const [n, L] of Object.entries(FIXED)) assert.ok(!inside(L, v.x, r), `${o.name} inside ${n} at vol ${vol} step ${i}: a ${v.x} r ${r}`);
      }
    }
  }
  assert.ok(checked > 1000);
});

test('smooth: no jump between frames or volume steps', () => {
  const M = new THREE.Matrix4(), v = new THREE.Vector3();
  const grab = (inst, t, p) => { pose(inst, t, p); const out = []; for (const o of meshes(inst)) { if (o.isInstancedMesh) { for (let i = 0; i < o.count; i += 7) { o.getMatrixAt(i, M); out.push(...v.setFromMatrixPosition(M).toArray()); } } else if (o.name === 'surround' || o.name === 'spider' || o.name === 'prong' || o.name === 'stem') out.push(...Array.from(o.geometry.attributes.position.array.slice(0, 600))); } return out; };
  const worst = (a, b) => a.reduce((m, x, i) => Math.max(m, Math.abs(x - b[i])), 0);
  for (const [type, extra, key] of [['sound_wave_speaker', { kind: 'cutaway' }, 'volume'], ['sound_wave_speaker', { kind: 'box', pitch: 'high' }, 'volume'], ['tuning_fork', { waves: true }, 'ring']]) {
    const inst = build(type, extra); let was = grab(inst, 0, { [key]: 1 });
    for (let i = 1; i <= 90; i++) { const now = grab(inst, i / 60, { [key]: 1 }); assert.ok(worst(now, was) < 0.0045, type + ' frame ' + i + ' ' + worst(now, was)); was = now; }
    was = grab(inst, 0.37, { [key]: 0 });
    for (let i = 1; i <= 100; i++) { const now = grab(inst, 0.37, { [key]: i / 100 }); assert.ok(worst(now, was) < 0.0007, type + ' volume step ' + i + ' ' + worst(now, was)); was = now; }
  }
});

test('fork: prongs swing in opposite directions, tips most, root and stem nearly still, foot stays down; waves leave the prong sides outward', () => {
  for (let i = 1; i < 20; i++) assert.ok(shape(i / 20) > shape((i - 1) / 20) - 1e-9 && Math.abs(shape(1) - 1) < 1e-9 && Math.abs(shape(0)) < 1e-9);
  const inst = build('tuning_fork', {}), by = n => meshes(inst).find(o => o.name === n), prongs = meshes(inst).filter(o => o.name === 'prong'), stem = by('stem');
  assert.equal(prongs.length, 2);
  const xs = (o, t, ring) => { pose(inst, t, { ring }); const a = o.geometry.attributes.position; let lo = 9, hi = -9, top = -9, xt = 0; for (let i = 0; i < a.count; i++) { if (a.getY(i) > top) { top = a.getY(i); xt = a.getX(i); } lo = Math.min(lo, a.getY(i)); hi = Math.max(hi, a.getY(i)); } return { top, xt, lo }; };
  const q = 1 / 4 / SWING.freq, t1 = q;
  const rest = prongs.map(o => xs(o, 0, 1)), out = prongs.map(o => xs(o, t1, 1)), inn = prongs.map(o => xs(o, 3 * q, 1));
  const dl = out[0].xt - rest[0].xt, dr = out[1].xt - rest[1].xt;
  assert.ok(Math.sign(dl) !== Math.sign(dr) && Math.abs(Math.abs(dl) - Math.abs(dr)) < 1e-6 && Math.abs(Math.abs(dl) - tipOffset(1, t1)) < 0.0015, `tips ${dl} ${dr}`);
  assert.ok(Math.abs(inn[0].xt - rest[0].xt + dl) < 1e-6 && Math.abs(inn[1].xt - rest[1].xt + dr) < 1e-6, 'both inward after both outward');
  for (let i = 0; i < 48; i++) { pose(inst, i / 48 / SWING.freq, { ring: 1 }); const [l, r] = prongs.map(o => o.geometry.attributes.position); let lmax = -9, rmin = 9; for (let j = 0; j < l.count; j++) { if (l.getY(j) > 0.07) lmax = Math.max(lmax, l.getX(j)); if (r.getY(j) > 0.07) rmin = Math.min(rmin, r.getX(j)); } assert.ok(rmin - lmax > 0.0005, `prongs touch at step ${i}: gap ${rmin - lmax}`); }
  const a = prongs[0].geometry.attributes.position; pose(inst, t1, { ring: 1 });
  const x0 = Array.from({ length: a.count }, (_, i) => a.getX(i)); pose(inst, 0, { ring: 1 }); const dx = i => Math.abs(x0[i] - a.getX(i)); let root = 0, tip = 0;
  for (let i = 0; i < a.count; i++) { if (a.getY(i) < 0.06) root = Math.max(root, dx(i)); tip = Math.max(tip, dx(i)); }
  assert.ok(root < 0.12 * tip, `root ${root} tip ${tip}`);
  pose(inst, 0, { ring: 1 }); const s0 = Array.from(stem.geometry.attributes.position.array); pose(inst, t1, { ring: 1 }); const s1 = stem.geometry.attributes.position.array; let moveS = 0, foot = 0;
  for (let i = 0; i < s0.length; i++) moveS = Math.max(moveS, Math.abs(s0[i] - s1[i])); for (let i = 1; i < s0.length; i += 3) foot = Math.min(foot, 0, s1[i]);
  assert.ok(moveS < 0.001 && moveS > 0 && foot > -1e-9, `stem ${moveS}`);
  pose(inst, 0, { ring: 1 }); const at0 = Array.from(a.array); pose(inst, t1, { ring: 0 }); for (let i = 0; i < a.count; i++) assert.ok(Math.abs(a.getX(i) - at0[3 * i]) < 1e-9, 'silent fork does not move');
  const w = build('tuning_fork', { waves: true }), o = dotsOf(w), M = new THREE.Matrix4(), p = new THREE.Vector3();
  pose(w, t1, { ring: 1 }); let seen = 0; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); p.setFromMatrixPosition(M); if (Math.abs(p.x) < 0.04 + 0.012 && Math.abs(p.x) > 0.03) seen++; }
  assert.ok(seen > 0, 'dots near the prong side');
  // Two red tracers a side, every one big enough to see at every moment (a full-size one is at least 3 mm in radius).
  for (const pitch of ['low', 'mid', 'high']) { const f = build('tuning_fork', { waves: true, pitch }); for (let i = 0; i < 12; i++) { pose(f, i / 12 / SWING.freq, { ring: 1 }); const m = marked(dotsOf(f)); for (const s of [-1, 1]) assert.equal(m.filter(q => q[0] * s > 0).length, 2); assert.ok(m.every(q => q[1] > 0.003), `${pitch} tracer radii ${m.map(q => q[1])}`); } }
});

test('colour and glow reach only the main part; dispose frees all; ownColor is a colour', () => {
  const main = { box: /^cabinet/, driver: /^cone$/, cutaway: /^cone$/ };
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = type + JSON.stringify(extra); assert.match(catalog.props[type].meta.ownColor({ ...extra }), /^#[0-9a-f]{6}$/);
    const ok = type === 'tuning_fork' ? /^(prong|stem)$/ : main[extra.kind]; pose(inst, 1, {});
    const all = meshes(inst).filter(o => !o.isInstancedMesh), col = o => o.material.color.getHex(), was = all.map(col); inst.setColor(0x123456); inst.setGlow(0); pose(inst, 1, {});
    const changed = all.filter((o, i) => col(o) !== was[i]); assert.ok(changed.length && changed.every(o => ok.test(o.name)), name + changed.map(o => o.name));
    const calm = JSON.stringify(picture(inst)), light = () => all.map(o => [o.material.emissiveIntensity, o.material.emissive?.getHex()]); const dim = JSON.stringify(light());
    inst.setGlow(1); pose(inst, 1, {}); assert.notEqual(JSON.stringify(light()), dim, name); inst.setColor(0x123456); inst.setGlow(0); pose(inst, 1, {}); assert.equal(JSON.stringify(picture(inst)), calm, name);
    const things = new Set(); inst.object.traverse(o => { if (o.isMesh) things.add(o.geometry); if (o.material) things.add(o.material); }); let freed = 0; things.forEach(x => x.addEventListener('dispose', () => freed++)); inst.dispose(); assert.equal(freed, things.size, name);
  }
});

test('one shader text per cache key', () => {
  const seen = new Map();
  for (const [type, extra] of VARIANTS) for (const { material: m } of meshes(build(type, extra))) {
    if (m.isShaderMaterial || m.isMeshBasicMaterial) continue;
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s);
    const key = m.type + m.customProgramCacheKey(), text = s.vertexShader + s.fragmentShader; assert.equal(seen.get(key) ?? text, text, key); seen.set(key, text);
  }
});
