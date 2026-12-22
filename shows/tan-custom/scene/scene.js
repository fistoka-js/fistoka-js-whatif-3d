// tan-custom: why a tan turns up days later. Skin close-up -> cutaway of the outer skin layer -> one nucleus -> back out.
// SOURCES (web search 22 Dec 2026, on top of ../SOURCES.md):
//  layers: flat dead cells without nuclei on top, then flattened, then polygonal, then one row of cuboidal cells on a gently wavy base;
//    about 1 basal cell in 5 to 10 is a melanocyte: https://openstax.org/books/anatomy-and-physiology/pages/5-1-layers-of-the-skin , https://histology.leeds.ac.uk/home/skin/pigmentation/
//  melanocyte body sits in the bottom row, its arms run BETWEEN the cells above and beside it, one serves about 30-40 cells: same pages
//  parcels are oval, pale at first, dark once filled: https://pmc.ncbi.nlm.nih.gov/articles/PMC8516112
//  caps lie on the side of the nucleus nearest the skin surface, mostly in the lowest cells: https://pmc.ncbi.nlm.nih.gov/articles/PMC6056223 , https://www.nature.com/articles/s42003-023-04621-8
//  the UV injury joins two neighbouring bases and bends the helix about 30 degrees, it does not snap it: https://pmc.ncbi.nlm.nih.gov/articles/PMC138548
import { THREE, run, look, V, ss, mix, clamp, curve, rng, envMap, glowSprite, label, at, end, END, grows, renderer, cam, TAU, PI } from '/starter/stage.js';
import { NOISE, nets, beach, drawBeach, onArm, moved, H } from './beach.js';

const DUR = +(END + 2.5).toFixed(3);

// ---------- word times and main quantities ----------
const T = {
  later0: at('shows'), later1: end('later'), delay: at('That'), zoom: at('Zoom'), uv: at('Ultraviolet'), slips: at('slips'), cells: at('cells'), damages: at('damages'), dna: at('DNA'),
  notices: at('notices'), alarm: at('raises'), message: at('chemical'), drifts: at('drifts'), kind: at('different'), long: at('long'), arms: at('branching'), job: at('job'), dark: at('dark'), melanin: at('melanin'),
  but: at('But', 2), repairs: at('repairs'), does: at('does'), colour: at('colour'), going: end('going'), pigment: at('pigment', 2), packed: at('packed'), handed: at('handed'), around: end('around it'), then: at('Then'), inside: at('Inside'),
  gather: at('gather'), parasol: end('parasol'), more: at('ultraviolet', 2), hits: at('hits'), instead: end('instead'), millions: at('Millions'), looks: at('looks'), darker: end('darker'),
  weak: at('But', 3), very: at('very'), so: at('so'), screen: at('sunscreen'), notSign: at('A tan is not'), umb: at('It is your skin'), putting: at('putting'), storm: at('storm'), back: at('clue') };   // back: time is wound back
// tan of the surface, 0 = as in the first frame, 1 = the modest real-life tan
const TAN = [[T.later0, 0], [T.later1, 1], [T.back + .6, 1], [T.zoom - .1, 0], [T.looks, 0], [T.darker - .1, 1], [END + .3, 1], [DUR - .15, 0]];
// days that pass (whole numbers = the same afternoon sun as the first frame, .24 = sunset); runs back in full daylight while the voice asks for the reason: shadows, waves and watch hands turn back, the watch returns, the tan goes
const DAYS = [[at('leave') - .1, 0], [at('damage') + .15, .235], [end('done') - .1, .26], [at('later') + .2, 2], [T.back + .1, 2], [T.zoom - .1, 1.80], [T.uv + .5, 1.80], [T.uv + 1, 1], [END + .3, 1], [DUR - .12, 2]];   // the step to 1 is hidden: only cells are on screen
const WATCH = [[at('days') + .05, 0], [T.delay + .25, 1], [T.back, 1], [T.back + 1, 0], [T.looks, 0], [T.darker + .25, 1], [END + .15, 1], [END + .95, 0]];   // 0 = worn, 1 = taken off, on the towel
const LIFT = [[at('leave'), 0], [end('beach') + .3, 1], [end('done') + .1, 1], [at('days') - .3, 0]];   // "you leave": the arm comes up from the towel; it lies there again the next time it is light
const SOFT = [[end('done') - .1, 0], [at('most'), 1], [T.later1, 1], [T.back, 0], [END + .3, 0], [END + .8, 1], [DUR - .4, 1], [DUR - .1, 0]];   // nights that rush past stay half bright
const SEA =[[T.back, 0], [T.zoom, -5], [T.uv + .5, -5], [T.uv + 1, 0]];
const EMBER = [[at('damage') - .1, 0], [end('damage'), 1], [end('done') + .1, 1], [T.later0 - .1, 0]];   // the damage left behind in the skin, red like the hit DNA later on
const KINK = [[T.damages, 0], [T.damages + .45, 1]];                               // 1 = 30 degree bend
const REPAIR = [[T.repairs, 0], [T.colour, .6], [T.going, .7], [T.inside, .85]];    // "being dealt with": never 1
const PIGMENT = [[T.colour, 0], [T.going, 1]];                                      // the parcels really fill up
const tanAt = t => curve(TAN, t), dayAt = t => curve(DAYS, t), repairAt = t => curve(REPAIR, t), pigmentAt = t => curve(PIGMENT, t), kinkAt = t => curve(KINK, t) * (1 - repairAt(t));

// ==================== 1. OUTSIDE (beach.js): your forearm and hand on a towel ====================
// 0 = the whole hand and forearm, 1 = close to the skin at the dive spot
const SKINCAM = [[0, 0], [end('done'), .06], [T.later1, .06], [T.back, .08], [T.zoom, .20], [T.uv - .3, 1], [T.millions + .7, .80], [T.looks + .1, .06], [T.weak - .1, .04], [T.weak + .45, .22], [T.notSign - .1, .20], [T.umb + .3, .34], [T.storm - .1, .30], [END + .7, .06], [DUR - .1, 0]];
const HITS = [[.8, 7.2, 0], [-.6, 11.0, .1], [1.9, 8.8, .22], [-.6, -4.6, .16], [2.0, 13.4, .3], [1.9, -6.4, .26]].map(([x, z, d]) => ({ p: onArm(x, z, .1), d }));   // where the sun's ultraviolet lands on the arm
const embers = HITS.map(({ p }) => [1.9, .6].map((s, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: i ? new THREE.Color(1.7, .42, .16) : new THREE.Color(.95, .05, .015), transparent: true, depthTest: false, depthWrite: false })); m.position.copy(p); m.scale.setScalar(s); m.renderOrder = 20 + i; beach.add(m); H.attach(m); return m; }));
// a round window on the tanned arm: the same bent, red DNA as in the cell shot, seen while the voice says "not a sign of healthy skin"
const lensRT = new THREE.WebGLRenderTarget(1080, 1920, { samples: 4, type: THREE.HalfFloatType });
const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: lensRT.texture }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `uniform sampler2D map; uniform float k; varying vec2 u; void main(){ vec2 p=vec2(u.x*1080.,(1.-u.y)*1920.)-vec2(LENS_X,LENS_Y); float R=270.*k, d=length(p); vec2 q=vec2(540.,785.)+p*1.22/max(k,.01); vec3 c=texture2D(map,vec2(q.x/1080.,1.-q.y/1920.)).rgb;
  float ring=smoothstep(R-3.,R,d), a=1.-smoothstep(R+11.,R+14.,d), sh=.45*exp(-max(0.,d-R-10.)/26.); c=mix(c*(1.-.35*smoothstep(R*.72,R,d)),vec3(.95,.93,.88),ring); gl_FragColor=vec4(mix(vec3(0.),c,a),max(a,sh)*min(1.,k*4.)); }`.replace('LENS_X', '400.').replace('LENS_Y', '1090.') }));
lens.renderOrder = 900; lens.frustumCulled = false; beach.add(lens);
const lensAt = t => t > T.umb + .5 ? 0 : ss(at('not'), at('not') + .4, t);   // it leaves with the crossfade to the cells
function drawSkin(t) { const k = lensAt(t); lens.visible = k > .002; lens.material.uniforms.k.value = k;
  if (lens.visible) { const s = drawDeep(T.dna + .5 + (t - T.notSign) * .6); renderer.setRenderTarget(lensRT); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null); }
  drawBeach(dayAt(t), tanAt(t), curve(SKINCAM, t), t / DUR, curve(WATCH, t), curve(LIFT, t), curve(SEA, t), curve(SOFT, t));
  embers.forEach((e, i) => e.forEach((m, k) => { m.material.opacity = curve(EMBER, t - HITS[i].d * .8) * (k ? .95 : .62) * (.86 + .14 * Math.sin(t * 6 + i * 2)); m.visible = m.material.opacity > .01; }));
  drawSkinRays(t); return beach; }

// ==================== 2. THE CUTAWAY (sun side is always up; about 1 unit = one cell) ====================
const deep = new THREE.Scene(); deep.environment = envMap;
{ const s = new THREE.DirectionalLight('#fff1dc', 2.6); s.position.set(-3, 8, 6); deep.add(s, new THREE.HemisphereLight('#ffe9d6', '#a0506a', 1.1)); }
const baseY = x => .2 * Math.sin(x * .8 + .6);                 // the gently wavy base
const HERO = V(.45, 2.68, 0), MELS = [[-.62, 0], [-6.0, 1], [5.9, 2]], TOP = 7.36;
const ROWS = [[.62, 1.02, .10, 'basal'], [1.68, 1.06, .16, 'mid'], [2.68, 1.1, .16, 'mid'], [3.66, 1.14, .15, 'mid'], [4.56, 1.2, .12, 'mid'], [5.27, 1.45, .06, 'flat'], [5.78, 1.7, .05, 'flat'],
  ...Array.from({ length: 8 }, (_, i) => [6.17 + i * .155, 1.9, .018, 'horn'])];
const COL = { basal: '#eeb4b8', mid: '#f5c8ba', flat: '#f2ceae', horn: '#f0d3a4' };
function polygon(s, all) {   // the Voronoi cell of site s: half-plane clipping
  let P = [[s.x - 3, s.y - 2], [s.x + 3, s.y - 2], [s.x + 3, s.y + 2], [s.x - 3, s.y + 2]];
  for (const o of all) { if (o === s || Math.abs(o.x - s.x) > 5 || Math.abs(o.y - s.y) > 3) continue; const nx = o.x - s.x, ny = o.y - s.y, c = (o.x * o.x + o.y * o.y - s.x * s.x - s.y * s.y) / 2, f = p => p[0] * nx + p[1] * ny - c, Q = [];
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], fa = f(a), fb = f(b); if (fa <= 0) Q.push(a); if (fa * fb < 0) { const k = fa / (fa - fb); Q.push([mix(a[0], b[0], k), mix(a[1], b[1], k)]); } }); P = Q; if (!P.length) break; }
  return P; }
function sites(layer) { const R = rng(17 + layer * 29), S = [];
  ROWS.forEach(([y, dx, j, kind], r) => { const n = Math.ceil(9.5 / dx); for (let i = -n; i <= n; i++) S.push({ x: (i + (r % 2) * .5) * dx + (R() - .5) * dx * .28 + (layer ? .45 * layer : 0), y: y + (R() - .5) * 2 * j, r, kind, rnd: R(), layer }); });
  if (!layer) { for (const [mx, id] of MELS) { const c = S.filter(s => s.r === 0).sort((a, b) => Math.abs(a.x - mx) - Math.abs(b.x - mx))[0]; c.x = mx; c.mel = id; } const h = S.filter(s => s.r === 2).sort((a, b) => Math.abs(a.x - HERO.x) - Math.abs(b.x - HERO.x))[0]; h.x = HERO.x; h.y = HERO.y; h.hero = true; }
  for (const s of S) s.y += baseY(s.x + layer) * Math.max(0, 1 - s.y / 5) ;
  const ghosts = []; for (let x = -11; x < 11; x += .5) ghosts.push({ x, y: -.62 + baseY(x + layer), ghost: 1 }, { x, y: 6.38, ghost: 1 });
  const all = [...S, ...ghosts].filter(s => s.kind !== 'horn'); for (const s of S) if (s.kind !== 'horn') s.poly = polygon(s, all);
  // flat dead cells: overlapping bricks, because a Voronoi cell in such a flat row comes out tall
  for (let r = 7; r < ROWS.length; r++) { const row = S.filter(s => s.r === r).sort((a, b) => a.x - b.x); row.forEach((s, i) => { const a = i ? (row[i - 1].x + s.x) / 2 : s.x - 1, b = i < row.length - 1 ? (row[i + 1].x + s.x) / 2 : s.x + 1, y = s.y, h = .078; s.poly = [[a - .10, y - h], [b - .10, y - h], [b + .10, y + h], [a + .10, y + h]]; }); }
  return S; }
const LAYERS = [0, 1, 2].map(sites), LZ = [0, -1.15, -2.3], FRONT = LAYERS[0], hero = FRONT.find(s => s.hero);
HERO.y = hero.y;
const AL = { alarm: { value: 0 }, clear: { value: 0 }, tt: { value: 0 } };   // alarm glow and see-through amount of the hero cell
function cellGeo(S, gap) { const pos = [], col = [], cen = [], idx = [], c = new THREE.Color();
  for (const s of S) { if (s.mel !== undefined || s.poly.length < 3) continue; let P = s.poly; const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length;
    const h = Math.max(...P.map(p => p[1])) - Math.min(...P.map(p => p[1])), thin = s.kind === 'horn', g = thin ? .016 : gap;
    P = P.map(p => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [cx + dx * (1 - g * 1.15 / l), cy + dy * (1 - Math.min(.3, g * (thin ? .8 : 1.15) / Math.max(.05, Math.abs(dy) + (thin ? 0 : .5 * Math.abs(dx)))))]; });
    for (let k = 0; k < 3; k++) P = P.flatMap((a, i) => { const b = P[(i + 1) % P.length]; return [[mix(a[0], b[0], .22), mix(a[1], b[1], .22)], [mix(a[0], b[0], .78), mix(a[1], b[1], .78)]]; });
    const n = P.length, K = 9, D = thin ? .30 : Math.min(.46, .28 + h * .17), b0 = pos.length / 3; c.set(COL[s.kind]).offsetHSL((s.rnd - .5) * .018, 0, (s.rnd - .5) * .06);
    for (let k = -K; k <= K; k++) { const u = k / K, q = Math.sin(u * PI / 2), sc = Math.pow(Math.max(0, 1 - Math.abs(q) ** 2.6), 1 / 2.6); for (const p of P) { pos.push(cx + (p[0] - cx) * sc, cy + (p[1] - cy) * sc, q * D); col.push(c.r, c.g, c.b); cen.push(s.hero ? 1 : 0, s.rnd); } }
    for (let k = 0; k < 2 * K; k++) for (let i = 0; i < n; i++) { const a = b0 + k * n + i, b = b0 + k * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
    s.cx = cx; s.cy = cy; }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('inf', new THREE.Float32BufferAttribute(cen, 2)); g.computeVertexNormals(); return g; }
const jellyV = 'attribute vec2 inf; varying vec3 n,w,c; varying vec2 f; void main(){ c=color; f=inf; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; n=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*p; }';
const jellyMat = (front, fog) => new THREE.ShaderMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: front ? THREE.FrontSide : THREE.BackSide, uniforms: { fog: { value: fog }, alarm: AL.alarm, clear: AL.clear, tt: AL.tt }, vertexShader: jellyV,
  fragmentShader: NOISE + `uniform float fog,alarm,clear,tt; varying vec3 n,w,c; varying vec2 f; const vec3 L=vec3(-.36,.80,.48);
void main(){ vec3 N=normalize(n+1e-6),E=normalize(cameraPosition-w); if(!gl_FrontFacing) N=-N; float hero=f.x, fr=pow(max(0.,1.-abs(dot(N,E))),2.4), sunk=.66+.40*smoothstep(-1.,7.4,w.y); vec3 o; float a;
` + (front ? `  float s=pow(max(0.,dot(N,normalize(L+E))),38.); float veil=n3(w*vec3(5.,5.,3.)+f.y*20.)*.6+n3(w*14.)*.4; vec3 rim=mix(c,vec3(1.,.95,.88),.58);
  o=mix(c*1.12,rim,fr)*sunk+vec3(1.,.96,.9)*s*.55*(1.-fog); a=.07+.13*veil+.72*fr+.42*s; o=mix(o,vec3(1.,.36,.10),hero*alarm*.62); a+=hero*alarm*.22; a*=1.-hero*clear*.85;`
    : `  float m=n3(w*vec3(3.,3.,2.)+f.y*31.)*.55+n3(w*9.+3.)*.3+n3(w*23.)*.15; float lit=.60+.50*max(0.,dot(-N,L))+.28*max(0.,-N.z);
  o=c*c*(.62+.62*m)*lit*sunk*1.35; o+=c*.10*smoothstep(.62,.8,n3(w*vec3(26.,26.,10.))); o=mix(o,o*vec3(.62,.46,.55),fr*.6); a=.95; o=mix(o,vec3(1.,.27,.05)*(.45+.5*m),hero*alarm*.55);`) +
`  o=mix(o,vec3(.60,.27,.25)*sunk,fog); gl_FragColor=vec4(o,clamp(a,0.,1.)); }` });
const nucMat = (front, fog = 0) => new THREE.ShaderMaterial({ transparent: true, depthWrite: !front && fog >= 0, side: THREE.FrontSide, uniforms: { fog: { value: Math.abs(fog) }, open: { value: 0 }, alarm: { value: 0 }, pulse: { value: 0 } },
  vertexShader: `varying vec3 n,w,o; void main(){ o=position; vec4 p=vec4(position,1.); vec3 m=normal;
#ifdef USE_INSTANCING
 p=instanceMatrix*p; o+=instanceMatrix[3].xyz*3.; m=mat3(instanceMatrix)*m;
#endif
 p=modelMatrix*p; w=p.xyz; n=mat3(modelMatrix)*m; gl_Position=projectionMatrix*viewMatrix*p; }`,
  fragmentShader: NOISE + `uniform float fog,open,alarm,pulse; varying vec3 n,w,o; void main(){ vec3 N=normalize(n),E=normalize(cameraPosition-w); float f=max(0.,1.-abs(dot(N,E))), r=pow(f,2.2); float m=n3(o*5.)*.5+n3(o*12.+2.)*.32+n3(o*27.)*.18; float nl=.55+.45*max(0.,dot(N,vec3(-.36,.8,.48)));
  vec3 c=mix(vec3(.035,.14,.42),vec3(.13,.46,.92),smoothstep(.3,.72,m))*nl*1.25; c+=vec3(.30,.75,1.)*r*.85; c+=vec3(.8,.95,1.)*pow(max(0.,dot(N,normalize(vec3(-.36,.8,.48)+E))),50.)*.35;
  float a=mix(.97,.10+.85*r,open); c+=vec3(.30,.62,.85)*pulse*(.06+.7*f); a=min(1.,a+.35*pulse*f); c=mix(c,vec3(1.,.42,.12)*(.4+.9*r+.35*m),alarm*.75); c=mix(c,vec3(.46,.22,.34),fog); gl_FragColor=vec4(c,a); }` });
const nucSize = s => s.hero ? [.40, .375, .32] : s.kind === 'basal' ? [.27, .33, .25] : s.kind === 'flat' ? [.34, .115, .2] : [.31, .29, .26];
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
LAYERS.forEach((S, L) => { const g = cellGeo(S, L ? .035 : .042), fog = [0, .42, .72][L], ro = (2 - L) * 10;
  const back = new THREE.Mesh(g, jellyMat(false, fog)), front = new THREE.Mesh(g, jellyMat(true, fog)); back.renderOrder = ro; front.renderOrder = ro + 5; back.position.z = front.position.z = LZ[L]; deep.add(back, front);
  const N = S.filter(s => s.kind !== 'horn' && s.mel === undefined && !s.hero && s.cx !== undefined), im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 40, 28), nucMat(false, fog * .8), N.length); im.renderOrder = ro + 1; im.position.z = LZ[L]; im.frustumCulled = false;
  N.forEach((s, i) => { const z = nucSize(s), k = .92 + .16 * s.rnd; im.setMatrixAt(i, M4.compose(V(s.cx, s.cy - .02, .04), Q4.setFromAxisAngle(V(0, 0, 1), (s.rnd - .5) * .35), V(z[0] * k, z[1] * k, z[2]))); s.nr = [z[0] * k, z[1] * k, z[2]]; }); deep.add(im); });
hero.nr = nucSize(hero); hero.cx ??= HERO.x; const NC = V(hero.cx, hero.cy - .02, .04);
const heroNuc = [false, true].map(front => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), nucMat(front)); m.scale.set(...hero.nr); m.position.copy(NC); m.material.depthWrite = false; m.material.side = front ? THREE.FrontSide : THREE.BackSide; m.renderOrder = front ? 24.5 : 21; deep.add(m); return m; });

// backdrop: sky and sun glow above the surface, warm tissue behind the cells
const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({ depthWrite: false, vertexShader: 'varying vec2 u; void main(){ vec4 p=modelMatrix*vec4(position,1.); u=p.xy; gl_Position=projectionMatrix*viewMatrix*p; }',
  fragmentShader: NOISE + `varying vec2 u; void main(){ vec3 sky=mix(vec3(.86,.40,.19),vec3(.09,.29,.60),smoothstep(7.,11.5,u.y)); sky+=vec3(1.,.60,.26)*1.2*exp(-length((u-vec2(-4.6,12.8))*vec2(.42,.42))); vec3 tis=vec3(.42,.14,.14)*(.7+.6*fbm(u*.8)); vec3 der=vec3(.62,.24,.22)*(.55+.9*fbm(u*vec2(.7,2.4))); vec3 c=mix(der,tis,smoothstep(-.6,.6,u.y)); gl_FragColor=vec4(mix(c,sky,smoothstep(7.0,7.6,u.y)),1.); }` }));
back.position.set(0, 4, -4.2); back.renderOrder = -5; deep.add(back);

function tube(pts, rad, sides = 8) {   // open tube through pts; rad(0..1) gives the radius
  const n = pts.length, pos = new Float32Array(n * sides * 3), nor = new Float32Array(n * sides * 3), idx = []; let u = null;
  for (let i = 0; i < n; i++) { const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); u = u ? u.addScaledVector(d, -u.dot(d)).normalize() : (Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize(); const v = d.clone().cross(u), r = rad(i / (n - 1));
    for (let j = 0; j < sides; j++) { const a = j / sides * TAU, o = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)), k = (i * sides + j) * 3; o.toArray(nor, k); pos[k] = pts[i].x + o.x * r; pos[k + 1] = pts[i].y + o.y * r; pos[k + 2] = pts[i].z + o.z * r; if (i < n - 1) { const a0 = i * sides + j, a1 = i * sides + (j + 1) % sides; idx.push(a0, a1, a0 + sides, a1, a1 + sides, a0 + sides); } } }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g; }
{ // fibre bundles in the layer below, plus the thin sheet the bottom row stands on
  const R = rng(23), fib = new THREE.MeshPhysicalMaterial({ color: '#e8b09c', roughness: .55, clearcoat: .3 }), fib2 = new THREE.MeshPhysicalMaterial({ color: '#c77d74', roughness: .6 });
  for (let i = 0; i < 70; i++) { const y = -.38 - R() * 3.4, z = .3 - R() * 3, a = (R() - .5) * .5, p = R() * 6, am = .08 + R() * .12; deep.add(new THREE.Mesh(tube(Array.from({ length: 60 }, (_, k) => { const x = -10 + k / 59 * 20; return V(x, y + a * x * .25 + am * Math.sin(x * 1.3 + p) + baseY(x) * .8, z + .1 * Math.sin(x + p)); }), () => .035 + .05 * (i % 3), 8), i % 3 ? fib2 : fib)); }
  const sheet = new THREE.Mesh(tube(Array.from({ length: 160 }, (_, k) => { const x = -11 + k / 159 * 22; return V(x, -.05 + baseY(x), .1); }), () => .05, 10), new THREE.MeshPhysicalMaterial({ color: '#ffd2b4', roughness: .4, clearcoat: .5 })); sheet.scale.z = 3; deep.add(sheet); }

// ---------- melanocytes: body in the bottom row, arms along the borders between cells ----------
const graph = (() => { const id = new Map(), P = [], E = []; const get = p => { for (let i = 0; i < P.length; i++) if (Math.hypot(P[i][0] - p[0], P[i][1] - p[1]) < .035) return i; P.push(p); E.push(new Set()); return P.length - 1; };
  for (const s of FRONT) if (s.r < 5 && s.poly.length > 2) { s.vi = s.poly.map(get); s.vi.forEach((a, i) => { const b = s.vi[(i + 1) % s.vi.length]; if (a !== b) { E[a].add(b); E[b].add(a); } }); } return { P, E }; })();
const AZ = .33;   // depth of the arms, in the grooves of the cut face
function melanocyte(site, reach, max) { const { P, E } = graph, D = P.map(() => 1e9), prev = P.map(() => -1), C = V(site.x, site.poly.reduce((a, p) => a + p[1], 0) / site.poly.length, .16), open = new Set();
  for (const i of site.vi) { if (P[i][1] < C.y - .1) continue; D[i] = Math.hypot(P[i][0] - C.x, P[i][1] - C.y); open.add(i); }
  while (open.size) { let b = -1; for (const i of open) if (b < 0 || D[i] < D[b]) b = i; open.delete(b); for (const o of E[b]) { if (P[o][1] < .3 + baseY(P[o][0])) continue; const d = D[b] + Math.hypot(P[o][0] - P[b][0], P[o][1] - P[b][1]); if (d < D[o] - 1e-9) { D[o] = d; prev[o] = b; open.add(o); } } }
  const targets = FRONT.filter(s => s !== site && s.mel === undefined && s.r < 4 && s.cx !== undefined).map(s => { const v = s.vi.filter(i => P[i][1] < s.cy + .15 || s.r === 0).sort((a, b) => D[a] - D[b])[0]; return { s, v, d: v === undefined ? 1e9 : D[v] }; }).filter(o => o.d < reach && MELS.every(([mx]) => Math.abs(o.s.cx - site.x) <= Math.abs(o.s.cx - mx))).sort((a, b) => a.d - b.d).slice(0, max);   // each serves its own patch, so arms of two never cross
  const via = new Set(targets.flatMap(o => { const q = []; for (let i = prev[o.v]; i >= 0; i = prev[i]) q.push(i); return q; }));   // corners that some arm runs through
  const paths = targets.map(o => { let p = []; for (let i = o.v; i >= 0; i = prev[i]) p.unshift(V(P[i][0], P[i][1], AZ)); p.unshift(C.clone()); for (let k = 0; k < 2; k++) p = p.flatMap((a, i) => i === p.length - 1 ? [a] : i === 0 ? [a, a.clone().lerp(p[1], .75)] : [a.clone().lerp(p[i + 1], .25), a.clone().lerp(p[i + 1], .75)]); return { cell: o.s, pts: p, inner: via.has(o.v) }; });
  const segs = [], seen = new Set(); let far = 0;
  for (const p of paths) { let d = 0, L = p.pts.slice(1).reduce((a, q, i) => a + q.distanceTo(p.pts[i]), 0); p.len = L; far = Math.max(far, L); const rr = x => .072 + .15 * Math.exp(-x / .30);   // depends only on the distance from the body
    if (!p.inner) /* a path that ends halfway along a longer arm would leave its round end, a pale ring, in it */ for (let i = 1; i < p.pts.length; i++) { const a = p.pts[i - 1], b = p.pts[i], l = a.distanceTo(b), key = [a.x, a.y, b.x, b.y].map(v => v.toFixed(2)).join(); if (!seen.has(key)) { seen.add(key); segs.push([a, b, rr(d), rr(d + l), l * l]); } d += l; } }
  const f = (x, y, z) => { const ex = (x - C.x) / .40, ey = (y - C.y) / .40, ez = (z - C.z) / .30, el = Math.hypot(ex, ey, ez); let r = (el - 1) * .32 + .02 * Math.sin(x * 9) * Math.sin(y * 8 + 1);
    for (const [a, b, r0, r1, l2] of segs) { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, k = l2 ? clamp(((x - a.x) * bx + (y - a.y) * by + (z - a.z) * bz) / l2) : 0, d = Math.hypot(x - a.x - k * bx, y - a.y - k * by, z - a.z - k * bz) - mix(r0, r1, k), h = Math.max(0, .07 - Math.abs(r - d)) / .07; r = Math.min(r, d) - h * h * .0175; } return r; };
  const all = paths.flatMap(p => p.pts), lo = V(Math.min(...all.map(p => p.x), C.x - .4) - .2, Math.min(C.y - .5, ...all.map(p => p.y - .15)), -.26), hi = V(Math.max(...all.map(p => p.x), C.x + .4) + .2, Math.max(...all.map(p => p.y)) + .2, .62);
  return { C, paths, geo: nets(f, lo, hi, .036).geo, far }; }
const MU = { lit: { value: 0 }, wave: { value: -1 }, wake: { value: 0 } };
const melMat = (front, C) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: front ? THREE.FrontSide : THREE.BackSide, uniforms: { C: { value: C }, wave: MU.wave, wake: MU.wake }, vertexShader: 'varying vec3 n,w; void main(){ w=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: NOISE + `uniform vec3 C; uniform float wave,wake; varying vec3 n,w; void main(){ vec3 N=normalize(n),E=normalize(cameraPosition-w),L=vec3(-.36,.8,.48); float d=length(w-C), fr=pow(max(0.,1.-abs(dot(N,E))),2.), m=n3(w*7.)*.6+n3(w*19.)*.4; float gl=exp(-pow((d-wave)/.35,2.))*step(0.,wave)+wake*.35;
` + (front ? 'float s=pow(max(0.,dot(N,normalize(L+E))),45.); vec3 c=mix(vec3(.10,.62,.55),vec3(.72,1.,.90),fr)*(.8+.3*max(0.,dot(N,L)))+vec3(.9,1.,.95)*s*.7+vec3(.35,1.,.75)*gl*.45; gl_FragColor=vec4(c,clamp(.05+.08*m+.72*fr+.5*s+gl*.2,0.,1.));'
    : 'vec3 c=vec3(.045,.30,.29)*(.55+.9*m)*(.75+.6*max(0.,dot(-N,L)))+vec3(.1,.5,.36)*gl*.5; gl_FragColor=vec4(c*1.5,.96);') + ' }' });
const MEL = MELS.map(([, id]) => { const site = FRONT.find(s => s.mel === id), m = melanocyte(site, 4.7, 26); const b = new THREE.Mesh(m.geo, melMat(false, m.C)), f = new THREE.Mesh(m.geo, melMat(true, m.C)); b.renderOrder = 26; f.renderOrder = 29; deep.add(b, f);
  const nuc = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), nucMat(false)); nuc.scale.set(.17, .19, .15); nuc.position.copy(m.C).add(V(.02, -.13, -.02)); nuc.renderOrder = 27; deep.add(nuc); return m; });

// ---------- the parcels: every one keeps its identity from the melanocyte to its place in a cap ----------
const PAR = []; {
  const R = rng(77), via = new Map(); MEL.forEach((m, i) => m.paths.forEach(p => { if (!via.has(p.cell) || p.cell.hero && i === 0) via.set(p.cell, { m, p, i }); }));
  let seq = 0;
  LAYERS.forEach((S, L) => { for (const s of S) { if (s.r > 3 || s.mel !== undefined || !s.nr || Math.abs(s.cx) > 7.5) continue; const w = L ? null : via.get(s), n = s.hero ? 54 : L ? 15 : 25; if (!L && !w) continue;   // no arm, no parcels
    for (let i = 0; i < n; i++) { // cap slot: on a shell just outside the nucleus, within 64 degrees of straight up (the sun side)
      const u = (i + .5) / n, ps = Math.acos(1 - u * (1 - Math.cos(1.12))), az = i * 2.39996 + R() * .5, lift = 1.13 + (i % 2) * .13 + R() * .05, slot = q => V(Math.sin(q) * Math.cos(az) * s.nr[0] * lift, Math.cos(q) * s.nr[1] * lift, Math.abs(Math.sin(q) * Math.sin(az)) * s.nr[2] * lift * 1.05), cap = slot(ps * .88);
      const ta = i * 2.39996 + R() * 1.1, sr = s.hero ? 1.16 + R() * .30 : 1.24 + R() * .42;   // loose spot: scattered all round the nucleus, so nothing reads as a row or a smile
      const loose = V(Math.sin(ta) * s.nr[0] * sr, Math.cos(ta) * s.nr[1] * sr, .10 + R() * .24); loose.x = clamp(loose.x, -.52, .52);
      const a = R() * TAU, q = Math.sqrt(R()) * .29, home = w ? V(w.m.C.x + Math.cos(a) * q, w.m.C.y + .06 + Math.sin(a) * q * .85, w.m.C.z + .16 + R() * .09) : null;
      PAR.push({ s, L, w, cap, loose, home, u: R(), v: R(), early: w && i % 8 === 0, mid: i % 8 < 5, rot: R() * PI, size: s.hero ? 1 : .88, len: w ? w.p.len : 0, seq: seq++ }); } } }); }
const parGeo = new THREE.SphereGeometry(1, 14, 10), parMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .5, clearcoat: .35, clearcoatRoughness: .4, transparent: true, envMapIntensity: .8 });
// one mesh per layer, so deeper parcels stay behind the cells in front of them
const parMesh = [0, 1, 2].map(L => { const list = PAR.filter(p => p.L === L); list.forEach((p, i) => p.i = i); const m = new THREE.InstancedMesh(parGeo, parMat, list.length); m.renderOrder = L ? (2 - L) * 10 + 2 : 30; m.frustumCulled = false; deep.add(m); return m; });
const PALE = new THREE.Color('#6a3a1a'),   // melanin is brown from the first grain; it only deepens
 DARK = new THREE.Color('#54280f'), cTmp = new THREE.Color();
const along = (p, k) => { let d = clamp(k) * p.len; const P = p.pts; for (let i = 1; i < P.length; i++) { const l = P[i].distanceTo(P[i - 1]); if (d <= l || i === P.length - 1) return P[i - 1].clone().lerp(P[i], clamp(d / (l || 1))); d -= l; } return P[0].clone(); };
const TRIP = 1.8, SPREAD = Math.max(.5, T.around - T.handed - TRIP - .2);
const RELOOSE = T.notSign + .4;   // while only skin is on screen; the last cell shot then shows the caps being put up once more
const around = (a, b, k, c) => { const a0 = Math.atan2(a.x - c.x, a.y - c.y), b0 = Math.atan2(b.x - c.x, b.y - c.y), d = ((b0 - a0) % TAU + TAU + PI) % TAU - PI, r = mix(Math.hypot(a.x - c.x, a.y - c.y), Math.hypot(b.x - c.x, b.y - c.y), k); return V(c.x + Math.sin(a0 + d * k) * r, c.y + Math.cos(a0 + d * k) * r, mix(a.z, b.z, k)); };   // round the nucleus, not across it
function parcel(p, t) {   // -> [position, size 0..1, darkness 0..1, angle]
  const c = V(p.s.cx, p.s.cy - .02, .04), g0 = t < RELOOSE ? T.gather + .55 * p.u : T.putting + .2 * p.u, gk = ss(g0, g0 + (t < RELOOSE ? 1.25 : .72), t), cap = p.cap;
  const settle = q => { // round the nucleus, never through it
    const a0 = Math.atan2(q.x, q.y), a1 = Math.atan2(cap.x, cap.y), r = mix(Math.hypot(q.x, q.y), Math.hypot(cap.x, cap.y), gk) + .015 * Math.sin(gk * PI), a = mix(a0, a1, gk); return V(c.x + Math.sin(a) * r, c.y + Math.cos(a) * r, mix(q.z, cap.z, gk) + .16 * Math.sin(gk * PI)); };
  const jig = .012 * (1 - gk), J = V(jig * Math.sin(t * 2.3 + p.seq), jig * Math.cos(t * 1.9 + p.seq * 1.7), 0), z = p.L ? LZ[p.L] : 0;
  let P, size, dark = ss(T.colour + .5 * p.v, T.colour + .5 * p.v + .55, t), ang = mix(p.rot, -Math.atan2(cap.x, cap.y), gk);
  if (!p.w) { const go = T.handed + TRIP + SPREAD * p.u, k = ss(go, go + 1.1, t); size = ss(0, .3, k); P = settle(p.loose); P.x += p.loose.x * (1 - k) * .55; P.y += p.loose.y * (1 - k) * .55; P.z += z; dark = 1; }   // cells further back: in from the cell's edge, after the first deliveries
  else { const bud = p.early ? T.job + (T.melanin - T.job) * p.v : p.mid ? T.colour + (T.going - T.colour - .3) * p.v : T.going + .7 * p.v; size =ss(bud, bud + .4, t); if (!p.early) dark = 1;
    const go = T.handed + SPREAD * p.u, k = ss(go, go + TRIP, t) , hand = ss(go + TRIP - .12, go + TRIP + 1.0, t);
    if (k <= 0) P = p.home.clone(); else { P = along(p.w.p, k); P.lerp(p.home, 1 - ss(0, .22, k)); if (k > .02 && k < .98) { const n = along(p.w.p, k + .03); ang = mix(ang, Math.atan2(n.y - P.y, n.x - P.x), ss(.02, .15, k) * (1 - ss(.85, .98, k))); } }
    if (hand > 0) P = around(P, settle(p.loose), hand, c); }
  return [P.add(J), size, dark, ang]; }
// melanin starts as fine loose grains; on "packed" each handful of grains draws together and becomes one parcel
const GR = 7, GRAINS = PAR.filter(p => p.w).flatMap(p => { const R = rng(4000 + p.seq); return Array.from({ length: GR }, () => { const a = R() * TAU, q = .02 + .07 * Math.sqrt(R()); return { p, off: V(Math.cos(a) * q, Math.sin(a) * q * .8, (R() - .5) * .10), r: .011 + .007 * R() }; }); });
const grainMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), parMat, GRAINS.length); grainMesh.renderOrder = 30; grainMesh.frustumCulled = false; deep.add(grainMesh);
const packAt = (p, t) => ss(T.packed + .7 * p.v, T.packed + .7 * p.v + .55, t);
function drawGrains(t) { grainMesh.visible = t > T.job && t < T.handed; if (!grainMesh.visible) return; const S = V(1, 1, 1), Q = new THREE.Quaternion(); let last, P, k, d, q; GRAINS.forEach(({ p, off, r }, i) => { if (p !== last) { last = p; [P, k, d] = parcel(p, t); q = packAt(p, t); } const s = r * k * (1 - ss(.7, 1, q)); if (s <= 0) return grainMesh.setMatrixAt(i, ZERO);
    grainMesh.setMatrixAt(i, M4.compose(P.clone().addScaledVector(off, (1 - .85 * q) * (1 + .06 * Math.sin(t * 3 + i))), Q, S.setScalar(s))); grainMesh.setColorAt(i, cTmp.copy(PALE).lerp(DARK, d)); }); grainMesh.instanceMatrix.needsUpdate = true; if (grainMesh.instanceColor) grainMesh.instanceColor.needsUpdate = true; }
function drawParcels(t) { drawGrains(t); const zAxis = V(0, 0, 1), S = V(1, 1, 1); PAR.forEach(p => { const i = p.i, me = parMesh[p.L], [P, k0, d, a] = parcel(p, t), k = p.w ? k0 * ss(.35, 1, packAt(p, t)) : k0; if (k <= 0) { me.setMatrixAt(i, ZERO); return; } const b = .056 * k * p.size; S.set(b, b * .66, b * .66); me.setMatrixAt(i, M4.compose(P, Q4.setFromAxisAngle(zAxis, a), S)); cTmp.copy(PALE).lerp(DARK, d); if (p.L) cTmp.lerp(FOGC, p.L * .22); me.setColorAt(i, cTmp); }); for (const m of parMesh) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
const FOGC = new THREE.Color('#8a4238');
parMesh.forEach(m => m.setColorAt(0, PALE));

// ---------- the DNA inside the one nucleus we follow: right-handed double helix, 10.5 steps a turn ----------
const dna = new THREE.Group(); deep.add(dna); const HR = .068, PITCH = .232, HL = .60, DNA_ROT = .62;
const bb = ['#8fd4ff', '#d9f0ff'].map(c => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: c, roughness: .25, clearcoat: 1, emissive: c, emissiveIntensity: .22, transparent: true })); m.renderOrder = 23; m.frustumCulled = false; dna.add(m); return m; });
const NB = Math.floor(HL / PITCH * 10.5), rung = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: .6, transparent: true }), NB * 2); rung.renderOrder = 23; rung.frustumCulled = false; dna.add(rung);
const BASES = ['#ffd166', '#ff8fab', '#7ee0a1', '#b79cff'].map(c => new THREE.Color(c)), RED = new THREE.Color('#ff2410'), DMG = Math.round(NB / 2);
const staple = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, .05, .01), transparent: true })); staple.renderOrder = 24; dna.add(staple);
const dnaGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowSprite, color: '#d80a00', transparent: true, depthWrite: false })); dnaGlow.renderOrder = 24; dna.add(dnaGlow);
{ const R = rng(5), m = new THREE.MeshBasicMaterial({ color: '#2c78c8', transparent: true, opacity: .42, depthWrite: false }); // the rest of the DNA, loosely looped behind
  for (let i = 0; i < 9; i++) { const c = V((R() - .5) * .22, (R() - .5) * .2, -.14 - R() * .05), a = R() * 6, b = .10 + R() * .09, q = R() * 6; const g = new THREE.Mesh(tube(Array.from({ length: 90 }, (_, k) => { const s = k / 89 * TAU; return V(NC.x + c.x + b * Math.cos(s + a) + .05 * Math.sin(3 * s + q), NC.y + c.y + b * .8 * Math.sin(s) + .04 * Math.cos(4 * s + a), NC.z + c.z + .03 * Math.sin(5 * s)); }), () => .0085, 6), m); g.renderOrder = 22; deep.add(g); } }
const enz = [0, 1].map(i => { const g = new THREE.SphereGeometry(1, 48, 36), p = g.attributes.position, R = rng(60 + i), B = Array.from({ length: 9 }, () => V(R() - .5, R() - .5, R() - .5).normalize()); for (let k = 0; k < p.count; k++) { const v = V(p.getX(k), p.getY(k), p.getZ(k)); v.multiplyScalar(1 + B.reduce((a, b) => a + .16 * Math.max(0, v.dot(b)) ** 5, 0)); p.setXYZ(k, v.x, v.y, v.z); } g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#7dff9a', emissive: '#1f9a4a', emissiveIntensity: .45, roughness: .3, clearcoat: .8, transparent: true, opacity: .8 })); m.renderOrder = 24; deep.add(m); return m; });
function drawDNA(t) { const kink = kinkAt(t), rep = repairAt(t), hit = curve(KINK, t), bend = kink * PI / 6, N = 121, ds = HL / (N - 1), ax = [], mid = (N - 1) / 2; // axis: two straight halves meeting at a 30 degree bend
  const dirA = i => DNA_ROT + bend * (ss(-3, 3, (i - mid)) - .5) + .05 * Math.sin(i * .05); ax[mid] = V(0, 0, 0); for (let i = mid + 1; i < N; i++) ax[i] = ax[i - 1].clone().add(V(Math.cos(dirA(i)) * ds, Math.sin(dirA(i)) * ds, 0)); for (let i = mid - 1; i >= 0; i--) ax[i] = ax[i + 1].clone().sub(V(Math.cos(dirA(i)) * ds, Math.sin(dirA(i)) * ds, 0));
  const spin = .35 - mid * ds / PITCH * TAU + .22 * Math.sin((t - T.damages) * .5), on = /* the damaged step stays on the side we see */ (i, ph) => { const j = clamp(i, 0, N - 1), a0 = Math.floor(j), a = ax[a0].clone().lerp(ax[Math.min(N - 1, a0 + 1)], j - a0), th = dirA(j), q = j * ds / PITCH * TAU + ph + spin, r = HR * (1 + .28 * kink * Math.exp(-(((j - mid) / 7) ** 2))); return a.add(V(-Math.sin(th) * Math.cos(q) * r, Math.cos(th) * Math.cos(q) * r, Math.sin(q) * r)).add(NC).add(V(0, -.02, .02)); };
  bb.forEach((m, s) => { m.geometry.dispose(); m.geometry = tube(Array.from({ length: N }, (_, i) => on(i, s ? 2.45 : 0)), x => .0135 * Math.min(1, 12 * Math.min(x, 1 - x) + .1), 9); });
  const Y = V(0, 1, 0), dm = [];
  for (let i = 0; i < NB; i++) { const x = (i + .5) / NB * (N - 1), a = on(x, 0), b = on(x, 2.45), isD = i === DMG || i === DMG - 1; let m = a.clone().lerp(b, .5); if (isD) { const o = on((DMG / NB) * (N - 1), 0); m.lerp(o, .34 * kink); dm.push(a.clone().lerp(m, .62)); }
    [[a, m], [m, b]].forEach(([p, q], h) => { const d = q.clone().sub(p), l = d.length(); rung.setMatrixAt(i * 2 + h, M4.compose(p.clone().lerp(q, .5), Q4.setFromUnitVectors(Y, d.multiplyScalar(1 / l)), V(isD ? .0085 + .004 * hit * (1 - rep) : .0085, l, isD ? .0085 + .004 * hit * (1 - rep) : .0085))); const base = (i * 7 + (i >> 1)) % 4; cTmp.copy(BASES[h ? base ^ 1 : base]); if (isD) cTmp.lerp(RED, hit * (1 - rep)); rung.setColorAt(i * 2 + h, cTmp); }); }
  rung.instanceMatrix.needsUpdate = true; rung.instanceColor.needsUpdate = true;
  const j = dm[0].clone().lerp(dm[1], .5), dv = dm[1].clone().sub(dm[0]); staple.position.copy(j); staple.quaternion.setFromUnitVectors(V(1, 0, 0), dv.clone().normalize()); const sz = hit * (1 - rep); staple.scale.set(.6 * dv.length() + .022 * sz, .026 * sz + 1e-4, .026 * sz + 1e-4); staple.visible = sz > .01;
  dnaGlow.position.copy(j).add(V(0, 0, -.09)); dnaGlow.scale.setScalar(.60 + .05 * Math.sin(t * 7)); dnaGlow.material.opacity = .95 * hit * (1 - rep) + .55 * Math.exp(-(((t - T.damages - .12) / .16) ** 2));
  enz.forEach((m, i) => { const k = ss(T.but + .1 + i * .15, T.repairs + .1 + i * .12, t), out = V(i ? .30 : -.30, i ? -.16 : .20, .14), w = .010 * Math.sin(t * 5 + i * 2); m.position.copy(j).add(V(i ? .062 : -.062, i ? -.045 : .045, .05)).add(out.multiplyScalar(1 - k)).add(V(w, -w, 0)); m.scale.setScalar(.056 * ss(0, .35, k) + 1e-5); m.rotation.set(t * .7, t * .9 + i, 0); m.material.opacity = .82 * ss(0, .3, k) * (1 - ss(T.then, T.inside, t)); m.visible = m.material.opacity > .01; });
  const op = curve([[T.cells, .15], [T.damages, 1], [T.does - .3, 1], [T.packed, .45], [T.then, .45], [T.inside, .62]], t) * ss(T.slips, T.cells, t); return { hit: j, op }; }

// ---------- message, alarm rings, rays, sparks, sunscreen ----------
const msg = Array.from({ length: 16 }, (_, i) => { const R = rng(900 + i * 13), m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#ffe04a', emissive: '#ffb300', emissiveIntensity: 1.1, roughness: .3, clearcoat: 1, transparent: true })), h = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowSprite, color: '#ffcf3a', transparent: true, depthWrite: false })); m.renderOrder = 41; h.renderOrder = 40; deep.add(m, h); return { m, h, a: R() * 0 + i / 16, b: R(), c: R(), d: R() }; });
function drawMessage(t) { const path = MEL[0].paths.find(p => p.cell.hero), C = MEL[0].C; for (const q of msg) { const born = ss(T.message + .3 * q.b, T.message + .3 * q.b + .5, t), go = T.drifts + .45 * q.c, k = ss(go, go + 1.75, t), gone = ss(go + 1.6, go + 2.15, t);
    const a = q.a * TAU, start = V(NC.x + Math.cos(a) * .30 - .06, hero.cy - .36 - .13 * q.d, .46), stop = V(C.x + Math.cos(q.a * PI) * .36, C.y + .12 + Math.sin(q.a * PI) * .26, .5), mid = along(path, .6), P = k < .5 ? start.clone().lerp(mid.setZ(.52), ss(0, .5, k) * .8) : mid.setZ(.52).lerp(stop, mix(0, 1, ss(.5, 1, k))); if (k >= .5) P.lerp(start.clone().lerp(along(path, .6).setZ(.52), .8), 1 - ss(.5, .62, k));
    P.x += (.07 * Math.sin(t * 2.2 + q.b * 9) + (q.d - .5) * .3) * Math.sin(k * PI) + .02 * Math.sin(t * 3 + q.c * 8); P.y += .02 * Math.cos(t * 2.6 + q.d * 8); const s = born * (1 - gone); q.m.visible = q.h.visible = s > .005; q.m.position.copy(P); q.h.position.copy(P); q.m.scale.setScalar(.034 * s + 1e-5); q.h.scale.setScalar(.22 * s + 1e-5); q.h.material.opacity = .75 * s; } }
const ringM = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 90), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, .5, .15), transparent: true, depthWrite: false, depthTest: false })); m.renderOrder = 42; m.position.copy(NC).setZ(.5); deep.add(m); return m; });
const alarmAt = t => { const on = ss(T.alarm, T.alarm + .25, t), off = 1 - ss(T.drifts, T.drifts + 1.3, t); return on * off * (.68 + .32 * Math.cos((t - T.alarm - .25) * TAU / .62)); };
const pulseAt = t => [at('The cell notices'), T.notices].reduce((a, b) => a + ss(b, b + .16, t) * (1 - ss(b + .16, b + .40, t)), 0);   // "the cell notices": the nucleus swells twice, like a start
const NR = 12, rays = Array.from({ length: NR }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { head: { value: 0 }, tail: { value: 0 }, len: { value: 1 }, a: { value: 1 }, tt: { value: 0 }, wl: { value: .3 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float head,tail,len,a,tt,wl; varying vec2 u; void main(){ float x=u.x*len, y=(u.y-.5)*2., s=y-.52*sin((x-tt)/wl*6.283); float in_=smoothstep(tail-.02,tail+.10,u.x)*(1.-smoothstep(head-.035,head,u.x)); float core=exp(-s*s/.012), halo=exp(-s*s/.12), beam=exp(-y*y/.22)*.42; vec3 c=mix(vec3(.42,.06,1.),vec3(.95,.78,1.6),core); gl_FragColor=vec4(c,clamp(core+halo*.55+beam,0.,1.)*in_*a); }' })); m.renderOrder = 50; m.visible = false; deep.add(m); return m; });
const sparks = Array.from({ length: NR }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowSprite, transparent: true, depthWrite: false, depthTest: false })); m.renderOrder = 51; m.visible = false; deep.add(m); return m; });
// a volley: [end point, start time, how it ends]. Sun is up and to the left; every ray comes from there.
const SUNDIR = V(-.27, 1, 0).normalize(), cellAt = (r, x) => FRONT.filter(s => s.r === r && s.nr).sort((a, b) => Math.abs(a.cx - x) - Math.abs(b.cx - x))[0];
const capTop = (s, o = 0) => V(s.cx + s.nr[0] * Math.sin(o) * 1.3, s.cy - .02 + s.nr[1] * Math.cos(o) * 1.3, 0), nucIn = (s, x = 0, y = 0) => V(s.cx + x * s.nr[0], s.cy + y * s.nr[1], 0);
const lowest = [cellAt(1, -1.3), cellAt(1, 1), cellAt(2, -1.6), cellAt(2, 1.8), cellAt(1, 2), cellAt(0, .7)];
const surf = (P, y) => P.clone().addScaledVector(SUNDIR, (y - P.y) / SUNDIR.y);
const VOLLEYS = [
  { from: 3.2, t: T.uv, fly: T.damages - T.uv, hold: .5, w: .26, list: [[V(NC.x, NC.y, 0), 0, 'dna'], [nucIn(cellAt(3, -1.4), .1, .1), .15, 'dna'], [nucIn(cellAt(2, 1.8), -.1, .1), .3, 'dna'], [nucIn(cellAt(1, -1.3), 0, .2), .1, 'dna'], [nucIn(cellAt(4, .6), .1, 0), .35, 'dna'], [nucIn(cellAt(3, 2.6), 0, 0), .22, 'dna']] },
  { from: -1.7, t: T.more, fly: T.hits - T.more, hold: .85, w: .17, list: [[capTop(hero, -.45), 0, 'cap'], [capTop(hero, .12), .22, 'cap'], [V(NC.x + .17, NC.y - .02, 0), .42, 'dna'], [capTop(cellAt(2, -.7), .1), .12, 'cap'], [nucIn(cellAt(2, 1.6), .3, .1), .3, 'dna'], [capTop(cellAt(2, 1.6), -.4), .05, 'cap']] },
  { t: T.weak + .1, fly: T.very - T.weak + .25, hold: .75, w: .24, list: [[capTop(lowest[0]), .05, 'cap'], [nucIn(lowest[1], .1, .1), .12, 'dna'], [nucIn(lowest[2], .2, 0), 0, 'dna'], [capTop(lowest[3]), .2, 'cap'], [nucIn(lowest[4], 0, .1), .28, 'dna'], [capTop(hero, -.1), .16, 'cap'], [nucIn(lowest[5], 0, .1), .3, 'dna'], [V(NC.x + .15, NC.y, 0), .34, 'dna']] },
  { from: 3, t: T.screen - .02, fly: .3, hold: .5, w: .26, list: [[V(-2.4, 0, 0), .0, 'cream'], [V(-1.4, 0, 0), .05, 'cream'], [V(-.5, 0, 0), .1, 'cream'], [V(.5, 0, 0), .06, 'cream'], [V(1.4, 0, 0), .14, 'cream'], [V(2.3, 0, 0), .1, 'cream'], [nucIn(cellAt(3, .9), 0, .1), .1, 'dna']] }];
for (const [P, , how] of VOLLEYS[3].list) if (how === 'cream') P.y = TOP + .10;   // the top of the sunscreen
function drawRays(t) { rays.forEach(r => r.visible = false); sparks.forEach(r => r.visible = false); let i = 0;
  for (const v of VOLLEYS) for (const [B, d, how] of v.list) { const t0 = v.t + d, t1 = t0 + v.fly * (d ? .95 : 1), t2 = t1 + v.hold, r = rays[i % NR], sp = sparks[i % NR]; if (t < t0 || t > t2 + .5) continue; i++;
    const A = surf(B, TOP + (v.from ?? 5.2)), len = A.distanceTo(B), k = clamp((t - t0) / (t1 - t0)); r.visible = true; const X = B.clone().sub(A).normalize(); r.position.copy(A).lerp(B, .5).setZ(.62); r.rotation.z = Math.atan2(X.y, X.x); r.scale.set(len, v.w, 1); const u = r.material.uniforms; u.len.value = len; u.head.value = k * 1.02 + .005; u.tail.value = ss(t2 - .15, t2 + .45, t) * 1.05 - .15; u.a.value = 1; u.tt.value = t * 2.6; u.wl.value = v.w * 1.7;
    const f = ss(t1 - .03, t1 + .1, t) * (1 - ss(t2, t2 + .4, t)); sp.visible = f > .01; sp.position.copy(B).setZ(.66); const big = how === 'dna' ? 2.3 : 1.25; sp.scale.setScalar(v.w * big * (1 + .12 * Math.sin(t * 9 + d * 20))); sp.material.color.set(how === 'dna' ? '#ff5a3c' : how === 'cap' ? '#c79bff' : '#e8d8ff'); sp.material.opacity = f * (how === 'dna' ? .95 : .75); } }
// the same ultraviolet, outside: it comes from the sun's side and lands where the damage then glows
const skinRays = HITS.slice(0, 5).map(() => { const m = new THREE.Mesh(rays[0].geometry, rays[0].material.clone()); m.renderOrder = 30; m.matrixAutoUpdate = false; beach.add(m); return m; });
function drawSkinRays(t) { skinRays.forEach((m, i) => { const d = HITS[i].d, p = moved(HITS[i].p), t0 = .12 + d, t1 = t0 + .5, t2 = t1 + .15; m.visible = t > t0 && t < t2 + .5; if (!m.visible) return; const S = p.clone().add(V(-.60, .72, -.34).multiplyScalar(26)), len = 26, X = p.clone().sub(S).normalize(), Z = cam.position.clone().sub(p).normalize(), Y = Z.clone().cross(X).normalize(); Z.crossVectors(X, Y);
    m.matrix.makeBasis(X.multiplyScalar(S.distanceTo(p)), Y.multiplyScalar(1.1), Z).setPosition(S.lerp(p, .5)); const u = m.material.uniforms; u.len.value = len; u.head.value = clamp((t - t0) / (t1 - t0)) * 1.02 + .005; u.tail.value = ss(t2 - .15, t2 + .45, t) * 1.05 - .15; u.tt.value = t * 14; u.wl.value = 2.6; }); }
const cream = (() => { const s = new THREE.Shape(), n = 80; s.moveTo(0, 0); for (let i = 0; i <= n; i++) { const x = i / n; s.lineTo(x, (.24 + .035 * Math.sin(x * 34) + .02 * Math.sin(x * 71)) * Math.min(1, Math.sqrt(Math.min(x, 1 - x) * 40 + .001))); } s.lineTo(1, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelSize: .03, bevelThickness: .08, bevelSegments: 4 }); const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#fbfaf4', roughness: .28, clearcoat: 1, emissive: '#8f8a80', emissiveIntensity: .5, transparent: true })); m.renderOrder = 19; m.position.set(-7, TOP - .15, -3.08); deep.add(m); return m; })();

// camera in the cutaway: [time, x, y, view width]
const CAM = [[T.zoom, 0, 7.0, 8.6], [T.uv - .75, 0, 6.5, 7.9], [T.uv + .1, .05, 5.35, 6.0], [T.slips, .15, 4.9, 5.7], [T.damages - .08, NC.x, NC.y - .02, 1.06], [T.dna, NC.x, NC.y - .02, .98], [end('running'), NC.x + .03, NC.y, .90], [T.notices + .2, NC.x, NC.y, 1.12], [end('alarm'), NC.x - .12, NC.y - .3, 2.5],
  [T.drifts, .05, 1.95, 3.0], [T.kind + .3, -.2, 1.65, 3.3], [T.arms + .3, -.15, 2.0, 4.6], [end('arms'), -.15, 2.0, 4.7], [T.dark, -.50, .98, 1.75], [end('melanin'), -.52, .95, 1.6], [T.repairs - .08, NC.x, NC.y, 1.0], [T.does - .45, NC.x, NC.y, .92], [T.colour + .25, -.35, 1.2, 2.5], [T.going, -.45, 1.05, 2.1], [T.packed, -.50, .86, 1.38], [end('parcels'), -.50, .84, 1.28], [T.handed + .9, .0, 1.85, 3.7], [T.around, .1, 2.0, 3.9],
  [T.inside, NC.x, NC.y + .02, 1.75], [T.parasol, NC.x, NC.y + .04, 1.5], [T.more + .1, NC.x - .05, NC.y + .30, 2.4], [T.instead, NC.x, NC.y + .22, 2.15], [T.millions + 1.0, 0, 4.7, 7.4], [T.weak - .5, .2, 3.2, 5.2], [T.very + .4, .25, 2.7, 4.6], [T.so, .25, 2.75, 4.5], [T.screen - .05, .1, 4.75, 6.7], [T.notSign, .1, 4.8, 6.9], [T.umb - .3, 1.6, 3.35, 5.0], [T.storm - .1, 1.8, 3.35, 4.3], [T.storm + .6, 1.8, 3.7, 5.4]];
const camW = CAM.map(k => [k[0], Math.log(k[3])]), camX = CAM.map(k => [k[0], k[1]]), camY = CAM.map(k => [k[0], k[2]]);
function lookDeep(t) { const w = Math.exp(curve(camW, t)), x = curve(camX, t) + w * .012 * Math.sin(t * .9), y = curve(camY, t) + w * .010 * Math.sin(t * .7 + 1), d = w * 16 / 9 / 2 / Math.tan(15 * PI / 180), yaw = .13 * Math.sin(t * .55 + .5), pit = .05 + .04 * Math.sin(t * .43); cam.near = .05; look(V(x + d * Math.sin(yaw), y + d * Math.sin(pit), d * Math.cos(yaw)), V(x, y, .1)); return w; }
function drawDeep(t) {
  AL.alarm.value = alarmAt(t); AL.clear.value = curve([[T.slips, 0], [T.damages, 1], [T.notices, 1], [T.alarm, .2], [T.but, .2], [T.repairs, 1], [T.does, .8], [T.packed, .1], [T.then, .1], [T.inside + .3, .75], [T.instead, .75], [T.millions + .8, 0]], t); AL.tt.value = t;
  const { op } = drawDNA(t); heroNuc.forEach(m => { m.material.uniforms.open.value = op; m.material.uniforms.alarm.value = AL.alarm.value; m.material.uniforms.pulse.value = pulseAt(t); m.scale.set(...hero.nr).multiplyScalar(1 + .13 * pulseAt(t)); });
  ringM.forEach((m, i) => { const k = (((t - T.alarm) / 1.05 - i / 3) % 1 + 1) % 1, live = ss(T.alarm + i * .35, T.alarm + i * .35 + .1, t) * (1 - ss(T.message + .1, T.drifts + .1, t)); m.scale.setScalar(.42 + .75 * k); m.material.opacity = live * .85 * Math.sin(PI * Math.sqrt(k)); m.visible = m.material.opacity > .01; });
  MU.wave.value = t > T.long && t < T.arms + 1.4 ? mix(-.4, 4, ss(T.long, T.arms + 1.3, t)) : -1; if (MU.wave.value < 0) MU.wave.value = -1; MU.wake.value = ss(T.kind, T.kind + .8, t) * (1 - .5 * ss(T.but, T.repairs, t));
  drawParcels(t); drawMessage(t); drawRays(t);
  const c = ss(at('need'), T.screen + .22, t); cream.visible = c > .001; cream.scale.x = 14 * c + 1e-4; cream.material.opacity = ss(0, .05, c) * (1 - ss(T.notSign + .1, T.notSign + .6, t));
  lookDeep(t); return deep; }

// ==================== 3. passing through the surface: a plain crossfade while both cameras keep moving the same way ====================
const rt = new THREE.WebGLRenderTarget(1080, 1920, { samples: 4, type: THREE.HalfFloatType });
const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: rt.texture }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 u; void main(){ gl_FragColor=vec4(texture2D(map,u).rgb,1.-smoothstep(0.,1.,k)); }' }));
veil.renderOrder = 999; veil.frustumCulled = false;
// [start, end, picture that arrives]
const CUTS = [[T.uv - .75, T.uv - .3, 'deep'], [T.millions + .75, T.millions + 1.2, 'skin'], [T.weak + .04, T.weak + .40, 'deep'], [T.notSign - .03, T.notSign + .33, 'skin'], [T.umb - .1, T.umb + .3, 'deep'], [T.storm - .02, T.storm + .4, 'skin']];
const DRAW = { skin: drawSkin, deep: drawDeep };
function draw3D(t) { let now = 'skin', prev = null, k = 1; for (const [a, b, id] of CUTS) if (t >= a) { prev = now; now = id; k = clamp((t - a) / (b - a)); }
  veil.removeFromParent();
  if (prev && k < 1) { const s = DRAW[prev](t); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null); const n = DRAW[now](t); veil.material.uniforms.k.value = k; n.add(veil); return n; }
  return DRAW[now](t); }

// ---------- labels: only words from the script ----------
const io = (a, b, t, f = .3) => ss(a, a + f, t) * (1 - ss(b - f, b, t));
const heroTop = [NC.x, NC.y + hero.nr[1] * 1.32, .2];
const LABELS = [
  [T.uv + .5, T.cells + .05, t => label('ULTRAVIOLET', 740, 260, 'center', rayPt(t), '#d9b3ff', io(T.uv + .5, T.cells + .05, t, .2))],
  [T.dna, at('The cell notices'), t => label('DNA', 250, 330, 'center', dnaPt(), '#a9dcff', io(T.dna, at('The cell notices'), t))],
  [T.message + .3, T.kind + .3, t => label('MESSAGE', 800, 1010, 'center', msgPt(), '#ffe14d', io(T.message + .3, T.kind + .3, t))],
  [T.arms, T.job + .25, t => label('LONG ARMS', 250, 290, 'center', armPt(), '#8ff5d8', io(T.arms, T.job + .25, t))],
  [at('called'), T.but + .2, t => label('MELANIN', 760, 330, 'center', firstPt(t), '#ffcf9a', io(at('called'), T.but + .2, t, .2))],
  [T.repairs, T.does - .1, t => label('REPAIRS', 270, 330, 'center', enz[0].position.toArray(), '#9dffb4', io(T.repairs, T.does - .1, t))],
  [at('parasol') - .1, T.more, t => label('TINY PARASOL', 540, 270, 'center', heroTop, '#ffcf9a', io(at('parasol') - .1, T.more, t))],
  [T.screen - .1, T.notSign - .04, t => label('SUNSCREEN', 760, 250, 'center', [1.6, TOP + .05, .1], '#ffffff', io(T.screen - .1, T.notSign - .04, t, .15))],   // gone before the skin fades in
  [at('sign'), T.umb - .1, t => label('DNA', 800, 900, 'center', [588, 940], '#a9dcff', io(at('sign'), T.umb - .1, t, .2))]];
let nowT = 0;
const rayPt = t => { const v = VOLLEYS[0], B = v.list[0][0], P = surf(B, TOP + v.from).lerp(B, clamp((t - v.t) / v.fly - .05)); return [P.x, P.y, .62]; };   // just behind the moving tip
const dnaPt = () => { const a = DNA_ROT + PI; return [NC.x + Math.cos(a) * .2, NC.y - .02 + Math.sin(a) * .2 + .05, .1]; };
const msgPt = () => msg[1].m.position.toArray();
const armPt = () => { const P = MEL[0].paths.slice().sort((a, b) => a.pts.at(-1).x - b.pts.at(-1).x)[0]; return along(P, .8).toArray(); };
const firstP = PAR.filter(p => p.early && p.w.i === 0)[3], firstPt = t => parcel(firstP, t)[0].toArray();
function overlay(t) { for (const [a, b, f] of LABELS) if (t > a && t < b) f(t); }

// ---------- checks ----------
const heroParcels = PAR.filter(p => p.s.hero);
function selfCheck() { const bad = [], ok = (c, s) => { if (!c) bad.push(s); };
  bad.push(...grows('pigment in the parcels', pigmentAt, 0, DUR), ...grows('repair', repairAt, 0, DUR), ...grows('tan while the voice says so', tanAt, T.zoom, END), ...grows('first tan', tanAt, 0, T.delay));
  ok(tanAt(0) === 0 && tanAt(T.later0) === 0, 'skin darkens before "shows up"'); ok(tanAt(T.zoom) === 0 && tanAt(T.looks) === 0, 'skin is dark before "looks darker"'); ok(PAR.every(p => parcel(p, T.parasol)[0].y > p.s.cy), 'a cap is not on the sun side in every cell'); ok(tanAt(T.darker) === 1 && tanAt(END) === 1, 'skin is not dark after "darker"'); ok(tanAt(DUR) === 0 && dayAt(DUR) % 1 === 0, 'skin does not return to the first frame');
  ok(curve(WATCH, 0) === 0 && curve(WATCH, DUR) === 0 && curve(WATCH, T.zoom) === 0 && curve(LIFT, DUR) === 0, 'the watch is not on the wrist, or the arm not on the towel, for the loop and the dive'); ok(curve(WATCH, T.back) === 1 && tanAt(T.back) === 1, 'the pale band is not seen before time runs back'); ok(PAR.every(p => !p.w || packAt(p, T.handed) === 1), 'parcels are handed out before they are packed');
  ok(repairAt(T.colour) > .3 && repairAt(DUR) < 1, 'repair must be under way, never finished, when the colour starts'); ok(kinkAt(T.damages) === 0 && kinkAt(T.dna) > .99, 'kink does not follow "damages"');
  const cap = heroParcels.map(p => parcel(p, T.parasol)[0]); ok(cap.every(p => p.y > NC.y), 'a parcel sits below the sun side of the nucleus'); ok(heroParcels.filter(p => parcel(p, T.gather)[0].y < NC.y).length > 10, 'cap is there before "gather"');
  const made = t => PAR.filter(p => p.w && parcel(p, t)[1] > .5).length, few = made(T.colour); ok(few > 0 && made(T.dark) > 0, 'no pigment at "dark pigment"'); ok(made(T.going) > few * 4, 'the colour does not get going: ' + few + ' to ' + made(T.going));
  const up = t => heroParcels.filter(p => parcel(p, t)[0].y > NC.y).length / heroParcels.length; ok(up(T.umb) < .7, 'umbrellas are up before "putting up"'); ok(up(T.storm - .05) === 1, 'umbrellas are not up before the last cut');
  const armed = new Set(PAR.filter(p => p.w).map(p => p.s)); for (const s of FRONT) ok(s.r > 2 || s.mel !== undefined || !s.nr || Math.abs(s.cx) > 3.6 || armed.has(s), `no arm reaches the cell in row ${s.r} at ${s.cx?.toFixed(2)}`);
  for (const v of VOLLEYS.slice(1, 3)) ok(v.list.some(r => r[2] === 'cap') && v.list.some(r => r[2] === 'dna'), 'new rays must be partly stopped');
  let worst = 0; for (const p of PAR) for (let t = T.job; t < T.storm; t += .1) if (t > RELOOSE || t < RELOOSE - .1) worst = Math.max(worst, parcel(p, t)[0].distanceTo(parcel(p, t + 1 / 30)[0]) * (parcel(p, t)[1] > 0)); ok(worst < .16, 'a parcel jumps ' + worst.toFixed(2)); return bad; }

run({ duration: DUR, draw3D, overlay, selfCheck,
  shots: [['skin', 0], ['dive', T.zoom], ['rays', T.uv], ['dna', T.damages], ['alarm', T.notices], ['message', T.message], ['arms', T.arms], ['melanin', T.job], ['repair', T.but], ['colour', T.colour], ['parcels', T.packed], ['cap', T.inside], ['newrays', T.more], ['darker', T.millions + .62], ['weak', T.weak], ['notsign', T.notSign], ['umbrellas', T.umb], ['fade', T.storm]],
  expect: [['ULTRAVIOLET', T.slips], ['DNA', T.dna + .5], ['MESSAGE', T.drifts], ['LONG ARMS', end('arms')], ['MELANIN', T.melanin], ['DNA', at('healthy')], ['REPAIRS', end('repairs')], ['TINY PARASOL', T.parasol], ['SUNSCREEN', end('sunscreen') - .1]],
  events: [[T.later0, 'whoosh', 'days pass'], [T.back, 'rise', 'time runs back'], [T.zoom, 'whoosh', 'dive into the skin'], [T.uv, 'shimmer', 'rays arrive'], [T.damages, 'thud', 'DNA bends'], [T.alarm, 'buzz', 'alarm'], [T.drifts, 'shimmer', 'message drifts'], [T.arms, 'rise', 'arms light up'], [T.packed, 'pop', 'parcels packed'], [T.repairs, 'tick', 'repair clamps on'], [T.colour, 'rise', 'colour gets going'], [T.handed, 'whoosh', 'parcels leave'], [T.gather, 'tick', 'parcels gather'], [at('parasol'), 'chime', 'parasol done'], [T.hits, 'thud', 'rays hit the cap'], [T.millions, 'whoosh', 'pull back'], [T.looks, 'shimmer', 'skin darkens'], [T.screen, 'pop', 'sunscreen'], [T.putting, 'pop', 'umbrellas'], [END + .1, 'whoosh', 'days pass']] });
