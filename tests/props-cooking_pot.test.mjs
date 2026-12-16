// cooking_pot: builds for every kind and lid, bounds, triangle limit, finite, same after a jump; level and simmer change the picture smoothly; writer text present (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as pot from '../kit/props/cooking_pot.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const defaults = Object.fromEntries(Object.entries(pot.meta.params).map(([k, p]) => [k, p.default]));
const build = extra => pot.build({ ...defaults, ...extra }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const meshes = inst => { const l = []; inst.object.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
const pose = (inst, t, params) => { inst.update(t, { params }); inst.object.updateMatrixWorld(true); };
const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const corners = inst => { const out = [], v = new THREE.Vector3(); for (const o of meshes(inst)) if (shown(o)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); } return out; };
const wisps = inst => { const l = []; inst.object.traverse(o => { if (o.isSprite) l.push(o); }); return l; };
const GRID = [0, 0.5, 1].flatMap(level => [0, 0.5, 1].map(simmer => ({ level, simmer })));

test('every kind and lid: finite, at most 15000 triangles, inside its box, the same after a jump', () => {
  for (const kind of pot.meta.params.kind.values) for (const lid of pot.meta.params.lid.values) {
    const inst = build({ kind, lid }), box = measure(inst).clone().expandByScalar(1e-4), v = new THREE.Vector3(), tag = `${kind}/${lid}`;
    assert.ok(meshes(inst).reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0) <= 15000, `${tag}: too many triangles`);
    for (const p of GRID) for (const t of [0, 1.7, 6.2]) {
      pose(inst, t, p); const c = corners(inst); assert.ok(c.every(Number.isFinite), `${tag} ${JSON.stringify(p)}: not a number`);
      for (let i = 0; i < c.length; i += 3) assert.ok(box.containsPoint(v.set(c[i], c[i + 1], c[i + 2])), `${tag} ${JSON.stringify(p)} t${t}: leaves its box`);
      for (const w of wisps(inst)) assert.ok(Number.isFinite(w.position.x + w.position.y + w.position.z + w.material.opacity), `${tag}: steam not a number`);
    }
    pose(inst, 3.3, GRID[5]); const there = corners(inst); pose(inst, 9.1, GRID[2]); pose(inst, 3.3, GRID[5]); assert.deepEqual(corners(inst), there, `${tag}: not the same after a jump`);
    assert.ok(Math.abs(box.min.x + box.max.x) < 1e-3, `${tag}: pot body not centred on its box`);
    inst.dispose();
  }
});

test('level: the surface rises with level; 0 draws no liquid; lid on hides it', () => {
  const inst = build({}), liq = meshes(inst).find(o => o.name === 'liquid'); let prev = -Infinity;
  for (const level of [0.05, 0.25, 0.5, 0.75, 1]) { pose(inst, 1, { level, simmer: 0 }); const y = liq.position.y + liq.scale.y; assert.ok(liq.visible && y > prev, `level ${level}: not higher`); prev = y; }
  pose(inst, 1, { level: 0, simmer: 1 }); assert.ok(!liq.visible && !meshes(inst).some(o => o.name === 'bubble' && o.visible), 'level 0 still shows liquid');
  const closed = build({ lid: 'on' }); pose(closed, 1, { level: 0.7, simmer: 1 }); assert.ok(!meshes(closed).find(o => o.name === 'liquid').visible, 'liquid seen through the lid');
  inst.dispose(); closed.dispose();
});

test('simmer: no bubbles or steam at 0, more of both as it rises, lid rattles only when on and boiling', () => {
  const inst = build({}), count = s => { let n = 0; for (const t of [0.4, 1.3, 2.9, 4.4]) { pose(inst, t, { level: 0.7, simmer: s }); n += meshes(inst).filter(o => o.name === 'bubble' && o.visible).length; } return n; };
  const steam = s => { let m = 0; for (const t of [0.4, 1.3, 2.9, 4.4]) { pose(inst, t, { level: 0.7, simmer: s }); m = Math.max(m, ...wisps(inst).map(w => w.visible ? w.material.opacity : 0)); } return m; };
  assert.equal(count(0), 0, 'bubbles at simmer 0'); assert.equal(steam(0), 0, 'steam at simmer 0');
  assert.ok(count(0.3) > 0 && count(1) > count(0.3), 'bubbles do not grow with simmer'); assert.ok(steam(1) > steam(0.3) && steam(0.3) > 0, 'steam does not grow with simmer');
  pose(inst, 1, { level: 0, simmer: 1 }); assert.equal(Math.max(...wisps(inst).map(w => w.visible ? w.material.opacity : 0)), 0, 'steam over an empty pot');
  const rattle = lid => { const l = build({ lid }); let top = 0; for (let i = 0; i < 40; i++) { pose(l, i * 0.05, { level: 0.7, simmer: 1 }); top = Math.max(top, l.object.children.find(o => o.type === 'Group').position.y); } const calm = (pose(l, 0.1, { level: 0.7, simmer: 0 }), l.object.children.find(o => o.type === 'Group').position.y); l.dispose(); return top - calm; };
  assert.ok(rattle('on') > 0.01, 'lid on does not rattle'); assert.ok(Math.abs(rattle('ajar')) < 1e-9, 'ajar lid moves');
  inst.dispose();
});

test('smooth: a tiny change of level or simmer moves nothing much; the picture is a pure function of t', () => {
  let skipped = 0;
  for (const lid of ['off', 'on']) {
    const a = build({ lid }), b = build({ lid });
    for (const p of [{ level: 0.5, simmer: 0.5 }, { level: 0.2, simmer: 0.9 }]) for (const t of [0.7, 2.2]) for (const k of ['level', 'simmer']) {
      pose(a, t, p); const c0 = corners(a); pose(a, t, { ...p, [k]: p[k] + 0.002 }); const c1 = corners(a);
      if (c0.length !== c1.length) { skipped++; continue; }   // a bubble only just appeared: tiny, the counts differ
      let worst = 0; for (let i = 0; i < c0.length; i++) worst = Math.max(worst, Math.abs(c0[i] - c1[i]));
      assert.ok(worst < 0.03, `${lid} ${k} ${JSON.stringify(p)} t${t}: jumped by ${worst}`);
    }
    pose(a, 4.1, { level: 0.4, simmer: 0.8 }); pose(b, 8.8, { level: 1, simmer: 0 }); pose(b, 4.1, { level: 0.4, simmer: 0.8 });
    assert.deepEqual(corners(a), corners(b), `${lid}: depends on history`); a.dispose(); b.dispose();
  }
  assert.ok(skipped <= 4, `${skipped} of 16 comparisons skipped`);
});

test('writer text: short summary, notes, every param and animatable has a doc and a default in range', () => {
  const m = pot.meta;
  assert.equal(m.name, 'cooking_pot'); assert.ok(m.summary.length > 20 && m.summary.length < 110, `summary ${m.summary.length} chars`); assert.ok(m.notes.length > 50);
  for (const [k, p] of Object.entries(m.params)) { assert.ok(p.doc && 'default' in p, `param ${k}`); if (p.values) assert.ok(p.values.includes(p.default), `${k} default`); }
  for (const [k, a] of Object.entries(m.animatable)) { assert.ok(a.doc && a.default >= a.min && a.default <= a.max, `animatable ${k}`); }
  assert.deepEqual(Object.keys(m.animatable).sort(), ['level', 'simmer']);
});
