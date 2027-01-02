# Dopasowanie skóry postaci do skóry atlasu. Wynik: dla gęstych punktów postaci (pozycja wyjściowa) ich miejsce w atlasie -> dopas.npz
import sys; sys.path.insert(0,'../d3')
import numpy as np, json
from scipy.spatial import cKDTree
from dens import dense
V1,N1,F1=dense('wzor.obj',2); k=V1[:,0]>-.02; remap=np.full(len(V1),-1); remap[k]=np.arange(k.sum()); V=V1[k];N=N1[k]
R=json.load(open('wzor.json')); B=R['bones']; B0=np.load('wzor.npz'); V0=B0['V']; used=B0['used']
W={};
def grp(n):
    b,_,s=n.partition('.')
    if s=='R': return 'x'
    if b in('upperarm01','upperarm02'): return b
    if b in('lowerarm01','lowerarm02'): return b
    if b=='wrist' or b.startswith('metac') or b.startswith('finger'): return 'wrist'
    if b in('upperleg01','upperleg02'): return 'thigh'
    if b in('lowerleg01','lowerleg02'): return 'shin'
    if b=='foot' or b.startswith('toe'): return 'foot'
    return 'torso'
for n,l in R['weights'].items():
    w=W.setdefault(grp(n),np.zeros(len(V0)))
    for i,x in l: w[i]+=x
t=cKDTree(V0[used]); d,j=t.query(V,k=4); iw=1/(d+1e-3)**2; iw/=iw.sum(1)[:,None]
WW={g:(w[used][j]*iw).sum(1) for g,w in W.items() if g!='x'}; s=sum(WW.values()); WW={g:w/np.maximum(s,1e-9) for g,w in WW.items()}
H=lambda n,e='head':np.array(B[n][e])
SK=np.load('skora.npz'); SP_,SN=SK['P'],SK['N']; SP_=np.concatenate([SP_,SP_*[-1,1,1]]); SN=np.concatenate([SN,SN*[-1,1,1]]); _k=SP_[:,0]>-.4; SP_,SN=SP_[_k],SN[_k]
# stawy atlasu
S=np.array([1.66,13.32,.72]);E=np.array([2.12,10.42,.66]);Wr=np.array([2.52,8.05,1.13]);Hp=np.array([.85,8.17,.93]);Kn=np.array([.75,4.05,.72]);An=np.array([.76,.55,.6])
r=.89
def fr(a,b,ref):
    y=(b-a)/np.linalg.norm(b-a); x=ref-np.dot(ref,y)*y; x/=np.linalg.norm(x); return np.stack([x,y,np.cross(x,y)],1)
def seg(a,b,ref,A_,B_,REF,rs=r):
    M0=fr(a,b,ref);M1=fr(A_,B_,REF);sc=np.diag([rs,np.linalg.norm(B_-A_)/np.linalg.norm(b-a),rs]); M=M1@sc@M0.T; return lambda p:(p-a)@M.T+A_
s_,e_,w_=H('upperarm01.L'),H('lowerarm01.L'),H('wrist.L'); hin=np.cross(e_-s_,w_-e_); hin/=np.linalg.norm(hin)
HIN=np.array([-1,0,.15]) # oś łokcia w atlasie (do środka), zgięcie do przodu
if np.cross(np.array([0,-1,0]),np.array([0,0,1]))@np.array([1,0,0])>0: pass
sgn=np.cross(E-S,np.array([0,0,1.])); HIN=sgn/np.linalg.norm(sgn)
rad=H('finger2-1.L')-H('finger5-1.L'); rad/=np.linalg.norm(rad)  # kierunek do kciuka
RAD=np.array([.95,0,.1])
# skręt przedramienia między łokciem a nadgarstkiem
fa=(w_-e_)/np.linalg.norm(w_-e_); FA=(Wr-E)/np.linalg.norm(Wr-E)
def tw(a,b,ax): a=a-a@ax*ax; b=b-b@ax*ax; a/=np.linalg.norm(a);b/=np.linalg.norm(b); return np.degrees(np.arctan2(np.cross(a,b)@ax,a@b))
t0=tw(hin,rad,fa); t1=tw(HIN,RAD,FA); print('skręt postaci i atlasu',t0,t1); delta=(t1-t0+180)%360-180; print('różnica',delta)
def rotax(v,ax,deg): c,s=np.cos(np.radians(deg)),np.sin(np.radians(deg)); return v*c+np.cross(ax,v)*s+ax*(ax@v)*(1-c)
U=seg(s_,e_,hin,S,E,HIN); fore=lambda q:seg(e_,w_,hin,E,Wr,rotax(HIN,FA,delta*q))
h_,kn_,an_=H('upperleg01.L'),H('lowerleg01.L'),H('foot.L'); z=np.array([0,0,1.])
T=seg(h_,kn_,z,Hp,Kn,z); SH=seg(kn_,an_,z,Kn,An,z,.86); FT=lambda p:(p-an_)*.86+An
def mid(P,y,w=.9):
    q=P[(np.abs(P[:,1]-y)<.12)&(np.abs(P[:,0])<w)]; return (q[:,2].min()+q[:,2].max())/2, (q[:,2].max()-q[:,2].min())
ym=np.array([-.3,1.29,2.6,4.0,5.3,5.84,6.9,7.6,9.3]); ya=np.array([6.75,8.17,9.6,11.0,12.75,13.32,14.2,14.75,16.35])
cm=np.array([mid(V,y) for y in ym[1:-1]]); ca=np.array([mid(SP_,y) for y in ya[1:-1]]); print('głębokość',cm[:,1].round(2),ca[:,1].round(2))
def torso(p): return np.stack([p[:,0]*r,np.interp(p[:,1],ym,ya),(p[:,2]-np.interp(p[:,1],ym[1:-1],cm[:,0]))*r+np.interp(np.interp(p[:,1],ym,ya),ya[1:-1],ca[:,0])],1)
q=np.zeros_like(V); Z=dict(torso=torso,upperarm01=U,upperarm02=U,lowerarm01=None,lowerarm02=None,wrist=fore(1.),thigh=T,shin=SH,foot=FT)
tt=np.clip((V-e_)@fa/np.linalg.norm(w_-e_),0,1)
for g,w in WW.items():
    if g.startswith('lowerarm'): 
        m=np.where(w>0)[0]; x=np.zeros_like(V); K=12; L=[fore(i/K)(V[m]) for i in range(K+1)]; L=np.stack(L); u=tt[m]*K; a=np.minimum(u.astype(int),K-1); f=(u-a)[:,None]; x[m]=L[a,np.arange(len(m))]*(1-f)+L[a+1,np.arange(len(m))]*f
    else: x=Z[g](V)
    q+=x*w[:,None]
q0=q.copy()
# dociąganie powierzchni do skóry atlasu, coraz dokładniej
nb=F1[(remap[F1]>=0).all(1)]; nb=remap[nb]
def normals(q):
    n=np.zeros_like(q); fn=np.cross(q[nb[:,2]]-q[nb[:,0]],q[nb[:,3]]-q[nb[:,1]])
    for a in range(4): np.add.at(n,nb[:,a],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
st=cKDTree(SP_); rest=cKDTree(V); hand=WW['wrist']>.5
rng=np.random.RandomState(0); 
for it,(sig,lim) in enumerate([(1.6,.8),(1.4,.7),(1.2,.6),(1.0,.5),(.9,.5),(.8,.4)]):
    n=normals(q); pk=rng.choice(len(q),14000,replace=False); pk=pk[~hand[pk]]
    d,j=st.query(q[pk],k=12); c=(SN[j]*n[pk][:,None]).sum(2); cost=d+(1-c)*.35; b=np.argmin(cost,1); jj=j[np.arange(len(pk)),b]; ok=(c[np.arange(len(pk)),b]>.4)&(d[np.arange(len(pk)),b]<lim)
    D=SP_[jj]-q[pk]; 
    p=pk[ok]; kt=cKDTree(V[p]); dd,kk=kt.query(V,k=90); w=np.exp(-(dd/(sig*.5+.08))**2)+1e-6; 
    w*=np.clip((n[:,None]*n[p][kk]).sum(2)+.3,0.01,1); disp=(D[ok][kk]*w[...,None]).sum(1)/w.sum(1)[:,None]
    q=q+disp*.7; q[V[:,0]<.01,0]=0
    print(it,round(float(np.median(np.abs((D*n[pk]).sum(1)))),3),ok.mean().round(3))
np.savez('dopas.npz',V=V,N=N,q=q,q0=q0,n=normals(q),F=nb,hand=WW['wrist'],**{'w_'+k:v for k,v in WW.items()})
