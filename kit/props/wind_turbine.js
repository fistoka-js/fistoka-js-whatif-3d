// Prop: wind_turbine. A modern three-blade turbine on a tapered white tower; rotor faces +z.
// Optional cutaway: the nacelle turns to glass and shows main shaft, gearbox and a generator (coil + magnets).
// Exports: meta, build(params, ctx). Blade angle is rpm * t, so set rpm at the start of a shot (changing it mid-shot jumps the angle).

import * as THREE from 'three';
import { rbox, kit } from './lib/machines.js';

export const meta = {
  name: 'wind_turbine',
  summary: 'Spinning three-blade wind turbine; cutaway shows gearbox and generator. For wind power, energy.',
  tags: ['machine', 'energy', 'everyday'],
  floats: false,
  params: {
    color: { type: 'color', default: '#f1f4f7', doc: 'colour of tower, nacelle and blades (white by default)' },
    cutaway: { type: 'bool', default: false, doc: 'true: nacelle becomes glass and shows main shaft, gearbox and generator with coil and magnets' },
  },
  animatable: {
    rpm: { type: 'number', min: 0, max: 30, default: 15, doc: 'blade turns per minute (real turbines: 10 to 20); also the generator glow. Set at shot start; 0 = still. Do NOT animate rpm with set: the blade angle is rpm times the shot time, so changing rpm mid-shot makes the blades jump, unwind backwards (ramp to 0 for "wind drops") or speed up more than asked. A turbine that is stopped must have rpm 0 from the start of the shot' },
  },
};

const H = 2.0, R = 1.1, AXIS = H + 0.18, GEAR_UP = 6;   // tower height, blade length, hub height, generator speed-up (real: ~100, too fast to see)
const TAU = Math.PI * 2;

function bladeGeometry() {
  const span = [0.1, 0.25, 0.5, 0.8, R], chord = [0.07, 0.16, 0.115, 0.07, 0.022];
  const s = new THREE.Shape();
  span.forEach((y, i) => { const x = -chord[i] * 0.3; if (i) s.lineTo(x, y); else s.moveTo(x, y); });
  for (let i = span.length - 1; i >= 0; i--) s.lineTo(chord[i] * 0.7, span[i]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -0.01); g.rotateY(0.3);   // pitch the blade so it catches the wind
  return g;
}

export function build(params, ctx) {
  const k = kit(ctx), root = new THREE.Group(), cut = !!params.cutaway;
  const col = ctx.color(params.color);
  const white = k.main(col, { rough: 0.35, metal: 0.05 }), grey = k.mat(0x8d97a3, { rough: 0.4, metal: 0.4 }), dark = k.mat(0x39414d, { rough: 0.5, metal: 0.3 });
  const silver = k.mat(0xc4ccd6, { rough: 0.25, metal: 0.6 });
  const m = (g, mt, x = 0, y = 0, z = 0, p = root) => k.mesh(g, mt, x, y, z, p);
  const cyl = (r0, r1, h, seg = 24) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg); g.rotateX(Math.PI / 2); return g; };   // axis along z

  m(new THREE.CylinderGeometry(0.19, 0.22, 0.05, 24), grey, 0, 0.025, 0);
  m(new THREE.CylinderGeometry(0.055, 0.11, H, 24), white, 0, H / 2 + 0.05, 0);
  // Nacelle: solid, or one glass box with a floor plate when cut away.
  const NW = 0.4, NH = 0.36, NL = 1.0, NZ = -0.1;
  if (cut) {
    const glass = k.raw(new THREE.MeshStandardMaterial({ color: 0xcfe3f2, roughness: 0.15, transparent: true, opacity: 0.2, depthWrite: false }));
    m(rbox(NW, NH, NL, 0.05), glass, 0, AXIS, NZ);
    m(rbox(NW * 0.9, 0.03, NL * 0.95, 0.01), grey, 0, AXIS - NH / 2 + 0.03, NZ);
  } else m(rbox(NW, NH, NL, 0.06), white, 0, AXIS, NZ);

  // Rotor: three blades and a nose cone, turning about z.
  const rotor = new THREE.Group(); rotor.position.set(0, AXIS, 0.42); root.add(rotor);
  const nose = m(new THREE.SphereGeometry(0.11, 20, 14), white, 0, 0, 0.07, rotor); nose.scale.z = 1.5;
  const bg = bladeGeometry();
  for (let i = 0; i < 3; i++) { const b = m(bg, white, 0, 0, 0, rotor); b.rotation.z = i * TAU / 3; }

  const spin = [], fast = [];   // parts turning with the blades, parts turning GEAR_UP times faster
  let coilMat = null;
  if (cut) {
    const shaft = new THREE.Group(); shaft.position.set(0, AXIS, 0); root.add(shaft); spin.push(shaft);
    m(cyl(0.035, 0.035, 0.5, 16), silver, 0, 0, 0.18, shaft);
    m(new THREE.BoxGeometry(0.13, 0.014, 0.05), dark, 0, 0, 0.3, shaft);                  // flat on the shaft so its turning is visible
    m(new THREE.BoxGeometry(0.014, 0.13, 0.05), dark, 0, 0, 0.3, shaft);
    m(rbox(0.16, 0.14, 0.1, 0.03), grey, 0, AXIS - 0.05, 0.2);                           // main bearing block
    m(cyl(0.12, 0.12, 0.3), k.mat(0x4a7bd1, { rough: 0.4, metal: 0.3 }), 0, AXIS, -0.07);   // gearbox
    for (const z of [-0.2, -0.07, 0.06]) m(cyl(0.135, 0.135, 0.03), dark, 0, AXIS, z);
    const hs = new THREE.Group(); hs.position.set(0, AXIS, 0); root.add(hs); fast.push(hs);
    m(cyl(0.022, 0.022, 0.22, 12), silver, 0, 0, -0.3, hs);
    // Generator: a rotor with four magnets (red N, blue S) inside a ring of eight copper coils.
    const gz = -0.47, gl = 0.26;
    m(cyl(0.065, 0.065, gl, 20), grey, 0, 0, gz, hs);
    const red = k.mat(0xd8322c, { rough: 0.4, metal: 0.3 }), blue = k.mat(0x2f6fd8, { rough: 0.4, metal: 0.3 });
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4, mg = m(new THREE.BoxGeometry(0.05, 0.05, gl), i % 2 ? blue : red, Math.cos(a) * 0.09, Math.sin(a) * 0.09, gz, hs);
      mg.rotation.z = a;
    }
    coilMat = k.raw(new THREE.MeshStandardMaterial({ color: 0xc8742f, roughness: 0.35, metalness: 0.6, emissive: 0xffb347, emissiveIntensity: 0 }));
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.2; m(cyl(0.028, 0.028, gl * 0.9, 12), coilMat, Math.cos(a) * 0.14, AXIS + Math.sin(a) * 0.14, gz); }
    for (const dz of [-1, 1]) m(cyl(0.165, 0.165, 0.02, 24), dark, 0, AXIS, gz + dz * (gl / 2 + 0.01));
  }
  spin.push(rotor);
  const bounds = new THREE.Box3(new THREE.Vector3(-R, 0, -0.6), new THREE.Vector3(R, AXIS + R, 0.6));   // fixed, so spinning blades do not change the framing
  return {
    object: root, bounds,
    update(t, state) {
      const rpm = Math.min(30, Math.max(0, state.params.rpm)), a = -rpm * t / 60 * TAU;
      spin.forEach(o => { o.rotation.z = a; });
      fast.forEach(o => { o.rotation.z = a * GEAR_UP; });
      if (coilMat) coilMat.emissiveIntensity = rpm / 30 * (0.9 + 0.1 * Math.sin(t * 9));
    },
    dispose() { bg.dispose(); k.dispose(); },
  };
}
