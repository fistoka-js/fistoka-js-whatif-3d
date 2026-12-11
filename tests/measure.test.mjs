// Triangle counting (kit/engine/tris.js) on known shapes built in Node, and the measure tool's line format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { countTriangles } from '../kit/engine/tris.js';
import { formatRow, propLines, parseArgs } from '../tools/measure.mjs';

const mat = new THREE.MeshBasicMaterial();

test('indexed box counts 12', () => {
  assert.equal(countTriangles(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)), 12);
});

test('non-indexed geometry counts position count / 3', () => {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  assert.equal(g.index, null);
  assert.equal(countTriangles(new THREE.Mesh(g, mat)), 12);
});

test('InstancedMesh counts per-instance triangles times count', () => {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 10);
  assert.equal(countTriangles(m), 120);
  m.count = 4;
  assert.equal(countTriangles(m), 48);
});

test('invisible mesh and mesh under an invisible parent count 0; visible children still add up', () => {
  const box = () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  const hidden = box(); hidden.visible = false;
  assert.equal(countTriangles(hidden), 0);
  const parent = new THREE.Group(); parent.add(box()); parent.visible = false;
  assert.equal(countTriangles(parent), 0);
  const ok = new THREE.Group(); ok.add(box(), box(), hidden);
  assert.equal(countTriangles(ok), 24);
});

test('drawRange limits the count', () => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.setDrawRange(0, 18);
  assert.equal(countTriangles(new THREE.Mesh(g, mat)), 6);
});

test('formatRow shows triangles, video pixels, percent of 1920, and flags a prop over budget', () => {
  const line = formatRow({ id: 'h', type: 'round_hail', triangles: 16150 }, { w: 540, h: 960 });
  assert.match(line, /16150 triangles, 540 x 960 px, height 50\.0% of the frame/);
  assert.match(line, /OVER BUDGET/);
  assert.doesNotMatch(formatRow({ id: 'b', type: 'ball', triangles: 100 }, { w: 1, h: 1 }), /OVER BUDGET/);
});

test('propLines prints a visible prop with 0 triangles (points) and skips a prop with no box', () => {
  const rows = [{ id: 'elec', type: 'particles', triangles: 0 }, { id: 'gone', type: 'ball', triangles: 50 }];
  const lines = propLines(rows, [{ kind: 'prop', id: 'elec', w: 100, h: 200 }, { kind: 'caption', id: 'gone', w: 1, h: 1 }]);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /elec \(particles\): 0 triangles \(drawn as points, sprites or lines.*\), 100 x 200 px/);
});

test('parseArgs accepts --t 1.5,20', () => {
  assert.deepEqual(parseArgs(['s', '--t', '1.5,20']), { slug: 's', ts: [1.5, 20] });
});

test('parseArgs rejects an empty, missing, blank or gapped --t value', () => {
  for (const argv of [['s', '--t', ''], ['s', '--t'], ['s', '--t', '1,,2'], ['s', '--t', ' '], ['s', '--t', '1,x'], ['s', '--t', '-1']]) {
    assert.throws(() => parseArgs(argv), /give a slug/, argv.join(' '));
  }
});
