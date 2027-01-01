import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
s=open('q/c.py').read();i=s.index('Z=520');exec(s[:i].split("src=open")[0].replace("import sys;sys.argv=['x']",''));j=s.index('def cut');exec(s[j:s.index("for a in(")])
def cut2(a):
    # fundo branco: o roxo escuro tem contorno preto, então basta medir o quanto é claro e sem cor
    return cut(a)
A=cut(np.array(Image.open('q/rei.png').convert('RGB')));H,W=A.shape[:2]
al=A[...,3]>40;lab,n=nd.label(nd.binary_dilation(al,iterations=14));cells=[]
ob=nd.find_objects(lab);own=[((o[0].start+o[0].stop)//2>H//2)*3+min(2,(o[1].start+o[1].stop)//2*3//W) for o in ob]
Z=640;P=900
for k in range(6):
    m=np.isin(lab,[i+1 for i in range(n) if own[i]==k]);B=A.copy();B[~m]=0
    ys=np.where((B[...,3]>90).sum(1)>40)[0];bot=ys.max();f=np.where((B[bot-60:bot,:,3]>90).any(0))[0];cx=(f.min()+f.max())//2
    c=Image.fromarray(B).crop((cx-P//2,bot-P+45,cx+P//2,bot+45)).resize((Z,Z),Image.LANCZOS);c.save(f'q/r{k+1}.png');cells.append(c)
S=Image.new('RGB',(Z*3,Z*2),(60,95,78));d=ImageDraw.Draw(S)
for k,c in enumerate(cells):S.paste(c,(k%3*Z,k//3*Z),c)
for i in range(0,Z*3,80):d.line([(i,0),(i,Z*2)],fill=(210,220,210) if i%Z else (255,60,60),width=1);d.text((i+2,2),str(i%Z),fill=(255,255,0));d.text((i+2,Z+2),str(i%Z),fill=(255,255,0))
for j in range(0,Z*2,80):d.line([(0,j),(Z*3,j)],fill=(210,220,210) if j%Z else (255,60,60),width=1);d.text((2,j+2),str(j%Z),fill=(255,255,0))
S.save('q/gr.png')
