/* Rascunho do novo desenho do Nyxar. Ainda não faz parte do jogo: usa funções do index.html (GL, dI, mkC, hash, star4). */
/* ================= Nyxar redesenhado ================= */
const NX={};
const nxQ=(a,b,c,n=10)=>{const P=[];for(let i=0;i<=n;i++){const u=i/n,w=1-u;P.push([w*w*a[0]+2*w*u*b[0]+u*u*c[0],w*w*a[1]+2*w*u*b[1]+u*u*c[1]])}return P};
/* forma que afina ao longo de uma curva */
function nxT(x,P,w0,w1,off=0){const n=P.length-1,L=[],R9=[];for(let i=0;i<=n;i++){const a=P[Math.max(0,i-1)],b=P[Math.min(n,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,w=(w0+(w1-w0)*i/n)/2+off;L.push([P[i][0]-dy/l*w,P[i][1]+dx/l*w]);R9.push([P[i][0]+dy/l*w,P[i][1]-dx/l*w])}x.beginPath();L.forEach((p,i)=>x[i?'lineTo':'moveTo'](p[0],p[1]));const e=P[n],d=P[n-1],el=Math.hypot(e[0]-d[0],e[1]-d[1])||1;x.lineTo(e[0]+(e[0]-d[0])/el*(w1/2+off),e[1]+(e[1]-d[1])/el*(w1/2+off));for(let i=n;i>=0;i--)x.lineTo(R9[i][0],R9[i][1]);x.closePath();x.fill()}
const nxC=(w,h,ox,oy,K,fn)=>{const[c,x]=mkC(w*K,h*K);x.scale(K,K);x.translate(ox,oy);x.lineJoin=x.lineCap='round';fn(x);c.kk=K;c.ox=ox;c.oy=oy;c.w0=w;c.h0=h;return c};
const nxI=c=>dI(c,-c.ox,-c.oy,c.w0,c.h0,1.2);
/* textura de pintura: salpica tons por cima do que já existe */
function nxTex(x,X,Y,W2,H2,n,cs,al,s){x.save();x.globalCompositeOperation='source-atop';for(let i=0;i<n;i++){x.globalAlpha=al*hash(i,s+3);x.fillStyle=cs[i%cs.length];x.beginPath();x.ellipse(X+hash(i,s)*W2,Y+hash(s,i)*H2,1+hash(i,s+1)*5,.8+hash(i,s+2)*2,hash(s+4,i)*3,0,TAU);x.fill()}x.restore()}
/* galhadas */
function nxAntlers(ph){return NX['a'+ph]||(NX['a'+ph]=nxC(260,190,130,168,3,x=>{const tip=ph===3?'#ffd0a0':'#efe4ff',mid=ph===3?'#b8586a':'#9a78d0';for(const s of[-1,1]){const M=nxQ([s*13,-6],[s*66,-34],[s*58,-124],18),B=[[M,13,2.5],[nxQ(M[5],[M[5][0]+s*22,M[5][1]-6],[M[5][0]+s*42,M[5][1]-34]),7.5,1.4],[nxQ(M[8],[M[8][0]-s*16,M[8][1]-12],[M[8][0]-s*20,M[8][1]-44]),7,1.4],[nxQ(M[11],[M[11][0]+s*20,M[11][1]-8],[M[11][0]+s*37,M[11][1]-42]),6.5,1.2],[nxQ(M[14],[M[14][0]-s*12,M[14][1]-8],[M[14][0]-s*18,M[14][1]-34]),5,1]];
  if(ph===3&&s>0)B.length=3;
  for(const[P,a,b]of B){x.fillStyle='#0a0414';nxT(x,P,a,b,2.4)}for(const[P,a,b]of B){const gr=x.createLinearGradient(0,-150,0,0);gr.addColorStop(0,tip);gr.addColorStop(.45,mid);gr.addColorStop(1,'#3a1f68');x.fillStyle=gr;nxT(x,P,a,b)}
  for(const[P,a,b]of B){x.fillStyle='rgba(255,250,255,.34)';nxT(x,P.map(p=>[p[0]-a*.22,p[1]-a*.05]),a*.24,b*.3)}x.strokeStyle='rgba(12,4,26,.5)';x.lineWidth=1;for(const[P,a]of B)for(let i=1;i<P.length-2;i+=2){x.beginPath();x.moveTo(P[i][0]-a*.3,P[i][1]);x.lineTo(P[i+1][0]+a*.18,P[i+1][1]+1);x.stroke()}}}))}
/* máscara de osso */
function nxMask(ph){return NX['m'+ph]||(NX['m'+ph]=nxC(110,130,55,55,4,x=>{
 const H9=[[0,-41],[13,-43],[26,-35],[33,-20],[31,-7],[36,2],[25,8],[20,22],[14,40],[7,55],[0,62]],pa=(g2=1)=>{x.beginPath();H9.forEach((p,i)=>x[i?'lineTo':'moveTo'](p[0]*g2,p[1]));for(let i=H9.length-1;i>=0;i--)x.lineTo(-H9[i][0]*g2,H9[i][1]);x.closePath()};
 x.fillStyle='#07020f';x.strokeStyle='#07020f';x.lineWidth=6;pa();x.stroke();x.fill();
 let gr=x.createLinearGradient(-20,-42,16,60);gr.addColorStop(0,'#fffdf6');gr.addColorStop(.4,'#ece2f2');gr.addColorStop(.75,'#b8a2d8');gr.addColorStop(1,'#6a5298');x.fillStyle=gr;pa();x.fill();x.save();pa();x.clip();nxTex(x,-40,-45,80,110,130,['#ffffff','#6a5a9a','#b8a6da','#40306a'],.22,5);
 // volume: testa, maçãs do rosto e focinho
 for(const s of[-1,1]){gr=x.createLinearGradient(s*36,0,s*8,0);gr.addColorStop(0,'rgba(34,14,68,.85)');gr.addColorStop(1,'rgba(34,14,68,0)');x.fillStyle=gr;x.fillRect(s>0?6:-40,-46,34,112);x.fillStyle='rgba(255,252,255,.55)';x.beginPath();x.moveTo(s*6,-34);x.quadraticCurveTo(s*22,-34,s*28,-20);x.quadraticCurveTo(s*18,-27,s*5,-26);x.fill();x.fillStyle='rgba(40,18,76,.55)';x.beginPath();x.moveTo(s*9,9);x.quadraticCurveTo(s*20,16,s*18,30);x.lineTo(s*11,44);x.quadraticCurveTo(s*14,24,s*9,9);x.fill()}
 x.fillStyle='rgba(255,252,255,.5)';x.beginPath();x.moveTo(-3,-6);x.lineTo(3,-6);x.lineTo(1.6,34);x.lineTo(-1.6,34);x.fill();x.restore();
 // órbitas dos olhos
 for(const s of[-1,1]){x.fillStyle='#05010b';x.beginPath();x.moveTo(s*5,-3);x.quadraticCurveTo(s*13,-19,s*29,-19);x.quadraticCurveTo(s*29,-5,s*19,2);x.quadraticCurveTo(s*10,5,s*5,-3);x.fill();x.strokeStyle='rgba(255,250,255,.65)';x.lineWidth=1.3;x.beginPath();x.moveTo(s*6,-7);x.quadraticCurveTo(s*14,-22,s*30,-21);x.stroke();
  x.fillStyle='#0a0416';x.beginPath();x.moveTo(s*2.4,19);x.quadraticCurveTo(s*7,24,s*5.500,32);x.quadraticCurveTo(s*2.5,29,s*2.4,19);x.fill()}
 // terceiro olho fechado
 x.fillStyle='#05010b';x.beginPath();x.moveTo(0,-37);x.quadraticCurveTo(6,-28,0,-17);x.quadraticCurveTo(-6,-28,0,-37);x.fill();
 // dentes e boca
 x.strokeStyle='#160830';x.lineWidth=2;x.beginPath();x.moveTo(-14,41);x.quadraticCurveTo(0,47,14,41);x.stroke();for(let i=-3;i<=3;i++){x.fillStyle='#f6f0ff';x.beginPath();x.moveTo(i*3.6-1.6,43.5-Math.abs(i)*.5);x.lineTo(i*3.6+1.600,43.5-Math.abs(i)*.5);x.lineTo(i*3.5,50.500-Math.abs(i)*1.5);x.fill()}
 // runas gravadas
 x.strokeStyle='rgba(106,42,224,.75)';x.lineWidth=1.4;for(const s of[-1,1]){x.beginPath();x.moveTo(s*24,-29);x.lineTo(s*17,-33);x.lineTo(s*13,-28);x.moveTo(s*27,3);x.lineTo(s*22,11);x.lineTo(s*25,5);x.stroke()}
 // rachaduras por fase
 const cr=(P,w)=>{x.strokeStyle='#07020f';x.lineWidth=w;x.beginPath();P.forEach((p,i)=>x[i?'lineTo':'moveTo'](p[0],p[1]));x.stroke();x.strokeStyle=ph===3?'#ff9a5a':'#c08aff';x.lineWidth=w*.4;x.stroke()};
 cr([[20,-38],[16,-30],[19,-24]],1.8);if(ph>1){cr([[-12,-42],[-9,-33],[-15,-25],[-11,-18]],3);cr([[24,6],[16,12],[19,22],[10,30],[12,42]],3);cr([[-30,-2],[-22,6],[-24,14]],2.4)}
 if(ph===3){x.globalCompositeOperation='destination-out';x.beginPath();x.moveTo(3,-46);x.lineTo(8,-34);x.lineTo(4,-26);x.lineTo(10,-20);x.lineTo(7,-12);x.lineTo(14,-3);x.lineTo(9,6);x.lineTo(16,12);x.lineTo(40,10);x.lineTo(44,-46);x.fill();x.globalCompositeOperation='source-over';x.strokeStyle='#ffb070';x.lineWidth=1.6;x.beginPath();x.moveTo(4,-42);x.lineTo(8,-34);x.lineTo(4,-26);x.lineTo(10,-20);x.lineTo(7,-12);x.lineTo(14,-3);x.lineTo(9,6);x.lineTo(16,12);x.lineTo(27,9);x.stroke()}}))}
/* tronco: ombreiras de espinho, manto e abertura das costelas */
function nxBody(){return NX.b||(NX.b=nxC(250,225,125,135,3,x=>{
 const cl=()=>{x.beginPath();x.moveTo(0,-84);x.bezierCurveTo(34,-86,62,-76,84,-52);x.bezierCurveTo(70,-34,52,-22,46,2);x.bezierCurveTo(50,28,70,48,84,72);x.lineTo(-84,72);x.bezierCurveTo(-70,48,-50,28,-46,2);x.bezierCurveTo(-52,-22,-70,-34,-84,-52);x.bezierCurveTo(-62,-76,-34,-86,0,-84);x.closePath()};
 // espinhos atrás dos ombros
 for(const s of[-1,1])for(const[a,b,l,w]of[[50,-72,48,15],[66,-62,52,15],[78,-50,42,13],[34,-78,34,12]]){const an=-Math.PI/2+s*(.25+a*.0105),P=nxQ([s*a,b+10],[s*a+Math.cos(an)*l*.5+s*7,b+Math.sin(an)*l*.45],[s*a+Math.cos(an)*l,b+Math.sin(an)*l]);x.fillStyle='#07020f';nxT(x,P,w,1.5,2.2);const gr=x.createLinearGradient(s*a,b,s*a+Math.cos(an)*l,b+Math.sin(an)*l);gr.addColorStop(0,'#1c0c38');gr.addColorStop(1,'#9a70e0');x.fillStyle=gr;nxT(x,P,w,1.500);x.fillStyle='rgba(230,210,255,.35)';nxT(x,P.map(p=>[p[0]-w*.2,p[1]]),w*.18,.6)}
 x.strokeStyle='#07020f';x.lineWidth=6;cl();x.stroke();let gr=x.createLinearGradient(0,-86,0,72);gr.addColorStop(0,'#4a2a86');gr.addColorStop(.35,'#25114a');gr.addColorStop(.8,'#0e0520');gr.addColorStop(1,'rgba(8,2,18,.75)');x.fillStyle=gr;cl();x.fill();x.save();cl();x.clip();nxTex(x,-90,-90,180,170,240,['#6a42b8','#0a0418','#3a1f70','#160a30'],.3,11);
 // dobras do manto e luz lilás de um lado
 for(let i=0;i<11;i++){const u=i/10*2-1,P=nxQ([u*26,-14],[u*40,24],[u*82,78]);x.fillStyle=i%2?'rgba(5,1,12,.6)':'rgba(120,78,200,.24)';nxT(x,P,3,13)}
 for(const s of[-1,1]){gr=x.createRadialGradient(s*52,-64,4,s*52,-60,40);gr.addColorStop(0,s<0?'rgba(206,170,255,.75)':'rgba(140,100,220,.42)');gr.addColorStop(1,'rgba(120,80,200,0)');x.fillStyle=gr;x.fillRect(-90,-96,180,90);for(let i=0;i<4;i++){x.strokeStyle='rgba(8,2,18,.65)';x.lineWidth=2;x.beginPath();x.moveTo(s*(20+i*13),-82+i*5);x.quadraticCurveTo(s*(34+i*13),-62+i*6,s*(30+i*11),-40+i*8);x.stroke();x.strokeStyle='rgba(196,160,255,.3)';x.lineWidth=1;x.beginPath();x.moveTo(s*(18.5+i*13),-82+i*5);x.quadraticCurveTo(s*(32.5+i*13),-62+i*6,s*(28.5+i*11),-40+i*8);x.stroke()}}
 // céu estrelado preso no manto
 for(let i=0;i<46;i++){x.globalAlpha=.35+.6*hash(i,8);x.fillStyle=i%5?'#e4d4ff':'#ffe6a8';x.beginPath();x.arc(-70+hash(i,3)*140,4+hash(3,i)*68,.5+hash(i,6)*1.100,0,TAU);x.fill()}x.globalAlpha=1;x.restore();
 x.globalCompositeOperation='destination-out';for(let i=0;i<26;i++){const X=-88+i*7,h=8+26*hash(i,17);x.beginPath();x.moveTo(X-5,80);x.lineTo(X,72-h);x.lineTo(X+5,80);x.fill()}gr=x.createLinearGradient(0,34,0,74);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.85)');x.fillStyle=gr;x.fillRect(-100,34,200,44);x.globalCompositeOperation='source-over';
 // abertura do peito
 x.fillStyle='#030008';x.beginPath();x.moveTo(0,-62);x.bezierCurveTo(28,-58,33,-28,21,-4);x.quadraticCurveTo(11,13,0,19);x.quadraticCurveTo(-11,13,-21,-4);x.bezierCurveTo(-33,-28,-28,-58,0,-62);x.fill();x.strokeStyle='#8a5ad8';x.lineWidth=1.6;x.stroke();
 // gola alta
 for(const s of[-1,1]){const co=()=>{x.beginPath();x.moveTo(s*4,-58);x.quadraticCurveTo(s*30,-70,s*44,-100);x.quadraticCurveTo(s*56,-78,s*40,-58);x.quadraticCurveTo(s*24,-46,s*4,-52);x.closePath()};x.strokeStyle='#07020f';x.lineWidth=5;co();x.stroke();gr=x.createLinearGradient(s*8,-50,s*46,-98);gr.addColorStop(0,'#140828');gr.addColorStop(1,'#8a5ad0');x.fillStyle=gr;co();x.fill();x.strokeStyle='rgba(226,204,255,.6)';x.lineWidth=1.200;x.beginPath();x.moveTo(s*12,-61);x.quadraticCurveTo(s*31,-70,s*43,-95);x.stroke()}}))}
/* mão enorme com garras: c = 0 aberta, 1 fechada */
function nxHand(x,y,s,rot,c,A,ph){g.save();g.translate(x,y);g.rotate(rot);g.scale(s,1);const F=[[-13,-7,-.5,27],[-5,-12,-.17,33],[5,-12,.13,32],[13,-7,.45,26],[17,7,1.15,20]],J=F.map(([a,b,an,l],i)=>{const k=c*(i===4?.5:1),wv=Math.sin(st.t*2.4+i*.9)*.05,a1=an+wv,a2=a1+k*1.05*(i<2?1:-1)*.9,P=[[a,b]];let px=a,py=b,an2=a1;for(const[q,m]of[[l*.42,0],[l*.36,1],[l*.44,2]]){an2=a1+(a2-a1)*m*1.05;px+=Math.sin(an2)*q*(1-k*.18);py-=Math.cos(an2)*q*(1-k*.18);P.push([px,py])}return P});
 g.globalAlpha=A;for(const o of[2.6,0]){g.fillStyle=o?'#05010c':'#2c1656';for(const P of J)nxT(g,P.slice(0,3),11,8,o);g.beginPath();g.ellipse(1,4,18+o,17+o,0,0,TAU);g.fill();}
 g.fillStyle='rgba(170,128,240,.5)';for(const P of J)nxT(g,P.slice(0,3).map(p=>[p[0]-2.4,p[1]]),2.6,1.6);g.beginPath();g.ellipse(-5,-1,8,9,-.4,0,TAU);g.fill();g.fillStyle='#120726';for(const P of J)for(const j of[1,2]){g.beginPath();g.arc(P[j][0],P[j][1],2.6,0,TAU);g.fill()}
 for(const P of J){g.fillStyle='#05010c';nxT(g,[P[2],P[3]],9.500,1,1.900);g.fillStyle=ph===3?'#ffd2a8':'#ece2ff';nxT(g,[P[2],P[3]],8,1);g.fillStyle='rgba(90,60,150,.5)';nxT(g,[[P[2][0]+1.8,P[2][1]],[P[3][0]+.4,P[3][1]]],3,.6)}
 g.globalCompositeOperation='lighter';GL(1,5,20,ph===3?'#ff7a3a':'#9a5aff',A*(.5+.3*Math.sin(st.t*5)));g.globalCompositeOperation='source-over';g.restore()}
/* corpo inteiro. o: ph fase 1-3, inh 0-1 devorando, cast {k,p}, look [x,y], fl flash */
function drawNyxar2(x,y,o){const t=st.t,ph=o.ph,A=o.a??1,bob=Math.sin(t*1.5)*5,inh=o.inh||0,S9=1.12,hot=ph===3,c1=hot?'#ff7a3a':'#8a4aff',c2=hot?'#ffd0a0':'#d8b8ff',br=Math.sin(t*1.9)*.012;g.save();g.translate(x,y+4);g.scale(S9,S9);g.lineCap='round';g.lineJoin='round';
 // poça de sombra
 g.globalAlpha=A;const pg=g.createRadialGradient(0,0,0,0,0,96);pg.addColorStop(0,'rgba(3,0,8,.85)');pg.addColorStop(.6,'rgba(12,3,28,.5)');pg.addColorStop(1,'rgba(12,3,28,0)');g.save();g.translate(0,46);g.scale(1,.36);g.fillStyle=pg;g.beginPath();g.arc(0,0,96,0,TAU);g.fill();g.restore();
 g.translate(0,bob-10);
 // eclipse atrás da cabeça
 g.save();g.translate(0,-140);g.scale(1.28,1.28);g.globalCompositeOperation='lighter';GL(0,0,120+8*Math.sin(t*2),c1,.5*A);for(let i=0;i<26;i++){const a=i/26*TAU+t*.12,l=58+(i%2?14:30)*(.7+.3*Math.sin(t*2.4+i*1.7));g.globalAlpha=(i%2?.35:.6)*A;g.fillStyle=i%3?c1:c2;g.beginPath();g.moveTo(Math.cos(a-.045)*52,Math.sin(a-.045)*52);g.lineTo(Math.cos(a)*l,Math.sin(a)*l);g.lineTo(Math.cos(a+.045)*52,Math.sin(a+.045)*52);g.fill()}g.globalCompositeOperation='source-over';g.globalAlpha=.94*A;g.fillStyle='#040009';g.beginPath();g.arc(0,0,53,0,TAU);g.fill();g.globalCompositeOperation='lighter';for(const[w,c,al]of[[7,c1,.5],[2.4,c2,1]]){g.strokeStyle=c;g.lineWidth=w;g.globalAlpha=al*A;for(let i=0;i<(hot?5:3);i++){const a=i/(hot?5:3)*TAU+t*.25;g.beginPath();g.arc(0,0,53,a,a+TAU/(hot?5:3)-(hot?.42:.22));g.stroke()}}g.restore();
 for(let i=0;i<6;i++){const a=i/6*TAU-t*.4,d=70+5*Math.sin(t*1.3+i*2);g.save();g.translate(Math.cos(a)*d*1.3,-140+Math.sin(a)*d*1.3);g.rotate(a+t*.6);g.globalAlpha=A;g.fillStyle='#05010c';g.beginPath();g.moveTo(-8,0);g.lineTo(0,-5);g.lineTo(9,0);g.lineTo(0,5);g.fill();g.fillStyle=i%2?c1:'#5a3a9a';g.beginPath();g.moveTo(-5.500,0);g.lineTo(0,-3);g.lineTo(6,0);g.lineTo(0,1);g.fill();g.restore()}
 // barra do manto em farrapos, viva
 for(const ly of[0,1])for(let i=0;i<13;i++){const u=i/12*2-1,ln=(ly?44:62)+18*hash(i,ly+3)+8*Math.sin(t*2+i*1.3),bx=u*(ly?74:80),by=(ly?56:48),P=nxQ([bx*.72,by-44],[bx*1.12+Math.sin(t*2.2+i+ly)*9,by+ln*.45],[bx*1.22+Math.sin(t*2.6+i*.9+ly*2)*17,by+ln*.92-Math.abs(u)*14],8);g.globalAlpha=(ly?1:.75)*A;g.fillStyle=ly?'#120828':'#2a1454';nxT(g,P,ly?21:17,1);if(ly){g.fillStyle='rgba(140,96,220,.35)';nxT(g,P.map(p=>[p[0]-4,p[1]]),2.5,.5)}}
 // segundo par de braços na fúria
 const look=o.look||[0,1],cs=o.cast||{},arm=(s,hx,hy,rot,cl,sc,back)=>{const sx=s*(back?40:52),sy=back?-44:-56,E=nxQ([sx,sy],[s*(Math.abs(hx)*.62+58),(sy+hy)*.5-26],[hx,hy+13*sc],14);for(const[c,w0,w1,al]of[['#05010c',31,27,1],['#2c1656',26,22,1],['rgba(150,104,228,.45)',7,5,1]]){g.globalAlpha=al*A*(back?.8:1);g.fillStyle=c;nxT(g,c[0]==='r'?E.map(p=>[p[0]-3,p[1]-2]):E,w0*sc,w1*sc)}g.save();g.translate(hx,hy);g.scale(sc,sc);nxHand(0,0,s,rot*s,cl,A*(back?.9:1),ph);g.restore()};
 if(ph>1)for(const s of[-1,1])arm(s,s*(96+7*Math.sin(t*1.7+s)),-96+8*Math.sin(t*1.4+s*2),-.35+.1*Math.sin(t*2+s),.25,.72,true);
 // mãos da frente conforme o golpe
 for(const s of[-1,1]){let hx=s*(104+6*Math.sin(t*1.3+s)),hy=-2+9*Math.sin(t*1.6+s*1.4),rot=.35+.08*Math.sin(t*1.8+s),cl=.35+.12*Math.sin(t*2+s);if(cs.k==='maos'){const u=cs.p<.72?cs.p/.72:1-(cs.p-.72)/.28*1.9;hy=-10-92*Math.max(-.5,u);hx=s*(100-10*u);rot=cs.p<.72?.1:2.75;cl=cs.p<.72?.05:.15}else if(cs.k==='lancas'){hx=s*(86+8*Math.sin(t*30)*.2)+look[0]*24;hy=-34+look[1]*30;rot=.9;cl=0}else if(inh){hx=s*(100+26*inh);hy=-46-14*inh+Math.sin(t*22+s)*1.5;rot=.62;cl=0}arm(s,hx,hy,rot,cl,1,false);if(cs.k){g.globalCompositeOperation='lighter';GL(hx,hy,34+8*Math.sin(t*14),c1,.75*A);g.globalCompositeOperation='source-over'}}
 // tronco
 g.save();g.scale(1+br+inh*.05,1-br);g.globalAlpha=A;nxI(nxBody());
 // luz devorada dentro do peito
 const pu=.8+.2*Math.sin(t*3.2),lit=.55+.45*inh+(hot?.25:0);g.globalCompositeOperation='lighter';GL(0,-24,(46+34*inh)*pu,'#ff9a2a',lit*A);GL(0,-24,(22+18*inh)*pu,'#fff0b0',A);for(let i=0;i<9;i++){const u=(t*.45+i/9)%1,a=i*2.4+t;GL(Math.cos(a)*16*(1-u),-24+Math.sin(a)*25*(1-u),4+2*(1-u),'#ffe08a',A*u)}g.globalAlpha=.9*A;g.fillStyle='#fffbe0';g.save();g.translate(0,-24);g.rotate(t*.7);star4(12*pu+9*inh,3);g.restore();g.globalCompositeOperation='source-over';
 // costelas por cima, que se abrem para engolir
 for(let i=0;i<5;i++)for(const s of[-1,1]){const yy=-52+i*13,w=(26-Math.abs(i-1.3)*4.5)*(1+inh*.35),P=nxQ([s*w,yy-5],[s*(w*.95),yy+8],[s*(4.500+inh*9),yy+7+i*.6],8);g.globalAlpha=A;g.fillStyle='#07020f';nxT(g,P,8,3,1.500);g.fillStyle='#c4b2e6';nxT(g,P,6.500,2);g.fillStyle='rgba(255,214,140,.7)';nxT(g,P.map(p=>[p[0]-s*1.2,p[1]+1.500]),2,1)}
 g.restore();
 // cabeça
 const nod=Math.sin(t*1.5+.6)*2+inh*-5,tw=look[0]*.07+Math.sin(t*.9)*.025;g.save();g.translate(look[0]*5,-104+nod);g.rotate(tw);if(hot)g.translate((Math.random()-.5)*1.2,(Math.random()-.5)*1.2);
 g.globalAlpha=A;g.save();g.translate(0,-30);nxI(nxAntlers(ph));g.restore();
 // capuz escuro atrás da máscara
 g.fillStyle='#07020f';g.beginPath();g.moveTo(0,-64);g.bezierCurveTo(20,-54,40,-42,41,-14);g.quadraticCurveTo(42,14,28,40);g.lineTo(-28,40);g.quadraticCurveTo(-42,14,-41,-14);g.bezierCurveTo(-40,-42,-20,-54,0,-64);g.fill();g.strokeStyle='#8a5ad8';g.lineWidth=1.8;g.stroke();
 if(hot){g.globalCompositeOperation='lighter';GL(17,-16,30,'#ff5a2a',A);GL(17,-16,13,'#fff0c0',A);g.globalCompositeOperation='source-over'}
 // mandíbula que abre
 const jaw=inh*17+(cs.k?4:0);if(jaw>1){g.globalAlpha=A;g.fillStyle='#05010b';g.beginPath();g.ellipse(0,40+jaw*.3,13,8+jaw*.7,0,0,TAU);g.fill();g.globalCompositeOperation='lighter';GL(0,42+jaw*.3,20*inh+6,'#ffb04a',A*.9);g.globalCompositeOperation='source-over'}
 g.save();g.translate(0,-jaw*.35);nxI(nxMask(ph));
 // olhos
 g.globalCompositeOperation='lighter';const bl=Math.sin(t*.8)>.985?.1:1,ec=hot?'#ff6a3a':'#c88aff';for(const s of[-1,1]){if(hot&&s>0)continue;const ex=s*17+look[0]*2.5,ey=-8+look[1]*2;GL(ex,ey,27,ec,A);GL(ex,ey,14,ec,A);g.globalAlpha=A;g.fillStyle='#fff';g.save();g.translate(ex,ey);g.rotate(s*-.42);g.beginPath();g.ellipse(0,0,7.500,3*bl,0,0,TAU);g.fill();g.restore();g.strokeStyle=ec;g.lineWidth=2.2;g.globalAlpha=.6*A;g.beginPath();g.moveTo(ex+s*6,ey-3);g.quadraticCurveTo(ex+s*20,ey-14-3*Math.sin(t*6+s),ex+s*(27+4*Math.sin(t*5)),ey-25);g.stroke()}
 const te=ph>1?1:.25+.75*Math.max(inh,cs.k?1:0);GL(0,-27,13*te+3,hot?'#ffd06a':'#ff5ac8',A*te);g.globalAlpha=A*te;g.fillStyle='#fff4ff';g.beginPath();g.ellipse(0,-27,2.3*te,7,0,0,TAU);g.fill();g.restore();g.globalCompositeOperation='source-over';g.restore();
 // luz sendo sugada
 if(inh){g.globalCompositeOperation='lighter';for(let i=0;i<26;i++){const u=(t*1.1+i*.137)%1,a=i*2.4+u*2.6,d=225*(1-u)+10,X=Math.cos(a)*d,Y=-24+Math.sin(a)*d*.8;GL(X,Y,9*(1-u*.4),i%3?'#ffd06a':'#fff6d0',inh*u*A);g.globalAlpha=.5*inh*u*A;g.strokeStyle='#ffc85a';g.lineWidth=2;g.beginPath();g.moveTo(X,Y);g.lineTo(Math.cos(a-.16)*(d+22),-24+Math.sin(a-.16)*(d+22)*.8);g.stroke()}g.globalCompositeOperation='source-over'}
 // fumaça e brasas
 g.globalCompositeOperation='lighter';for(let i=0;i<12;i++){const u=(t*.32+i/12)%1,a=i*2.4;GL(Math.cos(a)*(66+20*u)+Math.sin(t+i)*6,46-150*u,4+3*(1-u),hot?'#ff9a4a':'#b48aff',A*Math.sin(u*3.14)*.8)}
 if(o.fl){g.globalAlpha=.4*A;nxI(nxBody());g.translate(look[0]*5,-104+nod);nxI(nxMask(ph));GL(0,30,120,'#ffffff',.3)}
 g.restore();g.globalAlpha=1}
/* liga o desenho novo ao comportamento que já existe */
function nyxarDraw(e,x,y,t,f){const pl=st.pl,dx=pl.x-x,dy=pl.y-y,d=Math.hypot(dx,dy)||1;let cast=null;const V=st.voids.find(v=>v.t>=0&&v.t<v.warn+.35),L=st.lasers.some(l=>l.src===e);if(V)cast={k:'maos',p:c01(V.t/(V.warn+.35))};else if(L)cast={k:'lancas',p:0};let a=1,inh=e.st==='inhale'?c01((2-e.tm)/.45):0;e.inhS=(e.inhS||0)+(inh-(e.inhS||0))*.2;if(e.stunT>st.t&&Math.floor(st.t*12)%2===0)f=true;if(e.st==='tele')a=Math.max(.15,Math.min(1,e.tm/.8));
 drawNyxar2(x,y,{ph:e.ph2||1,inh:e.inhS>.02?e.inhS:0,cast,look:[dx/d,dy/d],fl:f,a})}
