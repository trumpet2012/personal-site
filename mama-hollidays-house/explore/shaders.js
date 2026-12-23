/* The surface, light and plant shaders. Units are the model's: 1 unit is 1.15 inches, z is up. */
export const SKYN=16;
const NOISE=`
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float f2(vec2 p){return .5*n2(p)+.27*n2(p*2.13+7.)+.15*n2(p*4.31+3.)+.08*n2(p*8.7+1.);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}`;
/* what is seen in a direction with nothing in the way. r is how blurred the mirror is */
const AIR=`
uniform vec3 sunDir,sunCol;uniform float hazeK;
vec3 skyOnly(vec3 d){float z=clamp(d.z,0.,1.);vec3 s=mix(vec3(.92,.96,1.),vec3(.27,.47,.83),pow(z,.55));float a=max(dot(d,sunDir),0.);return s*1.16+vec3(1.,.80,.52)*(.20*pow(a,6.)+.30*pow(a,40.));}
const vec3 HAZE=vec3(.66,.75,.83);
vec3 haze(vec3 c,float L){float f=1.-exp(-L*hazeK);return mix(c,HAZE,f);}
vec3 mirror(vec3 d,float r){vec3 s=skyOnly(d),g=vec3(.17,.165,.10);float w=.02+.55*r;return mix(g,s,smoothstep(-w,w,d.z-.03*(1.-r)));}`;
/* TAPS is how many of the sky's parts one dot looks at in one picture. The parts take turns, so the still picture sees all of them */
const LIGHT=`
#ifndef TAPS
#define TAPS 8
#endif
#ifndef SUNTAPS
#define SUNTAPS 6
#endif
uniform highp sampler2DShadow sunNear,sunFar,skyMap;uniform mat4 sunNearM,sunFarM,skyM[${SKYN}];uniform vec3 skyDir[${SKYN}],skyRad[${SKYN}];uniform vec2 jit;uniform float still,phase;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float sunAt(vec3 w,vec3 n){float c=clamp(dot(n,sunDir),0.,1.),o=mix(2.6,.9,c);vec3 p=(sunNearM*vec4(w+n*o,1.)).xyz;
 if(max(abs(p.x-.5),abs(p.y-.5))<.49){float s=0.,a=6.283*fract(ign(gl_FragCoord.xy)+phase);for(int i=0;i<SUNTAPS;i++){float r=(sqrt((float(i)+.5)/float(SUNTAPS)))*mix(.00055,.00022,still),t=a+2.4*float(i);s+=texture(sunNear,p+vec3(cos(t)*r,sin(t)*r,-.0004));}return s/float(SUNTAPS);}
 p=(sunFarM*vec4(w+n*9.,1.)).xyz;if(max(abs(p.x-.5),abs(p.y-.5))>.495||p.z>.998||p.z<.002)return 1.;float s=0.;for(int i=0;i<4;i++){float t=1.57*float(i)+jit.x*9.;s+=texture(sunFar,p+vec3(cos(t),sin(t),0.)*.0004+vec3(0,0,-.001));}return s*.25;}
/* light from ${SKYN} parts of the sky, each with its own shadow map. w is how open the spot is */
vec4 skyAt(vec3 w,vec3 n,float thru){vec3 e=vec3(0);float o=0.;vec2 j=(fract(vec2(ign(gl_FragCoord.xy),ign(gl_FragCoord.yx+17.))+vec2(phase,phase*1.2207))-.5)*.0026;
 int st=${SKYN}/TAPS,i0=int(fract(ign(gl_FragCoord.xy+31.)+phase)*float(st));for(int q=0;q<TAPS;q++){int i=i0+q*st;float c=dot(n,skyDir[i]),k=max(c,0.);k=mix(k,.42+.16*c,thru);if(k<=0.){o+=.35;continue;}vec3 p=(skyM[i]*vec4(w+n*3.2+skyDir[i]*1.5,1.)).xyz;float v=1.;
  if(max(abs(p.x-.5),abs(p.y-.5))<.49){vec2 a=(vec2(float(i%4),float(i/4))+clamp(p.xy+j,.002,.998))*.25;v=texture(skyMap,vec3(a,p.z-.0009));}
  e+=skyRad[i]*(k*v);o+=v;}
 return vec4(e*(2./float(TAPS)),o/float(TAPS));}
vec3 lit(vec3 w,vec3 n,vec3 ng,vec3 V,vec3 alb,float rough,float metal,float thru,float ao){
 alb/=1.+.42*alb; /* old white paint and concrete send back about two thirds of the light */
 float s=sunAt(w,ng),c=dot(n,sunDir),d=max(c,0.);if(thru>0.)d=mix(d,.46*max(c,0.)+.36*max(-c,0.)+.24,thru);vec4 sk=skyAt(w,n,thru);
 vec3 up=vec3(.30,.27,.17)*(.5-.5*n.z)*mix(.22,1.,sk.w),E=sunCol*(d*s)+sk.rgb+up;vec3 dif=alb*(1.-metal)*E*ao;
 vec3 F0=mix(vec3(.04),alb,metal),R=reflect(-V,n),H=normalize(V+sunDir);float nv=clamp(abs(dot(n,V)),.02,1.),nh=max(dot(n,H),0.),nl=max(c,0.),a=max(rough*rough,.004),a2=a*a,q=nh*nh*(a2-1.)+1.,D=a2/(3.1416*q*q),G=.25/(mix(nv,1.,a*.5)*mix(max(nl,.02),1.,a*.5));vec3 F=F0+(1.-F0)*pow(1.-max(dot(V,H),0.),5.);
 vec3 sp=F*min(D*G,40.)*nl*s*sunCol*(1.-thru);
 vec4 t=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float k=min(t.x*t.x,exp2(-9.28*nv))*t.x+t.y;vec2 ab=vec2(-1.04,1.04)*k+t.zw;float oc=clamp(pow(sk.w*1.25,mix(1.,1.6,1.-rough))*ao,0.,1.);
 return dif+sp+mirror(R,rough)*(F0*ab.x+ab.y)*oc*(1.-.97*thru);}`;
export const SOLID_VS=`
in uint kind;in vec4 tint;in vec2 at;in vec3 nrm;out vec3 w,vn,col;out vec2 uv;out float rnd;flat out uint k;
void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vec3 sq=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));vn=mat3(modelMatrix)*(nrm/sq);col=tint.rgb;rnd=tint.a;uv=at/1024.;k=kind;gl_Position=projectionMatrix*viewMatrix*p;}`;
export const SOLID_FS=`
precision highp float;precision highp sampler2DArray;
in vec3 w,vn,col;in vec2 uv;in float rnd;flat in uint k;out vec4 o;uniform sampler2DArray tA,tN;uniform float wear,bare;uniform vec3 eye;
${NOISE}${AIR}${LIGHT}
vec3 bump(vec3 n,vec2 st,vec2 b){vec3 px=dFdx(w),py=dFdy(w);vec2 sx=dFdx(st),sy=dFdy(st);vec3 a=cross(py,n),c=cross(n,px),T=a*sx.x+c*sy.x,Bn=a*sx.y+c*sy.y;float m=max(dot(T,T),dot(Bn,Bn));if(m<1e-20)return n;m=inversesqrt(m);return normalize(T*m*b.x+Bn*m*b.y+n*sqrt(max(1.-dot(b,b),.05)));}
void main(){int c=int(k&255u);float old=(k&256u)!=0u?wear:.10;vec3 V=normalize(eye-w),ng=normalize(vn);vec3 fc=normalize(cross(dFdx(w),dFdy(w)));if(dot(fc,V)<0.)fc=-fc;if(dot(ng,fc)<0.)ng=-ng;
 vec3 tint=lin(col);
#ifdef GLASS
 float L0=distance(eye,w);vec3 pane=tint*(.25+.2*f2(w.xz*.12));o=vec4(haze(lit(w,normalize(ng+(vec3(n2(w.xz*.09),n2(w.zy*.09+3.),n2(w.xz*.09+9.))-.5)*.035),ng,V,pane,.06,0.,0.,1.),L0),1.);return;
#endif
 vec3 A,N;vec2 st=uv;
 if(c==4){vec3 g=pow(abs(ng),vec3(5.));g/=g.x+g.y+g.z;vec2 a=w.yz/86.,b=w.xz/86.+.37,d=w.xy/86.+.71;A=texture(tA,vec3(a,4)).rgb*g.x+texture(tA,vec3(b,4)).rgb*g.y+texture(tA,vec3(d,4)).rgb*g.z;
  vec3 na=texture(tN,vec3(a,4)).rgb,nb=texture(tN,vec3(b,4)).rgb,nd=texture(tN,vec3(d,4)).rgb;vec3 q=vec3(0);q.yz+=(na.xy*2.-1.)*g.x;q.xz+=(nb.xy*2.-1.)*g.y;q.xy+=(nd.xy*2.-1.)*g.z;N=vec3(0,0,.93);
  vec3 n=normalize(ng+q*1.15);float big=f2(w.xz*.02+w.y*.017);vec3 cc=tint*mix(A.r*2.,A.r*A.r*4.,.6)*vec3(.60,.55,.50)*(.70+.5*big);cc=mix(cc,vec3(.27,.285,.235)*A.g*1.6,A.b*smoothstep(.36,.68,big+.10)*.8);float moss=smoothstep(.62,.8,f2(w.xy*.05+w.z*.013))*smoothstep(90.,10.,w.z)*.35;cc=mix(cc,vec3(.13,.15,.06),moss);
  float L=distance(eye,w);o=vec4(haze(lit(w,n,ng,V,cc,.93,0.,0.,mix(1.,.45+.65*A.r*2.,.7)),L),1.);return;}
 float ly=float(c);A=texture(tA,vec3(st,ly)).rgb;N=texture(tN,vec3(st,ly)).rgb;vec2 b=N.xy*2.-1.;float rough=N.z,metal=0.,ns=1.;vec3 cc=tint*A.r*2.;float mac=f2(vec2(w.x+w.y,w.z)*.021+rnd*7.);
 if(c==1){float white=smoothstep(.25,.6,dot(tint,vec3(.333))),m=smoothstep(.25,.9,A.b)*smoothstep(.30,.75,old*(.25+1.1*mac));cc=mix(tint*(1.+(A.r*2.-1.)*(.25+.9*old))*(.93+.14*rnd),vec3(.37,.335,.285)*A.g*2.,m*.80);float dirt=smoothstep(.45,.8,mac+.20*(1.-smoothstep(4.,70.,w.z)))*old;cc*=mix(vec3(1),vec3(.74,.70,.60),dirt*.55*white);ns=mix(.35,1.,old);rough=mix(.5,rough,old);}
 else if(c==2){cc=mix(tint*A.r*2.*(.82+.36*mac),vec3(.40,.35,.29)*A.g*mix(1.5,1.9,old),A.b*mix(.78,.92,old));cc=mix(cc,cc*vec3(.55,.52,.48),old*smoothstep(.62,.82,mac)*.6);cc*=mix(vec3(1.75,1.35,1.25),vec3(1),smoothstep(.12,.34,old));}
 else if(c==3){float ru=A.b*old*smoothstep(.30,.62,mac+.05);vec3 rust=mix(vec3(.20,.075,.032),vec3(.34,.15,.07),A.g*.5+.2*mac);cc=mix(tint*(1.+(A.r*2.-1.)*.9),rust,ru*.75);float sat=max(tint.r,max(tint.g,tint.b))-min(tint.r,min(tint.g,tint.b));metal=(1.-ru)*(1.-smoothstep(.04,.14,sat))*.35;rough=mix(rough*.95,.9,ru);rough=mix(rough,.85,smoothstep(.05,.16,sat)*.6);ns=.8;}
 else if(c==8){cc=mix(tint,vec3(.150,.146,.155),.72)*A.r*2.*(.86+.28*mac);}
 else{cc=mix(tint*(1.+(A.r*2.-1.)*.8)*(.95+.1*rnd),vec3(.30,.27,.23),A.b*old*.7);ns=.6;}
 vec3 n=bump(ng,st,b*ns);float up=smoothstep(.6,.95,ng.z)*old*.35;cc=mix(cc,cc*vec3(.75,.7,.6),up);
 if((k&512u)!=0u)cc*=.92;
 float L=distance(eye,w);o=vec4(haze(lit(w,n,ng,V,cc,clamp(rough,.08,1.),metal,0.,1.),L),1.);}`;
export const SCREEN_FS=`
precision highp float;in vec3 w,vn,col;in vec2 uv;in float rnd;flat in uint k;out vec4 o;uniform vec3 eye;
${NOISE}${AIR}${LIGHT}
void main(){vec3 V=normalize(eye-w),n=normalize(vn);if(dot(n,V)<0.)n=-n;float c=abs(dot(n,V)),a=1.-pow(.60,1./max(c,.12));a*=.92+.16*n2(w.xz*.12+w.y*.1);o=vec4(lit(w,n,n,V,vec3(.055,.056,.05),.7,.2,.3,1.),clamp(a,0.,.96));}`;
/* the ground: sand, short lawn and fallen leaves, mixed by a map with ragged edges */
export const GROUND_FS=`
precision highp float;precision highp sampler2DArray;
in vec3 w,vn,col;in vec2 uv;in float rnd;flat in uint k;out vec4 o;uniform sampler2DArray tA,tN;uniform sampler2D gM,gX,gF;uniform vec3 gB,fB;uniform float newDrive,dug;uniform vec2 worn;uniform vec3 eye;uniform vec4 foot[4];
${NOISE}${AIR}${LIGHT}
vec3 tb(sampler2DArray t,vec2 p,float l,float m){return mix(texture(t,vec3(p,l)).rgb,texture(t,vec3(mat2(.8,.6,-.6,.8)*p*.73+.31,l)).rgb,m);}
void main(){int c=int(k&255u);vec3 V=normalize(eye-w),ng=normalize(vn);if(ng.z<0.)ng=-ng;vec2 p=w.xy;float L=distance(eye,w),mac=f2(p*.0062),mid=f2(p*.034+5.),fin=f2(p*.21),mx=smoothstep(.35,.65,f2(p*.013+11.));vec3 cc;vec2 b;float rough=.94;
 if(c==7){vec3 A=tb(tA,p/70.,7.,mx),N=tb(tN,p/70.,7.,mx);vec3 t=lin(col);float line=step(.18,t.r-t.b);cc=mix(vec3(.17,.165,.155)*(A.r*2.),t*(.7+.5*fin),line*smoothstep(.25,.45,mid+.2));cc=mix(cc,cc*1.25,smoothstep(.5,.8,mac)*.5);b=(N.xy*2.-1.)*.8;rough=N.z;}
 else{vec2 u=(p-gB.xy)/gB.z;vec2 e=min(u,1.-u);float inn=smoothstep(0.,.05,min(e.x,e.y));vec4 m=texture(gM,u),xt=texture(gX,u)*inn;float base=1.;vec3 land=lin(texture(gF,(p+(vec2(mac,f2(p*.0062+40.))-.5)*160.-fB.xy)/fB.z).rgb);
  float lawn=mix(base,m.r,inn),dry=mix(clamp((land.r-land.g)*9.+.35,0.,1.),m.g,inn),lit0=m.b*inn;lawn*=1.-newDrive*(1.-dug)*m.a*inn;lawn=max(lawn,newDrive*smoothstep(560.,800.,p.y)*step(-700.,p.x));float lot=smoothstep(.25,.75,xt.a+(mid-.5)*.5);lawn*=1.-lot*(p.x<-900.?worn.x:worn.y)*.96;lot*=worn.x*step(p.x,-900.);
  float under=0.;for(int i=0;i<4;i++){vec4 f=foot[i];vec2 q=max(f.xy-p,p-f.zw);float d=max(q.x,q.y);under=max(under,1.-smoothstep(-6.,16.,d+10.*(mid-.5)));}
  lawn*=1.-newDrive*mix(xt.b*smoothstep(.44,.60,f2(p*.0115+21.)),smoothstep(.05,.25,xt.b),dug)*.95;lawn=min(1.,lawn+lit0*.75);lawn*=1.-under*.95;lawn=smoothstep(.30,.72,lawn+(mid-.5)*.75+(fin-.5)*.35-.16*smoothstep(.55,.85,mac)*(.4+dry));
  float od=length(p-vec2(-48.,-350.));lit0=max(lit0,.72*smoothstep(165.,95.,od));
  float lt=smoothstep(.28,.75,lit0+(mid-.5)*.7+(fin-.5)*.3);
  vec3 S=tb(tA,p/64.,5.,mx),SN=tb(tN,p/64.,5.,mx),G=tb(tA,p/52.,6.,mx),GN=tb(tN,p/52.,6.,mx),F=tb(tA,p/58.,9.,mx),FN=tb(tN,p/58.,9.,mx);
  vec3 sand=mix(vec3(.50,.375,.255),vec3(.40,.255,.155),smoothstep(.4,.75,mid*.6+mac*.4))*(S.r*2.)*(.80+.35*fin);sand=mix(sand,vec3(.16,.11,.07),S.b);sand=mix(sand,mix(vec3(.175,.105,.068),vec3(.27,.175,.115),mid)*(S.r*2.)*(.75+.5*mac),lot);sand*=1.-.45*under;
  float dead=clamp(.26+.60*dry+.55*(mac-.45)+.4*(mid-.5),.05,.95);vec3 gr=mix(vec3(.088,.150,.036),vec3(.140,.19,.055),mid),st=vec3(.36,.29,.165);vec3 g=mix(gr,st,clamp(G.b*.55+dead*.55,0.,1.))*(G.r*2.)*1.12;
  vec3 lf=mix(vec3(.10,.062,.040),mix(vec3(.23,.10,.055),vec3(.38,.20,.12),F.g)*F.g*2.5,.15+.85*F.b)*(.7+.6*fin);
  cc=mix(sand,g,lawn);b=mix(SN.xy,GN.xy,lawn)*2.-1.;cc=mix(cc,lf,lt*(.35+.65*smoothstep(.36,.58,fin))*(.6+.4*smoothstep(.3,.55,mid)));b=mix(b,FN.xy*2.-1.,lt);
  /* plowed red soil in rows, and the dark floor under the crop */
  float plowed=mix(smoothstep(1.35,1.75,land.r/max(land.g,.01)),xt.g,inn),row=.5+.5*sin(p.y*.1745+1.2*(mac-.5)),plow=smoothstep(.3,.7,plowed+(mid-.5)*.4),cr=smoothstep(.35,.65,xt.r+(mid-.5)*.3);vec3 red=mix(vec3(.30,.125,.065),vec3(.42,.20,.115),mid)*(S.r*1.6+.25)*mix(1.,.62+.5*row,1.-smoothstep(1500.,5000.,L));cc=mix(cc,red,plow);b=mix(b,SN.xy*2.-1.+vec2(0.,.55*cos(p.y*.1745+1.2*(mac-.5))),plow);
  float cov=mix(.45,1.,smoothstep(500.,1500.,L));vec3 leafy=mix(vec3(.045,.085,.022),vec3(.085,.135,.036),fin*.6+mid*.4)*(.55+.9*F.r);cc=mix(cc,mix(red*.55,leafy,cov),cr);
  /* far off, the color comes from the map of fields */
  vec3 far=land*(.62+.5*mac+.28*mid)*(.65+.7*G.r)*.74;float fk=mix(1.,smoothstep(1200.,4200.,L)*.62*(1.-cr*.6),inn)*(1.-plow*.75)*(1.-smoothstep(.2,.7,lt))*(inn>.5?lawn:1.);cc=mix(cc,far,fk);b*=1.-smoothstep(500.,1500.,L)*.7;}
 vec3 n=normalize(ng+vec3(b,0.)*.9);o=vec4(haze(lit(w,n,ng,V,cc,rough,0.,0.,1.),L),1.);}`;
export const SPRAY_VS=`
in vec4 at;in vec4 nr;in vec4 tint;out vec3 w,vn,col;out vec2 uv;flat out float id;uniform float grow,share;
float r1(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){float a=nr.w*.0245,r=r1(float(gl_InstanceID)*.731);vec3 N=normalize(nr.xyz),y=normalize(N*.75+vec3(cos(a),sin(a),.15+.9*(r-.35))*.9),x=normalize(cross(y,vec3(sin(a*2.3),cos(a*1.7),.6*sin(a*3.1)+.2)));
 float v=tint.w*255.;vec2 c=position.xy;vec3 p=at.xyz+(x*c.x+y*(c.y-.35)+cross(x,y)*(c.x*c.x*-.5))*at.w*grow;w=p;vec3 f=cross(x,y);if(dot(f,N)<0.)f=-f;vn=normalize(N*.50+f*.62);col=tint.rgb*(.84+.34*r);id=r;
 uv=vec2(mod(v,2.),floor(v*.5))*.5+vec2(c.x+.5,1.-c.y)*.5;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const SPRAY_FS=`
precision highp float;in vec3 w,vn,col;in vec2 uv;flat in float id;out vec4 o;uniform sampler2D tL;uniform vec3 eye;
${NOISE}${AIR}${LIGHT}
void main(){vec4 t=texture(tL,uv);vec2 d=fwidth(uv)*1024.;float mip=max(0.,.5*log2(max(dot(d,d),1e-6)));float a=t.a*(1.+min(mip,4.)*.10);a=clamp((a-.45)/max(fwidth(a),.0001)+.5,0.,1.);if(a<.02)discard;
 vec3 V=normalize(eye-w),n=normalize(vn);float wood=step(t.b*1.12,t.r);vec3 c=lin(col);c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.98)*vec3(.92,.96,.95)*pow(t.g*2.15,1.7)*.74;c=mix(c,vec3(.10,.075,.05),wood);c*=mix(vec3(1.),vec3(1.35,1.18,.62),step(.93,id));
 vec3 r=lit(w,n,n,V,c,.52,0.,1.,1.);float s=max(dot(-V,sunDir),0.);o=vec4(haze(r,distance(eye,w)),a);}`;
/* grass blades stay round the viewer: each clump wraps to the near side as you walk */
export const GRASS_VS=`
in vec4 seed;in vec2 root;out vec3 w,vn;out vec2 t;flat out vec4 g;uniform sampler2D gH,gM,gX;uniform vec3 gB,eye,look;uniform vec2 gZ;uniform float patchS,big,newDrive,dug,cone;uniform vec2 worn;uniform vec4 foot[4];
${NOISE}
void main(){vec2 q=root*patchS,p=eye.xy+mod(q-eye.xy+patchS*.5,patchS)-patchS*.5;vec2 u=(p-gB.xy)/gB.z;
 vec3 to=vec3(p-eye.xy,gZ.x+gZ.y*.5-eye.z);float far=length(to);if(dot(to,look)<far*cone-90.||min(u.x,u.y)<.002||max(u.x,u.y)>.998){gl_Position=vec4(2.,2.,2.,1.);w=vec3(0);vn=vec3(0,0,1);t=vec2(0);g=vec4(0);return;}
 vec4 m=texture(gM,u);float mac=f2(p*.0062),mid=f2(p*.034+5.),fin=f2(p*.21);
 vec4 xt=texture(gX,u);float lawn=max(min(1.,m.r+m.b*.5),newDrive*smoothstep(560.,800.,p.y)*step(-700.,p.x))*(1.-newDrive*(1.-dug)*m.a)*(1.-smoothstep(.2,.5,xt.r+xt.g))*(1.-smoothstep(.3,.6,xt.a)*(p.x<-900.?worn.x:worn.y))*(1.-newDrive*mix(xt.b*smoothstep(.44,.60,f2(p*.0115+21.)),smoothstep(.05,.25,xt.b),dug)*.95),under=0.;for(int i=0;i<4;i++){vec4 f=foot[i];vec2 e=max(f.xy-p,p-f.zw);under=max(under,step(max(e.x,e.y),4.));}
 lawn=smoothstep(.34,.80,lawn+(mid-.5)*.75+(fin-.5)*.35-.16*smoothstep(.55,.85,mac)*(.4+m.g))*(1.-under);float edge=1.-smoothstep(.36,.5,length(p-eye.xy)/patchS);if(big>1.)edge*=smoothstep(.07,.13,length(p-eye.xy)/patchS);
 float keep=step(seed.x*.98,lawn)*edge;if(keep<=0.){gl_Position=vec4(2.,2.,2.,1.);w=vec3(0);vn=vec3(0,0,1);t=vec2(0);g=vec4(0);return;}
 float z=(texture(gH,u).r)*gZ.y+gZ.x;float k=position.z,h=position.y,a=seed.y*6.283+k*2.4,r=fract(seed.z*7.3+k*.618),r2=fract(seed.w*5.1+k*.367);
 float tall=(1.1+2.2*r*r+3.2*smoothstep(.52,.8,mid)*r)*(1.-.35*m.g)*(big>1.?1.12:1.)*edge,wd=(.17+.13*r2)*big;vec2 d=vec2(cos(a),sin(a)),s=vec2(-d.y,d.x);vec2 off=d*(1.2+3.2*r2)*(big>1.?2.4:1.);float bend=tall*(.25+.75*r2)*h*h;
 vec3 b=vec3(p+off+s*position.x*wd+d*bend,z+tall*h*(1.-.22*h*r2)-.15);w=b;vn=normalize(vec3(d*(.55-.9*h)+s*position.x*.7,1.1));t=vec2(position.x,h);g=vec4(r,clamp(.26+.60*m.g+.55*(mac-.45)+.4*(mid-.5),.05,.95),mid,r2);gl_Position=projectionMatrix*viewMatrix*vec4(b,1.);}`;
export const GRASS_FS=`
precision highp float;in vec3 w,vn;in vec2 t;flat in vec4 g;out vec4 o;uniform vec3 eye;
${NOISE}${AIR}${LIGHT}
void main(){vec3 V=normalize(eye-w),n=normalize(vn);float dead=step(g.w,g.y*.72);vec3 c=mix(mix(vec3(.085,.145,.030),vec3(.175,.225,.066),g.z*.6+g.x*.5),vec3(.42,.335,.19)*(.7+.5*g.x),dead);c*=mix(mix(.42,.80,smoothstep(150.,600.,distance(eye,w))),1.12,t.y);c*=1.-.18*abs(t.x);
 o=vec4(haze(lit(w,n,vec3(0,0,1),V,c,.6,0.,.75,1.),distance(eye,w)),1.);}`;
export const DEPTH_SOLID_VS=`void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`;
export const DEPTH_FS=`precision highp float;out vec4 o;void main(){o=vec4(1.);}`;
export const DEPTH_SPRAY_FS=`precision highp float;in vec2 uv;out vec4 o;uniform sampler2D tL;void main(){if(texture(tL,uv).a<.38)discard;o=vec4(1.);}`;
export const FULL_VS=`out vec2 p;void main(){p=position.xy;gl_Position=vec4(position.xy,1.,1.);}`;
export const SKY_FS=`
precision highp float;in vec2 p;out vec4 o;uniform mat4 invPV;uniform vec3 eye;
${NOISE}${AIR}
void main(){vec4 a=invPV*vec4(p,1.,1.),b=invPV*vec4(p,-1.,1.);vec3 d=normalize(a.xyz/a.w-b.xyz/b.w);vec3 s=skyOnly(d);
 if(d.z>.0){vec2 q=d.xy/(d.z+.16);float c=f2(q*1.05+vec2(2.7,.4)),e=f2(q*3.6+8.),k=smoothstep(.47,.74,c*.80+e*.24);float l=f2(q*1.05+vec2(2.7,.4)+normalize(sunDir.xy)*.13);float shade=clamp(.62+(c-l)*2.6+.25*(1.-k),.35,1.15);vec3 cl=mix(vec3(.86,.92,1.02),vec3(1.62,1.56,1.46),shade);s=mix(s,cl,k*.72*smoothstep(.02,.26,d.z));}
 s+=vec3(1.,.86,.62)*14.*smoothstep(.99988,.99996,dot(d,sunDir));s=mix(s,HAZE*1.10,.75*exp(-max(d.z,0.)*17.));
 /* the last ridge of woods, past the real trees */
 float az=atan(d.y,d.x),h1=(.0045+.010*f2(vec2(az*15.+9.,2.))+.003*n2(vec2(az*140.,4.)))*(1.-smoothstep(300.,3000.,eye.z));
 if(d.z<h1){float m=smoothstep(h1,h1-.0016,d.z);s=mix(s,mix(vec3(.05,.075,.035),HAZE,.62),m);}
 if(d.z<0.){float t=(eye.z+22.)/max(-d.z,1e-4);vec2 w=eye.xy+d.xy*t;vec3 g=mix(vec3(.050,.068,.034),vec3(.20,.20,.10),smoothstep(.60,.68,f2(w*.00013)))*(.8+.4*f2(w*.0012))*2.6;g=haze(g,t);s=mix(g,s,smoothstep(9000.,30000.,t));}
 o=vec4(s,1.);}`;
export const MIX_FS=`precision highp float;in vec2 p;out vec4 o;uniform sampler2D now,old;uniform float k;void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec4 a=min(texelFetch(now,i,0),vec4(24.));o=mix(texelFetch(old,i,0),a,k);}`;
/* how bright each part of the picture is, as a logarithm, with the middle counting most */
export const METER_FS=`precision highp float;in vec2 p;out vec4 o;uniform sampler2D img;uniform float part;void main(){vec2 u=(p*.5+.5)*part;float s=0.;for(int i=0;i<16;i++){vec2 q=u+(vec2(float(i%4),float(i/4))-1.5)/96.*part;vec3 c=min(texture(img,q).rgb,vec3(3.));s+=log2(max(dot(c,vec3(.2126,.7152,.0722)),.002));}o=vec4(clamp((s/16.+9.)/12.,0.,1.),exp(-dot(p,p)*1.1),0.,1.);}`;
export const SHOW_FS=`precision highp float;in vec2 p;out vec4 o;uniform sampler2D img,was;uniform float fade,expo,part,wasPart;
vec3 film(vec3 c){c*=expo;mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=a*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(b*c,0.,1.);}
void main(){vec2 u=p*.5+.5;vec3 c=film(texture(img,u*part).rgb);if(fade<1.)c=mix(film(texture(was,u*wasPart).rgb),c,fade);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.42);float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));o=vec4(c+(n-.5)/255.,1.);}`;

/* the crop across the road: leafy plants in rows, kept round the viewer like the grass */
export const CROP_VS=`
in vec4 seed;in vec2 root;out vec3 w,vn;out vec2 t;flat out vec4 g;uniform sampler2D gH,gX;uniform vec3 gB,eye,look;uniform vec2 gZ;uniform float patchS,cone,big,cotton;
${NOISE}
void main(){vec2 q=root,p=eye.xy+mod(q-eye.xy+patchS*.5,patchS)-patchS*.5,u=(p-gB.xy)/gB.z;vec3 to=vec3(p-eye.xy,-eye.z);float far=length(to),crop=0.;if(dot(to,look)>far*cone-90.&&min(u.x,u.y)>.002&&max(u.x,u.y)<.998)crop=texture(gX,u).r;
 float edge=1.-smoothstep(.40,.49,length(p-eye.xy)/patchS);if(crop<.5||edge<.05||far<26.){gl_Position=vec4(2.,2.,2.,1.);w=vec3(0);vn=vec3(0,0,1);t=vec2(0);g=vec4(0);return;}
 float k=position.z,a=seed.x*6.283+k*2.39996,r=fract(seed.y*7.3+k*.618),r2=fract(seed.z*5.1+k*.367),H=(19.+12.*seed.w+8.*(f2(p*.006)-.5))*edge,hz=H*(.30+.66*sqrt(r)),rad=(3.+22.*sqrt(1.-r*r*.8)*sqrt(r2));vec2 d=vec2(cos(a),sin(a)),s=vec2(-d.y,d.x);bool boll=cotton>.5&&r>.25&&fract(r2*17.3+r*5.1)>.74;
 float L=(3.6+2.8*r2)*(big>1.?big*1.15:1.),wd=.36*L;if(boll){L*=.38;wd=L*.55;s=normalize(vec2(-to.y,to.x)+1e-4);}vec3 dir=boll?vec3(0,0,1):normalize(vec3(d,.25-.75*position.y+.4*(r-.5))),b=vec3(p+d*rad*.55,texture(gH,u).r*gZ.y+gZ.x+hz)+dir*(position.y*L)+vec3(s,0.)*position.x*wd;
 w=b;vn=normalize(vec3(d*.35+s*position.x*.35,1.));t=position.xy;g=vec4(r,r2,hz/H,boll?-1.:f2(p*.02));/* -1: open cotton */gl_Position=projectionMatrix*viewMatrix*vec4(b,1.);}`;
export const CROP_FS=`
precision highp float;in vec3 w,vn;in vec2 t;flat in vec4 g;out vec4 o;uniform vec3 eye;
${NOISE}${AIR}${LIGHT}
void main(){bool boll=g.w<0.;vec2 q=vec2(t.x,t.y*2.-1.);float lump=cos(4.*atan(q.y,q.x)+g.x*40.),e=boll?length(q)*(1.2-.2*lump):abs(t.x)/max(.05,sqrt(max(0.,t.y*(1.-t.y)))*2.);if(e>1.)discard;vec3 V=normalize(eye-w),n=normalize(vn);vec3 c=mix(vec3(.045,.095,.022),vec3(.10,.17,.040),g.x*.5+g.w*.5)*(.42+.75*g.z)*(1.+.35*smoothstep(.12,.0,abs(t.x)));if(boll)c=vec3(.74,.72,.66)*(.45+.4*t.y+.15*lump)*(.6+.4*g.z);
 o=vec4(haze(lit(w,n,vec3(0,0,1),V,c,.6,0.,.8,1.),distance(eye,w)),1.);}`;
