// The spider and the butterfly: every variant builds well, moves without sliding feet or crossing wings, and shares shaders safely.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { buildProp, measure } from '../kit/engine/stage.js';
import { makeShotState } from '../kit/engine/state.js';
import { parseColor } from '../kit/engine/palette.js';
import { resolve, WORDS } from './helpers.mjs';

function built(type, extra) {
  const { show, errors } = resolve({ format: 1, title: 't', voice: { audio: 'voice.mp3', words: 'words.json' }, shots: [{ id: 'only', env: 'space', props: [{ id: 'it', type, ...extra }] }] }, WORDS.slice(0, 24)); assert.deepEqual(errors, []);
  return buildProp(show.shots[0].props[0], show.shots[0], catalog, '#ffe14d').inst;
}
const VARIANTS = ['spider', 'butterfly'].flatMap(type => Object.entries(catalog.props[type].meta.params).filter(([, p]) => p.type === 'enum').reduce((all, [name, p]) => all.flatMap(v => p.values.map(x => ({ ...v, [name]: x }))), [{}]).map(extra => [type, extra]));
const pose = (inst, t) => { inst.update(t, { params: {} }); inst.object.updateMatrixWorld(true); };
const named = (inst, name) => { const out = []; inst.object.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const tip = o => { const p = o.geometry.attributes.position, v = new THREE.Vector3(), one = new THREE.Vector3(), n = o.geometry.attributes.aC.getZ(p.count - 1) + 1; for (let i = p.count - n; i < p.count; i++) v.add(one.fromBufferAttribute(p, i)); return v.divideScalar(n).applyMatrix4(o.matrixWorld); };

test('spider, butterfly: every variant is finite, under 15000 triangles, inside a close box, the same after a jump in time; colour reaches only part of it; a glow keeps the pattern; dispose frees all', () => {
  assert.equal(VARIANTS.length, 18);
  for (const [type, extra] of VARIANTS) {
    const inst = built(type, extra), tag = `${type} ${JSON.stringify(extra)}`, box = measure(inst).clone(), all = new THREE.Box3(), meshes = [], parts = new Set(), freed = new Set(), v = new THREE.Vector3(), size = box.getSize(new THREE.Vector3()), slack = 2e-3 * Math.max(...size.toArray());
    inst.object.traverse(o => { if (o.isMesh) { meshes.push(o); parts.add(o.geometry).add(o.material); } });
    assert.ok(meshes.reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count / 3, 0) < 15000, `${tag}: triangles`);
    for (let t = 0.07; t < 12; t += 0.57) {
      pose(inst, t); let low = 1e9;
      for (const o of meshes) for (let i = 0; i < o.geometry.attributes.position.count; i++) { v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z), tag); low = Math.min(low, v.y); all.expandByPoint(v); }
      if (!['flying', 'hanging'].includes(extra.pose)) assert.ok(Math.abs(low - box.min.y) < 0.01 * size.y, `${tag} at ${t}: lowest point ${low - box.min.y} from the floor`);
    }
    assert.ok(box.clone().expandByScalar(slack).containsBox(all), `${tag}: ${JSON.stringify(all)} leaves ${JSON.stringify(box)}`);
    const used = all.getSize(new THREE.Vector3()); for (const k of 'xyz') assert.ok(used[k] > 0.9 * size[k], `${tag}: box too big along ${k}: ${used[k]} of ${size[k]}`);
    const snap = t => { pose(inst, t); return meshes.flatMap(o => [...o.matrixWorld.elements, ...o.geometry.attributes.position.array.slice(0, 600)]); }, there = snap(7.3); snap(2.1); assert.ok(snap(7.3).every((x, i) => x === there[i]), `${tag}: not the same after a jump`);

    const mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()); inst.setColor(0x123456);
    const changed = new Set(mats.filter((m, i) => m.color.getHex() !== was[i])); assert.ok(changed.size > 1 && changed.size < mats.length, `${tag}: ${changed.size} of ${mats.length}`);
    for (const o of meshes) assert.ok(changed.has(o.material) === (type === 'butterfly' ? /^(fore|hind)$/.test(o.name) : o.material.customProgramCacheKey().startsWith('kit-animal-spider') && !(extra.kind !== 'tarantula' && o.material.customProgramCacheKey().endsWith('-3'))), `${tag}: ${o.name || o.material.customProgramCacheKey()}`);
    inst.setGlow(1);
    for (const m of mats) {
      assert.ok(m.emissiveIntensity > 0.3 && m.emissiveIntensity < 0.6, `${tag}: glow ${m.emissiveIntensity}`);
      const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s); if (/^kit-animal/.test(m.customProgramCacheKey())) assert.match(s.fragmentShader, /totalEmissiveRadiance = diffuseColor\.rgb/);
    }
    inst.setGlow(0); for (const m of mats) assert.equal(m.emissiveIntensity, 0);
    for (const x of parts) x.addEventListener('dispose', () => freed.add(x)); inst.dispose(); assert.equal(freed.size, parts.size, `${tag}: parts not freed`);
  }
});

test('spider, butterfly: materials with the same cache key have the same shader text', () => {
  const text = new Map();
  for (const [k, [type, extra]] of VARIANTS.entries()) {
    const inst = built(type, { ...extra, color: ['#3f7fd0', '#c08040'][k % 2] });
    inst.object.traverse(o => { if (!o.isMesh) return; const m = o.material, s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, id = m.customProgramCacheKey(); m.onBeforeCompile(s); const t = s.vertexShader + s.fragmentShader; if (!text.has(id)) text.set(id, t); assert.ok(text.get(id) === t, `${type} ${JSON.stringify(extra)}: "${id}" stands for two shaders`); });
    inst.dispose();
  }
  assert.ok(text.size > 25, `${text.size} shaders`);
});

test('spider: eight legs and eight eyes; feet stand still; in a walk feet on the floor move back at one speed, four or more are down, and legs 1 and 3 step with 2 and 4 of the other side', () => {
  for (const kind of catalog.props.spider.meta.params.kind.values) {
    const still = built('spider', { kind, pose: 'standing' }), feet = (inst, t) => { pose(inst, t); return named(inst, 'leg').map(tip); }, start = feet(still, 0); assert.equal(start.length, 8); assert.equal(named(still, 'eye').length, 8);
    for (const t of [1.3, 4.9, 8.2]) feet(still, t).forEach((p, i) => assert.ok(p.distanceTo(start[i]) < 1e-6, `${kind}: foot ${i} slides`));
    const walker = built('spider', { kind, pose: 'walking' }), floor = start[0].y, dt = 0.01, speeds = [], together = [0, 0];
    for (let t = 0; t < 1.6; t += 0.037) {
      const a = feet(walker, t), b = feet(walker, t + dt), low = Math.min(...a.map(p => p.y)), down = a.map((p, i) => p.y < low + 1e-4 && b[i].y < low + 1e-4); assert.ok(down.filter(Boolean).length >= 4, `${kind} at ${t}: ${down}`); assert.ok(Math.abs(low - floor) < 0.02, 'on the floor');
      a.forEach((p, i) => { if (down[i]) speeds.push(p.distanceTo(b[i]) / dt); });
      const set = [0, 2, 5, 7].filter(i => !down[i]).length, other = [1, 3, 4, 6].filter(i => !down[i]).length; if (set && other) together[0]++; else together[1]++;
    }
    assert.ok(Math.max(...speeds) - Math.min(...speeds) < 1e-3 * Math.max(...speeds), `${kind}: ${Math.min(...speeds)} to ${Math.max(...speeds)}`); assert.equal(together[0], 0, `${kind}: both sets of four in the air at once`);
    const hung = built('spider', { kind, pose: 'hanging' }); for (const t of [0, 5]) { pose(hung, t); const line = named(hung, 'thread')[0], end = new THREE.Vector3(0, -5.25, 0).applyMatrix4(line.matrixWorld), v = new THREE.Vector3(); let near = 9; hung.object.traverse(o => { if (o.isMesh && o !== line && o.material.customProgramCacheKey().endsWith('-5')) for (let i = 0; i < o.geometry.attributes.position.count; i++) near = Math.min(near, v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld).distanceTo(end)); }); assert.ok(near < 0.4, `${kind}: thread ends ${near} from the spinnerets`); }
    for (const x of [still, walker, hung]) x.dispose();
  }
});

test('spider: the legs of a hanging tarantula touch neither each other nor the body', () => {
  const inst = built('spider', { kind: 'tarantula', pose: 'hanging' }), legs = named(inst, 'leg'), body = [], v = new THREE.Vector3(); assert.equal(legs.length, 8);
  inst.object.traverse(o => { if (o.isMesh && o.geometry.index && !['leg', 'palp', 'thread'].includes(o.name)) body.push(o); });
  // The rings of a leg as balls, without the part next to the hip.
  const rings = o => { const p = o.geometry.attributes.position, n = o.geometry.attributes.aC.getZ(p.count - 1) + 1, out = []; for (let k = 0; k + n <= p.count; k += n) { const q = Array.from({ length: n }, (_, j) => new THREE.Vector3().fromBufferAttribute(p, k + j).applyMatrix4(o.matrixWorld)), c = q.reduce((s, w) => s.addScaledVector(w, 1 / n), new THREE.Vector3()); out.push({ c, r: Math.max(...q.map(w => w.distanceTo(c))) }); } return out.slice(Math.ceil(out.length * 0.3)); };
  for (let t = 0; t < 12; t += 1.1) {
    pose(inst, t); const all = legs.map(rings); let gap = 9, near = 9;
    all.forEach((a, x) => all.slice(x + 1).forEach(b => { for (const p of a) for (const q of b) gap = Math.min(gap, p.c.distanceTo(q.c) - p.r - q.r); }));
    for (const o of body) for (let p = o.geometry.attributes.position, i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); for (const q of all.flat()) near = Math.min(near, v.distanceTo(q.c) - q.r); }
    assert.ok(gap > 0.4 && near > 0.3, `at ${t}: ${gap} between legs, ${near} from the body`);
  }
});

test('spider: no leg of a jumping spider goes through one of its eight eyes', () => {
  const line = new THREE.Line3(), near = new THREE.Vector3();
  for (const p of ['standing', 'walking', 'hanging']) {
    const inst = built('spider', { kind: 'jumping', pose: p }), legs = named(inst, 'leg'), eyes = named(inst, 'eye');
    for (let t = 0; t < (p === 'walking' ? 1.4 : 12); t += p === 'walking' ? 0.05 : 1.1) {
      pose(inst, t);
      for (const o of legs) {
        const a = o.geometry.attributes.position, n = o.geometry.attributes.aC.getZ(a.count - 1) + 1, rings = Array.from({ length: a.count / n }, (_, k) => { const q = Array.from({ length: n }, (_, j) => new THREE.Vector3().fromBufferAttribute(a, k * n + j).applyMatrix4(o.matrixWorld)), c = q.reduce((s, w) => s.addScaledVector(w, 1 / n), new THREE.Vector3()); return [c, Math.max(...q.map(w => w.distanceTo(c)))]; });
        for (const e of eyes) { const c = new THREE.Vector3().setFromMatrixPosition(e.matrixWorld); for (let k = 1; k < rings.length; k++) { line.set(rings[k - 1][0], rings[k][0]).closestPointToPoint(c, true, near); const gap = near.distanceTo(c) - e.scale.x - Math.max(rings[k - 1][1], rings[k][1]); assert.ok(gap > 0.05, `${p} at ${t}: ${gap}`); } }
      }
    }
  }
});

test('a colour change starts from the natural colour (meta.ownColor) and ends at the colour asked for; props without it start as before', () => {
  const start = (type, extra, to) => { const { show, errors } = resolve({ format: 1, title: 't', voice: { audio: 'voice.mp3', words: 'words.json' }, shots: [{ id: 'only', env: 'space', props: [{ id: 'it', type, ...extra }], ...(to ? { actions: [{ do: 'color', prop: 'it', at: { time: 0 }, to, over: 1 }] } : {}) }] }, WORDS.slice(0, 24)); assert.deepEqual(errors, []); return makeShotState(show.shots[0], catalog); };
  for (const [type, field] of [['butterfly', 'species'], ['snake', 'kind'], ['frog', 'kind']]) for (const kind of catalog.props[type].meta.params[field].values) for (const to of ['#101010', '#cccccc', '#ffffff']) {
    const s = start(type, { [field]: kind }, to), own = new THREE.Color(catalog.props[type].meta.ownColor({ [field]: kind })).getHex(), end = parseInt(to.slice(1), 16), t0 = s.propAt('it', 0).color;
    assert.equal(t0, own, `${type} ${kind}`); assert.equal(s.propAt('it', 3).color, end);
    for (let t = 0, last = own; t <= 1.5; t += 0.1) { const c = s.propAt('it', t).color; for (const b of [16, 8, 0]) { const at = x => (x >> b) & 255, way = Math.sign(at(end) - at(own)); assert.ok((at(c) - at(last)) * way >= 0 && (at(end) - at(c)) * way >= 0, `${type} ${kind} to ${to} at ${t}: ${c.toString(16)}`); } last = c; }
  }
  for (const [type, { meta }] of Object.entries(catalog.props)) if (!meta.ownColor && meta.params.color && !meta.stageSpace) assert.equal(start(type, {}).propAt('it', 0).color, parseColor(meta.params.color.default) ?? 0xffffff, type);
});

test('butterfly: brush-footed kinds stand on four legs, the swallowtail on six, without sliding; wings cut neither each other nor the body; tops and undersides differ', () => {
  const ray = new THREE.Raycaster(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  for (const species of catalog.props.butterfly.meta.params.species.values) for (const style of ['flying', 'closed', 'open']) {
    const inst = built('butterfly', { species, pose: style }), tag = `${species} ${style}`, body = named(inst, 'fore')[0].parent.parent;
    assert.deepEqual(['fore', 'hind', 'leg', 'tiny leg', 'antenna'].map(n => named(inst, n).length), species === 'swallowtail' ? [2, 2, 6, 0, 2] : [2, 2, 4, 2, 2]);
    if (style !== 'flying') { const at = t => { pose(inst, t); return named(inst, 'leg').map(tip); }, start = at(0); for (const t of [1.7, 5.2]) at(t).forEach((p, i) => { assert.ok(p.distanceTo(start[i]) < 1e-6, `${tag}: foot slides`); assert.ok(p.y - start[0].y < 1e-6); }); }
    for (const t of style === 'flying' ? [0.03, 0.125, 0.2, 0.31, 0.375, 0.44] : [0, 1, 3, 9]) {
      pose(inst, t); const back = body.matrixWorld.clone().invert(); let over = 0;
      for (const o of [...named(inst, 'fore'), ...named(inst, 'hind')]) {
        const P = o.geometry.attributes.position, side = o.parent.scale.z, toBody = back.clone().multiply(o.matrixWorld);
        for (let i = 0; i < P.count; i++) {
          const far = P.getZ(i); v.fromBufferAttribute(P, i).applyMatrix4(toBody); assert.ok(v.z * side > 0, `${tag} at ${t}: ${o.name} wing reaches the other side`);
          if (far > 1) assert.ok(v.x > 2 || Math.hypot(v.y + (v.x < -1.6 ? 0.1 : 0), v.z) > (v.x < -9.5 ? 0 : v.x < -1.7 ? 0.95 : 1.4 * Math.sqrt(Math.max(0, 1 - (v.x / 2.2) ** 2))), `${tag} at ${t}: ${o.name} wing in the body at ${v.toArray()}`);
        }
      }
      const [fore] = named(inst, 'fore'), hind = named(inst, 'hind')[0].geometry.attributes.position, flat = new THREE.Mesh(fore.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      for (let i = 0; i < hind.count; i += 7) { ray.set(v.fromBufferAttribute(hind, i).add(new THREE.Vector3(0, -20, 0)), up); const hit = ray.intersectObject(flat)[0]; if (hit) { over++; assert.ok(hit.point.y > hind.getY(i) + 0.05, `${tag} at ${t}: wings cross`); } }
      assert.ok(over > 5, `${tag}: the two wings of a side overlap (${over})`);
    }
    for (const n of ['fore', 'hind']) { const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; named(inst, n)[0].material.onBeforeCompile(s); assert.match(s.fragmentShader, /up = gl_FrontFacing/); }
    inst.dispose();
  }
});
