// Prop: magnifying_glass. A round clear lens in a metal rim with a handle running down to the right; a soft glint slides over the lens.
// Exports: meta, build(params, ctx), SHAPE. It faces the viewer (+z), the handle points down-right at 45 degrees.
// The lens is flat-looking glass only: it does NOT magnify or bend what is behind it. The glint is a drawn streak, not a reflection.
// By eye: all sizes, colours, the glint shapes, how fast it drifts and how far the lens sways.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';

export const meta = {
  name: 'magnifying_glass',
  summary: 'A magnifying glass with clear lens, rim and handle; a gentle glint slides over the lens. For looking closely.',
  notes: 'Hovers in the air (not on the floor), faces the viewer, handle down to the right. It does not magnify or distort anything behind it; point at the thing to examine with a label or place it next to it. The glint streaks and sparkle are drawn on the glass and drift slowly by themselves; the lens sways a little left and right.',
  tags: ['science', 'tool', 'light', 'glass', 'investigation'],
  floats: true,
  params: {
    color: { type: 'color', default: '#d9a21b', doc: 'colour of the rim and ferrule (and of the whole handle for kind plastic)' },
    kind: { type: 'enum', values: ['classic', 'plastic'], default: 'classic', doc: 'classic: thin rim, dark wooden handle; plastic: chunky rim and handle, all in color' },
  },
  animatable: {
    glint: { min: 0, max: 1, default: 0.75, doc: 'brightness of the glint streaks and sparkle on the lens: 0 none, 1 strong' },
    sweep: { min: 0, max: 1, default: 0.3, doc: 'where the glint sits across the lens: 0 upper left, 1 lower right (dims at the very edges)' },
  },
};

const R = 0.6, THICK = 0.12, DIR = Math.SQRT1_2;   // lens radius, glass half-thickness relative to R, the 45 degree direction
export const SHAPE = {
  classic: { tube: 0.045, grip: 0x4a2a18, ferrule: true },
  plastic: { tube: 0.075, grip: null, ferrule: false },
};

const tex = (w, h, f) => {   // alpha-only texture (white), f(u, v) in 0..1; made from bytes so it builds in Node
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 4 * (y * w + x); d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * Math.min(1, Math.max(0, f((x + 0.5) / w, (y + 0.5) / h)))); }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
};
const band = () => tex(16, 64, (u, v) => Math.cos(Math.PI / 2 * Math.abs(2 * u - 1)) ** 2 * Math.sin(Math.PI * v) ** 0.6);
const star = () => tex(64, 64, (u, v) => {
  const x = Math.abs(2 * u - 1), y = Math.abs(2 * v - 1), r = Math.hypot(x, y);
  return (Math.max(Math.exp(-y * 20) * (1 - x) ** 2, Math.exp(-x * 20) * (1 - y) ** 2) + 0.9 * Math.exp(-r * 8)) * Math.min(1, 3 * (1 - r));
});

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, S = SHAPE[params.kind] || SHAPE.classic, col = ctx.color(params.color);
  const object = new THREE.Group(), body = new THREE.Group(); object.add(body);
  const add = (geo, mat, name, parent = body) => { const m = new THREE.Mesh(keep(geo), mat); m.name = name; parent.add(m); return m; };
  const frame = keep(ctx.mat.solid(col, { rough: 0.3, metal: 0.6, rim: 0.3 }));
  // rim: a torus, a little thicker in z than wide, so it has a body from the side
  add(new THREE.TorusGeometry(R + S.tube * 0.6, S.tube, 18, 72), frame, 'rim').scale.z = 1.4;
  // glass: a flattened ball, so both faces bulge; faint tint and a bright edge
  const glassMat = keep(ctx.mat.solid(0xbfe3f2, { rough: 0.04, rim: 1.2, main: false, transparent: true, opacity: 0.26 }));
  glassMat.depthWrite = false;
  const glass = add(new THREE.SphereGeometry(R, 48, 24), glassMat, 'glass'); glass.scale.z = THICK; glass.renderOrder = 1;
  // handle: built along +y from the lens centre, then turned to point down-right
  const tool = new THREE.Group(); tool.rotation.z = -3 * Math.PI / 4; body.add(tool);
  const y0 = R + S.tube * 1.4, lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 28);
  if (S.grip !== null) {
    add(lathe([[0.04, y0 - 0.06], [0.07, y0 + 0.02], [0.058, y0 + 0.13], [0.07, y0 + 0.15], [0.07, y0 + 0.19], [0.058, y0 + 0.2]]), frame, 'ferrule', tool);
    const grip = keep(ctx.mat.solid(S.grip, { rough: 0.4, rim: 0.3, main: false })), g0 = y0 + 0.19;
    add(lathe([[0.052, g0], [0.066, g0 + 0.1], [0.078, g0 + 0.35], [0.07, g0 + 0.55], [0.075, g0 + 0.62], [0.05, g0 + 0.68], [0.0, g0 + 0.7]]), grip, 'grip', tool);
  } else {
    add(lathe([[0.05, y0 - 0.06], [0.085, y0 + 0.05], [0.08, y0 + 0.2], [0.105, y0 + 0.5], [0.115, y0 + 0.68], [0.09, y0 + 0.8], [0.0, y0 + 0.83]]), frame, 'grip', tool);
  }
  // glint: two streaks along the "/" direction plus a sparkle, additive and brightness-driven through the colour (the engine fades props through opacity)
  const shine = map => keep(new THREE.MeshBasicMaterial({ map: keep(map), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: 0 }));
  const planeGeo = keep(new THREE.PlaneGeometry(1, 1)), bandTex = band();
  const streaks = [0.55, 0.4].map((k, i) => {
    const mesh = new THREE.Mesh(planeGeo, shine(bandTex)); mesh.name = 'glint'; mesh.renderOrder = 2; mesh.rotation.z = -Math.PI / 4; mesh.userData.noBounds = true; body.add(mesh); return { mesh, k };
  });
  const sparkle = new THREE.Sprite(shine(star())); sparkle.userData.noBounds = true; sparkle.renderOrder = 3; body.add(sparkle);
  const D = meta.animatable, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  let boost = 0;
  const pose = (t, glint, sweep) => {
    body.rotation.y = 0.12 * Math.sin(2 * Math.PI * t / 8);
    const g = clamp(glint + boost) * (0.88 + 0.12 * Math.sin(2 * Math.PI * t / 4)), Rin = 0.9 * R;
    const off = (sweep - 0.5) * 1.6 * R + 0.02 * R * Math.sin(2 * Math.PI * t / 6);   // along the down-right diagonal; sweep 0 = upper left
    const place = (mesh, o, width, k) => {
      const half = Math.sqrt(Math.max(0, Rin * Rin - o * o)), fade = clamp((Rin - Math.abs(o)) / (0.25 * R));
      mesh.position.set(o * DIR, -o * DIR, THICK * R * Math.sqrt(Math.max(0, 1 - (o / R) ** 2)) + 0.006);
      mesh.scale.set(width, Math.max(1e-3, 1.8 * half), 1); mesh.material.color.setScalar(g * k * fade); mesh.visible = g * k * fade > 0.004;
      return { half, fade };
    };
    const main = place(streaks[0].mesh, off, 0.16 * R, streaks[0].k);
    place(streaks[1].mesh, off + 0.2 * R, 0.045 * R, streaks[1].k);
    const s = 0.85 + 0.15 * Math.sin(2 * Math.PI * t / 3.2 + 1);
    sparkle.position.set(off * DIR + 0.6 * main.half * DIR, -off * DIR + 0.6 * main.half * DIR, 0.1);
    sparkle.scale.setScalar(0.34 * R * s * (0.6 + 0.4 * g)); sparkle.material.color.setScalar(g * 0.9 * main.fade); sparkle.visible = g * main.fade > 0.004;
  };
  const times = Array.from({ length: 16 }, (_, i) => i * 0.5);   // the sway repeats every 8 s
  const bounds = tightBounds(object, t => pose(t, 1, 0.5), times); pose(0, D.glint.default, D.sweep.default);
  return {
    object, bounds,
    setColor(h) { frame.color.setHex(h); frame.userData.rimColor.value.setHex(h).lerp(new THREE.Color(0xffffff), 0.6); },
    setGlow(g) { boost = 0.25 * g; },
    update(t, state) { pose(t, state?.params?.glint ?? D.glint.default, state?.params?.sweep ?? D.sweep.default); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
