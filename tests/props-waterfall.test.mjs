// Waterfall: foot of the fall not hidden, curtain crest on the lip, smooth flow at late times, foam across the whole curtain.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { build, meta, KINDS, crestSpeed, fallTime } from '../kit/props/waterfall.js';

const make = kind => build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), kind }, { mat, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const pose = (inst, t, flow) => inst.update(t, { params: { flow }, opacity: 1 });
const meshes = (inst, name) => inst.object.children.filter(o => o.name === name);
const verts = m => { const a = m.geometry.attributes.position.array, out = []; for (let i = 0; i < a.length; i += 3) out.push([a[i], a[i + 1], a[i + 2]]); return out; };

test('cascade: no rock stands in front of the foot of the lowest sheet', () => {
  const f = KINDS.cascade.falls.at(-1);
  const bad = verts(meshes(make('cascade'), 'rock')[0]).filter(([x, y, z]) => y > 0.15 && y < f.y - 0.1 && Math.abs(x - f.x) < f.w / 2 && z > f.z + 0.06);
  assert.equal(bad.length, 0, `${bad.length} rock vertices in front of the fall, e.g. ${bad[0]}`);
});

test('curtain: the whole crest starts on the lip', () => {
  const inst = make('curtain'), f = KINDS.curtain.falls[0];
  for (const flow of [0.06, 0.5, 1]) {
    pose(inst, 2, flow);
    for (const [, , z] of verts(meshes(inst, 'sheet')[0]).slice(0, f.nu + 1)) assert.ok(z <= -0.06, `top row at z ${z}, upper pool ends at -0.08`);
  }
});

test('flow changes stay smooth at late times; water scroll speed does not follow flow', () => {
  for (const kind of Object.keys(KINDS)) {
    const inst = make(kind), spray = meshes(inst, 'spray')[0].geometry, dirs = () => meshes(inst, 'pool').map(p => p.material.uniforms.uDir.value.y);
    pose(inst, 1, 0.06); const low = dirs(); pose(inst, 1, 1); assert.deepEqual(dirs(), low, kind);
    for (const t of [90.1, 1000.3]) {
      let last = null;
      for (let n = 0; n <= 188; n++) {
        pose(inst, t, 0.06 + 0.005 * n);
        const p = spray.attributes.position.array.slice(), s = spray.attributes.aS.array.slice();
        if (last) for (let i = 0; i < p.length / 12; i++) {
          const a = s[i * 16 + 2], b = last.s[i * 16 + 2];
          assert.ok(Math.abs(a - b) < 0.05, `${kind} t ${t} flow ${0.06 + 0.005 * n}: sprite ${i} alpha ${b} to ${a}`);
          if (a > 0.05 && b > 0.05) assert.ok(Math.hypot(...[0, 1, 2].map(k => p[i * 12 + k] - last.p[i * 12 + k])) < 0.12, `${kind} t ${t} sprite ${i} jumps`);
        }
        last = { p, s };
      }
    }
  }
});

test('curtain: spray, mist and drops follow the curve; pool foam runs along the whole landing', () => {
  const inst = make('curtain'), f = KINDS.curtain.falls[0];
  const lower = meshes(inst, 'pool')[0].material.uniforms;
  pose(inst, 3, 1);
  assert.ok(lower.uLine.value.x > f.w * 0.45 && lower.uLine.value.z === f.arc);
  // mean z of the visible water near the edges must be well forward of that in the middle
  const g = meshes(inst, 'spray')[0].geometry, mean = pick => { let s = 0, n = 0; for (let t = 0; t < 6; t += 0.3) { pose(inst, t, 1); const p = g.attributes.position.array, a = g.attributes.aS.array; for (let i = 0; i < p.length / 12; i++) if (a[i * 16 + 2] > 0.05 && pick(Math.abs(p[i * 12]))) { s += p[i * 12 + 2]; n++; } } return s / n; };
  assert.ok(mean(x => x > 0.9) - mean(x => x < 0.4) > 0.15);
});

const f = KINDS.curtain.falls[0], m = KINDS.curtain.m, lip = q => crestSpeed(KINDS.curtain.qmax * q);

test('curtain: the foam line lies under the foot of the sheet at any flow', () => {
  const inst = make('curtain'), pool = meshes(inst, 'pool')[0].material.uniforms, p = KINDS.curtain.pools[0];
  for (const flow of [0.2, 0.6, 1]) {
    pose(inst, 2, flow);
    const [x, , z] = verts(meshes(inst, 'sheet')[0])[(f.nu + 1) * f.ns], l = pool.uLine.value, a = l.x / l.y;
    assert.ok(Math.abs(Math.abs(x) - l.x) < 0.01);
    assert.ok(Math.abs(pool.uImp.value.y + p.z + l.z * a * a - z) < 0.01, `flow ${flow}: foam ${pool.uImp.value.y + p.z + l.z * a * a}, sheet ${z}`);
  }
});

test('curtain: detached drops stay with the curved sheet all the way down', () => {
  const inst = make('curtain'), g = meshes(inst, 'spray')[0].geometry, K = KINDS.curtain;
  let worst = 0, seen = 0;
  for (const flow of [0.2, 1]) for (let t = 0; t < 6; t += 0.1) {
    pose(inst, t, flow);
    const p = g.attributes.position.array, s = g.attributes.aS.array;
    for (let i = K.ns + K.nm; i < p.length / 12; i++) {
      const x = p[i * 12], d = f.y - p[i * 12 + 1], z = p[i * 12 + 2];
      if (s[i * 16 + 2] < 0.05 || d < 0.8 * f.drop) continue;
      const a = x / (f.w * (0.45 + 0.55 * Math.sqrt(flow)) / 2), sheet = f.z + f.arc * Math.min(1, a * a) * Math.min(1, d / f.drop) + lip(flow) * fallTime(d * m) / m;
      seen++; worst = Math.max(worst, Math.abs(z - sheet));
    }
  }
  assert.ok(seen > 50 && worst < 0.08, `${seen} drops, worst ${worst}`);
});

test('cascade: steps overlap front to back (no slits) and every ledge pool sits on its step', () => {
  const { rocks, pools } = KINDS.cascade;
  for (let i = 1; i < 4; i++) {
    const [x0, x1, , , z0] = rocks[i], p = pools[i];
    assert.ok(z0 < rocks[i - 1][5] - 0.08, `slit behind step ${i}: it starts at z ${z0}, the step behind ends at ${rocks[i - 1][5]}`);
    assert.ok(p.x - p.rx >= x0 - 0.03 && p.x + p.rx <= x1 + 0.03, `pool ${i} x ${p.x - p.rx}..${p.x + p.rx} overhangs rock ${x0}..${x1}`);
  }
});

test('cascade: no sheet starts inside its rock: every lip is at or in front of the step face', () => {
  const { falls, rocks } = KINDS.cascade;
  falls.forEach((f, i) => assert.ok(f.z >= rocks[i][5] - 1e-9, `fall ${i}: lip z ${f.z} is behind the rock face at ${rocks[i][5]}`));
});
