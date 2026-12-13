// Prop: pendulum. A brass ball on a thread, Newton's cradle, a chaotic double pendulum or a grandfather-clock pendulum, moving in real time by the real equations.
// Exports: meta, build(params, ctx), G, period(length, angle) and motion(params) (the pure movement, used by the tests). 1 unit of the prop = 1 metre, t in seconds.
// Sources. Equation of motion and exact period 2 pi sqrt(L/g) / agm(1, cos(a/2)): Wikipedia "Pendulum (mechanics)". Double pendulum (two equal point masses on weightless
// rods): myphysicslab.com "Double Pendulum". Cradle: as many balls swing out as came in, with three of five the middle one swings on: Wikipedia "Newton's cradle"; two threads per ball, angled apart: ffden-2.phys.uaf.edu "Newton's Cradle".
// Clock: about 1 m long for one second per swing, 4 to 6 degrees of swing in all (2 to 3 to each side, which is what the angle is), ribbon spring on top, lens-shaped bob, nut below it: Wikipedia "Pendulum clock".
// Tension = mass x (acceleration - gravity), Newton's second law. Damping is drag in proportion to speed (a model, not measured). The cradle is ideal: hits lose nothing.
// By eye: all sizes but the lengths, colours, stand, frame, clock case and the scale below the clock bob, damping values, arrow scales, trail length.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { detailMap } from './lib/detailMap.js';
import { sweep } from './lib/sweep.js';
import { workshop, cyl, wireGeo, bend, board, slab, stand } from './lib/labMetal.js';

export const G = 9.80665;
const BRASS = '#d9a441', STEEL = '#c9ced6', OWN = { simple: BRASS, cradle: STEEL, double: BRASS, clock: BRASS }, ANGLE = { simple: [40, 90], cradle: [40, 90], double: [120, 180], clock: [2.5, 3] };

export const meta = {
  name: 'pendulum',
  summary: 'A swinging pendulum with true timing: ball on a thread, Newton\'s cradle, chaotic double pendulum or grandfather clock.',
  notes: 'Swings by itself; 1 m takes about 2 s there and back.',
  tags: ['science', 'physics', 'motion', 'machine'],
  floats: false,
  ownColor: p => OWN[p.kind ?? 'simple'],
  params: {
    color: { type: 'color', default: null, doc: 'ball or bob; default brass, cradle steel' },
    kind: { type: 'enum', values: ['simple', 'cradle', 'double', 'clock'], default: 'simple', doc: 'cradle = Newton\'s cradle' },
    angle: { type: 'number', min: 1, max: 180, default: null, doc: 'start in degrees; default 40 (max 90), double 120 (180), clock 2.5 (3)' },
    length: { type: 'number', min: 0.4, max: 1, default: 1, doc: 'metres; shorter swings faster' },
    balls: { type: 'int', min: 1, max: 4, default: 1, doc: 'cradle only: how many of the 5 are let go' },
    damping: { type: 'number', min: 0, max: 0.5, default: 0, doc: 'swing dies away; 0.1 = about 10 % a second' },
    trail: { type: 'bool', default: false, doc: 'simple, double only: the path' },
    arrows: { type: 'bool', default: false, doc: 'simple: red gravity, blue tension, green velocity; double: velocity only' },
  },
  animatable: {},
};

export function period(L, a) { let x = 1, y = Math.cos(a / 2); for (let i = 0; i < 6; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)]; return 2 * Math.PI * Math.sqrt(L / G) / x; }

// One table made with small fixed Runge-Kutta steps (h / sub), read with smooth cubic pieces: the same time always gives the same answer.
function table(f, y0, h, n, sub) {
  const D = y0.length, Y = new Float64Array((n + 1) * D), d = h / sub, add = (y, k, s) => y.map((v, i) => v + s * k[i]); let y = y0; Y.set(y, 0);
  for (let i = 1; i <= n; i++) {
    for (let s = 0; s < sub; s++) { const a = f(y), b = f(add(y, a, d / 2)), c = f(add(y, b, d / 2)), e = f(add(y, c, d)); y = y.map((v, k) => v + d / 6 * (a[k] + 2 * b[k] + 2 * c[k] + e[k])); }
    Y.set(y, i * D);
  }
  return t => {
    const i = Math.min(n - 1, Math.max(0, Math.floor(t / h))), u = t / h - i, a = Array.from(Y.subarray(i * D, i * D + D)), b = Array.from(Y.subarray(i * D + D, i * D + 2 * D)), fa = f(a), fb = f(b), w = u * u * (3 - 2 * u);
    return a.map((v, k) => v + (b[k] - v) * w + h * (fa[k] * u * (1 - u) * (1 - u) - fb[k] * u * u * (1 - u)));
  };
}

const LONG = 180;   // seconds in the table of a motion that never repeats
// -> { at(t): [angles, then angle speeds] in radians, rate(state): its change per second, rods: their lengths, span: seconds after which nothing new comes }
export function motion({ kind, angle, length, damping: c = 0 }) {
  const [own, most] = ANGLE[kind], a0 = Math.min(most, angle ?? own) * Math.PI / 180, { sin, cos } = Math;
  if (kind === 'double') {
    const L = length / 2, rate = ([p, q, v, w]) => { const s = sin(p - q), k = cos(p - q), m = L * (3 - cos(2 * p - 2 * q)); return [v, w, (-3 * G * sin(p) - G * sin(p - 2 * q) - 2 * s * (w * w * L + v * v * L * k)) / m - 2 * c * v, 2 * s * (2 * v * v * L + 2 * G * cos(p) + w * w * L * k) / m - 2 * c * w]; };
    // Balanced exactly upright it would stand still for ever, so 180 degrees starts a hair beside it.
    const look = table(rate, [Math.min(a0, 3.13), Math.min(a0, 3.13), 0, 0], 0.005, LONG / 0.005, 5);
    const still = c > 0.02;
    // shortcut: after 3 minutes the motion runs backwards (also a true motion when undamped), or stops if drag has long stilled it; make LONG longer for a longer scene.
    return { rate, rods: [L, L], span: still ? LONG : 2 * LONG, at: t => { if (still && t > LONG) return look(LONG); const u = Math.max(0, t) % (2 * LONG); if (u <= LONG) return look(u); const [p, q, v, w] = look(2 * LONG - u); return [p, q, -v, -w]; } };
  }
  const L = length, rate = ([q, w]) => [w, -G / L * sin(q) - 2 * c * w], start = [kind === 'cradle' ? -a0 : a0, 0];
  if (!c) { const T = period(L, a0), n = Math.ceil(T * 240), look = table(rate, start, T / n, n, 4); return { rate, rods: [L], span: T, at: t => look(Math.max(0, t) % T) }; }
  // Late in a damped swing only its size still changes, so the last swing of the table is repeated, smaller each time.
  const look = table(rate, start, 1 / 240, LONG * 240, 1), T = period(L, a0 * Math.exp(-c * LONG)), from = LONG - T;
  return { rate, rods: [L], span: LONG, at: t => { if (t <= LONG) return look(Math.max(0, t)); const u = (t - from) % T, k = Math.exp(-c * (t - from - u)); return look(from + u).map(v => v * k); } };
}

const R = 0.085, CR = 0.1, MASS = 0.064, PER_G = 0.32 / G, PER_V = 0.11;   // ball sizes; arrow length per m/s2 and per m/s

function pointer(shop, name, color) {
  const m = shop.paint(color, 0.5, { emissive: 0.45 }), o = new THREE.Group(), bar = shop.mesh(name + ' bar', cyl([0, 0, 0], [0, 1, 0], 0.013, 14), m, o), tip = shop.mesh(name, [cyl([0, 0, 0], [0, 0.08, 0], 0.036, 24, 0.0005)], m, o), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  return { o, set(x, y, z, vx, vy) { const l = Math.hypot(vx, vy), s = Math.max(1e-4, Math.min(1, l / 0.12)); o.position.set(x, y, z); if (l > 1e-9) o.quaternion.setFromUnitVectors(up, d.set(vx / l, vy / l, 0)); bar.scale.set(s, Math.max(1e-4, l - 0.075 * s), s); tip.scale.setScalar(s); tip.position.y = Math.max(0, l - 0.08 * s); } };
}

export function build(params, ctx) {
  const shop = workshop(ctx), { keep, mesh } = shop, object = new THREE.Group(), body = new THREE.Group(); object.add(body);
  const { kind, length: L } = params, own = ctx.color(params.color ?? meta.ownColor(params)), M = motion(params), main = shop.metal(own, kind === 'cradle' ? 0.07 : 0.2, true), steel = shop.metal(0xbfc5cd, 0.24), hook = shop.tint(main, own);
  const group = (x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); body.add(g); return g; }, balls = [];   // balls: where each heavy part is, for the size box
  let place, H;

  if (kind === 'cradle') {
    const base = 0.05, w = 5 * CR + 0.13, d = 0.2, r = 0.011; H = base + 0.07 + CR + L;
    mesh('base', [slab(2 * w + 0.12, 2 * d + 0.14, base, 0.05)], shop.paint(0x1d2127, 0.28), body);
    const frame = [-d, d].map(z => wireGeo(bend([[-w, base - 0.01, z], [-w, H, z], [w, H, z], [w, base - 0.01, z]], 0.07, 8), r, 14)), feet = [-1, 1].flatMap(s => [-d, d].map(z => cyl([s * w, base, z], [s * w, base + 0.012, z], 0.021, 18)));
    const rings = [0, 1, 2, 3, 4].flatMap(i => [-d, d].map(z => cyl([(i - 2) * 2 * CR - 0.006, H, z], [(i - 2) * 2 * CR + 0.006, H, z], r + 0.003, 14)));
    mesh('frame', [...frame, ...feet, ...rings], steel, body);
    // The balls rest touching; 0.1 mm of air keeps the drawn surfaces apart.
    const ball = keep(new THREE.SphereGeometry(CR - 0.00005, 40, 26)), eye = [0, -L + CR + 0.008, 0], threads = shop.paint(0xe8edf2, 0.6), line = keep(cyl([0, 0, d], eye, 0.0024, 6)), hinge = [];
    const cap = keep(cyl([0, -L + CR - 0.004, 0], [0, -L + CR + 0.014, 0], 0.011, 14));
    for (let i = 0; i < 5; i++) {
      const g = group((i - 2) * 2 * CR, H); hinge.push(g); const a = new THREE.Mesh(line, threads), b = new THREE.Mesh(line, threads), s = new THREE.Mesh(ball, main), c = new THREE.Mesh(cap, steel);
      b.rotation.y = Math.PI; s.position.y = -L; a.name = b.name = 'thread'; s.name = 'ball'; c.name = 'eye'; g.add(a, b, s, c);
    }
    const n = params.balls, turn = (i, q) => (i < n ? Math.min(0, q) : 0) + (i >= 5 - n ? Math.max(0, q) : 0);
    place = ([q]) => hinge.forEach((g, i) => { g.rotation.z = turn(i, q); });
    balls.push(...[0, 1, 2, 3, 4].map(i => ([q]) => [hinge[i].position.x + L * Math.sin(turn(i, q)), H - L * Math.cos(turn(i, q)), CR]));
  } else if (kind === 'clock') {
    const foot = 0.1, B = 0.12, low = 0.2; H = foot + 0.16 + low + L;
    const grain = detailMap(THREE, 64, 256, (i, j) => { const u = i / 64 * 6.2832, v = j / 256 * 6.2832, wave = 1.3 * Math.sin(v + 0.6 * Math.sin(u)) + 0.5 * Math.sin(2 * v + 2), s = 0.5 + 0.5 * Math.sin(5 * u + wave), fine = 0.5 + 0.5 * Math.sin(23 * u + 2 * wave + Math.sin(3 * v)); const k = 0.9 - 0.16 * s * s + 0.08 * (fine - 0.5) - 0.05 * Math.sin(2 * u + wave); return [k, k * 0.97, k * 0.94, 0.3 * fine]; }, 1);
    for (const t of Object.values(grain)) { keep(t); t.repeat.set(3.1, 0.9); } grain.map.colorSpace = THREE.SRGBColorSpace;
    const wood = shop.paint(0x9a5a30, 0.42); wood.map = grain.map; wood.normalMap = grain.normalMap; const light = shop.paint(0xd09a60, 0.5); light.map = grain.map;
    const top = H + 0.1, mid = (top + foot) / 2, tall = top - foot;
    // The grain runs along each board: 'x' lying, 'y' upright; every board shows another piece of the wood.
    const along = (axis, g, i) => { const p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) { const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)]; uv.setXY(k, i * 0.37 + z + (axis === 'x' ? y : x), i * 0.29 + (axis === 'x' ? x : y)); } return g; };
    const lying = [slab(0.66, 0.34, foot, 0.02), slab(0.6, 0.29, 0.03, 0.02, 0, foot), slab(0.6, 0.29, 0.03, 0.02, 0, top - 0.01), slab(0.68, 0.34, 0.045, 0.02, 0, top + 0.02)], upright = [-1, 1].map(s => board(0.06, tall, 0.2, 0.012, s * 0.265, mid, -0.03));
    mesh('case', [...lying.map((g, i) => along('x', g, i)), ...upright.map((g, i) => along('y', g, i + 4))], wood, body);
    mesh('back', [board(0.5, tall, 0.02, 0.004, 0, mid, -0.11)], light, body);
    const dark = shop.paint(0x2b2018, 0.7), far = L + low - 0.005, arc = new THREE.Shape(); arc.absarc(0, 0, far + 0.05, -Math.PI / 2 - 0.13, -Math.PI / 2 + 0.13, false); arc.absarc(0, 0, far + 0.008, -Math.PI / 2 + 0.13, -Math.PI / 2 - 0.13, true);
    const scale = new THREE.ExtrudeGeometry(arc, { depth: 0.006, bevelEnabled: false, curveSegments: 24 }); scale.translate(0, H, -0.1);
    mesh('scale', [scale], shop.metal(0xe3c27a, 0.35), body);
    mesh('marks', Array.from({ length: 13 }, (_, i) => { const g = new THREE.PlaneGeometry(i % 2 ? 0.002 : 0.004, i % 2 ? 0.014 : 0.026); g.translate(0, -far - (i % 2 ? 0.017 : 0.023), -0.0925); g.rotateZ((i - 6) * Math.PI / 180); g.translate(0, H, 0); return g; }), dark, body);
    mesh('bracket', [board(0.07, 0.03, 0.12, 0.006, 0, H + 0.02, -0.05), board(0.026, 0.022, 0.03, 0.004, 0, H + 0.008, 0), cyl([0, H + 0.008, 0.012], [0, H + 0.008, 0.022], 0.007, 12)], steel, body);
    const g = group(0, H), lens = [[0, -0.021], [0.05, -0.0185], [0.085, -0.0125], [0.105, -0.0075], [0.1085, -0.0085], [0.114, -0.0085], [B, -0.004], [B, 0.004], [0.114, 0.0085], [0.1085, 0.0085], [0.105, 0.0075], [0.085, 0.0125], [0.05, 0.0185], [0, 0.021]].map(p => new THREE.Vector2(...p)), bob = new THREE.LatheGeometry(lens, 56);
    bob.rotateX(Math.PI / 2); mesh('ball', [bob], main, g).position.y = -L;
    mesh('rod', [board(0.012, 0.05, 0.0012, 0.0005, 0, -0.025, 0), board(0.022, 0.03, 0.014, 0.003, 0, -0.06, 0), cyl([0, -0.07, 0], [0, -L - low + 0.03, 0], 0.0055, 14), cyl([0, -L - B - 0.02, 0], [0, -L - B - 0.002, 0], 0.016, 20), cyl([0, -L - low + 0.03, 0], [0, -L - low, 0], 0.0005, 12, 0.0055)], steel, g);
    place = ([q]) => { g.rotation.z = q; }; balls.push(([q]) => [L * Math.sin(q), H - L * Math.cos(q), B]);
  } else {
    const two = kind === 'double', low = two ? (params.arrows ? 0.3 : 0.1) : params.arrows ? 0.44 : 0.24; H = (two ? MASS : R) + low + L;
    // The velocity arrow of the double kind can dip far below the weights: raise the stand until its lowest tip (0.036 wide) stays at least 0.04 above the base (0.036 thick).
    if (two && params.arrows) for (let t = 0; t <= M.span; t += 0.01) { const [p, q, v, w] = M.at(t), y = L / 2 * (PER_V * (v * Math.sin(p) + w * Math.sin(q)) - Math.cos(p) - Math.cos(q)); H = Math.max(H, 0.112 - y); }
    const parts = stand(two ? H : H + 0.016, 0.21, two ? -0.052 : 0.016, 0.011); mesh('stand', parts.iron, shop.paint(0x39424d, 0.45), body);
    if (!two) parts.steel.push(board(0.036, 0.026, 0.036, 0.006, 0, H + 0.017, 0), cyl([0, H + 0.017, 0.016], [0, H + 0.017, 0.032], 0.0075, 14));
    else parts.steel.push(cyl([0, H, -0.06], [0, H, -0.008], 0.007, 14), cyl([0, H, -0.056], [0, H, -0.046], 0.02, 20));
    mesh('rod', parts.steel, steel, body);
    if (two) {
      // Arm 1 turns behind arm 2, and each weight sits in the layer of its own arm, so nothing can meet in a turn.
      const l = L / 2, g1 = group(0, H), g2 = group(0, 0), alu = shop.metal(0xb4bcc6, 0.32), disc = (y, z0, z1) => { const k = MASS, e = 0.004, g = new THREE.LatheGeometry([[0, z0], [k - e - 0.001, z0], [k - e, z0], [k - e * 0.3, z0 + e * 0.3], [k, z0 + e], [k, z0 + e + 0.001], [k, z1 - e - 0.001], [k, z1 - e], [k - e * 0.3, z1 - e * 0.3], [k - e, z1], [k - e - 0.001, z1], [0, z1]].map(p => new THREE.Vector2(...p)), 44); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return g; };
      const arm = z => board(0.026, l + 0.026, 0.01, 0.0125, 0, -l / 2, z), nut = (y, z0, z1, r = 0.0095) => cyl([0, y, z0], [0, y, z1], r, 18);
      mesh('arm', [arm(-0.024), nut(0, -0.034, -0.004, 0.016)], alu, g1); mesh('ball', [disc(-l, -0.044, -0.006)], main, g1); mesh('axle', [nut(-l, -0.05, 0.018, 0.007)], steel, g1);
      mesh('arm', [arm(0.012), nut(0, 0.002, 0.022, 0.016)], alu, g2); mesh('ball', [disc(-l, 0.002, 0.04)], main, g2); mesh('cap', [nut(-l, 0.03, 0.045, 0.012)], steel, g2);
      const elbow = ([p]) => [l * Math.sin(p), H - l * Math.cos(p), MASS], tip = ([p, q]) => [l * (Math.sin(p) + Math.sin(q)), H - l * (Math.cos(p) + Math.cos(q)), MASS];
      balls.push(elbow, tip); place = s => { g1.rotation.z = s[0]; const e = elbow(s); g2.position.set(e[0], e[1], 0); g2.rotation.z = s[1]; };
    } else {
      const g = group(0, H); mesh('thread', [cyl([0, 0, 0], [0, -L + R + 0.012, 0], 0.0034, 8)], shop.paint(0xf2f4f6, 0.7, { rim: 0 }), g);
      mesh('ball', [new THREE.SphereGeometry(R, 64, 40)], main, g).position.y = -L; mesh('eye', [cyl([0, -L + R - 0.003, 0], [0, -L + R + 0.012, 0], 0.011, 18), cyl([0, -L + R + 0.012, 0], [0, -L + R + 0.022, 0], 0.007, 14, 0.004)], steel, g);
      balls.push(([q]) => [L * Math.sin(q), H - L * Math.cos(q), R]); place = ([q]) => { g.rotation.z = q; };
    }
  }

  // Velocity and tension of the last weight straight from the equations.
  const last = balls[balls.length - 1], forces = s => {
    const n = M.rods.length, a = M.rate(s); let vx = 0, vy = 0, ax = 0, ay = 0;
    M.rods.forEach((l, i) => { const q = s[i], w = s[n + i], e = a[n + i], S = Math.sin(q), C = Math.cos(q); vx += l * w * C; vy += l * w * S; ax += l * (e * C - w * w * S); ay += l * (e * S + w * w * C); });
    return { vx, vy, tx: ax + 2 * params.damping * vx, ty: ay + G + 2 * params.damping * vy };
  };
  const hand = params.arrows && (kind === 'simple' || kind === 'double'), z = kind === 'double' ? 0.05 : 0, arrow = {};
  if (hand) for (const [k, c] of [['velocity', 0x35c26b], ...(kind === 'simple' ? [['gravity', 0xe5483a], ['tension', 0x3f8cf0]] : [])]) { arrow[k] = pointer(shop, k, c); body.add(arrow[k].o); }

  let trail = null;
  if (params.trail && kind === 'simple') {
    // As wide as the swing would be with the energy of this moment: exact at the turns, and shrinking smoothly between them.
    const s = sweep(THREE, 64, 6, () => 0.007);
    trail = t => { const [q0, w] = M.at(t), a = 2 * Math.asin(Math.min(1, Math.hypot(Math.sin(q0 / 2), w * Math.sqrt(L / G) / 2))); s.set(u => { const q = a * (1 - 2 * u); return [L * Math.sin(q), H - L * Math.cos(q), 0]; }); };
    mesh('trail', s.geo, keep(new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.6, depthWrite: false })), body);
  } else if (params.trail && kind === 'double') {
    const n = 260, back = 2.6, s = sweep(THREE, n, 6, u => 0.011 * (1 - 0.75 * u)), fade = new Float32Array((n + 1) * 7 * 4).fill(1); for (let i = 0; i <= n; i++) for (let j = 0; j < 7; j++) fade[(i * 7 + j) * 4 + 3] = Math.pow(1 - i / n, 1.2);
    s.geo.setAttribute('color', new THREE.BufferAttribute(fade, 4));
    const o = mesh('trail', s.geo, keep(new THREE.MeshBasicMaterial({ color: 0xff8a3d, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false })), body); o.renderOrder = 1;
    trail = t => s.set(u => { const p = last(M.at(Math.max(0, t - back * u))); return [p[0], p[1], 0.021]; });
  }

  const pose = t => {
    const s = M.at(t); place(s); trail?.(t);
    if (hand) { const [x, y] = last(s), f = forces(s); arrow.velocity.set(x, y, z, f.vx * PER_V, f.vy * PER_V); arrow.gravity?.set(x, y, z, 0, -G * PER_G); arrow.tension?.set(x, y, z, f.tx * PER_G, f.ty * PER_G); }
  };
  // The size box: everything at rest, widened by the whole path of every weight and arrow tip.
  const box = tightBounds(object, () => pose(0), [0]), p = new THREE.Vector3(), steps = Math.ceil(M.span * 100), see = (x, y, r) => { for (const s of [-1, 1]) box.expandByPoint(p.set(x + s * r, y + s * r, 0)); };
  for (let i = 0; i <= steps; i++) {
    const s = M.at(i / steps * M.span); for (const b of balls) see(...b(s));
    if (hand) { const [x, y] = last(s), f = forces(s); see(x + f.vx * PER_V, y + f.vy * PER_V, 0.036); if (arrow.tension) { see(x + f.tx * PER_G, y + f.ty * PER_G, 0.036); see(x, y - G * PER_G, 0.036); } }
  }
  box.expandByScalar(0.002); box.min.y = 0;

  return { object, bounds: box, setColor: hook.setColor, setGlow: hook.setGlow, update(t) { pose(t); }, dispose: shop.dispose };
}
