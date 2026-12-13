// Every prop and environment builds in Node (no browser), runs its update, and props are normalised to the unit box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { buildProp, measure, propEndpoint } from '../kit/engine/stage.js';
import { arrange } from '../kit/props/lattice.js';
import { walkLegs } from '../kit/props/lib/quadruped.js';
import { makeShotState } from '../kit/engine/state.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';
import fs from 'node:fs';
import path from 'node:path';
import { resolve, WORDS, REPO } from './helpers.mjs';

const words = WORDS.slice(0, 24);

// A one-shot show with this prop (and a helper ball for props that point at another prop).
function showWith(type, extra = {}) {
  return { format: 1, title: 't', voice: { audio: 'voice.mp3', words: 'words.json' }, shots: [{
    id: 'only', env: 'space',
    props: [{ id: 'it', type, ...extra }, { id: 'other', type: 'ball', at: 'right' }],
  }] };
}

for (const [name, mod] of Object.entries(catalog.props)) {
  test(`prop ${name}: meta is complete`, () => {
    const m = mod.meta;
    assert.equal(m.name, name);
    assert.ok(m.summary && m.summary.length < 140, 'one-line summary');
    for (const [k, spec] of Object.entries(m.params)) {
      assert.ok(spec.doc, `${name}.${k} has a doc`);
      assert.ok('default' in spec, `${name}.${k} has a default`);
    }
    for (const [k, a] of Object.entries(m.animatable || {})) assert.ok(a.min <= a.default && a.default <= a.max && a.doc, `${name}.${k}`);
  });

  test(`prop ${name}: builds in Node, updates, and fits the unit box`, () => {
    const extra = mod.meta.stageSpace ? { from: 'left', to: 'other' } : {};
    const { show, errors } = resolve(showWith(name, extra), words);
    assert.deepEqual(errors, []);
    const shot = show.shots[0];
    const pr = buildProp(shot.props[0], shot, catalog, '#ffe14d');
    if (!mod.meta.stageSpace) {
      // Measured with its normaliser (before any update turns it), the largest side is 1 and it is centred.
      pr.wrapper.updateWorldMatrix(true, true);
      const box = measure(pr.inst);
      const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      assert.ok(Math.abs(Math.max(size.x, size.y, size.z) - 1) < 1e-3, `${name} largest side ${Math.max(size.x, size.y, size.z)}`);
      assert.ok(c.length() < 1e-3, `${name} centred, got ${c.toArray()}`);
    }
    const state = makeShotState(shot, catalog);
    for (const t of [0, 1.5, 3]) {
      const st = state.propAt('it', t);
      if (pr.inst.update) pr.inst.update(t, st);
    }
    if (pr.inst.dispose) pr.inst.dispose();
  });
}

test('prop variants build: planet looks, rings, particle shapes and looks, box finishes, iceberg tank, hex lattice, lightning from/to', () => {
  const cases = [
    ...['earth', 'moon', 'mars', 'gas', 'ice', 'lava'].map(look => ['planet', { look, rings: look === 'gas' }]),
    ...['sphere', 'box', 'ring', 'stream'].map(shape => ['particles', { shape, look: shape === 'ring' ? 'dots' : 'balls', count: 40 }]),
    ['iceberg', { tank: true }], ['lattice', { arrangement: 'hex' }], ['lattice', { arrangement: 'hex', count: 5 }], ['lightning', { from: 'left', to: 'other' }],
    ['box', { finish: 'metal', width: 0.3 }], ['ball', { finish: 'facets' }], ['sun', { rays: false }],
    ['kidney', { cut: true }], ['tooth', { cut: true }], ['blood_cell', { count: 6 }], ['bacteria', { count: 5 }],
    ['ear', { cut: true }], ['nose', { cut: true }], ['skin_layers', { skin: 'palm' }], ['skin_layers', { goosebumps: 1, sweat: 1 }],
    ['hand', { pose: 'pinch', to: 'thumbs_up', blend: 0.5 }], ['hand', { pose: 'peace', to: 'point', blend: 1 }],
  ];
  for (const [type, extra] of cases) {
    const { show, errors } = resolve(showWith(type, extra), words);
    assert.deepEqual(errors, [], `${type} ${JSON.stringify(extra)}`);
    const shot = show.shots[0];
    const pr = buildProp(shot.props[0], shot, catalog, '#ffe14d');
    if (pr.inst.update) pr.inst.update(1, makeShotState(shot, catalog).propAt('it', 1));
  }
});

for (const [name, mod] of Object.entries(catalog.envs)) {
  test(`env ${name}: builds in Node with key/fill/rim lights, fog and a background colour`, () => {
    const params = Object.fromEntries(Object.entries(mod.meta.params).map(([k, s]) => [k, s.default]));
    const variants = [params];
    for (const [k, s] of Object.entries(mod.meta.params)) if (s.type === 'enum') for (const v of s.values) variants.push({ ...params, [k]: v });
    for (const p of variants) {
      const env = mod.build(p, { THREE, mat, scale: 1.5, rng: makeRng(1), color: () => 0x2ec4b6 });
      assert.ok(env.object.isObject3D);
      assert.ok(env.lights.length >= 3, 'key, fill and rim');
      assert.ok(env.lights.filter(l => l.isDirectionalLight).length >= 3);
      assert.ok(env.fog, 'haze');
      assert.equal(typeof env.background, 'number');
      env.update(1.2, { position: [0, 1, 8], target: [0, 0, 0], distance: 8 });
    }
  });
}

test('every three/addons import in kit/ has its file in kit/vendor/addons (else the page 404s while Node passes)', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
  for (const file of walk(path.join(REPO, 'kit')).filter(f => f.endsWith('.js'))) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/from 'three\/addons\/([^']+)'/g)) {
      assert.ok(fs.existsSync(path.join(REPO, 'kit', 'vendor', 'addons', m[1])), `${path.relative(REPO, file)} imports three/addons/${m[1]}: copy it into kit/vendor/addons/`);
    }
  }
});

test('iceberg: never a water box (tank or not); tank keeps its size box so shows place it the same', () => {
  const inst = extra => {
    const { show } = resolve(showWith('iceberg', extra), words), shot = show.shots[0];
    return buildProp(shot.props[0], shot, catalog, '#ffe14d').inst;
  };
  const boxes = i => { let n = 0; i.object.traverse(o => { if (o.geometry && /^Box/.test(o.geometry.type)) n++; }); return n; };
  assert.equal(boxes(inst({})), 0);
  const tank = inst({ tank: true });
  assert.equal(boxes(tank), 0);
  assert.deepEqual([tank.bounds.min.toArray(), tank.bounds.max.toArray()], [[-0.48, -0.8, -0.4], [0.48, 0.32, 0.4]]);
  // the soft sea is wider than the size box but must not count towards it
  const seas = [], ices = [];
  tank.object.traverse(o => {
    if (o.isMesh && /^iceberg-sea-/.test(o.name)) seas.push(o);
    else if (o.isMesh && o.material.customProgramCacheKey?.() === 'kit-rim-iceberg-sea') ices.push(o);
  });
  assert.deepEqual(seas.map(o => o.name).sort(), ['iceberg-sea-body', 'iceberg-sea-surface']);
  for (const o of seas) {
    assert.equal(o.userData.noBounds, true);
    assert.ok(o.material.isShaderMaterial);
    for (const u of ['uColor', 'uAlpha', 'uOpacity']) assert.ok(o.material.uniforms[u], u);
    assert.match(o.material.vertexShader, /gl_Position/);
    assert.match(o.material.fragmentShader, /uniform float uOpacity;[\s\S]*gl_FragColor = vec4\(uColor, uAlpha \* uOpacity \* f\)/);
    assert.doesNotMatch(o.material.fragmentShader, /pow\(/);
  }
  // the ice is tinted below the waterline: running its shader hook on a stub inserts the waterline code
  assert.ok(ices.length >= 1);
  const stub = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <opaque_fragment>' };
  ices[0].material.onBeforeCompile(stub, {});
  assert.ok(stub.uniforms.uToProp && stub.uniforms.uWater);
  assert.match(stub.vertexShader, /vPropY = \(uToProp \* modelMatrix/);
  assert.match(stub.fragmentShader, /uniform vec3 uWater;[\s\S]*outgoingLight = mix\(outgoingLight, seen, under\);\n#include <opaque_fragment>/);
});

const degrees = (atoms, pairs) => { const d = atoms.map(() => 0); for (const [a, b] of pairs) { d[a]++; d[b]++; } return d; };
const tally = d => d.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});

test('lattice: cubic atoms and pairs equal the old algorithm; hex bonds are 1 to 4 per atom, mostly 3 to 4', () => {
  // cubic, count 3 (the old grid, centred): 27 atoms in i, j, k order; each links on to +i, +j, +k
  const c = arrange('cubic', 3);
  assert.equal(c.atoms.length, 27); assert.equal(c.pairs.length, 54);
  assert.deepEqual(c.atoms.slice(0, 4), [[-1, -1, -1], [-1, -1, 0], [-1, -1, 1], [-1, 0, -1]]);
  assert.deepEqual(c.atoms[13], [0, 0, 0]); assert.deepEqual(c.atoms[26], [1, 1, 1]);
  assert.deepEqual(c.pairs.slice(0, 6), [[0, 9], [0, 3], [0, 1], [1, 10], [1, 4], [1, 2]]);
  assert.deepEqual(c.pairs.at(-1), [25, 26]);
  assert.deepEqual(tally(degrees(c.atoms, c.pairs)), { 3: 8, 4: 12, 5: 6, 6: 1 });
  // hex: a finite flake, so the 2 corner atoms have 1 bond and edge atoms 2; none is loose and none has more than 4
  for (const [N, atoms, pairs, want] of [[3, 16, 20, { 1: 2, 2: 6, 3: 6, 4: 2 }], [4, 36, 51, { 1: 2, 2: 10, 3: 16, 4: 8 }], [5, 64, 96, { 1: 2, 2: 14, 3: 30, 4: 18 }]]) {
    const h = arrange('hex', N), d = degrees(h.atoms, h.pairs);
    assert.equal(h.atoms.length, atoms); assert.equal(h.pairs.length, pairs);
    assert.deepEqual(tally(d), want);
    assert.ok(Math.min(...d) >= 1 && Math.max(...d) <= 4);
    assert.ok(d.filter(x => x >= 3).length >= atoms / 2, `hex ${N}: at least half the atoms have 3 to 4 bonds`);
  }
});

test('lattice: spacing opens it smoothly (cubic and hex)', () => {
  for (const arrangement of ['cubic', 'hex']) {
    const { show } = resolve(showWith('lattice', { arrangement }), words), shot = show.shots[0];
    const pr = buildProp(shot.props[0], shot, catalog, '#ffe14d'), state = makeShotState(shot, catalog);
    const size = sp => {
      const st = state.propAt('it', 0); st.params = { ...st.params, spacing: sp }; pr.inst.update(0, st);
      return new THREE.Box3().setFromObject(pr.inst.object.children[0]).getSize(new THREE.Vector3()).length();
    };
    const a = size(0.1), b = size(0.5), c = size(1);
    assert.ok(a < b && b < c, `${arrangement} opens with spacing: ${a} ${b} ${c}`);
  }
  const { show } = resolve(showWith('lattice', { arrangement: 'hex', count: 4 }), words), shot = show.shots[0];
  const pr = buildProp(shot.props[0], shot, catalog, '#ffe14d');
  assert.equal(pr.inst.object.children[0].children.filter(o => o.isMesh).length, 36);   // 2 layers x 3x3 cells x 2 atoms
});

test('lightning with only one of from/to is a clear error', () => {
  for (const extra of [{ from: 'left' }, { to: 'left' }]) {
    const { errors } = resolve(showWith('lightning', extra), words);
    assert.ok(errors.some(e => /needs both "from" and "to"/.test(e.message)), JSON.stringify(extra));
  }
  assert.deepEqual(resolve(showWith('lightning', { from: 'left', to: 'other' }), words).errors, []);
});

test('lightning from/to: the drawn bolt reaches both stage points, whatever the prop placement', () => {
  const { show, errors } = resolve(showWith('lightning', { from: [-1, 2, 0], to: [1.5, -1, 0], at: 'left', size: 0.4 }), words);
  assert.deepEqual(errors, []);
  const shot = show.shots[0], pr = buildProp(shot.props[0], shot, catalog, '#ffe14d'), state = makeShotState(shot, catalog);
  const st = state.propAt('it', 1);
  pr.wrapper.position.set(...st.position); pr.wrapper.scale.setScalar(shot.props[0].size);
  pr.inst.update(1, st);
  pr.wrapper.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  pr.inst.object.traverseVisible(o => { if (o.isMesh && o.material.opacity > 0.9 && !o.userData.noBounds) box.expandByObject(o); });
  for (const p of [[-1, 2, 0], [1.5, -1, 0]]) assert.ok(box.distanceToPoint(new THREE.Vector3(...p)) < 0.15, `bolt reaches ${p}: box ${box.min.toArray()} ${box.max.toArray()}`);
});

test('hail, debris and brain: no param is named like a prop field, so "size" and "glow" scale and glow the whole prop', () => {
  const fields = ['id', 'type', 'at', 'size', 'rotate', 'hidden', 'glow', 'startsHidden', 'floats', 'stageSpace'];
  for (const [name, mod] of Object.entries(catalog.props)) {
    for (const k of Object.keys({ ...mod.meta.params, ...(mod.meta.animatable || {}) })) assert.ok(!fields.includes(k) || (name === 'fire' && k === 'size')  /* fire.size is approved and documented in show_system.md */, `${name} has a param named "${k}", the same as a prop field`);
  }
  for (const [type, param, def] of [['hail', 'stone', 0.03], ['round_hail', 'stone', 0.03], ['debris', 'chunk', 0.12]]) {
    const { show, errors } = resolve(showWith(type, { size: 1.2 }), words);
    assert.deepEqual(errors, [], `${type} accepts size 1.2`);
    const p = show.shots[0].props[0];
    assert.equal(p.size, 1.2);                       // the whole prop is scaled up ...
    assert.equal(p.params[param], def);              // ... and the single stone or chunk keeps its own size
    assert.ok(resolve(showWith(type, { [param]: 0.5 }), words).errors.length > 0, `${type}.${param} still has its own range`);
    const shot = show.shots[0], pr = buildProp(p, shot, catalog, '#ffe14d');
    assert.ok(pr.inst.object && pr.halfHeight > 0);
  }
  const { errors } = resolve(showWith('brain', { glow: 0.5, pulse: 'red' }), words);
  assert.deepEqual(errors, []);
});

test('a point param naming a prop gets that prop\'s drawn centre and half-height: a bolt runs from the cloud underside to the target top', () => {
  const show = { format: 1, title: 't', voice: { audio: 'voice.mp3', words: 'words.json' }, shots: [{
    id: 'only', env: 'sky',
    props: [{ id: 'cl', type: 'cloud', at: [0, 1.6, 0], size: 1.2 }, { id: 'gnd', type: 'terrain', at: [0, 0, 0], size: 2.5 },
            { id: 'it', type: 'lightning', from: 'cl', to: 'gnd' }],
  }] };
  const { show: s, errors } = resolve(show, words);
  assert.deepEqual(errors, []);
  const shot = s.shots[0], ground = shot.env.ground;
  assert.ok(ground, 'the sky env has a ground');
  const [cl, gnd, bolt] = shot.props.map(p => buildProp(p, shot, catalog, '#ffe14d'));
  const state = makeShotState(shot, catalog), t = 1;
  const sc = state.propAt('cl', t), sg = state.propAt('gnd', t);
  const from = propEndpoint(cl, sc, ground), to = propEndpoint(gnd, sg, ground);
  // the terrain stands on the ground: its drawn centre is half its own height above y = 0 (not half a unit box)
  assert.ok(Math.abs(to.at[1] - to.half) < 1e-6 && to.half > 0 && to.half < 0.5 * 2.5, `terrain centre ${to.at[1]}, half ${to.half}`);
  assert.deepEqual(from.at, sc.position);          // a floating cloud is where its state says
  const st = state.propAt('it', t);
  st.points = { from: { ...st.points.from, ...from }, to: { ...st.points.to, ...to } };
  bolt.wrapper.position.set(...st.position); bolt.wrapper.scale.setScalar(shot.props[2].size);
  bolt.inst.update(t, st);
  bolt.wrapper.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  bolt.inst.object.traverseVisible(o => { if (o.isMesh && o.material.opacity > 0.9 && !o.userData.noBounds) box.expandByObject(o); });
  const top = from.at[1] - from.half * 0.35, bottom = to.at[1] + to.half * 0.75;   // lightning.js: belly of the cloud, top of the target
  assert.ok(Math.abs(box.max.y - top) < 0.15, `bolt starts at the cloud underside ${top}, box top ${box.max.y}`);
  assert.ok(Math.abs(box.min.y - bottom) < 0.15, `bolt ends on the target top ${bottom}, box bottom ${box.min.y}`);
});

test('lattice: a hex block stands on a ground (never clipped by the floor); cubic still floats as approved', () => {
  const floats = extra => resolve(showWith('lattice', extra), words).show.shots[0].props[0].floats;
  assert.equal(floats({}), true);
  assert.equal(floats({ arrangement: 'cubic' }), true);
  assert.equal(floats({ arrangement: 'hex' }), false);
});

test('lightning from cloud to tree: framing, measured box and QA box follow the drawn bolt, not the unit box at "at"', () => {
  const show = { format: 1, title: 't', voice: { audio: 'voice.mp3', words: 'words.json' }, shots: [{
    id: 'only', env: 'sky', camera: { focus: ['bolt'] },
    props: [{ id: 'cl', type: 'cloud', at: [-1, 2.2, 0] }, { id: 'tr', type: 'tree', at: [1.2, 0, 0] }, { id: 'bolt', type: 'lightning', from: 'cl', to: 'tr', at: [5, 5, 0] }],
  }] };
  const { show: s, errors } = resolve(show, words);
  assert.deepEqual(errors, []);
  const shot = s.shots[0], ground = shot.env.ground;
  const [cl, tr, bolt] = shot.props.map(p => buildProp(p, shot, catalog, '#ffe14d'));
  const state = makeShotState(shot, catalog), t = 1;
  // camera focus on the bolt frames both ends (the same sphere as framing cloud + tree), not the empty point "at"
  const fb = state.frameOf(['bolt'], 0, 2), fp = state.frameOf(['cl', 'tr'], 0, 2);
  assert.ok(Math.abs(fb.radius - fp.radius) < 1e-6 && fb.center.every((c, i) => Math.abs(c - fp.center[i]) < 1e-6), JSON.stringify({ fb, fp }));
  // measured box contains the drawn endpoints (cloud belly, tree top)
  const sc = state.propAt('cl', t), st3 = state.propAt('tr', t), st = state.propAt('bolt', t);
  const from = propEndpoint(cl, sc, ground), to = propEndpoint(tr, st3, ground);
  st.points = { from: { ...st.points.from, ...from }, to: { ...st.points.to, ...to } };
  bolt.wrapper.position.set(...st.position); bolt.wrapper.scale.setScalar(shot.props[2].size);
  bolt.inst.update(t, st);
  const box = measure(bolt.inst);
  for (const p of [[from.at[0], from.at[1] - from.half * 0.35, 0], [to.at[0], to.at[1] + to.half * 0.75, 0]]) {
    assert.ok(box.distanceToPoint(new THREE.Vector3(...p)) < 0.3, `box ${box.min.toArray()} ${box.max.toArray()} contains ${p}`);
  }
  assert.ok(box.min.x < -0.5 && box.max.x > 1, 'box spans the cloud-to-tree width, not the unit box');
  assert.ok(!box.containsPoint(new THREE.Vector3(5, 5, 0)), 'box is not at "at"');
});

// Round 6 prop fixes.
function built(type, extra, env = 'space') {
  const show = showWith(type, extra); show.shots[0].env = env;
  const { show: s, errors } = resolve(show, words); assert.deepEqual(errors, []);
  const shot = s.shots[0];
  return { shot, pr: buildProp(shot.props[0], shot, catalog, '#ffe14d'), state: makeShotState(shot, catalog) };
}
const frame = (pr, params, extra = {}) => pr.inst.update(1, { params, opacity: 1, points: {}, ...extra });

test('skin_layers, hand, ear, nose: finite, inside their bounds and under 15000 triangles in every variant; colour reaches only the skin', () => {
  const poses = ['open', 'relaxed', 'fist', 'point', 'pinch', 'peace', 'thumbs_up'];
  const variants = [['skin_layers', {}], ['skin_layers', { skin: 'palm' }], ['ear', {}], ['ear', { cut: true }], ['nose', {}], ['nose', { cut: true }],
    ...poses.map((pose, i) => ['hand', { pose, to: poses[(i + 1) % poses.length] }]), ['hand', { pose: 'pinch', to: 'thumbs_up' }], ['hand', { pose: 'open', to: 'fist' }]];
  // A hand reaches furthest somewhere between two poses, so it is checked at many blends (not the ones its own box is measured at).
  const many = Array.from({ length: 62 }, (_, i) => i / 61);
  for (const [type, extra] of variants) {
    const { pr } = built(type, extra), tag = `${type} ${JSON.stringify(extra)}`, box = measure(pr.inst).clone().expandByScalar(1e-3), v = new THREE.Vector3(), colors = () => {
      const m = new Map(); pr.inst.object.traverse(o => { if (o.material) m.set(o.material, o.material.color.getHex()); }); return m;
    };
    for (const k of type === 'hand' ? many : [0, 0.5, 1]) {
      if (pr.inst.update) frame(pr, { blend: k, goosebumps: k, sweat: k, sound: k, air: k });
      pr.inst.object.updateMatrixWorld(true);
      let tris = 0;
      pr.inst.object.traverse(o => {
        if (!o.isMesh) return;
        const p = o.geometry.attributes.position; tris += (o.geometry.index ? o.geometry.index.count : p.count) / 3;
        let skip = false; for (let q = o; q; q = q.parent) skip ||= !!q.userData.noBounds;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
          if (!Number.isFinite(v.x + v.y + v.z)) assert.fail(`${tag}: not a number`);
          if (!skip && o.visible && !box.containsPoint(v)) assert.fail(`${tag} at ${k}: ${v.toArray()} is outside ${box.min.toArray()} ${box.max.toArray()}`);
        }
      });
      assert.ok(tris < 15000, `${tag}: ${tris} triangles`);
    }
    const before = colors(); pr.inst.setColor(0x123456);
    const changed = [...colors()].filter(([m, h]) => h !== before.get(m)).length;
    assert.ok(changed >= 1 && (before.size < 3 || changed <= 2), `${tag}: ${changed} of ${before.size} materials changed`);
    pr.inst.dispose();
  }
});

test('ear, nose: the size box fits; in the cut view the skin on the cut face follows the colour, paint keeps its colours in a glow, the ear canal is open and the head has no hole', () => {
  for (const [type, cut] of [['ear', false], ['ear', true], ['nose', false], ['nose', true]]) {
    const { pr } = built(type, { cut }), { inst } = pr, box = measure(inst), real = new THREE.Box3(), v = new THREE.Vector3(), mats = new Set(), shells = [];
    inst.object.traverse(o => {
      if (!o.isMesh) return;
      mats.add(o.material);
      if (o.material.map || o.material.vertexColors || !cut) shells.push(o);
      if (!o.userData.noBounds) for (let i = 0; i < o.geometry.attributes.position.count; i++) real.expandByPoint(v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld));
    });
    if (cut) { box.max.z = real.max.z; }                          // measured as if whole on purpose, so the cut face stays in the middle
    const off = Math.max(box.min.distanceTo(real.min), box.max.distanceTo(real.max));
    assert.ok(off < 0.01, `${type} cut ${cut}: the box is ${off} larger than the prop (the prop is 1 in size)`);

    // Glow: textures and vertex colours must be in it, and it must go out again.
    const code = m => { const s = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s); return s; };
    mat.setGlow(inst.object, 1);
    for (const m of mats) if (m.map || m.vertexColors) assert.match(code(m).fragmentShader, /totalEmissiveRadiance \*= (vColor|diffuseColor\.rgb);/, `${type} cut ${cut}: painted part glows in one flat colour`);
    mat.setGlow(inst.object, 0);
    for (const m of mats) assert.equal(m.emissiveIntensity * m.emissive.getHex(), 0, `${type} cut ${cut}: glow stays on`);
    if (!cut) { inst.dispose(); continue; }

    const ray = (from, dir) => new THREE.Raycaster(inst.object.localToWorld(new THREE.Vector3(...from)), new THREE.Vector3(...dir).normalize()).intersectObjects(shells, false);
    // What the cut face looks like 1 mm inside its edge, from the front: skin there, bone further in.
    const colour = (x, y) => {
      const [hit] = ray([x, y, 60], [0, 0, -1]), { map } = hit.object.material, w = map.image.width, o = 4 * (Math.floor(hit.uv.y * w) * w + Math.floor(hit.uv.x * w)), px = map.image.data, k = px[o + 3] / 255;
      const skin = code(hit.object.material).uniforms.uSkin?.value.toArray() ?? [1, 1, 1];
      return skin.map((s, q) => px[o + q] / 255 * (1 - k + k * s));
    };
    const [skinAt, boneAt] = type === 'ear' ? [[15, 27], [60, 25]] : [[-16, 0], [60, 40]];
    const version = [...mats].find(m => m.map).map.version, seen = [0xff0000, 0x7f007f, 0x0000ff].map(h => { inst.setColor(h); return [colour(...skinAt), colour(...boneAt)]; });
    assert.ok(seen[0][0][0] > 0.5 && seen[0][0][2] < 0.05 && seen[2][0][2] > 0.5 && seen[2][0][0] < 0.05, `${type}: skin on the cut face ${JSON.stringify(seen)}`);
    assert.ok(seen[1][0][0] < seen[0][0][0] && seen[1][0][0] > seen[2][0][0], `${type}: halfway between two colours it is halfway`);
    assert.deepEqual(seen[0][1], seen[2][1], `${type}: bone keeps its colour`);
    assert.equal([...mats].find(m => m.map).map.version, version, `${type}: no texture is rebuilt for a colour`);

    if (type === 'ear') for (let x = 4; x < 28; x++) assert.ok(inst.object.worldToLocal(ray([x, -3, 60], [0, 0, -1])[0].point).z < -1, `ear canal is closed at x ${x}`);
    for (const m of shells) m.material.side = THREE.DoubleSide;   // so a ray also meets a wall from behind
    if (type === 'nose') for (let x = 5; x <= 10; x++) for (let z = -5; z < 0; z++) assert.ok(ray([x, 38, z], [0, 1, 0]).length, `hole in the head above ${x}, ${z}`);
    inst.dispose();
  }
});

test('ear: in a scaled, moved and turned scene every sound ring faces along its path, smoothly; a sound below 0 is silence', () => {
  const { pr } = built('ear', { cut: true }), { object, update } = pr.inst, rings = [], centre = m => m.getWorldPosition(new THREE.Vector3()), axis = m => m.getWorldDirection(new THREE.Vector3());
  object.traverse(o => { if (o.geometry?.type === 'TorusGeometry' && o.position.lengthSq() > 0) rings.push(o); });
  const waves = rings.filter(o => rings.filter(q => q.geometry === o.geometry).length === 3);
  assert.equal(waves.length, 3);
  pr.wrapper.position.set(3, -2, 5); pr.wrapper.rotation.set(0.3, 40 * Math.PI / 180, 0.1); pr.wrapper.scale.setScalar(1.7);
  const at = (t, sound = 1) => { update(t, { params: { sound } }); pr.wrapper.updateMatrixWorld(true); };
  let seen = 0;
  for (let t = 0; t < 1.8; t += 0.05) for (const m of waves) {
    at(t); if (!m.visible) continue;
    const a = centre(m), facing = axis(m);
    at(t + 0.002); const way = centre(m).sub(a).normalize(), off = facing.angleTo(way) * 180 / Math.PI;
    assert.ok(off < 2, `ring at t ${t.toFixed(2)} is turned ${off.toFixed(0)} degrees off its path`);
    assert.ok(facing.angleTo(axis(m)) < 0.02, `ring flips at t ${t.toFixed(2)}`);
    seen++;
  }
  assert.ok(seen > 80, `${seen} visible rings checked`);
  at(1, -0.1); for (const m of waves) assert.ok(!m.visible && Number.isFinite(m.scale.x));
  pr.inst.dispose();
});

test('nose: the mesh follows its smooth surface at the rim of the face patch (no chips)', () => {
  const { pr } = built('nose', {}), g = pr.inst.object.children[0].geometry, { position, normal } = g.attributes, read = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i);
  let worst = 0;
  for (let i = 0; i < g.index.count; i += 3) {
    const ids = [0, 1, 2].map(q => g.index.array[i + q]), [a, b, c] = ids.map(k => read(position, k)), face = b.sub(a).cross(c.sub(a));
    if (face.length() > 1e-3) for (const k of ids) worst = Math.max(worst, face.angleTo(read(normal, k)) * 180 / Math.PI);
  }
  assert.ok(worst < 50, `a triangle is tilted ${worst.toFixed(0)} degrees off the surface`);
  pr.inst.dispose();
});

test('skin_layers: the vessel to the hair bulb joins the artery and the bulb at every goosebumps value, and moves smoothly', () => {
  const { pr } = built('skin_layers', {}), { object } = pr.inst, reds = [];
  object.traverse(o => { if (o.material?.color.getHex() === 0xc9303c) reds.push(o); });
  const points = o => Array.from({ length: o.geometry.attributes.position.count }, (_, i) => object.worldToLocal(o.localToWorld(new THREE.Vector3().fromBufferAttribute(o.geometry.attributes.position, i))));
  const size = o => o.geometry.attributes.position.count, bulb = reds.find(o => o.geometry.type === 'SphereGeometry'), arteries = reds.reduce((a, b) => (size(b) > size(a) ? b : a)), feed = reds.find(o => o !== bulb && o !== arteries);
  assert.ok(feed && bulb, 'the vessel is its own part');
  const mean = list => list.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(list.length), tri = new THREE.Triangle(), near = new THREE.Vector3(), wall = points(arteries), ix = arteries.geometry.index.array;
  const gap = p => { let d = 9; for (let i = 0; i < ix.length; i += 3) d = Math.min(d, tri.set(wall[ix[i]], wall[ix[i + 1]], wall[ix[i + 2]]).closestPointToPoint(p, near).distanceTo(p)); return d; };
  let last = null;
  for (let k = 0; k <= 50; k++) {
    frame(pr, { goosebumps: k / 50 }); object.updateMatrixWorld(true);
    const f = points(feed), start = mean(f.slice(0, 6)), end = mean(f.slice(-6));      // 6 sides and a repeated seam point
    assert.ok(gap(start) < 0.022, `off the artery at ${k / 50}`);
    assert.ok(end.distanceTo(mean(points(bulb))) < 0.05, `off the bulb at ${k / 50}`);
    if (last) assert.ok(Math.max(...f.map((p, i) => p.distanceTo(last[i]))) < 0.03, `jumps at ${k / 50}`);
    last = f;
  }
  pr.inst.dispose();
});

test('skin_layers: no tube on the cut face sinks out of sight midway or folds over itself, and the small loops join their vessels', () => {
  const FACE = 0.7, tubeColors = { 0x6fb3c9: 'duct', 0xc9303c: 'red', 0x4a64cc: 'blue', 0xf3cf55: 'nerve', 0xb8433f: 'muscle' };
  // Splits a mesh into its tubes: connected parts, whose vertices come in rings that repeat their first point.
  const tubesOf = m => {
    const p = m.geometry.attributes.position, nor = m.geometry.attributes.normal, ix = m.geometry.index.array, up = Array.from({ length: p.count }, (_, i) => i);
    const root = i => { while (up[i] !== i) i = up[i]; return i; }, at = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i), parts = new Map();
    for (let i = 0; i < ix.length; i += 3) { const a = root(ix[i]); up[root(ix[i + 1])] = a; up[root(ix[i + 2])] = a; }
    for (let i = 0; i < p.count; i++) { const r = root(i); if (!parts.has(r)) parts.set(r, { ids: [], tris: [], folded: 0 }); parts.get(r).ids.push(i); }
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(q => at(p, ix[i + q])), n = [0, 1, 2].reduce((s, q) => s.add(at(nor, ix[i + q])), new THREE.Vector3()), part = parts.get(root(ix[i]));
      part.tris.push(new THREE.Triangle(a, b, c)); if (b.clone().sub(a).cross(c.clone().sub(a)).dot(n) < -1e-12) part.folded++;
    }
    return [...parts.values()].map(({ ids, tris, folded }) => {
      const v = ids.map(i => at(p, i)); let n = 3; while (v[n].distanceTo(v[0]) > 1e-6) n++;
      const rings = []; for (let i = 0; i < v.length; i += n + 1) rings.push(v.slice(i, i + n));
      return { tris, folded, mid: rings.map(r => r.reduce((s, q) => s.add(q), new THREE.Vector3()).divideScalar(n)), front: rings.map(r => Math.max(...r.map(q => q.z)) - FACE) };
    });
  };
  for (const skin of ['hairy', 'palm']) {
    const { pr } = built('skin_layers', { skin }), { object } = pr.inst;
    for (const goosebumps of [0, 1]) for (const sweat of [0, 0.5, 1]) for (const t of [0, 0.4, 0.9]) {
      pr.inst.update(t, { params: { goosebumps, sweat }, opacity: 1, points: {} });
      const found = {};
      object.traverse(o => { const name = o.material && tubeColors[o.material.color.getHex()]; if (name && o.geometry.type !== 'SphereGeometry') (found[name] ??= []).push(...tubesOf(o)); });
      assert.deepEqual(Object.keys(found).sort(), skin === 'palm' ? ['blue', 'duct', 'nerve', 'red'] : ['blue', 'duct', 'muscle', 'nerve', 'red']);
      for (const [name, list] of Object.entries(found)) list.forEach((q, k) => {
        const tag = `${skin} ${name} ${k} goosebumps ${goosebumps} sweat ${sweat} t ${t}`, seen = q.front.map(f => f > (name === 'duct' ? 0.004 : 0)), from = seen.indexOf(true), to = seen.lastIndexOf(true);
        assert.ok(from >= 0 && from <= 1 && to >= seen.length - 2, `${tag}: an end is out of sight`);
        assert.ok(!seen.slice(from, to).includes(false), `${tag}: hidden at ring ${seen.indexOf(false, from)}`);
        assert.equal(q.folded, 0, `${tag}: folded triangles`);
        for (let i = 1; i < q.mid.length - 1; i++) assert.ok(q.mid[i].clone().sub(q.mid[i - 1]).angleTo(q.mid[i + 1].clone().sub(q.mid[i])) < 0.8, `${tag}: sharp bend at ring ${i}`);
      });
      // The thin vessels run the whole width above the fat; loops are the short tubes just above them.
      for (const [name, end] of [['red', 0], ['blue', -1]]) {
        const thin = found[name].find(q => q.mid[0].x < -0.9 && q.mid.at(-1).x > 0.9 && q.mid[0].y > 0), loops = found[name].filter(q => Math.min(q.mid[0].y, q.mid.at(-1).y) > 0.05 && q !== thin);
        assert.ok(loops.length > 9, `${skin} ${name}: ${loops.length} loops`);
        for (const q of loops) {                                  // its end lies inside the vessel: on the inner side of the nearest piece of wall
          const e = q.mid.at(end), walls = thin.tris.map(s => [s, s.closestPointToPoint(e, new THREE.Vector3()).sub(e)]), [wall, way] = walls.reduce((a, b) => (b[1].length() < a[1].length() ? b : a));
          assert.ok(way.dot(wall.getNormal(new THREE.Vector3())) > 0, `${skin} ${name} loop at x ${e.x.toFixed(2)} stops ${way.length().toFixed(4)} short of its vessel`);
        }
      }
    }
    pr.inst.dispose();
  }
});

test('iceberg without tank melts down onto the water: its base stays at the waterline', () => {
  const { pr } = built('iceberg', {});
  assert.ok(Math.abs(pr.inst.bounds.min.y) < 1e-6, 'the base of the ice is y 0');
  frame(pr, { melt: 1 });
  const box = new THREE.Box3().setFromObject(pr.inst.object.children[0]);
  assert.ok(Math.abs(box.min.y) < 0.01, `base at ${box.min.y}`);
  assert.ok(box.max.y > 0.1 && box.max.y < 0.7, 'smaller but still there');
});

test('lattice hex: the block rests on the bottom of its box at any spacing (stands on the floor)', () => {
  const { pr } = built('lattice', { arrangement: 'hex' });
  for (const spacing of [0, 0.1, 1]) {
    frame(pr, { spacing, shake: 0, tilt: 0 });
    pr.inst.object.updateWorldMatrix(true, true);
    let low = Infinity; const v = new THREE.Vector3();
    pr.inst.object.traverse(o => { if (o.isMesh && o.geometry.type === 'IcosahedronGeometry') low = Math.min(low, pr.inst.object.worldToLocal(v.setFromMatrixPosition(o.matrixWorld)).y - o.geometry.parameters.radius * o.scale.x); });
    assert.ok(Math.abs(low - pr.inst.bounds.min.y) < 0.08, `spacing ${spacing}: lowest ball ${low}, box bottom ${pr.inst.bounds.min.y}`);
  }
  assert.ok(arrange('hex', 3).pairs.length > 0);
});

for (const type of ['hail', 'round_hail']) test(`${type} on a ground falls all the way to it (state.floor), not just to the box bottom`, () => {
  const { pr, state, shot } = built(type, { at: [0, 1.5, 0], size: 1 }, 'sky');
  const st = state.propAt('it', 1);
  assert.ok(typeof st.floor === 'number' && st.floor < -1, `floor ${st.floor}`);
  let lowest = Infinity; const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const t of [0.3, 1, 2.2, 3.7, 5]) {
    pr.inst.update(t, { ...st, params: { amount: 1 } });
    const mesh = pr.inst.object.children[0];
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m4); lowest = Math.min(lowest, v.setFromMatrixPosition(m4).y); }
  }
  assert.ok(lowest < -1.2 && lowest > st.floor - 0.01, `lowest stone ${lowest}, floor ${st.floor}`);
  assert.equal(shot.env.ground !== false, true);
  assert.equal(state.propAt('it', 1).floor, st.floor);
});

test('round_hail and round_hailstone: smooth rounded ice (no flat facets); the stone grows layer by layer and stays on the ground', () => {
  const { pr: hail } = built('round_hail', {});
  assert.equal(hail.inst.object.children[0].material.flatShading, false);
  assert.ok(hail.inst.object.children[0].geometry.index, 'round_hail: stone shape replaced by the welded rounded one');
  const { pr } = built('round_hailstone', {});
  const layers = pr.inst.object.children[0].children;
  assert.ok(layers.every(m => m.material.flatShading === false && m.geometry.index), 'welded, smooth-shaded');
  const low = () => { pr.inst.object.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(pr.inst.object).min.y; };
  frame(pr, { grow: 0 }); const shown0 = layers.filter(m => m.visible).length, low0 = low();
  frame(pr, { grow: 1 }); const shown1 = layers.filter(m => m.visible).length, low1 = low();
  assert.ok(shown0 < shown1, `layers ${shown0} -> ${shown1}`);
  assert.ok(Math.abs(low0 - low1) < 1e-3, `bottom ${low0} at grow 0, ${low1} at grow 1`);
});

test('lightning without from/to is the approved bolt: default colour and no end-bolt meshes shown', () => {
  assert.equal(catalog.props.lightning.meta.params.color.default, '#9fd0ff');
  const { pr } = built('lightning', {});
  frame(pr, { flash: 1 });
  let shown = 0; pr.inst.object.traverseVisible(o => { if (o.isMesh) shown++; });
  assert.equal(shown, 66, 'the approved bolt: 18 joints x 2 balls + 15 segments x 2 cylinders');
});

test('wind: spans from -> to, follows a moved end, and strength 0 draws nothing', () => {
  const { show, errors } = resolve(showWith('wind', { from: [0, 0, 0], to: [0, 3, 0] }), words);
  assert.deepEqual(errors, []);
  const shot = show.shots[0];
  const pr = buildProp(shot.props[0], shot, catalog, '#ffe14d');
  const st = makeShotState(shot, catalog).propAt('it', 0);
  const box = () => {
    const b = new THREE.Box3();
    for (const m of pr.inst.object.children) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox); }
    return b;
  };
  pr.inst.update(1, st);
  assert.ok(box().min.y < 0.1 && box().max.y > 2.9, 'reaches both ends');
  pr.inst.update(1, { ...st, points: { ...st.points, to: { at: [0, 5, 0], radius: 0.5, half: 0.4 } } });
  assert.ok(Math.abs(box().max.y - 4.6) < 0.1, `stops at the underside of the moved end, got ${box().max.y}`);
  pr.inst.update(1, { ...st, params: { ...st.params, strength: 0 } });
  assert.equal(pr.inst.object.visible, false);
  const mat = pr.inst.object.children[0].material, dim = mat.emissiveIntensity;
  pr.inst.setColor(0xff0000); pr.inst.setGlow(1);
  assert.ok(mat.emissiveIntensity > dim && mat.color.getHex() === 0xff0000, 'colour and glow apply');
  pr.inst.dispose();
});

const ANIMALS = [['cat', { pose: 'standing', coat: 'tabby' }], ['cat', { pose: 'walking', coat: 'solid' }], ['cat', { pose: 'sitting', coat: 'tuxedo' }], ['cat', { pose: 'lying' }],
  ...['shepherd', 'beagle'].flatMap((breed, i) => ['standing', 'walking', 'sitting'].map((pose, k) => ['dog', { breed, pose, panting: (i + k) % 2 === 0 }])),
  ['bee', { pose: 'flying', pollen: 1 }], ['bee', { pose: 'resting', pollen: 1 }],
  ['ant', { kind: 'wood', pose: 'standing' }], ['ant', { kind: 'leafcutter', carry: 'leaf' }], ['ant', { kind: 'plain', carry: 'crumb' }]];
test('cat, dog, bee, ant: every variant is finite, under 15000 triangles, inside its bounds and the same after a jump in time; colour reaches only coat or body; painted parts glow in their colours; dispose frees all', () => {
  for (const [type, extra] of ANIMALS) {
    const { pr } = built(type, extra), { inst } = pr, tag = `${type} ${JSON.stringify(extra)}`, box = measure(inst).clone().expandByScalar(2e-3), v = new THREE.Vector3(), meshes = [], parts = new Set(), freed = new Set();
    inst.object.traverse(o => { if (o.isMesh) { meshes.push(o); parts.add(o.geometry).add(o.material); } });
    const pose = t => { inst.update(t, { params: { pollen: extra.pollen } }); inst.object.updateMatrixWorld(true); return meshes.flatMap(o => [...o.matrixWorld.elements, ...o.geometry.attributes.position.array]); };
    assert.ok(meshes.reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count / 3, 0) < 15000, `${tag}: triangles`);
    for (let t = 0.07; t < 12; t += 1.13) {
      pose(t); let low = 1e9;
      for (const o of meshes) for (let i = 0; o.visible && i < o.geometry.attributes.position.count; i++) {
        v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld); low = Math.min(low, v.y);
        if (!box.containsPoint(v)) assert.fail(`${tag} at ${t}: ${v.toArray()} is outside ${box.min.toArray()} ${box.max.toArray()}`);
      }
      if (extra.pose !== 'flying') assert.ok(low - box.min.y < 0.01, `${tag} at ${t}: hovers ${low - box.min.y} above the floor`);
    }
    const there = pose(7.3); pose(2.1); assert.ok(pose(7.3).every((x, i) => x === there[i]), `${tag}: not the same after a jump`);

    const mats = [...parts].filter(x => x.isMaterial), was = mats.map(m => m.color.getHex()); inst.setColor(0x123456);
    const tinted = mats.filter((m, i) => m.color.getHex() !== was[i]).length;
    assert.ok(tinted === { cat: 1, dog: 1, bee: 5, ant: 4 }[type] && tinted < mats.length, `${tag}: ${tinted} of ${mats.length} materials changed`);
    inst.setGlow(1);
    for (const m of mats) {
      assert.ok(m.emissiveIntensity > 0.3 && m.emissiveIntensity < 0.6, `${tag}: glow ${m.emissiveIntensity}`);
      const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s);
      if (/^kit-animal|vertex-glow/.test(m.customProgramCacheKey())) assert.match(s.fragmentShader, /totalEmissiveRadiance (=|\*=) (diffuseColor\.rgb|vColor)/, `${tag}: pattern lost in a glow`);
    }
    inst.setGlow(0); for (const m of mats) assert.equal(m.emissiveIntensity, 0, `${tag}: glow stays on`);
    for (const x of parts) x.addEventListener('dispose', () => freed.add(x));
    inst.dispose(); assert.equal(freed.size, parts.size, `${tag}: ${parts.size - freed.size} parts not freed`);
  }
});

test('bee and ant: six legs, two antennae, four wings on the bee only; a resting bee and a standing ant keep their feet still, a walking ant steps with alternating tripods', () => {
  const feet = (inst, t) => { inst.update(t, { params: {} }); inst.object.updateMatrixWorld(true); const out = []; inst.object.traverse(o => { if (o.name === 'leg') { const p = o.geometry.attributes.position; out.push(new THREE.Vector3().fromBufferAttribute(p, p.count - 1).applyMatrix4(o.matrixWorld)); } }); return out; };
  for (const [type, extra] of [['bee', { pose: 'resting' }], ['ant', { pose: 'standing' }], ['ant', { pose: 'walking' }]]) {
    const { inst } = built(type, extra).pr, count = {}; inst.object.traverse(o => { count[o.name] = (count[o.name] || 0) + 1; });
    assert.deepEqual([count.leg, count.antenna, count.wing || 0], [6, 2, type === 'bee' ? 4 : 0]);
    const start = feet(inst, 0), floor = Math.min(...start.map(p => p.y));
    if (extra.pose !== 'walking') for (const t of [1.3, 4.9, 8.2]) feet(inst, t).forEach((p, i) => assert.ok(p.distanceTo(start[i]) < 2e-3, `${type}: foot ${i} slides`));
    else for (let t = 0; t < 1.2; t += 0.05) {                          // legs are listed left fore, middle, hind, then right
      const up = feet(inst, t).map(p => p.y > floor + 0.005);
      assert.ok(up[0] === up[2] && up[0] === up[4] && up[1] === up[3] && up[1] === up[5] && !(up[0] && up[1]), `tripods at ${t}: ${up}`);
    }
    inst.dispose();
  }
});

test('cat and dog: the walk lands right hind, right fore, left hind, left fore; a foot on the floor moves back at one speed; two or more are always down', () => {
  const leg = [[0, 24, 0], [4, 19, 0], [0, 14, 0], [1, 4, 0], [2, 1.35, 0], [4, 1, 0]], hind = [[0, 20, 0], [4, 14, 0], [-4, 7, 0], [-2, 1.35, 0], [0, 1, 0]], walk = walkLegs({ LF: leg, RF: leg, LH: hind, RH: hind }, { T: 1, reach: 5, lift: 2.6, duty: 0.64 });
  const landed = [], rest = { F: leg[5], H: hind[4] }, tip = (t, n) => walk(t)[n].at(-1), down = (t, n) => tip(t, n)[1] < 1.001;
  for (let t = 0.005; t < 1; t += 0.01) {
    const on = ['RH', 'RF', 'LH', 'LF'].filter(n => down(t, n)); assert.ok(on.length >= 2);
    for (const n of on) { if (!down(t - 0.02, n)) landed.push(n); else if (down(t + 0.01, n)) assert.ok(Math.abs((tip(t + 0.01, n)[0] - tip(t, n)[0]) / 0.01 + 10 / 0.64) < 1e-6 || Math.abs(tip(t, n)[0] - rest[n[1]][0]) > 4.6, `${n} at ${t}`); }
  }
  assert.deepEqual([...new Set(landed)], ['RH', 'RF', 'LH', 'LF']);
});

// Corners of every triangle of a mesh, as vectors of one attribute.
const corners = (o, name = 'position') => { const a = o.geometry.attributes[name], i = o.geometry.index, n = (i || a).count; return Array.from({ length: n / 3 }, (_, k) => [0, 1, 2].map(q => new THREE.Vector3().fromBufferAttribute(a, i ? i.getX(3 * k + q) : 3 * k + q))); };
const facing = ([a, b, c]) => b.clone().sub(a).cross(c.clone().sub(a));

test('cat and dog: no skin runs from one part to another that only lies near it (aC = the same skin point on the standing animal); the tail ends round; a sitting or lying body rests on the floor; a lock of the tail is painted in one place', () => {
  for (const [type, extra] of [['cat', { pose: 'sitting' }], ['cat', { pose: 'lying' }], ['cat', { pose: 'standing' }], ['dog', { breed: 'shepherd', pose: 'sitting' }], ['dog', { breed: 'beagle', pose: 'sitting' }]]) {
    const { inst } = built(type, extra).pr, skin = inst.object.getObjectByName('skin');
    const torn = corners(skin, 'aC').filter(([a, b, c]) => Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) > 4.5).length;       // skin stretched over a folded joint stays below that
    assert.equal(torn, 0, `${type} ${JSON.stringify(extra)}: ${torn} triangles bridge two parts`);
    const used = new Map(), { index, attributes } = skin.geometry; for (const i of index.array) used.set(i, (used.get(i) || 0) + 1);
    const where = corners(skin, 'aC'), tri = corners(skin).map((t, k) => ({ t, c: where[k], lock: used.get(index.getX(3 * k)) === 1 })), hide = tri.filter(x => !x.lock);
    const points = hide.flatMap(({ t, c }) => t.map((p, q) => [p, c[q]])), end = points.filter(([, c]) => c.y > 18).reduce((a, b) => b[1].x < a[1].x ? b : a)[0], sides = new Map(); let bend = 0;
    for (const { t } of hide) if (t.every(p => p.distanceTo(end) < 1.5)) for (let q = 0; q < 3; q++) {                 // the sharpest edge between two triangles round the end of the tail
      const key = [t[q], t[(q + 1) % 3]].map(p => p.toArray().join()).sort().join(' '), n = facing(t); if (sides.has(key)) bend = Math.max(bend, sides.get(key).angleTo(n) * 180 / Math.PI); else sides.set(key, n);
    }
    assert.ok(sides.size > 30 && bend < 55, `${type} ${JSON.stringify(extra)}: an edge of ${bend} degrees at the end of the tail`);
    const low = Math.min(...points.filter(([, c]) => c.y > 13 && c.x < 4 && c.x > -16.5).map(([p]) => p.y));                    // rump, thighs and belly
    if (extra.pose !== 'standing') assert.ok(low < 0.15 && low > -0.05, `${type} ${JSON.stringify(extra)}: the body is ${low} above the floor`);
    assert.ok(tri.every(({ c, lock }) => !lock || (c[0].equals(c[1]) && c[0].equals(c[2]))), `${type} ${JSON.stringify(extra)}: a lock is coloured by fur it does not grow from`);
    inst.dispose();
  }
});

test('cat and dog, sitting: the forelegs are one skin with the body, so no seam shows at the elbow; the separate hind feet have no points sticking up beside the shin', () => {
  for (const [type, extra] of [['cat', {}], ['dog', { breed: 'shepherd' }], ['dog', { breed: 'beagle' }]]) {
    const { inst } = built(type, { pose: 'sitting', ...extra }).pr, { index, attributes: { position: P, aC } } = inst.object.getObjectByName('skin').geometry, up = Array.from({ length: P.count }, (_, i) => i), name = `${type} ${JSON.stringify(extra)}`;
    const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let k = 0; k < index.count; k += 3) { up[top(index.getX(k))] = top(index.getX(k + 1)); up[top(index.getX(k + 1))] = top(index.getX(k + 2)); }
    const all = up.map((_, i) => i), belly = top(all.find(i => aC.getX(i) > -8 && aC.getX(i) < 4 && aC.getY(i) > 24)), fore = all.filter(i => aC.getX(i) > 6 && aC.getX(i) < 14 && aC.getY(i) < 11);      // aC = the same point on the standing animal
    assert.ok(fore.length > 200 && fore.every(i => top(i) === belly), `${name}: ${fore.filter(i => top(i) !== belly).length} of ${fore.length} points of the forelegs are a separate piece`);
    for (const s of [1, -1]) {
      const toe = all.find(i => aC.getX(i) > -13 && aC.getX(i) < -9 && aC.getY(i) < 2 && aC.getZ(i) * s > 0), foot = all.filter(i => top(i) === top(toe)), heel = Math.min(...foot.map(i => P.getX(i)));
      const high = Math.max(...foot.filter(i => P.getX(i) > heel + 4).map(i => P.getY(i)));
      assert.ok(foot.length > 100 && foot.length < 400 && high < 3.3, `${name}: a point ${high} high on a hind foot of ${foot.length} points`);
    }
    inst.dispose();
  }
});

test('cat and shepherd: an upright ear reaches its full height, narrows to its tip and has no triangle facing inward (bigger than a speck of 0.1 cm2)', () => {
  for (const [type, pose, top] of [['dog', 'standing', 7.4], ['dog', 'sitting', 7.4], ['cat', 'standing', 7.6]]) {
    const { inst } = built(type, { pose }).pr, skin = inst.object.getObjectByName('skin'), back = skin.parent.children.find(o => o.name === 'head').matrix.clone().invert(), flag = corners(skin, 'aS'), dir = corners(skin, 'normal');
    const ear = corners(skin).map((t, i) => [t, dir[i]]).filter((_, i) => flag[i].every(f => f.z > 0.5)), inward = ear.filter(([t, n]) => facing(t).length() > 0.2 && facing(t).dot(n[0].clone().add(n[1]).add(n[2])) < 0).length;
    const left = ear.flatMap(([t]) => t.map(p => p.clone().applyMatrix4(back))).filter(p => p.z > 0), high = Math.max(...left.map(p => p.y)), tip = left.filter(p => p.y > high - 0.7 && p.y < high - 0.1).map(p => p.z);
    assert.ok(high > top - 0.25, `${type}: the ear stops at ${high}, its bone at ${top}`);
    assert.ok(Math.max(...tip) - Math.min(...tip) < 1, `${type}: the tip is cut off flat, ${Math.max(...tip) - Math.min(...tip)} wide`);
    assert.equal(inward, 0, `${type}: ${inward} ear triangles face inward`);
    inst.dispose();
  }
});

test('bee: the front and hind wing of a side are one surface through the whole beat, and folded wings never cross either', () => {
  for (const pose of ['flying', 'resting']) {
    const { inst } = built('bee', { pose }).pr, wings = []; inst.object.traverse(o => { if (o.name === 'wing') wings.push(o); });
    for (let k = 0; k < 24; k++) for (const s of [0, 2]) {                          // one beat takes 0.25 s
      inst.update(1 + k / 96, { params: {} }); inst.object.updateMatrixWorld(true); const [fore, hind] = [wings[s], wings[s + 1]], to = fore.matrixWorld.clone().invert().multiply(hind.matrixWorld);
      const F = corners(fore), H = corners(hind).map(t => t.map(p => p.applyMatrix4(to)));
      const high = (T, x, z) => { for (const [a, b, c] of T) { const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z), u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d; if (u >= 0 && v >= 0 && u + v <= 1) return u * a.y + v * b.y + (1 - u - v) * c.y; } return null; };
      for (const z of [1.2, 2, 3, 4, 4.8]) {
        const both = []; for (let x = -4; x < 1; x += 0.05) { const a = high(F, x, z), b = a === null ? null : high(H, x, z); if (b !== null) both.push(b - a); }
        assert.ok(both.length, `${pose} beat ${k}/24: a gap between the wings ${z} mm out`);
        assert.ok(Math.max(...both) < -0.005 && (pose === 'resting' || Math.min(...both) > -0.15), `${pose} beat ${k}/24, ${z} mm out: hind wing ${Math.min(...both)} to ${Math.max(...both)} above the front one`);
      }
    }
    inst.dispose();
  }
});

test('cat and dog: the tail has no rings (the lengthwise lean of its surface does not go up and down once per bone)', () => {
  for (const [type, extra, root, long, n] of [['dog', { breed: 'shepherd', pose: 'sitting' }, -15.5, 1.2, 14], ['dog', { breed: 'shepherd' }, -15.5, 1.2, 14], ['dog', { breed: 'beagle' }, -15.5, 1.2, 14], ['cat', {}, -16.5, 1.6, 18], ['cat', { pose: 'lying' }, -16.5, 1.6, 18]]) {
    const { inst } = built(type, extra).pr, { geometry } = inst.object.getObjectByName('skin'), { aC, position, normal } = geometry.attributes, used = new Uint16Array(aC.count); for (const i of geometry.index.array) used[i]++;
    for (const t of [1.4, 4.1]) {
      inst.update(t, { params: {} }); const steps = 8, sum = [], lean = [], at = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i);          // 8 slices per bone, bones 2 to n - 2; the loose locks of hair are left out
      const slice = i => used[i] > 1 && aC.getY(i) > 18 && aC.getY(i) < 27 ? Math.floor((root - aC.getX(i)) / long * steps) : -1, put = (S, b, v) => { const q = S[b] ||= { v: new THREE.Vector3(), n: 0 }; q.v.add(v); q.n++; };
      for (let i = 0; i < aC.count; i++) if (slice(i) >= 0) put(sum, slice(i), at(position, i));
      const mean = b => { const v = new THREE.Vector3(); let k = 0; for (let j = b - steps / 2; j <= b + steps / 2; j++) if (sum[j]) { v.add(sum[j].v); k += sum[j].n; } return v.divideScalar(k); };
      for (let b = steps; b < (n - 1) * steps; b++) { const axis = mean(b + steps).sub(mean(b - steps)).normalize(); for (let i = 0; i < aC.count; i++) if (slice(i) === b) put(lean, b, new THREE.Vector3(at(normal, i).dot(axis), 0, 0)); }
      const L = b => lean[b].v.x / lean[b].n; let re = 0, im = 0, k = 0;
      for (let b = 2 * steps; b < (n - 2) * steps; b++) { let m = 0; for (let j = 0; j < steps; j++) m += (L(b - steps / 2 + j) + L(b - steps / 2 + j + 1)) / 2 / steps; const d = L(b) - m, w = 2 * Math.PI * (b + 0.5) / steps; re += d * Math.cos(w); im += d * Math.sin(w); k++; }
      const ring = 2 * Math.hypot(re, im) / k; assert.ok(ring < 0.01, `${type} ${JSON.stringify(extra)} at ${t}: the lean swings by ${ring} per bone`);
    }
    inst.dispose();
  }
});

test('cat and dog: the toes of a walking animal stay on the floor until the foot lifts off', () => {
  for (const [type, extra] of [['dog', { breed: 'shepherd' }], ['dog', { breed: 'beagle' }], ['cat', {}]]) {
    const { inst } = built(type, { ...extra, pose: 'walking' }).pr, { aC, position } = inst.object.getObjectByName('skin').geometry.attributes;
    for (const [phase, front] of [[0, false], [0.25, true]]) {                           // right hind, right fore
      const foot = []; for (let i = 0; i < aC.count; i++) if (aC.getY(i) < 2.5 && aC.getZ(i) < 0 && aC.getX(i) > 0 === front) foot.push(i);
      for (let u = 0; u < 0.64; u += 0.04) { inst.update(1 + phase + u, { params: {} }); const low = Math.min(...foot.map(i => position.getY(i))); assert.ok(low > -0.05 && low < 0.25, `${type} ${front ? 'fore' : 'hind'} foot ${u} into its step: ${low} above the floor`); }
    }
    inst.dispose();
  }
});

test('ant: the waist has two separate nodes on the leafcutter and one on the others, seen from the side and from above; only the wood ant shows three ocelli', () => {
  for (const [kind, nodes, ocelli] of [['wood', 1, 3], ['leafcutter', 2, 0], ['plain', 1, 0]]) {
    const { inst } = built('ant', { kind }).pr, trunk = inst.object.getObjectByName('trunk').clone(), ray = new THREE.Raycaster(); trunk.matrixWorld.identity(); trunk.material.side = THREE.DoubleSide;
    const reach = (x, y, from, dir) => { ray.set(new THREE.Vector3(x, y, from), dir); const h = ray.intersectObject(trunk, false)[0]; return h ? from - h.distance : 0; }, xs = Array.from({ length: 37 }, (_, i) => -1.7 - i * 0.05);      // from the thorax to the abdomen
    const top = xs.map(x => { ray.set(new THREE.Vector3(x, 8, 0), new THREE.Vector3(0, -1, 0)); return 8 - ray.intersectObject(trunk, false)[0].distance; }), wide = xs.map(x => Math.max(...Array.from({ length: 13 }, (_, i) => reach(x, 2.2 + i * 0.1, 4, new THREE.Vector3(0, 0, -1)))));
    const bumps = h => { let n = 0, low = h[0], high = -1; for (const v of h) { if (high < 0) { low = Math.min(low, v); if (v > low + 0.08) high = v; } else { high = Math.max(high, v); if (v < high - 0.08) { n++; low = v; high = -1; } } } return n; };       // rises and falls again by more than 0.08
    assert.deepEqual([bumps(top), bumps(wide)], [nodes, nodes], `${kind}: nodes from the side, from above`);
    let beads = 0; inst.object.traverse(o => { if (o.name === 'ocellus') beads++; }); assert.equal(beads, ocelli, `${kind}: ocelli`);
    inst.dispose();
  }
});

test('cat, dog, bee, ant: materials that three.js gives one compiled shader (same kind, same cache key) have the same shader text, over all variants of all four', () => {
  const text = new Map(); let k = 0;
  for (const type of ['cat', 'dog', 'bee', 'ant']) {
    const choices = Object.entries(catalog.props[type].meta.params).flatMap(([name, p]) => p.type === 'enum' ? [[name, p.values]] : p.type === 'bool' ? [[name, [true, false]]] : []);
    for (const extra of choices.reduce((all, [name, values]) => all.flatMap(v => values.map(x => ({ ...v, [name]: x }))), [{}])) {
      const { inst } = built(type, { ...extra, color: ['#3f7fd0', '#c08040'][k++ % 2] }).pr, mats = new Set(); inst.object.traverse(o => { if (o.isMesh) mats.add(o.material); });
      for (const m of mats) {
        const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, id = m.type + ' ' + m.customProgramCacheKey(); m.onBeforeCompile(s);
        const t = s.vertexShader + s.fragmentShader; if (!text.has(id)) text.set(id, t); assert.ok(text.get(id) === t, `${type} ${JSON.stringify(extra)}: "${id}" stands for two different shaders`);
      }
      inst.dispose();
    }
  }
  assert.ok(k === 44 && text.size > 20, `${k} variants, ${text.size} shaders`);
});

test('leafcutter ant: its six spines are whole and pointed: no triangle faces inward, and the mesh reaches each tip', () => {
  const { inst } = built('ant', { kind: 'leafcutter' }).pr, trunk = inst.object.getObjectByName('trunk'), tris = corners(trunk), dir = corners(trunk, 'normal');
  for (const [a, b] of [[[1.35, 3.6, 0.4], [1.75, 4.35, 0.85]], [[0.35, 3.45, 0.36], [0.3, 4.1, 0.66]], [[-1.15, 3.2, 0.3], [-1.85, 3.95, 0.6]]]) for (const s of [1, -1]) {
    const line = new THREE.Line3(new THREE.Vector3(a[0], a[1], a[2] * s), new THREE.Vector3(b[0], b[1], b[2] * s)), q = new THREE.Vector3(); let all = 0, inward = 0;
    tris.forEach((t, i) => {
      const mid = t[0].clone().add(t[1]).add(t[2]).divideScalar(3); if (mid.y < a[1] + 0.1 || line.closestPointToPoint(mid, true, q).distanceTo(mid) > 0.27) return;
      const f = facing(t); all += f.length(); if (f.dot(dir[i][0].clone().add(dir[i][1]).add(dir[i][2])) < 0) inward += f.length();
    });
    assert.ok(all > 0 && inward / all < 0.002, `spine ending at ${b[0]}, side ${s}: ${(100 * inward / all).toFixed(1)}% of it faces inward`);
    const tip = line.end.clone().addScaledVector(line.delta(new THREE.Vector3()).normalize(), 0.05), gap = Math.min(...tris.flat().map(p => p.distanceTo(tip)));       // round end, radius 0.05
    assert.ok(gap < 1e-4, `spine ending at ${b[0]}, side ${s}: the mesh stops ${gap} short of its tip`);
  }
  inst.dispose();
});

test('ant: the leaf is gripped by the tips of the jaws and stays out of the head, the body and the antennae', () => {
  for (const kind of ['wood', 'leafcutter', 'plain']) for (const pose of ['standing', 'walking']) {
    const { inst } = built('ant', { kind, pose, carry: 'leaf' }).pr, get = n => { const out = []; inst.object.traverse(o => { if (o.name === n) out.push(o); }); return out; }, [leaf] = get('load'), solid = [...get('skull'), ...get('trunk')], ray = new THREE.Raycaster();
    const spots = corners(leaf).flatMap(([a, b, c]) => [[1, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5], [0.34, 0.33, 0.33]].map(w => a.clone().multiplyScalar(w[0]).addScaledVector(b, w[1]).addScaledVector(c, w[2])));
    for (const o of solid) o.material.side = THREE.DoubleSide;                    // count every crossing
    for (const t of [0.2, 3.1, 7.7]) {
      inst.update(t, { params: {} }); inst.object.updateMatrixWorld(true); const toHead = solid[0].matrixWorld.clone().invert();
      for (const s of spots) {
        const p = s.clone().applyMatrix4(leaf.matrixWorld); if (p.clone().applyMatrix4(toHead).x > 2.3) continue;
        for (const o of solid) { ray.set(p, new THREE.Vector3(0.31, 0.77, 0.55).normalize()); assert.ok(ray.intersectObject(o, false).length % 2 === 0, `${kind} ${pose} at ${t}: the leaf runs through the ${o.name}`); }
      }
      const at = new THREE.Box3().setFromObject(leaf).expandByScalar(0.02), v = new THREE.Vector3(), flat = new THREE.Box3().setFromBufferAttribute(leaf.geometry.attributes.position).expandByScalar(0.05), into = leaf.matrixWorld.clone().invert();
      for (const o of get('antenna')) for (let i = 0; i < o.geometry.attributes.position.count; i++) if (at.containsPoint(v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld))) assert.ok(!flat.containsPoint(v.applyMatrix4(into)), `${kind} ${pose} at ${t}: an antenna touches the leaf`);
    }
    const blade = corners(leaf).map(t => new THREE.Triangle(...t)), into = leaf.matrix.clone().invert(), q = new THREE.Vector3(), jaws = corners(solid[0]).flat().filter(p => p.x > 2.3).map(p => p.clone().applyMatrix4(into));
    const gap = side => Math.min(...jaws.filter(p => p.z * side > 0).map(p => Math.min(...blade.map(t => t.closestPointToPoint(p, q).distanceTo(p))))), thin = Math.min(...jaws.map(p => Math.abs(p.z)));
    for (const side of [1, -1]) assert.ok(gap(side) < 0.01, `${kind} ${pose}: the jaw on side ${side} does not touch the leaf (${gap(side)})`);
    assert.ok(thin > 0.025, `${kind} ${pose}: a jaw cuts into the leaf, which is 0.07 thick (${thin} from its middle)`);
    inst.dispose();
  }
});
