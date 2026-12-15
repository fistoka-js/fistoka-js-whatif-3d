// whale: the sperm whale's blowhole and blow are on its left (-z, x forward, y up, +z the right), orca saddle sits behind the fin, blow note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const build = kind => catalog.props.whale.build({ color: null, kind, blow: 1 }, { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const puffZ = kind => { const inst = build(kind), zs = []; inst.update(1.3, { params: { blow: 1 } }); inst.object.traverse(o => { if (o.isMesh && o.name === 'blow') zs.push(o.position.z); }); return zs; };
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;

test('sperm whale blow rises on the whale left (-z); humpback and blue stay near the midline', () => {
  assert.ok(mean(puffZ('sperm')) < -1, `sperm blow mean z ${mean(puffZ('sperm'))}`);
  for (const k of ['humpback', 'blue']) assert.ok(Math.abs(mean(puffZ(k))) < 1, `${k} blow mean z ${mean(puffZ(k))}`);
});

test('source: right/left wording, saddle behind the fin, blow note', () => {
  const src = fs.readFileSync(new URL('../kit/props/whale.js', import.meta.url), 'utf8');
  assert.ok(src.includes("z = the whale's right (+) and left (-)"));
  assert.ok(!/smoothstep\(-10\.0, -5\.0, -p\.x\)/.test(src), 'saddle still uses -p.x');
  assert.ok(/water surface only/.test(catalog.props.whale.meta.notes));
});
