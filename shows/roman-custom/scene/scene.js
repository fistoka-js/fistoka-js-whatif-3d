// Why Roman harbour concrete lasts. Full-screen ray-marched stone and water, plus instanced crystals, spray and grass.
// Everything is a pure function of t. Colours keep their meaning: seawater = teal, volcanic ash = dark brown,
// new crystals = pale and clear, lime = chalk white (LAND WALL AND LAB SAMPLE ONLY, never in the harbour wall).
// Shapes checked against:
//  - mortar of volcanic ash + lime + seawater round chunks of volcanic rock; plate-shaped ("platy") Al-tobermorite growing among a
//    lumpy binder: https://unews.utah.edu/articles/roman-concrete/ ; it sits in leached rims of volcanic fragments and in pores:
//    Jackson and others 2017, American Mineralogist 102, 1435 (abstract), doi 10.2138/am-2017-5993CCBY
//  - massive concrete piers standing in the sea at Cosa: https://archive.archaeology.org/online/features/cosa/
//  - the long harbour mole: Portus, concrete mole parts and one stretch of four layers of large travertine blocks: https://ostia-antica.org/portus/c002.htm ;
//    Caesarea, concrete joined by parallel masonry walls, filled, then topped and paved: https://library.biblicalarchaeology.org/sidebar/caesareas-mighty-harbor/
//    So: straight sides in squared stone courses, paved flat top, rubble concrete behind. This exact wall is a general picture, not one named site.
//  - city wall on land at Privernum: bright white, millimetre-scale lime lumps: https://news.mit.edu/2023/roman-concrete-durability-lime-casts-0106 ;
//    concrete faced with irregular limestone pieces (opus incertum): AJA 15 (1911), penelope.uchicago.edu/Thayer/E/Journals/AJA/15/2/Privernum*.html
import { THREE, run, look, V, ss, mix, clamp, curve, rng, label, arrow, proj, at, end, atPhrase, END, grows, cam, renderer, bloom, TAU, W, H } from '/starter/stage.js';
const DUR = +(END + 2.5).toFixed(2);

// ---------- cuts, all from the words: [id, start, seconds of blend, how] ----------
const G_ = .12, SH = [
  ['wave', 0, 0], ['modern', at('Seawater') - G_, .24, 'fade'], ['recipe', at('Here') - G_, .24, 'fade'],
  ['core', at('mixed'), .62, 'iris'], ['gap', atPhrase('Their flat crystals') - .1, .5, 'iris'],
  ['tear', atPhrase('So the water') - G_, .24, 'fade'], ['feed', atPhrase('ends up'), .5, 'iris'],
  ['land', atPhrase('Roman walls on land') - G_, .24, 'fade'], ['lab', atPhrase('In one lab') - G_, .24, 'fade'],
  ['press', atPhrase('Roman concrete is') - G_, .24, 'fade'], ['later', atPhrase('But long after') - G_, .3, 'fade'],
  ['storm', atPhrase('And after two') - .1, .6, 'iris']];
const start = id => SH.find(s => s[0] === id)[1], shotAt = t => SH.reduce((a, s) => t >= s[1] ? s[0] : a, 'wave');

// ---------- main quantities, keyed to the words ----------
const tMin = atPhrase('new minerals'), tFlat = atPhrase('flat crystals'), tGrip = end('into a grip'), tFeed = atPhrase('feeding it'), tKept = atPhrase('new crystals kept growing');
const GROW = [[tMin, 0], [end('start to grow'), .2], [tFlat, .24], [atPhrase('lock together'), .42], [tGrip, .74], [tFeed, .74], [end('feeding it'), .88], [tKept - .1, .88], [end('growing inside'), 1]];   // one crystal table for every harbour shot
const FLOW = [[atPhrase('Salt water'), -.15], [atPhrase('slowly dissolves'), 1.25]];                 // how far seawater has filtered in
const DISS = [[atPhrase('dissolves parts'), 0], [end('of the ash'), .75], [end('start to grow'), 1]];   // how far the ash rims have dissolved
const DAMAGE = [[atPhrase('ruins'), 0], [end('modern concrete'), 1]];                              // modern sea wall breaking up
const CRACK = [[atPhrase('crack opens'), 7], [atPhrase('crack opens') + .12, 1.2], [end('crack opens'), .32], [atPhrase('run straight'), .27], [end('those lumps'), -1.35], [end('brittle'), -1.6]];   // height of the crack tip on land
const WATER = [[atPhrase('water seeps'), 7], [atPhrase('water seeps') + .1, 1.2], [end('seeps in'), -.35], [end('some of the lime'), -1.3]];   // height of the water front in the crack
const LDISS = [[atPhrase('dissolves some'), 0], [end('some of the lime'), 1]];
const MILK = [[atPhrase('lime travels'), .12], [end('along the crack'), -1.25]];                         // lime carried down the crack
const SEAL = [[atPhrase('hardens again'), 0], [end('as new crystal'), 1]];
const INFLOW = t => { const a = start('feed'), q = Math.max(0, t - a); return q < .3 ? q * q / .6 : q - .15; };   // seawater rushing into the gap while it "feeds" the crystals
const LSEAL = [[atPhrase('sealed its'), 0], [atPhrase('within weeks'), 1]];
const LWATER = [[atPhrase('concrete with'), 1.25], [atPhrase('sealed its'), -1.25]];   // lab: water runs down the open crack first (they "ran water through the cracks": scientificamerican.com/article/ancient-roman-concrete-has-self-healing-capabilities)
const LOAD = [[atPhrase('concrete is actually'), 0], [atPhrase('weaker'), .3], [end('weaker'), .75], [end('most of ours'), 1]];
const STORM = [[start('storm'), .3], [atPhrase('storms'), 1], [atPhrase('helping'), .85], [DUR - .15, 0]];
// wave impacts: between two of them the swell travels exactly one wavelength; the last is the first one a full loop later
const IMP = (() => { const a = [[-.3, 1], [atPhrase('two thousand years') + .1, .8], [at('recipe') - .35, .8], [atPhrase('tearing'), 1.15], [atPhrase('storms') + .15, 1.35], [DUR - .3, 1]], out = [a[0]];
  for (let i = 1; i < a.length; i++) { const [t0] = a[i - 1], [t1, p] = a[i], n = Math.max(1, Math.round((t1 - t0) / 3.4)); for (let k = 1; k < n; k++) out.push([t0 + (t1 - t0) * k / n, .7]); out.push([t1, p]); } return out; })();
const swell = t => { let i = 0; while (i < IMP.length - 1 && t >= IMP[i + 1][0]) i++; const pv = i ? IMP[i - 1] : [IMP[IMP.length - 2][0] - DUR, IMP[IMP.length - 2][1]], nx = IMP[i + 1]?.[0] ?? IMP[1][0] + DUR;
  return { ph: i + (t - IMP[i][0]) / (nx - IMP[i][0]), tau: t - IMP[i][0], pow: IMP[i][1], seed: i, tau0: t - pv[0], pow0: pv[1], seed0: i ? i - 1 : IMP.length - 2 }; };
// the modern wall has its own wave: it strikes just before "ruins", then the cracks spread
const HIT = atPhrase('ruins') - .42, hitSwell = t => ({ ph: (t - HIT) / 3.4, tau: t - HIT, pow: 1.05, seed: .06, tau0: t - HIT + 3.4, pow0: .8, seed0: 3 });
// cracks in the modern wall: they start at one point, wander, fork, thin out, and stop before they meet another one, so they never close a shape
const CRACK_O = [-.55, 1.92], CRACK_L = 3.6, TREE = (() => { const r = rng(1234), segs = [], pts = [], todo = [[...CRACK_O, .80, 2.7, 1, 0], [...CRACK_O, -2.45, 2.3, .95, 0], [...CRACK_O, -1.05, 1.9, .75, 0]]; let id = 0;
  while (todo.length) { let [x, y, dir, len, w, s] = todo.shift(), a = dir, bend = 0; const me = id++, n = Math.round(len / .05);
    for (let i = 0; i < n; i++) { bend = bend * .6 + (r() - .5) * .55; if (r() < .14) a += (r() - .5) * 1.5; a = dir + (a - dir) * .88 + bend; const nx = x + Math.cos(a) * .05, ny = y + Math.sin(a) * .05, k = 1 - i / n;
      if (i > 7 && pts.some(p => p[3] !== me && Math.hypot(p[0] - nx, p[1] - ny) < .11)) break;
      segs.push([x, y, nx, ny, s, w * (.12 + .88 * k)]); x = nx; y = ny; s += .05; pts.push([x, y, s, me, w * k]);
      if (w > .25 && i > 3 && k > .2 && r() < .10) todo.push([x, y, a + (r() < .5 ? -1 : 1) * (.55 + .6 * r()), len * k * (.45 + .4 * r()), w * k * .62, s]); } }
  return { segs, pts }; })();
// pieces that break off, each on a crack that has already passed: x, y, size, moment on the damage scale 0..1
const SPALL = (() => { const a = []; for (const R of [.44, .34, .36, .28, .30]) { const p = TREE.pts.find(p => p[4] > .22 && p[0] > -1.45 && p[0] < .6 && p[1] > .75 && p[1] < 3.0 && p[2] > .15 && a.every(b => Math.hypot(b[0] - p[0], b[1] - p[1]) > (b[2] + R) * 1.25)); if (p) a.push([p[0], p[1], R, Math.min(.93, .44 + .11 * a.length)]); } return a; })();
// x, z, heading, length, colour, bobs per video. The big one is a merchant ship
const BOATS = [[-74, -23.5, .35, 17, [.50, .20, .12], 4], [-60, -34, 1.0, 9, [.16, .30, .42], 5], [-128, -26, 2.5, 13, [.44, .36, .26], 6]], LIGHTH = [-165, 0, -68];
const runUp = (tau, p) => p * 2.5 * ss(-.05, .42, tau) * (1 - ss(.45, 2.5, tau));

// ---------- shaders ----------
const COMMON = `precision highp float;precision highp int;
#define PI 3.14159265
#define TAU 6.2831853
const float DUR=${DUR.toFixed(3)};
uniform float T,uPh,uRun,uTau,uPow,uSeedK,uFoam,uStorm,uMod,uDam,uFlow,uDis,uGrow,uLight,uCr,uWa,uDi,uMk,uSe,uOpen,uCW,uClose,uScene,uLoad,uDay,uHi;
uniform mat4 IPV,PV;uniform vec3 CP;uniform sampler2D uSeed;uniform vec3 uL[26];uniform vec4 uRock[6];
varying vec2 vUv;
float sat(float x){return clamp(x,0.,1.);}
// whole-number hash: the usual float one rounds differently on two sides of a cell and leaves straight seams in the stone
vec3 h33(vec3 p){uvec3 v=uvec3(ivec3(floor(p+.5)))*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return vec3(v>>8u)/16777216.;}
float h21(vec2 p){return h33(vec3(p,7.)).x;}
vec2 h22(vec2 p){return h33(vec3(p,3.)).xy;}
float h31(vec3 p){return h33(p).x;}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}
float fbm(vec2 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<7;i++){if(i>=o)break;s+=a*n2(p);w+=a;p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s/w;}
float fbm3(vec3 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<6;i++){if(i>=o)break;s+=a*n3(p);w+=a;p=p.yzx*2.03+3.1;a*=.5;}return s/w;}
// distance to the nearest cell border, cell id, distance to the cell centre
vec2 gCtr;
vec4 vorE(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr,id;float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)*.86+.07-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 id=h22(n+mg+17.);gCtr=n+mg+h22(n+mg)*.86+.07;float f1=sqrt(md);md=8.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),r=g+h22(n+g)*.86+.07-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return vec4(md,id,f1);}
// 3D cells: nearest, second nearest, id
vec4 vor3(vec3 x){vec3 n=floor(x),f=fract(x),c=vec3(0.);float a=9.,b=9.;for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(i,j,k),r=g+h33(n+g)-f;float d=dot(r,r);if(d<a){b=a;a=d;c=n+g;}else if(d<b)b=d;}return vec4(sqrt(a),sqrt(b),h31(c+5.),h31(c+71.));}
vec3 ray(){vec4 w=IPV*vec4(vUv*2.-1.,1.,1.);return normalize(w.xyz/w.w-CP);}
void depthAt(vec3 p){vec4 c=PV*vec4(p,1.);gl_FragDepth=clamp(c.z/c.w*.5+.5,0.,1.);}
vec3 tuff(float a){return a<.30?vec3(.34,.24,.14):a<.52?vec3(.25,.165,.11):a<.72?vec3(.39,.31,.20):a<.88?vec3(.15,.13,.12):vec3(.31,.17,.115);}
float cell(vec2 x){vec2 n=floor(x),f=fract(x);float a=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)-f;a=min(a,dot(r,r)+.10*h21(n+g+3.));}return sqrt(a);}   // round spots
`;
const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

// ---- the harbour: pier, sea, sky (also the modern sea wall, uMod=1). 1 unit = 1 m ----
const HARB = COMMON + `
const vec3 SUN=vec3(.7733,.3673,.5170);
const float TOP=3.7,RX=.95,TR=5.,WR=6.;      // modern wall: top, end. Roman pier: top, width; it runs from x=-120 to x=30, sea face at z=0
uniform vec4 uSp[${SPALL.length}];                          // modern wall: pieces that break off (x, y, size, moment)
uniform sampler2D uCk;                        // modern wall: the branching crack (distance to it, length along it, width)
uniform vec4 uBt[3];                          // boats: x, z, half length as seen, mast height (for their reflections)
float burst(float x){float c=-.75+1.1*sin(uSeedK*2.3),s=.30+.95*exp(-pow((x-c)/1.15,2.))+.35*exp(-pow((x-c+2.6)/.8,2.));if(uMod<.5){x-=c;s=.22+1.25*exp(-pow(x/2.2,2.))+.95*exp(-pow((x+9.5)/2.4,2.))+.8*exp(-pow((x+19.)/2.6,2.));}return s;}   // where along the wall the wave lands hardest
float per(float w){return floor(w*DUR/TAU+.5)*TAU/DUR;}                                                 // whole turns per video: the sea loops
vec3 sky(vec3 d,bool cl){float h=max(d.y,0.);
 vec3 g=mix(vec3(1.42,.88,.44),vec3(.66,.66,.62),smoothstep(0.,.13,h));g=mix(g,vec3(.13,.32,.60),smoothstep(.07,.42,h));
 vec3 s=mix(vec3(.62,.42,.27),vec3(.17,.20,.25),smoothstep(0.,.16,h));float st=max(uStorm*.85,uMod*.0);
 g=mix(g,mix(vec3(.72,.76,.78),vec3(.42,.49,.56),smoothstep(0.,.5,h)),uMod);g=mix(g,s,st);
 if(cl){vec2 q=d.xz/(h+.16)*.9+vec2(sin(TAU*T/DUR),cos(TAU*T/DUR))*.5;float c=fbm(q*1.1,6),c2=fbm(q*1.1+vec2(.16,.10),5);float m=smoothstep(.46-.14*st,.74-.1*st,c);
  vec3 cc=mix(vec3(1.35,.92,.58),vec3(.40,.38,.44),sat(.5+(c2-c)*-4.+.2));cc=mix(cc,mix(vec3(.75,.55,.42),vec3(.12,.14,.18),sat(.6+(c-c2)*5.)),st);cc=mix(cc,vec3(.62,.66,.69)*(.8+.4*c),uMod);g=mix(g,cc,m*mix(.62,.88,max(st,uMod))*smoothstep(.0,.06,h));}
 return g;}
vec2 wdx(vec2 p,vec2 d,float f,float ts){float x=dot(d,p)*f+ts,w=exp(sin(x)-1.);return vec2(w,-w*cos(x));}
float chop(vec2 p,int it){float a=0.,f=1.,tm=1.6,w=1.,sv=0.,sw=0.;for(int i=0;i<26;i++){if(i>=it)break;vec2 d=vec2(sin(a),cos(a));vec2 r=wdx(p,d,f,T*per(tm)+float(i)*1.7);p+=d*r.y*w*.38;sv+=r.x*w;sw+=w;w*=.80;f*=1.19;tm*=1.075;a+=1232.399963;}return sv/sw;}
// every crest has its own height, length and bend; the change from one crest to the next happens in the trough, where the swell is zero
float swl(vec2 p){float P=p.y/7.5+uPh,id=mod(floor(P+.5),${(IMP.length - 1).toFixed(1)}),c=cos(PI*P);c*=c;float a=.28+1.05*n2(vec2(p.x*.093+id*17.37,id*3.1+.5))+.55*n2(vec2(p.x*.27+id*7.71,id*2.3+30.5));P+=c*(.44*(n2(vec2(p.x*.077+id*9.7,50.))-.5)+.10*(n2(vec2(p.x*.45+id*5.3,60.))-.5));return pow(.5+.5*cos(TAU*P),2.2)*a;}
float seaH(vec2 p,int it){float q=(1.-uMod)*smoothstep(-2.,-9.,p.y);return ((chop(p*1.05,it)-.42)*(.62+.62*uStorm)+swl(p)*(.38+.55*uStorm)*(1.+.9*exp(-max(p.y,0.)*.8))+.26*(.6+.6*uStorm)*(n2(p*vec2(.21,.15)+vec2(3.*sin(TAU*T/DUR),2.*cos(TAU*T/DUR)))-.5)*(1.-uMod))*mix(1.,.14,q)-.22;}   // behind the pier the harbour is calm
float lace1(vec2 p){vec2 w=vec2(fbm(p*1.3,3),fbm(p*1.3+9.,3));vec4 a=vorE(p*1.9+w*3.4),b=vorE(p*6.4+w*6.0+4.);float br=smoothstep(.25,.62,fbm(p*.9+w+20.,4));return sat((.40*(1.-smoothstep(.0,.30,a.x))+.40*(1.-smoothstep(0.,.40,b.x)))*(.40+.75*br)+.95*(fbm(p*11.,5)-.42)+.14*br);}
float lace(vec2 p){float k=T*18./DUR,f1=fract(k),f2=fract(k+.5);vec2 v=vec2(.25,.9);return mix(lace1(p-v*f2+5.3),lace1(p-v*f1),1.-abs(2.*f1-1.));}   // foam drifting off the wall, two overlapping loops
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
vec4 gC;float gS,gK,gB,gJ,gDs;vec2 gI;
// a piece that breaks off the modern wall: six straight sides. The falling mesh below uses the same numbers
float poly(vec2 q,float i,float R){float d=-9.;for(int k=0;k<6;k++){float f=float(k),a=f*TAU/6.+.32*sin(i*3.1+f*1.7);d=max(d,dot(q,vec2(cos(a),sin(a)))-R*(.82+.22*sin(i*5.3+f*2.9)));}return d;}
float smax(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
// squared stone in rows of .7 m: block number, centre, half length
vec3 blk(float x,float row){float L=1.15+.75*h21(vec2(row,41.)),o=h21(vec2(row,77.))*L,i=floor((x+o)/L);return vec3(i,(i+.5)*L-o,.5*L);}
bool gone(float i,float row,float cx){if(row<2.5||row>8.5)return false;vec2 c=vec2(cx,row*.7-.95);if(length((c-vec2(-.35,2.35))*vec2(.60,.85))<1.02)return true;
 return h21(vec2(i,row)+91.)<.03+.92*smoothstep(.54,.66,fbm(c*vec2(.20,.30)+13.,3))+.16*step(7.5,row);}
float dR(vec3 p){float b=box(p-vec3(-45.,TR-6.,-WR*.5),vec3(75.,6.,WR*.5)),fb=box(p-vec3(-45.,-4.08,-WR*.5),vec3(75.,4.,WR*.5+.5));gB=0.;gJ=1.;gC=vec4(9.,0.,0.,0.);gI=vec2(0.);
 if(min(b,fb)>.6)return min(b,fb)-.3;
 float ld=1.-smoothstep(16.,55.,gDs),nr=fbm3(p*3.3,3)-.5,nf=ld*(fbm3(p*8.,4)-.5);
 vec3 w=p+.16*(vec3(n3(p*4.),n3(p*4.+8.),n3(p*4.+19.))-.5);gC=vor3(w*vec3(3.1,3.7,3.1));float dm=min(gC.y-gC.x-.10,.66-gC.x+.12*gC.w)+.10*ld*(n3(p*11.)-.5);gC.y=dm;float lump=smoothstep(.0,.18,dm)*(gC.z>.30?.05+.17*gC.w:0.)+.10*nr+.07*nf,d;
 if(p.z>-.56){float row=floor((p.y+1.3)/.7),fy=(p.y+1.3)/.7-row;vec3 k=blk(p.x,row);float ex=k.z-abs(p.x-k.y),ey=.35-abs(fy-.5)*.7,dj=min(ex,ey)+.05*nr+.03*nf;bool ms=gone(k.x,row,k.y),nb;
  if(ex<ey){float i2=k.x+sign(p.x-k.y);nb=gone(i2,row,k.y+sign(p.x-k.y)*2.*k.z);}else{float r2=row+sign(fy-.5);vec3 k2=blk(p.x,r2);nb=gone(k2.x,r2,k2.y);}
  if(!ms){float h=h21(vec2(k.x,row)+7.),rr=.05+.09*h21(vec2(k.x,row)+29.);d=b+.15*h*h*h+.075*(1.-smoothstep(0.,rr,dj))+.05*(1.-smoothstep(.0,.03,dj))-.09*nr-.05*nf;if(nb)d=smax(d,-dj+.02,.07);gB=1.;gJ=dj;gI=vec2(k.x,row);}
  else{d=max(p.z+.47-lump,b);float sd=nb?dj+.12:length(max(vec2(dj,b),0.));d=min(d,max(sd,.03));}}
 else{vec2 s=vec2(p.x+.5*floor(p.z/.9),p.z)/vec2(1.3,.9),f=abs(fract(s)-.5);float dj=min((.5-f.x)*1.3,(.5-f.y)*.9)+.04*nr,h=h21(floor(s)+61.);d=b+.06*h+.06*(1.-smoothstep(0.,.05,dj))-.05*nr-.03*nf;gB=2.;gJ=dj;gI=floor(s)+300.;if(h>.90&&p.y>TR-.4){d=b+.16-lump*.6;gB=0.;}}
 fb-=.9*lump+.22*(fbm3(p*vec3(.7,1.,1.),2)-.5);if(fb<d){d=fb;gB=3.;}
 return d;}
float dW(vec3 p){if(uMod<.5)return dR(p);vec3 c=p-vec3(RX-9.,TOP-6.,-4.);gC=vec4(9.,1.,0.,0.);
 float b=box(c,vec3(8.95,5.95,3.95))-.05;vec2 q=vec2(p.x+p.z,p.y);
  float jn=min(abs(mod(q.x+.9,2.4)-1.2),abs(mod(p.y+.75,1.9)-.95));b+=.03*(1.-smoothstep(.0,.035,jn));
  vec2 th=vec2(mod(q.x+.9,1.2)-.6,mod(p.y+.75,.95)-.475);b+=.05*(1.-smoothstep(.045,.06,length(th)));
  // one crack runs out from the first break and forks, then pieces drop out along it and leave a rough broken face with rusty bars
  gK=0.;gS=0.;b-=.006*fbm3(p*9.,3);
  if(p.z>-.7&&b<.5&&uDam>0.){vec2 w=q+.05*(vec2(n2(q*6.),n2(q*6.+7.))-.5)+.018*(vec2(n2(q*23.),n2(q*23.+7.))-.5);vec3 ck=texture2D(uCk,(q+.016*(vec2(n2(q*27.),n2(q*27.+7.))-.5)-vec2(-3.2,-1.6))/6.4).xyz;
   float hw=ck.z*.030*smoothstep(0.,1.,sqrt(uDam)*${(CRACK_L * 1.2).toFixed(2)}-ck.y);gK=(1.-smoothstep(hw*.55,hw+.003,ck.x))*smoothstep(0.,.0025,hw);
   float rg=.05*(fbm(q*5.,3)-.5)+.025*(n2(q*23.)-.5),m=9.;for(int i=0;i<${SPALL.length};i++){vec4 s=uSp[i];float d=poly(w-s.xy,float(i),s.z)+rg;if(uDam>=s.w)m=min(m,d);}
   if(m<.3){float bar=min(abs(mod(q.x+.21,.46)-.23),abs(mod(q.y+.1,.52)-.26)),ag=vor3(p*9.).x,fl=p.z+.24-.11*(fbm(q*3.1,4)-.5)*2.-.05*smoothstep(.55,.2,ag);fl=min(fl,length(vec2(bar,p.z+.17))-.013);
    b=max(b,min(-m,fl));gS=smoothstep(.02,.0,m)*step(p.z,-.02);gI=vec2(bar,ag);}}
  return b+.02*gK;}
vec3 wallC(vec3 p,vec3 n,float dist){dW(p);vec4 c=gC;float ks=gS,kk=gK,B=gB,J=gJ;vec2 I=gI;float e=smoothstep(-.01,.05,c.y),f1=fbm3(p*9.,5),f2=fbm3(p*2.2+5.,4),low=smoothstep(-.1,.9,uRun+.4-p.y);
 vec3 a;float rough=1.;
 if(uMod>.5){a=vec3(.43,.44,.44)*(.80+.34*fbm3(p*3.,5))*(.93+.14*n3(p*42.));vec3 br=mix(vec3(.40,.385,.36),vec3(.27,.235,.20),smoothstep(.42,.30,I.y))*(.45+.95*fbm3(p*13.,4));br=mix(br,vec3(.21,.085,.035)*(.4+1.2*f1),smoothstep(.020,.013,I.x)*step(-.19,p.z));br=mix(br,br*vec3(.95,.62,.42),.6*smoothstep(.07,.02,I.x));a=mix(a*mix(1.,.86,smoothstep(.45,.75,f2)),br,ks);a*=1.-.85*kk;}
 else{vec3 mortar=vec3(.33,.28,.215)*(.40+.95*f1);{vec4 s=vor3(p*9.);mortar=mix(mortar,tuff(s.w)*.9,smoothstep(.40,.30,s.x)*step(.45,s.z)*.85);}vec3 rock=tuff(c.w)*(.5+1.*f1)*(.85+.4*n3(p*38.));a=mix(mortar,rock,e*step(.45,c.z));a*=mix(1.,.55,e*step(.30,c.z)*(1.-step(.45,c.z)));
  if(B>.5&&B<2.5){float h=h21(I+3.),g=h21(I+11.);a=mix(mix(vec3(.50,.42,.30),vec3(.40,.37,.32),h),vec3(.36,.25,.155),step(.72,g)*.75)*(.42+1.0*f1)*(.72+.5*h21(I+19.));a=mix(a,vec3(.17,.135,.10),smoothstep(.72,.80,n3(p*vec3(9.,15.,9.)))*.6);a*=mix(.38,1.,smoothstep(.0,.055,J));e=1.;}   // squared stone, each block its own shade
  a*=mix(1.,.62,smoothstep(.50,.72,f2)*.8);a=mix(a,vec3(.30,.27,.22)*(.6+.6*f1),.55*smoothstep(.45,.75,fbm3(p*vec3(3.2,.45,3.2)+2.,4)));
  a=mix(a,vec3(.46,.42,.20)*(.7+.5*f1),smoothstep(.62,.72,fbm3(p*3.1+31.,4))*.55*smoothstep(1.6,3.,p.y));c.y=B>.5&&B<2.5?1.:c.y;}
 float wet=max(smoothstep(2.5+1.2*(f2-.5),.9,p.y)*.75,low);
 float mg=smoothstep(1.55+2.4*(f2-.5),.45,p.y)*smoothstep(.27,.50,f1*.55+f2*.5+.14*n.y);a=mix(a,mix(vec3(.055,.10,.022),vec3(.20,.25,.045),n3(p*21.)*sat(.5+n.y))*mix(1.,.75,uMod),mg*(uMod>.5?.65:.92));
 float bar=smoothstep(.70,.78,n3(p*26.))*smoothstep(1.1,.5,p.y)*smoothstep(-.1,.3,p.y)*(1.-mg);a=mix(a,vec3(.55,.52,.46),bar*.6);
 a*=mix(1.,.50,wet);
 float sh=1.;{float t=.05;for(int i=0;i<12;i++){float d=dW(p+n*.03+SUN*t);sh=min(sh,.5+7.*d/t);t+=clamp(d,.035,.18);if(sh<.02)break;}sh=sat(sh);}
 float ao=(uMod>.5?1.-.6*kk:.55+.45*smoothstep(.0,.05,abs(c.y+.0)))*sat(.55+.5*n.z+.3*n.y+.3*n.x);
 vec3 sc=mix(mix(vec3(3.9,2.55,1.35),vec3(1.5,1.55,1.55),uMod),vec3(1.15,.92,.72),uStorm*.9),am=mix(mix(vec3(.50,.58,.72),vec3(.85,.90,.94),uMod),vec3(.34,.40,.50),uStorm*.7);
 float nl=max(dot(n,SUN),0.);vec3 col=a*(sc*nl*sh+am*ao*(.7+.4*n.y)+vec3(.55,.36,.18)*max(-n.y*.4+.25,0.)*ao*(1.-uMod));
 vec3 v=normalize(CP-p),r=reflect(-v,n);float fr=pow(1.-max(dot(n,v),0.),4.);col+=wet*(sky(vec3(r.x,abs(r.y),r.z),false)*(.05+.35*fr)*ao+sc*pow(max(dot(n,normalize(v+SUN)),0.),60.)*.30*sh);
 // water thrown up the wall falls back as one thin film: the top edge sinks, the film thins, fine streaks run down with it
 float x=p.x-(uMod>.5?p.z:0.),top=uRun*(uMod>.5?1.:1.45)*burst(x)*(.55+.8*fbm(vec2(x*1.3+uSeedK*7.,uSeedK),4)),up=smoothstep(top+.05,top-1.3,p.y),fall=(p.y-p.z)*.55+uTau*1.5+1.1*uTau*uTau;
 float th=.62*fbm(vec2(x*7.+.5*fbm(p.xy*1.7,3),fall*.8+uSeedK*3.),5)+.38*fbm(vec2(x*21.,fall*1.9+uSeedK),4),thin=smoothstep(.15,1.9,uTau);
 float br=.35+.65*smoothstep(.40,.66,fbm(vec2(x*2.3+3.,fall*1.5),4)),sheet=up*br*smoothstep(mix(.26,.52,thin),mix(.80,.95,thin),th)*(1.-smoothstep(.9,2.2,uTau))*mix(.80,.42,thin);   // broken up along its fall, never a solid band
 vec3 wc=mix(vec3(.50,.60,.66),vec3(1.30,1.10,.86)*(uMod>.5?.8:1.),sat(nl*sh*1.3+.10));wc=mix(wc,vec3(.62,.66,.70),uStorm*.6);
 col=mix(col,col*.72+wc*.10,up*.6*(1.-smoothstep(1.5,3.,uTau)));col=mix(col,wc*(.62+.6*th),sheet);return col;}
// what the calm harbour water mirrors: lighthouse, then boats, each as a flat shape facing the camera
vec3 mirror(vec3 p,vec3 r,vec3 c){vec2 o=vec2(${LIGHTH[0]}.,${LIGHTH[2]}.),dv=normalize(o-CP.xz);float t=dot(o-p.xz,dv)/max(dot(r.xz,dv),.01);vec3 h=p+r*t;float s=dot(h.xz-o,vec2(-dv.y,dv.x));
 c=mix(c,vec3(.95,.78,.58),.85*smoothstep(.8,-.8,abs(s)-mix(4.6,3.,sat(h.y/27.)))*smoothstep(35.,31.,h.y));c=mix(c,vec3(.34,.27,.20),.7*smoothstep(3.,-3.,abs(s)-20.)*smoothstep(4.5,2.5,h.y));
 for(int i=0;i<3;i++){vec4 b=uBt[i];dv=normalize(b.xy-CP.xz);t=dot(b.xy-p.xz,dv)/max(dot(r.xz,dv),.01);if(t<0.)continue;h=p+r*t;s=dot(h.xz-b.xy,vec2(-dv.y,dv.x));
  c=mix(c,vec3(.13,.085,.06),.9*max(smoothstep(.5,-.5,abs(s)-b.z)*smoothstep(b.z*.42,b.z*.26,h.y),.6*smoothstep(.45,.1,abs(s))*smoothstep(b.w,b.w-1.,h.y)));}
 return c;}
void main(){vec3 rd=ray(),ro=CP;float tw=1e5,hq=0.;vec3 col=vec3(0.);
 // wall: box bounds, then march
 {bool md=uMod>.5;vec3 mn=(md?vec3(RX-18.4,-1.6,-8.4):vec3(-120.,-1.2,-WR-.1))-ro,mx=(md?vec3(RX+.5,TOP+.5,.5):vec3(30.,TR+.25,.95))-ro;vec3 a=mn/rd,b=mx/rd,lo=min(a,b),hi=max(a,b);float t0=max(max(lo.x,lo.y),max(lo.z,0.)),t1=min(hi.x,min(hi.y,hi.z));
  if(t0<t1){float t=t0,d=9.;for(int i=0;i<150;i++){gDs=t;d=dW(ro+rd*t);if(d<.0009*t){tw=t;break;}t+=d*.70;if(t>t1)break;}if(tw>1e4&&t<t1&&d<.15)tw=t;}gDs=min(tw,t1);}
 // sea: march down through the wave band
 float ts=1e5;float hiB=1.8+1.9*uStorm;if(rd.y<.02||ro.y<hiB){float t=max(0.,(ro.y-hiB)/max(-rd.y,1e-4)),st=0.;for(int i=0;i<90;i++){vec3 p=ro+rd*t;float d=p.y-seaH(p.xz,12);if(d<.004*(1.+t*.1)){ts=t;break;}t+=max(d*.62,.004)*(1.+t*.01);if(t>140.||p.y>hiB+.1&&rd.y>0.)break;}if(ts>1e4&&rd.y<-.0005)ts=min(ro.y/-rd.y,uMod>.5?160.:4000.);}
 float td=1e4;
 if(tw<ts&&tw<1e4){td=tw;vec3 p=ro+rd*tw;vec2 e=vec2(1.,-1.)*max(.0035,.0011*tw);vec3 n=normalize(e.xyy*dW(p+e.xyy)+e.yyx*dW(p+e.yyx)+e.yxy*dW(p+e.yxy)+e.xxx*dW(p+e.xxx));col=wallC(p,n,tw);}
 else if(ts<1e4){td=ts;vec3 p=ro+rd*ts;float e=.006+.0014*ts;int it=26;float h0=seaH(p.xz,it);vec3 n=normalize(vec3(h0-seaH(p.xz+vec2(e,0.),it),e,h0-seaH(p.xz+vec2(0.,e),it)));n=normalize(mix(n,vec3(0.,1.,0.),sat(ts/170.)*.9));
  hq=(1.-uMod)*smoothstep(-5.,-9.,p.z);if(hq>0.){vec2 q=p.xz*.62;float c0=chop(q,9);n=normalize(mix(n,vec3(c0-chop(q+vec2(.12,0.),9),.22,c0-chop(q+vec2(0.,.12),9)),hq));}   // behind the pier: small ripples, not swell
  vec3 r=reflect(rd,n);if(r.y<0.)r.y=-r.y;float fr=.02+.98*pow(1.-max(dot(n,-rd),0.),5.);vec3 rf=sky(r,true);if(hq>0.)rf=mix(rf,mirror(p,r,rf*vec3(.66,.80,.86)),hq);
  {float tz=-p.z/r.z;vec3 q=p+r*tz;if(r.z<-.01&&p.z>0.&&q.x<(uMod>.5?RX+.1:30.)&&q.y<(uMod>.5?TOP:TR))rf=mix(rf,mix(vec3(.36,.27,.17),vec3(.34,.35,.35),uMod)*(.55+.7*n2(q.xy*vec2(3.,2.)))*mix(1.,.45,uStorm),.68);}
  float hh=sat((h0+.35)*1.05);vec3 body=mix(vec3(.004,.040,.050),vec3(.03,.24,.235),hh*hh)*(1.+.7*max(dot(n,SUN),0.));body+=vec3(.05,.33,.27)*pow(hh,3.)*pow(sat(1.-abs(dot(n,rd))),1.5)*.9;body=mix(body,body*vec3(.75,.80,.85),uStorm);body=mix(body,body*vec3(.85,1.,1.1),uMod);
  if(uMod<.5){body*=mix(1.5,.80,uStorm);fr=min(fr,.62);body=mix(body,vec3(.015,.13,.15)*mix(1.,.5,uStorm),hq);}col=mix(body,rf,fr*.92);col+=mix(vec3(6.,3.7,1.7),vec3(1.2),max(uMod,uStorm*.7))*pow(max(dot(r,normalize(vec3(.62,.20,-.62))),0.),260.)*.55*(1.-uMod);
  bool md=uMod>.5;float sea=md?1.:smoothstep(-1.,.0,p.z),nr=(md&&p.x>RX?exp(-max(max(p.z,0.)*.62,(p.x-RX)*.9)):exp(-max(p.z,0.)*.55))*sea,cr=smoothstep(.50,.80,swl(p.xz))*smoothstep(.30,.75,h0+.25*uStorm)*sea;
  float lz=md?1.:.35+.75*burst(p.x),F=sat(nr*(.36+.60*uFoam*lz)+cr*(.34+.25*uStorm)+.04+.05*uStorm)*(1.-sat(ts/90.))*max(sea,.25),l=lace(p.xz*1.1),bub=smoothstep(.10,.50,cell(p.xz*13.))*.35+.65*fbm(p.xz*21.,3);
  // thin foam is see-through lace, thick foam is churned and bubbly
  float fo=smoothstep(1.0-F,1.62-F,l+.10*n.y)*(.40+.85*bub);fo=max(fo,smoothstep(.62,1.25,nr*(.45+.75*uFoam*lz)+.60*(l-.4)+.25*(bub-.5)));fo=sat(fo);
  vec3 fc=mix(vec3(.50,.60,.66),mix(vec3(1.45,1.16,.86),vec3(.95),uMod),sat(max(dot(n,SUN),0.)*1.35))*mix(1.,.62,uStorm)*(.62+.62*bub);col=mix(col,fc,fo*.92);
  col=mix(col,sky(normalize(vec3(rd.x,.015,rd.z)),false),sat(1.-exp(-ts*mix(.0042,.011,uMod)))*.9*(1.-.65*hq));}
 else{col=sky(rd,true);float az=rd.x/-rd.z;float hl=.030+.030*fbm(vec2(az*5.+3.,1.),4)*smoothstep(.75,.0,az)+.018*n2(vec2(az*22.,4.));   // far headland in haze
  if(uMod<.5){float ph=atan(-rd.z,-rd.x),k=smoothstep(.10,.34,ph);hl=k*(.022+.075*fbm(vec2(ph*4.+2.,1.),5))-.012;float u=ph*78.,id=floor(u),hh=.006+.012*h21(vec2(id,2.)),f=fract(u);   // the far side of the harbour: hills, and a small town at the water
   vec3 land=mix(vec3(.40,.33,.27),vec3(.58,.46,.37),sat(rd.y/.06));if(rd.y<hl&&rd.y>-.02)col=mix(col,land*mix(1.,.42,uStorm)*(.85+.3*fbm(vec2(ph*60.,rd.y*90.),3)),.80);
   if(k>.3&&h21(vec2(id,9.))>.30&&rd.y<hh&&rd.y>-.02&&f>.06){vec3 w=mix(vec3(.95,.80,.62),vec3(.72,.50,.36),h21(vec2(id,5.)))*(f>.62?.62:1.);w=mix(w,vec3(.55,.27,.17),smoothstep(hh-.0035,hh-.003,rd.y));col=mix(col,w*mix(1.,.38,uStorm),.78);}}
  else if(rd.y<hl&&rd.y>-.01)col=mix(col,mix(vec3(.62,.46,.36),vec3(.45,.50,.54),uMod)*mix(1.,.45,uStorm),.72);td=300.;}
 col=mix(col,sky(vec3(rd.x,.05,rd.z),false),.30*sat(td/160.)*(1.-.6*hq));
 float vg=length(vUv-vec2(.5,.58));col*=1.07-.5*vg*vg;depthAt(ro+rd*min(td,300.));gl_FragColor=vec4(clamp(col*uLight,0.,20.),1.);}`;

// ---- inside the harbour concrete: a broken face of pale mortar, ash shards, rock chunks and pores. 1 unit = one ash grain ----
const CORE = COMMON + `
vec4 sd(vec2 n){return texelFetch(uSeed,ivec2(int(mod(n.x,64.)),int(mod(n.y,64.))),0);}
float gE,gT,gN,gI,gR,gF,gC2,gG;vec2 gM;
float hC(vec2 p){vec2 n=floor(p),f=fract(p),mg=vec2(0.),mr=vec2(0.);float md=8.;vec4 me=vec4(0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j);vec4 s=sd(n+g);vec2 r=g+s.xy-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;me=s;}}
 float e=8.,nt=0.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j);vec4 s=sd(n+g);vec2 r=g+s.xy-f;if(dot(mr-r,mr-r)>1e-5){float d=dot(.5*(mr+r),normalize(r-mr));if(d<e){e=d;nt=s.z;}}}
 gM=n+mg;gT=me.z;gN=nt;gI=me.w;float f3=fbm(p*5.,4);gF=f3;vec2 pk=p*5.5+.5*(vec2(n2(p*9.),n2(p*9.+4.))-.5);gC2=cell(pk);gG=h21(floor(p*2.)+3.);
 gR=9.;for(int i=0;i<6;i++){vec2 q=p-uRock[i].xy;float a=atan(q.y,q.x);float d=length(q)-uRock[i].z*(.86+.16*sin(a*3.+uRock[i].w*6.)+.09*sin(a*5.+uRock[i].w*17.)+.04*sin(a*11.));gR=min(gR,d);}
 // the binder is one connected body: only the ash grains shrink, and a wall of binder always stays between two of them
 bool ash=gT<.52;float ew=e+.07*(n2(p*5.+vec2(31.4,8.7))-.5)+.045*(n2(p*14.+vec2(3.3,12.1))-.5);gE=ash?ew-.085-uDis*(.085+.13*n2(p*3.1+3.)*(.6+.8*gI)):.2;gN=ash?smoothstep(.062,.035,ew):1.;
 float h;if(gR<-.0)h=.12+.26*smoothstep(0.,.45,-gR)*fbm(p*2.2,5)-.09*smoothstep(.30,.20,gC2);
 else{mat2 ro=mat2(.8,.6,-.6,.8);float bind=.02+.20*f3+.05*n2(ro*p*17.)+.05*smoothstep(.36,.22,gC2);h=bind;
  if(ash){float dome=smoothstep(-.02,.30,gE),body=-.02+.16*dome+.17*fbm(ro*p*2.6+gI*9.,6)-.22*smoothstep(.33,.20,gC2)*smoothstep(.0,.08,gE);h=max(mix(-.50,bind,gN),mix(-.50,body,smoothstep(-.02,.045,gE)));}
  vec4 po=vorE(p*.8+40.);if(po.y>.70&&!ash)h=mix(h,-.45,smoothstep(.22,.13,po.w+.12*(f3-.5)+.4*smoothstep(.16,.04,e)+.4*smoothstep(.16,.02,gR)));h=mix(h,-.42,smoothstep(.045,.0,gR));}
 return h;}
float wetA(vec2 p){return smoothstep(0.,.07,uFlow-((4.6-p.y)/9.2+.24*(fbm(p*.9+3.,3)-.5)));}                     // seawater arrives from above, thread by thread
void main(){vec3 rd=ray(),ro=CP;float zt=.36,t=(zt-ro.z)/rd.z,h=0.;vec3 p=ro+rd*t;float dt=(.92/48.)/-rd.z;
 for(int i=0;i<48;i++){h=hC(p.xy);if(p.z<h)break;p+=rd*dt;}for(int i=0;i<5;i++){dt*=.5;p+=rd*(p.z<hC(p.xy)?-dt:dt);}
 float wl=-.13,w=wetA(p.xy),dist=length(p-ro),e=max(.004,.0011*dist);bool wt=false;h=hC(p.xy);vec3 pw=p;
 float E=gE,Ty=gT,Id=gI,R=gR,F3=gF,C2=gC2,Bn=gN;vec3 n=normalize(vec3(h-hC(p.xy+vec2(e,0.)),h-hC(p.xy+vec2(0.,e)),e));
 vec2 pz=p.xy+p.z*vec2(.83,-1.1);float f=fbm(pz*13.,5),ff=n2(pz*46.);vec3 a;float gl=.1;                 // depth in the noise: no stretched streaks on steep sides
 if(R<0.){float k=fbm(p.xy*2.3+uRock[0].w,4);a=mix(vec3(.40,.265,.14),vec3(.52,.40,.25),k)*(.55+.85*f);a*=vec3(.80,.74,.70);a=mix(a,vec3(.10,.075,.06),smoothstep(.32,.24,C2)*.8);a=mix(a,vec3(.62,.54,.40),smoothstep(.24,.16,cell(p.xy*4.+20.))*.7);}
 else if(Ty<.52&&E>-.02){a=mix(vec3(.080,.064,.058),vec3(.150,.105,.080),Id)*(.30+1.4*f)*(.75+.5*ff);a+=vec3(.26,.11,.025)*smoothstep(.12,.0,E)*(.15+.85*uDis);gl=.22;a+=vec3(.55,.42,.25)*uHi*(.10+.45*smoothstep(.07,.015,abs(E-.03)));}
 else{a=vec3(.36,.29,.205)*(.40+1.*f)*(.85+.3*ff);a=mix(a,mix(vec3(.16,.10,.06),vec3(.36,.26,.16),n2(p.xy*4.)),smoothstep(.34,.26,C2)*.85);}
 vec3 L=normalize(vec3(-.55,.62,.62));float sh=1.;for(int i=1;i<11;i++){float s=float(i)*.035;sh=min(sh,.5+14.*(p.z+L.z*s-hC(p.xy+L.xy*s))/ (1.+s*10.));}sh=sat(sh);
 float ao=smoothstep(-.60,.10,p.z)*.85+.15,nl=max(dot(n,L),0.);vec3 vd=-rd;
 vec3 col=a*(vec3(2.9,2.45,1.9)*nl*sh+vec3(.42,.52,.62)*ao*(.6+.4*n.y)+vec3(.5,.28,.12)*max(dot(n,normalize(vec3(.7,-.5,.4))),0.)*ao);
 col+=gl*vec3(1.4,1.25,1.05)*pow(max(dot(n,normalize(L+vd)),0.),50.)*sh*.8;
 if(p.z<wl&&w>0.){vec3 q=ro+rd*((wl-ro.z)/rd.z);float tt=T*1.1;vec2 fl=vec2(.12*sin(q.y*3.),1.)*tt*.55;float r1=n2(q.xy*7.+fl*2.2),r2=n2(q.xy*7.+vec2(.12,0.)+fl*2.2),r3=n2(q.xy*7.+vec2(0.,.12)+fl*2.2);vec3 wn=normalize(vec3((r1-r2)*1.4,(r1-r3)*1.4,1.));
  float dp=sat((wl-p.z)*3.2);vec3 wc=mix(col*vec3(.45,.85,.88),vec3(.008,.17,.23),.35+.6*dp);wc+=vec3(.07,.40,.47)*pow(sat(r1*1.25),4.)*1.1;wc+=vec3(1.6,1.9,2.)*pow(max(dot(wn,normalize(L+vd)),0.),90.);
  wc+=vec3(.50,.26,.08)*uDis*(1.-uDis*.55)*1.1*smoothstep(.40,.10,cell(q.xy*15.+fl*3.))*(Ty<.52?1.:.2)*step(0.,R);wc=mix(wc,vec3(.24,.17,.09),(Ty<.52?.42:.0)*step(0.,R)*uDis*(1.-uDis*.6)*smoothstep(-.20,.0,E));   // ash going into solution
  col=mix(col,wc,w*.94);}
 col*=1.-.22*w*step(wl,p.z)*step(0.,R);
 float vg=length(vUv-vec2(.5,.60));col*=1.10-.95*vg*vg;depthAt(p);gl_FragColor=vec4(clamp(col*uLight,0.,20.),1.);}`;

// ---- one gap between two ash shards, full of seawater; the plates are instanced on top ----
const GAPS = COMMON + `
float gV;
float dG(vec3 p){float w=.66+.20*sin(p.y*1.7+.6)*.5+.10*p.z;float a=p.x+w+.28*(fbm3(p*1.5,4)-.5),b=-(p.x-w-.04)+.28*(fbm3(p*1.5+vec3(9.),4)-.5);float bk=p.z+1.75-.9*(fbm3(p*vec3(1.2,1.2,.5)+3.,3)-.4);
 float d=min(min(a,b),bk);vec4 v=vor3(p*4.2);gV=smoothstep(.36,.22,v.x)*step(.45,v.z);d+=.10*gV;return d-.035*(fbm3(p*9.,3)-.5);}
void main(){vec3 rd=ray(),ro=CP;float t=1.2,d=0.;for(int i=0;i<80;i++){d=dG(ro+rd*t);if(d<.0025)break;t+=d*.65;if(t>12.)break;}
 vec3 p=ro+rd*t;vec2 e=vec2(1.,-1.)*.004;vec3 n=normalize(e.xyy*dG(p+e.xyy)+e.yyx*dG(p+e.yyx)+e.yxy*dG(p+e.yxy)+e.xxx*dG(p+e.xxx));dG(p);float ve=gV;
 float f=fbm3(p*8.,5),side=smoothstep(-1.3,-.6,p.z);vec3 a=mix(vec3(.13,.075,.042),vec3(.33,.18,.075),f)*(.6+.8*n3(p*30.));a=mix(a,vec3(.42,.33,.21)*(.5+.7*f),smoothstep(.55,.7,fbm3(p*2.+7.,3))*.6);a*=1.-.6*ve;
 vec3 L=normalize(vec3(-.25,.85,.55)),L2=normalize(vec3(.6,-.1,.8));float ca=pow(1.-abs(2.*n2(p.xz*3.+vec2(p.y*.8,T*.35)+.6*n2(p.xy*2.+T*.2))-1.),6.);
 vec3 col=a*(vec3(2.1,2.3,2.2)*max(dot(n,L),0.)*(.8+1.1*ca)+vec3(1.5,1.05,.65)*max(dot(n,L2),0.)*side+vec3(.20,.38,.44)*(.7+.3*n.y));
 col+=vec3(.9,1.1,1.1)*pow(max(dot(n,normalize(L-rd)),0.),40.)*.35;
 float z=sat((3.9+1.*0.-(p.z+3.2))/3.2);float fog=1.-exp(-max(1.1-p.z,0.)*.62);vec3 wt=mix(vec3(.010,.105,.135),vec3(.06,.36,.40),sat(.42+.30*p.y+.25*fbm(p.xy*1.4+vec2(0.,T*.1),3)));col=mix(col,wt,fog*.80);
 float sb=pow(sat(fbm(vec2((vUv.x-.5)*7.+(1.-vUv.y)*1.6+T*.05,vUv.y*.6),4)*1.5-.45),2.);col+=vec3(.09,.30,.33)*sb*vUv.y*.9;                       // light falling through the water
 float vg=length(vUv-vec2(.5,.60));col*=1.10-.9*vg*vg;depthAt(p);gl_FragColor=vec4(clamp(col*uLight,0.,20.),1.);}`;

// ---- crack with lime lumps: shared by the land wall and the lab sample. p in 10 cm; lumps 0 and 1 sit on the crack ----
const CRK = `
float cx(float y){return .11*(n2(vec2(y*2.1,3.))-.5)+.030*(abs(fract(y*2.3+.3)-.5)*4.-1.)+.022*(n2(vec2(y*19.,8.))-.5);}
float lumpD(vec2 p,out float id){float m=9.;id=0.;for(int i=0;i<26;i++){vec3 L=uL[i];if(i<2)L.x+=cx(L.y);vec2 q=p-L.xy;if(abs(q.x)>L.z*1.5||abs(q.y)>L.z*1.5)continue;float a=atan(q.y,q.x),s=float(i)*2.4;float d=length(q)-L.z*(.88+.12*sin(a*2.+s)+.08*sin(a*5.+s*3.)+.04*sin(a*9.+s));if(d<m){m=d;id=float(i);}}return m;}
// x: signed distance to the crack wall (inside < 0), y: half width here, z: fill of new crystal 0..1, w: water 0..1
vec4 crack(vec2 p,float ld){float y=p.y,tip=smoothstep(uCr,uCr+.38,y),w=uCW*.019*(.62+.75*n2(vec2(y*7.,1.)))*tip*uOpen,in1=smoothstep(.05,-.10,ld);
 w+=in1*tip*uOpen*uDi*uCW*(.030+.085*smoothstep(.2,.8,.7*n2(p*8.+4.)+.3*n2(p*21.)));   // the water eats smooth hollows into the lime on both sides
 float x=p.x-cx(y),d=abs(x)-w-.0035*(n2(p*70.)-.5)*step(.002,w);
 float b=1e3;if(ld<.0){for(int k=0;k<4;k++){float fk=float(k),yb=uL[0].y+.13-fk*.085,sg=mod(fk,2.)*2.-1.,xx=x*sg;if(xx>0.&&xx<.17){float c=yb+xx*(.55-.35*fk*.5)+.02*(n2(vec2(xx*40.,fk))-.5);b=min(b,abs(y-c)-.0042*uCW*(1.-xx/.17)*smoothstep(uCr,uCr+.6,y));}}}     // brittle: the lump also splits sideways
 d=min(d,b);float s=smoothstep(0.,1.,uSe*1.55-.55*n2(vec2(y*5.,2.)));return vec4(d,max(w,.0001),s,smoothstep(uWa-.02,uWa+.05,y));}
// clear water running down the crack: the bed is seen through moving ripples, darker with depth; milk = dissolved lime clouding it
float rip(vec2 q){return n2(q)+.5*n2(q*2.1+vec2(T*1.1,T*2.));}
vec3 water(vec2 p,vec4 C,float ld,vec3 stone,float milk){float dp=sat(-C.x/max(C.y,.012));vec2 q=vec2(p.x*30.,(p.y+T*.20)*21.),e=vec2(.2,0.),g=vec2(rip(q+e)-rip(q-e),rip(q+e.yx)-rip(q-e.yx))*2.5;
 vec2 rp=p+g*.007;float lm=smoothstep(.02,-.05,ld+g.x*.012);vec3 bed=mix(stone,vec3(.92,.90,.84),lm)*(.45+.95*fbm(rp*24.,4));bed*=.8+.7*pow(1.-abs(2.*n2(rp*vec2(26.,20.)+vec2(T*.7,T*1.9))-1.),5.);
 vec3 c=bed*exp(-(.25+1.05*dp)*vec3(1.55,.42,.36))+vec3(.008,.060,.072)*dp,N=normalize(vec3(-g*.42,1.));
 milk*=smoothstep(.28,.66,fbm(vec2(p.x*12.+1.6*fbm(p*9.+T*.15,3),(p.y+T*.15)*8.),4));c=mix(c,vec3(.80,.87,.85),sat(milk)*.82);
 c+=vec3(.26,.36,.42)*(1.-N.z)*1.1+vec3(1.25,1.2,1.05)*pow(max(dot(N,vec3(-.35,.31,.884)),0.),90.)*.8;return c*mix(.42,1.,smoothstep(0.,.30,dp));}
float milkAt(float y,float ld){return max(smoothstep(uMk-.05,uMk+.16,y)*smoothstep(.45,.10,y)*smoothstep(.12,.02,uMk),uDi*smoothstep(.10,-.05,ld)*1.1)*(1.-.4*uSe);}
`;
// ---- Roman city wall on land: irregular limestone facing, a broken patch showing the core. 1 unit = 10 cm ----
const LAND = COMMON + CRK + `
const vec3 SUN=vec3(-.62,.55,.56);
float gM,gL,gId,gE,gG,gH,gR;vec4 gC;float gCh;
float crest(float x){return 12.6-.10*x+3.2*(fbm(vec2(x*.23+2.,1.),4)-.5)+1.1*(h21(vec2(floor(x*.55),2.))-.5);}
float hole(vec2 p){return length(p*vec2(.98,.72)-vec2(.2,.0))-5.0+3.2*(fbm(p*.42+6.,4)-.5);}
float hL(vec2 p){gR=0.;if(p.y>crest(p.x))return -60.;float ho=hole(p),h;gH=ho;
 vec2 q=p*vec2(.44,.52)+.16*(vec2(n2(p*.8),n2(p*.8+7.))-.5);vec4 v=vorE(q+11.);
 v.x+=.10*(fbm(p*2.6,3)-.5)-.05*v.z;float st=.06+.24*smoothstep(.0,.13,v.x)*(.5+.8*v.y)+.42*(fbm(p*1.3+v.y*40.,5)-.5)-.45*step(v.z,.06);
 h=mix(-.06+.16*fbm(p*3.,4),st,smoothstep(-.005,.045,v.x));gM=0.;gE=v.x;gId=v.y;gL=9.;gC=vec4(9.,1.,0.,0.);gCh=0.;
 float hs=ho+1.2*(v.z-.5)*smoothstep(.0,.20,v.x);   // the edge follows the facing stones: some stick out, some are gone
 if(hs<.35){float kq=smoothstep(.32,-.75,hs),lv=kq*3.+.7*(n2(p*2.7)-.5)*sin(PI*kq),k=(floor(lv)+smoothstep(.1,.65,fract(lv)))/3.;gR=smoothstep(.02,.10,k)*(1.-smoothstep(.95,.995,k));vec2 c=p*.62+.25*(vec2(n2(p*1.3),n2(p*1.3+5.))-.5);vec4 a=vorE(c+31.);vec4 g=vorE(p*5.2+.3*(vec2(n2(p*9.),n2(p*9.+4.))-.5)+3.);
  vorE(c+31.);float clr=smoothstep(1.35,1.75,length((gCtr-31.)/.62*vec2(1.,.66)));                                       // room for the hero lump and its crack
  float big=a.y>.42&&a.x>.11?1.:0.;big*=step(.5,clr);float sm=g.y>.55&&g.x>.10?1.:0.;gG=g.z;gE=a.x;gId=a.y>.42?a.z:g.z;gCh=big>.5?1.:sm>.5?2.:0.;
  float bump=smoothstep(.55,2.1,length(p*vec2(1.,.66)));                                                                   // smooth in p: a per-cell value here cut false cracks into the surface
  float hc=-2.1+.5*(fbm(p*.5+2.,3)-.5)*bump+.055*(fbm(p*6.,4)-.5)+.018*(fbm(p*38.,3)-.5);hc+=big*.16*smoothstep(.11,.22,a.x)*(.6+.6*fbm(p*2.5,3));hc+=(1.-big)*sm*.022*smoothstep(.10,.2,g.x);
  gL=lumpD(p,gG);if(gG<1.5)gL+=uDi*.045*smoothstep(.16,.0,abs(p.x-cx(p.y)));if(gL<.05){float R=uL[int(gG+.5)].z,u=sat(-gL/R),dome=sqrt(sat(1.-(1.-u)*(1.-u)));   // a rounded lump standing out of the broken face, in a small hollow
   hc-=.035*smoothstep(.05,.0,gL);hc=mix(hc,-2.1+.5*(fbm(p*.5+2.,3)-.5)*bump-.03+.62*R*dome+(.05*(fbm(p*9.+gG,5)-.5)+.03*(fbm(p*30.,3)-.5))*smoothstep(0.,.2,u),smoothstep(.006,-.006,gL));gCh=gL<0.?3.:gCh;}
  gC=crack(p,gL);float cd=gC.x,wi=gC.y;if(gCh>2.5)hc-=.06*uDi*smoothstep(.09,.0,cd);   // dissolving rounds the edges off
  if(cd<0.){float dep=min(.24,-cd*9.+.02);dep=mix(dep,min(dep,.035),gC.w);                 // water stands almost level with the surface
float fil=gC.z*(wi+.006);hc-=dep*(1.-step(wi+cd,-1.));  // distance from the crack wall = -cd; crystal has filled in to fil
    if(-cd<fil){hc+=dep-.006+.014*(h21(floor(p*vec2(70.,46.)+vec2(n2(p*30.)*2.)))-.5);gCh=5.;}else gCh=4.;}
  h=mix(h,hc,k);if(k>.5)gM=1.;}
 return h;}
vec3 skyL(vec3 d){float h=max(d.y,0.);vec3 g=mix(vec3(1.02,.90,.72),vec3(.30,.52,.86),smoothstep(-.02,.42,h));vec2 q=d.xy/max(-d.z,.1);float c=fbm(q*vec2(5.,12.)+vec2(T*.03,0.),5);return mix(g,vec3(1.25,1.16,1.02),smoothstep(.52,.80,c)*.7);}
void main(){vec3 rd=ray(),ro=CP;float z0=mix(.9,-1.55,uClose),z1=mix(-2.6,-2.45,uClose),t=(z0-ro.z)/rd.z,h;vec3 p=ro+rd*t;float dt=((z0-z1)/72.)/-rd.z;bool hit=false;vec3 col;float tg=rd.y<0.?(-12.2-ro.y)/rd.y:1e5;
 for(int i=0;i<72;i++){h=hL(p.xy);if(p.z<h){hit=true;break;}p+=rd*dt;}
 if(hit||hL(p.xy)>-20.){for(int i=0;i<6;i++){dt*=.5;p+=rd*(p.z<hL(p.xy)?-dt:dt);}}else hit=false;if(hL(p.xy)<-20.)hit=false;
 float dist=length(p-ro);
 if(tg<dist&&p.y<-12.0){p=ro+rd*tg;float f=fbm(p.xz*vec2(1.,.6),5);vec3 a=mix(vec3(.50,.38,.22),vec3(.40,.36,.15),smoothstep(.4,.65,f))*(.6+.7*fbm(p.xz*5.,4));float sh=smoothstep(.2,3.,p.z);col=a*(vec3(3.,2.45,1.7)*.5*mix(.6,1.,sh)+vec3(.40,.50,.66)*.7);depthAt(p);}
 else if(!hit){col=skyL(rd);float hl=-.03+.06*fbm(vec2(rd.x*7.,1.),4);if(rd.y<hl)col=mix(col,vec3(.50,.55,.56),.7);depthAt(ro+rd*300.);}
 else{float e=max(.0016,.00085*dist);h=hL(p.xy);float M=gM,Ld=gL,Id=gId,Ed=gE,Gg=gG,Ch=gCh,Ho=gH,Rm=gR;vec4 C=gC;vec3 n=normalize(vec3(h-hL(p.xy+vec2(e,0.)),h-hL(p.xy+vec2(0.,e)),e));
  float f=fbm(p.xy*2.6,6),ff=fbm(p.xy*24.,5);vec3 a;float gl=0.;
  if(M<.5){a=mix(vec3(.64,.54,.39),vec3(.40,.37,.32),smoothstep(.15,.85,fract(Id*7.3)))*(.62+.5*Id)*(.40+1.1*f)*(.75+.5*ff);a=mix(a,vec3(.44,.35,.24)*(.5+.8*ff),1.-smoothstep(.0,.04,Ed));a=mix(a,vec3(.20,.18,.14),smoothstep(.58,.76,fbm(p.xy*vec2(.8,.25)+3.,5))*.7);a=mix(a,vec3(.60,.42,.13),smoothstep(.66,.74,fbm(p.xy*1.1+20.,5))*.6);}
  else if(Ch<.5)a=vec3(.44,.335,.235)*(.35+.65*f+.65*ff);
  else if(Ch<1.5)a=tuff(Id)*1.15*(.55+.5*f+.5*ff);
  else if(Ch<2.5)a=mix(vec3(.42,.33,.23),tuff(Gg)*.95,.72)*(.5+.9*ff);
  else if(Ch<3.5){a=vec3(.98,.955,.90)*(.80+.26*ff);a*=1.-.22*smoothstep(.56,.70,fbm(p.xy*9.+Gg,4));a+=vec3(.55,.42,.16)*uHi;}
  else if(Ch<4.5)a=vec3(.17,.12,.085)*(.6+.8*ff);
  else a=vec3(.86,.93,.95);
  if(Rm>0.){vec3 q=p*vec3(1.35,1.35,1.7)+.35*(vec3(n3(p*2.3),n3(p*2.3+5.),n3(p*2.3+9.))-.5);vec4 s=vor3(q);float g3=fbm3(p*5.,4),h3=fbm3(p*19.,4),st=smoothstep(.05,.15,s.y-s.x);   // broken stone and mortar, coloured in 3D so nothing is smeared down the side
   vec3 b=mix(vec3(.40,.31,.21)*(.35+.6*g3+.6*h3),mix(vec3(.60,.50,.36),tuff(s.w)*1.25,step(.62,s.z))*(.35+.65*g3+.65*h3),st);a=mix(a,b*.92,Rm);
   n=normalize(n+Rm*(.9*(vec3(fbm3(p*7.,3),fbm3(p*7.+5.,3),fbm3(p*7.+9.,3))-.5)+.35*(1.-st)*vec3(0.,-.4,-.4)));}
  float sh=1.,ls=mix(.085,.010,uClose);for(int i=1;i<15;i++){float s=float(i)*ls;float d=p.z+SUN.z*s-hL(p.xy+SUN.xy*s);sh=min(sh,.5+mix(5.,30.,uClose)*d/(.3+float(i)*.12));}sh=sat(sh);
  float ao=(M>.5?mix(.62,1.,smoothstep(.2,-1.2,Ho)):1.)*(Ch>3.5&&Ch<4.5?.30:1.);
  vec3 sc=vec3(2.9,2.2,1.38),am=vec3(.36,.46,.62);if(M>.5){float bs=smoothstep(.35,-1.6,Ho);sh*=mix(.35,1.,bs);sc*=.86;am+=vec3(.26,.18,.09);}
  float wetH=uWa<6.?(1.-smoothstep(0.,.075,C.x))*C.w*step(.0,C.x)*(1.-.85*uSe)*step(.5,M):0.;a*=1.-.34*wetH;
  float nl=max(dot(n,SUN),0.);col=a*(sc*nl*sh+am*ao*(.65+.35*n.y)+vec3(.45,.28,.13)*max(-n.y,0.)*ao);
  if(Ch>3.5&&Ch<4.5&&C.w>0.)col=mix(col,water(p.xy,C,Ld,vec3(.46,.33,.21),milkAt(p.y,Ld)),C.w);
  if(Ch>4.5){vec2 q=p.xy*vec2(64.,40.)+vec2(n2(p.xy*30.)*2.);vec4 v=vorE(q);vec3 fn=normalize(vec3((v.yz-.5)*1.5,.9));float tw=pow(max(dot(fn,normalize(SUN+vec3(0.,0.,1.))),0.),18.),sh2=.70+.30*smoothstep(0.,.10,v.x);
   col=mix(vec3(.45,.66,.72),vec3(1.05,1.12,1.10),.25+.75*max(dot(fn,SUN),0.))*sh2*1.12+vec3(1.9,1.95,1.85)*tw*(.55+.45*sin(T*1.6+v.y*40.));}
  depthAt(p);}
 float vg=length(vUv-vec2(.5,.60));col*=1.08-mix(.45,.85,uClose)*vg*vg;gl_FragColor=vec4(clamp(col*uLight,0.,20.),1.);}`;

// ---- modern lab: uScene 0 = grey concrete cylinder with white lumps standing in a water tray; 1 = one press on two blocks ----
const LABS = COMMON + CRK + `
float bx(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cy(vec3 p,float r,float h,float b){vec2 q=vec2(length(p.xz)-r,abs(p.y)-h)+b;return min(max(q.x,q.y),0.)+length(max(q,0.))-b;}
vec2 mn(vec2 a,vec2 b){return a.x<b.x?a:b;}
float pz(){return -.028*uLoad;}
// jagged cracks and broken-out chips in the front of the Roman block: cut into the stone. q = from the block's middle
float zz(float x){return abs(fract(x)-.5)*4.-1.;}
float rk(vec2 q){float ck=1e3,g=max(0.,uLoad-.3)/.7*1.5,yy=.51-q.y;for(int k=0;k<4;k++){float fk=float(k),x0=-.31+.21*fk,dr=(mod(fk,2.)*2.-1.)*.17,l=x0+dr*yy+.040*zz(yy*3.1+fk*.37)+.020*zz(yy*8.3+fk*.61)+.009*zz(yy*21.+fk*.2),rch=g*1.15-fk*.12-yy;
  ck=min(ck,abs(q.x-l)-.017*smoothstep(0.,.45,rch)*(.45+.9*n2(vec2(yy*9.,fk)))+.02*(1.-step(0.,rch)));
  float bx1=l+.06,yb=.10+.17*fk,o=smoothstep(.0,.16,rch-yb+yy);vec2 c=q-vec2(bx1-.05,.51-yb);float a=atan(c.y,c.x);ck=min(ck,length(c)-o*(.050+.022*zz(a*.8+fk)+.014*zz(a*2.1+fk*.3))+.02*(1.-step(.01,o)));}return ck;}
vec2 map(vec3 p){vec2 r=vec2(p.y+(uScene<.5?.0:.02),1.);
 if(uScene<.5){r=mn(r,vec2(cy(p-vec3(0.,1.40,0.),.92,1.30,.035),2.));float o=cy(p-vec3(0.,.12,0.),1.24,.12,.03),i=cy(p-vec3(0.,.20,0.),1.19,.14,.02);r=mn(r,vec2(max(o,-i),3.));r=mn(r,vec2(cy(p-vec3(0.,.09,0.),1.20,.055,.0),5.));}
 else{r=mn(r,vec2(bx(p-vec3(0.,.20,0.),vec3(1.32,.20,.75),.03),3.));{float d=bx(p-vec3(-.57,.92+pz()*.5,0.),vec3(.51,.51+pz()*.5,.51),.02);if(d<.12&&p.z>.3&&uLoad>.3){float c=rk(p.xy-vec2(-.57,.92));d=max(d,-max(c,.42+.03*n2(p.xy*31.)-p.z));}r=mn(r,vec2(d*.8,2.));}r=mn(r,vec2(bx(p-vec3(.57,.92+pz()*.5,0.),vec3(.51,.51+pz()*.5,.51),.02),4.));
  r=mn(r,vec2(bx(p-vec3(0.,1.60+pz(),0.),vec3(1.30,.16,.70),.03),3.));r=mn(r,vec2(cy(p-vec3(0.,2.7+pz(),0.),.42,.95,.03),6.));r=mn(r,vec2(cy(p-vec3(0.,1.86+pz(),0.),.62,.10,.03),3.));
  float c=min(cy(p-vec3(-1.12,2.,-1.15),.09,2.6,.01),cy(p-vec3(1.12,2.,-1.15),.09,2.6,.01));r=mn(r,vec2(c,6.));r=mn(r,vec2(bx(p-vec3(0.,3.05,-.25),vec3(1.5,.34,1.0),.05),3.));
  vec3 bq=vec3(abs(abs(p.x)-.62)-.42,p.y,p.z);float bo=min(cy((bq-vec3(0.,1.60+pz(),.70)).xzy,.050,.035,.01),cy((bq-vec3(0.,.20,.75)).xzy,.050,.035,.01));r=mn(r,vec2(bo,6.));}   // bolt heads on both plates
 return r;}
vec3 room(vec3 d){vec2 q=d.xy/max(-d.z,.2);vec3 c=mix(vec3(.34,.42,.47),vec3(.62,.70,.73),smoothstep(-.3,.45,q.y));
 float win=smoothstep(.05,.0,abs(q.x+.17)-.10)*smoothstep(.05,0.,abs(q.y-.14)-.17);float bar=smoothstep(.0,.014,abs(q.x+.17))*smoothstep(0.,.014,abs(q.y-.13));c+=vec3(1.05,1.12,1.10)*win*(.55+.45*bar)*uDay;
 for(int i=0;i<3;i++){float y=-.10+.115*float(i);c=mix(c,vec3(.20,.25,.29),smoothstep(.012,.0,abs(q.y-y)-.004)*step(.02,q.x)*.8);}
 for(int i=0;i<9;i++){float k=float(i);vec2 g=vec2(.04+.042*mod(k*2.7,6.)+.01*h21(vec2(k,1.)),-.065+.115*floor(k/3.));float r=.016+.010*h21(vec2(k,3.));vec3 cc=mod(k,3.)<1.?vec3(.15,.62,.72):mod(k,3.)<2.?vec3(.85,.55,.18):vec3(.75,.85,.88);c=mix(c,cc*.9,smoothstep(r+.012,r-.006,length((q-g)*vec2(1.,.62)))*.75);}
 return c*(uScene<.5?1.:.55);}
vec3 conc(vec3 q){return vec3(.47,.485,.49)*(.74+.36*fbm3(q*5.,4))*(.86+.28*n3(q*46.))*(1.-.55*smoothstep(.76,.83,n3(q*15.)));}
void main(){vec3 rd=ray(),ro=CP,col=room(rd);float t=0.,m=0.;for(int i=0;i<100;i++){vec2 d=map(ro+rd*t);if(d.x<.0012*(1.+t*.2)){m=d.y;break;}t+=d.x*.9;if(t>26.)break;}
 if(m>0.){vec3 p=ro+rd*t;vec2 e=vec2(1.,-1.)*.002;vec3 n=normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);vec3 a=vec3(.5),L=normalize(vec3(-.62,.62,.55)),r;float sp=.15,pw=30.,rfl=0.,ex=1.;vec3 add=vec3(0.);
  if(m<1.5){a=vec3(.30,.35,.38)*(.9+.15*n2(p.xz*vec2(2.,40.)));rfl=.25;}
  else if(m<2.5||m>3.5&&m<4.5){bool lab=uScene<.5,rom=!lab&&m<2.5;
   if(lab){a=conc(p);vec2 q=vec2(atan(p.x,p.z)*.92,p.y-1.42)*.80;float id,ld=lumpD(q,id);vec4 c=crack(q,ld);if(ld<0.&&n.y<.7)a=vec3(.97,.96,.93)*(.82+.25*fbm(q*22.,4));
    if(n.y<.7){float wh=(1.-smoothstep(0.,.10,c.x))*c.w*(1.-.8*uSe);a*=1.-.35*wh;
     if(c.x<0.){if(-c.x<c.z*(c.y+.006)){vec4 v=vorE(q*vec2(58.,38.));vec3 fn=normalize(vec3((v.yz-.5)*1.4,.9));a=mix(vec3(.50,.68,.72),vec3(.86,.95,.96),sat(.2+.9*max(dot(fn,L),0.)));add=vec3(1.,1.05,1.05)*pow(max(dot(fn,normalize(L+vec3(0.,0.,1.))),0.),16.)*.6;}else{a=vec3(.035,.045,.05)*(1.-c.w);ex=.6;add=water(q,c,ld,vec3(.36,.38,.38),0.)*c.w;}}
     else n=normalize(n+.10*vec3(fbm3(p*18.,3)-.5,fbm3(p*18.+5.,3)-.5,0.));}
    a*=mix(.62,1.,smoothstep(.20,.62,p.y+.1*n2(vec2(q.x*6.,1.))));}                                                                           // damp foot, standing in water
   else if(rom){vec3 q=p*vec3(1.,1.,1.)+vec3(3.,0.,1.);vec4 v=vor3(q*4.6+.35*(vec3(n3(q*7.),n3(q*7.+4.),n3(q*7.+9.))-.5));float ee=smoothstep(.05,.13,v.y-v.x);a=vec3(.44,.375,.29)*(.6+.65*fbm3(q*9.,4));a=mix(a,tuff(v.w)*1.1*(.6+.75*fbm3(q*12.,4)),ee*step(.38,v.z));}
   else a=conc(p*1.4+7.);
   if(rom){float in1=smoothstep(.505,.47,p.z)*step(.41,p.z)*step(abs(p.x+.57),.48)*step(p.y,1.38);a=mix(a,vec3(.36,.285,.20)*(.35+.9*fbm3(p*24.,4)),in1);}   // fresh broken stone inside cracks and chips
   else if(!lab)n=normalize(n+.10*vec3(fbm3(p*18.,3)-.5,fbm3(p*18.+5.,3)-.5,0.));}
  else if(m<3.5&&uScene>.5){float ys=min(abs(p.y-1.60-pz()+.13),abs(p.y-.37)),pl=smoothstep(.055,.045,ys)*step(abs(p.x),1.34),wr=.8*smoothstep(.70,.78,fbm3(p*vec3(5.,9.,5.),5)+.10*smoothstep(.10,.0,abs(abs(p.x)-1.30)));   // worn dark paint, bare brushed steel where it touches the blocks
   vec3 st=vec3(.46,.47,.48)*(.70+.5*n2(vec2(p.x*4.,p.y*160.)+p.z*40.)),pt=vec3(.070,.115,.165)*(.75+.5*fbm3(p*7.,4));float m2=max(pl,wr);a=mix(pt,st,m2);a*=1.-.45*smoothstep(.52,.72,fbm3(p*vec3(7.,2.,7.)+9.,4))*(1.-pl);sp=mix(.35,1.1,m2);pw=mix(26.,60.,m2);rfl=mix(.10,.40,m2);n=normalize(n+.05*(vec3(fbm3(p*22.,3),fbm3(p*22.+5.,3),.5)-.5)*(1.-pl));}
  else if(m<3.5){a=vec3(.36,.40,.43)*(.85+.25*n2(vec2(p.x*3.,p.y*90.)+p.z*30.));sp=.9;pw=50.;rfl=.35;}
  else if(m<5.5){n=normalize(vec3(.05*(n2(p.xz*9.+T*.7)-.5),1.,.05*(n2(p.xz*9.-T*.7)-.5)));a=vec3(.03,.22,.27);sp=1.2;pw=80.;rfl=.55;}
  else{a=vec3(.48,.51,.54);sp=1.4;pw=70.;rfl=.5;}
  float sh=1.;{float s=.03;for(int i=0;i<22;i++){float d=map(p+n*.01+L*s).x;sh=min(sh,.5+6.*d/s);s+=clamp(d,.03,.2);if(sh<.02||s>4.)break;}sh=sat(sh);}
  float ao=sat(.35+map(p+n*.16).x/.16*.65);r=reflect(rd,n);float nl=max(dot(n,L),0.),fr=pow(1.-max(dot(n,-rd),0.),4.);
  col=a*(vec3(2.5,2.42,2.25)*nl*sh*uDay+vec3(.58,.68,.76)*ao*(.75+.3*n.y)+vec3(.75,.55,.36)*max(dot(n,normalize(vec3(.9,.1,.35))),0.)*.65*ao)*ex+add*uDay;
  col+=vec3(1.6)*sp*pow(max(dot(n,normalize(L-rd)),0.),pw)*sh*.5*uDay+room(vec3(r.x,r.y,-abs(r.z)-.15))*rfl*(.35+.65*fr)*ao;
  if(m<1.5)col=mix(col,room(vec3(rd.x,.0,rd.z)),smoothstep(3.,16.,-p.z));}
 float vg=length(vUv-vec2(.5,.60));col*=1.08-.75*vg*vg;depthAt(ro+rd*(m>0.?t:30.));gl_FragColor=vec4(clamp(col*uLight,0.,20.),1.);}`;

// ---------- uniforms, scenes ----------
const D0 = { T: 0, uPh: 0, uRun: 0, uTau: 0, uPow: 1, uSeedK: 0, uFoam: 0, uStorm: 0, uMod: 0, uDam: 0, uFlow: -.2, uDis: 0, uGrow: 0, uLight: 1, uCr: 1.3, uWa: 1.35, uDi: 0, uMk: .12, uSe: 0, uOpen: 1, uCW: 1, uClose: 0, uScene: 0, uLoad: 0, uDay: 1, uHi: 0, uK: 0, uIris: 0 };
const U = Object.fromEntries(Object.keys(D0).map(k => [k, { value: D0[k] }]));
for (const k of ['IPV', 'PV']) U[k] = { value: new THREE.Matrix4() }; U.CP = { value: V(0, 0, 0) }; U.uA = { value: null }; U.uB = { value: null }; U.uSp = { value: SPALL.map(s => new THREE.Vector4(...s)) };
{ const n = 1024, S_ = 6.4, a = new Float32Array(n * n * 4).fill(.12), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n * n; i++) { a[4 * i + 1] = 9; a[4 * i + 2] = 0; }
  for (const [x0, y0, x1, y1, s, w] of TREE.segs) { const P = v => v / S_ * n, X0 = P(x0 + 3.2), Y0 = P(y0 + 1.6), X1 = P(x1 + 3.2), Y1 = P(y1 + 1.6), m = 14, dx = X1 - X0, dy = Y1 - Y0, l2 = dx * dx + dy * dy;
    for (let j = Math.max(0, Math.floor(Math.min(Y0, Y1) - m)); j < Math.min(n, Math.max(Y0, Y1) + m); j++) for (let i = Math.max(0, Math.floor(Math.min(X0, X1) - m)); i < Math.min(n, Math.max(X0, X1) + m); i++) { const u = i + .5 - X0, v = j + .5 - Y0, k = clamp((u * dx + v * dy) / l2), d = Math.hypot(u - k * dx, v - k * dy) * S_ / n, q = 4 * (j * n + i); if (d < a[q]) { a[q] = d; a[q + 1] = s + k * .05; a[q + 2] = w; } } }
  const h = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) h[i] = hf(a[i]); const t = new THREE.DataTexture(h, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uCk = { value: t }; }
U.uBt = { value: BOATS.map(([x, z, ry, L]) => { const dx = x - 19.5, dz = z - 5.6, l = Math.hypot(dx, dz); return new THREE.Vector4(x, z, L / 2 * Math.abs(Math.cos(ry) * dz + Math.sin(ry) * dx) / l + .8, L * .8); }) };
const set = o => { for (const k in D0) U[k].value = o[k] ?? D0[k]; };
const sync = () => { U.IPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.PV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); U.CP.value.copy(cam.position); };
renderer.toneMappingExposure = .72;
const quad = new THREE.PlaneGeometry(2, 2);
const screen = (frag, vert = VERT) => { const s = new THREE.Scene(), m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag, depthFunc: THREE.AlwaysDepth })); m.frustumCulled = false; m.renderOrder = -10; s.add(m); return s; };

// ash grain table: the shader and the crystals both read it. xy = centre in its cell, z < .52 = volcanic ash, w = shade
const N = 64, seeds = new Float32Array(N * N * 4); { const r = rng(4711); for (let i = 0; i < N * N; i++) { seeds[4 * i] = .12 + .76 * r(); seeds[4 * i + 1] = .12 + .76 * r(); seeds[4 * i + 2] = r(); seeds[4 * i + 3] = r(); } }
const HCELL = [32, 32]; seeds[4 * (32 * N + 32) + 2] = .1; seeds[4 * (32 * N + 32)] = .5; seeds[4 * (32 * N + 32) + 1] = .5; seeds[4 * (32 * N + 33) + 2] = .9; seeds[4 * (31 * N + 33) + 2] = .2;   // a clear ash grain in the middle
const seedTex = new THREE.DataTexture(seeds, N, N, THREE.RGBAFormat, THREE.FloatType); seedTex.needsUpdate = true; U.uSeed = { value: seedTex };
const ROCKS = [[27.6, 36.2, 2.5, .2], [37.2, 34.8, 2.2, .7], [28.4, 26.6, 2.3, .45], [36.4, 27.2, 1.9, .9], [32.2, 39.6, 1.7, .1], [31.6, 22.2, 2.0, .6]];
// CORE works in grain units with the origin moved to (32.5, 32.5) by the camera, so wetA is measured from there
U.uRock = { value: ROCKS.map(r => new THREE.Vector4(...r)) };
const LUMPS_LAND = (() => { const r = rng(91), a = [[0, 0, .205], [0, -.70, .12], [-.44, .40, .10], [.45, -.36, .115], [.40, .52, .075], [-.42, -.50, .07]]; let guard = 0;
  while (a.length < 26 && guard++ < 4000) { const x = (r() - .5) * 7.2, y = (r() - .5) * 9, q = .09 + .17 * r(); if (Math.hypot(x * .98, y * .72) < 3.6 && a.every(b => Math.hypot(b[0] - x, b[1] - y) > q + b[2] + .35) && Math.abs(x) > .45) a.push([x, y, q]); } return a.map(b => V(...b)); })();
const LUMPS_LAB = (() => { const r = rng(37), a = [[0, .34, .10], [0, -.42, .085]]; let guard = 0; while (a.length < 26 && guard++ < 6000) { const x = (r() - .5) * 2, y = (r() - .5) * 2, q = .028 + .045 * r(); if (a.every(b => Math.hypot(b[0] - x, b[1] - y) > q + b[2] + .05) && Math.abs(x) > .12) a.push([x, y, q]); } while (a.length < 26) a.push([9, 9, .01]); return a.map(b => V(...b)); })();
U.uL = { value: LUMPS_LAND };
const CORE2 = CORE.replace('(4.6-p.y)/9.2', '(37.1-p.y)/9.2');
const S = { harb: screen(HARB), core: screen(CORE2), gap: screen(GAPS), land: screen(LAND), lab: screen(LABS) };

// blend of two shots: a soft fade, or the surface breaking away from the middle outwards
const mkRT = () => new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType }), rtA = mkRT(), rtB = mkRT(); U.uA.value = rtA.texture; U.uB.value = rtB.texture;
S.mix = screen(COMMON + `uniform sampler2D uA,uB;uniform float uK,uIris;void main(){vec3 a=texture2D(uA,vUv).rgb,b=texture2D(uB,vUv).rgb;float k=uK;
 if(uIris>.5){vec2 q=(vUv-vec2(.5,.59))*vec2(.5625,1.);float r=length(q)+.20*(fbm(q*9.+3.,5)-.5)+.05*(vorE(q*22.).y-.5),R=uK*1.0-.12;k=smoothstep(R+.02,R-.02,r);a*=1.-.75*smoothstep(R+.10,R,r)*(1.-k);b*=1.-.35*smoothstep(R-.12,R,r);}
 gl_FragColor=vec4(mix(a,b,k),1.);gl_FragDepth=1.;}`);

// ---------- crystals: thin plates, root at 0, growing along +x ----------
const plateGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, -.42); s.lineTo(.74, -.5); s.lineTo(1, -.16); s.lineTo(.93, .24); s.lineTo(.70, .5); s.lineTo(0, .42); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelThickness: .25, bevelSize: .035, bevelOffset: -.035, bevelSegments: 1 }); g.translate(0, 0, -.25); return g; })();
const PV_ = 'varying vec3 vP,vL,vC;void main(){vec4 p=instanceMatrix*vec4(position,1.);vP=p.xyz;vL=position;vC=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*p;}';
const PF = COMMON.replace('varying vec2 vUv;', 'varying vec3 vP,vL,vC;const vec2 vUv=vec2(.5);') + `void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP))),v=normalize(CP-vP);if(dot(n,v)<0.)n=-n;
 vec3 L=normalize(vec3(-.35,.80,.50)),L2=normalize(vec3(.75,-.05,.55));float nv=max(dot(n,v),0.),fr=pow(1.-nv,3.),st=.5+.5*sin(vL.y*60.+vC.y*40.+5.*n2(vec2(vL.y*9.,vC.y*9.)));
 vec3 b=mix(vec3(.16,.38,.42),vec3(.62,.72,.70),vC.x);b*=.80+.20*st;b*=mix(1.,mix(.40,.95,smoothstep(-1.0,.30,vP.z)),uClose);b*=mix(.30,1.,smoothstep(.0,.65,vL.x));
 vec3 c=b*(vec3(1.35,1.42,1.38)*max(dot(n,L),0.)+vec3(.75,.55,.36)*max(dot(n,L2),0.)*.8+vec3(.20,.42,.47));
 c+=vec3(.16,.42,.46)*(1.-nv)*.7;                                                              // light passing through the thin edge
 float ed=smoothstep(.36,.47,abs(vL.y))+smoothstep(.86,.97,vL.x);c+=vec3(.42,.56,.56)*sat(ed)*(.35+.65*vC.x);
 float s1=pow(max(dot(n,normalize(L+v)),0.),36.),s2=pow(max(dot(n,normalize(normalize(vec3(.3,.3,.9))+v)),0.),70.);c*=mix(1.,.80,uClose);c+=vec3(1.5,1.55,1.5)*(s1*.55+s2*.30)*mix(1.,.6,uClose);
 c+=vec3(.55,.75,.72)*vC.z;float d=length(CP-vP);c=mix(c,vec3(.03,.24,.28),uClose*sat((d-uLoad)*.42));gl_FragColor=vec4(clamp(c*uLight,0.,20.),1.);}`;
function plates(n) { const m = new THREE.InstancedMesh(plateGeo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: PV_, fragmentShader: PF, side: THREE.DoubleSide }), n); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; return m; }
const M4 = new THREE.Matrix4(), CO = new THREE.Color(), X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0);
// direction d, roll about it, length, width, thickness
const put = (m, x, y, z, d, roll, len, wid, th, c) => { if (len < .003 || m.count >= m.instanceMatrix.count) return; X.copy(d).normalize(); Y.set(0, 1, 0).addScaledVector(X, -X.y).normalize(); Z.crossVectors(X, Y); const cr = Math.cos(roll), sr = Math.sin(roll), yy = Y.clone().multiplyScalar(cr).addScaledVector(Z, sr); Z.crossVectors(X, yy);
  M4.makeBasis(X.clone().multiplyScalar(len), yy.multiplyScalar(wid), Z.multiplyScalar(th)); M4.setPosition(x, y, z); m.setMatrixAt(m.count, M4); m.setColorAt(m.count, CO.setRGB(...c)); m.count++; };
const flush = m => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; };
// young plates round each ash grain, in the rim that dissolved
const coreP = plates(3200); S.core.add(coreP);
const YOUNG = (() => { const r = rng(12), out = [], sd = (i, j) => { const k = 4 * (((j % N + N) % N) * N + (i % N + N) % N); return [i + seeds[k], j + seeds[k + 1], seeds[k + 2]]; };
  for (let j = 27; j < 38; j++) for (let i = 28; i < 37; i++) { const [cx, cy, ty] = sd(i, j); if (ty >= .52) continue;
    for (let a = 0; a < 17; a++) { const th = (a + r() * .8) / 17 * TAU, dx = Math.cos(th), dy = Math.sin(th); let L = 9; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) if (p || q) { const [ox, oy] = sd(i + p, j + q), vx = ox - cx, vy = oy - cy, m = Math.hypot(vx, vy), dn = (dx * vx + dy * vy) / m; if (dn > .05) L = Math.min(L, m / 2 / dn); }
      const x = cx + dx * L, y = cy + dy * L; if (ROCKS.some(k => Math.hypot(k[0] - x, k[1] - y) < k[2] * 1.05)) continue;
      out.push({ cx, cy, L, th: th + (r() - .5) * .9, dx, dy, roll: r() * 3, len: .19 + .14 * r(), wid: .07 + .08 * r(), z: -.16 + .16 * r(), dz: .1 + .5 * r(), b: .45 * r(), c: r() }); }
    // the ones that come long after: they fill the rest of the moat while the voice says so
    for (let a = 0; a < 26; a++) { const o = out[out.length - 1 - Math.floor(r() * 12)]; if (!o || o.cx !== cx) continue; const th = Math.atan2(o.dy, o.dx) + (r() - .5) * .5, m = .95 + .1 * r(); out.push({ ...o, dx: Math.cos(th), dy: Math.sin(th), L: o.L * m, th: th + (r() - .5) * 2.2, roll: r() * 3, len: .13 + .15 * r(), wid: .07 + .09 * r(), z: -.10 + .20 * r(), dz: .2 + .7 * r(), late: .885 + .075 * r(), c: r() }); } } return out; })();
// the hero gap: big plates reach from both sides past each other, smaller ones fill in behind
const gapP = plates(900); S.gap.add(gapP);
const NBIG = 20, PLATES = (() => { const r = rng(2024), a = []; for (let k = 0; k < NBIG; k++) { const s = k % 2 ? 1 : -1; a.push({ s, y: -2.35 + k * .235 + .05 * (r() - .5), z: .02 + .16 * (k % 4 < 2 ? 1 : -1) + .06 * (r() - .5), dy: (k % 3 === 2 ? -.42 : .62) + .22 * (r() - .5), dz: .16 * (r() - .5), roll: .30 + .55 * r(), len: 1.24 + .26 * r(), wid: .40 + .14 * r(), th: .040, b: .08 * r(), c: (s > 0 ? .15 : .60) + .40 * r(), span: .60 }); }  // from both walls, tilted against each other, so they cross in the middle
  for (let k = 0; k < 230; k++) { const s = r() < .5 ? 1 : -1, z = -1.3 + 1.5 * r(), late = k % 3 === 0; a.push({ s, y: -2.1 + 4.2 * r(), z: late ? .12 + .45 * r() : z, dy: 2.4 * (r() - .5), dz: 1.1 * (r() - .5), roll: TAU * r(), len: (.24 + .40 * r()) * (late ? 1.25 : 1), wid: .14 + .24 * r(), th: .012 + .014 * r(), b: late ? .74 + .015 * r() : .45 * r(), c: r(), span: late ? .125 : .45 }); } return a; })();
const plateLen = (p, g) => p.len * ss(p.b, p.b + p.span, g), reach = (p, g) => plateLen(p, g) / Math.hypot(1, p.dy, p.dz);   // reach: how far across the gap

// specks carried by the water in the gap
const DUST = `uniform float T,uFlow,uDis;varying float vA;attribute vec4 s;void main(){float y=fract(s.y-T*(.035+.05*s.w)-uFlow*(.05+.07*s.w));vec3 p=vec3((s.x-.5)*1.15+.06*sin(T*.7+s.w*20.)+uDis*.16*sin(T*.9+s.z*30.+y*4.),y*4.4-2.2,s.z*1.5-1.+uDis*.9*step(.5,s.x));vA=smoothstep(0.,.1,y)*smoothstep(1.,.9,y)*(s.w>.25?uDis*.8:1.);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=(8.+16.*s.w*s.w)*5./-m.z;}`;   // they drift and turn, never streak
{ const r = rng(5), n = 620, a = new Float32Array(n * 4).map(() => r()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('s', new THREE.BufferAttribute(a, 4));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: DUST, fragmentShader: 'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.65,1.,.98)*.55*vA*pow(max(1.-d,0.),2.),1.);}', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); p.frustumCulled = false; S.gap.add(p); }

// ---------- spray: ballistic drops thrown up in jets plus soft mist, two impacts at a time ----------
const SPV = `uniform float uTa,uPw,uSd,uStorm,uMod;attribute vec4 a,b;varying float vA,vM,vL,vR;varying vec2 vD;
float h(float n){return fract(sin(n*12.9898+uSd*4.137)*43758.5453);}
void main(){float mist=step(.5,b.w),j=floor(a.x*46.),pg=fract(a.x*97.31),G=uMod>.5||pg<.5?0.:pg<.78?1.:2.,sp=uMod>.5?1.:1.7,jc=-.75+1.1*sin(uSd*2.3)-9.5*G,jx=jc+(h(j+G*9.)+h(j+31.)+h(j+77.)-1.5)*3.2*sp,jp=(.22+.95*exp(-pow((jx-jc)/1.05/sp,2.)))*(.55+.65*h(j+50.+G*5.))*(1.-.12*G);if(uMod>.5)jx=min(jx,1.15);float s=uTa-a.y*.34-.05*h(j+7.)-.16*G;   // on the long pier the wave lands in three places, one after the other
vA=0.;gl_Position=vec4(9.);gl_PointSize=1.;vD=vec2(0.,1.);vM=mist;vR=b.z;vL=0.;
 if(s>0.&&s<2.6&&uPw>0.){float P=uPw*(.78+.42*uStorm)*(uMod>.5?1.:1.55);vec3 v=vec3((a.z-.5)*1.7+(jx-jc)*.95+(h(j+20.)-.5)*1.0,(1.6+7.4*(.25+.75*a.w)*jp)*sqrt(P)*(.55+.45*b.x),.5+2.1*b.y);float k=mist>.5?1.5:.28,q=(1.-exp(-k*s))/k;vec3 p=vec3(jx+(b.x-.5)*.5,.05,.28)+v*q;p.y-=(mist>.5?1.25:4.4)*s*s;p.x+=(mist>.5?-.55:-.20)*s*s*(.4+uStorm);
  vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float sz=mist>.5?(.28+.60*b.z)*(.40+1.25*s)*(uMod>.5?1.:1.25):.010+.022*b.z*b.z*b.z*b.z;gl_PointSize=mist>.5?min(sz*projectionMatrix[1][1]*960./-m.z,900.):max(sz*1.9*projectionMatrix[1][1]*960./-m.z,2.2);
  vec3 vv=v*exp(-k*s);vv.y-=8.8*s;vD=normalize(vv.xy+vec2(1e-4,0.));vL=clamp(p.y/3.,0.,1.);
  vA=p.y<-.25?0.:(mist>.5?.115*smoothstep(0.,.10,s)*(1.-smoothstep(.30,1.9,s)):(.28+.5*b.z*b.z)*smoothstep(0.,.04,s)*(1.-smoothstep(.9,2.2,s)))*min(P*1.1,1.)*(uMod>.5?mix(.55,.35,mist)*(1.-.75*smoothstep(.35,1.1,s)):1.);}}`;   // at the modern wall the spray clears quickly, so the cracks can be seen
const SPF = `precision highp float;varying float vA,vM,vL,vR;varying vec2 vD;uniform float uStorm,uMod,uLight;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
void main(){if(vA<.004)discard;vec2 q=(gl_PointCoord-.5)*vec2(2.,-2.);float al;vec3 lit=mix(mix(vec3(1.55,1.20,.84),vec3(1.0,1.03,1.04),uMod),vec3(.78,.80,.82),uStorm*.75),shd=mix(vec3(.60,.62,.66),vec3(.34,.40,.46),uStorm*.7),c;
 if(vM>.5){float d=length(q),n=n2(q*2.6+vR*90.)*.45+n2(q*6.5+vR*50.)*.27+n2(q*15.+vR*20.)*.17+n2(q*33.+vR*70.)*.11;al=smoothstep(1.,.05,d+1.0*(n-.45))*(.15+1.5*n*n*1.5);c=mix(shd,lit,clamp(.45+.5*q.x+.35*q.y+.7*(n-.5),0.,1.));}
 else{float l=dot(q,vD),w=dot(q,vec2(-vD.y,vD.x));al=smoothstep(1.,.0,length(vec2(l*1.02,w*2.2)));c=mix(shd,lit,.75+.25*vR)*1.12;}
 al*=vA;gl_FragColor=vec4(c*al*uLight,al);}`;
const spray = [0, 1].map(k => { const r = rng(77 + k), n = 46000, mist = 1500, a = new Float32Array(n * 4).map(() => r()), b = new Float32Array(n * 4).map(() => r()); for (let i = 0; i < n; i++) b[4 * i + 3] = i < mist ? 1 : 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4)); g.setAttribute('b', new THREE.BufferAttribute(b, 4));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { ...U, uTa: { value: 0 }, uPw: { value: 1 }, uSd: { value: 0 } }, vertexShader: SPV, fragmentShader: SPF, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); p.frustumCulled = false; p.renderOrder = 5; S.harb.add(p); return p.material.uniforms; });
// both layers must throw the same drops for the same impact, whichever layer shows it
S.harb.children[2].geometry = S.harb.children[1].geometry;

// ---------- harbour side: fishing boats at rest and a lighthouse on the far shore (Roman shots), falling pieces of the modern wall (modern shot) ----------
const PROPV = 'varying vec3 vP,vN,vC;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;vN=mat3(modelMatrix)*normal;vC=color;gl_Position=projectionMatrix*viewMatrix*p;}';
const PROPF = `varying vec3 vP,vN,vC;uniform vec3 CP;uniform float uStorm,uMod,uLight;float h1(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}
float h(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h1(i),h1(i+e.yxx),f.x),mix(h1(i+e.xyx),h1(i+e.yyx),f.x),f.y),mix(mix(h1(i+e.xxy),h1(i+e.yxy),f.x),mix(h1(i+e.xyy),h1(i+1.),f.x),f.y),f.z);}
void main(){vec3 n=normalize(vN)*(gl_FrontFacing||uMod>.5?1.:-1.);float d=length(CP-vP);vec3 sc=mix(mix(vec3(3.9,2.55,1.35),vec3(1.5,1.55,1.55),uMod),vec3(1.15,.92,.72),uStorm*.9),am=mix(mix(vec3(.50,.58,.72),vec3(.85,.90,.94),uMod),vec3(.34,.40,.50),uStorm*.7);
 vec3 c=vC*(uMod>.5?.55+.45*h(vP*17.)+.40*h(vP*41.):.9+.2*h(vP*.8))*(sc*max(dot(n,vec3(.7733,.3673,.5170)),0.)+am*(.7+.4*n.y));c=mix(c,mix(vec3(1.15,.75,.42),vec3(.46,.38,.33),uStorm),(1.-uMod)*(1.-exp(-d*.0034)));gl_FragColor=vec4(c*uLight,1.);}`;
const propM = new THREE.ShaderMaterial({ uniforms: U, vertexShader: PROPV, fragmentShader: PROPF, vertexColors: true, side: THREE.DoubleSide });
const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, 3 * i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const part = (grp, g, c, x = 0, y = 0, z = 0, rz = 0) => { const m = new THREE.Mesh(c ? tint(g, c) : g, propM); m.position.set(x, y, z); m.rotation.z = rz; m.frustumCulled = false; grp.add(m); return m; };
// round merchant hull about three times as long as wide, two steering oars at the stern, one mast with a square sail (https://www.worldhistory.org/article/1028/roman-shipbuilding--navigation/).
// At rest, so the sail is furled under its yard. Dark planks, a rubbing strake, a painted top strake, both ends swept up
const sheerY = (u, L) => L * (.105 + .15 * Math.abs(2 * u - 1) ** 2.6), beam = (u, L) => L * .165 * Math.sin(Math.PI * (.03 + .94 * u)) ** .55;
const hull = (L, c) => { const P = [], C = [], I = [], nu = 28, nv = 16; for (let i = 0; i <= nu; i++) { const u = i / nu, top = sheerY(u, L), bot = -L * .09 * (1 - Math.abs(2 * u - 1) ** 4); for (let j = 0; j <= nv + 2; j++) { const deck = j > nv, v = deck ? (j - nv - 1.5) * -2 : 2 * j / nv - 1, h = Math.abs(v); P.push((u - .5) * L * (1 + .03 * h), deck ? top - L * .03 : mix(bot, top, h ** 1.3), Math.sign(v) * beam(u, L) * (deck ? .9 : (1 - (1 - h) ** 2.4) ** .5)); C.push(...(deck ? [.26, .17, .095] : h > .84 ? c.map(v => v * .55) : h > .70 ? [.025, .017, .012] : [.085, .050, .030])); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv + 2; j++) { const w = nv + 3, a = i * w + j; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
const spar = (grp, a, b, r0, r1, c) => { const A = V(...a), B = V(...b), m = part(grp, new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), 7), c); m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), B.sub(A).normalize()); return m; };
const props = new THREE.Group(), boats = []; S.harb.add(props);
for (const [x, z, ry, L, c, k] of BOATS) { const b = new THREE.Group(); part(b, hull(L, c)); const WOOD = [.12, .075, .045], ROPE = [.06, .045, .03], th = L * .84, mx = L * .05, yy = L * .66, yd = clamp((ry > Math.PI / 2 ? Math.PI : 0) - ry, -.6, .6), yl = L * .34, end3 = s => [mx + s * yl * Math.sin(yd), yy + s * L * .015, s * yl * Math.cos(yd)];
  spar(b, [mx, 0, 0], [mx, th, 0], L * .013, L * .008, WOOD); spar(b, end3(-1), end3(1), L * .007, L * .007, WOOD);
  { const m = part(b, new THREE.LatheGeometry([...Array(41).keys()].map(i => { const s = i / 20 - 1; return new THREE.Vector2(L * (.004 + .024 * (1 - s * s) ** .4 * (.62 + .38 * Math.abs(Math.sin(i * Math.PI / 5)))), s * yl * .94); }), 10), [.74, .62, .45]), [ax, ay, az] = end3(1); m.position.set(mx + .02 * L, yy - .028 * L, 0); m.quaternion.setFromUnitVectors(V(0, 1, 0), V(ax - mx, ay - yy, az).normalize()); }   // furled sail, tied to the yard
  for (const s of [-1, 1]) { spar(b, [mx, th * .97, 0], [s * L * .49, sheerY(s > 0 ? 1 : 0, L), 0], .035, .035, ROPE); spar(b, [mx, th * .93, 0], end3(s), .03, .03, ROPE); for (const q of [-.07, .02, .10]) spar(b, [mx, th * .95, 0], [mx + q * L, sheerY(.55 + q, L), s * beam(.55 + q, L) * .97], .03, .03, ROPE);
    spar(b, [-L * .36, sheerY(.12, L) + L * .03, s * L * .12], [-L * .43, -L * .05, s * L * .155], L * .006, L * .022, WOOD); }
  if (L > 12) { part(b, new THREE.BoxGeometry(L * .15, L * .09, L * .17), [.50, .36, .21], -L * .29, sheerY(.21, L) + L * .02, 0); part(b, new THREE.BoxGeometry(L * .18, L * .014, L * .20), [.42, .17, .09], -L * .29, sheerY(.21, L) + L * .07, 0); }
  spar(b, [-L * .51, sheerY(0, L) - L * .02, 0], [-L * .54, sheerY(0, L) + L * .10, 0], L * .016, L * .010, WOOD); spar(b, [L * .51, sheerY(1, L) - L * .02, 0], [L * .54, sheerY(1, L) + L * .05, 0], L * .016, L * .010, WOOD); b.position.set(x, 0, z); b.rotation.y = ry; b.userData = { k, ry }; boats.push(b); props.add(b); }
{ const g = new THREE.Group(), st = [.80, .72, .60]; part(g, new THREE.CylinderGeometry(3.0, 4.6, 24, 20), st, 0, 15, 0); part(g, new THREE.CylinderGeometry(4.1, 3.4, 1.4, 20), [.55, .47, .38], 0, 27.6, 0); part(g, new THREE.CylinderGeometry(2.0, 2.0, 4.2, 12), [.95, .80, .45], 0, 30.2, 0); part(g, new THREE.ConeGeometry(2.9, 3.0, 16), [.50, .20, .13], 0, 33.8, 0); part(g, new THREE.BoxGeometry(13, 6, 9), st, 9, 5.5, 2); part(g, new THREE.CylinderGeometry(17, 27, 6, 11), [.34, .28, .21], 3, .4, 0); g.position.set(...LIGHTH); props.add(g); }
// pieces of the modern wall: the same six-sided outline as poly() in the shader, with a rough back
const chunks = SPALL.map(([x, y, R], i) => { const N6 = [...Array(6).keys()].map(k => [k * TAU / 6 + .32 * Math.sin(i * 3.1 + k * 1.7), R * (.82 + .22 * Math.sin(i * 5.3 + k * 2.9))]), v = N6.map(([a, d], k) => { const [b, e] = N6[(k + 1) % 6], q = Math.sin(b - a); return [(d * Math.sin(b) - e * Math.sin(a)) / q, (e * Math.cos(a) - d * Math.cos(b)) / q]; });
  const r = rng(50 + i), ring = (s, z, w) => v.flatMap(([a, b], k) => { const [c, d] = v[(k + 1) % 6]; return [[a, b], [(2 * a + c) / 3, (2 * b + d) / 3], [(a + 2 * c) / 3, (b + 2 * d) / 3]].map(([p, q]) => [p * s * (1 + w * (r() - .5)), q * s * (1 + w * (r() - .5)), z + w * .25 * (r() - .5)]); }), A = [ring(.97, .03, .03), ring(.96, -.08, .10), ring(.68, -.21, .35)], P = [], tri = (a, b, c) => P.push(...a, ...b, ...c);
  for (let q = 0; q < 2; q++) for (let k = 0; k < 18; k++) { const a = A[q][k], b = A[q][(k + 1) % 18], c = A[q + 1][k], d = A[q + 1][(k + 1) % 18]; tri(a, c, b); tri(b, c, d); } for (let k = 0; k < 18; k++) { tri([0, 0, .03], A[0][k], A[0][(k + 1) % 18]); tri([0, 0, -.25], A[2][(k + 1) % 18], A[2][k]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const m = part(S.harb, g, [.295, .30, .30], x, y, 0); m.visible = false; return m; });

// dry grass along the foot of the land wall
{ const g = new THREE.ConeGeometry(.5, 1, 4); g.translate(0, .5, 0); const n = 1500, r = rng(8), m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'uniform float T;varying float vY,vC;void main(){vec4 p=instanceMatrix*vec4(position,1.);vY=position.y;vC=instanceColor.x;p.x+=vY*vY*(.35*sin(T*1.3+p.x*.6)+.12*sin(T*3.1+p.x*2.));gl_Position=projectionMatrix*modelViewMatrix*p;}', fragmentShader: 'varying float vY,vC;uniform float uLight;void main(){vec3 c=mix(vec3(.42,.31,.11),vec3(.36,.36,.12),vC);gl_FragColor=vec4(c*(.35+1.7*vY)*vec3(1.35,1.1,.8)*uLight,1.);}' }), n);
  for (let i = 0; i < n; i++) { const cl = Math.floor(r() * 60), cxx = ((cl * 7.31) % 26) - 13, x = cxx + (r() - .5) * 2.4, z = .7 + r() * 5, h = .7 + 2.0 * r() * r() + (cl % 5 === 0 ? 1. : 0); M4.compose(V(x, -12.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .5, r() * 3, (r() - .5) * .7)), V(.10, h, .10)); m.setMatrixAt(i, M4); m.setColorAt(i, CO.setRGB(r(), 0, 0)); } m.frustumCulled = false; S.land.add(m); }

// ---------- shots ----------
const K3 = (K, t) => V(curve(K.map(k => [k[0], k[1]]), t), curve(K.map(k => [k[0], k[2]]), t), curve(K.map(k => [k[0], k[3]]), t));
const HOME = [19.5, 8.8, 5.6], HAIM = [.2, 6.5, .8], HF = 50;                  // opening frame = last frame; HF = wide lens for the long pier
const DIVE = [-.35, 2.35, -.4];                                            // the spot on the wall the camera goes through
const damT = q => { let a = DAMAGE[0][0], b = DAMAGE[1][0]; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (curve(DAMAGE, m) < q) a = m; else b = m; } return b; };   // when the damage reaches q
function harbour(id, t) {
  const mod = id === 'modern' ? 1 : 0, s = mod ? hitSwell(t) : swell(t), o = { T: t, uPh: s.ph, uTau: s.tau, uPow: s.pow, uSeedK: s.seed % (IMP.length - 1), uRun: Math.max(runUp(s.tau, s.pow), runUp(s.tau0, s.pow0)), uMod: mod, uDam: mod ? curve(DAMAGE, t) : 0, uStorm: id === 'storm' ? curve(STORM, t) : id === 'tear' ? .55 : 0 };
  o.uFoam = clamp(ss(-.1, .5, s.tau) * (1 - .8 * ss(.8, 3.2, s.tau)) * s.pow + .25 * (1 - ss(2.6, 4.5, s.tau0)), 0, 1.2);
  let ps, ta; const a = start(id);
  if (id === 'wave') { const k = ss(0, start('modern') + .4, t); ps = V(...HOME).lerp(V(17.2, 7.7, 5.5), k); ta = V(...HAIM).lerp(V(-2.2, 5.5, .6), k); }
  if (id === 'modern') { const k = (t - a) / 2.6; ps = V(1.7 - .45 * k, 1.9, 10.6 - .8 * k); ta = V(-.35, 1.42, 0); }
  if (id === 'recipe') { const b = start('core') + .62; ps = K3([[a - .2, 15.5, 7.2, 6.6], [b, DIVE[0] + .12, DIVE[1], 1.5]], t); ta = K3([[a - .2, -2.0, 4.6, .3], [mix(a, b, .7), DIVE[0], DIVE[1] + .2, -.3], [b, ...DIVE]], t); }
  if (id === 'tear') { const k = (t - a) / 1.9; ps = V(9.6 - .9 * k, 2.3 + .1 * k, 5.2 - .2 * k); ta = V(-3.5, 3.7, .2); }
  if (id === 'storm') { const e = DUR - .1; ps = K3([[a, DIVE[0] + .3, DIVE[1], 2.6], [atPhrase('storms') + .3, 15.0, 7.4, 6.4], [e, ...HOME]], t); ta = K3([[a, ...DIVE], [atPhrase('storms'), -1.8, 5.0, .3], [e, ...HAIM]], t); }
  o.uLight = 1 - .22 * o.uStorm; set(o); look(ps, ta, 175, mod ? 30 : HF);
  props.visible = !mod; for (const b of boats) { const { k, ry } = b.userData, w = k * TAU * t / DUR; b.position.y = .10 * Math.sin(w); b.rotation.set(.045 * Math.sin(w * 2 + 1), ry, .02 * Math.sin(w + 2)); }
  chunks.forEach((m, i) => { const [x, y, , q] = SPALL[i], t0 = damT(q), s = t - t0; m.visible = !!mod && s >= 0 && s < 1.6; if (m.visible) { m.position.set(x + (i % 2 ? .12 : -.10) * s, y - .06 * ss(0, .1, s) - 3.6 * s * s, .02 + .9 * ss(0, .5, s) * (.7 + .1 * i)); m.rotation.set(1.9 * s * s * (1 + .3 * (i % 3)), .5 * s * (i % 2 ? 1 : -1), 1.1 * s * s * (i % 2 ? -1 : 1)); } });
  spray[0].uTa.value = s.tau; spray[0].uPw.value = s.pow; spray[0].uSd.value = s.seed % (IMP.length - 1); spray[1].uTa.value = s.tau0; spray[1].uPw.value = s.pow0; spray[1].uSd.value = s.seed0 % (IMP.length - 1);
  bloom.strength = .20; return S.harb;
}
const HG = [32.98, 32.42];                                                    // a gap beside the middle ash grain
const youngK = (p, g) => p.late ? ss(p.late, p.late + .04, g) : ss(p.b * .2, p.b * .2 + .11, g) * (.72 + .12 * ss(.2, .24, g) + .30 * ss(.8, 1, g));
function core(t, id = 'core') {
  const g = curve(GROW, t), d = curve(DISS, t), a = start('core'), b = start('gap') + .5; coreP.count = 0;
  for (const p of YOUNG) { const k = youngK(p, g), rec = .13 + d * .16; if (k > 0) put(coreP, p.cx + p.dx * (p.L - rec), p.cy + p.dy * (p.L - rec), p.z, V(Math.cos(p.th), Math.sin(p.th), p.dz), p.roll, p.len * k, p.wid * ss(0, .5, k), .016, [.4 + .6 * p.c, p.c, .10 + (p.late ? .35 * (1 - ss(p.late + .03, p.late + .09, g)) : 0)]); } flush(coreP);
  set({ T: t, uFlow: curve(FLOW, t), uDis: d, uLight: 1, uHi: ss(at('volcanic', 1), end('volcanic ash'), t) * (1 - ss(atPhrase('Salt water'), atPhrase('Salt water') + .8, t)) });
  if (id === 'later') { const q = ss(start('later') - .2, start('storm') + .7, t); look(V(mix(33.7, 32.4, q), mix(30.0, 30.5, q), mix(3.7, 4.4, q)), V(32.75, 32.55, -.1)); bloom.strength = .22; return S.core; }   // low across the broken face, not straight into a gap
  const z = curve([[a, 27], [atPhrase('Salt water'), 13.5], [atPhrase('dissolves parts'), 7.2], [tMin, 5.6], [b, 3.1]], t), k = ss(atPhrase('Salt water'), tMin, t);
  look(V(mix(32.7, HG[0], k) + .5 * Math.sin(t * .35), mix(32.6, HG[1], k) - .10 * z, z), V(mix(32.5, HG[0], k), mix(32.5, HG[1], k), -.1)); bloom.strength = .20; return S.core;
}
function gap(id, t) {
  const g = curve(GROW, t); gapP.count = 0; for (const p of PLATES) { const l = plateLen(p, g), young = p.b > .6 ? 1 - ss(p.b + .06, p.b + .3, g) : 0; if (l > .004) put(gapP, p.s * (.70 + .10 * p.z), p.y, p.z, V(-p.s, p.dy, p.dz), p.roll, l + .06 * ss(0, .1, l), p.wid * ss(0, .35, l / p.len), p.th, [p.c, p.c, .04 + (id === 'feed' ? .10 : .45) * young]); } flush(gapP);
  const a = start(id); let ps, ta, d0;
  if (id === 'gap') { const k = ss(a, start('tear') + .3, t); d0 = mix(6.6, 5.4, k); ps = V(.55 - .75 * k, .15 - .1 * k, d0); ta = V(0, .05, 0); }
  if (id === 'feed') { const k = (t - a) / 2; d0 = 5.0; ps = V(-.85 + .4 * k, 1.7 - .3 * k, 5.0 - .4 * k); ta = V(.05, .0, -.1); }
  set({ T: t, uGrow: g, uClose: 1, uLoad: d0 - .1, uFlow: INFLOW(t), uDis: ss(start('feed'), start('feed') + .25, t), uLight: id === 'feed' ? .74 : 1 }); look(ps, ta); bloom.strength = id === 'feed' ? .14 : .26; return S.gap;
}
const LZ = -2.08;                                                             // depth of the exposed core behind the facing
function land(t) {
  const a = start('land'), t1 = atPhrase('Look closely'), t2 = atPhrase('little white'), t3 = atPhrase('repair kit'), t4 = atPhrase('crack opens'), e = start('lab') + .3;
  const lg = curve([[a - .2, Math.log(80)], [t1, Math.log(66)], [t2 + .5, Math.log(10.5)], [t3 - .6, Math.log(8.2)], [t4, Math.log(3.9)], [atPhrase('dissolves some'), Math.log(3.0)], [atPhrase('lime travels'), Math.log(3.1)], [e, Math.log(3.6)]], t), d = Math.exp(lg), k = ss(Math.log(66), Math.log(10), lg);
  const ty = curve([[t4, .02], [end('those lumps'), -.05], [atPhrase('dissolves some'), .02], [atPhrase('lime travels'), -.05], [end('along the crack'), -.22], [e, -.16]], t);
  set({ T: t, uClose: ss(Math.log(14), Math.log(8), lg) , uCr: curve(CRACK, t), uWa: curve(WATER, t), uDi: curve(LDISS, t), uMk: curve(MILK, t), uSe: curve(SEAL, t), uHi: .55 * ss(t3, t3 + .4, t) * (1 - ss(t4 - .2, t4 + .4, t)), uLight: 1 });
  // the camera keeps gliding round the lump, always at an angle, so the lumps show their depth
  const yaw = curve([[t2, -.80], [t3, .62], [t4 + .2, .34], [atPhrase('dissolves some'), -.30], [atPhrase('lime travels'), -.36], [e, .22]], t), pit = curve([[t2, -.72], [t3, -.62], [t4 + .2, -.38], [e, -.22]], t);
  U.uL.value = LUMPS_LAND; look(V(mix(-14, Math.sin(yaw) * Math.cos(pit) * d, k), mix(-5, ty + Math.sin(pit) * d, k), LZ + mix(d, Math.cos(yaw) * Math.cos(pit) * d, k)), V(mix(.3, 0, k), mix(.2, ty, k), LZ)); bloom.strength = .18; return S.land;
}
function lab(id, t) {
  const a = start(id), h0 = atPhrase('sealed its'), h1 = end('within weeks'), k = (t - a) / 4.4;
  U.uL.value = LUMPS_LAB;
  if (id === 'lab') { const y = .5 + .5 * Math.cos(clamp((t - h0) / (h1 - h0)) * TAU * 3);   // days passing at the window while the crack heals
    set({ T: t, uScene: 0, uCr: -1.6, uWa: curve(LWATER, t), uDi: 0, uSe: curve(LSEAL, t), uCW: 1.55, uDay: .74 + .26 * y }); look(V(1.1 - .9 * k, 2.1, 10.6 - 1.7 * k), V(.04, 1.42, 0)); }
  else { set({ T: t, uScene: 1, uLoad: curve(LOAD, t), uDay: .95 }); const q = (t - a) / 2.8; look(V(-.6 + .5 * q, 1.6, 10.2 - .7 * q), V(0, 1.30, 0)); }
  bloom.strength = .16; return S.lab;
}
const one = (id, t) => { const s = ['wave', 'modern', 'recipe', 'tear', 'storm'].includes(id) ? harbour(id, t) : id === 'core' || id === 'later' ? core(t, id) : ['gap', 'feed'].includes(id) ? gap(id, t) : id === 'land' ? land(t) : lab(id, t); sync(); return s; };
function draw3D(t) {
  const i = SH.findIndex(s => s[0] === shotAt(t)), [id, a, q, how] = SH[i]; if (!i || t >= a + q) return one(id, t);
  const glow = [];                                                            // blend the bloom too, or it jumps on the first blended frame
  for (const [n, rt] of [[SH[i - 1][0], rtA], [id, rtB]]) { const s = one(n, t); glow.push(bloom.strength); renderer.setRenderTarget(rt); renderer.render(s, cam); } renderer.setRenderTarget(null);
  U.uK.value = how === 'iris' ? ((t - a) / q) ** 1.4 * 1.0 : ss(a, a + q, t); U.uIris.value = how === 'iris' ? 1 : 0; bloom.strength = mix(glow[0], glow[1], ss(a, a + q, t)); return S.mix;
}

// ---------- words on the picture ----------
const f = (t, a, b, q = .22) => ss(a, a + q, t) * (1 - ss(b - q, b, t)), ASH = '#ffb56b', SEA = '#7fe9f2', CRY = '#eafffb', LIME = '#ffffff';
const LAB = {
  modern: ['MODERN CONCRETE', atPhrase('modern concrete') - .45, start('recipe') - .02], ash: ['VOLCANIC ASH', at('volcanic', 1), atPhrase('filters')], sea: ['SALT WATER', atPhrase('filters'), atPhrase('dissolves parts') + .3], min: ['NEW MINERALS', tMin, start('gap') - .02], flat: ['FLAT CRYSTALS', tFlat + .3, atPhrase('like fingers')],
  lumps: ['WHITE LUMPS', atPhrase('white lumps'), atPhrase('people took')], slop: ['SLOPPY MIXING?', atPhrase('sloppy'), atPhrase('They seem') + .05], kit: ['REPAIR KIT', atPhrase('repair kit'), end('crack opens')], lime: ['LIME', atPhrase('some of the') + .1, atPhrase('lime travels') + .5], seal: ['NEW CRYSTAL', atPhrase('new crystal', 1), start('lab') - .02],
  test: ['LAB TEST', at('lab') - .1, start('press') - .02], rom: ['ROMAN', atPhrase('Roman concrete is'), start('later') - .02], ours: ['MODERN', atPhrase('Roman concrete is'), start('later') - .02], kept: ['NEW CRYSTALS', tKept, start('storm') - .02] };
function overlay(t) {
  const L = (k, x, y, al, an, col) => label(LAB[k][0], x, y, al, an, col, f(t, LAB[k][1], LAB[k][2])), id = shotAt(t);
  if (id === 'modern') L('modern', 540, 300, 'center', null, '#ffffff');
  if (id === 'core') { L('ash', 540, 330, 'center', [32.5, 32.62, .15], ASH); L('sea', 540, 330, 'center', null, SEA); L('min', 540, 330, 'center', null, CRY); }
  if (id === 'gap') L('flat', 540, 300, 'center', null, CRY);
  if (id === 'land') { L('lumps', 540, 330, 'center', [0, .08, LZ], LIME); L('slop', 540, 330, 'center', null, '#ffb0a0'); L('kit', 540, 330, 'center', null, '#ffe14d'); L('lime', 230, 420, 'center', [-.10, .06, LZ], LIME); L('seal', 540, 300, 'center', null, CRY); }
  if (id === 'lab') L('test', 540, 215, 'center', null, '#ffffff');
  if (id === 'press') { const [x0, y0] = proj(-.57, .40, .52), [x1] = proj(.57, .40, .52); L('rom', x0, y0 + 100, 'center', null, ASH); L('ours', x1, y0 + 100, 'center', null, '#dfe6ea');
    const k = f(t, LOAD[0][0], start('later') - .02), dy = 26 * ss(LOAD[0][0], LOAD[3][0], t); for (const x of [x0, x1]) arrow(x, 330 + dy, x, 500 + dy, '#ffffff', k); }
  if (id === 'later') L('kept', 540, 300, 'center', null, CRY);
}
const EV = [[.05, 'whoosh', 'wave hits the wall'], [IMP[1][0], 'whoosh', 'second wave'], [atPhrase('ruins'), 'thud', 'modern wall breaks up'], [atPhrase('Here'), 'rumble', 'sea at the Roman wall'], [start('core'), 'whoosh', 'through the surface'], [at('volcanic', 1), 'tick', 'ash named'], [atPhrase('filters'), 'shimmer', 'seawater filters in'], [tMin, 'chime', 'crystals start'], [tFlat, 'rise', 'plates grow'], [tGrip - .15, 'thud', 'plates locked'], [atPhrase('tearing'), 'rumble', 'big wave'], [tFeed, 'shimmer', 'water feeds the crystals'], [start('land'), 'whoosh', 'to the city wall'], [atPhrase('Look closely'), 'whoosh', 'closer'], [atPhrase('white lumps'), 'tick', 'lumps'], [atPhrase('sloppy'), 'buzz', 'sloppy mixing'], [atPhrase('repair kit'), 'chime', 'repair kit'], [atPhrase('crack opens'), 'thud', 'crack'], [atPhrase('water seeps'), 'shimmer', 'water in the crack'], [atPhrase('hardens again'), 'rise', 'crystal fills the crack'], [atPhrase('sealed its'), 'shimmer', 'lab crack heals'], [end('within weeks') - .1, 'chime', 'sealed'], [atPhrase('weaker'), 'thud', 'Roman block cracks'], [tKept, 'rise', 'still growing'], [start('storm'), 'whoosh', 'back outside'], [atPhrase('storms'), 'rumble', 'storm wave'], [DUR - .3, 'whoosh', 'the first wave again']];

run({ duration: DUR, shots: SH.map(s => [s[0], s[1]]), events: EV, draw3D, overlay, expect: Object.values(LAB).map(([s, a, b]) => [s, Math.min(a + .35, (a + b) / 2)]), selfCheck: () => {
  const bad = [], ok = (c, m) => c || bad.push(m), g = t => curve(GROW, t);
  ok(g(start('later')) >= g(tGrip), '"kept growing" must start from the size reached at the grip'); ok(g(end('growing inside')) > g(start('later')) + .1, 'crystals must visibly grow at "kept growing"');
  ok(g(tMin - .01) === 0, 'no crystals before "new minerals"'); ok(curve(DISS, atPhrase('dissolves parts')) === 0 && curve(FLOW, atPhrase('Salt water') - .01) < 0, 'water or dissolving is early');
  ok(PLATES.slice(0, NBIG).every(p => reach(p, g(tGrip)) > .75), 'at the grip every big plate must reach past the middle of the gap (its root is .70 from it)');
  ok(curve(CRACK, end('those lumps')) < LUMPS_LAND[1].y - .12, 'crack must be through both lumps when the words say so'); ok(curve(CRACK, atPhrase('hardens again')) <= -1.6, 'crack must have stopped before it heals');
  ok(curve(SEAL, end('new crystal')) === 1 && curve(LSEAL, end('within weeks')) === 1, 'cracks must be sealed on the words'); ok(curve(STORM, DUR) === 0, 'storm must be over at the loop');
  ok(Math.abs(swell(DUR).tau - swell(0).tau) < .01 && swell(DUR).seed % (IMP.length - 1) === swell(0).seed, 'the last wave must be the first wave');
  for (const [n, K] of Object.entries({ crystals: GROW, seawater: FLOW, dissolving: DISS, damage: DAMAGE, 'lime dissolving': LDISS, 'land seal': SEAL, 'lab seal': LSEAL, load: LOAD })) bad.push(...grows(n, t => curve(K, t), 0, DUR));
  ok(HIT < DAMAGE[0][0] && curve(LWATER, LSEAL[0][0]) < -1.2, 'the wave must strike before the modern wall cracks, and water must fill the lab crack before it heals');
  bad.push(...grows('crack length', t => -curve(CRACK, t), 0, DUR), ...grows('plate length', t => PLATES.reduce((s, p) => s + plateLen(p, g(t)), 0), 0, DUR)); return bad; } });
