// Tests of the waterfall and puddle props: size, bounds, time jumps, free-fall and weir numbers, ripple speed, no jumps in time or with flow/rain/amount, colour, glow, dispose, shader keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { KINDS as FALLS, G, headOf, crestSpeed, fallTime, nappeOffset, speedAt } from '../kit/props/waterfall.js';
import { KINDS as GROUNDS, N, RIPPLE_SPEED, impact, level } from '../kit/props/puddle.js';

const WF = Object.keys(FALLS).flatMap(kind => ['clear', 'tea'].map(water => ['waterfall', { kind, water }]));
const PD = Object.keys(GROUNDS).flatMap(kind => ['overcast', 'sunset'].map(light => ['puddle', { kind, light }]));
const build = (type, extra) => { const { meta, build } = catalog.props[type]; return build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() }); };
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const pose = (inst, type, t, a, b = 1) => inst.update(t, { params: type === 'waterfall' ? { flow: a } : { rain: a, amount: b }, opacity: 1 }) ?? inst.object.updateMatrixWorld(true);
const picture = inst => { const out = []; inst.object.traverse(o => { if (!o.isMesh) return; for (const u of Object.values(o.material.uniforms || {})) { if (typeof u.value === 'number') out.push(u.value); else if (u.value?.isVector4) out.push(...u.value.toArray()); } if (o.material.color) out.push(...o.material.color.toArray(), o.material.emissiveIntensity); out.push(...o.geometry.attributes.position.array); const s = o.geometry.attributes.aS; if (s) out.push(...s.array); }); return out; };
const sprites = inst => meshes(inst).find(o => o.name === 'spray' || o.name === 'rain').geometry.attributes;
const states = () => { const out = []; for (let i = 0; i <= 8; i++) for (const k of [0, 0.31, 0.66, 1]) out.push([i * 1.37, k]); return out; };

test('finite, at most 15000 triangles, on the floor, inside the bounds in every state, same picture after a time jump', () => {
  const v = new THREE.Vector3();
  for (const [type, extra] of [...WF, ...PD]) {
    const inst = build(type, extra), name = type + JSON.stringify(extra), box = measure(inst).expandByScalar(0.004); assert.ok(Math.abs(inst.bounds.min.y) < 1e-6, name);
    let low = 1;
    for (const [t, k] of states()) for (const b of type === 'puddle' ? [1, 0.2] : [1]) {
      pose(inst, type, t, k, b); assert.ok(countTriangles(inst.object) <= 15000, name);
      for (const o of meshes(inst)) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 2) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} ${o.name} ${k} ${v.toArray()}`); low = Math.min(low, v.y); } }
    }
    assert.ok(Math.abs(low) < 0.009, name + low);
    pose(inst, type, 3.7, 0.6); const was = picture(inst); pose(inst, type, 90.1, 0.2); pose(inst, type, 3.7, 0.6); assert.deepEqual(picture(inst), was, name);
  }
});

test('waterfall numbers: weir flow, critical speed, free fall, nappe', () => {
  assert.ok(Math.abs(headOf(1.705) - 1) < 1e-3, 'q = 1.705 H^1.5');
  assert.ok(Math.abs(crestSpeed(1.705) - Math.sqrt(G * 2 / 3)) < 2e-3);
  assert.ok(Math.abs(fallTime(0.5 * G) - 1) < 1e-12, 'z = g t^2 / 2: 4.905 m in 1 s');
  assert.ok(Math.abs(speedAt(1.705, 0.5 * G) - Math.hypot(crestSpeed(1.705), G)) < 1e-9, 'speed after 1 s');
  assert.ok(Math.abs(nappeOffset(1.705, 0.5 * G) - crestSpeed(1.705)) < 1e-9, 'out by vc t');
  assert.equal(headOf(0), 0); assert.equal(crestSpeed(0), 0);
  // the sheet in the picture: lowest row is out from the lip by the nappe, and the whole sheet is thinner than the flow at the lip
  for (const kind of Object.keys(FALLS)) {
    const K = FALLS[kind], inst = build('waterfall', { kind }), sheet = meshes(inst).filter(o => o.name === 'sheet'); assert.equal(sheet.length, K.falls.length);
    pose(inst, 'waterfall', 1, 1); const f = K.falls[0], p = sheet[0].geometry.attributes.position, nu = f.nu, last = (nu + 1) * f.ns + nu / 2, first = nu / 2;
    assert.ok(Math.abs(p.getY(first) - f.y) < 1e-6 && Math.abs(p.getY(last) - (f.y - f.drop)) < 1e-6, kind + ' drop');
    assert.ok(Math.abs((p.getZ(last) - p.getZ(first)) - nappeOffset(K.qmax, f.drop * K.m) / K.m) < 1e-6, kind + ' nappe'); assert.ok(p.getZ(last) > p.getZ(first));
    pose(inst, 'waterfall', 1, 0); const z0 = p.getZ(last) - p.getZ(first); assert.ok(Math.abs(z0) < 1e-9, 'no flow, no nappe');
  }
});

test('waterfall: dry at flow 0, nothing jumps with time or with flow', () => {
  for (const [type, extra] of WF) {
    const inst = build(type, extra), name = JSON.stringify(extra); pose(inst, type, 2.2, 0);
    assert.ok(sprites(inst).aS.array.every((x, i) => i % 4 !== 2 || x === 0), name + ' dry spray'); assert.equal(meshes(inst).find(o => o.name === 'sheet').material.uniforms.uFade.value, 0);
    for (let t = 0; t < 8; t += 1 / 30) { pose(inst, type, t, 1); const A = sprites(inst), P0 = A.position.array.slice(), S0 = A.aS.array.slice(); pose(inst, type, t + 1 / 30, 1);
      for (let i = 0; i < S0.length / 16; i++) { const a1 = S0[i * 16 + 2], a2 = A.aS.array[i * 16 + 2]; if (a1 > 0.05 && a2 > 0.05) assert.ok(Math.hypot(P0[i * 12] - A.position.array[i * 12], P0[i * 12 + 1] - A.position.array[i * 12 + 1], P0[i * 12 + 2] - A.position.array[i * 12 + 2]) < 0.12, `${name} sprite jump t=${t}`); } }
    for (let f = 0.06; f < 1; f += 0.005) { pose(inst, type, 3.3, f);   // below 0.06 the sheet is faded out (uFade), so only the faded part may move fast
      const p = meshes(inst).find(o => o.name === 'sheet').geometry.attributes.position.array.slice(), s = sprites(inst).aS.array.slice(); pose(inst, type, 3.3, f + 0.005);
      const q = meshes(inst).find(o => o.name === 'sheet').geometry.attributes.position.array; let m = 0; for (let i = 0; i < p.length; i++) m = Math.max(m, Math.abs(p[i] - q[i])); assert.ok(m < 0.01, `${name} sheet jump with flow ${f} ${m}`);
      const u = sprites(inst).aS.array; for (let i = 2; i < s.length; i += 4) if (s[i] > 0 && u[i] > 0) assert.ok(Math.abs(s[i] - u[i]) < 0.05, `${name} alpha jump with flow`); }
  }
});

test('puddle: ripples travel at the capillary-wave speed, positions stay on the patch, streak lands on the next ripple, nothing jumps', () => {
  assert.ok(Math.abs(RIPPLE_SPEED - 0.23 / 0.75) < 1e-12);
  for (let i = 0; i < N; i++) for (let t = 0; t < 60; t += 0.7) { const I = impact(i, t); assert.ok(Math.hypot(I.x, I.z) <= 1.15 + 1e-9 && I.age >= 0 && I.age < I.P + 1e-9, 'impact in the patch'); const J = impact(i, t + I.left + 1e-6); assert.ok(Math.abs(J.x - I.next[0]) < 1e-9 && Math.abs(J.z - I.next[1]) < 1e-9 && J.age < 1e-3, 'streak lands on the next ripple'); }
  assert.ok(level(0) < -0.1 + 1e-9 && level(1) > level(0.5) && level(0.5) > level(0.2), 'level rises with amount; below the lowest ground at 0');
  const inst = build('puddle', { kind: 'cobbles' }), imp = meshes(inst).find(o => o.name === 'water').material.uniforms.uImp.value;
  pose(inst, 'puddle', 5, 0, 1); assert.ok(imp.every(v => v.w === 0), 'no rain, no ripples');
  for (let t = 0; t < 20; t += 1 / 30) { pose(inst, 'puddle', t, 1, 1); const a = imp.map(v => [v.w, v.z]); pose(inst, 'puddle', t + 1 / 30, 1, 1); imp.forEach((v, i) => assert.ok(v.z < a[i][1] || Math.abs(v.w - a[i][0]) < 0.12, 'ripple amplitude jump')); }   // a new drop landing (age back to 0) is a birth, not a jump
  for (let r = 0; r < 1; r += 0.005) { pose(inst, 'puddle', 7.3, r, 1); const a = imp.map(v => v.w); pose(inst, 'puddle', 7.3, r + 0.005, 1); imp.forEach((v, i) => assert.ok(Math.abs(v.w - a[i]) < 0.03, 'ripple jump with rain')); }
  const wet = [0, 0.5, 1].map(a => { pose(inst, 'puddle', 1, 0, a); return meshes(inst).find(o => o.name === 'water').material.uniforms.uLevel.value; }); assert.ok(wet[0] < wet[1] && wet[1] < wet[2]);
});

test('colour and glow reach only the main part; dispose frees all; ownColor is a colour', () => {
  for (const [type, extra] of [WF[0], WF[2], WF[4], PD[0], PD[2], PD[4]]) {
    const inst = build(type, extra), name = type + JSON.stringify(extra); assert.match(catalog.props[type].meta.ownColor(extra), /^#[0-9a-f]{6}$/);
    const ok = type === 'waterfall' ? /^rock$/ : /^ground$/; pose(inst, type, 1, 1);
    const all = meshes(inst), col = o => o.material.color?.getHex(), was = all.map(col); inst.setColor(0x123456); inst.setGlow(0); pose(inst, type, 1, 1);
    const changed = all.filter((o, i) => col(o) !== was[i]); assert.ok(changed.length && changed.every(o => ok.test(o.name)), name + changed.map(o => o.name));
    const calm = JSON.stringify(picture(inst)); inst.setGlow(1); pose(inst, type, 1, 1); assert.ok(all.some(o => o.material.emissiveIntensity > 0.1), name + ' glow'); inst.setGlow(0); pose(inst, type, 1, 1); assert.equal(JSON.stringify(picture(inst)), calm, name);
    const things = new Set(); inst.object.traverse(o => { if (o.isMesh) things.add(o.geometry); if (o.material) things.add(o.material); }); let freed = 0; things.forEach(x => x.addEventListener('dispose', () => freed++)); inst.dispose(); assert.equal(freed, things.size, name);
  }
});

test('fade: setOpacity reaches every see-through part; one shader text per cache key', () => {
  const inst = build('waterfall', {}); mat.setOpacity(inst.object, 0.5); for (const o of meshes(inst)) if (o.material.uniforms?.uOpacity) assert.equal(o.material.uniforms.uOpacity.value, 0.5, o.name);
  const seen = new Map();
  for (const [type, extra] of [...WF, ...PD]) for (const { material: m } of meshes(build(type, extra))) {
    if (m.isShaderMaterial || m.isMeshBasicMaterial) continue;
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s);
    const key = m.type + m.customProgramCacheKey(), text = s.vertexShader + s.fragmentShader; assert.equal(seen.get(key) ?? text, text, key); seen.set(key, text);
  }
});

test('puddle ground: amount 0 is dry, wet area grows with amount, full amount stays on the patch (JS copy of the shader noise)', () => {
  const fract = v => v - Math.floor(v), mix = (a, b, t) => a + (b - a) * t;
  const h31 = (x, y, z) => { x = fract(x * 0.3183 + 0.1) * 17; y = fract(y * 0.3183 + 0.1) * 17; z = fract(z * 0.3183 + 0.1) * 17; return fract(x * y * z * (x + y + z)); };
  const n3 = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), u = a => a * a * (3 - 2 * a), fx = u(x - ix), fy = u(y - iy), fz = u(z - iz), H = (a, b, c) => h31(ix + a, iy + b, iz + c);
    return mix(mix(mix(H(0, 0, 0), H(1, 0, 0), fx), mix(H(0, 1, 0), H(1, 1, 0), fx), fy), mix(mix(H(0, 0, 1), H(1, 0, 1), fx), mix(H(0, 1, 1), H(1, 1, 1), fx), fy), fz); };
  const hgt = (x, z) => { x *= 0.85; return (x * x + z * z) * 1.1 + 0.5 * (n3(x * 1.6 + 3, z * 1.6 + 3, 0) - 0.25) + 0.18 * (n3(x * 4.7, z * 4.7, 5) - 0.2); };   // same as hgt() in puddle.js, without the cobble joints (they only lower it by up to 0.1)
  let lo = 9, far = 0; const cells = [];
  for (let x = -1.5; x <= 1.5; x += 0.02) for (let z = -1.5; z <= 1.5; z += 0.02) { const h = hgt(x, z); lo = Math.min(lo, h); cells.push([x, z, h]); }
  assert.ok(lo - 0.1 > level(0), `lowest ground ${lo} (joints -0.1) must be above level(0) = ${level(0)}`);
  const wet = a => cells.filter(c => c[2] - 0.1 < level(a)).length; assert.equal(cells.filter(c => c[2] - 0.1 < level(0)).length, 0);
  assert.ok(wet(0.15) > 0 && wet(0.15) < wet(0.5) && wet(0.5) < wet(1), 'area grows with amount');
  assert.ok(cells.filter(c => c[2] < level(0.15)).length * 4e-4 > 0.3, 'at 0.15 water is still there to see without the cobble joints');
  for (const c of cells) if (c[2] < level(1)) far = Math.max(far, Math.hypot(c[0], c[1])); assert.ok(far < 1.3, 'full puddle stays well inside the 1.5 patch: ' + far);
});
