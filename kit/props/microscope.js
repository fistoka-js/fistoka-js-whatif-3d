// Prop: microscope. A classic light microscope: base with lamp, stage with slide and clips, turret with objectives,
// curved arm with focus knob, eyepiece tube. `focus` slides the tube down toward the slide; `light` lights the lamp and the beam.
// cutaway: true makes the tube see-through and runs the beam up through slide, objective and eyepiece.
// By eye: all sizes and colours. Units: floor y 0, the tube axis is x 0 z 0, the viewer looks along -z.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { glowSprite } from '../engine/materials.js';

export const meta = {
  name: 'microscope',
  summary: 'A light microscope with lamp, slide, 2-3 lenses and eyepiece; focus moves the tube, light lights the beam.',
  notes: 'Faces the camera, eyepiece up. cutaway: true shows the light path through slide, objective and eyepiece.',
  tags: ['science', 'light', 'optics', 'lab', 'biology'],
  floats: false,
  params: {
    color: { type: 'color', default: '#2e6bb8', doc: 'colour of the arm, base and tube' },
    objectives: { type: 'enum', values: ['2', '3'], default: '3', doc: 'how many lenses on the turret' },
    cutaway: { type: 'bool', default: false, doc: 'true: see-through tube with the light path drawn' },
  },
  animatable: {
    focus: { min: 0, max: 1, default: 0.4, doc: 'focus knob: 0 tube up, far from the slide, 1 tube down close to it' },
    light: { min: 0, max: 1, default: 1, doc: 'lamp brightness and light beam through the slide: 0 off, 1 full' },
  },
};

const DROP = 0.06, TIP = 0.98, LAMP_TOP = 0.315, WARM = 0xffe9a8;
const clamp01 = v => Math.min(1, Math.max(0, v));

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, cut = params.cutaway;
  const object = new THREE.Group(), head = new THREE.Group(), knob = new THREE.Group();
  head.name = 'head'; object.add(head);
  const col = ctx.color(params.color);
  const body = keep(ctx.mat.solid(col, { rough: 0.4, metal: 0.15 }));
  const dark = keep(ctx.mat.solid(0x2b2f36, { rough: 0.4, metal: 0.5, main: false }));
  const brass = keep(ctx.mat.solid(0xd9a441, { rough: 0.3, metal: 0.7, rim: 0.3, main: false }));
  const steel = keep(ctx.mat.solid(0xcdd3da, { rough: 0.25, metal: 0.8, main: false }));
  const see = (m, o) => { if (cut) { m.transparent = true; m.opacity = o; m.depthWrite = false; } return keep(m); };
  const tubeMat = see(ctx.mat.solid(col, { rough: 0.35, metal: 0.1 }), 0.2);
  const objMat = see(ctx.mat.solid(0xcdd3da, { rough: 0.25, metal: 0.8, main: false }), 0.35);
  const eyeMat = see(ctx.mat.solid(0x1a1c20, { rough: 0.5, metal: 0.3, main: false }), 0.35);
  const glass = keep(ctx.mat.solid(0xbfe6ff, { rough: 0.08, metal: 0.1, rim: 0.7, main: false, transparent: true, opacity: 0.55 }));
  const lampMat = keep(ctx.mat.solid(0x777b80, { rough: 0.4, main: false })); lampMat.emissive = new THREE.Color(WARM);

  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(keep(geo), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const cyl = (parent, r1, r0, y0, y1, mat, x = 0, z = 0) => add(parent, new THREE.CylinderGeometry(r1, r0, y1 - y0, 32), mat, x, (y0 + y1) / 2, z);
  const box = (parent, w, h, d, mat, x, y, z) => add(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // base: rounded slab, then lamp housing with a lit lens on top, condenser under the stage
  const rr = (w, d, r) => { const s = new THREE.Shape(), x = w / 2, y = d / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
  const slab = new THREE.ExtrudeGeometry(rr(1.2, 0.94, 0.2), { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  slab.rotateX(-Math.PI / 2); slab.translate(0, 0.03, 0); add(object, slab, body);
  cyl(object, 0.15, 0.17, 0.16, 0.3, dark);
  cyl(object, 0.12, 0.12, 0.3, LAMP_TOP, lampMat);
  cyl(object, 0.1, 0.07, 0.72, 0.8, see(ctx.mat.solid(0x2b2f36, { rough: 0.4, metal: 0.5, main: false }), 0.35));

  // arm: curved tube behind the stage, ending in a collar the tube slides through
  const armCurve = new THREE.CatmullRomCurve3([[0, 0.12, -0.36], [0, 0.5, -0.55], [0, 1.0, -0.58], [0, 1.45, -0.5], [0, 1.68, -0.26], [0, 1.7, -0.08]].map(p => new THREE.Vector3(...p)));
  add(object, new THREE.TubeGeometry(armCurve, 48, 0.1, 14), body).scale.x = 1.3;
  cyl(object, 0.15, 0.15, 1.54, 1.8, body);
  box(object, 0.34, 0.08, 0.4, body, 0, 0.8, -0.36);

  // stage: plate with a hole for the light, slide, clips
  const plate = rr(0.95, 0.74, 0.04); plate.holes.push(new THREE.Path().absarc(0, 0.05, 0.09, 0, Math.PI * 2, true));
  const stage = new THREE.ExtrudeGeometry(plate, { depth: 0.05, bevelEnabled: false });
  stage.rotateX(-Math.PI / 2); stage.translate(0, 0.8, 0.05); add(object, stage, dark);
  box(object, 0.66, 0.015, 0.22, glass, 0, 0.8575, 0);
  add(object, new THREE.SphereGeometry(0.045, 20, 12), keep(ctx.mat.solid(0xd94f9b, { rough: 0.4, main: false })), 0, 0.868, 0).scale.y = 0.4;
  for (const s of [-1, 1]) { box(object, 0.2, 0.012, 0.06, brass, 0.3 * s, 0.874, 0); cyl(object, 0.025, 0.025, 0.85, 0.88, brass, 0.4 * s, 0); }

  // focus knob: one axle through the arm with a notch on each end so the turn is visible
  knob.position.set(0, 0.95, -0.575); object.add(knob);
  add(knob, new THREE.CylinderGeometry(0.12, 0.12, 0.5, 28), steel).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) { add(knob, new THREE.CylinderGeometry(0.075, 0.075, 0.07, 24), brass, 0.285 * s, 0, 0).rotation.z = Math.PI / 2; box(knob, 0.1, 0.03, 0.03, dark, 0.2 * s, 0.12, 0); }

  // moving head: tube, eyepiece, turret and objectives all slide down together
  cyl(head, 0.09, 0.09, 1.3, 2.08, tubeMat);
  cyl(head, 0.062, 0.062, 2.08, 2.3, eyeMat); cyl(head, 0.078, 0.078, 2.24, 2.32, eyeMat); cyl(head, 0.075, 0.075, 2.06, 2.1, brass);
  cyl(head, 0.24, 0.2, 1.26, 1.33, dark);
  const obj = (x, len, tilt) => { const g = new THREE.Group(); g.position.set(x, 1.27, 0); g.rotation.z = tilt; head.add(g);
    cyl(g, 0.078, 0.052, -len, 0, objMat); cyl(g, 0.082, 0.082, -0.08, -0.03, brass); cyl(g, 0.052, 0.046, -len - 0.01, -len + 0.01, dark); };
  obj(0, 0.3, 0); obj(0.15, 0.22, 0.5); if (params.objectives === '3') obj(-0.15, 0.17, -0.5);

  // light: lamp glow, beam up to the objective, and (cutaway) the beam on inside the tube to the eye
  const beamMat = keep(new THREE.MeshBasicMaterial({ color: WARM, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  const beamGeo = keep(new THREE.CylinderGeometry(0.05, 0.1, 1, 24, 1, true)); beamGeo.translate(0, 0.5, 0);
  const beam = new THREE.Mesh(beamGeo, beamMat); beam.name = 'beam'; beam.position.y = LAMP_TOP; ctx.mat.noBounds(beam); object.add(beam);
  const lampGlow = glowSprite(WARM, 0.55, 1); lampGlow.position.set(0, LAMP_TOP + 0.04, 0); object.add(lampGlow); made.push(lampGlow.material);
  let upper = null, eyeGlow = null;
  if (cut) {
    const ug = keep(new THREE.CylinderGeometry(0.02, 0.05, 1.32, 20, 1, true)); upper = new THREE.Mesh(ug, beamMat); upper.position.y = TIP + 0.66; ctx.mat.noBounds(upper); head.add(upper);
    for (const [y, r] of [[1.2, 0.05], [2.14, 0.04]]) { const l = add(head, new THREE.SphereGeometry(1, 20, 12), glass, 0, y, 0); l.scale.set(r, 0.012, r); }
    eyeGlow = glowSprite(WARM, 0.4, 1); eyeGlow.position.set(0, 2.38, 0); head.add(eyeGlow); made.push(eyeGlow.material);
  }

  const pose = (t, focus, light) => {
    const f = clamp01(focus), on = clamp01(light), k = on * (0.96 + 0.04 * Math.sin(t * 7));
    head.position.y = -f * DROP; knob.rotation.x = f * Math.PI * 4;
    beam.scale.y = TIP + head.position.y - 0.005 - LAMP_TOP; beam.visible = on > 0; beamMat.opacity = 0.3 * k;
    lampMat.emissiveIntensity = 2.4 * k; lampMat.color.set(0x777b80).lerp(new THREE.Color(WARM), on * 0.5);
    lampGlow.material.opacity = 0.9 * k; lampGlow.visible = on > 0;
    if (eyeGlow) { eyeGlow.material.opacity = 0.9 * k; eyeGlow.visible = on > 0; }
  };
  const D = meta.animatable, bounds = tightBounds(object, a => pose(0, a, 1), [0, 1]); pose(0, D.focus.default, D.light.default);
  return {
    object, bounds,
    update(t, state) { pose(t, state?.params?.focus ?? D.focus.default, state?.params?.light ?? D.light.default); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
