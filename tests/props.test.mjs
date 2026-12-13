// Every prop and environment builds in Node (no browser), runs its update, and props are normalised to the unit box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { buildProp, measure, propEndpoint } from '../kit/engine/stage.js';
import { arrange } from '../kit/props/lattice.js';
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
