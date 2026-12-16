// Prop: chair. A simple chair, two looks: a plain wooden kitchen chair or a swivel office chair.
// Exports: meta, build(params, ctx). Stands on the ground, facing +z. `spin` turns it, `tilt` tips or reclines it.

import * as THREE from 'three';
import { rbox, kit } from './lib/machines.js';

const WOOD = '#b57b45';   // the colour default; an office chair left at it is drawn dark blue instead of brown

export const meta = {
  name: 'chair',
  summary: 'A chair: plain wooden kitchen chair or swivel office chair. It can spin and tilt back. For seating, balance.',
  tags: ['everyday', 'furniture'],
  floats: false,
  notes: "Seat top is about half the chair's height; the back is the other half; it faces the viewer's side (+z) at rest. look 'wooden': four legs, rails, slatted back; tilt tips the whole chair back on its rear legs (about 14 degrees at 1). look 'office': five-star base with wheels, gas column, padded seat, back and two arms; tilt reclines only the backrest (about 25 degrees at 1). spin turns the whole chair one full turn about its vertical axis (0 to 1 = 0 to 360 degrees). No person, no cushion on the wooden chair, no height adjustment; it does not move by itself. Frame it medium and take care it is not hidden behind other props.",
  params: {
    look: { type: 'enum', values: ['wooden', 'office'], default: 'wooden', doc: "'wooden' kitchen chair or 'office' swivel chair" },
    color: { type: 'color', default: WOOD, doc: "wood colour (wooden) or seat, back and arm-pad colour (office; left at the default it is dark blue); the office frame stays dark grey" },
  },
  animatable: {
    spin: { min: 0, max: 1, default: 0, doc: 'turn about the vertical axis: 0 = facing front, 1 = one full turn' },
    tilt: { min: 0, max: 1, default: 0, doc: 'wooden: tips back on its rear legs; office: backrest reclines (0 = upright, 1 = fully back)' },
  },
};

const OFFICE_BLUE_HEX = '#2f5fa8';
const TIP = 0.25, RECLINE = 0.44;   // radians at tilt = 1 (about 14 and 25 degrees)

function wooden(k, ctx, params, tip) {
  const wood = k.main(ctx.color(params.color), { rough: 0.6, rim: 0.3 });
  const m = (g, x, y, z) => k.mesh(g, wood, x, y, z, tip);
  // Parts are placed relative to the tip pivot: the rear legs' back face sits on it (z = -0.215 in chair space), so the feet stay on the floor.
  const P = 0.215, o = 0.19;
  for (const x of [-o, o]) {
    m(rbox(0.05, 0.5, 0.05, 0.015), x, 0.25, P + o);                 // front legs
    m(rbox(0.05, 1.0, 0.05, 0.015), x, 0.5, P - o);                  // rear legs run up to the back
    m(rbox(0.035, 0.035, 0.34, 0.01), x, 0.2, P);                    // side stretchers
  }
  m(rbox(0.34, 0.035, 0.035, 0.01), 0, 0.2, P + o);                  // front stretcher
  m(rbox(0.48, 0.05, 0.47, 0.02), 0, 0.475, P);                      // seat
  m(rbox(0.36, 0.1, 0.035, 0.012), 0, 0.93, P - o);                  // top rail
  m(rbox(0.36, 0.06, 0.03, 0.01), 0, 0.77, P - o);                   // back slats
  m(rbox(0.36, 0.06, 0.03, 0.01), 0, 0.62, P - o);
}

function office(k, ctx, params, root) {
  const cloth = k.main(ctx.color(params.color === WOOD ? OFFICE_BLUE_HEX : params.color), { rough: 0.8, rim: 0.3 });
  const frame = k.mat(0x2b2f36, { rough: 0.45, metal: 0.2 });
  const chrome = k.mat(0xbfc7d1, { rough: 0.3, metal: 0.8 });
  const m = (g, mt, x, y, z, p = root) => k.mesh(g, mt, x, y, z, p);
  for (let i = 0; i < 5; i++) {                                      // five-star base, a wheel at each tip
    const a = (i / 5) * Math.PI * 2, arm = new THREE.Group();
    arm.rotation.y = a; root.add(arm);
    m(rbox(0.3, 0.04, 0.06, 0.015), frame, 0.15, 0.09, 0, arm);
    m(new THREE.SphereGeometry(0.045, 12, 8), frame, 0.3, 0.045, 0, arm);
  }
  m(new THREE.CylinderGeometry(0.07, 0.09, 0.07, 20), frame, 0, 0.1, 0);
  m(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 16), chrome, 0, 0.26, 0);   // gas column
  m(rbox(0.3, 0.04, 0.3, 0.02), frame, 0, 0.4, 0);                   // seat plate
  m(rbox(0.5, 0.1, 0.48, 0.045), cloth, 0, 0.46, 0.01);              // seat
  for (const s of [-1, 1]) {                                         // armrests: post + pad
    m(rbox(0.04, 0.2, 0.05, 0.015), frame, s * 0.27, 0.58, 0);
    m(rbox(0.07, 0.04, 0.3, 0.02), cloth, s * 0.27, 0.69, 0.02);
  }
  m(rbox(0.06, 0.2, 0.05, 0.02), frame, 0, 0.56, -0.22);             // back support post
  const back = new THREE.Group(); back.position.set(0, 0.5, -0.22); root.add(back);
  m(rbox(0.46, 0.5, 0.08, 0.06), cloth, 0, 0.3, -0.03, back);         // backrest, hinged at the seat
  return back;
}

export function build(params, ctx) {
  const k = kit(ctx), spinG = new THREE.Group(), tipG = new THREE.Group();
  let back = null;
  spinG.add(tipG);
  if (params.look === 'office') back = office(k, ctx, params, tipG);
  else { tipG.position.z = -0.215; wooden(k, ctx, params, tipG); }
  const pose = (spin, tilt) => {
    spinG.rotation.y = spin * Math.PI * 2;
    if (back) back.rotation.x = -tilt * RECLINE; else tipG.rotation.x = -tilt * TIP;
    spinG.updateMatrixWorld(true);
  };
  // Fixed box that holds every pose (spin and tilt): a square wide enough for any turn.
  let r = 0, y0 = Infinity, y1 = -Infinity; const v = new THREE.Vector3();
  for (const tilt of [0, 1]) {
    pose(0, tilt);
    spinG.traverse(o => {
      if (!o.isMesh) return;
      for (let a = o.geometry.attributes.position, i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
        r = Math.max(r, Math.hypot(v.x, v.z)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
    });
  }
  pose(0, 0);
  const bounds = new THREE.Box3(new THREE.Vector3(-r, y0, -r), new THREE.Vector3(r, y1, r));
  return {
    object: spinG,
    bounds,
    // The engine repaints main materials from the colour every frame: an untouched colour on an office chair stays dark blue.
    setColor(hex) { ctx.mat.setColor(spinG, params.look === 'office' && hex === ctx.color(WOOD) ? ctx.color(OFFICE_BLUE_HEX) : hex); },
    update(t, state) {
      const c = x => Math.min(1, Math.max(0, x));
      pose(c(state.params.spin), c(state.params.tilt));
    },
    dispose() { k.dispose(); },
  };
}
