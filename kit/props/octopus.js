// Prop: octopus. A chunky stylised octopus: a rounded head (mantle), two big eyes on the front (+z), eight tapering arms that curl at the tips and sway.
// Exports: meta, build(params, ctx). The arms are rebuilt each frame as pure functions of t.

import * as THREE from 'three';

export const meta = {
  name: 'octopus',
  summary: 'A stylised octopus: round head, two big eyes, eight curling arms that sway. For octopuses, ocean life, blood and hearts.',
  notes: 'Faces +z (toward the viewer). Sits on the sea floor with its arms spread; the arms move on their own.',
  tags: ['animal', 'water', 'ocean'],
  floats: false,
  params: {
    color: { type: 'color', default: '#e0564a', doc: 'colour of the skin' },
  },
  animatable: {},
};

const ARMS = 8, SEG = 26, RING = 9, LEN = 0.62;

// swim (used by octopus_swim): the arms trail below a pulsing head and the whole body bobs; off, it sits as before.
export function build(params, ctx, swim = false) {
  const skin = ctx.mat.solid(ctx.color(params.color), { rough: 0.4, rim: 0.3 });
  const white = ctx.mat.solid(0xfff6e0, { rough: 0.2, rim: 0.1, main: false }), dark = ctx.mat.solid(0x14161c, { rough: 0.15, rim: 0.2, main: false });
  const group = new THREE.Group(), geos = [];
  const mesh = (g, m, x, y, z, sx = 1, sy = 1, sz = 1) => { geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); group.add(o); return o; };
  const head = mesh(new THREE.SphereGeometry(1, 36, 24), skin, 0, 0.36, -0.02, 0.3, 0.38, 0.3);
  head.rotation.x = -0.12;
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(1, 20, 14), skin, s * 0.15, 0.24, 0.2, 0.1, 0.1, 0.07);                // eye socket bulge
    const eye = mesh(new THREE.SphereGeometry(1, 20, 14), white, s * 0.155, 0.25, 0.235, 0.075, 0.08, 0.04);
    mesh(new THREE.SphereGeometry(1, 14, 10), dark, s * 0.155, 0.25, 0.268, 0.042, 0.052, 0.02);
    mesh(new THREE.SphereGeometry(1, 8, 6), white, s * 0.145, 0.265, 0.285, 0.012, 0.012, 0.01);
    eye.rotation.y = s * 0.15;
  }
  mesh(new THREE.SphereGeometry(1, 20, 12), skin, 0, 0.1, 0, 0.26, 0.12, 0.26);   // collar joining head and arms

  // Each arm: a tapered tube along a curve that heads out and down, then curls up at the tip.
  const arms = [];
  const verts = (SEG + 1) * (RING + 1), idx = [];
  for (let s = 0; s < SEG; s++) for (let r = 0; r < RING; r++) { const a = s * (RING + 1) + r, b = a + RING + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  for (let i = 0; i < ARMS; i++) {
    const g = new THREE.BufferGeometry(); geos.push(g);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, skin); m.frustumCulled = false; group.add(m);
    arms.push({ g, a: i / ARMS * Math.PI * 2 + 0.2, ph: i * 1.7, len: LEN * (0.9 + 0.2 * ctx.rng()), curl: 2.2 + 1.4 * ctx.rng() });
  }
  const T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3(), lat = new THREE.Vector3(), P = new THREE.Vector3(), radial = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // Swimming: one stroke every SWIM seconds. pulse 1 = head squeezed and arms swept together, 0 = arms flared open.
  const SWIM = 2.4, pulseAt = t => 0.5 + 0.5 * Math.sin(t * Math.PI * 2 / SWIM);
  function setArms(t) {
    const pulse = pulseAt(t), phi0 = swim ? -0.75 - 0.75 * pulse : -0.55;
    for (const arm of arms) {
      radial.set(Math.cos(arm.a), 0, Math.sin(arm.a)); lat.set(-Math.sin(arm.a), 0, Math.cos(arm.a));
      const pos = arm.g.attributes.position, nor = arm.g.attributes.normal, ds = arm.len / SEG;
      let rad = 0.16, y = 0.08, lateral = 0;
      for (let s = 0; s <= SEG; s++) {
        // Swimming arms trail down with a wave running along them to the tips; resting arms spread on the floor and curl up.
        const u = s / SEG, phi = swim
          ? phi0 + 0.9 * u * u * (1 - pulse) + 0.3 * Math.sin(t * 2.6 + arm.ph - u * 5) * u
          : -0.55 + arm.curl * u * u + 0.35 * Math.sin(t * 1.4 + arm.ph + u * 3) * u;
        const sway = swim ? 0.35 : 0.9;
        if (s > 0) { rad += Math.cos(phi) * ds; y += Math.sin(phi) * ds; lateral += sway * Math.cos(t * 1.1 + arm.ph + u * 5) * u * ds; }
        if (!swim) y = Math.max(y, 0.025);   // arms rest on the floor instead of sinking into it
        const cp = (s === 0 ? Math.cos(phi0) : Math.cos(phi)), sp = (s === 0 ? Math.sin(phi0) : Math.sin(phi));
        T.set(0, 0, 0).addScaledVector(radial, cp).addScaledVector(up, sp).addScaledVector(lat, sway * Math.cos(t * 1.1 + arm.ph + u * 5) * u).normalize();
        B.crossVectors(T, lat).normalize(); Nn.crossVectors(B, T).normalize();
        P.copy(radial).multiplyScalar(rad).addScaledVector(lat, lateral); P.y = y;
        const r = 0.065 * Math.pow(1 - u, 0.85) + 0.008;
        for (let k = 0; k <= RING; k++) {
          const ang = k / RING * Math.PI * 2, c = Math.cos(ang), sn = Math.sin(ang), j = s * (RING + 1) + k;
          nor.setXYZ(j, B.x * c + Nn.x * sn, B.y * c + Nn.y * sn, B.z * c + Nn.z * sn);
          pos.setXYZ(j, P.x + nor.getX(j) * r, P.y + nor.getY(j) * r, P.z + nor.getZ(j) * r);
        }
      }
      pos.needsUpdate = true; nor.needsUpdate = true;
    }
  }
  setArms(0);
  const out = {
    object: group,
    setColor(hex) { skin.color.setHex(hex); },
    update(t) { setArms(t); head.scale.set(0.3 * (1 + 0.012 * Math.sin(t * 2)), 0.38 * (1 - 0.015 * Math.sin(t * 2)), 0.3 * (1 + 0.012 * Math.sin(t * 2))); },
    dispose() { geos.forEach(g => g.dispose()); [skin, white, dark].forEach(m => m.dispose()); },
  };
  if (!swim) return out;
  // Swimming: the head squeezes on each stroke (narrower and taller) and the body rises just after it, then sinks back.
  const holder = new THREE.Group(); holder.add(group);
  const pose = t => {
    const p = pulseAt(t);
    setArms(t); arms.forEach(a => a.g.computeBoundingBox());
    head.scale.set(0.3 * (1 - 0.08 * p), 0.38 * (1 + 0.06 * p), 0.3 * (1 - 0.08 * p));
    group.position.y = 0.06 * Math.sin(t * Math.PI * 2 / SWIM - 1.2);
  };
  // One fixed size box for the whole stroke (sampled over one stroke), so the prop never jumps as the arms move.
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  for (let i = 0; i <= 24; i++) {
    pose(i / 24 * SWIM); holder.updateMatrixWorld(true);
    group.traverse(o => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
  }
  pose(0);
  return { ...out, object: holder, bounds: box, update: pose };
}
