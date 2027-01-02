# Poprawki kształtu w zależności od ułożenia stawów -> flesh.bin: ważone cechy, po kilka kształtów na okolicę ciała
import json,struct,gzip,sys
from mhr import *
Dm=np.load('Dm.npy').astype('f4'); Ac=np.load('Act.npy').astype('f4'); K_=json.load(open('keep.json')); nv=Dm.shape[1]; Ac=Ac[::2] # co druga poza wystarczy, sąsiednie są prawie takie same
def grp(j):
    s=j[0]; b=j[2:]
    if s=='c': return 'kręgosłup' if 'spine' in b else 'szyja'
    if b.startswith('upleg'): return s+'biodro'
    if b.startswith('lowleg'): return s+'kolano'
    if b in('foot','talocrural','subtalar','transversetarsal','ball'): return s+'stopa'
    if b in('clavicle','uparm') or b.startswith('uparm'): return s+'bark'
    if b.startswith('lowarm'): return s+'łokieć'
    return s+'dłoń'
TOL=float(sys.argv[2]) if len(sys.argv)>2 else .02
Cfull=(Ac@Dm.reshape(len(Dm),-1)); G={}; 
for i,j in enumerate(K_): G.setdefault(grp(j),[]).extend(range(i*24,i*24+24))
Ps=[];Vs=[];us=[];rest=np.zeros_like(Cfull)
for g,u in G.items():
    u=np.array(u); u=u[(Ac[:,u].max(0)>1e-4)]; A_=Ac[:,u]; D_=Dm[u].reshape(len(u),-1); big=np.abs(A_@D_).max()
    if big<.02: print(g,'pominięte',big.round(3)); continue
    S=A_.T@A_/len(A_)+np.eye(len(u))*1e-4*np.trace(A_.T@A_)/len(A_)/len(u); w,E=np.linalg.eigh(S); H=(E*np.sqrt(np.maximum(w,0)))@E.T; _,_,V=np.linalg.svd(H@D_,full_matrices=False)
    ts=np.argsort(-np.abs(A_).sum(1))[::max(1,len(A_)//700)]; C=(A_:=A_[ts])@D_
    for r in (1,2,3,4,5,6,7,8,9,10,11,12,13,14,16,18,20,24):
        P=D_@V[:r].T; e=np.linalg.norm((A_@P@V[:r]-C).reshape(len(A_),-1,3),axis=2)
        if np.percentile(e.max(1),97)<TOL*1.6: break
    print(g,len(u),'kształtów',r,'największe',big.round(2),'błąd',np.percentile(e.max(1),[50,97,100]).round(3)); Ps.append(P);Vs.append(V[:r]);us.append(u)
# całość: aktywacje = relu(W x)
unit=np.concatenate([[K_i for K_i in u] for u in us]); W_=np.stack([W[(N.index(K_[i//24])-2)*24+i%24] for i in unit]); nf=np.where((W_!=0).any(0))[0]; X=W_[:,nf]
R_=sum(p.shape[1] for p in Ps); PP=np.zeros((len(unit),R_)); VV=np.concatenate(Vs); a=b=0
for p in Ps: PP[a:a+len(p),b:b+p.shape[1]]=p; a+=len(p); b+=p.shape[1]
m=np.abs(VV).max(1); PP*=m; VV=VV/m[:,None]; VV=np.round(VV*127).reshape(R_,-1,3)
amp=np.abs(Ac[:,unit]@PP).max(0); VV[np.abs(VV).max(2)*amp[:,None]/127<.003]=0 # niewidoczne resztki
print('jednostki',len(unit),'kształty',R_,'cechy',len(nf),'niezerowe wagi',(X!=0).sum(),'niezerowe punkty',(np.abs(VV).max(2)>0).sum())
Y=Ac[:,unit]@PP; e=np.linalg.norm((Y@(VV.reshape(R_,-1)/127)-Cfull).reshape(len(Y),-1,3),axis=2); print('błąd całości',np.percentile(e.max(1),[50,97,100]).round(3))
# zapis
xs=np.abs(X).max(); ps=np.abs(PP).max(1); ps[ps==0]=1; Xq=np.round(X/xs*32767).astype('<i2'); Pq=np.round(PP/ps[:,None]*127).astype('i1')
jn=[N[i//6+2] for i in nf]; out=bytearray(struct.pack('<4sHHHHff',b'MIES',len(unit),R_,len(nf),nv,float(xs),0)); out+=nf.astype('<u2').tobytes(); nz=[np.where(r)[0] for r in Xq]; out+=np.array([len(z) for z in nz],'<u2').tobytes()
ii=np.concatenate(nz).astype('<u2'); out+=ii.tobytes(); out+=np.concatenate([r[z] for r,z in zip(Xq,nz)]).tobytes(); 
while len(out)%4: out+=b'\0'
out+=ps.astype('<f4').tobytes(); 
out+=Pq.tobytes()
mask=np.abs(VV).max(2)>0; out+=np.packbits(mask,axis=1).tobytes(); out+=np.concatenate([VV[r][mask[r]] for r in range(R_)]).astype('i1').T.tobytes()
open(sys.argv[1]+'/flesh.bin','wb').write(out); print('plik',len(out),'po spakowaniu',len(gzip.compress(bytes(out),9)))
# skąd brać zgięcie każdego stawu: [numer, rodzic, kość, czy to druga strona ciała, układ osi stawu]
from cechy import CJ,SJ
_,Q0,_=fk(np.zeros(889)); L_=[]
for i in sorted({i//6 for i in nf}):
    j=N[i+2]; t=CJ.get(j) or SJ.get(j[2:])
    if t: L_.append([int(i),t[0],t[1],int(j[0]=='r')]+[round(float(x),4) for x in Q0[N.index(('l'+j[1:]) if j[0]=='r' else j)].ravel()])
json.dump(L_,open('stawy.json','w')); print('stawy',len(L_))
