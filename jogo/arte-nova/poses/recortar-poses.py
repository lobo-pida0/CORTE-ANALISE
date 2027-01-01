import sys;sys.argv=['x']
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src=open('corta.py').read();exec(src[:src.index('salva(Image')])
Z=520
def cut(a):
    a=a.astype(float);bg=np.median(np.concatenate([a[:8].reshape(-1,3),a[-8:].reshape(-1,3)]),0)
    mn=a.min(2);mx=a.max(2);sat=(mx-mn)/np.maximum(mx,1)
    k=np.clip((mn-62)/60,0,1)*np.clip((.34-sat)/.12,0,1)   # quanto parece fundo claro e sem cor
    al=1-k*np.clip(1-(bg.mean()-a.mean(2))/(bg.mean()-62),0,1)**.55
    al=np.clip((al-.22)/.66,0,1);q=al[...,None]
    rgb=np.where((q>.02)&(q<1),np.clip((a-bg*(1-q))/np.maximum(q,.15),0,255),a)
    edge=nd.binary_dilation(al<.5,iterations=2)&(al>0);L=rgb.mean(2);f=np.where(edge&(L>95),95/np.maximum(L,1),1);rgb*=f[...,None]
    return np.dstack([rgb,al*255]).astype('uint8')
for a in('golpe','anda'):
    A=cut(np.array(Image.open(f'q/{a}.png').convert('RGB')));al=A[...,3]>30;H,W=al.shape
    lab,n=nd.label(nd.binary_dilation(al,iterations=10));ob=nd.find_objects(lab);sz=nd.sum(al,lab,range(1,n+1));big=[i for i in np.argsort(-sz)[:8]]
    big.sort(key=lambda i:((ob[i][0].stop+ob[i][0].start)//2>H*.5,ob[i][1].start))
    print(a,[(ob[i][1].start,ob[i][0].start,ob[i][1].stop-ob[i][1].start,ob[i][0].stop-ob[i][0].start) for i in big])
    S=Image.new('RGBA',(Z*8,Z))
    for k,i in enumerate(big):
        m=lab==i+1;B=A.copy();B[...,3]=np.where(m,B[...,3],0)
        cx=int((k%4+.5)*W/4);sl=ob[i];im=Image.fromarray(B);bot=sl[0].stop-10
        # pés: centro das raízes na faixa de baixo
        f=(B[bot-70:bot,:,3]>60).any(0);xs=np.where(f)[0];fx=(xs.min()+xs.max())//2
        g=Z/720;c=im.crop((fx-360,bot-690,fx+360,bot+30)).resize((Z,Z),Image.LANCZOS);S.paste(c,(k*Z,0))
    S.save(f'q/s-{a}.webp',quality=88,method=4);b=Image.new('RGB',S.size,(44,74,60));b.paste(S,(0,0),S);b.resize((Z*4,Z//2)).save(f'q/v-{a}.png')
