// EYE: a real-looking human eye seen from the front: brown and grey-green iris with fibres, wet cornea with a window reflection, white with fine veins, lids and lashes.
// From: pupils-custom. Units: 1 = 1 mm. The centre of the ball is at 0,0,0 and it looks along +z.
// Use:  const E = makeEye(); scene.add(E.obj, E.lights);
//       each frame:  look(V(0, 0, 44), V(0, 0, 9)); E.update(3, 1);      // pupil 3 mm wide, full light
// update(pupil, light): pupil width in mm (2 to 8), light 0 = dark room, 1 = daylight. Drive both from curve(KEYS, t). It also sets the exposure.
// Weak points: made for the front; from the side the skin is a flat sheet with cut edges. The eye cannot look around inside its lids, and it cannot blink.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THREE, V, ss, mix, clamp, rng, mk, tex, renderer, PI, TAU } from '/starter/stage.js';

export function makeEye() {
// environment: dim room with one window softbox (gives the cornea a clean, not blown, highlight)
const env = (() => { const s = new THREE.Scene(); const c = mk(4, 256), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, '#5a6270'); l.addColorStop(.5, '#2a2c30'); l.addColorStop(1, '#16120f'); g.fillStyle = l; g.fillRect(0, 0, 4, 256);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.BackSide })));
  const wc = mk(256, 320), wg = wc.getContext('2d'); wg.fillStyle = '#fff'; wg.fillRect(0, 0, 256, 320); wg.fillStyle = '#000'; wg.fillRect(122, 0, 12, 320); wg.fillRect(0, 150, 256, 12);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(14, 17), new THREE.MeshBasicMaterial({ map: tex(wc), color: new THREE.Color(9, 8.6, 8) }));
  win.position.set(-16, 17, 26); win.lookAt(0, 0, 0); s.add(win);
  return new THREE.PMREMGenerator(renderer).fromScene(s, .02).texture; })();

// ---------- textures ----------
function irisCanvas() {
  const TW = 4096, TH = 1024, c = mk(TW, TH), g = c.getContext('2d'), hc = mk(TW, TH), hg = hc.getContext('2d'), R = rng(11);
  const lg = g.createLinearGradient(0, 0, 0, TH);   // y = 0 at the pupil edge, y = TH at the iris root
  [[0, '#1c0f07'], [.04, '#4a2a10'], [.1, '#9a5f25'], [.24, '#a77a38'], [.31, '#c8a25c'], [.36, '#6f8984'], [.6, '#5b7b7c'], [.84, '#466469'], [.93, '#24363a'], [1, '#111a1c']].forEach(([p, col]) => lg.addColorStop(p, col));
  g.fillStyle = lg; g.fillRect(0, 0, TW, TH); hg.fillStyle = '#7f7f7f'; hg.fillRect(0, 0, TW, TH); g.lineCap = hg.lineCap = 'round';
  const path = (ctx, pts, dx) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x + dx, y) : ctx.moveTo(x + dx, y)); };
  const stroke = (ctx, pts, w, col) => { for (const dx of [-TW, 0, TW]) { path(ctx, pts, dx); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); } };
  // radial fibres (trabeculae), light and dark, wavy
  for (let i = 0; i < 9000; i++) {
    const x0 = R() * TW, y0 = TH * Math.pow(R(), 1.2) * .92, y1 = Math.min(TH * .96, y0 + TH * (.06 + R() * .32)), wob = (R() - .5) * 46, ph = R() * 6, pts = [];
    for (let k = 0; k <= 10; k++) { const f = k / 10; pts.push([x0 + wob * f + 7 * Math.sin(f * 4 + ph), mix(y0, y1, f)]); }
    const inner = y0 < TH * .32, lite = R() < .55, a = .07 + R() * .16, w = .8 + R() * R() * 5;
    stroke(g, pts, w, lite ? (inner ? `rgba(240,190,110,${a})` : `rgba(196,222,214,${a})`) : `rgba(14,10,6,${a + .05})`);
    stroke(hg, pts, w, lite ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.22)');
  }
  // crypts: soft dark lacunae just outside the collarette
  g.filter = hg.filter = 'blur(5px)';
  for (let i = 0; i < 80; i++) { const x = R() * TW, y = TH * (.38 + R() * R() * .3), rw = 6 + R() * 18, rh = 30 + R() * 90, a = .14 + R() * .22;
    for (const dx of [-TW, 0, TW]) { g.fillStyle = `rgba(18,28,28,${a})`; g.beginPath(); g.ellipse(x + dx, y, rw, rh, 0, 0, TAU); g.fill(); hg.fillStyle = 'rgba(0,0,0,.55)'; hg.beginPath(); hg.ellipse(x + dx, y, rw, rh, 0, 0, TAU); hg.fill(); } }
  // collarette: a raised wavy ridge
  const col = []; for (let k = 0; k <= 400; k++) { const x = k / 400 * TW; col.push([x, TH * .33 + 16 * Math.sin(k / 400 * TAU * 11) + 9 * Math.sin(k / 400 * TAU * 29 + 1)]); }
  g.filter = hg.filter = 'blur(3px)'; path(g, col, 0); g.lineWidth = 22; g.strokeStyle = 'rgba(226,190,120,.55)'; g.stroke(); path(hg, col, 0); hg.lineWidth = 26; hg.strokeStyle = 'rgba(255,255,255,.6)'; hg.stroke();
  // contraction furrows near the root, pigment flecks, pupil ruff
  g.filter = hg.filter = 'blur(2px)';
  for (let i = 0; i < 70; i++) { const y = TH * (.72 + R() * .16), x = R() * TW, L = 200 + R() * 600; g.strokeStyle = 'rgba(10,16,18,.28)'; g.lineWidth = 3 + R() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L, y + (R() - .5) * 20); g.stroke(); hg.strokeStyle = 'rgba(0,0,0,.3)'; hg.lineWidth = 6; hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x + L, y); hg.stroke(); }
  for (let i = 0; i < 9; i++) { const x = R() * TW, y = TH * (.45 + R() * .4); g.fillStyle = 'rgba(92,52,20,.75)'; g.beginPath(); g.ellipse(x, y, 10 + R() * 16, 8 + R() * 12, 0, 0, TAU); g.fill(); }
  g.filter = hg.filter = 'none';
  for (let x = 0; x < TW; x += 3) { const h = 10 + 18 * R(); g.fillStyle = `rgba(10,5,2,${.5 + R() * .4})`; g.fillRect(x, 0, 3, h); hg.fillStyle = 'rgba(255,255,255,.5)'; hg.fillRect(x, 0, 3, h * .6); }
  const id = g.getImageData(0, 0, TW, TH), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (R() - .5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(id, 0, 0);
  return [tex(c), tex(hc, false)];
}
function scleraCanvas() {
  const c = mk(2048, 1024), g = c.getContext('2d'), R = rng(5);   // equirect: y = 0 front pole, y = 1024 back
  const lg = g.createLinearGradient(0, 0, 0, 1024); lg.addColorStop(0, '#9aa4ae'); lg.addColorStop(.17, '#b9bcc0'); lg.addColorStop(.21, '#e6e0d8'); lg.addColorStop(.5, '#e2d4cc'); lg.addColorStop(1, '#d6b9b0');
  g.fillStyle = lg; g.fillRect(0, 0, 2048, 1024); g.lineCap = 'round';
  const vessel = (x, y, ang, w, depth) => { let px = x, py = y; for (let k = 0; k < 26 && w > .4; k++) { const nx = px + Math.cos(ang) * 9, ny = py + Math.sin(ang) * 9; g.strokeStyle = `rgba(178,52,50,${.18 + .3 * w / 3})`; g.lineWidth = w; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); px = nx; py = ny; ang += (R() - .5) * .5; w *= .965;
    if (depth < 3 && R() < .1) vessel(px, py, ang + (R() < .5 ? -1 : 1) * (.5 + R() * .6), w * .7, depth + 1); } };
  for (const cx of [0, 1024, 2048]) for (let i = 0; i < 16; i++) vessel(cx + (R() - .5) * 520, 560 + R() * 200, -PI / 2 + (R() - .5) * .9, 1.6 + R() * 2.2, 0);
  for (let i = 0; i < 30; i++) vessel(R() * 2048, 700 + R() * 200, -PI / 2 + (R() - .5), 1 + R() * 1.5, 1);
  return tex(c);
}
function skinCanvas() {
  const c = mk(1024, 1024), g = c.getContext('2d'), R = rng(3); g.fillStyle = '#b98571'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26000; i++) { const x = R() * 1024, y = R() * 1024, r = .6 + R() * 1.8; g.fillStyle = R() < .5 ? `rgba(90,45,35,${.05 + R() * .08})` : `rgba(240,200,180,${.04 + R() * .06})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  g.filter = 'blur(14px)'; for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${R() < .5 ? '170,90,80' : '205,160,135'},.10)`; g.beginPath(); g.arc(R() * 1024, R() * 1024, 30 + R() * 80, 0, TAU); g.fill(); }
  g.filter = 'none';
  return tex(c);
}

// ---------- the eye (axis +z, centre at origin) ----------
const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x4a3426, 1), key = new THREE.DirectionalLight(0xfff0dc, 2.5); key.position.set(-14, 18, 30);
const lights = new THREE.Group(); lights.add(hemi, key);
const eye = new THREE.Group();
const RI = 6.0, Z0 = 9.0;   // iris radius and plane
const surfZ = (x, y) => { const q = x * x + y * y, s = Math.sqrt(Math.max(0, 144 - q)); return q < 36 ? Math.max(s, 5.2 + Math.sqrt(60.84 - q)) : s; };
const LID_GLSL = `float lidE(vec2 p){ float k = clamp(abs(p.x) / 14.5, 0., 1.); float c = max(cos(k * 1.5707), 0.); float yu = 5.3 * pow(c, .9) + .25 * p.x / 14.5, yl = -5.7 * pow(c, 1.15); return max(p.y - yu, yl - p.y); }`;
const lidE = (x, y) => { const k = clamp(Math.abs(x) / 14.5), c = Math.max(0, Math.cos(k * 1.5707)), yu = 5.3 * Math.pow(c, .9) + .25 * x / 14.5, yl = -5.7 * Math.pow(c, 1.15); return Math.max(y - yu, yl - y); };
const lidShadow = m => { m.onBeforeCompile = s => {   // soft shadow of the lids on the eyeball
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLXY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLXY = position.xy;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLXY;\n' + LID_GLSL).replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= .25 + .75 * smoothstep(-1.8, -.05, lidE(vLXY));'); }; return m; };

const [irisMap, irisBump] = irisCanvas();
function annulus(nt, nv) { const g = new THREE.BufferGeometry(), n = (nt + 1) * (nv + 1), uv = new Float32Array(n * 2), idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nt; i++) { const k = j * (nt + 1) + i; uv[k * 2] = i / nt; uv[k * 2 + 1] = 1 - j / nv; if (i < nt && j < nv) idx.push(k, k + nt + 1, k + 1, k + 1, k + nt + 1, k + nt + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.userData = { nt, nv }; return g; }
function setAnnulus(g, f) { const { nt, nv } = g.userData, p = g.attributes.position.array; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nt; i++) { const k = (j * (nt + 1) + i) * 3, a = i / nt * TAU, [r, z] = f(j / nv, a); p[k] = r * Math.cos(a); p[k + 1] = r * Math.sin(a); p[k + 2] = z; } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); }
const NL = 6, NV = 48;   // lip rows + iris rows
const irisGeo = annulus(512, NL + NV); irisGeo.attributes.uv.array.forEach((_, k, a) => { if (k % 2) { const j = (Math.floor(k / 2 / 513)); a[k] = j < NL ? 1 : 1 - (j - NL) / NV * .995; } });
const irisFront = s => Z0 + .42 * Math.pow(1 - s, 1.6) - .05 * s;
function shapeIris(p) { setAnnulus(irisGeo, (u, a) => { const j = Math.round(u * (NL + NV));
  if (j < NL) { const b = j / NL * PI / 2; return [p + .14 * (1 - Math.cos(b)), irisFront(0) - .42 * (1 - Math.sin(b))]; }
  const s = (j - NL) / NV; return [mix(p + .14, RI + .15, s), irisFront(s) + .03 * Math.sin(a * 37 + s * 9) * (1 - s)]; }); }
const irisMat = lidShadow(new THREE.MeshStandardMaterial({ map: irisMap, bumpMap: irisBump, bumpScale: 2.2, roughness: .72 }));
const iris = new THREE.Mesh(irisGeo, irisMat); eye.add(iris);
const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 128, 1, true).rotateX(PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b1a12, roughness: .55, side: THREE.DoubleSide, vertexColors: true })); eye.add(wall);
{ const p = wall.geometry.attributes.position; wall.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => p.getZ(i) > 0 ? [1, 1, 1] : [.05, .03, .03]).flat(), 3)); }   // back edge fades into the dark chamber: no hard second disc
const chamber = new THREE.Mesh(new THREE.SphereGeometry(11.3, 64, 32), new THREE.MeshStandardMaterial({ color: 0x0c0403, roughness: 1, side: THREE.BackSide, envMapIntensity: 0 })); eye.add(chamber);
const sclera = new THREE.Mesh(new THREE.SphereGeometry(12, 192, 96, 0, TAU, Math.asin(6 / 12), PI - Math.asin(6 / 12)).rotateX(PI / 2),
  lidShadow(new THREE.MeshPhysicalMaterial({ map: scleraCanvas(), roughness: .42, clearcoat: 1, clearcoatRoughness: .07, color: 0xd8d8d8 }))); eye.add(sclera);
const cornea = new THREE.Mesh(new THREE.SphereGeometry(7.8, 128, 48, 0, TAU, 0, Math.asin(6.05 / 7.8)).rotateX(PI / 2).translate(0, 0, 5.2),
  new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: .025, metalness: 0, ior: 1.376, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1 })); cornea.renderOrder = 5; eye.add(cornea);
// eyelids: skin surface hugging the eyeball, with an almond opening, and lashes
const lidGeo = new THREE.PlaneGeometry(44, 40, 260, 240); { const p = lidGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), e = Math.max(0, lidE(x, y)); p.setZ(i, Math.max(surfZ(x, y), 11.2 - .3 * Math.hypot(x, y)) + .12 + .55 * ss(0, .45, e) + .7 * ss(.3, 7, e) -.02 * Math.min(1, (x * x + y * y) / 400) * 40); }
  lidGeo.computeVertexNormals(); }
const skinTex = skinCanvas(), lidMat = new THREE.MeshStandardMaterial({ map: skinTex, bumpMap: skinTex, roughness: .62, bumpScale: 1.2 });   // bump: skin grain, not smooth rubber
lidMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXY = position.xy;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXY;\n' + LID_GLSL).replace('void main() {', 'void main() {\n float le = lidE(vXY); if (le < 0.0) discard;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(.62,.30,.27), diffuseColor.rgb, smoothstep(.08,.32,le)) * mix(.55, 1., smoothstep(.25,.9,le));'); };
const lids = new THREE.Mesh(lidGeo, lidMat); eye.add(lids);
const lashes = (() => { const R = rng(21), parts = [];
  const lash = (x, upper) => { const y0 = upper ? 5.3 * Math.pow(Math.cos(clamp(Math.abs(x) / 14.5) * 1.5708), .9) + .25 * x / 14.5 + .3 : -5.7 * Math.pow(Math.cos(clamp(Math.abs(x) / 14.5) * 1.5708), 1.15) - .06, sg = upper ? 1 : -1;
    const z0 = surfZ(x, y0) + (upper ? .55 : .22), L = (upper ? 2.6 : 1.6) * (.7 + .5 * R()) * (1 - .55 * Math.pow(Math.abs(x) / 14, 2)), out = x / 14 * (.6 + R() * .6) + (R() - .5) * .4;
    const P0 = V(x, y0, z0), pts = upper ? [P0, V(x + out * .2 * L, y0 + sg * .25 * L, z0 + .45 * L), V(x + out * .55 * L, y0 + sg * .7 * L, z0 + .65 * L), V(x + out * L, y0 + sg * 1.05 * L, z0 + .55 * L)]
      : [P0, V(x + out * .08 * L, y0 - .2 * L, z0 + .45 * L), V(x + out * .35 * L, y0 - .55 * L, z0 + .7 * L), V(x + out * .9 * L, y0 - .8 * L, z0 + .62 * L)];   // lower lash: rooted on the lid edge, out from the skin, then curling down and sideways
    const crv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(crv, 10, upper ? .05 : .035, 4, false), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { const seg = Math.floor(i / 5), c = crv.getPointAt(seg / 10), f = 1 - .85 * seg / 10; pa.setXYZ(i, c.x + (pa.getX(i) - c.x) * f, c.y + (pa.getY(i) - c.y) * f, c.z + (pa.getZ(i) - c.z) * f); }
    parts.push(g); };
  for (let x = -13.2; x < 13.2; x += .2) { lash(x + (R() - .5) * .15, true); if (R() < .55) lash(x + (R() - .5) * .2, true); if (Math.abs(x) < 12 && R() < .45) lash(x, false); }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x1b130f, roughness: .45 })); })(); eye.add(lashes);
eye.traverse(m => { if (m.material) m.material.envMap = env; });   // its own room and window, so it does not need scene.environment

function setLight(L) {
key.intensity = 2.8 * L; hemi.intensity = .18 + .75 * L; renderer.toneMappingExposure = mix(1.35, 1.0, Math.sqrt(L));
  hemi.color.setRGB(mix(.55, 1, L), mix(.7, 1, L), 1); cornea.material.envMapIntensity = .12 + .88 * L; [irisMat, sclera.material, lidMat].forEach(m => m.envMapIntensity = mix(.25, 1, L));
  irisMat.color.setScalar(mix(2.3, 1, ss(.06, .55, L))); }   // dark room: lift only the iris so it still reads; the pupil, lids and room stay dark
return { obj: eye, lights, update: (pupil, light) => { shapeIris(pupil / 2); wall.scale.set(pupil / 2, pupil / 2, .9); wall.position.z = Z0 - .05; setLight(light); } };
}
