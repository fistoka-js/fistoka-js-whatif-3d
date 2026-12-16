// turtle: a sea turtle (flat shell, paddle flippers) or a land tortoise (high dome shell, stumpy legs). Chunky, toy-like, built from ellipsoids.
// Units: about 1 long; x = forward (the head points +x), y = up, z = the turtle's left (+) / right (-). Turned 0.5 rad so the default view is three-quarter.
// Sources: Wikipedia "Sea turtle" (paddle-like front flippers used to fly through the water, the shell is flattened and streamlined, cannot retract head and limbs into the shell),
//   "Tortoise" (high domed shell, stumpy elephant-like legs, head and limbs can be pulled in), "Turtle" (shell = carapace on top + plastron underneath, covered by horny scutes).
// By eye, not sourced: all proportions, colours, the scute layout (1 centre row + 2 side rows + a margin ring), stroke and walk speed, the sea hide pose (a stylised tuck).

import * as THREE from 'three';
import { sampledBounds } from './lib/sampled-bounds.js';

export const meta = {
  name: 'turtle',
  summary: 'A toy-style sea turtle or land tortoise; flippers paddle or legs walk, head can pull into the shell.',
  notes: 'Faces right (+x), side on. Stays on the spot: "move" only animates the limbs (paddle or walk) and does not carry it anywhere, so for a journey set the prop position or use travel in the shot; "hide" pulls the head in. The sea kind floats (lift it, y about 0.7, above a floor); the land kind stands on the ground. In a land turtle "hide" also tucks the legs under the shell; a real sea turtle cannot do this, so the sea hide is a stylised head tuck (flippers fold back) - fine for a cartoon, not for a claim about real behaviour.',
  tags: ['animal', 'nature', 'water'],
  floats: p => p.kind === 'sea',
  params: {
    color: { type: 'color', default: null, doc: 'colour of the shell top (default: olive for sea, brown for land)' },
    kind: { type: 'enum', values: ['sea', 'land'], default: 'sea', doc: 'sea: flat shell and flippers; land: high dome and stumpy legs' },
  },
  ownColor: p => KINDS[p.kind].shell,
  animatable: {
    move: { min: 0, max: 1, default: 0.5, doc: 'swim or walk effort: 0 = limbs at rest, 1 = full strokes / steps' },
    hide: { min: 0, max: 1, default: 0, doc: 'head pulled into the shell: 0 = head out, 1 = head inside (land: legs tuck too)' },
  },
};

const KINDS = {
  sea: { shell: '#6f7f38', skin: '#9aa856', plast: '#e8dba6', rx: 0.5, ry: 0.2, rz: 0.4, neck: 0.12, period: 2.6 },
  land: { shell: '#8a6528', skin: '#8c8058', plast: '#d9c58a', rx: 0.46, ry: 0.3, rz: 0.36, neck: 0.2, period: 2.2 },
};
const TAU = Math.PI * 2, ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// Scute centres in the shell's unit disc: 4 down the middle, 2 rows of 4 either side, a ring of 12 round the edge.
const CENTRES = [];
for (let i = 0; i < 4; i++) { const x = -0.6 + i * 0.4; CENTRES.push([x, 0], [x + 0.1, 0.5], [x + 0.1, -0.5]); }
for (let i = 0; i < 12; i++) CENTRES.push([Math.cos(i / 12 * TAU) * 0.97, Math.sin(i / 12 * TAU) * 0.97]);

export function build(params, ctx) {
  const K = KINDS[params.kind], land = params.kind === 'land', { rx, ry, rz } = K;
  const own = [];
  const mat = (c, main, o = {}) => { const m = ctx.mat.solid(ctx.color(c), { rough: 0.6, main, ...o }); own.push(m); return m; };
  const mesh = (g, m, parent) => { own.push(g); const o = new THREE.Mesh(g, m); parent.add(o); return o; };
  const ball = (r, m, parent, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 20, 14), m, parent); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };
  const shellMat = mat(params.color ?? K.shell, true), skin = mat(K.skin, false), plast = mat(K.plast, false), dark = mat('#14110d', false, { rough: 0.3 });

  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.rotation.y = -0.5;
  // Carapace: a dome whose vertex colours draw the scutes (dark seams where two centres are equally near, paler middles).
  const g = new THREE.SphereGeometry(1, 80, 36, 0, TAU, 0, Math.PI / 2), P = g.attributes.position, C = new Float32Array(P.count * 3), tone = CENTRES.map(() => 0.9 + ctx.rng() * 0.2);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i); let d1 = 9, d2 = 9, k = 0;
    CENTRES.forEach(([cx, cz], j) => { const d = Math.hypot(x - cx, (z - cz) * 1.1); if (d < d1) { d2 = d1; d1 = d; k = j; } else if (d < d2) d2 = d; });
    const v = tone[k] * (0.55 + 0.45 * ss(0, 0.07, d2 - d1)) * (1 - 0.4 * Math.min(1, d1 * 1.6));
    C.set([v, v, v], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); shellMat.vertexColors = true;
  const shell = mesh(g, shellMat, body); shell.scale.set(rx, ry, rz); shell.name = 'shell';
  const under = mesh(new THREE.SphereGeometry(1, 48, 10, 0, TAU, Math.PI / 2, Math.PI / 2), plast, body); under.scale.set(rx * 0.93, ry * 0.4, rz * 0.93);
  const rim = mesh(new THREE.TorusGeometry(1, 0.02, 8, 64), plast, body); rim.rotation.x = Math.PI / 2; rim.scale.set(rx, rz, 1); // pale rim where top meets bottom
  ball(0.05, skin, body, -rx * 0.95, -0.01, 0, land ? 1.6 : 2.4, 0.6, 0.7); // tail

  // Head on a neck that slides out of / into the front of the shell.
  const neck = new THREE.Group(); neck.position.set(rx * 0.72, ry * (land ? 0.2 : 0.1), 0); body.add(neck);
  const hs = land ? 0.9 : 1, nb = mesh(new THREE.CylinderGeometry(0.058 * hs, 0.07 * hs, 1, 12), skin, neck); nb.rotation.z = Math.PI / 2;
  const head = new THREE.Group(); neck.add(head);
  ball(0.1 * hs, skin, head, 0.04, 0, 0, land ? 1.15 : 1.2, 0.8, 0.82);
  ball(0.035 * hs, skin, head, 0.13, -0.012, 0, 1.2, 0.7, 0.9); // snout
  for (const s of [1, -1]) { ball(0.022 * hs, dark, head, 0.08, 0.025, s * 0.062 * hs); ball(0.007, plast, head, 0.093, 0.033, s * 0.066 * hs); }

  // Limbs. Sea: flat paddle flippers (long front pair, small rear pair). Land: four stumpy legs with feet.
  const limbs = [];
  for (const s of [1, -1]) {
    if (land) for (const [fx, fr, ph] of [[0.26, 1, s > 0 ? 0 : Math.PI], [-0.27, 0.85, s > 0 ? Math.PI : 0]]) {
      const piv = new THREE.Group(); piv.position.set(fx * rx / 0.46, ry * 0.05, s * rz * 0.7); body.add(piv);
      const l = mesh(new THREE.CylinderGeometry(0.09 * fr, 0.11 * fr, 0.2, 12), skin, piv); l.position.y = -0.1;
      ball(0.12 * fr, skin, piv, 0.03, -0.21, 0, 1.3, 0.55, 1);
      limbs.push({ piv, s, ph, front: fx > 0 });
    } else for (const [fx, len, wid, fl] of [[0.2, 0.62, 0.2, 1], [-0.3, 0.3, 0.12, 0]]) {
      const piv = new THREE.Group(); piv.position.set(fx, 0, s * rz * 0.2); body.add(piv);
      const f = mesh(new THREE.SphereGeometry(1, 16, 8), skin, piv); f.scale.set(wid, 0.035, len / 2); f.position.z = s * len * 0.75;
      limbs.push({ piv, s, ph: fl ? 0 : 1.2, front: !!fl });
    }
  }
  body.position.y = land ? 0.26 : 0;

  function pose(t, move, hide) {
    const w = TAU * t / K.period, mv = move * (1 - 0.8 * hide), idle = Math.sin(t * 1.3);
    body.position.y = (land ? 0.2 : 0) + (land ? Math.abs(Math.sin(w)) * 0.012 * mv - 0.06 * hide : Math.sin(w * 0.5) * 0.02 * (0.3 + mv));
    body.rotation.z = land ? Math.sin(w) * 0.03 * mv : -0.05 * mv * Math.sin(w) - 0.05;
    body.rotation.x = land ? 0 : Math.sin(w + 1) * 0.02 * mv;
    // head: out = neck length; hide slides it back inside the shell
    const out = (1 - hide) * (K.neck + 0.1 + 0.06 * mv * Math.sin(w * 2) ** 2) - 0.1, len = out + 0.2;
    nb.scale.y = len; nb.position.x = out - len / 2 + 0.02; head.position.x = out;
    neck.position.y = ry * (land ? 0.2 : 0.1) + 0.012 * idle * (1 - hide); neck.rotation.y = 0.12 * Math.sin(t * 0.55) * (1 - hide); neck.rotation.z = (land ? 0.1 : 0.05) * (1 - hide) + 0.05 * mv * Math.sin(w * 2);
    for (const { piv, s, ph, front } of limbs) {
      const a = Math.sin(w + ph);
      if (land) { // swing fore-aft (rotation about z), lift the foot while it swings forward, shrink and tuck up when hidden
        piv.rotation.z = a * 0.5 * mv; piv.position.y = ry * 0.05 + Math.max(0, Math.cos(w + ph)) * 0.035 * mv + 0.08 * hide;
        piv.scale.setScalar(1 - 0.55 * hide); piv.position.z = s * rz * (0.7 - 0.25 * hide);
      } else { // flap up/down (about x), sweep back (about y), feather (about z); hide folds them back against the shell
        piv.rotation.order = 'YXZ';
        piv.rotation.x = -s * (front ? a * 0.6 * move + 0.05 : a * 0.25 * move) * (1 - hide);
        piv.rotation.y = s * ((front ? -0.4 + 0.3 * Math.sin(w - 0.8) * move : -0.5 + 0.2 * Math.sin(w) * move) - 0.9 * hide);
        piv.rotation.z = (front ? Math.cos(w + ph) * 0.35 * move : 0) * (1 - hide);
        piv.scale.setScalar(1 - 0.3 * hide);
      }
    }
  }
  const poseAt = t => pose(t, 1, 0);
  const times = [...Array(12)].map((_, i) => i / 12 * K.period);
  const box = new THREE.Box3();
  for (const [m, h] of [[0, 0], [1, 0], [0, 1], [0.5, 0.5]]) { box.union(sampledBounds(THREE, root, t => pose(t, m, h), times, 0.01)); }
  pose(0, meta.animatable.move.default, 0); root.updateMatrixWorld(true);

  return {
    object: root, bounds: box,
    update(t, state) { const p = state?.params || {}; pose(t, p.move ?? meta.animatable.move.default, p.hide ?? 0); },
    dispose() { for (const o of own) o.dispose(); },
  };
}
