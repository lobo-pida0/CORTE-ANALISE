import json,math
W,H=727,760
def b(n,p,x,y,r,l,**k):return dict(name=n,parent=p,x=x,y=y,rotation=r,length=l,**k)
sk=[b('root',None,365,745,-90,40,skin=False),b('tronco','root',365,720,-90,340),b('cabeca','tronco',365,370,-90,330),b('queixo','cabeca',365,262,90,60),
b('braco_e','tronco',242,318,155,160),b('mao_e','braco_e',95,392,99,170),b('braco_d','tronco',474,328,32,188),b('mao_d','braco_d',636,432,84,160),
b('cr1','braco_e',212,382,90,85),b('cr2','cabeca',558,168,90,170),b('cr3','cabeca',102,238,90,70),b('cr4','cabeca',170,166,90,140),b('cr5','braco_d',536,426,90,100)]
pc=lambda n,b_,poly,**k:dict(name=n,bone=b_,type='rigid',source={'polygon':poly},**k)
AE=[[246,288],[215,300],[195,311],[160,331],[128,330],[95,318],[60,318],[22,372],[0,420],[0,505],[28,575],[95,604],[125,568],[150,540],[168,505],[190,482],[176,440],[190,420],[190,384],[228,372],[250,350],[268,322]]
AD=[[468,292],[505,315],[538,338],[605,346],[626,384],[662,386],[706,420],[708,452],[727,495],[727,565],[692,630],[640,606],[604,610],[596,588],[552,552],[556,500],[566,455],[556,432],[520,424],[498,402],[478,378],[458,350],[450,320]]
full=[[0,0],[W,0],[W,H],[0,H]]
body=[[230,0],[560,0],[570,90],[700,130],[700,390],[628,390],[622,335],[600,325],[600,262],[572,262],[572,205],[544,205],[544,262],[530,330],[510,318],[490,312],[476,360],[484,400],[520,560],[690,700],[690,760],[40,760],[40,700],[180,600],[195,530],[236,470],[240,405],[262,352],[246,312],[222,296],[222,262],[215,292],[183,296],[183,215],[158,215],[158,262],[122,262],[122,212],[84,212],[84,240],[20,240],[20,130],[110,60]]
ps=[dict(name='corpo',type='deform',bones=['tronco','cabeca'],mesh={'cols':16,'power':2},source={'polygon':body}),
pc('queixo','queixo',[[338,292],[350,274],[362,277],[375,272],[392,272],[402,300],[398,322],[378,330],[366,318],[350,326],[338,312]]),
pc('cr3','cr3',[[97,238],[107,238],[117,258],[115,280],[104,312],[96,285],[88,268],[90,254]]),
pc('cr4','cr4',[[166,168],[174,168],[176,255],[184,268],[178,292],[170,314],[160,292],[156,266],[164,254]]),
pc('cr2','cr2',[[553,170],[563,170],[565,275],[574,295],[568,318],[558,347],[548,318],[540,295],[551,275]]),
dict(name='braco_e',type='deform',bones=['braco_e','mao_e'],mesh={'cols':14,'power':2},source={'polygon':AE}),
dict(name='braco_d',type='deform',bones=['braco_d','mao_d'],mesh={'cols':14,'power':2},source={'polygon':AD}),
pc('cr1','cr1',[[207,384],[218,384],[227,412],[226,432],[212,472],[202,440],[197,418]]),
pc('cr5','cr5',[[531,428],[541,428],[549,482],[546,500],[536,532],[526,500],[521,484]])]
def osc(bone,prop,D,amp,base=0,ph=0,cyc=1,n=8):
    N=n*cyc;return dict(bone=bone,prop=prop,keys=[dict(t=round(D*i/N,4),v=round(base+amp*math.sin(2*math.pi*(cyc*i/N+ph)),4),ease='linear') for i in range(N+1)])
def ks(bone,prop,*k):return dict(bone=bone,prop=prop,keys=[dict(t=t,v=v,ease=e) for t,v,e in k])
def crs(D,a,c=1):return [osc('cr%d'%i,'rotation',D,a*(1+.15*i),ph=.13*i,cyc=c) for i in range(1,6)]
par=dict(duration=4,loop=True,tracks=[osc('tronco','rotation',4,1.1),osc('tronco','scaleY',4,.012,1,.25,2),osc('cabeca','rotation',4,2.2,ph=-.12),osc('queixo','x',4,3,3,0,2),
 osc('braco_e','rotation',4,6,ph=-.1),osc('mao_e','rotation',4,9,ph=-.25),osc('braco_d','rotation',4,6,ph=.35),osc('mao_d','rotation',4,9,ph=.2)]+crs(4,6,2))
an=dict(duration=1.2,loop=True,tracks=[osc('root','y',1.2,7,-7,0,2),osc('tronco','rotation',1.2,3.6),osc('cabeca','rotation',1.2,4,ph=-.15),osc('queixo','x',1.2,3,3,0,2),
 osc('braco_e','rotation',1.2,17,ph=-.08),osc('mao_e','rotation',1.2,16,ph=-.25),osc('braco_d','rotation',1.2,17,ph=-.08),osc('mao_d','rotation',1.2,16,ph=-.25)]+crs(1.2,13))
I,O,B='quadIn','quadOut','sineInOut'
g=dict(duration=1.8,loop=True,tracks=[ks('tronco','scaleY',(0,1,O),(.2,.94,B),(.95,1.07,I),(1.1,.88,O),(1.3,1.02,B),(1.8,1,B)),ks('tronco','rotation',(0,0,B),(.95,0,B),(1.1,0,B),(1.8,0,B)),
 ks('cabeca','rotation',(0,0,B),(.5,-3,B),(.95,3,I),(1.1,0,B),(1.8,0,B)),ks('cabeca','scaleY',(0,1,B),(.95,1.05,I),(1.1,.92,O),(1.5,1,B),(1.8,1,B)),ks('queixo','x',(0,2,B),(.7,20,B),(1.1,26,B),(1.5,6,B),(1.8,2,B)),
 ks('braco_e','rotation',(0,0,O),(.2,-10,B),(.85,82,B),(.95,86,I),(1.1,-24,O),(1.35,-14,B),(1.8,0,B)),ks('mao_e','rotation',(0,0,O),(.2,-10,B),(.85,48,B),(.95,60,I),(1.1,-10,O),(1.35,6,B),(1.8,0,B)),
 ks('braco_d','rotation',(0,0,O),(.2,10,B),(.85,-82,B),(.95,-86,I),(1.1,24,O),(1.35,14,B),(1.8,0,B)),ks('mao_d','rotation',(0,0,O),(.2,10,B),(.85,-48,B),(.95,-60,I),(1.1,10,O),(1.35,-6,B),(1.8,0,B))]+[ks('cr%d'%i,'rotation',(0,0,B),(.5,-14,B),(.95,12,I),(1.15,30,O),(1.4,-20,B),(1.6,10,B),(1.8,0,B)) for i in range(1,6)])
json.dump(sk,open('rig/sk.json','w'));json.dump(dict(version=1,pieces=ps),open('rig/pc.json','w'));json.dump(dict(parado=par,anda=an,golpe=g),open('rig/an.json','w'))
