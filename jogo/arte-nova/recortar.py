import numpy as np
from PIL import Image
from scipy import ndimage as nd
def cut(a):
    a=a.astype(float);bd=np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3),a[:,:6].reshape(-1,3),a[:,-6:].reshape(-1,3)]);bg=np.median(bd,0)
    d=np.abs(a-bg).max(2);near=d<26
    lab,n=nd.label(near);e=set(lab[0])|set(lab[-1])|set(lab[:,0])|set(lab[:,-1]);e.discard(0)
    sz=nd.sum(near,lab,range(n+1));flat=nd.mean(d,lab,range(n+1))
    ok=np.zeros(n+1,bool);ok[list(e)]=1;ok|=(sz>5)&(flat<15);ok[0]=0   # vãos entre galhos
    B=ok[lab];edge=nd.binary_dilation(B,iterations=3)&~B
    # borda: quanto da cor é fundo; contorno é escuro, então mede pela luz
    al=np.ones(B.shape);al[B]=0;L=a.mean(2)/bg.mean();al[edge]=np.clip((1-L[edge])/.62,0,1);al=np.minimum(al,1)
    rgb=a.copy();m=(al>0)&(al<1);k=al[m][:,None];rgb[m]=np.clip((a[m]-bg*(1-k))/np.maximum(k,.05),0,255)
    L2,n2=nd.label(al>.3);s=nd.sum(al>.3,L2,range(n2+1));keep=s>120;keep[0]=0;al*=nd.binary_dilation(keep[L2],iterations=2)
    return np.dstack([rgb,al*255]).astype('uint8')
def salva(im,n,mx):
    b=im.getchannel('A').point(lambda v:255 if v>20 else 0).getbbox();im=im.crop(b);k=min(1,mx/max(im.size));im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS);im.save(n+'.webp',quality=88,method=6);im.save(n+'.png');print(n,im.size)
salva(Image.fromarray(cut(np.array(Image.open('1.png').convert('RGB')))),'rei',620)
salva(Image.fromarray(cut(np.array(Image.open('3.png').convert('RGB')))),'arv',760)
p=Image.fromarray(cut(np.array(Image.open('2.png').convert('RGB'))));w,h=p.size
for i,n in enumerate(['carvalho','pinho','seca','casa','pedra','tronco']):
    x,y=i%3,i//3;salva(p.crop((x*w//3,y*h//2+(18 if y else 0),(x+1)*w//3,(y+1)*h//2+(18 if not y else 0))),n,460 if i!=3 else 520)
S=Image.new('RGB',(1500,1000),(30,58,40));X=10
for i,n in enumerate(['rei','arv','carvalho','pinho','seca','casa','pedra','tronco']):
    im=Image.open(n+'.png');im.thumbnail((365,480));S.paste(im,(5+(i%4)*373,10+(i//4)*500),im)
S.save('folha.png')
