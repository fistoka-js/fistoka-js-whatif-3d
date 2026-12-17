// The planet's ocean bump, built for real in Node: hidden at 0, stays between body and halo shells, frees its GPU parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../kit/engine/registry.js';
import { buildProp } from '../kit/engine/stage.js';
import { resolve, WORDS } from './helpers.mjs';
import { BODY_R, HALO_R } from '../kit/props/lib/oceanBump.js';

test('ocean bump: hidden at 0, inside the shells and finite when on, freed on dispose', () => {
  const raw = { format: 1, title: 't', voice: { audio: 'voice.mp3', words: 'words.json' },
    shots: [{ id: 'only', env: 'space', props: [{ id: 'it', type: 'planet', look: 'earth' }] }] };
  const { show, errors } = resolve(raw, WORDS.slice(0, 24));
  assert.deepEqual(errors, []);
  const pr = buildProp(show.shots[0].props[0], show.shots[0], catalog, '#ffe14d');
  let water = null;   // the only mesh with the water's edge attribute
  pr.inst.object.traverse(o => { if (o.geometry && o.geometry.getAttribute('aT')) water = o; });
  assert.ok(water, 'water mesh exists');
  const go = (ocean, ocean_lon = 0, ocean_lat = 0) =>
    pr.inst.update(0, { params: { atmosphere: 0.6, ocean, ocean_lon, ocean_lat } });

  go(0);
  assert.equal(water.visible, false, 'ocean 0 draws nothing');

  for (const [lon, lat] of [[0, 0], [180, 0], [0, 90], [-90, -60]]) {
    go(1, lon, lat);
    assert.equal(water.visible, true);
    const p = water.geometry.getAttribute('position').array;
    for (let i = 0; i < p.length; i += 3) {
      const r = Math.hypot(p[i], p[i + 1], p[i + 2]);
      assert.ok(Number.isFinite(r), `finite at ${lon}/${lat}`);
      assert.ok(r >= BODY_R && r <= HALO_R, `radius ${r} at ${lon}/${lat}`);
    }
  }

  let freed = 0;
  water.geometry.addEventListener('dispose', () => freed++);
  water.material.addEventListener('dispose', () => freed++);
  pr.inst.dispose();
  assert.equal(freed, 2, 'water geometry and material disposed');
});

test('ocean_surface: default swell is gentle (small height, slow motion), wave 1 stays modest', async () => {
  const THREE = await import('three'), mat = await import('../kit/engine/materials.js'), { makeRng } = await import('../kit/engine/rng.js'), { N } = await import('../kit/props/ocean_surface.js');
  const M = catalog.props.ocean_surface, inst = M.build({ color: '#2b8fd6' }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
  const hts = (t, wave) => { inst.update(t, { params: { wave } }); const a = inst.object.geometry.attributes.position, h = []; for (let i = 0; i < (N + 1) * (N + 1); i++) h.push(a.getY(i)); return h; };
  const range = h => Math.max(...h) - Math.min(...h);
  assert.equal(M.meta.animatable.wave.default, 0.3);
  assert.ok(range(hts(1, M.meta.animatable.wave.default)) < 0.09, 'default swell too tall');
  assert.ok(range(hts(1, 1)) < 0.17, 'rough swell too tall');
  const a = hts(1, 0.3), b = hts(1.2, 0.3);   // how far a point moves in 0.2 s: slow heave, not flapping
  assert.ok(Math.max(...a.map((y, i) => Math.abs(y - b[i]))) < 0.015, 'surface moves too fast');
  // Still reads as sea: even at the calm start of a show (wave 0.1) the box has clear swells. Their slopes light and shade
  // the surface: the mean slope in the box must be clearly there (long low swells, under 0.06, read as a flat blue wash).
  const p = inst.object.geometry.attributes.position, nrm = inst.object.geometry.attributes.normal;
  for (const t of [0.5, 2.5, 7]) {
    const h = hts(t, 0.1), box = [], slopes = [];
    for (let i = 0; i < (N + 1) * (N + 1); i++) if (Math.abs(p.getX(i)) <= 0.5 && Math.abs(p.getZ(i)) <= 0.5) { box.push(h[i]); slopes.push(Math.hypot(nrm.getX(i), nrm.getZ(i)) / Math.abs(nrm.getY(i))); }
    const slope = slopes.reduce((s, v) => s + v, 0) / slopes.length;
    assert.ok(box.length > 200 && slope > 0.09 && range(box) > 0.03, `t${t}: no visible swell in the box (${box.length} points, mean slope ${slope}, range ${range(box)})`);
  }
  assert.ok(inst.object.geometry.index.count / 3 <= 15000, 'over the 15,000-triangle budget');
  // The ripple normal map: tilted normals that vary across it, tile seamlessly (the edge texels match the slope one step on),
  // move with t and match the plain cosine sum the fast version replaces.
  const nm = inst.object.material.normalMap, T = nm.image.width, px = () => Array.from(nm.image.data);
  // The ripples fade out with distance (far off they bunch into even stripes): full strength in the box, gone far off.
  const rip = inst.object.geometry.getAttribute('ripple');
  for (let v = 0; v < (N + 1) * (N + 1); v++) {
    const r = Math.hypot(p.getX(v), p.getZ(v));
    if (r < 0.2) assert.equal(rip.getX(v), 1, 'ripples faded inside the box');
    if (r > 1.2) assert.equal(rip.getX(v), 0, 'ripples reach far off the box');
  }
  inst.update(1, { params: { wave: 0.3 } }); const d1 = px();
  const reds = d1.filter((_, k) => k % 4 === 0);
  assert.ok(Math.max(...reds) - Math.min(...reds) > 40, 'ripple normals barely tilt');
  for (let j = 0; j < T; j += 37) assert.ok(Math.abs(d1[(j * T + T - 1) * 4] - d1[(j * T) * 4]) < 40, 'ripple texture does not tile');
  inst.update(1.5, { params: { wave: 0.3 } }); assert.notDeepEqual(px(), d1, 'ripples do not move');
  const { RIPPLES } = await import('../kit/props/ocean_surface.js'), s = 2 * Math.PI / T, i = 17, j = 91;
  let dx = 0, dz = 0;
  for (const [kx, kz, h, w, ph] of RIPPLES) { const c = h * Math.cos(s * (kx * i + kz * j) - w * 1.5 + ph); dx += kx * c; dz += kz * c; }
  const nx = -dx * 0.018, l = Math.hypot(nx, dz * 0.018, 1);
  assert.ok(Math.abs(px()[(j * T + i) * 4] - Math.trunc(128 + 127 * nx / l)) <= 1, 'fast ripple sum differs from the plain one');
  inst.dispose();
});
