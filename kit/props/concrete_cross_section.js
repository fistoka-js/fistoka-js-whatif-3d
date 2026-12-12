// Prop: concrete_cross_section. A block of Roman concrete sawn open: the cut face (front, +z) is smooth grey-beige mortar
// packed with chunks of rock and brick (the aggregate) and small white lumps of lime (lime clasts); the other faces are
// rough. A crack runs down the cut face; animate "heal" 0..1 to fill it with white calcite (Roman concrete heals itself).
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { fbm, hash } from './lib/noise.js';

export const meta = {
  name: 'concrete_cross_section',
  summary: 'A block of Roman concrete cut open: rock and brick chunks and white lime lumps in grey mortar. "heal" fills a crack.',
  notes: 'Shows the inside on its front face (+z): keep the camera in front. The white lumps are lime clasts. Animate "heal" 0..1: the dark crack fills with white calcite (self-healing concrete). crack false = no crack.',
  tags: ['object', 'building', 'history', 'chemistry'],
  floats: false,
  params: {
    color: { type: 'color', default: '#bdb3a2', doc: 'colour of the mortar (grey-beige by default)' },
    crack: { type: 'bool', default: true, doc: 'show a crack down the cut face' },
  },
  animatable: { heal: { min: 0, max: 1, default: 0, doc: '0 = open dark crack, 1 = crack filled with white calcite' } },
};

const W = 1, H = 0.62, D = 0.6, Z = D / 2;
const ROCK = [0x9a5a3c, 0xb07a4e, 0x8c8780, 0x6f6a64, 0xa4482e, 0xc29a6a];   // tuff, brick and stone pieces

export function build(params, ctx) {
  const rng = ctx.rng, seed = Math.floor(rng() * 1000);
  let cur = ctx.color(params.color);
  // The block: rough on the outside (points pushed about a little), flat on the sawn front face.
  const bg = new THREE.BoxGeometry(W, H, D, 24, 16, 16), bp = bg.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    if (z > Z - 1e-4) continue;
    const k = 0.012 * (fbm(seed, x * 9, y * 9, z * 9, 2) - 0.5) * 2;
    bp.setXYZ(i, x * (1 + k), y + (y > 0 ? k : 0) * 0.5, z * (1 + k));
  }
  bg.computeVertexNormals(); bg.translate(0, H / 2, 0);
  const bc = new Float32Array(bp.count * 3); bg.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  const mortar = new THREE.Color(), c = new THREE.Color();
  const paint = hex => {
    mortar.set(hex);
    for (let i = 0; i < bp.count; i++) {
      const cut = bp.getZ(i) > Z - 1e-4, n = fbm(seed + 3, bp.getX(i) * 14, bp.getY(i) * 14, bp.getZ(i) * 14, 3);
      c.copy(mortar).multiplyScalar(cut ? 1.02 + 0.08 * (n - 0.5) : 0.8 + 0.3 * (n - 0.5)).toArray(bc, i * 3);
    }
    bg.attributes.color.needsUpdate = true;
  };
  paint(cur);
  const blockMat = ctx.mat.solid(0xffffff, { rough: 0.92, rim: 0.12, main: false }); blockMat.vertexColors = true;   // colour in the vertex colours; setColor repaints
  const block = new THREE.Mesh(bg, blockMat);

  // The cut face: rock chunks (jagged) and lime clasts (round, white), laid out so they do not overlap.
  const placed = [], pts = [], cols = [], tmp = new THREE.Color();
  const blob = (x, y, r, sides, jag, color) => {
    tmp.set(color).multiplyScalar(0.9 + 0.2 * rng());
    const a0 = rng() * 6;
    for (let k = 0; k < sides; k++) {
      const a1 = a0 + k / sides * Math.PI * 2, a2 = a0 + (k + 1) / sides * Math.PI * 2;
      const r1 = r * (1 - jag * hash(x * 97 + y * 31 + k)), r2 = r * (1 - jag * hash(x * 97 + y * 31 + (k + 1) % sides));
      pts.push(x, y, 0, x + Math.cos(a1) * r1, y + Math.sin(a1) * r1, 0, x + Math.cos(a2) * r2, y + Math.sin(a2) * r2, 0);
      for (let j = 0; j < 3; j++) cols.push(tmp.r, tmp.g, tmp.b);
    }
  };
  const fits = (x, y, r) => x - r > -W / 2 + 0.02 && x + r < W / 2 - 0.02 && y - r > 0.02 && y + r < H - 0.02 && placed.every(([a, b, q]) => Math.hypot(a - x, b - y) > r + q + 0.012);
  const scatter = (count, rMin, rMax, sides, jag, colorOf) => {
    for (let i = 0, tries = 0; i < count && tries < 3000; tries++) {
      const r = rMin + (rMax - rMin) * rng() * rng(), x = (rng() - 0.5) * W, y = rng() * H;
      if (!fits(x, y, r)) continue;
      placed.push([x, y, r]); blob(x, y, r, sides, jag, colorOf()); i++;
    }
  };
  scatter(34, 0.03, 0.1, 7, 0.45, () => ROCK[Math.floor(rng() * ROCK.length)]);
  scatter(26, 0.012, 0.035, 9, 0.15, () => 0xf6f2e8);
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  fg.computeVertexNormals();
  const faceMat = ctx.mat.solid(0xffffff, { rough: 0.7, rim: 0.1, main: false, }); faceMat.vertexColors = true;
  faceMat.polygonOffset = true; faceMat.polygonOffsetFactor = -2;
  let glow = 0;   // block and face glow in the mortar colour (they are white / vertex-coloured, so the emissive colour is set here)
  const lit = () => { for (const m of [blockMat, faceMat]) { m.emissive.setHex(cur); m.emissiveIntensity = glow * 0.7; } };
  const face = new THREE.Mesh(fg, faceMat); face.position.z = Z + 0.001;

  // The crack: a jagged strip from the top edge down across the face. heal fills it with white calcite from its deep tip up
  // to the surface, piece by piece (a plain dark-to-white fade would pass through the mortar's grey and vanish halfway).
  const crackMat = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4 });
  const cpts = [], N = 14;
  let x = 0.12, y = H;
  const path = [[x, y]];
  for (let i = 1; i <= N; i++) { y -= H * 0.7 / N; x += (rng() - 0.5) * 0.07 - 0.008; path.push([x, y]); }
  for (let i = 0; i < N; i++) {
    const [x0, y0] = path[i], [x1, y1] = path[i + 1], w0 = 0.011 * (1 - i / N) + 0.002, w1 = 0.011 * (1 - (i + 1) / N) + 0.002;
    cpts.push(x0 - w0, y0, 0, x1 - w1, y1, 0, x1 + w1, y1, 0, x0 - w0, y0, 0, x1 + w1, y1, 0, x0 + w0, y0, 0);
  }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cpts, 3));
  const ccol = new Float32Array(N * 18); cg.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
  const crack = new THREE.Mesh(cg, crackMat); crack.position.z = Z + 0.002; crack.visible = params.crack !== false;
  const open = new THREE.Color(0x24201c), calcite = new THREE.Color(0xf4f1ea);
  const setHeal = h => {
    const f = Math.min(1, Math.max(0, h)) * N;                       // how many pieces are filled, counted from the tip
    for (let i = 0; i < N; i++) {
      c.copy(open).lerp(calcite, Math.min(1, Math.max(0, f - (N - 1 - i))));
      for (let j = 0; j < 6; j++) c.toArray(ccol, (i * 6 + j) * 3);
    }
    cg.attributes.color.needsUpdate = true;
  };
  setHeal(params.heal ?? 0);

  const group = new THREE.Group(); group.add(block, face, crack);
  return {
    object: group,
    update(t, state) { setHeal(state.params.heal); },
    setColor(hex) { if (hex !== cur) { cur = hex; paint(hex); if (glow) lit(); } },
    setGlow(v) { if (v !== glow) { glow = v; lit(); } },
    dispose() { [bg, fg, cg].forEach(g => g.dispose()); [blockMat, faceMat, crackMat].forEach(m => m.dispose()); },
  };
}
