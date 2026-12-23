/* Draws the model with WebGL2. While the view moves it draws one quick picture.
   When the view rests it adds up many pictures, each with a new sky direction and a
   tiny shift, which gives soft sky shadows and smooth edges.
   Each call to draw does one step: a shadow map, a sky map or a picture. The page waits
   for the graphics chip to finish a step before it asks for the next, so a slow chip
   gives fewer frames and the browser stays free. */
const PASSES=32,SKIES=32,NEAR_R=1500,FAR_R=7000,MID=[228,120,0];
const NOISE=`
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f2(vec2 p){return .5*n2(p)+.3*n2(p*2.1+7.)+.2*n2(p*4.3+3.);}
/* grass color. dry is 1 in the aerial photo, where the pasture north of the road is tan */
uniform float dry,fg;
vec3 turf(vec3 c,vec2 w,float px){float a=f2(w*.012),b=f2(w*.09+9.),e=n2(w*vec2(1.3,1.1));
 c=mix(c,vec3(.33,.245,.115)*(.7+.6*f2(w*.0021)),dry*mix(1.,smoothstep(-990.,-930.,w.y),step(.95,dry))*(.62+.3*f2(w*.004+3.)));c*=.60+.55*a;c=mix(c,vec3(.30,.27,.14)*(.7+.6*a),smoothstep(.42,.78,b*.6+a*.4)*.62);
 float p=1.-smoothstep(.77,2.42,px),q=1.-smoothstep(.28,.88,px);c*=mix(1.,.62+.76*e,p);return c*mix(1.,.7+.6*n2(w*3.1),q);}
/* cuts each leaf triangle into a few small leaves */
uniform float lk;
bool leafHole(vec2 b,float id){vec2 p=b*lk+id*vec2(.37,.71),i=floor(p),f=fract(p)-.5;float a=6.28*h2(i+id);f=mat2(cos(a),sin(a),-sin(a),cos(a))*f;return f.x*f.x/.27+f.y*f.y/.10>1.;}`;
const VS=`#version 300 es
precision highp float;layout(location=0)in vec3 q;layout(location=1)in uint c;uniform vec3 lo,sc,eye,R,Up,Fw;uniform vec4 K;uniform vec2 Z;uniform sampler2D pal;
out vec3 d;flat out vec3 col;out vec2 bc;flat out float id;
void main(){d=lo-eye+q*sc;float z=dot(d,Fw);col=texelFetch(pal,ivec2(int(c),0),0).rgb;int v=gl_VertexID%3;bc=vec2(v==1,v==2);id=float((gl_VertexID/3)%997);
gl_Position=vec4(K.x*z+K.z*dot(d,R),K.y*z+K.w*dot(d,Up),Z.x*z+Z.y,z);}`;
const FS=`#version 300 es
precision highp float;precision highp sampler2DShadow;precision highp sampler2DArrayShadow;in vec3 d;flat in vec3 col;in vec2 bc;flat in float id;out vec4 o;
uniform vec3 eye,sun,sunC,skyC,mid;uniform int mat;uniform sampler2DShadow m0,m1;uniform sampler2DArrayShadow m2;uniform vec3 X0,Y0,S0,X2[2],Y2[2],S2[2];uniform vec2 lay;uniform vec4 rr;uniform float quick;uniform vec2 jit;uniform float ex;
${NOISE}
float shade(sampler2DShadow m,vec3 w,vec3 X,vec3 Y,vec3 S,float r,vec2 j){vec3 p=w-mid;vec2 u=vec2(dot(p,X),dot(p,Y))/r;if(max(abs(u.x),abs(u.y))>.98)return -1.;return texture(m,vec3(u*.5+.5+j,.5-dot(p,S)/(2.*rr.w)));}
float skyAt(int i,vec3 w,vec3 n,float thru){vec3 p=w+n*3.-mid;vec2 u=vec2(dot(p,X2[i]),dot(p,Y2[i]))/rr.z;float t=max(dot(n,S2[i]),0.),v=1.;if(max(abs(u.x),abs(u.y))<.98)v=texture(m2,vec4(u*.5+.5,i==0?lay.x:lay.y,.5-dot(p,S2[i])/(2.*rr.w)));t=2.*t*v;return thru>0.?mix(t,v,.6):t;}
float sunAt(vec3 w,vec3 n){float s=0.,a=shade(m0,w+n*1.6,X0,Y0,S0,rr.x,jit);
 if(a>=0.){s=a;for(int i=0;i<4;i++){float t=1.57*float(i)+jit.x*9e4;s+=max(0.,shade(m0,w+n*1.6,X0,Y0,S0,rr.x,jit+vec2(cos(t),sin(t))*.0005));}return s/5.;}
 a=shade(m1,w+n*9.,X0,Y0,S0,rr.y,jit*.5);return a<0.?1.:a;}
void main(){

#ifdef LEAF
 if(leafHole(bc,id))discard;
#endif
 vec3 w=d+eye,n=normalize(cross(dFdx(d),dFdy(d)));vec3 V=-normalize(d);if(dot(n,V)<0.)n=-n;
 float px=length(fwidth(d)),L=length(d);vec3 c=pow(col,vec3(2.2));vec2 uv=abs(n.z)>.75?w.xy:(abs(n.x)>abs(n.y)?w.yz:w.xz);float spec=0.,thru=0.;
 #define FADE(s) (1.-smoothstep(s*.35,s*1.1,px))
 if(mat==1){float row=floor(uv.y/2.32),x=uv.x/7.3+.5*mod(row,2.),t=h2(vec2(floor(x),row));c*=mix(1.,.62+.75*t,FADE(3.));vec2 f=vec2(fract(x)*7.3,fract(uv.y/2.32)*2.32);float mo=max(step(f.x,.38),step(f.y,.38))*FADE(1.4)*step(abs(n.z),.75);c=mix(c,vec3(.33,.29,.25),mo*.75);c*=.86+.28*f2(uv*.35);}
 else if(mat==13){float row=floor(w.z/2.45),x=dot(w.xy,abs(n.x)>abs(n.y)?vec2(.1,.995):vec2(.9998,-.02))/8.+.37*row,t=h2(vec2(floor(x),row)),t2=h2(vec2(floor(x*2.3),row+7.));c*=mix(.93,.66+.38*t+.24*t2,FADE(5.));c*=mix(1.,.72+.28*smoothstep(0.,.22,fract(w.z/2.45)),FADE(1.6));}
 else if(mat==2){float g=n2(vec2(uv.x*.09,uv.y*1.3))*.6+n2(vec2(uv.x*.5,uv.y*3.))*.4,dirt=f2(uv*.035),peel=smoothstep(.70,.80,g*.75+dirt*.42);c*=mix(1.,.86+.24*dirt,.8);c=mix(c,c*vec3(.50,.46,.41),peel*.55*FADE(4.));c*=1.-.16*FADE(1.)*n2(vec2(uv.x*.4,uv.y*9.));}
 else if(mat==3){float s=f2(vec2(uv.x*.22,uv.y*.02)),b=f2(uv*.03);c*=.84+.22*s+.14*b;spec=.10;}
 else if(mat==4)c=turf(c,w.xy,px);
 else if(mat==5){float a=f2(w.xy*.02),b=n2(w.xy*.5);c*=.74+.46*a;c=mix(c,c*vec3(1.,.86,.70),smoothstep(.4,.7,f2(w.xy*.006+4.))*.6);c*=mix(1.,.80+.36*b,FADE(4.));c*=mix(1.,.8+.4*n2(w.xy*2.7),FADE(.9));if(col.r>col.b+.06){float k=f2(w.xy*.045+11.)*.62+n2(w.xy*.35)*.38;c=mix(c,vec3(.11,.17,.045)*(.7+.7*b),smoothstep(.56,.80,k)*.42);}}
 else if(mat==10){float t=fract(id*.6180339);n=normalize(mix(n,vec3(0,0,1),.72));c*=(.45+.75*bc.y)*(.75+.5*t);thru=.4;}
 else if(mat==6){float a=atan(n.y,n.x)*6.,g=n3(vec3(w.xy*.55,w.z*.07)),k=n3(vec3(w.xy*1.5,w.z*.2));c*=mix(1.,.45+.65*smoothstep(.25,.62,g)+.35*k,FADE(3.));c*=(.85+.3*n3(w*.05))*.50;}
 else if(mat==7){float t=fract(id*.6180339);c*=.72+.62*t;c=mix(c,c*vec3(1.5,1.25,.6),step(.93,fract(id*.377)));thru=.55;}
 else if(mat==11){float g=n2(w.xy*.55),k=n2(w.xy*1.7+5.);c=mix(turf(vec3(.132,.216,.072),w.xy,px),mix(vec3(.34,.17,.075),vec3(.42,.28,.15),k),smoothstep(.46,.74,g*.4+k*.3+.4*f2(w.xy*.035))*.8);c*=.75+.4*n2(w.xy*3.3);}
 else if(mat==8){c*=mix(1.,.72+.5*n2(vec2(uv.x*.25,uv.y*2.5)),FADE(2.));}
 else if(mat==9){float f=.06+.94*pow(1.-max(dot(n,V),0.),5.);spec=f*4.+.25;c*=.6;}
 float hs=quick>.5?.5+.5*n.z:0.,ao=1.;
 float s=dot(n,sun),sv=sunAt(w,n),lit=max(s,0.)*sv;if(thru>0.)lit=lit*.75+(abs(s)*.35+.12)*sv*thru;
 float amb;if(quick>.5)amb=.80*hs+(thru>0.?-.12:0.);else amb=.5*(skyAt(0,w,n,thru)+skyAt(1,w,n,thru));
 vec3 bounce=vec3(.17,.16,.11)*(1.-.45*n.z);
 vec3 r=c*(sunC*lit+skyC*amb+bounce);
 if(spec>0.){vec3 h=normalize(V+sun),q=reflect(-V,n);r+=sunC*sv*pow(max(dot(n,h),0.),60.)*spec*.8+skyC*spec*.20*smoothstep(-.1,.5,q.z);}
 float fog=1.-exp(-L*.0000095*fg);r=mix(r,vec3(.52,.60,.66),fog);
 r=1.-exp(-r*1.5*ex);r=pow(max(r,0.),vec3(1./2.2));o=vec4(mix(r,r*r*(3.-2.*r),.42),mat==12?.68:1.);}`;
const DVS=`#version 300 es
precision highp float;layout(location=0)in vec3 q;uniform vec3 lo,sc,mid,X,Y,S;uniform vec2 r;out vec2 bc;flat out float id;
void main(){vec3 p=lo-mid+q*sc;int v=gl_VertexID%3;bc=vec2(v==1,v==2);id=float((gl_VertexID/3)%997);gl_Position=vec4(dot(p,X)/r.x,dot(p,Y)/r.x,-dot(p,S)/r.y,1);}`;
const DFS=`#version 300 es
precision highp float;in vec2 bc;flat in float id;${NOISE}
void main(){
#ifdef LEAF
if(leafHole(bc,id))discard;
#endif
}`;
const QVS=`#version 300 es
out vec2 p;void main(){p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,1,1);}`;
const SKY=`#version 300 es
precision highp float;in vec2 p;uniform vec3 R,Up,Fw,sun;uniform vec4 K;uniform float hz,ex;uniform vec3 eye,sunC,skyC;out vec4 o;${NOISE}
void main(){vec3 d=normalize(Fw+(p.x-K.x)/K.z*R+(p.y-K.y)/K.w*Up);vec3 s=mix(vec3(.86,.89,.89),vec3(.45,.63,.82),pow(clamp(d.z*1.5,0.,1.),.7));
 if(d.z>0.){vec2 q=d.xy/(d.z+.18);float c=smoothstep(.50,.78,f2(q*1.7)+.12*n2(q*9.))*smoothstep(0.,.22,d.z);s=mix(s,vec3(.97,.97,.96),c*.6);}
 s=mix(s,vec3(.95,.96,.955)-.10*clamp(d.z,0.,1.),hz*.85);float a=max(dot(d,sun),0.)*(1.-hz);s+=vec3(1,.85,.6)*(pow(a,8.)*.10+pow(a,300.)*.4);
 /* past the edge of the model the land is plain grass that fades into the haze */
 vec3 e=mix(vec3(.86,.89,.89),vec3(.95,.96,.955),hz*.85);float t=(-22.-eye.z)/min(d.z,-1e-5);vec2 w=eye.xy+d.xy*t;float px=length(fwidth(w));
 if(d.z<0.){vec3 r=turf(vec3(.155,.20,.072),w,px)*(sunC*max(sun.z,0.)+skyC+vec3(.17,.16,.11)*.55);r=mix(r,vec3(.52,.60,.66),1.-exp(-t*.0000095*fg));r=1.-exp(-r*1.5*ex);r=pow(max(r,0.),vec3(1./2.2));r=mix(r,r*r*(3.-2.*r),.42);
  s=mix(r,e,smoothstep(3000.,26000.,length(w-vec2(-300,0))));}
 o=vec4(s,1);}`;
const MIX=`#version 300 es
precision highp float;in vec2 p;uniform sampler2D t;uniform vec2 k;out vec4 o;void main(){o=vec4(texelFetch(t,ivec2(gl_FragCoord.xy),0).rgb*k.x,k.y);}`;

/* Grows short grass on the lawn triangles near the house. Adds one more body to D. */
/* The model weaves the porch screens from coarse threads. Here they become plain sheets
   that let about half the light through, as real screen wire does. */
export function screens(D){const b=D.bodies.find(b=>b.title==='Insect screens');if(!b)return null;const v=[],z0=44,z1=118,box=(a,c)=>v.push(...a,z0,...c,z0,...c,z1,...a,z0,...c,z1,...a,z1);
 box([1,-70.8],[209,-70.8]);box([244,-70.8],[455,-70.8]);box([1.2,-71],[1.2,-1]);box([454.8,-71],[454.8,-1]);
 const lo=[0,-72,43],sc=[456/65535,72/65535,76/65535],q=new Uint16Array(v.length);v.forEach((x,i)=>q[i]=Math.round((x-lo[i%3])/sc[i%3]));const c=D.palette.push([58,60,57])-1;b.off=true;
 D.bodies.push({name:b.name,title:'Screen wire',mat:12,n:v.length/9,lo,sc,leaf:0});return{q,ci:new Uint8Array(v.length/9).fill(c)}}
/* Fills out the trees round the yard: three more small leaf sprays beside each one in the model */
export function fillTrees(D,src,cc,near=1900,more=3){let o=0,seed=11;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,v=[],ci=[];let from=null;
 for(const b of D.bodies){const oak=/^Oak leaves/.test(b.title);if(oak||/^Trees behind/.test(b.title)){if(!oak)from=b;for(let t=o;t<o+b.n;t++){const p=[0,1,2].map(j=>[0,1,2].map(k=>b.lo[k]+src[(t*3+j)*3+k]*b.sc[k])),m=[0,1,2].map(k=>(p[0][k]+p[1][k]+p[2][k])/3);if(Math.hypot(m[0]-MID[0],m[1]-MID[1])>near)continue;
   const l=Math.hypot(...p[0].map((x,k)=>x-p[1][k]));for(let n=0;n<(oak?1:more);n++){const a=R()*6.283,c=Math.cos(a),s=Math.sin(a),g=.85+R()*.3,h=[0,1,2].map(k=>(R()-.5)*l*(k===2?1.5:2.2)),f=R()<.5?-1:1;for(const q of p){const x=(q[0]-m[0])*g,y=(q[1]-m[1])*g,z=(q[2]-m[2])*g*f;v.push(m[0]+h[0]+c*x-s*y,m[1]+h[1]+s*x+c*y,m[2]+h[2]+z)}ci.push(cc[t])}}}o+=b.n}
 if(!from)return null;const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];v.forEach((x,i)=>{const k=i%3;if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x});const sc=hi.map((h,k)=>(h-lo[k])/65535),q=new Uint16Array(v.length);v.forEach((x,i)=>q[i]=Math.round((x-lo[i%3])/sc[i%3]));
 D.bodies.push({name:from.name,title:'Leaf sprays',mat:7,n:ci.length,lo,sc,leaf:1});return{q,ci:Uint8Array.from(ci)}}
export function growGrass(D,src,cc,near=1150){
 let o=0,tr=[],sum=0;for(const b of D.bodies){if(b.mat===4&&/grass/i.test(b.title))for(let t=o;t<o+b.n;t++){const p=[0,1,2].map(v=>[0,1,2].map(k=>b.lo[k]+src[(t*3+v)*3+k]*b.sc[k])),x=(p[0][0]+p[1][0]+p[2][0])/3-228,y=(p[0][1]+p[1][1]+p[2][1])/3-100,d=Math.hypot(x,y);if(d>near)continue;
   const a=[p[1][0]-p[0][0],p[1][1]-p[0][1]],e=[p[2][0]-p[0][0],p[2][1]-p[0][1]],w=Math.abs(a[0]*e[1]-a[1]*e[0])/2*(1.15-d/near);sum+=w;tr.push([sum,p,/dry/i.test(b.title)])}o+=b.n}
 if(!tr.length)return null;let seed=7;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,N=210000,v=new Float32Array(N*9),pal=[[92,118,52],[112,134,62],[136,146,78],[168,158,104]].map(c=>D.palette.push(c)-1),ci=new Uint8Array(N);
 let cx=0,cy=0,cz=0,dry=false;for(let i=0;i<N;i++){if(i%6===0){const r=R()*sum;let a=0,z=tr.length-1;while(a<z){const m=(a+z)>>1;tr[m][0]<r?a=m+1:z=m}const p=tr[a][1];let u=R(),q=R();if(u+q>1){u=1-u;q=1-q}[cx,cy,cz]=[0,1,2].map(k=>p[0][k]+(p[1][k]-p[0][k])*u+(p[2][k]-p[0][k])*q);dry=tr[a][2]}
  const a=R()*6.283,h=1.6+R()*R()*4.2,w=.22+R()*.2,x=cx+(R()-.5)*5,y=cy+(R()-.5)*5,l=h*(.15+R()*.55),b=R()*6.283;v.set([x-Math.cos(a)*w,y-Math.sin(a)*w,cz-.3,x+Math.cos(a)*w,y+Math.sin(a)*w,cz-.3,x+Math.cos(b)*l,y+Math.sin(b)*l,cz+h],i*9);ci[i]=pal[R()<(dry?.75:.13)?3:Math.floor(R()*3)]}
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<v.length;i++){const k=i%3;if(v[i]<lo[k])lo[k]=v[i];if(v[i]>hi[k])hi[k]=v[i]}const sc=hi.map((h,k)=>(h-lo[k])/65535),q=new Uint16Array(v.length);for(let i=0;i<v.length;i++)q[i]=Math.round((v[i]-lo[i%3])/sc[i%3]);
 D.bodies.push({name:'lawn_blades',title:'Lawn',mat:10,n:N,lo,sc,leaf:1});return{q,ci}}
export function makeView(cv,D){
 const gl=cv.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true});if(!gl)return null;
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
 const make=(a,b)=>{const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,a));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,b));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const x=gl.getActiveUniform(p,i).name;u[x]=gl.getUniformLocation(p,x)}return{p,u}};
 const leafy=s=>s.replace('es\n','es\n#define LEAF\n'),mains=[make(VS,FS),make(VS,leafy(FS))],depths=[make(DVS,DFS),make(DVS,leafy(DFS))],sky=make(QVS,SKY),mixer=make(QVS,MIX),none=gl.createVertexArray();
 const canAdd=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
 const map=(n,unit)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,n,n);
  for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return{f,n,unit}};
 const big=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE)),M=[map(big,1),map(2048,2)],RAD=[NEAR_R,FAR_R,1700],DEEP=9000;
 /* one small shadow map for each sky direction, kept until the parts on show change */
 const SN=1024,skyT=gl.createTexture(),skyF=gl.createFramebuffer();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D_ARRAY,skyT);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.DEPTH_COMPONENT16,SN,SN,SKIES);
 for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);
 let skyKey='',skyDone=new Set();
 let vao=null,acc=null,sun=[-.55,-.6,.58],key='',sunKey='',sunTodo=[],quickDone=false,count=0,fence=null;
 const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const axes=S=>{const X=norm(cross(Math.abs(S[2])>.95?[0,1,0]:[0,0,1],S));return{X,Y:cross(S,X),S}};
 /* true when all 8 corners of a part's box are past the same side of the picture */
 const outside=(sides,at)=>x=>{const m=new Array(sides).fill(true);for(let c=0;c<8;c++){const s=at([0,1,2].map(k=>x.lo[k]+(c>>k&1)*65535*x.sc[k]));for(let i=0;i<sides;i++)if(s[i]<=0)m[i]=false}return m.includes(true)};
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],from=(p,o)=>[p[0]-o[0],p[1]-o[1],p[2]-o[2]];
 /* leaves need their own program: cutting holes makes everything drawn with it slower */
 const bodies=(pair,setup,show,all,out)=>{for(const leafs of[0,1]){const{p,u}=pair[leafs];gl.useProgram(p);setup(u);for(let i=0,o=0;i<D.bodies.length;o+=D.bodies[i++].n*3){const x=D.bodies[i];if(!show[i]||(x.mat===7)!=leafs||(!all&&(x.mat===10||x.mat===12))||x.off||out(x))continue;gl.uniform3fv(u.lo,x.lo);gl.uniform3fv(u.sc,x.sc);if(u.mat)gl.uniform1i(u.mat,x.mat|0);if(u.lk)gl.uniform1f(u.lk,x.lk||3.2);const see=x.mat===12;if(see){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)}gl.drawArrays(gl.TRIANGLES,o,x.n*3);if(see){gl.disable(gl.BLEND);gl.depthMask(true)}}}};
 function cast(f,n,r,ax,show){gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,n,n);gl.disable(gl.SCISSOR_TEST);gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);gl.bindVertexArray(vao);
  bodies(depths,u=>{gl.uniform3fv(u.mid,MID);gl.uniform3fv(u.X,ax.X);gl.uniform3fv(u.Y,ax.Y);gl.uniform3fv(u.S,ax.S);gl.uniform2f(u.r,r,DEEP)},show,false,outside(4,p=>{const d=from(p,MID),x=dot(d,ax.X),y=dot(d,ax.Y);return[x-r,-x-r,y-r,-y-r]}));gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
 const shadow=(i,ax,show)=>cast(M[i].f,M[i].n,RAD[i],ax,show);
 function skyMap(i,show){gl.bindFramebuffer(gl.FRAMEBUFFER,skyF);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,skyT,0,i);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);cast(skyF,SN,RAD[2],axes(skyDir(i)),show);skyDone.add(i)}
 const halton=(i,b)=>{let f=1,r=0;while(i){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};
 function skyDir(i){const z=.04+.96*(i+.5)/SKIES,a=2*Math.PI*i*.618034,r=Math.sqrt(1-z*z);return[r*Math.cos(a),r*Math.sin(a),z]}
 function picture(v,quick,j,skyAx){const w=cv.width,h=cv.height,K=[v.K[0]+2*j[0]/w,v.K[1]+2*j[1]/h,v.K[2],v.K[3]],b=v.b;
  gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.useProgram(sky.p);gl.bindVertexArray(none);gl.uniform3fv(sky.u.R,b.R);gl.uniform3fv(sky.u.Up,b.Up);gl.uniform3fv(sky.u.Fw,b.fw);gl.uniform3fv(sky.u.sun,norm(sun));gl.uniform4fv(sky.u.K,K);gl.uniform1f(sky.u.hz,v.haze||0);
  const A=axes(norm(sun)),low=Math.max(0,1-A.S[2]/.45),z=v.haze||0,q=1.30-.95*z,s2=skyAx.map(i=>axes(skyDir(i))),light=u=>{gl.uniform3f(u.sunC,q*(1-.12*low),q*(.91-.28*low),q*(.77-.40*low));gl.uniform3f(u.skyC,.60+.36*z,.68+.30*z,.78+.22*z);gl.uniform1f(u.ex,v.expo||1);gl.uniform1f(u.dry,v.dry||0);gl.uniform1f(u.fg,v.fog??1)};
  gl.uniform3fv(sky.u.eye,v.eye);light(sky.u);gl.drawArrays(gl.TRIANGLES,0,3);if(!vao)return;
  gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(vao);
  bodies(mains,u=>{gl.uniform3fv(u.eye,v.eye);gl.uniform3fv(u.R,b.R);gl.uniform3fv(u.Up,b.Up);gl.uniform3fv(u.Fw,b.fw);gl.uniform4fv(u.K,K);gl.uniform2fv(u.Z,v.Z);
   gl.uniform1i(u.pal,0);gl.uniform1i(u.m0,1);gl.uniform1i(u.m1,2);gl.uniform1i(u.m2,3);gl.uniform3fv(u.mid,MID);gl.uniform4f(u.rr,RAD[0],RAD[1],RAD[2],DEEP);gl.uniform3fv(u.X0,A.X);gl.uniform3fv(u.Y0,A.Y);gl.uniform3fv(u.S0,A.S);
   gl.uniform3fv(u['X2[0]'],s2.flatMap(a=>a.X));gl.uniform3fv(u['Y2[0]'],s2.flatMap(a=>a.Y));gl.uniform3fv(u['S2[0]'],s2.flatMap(a=>a.S));gl.uniform2fv(u.lay,skyAx);gl.uniform3fv(u.sun,A.S);
   light(u);gl.uniform1f(u.quick,quick?1:0);gl.uniform2f(u.jit,quick?0:(halton(count+1,5)-.5)*.0011,quick?0:(halton(count+1,7)-.5)*.0011)},v.show,true,
   /* the box, with 2 pixels to spare for the tiny shifts */
   outside(5,p=>{const d=from(p,v.eye),z=dot(d,b.fw),x=K[0]*z+K[2]*dot(d,b.R),y=K[1]*z+K[3]*dot(d,b.Up),[bx,by,bw,bh]=v.box;return[(2*(bx-2)/w-1)*z-x,x-(2*(bx+bw+2)/w-1)*z,(2*(by-2)/h-1)*z-y,y-(2*(by+bh+2)/h-1)*z,-z]}))}
 function target(){if(acc&&acc.w===cv.width&&acc.h===cv.height)return;if(acc){gl.deleteTexture(acc.t);gl.deleteTexture(acc.one);gl.deleteFramebuffer(acc.f);gl.deleteFramebuffer(acc.g);gl.deleteRenderbuffer(acc.z)}const w=cv.width,h=cv.height;
  const tex=(fmt,unit)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,fmt,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);return t};
  const t=tex(gl.RGBA16F,4),one=tex(gl.RGBA8,5),f=gl.createFramebuffer(),g=gl.createFramebuffer(),z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,g);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,one,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);acc={t,one,f,g,z,w,h}}
 function copy(unit,k,a,add){gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);add?gl.blendFunc(gl.ONE,gl.ONE):gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(mixer.p);gl.bindVertexArray(none);gl.uniform1i(mixer.u.t,unit);gl.uniform2f(mixer.u.k,k,a);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.BLEND)}
 return{gl,passes:PASSES,
  load(q,c){vao=gl.createVertexArray();gl.bindVertexArray(vao);const put=(l,a)=>{gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.enableVertexAttribArray(l)};put(0,q);gl.vertexAttribPointer(0,3,gl.UNSIGNED_SHORT,false,8,0);put(1,c);gl.vertexAttribIPointer(1,1,gl.UNSIGNED_BYTE,1,0);
   const px=new Uint8Array(1024);D.palette.forEach((p,i)=>px.set([...p,255],i*4));gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,px);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);key=sunKey=skyKey=''},
  /* true once the canvas shows the view last given to draw */
  get current(){return quickDone},
  /* true while the graphics chip still works on the last step */
  busy(){if(fence&&gl.getSyncParameter(fence,gl.SYNC_STATUS)===gl.UNSIGNALED)return true;if(fence)gl.deleteSync(fence);fence=null;return false},
  /* v: eye,b(asis),K,Z,box(scissor px),show[],sun,still. Does one step. Returns true while there is more to do */
  draw(v){const more=step(v);fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();return more}};
 function step(v){sun=v.sun||sun;const s=v.show.map(x=>x?1:0).join(''),sk=sun.join()+s,k=[v.eye,v.b.fw,v.b.R,v.K,v.box,cv.width,cv.height,v.haze,v.expo,v.dry,v.fog,sk].join();
   if(k!==key){key=k;count=0;quickDone=false}
   if(vao&&sk!==sunKey){sunKey=sk;sunTodo=[0,1]}
   if(sunTodo.length){shadow(sunTodo.shift(),axes(norm(sun)),v.show);return true}
   const cut=()=>{gl.enable(gl.SCISSOR_TEST);gl.scissor(...v.box)};
   if(!quickDone){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.clearColor(.09,.25,.29,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);cut();picture(v,true,[0,0],[0,1]);quickDone=true;return !!vao&&canAdd}
   if(count>=PASSES||!canAdd||!vao)return false;if(!v.still)return true;
   const A=[(count*13)%SKIES,(count*13+SKIES/2)%SKIES];if(s!==skyKey){skyKey=s;skyDone.clear()}const need=A.find(i=>!skyDone.has(i));if(need!=null){skyMap(need,v.show);return true}
   target();if(count===0){gl.bindFramebuffer(gl.FRAMEBUFFER,acc.f);gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}
   gl.bindFramebuffer(gl.FRAMEBUFFER,acc.g);cut();gl.clear(gl.DEPTH_BUFFER_BIT);picture(v,false,[halton(count+1,2)-.5,halton(count+1,3)-.5],A);
   gl.bindFramebuffer(gl.FRAMEBUFFER,acc.f);copy(5,1,1,true);count++;
   /* fade from the quick picture to the finished one */
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);copy(4,1/count,count===PASSES?1:count<5?0:.22,false);return count<PASSES}}
