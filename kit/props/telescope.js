// Prop: telescope. A refracting telescope on a tripod: long tube, big objective lens in front, eyepiece at the back.
// Exports: meta, build(params, ctx). The tube points along +x and tilts up with `aim`.
// cutaway: true makes the tube see-through and draws light rays going in the objective, meeting at the focus, and leaving
// the eyepiece (Kepler refractor: thin lenses, focal lengths F_O and F_E; the ray maths below is exact for thin lenses).
// By eye: all sizes, colours, the tilt range.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { glowSprite } from '../engine/materials.js';

export const meta = {
  name: 'telescope',
  summary: 'A refracting telescope on a tripod that tilts up; optional cutaway shows light rays focusing inside.',
  notes: 'The tube points to the right (+x). Rays are only drawn when cutaway is true.',
  tags: ['science', 'light', 'space', 'optics'],
  floats: false,
  params: {
    color: { type: 'color', default: '#2a67c9', doc: 'colour of the tube' },
    cutaway: { type: 'bool', default: false, doc: 'true: see-through tube with light rays, focus and eyepiece' },
  },
  animatable: {
    aim: { min: 0, max: 1, default: 0.35, doc: 'tilt of the tube: 0 level, 1 steep (60 degrees up)' },
    light: { min: 0, max: 1, default: 1, doc: 'how far the light rays have travelled (cutaway only)' },
  },
};

const MAX_TILT = Math.PI / 3, X_OBJ = 1.3, F_O = 1.6, F_E = 0.4, X_FOC = X_OBJ - F_O, X_EYE = X_FOC - F_E, X_START = 2.1, X_END = -1.3;
const HEIGHTS = [0, 0.065, -0.065, 0.13, -0.13], PLANES = [0, Math.PI / 2];   // a fan of rays in two crossing planes

// Light path of one ray at height h: in front of the objective, to the lens, through the focus to the eyepiece, out parallel.
// Thin lens: a ray through the front focus leaves the eyepiece parallel to the axis, at height -h * F_E / F_O.
function path(h) {
  const yEye = h * (X_EYE - X_FOC) / (X_OBJ - X_FOC), yOut = yEye;
  return [[X_START, h], [X_OBJ, h], [X_EYE, yEye], [X_END, yOut]];
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, cut = params.cutaway;
  const object = new THREE.Group(), pivot = new THREE.Group(), tube = new THREE.Group();
  pivot.position.y = 1.22; object.add(pivot); pivot.add(tube);
  const dark = keep(ctx.mat.solid(0x2b2f36, { rough: 0.4, metal: 0.5, main: false }));
  const brass = keep(ctx.mat.solid(0xd9a441, { rough: 0.3, metal: 0.7, rim: 0.3, main: false }));
  const see = (m, o) => { if (cut) { m.transparent = true; m.opacity = o; m.depthWrite = false; } return keep(m); };
  const tubeMat = see(ctx.mat.solid(ctx.color(params.color), { rough: 0.35, metal: 0.1 }), 0.22);
  const dewMat = see(ctx.mat.solid(0xf1f3f6, { rough: 0.4, main: false }), 0.2);
  const barrelMat = see(ctx.mat.solid(0x14161a, { rough: 0.5, metal: 0.3, main: false }), 0.3);
  const glassMat = keep(ctx.mat.solid(0x9fdcff, { rough: 0.08, metal: 0.1, rim: 0.7, main: false, transparent: true, opacity: 0.6 }));

  // a cylinder along x from x0 (radius r0) to x1 (radius r1)
  const rod = (parent, r0, r1, x0, x1, mat, y = 0, z = 0) => {
    const g = keep(new THREE.CylinderGeometry(r1, r0, x1 - x0, 28)); g.rotateZ(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, y, z); parent.add(m); return m;
  };
  const lens = (x, r, thick) => { const m = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 28, 16)), glassMat); m.scale.set(thick, r, r); m.position.x = x; tube.add(m); };

  rod(tube, 0.14, 0.14, -0.55, 0.95, tubeMat);                  // main tube
  rod(tube, 0.17, 0.17, 0.95, 1.34, dewMat);                    // dew shield
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.17, 0.014, 10, 40)), brass); ring.rotation.y = Math.PI / 2; ring.position.x = 1.34; tube.add(ring);
  const ring2 = new THREE.Mesh(keep(new THREE.TorusGeometry(0.145, 0.012, 10, 40)), brass); ring2.rotation.y = Math.PI / 2; ring2.position.x = 0.95; tube.add(ring2);
  lens(X_OBJ, 0.165, 0.05);                                     // objective
  rod(tube, 0.08, 0.08, -0.72, -0.55, dark);                    // focuser
  rod(tube, 0.045, 0.045, -0.98, -0.72, barrelMat);             // eyepiece barrel
  rod(tube, 0.065, 0.065, -1.08, -0.98, dark);                  // eye cup
  lens(X_EYE, 0.04, 0.02);                                      // eyepiece lens
  for (const s of [-1, 1]) { const k = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 16)), brass); k.rotation.x = Math.PI / 2; k.position.set(-0.64, 0, s * 0.12); tube.add(k); }
  rod(tube, 0.03, 0.04, 0.05, 0.55, dark, 0.235);               // finder scope
  for (const x of [0.12, 0.45]) { const b = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 10)), dark); b.position.set(x, 0.18, 0); tube.add(b); }
  const cradle = new THREE.Mesh(keep(new THREE.BoxGeometry(0.34, 0.04, 0.11)), brass); cradle.position.set(0.1, -0.15, 0); tube.add(cradle);

  // tripod: head, pivot ball, three legs
  const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(keep(geo), mat); m.position.set(x, y, z); object.add(m); return m; };
  put(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 24), dark, 0, 1.03, 0);
  put(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 14), dark, 0, 1.13, 0);
  put(new THREE.SphereGeometry(0.06, 20, 14), brass, 0, 1.2, 0);
  const top = new THREE.Vector3(0, 1.03, 0);
  for (const a of [Math.PI / 2, Math.PI * 0.5 + 2.094, Math.PI * 0.5 + 4.189]) {
    const foot = new THREE.Vector3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), d = foot.clone().sub(top), len = d.length();
    const m = put(new THREE.CylinderGeometry(0.022, 0.034, len, 12), dark, 0, 0, 0);
    m.position.copy(top).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    put(new THREE.SphereGeometry(0.04, 12, 8), brass, foot.x, 0.02, foot.z).scale.y = 0.6;
  }

  // light rays (cutaway only): each leg is a thin cylinder that grows along its path
  const legs = []; let total = 0, focus = null;
  if (cut) {
    const rayMat = keep(new THREE.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false }));
    const geo = keep(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 6)); geo.translate(0, 0.5, 0);
    for (const plane of PLANES) for (const h of HEIGHTS) {
      if (h === 0 && plane) continue;
      const pts = path(h).map(([x, y]) => new THREE.Vector3(x, y * Math.cos(plane), y * Math.sin(plane))); let s = 0;
      for (let i = 0; i < 3; i++) {
        const d = pts[i + 1].clone().sub(pts[i]), len = d.length(), g = new THREE.Group(), m = new THREE.Mesh(geo, rayMat);
        g.position.copy(pts[i]); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); tube.add(g); legs.push({ m, g, s0: s, len }); s += len; total = Math.max(total, s);
      }
    }
    focus = glowSprite(0xffe27a, 0.3, 1); focus.position.set(X_FOC, 0, 0); tube.add(focus); made.push(focus.material);
  }

  const pose = (t, aim, light) => {
    pivot.rotation.z = Math.min(1, Math.max(0, aim)) * MAX_TILT;
    const s = Math.min(1, Math.max(0, light)) * total;
    for (const l of legs) { const f = Math.min(1, Math.max(0, (s - l.s0) / l.len)); l.g.visible = f > 0; l.m.scale.y = f * l.len; }
    if (focus) focus.material.opacity = (s > total * 0.5 ? 1 : 0) * (0.75 + 0.25 * Math.sin(t * 3));
  };
  const D = meta.animatable, bounds = tightBounds(object, a => pose(0, a, 1), [1, 0.5, 0]); pose(0, D.aim.default, D.light.default);
  return {
    object, bounds,
    update(t, state) { pose(t, state?.params?.aim ?? D.aim.default, state?.params?.light ?? D.light.default); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
