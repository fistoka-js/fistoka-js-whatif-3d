// Why are soap bubbles always round? Custom scene for shows/bubbles-custom.
// One world: a soap bubble floating above a kitchen sink full of foam. We dive into its skin (molecules), come back out,
// turn the same air into a cube and back, drop into the foam, and end with one bubble lifting free = the opening frame.
// Facts: SOURCES.md of this show. Extra build sources (opened 25 Dec 2026):
// - Water strider body: Wikipedia, Gerridae: front legs shortest, attached just behind the eyes; middle legs usually longest,
//   attached mid-thorax nearer the hind legs; hind legs attach mid-thorax and reach past the rear; only legs touch the water.
// - Water molecule H-O-H angle about 104.5 degrees: Wikipedia, Properties of water ("The hydrogen-oxygen-hydrogen angle is 104.45").
// - Double bubble: Wikipedia, Soap bubble (equal: flat wall; unequal: wall bulges into the larger one), walls meet at 120 degrees
//   (Plateau's laws). Shared wall radius 1/r3 = 1/r_small - 1/r_big and centre distance d^2 = r1^2 + r2^2 - r1 r2 follow from those.
// - Cube vs sphere, same air: Exploratorium table (cube 6, sphere 4.84 square inches for 1 cubic inch), ratio 1.24.
import { cam } from '/starter/stage.js';
import { THREE, run, look, V, ss, mix, clamp, curve, rng, mk, tex, envMap, renderer, bloom, label, text, arrow, circle, proj, at, end, atPhrase, END, grows, g, W, H, TAU, PI, glowSprite } from '/starter/stage.js';

// ---------------- times, all from the spoken words ----------------
const T = {
  watching: at('watching'), skin1: at('skin', 1), thin: at('thin', 1), wrapped: at('wrapped'), air1: at('air', 1),
  its: at('its', 1), tension: at('tension'), water2: at('water', 2), stand: at('stand'), pond: at('pond'),
  zoom: at('zoom'), inWater: end('water', 3), molecules: at('molecules'), tug: at('tug'),
  surface: atPhrase('at the surface'), fewer: at('fewer'), above: at('above'), inward: at('inward'),
  whole: atPhrase('whole skin'), elastic: at('stretched'), shrink: at('shrink'),
  but: atPhrase('but the air inside'), inside: at('inside'), room: at('room'), pushes: at('pushes'), small: at('small'),
  so: atPhrase('so the skin settles'), settles: at('settles'), least: at('least'), holdAir: end('air', 3),
  round: at('round'), skin3: at('skin', 3), sphereEnd: end('sphere'),
  sphere: at('sphere'), wrap: at('wrap'), cube: at('cube'), quarter: at('quarter'), moreSkin: end('skin', 4),
  soap: at('soap', 2), weakens: at('weakens'), helps: at('helps'), bursting: at('bursting'),
  then: at('then'), sink: at('sink'), foam1: at('foam', 1), notRound: atPhrase('not round'),
  when: at('when'), touch: at('touch'), pushEq: at('push', 1), wall1: at('wall', 1), flat: at('flat'),
  smaller: at('smaller'), bulges: at('bulges'), bigger: at('bigger'), harder: at('harder'),
  where: at('where'), three: at('three'), angles: at('angles'), deg: atPhrase('one hundred and twenty'),
  even: at('even'), quietly: at('quietly'), puzzle: at('puzzle'), oneWall: atPhrase('one wall at a time'),
};
const DUR = +(END + 2.5).toFixed(3);

// ---------------- main quantities ----------------
const B0 = V(0, 3.2, 0), R0 = 1;                       // the bubble (1 unit = 4 cm)
const CUBE_A = Math.cbrt(4 * PI / 3 * R0 ** 3), HALF = CUBE_A / 2;   // cube holding the same air
const SKIN_RATIO = 6 * CUBE_A ** 2 / (4 * PI * R0 ** 2);         // 1.24: "about a quarter more skin"
const FOAM_Y = -0.35;                                  // foam surface in the sink
const PAIR = V(0, 1.0, 0), R_EQ = 0.45, R_SMALL = 0.29;  // the two touching bubbles
const TRI_C = new THREE.Vector2(0.7, 0.55), TRI_RHO = 0.24;    // three equal cells meeting at 120 degrees (top view)
const CUBE_AIM = .3, CUBE_D = 9.2;                     // cube shot: aim a little above the bubble so the cube sits clear of the labels at the top
const CUBE_AN = -.2;                                   // cube shot camera swings left of centre, so the tap (back left) stays clear of the cube
const ARROW_SMALL = .33;                              // push arrow of the small bubble (world units) on "small bubbles push harder"
const SOAP_CUT = 1 / 3;                              // surfactants cut the pull by a factor of three or more (Surface tension)
const PULL = '#ffb347', PUSH = '#7fd4ff';               // colours keep their meaning: orange = skin pull, blue = air push
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const win = (t, a, b, fi = .25, fo = .25) => ss(a, a + fi, t) * (1 - ss(b - fo, b, t));

// ---------------- shared GLSL ----------------
const NOISE = `
float h3(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y), f.z); }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
`;
// thin-film interference: reflectance of a soap film d nm thick (n = 1.33), averaged over a little band per channel
const FILM = `
vec3 film(float d, float ct){
  vec3 lam = vec3(640., 535., 455.); vec3 s = vec3(0.);
  for(int i=-1;i<=1;i++){ vec3 l = lam*(1.+0.06*float(i)); vec3 a = sin(6.2831853*1.33*d*ct/l); s += a*a; }
  return s/3.; }
`;
// the kitchen as seen in reflections: dusk window behind-left of the viewer, warm lamp, ceiling strip, warm wall band
const ENV = `
vec3 env(vec3 d){
  float y = d.y;
  vec3 c = mix(vec3(.03,.025,.022), vec3(.17,.13,.10), smoothstep(-.4,.5,y));
  c += vec3(.22,.18,.13)*smoothstep(.55,.95,y);
  vec3 w = normalize(vec3(-.55,.35,.75)); vec3 u = normalize(cross(vec3(0,1,0), w)); vec3 v = cross(w,u);
  float dw = dot(d,w); vec2 p = vec2(dot(d,u), dot(d,v)) / max(dw, 1e-3);
  float inW = step(0., dw) * (1.-smoothstep(.36,.42,abs(p.x))) * (1.-smoothstep(.46,.52,abs(p.y)));
  float bars = smoothstep(.012,.024,abs(p.x)) * smoothstep(.012,.024,abs(p.y));
  c += inW * bars * mix(vec3(2.6,1.7,1.1), vec3(1.2,1.6,2.6), smoothstep(-.5,.5,p.y));
  vec3 l = normalize(vec3(.7,.25,.6)); c += vec3(3.2,2.0,.9) * pow(max(dot(d,l),0.), 260.);
  c += vec3(1.6,1.4,1.1) * smoothstep(.975,.995, dot(d, normalize(vec3(.15,1.,.35))));
  c += vec3(.45,.3,.16) * (1.-smoothstep(0.,.35,abs(y-.12))) * (1.-smoothstep(-.6,.1,d.z));
  return c; }
`;

// ---------------- the soap film material (bubble, cube, pair) ----------------
const FILM_VS = `attribute float aEx; varying vec3 vW, vN; varying float vEx;
void main(){ vEx = aEx; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
const FILM_FS = `uniform float uPh, uSpin, uGlow, uGain, uFlat; uniform vec3 uC; varying vec3 vW, vN; varying float vEx;
${NOISE}${FILM}${ENV}
void main(){
  vec3 N = normalize(vN); vec3 Vd = normalize(cameraPosition - vW); if(dot(N,Vd)<0.) N = -N;
  float cosi = clamp(dot(N,Vd),0.,1.);
  vec3 o = normalize(vW - uC + vec3(0.,0.,1e-4));
  float cs = cos(uSpin), sn = sin(uSpin); vec3 q = vec3(cs*o.x + sn*o.z, o.y, -sn*o.x + cs*o.z);
  vec3 fl = vec3(cos(uPh), sin(uPh), .5*sin(2.*uPh))*.7;
  float sw = fbm(q*1.7 + fl);
  float sw2 = fbm(q*3.6 + vec3(sw*2.2) + fl.yzx*.5);
  float y = mix(o.y, 0., uFlat);
  float base = 70. + 860.*pow(clamp((1.-y)*.5,0.,1.), .75);          // drains: thin on top, thick below
  float d = base + (sw2-.5)*640.*(1.-smoothstep(.72,1.,y)) + (sw-.5)*240.;
  d = max(d, 10.);
  float ct = sqrt(1. - (1.-cosi*cosi)/1.769);
  vec3 f = film(d, ct);
  float F = .04 + .96*pow(1.-cosi, 5.);
  vec3 e = env(reflect(-Vd, N));
  vec3 col = f * e * (.55 + 4.*F) * uGain + f * vec3(.05,.045,.04) * uGain;
  col += vec3(1.,.5,.12) * uGlow * smoothstep(.12, .75, vEx) * (.35 + .25*f.g);
  gl_FragColor = vec4(col, 1.);
}`;
const filmMat = () => new THREE.ShaderMaterial({ vertexShader: FILM_VS, fragmentShader: FILM_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uPh: { value: 0 }, uSpin: { value: 0 }, uGlow: { value: 0 }, uGain: { value: 1 }, uFlat: { value: 0 }, uC: { value: V(0, 0, 0) } } });
const zeroEx = geo => { geo.setAttribute('aEx', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1)); return geo; };

// ---------------- kitchen backdrop, painted and blurred (focus is on the bubble) ----------------
const BW = 30, BH = 20, BY = 5, BZ = -6;
function paintKitchen() {
  const c = mk(2048, 1366), x = c.getContext('2d'), r = rng(11);
  const X = v => (v + BW / 2) / BW * 2048, Y = v => (BY + BH / 2 - v) / BH * 1366;
  let gr = x.createLinearGradient(0, 0, 0, 1366); gr.addColorStop(0, '#2c221c'); gr.addColorStop(.45, '#5a4636'); gr.addColorStop(.75, '#3a2c22'); gr.addColorStop(1, '#16110d');
  x.fillStyle = gr; x.fillRect(0, 0, 2048, 1366);
  // tile wall lit by the under-cabinet strip
  for (let yy = Y(6.3); yy < Y(0.3); yy += 24) for (let xx = (Math.round(yy / 24) % 2) * 34; xx < 2048; xx += 68) { x.strokeStyle = 'rgba(20,14,10,.35)'; x.lineWidth = 2; x.strokeRect(xx, yy, 68, 24); }
  gr = x.createLinearGradient(0, Y(6.4), 0, Y(1.5)); gr.addColorStop(0, 'rgba(255,200,130,.55)'); gr.addColorStop(1, 'rgba(255,200,130,0)'); x.fillStyle = gr; x.fillRect(0, Y(6.4), 2048, Y(1.5) - Y(6.4));
  // upper cabinets
  x.fillStyle = '#231913'; x.fillRect(0, 0, 2048, Y(6.5));
  for (let cx = X(-15); cx < 2048; cx += 205) { x.strokeStyle = '#3d2c20'; x.lineWidth = 6; x.strokeRect(cx + 10, 20, 185, Y(6.5) - 40); x.fillStyle = '#8a7a66'; x.fillRect(cx + 160, Y(6.5) - 90, 10, 50); }
  x.fillStyle = '#ffe2b0'; x.fillRect(0, Y(6.5), 2048, 8);            // LED strip
  // dusk window behind the sink, left of centre
  const wx0 = X(-5.2), wx1 = X(-0.5), wy0 = Y(8.2), wy1 = Y(1.6);
  gr = x.createLinearGradient(0, wy0, 0, wy1); gr.addColorStop(0, '#30508a'); gr.addColorStop(.6, '#7b8fb8'); gr.addColorStop(.85, '#e0a070'); gr.addColorStop(1, '#f0b880');
  x.fillStyle = '#1a120d'; x.fillRect(wx0 - 26, wy0 - 26, wx1 - wx0 + 52, wy1 - wy0 + 52); x.fillStyle = gr; x.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
  x.fillStyle = 'rgba(20,30,25,.85)'; for (let i = 0; i < 40; i++) { const tx = wx0 + r() * (wx1 - wx0), th = 40 + r() * 120; x.beginPath(); x.ellipse(tx, wy1 - th / 3, 30 + r() * 50, th, 0, 0, TAU); x.fill(); }   // treetops outside
  x.fillStyle = '#1a120d'; x.fillRect((wx0 + wx1) / 2 - 9, wy0, 18, wy1 - wy0); x.fillRect(wx0, (wy0 + wy1) / 2 - 9, wx1 - wx0, 18);
  // shelf with jars on the right
  x.fillStyle = '#2a1d15'; x.fillRect(X(3.5), Y(3.1), X(11) - X(3.5), 16);
  for (let i = 0; i < 6; i++) { const jx = X(4 + i * 1.2), jh = 70 + r() * 70; x.fillStyle = ['#6b4a2e', '#8a6a3a', '#4a5a3a', '#7a3a2a'][i % 4]; x.fillRect(jx, Y(3.1) - jh, 70, jh); x.fillStyle = 'rgba(255,230,190,.35)'; x.fillRect(jx + 10, Y(3.1) - jh + 8, 10, jh - 16); }
  // counter shadow line and warm bokeh
  x.fillStyle = '#120c09'; x.fillRect(0, Y(0.35), 2048, 1366 - Y(0.35));
  for (let i = 0; i < 26; i++) { const bx = r() * 2048, by = Y(6.3) + r() * 420, br = 14 + r() * 34; const rg = x.createRadialGradient(bx, by, 0, bx, by, br); rg.addColorStop(0, 'rgba(255,205,140,.5)'); rg.addColorStop(1, 'rgba(255,205,140,0)'); x.fillStyle = rg; x.fillRect(bx - br, by - br, 2 * br, 2 * br); }
  const b = mk(2048, 1366), bx = b.getContext('2d'); bx.filter = 'blur(7px)'; bx.drawImage(c, 0, 0); return b;
}
const kitchenCanvas = paintKitchen();
const kitchenEnv = (() => { const s = new THREE.Scene(); const m = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), new THREE.MeshBasicMaterial({ map: tex(kitchenCanvas), side: THREE.BackSide })); s.add(m);
  const wnd = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.2, 3.6) })); wnd.position.set(-6, 8, 16); wnd.lookAt(0, 0, 0); s.add(wnd);
  return new THREE.PMREMGenerator(renderer).fromScene(s, .03).texture; })();

// ---------------- kitchen scene ----------------
const kitchen = new THREE.Scene(); kitchen.environment = kitchenEnv; kitchen.background = new THREE.Color('#120c09');
kitchen.add(new THREE.HemisphereLight('#ffe2c0', '#201812', .55));
const kSun = new THREE.DirectionalLight('#ffd7aa', 1.6); kSun.position.set(3, 8, 4); kitchen.add(kSun);
const kWin = new THREE.DirectionalLight('#9cb8ff', 1.1); kWin.position.set(-3, 4, -6); kitchen.add(kWin);
const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshBasicMaterial({ map: tex(kitchenCanvas) })); backdrop.position.set(0, BY, BZ); kitchen.add(backdrop);
// soft shadow where the counter meets the wall: seen through the film in the close-up, a hard line there looks like a seam
// A sloped veil from the counter (y .27, z -4.2) up to the wall (y 2.8): transparent at both ends, dark (granite grey) over the junction.
const SEAM_A = V(0, .27, -4.2), SEAM_B = V(0, 2.8, BZ + .03), seamLen = SEAM_A.distanceTo(SEAM_B);
const seamHide = new THREE.Mesh(new THREE.PlaneGeometry(BW, seamLen), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } },
  vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float uA; varying vec2 vU; void main(){ gl_FragColor = vec4(vec3(.008,.0075,.0075), uA*smoothstep(0.,.2,vU.y)*(1.-smoothstep(.36,1.,vU.y))); }` }));
seamHide.position.copy(SEAM_A).lerp(SEAM_B, .5); seamHide.rotation.x = -Math.atan2(SEAM_A.z - SEAM_B.z, SEAM_B.y - SEAM_A.y); seamHide.visible = false; kitchen.add(seamHide);
// granite counter with the sink hole
const stoneTex = (() => { const c = mk(512, 512), x = c.getContext('2d'), r = rng(5); x.fillStyle = '#2a2724'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { const v = 30 + r() * 90 | 0; x.fillStyle = `rgba(${v + 20},${v + 12},${v},${.3 + r() * .5})`; x.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t; })();
const stone = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: .35, metalness: 0 });
const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: .28 });
const SX = 3.2, SZ = 2.4;
for (const [x0, x1, z0, z1] of [[-8, 8, SZ, 4.5], [-8, 8, BZ, -SZ], [-8, -SX, -SZ, SZ], [SX, 8, -SZ, SZ]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, .5, z1 - z0), stone); m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); kitchen.add(m); }
for (const [w, d, x, z] of [[2 * SX + .3, .15, 0, SZ + .075], [2 * SX + .3, .15, 0, -SZ - .075], [.15, 2 * SZ, SX + .075, 0], [.15, 2 * SZ, -SX - .075, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, .06, d), steel); m.position.set(x, .27, z); kitchen.add(m); }
for (const [w, h, x, z, ry] of [[2 * SX, 2, 0, -SZ, 0], [2 * SX, 2, 0, SZ, PI], [2 * SZ, 2, -SX, 0, PI / 2], [2 * SZ, 2, SX, 0, -PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), steel); m.position.set(x, -.75, z); m.rotation.y = ry; kitchen.add(m); }
// gooseneck tap at the back left
const chrome = new THREE.MeshStandardMaterial({ color: '#e8eaee', metalness: 1, roughness: .1 });
const tap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-2.3, .25, -3.1), V(-2.3, 1.8, -3.1), V(-2.3, 2.55, -2.75), V(-2.3, 2.5, -2.15), V(-2.3, 2.05, -1.85)]), 80, .1, 20), chrome); kitchen.add(tap);
const tapBase = new THREE.Mesh(new THREE.CylinderGeometry(.2, .24, .2, 32), chrome); tapBase.position.set(-2.3, .35, -3.1); kitchen.add(tapBase);

// foam surface: cells found per pixel (Voronoi), domed caps with film colours, milky walls; three special equal cells at TRI_C
const FOAM_FS = `uniform float uPh2, uScale, uHi, uTri, uWave, uWaveR, uSpecR; uniform vec2 uQ, uC; uniform vec2 uS[3]; varying vec3 vW;
${NOISE}${FILM}${ENV}
vec2 hh(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
vec2 seed(vec2 cell){ vec2 o = hh(cell); return cell + .5 + .36*sin(uPh2 + 6.2831*o); }
bool excl(vec2 s){ return length(s/uScale - uC) < uSpecR; }
vec2 gMr;   // offset from the pixel to its cell's seed (scaled units), set by voro
vec4 voro(vec2 xw){
  vec2 x = xw*uScale, n = floor(x); float md = 1e9; vec2 mr = vec2(0.); float mid = 0.; int mk = -1;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 c = n+vec2(float(i),float(j)); vec2 s = seed(c); if(excl(s)) continue; vec2 r = s-x; float d = dot(r,r); if(d<md){ md=d; mr=r; mid=hh(c+.37).x; mk=-1; } }
  for(int k=0;k<3;k++){ vec2 r = uS[k]*uScale - x; float d = dot(r,r); if(d<md){ md=d; mr=r; mid=.05+.3*float(k); mk=k; } }
  float ed = 1e9; int ek = -1;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 s = seed(n+vec2(float(i),float(j))); if(excl(s)) continue; vec2 r = s-x, dd = r-mr; if(dot(dd,dd)>1e-6){ float e = dot(.5*(mr+r), normalize(dd)); if(e<ed){ ed=e; ek=-1; } } }
  for(int k=0;k<3;k++){ vec2 r = uS[k]*uScale - x, dd = r-mr; if(dot(dd,dd)>1e-6){ float e = dot(.5*(mr+r), normalize(dd)); if(e<ed){ ed=e; ek=k; } } }
  gMr = mr; return vec4(ed/uScale, mid, (mk>=0 && ek>=0) ? 1. : 0., sqrt(max(md,0.))/uScale); }
float voro2(vec2 x){ vec2 n = floor(x); float d1 = 9., d2 = 9.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c = n+vec2(float(i),float(j)); vec2 r = c+.5+.4*sin(6.2831*hh(c+7.1)) - x; float d = dot(r,r); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; }
  return sqrt(max(d2,0.))-sqrt(max(d1,0.)); }
void main(){
  vec2 p = vW.xz; vec4 v = voro(p); float ed = v.x;
  vec2 mr = gMr / uScale; float w = length(mr);                                  // world distance to the cell's seed
  // each cell is a domed spherical cap (radius RC) that dips into the wall: analytic normal, no derivatives
  const float RC = .2; float w2 = min(w*w, RC*RC*.97);
  float slope = sqrt(w2) / sqrt(max(RC*RC - w2, 1e-4));
  vec2 dir = w > 1e-5 ? -mr / w : vec2(0.);                                      // from the seed toward the pixel
  float rim = smoothstep(0., .035, ed);                                          // caps curve down hard into the walls
  slope = mix(slope + 1.6, slope, rim);
  vec3 N = normalize(vec3(-dir.x*slope, 1., -dir.y*slope));
  float h = .06*(1. - w2/(RC*RC));
  vec3 Vd = normalize(cameraPosition - vec3(vW.x, vW.y+h, vW.z)); float cosi = clamp(dot(N,Vd),0.,1.);
  float d = 260. + 760.*v.y + 300.*(fbm(vec3(p*5., v.y*9. + .4*sin(uPh2)))-.5);
  vec3 f = film(d, sqrt(max(1.-(1.-cosi*cosi)/1.769, 0.))); float F = .04+.96*pow(1.-cosi,5.);
  vec3 R = reflect(-Vd,N);
  vec3 col = f*env(R)*(.6+4.*F);
  col += vec3(1.,.95,.85) * pow(max(dot(R, normalize(vec3(.35,.9,.25))),0.), 90.) * 1.6;   // glossy glint on every cap
  float e2 = voro2(p*uScale*1.7 + vec2(3.1,1.7));                                // a deeper layer of foam seen through the caps
  col += vec3(.05,.052,.06) + vec3(.05,.05,.05)*(1.-smoothstep(.0,.07,e2));
  col *= .55 + .45*rim;                                                          // shade where the cap turns down into the wall
  // thin bright Plateau borders, anti-aliased; where cells shrink below a few pixels, fade to the average foam colour (no shimmer)
  float aa = fwidth(ed) + 1e-5;
  float wall = 1. - smoothstep(.004, .004 + 1.5*aa + .006, ed);
  vec3 milk = vec3(.9,.88,.84)*(.6+.4*N.y) + .2*env(R);
  col = mix(col, milk, wall*.85);
  float cellPx = (1./uScale) / max(length(fwidth(p)), 1e-6);
  col = mix(vec3(.30,.29,.31) + .15*f, col, smoothstep(5., 14., cellPx));
  if(uHi > 0.){ vec4 q = voro(uQ); if(abs(q.y - v.y) < 1e-4) col += vec3(1.,.85,.3) * uHi * (1.-smoothstep(.0,.03,ed)); }
  col += vec3(1.,.85,.3) * uTri * v.z * (1.-smoothstep(.0,.025,ed));
  float dw = length(p) - uWaveR;
  col += vec3(.9,.85,.6) * uWave * wall * exp(-dw*dw/.08);
  gl_FragColor = vec4(col, 1.); }`;
const triSeeds = [0, 1, 2].map(k => { const b = PI / 2 + k * TAU / 3; return new THREE.Vector2(TRI_C.x + TRI_RHO * Math.cos(b), TRI_C.y + TRI_RHO * Math.sin(b)); });
const foamMat = new THREE.ShaderMaterial({ vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`, fragmentShader: FOAM_FS,
  uniforms: { uPh2: { value: 0 }, uScale: { value: 1 / .26 }, uHi: { value: 0 }, uTri: { value: 0 }, uWave: { value: 0 }, uWaveR: { value: 0 }, uSpecR: { value: .5 }, uQ: { value: new THREE.Vector2(-.5, .35) }, uC: { value: TRI_C }, uS: { value: triSeeds } } });
const foam = new THREE.Mesh(new THREE.PlaneGeometry(2 * SX, 2 * SZ).rotateX(-PI / 2), foamMat); foam.position.y = FOAM_Y; kitchen.add(foam);
// a few loose bubbles sitting on the foam
const domes = []; { const r = rng(23); for (let i = 0; i < 80 && domes.length < 26; i++) { const x = (r() * 2 - 1) * (SX - .3), z = (r() * 2 - 1) * (SZ - .3), rad = .08 + r() * .2;
  if (Math.hypot(x, z) < 1.4 || Math.hypot(x - TRI_C.x, z - TRI_C.y) < .9 || domes.some(d => Math.hypot(d.position.x - x, d.position.z - z) < d.userData.r + rad + .05)) continue;
  const m = new THREE.Mesh(zeroEx(new THREE.SphereGeometry(rad, 32, 16)), filmMat()); m.position.set(x, FOAM_Y + rad * .25, z); m.userData.r = rad; m.material.uniforms.uC.value = m.position; m.material.uniforms.uGain.value = .8; kitchen.add(m); domes.push(m); } }

// the bubble: a sphere mesh whose points can be moved onto a cube holding the same air
const bGeo = new THREE.SphereGeometry(1, 160, 100), bDir = [], bEx = new Float32Array(bGeo.attributes.position.count);
{ const p = bGeo.attributes.position; for (let i = 0; i < p.count; i++) { const n = V(p.getX(i), p.getY(i), p.getZ(i)).normalize(); bDir.push(n); const c = n.clone().divideScalar(Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z))).multiplyScalar(HALF); bEx[i] = Math.max(0, c.length() - R0) / (HALF * Math.sqrt(3) - R0); } }
bGeo.setAttribute('aEx', new THREE.BufferAttribute(bEx, 1));
const bubble = new THREE.Mesh(bGeo, filmMat()); bubble.position.copy(B0); kitchen.add(bubble); bubble.material.uniforms.uC.value = bubble.position;
// a lumpy, wobbling bubble (two low-order lobes) that settles into the sphere; scaled so it always holds the same air.
// Its skin area is measured on the mesh itself and divided by the sphere mesh's own area (no typed-in number).
const bIdx = bGeo.index.array, D1 = V(.3, 1, .2).normalize(), D2 = V(-.8, .25, .5).normalize();
const P2 = x => 1.5 * x * x - .5, P3 = x => 2.5 * x * x * x - 1.5 * x;   // |P2|, |P3| <= 1, so with BLOB_A < .5 the radius stays positive
const BLOB_A = .32;   // worst case radius 1 - .32 * 1.7 = .46 > 0
function meshAV(a) { let S = 0, Vo = 0; for (let i = 0; i < bIdx.length; i += 3) { const p = bIdx[i] * 3, q = bIdx[i + 1] * 3, r = bIdx[i + 2] * 3;
  const ax = a[p], ay = a[p + 1], az = a[p + 2], ux = a[q] - ax, uy = a[q + 1] - ay, uz = a[q + 2] - az, vx = a[r] - ax, vy = a[r + 1] - ay, vz = a[r + 2] - az;
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx; S += .5 * Math.sqrt(cx * cx + cy * cy + cz * cz); Vo += (ax * cx + ay * cy + az * cz) / 6; }
  return [S, Math.abs(Vo)]; }
const blobBuf = new Float32Array(bDir.length * 3);
const fillBlob = (a, ph) => { for (let i = 0; i < bDir.length; i++) { const n = bDir[i], r = R0 * (1 + a * (Math.cos(ph) * P2(n.dot(D1)) + .7 * Math.sin(ph) * P3(n.dot(D2)))); blobBuf[3 * i] = n.x * r; blobBuf[3 * i + 1] = n.y * r; blobBuf[3 * i + 2] = n.z * r; } };
fillBlob(0, 0); const [S0, V0] = meshAV(blobBuf);
let blobKey = '', blobInfo = { scale: 1, ratio: 1 };
function blobAt(a, ph) { const key = a.toFixed(5) + '|' + ph.toFixed(5); if (key === blobKey) return blobInfo; blobKey = key;
  fillBlob(a, ph); const [S, Vo] = meshAV(blobBuf), sc = Vo > 1e-9 ? Math.cbrt(V0 / Vo) : 1; blobInfo = { scale: sc, ratio: S * sc * sc / S0 }; return blobInfo; }
let lastMorph = '';
// The cube is drawn with slightly rounded edges (p-norm 40, skin ratio checked ≥ 1.21): the sphere's grid does not follow sharp cube edges, which drew them
// as a jagged, speckled line. Rescaled so it holds exactly the same air as the sphere (measured on the mesh, no typed number).
// divided by the largest component first, so the sum is between 1 and 3 (no underflow, never zero)
const CUBE_P = 40, cubeR = bDir.map(n => { const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z), m = Math.max(ax, ay, az, 1e-6);
  const s = (ax / m) ** CUBE_P + (ay / m) ** CUBE_P + (az / m) ** CUBE_P; return HALF / (m * s ** (1 / CUBE_P)); });
const CUBE_SC = (() => { for (let i = 0; i < bDir.length; i++) { const n = bDir[i]; blobBuf[3 * i] = n.x * cubeR[i]; blobBuf[3 * i + 1] = n.y * cubeR[i]; blobBuf[3 * i + 2] = n.z * cubeR[i]; }
  const [, Vc] = meshAV(blobBuf); return Vc > 1e-9 ? Math.cbrt(V0 / Vc) : 1; })();
function setMorph(k, a = 0, ph = 0) { const key = k.toFixed(5) + '|' + a.toFixed(5) + '|' + ph.toFixed(5); if (key === lastMorph) return; lastMorph = key; const p = bGeo.attributes.position;
  if (a > 1e-5) { const { scale } = blobAt(a, ph); fillBlob(a, ph); for (let i = 0; i < bDir.length; i++) p.setXYZ(i, blobBuf[3 * i] * scale, blobBuf[3 * i + 1] * scale, blobBuf[3 * i + 2] * scale); }
  else for (let i = 0; i < p.count; i++) { const n = bDir[i], s = mix(R0, cubeR[i] * CUBE_SC, k); p.setXYZ(i, n.x * s, n.y * s, n.z * s); }
  p.needsUpdate = true; bGeo.computeVertexNormals(); }
setMorph(0);
const airGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#5fb8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); airGlow.position.copy(B0); airGlow.scale.setScalar(2.4); kitchen.add(airGlow);

// two touching bubbles: each piece is a lathe (surface of revolution) around the line joining the centres
const pair = new THREE.Group(); pair.rotation.z = -PI / 2; kitchen.add(pair);
const pA = new THREE.Mesh(new THREE.BufferGeometry(), filmMat()), pB = new THREE.Mesh(new THREE.BufferGeometry(), filmMat()), pWall = new THREE.Mesh(new THREE.BufferGeometry(), filmMat());
pWall.material.uniforms.uFlat.value = .6; pair.add(pA, pB, pWall);
const dEq = (r1, r2) => Math.sqrt(r1 * r1 + r2 * r2 - r1 * r2);   // 120 degrees where the three films meet
const r1At = t => curve([[T.smaller, R_EQ], [T.smaller + .8, R_SMALL]], t);
const bulgeK = t => ss(T.bulges, T.bulges + .7, t);
function pairState(t) {
  const r1 = r1At(t), r2 = R_EQ, gap = curve([[T.when, .7], [T.touch, 0]], t), merge = ss(T.touch, T.touch + .45, t);
  const d = gap > 0 ? r1 + r2 + gap : mix(r1 + r2, dEq(r1, r2), merge);
  const touching = gap <= 0 && d < r1 + r2 - 1e-4;
  const yj = touching ? (d * d + r1 * r1 - r2 * r2) / (2 * d) : 0, a = touching ? Math.sqrt(Math.max(r1 * r1 - yj * yj, 0)) : 0;
  const c = bulgeK(t) * (1 / r1 - 1 / r2), R3 = c > 1e-4 ? 1 / c : Infinity, sag = isFinite(R3) ? R3 - Math.sqrt(Math.max(R3 * R3 - a * a, 0)) : 0;
  return { r1, r2, d, touching, yj, a, R3, sag, mid: (d + r2 - r1) / 2 };
}
const lathe = (pts, mesh) => { mesh.geometry.dispose(); mesh.geometry = zeroEx(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(x, 1e-4), y)), 72)); };
function buildPair(t) {
  const s = pairState(t), n = 48;
  const thA = s.touching ? Math.acos(clamp(-s.yj / s.r1, -1, 1)) : PI, phB = s.touching ? Math.acos(clamp((s.yj - s.d) / s.r2, -1, 1)) : PI;
  lathe(Array.from({ length: n + 1 }, (_, i) => { const th = thA * i / n; return [s.r1 * Math.sin(th), -s.r1 * Math.cos(th)]; }), pA);
  lathe(Array.from({ length: n + 1 }, (_, i) => { const ph = phB * i / n; return [s.r2 * Math.sin(ph), s.d + s.r2 * Math.cos(ph)]; }), pB);
  pWall.visible = s.touching;
  if (s.touching) { if (!isFinite(s.R3)) lathe(Array.from({ length: 13 }, (_, i) => [s.a * i / 12, s.yj]), pWall);
    else { const yc = s.yj + s.sag - s.R3, ps = Math.asin(clamp(s.a / s.R3)); lathe(Array.from({ length: 25 }, (_, i) => { const q = ps * i / 24; return [s.R3 * Math.sin(q), yc + s.R3 * Math.cos(q)]; }), pWall); } }
  pair.position.set(PAIR.x - s.mid, PAIR.y, PAIR.z);   // local +y = world +x
  pA.material.uniforms.uC.value.set(PAIR.x - s.mid, PAIR.y, 0); pB.material.uniforms.uC.value.set(PAIR.x - s.mid + s.d, PAIR.y, 0); pWall.material.uniforms.uC.value.set(PAIR.x - s.mid + s.yj, PAIR.y, 0);
  return s;
}

// ---------------- the pond with a water strider ----------------
const pond = new THREE.Scene(); pond.background = new THREE.Color('#2a4a36');
const SKY = `vec3 sky(vec3 d){ float y = max(d.y,0.);
  vec3 c = mix(vec3(.75,.82,.85), vec3(.42,.62,.95)*1.25, smoothstep(.05,.6,y));
  c = mix(vec3(.07,.13,.07), c, smoothstep(.03,.14, y + .04*sin(d.x*17.)*sin(d.z*11.)));
  float leaf = smoothstep(.1,.5, sin(d.x*9.+1.3)*sin(d.z*7.+.4) + .5*sin(d.x*23.)*sin(d.z*19.));   // branches overhead
  c = mix(c, vec3(.05,.1,.05), leaf*.75*smoothstep(.35,.8,y));
  c += vec3(5.,4.5,3.8)*pow(max(dot(d, normalize(vec3(-.3,.8,-.5))),0.), 500.); return c; }`;
const pondEnv = (() => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec3 vD; ${SKY} void main(){ gl_FragColor = vec4(sky(normalize(vD)),1.); }` })));
  return new THREE.PMREMGenerator(renderer).fromScene(s, .02).texture; })();
pond.environment = pondEnv;
const pSun = new THREE.DirectionalLight('#fff2dc', 2.4); pSun.position.set(-3, 8, -5); pond.add(pSun); pond.add(new THREE.HemisphereLight('#cfe6ff', '#3a3020', .7));
const DIP = .06;   // dimple depth
// leg points: [attach, knee, ankle, tip]; the tarsus (ankle to tip) lies in the dimple. Head points to -z.
const legs = [];
for (const s of [-1, 1]) legs.push(
  [V(s * .05, .13, -.4), V(s * .17, .2, -.58), V(s * .25, -DIP * .8, -.78), V(s * .27, -DIP * .8, -.93)],     // front: short, behind the eyes
  [V(s * .06, .11, -.12), V(s * .75, .34, -.36), V(s * 1.45, -DIP * .8, -.55), V(s * 1.85, -DIP * .8, -.6)],  // middle: longest, rowing
  [V(s * .06, .11, -.04), V(s * .46, .24, .45), V(s * .75, -DIP * .8, 1.1), V(s * .86, -DIP * .8, 1.5)]);     // hind: past the rear, steering
const seg = legs.map(l => new THREE.Vector4(l[2].x, l[2].z, l[3].x, l[3].z));
const WATER_H = `uniform vec4 uSeg[6]; uniform float uDep, uT; uniform vec3 uRip;
float segD(vec2 p, vec2 a, vec2 b){ vec2 pa = p-a, ba = b-a; float h = clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h); }
float Hh(vec2 p){ float h = 0.; for(int i=0;i<6;i++){ float d = segD(p, uSeg[i].xy, uSeg[i].zw); h -= uDep*exp(-d*d/.012); }
  float age = uT - uRip.z; if(age > 0.){ float r = length(p - uRip.xy), f = .55*age; h += .012*sin(30.*(r-f))*exp(-4.*abs(r-f))*exp(-age*.7)*smoothstep(0.,.15,age); }
  h += .003*sin(p.x*3.1 + uT*1.3)*sin(p.y*2.7 - uT*1.1); return h; }`;
const waterMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSeg: { value: seg }, uDep: { value: DIP }, uT: { value: 0 }, uRip: { value: V(-1.65, -.58, 1e3) } },
  vertexShader: `${WATER_H} varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); w.y += Hh(w.xz); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `${WATER_H} ${SKY} varying vec3 vW; void main(){ float e = .004; vec2 p = vW.xz;
    vec3 N = normalize(vec3(Hh(p-vec2(e,0.))-Hh(p+vec2(e,0.)), 2.*e, Hh(p-vec2(0.,e))-Hh(p+vec2(0.,e))));
    vec3 Vd = normalize(cameraPosition - vW); float c = clamp(dot(N,Vd),0.,1.); float F = .02 + .98*pow(1.-c,5.);
    vec3 col = mix(vec3(.06,.12,.08), sky(reflect(-Vd,N)), max(F, .3)); gl_FragColor = vec4(col, .5 + .5*F); }` });
const water = new THREE.Mesh(new THREE.PlaneGeometry(16, 16, 360, 360).rotateX(-PI / 2), waterMat); pond.add(water);
const bedMat = new THREE.ShaderMaterial({ uniforms: { uSeg: { value: seg } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec4 uSeg[6]; varying vec3 vW; ${NOISE}
  float segD(vec2 p, vec2 a, vec2 b){ vec2 pa = p-a, ba = b-a; float h = clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h); }
  void main(){ vec2 p = vW.xz; float n = fbm(vec3(p*3.,0.)), n2 = fbm(vec3(p*14.,2.));
    vec3 col = mix(vec3(.30,.24,.15), vec3(.52,.43,.28), n) * (.8 + .4*n2);
    float peb = smoothstep(.62,.66, fbm(vec3(p*6.,5.))); col = mix(col, vec3(.34,.32,.28), peb*.6);
    vec2 sh = p - vec2(.14,.23); float s = 1.;
    for(int i=0;i<6;i++){ float d = segD(sh, uSeg[i].xy, uSeg[i].zw); s *= 1. - .78*exp(-d*d/.010); float dq = (d-.13)/.03; s += .55*exp(-dq*dq); }
    vec2 b = sh - vec2(0.,-.05); s *= 1. - .35*exp(-(b.x*b.x/.006 + b.y*b.y/.12));
    col *= s * (1. + .25*pow(abs(sin(p.x*9. + 2.*n) * sin(p.y*8. - 2.*n)), 6.));
    gl_FragColor = vec4(col*vec3(.95,1.05,.8), 1.); }` });
const bed = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-PI / 2), bedMat); bed.position.y = -.5; pond.add(bed);
const strider = new THREE.Group(); pond.add(strider);
{ const body = new THREE.MeshPhysicalMaterial({ color: '#2a2018', roughness: .55, sheen: 1, sheenColor: new THREE.Color('#9aa8b4'), sheenRoughness: .4 });
  const eye = new THREE.MeshPhysicalMaterial({ color: '#3a1810', roughness: .2, clearcoat: 1 });
  const add = (geo, mat, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); strider.add(m); return m; };
  const sph = new THREE.SphereGeometry(1, 48, 24);
  // one long, slender, slightly flattened body (Gerridae: elongated, no narrow waist), small head with big side eyes
  const prof = [[0, -.64], [.035, -.62], [.05, -.56], [.048, -.5], [.05, -.46], [.08, -.38], [.092, -.24], [.09, -.08], [.078, .08], [.064, .22], [.046, .34], [.024, .43], [0, .47]].map(([r, z]) => new THREE.Vector2(r, z));
  const bodyGeo = new THREE.LatheGeometry(prof, 40).rotateX(PI / 2); bodyGeo.scale(1, .72, 1);
  add(bodyGeo, body, 0, .14, 0, 1, 1, 1);
  add(sph, eye, -.048, .165, -.55, .03, .034, .042); add(sph, eye, .048, .165, -.55, .03, .034, .042);
  for (const l of legs) { const cv = new THREE.CatmullRomCurve3([l[0], l[1], l[2], l[3]], false, 'centripetal'); strider.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 90, l === legs[0] || l === legs[3] ? .014 : .011, 8), body));
    add(sph, body, l[1].x, l[1].y, l[1].z, .02, .02, .02); }   // knee joint
  for (const s of [-1, 1]) strider.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * .03, .18, -.61), V(s * .09, .24, -.75), V(s * .14, .25, -.9)]), 24, .007, 6), body)); }

// ---------------- inside the film: water molecules between two air faces ----------------
const filmS = new THREE.Scene(); filmS.environment = envMap; filmS.fog = new THREE.Fog('#0a1730', 9, 22);
const fbg = (() => { const c = mk(1024, 1024), x = c.getContext('2d'), r = rng(3); const gr = x.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#1b2f5c'); gr.addColorStop(.5, '#0c1a38'); gr.addColorStop(1, '#1c2a52'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 18; i++) { const h = r() * 360, bx = r() * 1024, by = r() * 1024, br = 80 + r() * 220; const rg = x.createRadialGradient(bx, by, 0, bx, by, br); rg.addColorStop(0, `hsla(${h},80%,60%,.35)`); rg.addColorStop(1, `hsla(${h},80%,60%,0)`); x.fillStyle = rg; x.fillRect(bx - br, by - br, 2 * br, 2 * br); }
  return c; })();
const fBack = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: tex(fbg), fog: false })); fBack.position.z = -14; filmS.add(fBack);
const fKey = new THREE.DirectionalLight('#ffffff', 2.2); fKey.position.set(-3, 5, 6); filmS.add(fKey); const fRim = new THREE.DirectionalLight('#8fd0ff', 1.4); fRim.position.set(4, -2, -3); filmS.add(fRim);
const SLAB = 1.1;   // half thickness of the drawn water layer
const slab = new THREE.Mesh(new THREE.BoxGeometry(30, 2 * SLAB, 12), new THREE.MeshPhysicalMaterial({ color: '#3a8de0', transparent: true, opacity: .16, roughness: .1, depthWrite: false }));
slab.position.z = -4; filmS.add(slab);
const faceMat = new THREE.MeshBasicMaterial({ color: '#9fdcff', transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 12).rotateX(-PI / 2), faceMat); f.position.set(0, s * SLAB, -4); filmS.add(f); }
const COLS = 21, ROWS = 5, DEPTH = 6, SP = .44, mols = [];
{ const r = rng(41); for (let k = 0; k < DEPTH; k++) for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const exact = k === 0 && ((j === 2 && i === 10) || (j === 4 || j === 0) && (i === 8 || i === 10 || i === 12));
  const jit = exact ? 0 : (j === 0 || j === 4 ? .03 : .07);
  mols.push({ base: V((i - 10) * SP + (r() - .5) * 2 * jit, (j - 2) * SP + (r() - .5) * 2 * jit, -k * SP + (r() - .5) * 2 * jit), ph: r() * TAU, ax: V(r() - .5, r() - .5, r() - .5).normalize(), sp: .6 + r(), q0: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * TAU, r() * TAU, r() * TAU)), pos: V(0, 0, 0), i, j, k }); } }
const molAt = (i, j) => mols[j * COLS + i];   // front layer (k = 0)
const oMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.14, 24, 12), new THREE.MeshPhysicalMaterial({ color: '#4f9fff', roughness: .25, clearcoat: 1 }), mols.length);
const hMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.085, 16, 8), new THREE.MeshPhysicalMaterial({ color: '#eef5ff', roughness: .3, clearcoat: 1 }), mols.length * 2);
filmS.add(oMesh, hMesh);
const HA = 104.45 / 2 * PI / 180, HB = .13, hLoc = [V(Math.sin(HA) * HB, Math.cos(HA) * HB, 0), V(-Math.sin(HA) * HB, Math.cos(HA) * HB, 0)];
const dummy = new THREE.Object3D(), qTmp = new THREE.Quaternion();
const hiMat = () => new THREE.SpriteMaterial({ map: glowSprite, color: '#ffe680', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
const hiDeep = new THREE.Sprite(hiMat()), hiSurf = new THREE.Sprite(hiMat()); hiDeep.scale.setScalar(.75); hiSurf.scale.setScalar(.75); filmS.add(hiDeep, hiSurf);
// soap molecules: water-loving head in the water at each face, water-avoiding tail out in the air (Surfactant; Soap film fig. 1)
const soaps = []; { const r = rng(77); for (const s of [1, -1]) for (let k = 0; k < 4; k++) for (let i = 0; i < COLS; i++) soaps.push({ s, x: (i - 10) * SP + SP / 2 + (r() - .5) * .06, z: -k * .66 - (r() * .1), delay: r() * .3, tw: (r() - .5) * .5 }); }
const soapAt = (s, i) => soaps.find((q, n) => q.s === s && n % COLS === i && Math.floor((n % (4 * COLS)) / COLS) === 0);
const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.11, 20, 10), new THREE.MeshPhysicalMaterial({ color: '#ff5fa8', roughness: .3, clearcoat: 1, emissive: '#40102a' }), soaps.length);
const tailGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => V(i % 2 ? .035 : -.035, .1 + i * .1, 0)), false, 'catmullrom', 0), 64, .026, 8);
const tailMesh = new THREE.InstancedMesh(tailGeo, new THREE.MeshPhysicalMaterial({ color: '#ffe08a', roughness: .45 }), soaps.length);
filmS.add(headMesh, tailMesh);
const soapLand = (q, t) => ss(T.soap + q.delay, T.soap + q.delay + .5, t);   // all on screen from the word "soap", settled within .8 s
const soapCount = t => soaps.reduce((a, q) => a + (soapLand(q, t) >= 1 ? 1 : 0), 0);
function drawFilm(t, soapOn) {
  let n = 0;
  for (const m of mols) { const w = t * 6 * m.sp + m.ph; m.pos.set(m.base.x + .03 * Math.sin(w), m.base.y + .03 * Math.sin(w * 1.3 + 1), m.base.z + .03 * Math.cos(w * .9));
    qTmp.setFromAxisAngle(m.ax, t * 1.5 * m.sp).multiply(m.q0); dummy.position.copy(m.pos); dummy.quaternion.copy(qTmp); dummy.scale.setScalar(1); dummy.updateMatrix(); oMesh.setMatrixAt(n, dummy.matrix);
    for (let h = 0; h < 2; h++) { dummy.position.copy(hLoc[h]).applyQuaternion(qTmp).add(m.pos); dummy.updateMatrix(); hMesh.setMatrixAt(2 * n + h, dummy.matrix); } n++; }
  oMesh.instanceMatrix.needsUpdate = hMesh.instanceMatrix.needsUpdate = true;
  soaps.forEach((q, i) => { const k = soapOn ? soapLand(q, t) : 0, y = q.s * (SLAB - .1 + (1 - k) * 1.0);
    dummy.position.set(q.x + .02 * Math.sin(t * 3 + i), y, q.z); dummy.rotation.set(q.s > 0 ? 0 : PI, q.tw, .12 * Math.sin(t * 2 + i)); dummy.scale.setScalar(soapOn && t >= T.soap ? mix(.45, 1, ss(0, .5, k)) : 0);   // enters under the white flash on "soap" dummy.updateMatrix();
    tailMesh.setMatrixAt(i, dummy.matrix); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); headMesh.setMatrixAt(i, dummy.matrix); });
  headMesh.instanceMatrix.needsUpdate = tailMesh.instanceMatrix.needsUpdate = true;
  return filmS;
}

// ---------------- shots ----------------
const SHOTS = [['open', 0], ['film-macro', T.thin], ['bubble-wide', T.wrapped], ['strider', T.water2], ['dive', T.zoom], ['molecules', T.inWater],
  ['skin-out', T.whole], ['cube', T.so], ['soap-film', T.soap], ['sink', T.then], ['pair', T.when], ['three-walls', T.where], ['ending', T.even]];
const shotAt = t => SHOTS.reduce((s, x) => t >= x[1] ? x[0] : s, 'open');
const camOpen = t => [V(.22 * Math.sin(TAU * t / DUR), 3.35 + .06 * Math.sin(2 * TAU * t / DUR), 7.4), B0.clone()];
const MACRO_P = B0.clone().add(V(-.42, .5, .76).normalize().multiplyScalar(R0));
const DIVE_P = B0.clone().add(V(.12, .12, 1).normalize().multiplyScalar(R0));
// the free bubble is round and floats clear of the foam: high enough that, from the low ending camera, its outline sits above both
// the far sink edge and the counter/wall line, so nothing behind it reads as cutting through it
const REST_GAP = 1.45, REST_Y = FOAM_Y + R0 + REST_GAP;
const END_SETTLE = END + 1.2;                          // ending camera and bubble are back on the opening frame by then
const bubbleY = t => t < T.even ? B0.y : curve([[T.oneWall, REST_Y], [END_SETTLE - .1, B0.y]], t);
// a small wobble on "round?": volume kept (y stretch, x and z shrink), zero at t = 0 and settled long before the cut
const wobble = t => t <= T.round ? 0 : .045 * Math.sin(TAU * 2.4 * (t - T.round)) * Math.exp(-(t - T.round) / .45);
let pairS = null;

function setKitchen(t, show) {
  const u = bubble.material.uniforms; u.uPh.value = TAU * 3 * t / DUR; u.uSpin.value = TAU * 2 * t / DUR;
  for (const m of [pA, pB, pWall, ...domes]) { m.material.uniforms.uPh.value = u.uPh.value + 1.3; m.material.uniforms.uSpin.value = u.uSpin.value; }
  foamMat.uniforms.uPh2.value = TAU * 2 * t / DUR;
  bubble.visible = show.bubble; pair.visible = !!show.pair; airGlow.material.opacity = 0;
  foamMat.uniforms.uHi.value = foamMat.uniforms.uTri.value = foamMat.uniforms.uWave.value = 0;
  bubble.position.copy(B0); bubble.scale.setScalar(1); bubble.rotation.set(0, 0, 0); u.uGlow.value = 0; setMorph(show.morph ?? 0, show.blob ?? 0, show.ph ?? 0);
  seamHide.visible = !!show.seam; seamHide.material.uniforms.uA.value = show.seam ? 1 : 0;
  return kitchen;
}
// from "So": the bubble wobbles out of shape (eased in from the sphere, so no pop at the cut), settles, and is a sphere by the end of "sphere".
// The cube exists only from the word "cube" on.
const blobA = t => BLOB_A * curve([[T.so, 0], [T.so + .45, 1], [Math.max(T.least, T.so + .5), .85], [T.sphere, .4], [T.sphereEnd, 0]], t);
const blobPh = t => TAU * 1.1 * Math.max(0, t - T.so);
const morphK = t => curve([[T.cube, 0], [T.cube + .8, 1], [T.moreSkin - .15, 1], [T.soap - .02, 0]], t);
const skinArea = t => { const k = morphK(t); if (k > 1e-5) return 1 + (SKIN_RATIO - 1) * k; const a = blobA(t); return a > 1e-5 ? blobAt(a, blobPh(t)).ratio : 1; };
const bubbleScale = t => curve([[T.shrink, 1], [T.shrink + .7, .92], [T.pushes, .92], [T.pushes + .7, 1]], t);

function draw3D(t) {
  const s = shotAt(t);
  renderer.toneMappingExposure = 1; bloom.strength = .35;
  if (s === 'open') { setKitchen(t, { bubble: true }); const e = wobble(t); bubble.scale.set(1 / Math.sqrt(1 + e), 1 + e, 1 / Math.sqrt(1 + e)); const [p, a] = camOpen(t); const k = ss(T.watching, T.thin + .3, t); look(lerpV(p, V(-.35, 3.6, 5.6), k), lerpV(a, V(-.2, 3.35, 0), k)); return kitchen; }
  if (s === 'film-macro') { setKitchen(t, { bubble: true, seam: true }); const k = (t - T.thin) / (T.wrapped - T.thin);
    look(B0.clone().add(V(-.3 + .15 * k, .25 + .05 * k, 2.65 - .15 * k)), B0.clone().add(V(-.3, -.85, 0))); return kitchen; }
  if (s === 'bubble-wide') { setKitchen(t, { bubble: true }); const k = (t - T.wrapped) / (T.water2 - T.wrapped), an = mix(-.12, .14, k);
    look(V(9.4 * Math.sin(an), 3.45, 9.4 * Math.cos(an)), B0); return kitchen; }
  if (s === 'strider') { waterMat.uniforms.uT.value = t; waterMat.uniforms.uRip.value.set(-1.65, -.58, T.pond);
    const k = ss(T.stand, T.stand + 1, t); look(lerpV(V(.3, 4.6, 7.2), V(7.6, 8.4, .25), k), lerpV(V(0, 0, .2), V(-.15, 0, .25), k)); return pond; }
  if (s === 'dive') { setKitchen(t, { bubble: true }); const k = ss(T.zoom, T.inWater, t) ** 1.6, n = DIVE_P.clone().sub(B0).normalize();
    look(lerpV(V(.6, 3.7, 4.6), DIVE_P.clone().addScaledVector(n, .06), k), lerpV(B0, DIVE_P.clone().addScaledVector(n, -1), k)); return kitchen; }
  if (s === 'molecules') { const f = drawFilm(t, false);
    const k1 = ss(T.inWater, T.tug, t), k2 = ss(T.surface, T.surface + .8, t), k3 = ss(T.above + .2, T.inward, t);
    let p = lerpV(V(.4, .1, 2.6), V(.15, .05, 6.4), k1), a = V(0, .1, 0); p = lerpV(p, V(.1, .75, 5.6), k2); a = lerpV(a, V(0, .72, 0), k2);
    p = lerpV(p, V(.2, .2, 9.6), k3); a = lerpV(a, V(0, .15, 0), k3); look(p, a);
    hiDeep.position.copy(molAt(10, 2).pos); hiDeep.material.opacity = win(t, T.molecules, T.surface + .6, .4, .4) * .9;
    hiSurf.position.copy(molAt(10, 4).pos); hiSurf.material.opacity = win(t, T.surface, T.whole, .4, .3) * .9; return f; }
  if (s === 'soap-film') { const f = drawFilm(t, true); hiDeep.material.opacity = hiSurf.material.opacity = 0;
    const k = ss(T.helps, T.helps + 1.2, t); look(lerpV(V(.2, .2, 9.6), V(3.2, 1.6, 12.5), k), lerpV(V(0, .15, 0), V(0, 0, -1.2), k)); return f; }
  if (s === 'skin-out') { setKitchen(t, { bubble: true }); bubble.scale.setScalar(bubbleScale(t));
    airGlow.material.opacity = win(t, T.but, T.so, .5, .3) * .35; const k = ss(T.whole, T.whole + .9, t) ** .6;
    look(lerpV(V(0, 3.22, 1.25), V(0, 3.3, 10), k), B0); return kitchen; }
  if (s === 'cube') { setKitchen(t, { bubble: true, morph: morphK(t), blob: blobA(t), ph: blobPh(t) }); bubble.rotation.set(.42, .65 + .12 * (t - T.so), .1);
    bubble.material.uniforms.uGlow.value = ss(T.quarter, T.quarter + .4, t) * morphK(t);
    const an = CUBE_AN - .02 * (t - T.so), aim = B0.clone().add(V(0, CUBE_AIM, 0)); look(V(CUBE_D * Math.sin(an), 4.5 + CUBE_AIM, CUBE_D * Math.cos(an)), aim); return kitchen; }
  if (s === 'sink') { setKitchen(t, { bubble: false }); foamMat.uniforms.uHi.value = ss(T.notRound, T.notRound + .3, t);
    const k = ss(T.then, T.notRound, t); look(lerpV(V(.9, 5.6, 6.6), V(.1, 1.45, 1.75), k), lerpV(V(0, -.2, -.6), V(-.4, FOAM_Y, .2), k)); return kitchen; }
  if (s === 'pair') { setKitchen(t, { bubble: false, pair: true }); pairS = buildPair(t); const k = (t - T.when) / (T.where - T.when);
    look(V(-.3 + .5 * k, 1.75, 5.1), V(0, PAIR.y, 0)); return kitchen; }
  if (s === 'three-walls') { setKitchen(t, { bubble: false }); foamMat.uniforms.uTri.value = ss(T.three, T.three + .4, t);
    const k = ss(T.where, T.even, t); look(V(TRI_C.x, FOAM_Y + mix(4.2, 3.4, k), TRI_C.y + .55), V(TRI_C.x, FOAM_Y, TRI_C.y)); return kitchen; }
  // ending: foam wide, the walls settle, one bubble lifts free, pulls itself round and becomes the opening frame
  setKitchen(t, { bubble: true, seam: true });
  foamMat.uniforms.uWave.value = win(t, T.puzzle, T.puzzle + 1.4, .3, .6); foamMat.uniforms.uWaveR.value = mix(.2, 3.2, ss(T.puzzle, T.puzzle + 1.4, t));
  bubble.position.y = bubbleY(t);
  const k = ss(T.oneWall, END_SETTLE, t), [po, ao] = camOpen(t), drift = ss(T.even, T.oneWall, t);
  // a raised view down onto the foam: the foam fills the lower third and reads as bubbles, the free bubble floats above it
  const p0 = V(1.5 - .3 * drift, 4.6 - .3 * drift, 12.0 - .8 * drift), a0 = V(.25, 1.0, 0);   // tap (back left) at the frame edge, clear of the bubble
  seamHide.material.uniforms.uA.value = 1 - k;   // gone by the loop frame, which must equal the opening
  look(lerpV(p0, po, k), lerpV(a0, ao, k)); return kitchen;
}

// ---------------- overlay ----------------
const flash = (t, c, w = .14) => Math.exp(-(((t - c) / w) ** 2));
const ring = (cx, cy, ang, r0, r1, col, a) => { for (const an of ang) arrow(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0, cx + Math.cos(an) * r1, cy + Math.sin(an) * r1, col, a); };
const D8 = Array.from({ length: 8 }, (_, i) => i * TAU / 8);
function overlay(t) {
  const s = shotAt(t);
  const fl = Math.max(flash(t, T.inWater), .7 * flash(t, T.whole), .5 * flash(t, T.soap));
  if (fl > .01) { g.globalAlpha = fl * .85; g.fillStyle = '#dff0ff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  if (s === 'film-macro' || s === 'bubble-wide') { const sw = win(t, T.thin + .05, T.tension - .05, .2, .3);
    if (sw > 0) label('SOAPY WATER', 400, 1270, 'center', rimPoint(-.55, -.83), '#ffffff', sw); else label('SOAPY WATER', 400, 1270, 'center', null, '#ffffff', 0); }
  if (s === 'bubble-wide') { const [cx, cy] = proj(B0.x, B0.y, B0.z), [, ty] = proj(B0.x, B0.y + R0, B0.z), rp = cy - ty;
    label('AIR', cx, cy + 18, 'center', null, PUSH, win(t, T.air1, T.water2, .25, .2));
    circle(cx, cy, rp + 16, '#ffe14d', win(t, T.its, T.water2, .3, .2) * .9, 6);
    text('SURFACE TENSION', 540, 270, 84, '#ffe14d', 'center', win(t, T.tension, T.water2, .25, .2)); }
  if (s === 'molecules') {
    const dp = molAt(10, 2).pos, [dx, dy] = proj(dp.x, dp.y, dp.z);
    ring(dx, dy, D8, 46, 190, PULL, win(t, T.tug, T.surface + .3, .25, .3));
    const sp = molAt(10, 4).pos, [sx, sy] = proj(sp.x, sp.y, sp.z);
    ring(sx, sy, [0, PI, PI / 2, PI / 4, 3 * PI / 4], 46, 190, PULL, win(t, T.fewer, T.inward + .1, .25, .3));
    const [, ay] = proj(0, SLAB + .55, 0); text('AIR', 540, Math.max(240, ay), 70, '#cfe8ff', 'center', win(t, T.above, T.whole, .25, .3));
    netArrows(t, win(t, T.inward, T.whole, .3, .15), 1); }
  if (s === 'soap-film') { const k = 1 - (1 - SOAP_CUT) * ss(T.weakens + .45, T.weakens + 1.2, t); netArrows(t, win(t, T.weakens, T.helps + .5, .2, .3), k);
    const q = soapAt(1, 10), qy = SLAB - .1 + (1 - soapLand(q, t)) * 1.0, [, ly] = proj(0, SLAB + 1.25, 0);   // the leader follows the molecule while it settles
    label('SOAP', 760, Math.max(250, ly), 'center', [q.x, qy, q.z], '#ff8fc4', win(t, T.soap, T.then, .3, .25)); }
  if (s === 'skin-out') { const [cx, cy] = proj(B0.x, B0.y, B0.z), [, ty] = proj(B0.x, B0.y + R0 * bubbleScale(t), B0.z), rp = cy - ty;
    // orange = the skin pulling in; blue = the air pushing out. The air's push appears on "room", grows on "pushes",
    // and the pull shortens to meet it, so the two end balanced.
    const bal = ss(T.pushes, T.pushes + .6, t);
    ring(cx, cy, D8, rp - 14, rp - mix(180, 120, bal), PULL, win(t, T.elastic, T.so, .3, .25));
    label('AIR', cx, cy + 18, 'center', null, PUSH, win(t, T.inside, T.so, .25, .25));
    const pushL = mix(105, 165, bal);   // never shorter than the arrow head; the fade-in comes from the opacity
    ring(cx, cy, [1, 5, 9, 13].map(i => i * PI / 8), rp * .3, rp * .3 + pushL, PUSH, win(t, T.room, T.so, .25, .25)); }
  if (s === 'cube') { const area = skinArea(t), a = win(t, T.skin3, T.soap, .3, .2), x0 = 250, L = 560;
    if (a > 0) { g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(4,10,26,.7)'; g.beginPath(); g.roundRect(x0 - 10, 238, L * SKIN_RATIO + 20, 56, 14); g.fill();
      g.fillStyle = '#e8f4ff'; g.fillRect(x0, 248, L * Math.min(area, 1), 36); g.fillStyle = PULL; g.fillRect(x0 + L, 248, L * Math.max(0, area - 1), 36);
      const la = win(t, T.least, T.cube, .3, .25); if (la > 0) { g.globalAlpha = a * la; g.fillStyle = '#ffffff'; g.fillRect(x0 + L - 3, 230, 6, 74); }   // the least skin: the sphere's
      g.restore(); }
    text('SKIN', 80, 285, 56, '#ffffff', 'left', a);
    text('LEAST', x0 + L, 372, 54, '#ffffff', 'center', win(t, T.least, T.cube, .3, .25));
    label('ABOUT ¼ MORE', x0 + L * SKIN_RATIO / 2 + 40, 375, 'center', null, PULL, win(t, T.quarter, T.soap, .25, .2));
    const [bx, by] = proj(B0.x, B0.y - R0, B0.z);
    label('SPHERE', 300, 1330, 'center', [bx, by], '#ffffff', win(t, T.sphere, T.cube, .25, .25));
    label('CUBE', 300, 1330, 'center', [bx, by + 30], PULL, win(t, T.cube + .1, T.soap, .25, .25)); }
  if (s === 'pair' && pairS) { const S = pairS, x1 = PAIR.x - S.mid, x2 = x1 + S.d, xw = x1 + S.yj + S.sag;
    const [, wy] = proj(x1 + S.yj, PAIR.y + S.a, 0), [wx] = proj(x1 + S.yj, PAIR.y, 0);
    label('FLAT', 540, 330, 'center', [wx, wy], '#ffffff', win(t, T.flat, T.smaller + .2, .2, .25));
    const eq = win(t, T.pushEq, T.smaller, .25, .25), hd = win(t, T.small, T.where, .25, .2);
    // push from each side ~ 1/r (Soap bubble: the smaller one has the higher pressure): the small bubble's arrow is r2/r1 = 1.55 times longer
    const kS = ss(T.small, T.small + .5, t), L1 = mix(.27, ARROW_SMALL, kS), L2 = mix(.27, ARROW_SMALL * S.r1 / S.r2, kS);
    const a1 = Math.max(eq, hd), [ax0, ay] = proj(xw - .05 - L1, PAIR.y, 0), [ax1] = proj(xw - .05, PAIR.y, 0), [bx0] = proj(xw + .05 + L2, PAIR.y, 0), [bx1] = proj(xw + .05, PAIR.y, 0);
    arrow(ax0, ay, ax1, ay, PUSH, a1); arrow(bx0, ay + 4, bx1, ay + 4, PUSH, a1); }
  if (s === 'three-walls') { const pt = (b, r) => proj(TRI_C.x + r * Math.cos(b), FOAM_Y + .06, TRI_C.y + r * Math.sin(b));
    // one small arc inside each corner (gaps at the walls, so they read as three angles, not one ring), and a plated label by each arc
    const aA = win(t, T.angles, T.even, .3, .12);
    if (aA > 0) { g.save(); g.globalAlpha = aA; g.strokeStyle = '#ffe14d'; g.lineWidth = 8; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 10;
      for (let k = 0; k < 3; k++) { const mid = PI / 2 + k * TAU / 3, gap = .22; g.beginPath(); for (let i = 0; i <= 24; i++) { const [x, y] = pt(mid - PI / 3 + gap + (TAU / 3 - 2 * gap) * i / 24, .085); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      g.restore(); }
    for (let k = 0; k < 3; k++) { const [x, y] = pt(PI / 2 + k * TAU / 3, .165); label('120°', x, y + 16, 'center', null, '#ffe14d', win(t, T.deg, T.even, .25, .12)); } }
}
// a point just inside the bubble's visible outline, in screen direction (sx, sy) from its centre (sy > 0 = up)
function rimPoint(sx, sy) {
  const C = cam.position, w = C.clone().sub(B0), d = Math.max(w.length(), R0 * 1.01); w.normalize();
  const right = V(1, 0, 0).applyQuaternion(cam.quaternion), up = V(0, 1, 0).applyQuaternion(cam.quaternion);
  const u = right.multiplyScalar(sx).addScaledVector(up, sy); u.addScaledVector(w, -u.dot(w));
  if (u.lengthSq() < 1e-8) return [B0.x, B0.y, B0.z]; u.normalize();
  const ca = R0 / d, sa = Math.sqrt(Math.max(0, 1 - ca * ca)), p = B0.clone().addScaledVector(w, ca * .97 * R0).addScaledVector(u, sa * .97 * R0);
  return [p.x, p.y, p.z]; }
function netArrows(t, a, k) {   // the pull on face molecules points into the water layer on both faces
  if (a <= 0) return; for (const i of [8, 10, 12]) for (const j of [4, 0]) { const m = molAt(i, j).pos, s = j === 4 ? -1 : 1, [x0, y0] = proj(m.x, m.y, m.z), [x1, y1] = proj(m.x, m.y + s * (.12 + .72 * k), m.z);
    arrow(x0, y0 + (y1 > y0 ? 20 : -20), x1, y1, PULL, a); } }

// ---------------- checks ----------------
const BEATS = [0, T.watching, T.skin1, T.thin, T.wrapped, T.air1, T.its, T.tension, T.water2, T.stand, T.pond, T.zoom, T.inWater, T.molecules, T.tug, T.surface, T.fewer, T.above, T.inward,
  T.whole, T.elastic, T.shrink, T.but, T.inside, T.room, T.pushes, T.so, T.settles, T.least, T.holdAir, T.sphere, T.wrap, T.cube, T.quarter, T.moreSkin, T.soap, T.weakens, T.helps, T.bursting,
  T.then, T.sink, T.notRound, T.when, T.touch, T.pushEq, T.wall1, T.flat, T.smaller, T.bulges, T.bigger, T.small, T.harder, T.where, T.three, T.angles, T.deg, T.even, T.quietly, T.puzzle, T.oneWall,
  END + .4, END + 1.4, DUR];
run({
  duration: DUR, shots: SHOTS, draw3D, overlay,
  events: [[.05, 'shimmer', 'bubble on screen'], [T.thin, 'whoosh', 'close on the skin'], [T.tension, 'shimmer', 'surface tension'], [T.water2, 'whoosh', 'cut to the strider'], [T.pond, 'tick', 'ripple'],
    [T.zoom, 'whoosh', 'dive into the skin'], [T.tug, 'tick', 'molecules tug'], [T.inward, 'thud', 'pulled inward'], [T.whole, 'whoosh', 'back out'], [T.shrink, 'purr', 'skin shrinks'],
    [T.pushes, 'thud', 'air pushes back'], [T.so, 'whoosh', 'cube of air'], [T.sphere, 'chime', 'sphere'], [T.quarter, 'buzz', 'extra skin'], [T.soap, 'whoosh', 'soap arrives'],
    [T.then, 'whoosh', 'into the sink'], [T.touch, 'tick', 'bubbles touch'], [T.bulges, 'purr', 'wall bulges'], [T.where, 'whoosh', 'top view'], [T.deg, 'chime', '120 degrees'],
    [T.even, 'whoosh', 'foam wide'], [T.oneWall, 'rise', 'bubble lifts free']],
  expect: [['SOAPY WATER', T.thin + .6], ['AIR', T.air1 + .5], ['SURFACE TENSION', T.tension + .6], ['AIR', T.above + .6], ['AIR', T.inside + .6], ['SKIN', T.least + .8], ['LEAST', T.least + .6], ['SOAPY WATER', T.its + .3],
    ['SPHERE', T.sphere + .5], ['CUBE', T.cube + .6], ['ABOUT ¼ MORE', T.quarter + .6], ['SOAP', T.soap + 1], ['FLAT', T.flat + .4], ['120°', T.deg + .6]],
  selfCheck: () => {
    const out = [];
    for (let i = 1; i < BEATS.length; i++) if (BEATS[i] - BEATS[i - 1] > 3) out.push(`gap of ${(BEATS[i] - BEATS[i - 1]).toFixed(2)} s after ${BEATS[i - 1].toFixed(2)} s`);
    for (let i = 1; i < BEATS.length; i++) if (BEATS[i] < BEATS[i - 1]) out.push(`beats out of order at ${i}`);
    if (Math.abs(SKIN_RATIO - 6 / 4.84) > .01) out.push(`cube/sphere skin ratio ${SKIN_RATIO.toFixed(3)} is not the Exploratorium 1.24`);
    if (morphK(T.sphereEnd) > .01 || blobA(T.sphereEnd) > 1e-4) out.push('not a sphere by the end of "sphere"');
    if (blobA(T.sphere) < .3 * BLOB_A) out.push('already round before "sphere" is said');
    if (blobA(T.so) > 1e-4) out.push('bubble out of shape at the cut into the cube shot (it must ease in from the sphere)');
    if (blobA(T.settles) < .5 * BLOB_A) out.push('bubble not visibly out of shape on "settles"');
    for (let x = T.so; x < T.cube; x += 1 / 30) if (morphK(x) > 1e-4) { out.push(`cube shown before "cube" at ${x.toFixed(2)} s`); break; }
    if (blobA(T.cube) > 1e-4) out.push('lumpy shape still there when the cube starts');
    const bs = blobAt(BLOB_A, .6); if (!(bs.ratio > 1 && bs.ratio < SKIN_RATIO)) out.push(`wobbly bubble skin ratio ${bs.ratio.toFixed(3)} not between sphere and cube`);
    if (Math.abs(wobble(0)) > 1e-6 || Math.abs(wobble(T.thin)) > .002) out.push('opening wobble breaks the loop or is still running at the cut');
    if (bubbleY(T.even + .05) - R0 - FOAM_Y < .3) out.push('ending bubble too close to the foam');
    if (morphK(T.quarter) < .99) out.push('not a cube on "quarter"');
    { for (let i = 0; i < bDir.length; i++) { const n = bDir[i], s = cubeR[i] * CUBE_SC; blobBuf[3 * i] = n.x * s; blobBuf[3 * i + 1] = n.y * s; blobBuf[3 * i + 2] = n.z * s; }
      const [Sc, Vc] = meshAV(blobBuf); blobKey = ''; if (Math.abs(Vc / V0 - 1) > .002) out.push(`cube holds ${(Vc / V0).toFixed(3)} of the sphere's air`);
      if (!(Sc / S0 > 1.20 && Sc / S0 <= SKIN_RATIO + .005)) out.push(`drawn cube skin ratio ${(Sc / S0).toFixed(3)} far from 1.24`); }
    { const ps2 = pairState(T.harder); if (!(ARROW_SMALL + .05 < ps2.r1 + ps2.yj + ps2.sag)) out.push('small-bubble push arrow sticks out of the small bubble'); }
    if (bubbleY(END_SETTLE) !== B0.y) out.push('ending bubble not back at the opening height');
    if (morphK(T.soap) > .02) out.push('cube not relaxed before soap shot');
    const ps = pairState(T.flat); if (isFinite(ps.R3) || Math.abs(ps.d - R_EQ) > 1e-3) out.push('equal pair wall not flat on "flat"');
    const pu = pairState(T.harder); if (!(pu.R3 > 0 && isFinite(pu.R3)) || Math.abs(pu.R3 - R_SMALL * R_EQ / (R_EQ - R_SMALL)) > 1e-3) out.push('unequal wall radius wrong');
    out.push(...grows('soap molecules settled', soapCount, T.soap, T.then), ...grows('bubble lift height', bubbleY, T.even + .01, DUR));
    return out; },
});
