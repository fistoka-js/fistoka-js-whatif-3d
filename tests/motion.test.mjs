// Motion additions: move "onto" (rests on the target's top), scale "squash" (per-axis, bottom stays on the floor),
// the "elastic" ease, and "ease" on color/glow (clamped so overshooting eases stay valid).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeShotState } from '../kit/engine/state.js';
import { catalog } from '../kit/engine/registry.js';
import { EASES, ease, squashAxes } from '../kit/engine/tween.js';
import { resolveMini, miniShow } from './helpers.mjs';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

// Shot "two" (studio, with a floor) of the mini show, from 5.0 s: a cube (size 1) and a salt pile (size 0.4) above it.
function studio(actions, extra = {}) {
  const s = miniShow();
  s.shots[1].props = [
    { id: 'cube', type: 'ice_cube', at: [0.4, 0, 0], size: 1 },
    { id: 'salt', type: 'salt_crystal', at: [0.4, 2, 0], size: 0.4, ...extra },
  ];
  s.shots[1].actions = actions;
  return resolveMini(s);
}
const stateOf = (r, drawn) => makeShotState(r.show.shots[1], catalog, null, drawn);

test('elastic: exactly 0 and 1 at the ends, overshoots in between', () => {
  assert.equal(EASES.elastic(0), 0);
  assert.equal(EASES.elastic(1), 1);
  assert.equal(ease('elastic', -1), 0);
  assert.equal(ease('elastic', 2), 1);
  assert.ok(Math.max(...Array.from({ length: 99 }, (_, i) => EASES.elastic((i + 1) / 100))) > 1);
});

test('squashAxes: 0 is exactly [1, 1]; otherwise shorter and wider with the same volume', () => {
  assert.deepEqual(squashAxes(0), [1, 1]);
  assert.deepEqual(squashAxes(undefined), [1, 1]);
  const [xz, y] = squashAxes(0.15);
  close(y, 0.85);
  close(xz * xz * y, 1);
});

test('onto: a grounded mover ends on the top of a grounded, scaled target (unit box without a measure)', () => {
  const r = studio([
    { at: 'What if', do: 'scale', prop: 'cube', to: 1.5, over: 0.2 },
    { at: 'sunlight', do: 'move', prop: 'salt', onto: 'cube', over: 0.5 },
  ]);
  assert.deepEqual(r.errors, []);
  const st = stateOf(r);
  const end = st.propAt('salt', 6.5).position;
  // the cube's top is size * scale = 1.5; the salt's base goes there, its centre is half its size higher
  close(end[0], 0.4); close(end[2], 0);
  close(end[1], 1.5 + 0.5 * 0.4);
});

test('onto: uses the measured drawn box (half-height and top) of the target', () => {
  const r = studio([
    { at: 'What if', do: 'scale', prop: 'cube', to: 1.5, over: 0.2 },
    { at: 'sunlight', do: 'move', prop: 'salt', onto: 'cube', over: 0.5 },
  ]);
  const st = stateOf(r, (p, s) => (p.id === 'cube' ? { half: 0.3, top: s ? 0.2 : 0.3 } : { half: 0.25, top: 0.25 }));
  // centre of the cube's drawn box: 0.75 - (0.5 - 0.3) * 1.5 = 0.45; its top 0.45 + 0.2 * 1.5 = 0.75
  close(st.propAt('salt', 6.5).position[1], 0.75 + 0.5 * 0.4);
});

test('onto: the measuring copy re-measures its meshes after a param moved the vertices (popcorn pop 0, then 1)', async () => {
  const { buildProp, measure } = await import('../kit/engine/stage.js');
  const s = miniShow();
  s.shots[1].props = [{ id: 'pc', type: 'popcorn', at: [0.4, 0, 0], size: 1 }];
  s.shots[1].actions = [];
  const r = resolveMini(s);
  assert.deepEqual(r.errors, []);
  const p = r.show.shots[1].props[0], st0 = makeShotState(r.show.shots[1], catalog).propAt('pc', 6, true);
  const top = (pr, pop) => { pr.inst.update(0, { ...st0, params: { ...st0.params, pop } }); return measure(pr.inst, false).max.y; };
  const copy = buildProp(p, { id: p.declaredIn }, catalog, '#ffe14d', 1);
  const at0 = top(copy, 0), reused = top(copy, 1);
  const fresh = top(buildProp(p, { id: p.declaredIn }, catalog, '#ffe14d', 1), 1);
  assert.ok(fresh - at0 > 0.05, `pop 1 should stand taller than pop 0 (${at0} vs ${fresh})`);
  close(reused, fresh);
});

test('onto: the measured top skips hidden meshes (a coin stack at amount 0.3 lands on its visible coins; amount 1 unchanged)', async () => {
  const { buildProp, measure } = await import('../kit/engine/stage.js');
  const s = miniShow();
  s.shots[1].props = [
    { id: 'cs', type: 'coin_stack', at: [0.4, 0, 0], size: 1, amount: 0.3 },
    { id: 'salt', type: 'salt_crystal', at: [0.4, 2, 0], size: 0.4 },
  ];
  s.shots[1].actions = [{ at: 'sunlight', do: 'move', prop: 'salt', onto: 'cs', over: 0.5 }];
  const r = resolveMini(s);
  assert.deepEqual(r.errors, []);
  const p = r.show.shots[1].props[0], shot = r.show.shots[1];
  const pr = buildProp(p, { id: p.declaredIn }, catalog, '#ffe14d', 1);
  const tops = amount => {
    const st = makeShotState(shot, catalog).propAt('cs', 6, true);
    pr.inst.update(0, { ...st, params: { ...st.params, amount } });
    pr.inst.object.updateWorldMatrix(true, true);
    const vis = new THREE.Box3(), all = new THREE.Box3(), tmp = new THREE.Box3();
    pr.inst.object.traverse(o => { if (o.geometry) { o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); all.union(tmp); if (o.visible) vis.union(tmp); } });
    return { measured: measure(pr.inst, false).max.y, vis: vis.max.y, all: all.max.y };
  };
  const part = tops(0.3), full = tops(1);
  assert.ok(part.all - part.vis > 0.1, 'amount 0.3 hides coins');
  close(part.measured, part.vis, 1e-6);
  close(full.measured, full.all, 1e-6);   // nothing hidden: same as the full box
  // and the mover really ends on that top (cs is size 1, grounded: centre at half, top at half + measured top)
  const drawn = (q, st) => q.id === 'cs' ? { half: pr.halfHeight, top: st ? Math.min(pr.halfHeight, part.measured) : pr.halfHeight } : { half: 0.25, top: 0.25 };
  const end = makeShotState(shot, catalog, null, drawn).propAt('salt', 6.5).position;
  close(end[1], pr.halfHeight + part.measured + 0.5 * 0.4, 1e-6);
});

test('onto: an empty coin stack (amount 0) measures as nothing drawn, so the mover lands on its base, not in the air', async () => {
  const { buildProp, measure, drawnTop } = await import('../kit/engine/stage.js');
  const s = miniShow();
  s.shots[1].props = [
    { id: 'cs', type: 'coin_stack', at: [0.4, 0, 0], size: 1, amount: 0 },
    { id: 'salt', type: 'salt_crystal', at: [0.4, 2, 0], size: 0.4 },
  ];
  s.shots[1].actions = [{ at: 'sunlight', do: 'move', prop: 'salt', onto: 'cs', over: 0.5 }];
  const r = resolveMini(s);
  assert.deepEqual(r.errors, []);
  const p = r.show.shots[1].props[0], shot = r.show.shots[1];
  const pr = buildProp(p, { id: p.declaredIn }, catalog, '#ffe14d', 1);
  const st = makeShotState(shot, catalog).propAt('cs', 6, true);
  pr.inst.update(0, st);
  const box = measure(pr.inst, false);
  assert.ok(box.isEmpty(), 'every coin hidden: nothing to measure');
  // the real stage.js rule (drawnTop, used by drawnFor): an empty box rests on the base (-half)
  const half = pr.halfHeight;
  close(drawnTop(pr.inst, st, half), -half, 1e-9);
  const drawn = (q, s2) => q.id === 'cs' ? { half, top: drawnTop(pr.inst, s2, half) } : { half: 0.25, top: 0.25 };
  const end = makeShotState(shot, catalog, null, drawn).propAt('salt', 6.5).position;
  close(end[1], 0.5 * 0.4, 1e-6);   // the ground (y 0) plus the salt's half height
});

test('captions: a stand-alone dash (hyphen, en dash, em dash) is dropped from the shown words, other words keep their times', async () => {
  const { buildChunks } = await import('../kit/engine/captions.js');
  const w = (text, start) => ({ text, start, end: start + 0.2 });
  const chunks = buildChunks([w('Salt', 0), w('-', 0.2), w('melts', 0.4), w('–', 0.6), w('ice', 0.8), w('—', 1), w('well-known', 1.2)]);
  const shown = chunks.flatMap(c => c.words.map(x => x.text));
  assert.deepEqual(shown, ['Salt', 'melts', 'ice', 'well-known']);
  close(chunks[0].words[1].start, 0.4);
});

test('captions: a dash stuck to a word ("simmering -") is trimmed on the real notes-ocean2 words (kept verbatim in tests/fixtures/captions); ice-cold stays', async () => {
  const { buildChunks } = await import('../kit/engine/captions.js');
  const { readFileSync } = await import('node:fs');
  const words = JSON.parse(readFileSync(new URL('./fixtures/captions/notes-ocean2-words.json', import.meta.url), 'utf8'));
  const raw = Array.isArray(words) ? words : words.words;
  assert.ok(raw.some(w => w.text === 'simmering -'), 'fixture still has the stuck dash');
  const chunks = buildChunks(raw);
  const shown = chunks.flatMap(c => c.words.map(x => x.text));
  assert.ok(shown.includes('simmering') && !shown.some(t => /(^|\s)[-–—]+(\s|$)/.test(t)), 'no stand-alone dash shown');
  assert.ok(!chunks.some(c => c.words.map(x => x.text).join(' ').includes('simmering - the')));
  const one = buildChunks([{ text: 'ice-cold', start: 0, end: 1 }, { text: '- hi', start: 1, end: 2 }]);
  assert.deepEqual(one.flatMap(c => c.words.map(x => x.text)), ['ice-cold', 'hi']);
});

test('squash: the lift uses the y factor (bottom stays on the floor); a scale without squash is round again', () => {
  const r = studio([
    { at: 'What if', do: 'scale', prop: 'cube', to: 2, squash: 0.2, over: 0.2 },
    { at: 'had', do: 'scale', prop: 'cube', to: 2, over: 0.2 },
  ]);
  assert.deepEqual(r.errors, []);
  const st = stateOf(r);
  const mid = st.propAt('cube', 5.45);
  close(mid.squash, 0.2);
  close(mid.position[1], 0.5 * 1 * 2 * 0.8);
  close(st.radiusOf('cube', 5.45), 0.5 * 2 * squashAxes(0.2)[0]);
  const after = st.propAt('cube', 6.5);
  assert.equal(after.squash, 0);
  close(after.position[1], 1);
});

test('squash: a number-only scale is exactly as before (squash 0, lift 0.5 * size * scale)', () => {
  const r = studio([{ at: 'What if', do: 'scale', prop: 'cube', to: 1.7, over: 0.4 }]);
  const st = stateOf(r);
  for (const t of [5.1, 5.2, 5.3, 6]) {
    const s = st.propAt('cube', t);
    assert.equal(s.squash, 0);
    assert.equal(s.position[1], 0.5 * 1 * s.scale);
  }
});

test('glow and color: "ease" is used, default in_out as before, and overshoot is clamped', () => {
  const r = studio([
    { at: 'What if', do: 'glow', prop: 'cube', to: 1, over: 1 },
    { at: 'What if', do: 'glow', prop: 'salt', to: 1, ease: 'elastic', over: 1 },
    { at: 'What if', do: 'color', prop: 'cube', to: '#ffffff', ease: 'back', over: 1 },
  ]);
  assert.deepEqual(r.errors, []);
  const st = stateOf(r);
  close(st.propAt('cube', 5.3).glow, EASES.in_out(0.3));
  for (let t = 5; t <= 6.1; t += 0.02) {
    const g = st.propAt('salt', t).glow, c = st.propAt('cube', t).color;
    assert.ok(g >= 0 && g <= 1, `glow ${g} at ${t}`);
    assert.ok(c >= 0 && c <= 0xffffff, `color ${c.toString(16)} at ${t}`);
  }
  close(st.propAt('salt', 5.15).glow, 1, 1e-12);      // elastic passes 1 early: clamped to the target
});

test('elastic/back on set and scale stay inside the declared range (melt 0..1, scale >= 0.05)', () => {
  const r = studio([
    { at: 'What if', do: 'set', prop: 'cube', param: 'melt', to: 1, ease: 'elastic', over: 1 },
    { at: 'What if', do: 'scale', prop: 'salt', to: 0.05, ease: 'elastic', squash: 0.9, over: 1 },
  ]);
  assert.deepEqual(r.errors, []);
  const st = stateOf(r);
  let peak = 0;
  for (let t = 5; t <= 6.1; t += 0.01) {
    const m = st.propAt('cube', t).params.melt, s = st.propAt('salt', t);
    peak = Math.max(peak, m);
    assert.ok(m >= 0 && m <= 1, `melt ${m} at ${t}`);
    assert.ok(s.scale >= 0.05 && s.squash <= 0.9, `scale ${s.scale} squash ${s.squash} at ${t}`);
  }
  close(peak, 1, 1e-12);
});

test('validation: onto refuses a stage-space prop (arrow)', () => {
  const s = miniShow();
  s.shots[1].props = [{ id: 'salt', type: 'salt_crystal', at: [0.4, 2, 0], size: 0.4 }, { id: 'arr', type: 'arrow' }];
  s.shots[1].actions = [{ at: 'sunlight', do: 'move', prop: 'salt', onto: 'arr' }];
  assert.match(resolveMini(s).errors.map(e => e.message).join(' | '), /"arr" \(arrow\) has no single top/);
});

test('validation: exactly one of to/toward/onto; onto names a prop in the shot, not itself', () => {
  const err = a => studio([{ at: 'sunlight', do: 'move', prop: 'salt', ...a }]).errors.map(e => e.message).join(' | ');
  assert.match(err({ to: 'left', onto: 'cube' }), /give exactly one of "to" \(a place\) or "toward" \(a prop id\) or "onto"/);
  assert.match(err({}), /give exactly one of/);
  assert.match(err({ onto: 'rock' }), /"rock" is not a prop in this shot/);
  assert.match(err({ onto: 'salt' }), /cannot move onto itself/);
  assert.equal(err({ onto: 'cube' }), '');
});

test('icon tint honours the colour action ease', async () => {
  const { iconColorAt } = await import('../kit/engine/overlay.js');
  const icon = { name: 'x', color: '#000000' };
  const at = e => parseInt(iconColorAt(icon, [{ t0: 0, over: 1, to: '#ffffff', ...(e ? { ease: e } : {}) }], 0.25).slice(1, 3), 16);
  assert.equal(at(), at('in_out'));
  assert.ok(at('linear') > at('in'), 'linear is ahead of in at 0.25');
  assert.ok(at('back') <= 255);
});

test('onto: with no ground, the mover is measured at the size it has when it lands, not when the move starts', () => {
  const s = miniShow();
  s.shots[0].props = [{ id: 'cube', type: 'ice_cube', at: [0, -0.5, 0], size: 1 }, { id: 'salt', type: 'ball', at: [0, 1.5, 0], size: 0.4 }];
  s.shots[0].actions = [
    { at: 'Everyone', do: 'scale', prop: 'salt', to: 0.9, over: 0.1 },
    { at: 'reflects', do: 'scale', prop: 'salt', to: 1, over: 0.15 },
    { at: 'reflects', do: 'move', prop: 'salt', onto: 'cube', ease: 'in', over: 0.5 },
  ];
  const r = resolveMini(s);
  assert.deepEqual(r.errors, []);
  const sh = r.show.shots[0], st = makeShotState(sh, catalog, null), a = sh.actions.find(x => x.do === 'move');
  const end = st.propAt('salt', a.t0 + 1);
  close(end.scale, 1);
  close(end.position[1] - 0.5 * 0.4 * end.scale, 0, 1e-9); // bottom on the cube's top (y 0)
});
