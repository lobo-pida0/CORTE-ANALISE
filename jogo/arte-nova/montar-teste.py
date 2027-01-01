import base64
s=open('/home/user/CORTE-ANALISE/jogo/index.html',encoding='utf8').read()
T={n:'data:image/webp;base64,'+base64.b64encode(open('/home/user/CORTE-ANALISE/jogo/arte-nova/'+n+'.webp','rb').read()).decode() for n in['rei','arv','carvalho','pinho','seca','casa','pedra','tronco']}
js='''const PT={},PTS='''+str(T).replace("'",'"')+''';for(const k in PTS){const i=new Image();i.src=PTS[k];i.decode().then(()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const y=c.getContext('2d');y.filter=({rei:'brightness(1.4) saturate(1.1)',arv:'brightness(1.3) saturate(1.1)',carvalho:'brightness(1.5) saturate(1.45)',pinho:'brightness(1.55) saturate(1.4)'})[k]||'brightness(1.35) saturate(1.15)';y.drawImage(i,0,0);PT[k]=c;if(k==='carvalho'){const o=document.createElement('canvas');o.width=i.width;o.height=i.height;const x=o.getContext('2d');x.filter='sepia(.55) hue-rotate(-22deg) saturate(2.2) brightness(1.45)';x.drawImage(i,0,0);PT.outono=o}})}
const PMAP={oak1:['carvalho',1.3],oak2:['carvalho',1.35],oakA:['carvalho',1.3],oakO:['outono',1.25],pine:['pinho',1.25],dead:['seca',1.25],rockM:['pedra',1.5],log:['tronco',2]};
/* desenha em faixas para o corpo ondular */
function ptWave(im,w,h,amp,fr,t,top,n=26){const ih=im.height,sh=ih/n;for(let i=0;i<n;i++){const u=1-(i+.5)/n,k=top?u*u:1-Math.abs(u-.4),dx=Math.sin(t*fr+u*4.5)*amp*k,sw=1+(top?0:Math.cos(t*fr*1.3+u*6)*.012);g.drawImage(im,0,i*sh,im.width,Math.min(sh+1,ih-i*sh),-w/2*sw+dx,-h+i*h/n,w*sw,h/n+.8)}}
function ptKing(e,x,y,r,t,o){const im=PT.rei,c=e.cd<.7?(.7-Math.max(0,e.cd))/.7:0,q=rec(e,.45),w=Math.cos(q*9)*q,ho=c||q?0:Math.abs(Math.sin(t*2.6)),h=222,W=h*im.width/im.height;
 g.save();g.translate(x,y+r*.9);g.fillStyle='rgba(5,2,10,.5)';g.beginPath();g.ellipse(0,0,W*.47,17,0,0,TAU);g.fill();g.globalCompositeOperation='lighter';GL(0,-70,150,'#8a3ae0',.16+.5*c);g.globalCompositeOperation='source-over';g.globalAlpha=1;
 g.translate(c?Math.sin(t*60)*2.4*c:0,0);const sq=c||q?0:Math.cos(t*5.2)*.035;g.scale(1+sq+.13*c-.13*w,1-sq-.15*c+.17*w+ho*.02);ptWave(im,W,h,3.4,2.4,t);
 g.globalCompositeOperation='lighter';const k=.5+.2*Math.sin(t*3)+.6*c;GL(-W*.055,-h*.79,20,'#ff3a1a',k);GL(W*.13,-h*.79,20,'#ff3a1a',k);if(o.flash){g.globalAlpha=.45;g.drawImage(im,-W/2,-h,W,h)}g.restore();g.globalAlpha=1}
function ptTree(e,x,y,r,t,o){const im=PT.arv,s=e.st==='slam',q=s?1-Math.max(0,e.tm)/1.1:0,up=s?(q<.88?Math.sin(q/.88*Math.PI/2):1-(q-.88)/.12):0,k=rec(e,.45),w=Math.cos(k*9)*k,h=300,W=h*im.width/im.height;
 g.save();g.translate(x,y+r*.9);g.fillStyle='rgba(4,2,8,.5)';g.beginPath();g.ellipse(0,0,W*.42,20,0,0,TAU);g.fill();g.translate(s?Math.sin(t*55)*2.2*q:0,-up*26-Math.abs(Math.sin(t*3))*2);g.scale(1+.08*w,1+.06*up-.1*w);ptWave(im,W,h,5,1.3,t,1);
 g.globalCompositeOperation='lighter';const gl=.45+.15*Math.sin(t*2.2)+.5*up;GL(-W*.035,-h*.745,17,'#ffa030',gl);GL(W*.06,-h*.745,17,'#ffa030',gl);if(o.flash){g.globalAlpha=.4;g.drawImage(im,-W/2,-h,W,h)}g.restore();g.globalAlpha=1}
function ptHouse(H){const im=PT.casa,w=(H.w+34)*1.1,h=w*im.height/im.width,cx=H.x+H.w/2,b=H.y+H.d+12;g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(cx,b-12,w*.5,16,0,0,TAU);g.fill();if(H.h>.5){g.save();g.translate(cx,0);g.scale(-1,1);dI(im,-w/2,b-h,w,h);g.restore()}else dI(im,cx-w/2,b-h,w,h);const s=H.h>.5?-1:1;g.globalCompositeOperation='lighter';GL(cx+s*w*.2,b-h*.27,46,'#ffb050',.34+.06*Math.sin(st.t*3+H.sm));g.globalCompositeOperation='source-over';g.globalAlpha=1}
'''
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70]);s=s.replace(a,b)
r("function drawProp(q){const c=sprite(q.s),kk=c.k||1,h=c.height/kk*q.sc,w=c.width/kk*q.sc;","function drawProp(q){const c0=sprite(q.s),pm=PMAP[q.s],c=pm&&PT[pm[0]]||c0,kk=c0.k||1,h=c0.height/kk*q.sc*(c===c0?1:pm[1]),w=c===c0?c.width/kk*q.sc:h*c.width/c.height;")
r("function drawKing(e,x,y,r,t,o){",js+"function drawKing(e,x,y,r,t,o){if(PT.rei)return ptKing(e,x,y,r,t,o);")
r("function drawTreeAct(e,x,y,r,t,o){","function drawTreeAct(e,x,y,r,t,o){if(PT.arv)return ptTree(e,x,y,r,t,o);")
r("function drawHouse(H){","function drawHouse(H){if(PT.casa)return ptHouse(H);")
a='hot?.ready?hot.ready(boot)';H="window.__lm=()=>st;window.__add=(...a)=>addEnemy(...a);"
s=s.replace(a,H+a,1);open('novo.html','w',encoding='utf8').write(s)
v=open('/home/user/CORTE-ANALISE/jogo/index.html',encoding='utf8').read().replace(a,H+a,1);open('velho.html','w',encoding='utf8').write(v)
