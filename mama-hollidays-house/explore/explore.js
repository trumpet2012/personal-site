import{makeYard}from'./yard.js';
const $=i=>document.getElementById(i),A=$('stage'),coarse=matchMedia('(pointer:coarse)').matches,small=coarse||innerWidth<700,EYE=57,TOTAL=small?25.5e6:36.6e6;
const NOTES=[['About the 1950s–60s','The porch is open, with bare wood steps. A vine climbs by the front door, and whitewashed stones edge the yard.'],['August 1976','A tall TV antenna stands by the west wall, and the roof shows no rust. The 1976 photos show only the back, so the colors in front are a guess.'],['About 1990','The porch is screened, and the steps and rails are dark green. White urns stand on the steps.'],['September 1995','A family gathering on September 3. The swing and the picnic table stand near the porch, and white cotton is open across the road.'],['July 1998','The trim and steps are light blue. Paint is peeling, and rust shows on the porch roof.'],['January 2000','The old house is gone. The walls of Mema’s new house are up, with no roof or brick yet. Roof trusses and lumber wait in the yard.'],['Since 2000','Mema’s brick house stands where the old house was, with a brick ring round the oak.']],SHORT=['1950s–60s','1976','1990','1995','1998','Jan 2000','Since 2000'],ids=['y50','y76','y90','y95','y98','jan00','y00'];
/* name, x, y, which way you look, up or down, and height if you are not standing */
const PLACES=[['Front yard',70,-840,-.17,.055],['Front steps',226,-235,.02,.03],['Under the oak',-210,-520,-.55,.28],['Back yard',90,900,3.05,.03],['Barn',-560,-330,1.02,.02],['Grain bin',-1230,-330,.62,.12],['Cow pasture',-420,1420,.22,-.02],['Far shed',-2250,180,1.02,.05],['Road and mailbox',-640,-1225,.42,.02],['Crop across the road',330,-1640,.12,.0],['From the air',-2500,-2700,-.75,-.36,1500]];
let yard;try{yard=await makeYard($('new'),{small,progress:n=>$('load').style.setProperty('--p',Math.min(100,n/TOTAL*100))})}catch(e){$('load').firstElementChild.textContent=e.message||'The 3D view could not start.';console.error(e);throw e}
const me={x:70,y:-840,yaw:-.17,pit:.055,fov:52,h:EYE};let go=null,tall=EYE,vx=0,vy=0,moved=0,spot=null;const keys=new Set;
if(innerHeight>innerWidth)Object.assign(me,{x:40,y:-1000,fov:66});
function setYear(i,soft=true){$('year').value=i;$('note').children[0].textContent=NOTES[i][0];$('note').children[1].textContent=NOTES[i][1];$('year').setAttribute('aria-valuetext',NOTES[i][0]);[...$('marks').children].forEach((b,k)=>b.setAttribute('aria-pressed',k===i));if(i!==yard.era||!soft)yard.setEra(i,soft);if(me.h<200)[me.x,me.y]=yard.clear(me.x,me.y)}
SHORT.forEach((t,i)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>setYear(i);$('marks').append(b)});$('year').oninput=e=>setYear(+e.target.value);
const hide=()=>{$('hint').style.opacity=0};setTimeout(hide,12000);if(coarse)$('hint').textContent='Drag to look. Tap the ground to walk there. The swing, windmill and screen door move when you tap them.';
/* places, and the spots the family photos were taken from */
PLACES.forEach((p,i)=>{const o=document.createElement('option');o.value=i;o.textContent=p[0];$('place').append(o)});
$('place').onchange=e=>{const p=PLACES[e.target.value];if(!p)return;go=null;vx=vy=0;spot=null;Object.assign(me,{x:p[1],y:p[2],yaw:p[3],pit:p[4],h:p[5]||EYE,fov:innerHeight>innerWidth?66:52});tall=me.h;if(me.h<200)[me.x,me.y]=yard.clear(me.x,me.y);hide();e.target.value='';e.target.blur()};
async function fromHash(){const id=location.hash.slice(1);if(!id)return;const y=ids.indexOf(id);if(y>=0)return setYear(y);try{const s=(await(await fetch('../data.json')).json()).shots.find(s=>s.id===id);if(!s)return;const c=s.cam;setYear(ids.indexOf(s.era));Object.assign(me,{x:c[0],y:c[1],yaw:c[3],pit:c[4],fov:Math.max(14,2*Math.atan(s.h/2/c[6])*57.2958),h:c[2]-yard.ground(c[0],c[1])});tall=me.h;go=null;vx=vy=0;spot={rol:c[5],near:s.near,fallow:id==='photo4488'};if(id==='photo1410'){me.x+=104;me.y+=37}/* a step to the side of a tree */}catch(e){console.error(e)}}
addEventListener('hashchange',fromHash);
const root=document.documentElement;if(!document.fullscreenEnabled)$('full').hidden=true;$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():root.requestFullscreen().catch(()=>{});document.onfullscreenchange=()=>{$('full').textContent=document.fullscreenElement?'Exit full screen':'Full screen'};
const pose=()=>({eye:[me.x,me.y,yard.ground(me.x,me.y)+me.h],yaw:me.yaw,pit:me.pit,fov:me.fov,...spot});
/* looking and walking */
const P=new Map;let drag=0;
const ray=e=>{const b=A.getBoundingClientRect(),t=Math.tan(me.fov/114.6),u=((e.clientX-b.left)/b.width*2-1)*t*b.width/b.height,v=(1-(e.clientY-b.top)/b.height*2)*t,c=Math.cos(me.pit),s=Math.sin(me.pit),sy=Math.sin(me.yaw),cy=Math.cos(me.yaw);return[-sy*c+u*cy+v*sy*s,cy*c+u*sy-v*cy*s,s+v*c].map(v=>v||1e-9)};
const part=e=>me.h>200?null:yard.hit(pose().eye,ray(e));
const zoom=k=>{me.fov=Math.min(75,Math.max(14,me.fov*k))};
A.addEventListener('pointerdown',e=>{A.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===1)drag=0;A.classList.add('held');$('tip').hidden=true});
A.addEventListener('pointermove',e=>{const o=P.get(e.pointerId);if(!o){if(e.pointerType!=='mouse')return;const q=part(e);A.classList.toggle('over',!!q);$('tip').hidden=!q;if(q){$('tip').textContent=q.say;$('tip').style.left=e.clientX+'px';$('tip').style.top=e.clientY+'px'}return}
 const dx=e.clientX-o[0],dy=e.clientY-o[1],h=A.clientHeight;if(P.size===2){const q=[...P].find(([k])=>k!==e.pointerId)[1],a=Math.hypot(o[0]-q[0],o[1]-q[1]),b=Math.hypot(e.clientX-q[0],e.clientY-q[1]);if(b>0)zoom(a/b);drag=99}else{const k=me.fov/57.3/h;me.yaw+=dx*k;me.pit=Math.max(-1.2,Math.min(1.2,me.pit+dy*k))}drag+=Math.abs(dx)+Math.abs(dy);P.set(e.pointerId,[e.clientX,e.clientY])});
function up(e){const was=P.delete(e.pointerId);if(!P.size)A.classList.remove('held');if(!was||drag>7||P.size||e.type==='pointercancel')return;hide();const q=part(e);if(q)return yard.use(q.name);
 const d=ray(e);if(d[2]>-.012)return;const top=pose().eye[2];let z=yard.ground(me.x,me.y);for(let i=0;i<6;i++){const k=(top-z)/-d[2];z=yard.ground(me.x+d[0]*k,me.y+d[1]*k)}const k=Math.min(me.h>200?9000:1500,(top-z)/-d[2]);go=[me.x+d[0]*k,me.y+d[1]*k];tall=EYE}
A.addEventListener('pointerup',up);A.addEventListener('pointercancel',up);A.addEventListener('pointerleave',()=>{$('tip').hidden=true});
A.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0012))},{passive:false});
const WALK={KeyW:[0,1],ArrowUp:[0,1],KeyS:[0,-1],ArrowDown:[0,-1],KeyA:[-1,0],KeyD:[1,0]},TURN={ArrowLeft:1,ArrowRight:-1,KeyQ:1,KeyE:-1};
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'&&e.code.startsWith('Arrow')||e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey||e.altKey)return;if(WALK[e.code]||TURN[e.code]){keys.add(e.code);go=null;hide();e.preventDefault()}});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
const slow={k:1,t:[]};
const fit=()=>{const w=A.clientWidth,h=A.clientHeight,d=Math.min(devicePixelRatio||1,small?1.6:2,Math.sqrt((small?1.3e6:3.6e6)/(w*h)));yard.size(w,h,d)};new ResizeObserver(fit).observe(A);
let prev=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-prev)/1000);prev=now;const before=JSON.stringify(me);
 let ax=0,ay=0,t=0;for(const k of keys){if(WALK[k]){ax+=WALK[k][0];ay+=WALK[k][1]}if(TURN[k])t+=TURN[k]}me.yaw+=t*dt*1.3;const quick=1+Math.max(0,me.h-EYE)/220;
 if(go){const dx=go[0]-me.x,dy=go[1]-me.y,d=Math.hypot(dx,dy);if(d<6)go=null;else{const s=Math.min(1,d/90)*Math.max(230,Math.min(520,d*.45))*quick;vx+=(dx/d*s-vx)*Math.min(1,dt*7);vy+=(dy/d*s-vy)*Math.min(1,dt*7)}}
 if(!go){const l=Math.hypot(ax,ay)||1,s=170*quick,c=Math.cos(me.yaw),q=Math.sin(me.yaw),tx=(ax*c-ay*q)/l*s,ty=(ax*q+ay*c)/l*s,k=Math.min(1,dt*9);vx+=(tx-vx)*k;vy+=(ty-vy)*k}
 if(Math.abs(me.h-tall)>.05)me.h+=(tall-me.h)*Math.min(1,dt*2.2);
 if(Math.hypot(vx,vy)>1.5){const X=me.x+vx*dt,Y=me.y+vy*dt,[x,y]=me.h>200?[Math.min(9000,Math.max(-9000,X)),Math.min(9000,Math.max(-9000,Y))]:yard.clear(X,Y,[me.x,me.y]);if(go&&Math.hypot(x-me.x,y-me.y)<Math.hypot(vx,vy)*dt*.2)go=null;me.x=x;me.y=y}else vx=vy=0;
 const changed=JSON.stringify(me)!==before,moving=changed||now-moved<120;if(changed){moved=now;spot=null}const p=pose();p.quick=slow.k;yard.draw(p,moving,now);
 /* a softer picture while moving, if this computer needs it */
 if(moving){slow.t.push(now);if(slow.t.length>16){const ms=(slow.t.at(-1)-slow.t[0])/16;slow.t=[];if(ms>200);else if(ms>21)slow.k=Math.max(.45,slow.k*Math.max(.7,Math.sqrt(18/ms)));else if(ms<17.4&&slow.k<1)slow.k=Math.min(1,slow.k*1.05)}}else slow.t=[]}
setYear(4,false);await fromHash();fit();requestAnimationFrame(frame);$('load').remove();
