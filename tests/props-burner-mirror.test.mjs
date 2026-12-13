// Tests of the flame_burner and mirror props: size, bounds, time jumps, smooth changes, the law of reflection read from the drawn rays, colour, glow, dispose, shader keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { flameState, SIZE } from '../kit/props/flame_burner.js';
import { RAYS } from '../kit/props/mirror.js';

const VARIANTS = [...['bunsen', 'spirit_lamp', 'candle'].flatMap(kind => ['none', 'tripod'].map(stand => ['flame_burner', { kind, stand }])), ...['plane', 'concave', 'convex'].flatMap(kind => [true, false].map(rays => ['mirror', { kind, rays }]))];
const build = (type, extra) => { const { meta, build } = catalog.props[type]; return build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() }); };
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const pose = (inst, t, params) => { inst.update(t, { params, opacity: 1 }); inst.object.updateMatrixWorld(true); };
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const picture = inst => { const out = []; inst.object.traverse(o => { out.push(+shown(o)); if (!shown(o)) return; out.push(...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()); const m = o.material; if (!m) return; if (m.color) out.push(m.opacity, ...m.color.toArray()); for (const u of Object.values(m.uniforms || {})) if (typeof u.value === 'number') out.push(u.value); if (o.isMesh) out.push(o.geometry.drawRange.count, ...o.geometry.attributes.position.array.slice(0, 120)); }); return out; };
// Every state of the animatable params, at several times.
const states = type => { const out = []; for (let i = 0; i <= 8; i++) for (const k of [0, 0.31, 0.66, 1]) out.push([i * 1.37, type === 'mirror' ? { progress: i / 8, angle: 70 * k } : { air: i / 8, flame: k }]); return out; };

test('finite, at most 15000 triangles, on the floor, inside the bounds in every state, same picture after a time jump', () => {
  const v = new THREE.Vector3();
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = type + JSON.stringify(extra), box = measure(inst).expandByScalar(0.004); assert.ok(Math.abs(inst.bounds.min.y) < 1e-6, name);
    let low = 1;
    for (const [t, p] of states(type)) {
      pose(inst, t, p); assert.ok(countTriangles(inst.object) <= 15000, name + countTriangles(inst.object));
      for (const o of meshes(inst)) if (shown(o)) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += type === 'mirror' ? 1 : 3) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} ${o.name} ${JSON.stringify(p)} ${v.toArray()}`); low = Math.min(low, v.y); } }
    }
    assert.ok(Math.abs(low) < 0.009, name + low);
    const [t, p] = states(type)[14], [t2, p2] = states(type)[29]; pose(inst, t, p); const was = picture(inst); pose(inst, t2 + 40, p2); pose(inst, t, p); assert.deepEqual(picture(inst), was, name);
  }
});

test('flame: smooth in time, air and size; yellow soot gives way to a blue flame with an inner cone; stays under the gauze; collar opens', () => {
  const keys = Object.keys(flameState('bunsen', 1, 1, 0)), far = { H: 2.5, coneH: 2, power: 0.12 };
  for (const kind of ['bunsen', 'spirit_lamp', 'candle']) for (const at of [u => [1, 1, 50 + u * 10], u => [u, 1, 50], u => [1, u, 50], u => [u, u, 50 + u]]) {
    let was = null; for (let i = 0; i <= 300; i++) { const s = flameState(kind, ...at(i / 300)); if (was) for (const k of keys) assert.ok(Math.abs(s[k] - was[k]) < (far[k] ?? 0.3), `${kind} ${k} ${i}`); was = s; }
  }
  const shut = flameState('bunsen', 0, 1, 1), open = flameState('bunsen', 1, 1, 1); assert.ok(shut.soot === 1 && shut.cone === 0 && open.soot === 0 && open.cone === 1 && open.blue > shut.blue && shut.sway > 4 * open.sway);
  for (const kind of ['bunsen', 'spirit_lamp', 'candle']) {
    assert.equal(flameState(kind, 1, 0, 1).power, 0);
    const inst = build('flame_burner', { kind, stand: 'tripod' }); pose(inst, 1, { air: 0, flame: 1 }); const fire = meshes(inst).find(o => o.name === 'flame'), top = new THREE.Box3().setFromObject(fire).max.y; assert.ok(top < (SIZE.gauzes[kind] - 0.7) / 100 && top > (SIZE.gauzes[kind] - 2) / 100, kind + top);
    pose(inst, 1, { air: 1, flame: 0 }); assert.ok(!fire.visible);
  }
  // how far the hole in the collar is turned away from the hole in the tube, in mm round the tube: none when open, more than both radii when shut
  const inst = build('flame_burner', {}), tube = meshes(inst).find(o => o.name === 'tube'), sleeve = meshes(inst).find(o => o.name === 'collar').parent, off = air => { pose(inst, 0, { air, flame: 1 }); return Math.abs(sleeve.rotation.y - tube.rotation.y) * 9; };
  assert.ok(off(1) < 1e-9 && off(0) > 8.2 && off(0.5) > off(0.8));
});

// The drawn rays, read back from the meshes into mirror lengths (mm from the middle of the mirror).
function drawn(inst) {
  const head = meshes(inst).find(o => o.name === 'silver').parent, back = head.matrixWorld.clone().invert(), end = (o, y) => new THREE.Vector3(0, y, 0).applyMatrix4(o.matrixWorld).applyMatrix4(back);
  const of = name => meshes(inst).filter(o => o.name === name && o.visible).map(o => ({ a: end(o, -0.5), b: end(o, 0.5) })); return { head, ins: of('ray in'), outs: of('ray out') };
}
const dir = r => r.b.clone().sub(r.a).normalize(), deg = r => r * 180 / Math.PI;

test('mirror: every drawn ray obeys the law of reflection at the drawn surface', () => {
  const ray = new THREE.Raycaster();
  for (const kind of ['plane', 'concave', 'convex']) for (const progress of [0.8, 1]) for (const angle of kind === 'plane' ? [0, 12, 40, 70] : [40]) {
    const inst = build('mirror', { kind }); pose(inst, 1, { progress, angle }); const { head, ins, outs } = drawn(inst); assert.equal(ins.length, kind === 'plane' ? 1 : 6); assert.equal(outs.length, ins.length);
    ins.forEach((r, i) => {
      const out = outs[i], P = r.b, d = dir(r), e = dir(out); assert.ok(P.distanceTo(out.a) < 1e-4);
      // normal from the slope of x = -+ y^2 / 4f, by small steps
      const s = { plane: 0, concave: -1, convex: 1 }[kind], X = y => s * y * y / (4 * RAYS.f), k = (X(P.y + 1e-3) - X(P.y - 1e-3)) / 2e-3, n = new THREE.Vector3(-1, k, 0).normalize(); assert.ok(Math.abs(P.x - X(P.y)) < 1e-4);
      const want = d.clone().addScaledVector(n, -2 * d.dot(n)); assert.ok(e.distanceTo(want) < 1e-4, kind + i);
      const inA = deg(d.clone().negate().angleTo(n)), outA = deg(e.angleTo(n)); assert.ok(Math.abs(inA - outA) < 0.01); if (kind === 'plane') assert.ok(Math.abs(inA - angle) < 0.01);
      // the silver that is drawn lies there too, and faces that way
      const silver = head.children.find(o => o.name === 'silver'), at = r.a.clone().applyMatrix4(head.matrixWorld); ray.set(at, P.clone().applyMatrix4(head.matrixWorld).sub(at).normalize()); const hit = ray.intersectObject(silver)[0]; assert.ok(hit, kind);
      assert.ok(Math.abs(hit.point.distanceTo(at) * 100 - r.a.distanceTo(P)) < 0.15, kind + ' ' + (hit.point.distanceTo(at) * 100 - r.a.distanceTo(P)));
      const face = hit.face.normal.clone(); if (face.x > 0) face.negate(); assert.ok(deg(face.angleTo(n)) < 3, kind + deg(face.angleTo(n)));
    });
    if (kind === 'plane') continue;
    const F = new THREE.Vector3(kind === 'concave' ? -RAYS.f : RAYS.f, 0, 0);
    for (const o of outs) { const e = dir(o), to = F.clone().sub(o.a), along = to.dot(e); assert.ok(to.addScaledVector(e, -along).length() < 1e-3, 'misses the focus'); assert.ok(kind === 'concave' ? along > 0 : along < 0); }
    for (const d of meshes(inst).filter(o => o.name === 'virtual ray')) { const e = new THREE.Vector3(0, 1, 0).applyQuaternion(d.quaternion), to = F.clone().sub(d.position); assert.ok(to.addScaledVector(e, -to.dot(e)).length() < 1e-3); }
  }
});

test('mirror: rays arrive, reflect and travel on without a jump; in the concave one all reach the focus together; none touches the floor or the foot', () => {
  for (const kind of ['plane', 'concave', 'convex']) {
    const inst = build('mirror', { kind }), long = p => { pose(inst, 0, { progress: p, angle: 70 }); const { ins, outs } = drawn(inst), n = kind === 'plane' ? 1 : 6, L = r => r ? r.a.distanceTo(r.b) : 0; return Array.from({ length: n }, (_, i) => [L(ins[i]), L(outs[i])]); };
    assert.ok(long(0).every(([a, b]) => a + b === 0)); let was = null;
    for (let i = 0; i <= 200; i++) { pose(inst, 0, { progress: i / 200, angle: 70 }); const { ins, outs } = drawn(inst), head = ins.reduce((s, r) => s + r.a.distanceTo(r.b), 0) + outs.reduce((s, r) => s + r.a.distanceTo(r.b), 0); if (was !== null) assert.ok(head - was >= -1e-6 && head - was < 12, `${kind} ${i} ${head - was}`); was = head; }
    assert.ok(drawn(inst).outs.every(r => Math.min(r.a.y, r.b.y) + RAYS.h > 14));
    if (kind === 'concave') { const total = RAYS.start + RAYS.f + RAYS.after; pose(inst, 0, { progress: (RAYS.start + RAYS.f) / total }); for (const r of drawn(inst).outs) assert.ok(r.b.distanceTo(new THREE.Vector3(-RAYS.f, 0, 0)) < 1e-3); }
  }
});

test('convex mirror: the dashed lines grow smoothly, with the last dash cut off, up to their full length', () => {
  const inst = build('mirror', { kind: 'convex' }), rays = meshes(inst).filter(o => o.name === 'virtual ray'); assert.equal(rays.length, 6);
  // drawn length without the gaps, and the place of the end
  const drawnTo = o => { if (!o.visible) return [0, 0]; const p = o.geometry.attributes.position, idx = o.geometry.index.array, ys = new Map(); for (let i = 0, n = Math.min(o.geometry.drawRange.count, idx.length); i < n; i++) { const d = Math.floor(idx[i] / (p.count / Math.ceil((o.userData.len - 3) / 8))), y = p.getY(idx[i]), r = ys.get(d) || [y, y]; ys.set(d, [Math.min(r[0], y), Math.max(r[1], y)]); } const l = [...ys.values()]; return [l.reduce((s, [a, b]) => s + b - a, 0), Math.max(...l.map(r => r[1]))]; };
  let was = rays.map(() => 0);
  for (let i = 0; i <= 1000; i++) { pose(inst, 0, { progress: i / 1000 }); was = rays.map((o, k) => { const [l] = drawnTo(o); assert.ok(l >= was[k] - 1e-4 && l - was[k] < 0.7, `ray ${k} from ${was[k]} to ${l} at ${i / 1000}`); return l; }); }
  // the pattern may end in a gap, which is 3 long
  for (const o of rays) { const rest = o.userData.len - 2.5 - drawnTo(o)[1]; assert.ok(rest > -1e-3 && rest < 3.01, `full length, ${rest} missing`); }
  inst.dispose();
});

test('colour and glow reach only the main part; dispose frees all; ownColor is a colour', () => {
  const main = { bunsen: /^base$/, spirit_lamp: /^liquid/, candle: /^wax$/ };
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = type + JSON.stringify(extra); assert.match(catalog.props[type].meta.ownColor(extra), /^#[0-9a-f]{6}$/);
    const ok = type === 'mirror' ? extra.rays ? /^(ray|arrow|spot|halo)/ : /^frame$/ : main[extra.kind]; pose(inst, 1, {});
    const all = meshes(inst), col = o => (o.material.color ?? o.material.uniforms.uColor?.value)?.getHex(), was = all.map(col); inst.setColor(0x123456); inst.setGlow(0); pose(inst, 1, {});
    const changed = all.filter((o, i) => col(o) !== was[i]); assert.ok(changed.length && changed.every(o => ok.test(o.name)), name + changed.map(o => o.name));
    const calm = JSON.stringify(picture(inst)), light = () => all.map(o => [o.material.emissiveIntensity, o.material.emissive?.getHex(), o.material.uniforms?.uStrength?.value]); const dim = JSON.stringify(light());
    inst.setGlow(1); pose(inst, 1, {}); assert.notEqual(JSON.stringify(light()) + JSON.stringify(picture(inst)), dim + calm, name); inst.setColor(0x123456); inst.setGlow(0); pose(inst, 1, {}); assert.equal(JSON.stringify(picture(inst)), calm, name);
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
