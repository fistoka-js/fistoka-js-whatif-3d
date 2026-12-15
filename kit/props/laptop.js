// Prop: laptop. A notebook computer: aluminium or dark finish, separate keys, touchpad, hinge, ports, a lid that turns about
// the hinge (open 0..1), a lit screen (off, desktop, code, chart, video_call; generic drawings, no logos) and an inside view
// (cutaway: top case off, showing battery, board with chip and heat pipe, fan, memory, SSD, speakers).
// Exports: meta, build(params, ctx), SIZE. Stands on the floor, the keyboard faces +z (toward the viewer), the hinge is at the back.
// Sources (pages fetched and read this session): keys on 19 mm (0.75 in) centres (Wikipedia "Computer keyboard"); SO-DIMM about 67.6 x 30 mm
// (Wikipedia "SO-DIMM"); M.2 "2280" = 22 mm wide, 80 mm long (Wikipedia "M.2"). Scale 1 unit = 20 cm, the 32 x 22 cm base, the lid angle,
// and where battery, board, fan, memory and speakers sit in a thin laptop: by eye (not sourced).

import * as THREE from 'three';
import { kit } from './lib/machines.js';
import { rbox2 as rbox, slab, merge, place, bar, hash, smooth, Shapes, mapTex } from './lib/chipParts.js';
import { tightBounds } from './lib/evenSkin.js';

const FINISH = { aluminium: '#b7bcc4', dark: '#2c2f36' };
export const SIZE = { w: 1.6, d: 1.1, deck: 0.07, lid: 1.07, hingeY: 0.086, hingeZ: -0.525 };
export const meta = {
  name: 'laptop',
  summary: 'A laptop with keys, touchpad, hinge and ports; its lid opens and its screen can show a desktop, code, chart or video call.',
  notes: 'Keyboard and screen face the viewer. Show cutaway from above (camera high): the lid stays on, keys and top case are gone.',
  tags: ['machine', 'everyday', 'tech', 'computer'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'case colour (aluminium or dark)' },
    finish: { type: 'enum', values: ['aluminium', 'dark'], default: 'aluminium', doc: 'default case colour and key tone' },
    screen: { type: 'enum', values: ['off', 'desktop', 'code', 'chart', 'video_call'], default: 'desktop', doc: 'what the screen shows' },
    cutaway: { type: 'bool', default: false, doc: 'top case off: battery, board, fan, memory visible' },
  },
  ownColor: p => FINISH[p.finish] || FINISH.aluminium,
  animatable: { open: { min: 0, max: 1, default: 1, doc: 'lid angle: 0 shut, 1 fully open (about 110 degrees)' } },
};

const { w: W, d: D, deck: Y0, lid: LL, hingeY, hingeZ } = SIZE, KEYS_TOP = Y0 + 0.012, PHI0 = Math.PI / 2, PHI1 = -20 * Math.PI / 180;

// A rounded-rectangle ring (outer w x d, wall t), standing from y = 0 to h.
function ring(w, d, r, t, h) {
  const rr = (x, y, ww, hh, rad, p) => { p.moveTo(x + rad, y); p.lineTo(x + ww - rad, y); p.absarc(x + ww - rad, y + rad, rad, -Math.PI / 2, 0); p.lineTo(x + ww, y + hh - rad); p.absarc(x + ww - rad, y + hh - rad, rad, 0, Math.PI / 2);
    p.lineTo(x + rad, y + hh); p.absarc(x + rad, y + hh - rad, rad, Math.PI / 2, Math.PI); p.lineTo(x, y + rad); p.absarc(x + rad, y + rad, rad, Math.PI, 1.5 * Math.PI); return p; };
  const s = rr(-w / 2, -d / 2, w, d, r, new THREE.Shape()); s.holes.push(rr(-w / 2 + t, -d / 2 + t, w - 2 * t, d - 2 * t, Math.max(0.002, r - t), new THREE.Path()));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g;
}

// One key cap: an octagon frustum with a shallow dish, w x d at the foot, h high. Indexed, so it shades round.
function keycap(w, d, h) {
  const oct = (a, b) => { const c = Math.min(a, b) * 0.3; return [[a, -(b - c)], [a, b - c], [a - c, b], [-(a - c), b], [-a, b - c], [-a, -(b - c)], [-(a - c), -b], [a - c, -b]]; };
  const rings = [[0, 1, 1], [h, 0.86, 0.8], [h - 0.0012, 0.66, 0.58]], P = [], I = [];
  for (const [y, sx, sz] of rings) for (const [x, z] of oct(w / 2 * sx, d / 2 * sz)) P.push(x, y, z);
  P.push(0, h - 0.0035, 0);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    I.push(i, 8 + i, j, j, 8 + i, 8 + j);               // side, facing out
    I.push(16 + i, 8 + j, 8 + i, 16 + i, 16 + j, 8 + j); // rim of the top, facing up
    I.push(24, 16 + j, 16 + i);                          // dish
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// Keyboard rows: [centre z, key depth, widths in key units]; every row spans 15 units.
const ROWS = [
  [-0.435, 0.05, Array(15).fill(1)],
  [-0.34, 0.082, [...Array(13).fill(1), 2]],
  [-0.245, 0.082, [1.5, ...Array(12).fill(1), 1.5]],
  [-0.15, 0.082, [1.75, ...Array(11).fill(1), 2.25]],
  [-0.055, 0.082, [2.25, ...Array(10).fill(1), 2.75]],
  [0.04, 0.082, [1.25, 1.25, 1.25, 1.25, 7, 1, 1, 1]],
];
const PITCH = 0.095;

function keyboard() {
  const geos = [];
  for (const [cz, kd, ws] of ROWS) {
    let x = -7.5 * PITCH;
    for (const u of ws) { const kw = u * PITCH - 0.013; geos.push(place(keycap(kw, kd, 0.011), x + u * PITCH / 2, Y0 + 0.001, cz)); x += u * PITCH; }
  }
  return merge(geos);
}

// Screens: one vertex-coloured drawing each, 1.46 x 0.88, centred on the origin. Generic art, no logos, no real people.
function screenArt(kind) {
  const s = Shapes(), X = -0.73, Y = -0.44, SW = 1.46, SH = 0.88;
  if (kind === 'desktop') {
    s.grad(X, Y, SW, SH, '#14235f', '#2a6fc9', '#3fc3c9', '#5a2a8a').disc(0.35, 0.05, 0.5, '#ffffff', 0.05, 40).disc(-0.3, -0.3, 0.42, '#ffffff', 0.04, 40);
    s.rect(X, 0.4, SW, 0.04, '#000000', 0.4);
    for (let i = 0; i < 4; i++) s.rect(X + 0.04 + i * 0.085, 0.413, 0.06, 0.012, '#ffffff', 0.7);
    s.rect(0.5, 0.413, 0.2, 0.012, '#ffffff', 0.7);
    for (let i = 0; i < 4; i++) { s.rrect(X + 0.05, 0.25 - i * 0.14, 0.08, 0.08, 0.02, ['#f2a03d', '#4fb36a', '#e5555e', '#8a6fe0'][i]); s.rect(X + 0.055, 0.225 - i * 0.14, 0.07, 0.012, '#ffffff', 0.8); }
    s.rrect(-0.38, -0.25, 0.82, 0.56, 0.025, '#f4f6f9', 0.96).rect(-0.38, 0.25, 0.82, 0.01, '#cfd5de'); s.rrect(-0.38, 0.25, 0.82, 0.06, 0.025, '#e6e9ee');
    s.rect(-0.38, 0.25, 0.82, 0.03, '#e6e9ee').disc(-0.35, 0.28, 0.011, '#ee5f57').disc(-0.31, 0.28, 0.011, '#f5bd3f').disc(-0.27, 0.28, 0.011, '#5ac45a');
    s.rect(-0.38, -0.25, 0.2, 0.5, '#e9edf3');
    for (let i = 0; i < 5; i++) s.rrect(-0.355, 0.2 - i * 0.07, 0.15, 0.03, 0.01, i === 1 ? '#bcd3f5' : '#cdd3dc');
    s.rrect(-0.15, 0.04, 0.56, 0.19, 0.02, '#3a8fe0').tri([-0.15, 0.04], [0.41, 0.04], [0.41, 0.12], '#2d6fc2', 0.8);
    s.disc(0.28, 0.17, 0.025, '#ffe38a'); for (let i = 0; i < 5; i++) s.rrect(-0.15, -0.02 - i * 0.045, 0.56 - (i % 3) * 0.12, 0.018, 0.008, '#b4bcc8');
    s.rrect(-0.32, -0.46 + 0.04, 0.64, 0.085, 0.03, '#ffffff', 0.28); for (let i = 0; i < 6; i++) s.rrect(-0.29 + i * 0.1, -0.425 + 0.013, 0.06, 0.06, 0.016, ['#4fb36a', '#3a8fe0', '#f2a03d', '#e5555e', '#8a6fe0', '#2fc4b8'][i]);
  } else if (kind === 'code') {
    s.rect(X, Y, SW, SH, '#15181e').rect(X, Y + SH - 0.04, SW, 0.04, '#0f1115').rrect(X + 0.02, Y + SH - 0.035, 0.22, 0.032, 0.008, '#15181e').rrect(X + 0.26, Y + SH - 0.035, 0.2, 0.032, 0.008, '#1c2027');
    s.rect(X + 0.04, Y + SH - 0.022, 0.14, 0.008, '#c9d1d9', 0.8).rect(X + 0.285, Y + SH - 0.022, 0.12, 0.008, '#c9d1d9', 0.4);
    s.rect(X, Y, 0.1, SH - 0.04, '#12151a').rect(X, Y, SW, 0.035, '#2b6cb0').rect(X + 0.04, Y + 0.012, 0.18, 0.01, '#e8f0fb', 0.9).rect(X + SW - 0.3, Y + 0.012, 0.25, 0.01, '#e8f0fb', 0.7);
    s.rect(X + SW - 0.12, Y + 0.035, 0.12, SH - 0.075, '#13161b');
    const cols = ['#ff7b72', '#79c0ff', '#a5d6ff', '#d2a8ff', '#ffa657', '#7ee787', '#8b949e'];
    for (let i = 0; i < 27; i++) {
      const y = Y + SH - 0.075 - i * 0.027; s.rect(X + 0.035, y, 0.03, 0.012, '#4b5563');
      if (hash(i, 7) < 0.14) continue;
      let x = X + 0.14 + 0.045 * Math.floor(hash(i, 3) * 4), n = 2 + Math.floor(hash(i, 5) * 4);
      if (i === 9) s.rect(X + 0.1, y - 0.008, SW - 0.22, 0.027, '#1f2a3a');
      for (let k = 0; k < n; k++) { const wd = 0.04 + hash(i, 11 + k) * 0.17; s.rrect(x, y, wd, 0.012, 0.004, cols[Math.floor(hash(i + 3 * k, 17) * (i % 11 === 10 ? 1 : 6)) + (i % 11 === 10 ? 6 : 0)] ); x += wd + 0.02; }
    }
    for (let i = 0; i < 14; i++) s.rect(X + SW - 0.11, Y + SH - 0.08 - i * 0.045, 0.02 + 0.07 * hash(i, 23), 0.008, cols[i % 6], 0.5);
    s.rect(X + 0.5, Y + SH - 0.075 - 9 * 0.027 - 0.002, 0.012, 0.02, '#ffffff', 0.9);
  } else if (kind === 'chart') {
    s.rect(X, Y, SW, SH, '#0f131b').rect(X, Y + SH - 0.06, SW, 0.06, '#171c27').rect(X + 0.03, Y + SH - 0.036, 0.2, 0.012, '#e6ebf5', 0.9).rrect(X + SW - 0.2, Y + SH - 0.04, 0.17, 0.02, 0.01, '#2b3447');
    for (let i = 0; i < 3; i++) { const x = X + 0.03 + i * 0.28; s.rrect(x, 0.1, 0.26, 0.2, 0.02, '#182030'); s.rect(x + 0.02, 0.24, 0.07, 0.01, '#8b97ad'); s.rect(x + 0.02, 0.16, 0.14, 0.04, ['#ffffff', '#ffffff', '#ffffff'][i], 0.9); s.rrect(x + 0.02, 0.12, 0.06, 0.016, 0.006, i === 1 ? '#e5555e' : '#3ecf8e'); }
    s.rrect(X + 0.03, Y + 0.03, 0.84, 0.5, 0.02, '#182030');
    for (let i = 0; i < 5; i++) s.rect(X + 0.07, Y + 0.08 + i * 0.1, 0.78, 0.003, '#ffffff', 0.08);
    const bars = [0.12, 0.2, 0.17, 0.28, 0.25, 0.36, 0.42];
    bars.forEach((h, i) => { const x = X + 0.1 + i * 0.11; s.grad(x, Y + 0.08, 0.07, h, '#2a5bd7', '#2a5bd7', '#5aa9ff', '#5aa9ff'); });
    const pts = bars.map((h, i) => [X + 0.135 + i * 0.11, Y + 0.08 + h * 0.8 + 0.06 + 0.02 * Math.sin(i * 1.7)]);
    for (let i = 1; i < pts.length; i++) s.line(...pts[i - 1], ...pts[i], 0.012, '#ffb347');
    pts.forEach(p => s.disc(p[0], p[1], 0.014, '#ffb347').disc(p[0], p[1], 0.007, '#0f131b'));
    const cx = X + 1.19, cy = Y + 0.34, parts = [[0.42, '#5aa9ff'], [0.27, '#3ecf8e'], [0.19, '#ffb347'], [0.12, '#e5555e']]; let a0 = Math.PI / 2;
    s.rrect(X + 0.9, Y + 0.03, 0.53, 0.5, 0.02, '#182030');
    for (const [f, col] of parts) { const a1 = a0 - f * 2 * Math.PI, n = Math.max(3, Math.ceil(f * 40)); for (let i = 0; i < n; i++) s.tri([cx, cy], [cx + 0.15 * Math.cos(a0 + (a1 - a0) * i / n), cy + 0.15 * Math.sin(a0 + (a1 - a0) * i / n)], [cx + 0.15 * Math.cos(a0 + (a1 - a0) * (i + 1) / n), cy + 0.15 * Math.sin(a0 + (a1 - a0) * (i + 1) / n)], col); a0 = a1; }
    s.disc(cx, cy, 0.08, '#182030', 1, 28);
    parts.forEach(([, col], i) => { s.rect(X + 0.95, Y + 0.12 - i * 0.032 + 0.07, 0.02, 0.016, col); s.rect(X + 0.99, Y + 0.123 - i * 0.032 + 0.07, 0.12, 0.01, '#8b97ad'); });
  } else if (kind === 'video_call') {
    s.rect(X, Y, SW, SH, '#12141a');
    const tiles = [[X + 0.03, Y + 0.5, 0.685, 0.35, '#2e4a7d', '#f0c8a0', '#3b7bd0'], [X + 0.745, Y + 0.5, 0.685, 0.35, '#5a3e6e', '#d9a07a', '#e0883b'],   // 0.03 between tiles and round them
      [X + 0.03, Y + 0.12, 0.685, 0.35, '#2f5d55', '#a8714f', '#8a6fe0'], [X + 0.745, Y + 0.12, 0.685, 0.35, '#6b4a3a', '#f0c8a0', '#3ecf8e']];
    tiles.forEach(([x, y, w, h, bg, skin, shirt], i) => {
      s.rrect(x, y, w, h, 0.025, bg);
      const cx = x + w / 2, cy = y + h * 0.5; s.disc(cx, cy + 0.01, h * 0.17, skin, 1, 28);
      s.disc(cx, y + 0.0, h * 0.34, shirt, 1, 28, 1.25); s.rect(x, Y, w, y - Y, '#12141a');   // shoulders cut by the tile edge (the top row is drawn first)
      s.rect(cx - 0.02, cy - h * 0.2, 0.04, 0.03, skin);
      s.rrect(x + 0.02, y + 0.02, 0.1 + 0.02 * i, 0.03, 0.012, '#000000', 0.5);
      if (i === 1) { s.rect(x, y, w, 0.005, '#3ecf8e').rect(x, y + h - 0.005, w, 0.005, '#3ecf8e').rect(x, y, 0.005, h, '#3ecf8e').rect(x + w - 0.005, y, 0.005, h, '#3ecf8e'); }
    });
    s.rect(X, Y, SW, 0.1, '#12141a');
    s.rrect(-0.36, Y + 0.01, 0.72, 0.075, 0.035, '#1e222b');
    [['#2b3140', 0], ['#2b3140', 1], ['#e5484d', 2], ['#2b3140', 3], ['#2b3140', 4]].forEach(([c, i]) => { s.disc(-0.28 + i * 0.14, Y + 0.0475, 0.028, c); s.disc(-0.28 + i * 0.14, Y + 0.0475, 0.01, '#e8ecf4'); });
    s.rrect(X + 1.17, Y + 0.14, 0.24, 0.15, 0.02, '#20242e').disc(X + 1.29, Y + 0.22, 0.026, '#d9a07a');
  }
  return s.geometry([X, Y, X + SW, Y + SH]);
}

export function build(params, ctx) {
  const k = kit(ctx), tex = [], object = new THREE.Group(), base = new THREE.Group(), lid = new THREE.Group(); object.add(base, lid);
  const dark = params.finish === 'dark', own = ctx.color(params.color ?? FINISH[params.finish]);
  // Brushed / blasted metal as a fine normal map only (no triangles).
  const fine = mapTex(128, 128, (i, j) => [1, 1, 1, 0.5 * hash(i, j) + 0.9 * hash(j * 3, 5) * (dark ? 0.4 : 1)], 1.1); fine.map.dispose(); tex.push(fine.normalMap);
  const alu = k.main(own, { rough: dark ? 0.5 : 0.4, metal: dark ? 0.55 : 0.85, rim: 0.06 }); alu.normalMap = fine.normalMap; alu.normalScale.set(0.35, 0.35);
  const keyMat = k.mat(dark ? '#17191d' : '#2a2d33', { rough: 0.5, rim: 0.12 }), plate = k.mat('#0b0c0f', { rough: 0.6, rim: 0.05 }), glass = k.mat('#090a0d', { rough: 0.12, metal: 0.2, rim: 0.2 });
  const grey = k.mat('#9aa1ab', { rough: 0.35, metal: 0.8, rim: 0.1 }), black = k.mat('#0d0e11', { rough: 0.7, rim: 0.05 });
  const add = (g, m, name, x = 0, y = 0, z = 0, parent = base) => { const o = k.mesh(g, m, x, y, z, parent); o.name = name; return o; };
  const UVK = 6, alu2 = (g, w, d) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / w + 0.5) * UVK, (0.5 - p.getZ(i) / d) * UVK); return g; };

  // Base: bottom shell (floor + walls) and the top case (deck); the deck is left out in the inside view.
  add(place(slab(W, D, 0.012, 0.03, UVK), 0, 0.004, 0), alu, 'body_floor');
  add(place(ring(W, D, 0.03, 0.02, 0.042), 0, 0.016, 0), alu, 'body_walls');
  for (const [x, z] of [[-0.68, -0.42], [0.68, -0.42], [-0.68, 0.42], [0.68, 0.42]]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 14), black, 'foot', x, 0.002, z);
  // Ports on the side walls: a light rim and a dark slot (USB-C, headphone, USB-A, HDMI).
  const port = (side, z, w, h, round) => {
    const sx = side * (W / 2 + 0.0005), y = 0.036;
    for (const [ww, hh, m, dep, name] of [[w + 0.008, h + 0.008, grey, 0.003, 'port_rim'], [w, h, black, 0.0045, 'port']]) {
      const g = round ? new THREE.CylinderGeometry(ww / 2, ww / 2, dep, 16).rotateZ(Math.PI / 2) : rbox(ww, hh, dep, hh * 0.45, 2).rotateY(Math.PI / 2); add(g, m, name, sx, y, z);
    }
  };
  port(-1, 0.1, 0.054, 0.016); port(-1, 0.22, 0.054, 0.016); port(-1, 0.34, 0.02, 0.02, true);
  port(1, -0.15, 0.075, 0.024); port(1, 0.0, 0.074, 0.02); port(1, 0.15, 0.054, 0.016);
  // Hinge: dark bar behind the keyboard and metal barrels at the ends, on the line the lid turns about.
  add(new THREE.CylinderGeometry(0.022, 0.022, 1.1, 20).rotateZ(Math.PI / 2), black, 'hinge', 0, hingeY, hingeZ);
  for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 20).rotateZ(Math.PI / 2), grey, 'hinge_barrel', sx * 0.66, hingeY, hingeZ);

  if (!params.cutaway) {
    add(alu2(place(slab(W, D, 0.012, 0.03, 1), 0, 0.058, 0), W, D), alu, 'body_deck');
    add(place(slab(1.47, 0.57, 0.003, 0.012), 0, Y0, -0.18), plate, 'key_well');
    add(merge([keyboard()]), keyMat, 'keys');
    add(place(slab(0.54, 0.32, 0.001, 0.025), 0, Y0, 0.33), black, 'touchpad_edge');
    add(place(slab(0.52, 0.30, 0.0018, 0.022), 0, Y0, 0.33), k.mat(dark ? '#262930' : '#c2c7cf', { rough: 0.28, metal: 0.3, rim: 0.1 }), 'touchpad');
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.007, 0.007, 0.002, 8), black, 'speaker_hole', sx * 0.765, Y0, -0.36 + i * 0.04);   // speaker slots
  } else {
    const inner = new THREE.Group(); base.add(inner); inner.position.y = 0.016;
    const part = (g, m, name, x, y, z) => add(g, m, name, x, y, z, inner);
    const pcb = k.mat('#0f4a31', { rough: 0.45, rim: 0.05 }), cu = k.mat('#c9773d', { rough: 0.3, metal: 0.9, rim: 0.08 }), chipM = k.mat('#15171b', { rough: 0.5, rim: 0.05 });
    // battery: pack with three cells, label and a ribbon cable to the board
    const bat = mapTex(256, 64, (i, j) => { const cell = Math.floor(i / 85.4), edge = Math.min(i % 85.4, 85.4 - (i % 85.4)) < 2.5; const lab = i > 100 && i < 156 && j > 22 && j < 42; const v = lab ? 0.55 : edge ? 0.08 : 0.17 + 0.015 * cell; return [v * 0.9, v, v * 1.25, edge ? -1.5 : lab ? 0.6 : 0]; }, 1);
    tex.push(bat.map, bat.normalMap); const bm = k.mat('#ffffff', { rough: 0.5, rim: 0.05 }); bm.map = bat.map; bm.normalMap = bat.normalMap;
    part(place(slab(1.18, 0.36, 0.03, 0.02, 1), 0, 0, 0.28), bm, 'battery', 0, 0, 0);
    part(bar([0.12, 0.03, 0.1], [0.12, 0.015, -0.015], 0.08, 0.003, [1, 0, 0]), k.mat('#c98a2b', { rough: 0.5 }), 'battery_cable', 0, 0, 0);
    // motherboard on six standoffs
    const bpaint = (i, j) => { const x = i / 1024 * 1.46, z = j / 352 * 0.5; const tr = (Math.abs(((x * 70) % 1) - 0.5) < 0.05 && hash(Math.floor(x * 70), 3) < 0.8) || (Math.abs(((z * 55) % 1) - 0.5) < 0.06 && hash(Math.floor(z * 55), 9) < 0.75);
      return [0.05, tr ? 0.3 : 0.2, tr ? 0.2 : 0.12, tr ? 0.7 : 0]; };
    const bt = mapTex(1024, 352, bpaint, 1); tex.push(bt.map, bt.normalMap); const bmat = k.mat('#ffffff', { rough: 0.4, rim: 0.05 }); bmat.map = bt.map; bmat.normalMap = bt.normalMap;
    part(place(slab(1.46, 0.5, 0.006, 0.02, 1), 0, 0.006, -0.27), bmat, 'board', 0, 0, 0);
    for (const [x, z] of [[-0.7, -0.5], [0.7, -0.5], [-0.7, -0.04], [0.7, -0.04], [0, -0.5], [0, -0.04]]) part(new THREE.CylinderGeometry(0.012, 0.012, 0.007, 10), grey, 'standoff', x, 0.0035, z);
    const BT = 0.012;   // board top (inside the inner group)
    // CPU package, copper heat-spreader plate, heat pipe to the fin stack, blower fan
    part(place(slab(0.14, 0.14, 0.012, 0.01), 0.05, BT, -0.4), chipM, 'cpu', 0, 0, 0);
    part(place(slab(0.22, 0.2, 0.008, 0.01), 0.05, BT + 0.012, -0.4), cu, 'cpu_plate', 0, 0, 0);
    part(place(slab(0.82, 0.11, 0.006, 0.01), -0.25, BT + 0.012, -0.45), cu, 'cooler_bar', 0, 0, 0);
    for (const [x, z] of [[-0.02, -0.33], [0.12, -0.33], [-0.02, -0.47], [0.12, -0.47]]) part(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 8), grey, 'screw', x, 0.036, z);
    const pipe = new THREE.CatmullRomCurve3([[0.05, 0.037, -0.45], [-0.15, 0.037, -0.45], [-0.3, 0.037, -0.45], [-0.62, 0.037, -0.45]].map(p => new THREE.Vector3(...p)));
    part(new THREE.TubeGeometry(pipe, 36, 0.007, 8), cu, 'heat_pipe', 0, 0, 0);
    const fins = []; for (let i = 0; i < 24; i++) fins.push(place(new THREE.BoxGeometry(0.003, 0.028, 0.11), -0.655 + i * 0.0135, BT + 0.014, -0.455));
    part(merge(fins), cu, 'fins', 0, 0, 0);
    const fan = new THREE.Group(); fan.position.set(-0.5, BT, -0.2275); fan.scale.set(0.78, 1, 0.78); inner.add(fan);   // just fits between the cooler bar and the SSD
    const hous = k.mat('#b0652f', { rough: 0.32, metal: 0.85, rim: 0.08 });
    add(new THREE.CylinderGeometry(0.135, 0.135, 0.004, 32), hous, 'fan_floor', 0, 0.002, 0, fan);
    add(new THREE.CylinderGeometry(0.135, 0.12, 0.034, 32, 1, true), hous, 'fan_wall', 0, 0.017, 0, fan).material.side = THREE.DoubleSide;
    add(place(new THREE.BoxGeometry(0.2, 0.034, 0.16), 0, 0.017, -0.13), hous, 'fan_duct', 0, 0, 0, fan).material.side = THREE.DoubleSide;
    const rotor = new THREE.Group(); rotor.position.y = 0.004; fan.add(rotor);
    const blades = [];
    // forward-curved look: lean each blade 18 degrees about its root
    for (let i = 0; i < 17; i++) { const g = new THREE.BoxGeometry(0.075, 0.026, 0.0035); g.translate(0.075 / 2 + 0.04, 0.013, 0); g.rotateY(0.32); g.rotateY(-i / 17 * 2 * Math.PI); blades.push(g); }
    add(merge(blades), k.mat('#4a4f58', { rough: 0.5, metal: 0.4, rim: 0.1 }), 'fan_blades', 0, 0, 0, rotor);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 20), black, 'fan_hub', 0, 0.015, 0, rotor);
    const small = [[0.05, -0.17, 0.1, 0.1], [0.21, -0.12, 0.06, 0.06], [-0.17, -0.2, 0.08, 0.05], [0.47, -0.4, 0.14, 0.1], [0.65, -0.4, 0.06, 0.06], [0.27, -0.42, 0.05, 0.05], [0.1, -0.05, 0.12, 0.04], [0.3, -0.06, 0.07, 0.035]];
    part(merge(small.map(([x, z, w, d]) => place(new THREE.BoxGeometry(w, 0.006, d), x, BT + 0.003, z))), chipM, 'chip_small', 0, 0, 0);
    const pas = []; for (let i = 0; i < 26; i++) { const x = -0.2 + hash(i, 1) * 0.9, z = -0.48 + hash(i, 2) * 0.44; if (Math.abs(x - 0.05) < 0.14 && z < -0.26 && z > -0.55) continue; if (x < -0.3 && z > -0.36) continue; if (x > 0.3 && x < 0.7 && z > -0.28 && z < -0.08) continue; pas.push(place(new THREE.BoxGeometry(0.022, 0.008, 0.012), x, BT + 0.004, z, hash(i, 3) < 0.5 ? 0 : Math.PI / 2)); }
    part(merge(pas), k.mat('#b08a55', { rough: 0.5, rim: 0.05 }), 'parts_small', 0, 0, 0);
    // memory: socket and two SO-DIMM modules, one above the other, each with four chips
    const ram = k.mat('#0b5a3a', { rough: 0.4, rim: 0.05 });
    part(place(slab(0.34, 0.03, 0.02, 0.004), 0.5, BT, -0.255), black, 'ram_socket', 0, 0, 0);
    for (const lvl of [0, 1]) {
      const y = BT + 0.012 + lvl * 0.014; part(place(slab(0.338, 0.15, 0.004, 0.004), 0.5, y, -0.165), ram, 'ram_module', 0, 0, 0);
      for (let c = 0; c < 4; c++) part(place(slab(0.05, 0.045, 0.004, 0.003), 0.38 + c * 0.078, y + 0.004, -0.15), chipM, 'ram_chip', 0, 0, 0);
    }
    for (const sx of [0.325, 0.675]) part(place(slab(0.012, 0.03, 0.03, 0.003), sx, BT, -0.24), grey, 'ram_clip', 0, 0, 0);
    // SSD (M.2 stick) with chips, a small connector and a screw
    part(place(slab(0.4, 0.1, 0.004, 0.004), -0.42, BT + 0.004, -0.07), ram, 'ssd', 0, 0, 0);   // z -0.12 to -0.02: on the board (its front edge is z = -0.02), clear of the fan
    for (let c = 0; c < 3; c++) part(place(slab(0.07, 0.07, 0.004, 0.004), -0.5 + c * 0.1, BT + 0.008, -0.07), chipM, 'ssd_chip', 0, 0, 0);
    part(place(slab(0.03, 0.1, 0.012, 0.004), -0.205, BT, -0.07), black, 'ssd_socket', 0, 0, 0);
    part(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8), grey, 'screw', -0.63, BT + 0.007, -0.07);
    // speakers at the front corners
    for (const sx of [-1, 1]) { part(place(slab(0.09, 0.2, 0.026, 0.01), sx * 0.69, 0, 0.3), black, 'speaker', 0, 0, 0); part(new THREE.CylinderGeometry(0.03, 0.03, 0.002, 18), k.mat('#3a3e46', { rough: 0.7 }), 'speaker_cone', sx * 0.69, 0.027, 0.3); }
    base.userData.fan = rotor;
  }

  // Lid (turns about the hinge line). Local: y up the lid from the hinge, z out of the screen face (0), shell behind (negative z).
  lid.position.set(0, hingeY, hingeZ);
  const shell = rbox(W, LL, 0.027, 0.03), sp = shell.attributes.position, suv = shell.attributes.uv;
  shell.translate(0, LL / 2, -0.0155);
  for (let i = 0; i < sp.count; i++) suv.setXY(i, (sp.getX(i) / W + 0.5) * UVK, (sp.getY(i) / LL) * UVK);
  add(shell, alu, 'body_lid', 0, 0, 0, lid);
  add(place(rbox(1.54, 1.03, 0.006, 0.02), 0, 0.55, -0.003), glass, 'bezel', 0, 0, 0, lid);
  add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.0015, 14).rotateX(Math.PI / 2), black, 'camera', 0, 1.045, 0.0004, lid);
  const SC = new THREE.Vector3(0, 0.535, 0.0008);
  const bright = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); k.raw(bright);
  let screen = null, halo = null;
  if (params.screen !== 'off') {
    screen = add(screenArt(params.screen), bright, 'screen', SC.x, SC.y, SC.z, lid); screen.renderOrder = 5;
    const col = { desktop: 0x3a8fe0, code: 0x2b6cb0, chart: 0x3a6fd0, video_call: 0x5a6a8a }[params.screen];
    halo = ctx.mat.glowSprite(col, 2.0, 0); halo.position.set(0, 0.535, 0.12); lid.add(halo); k.raw(halo.material);
  } else {
    const sheen = Shapes().grad(-0.73, -0.44, 1.46, 0.88, '#0d1015', '#1a1e26', '#0d1015', '#12151b').geometry();
    screen = add(sheen, bright, 'screen_off', SC.x, SC.y, SC.z, lid); screen.renderOrder = 5;
  }

  const pose = (t, open, op = 1) => {
    open = Math.min(1, Math.max(0, open)); lid.rotation.x = PHI0 + (PHI1 - PHI0) * open;
    const on = smooth(0.03, 0.25, open);
    if (params.screen !== 'off') { const b = 0.1 + 0.8 * on; bright.color.setRGB(b, b, b); bright.opacity = op; if (halo) halo.material.opacity = 0.16 * on * op; } else bright.opacity = op;
    if (base.userData.fan) base.userData.fan.rotation.y = -t * 6;
  };
  pose(0, 1);
  const times = []; for (let i = 0; i <= 20; i++) times.push(i / 20);
  const bounds = tightBounds(object, o => pose(0, o), times, 0.002); bounds.min.y = 0; pose(0, 1);
  return {
    object, bounds,
    setColor: h => ctx.mat.setColor(object, h),
    setGlow: g => ctx.mat.setGlow(object, 0.3 * g),
    update(t, state) { pose(t, state?.params?.open ?? 1, state?.opacity ?? 1); },
    dispose() { k.dispose(); tex.forEach(x => x.dispose()); },
  };
}
