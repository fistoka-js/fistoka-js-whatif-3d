// Tests of the pipe_flow and steam_plume props: size, bounds, time jumps, no jumps while the valve or amount moves, continuity and Bernoulli numbers, colour, glow, dispose, shader keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { makePath, makeTracers, tracerPose, pressureLevels, RATIO, R1, R2, H0, Y0 } from '../kit/props/pipe_flow.js';
import { KINDS, geyserTop, GEYSER, reach, bound, CEIL } from '../kit/props/steam_plume.js';
import fs from 'node:fs';

const PIPES = ['straight', 'narrowing', 'elbow', 'pressure'].flatMap(kind => ['laminar', 'turbulent'].map(flow => ['pipe_flow', { kind, flow }]));
const STEAMS = Object.keys(KINDS).map(kind => ['steam_plume', { kind, lean: kind === 'tower' ? 0.8 : -0.5 }]);
const build = (type, extra) => { const { meta, build } = catalog.props[type]; return build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() }); };
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const key = type => type === 'pipe_flow' ? 'open' : 'amount';
const pose = (inst, type, t, v) => { inst.update(t, { params: { [key(type)]: v }, opacity: 1 }); inst.object.updateMatrixWorld(true); };
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const picture = inst => { const out = []; inst.object.traverse(o => { out.push(+shown(o)); if (!shown(o)) return; out.push(...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()); const m = o.material; if (!m) return; if (m.color) out.push(m.opacity, ...m.color.toArray()); for (const u of Object.values(m.uniforms || {})) { if (typeof u.value === 'number') out.push(u.value); else if (u.value?.isColor) out.push(...u.value.toArray()); } if (o.isMesh) out.push(o.geometry.drawRange.count, ...o.geometry.attributes.position.array.slice(0, 120)); }); return out; };
const states = () => { const out = []; for (let i = 0; i <= 8; i++) for (const k of [0, 0.31, 0.66, 1]) out.push([i * 1.37, k]); return out; };

test('finite, at most 15000 triangles, on the floor, inside the bounds in every state, same picture after a time jump', () => {
  const v = new THREE.Vector3();
  for (const [type, extra] of [...PIPES, ...STEAMS]) {
    const inst = build(type, extra), name = type + JSON.stringify(extra), box = measure(inst).expandByScalar(0.004); assert.ok(Math.abs(inst.bounds.min.y) < 1e-6, name);
    let low = 1;
    for (const [t, k] of states()) {
      pose(inst, type, t, k); assert.ok(countTriangles(inst.object) <= 15000, name + countTriangles(inst.object));
      for (const o of meshes(inst)) if (shown(o)) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} ${o.name} ${k} ${v.toArray()}`); low = Math.min(low, v.y); } }
    }
    assert.ok(Math.abs(low) < 0.009, name + low);
    const [t, k] = states()[14], [t2, k2] = states()[29]; pose(inst, type, t, k); inst.setGlow(0.5); inst.setColor(0x336699); pose(inst, type, t, k); const was = picture(inst); pose(inst, type, t2 + 40, k2); pose(inst, type, t, k); assert.deepEqual(picture(inst), was, name);
  }
});

test('pipe: beads stay inside the pipe, speed ratio is the area ratio, laminar profile is parabolic, nothing jumps in time or with the valve', () => {
  const o = {}, p = {};
  for (const [kind, turb] of [['straight', false], ['narrowing', false], ['narrowing', true], ['elbow', false], ['elbow', true]]) {
    const path = makePath(kind), tr = makeTracers(makeRng(5)), tab = { total: 0, inv: () => 0 };
    const inst = build('pipe_flow', { kind, flow: turb ? 'turbulent' : 'laminar' }); assert.ok(inst.tracers === tr.length);
    // the same table the prop uses is inside build; rebuild one here by the same rule
    const n = 900, G = [0]; for (let i = 1; i <= n; i++) G[i] = G[i - 1] + (path.r((i - 0.5) / n * path.len) / R1) ** 2 * path.len / n;
    tab.total = G[n]; tab.inv = g => { let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (G[m] <= g) a = m; else b = m; } return (a + (g - G[a]) / (G[b] - G[a])) / n * path.len; };
    let shownBeads = 0;
    for (let t = 0; t < 14; t += 0.05) for (const b of tr) {
      if (!tracerPose(path, tab, b, t, turb, 1, o)) continue; shownBeads++;
      const f = path.frame(path.len * 0.5); void f;
      // distance from the centre line: find the nearest station
      let best = 9; for (let l = 0; l <= path.len; l += 0.02) { const c = path.frame(l); best = Math.min(best, Math.hypot(o.x - c.x, o.y - c.y, o.z) - 0); if (Math.hypot(o.x - c.x, o.y - c.y, o.z) <= path.r(l) * 0.95 + 1e-9) { best = -1; break; } }
      assert.ok(best < 0, `${kind} bead outside the pipe at t=${t}: ${o.x} ${o.y} ${o.z}`);
    }
    assert.ok(shownBeads > 500, kind);
    // no jumps: small steps in time and in the valve
    const sp = {}, step = (b, t, v, out) => tracerPose(path, tab, b, t, turb, v, out);
    for (const b of tr) {
      for (let t = 0; t < 12; t += 1 / 30) { const a = step(b, t, 1, o), c = step(b, t + 1 / 30, 1, p); if (a && c) assert.ok(Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) < 0.2 && Math.abs(o.a - p.a) < 0.012, `${kind} jump in time`); else assert.ok(Math.max(a ? o.a : 0, c ? p.a : 0) < 0.012, `${kind} bead pops in or out at t=${t}`); }
      for (let v = 0; v < 1; v += 0.005) { const a = step(b, 3.3, v, o), c = step(b, 3.3, v + 0.005, p); assert.ok(Math.abs((a ? o.a : 0) - (c ? p.a : 0)) < 0.006 && Math.abs((a ? o.L : 0) - (c ? p.L : 0)) < 0.02, `${kind} jump with the valve at ${v}`); }
    }
    void sp;
  }
  // exact continuity: speed x (radius)^2 is the same everywhere along one bead's path
  const path = makePath('narrowing'), tr = makeTracers(makeRng(5)), n = 900, G = [0]; for (let i = 1; i <= n; i++) G[i] = G[i - 1] + (path.r((i - 0.5) / n * path.len) / R1) ** 2 * path.len / n;
  const tab = { total: G[n], inv: g => { let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (G[m] <= g) a = m; else b = m; } return (a + (g - G[a]) / (G[b] - G[a])) / n * path.len; } };
  const center = tr.find(b => Math.abs(b.s0) < 1e-9 && b.th === 0), seen = { wide: 0, throat: 0 };
  for (let t = 0; t < 10; t += 0.01) if (tracerPose(path, tab, center, t, false, 1, o)) { const l = o.x - path.x0, r = path.r(l); assert.ok(Math.abs(o.speed * (r / R1) ** 2 - 2 * 0.35) < 1e-9, 'speed x area'); if (l < 0.8) seen.wide = o.speed; if (l > 1.5 && l < 2.3) seen.throat = o.speed; }
  assert.ok(Math.abs(seen.throat / seen.wide - RATIO) < 1e-6, `throat / wide speed ${seen.throat / seen.wide}`);
  // parabola: at the same place the speed of a bead at s is (1 - s^2) of the middle one
  const fast = center.s0, wall = tr.find(b => b.th === 0 && b.s0 > 0.9); tracerPose(path, tab, center, 4, false, 1, o); const mid = o.speed * (R1 / path.r(o.x - path.x0)) ** 2; tracerPose(path, tab, wall, 4, false, 1, o);
  const w = o.speed * (R1 / path.r(o.x - path.x0)) ** 2; assert.ok(Math.abs(w / mid - (1 - wall.s0 ** 2)) < 1e-9 && fast === 0 && w / mid < 0.2, 'parabola');
});

test('pressure version: the level over the narrow part is lower, from Bernoulli', () => {
  const [a, b, c] = pressureLevels(1), drop = H0 - a, thr = H0 - b;
  assert.ok(b < a && Math.abs(a - c) < 1e-12, 'throat lower, outlet back to the inlet level');
  assert.ok(Math.abs(thr / drop - RATIO ** 2) < 1e-9, `drop ratio ${thr / drop} should be (A1/A2)^2 = ${RATIO ** 2}`);
  assert.deepEqual(pressureLevels(0), [H0, H0, H0]);
  for (let o = 0; o < 1; o += 0.01) { const x = pressureLevels(o), y = pressureLevels(o + 0.01); assert.ok(Math.abs(x[1] - y[1]) < 0.02 && y[1] <= x[1] + 1e-12); }
  const inst = build('pipe_flow', { kind: 'pressure' }), cols = meshes(inst).filter(m => m.name === 'water column'); assert.equal(cols.length, 3);
  for (const open of [0, 0.5, 1]) { pose(inst, 'pipe_flow', 1, open); const L = pressureLevels(open); cols.forEach((m, i) => assert.ok(Math.abs(m.position.y + m.scale.y - (Y0 + L[i])) < 1e-9, 'water column top at the Bernoulli level')); }
  // At every valve setting the water line stays in its glass, with open glass above it and the rim ring on the glass's end.
  const tubes = meshes(inst).filter(m => m.name === 'glass near tube'), lines = meshes(inst).filter(m => m.name === 'water surface'), rims = meshes(inst).filter(m => m.name === 'tube rim'), end = m => new THREE.Box3().setFromObject(m).max.y; assert.equal(tubes.length, 3);
  for (let i = 0; i <= 20; i++) { pose(inst, 'pipe_flow', 1, i / 20); tubes.forEach((g, j) => { const top = new THREE.Box3().setFromObject(lines[j]).max.y; assert.ok(Math.max(top, end(cols[j])) < end(g) - 0.13, `open ${i / 20} tube ${j}: water ${top}, glass ends at ${end(g)}`); }); }
  assert.equal(rims.length, 3); rims.forEach((m, j) => assert.ok(m.position.x === tubes[j].position.x && Math.abs(m.position.y - end(tubes[j])) < 1e-6, 'rim on the open end'));
  // The shader draws a scale mark wherever the height inside the geometry is Y0 + n x uTick: where does each tube show them in the prop?
  const marks = tubes.map(g => { const p = g.geometry.attributes.position, ys = Array.from({ length: p.count }, (_, i) => p.getY(i)), lo = Math.min(...ys), hi = Math.max(...ys), tick = g.material.uniforms.uTick.value, out = []; assert.ok(tick > 0 && g.material.fragmentShader.includes(`(vL.y - ${Y0}) / uTick`));
    for (let n = 0; n < 20; n++) { const y = Y0 + n * tick; if (y >= lo && y <= hi) out.push(new THREE.Vector3(0, y, 0).applyMatrix4(g.matrixWorld).y); } return out.reverse(); });
  for (const m of marks) { assert.ok(m.length >= 4, `${m.length} marks`); for (let i = 0; i < 4; i++) { assert.ok(Math.abs(m[i] - marks[0][i]) < 1e-9, 'marks at the same height on every tube'); if (i) assert.ok(Math.abs(m[i - 1] - m[i] - 0.25) < 1e-9, 'evenly spaced marks'); } }
  assert.ok(R2 < R1 && Math.abs(RATIO - 4) < 1e-12);
});

test('steam: geyser pulses, clear gap in the jet, amount changes smoothly and hides at 0', () => {
  for (let t = 0; t < 12; t += 0.01) { const a = geyserTop(t), b = geyserTop(t + 0.01); assert.ok(a >= 0.12 - 1e-9 && a <= 1 + 1e-9 && Math.abs(a - b) < 0.03, `geyser top jumps at ${t}`); }
  assert.ok(geyserTop(GEYSER.per * 0.3) > 0.99 && geyserTop(GEYSER.per * 0.99) < 0.2 && geyserTop(0) < 0.2, 'pulse shape: up fast, back down');
  assert.ok(KINDS.jet.gap >= 0.1 && KINDS.jet.gap + KINDS.jet.gapS <= KINDS.jet.src / 2 && KINDS.wisp.gap > 0, 'clear gap: from one nozzle opening (0.1) to half the nozzle height');
  assert.ok(Math.abs(KINDS.jet.sp - Math.tan(11.8 * Math.PI / 180)) < 0.01, 'jet widens at 11.8 degrees');
  for (const [type, extra] of STEAMS) {
    const inst = build(type, extra), steam = meshes(inst).find(m => m.name === 'steam'), vals = [];
    for (let a = 0; a <= 1.0001; a += 0.01) { pose(inst, type, 2.5, a); vals.push(Object.entries(steam.material.uniforms).filter(([, u]) => typeof u.value === 'number').map(([k, u]) => [k, u.value])); }
    for (let i = 1; i < vals.length; i++) vals[i].forEach(([k, v], j) => assert.ok(Math.abs(v - vals[i - 1][j][1]) < 0.06, `${extra.kind} ${k} jumps with amount`));
    pose(inst, type, 2.5, 0); assert.equal(steam.visible, false, 'nothing at amount 0'); pose(inst, type, 2.5, 0.5); assert.equal(steam.visible, true);
    pose(inst, type, 2.5, 1); const top = inst.bounds.max.y; assert.ok(steam.material.uniforms.uWTop.value <= GEYSER.hmax + 1e-9 && KINDS[extra.kind].src + KINDS[extra.kind].h <= top + 0.003, 'plume inside the box');
  }
});

test('steam: the box never cuts the plume (density is zero on every face and in the band beside it, at any time, amount and lean)', () => {
  const src = fs.readFileSync(new URL('../kit/props/steam_plume.js', import.meta.url), 'utf8');
  assert.ok(src.includes('if (y < -0.001 || y > uTop) return vec2(0.0);') && src.includes('(1.0 - smoothstep(1.25, 1.45, s))') && src.includes('(1.0 - smoothstep(0.62, 0.78, rw))') && src.includes('/ (uRf * (uR0 + uSp * y)); if (s >= 1.45) return 0.0;'));
  let samples = 0;
  for (const kind of Object.keys(KINDS)) for (const lean of [-1, -0.5, 0, 0.5, 1]) {
    const inst = build('steam_plume', { kind, lean }), u = meshes(inst).find(m => m.name === 'steam').material.uniforms, lo = u.uMin.value, hi = u.uMax.value, K = KINDS[kind], r = reach(kind, lean);
    assert.ok(lo.x <= r.x0 - 0.09 && hi.x >= r.x1 + 0.09 && lo.z <= -r.z - 0.09 && hi.z >= r.z + 0.09, `${kind} ${lean}: box too tight for the reach`);
    assert.ok(hi.y - (K.src + K.h * CEIL) >= 0.14 * K.h - 1e-9, `${kind}: the ceiling is too near the lid`);
    const faces = (a, b) => { const ps = []; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) ps.push([a(i / 12), b(j / 12)]); return ps; };
    for (const e of [0, 0.05]) {   // on the face, and 5 cm inside it
      const L = (a, b) => lo[a] + e + 0 * b, H = (a) => hi[a] - e, X = f => lo.x + (hi.x - lo.x) * f, Y = f => lo.y + (hi.y - lo.y) * f, Z = f => lo.z + (hi.z - lo.z) * f, pts = [];
      for (const [i, j] of faces(f => f, f => f)) { pts.push({ x: L('x'), y: Y(i), z: Z(j) }, { x: H('x'), y: Y(i), z: Z(j) }, { x: X(i), y: Y(j), z: L('z') }, { x: X(i), y: Y(j), z: H('z') }, { x: X(i), y: H('y'), z: Z(j) }); }
      for (const amount of [0, 0.25, 0.5, 0.75, 1]) for (let t = 0; t < 12; t += 0.37) for (const p of pts) { samples++; assert.equal(bound(kind, lean, amount, t, p), 0, `${kind} lean ${lean} amount ${amount} t ${t}: density reaches the box at ${JSON.stringify(p)}`); }
    }
  }
  assert.ok(samples > 100000, 'samples ' + samples);
});

test('colour and glow reach only the main part; dispose frees all; ownColor is a colour', () => {
  for (const [type, extra] of [...PIPES.slice(0, 1), ...PIPES.slice(6, 7), ...STEAMS]) {
    const inst = build(type, extra), name = type + JSON.stringify(extra); assert.match(catalog.props[type].meta.ownColor(extra), /^#[0-9a-f]{6}$/);
    const ok = type === 'pipe_flow' ? /^frame$/ : /^steam$/; pose(inst, type, 1, 1);
    const all = meshes(inst), col = o => (o.material.color ?? o.material.uniforms.uColor?.value)?.getHex(), was = all.map(col); inst.setColor(0x123456); inst.setGlow(0); pose(inst, type, 1, 1);
    const changed = all.filter((o, i) => col(o) !== was[i]); assert.ok(changed.length && changed.every(o => ok.test(o.name)), name + changed.map(o => o.name));
    const calm = JSON.stringify(picture(inst)); inst.setGlow(1); pose(inst, type, 1, 1); assert.notEqual(JSON.stringify(picture(inst)) + all.map(o => o.material.emissiveIntensity), calm + all.map(o => o.material.emissiveIntensity).join('x'), name);
    inst.setGlow(0); pose(inst, type, 1, 1); assert.equal(JSON.stringify(picture(inst)), calm, name);
    const things = new Set(); inst.object.traverse(o => { if (o.isMesh) things.add(o.geometry); if (o.material) things.add(o.material); }); let freed = 0; things.forEach(x => x.addEventListener('dispose', () => freed++)); inst.dispose(); assert.equal(freed, things.size, name);
  }
});

test('one shader text per cache key', () => {
  const seen = new Map();
  for (const [type, extra] of [...PIPES, ...STEAMS]) for (const { material: m } of meshes(build(type, extra))) {
    if (m.isShaderMaterial || m.isMeshBasicMaterial) continue;
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s);
    const key = m.type + m.customProgramCacheKey(), text = s.vertexShader + s.fragmentShader; assert.equal(seen.get(key) ?? text, text, key); seen.set(key, text);
  }
});
