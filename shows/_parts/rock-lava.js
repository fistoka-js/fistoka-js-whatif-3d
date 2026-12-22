// ROCK AND LAVA: solid rock close up, cracked into blocks, that glows in the cracks and partly melts into flowing lava.
// From: volcano-custom. A whole backdrop that fills the picture, not an object. It lies in the plane z = 0; blocks are about .4 wide.
// Use:  const R = makeRockLava(); scene.add(R.obj);
//       each frame:  look(V(0, 0, 7), V(0, 0, 0)); R.update(t, curve([[1, .13], [3, .44], [5, 1]], t));      // how much has melted, 0..1
// update(t, melt): call it after look(). It also sets the exposure and the bloom.
// Weak points: flat, so look straight at it (a tilted view shows a painted wall). Even at melt 1 about half of the blocks stay solid. Fine edges want the FXAA pass (see README).
import { THREE, V, cam, renderer, bloom } from '/starter/stage.js';


const COMMON = `precision highp float;
uniform float T,uMelt;uniform mat4 IPV;uniform vec3 CP;
varying vec2 vUv;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
const mat2 M2=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*n2(p);w+=a;p=M2*p+7.3;a*=.5;}return s/w;}
vec4 vorE(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr,id;float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)*.86+.07-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 id=h22(n+mg+17.);float f1=sqrt(md);md=8.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),r=g+h22(n+g)*.86+.07-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return vec4(md,id,f1);}
vec3 ramp(float h){vec3 c=mix(vec3(.13,.008,.002),vec3(1.15,.135,.006),smoothstep(0.,.62,h));return mix(c,vec3(2.7,.98,.12),smoothstep(.55,1.12,h));}
float heat(vec2 p,float t){vec2 q=vec2(fbm(p+vec2(0.,-t*.16),4),fbm(p*1.1+vec2(5.2,t*.12),4));
 float f=fbm(p*1.2+2.6*q+vec2(0.,-t*.22),5),r=1.-abs(2.*fbm(p*1.7+3.2*q+9.,4)-1.);return smoothstep(.28,.78,f)*.72+pow(r,7.)*.42;}
vec3 ray(){vec4 q=IPV*vec4(vUv*2.-1.,1.,1.);return normalize(q.xyz/q.w-CP);}
vec2 plane(vec3 rd){return CP.xy-rd.xy*CP.z/rd.z;}
`;
const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

const FRAG = COMMON + `
void main(){vec2 p=plane(ray());float z=fbm(p*1.1+2.,4);vec2 q=p*2.6+.55*vec2(fbm(p*1.7,4),fbm(p*1.7+9.,4));vec4 v=vorE(q);
 float some=smoothstep(.60,.38,z+.1*v.z);                         // only some of the rock melts
 float w=uMelt*(.012+.46*some*smoothstep(.05,1.,uMelt+.35*v.y))+.10*smoothstep(.55,1.,uMelt)*v.z;float d=v.x-w*step(.001,uMelt);float rough=(fbm(p*9.,5)-.5)*.05;d+=rough*uMelt;
 vec4 sb=vorE(q*2.9+v.yz*8.);float ck=sb.y;                          // each block is itself a mix of crystals, like granite
 vec3 g=ck<.30?vec3(.50,.29,.22):ck<.58?vec3(.40,.30,.26):ck<.80?vec3(.21,.13,.11):vec3(.32,.21,.15);g*=.32+.32*v.z+.18*sb.z;g*=.6+.4*smoothstep(0.,.05,sb.x);
 float e=.006;vec2 a=vec2(cos(v.z*TAUX),sin(v.z*TAUX));float s0=fbm(q*7.+v.yz*30.,5),sx=fbm((q+vec2(e,0.))*7.+v.yz*30.,5),sy=fbm((q+vec2(0.,e))*7.+v.yz*30.,5);
 vec3 n=normalize(vec3((s0-sx)*.55/e*.09+a.x*.42,(s0-sy)*.55/e*.09+a.y*.42,1.));float bev=smoothstep(.10,0.,d);vec4 vx=vorE(q+vec2(.02,0.)),vy=vorE(q+vec2(0.,.02));n=normalize(n+vec3((v.x-vx.x),(v.x-vy.x),0.)*bev*38.*vec3(1.,1.,0.));
 vec3 L=normalize(vec3(-.5,.65,.6));float cl=sin(dot(q,a)*38.+s0*4.)*.5+.5;vec3 col=g*(.42+1.25*max(dot(n,L),0.))*(.70+.45*s0+.10*cl);col+=vec3(.9,.85,.8)*pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),26.)*.5;
 col*=.45+.55*smoothstep(0.,.03,v.x);
 vec3 m=ramp((.24+.85*heat(p*1.25,T))*mix(1.,1.08,uMelt));
 col+=vec3(1.25,.22,.022)*exp(-max(d,0.)*8.)*smoothstep(0.,.18,uMelt)*(.35+col)*(.25+some);col+=vec3(.25,.03,.004)*uMelt;
 col+=vec3(1.25,.17,.012)*smoothstep(.62,.36,z)*smoothstep(0.,.22,uMelt)*(.2+1.1*s0);      // the hottest patches of solid rock glow before they melt
 col=mix(col,m,smoothstep(.012,-.012,d)*smoothstep(0.,.1,uMelt));col+=vec3(1.5,.6,.1)*exp(-abs(d)*55.)*smoothstep(.02,.3,uMelt)*.45;
 float vg=length(vUv-vec2(.5,.58));col*=1.08-.75*vg*vg;gl_FragColor=vec4(clamp(col,0.,30.),1.);}`.replaceAll('TAUX', '6.2832');

export function makeRockLava() {
const U = { T: { value: 0 }, uMelt: { value: 0 }, IPV: { value: new THREE.Matrix4() }, CP: { value: V(0, 0, 0) } };
const sync = () => { U.IPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.CP.value.copy(cam.position); };
const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -10;
return { obj: m, update: (t, melt) => { U.T.value = t; U.uMelt.value = melt; sync(); renderer.toneMappingExposure = .62; bloom.strength = .24; } };
}
