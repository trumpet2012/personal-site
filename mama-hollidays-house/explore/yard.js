/* Draws the farm with three.js. While you move it draws one picture a frame. When you stop,
   it adds up many pictures with slightly different sun and sky directions, for soft light. */
import*as T from'./lib/three.module.js';
import*as G from'./shaders.js';
const HEAD='precision highp float;precision highp int;precision highp sampler2D;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;in vec3 position;\n';
const SUN=new T.Vector3(-.55,-.6,.58).normalize(),PASSES=72,TEX=['plain','wood','brick','tin','bark','soil','thatch','asphalt','shingle','litter'];
/* the outline of each house, to keep grass out: old house, then the 2000 house */
const OLD=[[1,-70,455,240],[190,238,436,508],[186,-118,264,-70]],NEW=[[-200,1,40,263],[26,10,545,531],[530,-2,788,402],[-251,28,-196,245]],FRAME=[[-200,1,40,263],[26,10,545,414],[530,65,788,404]];
/* what a walker cannot pass through: boxes [x0,y0,x1,y1] and round things [x,y,radius], by the stages they stood in.
   Bit 0 is the 1950s-60s, then 1976, 1990, 1995, 1998, January 2000 and since 2000, as in data.json */
const BOXES=[[0b0011111,[-3,-73,458,240]],[0b0011111,[188,238,438,510]],[0b0011111,[132,356,190,432]],[0b0011111,[186,-120,264,-72]],[0b0011110,[-34,118,-6,198]],[0b1100000,[-206,-2,534,268]],[0b1100000,[534,65,792,410]],[0b1100000,[20,268,534,428]],[0b1000000,[276,428,534,542]],[0b1000000,[-6,316,20,368]],[0b1000000,[382,540,446,578]],[0b0010110,[-198,-204,-100,-96]],[0b0001000,[-173,-277,-79,-199]],[0b0010000,[-282,312,-176,404]],[0b0011100,[896,-471,1096,-267]],[0b0010000,[680,-395,778,-289]],[0b0011100,[-157,38,-126,70]],[0b1100000,[980,274,1106,345]],[0b0011100,[-871,-491,-815,-381]],[0b0100000,[90,-203,268,-119]],[0b0100000,[420,-330,560,-232]],
 [127,[82,-598,118,-562],0b0011100],[127,[-308,408,-226,482]],[126,[-1192,406,-742,414]],[127,[-2776,1046,-2476,1056]],[127,[-2776,553,-2770,1055]],[127,[-2482,553,-2476,1055]],[127,[-826,-945,-808,-918]]].map(([m,b,o])=>[o||m,b]);
const ROUND=[[127,-48,-350,52],[126,-1424,-105,76],[127,-3083,366,99],[127,-763,170,8],[0b1000000,-344,555,36],[0b0100000,438,-190,50],[0b0100000,372,-368,42],[0b0100000,590,-262,46]];
/* parts that move: the point they turn about, and the box you click */
const PARTS={swing:{at:[-201,-59.5,79.5],axis:'x',box:[-236,-98,14,-166,-22,84],mask:0b0010110,say:'Push the swing'},swing95:{at:[-87.5,-99.4,79.5],axis:'x',box:[-122,-138,14,-52,-62,84],mask:0b0001000,say:'Push the swing'},mill:{at:null,axis:'x',box:[-160,36,60,-124,72,108],mask:0b0011100,say:'Spin the windmill'},door:{at:[212.5,-70,0],axis:'z',box:[211,-73,44,242,-66,118],mask:0b0011110,say:'Open the screen door'}};
export async function makeYard(canvas,{small=false,progress=()=>{}}={}){
 const MID=new T.Vector3(150,-150,60);
 const r=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});r.autoClear=false;r.outputColorSpace=T.LinearSRGBColorSpace;r.info.autoReset=false;
 const gl=r.getContext(),maxS=Math.min(small?2048:4096,r.capabilities.maxTextureSize);
 /* ---- files ---- */
 let got=0;const count=n=>{got+=n;progress(got)};
 const pull=async u=>{const f=await fetch(u);if(!f.ok)throw Error('A file did not load: '+u);const d=f.body.getReader(),p=[];for(;;){const{done,value}=await d.read();if(done)break;p.push(value);count(value.length)}return new Blob(p)};
 const TS=small?512:1024,shot=async b=>{const m=await createImageBitmap(b),c=new OffscreenCanvas(TS,TS),x=c.getContext('2d',{willReadFrequently:true});x.scale(1,-1);x.drawImage(m,0,-TS,TS,TS);return x.getImageData(0,0,TS,TS).data};
 const stack=async s=>{const a=new Uint8Array(TS*TS*4*TEX.length);await Promise.all(TEX.map(async(n,i)=>a.set(await shot(await pull(`tex/${small?'s/':''}${n}_${s}.jpg`)),i*TS*TS*4)));const t=new T.DataArrayTexture(a,TS,TS,TEX.length);t.format=T.RGBAFormat;t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=small?4:12;t.needsUpdate=true;return t};
 const leaf=async()=>{const t=new T.Texture(await createImageBitmap(await pull('tex/leaves.webp'),{premultiplyAlpha:'none'}));t.flipY=false;t.premultiplyAlpha=false;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t};
 const model=async()=>new Response((await pull('yard.bin')).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const[buf,tA,tN,tL]=await Promise.all([model(),stack('a'),stack('n'),leaf()]);
 const hl=new DataView(buf).getUint32(0,true),M=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,hl))),base=4+hl,cut=(o,n)=>buf.slice(base+o,base+o+n);
 /* ---- shared values ---- */
 const gd=M.ground,Hraw=new Uint16Array(cut(gd.h,gd.size**2*2)),Hf=new Float32Array(Hraw.length);Hraw.forEach((v,i)=>Hf[i]=v/65535);
 const gH=new T.DataTexture(Hf,gd.size,gd.size,T.RedFormat,T.FloatType),pic=(o,n)=>new T.DataTexture(new Uint8Array(cut(o,n*n*4)),n,n,T.RGBAFormat),gM=pic(gd.m,gd.mask),gX=pic(gd.x,gd.mask),gF=pic(gd.far.c,gd.far.size);
 const lf=r.extensions.has('OES_texture_float_linear');gH.minFilter=gH.magFilter=lf?T.LinearFilter:T.NearestFilter;gH.needsUpdate=true;for(const t of[gM,gX,gF]){t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true}
 const depthRT=n=>{const t=new T.WebGLRenderTarget(n,n,{format:T.RedFormat,type:T.UnsignedByteType,depthBuffer:true,minFilter:T.NearestFilter,magFilter:T.NearestFilter});t.depthTexture=new T.DepthTexture(n,n,T.UnsignedIntType);t.depthTexture.compareFunction=T.LessEqualCompare;t.depthTexture.minFilter=t.depthTexture.magFilter=T.LinearFilter;return t};
 const near=depthRT(maxS),far=depthRT(2048),SKT=small?512:1024,sky=depthRT(SKT*4),arr=(n,f)=>Array.from({length:n},f);
 const U={sunDir:{value:SUN.clone()},sunCol:{value:new T.Color(3.35,2.86,2.20)},hazeK:{value:.000032},sunNear:{value:near.depthTexture},sunFar:{value:far.depthTexture},skyMap:{value:sky.depthTexture},sunNearM:{value:new T.Matrix4},sunFarM:{value:new T.Matrix4},skyM:{value:arr(G.SKYN,()=>new T.Matrix4)},skyDir:{value:arr(G.SKYN,()=>new T.Vector3)},skyRad:{value:arr(G.SKYN,()=>new T.Vector3)},jit:{value:new T.Vector2},still:{value:0},phase:{value:0},
  tA:{value:tA},tN:{value:tN},tL:{value:tL},wear:{value:1},eye:{value:new T.Vector3},look:{value:new T.Vector3},gH:{value:gH},gM:{value:gM},gX:{value:gX},gF:{value:gF},fB:{value:new T.Vector3(...gd.far.lo,gd.far.span)},gB:{value:new T.Vector3(gd.lo[0],gd.lo[1],gd.span)},gZ:{value:new T.Vector2(gd.zlo,gd.zspan)},newDrive:{value:0},dug:{value:0},cotton:{value:0},worn:{value:new T.Vector2},cone:{value:0},foot:{value:arr(4,()=>new T.Vector4(9e5,9e5,9e5,9e5))},grow:{value:1}};
 const mat=(v,f,o={},d='',own={})=>new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:{...U,...own},vertexShader:HEAD+v,fragmentShader:d+f,side:T.DoubleSide,...o});
 const FEW='#define TAPS 4\n#define SUNTAPS 3\n';
 const MT={solid:mat(G.SOLID_VS,G.SOLID_FS),glass:mat(G.SOLID_VS,G.SOLID_FS,{},'#define GLASS\n'),ground:mat(G.SOLID_VS,G.GROUND_FS),screen:mat(G.SOLID_VS,G.SCREEN_FS,{transparent:true,depthWrite:false}),spray:mat(G.SPRAY_VS,G.SPRAY_FS,{alphaToCoverage:true},FEW)};
 const DT={solid:mat(G.DEPTH_SOLID_VS,G.DEPTH_FS),spray:mat(G.SPRAY_VS,G.DEPTH_SPRAY_FS)},scene=new T.Scene,shade=new T.Scene,parts=[];scene.matrixWorldAutoUpdate=shade.matrixWorldAutoUpdate=true;
 const add=(g,m,d,mask,o={},info={})=>{const a=new T.Mesh(g,m),out=[a];Object.assign(a,o);scene.add(a);parts.push({m:a,mask,...info});if(d){const b=new T.Mesh(g,d);b.frustumCulled=a.frustumCulled;shade.add(b);parts.push({m:b,mask,shadow:true,...info});out.push(b)}return out},moving={};
 for(const g of M.groups){const n=g.nv,s=new DataView(buf,base+g.v),u16=new Uint16Array(cut(g.v,n*20)),i8=new Int8Array(u16.buffer),pos=new Uint16Array(n*4),kd=new Uint16Array(n*2),nn=new Int8Array(n*4),cc=new Uint8Array(n*4),uv=new Int16Array(n*2);
  for(let i=0;i<n;i++){const a=i*10,b=i*20;pos[i*4]=u16[a];pos[i*4+1]=u16[a+1];pos[i*4+2]=u16[a+2];kd[i*2]=u16[a+3];nn[i*4]=i8[b+8];nn[i*4+1]=i8[b+9];nn[i*4+2]=i8[b+10];cc[i*4]=i8[b+12];cc[i*4+1]=i8[b+13];cc[i*4+2]=i8[b+14];cc[i*4+3]=i8[b+15];uv[i*2]=u16[a+8];uv[i*2+1]=u16[a+9]}
  const q=new T.BufferGeometry,k=new T.BufferAttribute(kd,2);k.gpuType=T.IntType;q.setAttribute('position',new T.BufferAttribute(pos,4));q.setAttribute('kind',k);q.setAttribute('nrm',new T.BufferAttribute(nn,4,true));q.setAttribute('tint',new T.BufferAttribute(cc,4,true));q.setAttribute('at',new T.BufferAttribute(uv,2));q.setIndex(new T.BufferAttribute(new Uint32Array(cut(g.i,g.ni*4)),1));
  /* the corners are stored as 0 to 65535 in each direction, so the size on the farm comes from the scale */
  const big=Math.max(...g.sc);q.boundingSphere=new T.Sphere(new T.Vector3(32768,32768,32768),Math.hypot(...g.sc)*32768/big);
  const ms=add(q,MT[g.kind],g.kind==='screen'?null:DT.solid,g.mask,{renderOrder:g.kind==='screen'?5:g.kind==='ground'?2:1,frustumCulled:!g.move});
  if(g.move){const p=PARTS[g.move];p.at||=g.lo.map((v,k)=>v+g.sc[k]*32768);for(const m of ms){m.matrixAutoUpdate=false;m.userData.home=new T.Matrix4().makeScale(...g.sc).setPosition(...g.lo);m.matrix.copy(m.userData.home);(moving[g.move]||=[]).push(m)}}
  else for(const m of ms){m.position.set(...g.lo);m.scale.set(...g.sc)}}
 /* the land past the farm, out to the skyline */
 {const[x,y]=gd.far.lo,w=gd.far.span,g=new T.PlaneGeometry(w,w,24,24),n=g.attributes.position.count,k=new T.BufferAttribute(new Uint16Array(n*2).fill(6),2);k.gpuType=T.IntType;g.translate(x+w/2,y+w/2,-27);g.setAttribute('kind',k);g.setAttribute('nrm',new T.BufferAttribute(Int8Array.from({length:n*4},(_,i)=>i%4===2?127:0),4,true));g.setAttribute('tint',new T.BufferAttribute(new Uint8Array(n*4).fill(120),4,true));g.setAttribute('at',new T.BufferAttribute(new Int16Array(n*2),2));add(g,MT.ground,null,127,{renderOrder:2.5,frustumCulled:false})}
 /* leaf sprays: a bent card of two quads */
 const card=[],ci=[];for(let j=0;j<=1;j++)for(let i=0;i<=2;i++)card.push(i/2-.5,j,0);for(let i=0;i<2;i++)ci.push(i,i+1,i+4,i,i+4,i+3);
 for(const l of M.leaves){const b=new T.InstancedInterleavedBuffer(new Float32Array(cut(l.at,l.n*24)),6),i8=new Int8Array(b.array.buffer),u8=new Uint8Array(b.array.buffer),N=new Int8Array(l.n*4),C=new Uint8Array(l.n*4);for(let i=0;i<l.n;i++)for(let k=0;k<4;k++){N[i*4+k]=i8[i*24+16+k];C[i*4+k]=u8[i*24+20+k]}
  const g=new T.InstancedBufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(card,3));g.setIndex(ci);g.setAttribute('at',new T.InterleavedBufferAttribute(b,4,0));g.setAttribute('nr',new T.InstancedBufferAttribute(N,4));g.setAttribute('tint',new T.InstancedBufferAttribute(C,4,true));g.instanceCount=l.n;g.boundingSphere=new T.Sphere(new T.Vector3(...l.mid),l.rad);
  /* far squares draw fewer sprays, each one bigger */
  const size=function(){U.grow.value=this.userData.grow;this.geometry.instanceCount=this.userData.count;this.material.uniformsNeedUpdate=true};for(const m of add(g,MT.spray,l.far?null:DT.spray,l.mask,{renderOrder:3},{leaf:l}))m.onBeforeRender=size}
 /* two rings of grass clumps */
 const blades=(n,plain)=>{const p=[],x=[];for(let k=0;k<n;k++){const b=p.length/3;if(plain){p.push(-1,0,k,1,0,k,0,1,k);x.push(b,b+1,b+2)}else{p.push(-1,0,k,1,0,k,-.72,.55,k,.72,.55,k,0,1,k);x.push(b,b+1,b+3,b,b+3,b+2,b+2,b+3,b+4)}}return[p,x]};
 let sd=9;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;
 for(const[size,n,big,per]of small?[[420,14000,1,5],[1500,16000,3,4]]:[[560,42000,1,7],[2000,62000,2.4,6]]){const g=new T.InstancedBufferGeometry,[p,x]=blades(per,big>1),s=new Float32Array(n*4),q=new Float32Array(n*2);for(let i=0;i<n;i++){s.set([R(),R(),R(),R()],i*4);q.set([R(),R()],i*2)}g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(x);g.setAttribute('seed',new T.InstancedBufferAttribute(s,4));g.setAttribute('root',new T.InstancedBufferAttribute(q,2));g.instanceCount=n;add(g,mat(G.GRASS_VS,G.GRASS_FS,{},FEW,{patchS:{value:size},big:{value:big}}),null,127,{frustumCulled:false,renderOrder:4})}
 /* the crop across the road: plants 14 apart in rows 36 apart */
 for(const[size,dx,dy,big,per]of small?[[1008,21,36,1.25,14],[3024,36,72,2.4,6]]:[[1008,12,36,1,26],[3600,30,72,2,10]]){const g=new T.InstancedBufferGeometry,p=[],x=[],q=[],v=[];for(let k=0;k<per;k++){const b=p.length/3;p.push(-1,0,k,1,0,k,-1,1,k,1,1,k);x.push(b,b+1,b+3,b,b+3,b+2)}for(let i=0;i<size/dx;i++)for(let j=0;j<size/dy;j++){q.push((i+R()*.5)*dx,j*dy+R()*4);v.push(R(),R(),R(),R())}g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(x);g.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(v),4));g.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(q),2));g.instanceCount=v.length/4;add(g,mat(G.CROP_VS,G.CROP_FS,{},FEW,{patchS:{value:size},big:{value:big}}),null,127,{frustumCulled:false,renderOrder:4},{crop:true})}
 /* ---- full picture passes ---- */
 const tri=new T.BufferGeometry;tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));const flat=new T.OrthographicCamera,full=(f,u)=>{const s=new T.Scene,m=new T.Mesh(tri,new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:u,vertexShader:HEAD+G.FULL_VS,fragmentShader:f,depthTest:false,depthWrite:false}));m.frustumCulled=false;s.add(m);return{s,u}};
 const back=full(G.SKY_FS,{...U,invPV:{value:new T.Matrix4}}),mixer=full(G.MIX_FS,{now:{value:null},old:{value:null},k:{value:1}}),meter=full(G.METER_FS,{img:{value:null},part:{value:1}}),show=full(G.SHOW_FS,{img:{value:null},was:{value:null},fade:{value:1},expo:{value:1.22},part:{value:1},wasPart:{value:1}});
 const color=(s=0)=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:s,depthBuffer:s>0,minFilter:T.LinearFilter,magFilter:T.LinearFilter}),hot=color(4);let acc=color(),alt=color(),was=color();
 /* the eye gets used to shade: measure the picture a few times a second and ease the brightness */
 const mRT=new T.WebGLRenderTarget(24,24,{depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter}),mBuf=new Uint8Array(24*24*4),BASE=1.22;let goal=BASE,mAt=-1e9,shownAt=0;
 function measure(now){if(now-mAt<220)return;mAt=now;meter.u.img.value=acc.texture;meter.u.part.value=part;r.setRenderTarget(mRT);r.render(meter.s,flat);r.readRenderTargetPixels(mRT,0,0,24,24,mBuf);let a=0,b=0;for(let i=0;i<mBuf.length;i+=4){a+=(mBuf[i]/255*12-9)*mBuf[i+1];b+=mBuf[i+1]}goal=BASE*Math.min(2.1,Math.max(.82,2**((-2.35-a/b)*.6)))}
 const cam=new T.PerspectiveCamera(56,1,3,60000);cam.up.set(0,0,1);
 /* ---- light ---- */
 const BIAS=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),lamp=(rad,deep)=>new T.OrthographicCamera(-rad,rad,rad,-rad,1,deep*2),lNear=lamp(820,3000),lFar=lamp(5200,13000),lSky=lamp(1500,6000);
 function cast(rt,c,dir,deep,out,tile){c.up.set(Math.abs(dir.z)>.95?1:0,0,Math.abs(dir.z)>.95?0:1);c.position.copy(MID).addScaledVector(dir,deep);c.lookAt(MID);c.updateMatrixWorld();c.updateProjectionMatrix();out.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  for(const p of parts)if(p.shadow)p.m.visible=!!(p.mask>>era&1);
  if(tile!=null){rt.viewport.set(tile%4*SKT,(tile>>2)*SKT,SKT,SKT);rt.scissor.copy(rt.viewport);rt.scissorTest=true}r.setRenderTarget(rt);r.clear(true,true,false);r.render(shade,c)}
 const hal=(i,b)=>{let f=1,q=0;while(i){f/=b;q+=f*(i%b);i=Math.floor(i/b)}return q};
 function skyDirAt(i,j){const n=G.SKYN,z=.05+.95*(i+hal(j+1,2))/n,a=2*Math.PI*(i*.618034+hal(j+1,3)*.618),q=Math.sqrt(1-z*z);return new T.Vector3(q*Math.cos(a),q*Math.sin(a),z)}
 function castSky(i,j){const d=skyDirAt(i,j),z=Math.max(d.z,0)**.6,g=Math.max(0,d.dot(SUN));U.skyDir.value[i].copy(d);U.skyRad.value[i].set(.92+(.36-.92)*z+.34*g**6,.96+(.53-.96)*z+.27*g**6,1+(.80-1)*z+.17*g**6).multiplyScalar(1.12);cast(sky,lSky,d,6000,U.skyM.value[i],i)}
 function castSun(j){const d=SUN.clone();if(j){const a=6.283*hal(j,3),q=.0105*Math.sqrt(hal(j,2)),x=new T.Vector3(0,0,1).cross(SUN).normalize(),y=SUN.clone().cross(x);d.addScaledVector(x,Math.cos(a)*q).addScaledVector(y,Math.sin(a)*q).normalize()}cast(near,lNear,d,3000,U.sunNearM.value);if(!j)cast(far,lFar,d,13000,U.sunFarM.value)}
 /* the shadow maps cover the land round the viewer. After a long enough walk they are drawn again, one or two a picture */
 let stale=[];
 function follow(p){const up=Math.max(0,p.eye[2]-400),k=p.pit<-.1?Math.min(6000,up/Math.tan(-p.pit)):260,x=p.eye[0]-Math.sin(p.yaw)*k,y=p.eye[1]+Math.cos(p.yaw)*k,d=Math.hypot(x-MID.x,y-MID.y);if(d<(stale.length?700:300))return;MID.set(x,y,60);if(d>1500)fresh=true;else stale=[-1,...Array(G.SKYN).keys()]}
 const renew=k=>{while(k-->0&&stale.length){const i=stale.shift();if(i<0)castSun(0);else castSky(i,0)}};
 /* ---- years ---- */
 let era=4,n=0,fresh=true,snap=true,fadeT=-1e9;const WEAR=[.35,.5,.75,.8,1,1,.12];
 function setEra(i,soft){for(const k in push)delete push[k];for(const k in PARTS)turn(k,0);if(soft&&n>0){view(was,part);show.u.wasPart.value=part;r.setRenderTarget(was);mixer.u.now.value=acc.texture;mixer.u.old.value=acc.texture;mixer.u.k.value=1;r.render(mixer.s,flat);fadeT=performance.now()}era=i;U.wear.value=WEAR[i];U.newDrive.value=i>4?1:0;U.dug.value=i===5?1:0;U.cotton.value=i===3?1:0;U.worn.value.set(i===1?1:0,i===0?1:0);const f=i<5?OLD:i===5?FRAME:NEW;U.foot.value.forEach((v,k)=>f[k]?v.set(...f[k]):v.set(9e5,9e5,9e5,9e5));fresh=true;n=0}
 const land=(x,y)=>{const s=gd.size,u=Math.min(s-2,Math.max(0,(x-gd.lo[0])/gd.span*s-.5)),v=Math.min(s-2,Math.max(0,(y-gd.lo[1])/gd.span*s-.5)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,h=(p,q)=>Hf[q*s+p];return((h(i,j)*(1-a)+h(i+1,j)*a)*(1-b)+(h(i,j+1)*(1-a)+h(i+1,j+1)*a)*b)*gd.zspan+gd.zlo};
 const standing=m=>m>>era&1,doorway=()=>era===0?[196,258]:standing(PARTS.door.mask)&&state.door>.6?[216,238]:null,onPorch=(x,y)=>era<5&&x>4&&x<452&&y>-68&&y<0;
 /* the height you stand at: the ground, the front steps or the porch floor */
 const ground=(x,y)=>{const g=land(x,y);if(era>4)return g;if(onPorch(x,y))return 44;if(x>187&&x<263&&y>=-122&&y<=-68)return Math.max(g,15+Math.min(1,(y+122)/44)*29);return g};
 /* keeps a walker out of walls. from is where the step began */
 function clear(x,y,from=[x,y],pad=17){const d=doorway(),lim=(v,a,b)=>Math.min(b,Math.max(a,v));
  if(onPorch(...from)||d&&from[1]>-124&&from[1]<-60&&from[0]>d[0]&&from[0]<d[1]){
   if(d&&x>d[0]&&x<d[1]&&y<-54)return[lim(x,d[0]+3,d[1]-3),y];if(from[1]<-68)return[lim(x,d[0]+3,d[1]-3),y];return[lim(x,14,442),lim(y,-56,-14)]}
  if(d&&from[1]<=-118&&y>-140&&y<-60&&x>d[0]&&x<d[1])return[x,y];
  for(let k=0;k<2;k++){for(const[m,[a,b,c,e]]of BOXES)if(standing(m)&&x>a-pad&&x<c+pad&&y>b-pad&&y<e+pad){const q=[x-a+pad,c+pad-x,y-b+pad,e+pad-y],n=Math.min(...q);if(n===q[0])x=a-pad;else if(n===q[1])x=c+pad;else if(n===q[2])y=b-pad;else y=e+pad}
   for(const[m,a,b,rad]of ROUND)if(standing(m)){const dx=x-a,dy=y-b,q=Math.hypot(dx,dy)||1,l=rad+pad;if(q<l){x=a+dx/q*l;y=b+dy/q*l}}}
  return[lim(x,-3500,2700),lim(y,-3100,3100)]}
 /* the swing, the windmill and the screen door */
 const state={swing:0,swing95:0,mill:0,door:0},push={},Mt=new T.Matrix4,R1=new T.Matrix4;
 function turn(name,a){const p=PARTS[name];if(state[name]===a)return;state[name]=a;R1.makeTranslation(...p.at);R1.multiply(p.axis==='x'?Mt.makeRotationX(a):Mt.makeRotationZ(a));R1.multiply(Mt.makeTranslation(...p.at.map(v=>-v)));for(const m of moving[name]||[]){m.matrix.multiplyMatrices(R1,m.userData.home);m.matrixWorldNeedsUpdate=true}}
 function animate(now){let on=false;for(const k in push){const t=(now-push[k].t)/1000,e=push[k];if(k==='door'){const f=Math.min(1,t/.9),q=f*f*(3-2*f);turn(k,e.from+(e.to-e.from)*q);if(f>=1)delete push[k]}else if(k.startsWith('swing')){turn(k,Math.sin(t*2.35)*.42*Math.exp(-t*.16)*Math.min(1,(14-t)/2));if(t>14){turn(k,0);delete push[k]}}else{const v=Math.min(t,9);turn(k,(e.from+7*(v-v*v/18))%(2*Math.PI));if(t>9)delete push[k]}on=true}return on}
 const use=name=>{const a=state[name];push[name]=name==='door'?{t:performance.now(),from:a,to:push.door?(push.door.to?0:1.75):a>.6?0:1.75}:{t:performance.now(),from:a}};
 /* the moving part under a line of sight, if one is near */
 function hit(eye,d){let best=null,bt=1100;for(const k in PARTS){const p=PARTS[k],b=p.box;if(!standing(p.mask))continue;let a=0,z=bt;for(let i=0;i<3;i++){const u=(b[i]-eye[i])/d[i],v=(b[i+3]-eye[i])/d[i];a=Math.max(a,Math.min(u,v));z=Math.min(z,Math.max(u,v))}if(a<z&&a<bt){bt=a;best=k}}return best&&{name:best,far:bt,say:best==='door'&&state.door>.6?'Close the screen door':PARTS[best].say}}
 /* pictures sent to the graphics chip and not finished yet. Sending more than it can finish makes everything stall */
 const sent=[],busy=max=>{while(sent.length&&gl.clientWaitSync(sent[0],0,0)!==gl.TIMEOUT_EXPIRED)gl.deleteSync(sent.shift());return sent.length>=max};
 let W=4,H=4,last='',part=1;const view=(t,k)=>t.viewport.set(0,0,Math.round(W*k),Math.round(H*k));
 function size(w,h,d){W=Math.max(4,Math.round(w*d));H=Math.max(4,Math.round(h*d));r.setPixelRatio(1);r.setSize(W,H,false);for(const t of[hot,acc,alt,was])t.setSize(W,H);n=0;last=''}
 /* p: eye, yaw, pitch, fov (degrees up and down), and roll and picture centre if a photo needs them */
 function draw(p,moving,now=performance.now()){
  if(busy(moving?2:1))return true;
  const swinging=animate(now);if(swinging){n=0;last='';moving=true}
  const key=[...p.eye,p.yaw,p.pit,p.rol||0,p.fov,W,H,era,p.fallow].join();if(key!==last){last=key;n=0}
  const fading=now-fadeT<900;const adapting=Math.abs(Math.log(show.u.expo.value/goal))>.004;if(n>=PASSES&&!fading&&!adapting)return false;
  if(n<PASSES){
   if(!n||moving){const k=moving?p.quick||1:1;if(k!==part){part=k;n=0}for(const t of[hot,acc,alt])view(t,part)}
   if(!n){follow(p);for(const q of parts)if(q.leaf){const l=q.leaf,d=Math.max(0,Math.hypot(p.eye[0]-l.mid[0],p.eye[1]-l.mid[1],p.eye[2]-l.mid[2])-l.rad)*Math.tan(p.fov/114.6)*2,k=(small?.6:1)*(q.shadow?.6:.35+.65*part)*(l.far?1:Math.max(.16,Math.min(1,1400/(d+400))));q.m.userData.grow=Math.min(2.1,k**-.42);q.m.userData.count=Math.max(1,Math.ceil(l.n*k))}}
   if(fresh){castSun(0);for(let i=0;i<G.SKYN;i++)castSky(i,0);fresh=false;stale=[]}else if(stale.length)renew(moving?2:17);else if(swinging)castSun(1);
   else if(n>0&&!moving){castSun(n);const s=n%G.SKYN;castSky(s,n);const s2=(n*7+5)%G.SKYN;if(!small)castSky(s2,n+31)}
   const c=Math.cos(p.pit);cam.position.set(...p.eye);const f=new T.Vector3(-Math.sin(p.yaw)*c,Math.cos(p.yaw)*c,Math.sin(p.pit)),x=new T.Vector3(Math.cos(p.yaw),Math.sin(p.yaw),0),y=x.clone().cross(f),a=Math.cos(p.rol||0),b=Math.sin(p.rol||0),X=x.clone().multiplyScalar(a).addScaledVector(y,b),Y=x.clone().multiplyScalar(-b).addScaledVector(y,a);
   cam.matrixAutoUpdate=false;cam.matrix.makeBasis(X,Y,f.clone().negate()).setPosition(cam.position);cam.matrixWorldNeedsUpdate=true;cam.near=Math.max(3,p.near||0,(p.eye[2]-300)*.05);cam.fov=p.fov;cam.aspect=W/H;const jx=n?hal(n,2)-.5:0,jy=n?hal(n,3)-.5:0;cam.setViewOffset(W,H,jx/part+(p.sx||0)*W,jy/part+(p.sy||0)*H,W,H);cam.updateMatrixWorld(true);
   U.eye.value.copy(cam.position);U.look.value.copy(f);U.cone.value=Math.cos(Math.min(1.5,Math.atan(Math.tan(p.fov/114.6)*Math.hypot(1,W/H))+.06));U.jit.value.set(hal(n+1,5),hal(n+1,7));U.still.value=n>1?1:0;U.phase.value=n*.618034%1;U.hazeK.value=.000032/(1+Math.max(0,p.eye[2]-120)/1300);back.u.invPV.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert();
   for(const q of parts){if(!q.shadow)q.m.visible=!!(q.mask>>era&1)&&!(q.crop&&(p.fallow||p.eye[1]>-200||p.eye[2]>900));}
   r.setRenderTarget(hot);r.clear(true,true,false);r.render(back.s,flat);r.render(scene,cam);
   mixer.u.now.value=hot.texture;mixer.u.old.value=acc.texture;mixer.u.k.value=1/(n+1);r.setRenderTarget(alt);r.render(mixer.s,flat);[acc,alt]=[alt,acc];n++}
  if(n<PASSES)measure(now);{const e=show.u.expo,d=Math.min(.1,(now-shownAt)/1000);shownAt=now;e.value*=(goal/e.value)**(snap?1:1-Math.exp(-d*2.6));if(snap&&n>2)snap=false}
  show.u.img.value=acc.texture;show.u.part.value=part;show.u.was.value=was.texture;show.u.fade.value=fading?(t=>t*t*(3-2*t))(Math.min(1,(now-fadeT)/900)):1;r.setRenderTarget(null);r.render(show.s,flat);sent.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0));gl.flush();return n<PASSES||fading||adapting}
 setEra(4);return{draw,size,setEra,ground,clear,hit,use,get era(){return era},get passes(){return n}}}
