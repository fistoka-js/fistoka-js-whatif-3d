// Prop: kidney. A smooth bean-shaped kidney; from the dip on its inner side (the hilum) come the renal artery (red), the
// renal vein (blue) and the ureter, which runs down. With "cut" the front half is sliced away to show the inside: the
// pale outer cortex, the dark striped medulla pyramids, and the funnel of the renal pelvis that drains into the ureter.
// Exports: meta, build(params, ctx). Static.

import * as THREE from 'three';
import { tube } from './lib/sweep.js';

export const meta = {
  name: 'kidney',
  summary: 'A bean-shaped kidney with its artery, vein and ureter. "cut" slices it open to show cortex, medulla pyramids and pelvis.',
  notes: 'Hilum (where the tubes join) on the left, ureter running down; the cut face points at the camera (+z).',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#9a3a3c', doc: 'outer kidney colour' },
    cut: { type: 'bool', default: false, doc: 'slice the front half away to show the inside' },
  },
  animatable: {},
};

// A point of the kidney from a unit-sphere direction (x right, y up, z front). Bent into a bean, dipped in at the hilum (left).
// It depends on z only through the depth, so the cut face (z = 0) outline is exactly the outline of the front half.
function kidneyXY(x, y) {
  let kx = x * 0.25 + 0.1 * (1 - y * y) - 0.1;
  const ky = y * 0.45 * (1 - 0.08 * x);
  if (x < 0) kx += 0.075 * Math.pow(-x, 1.5) * Math.exp(-((y / 0.3) ** 2));
  return [kx, ky];
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const group = new THREE.Group(), cut = !!params.cut;
  const outer = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.32, rim: 0.3 }));
  const geo = keep(new THREE.SphereGeometry(1, 56, 40)), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), [kx, ky] = kidneyXY(x, y);
    let kz = z * 0.17 * (1 - 0.25 * Math.max(0, -x) * Math.exp(-((y / 0.3) ** 2)));
    if (cut) kz = Math.min(kz, 0);
    pos.setXYZ(i, kx, ky, kz);
  }
  geo.computeVertexNormals();
  const outerMesh = new THREE.Mesh(geo, outer);
  group.add(outerMesh);
  const tinted = [];   // cut-face layers whose shade follows the "color" action (see setColor)

  // Hilum: the deepest point of the inner dip. Artery, vein and ureter leave from it.
  const [hx] = kidneyXY(-1, 0);
  const red = keep(ctx.mat.solid(0xc8323c, { rough: 0.4, main: false })), blue = keep(ctx.mat.solid(0x4a64cc, { rough: 0.4, main: false }));
  const pale = keep(ctx.mat.solid(0xeedcb0, { rough: 0.45, rim: 0.25, main: false }));
  const add = (g, m) => group.add(new THREE.Mesh(keep(g), m));
  add(tube(THREE, [[hx + 0.06, 0.05, 0.0], [hx - 0.06, 0.07, 0.0], [hx - 0.2, 0.1, -0.02]], 0.022, 0.022, 14, 12), red);
  add(tube(THREE, [[hx + 0.06, 0.1, 0.03], [hx - 0.06, 0.14, 0.04], [hx - 0.21, 0.19, 0.03]], 0.028, 0.028, 14, 12), blue);
  add(tube(THREE, [[hx + 0.07, -0.04, 0.0], [hx - 0.03, -0.1, 0.0], [hx - 0.05, -0.3, 0.0], [hx - 0.02, -0.55, 0.0]], 0.032, 0.017, 30, 12), pale);
  // Open ends of the cut vessels and ureter: small dark discs.
  const ends = keep(ctx.mat.solid(0x5a1e24, { rough: 0.8, main: false }));
  for (const [x, y, z, r, rz] of [[hx - 0.2, 0.1, -0.02, 0.022, 0.2], [hx - 0.21, 0.19, 0.03, 0.028, 0.3]]) {
    const d = new THREE.Mesh(keep(new THREE.CircleGeometry(r * 0.98, 14)), ends);
    d.position.set(x, y, z); d.rotation.set(0, -Math.PI / 2, rz); group.add(d);
  }

  if (cut) {
    // The cut face, drawn as flat layers just in front of z = 0: cortex (the whole outline), then the medulla pyramids
    // (each a fan of thin wedges in two shades, which reads as the striped tubules), then the pelvis and calyces.
    const outline = [];
    for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2, [x, y] = kidneyXY(Math.cos(a), Math.sin(a)); outline.push(new THREE.Vector2(x, y)); }
    const edgeAt = a => { // distance from the sinus centre to the outline along angle a
      let best = 0;
      for (const p of outline) { const q = p.clone().sub(C), ang = Math.atan2(q.y, q.x), d = Math.abs(((ang - a + 9 * Math.PI) % (2 * Math.PI)) - Math.PI); if (d < 0.07) best = Math.max(best, q.length()); }
      return best || 0.2;
    };
    const C = new THREE.Vector2(hx + 0.1, 0);
    // Layers are "main" so the glow action lights them in their own colours; setColor below tints them instead of painting them flat.
    const layer = (shapes, color, z, tint = true) => {
      const m = keep(ctx.mat.solid(color, { rough: 0.7, rim: 0.05 }));
      const g = keep(new THREE.ShapeGeometry(shapes, 6)); g.translate(0, 0, z);
      group.add(new THREE.Mesh(g, m));
      if (tint) tinted.push({ m, hsl: new THREE.Color(color).getHSL({}, THREE.SRGBColorSpace) });
    };
    layer([new THREE.Shape(outline)], 0xc86a5c, 0.004);
    const pyr = [[], []], fans = [];
    for (let k = 0; k < 7; k++) {
      const a = -1.95 + k * 0.65, e = edgeAt(a), apex = C.clone().add(new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(0.1));
      fans.push(a);
      for (let w = 0; w < 6; w++) {
        const b0 = a - 0.26 + (w / 6) * 0.52, b1 = a - 0.26 + ((w + 1) / 6) * 0.52;
        const p0 = C.clone().add(new THREE.Vector2(Math.cos(b0), Math.sin(b0)).multiplyScalar(Math.min(edgeAt(b0), e) * 0.78));
        const p1 = C.clone().add(new THREE.Vector2(Math.cos(b1), Math.sin(b1)).multiplyScalar(Math.min(edgeAt(b1), e) * 0.78));
        pyr[w % 2].push(new THREE.Shape([apex, p0, p1]));
      }
    }
    layer(pyr[0], 0x7a2430, 0.008); layer(pyr[1], 0x8c3240, 0.009);
    // Pelvis: a round funnel at the sinus with a cup (calyx) reaching each pyramid tip, opening out through the hilum.
    const pelvis = [];
    for (let i = 0; i < 120; i++) {
      const a = -Math.PI + (i / 120) * Math.PI * 2;
      let r = 0.06;
      for (const f of fans) r += 0.045 * Math.exp(-(((a - f) / 0.2) ** 2));
      r = Math.max(r, (C.x - hx - 0.03) * Math.exp(-(((Math.PI - Math.abs(a)) / 0.35) ** 2)));   // towards the hilum, staying inside the outline
      pelvis.push(new THREE.Vector2(C.x + Math.cos(a) * r, C.y + Math.sin(a) * r * 0.9));
    }
    layer([new THREE.Shape(pelvis)], 0xf1ddb6, 0.012, false);   // the pale pelvis keeps its colour
  }
  // A new colour turns the cortex and pyramids by the same hue and saturation step as the outside, so their light/dark
  // stripes still read. At the default colour nothing changes.
  const base = new THREE.Color(ctx.color(meta.params.color.default)).getHSL({}, THREE.SRGBColorSpace), white = new THREE.Color(0xffffff);
  let cur = null;
  return {
    object: group,
    setColor(hex) {
      if (hex === cur) return;
      cur = hex;
      ctx.mat.setColor(outerMesh, hex);
      const h = new THREE.Color(hex).getHSL({}, THREE.SRGBColorSpace), ks = h.s / Math.max(base.s, 1e-3);
      for (const { m, hsl } of tinted) {
        m.color.setHSL(hsl.h + h.h - base.h, Math.min(1, hsl.s * ks), Math.min(0.95, Math.max(0.05, hsl.l + 0.5 * (h.l - base.l))), THREE.SRGBColorSpace);
        m.userData.rimColor.value.copy(m.color).lerp(white, 0.6);
      }
    },
    dispose() { for (const x of made) x.dispose(); },
  };
}
