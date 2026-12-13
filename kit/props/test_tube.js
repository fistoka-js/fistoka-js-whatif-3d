// Prop: test_tube. A round-bottomed glass test tube with a lip and liquid: alone, in a wooden rack with four more, or in a clamp on a stand. Can show a reaction.
// Exports: meta, build(params, ctx), SPEC (the shape, in millimetres). Looks only: no recipe, no amounts.
// Sources. 25 x 150 mm, about 55 ml to the brim, beaded rim: DWK Kimble Kimax 45042-25150, Fisher Scientific Pyrex Vista 25 x 150; wall 1.0 to 1.2 mm: DWK DURAN test tube (25 x 200, same tubing assumed).
// fizz = vinegar and baking soda, bubbles of carbon dioxide and rising white foam: American Chemical Society, Middle School Chemistry lesson 6.2.
// cabbage = red cabbage indicator, purple when neutral, red with vinegar: RSC Education, "Making a pH indicator using red cabbage".
// limewater = carbon dioxide makes limewater milky with white calcium carbonate: RSC Education, "Thermal decomposition of calcium carbonate"; a precipitate sediments, the liquid
// above it is the supernatant: Wikipedia "Precipitation (chemistry)". Too much gas would dissolve it again (Purdue demo 18.2); not shown.
// By eye: all speeds, how high the foam gets and that it sinks at the end, the wavy front of the colour change, thickness of the white layer, rack, stand, colours of the other tubes.

import * as THREE from 'three';
import { arc, vessel } from './lib/labGlass.js';
import { tightBounds, coated } from './lib/arthropod.js';
import { painted } from './lib/quadruped.js';
import { merge } from './lib/sweep.js';

const START = { none: '#2277e6', fizz: '#f1f6f6', cabbage: '#5b1f8c', limewater: '#f4f8f8' };

export const meta = {
  name: 'test_tube',
  summary: 'A glass test tube with liquid: alone, in a wooden rack of five, or clamped on a stand; can show a reaction.',
  notes: 'reaction runs the kind: fizz = vinegar + baking soda; cabbage = red cabbage juice + vinegar, purple to red; limewater + CO2 = milky, then settles. In the rack only the middle tube reacts.',
  tags: ['science', 'chemistry', 'glass', 'liquid'],
  floats: p => p.holder === 'none',
  floatsNote: 'holder none floats; rack and clamp stand on the ground',
  params: {
    color: { type: 'color', default: null, doc: 'liquid at the start; default fits the kind' },
    holder: { type: 'enum', values: ['none', 'rack', 'clamp'], default: 'none', doc: 'what holds it' },
    kind: { type: 'enum', values: ['none', 'fizz', 'cabbage', 'limewater'], default: 'none', doc: 'which reaction' },
  },
  ownColor: p => START[p.kind],
  animatable: { fill: { min: 0, max: 1, default: 0.6, doc: '1 = 40 ml' }, reaction: { min: 0, max: 1, default: 0, doc: '0 before, 1 finished' } },
};

const shape = (round, lip) => ({
  ml: 40, bend: 12,
  outer: [...arc(0, 12.5, 12.5, -90, 0, round), [12.5, 145], ...arc(13, 148.3, 1.5, -50, 100, lip)],
  inner: [...arc(12.6, 148.2, 1.5, 120, 190, 2), [11.4, 144.5], ...arc(0, 12.5, 11.4, 0, -90, round)],
});
export const SPEC = shape(7, 5), SIDE = shape(5, 3);   // SIDE: the other tubes in the rack, fewer triangles
const clamp = v => Math.min(1, Math.max(0, v)), ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const WOOD = `void coat(vec3 p, vec2 flag) { float ring = n3(vec3(p.x * 0.018, p.yz * 0.22) + 3.0), g = n3(vec3(p.x * 0.05, p.yz * 1.1)), fine = n3(vec3(p.x * 0.16, p.yz * 3.4)), near = 1.0 - smoothstep(0.15, 0.6, length(fwidth(p)));
  gT = vec3(1.0) * (0.8 + 0.3 * ring); lay(vec3(0.30, 0.14, 0.05), 0.4 * smoothstep(0.45, 0.75, g)); lay(vec3(0.20, 0.09, 0.03), near * 0.35 * smoothstep(0.6, 0.85, fine)); }`;

// One wooden board: shape in x and y, pushed deep along z, grain along its length.
function board(w, h, d, holes = [], hr = 0) {
  const s = new THREE.Shape(), r = 2.5, x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  for (const c of holes) { const q = new THREE.Path(); q.absarc(c, 0, hr, 0, 2 * Math.PI, true); s.holes.push(q); }
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 1.6, bevelThickness: 0.8, bevelSize: 0.8, bevelOffset: -0.8, bevelSegments: 1, curveSegments: holes.length ? 8 : 3 }); g.translate(0, 0, 0.8 - d / 2);
  return g;
}

const PITCH = 36, BASE = 14;
function rack(keep, ctx) {
  const xs = [-2, -1, 0, 1, 2].map(i => i * PITCH), W = 5 * PITCH + 12, parts = [];
  const flat = (y, h, holes) => { const g = board(W, 48, h, xs, holes); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); parts.push(g); };
  flat(BASE + 10, 8, 9.5); flat(102, 9, 14);   // the round ends rest in the holes of the lower board
  for (const s of [-1, 1]) { const g = board(60, 116, 10); g.rotateY(Math.PI / 2); g.translate(s * (W / 2 + 4.6), 58, 0); parts.push(g); }
  const m = keep(painted(ctx.mat.solid(0xc98f52, { rough: 0.62, rim: 0.08, main: false }), 'lab-wood', WOOD));
  const lying = parts[0].attributes.position.count + parts[1].attributes.position.count, g = keep(merge(THREE, parts)), p = g.attributes.position;   // the grain runs along each board
  coated(g, i => i < lying ? [p.getX(i), p.getY(i), p.getZ(i)] : [p.getY(i), p.getZ(i) + 40, p.getX(i)]);
  const mesh = new THREE.Mesh(g, m); mesh.name = 'rack'; return [mesh];
}
// The round end sinks into its hole until it meets the hole's bevelled top edge (radius 9.5 + 0.8 mm).
const SIT = BASE + 14 + Math.sqrt(12.5 ** 2 - 10.3 ** 2) - 12.5;

const LIFT = 62, ROD = 62;
function stand(keep, ctx) {
  const iron = keep(ctx.mat.solid(0x39424d, { rough: 0.5, metal: 0.2, rim: 0.3, main: false })), steel = keep(ctx.mat.solid(0xc3ccd4, { rough: 0.3, metal: 0.55, rim: 0.35, main: false })), cork = keep(ctx.mat.solid(0xb98450, { rough: 0.9, rim: 0.05, main: false }));
  const out = [], add = (name, m, list) => { const x = new THREE.Mesh(keep(merge(THREE, list)), m); x.name = name; out.push(x); }, cyl = (r, l, n = 18, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n);
  const band = (r0, r1, h, a0, a1, n) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); const g = new THREE.ExtrudeGeometry(s, { depth: h - 1, bevelThickness: 0.5, bevelSize: 0.5, bevelOffset: -0.5, bevelSegments: 1, curveSegments: n }); g.translate(0, 0, 0.5 - h / 2); g.rotateX(-Math.PI / 2); return g; };
  const Y = LIFT + 108, plate = board(150, 90, 9); plate.rotateX(-Math.PI / 2); plate.translate(22, 4.5, 0);
  const boss = board(22, 26, 24); boss.translate(ROD, Y, 0);
  const jaws = [0.42, Math.PI + 0.35].map((a, i) => band(15.6, 18.6, 11, a, i ? 2 * Math.PI - 0.42 : Math.PI - 0.35, 12)); jaws.forEach(g => { g.translate(0, Y, 0);});
  const pads = [0.5, Math.PI + 0.45].map((a, i) => band(12.6, 15.8, 14, a, i ? 2 * Math.PI - 0.5 : Math.PI - 0.45, 12)); pads.forEach(g => { g.translate(0, Y, 0);});
  const arm = cyl(3.6, ROD - 24); arm.rotateZ(Math.PI / 2); arm.translate((ROD + 24) / 2, Y, 0); const hub = board(13, 12, 15); hub.translate(22, Y, 0);
  const fork = [-1, 1].map(s => { const g = board(9, 10, 5); g.rotateY(s * -0.45); g.translate(17.5, Y, s * 9); return g; });
  const rod = cyl(5, 232, 20); rod.translate(ROD, 8 + 116, 0); const cap = new THREE.SphereGeometry(5, 20, 6, 0, 2 * Math.PI, 0, Math.PI / 2); cap.translate(ROD, 240, 0);
  const screw = cyl(2.6, 16, 12); screw.rotateX(Math.PI / 2); screw.translate(ROD, Y + 4, 18); const knob = cyl(7, 5, 10); knob.rotateX(Math.PI / 2); knob.translate(ROD, Y + 4, 26);
  add('stand', iron, [plate, boss, hub, ...fork, knob]); add('rod', steel, [rod, cap, arm, screw, ...jaws]); add('pads', cork, pads); return out;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, object = new THREE.Group(), body = new THREE.Group(); object.add(body); body.scale.setScalar(0.01);
  const kind = params.kind, many = params.holder === 'rack', lift = many ? SIT : params.holder === 'clamp' ? LIFT : 0;
  if (params.holder !== 'none') body.add(...(many ? rack(keep, ctx) : stand(keep, ctx)));
  const tubes = (many ? [-2, -1, 0, 1, 2] : [0]).map(i => {
    const v = vessel(keep, ctx, i ? SIDE : SPEC, { seg: i ? 20 : many ? 32 : 40, plain: many, ...(i ? {} : { bubbles: kind === 'fizz' ? 110 : kind === 'limewater' ? 26 : 0, foam: kind === 'fizz' ? (many ? 240 : 1300) : 0, solid: kind === 'limewater' }) });
    v.group.position.set(i * PITCH, lift, 0); body.add(v.group);
    return { v, main: !i, share: [0.82, 0.6, 1, 0.72, 0.9][i + 2], hex: ctx.color(['#d5322b', '#efa91d', '#000000', '#2f9c4a', '#7b3bb8'][i + 2]) };
  });
  const acid = ctx.color('#cf1f4a'), clear = ctx.color('#f4f8f8'), cav = tubes.find(t => t.main).v.cav, D = meta.animatable;
  let color = ctx.color(params.color ?? START[kind]), glow = 0, time = 0, fill = D.fill.default, re = 0;
  const pose = (t, f, r) => {
    time = t; fill = clamp(f); re = clamp(r); const ml = fill * SPEC.ml, top = cav.height(ml), deep = top - cav.floor;
    for (const q of tubes) {
      const st = { ml: ml * q.share, color: q.main || kind !== 'none' ? color : q.hex, glow: q.main ? glow : 0, t };
      if (q.main && kind === 'fizz') {
        const go = ss(0, 0.15, re) * (1 - ss(0.6, 1, re));
        Object.assign(st, { bubbles: go, size: [0.3, 1.3], period: 1.15, streams: 23, spread: 5, cloud: 0.4 * go, foam: Math.min(38, 141 - top) / 1.25 * ss(0.03, 0.45, re) * (1 - 0.94 * ss(0.6, 1, re)) * clamp(deep / 6) });
      } else if (q.main && kind === 'cabbage') Object.assign(st, { color2: acid, soft: 9, front: re > 0 ? top + 20 - (deep + 42) * re : 1e4 });
      else if (q.main && kind === 'limewater') {
        // milky first, then the white sinks: the clear part grows from the top while the layer on the floor gets thicker
        const sed = Math.min(11, deep * 0.2) * ss(0.4, 1, re), fall = ss(0.4, 0.97, re);
        Object.assign(st, { bubbles: ss(0.02, 0.08, re) * (1 - ss(0.3, 0.4, re)), size: [0.5, 1.5], period: 1.3, streams: 2, spread: 0.2, cloud: 0.95 * ss(0.04, 0.36, re), color2: clear, soft: 7, front: re > 0.4 ? top + 18 - (deep + 34) * fall : 1e4, sediment: sed });
      }
      q.v.set(st);
    }
  };
  pose(0, fill, 0);
  return {
    object, bounds: tightBounds(object, () => pose(0, 1, 0.5), [0]),
    setColor(h) { if (h !== color) { color = h; pose(time, fill, re); } },
    setGlow(g) { if (g !== glow) { glow = g; pose(time, fill, re); } },
    update(t, state) { pose(t, state?.params?.fill ?? D.fill.default, state?.params?.reaction ?? 0); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
