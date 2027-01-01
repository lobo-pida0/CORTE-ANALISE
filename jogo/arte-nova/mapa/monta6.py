import json,subprocess
subprocess.run(['python3','monta5.py'],check=True)
s=open('dupla.html',encoding='utf8').read();C=json.load(open('chao/c.json'))
def r(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:80]);s=s.replace(a,b)
import re
# paleta mais funda, da mesma família da pintura
pal={"'#0b1f16','#12301f','#1c4229','#2c5a30','#3c6a34'":"'#0a1a18','#10251f','#173428','#224730','#315a38'","'#2c2719','#453a25','#5a4b30'":"'#2a251c','#43392a','#5a4d38'","'#0c2730','#123c48','#1d5560'":"'#071a24','#0d2c38','#174450'",
"'#19230f','#263319','#354522','#47572a','#596431'":"'#121a12','#1d2819','#2a3820','#3a4a29','#4b5a33'","'#37322a','#4c453a','#5e564a'":"'#26241f','#38342d','#4a453c'",
"'#3f2d1b','#583f26','#735433','#8f6b40','#a88350'":"'#2c2018','#453223','#5f4630','#7a5b3d','#93724c'"}
for a,b in pal.items():r(a,b)
js='const PCI={},PCS='+json.dumps(C)+''';let PCH=false;{const ks=Object.keys(PCS);Promise.all(ks.map(k=>{const i=new Image();i.src=PCS[k];return i.decode().then(()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');if(k[0]!=='_')x.filter=k.startsWith('cog')?'brightness(1.05)':k.startsWith('ramo')?'brightness(1.9) sepia(.5) hue-rotate(50deg)':'brightness(1.25) saturate(1.05)';x.drawImage(i,0,0);PCI[k]=c})})).then(()=>{for(const[n,f]of[['N','brightness(1.25) saturate(.35) hue-rotate(150deg)'],['D','sepia(.75) saturate(1.3) brightness(1.1)']])for(const k of['pedra1','pedra2','pedra3']){const o=PCI[k],c=document.createElement('canvas');c.width=o.width;c.height=o.height;const x=c.getContext('2d');x.filter=f;x.drawImage(o,0,0);PCI[k+n]=c}PCH=true;CHK.clear()})}
/* textura pintada por cima do bloco e, depois, plantas e pedras em posições fixas do mundo */
function pintaChao(x,cx,cy,B,at,bb,pp,ww){
 const seco=B[4]==='neve'||B[4]==='deserto';x.globalCompositeOperation='overlay';x.globalAlpha=seco?.5:.82;x.drawImage(seco?PCI._roc:PCI._mus,0,0);
 if(!seco){const[m,z]=mkC(GN-2,GN-2),im=z.createImageData(GN-2,GN-2);for(let j=0;j<GN-2;j++)for(let i=0;i<GN-2;i++)im.data[(j*(GN-2)+i)*4+3]=255*c01(pp[(j+1)*(GN+1)+i+1]*1.2)*(1-c01(ww[(j+1)*(GN+1)+i+1]*2));z.putImageData(im,0,0);const[q,y]=mkC(GS2,GS2);y.drawImage(m,0,0,GS2,GS2);y.globalCompositeOperation='source-in';y.drawImage(PCI._roc,0,0);x.globalAlpha=1;x.drawImage(q,0,0)}
 x.globalCompositeOperation='multiply';x.globalAlpha=.55;x.drawImage(PCI._roc,128,64,256,256,0,0,GS2,GS2);x.globalCompositeOperation='source-over';x.globalAlpha=1;
 const S=52,X0=cx*GS2,Y0=cy*GS2,L=[];for(let j=Math.floor((Y0-70)/S);j<=(Y0+GS2+110)/S;j++)for(let i=Math.floor((X0-90)/S);i<=(X0+GS2+90)/S;i++){
  const h=hash(i*3+11,j*5-7),wx=(i+.1+.8*hash(i+3,j-9))*S,wy=(j+.1+.8*hash(i-5,j+13))*S,b=bioAt(wx,wy),pt=pathAt(wx,wy,b),w=waterAt(wx,wy,b);if(w>.04)continue;const md=VN(wx/230,wy/230,61),v=hash(i+77,j-31);let k,sz=1;
  if(b==='floresta'||b==='vila'){if(pt>.5){if(h<.1)k=v<.5?'pedra1':'pedra3',sz=.36}
    else if(pt>.12){if(h<.55)k=v<.25?'mato2':v<.5?'pedra3':v<.7?'pedra1':'folhas',sz=.55+.2*v}
    else if(md>.58){if(h<.6)k=v<.34?'feto':v<.66?'feto2':v<.82?'folhas':'mato2',sz=.5+.35*hash(i,j+5)}
    else if(md<.3){if(h<.4)k=v<.16?'cog1':v<.26?'cog4':v<.6?'mato2':v<.8?'pedra2':'folhas',sz=.5+.25*hash(i,j+5)}
    else if(h<.3)k=v<.4?'folhas':v<.6?'ramo2':v<.72?'ramo':v<.85?'pedra3':'feto2',sz=.45+.3*hash(i,j+5)}
  else if(h<(md>.55?.1:.025)){k=['pedra1','pedra2','pedra3'][v*3|0]+(b==='neve'?'N':'D');sz=.4+.45*hash(i,j+5)}
  if(k)L.push([wy,wx,k,sz*.8,v>.5])}
 L.sort((a,b)=>a[0]-b[0]);for(const[wy,wx,k,sz,f]of L){const im=PCI[k],w=im.width*sz,h=im.height*sz,u=wx-X0,v=wy-Y0;x.fillStyle='rgba(0,0,0,.34)';x.beginPath();x.ellipse(u+2,v,w*.46,Math.max(2,h*.16),0,0,6.3);x.fill();if(k[0]==='c'&&k[1]==='o'){const gr=x.createRadialGradient(u,v-h*.5,2,u,v-h*.5,38);gr.addColorStop(0,'rgba(120,225,235,.30)');gr.addColorStop(1,'rgba(120,225,235,0)');x.fillStyle=gr;x.fillRect(u-40,v-h*.5-40,80,80)}x.save();x.translate(u,v);if(f)x.scale(-1,1);x.drawImage(im,-w/2,-h*.94,w,h);x.restore()}}
'''
r("function makeChunk(cx,cy){",js+"function makeChunk(cx,cy){")
r("for(let n=0;n<1500;n++){const u=rn()*GS2","for(let n=0;n<(PCH?620:1500);n++){const u=rn()*GS2")
i=s.index("function groundChunks(");j=s.rindex("return c}",0,i);s=s[:j]+"if(PCH)pintaChao(x,cx,cy,B,at,bb,pp,ww);\n "+s[j:]
# enfeites antigos que balançam
r("if(b==='floresta'||b==='vila'){if(h<.2){const sw","if(b==='floresta'||b==='vila'){if(PCH&&(h<.2||b==='floresta')){if(h<.02&&b==='floresta'){const gl=.5+.5*Math.sin(t*2+i*3+j),im=PCI[i&1?'cog1':'cog4'];GL(x,y-14,34,'#7fe6ee',.22+.18*gl);g.globalAlpha=1;dI(im,x-22,y-34,44,44*im.height/im.width)}continue}if(h<.2){const sw")
# mais coisas do cenário com a pintura, com variações de cor
r("const PMAP={oak1:['carvalho',1.3],oak2:['carvalho',1.35],oakA:['carvalho',1.3],oakO:['outono',1.25],","const PMAP={oak1:['carvalho',1.3],oak2:['carv2',1.45],oakA:['carv2',1.3],oakO:['outono',1.25,'outono2','outono3'],fern:['feto_',1.5,'feto2_'],pineS:['pinhoN',1.25],deadS:['secaN',1.25],deadD:['seca',1.25],rockN:['pedraN',1.5],rockD:['pedraD',1.5],")
r("function drawProp(q){const c0=sprite(q.s),pm=PMAP[q.s],c=pm&&PT[pm[0]]||c0","""const VPT={carv2:['carvalho','brightness(1.05) saturate(.72) hue-rotate(22deg)'],outono2:['carvalho','sepia(.55) hue-rotate(-27deg) saturate(1.45) brightness(.92)'],outono3:['carvalho','sepia(.45) hue-rotate(-5deg) saturate(1.25) brightness(1.02)'],pinhoN:['pinho','saturate(.45) brightness(1.5) hue-rotate(70deg)'],secaN:['seca','brightness(1.15) saturate(.5)'],pedraN:['pedra','saturate(.3) brightness(1.5) hue-rotate(120deg)'],pedraD:['pedra','sepia(.8) saturate(1.3) brightness(1.15)']};
const neva=(c,x)=>{/* neve acumulada na parte de cima de cada galho */const d=x.getImageData(0,0,c.width,c.height),a=d.data,W=c.width;for(let u=0;u<W;u++)for(let v=0,n=0;v<c.height;v++){const o=(v*W+u)*4;if(a[o+3]<90){n=0;continue}n++;if(n<9+6*Math.sin(u*.3)){const f=.8*(1-n/16);a[o]+=(232-a[o])*f;a[o+1]+=(242-a[o+1])*f;a[o+2]+=(252-a[o+2])*f}}x.putImageData(d,0,0)};
function pvar(n){if(PT[n])return PT[n];if(n.endsWith('_'))return PCI[n.slice(0,-1)];const V=VPT[n];if(!V||!PT[V[0]])return null;const o=PT[V[0]],c=document.createElement('canvas');c.width=o.width;c.height=o.height;const x=c.getContext('2d',{willReadFrequently:true});x.filter=V[1];x.drawImage(o,0,0);if(n.endsWith('N')){x.filter='none';neva(c,x)}return PT[n]=c}
const VEL=new Map();function velho(c){let d=VEL.get(c);if(!d){d=document.createElement('canvas');d.width=c.width;d.height=c.height;const x=d.getContext('2d');x.filter='brightness(.78) saturate(.72) contrast(1.12)';x.drawImage(c,0,0);VEL.set(c,d)}return d}
function drawProp(q){const c0=sprite(q.s),pm=PMAP[q.s];let c=c0;if(pm){const L=pm.filter(z=>typeof z==='string');c=pvar(L[hash(q.x|0,q.y|0)*L.length|0])||c0}else if(PCH)c=velho(c0)
 const old=c===c0||!pm,""")
s=s.replace(" const old=c===c0||!pm,,kk=c0.k||1,h=c0.height/kk*q.sc*(c===c0?1:pm[1]),w=c===c0?c.width/kk*q.sc:h*c.width/c.height;"," const old=c===c0||!pm,kk=c0.k||1,h=c0.height/kk*q.sc*(old?1:pm[1]),w=old?c0.width/kk*q.sc:h*c.width/c.height;")
# clima: luar em feixes e galhos escuros nos cantos
r(" lifeSky(cam,vw,vh);\n"," lifeSky(cam,vw,vh);if(PCH&&!fxLow)clima(cam,vw,vh);\n")
r("function lifeSky(cam,vw,vh){","""function clima(cam,vw,vh){const t=st.t,b=st.bio||'floresta';g.save();
 if(b==='floresta'||b==='vila'){g.globalCompositeOperation='lighter';for(let i=0;i<4;i++){const px=(((i*410-cam.x*.35)%(vw*2.6))+vw*2.6)%(vw*2.6)-vw*1.3,a=.045+.03*Math.sin(t*.4+i*2);g.save();g.translate(cam.x+px,cam.y-vh);g.rotate(.34);const w=150+60*(i%3);if(!PT.feixe){const[c,x]=mkC(64,128),im=x.createImageData(64,128);for(let v=0;v<128;v++)for(let u=0;u<64;u++){const o=(v*64+u)*4,d=(u-31.5)/32;im.data[o]=130;im.data[o+1]=190;im.data[o+2]=215;im.data[o+3]=255*Math.pow(Math.max(0,1-d*d),2.2)*Math.pow(1-v/128,1.1)}x.putImageData(im,0,0);PT.feixe=c}g.globalAlpha=a*3.4;g.drawImage(PT.feixe,-w/2,-60,w,vh*2.3);g.restore()}g.globalCompositeOperation='source-over'}
 g.restore();g.globalAlpha=1}
function lifeSky(cam,vw,vh){""")
# tamanho dos chefes em relação ao boneco
for fn in('kKing','aTree'):
    i=s.index('function '+fn+'(');j=s.index('g.save();g.translate(x,y+r*.9);',i);k=j+len('g.save();g.translate(x,y+r*.9);');s=s[:k]+'g.scale(BTAM,BTAM);'+s[k:]
r("const KG={},","const BTAM=.74,KG={},")
open('mapa.html','w',encoding='utf8').write(s)
