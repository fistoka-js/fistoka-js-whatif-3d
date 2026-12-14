// Prop: sound_wave_speaker. A loudspeaker (box with woofer and tweeter, bare driver, or a driver cut in half) whose cone pushes air: a field of air dots in front of it
// bunches and thins as a travelling longitudinal wave. Axis of the speaker = +x (the sound goes right); 1 unit = 1 metre; t in seconds.
// Exports: meta, build(params, ctx), WAVE, amp(pitch), push(pitch, volume, t, x) (displacement of the air at rest place x, also the cone at x = WAVE.xr), field(pitch) (the dots), spacing(pitch), dotR(pitch), FIXED (outlines of the parts that never move).
// Sources. Parts and how they join: Wikipedia "Loudspeaker" (cone with dust cap; surround from cone edge to the frame (basket); spider from the voice coil to the frame, giving most
//   of the restoring force; voice coil in a narrow gap of the magnet, one pole is the outer ring, the other the centre pole piece; yoke = back plate with pole piece; the magnet gives the field).
//   Former = the tube the coil is wound on, top plate = the front plate of the gap: not in that article, taken from the common description (not checked on a second source).
// Waves: a sound wave is air moving back and forth along the direction of travel, crowded where it moves with the wave and thin where against (physics: displacement
//   xi = A sin(w t - k x), crowding = -d xi / dx); spacing of the pattern = wavelength.
// SLOWED AND ENLARGED: the real cone moves under a millimetre, 20 to 20 000 times a second; here it moves up to 12 mm, 1.5 times a second, and the wave goes 0.13 to 0.23 m/s. The dots are scattered at random (seeded), the most crowded place is up to 3.3 times as dense as air at rest and 5.7 times as dense as the thinnest (high pitch; mid 5.4, low 3.0); colour and size follow the crowding.
// By eye: all sizes (a 6.5-inch woofer, a 1-inch dome tweeter, cabinet), colours, the spider and surround flex, tweeter drawn still, number of coil turns, wave length, the fading ends of the air field.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { detailMap } from './lib/detailMap.js';
import { strap } from './lib/sweep.js';
import { workshop, slab } from './lib/labMetal.js';
import { revolve, shell, rect, ccw, airDots, scatter } from './lib/revolve.js';

const TAU = Math.PI * 2;
// bands = wavelengths drawn; half = half height and half depth of the field; kMax = biggest (push x wavenumber): below 1 so that neighbours keep their order, 0.7 = densest 1 / (1 - 0.7) = 3.3 times the density at rest, thinnest 1 / (1 + 0.7) = 0.59 times.
export const WAVE = { freq: 1.5, lambda: { low: 0.15, mid: 0.11, high: 0.085 }, bands: 3, xs: 0.016, xr: -0.018, half: [0.095, 0.08], kMax: 0.7, aMax: 0.012, count: 1800 };
// Biggest push (m): 12 mm, less when a short wave would need more than kMax.
export const amp = pitch => Math.min(WAVE.aMax, WAVE.kMax * WAVE.lambda[pitch] / TAU);
export const push = (pitch, volume, t, x) => amp(pitch) * volume * Math.sin(TAU * WAVE.freq * t - TAU / WAVE.lambda[pitch] * (x - WAVE.xr));
// Spacing of the scattered dots, and their radius.
export const spacing = pitch => Math.cbrt(WAVE.bands * WAVE.lambda[pitch] * 4 * WAVE.half[0] * WAVE.half[1] / WAVE.count);
export const dotR = pitch => 0.2 * spacing(pitch);
// Rest places of the dots: [x, y, z, mark, u] relative to the driver axis at its front plane (u 0 at the cone end, 1 at the far end); mark 1 = the five tracer dots, in front of the field.
export function field(pitch) {
  const lam = WAVE.lambda[pitch], L = WAVE.bands * lam, [hy, hz] = WAVE.half, u = x => (x - WAVE.xs) / L;
  const out = scatter(7, [WAVE.xs, WAVE.xs + L], [-hy, hy], [-hz, hz], spacing(pitch)).map(([x, y, z]) => [x, y, z, 0, u(x)]);
  for (let j = 0; j < 5; j++) { const x = WAVE.xs + (j + 0.5) * lam / 2; out.push([x, 0, hz + 0.012, 1, u(x)]); }
  return out;
}

export const meta = {
  name: 'sound_wave_speaker',
  summary: 'A loudspeaker whose cone pushes air dots into a travelling sound wave: box, bare driver or cut-open driver.',
  notes: 'Faces right. Show the waves from the side (rotate 0, camera front): at an angle the bands blur. Slowed and enlarged: 1.5 swings a second. Dots only move back and forth, the wave travels. cutaway shows cone, coil and magnet.',
  tags: ['science', 'sound', 'physics', 'machine'],
  floats: false,
  ownColor: p => ((p.kind ?? 'box') === 'box' ? ((p.finish ?? 'wood') === 'wood' ? '#a2622f' : '#1b1c20') : '#c9b78f'),
  params: {
    color: { type: 'color', default: null, doc: 'cabinet (box) or cone (driver, cutaway)' },
    kind: { type: 'enum', values: ['box', 'driver', 'cutaway'], default: 'box', doc: 'cutaway = driver cut in half' },
    finish: { type: 'enum', values: ['wood', 'black'], default: 'wood', doc: 'box only' },
    waves: { type: 'bool', default: true, doc: 'air dots in front of the cone' },
    pitch: { type: 'enum', values: ['low', 'mid', 'high'], default: 'mid', doc: 'wavelength; fixed (cannot be animated)' },
    tracers: { type: 'bool', default: true, doc: 'a few red dots to follow' },
  },
  animatable: {
    volume: { min: 0, max: 1, default: 1, doc: 'cone stroke and wave strength' },
  },
};

// All lengths in metres; a = along the axis from the front of the driver, r = from the axis.
const D = { cone: [0.014, 0.0555], flat: -0.034, edge: -0.0026, roll: 0.007, spider: -0.0458 };
// The parts that never move, as outlines (a, r): the tests check that nothing moving enters them.
export const FIXED = {
  gasket: rect(-0.0021, 0, 0.069, 0.0845), flange: rect(-0.0052, -0.0031, 0.069, 0.0845), collar: rect(-0.064, -0.0455, 0.0505, 0.055), 'top plate': rect(-0.068, -0.064, 0.0165, 0.055),
  magnet: rect(-0.104, -0.068, 0.0215, 0.055), yoke: [[-0.11, 0], [-0.11, 0.055], [-0.104, 0.055], [-0.104, 0.0115], [-0.064, 0.0115], [-0.064, 0]],   // its middle, the pole piece, ends level with the top plate
};
const hash = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

export function build(params, ctx) {
  const shop = workshop(ctx), { keep } = shop, { kind, finish, pitch } = params, object = new THREE.Group(), cut = kind === 'cutaway', box = kind === 'box';
  const own = ctx.color(params.color ?? meta.ownColor(params)), nPhi = cut ? 18 : 44;
  const rig = new THREE.Group(), cone = new THREE.Group(); rig.add(cone); object.add(rig);
  const paint = (c, rough, o) => shop.paint(c, rough, o);

  // Main material: the cabinet (box) or the cone.
  let main;
  if (box) {
    main = paint(own, finish === 'wood' ? 0.42 : 0.5, { main: true });
    if (finish === 'wood') {
      const grain = detailMap(THREE, 64, 256, (i, j) => { const u = i / 64 * TAU, v = j / 256 * TAU, wave = 1.3 * Math.sin(v + 0.6 * Math.sin(u)) + 0.5 * Math.sin(2 * v + 2), s = 0.5 + 0.5 * Math.sin(5 * u + wave), fine = 0.5 + 0.5 * Math.sin(23 * u + 2 * wave + Math.sin(3 * v)), k = 0.9 - 0.16 * s * s + 0.08 * (fine - 0.5) - 0.05 * Math.sin(2 * u + wave); return [k, k * 0.97, k * 0.94, 0.3 * fine]; }, 1);
      for (const t of Object.values(grain)) { keep(t); t.repeat.set(2, 1); } grain.map.colorSpace = THREE.SRGBColorSpace; main.map = grain.map; main.normalMap = grain.normalMap;
    } else {
      const vinyl = detailMap(THREE, 128, 128, (i, j) => { const h = hash(i, j), g = hash(i >> 1, j >> 1); return [0.94 + 0.06 * g, 0.94 + 0.06 * g, 0.94 + 0.06 * g, 0.7 * h]; }, 1);
      for (const t of Object.values(vinyl)) { keep(t); t.repeat.set(8, 8); } main.normalMap = vinyl.normalMap;
    }
  } else main = paint(own, 0.8, { main: true });
  const hook = shop.tint(main, own);
  const rubber = paint(0x151617, 0.78), steel = shop.metal(0xb9bec6, 0.3), iron = shop.metal(0x3b3e44, 0.38), ferrite = paint(0x2a2a2d, 0.85), copper = shop.metal(0xb8683a, 0.32), cloth = paint(0xa8854f, 0.92), amber = paint(0xd39a2e, 0.5), cap = paint(0xdcd2bd, 0.75);
  const coneMat = box ? paint(finish === 'black' ? 0x5d6068 : 0x34373d, 0.8) : main;

  // One turned part. loop: (s) => [[a, r]]; moving parts are called again every frame.
  const live = [];
  function part(name, loop, mat, parent, dynamic) {
    const r = revolve(THREE, { nPhi, half: cut }); r.set(ccw(loop(0))); keep(r.geo); const m = new THREE.Mesh(r.geo, mat); m.name = name; parent.add(m);
    if (dynamic) live.push(s => r.set(ccw(loop(s)))); return m;
  }

  // Front of the driver (seen in every kind).
  const roll = Array.from({ length: 10 }, (_, i) => { const u = i / 9, q = Math.PI * (1 - u); return { a: D.edge + D.roll * Math.sin(q), r: D.cone[1] + D.roll * (1 + Math.cos(q)), u }; });
  const conePts = Array.from({ length: 10 }, (_, i) => { const u = i / 9; return [D.flat + (D.edge - D.flat) * Math.pow(u, 1.5), D.cone[0] + (D.cone[1] - D.cone[0]) * u]; });
  const baseA = D.flat + (D.edge - D.flat) * Math.pow((0.018 - D.cone[0]) / (D.cone[1] - D.cone[0]), 1.5) + 0.0006;
  part('cone', () => shell(conePts, 0.0012), coneMat, cone);
  part('dust cap', () => shell(Array.from({ length: 7 }, (_, i) => { const q = Math.PI / 2 * (1 - i / 6); return [baseA + 0.0062 * Math.cos(q), 0.0185 * Math.sin(q)]; }), 0.0008), box ? coneMat : cap, cone);
  // The surround follows the cone at its inner edge and stays put at the outer lip.
  part('surround', s => shell([...roll.map(p => [p.a + s * Math.pow(1 - p.u, 1.5), p.r]), [D.edge, 0.0735], [D.edge, 0.0775]], 0.001), rubber, rig, true);
  part('gasket', () => FIXED.gasket, rubber, rig);

  // Driver parts that show from the side or when cut.
  const spokes = [];
  if (!box) {
    part('flange', () => FIXED.flange, iron, rig);
    part('collar', () => FIXED.collar, iron, rig);
    part('top plate', () => FIXED['top plate'], steel, rig);
    part('magnet', () => FIXED.magnet, ferrite, rig);
    part('yoke', () => FIXED.yoke, steel, rig);
    for (let k = 0; k < 6; k++) {
      const f = (30 + 60 * k) * Math.PI / 180; if (cut && Math.sin(f) > 0) continue;
      const s = strap(THREE, 10, 8), g = new THREE.Mesh(keep(s.geo), iron); g.name = 'spoke';
      s.set(u => { const e = u * u * (3 - 2 * u), r = 0.0725 - 0.0195 * e; return [-0.0042 - 0.0458 * u, r * Math.cos(f), r * Math.sin(f)]; }, () => [0.005, 0.001], [0, -Math.sin(f), Math.cos(f)]); rig.add(g);
    }
    // Screws on the gasket.
    for (let k = 0; k < 6; k++) {
      const f = (30 + 60 * k) * Math.PI / 180; if (cut && Math.sin(f) > 0) continue;
      const g = keep(new THREE.SphereGeometry(0.0034, 8, 3, 0, TAU, 0, Math.PI / 2)); g.rotateZ(-Math.PI / 2); g.translate(0, 0.0807 * Math.cos(f), 0.0807 * Math.sin(f));
      const m = new THREE.Mesh(g, steel); m.name = 'screw'; rig.add(m);
    }
  }
  if (cut) {
    part('former', () => rect(-0.084, -0.0315, 0.0125, 0.0137), amber, cone);
    part('coil', () => {
      const lo = -0.080, hi = -0.052, turns = 5, p = (hi - lo) / turns, outer = [];   // centred on the gap and long enough to fill it at the full 12 mm stroke
      for (let k = 0; k < turns; k++) { const c = lo + p * (k + 0.5); outer.push([c - p * 0.42, 0.0144], [c - p * 0.2, 0.0151], [c + p * 0.2, 0.0151], [c + p * 0.42, 0.0144]); }
      return [[lo, 0.0137], [hi, 0.0137], ...outer.reverse()];
    }, copper, cone);
    part('spider', s => shell(Array.from({ length: 22 }, (_, i) => { const w = i / 21; return [D.spider + 0.0015 * Math.sin(TAU * 3 * w) + s * Math.pow(1 - w, 1.3), 0.0135 + 0.039 * w]; }), 0.0006), cloth, rig, true);
  }

  // Cabinet or stand.
  if (box) {
    const W = 0.24, H = 0.44, Dp = 0.25, FR = 0.065, b = 0.004, YC = 0.2, YT = 0.365, PORT = 0.075, rr = 0.014;
    const outline = () => { const s = new THREE.Shape(), x = W / 2 - b, y0 = b, y1 = H - b; s.moveTo(-x + rr, y0); s.lineTo(x - rr, y0); s.absarc(x - rr, y0 + rr, rr, -Math.PI / 2, 0); s.lineTo(x, y1 - rr); s.absarc(x - rr, y1 - rr, rr, 0, Math.PI / 2); s.lineTo(-x + rr, y1); s.absarc(-x + rr, y1 - rr, rr, Math.PI / 2, Math.PI); s.lineTo(-x, y0 + rr); s.absarc(-x + rr, y0 + rr, rr, Math.PI, 1.5 * Math.PI); return s; };
    const hole = (sh, y, r) => { const h = new THREE.Path(); h.absarc(0, y, r, 0, TAU, true); sh.holes.push(h); };
    const fit = (g, back) => {
      g.rotateY(Math.PI / 2); g.translate(back, 0, 0); g.computeVertexNormals(); const p = g.attributes.position, nn = g.attributes.normal, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)); const u = ay > 0.7 ? p.getZ(i) * 3 + p.getX(i) * 0.4 : p.getZ(i) * 3 + p.getX(i) * 0.4 + p.getY(i) * 0.2, v = ay > 0.7 ? p.getX(i) * 3 : p.getY(i) * 3 + (ax > 0.7 ? 0 : 0); uv[2 * i] = u; uv[2 * i + 1] = v; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
    };
    const o1 = outline(); hole(o1, YC, 0.07); hole(o1, PORT, 0.0215);   // the bevel of the extrusion narrows a hole to about 0.0175 in the middle
    const slabG = fit(new THREE.ExtrudeGeometry(o1, { depth: FR - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 10 }), -FR + b);
    const bodyG = fit(new THREE.ExtrudeGeometry(outline(), { depth: Dp - FR - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 10 }), -Dp + b);
    const cab = new THREE.Mesh(keep(slabG), main); cab.name = 'cabinet'; const back = new THREE.Mesh(keep(bodyG), main); back.name = 'cabinet back'; object.add(cab, back);
    // x of the slab: extrude runs z from -b to depth + b, so after the turn the front face is at x = -FR + b + (FR - 2b) + b = 0.
    const dark = keep(new THREE.CircleGeometry(0.0175, 24)); dark.rotateY(Math.PI / 2); dark.translate(-FR + 0.002, PORT, 0);
    const hollow = new THREE.Mesh(dark, keep(new THREE.MeshBasicMaterial({ color: 0x050505 }))); hollow.name = 'port inside'; object.add(hollow);
    const lr = revolve(THREE, { nPhi: 28 }); lr.set(ccw([[-0.002, 0.0165], [0.004, 0.0165], [0.0045, 0.0185], [0.0045, 0.0215], [0.0036, 0.0236], [-0.002, 0.0236]]));
    const lining = revolve(THREE, { nPhi: 24 }); lining.set(shell([[-FR + 0.004, 0.0166], [0.0005, 0.0166]], 0.001));
    const tubeM = new THREE.Mesh(keep(lining.geo), paint(0x0c0c0d, 0.9)); tubeM.name = 'port tube'; tubeM.position.set(0, PORT, 0); object.add(tubeM);
    const lip = new THREE.Mesh(keep(lr.geo), iron); lip.name = 'port lip'; lip.position.set(0, PORT, 0); object.add(lip);
    const tw = new THREE.Group(); tw.position.set(0, YT, 0); object.add(tw);
    const plate = revolve(THREE, { nPhi: 36 }); plate.set(ccw([[-0.002, 0], [-0.002, 0.03], [0.0032, 0.03], [0.0042, 0.0285], [0.0042, 0.0175], [0.0034, 0.0148], [0.0034, 0.0132], [0.0022, 0.0125], [0.0022, 0]])); const pm = new THREE.Mesh(keep(plate.geo), iron); pm.name = 'tweeter plate'; tw.add(pm);
    const dome = revolve(THREE, { nPhi: 36 }); dome.set(ccw(shell(Array.from({ length: 7 }, (_, i) => { const q = Math.PI / 2 * (1 - i / 6); return [0.0022 + 0.0075 * Math.cos(q), 0.0128 * Math.sin(q)]; }), 0.0006))); const dm = new THREE.Mesh(keep(dome.geo), paint(0x6a5a48, 0.8)); dm.name = 'tweeter dome'; tw.add(dm);
    rig.position.set(0.0052, YC, 0);
  } else {
    const yc = 0.012 + 0.0845; rig.position.set(0, yc, 0);
    const foot = shop.paint(0x2a2d33, 0.5); const base = new THREE.Mesh(keep(slab(0.13, 0.17, 0.012, 0.004, -0.045, 0, 0)), foot); base.name = 'stand'; object.add(base);
    const saddle = (R, x0, x1, w) => { const s = new THREE.Shape(), n = 16; s.moveTo(-w, 0.012 - 0.001); s.lineTo(w, 0.012 - 0.001); for (let i = 0; i <= n; i++) { const z = w - 2 * w * i / n; s.lineTo(z, yc - Math.sqrt(R * R - z * z)); } const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x0, 0, 0); return g; };
    const sad = new THREE.Mesh(keep(saddle(0.0845, -0.0132, -0.0022, 0.075)), foot); sad.name = 'stand'; object.add(sad);
    const sad2 = new THREE.Mesh(keep(saddle(0.055, -0.096, -0.076, 0.054)), foot); sad2.name = 'stand'; object.add(sad2);
  }

  // Air dots.
  const F = field(pitch), dots = airDots(THREE, F.length), k = TAU / WAVE.lambda[pitch], A = amp(pitch);
  dots.mesh.visible = params.waves; rig.add(dots.mesh); keep(dots.mesh.geometry); keep(dots.material);
  const place = (t, vol) => {
    for (let i = 0; i < F.length; i++) {
      const [x, y, z, mark, u] = F[i], ph = TAU * WAVE.freq * t - k * (x - WAVE.xr), s = Math.max(-1, Math.min(1, A * k * vol * Math.cos(ph) / WAVE.kMax));
      // Grows from nothing at the cone, fades away softly at the far end; crowded dots a little bigger, thin ones smaller.
      const r = dotR(pitch) * smooth(0, 0.05, u) * (1 - smooth(0.55, 1, u)) * (1 + 0.25 * s) * (mark ? (params.tracers ? 1.8 : 0) : 1);
      dots.put(i, x + A * vol * Math.sin(ph), y, z, r, s, mark);
    }
    dots.done();
  };
  const pose = (t, vol) => {
    const s = amp(pitch) * vol * Math.sin(TAU * WAVE.freq * t); cone.position.x = s; for (const f of live) f(s); if (params.waves) place(t, vol);
  };
  pose(0, 1);

  // Size box: every moving part over one period at full volume, plus every dot.
  const times = Array.from({ length: 25 }, (_, i) => i / 24 / WAVE.freq);
  rig.remove(dots.mesh); const bounds = tightBounds(object, () => { }, [0]); for (const t of times) { pose(t, 1); const b = tightBounds(object, () => { }, [0]); bounds.union(b); } rig.add(dots.mesh);
  if (params.waves) {
    const M = dots.mesh.instanceMatrix.array, p = new THREE.Vector3(), q = new THREE.Vector3();
    rig.updateMatrixWorld(true);
    for (const t of times) { pose(t, 1); for (let i = 0; i < F.length; i++) { const r = M[16 * i] / 2; p.set(M[16 * i + 12], M[16 * i + 13], M[16 * i + 14]).applyMatrix4(rig.matrix); bounds.expandByPoint(q.copy(p).addScalar(r)); bounds.expandByPoint(q.copy(p).addScalar(-r)); } }
  }
  bounds.expandByScalar(0.002); bounds.min.y = 0; pose(0, 1);

  return {
    object, bounds, setColor: hook.setColor, setGlow: hook.setGlow,
    update(t, state) { const P = state?.params || {}; pose(t, P.volume ?? 1); },
    dispose: shop.dispose,
  };
}
