// How does a thermometer know the temperature?  Custom scene, thermometer-custom.
// Real build (SOURCES.md): a small liquid-filled bulb at the bottom, fused to a capillary, a scale along the capillary
// (UCSB Lecture Demonstrations 48.03 "Thermometers, liquid"; OpenStax University Physics 2, 1.2). Alcohol dyed red.
// Window thermometers sit on a backing board with the scale printed beside the tube and the tube held by clips.
// Sizes (1 unit = 1 cm): bulb liquid volume ~0.19 cm3, bore radius 0.026 cm. With ethyl alcohol 1100e-6 per degC
// (OpenStax 1.3 Table 1.2): 0.19 * 0.0011 / (pi * 0.026^2) = 0.098 cm per degC, so one tick (1 mm) = 1 degC.
// Scale: 81 ticks, 1 mm apart, longer every 5 and 10. Low mark (cold morning) and high mark (room) are 30 ticks apart.
// No numerals are printed: the script gives no temperatures, so none are shown.
// Glass does not swell (it expands ~40x less, OpenStax 1.3), the column is one unbroken piece (Wikipedia, Liquid-in-glass thermometer).
import { THREE, run, look, V, ss, mix, clamp, rng, envMap, mk, tex, glowSprite, proj, circle, arrow, at, end, atPhrase, END, grows, renderer, bloom, TAU, PI } from '/starter/stage.js';

// ---------------- times from the words ----------------
const T = {
  line: at('line'), coat: at('coat'), meas: atPhrase('measures itself'), thisShot: atPhrase('This thin'), surp: at('surprising'),
  bulbShot: atPhrase('At the bottom'), glass1: at('glass'), alc: at('alcohol'), dyed: at('dyed'),
  warmShot: at('When'), warmer: at('warmer'), energy: at('energy'), intoBulb: at('bulb', 2),
  inside: at('Inside'), faster: at('faster'), spread: at('spread'), apart: end('apart'),
  roomShot: at('So'), room: at('room'), glass2: at('glass', 2), farLess: atPhrase('far less'), forced: atPhrase('forced up'),
  keeps: atPhrase('Energy keeps'), bulbAir: atPhrase('the bulb and the air'), same: atPhrase('same temperature'),
  thenShot: at('Then'), stops: at('stops'), own: atPhrase('own temperature'), airs: at("air's"),
  nowShot: atPhrase('Now carry'), carry: at('carry'), cold: at('cold'),
  outShot: atPhrase('Energy flows out'), flowsOut: atPhrase('flows out'), parts2: at('particles', 2), slow: at('slow'), shrinks: at('shrinks'),
  trip: at('But'), why: at('why'), far2: at('far', 2),
  cube: atPhrase('For each'), degree: at('degree'), thous: at('thousandth'), volume: at('volume'),
  alc6: atPhrase('alcohol changes by'), byCut: atPhrase('by a little'),
  squeeze: at('Squeezed'), thin2: atPhrase('thin tube'), moves: at('moves'), longWay: atPhrase('long way'),
  sinkShot: atPhrase('The red line sinks'), sinks: at('sinks'), stops2: at('stops', 2), matches: at('matches'), coldAir: atPhrase('cold air'),
  time: at('Time'),
};
const DUR = +(END + 2.5).toFixed(2);

// ---------------- key quantities ----------------
const Q = {
  L0: -1.5,             // low mark: cold morning (column top, cm on the thermometer)
  L1: 1.5,              // high mark: warm room, 30 ticks higher
  tick: .1,             // 1 mm per tick = 1 degC (see header)
  bulbY: -4.3, bulbA: .32, bulbB: .58,     // glass bulb: centre, radius, half height
  liqA: .285, liqB: .535, bore: .026, tubeR: .13, tubeTop: 4.95, neckY: -3.55,
  spreadWarm: 1.3,      // particle spacing factor when warm (particles keep their radius)
  hShrink: Q_L1 => Q_L1 - .3, // after "shrinks back, just a little": 3 ticks down
  hSqueeze: -1.5 + 1.3,       // after "moves the line a long way" (direction.md: the line drops on "Squeezed into a thin tube")
};
// column top h(t): rises on "forced up the tube", stops dead on "stops", dips a little on "shrinks back",
// drops on "moves the line a long way", and sinks the rest on "sinks", stopping dead on the 2nd "stops"
// moving from the first frame (brisk start), still moving right up to the stop (dead stop); k clamped before any power
const brisk = k => { const c = clamp(k); return Math.pow(c, .8) * ss(0, .08, c); };
function h(t) {
  if (t < T.forced) return Q.L0 + .15 * ss(T.room, T.forced, t);
  if (t < T.flowsOut) { const k = (t - T.forced) / (T.stops - T.forced); return Q.L0 + .15 + (Q.L1 - Q.L0 - .15) * brisk(k); }
  const hs = Q.hShrink(Q.L1);
  if (t < T.trip) return mix(Q.L1, hs, ss(T.flowsOut, T.trip, t));
  if (t < T.moves) return hs;
  if (t < T.sinks) return mix(hs, Q.hSqueeze, ss(T.moves, T.longWay + .35, t));
  const k = (t - T.sinks) / (T.stops2 - T.sinks); return Q.hSqueeze + (Q.L0 - Q.hSqueeze) * brisk(k);
}
// particle spacing (gaps grow, particles do not) and jiggle speed
const spacing = t => t < T.shrinks ? 1 + (Q.spreadWarm - 1) * ss(T.spread, T.apart + .3, t) : Q.spreadWarm - (Q.spreadWarm - 1) * ss(T.shrinks, T.shrinks + 1.3, t);
const omega = t => t < T.slow ? 3 + 6 * ss(T.faster, T.faster + .5, t) : 9 - 6.5 * ss(T.slow, T.slow + .7, t);
const PH = [0]; for (let i = 1; i <= Math.ceil(DUR * 60) + 2; i++) PH.push(PH[i - 1] + omega((i - .5) / 60) / 60);
const phase = t => { const x = clamp(t, 0, DUR) * 60, i = Math.floor(x); return mix(PH[i], PH[i + 1], x - i); };
// warm room (1) or cold outdoors (0); thermometer position
const warmth = t => t < T.warmShot ? 0 : t < T.carry ? 1 : 1 - ss(T.carry + .5, T.cold + .3, t);
const thermX = t => t < T.warmShot ? 0 : t < T.carry ? -40 : mix(-40, 0, ss(T.carry, T.cold + .2, t));
const inFlow = t => ss(T.energy, T.energy + .5, t) * (1 - .55 * ss(T.keeps, T.same, t)) * (1 - ss(T.same, T.same + .9, t));
const outFlow = t => ss(T.flowsOut, T.flowsOut + .4, t) * (1 - ss(T.sinkShot - 1, T.stops2, t));
const frostK = t => t < T.warmShot ? 1 : ss(T.coldAir, T.coldAir + 1.2, t);
const gust = t => ss(T.coat, T.coat + .8, t) * (1 - ss(END + .5, END + 1.6, t));

// ---------------- scene ----------------
const scene = new THREE.Scene(); scene.environment = envMap; scene.background = new THREE.Color('#1a2433');
const fog = new THREE.Fog('#3a070b', 1000, 2000); scene.fog = fog;
renderer.toneMappingExposure = 1; bloom.strength = .32;
const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(-5, 7, 9); scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight('#ffffff', 2); rim.position.set(4, 3, -7); scene.add(rim); scene.add(rim.target);
const hemi = new THREE.HemisphereLight('#cfe0ff', '#202228', .7); scene.add(hemi);
const COLD = { key: new THREE.Color('#d2e3ff'), rim: new THREE.Color('#a9ccff'), sky: new THREE.Color('#bcd4f5') };
const WARM = { key: new THREE.Color('#ffc07e'), rim: new THREE.Color('#ff9a52'), sky: new THREE.Color('#ffcf9a') };

// ----- backdrops: the outside of a frosty house window, and the warm room behind it -----
const PPU = 25.6, BW = 40, BH = 60;
const cv = (wx, wy, cx) => [512 + (wx - cx) * PPU, 768 - wy * PPU];
function windowCanvas() {
  const c = mk(1024, 1536), g = c.getContext('2d'), r = rng(11), P = (x, y) => cv(x, y, 0);
  // painted siding
  g.fillStyle = '#4d5c72'; g.fillRect(0, 0, 1024, 1536);
  for (let y = -30; y < 30; y += 1.1) { const [, py] = P(0, y); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, py - 3, 1024, 3); g.fillStyle = 'rgba(0,0,20,.22)'; g.fillRect(0, py, 1024, 5); }
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${.03 + .04 * r()})`; g.fillRect(r() * 1024, r() * 1536, 2, 2); }
  // frame
  const [fx0, fy0] = P(-7.8, 12), [fx1, fy1] = P(7.8, -13);
  g.fillStyle = '#dfe5ec'; g.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
  const panes = [[-7, 3.25, 2.8 + .25, 11.2], [3.25 + .45, 7, 2.8 + .25, 11.2], [-7, 3.25, -12.2, 2.8 - .2], [3.25 + .45, 7, -12.2, 2.8 - .2]];
  for (const [x0, x1, y0, y1] of panes) {
    const [a, b] = P(x0, y1), [cx, d] = P(x1, y0), w = cx - a, hh = d - b;
    g.save(); g.beginPath(); g.rect(a, b, w, hh); g.clip();
    const gr = g.createLinearGradient(0, b, 0, d); gr.addColorStop(0, '#34415a'); gr.addColorStop(1, '#222b3c'); g.fillStyle = gr; g.fillRect(a, b, w, hh);
    const [lx, ly] = P(-3.5, 5.5), lg = g.createRadialGradient(lx, ly, 0, lx, ly, 7 * PPU); lg.addColorStop(0, 'rgba(255,190,110,.75)'); lg.addColorStop(.35, 'rgba(240,140,70,.35)'); lg.addColorStop(1, 'rgba(240,140,70,0)'); g.fillStyle = lg; g.fillRect(a, b, w, hh);
    // haze from the edges (frost grows from the frame inwards)
    for (const [gx0, gy0, gx1, gy1] of [[a, 0, a + 2.8 * PPU, 0], [a + w, 0, a + w - 2.8 * PPU, 0], [0, d, 0, d - 3.2 * PPU], [0, b, 0, b + 2.2 * PPU]]) {
      const e = g.createLinearGradient(gx0, gy0, gx1, gy1); e.addColorStop(0, 'rgba(225,238,255,.62)'); e.addColorStop(1, 'rgba(225,238,255,0)'); g.fillStyle = e; g.fillRect(a, b, w, hh); }
    g.fillStyle = 'rgba(210,228,250,.12)'; g.fillRect(a, b, w, hh);
    // ice ferns
    const fern = (x, y, an, len, dep, lw) => { const st = 6; let px = x, py = y;
      for (let i = 1; i <= st; i++) { const nx = x + Math.cos(an) * len * i / st + (r() - .5) * 1.5, ny = y + Math.sin(an) * len * i / st + (r() - .5) * 1.5;
        g.lineWidth = lw * (1 - i / (st + 2)); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
        if (dep > 0 && i < st) for (const s of [-1, 1]) fern(nx, ny, an + s * (.9 + .3 * r()), len * (.32 + .12 * r()), dep - 1, lw * .7);
        px = nx; py = ny; } };
    for (let i = 0; i < 70; i++) { const side = Math.floor(r() * 4); let x, y, an;
      if (side === 0) { x = a; y = b + r() * hh; an = (r() - .5) * 1.4; } else if (side === 1) { x = a + w; y = b + r() * hh; an = PI + (r() - .5) * 1.4; }
      else if (side === 2) { x = a + r() * w; y = d; an = -PI / 2 + (r() - .5) * 1.4; } else { x = a + r() * w; y = b; an = PI / 2 + (r() - .5) * 1.4; }
      g.strokeStyle = `rgba(236,246,255,${.35 + .4 * r()})`; fern(x, y, an, (1 + 2.6 * r()) * PPU, 2, 1.6 + 1.6 * r()); }
    for (let i = 0; i < 2500; i++) { const x = a + r() * w, y = b + r() * hh, e = Math.min(x - a, a + w - x, y - b, b + hh - y) / PPU;
      if (r() < Math.exp(-e / 1.6)) { g.fillStyle = `rgba(240,248,255,${.25 + .5 * r()})`; g.fillRect(x, y, 1.5, 1.5); } }
    // snow drift in the bottom corner of each pane
    g.fillStyle = 'rgba(244,248,255,.95)'; g.beginPath(); g.moveTo(a, d); for (let x = 0; x <= w; x += 8) g.lineTo(a + x, d - (10 + 14 * Math.exp(-((x / w - .15) ** 2) * 6) + 6 * Math.sin(x * .05)) * .9); g.lineTo(a + w, d); g.fill();
    g.restore(); }
  // frame shading: bevel lines, snow on sill and transom
  g.strokeStyle = 'rgba(60,70,90,.45)'; g.lineWidth = 3; for (const [x0, x1, y0, y1] of panes) { const [a, b] = P(x0, y1), [cx, d] = P(x1, y0); g.strokeRect(a, b, cx - a, d - b); }
  const [sx0, sy] = P(-8.6, -13), [sx1] = P(8.6, -13); g.fillStyle = '#c9d2dc'; g.fillRect(sx0, sy, sx1 - sx0, 18); g.fillStyle = '#f4f8ff'; g.beginPath(); g.moveTo(sx0, sy);
  for (let x = sx0; x <= sx1; x += 10) g.lineTo(x, sy - 14 - 8 * Math.sin(x * .02) - 5 * r()); g.lineTo(sx1, sy); g.fill();
  const [tx0, ty] = P(-7, 3.05), [tx1] = P(7, 3.05); g.fillStyle = '#f4f8ff'; g.beginPath(); g.moveTo(tx0, ty); for (let x = tx0; x <= tx1; x += 10) g.lineTo(x, ty - 6 - 4 * Math.sin(x * .03)); g.lineTo(tx1, ty); g.fill();
  return c;
}
function roomCanvas() {
  const raw = mk(1024, 1536), g = raw.getContext('2d'), r = rng(23), P = (x, y) => cv(x, y, -40);
  const gr = g.createLinearGradient(0, 0, 0, 1536); gr.addColorStop(0, '#5e3119'); gr.addColorStop(1, '#2e170c'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1536);
  for (let x = 0; x < 1024; x += 34) { g.fillStyle = 'rgba(255,210,150,.05)'; g.fillRect(x, 0, 10, 1536); }
  const [, wy] = P(0, -6); g.fillStyle = '#3a1d0e'; g.fillRect(0, wy, 1024, 1536 - wy); g.fillStyle = 'rgba(255,200,140,.18)'; g.fillRect(0, wy, 1024, 6);
  // bookshelf
  const [bx0, by0] = P(-31.5, 9), [bx1, by1] = P(-25, -9); g.fillStyle = '#24120a'; g.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
  for (let s = 0; s < 5; s++) { const yb = by0 + (s + 1) * (by1 - by0) / 5; let x = bx0 + 8; while (x < bx1 - 14) { const bw = 8 + r() * 12, bh = (by1 - by0) / 5 * (.6 + .3 * r());
    g.fillStyle = ['#7a2e22', '#2f4a5a', '#8a6a2a', '#4a5a2e', '#6a3a5a', '#a0783a'][Math.floor(r() * 6)]; g.fillRect(x, yb - bh - 6, bw, bh); x += bw + 2; }
    g.fillStyle = '#3d2112'; g.fillRect(bx0, yb - 6, bx1 - bx0, 8); }
  // picture frame
  const [px0, py0] = P(-38, 6), [px1, py1] = P(-33.5, 2.5); g.fillStyle = '#b08a4a'; g.fillRect(px0 - 8, py0 - 8, px1 - px0 + 16, py1 - py0 + 16); g.fillStyle = '#3c5a6a'; g.fillRect(px0, py0, px1 - px0, py1 - py0);
  // lamp
  const [lx, ly] = P(-46, 3.5); const lg = g.createRadialGradient(lx, ly, 0, lx, ly, 9 * PPU); lg.addColorStop(0, 'rgba(255,230,170,1)'); lg.addColorStop(.12, 'rgba(255,190,110,.85)'); lg.addColorStop(.5, 'rgba(230,120,50,.3)'); lg.addColorStop(1, 'rgba(230,120,50,0)'); g.fillStyle = lg; g.fillRect(0, 0, 1024, 1536);
  g.fillStyle = 'rgba(255,214,150,.95)'; g.beginPath(); g.moveTo(lx - 30, ly - 40); g.lineTo(lx + 30, ly - 40); g.lineTo(lx + 48, ly + 20); g.lineTo(lx - 48, ly + 20); g.fill();
  // string of warm lights
  for (let i = 0; i < 26; i++) { const wx = -58 + i * 1.5, wy2 = 10.5 - 1.2 * Math.sin((i / 25) * PI); const [cx, cy] = P(wx, wy2), b = g.createRadialGradient(cx, cy, 0, cx, cy, 16);
    b.addColorStop(0, 'rgba(255,225,160,.95)'); b.addColorStop(.5, 'rgba(255,170,80,.45)'); b.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = b; g.fillRect(cx - 16, cy - 16, 32, 32); }
  const c = mk(1024, 1536), g2 = c.getContext('2d'); g2.filter = 'blur(5px)'; g2.drawImage(raw, 0, 0); return c;
}
const backMat = c => new THREE.MeshBasicMaterial({ map: tex(c), toneMapped: false });
const outBack = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), backMat(windowCanvas())); outBack.position.set(0, 0, -7); scene.add(outBack);
const roomBack = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), backMat(roomCanvas())); roomBack.position.set(-40, 0, -7); scene.add(roomBack);
const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.8, 60, 1.6), new THREE.MeshStandardMaterial({ color: '#d9dfe6', roughness: .6 })); jamb.position.set(-20, 0, -2.5); scene.add(jamb);

// ----- the thermometer -----
const therm = new THREE.Group(); scene.add(therm);
// backing board with the printed scale (ticks only)
const BOARD = { w: 1.7, h: 10.6, y: .15 };
const boardTex = (() => { const pxu = 300 / BOARD.w, c = mk(300, Math.round(BOARD.h * pxu)), g = c.getContext('2d'), r = rng(5);
  const Y = yl => (BOARD.h / 2 - (yl - BOARD.y)) * pxu, X = xl => (xl + BOARD.w / 2) * pxu;
  const gr = g.createLinearGradient(0, 0, 300, 0); gr.addColorStop(0, '#b98d58'); gr.addColorStop(.5, '#d2a870'); gr.addColorStop(1, '#b38552'); g.fillStyle = gr; g.fillRect(0, 0, 300, c.height);
  for (let i = 0; i < 70; i++) { const x0 = r() * 300, a = 2 + r() * 6, f = .002 + r() * .006; g.strokeStyle = `rgba(110,64,28,${.12 + .2 * r()})`; g.lineWidth = .8 + r() * 2.2; g.beginPath();
    for (let y = 0; y <= c.height; y += 20) { const x = x0 + a * Math.sin(y * f + i); y ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  // cream printed plate
  g.fillStyle = '#f3ecdc'; g.beginPath(); g.roundRect(X(-.64), Y(4.9), X(.64) - X(-.64), Y(-3.95) - Y(4.9), 18); g.fill();
  g.strokeStyle = 'rgba(120,90,50,.5)'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#1b1b1b';
  for (let k = 0; k <= 80; k++) { const yl = -3.5 + k * Q.tick, lw = k % 10 === 0 ? 7 : k % 5 === 0 ? 5 : 3, len = k % 10 === 0 ? .27 : k % 5 === 0 ? .2 : .13;
    for (const s of [-1, 1]) { const xa = X(s * .17), xb = X(s * (.17 + len)); g.fillRect(Math.min(xa, xb), Y(yl) - lw / 2, Math.abs(xb - xa), lw); } }
  g.fillRect(X(-.17) - 3, Y(4.5), 3, Y(-3.5) - Y(4.5)); g.fillRect(X(.17), Y(4.5), 3, Y(-3.5) - Y(4.5));
  // hanging hole
  g.fillStyle = '#2a1a0c'; g.beginPath(); g.arc(X(0), Y(5.18), .07 * pxu, 0, TAU); g.fill();
  const t = tex(c); return t; })();
const boardShape = new THREE.Shape(); { const w = BOARD.w / 2, hh = BOARD.h / 2, rr = .28; boardShape.moveTo(-w + rr, -hh); boardShape.lineTo(w - rr, -hh); boardShape.quadraticCurveTo(w, -hh, w, -hh + rr);
  boardShape.lineTo(w, hh - rr); boardShape.quadraticCurveTo(w, hh, w - rr, hh); boardShape.lineTo(-w + rr, hh); boardShape.quadraticCurveTo(-w, hh, -w, hh - rr); boardShape.lineTo(-w, -hh + rr); boardShape.quadraticCurveTo(-w, -hh, -w + rr, -hh); }
const boardGeo = new THREE.ExtrudeGeometry(boardShape, { depth: .1, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3, curveSegments: 10 });
boardTex.repeat.set(1 / BOARD.w, 1 / BOARD.h); boardTex.offset.set(.5, .5);
const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: .5, metalness: 0, envMapIntensity: .7 });
const board = new THREE.Mesh(boardGeo, boardMat); board.position.set(0, BOARD.y, -.52); therm.add(board);   // front face at z = -0.39
// glass: bulb fused to the stem, rounded top
const glassPts = []; { const { bulbY: yc, bulbA: a, bulbB: b } = Q;
  for (let i = 0; i <= 40; i++) { const th = -PI / 2 + i / 40 * (PI * .5 + 1.05); const rr = a * Math.cos(th); if (th > 0 && rr < .16) break; glassPts.push(new THREE.Vector2(Math.max(rr, 0.0001), yc + b * Math.sin(th))); }
  glassPts.push(new THREE.Vector2(.145, -3.62)); glassPts.push(new THREE.Vector2(Q.tubeR, Q.neckY));
  for (let i = 0; i <= 8; i++) { const f = i / 8 * PI / 2; glassPts.push(new THREE.Vector2(Math.max(Q.tubeR * Math.cos(f), .0001), Q.tubeTop + .09 * Math.sin(f))); } }
const glassGeo = new THREE.LatheGeometry(glassPts, 64);
const glassMat = new THREE.MeshPhysicalMaterial({ color: '#f4f9ff', roughness: .03, metalness: 0, transmission: 1, thickness: .35, ior: 1.5, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.6, specularIntensity: 1 });
const glass = new THREE.Mesh(glassGeo, glassMat); therm.add(glass);
const haloMat = new THREE.MeshBasicMaterial({ color: '#9fe2ff', side: THREE.BackSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const halo = new THREE.Mesh(glassGeo, haloMat); halo.scale.set(1.12, 1, 1.12); therm.add(halo);
// white enamel strip behind the bore (makes the red line readable), inside the stem
const stripMat = new THREE.MeshStandardMaterial({ color: '#f2f2ec', roughness: .5, emissive: '#9fdcff', emissiveIntensity: 0 });
const strip = new THREE.Mesh(new THREE.BoxGeometry(.08, Q.tubeTop - Q.neckY, .01), stripMat); strip.position.set(0, (Q.tubeTop + Q.neckY) / 2, -.06); therm.add(strip);
// red alcohol: bulb, neck, one unbroken column
const liqPts = []; { const { bulbY: yc, liqA: a, liqB: b } = Q;
  for (let i = 0; i <= 40; i++) { const th = -PI / 2 + i / 40 * (PI * .5 + 1.2); const rr = a * Math.cos(th); if (th > 0 && rr < .07) break; liqPts.push(new THREE.Vector2(Math.max(rr, .0001), yc + b * Math.sin(th))); }
  liqPts.push(new THREE.Vector2(Q.bore, Q.neckY - .02)); liqPts.push(new THREE.Vector2(Q.bore, Q.neckY + .05)); liqPts.push(new THREE.Vector2(.0001, Q.neckY + .05)); }
const liqMat = new THREE.MeshPhysicalMaterial({ color: '#c8141e', roughness: .22, clearcoat: .8, emissive: '#5a0208', emissiveIntensity: 1, envMapIntensity: 1 });
const liquid = new THREE.Mesh(new THREE.LatheGeometry(liqPts, 48), liqMat); therm.add(liquid);
// The column is drawn after the glass (transparent queue, opacity 1, glass writes no depth), so the transmission blur of the
// glass cannot smear the thin bore into pale pink in wide shots: one solid red line from bulb to top.
glassMat.depthWrite = false;
const colMat = new THREE.MeshStandardMaterial({ color: '#d4121e', roughness: .3, emissive: '#7a0610', emissiveIntensity: 1, transparent: true, opacity: 1 });
const column = new THREE.Mesh(new THREE.CylinderGeometry(Q.bore, Q.bore, 1, 16), colMat); therm.add(column);
const menis = new THREE.Mesh(new THREE.SphereGeometry(Q.bore, 16, 8), colMat); menis.scale.y = .55; therm.add(menis);
// metal clips holding the stem to the board
const metal = new THREE.MeshStandardMaterial({ color: '#cfd3d9', metalness: 1, roughness: .28 });
for (const y of [-2.9, 4.55]) { const arc = new THREE.Mesh(new THREE.TorusGeometry(Q.tubeR + .02, .02, 8, 24, PI), metal); arc.rotation.x = PI / 2; arc.position.y = y; therm.add(arc);
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .4, 8), metal); leg.rotation.x = PI / 2; leg.position.set(s * (Q.tubeR + .02), y, -.2); therm.add(leg);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .03, 16), metal); screw.rotation.x = PI / 2; screw.position.set(s * .34, y, -.38); therm.add(screw); } }
// glow sprites: warm glow in the bulb, mark flash at the tick ends (beside the column, never on it)
const spr = (col, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false })); s.scale.set(size, size, 1); therm.add(s); return s; };
const bulbGlow = spr('#ff8a3a', 1.5); bulbGlow.position.set(0, Q.bulbY, .1);
const markFlash = spr('#ffd27a', .32);
// frost glints on the glass (cold only); twinkle in whole cycles of the video so the loop is seamless
const frost = []; { const r = rng(41); for (let i = 0; i < 46; i++) { const onBulb = i < 20, th = (r() - .5) * 2.2;
  const y = onBulb ? Q.bulbY + (r() - .5) * .9 : -3.4 + r() * 8.2, rad = onBulb ? Q.bulbA * Math.sqrt(Math.max(.05, 1 - ((y - Q.bulbY) / Q.bulbB) ** 2)) : Q.tubeR;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#e8f4ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const sz = .014 + .018 * r(); s.scale.set(sz, sz, 1); s.position.set(Math.sin(th) * (rad + .01), y, Math.cos(th) * (rad + .01)); therm.add(s); frost.push([s, 1 + Math.floor(r() * 6), r() * TAU]); } }

// ----- energy flow: orange in, blue out -----
const NF = 90, TR = 4, flowGeo = new THREE.BufferGeometry(), flowPos = new Float32Array(NF * TR * 3), flowCol = new Float32Array(NF * TR * 3);
flowGeo.setAttribute('position', new THREE.BufferAttribute(flowPos, 3)); flowGeo.setAttribute('color', new THREE.BufferAttribute(flowCol, 3));
const flow = new THREE.Points(flowGeo, new THREE.PointsMaterial({ size: .16, map: glowSprite, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
flow.frustumCulled = false; therm.add(flow);
const flowDir = (() => { const r = rng(77); return Array.from({ length: NF }, () => { const a = r() * TAU, el = (r() - .5) * 1.3; return [V(Math.cos(a) * Math.cos(el), Math.sin(el) * 1.3, Math.sin(a) * Math.cos(el)), r(), .7 + .6 * r()]; }); })();
const ORANGE = new THREE.Color('#ff8a2a'), BLUE = new THREE.Color('#5ab0ff').multiplyScalar(1.8);
function updateFlow(t, kin, kout) {
  for (let i = 0; i < NF; i++) { const [d, s, sp] = flowDir[i];
    for (let j = 0; j < TR; j++) { const o = (i * TR + j) * 3;
      const ti = ((t * .55 * sp + s - j * .035) % 1 + 1) % 1, to = ((t * .5 * sp + s + j * .035) % 1 + 1) % 1;
      const useIn = kin >= kout, tau = useIn ? ti : to, rr = useIn ? 2.4 - 2.0 * tau : .42 + 2.0 * tau, k = (useIn ? kin : kout) * Math.sin(PI * tau) * (1 - j / TR) * (rr > .4 ? 1 : 0);
      flowPos[o] = d.x * rr; flowPos[o + 1] = Q.bulbY + .25 + d.y * rr * .8; flowPos[o + 2] = d.z * rr + .05;
      const c = useIn ? ORANGE : BLUE; flowCol[o] = c.r * k; flowCol[o + 1] = c.g * k; flowCol[o + 2] = c.b * k; } }
  flowGeo.attributes.position.needsUpdate = true; flowGeo.attributes.color.needsUpdate = true; flow.visible = kin + kout > .002;
}

// ----- snow outside (periodic over the video), warm dust motes in the room -----
function pointsCloud(n, seed, box, col, size, opacity) { const r = rng(seed), p = new Float32Array(n * 3), base = [];
  for (let i = 0; i < n; i++) base.push([box[0] + r() * (box[1] - box[0]), r(), box[4] + r() * (box[5] - box[4]), r() * TAU, .6 + .8 * r()]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: glowSprite, color: col, transparent: true, opacity, depthWrite: false, sizeAttenuation: true })); m.frustumCulled = false; scene.add(m);
  return { m, p, base, box, geo }; }
const snowA = pointsCloud(700, 3, [-10, 10, -13, 13, -6.6, -1.2], '#f4f8ff', .085, .85), snowB = pointsCloud(700, 9, [-10, 10, -13, 13, -6.6, -.9], '#f4f8ff', .085, 0);
const dust = pointsCloud(260, 15, [-48, -32, -8, 8, -5, 3], '#ffcf8a', .05, .55);
function updateCloud(c, t, wraps, sway, xoff = 0) { const H = c.box[3] - c.box[2];
  for (let i = 0; i < c.base.length; i++) { const [x, y0, z, ph, sp] = c.base[i], y = (((y0 * H - wraps * H * t / DUR * Math.round(sp * 2) / 2) % H) + H) % H + c.box[2];
    c.p[i * 3] = x + xoff + sway * Math.sin(TAU * 2 * t / DUR + ph + y * .4); c.p[i * 3 + 1] = y; c.p[i * 3 + 2] = z; }
  c.geo.attributes.position.needsUpdate = true; }

// ----- inside the bulb: alcohol particles (radius fixed, only spacing changes) -----
const PW = V(0, 300, 0), partGroup = new THREE.Group(); partGroup.position.copy(PW); scene.add(partGroup);
const partBack = (() => { const c = mk(8, 256), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, '#8a1a22'); l.addColorStop(.5, '#6a0f16'); l.addColorStop(1, '#2c0408'); g.fillStyle = l; g.fillRect(0, 0, 8, 256);
  return new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.BackSide, fog: false, toneMapped: false })); })(); partGroup.add(partBack);
// no overlap: nearest centres >= .6 - 2*.05 (jitter) - 2*.07 (jiggle) = .36 > .34 (diameter), and spacing only scales this up
// The lattice is tilted (no camera looks straight down a row, so spheres do not stack into clumps), then cut to a slab of
// fixed depth facing the cameras. A rotation keeps all distances, so the no-overlap rule above still holds.
const PR = .17, JIT = .1, AMPMAX = .07, ZC = -.75, partBase = []; { const r = rng(99), E = new THREE.Euler(.42, .63, .21);
  for (let i = -8; i <= 8; i++) for (let j = -10; j <= 10; j++) for (let k = -8; k <= 8; k++) {
    const b = V(i * .6 + (r() - .5) * JIT, j * .6 + (r() - .5) * JIT, k * .6 + (r() - .5) * JIT).applyEuler(E), f = [1 + r(), 1 + r(), 1 + r()], a = [r() * TAU, r() * TAU, r() * TAU];
    // thin slab (about two layers deep), so the gaps between spheres read on screen instead of hiding behind deeper layers
    if (b.z > ZC - .7 && b.z < ZC + .7 && Math.abs(b.x) < 4.2 && Math.abs(b.y) < 5.6) partBase.push([b, f, a]); } }
const partMatl = new THREE.MeshPhysicalMaterial({ color: '#e2353f', roughness: .22, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.1, sheen: .5, sheenColor: '#ffb0a0', emissive: '#ff5a1a', emissiveIntensity: 0 });
const partMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(PR, 20, 14), partMatl, partBase.length);
partGroup.add(partMesh);
const partLight = new THREE.PointLight('#ffb070', 160, 0, 2); partLight.position.set(3, 4, 7); partGroup.add(partLight);
const M4 = new THREE.Matrix4(), Vt = V(0, 0, 0);
function updateParticles(t) { const sp = spacing(t), ph = phase(t), amp = .035 + (AMPMAX - .035) * clamp((omega(t) - 2.5) / 6.5);
  // depth scaled about the slab centre: the spheres keep their distance to the camera, so only the gaps change on screen
  partBase.forEach(([b, f, a], i) => { Vt.set(b.x * sp + amp * Math.sin(ph * f[0] + a[0]), b.y * sp + amp * Math.sin(ph * f[1] + a[1]), ZC + (b.z - ZC) * sp + amp * Math.sin(ph * f[2] + a[2])); M4.makeTranslation(Vt.x, Vt.y, Vt.z); partMesh.setMatrixAt(i, M4); });
  partMesh.instanceMatrix.needsUpdate = true; }

// ----- the bulb's alcohol as 1000 equal cells; one cell = a thousandth -----
const cubeG = new THREE.Group(); therm.add(cubeG); const CP = .057, CS = .049;
const cellMat = new THREE.MeshPhysicalMaterial({ color: '#d0202a', roughness: .3, clearcoat: .7, emissive: '#3a0206', emissiveIntensity: 1 });
// all 1000 cells; on "thousandth" one NEW cell settles on top: the volume grows by one part in a thousand
const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(CS, CS, CS), cellMat, 1000); { let n = 0; for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) for (let k = 0; k < 10; k++) { M4.makeTranslation((i - 4.5) * CP, (j - 4.5) * CP, (k - 4.5) * CP); cells.setMatrixAt(n++, M4); } }
cubeG.add(cells);
const oneMat = new THREE.MeshPhysicalMaterial({ color: '#d0202a', roughness: .3, clearcoat: .7, emissive: '#ffcf70', emissiveIntensity: 0 });
const oneCell = new THREE.Mesh(new THREE.BoxGeometry(CS, CS, CS), oneMat); cubeG.add(oneCell);
// cube half-diagonal = sqrt(3) * 5.5 * CP ~ .54 (with the new cell); bulb radius .32, board front face z -.39:
// at x 1.25, z .95 the nearest cube point is x >= .71 and z >= .41, clear of both
const cubeHome = V(1.25, Q.bulbY + .1, .95);

// ---------------- camera per shot ----------------
const P0 = { pos: V(1.1, .55, 33), at: V(0, -.13, 0) };
const lerpV = (a, b, k) => a.clone().lerp(b, k);
// close-up of the column top. The whole view is slid sideways (off) so the column sits in the left third, clear of the
// centred captions; the camera y is given separately so the line top can travel through the frame.
const tipCam = (X, y, s = 1, off = .37) => { const f = V(-1.5 * s, -.17, -3.6).normalize(), r = V(-f.z, 0, f.x).normalize().multiplyScalar(off);
  return { pos: V(X + 1.5 * s, y + .2, 3.6).add(r), at: V(X, y + .03, 0).add(r) }; };
const P1 = { pos: V(-4.6, .35, 32.4), at: V(0, -.13, 0) };   // second wide, from the other side; whole board in frame
function camera(t) {
  const X = thermX(t), bY = Q.bulbY;
  if (t < T.thisShot) { const k = ss(0, T.thisShot + 1, t); return { pos: lerpV(P0.pos, V(1.0, .5, 32.3), k), at: P0.at.clone() }; }
  if (t < T.surp) { const k = (t - T.thisShot) / (T.surp - T.thisShot); return tipCam(0, Q.L0 + .12 - .1 * k, 1 - .25 * k); }
  if (t < T.bulbShot) { const k = ss(T.surp, T.bulbShot + .5, t); return { pos: lerpV(P1.pos, V(-4.0, .3, 31.6), k), at: P1.at.clone() }; }
  if (t < T.warmShot) { const k = (t - T.bulbShot) / (T.warmShot - T.bulbShot), a = -.42 + .32 * k, d = 4.4 - .35 * k; return { pos: V(X + d * Math.sin(a), bY + .4, d * Math.cos(a)), at: V(X, bY + .12, 0) }; }
  if (t < T.inside) { const k = (t - T.warmShot) / (T.inside - T.warmShot), a = .55 - .25 * k, d = 6.9 - .6 * k; return { pos: V(X + d * Math.sin(a), bY + .9, d * Math.cos(a)), at: V(X, bY + .3, 0) }; }
  // particles: the camera distance stays fixed, so only the gaps change size, never the spheres
  const PC = PW.clone().add(V(0, 0, -.6));
  if (t < T.faster) { const k = (t - T.inside) / (T.faster - T.inside), a = -.12 + .1 * k; return { pos: PC.clone().add(V(6 * Math.sin(a), .25, 6 * Math.cos(a))), at: PC.clone() }; }
  // cut on "faster"; the same camera then watches the gaps open on "spread farther apart" (no cut hides the change)
  if (t < T.roomShot) { const k = (t - T.faster) / (T.roomShot - T.faster), a = .3 + .06 * k; return { pos: PC.clone().add(V(6 * Math.sin(a), .6, 6 * Math.cos(a))), at: PC.clone() }; }
  if (t < T.forced) { const k = (t - T.roomShot) / (T.forced - T.roomShot), a = -.5 + .18 * k, d = 11.4 - .6 * k; return { pos: V(X + d * Math.sin(a), -2.4, d * Math.cos(a)), at: V(X, -2.95, 0) }; }
  // climb: the camera follows only 45% of the rise, so the line top visibly climbs up through the frame
  if (t < T.keeps) { const h0 = h(T.forced); return tipCam(X, h0 + .3 + .45 * (h(t) - h0)); }
  if (t < T.thenShot) { const k = (t - T.keeps) / (T.thenShot - T.keeps); return { pos: V(X - 9 + 2.2 * k, .9, 31.5 - .8 * k), at: V(X, -.15, 0) }; }
  if (t < T.nowShot) { const c = ss(T.own, T.airs + .2, t), a = tipCam(X, h(t), -1), b = { pos: V(X - 1.5, bY + .5, 4.6), at: V(X, bY + .1, 0) }; return { pos: lerpV(a.pos, b.pos, c), at: lerpV(a.at, b.at, c) }; }
  if (t < T.outShot) { return { pos: V(X + 2.2, -.2, 24.5), at: V(X, -.35, 0) }; }
  if (t < T.parts2) { const k = (t - T.outShot) / (T.parts2 - T.outShot), a = .45 - .15 * k, d = 4.5 - .2 * k; return { pos: V(X + d * Math.sin(a), bY + .45, d * Math.cos(a)), at: V(X, bY + .12, 0) }; }
  if (t < T.trip) { const k = (t - T.parts2) / (T.trip - T.parts2), a = -.55 + .12 * k, d = 5.6; return { pos: PC.clone().add(V(d * Math.sin(a), -.9, d * Math.cos(a))), at: PC.clone() }; }
  if (t < T.cube) { const y = mix(bY - .2, 4.25, ss(T.trip + .15, T.far2 + .3, t)); return { pos: V(X + .8, y - .3, 2.1), at: V(X, y + .8, 0), fov: 38 }; }
  if (t < T.byCut) { const k = (t - T.cube) / (T.byCut - T.cube), a = .02 + .06 * k, d = 8.4, C = V(X + .72, bY + .1, .45);
    return { pos: C.clone().add(V(d * Math.sin(a), .45, d * Math.cos(a))), at: C }; }
  // cut on "by a little" to a macro of the cube: the thousand cells read, and the one new cell arrives big on "thousandth"
  if (t < T.squeeze) { const k = (t - T.byCut) / (T.squeeze - T.byCut), a = -.28 + .12 * k, d = 3.1 - .15 * k, C = V(X, 0, 0).add(cubeHome).add(V(.06, .1, 0));
    return { pos: C.clone().add(V(d * Math.sin(a), .5, d * Math.cos(a))), at: C }; }
  // wide on "Squeezed", then a push towards the tube on "thin tube"
  if (t < T.sinkShot) { const k = (t - T.squeeze) / (T.sinkShot - T.squeeze), p = ss(T.thin2, T.thin2 + 1.4, t); return { pos: V(X + 7.5 - 1.5 * k - 2 * p, .7 - .2 * p, 31.5 - 6 * p), at: V(X, -.15 - .3 * p, 0) }; }
  const B2 = { pos: V(X + 1.3, bY + .45, 4.5), at: V(X, bY + .1, 0) };
  // sink close-up: the camera holds still (only a slow drift), wide enough (fov 40) to hold both the start height (top of the
  // frame) and the low mark (above the captions), so the line visibly sinks on "sinks" and halts at the mark on "stops"
  if (t < T.time) { const k = (t - T.sinkShot) / (T.time - T.sinkShot), c = ss(T.matches, T.coldAir + .5, t), a = tipCam(X, -1.14 - .08 * k);
    return { pos: lerpV(a.pos, B2.pos, c), at: lerpV(a.at, B2.at, c), fov: mix(40, 30, c) }; }
  // back to the opening: a cut on "Time" to a near-wide that already shows the whole board, pulling back to P0 and still
  // gliding (half speed) in the last frame, so the picture never stands still; ends exactly on P0 for the loop
  const u = clamp((t - T.time) / (DUR - T.time)), k = mix(u, ss(0, 1, u), .5), N = { pos: V(-1.8, .2, 31.3), at: P0.at }; return { pos: lerpV(N.pos, P0.pos, k), at: P0.at.clone() };
}

// ---------------- draw ----------------
const inParticles = t => (t >= T.inside && t < T.roomShot) || (t >= T.parts2 && t < T.trip);
function draw3D(t) {
  const X = thermX(t), W = warmth(t), hT = h(t);
  const carryK = t >= T.carry && t < T.cold + .3 ? Math.sin(PI * ss(T.carry, T.cold + .2, t)) : 0;
  therm.position.set(X, .12 * carryK * Math.sin(t * 9), 0); therm.rotation.z = .025 * carryK * Math.sin(t * 6);
  // lighting: cold blue outside, amber room; the room lamp comes up on "warmer"
  const lamp = t < T.warmShot ? 1 : .55 + .45 * ss(T.warmer, T.warmer + .8, t);
  key.color.copy(COLD.key).lerp(WARM.key, W); key.intensity = mix(2.3, 2.6 * lamp, W);
  rim.color.copy(COLD.rim).lerp(WARM.rim, W); rim.intensity = mix(2.2, 2.4 * lamp, W) + 3 * ss(T.glass2, T.glass2 + .3, t) * (1 - ss(T.forced - .2, T.forced, t));
  hemi.color.copy(COLD.sky).lerp(WARM.sky, W); hemi.intensity = mix(.75, .55 + .35 * lamp, W);
  key.target.position.set(X, 0, 0); rim.target.position.set(X, 0, 0); key.position.set(X - 5, 7, 9); rim.position.set(X + 4, 3, -7);
  roomBack.material.color.setScalar(.6 + .4 * lamp);
  // column: one unbroken piece from the neck to the top
  const y0 = Q.neckY + .03; column.scale.y = hT - y0; column.position.y = (hT + y0) / 2; menis.position.y = hT;
  // "This thin red line": the solid column brightens (stays red, no white)
  colMat.emissiveIntensity = 1 + 1.3 * Math.sin(PI * ss(T.line, T.line + 1.1, t));
  // bulb alcohol volume follows the temperature the line shows: about 1% in width over the 30 ticks (honest size,
  // 30 degC x 0.0011 per degC ~ 3% volume, OpenStax 1.3 Table 1.2). It shrinks together with the line drops.
  const ls = 1 + .01 * (hT - Q.L0) / (Q.L1 - Q.L0); liquid.scale.set(ls, 1, ls);
  // glass halo on "measures itself", "glass bulb" and "The glass grows far less"
  haloMat.opacity = .22 * (ss(T.glass1, T.glass1 + .3, t) * (1 - ss(T.alc, T.alc + .5, t)) + ss(T.glass2, T.glass2 + .3, t) * (1 - ss(T.forced - .3, T.forced, t)))
    + .3 * ss(T.meas, T.meas + .3, t) * (1 - ss(T.meas + 1.2, T.bulbShot - .1, t)) * (t < T.bulbShot ? 1 : 0);
  // alcohol: glows on "dyed red", warms with incoming energy
  const kin = t >= T.warmShot && t < T.nowShot ? inFlow(t) : 0, kout = t >= T.outShot && t < T.time ? outFlow(t) : 0;
  // on "the alcohol changes" the bulb's alcohol and the cube pulse together: the cube is that alcohol
  const link = t >= T.alc6 && t <= T.byCut + .2 ? Math.sin(PI * (t - T.alc6) / (T.byCut + .2 - T.alc6)) : 0;
  liqMat.emissiveIntensity = 1 + 1.6 * ss(T.dyed, T.dyed + .4, t) * (1 - ss(T.warmShot - .5, T.warmShot, t)) + 1.2 * kin + 1.6 * link;
  bulbGlow.material.opacity = .55 * ss(T.intoBulb - .3, T.intoBulb + .4, t) * (1 - ss(T.same, T.same + 1, t)) * (t < T.nowShot ? 1 : 0)
    + .35 * ss(T.own + .6, T.airs, t) * (1 - ss(T.nowShot - .3, T.nowShot, t));
  bulbGlow.material.color.set('#ff8a3a');
  updateFlow(t, kin, kout);
  // mark flash at the tick end on the dead stops, and once more on the low mark after the last word
  const gl = (a, b) => t >= a && t <= b ? Math.sin(PI * (t - a) / (b - a)) : 0, f1 = gl(T.stops, T.stops + .7), f2 = gl(T.stops2, T.stops2 + .7), f3 = gl(END + .9, END + 2);
  markFlash.position.set(.36, f1 > 0 ? Q.L1 : Q.L0, -.35); markFlash.scale.setScalar(f3 > 0 ? .5 : .32); markFlash.material.opacity = .9 * Math.max(f1, f2, f3);
  // frost glints (cold only)
  const fk = frostK(t) * (1 - W);
  for (const [s, n, p] of frost) s.material.opacity = fk * (.25 + .6 * Math.max(0, Math.sin(TAU * n * t / DUR * 3 + p)) ** 4);
  // cells
  const cubeOn = t >= T.cube && t < T.squeeze; cubeG.visible = cubeOn;
  if (cubeOn) { const e = ss(T.cube, T.cube + .9, t); cubeG.position.copy(cubeHome); cubeG.scale.setScalar(Math.max(.001, e));   // grows in place, clear of the glass
    cubeG.rotation.set(.38, -1.05 + .45 * ss(T.degree, T.degree + 1.4, t) + .35 * ss(T.volume, T.volume + 1.2, t), 0);
    // the new cell drops onto the top face on "thousandth" and glows gold
    const l = ss(T.thous, T.thous + .6, t); oneCell.visible = l > .001; oneCell.scale.setScalar(Math.max(.001, l));
    oneCell.position.set(4.5 * CP, 5.5 * CP + .3 * (1 - l), 4.5 * CP);
    oneMat.emissiveIntensity = 2.2 * l; oneMat.color.set('#d0202a').lerp(new THREE.Color('#ffd27a'), l);
    cellMat.emissiveIntensity = 1 + 1.5 * Math.sin(PI * ss(T.volume, T.volume + .9, t)) + 4 * link; }
  // snow (outside), dust (room)
  updateCloud(snowA, t, 3, .25); updateCloud(snowB, t, 4, .3); snowB.m.material.opacity = .85 * gust(t); snowA.m.material.opacity = .85;
  updateCloud(dust, t, 1, .4);
  // inside the bulb
  const ip = inParticles(t); partGroup.visible = ip;
  if (ip) { updateParticles(t); const warmP = t < T.roomShot;
    partMatl.emissiveIntensity = warmP ? .35 * ss(T.faster, T.faster + .4, t) : 0;   // "faster": the particles glow warmer (orange = energy in) partLight.color.set(warmP ? '#ffb070' : '#9cc8ff'); partLight.intensity = warmP ? 140 + 80 * ss(T.faster, T.faster + .5, t) : 160;
    fog.near = 3; fog.far = 13; fog.color.set(warmP ? '#4a0a0c' : '#2c0610'); } else { fog.near = 1000; fog.far = 2000; }
  const c = camera(t); look(c.pos, c.at, 175, c.fov ?? 30);
  return scene;
}

function overlay(t) {
  // "This thin red line": an arrow points at the top of the line in the close-up
  const la = ss(T.line, T.line + .3, t) * (1 - ss(T.surp - .45, T.surp - .1, t)) * (t >= T.thisShot && t < T.surp ? 1 : 0);
  if (la > 0) { const [x, y] = proj(0, Q.L0, 0), p = 1 - ss(T.line, T.line + .4, t); arrow(x + 330 + 40 * p, y - 170 - 20 * p, x + 70, y - 25, '#ffe14d', la); }
  // "measures itself": a ring pulses round the bulb (with the glass halo)
  const a = ss(T.meas, T.meas + .3, t) * (1 - ss(Math.min(T.meas + 1.5, T.bulbShot - .7), T.bulbShot - .15, t)) * (t >= T.surp && t < T.bulbShot ? 1 : 0);
  if (a > 0) { const [x, y] = proj(thermX(t), Q.bulbY, 0), [, y2] = proj(thermX(t), Q.bulbY + Q.bulbB, 0); circle(x, y, (y - y2) * (1.5 + .25 * ss(T.meas, T.meas + 2, t)), '#ffe14d', a, 7); }
  // "Squeezed": a ring round the bulb tightens a little (the bulb's alcohol shrinks a little)
  const sq = ss(T.squeeze, T.squeeze + .3, t) * (1 - ss(T.thin2 + .25, T.thin2 + .6, t)) * (t >= T.squeeze && t < T.sinkShot ? 1 : 0);
  if (sq > 0) { const [x, y] = proj(thermX(t), Q.bulbY, 0), [, y2] = proj(thermX(t), Q.bulbY + Q.bulbB, 0); circle(x, y, (y - y2) * (1.9 - .35 * ss(T.squeeze, T.squeeze + 1, t)), '#9fd4ff', sq, 6); }
  // "moves the line a long way": arrow beside the stem from where the line was to where it is
  if (t >= T.moves && t < T.sinkShot) { const X = thermX(t), [x0, y0] = proj(X - .5, Q.hShrink(Q.L1), 0), [, y1] = proj(X - .5, h(t), 0);
    const al = clamp((y1 - y0 - 90) / 40) * (1 - ss(T.sinkShot - .35, T.sinkShot - .05, t)); if (al > 0) arrow(x0, y0, x0, y1, '#ffe14d', al); }
  // "the alcohol changes": an arrow from the bulb to the cube (the cube is the bulb's alcohol), gone before the cut
  const ca = ss(T.alc6, T.alc6 + .15, t) * (1 - ss(T.byCut - .15, T.byCut - .02, t)) * (t >= T.cube && t < T.byCut ? 1 : 0);
  if (ca > 0) { const X = thermX(t), [xa, ya] = proj(X + .36, Q.bulbY + .15, .2), [xb, yb] = proj(X + cubeHome.x - .42, cubeHome.y, cubeHome.z); arrow(xa, ya, xb, yb, '#ffe14d', ca); }
  // "stops": a ring marks where the sinking line halts, on the low mark
  const cr = ss(T.stops2, T.stops2 + .15, t) * (1 - ss(T.matches - .1, T.matches + .2, t)) * (t >= T.sinkShot && t < T.time ? 1 : 0);
  if (cr > 0) { const [x, y] = proj(thermX(t), Q.L0, 0); circle(x, y, 70, '#ffe14d', cr, 6); }
}

// ---------------- checks ----------------
const near = (a, b, e = 1e-3) => Math.abs(a - b) < e;
function selfCheck() {
  const p = [];
  if (!near(h(0), Q.L0) || !near(h(DUR), Q.L0)) p.push(`line must sit on the low mark at start and end: ${h(0)}, ${h(DUR)}`);
  if (!near(h(T.stops), Q.L1) || !near(h(T.flowsOut - .01), Q.L1)) p.push(`line must stop on the high mark on "stops": ${h(T.stops)}`);
  if (!near(h(T.stops2), Q.L0)) p.push(`line must stop on the low mark on the 2nd "stops": ${h(T.stops2)}`);
  if (h(T.forced - .01) - Q.L0 > .2) p.push('line rose too far before "forced up the tube"');
  if (!near(h(T.moves - .01), Q.hShrink(Q.L1))) p.push('line must hold until "moves"');
  if (!near(h(T.sinks - .01), Q.hSqueeze) || Q.hSqueeze - Q.L0 < 1) p.push('most of the fall must be left for "sinks"');
  if (!(h(T.sinks + .1) < Q.hSqueeze - .05)) p.push('line must already be moving just after "sinks"');
  if (!(h(T.forced + .5) > h(T.forced) + .2)) p.push('line must climb clearly on "forced"');
  if (!(T.longWay + .35 < T.sinks)) p.push('first drop must end before "sinks"');
  { const hd = Math.sqrt(3) * 5.5 * CP; if (cubeHome.x - hd < Q.bulbA + .05 || cubeHome.z - hd < -.39 + .05) p.push('cube touches the bulb or board'); }
  if (.6 - JIT - 2 * AMPMAX <= 2 * PR) p.push('particles can overlap');
  if (!(T.stops < T.flowsOut)) p.push('stop must come before the fall');
  if (!(T.cube < T.alc6 && T.alc6 < T.byCut && T.byCut + .5 < T.thous)) p.push('cube beats out of order: alcohol, cut, thousandth');
  if (!(T.inside + 1.5 < T.faster && T.faster + .4 < T.spread)) p.push('particle cut on "faster" must fall between "Inside" and "spread"');
  if (!(T.stops2 < T.matches)) p.push('line must stop before the camera leaves the close-up');
  const offTick = v => Math.abs((v + 3.5) / Q.tick - Math.round((v + 3.5) / Q.tick)) > 1e-6; if (offTick(Q.L0) || offTick(Q.L1)) p.push('marks are not on ticks');
  return [...p, ...grows('column (rise)', h, 0, T.flowsOut), ...grows('column (fall, negated)', t => -h(t), T.flowsOut, DUR),
    ...grows('particle spacing (warming)', spacing, T.inside, T.shrinks), ...grows('particle spacing (cooling, negated)', t => -spacing(t), T.shrinks, DUR),
    ...(PR === .17 ? [] : ['particle radius changed'])];
}

run({
  duration: DUR,
  shots: [['open', 0], ['line-close', T.thisShot], ['measures', T.surp], ['bulb', T.bulbShot], ['warm-room', T.warmShot], ['particles-warm', T.inside], ['particles-spread', T.faster], ['bulb-and-neck', T.roomShot], ['climb', T.forced],
    ['wide-warm', T.keeps], ['dead-stop', T.thenShot], ['carry-out', T.nowShot], ['flow-out', T.outShot], ['particles-cold', T.parts2], ['trip-up-tube', T.trip],
    ['thousand-cells', T.cube], ['cube-macro', T.byCut], ['long-drop', T.squeeze], ['sink-and-stop', T.sinkShot], ['back-to-opening', T.time]],
  events: [[.1, 'shimmer', 'frosty window'], [T.thisShot, 'whoosh', 'close-up of the line'], [T.line, 'pop', 'arrow at the red line'], [T.surp, 'whoosh', 'wide again'], [T.meas, 'pop', 'ring round the bulb'], [T.faster, 'whoosh', 'second particle view'], [T.byCut, 'whoosh', 'close on the cube'], [T.bulbShot, 'whoosh', 'to the bulb'],
    [T.warmShot, 'whoosh', 'into the warm room'], [T.energy, 'rise', 'energy flows in'], [T.inside, 'whoosh', 'inside the bulb'], [T.faster, 'purr', 'particles jiggle faster'],
    [T.roomShot, 'whoosh', 'out to the bulb'], [T.forced, 'rise', 'column climbs'], [T.keeps, 'whoosh', 'wide'], [T.stops, 'tick', 'line stops dead'],
    [T.carry, 'whoosh', 'carried outside'], [T.cold, 'shimmer', 'cold morning'], [T.parts2, 'whoosh', 'inside again'], [T.trip, 'whoosh', 'fast trip up the tube'],
    [T.thous, 'pop', 'one cell in a thousand'], [T.squeeze, 'whoosh', 'whole thermometer'], [T.moves, 'whoosh', 'line drops a long way'], [T.stops2, 'tick', 'line stops on the cold mark'],
    [T.coldAir, 'shimmer', 'frost on the glass'], [T.time, 'chime', 'back to the start'], [T.sinks, 'whoosh', 'line sinks'], [END + .9, 'shimmer', 'low mark glints']],
  draw3D, overlay, expect: [], selfCheck,
});
