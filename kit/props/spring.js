// Prop: spring. A steel coil spring: compression spring with closed, ground ends, extension spring with hooks, a weight bouncing on a spring, weights beside a ruler, or a long slinky.
// Exports: meta, build(params, ctx), G, STEP (stretch per weight), bounce(weights) -> { stretch, period } and wave(x, t, load) (the pure movement, used by the tests). 1 unit = 1 metre, t in seconds.
// Sources. Force in proportion to stretch (Hooke's law) and period 2 pi sqrt(m/k): HyperPhysics "Simple Harmonic Motion", UCF Physics 2 (pressbooks). Closed, ground ends with one dead
// coil each: Lee Spring white paper "Compression Spring Basic Features". A coil keeps its wire length and number of turns, so it gets slimmer when pulled: eng-tips.com
// "Spring design: change in diameter with compression", engineersedge.com. Travel time of a wave along a slinky does not depend on its length: arXiv 1208.4629 "Modeling a falling slinky".
// The slinky follows the ordinary wave equation with a fixed far end; that a squeezed stretch then comes back as a squeezed one follows from the equation, no source read. The springs themselves count as weightless.
// By eye: sizes, how far each end is ground (3/4 of a turn), 10 cm per weight, bounce size, hook shape, speed, shape and loss of the slinky wave, stand, weights, ruler.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { line, text } from './lib/labGlass.js';
import { sweep, merge } from './lib/sweep.js';
import { workshop, cyl, wireGeo, board, slab, stand, inked } from './lib/labMetal.js';

export const G = 9.80665, STEP = 0.1;
const STEEL = '#b4bbc4', TAU = 2 * Math.PI, { sin, cos, sqrt, PI } = Math, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), soft = x => { const u = clamp(x); return u * u * (3 - 2 * u); };

export const meta = {
  name: 'spring',
  summary: 'A steel coil spring to squeeze, pull, hang a bouncing weight on, measure with a ruler (Hooke\'s law), or a slinky with a wave.',
  notes: 'hanging and slinky move by themselves; the others follow load. Ruler: 10 cm per weight.',
  tags: ['science', 'physics', 'metal', 'machine'],
  floats: p => p.kind === 'extension',
  floatsNote: 'extension floats, the others stand on the ground',
  ownColor: () => STEEL,
  params: {
    color: { type: 'color', default: null, doc: 'spring; default steel' },
    kind: { type: 'enum', values: ['compression', 'extension', 'hanging', 'ruler', 'slinky'], default: 'compression', doc: 'hanging = bouncing weight' },
    weights: { type: 'int', min: 1, max: 4, default: 2, doc: 'hanging only: more bounce slower' },
  },
  animatable: { load: { min: 0, max: 1, default: 0.5, doc: 'squeeze or pull; ruler: one weight per 0.25; hanging, slinky: size of the motion' } },
};

// The hanger weighs as much as one disc, so n discs stretch the spring by (n + 1) steps: k = m g / STEP.
export const bounce = n => { const stretch = (n + 1) * STEP; return { stretch, period: TAU * sqrt(stretch / G) }; };

// Slinky: how far the point at x (0..1 along it) has moved, as a share of its length. A push every EVERY seconds runs to the fixed end in CROSS seconds and back, losing size.
const CROSS = 1.2, EVERY = 3.4, PUSH = 0.45, FADE = 0.9, SQUASH = 0.72;
export function wave(x, t, load) {
  const push = s => { const u = (s + EVERY) % EVERY / PUSH; return s > -EVERY && u < 1 ? sin(PI * u) ** 2 : 0; }, on = s => (s < 0 ? 0 : push(s));
  return load * SQUASH * PUSH / CROSS / PI * (Math.exp(-FADE * x) * on(t - 0.25 - CROSS * x) - Math.exp(-FADE * (2 - x)) * on(t - 0.25 - CROSS * (2 - x)));
}

const radiusAt = (S, p) => sqrt(S * S - p * p) / TAU;   // coil radius when one turn has wire length S and rises by p

// Compression spring: wire of radius r; each end turn lies closed on the next and is ground flat. Two halves, so that the flat side can be down in one and up in the other.
const C = { r: 0.022, R: 0.17, turns: 8.5, free: 0.118, tight: 0.0515 };
function ground(nSeg, nRad) {
  const { r, turns: N } = C, d = 2.008 * r, S = Math.hypot(TAU * C.R, C.free), half = nSeg / 2, cut = Math.ceil(0.95 / N * nSeg), side = (half + 1) * (nRad + 1) + 2 * (cut + 1) + nRad + 2;
  const pos = new Float32Array(side * 6), nor = new Float32Array(side * 6), idx = [], geo = new THREE.BufferGeometry(), path = new Float64Array((nSeg + 1) * 3);
  const ramp = u => { const x = clamp((u - 1) / 0.5); return 0.5 * (x ** 3 - x ** 4 / 2) + Math.max(0, u - 1.5); };
  const open = u => /* turns that can open, counted up to u */(u < N / 2 ? ramp(u) : 2 * ramp(N / 2) - ramp(N - u)), share = u => soft((Math.min(u, N - u) - 1) / 0.5);
  const put = (k, x, y, z, a, b, c) => { pos[3 * k] = x; pos[3 * k + 1] = y; pos[3 * k + 2] = z; nor[3 * k] = a; nor[3 * k + 1] = b; nor[3 * k + 2] = c; };
  for (const h of [0, 1]) {
    const o = h * side, f = o + (half + 1) * (nRad + 1), e = f + 2 * (cut + 1), tri = (a, b, c) => idx.push(a, b, c);
    for (let i = 0; i < half; i++) for (let j = 0; j < nRad; j++) { const a = o + i * (nRad + 1) + j, b = a + nRad + 1; tri(a, b, a + 1); tri(a + 1, b, b + 1); }
    for (let i = 0; i < cut; i++) tri(f + 2 * i, f + 2 * i + 1, f + 2 * i + 2), tri(f + 2 * i + 1, f + 2 * i + 3, f + 2 * i + 2);
    for (let j = 0; j < nRad; j++) tri(e + nRad + 1, e + j, e + j + 1);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(side * 4), 2)); geo.setIndex(idx);
  function set(p) {
    const first = -r / 2, top = 2 * first + d * N + (p - d) * open(N);
    // Both halves are written from their own end inwards (i = 0 at the tip); half 1 is the same end turned upside down.
    for (const h of [0, 1]) for (let i = 0; i <= half; i++) {
      const n = h ? nSeg - i : i, u = n / nSeg * N, rise = d + (p - d) * share(u), R = radiusAt(S, rise), y = first + d * u + (p - d) * open(u), a = TAU * u, ca = cos(a), sa = sin(a), q = TAU * R / S, v = rise / S, o = h * side;
      const N0 = [ca, 0, -sa], T = [-sa * q, v, -ca * q], U = [N0[1] * T[2] - N0[2] * T[1], N0[2] * T[0] - N0[0] * T[2], N0[0] * T[1] - N0[1] * T[0]];
      path.set([R * ca, y, -R * sa], 3 * n);
      const deep = clamp((h ? top - y : y) / (r * U[1]), -1, 1), from = -Math.asin(deep), w = h ? -1 : 1;   // the part of the round section that the grinding leaves
      for (let j = 0; j <= nRad; j++) {
        const b = from + (PI - 2 * from) * j / nRad, cb = cos(b), sb = sin(b) * w, nx = N0[0] * cb + U[0] * sb, ny = N0[1] * cb + U[1] * sb, nz = N0[2] * cb + U[2] * sb, k = o + i * (nRad + 1) + j;
        put(k, R * ca + r * nx, y + r * ny, -R * sa + r * nz, nx, ny, nz);
        if (i === 0) { const m = o + (half + 1) * (nRad + 1) + 2 * (cut + 1) + j, g = h ? 1 : -1; put(m, pos[3 * k], pos[3 * k + 1], pos[3 * k + 2], g * T[0], g * T[1], g * T[2]); if (!j) put(m + nRad + 1, R * ca, (h ? top - 0.4 * r : 0.4 * r) , -R * sa, g * T[0], g * T[1], g * T[2]); }
      }
      if (i <= cut) for (const [j, m] of [[0, 0], [nRad, 1]]) { const k = 3 * (o + i * (nRad + 1) + j); put(o + (half + 1) * (nRad + 1) + 2 * i + m, pos[k], pos[k + 1], pos[k + 2], 0, -w, 0); }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingSphere(); geo.computeBoundingBox(); return top;
  }
  return { geo, set, path };
}

// A coil whose last turn at each end bends up into a round hook over the middle line. Built from the middle outwards; the lower half is the upper half turned half round the x axis.
function hooked({ r, R, turns: N, pitch }, perTurn, nRad) {
  const S = Math.hypot(TAU * R, pitch), nc = N * perTurn, nb = 6, nl = 26, nh = nb + nl, n = nc + 2 * nh + 4, w = 2.4 * r, lift = pitch / TAU / R * w, sweepEnd = 1.14 * PI, path = new Float64Array((n - 3) * 3);
  const s = sweep(THREE, n, nRad, u => { const i = Math.round(u * n), e = Math.min(i, n - i); return e === 0 ? 0.0001 : e === 1 ? r * 0.75 : r; });
  // Upper half at m steps from the middle: coil, quarter bend, short rise, loop.
  const upper = (m, p) => {
    const q = radiusAt(S, p), half = nc / 2; if (m <= half) { const a = TAU * m / perTurn; return [q * cos(a), p * m / perTurn, -q * sin(a)]; }
    const y = p * N / 2, k = m - half; if (k <= nb) { const b = PI / 2 * k / nb; return [q - w * w * sin(b) ** 2 / 2 / q, y + w * (1 - cos(b)) + lift * sin(b), -w * sin(b)]; }
    const g = (k - nb) / nl, a = sweepEnd * g, x0 = q - w * w / 2 / q, off = (x0 - R) * (1 - soft(g)), l = R * (1 - 0.1 * soft((g - 0.6) / 0.4)); return [l * cos(a) + off, y + w + lift + 0.45 * R + l * sin(a), -w * (1 - soft(g / 0.37))];
  };
  function set(p, y = 0) {
    const P = [], half = nc / 2 + nh; for (let m = -half; m <= half; m++) { const [a, b, c] = upper(Math.abs(m), p); P.push(m < 0 ? [a, y - b, -c] : [a, y + b, c]); }
    P.forEach((v, i) => path.set(v, 3 * i)); const end = (a, b, k) => a.map((v, i) => v + (v - b[i]) / Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * k * r), z = P.length - 1;
    const all = [end(P[0], P[1], 0.45), end(P[0], P[1], 0.3), ...P, end(P[z], P[z - 1], 0.3), end(P[z], P[z - 1], 0.45)]; s.set(u => all[Math.round(u * n)]);
    let up = -1e9; for (const v of P) up = Math.max(up, v[1]); return up - y;   // from the middle of the spring to the top of the hook
  }
  return { geo: s.geo, set, path };
}

const EXT = { r: 0.0205, R: 0.13, turns: 12, pitch: 0.0414 }, HANG = { r: 0.0075, R: 0.06, turns: 16, pitch: 0.021 };
const DISC = 0.044, PLATE = 0.085;

export function build(params, ctx) {
  const shop = workshop(ctx), { mesh } = shop, object = new THREE.Group(), body = new THREE.Group(); object.add(body);
  const { kind } = params, own = ctx.color(params.color ?? STEEL), main = shop.metal(own, 0.25, true), hook = shop.tint(main, own); let pose, when = [[0, 0], [0, 0.5], [0, 1]], path;

  if (kind === 'compression') {
    const c = ground(384, 14); mesh('spring', c.geo, main, body); path = c.path; pose = (t, load) => c.set(C.free + (C.tight - C.free) * load);
  } else if (kind === 'extension') {
    const c = hooked(EXT, 36, 12); mesh('spring', c.geo, main, body); path = c.path; pose = (t, load) => c.set(EXT.pitch * (1 + 1.35 * load));
  } else if (kind === 'slinky') {
    const N = 40, L = 2, R = 0.16, r = 0.0055, per = 25, n = N * per, S = Math.hypot(TAU * R, L / N), coil = sweep(THREE, n, 5, () => r), mark = sweep(THREE, per, 8, () => r * 1.35), Yc = R + r * 1.4, at = new Float64Array((n + 1) * 3); path = at;
    mesh('spring', coil.geo, main, body); mesh('mark', mark.geo, shop.paint(0xf0483e, 0.35, { emissive: 0.15 }), body);
    const wood = shop.paint(0xb9804a, 0.6), end = [-1, 1].map(s => { const g = new THREE.Group(); body.add(g); mesh('end', [board(0.035, 0.4, 0.4, 0.02, s * 0.0235, 0.2, 0)], wood, g); return g; });   // the left block is the hand that pushes, the right one stands still
    pose = (t, load) => {
      const x = new Float64Array(n + 1); for (let i = 0; i <= n; i++) x[i] = L * (i / n - 0.5 + wave(i / n, t, load));
      for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), q = radiusAt(S, (x[b] - x[a]) / (b - a) * per), w = TAU * i / per; at[3 * i] = x[i]; at[3 * i + 1] = Yc + q * cos(w); at[3 * i + 2] = q * sin(w); }
      const p = i => [at[3 * i], at[3 * i + 1], at[3 * i + 2]]; coil.set(u => p(Math.round(u * n))); const m = 16 * per; mark.set(u => p(m + Math.round(u * per)));
      end[0].position.x = x[0]; end[1].position.x = x[n];
    };
    when = Array.from({ length: 120 }, (_, i) => [i / 120 * EVERY + EVERY, 1]).concat([[0, 0]]);
  } else {
    const ruler = kind === 'ruler', n = ruler ? 4 : params.weights, rod = 0.011, c = hooked(HANG, 24, 9), arm = c.set(HANG.pitch), low = STEP * (n + 1) + (ruler ? 0 : 0.14), ring = 0.0205, stem = 0.085 + n * (DISC + 0.001) + (ruler ? DISC + 0.03 : 0);
    const H = 0.075 + stem + 2 * arm + low + 2 * ring, up = H + rod + HANG.r, parts = stand(H, 0.23, 0.045, rod, ruler ? 0.66 : 0.56); path = c.path;   // the hook rests on the rod
    mesh('stand', parts.iron, shop.paint(0x39424d, 0.45), body); mesh('rod', [...parts.steel, cyl([0, H, 0.04], [0, H, 0.05], 0.02, 20)], shop.metal(0xbfc5cd, 0.24), body); mesh('spring', c.geo, main, body);
    const iron = shop.metal(0x9aa3ad, 0.32), brass = shop.metal(0xd2a04a, 0.26), hang = new THREE.Group(); body.add(hang);   // hang: 0 at the middle of the wire at the foot of the spring
    const eye = []; for (let i = 0; i <= 26; i++) { const a = TAU * i / 26; eye.push([0, HANG.r - 0.016 + 0.0205 * sin(a), 0.0205 * cos(a)]); }
    const y0 = HANG.r - 0.016 - 0.0205, yb = y0 - stem; mesh('hanger', [wireGeo(eye, 0.0045, 8), cyl([0, y0 + 0.002, 0], [0, yb, 0], 0.006, 14), cyl([0, yb - 0.008, 0], [0, yb, 0], PLATE * 0.72, 44), cyl([0, yb - 0.014, 0], [0, yb - 0.008, 0], 0.016, 20)], iron, hang);
    // Slotted weights: a round slab with a slot from the rim to the middle, so it can be slid on from the side.
    const s = new THREE.Shape(), g = 0.0105, k = Math.asin(g / (PLATE - 0.003)), e = 0.003; s.absarc(0, 0, PLATE - e, k, TAU - k, false); s.lineTo(0, -g); s.absarc(0, 0, g, -PI / 2, PI / 2, true); s.lineTo((PLATE - e) * cos(k), g);
    const disc = shop.keep(merge(THREE, [new THREE.ExtrudeGeometry(s, { depth: DISC - 2 * e, bevelThickness: e, bevelSize: e, bevelSegments: 1, curveSegments: 22 })])); disc.rotateX(-PI / 2); disc.translate(0, e, 0);
    const pile = Array.from({ length: n }, () => { const o = new THREE.Mesh(disc, brass); o.name = 'weight'; hang.add(o); return o; }), seat = i => yb + i * (DISC + 0.001);
    const foot = stretch => { const p = HANG.pitch + stretch / HANG.turns; let a = c.set(p); c.set(p, up - a); hang.position.y = up - 2 * a; };
    if (ruler) {
      const below = 0.045, zero = up - 2 * arm - STEP - below, X = 0.235, W = 0.14, tall = 0.46, ink = [];
      for (let i = 0; i <= 42; i++) { const five = i % 5 === 0, ten = i % 10 === 0; ink.push(line(0, ten ? 0.05 : five ? 0.038 : 0.024, -i / 100, ten ? 0.0034 : 0.002)); if (ten) ink.push(...text(i, 0.061, -i / 100 - 0.02, 0.04)); }
      mesh('ruler', [board(W, tall, 0.012, 0.008, X, zero - 0.21, 0)], shop.paint(0xf3d879, 0.55), body); mesh('marks', [inked(ink, 1, X - W / 2 + 0.002, zero, 0.0066)], shop.paint(0x1b1b1b, 0.8, { rim: 0 }), body);
      mesh('ruler post', [cyl([X, 0.03, -0.014], [X, zero + 0.02, -0.014], 0.008, 14), slab(0.07, 0.07, 0.014, 0.02, X, 0.034, -0.014)], shop.metal(0xbfc5cd, 0.24), body);
      const tip = X - W / 2 + 0.012; mesh('pointer', [cyl([0.004, 0, 0.0], [tip - 0.03, 0, 0.0], 0.004, 10), cyl([tip - 0.032, 0, 0], [tip, 0, 0.0115], 0.004, 10, 0.0006), cyl([0, -0.0045, 0], [0, 0.0045, 0], 0.0105, 18)], shop.paint(0xe0392f, 0.4, { emissive: 0.15 }), hang).position.y = -below;
      pose = (t, load) => {
        let on = 0; pile.forEach((o, i) => {
          const u = clamp(load * n - i), y = seat(i); on += soft((u - 0.78) / 0.22);   // appears, slides on, comes down, then its weight goes over to the spring
          o.position.set(-0.2 * (1 - soft((u - 0.2) / 0.45)), y + 0.02 * (1 - soft((u - 0.62) / 0.16)), 0); o.scale.setScalar(Math.max(1e-4, soft(u / 0.22))); o.visible = u > 0;
        });
        foot(STEP * (1 + on));
      };
      when = Array.from({ length: 81 }, (_, i) => [0, i / 80]);
    } else {
      pile.forEach((o, i) => { o.position.y = seat(i); o.rotation.y = i * 2.4 + 0.7; }); const { stretch, period } = bounce(n), size = Math.min(0.13, 0.7 * stretch);
      pose = (t, load) => foot(stretch + size * load * cos(TAU * t / period)); when = [[0, 1], [period / 2, 1]];
    }
  }
  const measure = ([t, load]) => pose(t, load), box = tightBounds(object, i => measure(when[i]), when.map((_, i) => i), 0.001); if (!meta.floats(params)) box.min.y += 0.001;   // stands exactly on the floor
  object.userData.path = path;   // middle line of the wire, for the tests
  pose(0, 0.5);
  return { object, bounds: box, setColor: hook.setColor, setGlow: hook.setGlow, update(t, state) { pose(t, clamp(state?.params?.load ?? 0.5)); }, dispose: shop.dispose };
}
