// Why do your pupils change size? One custom scene for one topic. Every frame is a pure function of time t. Units: 1 = 1 mm.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const W = 1080, H = 1920, DUR = 54.85;
const words = await (await fetch('/words.json')).json().then(w => Array.isArray(w) ? w : w.words);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rng = s => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const PI = Math.PI, TAU = 2 * PI;

// ---------- the one source of truth: pupil diameter (mm) and light level (0 dark .. 1 sunshine) ----------
const curve = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return mix(K[i - 1][1], K[i][1], ss(K[i - 1][0], K[i][0], t)); return K[K.length - 1][1]; };
const PK = [[0, 2.2], [1.4, 2.2], [3.5, 5.5], [7.9, 5.5], [9.0, 3.5], [10.69, 3.5], [12.8, 5.5], [22.85, 5.5], [24.3, 3.5], [25.4, 3.5], [26.45, 2], [27.45, 2], [27.46, 5.5], [27.7, 5.5], [28.3, 2], [30.75, 2], [33.4, 7.4], [35.4, 8], [40.2, 8], [40.25, 3.5], [42.4, 3.5], [45.5, 4], [46.3, 4], [47.25, 3.3], [48.3, 6.1], [49.55, 5], [50.8, 5], [51.45, 2.6], [51.6, 2.6], [52.3, 4.6], [52.5, 4.6], [53.6, 2.2]];
const LK = [[0, 1], [1.15, 1], [1.95, .1], [7.6, .1], [8.3, .55], [10.69, .55], [12.0, .15], [17.47, .15], [17.49, .55], [17.5, .55], [17.75, .3], [18.05, 1], [29.82, 1], [29.95, .06], [40.2, .06], [40.25, .55], [46.12, .55], [46.2, .4], [49.6, .4], [49.7, .1], [50.72, .1], [50.82, 1], [51.5, 1], [51.6, .1], [52.4, .1], [52.5, 1]];
const pupilMm = t => curve(PK, t), light = t => curve(LK, t);
const dPupil = t => (pupilMm(t + .05) - pupilMm(t - .05)) / .1;
{ const bad = [];  // self-check: numbers on screen agree with the words, and the video loops
  if (Math.abs(pupilMm(26.67) - 2) > 1e-6) bad.push('2 mm'); if (Math.abs(pupilMm(35.56) - 8) > 1e-6) bad.push('8 mm');
  for (let t = 0; t < 34.9; t += .05) if (pupilMm(t) > 7.9) { bad.push('8 mm too early ' + t); break; }
  if (pupilMm(0) !== pupilMm(DUR) || light(0) !== light(DUR)) bad.push('loop'); if (bad.length) throw new Error('self-check: ' + bad.join(', ')); }

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setSize(W, H, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.localClippingEnabled = true;
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
window.__gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// environment: dim room with one window softbox (gives the cornea a clean, not blown, highlight)
const env = (() => { const s = new THREE.Scene(); const c = mk(4, 256), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, '#5a6270'); l.addColorStop(.5, '#2a2c30'); l.addColorStop(1, '#16120f'); g.fillStyle = l; g.fillRect(0, 0, 4, 256);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.BackSide })));
  const wc = mk(256, 320), wg = wc.getContext('2d'); wg.fillStyle = '#fff'; wg.fillRect(0, 0, 256, 320); wg.fillStyle = '#000'; wg.fillRect(122, 0, 12, 320); wg.fillRect(0, 150, 256, 12);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(14, 17), new THREE.MeshBasicMaterial({ map: tex(wc), color: new THREE.Color(9, 8.6, 8) }));
  win.position.set(-16, 17, 26); win.lookAt(0, 0, 0); s.add(win);
  return new THREE.PMREMGenerator(renderer).fromScene(s, .02).texture; })();

// ---------- textures ----------
function irisCanvas(grey) {
  const TW = 4096, TH = 1024, c = mk(TW, TH), g = c.getContext('2d'), hc = mk(TW, TH), hg = hc.getContext('2d'), R = rng(11);
  const lg = g.createLinearGradient(0, 0, 0, TH);   // y = 0 at the pupil edge, y = TH at the iris root
  (grey ? [[0, '#1b1d22'], [.3, '#6d7480'], [.7, '#5c6370'], [1, '#2a2e36']] : [[0, '#1c0f07'], [.04, '#4a2a10'], [.1, '#9a5f25'], [.24, '#a77a38'], [.31, '#c8a25c'], [.36, '#6f8984'], [.6, '#5b7b7c'], [.84, '#466469'], [.93, '#24363a'], [1, '#111a1c']]).forEach(([p, col]) => lg.addColorStop(p, col));
  g.fillStyle = lg; g.fillRect(0, 0, TW, TH); hg.fillStyle = '#7f7f7f'; hg.fillRect(0, 0, TW, TH); g.lineCap = hg.lineCap = 'round';
  const path = (ctx, pts, dx) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x + dx, y) : ctx.moveTo(x + dx, y)); };
  const stroke = (ctx, pts, w, col) => { for (const dx of [-TW, 0, TW]) { path(ctx, pts, dx); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); } };
  // radial fibres (trabeculae), light and dark, wavy
  for (let i = 0; i < 9000; i++) {
    const x0 = R() * TW, y0 = TH * Math.pow(R(), 1.2) * .92, y1 = Math.min(TH * .96, y0 + TH * (.06 + R() * .32)), wob = (R() - .5) * 46, ph = R() * 6, pts = [];
    for (let k = 0; k <= 10; k++) { const f = k / 10; pts.push([x0 + wob * f + 7 * Math.sin(f * 4 + ph), mix(y0, y1, f)]); }
    const inner = y0 < TH * .32, lite = R() < .55, a = .07 + R() * .16, w = .8 + R() * R() * 5;
    stroke(g, pts, w, lite ? (grey ? `rgba(220,228,240,${a})` : inner ? `rgba(240,190,110,${a})` : `rgba(196,222,214,${a})`) : `rgba(14,10,6,${a + .05})`);
    stroke(hg, pts, w, lite ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.22)');
  }
  // crypts: soft dark lacunae just outside the collarette
  g.filter = hg.filter = 'blur(5px)';
  for (let i = 0; i < 80; i++) { const x = R() * TW, y = TH * (.38 + R() * R() * .3), rw = 6 + R() * 18, rh = 30 + R() * 90, a = .14 + R() * .22;
    for (const dx of [-TW, 0, TW]) { g.fillStyle = grey ? `rgba(20,24,30,${a})` : `rgba(18,28,28,${a})`; g.beginPath(); g.ellipse(x + dx, y, rw, rh, 0, 0, TAU); g.fill(); hg.fillStyle = 'rgba(0,0,0,.55)'; hg.beginPath(); hg.ellipse(x + dx, y, rw, rh, 0, 0, TAU); hg.fill(); } }
  // collarette: a raised wavy ridge
  const col = []; for (let k = 0; k <= 400; k++) { const x = k / 400 * TW; col.push([x, TH * .33 + 16 * Math.sin(k / 400 * TAU * 11) + 9 * Math.sin(k / 400 * TAU * 29 + 1)]); }
  g.filter = hg.filter = 'blur(3px)'; path(g, col, 0); g.lineWidth = 22; g.strokeStyle = grey ? 'rgba(230,235,245,.35)' : 'rgba(226,190,120,.55)'; g.stroke(); path(hg, col, 0); hg.lineWidth = 26; hg.strokeStyle = 'rgba(255,255,255,.6)'; hg.stroke();
  // contraction furrows near the root, pigment flecks, pupil ruff
  g.filter = hg.filter = 'blur(2px)';
  for (let i = 0; i < 70; i++) { const y = TH * (.72 + R() * .16), x = R() * TW, L = 200 + R() * 600; g.strokeStyle = 'rgba(10,16,18,.28)'; g.lineWidth = 3 + R() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L, y + (R() - .5) * 20); g.stroke(); hg.strokeStyle = 'rgba(0,0,0,.3)'; hg.lineWidth = 6; hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x + L, y); hg.stroke(); }
  if (!grey) for (let i = 0; i < 9; i++) { const x = R() * TW, y = TH * (.45 + R() * .4); g.fillStyle = 'rgba(92,52,20,.75)'; g.beginPath(); g.ellipse(x, y, 10 + R() * 16, 8 + R() * 12, 0, 0, TAU); g.fill(); }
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
function striationCanvas(across) {   // muscle ribbon texture: fine fibres along the muscle
  const c = mk(512, 512), g = c.getContext('2d'), R = rng(9); g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) { const p = R() * 512, w = 1 + R() * 4; g.fillStyle = R() < .5 ? `rgba(255,255,255,${.3 + R() * .4})` : `rgba(60,60,60,${.2 + R() * .3})`; across ? g.fillRect(0, p, 512, w) : g.fillRect(p, 0, w, 512); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const glowSprite = (() => { const c = mk(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return tex(c); })();

// ---------- the eye (axis +z, centre at origin) ----------
const scene = new THREE.Scene(); scene.environment = env;
const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x4a3426, 1), key = new THREE.DirectionalLight(0xfff0dc, 2.5), fill = new THREE.DirectionalLight(0x8fb2ff, 0);
key.position.set(-14, 18, 30); fill.position.set(18, -6, 20); scene.add(hemi, key, fill);
const eye = new THREE.Group(); scene.add(eye);
const RI = 6.0, Z0 = 9.0;   // iris radius and plane
const surfZ = (x, y) => { const q = x * x + y * y, s = Math.sqrt(Math.max(0, 144 - q)); return q < 36 ? Math.max(s, 5.2 + Math.sqrt(60.84 - q)) : s; };
const LID_GLSL = `float lidE(vec2 p){ float k = clamp(abs(p.x) / 14.5, 0., 1.); float c = max(cos(k * 1.5707), 0.); float yu = 5.3 * pow(c, .9) + .25 * p.x / 14.5, yl = -5.7 * pow(c, 1.15); return max(p.y - yu, yl - p.y); }`;
const lidE = (x, y) => { const k = clamp(Math.abs(x) / 14.5), c = Math.max(0, Math.cos(k * 1.5707)), yu = 5.3 * Math.pow(c, .9) + .25 * x / 14.5, yl = -5.7 * Math.pow(c, 1.15); return Math.max(y - yu, yl - y); };
const uLid = { value: 1 };
const lidShadow = m => { m.onBeforeCompile = s => { s.uniforms.uLid = uLid;   // soft shadow of the lids on the eyeball
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLXY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLXY = (modelMatrix * vec4(position, 1.)).xy - eyeO;').replace('#include <common>', '#include <common>\nuniform vec2 eyeO;');
  s.uniforms.eyeO = uEyeO;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLXY; uniform float uLid;\n' + LID_GLSL).replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= mix(1., .25 + .75 * smoothstep(-1.8, -.05, lidE(vLXY)) , uLid);'); }; return m; };
const uEyeO = { value: new THREE.Vector2() };

const [irisMap, irisBump] = irisCanvas(false), [irisGreyMap] = irisCanvas(true);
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
const irisMat = lidShadow(new THREE.MeshStandardMaterial({ map: irisMap, bumpMap: irisBump, bumpScale: 2.2, roughness: .72, transparent: true, emissiveMap: irisMap, emissive: 0xffffff, emissiveIntensity: 0 }));
const irisGhostMat = new THREE.MeshStandardMaterial({ map: irisGreyMap, roughness: .8, transparent: true, depthWrite: false, opacity: 0, color: 0x9fc4ff, blending: THREE.AdditiveBlending });
const iris = new THREE.Mesh(irisGeo, irisMat), irisGhost = new THREE.Mesh(irisGeo, irisGhostMat); iris.renderOrder = 2; irisGhost.renderOrder = 3; eye.add(iris, irisGhost);
const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 128, 1, true).rotateX(PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b1a12, roughness: .55, side: THREE.DoubleSide, vertexColors: true })); eye.add(wall);
{ const p = wall.geometry.attributes.position; wall.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => p.getZ(i) > 0 ? [1, 1, 1] : [.05, .03, .03]).flat(), 3)); }   // back edge fades into the dark chamber: no hard second disc
const chamber = new THREE.Mesh(new THREE.SphereGeometry(11.3, 64, 32), new THREE.MeshStandardMaterial({ color: 0x0c0403, roughness: 1, side: THREE.BackSide, envMapIntensity: 0 })); eye.add(chamber);
const fundus = new THREE.Mesh(new THREE.CircleGeometry(7.2, 64), new THREE.MeshBasicMaterial({ map: glowSprite, color: 0x1e0904, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); fundus.position.z = -8.3; eye.add(fundus);   // faint glow at the back of the eye: seen through the hole, it slides as the camera tilts (depth)
const sclera = new THREE.Mesh(new THREE.SphereGeometry(12, 192, 96, 0, TAU, Math.asin(6 / 12), PI - Math.asin(6 / 12)).rotateX(PI / 2),
  lidShadow(new THREE.MeshPhysicalMaterial({ map: scleraCanvas(), roughness: .42, clearcoat: 1, clearcoatRoughness: .07, color: 0xd8d8d8 }))); eye.add(sclera);
const cornea = new THREE.Mesh(new THREE.SphereGeometry(7.8, 128, 48, 0, TAU, 0, Math.asin(6.05 / 7.8)).rotateX(PI / 2).translate(0, 0, 5.2),
  new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: .025, metalness: 0, ior: 1.376, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1 })); cornea.renderOrder = 5; eye.add(cornea);
// muscles: ring (pink) and spokes (cyan), hidden under the iris surface until the x-ray
const RING = new THREE.Color(0xff4f86), SPOKE = new THREE.Color(0x35d2ff), PULSE = new THREE.Color(0xc9b8ff);
const ringGeo = annulus(256, 5), ringMat = new THREE.MeshStandardMaterial({ map: striationCanvas(true), color: RING, emissive: RING, emissiveIntensity: .3, roughness: .5 });
const ring = new THREE.Mesh(ringGeo, ringMat); eye.add(ring);
const NS = 52, spokeGeo = (() => { const g = new THREE.BufferGeometry(), n = NS * 2 * 9, uv = [], idx = [];
  for (let s = 0; s < NS; s++) for (let j = 0; j < 9; j++) { uv.push(0, j / 8 * 4, 1, j / 8 * 4); const k = (s * 9 + j) * 2; if (j < 8) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
const spokeMat = new THREE.MeshStandardMaterial({ map: striationCanvas(false), color: SPOKE, emissive: SPOKE, emissiveIntensity: .3, roughness: .5, side: THREE.DoubleSide });
const spokes = new THREE.Mesh(spokeGeo, spokeMat); eye.add(spokes);
function shapeMuscles(p, zr = Z0 + .02, zs = Z0 - .08) {
  setAnnulus(ringGeo, (s) => [mix(p + .08, p + .9, s), zr + .05 * Math.sin(s * PI)]);
  const P = spokeGeo.attributes.position.array, r0 = p + .95, r1 = RI - .25, w0 = .095 * (RI - 3.7) / (r1 - r0);
  for (let s = 0; s < NS; s++) { const a = (s + .5) / NS * TAU, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < 9; j++) { const f = j / 8, r = mix(r0, r1, f), w = w0 * (.55 + .45 * Math.sin(PI * (.15 + .85 * f))) * (r / 4.5), k = (s * 9 + j) * 6;
      P[k] = r * ca - w * sa; P[k + 1] = r * sa + w * ca; P[k + 2] = zs; P[k + 3] = r * ca + w * sa; P[k + 4] = r * sa - w * ca; P[k + 5] = zs; } }
  spokeGeo.attributes.position.needsUpdate = true; spokeGeo.computeVertexNormals(); spokeGeo.computeBoundingSphere(); }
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

// ---------- shots ----------
const SHOTS = [['hero', 0], ['dive', 3.9], ['iris', 6.86], ['xray', 10.69], ['cutaway', 17.49], ['squeeze', 22.49], ['measure2', 25.3], ['trickle', 27.46], ['release', 30.43], ['measure8', 33.93], ['compare', 36.53], ['trigger', 40.26], ['both', 46.12], ['mirror', 49.67]].map(([id, start], i, a) => ({ id, start, end: a[i + 1]?.[1] ?? DUR }));
const EVENTS = [[1.3, 'thud', 'light dies'], [3.9, 'whoosh', 'dive into the pupil'], [10.9, 'shimmer', 'x-ray'], [13.3, 'tick', 'ring label'], [15.2, 'tick', 'spoke label'], [17.49, 'whoosh', 'cutaway'], [18.0, 'rise', 'light floods in'],
  [20.4, 'chime', 'signal reaches brain'], [22.49, 'whoosh', 'squeeze'], [23.3, 'pop', 'ring shuts'], [26.5, 'pop', '2 mm'], [27.46, 'whoosh', 'trickle'], [29.82, 'thud', 'light off'], [30.43, 'whoosh', 'release'], [35.4, 'pop', '8 mm'],
  [36.53, 'whoosh', 'compare'], [37.0, 'tick', 'four times wider'], [38.63, 'chime', 'sixteen times'], [40.26, 'whoosh', 'other triggers'], [46.12, 'whoosh', 'both muscles'], [49.67, 'whoosh', 'mirror'], [50.75, 'tick', 'flick on'], [51.55, 'pop', 'flick off'], [52.45, 'tick', 'flick on']]
  .map(([t, sfx, why]) => ({ t, sfx, why }));
const shotAt = t => SHOTS.find(s => t >= s.start && t < s.end) || SHOTS[SHOTS.length - 1];
const look = (pos, at, off = 175, fov = 30) => { cam.fov = fov; cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(at); cam.setViewOffset(W, H, 0, off, W, H); cam.updateProjectionMatrix(); };

function setLight(L) { key.intensity = 2.8 * L; hemi.intensity = .18 + .75 * L; fill.intensity = 0; renderer.toneMappingExposure = mix(1.35, 1.0, Math.sqrt(L));
  hemi.color.setRGB(mix(.55, 1, L), mix(.7, 1, L), 1); cornea.material.envMapIntensity = .12 + .88 * L; [irisMat, sclera.material, lidMat].forEach(m => m.envMapIntensity = mix(.25, 1, L));
  irisMat.color.setScalar(mix(2.3, 1, ss(.06, .55, L))); }   // dark room: lift only the iris so it still reads; the pupil, lids and room stay dark
function eyeDefaults(t, p) { shapeIris(p / 2); wall.scale.set(p / 2, p / 2, .9); wall.position.z = Z0 - .05; shapeMuscles(p / 2);
  [lids, lashes, sclera, cornea, chamber, iris, wall].forEach(m => m.visible = true); ring.visible = spokes.visible = false; irisGhost.visible = false;
  irisMat.opacity = 1; irisGhostMat.opacity = 0; uLid.value = 1; iris.position.z = irisGhost.position.z = 0; scene.background = new THREE.Color(0x05070c); chamber.material.color.setHex(0x0c0403); fundus.visible = false; irisMat.emissiveIntensity = 0; }

function xray(k, gRing, gSpoke) {   // iris surface turns to a see-through veil, muscles show in their own colours
  if (k <= 0) return; irisMat.opacity = 1 - k; iris.visible = k < .999; irisGhost.visible = true; irisGhostMat.opacity = .45 * k; ring.visible = spokes.visible = true; cornea.visible = k < .5;
  key.intensity *= 1 - .6 * k; hemi.intensity *= 1 - .5 * k; ringMat.emissiveIntensity = .06 + .6 * gRing; spokeMat.emissiveIntensity = .06 + .5 * gSpoke;
  ringMat.color.copy(RING).multiplyScalar(.3 + .45 * gRing); spokeMat.color.copy(SPOKE).multiplyScalar(.3 + .45 * gSpoke); }
const act = t => [clamp(-dPupil(t) * .8), clamp(dPupil(t) * .8)];   // ring works while the pupil shrinks, spokes while it widens

// ---------- cutaway: half an eye, cut plane x = 0, axis +z ----------
const cutScene = new THREE.Scene(); cutScene.environment = env;
const cHemi = new THREE.HemisphereLight(0xe8eeff, 0x302028, 1.1), cKey = new THREE.DirectionalLight(0xffffff, 2.2); cKey.position.set(40, 25, 20); cutScene.add(cHemi, cKey);
{ const c = mk(4, 256), gg = c.getContext('2d'), l = gg.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, '#0b1a2e'); l.addColorStop(1, '#03060c'); gg.fillStyle = l; gg.fillRect(0, 0, 4, 256); cutScene.background = tex(c); }
const cut = new THREE.Group(); cutScene.add(cut);
const arc = (R, a0, a1, cz = 0, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n); return new THREE.Vector2(R * Math.sin(a), cz + R * Math.cos(a)); });
const v2 = (r, h) => new THREE.Vector2(r, h);
const cMat = (col, o = {}) => new THREE.MeshStandardMaterial({ color: col, roughness: .55, side: THREE.DoubleSide, ...o });
function section(pts, mat, capMat, into = cut) {   // half lathe plus the two flat cut faces
  const grp = new THREE.Group(); grp.add(new THREE.Mesh(new THREE.LatheGeometry([...pts, pts[0]], 72, PI, PI).rotateX(PI / 2), mat));
  const sg0 = new THREE.ShapeGeometry(new THREE.Shape(pts), 24);
  for (const sg of [1, -1]) { const g2 = sg0.clone(), p = g2.attributes.position; for (let i = 0; i < p.count; i++) { const r = p.getX(i), h = p.getY(i); p.setXYZ(i, .01, sg * r, h); } g2.computeVertexNormals(); grp.add(new THREE.Mesh(g2, capMat)); }
  into.add(grp); return grp; }
section([...arc(12, .5236, PI), ...arc(11.35, PI, .56)], cMat(0xe9e3dc), cMat(0xf4efe8));
section([...arc(11.35, .62, PI), ...arc(11.1, PI, .62)], cMat(0x5b2a35), cMat(0x7a3a48));
section([...arc(11.1, 1.05, PI), ...arc(10.8, PI, 1.05)], cMat(0xd88068), cMat(0xf0a07e));
section([...arc(7.8, 0, .8786, 5.2), ...arc(7.25, .88, 0, 5.45)], cMat(0xbfe6ff, { transparent: true, opacity: .3, roughness: .1 }), cMat(0xd5f0ff, { transparent: true, opacity: .6, roughness: .2 }));
section(arc(1, 0, PI, 0, 48).map(q => v2(4.5 * q.x, 6.9 + 2 * q.y)), cMat(0xf3e3b5, { transparent: true, opacity: .55, roughness: .15 }), cMat(0xf7ebc6, { transparent: true, opacity: .8 }));
section([v2(5.7, 8.9), v2(6.9, 9.3), v2(8.6, 7.2), v2(7.2, 6.9), v2(5.9, 7.9)], cMat(0x4a3328), cMat(0x5e4234));
const nerveCurve = new THREE.CatmullRomCurve3([V(0, 4.1, -11.2), V(0, 5.2, -15), V(0, 9, -18), V(0, 14, -17.5), V(0, 17.5, -15)]);
cut.add(new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 64, 1.3, 24, false), cMat(0xa88f6c, { roughness: .7 })));
const backCurve = new THREE.CatmullRomCurve3([V(0, 17.5, -15), V(0, 15.5, -8), V(0, 13.4, -1), V(0, 12.4, 5), V(0, 9.5, 8.6), V(0, 6.8, 9.3)]);
cut.add(new THREE.Mesh(new THREE.TubeGeometry(backCurve, 64, .32, 12, false), cMat(0x9a8fd6, { roughness: .6 })));
const irisCut = new THREE.Group(); cut.add(irisCut);
const mIris = [cMat(0x7d6a44), cMat(0x9a8252)], mRing = [cMat(RING, { emissive: RING, emissiveIntensity: .3 }), cMat(RING, { emissive: RING, emissiveIntensity: .3 })], mSp = [cMat(SPOKE, { emissive: SPOKE, emissiveIntensity: .3 }), cMat(SPOKE, { emissive: SPOKE, emissiveIntensity: .3 })];
function shapeIrisCut(r) { irisCut.children.forEach(c => c.children.forEach(m => m.geometry.dispose())); irisCut.clear();
  section([v2(r, 8.95), v2(6.2, 8.95), v2(6.25, 9.1), v2(6.1, 9.25), v2(4, 9.3), v2(r + .6, 9.45), v2(r, 9.42)], ...mIris, irisCut);
  section([v2(r + .03, 8.98), v2(r + .9, 8.98), v2(r + .9, 9.22), v2(r + .03, 9.22)], ...mRing, irisCut);
  section([v2(r + .95, 8.86), v2(6.05, 8.86), v2(6.05, 8.97), v2(r + .95, 8.97)], ...mSp, irisCut); }
const beamMat = fade => new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(1, .9, .62) }, uA: { value: 1 }, uFade: { value: fade } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalMatrix * normal; vV = -mv.xyz; vY = uv.y; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 uCol; uniform float uA; uniform float uFade; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2) * mix(1., 1. - smoothstep(.05, .9, vY), uFade); gl_FragColor = vec4(uCol * f * uA, 1.); }' });
const flood = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).rotateX(PI / 2), beamMat(1)), thru = new THREE.Mesh(new THREE.CylinderGeometry(1, .06, 1, 64, 1, true).rotateX(PI / 2), beamMat(0));
cutScene.add(flood, thru);
const spr = (col, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: col, blending: THREE.AdditiveBlending, depthTest: false, transparent: true })); m.scale.setScalar(s); m.renderOrder = 9; return m; };
const pulses = [...Array(12).keys()].map(i => spr(i ? new THREE.Color(0x9a6bff).multiplyScalar(2.6 - .19 * i) : new THREE.Color(2.2, 2.1, 2.4), i ? 9.5 * (1 - .065 * i) : 5)), spot = spr(new THREE.Color(1, .9, .6), 2.2); cutScene.add(...pulses, spot);
const BRAIN = V(0, 21.5, -12);
function pulseAt(curve, k) { pulses.forEach((m, i) => { const q = k - Math.max(0, i - 1) * .028; /* white core + a long fat violet tail */ m.visible = k > 0 && k < 1.04 && q >= 0; if (m.visible) m.position.copy(curve.getPointAt(clamp(q))); }); }
function drawCut(t, p, L) {
  shapeIrisCut(p / 2); const ring2 = clamp((t - 21.9) / .5) * (1 - ss(29.9, 30.3, t)), a = (t - 17.49) * 1.4;
  mRing.forEach(m => m.emissiveIntensity = .3 + 1.5 * ring2 * clamp(-dPupil(t) + .4));
  cam.fov = 30; cam.position.set(118 * Math.cos(.3 + a * .01), 6, 118 * Math.sin(.3 + a * .01)); cam.up.set(0, 1, 0); cam.lookAt(0, 4.5, -3); cam.setViewOffset(W, H, 10, 150, W, H); cam.updateProjectionMatrix();
  const on = clamp((L - .06) / .94); cHemi.intensity = .35 + .8 * on; cKey.intensity = .6 + 1.8 * on; renderer.toneMappingExposure = 1;
  flood.visible = thru.visible = spot.visible = on > .02; flood.scale.set(7.2, 7.2, 34); flood.position.z = 9.35 + 17; flood.material.uniforms.uA.value = .22 * on;
  thru.scale.set(p / 2, p / 2, 20.1); thru.position.z = 9.2 - 10.05; thru.material.uniforms.uA.value = 1.1 * on; spot.position.set(0, 0, -10.6); spot.scale.setScalar(1 + .25 * p); spot.material.opacity = on;
  if (t < 21) pulseAt(nerveCurve, (t - 19.45) / .95); else pulseAt(backCurve, (t - 21.2) / 1.05);
  Object.assign(state, { brainGlow: Math.max(0, 1 - Math.abs(t - 20.45) / .6) });
  return cutScene; }

const state = {};   // what the 2D overlay needs this frame
function draw3D(t) {
  const sh = shotAt(t), id = sh.id, p = pupilMm(t), L = light(t);
  eyeDefaults(t, p); setLight(L); Object.assign(state, { id, p, L, brainGlow: 0 });
  if (id === 'cutaway' || id === 'trickle') return drawCut(t, p, L);
  const [aR, aS] = act(t), dx = .3 * Math.sin(t * .6), dy = .25 * Math.cos(t * .5), CM = [V(dx, dy, 40), V(dx, dy, Z0)];   // CM: one camera for both measures (pan only), so 2 mm and 8 mm share a scale
  if (id === 'hero') look(V(0, 0, mix(46, 41.5, ss(0, 3.9, t))), V(0, 0, Z0));
  else if (id === 'mirror') look(V(0, 0, mix(58, 46, ss(49.67, DUR, t))), V(0, 0, Z0));   // ends at z 46, the opening framing, so the video loops
  else if (id === 'dive') { const e = ss(3.9, 6.2, t);   // push in and tilt ~11 deg: the whole hole stays in frame and its inner wall shows depth
    fundus.visible = true; fundus.material.opacity = e; look(V(mix(0, 6.2, e), mix(0, -4.8, e), mix(41.5, 37, e)), V(0, 0, Z0)); }
  else if (id === 'iris') { const e = ss(6.86, 8.5, t);   // pull back until the whole iris fits, then highlight it on "coloured part"
    fundus.visible = true; fundus.material.opacity = 1 - e; irisMat.emissiveIntensity = .55 * ss(8.55, 8.95, t) * (1 - ss(10.3, 10.69, t)); const d = ss(8.5, 10.69, t); look(V(mix(6.2, .3, e) - 1.2 * d, mix(-4.8, -.3, e) + .6 * d, mix(37, 54, e) - 2 * d), V(0, 0, Z0)); }   // after the pull-back, keep drifting in towards the fibres while the highlight is on
  else if (id === 'xray') { const o = ss(10.69, 17.49, t); xray(ss(10.9, 11.9, t), ss(12.85, 13.3, t) * (1 - .55 * ss(14.6, 15.1, t)), ss(14.7, 15.2, t));
    look(V(mix(5, -3, o), mix(-7, -5, o), 33), V(0, .3, Z0), 175, 30); }
  else if (id === 'squeeze') { xray(1, .35 + .65 * aR + .3 * ss(22.6, 22.9, t), .15); Object.assign(state, { cord: p / 2 + .45 });
    look(V(-4 + .5 * (t - 22.49), 4.5, 40 - .4 * (t - 22.49)), V(0, .6, Z0), 175, 30); }
  else if (id === 'release') { const k = ss(30.5, 31.1, t); xray(1, .9 * (1 - k), aS * ss(31.3, 31.6, t)); look(V(mix(4, 2, ss(30.43, 33.93, t)), 5.5, 40), V(0, .2, Z0), 175, 30); }
  else if (id === 'measure2' || id === 'measure8' || id === 'compare') look(...CM, 175, 30);
  else if (id === 'trigger') { const o = ss(40.26, 42.0, t), s = t > 43.3 ? 2 * Math.exp(-(t - 43.3) * 5) * Math.sin((t - 43.3) * 48) : 0, q = 4 * ss(43.3, 44.2, t);   // near-frontal push-in; a short jolt on "fear"
    cornea.material.envMapIntensity *= .3; wall.visible = false; /* close and frontal: the inner wall and glare read as a second disc */ look(V(mix(-5, -3, o) + .45 * s, mix(2, 1.5, o) + .3 * s, mix(35, 29, o) - q), V(.25 * s, 0, Z0), 175, 30); }
  else if (id === 'both') { const o = ss(46.12, 49.67, t), lift = 3.2 * ss(46.12, 46.8, t); xray(1, aR, aS); irisGhostMat.opacity = .42; iris.position.z = irisGhost.position.z = lift;
    [lids, lashes, cornea].forEach(m => m.visible = false); uLid.value = 0; look(V(mix(21, 17, o), mix(-13, -10, o), 31), V(0, 0, Z0 + 1.2), 175, 30); }
  return scene;
}

// ---------- compositing: bloom, captions, labels ----------
const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType })); comp.setSize(W, H);
const rp = new RenderPass(scene, cam), bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .35, .5, .92); comp.addPass(rp); comp.addPass(bloom); comp.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.append(out); const g = out.getContext('2d'); window.__out = out;
const groups = []; { let cur = []; for (const w of words) { cur.push(w); if (cur.length === 4 || /[.,?!]$/.test(w.text)) { groups.push(cur); cur = []; } } if (cur.length) groups.push(cur);
  g.font = '800 74px "Segoe UI", Arial'; const wide = G => G.reduce((a, w) => a + g.measureText(w.text + ' ').width, 0) > 800;   // keep captions clear of the right-hand buttons
  for (let i = groups.length - 1; i >= 0; i--) if (groups[i].length >= 4 && wide(groups[i])) groups.splice(i, 1, groups[i].slice(0, 2), groups[i].slice(2)); }
const text = (s, x, y, px, col, al = 'center', a = 1) => { g.globalAlpha = a; g.font = `800 ${px}px "Segoe UI", Arial`; g.textAlign = al; g.lineJoin = 'round'; g.lineWidth = px * .2; g.strokeStyle = 'rgba(0,10,30,.85)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1; };
const LAST = words[words.length - 1].end;
const proj = (x, y, z) => { const q = V(x, y, z).project(cam); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; };
const hex = c => '#' + c.getHexString();
function label(s, tx, ty, al, anc, col, a) { if (a <= 0) return; g.globalAlpha = a;
  if (anc) { const [x, y] = proj(...anc); g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(tx + (al === 'left' ? 10 : -10), ty + 14); g.lineTo(x, y); g.stroke(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); }
  g.font = '800 50px "Segoe UI", Arial'; const tw = g.measureText(s).width, x0 = al === 'left' ? tx : al === 'right' ? tx - tw : tx - tw / 2;
  g.fillStyle = 'rgba(4,10,26,.82)'; g.beginPath(); g.roundRect(x0 - 18, ty - 50, tw + 36, 68, 16); g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1; text(s, tx, ty, 50, col, al, a); }
function circle(r, z, col, a, w = 4, dash = []) { if (a <= 0) return; g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; g.beginPath();
  for (let i = 0; i <= 96; i++) { const an = i / 96 * TAU, [x, y] = proj(r * Math.cos(an), r * Math.sin(an), z); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.restore(); }
function measure(p, s, a) { if (a <= 0) return; const [x0, y0] = proj(-p / 2, 0, Z0 + .45), [x1] = proj(p / 2, 0, Z0 + .45), w = (x1 - x0) * ss(0, .6, a);
  g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = 6; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 8; const xm = (x0 + x1) / 2;
  g.beginPath(); g.moveTo(xm - w / 2, y0); g.lineTo(xm + w / 2, y0); for (const x of [xm - w / 2, xm + w / 2]) { g.moveTo(x, y0 - 26); g.lineTo(x, y0 + 26); } g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1;
  text(s, xm, y0 - 50, 72, '#ffffff', 'center', a); }
function arrow(x0, y0, x1, y1, col, a) { const an = Math.atan2(y1 - y0, x1 - x0); g.globalAlpha = a; g.strokeStyle = g.fillStyle = col; g.lineWidth = 22; g.shadowColor = 'rgba(0,8,24,.95)'; g.shadowBlur = 12; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - 48 * Math.cos(an), y1 - 48 * Math.sin(an)); g.stroke();
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - 80 * Math.cos(an - .5), y1 - 80 * Math.sin(an - .5)); g.lineTo(x1 - 80 * Math.cos(an + .5), y1 - 80 * Math.sin(an + .5)); g.fill(); g.globalAlpha = 1; g.shadowBlur = 0; }
function brain(x, y, s, glow) { g.save(); g.translate(x, y); g.scale(s, s); if (glow > 0) { g.shadowColor = hex(PULSE); g.shadowBlur = 60 * glow; }
  const blobs = [[-60, -10, 52], [-15, -38, 55], [38, -30, 52], [70, 5, 42], [20, 20, 55], [-40, 28, 45]]; g.fillStyle = `rgb(${mix(226, 240, glow)},${mix(176, 220, glow)},${mix(196, 255, glow)})`;
  g.beginPath(); blobs.forEach(([bx, by, r]) => { g.moveTo(bx + r, by); g.arc(bx, by, r, 0, TAU); }); g.fill(); g.shadowBlur = 0; g.fillStyle = '#c99aa9'; g.beginPath(); g.ellipse(48, 70, 22, 34, -.4, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(120,60,85,.75)'; g.lineWidth = 5; g.lineCap = 'round'; [[-95, -5, -50, -30, -10, 5], [-30, -70, 0, -40, -20, -5], [20, -65, 40, -40, 25, -10], [50, -30, 85, -15, 70, 25], [-70, 30, -35, 10, -5, 40], [5, 0, 30, 15, 50, 45], [-40, -40, -60, -20, -80, -35]].forEach(([a1, b1, a2, b2, a3, b3]) => { g.beginPath(); g.moveTo(a1, b1); g.quadraticCurveTo(a2, b2, a3, b3); g.stroke(); });
  g.restore(); }
function compare(t) { g.fillStyle = 'rgba(3,7,16,.86)'; g.fillRect(0, 0, W, H); const k = 66, cx = 540, cy = 790, R = 4 * k, appear = ss(36.55, 36.9, t), LIGHT = '#fff1c2';
  g.save(); g.shadowColor = 'rgba(255,230,160,.8)'; g.shadowBlur = 40 + 14 * Math.sin(t * 3); g.globalAlpha = appear; g.fillStyle = 'rgba(255,241,194,.16)'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill(); g.restore();
  g.globalAlpha = appear; g.strokeStyle = LIGHT; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke(); g.globalAlpha = 1; text('8 mm', cx + R * .74, cy - R * .8, 76, '#ffffff', 'left', appear);
  const sx = 210, sy = 300; g.globalAlpha = appear; g.fillStyle = LIGHT; g.beginPath(); g.arc(sx, sy, k, 0, TAU); g.fill(); g.globalAlpha = 1; text('2 mm', sx + k + 24, sy + 26, 76, '#ffffff', 'left', appear);
  const row = ss(36.8, 36.95, t) * (1 - ss(37.95, 38.2, t));   // four times wider: four small discs span the big one
  for (let i = 0; i < 4; i++) { const e = ss(36.8 + i * .05, 37.0 + i * .05, t), x = mix(sx, cx + (2 * i - 3) * k, e), y = mix(sy, cy, e); if (row > 0) { g.globalAlpha = row; g.fillStyle = LIGHT; g.beginPath(); g.arc(x, y, k * .97, 0, TAU); g.fill(); g.globalAlpha = 1; } }
  text('4× wider', cx, cy + R + 110, 72, '#ffffff', 'center', ss(36.95, 37.15, t) * (1 - ss(37.95, 38.2, t)));
  // sixteen times the light: rings at 1, 2, 3, 4 mm cut into 1 + 3 + 5 + 7 cells, each the area of the 2 mm disc
  const cells = []; for (let n = 0; n < 4; n++) for (let c = 0; c < 2 * n + 1; c++) cells.push([n, c]);
  const grid = ss(38.0, 38.3, t); if (grid > 0) cells.forEach(([n, c], i) => { const on = ss(38.25 + i * .05, 38.35 + i * .05, t), a0 = -PI / 2 + c / (2 * n + 1) * TAU + n * .4, a1 = a0 + TAU / (2 * n + 1);
    g.beginPath(); if (n === 0) g.arc(cx, cy, k, 0, TAU); else { g.arc(cx, cy, (n + 1) * k, a0, a1); g.arc(cx, cy, n * k, a1, a0, true); g.closePath(); }
    g.globalAlpha = grid * (.15 + .85 * on); g.fillStyle = LIGHT; g.fill(); g.globalAlpha = grid; g.strokeStyle = '#0a1430'; g.lineWidth = 5; g.stroke(); g.globalAlpha = 1; });
  const cnt = Math.round(clamp((t - 38.25) / (15 * .05 + .1)) * 16); if (grid > 0 && cnt > 0) text(cnt === 16 ? '16× more light' : `${cnt}`, cx, cy + R + 110, 72, '#ffffff', 'center', grid); }
function overlay(t) { const { id, p } = state;
  if (id === 'dive' || id === 'iris') circle(p / 2 + .05, Z0 + .42, '#ffffff', ss(4.4, 4.7, t) * (1 - ss(8.3, 8.6, t)));   // the hole, outlined
  if (id === 'dive') label('PUPIL', 540, 250, 'center', null, '#ffffff', ss(4.4, 4.7, t) * (1 - ss(6.3, 6.7, t)));
  if (id === 'iris') { const h = ss(8.55, 8.95, t) * (1 - ss(10.3, 10.69, t)); circle(RI - .05, Z0 + .05, '#ffe9a8', h, 5); circle(p / 2 + .1, Z0 + .42, '#ffe9a8', h, 5);
    label('IRIS', 800, 250, 'center', [3.2, 3.2, Z0 + .3], '#ffffff', ss(9.75, 10.0, t) * (1 - ss(10.4, 10.65, t))); }
  if (id === 'xray') { const r = p / 2 + .5, as = 35 / 180 * PI; label('RING MUSCLE', 70, 290, 'left', [r * Math.cos(2.4), r * Math.sin(2.4), Z0 + .05], hex(RING), ss(13.15, 13.45, t));
    label('SPOKE MUSCLE', 1010, 230, 'right', [5.1 * Math.cos(as), 5.1 * Math.sin(as), Z0 - .05], hex(SPOKE), ss(15.05, 15.35, t)); }
  if (id === 'squeeze') { const rc = state.cord, gth = clamp((3.2 - rc) / 1), z = Z0 + .5, d = .22, pts = [], a = ss(22.55, 22.8, t);   // drawstring: one cord round the hole, both ends through one bead, tails pulled down
    for (let i = 0; i <= 96; i++) { const an = -PI / 2 + d + i / 96 * (TAU - 2 * d); pts.push(proj(rc * Math.cos(an), rc * Math.sin(an), z)); }
    const by = -rc - .55, B = proj(0, by, z), tails = [[.45, by - 1.1 - .8 * gth], [-.45, by - 1.1 - .8 * gth]].map(([x, y]) => proj(x, y, z));
    g.save(); g.globalAlpha = a; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(150,20,70,.55)'; g.lineWidth = 4 + 3 * gth;   // gathered folds across the ring, deeper as the cord tightens
    for (let i = 0; i < 30; i++) { const an = -PI / 2 + d + (i + .5) / 30 * (TAU - 2 * d), r1 = rc - .33, r2 = rc + .4, q0 = proj(r1 * Math.cos(an), r1 * Math.sin(an), z), q1 = proj(r2 * Math.cos(an), r2 * Math.sin(an), z); g.beginPath(); g.moveTo(...q0); g.lineTo(...q1); g.stroke(); }
    const cordPath = () => { g.beginPath(); g.moveTo(...tails[0]); g.lineTo(...B); pts.forEach(q => g.lineTo(...q)); g.lineTo(...B); g.lineTo(...tails[1]); };
    g.shadowColor = hex(RING); g.shadowBlur = 24; g.strokeStyle = hex(RING); g.lineWidth = 16; cordPath(); g.stroke(); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; g.setLineDash([14, 12]); cordPath(); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,10,30,.85)'; g.lineWidth = 4; g.beginPath(); g.roundRect(B[0] - 20, B[1] - 14, 40, 30, 10); g.fill(); g.stroke(); g.restore(); }
  if (id === 'measure2') measure(p, '2 mm', ss(26.4, 26.58, t));
  if (id === 'measure8') measure(p, '8 mm', ss(35.3, 35.6, t));
  if (id === 'release') { const a = ss(31.4, 31.7, t) * (1 - ss(33.4, 33.9, t)); for (let i = 0; i < 4; i++) { const an = (i + .5) / 4 * TAU, r0 = p / 2 + .5, [x0, y0] = proj(r0 * Math.cos(an), r0 * Math.sin(an), Z0), [x1, y1] = proj((r0 + 1.8) * Math.cos(an), (r0 + 1.8) * Math.sin(an), Z0); /* diagonals: clear of the frame top and the caption */ arrow(x0, y0, x1, y1, '#ffe14d', a); } }
  if (id === 'compare') compare(t);
  if (id === 'mirror') { const k = 1 + 2.4 * ss(52.9, 54.3, t), m = .3 + .7 * state.L, X0 = 70, Y0 = 130, X1 = 1010, Y1 = 1400;   // a bathroom mirror on a wall; we move through it before the end
    if (k < 3.3) { g.save(); g.translate(540, 780); g.scale(k, k); g.translate(-540, -780);
      g.beginPath(); g.rect(-3000, -3000, 7080, 7920); g.roundRect(X0, Y0, X1 - X0, Y1 - Y0, 44); g.fillStyle = `rgb(${58 * m},${70 * m},${80 * m})`; g.fill('evenodd');
      g.lineJoin = 'round'; g.strokeStyle = `rgb(${200 * m},${204 * m},${212 * m})`; g.lineWidth = 34; g.beginPath(); g.roundRect(X0, Y0, X1 - X0, Y1 - Y0, 44); g.stroke();
      g.strokeStyle = 'rgba(0,8,20,.7)'; g.lineWidth = 4; g.beginPath(); g.roundRect(X0 - 17, Y0 - 17, X1 - X0 + 34, Y1 - Y0 + 34, 60); g.stroke();
      g.strokeStyle = `rgba(235,245,255,${.35 + .4 * m})`; g.lineWidth = 3; g.beginPath(); g.roundRect(X0 + 20, Y0 + 20, X1 - X0 - 40, Y1 - Y0 - 40, 30); g.stroke();   // glass edge
      g.beginPath(); g.roundRect(X0 + 17, Y0 + 17, X1 - X0 - 34, Y1 - Y0 - 34, 32); g.clip(); g.globalAlpha = (.07 + .1 * m) * (1 - ss(53.3, 53.9, t)); g.fillStyle = '#fff';   // glass sheen
      for (const [o, w] of [[0, 120], [190, 40]]) { g.beginPath(); g.moveTo(X0 + 120 + o, Y1); g.lineTo(X0 + 120 + o + w, Y1); g.lineTo(X0 + 620 + o + w, Y0); g.lineTo(X0 + 620 + o, Y0); g.fill(); }
      g.restore(); } }
  if (id === 'trigger') { circle(1.75, Z0 + .42, '#ffffff', .85 * ss(41.9, 42.3, t), 4, [16, 12]); circle(p / 2, Z0 + .42, '#ffe14d', ss(41.9, 42.3, t), 7);   // dashed: edge before; solid: edge now   // the pupil's edge before the triggers, so the small widening shows
    const a1 = ss(42.05, 42.3, t) * (1 - ss(43.15, 43.35, t)), a2 = ss(43.3, 43.45, t) * (1 - ss(45.5, 45.9, t));
    if (a1 > 0) { g.save(); g.globalAlpha = a1; g.fillStyle = 'rgba(4,10,26,.85)'; g.strokeStyle = '#8fd3ff'; g.lineWidth = 4; g.beginPath(); g.roundRect(250, 150, 580, 140, 24); g.fill(); g.stroke(); g.restore();
      text('17 × 24 = ?', 540, 248, 76, '#ffffff', 'center', a1); }   // a hard sum: shown as a question, so no answer to get wrong
    if (a2 > 0) { const k = 1 + .3 * Math.exp(-(t - 43.3) * 8), fl = Math.exp(-(t - 43.3) * 4);   // fear: a dark flinch round the edges of the frame (the eye itself is not dimmed), the gap between old and new edge filled, a big "!"
      g.save(); g.globalAlpha = a2 * .8 * fl; const vg = g.createRadialGradient(540, 780, 330, 540, 780, 1150); vg.addColorStop(0, 'rgba(20,0,6,0)'); vg.addColorStop(1, 'rgba(20,0,6,1)'); g.fillStyle = vg; g.fillRect(0, 0, W, 1500); g.restore();
      g.save(); g.translate(540, 250); g.scale(k, k); text('!', 0, 0, 200, '#ff5a4d', 'center', a2); g.restore(); } }
  if (id === 'cutaway' || id === 'trickle') { const [x, y] = proj(BRAIN.x, BRAIN.y, BRAIN.z); brain(x, y, .95, state.brainGlow); }
}
window.__draw = t => {
  rp.scene = draw3D(t); comp.render(); g.drawImage(renderer.domElement, 0, 0, W, H); overlay(t);
  const v = g.createLinearGradient(0, H * .68, 0, H); v.addColorStop(0, 'rgba(0,6,16,0)'); v.addColorStop(.45, 'rgba(0,6,16,.38)'); v.addColorStop(1, 'rgba(0,6,16,.55)'); g.fillStyle = v; g.fillRect(0, H * .68, W, H * .32);
  const grp = t < LAST + .4 && groups.find((G, i) => t >= G[0].start - .04 && t < (groups[i + 1]?.[0].start ?? 1e9) - .04);
  if (grp) { g.font = '800 74px "Segoe UI", Arial'; const t74 = grp.reduce((a, w) => a + g.measureText(w.text + ' ').width, 0), px = Math.min(74, Math.floor(74 * 800 / t74));   // shrink lines wider than ~800 px
    g.font = `800 ${px}px "Segoe UI", Arial`; const ws = grp.map(w => g.measureText(w.text + ' ').width), tot = ws.reduce((a, b) => a + b, 0); let x = (W - tot) / 2 + 8; grp.forEach((w, i) => { text(w.text, x, 1500, px,t >= w.start && t < (grp[i + 1]?.start ?? w.end + .3) ? '#ffe14d' : '#ffffff', 'left'); x += ws[i]; }); }
};
window.__grab = (t, q = .93) => { window.__draw(t); return out.toDataURL('image/jpeg', q).slice(23); };
window.__timeline = { duration: DUR, shots: SHOTS, events: EVENTS };
window.__ready = true;
