// Prop: refrigerator. A chunky toy-style fridge whose door swings open to show a lit, icy interior with shelves and food.
// Exports: meta, build(params, ctx). Animate "open" (the fridge door) and "freezer_open" (the freezer door, top_freezer style only).
// Door hinges on the viewer's LEFT edge and swings toward the camera. Interior lamp and a puff of cold air come on as a door opens.

import * as THREE from 'three';
import { rbox, kit } from './lib/machines.js';

export const meta = {
  name: 'refrigerator',
  summary: 'A fridge whose door swings open on cold lit shelves of food. Animate "open". For cold, food, kitchens.',
  tags: ['machine', 'everyday', 'kitchen', 'cold'],
  floats: false,
  notes: "Stands on the ground, upright, front facing the camera. The door is hinged on the LEFT edge (as the viewer sees it) and swings out toward the camera, so a fully open door sticks out about as far as the fridge is wide, beyond the prop's own box: leave room on the left and front, and a three-quarter camera from the right shows the inside best. " +
    "Opening turns the interior lamp on and lets a few puffs of cold air drift out the bottom of the opening. Styles: top_freezer (small freezer door above the fridge door, two separate hinges), single (tall one-door fridge), mini (small under-counter cube). " +
    "Inside are 1 to 3 glass-style shelves, a vegetable drawer (not on mini), and door shelves with bottles; stock empty|sparse|full changes only the food. It does NOT show temperature numbers, ice forming, a working compressor or food changing; the freezer has tubs, bags and trays but no visible frost.",
  params: {
    color: { type: 'color', default: '#7ccfc2', doc: 'outer body and door colour (the inside is always icy white-blue)' },
    style: { type: 'enum', values: ['top_freezer', 'single', 'mini'], default: 'top_freezer', doc: 'top_freezer = two doors (small freezer on top); single = tall one-door fridge; mini = small cube fridge' },
    stock: { type: 'enum', values: ['full', 'sparse', 'empty'], default: 'full', doc: 'how much food is inside: full, about half the slots, or empty shelves' },
  },
  animatable: {
    open: { min: 0, max: 1, default: 0, doc: 'the fridge door (the only door on single and mini): 0 = shut, 1 = swung wide open (about 112 degrees)' },
    freezer_open: { min: 0, max: 1, default: 0, doc: 'the small top freezer door, top_freezer style only (ignored on single and mini): 0 = shut, 1 = wide open' },
  },
};

const STYLES = { top_freezer: { W: 0.8, H: 1.5, D: 0.7, split: 0.42, shelves: 2, crisper: true }, single: { W: 0.76, H: 1.65, D: 0.7, split: 0, shelves: 3, crisper: true }, mini: { W: 0.8, H: 0.95, D: 0.72, split: 0, shelves: 2, crisper: false } };
const T = 0.05, DT = 0.06, FOOT = 0.05, MAXA = 1.95, CRISP = 0.17, LINER = 0.012;
const COL = [0xe8453c, 0x3fa34d, 0xf2b632, 0x3b7dd8, 0xf08a3c, 0x9b59b6];
const ss = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const num = (v, d = 0) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

export function build(params, ctx) {
  const k = kit(ctx), group = new THREE.Group(), rng = ctx.rng;
  const S = STYLES[params.style] || STYLES.top_freezer, { W, H, D } = S, zf = D / 2, yb = -H / 2 + FOOT, yt = H / 2;
  const stock = params.stock || 'full';
  const box = (w, h, d, mt, x, y, z, p = group) => k.mesh(new THREE.BoxGeometry(w, h, d), mt, x, y, z, p);
  const rb = (w, h, d, r, mt, x, y, z, p = group) => box(w, h, d, mt, x, y, z, p);   // plain box: a rounded one costs ~830 triangles
  const cyl = (r1, r2, h, mt, x, y, z, p = group, seg = 14) => k.mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mt, x, y, z, p);
  const ball = (r, mt, x, y, z, p = group, sy = 1) => { const m = k.mesh(new THREE.SphereGeometry(r, 12, 8), mt, x, y, z, p); m.scale.y = sy; return m; };
  const body = k.main(ctx.color(params.color), { rough: 0.35, rim: 0.3 });
  const metal = k.mat(0xc4ccd6, { rough: 0.3, metal: 0.8 }), dark = k.mat(0x2a3038, { rough: 0.6 });
  const shelfMat = k.mat(0xb5e2f0, { rough: 0.2 }), white = k.mat(0xf4f6f8, { rough: 0.45 });
  const mats = COL.map(c => k.mat(c, { rough: 0.45 }));
  const col = () => mats[Math.floor(rng() * mats.length) % mats.length];

  // Outer shell: sides, top, bottom, back, kick plate, and (top_freezer) the divider.
  const bodyH = H - FOOT, cy = (yb + yt) / 2;
  for (const s of [-1, 1]) box(T, bodyH, D, body, s * (W / 2 - T / 2), cy, 0);
  box(W, T, D, body, 0, yt - T / 2, 0); box(W, T, D, body, 0, yb + T / 2, 0); box(W - 2 * T, bodyH, T, body, 0, cy, -D / 2 + T / 2);
  box(W - 0.04, FOOT, D - 0.08, dark, 0, -H / 2 + FOOT / 2, 0);
  const ydiv = yt - S.split;
  if (S.split) box(W - 2 * T, T, D - T, body, 0, ydiv, -T / 2);

  // One compartment: icy liner, lamp, shelves, drawer, food. Returns what update needs.
  const iw = W - 2 * T, zb = -D / 2 + T;
  function compartment(y0, y1, freezer) {
    const h = y1 - y0, yc = (y0 + y1) / 2, liner = k.raw(new THREE.MeshStandardMaterial({ color: freezer ? 0xb8d9f5 : 0xd2ebf7, roughness: 0.5, emissive: 0x6fc0ff, emissiveIntensity: 0 }));
    const lamp = k.raw(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.2 }));
    box(iw, LINER, zf - zb, liner, 0, y0 + LINER / 2, (zf + zb) / 2); box(iw, LINER, zf - zb, liner, 0, y1 - LINER / 2, (zf + zb) / 2);
    for (const s of [-1, 1]) box(LINER, h, zf - zb, liner, s * (iw / 2 - LINER / 2), yc, (zf + zb) / 2);
    box(iw, h, LINER, liner, 0, yc, zb + LINER / 2);
    box(0.22, 0.012, 0.09, lamp, 0, y1 - LINER - 0.006, 0.04);
    const fb = y0 + LINER + (S.crisper && !freezer ? CRISP : 0), n = freezer ? 0 : S.shelves, sp = (y1 - fb) / (n + 1);
    const sz0 = zb + LINER, sz1 = zf - 0.14, sd = sz1 - sz0, szc = (sz0 + sz1) / 2, xs = [-0.22, -0.075, 0.075, 0.22];
    for (let i = 1; i <= n; i++) { const y = fb + i * sp; rb(iw - 0.02, 0.014, sd, 0.005, shelfMat, 0, y, szc); box(iw - 0.02, 0.03, 0.012, white, 0, y + 0.015, sz1); }
    for (let i = 0; i <= n; i++) {
      const base = i ? fb + i * sp + 0.007 : fb;
      for (const x of xs) {
        const a = rng(), b = rng(); if (stock === 'empty' || (stock === 'sparse' && a < 0.5)) continue;
        const g = new THREE.Group(); g.position.set(x, base, szc + (b - 0.5) * 0.12); group.add(g);
        freezer ? frozen(g, b) : food(g, Math.floor(b * 8));
      }
    }
    if (S.crisper && !freezer) {   // vegetable drawer: open-top bin with greens and carrots poking out
      const dz0 = zb + LINER, dz1 = zf - 0.1, dw = iw - 0.03, dc = (dz0 + dz1) / 2, yy = y0 + LINER + 0.01, bin = k.mat(0xa9dcb8, { rough: 0.3 });
      box(dw, 0.012, dz1 - dz0, bin, 0, yy, dc); box(dw, CRISP - 0.02, 0.012, bin, 0, yy + CRISP / 2 - 0.01, dz1); box(dw, CRISP - 0.02, 0.012, bin, 0, yy + CRISP / 2 - 0.01, dz0);
      for (const s of [-1, 1]) box(0.012, CRISP - 0.02, dz1 - dz0, bin, s * dw / 2, yy + CRISP / 2 - 0.01, dc);
      box(0.2, 0.02, 0.012, white, 0, yy + CRISP * 0.7, dz1 + 0.012);
      if (stock !== 'empty') {
        const g = k.mat(0x58b34a, { rough: 0.6 }), o = k.mat(0xf08a3c, { rough: 0.5 });
        ball(0.075, g, -0.17, yy + 0.1, dc, group, 0.9); ball(0.065, g, 0.0, yy + 0.09, dc + 0.02, group, 0.9);
        if (stock === 'full') { ball(0.06, k.mat(0xd9453c, { rough: 0.45 }), 0.17, yy + 0.09, dc - 0.04); cyl(0.018, 0.012, 0.13, o, 0.14, yy + 0.12, dc + 0.06, group, 8).rotation.z = 0.5; }
      }
    }
    // Cold-air puffs (cosmetic; shown only while the door is open).
    const puffs = new THREE.Group(); const pm = k.raw(new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.22, depthWrite: false }));
    const pg = new THREE.IcosahedronGeometry(1, 1), list = [];
    for (let i = 0; i < 6; i++) { const m = k.mesh(pg, pm, 0, 0, 0, puffs); list.push({ m, x: (i / 5 - 0.5) * (iw - 0.2) + (rng() - 0.5) * 0.04, ph: i / 6, y0 }); }
    group.add(ctx.mat.noBounds(puffs));
    return { liner, lamp, list, puffs };
  }

  function food(g, type) {
    const c = col();
    if (type === 0) { rb(0.085, 0.16, 0.085, 0.012, white, 0, 0.08, 0, g); box(0.088, 0.05, 0.088, c, 0, 0.06, 0, g); cyl(0.016, 0.016, 0.02, c, 0, 0.17, 0, g, 8); }
    else if (type === 1) { cyl(0.04, 0.04, 0.1, c, 0, 0.05, 0, g); cyl(0.042, 0.042, 0.025, k.mat(0xd9a93a, { metal: 0.5, rough: 0.4 }), 0, 0.112, 0, g); }
    else if (type === 2) { for (const s of [-1, 1]) ball(0.045, c, s * 0.032, 0.045, 0, g); }
    else if (type === 3) { cyl(0.034, 0.034, 0.12, c, 0, 0.06, 0, g); cyl(0.016, 0.03, 0.06, c, 0, 0.15, 0, g); cyl(0.019, 0.019, 0.02, white, 0, 0.19, 0, g, 8); }
    else if (type === 4) { ball(0.065, mats[1], 0, 0.06, 0, g, 0.9); ball(0.04, k.mat(0x9fd96a, { rough: 0.6 }), 0, 0.08, 0.03, g); }
    else if (type === 5) { cyl(0.05, 0.04, 0.07, white, 0, 0.035, 0, g); cyl(0.052, 0.052, 0.015, c, 0, 0.077, 0, g); }
    else if (type === 6) { const w = cyl(0.06, 0.06, 0.05, k.mat(0xf2c63a, { rough: 0.5 }), 0, 0.025, 0, g, 3); w.rotation.y = 0.5; }
    else { box(0.13, 0.025, 0.07, k.mat(0xb9b4a8, { rough: 0.8 }), 0, 0.0125, 0, g); for (let i = 0; i < 6; i++) ball(0.02, k.mat(0xf2e6c8, { rough: 0.5 }), (i % 3 - 1) * 0.04, 0.04, (i < 3 ? -1 : 1) * 0.02, g, 1.25); }
  }
  function frozen(g, b) {
    const t = Math.floor(b * 4);
    if (t === 0) { cyl(0.06, 0.055, 0.09, k.mat(0xf29bc4, { rough: 0.5 }), 0, 0.045, 0, g); cyl(0.062, 0.062, 0.015, white, 0, 0.097, 0, g); }
    else if (t === 1) { rb(0.13, 0.09, 0.05, 0.015, k.mat(0x3b9ad8, { rough: 0.45 }), 0, 0.045, 0, g); box(0.1, 0.03, 0.052, white, 0, 0.05, 0, g); }
    else if (t === 2) { for (let i = 0; i < 2; i++) rb(0.18, 0.03, 0.18, 0.01, k.mat(0xe8602c, { rough: 0.5 }), 0, 0.015 + i * 0.032, 0, g); }
    else { box(0.14, 0.025, 0.09, k.mat(0x8fd0ee, { rough: 0.3 }), 0, 0.0125, 0, g); for (let i = 0; i < 6; i++) box(0.035, 0.03, 0.035, white, (i % 3 - 1) * 0.045, 0.04, (i < 3 ? -1 : 1) * 0.022, g); }
  }

  // A door: a pivot at the left edge (so rotation.y swings it), slab + gasket + inner panel + handle (+ bins, magnets).
  function door(y0, y1, name, opts) {
    const pv = new THREE.Group(); pv.name = name; pv.position.set(-W / 2, 0, zf); group.add(pv);
    const dw = W - 0.01, dh = y1 - y0, dc = (y0 + y1) / 2, liner = k.mat(0xe6f4fb, { rough: 0.5 });
    k.mesh(rbox(dw, dh, DT, 0.03), body, W / 2, dc, DT / 2, pv);
    rb(dw - 0.08, dh - 0.08, 0.01, 0.01, liner, W / 2, dc, -0.004, pv);
    for (const s of [-1, 1]) { box(0.025, dh - 0.03, 0.018, dark, W / 2 + s * (dw / 2 - 0.02), dc, -0.006, pv); box(dw - 0.03, 0.025, 0.018, dark, W / 2, dc + s * (dh / 2 - 0.02), -0.006, pv); }
    const hl = opts.hl, hx = W - 0.055, hy = opts.hy;
    cyl(0.014, 0.014, hl, metal, hx, hy, DT + 0.045, pv, 10);
    for (const s of [-1, 1]) cyl(0.012, 0.012, 0.045, metal, hx, hy + s * (hl / 2 - 0.02), DT + 0.022, pv, 8).rotation.x = Math.PI / 2;
    if (opts.bins) {
      const nb = Math.min(4, Math.floor((dh - 0.25) / 0.27));
      for (let i = 0; i < nb; i++) {
        const y = y0 + 0.25 + i * 0.27;
        box(dw - 0.14, 0.014, 0.08, shelfMat, W / 2, y, -0.04, pv); box(dw - 0.14, 0.05, 0.012, white, W / 2, y + 0.025, -0.08, pv);
        if (stock !== 'empty') for (let j = 0; j < 3; j++) { const a = rng(); if (stock === 'sparse' && a < 0.5) continue; const c = col(), x = 0.18 + j * ((dw - 0.4) / 2);
          cyl(0.032, 0.032, 0.11, c, x, y + 0.062, -0.04, pv); cyl(0.015, 0.028, 0.05, c, x, y + 0.142, -0.04, pv); cyl(0.018, 0.018, 0.02, white, x, y + 0.177, -0.04, pv, 8); }
      }
      // fridge magnets and a note on the front
      box(0.13, 0.17, 0.004, white, 0.25, y1 - 0.32, DT + 0.002, pv);
      [[0.25, y1 - 0.25, 0xe8453c], [0.55, y1 - 0.16, 0xf2b632], [0.12, y1 - 0.42, 0x3b7dd8]].forEach(([x, y, c]) => rb(0.04, 0.04, 0.012, 0.012, k.mat(c, { rough: 0.4 }), x, y, DT + 0.006, pv));
    }
    return pv;
  }

  const comps = [];
  if (S.split) {
    comps.push({ ...compartment(ydiv + T / 2, yt - T, true), pv: door(ydiv + 0.005, yt, 'door_freezer', { hl: 0.2, hy: ydiv + 0.14 }), key: 'freezer_open' });
    comps.push({ ...compartment(yb + T, ydiv - T / 2, false), pv: door(yb, ydiv - 0.005, 'door_fridge', { hl: 0.3, hy: ydiv - 0.22, bins: true }), key: 'open' });
  } else comps.push({ ...compartment(yb + T, yt - T, false), pv: door(yb, yt, 'door_fridge', { hl: S.crisper ? 0.45 : 0.22, hy: yt - (S.crisper ? 0.4 : 0.18), bins: true }), key: 'open' });

  return {
    object: group,
    bounds: new THREE.Box3(new THREE.Vector3(-W / 2, -H / 2, -D / 2), new THREE.Vector3(W / 2, H / 2, zf + DT + 0.06)),
    update(t, state) {
      for (const c of comps) {
        const o = num(state.params?.[c.key]), lit = ss(0, 0.12, o), mist = ss(0.08, 0.5, o);
        c.pv.rotation.y = -o * MAXA;
        c.liner.emissiveIntensity = 0.4 * lit; c.lamp.emissiveIntensity = 0.2 + 1.3 * lit;
        c.puffs.visible = mist > 0.01;
        for (const p of c.list) {
          const u = (t * 0.3 + p.ph) % 1, s = mist * 0.085 * Math.sin(Math.PI * u) + 0.0001;
          p.m.position.set(p.x, p.y0 + 0.03 - u * 0.12, zf + DT + 0.05 + u * 0.3); p.m.scale.set(s * 1.3, s, s * 1.3);
        }
      }
    },
    dispose() { k.dispose(); },
  };
}
