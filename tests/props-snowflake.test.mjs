// snowflake: changing flutter late in a shot never whips the flake round; hex_plate has stepped rings.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const { meta, build } = catalog.props.snowflake;
const make = kind => build({ ...Object.fromEntries(Object.entries(meta.params).map(([k, p]) => [k, p.default])), kind },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const find = inst => { let m; inst.object.traverse(o => { if (o.isMesh) m = o; }); return m; };

test('snowflake: the turn follows flutter gently at any time', () => {
  for (const kind of meta.params.kind.values) {
    const inst = make(kind), body = find(inst).parent;
    const turn = (t, flutter) => { inst.update(t, { params: { growth: 1, flutter } }); return body.quaternion.clone(); };
    for (const t of [0, 3.25, 30, 57, 600]) for (let f = 0; f < 1; f += 0.05) {
      const step = turn(t, f).angleTo(turn(t, f + 0.05));
      assert.ok(step < 0.05, `${kind}: flutter ${f.toFixed(2)} at t ${t} jumps ${step.toFixed(3)} rad`);
    }
    for (let i = 0; i < 600; i++) assert.ok(turn(i / 30, i / 600).angleTo(turn((i + 1) / 30, (i + 1) / 600)) < 0.03, `${kind}: frame ${i}`);
    inst.dispose();
  }
});

test('snowflake: hex_plate steps go bright and dark from rim to middle', () => {
  const inst = make('hex_plate'), mesh = find(inst), c = new THREE.Color();
  inst.update(0, { params: { growth: 1, flutter: 0 } });
  const shades = Array.from({ length: mesh.count }, (_, i) => { mesh.getColorAt(i, c); return c.r; });
  assert.ok(shades.length >= 4);
  for (let i = 1; i < shades.length; i++) assert.ok(Math.abs(shades[i] - shades[i - 1]) > 0.5, `step ${i}: ${shades}`);
  inst.dispose();
});
