import numpy as np,json,io,base64
from PIL import Image,ImageFilter
from scipy import ndimage as nd
src=open('corta.py').read();exec(src[:src.index('salva(Image')])
raw=np.array(Image.open('2.png').convert('RGB'));A=cut(raw);rng=np.random.default_rng(4)
F=raw.astype(float)
verde=(F[...,1]>F[...,2]+14)&(F[...,1]>F[...,0]*.98)
def st(n,x0,y0,x1,y1,mx,modo=None,poly=None):
    a=A[y0:y1,x0:x1].copy()
    if modo=='verde':
        v=nd.binary_closing(verde[y0:y1,x0:x1],iterations=1);l,k=nd.label(v);s=nd.sum(v,l,range(k+1));v=(s>70)[l]&(l>0);m=nd.gaussian_filter(nd.binary_dilation(v,iterations=1).astype(float),.6);a[...,3]=(a[...,3]*np.clip(m*1.2,0,1)).astype('uint8')
    if modo=='ciano':
        f=F[y0:y1,x0:x1];v=(f[...,2]>f[...,0]+11)&(f.mean(2)>95);v=nd.binary_closing(v,iterations=2);l,k=nd.label(v);s=nd.sum(v,l,range(k+1));v=(s>60)[l]&(l>0);a[...,:3]=f.astype('uint8');a[...,3]=(255*np.clip(nd.gaussian_filter(nd.binary_dilation(v,iterations=1).astype(float),.7)*1.15,0,1)).astype('uint8')
    if poly:
        from PIL import ImageDraw
        M=Image.new('L',(x1-x0,y1-y0));ImageDraw.Draw(M).polygon([(x-x0,y-y0) for x,y in poly],fill=255);a[...,3]=(a[...,3]*(np.array(M.filter(ImageFilter.GaussianBlur(1.5)))/255)).astype('uint8')
    if modo=='elipse':
        h,w=a.shape[:2];Y,X=np.mgrid[0:h,0:w];d=((X-w/2)/(w/2))**2+((Y-h/2)/(h/2))**2;a[...,3]=(a[...,3]*np.clip((1-d)*3.2,0,1)).astype('uint8')
    al=a[...,3]>60;l,k=nd.label(al);s=nd.sum(al,l,range(k+1));a[...,3]=np.where((s>40)[l]|~al,a[...,3],0)
    im=Image.fromarray(a);im=im.crop(im.getchannel('A').point(lambda v:255 if v>40 else 0).getbbox());k=mx/max(im.size);im=im.resize((max(1,round(im.width*k)),max(1,round(im.height*k))),Image.LANCZOS);return n,im
S=[st('feto',990,822,1118,990,110,'verde',[(1000,825),(1110,850),(1112,925),(1085,945),(1066,985),(1040,985),(1005,940)]),st('feto2',862,1032,1018,1208,110,'verde',[(865,1090),(900,1050),(1010,1035),(1016,1140),(985,1172),(940,1205),(880,1170)]),
 st('folhas',1000,1215,1108,1278,76,'verde'),st('ramo',706,1034,790,1152,72,None,[(706,1034),(760,1034),(778,1090),(778,1118),(740,1124),(706,1124)]),st('ramo2',1222,1100,1284,1172,56,None,[(1284,1100),(1284,1130),(1250,1158),(1236,1158),(1238,1120),(1262,1100)]),
 st('pedra1',718,1150,816,1214,72,None,[(720,1192),(735,1160),(790,1156),(814,1184),(806,1214),(760,1212)]),st('pedra2',806,1158,962,1254,104,'elipse'),st('pedra3',1110,1180,1206,1258,76,'elipse'),
 st('cog1',1796,1106,1886,1174,70,'ciano'),st('cog2',1624,862,1722,930,76,'ciano'),st('cog3',1572,930,1630,980,50,'ciano'),st('cog4',1730,922,1802,984,60,'ciano'),
 st('mato2',462,1165,612,1236,104,None,[(466,1212),(482,1178),(530,1168),(580,1184),(606,1196),(575,1214),(545,1214),(500,1228)]),st('mato3',86,1104,150,1210,70,None,[(84,1208),(92,1106),(126,1108),(126,1196)])]
k=Image.open('rei.png').convert('RGBA')
# textura: remendos macios, girados, em volta fechada
def tile(fontes,N=512,n=900,r0=34,r1=70):
    T=np.zeros((N,N,3));W=np.zeros((N,N,1))
    P=[]
    for x0,y0,x1,y1 in fontes:P.append(F[y0:y1,x0:x1])
    for i in range(n):
        p=P[rng.integers(len(P))];r=int(rng.integers(r0,r1));h,w=p.shape[:2];r=min(r,h//2-1,w//2-1);cy=rng.integers(r,h-r);cx=rng.integers(r,w-r);q=p[cy-r:cy+r,cx-r:cx+r]
        q=np.rot90(q,rng.integers(4));q=q[:,::-1] if rng.random()<.5 else q
        im=Image.fromarray(q.astype('uint8')).rotate(rng.uniform(-45,45),Image.BICUBIC);q=np.array(im).astype(float)
        Y,X=np.mgrid[-r:r,-r:r]/r;d=np.sqrt(X**2+Y**2)+.16*np.sin(np.arctan2(Y,X)*5+i);m=np.clip((.9-d)/.42,0,1)[...,None]
        y,x=rng.integers(N,size=2);iy=(np.arange(2*r)+y)%N;ix=(np.arange(2*r)+x)%N;g=np.ix_(iy,ix);T[g]=T[g]*(1-m)+q*m;W[g]=np.maximum(W[g],m)
    L=T.mean(2);low=nd.gaussian_filter(L,26,mode='wrap');T=T*.55+L[...,None]*.45;D=T-low[...,None];D-=D.mean((0,1));D/=np.abs(D).mean()/11
    return Image.fromarray(np.clip(128+D,0,255).astype('uint8'))
mus=tile([(842,822,946,936),(770,930,836,1050),(1108,900,1162,984),(230,120,430,220),(330,60,470,160)]);roc=tile([(868,1000,1000,1118),(1036,1010,1120,1140),(880,1180,940,1240),(1118,1060,1200,1150),(1700,1000,1880,1060)])
mus.save('chao/mus.png');roc.save('chao/roc.png')
out={}
def b64(im,q=88):
    b=io.BytesIO();im.save(b,'WEBP',quality=q,method=6);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
for n,im in S:out[n]=b64(im)
out['_mus']=b64(mus,80);out['_roc']=b64(roc,80);json.dump(out,open('chao/c.json','w'));print(sum(map(len,out.values()))//1024,'KB')
V=Image.new('RGB',(1560,900),(26,52,42));x=10;y=10
for n,im in S:
    if x+im.width>1000:x=10;y+=135
    V.paste(im,(x,y),im);x+=im.width+16
V.paste(mus.resize((384,384)),(10,500));V.paste(roc.resize((384,384)),(410,500));t=Image.new('RGB',(512,512))
V.save('chao/v.png')
