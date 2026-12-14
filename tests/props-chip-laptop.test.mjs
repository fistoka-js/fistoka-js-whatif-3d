// Tests of the computer_chip and laptop props: size, bounds, time jumps, smooth changes, layer order, lid never through the keyboard, transistor gate, colour, glow, dispose, shader keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { SIZE } from '../kit/props/laptop.js';

const VARIANTS = [
  ['computer_chip', { kind: 'processor', contacts: 'pads' }], ['computer_chip', { kind: 'processor', contacts: 'pins', board: true }], ['computer_chip', { kind: 'dip' }], ['computer_chip', { kind: 'dip', board: true }],
  ['computer_chip', { kind: 'quad' }], ['computer_chip', { kind: 'quad', board: true }], ['computer_chip', { kind: 'die' }], ['computer_chip', { kind: 'wafer' }], ['computer_chip', { kind: 'transistor' }],
  ['laptop', { screen: 'desktop' }], ['laptop', { screen: 'code', finish: 'dark' }], ['laptop', { screen: 'chart', cutaway: true }], ['laptop', { screen: 'video_call' }], ['laptop', { screen: 'off', finish: 'dark', cutaway: true }],
];
const build = (type, extra) => { const { meta, build } = catalog.props[type]; return build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() }); };
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const pose = (inst, t, params) => { inst.update(t, { params, opacity: 1 }); inst.object.updateMatrixWorld(true); };
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const picture = inst => { const out = []; inst.object.traverse(o => { out.push(+shown(o)); if (!shown(o)) return; out.push(...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()); const m = o.material; if (!m) return; if (m.color) out.push(m.opacity, ...m.color.toArray(), m.emissiveIntensity ?? 0); for (const u of Object.values(m.uniforms || {})) if (typeof u.value === 'number') out.push(u.value); if (o.isMesh) out.push(o.geometry.drawRange.count, ...o.geometry.attributes.position.array.slice(0, 120)); }); return out; };
// Every state of the animatable params, at several times.
const states = type => { const out = []; for (let i = 0; i <= 8; i++) for (const k of [0, 0.31, 0.66, 1]) out.push([i * 1.37, type === 'laptop' ? { open: i / 8 } : { layers: i / 8, activity: k, gate: k }]); return out; };

test('finite, at most 15000 triangles, on the floor, inside the bounds in every state, same picture after a time jump', () => {
  const v = new THREE.Vector3();
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = type + JSON.stringify(extra), box = measure(inst).expandByScalar(0.004); assert.ok(Math.abs(inst.bounds.min.y) < 1e-6, name);
    let low = 1;
    for (const [t, p] of states(type)) {
      pose(inst, t, p); assert.ok(countTriangles(inst.object) <= 15000, name + countTriangles(inst.object));
      for (const o of meshes(inst)) if (shown(o)) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${name} ${o.name} ${JSON.stringify(p)} ${v.toArray()}`); low = Math.min(low, v.y); } }
    }
    assert.ok(Math.abs(low) < 0.009, name + low);
    const [t, p] = states(type)[14], [t2, p2] = states(type)[29]; pose(inst, t, p); const was = picture(inst); pose(inst, t2 + 40, p2); pose(inst, t, p); assert.deepEqual(picture(inst), was, name);
  }
});

// The engine's order each frame (stage.js poseProps): setOpacity, setColor, setGlow, update. update must not undo the fade. Covers all six props of this batch.
test('fade: every material, glow and additive part of the six props follows setOpacity through update', () => {
  const more = [...['straight', 'narrowing', 'elbow', 'pressure'].map(kind => ['pipe_flow', { kind }]), ...['wisp', 'jet', 'tower', 'geyser'].map(kind => ['steam_plume', { kind }]),
    ...['box', 'driver', 'cutaway'].map(kind => ['sound_wave_speaker', { kind }]), ['tuning_fork', {}], ['tuning_fork', { mount: 'box', waves: true }]];
  for (const [type, extra] of [...VARIANTS, ...more]) {
    const inst = build(type, extra), name = type + JSON.stringify(extra), anim = Object.keys(catalog.props[type].meta.animatable);
    const frame = (k, v) => { mat.setOpacity(inst.object, k); (inst.setColor || (h => mat.setColor(inst.object, h)))(0x3366cc); (inst.setGlow || (g => mat.setGlow(inst.object, g)))(1); inst.update(1.3, { params: Object.fromEntries(anim.map(a => [a, v])), opacity: k });
      const out = new Map(); inst.object.traverse(o => { if (o.material) out.set(o.material, o.material.uniforms ? o.material.uniforms.uOpacity.value : o.material.opacity); }); return out; };
    inst.object.traverse(o => { if (o.material?.fragmentShader) assert.match(o.material.fragmentShader, /gl_FragColor = [^;]*uOpacity/, name + o.name + ' uses uOpacity'); });
    for (const v of [1, 0.6, 0]) { const full = frame(1, v); for (const k of [0.5, 0, 1]) for (const [m, a] of frame(k, v)) { assert.ok(Math.abs(a - k * full.get(m)) < 1e-9, `${name} ${m.type} at fade ${k}, value ${v}: ${a}, full ${full.get(m)}`); if (k < 1 && full.get(m) > 0) assert.ok(m.transparent, name); } }
  }
});

test('no jumps: a tiny step of any animatable value changes the picture only a little', () => {
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = type + JSON.stringify(extra);
    for (const key of Object.keys(catalog.props[type].meta.animatable)) for (let i = 0; i < 300; i += 3) {
      pose(inst, 2.2, { [key]: i / 300 }); const a = picture(inst); pose(inst, 2.2, { [key]: (i + 1) / 300 }); const b = picture(inst);
      assert.equal(a.length, b.length, name + key); let worst = 0; for (let n = 0; n < a.length; n++) if (a[n] !== b[n]) worst = Math.max(worst, Math.abs(a[n] - b[n])); assert.ok(worst < 0.05, `${name} ${key} ${i} ${worst}`);
    }
  }
});

test('laptop: the lid turns about the hinge and never passes through the keyboard or the base; the screen stays on the glass', () => {
  const keysTop = SIZE.deck + 0.012, v = new THREE.Vector3();
  for (const extra of [{ screen: 'desktop' }, { screen: 'code', finish: 'dark' }, { screen: 'chart' }, { screen: 'video_call' }]) {
    const inst = build('laptop', extra), lid = inst.object.children[1], name = JSON.stringify(extra);
    for (let n = 0; n <= 40; n++) {
      pose(inst, 0, { open: n / 40 });
      lid.traverse(o => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
        if (Math.abs(v.x) < SIZE.w / 2 && v.z > SIZE.hingeZ + 0.06 && v.z < SIZE.d / 2) assert.ok(v.y >= keysTop - 1e-4, `${name} ${n} ${o.name} ${v.toArray()}`);   // over the keyboard: above the key tops
        assert.ok(v.y >= SIZE.deck - 0.02 - 1e-4 || v.z < SIZE.hingeZ + 0.06, `${name} ${n} ${o.name} below ${v.toArray()}`);
        if (o.name === 'screen') assert.ok(Math.abs(o.geometry.attributes.position.getX(i)) <= 0.7301 && Math.abs(o.geometry.attributes.position.getY(i)) <= 0.4401, name + 'screen'); } });
    }
    pose(inst, 0, { open: 0 }); const hull = () => { const b = new THREE.Box3(); lid.traverse(o => { if (o.isMesh) b.union(new THREE.Box3().setFromObject(o)); }); return b; }, closed = hull(); assert.ok(closed.max.y < SIZE.deck + 0.075 && closed.min.y > SIZE.deck, name + 'closed lid lies on the base ' + closed.min.y + ' ' + closed.max.y);
    pose(inst, 0, { open: 1 }); const open = hull(); assert.ok(open.max.y > 1 && open.max.y < 1.25, name + 'open height ' + open.max.y);
  }
});

test('laptop: separate keys, touchpad, ports; the inside view has battery, board, fan and memory in the right order', () => {
  const names = inst => new Set(meshes(inst).map(o => o.name)), a = names(build('laptop', {})), b = names(build('laptop', { cutaway: true }));
  for (const n of ['keys', 'touchpad', 'port', 'hinge', 'screen', 'body_deck']) assert.ok(a.has(n), n);
  for (const n of ['battery', 'board', 'fan_blades', 'ram_module', 'ssd', 'cpu', 'heat_pipe']) { assert.ok(b.has(n), n); assert.ok(!a.has(n), n + ' hidden when whole'); }
  assert.ok(!b.has('keys') && !b.has('body_deck'));
  const inst = build('laptop', { cutaway: true }); pose(inst, 0, { open: 1 }); const box = n => new THREE.Box3().setFromObject(meshes(inst).find(o => o.name === n)), bat = box('battery'), brd = box('board'), fan = box('fan_blades'), r = box('ram_module');
  assert.ok(bat.min.z > brd.max.z - 0.05, 'battery in front of the board'); assert.ok(fan.min.x >= brd.min.x && fan.max.x < 0, 'fan at the back left'); assert.ok(r.min.y >= brd.max.y - 1e-3, 'memory above the board'); assert.ok(r.max.y < SIZE.deck - 0.012, 'inside the shell');
  const rotor = meshes(inst).find(o => o.name === 'fan_blades').parent, a0 = rotor.rotation.y; pose(inst, 0.5, { open: 1 }); assert.notEqual(rotor.rotation.y, a0, 'fan turns');
  // The fan (housing, duct, blades, hub) touches none of its neighbours at any angle.
  const near = meshes(inst).filter(o => /^(ssd|battery|ram|cpu|cooler_bar|heat_pipe|fins|chip_small|speaker)/.test(o.name)), solid = o => new THREE.Box3().setFromObject(o, true), boxes = near.map(solid);
  for (let i = 0; i < 24; i++) { rotor.rotation.y = i / 24 * 2 * Math.PI; inst.object.updateMatrixWorld(true); for (const f of meshes(inst).filter(o => o.name.startsWith('fan_'))) { const b = solid(f); near.forEach((o, j) => assert.ok(!b.intersectsBox(boxes[j]), `${f.name} in ${o.name}`)); assert.ok(b.min.x > -SIZE.w / 2 + 0.02 && b.min.z > -SIZE.d / 2 + 0.02 && b.max.y < SIZE.deck, 'inside the case walls'); } }
  // Every keyboard row ends at the same place left and right.
  const keys = meshes(build('laptop', {})).find(o => o.name === 'keys').geometry.attributes.position, rows = {}; for (let i = 0; i < keys.count; i++) { const n = Math.round((keys.getZ(i) + 0.435) / 0.095), q = rows[n] ??= [9, -9]; q[0] = Math.min(q[0], keys.getX(i)); q[1] = Math.max(q[1], keys.getX(i)); }
  assert.equal(Object.keys(rows).length, 6); for (const q of Object.values(rows)) assert.ok(Math.abs(q[0] + q[1]) < 1e-6 && Math.abs(q[1] - rows[0][1]) < 1e-6, `row from ${q[0]} to ${q[1]}`);
});

test('wafer: the notch is small (narrower than 8 mm at 150 mm = 1 unit), on body and face', () => {
  const inst = build('computer_chip', { kind: 'wafer' });
  for (const name of ['wafer_body', 'wafer']) { const p = meshes(inst).find(o => o.name === name).geometry.attributes.position; let R = 0, left = -9, right = 9; for (let i = 0; i < p.count; i++) R = Math.max(R, Math.hypot(p.getX(i), p.getY(i)));
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0 && Math.hypot(p.getX(i), p.getY(i)) > R - 1e-5) { const x = p.getX(i); if (x < 0) left = Math.max(left, x); else right = Math.min(right, x); }
    assert.ok((right - left) * 150 < 8 && right > 0.01, `${name} notch ${(right - left) * 150} mm`); }
});

test('laptop: every screen triangle faces the viewer (counter-clockwise, the screen material is single-sided)', () => {
  for (const screen of ['desktop', 'code', 'chart', 'video_call', 'off']) {
    const o = meshes(build('laptop', { screen })).find(m => m.name === 'screen' || m.name === 'screen_off'), p = o.geometry.attributes.position; let n = 0;
    for (let i = 0; i < p.count; i += 3) {
      const area = (p.getX(i + 1) - p.getX(i)) * (p.getY(i + 2) - p.getY(i)) - (p.getY(i + 1) - p.getY(i)) * (p.getX(i + 2) - p.getX(i));
      if (Math.abs(area) > 1e-12) { n++; assert.ok(area > 0, `${screen}: triangle ${i / 3} is clockwise`); }
    }
    assert.ok(n > 0, screen + ' has triangles');
  }
});

test('chip layers: pulled apart in the right order, never through each other; black chip top lifts off die and wires', () => {
  const order = n => meshes(inst).find(o => o.name === n), top = n => new THREE.Box3().setFromObject(order(n)), box = top;
  let inst = build('computer_chip', { kind: 'processor', contacts: 'pads' });
  for (const L of [0, 0.5, 1]) { pose(inst, 0, { layers: L, activity: 1 }); const seq = ['contact_pads', 'substrate', 'die_body', 'thermal_paste', 'lid'].map(box);
    for (let i = 1; i < seq.length; i++) assert.ok(seq[i].min.y >= seq[i - 1].min.y - 1e-6 && seq[i].max.y > seq[i - 1].max.y, `L${L} layer ${i}`);
    if (L === 1) for (let i = 1; i < seq.length; i++) assert.ok(seq[i].min.y >= seq[i - 1].max.y - 1e-6, `separated ${i}`);
    if (L === 0) { const sub = box('substrate'), die = box('die_body'), lid = box('lid'); assert.ok(die.min.y >= sub.max.y - 1e-6 && lid.min.y >= die.max.y, 'assembled: die under the lid, on the substrate'); } }
  inst = build('computer_chip', { kind: 'processor', contacts: 'pins' }); pose(inst, 0, { layers: 1 }); assert.ok(box('pins').max.y <= box('substrate').min.y + 1e-6, 'pins under the substrate');
  for (const kind of ['dip', 'quad']) { inst = build('computer_chip', { kind }); pose(inst, 0, { layers: 0 }); assert.ok(box('body_top').min.y < box('die').max.y + 0.05, kind + ' closed: top half sits on the die level');
    pose(inst, 0, { layers: 1 }); assert.ok(box('body_top').min.y > box('bond_wires').max.y && box('body_top').min.y > box('die').max.y, kind + ' top lifted clear of die and wires'); assert.ok(box('leadframe').min.y < 0.02, kind + ' legs reach the floor'); }
});

test('transistor: current flows only while the gate is on; activity 0 is dark', () => {
  const inst = build('computer_chip', { kind: 'transistor' }), el = meshes(inst).filter(o => o.name === 'electron'), ch = meshes(inst).find(o => o.name === 'channel');
  pose(inst, 1, { gate: 0 }); const wait = meshes(inst).filter(o => o.name === 'electron_wait'); assert.ok(el.length >= 10 && el.every(o => o.scale.x < 0.001) && ch.material.opacity === 0 && wait.length >= 6 && wait.every(o => o.scale.x === 1), 'gate off: no channel, electrons wait in source and drain');
  pose(inst, 1, { gate: 1 }); assert.ok(el.filter(o => o.scale.x > 0.99).length >= el.length - 3 && ch.material.opacity > 0.8 && wait.every(o => o.scale.x < 0.001), 'gate on: channel and carriers, none waiting');
  const x0 = el.map(o => o.position.x); pose(inst, 1.4, { gate: 1 }); assert.ok(el.some((o, i) => Math.abs(o.position.x - x0[i]) > 0.02), 'carriers move');
  assert.ok(el.every(o => o.position.y >= 0.39 && o.position.y <= 0.73), 'carriers stay on the path'); const run = el.filter(o => Math.abs(o.position.y - 0.437) < 0.02).map(o => o.position.x).sort((a, b) => a - b); assert.ok(run.length >= 2 && run.every(x => x > -0.41 && x < 0.41), 'channel carriers only between source and drain'); const gaps = run.slice(1).map((x, i) => x - run[i]); assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.1, 'evenly spaced');
  const dies = ['die', 'wafer'].map(kind => build('computer_chip', { kind })); for (const d of dies) { pose(d, 1, { activity: 0 }); const a = picture(d); pose(d, 3, { activity: 0 }); assert.deepEqual(picture(d).filter(x => x !== 1 && x !== 3), a.filter(x => x !== 1 && x !== 3), 'activity 0: the same at any time'); }
});

test('colour and glow reach only the main part; dispose frees all; ownColor is a colour', () => {
  const main = { processor: /^substrate$/, dip: /^body_/, quad: /^body_/, die: /^die(_body)?$/, wafer: /^wafer(_body)?$/, transistor: /^substrate$/ };
  for (const [type, extra] of VARIANTS) {
    const inst = build(type, extra), name = type + JSON.stringify(extra); assert.match(catalog.props[type].meta.ownColor(extra), /^#[0-9a-f]{6}$/);
    const ok = type === 'laptop' ? /^body_/ : main[extra.kind]; pose(inst, 1, {});
    const all = meshes(inst), col = o => (o.material.color ?? o.material.uniforms.uColor?.value)?.getHex(), was = all.map(col); inst.setColor(0x123456); inst.setGlow(0); pose(inst, 1, {});
    const changed = all.filter((o, i) => col(o) !== was[i]); assert.ok(changed.length && changed.every(o => ok.test(o.name)), name + changed.map(o => o.name));
    const calm = JSON.stringify(picture(inst)), light = () => all.map(o => [o.material.emissiveIntensity, o.material.emissive?.getHex()]); const dim = JSON.stringify(light());
    inst.setGlow(1); pose(inst, 1, {}); assert.notEqual(JSON.stringify(light()) + JSON.stringify(picture(inst)), dim + calm, name); inst.setColor(0x123456); inst.setGlow(0); pose(inst, 1, {}); assert.equal(JSON.stringify(picture(inst)), calm, name);
    const things = new Set(); inst.object.traverse(o => { if (o.isMesh) things.add(o.geometry); if (o.material) things.add(o.material); }); let freed = 0; things.forEach(x => x.addEventListener('dispose', () => freed++)); inst.dispose(); assert.equal(freed, things.size, name);
  }
});

test('one shader text per cache key', () => {
  const seen = new Map();
  for (const [type, extra] of VARIANTS) for (const { material: m } of meshes(build(type, extra))) {
    if (m.isShaderMaterial || m.isMeshBasicMaterial) continue;
    const base = m.isMeshPhysicalMaterial ? THREE.ShaderLib.physical : THREE.ShaderLib.standard, s = { uniforms: {}, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader }; m.onBeforeCompile(s);
    const key = m.type + m.customProgramCacheKey(), text = s.vertexShader + s.fragmentShader; assert.equal(seen.get(key) ?? text, text, key); seen.set(key, text);
  }
});
