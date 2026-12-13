// Shared by beaker and test_tube: laboratory glass, the liquid in it, bubbles, foam and the white print. All lengths in millimetres.
// Draw order: nothing sets renderOrder. Every see-through part of a vessel gets the same bounding sphere, so three.js finds them equally far away
// and draws them in the order they were made: far wall, far inside, underside of the liquid, liquid, bubbles, near inside, near wall.
// Whole vessels and other props are still sorted by distance. So: make the parts in the order of vessel(), never move one inside its group.
// The glass has no refraction pass (that would draw the scene twice): edges, window reflections and wall thickness are painted by one cheap shader.
// Exports: arc(cx, cy, r, from, to, n) -> profile points (degrees, 0 = outward, -90 = down)
//          cavity(inner) -> { r(y), volume(y), height(ml), floor, top } of the space inside a profile
//          vessel(keep, ctx, spec, opts) -> { group, cav, set(state) }; state: see there
//          print(keep, spec, strokes) -> white print on the outside; line(), text() make strokes

import * as THREE from 'three';

const TAU = 2 * Math.PI, clamp = v => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k, fr = v => v - Math.floor(v);
const h1 = (a, b = 0) => fr(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
export const GAP = 0.3;   // between glass and liquid, so that they never touch or flicker

export function arc(cx, cy, r, from, to, n) {
  return Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
}

// inner: [radius, height] from the rim down to the middle of the floor.
export function cavity(inner) {
  const up = [...inner].reverse(), floor = up[0][1], top = up[up.length - 1][1], N = 1500, V = new Float64Array(N + 1);
  const r = y => {
    if (y >= top) return up[up.length - 1][0];
    for (let i = 1; i < up.length; i++) if (up[i][1] > y) { const [r0, y0] = up[i - 1], [r1, y1] = up[i]; return r0 + (r1 - r0) * Math.max(0, y - y0) / (y1 - y0); }
    return up[up.length - 1][0];
  };
  const dy = (top - floor) / N;
  for (let i = 1; i <= N; i++) V[i] = V[i - 1] + Math.PI * r(floor + (i - 0.5) * dy) ** 2 * dy / 1000;   // 1000 mm3 = 1 ml
  const volume = y => { const x = clamp((y - floor) / (top - floor)) * N, i = Math.min(N - 1, Math.floor(x)); return mix(V[i], V[i + 1], x - i); };
  const height = ml => {
    let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (V[m] > ml) b = m; else a = m; }
    return floor + (a + clamp((ml - V[a]) / Math.max(1e-9, V[b] - V[a]))) * dy;
  };
  return { r, volume, height, floor, top, up };
}

// What glass and liquid mirror: a room with a tall window on two opposite sides and a pale ceiling.
const ROOM = `float room(vec3 r) { float a = abs(fract((atan(r.x, r.z) + 0.95) / 3.14159 + 0.5) - 0.5) * 3.14159;
  return smoothstep(0.34, 0.24, a) * smoothstep(0.93, 0.8, abs(r.y - 0.05)) + 0.35 * smoothstep(0.75, 1.0, r.y); }\n`;
const CELLS = `vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float h31(vec3 p) { return h33(p).x; }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }\n`;

function glassMat(side, inner, level) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uOpacity: { value: 1 }, uInner: { value: inner ? 1 : 0 }, uFar: { value: (side === THREE.BackSide) === !inner ? 1 : 0 }, uLevel: level },
    vertexShader: `varying vec3 vN, vW; varying float vY;
#include <fog_pars_vertex>
void main() { vY = position.y; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float uOpacity, uInner, uFar, uLevel; varying vec3 vN, vW; varying float vY;
#include <fog_pars_fragment>
${ROOM}void main() { vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  float f = 1.0 - clamp(dot(N, V), 0.0, 1.0), wet = uInner * (1.0 - smoothstep(uLevel - 0.5, uLevel + 0.5, vY));
  float light = 0.85 * pow(f, 4.0) + (uFar > 0.5 ? 0.14 : 0.42) * (1.0 - 0.6 * uInner) * smoothstep(0.95, 0.6, abs(N.y)) * room(reflect(-V, N));   // none on the flat floor: there the window would fan out into rays
  float dark = 0.3 * smoothstep(0.4, 0.72, f) * (1.0 - smoothstep(0.74, 0.92, f));   // the edge bends light away, so a dark line runs beside the bright one
  light *= 1.0 - 0.75 * wet; dark *= 1.0 - 0.6 * wet;
  float a = clamp(0.035 + light + dark, 0.0, 0.95);
  gl_FragColor = vec4(mix(vec3(0.10, 0.20, 0.23), vec3(0.93, 0.98, 1.0), clamp((light + 0.02) / a, 0.0, 1.0)), a * uOpacity);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
    transparent: true, depthWrite: false, side, fog: true,
  });
}

// uniforms of one liquid: body colour = the material's own; above uFront it is uC2. uSed = top of the settled solid.
function liquidMat(ctx, under, u) {
  const m = ctx.mat.solid(0xffffff, { rough: 0.12, rim: 0, transparent: true, main: false });
  m.side = under ? THREE.BackSide : THREE.FrontSide; m.depthWrite = false; m.emissive = new THREE.Color(0);
  const kit = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    kit(s); Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute float aK; varying vec3 vP; varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vK = aK;');
    s.fragmentShader = `varying vec3 vP; varying float vK; uniform vec3 uC2; uniform float uA, uA2, uFront, uSoft, uSed, uLevel, uRise, uT, uCloud; float gSolid = 0.0;
${CELLS}${ROOM}` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float nv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  float wisp = n3(vec3(vP.x, vP.y - uT * 1.3, vP.z) * vec3(0.16, 0.1, 0.16)) + 0.5 * n3(vec3(vP.x, vP.y + uT * 0.9, vP.z) * 0.36);
  float up = smoothstep(-uSoft, uSoft, vP.y - uFront + (wisp - 0.75) * uSoft * 1.6);
  vec3 body = mix(diffuseColor.rgb, vec3(0.90, 0.91, 0.89), clamp(uCloud * (1.2 + 1.2 * (1.0 - uCloud) * (wisp - 0.75)), 0.0, 1.0)); float al = mix(uA, 0.95, uCloud);
  body = mix(body, uC2, up); al = mix(al, uA2, up);
  float clear = 1.0 - smoothstep(0.3, 0.9, al);
  if (vK < 0.5) { body *= mix(1.12, 0.86, nv * (1.0 - clear)); al = mix(al * 0.92, min(1.0, al * 1.1), nv);
    al += clear * 0.35 * smoothstep(0.72, 0.25, nv) ; body = mix(body, body * vec3(0.45, 0.62, 0.68), clear * smoothstep(0.75, 0.3, nv));   // clear water shows by its dark edges
    float d = uLevel + uRise - vP.y; body = mix(body, body * 0.6, 0.55 * smoothstep(0.4, 1.0, d) * (1.0 - smoothstep(uRise, uRise + 1.1, d)));
    gSolid = 1.0 - smoothstep(-0.25, 0.25, vP.y - uSed - 0.5 * (n3(vP * 0.7) - 0.5)); gSolid *= step(0.01, uSed);
    float grain = n3(vP * 1.7) * 0.6 + n3(vP * 4.1) * 0.4; body = mix(body, vec3(0.93, 0.92, 0.88) * (0.82 + 0.26 * grain), gSolid); al = mix(al, 1.0, gSolid); }
  else body = mix(body, vec3(1.0), 0.05);
  diffuseColor.rgb = body; diffuseColor.a *= al; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, gSolid);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 eye = normalize(vViewPosition); float f = 1.0 - clamp(dot(normal, eye), 0.0, 1.0); vec3 rr = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
  float shine = (1.0 - gSolid) * (vK > 0.5 ? (0.07 + 0.6 * pow(f, 4.0)) * (0.2 + room(rr)) : 0.0);
  if (vK < 0.5) { float d = uLevel + uRise - vP.y; shine += 0.5 * (1.0 - smoothstep(0.3, 0.8, d)); }   // the thin top edge of the meniscus catches the light
  totalEmissiveRadiance = diffuseColor.rgb * (0.16 + emissive.r) + vec3(shine); diffuseColor.a = min(1.0, diffuseColor.a + shine); }`);
  };
  m.customProgramCacheKey = () => 'lab-liquid';
  return m;
}

// The foam is round bubbles (bubbleSet, filled) over this faint milky body, so it reads as bubbles and not as a block.
function foamMat(ctx) {
  const m = ctx.mat.solid(0xf4f6f4, { rough: 0.6, rim: 0, main: false, transparent: true, opacity: 0.2 }); m.depthWrite = false;
  return m;
}

// Every bubble is one square turned to the camera with a round bubble painted on it: smooth at any size, 2 triangles.
function bubbleSet(keep, n, fill = 0) {   // fill 1 = foam: the bubble is milky inside, not clear
  const g = keep(new THREE.BufferGeometry()), pos = new Float32Array(n * 12), cor = new Float32Array(n * 12), idx = [];
  for (let i = 0; i < n; i++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((c, k) => cor.set([...c, 0], (i * 4 + k) * 3)); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(cor, 3)); g.setIndex(idx);
  const mat = keep(new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uWide: { value: 10 }, uFill: { value: fill } },
    vertexShader: `attribute vec3 aQ; varying vec2 vQ; varying float vFar; uniform float uWide;
void main() { vQ = aQ.xy; vec4 c = modelViewMatrix * vec4(position, 1.0), o = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0); float k = length(modelMatrix[0].xyz);
  vFar = clamp(0.5 - 0.5 * (c.z - o.z) / (k * uWide), 0.0, 1.0); c.xy += aQ.xy * aQ.z * k; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float uOpacity, uFill; uniform vec3 uTint; varying vec2 vQ; varying float vFar;
void main() { float r = length(vQ); if (r > 1.0) discard; float px = fwidth(r);
  float ring = smoothstep(0.62, 0.95, r) * (1.0 - smoothstep(1.0 - px, 1.0, r)), top = smoothstep(0.34, 0.12, length(vQ - vec2(-0.36, 0.42))), low = smoothstep(0.5, 0.95, r) * smoothstep(0.1, 0.8, dot(vQ, vec2(0.5, -0.8)));
  float a = (0.10 + 0.1 * uFill +0.55 * ring + 0.75 * top + 0.4 * low) * mix(1.0, 0.3, vFar) * (1.0 - 0.45 * uFill);
  gl_FragColor = vec4(mix(uTint, vec3(1.0), clamp(0.35 + 0.25 * uFill +0.5 * ring + top + low, 0.0, 1.0)), min(a, 1.0) * uOpacity);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`, transparent: true, depthWrite: false }));
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'bubbles';
  return { mesh, mat, n, put(i, x, y, z, r) { for (let k = i * 4; k < i * 4 + 4; k++) { pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; cor[k * 3 + 2] = r; } }, done() { g.attributes.position.needsUpdate = g.attributes.aQ.needsUpdate = true; } };
}

const ring = (a, b, n, out) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; out.push(a + i, b + i, b + j, a + i, b + j, a + j); } };

// The glass between profile outer (floor middle up to the rim) and inner (rim down to the floor middle). spout = how far the lip is pulled out at -x.
function shell(keep, spec, seg) {
  const rows = [...spec.outer, ...spec.inner], g = keep(new THREE.BufferGeometry()), pos = new Float32Array(rows.length * seg * 3), out = [], inn = [];
  const top = spec.outer[spec.outer.length - 1][1];
  rows.forEach(([r, y], j) => {
    for (let i = 0; i < seg; i++) {
      const a = TAU * i / seg, off = Math.abs(((a - Math.PI) / 0.34)), k = spec.spout && y > top - spec.lip && r > 1 ? Math.exp(-off * off) * ((y - top + spec.lip) / spec.lip) ** 2 : 0;
      pos.set([Math.cos(a) * (r + k * (spec.spout || 0)), y - k * 1.2, Math.sin(a) * (r + k * (spec.spout || 0) * 0.35)], (j * seg + i) * 3);
    }
    if (j) ring((j - 1) * seg, j * seg, seg, j < spec.outer.length ? out : inn);
  });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex([...out, ...inn]); g.computeVertexNormals();
  const N = g.attributes.normal, e = rows.length - 1, level = (a, b, up) => { for (const j of rows[a][1] === rows[b][1] ? [a, b] : [a]) for (let i = 0; i < seg; i++) N.setXYZ(j * seg + i, 0, up, 0); };
  level(0, 1, -1); level(e, e - 1, 1);   // a flat floor is flat right up to where its corner starts, else the light fans out over it
  const part = idx => { const p = keep(new THREE.BufferGeometry()); p.setAttribute('position', g.attributes.position); p.setAttribute('normal', N); p.setIndex(idx); return p; };
  return [part(out), part(inn)];
}

// A body of liquid (or foam) filling the cavity between two heights. from = null: it starts on the floor.
function column(keep, cav, mat, seg, gap, under) {
  const knots = cav.up.filter(p => p[1] < cav.floor + cav.bend), W = cav.rows, S = seg < 30 ? 5 : 7, nb = knots.length, rows = nb + W + 1 + S + 1;
  const pos = new Float32Array(rows * seg * 3), aK = new Float32Array(rows * seg).fill(1, (nb + W + 1) * seg), g = keep(new THREE.BufferGeometry()), wall = [], top = [];
  for (let j = 1; j < rows; j++) if (j !== nb + W + 1) ring((j - 1) * seg, j * seg, seg, j < nb + W + 1 ? wall : top);
  const P = new THREE.BufferAttribute(pos, 3); g.setAttribute('position', P); g.setAttribute('aK', new THREE.BufferAttribute(aK, 1)); g.setIndex([...wall, ...top]);
  const cos = [], sin = [];
  for (let i = 0; i < seg; i++) { cos.push(Math.cos(TAU * i / seg)); sin.push(Math.sin(TAU * i / seg)); }
  let below = null; if (under) { const u = keep(new THREE.BufferGeometry()); u.setAttribute('position', P); u.setAttribute('aK', g.attributes.aK); u.setIndex(top); below = new THREE.Mesh(u, under); }
  const mesh = new THREE.Mesh(g, mat);   // after the underside, so it is drawn later
  const rad = y => Math.max(0, cav.r(y) - gap), low = cav.floor + gap;
  let key = '';
  return { mesh, below, set(from, level, rise, wave) {
    const base = from === null, y0 = base ? low : from, lv = Math.max(level, y0 + 0.02), edge = lv + rise, k = [y0, lv, rise].join();
    if (!wave && k === key) return; key = wave ? '' : k;
    const put = (j, r, y) => { for (let i = 0, o = j * seg * 3; i < seg; i++, o += 3) { pos[o] = cos[i] * r; pos[o + 1] = y; pos[o + 2] = sin[i] * r; } };
    knots.forEach(([r, y], j) => { const yy = base ? Math.min(Math.max(y, low), edge) : y0; put(j, base ? (j ? (y > edge ? rad(edge) : Math.max(0, r - gap)) : 0) : j ? rad(y0) : 0, yy); });
    const y1 = base ? Math.min(cav.floor + cav.bend, edge) : y0;
    for (let j = 0; j <= W; j++) { const y = mix(y1, edge, j / W); put(nb + j, rad(y), y); }
    const R = rad(edge), LC = 2.71, tail = Math.exp(-R / LC);
    for (let j = 0; j <= S; j++) { const d = R * (j / S) ** 1.8; put(nb + W + 1 + j, R - d, lv + rise * (Math.exp(-d / LC) - tail * (j / S)) ); }
    if (wave) for (let j = nb + W; j < rows; j++) for (let i = 0, o = j * seg * 3; i < seg; i++, o += 3) pos[o + 1] += wave(pos[o], pos[o + 2]);
    P.needsUpdate = true; g.computeVertexNormals(); if (below) below.geometry.setAttribute('normal', g.attributes.normal);
  } };
}

// spec: { outer, inner, bend (height where the floor's curve ends), rows (steps up the wall, 2 for a straight one), spout, lip }
// opts: { seg, plain (one layer of glass less), oil, bubbles (count), foam (number of foam bubbles, 0 = none), solid }
// set({ ml, color, color2, front, cloud, sediment, foam, bubbles: 0..1, size: [start, end] mm, period, spread, soft, streams, boil, glow, t })
export function vessel(keep, ctx, spec, opts = {}) {
  const seg = opts.seg || 48, group = new THREE.Group(), cav = { ...cavity(spec.inner), bend: spec.bend, rows: spec.rows || 2 }, level = { value: 0 }, [out, inn] = shell(keep, spec, seg), B = THREE.BackSide, F = THREE.FrontSide;
  const add = (name, m) => { m.name = name; group.add(m); return m; };
  add('glass far', new THREE.Mesh(out, keep(glassMat(B, false, level)))); if (!opts.plain) add('glass far inside', new THREE.Mesh(inn, keep(glassMat(F, true, level))));
  const fluid = () => {
    const u = { uC2: { value: new THREE.Color() }, uA: { value: 1 }, uA2: { value: 1 }, uFront: { value: 1e4 }, uSoft: { value: 1 }, uSed: { value: 0 }, uLevel: { value: 0 }, uRise: { value: 0 }, uT: { value: 0 }, uCloud: { value: 0 } };
    const under = keep(liquidMat(ctx, true, u)), m = keep(liquidMat(ctx, false, u)), c = column(keep, cav, m, seg, GAP, under);
    return { u, c, mats: [m, under] };
  };
  let bed = null;
  if (opts.solid) { const g = keep(new THREE.CircleGeometry(1, 24)); g.rotateX(-Math.PI / 2); bed = add('settled solid', new THREE.Mesh(g, keep(ctx.mat.solid(0xece9df, { rough: 0.95, rim: 0, main: false })))); }
  const water = fluid(), oil = opts.oil ? fluid() : null;
  if (seg >= 30) add('liquid underside', water.c.below); add('liquid', water.c.mesh); if (oil) { add('oil underside', oil.c.below); add('oil', oil.c.mesh); }
  const foam = opts.foam ? column(keep, cav, keep(foamMat(ctx)), seg, GAP / 2) : null; if (foam) add('foam', foam.mesh);
  const FOAM_N = opts.foam, fb = foam ? bubbleSet(keep, FOAM_N, 1) : null; if (fb) add('foam bubbles', fb.mesh);
  const bub = opts.bubbles ? bubbleSet(keep, opts.bubbles) : null; if (bub) group.add(bub.mesh);
  add('glass near inside', new THREE.Mesh(inn, keep(glassMat(B, true, level)))); add('glass near', new THREE.Mesh(out, keep(glassMat(F, false, level))));
  const ball = new THREE.Sphere(new THREE.Vector3(0, cav.top / 2, 0), cav.top * 0.75); group.traverse(o => { if (o.isMesh) o.geometry.boundingSphere = ball; });
  const c = new THREE.Color(), s = {};
  // How strongly a colour hides what is behind it: white = clear water, strong or dark colours = nearly opaque.
  const tint = (alpha, hex) => { c.setHex(hex); c.getRGB(s, THREE.SRGBColorSpace); alpha.value = mix(0.2, 0.9, clamp(1.15 * (1 - Math.min(s.r, s.g, s.b)))); return c; };
  const paint = (f, st, hex) => { tint(f.u.uA, hex); for (const m of f.mats) { m.color.copy(c); m.emissive.setScalar(0.35 * (st.glow || 0)); } f.u.uC2.value.copy(tint(f.u.uA2, st.color2 ?? hex)); f.u.uFront.value = st.front ?? 1e4; f.u.uSoft.value = st.soft || 1; f.u.uT.value = st.t || 0; };
  return { group, cav, ball, set(st) {
    const ml = Math.max(0, st.ml), top = cav.height(ml), full = ml > 0.001, depth = top - cav.floor, rise = 2.4 * clamp(depth / 5), t = st.t || 0;
    paint(water, st, st.color); water.u.uCloud.value = st.cloud || 0;
    const amp = st.boil ? st.boil * clamp(depth / 25) : 0, calm = cav.r(top);
    const wave = amp ? (x, z) => { const q = clamp((calm - Math.hypot(x, z)) / 8); return amp * (0.3 + 0.7 * q) * (Math.sin(x * 0.21 + t * 7.1) * Math.sin(z * 0.24 - t * 5.9) + 0.6 * Math.sin(x * 0.43 - t * 9.2 + z * 0.31) + 0.5 * Math.sin(z * 0.5 + t * 8.3 - x * 0.17)); } : null;
    const mid = oil ? cav.height(ml * 0.62) : top, riseW = oil ? rise * 0.5 : rise;
    water.c.set(null, mid, riseW, wave); water.c.mesh.visible = water.c.below.visible = full; water.u.uLevel.value = mid; water.u.uRise.value = riseW;
    if (oil) { paint(oil, { ...st, color2: undefined }, 0xe8b423); oil.c.set(mid + riseW, Math.max(top, mid + riseW + 0.02), rise, null); oil.c.mesh.visible = oil.c.below.visible = full; oil.u.uLevel.value = top; oil.u.uRise.value = rise; }
    level.value = full ? top + rise : -1e4;
    if (bed) { const y = cav.floor + (st.sediment || 0); bed.visible = full && st.sediment > 0.05; bed.position.y = 0; const p = bed.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, y); p.needsUpdate = true; bed.scale.set(Math.max(0.01, cav.r(y) - GAP), 1, Math.max(0.01, cav.r(y) - GAP)); water.u.uSed.value = bed.visible ? y : 0; }
    if (foam) {
      const h = st.foam || 0, k = Math.min(4, 0.2 * h), R0 = cav.r(top); foam.mesh.visible = fb.mesh.visible = full && h > 0.05;
      if (foam.mesh.visible) {
        foam.set(top, top + h - k - 0.8, k, null); fb.mat.uniforms.uWide.value = R0;
        // Each bubble keeps a fixed depth below the soft dome of the surface and a fixed place round the tube. Bubbles grow from the liquid up (fine at the bottom, coarser higher: Feitosa et al. 2006, arXiv cond-mat/0609477; sizes by eye).
        for (let i = 0; i < FOAM_N; i++) {
          const d = 42 * h1(i, 3), frac = h1(i, 2) < 0.75 ? 1 : Math.sqrt(h1(i, 5)), a = h1(i, 1) * TAU, z = h - d;
          const big = 0.8 + 2.2 * clamp(z / 38), rb = big * (0.55 + 0.9 * h1(i, 6) ** 1.6), yc = top + h - k * frac * frac - d, r = Math.max(0.03, Math.min(rb, (yc - top) * 0.9 + 0.1));
          const y = Math.max(yc, top + 0.2 + r * 0.5), room = Math.max(0, Math.min(cav.r(y - r), cav.r(y + r)) - 0.25 - r) * frac;
          fb.put(i, Math.cos(a) * room, y, Math.sin(a) * room, Math.max(0.03, r * clamp(z / 0.8)));
        }
        fb.done();
      }
    }
    if (bub) {
      const [r0, r1] = st.size || [0.5, 1], P = st.period || 1.5, ns = st.streams || 6, on = full ? clamp((st.bubbles || 0)) : 0; bub.mesh.visible = on > 0;
      bub.mat.uniforms.uTint.value.copy(c.setHex(st.color)).lerp(new THREE.Color(1, 1, 1), 0.35); bub.mat.uniforms.uWide.value = cav.r(top);
      for (let i = 0; i < bub.n; i++) {
        const p = P * (0.8 + 0.45 * h1(i, 3)), u0 = t / p + h1(i, 5), cyc = Math.floor(u0), u = u0 - cyc, hot = i % ns, a = h1(hot, 7) * TAU + (h1(i, cyc + 9) - 0.5) * (st.spread ?? 0.5);
        const s = clamp((u - 0.18) / 0.72), go = s * s * (0.45 + 0.55 * s), live = clamp(on * bub.n - i) * Math.min(1, u * 12) * clamp((1 - u) * 14);   // grow on the spot, let go, speed up, burst
        const r = Math.min(mix(r0, r1 * (0.6 + 0.7 * h1(i, cyc + 2)), clamp(0.15 * Math.min(1, u * 5.5) + 0.85 * go)), depth * 0.4) * live;
        const y = mix(cav.floor + GAP + r, Math.max(cav.floor + GAP + r, top - 0.55 * r), go), room = Math.max(0, Math.min(cav.r(y - 0.6 * r), cav.r(y + 0.6 * r)) - GAP - r - 0.4), rr = Math.min(room, Math.sqrt(h1(hot, 11)) * 0.86 * cav.r(cav.floor + cav.bend) + (h1(i, cyc + 4) - 0.5) * 4);
        const wob = Math.min(1.2, r0 + 0.5) * go * Math.sin(u * 19 + i); let x = Math.cos(a) * rr + wob, z = Math.sin(a) * rr + wob * 0.6 * Math.cos(u * 15 + i); const l = Math.hypot(x, z); if (l > room) { x *= room / l; z *= room / l; }
        bub.put(i, x, y, z, r);
      }
      bub.done();
    }
  } };
}

// --- white print ---
// Digits and "ml" as pen strokes in a box 0.6 wide and 1 high.
const el = (cx, cy, rx, ry, a, b, n = 10) => arc(0, 0, 1, a, b, n).map(([x, y]) => [cx + rx * x, cy + ry * y]);
const PEN = {
  0: [el(0.3, 0.5, 0.26, 0.5, 90, 450, 20)], 1: [[[0.1, 0.78], [0.34, 1], [0.34, 0]]], 2: [[...el(0.3, 0.73, 0.25, 0.27, 170, -35), [0.04, 0], [0.58, 0]]],
  3: [[...el(0.28, 0.75, 0.24, 0.25, 160, -90)], [...el(0.28, 0.25, 0.28, 0.25, 90, -160)]], 4: [[[0.44, 0], [0.44, 1], [0.02, 0.28], [0.6, 0.28]]], 5: [[[0.52, 1], [0.12, 1], [0.08, 0.56], ...el(0.29, 0.32, 0.28, 0.32, 125, -150)]],
  6: [[[0.46, 1], ...el(0.3, 0.32, 0.27, 0.32, 160, 520, 18)]], 7: [[[0.04, 1], [0.57, 1], [0.2, 0]]], 8: [el(0.3, 0.76, 0.22, 0.24, -90, 270, 16), el(0.3, 0.26, 0.27, 0.26, 90, 450, 16)], 9: [[...el(0.3, 0.68, 0.27, 0.32, -20, 340, 18), [0.14, 0]]],
  m: [[[0.04, 0], [0.04, 0.66]], [...el(0.17, 0.48, 0.13, 0.18, 180, 0, 6), [0.3, 0]], [...el(0.43, 0.48, 0.13, 0.18, 180, 0, 6), [0.56, 0]]], l: [[[0.2, 1], [0.2, 0]]], ' ': [],
};
export const line = (x0, x1, y, w) => { const n = Math.ceil(Math.abs(x1 - x0) / 3); return { w, pts: Array.from({ length: n + 1 }, (_, i) => [mix(x0, x1, i / n), y]) }; };
export const text = (str, x, y, h, w = h * 0.14) => [...String(str)].flatMap((ch, i) => PEN[ch].map(p => ({ w, pts: p.map(([a, b]) => [x + (a + i * 0.82) * h, y + b * h]) })));
export const textWide = (str, h) => (String(str).length * 0.82 - 0.22) * h;

// strokes: [{ pts: [[x along the glass, y]], w }], x = 0 at the front (+z), to the right positive.
export function print(keep, spec, strokes) {
  const up = spec.outer, rOut = y => { for (let i = 1; i < up.length; i++) if (up[i][1] > y) { const [r0, y0] = up[i - 1], [r1, y1] = up[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return up[up.length - 1][0]; };
  const pos = [], nor = [], idx = [];
  for (const { pts, w } of strokes) pts.forEach(([x, y], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l1 = [x - a[0], y - a[1]], l2 = [b[0] - x, b[1] - y], n1 = Math.hypot(...l1) || 1, n2 = Math.hypot(...l2) || 1;
    let tx = l1[0] / n1 + l2[0] / n2, ty = l1[1] / n1 + l2[1] / n2; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const m = i && i < pts.length - 1 ? Math.min(1.6, 1 / Math.max(0.5, Math.abs((l1[0] * tx + l1[1] * ty) / n1))) : 1, first = !i, last = i === pts.length - 1;
    for (const s of [-1, 1]) {
      const px = x - ty * s * w / 2 * m + (last ? tx : first ? -tx : 0) * w / 2, py = y + tx * s * w / 2 * m + (last ? ty : first ? -ty : 0) * w / 2, r = rOut(py) + 0.12, t = px / rOut(y);
      pos.push(Math.sin(t) * r, py, Math.cos(t) * r); nor.push(Math.sin(t), 0, Math.cos(t));
    }
    if (i) { const k = pos.length / 3 - 4; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  });
  const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const m = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.3, side: THREE.DoubleSide }));
  const mesh = new THREE.Mesh(g, m); mesh.name = 'print'; return mesh;
}
