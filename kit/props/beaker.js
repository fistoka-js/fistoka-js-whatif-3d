// Prop: beaker. Laboratory glass with a white scale: a 250 ml beaker, a 250 ml conical (Erlenmeyer) flask or a 100 ml measuring cylinder, with liquid.
// Exports: meta, build(params, ctx), SPECS (the shapes, in millimetres). The marks are placed by adding up the volume inside the glass, so the scale is true to the shape.
// Sources. Beaker 70 x 95 mm: Carl Roth, DURAN beaker low form 250 ml. Scale 25 to 200 ml every 25 ml, white print: Fisher Scientific, Kimax low form beakers.
// Flask 85 x 140 mm, neck 34 mm: Sigma-Aldrich Z232815 (ISO 1773). Cylinder 29 x 256 mm, 1 ml marks, six-sided foot: DWK DURAN 213902402 (ISO 4788).
// Read at the middle of the meniscus: Wikipedia "Meniscus (liquid)"; 2.71 mm, over which it dies away from the glass: Wikipedia "Capillary length".
// Oil on water: American Chemical Society, Inquiry in Action lesson 2.5. Boiling, bubbles that start at spots on the hot floor, let go, then merge into columns: Wikipedia "Nucleate boiling".
// By eye: wall thickness, spout, bead and corner radius, flask marks, the size of the foot, hollow base, meniscus height, bubble sizes and speeds, how much they grow on the way up, waves, oil colour and share.

import { arc, cavity, vessel, print, line, text, textWide } from './lib/labGlass.js';
import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';

export const meta = {
  name: 'beaker',
  summary: 'Laboratory glassware with a true white scale and liquid: beaker, conical flask or measuring cylinder; can fill, bubble, boil.',
  notes: 'Clear water: color #ffffff. oil stops the bubbling. No flame included.',
  tags: ['science', 'chemistry', 'glass', 'liquid'],
  floats: false,
  params: {
    color: { type: 'color', default: '#2277e6', doc: 'liquid' },
    kind: { type: 'enum', values: ['beaker', 'conical_flask', 'cylinder'], default: 'beaker', doc: 'cylinder = measuring cylinder' },
    bubbling: { type: 'enum', values: ['none', 'gentle', 'boiling'], default: 'none', doc: 'bubbles rising from the floor' },
    oil: { type: 'bool', default: false, doc: 'yellow oil layer on top' },
  },
  animatable: { fill: { min: 0, max: 1, default: 0.6, doc: '1 = 250 ml (cylinder 100 ml)' } },
};

const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n, v = 1 - u; return [0, 1].map(k => v * v * a[k] + 2 * u * v * b[k] + u * u * c[k]); });
// Flask: a cone leaning in by LEAN degrees from a rounded foot, then a soft shoulder into the neck.
const LEAN = 14.5, flaskSide = (r, y, R, neck) => {
  const a = LEAN * Math.PI / 180, p = [r + R * Math.cos(a), y + R * Math.sin(a)], at = h => p[0] - (h - p[1]) * Math.tan(a), meet = p[1] + (p[0] - neck) / Math.tan(a);
  return [...arc(r, y, R, -90, LEAN, 5), ...bez([at(meet - 11), meet - 11], [neck, meet], [neck, meet + 9], 4)];
};
// The base is hollowed by 0.8 mm, so it rests on a ring; flat on the ground the two surfaces would flicker.
export const SPECS = {
  beaker: {
    ml: 250, bend: 8, spout: 7, lip: 13, marks: [25, 200, 25], numbers: 25, h: 4.6, long: 13, w: 0.55,
    outer: [[0, 0.8], [25, 0.8], ...arc(28, 7, 7, -90, 0, 5), [35, 82], [35.1, 87], ...arc(35.6, 93.6, 1.5, -45, 100, 5)],
    inner: [...arc(35.2, 93.4, 1.6, 120, 190, 2), [33.5, 87], [33.5, 82], ...arc(28, 7.5, 5.5, 0, -90, 5), [0, 2]],
  },
  conical_flask: {
    ml: 250, bend: 10, rows: 7, marks: [25, 200, 25], numbers: 50, h: 5.4, long: 14, w: 0.65,
    outer: [[0, 0.8], [30, 0.8], ...flaskSide(33.5, 9, 9, 17), [17, 132], ...arc(17.6, 137.8, 2.2, -60, 100, 6)],
    inner: [...arc(17.2, 137.6, 2, 130, 200, 2), [15.4, 132], ...flaskSide(33.5, 9.5, 7.5, 15.4).reverse(), [0, 2]],
  },
  cylinder: {
    ml: 100, bend: 24, spout: 6, lip: 9, marks: [1, 100, 1], numbers: 10, h: 4.2, long: 11, w: 0.3,
    outer: [[0, 9], [6, 9], ...arc(20, 18, 5.5, -120, -180, 3), [14.5, 246], ...arc(14.9, 254.6, 1.4, -45, 100, 5)],
    inner: [...arc(14.5, 254.4, 1.5, 120, 190, 2), [13, 247], ...arc(0, 26, 13, 0, -90, 7)],
  },
};

function scale(S) {
  const cav = cavity(S.inner), out = [], [a, b, d] = S.marks, right = S.ml === 100 ? 4 : 1;
  for (let v = a; v <= b; v += d) {
    const y = cav.height(v), big = v % S.numbers === 0, half = v % (S.numbers / 2) === 0, L = S.long * (big ? 1 : half ? 0.75 : 0.5);
    out.push(line(-S.long + right, -S.long + right + L, y, S.w));
    if (big) out.push(...text(v, right + 2, y - S.h / 2, S.h));
  }
  const s = S.h * 1.15, label = `${S.ml} ml`, y = S.ml === 100 ? 222 : cav.height(S.marks[1]) + 11;
  return [...out, ...text(label, -textWide(label, s) / 2, y, s)];
}

// The six-sided glass foot of the cylinder, flat on the floor, rounded a little at the top edge.
function foot(keep) {
  const s = new THREE.Shape(), R = 33, c = 5, at = i => [R * Math.cos(i * Math.PI / 3), R * Math.sin(i * Math.PI / 3)];
  for (let i = 0; i < 6; i++) { const [x, y] = at(i), [px, py] = at(i - 1), [nx, ny] = at(i + 1), k = c / R; s[i ? 'lineTo' : 'moveTo'](x + (px - x) * k, y + (py - y) * k); s.quadraticCurveTo(x, y, x + (nx - x) * k, y + (ny - y) * k); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 5.4, bevelThickness: 1.6, bevelSize: 1.6, bevelSegments: 2, curveSegments: 3 }); g.translate(0, 0, 1.6); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) if (n.getY(i) < -0.99) p.setY(i, 0.6);   // hollow below, see SPECS
  return keep(g);
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, S = SPECS[params.kind], boil = params.bubbling === 'boiling', fizz = !params.oil && params.bubbling !== 'none';
  const object = new THREE.Group(), body = new THREE.Group(); object.add(body); body.scale.setScalar(0.01);
  const v = vessel(keep, ctx, S, { seg: params.kind === 'cylinder' ? 48 : params.oil ? 56 : 64, oil: params.oil, bubbles: fizz ? (boil ? 130 : 42) : 0 });
  if (params.kind === 'cylinder') {
    const g = foot(keep); g.boundingSphere = v.ball; const parts = v.group.children, far = new THREE.Mesh(g, parts[0].material), near = new THREE.Mesh(g, parts[parts.length - 1].material);
    far.name = 'foot far'; near.name = 'foot'; body.add(far, near);
  }
  body.add(v.group); v.group.add(print(keep, S, scale(S)));
  let color = ctx.color(params.color), glow = 0, time = 0, fill = meta.animatable.fill.default;
  const pose = (t, f) => {
    time = t; fill = Math.min(1, Math.max(0, f));
    v.set({ ml: fill * S.ml, color, glow, t, boil: boil && fizz ? 1.3 : 0, bubbles: 1, size: boil ? [0.7, params.kind === 'cylinder' ? 3 : 4.4] : [0.35, 1.1], period: boil ? 1.1 : 2.2, streams: boil ? 17 : 5, spread: boil ? 0.7 : 0.1 });
  };
  pose(0, fill);
  return {
    object, bounds: tightBounds(object, () => pose(0, 1), [0]),
    setColor(h) { if (h !== color) { color = h; pose(time, fill); } },
    setGlow(g) { if (g !== glow) { glow = g; pose(time, fill); } },
    update(t, state) { pose(t, state?.params?.fill ?? meta.animatable.fill.default); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
