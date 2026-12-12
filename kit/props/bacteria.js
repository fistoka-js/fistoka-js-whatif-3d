// Prop: bacteria. Rod-shaped bacteria (like E. coli): a rounded capsule body with a slightly uneven surface and short
// hair-like pili, and long corkscrew flagella trailing from the back that spin, so waves run along them. Each body
// rolls slowly and bobs as it swims on the spot.
// Exports: meta, build(params, ctx). All motion is a pure function of t.

import * as THREE from 'three';
import { sweep } from './lib/sweep.js';
import { sampledBounds } from './lib/sampled-bounds.js';
import { fbm } from './lib/noise.js';

export const meta = {
  name: 'bacteria',
  summary: 'Rod-shaped bacteria with fine hairs and long corkscrew flagella that wiggle as they swim.',
  notes: 'Point right (+x), flagella trailing left; they swim on the spot (use "move" to travel). Inside of a bacterium: "cell" kind bacteria.',
  tags: ['body', 'science', 'life'],
  floats: true,
  params: {
    color: { type: 'color', default: '#7fcf6c', doc: 'body colour' },
    count: { type: 'int', min: 1, max: 5, default: 3, doc: 'how many bacteria' },
  },
  animatable: {},
};

const LEN = 0.3, RAD = 0.075, FL = 3, FLEN = 0.5, SPIN = 2 * Math.PI * 1.6;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const n = Math.max(1, Math.min(5, Math.round(params.count ?? 3))), rng = ctx.rng;
  const group = new THREE.Group();
  const bodyMat = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.38, rim: 0.4 }));
  const hairMat = keep(ctx.mat.solid(0xe9f3d8, { rough: 0.5, rim: 0.2, main: false }));
  const flagMat = keep(ctx.mat.solid(0xd8e6c4, { rough: 0.45, rim: 0.3, main: false }));

  // One shared body: a capsule along x with a gentle lumpy surface.
  const bodyGeo = keep(new THREE.CapsuleGeometry(RAD, LEN, 6, 18)); bodyGeo.rotateZ(Math.PI / 2);
  const bp = bodyGeo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < bp.count; i++) {
    v.fromBufferAttribute(bp, i);
    const k = 1 + 0.06 * (fbm(9, v.x * 9, v.y * 9, v.z * 9, 3) - 0.5);
    bp.setXYZ(i, v.x * (1 + 0.02 * (k - 1)), v.y * k, v.z * k);
  }
  bodyGeo.computeVertexNormals();
  const hairGeo = keep(new THREE.CylinderGeometry(0.0028, 0.0035, 0.04, 3, 1)); hairGeo.translate(0, 0.02, 0);

  // Places: boxes round each bacterium (body plus trailing flagella) that never overlap.
  const spots = [];
  for (let tries = 0, spread = 0.2; spots.length < n; tries++) {
    if (tries % 50 === 49) spread += 0.15;
    const p = [(rng() * 2 - 1) * spread * 1.4, (rng() * 2 - 1) * spread, (rng() * 2 - 1) * spread * 0.5];
    if (spots.every(q => Math.abs(p[0] - q[0]) > 0.98 || Math.abs(p[1] - q[1]) > 0.3 || Math.abs(p[2] - q[2]) > 0.3)) spots.push(p);
  }
  const bugs = spots.map(s => {
    const holder = new THREE.Group(), roll = new THREE.Group(); holder.add(roll); group.add(holder);
    holder.position.set(...s); holder.rotation.z = (rng() - 0.5) * 0.3; holder.rotation.y = (rng() - 0.5) * 0.4;
    roll.add(new THREE.Mesh(bodyGeo, bodyMat));
    // Pili: short hairs standing out all over the body.
    const hairs = new THREE.InstancedMesh(hairGeo, hairMat, 44), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 44; i++) {
      const x = (rng() * 2 - 1) * (LEN / 2 + RAD * 0.5), a = rng() * Math.PI * 2;
      const nrm = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
      const over = Math.abs(x) - LEN / 2;
      if (over > 0) { nrm.multiplyScalar(Math.sqrt(Math.max(0, 1 - (over / RAD) ** 2))); nrm.x = Math.sign(x) * over / RAD; nrm.normalize(); }
      const base = new THREE.Vector3(Math.sign(x) * Math.min(Math.abs(x), LEN / 2), 0, 0).addScaledVector(nrm, RAD * 0.97);
      q.setFromUnitVectors(up, nrm); m.compose(base, q, new THREE.Vector3(1, 0.7 + 0.6 * rng(), 1));
      hairs.setMatrixAt(i, m);
    }
    roll.add(hairs); made.push(hairs);   // InstancedMesh.dispose() frees its matrix buffer
    // Flagella: corkscrews leaving the back end, spinning so a wave runs back along each one.
    const flags = [];
    for (let k = 0; k < FL; k++) {
      const a0 = (k / FL) * Math.PI * 2 + rng() * 0.5, s0 = new THREE.Vector3(-LEN / 2 - RAD * 0.5, Math.cos(a0) * RAD * 0.6, Math.sin(a0) * RAD * 0.6);
      const f = sweep(THREE, 40, 4, u => 0.0055 * (1 - 0.4 * u)); keep(f.geo);
      holder.add(new THREE.Mesh(f.geo, flagMat));
      flags.push({ f, s0, a0, len: FLEN * (0.85 + 0.3 * rng()), ph: rng() * 6.28 });
    }
    return { holder, roll, flags, s, ph: rng() * 6.28 };
  });

  function pose(t) {
    for (const b of bugs) {
      b.roll.rotation.x = 0.9 * t + b.ph;                                    // the body rolls slowly about its length
      b.holder.position.y = b.s[1] + 0.012 * Math.sin(1.3 * t + b.ph);
      for (const fl of b.flags) fl.f.set(u => {
        const d = u * fl.len, amp = 0.028 * Math.min(1, u * 5), a = fl.a0 + 2 * Math.PI * (d / 0.12) - SPIN * t + fl.ph;
        return [fl.s0.x - d, fl.s0.y * (1 - 0.7 * u) + amp * Math.cos(a), fl.s0.z * (1 - 0.7 * u) + amp * Math.sin(a)];
      });
    }
  }
  const times = Array.from({ length: 16 }, (_, i) => i * 0.29);
  const bounds = sampledBounds(THREE, group, pose, times, 0.055);   // pad: the hairs (instanced, so not measured) reach 0.052 past the body
  return { object: group, bounds, update: pose, dispose() { for (const x of made) x.dispose(); } };
}
