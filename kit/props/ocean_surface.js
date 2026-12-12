// Prop: ocean_surface. A square patch of open sea: gently rolling waves on top, a wall round the edge that fades from the surface colour into deep dark blue.
// Exports: meta, build(params, ctx). The waves travel all the time (a pure function of t); "wave" 0..1 sets calm to rough.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';

export const meta = {
  name: 'ocean_surface',
  summary: 'A slab of sea: waves always rolling, foam on the crests; its side wall shows the water darkening with depth. "wave" = calm to rough.',
  notes: 'A square slab of sea (not a whole ocean): use it as the water under a ship or as a cut-away of the sea. For sea filling the whole background use the "ocean" environment. Animate "wave" 0..1 to calm or roughen it.',
  tags: ['nature', 'water'],
  floats: false,
  params: {
    color: { type: 'color', default: '#2b8fd6', doc: 'colour of the sea surface (the depth below gets darker)' },
  },
  animatable: { wave: { min: 0, max: 1, default: 0.5, doc: 'wave height: 0 = calm, gentle swell, no foam; foam appears above 0.3; 1 = rough' } },
};

const N = 48, DEPTH = 0.32;

export function build(params, ctx) {
  const slab = gridSlab(N, -DEPTH);
  const base = new THREE.Color(), deep = new THREE.Color(), cLow = new THREE.Color(), cHigh = new THREE.Color(), foam = new THREE.Color(0xf4fbff);
  let cur = ctx.color(params.color), lastT = 0, lastW = 0.5;
  const mat = ctx.mat.solid(0xffffff, { rough: 0.2, rim: 0.3, main: false });   // the colour is in the vertex colours; setColor below repaints them (a white material the engine tints would darken the sea twice)
  mat.vertexColors = true; mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(slab.geo, mat); mesh.frustumCulled = false;
  const tint = hex => { base.set(hex); deep.copy(base).multiplyScalar(0.12).lerp(new THREE.Color(0x061a3a), 0.5); cLow.copy(base).multiplyScalar(0.62); cHigh.copy(base).lerp(new THREE.Color(0xcdeaff), 0.35); };
  function set(t, wave) {
    lastT = t; lastW = wave;
    // The swells always travel (even at wave 0 they ripple); white foam on the tallest crests only grows in above wave 0.3.
    const A = 0.02 + 0.05 * wave, foamAmt = Math.min(1, Math.max(0, (wave - 0.3) / 0.3));
    slab.update((x, z) => A * (Math.sin(7 * (0.8 * x + 0.6 * z) - 2.2 * t) + 0.6 * Math.sin(11 * (-0.5 * x + 0.87 * z) - 2.9 * t + 1.3) + 0.35 * Math.sin(19 * (0.3 * x - z) - 3.8 * t + 4)));
    slab.paint((x, z, y) => {
      const u = Math.min(1, Math.max(0, 0.5 + y / (3.9 * A)));
      return cLow.clone().lerp(cHigh, u).lerp(foam, Math.min(1, Math.max(0, (u - 0.8) / 0.15)) * 0.8 * foamAmt);
    }, deep);
  }
  tint(cur); set(0, 0.5);
  return {
    object: mesh,
    update(t, state) { set(t, state.params.wave); },
    setColor(hex) { if (hex !== cur) { cur = hex; tint(hex); set(lastT, lastW); } },
    dispose() { slab.geo.dispose(); mat.dispose(); },
  };
}
