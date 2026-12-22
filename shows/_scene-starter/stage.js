// Shared stage for custom three.js Shorts, taken from shows/pupils-custom. Every frame is a pure function of t.
// A show's scene.js imports this as '/starter/stage.js' and calls run({...}). render.mjs in this folder drives it.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { THREE };

export const W = 1080, H = 1920, PI = Math.PI, TAU = 2 * PI;
export const words = await (await fetch('/words.json')).json().then(w => Array.isArray(w) ? w : w.words);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const mix = (a, b, k) => a + (b - a) * k;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const rng = s => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
// keys [[t, value], ...]: holds the first/last value outside, eases between keys
export const curve = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return mix(K[i - 1][1], K[i][1], ss(K[i - 1][0], K[i][0], t)); return K[K.length - 1][1]; };
export const hex = c => '#' + new THREE.Color(c).getHexString();

// ---------- times taken from the spoken words, so a scene survives re-voicing. Case and punctuation are ignored ----------
const norm = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), said = words.map(w => [norm(w.text), w]).filter(x => x[0]);
const find = (phrase, n) => { const q = String(phrase).split(/\s+/).map(norm).filter(Boolean); let k = 0;
  for (let i = 0; q.length && i < said.length; i++) if (q.every((x, j) => said[i + j]?.[0] === x) && ++k === n) return said.slice(i, i + q.length).map(x => x[1]);
  throw new Error(`word times: "${phrase}" (occurrence ${n}) is not in words.json, found ${k}`); };
export const at = (word, n = 1) => find(word, n)[0].start;        // start of the nth time it is spoken
export const end = (word, n = 1) => find(word, n).at(-1).end;     // its end
export const atPhrase = at;                                       // words in a row: start of the first
export const END = words[words.length - 1].end;
// for selfCheck: a quantity fn(t) that may only grow or stay equal between from and to
export const grows = (name, fn, from, to) => { let max = -Infinity, when = from;
  if (!(to > from)) return [`grows("${name}"): needs from < to, got ${from} and ${to}`];
  for (let i = 0, n = Math.ceil((to - from) * 30); i <= n; i++) { const t = Math.min(to, from + i / 30), v = fn(t);
    if (!Number.isFinite(v)) return [`${name} is not a number at ${t.toFixed(2)} s`];
    if (v < max - 1e-9) return [`${name} must only grow but goes down: ${+max.toPrecision(4)} at ${when.toFixed(2)} s, ${+v.toPrecision(4)} at ${t.toFixed(2)} s`];
    if (v > max) { max = v; when = t; } }
  return []; };

// ---------- renderer, camera, environment ----------
export const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setSize(W, H, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.localClippingEnabled = true;
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
window.__gpu = (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown');
let lost = false; renderer.domElement.addEventListener('webglcontextlost', () => lost = true);   // latched: a restored context has lost its textures
export const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);
// off shifts the picture up (pupils used 175) so the subject sits above the captions
export const look = (pos, at, off = 175, fov = 30) => { cam.fov = fov; cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(at); cam.setViewOffset(W, H, 0, off, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// neutral soft studio: grey gradient sky, one large soft key above-left, a weaker fill right. Use: scene.environment = envMap
export const envMap = (() => { const s = new THREE.Scene(); const c = mk(4, 256), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, '#6a6a6a'); l.addColorStop(.5, '#3a3a3a'); l.addColorStop(1, '#1c1c1c'); g.fillStyle = l; g.fillRect(0, 0, 4, 256);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.BackSide })));
  const soft = mk(128, 128), sg = soft.getContext('2d'), r = sg.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.6, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); sg.fillStyle = r; sg.fillRect(0, 0, 128, 128);
  for (const [x, y, z, k, size] of [[-18, 20, 24, 6, 22], [22, 6, 18, 2, 18]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex(soft), color: new THREE.Color(k, k, k), transparent: true })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
  return new THREE.PMREMGenerator(renderer).fromScene(s, .02).texture; })();
export const glowSprite = (() => { const c = mk(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return tex(c); })();
export const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType })); composer.setSize(W, H);
const rp = new RenderPass(new THREE.Scene(), cam);
export const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .35, .5, .92); composer.addPass(rp); composer.addPass(bloom); composer.addPass(new OutputPass());
export const proj = (x, y, z) => { const q = V(x, y, z).project(cam); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; };

// ---------- 2D overlay. Draw words ONLY through text/label/measure (and marks through arrow/circle): check mode reads their rectangles, never raw canvas calls ----------
const out = mk(W, H); document.body.append(out); export const g = out.getContext('2d'); window.__out = out;
let rects = [], marks = 0;
const mark = (x, y) => `${String.fromCharCode(65 + marks++)} at ${x | 0},${y | 0}`;   // the letter (draw order) keeps two marks' reports apart
const FONT = px => `800 ${px}px "Segoe UI", Arial`;
const note = (kind, s, x, y, w, h) => { const m = g.getTransform(), xs = [], ys = [];   // record the on-screen box (after any scale/translate)
  for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { xs.push(m.a * px + m.c * py + m.e); ys.push(m.b * px + m.d * py + m.f); }
  rects.push({ kind, s: String(s), x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }); };
const ink = (s, x, y, px, col, al, a) => { g.globalAlpha = clamp(a); g.font = FONT(px); g.textAlign = al; g.lineJoin = 'round'; g.lineWidth = px * .2; g.strokeStyle = 'rgba(0,10,30,.85)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1;
  const m = g.measureText(s), sw = px * .1; return [x - m.actualBoundingBoxLeft - sw, y - m.actualBoundingBoxAscent - sw, m.actualBoundingBoxLeft + m.actualBoundingBoxRight + 2 * sw, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + 2 * sw]; };
const seen = a => a >= .1;   // near-invisible items (fading in/out) are not checked
let asked = {}; const ask = (s, a) => { asked[s] = Math.max(asked[s] ?? 0, clamp(a)); };   // every text/label this frame wanted, with its opacity (0 too)
// a drawn line, noted as small boxes along it (one big box would flag everything inside a ring or beside a diagonal); r = half width
const trace = (kind, s, pts, r) => { for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 16) || 1;
  for (let j = 0; j <= n; j++) note(kind, s, mix(ax, bx, j / n) - r, mix(ay, by, j / n) - r, 2 * r, 2 * r); } };
export const text = (s, x, y, px, col = '#ffffff', al = 'center', a = 1) => { ask(s, a); if (a <= 0) return; const b = ink(s, x, y, px, col, al, a); if (seen(a)) note('text', s, ...b); };
// anchor: [x, y] in pixels or [x, y, z] in the 3D world; a dot is drawn at the anchor end of the leader line
export function label(s, tx, ty, al = 'center', anchor = null, col = '#ffffff', a = 1) { ask(s, a); if (a <= 0) return; g.globalAlpha = clamp(a);
  if (anchor) { const [x, y] = anchor.length === 3 ? proj(...anchor) : anchor; g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(tx + (al === 'left' ? 10 : -10), ty + 14); g.lineTo(x, y); g.stroke(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); }
  g.font = FONT(50); const tw = g.measureText(s).width, x0 = al === 'left' ? tx : al === 'right' ? tx - tw : tx - tw / 2;
  g.fillStyle = 'rgba(4,10,26,.82)'; g.beginPath(); g.roundRect(x0 - 18, ty - 50, tw + 36, 68, 16); g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1; ink(s, tx, ty, 50, col, al, a);
  if (seen(a)) note('label', s, x0 - 18, ty - 50, tw + 36, 68); }
export function circle(x, y, r, col = '#ffffff', a = 1, w = 4, dash = []) { if (a <= 0) return; g.save(); g.globalAlpha = clamp(a); g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
  const id = mark(x, y); if (seen(a)) trace('circle', id,Array.from({ length: 49 }, (_, i) => [x + r * Math.cos(i / 48 * TAU), y + r * Math.sin(i / 48 * TAU)]), w / 2); g.restore(); }
// bar from x0 to x1 at height y that grows in over the first 60% of a, with its text above
export function measure(x0, x1, y, s, a = 1) { ask(s, a); if (a <= 0) return;const w = (x1 - x0) * ss(0, .6, a), xm = (x0 + x1) / 2; g.save();
  g.globalAlpha = clamp(a); g.strokeStyle = '#fff'; g.lineWidth = 6; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 8;
  g.beginPath(); g.moveTo(xm - w / 2, y); g.lineTo(xm + w / 2, y); for (const x of [xm - w / 2, xm + w / 2]) { g.moveTo(x, y - 26); g.lineTo(x, y + 26); } g.stroke(); g.restore();
  if (seen(a)) note('measure', s, xm - w / 2 - 3, y - 26, w + 6, 52);
  text(s, xm, y - 50, 72, '#ffffff', 'center', a); }
export function arrow(x0, y0, x1, y1, col = '#ffffff', a = 1) { if (a <= 0) return; const an = Math.atan2(y1 - y0, x1 - x0); g.save(); g.globalAlpha = clamp(a); g.strokeStyle = g.fillStyle = col; g.lineWidth = 22; g.shadowColor = 'rgba(0,8,24,.95)'; g.shadowBlur = 12; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - 48 * Math.cos(an), y1 - 48 * Math.sin(an)); g.stroke();
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - 80 * Math.cos(an - .5), y1 - 80 * Math.sin(an - .5)); g.lineTo(x1 - 80 * Math.cos(an + .5), y1 - 80 * Math.sin(an + .5)); g.fill();
  const s = mark(x1, y1); if (seen(a)) { const side = d => [x1 - 80 * Math.cos(an + d), y1 - 80 * Math.sin(an + d)];
    trace('arrow', s, [[x0, y0], [x1 - 48 * Math.cos(an), y1 - 48 * Math.sin(an)]], 11); trace('arrow', s, [[x1, y1], side(-.5), side(.5), [x1, y1], side(0)], 4); }
  g.restore(); }

// ---------- captions (same look as pupils: up to 4 words, split at punctuation, active word yellow, ~800 px wide, y 1500) ----------
const groups = []; { let cur = []; for (const w of words) { cur.push(w); if (cur.length === 4 || /[.,?!]$/.test(w.text)) { groups.push(cur); cur = []; } } if (cur.length) groups.push(cur);
  g.font = FONT(74); const wide = G => G.reduce((a, w) => a + g.measureText(w.text + ' ').width, 0) > 800;   // keep captions clear of the right-hand buttons
  for (let i = groups.length - 1; i >= 0; i--) if (groups[i].length >= 4 && wide(groups[i])) groups.splice(i, 1, groups[i].slice(0, 2), groups[i].slice(2)); }
function captions(t) {
  const v = g.createLinearGradient(0, H * .68, 0, H); v.addColorStop(0, 'rgba(0,6,16,0)'); v.addColorStop(.45, 'rgba(0,6,16,.38)'); v.addColorStop(1, 'rgba(0,6,16,.55)'); g.fillStyle = v; g.fillRect(0, H * .68, W, H * .32);
  const grp = t < END + .4&& groups.find((G, i) => t >= G[0].start - .04 && t < (groups[i + 1]?.[0].start ?? 1e9) - .04); if (!grp) return;
  g.font = FONT(74); const t74 = grp.reduce((a, w) => a + g.measureText(w.text + ' ').width, 0), px = Math.min(74, Math.floor(74 * 800 / t74));   // shrink lines wider than ~800 px
  g.font = FONT(px); const ws = grp.map(w => g.measureText(w.text + ' ').width), tot = ws.reduce((a, b) => a + b, 0); let x = (W - tot) / 2 + 8, box = null;
  grp.forEach((w, i) => { const b = ink(w.text, x, 1500, px, t >= w.start && t < (grp[i + 1]?.start ?? w.end + .3) ? '#ffe14d' : '#ffffff', 'left', 1); x += ws[i];
    box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[0] + b[2]), Math.max(box[3], b[1] + b[3])] : [b[0], b[1], b[0] + b[2], b[1] + b[3]]; });
  note('caption', grp.map(w => w.text).join(' '), box[0], box[1], box[2] - box[0], box[3] - box[1]); }

// ---------- one call per show ----------
// shots [[id, start], ...] (each ends where the next starts); events [[t, sfx, why], ...] for pipeline/mix.py; selfCheck() returns a list of problem strings
// expect [[label or text, t], ...]: check fails unless it is visible at t
export function run({ duration, shots = [], events = [], draw3D, overlay = () => {}, selfCheck = () => [], expect = [] }) {
  window.__expect = expect;
  // inside one synchronous loop isContextLost() stays false after a loss; the framebuffer status asks the GPU itself. Call it after reading pixels too
  window.__alive = t => { if (lost || gl.isContextLost() || gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`WebGL context lost at ${t} s`); };
  window.__draw = t => { rects = []; marks = 0; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; rp.scene = draw3D(t); composer.render();
    window.__alive(t);
    g.drawImage(renderer.domElement, 0, 0, W, H);
    g.save(); overlay(t); g.restore(); captions(t); window.__rects = rects; };
  // the words of one frame { text: opacity }, with every 3D render (also the scene's own) skipped; matrices are updated because overlays may place words by them
  window.__words = t => { asked = {}; const r = renderer.render; renderer.render = () => {};
    try { draw3D(t).updateMatrixWorld(); cam.updateMatrixWorld(); g.save(); overlay(t); g.restore(); } finally { renderer.render = r; } return asked; };
  window.__grab = (t, q = .93) => { window.__draw(t); const s = out.toDataURL('image/jpeg', q).slice(23); window.__alive(t); return s; };
  window.__meta = { duration, shots: shots.map(([id, start], i, a) => ({ id, start, end: a[i + 1]?.[1] ?? duration })), events: events.map(([t, sfx, why]) => ({ t, sfx, why })) };
  try { window.__selfCheck = [].concat(selfCheck() || []).flat().map(String); } catch (e) { window.__selfCheck = ['selfCheck threw: ' + e.message]; }
  window.__ready = true;
}
