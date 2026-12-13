// The snake and the frog: every kind in every pose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import { INSIDE } from '../tools/catalog.mjs';

const made = new Map();
function built(type, kind, pose, color = null) {
  const id = [type, kind, pose, color].join();
  if (!made.has(id)) made.set(id, catalog.props[type].build({ color, kind, pose }, { THREE, mat, rng: makeRng(7), scale: 1, color: v => new THREE.Color(v).getHex() }));
  return made.get(id);
}
const VARIANTS = ['snake', 'frog'].flatMap(type => { const { kind, pose } = catalog.props[type].meta.params; return kind.values.flatMap(k => pose.values.map(p => [type, k, p])); });
const skinOf = inst => { let m; inst.object.traverse(o => { if (o.isMesh && o.material.userData.main) m = o; }); return m; };
const points = mesh => Array.from(mesh.geometry.attributes.position.array);
const TIMES = [0, 0.61, 1.43, 1.58, 1.66, 1.77, 1.93, 2.17, 2.37, 2.5, 2.66, 5.21, 9.87];

test('snake, frog: meta is complete and both are in the list of solid props', () => {
  for (const name of ['snake', 'frog']) {
    const m = catalog.props[name].meta; assert.equal(m.name, name); assert.ok(m.summary.length < 140); assert.ok(INSIDE[name]);
    for (const s of Object.values(m.params)) assert.ok(s.doc && 'default' in s);
  }
});

test('snake, frog: finite, inside the box and on the floor at any time, under 15000 triangles, the same after a jump in time', () => {
  for (const [type, kind, pose] of VARIANTS) {
    const inst = built(type, kind, pose), name = [type, kind, pose].join(' '), box = measure(inst).expandByScalar(1e-3), skin = skinOf(inst), v = new THREE.Vector3(); let tris = 0, low = 1e9, first;
    inst.object.traverse(o => { if (o.geometry) tris += o.geometry.index.count / 3; }); assert.ok(tris < 15000, `${name}: ${tris} triangles`);
    for (const t of TIMES) {
      inst.update(t); inst.object.updateWorldMatrix(true, true); if (t === 1.43) first = points(skin);
      inst.object.traverse(o => { if (!o.geometry) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += o === skin ? 1 : 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (!box.containsPoint(v)) assert.fail(`${name} at ${t}: ${v.toArray()} is outside`); low = Math.min(low, v.y); } });
      const c = t % 3, air = pose === 'leaping' && c > 1.85 && c < 2.42, push = pose === 'leaping' && c > 1.7 && c < 1.85; let least = 1e9; for (let i = 1, p = skin.geometry.attributes.position.array; i < p.length; i += 3) least = Math.min(least, p[i]);
      assert.ok(air ? least > 0.05 : least > -1e-3 && (push || least < 0.08), `${name} at ${t}: lowest point ${least}`);
    }
    inst.update(1.43); assert.deepEqual(points(skin), first, name + ': depends on the frame before');
  }
});

test('snake: the flicking tongue stays above the floor and inside the box', () => {
  for (const kind of ['python', 'rattlesnake', 'cobra']) {
    const inst = built('snake', kind, 'slithering'), box = measure(inst), tongue = [], v = new THREE.Vector3(); inst.object.traverse(o => { if (o.isMesh && o.parent.name === 'head') tongue.push(o); });
    for (let t = 0; t < 12; t += 1 / 24) {
      inst.update(t); inst.object.updateWorldMatrix(true, true);
      for (const o of tongue) for (let p = o.geometry.attributes.position, i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); assert.ok(v.y > 0.02 && box.containsPoint(v), `${kind} at ${t}: ${v.toArray()}`); }
    }
  }
});

test('snake, frog: colour reaches only the skin, no colour means the natural one, the glow is gentle, dispose frees everything', () => {
  for (const [type, kind] of [['snake', 'python'], ['snake', 'rattlesnake'], ['snake', 'cobra'], ['frog', 'green'], ['frog', 'red_eyed'], ['frog', 'poison_dart']]) {
    const pose = type === 'snake' ? 'coiled' : 'sitting', inst = built(type, kind, pose, '#204060'), plain = built(type, kind, pose), skin = skinOf(inst), mats = new Set(), geos = new Set();
    inst.object.traverse(o => { if (o.isMesh) { mats.add(o.material); geos.add(o.geometry); } });
    const before = new Map([...mats].map(m => [m, m.color.getHex()])); inst.setColor(0x123456);
    for (const m of mats) assert.equal(m.color.getHex() !== before.get(m), m === skin.material, `${type} ${kind}: the wrong part changed colour`);
    const own = new THREE.Color(catalog.props[type].meta.ownColor({ kind })).getHex(), now = () => skinOf(plain).material.color.getHex(); assert.equal(now(), own); for (const hex of [0xff0000, 0xcccccc, 0xffffff, own]) { plain.setColor(hex); assert.equal(now(), hex); }
    inst.setGlow(1); const glow = skin.material.emissiveIntensity; assert.ok(glow > 0.2 && glow < 0.7, `glow ${glow}`); inst.setGlow(0);
    let freed = 0; for (const x of [...mats, ...geos]) x.addEventListener('dispose', () => freed++); inst.dispose(); assert.equal(freed, mats.size + geos.size); made.delete([type, kind, pose, '#204060'].join());
  }
});

test('snake, frog: materials that share a shader key have the same shader text', () => {
  const seen = new Map();
  for (const v of VARIANTS) built(...v).object.traverse(o => {
    if (!o.isMesh) return; const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, k = o.material.customProgramCacheKey(); o.material.onBeforeCompile(s);
    const text = s.vertexShader + s.fragmentShader; assert.equal(seen.get(k) ?? text, text, k); seen.set(k, text);
  });
  assert.equal([...seen.keys()].filter(k => /snake|frog/.test(k)).length, 12);                  // a skin and an eye for each of the six kinds
});

// The rings of the snake's skin: middle, points, length from the snout.
const COL = 29;
function ringsOf(inst) {
  const g = skinOf(inst).geometry, p = g.attributes.position.array, c = g.attributes.aC.array;
  return Array.from({ length: p.length / 3 / COL }, (_, i) => { const pts = Array.from({ length: COL - 1 }, (_, j) => [0, 1, 2].map(q => p[3 * (i * COL + j) + q])); return { s: c[3 * i * COL + 2], pts, mid: [0, 1, 2].map(q => pts.reduce((a, x) => a + x[q], 0) / pts.length) }; });
}

test('snake: no loop of a coil passes through another', () => {
  for (const [type, kind, pose] of VARIANTS) if (type === 'snake' && pose !== 'slithering') for (const t of [0, 1.1, 4.3, 7.9]) {
    const inst = built(type, kind, pose); inst.update(t); const R = ringsOf(inst); let deep = 0, where;
    for (const a of R) for (const b of R) {
      if (Math.abs(a.s - b.s) < 11) continue; const far = Math.hypot(...a.mid.map((v, q) => v - b.mid[q])); if (far > 7) continue;
      for (const p of a.pts) {
        const d = p.map((v, q) => v - b.mid[q]), D = Math.hypot(...d); if (D > 3.2) continue; let best = 0.95, r = 0;
        for (const e0 of b.pts) { const e = e0.map((v, q) => v - b.mid[q]), E = Math.hypot(...e), k = (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / E / D; if (k > best) { best = k; r = E; } }
        if (r - D > deep) { deep = r - D; where = `${a.s.toFixed(0)} in ${b.s.toFixed(0)}`; }
      }
    }
    assert.ok(deep < 0.2, `${kind} ${pose} at ${t}: ${deep.toFixed(2)} deep, ${where}`);          // the body is 4 to 5 thick; skin pressed a little flat
  }
});

test('snake: when it slithers, each part moves along the body, not sideways', () => {
  for (const kind of catalog.props.snake.meta.params.kind.values) {
    const inst = built('snake', kind, 'slithering'), h = 0.01; inst.update(1.3); const a = ringsOf(inst).map(r => r.mid); inst.update(1.3 + h); const b = ringsOf(inst).map(r => r.mid), s = ringsOf(inst).map(r => r.s);
    // The floor runs back under the snake at one speed: found from the whole, then every part has to follow the line of the body.
    inst.update(0); const x0 = ringsOf(inst).map(r => r.mid); const along = (i, v) => { const t = [a[i - 1][0] - a[i + 1][0], a[i - 1][2] - a[i + 1][2]], l = Math.hypot(...t); return [(v[0] * t[0] + v[1] * t[1]) / l, (v[0] * t[1] - v[1] * t[0]) / l]; };
    const ids = s.map((v, i) => i).filter(i => s[i] > 34 && s[i] < 100), side = run => Math.max(...ids.map(i => Math.abs(along(i, [(b[i][0] - a[i][0]) / h + run, (b[i][2] - a[i][2]) / h])[1])));
    let best = 1e9; for (let run = 5; run < 25; run += 0.02) best = Math.min(best, side(run)); assert.ok(best < 0.35, `${kind}: slides sideways at ${best.toFixed(2)} a second`);
    inst.update(3); const x3 = ringsOf(inst).map(r => r.mid); assert.ok(Math.max(...x0.flatMap((p, i) => p.map((v, q) => Math.abs(v - x3[i][q])))) < 0.25, kind + ': the wave does not loop');
  }
});

test('frog: the skin never tears, the leap loops, and standing feet stay where they are', () => {
  for (const [type, kind, pose] of VARIANTS) if (type === 'frog') {
    const inst = built(type, kind, pose), g = skinOf(inst).geometry, ix = g.index.array, p = g.attributes.position.array, part = g.attributes.aS, limit = [pose === 'calling' ? 1.1 : 0.8, 1.6, 1.2, 1.2, 0.6];
    for (const t of [0, 1.4, 1.6, 1.68, 1.76, 1.85, 2, 2.15, 2.3, 2.45, 2.6]) {
      inst.update(t);
      for (let i = 0; i < ix.length; i += 3) { const l = Math.hypot(...[0, 1, 2].map(q => p[3 * ix[i] + q] - p[3 * ix[i + 1] + q])), k = part.getY(ix[i]); if (l > limit[k]) assert.fail(`${kind} ${pose} at ${t}: an edge of part ${k} is ${l.toFixed(2)} long`); }
    }
    const feet = t => { inst.update(t); return Array.from(p).filter((_, i) => part.getY(Math.floor(i / 3)) >= 3); }, a = feet(0), still = (b, what) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 0.03), `${kind} ${pose}: ${what}`);
    if (pose === 'leaping') { still(feet(1.2), 'feet move before the leap'); still(feet(2.95), 'feet are not back after the leap'); } else { still(feet(0.7), 'feet move'); still(feet(1.9), 'feet move'); }
  }
});
