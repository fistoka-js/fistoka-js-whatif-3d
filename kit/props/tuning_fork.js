// Prop: tuning_fork. A steel two-pronged fork: the prongs swing apart and together (tips most, the foot of the prongs and the stem hardly), alone, on a wooden resonance box,
// and optionally with the air dots of the sound wave going out sideways. Prongs swing along x (the fork stands in the x-y plane); 1 unit = 1 metre; t in seconds.
// Exports: meta, build(params, ctx), SWING (swing per cycle), shape(eta) (bend of a prong, 0 at the root, 1 at the tip), tipOffset(ring, t).
// Sources. Prongs always move in opposite directions, the place where the prongs join is a node, the stem moves very slightly along its length, a sound board (wooden box) makes
//   it louder: Wikipedia "Tuning fork" (read). Bend shape of the first mode of a rod fixed at one end (clamped-free beam): cosh(bx) - cos(bx) - 0.7341 (sinh(bx) - sin(bx)), b = 1.8751 / length: Wikipedia
//   "Euler-Bernoulli beam theory" and standard tables of beam modes (constants 1.8751 and 0.7341 from memory of those tables, NOT re-checked). A prong shortens a little as it bends (kept: the length along the prong stays the same).
// SLOWED AND ENLARGED: the real tips move well under a millimetre, 440 or more times a second; here the tips move 8.5 mm (with waves 8.5, 8.4 and 7.2 mm for low, mid and high), 1.5 times a second, and the stem 0.7 mm.
// With waves: the dots move back and forth along the prong direction on both sides, outward together with the prong beside them; two red dots a side are there to follow; this is a simplified picture (how a real fork's sound spreads in other directions is not drawn, not checked).
// By eye: every size (about 16 cm tall), the stem rise phase and size, the box (7.5 x 8.5 x 19 cm, open at one end; the real length is tied to a quarter wavelength, not checked), colours, wave length, fading ends of the air field.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { detailMap } from './lib/detailMap.js';
import { strap } from './lib/sweep.js';
import { workshop, board } from './lib/labMetal.js';
import { airDots, scatter } from './lib/revolve.js';
import { WAVE } from './sound_wave_speaker.js';

const TAU = Math.PI * 2, G = 0.0135, YA = 0.0535, LP = 0.115, D0 = 0.0085, BX = 0.0038, RISE = 0.0007, UC = 0.7, NSEG = 40;
export const SWING = { freq: WAVE.freq, tip: D0 };
export const FORK_LAM = { low: 0.09, mid: 0.075, high: 0.065 };   // wavelength of the fork's dots (m)
const B = 1.875104, SIG = 0.734096, raw = e => Math.cosh(B * e) - Math.cos(B * e) - SIG * (Math.sinh(B * e) - Math.sin(B * e)), rawD = e => B * (Math.sinh(B * e) + Math.sin(B * e) - SIG * (Math.cosh(B * e) - Math.cos(B * e))), TIP = raw(1);
export const shape = e => raw(e) / TIP;
// Running integral of the squared slope, for the shortening.
const TABLE = (() => { const n = 200, out = [0]; for (let i = 1; i <= n; i++) { const a = (i - 0.5) / n; out.push(out[i - 1] + (rawD(a) / TIP) ** 2 / n); } return out; })();
const slope2 = e => { const f = e * 200, i = Math.min(199, Math.floor(f)); return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * (f - i); };
export const tipOffset = (ring, t, d = D0) => d * ring * Math.sin(TAU * SWING.freq * t);

export const meta = {
  name: 'tuning_fork',
  summary: 'A steel tuning fork whose prongs swing apart and together; alone, on a resonance box, optionally with sound-wave air dots.',
  notes: 'Waves go out left and right. Show them from the side (rotate 0, camera front): at an angle the bands blur. Slowed and enlarged: 1.5 swings a second.',
  tags: ['science', 'sound', 'physics', 'tool'],
  floats: false,
  ownColor: () => '#c4c9d1',
  params: {
    color: { type: 'color', default: null, doc: 'the steel' },
    mount: { type: 'enum', values: ['plain', 'box'], default: 'plain', doc: 'box = on a wooden resonance box' },
    waves: { type: 'bool', default: false, doc: 'air dots going out sideways as a sound wave' },
    pitch: { type: 'enum', values: ['low', 'mid', 'high'], default: 'mid', doc: 'wave length of the dots; fixed' },
  },
  animatable: {
    ring: { min: 0, max: 1, default: 1, doc: '0 silent, 1 full ring (swing and wave strength)' },
  },
};

const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const cap = (u, len) => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, u / len)) ** 2));

export function build(params, ctx) {
  const shop = workshop(ctx), { keep } = shop, { mount, pitch } = params, object = new THREE.Group(), fork = new THREE.Group(); object.add(fork);
  const own = ctx.color(params.color ?? meta.ownColor()), steel = shop.metal(own, 0.22, true), hook = shop.tint(steel, own), base = mount === 'box' ? 0.085 : 0;
  fork.position.y = base;
  const LAM = FORK_LAM[pitch], dTip = params.waves ? Math.min(D0, WAVE.kMax * LAM / TAU) : D0, Lp = LP;
  // The air field: 1.5 wavelengths each side (3 bands in all, kept narrow so the fork stays big in the picture), starting just outside the swing of the tips; 1000 scattered dots a side.
  const L = 1.5 * LAM, XS = 0.036, YC = 0.12, HY = 0.07, HZ = 0.06, SP = Math.cbrt(L * 2 * HY * 2 * HZ / 1000);
  // Prong: from the tip down the straight part (bends), round the quarter of the U to its middle.
  const prong = sgn => {
    const s = strap(THREE, NSEG, 14), m = new THREE.Mesh(keep(s.geo), steel); m.name = 'prong'; fork.add(m);
    const point = (ring, t) => u => {
      const dm = tipOffset(ring, t, dTip), rise = RISE * ring * Math.sin(TAU * SWING.freq * t);
      if (u < UC) { const e = 1 - Math.pow(u / UC, 1.6); return [sgn * (G + dm * shape(e)), YA + rise + Lp * e - dm * dm / (2 * Lp) * slope2(e), 0]; }
      const a = (u - UC) / (1 - UC) * Math.PI / 2; return [sgn * G * Math.cos(a), YA + rise - G * Math.sin(a), 0];
    };
    // Points crowd towards the tip (power 1.6), so the rounded tip gets several rings.
    const half = u => { const k = cap(Lp * Math.pow(u / UC, 1.6), 0.0035); return [0.0052 * k, BX * k]; };
    return { set: (ring, t) => s.set(point(ring, t), half, [0, 0, 1]) };
  };
  const left = prong(-1), right = prong(1), stemS = strap(THREE, 12, 14), stem = new THREE.Mesh(keep(stemS.geo), steel); stem.name = 'stem'; fork.add(stem);
  const stemSet = (ring, t) => { const top = YA - G + RISE * ring * Math.sin(TAU * SWING.freq * t); stemS.set(w => [0, top * Math.pow(w, 1.6), 0], w => { const k = cap(top * Math.pow(w, 1.6), 0.0015), f = 0.0026 * smooth(0.8, 1, w); return [(0.0048 + f) * k, (0.0043 + f) * k]; }, [0, 0, 1]); };

  // Resonance box, open at the +z end.
  if (mount === 'box') {
    const W = 0.075, H = 0.085, L = 0.19, t = 0.007, grain = detailMap(THREE, 64, 256, (i, j) => { const u = i / 64 * TAU, v = j / 256 * TAU, wave = 1.1 * Math.sin(v + 0.6 * Math.sin(u)) + 0.4 * Math.sin(2 * v + 2), s = 0.5 + 0.5 * Math.sin(5 * u + wave), fine = 0.5 + 0.5 * Math.sin(23 * u + 2 * wave + Math.sin(3 * v)), k = 0.92 - 0.12 * s * s + 0.06 * (fine - 0.5); return [k, k * 0.96, k * 0.9, 0.28 * fine]; }, 1);
    for (const x of Object.values(grain)) { keep(x); x.repeat.set(1, 1); } grain.map.colorSpace = THREE.SRGBColorSpace;
    const wood = shop.paint(0xd2a468, 0.45); wood.map = grain.map; wood.normalMap = grain.normalMap;
    const run = g => { g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const end = Math.abs(n.getZ(i)) > 0.7; uv[2 * i] = end ? p.getX(i) * 6 : (p.getX(i) + p.getY(i)) * 6; uv[2 * i + 1] = end ? p.getY(i) * 4 : p.getZ(i) * 4; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
    const parts = [board(t, H, L, 0.003, -(W - t) / 2, H / 2, 0), board(t, H, L, 0.003, (W - t) / 2, H / 2, 0), board(W - 2 * t, t, L, 0.003, 0, H - t / 2, 0), board(W - 2 * t, t, L, 0.003, 0, t / 2, 0), board(W - 2 * t, H - 2 * t, t, 0.003, 0, H / 2, -(L - t) / 2)].map(run);
    parts.forEach((g, i) => { const m = new THREE.Mesh(keep(g), wood); m.name = 'box ' + i; object.add(m); });
  }

  // Air dots on both sides.
  let dots = null, F = [];
  if (params.waves) {
    for (const [i, sgn] of [-1, 1].entries()) {
      for (const [x, y, z] of scatter(11 + i, [XS, XS + L], [YC - HY, YC + HY], [-HZ, HZ], SP)) F.push([sgn, x, y, z, 0, (x - XS) / L]);
      for (let j = 0; j < 2; j++) { const x = XS + (j + 0.5) * LAM / 2; F.push([sgn, x, YC, HZ + 0.01, 1, (x - XS) / L]); }   // two red tracers in front, half a wavelength apart, both before the field starts to fade
    }
    dots = airDots(THREE, F.length); fork.add(dots.mesh); keep(dots.mesh.geometry); keep(dots.material);
  }
  const k = TAU / LAM, X0 = G + BX, rDot = 0.25 * SP;
  const pose = (t, ring) => {
    left.set(ring, t); right.set(ring, t); stemSet(ring, t);
    if (!dots) return;
    for (let i = 0; i < F.length; i++) {
      const [sgn, x, y, z, mark, u] = F[i], ph = TAU * SWING.freq * t - k * (x - X0), s = Math.max(-1, Math.min(1, dTip * k * ring * Math.cos(ph) / WAVE.kMax));
      const r = rDot * smooth(0, 0.05, u) * (1 - smooth(0.55, 1, u)) * (1 + 0.25 * s) * (mark ? 1.8 : 1);
      dots.put(i, sgn * (x + dTip * ring * Math.sin(ph)), y, z, r, s, mark);
    }
    dots.done();
  };
  pose(0, 1);

  const times = Array.from({ length: 25 }, (_, i) => i / 24 / SWING.freq);
  if (dots) fork.remove(dots.mesh);
  const bounds = tightBounds(object, () => { }, [0]); for (const t of times) { pose(t, 1); bounds.union(tightBounds(object, () => { }, [0])); } if (dots) fork.add(dots.mesh);
  if (dots) {
    const M = dots.mesh.instanceMatrix.array, p = new THREE.Vector3(), q = new THREE.Vector3(); fork.updateMatrixWorld(true);
    for (const t of times) { pose(t, 1); for (let i = 0; i < F.length; i++) { const r = M[16 * i] / 2; p.set(M[16 * i + 12], M[16 * i + 13], M[16 * i + 14]).applyMatrix4(fork.matrix); bounds.expandByPoint(q.copy(p).addScalar(r)); bounds.expandByPoint(q.copy(p).addScalar(-r)); } }
  }
  bounds.expandByScalar(0.002); bounds.min.y = 0; pose(0, 1);

  return { object, bounds, setColor: hook.setColor, setGlow: hook.setGlow, update(t, state) { pose(t, state?.params?.ring ?? 1); }, dispose: shop.dispose };
}
