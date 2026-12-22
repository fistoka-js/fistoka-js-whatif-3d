// How a volcano really erupts. Every picture is a full-screen ray-traced shader plus instanced bubbles, rocks and foam drops.
// Everything is a pure function of t. Colours: magma and soda = orange, gas = pale blue-white.
import { THREE, run, look, V, ss, mix, clamp, curve, rng, label, text, arrow, circle, proj, words, cam, renderer, bloom, composer, TAU, W, H } from '/starter/stage.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
const DUR = +(words[words.length - 1].end + 2.5).toFixed(2);

// ---------- main quantities, keyed to the words ----------
const CAP_OFF = 1.64, CAP_OFF2 = 49.85, BLAST = 42.84, PLUG_OFF = 49.45;
const FOAM = [[1.75, 0], [2.7, 1]], FOAM2 = [[49.95, 0], [50.6, 1]];           // soda foam outside the bottle
const FIZZ = [[.25, 0], [1.4, .35], [2.0, 1]];                                 // bubbles inside the soda
const WIPE = [[50.35, -.25], [51.15, 1.3], [51.45, 1.3], [52.35, -.3]];        // foam covers the lens, then slides off
const MELT = [[6.2, .13], [6.68, .28], [7.3, .35], [8.1, .44], [8.4, .47], [9.6, 1]];       // share of the rock that has melted
const CREEP = [[10.2, -13.5], [12.2, -11.6], [13.15, -5.6]];                 // height of the rising magma fingers
const CHAMBER = [[13.1, 0], [14.1, 1]];                                       // how far the chamber has filled
const FRONT = [[20.0, -3.75], [22.3, 1.3]];                                     // top of the climbing magma
const SQUEEZE = [[15.9, 1.5], [16.95, 1]];                                     // the dissolved gas, a faint pale tint, pressed together
const HERO = [[28.85, .0345], [30.45, .537]];                                    // one bubble: 15.6x wider = about 3800x the volume
const FULL = 2.45;                                                             // magma level under the rock cap, 45.9 to 49.45

// ---------- shaders ----------
const COMMON = `precision highp float;
uniform float T,uAR; uniform mat4 IPV; uniform vec3 CP; uniform sampler2D uBg;
uniform float uCut,uChamber,uCreep,uFront,uPlug,uLava,uCrack,uBulge,uTop,uTau,uGlow,uFlash,uSource;
uniform float uNight,uMelt,uThick,uLvl,uPress,uGas,uStreak,uHeat,uFoamHead;
uniform vec2 bOff; uniform float bRot,uFoam,uFizz,uWipe,uCapY,uCapR,uCapX,uLevel;
varying vec2 vUv;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}
const mat2 M2=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*n2(p);w+=a;p=M2*p+7.3;a*=.5;}return s/w;}
float fbm3(vec3 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<6;i++){if(i>=o)break;s+=a*n3(p);w+=a;p=p.yzx*2.03+3.1;a*=.5;}return s/w;}
vec4 vorE(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr,id;float md=8.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)*.86+.07-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 id=h22(n+mg+17.);float f1=sqrt(md);md=8.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),r=g+h22(n+g)*.86+.07-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return vec4(md,id,f1);}
vec3 vor3(vec3 x){vec3 n=floor(x),f=fract(x);float a=9.,b=9.;for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(i,j,k),r=g+h33(n+g)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),0.);}
vec3 ramp(float h){vec3 c=mix(vec3(.13,.008,.002),vec3(1.15,.135,.006),smoothstep(0.,.62,h));return mix(c,vec3(2.7,.98,.12),smoothstep(.55,1.12,h));}
float heat(vec2 p,float t){vec2 q=vec2(fbm(p+vec2(0.,-t*.16),4),fbm(p*1.1+vec2(5.2,t*.12),4));
 float f=fbm(p*1.2+2.6*q+vec2(0.,-t*.22),5),r=1.-abs(2.*fbm(p*1.7+3.2*q+9.,4)-1.);return smoothstep(.28,.78,f)*.72+pow(r,7.)*.42;}
vec3 magma(vec2 p){float h=heat(p,T);return ramp(h*mix(1.,.62,uThick)*uHeat);}
float rockH(vec2 p){vec2 w=p+.5*vec2(fbm(p*1.1,3),fbm(p*1.1+4.,3));float cr=abs(2.*fbm(w*vec2(1.5,1.1)+2.,4)-1.),bed=n2(vec2(w.y*9.,w.x*.7));return fbm(w*vec2(1.9,6.),4)*.40+bed*.16+smoothstep(0.,.045,cr)*.10+fbm(p*17.,4)*.16;}
vec3 rockN(vec2 p,out float h){float e=.012;h=rockH(p);return normalize(vec3(h-rockH(p+vec2(e,0.)),h-rockH(p+vec2(0.,e)),e*2.2));}
vec3 ray(){vec4 q=IPV*vec4(vUv*2.-1.,1.,1.);return normalize(q.xyz/q.w-CP);}
vec2 plane(vec3 rd){return CP.xy-rd.xy*CP.z/rd.z;}
vec3 dusk(vec3 rd){float y=rd.y;vec3 c=mix(vec3(1.05,.42,.17),vec3(.46,.17,.30),smoothstep(-.02,.13,y));c=mix(c,vec3(.13,.11,.30),smoothstep(.10,.30,y));c=mix(c,vec3(.045,.06,.18),smoothstep(.28,.65,y));
 vec2 q=rd.xy/max(.15,-rd.z);float cl=fbm(vec2(q.x*2.2+T*.012,q.y*8.)+fbm(q*3.,3),6);c=mix(c,mix(vec3(1.25,.45,.28),vec3(.30,.16,.32),smoothstep(.05,.45,y)),smoothstep(.52,.78,cl)*.75);
 vec2 s=floor(q*190.);float st=h21(s);c+=vec3(.8,.85,1.)*step(.9965,st)*smoothstep(.12,.45,y)*(.5+.5*sin(T*3.+st*900.))*smoothstep(.6,.45,cl);return c*mix(vec3(1.),vec3(.26,.24,.42),uNight);}
`;
const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

const MOUNTAIN = COMMON + `
const vec3 SUN=vec3(-.78,.36,.51);
float HT(vec2 q,int o){float r=length(q)+1e-4;vec2 c=q/r;float h=3.25*exp(-r/3.3)-.62*smoothstep(.44,.10,r);
 float g=n3(vec3(c*3.4+11.3,r*.5)),g2=n3(vec3(c*8.,r*1.1+4.));float k=smoothstep(.28,1.7,r);
 h+=((1.-abs(2.*g-1.))-.6)*.40*k*exp(-r*.10)+((1.-abs(2.*g2-1.))-.6)*.20*k;
 h+=(fbm(q*1.6+3.,o)-.5)*(.15+.13*smoothstep(.5,3.,r)+.5*smoothstep(3.,6.,r));h+=uBulge*.34*exp(-(r-.55)*(r-.55)*2.2);return h;}
vec3 lavaCh(vec2 q){float r=length(q),a=atan(q.x,q.y),best=9.,al=0.,on=0.;
 for(int i=0;i<3;i++){float f=float(i),a0=i==0?-.10:i==1?.42:-.58,rm=i==0?1.:i==1?.80:.66;
  float c=a0+.07*sin(r*2.1+f*2.)*smoothstep(.4,1.4,r)+.03*sin(r*6.+f*3.),w=(.07+.05*r)*(1.+.2*sin(r*7.+f)),rf=.3+uLava*rm*4.6;
  float d=abs(a-c)*r-w;d=max(d,(r-rf)*.8);if(d<best){best=d;al=rf-r;}}
 return vec3(best,al,r);}
// ---- the cut face: one distance field for everything that is magma ----
float wob(float y){return .10*sin(y*1.7)+.05*sin(y*4.3+1.);}
float chamD(vec2 p){float s=.12+.88*uChamber;return (length((p-vec2(0.,-6.35+1.45*s))/vec2(1.9,1.45))-s)*1.45;}      // a smooth oval that swells up from its floor
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float magD(vec2 p){float n=(fbm(p*2.2,4)-.5);float d=9.;
 if(uChamber>.002)d=chamD(p)+n*.16+.10*sin(p.x*1.7+.6)*sin(p.y*2.1+1.)+.3*(1.-smoothstep(0.,.12,uChamber));      // starts hidden inside the merged finger tips
 if(uCreep>-13.4)for(int i=0;i<5;i++){float f=float(i),X=(f-2.)*1.15,k=smoothstep(-5.,-13.5,p.y);float a=mix(.08,.42,uChamber),x=X*(a+(1.05-a)*k)+.22*sin(p.y*1.15+f*2.1)*k+.09*sin(p.y*3.1+f*4.);
  float hd=uCreep-.55*abs(sin(f*2.3)),w=.13+.07*sin(p.y*2.+f)+.13*exp(-(hd-p.y)*(hd-p.y)*3.);w*=sqrt(clamp((hd-p.y)/.85,0.,1.));
  if(i==0||i==3)w*=mix(1.,i==0?.45:.7,uChamber);      // two thin feeders stay open
  else{float tail=mix(-12.5,-5.,smoothstep(0.,.6,uChamber));w*=sqrt(clamp((p.y-tail)/1.5,0.,1.));if(p.y<tail)w=-(tail-p.y)*.6;}      // the other three drain up into the chamber
  d=smin(d,max(abs(p.x-x)-w+n*.10,(p.y-hd)*.6),.02+.5*smoothstep(-8.,-6.6,p.y)*(1.-smoothstep(.45,1.,uChamber)));}
 if(uFront>-4.15){float w=.15+.07*smoothstep(-2.4,-4.,p.y)*3.+.05*smoothstep(2.,2.7,p.y);float e=abs(p.x-wob(p.y)*smoothstep(2.6,1.6,p.y))-w+n*.10;e=max(e,p.y-uFront+e*.6);e=max(e,-4.8-p.y);d=min(d,e);}
 return d;}
float plugD(vec2 p){p.y-=uPlug;p.x-=uPlug*.10;float a=uPlug*.35;p-=vec2(0.,2.66);p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;vec2 q=abs(p)-vec2(.27+.10*p.y,.17);return length(max(q,0.))+min(max(q.x,q.y),0.)-.05+(fbm(p*6.,3)-.5)*.10;}
vec3 lit(vec2 p,vec3 base,float amp){float h;vec3 n=rockN(p,h);n=normalize(vec3(n.xy*amp,n.z));float l=max(dot(n,normalize(vec3(-.55,.62,.56))),0.);return base*(.38+1.25*l)*(.62+.75*h);}
vec3 sec(vec2 p,float hh){
 float bs=.10*sin(p.x*1.3)+(fbm(p*1.2,3)-.5)*.3;bool cone=p.y>bs;      // the cone's own layers follow its slope; older flat beds lie below
 float sl=3.25*exp(-sqrt(p.x*p.x+.12)/3.3);float L=cone?(p.y-sl*.9)*2.6+40.:p.y*1.15+.35*sin(p.x*.5);L+=(fbm(p*vec2(.7,1.1),4)-.5)*(cone?.5:.8);
 float li=floor(L),lf=fract(L),b=h21(vec2(li,3.)),b2=n2(vec2(L*7.,7.));
 vec3 c=b<.25?vec3(.34,.125,.06):b<.45?vec3(.42,.30,.19):b<.65?vec3(.14,.135,.15):b<.82?vec3(.27,.185,.135):vec3(.40,.235,.115);
 c*=.80+.40*n2(vec2(L*38.,p.x*.8));if(b>=.25&&b<.45||b>=.82&&b<.9){vec4 pb=vorE(p*vec2(4.6,6.)+fbm(p*3.,3));c=mix(c*.62,c*(.45+.70*pb.y)*mix(vec3(1.),vec3(1.1,.85,.7),pb.z),smoothstep(.05,.11,pb.x)*step(.25,pb.z));}      // pebble beds
 float dp=smoothstep(-3.,-11.,p.y);c=mix(c,mix(vec3(.17,.13,.16),vec3(.33,.19,.17),b),dp*.75);c*=.72+.5*b2;
 float ed=min(lf,1.-lf);c*=.45+.55*smoothstep(0.,.07,ed);c*=1.+.5*smoothstep(.16,.05,1.-lf)*smoothstep(.0,.04,1.-lf);
 if(abs(p.y-bs)<.05)c*=.45;
 vec3 col=lit(p*1.25,c*c*2.6+c*.75,.72);
 col*=.55+.45*smoothstep(0.,.10,hh-p.y);col+=vec3(.55,.30,.16)*smoothstep(.05,.0,hh-p.y);
 float so=smoothstep(-11.2,-13.4,p.y)*uSource;if(so>0.){vec4 v=vorE(p*2.4+.5*fbm(p*2.,3));float m=smoothstep(.13,.02,v.x)*so*smoothstep(.35,.6,fbm(p*1.1+3.,3)+so*.18);col=mix(col,ramp(.35+.6*heat(p*1.5,T)),m);col+=vec3(.65,.10,.012)*so*(.25+.55*exp(-v.x*7.));}
 float d=magD(p);col+=vec3(1.15,.22,.025)*(exp(-max(d,0.)*5.)*.75+exp(-max(d,0.)*1.5)*.18)*(.5+col*2.2);col*=1.-.7*exp(-abs(d)*38.);
 if(d<0.){float ch=uChamber>.002?smoothstep(.05,-.15,chamD(p))*smoothstep(.05,.5,uChamber):0.;vec3 m=ramp(mix(.18+.85*heat(p*1.9,T),.40+.42*heat(p*.7,T*.7),ch));m*=.45+.75*smoothstep(0.,-.22,d);m+=vec3(1.4,.5,.07)*exp(-abs(d+.03)*42.)*.6;col=m;}
 return col;}
float bil(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*abs(2.*n3(p)-1.);p=p.yzx*2.04+1.7;a*=.5;}return s;}
float dens(vec3 p,out float bl){float k=p.y-2.55;bl=0.;if(k<0.||p.y>uTop+.7)return 0.;p.x-=.035*k*k;float rl=length(p.xz);
 float R=.20+.25*k+.95*smoothstep(uTop-2.4,uTop-.6,p.y)*smoothstep(3.2,5.5,uTop);R=min(R,.35+2.2*uTau);float d=min(R-rl,(uTop-p.y)*.8-rl*.45*exp(-uTau*.8))/max(R,.3);if(d<-.75)return 0.;
 bl=bil(vec3(p.x,p.y-1.35*uTau-1.2*(1.-exp(-uTau)),p.z)*(1.55)+vec3(0.,rl*.5,0.));return clamp((d*1.1+(.36-bl)*1.9)*7.,0.,1.);}
void main(){vec3 ro=CP,rd=ray();float t0=.1;bool hitS=false;vec3 col;vec2 sp;float tS=1e5;
 if(uCut<8.&&ro.z>uCut&&rd.z<0.){t0=(uCut-ro.z)/rd.z;vec3 p=ro+rd*t0;float hh=HT(p.xz,5);if(uPlug>-.5){float pd=plugD(p.xy);if(pd<0.){col=lit(p.xy*2.5+vec2(3.,-uPlug*2.5),vec3(.62,.50,.45),1.2);col*=.35+.65*smoothstep(0.,-.05,pd);col+=vec3(1.1,.25,.03)*exp((2.42+uPlug-p.y)*7.)*.8;hitS=true;tS=t0;}}
  if(!hitS&&p.y<hh){float rl=length(p.xz);
   hitS=true;tS=t0;col=sec(p.xy,hh);col*=1.-.75*exp(-max(plugD(p.xy),0.)*22.)*step(-.5,uPlug)*step(uPlug,.02);}}
 if(!hitS){float t=t0,h=0.;bool hit=false;for(int i=0;i<150;i++){vec3 p=ro+rd*t;h=p.y-HT(p.xz,4);if(h<.0015*t){hit=true;break;}t+=max(h*.48,.004*t*.5);if(t>60.||(p.y>4.2&&rd.y>0.))break;}
  if(hit){tS=t;vec3 p=ro+rd*t;float e=.0016*t;float hc=HT(p.xz,8);vec3 n=normalize(vec3(hc-HT(p.xz+vec2(e,0.),8),e,hc-HT(p.xz+vec2(0.,e),8)));float r=length(p.xz);
   float tx=fbm(p.xz*9.,5);vec3 c=mix(vec3(.13,.105,.11),vec3(.33,.235,.205),tx);c=mix(c,vec3(.36,.19,.13),smoothstep(.5,.75,fbm(p.xz*2.3+8.,4))*.6);
   float sn=smoothstep(1.35,2.3,p.y+(fbm(p.xz*4.,4)-.5)*1.6)*smoothstep(.50,.72,n.y)*(1.-smoothstep(.0,.3,uCrack+uTau*.3))*(1.-.85*step(.01,uLava));c=mix(c,vec3(.72,.72,.80),sn*.85);
   if(uLava>0.)c=mix(c,vec3(.060,.052,.056)*(.4+1.4*tx),.88);          // dark basalt, so the flows stand out
   float tr=smoothstep(.75,.35,p.y+(fbm(p.xz*3.,4)-.5)*.7);c=mix(c,vec3(.035,.055,.045)*(.5+1.4*n2(p.xz*38.)),tr);
   float di=max(dot(n,SUN),0.),sh=1.;for(int i=1;i<9;i++){vec3 q=p+SUN*(.05+.13*float(i));sh=min(sh,clamp(1.+(q.y-HT(q.xz,3))*7.,0.,1.));}
   col=c*(vec3(2.9,1.25,.60)*di*sh*(1.-.72*uNight)+vec3(.30,.30,.62)*(.45+.55*n.y)+vec3(.35,.12,.10)*max(n.z,0.)*.5);
   float ew=max(uGlow,uTau>0.?1.6*exp(-uTau*.3):0.);col+=c*vec3(6.,1.5,.22)*ew*exp(-r*1.5)*(.35+.65*max(dot(n,normalize(vec3(0.,3.5,0.)-p)),0.));col+=vec3(2.6,.7,.08)*ew*smoothstep(.36,.10,r)*.9;
   if(uCrack>0.){float w=abs(fbm(p.xz*2.7+vec2(3.,7.),5)-.5)+.03*r-.03;float cm=smoothstep(.013,.002,w)*uCrack*smoothstep(1.9*uCrack+.2,.2,r);col+=vec3(3.2,.8,.10)*cm+vec3(1.1,.18,.02)*exp(-max(w,0.)*34.)*uCrack*smoothstep(2.,.2,r)*.8;}
   if(uLava>0.){vec3 lv=lavaCh(p.xz);float gl=exp(-max(lv.x,0.)*7.);col+=c*vec3(4.,.62,.05)*gl;
    if(lv.x<0.){vec2 fp=vec2(atan(p.x,p.z)*lv.z*9.,lv.z*5.-T*1.5);float w=fbm(fp*.8,4),v=1.-abs(2.*fbm(fp*vec2(1.6,.8)+2.*w,5)-1.);float hot=.36+pow(v,3.)*.6+.40*exp(-lv.z*.7)+.3*smoothstep(.3,0.,lv.y);hot*=smoothstep(.0,-.03,lv.x)*.45+.55;col=mix(vec3(.055,.025,.02),ramp(hot*.92),smoothstep(.12,.42,hot));}}
   float fg=1.-exp(-max(t-9.,0.)*.026);col=mix(col,vec3(.36,.21,.30)*(1.-.68*uNight),fg);col=mix(col,vec3(.50,.27,.30)*(1.-.68*uNight),exp(-max(p.y+.1,0.)*4.2)*.62*smoothstep(3.,9.,t));
  }else col=dusk(rd);
  col+=vec3(1.5,.36,.05)*max(uGlow,0.)*exp(-length(ro+rd*dot(vec3(0.,3.05,0.)-ro,rd)-vec3(0.,3.05,0.))*2.6)*.55;}
 if(uTau>0.){vec3 o=ro,q=ro+rd*dot(-ro,rd);float b=dot(vec3(0.,4.,0.)-ro,rd);float a=1.;vec3 acc=vec3(0.);float st=.105,s=b-3.2+st*h21(gl_FragCoord.xy);
  for(int i=0;i<62;i++){if(s>tS||a<.02)break;vec3 p=ro+rd*s;float bl,d=dens(p,bl);if(d>.01){float b2,dl=dens(p+SUN*.34,b2);float li=clamp(1.-dl*.9,0.,1.);float k=p.y-2.7;
    vec3 c=mix(vec3(.13,.108,.11),vec3(.23,.195,.19),smoothstep(.05,.5,bl))*(vec3(2.7,1.45,.95)*li*(1.-.45*uNight)+vec3(.46,.42,.66));
    float fire=exp(-max(k,0.)*(.55+.38*uTau))*(.6+1.5*exp(-uTau*1.6));c+=vec3(2.6,.40,.025)*fire*(.10+1.7*smoothstep(.34,.04,bl));
    float al=1.-exp(-d*st*11.);acc+=a*al*c;a*=1.-al;}s+=st;}
  col=col*a+acc;}
 float cr=length(ro+rd*dot(vec3(0.,3.3,0.)-ro,rd)-vec3(0.,3.3,0.));col+=uFlash*(vec3(5.,2.0,.5)*exp(-cr*2.0)+vec3(.20,.06,.02));
 gl_FragColor=vec4(clamp(col,0.,30.),1.);}`;

const MELTS = COMMON + `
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

const MACRO_BG = 'vec3 bgM(vec2 p){float h=heat(p*.62,T*.8);float h2=heat(p*1.5+7.,T);vec3 c=ramp((.20+.62*h+.22*h2)*mix(1.,.62,uThick)*uHeat);return c;}\n';
const MACRO = COMMON + MACRO_BG + `
uniform float uSq,uTint;
void main(){vec2 p=plane(ray());vec3 c=bgM(p-CP.xy*.0);if(uTint>0.)c=mix(c,dot(c,vec3(.45))*vec3(.80,.95,1.10),uTint*smoothstep(.42,.68,fbm(p/uSq*1.7+vec2(T*.05,-T*.1),5)));float rays=fbm(vec2(p.x*2.2+.4*p.y,T*.12),4);c*=.80+.45*rays;float vg=length((vUv-vec2(.5,.6))*vec2(1.,1.15));c*=1.12-1.15*vg*vg;gl_FragColor=vec4(clamp(c,0.,30.),1.);}`;

const VENT = COMMON + MACRO_BG + `
float wall(vec2 p){float s=sign(p.x);return abs(p.x)-(.60+.16*(fbm(vec2(p.y*1.5+s*7.,3.),4)-.5)*2.+.05*(fbm(vec2(p.y*8.,s*4.),3)-.5)+.42*smoothstep(-.38,.10,p.y));}
void main(){vec3 rd=ray();vec2 p=plane(rd);float g=.10-.10*abs(p.x)+(fbm(vec2(p.x*3.,1.),5)-.5)*.22;float d=wall(p);vec3 col;
 float lv=uLvl+.018*sin(p.x*9.+T*4.)*(1.-uThick)+.02*(fbm(vec2(p.x*4.,T),3)-.5);
 vec3 sky=dusk(normalize(vec3(p.x*.12,.10+.16*(p.y+.4),-1.)))+vec3(1.0,.26,.04)*exp(-max(p.y+.3,0.)*1.7)*exp(-p.x*p.x*1.3)*mix(.6,.2,uThick);
 if(p.y>g&&d>0.){col=sky;
 }else if(d>0.){vec3 r=vec3(0.);for(int i=0;i<4;i++){vec2 q=p+vec2(0.,uStreak*(float(i)-2.+h21(gl_FragCoord.xy+float(i)*7.))*.07);float h;vec3 n=rockN(q*1.35+4.,h);float st=n2(vec2((q.y+.25*fbm(q,3))*5.,2.));vec3 c=mix(vec3(.30,.225,.19),vec3(.47,.36,.29),st);
   r+=c*(.30+1.35*max(dot(n,normalize(vec3(-.45,.7,.55))),0.)+vec3(2.6,.55,.07)*max(dot(n,normalize(vec3(-sign(p.x),.1,.35))),0.)*exp(-d*3.2)*smoothstep(lv+1.2,lv+.1,p.y))*(.55+.8*h);if(uStreak<.01){r*=4.;break;}}
  col=r*.25;col+=vec3(.9,.16,.015)*exp(-d*7.)*.5*smoothstep(lv+1.2,lv+.1,p.y);col*=.35+.65*smoothstep(0.,.05,d);col+=vec3(.6,.35,.2)*smoothstep(.05,0.,g-p.y)*.5;
 }else{ if(p.y<lv){col=bgM(p);col*=.45+.65*smoothstep(0.,-.22,d);col+=vec3(1.6,.6,.09)*exp(-abs(p.y-lv)*26.)*(1.-uThick)*.7;
   if(uFoamHead>.5)col*=1.3;
  }else{vec3 bk=vec3(.10,.065,.055)*(.5+fbm(p*7.,5));bk+=vec3(1.3,.30,.035)*exp(-(p.y-lv)*2.2)*(.35+.6*fbm(p*5.,4));col=mix(bk,sky,smoothstep(-.42,.02,p.y+.10*(fbm(p*6.,3)-.5)));}
  }
 if(uThick>.5&&uFoamHead<.5){float top=uLvl+.52+.10*(fbm(vec2(p.x*5.,4.),4)-.5),bot=uLvl+.05*(fbm(vec2(p.x*4.,9.),4)-.5);if(d<.02&&p.y>bot&&p.y<top){float h;vec3 n=rockN(p*2.1+vec2(1.,3.),h);vec4 v=vorE(p*vec2(3.6,4.4)+.6*fbm(p*3.,3));vec3 c=vec3(.25,.20,.195)*(.25+1.6*max(dot(n,normalize(vec3(-.45,.75,.5))),0.))*(.6+.7*h);
   c*=.35+.65*smoothstep(.0,.07,v.x);float cr=smoothstep(.02+.05*uPress,.0,v.x);c+=ramp(.35+.65*uPress)*cr*smoothstep(0.,.5,uPress+.25*exp(-(p.y-bot)*6.));c+=vec3(1.4,.30,.03)*exp(-(p.y-bot)*11.)*.8;col=c;}}
 if(uGas>0.&&p.y>lv-.05&&uThick<.5){vec2 q=vec2(p.x*(1.5-.25*p.y),p.y*1.05-T*1.0);float w=fbm(q*1.9+1.6*vec2(fbm(q*1.5+T*.2,4),fbm(q*1.5+5.,4)),6)+.13*exp(-(p.x-.12)*(p.x-.12)*16.);float m=smoothstep(.50,.78,w)*exp(-pow(abs(p.x)/(.55+.22*max(p.y,0.)),4.))*smoothstep(lv-.02,lv+.25,p.y);col=mix(col,vec3(.72,.86,1.0),m*.75*uGas);}
 float vg=length(vUv-vec2(.5,.58));col*=1.1-.8*vg*vg;gl_FragColor=vec4(clamp(col,0.,30.),1.);}`;

const BOTTLE = COMMON + `
float rad(float y){return mix(.80,.255,smoothstep(-.45,.98,y))+.012*smoothstep(.06,.0,abs(y+.52));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 loc(vec3 p){p.xy-=bOff;p.y+=1.6;p.xy=rot(bRot)*p.xy;p.y-=1.6;return p;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float foamD(vec3 p){float rl=length(p.xz),y=p.y,F=uFoam;float a=rl-(.20+.20*sqrt(max(y-1.70,0.))*F);a=max(a,max(1.55-y,y+rl*rl*2.2-(1.72+1.18*F)));
 float b=length((p-vec3(0.,1.80+.72*F,0.))/vec3(1.,.72,1.))-.50*F;float lo=1.78-2.7*F-.35*sin(atan(p.x,p.z)*3.+1.)*F;float c=max(rl-rad(min(y,1.7))-.17*F*smoothstep(lo-.1,lo+.5,y)-.03,max(y-1.84,lo-y));float d=smin(smin(a,b,.22),c,.20);
 if(d<.4){float s=y>1.75&&rl<.35?-1.:1.;d+=(fbm3(vec3(p.x*2.9,p.y*1.9+T*2.4*s,p.z*2.9),3)-.5)*.40*min(1.,F*2.);}return d;}
vec2 map(vec3 q){vec3 p=loc(q);float rl=length(p.xz);float d=max((rl-rad(p.y))*.82,p.y-1.70);d=min(d,length(vec2(rl-.265,p.y-1.52))-.035);vec2 r=vec2(d,1.);
 vec3 c=p-vec3(uCapX,1.70+uCapY,0.);c.xy=rot(uCapR)*c.xy;float cr=length(c.xz),an=atan(c.x,c.z);float R=.315+.030*cos(an*21.)*smoothstep(.10,-.08,c.y)+.05*smoothstep(.04,-.12,c.y);float cd=max(cr-R,abs(c.y)-.105);cd=max(cd,length(c-vec3(0.,-.52,0.))-.665);cd*=.7;if(cd<r.x)r=vec2(cd,2.);
 if(uFoam>0.){float f=foamD(p)*.62;if(f<r.x)r=vec2(f,3.);}return r;}
vec3 envB(vec3 d){float az=atan(d.x,d.z);vec3 c=mix(vec3(1.0,.42,.20),vec3(.12,.12,.32),smoothstep(-.05,.45,d.y));c=mix(vec3(.05,.03,.05),c,smoothstep(-.35,.0,d.y));
 c+=vec3(3.4,3.7,4.2)*smoothstep(-1.42,-1.25,az)*smoothstep(-.62,-.78,az)*smoothstep(-.75,-.45,d.y)*smoothstep(.88,.6,d.y)*(abs(az+1.)<.018?.25:1.);c+=vec3(3.6,1.7,.7)*smoothstep(1.05,1.15,az)*smoothstep(1.42,1.32,az)*smoothstep(-.7,-.4,d.y);return c;}
vec3 bgB(vec2 u){vec3 c=vec3(0.);for(int i=0;i<16;i++){float f=float(i),a=f*2.4,r=sqrt(f/16.)*.05;c+=textureLod(uBg,u+vec2(cos(a),sin(a)*.5625)*r,2.).rgb;}return c/16.;}
// water drops on the glass: returns slope xy and mask
vec3 drops(vec2 u){vec3 o=vec3(0.);for(int k=0;k<4;k++){float s=k==0?5.5:k==1?11.:k==2?21.:38.;vec2 q=u*s+float(k)*13.;q+=.22*vec2(n2(q*1.7),n2(q*1.7+5.));vec2 i=floor(q),f=fract(q)-.5;vec2 h=h22(i);float R=.12+.34*h.x*h.x;if(h.y<.30+.05*float(k))continue;vec2 c=(h22(i+9.)-.5)*(1.-2.*R)*.95;vec2 e=(f-c)/R;e.y*=.86;float d=dot(e,e);if(d<1.){float m=smoothstep(1.,.75,d);o=mix(o,vec3(e*(.55+.75*d),1.),m);}}
 vec2 q=vec2(u.x*3.1,u.y*.42);float i=floor(q.x),x=fract(q.x)-.5+.16*sin(u.y*5.+i*9.)*n2(vec2(u.y*3.,i));if(h21(vec2(i,3.))>.52){float yh=fract(h21(vec2(i,8.))-0.)*2.2-1.6;float w=.055*(.6+.6*n2(vec2(u.y*7.,i)));float l=smoothstep(yh,yh+.1,u.y)*smoothstep(yh+1.1,yh+.6,u.y);if(abs(x)<w)o=mix(o,vec3(x/w*.9,0.,.8),l);}
 return o;}
vec3 fizz(vec2 u,float k){vec3 a=vec3(0.);for(int L=0;L<4;L++){float s=6.+4.5*float(L);vec2 q=u*s;q.y-=T*(3.2+.8*float(L));q.x+=float(L)*3.7;vec2 i=floor(q);float hh=h21(i+float(L)*31.);if(hh>k*.46)continue;vec2 c=.5+(h22(i+4.)-.5)*.5+vec2(.06*sin(T*9.+hh*40.),0.);float R=.11+.20*h21(i+2.);vec2 e=(fract(q)-c)/R;float d=length(e);if(d<1.){float rim=smoothstep(.55,.95,d)*smoothstep(1.,.93,d);a+=vec3(1.7,.95,.36)*rim*.7+vec3(2.6)*smoothstep(.30,.10,length(e-vec2(-.35,.4)))+vec3(.35,.10,.01)*(1.-d);}}return a;}
vec3 foamC(vec3 p,vec3 n,vec3 rd){vec3 a=vor3(p*19.),b=vor3(p*41.);float e=.012;vec3 bn=vec3(vor3((p+vec3(e,0,0))*19.).x-a.x,vor3((p+vec3(0,e,0))*19.).x-a.x,0.)/e*.030;n=normalize(n+bn);
 float l=max(dot(n,normalize(vec3(-.6,.62,.5))),0.);float ao=.74+.26*smoothstep(0.,.35,a.y-a.x);vec3 c=mix(vec3(1.,.50,.17),vec3(1.,.86,.66),.50+.45*b.x);
 return c*ao*(.84+.16*smoothstep(0.,.2,b.y-b.x))*(vec3(1.75,1.65,1.55)*l+vec3(.62,.44,.36)+vec3(.9,.42,.16)*pow(1.-max(dot(n,-rd),0.),2.)*.8);}
vec3 lensFoam(vec2 u,out float a){vec2 p=vec2(u.x,u.y/.5625);float hi=uWipe+.05*sin(u.x*7.+T*2.)+.13*(fbm(vec2(u.x*4.,T*.5),4)-.5);a=smoothstep(hi+.012,hi-.012,u.y);p.y-=uWipe*.75;vec3 col=vec3(1.,.72,.44)*(1.0+.35*fbm(p*5.,4));
 for(int k=0;k<4;k++){float s=k==0?26.:k==1?15.:k==2?8.5:4.6,keep=k==0?1.:k==1?.8:k==2?.62:.42;vec2 q=p*s+float(k)*7.7,i=floor(q);     // small bubbles first, large ones on top, all round
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),h=h22(c+3.);if(h21(c+11.)>keep)continue;vec2 e=(q-c-.5-(h-.5)*.7)/(.34+.36*h.x);float d=length(e);if(d<1.){vec3 n=vec3(e,sqrt(1.-d*d));float l=max(dot(n,normalize(vec3(-.5,.62,.6))),0.),rim=smoothstep(.72,.97,d);
   vec3 b=mix(vec3(1.15,.50,.13),vec3(1.35,.86,.45),h.y)*(.55+.70*l);b=mix(b,vec3(1.9,1.55,1.15),rim*.75);b+=vec3(2.2)*smoothstep(.965,.99,dot(n,normalize(vec3(-.42,.5,.75))));b+=vec3(.5,.28,.10)*smoothstep(.75,1.,dot(n,normalize(vec3(.4,-.55,.72))));col=mix(col,b,(k<2?.9:.50+.4*rim)*smoothstep(1.,.96,d));}}}
 col*=.7+.3*smoothstep(0.,.08,hi-u.y);return col;}
void main(){vec3 ro=CP,rd=ray();vec3 col=bgB(vUv)*1.05;float t=max(CP.z-1.7,.05),m=0.;for(int i=0;i<110;i++){vec2 h=map(ro+rd*t);if(h.x<.0012){m=h.y;break;}t+=h.x*.9;if(t>CP.z+1.6)break;}
 if(m>0.){vec3 p=ro+rd*t;vec2 e=vec2(.0025,0.);float d0=map(p).x;vec3 n=normalize(vec3(map(p+e.xyy).x-d0,map(p+e.yxy).x-d0,map(p+e.yyx).x-d0));vec3 q=loc(p);
  if(m<1.5){float rl=length(q.xz),an=atan(q.x,q.z);vec3 dr=drops(vec2(an*.62,q.y));vec3 tg=vec3(cos(an),0.,-sin(an)),up=vec3(0.,1.,0.);vec3 nd=normalize(n+(tg*dr.x+up*dr.y)*.62*dr.z);
   float F=.04+.96*pow(1.-max(dot(nd,-rd),0.),5.);vec3 rf=refract(rd,nd,1./1.33);float th=2.*rl*max(dot(n,-rd),0.);vec3 bk=vec3(3.0,2.5,2.0)*exp(-dot(rf.xy-vec2(.05,.10),rf.xy-vec2(.05,.10))*4.)+envB(vec3(rf.xy*2.,rf.z))*.55;
   vec3 liq=bk*.95*pow(vec3(.93,.25,.018),vec3(.42+th*.80))+vec3(.42,.085,.004);float lvl=smoothstep(uLevel+.012,uLevel-.012,q.y);
   vec3 em=mix(bgB(vUv+n.xy*.06)*.75+vec3(.05,.05,.07),liq,lvl);em+=vec3(1.2,.6,.2)*exp(-abs(q.y-uLevel)*60.)*.5;if(uFizz>0.)em+=fizz(vec2(asin(clamp(q.x/rl,-1.,1.))*rl,q.y),uFizz)*lvl*smoothstep(1.,.5,abs(q.x/rl));
   float fr=1.-dr.z;vec3 frost=vec3(.42,.36,.40)*(.35+.65*fbm(vec2(an*20.,q.y*32.),3));em=mix(em,em*.72+frost*.30,fr*.42);em*=1.-.30*dr.z*smoothstep(.1,.9,dr.y);
   col=em*(1.-F)+envB(reflect(rd,nd))*min(F+.03,1.)*1.15;col+=vec3(1.7)*dr.z*smoothstep(.30,.05,length(dr.xy-vec2(-.34,.42)));col*=.45+.55*smoothstep(.0,.42,dot(n,-rd));col+=vec3(1.0,.42,.14)*pow(1.-max(dot(n,-rd),0.),4.)*.35;
  }else if(m<2.5){vec3 r=reflect(rd,n);col=vec3(.10,.42,.50)*(envB(r)*.85+vec3(.30))+vec3(1.)*pow(max(dot(n,normalize(vec3(-.6,.6,.5))),0.),24.)*.45;col*=.6+.5*smoothstep(-.12,.05,q.y-1.70-uCapY);
  }else col=foamC(q+vec3(0.,(q.y>1.8?-1.:1.)*T*.8*0.,0.),n,rd);}
 float vg=length(vUv-vec2(.5,.6));col*=1.08-.6*vg*vg;if(uWipe>-.2){float a;vec3 f=lensFoam(vUv,a);col=mix(col,f,a);}gl_FragColor=vec4(clamp(col,0.,30.),1.);}`;

// ---------- one uniform set shared by every material ----------
const D0 = { T: 0, uNight: 0, uAR: W / H, uCut: 9, uChamber: 0, uCreep: -20, uFront: -20, uPlug: -1, uLava: 0, uCrack: 0, uBulge: 0, uTop: 3, uTau: 0, uGlow: .25, uFlash: 0, uSource: 1, uMelt: 0, uThick: 0, uLvl: -9, uPress: 0, uGas: 0, uStreak: 0, uHeat: 1, uFoamHead: 0, bRot: 0, uFoam: 0, uFizz: 0, uWipe: -.3, uCapY: 0, uCapR: 0, uCapX: 0, uLevel: 1.18, uSq: 1, uTint: 0 };
const U = Object.fromEntries(Object.keys(D0).map(k => [k, { value: D0[k] }]));
U.bOff = { value: new THREE.Vector2() }; U.IPV = { value: new THREE.Matrix4() }; U.CP = { value: V(0, 0, 0) }; U.uBg = { value: null };
const set = o => { for (const k in D0) U[k].value = o[k] ?? D0[k]; };
const sync = () => { U.IPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.CP.value.copy(cam.position); };
renderer.toneMappingExposure = .62;
const quad = new THREE.PlaneGeometry(2, 2);
function screen(frag) { const s = new THREE.Scene(), m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -10; s.add(m); return s; }
const S = { mountain: screen(MOUNTAIN), melt: screen(MELTS), macro: screen(MACRO), vent: screen(VENT), bottle: screen(BOTTLE) };

// instanced solids; instanceColor carries (heat or brightness, spare, spare)
const IV = 'varying vec3 vN,vP,vC;void main(){vec4 p=instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vP=p.xyz;vC=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*p;}';
function inst(geo, frag, n) { const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: IV, fragmentShader: frag }), n); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; return m; }
const HEAD = COMMON.replace('varying vec2 vUv;', 'varying vec3 vN,vP,vC;const vec2 vUv=vec2(.5);');
const BUBF = HEAD + MACRO_BG + `void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vP);float nv=max(dot(n,v),0.),f=pow(1.-nv,2.6);
 vec3 c=bgM(vP.xy-n.xy*(.55+.4*vC.y))*(.62+.55*smoothstep(.6,-.8,n.y));                       // the melt seen through the bubble, bent
 c*=1.-.62*smoothstep(.62,.30,nv)*smoothstep(.10,.30,nv);c+=vec3(.80,.86,.95)*f*.85*mix(1.,.7,uThick);
 vec3 h=normalize(vec3(-.5,.62,.6));c+=vec3(1.8,1.95,2.1)*smoothstep(.955,.985,dot(n,h))+vec3(.30,.36,.42)*smoothstep(.70,1.,dot(n,h))*.6;c+=vec3(1.3,.62,.16)*smoothstep(.80,.99,dot(n,normalize(vec3(.5,-.66,.55))))*.55;
 gl_FragColor=vec4(clamp(c*vC.x,0.,30.),1.);}`;
const bubGeo = new THREE.SphereGeometry(1, 40, 26);
const bubs = inst(bubGeo, BUBF, 700), bubsV = inst(bubGeo, BUBF, 1500); S.macro.add(bubs); S.vent.add(bubsV);
const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .78 + .22 * Math.sin(x * 4.1 + y * 2.3) * Math.cos(z * 3.7 - x) + .14 * Math.sin(y * 7 + z * 5); p.setXYZ(i, x * k, y * k * .8, z * k); } g.computeVertexNormals(); return g; })();
const rocks = inst(rockGeo, HEAD + `void main(){vec3 n=normalize(vN);float k=fbm3(n*3.+vC.y*9.,4);vec3 b=vec3(.16,.125,.12)*(.5+k)*(vec3(2.7,1.3,.7)*max(dot(n,vec3(-.78,.36,.51)),0.)+vec3(.3,.26,.4)+vec3(2.,.5,.07)*max(-n.y,0.));gl_FragColor=vec4(b+ramp(.35+.65*vC.x)*vC.x*smoothstep(.75-.6*vC.x,.95-.6*vC.x,k+.35*vC.x)*1.5,1.);}`, 420); S.mountain.add(rocks);
const drops = inst(new THREE.SphereGeometry(1, 16, 12), HEAD + `void main(){vec3 n=normalize(vN);float l=max(dot(n,vec3(-.6,.62,.5)),0.);gl_FragColor=vec4(mix(vec3(1.,.55,.22),vec3(1.,.88,.72),vC.x)*(.65+1.4*l)+vec3(1.2)*smoothstep(.95,.99,l),1.);}`, 160); S.bottle.add(drops);
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), CO = new THREE.Color();
const put = (m, x, y, z, sx, sy = sx, a = 0, c = 1, d = 0, spin = null) => { if (sx <= 0) return; QT.setFromEuler(spin ? EU.set(...spin) : EU.set(0, 0, a)); m.setMatrixAt(m.count, M4.compose(V(x, y, z), QT, V(sx, sy, spin ? sx * .85 : sx))); m.setColorAt(m.count++, CO.setRGB(c, d, 0)); };
const done = m => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; };

// ---------- bubble layouts: [x, y, z, r, brightness] ----------
const R = (seed, n, f) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => f(r, i)); };
const NUC = R(11, 14, r => ({ x: (r() - .5) * .72, y: -.42 + .6 * r(), z: .25 * r(), b: 23.42 + r() * .25, r: .019 + .012 * r() }));
const RISE = R(23, 80, (r, i) => ({ x: (r() - .5) * (i < 14 ? .95 : 1.75), y: i < 14 ? -.55 + .75 * r() : -1.9 + 2.9 * r(), z: -.7 + 1.1 * r(), b: i < 14 ? 26.05 + .4 * r() : 26.4 + 1.5 * r(), v: .30 + .22 * r(), s: .6 + .8 * r() }));
const PACK = R(37, 460, (r, i) => { const c = i % 10, w = Math.floor(i / 10) % 15, l = Math.floor(i / 150); return { x: (c - 4.5) * .27 + (r() - .5) * .2 + (w % 2) * .13, y: (w - 7.6) * .26 + (r() - .5) * .18, z: -.2 - l * .28 + (r() - .5) * .16, r: .12 + .13 * r() * r() + .04, b: 31.2 + .8 * r() }; });
const riseAt = t => RISE.filter(b => t > b.b).map(b => { const a = t - b.b; return [b.x + .02 * Math.sin(a * 5 + b.x * 9), b.y + b.v * a + .16 * a * a, b.z, b.s * (.032 * ss(0, .2, a) + .036 * ss(27.1, 28.5, t) * a * a * .55 + .010 * a)]; });
const HEROY = .223, SWOLLEN = riseAt(28.42).map((b, i) => [...b, riseAt(28.42)[i][1] - riseAt(28.41)[i][1]]);      // the swollen bubbles as the camera starts to follow one new bubble, with their speed
function bubblesAt(t) {
  if (t < 23.42 || t >= 32.66) return [];
  if (t < 24.3) return NUC.map(b => [b.x, b.y + .25 * Math.max(0, t - b.b) ** 1.5, b.z, b.r * ss(b.b, b.b + .25, t)]);
  if (t < 25.7) return [];                                                   // the bottle is on screen
  if (t < 28.42) return riseAt(t);
  if (t < 31.12) { const a = t - 28.42, h = curve(HERO, t), gap = ss(0, .45, a);      // the others keep their size, and make room for the one that grows
    return [[0, HEROY, 0, h * ss(.02, .25, a)], ...SWOLLEN.map(([x, y, z, r, v]) => { const y1 = y + v * 100 * .3 * (1 - Math.exp(-a / .3)) + .08 * a - HEROY, l = Math.hypot(x, y1) + 1e-6, k = Math.hypot(l, gap * (h + r + .2)) / l; return [x * k, HEROY + y1 * k, z, r * (1 + .05 * a)]; })]; }
  return PACK.map(b => [b.x + .012 * Math.sin(t * 6 + b.y * 9), b.y + .22 * (t - 31.1) ** 2 - .15, b.z, b.r * (.34 + .16 * ss(b.b - .1, b.b + .6, t) + .64 * ss(31.45, 32.2, t))]);
}
const VF = R(53, 1500, r =>({ x: (r() - .5), y: r(), z: -.30 + .42 * r(), r: .042 + .10 * r() ** 2.5 }));
const RUN = R(61, 34, r => ({ x: (r() - .5) * .86, p: r(), v: .75 + .5 * r(), r: .035 + .055 * r(), z: -.1 + .3 * r() }));
const JAM = R(71, 90, r => ({ x: (r() - .5) * .92, y: r(), z: -.25 + .4 * r(), r: .07 + .09 * r() }));
const headY = t => curve([[32.6, -11.5], [34.15, .55]], t), LV = -.75;

// ---------- rocks thrown out: closed-form flight ----------
const BOMB = R(83, 230, (r, i) => { const a = TAU * r(), sp = .35 + 1.25 * r(); return { t0: i < 110 ? .25 * r() : 2.8 * r(), vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * .9 + (i % 9 === 0 ? 2.2 : 0), vy: 2.3 + 3.2 * r(), s: i % 9 === 0 ? .055 + .05 * r() : .016 + .032 * r() ** 2, k: r() }; });
const SPARK = R(97, 170, r => ({ a: TAU * r(), s: .12 + .38 * r(), vy: .9 + 1.0 * r(), p: r(), z: .010 + .012 * r() }));
function throwRocks(tau) { if (tau <= 0) return; for (const b of BOMB) { const a = tau - b.t0; if (a <= 0) continue; const y = 2.85 + b.vy * a - .85 * a * a; if (y < .6) continue; put(rocks, b.vx * a, y, b.vz * a, b.s * ss(0, .1, a), b.s, 0, clamp(1.15 * Math.exp(-a * .75)), b.k, [a * 3 * b.k + b.k * 6, a * 4, a * 2.2]); } }
function fountain(t, k) { if (k <= 0) return; for (const b of SPARK) { const a = ((t * .9 + b.p) % 1) * 1.15, vy = b.vy * k * 1.35, vx = Math.cos(b.a) * b.s * k, y = 2.75 + vy * a - 1.0 * a * a; if (y < 2.6) continue; put(rocks, vx * a, y, Math.sin(b.a) * b.s * a, b.z * .7, b.z * 2.3, Math.atan2(-vx, vy - 2 * a), 1.2 - .5 * a, .5); } }
const SPLASH = R(101, 150, r => ({ a: TAU * r(), s: .25 + 1.15 * r(), vy: 2.2 + 2.6 * r(), t0: r(), z: .012 + .035 * r() ** 2, c: r() }));

// ---------- shots ----------
const SHOTS = [['bottle', 0], ['dusk', 3.05], ['descend', 4.25], ['melt', 6.2], ['rise', 9.95], ['gas', 14.25], ['wide', 18.7], ['free', 22.72], ['fizz', 24.28], ['swell', 25.7], ['hero', 28.42], ['foam', 31.12], ['vent', 32.66], ['thin', 34.36], ['lava', 36.86], ['thick', 38.46], ['bulge', 41.95], ['ash', 43.72], ['full', 45.76], ['cap', 49.8]];
const shotAt = t => { let s = SHOTS[0][0]; for (const [id, a] of SHOTS) if (t >= a) s = id; return s; };
function bottleState(t) {
  const sealed = t > 51.3, off = t >= 49 ? CAP_OFF2 : CAP_OFF, a = sealed ? 0 : Math.max(0, t - off), tt = t >= 49 ? t - (CAP_OFF2 - CAP_OFF) : t, k = ss(.1, .35, t) * (1 - ss(1.15, 1.45, t));
  return { T: t, uCapY: 4.2 * a - .6 * a * a + (a > 0 ? 0 : .02 * ss(1.45, 1.64, t) * (t < 2 ? 1 : 0)), uCapX: 1.1 * a, uCapR: -6 * a, uFoam: sealed ? 0 : t >= 49 ? curve(FOAM2, t) : curve(FOAM, t), uFizz: sealed ? 0 : curve(FIZZ, tt), uWipe: curve(WIPE, t), uLevel: 1.18 + .5 * (sealed ? 0 : ss(1.6, 1.9, tt)),
    off: [.13 * k * Math.sin(TAU * 4.6 * t), .20 * k * Math.sin(TAU * 4.6 * t + 1.1)], rot: .13 * k * Math.sin(TAU * 4.6 * t + .5), age: a };
}
function doBottle(t, close = false) {
  const b = close ? { T: t, uFizz: 1, uCapY: 9, uLevel: 1.1, uFoam: 0, off: [0, 0], rot: 0, age: 0 } : bottleState(t); set(b); U.bOff.value.set(...b.off); U.bRot.value = b.rot;
  if (close) look(V(0, -.05 + .10 * (t - 24.28), 4.35 - .25 * (t - 24.28)), V(0, -.05 + .10 * (t - 24.28), 0));
  else { const k = b.uFoam, u = clamp(t / 1.6); look(V(.0, .98 + .42 * k, 7.35 + .9 * k), V(0, .88 + .52 * k, 0)); }
  drops.count = 0; if (b.uFoam > 0 && !close) for (const s of SPLASH) { const a = ((b.age * .95 - s.t0 * .75) % .95); if (b.age * .95 < s.t0 * .75) continue; put(drops, Math.cos(s.a) * s.s * a * 1.3, 1.9 + s.vy * a - 3.4 * a * a, Math.sin(s.a) * s.s * a + .3, s.z * (1 - ss(50.35, 50.6, t)), s.z * 1.35, 0, s.c); } done(drops);
  bloom.strength = .22; return S.bottle;
}
function doMountain(t, id) {
  rocks.count = 0; const o = { T: t }; let br = .32;
  if (id === 'dusk') { const k = (t - 3.05) / 1.2; o.uGlow = .8; fountain(t, .75); look(V(.3 - .3 * k, 1.75, 12.4 - 1.5 * k), V(0, 1.62 + .1 * k, 0)); }
  else if (id === 'descend') { o.uCut = mix(5.5, 0, ss(4.25, 4.85, t)); o.uGlow = .4; o.uCreep = -13.5; const y = curve([[4.4, 1.7], [6.25, -13.4]], t); look(V(0, y, curve([[4.25, 10.9], [5.2, 12], [6.2, 6.5]], t)), V(0, y, 0)); }
  else if (id === 'rise') { o.uCut = 0; o.uCreep = curve(CREEP, t); o.uChamber = curve(CHAMBER, t); const y = curve([[9.9, -11.6], [12.0, -11.0], [13.7, -5.6]], t); look(V(0, y, curve([[9.9, 11], [13.8, 15.5]], t)), V(0, y, 0)); }
  else if (id === 'wide') { o.uCut = 0; o.uCreep = -5.6; o.uChamber = 1; o.uFront = curve(FRONT, t); const y = curve([[18.7, -.5], [20.3, -.7], [22.3, .7]], t); look(V(0, y + .3, curve([[18.7, 27], [20.2, 25.5], [22.4, 13.5]], t)), V(0, y, 0)); }
  else if (id === 'lava') { o.uLava = mix(.10, 1, ss(36.9, 38.5, t)); o.uGlow = 1.1; fountain(t, .55); const k = (t - 36.86) / 1.6; look(V(1.2 - .5 * k, 5.6, 8.6 + 1.0 * k), V(.05, 1.75 - .15 * k, 0)); o.uNight = .4; }
  else if (id === 'bulge') { const tau = t - BLAST, sh = tau < 0 ? .012 * ss(42, 42.8, t) : .035 * Math.exp(-tau * 2); o.uBulge = ss(41.95, 42.8, t); o.uCrack = ss(41.95, 42.7, t); o.uNight = .55 + .35 * ss(41.95, 42.84, t); o.uGlow = .5 + .8 * o.uCrack; if (tau > 0) { o.uTau = tau; o.uTop = 2.9 + 5.2 * (1 - Math.exp(-tau * .75)); o.uFlash = .8 * Math.exp(-tau * 9); throwRocks(tau); }
    const k = ss(42.84, 43.7, t); look(V(sh * Math.sin(t * 71), 2.1 + sh * Math.sin(t * 83) + .1 * k, mix(9.2, 13.5, k) - .5 * ss(41.9, 42.8, t)), V(sh * Math.sin(t * 67), 2.35 + .75 * k, 0)); }
  else if (id === 'ash') { const tau = t - BLAST; o.uNight = .85; o.uTau = tau; o.uTop = 2.9 + 5.2 * (1 - Math.exp(-tau * .75)); o.uCrack = .7; o.uBulge = 1; o.uGlow = 1.2; throwRocks(tau); const k = (t - 43.72) / 2; look(V(-1.2 + .5 * k, .95, 17.5 + 1.2 * k), V(0, 3.75 + .5 * k, 0)); }
  else if (id === 'full') { const f = Math.max(0, t - PLUG_OFF); o.uCut = 0; o.uCreep = -5.6; o.uChamber = 1; o.uFront = FULL; o.uPlug = 5 * f; o.uGlow = f > 0 ? 1.2 : .02; const h = f - .14; if (h > 0) { o.uTau = h * 1.3; o.uTop = 2.9 + 5 * (1 - Math.exp(-h * 2.2)); throwRocks(h * 1.4); o.uFlash = .12 * Math.exp(-h * 6); } o.uNight = .45;
    const y = curve([[45.8, -1.35], [48.3, -1.25], [49.3, 2.15]], t); look(V(0, y + .2, curve([[45.8, 31.5], [48.3, 29.5], [49.3, 9.5]], t)), V(0, y, 0)); }
  set(o); done(rocks); bloom.strength = br; return S.mountain;
}
function doMacro(t, id) {
  const o = { T: t, uHeat: 1 }; let y = 0, d = 6;
  if (id === 'gas') { o.uSq = curve(SQUEEZE, t); o.uTint = .17 * ss(14.6, 15.4, t); d = curve([[14.25, 6.6], [18.6, 5.2]], t); }
  if (id === 'free') { o.uHeat = .82; d = curve([[22.7, 4.6], [23.9, 3.0]], t); }
  if (id === 'swell') { d = curve([[25.7, 3.1], [26.6, 3.3], [28.4, 4.6]], t); y = curve([[25.7, 0], [28.4, .3]], t); }
  if (id === 'hero') { d = 4.6; y = .3; }                                     // where 'swell' ends: no cut
  if (id === 'foam') { d = curve([[31.1, 6], [32.66, 5.4]], t); }
  set(o); bubs.count = 0; for (const [a, b, c, r] of bubblesAt(t)) put(bubs, a, b, c, r); done(bubs); look(V(0, y, d), V(0, y, 0)); bloom.strength = .2; return S.macro;
}
function doVent(t, id) {
  const o = { T: t }; bubsV.count = 0; let y = -.75, d = 6.3;
  if (id === 'vent') { const h = headY(t); y = Math.min(h - .25, -.70); o.uLvl = h - .15; o.uFoamHead = 1; o.uHeat = .84;
    for (const b of VF) { const wy = h - 4.2 * (((b.y + (t - 32.6) * .22) % 1)), top = h - wy, w = .57 * Math.sqrt(clamp(top / .5, .05, 1)) + (wy > -.35 ? .35 * ss(-.35, .2, wy) : 0); put(bubsV, b.x * 2 * w * 1.02, wy, b.z, b.r * ss(0, .12, top) * (.75 + .45 * ss(3, .4, top)), undefined, 0, 1.15); } }
  if (id === 'thin') { o.uLvl = LV; o.uGas = ss(35.2, 35.85, t); o.uHeat = 1.12; for (const b of RUN) { const span = 2.9, a = ((b.p + (t - 30) * b.v / span) % 1) * span, wy = LV - span + a, k = 1 + .55 * a / span; put(bubsV, b.x * (1 - .1 * Math.sin(a * 2)) + .03 * Math.sin(a * 6 + b.p * 9), Math.min(wy, LV + .02), b.z, b.r * k * ss(0, .15, a) * (1 - ss(span - .05, span, a) * .7)); } y = -.70; }
  if (id === 'thick') { const p = ss(41.0, 41.95, t); o.uThick = 1; o.uLvl = LV + .06 * p; o.uPress = p; o.uHeat = 1.25; const g = 1 + .10 * ss(38.5, 40.9, t) + .32 * p; for (const b of JAM) { const wy = LV - .10 - b.r * g - 2.3 * b.y ** 1.25; put(bubsV, b.x * (1 - .25 * b.r) + .006 * (1 + 3 * p) * Math.sin(t * 17 + b.y * 40), wy + .02 * Math.sin(t * 1.7 + b.x * 9) + .05 * p, b.z, b.r * g); } y = -.70 + .01 * p * Math.sin(t * 60); d = 6.3 - .5 * ss(40.9, 41.95, t); }
  set(o); done(bubsV); look(V(0, y, d), V(0, y, 0)); bloom.strength = .24; return S.vent;
}
function draw3D(t) {
  const id = shotAt(t); let s;
  if (id === 'bottle' || id === 'cap') s = doBottle(t); else if (id === 'fizz') s = doBottle(t, true);
  else if (id === 'melt') { set({ T: t, uMelt: curve(MELT, t) }); const y = .10 * (t - 6.2); look(V(.1, y, curve([[6.2, 8.2], [8.2, 7.0], [9.9, 5.4]], t)), V(.1, y, 0)); bloom.strength = .24; s = S.melt; }
  else if (['gas', 'free', 'swell', 'hero', 'foam'].includes(id)) s = doMacro(t, id); else if (['vent', 'thin', 'thick'].includes(id)) s = doVent(t, id); else s = doMountain(t, id);
  sync(); return s;
}
// blurred dusk volcano that stands behind the bottle, drawn once
{ const rt = new THREE.WebGLRenderTarget(540, 960, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rocks.count = 0; set({ T: 0, uGlow: .3 }); look(V(1.2, 1.4, 15), V(1.2, 1.55, 0)); sync(); renderer.setRenderTarget(rt); renderer.render(S.mountain, cam); renderer.setRenderTarget(null); U.uBg.value = rt.texture; }
const fx = new ShaderPass(FXAAShader); fx.uniforms.resolution.value.set(1 / W, 1 / H); composer.addPass(fx);

const f = (t, a, b, q = .22) => ss(a, a + q, t) * (1 - ss(b - q, b, t));
const GAS = '#cfeaff', HOT = '#ffb347';
function overlay(t) {
  const id = shotAt(t);
  if (id === 'melt') { label('MAGMA', 540, 330, 'center', null, HOT, f(t, 9.2, 9.95, .15)); }
  if (id === 'rise') { label('SOLID ROCK', 90, 330, 'left', null, '#ffffff', f(t, 10.7, 12.3)); label('MAGMA CHAMBER', 540, 330, 'center', [.0, -4.4, 0], HOT, f(t, 13.55, 14.25, .15)); }
  if (id === 'gas') { label('GAS', 540, 330, 'center', null, GAS, f(t, 15.25, 17.2)); const a = f(t, 15.95, 17.3), k = 60 * (1 - ss(15.95, 16.9, t)); if (a > 0) { arrow(60, 800, 235 - k, 800, GAS, a); arrow(1020, 800, 845 + k, 800, GAS, a); arrow(540, 390, 540, 560 - k, GAS, a); arrow(540, 1330, 540, 1160 + k, GAS, a); /* tails stay put, clear of edges, GAS and captions; tips push in */ } label('NO BUBBLES', 540, 330, 'center', null, '#ffffff', f(t, 17.4, 18.7)); }
  if (id === 'wide' && t > 20) { const y = curve(FRONT, t), [x, py] = proj(0, y, 0), k = 1 - ss(20.6, 22.35, t), L = 105 + 230 * k, a = f(t, 20.0, 22.72, .25); for (const s of [-1, 0, 1]) arrow(x + s * 105, py - 40 - L, x + s * 105, py - 40, '#ffffff', a); label('WEIGHT ABOVE', 540, 330, 'center', null, '#ffffff', a); }
  if (id === 'free') label('GAS BREAKS FREE', 540, 330, 'center', null, GAS, f(t, 23.4, 24.28, .15));
  if (id === 'fizz') label('SODA', 540, 330, 'center', null, HOT, f(t, 24.4, 25.7, .15));
  if (id === 'hero') { const m = ss(28.9, 29.4, t), [hx, hy] = proj(0, HEROY, 0), x = mix(hx, 165, m), y = mix(hy, 1190, m), r0 = 3583 / 4.6 * .0345; circle(x, y, r0 * mix(1.8, 1, m), '#ffffff', f(t, 28.45, 31.12), 10); label('FIRST SIZE', x - mix(134, 80, m), y + mix(115, 88, m), 'left', null, '#ffffff', f(t, 28.45, 31.12)); /* marks the new bubble, then stays behind as its first size */ text('THOUSANDS OF TIMES', 540, 262, 72, '#ffe14d', 'center', f(t, 29.15, 31.12)); text('the volume', 540, 352, 81, '#ffffff', 'center', f(t, 29.6, 31.12)); }
  if (id === 'thin' || id === 'lava') label('THIN + RUNNY', 540, 260, 'center', null, HOT, f(t, 34.7, 38.46));
  if (id === 'thin') label('GAS', 800, 400, 'center', [.12, -.25, 0], GAS, f(t, 35.75, 36.86));
  if (id === 'thick') { label('THICK + STICKY', 540, 260, 'center', null, '#ff7a5c', f(t, 38.85, 41.95)); label('GAS TRAPPED', 540, 1330, 'center', null, GAS, f(t, 40.05, 41.95)); }
  if (id === 'full') { label('NOT THE CAUSE', 285, 950, 'center', [-.7, -4.4, 0], '#ffffff', f(t, 47.0, 48.45)); label('FULL?', 285, 880, 'center', null, '#ffffff', f(t, 47.0, 48.45)); label('ROCK CAP', 240, 300, 'center', [-.12, 2.72, 0], '#ffffff', f(t, 46.7, 48.7)); }
}
const EV = [[.15, 'whoosh', 'shake'], [.6, 'whoosh', 'shake'], [CAP_OFF, 'pop', 'cap off'], [1.8, 'whoosh', 'foam bursts'], [3.05, 'rumble', 'volcano'], [4.3, 'whoosh', 'mountain cut open'], [6.9, 'shimmer', 'rock melts'], [9.3, 'chime', 'magma named'], [12.4, 'rise', 'magma creeps up'], [16.0, 'thud', 'gas squeezed'], [18.8, 'whoosh', 'pull back'], [20.5, 'rise', 'magma climbs'], [23.45, 'pop', 'gas breaks free'], [24.3, 'shimmer', 'fizz'], [26.1, 'pop', 'tiny bubbles'], [28.9, 'rise', 'one bubble grows'], [31.7, 'pop', 'foam'], [32.7, 'whoosh', 'race up'], [35.9, 'shimmer', 'gas slips away'], [37.0, 'rumble', 'lava pours'], [40.1, 'thud', 'gas trapped'], [41.1, 'rise', 'pressure builds'], [BLAST, 'thud', 'explosion'], [42.9, 'rumble', 'explosion'], [43.75, 'rumble', 'ash column'], [47.8, 'tick', 'full'], [PLUG_OFF, 'thud', 'cap off the volcano'], [CAP_OFF2, 'pop', 'cap off the bottle'], [50.4, 'whoosh', 'foam covers the lens'], [51.5, 'shimmer', 'foam slides off']];

run({ duration: DUR, shots: SHOTS, events: EV, draw3D, overlay, selfCheck: () => {
  const bad = [], ok = (c, m) => c || bad.push(m), n = t => bubblesAt(t).filter(b => b[3] > .002), avg = t => { const a = n(t); return a.length ? a.reduce((s, b) => s + b[3], 0) / a.length : 0; };
  for (let t = 0; t < 23.4; t += .1) ok(!n(t).length, 'magma bubbles before the gas breaks free, t=' + t.toFixed(1));
  ok(n(26.5).length > 3 && n(26.5).length < 30 && avg(26.5) < .035,'at "tiny bubbles appear" bubbles must be few and tiny');
  ok(n(24.25).length <= n(26.5).length && avg(24.25) <= avg(26.5), `bubbles go backwards: ${n(24.25).length} of ${avg(24.25).toFixed(3)} at 24.25, ${n(26.5).length} of ${avg(26.5).toFixed(3)} at 26.5`);
  ok(avg(28.35) > 2 * avg(26.9), 'bubbles must swell as they rise'); ok(n(32.5).length > 300 && avg(32.5) > avg(27.2), 'foam must be many and large');
  const g = (curve(HERO, 30.6) / curve(HERO, 28.6)) ** 3; ok(g > 2000 && g < 10000, 'hero bubble volume growth is ' + g);
  ok(bottleState(1.4).uCapY < .01 && bottleState(1.95).uCapY > .8, 'cap must be on at 1.4 and off at 1.95'); ok(bottleState(1.6).uFoam === 0, 'foam before the cap is off');
  ok(curve(FRONT, 20.2) < curve(FRONT, 21.5) && curve(FRONT, 22.4) > 1, 'magma must climb'); ok(curve(MELT, 8.1) < .6, 'only some rock melts');
  const a = bottleState(0), b = bottleState(DUR); for (const k of ['uCapY', 'uFoam', 'uFizz', 'uLevel', 'rot']) ok(Math.abs(a[k] - b[k]) < 1e-6, 'loop differs in ' + k); ok(b.uWipe < -.2, 'foam still on the lens at the end');
  return bad; } });
