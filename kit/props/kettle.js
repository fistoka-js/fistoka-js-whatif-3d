// Prop: kettle. A stovetop kettle on a burner ring, or a cordless electric jug on its power base, with steam puffing from the spout.
// Exports: meta, build(params, ctx), KINDS. Stands on the floor. Animate "steam" (puffs rise from the spout) and "heat" (burner ring glows / base light comes on).
// Steam puffs are soft white sprites; the size box includes their full reach above the spout. Everything is a pure function of t.

import * as THREE from 'three';
import { kit } from './lib/machines.js';

export const KINDS = {
  stovetop: { spout: [0.62, 0.66], base: 0.05 },   // spout tip x, y (kettle units, incl. base height)
  electric: { spout: [0.35, 0.93], base: 0.08 },
};

export const meta = {
  name: 'kettle',
  summary: 'A kettle, stovetop or electric, with steam puffing from the spout. For boiling, heat, tea, evaporation.',
  notes: 'Steam is drawn as soft white puffs above the spout; the size box includes their reach, so the kettle itself fills only about 60% of the box height. The lid is closed; no water level or whistle. Steam 0 = none.',
  tags: ['everyday', 'heat', 'kitchen', 'steam'],
  floats: false,
  params: {
    color: { type: 'color', default: '#cdd5de', doc: 'kettle body colour (steel grey by default)' },
    kind: { type: 'enum', values: ['stovetop', 'electric'], default: 'stovetop', doc: 'stovetop: round steel kettle on a burner ring; electric: tall jug on a power base' },
  },
  animatable: {
    steam: { min: 0, max: 1, default: 0.6, doc: 'steam from the spout (0 = none, 0.5 = gentle puffs, 1 = thick tall plume)' },
    heat: { min: 0, max: 1, default: 0.6, doc: 'heating (0 = cold burner ring or dark base light; 1 = red-orange hot ring, or lit blue base light)' },
  },
};

const PUFFS = 10, STEAM_H = 0.55, clamp = v => Math.min(1, Math.max(0, v));
// smooth = true: the points between the first and last (the flat bottom and top caps) are joined by a smooth curve.
const lathe = (pts, smooth = false) => {
  if (smooth) { const mid = new THREE.SplineCurve(pts.slice(1, -1).map(([r, y]) => new THREE.Vector2(r, y))).getPoints(30); pts = [pts[0], ...mid.map(v => [v.x, v.y]), pts[pts.length - 1]]; }
   return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32); };
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 20, r, 10);

export function build(params, ctx) {
  const kind = KINDS[params.kind] ? params.kind : 'stovetop', K = KINDS[kind], k = kit(ctx), group = new THREE.Group();
  const m = (g, mt, x, y, z) => k.mesh(g, mt, x, y, z, group);
  const body = k.main(ctx.color(params.color), { rough: 0.32, metal: 0.35, rim: 0.3 });
  const dark = k.mat(0x2a2e38, { rough: 0.5 }), b = K.base;
  const ring = k.raw(new THREE.MeshStandardMaterial({ color: 0x3a3030, roughness: 0.5, emissive: 0x000000, emissiveIntensity: 1 }));
  let ringCold, ringHot;
  if (kind === 'stovetop') {
    m(new THREE.CylinderGeometry(0.52, 0.54, 0.04, 32), dark, 0, 0.02, 0);
    const tor = new THREE.TorusGeometry(0.4, 0.032, 10, 36); tor.rotateX(Math.PI / 2);
    m(tor, ring, 0, 0.046, 0); ringCold = new THREE.Color(0x3a3a40); ringHot = new THREE.Color(0xff4a12);
    m(lathe([[0.001, b], [0.36, b], [0.4, b + 0.06], [0.43, b + 0.22], [0.4, b + 0.42], [0.3, b + 0.55], [0.2, b + 0.6], [0.17, b + 0.62], [0.001, b + 0.62]], true), body, 0, 0, 0);
    m(lathe([[0.001, b + 0.69], [0.07, b + 0.68], [0.15, b + 0.64], [0.17, b + 0.61], [0.001, b + 0.61]]), body, 0, 0, 0);
    m(new THREE.SphereGeometry(0.055, 14, 10), dark, 0, b + 0.71, 0);
    m(tube([[0.3, b + 0.2], [0.44, b + 0.32], [0.56, b + 0.5], [0.6, b + 0.6]], 0.06), body, 0, 0, 0);
    m(new THREE.TorusGeometry(0.06, 0.012, 8, 18).rotateX(Math.PI / 2), dark, 0.6, b + 0.6, 0);
    m(tube([[-0.34, b + 0.5], [-0.58, b + 0.55], [-0.62, b + 0.3], [-0.4, b + 0.12]], 0.04), dark, 0, 0, 0);
  } else {
    m(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 32), dark, 0, 0.03, 0);
    const tor = new THREE.TorusGeometry(0.3, 0.018, 8, 36); tor.rotateX(Math.PI / 2);
    m(tor, ring, 0, 0.065, 0); ringCold = new THREE.Color(0x1c2a3c); ringHot = new THREE.Color(0x3ab4ff);
    m(lathe([[0.001, b], [0.3, b], [0.31, b + 0.04], [0.29, b + 0.5], [0.25, b + 0.8], [0.22, b + 0.82], [0.001, b + 0.82]], true), body, 0, 0, 0);
    m(lathe([[0.001, b + 0.86], [0.17, b + 0.85], [0.23, b + 0.82], [0.001, b + 0.82]]), dark, 0, 0, 0);
    m(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 12), dark, 0, b + 0.88, 0);
    m(new THREE.CylinderGeometry(0.05, 0.09, 0.2, 14), body, 0.27, 0.86, 0).rotation.z = -0.9;   // pour spout leaning out, its top at about (0.35, 0.93)
    m(new THREE.TorusGeometry(0.305, 0.022, 8, 36).rotateX(Math.PI / 2), dark, 0, b + 0.1, 0);
    m(tube([[-0.27, b + 0.78], [-0.5, b + 0.7], [-0.52, b + 0.3], [-0.3, b + 0.2]], 0.05), dark, 0, 0, 0);
  }
  // Steam: PUFFS soft sprites. Each rises from the spout tip, drifts, grows and fades; phase offsets are fixed, motion = f(t).
  // Size box: the kettle plus the full reach of the steam (fixed, so the framing never jumps).
  const bounds = new THREE.Box3().setFromObject(group); bounds.expandByPoint(new THREE.Vector3(K.spout[0] + 0.45, K.spout[1] + 0.04 + STEAM_H + 0.25, 0.3)).expandByPoint(new THREE.Vector3(0, 0, -0.3));
  const puffs = [];
  for (let i = 0; i < PUFFS; i++) {
    const o = new THREE.Sprite(k.raw(new THREE.SpriteMaterial({ map: ctx.mat.glowTexture(), color: 0xf6f9ff, transparent: true, opacity: 0, depthWrite: false })));
    o.renderOrder = 3; group.add(o); puffs.push(o);
  }
  const heatMat = ring;
  return {
    object: group, bounds,
    update(t, state) {
      const s = clamp(state.params.steam), h = clamp(state.params.heat);
      heatMat.color.copy(ringCold).lerp(ringHot, h * 0.5); heatMat.emissive.copy(ringHot).multiplyScalar(h * h);
      heatMat.emissiveIntensity = kind === 'stovetop' ? 1 : 1.4;
      const H = 0.15 + (STEAM_H - 0.15) * s, fade = clamp(s * 4);
      puffs.forEach((p, i) => {
        const ph = (t * 0.4 + i / PUFFS) % 1, sway = Math.sin(t * 1.3 + i * 2.1);
        p.visible = fade > 0;
        p.position.set(K.spout[0] + 0.03 + 0.1 * ph + 0.05 * sway * ph, K.spout[1] + 0.04 + ph * H, 0.03 * Math.cos(i * 2.4) * ph);
        p.scale.setScalar(0.16 + 0.34 * ph * (0.6 + 0.4 * s));
        p.material.opacity = 0.9 * Math.sin(Math.PI * ph) * fade;
      });
    },
    dispose() { k.dispose(); },
  };
}
