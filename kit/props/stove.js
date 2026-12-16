// Prop: stove. A kitchen cooker with four burners and a knob under each. Each burner has its own animatable heat 0..1.
// Exports: meta, build(params, ctx). Front = +z (knobs and oven door). Kinds: gas (blue flames on a cast-iron grate),
// electric (spiral coil that glows red), induction (black glass top with stylised glowing rings). No pots are included.

import * as THREE from 'three';
import { kit, rbox } from './lib/machines.js';

const BURNERS = ['back_left', 'back_right', 'front_left', 'front_right'];
const KNOB_ORDER = ['back_left', 'front_left', 'front_right', 'back_right']; // knobs left to right across the front
const POS = { back_left: [-0.25, -0.17, 0.085], back_right: [0.25, -0.17, 0.07], front_left: [-0.25, 0.15, 0.07], front_right: [0.25, 0.15, 0.105] };
const TOP = 0.26; // height of the cooking surface

export const meta = {
  name: 'stove',
  summary: 'A kitchen stove top with 4 burners, each glowing or flaming on its own. For cooking, boiling, heat, energy.',
  tags: ['machine', 'everyday', 'energy'],
  floats: false,
  notes: 'About 1 wide, 0.8 deep and 0.26 high to the cooking surface (gas adds a grate to about 0.405). Front is +z (rotate to turn it). '
    + 'Burner heat is 0 (cold) to 1 (full); each burner and its knob move together. The four burners are at about x -0.25 and 0.25 (of the 1.0 width) '
    + 'at the back and front. The induction glow is a stylised heat marker; real induction glass stays dark and the pan heats. There is NO pot, pan, water or steam: add a beaker, ball or steam_plume prop above a burner for those.',
  params: {
    color: { type: 'color', default: '#d8dce2', doc: 'colour of the cooker body (enamel or steel)' },
    kind: { type: 'enum', values: ['gas', 'electric', 'induction'], default: 'gas', doc: 'gas = blue flames on a grate; electric = red coil; induction = black glass with stylised glowing rings, a heat cue only (real induction glass stays dark: the magnetic field heats the pan, not the glass)' },
  },
  animatable: Object.fromEntries(BURNERS.map(b => [b, { min: 0, max: 1, default: 0, doc: `heat of the ${b.replace('_', ' ')} burner (0 = off and cold, 1 = full)` }])),
};

const clamp01 = v => Math.min(1, Math.max(0, v));

export function build(params, ctx) {
  const k = kit(ctx), group = new THREE.Group();
  const m = (g, mt, x, y, z, parent = group) => k.mesh(g, mt, x, y, z, parent);
  const dark = k.mat(0x24272d, { rough: 0.45 }), black = k.mat(0x15171b, { rough: 0.25 }), iron = k.mat(0x1d1f23, { rough: 0.7 });
  const kind = params.kind;
  // Body, oven door, handle, knobs.
  m(rbox(1, TOP, 0.8, 0.04), k.main(ctx.color(params.color), { rough: 0.35, metal: 0.15 }), 0, TOP / 2, 0);
  m(rbox(0.82, 0.15, 0.02, 0.02), k.mat(0x1c2026, { rough: 0.08, rim: 0.7 }), 0, 0.085, 0.4);
  m(new THREE.CylinderGeometry(0.01, 0.01, 0.7, 10), k.mat(0xc4c9d1, { rough: 0.3, metal: 0.8 }), 0, 0.165, 0.43).rotation.z = Math.PI / 2;
  const knobs = {};
  KNOB_ORDER.forEach((b, i) => {
    const g = new THREE.Group(); g.position.set(-0.36 + i * 0.24, 0.222, 0.4); group.add(g);
    m(new THREE.CylinderGeometry(0.036, 0.04, 0.04, 20), dark, 0, 0, 0.02, g).rotation.x = Math.PI / 2;
    m(new THREE.BoxGeometry(0.01, 0.034, 0.012), k.mat(0xf2f2f2, { rough: 0.4 }), 0, 0.012, 0.044, g);
    knobs[b] = g;
  });
  const flames = {}, glows = {}, heat = {};
  const glowColor = kind === 'gas' ? 0x4f8bff : 0xff5a22;
  for (const b of BURNERS) {
    const [x, z, r] = POS[b], at = new THREE.Group(); at.position.set(x, TOP, z); group.add(at);
    if (kind === 'gas') {
      m(new THREE.CylinderGeometry(r * 1.25, r * 1.3, 0.012, 28), dark, 0, 0.006, 0, at);
      m(new THREE.CylinderGeometry(r * 0.62, r * 0.7, 0.03, 24), black, 0, 0.027, 0, at);
      m(new THREE.CylinderGeometry(r * 0.4, r * 0.4, 0.008, 20), k.mat(0x9a7a3c, { rough: 0.35, metal: 0.7 }), 0, 0.045, 0, at);
      const outer = new THREE.MeshBasicMaterial({ color: 0x3d7bff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const inner = new THREE.MeshBasicMaterial({ color: 0xc6e6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      k.raw(outer); k.raw(inner);
      const og = new THREE.ConeGeometry(0.019, 0.075, 6).translate(0, 0.0375, 0), ig = new THREE.ConeGeometry(0.011, 0.045, 6).translate(0, 0.0225, 0);
      const list = [];
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2, c = new THREE.Group();
        c.position.set(Math.cos(a) * r * 0.86, 0.03, Math.sin(a) * r * 0.86); c.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16); at.add(c);
        m(og, outer, 0, 0, 0, c); m(ig, inner, 0, 0, 0, c); list.push(c);
      }
      flames[b] = { list, outer, inner };
    } else if (kind === 'electric') {
      m(new THREE.CylinderGeometry(r * 1.2, r * 1.25, 0.01, 28), dark, 0, 0.005, 0, at);
      m(new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.014, 14), black, 0, 0.012, 0, at);
      const pts = [];
      for (let i = 0; i <= 150; i++) { const a = i / 150 * Math.PI * 2 * 3.2, rad = r * (0.2 + 0.78 * i / 150); pts.push(new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad)); }
      heat[b] = k.raw(new THREE.MeshStandardMaterial({ color: 0x2f3136, roughness: 0.6, metalness: 0.3, emissive: 0xff2a05, emissiveIntensity: 0 }));
      m(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.009, 6), heat[b], 0, 0.02, 0, at);
    } else {
      if (b === BURNERS[0]) m(new THREE.BoxGeometry(0.96, 0.012, 0.76), k.mat(0x0d0f12, { rough: 0.08, rim: 0.5 }), 0, TOP + 0.006, 0);
      const hot = k.raw(new THREE.MeshStandardMaterial({ color: 0x6a7078, roughness: 0.4, emissive: 0xff4a1a, emissiveIntensity: 0, side: THREE.DoubleSide }));
      heat[b] = hot;
      for (const [a, c] of [[0.94, 1], [0.58, 0.64]]) m(new THREE.RingGeometry(r * a, r * c, 40).rotateX(-Math.PI / 2), hot, 0, 0.0135, 0, at);
      const disc = new THREE.MeshBasicMaterial({ color: 0xff5a22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      k.raw(disc); heat[b + '_disc'] = disc;
      m(new THREE.CircleGeometry(r * 0.58, 32).rotateX(-Math.PI / 2), disc, 0, 0.0145, 0, at);
    }
    const halo = ctx.mat.glowSprite(glowColor, r * (kind === 'gas' ? 3.4 : 4), 0); halo.position.set(0, 0.06, 0); halo.material.fog = false; k.raw(halo.material); at.add(halo);
    glows[b] = halo;
  }
  // Gas: cast-iron grate (outer frame, centre cross, four feet) above the flames.
  if (kind === 'gas') {
    const y = TOP + 0.13, bar = (w, d, x, z) => m(new THREE.BoxGeometry(w, 0.03, d), iron, x, y, z);
    bar(0.9, 0.026, 0, -0.34); bar(0.9, 0.026, 0, 0.34); bar(0.026, 0.7, -0.45, 0); bar(0.026, 0.7, 0.45, 0); bar(0.9, 0.022, 0, -0.01); bar(0.022, 0.7, 0, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m(new THREE.CylinderGeometry(0.016, 0.02, 0.115, 8), iron, sx * 0.45, TOP + 0.06, sz * 0.34);
  }
  const bounds = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.4), new THREE.Vector3(0.5, kind === 'gas' ? TOP + 0.145 : TOP + 0.03, 0.45));
  const cold = new THREE.Color(0x2f3136), red = new THREE.Color(0xff2a05), orange = new THREE.Color(0xff9a30), cool = new THREE.Color(0x6a7078), tmp = new THREE.Color();
  return {
    object: group, bounds,
    update(t, state) {
      BURNERS.forEach((b, bi) => {
        const L = clamp01(state.params[b] ?? 0), on = Math.min(1, L * 4), fl = 1 + 0.06 * Math.sin(t * 21 + bi * 2.1) + 0.04 * Math.sin(t * 37 + bi);
        knobs[b].rotation.z = -L * 2.6;
        glows[b].material.opacity = 0.7 * L * on * state.opacity * (kind === 'gas' ? fl : 1);
        if (kind === 'gas') {
          const f = flames[b], s = (0.3 + 0.7 * L) * on;
          f.list.forEach((c, i) => { const w = 1 + 0.1 * Math.sin(t * 17 + i * 1.7 + bi * 0.9); c.scale.set(1, Math.max(0.001, s * w), 1); c.visible = s > 0.002; });
          f.outer.opacity = 0.85 * state.opacity; f.inner.opacity = 0.9 * state.opacity;
        } else if (kind === 'electric') {
          heat[b].color.copy(cold).lerp(tmp.set(0x8a2a14), L); heat[b].emissive.copy(red).lerp(orange, 0.25 * L * L); heat[b].emissiveIntensity = 1.5 * Math.pow(L, 0.8) * fl;
        } else {
          heat[b].color.copy(cool).lerp(tmp.set(0xff7a3a), L); heat[b].emissive.copy(red).lerp(orange, L * L); heat[b].emissiveIntensity = 2.2 * L * fl;
          heat[b + '_disc'].opacity = 0.4 * L * state.opacity;
        }
      });
    },
    dispose() { k.dispose(); },
  };
}
