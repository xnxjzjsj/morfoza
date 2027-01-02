# Zewnętrzna warstwa mięśni atlasu: punkty widoczne z zewnątrz, z normalnymi i nazwą mięśnia -> warstwa.npz
import numpy as np, json, re
from scipy import ndimage as nd
from scipy.spatial import cKDTree
A=json.load(open('atlas.json')); V=np.load('atlas.npz')['V']; o=np.cumsum([0]+[a[3] for a in A])
SKIP=re.compile(r'^(.* of )?left|platysma|iliotibial|inguinal|popliteus|scalen|plantaris$|hand|foot|lumbrical|inteross|omohyoid|toe|finger|thumb|sesamoid')
C=[];N=[];L=[];names=[]
for i,a in enumerate(A):
    if a[2]=='s' or SKIP.search(a[1]): continue
    t=V[o[i]:o[i+1]]; c=t.mean(1); n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); ar=np.linalg.norm(n,axis=1); k=ar>1e-6; n=n[k]/ar[k,None]
    C.append(c[k]);N.append(n);L.append(np.full(k.sum(),len(names))); names.append(a[1] if a[2]=='m' else 'bone '+a[1])
C=np.concatenate(C);N=np.concatenate(N);L=np.concatenate(L)
ix=lambda w:[i for i,n in enumerate(names) if re.search(w,n)]
def drop(mask): 
    global C,N,L; C,N,L=C[~mask],N[~mask],L[~mask]
# rozcięgna zasłaniają to, co widać na sylwetce: prosty brzucha i prostowniki grzbietu
ra=cKDTree(C[np.isin(L,ix('rectus abd'))]); d,_=ra.query(C,distance_upper_bound=14); drop(np.isin(L,ix('external oblique'))&(d<14)&(C[:,1]<-120))
drop(np.isin(L,ix('latissimus'))&(C[:,0]>-34)&(C[:,2]<1090))
h=2.5; lo=C.min(0)-15; G=np.zeros(np.ceil((C.max(0)+15-lo)/h).astype(int),bool)
g=np.floor((C-lo)/h).astype(int); G[g[:,0],g[:,1],g[:,2]]=True
mir=C.copy(); mir[:,0]*=-1; q=np.floor((mir-lo)/h).astype(int); k=(q[:,0]<G.shape[0])&(q[:,0]>=0); G[q[k,0],q[k,1],q[k,2]]=True
S=nd.binary_dilation(G,iterations=2); out=~S; seed=np.zeros_like(out); seed[0]=seed[:,0]=seed[:,-1]=seed[:,:,0]=seed[:,:,-1]=True; out=nd.binary_propagation(seed&out,mask=out); near=nd.binary_dilation(out,iterations=3)
vis=near[g[:,0],g[:,1],g[:,2]]; C,N,L=C[vis],N[vis],L[vis]
# normalna z pola zajętości, zawsze na zewnątrz
F=nd.gaussian_filter((~out).astype('f4'),2.2); gr=np.stack(np.gradient(F),-1); gi=np.floor((C-lo)/h).astype(int); no=-gr[gi[:,0],gi[:,1],gi[:,2]]; no/=np.maximum(np.linalg.norm(no,axis=1),1e-9)[:,None]
k=(no*N).sum(1)>-.1; C,N,L,no=C[k],N[k],L[k],no[k]
np.savez('warstwa.npz',C=C,N=no,L=L); json.dump(names,open('warstwa.json','w')); u,c=np.unique(L,return_counts=True); print(len(C)); print(', '.join(f'{names[i]}:{n}' for i,n in zip(u,c)))
