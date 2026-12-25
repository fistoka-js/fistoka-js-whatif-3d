// Why do cats purr? One tabby in one living room: face -> throat -> x-ray neck -> larynx -> vocal folds -> lab larynx -> pads -> kitten, hurt cat, cat at a bowl -> face.
// Units: 1 = 1 cm. The cat faces +z, its right side is -x, the floor is y = 0.
// Anatomy (SOURCES.md): cat larynx has no laryngeal ventricle and no distinct false (vestibular) folds, the vocal fold is a "vocal ridge",
// arytenoids have no cuneiform or corniculate processes (Cornell, Univ. of Minnesota, NC State). Pads sit inside the vocal folds (Phys.org, 4 Oct 2023).
// Nerve: drawn only as a line from the brainstem down the neck into the larynx, as direction.md asks ("a nerve line from the brain").
// Its exact route in the cat was not read in a source, so no loop or branch is drawn.
// Rates: purring is 20-30 Hz (EurekAlert / ScienceDaily, 4 Oct 2023). A 30 fps video cannot show 20-30 Hz, so motion runs visibly (3.5 Hz, slow enough to read each squeeze without strobing)
// and the true rate is said in words on screen ("20–30 TIMES A SECOND", from the script).
import { THREE, run, look, V, ss, mix, clamp, rng, curve, cam, bloom, envMap, mk, tex, label, text, arrow, circle, proj, g, at, end, atPhrase, END, grows, TAU, PI, W, H } from '/starter/stage.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeArm } from './arm.js';

// ---------- times, all from the words ----------
const T = {
  rumble: at('rumble'), breathes: at('breathes'), out: at('out'),
  inside: at('inside'), voice: at('voice'), larynx: at('larynx'), inIt: atPhrase('in it are'), vocal: at('vocal'), air: at('air'),
  forA: atPhrase('for a long'), brain: at('brain'), muscles: at('muscles'), twitch: at('twitch'), twenty: at('twenty'),
  each: at('each'), squeeze: at('squeeze'), gap: at('gap'), release: at('release'), rush: at('rush'),
  y2023: atPhrase('in 2023'), yr: at('2023'), vienna: at('vienna'), lab: at('lab'), nerves: at('nerves'), they: atPhrase('they purred'),
  inside2: at('inside', 2), pads: at('pads'), shake: at('shake'), muscles2: at('muscles', 2),
  soWhy: atPhrase('so why'), kittens: at('kittens'), few: at('few'), blind: at('blind'), purring: at('purring'), mother: at('mother'),
  grown: at('grown'), hurt: at('hurt'), soothe: at('soothe'),
  andA: atPhrase('and a cat'), food: at('food'), cry: at('cry'), crying: at('crying'), baby: at('baby'),
  even: at('even'), urgent: at('urgent'), next: at('next'), endCut: atPhrase('a cat purrs'), happy: at('happy'), breakfast: at('breakfast'),
};
const DUR = +(END + 2.5).toFixed(3);
const SHOTS = [['face', 0], ['throat', at('a deep')], ['xray', T.inside], ['folds', T.inIt], ['brain', T.forA], ['twitch', T.twitch], ['squeeze', T.each],
  ['lab', T.y2023], ['anyway', end('working')], ['pads', T.inside2], ['why', T.soWhy], ['kitten', T.kittens], ['hurt', T.grown], ['food', T.andA], ['urgent', T.even], ['end', T.endCut]];
const shotAt = t => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x[1]) s = x; return s[0]; };
const shotStart = id => SHOTS.find(s => s[0] === id)[1];
const shotEnd = id => { const i = SHOTS.findIndex(s => s[0] === id); return SHOTS[i + 1]?.[1] ?? DUR; };

// ---------- key quantities (checked in selfCheck) ----------
const FOLD = { g0: .16, amp: .075, hzFast: 3.5, hzSlow: 1.6, ampSlow: 1.45 };   // half-gap at the back (cm), swing, visible rates
const STROKES = 24, BREATHS = 22;                                                // whole cycles over the video, so it loops
const POSE = {   // head turn (x down, y left), lid closure, pupil width
  A: { hx: -.12, hy: 0, lid: .55, pupil: .25 }, kit: { hx: .42, hy: -.28, lid: .5, pupil: .3 }, hurt: { hx: .62, hy: -.38, lid: .9, pupil: .3 }, food: { hx: -.42, hy: -.08, lid: .04, pupil: .9 } };
const poseFor = s => ({ kitten: POSE.kit, hurt: POSE.hurt, food: POSE.food, urgent: POSE.food }[s] || POSE.A);

// fold motion: phase = integral of the rate, so slowing down never jumps
const PH = (() => { const dt = 1 / 240, n = Math.ceil(DUR / dt) + 2, a = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { a[i] = p; const t = i * dt; p += dt * mix(FOLD.hzFast, FOLD.hzSlow, ss(T.shake, T.shake + .9, t)); } return t => { const q = clamp(t, 0, DUR) * 240, i = Math.min(n - 2, Math.floor(q)); return mix(a[i], a[i + 1], q - i); }; })();
const foldHz = t => mix(FOLD.hzFast, FOLD.hzSlow, ss(T.shake, T.shake + .9, t));
const purrOn = t => ss(T.rumble, T.rumble + .5, t);
const foldAmp = t => purrOn(t) * mix(1, FOLD.ampSlow, ss(T.shake, T.shake + .9, t)) * (t >= T.soWhy ? 0 : 1);
const osc = t => Math.sin(TAU * PH(t));
const halfGap = (u, t) => FOLD.g0 * Math.pow(u, .8) + FOLD.amp * foldAmp(t) * u * Math.pow(1 - u, .3) * osc(t);
const xr = t => (t >= T.inside && t < T.each) ? ss(T.inside, T.inside + 1.1, t) : 0;             // x-ray of the cat
const nerveOn = t => (t >= T.brain && t < T.y2023) ? ss(T.brain, T.brain + .4, t) : 0;
const nerveFront = t => ss(T.brain, T.twitch, t);                                                   // signal runs from the brain to the larynx
const muscleOn = t => (t >= T.twitch && t < T.y2023) ? ss(T.twitch, T.twitch + .25, t) : (t >= T.muscles2 && t < T.soWhy ? .4 * ss(T.muscles2, T.muscles2 + .5, t) : 0);
const labNerve = t => 1 - ss(T.nerves, T.nerves + .6, t);
const padGlow = t => (t >= T.inside2 && t < T.soWhy) ? ss(T.pads, T.pads + .3, t) : 0;
const foldSee = t => { const s = shotAt(t); return s === 'twitch' || s === 'squeeze' ? .72 : s === 'pads' ? mix(1, .38, ss(T.inside2, T.inside2 + .8, t)) : 1; };
const airOn = t => { const s = shotAt(t); return s === 'folds' ? ss(T.air, T.air + .4, t) : (s === 'twitch' || s === 'anyway' || s === 'pads') ? 1 : s === 'squeeze' ? .55 + .45 * ss(T.release, T.release + .3, t) : 0; };
const ripple = t => (t >= T.andA && t < T.endCut) ? ss(T.cry, T.cry + .6, t) * (1 + .5 * ss(T.urgent, T.urgent + .4, t)) : 0;
const strokePh = t => STROKES * t / DUR;
const breath = t => { const p = .5 - .5 * Math.cos(TAU * BREATHS * t / DUR), k = curve([[3.2, 0], [T.breathes, 0], [T.out, 1], [T.out + 1.1, 0]], t), w = ss(3.0, 3.6, t) * (1 - ss(6.0, 6.6, t)); return mix(p * .55, k, w); };

// ---------- scene, lights ----------
const scene = new THREE.Scene(); scene.environment = envMap;
const KEY = V(-.62, .62, .48).normalize(), RIM = V(.55, .35, -.75).normalize();
const sun = new THREE.DirectionalLight('#ffe2c0', 2.4); sun.position.copy(KEY).multiplyScalar(50); scene.add(sun);
const rimL = new THREE.DirectionalLight('#b8d4ff', 1.1); rimL.position.copy(RIM).multiplyScalar(50); scene.add(rimL);
const hemi = new THREE.HemisphereLight('#ffe9d2', '#5a4030', .7); scene.add(hemi);
const inLight = new THREE.PointLight('#ffe8dc', 0, 0, 1.6); scene.add(inLight);

// backdrop: warm room with window bokeh, deep blue x-ray, bright lab. Follows the camera.
const backU = { mode: { value: 0 } };
const back = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: backU,
  vertexShader: 'varying vec3 vd; void main(){ vd=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float mode; varying vec3 vd;
  void main(){ vec3 d=normalize(vd); float y=d.y, b=0.;
    for(int i=0;i<18;i++){ float f=float(i); vec3 c=normalize(vec3(sin(f*12.9)*.9, -.05+.55*fract(f*.37), -1.)); b+=smoothstep(.9965-.004*fract(f*.71),.9985-.003*fract(f*.71),dot(d,c))*(.35+.5*fract(f*.53)); }
    vec3 home=mix(vec3(.11,.07,.045),vec3(.62,.45,.30),smoothstep(-.25,.55,y));
    home+=vec3(1.,.86,.62)*b*.55+vec3(1.,.9,.72)*.6*pow(max(0.,dot(d,normalize(vec3(-.45,.42,-1.)))),6.);
    vec3 xray=mix(vec3(.015,.035,.09),vec3(.06,.16,.32),smoothstep(-.6,.8,y))+vec3(.2,.4,.7)*b*.25;
    vec3 lab=mix(vec3(.32,.38,.44),vec3(.80,.86,.90),smoothstep(-.3,.6,y))+vec3(1.)*b*.35;
    vec3 c=mode<1.?mix(home,xray,mode):mix(xray,lab,mode-1.);
    gl_FragColor=vec4(pow(c,vec3(2.2))*1.6,1.); }` }));
back.renderOrder = -10; scene.add(back);

// wooden floor that fades into the room
const floorU = { fade: { value: 1 } };
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: floorU,
  vertexShader: 'varying vec3 wp; void main(){ wp=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }',
  fragmentShader: `varying vec3 wp; uniform float fade;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){ vec2 p=wp.xz; float plank=floor(p.x/14.), off=h(vec2(plank,3.))*90.; float q=fract((p.y+off)/90.);
    float grain=n(vec2(p.x*1.6+plank*7.,p.y*.08))*.6+n(vec2(p.x*7.,p.y*.4))*.4, seam=smoothstep(.0,.025,fract(p.x/14.))*smoothstep(1.,.975,fract(p.x/14.))*smoothstep(0.,.004,q)*smoothstep(1.,.996,q);
    vec3 c=mix(vec3(.36,.22,.13),vec3(.55,.36,.21),grain)*(.8+.35*h(vec2(plank,9.)))*mix(.35,1.,seam);
    float r=length(p-vec2(0.,-5.)); float sh=1.-.55*exp(-pow(length((p-vec2(0.,-8.))/vec2(13.,24.)),2.)*1.4);
    float lit=.75+.35*smoothstep(80.,0.,length(p-vec2(-30.,-10.)));
    gl_FragColor=vec4(pow(c,vec3(2.2))*1.25*sh*lit,(1.-smoothstep(70.,140.,r))*fade); }` }));
floor.renderOrder = -5; scene.add(floor);

// ---------- the cat as distance fields ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const sdS = (x, y, z, c, r) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
const sdE = (x, y, z, c, r) => { const qx = (x - c[0]) / r[0], qy = (y - c[1]) / r[1], qz = (z - c[2]) / r[2], k0 = Math.hypot(qx, qy, qz), k1 = Math.hypot(qx / r[0], qy / r[1], qz / r[2]); return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const capS = (x, y, z, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], k = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(x - a[0] - k * bx, y - a[1] - k * by, z - a[2] - k * bz) - mix(ra, rb, k); };
const EYE = s => [s * 1.85, 22.85, 5.38], EYE_R = 1.17, NOSE = [0, 21.3, 8.75], PIVOT = [0, 19.5, .2];
// Ears: thick cupped shells that start inside the skull (base below the surface, wide smin), tips rounded, inner side facing forward.
// flat = 1 gives "airplane" ears, turned out and flattened, one of the pain signs of the Feline Grimace Scale (Evangelista et al., Sci. Rep. 2019; named from memory, not opened in this step).
const makeEars = flat => [1, -1].map(s => { const B = V(s * 2.45, 24.1, 1.5), Tp = V(s * 3.75, 29.35, .85).lerp(V(s * 6.0, 26.4, -.4), flat), L = Tp.distanceTo(B), a = Tp.clone().sub(B).normalize(), n = V(s * .3, .05, 1).lerp(V(s * .7, .75, .35), flat); n.addScaledVector(a, -n.dot(a)).normalize(); return { s, B, L, a, n, side: a.clone().cross(n) }; });
const EARS = makeEars(0), EARS_FLAT = makeEars(1);
// newborn kitten: short, low, rounded ears folded forward (ears unfold over the first weeks; eyes still shut, see SOURCES: blind and deaf at first)
const EARS_KIT = [1, -1].map(s => { const B = V(s * 2.5, 24.0, 1.6), Tp = V(s * 3.7, 26.0, 2.5), L = Tp.distanceTo(B), a = Tp.clone().sub(B).normalize(), n = V(s * .35, .35, 1); n.addScaledVector(a, -n.dot(a)).normalize(); return { s, B, L, a, n, side: a.clone().cross(n), tipR: 1.05 }; });
function earSD(x, y, z, E) { const px = x - E.B.x, py = y - E.B.y, pz = z - E.B.z, al = px * E.a.x + py * E.a.y + pz * E.a.z, ps = px * E.side.x + py * E.side.y + pz * E.side.z;
  let pn = px * E.n.x + py * E.n.y + pz * E.n.z; const k = clamp(al / E.L), f = k > .82 ? Math.sqrt(Math.max(0, 1 - ((k - .82) / .18) ** 2)) : 1;   // rounded tip, no flat cap
  const r = Math.max(.03, mix(2.05, E.tipR ?? .38, Math.pow(k, 1.1)) * f), th = mix(.5, .2, k) * Math.max(f, .4);
  pn += .42 * (ps * ps) / (r * r + .05) * (1 - .5 * k);   // cupped: the edges curl forward around a hollow
  const dc = Math.hypot(Math.max(Math.abs(ps) - Math.max(r - th, .02), 0), pn) - th;   // stadium section: a slab with fully rounded rims, no flat side faces
  return Math.max(dc, -al - 1.2, al - E.L); }
function headSD(x, y, z, ears = EARS, sockets = true) {
  let d = sdE(x, y, z, [0, 22.3, 2.4], [4.5, 3.9, 4.2]);
  d = smin(d, sdS(x, y, z, [2.55, 20.9, 4.3], 2.35), 1.6); d = smin(d, sdS(x, y, z, [-2.55, 20.9, 4.3], 2.35), 1.6);
  d = smin(d, sdE(x, y, z, [0, 20.5, 6.3], [2.2, 1.65, 1.9]), 1.2);
  d = smin(d, sdS(x, y, z, [1.05, 20.25, 7.35], 1.2), .6); d = smin(d, sdS(x, y, z, [-1.05, 20.25, 7.35], 1.2), .6);
  d = smin(d, capS(x, y, z, [0, 23.2, 5.6], [0, 21.5, 8.0], 1.0, .75), 1.0);
  d = smin(d, sdE(x, y, z, [0, 19.3, 5.0], [1.9, 1.1, 2.3]), 1.0);
  d = smin(d, capS(x, y, z, [0, 20.0, 1.0], [0, 17.6, -1.8], 3.7, 3.6), 1.5);
  for (const E of ears) d = smin(d, earSD(x, y, z, E), 1.0);
  if (sockets) for (const s of [1, -1]) d = Math.max(d, -sdS(x, y, z, EYE(s), EYE_R * .95));   // socket smaller than the eyeball: the lids and fur overlap it, no dark gap
  return d; }
const TAIL = [[4, 6, -30], [8.5, 3, -27], [11, 2.2, -19], [11.2, 2, -9], [9.5, 1.9, -1], [7, 1.8, 4.5]];
function bodySD(x, y, z) {
  let d = sdE(x, y, z, [0, 8.8, -15], [9.3, 8.4, 15.5]);
  d = smin(d, sdS(x, y, z, [0, 9.8, -3.5], 6.6), 4);
  d = smin(d, capS(x, y, z, [0, 12.5, -5], [0, 19.0, .2], 4.6, 3.7), 3);
  for (const s of [1, -1]) {
    d = smin(d, sdS(x, y, z, [s * 4.6, 10.5, -6], 4.4), 2.5); d = smin(d, sdS(x, y, z, [s * 6.2, 7, -24], 6.6), 3);
    d = smin(d, capS(x, y, z, [s * 4.5, 9.5, -4.5], [s * 4.55, 2.4, -1.8], 2.5, 1.9), 1.5);
    d = smin(d, capS(x, y, z, [s * 4.55, 2.2, -1.8], [s * 4.3, 1.6, 7.4], 1.85, 1.45), .8);
    d = smin(d, sdE(x, y, z, [s * 4.25, 1.35, 8.9], [1.75, 1.25, 2.2]), .7);
    d = smin(d, sdE(x, y, z, [s * 7.8, 2.0, -17], [1.8, 1.6, 4.5]), 1.5); }
  let tl = 1e3; for (let i = 1; i < TAIL.length; i++) tl = Math.min(tl, capS(x, y, z, TAIL[i - 1], TAIL[i], mix(1.6, 1.1, (i - 1) / 5), mix(1.6, 1.1, i / 5)));
  d = smin(d, tl, 1.2);
  return Math.max(d, .15 - y); }

const A = makeArm(), nets = A.nets;
const fixN = geo => { const n = geo.attributes.normal; for (let i = 0; i < n.count; i++) if (!(n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2 > 1e-8)) n.setXYZ(i, 0, 1, 0); return geo; };   // no zero normals (NaN in the shaders)
const headNet = fixN(nets(headSD, V(-7.6, 15.4, -2.8), V(7.6, 31.0, 9.8), .11).geo), bodyNet = fixN(nets(bodySD, V(-12.2, -.4, -32.8), V(13.6, 23.6, 12.2), .28).geo);
const headNetKit = fixN(nets((x, y, z) => headSD(x, y, z, EARS_KIT, false), V(-7.6, 15.4, -2.8), V(7.6, 31.0, 9.8), .11).geo);   // kitten: eyes shut, fur runs over them (crease drawn in the fur shader)
const headNetFlat = fixN(nets((x, y, z) => headSD(x, y, z, EARS_FLAT, false) /* hurt: eyes squeezed shut (orbital tightening), crease drawn in the fur */, V(-7.6, 15.4, -2.8), V(7.6, 31.0, 9.8), .11).geo);   // same head, ears flattened (hurt shot)
// per-vertex fur: cp = cat coordinates (pattern), comb = lie of the hair, fz = (length, throat tremble mask, region 0 body 1 head 2 inner ear, chest breathing mask)
function furAttrs(geo, isHead, ears = EARS, sockets = true) { const p = geo.attributes.position, nn = geo.attributes.normal, n = p.count, cp = new Float32Array(n * 3), cb = new Float32Array(n * 3), fz = new Float32Array(n * 4), P = V(0, 0, 0), N = V(0, 0, 0), D = V(0, 0, 0);
  for (let i = 0; i < n; i++) { P.fromBufferAttribute(p, i); N.fromBufferAttribute(nn, i); cp.set([P.x, P.y, P.z], i * 3);
    let len, reg = isHead ? 1 : 0;
    if (isHead) { const de = Math.min(...[1, -1].map(s => Math.hypot(P.x - EYE(s)[0], P.y - EYE(s)[1], P.z - EYE(s)[2]))), dn = Math.hypot(P.x - NOSE[0], (P.y - NOSE[1]) * 1.3, P.z - NOSE[2]);
      len = .3 + .14 * ss(3, 4.5, Math.abs(P.x)) * ss(22, 19.5, P.y);
      if (P.z > 5.6 && P.y < 21.2) len = .16;
      len *= sockets ? ss(EYE_R * .9, EYE_R + .3, de) : .75 + .25 * ss(EYE_R * .5, EYE_R + .3, de);   // shut eyes: fur runs over the lids len *= ss(.62, .95, dn);
      const E = ears[P.x > 0 ? 0 : 1], ear = earSD(P.x, P.y, P.z, E), al = P.clone().sub(E.B).dot(E.a);
      if (ear < .2 && al > .6) { const k = clamp(al / E.L), inner = N.dot(E.n) > .25 && Math.abs(P.clone().sub(E.B).dot(E.side)) < mix(1.75, .1, k);
        if (inner) { reg = 3; len = .14 * (1 - k); } else { reg = 2; len = mix(.26, .1, k); }   // short fur on the back and rim of the ear, sparse pale tufts inside
        D.copy(E.a); }
      else D.set(P.x - NOSE[0], P.y - NOSE[1] + 2, P.z - NOSE[2] - 1.5).normalize(); }
    else { len = .55; if (P.z > -6 && P.y < 18 && Math.abs(P.x) < 4.5) len = .78; if (P.y < 4.5) len = .3; if (P.y < 2.6 && P.z > 6.5) len = .2;
      D.set(0, -.35, -1); if (P.y < 5 && P.z > -3) D.set(0, -.25, 1);
      let best = 1e9; for (let j = 1; j < TAIL.length; j++) { const q = capS(P.x, P.y, P.z, TAIL[j - 1], TAIL[j], 1.6, 1.1); if (q < best) { best = q; if (q < .4) D.set(TAIL[j][0] - TAIL[j - 1][0], TAIL[j][1] - TAIL[j - 1][1], TAIL[j][2] - TAIL[j - 1][2]).normalize(); } }
      if (best < .4) len = .5; }
    D.addScaledVector(N, -D.dot(N)); if (D.lengthSq() < 1e-6) D.set(0, -1, 0); D.normalize(); cb.set([D.x, D.y, D.z], i * 3);
    const thr = Math.exp(-((P.x / 3.2) ** 2 + ((P.y - 16.2) / 3.2) ** 2 + ((P.z - 2.4) / 3.0) ** 2)), chest = isHead ? 0 : ss(-27, -18, P.z) * ss(2, 6, P.y) * (1 - ss(14, 20, P.y));
    fz.set([len, thr, reg, chest], i * 4); }
  geo.setAttribute('cp', new THREE.BufferAttribute(cp, 3)); geo.setAttribute('comb', new THREE.BufferAttribute(cb, 3)); geo.setAttribute('fz', new THREE.BufferAttribute(fz, 4)); }
furAttrs(headNet, true); furAttrs(bodyNet, false); furAttrs(headNetFlat, true, EARS_FLAT, false); furAttrs(headNetKit, true, EARS_KIT, false);
headNet.translate(-PIVOT[0], -PIVOT[1], -PIVOT[2]); headNetKit.translate(-PIVOT[0], -PIVOT[1], -PIVOT[2]); headNetFlat.translate(-PIVOT[0], -PIVOT[1], -PIVOT[2]);

const NS = 22;
const FUR_V = `attribute vec3 cp; attribute vec3 comb; attribute vec4 fz;
uniform float NS, furK, trem, breath; varying vec3 vcp,vwp,vwn,vcomb; varying float vh,vlen,vreg;
void main(){ float h=float(gl_InstanceID)/NS; float L=fz.x*furK;
  vec3 p=position+normal*(fz.w*breath*.45+fz.y*trem);
  p+=normal*h*L+comb*L*.75*h*h;
  vec4 w=modelMatrix*vec4(p,1.); vwp=w.xyz; vwn=normalize(mat3(modelMatrix)*normal); vcomb=normalize(mat3(modelMatrix)*(comb+normal*.35));
  vcp=cp; vh=h; vlen=fz.x; vreg=fz.z; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FUR_F = `uniform vec3 kDir,kCol,fCol,rDir,rCol,camP; uniform float dissolve,dens,shut,stripeK; varying vec3 vcp,vwp,vwn,vcomb; varying float vh,vlen,vreg;
float h3(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return .55*n3(p)+.3*n3(p*2.1+3.)+.15*n3(p*4.3+7.); }
float band(float v,float w){ return smoothstep(w,0.,abs(fract(v)-.5)*2.-.0); }
vec3 coat(vec3 p,float reg){
  vec3 gnd=vec3(.56,.45,.33), dark=vec3(.12,.09,.07), cream=vec3(.86,.78,.66);
  float wv=fb(p*.35)*1.6; float s=0.;
  if(reg>.5){ // head: forehead M, lines over the skull, cheek lines from the eye
    if(p.y>23.3&&p.z>.5) s=max(s,band(p.x*1.25+wv*.25,.38)*smoothstep(23.3,24.3,p.y));
    if(p.z<2.&&p.y>22.) s=max(s,band(p.x*1.1+.5+wv*.3,.42));
    if(abs(p.x)>2.6&&p.y<23.&&p.y>19.5) s=max(s,band((p.y-.35*abs(p.x)-p.z*.15)*1.15+wv*.2,.3)*.9);
    float m=smoothstep(5.2,6.2,p.z)*smoothstep(21.6,20.4,p.y); vec3 c=mix(gnd,dark,s*.92*stripeK); c=mix(c,cream,max(m,smoothstep(19.6,18.8,p.y)*smoothstep(3.,5.,p.z)));
    if(reg>2.5) c=mix(vec3(.72,.50,.45),cream,.3+.4*fb(p*2.5));               // 3 = inside of the ear: pink skin under pale tufts
    else if(reg>1.5) c=mix(gnd*.8,dark,.25+.25*fb(p*1.7));                    // 2 = back and rim of the ear: darker ticked brown
    return c; }
  // body: mackerel bands on flanks, a dark spine line, rings on legs and tail, a pale throat and chest with necklace bars
  float flank=band(p.z*.34+wv*.45+p.y*.04,.36)*smoothstep(3.,8.,abs(p.x)+p.y*.3);
  s=max(s,flank); s=max(s,smoothstep(1.6,.4,abs(p.x+.25*sin(p.z*.3)))*smoothstep(13.,16.,p.y));
  if(p.y<5.) s=max(s,band(p.z*.55+wv*.2,.32));
  float thr=smoothstep(4.2,2.,abs(p.x))*smoothstep(-6.,-1.,p.z)*smoothstep(18.5,16.,p.y)*smoothstep(4.,7.,p.y);
  vec3 c=mix(gnd,dark,s*.92*stripeK);
  c=mix(c,mix(cream,gnd*.8,band((p.y-p.z*.6)*.55+wv*.2,.22)*.7),thr);
  return c; }
void main(){ float h=vh;
  vec3 q=vcp*dens, cell=floor(q), f=fract(q)-.5; float r1=h3(cell),r2=h3(cell+7.1),r3=h3(cell+3.7);
  float d=length(f-(vec3(r1,r2,r3)-.5)*.45), sl=.55+.45*r2;
  float kill=h3(cell+1.3);
  if(kill<dissolve) discard;
  if(h>0.){ if(vlen<.02) discard; float rad=.78*(1.-h/sl); if(h>sl||d>rad) discard; }
  vec3 base=coat(vcp,vreg);
  if(vreg>.5){ // nose leather, mouth line
    float nose=smoothstep(.75,.55,length(vec2(vcp.x*1.25,(vcp.y-21.3)*1.35)))*step(8.15,vcp.z);
    float mouth=(smoothstep(.07,.02,abs(vcp.x))*step(20.2,vcp.y)*step(vcp.y,20.95)+smoothstep(.07,.02,abs(vcp.y-(20.22-.28*abs(vcp.x)+.18*vcp.x*vcp.x)))*step(abs(vcp.x),1.35))*step(7.2,vcp.z);
    base=mix(base,vec3(.70,.42,.40)*(.85+.3*n3(vcp*30.)),nose); base=mix(base,vec3(.05,.035,.03),clamp(mouth,0.,1.)*(1.-nose));
    if(shut>.5) for(int i=0;i<2;i++){ float sx=i==0?1.85:-1.85, dx=vcp.x-sx, yl=22.72+.2*dx*dx;   // closed newborn eyes: a soft dark crease, slight lighter puff above
      float ln=exp(-pow((vcp.y-yl)/.07,2.))*smoothstep(1.,.75,abs(dx))*smoothstep(4.6,5.4,vcp.z);
      float puff=exp(-pow((vcp.y-yl-.35)/.3,2.))*smoothstep(1.2,.6,abs(dx))*smoothstep(4.6,5.4,vcp.z);
      base=mix(base,base*1.12,puff*.6); base=mix(base,vec3(.08,.06,.05),ln*.9); } }
  float tip=smoothstep(.55,.95,h/sl), lightband=smoothstep(.3,.45,h/sl)*(1.-smoothstep(.55,.7,h/sl));
  vec3 col=base*(1.+.35*lightband)*mix(1.,.62,tip*(1.-step(.5,vreg)*0.))*(.82+.36*r3);
  if(h==0.&&vlen>.02) col*=.55;
  col=pow(col,vec3(2.2));
  // NaN guards: safe normalize, every pow base clamped to [0,1] (a dot of unit vectors can come out at 1.0000001)
  vec3 N=normalize(vwn+vec3(0.,1e-5,0.)), Tg=normalize(vcomb+vec3(1e-5,0.,0.)), Vv=normalize(camP-vwp+vec3(0.,0.,1e-5));
  float dif=clamp((dot(N,kDir)+.45)/1.45,0.,1.), ao=mix(.25,1.,pow(clamp(h,0.,1.),.65));
  vec3 Hh=normalize(kDir+Vv+vec3(0.,1e-4,0.)); float th=clamp(dot(Tg,Hh),-1.,1.), spec=pow(clamp(sqrt(max(0.,1.-th*th)),0.,1.),70.)*.22*h;
  float fr=pow(clamp(1.-max(0.,dot(N,Vv)),0.,1.),2.5), rim=fr*max(0.,dot(N,rDir)*.6+.4);
  vec3 c=col*(kCol*dif*ao+fCol*ao*(.55+.45*N.y))+kCol*spec*vec3(1.,.92,.8)+rCol*rim*.55*h+col*fCol*fr*.3;
  gl_FragColor=vec4(c,1.); }`;
const KCOL = V(2.1, 1.82, 1.5), FCOL = V(.5, .52, .6), RCOL = V(.9, 1.05, 1.3);
function furMat(furK = 1, dens = 24) { return new THREE.ShaderMaterial({ uniforms: { NS: { value: NS }, furK: { value: furK }, trem: { value: 0 }, breath: { value: 0 }, dissolve: { value: 0 }, shut: { value: 0 }, stripeK: { value: 1 }, dens: { value: dens },
  kDir: { value: KEY }, kCol: { value: KCOL }, fCol: { value: FCOL }, rDir: { value: RIM }, rCol: { value: RCOL }, camP: { value: cam.position } }, vertexShader: FUR_V, fragmentShader: FUR_F, alphaToCoverage: true }); }
const xrayMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 } },
  vertexShader: 'varying vec3 vn,vv; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vn=normalize(normalMatrix*normal); vv=-mv.xyz; gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform float a; varying vec3 vn,vv; void main(){ float f=pow(clamp(1.-abs(dot(normalize(vn+vec3(0.,1e-5,0.)),normalize(vv+vec3(0.,0.,1e-5)))),0.,1.),2.2); gl_FragColor=vec4(vec3(.35,.62,1.)*(.25+1.6*f),a*(.05+.6*f)); }' });
// head x-ray shell: the head mesh is cut open where its box ends (neck, below y 15.4 and behind z -2.8), inside the body; fade the shell out
// towards that rim so the cut edge never shows through the see-through body
const xrayHeadMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 } },
  vertexShader: 'varying vec3 vn,vv,lp; void main(){ lp=position; vec4 mv=modelViewMatrix*vec4(position,1.); vn=normalize(normalMatrix*normal); vv=-mv.xyz; gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform float a; varying vec3 vn,vv,lp; void main(){ float f=pow(clamp(1.-abs(dot(normalize(vn+vec3(0.,1e-5,0.)),normalize(vv+vec3(0.,0.,1e-5)))),0.,1.),2.2); float rimF=smoothstep(-4.1,-2.4,lp.y)*smoothstep(-3.,-1.3,lp.z); gl_FragColor=vec4(vec3(.35,.62,1.)*(.25+1.6*f),a*(.05+.6*f)*rimF); }' });
const eyeMat = () => new THREE.ShaderMaterial({ transparent: true, uniforms: { lid: { value: .5 }, pupil: { value: .3 }, op: { value: 1 }, lidC: { value: V(.54, .43, .32) }, kDir: { value: KEY }, camP: { value: cam.position } },
  vertexShader: 'varying vec3 o,wn,wp; void main(){ o=position; wn=normalize(mat3(modelMatrix)*normal); wp=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }',
  fragmentShader: `uniform float lid,pupil,op; uniform vec3 kDir,camP,lidC; varying vec3 o,wn,wp;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  void main(){ vec3 p=normalize(o+vec3(0.,0.,1e-5)); vec2 q=p.xy; float r=length(q), an=atan(q.y,q.x+(q.x>=0.?1e-5:-1e-5));
    vec3 iris=mix(vec3(.42,.52,.10),vec3(.86,.64,.16),smoothstep(.15,.7,r))*(.75+.5*h(vec2(floor(an*38.),1.)));
    iris*=1.-.6*smoothstep(.66,.8,r); vec3 col=iris;
    float sl=length(vec2(q.x/(.05+.45*pupil),q.y/.74)); col=mix(col,vec3(.008),smoothstep(1.05,.95,sl));
    if(p.z<.25) col=vec3(.05);
    float yU=mix(1.05,-.5,lid)-.22*q.x*q.x, yL=mix(-.62,-.5,lid)+.18*q.x*q.x;
    if(lid>.97){ yU=-.12+.12*q.x*q.x; yL=yU; }   // closed: one soft crease line across the middle, lid in fur colour
    float m=max(smoothstep(yU-.03,yU+.03,q.y),1.-smoothstep(yL-.03,yL+.03,q.y));
    float rimLine=exp(-pow((q.y-yU)/.045,2.))+.7*exp(-pow((q.y-yL)/.04,2.));
    vec3 N=normalize(wn+vec3(0.,1e-5,0.)),Vv=normalize(camP-wp+vec3(0.,0.,1e-5)),R=reflect(-Vv,N);
    col*=1.-.55*exp(-max(0.,yU-q.y)/.14);   // the upper lid shades the top of the iris, so the lid reads as a fold over the eye
    vec3 c=pow(clamp(col,0.,1.),vec3(2.2))*(.25+1.2*max(0.,dot(N,kDir)));
    float sp=pow(clamp(dot(R,kDir),0.,1.),260.)*6.+pow(clamp(dot(R,normalize(vec3(.4,.5,.75))),0.,1.),40.)*.25;
    c+=vec3(1.,.95,.9)*sp*(1.-m);
    float furN=.78+.44*h(floor(vec2(an*60.,q.y*90.)));  // fine fur speckle on the lid
    float lidTop=smoothstep(-.2,.9,q.y);                 // lid skin is darker near the lash line, fur colour higher up
    vec3 lidc=pow(clamp(lidC*furN*mix(.75,1.08,lidTop),0.,1.),vec3(2.2))*(.45+.9*max(0.,dot(N,kDir)));
    c=mix(c,lidc,m); c*=1.-.7*clamp(rimLine,0.,1.);
    gl_FragColor=vec4(c,op); }` });

// whiskers from the whisker pads (head coordinates)
const whiskerGeo = (() => { const gs = []; for (const s of [1, -1]) for (let i = 0; i < 12; i++) { const row = Math.floor(i / 4), col = i % 4;
    let p = V(s * (.55 + .32 * col), 20.55 - .3 * row, 8); for (let k = 0; k < 40; k++) { const d = headSD(p.x, p.y, p.z); if (Math.abs(d) < .005) break; const e = .01, N = V(headSD(p.x + e, p.y, p.z) - headSD(p.x - e, p.y, p.z), headSD(p.x, p.y + e, p.z) - headSD(p.x, p.y - e, p.z), headSD(p.x, p.y, p.z + e) - headSD(p.x, p.y, p.z - e)).normalize(); p.addScaledVector(N, -d); }
    const dir = V(s * 1, .12 - .16 * row + .05 * col, .55 - .08 * col).normalize(), len = 6.2 - row * .6 - col * .2, pts = [];
    for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push(p.clone().addScaledVector(dir, len * u).add(V(0, -1.1 * u * u, -.6 * u * u))); }
    gs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, .022, 4)); }
  return mergeGeometries(gs).translate(-PIVOT[0], -PIVOT[1], -PIVOT[2]); })();
const whiskerMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: .35, transparent: true });

function makeCat(bodyScale, headScale, furK, dens, hGeo = headNet) {
  const G = new THREE.Group(), fm = furMat(furK, dens);
  const mk2 = geo => { const ig = new THREE.InstancedBufferGeometry().copy(geo); ig.instanceCount = NS + 1; const m = new THREE.Mesh(ig, fm); m.frustumCulled = false; return m; };
  const body = mk2(bodyNet); G.add(body);
  const head = new THREE.Group(); head.position.set(...PIVOT); head.scale.setScalar(headScale / bodyScale); G.add(head);
  const hm = mk2(hGeo); head.add(hm); const hmFlat = mk2(headNetFlat); hmFlat.visible = false; head.add(hmFlat);
  const em = eyeMat(), eyes = [1, -1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(EYE_R, 48, 32), em); const c = EYE(s); e.position.set(c[0] - PIVOT[0], c[1] - PIVOT[1], c[2] - PIVOT[2]); e.quaternion.setFromUnitVectors(V(0, 0, 1), V(s * .22, .02, 1).normalize()); head.add(e); return e; });
  const wh = new THREE.Mesh(whiskerGeo, whiskerMat); head.add(wh);
  const xb = new THREE.Mesh(bodyNet, xrayMat), xh = new THREE.Mesh(headNet, xrayHeadMat); xb.renderOrder = xh.renderOrder = 5; G.add(xb); head.add(xh);
  G.scale.setScalar(bodyScale);
  return { G, head, hm, hmFlat, fm, em, wh, xb, xh, eyes }; }
const cat = makeCat(1, 1, 1, 24); scene.add(cat.G);
// newborn: smaller, big head for its body, short folded ears, soft blurred coat (stripes faint), lying flat with the chin down
const kit = makeCat(.2, .35, 3.0, 24 / .22, headNetKit); scene.add(kit.G); kit.xb.visible = kit.xh.visible = false; kit.eyes.forEach(e => e.visible = false); kit.fm.uniforms.shut.value = 1; kit.fm.uniforms.stripeK.value = .38;
kit.G.position.set(-.5, 0, 12.8); kit.G.rotation.y = -PI / 2 + .35; kit.em.uniforms.lid.value = 1; kit.em.uniforms.lidC.value = V(.6, .5, .38);   // closed eyes: fur-coloured lids meeting in one crease line
kit.head.rotation.set(.42, .3, 0, 'YXZ');

// contact shadow under the bowl and kitten
const shadowTex = (() => { const c = mk(128, 128), x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.65)'); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return tex(c); })();
const blob = (w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); m.position.y = .06; m.renderOrder = -4; return m; };
const kitShadow = blob(10, 6); kitShadow.position.set(-.5, .06, 12.8); kitShadow.rotation.y = .35; scene.add(kitShadow);

// bandage on the cat's right forearm (hurt shot)
// a self-adhesive vet wrap (flat, slightly crinkled stretch fabric in lilac), so it can't be read as cartilage rings
const gauze = (() => { const c = mk(256, 256), x = c.getContext('2d'), R = rng(77); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const v = R() < .5 ? 'rgba(90,70,120,.10)' : 'rgba(255,255,255,.18)'; x.strokeStyle = v; x.lineWidth = .6 + R() * 1.4; x.beginPath(); const px = R() * 256, py = R() * 256; x.moveTo(px, py); x.lineTo(px + 3 + R() * 9, py + (R() - .5) * 3); x.stroke(); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
// A soft wrap that hugs the right forearm: each ring is found by marching out from the leg's axis to its surface, then lifted above the fur.
// Turns overlap in a spiral (a small step at each turn's edge), the ends taper onto the leg, the bottom rests flat on the floor.
const bandage = (() => { const A0 = V(-4.52, 2.08, .6), A1 = V(-4.36, 1.72, 5.6), ax = A1.clone().sub(A0), NU2 = 120, NT = 64, R = rng(23), pos = [], uv = [], idx = [], cols = [];
  const e1 = V(0, 1, 0).addScaledVector(ax.clone().normalize(), -V(0, 1, 0).dot(ax.clone().normalize())).normalize(), e2 = ax.clone().normalize().cross(e1);
  const bump = Array.from({ length: 6 }, () => [R() * TAU, 1 + Math.floor(R() * 3), R() * .05]);
  for (let j = 0; j <= NU2; j++) { const u = j / NU2, c = A0.clone().lerp(A1, u);
    for (let i = 0; i <= NT; i++) { const th = i / NT * TAU, d = e1.clone().multiplyScalar(Math.cos(th)).addScaledVector(e2, Math.sin(th));
      let lo = 0, hi = 4; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2, p = c.clone().addScaledVector(d, m); (bodySD(p.x, Math.max(p.y, .2), p.z) < 0 ? lo = m : hi = m); }
      const turn = ((u * 2.2 + th / TAU) % 1 + 1) % 1, step = .04 * ss(0, .9, turn) * (1 - ss(.94, 1, turn));   // 2.2 wide turns, a thin edge, no ribs
      const shade = 1 - .1 * ss(.88, .98, turn) * (1 - ss(.98, 1, turn)); cols.push(shade, shade, shade);   // faint shadow under each turn's edge
      const ends = ss(0, .07, u) * ss(1, .93, u), noise = .4 * bump.reduce((a, [p0, f, w]) => a + w * Math.sin(th * f + p0 + u * 5), 0);
      const r = lo + (.3 + step + noise) * ends + .04;
      const p = c.clone().addScaledVector(d, r); p.y = Math.max(p.y, .14); pos.push(p.x, p.y, p.z); uv.push(u * 1.6, i / NT * 2.5); } }
  for (let j = 0; j < NU2; j++) for (let i = 0; i < NT; i++) { const k = j * (NT + 1) + i; idx.push(k, k + 1, k + NT + 1, k + 1, k + NT + 2, k + NT + 1); }
  const gg = new THREE.BufferGeometry(); gg.setIndex(idx); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); gg.computeVertexNormals();
  return new THREE.Mesh(gg, new THREE.MeshPhysicalMaterial({ map: gauze, vertexColors: true, color: '#a98ad6', roughness: .85, sheen: .6, sheenColor: new THREE.Color('#e8dcff'), sheenRoughness: .5, side: THREE.DoubleSide })); })();
scene.add(bandage);

// empty food bowl
const bowl = new THREE.Mesh(new THREE.LatheGeometry([[0, .2], [5.5, .2], [6.6, .8], [7.4, 4.0], [7.6, 4.3], [7.2, 4.45], [6.5, 1.4], [0, 1.1]].map(([r, y]) => new THREE.Vector2(r, y)), 72),
  new THREE.MeshPhysicalMaterial({ color: '#2f63a0', roughness: .25, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide }));
bowl.position.set(1, 0, 20); scene.add(bowl);
// a few leftover pieces of dry food on the bowl floor, so it reads as a food bowl that is almost empty
{ const kib = new THREE.MeshPhysicalMaterial({ color: '#8a5228', roughness: .7, clearcoat: .2 }), kg = new THREE.CylinderGeometry(.55, .6, .38, 14), R = rng(41);
  for (let i = 0; i < 11; i++) { const a = R() * TAU, r = 1.2 + 3.6 * Math.sqrt(R()), m = new THREE.Mesh(kg, kib); m.position.set(Math.cos(a) * r, 1.62 + (i > 8 ? .3 : 0), Math.sin(a) * r * .9); m.rotation.set((R() - .5) * .6, R() * TAU, (R() - .5) * .6); m.scale.set(1, 1, .8 + .4 * R()); bowl.add(m); } }
{ const inner = new THREE.Mesh(new THREE.CircleGeometry(6.45, 64).rotateX(-PI / 2), new THREE.MeshPhysicalMaterial({ color: '#e9e3d6', roughness: .3, clearcoat: 1 })); inner.position.y = 1.43; bowl.add(inner); } /* pale glazed floor, so the bowl reads as open and empty */ const bowlShadow = blob(19, 19); bowlShadow.position.set(1, .06, 20); scene.add(bowlShadow);

// ---------- larynx (local: origin at the glottis, +y up the airway, +z towards the throat skin) ----------
const lar = new THREE.Group(); scene.add(lar);
const vessel = (() => { const c = mk(512, 512), x = c.getContext('2d'); x.fillStyle = '#d98a86'; x.fillRect(0, 0, 512, 512); const R = rng(5);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${R() < .5 ? '240,170,165' : '190,100,100'},.18)`; x.beginPath(); x.arc(R() * 512, R() * 512, 2 + R() * 7, 0, TAU); x.fill(); }
  x.strokeStyle = 'rgba(150,40,50,.55)'; for (let i = 0; i < 40; i++) { x.lineWidth = .8 + R() * 1.8; x.beginPath(); let px = R() * 512, py = R() * 512; x.moveTo(px, py); for (let k = 0; k < 14; k++) { px += (R() - .5) * 40; py += 10 + R() * 22; x.lineTo(px, py); } x.stroke(); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const mucosa = new THREE.MeshPhysicalMaterial({ map: vessel, color: '#f0b0aa', roughness: .28, clearcoat: 1, clearcoatRoughness: .12, bumpMap: vessel, bumpScale: .6, side: THREE.BackSide });
const mucosaOut = mucosa.clone(); mucosaOut.side = THREE.FrontSide;
const outerCarts = [];
const cart = new THREE.MeshPhysicalMaterial({ color: '#e4ebe8', roughness: .36, clearcoat: .6, sheen: .6, sheenColor: new THREE.Color('#a9c6d6'), side: THREE.DoubleSide });
{ const th = new THREE.CylinderGeometry(.97, .9, 1.4, 48, 6, true, -1.95, 3.9), p = th.attributes.position;   // thyroid: a shield open at the back, ridge in front
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), f = 1 + .18 * Math.pow(Math.max(0, Math.cos(a)), 8); p.setX(i, x * f); p.setZ(i, z * f); } th.computeVertexNormals();
  const m = new THREE.Mesh(th, cart); m.position.y = .3; lar.add(m);
  const cr = new THREE.Mesh(new THREE.CylinderGeometry(.84, .82, .45, 48, 1, true), cart); cr.position.y = -.72; lar.add(cr);              // cricoid ring
  const la = new THREE.Mesh(new THREE.CylinderGeometry(.86, .84, .95, 24, 1, true, PI - 1.0, 2.0), cart); la.position.y = -.45; lar.add(la); // its back plate
  outerCarts.push(m, cr, la);   // seen only from outside; from inside their edges showed as loose white shards
  for (const s of [1, -1]) { const ar = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), cart); ar.scale.set(.24, .36, .22); ar.position.set(s * .38, .22, -.66); lar.add(ar); } // plain arytenoids
  for (let i = 0; i < 18; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.66, .085, 10, 48).rotateX(PI / 2), cart); r.position.y = -1.2 - i * .33; lar.add(r); }
  const tm = new THREE.Mesh(new THREE.CylinderGeometry(.63, .63, 6.0, 40, 1, true), new THREE.MeshPhysicalMaterial({ color: '#e8b4ad', roughness: .4, transparent: true, opacity: .85, side: THREE.DoubleSide })); tm.position.y = -4.1; lar.add(tm);
  // the windpipe carries on out of view: close its far end with a dim deep-red lining, so no black disc floats at the bottom of the views from above
  const cap = new THREE.Mesh(new THREE.CircleGeometry(.66, 40).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: '#6a2a2c', roughness: .7, side: THREE.DoubleSide })); cap.position.y = -6.9; lar.add(cap);
}
const epiGeo = (() => { const pos = [], idx = [], NA = 16, NB = 20; for (let j = 0; j <= NB; j++) for (let i = 0; i <= NA; i++) { const a = i / NA * 2 - 1, b = j / NB, w = .58 * Math.pow(Math.sin(PI * (.12 + .88 * b)), .6) + .05;
    pos.push(a * w, .95 + 1.45 * b, .92 + .38 * b * b - .2 * a * a); } for (let j = 0; j < NB; j++) for (let i = 0; i < NA; i++) { const k = j * (NA + 1) + i; idx.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); }
  const gg = new THREE.BufferGeometry(); gg.setIndex(idx); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.computeVertexNormals(); return gg; })();
const epi = new THREE.Mesh(epiGeo, new THREE.MeshPhysicalMaterial({ color: '#f1c9c2', roughness: .3, clearcoat: .8, side: THREE.DoubleSide })); lar.add(epi);
const lining = new THREE.Mesh(new THREE.LatheGeometry([[.6, -1.3], [.66, -.6], [.74, -.2], [.79, 0], [.83, .4], [.88, 1.0], [.92, 1.5]].map(([r, y]) => new THREE.Vector2(r, y)), 64), mucosa); lar.add(lining);
const pharynx = new THREE.Mesh(new THREE.LatheGeometry([[.92, 1.45], [1.25, 1.7], [1.55, 2.4], [1.7, 3.4], [1.75, 4.2]].map(([r, y]) => new THREE.Vector2(r, y)), 64), mucosa); lar.add(pharynx);
const aryCarts = lar.children.filter(m => m.geometry?.type === 'SphereGeometry');   // the cartilage arytenoids: hidden in views from inside, where the lining covers them
// arytenoids under the lining, seen from inside: low, long, matte mounds that run into the wall (round glossy balls read as eyes)
const aryMat = mucosaOut.clone(); aryMat.clearcoat = .25; aryMat.roughness = .55;
for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(.15, 24, 16), aryMat); m.scale.set(1.15, .4, 1.7); m.position.set(s * (FOLD.g0 + .24), -.13, -.5); m.rotation.y = s * .5; lar.add(m); }

// vocal folds: two ridges from the front (thyroid) to the arytenoids, rebuilt every frame from halfGap; they never close fully
// Each fold: a rounded pale bead at the free edge, a convex top that slopes down into the pink wall, height easing to a thin seam at the
// front and back ends (no cut faces). Colour runs from pale at the edge to the mucosa pink at the wall (vertex colours).
const NU = 40, NV = 30, foldMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#ffffff', roughness: .3, clearcoat: .7, clearcoatRoughness: .15, sheen: .15, sheenColor: new THREE.Color('#ffd0c8'), transparent: true, side: THREE.DoubleSide });
const zF = u => mix(.72, -.42, u), wallX = (z, y) => Math.sqrt(Math.max(.01, .79 ** 2 - z * z)) * (1 + .05 * y);
const C_EDGE = new THREE.Color('#f7e6de'), C_WALL = new THREE.Color('#d98a86'), C_TMP = new THREE.Color();
const folds = [1, -1].map(s => { const gg = new THREE.BufferGeometry(), idx = []; gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((NU + 1) * (NV + 1) * 3), 3));
  const col = new Float32Array((NU + 1) * (NV + 1) * 4); gg.setAttribute('color', new THREE.BufferAttribute(col, 4));   // rgba: the outer part fades into the wall, no hard outline
  for (let j = 0; j < NU; j++) for (let i = 0; i < NV; i++) { const k = j * (NV + 1) + i; s > 0 ? idx.push(k, k + 1, k + NV + 1, k + 1, k + NV + 2, k + NV + 1) : idx.push(k, k + NV + 1, k + 1, k + 1, k + NV + 1, k + NV + 2); }
  for (let j = 0; j <= NU; j++) for (let i = 0; i <= NV; i++) { const v = i / NV, k = Math.pow(1 - Math.sin(PI * v), .9); C_TMP.copy(C_EDGE).lerp(C_WALL, ss(.1, .45, k)); const u = j / NU;
    col.set([C_TMP.r, C_TMP.g, C_TMP.b, (1 - ss(.4, .8, k)) * ss(1, .86, u)], (j * (NV + 1) + i) * 4); }
  gg.setIndex(idx); const m = new THREE.Mesh(gg, foldMat); m.renderOrder = 3; lar.add(m); return { s, m, gg }; });
function updateFolds(t) { for (const { s, gg } of folds) { const p = gg.attributes.position;
    for (let j = 0; j <= NU; j++) { const u = j / NU, z = zF(u), e = halfGap(u, t), xw = wallX(z, 0) + .04, D = Math.max(.05, xw - e), endH = .12 + .88 * Math.pow(Math.max(0, Math.sin(PI * u)), .45);
      for (let i = 0; i <= NV; i++) { const v = i / NV, ph = PI * v, c = Math.cos(ph), k = Math.pow(1 - Math.sin(ph), .9), x = s * (e + D * k);
        const y = c > 0 ? (c * .3 * Math.exp(-3.5 * k) - .03 * k) * endH : c * .4 * (.3 + .7 * Math.pow(k, .7)) * endH;   // top: a rounded bead at the free edge, then low into the wall
        p.setXYZ(j * (NV + 1) + i, x, y, z); } }
    p.needsUpdate = true; gg.computeVertexNormals(); } }
// muscles inside each fold (old theory) and the pads (2023)
const muscleTex = (() => { const c = mk(256, 64), x = c.getContext('2d'); x.fillStyle = '#8e1f2c'; x.fillRect(0, 0, 256, 64); for (let i = 0; i < 256; i += 5) { x.fillStyle = i % 10 ? 'rgba(255,120,120,.25)' : 'rgba(60,0,10,.35)'; x.fillRect(i, 0, 2, 64); } return tex(c); })();
const muscleMat = new THREE.MeshStandardMaterial({ map: muscleTex, color: '#ffffff', roughness: .5, emissive: '#ff2a3a', emissiveIntensity: 0 });
const muscles = [1, -1].map(s => { const pts = []; for (let j = 0; j <= 10; j++) { const u = .05 + .9 * j / 10, z = zF(u); pts.push(V(s * (FOLD.g0 * Math.pow(u, .8) + .45 * (wallX(z, 0) - FOLD.g0 * Math.pow(u, .8))), -.09, z)); }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .075, 12), muscleMat); m.renderOrder = 2; lar.add(m); m.userData.curve = new THREE.CatmullRomCurve3(pts); return m; });
// screen point on a muscle closest to a wanted spot (so a label line always ends on the muscle, inside the frame)
const musclePt = (i, wx, wy) => { const m = muscles[i]; m.updateMatrixWorld(true); let best = null, bd = 1e9;
  for (let j = 0; j <= 30; j++) { const [x, y] = proj(...m.localToWorld(m.userData.curve.getPoint(j / 30)).toArray()); if (x < 60 || x > 1020 || y < 170 || y > 1380) continue; const d = Math.hypot(x - wx, y - wy); if (d < bd) { bd = d; best = [x, y]; } }
  return best || [wx, wy]; };
const padMat = new THREE.MeshStandardMaterial({ color: '#ffc46b', emissive: '#ff9a1f', emissiveIntensity: 0, roughness: .4, transparent: true });
const pads = [1, -1].map(s => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), padMat); m.scale.set(.085, .075, .2); m.rotation.y = s * .22; m.renderOrder = 2; lar.add(m); return { s, m }; });
// air through the gap: short streaks of dots
const NAIR = 110, airPos = new Float32Array(NAIR * 4 * 3), airA = new Float32Array(NAIR * 4), airR = rng(11), AIR = Array.from({ length: NAIR }, () => [.12 + .83 * airR(), airR() * 2 - 1, .7 + .6 * airR(), airR()]);
const airGeo = new THREE.BufferGeometry(); airGeo.setAttribute('position', new THREE.BufferAttribute(airPos, 3)); airGeo.setAttribute('a', new THREE.BufferAttribute(airA, 1));
const airMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { sz: { value: 60 } },
  // no division by zero or by a negative depth; dots closer than 0.9 cm to the lens fade out (they were big blurry blobs)
  vertexShader: 'attribute float a; uniform float sz; varying float va; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float z=max(-mv.z,.05); va=a*smoothstep(.45,.9,-mv.z); gl_PointSize=min(sz/z,22.); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'varying float va; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(vec3(.62,.85,1.)*va*(1.-2.*d)*.9,1.); }' });
const air = new THREE.Points(airGeo, airMat); air.frustumCulled = false; air.renderOrder = 6; lar.add(air);
function updateAir(t) { const a0 = airOn(t), open = .5 + .5 * osc(t);
  AIR.forEach(([u, lat, sp, ph], i) => { for (let k = 0; k < 4; k++) { const y = -1.5 + ((ph + t * sp * .9 - k * .012) % 1 + 1) % 1 * 4.2, z = zF(u), gp = Math.max(.01, halfGap(u, t)) * .85,
      x = lat * (y < 0 ? mix(gp, .5, clamp(-y / 1.1)) : mix(gp, .75, clamp(y / 2.2))), j = (i * 4 + k);
      airPos.set([x, y, z], j * 3); airA[j] = a0 * (.35 + .65 * open) * (1 - k * .22) * ss(-1.5, -1.1, y) * (1 - ss(2.0, 2.7, y)); } });
  airGeo.attributes.position.needsUpdate = airGeo.attributes.a.needsUpdate = true; }

// nerve material: a signal front and pulses running from the start of the tube to its end
const nerveMat = on => new THREE.ShaderMaterial({ uniforms: { on: { value: 0 }, front: { value: 1 }, t: { value: 0 } },
  vertexShader: 'varying vec2 vu; varying vec3 vn; void main(){ vu=uv; vn=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float on,front,t; varying vec2 vu; varying vec3 vn;
  void main(){ float lit=on*smoothstep(front+.02,front-.02,vu.x); float p=fract(vu.x*7.-t*1.7), pulse=exp(-pow((p-.5)*7.,2.));
    vec3 c=mix(vec3(.16,.14,.12),vec3(1.,.78,.25)*(.6+1.6*pulse),lit)*(.45+.55*abs(vn.z)); gl_FragColor=vec4(c,1.); }` });
// the cat's nerve (world, cat at rest pose A): brainstem, down the neck into the chest, back up beside the trachea into the larynx
const P_L = V(0, 16.6, 1.4), LAR_TILT = Math.atan2(.663, .748);
const catNerve = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 21.6, -1.4], [-.9, 19.8, -2.6], [-1.2, 18.0, -1.4], [-1.0, 16.9, .2], [-.8, 16.3, 1.2]].map(a => V(...a))), 160, .17, 10), nerveMat());
scene.add(catNerve);
const labNerves = [1, -1].map(s => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * .82, .05, .05), V(s * .98, -.6, .2), V(s * 1.15, -1.5, .5), V(s * 1.25, -2.3, .55)]), 40, .11, 10), nerveMat()); lar.add(m); return m; });
// brain inside the skull (head coordinates), folded surface
const brain = (() => { const gg = new THREE.SphereGeometry(1, 96, 64), p = gg.attributes.position, R = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { R.fromBufferAttribute(p, i); const f = 1 + .045 * Math.sin(R.x * 19 + Math.sin(R.y * 9) * 2) * Math.sin(R.z * 15 + R.y * 7) - .12 * Math.exp(-(R.x * R.x) / .004) * Math.max(0, R.y); p.setXYZ(i, R.x * 2.5 * f, R.y * 1.9 * f, R.z * 3.0 * f); }
  gg.computeVertexNormals(); const m = new THREE.Mesh(gg, new THREE.MeshPhysicalMaterial({ color: '#efb3bb', roughness: .45, clearcoat: .4, emissive: '#ff6f9a', emissiveIntensity: 0 }));
  m.position.set(0 - PIVOT[0], 23.2 - PIVOT[1], 1.0 - PIVOT[2]); cat.head.add(m); return m; })();

// lab: bench, stand, clamp holding the windpipe stub. No air supply is drawn (not read in a source).
const LAB = V(300, 0, 0), LAR_LAB = LAB.clone().add(V(0, 13, 0));
const labG = new THREE.Group(); labG.position.copy(LAB); scene.add(labG);
const steel = new THREE.MeshPhysicalMaterial({ color: '#b9c0c6', metalness: 1, roughness: .28 }), darkM = new THREE.MeshPhysicalMaterial({ color: '#2b3035', metalness: .6, roughness: .45 });
{ const bench = new THREE.Mesh(new THREE.BoxGeometry(120, 2, 70), new THREE.MeshPhysicalMaterial({ color: '#e9ecee', roughness: .35, clearcoat: .5 })); bench.position.set(0, -1, 0); labG.add(bench);
  const base = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 10), darkM); base.position.set(0, .6, -4); labG.add(base);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 30, 24), steel); rod.position.set(0, 15, -6); labG.add(rod);
  const boss = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), darkM); boss.position.set(0, 9.6, -6); labG.add(boss);
  const armc = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 5.3, 16).rotateX(PI / 2), steel); armc.position.set(0, 9.6, -3.2); labG.add(armc);
  for (const s of [1, -1]) { const jaw = new THREE.Mesh(new THREE.BoxGeometry(.5, 1.0, 1.7), new THREE.MeshPhysicalMaterial({ color: '#3b3f44', roughness: .8 })); jaw.position.set(s * .95, 9.6, -.5); labG.add(jaw); }
  const sh = blob(22, 16); sh.position.set(0, .03, -4); labG.add(sh); }

// ---------- hand (left), back of the hand to the camera, fingers down the side of the neck ----------
scene.add(A.obj);
// wrist behind the ear, fingers run down and forward along the side of the neck towards the throat (was buried in the shoulder)
const HAND = (() => { const palm = V(.97, -.1, -.2).normalize(), fing = V(.1, -.75, .65); fing.addScaledVector(palm, -fing.dot(palm)).normalize();
  const yW = palm.clone().negate(), zW = fing.clone().negate(), xW = yW.clone().cross(zW); return { q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xW, yW, zW)), fing, palm, wrist: V(-6.0, 27.0, -9.5) }; })();
const SUNW = V(-.85, .45, .25).normalize();

// ---------- camera per shot ----------
const F_T = V(.3, 21.0, 3.0), F_P = V(-18.6, 27.0, 49.5), F_MID = V(-16.5, 26.0, 44);   // framed so both ears sit inside the frame, room above them
const lw = (x, y, z) => lar.localToWorld(V(x, y, z));
// lab: wide from the left-front; on "Vienna" an orbit round to the right; on "nerves" a push in, low, onto the left nerve cord as it goes dark
// the push on "nerves" is short and slow (it carries on into the dive), so the last lab frames do not lurch
const LAB_P = [V(-12.5, 6.5, 17.5), V(9, 5, 16), V(3.5, 2.6, 12.5)], LAB_T = [V(0, .4, 0), V(0, .2, 0), V(-.5, -.8, .3)];
const labMix = (A, t) => { const e0 = ss(T.y2023, T.vienna + .5, t), e1 = ss(T.vienna, T.vienna + 2.6, t), e2 = ss(T.nerves, T.nerves + 2.0, t); return A[0].clone().multiplyScalar(1 - .12 * e0).lerp(A[1], e1).lerp(A[2], e2); };   // slow push before the orbit
const labCam = t => LAR_LAB.clone().add(labMix(LAB_P, t)), labTg = t => LAR_LAB.clone().add(labMix(LAB_T, t));
const FOOD_P0 = V(-21, 38, 108), FOOD_P1 = V(-19.5, 36.5, 100), FOOD_PC = V(-12.5, 32.5, 70), FOOD_T = V(1, 23.5, 10), FOOD_TC = V(1, 26.5, 10);
// food: slow drift, then on "cry" a clear push in to the face and the bowl rim (about a third of the distance), so the long shot changes in the middle
const foodPos = t => { const a = shotStart('food'), b = shotEnd('food'), tt = Math.min(t, b); return FOOD_P0.clone().lerp(FOOD_P1, ss(a, b, tt)).lerp(FOOD_PC, ss(T.cry, T.cry + 1.8, tt)); };
// inside views that must meet without a jump: twitch end = squeeze start; anyway end = pads start.
// anyway / pads look in from the front-left, off the airway's axis, so the two back mounds and the airway never line up into a "face"
const TW_END = [-.15, 2.25, .3], ANY_IN = [-.34, 2.25, .62], ANY_END = [-.36, 2.1, .66];
const DIVE_END = end('purred');
function camera(t) { const s = shotAt(t), a = shotStart(s), b = shotEnd(s), k = ss(a, b, t);
  switch (s) {
    case 'face': return [F_P.clone().lerp(F_MID, k), F_T, 30];
    case 'throat': return [V(-12, 15.8, 31).lerp(V(-10.5, 15.4, 27.5), k), V(0, 15.9, 3.2), 30];
    // x-ray: no cut, the camera carries on from the throat close-up and pushes in through the dissolving fur to the side view
    // on "larynx" a push in onto the voice box carries straight on into the view down the airway (bridge for the cut)
    case 'xray': { const e = ss(a, a + 2.4, t), P = P_L.clone().add(V(0, .4, 0)), e2 = ss(at('larynx') + .15, b, t);
      return [V(-10.5, 15.4, 27.5).lerp(V(-14, 17.6, 9.5), e).lerp(P, .3 * e2), V(0, 15.9, 3.2).lerp(P, e), mix(30, 25, e2)]; }
    // folds: enters high in the throat and sinks down the airway, then on "air" swings round to a front-oblique view of the gap
    case 'folds': { const e = ss(T.air, T.air + 1.6, t), d = ss(a, a + .8, t); return [lw(mix(0, .55, e), mix(3.9, 3.1, d) - .75 * k, mix(.32, 1.05, e)), lw(0, -.1, 0), 55]; }
    // brain: three-quarter front view, so the see-through head reads as the same tabby (short muzzle, ears as in the face shot)
    case 'brain': return [V(-44, 25, 40).lerp(V(-40, 24.4, 36), k), V(1, 19.6, 4.0), 30];
    // twitch: close from the left-front, drifting across so the muscle bands slide past
    case 'twitch': return [lw(mix(-.45, TW_END[0], k), mix(2.05, TW_END[1], k), mix(.6, TW_END[2], k)), lw(0, -.1, 0), 55];
    // squeeze: no cut, the camera carries on from the twitch view and eases lower and closer on the same side, then on "release" lifts over the gap
    case 'squeeze': { const e0 = ss(a, a + 1.3, t), e = ss(T.release, T.release + 1.2, t);
      return [lw(...TW_END).lerp(lw(-.3, 1.6, .42), e0).lerp(lw(.1, 2.0, .45), e), lw(0, -.1, 0).lerp(lw(0, -.08, .05), e0).lerp(lw(0, -.08, -.05), e), 55]; }
    case 'lab': return [labCam(t), labTg(t), 30];
    // anyway: dives from the lab stand into the larynx in 0.5 s, so the folds are seen flapping on "purred"
    case 'anyway': { const e = ss(a, DIVE_END, t), d = ss(DIVE_END, b, t); return [labCam(t).lerp(lw(...ANY_IN).lerp(lw(...ANY_END), d), e).add(V(-.4, 1.4, .5).multiplyScalar(Math.sin(PI * e))), labTg(t).lerp(lw(0, -.1, 0), e), mix(30, 55, e)]; }
    // pads: starts exactly where "anyway" ended, then a slow push in, staying on the front-left
    case 'pads': return [lw(...ANY_END).lerp(lw(-.42, 1.75, .78), k), lw(0, -.1, 0).lerp(lw(-.03, -.1, .05), k), 55];
    case 'why': return [V(-15, 25.3, 41).lerp(F_P, k), F_T, 30];
    // kitten: slow drift, then on "purring" a push in to the kitten curled against its mother's legs, her face above
    case 'kitten': { const p = ss(T.purring, T.purring + 1.8, t); return [V(-52.2, 16.3, 100.2).lerp(V(-50.5, 16, 97.5), k).lerp(V(-26, 10, 50), p), V(-1, 16.5, 8).lerp(V(-1.5, 10.5, 10.5), p), 30]; }   // pulled back 1.28x: room above the mother's ears for the words   // lower camera: the kitten rides higher, clear of the captions   // wide enough for the mother's face and the kitten
    case 'hurt': return [V(-44, 21, 48).lerp(V(-39.5, 19.5, 43), k), V(-2, 14, 4.5), 30];
    case 'food': return [foodPos(t), FOOD_T.clone().lerp(FOOD_TC, ss(T.cry, T.cry + 1.8, t)), 30];   // wide: face below the waveform panel, bowl in front
    // urgent: a second angle, low from the cat's right (the lit side), looking up at the begging face over the bowl rim; slow push in
    case 'urgent': return [V(-13, 12.5, 58).lerp(V(-11, 13, 50), k), V(-1.5, 24.5, 10).lerp(V(-1.5, 25, 10), k), 30];
    default: return [F_MID.clone().lerp(F_P, k), F_T, 30]; } }

function draw3D(t) {
  const s = shotAt(t), inside = ['folds', 'twitch', 'squeeze', 'anyway', 'pads'].includes(s), labS = ['lab', 'anyway', 'pads'].includes(s);
  // larynx placement: in the cat, or alone on the lab stand
  if (labS) { lar.position.copy(LAR_LAB); lar.rotation.set(0, 0, 0); } else { lar.position.copy(P_L); lar.rotation.set(LAR_TILT, 0, 0); }
  lar.updateMatrixWorld(true);
  const eA = s === 'anyway' ? ss(shotStart('anyway'), DIVE_END, t) : 1;   // the dive into the lab larynx eases offset and backdrop
  const [pos, tg, fov] = camera(t); look(pos, tg, inside ? mix(175, 0, eA) : 175, fov); back.position.copy(cam.position);
  backU.mode.value = labS && (!inside || eA < 1) ? mix(2, 1, inside ? ss(.5, 1, eA) : 0) : inside ? 1 : xr(t);
  floor.visible = !labS && !inside; floorU.fade.value = 1 - xr(t); labG.visible = labS && (!inside || eA < .9);   // the clamp arm reaches into the windpipe: from inside it showed as a dark torn patch
  // cat
  const P = poseFor(s), catVis = !labS && !inside;
  cat.G.visible = catVis; cat.head.rotation.set(P.hx, P.hy, 0, 'YXZ'); cat.hm.visible = s !== 'hurt'; cat.hmFlat.visible = s === 'hurt'; cat.eyes.forEach(e => e.visible = s !== 'hurt'); cat.fm.uniforms.shut.value = s === 'hurt' ? 1 : 0;
  const x = xr(t); cat.fm.uniforms.dissolve.value = x; cat.xb.visible = cat.xh.visible = x > 0; xrayMat.uniforms.a.value = xrayHeadMat.uniforms.a.value = x;
  cat.em.uniforms.lid.value = P.lid; cat.em.uniforms.pupil.value = P.pupil; cat.em.uniforms.op.value = 1 - .9 * x; whiskerMat.opacity = 1 - x; cat.wh.visible = x < .99;   // whiskers fully gone in the x-ray (a faint one showed as a stray line)
  const tr = .035 * purrOn(t) * (Math.sin(TAU * 6.1 * t) * .6 + Math.sin(TAU * 4.3 * t + 1) * .4) * (t >= T.next ? 1 - ss(DUR - 1.2, DUR, t) : 1);
  cat.fm.uniforms.trem.value = tr; cat.fm.uniforms.breath.value = breath(t);
  kit.G.visible = kitShadow.visible = s === 'kitten'; kit.fm.uniforms.trem.value = .02 * Math.sin(TAU * 5.3 * t) * ss(T.kittens, T.kittens + .5, t); kit.fm.uniforms.breath.value = .3 * (.5 - .5 * Math.cos(TAU * t / 1.1));
  bandage.visible = s === 'hurt'; bowl.visible = bowlShadow.visible = s === 'food' || s === 'urgent';
  // inside parts
  lar.visible = inside || labS || x > 0; pharynx.visible = !labS; aryCarts.forEach(m => m.visible = !inside); outerCarts.forEach(m => m.visible = !inside || eA < .9); epi.visible =!inside || eA < .9; labNerves.forEach(m => m.visible = labS && (!inside || eA < .9));   // from inside their ends poked through the lining as dark wedges
  catNerve.visible = brain.visible = x > 0 && !inside;   // from inside the larynx the nerve's end showed as a clipped yellow wedge
  updateFolds(t); updateAir(t);
  foldMat.opacity = foldSee(t); foldMat.depthWrite = foldMat.opacity > .99;
  // see-through folds: draw only the upper surface seen from above (its back faces), so the lower surface no longer blends in as a ghost copy
  const fSide = foldMat.opacity > .99 ? THREE.DoubleSide : THREE.BackSide; if (foldMat.side !== fSide) { foldMat.side = fSide; foldMat.needsUpdate = true; }
  const pulse = .75 + .25 * Math.max(0, -osc(t));   // steady glow with a gentle beat: a strong pulse under bloom read as flashing
  muscleMat.emissiveIntensity = muscleOn(t) * pulse * 1.5; muscles.forEach((m, i) => { m.visible = muscleOn(t) > 0 || foldSee(t) < 1; m.position.x = (i ? -1 : 1) * FOLD.amp * foldAmp(t) * .5 * osc(t); });
  const pg = padGlow(t); padMat.emissiveIntensity = pg * (1.4 + .4 * Math.sin(TAU * PH(t))); padMat.opacity = pg; pads.forEach(({ s: sg, m }) => { m.visible = pg > 0; m.position.set(sg * (halfGap(.55, t) + .12), -.05, zF(.55)); });
  catNerve.material.uniforms.on.value = nerveOn(t); catNerve.material.uniforms.front.value = nerveFront(t); catNerve.material.uniforms.t.value = t;
  labNerves.forEach(m => { m.material.uniforms.on.value = labNerve(t) * 1.1; m.material.uniforms.front.value = 1; m.material.uniforms.t.value = t; });
  brain.material.emissiveIntensity = nerveOn(t) * (.35 + .25 * Math.sin(t * 6));
  airMat.uniforms.sz.value = .02 * H / (2 * Math.tan(fov * PI / 360));
  // inner light and stronger bloom come up only as the camera actually enters (eA), not in the bright lab (that was a white glare)
  inLight.intensity = inside ? 1.6 * eA : 0; inLight.position.copy(cam.position).add(lar.localToWorld(V(-.6, 0, .5)).sub(lar.localToWorld(V(0, 0, 0))));
  sun.intensity = labS && (!inside || eA < 1) ? mix(2.1, 2.4, inside ? eA : 0) : 2.4; hemi.intensity = labS ? 1.0 : .7;
  bloom.strength = labS ? mix(.22, .45, inside ? eA : 0) : s === 'twitch' || s === 'squeeze' ? .28 : inside ? .45 : .35;   // close pale folds bloomed into a smear
  // hand: strokes down and up the side of the neck, leaves when the x-ray starts
  const handOn = (s === 'face' || s === 'throat' || s === 'xray' || s === 'end');
  A.obj.visible = handOn && (s === 'end' || t < T.inside + .9);   // gone before the x-ray is full (a fingertip lingered as a stray line)
  if (A.obj.visible) { const ph = strokePh(t), st = Math.sin(TAU * ph), lift = Math.max(0, Math.cos(TAU * ph)) * .35, away = s === 'end' ? 0 : ss(T.inside, T.inside + .85, t);
    A.obj.quaternion.copy(HAND.q); A.obj.position.copy(HAND.wrist).addScaledVector(HAND.fing, 1.6 * st).addScaledVector(HAND.palm, -lift - 9 * away).add(V(0, 8 * away, 0)); A.update(0, SUNW); }
  return scene; }

// ---------- words on screen ----------
const fade = (t, a, b, f = .3) => ss(a, a + f, t) * (1 - ss(b - f, b, t));
const throatPt = () => proj(0, 15.2, 4.6);
function rings(x, y, t0, a, col = '#ffe7a8', sc = 1) { for (let k = 0; k < 3; k++) { const ph = (((NOW - t0) * .9 + k / 3) % 1 + 1) % 1; circle(x, y, sc * (40 + 120 * ph), col, a * ss(0, .15, ph) * (1 - ph) * .85, 5); } }   // each ring fades in: no pop when the phase wraps
let NOW = 0;
function overlay(t) { NOW = t; const s = shotAt(t);
  if (s === 'face' || s === 'throat') { const [x, y] = throatPt(); rings(x, y, T.rumble, ss(T.rumble, T.rumble + .4, t) * (1 - ss(T.inside - .3, T.inside, t))); }
  if (s === 'end') { const [x, y] = throatPt(); rings(x, y, T.next, ss(T.next, T.next + .5, t) * (1 - ss(T.happy - .5, T.happy, t))); }   // make room on the chest for the end question
  label('LARYNX', 300, 470, 'center', lw(0, .3, 1.05).toArray(), '#7fd3ff', s === 'xray' ? fade(t, T.voice, shotEnd('xray') + .01) : 0);
  if (s === 'folds') { const a = fade(t, T.vocal, shotEnd('folds') + .01); label('VOCAL FOLDS', 540, 330, 'center', lw(-.22, .05, .1).toArray(), '#ffe14d', a); }
  label('BRAIN', 330, 420, 'center', cat.head.localToWorld(V(-1.2 - PIVOT[0], 24.6 - PIVOT[1], 1.0 - PIVOT[2])).toArray(), '#ff9ec0', s === 'brain' ? fade(t, T.brain, shotEnd('brain') + .01, .15) : 0);
  label('MUSCLES', s === 'pads' ? 790 : 540, s === 'pads' ? 1250 : 440, 'center', s === 'pads' ? musclePt(0, 900, 1150) : lw(.42, -.09, .05).toArray(), /* pads view: the lower part of the right muscle, below its pad, so the line never crosses a pad */ '#ff6b7a', s === 'twitch' ? fade(t, T.twitch, shotEnd('twitch') + .01, .25) : s === 'pads' ? fade(t, T.muscles2, shotEnd('pads') + .01) : 0);
  text('20–30 TIMES A SECOND', 540, 250, 62, '#ffffff', 'center', s === 'twitch' ? fade(t, T.twenty, shotEnd('twitch') + .01) : 0);   // at the top, away from the caption that says "a second"
  if (s === 'anyway') { const [x, y] = proj(...lw(0, 0, .3).toArray()); rings(x, y, at('purred'), ss(at('purred'), at('purred') + .3, t) * (1 - ss(shotEnd('anyway') - .35, shotEnd('anyway'), t)), '#ffe7a8', 1.4); }   // the purr, as in the opening
  if (s === 'squeeze') { const a = ss(T.squeeze, T.squeeze + .3, t) * (1 - ss(T.release - .2, T.release + .1, t)); const [cx, cy] = proj(...lw(0, 0, .05).toArray());
    arrow(cx - 330, cy, cx - 110, cy, '#ff6b7a', a); arrow(cx + 330, cy, cx + 110, cy, '#ff6b7a', a);
    label('GAP', 540, 300, 'center', lw(0, 0, -.05).toArray(), '#ffffff', fade(t, T.gap, shotEnd('squeeze') + .01)); }
  text('2023', 540, 300, 96, '#ffe14d', 'center', s === 'lab' ? fade(t, T.yr, T.nerves + .35) : 0);        // out as the camera pushes in onto the nerve, so they never sit on the larynx
  text('VIENNA', 540, 400, 66, '#ffffff', 'center', s === 'lab' ? fade(t, T.vienna, T.nerves + .35) : 0);
  label('NO NERVES WORKING', 350, 560, 'center', lw(-1.15, -1.6, .52).toArray(), '#c8c8c8', s === 'lab' || (s === 'anyway' && t < shotStart('anyway') + .5) ? fade(t, T.nerves, shotStart('anyway') + .5, .15) : 0);   // fades during the dive
  // PADS: the box sits beside the pad (placed from the pad's resting point, so it does not shake), the line runs sideways straight onto the glow
  if (s === 'pads') { const [px, py] = proj(...lw(-(FOLD.g0 * Math.pow(.55, .8) + .12), -.03, zF(.55)).toArray());
    label('PADS', clamp(px - 230, 150, 930), clamp(py - 10, 330, 1250), 'center', lw(-(halfGap(.55, t) + .12), -.03, zF(.55)).toArray(), '#ffc46b', fade(t, T.pads, shotEnd('pads') + .01, .2)); }
  if (s === 'kitten') {   // no rings on the kitten (they read as a white blob on its chest); its fur trembles instead
    text('A FEW DAYS OLD', 540, 215, 62, '#ffffff', 'center', fade(t, T.few, T.purring + .6));   // out as the camera pushes in, off the mother's ears
    text('BLIND AND DEAF', 540, 300, 62, '#ffe14d', 'center', fade(t, T.blind, T.purring + .6)); }
  if (s === 'hurt') { label('HURT OR STRESSED', 560, 1130, 'center', [-4.6, 3.4, 4.6], '#ff9a8a', fade(t, T.hurt, shotEnd('hurt') + .01));
    const [x, y] = throatPt(); rings(x, y, T.soothe, ss(T.soothe, T.soothe + .4, t) * (1 - ss(shotEnd('hurt') - .4, shotEnd('hurt'), t)), '#ffe7a8', .5); }
  if (s === 'food' || s === 'urgent') wave(t);
  text('MORE URGENT', 540, 560, 66, '#ff9a5a', 'center', s === 'urgent' ? fade(t, T.urgent, shotEnd('urgent') + .01, .2) : 0);
  // end question: in the empty room at the top right, clear of the face and the stroking hand, full strength after a 0.15 s fade
  // top right, beside the cat's right ear, far from the caption that repeats the words
  text('HAPPY?', 860, 205, 58, '#ffffff', 'center', s === 'end' ? fade(t, T.happy, DUR - 1.4, .15) : 0);
  text('BREAKFAST?', 852, 280, 56, '#ffe14d', 'center', s === 'end' ? fade(t, T.breakfast, DUR - 1.4, .15) : 0); }
// the purr as a slow wave; from "cry" a small fast ripple rides on top of it
// The panel sits in the empty room above the cat's head (both shots are framed with the head below it) and stays put across the
// food -> urgent cut. It arrives with the cut at full strength (PURR readable in the first frame); the wave line itself draws in from the left.
function wave(t) { const a0 = (t >= T.andA ? 1 : 0) * (1 - ss(T.endCut - .3, T.endCut, t)), r = ripple(t), x0 = 150, x1 = 930, yc = 400, amp = 50, xe = mix(x0 + 40, x1, ss(T.andA, T.andA + .6, t));
  g.save(); g.globalAlpha = a0; g.fillStyle = 'rgba(4,10,26,.6)'; g.beginPath(); g.roundRect(x0 - 50, 190, x1 - x0 + 100, 300, 30); g.fill();
  g.lineWidth = 8; g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 10;
  g.strokeStyle = r > .01 ? '#ffb070' : '#9fd8ff'; g.beginPath();
  for (let x = x0; x <= xe; x += 2) { const u = (x - x0) / (x1 - x0), y = yc + amp * Math.sin(TAU * (u * 2.2 - t * .8)) + 14 * r * Math.sin(TAU * (u * 30 - t * 3)); x === x0 ? g.moveTo(x, y) : g.lineTo(x, y); }
  g.stroke(); g.restore();
  text('PURR', 250, 245, 54, '#9fd8ff', 'center', a0);
  text('CRY', 830, 245, 54, '#ffb070', 'center', a0 * ss(T.cry, T.cry + .4, t));
  text('CRYING BABY PITCH', 540, 560, 60, '#ffb070', 'center', t < T.urgent ? fade(t, T.crying, T.urgent) : 0); }

run({ duration: DUR, draw3D, overlay,
  shots: SHOTS,
  events: [[T.rumble, 'purr', 'purr starts'], [T.inside, 'whoosh', 'into the neck'], [T.inIt, 'whoosh', 'into the larynx'], [T.forA, 'whoosh', 'x-ray side view'], [T.brain, 'shimmer', 'brain signal'],
    [T.twitch, 'buzz', 'muscles twitch'], [T.squeeze, 'tick', 'squeeze'], [T.release, 'whoosh', 'air rushes'], [T.y2023, 'thud', 'lab'], [T.nerves, 'tick', 'nerves off'], [end('working'), 'purr', 'purrs anyway'],
    [T.pads, 'shimmer', 'pads glow'], [T.soWhy, 'whoosh', 'back outside'], [T.kittens, 'pop', 'kitten'], [T.purring, 'purr', 'purring tells mother'], [T.grown, 'whoosh', 'hurt cat'], [at('purr', 3), 'purr', 'grown cat purrs'],
    [T.andA, 'whoosh', 'cat at the bowl'], [T.cry, 'rise', 'cry in the purr'], [atPhrase('inside its purr'), 'purr', 'inside its purr'],
    [T.urgent, 'chime', 'more urgent'], [T.endCut, 'whoosh', 'back to the start'], [at('purrs'), 'purr', 'purrs at you'], [at('purrs') + 2.5, 'purr', 'purr to the end']],
  expect: [['LARYNX', T.larynx + .2], ['VOCAL FOLDS', T.vocal + .6], ['BRAIN', T.brain + .5], ['MUSCLES', T.twitch + .6], ['20–30 TIMES A SECOND', T.twenty + .6], ['GAP', T.gap + .5],
    ['2023', T.yr + .5], ['VIENNA', T.vienna + .5], ['NO NERVES WORKING', T.nerves + .5], ['PADS', T.pads + .6], ['MUSCLES', T.muscles2 + .6], ['A FEW DAYS OLD', T.few + .5], ['BLIND AND DEAF', T.blind + .5],
    ['HURT OR STRESSED', T.hurt + .5], ['PURR', T.food], ['CRY', T.cry + .6], ['CRYING BABY PITCH', T.crying + .5], ['MORE URGENT', T.urgent + .3], ['HAPPY?', T.happy + .5], ['BREAKFAST?', T.breakfast + .4]],
  selfCheck: () => { const out = [];
    let minGap = 1e9; for (let t = 0; t < DUR; t += 1 / 60) for (let u = .2; u <= 1; u += .1) minGap = Math.min(minGap, halfGap(u, t)); if (!(minGap > .01)) out.push(`the gap closes (min half-gap ${minGap.toFixed(3)} cm): the source says narrows`);
    if (!(foldHz(T.shake + 1.2) < foldHz(T.shake - .2))) out.push('folds do not slow down on "shake slowly"');
    if (muscleOn(T.twitch - .05) !== 0 || !(muscleOn(T.twitch + .4) > .9)) out.push('muscle glow not on "twitch"');
    if (!(labNerve(T.nerves + .8) < .02) || !(labNerve(T.nerves - .1) > .98)) out.push('lab nerve does not go dark on "nerves"');
    if (padGlow(T.pads - .05) !== 0 || !(padGlow(T.pads + .7) > .99)) out.push('pads do not glow on "pads"');
    if (xr(T.inside - .05) !== 0) out.push('x-ray before "inside"');
    if (muscleOn(T.muscles2 + .6) > .5 || !(muscleOn(T.muscles2 + .6) > .3)) out.push('muscles should glow faintly on "muscles may still help"');
    if (!(foldAmp(T.lab) > .9)) out.push('lab larynx must still vibrate');
    out.push(...grows('x-ray', xr, T.inside, T.each - .01), ...grows('pad glow', padGlow, T.pads, T.soWhy - .01), ...grows('cry ripple', ripple, T.cry, T.endCut - .01), ...grows('nerve signal front', nerveFront, T.brain, T.y2023 - .01));
    return out; } });
