# Rzeźba mięśni z atlasu: pola przynależności do mięśnia rozmyte wzdłuż skóry; granica to bruzda, środek to brzusiec.
import numpy as np, json, re, sys
from scipy.spatial import cKDTree
from scipy import sparse
# wzór nazwy, grupa, strefa podświetlenia, wysokość brzuśca (dm), kierunek włókien: None = oś mięśnia albo punkt, do którego zbiegają
G=[('clavicular part of right pec','pec1','chest',.10,(2.5,5.5,.55)),('pectoralis major','pec2','chest',.17,(2.5,5.4,.5)),
('clavicular part of right delt','delt1','delt',.085,(2.95,5.05,.3)),('acromial part','delt2','delt',.095,(2.95,5.05,.3)),('spinal part','delt3','delt',.085,(2.95,5.05,.3)),
('descending part','trap1','trap',.07,(1.9,6.35,.05)),('transverse part','trap2','trap',.07,(2.0,6.2,-.3)),('ascending part','trap3','trap',.08,(1.1,6.0,-.7)),
('latissimus','lat','lat',.11,(2.35,5.25,-.15)),('infraspin|teres minor','infra','lat',.08,(2.3,5.85,-.3)),('teres major','teres','lat',.09,(2.35,5.3,-.15)),('rhomboid','trap3','trap',.08,None),
('longissimus|iliocost|spinalis','long','low',.09,None),('external obl','obl','obl',.06,(.45,1.9,.9)),('serratus','ser','obl',.08,(1.5,4.6,.5)),('rectus abd','abs','abs',.085,None),
('biceps brachii','bic','biceps',.12,None),('brachialis|coracobr','bra','biceps',.07,None),('lateral head of right tri','tri1','triceps',.13,None),('long head of right tri','tri2','triceps',.12,None),('medial head of right tri','tri3','triceps',.06,None),
('brachioradialis','fa1','forearm',.09,None),('carpi radialis (longus|brevis)','fa2','forearm',.08,None),('extensor (digitorum|digiti minimi)$|extensor digiti','fa3','forearm',.07,None),('extensor carpi ulnaris|extensor indicis','fa4','forearm',.06,None),('flexor carpi ulnaris','fa5','forearm',.08,None),('pronator|flexor carpi radialis','fa6','forearm',.08,None),('palmaris|flexor digitorum (super|prof)|flexor pollicis longus','fa7','forearm',.07,None),('pollicis','fa8','forearm',.03,None),
('gluteus max','glu1','glute',.12,(1.8,-.3,-.1)),('gluteus (med|min)','glu2','glute',.07,(1.75,.7,.1)),('tensor fasc','tfl','glute',.06,None),
('rectus fem','q1','quad',.11,None),('vastus lat','q2','quad',.11,None),('vastus (med|int)','q3','quad',.13,None),('sartorius','sar','quad',.035,None),('gracilis|adductor|pectineus','add','add',.07,None),
('biceps femoris','ham1','ham',.11,None),('semitend','ham2','ham',.08,None),('semimem','ham3','ham',.07,None),
('gastroc.*',None,None,0,None),('soleus|tibialis post|flexor (hallucis|digitorum) longus','sol','calf',.06,None),('calcaneal tendon','ach','',.03,None),
('tibialis ant','tib','shin',.08,None),('extensor (digitorum|hallucis) longus|fibularis tertius','edl','shin',.05,None),('fibularis','fib','shin',.06,None),
('sternohyoid|sternothyroid|omohyoid','hyo','',.02,None),('sternocleido','scm','',.08,None),('splenius|semispinalis cap|levator','neck','trap',.04,None),('patella','pat','',.05,None)]
FAM={'pec1':'p','pec2':'p','delt1':'d','delt2':'d','delt3':'d','trap1':'t','trap2':'t','trap3':'t','infra':'i','teres':'i','fa1':'f','fa2':'f','fa3':'f','fa4':'f','fa5':'g','fa6':'g','fa7':'g','ham2':'h','ham3':'h'}
def group(n):
    if 'medial head of right gastroc' in n: return 'gas1'
    if 'lateral head of right gastroc' in n: return 'gas2'
    if n.startswith('bone'): return None
    for g in G:
        if g[1] and re.search(g[0],n): return g[1]
EXTRA={'gas1':('calf',.14,None),'gas2':('calf',.12,None)}
def sm(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def build():
    from dens import dense
    d=np.load('dopas.npz'); w=np.load('warstwa.npz'); names=json.load(open('warstwa.json')); T=lambda p:np.stack([-p[:,0],p[:,2],-p[:,1]],1)
    V,N,_=dense('wzor.obj',3); pol=V[:,0]>-.02; V,N=V[pol],N[pol]; NW=.2
    D,J=cKDTree(np.c_[d['V'],d['N']*NW]).query(np.c_[V,N*NW],k=4); iw=1/(D+1e-3)**2; iw/=iw.sum(1)[:,None]; ip=lambda a:(a[J]*(iw[...,None] if a.ndim>1 else iw)).sum(1)
    q=ip(d['q']); n=ip(d['n']); n/=np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
    gn=[group(x) for x in names]; order=[]; 
    for g in gn:
        if g and g not in order: order.append(g)
    order+=['ab1','ab2','ab3','ab4','se1','se2','se3','se4','skin']; gi={g:i for i,g in enumerate(order)}
    C=T(w['C'])/100; Nn=T(w['N']); L=w['L']; m=(C[:,0]>-.02)&np.array([g is not None for g in gn])[L]; C,Nn,L=C[m],Nn[m],L[m]; LG=np.array([gi[g] if g else 0 for g in gn])[L]
    # głosowanie sąsiadów: bliskie w bok, zgodna normalna
    K=40; Dd,Jj=cKDTree(C).query(q,k=K,distance_upper_bound=1.3,workers=4); ok=Jj<len(C); Jj=np.where(ok,Jj,0); v=C[Jj]-q[:,None]; dep=-(v*n[:,None]).sum(2); lt=np.linalg.norm(v+dep[...,None]*n[:,None],axis=2); c=(Nn[Jj]*n[:,None]).sum(2)
    cost=np.abs(dep)*.35+lt*1.6+(1-c)*.25+~ok*9; b=np.argmin(cost,1); lab=LG[Jj[np.arange(len(q)),b]]; lab[cost[np.arange(len(q)),b]>6]=gi['skin']
    y=V[:,1]; x=V[:,0]; z=V[:,2]
    ab=lab==gi['abs']; yy=y-.10*x; 
    for nme,a0,a1 in (('ab1',3.98,9),('ab2',3.32,3.98),('ab3',2.64,3.32),('ab4',-9,2.64)): lab[ab&(yy>=a0)&(yy<a1)]=gi[nme]
    B=json.load(open('wzor.json')); B0=np.load('wzor.npz'); V0=B0['V']; u=B0['used']; hw=np.zeros(len(V0)); hh=np.zeros(len(V0)); ff=np.zeros(len(V0))
    for nn,l in B['weights'].items():
        t_=hw if nn.split('.')[0]=='wrist' or nn.startswith(('metac','finger')) else ff if nn.startswith(('foot','toe')) else hh if nn.split('.')[0] not in('neck01','neck02','neck03') and not nn.startswith(('clav','should','upper','lower','spine','root','pelvis','breast')) else None
        if t_ is not None:
            for i,a in l: t_[i]+=a
    dd,jj=cKDTree(V0[u]).query(V,k=4); ww=1/(dd+1e-3)**2; ww/=ww.sum(1)[:,None]; I=lambda a:(a[u][jj]*ww).sum(1)
    lab[(I(hw)>.45)|(I(ff)>.5)]=gi['skin']; jaw=(y>7.02+.55*np.clip(.45-z,0,1.2)+.0*x)&(I(hh)>.3); lab[jaw]=gi['skin']
    # zębaty zębaty przedni: cztery zęby na boku klatki
    import math
    for i,(ys,zs) in enumerate([(4.62,.62),(4.22,.66),(3.84,.66),(3.48,.62)]):
        a=np.degrees(np.arctan2(x,z-.15)); # kąt wokół tułowia
        t=(a-58)/44; yc=ys+.34*t; wd=.17*np.sqrt(np.clip(1-((t-.55)/.62)**2,0,1)); mm=(np.abs(y-yc)<wd)&(t>0)&(t<1.15)&(x<2.35)&np.isin(lab,[gi['obl'],gi['lat'],gi['skin'],gi.get('ser',-1),gi['pec2']]); lab[mm&(lab!=gi['pec2'])]=gi[f'se{i+1}']
    if 'ser' in gi: lab[lab==gi['ser']]=gi['obl']
    # granice, które na atletycznej sylwetce przebiegają inaczej niż u osoby z atlasu
    IN=lambda *g:np.isin(lab,[gi[i] for i in g if i in gi]); front=(z>.25)&(x<2.35)&(y>3.6)&(y<6)
    curve=np.interp(x,[0,.35,.8,1.25,1.7,2.1,2.35],[4.66,4.5,4.45,4.52,4.72,5.0,5.2]); pe=front&(IN('pec1','pec2','ab1','obl','skin','se1','se2')); lab[pe&(y>curve)&~IN('pec1')&(y<5.9)&(z>.35)]=gi['pec2']; lo_=pe&(y<=curve)&IN('pec2','pec1'); lab[lo_]=np.where(x[lo_]<1.02,gi['ab1'],gi['obl'])
    S0,S1=np.array([.80,7.52,.02]),np.array([.10,6.22,.92]); tt=np.clip((V-S0)@(S1-S0)/((S1-S0)@(S1-S0)),0,1); ds=np.linalg.norm(V-(S0+tt[:,None]*(S1-S0))-np.array([0,0,0]),axis=1); nk=IN('scm','hyo','neck')|(IN('skin')&(y>6)&(y<7.6)&(x<1)); nk&=~jaw; lab[nk&(z>-.15)]=gi['skin']; lab[nk&(ds<.25-.07*tt)]=gi['scm']
    bk=(N[:,2]<.25)&(z<.3)&(y>1.7)&(y<4.6)&IN('long','lat','trap3','skin','infra','teres'); er=x<np.clip(.10+(4.1-y)*.40,0,.85); low_=(N[:,2]<.1)&(z<.1)&(y>2.35)&(y<4.4)&IN('obl','long','skin')&~er&(x<2.05-(4.2-y)*.40); lab[low_]=gi['lat']; lab[bk&er&(y<4.1)&~IN('trap3')]=gi['long']; lab[bk&~er&~IN('trap3','infra','teres')]=gi['lat']
    gl=np.isin(lab,[gi['glu1'],gi['glu2']]); up=y>1.9-(z+.9)*1.7; lab[gl&up]=gi['glu2']; lab[gl&~up]=gi['glu1']
    lab[np.isin(lab,[gi['q1'],gi['q2'],gi['q3'],gi['pat']])&(y<-3.28)]=gi['skin']
    lab[IN('glu2','tfl')&(y>1.55)&(z>-.15)]=gi['obl']
    lab[IN('sar','add','ham2','ham3','q3','q2')&(y<-3.55)]=gi['skin']
    # rozmycie wzdłuż powierzchni
    k=14; D,J=cKDTree(np.c_[V,N*.25]).query(np.c_[V,N*.25],k=k); s=.03; W=np.exp(-(D/s)**2/2)+1e-9; W/=W.sum(1)[:,None]; A=sparse.csr_matrix((W.ravel(),J.ravel(),np.arange(0,len(V)*k+1,k)),(len(V),len(V))).astype('f4')
    F=np.zeros((len(V),len(order)),'f4'); F[np.arange(len(V)),lab]=1
    for i in range(10): F=A@F
    broad=np.isin(F.argmax(1),[gi[g] for g in('pec1','pec2','ab1','obl','lat','long','trap1','trap2','trap3','glu1','glu2','infra','scm','hyo','tfl')]); S=sparse.diags(broad.astype('f4'))@A+sparse.diags((~broad).astype('f4'))
    for i in range(70): F=S@F
    lab=F.argmax(1); F[:]=0; F[np.arange(len(V)),lab]=1
    for i in range(3): F=A@F
    fine=F.copy()
    for i in range(70): F=A@F
    coarse=F
    print({g:int((lab==i).sum()) for i,g in enumerate(order)})
    info={g[1]:(g[2],g[3],g[4]) for g in G if g[1]}; info.update(EXTRA); 
    for i in '1234': info['ab'+i]=('abs',.085,'v'); info['se'+i]=('obl',.04,(2.0,5.1,-.2))
    info['skin']=('',0,None); 
    # współrzędna w poprzek włókien
    U=np.zeros(len(V),'f4'); NF=np.zeros(len(order),'f4')
    for i,g in enumerate(order):
        m=lab==i
        if m.sum()<60 or g=='skin': continue
        p=V[m]; c=p.mean(0); tgt=info[g][2]
        if tgt=='v': ax=np.array([0,1.,0])
        elif tgt is not None: ax=np.array(tgt)-c
        else: ax=np.linalg.svd(p-c,full_matrices=False)[2][0]
        ax=ax/np.linalg.norm(ax); nr=N[m].mean(0); nr-=nr@ax*ax; nr/=np.linalg.norm(nr); sd=np.cross(nr,ax)
        t=(p-c)@ax; l=(p-c)@sd; bins=np.linspace(t.min(),t.max(),22); mid=(bins[1:]+bins[:-1])/2; lo=np.full(21,np.nan); hi=lo.copy()
        for j in range(21):
            a=l[(t>=bins[j]-.03)&(t<=bins[j+1]+.03)]
            if len(a)>4: lo[j],hi[j]=np.quantile(a,.02),np.quantile(a,.98)
        ok=np.isfinite(lo); lo=np.interp(mid,mid[ok],lo[ok]); hi=np.interp(mid,mid[ok],hi[ok]); ker=np.ones(5)/5; pad=lambda a:np.convolve(np.r_[a[0],a[0],a,a[-1],a[-1]],ker,'valid'); lo,hi=pad(lo),pad(hi)
        U[m]=(l-np.interp(t,mid,lo))/np.maximum(np.interp(t,mid,hi)-np.interp(t,mid,lo),.15); NF[i]=max(3,np.max(hi-lo)/.12)
    Vc,Nc,_=dense('body.obj',3) # ta sama siatka na właściwej sylwetce
    np.savez('mapa.npz',V=Vc[pol],N=Nc[pol],V0=V,fine=fine,coarse=coarse,U=U,NF=NF,lab=lab); json.dump({'order':order,'info':{g:info[g][:2] for g in order}},open('mapa.json','w'))
class Map:
    def __init__(s,path='.'):
        d=np.load(path+'/mapa.npz'); j=json.load(open(path+'/mapa.json')); s.V,s.N,s.f,s.c,s.U,s.NF,s.lab=[d[k] for k in('V','N','fine','coarse','U','NF','lab')]; s.V0=d['V0']; s.order=j['order']; s.z=[j['info'][g][0] for g in s.order]; s.h=np.array([j['info'][g][1] for g in s.order]); s.t=cKDTree(np.c_[s.V,s.N*.2]); s.t0=cKDTree(s.V); fam=[FAM.get(g,g) for g in s.order]; s.gr=np.array([[.016 if a==b else .034 for b in fam] for a in fam]); s.mid=np.array([g in('pec1','pec2','ab1','ab2','ab3','ab4','trap2','trap3','long','lat','trap1') for g in s.order]); s.sk=s.order.index('skin')
    def wzor(s,P): # położenie tego samego miejsca na sylwetce, w której opisane są granice (spodenki, włosy, strefy)
        sg=np.where(P[:,0]<0,-1,1)[:,None]*[1,0,0]+[0,1,1]; Q=P*sg; d,j=s.t0.query(Q,k=6,workers=4); w=1/(d+1e-3)**2; w/=w.sum(1)[:,None]; return (Q+((s.V0-s.V)[j]*w[...,None]).sum(1))*sg
    def eval(s,P,N):
        sg=np.where(P[:,0]<0,-1,1); P=P.copy(); N=N.copy(); P[:,0]*=sg; N[:,0]*=sg; n=len(P); H=np.zeros(n);Z=np.zeros(n,int);K=np.zeros(n);R=np.zeros(n)
        for a in range(0,n,40000):
            e=min(n,a+40000); r=np.arange(e-a); d,j=s.t.query(np.c_[P[a:e],N[a:e]*.2],k=10,workers=4); w=np.exp(-(d/(d[:,7:8]*.55+1e-4))**2/2); w/=w.sum(1)[:,None]
            f=np.einsum('ij,ijk->ik',w,s.f[j]); g=f.argmax(1); f1=f[r,g]; f[r,g]=-1; g2=f.argmax(1); f2=f[r,g2]; mf=np.clip(f1-f2,0,1); c=np.einsum('ij,ij->i',w,s.c[j,g[:,None]]); mc=sm((c-.25)/.75)
            dep=s.gr[g,g2]*np.where((g==s.sk)|(g2==s.sk),.35,1); gv=np.sqrt(np.clip(mf*1.1,0,1)); x=P[a:e,0]; md=np.where(s.mid[g],sm(x/.14)*.6+.4,1)
            H[a:e]=(s.h[g]*mc*md+dep*(gv-1)*(g!=s.sk)+ -.03*np.where(s.mid[g],np.exp(-(x/.045)**2),0)); Z[a:e]=np.where(g==s.sk,-1,g); K[a:e]=np.where(g==s.sk,1,gv*(.75+.25*mc)*np.where(s.mid[g],sm(x/.05)*.4+.6,1))
            same=(s.lab[j]==g[:,None]); wu=w*same; u=(wu*s.U[j]).sum(1)/np.maximum(wu.sum(1),1e-9); ph=u*s.NF[g]; pp=P[a:e]; ph=ph+.35*np.sin(pp[:,1]*2.1+ph*.9)+.2*np.sin(pp[:,0]*3.3+pp[:,1]*1.7+ph*.37); R[a:e]=np.where(g==s.sk,0,(.6*np.sin(ph*2*np.pi)+.4*np.sin(ph*4.3*np.pi+1))*np.clip(mf*1.3-.3,0,1))
        return H,Z,K,R
    def zones(s): return s.z
if __name__=='__main__': build()
