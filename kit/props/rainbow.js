// Prop: rainbow. A flat see-through semicircle of 7 soft colour bands (red outside, violet inside), optionally with the
// fainter secondary bow (colours reversed) and the dark Alexander's band between them. Animate "reveal" 0..1: the arc grows in from the left end.
// Exports: meta, build(params, ctx), ANGLES. Drawn by one shader quad; everything is a pure function of t and reveal.
// Optics (Wikipedia "Rainbow"): primary bow red edge at 42 deg from the antisolar point, secondary red edge at 50.4 deg.
// Colour band widths are drawn at 3x real (primary 2 -> 6 deg, secondary 3.2 -> 9.6 deg) so they read at phone size.

import * as THREE from 'three';

export const ANGLES = { primary: [36, 42], secondary: [50.4, 60], alexander: [42, 50.4] }; // degrees: [inner, outer]
const K = 0.5 / 42, FEATHER = 0.9; // world units per degree (primary red edge has radius 0.5); soft edge in degrees
const COLS = [0xe53935, 0xf57c20, 0xf9d533, 0x4cc26a, 0x2f8be0, 0x4547c4, 0x8e44c0]; // red .. violet

export const meta = {
  name: 'rainbow',
  summary: 'A see-through 7-colour rainbow arc, optional faint second bow. Animate "reveal" to grow it in.',
  tags: ['nature', 'sky', 'light', 'weather'],
  floats: false,
  notes: 'Flat: best seen from the front or three-quarter, edge-on from the top it is a thin line. Primary bow radius 0.5 (about 42 degrees), secondary 0.6 to 0.71.',
  params: {
    bow: { type: 'enum', values: ['double', 'single'], default: 'double', doc: 'double adds the faint second bow outside, colours reversed, with the dark band between' },
    strength: { type: 'number', min: 0.2, max: 1, default: 0.7, doc: 'how solid the colours are (1 = nearly opaque, 0.2 = faint)' },
  },
  animatable: { reveal: { min: 0, max: 1, default: 1, doc: '0 = nothing, 1 = full arc; it grows in from the left end' } },
};

const VERT = `varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = `precision highp float;
varying vec2 vP;
uniform vec3 uCols[7];
uniform float uReveal, uOpacity, uStrength, uDouble, uT, uK, uFeather;
uniform vec2 uPri, uSec, uAlex;
vec3 spectrum(float t) { // t 0 = red edge .. 1 = violet edge
  float f = clamp(t, 0.0, 1.0) * 7.0;
  vec3 c = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 7; i++) { float k = 1.0 - smoothstep(0.3, 0.7, abs(f - float(i) - 0.5)); c += uCols[i] * k; w += k; }
  return c / max(w, 1e-3);
}
void main() {
  float d = length(vP) / uK, a = atan(vP.y, vP.x); // degrees from the centre; angle 0 = right end, pi = left end
  float front = 3.14159265 * (1.0 - uReveal) - 0.12 * uReveal; // drawn where a >= front; the -0.12 keeps the right foot fully solid at reveal 1
  float grow = smoothstep(front - 0.12, front + 0.12, a) * step(0.0, vP.y) * step(0.0001, uReveal);
  vec4 o;
  float tp = (uPri.y - d) / (uPri.y - uPri.x);
  float fp = smoothstep(0.0, uFeather, d - uPri.x) * smoothstep(0.0, uFeather, uPri.y - d);
  o = vec4(spectrum(tp), fp * uStrength);
  float ts = (d - uSec.x) / (uSec.y - uSec.x);   // red inner .. violet outer: reversed
  float fs = smoothstep(0.0, uFeather * 1.6, d - uSec.x) * smoothstep(0.0, uFeather * 1.6, uSec.y - d) * 0.55 * uDouble;
  if (fs > o.a) o = vec4(spectrum(ts), fs * uStrength);
  float dark = smoothstep(uAlex.x - 0.5, uAlex.x + 2.0, d) * (1.0 - smoothstep(uAlex.y - 2.0, uAlex.y + 0.5, d)) * 0.1 * uDouble;
  if (o.a < 0.001) o = vec4(0.05, 0.07, 0.14, dark);
  else o.a = max(o.a, dark);
  float shimmer = 1.0 + 0.06 * sin(uT * 0.9 - d * 0.5);
  gl_FragColor = vec4(o.rgb, o.a * shimmer * grow * uOpacity);
}`;

export function build(params, ctx) {
  const dbl = params.bow === 'double', outer = dbl ? ANGLES.secondary[1] : ANGLES.primary[1];
  const R = (outer + 2) * K, uni = {
    uCols: { value: COLS.map(c => new THREE.Color(c)) }, uReveal: { value: 1 }, uOpacity: { value: 1 }, uStrength: { value: params.strength },
    uDouble: { value: dbl ? 1 : 0 }, uT: { value: 0 }, uK: { value: K }, uFeather: { value: FEATHER },
    uPri: { value: new THREE.Vector2(...ANGLES.primary) }, uSec: { value: new THREE.Vector2(...ANGLES.secondary) }, uAlex: { value: new THREE.Vector2(...ANGLES.alexander) },
  };
  const material = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const geo = new THREE.PlaneGeometry(2 * R, R);
  geo.translate(0, R / 2, 0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.userData.main = false;
  const group = new THREE.Group();
  group.add(mesh);

  function update(t, state) {
    uni.uReveal.value = Math.min(1, Math.max(0, state.params.reveal));
    uni.uT.value = t;
    mesh.visible = uni.uReveal.value > 0.001;
  }
  update(0, { params: { reveal: 1 } });

  return {
    object: group, update,
    bounds: new THREE.Box3(new THREE.Vector3(-R, 0, -0.02), new THREE.Vector3(R, R, 0.02)),
    dispose() { geo.dispose(); material.dispose(); },
  };
}
