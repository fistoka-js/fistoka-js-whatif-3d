// Prop: glass_of_water. A plain drinking tumbler with water (or any drink): still, with ice cubes, fizzy, or fizzy with ice;
// it can fill up and mist over with drops on the outside. Built on lib/labGlass.js like beaker, so the glass and liquid look the same.
// Exports: meta, build(params, ctx), SPEC (the shape, in millimetres).
// Sources. Size 90 mm high, 86 mm across, 250 ml: Nisbets GG904, Duralex Picardie tumbler 250 ml (its side panels are left out here).
// Ice 0.9167 g/cm3 at 0 C, liquid water 0.9998 g/cm3 (the low end of the range it gives), so floating ice sits 91.7 % under water: Wikipedia "Ice".
// "Any floating object displaces its own weight of fluid", so the ice lifts the level by the volume it has under water: Wikipedia "Archimedes' principle".
// Bubbles rise in trains from a few points on the glass: ScienceDaily, sciencedaily.com/releases/2006/10/061009032010.htm.
// Drops: below the dew point water vapour condenses on a colder surface: Wikipedia "Dew point".
// By eye: the taper, the thick base, wall and lip, cube size, ring and how they sit, bob and drift, the frosty edges of the ice, bubble sizes and speeds,
// drop sizes, count and sag, the fine mist (cells about 1.6 mm, faint), and that drops and mist cover only the glass beside the drink (up to 2 to 3 mm above it).
// Draw order (see labGlass.js): ice is solid, so it is drawn first and hides what is behind it (see-through ice would let the floor show
// through the drink, as the liquid cannot be drawn before it). Drops are see-through: the ones on the far side
// are made before the glass (drawn first), the near ones after it (drawn last); each set hides the drops of the other side by where the camera is.

import { arc, vessel } from './lib/labGlass.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tightBounds } from './lib/arthropod.js';

export const meta = {
  name: 'glass_of_water',
  summary: 'A drinking glass of water: still, with ice cubes, or fizzy; fill rises and drops mist the outside.',
  notes: 'Clear water: color #ffffff; cola or juice: set color. White or pale colors look like clear water, so it cannot show milk. Ice floats with most of it under water and lifts the level.',
  tags: ['object', 'water', 'glass', 'liquid', 'drink', 'kitchen'],
  floats: false,
  params: {
    color: { type: 'color', default: '#ffffff', doc: 'the drink (white = clear water)' },
    kind: { type: 'enum', values: ['still', 'ice', 'fizzy', 'fizzy_ice'], default: 'still', doc: 'ice = three cubes, fizzy = rising bubbles' },
  },
  animatable: {
    fill: { min: 0, max: 1, default: 0.75, doc: '1 = 250 ml of drink, about 1 cm under the rim' },
    condensation: { min: 0, max: 1, default: 0, doc: 'drops on the outside, as on a cold glass' },
  },
};

export const SPEC = {
  ml: 250, bend: 4, rows: 3,
  outer: [[0, 0.8], [29, 0.8], ...arc(29, 3.2, 3.2, -90, 0, 4), [43, 87.4], ...arc(41.9, 88.6, 1.3, -10, 170, 6)],
  inner: [[40.6, 88.2], [40.5, 87], [31.2, 15], ...arc(27.6, 15, 3.6, 0, -90, 4), [0, 11.6]],
};
const ICE = 0.9167 / 0.9998, DROPS = 300;
export const CUBES = [[18, 0.2, 0.15], [17, 2.3, -0.2], [17.5, 4.3, 0.1]];   // edge mm, angle round the glass, tilt (by eye)
const RING = 15.5;   // mm from the middle to each cube (by eye; tests check they neither touch each other nor the glass)

function dropMat(side) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uOpacity: { value: 1 }, uSide: { value: side } },
    vertexShader: `attribute vec3 aQ, aN; varying vec2 vQ0; varying float vFace;
#include <fog_pars_vertex>
void main() { vQ0 = aQ.xy; vec4 w = modelMatrix * vec4(position, 1.0); vFace = dot(normalize(mat3(modelMatrix) * aN), cameraPosition - w.xyz);
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float uOpacity, uSide; varying vec2 vQ0; varying float vFace;
#include <fog_pars_fragment>
void main() { vec2 vQ = vec2(vQ0.x * (1.25 + 0.2 * vQ0.y), vQ0.y); float r = length(vQ); if (r > 1.0 || vFace * uSide < 0.0) discard; float px = fwidth(r);   // a sagging teardrop, wider at the bottom, not a round bubble
  // a drop on the outside: a soft dark-edged lens with a small glint and a light crescent at the bottom, not the bright ring of a bubble
  float rim = smoothstep(0.6, 0.95, r) * (1.0 - smoothstep(1.0 - px, 1.0, r)), spot = smoothstep(0.2, 0.04, length(vQ - vec2(-0.3, 0.4))), low = smoothstep(0.35, 0.85, r) * smoothstep(0.0, 0.7, dot(vQ, vec2(0.3, -0.95)));
  float light = 0.9 * spot + 0.5 * low, a = (0.2 + 0.25 * rim * (0.5 + 0.5 * vQ.y) + light) * (uSide > 0.0 ? 1.0 : 0.55);
  gl_FragColor = vec4(mix(vec3(0.10, 0.15, 0.17), vec3(0.92, 0.97, 1.0), clamp(light * 1.4, 0.0, 1.0)), min(a, 0.9) * uOpacity);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,   // the far set faces away from the camera
  });
}

// The fine mist of tiny droplets that greys a cold glass: a thin sleeve round the outer wall, speckled in the shader, cut at uTop.
function mistMat(side) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uOpacity: { value: 1 }, uSide: { value: side }, uTop: { value: 0 }, uAmt: { value: 0 } },
    vertexShader: `varying vec3 vL; varying float vFace;
#include <fog_pars_vertex>
void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vFace = dot(normalize(mat3(modelMatrix) * normal), cameraPosition - w.xyz);
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float uOpacity, uSide, uTop, uAmt; varying vec3 vL; varying float vFace;
#include <fog_pars_fragment>
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() { if (vFace * uSide < 0.0 || vL.y > uTop) discard;
  // turned grid, fully jittered cells, and patchy density: reads as fog, not a printed dot grid
  vec2 q = vec2(atan(vL.z, vL.x) * 38.0, vL.y) / 1.3, p = mat2(0.8, -0.6, 0.6, 0.8) * q, c = floor(p), f = fract(p) - 0.5 - (vec2(h(c), h(c + 7.3)) - 0.5) * 0.7;
  vec2 b = floor(q / 5.0), u = smoothstep(0.0, 1.0, fract(q / 5.0)); float pat = mix(mix(h(b), h(b + vec2(1.0, 0.0)), u.x), mix(h(b + vec2(0.0, 1.0)), h(b + 1.0), u.x), u.y);
  float r = 0.1 + 0.2 * h(c + 3.1), dotty = step(h(c + 1.7), uAmt * (0.35 + 0.9 * pat)) * smoothstep(r, r * 0.5, length(f));
  float a = uAmt * (0.07 + 0.1 * pat + 0.17 * dotty) * smoothstep(uTop, uTop - 3.0, vL.y) * (uSide > 0.0 ? 1.0 : 0.6);
  gl_FragColor = vec4(mix(vec3(0.80, 0.87, 0.90), vec3(1.0), dotty), a * uOpacity);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,   // the far set faces away from the camera
  });
}

// Drops on the outside wall. Each is a small square lying on the glass with a round drop painted on it (2 triangles).
function dropSet(keep, ctx) {
  const g = keep(new THREE.BufferGeometry()), n = DROPS, pos = new Float32Array(n * 12), q = new Float32Array(n * 12), nn = new Float32Array(n * 12), idx = [], d = [];
  const [a0, b0] = [SPEC.outer[6], SPEC.outer[7]], slope = (b0[0] - a0[0]) / (b0[1] - a0[1]), outR = y => a0[0] + slope * (y - a0[1]);   // the straight outer wall
  for (let i = 0; i < n; i++) {
    const a = ctx.rng() * 2 * Math.PI, y = 8 + ctx.rng() * 76, big = ctx.rng() ** 3;
    d.push({ a, y, r: 0.6 + 2.2 * big, on: ctx.rng() * 0.7 });
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((c, k) => { q.set([c[0], c[1], 0], (i * 4 + k) * 3); nn.set([Math.cos(a), -slope, Math.sin(a)], (i * 4 + k) * 3); });
    idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(q, 3)); g.setAttribute('aN', new THREE.BufferAttribute(nn, 3)); g.setIndex(idx);
  const mg = keep(new THREE.CylinderGeometry(b0[0] + 0.25, a0[0] + 0.25, b0[1] - a0[1], 64, 1, true)); mg.translate(0, (a0[1] + b0[1]) / 2, 0);
  // three.js breaks a tie in depth by the order meshes were made, so the near set is made only when near() is called, after the glass.
  const make = (s, name) => { const mist = new THREE.Mesh(mg, keep(mistMat(s))), drops = new THREE.Mesh(g, keep(dropMat(s))); mist.name = 'mist ' + name; drops.name = 'drops ' + name; return [mist, drops]; };
  const far = make(-1, 'far'); let near = [];
  const up = new THREE.Vector3(), side = new THREE.Vector3(), c = new THREE.Vector3();
  return { far, near() { near = make(1, 'near'); return near; }, set(amount, level) {
    d.forEach((p, i) => {
      // grows in as condensation rises; only where the cold drink is behind the glass (fades out over 4 mm above the level)
      const r = p.r * Math.min(1, Math.max(0, (amount - p.on) / 0.3)) * Math.min(1, Math.max(0, (level + 3 - p.y) / 4)), R = outR(p.y) + 0.35;
      c.set(Math.cos(p.a) * R, p.y, Math.sin(p.a) * R); side.set(-Math.sin(p.a), 0, Math.cos(p.a)); up.set(Math.cos(p.a) * slope, 1, Math.sin(p.a) * slope).setLength(1.15);   // drops sag a little (by eye)
      for (let k = 0; k < 4; k++) { const o = (i * 4 + k) * 3; pos[o] = c.x + (q[o] * side.x + q[o + 1] * up.x) * r; pos[o + 1] = c.y + q[o + 1] * up.y * r; pos[o + 2] = c.z + (q[o] * side.z + q[o + 1] * up.z) * r; }
    });
    g.attributes.position.needsUpdate = true;
    for (const m of [...far, ...near]) { m.visible = amount > 0.001; if (m.material.uniforms.uTop) { m.material.uniforms.uTop.value = level + 2; m.material.uniforms.uAmt.value = amount; } }
  } };
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, ice = /ice/.test(params.kind), fizz = /fizzy/.test(params.kind);
  const object = new THREE.Group(), body = new THREE.Group(); object.add(body); body.scale.setScalar(0.01);
  const drops = dropSet(keep, ctx); body.add(...drops.far);   // made before the glass: drawn before it
  const v = vessel(keep, ctx, SPEC, { seg: 64, bubbles: fizz ? 90 : 0 }); body.add(v.group);
  body.add(...drops.near()); drops.far.forEach(m => { m.geometry.boundingSphere = v.ball; });
  // Ice is solid (see the header): glossy pale blue faces, frosty white towards the edges and corners (vertex colours, by eye).
  const iceMat = keep(ctx.mat.solid(0xffffff, { rough: 0.1, rim: 0.3, main: false })); iceMat.vertexColors = true;
  const cubes = ice ? CUBES.map(([s, a, tilt], i) => {
    const g = keep(new RoundedBoxGeometry(s, s, s, 4, s * 0.16)), P = g.attributes.position, col = [], face = new THREE.Color(0x5b9cc9), edge = new THREE.Color(0xf2f9ff), c = new THREE.Color();
    for (let k = 0; k < P.count; k++) { const q = [P.getX(k), P.getY(k), P.getZ(k)].map(x => Math.abs(x) / (s / 2)).sort((x, y) => x - y); c.copy(face).lerp(edge, Math.min(1, Math.max(0, (q[1] - 0.6) / 0.35))); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const hold = new THREE.Mesh(g, iceMat); hold.name = 'ice'; body.add(hold); return { hold, s, a, tilt, i };
  }) : [];
  const cav = v.cav;
  // Where cube c sits for a water level: on the floor, or floating with 91.7 % of its height under water.
  const place = (c, level, t) => {
    const { s, a, tilt, i, hold } = c, rest = cav.floor + 0.3 + s / 2 + 1.2 * Math.abs(Math.sin(tilt)) * s / 2, float = level - (ICE - 0.5) * s, k = Math.min(1, Math.max(0, (float - rest) / 2));
    const y = Math.max(rest, float) + k * 0.35 * Math.sin(t * 1.3 + i * 2.1), turn = a + 2.6 + k * 0.05 * Math.sin(t * 0.4 + i);
    hold.position.set(Math.cos(a) * RING, y, Math.sin(a) * RING); hold.rotation.set(tilt * (1 - 0.6 * k), turn, tilt * 0.5 * (1 - 0.6 * k));
    return Math.min(s, Math.max(0, level - (y - s / 2))) * s * s / 1000;   // ml of ice under water
  };
  let color = ctx.color(params.color), glow = 0, time = 0, fill = meta.animatable.fill.default, dew = 0;
  const pose = (t, f, c) => {
    time = t; fill = Math.min(1, Math.max(0, f)); dew = Math.min(1, Math.max(0, c));
    const ml = fill * SPEC.ml; let level = cav.height(ml), under = 0;
    for (let k = 0; k < 6; k++) { under = ml > 0.01 ? cubes.reduce((sum, c) => sum + place(c, level, t), 0) : 0; level = cav.height(ml + under); }
    if (ml <= 0.01) cubes.forEach(c => place(c, -1e4, t));
    v.set({ ml: ml > 0.01 ? ml + under : 0, color, glow, t, bubbles: 1, size: [0.3, 1.1], period: 2.6, streams: 9, spread: 0.15 });
    drops.set(dew, ml > 0.01 ? level : cav.floor);
  };
  pose(0, fill, dew);
  return {
    object, bounds: tightBounds(object, () => pose(0, 1, 1), [0]),
    setColor(h) { if (h !== color) { color = h; pose(time, fill, dew); } },
    setGlow(g) { if (g !== glow) { glow = g; pose(time, fill, dew); } },
    update(t, state) { const p = state?.params || {}; pose(t, p.fill ?? meta.animatable.fill.default, p.condensation ?? 0); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
