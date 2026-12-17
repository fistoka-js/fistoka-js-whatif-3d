// sea_cutaway: finite, triangle limit, specks within SPREAD across and inside the framing box in height and depth, the open sea fills the frame side to side (no side wall), the same after a jump; salt = how many specks; evaporate lowers
// the water and every speck stays in it, between the sand and the surface (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { INSIDE } from '../tools/catalog.mjs';
import { SPECKS, SAND, D, LEVEL, AMP, BACK, FAN, N, SPREAD, HW0 } from '../kit/props/sea_cutaway.js';

const M = catalog.props.sea_cutaway;
const build = () => M.build(Object.fromEntries(Object.entries(M.meta.params).map(([k, p]) => [k, p.default])),
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const plain = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh && !o.isInstancedMesh) l.push(o); }); return l; };
const specks = inst => inst.object.children.find(o => o.isInstancedMesh);
const corners = inst => { const out = []; for (const o of plain(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const dots = inst => { const g = specks(inst), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(), out = [];
  for (let i = 0; i < g.count; i++) { g.getMatrixAt(i, m); m.decompose(p, q, s); if (s.x > 0) out.push([p.x, p.y, p.z, s.x]); } return g.visible ? out : []; };
const water = inst => plain(inst).find(o => Array.isArray(o.material));
const surface = inst => { const a = water(inst).geometry.attributes.position; let lo = Infinity, hi = -Infinity; for (let i = 0; i < (N + 1) * (N + 1); i++) { lo = Math.min(lo, a.getY(i)); hi = Math.max(hi, a.getY(i)); } return [lo, hi]; };

test('catalogue entry: name, short summary, notes, an INSIDE entry', () => {
  assert.equal(M.meta.name, 'sea_cutaway'); assert.ok(M.meta.summary.length < 140); assert.ok(M.meta.notes); assert.ok(INSIDE.sea_cutaway);
});

test('every pose: finite, at most 15000 triangles, specks within SPREAD across and inside the framing box in height and depth, the sea inside its own fan, the same after a jump', () => {
  const inst = build(), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3(), far = (HW0 + FAN * BACK) * 1.004;
  // The sea and seabed are noBounds (the camera frames only the cut-face block) but never reach toward the camera past the cut.
  const sea = new THREE.Box3(new THREE.Vector3(-far, 0, D / 2 - BACK), new THREE.Vector3(far, LEVEL + 1.6 * AMP, D * 0.502)).expandByScalar(1e-4);
  assert.ok(plain(inst).every(o => { let nb = false; for (let q = o; q; q = q.parent) nb ||= !!q.userData.noBounds; return nb; }), 'a sea mesh counts in the framing box');
  const wb = new THREE.Box3().setFromBufferAttribute(water(inst).geometry.attributes.position);
  assert.ok(wb.min.z < D / 2 - BACK + 0.01 && wb.max.x >= HW0 && wb.min.x <= -HW0, 'the deep sea does not run on behind and past the frame sides');
  const tris = plain(inst).reduce((n, o) => n + o.geometry.index.count / 3, 0) + 12 * SPECKS;
  assert.ok(tris <= 15000, `${tris} triangles`);
  for (const salt of [0, 0.2, 1]) for (const evaporate of [0, 0.5, 1]) for (const t of [0, 1.7, 6.2]) {
    pose(inst, t, { salt, evaporate }); const c = corners(inst);
    assert.ok(c.every(Number.isFinite), 'not a number');
    for (let i = 0; i < c.length; i += 3) assert.ok(sea.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `salt ${salt} evaporate ${evaporate} t${t}: leaves the sea`);
    for (const [x, y, z, s] of dots(inst)) assert.ok(Math.abs(x) <= SPREAD / 2 + 0.01 && box.containsPoint(v.set(0, y, z)) && Number.isFinite(s), 'speck outside');
  }
  pose(inst, 3.3, { salt: 0.6, evaporate: 0.4 }); const there = [corners(inst), dots(inst)];
  pose(inst, 9.1, { salt: 1, evaporate: 0 }); pose(inst, 3.3, { salt: 0.6, evaporate: 0.4 });
  assert.deepEqual([corners(inst), dots(inst)], there, 'not the same after a jump');
  inst.dispose();
});

test('salt sets the speck count; evaporate lowers the water and the specks stay in it', () => {
  const inst = build();
  pose(inst, 1, { salt: 0, evaporate: 0 }); assert.equal(dots(inst).length, 0, 'specks at salt 0');
  pose(inst, 1, { salt: 0.2, evaporate: 0 }); assert.equal(dots(inst).length, Math.round(0.2 * SPECKS));
  pose(inst, 1, { salt: 1, evaporate: 0 }); assert.equal(dots(inst).length, SPECKS);
  const full = surface(inst);
  for (const evaporate of [0, 1]) for (const t of [0, 2.5]) {
    pose(inst, t, { salt: 1, evaporate }); const [lo] = surface(inst);
    for (const [, y, , s] of dots(inst)) assert.ok(y - s > SAND + 0.02 && y + s < lo, `evaporate ${evaporate}: speck at ${y} not in the water (surface ${lo})`);
  }
  pose(inst, 1, { salt: 1, evaporate: 1 }); assert.ok(surface(inst)[1] < full[0] - 0.1, 'water did not drop');
  inst.dispose();
});

test('the deep water and its cut face fill the frame width (no side wall in view); the specks stay on the visible face; the cut-face columns are finest in the middle', () => {
  const inst = build(); pose(inst, 2.2, { salt: 1, evaporate: 0 });
  const a = water(inst).geometry.attributes.position, front = [];
  for (let i = 0; i < (N + 1) * (N + 1); i++) if (Math.abs(a.getZ(i) - D / 2) < 1e-6) front.push(a.getX(i));
  assert.ok(Math.min(...front) <= -HW0 + 1e-6 && Math.max(...front) >= HW0 - 1e-6, 'the cut face does not reach HW0 a side');
  assert.ok(HW0 >= 2.4, 'the cut face is narrower than the frame');
  assert.ok(front.filter(x => Math.abs(x) <= 1.3).length >= N / 2, 'too few grid columns in the visible middle');
  for (const [x] of dots(inst)) assert.ok(Math.abs(x) < HW0, `speck at x ${x} outside the deep water`);
  inst.dispose();
});

test('salt is spread through the whole width of the water, not one cluster', () => {
  const inst = build(); pose(inst, 1, { salt: 0.5, evaporate: 0 });
  const xs = dots(inst).map(d => d[0]), third = SPREAD / 3;
  for (const [lo, hi] of [[-SPREAD / 2, -SPREAD / 2 + third], [-third / 2, third / 2], [SPREAD / 2 - third, SPREAD / 2]])
    assert.ok(xs.filter(x => x >= lo && x <= hi).length >= 30, `few specks between x ${lo.toFixed(2)} and ${hi.toFixed(2)}`);
  assert.ok(HW0 * 2 >= SPREAD + 1, 'the sea face is not wider than the specks');
  inst.dispose();
});
