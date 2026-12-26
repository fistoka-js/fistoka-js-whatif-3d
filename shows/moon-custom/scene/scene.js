// "What would happen if the Moon disappeared?": custom three.js Short. Every frame is a pure function of t.
// Two worlds: BEACH (a night beach, units 1 = 1 m, sea towards -z, dunes towards +z) and SPACE (Earth radius 1, north = +y).
// The Moon in frame one and in the last frame is the same telephoto view from the beach, so the video loops.
import { THREE, run, at, end, atPhrase, END, grows, look as look0, cam, V, ss, mix, clamp, curve, rng, mk, tex, glowSprite, renderer, composer, bloom, PI, TAU } from '/starter/stage.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
// an invalid (NaN) pixel would spread to a black frame in the bloom: swap it before the bloom (same guard as sun-custom)
composer.insertPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;bool bad(vec4 c){float s=c.r+c.g+c.b;return !(s>-1.&&s<1e4);}void main(){vec4 c=texture2D(tDiffuse,vUv);if(bad(c))c=texture2D(tDiffuse,vUv+vec2(3./1080.,0.));if(bad(c))c=vec4(0.,0.,0.,1.);gl_FragColor=max(c,0.);}' }), 1);
const DUR = +(END + 2.5).toFixed(2), D2R = PI / 180;
const lookUp = (p, a, up, off = 175, fov = 30) => { look0(p, a, off, fov); if (up) { cam.up.copy(up); cam.lookAt(a); cam.updateMatrixWorld(); } };
const logmix = (a, b, k) => a * (b / a) ** k;

// ---------- word times ----------
const T = {
  look: at('look'), gone: at('gone'), losing: at('losing'), sea1: atPhrase('the sea at'), seasons1: at('seasons'), first: at('first'), darker: at('darker'),
  baby: at('baby'), crawl: at('crawl'), brighter: at('brighter'), lose: at('lose'), owls: at('owls'), hunt: at('hunt'), mice: at('mice'), brk: at('break'),
  then: atPhrase('then the water'), water: at('water'), pull: atPhrase("the moon's pull"), stretch: at('stretches'), bulgesEnd: end('bulges'), turns: at('turns'),
  coasts: atPhrase('on many coasts'), climbs: at('climbs'), twice: at('twice'), sun: atPhrase('the sun raises'), raises: at('raises'), half: atPhrase('half the force'),
  without: atPhrase('without the moon'), less: atPhrase('less than half'), high: at('high-tide'), creep: at('creep'), creepEnd: end('sand'),
  but: atPhrase('but would we'), summer1: at('summer'), winter1: at('winter'), lean1: atPhrase("earth's lean"), deg: at('degrees'), gives: at('gives'),
  helps: atPhrase('the moon helps'), steady: at('steady'), withoutIt: atPhrase('without it'), drift: at('drift'), millions: at('millions'),
  almost: atPhrase('almost no lean'), noSeasons: atPhrase('no seasons'), steep: atPhrase('a steep lean'), fiercer: at('fiercer'), harsher: at('harsher'),
  up: atPhrase('up there tonight'), disc2: at('disc', 2), place: at('place'),
  isGone: atPhrase('is gone'), goneEnd: end('gone'), two: at('two'), twiceEnd: end('twice'), sunW: at('sun'), moonW: atPhrase('moon tides'), withoutMoonEnd: end('without the moon'),
  withoutItEnd: end('without it'), placeEnd: end('place'), day1: at('day'),
  feet: at('feet'), dark: at('dark'), coastsW: at('coasts'), tideW: at('tide'), over2: at('over', 2), withoutW: at('without', 2), withoutWEnd: end('without', 2) };

// ---------- keyed tables (sources in comments) ----------
// Moon radius 1737.4 km, mean distance 384,400 km: NASA Moon Fact Sheet. Angular radius = atan(1737.4 / 384400) = 0.259 deg.
const MOON_KM = 1737.4, MOON_ANG = Math.atan(MOON_KM / 384400);
// Moon radius / Earth radius = 1737.4 / 6371 = 0.273 (NASA fact sheets). Distance in SPACE is shortened so both fit; no distances are shown.
const MOON_SIZE = MOON_KM / 6371;
// Tides (NOAA Ocean Service tides tutorial): two bulges on the Moon line; the Sun's tide force is about half the Moon's.
// Without the Moon only the Sun's part is left: 0.5 / 1.5 = one third, "less than half as big" (Astronomy.com; Popular Science: about one third).
const TIDE = { moon: 1, sun: .5, show: .2 };           // show = drawn height of the Moon's bulge in Earth radii
const TIDE_AFTER = TIDE.sun / (TIDE.moon + TIDE.sun);
// Tilt (NASA Science, Milankovitch cycles): 23.4 deg now, 22.1 to 24.5 over the last million years. Without the Moon the chaotic zone spans
// about 0 to 45 deg (Li & Batygin 2014), so the drift shown goes down to 1 deg, then up to 45 deg, no further.
const TILT = { now: 23.4, min: 22.1, max: 24.5, rock: 1.0, low: 1, steep: 45 };
// Beach water heights in m above mean sea level: the high-water mark falls to one third (same tide ratio as above).
const BEACH = { hw0: .21, hwAfter: .21 * TIDE_AFTER, slope: .06 };
// Lunar plains: [lat, lon (east +), diameter km, share of that diameter drawn dark]. Wikipedia, "List of maria on the Moon" (page opened 25 Dec 2026).
// Seen from Earth with north up, east longitudes are on the right (Mare Crisium near the right limb).
const MARIA = [[34.72, -14.91, 1145.5, .82], [27.29, 18.36, 674.3, .86], [8.35, 30.83, 875.8, .6], [16.18, 59.1, 555.9, .6], [-7.83, 53.67, 840.4, .46],
  [-15.19, 34.6, 339.4, .8], [-20.59, -17.29, 714.5, .58], [-24.48, -38.57, 419.7, .8], [20.67, -56.68, 2592.2, .4], [7.79, -30.64, 511.9, .66],
  [-10.53, -22.31, 350, .78], [13.2, 4.09, 242.5, .6, .5], [12.1, -8.34, 316.5, .6, .45], [1.63, 1.03, 286.7, .55, .35], [45.01, -31.67, 249.3, .8], [50.26, -50.86, 195, .8],
  [7.49, 68.66, 244.8, .7], [12.7, 86.52, 357.6, .5], [-1.71, 87.05, 374, .5], [1.3, 65.3, 143.1, .8], [22.43, 67.58, 146, .8],
  [2, -47, 700, .6], [36, -58, 650, .6]];   // Mare Vaporis, Sinus Aestuum and Sinus Medii (the three small plains near the centre) are drawn
// with a fifth number, a weight under 1: they read as faint grey patches, not as three round dark spots. Last two: lobes inside Oceanus Procellarum's listed extent (it is irregular, not round)
for (let lo = -38; lo <= 40; lo += 8) MARIA.push([57.6 - Math.abs(lo) * .03, lo, 300, .8]);   // Mare Frigoris: 57.6 N, 0 W, 1446 km long east-west
// Ray craters: Tycho 43.31 S 11.36 W, 86 km; Copernicus 9.62 N 20.08 W, 93 km (the-moon.us and Wikipedia, via search 25 Dec 2026)
const TYCHO = [-43.31, -11.36, 86], COPER = [9.62, -20.08, 93];

// ---------- GLSL helpers ----------
const NOISE = `
float sq(float a){return a*a;}
float pw(float a,float b){return pow(max(a,1e-7),b);}
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s/.97;}
`;
const VS = 'varying vec3 vP,vN,vW;varying vec2 vUv;void main(){vP=position;vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const VARY = 'varying vec3 vP,vN,vW;varying vec2 vUv;';
const safe = s => s.replace(/(?<![\w])pow\(/g, 'pw(').replace('return pw(max(a,1e-7),b)', 'return pow(max(a,1e-7),b)');
const shader = (uniforms, frag, o = {}, vs = VS) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: safe(NOISE + VARY + frag), ...o });
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
const f3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;
const llv = (la, lo) => V(Math.sin(lo * D2R) * Math.cos(la * D2R), Math.sin(la * D2R), Math.cos(lo * D2R) * Math.cos(la * D2R));   // Moon: near side = +z

// ---------- the Moon (one shader for every shot) ----------
const MOONF = `
float crater(vec3 p,float s,float dens){vec3 q=p*s,i=floor(q),f=fract(q);float h=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 o=vec3(x,y,z),r=h33(i+o);if(h31(i+o+5.)>dens)continue;float R=.16+.30*r.x*r.y;float d=length(o+.2+.6*r-f)/R;h+=R*(-(1.-smoothstep(0.,.95,d))+.55*exp(-sq((d-1.)/.17)));}return h/s;}
float mh(vec3 p){return crater(p,3.2,.45)*.75+crater(p,7.,.6)+crater(p,16.,.65)+crater(p,36.,.7)+.7*crater(p,85.,.72)+.006*fbm(p*20.);}
float mr(vec3 p,vec3 c,float r){float a=acos(clamp(dot(p,c),-1.,1.));return 1.-smoothstep(0.,r*2.1,a);}
float maria(vec3 p){vec3 q=normalize(p+.12*(vec3(fbm(p*2.5+1.),fbm(p*2.5+7.),fbm(p*2.5+13.))-.5));float m=0.;${MARIA.map(([la, lo, d, k, w = 1]) => `m+=${w.toFixed(2)}*mr(q,${f3(llv(la, lo))},${(k * d / 2 / MOON_KM).toFixed(4)});`).join('')}
 float s=m+.34*(fbm(p*6.+3.)-.5)+.12*(fbm(p*19.+8.)-.5);return smoothstep(.12,.72,s)*(.82+.18*smoothstep(.5,1.,s));}
float rays(vec3 p,vec3 c,float r0,float len,float k){float a=acos(clamp(dot(p,c),-1.,1.));vec3 u=normalize(cross(c,vec3(.13,1.,.07))),v=cross(c,u);float an=atan(dot(p,v),dot(p,u));
 float n=.7*vn(vec3(cos(an)*k,sin(an)*k,a*4.))+.3*vn(vec3(cos(an)*k*2.7,sin(an)*k*2.7,a*9.+3.));
 return smoothstep(.56,.86,n)*exp(-a/len)*smoothstep(r0*.9,r0*2.4,a)+(1.-smoothstep(r0*.55,r0*1.1,a))*.6;}
vec3 moonShade(vec3 p,vec3 L,vec3 E){float e=.003;vec3 a=normalize(cross(p,vec3(.3,1.,.2))),b=cross(p,a);float h=mh(p);float rel=.10+.12*clamp(dot(p,E),0.,1.);vec3 n=normalize(p-(a*(mh(normalize(p+a*e))-h)+b*(mh(normalize(p+b*e))-h))/e*rel);
 float m=maria(p);float hi=fbm(p*9.),lo=fbm(p*23.+5.),mid=fbm(p*4.5+11.);
 vec3 al=mix(vec3(.50,.49,.47)*(.78+.30*hi+.18*(mid-.5)),vec3(.155,.155,.16)*(.70+.40*lo+.35*(mid-.5)),m*(.85+.15*fbm(p*3.+2.)));
 float r=rays(p,${f3(llv(TYCHO[0], TYCHO[1]))},${(TYCHO[2] / 2 / MOON_KM).toFixed(4)},.34,13.)+.8*rays(p,${f3(llv(COPER[0], COPER[1]))},${(COPER[2] / 2 / MOON_KM).toFixed(4)},.13,11.);
 al+=vec3(.36,.36,.35)*r*(.5+.7*m);al+=smoothstep(.91,.975,vn(p*170.))*.22+smoothstep(.93,.985,vn(p*420.+4.))*.18;
 al*=mix(vec3(1.02,1.,.97),vec3(.95,.98,1.06),m*smoothstep(.3,.7,fbm(p*2.2+4.)))*(.94+.12*vn(p*60.+2.));
 float mp=max(dot(p,L),0.),up=max(dot(p,E),.05),mn=dot(n,L);
 float base=mix(2.*mp/(mp+up),mp*1.35,.18)*(.84+.16*pw(up,.5));
 float rl=clamp(1.+.9*(mn-mp),.6,1.4);rl=mix(1.,rl,smoothstep(.04,.3,up)*smoothstep(0.,.15,mp));
 return al*base*rl*smoothstep(-.03,.05,dot(p,L));}`;
const moonMat = () => shader({ uL: { value: V(0, 0, 1) }, uE: { value: V(0, 0, 1) }, uB: { value: 1 }, uA: { value: 1 } },
  MOONF + 'uniform vec3 uL,uE;uniform float uB,uA;void main(){vec3 p=normalize(vP);gl_FragColor=vec4(moonShade(p,uL,uE)*uB+vec3(.006,.008,.012),uA*smoothstep(0.,.09,dot(p,normalize(uE))));}', { transparent: true });
const q0 = new THREE.Quaternion();
function lightMoon(m, Lw, Ew) { q0.copy(m.quaternion).invert(); m.material.uniforms.uL.value.copy(Lw).normalize().applyQuaternion(q0); m.material.uniforms.uE.value.copy(Ew).normalize().applyQuaternion(q0); }

// =====================================================================  BEACH  =====================================================================
const NX = .6, NZ = 8;   // the hatched nest
// (the nest is drawn as dug-up sand in the shader: a pit finer than the sand mesh would hide the hatchlings)
const Hs = (x, z) => .06 * z + .012 * Math.sin(.9 * x + .35 * z) + .008 * Math.sin(2.1 * x - 1.3 * z) + ss(11.5, 19, z) * (1.2 + .3 * Math.sin(.21 * x + 1));
const HS_GLSL = `float Hs(vec2 p){float x=p.x,z=p.y;return .06*z+.012*sin(.9*x+.35*z)+.008*sin(2.1*x-1.3*z)+smoothstep(11.5,19.,z)*(1.2+.3*sin(.21*x+1.));}`;
const GAL = V(.62, .55, -.56).normalize();
// Moon low over the sea: elevation 7 deg, straight out to sea (-z)
const MOON_EL = 7 * D2R, MD = V(0, Math.sin(MOON_EL), -Math.cos(MOON_EL));
const BU = { uT: { value: 0 }, uMD: { value: MD }, uMoonDisc: { value: 1 }, uMoonL: { value: 1 }, uStar: { value: .4 }, uMilky: { value: .3 }, uAmb: { value: 1 }, uDay: { value: 0 },
  uSD: { value: V(0, 1, 0) }, uSunL: { value: 0 }, uSummer: { value: 0 }, uWinter: { value: 0 }, uW: { value: .05 }, uHW: { value: BEACH.hw0 }, uGlow: { value: 1 }, uWeed: { value: 0 } };
const BCOMMON = `uniform float uT,uMoonDisc,uMoonL,uStar,uMilky,uAmb,uDay,uSunL,uSummer,uWinter,uW,uHW,uGlow,uWeed;uniform vec3 uMD,uSD;
${HS_GLSL}
vec3 milky(vec3 d){float b=dot(d,${f3(GAL)});float n=fbm(d*5.),m=fbm(d*11.+3.);float band=exp(-b*b*12.)*(.45+.9*n)*(1.-.8*smoothstep(.45,.7,m)*exp(-b*b*60.));return vec3(.060,.066,.095)*band+vec3(.05,.035,.025)*exp(-b*b*50.)*n;}
vec3 skyCol(vec3 d){float hp=max(d.y,0.);float sea=smoothstep(.3,-.7,d.z);
 vec3 n=mix(vec3(.020,.030,.056)*(1.+.9*sea),vec3(.003,.006,.017),smoothstep(0.,.35,hp));
 n+=vec3(.030,.042,.066)*sea*exp(-hp*10.)*uGlow;
 float ma=acos(clamp(dot(d,uMD),-1.,1.));
 n+=uMoonDisc*(vec3(.16,.19,.27)*exp(-ma/.035)*.35+vec3(.04,.065,.12)*exp(-ma/.4)*.5);
 n+=uMoonL*vec3(.012,.022,.045)*(1.-.6*hp);
 n+=milky(d)*uMilky*smoothstep(-.02,.15,d.y);
 vec3 dc=mix(vec3(.58,.70,.84),vec3(.22,.43,.76),smoothstep(0.,.3,hp));
 dc=mix(dc,mix(vec3(.85,.76,.58),vec3(.05,.2,.66),smoothstep(0.,.08,hp)),uSummer);
 dc=mix(dc,mix(vec3(.50,.53,.58),vec3(.30,.33,.39),smoothstep(0.,.6,hp))*(.9+.2*fbm(d*vec3(3.,9.,3.)+uT*.02)),uWinter);
 float sa=max(dot(d,uSD),0.);dc+=vec3(1.,.92,.75)*(pow(sa,1500.)*30.*(1.-uWinter)+pow(sa,12.)*(.22+.9*uSummer)*(1.-.8*uWinter));
 dc+=vec3(.95,.93,.9)*(pow(sa,1800.)*1.1+pow(sa,250.)*.12)*uWinter+vec3(1.,.88,.62)*pow(sa,10.)*.6*uSummer;
 return mix(n,dc,uDay);}
`;
const BVS = 'varying vec3 vP,vN,vW;varying vec2 vUv;void main(){vP=position;vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const BEACHS = new THREE.Scene();
// sky dome, centred on the camera each frame
const sky = mesh(new THREE.SphereGeometry(350, 64, 32), shader(BU, BCOMMON + `void main(){vec3 d=normalize(vW-cameraPosition);vec3 c=skyCol(d);
 vec3 p=d*170.;vec3 i=floor(p),f=fract(p);float b=step(.9,h31(i+3.));vec3 o=.2+.6*h33(i);float dd=length(f-o);float px=max(length(fwidth(p)),1e-5);
 float s=b*exp(-dd*dd/(px*px*1.1))*(.25+2.4*pow(h31(i+9.),5.))*(.75+.25*sin(uT*4.+h31(i)*60.));
 c+=vec3(.85,.9,1.)*s*uStar*smoothstep(0.,.05,d.y)*(1.-uDay);gl_FragColor=vec4(c,1.);}`, { side: THREE.BackSide, depthWrite: false }), BEACHS);
sky.renderOrder = -5;
// sand: one big gently sloping beach with dunes behind; the fine ripples and grains are in the shader
const sandGeo = new THREE.PlaneGeometry(90, 90, 300, 300).rotateX(-PI / 2).translate(0, 0, 15);
{ const p = sandGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Hs(p.getX(i), p.getZ(i))); sandGeo.computeVertexNormals(); }
const sand = mesh(sandGeo, shader(BU, BCOMMON + `
float D(vec2 p,float k){float rp=sin(dot(p,vec2(.35,1.))*55.+fbm(vec3(p*3.,1.))*7.);return (rp*.0016+(vn(vec3(p*650.,0.))-.5)*.0008)*k+(fbm(vec3(p*9.,4.))-.5)*.008;}
void main(){vec2 p=vW.xz;vec3 Vd=normalize(vW-cameraPosition);float dist=length(vW-cameraPosition);float k=clamp(1.-dist/9.,0.,1.);
 float h=Hs(p),e=.003,d0=D(p,k),hx=Hs(p+vec2(.02,0.)),hz=Hs(p+vec2(0.,.02));
 vec3 n=normalize(vec3(-(hx-h)/.02-(D(p+vec2(e,0.),k)-d0)/e,1.,-(hz-h)/.02-(D(p+vec2(0.,e),k)-d0)/e));
 float nz=fbm(vec3(p*1.7,2.)),g1=vn(vec3(p*230.,1.)),g2=vn(vec3(p*900.,6.));
 vec3 dry=vec3(.66,.59,.47)*(.86+.28*nz)*(.88+.24*mix(.5,g1,k))*(1.-.35*smoothstep(.8,.95,g2)*k);dry=mix(dry,vec3(.84,.60,.32)*(.85+.3*nz),uSummer);
 float wet=smoothstep(uHW+.004,uHW-.008,h+(nz-.5)*.01);
 vec3 al=mix(dry,dry*vec3(.46,.47,.50),wet);
 float band=exp(-sq((h-uHW-.003+(nz-.5)*.008)/.0065));float weed=band*smoothstep(.5,.64,fbm(vec3(p*17.,7.)));
 al=mix(al,vec3(.075,.07,.045),weed*.92*uWeed);al=mix(al,vec3(.92,.88,.82),band*smoothstep(.935,.975,vn(vec3(p*38.,3.))));
 float rn=length(p-vec2(${NX.toFixed(2)},${NZ.toFixed(2)})),nest=1.-smoothstep(.06,.12,rn+.02*(vn(vec3(p*60.,2.))-.5));al*=mix(1.,.5+.45*vn(vec3(p*90.,8.)),nest);
 float snow=uWinter*smoothstep(uW+.015,uW+.07,h)*smoothstep(.15,.4,fbm(vec3(p*2.,9.))+.5);al=mix(al,vec3(.93,.95,1.),snow);
 al=mix(al,al*vec3(.9,.92,1.)+vec3(.1,.11,.13),uWinter*wet*smoothstep(.5,.7,vn(vec3(p*40.,2.))));
 vec3 L=vec3(.62,.70,.88)*max(dot(n,uMD),0.)*uMoonL*2.2+vec3(1.,.95,.86)*max(dot(n,uSD),0.)*uSunL*mix(1.,.3,uWinter);
 vec3 A=vec3(.030,.045,.085)*uAmb*(.55+.45*n.y)+vec3(.05,.07,.11)*uMoonL+vec3(.17,.20,.26)*uDay*(.5+.5*n.y)*mix(1.,1.3,uWinter);
 vec3 c=al*(L+A);vec3 r=reflect(Vd,n);float fr=.03+.97*pow(1.-max(dot(n,-Vd),0.),5.);c=mix(c,skyCol(normalize(vec3(r.x,abs(r.y),r.z))),fr*wet*.75);
 c+=snow*pow(vn(vec3(p*380.,5.)),14.)*uDay*1.2;
 c=mix(c,skyCol(normalize(vec3(Vd.x,.03,Vd.z))),(1.-exp(-dist*.008))*.6);
 float heat=(1.-exp(-dist*.09))*(.75+.25*sin(p.x*7.+uT*9.+sin(p.y*5.-uT*7.)*1.5));c=mix(c,vec3(.95,.86,.66)*1.1,heat*.45*uSummer);
 gl_FragColor=vec4(c,1.);}`, {}, BVS), BEACHS);
// sea: flat plane at the water level, waves and glitter in the shader
const sea = mesh(new THREE.PlaneGeometry(640, 640, 1, 1).rotateX(-PI / 2), shader(BU, BCOMMON + `
void main(){vec3 Vd=normalize(vW-cameraPosition);float dist=length(vW-cameraPosition);vec2 p=vW.xz;vec2 g=vec2(0.);
 float ang=.3,f=.55,a=.10;for(int i=0;i<12;i++){vec2 dir=vec2(sin(ang),cos(ang));float ph=dot(dir,p)*f+uT*sqrt(9.8*f);g+=dir*f*a*cos(ph);ang+=2.39;f*=1.37;a*=.74;}
 g*=mix(1.,.45,uWinter);vec3 n=normalize(vec3(-g.x,1.,-g.y));vec3 r=reflect(Vd,n);r.y=abs(r.y)+.005;r=normalize(r);
 float fr=min(.02+.98*pow(1.-max(dot(n,-Vd),0.),5.),.8);
 vec3 body=mix(vec3(.004,.020,.030),vec3(.03,.17,.19)*(1.+uSummer*.7),uDay);body=mix(body,vec3(.045,.06,.075),uWinter*uDay);
 vec3 c=mix(body*(.4+uMoonL*.6+uDay),skyCol(r),fr);
 c+=vec3(1.,.9,.7)*pow(max(dot(r,uSD),0.),900.)*24.*uDay*(1.-uWinter);
 float dep=uW-Hs(p),dz=dep/.06,fn=fbm(vec3(p*vec2(1.8,3.),uT*.2));
 float edge=smoothstep(.22,0.,dz)*smoothstep(-.02,.03,dz),brk=smoothstep(.93,1.,sin(dz*1.3-uT*1.6+fn*2.))*exp(-dz*.15)*smoothstep(.4,2.,dz)*smoothstep(.45,.7,fbm(vec3(p*4.,uT*.3)));
 float fo=clamp((edge*.95+brk*.6)*smoothstep(.35,.6,fn+.15),0.,1.);
 c=mix(c,vec3(.55,.62,.72)*(.16+uMoonL*.5+uAmb*.08+uDay*1.4),fo);
 c=mix(c,skyCol(normalize(vec3(Vd.x,.03,Vd.z))),(1.-exp(-dist*.002))*.6);
 c+=vec3(1.,.95,.85)*(pow(max(dot(r,uMD),0.),900.)*14.+pow(max(dot(r,uMD),0.),90.)*.25)*uMoonDisc*smoothstep(0.,.02,dep);
 gl_FragColor=vec4(c,mix(.5,1.,smoothstep(0.,.05,dep))*smoothstep(0.,.004,dep));}`, { transparent: true }, BVS), BEACHS);
// the Moon in the beach sky: true angular size, 300 m away
const MOON_DIST = 300, bMoon = mesh(new THREE.SphereGeometry(MOON_DIST * Math.tan(MOON_ANG), 160, 100), moonMat(), BEACHS);
// lights for the solid objects (animals, grass, wood); the sand and sea shaders use the same numbers
const moonKey = new THREE.DirectionalLight('#b9c8ff', 1), sunKey = new THREE.DirectionalLight('#fff1dc', 0), hemi = new THREE.HemisphereLight('#3a4f88', '#2a241c', 1);
const fill = new THREE.DirectionalLight('#8fa6e6', 1);   // starlight from the open sky over the sea, from the camera side
BEACHS.add(moonKey, sunKey, hemi, fill);
// light from the bright sky over the sea, low from seaward: picks out the hatchlings' shells and flippers
const seaGlow = new THREE.DirectionalLight('#a9bcff', 0); seaGlow.position.set(0, 12, -50); BEACHS.add(seaGlow);
const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#fff1cf', ...add, depthTest: false, depthWrite: false })); glare.renderOrder = 8; BEACHS.add(glare);
// --- canvas textures ---
function featherTex(base, dark, light, rows = 22) { const c = mk(512, 512), x = c.getContext('2d'), r = rng(31); x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < rows; j++) for (let i = 0; i < 18; i++) { const px = (i + (j % 2) * .5) * 512 / 17 + (r() - .5) * 8, py = j * 512 / rows + (r() - .5) * 5, w = 22 + r() * 8;
    x.fillStyle = r() > .5 ? dark : base; x.beginPath(); x.ellipse(px, py, w * .62, w * .9, 0, 0, PI); x.fill(); x.strokeStyle = light; x.lineWidth = 2.2; x.beginPath(); x.ellipse(px, py, w * .6, w * .85, 0, .2, PI - .2); x.stroke();
    if (r() > .6) { x.fillStyle = dark; x.fillRect(px - 2, py + 4, 4, w * .6); } }
  return tex(c); }
function streakTex(base, dark, n = 260) { const c = mk(256, 512), x = c.getContext('2d'), r = rng(17); x.fillStyle = base; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < n; i++) { x.strokeStyle = r() > .5 ? dark : 'rgba(255,255,255,.18)'; x.lineWidth = 1 + r() * 3; const px = r() * 256; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + 10, 170, px - 10, 340, px + r() * 8, 512); x.stroke(); }
  return tex(c); }
const blobTex = (() => { const c = mk(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.6, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return tex(c); })();
const blob = (parent, rx, rz) => { const m = mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: .8 }), parent); m.scale.set(rx, 1, rz); m.renderOrder = 2; return m; };
const ell = (rx, ry, rz, s = 32) => new THREE.SphereGeometry(1, s, Math.round(s * .6)).scale(rx, ry, rz);
// --- loggerhead hatchlings: carapace about 4.5 cm with three ridges (keels) along it, long front flippers, short rear flippers, head in front.
// Shape: NOAA Fisheries, loggerhead turtle species page; hatchlings are dark brown to grey all over.
const scuteTex = (() => { const c = mk(512, 256), x = c.getContext('2d'), r = rng(9); x.fillStyle = '#5c4b3a'; x.fillRect(0, 0, 512, 256);
  const pts = Array.from({ length: 60 }, () => [r() * 512, r() * 140]); for (let j = 0; j < 256; j += 2) for (let i = 0; i < 512; i += 2) { let a = 1e9, b = 1e9; for (const [px, py] of pts) { const d = Math.hypot(Math.min(Math.abs(i - px), 512 - Math.abs(i - px)), (j - py) * 1.6); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    if (b - a < 3.4) { x.fillStyle = 'rgba(176,156,124,.75)'; x.fillRect(i, j, 2, 2); } else if (j > 150) { x.fillStyle = `rgba(120,104,84,${(j - 150) / 220})`; x.fillRect(i, j, 2, 2); } }
  return tex(c); })();
// wet, glossy hatchlings: a clear coat catches the bright sky over the sea; flippers have pale trailing edges (vertex colours)
const turtleMat = new THREE.MeshPhysicalMaterial({ map: scuteTex, roughness: .5, metalness: 0, clearcoat: .35, clearcoatRoughness: .45 });
const turtleSkin = new THREE.MeshPhysicalMaterial({ color: '#8a7a66', roughness: .55, clearcoat: .5, clearcoatRoughness: .4, vertexColors: true, side: THREE.DoubleSide });
const turtleHead = new THREE.MeshPhysicalMaterial({ color: '#7a6a57', roughness: .5, clearcoat: .6, clearcoatRoughness: .35 });
// a flipper: rounded root inside the shell, tapering to a point, swept back (+z); u = 0 root, 1 tip; s = side (+1 right, -1 left)
function flipGeo(len, w, th, sweep, s) { const g = new THREE.SphereGeometry(1, 28, 14), p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const x = p.getY(i), y = p.getX(i), z = p.getZ(i), u = (x + 1) / 2, r = Math.max(Math.sqrt(Math.max(1 - x * x, 0)), 1e-4);
    const zn = z / r, yn = y / r, wd = w * (.45 + .55 * Math.sin(PI / 2 * Math.min(u * 2.2, 1))) * Math.pow(Math.max(1 - u, 0), .6) * r / Math.max(r, 1e-4);
    const k = Math.sqrt(Math.max(1 - x * x, 0)); p.setXYZ(i, s * u * len, yn * k * th * (1 - .6 * u), zn * k * wd + sweep * u * u);
    const pale = Math.max(0, zn * k) * .55 + .45 * u * u; col.push(.55 + .5 * pale, .5 + .45 * pale, .43 + .4 * pale); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; }
const FLIP = [1, -1].map(s => ({ s, front: flipGeo(.03, .0072, .0021, .012, s), rear: flipGeo(.012, .0052, .0018, .0045, s) }));
const eyeMat = new THREE.MeshStandardMaterial({ color: '#050505', roughness: .15 }), glintT = new THREE.MeshBasicMaterial({ color: '#cfd8ff' });
const shellGeo = (() => { const g = new THREE.SphereGeometry(1, 40, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0) y *= 1 + .16 * Math.exp(-((x / .14) ** 2)) + .09 * Math.exp(-(((Math.abs(x) - .5) / .12) ** 2)); else y *= .35;
    const taper = 1 - .18 * Math.max(0, z); x *= taper; p.setXYZ(i, x * .018, y * .0085, z * .0235); }
  g.computeVertexNormals(); return g; })();
function makeTurtle() { const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  mesh(shellGeo, turtleMat, body, 0, .006, 0);
  mesh(ell(.0056, .0046, .007), turtleHead, body, 0, .0055, -.021);   // neck, out from under the front of the shell
  const head = mesh(ell(.0074, .0062, .0088), turtleHead, body, 0, .0068, -.0285); mesh(ell(.0034, .0026, .004), turtleHead, head, 0, -.0012, -.0062);   // blunt snout
  for (const s of [1, -1]) { mesh(ell(.0019, .0019, .0019, 12), eyeMat, head, s * .0054, .0016, -.0032); mesh(ell(.0006, .0006, .0006, 6), glintT, head, s * .0066, .0026, -.0042); }
  const fl = []; for (const F of FLIP) { const piv = new THREE.Group(); piv.position.set(F.s * .0115, .0042, -.0125); body.add(piv); mesh(F.front, turtleSkin, piv); fl.push(piv);
    const rp = new THREE.Group(); rp.position.set(F.s * .0105, .0036, .0165); body.add(rp); mesh(F.rear, turtleSkin, rp); fl.push(rp); }
  blob(g, .07, .08).position.y = .0015; g.body = body; g.fl = fl; return g; }
const R = rng(5), TURTLES = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU + R() * .4, r = .05 + .03 * R();
  return { x0: NX + Math.cos(a) * r, z0: NZ + Math.sin(a) * r * .9, te: T.baby - 2.4 + i * .18 + R() * .1, /* already out and crawling when the shot opens */ psi: Math.cos(a) * .55 + (R() - .5) * .3, v: .03 + R() * .015, stray: [1, 4, 5, 8].indexOf(i) >= 0 ? (i % 2 ? 1 : -1) : 0, ph: R() * TAU, obj: makeTurtle() }; });
for (const k of TURTLES) BEACHS.add(k.obj);
function turtleState(k, t) { let x = k.x0, z = k.z0, psi = k.psi; const t1 = Math.min(t, T.then);
  for (let s = k.te + .5; s < t1; s += 1 / 60) { if (k.stray && s > T.lose) psi += k.stray * 2.6 / 60 * ss(T.lose, T.lose + .3, s) * (1 - ss(T.lose + 1.1, T.lose + 1.4, s)); /* strays swing round, away from the sea */ const v = k.v * (.55 + .45 * Math.sin((s - k.te) * TAU * 1.5 + k.ph)) ** 2 * 1.6;
    x += Math.sin(psi) * v / 60; z -= Math.cos(psi) * v / 60; }
  return { x, z, psi, up: ss(k.te, k.te + .55, t) }; }
// middle of the hatchlings that head for the sea (the strays leave the group after "lose")
const turtleCentre = t => { const c = V(0, 0, 0); let n = 0; for (const k of TURTLES) if (!k.stray) { const s = turtleState(k, t); c.x += s.x; c.z += s.z; n++; } c.multiplyScalar(1 / Math.max(n, 1)); c.y = Hs(c.x, c.z); return c; };
// --- owl (horned owl type): forward-facing eyes in a facial disc, hooked beak between and below the eyes, ear tufts on top, wings folded at the sides
// Horned owl type (no source page opened for this fix; general owl build, nothing about it is said or labelled): head clearly above the body,
// facial disc with a dark rim, forward-facing yellow eyes, hooked beak, ear tufts, barred underparts, wings folded along the sides.
const owlBody = new THREE.MeshStandardMaterial({ map: featherTex('#9c8060', '#5a4430', '#cdb690'), roughness: .9 });
owlBody.map.wrapS = owlBody.map.wrapT = THREE.RepeatWrapping; owlBody.map.repeat.set(6, 5); owlBody.bumpMap = owlBody.map; owlBody.bumpScale = 1.5;
const barTex = (() => { const c = mk(256, 256), x = c.getContext('2d'), r = rng(12); x.fillStyle = '#cbb790'; x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 256; j += 7) { x.strokeStyle = `rgba(80,58,36,${.18 + .2 * r()})`; x.lineWidth = 1.2 + r() * 1.2; for (let i = 0; i < 256; i += 10 + r() * 14) { x.beginPath(); x.moveTo(i, j + 2 * Math.sin(i * .05)); x.lineTo(i + 5 + r() * 8, j + 1.5 * r()); x.stroke(); } }
  for (let i = 0; i < 400; i++) { x.fillStyle = 'rgba(240,230,210,.25)'; x.fillRect(r() * 256, r() * 256, 2, 4); } const X = tex(c); X.wrapS = X.wrapT = THREE.RepeatWrapping; X.repeat.set(2, 2); return X; })();
const owlBelly = new THREE.MeshStandardMaterial({ color: '#d6c8aa', map: barTex, bumpMap: barTex, bumpScale: 1.2, roughness: .95 });
// facial disc: rusty buff feathers radiating from each eye, a dark rim at the edge (horned owl type)
const discTex = (() => { const c = mk(256, 256), x = c.getContext('2d'), r = rng(14), g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, '#b88a56'); g.addColorStop(.25, '#c89a64'); g.addColorStop(.75, '#b07842'); g.addColorStop(.88, '#5a3a20'); g.addColorStop(.95, '#24170d'); g.addColorStop(1, '#24170d');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 520; i++) { const a = r() * TAU, r0 = 20 + r() * 30, r1 = r0 + 30 + r() * 60; x.strokeStyle = r() > .5 ? 'rgba(70,45,22,.35)' : 'rgba(235,205,160,.28)'; x.lineWidth = .8 + r();
    x.beginPath(); x.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); x.lineTo(128 + Math.cos(a + .05) * r1, 128 + Math.sin(a + .05) * r1); x.stroke(); }
  return tex(c); })();
const owlFace = new THREE.MeshStandardMaterial({ map: discTex, roughness: 1 }), owlBrow = new THREE.MeshStandardMaterial({ color: '#a89a82', roughness: 1 });
const owlEye = new THREE.MeshStandardMaterial({ color: '#e8a818', roughness: .08, emissive: '#120a00' }), owlPupil = new THREE.MeshStandardMaterial({ color: '#020202', roughness: .05 });
const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const beakMat = new THREE.MeshStandardMaterial({ color: '#2b2a2a', roughness: .35 });
// perch: a weathered driftwood branch arching out of the dune sand at both ends; grain runs along the wood
const barkTex = (() => { const c = mk(512, 128), x = c.getContext('2d'), r = rng(19); x.fillStyle = '#8d8474'; x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 160; i++) { const y = r() * 128; x.strokeStyle = r() > .5 ? `rgba(60,52,42,${.15 + .25 * r()})` : `rgba(220,212,196,${.1 + .2 * r()})`; x.lineWidth = .8 + r() * 2.2; x.beginPath(); x.moveTo(0, y);
    for (let k = 0; k <= 512; k += 32) x.lineTo(k, y + 3 * Math.sin(k * .02 + i)); x.stroke(); }
  for (let i = 0; i < 6; i++) { const px = r() * 512, py = r() * 128; x.fillStyle = 'rgba(50,42,34,.6)'; x.beginPath(); x.ellipse(px, py, 10 + r() * 8, 5 + r() * 3, 0, 0, TAU); x.fill(); }
  const X = tex(c); X.wrapS = X.wrapT = THREE.RepeatWrapping; X.repeat.set(3, 1); return X; })();
const woodMat = new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 2, roughness: .95 });
// a driftwood log lying half sunk in the sand, with one broken limb standing up from it; the owl stands on the log
const OX = -.35, OZ = 12.2, OG = Hs(OX, OZ), OY = OG + .15;
const post = new THREE.Group(); BEACHS.add(post);
const BR = [V(OX - .85, Hs(OX - .85, OZ + .3) + .02, OZ + .3), V(OX - .4, OG + .07, OZ + .14), V(OX, OY - .075, OZ), V(OX + .45, Hs(OX + .45, OZ - .15) + .06, OZ - .15), V(OX + .9, Hs(OX + .9, OZ - .3) + .03, OZ - .3)];
mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(BR), 64, .075, 16), woodMat, post);
for (const i of [0, 4]) mesh(ell(.075, .075, .075, 16), woodMat, post, BR[i].x, BR[i].y, BR[i].z);
mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(OX + .42, OG + .08, OZ - .14), V(OX + .52, OG + .3, OZ - .12), V(OX + .6, OG + .52, OZ - .08)]), 12, .03, 10), woodMat, post);
mesh(ell(.03, .03, .03, 10), woodMat, post, OX + .6, OG + .52, OZ - .08);
mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(OX + .52, OG + .3, OZ - .12), V(OX + .62, OG + .36, OZ - .1), V(OX + .7, OG + .44, OZ - .07)]), 8, .01, 6), woodMat, post);
// owl: origin at the feet. Pear-shaped body (lathe), head sunk into the shoulders, facial disc of two lobes around forward-facing eyes,
// hooked beak below and between the eyes, ear tufts, barred front, wings folded along the sides (they open for the strike)
const owl = new THREE.Group(); owl.position.set(OX, OY, OZ); owl.rotation.order = 'YXZ'; BEACHS.add(owl);
const OWL_PROFILE = [[0, .015], [.07, .025], [.12, .07], [.148, .14], [.15, .2], [.138, .27], [.118, .33], [.1, .37], [.06, .41], [0, .425]].map(([r, y]) => new THREE.Vector2(r, y));
mesh(new THREE.LatheGeometry(OWL_PROFILE, 40), owlBody, owl);
mesh(ell(.1, .15, .05), owlBelly, owl, 0, .19, -.112);
const owlHead = new THREE.Group(); owlHead.position.set(0, .45, -.01); owl.add(owlHead);
mesh(ell(.122, .102, .104), owlBody, owlHead);
owlHead.rotation.order = 'YXZ';   // yaw first, then the nod in the head's own frame
const lobeGeo = (() => { const g = new THREE.CircleGeometry(.058, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)) / .058; p.setZ(i, .014 * (1 - r * r)); }
  g.computeVertexNormals(); return g.rotateY(PI); })();
for (const s of [1, -1]) {
  mesh(lobeGeo, owlFace, owlHead, s * .043, .0, -.092).rotation.z = s * .15;
  const e = mesh(ell(.024, .024, .009, 24), owlEye, owlHead, s * .043, .012, -.11); mesh(ell(.012, .012, .004, 16), owlPupil, e, 0, 0, -.007);
  mesh(ell(.004, .004, .002, 8), glint, e, .008 * s, .009, -.01);
  const tuft = mesh(new THREE.ConeGeometry(.022, .085, 10), owlBody, owlHead, s * .068, .1, -.03); tuft.rotation.z = -s * .32; }
for (const s of [1, -1]) mesh(ell(.026, .006, .006), owlBrow, owlHead, s * .03, .036, -.104).rotation.z = -s * .35;   // pale brows over the eyes, meeting above the beak
const beak = mesh(new THREE.ConeGeometry(.011, .034, 10), beakMat, owlHead, 0, -.026, -.112); beak.rotation.x = PI + .5;
// wings: flat, rounded leading edge, primary feathers at the tip; folded they hang along the sides, spread they open level (span x 1.8)
const wingGeo = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(-.05, -.06, -.05, -.18, -.02, -.3); sh.lineTo(0, -.33); sh.lineTo(.02, -.3); sh.lineTo(.035, -.315);
  sh.lineTo(.05, -.28); sh.lineTo(.068, -.29); sh.lineTo(.08, -.25); sh.bezierCurveTo(.1, -.18, .1, -.08, .075, 0); sh.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -.006); return g.rotateY(-PI / 2); })();
const wings = [1, -1].map(s => { const piv = new THREE.Group(); piv.position.set(s * .128, .34, -.03); owl.add(piv); mesh(wingGeo, owlBody, piv); return { piv, s }; });
mesh(ell(.06, .1, .02).rotateX(-.5), owlBody, owl, 0, .04, .12);
for (const s of [1, -1]) { mesh(ell(.026, .02, .03), owlBelly, owl, s * .04, .02, -.03); for (let k = -1; k <= 1; k++) { const c = mesh(new THREE.CylinderGeometry(.006, .003, .04, 6), beakMat, owl, s * .04 + k * .012, .0, -.05); c.rotation.x = 1.1; } }
const owlShadow = blob(BEACHS, .45, .3); owlShadow.position.set(OX, OG + .003, OZ);
// --- mouse: pointed snout, round ears on top behind the eyes, long thin tail behind; it faces +x and runs away into the grass
const furTex = (() => { const c = mk(256, 256), x = c.getContext('2d'), r = rng(27); x.fillStyle = '#7e6750'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const px = r() * 256, py = r() * 256, a = r() * .6 - .3; x.strokeStyle = r() > .5 ? 'rgba(50,38,28,.45)' : 'rgba(190,170,140,.35)'; x.lineWidth = .8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 6 * Math.cos(a), py + 6 * Math.sin(a)); x.stroke(); }
  const X = tex(c); X.wrapS = X.wrapT = THREE.RepeatWrapping; X.repeat.set(2, 1); return X; })();
const fur = new THREE.MeshStandardMaterial({ map: furTex, bumpMap: furTex, bumpScale: 1.5, roughness: .95 }), earMat = new THREE.MeshStandardMaterial({ color: '#b48a7a', roughness: .6 });
const MX = .05, MZ = 11.35, mouse = new THREE.Group(); BEACHS.add(mouse);
const mBody = new THREE.Group(); mouse.add(mBody);
mesh(ell(.04, .022, .024), fur, mBody, 0, .024, 0); mesh(ell(.028, .025, .026), fur, mBody, -.018, .026, 0);   // rounder haunches behind
mesh(ell(.034, .012, .019), new THREE.MeshStandardMaterial({ color: '#c8b59c', roughness: 1 }), mBody, .004, .013, 0);   // paler belly
const mHead = new THREE.Group(); mHead.position.set(.042, .03, 0); mBody.add(mHead);
mesh(ell(.022, .016, .016), fur, mHead); mesh(new THREE.ConeGeometry(.01, .022, 12).rotateZ(-PI / 2), fur, mHead, .025, -.003, 0);
mesh(ell(.003, .003, .003, 10), eyeMat, mHead, .02, -.002, 0); mesh(ell(.0035, .0035, .0035, 10), eyeMat, mHead, .014, .005, .0095); mesh(ell(.0035, .0035, .0035, 10), eyeMat, mHead, .014, .005, -.0095);
for (const s of [1, -1]) { const e = mesh(ell(.004, .011, .009, 16), earMat, mHead, -.004, .016, s * .011); e.rotation.x = s * .4; }
const tail = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.035, .02, 0), V(-.06, .01, .01), V(-.085, .006, -.004), V(-.11, .006, .012)]), 24, .0017, 6), earMat, mBody);
const mLegs = [[.025, .009], [.025, -.009], [-.02, .011], [-.02, -.011]].map(([x, z]) => mesh(new THREE.CylinderGeometry(.003, .003, .016, 6), earMat, mBody, x, .008, z));
blob(mouse, .1, .06).position.y = .002;
const OWL_CAM0 = V(.85, Hs(.85, 9.35) + .45, 9.35), OWL_CAM1 = V(.75, Hs(.75, 9.6) + .45, 9.6), OWL_TGT = V(-.12, Hs(-.12, 12.0) + .32, 12.0);
// the strike: the owl leaves the branch on "hunt" and lands where the mouse was; the mouse dodges aside on "dark", so the owl misses
const OWL_LAND = V(MX - .02, Hs(MX - .02, MZ + .06), MZ + .06);
// --- dune grass: thin curved blades on the dunes
const bladeGeo = (() => { const g = new THREE.PlaneGeometry(.014, 1, 1, 6).translate(0, .5, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * .85)); p.setZ(i, .22 * y * y); } g.computeVertexNormals(); return g; })();
const grassMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8, side: THREE.DoubleSide });
const GN = 3200, grass = new THREE.InstancedMesh(bladeGeo, grassMat, GN); BEACHS.add(grass);
const GR = rng(23), GI = Array.from({ length: GN }, (_, i) => { let x, z; if (i < 420) { x = MX + .6 + GR() * 1.2; z = MZ - .2 + GR() * .8; } else { x = (GR() - .5) * 22; z = 11.8 + GR() ** .8 * 12; }
  return { x, z, y: Hs(x, z) - .01, ry: GR() * TAU, lean: (GR() - .5) * .5, h: i < 420 ? .07 + .18 * GR() : .2 + .5 * GR(), ph: GR() * TAU, c: .75 + .5 * GR() }; });
const gq = new THREE.Object3D(), gc = new THREE.Color();
GI.forEach((b, i) => grass.setColorAt(i, gc.setRGB(b.c, b.c, b.c)));
function updateGrass(t) { GI.forEach((b, i) => { gq.position.set(b.x, b.y, b.z); gq.rotation.set(b.lean * .4 + .05 * Math.sin(t * 1.7 + b.x * .8 + b.ph), b.ry, b.lean); gq.scale.set(1, b.h, 1); gq.updateMatrix(); grass.setMatrixAt(i, gq.matrix); }); grass.instanceMatrix.needsUpdate = true; }
// --- falling snow for the harsh winter
const SNN = 4000, snG = new THREE.BufferGeometry(), snP = new Float32Array(SNN * 3), sr = rng(41);
for (let i = 0; i < SNN; i++) { snP[i * 3] = (sr() - .5) * 16; snP[i * 3 + 1] = sr() * 7; snP[i * 3 + 2] = sr() * 16 - 4; }
snG.setAttribute('position', new THREE.BufferAttribute(snP, 3));
const snU = { uT: { value: 0 }, uA: { value: 0 } };
const snow = new THREE.Points(snG, new THREE.ShaderMaterial({ uniforms: snU, transparent: true, depthWrite: false,
  vertexShader: 'uniform float uT;void main(){vec3 p=position;p.y=mod(p.y-uT*.9,7.)-.5;p.x+=.15*sin(uT*1.3+p.z*2.);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(110./max(-m.z,.1),1.5,22.);}',
  fragmentShader: 'uniform float uA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.95),uA*smoothstep(1.,.3,d)*.85);}' })); snow.frustumCulled = false; BEACHS.add(snow);

// =====================================================================  SPACE  =====================================================================
const SPACE = new THREE.Scene();
const SR = rng(11);
function makeStars(rad, n = 7000) { const p = [], s = [], c = [];
  while (p.length < n * 3) { const v = V(SR() * 2 - 1, SR() * 2 - 1, SR() * 2 - 1); if (v.length() > 1 || v.length() < .1) continue; v.normalize();
    if (SR() > .35 + .65 * Math.exp(-((v.dot(GAL) / .25) ** 2))) continue; v.multiplyScalar(rad); p.push(v.x, v.y, v.z); s.push(3.2 + 9 * SR() ** 7); const k = SR(); c.push(.75 + .25 * k, .85, 1.05 - .3 * k); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('s', new THREE.Float32BufferAttribute(s, 1)); geo.setAttribute('c', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({ ...add, uniforms: { uT: { value: 0 } },
    vertexShader: 'attribute float s;attribute vec3 c;uniform float uT;varying vec3 vC;void main(){vC=c*(.35+.12*s)*(1.+.25*sin(uT*5.+position.x*3.7+s*9.));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=s;}',
    fragmentShader: 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*1.5*exp(-d*d*3.5)*step(d,1.),1.);}' })); m.frustumCulled = false; return m; }
const spaceBack = new THREE.Group(); SPACE.add(spaceBack);
mesh(new THREE.SphereGeometry(300, 48, 32), shader({}, `vec3 milky(vec3 d){float b=dot(d,${f3(GAL)});float n=fbm(d*5.),m=fbm(d*11.+3.);float band=exp(-b*b*14.)*(.45+.9*n)*(1.-.8*smoothstep(.45,.7,m)*exp(-b*b*70.));return vec3(.075,.080,.115)*band+vec3(.05,.03,.02)*exp(-b*b*60.)*n;}
 void main(){vec3 d=normalize(vP);gl_FragColor=vec4(vec3(.013,.019,.036)+milky(d)*.9+vec3(.012,.006,.02)*fbm(d*3.),1.);}`, { side: THREE.BackSide, depthWrite: false }), spaceBack).renderOrder = -2;
const spaceStars = makeStars(290); spaceBack.add(spaceStars);
// Earth: coast outlines = coarse longitude, latitude points of the real continents (copied from shows/sun-custom), broken up with noise in the shader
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
const EW_ = 4096, EH_ = 2048, exy = (lo, la) => [(lo + 180) / 360 * EW_, (90 - la) / 180 * EH_];
const landTex = (() => { const c = mk(EW_, EH_), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, EW_, EH_); x.filter = 'blur(13px)'; x.fillStyle = '#f00';
  for (const L of LAND) { x.beginPath(); for (let i = 0; i < L.length; i += 2) x.lineTo(...exy(L[i], L[i + 1])); x.fill(); }
  x.fillStyle = '#000'; x.beginPath(); x.ellipse(...exy(51, 42), 34, 62, 0, 0, TAU); x.fill();
  const X = tex(c, false); X.wrapS = THREE.RepeatWrapping; return X; })();
const eU = { uTex: { value: landTex }, uSun: { value: V(-1, 0, 0) }, uSnowN: { value: 70 }, uSnowS: { value: 62 }, uAmb: { value: 1 } };
const earthMat = shader(eU, `uniform sampler2D uTex;uniform vec3 uSun;uniform float uSnowN,uSnowS,uAmb;void main(){vec3 p=normalize(vP),N=normalize(vN),E=normalize(cameraPosition-vW);vec4 tx=texture2D(uTex,vUv);
 float n1=fbm(p*7.),n2=fbm(p*24.+3.),n3=fbm(p*70.);float raw=tx.r+(n2-.5)*.42+(n3-.5)*.22;float land=smoothstep(.47,.53,raw);float lat=asin(clamp(p.y,-1.,1.))*57.3,la=abs(lat);
 float dry=smoothstep(10.,18.,la+(n1-.5)*16.)*(1.-smoothstep(29.,40.,la+(n1-.5)*22.));
 vec3 veg=mix(vec3(.030,.085,.018),vec3(.10,.15,.04),n2);veg=mix(veg,vec3(.17,.16,.09),smoothstep(50.,66.,la+n1*8.));
 vec3 lc=mix(veg,mix(vec3(.44,.28,.13),vec3(.62,.45,.25),n2),dry);lc=mix(lc,vec3(.20,.14,.09),smoothstep(.56,.75,n1)*.6);lc*=.72+.6*n3;
 float sn=smoothstep(0.,3.,lat-uSnowN+(n1-.5)*12.)+smoothstep(0.,3.,-lat-uSnowS+(n1-.5)*12.);lc=mix(lc,vec3(.84,.89,.95),clamp(sn,0.,1.));
 vec3 sea=mix(vec3(.006,.030,.085),vec3(.015,.13,.19),smoothstep(.12,.48,raw));float si=smoothstep(0.,3.,lat-uSnowN-7.+(n1-.5)*10.)+smoothstep(0.,3.,-lat-uSnowS-7.+(n1-.5)*10.);sea=mix(sea,vec3(.75,.84,.9),clamp(si,0.,1.));
 vec3 al=mix(sea,lc,land);
 vec3 q=p*2.6;q+=.7*vec3(fbm(q*1.6+1.),fbm(q*1.6+5.),fbm(q*1.6+9.));float cl=smoothstep(.52,.80,fbm(q*vec3(1.,1.9,1.)*1.5)+.10*(n2-.5))*.85;al=mix(al,vec3(.86,.89,.93),cl);
 float nl=dot(N,uSun);float d=smoothstep(-.06,.12,nl)*max(nl+.06,0.);float rim=1.-max(dot(N,E),0.);
 vec3 col=al*d*vec3(2.5,2.4,2.25);col+=vec3(.9,.8,.6)*pow(max(dot(reflect(-uSun,N),E),0.),45.)*(1.-land)*(1.-cl)*.7;
 col+=vec3(.13,.34,.85)*pow(rim,2.6)*smoothstep(-.15,.5,nl)*1.5;
 float dark=1.-smoothstep(-.12,.10,nl);col+=(al*vec3(.16,.20,.30)+vec3(.006,.010,.018))*uAmb*dark;col+=vec3(.03,.085,.13)*pow(rim,3.2)*uAmb*dark;
 gl_FragColor=vec4(col,1.);}`);
const airMat = shader(eU, `uniform vec3 uSun;uniform float uAmb;void main(){vec3 N=normalize(vN),E=normalize(cameraPosition-vW);float r=max(-dot(N,E),0.);float nl=dot(N,uSun);
 gl_FragColor=vec4((vec3(.16,.42,1.)*smoothstep(-.25,.5,nl)*1.7+vec3(.03,.10,.13)*uAmb)*pow(r*2.6,2.4),1.);}`, { ...add, side: THREE.BackSide });
const earthPos = new THREE.Group(), tiltG = new THREE.Group(), spin = new THREE.Group(); SPACE.add(earthPos); earthPos.add(tiltG); tiltG.add(spin);
const EGEO = new THREE.SphereGeometry(1, 160, 100); mesh(EGEO, earthMat, spin); const air = mesh(EGEO, airMat, earthPos); air.scale.setScalar(1.1);
// the ocean as a shell: equilibrium tide shape r = R + A (3 cos^2 - 1) / 2 along the bulge axis (NOAA: one bulge facing the Moon, one facing away)
const shU = { uAx: { value: V(1, 0, 0) }, uA: { value: 0 }, uR: { value: 1.07 }, uOp: { value: 0 }, uSun: eU.uSun };
const shell = mesh(new THREE.SphereGeometry(1, 160, 100), new THREE.ShaderMaterial({ uniforms: shU, transparent: true, depthWrite: false,
  vertexShader: `uniform vec3 uAx;uniform float uA,uR;varying vec3 vN,vW;varying float vH;void main(){vec3 d=normalize(position);float c=dot(d,uAx);float r=uR+uA*(1.5*c*c-.5);vH=1.5*c*c-.5;
    vec3 g=3.*uA*c*(uAx-c*d);vN=normalize(mat3(modelMatrix)*normalize(d-g/r));vec4 w=modelMatrix*vec4(d*r,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform vec3 uSun;uniform float uA,uOp;varying vec3 vN,vW;varying float vH;void main(){vec3 N=normalize(vN),E=normalize(cameraPosition-vW);float f=1.-abs(dot(N,E));float l=max(dot(N,uSun),0.);
    vec3 c=vec3(.10,.42,.95)*(.35+1.1*l)+vec3(.25,.6,1.)*max(vH,0.)*uA*9.+vec3(1.,.95,.85)*pow(max(dot(reflect(-uSun,N),E),0.),60.)*.8;
    gl_FragColor=vec4(c,(.16+.72*pow(f,2.2))*uOp*(.75+.25*max(vH,0.)));}` }), earthPos);
shell.renderOrder = 3;
// ghost of the ocean's shape with the Moon (same tide formula, frozen at its Moon + Sun size): only its outline is drawn, for "less than half as big"
const ghU = { uAx: { value: V(1, 0, 0) }, uA: { value: 0 }, uR: { value: 1.07 }, uOp: { value: 0 } };
const ghost = mesh(new THREE.SphereGeometry(1, 160, 100), new THREE.ShaderMaterial({ uniforms: ghU, transparent: true, depthWrite: false, depthTest: false,
  vertexShader: shell.material.vertexShader,
  fragmentShader: `uniform float uOp;varying vec3 vN,vW;varying float vH;void main(){vec3 N=normalize(vN),E=normalize(cameraPosition-vW);float f=1.-abs(dot(N,E));
    gl_FragColor=vec4(vec3(.8,.9,1.),uOp*smoothstep(.82,.97,f)*.9);}` }), earthPos);
ghost.renderOrder = 4;
// a marked coast: on the Atlantic coast of Africa, 20.5 N 16.5 W (on the LAND outline above)
const MK = [-16.5, 20.5], mkDir = (() => { const p = (MK[0] + 180) * D2R, l = MK[1] * D2R; return V(-Math.cos(p) * Math.cos(l), Math.sin(l), Math.sin(p) * Math.cos(l)); })();
const mkMat = new THREE.MeshBasicMaterial({ color: '#ffb547', transparent: true, depthWrite: false }), marker = new THREE.Group(); spin.add(marker);
// the coast itself is drawn as a glowing line along the real shoreline (points from the LAND outline, Western Sahara to Morocco), so it reads as a coastline
const llE = (lo, la) => { const p = (lo + 180) * D2R, l = la * D2R; return V(-Math.cos(p) * Math.cos(l), Math.sin(l), Math.sin(p) * Math.cos(l)); };
const COAST = [[-17.2, 14.7], [-16.9, 17.5], [-16.4, 20.5], [-15.6, 23], [-14.2, 25.6], [-12.2, 27.6], [-10.2, 29.4], [-9.7, 31.2]];
mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(COAST.map(([lo, la]) => llE(lo, la).multiplyScalar(1.012))), 48, .024, 8), mkMat, marker);
const mkGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffb547', ...add, depthTest: false })); marker.add(mkGlow); mkGlow.position.copy(mkDir).multiplyScalar(1.05); mkGlow.renderOrder = 6;
const sMoon = mesh(new THREE.SphereGeometry(MOON_SIZE, 120, 80), moonMat(), SPACE);
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffd9a0', ...add })); SPACE.add(sunGlow);
// the Sun in the tide shots: a small white-hot disc with a tight corona, drawn at the same apparent size as the Moon (from Earth both span about half a degree)
const sunCore = mesh(new THREE.SphereGeometry(MOON_SIZE, 48, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.4, 2.2), transparent: true }), SPACE);
const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffcf70', ...add })); SPACE.add(sunHalo);
function makeArrow(col) { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: col, transparent: true });
  g.shaft = mesh(new THREE.CylinderGeometry(.035, .035, 1, 16).translate(0, .5, 0), m, g); g.head = mesh(new THREE.ConeGeometry(.095, .22, 24).translate(0, .11, 0), m, g); g.mat = m; SPACE.add(g); return g; }
const moonArrow = makeArrow('#d6e4ff'), sunArrow = makeArrow('#ffc04a');
function setArrow(a, from, dir, len, op) { a.visible = op > .01 && len > .02; a.position.copy(from); a.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()); const s = Math.max(len - .22, .001);
  a.shaft.scale.set(1, s, 1); a.head.position.y = s; a.mat.opacity = op; }
// axis rod, upright reference (dashes) and the angle between them (dots)
const axisMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true }), axis = mesh(new THREE.CylinderGeometry(.016, .016, 2.7, 12), axisMat, tiltG);
const refMat = new THREE.MeshBasicMaterial({ color: '#9fb8e8', transparent: true, opacity: .7 }), refG = new THREE.Group(); earthPos.add(refG);
for (let i = 0; i < 14; i++) { const y = -1.35 + (i + .5) * 2.7 / 14; mesh(new THREE.CylinderGeometry(.008, .008, .1, 6), refMat, refG, 0, y, 0); }
// the angle as one clean arc from the upright line to the rod (rebuilt when the angle changes)
const arcMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true }), arc = mesh(new THREE.BufferGeometry(), arcMat, earthPos); arc.rotation.z = PI / 2; let arcTh = -1;
function setArc(th) { if (Math.abs(th - arcTh) < 1e-4) return; arcTh = th; arc.geometry.dispose(); arc.geometry = new THREE.TorusGeometry(1.22, .012, 6, 64, Math.max(th, .002)); }
// ghost of today's rod (23.4 deg), faint, so the drift can be compared with it
const ghostAxMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0, depthWrite: false }), ghostAx = mesh(new THREE.CylinderGeometry(.012, .012, 2.7, 10), ghostAxMat, earthPos);
ghostAx.rotation.z = TILT.now * D2R;

// ---------- motion over time ----------
// Earth's turn in the tide shots: none before "turns", then a steady rate chosen so the marked coast is under the Moon's bulge on "coasts"
// and under the far bulge on "tide": west to east (counterclockwise seen from above the North Pole). Then a cut to the beach,
// where the water climbs the sand on "climbs" and again on "twice".
const P1 = T.coastsW, P2 = T.tideW;
const RAMP = .6, W_SPIN = PI / (P2 - P1);
const F = t => { const k = clamp((t - T.turns) / RAMP); return RAMP * (k ** 3 - .5 * k ** 4) + Math.max(0, t - T.turns - RAMP); };
const MK_AZ = Math.atan2(mkDir.z, mkDir.x);   // marker azimuth in Earth's own frame; world azimuth = MK_AZ - spin angle (rotation about +y)
const spinTide = t => MK_AZ + W_SPIN * (F(t) - F(P1));
const mkWorldAz = t => { const a = MK_AZ - spinTide(t); return Math.atan2(Math.sin(a), Math.cos(a)); };
// tide strength: Moon's part appears on "stretches", the Sun's part on "raises", the Moon's part goes on "without the Moon"
// both bulges grow together (one shell shape), most of it on "two"
// the Moon's part sinks away as the Moon goes: from the word "Moon" in "without the Moon" to the end of "less"
const wMoon = t => curve([[T.stretch, 0], [T.two, .3], [end('two') + .25, 1]], t) * (1 - ss(T.moonW, end('less'), t)), wSun = t => ss(T.raises, T.raises + .9, t);
const mkPulse = t => Math.exp(-(((t - P1) / .2) ** 2)) + Math.exp(-(((t - P2) / .2) ** 2));   // coast under the near bulge, then the far bulge
const tideAmp = t => TIDE.show * (TIDE.moon * wMoon(t) + TIDE.sun * wSun(t));
const SUN_TIDE = V(-Math.cos(23.4 * D2R), Math.sin(23.4 * D2R), 0);   // Sun opposite the Moon (as at full Moon), 23.4 deg north of the equator (June)
// tilt in degrees
const tilt = t => { let a = TILT.now; const env = ss(T.steady - .1, T.steady + .3, t) * (1 - ss(T.withoutIt - .3, T.withoutIt + .1, t));
  a += TILT.rock * Math.sin(TAU * (t - T.steady) / 1.1) * env;
  // "drift much further": out to 45 deg on "drift ... further", back through today's angle to nearly upright over "millions of years", steep again on "steep"
  a = mix(a, TILT.steep, ss(T.drift, T.over2, t)); a = mix(a, TILT.low, ss(T.millions, T.almost, t)); a = mix(a, TILT.steep, ss(T.steep, T.fiercer - .05, t)); return a; };
// seasons in the tilt shots: the Sun's direction swings from left (northern summer) to right (northern winter) via the front.
// Years go by faster on "millions of years"; Earth also turns faster then.
const yearRate = t => TAU / mix(3.4, .9, ss(T.millions - .2, T.millions + .5, t) * (1 - ss(T.almost, T.almost + .6, t)));
const dayRate = t => mix(.45, 6, ss(T.millions - .2, T.millions + .5, t) * (1 - ss(T.almost, T.almost + .6, t)));
const TAB = (() => { const n = Math.ceil(DUR * 60) + 2, Y = new Float64Array(n), D = new Float64Array(n); for (let i = 1; i < n; i++) { const t = (i - .5) / 60; Y[i] = Y[i - 1] + (t > T.winter1 + .4 ? yearRate(t) / 60 : 0); D[i] = D[i - 1] + dayRate(t) / 60; } return { Y, D }; })();
const tab = (A, t) => { const x = clamp(t * 60, 0, A.length - 2), i = Math.floor(x); return mix(A[i], A[i + 1], x - i); };
const seasonPhi = t => PI * ss(T.summer1, T.winter1 + .4, t) + tab(TAB.Y, t);      // 0 = northern summer, PI = northern winter
const seasonL = t => { const f = PI / 2 * (1 - Math.cos(seasonPhi(t))); return V(-Math.cos(f), .12, Math.sin(f) + .25).normalize(); };
// beach
const moonDisc = t => t < T.up ? 1 - ss(T.isGone, T.goneEnd - .03, t) : ss(T.up + .2, T.up + 1.0, t);
const moonLight = t => t < T.up ? curve([[T.isGone, 1], [T.goneEnd + .4, .45], [T.darker, .45], [T.darker + 1, 0]], t) : moonDisc(t);
const highWater = t => t < T.high ? BEACH.hw0 : mix(BEACH.hw0, BEACH.hwAfter, ss(T.creep, T.creepEnd + .2, t));
const creepDown = t => BEACH.hw0 - highWater(t);
// "the tide climbs the beach twice a day": in the beach cut the water starts low and climbs the sand twice, peaking just after "climbs" and "twice" (a day in 1.3 s)
const tideClimb = t => t > T.climbs - .2 && t < T.sun ? -.09 + .21 * (Math.exp(-(((t - T.climbs - .3) / .24) ** 2)) + Math.exp(-(((t - T.twice - .3) / .24) ** 2))) : 0;
const waterLevel = t => { const base = t < T.high ? .05 : 0; return base + tideClimb(t) + .02 * Math.sin(TAU * t / 6.3) + .09 * Math.exp(-(((t - T.sea1 - .75) / .5) ** 2)) + .07 * Math.exp(-(((t - T.feet - .95) / .45) ** 2)) + .04 * Math.exp(-(((t - T.creep - .2) / .6) ** 2)) * (t > T.high ? 1 : 0); };
// the telephoto Moon view at the start and the end (u runs from the last seconds through 0 into the first seconds: frame 0 = last frame)
const PS = V(0, Hs(0, 5) + 1.6, 5);
const LOW = { fov: 30, pitch: -3 * D2R, dy: -1.12 };   // end of the opening pull-back: crouched 0.48 m above the sand
const HORIZ_EL = 2.76 * D2R;
// ending: the tilt-up lands on a field of view FE; the Moon then fills the screen by the end of "place" and the last push (1.15 -> 1) runs into frame one's push (1 -> .9)
const FE = 10, FP = 1.15, evFor = f => mix(MOON_EL, HORIZ_EL, clamp((f - 1) / 19));
const moonFov = u => { if (u >= 0) return u < T.look ? 1 - .1 * ss(0, T.look + .6, u) : logmix(1 - .1 * ss(0, T.look + .6, u), 20, ss(T.look, T.look + 1.9, u));
  const P = T.placeEnd - DUR; return u < P ? logmix(FE, FP, ss(T.disc2 - DUR, P, u)) : logmix(FP, 1, ss(P, 0, u)); };
const moonPix = u => 960 * Math.tan(MOON_ANG) / Math.tan(moonFov(u) / 2 * D2R);   // Moon's radius on screen in pixels
// dip through dark on the cuts between dark space and the bright day beach and from the winter beach back to the night: .2 s down, .35 s up
const DIP_CUTS = [T.noSeasons, T.steep, T.fiercer, T.up];
const dip = t => DIP_CUTS.reduce((a, c) => a * (t < c ? .1 + .9 * ss(0, .2, c - t) : .1 + .9 * ss(0, .35, t - c)), 1);
const mouseDx = t => { const r = Math.max(0, t - T.brk); return .2 * ss(T.dark, T.dark + .22, t) + .22 * r + .08 * r * r; };   // dodge on "dark", run on "break"
const dirYP =(yaw, pitch) => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

// ---------- shots ----------
const SHOTS = [['moon', 0], ['moon-over-sea', T.look], ['beach-feet', T.losing], ['waterline', T.feet], ['seasons-sky', T.seasons1], ['darker-night', T.first], ['hatchlings', T.baby], ['owl', T.owls], ['mouse', T.mice],
  ['earth-ocean', T.then], ['coast', T.coasts], ['tide-climb', T.climbs], ['sun-tide', T.sun], ['no-moon-tide', T.without], ['tide-line', T.high], ['tilt', T.but], ['drift', T.withoutIt],
  ['no-seasons', T.noSeasons], ['steep', T.steep], ['summer', T.fiercer], ['winter', T.harsher], ['back-to-sky', T.up], ['moon-close', T.disc2]];
const shotAt = t => { let s = SHOTS[0][0]; for (const [id, a] of SHOTS) if (t >= a) s = id; return s; };
const SPACE_SHOTS = new Set(['earth-ocean', 'coast', 'sun-tide', 'no-moon-tide', 'tilt', 'drift', 'steep']);

function beachState(t, id) {
  const day = ['no-seasons', 'summer', 'winter'].includes(id) ? 1 : 0, win = id === 'winter' ? ss(T.harsher, T.harsher + .8, t) : 0, sum = id === 'summer' ? ss(T.fiercer - .05, T.fiercer + .2, t) : 0;
  const now = id === 'tide-climb';   // today's beach, Moon still there: moonlit
  const ml = day ? 0 : now ? 1 : moonLight(t), md = day ? 0 : now ? 1 : moonDisc(t);
  BU.uWeed.value = id === 'tide-line' || now ? 1 : 0;   // the dark wrack line marks high water only in the tide shots
  BU.uT.value = t; BU.uMoonDisc.value = md; BU.uMoonL.value = ml; BU.uStar.value = mix(1, .35, ml); BU.uMilky.value = mix(1.15, .25, ml);
  BU.uAmb.value = 1.0; BU.uDay.value = day; BU.uSummer.value = sum; BU.uWinter.value = win;
  // the Sun: mid-height on the mild beach, high in the steep-lean summer (just above the frame, its glare spills in), low in the frame in winter
  const el = id === 'no-seasons' ? 42 : id === 'summer' ? 36 : mix(36, 9, win);
  const az = (id === 'summer' ? -16 : mix(-30, -12, win)) * D2R; BU.uSD.value.set(Math.sin(az) * Math.cos(el * D2R), Math.sin(el * D2R), -Math.cos(az) * Math.cos(el * D2R));
  BU.uSunL.value = day * mix(mix(1.0, 1.5, sum), .3, win);
  BU.uW.value = waterLevel(t); BU.uHW.value = highWater(t);
  sea.position.set(cam.position.x, BU.uW.value, cam.position.z); sky.position.copy(cam.position);
  moonKey.position.copy(MD).multiplyScalar(50); moonKey.intensity = ml * 1.6; sunKey.position.copy(BU.uSD.value).multiplyScalar(50); sunKey.intensity = BU.uSunL.value * 1.1;
  hemi.color.set(day ? (win ? '#8d95a6' : '#9db8e0') : '#41579a'); hemi.groundColor.set(day ? '#8a7a60' : '#2c261e'); hemi.intensity = day ? 1.3 : 2.2 + .8 * ml;
  fill.position.copy(cam.getWorldDirection(V(0, 0, 0))).negate().add(V(.3, .8, 0));
  fill.intensity = day ? 0 : 1.6; seaGlow.intensity = id === 'hatchlings' ? 1.6 : 0;
  grassMat.color.set(win ? '#e8edf2' : sum ? '#a88f58' : day ? '#8d9a5a' : '#8f9a70').lerp(new THREE.Color(win ? '#ffffff' : '#8d9a5a'), 0);
  snU.uT.value = t; snU.uA.value = win; snow.position.set(cam.position.x, cam.position.y - 3, cam.position.z - 6); snow.visible = win > .01;
  // "much darker": the horizon glow and the exposure go down on "darker"
  const dk = ss(T.darker, T.darker + 1, t);
  BU.uGlow.value = id === 'hatchlings' ? 2.2 : id === 'darker-night' ? mix(1, .55, dk) : 1;
  // exposure eases across the cuts instead of stepping (night 1.6 then 1.0 on "darker", telephoto Moon .8, day .64 to .78);
  // cuts between dark space and the bright day beach, and from the winter beach to the night beach, dip through dark (dip below)
  const tele = id === 'moon' || id === 'moon-close' || id === 'moon-over-sea';
  const kx = id === 'beach-feet' ? 1 - ss(T.losing, T.losing + 1.3, t) : id === 'back-to-sky' ? ss(T.up - .1, T.up + .5, t) : tele ? 1 : 0;
  const night = ['beach-feet', 'waterline', 'seasons-sky', 'darker-night'].includes(id) ? mix(1.6, 1.0, dk) : id === 'hatchlings' ? 1.8 : 1.3;
  // the fierce summer: a blinding sun just above the frame floods the top with glare
  glare.visible = sum > .01; glare.position.copy(cam.position).addScaledVector(BU.uSD.value, 100); glare.scale.setScalar(80); glare.material.opacity = .55 * sum;
  renderer.toneMappingExposure = (id === 'summer' ? mix(.8, .84, sum) : id === 'winter' ? mix(.8, .62, win) : day ? .64 : mix(night, .8, kx)) * dip(t);
  bloom.strength = day ? (id === 'winter' ? mix(.25, .12, win) : id === 'summer' ? mix(.25, .4, sum) : .25) : mix(.4, .22, kx);
}
function drawBeach(t, id) {
  // camera
  let pos, tgt, fov = 40, off = 175;
  if (id === 'moon' || id === 'moon-over-sea' || id === 'moon-close') {
    const u = t > DUR / 2 ? t - DUR : t; fov = moonFov(u); const ev = evFor(fov);
    // the pull-back ends crouched low on the beach: a wide strip of moonlit sand below the sea, the Moon high in the frame
    const k = id === 'moon-over-sea' ? ss(T.look + .3, T.look + 1.9, t) : 0; fov = mix(fov, LOW.fov, k);
    pos = PS.clone().add(V(0, LOW.dy * k, 0)); tgt = pos.clone().add(dirYP(0, mix(ev, LOW.pitch, k)).multiplyScalar(100)); off = 175;
  } else if (id === 'beach-feet') {   // from the low view, tilt down onto the sand as a wave surges up it on "the sea at your feet"
    const k = ss(T.losing, T.losing + 1.1, t); fov = mix(LOW.fov, 46, k);
    pos = PS.clone().add(V(0, LOW.dy, -.2 * ss(T.losing, T.feet, t))); tgt = pos.clone().add(dirYP(0, mix(LOW.pitch, -24 * D2R, k)).multiplyScalar(10));
  } else if (id === 'waterline') {    // cut on "feet": just above the wet sand, the swash rushes in toward the lens, then slides back
    const k = ss(T.feet, T.seasons1, t); fov = 50;
    pos = V(.35 - .12 * k, Hs(.35, 3.4) + .25 - .03 * k, 3.4); tgt = V(-.05 - .1 * k, .04, .2);
  } else if (id === 'seasons-sky' || id === 'darker-night') {   // cut on "seasons": standing, tilting up from the sea to the night sky
    const p = curve([[T.seasons1, -14 * D2R], [T.seasons1 + 1.0, -5 * D2R], [T.darker, -5 * D2R], [T.baby, -2 * D2R]], t); fov = 55;
    pos = PS.clone().add(V(0, 0, -.25 * ss(T.seasons1, T.baby, t))); tgt = pos.clone().add(dirYP(.12 * ss(T.seasons1, T.baby, t), p).multiplyScalar(10));
  } else if (id === 'hatchlings') {
    // three beats: low in front of the hatchlings as they crawl at the camera (heads and flippers seen at once); cut on "brighter" to behind them,
    // looking over their backs to the bright sea horizon; cut on "lose" to a higher view as strays turn
    const Hn = Hs(NX, NZ);
    if (t < T.brighter) { const s = ss(T.baby, T.brighter, t), C = turtleCentre(t); pos = C.clone().add(V(.13 - .05 * s, 0, -.36 + .04 * s)); pos.y = Hs(pos.x, pos.z) + .05; tgt = C.clone().add(V(-.01, 0, .03)); tgt.y = C.y + .05; fov = 40; }
    else if (t < T.lose) { const s = ss(T.brighter, T.lose, t), C = turtleCentre(t); pos = C.clone().add(V(.06 - .03 * s, 0, .4 - .06 * s)); pos.y = Hs(pos.x, pos.z) + .14; tgt = C.clone().add(V(-.03, 0, -.7)); tgt.y = Hn - .1; fov = 46; }
    else { // cut on "lose": raised, from the dune side: the group heads for the bright sea at the top, the strays swing round and crawl back inland
      const s = ss(T.lose, T.owls, t), C = turtleCentre(T.lose); pos = C.clone().add(V(.2 + .03 * s, 0, .4 + .05 * s)); pos.y = C.y + .15 + .02 * s; tgt = C.clone().add(V(-.07, 0, -.32)); tgt.y = C.y + .005; fov = 46; }
  } else if (id === 'owl') {   // three-quarter front view, low; the owl on its branch and the mouse on the sand in front are both in the frame
    const s = ss(T.owls, T.mice, t); pos = OWL_CAM0.clone().lerp(OWL_CAM1, s); tgt = OWL_TGT.clone(); fov = 52;
  } else if (id === 'mouse') {
    const k = ss(T.mice, T.mice + .8, t); pos = OWL_CAM1.clone().lerp(V(1.55, Hs(1.55, 10.25) + .26, 10.25), k);
    tgt = OWL_TGT.clone().lerp(V(MX + .05 + .7 * mouseDx(t), Hs(MX, MZ) + .08, MZ + .05), k); fov = mix(52, 38, k);
  } else if (id === 'tide-climb') {   // today, moonlit: the water climbs the sand, slides back, climbs again
    pos = V(2.2, Hs(2.2, 6.6) + 1.35, 6.6).add(V(-.15, 0, -.12).multiplyScalar(ss(T.climbs, T.sun, t))); tgt = V(-.4, .1, 2.0); fov = 46;
  } else if (id === 'tide-line') {
    pos = V(2.2, Hs(2.2, 6.6) + 1.35, 6.6).add(V(-.3, 0, -.25).multiplyScalar(ss(T.high, T.but, t))); tgt = V(-.4, .15, 2.2); fov = 46;
  } else if (id === 'no-seasons' || id === 'summer' || id === 'winter') {
    const k = ss(T.noSeasons, T.up, t); pos = V(2.6 - .5 * k, Hs(2.6, 15.6) + 1.45, 15.6 - .4 * k); tgt = V(-.6, id === 'no-seasons' ? .9 : 1.9, 3); fov = 48;
  } else { // back-to-sky: from the sand and the sea at your feet up to the sky, where the Moon returns
    // the tilt leads, the zoom follows, so the Moon is in the frame while it brightens in
    const k = ss(T.up, T.disc2 - .02, t), kp = ss(T.up, T.up + .8, t); fov = logmix(48, FE, k); const p = mix(-24 * D2R, evFor(fov), kp);
    pos = PS.clone(); tgt = pos.clone().add(dirYP(0, p).multiplyScalar(10));
  }
  lookUp(pos, tgt, null, off, fov); cam.near = .01; cam.far = 700; cam.updateProjectionMatrix();
  beachState(t, id);
  // the Moon: faces the camera, lit from behind the viewer (full Moon) with a slight side light for relief
  bMoon.position.copy(PS).addScaledVector(MD, MOON_DIST); bMoon.lookAt(PS); bMoon.visible = BU.uMoonDisc.value > .002;
  bMoon.material.uniforms.uA.value = BU.uMoonDisc.value; bMoon.material.uniforms.uB.value = 1.55;
  lightMoon(bMoon, PS.clone().sub(bMoon.position), PS.clone().sub(bMoon.position));   // full Moon: lit from straight behind the viewer, no dark rim
  // hatchlings
  const showT = id === 'hatchlings' || id === 'darker-night';
  for (const k of TURTLES) { const o = k.obj; o.visible = showT && t > k.te - .3; if (!o.visible) continue; const s = turtleState(k, t);
    o.position.set(s.x, Hs(s.x, s.z) - .016 * (1 - s.up), s.z); o.rotation.set(-.35 * (1 - s.up), -s.psi, 0);
    const ph = (t - k.te) * TAU * 1.5 + k.ph; k.obj.fl.forEach((f, i) => { const side = i < 2 ? 1 : -1, front = i % 2 === 0; f.rotation.y = side * (front ? .5 * Math.sin(ph + (side > 0 ? 0 : PI)) - .25 : .3 * Math.sin(ph + PI)); });
    o.body.position.y = .001 * Math.max(0, Math.sin(ph * 2)); }
  // owl: looks around, opens its wings on "hunt", folds them again
  const showO = id === 'owl' || id === 'mouse'; owl.visible = post.visible = showO;
  // owl: body turned three-quarters to the camera; on "hunt" the head swings round and down to the mouse on the sand, the body leans over and the wings lift a little
  // "struggle": the head swivels left and right searching (owls turn the head, not the eyes); on "hunt" it drops off the branch with wings spread
  // and lands on the spot where the mouse was; the mouse has dodged aside on "dark": a miss. Wings settle half-open, the head follows the mouse.
  const e = ss(T.hunt, T.dark + .2, t), fly = Math.sin(PI * e), spread = ss(T.hunt - .05, T.hunt + .2, t) * (1 - .6 * ss(T.dark + .3, T.mice + .4, t));
  const OP = V(OX, OY, OZ).lerp(OWL_LAND, e); OP.y += .1 * fly; owl.position.copy(OP);
  owl.rotation.set(-.85 * fly, -.4, 0); owl.scale.setScalar(1);
  owlShadow.position.set(OP.x, Hs(OP.x, OP.z) + .003, OP.z); owlShadow.material.opacity = .8 * (1 - .5 * fly);
  wings.forEach(w => { const flap = .32 * Math.sin((t - T.hunt) * 15) * fly; w.piv.rotation.set(0, 0, w.s * (mix(.1, 1.45, spread) + flap)); w.piv.scale.set(1, mix(1, 1.8, spread), 1); });
  const search = .95 * Math.sin(TAU * (t - T.owls) / (T.hunt - T.owls)) * (1 - ss(T.hunt - .1, T.hunt + .1, t));
  const follow = ss(T.dark + .1, T.dark + .5, t);
  owlHead.rotation.y = search + mix(0, -.15, ss(T.hunt, T.hunt + .2, t)) * (1 - follow) - .9 * follow;
  owlHead.rotation.x = mix(-.06, .7 * fly - .25, ss(T.hunt - .1, T.hunt + .2, t));
  // mouse: nibbles, then gets its break: runs off into the grass
  mouse.visible = showO; const run_ = Math.max(0, t - T.brk), dx = mouseDx(t);
  mouse.position.set(MX + dx, Hs(MX + dx, MZ) + .004 * Math.abs(Math.sin(run_ * 22)) * (run_ > 0 ? 1 : 0), MZ); mouse.rotation.y = .25 - .2 * ss(T.brk, T.brk + .3, t);
  mHead.rotation.z = .12 * Math.sin(t * 7) * (run_ > 0 ? 0 : 1) - .1; mLegs.forEach((l, i) => l.rotation.z = run_ > 0 ? .6 * Math.sin(run_ * 22 + (i % 2) * PI) : 0);
  tail.rotation.y = .2 * Math.sin(t * 3);
  grass.visible = ['owl', 'mouse', 'no-seasons', 'summer', 'winter'].includes(id); if (grass.visible) updateGrass(t);
  return BEACHS;
}
function drawSpace(t, id) {
  const tide = ['earth-ocean', 'coast', 'sun-tide', 'no-moon-tide'].includes(id);
  bloom.strength = .32; renderer.toneMappingExposure = dip(t);
  spaceStars.material.uniforms.uT.value = t;
  shell.visible = tide; marker.visible = tide; ghost.visible = false; ghostAx.visible = false; refG.visible = !tide; axis.visible = !tide; air.visible = !tide;   // the ocean shell takes the air glow's place, so a low bulge is not hidden in it
  sunCore.visible = sunHalo.visible = false;
  if (tide) {
    tiltG.rotation.set(0, 0, 0); spin.rotation.set(0, spinTide(t), 0); eU.uSun.value.copy(SUN_TIDE); eU.uSnowN.value = 72; eU.uSnowS.value = 62; eU.uAmb.value = 1.3;
    const A = tideAmp(t), axT = V(1, 0, 0).multiplyScalar(TIDE.moon * wMoon(t) + 1e-4).addScaledVector(SUN_TIDE.clone().negate(), TIDE.sun * wSun(t)).normalize();
    shU.uA.value = A; shU.uAx.value.copy(axT); shU.uR.value = 1.035 + .5 * A; shU.uOp.value = .45 + .55 * ss(T.water, T.water + .8, t);
    // the Moon arrives on "the Moon's pull" and leaves on the word "Moon" in "without the Moon"
    const mIn = ss(T.pull, T.pull + .8, t), mOut = ss(T.moonW, T.withoutMoonEnd, t), MP = V(2.5 + 1.6 * (1 - mIn), 0, 0);
    sMoon.position.copy(MP); sMoon.lookAt(0, 0, 0); sMoon.visible = mIn * (1 - mOut) > .003; sMoon.scale.setScalar(1 - .3 * mOut); sMoon.material.uniforms.uA.value = mIn * (1 - mOut); sMoon.material.uniforms.uB.value = 1.6;
    lightMoon(sMoon, SUN_TIDE, cam.position.clone().sub(MP));
    // "about half the force": the Sun's arrow comes with the Sun at half the Moon arrow's length; on "half" both arrows brighten for the comparison
    const cmp = Math.exp(-(((t - T.half - .35) / .35) ** 2));
    setArrow(moonArrow, V(1.42, 0, 0), V(1, 0, 0), .8 * ss(T.pull + .2, T.pull + .9, t), (1 - mOut) * (.85 + .15 * cmp));
    setArrow(sunArrow, V(-1.42, 0, 0), V(-1, 0, 0), .8 * TIDE.sun * ss(T.sunW, T.sunW + .35, t), 1);
    moonArrow.scale.set(1 + .5 * cmp, 1, 1 + .5 * cmp); sunArrow.scale.set(1 + .5 * cmp, 1, 1 + .5 * cmp);
    // the Sun: on the -x side (opposite the Moon, as at full Moon), at the Moon's drawn distance and size; it pops in on "Sun"
    const sIn = ss(T.sunW, T.sunW + .3, t), SP = V(-2.5, 0, 0);
    sunCore.position.copy(SP); sunCore.scale.setScalar(Math.max(sIn, .001)); sunCore.material.opacity = sIn; sunCore.visible = sIn > .003;
    sunHalo.position.copy(SP); sunHalo.scale.setScalar(1.6 * Math.max(sIn, .001)); sunHalo.material.opacity = .85 * sIn; sunHalo.visible = sIn > .003;
    sunGlow.visible = false;
    // marker: large, and it flashes exactly twice: under the near bulge on "climbs", under the far bulge on "twice"
    const pulse = mkPulse(t);
    const mo = ss(T.coasts, T.coasts + .3, t) * (1 - ss(T.sun + .4, T.sun + 1, t)); mkMat.opacity = mo; marker.visible = mo > .01; mkGlow.scale.setScalar(.22 + .4 * pulse); mkGlow.material.opacity = mo * (.25 + .6 * pulse);
    // ghost outline of the Moon + Sun ocean, frozen, while the real one sinks to the Sun's part alone
    const g0 = T.without - .05; ghU.uA.value = tideAmp(g0); ghU.uR.value = 1.035 + .5 * tideAmp(g0);
    ghU.uAx.value.copy(V(1, 0, 0).multiplyScalar(TIDE.moon * wMoon(g0) + 1e-4).addScaledVector(SUN_TIDE.clone().negate(), TIDE.sun * wSun(g0)).normalize());
    ghU.uOp.value = ss(T.moonW + .2, T.withoutMoonEnd + .3, t); ghost.visible = ghU.uOp.value > .01;
    // camera from above the North Pole; the Moon is at the top of the picture. Straight over the pole while the bulges grow, so neither is foreshortened;
    // in the Sun shots it moves over so the Sun sits below Earth, above the captions
    const c = curve([[T.then, 0], [T.stretch - .3, 0], [T.two, 1], [T.sun - .1, 1], [T.sunW + .5, 2]], t);
    const tg = V(c < 1 ? mix(.6, .45, c) : mix(.45, -.55, c - 1), 0, 0), dist = (c < 1 ? mix(14, 12.5, c) : mix(12.5, 16, c - 1)) - .9 * ss(T.then, T.stretch, t) * (1 - ss(T.sun - .1, T.sunW + .5, t));
    const dir = V(c < 1 ? mix(-.45, -.12, c) : -.12, 1, c < 1 ? mix(.32, .1, c) : .1).normalize();
    lookUp(tg.clone().addScaledVector(dir, dist), tg, V(1, 0, 0), 175, 30);
  } else {
    const th = tilt(t) * D2R; tiltG.rotation.set(0, 0, th); spin.rotation.set(0, tab(TAB.D, t), 0); const L = seasonL(t); eU.uSun.value.copy(L); eU.uAmb.value = 1.2;
    const ph = seasonPhi(t), sw = .5 * (1 - Math.cos(ph)), td = tilt(t); eU.uSnowN.value = 72 - td * sw * .95; eU.uSnowS.value = 64 - td * (1 - sw) * .6;
    const ax = ss(T.lean1, T.lean1 + .7, t); axis.scale.set(1, Math.max(ax, .001), 1); axisMat.opacity = ax; const nearUp = mix(1, ss(15, 28, td), ss(T.drift, T.drift + .5, t));   // no dashes or dots beside a near-upright rod: they fade out on the drift and back in only once the lean is wide
    refMat.opacity = .7 * ss(T.lean1 + .3, T.lean1 + 1, t) * nearUp; refG.visible = refMat.opacity > .01;
    const arcO = ss(T.deg - .1, T.deg + .5, t) * nearUp; setArc(th); arc.visible = arcO > .01; arcMat.opacity = arcO;
    // ghost of today's lean, from "without it" on, so the drift reads against it
    ghostAxMat.opacity = .38 * ss(T.withoutW + .2, T.withoutWEnd + .5, t); ghostAx.visible = ghostAxMat.opacity > .01;
    // the Sun's direction: its glow at the frame edge on the lit side, sweeping round with the year
    const sx = -Math.cos(PI / 2 * (1 - Math.cos(seasonPhi(t)))); sunGlow.visible = true; sunGlow.position.set(2.0 * sx, .5, .2); sunGlow.scale.setScalar(1.9);
    sunGlow.material.opacity = .45 * sx * sx * ss(T.but, T.but + .6, t);
    const mIn = ss(T.helps, T.helps + .7, t) * (1 - ss(T.withoutW, T.withoutWEnd - .05, t)), MP = V(.78, 1.12, 1.5);
    sMoon.visible = mIn > .003; sMoon.position.copy(MP); sMoon.lookAt(0, 0, 0); sMoon.scale.setScalar(.6 + .4 * mIn); sMoon.material.uniforms.uA.value = mIn; sMoon.material.uniforms.uB.value = 1.6; lightMoon(sMoon, L, cam.position.clone().sub(MP));
    moonArrow.visible = sunArrow.visible = false;
    const k = ss(T.withoutIt, T.noSeasons, t); lookUp(V(.15 * k, .25 + .1 * k, 9.6 - .5 * k), V(0, .02, 0), null, 175, 30);   // Earth a little higher, so the rod's ends clear the captions
  }
  spaceBack.position.copy(cam.position);
  return SPACE;
}

run({
  duration: DUR,
  shots: SHOTS,
  events: [[.05, 'shimmer', 'full Moon'], [T.look, 'whoosh', 'pull back over the sea'], [T.gone, 'whoosh', 'the Moon vanishes'], [T.sea1 + .6, 'whoosh', 'a wave washes up'],
    [T.baby + .2, 'pop', 'hatchlings crawl to the sea'], [T.hunt, 'whoosh', 'owl opens its wings'], [T.brk, 'tick', 'mouse runs off'], [T.then, 'whoosh', 'out to space'],
    [T.stretch, 'rise', 'bulges grow'], [P1, 'tick', 'coast under the first bulge'], [P2, 'tick', 'coast under the second bulge'], [T.climbs, 'whoosh', 'beach: the tide climbs'], [T.twice, 'rise', 'the tide climbs again'],
    [T.feet, 'whoosh', 'waterline'], [T.lose, 'whoosh', 'strays turn inland'], [T.dark, 'whoosh', 'the owl misses'], [T.sun, 'shimmer', 'the Sun'],
    [T.without, 'whoosh', 'the Moon goes'], [T.less, 'rumble', 'bulges sink'], [T.but, 'whoosh', 'tilted Earth'], [T.steady, 'tick', 'axis rocks'], [T.drift, 'rise', 'axis drifts'],
    [T.noSeasons, 'whoosh', 'mild beach'], [T.steep, 'rise', 'steep lean'], [T.fiercer, 'whoosh', 'harsh summer'], [T.harsher, 'shimmer', 'snow'], [T.up, 'whoosh', 'tilt up'], [T.up + .4, 'chime', 'the Moon is back']],
  draw3D: t => { const id = shotAt(t); return SPACE_SHOTS.has(id) ? drawSpace(t, id) : drawBeach(t, id); },
  overlay: () => {},
  selfCheck: () => {
    const out = [];
    if (!(TIDE_AFTER < .5 && TIDE_AFTER > .3)) out.push(`tides without the Moon must be less than half, about a third: ${TIDE_AFTER}`);
    const r1 = tideAmp(T.less + 1) / tideAmp(T.without - .1); if (!(r1 < .5 && r1 > .3)) out.push(`drawn bulges after/before = ${r1.toFixed(2)}`);
    if (Math.abs(mkWorldAz(P1)) > .02) out.push(`marked coast not under the Moon's bulge on "coasts": ${mkWorldAz(P1).toFixed(3)}`);
    if (Math.abs(Math.abs(mkWorldAz(P2)) - PI) > .02) out.push(`marked coast not under the far bulge on "tide": ${mkWorldAz(P2).toFixed(3)}`);
    if (P1 < T.turns + RAMP) out.push('coast reaches the bulge before Earth turns steadily');
    if (spinTide(P1 + .5) <= spinTide(P1)) out.push('Earth must turn west to east');
    { let n = 0, was = false; for (let t = T.climbs; t < T.sun; t += 1 / 30) { const on = tideClimb(t) > .06; if (on && !was) n++; was = on; } if (n !== 2) out.push(`beach tide climbs ${n} times, not twice`); }
    if (tideClimb(T.climbs + .3) < .08 || tideClimb(T.twice + .3) < .08) out.push('beach tide not high on "climbs" and "twice"');
    if (tideAmp(end('less')) > .5 * tideAmp(T.without - .1)) out.push('bulges not under half by the end of "less"');
    if (!(tilt(T.over2) > 44 && tilt(T.almost) < 2)) out.push(`drift must reach 45 deg on "further" and near 0 on "almost": ${tilt(T.over2).toFixed(1)}, ${tilt(T.almost).toFixed(1)}`);
    if (Math.abs(tilt(T.deg + .3) - TILT.now) > .01) out.push(`tilt on "degrees" is ${tilt(T.deg + .3)}`);
    for (let t = T.helps; t < T.withoutIt; t += .05) if (tilt(t) < TILT.min || tilt(t) > TILT.max) { out.push(`tilt ${tilt(t).toFixed(2)} at ${t.toFixed(2)} outside ${TILT.min}..${TILT.max} while the Moon holds it`); break; }
    if (tilt(T.almost + .2) > 3) out.push(`not almost upright on "almost no lean": ${tilt(T.almost + .2)}`);
    for (let t = 0; t < DUR; t += .05) if (tilt(t) > TILT.steep + 1e-9) { out.push('tilt beyond 45 deg'); break; }
    if (tilt(T.fiercer) < 40) out.push('not steep on "fiercer"');
    if (Math.abs(moonPix(0) - moonPix(-1e-9)) > .01 || Math.abs(moonFov(0) - moonFov(DUR - DUR)) > 1e-9) out.push('first and last Moon differ');
    if (moonPix(0) < 440 || moonPix(0) > 560) out.push(`Moon radius in frame one is ${moonPix(0).toFixed(0)} px`);
    if (moonDisc(T.goneEnd) > .02) out.push('Moon still there when "gone" ends');
    if (moonPix(T.placeEnd - DUR) < .8 * moonPix(0)) out.push(`Moon at the end of "place" only ${(moonPix(T.placeEnd - DUR) / moonPix(0)).toFixed(2)} of frame one`);
    { let n = 0, was = false; for (let t = T.coasts; t < T.climbs; t += 1 / 30) { const on = mkPulse(t) > .5; if (on && !was) n++; was = on; } if (n !== 2) out.push(`coast marker pulses ${n} times, not twice`); }
    if (ss(T.moonW, T.withoutMoonEnd, T.withoutMoonEnd) < 1) out.push('space Moon not gone by the end of "without the Moon"');
    if (wMoon(T.two - .01) > .35 || wMoon(end('two') + .3) < .99) out.push('bulges must grow on "two"');
    return [...out, ...grows('high-tide line creeping down', creepDown, T.high, T.but), ...grows('Moon size on screen at the end', t => moonPix(t - DUR), T.disc2, DUR),
      ...grows('hatchlings out', t => TURTLES.filter(k => t > k.te).length, T.baby, T.owls)];
  },
});
