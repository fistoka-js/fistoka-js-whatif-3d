// Prop: ice_glaze. A thin, shiny, clear ice film lying on a surface (a road, a paving slab or a leaf). It is a flat sheet, not a block.
// Animate "freeze" 0..1: clear patches appear, grow and join into one glassy sheet that gets thicker and whiter; with "melt" 0..1 the ice
// thins, opens into holes and is gone, leaving the surface under a dark glossy wet sheen with a few beads of water.
// Exports: meta, build(params, ctx). The film is one plane with a small colour texture and a bump texture that are repainted when freeze or melt change (a pure
// function of the two numbers, no clock). By eye: all sizes, colours, patch shapes, the thickness look; it is a picture of freezing and thawing, not a heat model.

import * as THREE from 'three';
import { fbm, ridged, smoothstep as ss, hash } from './lib/noise.js';

const KINDS = {
  road: { w: 3, d: 2.2, h: 0.1, doc: 'dark asphalt with a worn lane line' },
  slab: { w: 2.4, d: 2.4, h: 0.14, doc: 'grey concrete paving slab with joints and a hairline crack' },
  leaf: { w: 3, d: 1.8, h: 0.04, doc: 'green leaf with veins and a stem' },
};

export const meta = {
  name: 'ice_glaze',
  summary: 'Thin shiny ice film on a road, slab or leaf: freeze 0..1 grows it, melt 0..1 turns it into wet sheen.',
  notes: 'A flat sheet of ice lying on a surface (black ice, frost on a leaf, glazed pavement), not a block (use ice_cube) and not hanging icicles. "freeze" 0 = bare surface, 1 = fully glazed and thick. "melt" 0 = no melting, 1 = all ice gone, only the dark wet sheen with water beads left where the ice was (melt does nothing while freeze is 0). Ice melts as holes opening anywhere, not from the edge. No rain, steam, snow or icicles: add other props for those. The surface is part of the prop (a leaf, road or slab, not any other thing).',
  tags: ['science', 'weather', 'ice', 'water'],
  floats: false,
  params: {
    kind: { type: 'enum', values: ['road', 'slab', 'leaf'], default: 'road', doc: 'surface under the ice: road (asphalt), slab (concrete paving), leaf (green leaf with a stem)' },
    color: { type: 'color', default: null, doc: 'tint of the surface (multiplies its painted colours; leave unset for the natural look)' },
    ice: { type: 'color', default: '#a6dcff', doc: 'tint of the ice film (pale blue by default)' },
  },
  animatable: {
    freeze: { min: 0, max: 1, default: 1, doc: '0 = bare surface, 0.3 = scattered clear patches, 1 = one full thick glaze' },
    melt: { min: 0, max: 1, default: 0, doc: '0 = no melting, 0.5 = holes open and the ice thins, 1 = all ice gone, wet glossy sheen remains' },
  },
};

const N = 256, clamp = v => Math.min(1, Math.max(0, v));
const mixc = (a, b, k) => a + (b - a) * k;

// Shapes: the leaf outline (tip at +x), half width at fraction s along its length.
const leafHW = (s, H) => (s <= 0 || s >= 1 ? 0 : (H / 2) * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.85)), 0.9));

// The painted surface: RGBA bytes, absolute colours, plus a mask (1 inside the shape).
function paintSurface(kind, seed) {
  const K = KINDS[kind], px = new Uint8Array(N * N * 4), mask = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, v = (j + 0.5) / N, x = (u - 0.5) * K.w, z = (0.5 - v) * K.d, o = j * N + i, n = fbm(seed, u * 9, v * 9, 1, 3) - 0.5, g = hash(o * 0.37 + seed) - 0.5;
    let r, gr, b, m = 1;
    if (kind === 'road') {
      const sp = hash(o * 1.91 + seed) > 0.975 ? 38 : 0, base = 60 + n * 30 + g * 16 + sp;
      r = base; gr = base + 2; b = base + 6;
      if (Math.abs(z) < 0.06 && ((x + K.w) / 0.9) % 1 < 0.55) { const wear = ss(-0.1, 0.1, fbm(seed + 3, u * 14, v * 14, 2, 2) - 0.45); r = mixc(r, 214, wear); gr = mixc(gr, 208, wear); b = mixc(b, 190, wear); }
    } else if (kind === 'slab') {
      const base = 150 + n * 55 + g * 14, edge = Math.min(u, 1 - u, v, 1 - v), cr = ss(0.9, 0.96, ridged(seed + 7, u * 4, v * 4, 0, 3));
      r = base; gr = base; b = base - 5;
      const dark = Math.max(1 - ss(0.008, 0.02, edge), cr * 0.8);
      r = mixc(r, 62, dark); gr = mixc(gr, 62, dark); b = mixc(b, 60, dark);
    } else {
      const s = (x + K.w / 2) / K.w, hw = leafHW(s, K.d); m = Math.abs(z) < hw ? 1 : 0;
      const t = clamp(0.5 + n * 1.4), side = Math.abs(z) / Math.max(hw, 0.01);
      r = mixc(34, 96, t) + g * 10; gr = mixc(112, 166, t) + g * 10; b = mixc(40, 62, t);
      const rib = Math.abs(z) < 0.035 * (1 - s) + 0.01, f = (s * 7.5 - Math.abs(z) * 2.4) % 1, vein = f < 0.06 && side < 0.9 && s > 0.08;
      const vv = rib ? 1 : vein ? 0.55 : 0; r = mixc(r, 190, vv); gr = mixc(gr, 215, vv); b = mixc(b, 120, vv);
    }
    px[o * 4] = r; px[o * 4 + 1] = gr; px[o * 4 + 2] = b; px[o * 4 + 3] = 255; mask[o] = m;
  }
  return { px, mask };
}

export function build(params, ctx) {
  const kind = KINDS[params.kind] ? params.kind : 'road', K = KINDS[kind], seed = Math.floor(ctx.rng() * 1000);
  const group = new THREE.Group(), disposables = [];
  const keep = x => { disposables.push(x); return x; };
  const tex = (data, srgb) => { const t = keep(new THREE.DataTexture(data, N, N, THREE.RGBAFormat)); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };

  // Surface under the ice.
  const { px: surfPx, mask } = paintSurface(kind, seed);
  const surfMat = keep(ctx.mat.solid(0xffffff, { rough: 0.85, rim: 0.1 })); surfMat.map = tex(surfPx, true);
  const sideMat = keep(ctx.mat.solid(kind === 'leaf' ? 0x2c6a30 : kind === 'road' ? 0x2c2e32 : 0x777772, { rough: 0.9, rim: 0.05, main: false }));
  let geo;
  if (kind === 'leaf') {
    const sh = new THREE.Shape(), P = 40, up = [], dn = [];
    for (let k = 1; k < P; k++) { const s = k / P; up.push([-K.w / 2 + s * K.w, leafHW(s, K.d)]); dn.push([-K.w / 2 + s * K.w, -leafHW(s, K.d)]); }
    sh.moveTo(-K.w / 2, 0); up.forEach(p => sh.lineTo(...p)); sh.lineTo(K.w / 2, 0); dn.reverse().forEach(p => sh.lineTo(...p)); sh.closePath();
    geo = new THREE.ExtrudeGeometry(sh, { depth: K.h, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / K.w + 0.5, 0.5 - p.getZ(k) / K.d);
  } else { geo = new THREE.BoxGeometry(K.w, K.h, K.d); geo.translate(0, K.h / 2, 0); }
  keep(geo);
  const body = new THREE.Mesh(geo, kind === 'leaf' ? [surfMat, sideMat] : [sideMat, sideMat, surfMat, sideMat, sideMat, sideMat]); body.name = 'surface'; group.add(body);
  if (kind === 'leaf') {   // stem
    const sg = keep(new THREE.CylinderGeometry(0.045, 0.06, 0.4, 8)); sg.rotateZ(Math.PI / 2); sg.translate(-K.w / 2 - 0.15, 0.03, 0);
    const stem = new THREE.Mesh(sg, keep(ctx.mat.solid(0x6a8a3a, { rough: 0.8, rim: 0.1, main: false }))); stem.name = 'stem'; group.add(stem);
  }

  // The ice film: one plane above the surface, repainted by paint(freeze, melt).
  const fieldRaw = new Float32Array(N * N), crack = new Float32Array(N * N), dots = new Float32Array(N * N), sheen = new Float32Array(N * N);
  let lo = 9, hi = -9;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, u = (i + 0.5) / N, v = (j + 0.5) / N, f = fbm(seed + 11, u * 4.2, v * 4.2 * K.d / K.w, 5, 4) + 0.18 * fbm(seed + 12, u * 12, v * 12, 5, 2);
    fieldRaw[o] = f; if (mask[o]) { lo = Math.min(lo, f); hi = Math.max(hi, f); }
    crack[o] = ss(0.9, 0.96, ridged(seed + 21, u * 7, v * 7 * K.d / K.w, 3, 3)); dots[o] = ss(0.76, 0.8, fbm(seed + 31, u * 46, v * 46 * K.d / K.w, 7, 2)); sheen[o] = ss(0.4, 0.75, fbm(seed + 41, u * 2, v * 6, 9, 3)) * (0.35 + 0.65 * (1 - ss(0.03, 0.09, Math.abs(((u * 0.8 + v * 0.6) * 2.3 + 0.2) % 1 - 0.5))));   // soft sky glints: a few diagonal streaks
  }
  const field = fieldRaw.map(f => (f - lo) / (hi - lo));   // 0..1 over the surface
  const col = new Uint8Array(N * N * 4), bump = new Uint8Array(N * N * 4);
  const iceT = new THREE.Color(), wetC = [20, 34, 46], work = [0, 0, 0];
  const filmMat = keep(ctx.mat.solid(0xffffff, { rough: 0.05, rim: 0.25, main: false }));
  filmMat.map = tex(col, true); filmMat.bumpMap = tex(bump, false); filmMat.bumpScale = 2.2;
  filmMat.transparent = true; filmMat.depthWrite = false; filmMat.polygonOffset = true; filmMat.polygonOffsetFactor = -2;
  const pg = keep(new THREE.PlaneGeometry(K.w, K.d)); pg.rotateX(-Math.PI / 2); pg.translate(0, K.h + 0.004, 0);
  const film = new THREE.Mesh(pg, filmMat); film.name = 'ice'; film.renderOrder = 2; group.add(film);

  let iceHex = ctx.color(params.ice), last = '';
  function paint(freeze, melt) {
    const key = freeze + '|' + melt + '|' + iceHex; if (key === last) return; last = key;
    iceT.setHex(iceHex); const ir = iceT.r * 255, ig = iceT.g * 255, ib = iceT.b * 255;
    const cover = 1.12 * freeze, front = cover - 1.2 * melt, meltK = ss(0, 0.1, melt);
    for (let o = 0; o < N * N; o++) {
      const f = field[o], m = mask[o], d = front - f, frozen = cover - f;   // d > 0: ice here; frozen > 0: it was frozen here
      let a = 0, r = 0, g = 0, b = 0, h = 0;
      if (m && frozen > 0) {   // water layer where the ice melted away
        const wetK = ss(0, 0.05, frozen) * meltK, bead = dots[o] * wetK * ss(0.05, 0.3, melt);
        const rimW = 1 - ss(0, 0.05, frozen);
        a = wetK * (0.45 + 0.25 * rimW + 0.2 * sheen[o]); const sh = 55 * sheen[o] + 70 * rimW; r = wetC[0] + sh; g = wetC[1] + sh * 1.1; b = wetC[2] + sh * 1.25; h = wetK * 0.25;
        const bk = ss(0.35, 0.6, bead); if (bk > 0) { a += (0.5 - a) * bk; r += (95 - r) * bk; g += (150 - g) * bk; b += (205 - b) * bk; h = Math.max(h, bk); }   // soft blue water bead, not a hard white fleck
      }
      if (m && d > 0) {   // ice film over it
        const tk = clamp(d * 2.2), edge = 1 - ss(0, 0.07, d), aa = ss(0, 0.03, d), cr = crack[o] * tk, frost = clamp(0.03 * tk + 0.55 * edge + 0.55 * cr + 0.45 * dots[o] + 0.5 * sheen[o] * tk);
        const ai = aa * clamp(0.24 + 0.22 * tk + 0.5 * edge + 0.35 * cr + 0.2 * dots[o]);
        const ci = [mixc(ir, 255, frost), mixc(ig, 255, frost), mixc(ib, 255, frost)], ao = ai + a * (1 - ai);
        work[0] = (ci[0] * ai + r * a * (1 - ai)) / ao; work[1] = (ci[1] * ai + g * a * (1 - ai)) / ao; work[2] = (ci[2] * ai + b * a * (1 - ai)) / ao;
        r = work[0]; g = work[1]; b = work[2]; a = ao; h = Math.max(h, aa * (0.45 + 0.55 * tk));
      }
      const k = o * 4; col[k] = r; col[k + 1] = g; col[k + 2] = b; col[k + 3] = a * 255; bump[k] = bump[k + 1] = bump[k + 2] = h * 255; bump[k + 3] = 255;
    }
    filmMat.map.needsUpdate = true; filmMat.bumpMap.needsUpdate = true;
    surfMat.roughness = 0.85 - 0.4 * melt * clamp(freeze * 3);
    film.visible = freeze > 0.001;
  }
  const set = (fr, me) => paint(clamp(fr ?? 1), clamp(me ?? 0));
  set(1, 0);
  const bounds = new THREE.Box3().setFromObject(group);
  return {
    object: group, bounds,
    update(t, state) { set(state?.params?.freeze, state?.params?.melt); },
    setColor(hex) { ctx.mat.setColor(group, hex); },
    setGlow(v) { ctx.mat.setGlow(group, v); },
    dispose() { disposables.forEach(x => x.dispose()); },
  };
}
