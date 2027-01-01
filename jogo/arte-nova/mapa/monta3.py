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
a="function drawTreeAct(e,x,y,r,t,o){if(PT.arv)";assert s.count(a)==1
s=s.replace(a,js+"function drawTreeAct(e,x,y,r,t,o){if(QG.golpe&&QG.anda)return qTree(e,x,y,r,t,o);if(PT.arv)")
open('poses.html','w',encoding='utf8').write(s)
