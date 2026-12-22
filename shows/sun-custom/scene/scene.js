// "The Sun just vanished": custom three.js Short. Every frame is a pure function of t.
// Sets: SUN (surface close up), SPACE (Sun-Earth map, x right, y towards the Sun, z north), COAST (landscape), VENTS (sea).
import { THREE, run, at, end, END, grows, look as look0, cam, V, ss, mix, clamp, curve, rng, mk, tex, envMap, glowSprite, renderer, composer, bloom, proj, label, g, W, H, PI, TAU } from '/starter/stage.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { hgt, houseMap, makeLand } from './land.js';
// an invalid (NaN) pixel would spread to a black frame in the bloom: swap it for its neighbour before the bloom
composer.insertPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;bool bad(vec4 c){float s=c.r+c.g+c.b;return !(s>-1.&&s<1e4);}void main(){vec4 c=texture2D(tDiffuse,vUv);if(bad(c))c=texture2D(tDiffuse,vUv+vec2(3./1080.,0.));if(bad(c))c=vec4(0.,0.,0.,1.);gl_FragColor=max(c,0.);}' }), 1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const DUR = +(END + 2.5).toFixed(2), D2R = PI / 180, log = (a, b, k) => a * (b / a) ** k;
const UP = V(0, 1, 0), look = (p, a, off, fov) => { look0(p, a, off, fov); cam.up.copy(UP); cam.lookAt(a); cam.updateMatrixWorld(); };   // the starter's look() always resets up to y
// ---------- word times ----------
const T = {
  vanish: at('vanished'), day: at('and'), light: at('the last of its light') - .1, pull: at('even') - .1, then: at('then') - .12,
  goes: at('goes'), black: end('black'), moon: at('the moon') - .14, moonOut: at('out'), stars: at('the stars') - .12,
  away: at('and earth has') - .1, sails: at('sails'), cold: at('now the cold') - .1, sets: at('sets'), world: at('most of') - .3, frozen: end('freezing'),
  plants: at('plants') - .1, food: end('food'), sea: at('the oceans') - .1, deep: at('deep'), far: at('far below'), vents: at('hot vents'), energy: at('its energy'), chem: at('chemicals'),
  put: at('now put') - .1, sunBack: at('the sun back'), week: at('in that week'), flown: at('flown'), flownEnd: end('line', 2), lot: at('that sounds'), less: at('less than'), slip: at('slip'), orbit: end('orbit'),
  on: at('light comes on'), later: at('minutes later'), daylight: at('daylight'), back: end('back', 2) };
T.cut = at('moment') - .1; T.ret = T.daylight - .42;           // from space to the ground just before the dark, and just before the light, reaches Earth
// ---------- physics, own arithmetic ----------
// Light crosses 149.6 million km at 299,792 km/s in 499 s = 8.3 min ("eight minutes"). Gravity changes travel at the same speed,
// so ONE front, moving at a steady speed, ends both. front = share of the Sun-Earth distance covered.
const front = t => clamp((t - T.vanish) / (T.goes - T.vanish)), front2 = t => clamp((t - T.on) / (T.daylight - T.on));
const dayAt = t => t < T.put ? 1 - ss(T.goes, T.black, t) : ss(T.daylight, T.daylight + .75, t);
// One week at 30 km/s: 30 x 604,800 = 18.1 million km = 0.121 of the distance to the Sun, along the tangent.
const AU = 149.6, FLOWN = 30 * 604800 / 1e6, dS = FLOWN / AU, FAR = Math.hypot(1, dS);      // FAR = 1.0073: 0.7 % further
// New orbit (units AU, GM = 1, circular speed 1): Sun at (0,0), Earth at P = (dS,-1), velocity (1,0), so angular momentum L = x*vy - y*vx = 1.
// Eccentricity vector e = v x L - P/|P| = (0,-1) - P/|P|. r(a) = L^2 / (1 + e.cos). The Sun is a focus by construction.
const PX = dS, PY = -1, EX = -PX / FAR, EY = -1 - PY / FAR, ECC = Math.hypot(EX, EY), EW = Math.atan2(EY, EX);
const A0 = Math.atan2(PY, PX), newOrbit = a => { const r = 1 / (1 + ECC * Math.cos(a - EW)); return [r * Math.cos(a), r * Math.sin(a)]; };
// Moon: Sun at azimuth -90, height 30 deg; Moon at azimuth 4, height 17: 85 deg apart, a half Moon with its lit side to the Sun.
// Its last light comes 1.28 s x (1 - cos 85) = 1.2 s after the sky goes dark: about the gap between the two sentences.
const dirAE = (az, el) => V(Math.sin(az * D2R) * Math.cos(el * D2R), Math.sin(el * D2R), -Math.cos(az * D2R) * Math.cos(el * D2R));
const SUND = dirAE(-90, 30), MOOND = dirAE(4, 17), moonDelay = 1.28 * (1 - SUND.dot(MOOND));
const frost = curve2([[T.sets, 0], [T.world, .8], [T.frozen, 1]]), globeFrost = curve2([[at('fast'), 0], [T.frozen - .1, 1]]), droop = curve2([[at('plants'), 0], [at('food') + .12, 1]]);
const flownDays = curve2([[T.goes, 0], [T.away, .6], [T.cold, 7]]);                          // days of straight flight in the chase shot
const pathDraw = curve2([[T.flown, 0], [T.flownEnd, 1]]), orbitDraw = curve2([[T.slip, 0], [T.orbit + .15, 1]]);
function curve2(K) { return t => curve(K, t); }
// ---------- GLSL ----------
const NOISE = `
float sq(float a){return a*a;}
float pw(float a,float b){return pow(max(a,1e-7),b);}
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s/.97;}
vec2 cell(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 o=vec3(x,y,z);vec3 r=o+h33(i+o)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}
`;
const VS = 'varying vec3 vP,vN,vW;varying vec2 vUv;void main(){vP=position;vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const VARY = 'varying vec3 vP,vN,vW;varying vec2 vUv;';
// pow() of a negative number is undefined on the graphics card: squares use sq(), every other power is clamped at zero
const safe = s => s.replace(/(?<![\w])pow\(/g, 'pw(').replace('return pw(max(a,1e-7),b)', 'return pow(max(a,1e-7),b)');
const shader = (uniforms, frag, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: safe(NOISE + VARY + frag), ...o });
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
// ---------- stars and Milky Way ----------
const R = rng(11), GAL = V(.8, .56, .2).normalize();
function makeStars(rad, n = 7000) {
  const p = [], s = [], c = [];
  while (p.length < n * 3) { const v = V(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); if (v.length() > 1 || v.length() < .1) continue; v.normalize();
    if (R() > .35 + .65 * Math.exp(-((v.dot(GAL) / .25) ** 2))) continue;
    v.multiplyScalar(rad); p.push(v.x, v.y, v.z); s.push(3.2 + 9 * R() ** 7); const k = R(); c.push(.75 + .25 * k, .85, 1.05 - .3 * k); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('s', new THREE.Float32BufferAttribute(s, 1)); geo.setAttribute('c', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({ ...add, uniforms: { uA: { value: 1 }, uT: { value: 0 } },
    vertexShader: 'attribute float s;attribute vec3 c;uniform float uT;varying vec3 vC;void main(){vC=c*(.35+.12*s)*(1.+.25*sin(uT*5.+position.x*3.7+s*9.));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=s;}',
    fragmentShader: 'uniform float uA;varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*uA*1.5*exp(-d*d*3.5)*step(d,1.),1.);}' }));
  m.frustumCulled = false; return m; }
const MILKY = `vec3 milky(vec3 d){float b=dot(d,vec3(${GAL.x.toFixed(4)},${GAL.y.toFixed(4)},${GAL.z.toFixed(4)}));float n=fbm(d*5.),m=fbm(d*11.+3.);float band=exp(-b*b*14.)*(.45+.9*n)*(1.-.8*smoothstep(.45,.7,m)*exp(-b*b*70.));return vec3(.075,.080,.115)*band+vec3(.05,.03,.02)*exp(-b*b*60.)*n;}`;
const milkyU = { value: 1.3 };
function spaceBack(rad) { const grp = new THREE.Group();
  grp.sky = { value: 0 };                                       // 1 = blue daytime sky round the Sun, for the closing zoom
  const m = mesh(new THREE.SphereGeometry(rad, 48, 32), shader({ uM: milkyU, uS: grp.sky }, MILKY + 'uniform float uM,uS;void main(){vec3 d=normalize(vP);vec3 c=vec3(.013,.019,.036)+milky(d)*uM+vec3(.012,.006,.02)*fbm(d*3.);float s=max(-normalize(vW-cameraPosition).z,0.);vec3 b=vec3(.162,.302,.617)+vec3(1.,.82,.55)*(.05*pow(s,6.)+.55*pow(s,90.));gl_FragColor=vec4(mix(c,b,uS),1.);}', { side: THREE.BackSide, depthWrite: false }), grp); m.renderOrder = -2;
  const s = makeStars(rad * .97); grp.add(s); grp.stars = s; return grp; }
// ---------- SUN ----------
const sunU = () => ({ uT: { value: 0 }, uB: { value: 1 }, uM: { value: 1e3 } });   // uM: how far the rays have got, in Sun radii
const sunMat = u => shader(u, `uniform float uT,uB;void main(){vec3 p=normalize(vP);float mu=clamp(dot(normalize(vN),normalize(cameraPosition-vW)),0.,1.);
 vec3 w=p+.05*vec3(vn(p*5.+uT*.12),vn(p*5.+9.-uT*.1),vn(p*5.+17.));
 w+=.012*vec3(vn(p*34.+uT*.3),vn(p*34.+7.),vn(p*34.+13.-uT*.3));vec2 c=cell(w*46.+vec3(0,uT*.3,0));float gr=smoothstep(-.05,.62,c.y-c.x);float sg=fbm(w*11.+uT*.08);
 float lo=fbm(w*3.2+vec3(uT*.03,0,0)),act=smoothstep(.52,.74,lo),rid=1.-abs(2.*fbm(w*4.5+4.+uT*.02)-1.);
 float heat=.20+.30*gr+.36*sg+.75*act*(.45+.55*gr)-.34*smoothstep(.95,1.,rid)*smoothstep(.45,.6,fbm(w*2.1+9.))*(1.-act);
 vec3 S[4];S[0]=normalize(vec3(-.34,.30,.89));S[1]=normalize(vec3(-.22,.27,.94));S[2]=normalize(vec3(.36,-.18,.91));S[3]=normalize(vec3(.10,.52,.85));
 for(int i=0;i<4;i++){float r=(i==0?.075:i==2?.06:.036);float d=distance(p,S[i])+.018*(fbm(p*30.)-.5)+.006*sin(atan(p.y-S[i].y,p.x-S[i].x)*22.);heat+=.3*exp(-sq(d/(r*2.6)))*(.4+gr);heat*=mix(.42,1.,smoothstep(r*.75,r*1.05,d));heat*=mix(.18,1.,smoothstep(r*.32,r*.5,d));}
 vec3 col=mix(vec3(.10,.008,.0),vec3(.95,.20,.012),smoothstep(0.,.5,heat));col=mix(col,vec3(1.35,.60,.09),smoothstep(.42,.85,heat));col=mix(col,vec3(2.0,1.45,.62),smoothstep(.85,1.5,heat));
 col*=.38+.75*pow(mu,.55);col+=vec3(1.1,.28,.03)*pow(1.-mu,5.)*.9;
 gl_FragColor=vec4(col*uB,1.);}`);
const coronaMat = u => shader(u, `uniform float uT,uB,uM;void main(){vec2 q=vP.xy;float r=length(q);if(r<.9)discard;vec3 d=vec3(q/r,0.);
 float st=fbm(vec3(d.xy*5.,r*.5-uT*.05)),fine=fbm(vec3(d.xy*22.,r*1.3-uT*.12));float x=max(r-1.,0.);
 vec3 col=vec3(1.,.50,.16)*(exp(-x*2.6)*(.12+.85*st*st)+exp(-x*9.)*.55)*(.55+.7*fine);
 float lobe=smoothstep(.50,.72,fbm(vec3(d.xy*3.1+2.,uT*.015)));float curl=fbm(vec3(d.xy*13.+vec2(x*7.,-x*5.),x*13.-uT*.25));
 col+=vec3(1.9,.34,.05)*lobe*smoothstep(.42,.62,curl)*exp(-x*13.)*2.;col+=vec3(1.5,.45,.1)*exp(-x*60.);
 col*=smoothstep(.95,1.12,r)*uB*smoothstep(uM,uM*.96,r);
 gl_FragColor=vec4(col*smoothstep(8.,5.,r),1.);}`, add);
const SUN = new THREE.Scene(); SUN.add(spaceBack(300));
const suU = sunU(), sunAll = new THREE.Group(); SUN.add(sunAll);
const sunBall = mesh(new THREE.SphereGeometry(1, 160, 100), sunMat(suU), sunAll); mesh(new THREE.PlaneGeometry(16, 16), coronaMat(suU), sunAll);
const PR0 = 655;                                     // pixel radius of the Sun in the first and last frame
const sunDist = pr => 1 / Math.sin(Math.atan(pr / 960 * Math.tan(15 * D2R)));
function drawSun(t, pr = PR0, sky = 0) { const u = t > DUR / 2 ? t - DUR : t, bg = SUN.children[0];   // closing Sun runs up to exactly the state at 0
  const k = clamp((u - T.vanish) / .36), s = 1 - k * k * (2.2 - 1.2 * k);                      // on "vanished" the whole Sun, glow included, collapses to nothing: only stars stay
  suU.uT.value = u; suU.uB.value = mix(1 + 1.6 * k, 1.7, sky); sunAll.visible = s > .004; sunAll.scale.setScalar(Math.max(s, .001));
  sunBall.rotation.y = u * .02; bg.rotation.y = .4 + u * .01; bg.sky.value = sky; bg.stars.material.uniforms.uA.value = 1 - sky; bloom.strength = .32; milkyU.value = .8;
  UP.set(0, 1, 0); cam.near = .1; cam.far = 900; look(V(0, 0, sunDist(pr) - .28 * Math.sin(clamp(u / T.vanish) * PI)), V(0, 0, 0)); if (pr < PR0) bg.position.copy(cam.position); else bg.position.set(0, 0, 0); return SUN; }
// ---------- EARTH ----------
// Coast outlines: my own coarse longitude, latitude points of the real continents, broken up with noise in the shader.
const LAND = `-17,15,-16,21,-10,29,-6,35,3,37,10,37,11,34,20,31,25,32,32,31,34,27,37,21,39,16,43,12,51,12,48,5,41,-2,39,-7,40,-15,35,-20,35,-24,32,-28,27,-34,19,-35,17,-30,12,-18,13,-10,9,-2,9,4,4,6,-4,5,-9,5,-13,9
49,-12,50,-16,47,-25,44,-24,44,-17
-9,37,-9,43,-2,43,-1,46,-5,48,2,51,8,54,8,57,11,56,10,54,19,54,22,57,24,59,30,60,22,60,21,63,25,65,22,66,17,62,18,60,16,57,13,55,11,59,6,58,5,62,13,68,20,70,30,70,41,67,38,64,44,66,54,69,68,69,73,72,80,73,104,78,113,74,130,71,140,73,160,70,180,69,180,65,170,60,163,60,163,56,157,51,156,57,162,61,155,59,142,59,135,55,141,53,140,48,135,43,130,42,129,35,126,35,125,39,121,40,118,38,122,37,119,35,122,31,120,27,114,22,108,21,106,18,109,12,105,9,102,13,100,13,103,2,101,3,98,10,98,16,94,16,91,22,87,21,80,15,80,10,77,8,73,17,72,21,67,25,57,26,56,27,50,30,48,30,51,25,56,25,56,24,60,22,52,15,43,13,39,21,35,28,34,31,36,36,30,36,27,37,27,40,30,41,41,41,37,46,31,46,28,42,24,40,23,37,20,40,19,42,13,45,12,44,18,40,16,38,12,42,8,44,3,43,0,40,0,38,-2,37
-5,50,1,51,0,53,-2,56,-3,58,-6,58,-4,54,-5,52
-10,52,-6,52,-6,55,-9,54
-24,65,-19,63.5,-14,65,-18,66.5
130,32,136,34,141,36,142,40,145,43,141,45,140,41,136,36,131,34
95,5,104,-3,105,-6,100,-1
109,1,117,7,119,4,116,-4,110,-3
105,-6.5,115,-8,114,-9,106,-7.8
119,0,125,1,121,-1,123,-5,120,-5
131,-1,141,-3,148,-6,150,-10,143,-9,138,-8,133,-4
120,18,122,18,126,7,122,7
80,9,82,7,80.5,6
114,-22,122,-18,126,-14,131,-12,136,-12,136,-15,140,-17.5,142,-11,146,-19,153,-26,153,-31,150,-37,144,-38,138,-35,135,-34,130,-32,124,-33,116,-35,115,-32
145,-41,148,-41,147,-43
173,-35,178,-38,175,-41,170,-46,167,-46,172,-41,174,-39
-168,66,-156,71,-141,70,-128,70,-115,68,-95,68,-94,72,-88,68,-82,68,-86,66,-94,60,-92,57,-82,55,-80,51,-79,54,-77,57,-78,62,-70,61,-65,59,-62,57,-56,52,-60,50,-66,50,-65,48,-61,46,-66,44,-70,43,-74,40,-76,35,-81,31,-80,26,-82,28,-84,30,-90,29,-97,27,-97,22,-94,18,-90,21,-87,21,-88,16,-83,15,-83,10,-78,9,-80,7,-85,10,-92,14,-97,16,-105,20,-109,26,-113,31,-110,23,-115,29,-118,34,-124,40,-124,48,-131,54,-140,60,-150,60,-158,56,-164,55,-158,59,-165,62
-78,8,-72,12,-62,10,-52,5,-50,0,-44,-3,-35,-6,-39,-14,-41,-22,-48,-26,-54,-34,-58,-35,-57,-38,-62,-39,-65,-43,-68,-50,-69,-55,-74,-52,-75,-45,-73,-37,-71,-28,-70,-18,-76,-14,-81,-5,-80,1,-77,4
-73,78,-60,82,-30,83,-20,80,-20,73,-25,70,-40,65,-44,60,-51,64,-54,70,-60,75
-85,73,-75,72,-62,66,-66,62,-73,65,-78,70
-90,77,-75,83,-62,82,-78,76
-117,73,-105,73,-102,69,-115,69
-84,22,-75,20,-77,21
-180,-78,-150,-76,-110,-73,-70,-72,-60,-64,-58,-68,-60,-75,-30,-76,0,-70,50,-67,100,-66,140,-67,170,-72,180,-78,180,-90,-180,-90`.split('\n').map(l => l.split(',').map(Number));
// lon, lat, size of large cities and crowded regions
const CITY = [[0, 51.5, 3], [2.3, 48.9, 3], [4.5, 52, 3], [7, 51.4, 4], [13.4, 52.5, 2], [9, 45.5, 3], [12.5, 41.9, 2], [-3.7, 40.4, 2.5], [2.1, 41.4, 2], [21, 52.2, 2], [37.6, 55.7, 4], [30.3, 59.9, 2], [29, 41, 3], [31.2, 30, 4], [31, 27, 1.5], [32.6, 25.6, 1.5], [35, 32, 2], [44.4, 33.3, 2], [51.4, 35.7, 2.5], [46.7, 24.7, 2], [55.3, 25.2, 2], [3.4, 6.5, 3], [-4, 5.3, 1.5], [36.8, -1.3, 1.5], [28, -26.2, 3], [18.4, -33.9, 1.7], [31, -29.8, 1.5], [15.3, -4.3, 1.5], [13.2, -8.8, 1.3], [38.7, 9, 1.3], [32.5, 15.6, 1.5], [-7.6, 33.6, 1.6], [3, 36.7, 1.6], [67, 24.9, 3], [74.3, 31.5, 3], [77.2, 28.6, 4], [72.9, 19, 3], [77.6, 13, 2.5], [80.2, 13, 2.2], [88.4, 22.6, 3], [90.4, 23.8, 3], [100.5, 13.7, 3], [106.7, 10.8, 2.3], [106.8, -6.3, 3], [103.8, 1.4, 2], [121, 14.6, 2.6], [113.8, 22.9, 4], [121.4, 31.2, 4], [116.4, 39.9, 4], [114, 34, 3], [126.9, 37.5, 3], [139.7, 35.7, 4], [135.5, 34.7, 3], [151.2, -33.9, 2], [145, -37.8, 2], [-74, 40.7, 4], [-77, 38.9, 3], [-71, 42.3, 2.4], [-79.4, 43.7, 2.5], [-87.6, 41.9, 3.5], [-84.4, 33.7, 2.6], [-80.2, 25.8, 2.6], [-95.4, 29.8, 3], [-96.8, 32.8, 3], [-118.2, 34, 3.6], [-122.3, 37.8, 2.8], [-99.1, 19.4, 3.5], [-74.1, 4.7, 2.2], [-46.6, -23.5, 3.6], [-43.2, -22.9, 2.6], [-58.4, -34.6, 3], [-77, -12, 2.2], [-70.7, -33.4, 2]];
const EW_ = 4096, EH_ = 2048, exy = (lo, la) => [(lo + 180) / 360 * EW_, (90 - la) / 180 * EH_];
const landTex = (() => { const c = mk(EW_, EH_), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, EW_, EH_); x.filter = 'blur(13px)'; x.fillStyle = '#f00';
  for (const L of LAND) { x.beginPath(); for (let i = 0; i < L.length; i += 2) x.lineTo(...exy(L[i], L[i + 1])); x.fill(); }
  x.fillStyle = '#000'; x.beginPath(); x.ellipse(...exy(51, 42), 34, 62, 0, 0, TAU); x.fill();
  x.globalCompositeOperation = 'lighter'; x.filter = 'none'; const r = rng(5);
  const dot = (lo, la, s, a) => { const [u, v] = exy(lo, la), q = x.createRadialGradient(u, v, 0, u, v, s); q.addColorStop(0, `rgba(0,255,0,${a})`); q.addColorStop(1, 'rgba(0,255,0,0)'); x.fillStyle = q; x.fillRect(u - s, v - s, 2 * s, 2 * s); };
  for (const [lo, la, s] of CITY) { dot(lo, la, s * 5.5, .95); for (let i = 0; i < s * 32; i++) { const a = r() * TAU, d = r() ** 1.6 * s * 2.7; dot(lo + Math.cos(a) * d, la + Math.sin(a) * d * .7, 2.5 + 5 * r(), .35 + .5 * r()); } }
  const X = tex(c, false); X.anisotropy = 8; X.wrapS = THREE.RepeatWrapping; return X; })();
const eU = { uTex: { value: landTex }, uSun: { value: V(0, 1, 0) }, uL: { value: 1 }, uF: { value: 0 }, uT: { value: 0 }, uC: { value: 1 }, uAmb: { value: 1 } };
const earthMat = shader(eU, `uniform sampler2D uTex;uniform vec3 uSun;uniform float uL,uF,uT,uC,uAmb;void main(){vec3 p=normalize(vP),N=normalize(vN),E=normalize(cameraPosition-vW);vec4 tx=texture2D(uTex,vUv);
 float n1=fbm(p*7.),n2=fbm(p*24.+3.),n3=fbm(p*70.);float raw=tx.r+(n2-.5)*.42+(n3-.5)*.22;float land=smoothstep(.47,.53,raw);float la=abs(asin(clamp(p.y,-1.,1.)))*57.3;
 float dry=smoothstep(10.,18.,la+(n1-.5)*16.)*(1.-smoothstep(29.,40.,la+(n1-.5)*22.));
 vec3 veg=mix(vec3(.030,.085,.018),vec3(.10,.15,.04),n2);veg=mix(veg,vec3(.17,.16,.09),smoothstep(50.,66.,la+n1*8.));
 vec3 lc=mix(veg,mix(vec3(.44,.28,.13),vec3(.62,.45,.25),n2),dry);lc=mix(lc,vec3(.20,.14,.09),smoothstep(.56,.75,n1)*.6);lc*=.72+.6*n3;
 float ice=smoothstep(66.,73.,la+(n1-.5)*14.+land*2.);lc=mix(lc,vec3(.82,.88,.94),ice);
 vec3 sea=mix(vec3(.006,.030,.085),vec3(.015,.13,.19),smoothstep(.12,.48,raw));sea=mix(sea,vec3(.75,.84,.9),smoothstep(76.,81.,la+(n1-.5)*12.));
 float fr=smoothstep(0.,.22,uF*1.75-(1.-la/90.)*.85-n2*.62)*uF;vec3 fc=vec3(.62,.76,.92)*(.72+.5*n3);lc=mix(lc,fc,fr*.94);sea=mix(sea,fc*.8,fr*smoothstep(.30,.46,raw)*.8);
 vec3 al=mix(sea,lc,land);
 vec3 q=p*2.6+vec3(uT*.006,0.,0.);q+=.7*vec3(fbm(q*1.6+1.),fbm(q*1.6+5.),fbm(q*1.6+9.));float cl=smoothstep(.50,.78,fbm(q*vec3(1.,1.9,1.)*1.5)+.10*(n2-.5))*.92;
 al=mix(al,vec3(.86,.89,.93),cl);
 float nl=dot(N,uSun);float d=smoothstep(-.06,.12,nl)*max(nl+.06,0.)*uL;float rim=1.-max(dot(N,E),0.);
 vec3 col=al*d*vec3(2.5,2.4,2.25);col+=vec3(.9,.8,.6)*pow(max(dot(reflect(-uSun,N),E),0.),45.)*(1.-land)*(1.-cl)*uL*.7;
 col+=vec3(.13,.34,.85)*pow(rim,2.6)*smoothstep(-.15,.5,nl)*1.5*uL;
 float dark=1.-smoothstep(-.12,.10,nl)*uL;vec3 L2=normalize(vec3(.5,.3,.8));
 col+=(al*vec3(.10,.145,.23)+vec3(.004,.007,.013))*(.45+.75*max(dot(N,L2),0.))*uAmb*dark;col+=vec3(.03,.085,.13)*pow(rim,3.2)*uAmb*dark;
 float ct=tx.g*(.35+1.3*smoothstep(.35,.7,vn(p*190.)))*land;col+=vec3(1.9,1.05,.36)*ct*ct*1.5*dark*(1.-cl*.75)*uC;
 gl_FragColor=vec4(col,1.);}`);
const airMat = shader(eU, `uniform vec3 uSun;uniform float uL,uAmb;void main(){vec3 N=normalize(vN),E=normalize(cameraPosition-vW);float r=max(-dot(N,E),0.);float nl=dot(N,uSun);
 gl_FragColor=vec4((vec3(.16,.42,1.)*smoothstep(-.25,.5,nl)*uL*1.7+vec3(.03,.10,.13)*uAmb)*pow(r*2.6,2.4),1.);}`, { ...add, side: THREE.BackSide });
const moonFn = `
float crater(vec3 p,float s,float dens){vec3 q=p*s,i=floor(q),f=fract(q);float h=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 o=vec3(x,y,z),r=h33(i+o);if(h31(i+o+5.)>dens)continue;float R=.16+.30*r.x*r.y;float d=length(o+.2+.6*r-f)/R;h+=R*(-(1.-smoothstep(0.,.95,d))+.55*exp(-sq((d-1.)/.17)));}return h/s;}
float mh(vec3 p){return crater(p,3.2,.45)*.75+crater(p,7.,.6)+crater(p,16.,.65)+crater(p,36.,.7)+.006*fbm(p*20.);}
vec3 moonCol(vec3 p,vec3 L){float e=.006;vec3 a=normalize(cross(p,vec3(.3,1.,.2))),b=cross(p,a);float h=mh(p);vec3 n=normalize(p-(a*(mh(normalize(p+a*e))-h)+b*(mh(normalize(p+b*e))-h))/e*.9);
 float mar=smoothstep(.47,.60,fbm(p*1.7+vec3(2.3,.4,1.1)));vec3 al=mix(vec3(.62,.60,.57),vec3(.24,.245,.26),mar)*(.8+.4*fbm(p*9.));return al*smoothstep(-.02,.06,dot(p,L))*max(dot(n,L),0.);}`;
const mU = { uSun: { value: V(0, 1, 0) }, uL: { value: 1 }, uFi: { value: .55 } };   // uFi: starlight on the Moon
const moonMat = shader(mU, moonFn + 'uniform vec3 uSun;uniform float uL,uFi;void main(){vec3 N=normalize(vN);gl_FragColor=vec4(moonCol(N,uSun)*1.8*uL+moonCol(N,normalize(vec3(.3,-.3,.9)))*vec3(.16,.21,.31)*uFi*(1.-uL)+vec3(.018,.023,.036),1.);}');
function makeEarth(parent) { const pos = new THREE.Group(), tilt = new THREE.Group(), geo = new THREE.SphereGeometry(1, 128, 80); parent.add(pos); pos.add(tilt);
  tilt.rotation.set(PI / 2 - 23.4 * D2R, 0, 0); const ball = mesh(geo, earthMat, tilt); mesh(geo, airMat, pos).scale.setScalar(1.075); pos.ball = ball; pos.tilt = tilt; return pos; }
// ---------- SPACE ----------
const RO = 40, SPACE = new THREE.Scene(); SPACE.add(spaceBack(600)); const earth = makeEarth(SPACE), moon = mesh(new THREE.SphereGeometry(1, 48, 32), moonMat, SPACE);
// At Earth's scale the end of the sunlight is practically flat (its curve has a radius of 150 million km), so it is drawn nearly straight: sag = how far
// it lags behind w units to the side.
const sag = (w, r) => .3 * w * w / (2 * Math.max(r, 10));
const RAY = 900, rays = (() => { const p = new Float32Array(RAY * 6), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); const c = new Float32Array(RAY * 6); for (let i = 0; i < RAY; i++) c.set([.05, .02, 0, 1.3, .75, .28], i * 6); geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const r = rng(77), dat = Array.from({ length: RAY }, () => [(r() - .5) * 38, (r() - .5) * 22, r() * 46, .5 + 1.3 * r()]);
  const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, ...add })); m.frustumCulled = false; SPACE.add(m);
  m.set = (R0, ux, uy) => { dat.forEach(([w, z, o, l], i) => { let a = R0 - sag(w, R0) + o + .15, b = a + l; if (b > RO - 1 && Math.hypot(w, z) < RE) b = a = -90;   // no light in Earth's shadow
    p.set([ux * a - uy * w, uy * a + ux * w, z, ux * b - uy * w, uy * b + ux * w, z], i * 6); }); geo.attributes.position.needsUpdate = true; }; return m; })();
// The dent the Sun makes: height -k/r outside the front, flat inside it. Zero is the height at Earth's distance.
const RE = 4.6, DENT = 4.6, shU2 = { uO: { value: 1 }, uR: { value: 0 }, uG: { value: 0 }, uU: { value: new THREE.Vector2(0, -1) } };
const sheet = mesh(new THREE.RingGeometry(.4, RO * 1.55, 220, 170), new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: shU2,
  vertexShader: `uniform float uR;uniform vec2 uU;varying vec2 q;void main(){q=position.xy;float r=length(q),w=q.y*uU.x-q.x*uU.y,e=dot(q,uU)+.3*w*w/(2.*max(uR,10.))-uR;float dent=-${(DENT * RO).toFixed(1)}/sqrt(r*r+16.)*smoothstep(-.5,2.2,e)+${DENT.toFixed(1)};gl_Position=projectionMatrix*modelViewMatrix*vec4(q,dent-2.4,1.);}`,
  // ahead of the edge: sunlight still streaming to Earth (gold) over the dent; behind it: nothing, a dark flat grid. All the glow is on the lit side.
  fragmentShader: NOISE + `uniform float uR,uG,uO;uniform vec2 uU;varying vec2 q;float ln(float v,float w){float f=abs(fract(v-.5)-.5)/max(fwidth(v),1e-5);return 1.-smoothstep(w,w+1.2,f);}void main(){float r=max(length(q),1e-3),w=q.y*uU.x-q.x*uU.y,e=dot(q,uU)+.3*w*w/(2.*max(uR,10.))-uR;float gl=max(ln(q.x/2.5,1.1),ln(q.y/2.5,1.1)),lit=smoothstep(-.06,.06,e);
   float st=vn(vec3(w*1.7,e*.16,3.))*.6+vn(vec3(w*4.6,e*.35,9.))*.4;vec3 c=(mix(vec3(.035,.055,.10),vec3(.10,.62,.95)*(.6+6./r),lit)*gl+vec3(.75,.85,1.)*(1.-smoothstep(.10,.22,abs(r-${RO}.)))*.5*uO)*uG;
   c+=lit*(vec3(.62,.36,.11)*(.25+1.1*st*st)*mix(1.,.55,uG)*(.55+.45*exp(-max(e,-1.)*.12))+vec3(2.4,1.5,.6)*exp(-max(e,-1.)*2.6)+vec3(.7,.36,.10)*exp(-max(e,-1.)*.55));gl_FragColor=vec4(c*smoothstep(${(RO * 1.5).toFixed(1)},${(RO * 1.1).toFixed(1)},r),1.);}` }), SPACE); sheet.frustumCulled = false;
const mapU = sunU(), rayU = { ...sunU(), uT: mapU.uT }, mapSun = new THREE.Group(); SPACE.add(mapSun);   // rayU: the rays wait for "the light comes on"
mapSun.ball = mesh(new THREE.SphereGeometry(1, 64, 48), sunMat(mapU), mapSun); mesh(new THREE.PlaneGeometry(12, 12), coronaMat(rayU), mapSun);
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffb050', ...add })); sunGlow.scale.setScalar(9); mapSun.add(sunGlow);
let eR = 1; const eP = V();
function space(t, { pos, r, lit, spin, moonA = .9, moonD = 2.5, fr = 0, amb = 1.3, stars = 1, moonF = .55 }) { SPACE.background = null; mU.uFi.value = moonF; sheet.position.z = 0; shU2.uO.value = 1; eP.copy(pos); eR = r; earth.position.copy(pos); earth.scale.setScalar(r); earth.ball.rotation.y = spin; eU.uL.value = lit; eU.uF.value = fr; eU.uT.value = t; eU.uAmb.value = amb; eU.uSun.value.copy(pos).negate().normalize();
  eU.uC.value = 1; const bg = SPACE.children[0]; bg.scale.setScalar(1); bg.position.set(0, 0, 0); UP.set(0, 1, 0);
  moon.position.set(pos.x + Math.cos(moonA) * r * moonD, pos.y + Math.sin(moonA) * r * moonD, pos.z + r * .25); moon.scale.setScalar(r * .273); mU.uSun.value.copy(eU.uSun.value); mU.uL.value = lit; moon.visible = true;
  rays.visible = sheet.visible = mapSun.visible = false; SPACE.children[0].stars.material.uniforms.uA.value = stars; bloom.strength = .35; milkyU.value = .7; cam.near = .1; cam.far = 1500; return SPACE; }
const earthAng = t => -PI / 2 + .05 * (t - T.goes);                                     // still circling until the front arrives
// The last light seen from the side: the Sun was above the frame, Earth is lit below, the trailing edge of the light runs down to it.
// Earth is drawn large, so the edge is drawn to reach its sunward side, not its centre, when front = 1.
const edgeR = t => front(t) * (RO - RE);
function drawFront(t) { const a = earthAng(t), ux = Math.cos(a), uy = Math.sin(a), p = V(ux * RO, uy * RO, 0), k = ss(T.pull, T.pull + 1.1, t);
  space(t, { pos: p, r: RE, lit: 1, spin: 2.2 + .12 * t, moonA: a + 1.5 * PI - .12, moonD: 1.95 }); rays.visible = sheet.visible = true; rays.set(edgeR(t), ux, uy); shU2.uG.value = k; shU2.uR.value = edgeR(t); shU2.uU.value.set(ux, uy);
  const up = V(-ux, -uy, 0), side = V(up.y, -up.x, 0), dir = V().addScaledVector(side, .42).addScaledVector(up, mix(.30, .12, k)).add(V(0, 0, .86)).normalize(), tgt = p.clone().addScaledVector(up, 10);
  UP.copy(up); look(tgt.clone().addScaledVector(dir, 84 - .7 * (t - T.light)), tgt, 175, 32); return SPACE; }
const chaseP = t => V(flownDays(t) / 7 * dS * RO, -RO, 0);
// One move: the whole old orbit from above, its middle empty; then down behind Earth, looking along its travel, where the old orbit bends away
// to the left (towards the Sun's old place) while Earth goes straight on. The grid is the sheet of the pull shot, now flat. e runs steadily, k eases.
const swoop = t => ss(at('to'), at('thirty') + .1, t);
function drawAway(t) { const p = chaseP(t), k = swoop(t), e = clamp((t - T.away) / (T.cold - T.away)), D = log(240, 3.7, k) * (1 - .05 * e), r = log(5.2, .155, k), ph = mix(80, 13, k) * D2R, fov = mix(40, 50, k);
  space(t, { pos: p, r, lit: 0, spin: 4.3 + .1 * t, moonA: -.75, moonD: mix(1.9, 2.5, k), moonF: 1.1, amb: 4 }); eU.uC.value = 1; sheet.visible = true; sheet.position.z = 2.4 - DENT; shU2.uR.value = 1e3; shU2.uU.value.set(0, -1); shU2.uG.value = mix(1.3, 2.6, k); shU2.uO.value = 0;
  const f = V(Math.cos(ph), 0, -Math.sin(ph)); UP.set(Math.sin(ph), 0, Math.cos(ph)); const c = p.clone().addScaledVector(V(0, 1, 0), D * mix(.165, .0, k)).addScaledVector(UP, D * mix(.02, .10, k)); look(c.clone().addScaledVector(f, -D), c, 175, fov); return SPACE; }
function drawGlobe(t) { const k = ss(T.world - .2, T.plants + .2, t); space(t, { pos: V(dS * RO, -RO, 0), r: 1, lit: 0, spin: 3.0 + .22 * (t - T.world), moonA: 2.2, fr: globeFrost(t), amb: 3.1 });
  const p = eP; UP.set(0, 0, 1); const a = -2.25; look(p.clone().add(V(Math.cos(a), Math.sin(a), .28).multiplyScalar(mix(9.6, 8.6, k))), p, 175, 24); return SPACE; }
// The orbit, straight from above so every angle and distance between centres is true. Two views, one pull-back on "slip":
// close (huge Sun above, big Earth below: the week is 7 degrees wide) and whole (both orbits). Sun and Earth themselves are drawn large.
const SUNR = .45, ZB = [T.slip - .75, T.slip + .35], zb = t => ss(...ZB, t), mapPx = t => log(1800, 380, zb(t)), earthPx = t => mix(95, 78, zb(t));
// a year on the new orbit, equal areas in equal times: share of the year -> angle
const YEAR = (() => { const a = [0]; for (let i = 0; i < 720; i++) { const [x, y] = newOrbit(A0 + (i + .5) / 720 * TAU); a.push(a[i] + x * x + y * y); } return a.map(v => v / a[720]); })();
const orbA = k => { let i = 1; while (i < 720 && YEAR[i] < k) i++; return A0 + TAU * (i - 1 + clamp((k - YEAR[i - 1]) / (YEAR[i] - YEAR[i - 1]))) / 720; };
const sail = curve2([[T.put - .4, .35], [end('days'), 1]]);                                    // Earth is still sailing until "seven days"
// The returning light: front2 rescaled so that the ring touches the large Earth as the picture cuts to the ground. Radius in old orbit radii.
const ringF = t => clamp(front2(t) / front2(T.ret - .12)), ringR = t => mix(SUNR, 1 - earthPx(t) / mapPx(t), ringF(t));
const mapEarth = t => { const o = orbitDraw(t); return o > 0 ? newOrbit(orbA(o)) : [PX * sail(t), PY]; };
function drawMap(t) { const k = zb(t), px = mapPx(t), sx = mix(330, 480, k), sy = mix(-590, 760, k), d = 960 / px * RO / Math.tan(7 * D2R), [ex, ey] = mapEarth(t), on = ss(T.sunBack - .05, end('back'), t), lum = ss(T.on, T.on + .4, t), flare = lum * (1 + .9 * (1 - ss(T.on + .3, T.on + 1.3, t)));
  space(t, { pos: V(ex * RO, ey * RO, 0), r: earthPx(t) / px * RO, lit: ss(T.ret - .12, T.ret + .1, t), spin: 3.4 + .35 * (t - T.put), amb: 3, moonF: 1.5, moonA: mix(-.5, -1.35, k) + .02 * (t - T.put), moonD: mix(1.75, 1.6, k) }); eU.uC.value = 1;
  rayU.uB.value = 1.7 * flare; rayU.uM.value = Math.max(.01, ringR(t) / SUNR); sunGlow.scale.setScalar(Math.min(9, 2 * ringR(t) / SUNR)); mapSun.visible = on > .002; mapSun.scale.setScalar(Math.max(on, .002) * SUNR * RO);
  mapU.uT.value = t; mapU.uB.value = mix(.36, 1.25, lum) + .5 * (flare - lum); sunGlow.material.opacity = .38 * flare; milkyU.value = .55;
  const c = V((540 - sx) / px * RO, (sy - 960) / px * RO, 0), bg = SPACE.children[0]; bg.scale.setScalar(5); bg.position.set(c.x, c.y, d); bg.rotation.y = .02 * (t - T.put); cam.near = 5; cam.far = 6000; look(c.clone().add(V(0, 0, d)), c, 0, 14); return SPACE; }
// ---------- COAST ----------
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const n2 = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, h = z - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h); return mix(mix(hash2(i, j), hash2(i + 1, j), u), mix(hash2(i, j + 1), hash2(i + 1, j + 1), u), v); };
const fb2 = (x, z, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * n2(x, z); x = x * 2.03 + 17; z = z * 2.03 + 5; a *= .5; } return s / (1 - .5 ** o); };
const COAST = new THREE.Scene(); COAST.fog = new THREE.FogExp2('#9fc0e8', .00055);
const cU = { uDay: { value: 1 }, uDim: { value: 1 }, uFrost: { value: 0 }, uIce: { value: 0 }, uT: { value: 0 }, uDroop: { value: 0 }, uSunD: { value: SUND }, uSt: { value: 0 }, uNi: { value: 1 }, uTown: { value: 0 }, uHaze: { value: 0 } };   // uHaze: mist behind the close-up plant, so it stands clear of the hills
const SKY = `uniform float uDay,uDim,uNi;uniform vec3 uSunD;vec3 skyBase(vec3 d){float e=max(d.y,0.);vec3 day=mix(vec3(.42,.62,.90),vec3(.055,.17,.50),pow(e,.5));float s=max(dot(d,uSunD),0.);day+=vec3(1.,.82,.55)*(.05*pow(s,6.)+.35*pow(s,60.)+1.6*pow(s,700.)+4.*pow(s,9000.))*uDim;
 vec3 ni=vec3(.013,.021,.040)+vec3(.012,.034,.036)*exp(-e*8.);return mix(ni*uNi,day*mix(.02,1.,uDim),uDay);}`;
const frosty = (mat, key, alb = '', sway = '') => { mat.customProgramCacheKey = () => key; mat.onBeforeCompile = s => { Object.assign(s.uniforms, cU);
  s.vertexShader = 'varying vec3 vWP,vN0;uniform float uT,uDroop,uFrost;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvN0=normal;' + sway).replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpp=instanceMatrix*wpp;\n#endif\nvWP=(modelMatrix*wpp).xyz;');
  if (key === 'grass') { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); }   // blades take the light of the lawn, not of their own thin faces
  s.fragmentShader = 'varying vec3 vWP,vN0;uniform float uFrost,uDay;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + alb + `
   {float o=clamp((vWP.z+1000.)/1050.,0.,1.);float nn=.5*vn(vWP*.12)+.32*vn(vWP*.9)+.18*vn(vWP*7.);float fr=smoothstep(0.,.16,uFrost*1.2-(.55*o+.45*nn))*step(.001,uFrost);
   vec3 ice=vec3(.70,.81,.93)*(.74+.36*vn(vWP*3.))+.5*step(.985,h31(floor(vWP*46.)))*uDay;diffuseColor.rgb=mix(diffuseColor.rgb,ice,fr*${key.startsWith('leaf') ? '(.08+.34*smoothstep(.35,.8,vn(vWP*38.)))' : key === 'grass' ? '(.12+.70*vN0.y)' : '.9'});}`); }; return mat; };
const inst = (geo, mat, n, place, parent = COAST) => { const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), c = new THREE.Color(); let i = 0, tries = 0; while (i < n && tries++ < n * 60) { o.rotation.set(0, 0, 0); o.scale.setScalar(1); const q = place(o, c, i); if (q === false) continue; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); i++; } m.count = i; m.frustumCulled = false; parent.add(m); return m; };
const cr = rng(31);
// grass blades and sunflowers: only for the close shot of the plants
const meadow = new THREE.Group(); COAST.add(meadow);
{ const geo = new THREE.PlaneGeometry(.013, 1, 1, 5).translate(0, .5, 0), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1.05 - p.getY(i)));
  const gr = inst(geo, frosty(new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }), 'grass', 'diffuseColor.rgb*=.30+1.0*vN0.y;', `float gy=position.y;vN0=vec3(0.,gy,0.);vec2 ip=instanceMatrix[3].xz;float sw=.16*sin(uT*2.2+ip.x*.7+ip.y*.5)*(1.-.7*uDroop)+.28*fract(ip.x*7.3)+.75*uDroop;transformed.z+=sw*gy*gy;transformed.y*=1.-.32*uDroop*gy;`), 60000, (o, c) => { const d = 1.6 + 40 * cr() ** 1.9, x = (cr() - .5) * (3 + d * 1.05), z = -d; o.position.set(x, hgt(x, z) - .04, z); o.rotation.y = (cr() - .5) * 2.4; const s = (.12 + .20 * cr() + .10 * n2(x * 1.3, z * 1.3)) * (1 + d * .006); o.scale.set(1 + d * .07, s, s); const k = cr(); c.setRGB(.11 + .16 * k, .22 + .15 * k, .045 + .03 * k); }, meadow); gr.receiveShadow = true; }
// village: gabled houses, a church, lit windows
const TOWN = [], winMat = new THREE.MeshBasicMaterial({ color: '#000' }), wins = [];
{ const roof = new THREE.BufferGeometry(); roof.setAttribute('position', new THREE.Float32BufferAttribute([-.56, 0, .56, .56, 0, .56, 0, .5, .56, .56, 0, -.56, -.56, 0, -.56, 0, .5, -.56, .56, 0, .56, .56, 0, -.56, 0, .5, -.56, .56, 0, .56, 0, .5, -.56, 0, .5, .56, -.56, 0, -.56, -.56, 0, .56, 0, .5, .56, -.56, 0, -.56, 0, .5, .56, 0, .5, -.56], 3)); roof.computeVertexNormals();
  const wall = frosty(new THREE.MeshStandardMaterial({ roughness: .85 }), 'wall'), roofM = frosty(new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }), 'wall'); const hs = TOWN.hs = [], r = rng(8);
  // the church: tower with a pointed spire, nave behind it; then houses round it, half of them with the long side to the water
  const cx = -14, cz = -290, ch = hgt(cx, cz); hs.push({ x: cx, z: cz, h: ch, w: 4.6, d: 4.6, t: 13, a: .15, k: .4, sp: 1 }, { x: cx - 1.4, z: cz - 9.5, h: ch, w: 8, d: 15, t: 6.5, a: .15, k: .4, rk: .8 });
  for (let i = 0; i < 4000 && hs.length < 40; i++) { const x = -78 + 128 * r(), z = -334 + 66 * r(), h = hgt(x, z); if (h < 1.9 || hs.some(q => Math.hypot(q.x - x, (q.z - z) * .8) < (q.d > 12 ? 13 : 9.4))) continue; const side = r() < .5; hs.push({ x, z, h, w: side ? 8 + 3.5 * r() : 5.6 + 1.8 * r(), d: side ? 5.6 + 1.4 * r() : 7.5 + 3 * r(), t: 3 + 2.7 * r(), a: (r() - .5) * .8, k: r(), rk: r(), side }); }
  const wc = ['#d9d2c4', '#cfc3ac', '#e6e2d8', '#8f3a2c', '#c79a4e', '#dcd8d0'], rc = ['#6b3a2c', '#4a3a36', '#7a4632', '#45464c'];
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), a = inst(box, wall, hs.length, (o, c, i) => { const q = hs[i]; o.position.set(q.x, q.h - 1.5, q.z); o.rotation.y = q.a; o.scale.set(q.w, q.t + 1.5, q.d); c.set(wc[Math.floor(q.k * 6)]); }), roofed = hs.filter(q => !q.sp), b = inst(roof, roofM, roofed.length, (o, c, i) => { const q = roofed[i], [w, d] = q.side ? [q.d, q.w] : [q.w, q.d]; o.position.set(q.x, q.h + q.t, q.z); o.rotation.y = q.a + (q.side ? PI / 2 : 0); o.scale.set(w, w * .92, d); c.set(rc[Math.floor(q.rk * 4)]); });
  const spire = inst(new THREE.ConeGeometry(.76, 1, 4, 1).rotateY(PI / 4).translate(0, .5, 0), roofM, 1, (o, c) => { o.position.set(cx, ch + 13, cz); o.rotation.y = .15; o.scale.set(4.6, 13, 4.6); c.set('#3f4148'); });
  const chim = inst(box, wall, roofed.length - 1, (o, c, i) => { const q = roofed[i + 1], u = .22 * (q.side ? q.w : q.d); o.position.set(q.x + (q.side ? Math.cos(q.a) : Math.sin(q.a)) * u, q.h + q.t + .5, q.z + (q.side ? -Math.sin(q.a) : Math.cos(q.a)) * u); o.rotation.y = q.a; o.scale.set(.8, (q.side ? q.d : q.w) * .46 + .7, .8); c.set('#6e5a50'); });
  for (const m of [a, b, spire, chim]) m.castShadow = m.receiveShadow = true;
  for (const q of hs) for (let fl = 0; fl < Math.floor(q.t / 2.3); fl++) for (const u of [-.27, .27]) { if (r() < .22) continue; wins.push([q.x + Math.cos(q.a) * u * q.w + Math.sin(q.a) * (q.d / 2 + .05), q.h + 1.2 + fl * 2.4, q.z - Math.sin(q.a) * u * q.w + Math.cos(q.a) * (q.d / 2 + .05), q.a]); }
  inst(new THREE.PlaneGeometry(.95, 1.25), winMat, wins.length, (o, c, i) => { o.position.set(...wins[i]); o.rotation.y = wins[i][3]; c.set('#fff'); });
  for (let i = 0; i < 14; i++) TOWN.push(V(...wins[Math.floor(i * wins.length / 14)]));
  cU.uTL = { value: TOWN }; }
const HOUSES = houseMap(TOWN.hs, 1 / Math.tan(30 * D2R));
const lamps = (() => { const geo = new THREE.BufferGeometry(), p = []; for (const w of wins) p.push(w[0], w[1], w[2] + .4); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowSprite, size: 24, sizeAttenuation: false, color: '#ff9a3c', opacity: 0, fog: false, ...add })); m.frustumCulled = false; COAST.add(m); return m; })();
// hills, forest, mountains and water
COAST.add(makeLand({ cU, SKY, MILKY, NOISE, houses: HOUSES, safe }));
const dome = mesh(new THREE.SphereGeometry(3000, 64, 48), shader(cU, SKY + MILKY + `uniform float uT,uSt;void main(){vec3 d=normalize(vP);vec3 c=skyBase(d);
 if(d.y>.0){vec2 q=d.xz/(d.y+.09);float n=fbm(vec3(q*1.15+vec2(uT*.012,0.),uT*.01)+.6*fbm(vec3(q*2.6,3.)));float m=smoothstep(.55,.80,n)*smoothstep(.02,.16,d.y);float sh=fbm(vec3(q*1.15+uSunD.xz*.16+vec2(uT*.012,0.),uT*.01)+.6*fbm(vec3(q*2.6,3.)));c=mix(c,mix(vec3(.55,.62,.74),vec3(1.25,1.2,1.12),smoothstep(.05,-.10,sh-n)),m*uDay*.88*uDim*uDim);c=mix(c,vec3(.040,.055,.085)*uNi,m*.55*(1.-uDay)*(1.-uSt));}
 float s=acos(clamp(dot(d,uSunD),-1.,1.));c+=mix(vec3(1.5,.62,.13),vec3(9.,7.,4.2),uDim*uDim)*smoothstep(.00475,.00457,s)*uDay;c+=milky(d)*uSt*1.35*(1.-uDay);gl_FragColor=vec4(c,1.);}`, { side: THREE.BackSide, depthWrite: false }), COAST); dome.renderOrder = -3; dome.frustumCulled = false;
const cStars = makeStars(2900, 11000); COAST.add(cStars);
const cmU = { ...cU, uL2: { value: 1 } }, cMoon = mesh(new THREE.SphereGeometry(Math.tan(.26 * D2R) * 2000, 96, 64), shader(cmU, SKY + moonFn + 'uniform float uL2;void main(){vec3 N=normalize(vN);vec3 d=normalize(vW-cameraPosition);float n=1.-uDay;gl_FragColor=vec4(skyBase(d)*(1.-n*mix(.93,.55,uL2))+moonCol(N,uSunD)*mix(1.7,.75,uDay)*uL2+moonCol(N,normalize(vec3(-.35,-.05,.94)))*vec3(.13,.16,.22)*n*mix(.07,.3,uL2),1.);}'), COAST);
const cSun = new THREE.DirectionalLight('#fff1d8', 3.4), hemi = new THREE.HemisphereLight('#bcd6ff', '#5c6240', 1); const starL = new THREE.DirectionalLight('#a9c0ea', 0); starL.position.set(-60, 80, 45); COAST.add(cSun, cSun.target, hemi, starL); cSun.castShadow = true; cSun.shadow.mapSize.set(4096, 4096); Object.assign(cSun.shadow.camera, { left: -80, right: 80, top: 60, bottom: -60, near: 10, far: 700 }); cSun.shadow.bias = -.0006; cSun.shadow.normalBias = .12; cSun.target.position.set(-14, 4, -300); cSun.position.copy(cSun.target.position).addScaledVector(SUND, 330);
// sunflowers, 1.7 m, turned side on to the camera: the stem bends along the plant's own z
const leafGeo = (() => { const geo = new THREE.PlaneGeometry(1, 1, 8, 10), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + .5, w = .40 * Math.sin(PI * Math.min(1, v * .93 + .07)) ** .8 * (1.25 - .75 * v); p.setXYZ(i, u * w, .09 * u * u - .22 * v * v + .012 * Math.sin(v * 26) * Math.abs(u), v); } geo.computeVertexNormals(); return geo; })();
const leafTex = (() => { const c = mk(256, 256), x = c.getContext('2d'); x.fillStyle = '#3f7a2a'; x.fillRect(0, 0, 256, 256); const r = rng(3); for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(${40 + 50 * r()},${100 + 60 * r()},${25 + 25 * r()},.25)`; x.fillRect(r() * 256, r() * 256, 7, 7); } x.strokeStyle = '#a9c978'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 256); x.lineTo(128, 0); x.stroke(); x.lineWidth = 2; for (let i = 0; i < 9; i++) { const y = 250 - i * 27; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128, y); x.quadraticCurveTo(128 + s * 60, y - 18, 128 + s * 128, y - 60); x.stroke(); } } return tex(c); })();
const leafM = frosty(new THREE.MeshStandardMaterial({ map: leafTex, side: THREE.DoubleSide, roughness: .6 }), 'leaf'), stemM = frosty(new THREE.MeshStandardMaterial({ color: '#5f8a35', roughness: .7 }), 'leaf0'), petM = frosty(new THREE.MeshStandardMaterial({ color: '#ffb700', side: THREE.DoubleSide, roughness: .55 }), 'leaf0'), seedM = frosty(new THREE.MeshStandardMaterial({ roughness: .8 }), 'leaf0');
const petGeo = (() => { const geo = new THREE.PlaneGeometry(1, 1, 4, 8), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + .5; p.setXYZ(i, u * .034 * Math.sin(PI * (v * .86 + .1)) ** .7, v * .17, .02 * Math.sin(v * 3) - .012 * u * u); } geo.computeVertexNormals(); return geo; })();
const plants = [[.12, -4.7, 1.0, -.95], [-1.15, -8.4, .95, -.8], [1.75, -9.6, 1.0, -1.05]].map(([x, z, s, ry], pi) => { const G = new THREE.Group(), rr = rng(40 + pi); G.position.set(x, hgt(x, z) - .05, z); G.scale.setScalar(s); G.rotation.y = ry; meadow.add(G);
  const stem = mesh(new THREE.BufferGeometry(), stemM, G), head = new THREE.Group(); G.add(head); mesh(new THREE.SphereGeometry(.10, 24, 12).scale(1, 1, .42), stemM, head, 0, 0, -.018);
  const pets = Array.from({ length: 42 }, (_, i) => { const h = new THREE.Group(); h.rotation.z = i * TAU / 21 + (i > 20 ? .15 : 0) + .1 * (rr() - .5); head.add(h); const m = mesh(petGeo, petM, h, 0, .085, i > 20 ? .012 : .022); m.scale.setScalar(.9 + .25 * rr()); m.k = rr(); m.castShadow = true; return m; });
  inst(new THREE.SphereGeometry(.0052, 6, 5), seedM, 420, (o, c, i) => { const a = i * 2.39996, q = .098 * Math.sqrt(i / 420); o.position.set(Math.cos(a) * q, Math.sin(a) * q, .030 + .014 * Math.cos(q * 14)); o.scale.set(1, 1, 1.7); c.set(i > 260 ? '#8a5a1c' : i > 110 ? '#4a2c12' : '#6b5a22'); }, head);
  const leaves = Array.from({ length: 8 }, (_, i) => { const h = new THREE.Group(), m = mesh(leafGeo, leafM, h); m.scale.setScalar(.34 - .018 * i + .04 * rr()); m.castShadow = m.receiveShadow = true; h.az = i * 2.4 + rr() * .5; h.s = .22 + i * .083; G.add(h); return h; });
  const set = d => { const pts = [V()], an = []; for (let i = 1; i <= 28; i++) { const s = i / 28, a = 1.05 * s ** 9 + d * 1.35 * s ** 2.6 + .04; an.push(a); pts.push(pts[i - 1].clone().add(V(.012 * Math.sin(s * 5), Math.cos(a), Math.sin(a)).multiplyScalar(1.7 / 28))); }
    stem.geometry.dispose(); stem.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, .017, 9); stem.castShadow = true; head.position.copy(pts[28]); head.rotation.x = -(PI / 2 - an[27]) ;
    for (const m of pets) m.rotation.x = .12 + .3 * m.k + d * (.55 + .5 * m.k); leaves.forEach((h, i) => { const q = pts[Math.round(h.s * 28)]; h.position.copy(q); h.rotation.set(0, h.az, 0); h.children[0].rotation.x = mix(-.35, 1.05 + .2 * (i % 3), d); }); };
  return { set, head, G }; });
let lastDroop = -1;
function coast(t, day, { fr = 0, dr = 0, ice = fr, st = 0, dim = 1, moonL = 0, ni = 1.9, moonVis = true, close = false } = {}) { meadow.visible = close; cU.uHaze.value = 0; cU.uDay.value = day; cU.uDim.value = dim; cU.uFrost.value = fr; cU.uIce.value = ice; cU.uT.value = t; cU.uDroop.value = dr; cU.uSt.value = st; cU.uNi.value = ni; const n = 1 - day; cU.uTown.value = n;
  cSun.intensity = 3.6 * day; starL.intensity = 1.25 * n * ni; hemi.intensity = mix(1.35 * ni, 1.9, day); hemi.color.set('#8fb0e0').lerp(new THREE.Color('#bcd6ff'), day); hemi.groundColor.set(close ? '#6d7f9c' : '#1a2436').lerp(new THREE.Color('#5c6240'), day);
  winMat.color.setRGB(mix(.03, 2.4, n), mix(.04, 1.35, n), mix(.05, .5, n)); lamps.material.opacity = .5 * n; COAST.fog.color.setRGB(mix(.018 * ni, .42, day), mix(.037 * ni, .60, day), mix(.055 * ni, .86, day)); cStars.material.uniforms.uA.value = st * 1.7; cStars.material.uniforms.uT.value = t; cmU.uL2.value = moonL; cMoon.visible = moonVis;
  if (close && dr !== lastDroop) { plants.forEach(p => p.set(dr)); lastDroop = dr; } bloom.strength = mix(.38, .16, day); UP.set(0, 1, 0); cam.near = close ? .2 : 1; cam.far = 6000; return COAST; }
const EYE = V(0, hgt(0, 0) + 3.4, 0), aim = (pos, az, el) => pos.clone().addScaledVector(dirAE(az, el), 100), moonLit = t => 1 - ss(T.moonOut - .1, T.moonOut + .18, t), starA = t => .95 * ss(at('stars') - .05, at('out', 2) + .3, t);   // no star before its own sentence
const lookAE = (pos, az, el, fov) => { cam.position.copy(pos); look(pos, aim(pos, az, el), 175, fov); cMoon.position.copy(pos).addScaledVector(MOOND, 2000); dome.position.copy(pos); cStars.position.copy(dome.position); };
function drawDay(t) { const k = ss(T.day + .1, T.day + 2.1, t); coast(t, 1, { moonL: 1 }); lookAE(EYE.clone().add(V(0, 0, -.25 * (t - T.day))), mix(-90, 0, k), mix(29, 1.2, k ** .9), mix(38, 46, k)); return COAST; }
function drawBlack(t) { coast(t, dayAt(t), { moonL: 1, st: 0 }); const u = t - T.cut; lookAE(EYE.clone().add(V(.5 * u, .2 * u, -.7 - .8 * u)), .4 * u, mix(1.2, 3.2, ss(T.cut, T.moon, t)), 45); return COAST; }
function drawMoon(t) { coast(t, dayAt(t), { moonL: moonLit(t), ni: 2.4 }); const k = (t - T.moon) / (T.stars - T.moon); lookAE(EYE, 3.97 + .05 * k, 17.04 - .1 * k, log(1.75, 1.05, k)); bloom.strength = .2; return COAST; }
function drawStars(t) { coast(t, 0, { st: starA(t) }); const k = ss(T.stars - .3, T.away + .3, t); lookAE(EYE.clone().add(V(.5 * k, .5 * k, -.7)), -3 + 4 * k, mix(6.5, 11.5, k), 54); return COAST; }
function drawCold(t) { const k = ss(T.cold - .3, T.world + .3, t), u = (t - T.cold); coast(t, 0, { fr: frost(t), st: .8 }); lookAE(EYE.clone().add(V(-.4 + .5 * k, mix(.9, .1, k), -.6 - .28 * u)), -1.6 + .3 * u, mix(.2, -1.4, k), mix(42, 34, k)); return COAST; }
function drawPlant(t) { coast(t, 0, { fr: .93 + .07 * ss(T.plants, T.food, t), ice: 1, dr: droop(t), st: .8, close: true, ni: 2.6 }); const G = plants[0].G.position, k = ss(T.plants - .2, T.sea + .2, t), c = G.clone().add(V(-.36, 1.02, 0)), p = c.clone().add(V(mix(.6, .2, k), mix(.10, .22, k), mix(3.7, 3.3, k))); cU.uHaze.value = 1; cMoon.position.copy(p).addScaledVector(MOOND, 2000); look(p, c, 175, 38); return COAST; }
function drawSea(t) { const k = ss(T.sea - .2, T.deep + .25, t), dn = clamp((t - (T.deep - .55)) / .85) ** 2, x = mix(70, 120, k ** 1.4); coast(t, 0, { fr: 1, ice: 1, dr: 1, st: 1, ni: 2.7 }); const p = V(x, mix(16, 4.2, k) - 4.0 * dn, -225 - 40 * k); lookAE(p, 6 + 16 * k, mix(-5, -1, k) - 26 * dn, 50); return COAST; }
const ZM = t => ss(T.back + .4, DUR - .1, t) ** .7;
function drawReturn(t) { const k = ss(T.back - .2, T.back + .6, t), z = ZM(t), day = dayAt(t), fov = log(45, 2 * Math.atan(960 * Math.tan(.267 * D2R) / PR0) / D2R, z); coast(t, day, { fr: 1, ice: 1, dr: 1, st: .9 * (1 - day), moonVis: false }); lookAE(EYE.clone().add(V(0, .3 * (t - T.ret), -.7)), mix(.6 * (t - T.ret), -90, k), mix(1.4, 30, k), fov); return COAST; }
const zoomPR = t => { const z = ZM(t), fov = log(45, 2 * Math.atan(960 * Math.tan(.267 * D2R) / PR0) / D2R, z); return 960 * Math.tan(.267 * D2R) / Math.tan(fov * D2R / 2); };
// ---------- VENTS ----------
// Giant tubeworms (Riftia): stiff tubes up to about 2 to 3 m, no more than 4 cm wide, one bright red plume at the top; mussels sit around them.
// oceanexplorer.noaa.gov/explorations/06mexico/logs/may16/media/riftia_600.html , animaldiversity.org/accounts/Riftia_pachyptila
const SEA = new THREE.Scene(); SEA.fog = new THREE.FogExp2(new THREE.Color(.010, .034, .052), .055); SEA.environment = envMap;
const vU = { uT: { value: 0 }, uG: { value: 0 }, uUp: { value: 0 } },   // uUp: clearer, brighter water near the surface
 vr = rng(91), floorY = (x, z) => 1.5 * fb2(x * .22 + 40, z * .22) - .7 + .28 * fb2(x * 1.3, z * 1.3) + .5 * ss(4, 12, Math.hypot(x, z + 2));
mesh(new THREE.SphereGeometry(300, 32, 24), shader(vU, 'uniform float uT,uUp;void main(){vec3 d=normalize(vP);gl_FragColor=vec4((mix(vec3(.010,.034,.052),vec3(.016,.050,.085),smoothstep(-.1,.7,d.y))+vec3(.012,.075,.105)*uUp*(.55+.45*smoothstep(0.,.7,d.y)))*(.85+.3*fbm(d*4.+uT*.05)),1.);}', { side: THREE.BackSide, depthWrite: false }), SEA).renderOrder = -2;
const rockM = (key, warm) => { const m = new THREE.MeshStandardMaterial({ color: '#4b4a4d', roughness: .85, envMapIntensity: .25, vertexColors: false }); m.customProgramCacheKey = () => key; m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = 'varying vec3 vWP;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{float n=fbm(vWP*2.2),f=fbm(vWP*9.),c=cell(vWP*5.).x;vec3 k=mix(vec3(.055,.055,.065),vec3(.24,.20,.17),n*f*1.7);k=mix(k,vec3(.42,.20,.06),smoothstep(.55,.72,fbm(vWP*1.3+4.))*.7);k=mix(k,vec3(.70,.72,.66),smoothstep(.60,.72,fbm(vWP*1.7+11.))*${warm});diffuseColor.rgb=k*(.45+.9*c);}`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{float e=.03;float b=fbm(vWP*6.);vec3 gn=vec3(fbm((vWP+vec3(e,0,0))*6.)-b,fbm((vWP+vec3(0,e,0))*6.)-b,fbm((vWP+vec3(0,0,e))*6.)-b)/e;normal=normalize(normal-.22*(viewMatrix*vec4(gn,0.)).xyz);}'); }; return m; };
{ const geo = new THREE.PlaneGeometry(60, 60, 260, 260).rotateX(-PI / 2), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, floorY(p.getX(i), p.getZ(i))); geo.computeVertexNormals(); mesh(geo, rockM('floor', '.75'), SEA); }
const CH = [[1.35, -2.2, 3.7, .52], [.35, -3.6, 5.1, .62], [-1.7, -5.2, 4.4, .6], [2.9, -5.4, 5.6, .7], [-3.6, -8, 6.4, .8]], MOUTH = [];
for (const [x, z, h, r] of CH) { const pr = []; for (let i = 0; i <= 60; i++) { const s = i / 60; pr.push(new THREE.Vector2(r * (1.15 - .85 * s ** .6) * (1 + .22 * Math.sin(s * 21 + x * 5) * (1 - s * .5)), s * h)); } pr.push(new THREE.Vector2(r * .13, h - .02), new THREE.Vector2(r * .10, h - .4)); const geo = new THREE.LatheGeometry(pr, 56), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = Math.atan2(Z, X), q = 1 + .5 * (fb2(Math.cos(a) * 2.2 + x * 9, Math.sin(a) * 2.2 + Y * 1.7) - .5) + .16 * (n2(Math.cos(a) * 9 + 5, Math.sin(a) * 9 + Y * 7) - .5); p.setXYZ(i, X * q + .13 * Math.sin(Y * 1.2 + x), Y, Z * q); } geo.computeVertexNormals(); const y = floorY(x, z) - .2; mesh(geo, rockM('chim', '.35'), SEA, x, y, z); MOUTH.push(V(x + .13 * Math.sin(h * 1.2 + x), y + h, z)); }
const embers = MOUTH.map((m, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ff7a22', ...add, opacity: .75 })); s.position.copy(m); s.scale.setScalar(1.15); SEA.add(s); if (i < 3) { const l = new THREE.PointLight('#ff7a2a', 9, 7, 1.7); l.position.copy(m).add(V(0, .25, .35)); SEA.add(l); } return s; });
const pointsMat = (vs, fs, o = add) => new THREE.ShaderMaterial({ ...o, uniforms: vU, vertexShader: 'attribute vec4 q;attribute vec3 b;uniform float uT,uG;varying float vA;varying vec4 vQ;varying float vD;' + NOISE + vs, fragmentShader: safe('uniform float uT,uG;varying float vA;varying vec4 vQ;varying float vD;' + NOISE + fs) });
const pts = (n, f, mat) => { const geo = new THREE.BufferGeometry(), q = [], b = []; for (let i = 0; i < n; i++) { const [B, Q] = f(i); b.push(...B); q.push(...Q); } geo.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); geo.setAttribute('b', new THREE.Float32BufferAttribute(b, 3)); geo.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); const m = new THREE.Points(geo, mat); m.frustumCulled = false; SEA.add(m); return m; };
// hot, mineral-dark water: billows rise, widen and drift
const smoke = pts(1250, i => { const m = MOUTH[i % 5]; return [[m.x, m.y, m.z], [Math.floor(i / 5) / 250, vr(), vr(), vr()]]; }, pointsMat(`void main(){float a=fract(q.x+uT*.16);vA=a;vQ=q;float h=a*6.5;vec3 p=b+vec3(0.,h-.12,0.);float w=.05+a*.95;p.x+=(q.y-.5)*w*1.1+(vn(vec3(h*.7-uT*.9,b.x*7.,1.))-.5)*1.5*a+.7*a*a;p.z+=(q.z-.5)*w*1.1+(vn(vec3(h*.7-uT*.9,b.x*7.,8.))-.5)*1.2*a;vec4 v=modelViewMatrix*vec4(p,1.);vD=-v.z;gl_Position=projectionMatrix*v;gl_PointSize=min(900.,(.20+1.35*a)*(.7+.6*q.w)*3580./max(.3,-v.z)*.62);}`,
  `void main(){vec2 u=gl_PointCoord-.5;float d=length(u)*2.;float n=fbm(vec3(u*3.4+vQ.yz*9.,vQ.w*7.+uT*.25));float a=smoothstep(1.,.15,d+(n-.5)*1.1)*mix(.55,.10,vA)*smoothstep(0.,.02,vA)*smoothstep(1.,.65,vA);float li=clamp(.5-u.y*1.1-u.x*.5+(n-.5)*1.6,0.,1.);vec3 c=mix(vec3(.030,.036,.044),vec3(.15,.17,.19),li);c+=vec3(1.,.34,.07)*exp(-vA*15.)*(.35+li)*.9;c=mix(vec3(.010,.034,.052),c,exp(-pow(vD*.055,2.)));gl_FragColor=vec4(c,a);}`, { transparent: true, depthWrite: false }));
// tubeworm: pale tube, red plume
{ const paint = (geo, f) => { const p = geo.attributes.position, c = []; for (let i = 0; i < p.count; i++) c.push(...f(p.getX(i), p.getY(i), p.getZ(i))); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return geo; };
  const tube = paint(new THREE.CylinderGeometry(.021, .017, 1, 10, 24, true).translate(0, .5, 0), (x, y) => { const k = .52 + .16 * Math.sin(y * 70) + .2 * y; return [k * .95, k * .92, k * .80]; }), lip = paint(new THREE.TorusGeometry(.021, .006, 6, 14).rotateX(PI / 2).translate(0, 1, 0), () => [.8, .77, .68]);
  const pg = new THREE.SphereGeometry(1, 40, 20), p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), q = 1 + .17 * Math.sin(a * 20) + .10 * Math.sin(y * 40); p.setXYZ(i, x * .044 * q * (1 - .2 * y), 1.10 + y * .13, z * .030 * q * (1 - .35 * y)); } pg.computeVertexNormals(); paint(pg, (x, y, z) => { const k = .55 + .45 * Math.sin(Math.atan2(z, x) * 20); return [.95 * (.45 + .6 * k), .035 + .07 * k, .035 + .05 * k]; });
  const geo = mergeGeometries([tube, lip, pg]), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide, envMapIntensity: .45 }); mat.onBeforeCompile = s => { s.uniforms.uT = vU.uT; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{float f=instanceMatrix[3].x*5.+instanceMatrix[3].z*3.;float y=position.y;transformed.x+=(.16*sin(f*3.)+.055*sin(uT*1.5+f))*y*y;transformed.z+=(.12*cos(f*2.)+.05*sin(uT*1.2+f*1.7))*y*y;}'); };
  const CL = [[.15, -1.5, .42], [-.75, -2.3, .5], [2.35, -2.5, .4], [-1.9, -3.3, .5], [-.35, -.75, .25]]; inst(geo, mat, 290, (o, c, i) => { const q = CL[i % 5], a = vr() * TAU, d = Math.sqrt(vr()) * q[2], x = q[0] + Math.cos(a) * d, z = q[1] + Math.sin(a) * d * .8, s = (.75 + .75 * vr()) * (1.1 - d * .5) * (i % 5 === 4 ? .62 : 1); o.position.set(x, floorY(x, z) - .05, z); o.rotation.set((vr() - .5) * .35, vr() * TAU, (vr() - .5) * .35); o.scale.set(1.5, s, 1.5); c.setScalar(.8 + .3 * vr()); }, SEA);
  inst(new THREE.SphereGeometry(1, 16, 10).scale(.085, .034, .046), new THREE.MeshStandardMaterial({ roughness: .4, envMapIntensity: .6 }), 330, (o, c) => { const x = (vr() - .5) * 6, z = .9 - 5 * vr(), n = fb2(x * .9 + 3, z * .9); if (n < .5) return false; o.position.set(x, floorY(x, z) + .02, z); o.rotation.set((vr() - .5) * 1.2, vr() * TAU, (vr() - .5) * 1.2); o.scale.setScalar(.7 + .7 * vr()); c.set(vr() < .5 ? '#7a5a22' : '#9a7a3a'); }, SEA); }
// eelpout: a long pale fish that lives among the worms (Thermarces); swims with a sideways wave from head to tail
const fishes = [[.92, 0], [.74, 2.4]].map(([s, ph]) => { const n = 140, geo = new THREE.CylinderGeometry(1, 1, 1, 36, n, false).rotateZ(PI / 2), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const u = .5 - p.getX(i), r = .055 * Math.sin(PI * Math.min(1, u * .55 + .22)) ** 1.1 * (1 - .93 * u ** 1.7) * (u < .07 ? Math.sqrt(u / .07 + .02) : 1), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, p.getX(i), y * r * (1.25 + .5 * ss(.3, .6, u)), z * r * (1 - .5 * u)); } geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMapIntensity: .12 }), u = { value: 0 }; m.onBeforeCompile = q => { q.uniforms.uW = u; q.vertexShader = 'uniform float uW;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{float k=.5-position.x;transformed.z+=.13*k*k*sin(k*7.-uW*5.5)*2.2+.012*sin(k*7.-uW*5.5);}'); };
  const G = new THREE.Group(); mesh(geo, m, G); for (const z of [-1, 1]) { mesh(new THREE.SphereGeometry(.0135, 16, 12), new THREE.MeshStandardMaterial({ color: '#c9a86a', roughness: .5, envMapIntensity: .2 }), G, .425, .022, z * .034); mesh(new THREE.SphereGeometry(.0085, 14, 10), new THREE.MeshStandardMaterial({ color: '#08080c', roughness: .15 }), G, .427, .022, z * .0415); }
  { const q = geo.attributes.position, c = []; for (let i = 0; i < q.count; i++) { const x = q.getX(i), up = ss(-.03, .05, q.getY(i)), bl = n2(x * 16 + s * 9, q.getY(i) * 40 + 7); const y = q.getY(i), gill = Math.exp(-(((x - .315 - 3 * y * y) / .006) ** 2)) * (1 - ss(.02, .035, Math.abs(y))), mouth = ss(.455, .47, x) * Math.exp(-(((y + .008) / .004) ** 2)), sp = ss(.52, .7, n2(x * 34 + s * 5, y * 60 + 3));   // back blotched, belly pale, gill slit and mouth dark
      c.push(...[.40, .19, .12].map((v, j) => mix(v, [.10, .028, .018][j], up * (.25 + .75 * ss(.38, .62, bl)) * (.75 + .25 * sp)) * (1 - .75 * Math.max(gill, mouth)))); } geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  // one long fin round the back, the pointed tail and the belly, and a fan fin behind each gill
  const fin = new THREE.PlaneGeometry(1, 1, n, 6), fp = fin.attributes.position; for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), k = .5 - x, e = Math.max(0, ss(.22, .42, k) * (1 - .75 * ss(.6, 1, k))); fp.setXYZ(i, x - .04 * ss(.9, 1, k), fp.getY(i) * 2 * (.012 + .088 * e) * Math.sqrt(1 - ss(.72, 1, k) * .995), 0); } fin.computeVertexNormals();
  const fm = new THREE.MeshStandardMaterial({ color: '#a8573f', roughness: .7, side: THREE.DoubleSide, transparent: true, opacity: .6, envMapIntensity: .2 }); fm.onBeforeCompile = m.onBeforeCompile; fm.customProgramCacheKey = () => 'fin'; mesh(fin, fm, G);
  for (const z of [-1, 1]) { const f = mesh(new THREE.CircleGeometry(.075, 16, -.6, 1.2).scale(1.1, .8, 1), new THREE.MeshStandardMaterial({ color: '#a8573f', side: THREE.DoubleSide, roughness: .7, transparent: true, opacity: .8, envMapIntensity: .2 }), G, .30, -.012, z * .05); f.rotation.set(0, PI + z * .5, 0); } G.scale.setScalar(s); SEA.add(G); G.set = t => { u.value = t + ph; }; return G; });
// drifting specks in the water, and the chemical-rich water that feeds the worms
// jellyfish on the way down: a bell with a glowing rim and thin trailing threads
const jellyU = [], jellies = [[-.8, 13.2, 3.6, .8], [1.5, 11.6, 2.4, 1], [-1.3, 9.4, 1.8, 1.1], [1.0, 8.2, 3.6, .7], [2.4, 6.8, -.5, 1], [-1.6, 6.6, 3, .7]].map(([x, y, z, s], i) => { const G = new THREE.Group(), u = { uT: vU.uT, uP: { value: i * 1.7 } }; jellyU.push(u); G.position.set(x, y, z); G.scale.setScalar(s); G.rotation.z = .25 * Math.sin(i * 2.3); SEA.add(G);
  const mat = f => new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: u, vertexShader: 'uniform float uT,uP;varying vec3 vN,vE,vP;void main(){vec3 p=position;float b=sin(uT*3.2+uP);float lo=smoothstep(.5,-.1,p.y);p.xz*=1.+.16*b*lo*step(-.12,p.y);p.x+=.07*sin(p.y*4.+uT*2.+uP+p.z*9.)*smoothstep(0.,-1.4,p.y);vP=position;vec4 v=modelViewMatrix*vec4(p,1.);vE=-v.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec3 vN,vE,vP;void main(){float f=clamp(1.-abs(dot(normalize(vN),normalize(vE))),1e-6,1.);' + f + '}' });
  const bell = mesh(new THREE.SphereGeometry(.5, 48, 24, 0, TAU, 0, PI * .55).scale(1, .85, 1), mat('float r=.6+.4*cos(atan(vP.z,vP.x)*16.);gl_FragColor=vec4(vec3(.12,.50,.80)*(pow(f,2.2)*1.3+.10+.22*r*smoothstep(.35,-.05,vP.y)),1.);'), G); bell.renderOrder = 2;
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, r = k % 2 ? .44 : .2, L = 1.1 + .7 * ((k * 7) % 5) / 5; mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, j) => V(Math.cos(a) * r * (1 - j * .05), -j / 6 * L, Math.sin(a) * r * (1 - j * .05)))), 24, k % 2 ? .006 : .014, 5), mat('gl_FragColor=vec4(vec3(.14,.42,.62)*.75*smoothstep(-1.8,-.1,vP.y),1.);'), G); } return G; });
pts(5000, () => [[(vr() - .5) * 24, vr() * 62, 6 - 22 * vr()], [vr(), vr(), vr(), vr()]], pointsMat('void main(){vec3 p=b;p.y-=uT*.12;p.x+=.2*sin(uT*.5+q.x*20.);vQ=q;vec4 v=modelViewMatrix*vec4(p,1.);vD=-v.z;vA=1.;gl_Position=projectionMatrix*v;gl_PointSize=clamp((.012+.03*q.y)*3580./max(.4,-v.z),1.5,26.);}', 'void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.30,.46,.52)*exp(-d*d*3.)*step(d,1.)*exp(-vD*.10)*.85,1.);}'));
pts(620, i => { const c = [[.15, -1.5], [-.75, -2.3], [-.35, -.75]][i % 3], a = vr() * TAU, d = vr() * .55, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d; return [[x, floorY(x, z), z], [vr(), vr(), vr(), vr()]]; }, pointsMat('void main(){float a=fract(q.x+uT*.34);vA=a;vQ=q;vec3 p=b;p.y+=a*2.3;p.x+=(vn(vec3(a*3.,q.y*9.,uT*.3))-.5)*.5;p.z+=(vn(vec3(a*3.,q.z*9.,uT*.3))-.5)*.5;vec4 v=modelViewMatrix*vec4(p,1.);vD=-v.z;gl_Position=projectionMatrix*v;gl_PointSize=clamp((.022+.03*q.w)*3580./max(.4,-v.z),3.,40.);}', 'void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(1.3,.95,.18),vec3(.35,1.25,.55),step(.5,vQ.z))*exp(-d*d*4.)*step(d,1.)*smoothstep(0.,.12,vA)*smoothstep(1.,.72,vA)*uG*1.3,1.);}'));
const key = new THREE.SpotLight('#cfe6ff', 95, 20, .62, .75, 1.5), fillL = new THREE.HemisphereLight('#5f94b8', '#3a2a22', 1.15); SEA.add(key, key.target, fillL);
const VCAM = { y: [[T.deep, 15.5], [T.vents - .1, 2.7], [T.energy + .2, 1.8], [T.put, 1.5]], z: [[T.far - .3, 8.4], [T.energy + .2, 3.5], [T.put, 2.6]], x: [[T.deep, .8], [T.far, .75], [T.energy + .2, -.15], [T.put, .05]], ty: [[T.deep, 8.5], [T.vents - .1, 2.5], [T.energy + .2, 1.7], [T.put, 1.05]] };
function drawVents(t) { vU.uT.value = t; vU.uG.value = ss(T.energy - .1, T.energy + .8, t); bloom.strength = .4; const p = V(curve(VCAM.x, t), curve(VCAM.y, t), curve(VCAM.z, t)); const up = vU.uUp.value = ss(4, 26, p.y); SEA.fog.color.setRGB(.010 + .0066 * up, .034 + .041 * up, .052 + .058 * up); const c = V(curve(VCAM.x, t) * .7, curve(VCAM.ty, t), -2); key.position.copy(p).add(V(-2.2, 2.4, .6)); key.target.position.copy(c);
  fishes[0].set(t); const a = (t - T.vents); fishes[0].position.set(-.85 + .19 * a, 1.72 + .06 * Math.sin(a), -.45); fishes[0].rotation.set(0, -.55, .06 * Math.cos(a)); fishes[1].set(t); fishes[1].position.set(.85 - .13 * a, 2.12 + .06 * Math.sin(a * 1.3), -1.0); fishes[1].rotation.set(0, PI + .5, .05); embers.forEach((s, i) => { s.scale.setScalar(.62 + .05 * Math.sin(t * 7 + i * 2)); s.material.opacity = .5; });
  UP.set(0, 1, 0); cam.near = .05; cam.far = 400; look(p, c, 175, 42); return SEA; }
// ---------- cut list: [name, start, picture, seconds, wipe]. A wipe is a soft edge crossing the frame, 1 = downwards (up into space), -1 = upwards (down to
// the ground), so Earth is never seen through the landscape. 0 = short cross-fade between like pictures ----------
const SEG = [['sun', 0, drawSun, 0, 0], ['day', T.day, drawDay, .4, 1], ['front', T.light, drawFront, .4, 1], ['black', T.cut, drawBlack, .35, -1], ['moon', T.moon, drawMoon, .3, 1], ['stars', T.stars, drawStars, .3, -1], ['away', T.away, drawAway, .4, 1], ['cold', T.cold, drawCold, .4, -1], ['globe', T.world, drawGlobe, .4, 1], ['plants', T.plants, drawPlant, .35, -1], ['sea', T.sea, drawSea, .35, 1], ['deep', T.deep + .12, drawVents, .25, 0], ['map', T.put, drawMap, .4, 1], ['return', T.ret, drawReturn, .35, -1], ['loop', T.back + .6, t => drawSun(t, zoomPR(t), 1 - ss(.08, .5, ZM(t))), .3, 0]];
const wipe = (dir, k) => { const soft = 130, e = dir > 0 ? mix(-soft, H, k) : mix(H + soft, 0, k), l = ox.createLinearGradient(0, e, 0, e + dir * soft); l.addColorStop(0, '#000'); l.addColorStop(1, 'rgba(0,0,0,0)'); ox.save(); ox.globalCompositeOperation = 'destination-out'; ox.fillStyle = l; ox.fillRect(0, 0, W, H); ox.restore(); };
const old = mk(W, H), ox = old.getContext('2d'), segAt = t => { let i = 0; while (i + 1 < SEG.length && t >= SEG[i + 1][1]) i++; return i; };
let blend = 0, cur = 'sun';
function draw3D(t) { const i = segAt(t), [id, s, f, w, dir] = SEG[i]; cur = id; blend = w && t < s + w ? 1 - ss(s, s + w, t) : 0;
  if (blend > .004) { composer.passes[0].scene = SEG[i - 1][2](t); composer.render(); ox.clearRect(0, 0, W, H); ox.drawImage(renderer.domElement, 0, 0, W, H); if (dir) { wipe(dir, 1 - blend); blend = 1; } } return f(t); }
// ---------- overlay ----------
const inA = (t, a, b) => ss(a, a + .3, t) * (1 - ss(b - .3, b, t));
function line(P, col, w, a, dash = [], glow = 0, hide = true) { if (a < .01 || P.length < 2) return; const c = proj(eP.x, eP.y, eP.z), vz = p => p.clone().applyMatrix4(cam.matrixWorldInverse).z, ez = vz(eP), rp = eR / -ez / Math.tan(cam.fov * D2R / 2) * 960; g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.lineCap = dash.length ? 'butt' : 'round'; g.lineJoin = 'round'; g.setLineDash(dash); g.shadowColor = col; g.shadowBlur = glow; g.beginPath(); let pen = false;
  for (const p of P) { const z = vz(p); const q = proj(p.x, p.y, p.z); if (z > -.25 || (hide && z < ez + eR * .2 && Math.hypot(q[0] - c[0], q[1] - c[1]) < rp * 1.01)) { pen = false; continue; } pen ? g.lineTo(...q) : g.moveTo(...q); pen = true; } g.stroke(); g.restore(); }
const seq = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), circ = (a, b, n = 200) => seq(n, k => V(Math.cos(mix(a, b, k)) * RO, Math.sin(mix(a, b, k)) * RO, 0));
const GOLD = '#ffc24a', BLUE = '#8fd0ff', WHITE = '#ffffff';
function overlay(t) { if (blend > .004) { g.globalAlpha = blend; g.drawImage(old, 0, 0); g.globalAlpha = 1; }
  if (cur === 'front') { const r = edgeR(t), a = earthAng(t), on = (w, dr) => { const l = r - sag(w, r) + dr, x = Math.cos(a) * l - Math.sin(a) * w, y = Math.sin(a) * l + Math.cos(a) * w; return [x, y, DENT - 2.4 - ss(-.5, 2.2, dr) * DENT * RO / Math.hypot(x, y, 4)]; };   // a point on the bright edge (dr = 0) or on the bent grid just ahead of it
    const L = on(5.5, .3), G = on(-6.2, 2.6), y = clamp(proj(...L)[1] - 170, 235, 640); label('LAST LIGHT', 760, y, 'center', L, GOLD, inA(t, at('light') - .1, T.pull + .1));
    label("SUN'S PULL", 260, y, 'center', G, BLUE, inA(t, at('pull'), T.cut + .05)); label('LIGHT', 830, y, 'center', L, GOLD, inA(t, at('light', 2) - .9, T.cut + .05)); }
  if (cur === 'away') { const a = inA(t, T.away + .1, T.cold), p = eP; const k = swoop(t), go = ss(T.sails, T.sails + 1.2, t);
    line(circ(-PI / 2, 1.5 * PI, 2400), BLUE, 9, a * .95, [34, 24], 12); line(circ(0, TAU, 90).map(v => v.multiplyScalar(.17)), GOLD, 5, a * .55 * (1 - ss(.3, .6, k)), [12, 12], 6);   // dotted: where the Sun was
    if (go > 0) line(seq(300, q => V(p.x + 60 * go * q * q, -RO, 0)), GOLD, 6, a * .8, [], 14); if (p.x > .01) line(seq(60, q => V(p.x * q, -RO, 0)), GOLD, 13, a, [], 20);
    label('NO SUN', 300, 250, 'center', [0, 0, 0], GOLD, inA(t, at('no sun') - .1, at('circle') + .35));
    const b = -PI / 2 + mix(1.2, .42, ss(0, .4, k)); label('OLD PATH', 270, 250, 'center', [Math.cos(b) * RO, Math.sin(b) * RO, 0], BLUE, inA(t, at('circle') + .35, at('about') - .1)); label('30 KM EVERY SECOND', 540, 300, 'center', [p.x + eR * .9, -RO, 0], GOLD, inA(t, at('thirty') - .1, T.cold + .1)); }
  if (cur === 'sea') label('STILL LIQUID', 540, 330, 'center', [540, 1010], BLUE, inA(t, at('hold on') - .1, T.deep - .05));
  if (cur === 'deep') { const m = MOUTH[1]; label('HOT VENT', 300, 250, 'center', [m.x, m.y, m.z], '#ff9a52', inA(t, T.vents - .1, end('floor'))); label('CHEMICALS', 540, 250, 'center', [-.14, 1.92, -1.4], '#ffe14d', inA(t, T.chem - .1, T.put + .05)); }
  if (cur === 'map') { const ma = inA(t, T.put + .1, T.ret), pol = (r, a) => V(Math.cos(a) * r * RO, Math.sin(a) * r * RO, 0), px = p => proj(p.x, p.y, p.z), S = px(V(0, 0, 0)), R = mapPx(t), START = -PI / 2, o = orbitDraw(t), z = zb(t);
    // near and far side of the new orbit: shade the gap between the two orbits, blue where it runs inside the old one, orange where it runs outside
    const nf = inA(t, at('stretched'), T.ret - .2); if (nf > .01) { const path = f => { const c = new Path2D(); for (let i = 0; i <= 240; i++) c.lineTo(...px(f(A0 + i / 240 * TAU))); c.closePath(); return c; }, A = path(a => pol(1, a)), B = path(a => pol(Math.hypot(...newOrbit(a)), a)), all = new Path2D(); all.rect(0, 0, W, H);
      for (const [inn, outer, col] of [[B, A, 'rgba(90,190,255,.42)'], [A, B, 'rgba(255,150,40,.42)']]) { const c = new Path2D(all); c.addPath(inn); g.save(); g.globalAlpha = nf; g.clip(c, 'evenodd'); g.fillStyle = col; g.fill(outer); g.restore(); } }
    line(circ(START, 1.5 * PI, 900), BLUE, 9, .9 * ma, [30, 20], 10);
    const wk = inA(t, T.week, T.slip - .2), k = pathDraw(t), [gx, gy] = px(pol(1, START)); if (wk > .01) { g.save(); g.globalAlpha = wk * .9; g.strokeStyle = GOLD; g.lineWidth = 6; g.setLineDash([16, 12]); g.beginPath(); g.arc(gx, gy, earthPx(t), 0, TAU); g.stroke(); g.fillStyle = GOLD; g.setLineDash([]); g.beginPath(); g.arc(gx, gy, 12, 0, TAU); g.fill(); g.restore(); }
    if (k > 0 && o < .02) line(seq(60, q => V(PX * RO * k * q, -RO, 0)), GOLD, 20, ss(0, .06, k) * ma * (1 - z), [], 20);
    // the angle of the week, then a measuring stick of the old distance swung round to Earth: it falls short by only the red piece
    const aw = Math.min(ss(T.flown, T.flown + .3, t), wk), aE = START + (A0 - START) * k, sw = mix(START, A0, ss(end('lot'), T.less, t)), st = inA(t, T.lot, T.slip - .2), rk = ss(T.less, T.less + .4, t);
    line([pol(.47, START), pol(1, START)], BLUE, 7, aw, [], 6, false); line(seq(20, q => pol(.70, mix(START, aE, q))), WHITE, 9, aw, [], 6, false); line([pol(.47, aE), pol(1, aE)], WHITE, 7, aw, [], 6, false);
    line([pol(.47, sw), pol(mix(.47, 1, ss(T.lot, end('lot'), t)), sw)], WHITE, 16, st, [], 8, false); line([pol(1, A0), pol(mix(1, FAR, rk), A0)], '#ff4a38', 40, st * ss(0, .1, rk), [], 16, false);
    label('18 MILLION KM', 780, 800, 'center', pol(1, START).add(V(PX * RO * .47, 0, 0)).toArray(), GOLD, inA(t, at('eighteen'), T.lot + .15)); label('7 DAYS', 760, 560, 'center', pol(.70, START + (A0 - START) * .6).toArray(), WHITE, inA(t, at('straight', 2), T.lot + .15));
    label('LESS THAN 1% FURTHER', 640, 940, 'center', pol(mix(1, FAR, .5), A0).toArray(), '#ff8a7a', inA(t, T.less - .05, T.slip - .3));
    if (o > 0) { const aEnd = orbA(o); line(seq(600, q => { const [x, y] = newOrbit(mix(A0, aEnd, q)); return V(x * RO, y * RO, 0); }), GOLD, 14, ma, [], 18); }
    // light spreads from the Sun: everything inside the ring is lit, the ring is its edge
    const f = ringF(t); if (f > 0) { const r = ringR(t) * R, l = g.createRadialGradient(...S, SUNR * R, ...S, r + 1); l.addColorStop(0, 'rgba(255,190,90,.10)'); l.addColorStop(.75, 'rgba(255,190,90,.16)'); l.addColorStop(1, 'rgba(255,215,140,.55)'); const c = new Path2D(); c.arc(...S, r, 0, TAU); c.arc(...S, SUNR * R * .99, 0, TAU, true);
      g.save(); g.globalAlpha = ss(0, .06, f) * (1 - ss(T.ret - .14, T.ret, t)); g.globalCompositeOperation = 'lighter'; g.fillStyle = l; g.fill(c, 'evenodd'); g.strokeStyle = 'rgba(255,225,160,.9)'; g.lineWidth = 7; g.shadowColor = GOLD; g.shadowBlur = 22; g.beginPath(); g.arc(...S, r, 0, TAU); g.stroke(); g.restore(); }
    const lab = (s, x, y, a, r, col, from, to = T.ret - .2) => label(s, x, y, 'center', pol(r, a).toArray(), col, inA(t, from, to)), nr = a => Math.hypot(...newOrbit(a)), swap = end('orbit') + .15;   // the orbit names leave first, so CLOSER and FURTHER stand alone
    lab('OLD ORBIT', 280, 250, 2.05, 1, BLUE, at('slip into') + .2, swap); lab('NEW ORBIT', 800, 250, .95, nr(.95), GOLD, at('new'), swap); lab('CLOSER', 180, 1235, EW + .25, nr(EW + .25), BLUE, at('stretched')); lab('FURTHER', 820, 1200, EW + PI - .4, nr(EW + PI - .4), '#ff9a52', at('stretched') + .15); } }
// ---------- self check ----------
function selfCheck() { const e = [], ok = (c, m) => { if (!c) e.push(m); }, near_ = (a, b, d) => Math.abs(a - b) <= d;
  ok(near_(AU * 1e6 / 299792.458 / 60, 8.3, .1), 'light time is not about 8 minutes'); ok(front(T.vanish) === 0 && front(T.goes) === 1 && front((T.vanish + T.goes) / 2) > .49, 'front does not run steadily from Sun to Earth');
  ok(dayAt(T.goes) === 1 && dayAt(T.black) === 0, 'sky does not go black on its words'); ok(moonLit(T.black) === 1 && moonLit(end('out')) < .2, 'Moon does not go out on its words'); ok(near_(moonDelay, 1.2, .1) && near_(T.moonOut - T.goes, moonDelay, .6), 'Moon delay is off: ' + moonDelay);
  ok(near_(FLOWN, 18.1, .1), 'one week is not 18 million km'); ok(near_(Math.atan(dS) / D2R, 7, .2), 'week is not about 7 degrees'); ok(FAR > 1 && FAR < 1.01, 'not less than one percent further');
  const [x, y] = newOrbit(A0), [x2, y2] = newOrbit(A0 + 1e-5); ok(near_(x, PX, 1e-9) && near_(y, PY, 1e-9), 'new orbit misses Earth'); ok(Math.abs((y2 - y) / (x2 - x)) < 1e-3 && x2 > x, 'new orbit does not leave along the direction of travel');
  let lo = 9, hi = 0; for (let i = 0; i < 3600; i++) { const r = Math.hypot(...newOrbit(i / 3600 * TAU)); lo = Math.min(lo, r); hi = Math.max(hi, r); } const a = (lo + hi) / 2, f2 = [-2 * a * EX, -2 * a * EY]; ok(near_(ECC, .12, .005) && near_(lo * AU, 134, 1) && near_(hi * AU, 170, 1), 'new orbit size is off'); ok([0, 1, 2, 3, 4, 5].every(i => { const [p, q] = newOrbit(i); return near_(Math.hypot(p, q) + Math.hypot(p - f2[0], q - f2[1]), 2 * a, 1e-6); }), 'the Sun is not at a focus');
  ok(chaseP(T.cold).x <= dS * RO + 1e-9 && chaseP(T.sails).y === -RO, 'chase path is not the tangent'); ok(frost(T.sets) === 0 && frost(T.frozen) === 1 && globeFrost(T.frozen) === 1, 'frost is off its words'); ok(front2(T.on) === 0 && front2(T.daylight) === 1 && dayAt(T.daylight) === 0, 'light returns at the wrong time'); ok(droop(at('plants')) === 0, 'plants droop too early');
  ok(starA(T.stars) < .02, 'stars out before their sentence'); ok(dayAt(T.cut + .4) === 1, 'dark before "goes black"');  for (let t = T.put; t < T.ret; t += .1) { drawMap(t); const r = earthPx(t), pts = [[eP.x, eP.y], ...(zb(t) > .99 ? seq(24, q => newOrbit(q * TAU).map(v => v * RO)) : [])]; for (const [x, y] of pts) { const [X, Y] = proj(x, y, 0); if (X < 40 + r || X > 1040 - r || Y > 1350 - r || Y < 150 + r) { e.push(`orbit picture leaves its area at ${t.toFixed(1)}: ${X | 0},${Y | 0}`); break; } }
    const [mx, my] = proj(...moon.position.toArray()), mr = r * .273; if (!moon.visible || mx < 40 + mr || mx > 1040 - mr || my > 1350 - mr) e.push(`Moon leaves the orbit picture at ${t.toFixed(1)}: ${mx | 0},${my | 0}`); if (t < T.on && rayU.uB.value > 0) e.push('Sun shines before "the light comes on"'); }
  return [...e, ...grows('light front', front, T.vanish, T.goes), ...grows('frost', frost, T.sets, DUR), ...grows('droop', droop, T.plants, DUR), ...grows('flown', flownDays, T.goes, T.cold), ...grows('path', pathDraw, T.flown, T.lot), ...grows('orbit', orbitDraw, T.slip, T.on)]; }
run({ duration: DUR, draw3D, overlay, selfCheck, shots: SEG.map(([a, b]) => [a, +b.toFixed(3)]),
  expect: [['LAST LIGHT', T.light + 1.6], ["SUN'S PULL", at('holding')], ['LIGHT', at('light', 2) + .2], ['NO SUN', at('left')], ['OLD PATH', at('straight')], ['CLOSER', at('light comes on')], ['FURTHER', at('light comes on')], ['30 KM EVERY SECOND', at('every')], ['STILL LIQUID', at('longer')], ['HOT VENT', at('on the sea floor')], ['CHEMICALS', at('sunlight')], ['18 MILLION KM', at('kilometres', 2)], ['7 DAYS', end('line', 2)], ['LESS THAN 1% FURTHER', at('percent')], ['NEW ORBIT', at('orbit')], ['OLD ORBIT', at('orbit')]],
  events: [[T.vanish, 'whoosh', 'Sun goes'], [T.light, 'shimmer', 'last light'], [T.pull, 'rumble', 'gravity sheet'], [T.goes, 'thud', 'sky goes black'], [T.moonOut, 'pop', 'Moon out'], [at('stars'), 'shimmer', 'stars'], [T.sails, 'whoosh', 'straight line'], [T.sets, 'rise', 'frost'], [T.deep, 'whoosh', 'dive'], [T.vents - .3, 'rumble', 'vents'], [T.sunBack, 'chime', 'Sun back'], [T.flown, 'rise', 'path drawn'], [T.less, 'tick', 'one percent'], [T.slip, 'whoosh', 'new orbit'], [T.on, 'chime', 'light on'], [T.daylight, 'shimmer', 'daylight']] });
