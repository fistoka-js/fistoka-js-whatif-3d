// SEA: open water with rolling swell, small waves, glitter from a low sun, thin white foam on the crests, and a cloudy warm sky. It can turn from calm and golden to grey and stormy.
// From: roman-custom (its harbour wall, boats, spray and shore are left out). A whole backdrop (sky included) that fills the picture. Units: 1 = 1 m. The water lies at about y = 0; the swell runs along z.
// Use:  const S = makeSea(DUR); scene.add(S.obj);
//       each frame:  look(V(19.5, 6, 12), V(4, 1, 0), 175, 50); S.update(t);
// update(t, storm): call it after look(). storm 0 = calm golden evening, 1 = grey storm. It also sets the exposure and the bloom. DUR (the video's length) makes the waves and clouds loop.
// Things you add to the scene are hidden correctly behind the waves (it writes depth), but they get no reflection and no foam round them.
// Weak points: seen from above only, not from under water. From high up in a storm the waves stand in rows that look too regular: stay under about 5 m. A pale cloud lies low on the horizon and shows as a bright patch when you look along -x in the calm sea.
import { THREE, V, cam, renderer, bloom } from '/starter/stage.js';

export function makeSea(DUR) {
const CRESTS = Math.max(2, Math.round(DUR / 3.4));   // one swell every 3.4 s or so; a whole number per video, so it loops
const FRAG = `precision highp float;precision highp int;
#define PI 3.14159265
#define TAU 6.2831853
const float DUR=${DUR.toFixed(3)};
uniform float T,uPh,uStorm;uniform mat4 IPV,PV;uniform vec3 CP;
varying vec2 vUv;
float sat(float x){return clamp(x,0.,1.);}
// whole-number hash: the usual float one rounds differently on two sides of a cell and leaves straight seams in the stone
vec3 h33(vec3 p){uvec3 v=uvec3(ivec3(floor(p+.5)))*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return vec3(v>>8u)/16777216.;}
float h21(vec2 p){return h33(vec3(p,7.)).x;}
vec2 h22(vec2 p){return h33(vec3(p,3.)).xy;}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<7;i++){if(i>=o)break;s+=a*n2(p);w+=a;p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s/w;}
vec4 vorE(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr,id;float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)*.86+.07-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 id=h22(n+mg+17.);float f1=sqrt(md);md=8.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),r=g+h22(n+g)*.86+.07-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return vec4(md,id,f1);}
vec3 ray(){vec4 w=IPV*vec4(vUv*2.-1.,1.,1.);return normalize(w.xyz/w.w-CP);}
void depthAt(vec3 p){vec4 c=PV*vec4(p,1.);gl_FragDepth=clamp(c.z/c.w*.5+.5,0.,1.);}
float cell(vec2 x){vec2 n=floor(x),f=fract(x);float a=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)-f;a=min(a,dot(r,r)+.10*h21(n+g+3.));}return sqrt(a);}   // round spots
const vec3 SUN=vec3(.7733,.3673,.5170);
float per(float w){return floor(w*DUR/TAU+.5)*TAU/DUR;}                                                 // whole turns per video: the sea loops
vec3 sky(vec3 d,bool cl){float h=max(d.y,0.);
 vec3 g=mix(vec3(1.42,.88,.44),vec3(.66,.66,.62),smoothstep(0.,.13,h));g=mix(g,vec3(.13,.32,.60),smoothstep(.07,.42,h));
 vec3 s=mix(vec3(.62,.42,.27),vec3(.17,.20,.25),smoothstep(0.,.16,h));float st=uStorm*.85;
 g=mix(g,s,st);
 if(cl){vec2 q=d.xz/(h+.16)*.9+vec2(sin(TAU*T/DUR),cos(TAU*T/DUR))*.5;float c=fbm(q*1.1,6),c2=fbm(q*1.1+vec2(.16,.10),5);float m=smoothstep(.46-.14*st,.74-.1*st,c);
  vec3 cc=mix(vec3(1.35,.92,.58),vec3(.40,.38,.44),sat(.5+(c2-c)*-4.+.2));cc=mix(cc,mix(vec3(.75,.55,.42),vec3(.12,.14,.18),sat(.6+(c-c2)*5.)),st);g=mix(g,cc,m*mix(.62,.88,st)*smoothstep(.0,.06,h));}
 return g;}
vec2 wdx(vec2 p,vec2 d,float f,float ts){float x=dot(d,p)*f+ts,w=exp(sin(x)-1.);return vec2(w,-w*cos(x));}
float chop(vec2 p,int it){float a=0.,f=1.,tm=1.6,w=1.,sv=0.,sw=0.;for(int i=0;i<26;i++){if(i>=it)break;vec2 d=vec2(sin(a),cos(a));vec2 r=wdx(p,d,f,T*per(tm)+float(i)*1.7);p+=d*r.y*w*.38;sv+=r.x*w;sw+=w;w*=.80;f*=1.19;tm*=1.075;a+=1232.399963;}return sv/sw;}
// every crest has its own height, length and bend; the change from one crest to the next happens in the trough, where the swell is zero
float swl(vec2 p){float P=p.y/7.5+uPh,id=mod(floor(P+.5),${CRESTS.toFixed(1)}),c=cos(PI*P);c*=c;float a=.28+1.05*n2(vec2(p.x*.093+id*17.37,id*3.1+.5))+.55*n2(vec2(p.x*.27+id*7.71,id*2.3+30.5));P+=c*(.44*(n2(vec2(p.x*.077+id*9.7,50.))-.5)+.10*(n2(vec2(p.x*.45+id*5.3,60.))-.5));return pow(.5+.5*cos(TAU*P),2.2)*a;}
float seaH(vec2 p,int it){return (chop(p*1.05,it)-.42)*(.62+.62*uStorm)+swl(p)*(.38+.55*uStorm)+.26*(.6+.6*uStorm)*(n2(p*vec2(.21,.15)+vec2(3.*sin(TAU*T/DUR),2.*cos(TAU*T/DUR)))-.5)-.22;}
float lace1(vec2 p){vec2 w=vec2(fbm(p*1.3,3),fbm(p*1.3+9.,3));vec4 a=vorE(p*1.9+w*3.4),b=vorE(p*6.4+w*6.0+4.);float br=smoothstep(.25,.62,fbm(p*.9+w+20.,4));return sat((.40*(1.-smoothstep(.0,.30,a.x))+.40*(1.-smoothstep(0.,.40,b.x)))*(.40+.75*br)+.95*(fbm(p*11.,5)-.42)+.14*br);}
float lace(vec2 p){float k=T*18./DUR,f1=fract(k),f2=fract(k+.5);vec2 v=vec2(.25,.9);return mix(lace1(p-v*f2+5.3),lace1(p-v*f1),1.-abs(2.*f1-1.));}   // drifting foam, two overlapping loops
void main(){vec3 rd=ray(),ro=CP,col;float td=1e4;
 // sea: march down through the wave band
 float ts=1e5;float hiB=1.8+1.9*uStorm;if(rd.y<.02||ro.y<hiB){float t=max(0.,(ro.y-hiB)/max(-rd.y,1e-4)),st=0.;for(int i=0;i<90;i++){vec3 p=ro+rd*t;float d=p.y-seaH(p.xz,12);if(d<.004*(1.+t*.1)){ts=t;break;}t+=max(d*.62,.004)*(1.+t*.01);if(t>140.||p.y>hiB+.1&&rd.y>0.)break;}if(ts>1e4&&rd.y<-.0005)ts=min(ro.y/-rd.y,4000.);}
 if(ts<1e4){td=ts;vec3 p=ro+rd*ts;float e=.006+.0014*ts;int it=26;float h0=seaH(p.xz,it);vec3 n=normalize(vec3(h0-seaH(p.xz+vec2(e,0.),it),e,h0-seaH(p.xz+vec2(0.,e),it)));n=normalize(mix(n,vec3(0.,1.,0.),sat(ts/170.)*.9));
  vec3 r=reflect(rd,n);if(r.y<0.)r.y=-r.y;float fr=.02+.98*pow(1.-max(dot(n,-rd),0.),5.);vec3 rf=sky(r,true);
  float hh=sat((h0+.35)*1.05);vec3 body=mix(vec3(.004,.040,.050),vec3(.03,.24,.235),hh*hh)*(1.+.7*max(dot(n,SUN),0.));body+=vec3(.05,.33,.27)*pow(hh,3.)*pow(sat(1.-abs(dot(n,rd))),1.5)*.9;body=mix(body,body*vec3(.75,.80,.85),uStorm);
  body*=mix(1.5,.80,uStorm);fr=min(fr,.62);col=mix(body,rf,fr*.92);col+=mix(vec3(6.,3.7,1.7),vec3(1.2),uStorm*.7)*pow(max(dot(r,normalize(vec3(.62,.20,-.62))),0.),260.)*.55;
  float cr=smoothstep(.50,.80,swl(p.xz))*smoothstep(.30,.75,h0+.25*uStorm),F=sat(cr*(.34+.25*uStorm)+.04+.05*uStorm)*(1.-sat(ts/90.)),l=lace(p.xz*1.1),bub=smoothstep(.10,.50,cell(p.xz*13.))*.35+.65*fbm(p.xz*21.,3);
  float fo=sat(smoothstep(1.0-F,1.62-F,l+.10*n.y)*(.40+.85*bub));
  vec3 fc=mix(vec3(.50,.60,.66),vec3(1.45,1.16,.86),sat(max(dot(n,SUN),0.)*1.35))*mix(1.,.62,uStorm)*(.62+.62*bub);col=mix(col,fc,fo*.92);
  col=mix(col,sky(normalize(vec3(rd.x,.015,rd.z)),false),sat(1.-exp(-ts*.0042))*.9);}
 else{col=sky(rd,true);td=300.;}
 col=mix(col,sky(vec3(rd.x,.05,rd.z),false),.30*sat(td/160.));
 float vg=length(vUv-vec2(.5,.58));col*=1.07-.5*vg*vg;depthAt(ro+rd*min(td,300.));gl_FragColor=vec4(clamp(col*(1.-.22*uStorm),0.,20.),1.);}`;
const U = { T: { value: 0 }, uPh: { value: 0 }, uStorm: { value: 0 }, IPV: { value: new THREE.Matrix4() }, PV: { value: new THREE.Matrix4() }, CP: { value: V(0, 0, 0) } };
const sync = () => { U.IPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.PV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); U.CP.value.copy(cam.position); };
const obj = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FRAG, depthFunc: THREE.AlwaysDepth })); obj.frustumCulled = false; obj.renderOrder = -10;
return { obj, update: (t, storm = 0) => { U.T.value = t; U.uPh.value = t * CRESTS / DUR; U.uStorm.value = storm; sync(); renderer.toneMappingExposure = .72; bloom.strength = .20; } };
}
