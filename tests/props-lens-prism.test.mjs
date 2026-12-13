// lens and prism: Snell's law at the drawn surfaces, focus, order of the colours, total reflection, white again, size limits, colour, glow, dispose, shader keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { radius, SHAPE } from '../kit/props/lens.js';
import { KINDS } from '../kit/props/prism.js';
import { glass, REAL, SPREAD, WAVES, rgb, trace, lensGlass } from '../kit/props/lib/optics.js';

const VARIANTS = [...Object.keys(SHAPE).flatMap(kind => [true, false].map(rays => ['lens', { kind, rays }])), ...Object.keys(KINDS).map(kind => ['prism', { kind }])];
const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const pose = (inst, t, k, progress = 1) => { inst.update(t, { params: { progress, bulge: k, angle: -12 + 37 * k } }); inst.object.updateMatrixWorld(true); };
const drawn = o => { const p = o.geometry.attributes.position, n = Math.min(p.count, o.geometry.drawRange.count / 6 / 6 * 14); return Array.from({ length: n }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]); };
const picture = inst => meshes(inst).flatMap(o => [+o.visible, o.rotation.z, ...drawn(o).flat(), ...Object.values(o.material.uniforms || {}).flatMap(u => typeof u.value === 'number' ? [u.value] : u.value.isColor ? u.value.toArray() : [])]);
const Y = { lens: k => SHAPE[k].y, prism: k => KINDS[k].y };

test('glass: the sourced index and Abbe number, spread stretched by the stated factor; all colours together are white', () => {
  for (const [k, nd, V] of [['BK7', 1.5168, 64.17], ['SF11', 1.78472, 25.68]]) {
    const f = REAL[k], g = glass[k]; assert.ok(Math.abs(f(587.56) - nd) < 1e-5 && Math.abs(g(587.56) - nd) < 1e-5);
    assert.ok(Math.abs((nd - 1) / (f(486.13) - f(656.27)) - V) < 0.02, k); assert.ok(Math.abs((g(400) - g(700)) / (f(400) - f(700)) - SPREAD) < 1e-9);
  }
  const sum = WAVES.map(rgb).reduce((s, c) => s.map((v, i) => v + c[i] / WAVES.length), [0, 0, 0]); for (const v of sum) assert.ok(Math.abs(v - 1) < 1e-9);
  const top = w => { const c = rgb(w); return c.indexOf(Math.max(...c)); }; assert.deepEqual([650, 530, 450].map(top), [0, 1, 2]);
});

// The drawn glass as faces in the plane of the rays: straight edges of the prism, or circles through three points of each lens face.
function surfaces(inst, y0) {
  const out = [], v = new THREE.Vector3(), m = new THREE.Matrix4();
  for (const o of meshes(inst)) {
    if (o.name !== 'glass') continue; o.updateMatrix(); m.copy(o.matrix); const p = o.geometry.attributes.position, e = o.geometry.attributes.aE, n = p.count, at = i => { v.fromBufferAttribute(p, i).applyMatrix4(m); return [v.x, v.y - y0, v.z]; };
    if (!o.geometry.index) { for (let i = 0; i < n; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)]; if (e.getX(i) === 0 && Math.max(a[2], b[2], c[2]) - Math.min(a[2], b[2], c[2]) > 0.1) { const q = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1e-6 ? b : c, l = Math.hypot(q[0] - a[0], q[1] - a[1]), nn = [(q[1] - a[1]) / l, (a[0] - q[0]) / l]; out.push({ off: r => (r[0] - a[0]) * nn[0] + (r[1] - a[1]) * nn[1], normal: () => nn }); } } continue; }
    for (const rows of [[0, 5, 12], [17, 23, 29]]) {
      const [a, b, c] = rows.map(r => at(r * 73)), D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])), s = q => q[0] ** 2 + q[1] ** 2;
      const C = [(s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / D, (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / D], R = Math.hypot(a[0] - C[0], a[1] - C[1]);
      out.push({ off: r => Math.hypot(r[0] - C[0], r[1] - C[1]) - R, normal: r => [(r[0] - C[0]) / R, (r[1] - C[1]) / R] });
    }
  }
  return out;
}

test("every ray bends where the glass is drawn, by Snell's law, or is mirrored where the law has no answer", () => {
  let bends = 0, mirrors = 0;
  for (const [type, extra] of VARIANTS) if (extra.rays !== false) {
    const inst = build(type, extra);
    for (const k of [0, 0.324, 0.5, 0.6, 0.85, 1]) {
      pose(inst, 0, k); const S = surfaces(inst, Y[type](extra.kind));
      inst.rays().forEach((legs, i) => legs.forEach(l => {
        assert.ok(Math.abs(Math.hypot(...l.d) - 1) < 1e-9); if (!l.hit) return;
        const f = S.reduce((a, b) => Math.abs(a.off(l.b)) < Math.abs(b.off(l.b)) ? a : b); assert.ok(Math.abs(f.off(l.b)) < 1e-5, `${extra.kind} ${k}: ${f.off(l.b)} beside the surface`);
        const n = f.normal(l.b), side = d => d[0] * n[1] - d[1] * n[0], into = d => d[0] * n[0] + d[1] * n[1], g = type === 'lens' || l.hit.body || KINDS[extra.kind].glass === 'BK7' ? glass.BK7 : glass.SF11, w = type === 'lens' ? 587.56 : WAVES[i];
        const out = legs.filter(o => o !== l && o.a[0] === l.b[0] && o.a[1] === l.b[1]), n1 = l.n, n2 = n1 === 1 ? g(w) : 1; assert.ok(out.length, 'the light goes on'); assert.ok(n1 === 1 || Math.abs(n1 - g(w)) < 1e-12);
        const possible = Math.abs(n1 * side(l.d)) < n2;
        for (const o of out) {
          if (Math.sign(into(o.d)) === Math.sign(into(l.d))) { bends++; assert.ok(possible); assert.ok(Math.abs(n1 * side(l.d) - n2 * side(o.d)) < 1e-4, `${extra.kind}: ${n1 * side(l.d)} ${n2 * side(o.d)}`); assert.equal(o.n, n2); }
          else { mirrors++; assert.ok(Math.abs(side(l.d) - side(o.d)) < 1e-4 && o.n === n1); }
        }
        if (!possible) assert.ok(out.length === 1 && out[0].k === l.k, 'total reflection keeps all the light');
      }));
    }
    inst.dispose();
  }
  assert.ok(bends > 2000 && mirrors > 200, `${bends} ${mirrors}`);
});

test('focus: where the thick lens formula puts it, outer rays a little nearer; concave: a virtual focus in front; rounder = nearer', () => {
  for (const kind of Object.keys(SHAPE)) {
    const S = SHAPE[kind], inst = build('lens', { kind }), lens = lensGlass({ ...S, n: glass.BK7, tint: { color: {}, glow: {} } }); let before = Infinity;
    for (const b of [0, 0.5, 1]) {
      const R = radius(kind, b) * (S.dish ? -1 : 1), n = 1.5168; lens.shape(Math.abs(R)); const T = 2 * lens.mid, f = 1 / ((n - 1) * (2 / R - (n - 1) * T / (n * R * R))), want = lens.mid + f * (1 - (n - 1) * T / (n * R));
      const cross = legs => { const l = legs[legs.length - 1]; return l.a[0] - l.a[1] / l.d[1] * l.d[0]; }, axis = cross(trace([lens.body([0, 0], [1, 0])], [-1, 0.002], [1, 0], 587.56, () => ({ t: 9 })));
      assert.ok(Math.abs(axis - want) < 1e-3, `${kind} ${b}: ${axis}, formula ${want}`);
      inst.update(0, { params: { progress: 1, bulge: b } }); const x = inst.rays().filter(r => r[0].a[1] > 0).map(cross);
      assert.ok(Math.abs(x[0]) < Math.abs(axis) && Math.abs(x[1]) < Math.abs(x[0]) && Math.abs(x[2]) < Math.abs(x[1]), `${kind} ${b} ${x}`); assert.ok(S.dish ? x[0] < 0 : x[0] > 0.5 && x[0] < S.end);
      assert.ok(Math.abs(f) < before); before = Math.abs(f);
    }
    inst.dispose();
  }
});

test('prism: red bent least, violet most, fanning out from the first face on; violet is the first to be reflected; the lens joins all colours at the board', () => {
  const inst = build('prism', {}), at = a => { inst.update(0, { params: { progress: 1, angle: a } }); return inst.rays(); };
  const rays = at(0), bent = l => Math.acos(rays[0][0].d[0] * l.d[0] + rays[0][0].d[1] * l.d[1]);
  for (const leg of [1, 2]) for (let i = 1; i < WAVES.length; i++) assert.ok(bent(rays[i][leg]) > bent(rays[i - 1][leg]));
  const wide = leg => Math.hypot(rays[0][leg].b[0] - rays[39][leg].b[0], rays[0][leg].b[1] - rays[39][leg].b[1]); assert.ok(wide(1) > 0.015 && wide(2) > 0.4, `${wide(1)} ${wide(2)}`);
  assert.ok(rays.every(r => r[2].card)); for (let i = 1; i < 40; i++) assert.ok(rays[i][2].b[0] < rays[i - 1][2].b[0], 'red lands farthest');
  const through = r => r.some(l => /0\.2$/.test(l.key) && l.key.includes('>0.2')); assert.ok(at(4).every(through)); const some = at(14).map(through); assert.ok(some[0] && !some[39] && some.lastIndexOf(true) < some.indexOf(false), 'red still gets out, violet not'); assert.ok(!at(25).some(through));
  inst.dispose();
  const join = build('prism', { kind: 'rejoin' }), r = join.rays(), spread = i => Math.max(...r.map(l => l[i].b[0])) - Math.min(...r.map(l => l[i].b[0])); assert.ok(r.every(l => l.length === 5 && l[4].card)); assert.ok(spread(2) > 0.1 && spread(4) < 0.02, `${spread(2)} ${spread(4)}`); join.dispose();
  for (const [kind, d] of [['turn_90', [0, -1]], ['turn_180', [-1, 0]]]) { const p = build('prism', { kind }); for (const l of p.rays()) { const e = l[l.length - 1]; assert.ok(Math.hypot(e.d[0] - d[0], e.d[1] - d[1]) < 1e-9 && e.k === 1); } p.dispose(); }
});

test('finite, at most 15000 triangles, inside the size box, whole at progress 1, same after a jump, no branch pops up', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = JSON.stringify(extra), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3(); assert.ok(Math.abs(box.min.y) < 0.002, name + ' stands on the floor');
    let keys = null;
    for (let i = 0; i <= 74; i++) {
      pose(inst, i * 0.3, i / 74); assert.ok(countTriangles(inst.object) <= 15000, `${name} ${countTriangles(inst.object)}`);
      for (const o of meshes(inst)) if (!/stand|board|holder/.test(o.name) || !i) for (const p of drawn(o)) { v.set(...p).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} ${o.name} step ${i} ${v.toArray()}`); }
      const light = meshes(inst).find(o => o.name === 'light'); if (light) { const q = light.geometry.attributes.aQ, n = drawn(light).length; for (let j = 0; j < n; j++) assert.ok(q.getY(j) <= light.material.uniforms.uFront.value - 0.07 + 1e-5, `${name} light cut short at step ${i}`); }
    }
    if (type === 'prism') for (let a = -12; a <= 25; a += 0.05) { inst.update(0, { params: { progress: 1, angle: a } }); const r = inst.rays()[20], now = new Map(r.map(l => [l.key, l.k])); if (keys) for (const [A, B] of [[now, keys], [keys, now]]) for (const [k, b] of A) if (!B.has(k) && k.length < 13) assert.ok(b < 0.45, `${name} ${k} pops up at ${a} with ${b}`); keys = now; }
    pose(inst, 3.3, 0.6, 0.45); const a = picture(inst); inst.setColor(0xff0000); inst.setGlow(1); pose(inst, 40, 0.1, 1); inst.setColor(new THREE.Color('#e6f7f3').getHex()); inst.setGlow(0); pose(inst, 3.3, 0.6, 0.45); assert.deepEqual(picture(inst), a, name + ' after a jump');
    inst.dispose();
  }
});

test('colour and glow change only glass and light; dispose frees everything; one shader text per key; see-through parts in order', () => {
  const seen = new Map();
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), all = meshes(inst), solid = () => all.filter(o => !o.material.isShaderMaterial).flatMap(o => [...o.material.color.toArray(), o.material.emissiveIntensity, ...o.material.emissive.toArray()]), before = solid();
    inst.setColor(0x123456); inst.setGlow(1); const g = all.find(o => o.name === 'glass').material.uniforms; assert.equal(g.uTint.value.getHex(), 0x123456); assert.equal(g.uGlow.value, 1); assert.deepEqual(solid(), before);
    const clear = all.filter(o => o.material.transparent).sort((a, b) => a.id - b.id), names = clear.map(o => o.name), first = names.indexOf('light cover');
    if (first > 0) assert.ok(names.slice(0, first).every(n => n === 'glass far') && names.slice(first + 2).every(n => n === 'glass')); assert.ok(clear.every(o => o.position.equals(clear[0].position) && o.geometry.boundingSphere.center.length() === 0));
    const open = new Set(all.flatMap(o => [o.geometry, o.material])); for (const x of [...open]) x.addEventListener('dispose', () => open.delete(x)); inst.dispose(); assert.equal(open.size, 0, type + ' ' + extra.kind);
    for (const { material: m } of all) { if (m.isShaderMaterial) continue; const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s); const key = m.type + m.customProgramCacheKey(), text = s.vertexShader + s.fragmentShader; assert.equal(seen.get(key) ?? text, text); seen.set(key, text); }
  }
});
