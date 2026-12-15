// bridge: size, triangles, sag order (beam > suspension > arch), flat when empty, tension/compression colours, jumps in time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const KINDS = ['beam', 'arch', 'suspension'];
const build = kind => catalog.props.bridge.build({ kind, color: '#cfd5dd' },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const pose = (inst, t, load) => { inst.update(t, { params: { load } }); inst.object.updateMatrixWorld(true); };
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const midY = inst => inst.object.getObjectByName('deck12').getWorldPosition(new THREE.Vector3()).y;
const colours = inst => meshes(inst).map(o => o.material.userData.tint && o.material).filter(Boolean).filter((m, i, a) => a.indexOf(m) === i);

test('every kind: at most 15000 triangles, finite, inside its box at every load and time, same after a jump', () => {
  for (const kind of KINDS) {
    const inst = build(kind), box = measure(inst).clone().expandByScalar(1e-3), got = new THREE.Box3(), v = new THREE.Vector3();
    const tris = meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
    assert.ok(tris <= 15000, `${kind}: ${tris} triangles`);
    for (let k = 0; k <= 40; k++) {
      pose(inst, k * 0.83, (k % 5) / 4);
      for (const o of meshes(inst)) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z), `${kind}: not a number`); got.expandByPoint(v); } }
    }
    assert.ok(box.containsBox(got), `${kind}: leaves its box ${JSON.stringify(got)} vs ${JSON.stringify(box)}`);
    assert.ok(Math.abs(box.min.y) < 0.01, `${kind}: stands on the floor`);
    pose(inst, 3.3, 0.62); const a = midY(inst); pose(inst, 59.1, 0.2); pose(inst, 3.3, 0.62);
    assert.equal(midY(inst), a, `${kind}: not the same after a jump`);
    inst.dispose();
  }
});

test('empty bridge is flat; with load the deck sags: beam most, suspension less, arch least', () => {
  const drop = {};
  for (const kind of KINDS) {
    const inst = build(kind); pose(inst, 1, 0); const flat = midY(inst); pose(inst, 1, 1); drop[kind] = flat - midY(inst);
    const first = inst.object.getObjectByName('deck0'), last = inst.object.getObjectByName('deck24'); pose(inst, 1, 0);
    assert.ok(Math.abs(first.position.y - last.position.y) < 1e-9 && Math.abs(first.rotation.z) < 1e-9, `${kind}: flat when empty`);
    pose(inst, 1, 1); assert.ok(Math.abs(first.position.y - 0.5) < 0.01, `${kind}: deck ends stay on the banks`);
    pose(inst, 1, 0.5); assert.ok(Math.abs((flat - midY(inst)) / drop[kind] - 0.5) < 1e-9, `${kind}: sag grows with load`);
  }
  assert.ok(drop.arch > 0.005 && drop.beam > drop.suspension && drop.suspension > drop.arch, JSON.stringify(drop));
});

test('compression members go blue, tension members go orange, as the load grows', () => {
  for (const kind of KINDS) {
    const inst = build(kind); pose(inst, 1, 0); const cold = colours(inst).map(m => m.color.getHex());
    pose(inst, 1, 1);
    const hot = colours(inst); assert.ok(hot.length >= 1, kind);
    for (const m of hot) { const c = m.color, t = m.userData.tint; assert.notEqual(c.getHex(), cold[hot.indexOf(m)], `${kind}: no change`); assert.ok(m.emissiveIntensity > 0.3, kind); assert.ok(Math.abs(c.r - t.r) < Math.abs(0xcf / 255 - t.r), `${kind}: moves toward its tint`); }
    const blue = hot.filter(m => m.userData.tint.getHex() === 0x2f7dff).length, orange = hot.filter(m => m.userData.tint.getHex() === 0xff6a1f).length;
    if (kind === 'beam') assert.ok(blue && orange, 'beam has both a squeezed and a stretched flange');
    if (kind === 'arch') assert.ok(blue && !orange, 'arch is only in compression');
    if (kind === 'suspension') assert.ok(orange, 'cables are in tension');
    inst.dispose();
  }
});
