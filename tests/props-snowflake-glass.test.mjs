// snowflake and glass_of_water: size limits, inside the box, no jumps, six-fold symmetry, growth, floating ice, drops, draw order, colour, dispose.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import { countTriangles } from '../kit/engine/tris.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { SPEC, CUBES } from '../kit/props/glass_of_water.js';
import { cavity } from '../kit/props/lib/labGlass.js';

const build = (type, extra) => catalog.props[type].build({ ...Object.fromEntries(Object.entries(catalog.props[type].meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const out = []; inst.object.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const FLAKES = catalog.props.snowflake.meta.params.kind.values, GLASSES = catalog.props.glass_of_water.meta.params.kind.values;
const flake = (inst, t, growth, flutter) => { inst.update(t, { params: { growth, flutter } }); inst.object.updateMatrixWorld(true); };
const glass = (inst, t, fill, condensation) => { inst.update(t, { params: { fill, condensation } }); inst.object.updateMatrixWorld(true); };
// every corner of every crystal part, in the prop's own space
const corners = inst => {
  const m = meshes(inst)[0], P = m.geometry.attributes.position, M = new THREE.Matrix4(), out = [];
  for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.premultiply(m.matrixWorld); for (let k = 0; k < P.count; k++) out.push(new THREE.Vector3().fromBufferAttribute(P, k).applyMatrix4(M)); }
  return out;
};
const points = o => { const p = o.geometry.attributes.position, out = []; for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); return out; };

test('snowflake: finite, at most 15000 triangles, inside its box at every growth, sway and time; same after a jump', () => {
  for (const kind of FLAKES) {
    const inst = build('snowflake', { kind }), box = measure(inst).clone().expandByScalar(1e-4);
    for (const g of [0, 0.3, 0.7, 1]) for (const f of [0, 0.5, 1]) for (const t of [0, 1.7, 4.4, 9.9]) {
      flake(inst, t, g, f); assert.ok(countTriangles(inst.object) <= 15000, kind);
      for (const v of corners(inst)) assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${kind} g ${g} f ${f} t ${t}`);
    }
    flake(inst, 3.3, 0.6, 0.5); const a = corners(inst).map(v => v.toArray()); flake(inst, 40, 0.1, 1); flake(inst, 3.3, 0.6, 0.5);
    assert.deepEqual(corners(inst).map(v => v.toArray()), a, kind + ' after a jump');
    inst.dispose();
  }
});

test('snowflake: six-fold, grows from a small hexagon, more branches as it grows, no jumps', () => {
  for (const kind of ['stellar_dendrite', 'stellar_plate', 'sectored_plate', 'hex_plate']) {
    const inst = build('snowflake', { kind }); flake(inst, 0, 1, 0);
    const pts = corners(inst), turned = pts.map(v => v.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 3));
    const worst = Math.max(...turned.map(v => Math.min(...pts.map(w => w.distanceTo(v)))));
    assert.ok(worst < 0.03, `${kind} turned by 60 degrees is off by ${worst}`);
    const size = g => { flake(inst, 0, g, 0); return Math.max(...corners(inst).map(v => v.length())); };
    assert.ok(size(0) < 0.1 && size(1) > 0.45, `${kind} ${size(0)} to ${size(1)}`);
  }
  const d = build('snowflake', { kind: 'stellar_dendrite' }), n = g => { flake(d, 0, g, 0); return meshes(d)[0].count; };
  assert.ok(n(0) < n(0.5) && n(0.5) < n(1), 'side branches come in as the arms grow');
  let last = null;
  for (let i = 0; i <= 400; i++) { flake(d, 2 + i / 60, i / 400, 0.8); const r = Math.max(...corners(d).map(v => v.length())); if (last !== null) assert.ok(Math.abs(r - last) < 0.01, `jump at step ${i}`); last = r; }
});

test('glass: finite, at most 15000 triangles, inside its box, stands on the floor, same after a jump', () => {
  for (const kind of GLASSES) {
    const inst = build('glass_of_water', { kind }), box = measure(inst).clone().expandByScalar(1e-4);
    assert.ok(Math.abs(box.min.y) < 0.002, kind + ' stands on the floor');
    for (const fill of [0, 0.05, 0.5, 1]) for (const c of [0, 0.5, 1]) {
      glass(inst, 0.7 + fill * 9 + c, fill, c); assert.ok(countTriangles(inst.object) <= 15000, `${kind} ${countTriangles(inst.object)}`);
      for (const o of meshes(inst)) if (o.visible) for (const v of points(o)) assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `${kind} ${o.name} fill ${fill} dew ${c}`);
    }
    const pic = () => meshes(inst).flatMap(o => [o.visible, ...o.geometry.attributes.position.array, ...o.position.toArray(), ...o.rotation.toArray().slice(0, 3)]);
    glass(inst, 3.3, 0.6, 0.4); const a = pic(); glass(inst, 40, 0.1, 1); glass(inst, 3.3, 0.6, 0.4);
    assert.deepEqual(pic(), a, kind + ' after a jump');
    inst.dispose();
  }
});

test('glass: true size and volume; ice rests on the floor when low, floats 91.7 % under when high, lifts the level, stays in the glass', () => {
  const cav = cavity(SPEC.inner), brim = cav.volume(cav.top);
  assert.ok(brim > 250 * 1.1 && brim < 330, `brim ${brim} ml`);
  assert.ok(cav.top - cav.height(250) > 8 && cav.top - cav.height(250) < 16, '250 ml stands about 1 cm under the rim');
  const plain = build('glass_of_water', { kind: 'still' }), inst = build('glass_of_water', { kind: 'ice' }), top = i => { const p = points(meshes(i).find(o => o.name === 'liquid')); return p[p.length - 1].y * 100; };
  const ice = () => meshes(inst).filter(o => o.name === 'ice'), mid = m => { const y = points(m).map(v => v.y * 100); return (Math.min(...y) + Math.max(...y)) / 2; };
  assert.equal(ice().length, 3);
  glass(inst, 1, 0.08, 0); ice().forEach((m, i) => assert.ok(mid(m) - CUBES[i][0] / 2 < cav.floor + 4, 'low water: on the floor'));
  glass(inst, 1, 0.8, 0); glass(plain, 1, 0.8, 0); const level = top(inst);
  assert.ok(level > top(plain) + 2, `ice lifts the water: ${level} against ${top(plain)}`);
  ice().forEach((m, i) => { const under = (level - (mid(m) - CUBES[i][0] / 2)) / CUBES[i][0]; assert.ok(Math.abs(under - 0.917) < 0.03, `floats ${under} under`); });
  for (let k = 0; k < 30; k++) {
    glass(inst, k * 0.53, k / 29, 0);
    // no cube passes into another: no point of cube i inside cube j (its rounded corners make a small margin safe)
    ice().forEach((a, i) => ice().forEach((b, j) => { if (i === j) return; const inv = b.matrixWorld.clone().invert(), h = CUBES[j][0] / 2 - 0.6;
      for (const v of points(a)) { const q = v.clone().applyMatrix4(inv); assert.ok(!(Math.abs(q.x) < h && Math.abs(q.y) < h && Math.abs(q.z) < h), `cube ${i} inside cube ${j} at fill ${k / 29}`); } }));
    for (const m of ice()) for (const v of points(m)) { const p = v.clone().multiplyScalar(100); assert.ok(Math.hypot(p.x, p.z) < cav.r(p.y) - 0.1 && p.y > cav.floor && p.y < cav.top, `ice out of the glass at fill ${k / 29}`); }
  }
});

test('glass: drops only outside, beside the drink, growing with condensation; far set drawn before the glass, near set after', () => {
  const inst = build('glass_of_water', { kind: 'fizzy_ice' }), drops = meshes(inst).find(o => o.name === 'drops near');
  const area = () => { const p = drops.geometry.attributes.position.array; let s = 0; for (let i = 0; i < p.length; i += 12) s += Math.hypot(p[i] - p[i + 6], p[i + 1] - p[i + 7], p[i + 2] - p[i + 8]); return s; };
  glass(inst, 1, 0.6, 0); assert.ok(!drops.visible);
  glass(inst, 1, 0.6, 0.3); const a3 = area(); glass(inst, 1, 0.6, 1); const a10 = area(); assert.ok(a3 > 0 && a10 > a3 * 1.5, `${a3} ${a10}`);
  const level = Math.max(...points(meshes(inst).find(o => o.name === 'liquid')).map(v => v.y)) * 100;
  const p = drops.geometry.attributes.position, wall = y => 32.2 + (43 - 32.2) * (y - 3.2) / (87.4 - 3.2);
  for (let i = 0; i < p.count; i += 4) {
    const x = [0, 1, 2, 3].map(k => p.getX(i + k)), y = [0, 1, 2, 3].map(k => p.getY(i + k)), z = [0, 1, 2, 3].map(k => p.getZ(i + k));
    const r = Math.hypot(x[0] - x[2], y[0] - y[2], z[0] - z[2]); if (r < 1e-6) continue;
    const cy = (y[0] + y[2]) / 2; assert.ok(cy < level + 3.5, `drop at ${cy} above the level ${level}`);
    assert.ok(Math.hypot((x[0] + x[2]) / 2, (z[0] + z[2]) / 2) > wall(cy), 'drop outside the glass');
  }
  const see = meshes(inst).filter(o => o.material.transparent), order = [...see].sort((a, b) => a.id - b.id).map(o => o.name);
  assert.equal(new Set(see.map(o => o.geometry.boundingSphere.center.toArray().join())).size, 1, 'one depth');
  assert.ok(order.slice(0, 3).join() === 'mist far,drops far,glass far' && order.slice(-3).join() === 'glass near,mist near,drops near', order.join());
  const mist = meshes(inst).find(o => o.name === 'mist near').material.uniforms; assert.ok(Math.abs(mist.uTop.value - level - 2) < 3 && mist.uAmt.value === 1, 'mist up to the level');
  assert.ok(meshes(inst).filter(o => o.name === 'ice').every(o => !o.material.transparent && o.material.depthWrite), 'ice is solid: drawn first, hides what is behind it');
});

test('colour and glow reach only the drink (snowflake: its crystal); dispose frees all', () => {
  for (const [type, extra] of [...GLASSES.map(kind => ['glass_of_water', { kind }]), ...FLAKES.map(kind => ['snowflake', { kind }])]) {
    const inst = build(type, extra), all = meshes(inst).filter(o => o.material.color), was = all.map(o => o.material.color.getHex());
    if (type === 'glass_of_water') {
      glass(inst, 1, 0.6, 0.5); inst.setColor(0x123456); inst.setGlow(1); glass(inst, 1, 0.6, 0.5);
      const main = all.filter((o, i) => o.material.color.getHex() !== was[i]); assert.ok(main.length && main.every(o => /^liquid/.test(o.name)), main.map(o => o.name).join());
      inst.setGlow(0); assert.ok(all.every(o => !o.material.emissive || o.material.emissive.r === 0 || o.name === 'ice'));
    } else {
      assert.ok(all.every(o => o.material.userData.main), 'the crystal takes the colour and glow actions');
    }
    const things = new Set(meshes(inst).flatMap(o => [o.geometry, o.material])); let freed = 0; things.forEach(x => x.addEventListener('dispose', () => freed++));
    inst.dispose(); assert.equal(freed, things.size, type + JSON.stringify(extra));
  }
});
