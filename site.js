{
const $=i=>document.getElementById(i), calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), mix=(a,b,t)=>a+(b-a)*t, ease=t=>t*t*(3-2*t);
// Sample restaurants, the same ones shown in the app's demo mode
const SPOTS=[
 {id:'ramen',name:'Kotetsu Ramen Bar',short:'Ramen Bar',info:'Ramen, $$, 0.4 miles away',c:'#2ec4b6'},
 {id:'forno',name:'Forno Rosso Napoletana',short:'Forno Rosso',info:'Neapolitan pizza, $$, 0.9 miles away',c:'#ffb347'},
 {id:'smash',name:'Smashville Burgers',short:'Smashville',info:'Smash burgers, $, 1.9 miles away',c:'#f4d35e'},
 {id:'thai',name:'Baan Thai Kitchen',short:'Baan Thai',info:'Thai, $$, 2.2 miles away',c:'#ff5a36'},
 {id:'olive',name:'Olive & Ember',short:'Olive & Ember',info:'Mediterranean, $$, 2.6 miles away',c:'#e63946'},
 {id:'saffron',name:'Saffron House',short:'Saffron House',info:'Indian, $, 2.8 miles away',c:'#fff6ec'}];
const picks=new Map();
const onWheel=()=>picks.size>1?SPOTS.filter(s=>picks.has(s.id)).map(s=>({...s,w:picks.get(s.id)})):SPOTS.map(s=>({...s,w:picks.get(s.id)||1}));
let scene3=null, spinning=false;

function record(s,kind){
 if(kind==='no')picks.delete(s.id);else picks.set(s.id,kind==='super'?2:1);
 const n=picks.size;
 $('tally').textContent=kind==='no'?`${s.name} is gone. ${n} on your wheel.`:kind==='super'?`${s.name} gets a double slice.`:n===1?`${s.name} is in. Like one more to build your wheel.`:`${s.name} is in. ${n} on your wheel.`;
 $('odds').textContent=n>1?`Your ${n} picks are on it. Super Likes get a bigger slice.`:'Super Likes get a bigger slice.';
}
function choose(){const l=onWheel();let r=Math.random()*l.reduce((a,s)=>a+s.w,0);for(const s of l)if((r-=s.w)<0)return s;return l[0]}
function reveal(s){spinning=false;$('go').disabled=$('again').disabled=false;$('who').textContent=s.name;$('what').textContent=s.info;$('spin').classList.add('done');$('who').focus({preventScroll:true})}
function spin(){if(spinning)return;spinning=true;$('go').disabled=$('again').disabled=true;$('spin').classList.remove('done');const s=choose();if(scene3)scene3.spin(s,()=>reveal(s));else reveal(s)}
$('go').onclick=$('again').onclick=spin;
let flat=0;
for(const k of['no','super','yes'])$(k).onclick=()=>{if(scene3)scene3.fling(k);else record(SPOTS[flat++%SPOTS.length],k)};

// ---------- 3D world ----------
async function build(){
 const T=THREE, cv=$('gl'), R=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
 R.setPixelRatio(Math.min(devicePixelRatio,innerWidth<700?2:1.75));
 const S=new T.Scene(), cam=new T.PerspectiveCamera(35,1,.1,80);cam.position.z=12;
 // fetch first, so textures stay readable inside a sandboxed frame
 const load=async n=>{const b=await(await fetch(`a/${n}.webp`)).blob(),i=await createImageBitmap(b,{imageOrientation:'flipY'}),t=new T.Texture(i);t.flipY=false;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8;t.needsUpdate=true;t.bmp=b;return t};
 const names=SPOTS.map(s=>s.id), [cards,raws,foods]=await Promise.all([names.map(n=>'card-'+n),names.map(n=>'raw-'+n),[...names,'daybreak'].map(n=>'food-'+n)].map(l=>Promise.all(l.map(load))));
 const photos=await Promise.all(foods.map(t=>createImageBitmap(t.bmp)));
 // studio light for reflections
 const env=new T.Scene();env.background=new T.Color('#c8502c');
 for(const[x,y,z,w,h,c,p]of[[0,9,3,12,3,'#fff',9],[-9,2,4,2,9,'#fff',7],[9,0,5,2,8,'#ffd9a0',6],[0,-8,3,12,3,'#7a1c0c',1],[3,3,10,3,2,'#fff',5]]){const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(p),side:2}));m.position.set(x,y,z);m.lookAt(0,0,0);env.add(m)}
 S.environment=new T.PMREMGenerator(R).fromScene(env,.03).texture;
 const sun=new T.DirectionalLight('#fff',1.6);sun.position.set(-4,6,8);S.add(sun,new T.AmbientLight('#fff',.5));

 // one shader for every picture: rounded corners, bend, burn-away, tint for the back
 const pic=(tex,w,h,r,o={})=>new T.ShaderMaterial({transparent:true,side:o.side??0,uniforms:{m:{value:tex},s:{value:new T.Vector2(w,h)},r:{value:r},a:{value:1},burn:{value:0},bend:{value:0},stamp:{value:0},lift:{value:0}},
  vertexShader:`varying vec2 v;uniform float bend,lift;void main(){v=uv;vec3 p=position;p.z-=bend*p.x*p.x+lift*p.y*p.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying vec2 v;uniform sampler2D m;uniform vec2 s;uniform float r,a,burn,stamp;
  float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){vec2 q=abs((v-.5)*s)-s*.5+r;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;float e=1.-smoothstep(-fwidth(d),fwidth(d)*.4,d);
  vec4 c=texture2D(m,gl_FrontFacing?v:vec2(1.-v.x,v.y));c.rgb/=max(c.a,.01);
  if(!gl_FrontFacing)c.rgb*=.62;
  c.rgb=mix(c.rgb,stamp>0.?vec3(.13,.77,.37):vec3(.94,.27,.27),abs(stamp)*.38);
  float k=n(v*vec2(9.,13.))*.65+n(v*31.)*.35,b=burn*1.25-.12;if(burn>0.){if(k<b)discard;c.rgb=mix(vec3(1.,.85,.35),c.rgb,smoothstep(b,b+.1,k));}
  float o=e*a;if(o<.01)discard;gl_FragColor=vec4(c.rgb,o);}`});

 // phone
 const rr=(w,h,r)=>{const s=new T.Shape(),x=w/2,y=h/2;s.moveTo(0,-y);s.lineTo(x-r,-y);s.absarc(x-r,-y+r,r,-Math.PI/2,0);s.lineTo(x,y-r);s.absarc(x-r,y-r,r,0,Math.PI/2);s.lineTo(-x+r,y);s.absarc(-x+r,y-r,r,Math.PI/2,Math.PI);s.lineTo(-x,-y+r);s.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5);return s};
 const phone=new T.Group(), PW=2.06, PH=PW*1434/660;
 const shell=new T.Mesh(new T.ExtrudeGeometry(rr(PW+.08,PH+.08,.34),{depth:.13,bevelSize:.045,bevelThickness:.045,bevelSegments:6,curveSegments:24}),new T.MeshStandardMaterial({color:'#6d5a52',metalness:1,roughness:.22}));shell.position.z=-.18;
 const glass=new T.Mesh(new T.ShapeGeometry(rr(PW+.08,PH+.08,.34),24),new T.MeshBasicMaterial({color:'#0d0706'}));glass.position.z=.002;
 const scr=new T.Mesh(new T.PlaneGeometry(PW,PH),pic(raws[0],PW,PH,.3));scr.position.z=.008;
 phone.add(shell,glass,scr);
 for(const[x,y,h]of[[1,.75,.62],[-1,1.05,.36],[-1,.55,.36]]){const b=new T.Mesh(new T.BoxGeometry(.05,h,.07),shell.material);b.position.set(x*(PW/2+.09),y,-.11);phone.add(b)}
 S.add(phone);

 // card deck that floats out of the phone screen
 const CW=PW*668/722, CH=CW*815/560, home=PH*.017;
 const deck=SPOTS.map((s,i)=>{const m=new T.Mesh(new T.PlaneGeometry(CW,CH,16,16),pic(cards[i],CW,CH,.115));m.spot=s;m.idx=i;m.x=m.y=0;m.slot=i;phone.add(m);return m});
 let order=[...deck], grab=null;const flying=[];

 // roulette wheel
 const wheel=new T.Group(), disc=new T.Group(), WR=3.2, face=document.createElement('canvas');face.width=face.height=innerWidth<700?1024:2048;
 const ftx=new T.CanvasTexture(face);ftx.colorSpace=T.SRGBColorSpace;ftx.anisotropy=8;
 let slices=[];
 function paint(){
  const g=face.getContext('2d'),N=face.width,q=N/2;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,N,N);g.translate(q,q);
  const l=onWheel(),tot=l.reduce((a,s)=>a+s.w,0);let a=-Math.PI/2;slices=[];
  for(const s of l){const d=s.w/tot*Math.PI*2,p=photos[SPOTS.findIndex(o=>o.id===s.id)],mid=a+d/2;
   g.save();g.beginPath();g.moveTo(0,0);g.arc(0,0,q,a,a+d);g.closePath();g.clip();g.fillStyle=s.c;g.fillRect(-q,-q,N,N);
   const parts=Math.ceil(d/1.1),e=d/parts;for(let n=0;n<parts;n++){const b=a+n*e;g.save();g.beginPath();g.arc(0,0,q,b,b+e+.004);g.arc(0,0,q*.66,b+e+.004,b,true);g.closePath();g.clip();g.rotate(b+e/2+Math.PI/2);
    const w=2*q*Math.sin(e/2)*1.04,k=Math.max(w/p.width,q*.44/p.height);g.drawImage(p,-p.width*k/2,-q*.82-p.height*k/2,p.width*k,p.height*k);g.restore()}
   g.rotate(mid);g.fillStyle='#2a0b05';let f=q*.085;g.font=`800 ${f}px Unbounded,sans-serif`;const m=g.measureText(s.short).width;if(m>q*.4){f*=q*.4/m;g.font=`800 ${f}px Unbounded,sans-serif`}g.textAlign='right';g.textBaseline='middle';g.fillText(s.short,q*.63,0);g.restore();
   g.save();g.rotate(a);g.fillStyle='#fff6ec';g.fillRect(0,-N*.003,q,N*.006);g.restore();slices.push({id:s.id,from:a+Math.PI/2,size:d});a+=d}
  g.lineWidth=N*.006;g.strokeStyle='#fff6ec';g.beginPath();g.arc(0,0,q*.66,0,7);g.stroke();ftx.needsUpdate=true}
 const plate=new T.Mesh(new T.CircleGeometry(WR,96),new T.MeshPhysicalMaterial({map:ftx,roughness:.6,clearcoat:.35,clearcoatRoughness:.15,envMapIntensity:.3}));plate.position.z=.16;
 const dark=new T.MeshPhysicalMaterial({color:'#48180e',metalness:.55,roughness:.2,clearcoat:1}), chrome=new T.MeshStandardMaterial({color:'#ffe9d2',metalness:1,roughness:.12});
 const back=new T.Mesh(new T.CylinderGeometry(WR+.1,WR+.1,.3,96),dark);back.rotation.x=Math.PI/2;
 const rim=new T.Mesh(new T.TorusGeometry(WR+.13,.21,24,140),dark), lip=new T.Mesh(new T.TorusGeometry(WR-.03,.035,12,140),chrome);lip.position.z=.19;
 disc.add(back,plate,rim,lip);
 const NB=36, bulbs=new T.InstancedMesh(new T.SphereGeometry(.07,14,10),new T.MeshBasicMaterial({color:'#fff'}),NB), M=new T.Matrix4(), C=new T.Color();
 for(let i=0;i<NB;i++){const a=i/NB*Math.PI*2;bulbs.setMatrixAt(i,M.makeTranslation(Math.cos(a)*(WR+.13),Math.sin(a)*(WR+.13),.2));bulbs.setColorAt(i,C.set('#fff6ec'))}
 const hub=new T.Mesh(new T.SphereGeometry(.62,48,24,0,Math.PI*2,0,Math.PI/2),new T.MeshPhysicalMaterial({color:'#ff5a36',roughness:.18,clearcoat:1}));hub.rotation.x=Math.PI/2;hub.scale.y=.5;hub.position.z=.17;
 const hring=new T.Mesh(new T.TorusGeometry(.62,.07,16,64),chrome);hring.position.z=.2;
 const tip=new T.Shape();tip.moveTo(-.34,.32);tip.lineTo(.34,.32);tip.lineTo(0,-.4);tip.closePath();
 const ptr=new T.Mesh(new T.ExtrudeGeometry(tip,{depth:.14,bevelSize:.05,bevelThickness:.05,bevelSegments:4}),chrome);ptr.position.set(0,WR+.12,.32);
 wheel.add(disc,bulbs,hub,hring,ptr);S.add(wheel);
 await Promise.race([document.fonts.load('800 40px Unbounded'),new Promise(r=>setTimeout(r,2500))]).catch(()=>{});paint();

 // food photos in orbit
 const ring=new T.Group(), belt=new T.Group(), RR=3.55, NR=12;
 for(let i=0;i<NR;i++){const w=.92,h=1.23,m=new T.Mesh(new T.PlaneGeometry(w,h,12,1),pic(foods[i%7],w,h,.14,{side:2}));const a=i/NR*Math.PI*2;m.position.set(Math.sin(a)*RR,Math.sin(i*2.4)*.14,Math.cos(a)*RR);m.rotation.y=a;m.material.uniforms.bend.value=.15;belt.add(m)}
 ring.add(belt);S.add(ring);

 // confetti
 const NC=170, conf=new T.InstancedMesh(new T.PlaneGeometry(.13,.2),new T.MeshBasicMaterial({side:2}),NC), bits=[], D=new T.Object3D();conf.visible=false;conf.frustumCulled=false;S.add(conf);
 for(let i=0;i<NC;i++)conf.setColorAt(i,C.set(['#ff5a36','#ffb347','#2ec4b6','#fff6ec','#e63946'][i%5]));
 function burst(){if(calm)return;bits.length=0;for(let i=0;i<NC;i++){const a=Math.random()*6.28,v=2+Math.random()*6;bits.push({x:wheel.position.x,y:wheel.position.y,z:1.5,vx:Math.cos(a)*v,vy:Math.sin(a)*v+3,vz:Math.random()*4,r:Math.random()*6,q:4+Math.random()*8})}conf.visible=true}

 // where everything sits in each act
 let W=1,H=1,wide=true,P=[];const VH=2*12*Math.tan(35*Math.PI/360);
 function size(){W=innerWidth;H=cv.clientHeight||innerHeight;R.setSize(W,H,false);cam.aspect=W/H;cam.updateProjectionMatrix();wide=W>900&&W/H>1.1;const vw=VH*W/H;
  const k=wide?clamp(vw/13.4,.72,1.05):clamp(.4+vw*.062,.6,.66), x=wide?vw*.225:0, y=wide?0:W>520?-1.65:-1.35, sw=wide?1:.92;
  // phone x y z rx ry rz scale | wheel x y z rx ry scale | ring x y z scale alpha | deck
  P=[[x,y,1,.06,-.38,.07,k, x,y+.1*k,-2.4,-.05,-.12,k*.98, x,y-1.05*k,.7,k,1, 0],
     [x*(wide?.86:1),wide?-.1:-.95,1,0,-.1,0,k*sw*1.1, x+(wide?2.2:1.1)*k,wide?.9:-.55,-3.6,-.1,-.32,k*(wide?.8:.72), x,y,1,k*2.7,0, 1],
     [x,-9,0,.5,.3,0,k, wide?x*.93:0,wide?-.3:-1.55,.4,-.05,wide?-.16:0,wide?Math.min(k*.88,.88):Math.min(vw/7.9,W>520?.57:.68), x,-4,0,k*2.5,0, 0],
     [x+(wide?.2:0),wide?y-.15:y-.4,1,-.05,.36,-.1,k*1.02, x,wide?y:y-.35,-2.4,0,.14,k*(wide?1.02:.95), x,y-1.05*k,.7,k*1.04,1, 0]]}
 size();addEventListener('resize',()=>{size();dirty=true});
 const acts=['hero','swipe','spin','end'].map($);let dirty=true;
 function where(){const vh=innerHeight;let s=0;for(let i=0;i<4;i++){const r=acts[i].getBoundingClientRect(),hold=r.height-vh;if(r.top<=0){s=i;const n=acts[i+1];if(n&&-r.top>hold){const t=n.getBoundingClientRect().top,from=-r.top-hold;s=i+(i===2?clamp((from-vh)/vh,0,1):clamp(from/(from+Math.max(t,0)||1),0,1))}}}return s}

 // swiping
 const zone=$('zone'), px=()=>VH*.9/H/phone.scale.x;
 zone.onpointerdown=e=>{if(!order.length)return;grab={m:order[0],x:e.clientX,y:e.clientY,t:e.timeStamp};try{zone.setPointerCapture(e.pointerId)}catch{}};
 zone.onpointermove=e=>{if(grab){grab.m.x=(e.clientX-grab.x)*px();grab.m.y=-(e.clientY-grab.y)*px()}};
 zone.onpointerup=e=>{if(!grab)return;const m=grab.m,v=m.x/Math.max(60,e.timeStamp-grab.t)*220;grab=null;if(m.y>.95&&m.y>Math.abs(m.x))fling('super');else if(Math.abs(m.x)>.7||Math.abs(v)>1.3)fling(m.x>0?'yes':'no')};
 zone.onpointercancel=()=>{grab=null};
 function fling(kind){const m=order.shift();if(!m)return;order.push(m);grab=null;m.fly={kind,t:0,x:m.x,y:m.y};flying.push(m);record(m.spot,kind);
  scr.material.uniforms.m.value=raws[order[0].idx]}
 const v3=new T.Vector3();

 // spinning
 let rot=0,run=null,pulse=0;
 function spinTo(s,cb){paint();const q=slices.find(o=>o.id===s.id),goal=q.from+q.size*(.2+Math.random()*.6),turns=calm?0:Math.PI*2*6;let end=goal+turns;const base=rot%(Math.PI*2);while(end-base<turns)end+=Math.PI*2;run={a:base,b:end,t:0,t0:performance.now(),d:calm?.01:5.2,cb}}

 let s=where(),last=performance.now(),mx=0,my=0,cx=0,cy=0,time=0;
 addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5},{passive:true});
 function frame(now){requestAnimationFrame(frame);const dt=Math.min(.1,(now-last)/1000);last=now;
  const m=$('more').getBoundingClientRect();if(m.top<=0&&m.bottom>=innerHeight){s=where();return}
  time+=calm?0:dt;s=calm?where():mix(s,where(),1-Math.exp(-dt*9));
  const i=clamp(Math.floor(s),0,2),t=ease(clamp(s-i,0,1)),p=P[i].map((v,j)=>mix(v,P[i+1][j],t));
  cx=mix(cx,calm?0:mx,1-Math.exp(-dt*4));cy=mix(cy,calm?0:my,1-Math.exp(-dt*4));cam.position.set(cx*1.5,-cy*1,12);cam.lookAt(0,0,0);
  $('k1').style.opacity=clamp(1-Math.abs(s-1),0,1);$('k2').style.opacity=s<2?clamp(s-1,0,1):clamp(3-s,0,1);
  phone.position.set(p[0],p[1]+Math.sin(time*1.1)*.06,p[2]);phone.rotation.set(p[3]+cy*.15,p[4]+cx*.35+Math.sin(time*.6)*.05,p[5]);phone.scale.setScalar(p[6]);phone.visible=p[1]>-8;
  if(run){run.t=(now-run.t0)/1000;const q=clamp(run.t/run.d,0,1);rot=mix(run.a,run.b,1-Math.pow(1-q,3.6));const seg=Math.PI*2/NB,ph=(rot%seg)/seg;ptr.rotation.z=(1-q)*.35*ph;if(q===1){const c=run.cb;run=null;ptr.rotation.z=0;pulse=1;burst();c()}}
  else if(s<1.6||s>2.4)rot+=calm?0:dt*.14;
  disc.rotation.z=rot;pulse*=Math.exp(-dt*3);
  wheel.position.set(p[7],p[8],p[9]);wheel.rotation.set(p[10]+cy*.12,p[11]+cx*.25,0);wheel.scale.setScalar(p[12]*(1+pulse*.07));
  for(let b=0;b<NB;b++){const on=run?(b+Math.floor(time*18))%4===0:(b+Math.floor(time*1.6))%2===0;bulbs.setColorAt(b,C.set(on?'#fff6ec':'#ff8a3d'))}bulbs.instanceColor.needsUpdate=true;
  ring.position.set(p[13],p[14],p[15]);ring.scale.setScalar(p[16]);ring.rotation.set(.3+cy*.2,0,-.2);belt.rotation.y=time*.22+s*1.5;ring.visible=p[17]>.02;for(const c of belt.children)c.material.uniforms.a.value=p[17];
  const dk=p[18];deck.forEach(c=>{const u=c.material.uniforms;if(c.fly)return;const n=order.indexOf(c),top=n===0;c.slot=mix(c.slot,n,1-Math.exp(-dt*9));
   if(!(grab&&grab.m===c)){c.x*=Math.exp(-dt*10);c.y*=Math.exp(-dt*10)}
   const z=dk*(.62-c.slot*.24);c.visible=dk>.02&&n<3;c.position.set(c.x,home+c.y+dk*c.slot*.16,.02+z);c.rotation.set(0,c.x*.28,-c.x*.14);c.scale.setScalar(1+dk*(.1-c.slot*.07));u.bend.value=c.x*.05;u.lift.value=0;u.stamp.value=top?clamp(c.x*1.1,-1,1):0;u.a.value=clamp(dk*2.2,0,1)*clamp(2.6-c.slot,0,1);u.burn.value=0;c.renderOrder=10-n});
  for(let j=flying.length;j--;){const c=flying[j],f=c.fly,u=c.material.uniforms;f.t+=dt/(f.kind==='no'?.75:.8);const q=clamp(f.t,0,1);c.renderOrder=20;c.visible=true;
   if(f.kind==='no'){c.position.set(f.x-q*1.5,home+f.y+q*.25,.64+q*.4);c.rotation.z=.12+q*.35;u.burn.value=clamp(q*1.1,.001,1);u.stamp.value=-1+q}
   else{v3.copy(wheel.position);v3.z+=.6;phone.worldToLocal(v3);const e=q*q*(3-2*q),up=Math.sin(q*Math.PI)*(f.kind==='super'?1.5:.7);c.position.set(mix(f.x,v3.x,e),mix(home+f.y,v3.y,e)+up,mix(.64,v3.z,e)+Math.sin(q*Math.PI)*1.2);c.rotation.set(0,q*Math.PI*2,-q*.6);c.scale.setScalar(mix(1.1,.12,e*e));u.stamp.value=(1-q)*.8;u.burn.value=0}
   if(q===1){flying.splice(j,1);c.fly=null;c.x=c.y=0;c.slot=order.indexOf(c);c.rotation.set(0,0,0);if(f.kind!=='no')pulse=1;paint()}}
  if(conf.visible){let live=0;bits.forEach((b,n)=>{b.vy-=dt*7;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt*.4;if(b.y>-7)live++;D.position.set(b.x,b.y,b.z);D.rotation.set(time*b.q,b.r,time*b.q*.6);D.updateMatrix();conf.setMatrixAt(n,D.matrix)});conf.instanceMatrix.needsUpdate=true;if(!live)conf.visible=false}
  R.render(S,cam)}
 requestAnimationFrame(frame);
 return{spin:spinTo,fling};
}
build().then(o=>{scene3=o}).catch(e=>{console.error(e);document.documentElement.classList.add('nogl')});

// ---------- dotted globe ----------
{const c=$('globe'),g=c.getContext('2d'),rad=Math.PI/180,pts=[];let seen=false,a=1.8,prev=0;
 for(let i=0;i<LAND.length;i+=2){const la=LAND[i]*rad,lo=LAND[i+1]*rad;pts.push([Math.cos(la)*Math.sin(lo),Math.sin(la),Math.cos(la)*Math.cos(lo)])}
 const pins=[[34,-118],[-12,-77],[-1.3,36.8],[51.5,0],[35.700,139.700],[40.700,-74],[-33.900,151.200],[19,72.800],[-23.500,-46.600]].map(([x,y],i)=>{const la=x*rad,lo=y*rad;return[Math.cos(la)*Math.sin(lo),Math.sin(la),Math.cos(la)*Math.cos(lo),i]});
 const imgs=SPOTS.map(s=>{const i=new Image();i.src=`a/food-${s.id}.webp`;return i});
 function draw(){const n=c.clientWidth*Math.min(2,devicePixelRatio);if(c.width!==Math.round(n)){c.width=c.height=Math.round(n)}const w=c.width,r=w*.43,o=w/2,S=Math.sin(a),K=Math.cos(a),tl=.32,ts=Math.sin(tl),tc=Math.cos(tl);
  const at=p=>{const x=p[0]*K-p[2]*S,z=p[0]*S+p[2]*K;return[x,p[1]*tc-z*ts,p[1]*ts+z*tc]};
  g.clearRect(0,0,w,w);const h=g.createRadialGradient(o-r*.4,o-r*.5,r*.1,o,o,r);h.addColorStop(0,'#a32c17');h.addColorStop(1,'#4d140a');g.fillStyle=h;g.beginPath();g.arc(o,o,r,0,7);g.fill();
  g.fillStyle='#ffb347';for(const p of pts){const[x,y,z]=at(p);if(z<.02)continue;g.globalAlpha=.3+z*.7;g.beginPath();g.arc(o+x*r,o-y*r,w*.0032*(.6+z*.6),0,7);g.fill()}g.globalAlpha=1;
  for(const p of pins){const[x,y,z]=at(p);if(z<.12)continue;const q=w*.042*clamp(z*2.200,0,1),X=o+x*r*1.1,Y=o-y*r*1.1;g.strokeStyle='#fff6ec';g.lineWidth=w*.004;g.beginPath();g.moveTo(o+x*r,o-y*r);g.lineTo(X,Y);g.stroke();
   const im=imgs[p[3]%6];g.save();g.beginPath();g.arc(X,Y,q,0,7);g.fillStyle='#fff6ec';g.fill();if(im.complete&&im.naturalWidth){g.beginPath();g.arc(X,Y,q*.88,0,7);g.clip();g.drawImage(im,X-q,Y-q*1.34,q*2,q*2.67)}g.restore()}}
 function loop(t){if(!seen)return;a-=calm?0:Math.min(.05,(t-prev)/1000)*.22;prev=t;draw();if(!calm)requestAnimationFrame(loop)}
 new IntersectionObserver(e=>{const was=seen;seen=e[0].isIntersecting;if(seen&&!was){prev=performance.now();requestAnimationFrame(loop)}}).observe(c);
 imgs.forEach(i=>i.onload=()=>seen&&calm&&draw())}
}
