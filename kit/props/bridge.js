// Prop: bridge. A road bridge over a gap (beam, arch or suspension) whose deck sags a little under an animatable load.
// Exports: meta, build(params, ctx). Members that carry load in compression turn blue, those in tension turn orange.
// Beam bends most (top flange squeezed, bottom flange stretched); suspension cables pull in tension; an arch pushes along itself in compression and barely sags.

import * as THREE from 'three';
import { kit } from './lib/machines.js';

export const meta = {
  name: 'bridge',
  summary: 'A road bridge over a gap: beam, arch or suspension. The load makes the deck sag; blue = squeezed, orange = stretched.',
  notes: 'Seen from the side (it is 0.7 deep, 2.7 wide). Beam sags most, suspension less (cables in tension), arch least (compression). For bridges, loads, forces, engineering.',
  tags: ['object', 'building', 'science'],
  floats: false,
  params: {
    kind: { type: 'enum', values: ['beam', 'arch', 'suspension'], default: 'beam', doc: 'beam = flat girder, arch = stone-like arch under the deck, suspension = towers and cables' },
    color: { type: 'color', default: '#cfd5dd', doc: 'colour of the steel and concrete' },
  },
  animatable: { load: { min: 0, max: 1, default: 0.5, doc: 'weight on the deck: 0 = empty and flat, 1 = heavy (deck sags, forces show as colour)' } },
};

const HALF = 0.9, DECK_Y = 0.5, N = 25, W = 0.3;   // half the gap, deck height, deck pieces (odd: one sits at the middle), deck width
const SAG = { beam: 0.1, suspension: 0.045, arch: 0.014 };
const COMP = 0x2f7dff, TENS = 0xff6a1f;   // compression blue, tension orange

export function build(params, ctx) {
  const kind = ['arch', 'suspension'].includes(params.kind) ? params.kind : 'beam';
  const k = kit(ctx), group = new THREE.Group(), base = new THREE.Color(ctx.color(params.color));
  const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const steel = k.main(base, { rough: 0.45, metal: 0.35 });
  const road = k.mat(0x343842, { rough: 0.8 }), paint = k.mat(0xf4f1e6, { rough: 0.6 });
  const grass = k.mat(0x58a845, { rough: 0.9 }), soil = k.mat(0x8a6a4c, { rough: 0.95 }), water = k.mat(0x2d8fd8, { rough: 0.2, emissive: 0.15 });
  const tinted = (c) => { const m = k.mat(base, { rough: 0.4, metal: 0.3 }); m.userData.tint = new THREE.Color(c); return m; };
  const comp = tinted(COMP), tens = tinted(TENS), mats = [comp, tens];

  const add = (g, m, x, y, z, sx, sy, sz, parent = group) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
  // A bar between two points in the x-y plane. Box: scale (length, a, b). Cylinder: scale (a, length, a).
  const bar = (o, x0, y0, x1, y1, a, b = a) => {
    const len = Math.hypot(x1 - x0, y1 - y0) * 1.08, ang = Math.atan2(y1 - y0, x1 - x0);
    o.position.set((x0 + x1) / 2, (y0 + y1) / 2, o.position.z);
    if (o.geometry === cyl) { o.rotation.z = ang - Math.PI / 2; o.scale.set(a, len, a); } else { o.rotation.z = ang; o.scale.set(len, a, b); }
  };

  // Banks, road on them, and water in the gap.
  for (const s of [-1, 1]) {
    add(box, soil, s * 1.125, 0.2, 0, 0.45, 0.4, 0.7);
    add(box, grass, s * 1.125, 0.4375, 0, 0.45, 0.075, 0.7);
    add(box, road, s * 1.125, DECK_Y, 0, 0.45, 0.05, W);
    for (const z of [-1, 1]) add(box, steel, s * 1.125, DECK_Y + 0.05, z * 0.14, 0.45, 0.05, 0.02);
  }
  const sea = add(box, water, 0, 0.03, 0, 2 * HALF + 0.02, 0.06, 0.7);

  // Deck: N pieces that follow the sag curve.
  const deck = [];
  for (let i = 0; i < N; i++) {
    const g = new THREE.Group(); g.name = 'deck' + i; group.add(g);
    const w = 2 * HALF / N;
    add(box, road, 0, 0, 0, w * 1.12, 0.05, W, g);
    if (i % 2) add(box, paint, 0, 0.027, 0, w * 0.6, 0.006, 0.025, g);
    for (const z of [-1, 1]) add(box, steel, 0, 0.05, z * 0.14, w * 1.12, 0.05, 0.02, g);
    if (kind === 'beam') {   // girder under the deck: top flange squeezed, bottom flange stretched, web between
      add(box, comp, 0, -0.055, 0, w * 1.12, 0.04, 0.2, g);
      add(box, steel, 0, -0.135, 0, w * 1.12, 0.12, 0.05, g);
      add(box, tens, 0, -0.215, 0, w * 1.12, 0.04, 0.2, g);
    }
    deck.push({ g, x: -HALF + (i + 0.5) * w, w });
  }
  const dy = (x, load) => -SAG[kind] * load * Math.cos(Math.PI * x / (2 * HALF));
  const posts = [], hangers = [];

  if (kind === 'arch') {
    const rise = 0.3, y0 = 0.04, ring = 22;
    const arch = u => y0 + rise * (1 - u * u);
    for (let i = 0; i < ring; i++) {
      const u0 = -1 + 2 * i / ring, u1 = -1 + 2 * (i + 1) / ring;
      bar(add(box, comp, 0, 0, 0, 1, 1, 1), u0 * HALF, arch(u0), u1 * HALF, arch(u1), 0.075, W);
    }
    for (const u of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) {
      const p = add(cyl, steel, u * HALF, 0, 0, 0.035, 1, 0.035); posts.push({ p, x: u * HALF, y0: arch(u) });
    }
  } else if (kind === 'suspension') {
    const TX = 1.05, TOP = 1.12, LOW = 0.64;
    const cab = x => LOW + (TOP - LOW) * (x / TX) ** 2;
    for (const z of [-1, 1]) {
      const zz = z * 0.15;
      add(box, comp, -TX, (TOP + 0.475) / 2, zz, 0.06, TOP - 0.475, 0.05); add(box, comp, TX, (TOP + 0.475) / 2, zz, 0.06, TOP - 0.475, 0.05);
      const seg = 24;
      for (let i = 0; i < seg; i++) {
        const x0 = -TX + 2 * TX * i / seg, x1 = -TX + 2 * TX * (i + 1) / seg;
        const c = add(cyl, tens, 0, 0, zz, 1, 1, 1); bar(c, x0, cab(x0), x1, cab(x1), 0.014);
      }
      for (const s of [-1, 1]) bar(add(cyl, tens, 0, 0, zz, 1, 1, 1), s * TX, TOP, s * 1.33, DECK_Y + 0.03, 0.014);
      for (let i = -4; i <= 4; i++) { const x = i * 0.2, h = add(cyl, tens, x, 0, zz, 0.007, 1, 0.007); hangers.push({ h, x, top: cab(x) }); }
    }
    for (const x of [-TX, TX]) for (const y of [0.78, TOP - 0.03]) add(box, comp, x, y, 0, 0.06, 0.05, 0.4);
  }

  // Put the bridge in the pose for a given load, and colour the members by how hard they work.
  const pose = load => {
    for (const d of deck) {
      const y0 = dy(d.x - d.w / 2, load), y1 = dy(d.x + d.w / 2, load);
      d.g.position.set(d.x, DECK_Y + dy(d.x, load), 0); d.g.rotation.z = Math.atan2(y1 - y0, d.w);
    }
    for (const q of posts) bar(q.p, q.x, q.y0, q.x, DECK_Y - 0.025 + dy(q.x, load), 0.035);
    for (const q of hangers) bar(q.h, q.x, q.top, q.x, DECK_Y + 0.03 + dy(q.x, load), 0.007);
    for (const m of mats) { m.color.copy(base).lerp(m.userData.tint, 0.8 * load); m.emissive.copy(m.userData.tint); m.emissiveIntensity = 0.5 * load; }
  };
  pose(0);   // the size is measured on the empty, flat bridge (it only ever sags below that)

  return {
    object: group,
    update(t, state) {
      pose(Math.min(1, Math.max(0, state.params.load ?? 0.5)));
      const lvl = 1 + 0.04 * Math.sin(t * 1.3);   // the water level breathes a little (its floor stays at y = 0)
      sea.scale.y = 0.06 * lvl; sea.position.y = 0.03 * lvl;
    },
    dispose() { k.dispose(); box.dispose(); cyl.dispose(); },
  };
}
