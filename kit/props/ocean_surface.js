// Prop: ocean_surface. Open sea that runs on past the size box to the sides, back and front, so it fills the frame with no
// slab edge or trapezoid in view: gentle swells with small ripples on them (a moving ripple texture, sharp at any distance),
// the ripples shrinking into the distance and the water colour darkening toward deep blue far off.
// Exports: meta, build(params, ctx). The waves travel all the time (a pure function of t); "wave" 0..1 sets calm to rough.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';
import { smoothstep } from './lib/noise.js';

export const meta = {
  name: 'ocean_surface',
  summary: 'Open sea filling the frame: gentle swells and fine ripples always moving, foam on the crests when rough. "wave" = calm to rough.',
  notes: 'Fills the frame: the sea runs on far past its size box to every side, at 0.32 x size above the ground everywhere (it is not a slab you can see the side of). The water under a ship: set the ship at that height, or a cloud or bird above it; never a standing prop on the ground beside it (it would be under the sea), so give it a shot of its own. For sea all round with a sky use the "ocean" environment. Animate "wave" 0..1 to calm or roughen it.',
  tags: ['nature', 'water'],
  floats: false,
  params: {
    color: { type: 'color', default: '#2b8fd6', doc: 'colour of the sea surface (the depth below gets darker)' },
  },
  animatable: { wave: { min: 0, max: 1, default: 0.3, doc: 'wave height: 0 = calm, gentle swell, no foam; foam appears above 0.3; 1 = rough' } },
};

export const N = 84, DEPTH = 0.32;   // N: grid cells a side (2N² + 8N = 14,784 triangles, under the 15,000 budget)
// The grid is stretched smoothly (like sinh): cells about 0.04 wide at the centre, growing steadily out to 6 at the sides,
// 40 behind and 12 in front, so the sea fills the frame. [c, far]: c sets how fast the cells grow.
const SX = [6.2, 6], SBACK = [11.2, 40], SFRONT = [8.2, 12];
const stretch = ([c, far]) => u => far * Math.sinh(c * u) / Math.sinh(c / 2);                 // grid u (-0.5..0.5) to place
const cell = ([c, far], v) => c * Math.hypot(far / Math.sinh(c / 2), v) / N;                  // cell width at place v
// Wave trains: [height share, kx, kz, speed, phase]. Slow swells (about three crests across the box) and a small chop, so the
// sea reads as sea but heaves gently instead of flapping like cloth.
const TRAINS = [[1, 3.6, 9.2, 1.3, 0], [0.45, -6.5, 9, 1.7, 1.3], [0.15, 4.8, -16, 2.3, 4]];
// Ripples: a tiling ripple texture (a normal map, so they stay sharp near and fade evenly with distance) repeating every TILE.
// Its own waves have whole numbers of crests across the tile so it tiles seamlessly: [kx, kz, height, speed, phase]. Ten of
// them in many directions (mostly crests across the view), smaller ones lower, to break up the repeat.
const TILE = 2, TEX = 256, TURN = 0.5;   // big tile, turned off the screen axes, so the repeat is far apart and never lines up in rows
const RIP_NEAR = 0.2, RIP_FAR = 1.2;   // the ripples fade out between these distances from the middle of the box
export const RIPPLES = [[2, 5, 1, 1.5, 0], [-3, 5, 0.8, 1.7, 1.7], [5, 3, 0.55, 1.9, 3.1], [-5, 2, 0.4, 2.1, 0.6], [1, 7, 0.4, 2, 4.4]];

export function build(params, ctx) {
  const slab = gridSlab(N, -DEPTH);
  // Run the sea on past the size box (like river_mouth) so it fills the frame, with no step in cell size anywhere.
  warp(slab.geo, stretch(SX), u => (u < 0 ? stretch(SBACK) : stretch(SFRONT))(u));
  const p = slab.geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = -p.getZ(i), c = Math.cos(TURN), sn = Math.sin(TURN); uv[i * 2] = (x * c - z * sn) / TILE; uv[i * 2 + 1] = (x * sn + z * c) / TILE; }
  slab.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // How strong the ripples are at each point: full near the box, none far off. Seen at a low angle the ripples bunch into
  // even horizontal stripes (the stripes in the far sea), so they must fade out with distance; the shader below reads this.
  const rf = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) rf[i] = 1 - smoothstep(RIP_NEAR, RIP_FAR, Math.hypot(p.getX(i), p.getZ(i)));
  slab.geo.setAttribute('ripple', new THREE.BufferAttribute(rf, 1));
  const haze = new THREE.Color(0x061a3a);
  const base = new THREE.Color(), deep = new THREE.Color(), cLow = new THREE.Color(), cHigh = new THREE.Color(), foam = new THREE.Color(0xf4fbff);
  let cur = ctx.color(params.color), lastT = 0, lastW = 0.3;
  // The ripple normal map, redrawn from t each update (mipmapped, so far off the ripples blend smoothly instead of flickering).
  const data = new Uint8Array(TEX * TEX * 4), tex = new THREE.DataTexture(data, TEX, TEX, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8;
  // No rim (seen at a low angle a rim washes the far sea out pale grey). Rough 0.42: the ripples catch soft glints.
  const mat = ctx.mat.solid(0xffffff, { rough: 0.42, rim: 0, main: false });   // the colour is in the vertex colours; setColor below repaints them (a white material the engine tints would darken the sea twice)
  mat.vertexColors = true; mat.side = THREE.DoubleSide; mat.normalMap = tex;
  // Scale the ripple tilt (normalScale) by each vertex's 'ripple' fade. Keep the engine's own compile hook, and give this program its own cache key.
  const hook = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    hook(shader, renderer);
    shader.vertexShader = 'attribute float ripple; varying float vRipple;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRipple = ripple;');
    shader.fragmentShader = 'varying float vRipple;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * vRipple;'));
  };
  mat.customProgramCacheKey = () => 'kit-rim-ocean-ripple';
  const mesh = new THREE.Mesh(slab.geo, mat); mesh.frustumCulled = false;
  // cos(a + b) = cos a cos b - sin a sin b: the across part (a, by column) is fixed, the down part (b, by row) moves with t,
  // so each texel needs no cosine of its own.
  const s = 2 * Math.PI / TEX, M = RIPPLES.length, ca = new Float32Array(M * TEX), sa = new Float32Array(M * TEX), cb = new Float32Array(M * TEX), sb = new Float32Array(M * TEX);
  RIPPLES.forEach(([kx], m) => { for (let i = 0; i < TEX; i++) { ca[m * TEX + i] = Math.cos(s * kx * i); sa[m * TEX + i] = Math.sin(s * kx * i); } });
  function ripples(t, wave) {
    RIPPLES.forEach(([, kz, , w, ph], m) => { for (let j = 0; j < TEX; j++) { cb[m * TEX + j] = Math.cos(s * kz * j - w * t + ph); sb[m * TEX + j] = Math.sin(s * kz * j - w * t + ph); } });
    for (let j = 0; j < TEX; j++) for (let i = 0; i < TEX; i++) {
      let dx = 0, dz = 0;   // slope of the summed ripple height
      for (let m = 0; m < M; m++) { const [kx, kz, h] = RIPPLES[m], c = h * (ca[m * TEX + i] * cb[m * TEX + j] - sa[m * TEX + i] * sb[m * TEX + j]); dx += kx * c; dz += kz * c; }
      const k = (j * TEX + i) * 4, g = 0.018;
      const nx = -dx * g, nz = -dz * g, l = Math.hypot(nx, nz, 1);
      data[k] = 128 + 127 * nx / l; data[k + 1] = 128 + 127 * nz / l; data[k + 2] = 128 + 127 / l; data[k + 3] = 255;
    }
    tex.needsUpdate = true;
    const n = 0.12 + 0.3 * wave; mat.normalScale.set(n, n);   // calm sea: ripples only a faint glint, more as it roughens
  }
  const tint = hex => { base.set(hex); deep.copy(base).multiplyScalar(0.12).lerp(new THREE.Color(0x061a3a), 0.5); cLow.copy(base).multiplyScalar(0.5); cHigh.copy(base).lerp(new THREE.Color(0xcdeaff), 0.35); };
  function set(t, wave) {
    lastT = t; lastW = wave;
    // The swells always travel (even at wave 0 they ripple); white foam on the tallest crests only grows in above wave 0.3.
    const A = 0.018 + 0.032 * wave, foamAmt = Math.min(1, Math.max(0, (wave - 0.3) / 0.3));
    // Each wave train fades out smoothly where the cells get too wide for it (under about 10 cells a wave), so the growing
    // cells never cut a wave into facets: far off only the long swell is left, then a still sea.
    slab.update((x, z) => {
      const cx = cell(SX, x), cz = cell(z < 0 ? SBACK : SFRONT, z);
      let y = 0;
      for (const [h, kx, kz, w, ph] of TRAINS) y += h * (1 - smoothstep(0.6, 1.2, Math.max(Math.abs(kx) * cx, Math.abs(kz) * cz))) * Math.sin(kx * x + kz * z - w * t + ph);
      return A * y;
    });
    slab.paint((x, z, y) => {
      const u = Math.min(1, Math.max(0, 0.5 + y / (3.9 * A)));
      // Depth: the sea darkens steadily from just behind the box toward the horizon (in view from a high camera), then melts into
      // the dark deep blue at the far edges.
      const far = Math.max(smoothstep(1.5, 6, Math.abs(x)), 0.7 * smoothstep(0.3, 5, -z) + 0.3 * smoothstep(5, 16, -z));
      // Troughs dark, crests light (squared: narrower bright crests); foam only as thin lines on the very tops of the crests.
      return cLow.clone().lerp(cHigh, u * u).lerp(foam, smoothstep(0.86, 0.97, u) * 0.75 * foamAmt).lerp(haze, far);
    }, deep);
    ripples(t, wave);
  }
  tint(cur); set(0, 0.3);
  return {
    object: mesh,
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, -DEPTH, -0.5), new THREE.Vector3(0.5, 0.1, 0.5)),   // the square that is sized and framed; the sea runs on past it
    update(t, state) { set(t, state.params.wave); },
    setColor(hex) { if (hex !== cur) { cur = hex; tint(hex); set(lastT, lastW); } },
    dispose() { slab.geo.dispose(); mat.dispose(); tex.dispose(); },
  };
}

// Moves every point of a gridSlab (top grid and wall) from the unit square to fx(x), fz(z), before its heights are set.
function warp(geo, fx, fz) {
  const a = geo.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) { a[i] = fx(a[i]); a[i + 2] = fz(a[i + 2]); }
}
