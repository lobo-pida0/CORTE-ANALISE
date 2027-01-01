import re
J='/home/user/CORTE-ANALISE/jogo/index.html'
m=open('mapa.html',encoding='utf8').read();s=open(J,encoding='utf8').read()
def r(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]);s=s.replace(a,b)
def fn(name):  # função inteira da cópia de teste, por contagem de chaves
    i=m.index('function '+name+'(');k=m.index('{',m.index(')',i));d=0
    for j in range(k,len(m)):
        d+=(m[j]=='{')-(m[j]=='}')
        if d==0:return m[i:j+1]
# 1. carregador: só usa a pintura quando o arquivo chegou; enquanto isso vale o desenho antigo
load='''/* ---- arte pintada (pasta arte/): chega aos poucos; enquanto não chega, vale o desenho antigo ---- */
const PT={},PCI={},AG={},KG={};let PCH=false;const BTAM=.74;
const artI=n=>fetch('arte/'+n+'.webp').then(r=>{if(!r.ok)throw new Error(r.status);return r.blob()}).then(b=>new Promise((ok,no)=>{const u=URL.createObjectURL(b),i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);URL.revokeObjectURL(u);ok(c)};i.onerror=no;i.src=u}));
const ARV=['carvalho','carv2','outono','outono2','outono3','pinho','pinhoN','seca','secaN','pedra','pedraN','pedraD','tronco','casa'],MATO=['feto','feto2','folhas','ramo','ramo2','pedra1','pedra2','pedra3','pedra1N','pedra2N','pedra3N','pedra1D','pedra2D','pedra3D','cog1','cog4','mato2','mus','roc'];
Promise.all([...ARV.map(n=>artI(n).then(c=>{PT[n]=c})),...MATO.map(n=>artI(n).then(c=>{PCI[n]=c}))]).then(()=>{PCH=true;CHK.clear()}).catch(()=>{});
/* folhas de animação dos chefes: só perto da luta */
const artB={};function artBoss(q){if(artB[q])return;artB[q]=1;const[n,O]=q==='boss'?['rei',KG]:['arvore',AG];Promise.all(['anda','golpe'].map(k=>artI(n+'-'+k))).then(([a,b])=>{O.anda=a;O.golpe=b}).catch(()=>{setTimeout(()=>{artB[q]=0},15000)})}
function artWarm(){if(st.wave>=3)artBoss('boss');if(st.wave>=7)artBoss('tree');for(const e of st.en)if(e.type==='boss'||e.type==='tree')artBoss(e.type)}
'''
i=m.index("const PMAP={");pm=m[i:m.index("\n",i)]
kt=m[m.index("const KT="):m.index("function kKing(")];at=m[m.index("const AT="):m.index("function aTree(")]
bb=m[m.index("let BBt=-1"):m.index("\n",m.index("let BBt=-1"))]
pv="const pvar=n=>PCH?(n.endsWith('_')?PCI[n.slice(0,-1)]:PT[n]):null;\n"
ve=m[m.index("const VEL="):m.index("function drawProp(")]
pin=fn('pintaChao').replace('PCI._','PCI.')
dp=m[m.index("function drawProp("):m.index("/* enfeites pequenos")]
cl=fn('clima')
i=s.index("function drawProp(");j=s.index("/* enfeites pequenos",i);s=s[:i]+pm+"\n"+pv+ve+bb+"\n"+dp+s[j:]
s=s.replace("function makeChunk(cx,cy){",load+pin+"\nfunction makeChunk(cx,cy){",1)
# chão: paletas, menos risquinhos, textura no fim
for reg in('floresta','vila','deserto'):
    pass
i=m.index("const RAMP={");ramp=m[i:m.index("\n",m.index("deserto:{",i))];i=s.index("const RAMP={");s=s[:i]+ramp+s[s.index("\n",s.index("deserto:{",i)):]
r("for(let n=0;n<1500;n++){const u=rn()*GS2","for(let n=0;n<(PCH?620:1500);n++){const u=rn()*GS2")
i=s.index("function groundChunks(");j=s.rindex("return c}",0,i);s=s[:j]+"if(PCH)pintaChao(x,cx,cy,B,at,bb,pp,ww);\n "+s[j:]
a="if(b==='floresta'||b==='vila'){if(h<.2){const sw";i=m.index("if(b==='floresta'||b==='vila'){if(PCH&&");j=m.index("if(h<.2){const sw",i);r(a,m[i:j].replace('PCI._','PCI.')+"if(h<.2){const sw")
r("function lifeSky(cam,vw,vh){",cl+"\nfunction lifeSky(cam,vw,vh){");r(" lifeSky(cam,vw,vh);\n"," lifeSky(cam,vw,vh);if(PCH&&!fxLow)clima(cam,vw,vh);\n")
# chefes e casa
r("function drawKing(e,x,y,r,t,o){",kt+fn('kKing')+"\nfunction drawKing(e,x,y,r,t,o){if(KG.golpe)return kKing(e,x,y,r,t,o);")
r("function drawTreeAct(e,x,y,r,t,o){",at+fn('aTree')+"\nfunction drawTreeAct(e,x,y,r,t,o){if(AG.golpe)return aTree(e,x,y,r,t,o);")
r("function drawHouse(H){",fn('ptHouse')+"\nfunction drawHouse(H){if(PCH)return ptHouse(H);")
r(" if(playing&&w>=15)SFX.warm('nyxar');"," if(playing&&w>=15)SFX.warm('nyxar');if(playing)artWarm();")
open('final.html','w',encoding='utf8').write(s)
