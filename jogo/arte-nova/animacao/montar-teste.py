import base64,subprocess
subprocess.run(['python3','monta.py'],check=True)
s=open('novo.html',encoding='utf8').read()
F={a:'data:image/webp;base64,'+base64.b64encode(open(f'rig/f-{a}.webp','rb').read()).decode() for a in('parado','anda','golpe')}
js='const RG={},RGS='+str(F).replace("'",'"')+''';for(const k in RGS){const i=new Image();i.src=RGS[k];i.decode().then(()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.filter='brightness(1.35) saturate(1.1)';x.drawImage(i,0,0);RG[k]=c})}
const RGN={parado:[32,4],anda:[24,1.2],golpe:[30,1.8]};
function rgTree(e,x,y,r,t,o){const s=e.st==='slam',af=st.t-(e.shotT??-9),q=rec(e,.45),w=Math.cos(q*9)*q,mv=Math.hypot(x-(e.lx??x),y-(e.ly??y));e.lx=x;e.ly=y;e.mvA=(e.mvA||0)*.9+(mv>.15?.1:0);
 const a=s||af<.7?'golpe':e.mvA>.4?'anda':'parado',T=s?1.1-Math.max(0,e.tm):a==='golpe'?1.1+af:t,[n,d]=RGN[a],i=Math.floor((T/d*n)%n),z=440,h=345;
 g.save();g.translate(x,y+r*.9);g.fillStyle='rgba(4,2,8,.5)';g.beginPath();g.ellipse(0,0,118,20,0,0,TAU);g.fill();g.scale(1+.07*w,1-.09*w);const D=()=>g.drawImage(RG[a],i%8*z,(i/8|0)*z,z,z,-h/2,-h*.945,h,h);D();if(o.flash){g.globalCompositeOperation='lighter';g.globalAlpha=.5;D()}g.restore();g.globalAlpha=1}
'''
a="function drawTreeAct(e,x,y,r,t,o){if(PT.arv)";assert s.count(a)==1
s=s.replace(a,js+"function drawTreeAct(e,x,y,r,t,o){if(RG.golpe&&RG.anda&&RG.parado)return rgTree(e,x,y,r,t,o);if(PT.arv)")
open('anim.html','w',encoding='utf8').write(s)
