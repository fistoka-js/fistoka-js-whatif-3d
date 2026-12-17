// rock crumble: finite, triangle limit, crumble 0 is the built rock exactly (also after a jump), pits stay inside the box,
// grains hidden at 0 and landed on the ground round the foot at 1, the size box never changes (Node only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalog } from '../kit/engine/registry.js';
import { measure } from '../kit/engine/stage.js';
import * as mat from '../kit/engine/materials.js';
import { makeRng } from '../kit/engine/rng.js';

const build = extra => catalog.props.rock.build({ ...Object.fromEntries(Object.entries(catalog.props.rock.meta.params).map(([k, p]) => [k, p.default])), ...extra },
  { THREE, mat, quality: 'high', scale: 1, rng: makeRng(5), color: c => new THREE.Color(c).getHex() });
const rocks = inst => inst.object.children.filter(o => o.isMesh && !o.isInstancedMesh);
const grains = inst => inst.object.children.find(o => o.isInstancedMesh);
const pose = (inst, c) => { inst.update(1, { params: { crumble: c } }); inst.object.updateMatrixWorld(true); };
const snap = inst => rocks(inst).map(o => Array.from(o.geometry.attributes.position.array).concat(Array.from(o.geometry.attributes.color.array)));
const centres = inst => { const g = grains(inst), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(), out = [];
  for (let i = 0; i < g.count; i++) { g.getMatrixAt(i, m); m.decompose(p, q, s); out.push([p.x, p.y, p.z, s.x]); } return out; };

test('every count and crumble: finite, at most 15000 triangles, rock inside its built box, crumble 0 = the built rock', () => {
  for (const count of [1, 3, 6]) for (const seed of [1, 42]) {
    const inst = build({ count, seed }), built = snap(inst), box0 = measure(inst).clone(), box = box0.clone().expandByScalar(1e-6), v = new THREE.Vector3();
    const tris = inst.object.children.reduce((n, o) => n + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1), 0);
    assert.ok(tris <= 15000, `count ${count}: ${tris} triangles`);
    for (const c of [0, 0.3, 0.7, 1]) {
      pose(inst, c);
      for (const o of rocks(inst)) for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); assert.ok(Number.isFinite(v.x + v.y + v.z) && box.containsPoint(v), `count ${count} crumble ${c}: rock leaves its box`);
      }
      assert.ok(centres(inst).flat().every(Number.isFinite), 'grain not a number');
      assert.ok(measure(inst).equals(box0), 'size box changed');
    }
    pose(inst, 0); assert.deepEqual(snap(inst), built, `count ${count}: crumble 0 after 1 is not the built rock`);
    inst.dispose();
  }
});

test('crumble: grains hidden at 0, on the ground beside the foot at 1, the surface pitted', () => {
  const inst = build({});
  pose(inst, 0); assert.equal(grains(inst).visible, false, 'grains at crumble 0');
  const before = snap(inst)[0];
  pose(inst, 1); assert.equal(grains(inst).visible, true);
  const ray = new THREE.Raycaster(); let outside = 0;
  for (const [x, y, z, s] of centres(inst)) {
    assert.ok(s > 0.005 && y > 0 && y < 0.08, `grain at y ${y} size ${s}`);
    ray.set(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0));   // nothing of the rock straight above = not buried under it
    if (!ray.intersectObjects(rocks(inst)).length) outside++;
  }
  assert.ok(outside > 0.9 * centres(inst).length, `only ${outside} grains clear of the rock`);
  const after = snap(inst)[0]; let moved = 0;
  for (let i = 0; i < before.length / 2; i++) if (Math.abs(after[i] - before[i]) > 1e-4) moved++;
  assert.ok(moved > 200, `only ${moved} pitted values`);
  pose(inst, 0.5); const mid = centres(inst).filter(c => c[3] > 0).length; assert.ok(mid > 50 && mid < 280, `crumble 0.5: ${mid} grains out`);
  inst.dispose();
});
