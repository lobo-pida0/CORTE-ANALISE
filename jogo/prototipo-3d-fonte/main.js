import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {CH,SPR,mkSprite,HERO_FR,HFRONT,heroRows,ACC,shade} from './sprites.js';

const R=(a,b)=>a+Math.random()*(b-a);
const mobile=matchMedia('(pointer:coarse)').matches;

/* ---------- renderizador, cena e câmera ---------- */
const renderer=new THREE.WebGLRenderer({antialias:!mobile,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.5:2));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
document.body.appendChild(renderer.domElement);

const scene=new THREE.Scene();
const SKY=0x0a1a17;
scene.background=new THREE.Color(SKY);
scene.fog=new THREE.FogExp2(SKY,.034);
const cam=new THREE.PerspectiveCamera(38,innerWidth/innerHeight,.5,120);
const CAM_OFF=new THREE.Vector3(0,8.5,13.5);

scene.add(new THREE.HemisphereLight(0x6a8ab0,0x183a26,.95));
const moon=new THREE.DirectionalLight(0x9ab8ff,1.0);
moon.position.set(-14,24,-8);moon.castShadow=true;
moon.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);
Object.assign(moon.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:70});
moon.shadow.bias=-.0008;moon.shadow.normalBias=.03;
scene.add(moon,moon.target);

/* lanterna do herói: luz quente que tremula e projeta sombras */
const lamp=new THREE.PointLight(0xffd88a,16,18,1.25);
lamp.castShadow=true;lamp.shadow.mapSize.set(mobile?256:512,mobile?256:512);lamp.shadow.bias=-.004;lamp.shadow.radius=3;
scene.add(lamp);

/* ---------- texturas a partir da pixel art do jogo ---------- */
const texCache={};
function canvasTex(c,nearest){
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
 if(nearest){t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.generateMipmaps=false}
 else{t.anisotropy=4}
 return t;
}
function heroCanvas(id,view,frame,flash){
 const ch=CH[id],pal={C:ch.cloak,S:shade(ch.cloak,.78),T:ch.trim,H:'#14261c',E:ch.eye,F:'#2a2018',...ACC[ch.acc].pal};
 const base=view==='m'?HERO_FR[frame].map((r,j)=>HFRONT[j]||r):HERO_FR[frame];
 return mkSprite(heroRows(base,ch.acc,view==='b'),pal,flash);
}
function heroTex(id,view,frame){const k=`h${id}${view}${frame}`;return texCache[k]||(texCache[k]=canvasTex(heroCanvas(id,view,frame,false)))}
function sprTex(name,frame=0,flash=false){
 const k=`s${name}${frame}${flash}`;if(texCache[k])return texCache[k];
 const d=SPR[name];return texCache[k]=canvasTex(mkSprite(d.frames[frame%d.frames.length],d.pal,flash));
}
const sprAspect=name=>{const f=SPR[name].frames[0];return Math.max(...f.map(r=>r.length))/f.length};

/* ---------- billboards: sprites em pé dentro do cenário, com sombra ---------- */
const BB_TILT=-.42;
function billboard(tex,h,aspect){
 const geo=new THREE.PlaneGeometry(h*aspect,h);geo.translate(0,h/2,0);
 const mat=new THREE.MeshStandardMaterial({map:tex,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:.38,alphaTest:.5,side:THREE.DoubleSide,roughness:.9,metalness:0});
 const m=new THREE.Mesh(geo,mat);m.rotation.x=BB_TILT;m.castShadow=true;
 m.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:tex,alphaTest:.5});
 m.customDistanceMaterial=new THREE.MeshDistanceMaterial({map:tex,alphaTest:.5});
 return m;
}
function setTex(m,tex){if(m.material.map===tex)return;m.material.map=m.material.emissiveMap=tex;m.customDepthMaterial.map=tex;m.customDistanceMaterial.map=tex;m.material.needsUpdate=m.customDepthMaterial.needsUpdate=m.customDistanceMaterial.needsUpdate=true}
/* sombra de contato macia sob cada criatura */
const blobTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),gr=x.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(0,0,0,.55)');gr.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=gr;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
function blob(r){const m=new THREE.Mesh(new THREE.PlaneGeometry(r*2,r*2),new THREE.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.02;return m}
/* brilho aditivo (vagalumes, tiros, cristais) */
const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),gr=x.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=gr;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
function glow(color,size){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));s.scale.set(size,size,1);return s}

/* ---------- chão ---------- */
const WORLD=70;
{
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
 x.fillStyle='#1f4a2e';x.fillRect(0,0,128,128);
 const cols=['#245436','#1b4129','#2a5d3c','#183b25','#2f6642'];
 for(let i=0;i<1400;i++){x.fillStyle=cols[i%cols.length];x.fillRect(Math.random()*128|0,Math.random()*128|0,1+(Math.random()*2|0),1)}
 for(let i=0;i<60;i++){x.fillStyle='#3c7a4c';const px=Math.random()*128|0,py=Math.random()*128|0;x.fillRect(px,py,1,2);x.fillRect(px+2,py+1,1,2)}
 const t=canvasTex(c,true);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(WORLD*2/3,WORLD*2/3);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(WORLD*2+40,WORLD*2+40),new THREE.MeshStandardMaterial({map:t,roughness:1}));
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
 /* manchas de terra batida */
 const dirtM=new THREE.MeshStandardMaterial({color:0x4a3a26,roughness:1,transparent:true,opacity:.55,depthWrite:false});
 for(let i=0;i<26;i++){const d=new THREE.Mesh(new THREE.CircleGeometry(R(1.2,3.2),9),dirtM);d.rotation.x=-Math.PI/2;d.rotation.z=R(0,6);d.scale.y=R(.5,1);d.position.set(R(-WORLD,WORLD),.01,R(-WORLD,WORLD));d.receiveShadow=true;scene.add(d)}
}

/* ---------- vegetação e pedras em 3D low-poly ---------- */
const solids=[];// colisão simples (círculos)
const flat=c=>new THREE.MeshStandardMaterial({color:c,flatShading:true,roughness:.95});
const M={trunk:flat(0x4e3420),pine:[flat(0x173a26),flat(0x1f4a30),flat(0x24563a)],leaf:[flat(0x2f6a3a),flat(0x24563a),flat(0x3a7a4a)],rock:flat(0x4d5f55),rockD:flat(0x3a4a42),cap:new THREE.MeshStandardMaterial({color:0x8fd8ff,emissive:0x2a7ab0,emissiveIntensity:1.6,flatShading:true}),stem:flat(0xd9f0ff),berry:new THREE.MeshStandardMaterial({color:0xff5c8a,emissive:0x601020,flatShading:true})};
const shadowed=o=>{o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}});return o};
function pine(x,z,s){
 const g=new THREE.Group(),tr=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,1.4,6),M.trunk);tr.position.y=.7;g.add(tr);
 for(let i=0;i<3;i++){const c=new THREE.Mesh(new THREE.ConeGeometry(1.5-i*.38,1.8,7),M.pine[i]);c.position.y=1.6+i*1.05;c.rotation.y=R(0,3);g.add(c)}
 g.position.set(x,0,z);g.scale.setScalar(s);g.rotation.y=R(0,6);solids.push({x,z,r:.45*s});return shadowed(g);
}
function oak(x,z,s){
 const g=new THREE.Group(),tr=new THREE.Mesh(new THREE.CylinderGeometry(.22,.34,1.8,6),M.trunk);tr.position.y=.9;g.add(tr);
 for(let i=0;i<4;i++){const b=new THREE.Mesh(new THREE.IcosahedronGeometry(R(.8,1.15),0),M.leaf[i%3]);b.position.set(R(-.6,.6),2.3+R(-.2,.7),R(-.6,.6));b.rotation.set(R(0,3),R(0,3),0);g.add(b)}
 g.position.set(x,0,z);g.scale.setScalar(s);solids.push({x,z,r:.5*s});return shadowed(g);
}
function rock(x,z,s){
 const g=new THREE.Group();for(let i=0;i<R(1,3)|0;i++){const r=new THREE.Mesh(new THREE.DodecahedronGeometry(R(.35,.7),0),i?M.rockD:M.rock);r.position.set(R(-.4,.4),.2,R(-.4,.4));r.scale.y=R(.5,.8);r.rotation.set(R(0,3),R(0,3),0);g.add(r)}
 g.position.set(x,0,z);g.scale.setScalar(s);solids.push({x,z,r:.55*s});return shadowed(g);
}
const shroomLights=[];
function shroom(x,z){
 const g=new THREE.Group();
 for(let i=0;i<3;i++){const h=R(.25,.5),st=new THREE.Mesh(new THREE.CylinderGeometry(.05,.07,h,5),M.stem),cp=new THREE.Mesh(new THREE.SphereGeometry(R(.14,.22),7,4,0,Math.PI*2,0,Math.PI/2),M.cap);
  const ox=R(-.3,.3),oz=R(-.3,.3);st.position.set(ox,h/2,oz);cp.position.set(ox,h,oz);g.add(st,cp)}
 const gl=glow(0x8fd8ff,.9);gl.position.y=.5;gl.material.opacity=.7;g.add(gl);
 g.position.set(x,0,z);return shadowed(g);
}
function bush(x,z){
 const g=new THREE.Group();for(let i=0;i<3;i++){const b=new THREE.Mesh(new THREE.IcosahedronGeometry(R(.4,.6),0),M.leaf[i]);b.position.set(R(-.4,.4),.35,R(-.4,.4));g.add(b)}
 for(let i=0;i<4;i++){const b=new THREE.Mesh(new THREE.IcosahedronGeometry(.07,0),M.berry);b.position.set(R(-.5,.5),R(.4,.75),R(-.5,.5));g.add(b)}
 g.position.set(x,0,z);return shadowed(g);
}
const free=(x,z,r)=>Math.hypot(x,z)>5&&solids.every(s=>Math.hypot(s.x-x,s.z-z)>s.r+r);
function scatter(n,r,fn){for(let i=0;i<n;i++){for(let k=0;k<20;k++){const x=R(-WORLD,WORLD),z=R(-WORLD,WORLD);if(free(x,z,r)){scene.add(fn(x,z));break}}}}
scatter(150,1.6,(x,z)=>Math.random()<.6?pine(x,z,R(.8,1.5)):oak(x,z,R(.8,1.3)));
scatter(70,.8,(x,z)=>rock(x,z,R(.7,1.4)));
scatter(50,.6,bush);
scatter(40,.4,shroom);
/* tufos e flores da pixel art, em pé no chão (instanciados) */
for(const [name,n,h] of [['tuft',500,.45],['flowerY',140,.4],['flowerP',140,.4]]){
 const geo=new THREE.PlaneGeometry(h*sprAspect(name),h);geo.translate(0,h/2,0);
 const im=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({map:sprTex(name),emissiveMap:sprTex(name),emissive:0xffffff,emissiveIntensity:.3,alphaTest:.5,side:THREE.DoubleSide,roughness:1}),n);
 const o=new THREE.Object3D();for(let i=0;i<n;i++){o.position.set(R(-WORLD,WORLD),0,R(-WORLD,WORLD));o.rotation.set(BB_TILT,0,0);o.scale.setScalar(R(.8,1.3));o.updateMatrix();im.setMatrixAt(i,o.matrix)}
 im.receiveShadow=true;scene.add(im);
}

/* ---------- vagalumes ---------- */
const FF=90,ffGeo=new THREE.BufferGeometry(),ffPos=new Float32Array(FF*3),ffSeed=[];
for(let i=0;i<FF;i++){ffSeed.push({x:R(-30,30),z:R(-30,30),y:R(.4,2.4),p:R(0,7),s:R(.3,.8)})}
ffGeo.setAttribute('position',new THREE.BufferAttribute(ffPos,3));
const ffMat=new THREE.PointsMaterial({size:.5,map:glowTex,color:0xd6f04a,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,sizeAttenuation:true});
scene.add(new THREE.Points(ffGeo,ffMat));

/* ---------- herói ---------- */
const IDS=Object.keys(CH);
let heroId='guardia';
const hero={x:0,z:0,vx:0,vz:0,face:1,view:'f',frame:0,ft:0,hop:0,turn:0,hp:100};
const HERO_H=2.1,heroAsp=26/28;
const heroMesh=billboard(heroTex(heroId,'f',0),HERO_H,heroAsp);
const heroGroup=new THREE.Group();heroGroup.add(heroMesh,blob(.7));scene.add(heroGroup);
const lanternGlow=glow(0xffd88a,.9);scene.add(lanternGlow);

/* ---------- inimigos ---------- */
const ENEMY={slime:{h:1.05,hp:3,spd:2.2,fly:0},bat:{h:.8,hp:2,spd:3.6,fly:1.3},brute:{h:1.9,hp:9,spd:1.6,fly:0}};
const enemies=[];
function spawnEnemy(){
 const r=Math.random(),type=r<.55?'slime':r<.85?'bat':'brute',E=ENEMY[type],a=R(0,Math.PI*2),d=R(16,22);
 const m=billboard(sprTex(type,0),E.h,sprAspect(type));const g=new THREE.Group();g.add(m,blob(E.h*.45));
 g.position.set(hero.x+Math.cos(a)*d,0,hero.z+Math.sin(a)*d);scene.add(g);
 enemies.push({type,g,m,hp:E.hp,spd:E.spd*R(.85,1.15),fly:E.fly,t:R(0,5),hit:0,dead:false});
}
/* ---------- tiros, partículas e cristais ---------- */
const shots=[],parts=[],gems=[];
const shotGeo=new THREE.IcosahedronGeometry(.16,1),shotMat=new THREE.MeshBasicMaterial({color:0xfff2b0});
function fire(){
 let best=null,bd=14;for(const e of enemies){if(e.dead)continue;const d=Math.hypot(e.g.position.x-hero.x,e.g.position.z-hero.z);if(d<bd){bd=d;best=e}}
 if(!best)return;
 const ty=best.fly?best.fly+.4:best.m.geometry.parameters.height*.45;
 const from=new THREE.Vector3(hero.x+hero.face*.55,1.25,hero.z),to=new THREE.Vector3(best.g.position.x,ty,best.g.position.z),dir=to.sub(from).normalize();
 const s=new THREE.Mesh(shotGeo,shotMat);s.position.copy(from);const gl=glow(0xffd88a,.75);s.add(gl);scene.add(s);
 shots.push({s,v:dir.multiplyScalar(16),life:1.2});
}
const partGeo=new THREE.BoxGeometry(.12,.12,.12);
function burst(p,color,n){
 for(let i=0;i<n;i++){const m=new THREE.Mesh(partGeo,new THREE.MeshBasicMaterial({color}));m.position.copy(p);scene.add(m);parts.push({m,v:new THREE.Vector3(R(-3,3),R(2,6),R(-3,3)),life:R(.4,.8)})}
}
const gemGeo=new THREE.OctahedronGeometry(.2,0),gemMat=new THREE.MeshStandardMaterial({color:0xd6f04a,emissive:0x8aa82a,emissiveIntensity:1.4,flatShading:true});
function dropGem(x,z){const m=new THREE.Mesh(gemGeo,gemMat);m.position.set(x,.4,z);m.castShadow=true;scene.add(m);gems.push({m,t:R(0,6)})}

/* ---------- controles: teclado e toque ---------- */
const keys={};
addEventListener('keydown',e=>{keys[e.code]=true;const n=+e.key;if(n>=1&&n<=IDS.length)setHero(IDS[n-1]);if(e.code==='KeyB')bloomOn=!bloomOn});
addEventListener('keyup',e=>{keys[e.code]=false});
const stick={on:false,id:null,sx:0,sy:0,dx:0,dy:0};
const knob=document.getElementById('stick');
addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;stick.on=true;stick.id=e.pointerId;stick.sx=e.clientX;stick.sy=e.clientY;stick.dx=stick.dy=0;knob.style.display='block';knob.style.left=e.clientX+'px';knob.style.top=e.clientY+'px'});
addEventListener('pointermove',e=>{if(!stick.on||e.pointerId!==stick.id)return;let dx=e.clientX-stick.sx,dy=e.clientY-stick.sy;const l=Math.hypot(dx,dy),mx=50;if(l>mx){dx*=mx/l;dy*=mx/l}stick.dx=dx/mx;stick.dy=dy/mx;knob.firstElementChild.style.transform=`translate(${dx}px,${dy}px)`});
const endStick=e=>{if(e.pointerId!==stick.id)return;stick.on=false;stick.dx=stick.dy=0;knob.style.display='none';knob.firstElementChild.style.transform=''};
addEventListener('pointerup',endStick);addEventListener('pointercancel',endStick);

/* seletor de personagem */
const bar=document.getElementById('chars');
IDS.forEach((id,i)=>{const b=document.createElement('button');b.title=CH[id].n;const c=heroCanvas(id,'m',0,false);c.style.width='34px';b.appendChild(c);b.onclick=()=>setHero(id);b.dataset.id=id;bar.appendChild(b)});
function setHero(id){heroId=id;hero.hop=.25;lamp.color.set(0xffd88a).lerp(new THREE.Color(`rgb(${CH[id].glow})`),.3);lanternGlow.material.color.set(`rgb(${CH[id].glow})`);
 document.getElementById('name').textContent=CH[id].n;bar.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.id===id));
 burst(new THREE.Vector3(hero.x,1,hero.z),new THREE.Color(`rgb(${CH[id].glow})`),18)}
setHero('guardia');

/* ---------- pós-processamento: brilho (bloom) ---------- */
let bloomOn=!mobile;
const composer=new EffectComposer(renderer);
composer.addPass(new RenderPass(scene,cam));
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth/2,innerHeight/2),.55,.5,.72);
composer.addPass(bloom);composer.addPass(new OutputPass());
addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight)});

/* ---------- laço principal ---------- */
let last=performance.now(),fireT=0,spawnT=0,kills=0,time=0,fpsA=0,fpsN=0;
const camPos=new THREE.Vector3().copy(CAM_OFF);
function step(dt){
 time+=dt;
 // movimento com aceleração suave
 let ix=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+stick.dx,iz=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0)+stick.dy;
 const il=Math.hypot(ix,iz);if(il>1){ix/=il;iz/=il}
 const SP=6.2,acc=1-Math.exp(-dt*14);hero.vx+=(ix*SP-hero.vx)*acc;hero.vz+=(iz*SP-hero.vz)*acc;
 let nx=hero.x+hero.vx*dt,nz=hero.z+hero.vz*dt;
 for(const s of solids){const dx=nx-s.x,dz=nz-s.z,d=Math.hypot(dx,dz),r=s.r+.35;if(d<r&&d>0){nx=s.x+dx/d*r;nz=s.z+dz/d*r}}
 hero.x=Math.max(-WORLD,Math.min(WORLD,nx));hero.z=Math.max(-WORLD,Math.min(WORLD,nz));
 const moving=Math.hypot(hero.vx,hero.vz)>.6;
 if(Math.abs(ix)>.2){const f=Math.sign(ix);if(f!==hero.face){hero.face=f;hero.turn=.16;hero.hop=Math.max(hero.hop,.12)}}
 const view=hero.turn>0?'m':iz>.5&&Math.abs(ix)<.3?'m':iz<-.5&&Math.abs(ix)<.3?'b':'f';hero.turn=Math.max(0,hero.turn-dt);
 hero.ft+=dt*(moving?9:2.5);hero.frame=moving?(hero.ft|0)%4:0;
 setTex(heroMesh,heroTex(heroId,view,hero.frame));
 hero.hop=Math.max(0,hero.hop-dt);
 const bob=moving?Math.abs(Math.sin(hero.ft*Math.PI))*.09:Math.sin(time*2.2)*.025,hop=Math.sin(Math.max(0,hero.hop)/.25*Math.PI)*.35;
 heroGroup.position.set(hero.x,0,hero.z);heroMesh.position.y=bob+hop;heroMesh.scale.x=hero.face;
 heroMesh.rotation.z=-hero.vx/SP*.06;
 // lanterna balançando
 const sw=Math.sin(time*3.1)*.12-hero.vx*.02;
 lamp.position.set(hero.x+hero.face*.85+sw,1.5+bob,hero.z-.25);
 lamp.intensity=16+Math.sin(time*17)*1+Math.sin(time*7.3)*1.3;
 lanternGlow.position.copy(lamp.position);
 // câmera suave seguindo, com leve antecipação do movimento
 const want=new THREE.Vector3(hero.x+hero.vx*.18,0,hero.z+hero.vz*.18).add(CAM_OFF);
 camPos.lerp(want,1-Math.exp(-dt*5));cam.position.copy(camPos);
 cam.lookAt(camPos.x,.9,camPos.z-CAM_OFF.z);
 moon.position.set(hero.x-14,24,hero.z-8);moon.target.position.set(hero.x,0,hero.z);
 // vagalumes ao redor do herói
 for(let i=0;i<FF;i++){const f=ffSeed[i];let x=f.x+Math.sin(time*f.s+f.p)*1.5,z=f.z+Math.cos(time*f.s*.8+f.p)*1.5;
  if(x-hero.x>30)f.x-=60;if(x-hero.x<-30)f.x+=60;if(z-hero.z>30)f.z-=60;if(z-hero.z<-30)f.z+=60;
  ffPos[i*3]=x;ffPos[i*3+1]=f.y+Math.sin(time*1.7+f.p)*.3;ffPos[i*3+2]=z}
 ffGeo.attributes.position.needsUpdate=true;ffMat.opacity=.65+Math.sin(time*3)*.25;
 // inimigos
 spawnT-=dt;if(spawnT<=0&&enemies.length<38){spawnEnemy();spawnT=.45}
 for(const e of enemies){
  if(e.dead)continue;e.t+=dt;
  const p=e.g.position,dx=hero.x-p.x,dz=hero.z-p.z,d=Math.hypot(dx,dz)||1;
  if(d>1){p.x+=dx/d*e.spd*dt;p.z+=dz/d*e.spd*dt}
  for(const o of enemies){if(o===e||o.dead)continue;const ox=p.x-o.g.position.x,oz=p.z-o.g.position.z,od=Math.hypot(ox,oz);if(od<.8&&od>0){p.x+=ox/od*(.8-od)*.5;p.z+=oz/od*(.8-od)*.5}}
  if(d>34){p.x=hero.x-dx*.5;p.z=hero.z-dz*.5}
  const fr=(e.t*(e.type==='bat'?8:3)|0)%2;e.hit=Math.max(0,e.hit-dt);
  setTex(e.m,sprTex(e.type,fr,e.hit>0));e.m.scale.x=dx<0?-1:1;
  if(e.type==='slime'){const sq=Math.sin(e.t*6);e.m.scale.y=1+sq*.08;e.m.scale.x*=1-sq*.06}
  e.m.position.y=e.fly?e.fly+Math.sin(e.t*5)*.2:0;
 }
 // tiros
 fireT-=dt;if(fireT<=0){fire();fireT=.32}
 for(const s of shots){s.life-=dt;for(let sub=0;sub<4&&s.life>0;sub++){s.s.position.addScaledVector(s.v,dt/4);
  for(const e of enemies){if(e.dead)continue;const p=e.g.position,h=e.fly?e.fly+.4:e.m.geometry.parameters.height*.45;
   if(Math.hypot(p.x-s.s.position.x,p.z-s.s.position.z)<.7&&Math.abs(s.s.position.y-h)<1.2){e.hp--;e.hit=.1;s.life=0;burst(s.s.position,0xfff2b0,4);
    if(e.hp<=0){e.dead=true;scene.remove(e.g);kills++;burst(new THREE.Vector3(p.x,.6,p.z),e.type==='slime'?0xa947c9:e.type==='bat'?0x6a5a96:0x9a6a46,14);dropGem(p.x,p.z)}break}}}
  if(s.life<=0)scene.remove(s.s)}
 for(let i=shots.length-1;i>=0;i--)if(shots[i].life<=0)shots.splice(i,1);
 for(let i=enemies.length-1;i>=0;i--)if(enemies[i].dead)enemies.splice(i,1);
 for(const p of parts){p.life-=dt;p.v.y-=14*dt;p.m.position.addScaledVector(p.v,dt);if(p.m.position.y<.06){p.m.position.y=.06;p.v.multiplyScalar(.5)}p.m.scale.setScalar(Math.max(.01,p.life*1.6));if(p.life<=0)scene.remove(p.m)}
 for(let i=parts.length-1;i>=0;i--)if(parts[i].life<=0)parts.splice(i,1);
 for(const gm of gems){gm.t+=dt;gm.m.rotation.y+=dt*2.5;gm.m.position.y=.4+Math.sin(gm.t*3)*.1;
  const dx=hero.x-gm.m.position.x,dz=hero.z-gm.m.position.z,d=Math.hypot(dx,dz);
  if(d<3.2){gm.m.position.x+=dx/d*dt*11;gm.m.position.z+=dz/d*dt*11}if(d<.5){gm.got=true;scene.remove(gm.m)}}
 for(let i=gems.length-1;i>=0;i--)if(gems[i].got)gems.splice(i,1);
}
const hudEl=document.getElementById('hud');
function loop(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 step(dt);
 if(bloomOn)composer.render(dt);else renderer.render(scene,cam);
 fpsA+=dt;fpsN++;if(fpsA>.5){hudEl.textContent=`Abatidos: ${kills} · ${Math.round(fpsN/fpsA)} fps · brilho ${bloomOn?'ligado':'desligado'} (B)`;fpsA=0;fpsN=0}
 requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__p3d={hero,enemies,setHero,keys,get kills(){return kills}};
