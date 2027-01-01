import numpy as np,cv2,math
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import RBFInterpolator
Z=640;O=480
P={1:[(322,120),(275,165),(408,195),(300,211),(361,224),(318,238),(318,325),(256,280),(380,290),(258,388),(357,350),(300,555),(72,573),(570,573),(320,604),(160,555),(440,548),(122,450),(522,450),(195,295),(430,290)],
2:[(285,262),(240,290),(385,310),(272,370),(340,373),(298,402),(298,440),(224,420),(370,420),(228,482),(330,470),(300,555),(22,552),(592,565),(320,604),(120,560),(450,555),(60,470),(555,480),(190,348),(430,358)],
3:[(320,370),(245,400),(395,410),(285,466),(358,466),(320,490),(320,515),(240,496),(398,500),(245,530),(360,525),(325,555),(50,562),(606,558),(320,604),(150,560),(485,556),(110,490),(560,490),(190,425),(450,425),(72,520),(588,520),(95,478),(570,478)],
4:[(320,130),(262,160),(376,165),(305,183),(352,187),(325,198),(325,262),(275,232),(376,232),(315,332),(395,300),(345,500),(75,583),(565,580),(320,604),(205,558),(440,555),(170,450),(490,450),(215,275),(425,280),(70,320),(570,320),(140,225),(505,225)],
5:[(320,92),(282,120),(376,125),(300,140),(348,142),(320,155),(320,245),(276,200),(365,200),(290,310),(375,275),(322,460),(115,582),(525,580),(320,604),(225,560),(405,558),(205,440),(440,440),(215,240),(420,240),(150,110),(495,110),(220,45),(428,45)],
6:[(490,170),(465,185),(545,220),(458,214),(488,220),(470,242),(470,320),(428,270),(516,275),(382,350),(435,380),(330,490),(100,582),(535,582),(320,604),(215,562),(418,558),(190,420),(455,430),(290,270),(560,260),(345,95),(615,200),(480,75),(580,165)]}
P={k:np.array(v,float) for k,v in P.items()}
raw=np.array(Image.open('q/rei.png').convert('RGB'))
I={}
for k in P:
    a=np.array(Image.open(f'q/r{k}.png')).astype(np.float32);al=a[...,3]/255
    # brilhos brancos no meio do corpo viraram furinhos: tapa os pequenos
    hole=nd.binary_fill_holes(al>.5)&(al<.97);lab,n=nd.label(hole);sz=nd.sum(hole,lab,range(n+1));small=(sz<170)&(np.arange(n+1)>0);m=small[lab]
    bl=cv2.dilate(a[...,:3]*(al>.97)[...,None],np.ones((7,7)));a[...,:3][m]=bl[m]*.92+20;al[m]=1;I[k]=np.dstack([a[...,:3]/255*al[...,None],al])
A=np.array([(x,y) for x in(-60,160,320,480,700) for y in(-60,)]+[(x,y) for x in(-60,700) for y in(160,380,615)]+[(x,690) for x in(-60,160,320,480,700)],float)
gy,gx=np.mgrid[0:Z:41j,0:Z:41j];G=np.c_[gx.ravel(),gy.ravel()]
def warp(im,src,dst):
    f=RBFInterpolator(np.r_[dst,A],np.r_[src,A],kernel='thin_plate_spline',smoothing=3)(G).reshape(41,41,2).astype(np.float32);m=cv2.resize(f,(Z,Z),interpolation=cv2.INTER_CUBIC)
    return cv2.remap(im,m[...,0],m[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
ss=lambda u:u*u*(3-2*u)
def mid(a,b,u,w=None,off=None):
    n=min(len(P[a]),len(P[b]));p,q=P[a][:n],P[b][:n];t=p*(1-u)+q*u+(0 if off is None else off[:n]);w=ss(u) if w is None else w
    r=warp(I[a],p,t) if w<.999 else 0
    if w>.001:r=r*(1-w)+warp(I[b],q,t)*w
    return r
def out(im):
    im=np.clip(cv2.resize(im,(O,O),interpolation=cv2.INTER_AREA),0,1);al=im[...,3:];return Image.fromarray((np.dstack([np.clip(im[...,:3]/np.maximum(al,1e-3),0,1),al])*255).astype('uint8'))
def folha(fr,n,c=6):
    S=Image.new('RGBA',(O*c,O*((len(fr)+c-1)//c)))
    for i,f in enumerate(fr):S.paste(f,(i%c*O,i//c*O))
    S.save(f'q/s-rei-{n}.webp',quality=87,method=4);b=Image.new('RGB',S.size,(60,95,78));b.paste(S,(0,0),S);b.resize((O*c*2//3,S.height*2//3)).save(f'q/v-rei-{n}.png')
if __name__=='__main__':
    g=[]
    for a,b,n in((1,2,3),(2,3,3),(3,4,4),(4,5,3),(5,6,3),(6,3,4)):
        for i in range(n):
            u=i/n;g.append(out(mid(a,b,u,w=(float(u>=.5) if (a,b) not in((1,2),(2,3)) else None))))
    g.append(out(I[3]));print('golpe',len(g));folha(g,'golpe')
    w=[];n=18
    for i in range(n):
        u=i/n;s=math.sin(2*math.pi*u);m=.42*(.5-.5*math.cos(4*math.pi*u))
        off=np.zeros((21,2));y=(604-(P[1]*(1-m)+P[2]*m)[:,1])/480;lag=math.sin(2*math.pi*(u-.09)*1)
        off[:,0]=s*52*y+lag*26*y*y;off[:,1]=-abs(s)*-6*y
        off[12]=[-44*max(0,-s),0];off[13]=[44*max(0,s),0];off[17,0]-=16*max(0,-s);off[18,0]+=16*max(0,s)
        k=math.sin(2*math.pi*(u-.2));off[9]+=[-30*k,11*math.cos(4*math.pi*u)];off[10]+=[-12*k,0];off[11]+=[9*k,0];off[0]+=[lag*5,0]
        off[6]+=[0,10*max(0,math.sin(2*math.pi*u+1))]
        w.append(out(mid(1,2,m,w=0,off=off)))
    folha(w,'anda')
