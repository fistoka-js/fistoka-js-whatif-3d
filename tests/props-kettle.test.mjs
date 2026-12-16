// kettle: builds for every kind and extreme, triangle limit, bounds, steam and heat change the picture smoothly as pure functions of t, writer text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as kettle from '../kit/props/kettle.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const { meta } = kettle;
const build = extra => kettle.build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh || o.isSprite) l.push(o); }); return l; };
const pose = (inst, t, p) => { inst.update(t, { params: p }); inst.object.updateMatrixWorld(true); };
const points = (inst, only) => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) if (o.visible && (only === undefined || !!o.isSprite === only)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const picture = inst => meshes(inst).flatMap(o => [o.visible ? 1 : 0, o.material.opacity, o.material.emissiveIntensity ?? 0, ...(o.material.emissive ? o.material.emissive.toArray() : []), ...o.material.color.toArray(), ...o.position.toArray(), ...o.scale.toArray()]);
const tris = inst => meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
const EXT = [0, 0.5, 1].flatMap(steam => [0, 1].map(heat => ({ steam, heat })));

test('every kind and extreme: finite, under 15000 triangles, everything (steam included) inside its box, on the floor', () => {
  for (const kind of meta.params.kind.values) {
    const inst = build({ kind }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3();
    assert.ok(tris(inst) <= 15000, `${kind}: ${tris(inst)} triangles`);
    for (const p of EXT) for (const t of [0, 1.7, 6.2, 11.9]) {
      pose(inst, t, p); const all = points(inst); assert.ok(all.length && all.every(Number.isFinite), `${kind}: not a number`);
      const solid = points(inst);
      for (let i = 0; i < solid.length; i += 3) assert.ok(box.containsPoint(v.set(solid[i], solid[i + 1], solid[i + 2])), `${kind}: leaves its box`);
    }
    assert.ok(Math.abs(box.min.y) < 0.002, `${kind}: floor ${box.min.y}`);
    const ground = measure(build({ kind }));   // the box ends right above the kettle's steam: reach is used, not a loose guess
    assert.ok(ground.max.y > 1.2 && ground.max.y < 2, `${kind}: box top ${ground.max.y}`);
    inst.dispose();
  }
});

test('steam 0 hides all puffs; steam grows height and opacity; stays near the spout; same after a jump', () => {
  for (const kind of meta.params.kind.values) {
    const inst = build({ kind }), puffs = meshes(inst).filter(o => o.isSprite);
    assert.ok(puffs.length >= 5);
    pose(inst, 3, { steam: 0, heat: 0.5 }); assert.ok(puffs.every(p => !p.visible || p.material.opacity === 0), `${kind}: puffs at steam 0`);
    const top = s => { pose(inst, 3, { steam: s, heat: 0.5 }); return Math.max(...puffs.map(p => p.position.y)); };
    assert.ok(top(0.25) < top(0.6) && top(0.6) < top(1), `${kind}: steam height not growing`);
    pose(inst, 3, { steam: 1, heat: 1 }); assert.ok(puffs.some(p => p.material.opacity > 0.3), `${kind}: steam faint`);
    assert.ok(puffs.every(p => p.position.y < 2.5 && Math.abs(p.position.x) < 1.2), `${kind}: puff strays`);
    pose(inst, 3.3, { steam: 0.7, heat: 0.3 }); const there = picture(inst); pose(inst, 9.1, { steam: 0.1, heat: 1 }); pose(inst, 3.3, { steam: 0.7, heat: 0.3 });
    assert.deepEqual(picture(inst), there, `${kind}: not the same after a jump`);
    inst.dispose();
  }
});

test('animation is smooth: small steps in t, steam or heat move every part only a little', () => {
  for (const kind of meta.params.kind.values) {
    const inst = build({ kind });
    const jump = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
    // A puff that wraps from the top back to the spout is invisible there (opacity 0), so only compare meshes that are seen in both frames.
    const snap = () => meshes(inst).map(o => [o.isSprite ? o.material.opacity : 1, ...o.position.toArray(), ...o.scale.toArray()]);
    const step = (a, b) => { let m = 0; a.forEach((x, i) => { if (x[0] > 0.02 && b[i][0] > 0.02) for (let j = 1; j < 7; j++) m = Math.max(m, Math.abs(x[j] - b[i][j])); }); return m; };
    let prev = null; for (let i = 0; i <= 240; i++) { pose(inst, 2 + i / 60, { steam: 0.6, heat: 0.6 }); const c = snap(); if (prev) assert.ok(step(prev, c) < 0.03, `${kind}: t step ${i} jumps ${step(prev, c)}`); prev = c; }
    prev = null; for (let i = 1; i <= 100; i++) { pose(inst, 4, { steam: i / 100, heat: i / 100 }); const c = picture(inst); if (prev) assert.ok(jump(prev, c) < 0.1, `${kind}: param step ${i} jumps`); prev = c; }
    inst.dispose();
  }
});

test('heat changes the ring or base light; steam and heat change the picture', () => {
  for (const kind of meta.params.kind.values) {
    const inst = build({ kind }); pose(inst, 1, { steam: 0.5, heat: 0 }); const cold = picture(inst), coldPts = points(inst);
    pose(inst, 1, { steam: 0.5, heat: 1 }); assert.notDeepEqual(picture(inst), cold, `${kind}: heat does nothing`);
    pose(inst, 1, { steam: 1, heat: 0 }); assert.notDeepEqual(points(inst), coldPts, `${kind}: steam does nothing`);
    inst.dispose();
  }
});

test('writer text: short summary, enum docs, animatable ranges, notes admit what is missing', () => {
  assert.ok(meta.summary.length < 110 && /steam/i.test(meta.summary));
  assert.deepEqual(meta.params.kind.values, Object.keys(kettle.KINDS));
  assert.ok(meta.params.kind.doc.includes('stovetop') && meta.params.kind.doc.includes('electric'));
  for (const a of Object.values(meta.animatable)) assert.ok(a.default >= a.min && a.default <= a.max && a.doc);
  assert.match(meta.notes, /no water level/);
  assert.equal(meta.name, 'kettle');
});
