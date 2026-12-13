// Prop: flower. A rose, a sunflower or a tulip on its stem, opening from a bud, or a tulip head sliced lengthwise.
// Exports: meta, build(params, ctx). Everything that moves is a pure function of t and bloom. One unit is about 1 cm.
// Sources. Tulip: six petal-like tepals in two rings of three, six stamens in two rings of three with filaments widened at their base, a superior ovary with three chambers and
//   two rows of seeds in each, three-lobed stigma, style short or absent, strap-shaped leaves, often a dark blotch inside at the base: Wikipedia "Tulip". Veins of monocot leaves run in parallel: OpenStax Biology 2e, 30.4.
//   Sunflower: sterile ray florets round a disc of florets placed 137.5 degrees apart, usually 34 and 55 spirals; broad, coarsely toothed, often heart-shaped leaves, rough-hairy stem: Wikipedia "Common sunflower".
//   Floret n sits at n x 137.5 degrees and radius c x sqrt(n): Vogel 1979 in "The Algorithmic Beauty of Plants", ch. 4. Florets open in rings from the edge inwards: eLife 86284.
//   17 to 30 ray florets, 150 or more disc florets, 20 to 30 bracts, reddish florets with brownish to black anthers: Flora of North America "Helianthus annuus" (all read as search extracts but Wikipedia).
//   Rose: pinnate leaves, mostly 5 to 9 leaflets with toothed edges, five sepals, small prickles; in double flowers most stamens have become petals (so none are shown here): Wikipedia "Rose".
//   Hybrid teas have a high centre, outer petals that roll back and about 22 to 36 petals: plant patents USPP36643, USPP14356.
// By eye: all sizes, outlines and colours, the closed buds, the order in which rose petals loosen, their winding and uneven rims, the run of petal veins, 310 disc florets.
// Petals cannot cut each other: each ring lies on its own surface round the axis, one inside the other, and bloom only bends those surfaces. A rose petal winds a little way
//   towards the next surface inside, by less than the step between two petals.

import * as THREE from 'three';
import { smoothstep, hash } from './lib/noise.js';
import { painted, wave } from './lib/quadruped.js';
import { tightBounds } from './lib/arthropod.js';
import { Sheets } from './lib/sheets.js';

export const meta = {
  name: 'flower',
  summary: 'A realistic rose, sunflower or tulip that can open from bud to full flower; or a tulip cut open to show its parts.',
  notes: 'cut shows ovary, ovules, stigma and stamens. The open tulip shows its stamens from above.',
  tags: ['nature', 'plant', 'science'],
  floats: p => !!p.cut,
  floatsNote: 'cut floats; the rest stands on the ground',
  params: {
    color: { type: 'color', default: null, doc: 'petal colour; default is the natural one' },
    kind: { type: 'enum', values: ['rose', 'sunflower', 'tulip'], default: 'rose', doc: 'which flower' },
    cut: { type: 'bool', default: false, doc: 'flower head sliced lengthwise (always a tulip)' },
  },
  ownColor: p => KINDS[p.cut ? 'tulip' : p.kind].color,
  animatable: { bloom: { min: 0, max: 1, default: 1, doc: '0 = closed bud, 1 = fully open' } },
};

const D = Math.PI / 180, TAU = 2 * Math.PI, mix = (a, b, k) => a + (b - a) * k, clamp = k => Math.min(1, Math.max(0, k)), GOLDEN = 137.5 * D;
// nod = how far the head leans to the viewer; up = from the end of the stem to the bottom of the petals.
// way(s, layer, b) = heading of the petal surface at length s (0 = up, 90 = outwards, more = rolled back), from(layer, b) = its start [radius, height].
const KINDS = {
  rose: {
    color: '#c8102e', stem: 12, thick: [0.3, 0.2], nod: 52, up: 0.5,
    from: () => [0.02, 0], cup: (f, b) => (0.14 + 1.45 * (f < 1 ? (1 - f) ** 0.85 : 1 - f)) * mix(0.75, 1, b),
    // loose = how far a petal has opened: the outer ones go first. The heart stays a tight, domed ball; the outer petals (far) lean out and roll back at the rim.
    loose: (f, b) => smoothstep(0, 1, clamp(b * 1.4 - 0.4 * f)), far: f => clamp(1 - f / 0.8) ** 1.8,
    // wall = length at which a heart petal starts to bend over the ones inside it, along domes that lie one in the other; over = how far round it goes, so each rim ends a step further in.
    wall: (q, f) => 1.57 * q + 0.9 + f, over: () => 1.2,
    long(f, k) { const q = this.cup(f, 1); return mix(1.18 * q + 2.5, mix(this.wall(q, f) + q * this.over(f), 4.5, this.far(f)), k); },
    way(s, f, b, q) {
      const k = this.loose(f, b), o = this.far(f), L = this.long(f, 1), lean = mix(-7.5 * q, 66 * o, k), bend = -Math.min(80, Math.max(0, s - this.wall(q, f)) / q / D) * (1 - o);
      const roll = -8 * q * (1 - k) * smoothstep(2.3, 4.4, s) + k * (bend * smoothstep(0.3, 0.8, b) + 60 * o ** 1.3 * smoothstep(0.5 * L, 1.03 * L, s) + 24 * o ** 1.5 * smoothstep(0.82 * L, 1.03 * L, s));
      return Math.max(lean, 90 - s / q / D) + roll;
    },
  },
  tulip: {
    color: '#d7263d', stem: 11, thick: [0.34, 0.3], nod: 16, up: 0.1,
    from: () => [0.02, 0], cup: (f, b) => (1.95 - 0.16 * f) * mix(0.88, 1, b),
    // Shut: the rims bend over until they meet on the axis, the inner ring a little more so that it stays below the outer one.
    way: (s, f, b, q) => Math.max(mix(0, 15, b) - f * 2, 90 - s / q / D) + (mix(-39, 18, b) - (22 + 10 * f) * (1 - smoothstep(0, 0.4, b))) * smoothstep(2.6, 6.2, s),
  },
  sunflower: {
    color: '#f7b500', stem: 16, thick: [0.5, 0.42], nod: 74, up: 1.1,
    from: f => [3 - 0.14 * f, -0.36 + 0.12 * f], cup: () => 1,
    // Shut: the bracts arch over the disc and meet in the middle, with the short rays under them.
    way: (s, f, b) => mix(mix(12, mix(-80 - 12 * f, -42, smoothstep(0, 0.4, b)), smoothstep(0, mix(3.2, 2.2, smoothstep(0, 0.4, b)), s)) - f * 2, (f < 2 ? 104 : 84) - f * 3 + 16 * smoothstep(0.5, 4, s), smoothstep(0, 1, b)),
  },
};
const pointed = (u, k = 0.9, foot = 0.35, full = 0.45) => (foot + (1 - foot) * smoothstep(0, full, u)) * (u > 0.4 ? (1 - ((u - 0.4) / 0.6) ** 2.2) ** k : 1);

// p = (0..1 along the petal, place across it, which petal), flag = (-1..1 across, depth in the flower). The front is the outside.
const PETAL = `
void coat(vec3 p, vec2 flag) {
  bool inside = !gl_FrontFacing; gTurn = 0.35; float v = flag.x, soft = n3(vec3(p.x * 4.0, p.y * 2.5, p.z * 3.1));
  float q = (v * (0.86 + 0.3 * p.x * (1.0 - p.x)) + 0.02 * sin(p.x * 9.0 + p.z)) * FINE, far = smoothstep(0.06, 0.3, p.x);
  float line = 1.0 - smoothstep(0.05, 0.3, abs(fract(q) - 0.5)), seen = 1.0 - smoothstep(0.25, 0.6, fwidth(q)), q2 = q * 2.0 + 0.5, thin = (1.0 - smoothstep(0.05, 0.3, abs(fract(q2) - 0.5))) * (1.0 - smoothstep(0.25, 0.6, fwidth(q2)));
  gT = vec3(0.9 + 0.16 * soft) * (1.0 - far * (DEEP * line * seen + 0.05 * thin)) * mix(1.0, 1.1, smoothstep(0.7, 1.0, abs(v)));
#if KIND == 1
  gTurn = 0.5; gT *= mix(vec3(0.92, 0.8, 0.76), vec3(1.0), smoothstep(0.35, 0.95, p.x)) * mix(vec3(1.0), inside ? vec3(1.95, 1.7, 1.6) : vec3(2.4, 2.0, 1.8), smoothstep(0.08, 0.35, flag.y));      // light that bounces about between the petals
#elif KIND == 2
  gT *= mix(vec3(0.95, 0.66, 0.4), vec3(1.0), smoothstep(0.0, 0.45, p.x)) * (1.0 - 0.16 * (1.0 - smoothstep(0.03, 0.13, abs(abs(v) - 0.3))) * far);
#else
  float b = p.x + 0.035 * n3(vec3(v * 14.0, p.z, 2.0)) + 0.05 * v * v; gT *= 1.0 - 0.12 * (1.0 - smoothstep(0.0, 0.07, abs(v))) * (1.0 - p.x);
  if (inside) { lay(vec3(0.95, 0.74, 0.16), 1.0 - smoothstep(0.235, 0.26, b)); lay(vec3(0.035, 0.015, 0.045), 1.0 - smoothstep(0.19, 0.21, b)); } else lay(vec3(0.75, 0.66, 0.32), 0.6 * (1.0 - smoothstep(0.03, 0.25, b)));
#endif
}`;
// flag.x: 0 stem, 1 leaf with side veins, 2 leaf with parallel veins, 3 sepal or bract, 4 prickle, 5 cut stem. Leaves: p = (length, across, seed), flag.y = -1..1 across.
const GREEN = `
void coat(vec3 p, vec2 flag) {
  float kind = floor(flag.x + 0.5), soft = n3(p * vec3(1.6, 1.6, 1.0)), grain = n3(p * 9.0); vec3 c = TONE; gTurn = 0.25;
  if (kind < 0.5) c = c * (0.85 + 0.3 * soft) * (0.92 + 0.12 * n3(vec3(p.x * 1.5, p.y * 14.0, 1.0)));
  else if (kind < 1.5) {
    float a = abs(p.y), q = (p.x - 0.8 * a) * VEINS, w = fwidth(q), side = (1.0 - smoothstep(0.02, 0.06 + 0.8 * w, abs(fract(q) - 0.5))) * (1.0 - smoothstep(0.2, 0.5, w)), mid = 1.0 - smoothstep(0.02, 0.07, a), net = n3(vec3(p.xy * 11.0, 3.0));
    c *= (0.78 + 0.3 * soft) * (0.9 + 0.16 * net) * (1.0 - 0.2 * (1.0 - smoothstep(0.1, 0.34, abs(fract(q) - 0.5))) * (1.0 - side)); c = mix(c, vec3(0.3, 0.43, 0.15), max(0.3 * side, 0.7 * mid)); if (!gl_FrontFacing) c = mix(c, vec3(0.26, 0.38, 0.19), 0.5);
  } else if (kind < 2.5) { float q = flag.y * 11.0, w = fwidth(q); c = mix(c, vec3(0.2, 0.36, 0.25), 0.5) * (0.85 + 0.25 * soft) * (1.0 - 0.22 * (1.0 - smoothstep(0.05, 0.22, abs(fract(q) - 0.5))) * (1.0 - smoothstep(0.3, 0.7, w))); }
  else if (kind < 3.5) { float q = flag.y * 4.0; c *= (0.85 + 0.35 * soft) * (1.0 - 0.18 * (1.0 - smoothstep(0.05, 0.25, abs(fract(q) - 0.5)))); }
  else if (kind < 4.5) c = mix(c, vec3(0.45, 0.13, 0.08), 0.75);
  else { c = mix(vec3(0.62, 0.74, 0.4), vec3(0.5, 0.64, 0.3), smoothstep(0.3, 0.7, n3(vec3(p.x * 1.2, p.y * 16.0, 4.0)))); }
  lay(c, 1.0);
}`;
// p = (0..1 up the part, place, place), flag.x: 0 ovary skin, 1 stigma, 2 filament, 3 anther, 4 cut wall, 5 chamber, 6 ovule.
const PARTS = `
void coat(vec3 p, vec2 flag) {
  float kind = floor(flag.x + 0.5), grain = n3(p * 23.0), soft = n3(p * 4.0); vec3 c; gTurn = 0.2;
  if (kind < 0.5) c = mix(vec3(0.4, 0.56, 0.2), vec3(0.6, 0.7, 0.36), p.x) * (0.9 + 0.2 * soft);
  else if (kind < 1.5) c = mix(vec3(0.86, 0.78, 0.4), vec3(0.95, 0.9, 0.62), grain);
  else if (kind < 2.5) c = mix(vec3(0.08, 0.04, 0.08), vec3(0.66, 0.62, 0.4), smoothstep(0.1, 0.5, p.x)) * (0.9 + 0.2 * soft);
  else if (kind < 3.5) { c = mix(vec3(0.05, 0.03, 0.07), vec3(0.16, 0.1, 0.16), grain); float slit = 1.0 - smoothstep(0.1, 0.24, abs(sin(p.y))); c = mix(c, vec3(0.8, 0.62, 0.2), max(0.75 * slit, 0.6 * step(0.8, n3(p * vec3(60.0, 9.0, 1.0))))); }
  else if (kind < 4.5) c = vec3(0.72, 0.82, 0.5) * (0.94 + 0.1 * grain);
  else if (kind < 5.5) c = vec3(0.33, 0.47, 0.19) * (0.85 + 0.25 * soft);
  else c = mix(vec3(0.93, 0.92, 0.78), vec3(0.8, 0.82, 0.58), smoothstep(0.5, 1.0, grain) * 0.5);
  lay(c, 1.0);
}`;
// p = (ring of the floret 0..3, 0 centre .. 1 edge of the disc, chance); flag is not used. open is the same sum as in the florets' shape below.
const DISC = `
void coat(vec3 p, vec2 flag) {
  float open = smoothstep(0.0, 0.5, uBloom * 1.5 - 0.05 - 1.5 * (1.0 - p.y)), grain = 0.85 + 0.3 * p.z; gTurn = 0.2;
  vec3 bud = mix(vec3(0.1, 0.13, 0.03), mix(vec3(0.3, 0.33, 0.08), vec3(0.34, 0.2, 0.05), smoothstep(0.2, 0.75, p.y)), smoothstep(0.3, 2.2, p.x)), tube = p.x < 1.0 ? mix(vec3(0.16, 0.05, 0.015), vec3(0.5, 0.2, 0.04), p.x) : p.x < 2.0 ? mix(vec3(0.5, 0.2, 0.04), vec3(0.07, 0.03, 0.02), smoothstep(0.1, 0.5, p.x - 1.0)) : mix(vec3(0.07, 0.03, 0.02), vec3(0.95, 0.62, 0.08), smoothstep(0.1, 0.5, p.x - 2.0));
  lay(mix(bud, tube, open) * grain, 1.0);
}`;

export function build(params, ctx) {
  const cut = !!params.cut, name = cut ? 'tulip' : params.kind || 'rose', K = KINDS[name], N = ['rose', 'sunflower', 'tulip'].indexOf(name) + 1, made = [], keep = x => { made.push(x); return x; };
  const object = new THREE.Group(), group = new THREE.Group(), head = new THREE.Group(); object.add(group); group.add(head);
  const coat = (key, text, rough, uniforms) => { const m = keep(painted(ctx.mat.solid(0xffffff, { rough, rim: 0 }), key, text, uniforms)); m.side = THREE.DoubleSide; return m; };
  const uBloom = { value: 1 }, petalM = coat(`flower-petal-${N}`, `#define KIND ${N}\n#define DEEP ${N === 1 ? '0.035' : '0.11'}\n#define FINE ${['13.0', '6.0', '15.0'][N - 1]}\n${PETAL}`, N === 1 ? 0.8 : 0.62);
  const green = coat(`flower-green-${N}`, `#define TONE vec3(${['0.1, 0.21, 0.06', '0.17, 0.3, 0.06', '0.2, 0.36, 0.14'][N - 1]})\n#define VEINS ${N === 1 ? '3.6' : '1.25'}\n${GREEN}`, 0.7), parts = coat('flower-parts', PARTS, 0.6), disc = N === 2 ? coat('flower-disc', DISC, 0.8, { uBloom }) : null;
  const mesh = (sheets, m, to, label) => { const o = new THREE.Mesh(keep(sheets.geo()), m); o.name = label; o.frustumCulled = false; to.add(o); return o; }, flat = p => { if (cut && p[2] > 0) p[2] = 0; return p; };

  // --- petals, sepals and bracts ---
  const list = [], rnd = i => hash(i * 7.3 + 1.7);
  if (N === 1) {
    for (let i = 0; i < 5; i++) list.push({ green: true, phi: i * 72 * D, f: -0.07, L: 3.3, w: 0.62, shape: pointed, turn: 0.04, grid: [10, 6] });
    // Inner petals start higher up: nobody can see down there.
    const n = 30; for (let i = 0; i < n; i++) { const f = i / (n - 1); list.push({ phi: i * GOLDEN, f, i, gap: 1 / (n - 1), w: mix(2.5, 1.7, f), wrap: true, from: i < 8 ? 0.12 : mix(0.36, 0.72, smoothstep(0.25, 0.6, f)), grid: i < 8 ? [11, 20] : i < 18 ? [6, 20] : [5, 18] }); }
  } else if (N === 2) {
    for (let i = 0; i < 26; i++) list.push({ green: true, phi: i * 360 / 26 * D, f: i % 2, L: 2.2 + 0.4 * rnd(i), w: 0.5, shape: u => pointed(u, 0.9, 0.75, 0.3), turn: 0.04, bud: i % 2 ? 3.8 : 4.5, grid: [6, 4] });      // bud = its length in the closed bud, where that differs from L
    for (let i = 0; i < 30; i++) list.push({ phi: (i + 0.5) * 12 * D, f: 2 + i % 2, L: 3.7 + 0.5 * rnd(i + 40), w: 0.56 + 0.08 * rnd(i + 80), shape: u => pointed(u, 0.8, 0.62, 0.3), turn: 0.09, dip: 0.06, next: 24 * D, bud: 2.4, grid: [9, 4] });      // feet wide enough to touch round the disc
  } else for (let i = 0; i < 6; i++) { const phi = ((i % 2 ? 90 : -90) + Math.floor(i / 2) * 120 + 180) % 360 - 180; if (!cut || Math.sin(phi * D) < 0) list.push({ phi: phi * D, f: i % 2, L: 6.2, w: i % 2 ? 2.0 : 2.1, shape: pointed, most: 1.03, dip: 0.12, next: 120 * D, bud: i % 2 ? 5.8 : 6.2, grid: [18, 14] }); }
  const STEPS = 60, LONG = 6.4, tables = new Map(); for (const p of list) if (!p.wrap && !tables.has(p.f)) tables.set(p.f, new Float64Array((STEPS + 1) * 3));
  const LAYERS = 64, layers = N === 1 ? Array.from({ length: LAYERS + 1 }, (_, i) => { const T = new Float64Array((STEPS + 1) * 3); tables.set(-0.0501 + 1.1 * i / LAYERS, T); return T; }) : [];       // the rose's surfaces from outside to inside
  const curve = b => { for (const [f, T] of tables) {
    const q = K.cup(f, b), [r0, y0] = K.from(f, b), h = LONG / STEPS; let r = r0, y = y0 - (N === 2 ? 0 : q - K.cup(0, b));
    for (let i = 0; i <= STEPS; i++) { const a = K.way(i * h, f, b, q) * D; T[3 * i] = r; T[3 * i + 1] = y; T[3 * i + 2] = a; const m = K.way((i + 0.5) * h, f, b, q) * D; r += h * Math.sin(m); y += h * Math.cos(m); }
  } };
  let bloom = 1;
  // A rose petal (wrap) is a band round the axis with a rounded, slightly uneven upper edge and a small tip; the others narrow towards a point.
  const along0 = (p, k, side) => 1 - (1 - k) ** 1.5, rim = (p, side) => { const l = smoothstep(0.25, 0.7, p.f), e = mix(0.34, 0.12, l); return 1 - e + e * Math.sqrt(Math.max(0, 1 - Math.abs(side) ** mix(2.6, 5, l))) + 0.035 * (1 - l) * Math.exp(-((side / 0.16) ** 2)) + 0.014 * Math.sin(5 * side + 2 * p.i) + 0.007 * Math.sin(8 * side + 3.1 * p.i) + 0.04 * (rnd(p.i) - 0.5) * l; };
  const sideOf = (p, v) => p.wrap ? mix(2 * v - 1, Math.sin((2 * v - 1) * Math.PI / 2), 0.75) : 2 * v - 1, along = (p, k, side) => p.wrap ? p.from + (rim(p, side) - p.from) * (1 - (1 - k) ** 1.3) : N === 1 ? 0.09 + 0.91 * along0(p, k, side) : along0(p, k, side);
  // It climbs inwards from one side edge to the other, by less than the step to the next petal, so from above the rims wind into a spiral and never meet. gap = step between petals.
  const onLayer = (f, x) => { const l = Math.min(LAYERS - 1e-6, Math.max(0, (f + 0.0501) / 1.1 * LAYERS)), j = Math.floor(l), i = Math.floor(x), at = (T, o) => mix(T[3 * i + o], T[3 * i + 3 + o], x - i); return [0, 1].map(o => mix(at(layers[j], o), at(layers[j + 1], o), l - j)); };
  const roseAt = p => (k, v) => {
    const side = sideOf(p, v), u = along(p, k, side), x = Math.min(STEPS - 1e-6, u * K.long(p.f, K.loose(p.f, bloom)) / LONG * STEPS), half = Math.min(2.5, p.w * (p.i < 8 ? 1 : 1 + 0.4 * K.loose(p.f, bloom)) * (0.35 + 0.65 * smoothstep(0, 0.5, u)) / Math.max(0.03, onLayer(p.f, x)[0]));
    const k1 = K.loose(p.f, bloom), wavy = k1 * mix(0.5, 0.04, smoothstep(0.8, 1.2, half)) * smoothstep(0.5, 1, u) * Math.sin(5 * side * half + 2.1 * p.i), [r, y] = onLayer(p.f + p.gap * (mix(0.02, 0.16, k1) * side * half + wavy), x), a = p.phi + side * half;
    return [Math.max(0.02, r) * Math.cos(a), y, Math.max(0.02, r) * Math.sin(a)];
  };
  const petalAt = p => { if (p.wrap) return roseAt(p); const T = tables.get(p.f); return (k, v) => {
    const side = sideOf(p, v), u = along(p, k, side), x = Math.min(STEPS - 1e-6, u * mix(p.bud || p.L, p.L, smoothstep(0, 0.4, bloom)) / LONG * STEPS), i = Math.floor(x), e = x - i, R = Math.max(0.03, mix(T[3 * i], T[3 * i + 3], e)), Y = mix(T[3 * i + 1], T[3 * i + 4], e), a = mix(T[3 * i + 2], T[3 * i + 5], e);
    const half = Math.min(p.most || 2.5, p.w * p.shape(u) / R), phi = p.phi + side * half; let o = -(p.turn || 0) * side * half;
    if (p.dip) o -= p.dip * side * side * smoothstep(0.1, 0.5, bloom) * smoothstep(0, 0.3, u) * (1 - smoothstep(0.3, 0.5, half / p.next));                          // hollow, but only where the next petal of the ring is clear of it
    const at = cut ? Math.min(0, Math.max(-Math.PI, phi)) : phi, r = R + o * Math.cos(a); return [r * Math.cos(at), Y - o * Math.sin(a), r * Math.sin(at)];
  }; };
  const petals = Sheets(THREE), sepals = Sheets(THREE); let some = false;
  list.forEach((p, i) => {
    const at = petalAt(p), info = fn => (k, v) => { const side = sideOf(p, v); return fn(along(p, k, side), side, k); };
    if (p.green) { some = true; sepals.grid(...p.grid, at, info((u, side) => [u * p.L, side * p.w, i, 1, 3, side])); }
    else petals.grid(...p.grid, at, info((u, side, k) => [u, side * p.w, i, p.wrap && k === 1 ? 1.22 : 1, side, N === 1 ? p.f : 0]));       // a rose petal's rim is lighter, as if it had some thickness
  });
  if (N === 1) petals.grid(2, 12, (u, v) => [0.38 * u * Math.cos(v * TAU), 0.05, -0.38 * u * Math.sin(v * TAU)], () => [0.3, 0, 99, 1, 0, 0], true);       // closes the hole between the petals' feet
  curve(1); const calyx = new THREE.Group(); calyx.position.y = K.up; head.add(calyx); mesh(petals, petalM, calyx, 'petals'); if (some) mesh(sepals, green, calyx, 'sepals');

  // --- stem: it bends, and nothing at the floor moves ---
  const long = cut ? 2.2 : K.stem, SEG = 30, P = Array.from({ length: SEG + 1 }, () => new THREE.Vector3()), T = Array.from({ length: SEG + 1 }, () => new THREE.Vector3()), tmp = new THREE.Vector3(), E1 = new THREE.Vector3(), E2 = new THREE.Vector3();
  const bend = t => { let x = 0, y = 0, z = 0; for (let i = 0; i <= SEG; i++) {
    const u = i / SEG, az = cut ? 0 : K.nod * D * smoothstep(0.45, 1, u) + 0.05 * Math.sin(u * 5) + 0.035 * u * wave(t, 3, 1), ax = cut ? 0 : 0.07 * Math.sin(u * 4) + 0.05 * u * wave(t, 2), h = long / SEG;
    P[i].set(x, y, z); T[i].set(Math.sin(ax), Math.cos(ax) * Math.cos(az), Math.cos(ax) * Math.sin(az)); x += h * T[i].x; y += h * T[i].y; z += h * T[i].z;
  } };
  const ring = (u, a, r, up = 0) => { const x = Math.min(SEG - 1e-6, u * SEG), i = Math.floor(x); tmp.lerpVectors(P[i], P[i + 1], x - i); const t = T[i]; E1.set(1, 0, 0).addScaledVector(t, -t.x).normalize(); E2.crossVectors(E1, t); return tmp.addScaledVector(E1, r * Math.cos(a)).addScaledVector(E2, r * Math.sin(a)).addScaledVector(t, up).toArray(); };
  const stem = Sheets(THREE), thick = u => mix(...K.thick, u); bend(0);
  if (cut) stem.grid(6, 40, (u, v) => flat(ring(u, v * TAU, thick(u))), (u, v) => [u * long, Math.cos(v * TAU) * thick(u), 0, 1, Math.sin(v * TAU) > 0.01 ? 5 : 0], true);
  else stem.grid(SEG, 12, (u, v) => ring(u, v * TAU, thick(u)), (u, v) => [u * long, Math.cos(v * TAU) * 0.3, Math.sin(v * TAU) * 0.3], true);
  if (N === 1) for (let i = 0; i < 9; i++) { const u0 = 0.12 + 0.075 * i, a0 = i * GOLDEN, l = 0.42 + 0.14 * rnd(i); stem.grid(3, 6, (u, v) => { const w = 0.16 * (1 - u) ** 1.4, a = v * TAU; return ring(u0, a0 + w * Math.cos(a) / 0.28, 0.2 + l * u, 1.5 * w * Math.sin(a) - 0.16 * u * u); }, u => [u, 0, i, 1, 4], true); }
  const stemMesh = mesh(stem, green, group, 'stem');

  // --- what the petals sit on, and the parts inside ---
  const cup = Sheets(THREE), lathe = (n, m, prof) => cup.grid(n, m, (u, v) => { const [r, y] = prof(u); return flat([r * Math.cos(v * TAU), y, r * Math.sin(v * TAU)]); }, (u, v) => [4 * u, Math.cos(v * TAU), Math.sin(v * TAU), 1, cut && Math.sin(v * TAU) > 0.01 ? 5 : 0], true);
  if (N === 1) lathe(8, 14, u => [0.19 + 0.36 * Math.sin(Math.PI * Math.min(1, u * 1.15) ** 1.2 * 0.8), Math.min(0.54, -0.1 + 0.9 * u)]);      // it stops under the petals
  else if (N === 2) lathe(9, 24, u => [mix(0.4, 2.86, Math.sin(u * Math.PI / 2) ** 0.9), -0.1 + 0.95 * (1 - Math.cos(u * Math.PI / 2))]);
  else lathe(4, 40, u => [mix(thick(1), 0.42, u) * (u > 0.99 ? 0.4 : 1), -0.02 + 0.22 * u]);
  mesh(cup, green, head, 'receptacle');
  let florets = null;
  if (N === 2) {
    const n = 310, far = 2.6, S = florets = Sheets(THREE);
    S.grid(8, 24, (u, v) => { const r = far * (1 - u * 0.999) + 0.1; return [r * Math.cos(v * TAU), 0.42 * (1 - (r / far) ** 2) - 0.02, r * Math.sin(v * TAU)]; }, u => [0, 1 - u, 0.3], true);
    for (let i = 0; i < n; i++) {
      const at = Math.sqrt((i + 0.5) / n), r = far * at, a = i * GOLDEN, tilt = 0.31 * at, c = Math.cos(a), s = Math.sin(a), fat = 0.8 + 0.25 * at;
      S.grid(3, 5, (u, v) => {
        const k = Math.round(u * 3), open = smoothstep(0, 0.5, bloom * 1.5 - 0.05 - 1.5 * (1 - at)), rr = [0.09, mix(0.115, 0.125, open), mix(0.085, 0.05, open), 0][k] * fat, y = [-0.05, mix(0.07, 0.24, open), mix(0.16, 0.4, open), mix(0.21, 0.46, open)][k] * fat;
        const b = v * TAU + a, e = rr * Math.cos(b), g = rr * Math.sin(b), R = r + e * Math.cos(tilt) + y * Math.sin(tilt); return [R * c - g * s, 0.42 * (1 - at * at) + y * Math.cos(tilt) - e * Math.sin(tilt), R * s + g * c];
      }, u => [u * 3, at, rnd(i)], true);
    }
    mesh(florets, disc, calyx, 'disc').position.y = -0.24;
  }
  if (N === 3) {
    const S = Sheets(THREE), H = 2.3, r0 = h => 0.52 * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, h * 1.15))) * (h > 0.82 ? mix(1, 0.5, smoothstep(0.82, 1, h)) : 1), dy = 0.05, lobes = [-30, -150, 90].filter(a => !cut || a < 0);
    const round = (h, a) => r0(h) * (1 + 0.1 * Math.cos(3 * (a + 30 * D)));                                                        // three chambers, so three soft corners
    if (!cut) S.grid(14, 30, (u, v) => { const a = v * TAU, r = round(u, a); return [r * Math.cos(a), dy + H * u, r * Math.sin(a)]; }, (u, v) => [u, Math.cos(v * TAU), Math.sin(v * TAU), 1, 0], true);
    else {
      S.grid(16, 20, (u, v) => { const a = -Math.PI * (1 - v), r = round(u, a); return [r * Math.cos(a), dy + H * u, r * Math.sin(a)]; }, (u, v) => [u, v, 0, 1, 0]);
      const inner = 0.07, wide = h => Math.sqrt(Math.max(0, 1 - Math.abs((h - 0.47) / 0.385) ** 4)), edge = h => inner + (r0(h) - 0.085 - inner) * wide(h);
      const face = (a, b, z, kind) => S.grid(34, z ? 8 : 1, (u, v) => [mix(a(u), b(u), v), dy + H * u, z ? -0.34 * wide(u) * Math.sin(Math.PI * v) ** 0.7 : 0], (u, v) => [u * 3, mix(a(u), b(u), v) * 3, 0, z ? 0.6 + 0.4 * (1 - Math.sin(Math.PI * v)) : 1, kind]);
      face(h => r0(h), edge, 0, 4); face(() => inner, () => -inner, 0, 4); face(h => -edge(h), h => -r0(h), 0, 4); face(edge, () => inner, 1, 5); face(() => -inner, h => -edge(h), 1, 5);   // seen from the front: wall, chamber, middle, chamber, wall
      for (const s of [1, -1]) for (const row of [0, 1]) for (let i = 0; i < 13 - row; i++) {                                           // two rows in each chamber, on the middle column
        const y = dy + H * (0.175 + 0.049 * (i + row / 2)), z = row ? -0.2 : -0.055, half = [0.115, 0.047, 0.075]; S.grid(6, 8, (u, v) => { const a = v * TAU, r = Math.sin(Math.PI * u), x = -Math.cos(Math.PI * u); return [s * (inner + 0.1 + half[0] * x), y + half[1] * r * Math.sin(a) * s + 0.02 * x, z + half[2] * r * Math.cos(a)]; }, (u, v) => [u, v + i, row, row ? 0.72 : 1, 6], true);
      }
    }
    for (const a of lobes) { const c = Math.cos(a * D), s = Math.sin(a * D); S.grid(9, 10, (u, v) => {                                  // the stigma: three lobes bent outwards
      const b = v * TAU, d = -0.06 + 0.56 * u, r = 0.16 * Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 0.9) ** 3 / 1.332)), y = dy + H + 0.04 + 0.16 * Math.sin(u * 2.6) - 0.16 * u * u + r * Math.sin(b) * (1 - 0.45 * Math.max(0, Math.sin(b)) * Math.abs(Math.sin(b))), g = r * Math.cos(b) * 1.15; return flat([d * c - g * s, y, d * s + g * c]);
    }, (u, v) => [u, Math.cos(v * TAU), a, 1, 1], true); }
    for (let i = 0; i < 6; i++) {                                                                                                  // stamens: filament, then anther
      const a = (i * 60 - 30) * D, c = Math.cos(a), s = Math.sin(a), lean = 0.14 + 0.05 * rnd(i), tall = 1.2 + 0.16 * (i % 2); if (cut && s > 0) continue;
      const tube = (n, m, from, len, half, kind) => S.grid(n, m, (u, v) => { const b = v * TAU, [wide, deep] = half(u), h = from + len * u, d = 0.74 + lean * h + deep * Math.sin(b), g = wide * Math.cos(b); return [d * c + g * s, dy + h, d * s - g * c]; }, (u, v) => [u, v * TAU, i, 1, kind], true);
      tube(6, 8, 0.2, tall - 0.15, u => [mix(0.15, 0.05, u ** 0.7), mix(0.09, 0.045, u)], 2); tube(12, 12, tall, 1.25, u => { const k = Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 1) ** 4)); return [0.17 * k, 0.12 * k]; }, 3);
    }
    mesh(S, parts, calyx, 'pistil and stamens');
  }

  // --- leaves, each on its own place up the stem ---
  const leaves = []; const blade = (S, { o, d, n, L, w, shape, droop = 0, fold = 0.2, kind = 1, seed = 0, grid = [12, 4], wavy = 0, teeth = 0 }) => {
    const X = new THREE.Vector3(...d).normalize(), Y = new THREE.Vector3(...n).addScaledVector(X, -X.dot(tmp.set(...n))).normalize(), Z = new THREE.Vector3().crossVectors(X, Y), half = u => w * shape(u) * (1 + (teeth && u < 0.97 ? 0.13 * (u * teeth - Math.floor(u * teeth + 1e-6)) - 0.06 : 0));
    S.grid(...grid, (u, v) => { const s = 1 - 2 * v, h = half(u), x = L * u + (teeth ? 0.25 * h * Math.abs(s) : 0) * (1 - u), z = h * s, y = -droop * L * u * u + fold * Math.abs(z) + wavy * Math.sin(u * 11 + seed + s) * s * s * h; return [o[0] + X.x * x + Y.x * y + Z.x * z, o[1] + X.y * x + Y.y * y + Z.y * z, o[2] + X.z * x + Y.z * y + Z.z * z]; },
      (u, v) => [L * u, half(u) * (1 - 2 * v), seed, 1, kind, 1 - 2 * v]);
  };
  const oval = u => Math.sin(Math.PI * Math.min(1, 0.03 + 0.97 * u) ** 0.8) ** 0.75, heart = u => (u < 0.2 ? 0.45 + 0.55 * Math.sin(u / 0.2 * Math.PI / 2) : (1 - ((u - 0.2) / 0.8) ** 1.5) ** 0.95);
  const stalk = (S, pts, a, b) => { const C = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), t = new THREE.Vector3(), e = new THREE.Vector3(), g = new THREE.Vector3(), q = new THREE.Vector3(); S.grid(8, 7, (u, v) => { C.getPoint(u, q); C.getTangent(u, t); e.set(0, 0, 1).addScaledVector(t, -t.z).normalize(); g.crossVectors(e, t); const r = mix(a, b, u); return q.addScaledVector(e, r * Math.cos(v * TAU)).addScaledVector(g, r * Math.sin(v * TAU)).toArray(); }, (u, v) => [u * 3, v, 1, 1, 0], true); };
  const leafOn = (u, a, fill) => { const S = Sheets(THREE), g = new THREE.Group(); fill(S); g.rotation.order = 'YXZ'; mesh(S, green, g, 'leaf'); group.add(g); leaves.push({ g, u, a, i: leaves.length }); };
  if (!cut && N === 1) for (const [u, a] of [[0.3, 25], [0.5, 170], [0.68, -60]]) leafOn(u, a, S => {
    const k = 1.15 - 0.4 * u; stalk(S, [[0, 0, 0], [1.2 * k, 0.75 * k, 0], [2.6 * k, 1.15 * k, 0], [3.5 * k, 1.2 * k, 0]], 0.09, 0.045);
    const one = (x, y, dir, size, seed) => blade(S, { o: [x * k, y * k, 0], d: dir, n: [-0.2, 1, 0], L: size * k, w: size * 0.36 * k, shape: oval, droop: 0.14, fold: 0.22, seed, grid: [39, 4], teeth: 13 });
    one(3.45, 1.2, [1, -0.12, 0], 2.5, 1); for (const s of [1, -1]) { one(2.65, 1.16, [0.5, 0.02, s], 2.1, 2 + s); one(1.35, 0.82, [0.45, 0.1, s], 1.8, 5 + s); }
  });
  if (!cut && N === 2) for (const [u, a, k] of [[0.2, 10, 1.1], [0.36, 175, 1.05], [0.54, -35, 0.9]]) leafOn(u, a, S => {
    stalk(S, [[0.2, 0, 0], [1.1 * k, 0.7 * k, 0], [2.1 * k, 1.05 * k, 0]], 0.17, 0.1); blade(S, { o: [1.95 * k, 1.04 * k, 0], d: [1, 0.05, 0], n: [0, 1, 0], L: 5.4 * k, w: 2.15 * k, shape: heart, droop: 0.28, fold: 0.16, seed: u * 9, grid: [42, 8], teeth: 14, wavy: 0.07 });
  });
  if (!cut && N === 3) for (const [a, L, lean] of [[15, 8.4, 0.34], [165, 7.2, 0.45], [-80, 5.6, 0.3]]) leafOn(0, a, S => {
    S.grid(20, 8, (u, v) => { const s = 1 - 2 * v, w = 1.15 * L / 8 * (0.34 + 0.66 * smoothstep(0, 0.4, u)) * (1 - smoothstep(0.35, 1, u) ** 1.6) ** 0.8, q = u * u, x = 0.28 + L * lean * u ** 1.9 + 0.1 * L * q * q, z = w * s, f = mix(0.75, 0.22, u) * Math.abs(z) + 0.05 * Math.sin(u * 8 + a) * s; return [x - f * (1 - 0.5 * u), L * (u - 0.2 * u ** 3) + f * 0.6 * u, z]; }, (u, v) => [L * u, 1 - 2 * v, a, 1, 2, 1 - 2 * v]);
  });

  const UP = new THREE.Vector3(0, 1, 0), spot = new THREE.Vector3(), open = b => { bloom = b; uBloom.value = b; curve(b); petals.move(); if (some) sepals.move(); if (florets) florets.move(); };
  let was = -1;
  const pose = (t, b) => {
    if (b !== was) { open(b); was = b; }                                      // only saves work: the shape depends on b alone
    bend(t); if (!cut) stem.move(); head.position.copy(P[SEG]); head.quaternion.setFromUnitVectors(UP, T[SEG]);
    for (const { g, u, a, i } of leaves) { spot.fromArray(ring(u, 0, 0)); g.position.copy(spot); g.rotation.set(u > 0 ? 0.65 * Math.cos(a * D) : 0, -a * D + 0.03 * wave(t, 2, i), u > 0 ? 0.05 * wave(t, 3, i * 2) : 0); }
  };
  const setColor = hex => { petalM.color.setHex(hex); petalM.userData.rimColor.value.setHex(hex).lerp(new THREE.Color(0xffffff), 0.6); };
  setColor(ctx.color(params.color || K.color)); if (!cut) group.rotation.y = -0.3;
  // The box holds every bloom at every moment of the sway.
  const all = []; for (let b = 0; b <= 10; b++) for (let i = 0; i < (cut ? 1 : 12); i++) all.push([i + (b % 2) / 2, b / 10]);
  const bounds = tightBounds(object, i => pose(...(all[i] || [0, 1])), all.map((_, i) => i), 0.05); if (!cut) bounds.min.y += 0.05; pose(0, 1);
  return {
    object, bounds, setColor,
    update(t, state) { pose(t, clamp(state?.params?.bloom ?? params.bloom ?? 1)); },
    setGlow(v) { ctx.mat.setGlow(group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
