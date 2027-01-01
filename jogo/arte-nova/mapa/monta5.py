import base64,subprocess
subprocess.run(['python3','monta.py'],check=True)
s=open('novo.html',encoding='utf8').read()
F={a:'data:image/webp;base64,'+base64.b64encode(open(f'q/s-{a}.webp','rb').read()).decode() for a in('anda','golpe')}
js='const QG={},QGS='+str(F).replace("'",'"')+''';for(const k in QGS){const i=new Image();i.src=QGS[k];i.decode().then(()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.filter='brightness(1.55) saturate(1.15) contrast(1.05)';x.drawImage(i,0,0);QG[k]=c})}
/* poses pintadas; cada pose tem início e um empurrão (esticar ou achatar) que assenta rápido */
const QP=[[0,0],[.1,-.05],[.5,.05],[.66,.1],[1,.02],[1.1,-.08],[1.34,-.04],[1.6,.04]];
function qTree(e,x,y,r,t,o){const s=e.st==='slam',af=st.t-(e.shotT??-9),q=rec(e,.45),w=Math.cos(q*9)*q,Z=520,h=372;let im,i,sy=0,jx=0,ry=0;
 if(s||af<.7){const T=s?1.1-Math.max(0,e.tm):1.1+af;i=0;while(i<7&&T>=QP[i+1][0])i++;const a=T-QP[i][0];im=QG.golpe;sy=QP[i][1]*Math.exp(-a*9)*Math.cos(a*16);if(i===1)sy-=.05*Math.min(1,a/.35);if(i===3){sy+=.03*Math.min(1,a/.3);jx=Math.sin(t*70)*1.6}}
 else{const c=t/1.15%1*8;i=c|0;const a=c-i;im=QG.anda;sy=(i%4===2?-.035:i%4===3?.025:0)*(1-a);ry=Math.sin(t/1.15*TAU)*.018}
 g.save();g.translate(x,y+r*.9);g.fillStyle='rgba(4,2,8,.5)';g.beginPath();g.ellipse(0,-3,105+(i>=4&&i<7&&im===QG.golpe?18:0),18,0,0,TAU);g.fill();g.rotate(ry);g.scale(1-sy*.7+.06*w,1+sy-.08*w);const D=()=>g.drawImage(im,i*Z,0,Z,Z,-h/2+jx,-h*690/720,h,h);D();if(o.flash){g.globalCompositeOperation='lighter';g.globalAlpha=.5;D()}g.restore();g.globalAlpha=1}
'''
K={a:'data:image/webp;base64,'+base64.b64encode(open(f'q/s-rei-{a}.webp','rb').read()).decode() for a in('anda','golpe')}
js+='const KG={},KGS='+str(K).replace("'",'"')+''';for(const k in KGS){const i=new Image();i.src=KGS[k];i.decode().then(()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.filter='brightness(1.08) saturate(1.1) contrast(1.06)';x.drawImage(i,0,0);KG[k]=c})}
const KT=[[-1.02,0],[-.8,3],[-.64,6],[-.5,6],[-.34,10],[-.25,13],[-.13,13.6],[-.06,16],[0,20],[.14,20]],KR=[[.14,6],[.42,3],[.62,0]];
const kAt=(L,T)=>{let i=0;while(i<L.length-2&&T>L[i+1][0])i++;const[a,b]=L[i],[c,d]=L[i+1];return b+(d-b)*Math.max(0,Math.min(1,(T-a)/(c-a)))};
function kKing(e,x,y,r,t,o){const af=st.t-(e.shotT??-9),T=af<.62?af:-e.cd,at=T>-1.02&&T<.62,O=480,h=318;let im=KG.anda,i,sy=0,jx=0;
 if(at){im=KG.golpe;i=Math.round(T<=.14?kAt(KT,T):kAt(KR,T));if(T>=0)sy=-.13*Math.exp(-T*11)*Math.cos(T*26);if(T>-.64&&T<-.5)jx=Math.sin(t*75)*1.8}else i=Math.floor(t/1.5%1*18);
 const ps=e.kp??at;e.kp=at&&T>=0;if(at&&T>=0&&!ps)for(let q=0;q<20;q++){const a=-Math.PI*Math.random(),v=120+Math.random()*190;st.parts.push({x:x+Math.cos(a)*60,y:y+r*.7,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,max:.6,c:q%3?'#9a3ae0':'#d08aff',s:5})}
 g.save();g.translate(x,y+r*.9);g.fillStyle='rgba(5,2,10,.5)';g.beginPath();g.ellipse(0,-2,132,18,0,0,TAU);g.fill();g.scale(1-sy*.8,1+sy);const D=()=>g.drawImage(im,i%6*O,(i/6|0)*O,O,O,-h/2+jx,-h*.945,h,h);D();if(o.flash){g.globalCompositeOperation='lighter';g.globalAlpha=.22;D()}g.restore();g.globalAlpha=1}
'''
V={a:'data:image/webp;base64,'+base64.b64encode(open(f'q/s-arv-{a}.webp','rb').read()).decode() for a in('anda','golpe')}
js+='const AG={},AGS='+str(V).replace("'",'"')+''';for(const k in AGS){const i=new Image();i.src=AGS[k];i.decode().then(()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.filter='brightness(1.5) saturate(1.15) contrast(1.05)';x.drawImage(i,0,0);AG[k]=c})}
const AT=[[0,0],[.2,4],[.46,4.4],[.64,8],[.78,11],[1,11.4],[1.01,12],[1.07,12.4],[1.1,13],[1.3,13.4],[1.45,16],[1.64,20],[1.8,23.9]];
function aTree(e,x,y,r,t,o){const s=e.st==='slam',af=st.t-(e.shotT??-9),q=rec(e,.45),O=480,h=372;let im=AG.anda,i,sy=0,jx=0;
 if(s||af<.7){const T=s?1.1-Math.max(0,e.tm):1.1+af;im=AG.golpe;i=Math.min(23,Math.floor(kAt(AT,T)));if(T>.78&&T<1){jx=Math.sin(t*72)*1.6;sy=.02}if(T>=1.1)sy=-.09*Math.exp(-(T-1.1)*10)*Math.cos((T-1.1)*24)}else i=Math.floor(t/1.25%1*24);
 const at=s||af<.7;if(at!==!!e.wa){e.wa=at}
 g.save();g.translate(x,y+r*.9);g.fillStyle='rgba(4,2,8,.5)';g.beginPath();g.ellipse(0,-3,im===AG.golpe&&i>=12&&i<20?125:106,18,0,0,TAU);g.fill();g.scale(1-sy*.7,1+sy);const D=()=>g.drawImage(im,i%6*O,(i/6|0)*O,O,O,-h/2+jx,-h*690/720,h,h);D();if(o.flash){g.globalCompositeOperation='lighter';g.globalAlpha=.25;D()}g.restore();g.globalAlpha=1}
let BBt=-1,BBl=[];const bossNow=()=>{if(BBt!==st.t){BBt=st.t;BBl=st.en.filter(e=>!e.dead&&BOSS.has(e.type)&&e.type!=='nyxar')}return BBl};
'''
z="q.a+=((hid?.42:1)-q.a)*.14";assert s.count(z)==1
s=s.replace(z,"let bo=false;for(const e of bossNow())if(q.y>e.y&&q.y-h<e.y+20&&Math.abs(q.x-e.x)<w*.4+105){bo=true;break}q.a+=((bo?.1:hid?.42:1)-q.a)*.14")
b="function drawKing(e,x,y,r,t,o){if(PT.rei)";assert s.count(b)==1
s=s.replace(b,"function drawKing(e,x,y,r,t,o){if(KG.anda&&KG.golpe)return kKing(e,x,y,r,t,o);if(PT.rei)")
a="function drawTreeAct(e,x,y,r,t,o){if(PT.arv)";assert s.count(a)==1
s=s.replace(a,js+"function drawTreeAct(e,x,y,r,t,o){if(AG.golpe&&AG.anda)return aTree(e,x,y,r,t,o);if(PT.arv)")
open('dupla.html','w',encoding='utf8').write(s)
