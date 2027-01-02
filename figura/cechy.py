# Zgięcia stawów MHR odczytane z naszych kości we wszystkich pozach z pozy.bin
import json
from mhr import *
NJ=json.load(open('pozy.json')); PZ=np.fromfile('pozy.bin','f4').reshape(len(NJ['names']),len(NJ['BONES']),3,4)[...,:3].astype(float); BI={b:i for i,b in enumerate(NJ['BONES'])}
T0,Q0,s0=fk(np.zeros(889))
# staw MHR: (nasza kość rodzica, nasza kość)
CJ={'c_spine0':('hip','low'),'c_spine1':('low','mid'),'c_spine2':('mid','up'),'c_spine3':('up','chest'),'c_neck':('chest','neck'),'c_head':('neck','head')}
SJ={'clavicle':('chest','clav'),'uparm':('clav','ua'),**{f'uparm_twist{k}_proc':('ua',f'ua{k}') for k in range(4)},'lowarm':('ua','fa'),**{f'lowarm_twist{k}_proc':('fa',f'fa{k}') for k in(1,2,3,4)},'wrist_twist':('fa','wr'),'wrist':('wr','hand'),
 'upleg':('hip','th'),**{f'upleg_twist{k}_proc':('th',f'th{k}') for k in range(4)},'lowleg':('th','sh'),**{f'lowleg_twist{k}_proc':('sh',f'sh{k}') for k in(1,2,3,4)},'foot':('sh','sh4'),'talocrural':('sh4','ft'),'ball':('ft','toe')}
MIR=np.array([[1,-1,-1],[-1,1,1],[-1,1,1]])
def glob(name,side,M): # obrót kości w układzie, w którym bok `side` jest lewy
    if name in BI: m=M[:,BI[name]]; 
    else: m=M[:,BI[name+'.'+side]]
    return m
def local(j,a,b): q=Q0[N.index(j)]; return q.T@(np.transpose(a,(0,2,1))@b)@q
def cechy(M,flip): # M (n,kości,3,3); flip: prawa połowa jako lewa
    X=np.zeros((len(M),750)); g=lambda n,s:glob(n,s,M)*(MIR if flip else 1)
    def put(j,L):
        if 'x' in j: return
        i=(N.index(j)-2)*6; X[:,i:i+3]=L[:,0,:]; X[:,i+3:i+6]=L[:,1,:]; X[:,i]-=1; X[:,i+4]-=1
    for j,(a,b) in CJ.items(): put(j,local(j,g(a,'L'),g(b,'L')))
    for t,s in((('l_','R'if flip else 'L')),('r_','L'if flip else 'R')):
        for j,(a,b) in SJ.items():
            A_,B_=g(a,s),g(b,s)
            if t=='r_': A_,B_=A_*MIR,B_*MIR # lokalnie lustrzane
            put(t+j,local('l_'+j,A_,B_))
    return X
