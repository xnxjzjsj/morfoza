# Dopasowanie MHR (poza, długości kości, sylwetka) do naszej postaci -> fit.npz
import json
from mhr import *
from scipy.spatial import cKDTree
b=np.load('body.npz'); J=json.load(open('body.json'))['bones']; used=b['used']; mV=b['V']; mF=b['F']
mT=np.concatenate([mF[:,[0,1,2]],mF[:,[0,2,3]]]); mT=mT[(mT[:,0]!=mT[:,2])&(mT[:,1]!=mT[:,2])]
def vnorm(V,T): n=np.zeros_like(V); f=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); [np.add.at(n,T[:,i],f) for i in range(3)]; return n/(np.linalg.norm(n,axis=1)[:,None]+1e-9)
mN=vnorm(mV,mT)
# gęste punkty celu
c=[(a,bb,1-a-bb) for a in(0,.25,.5,.75,1) for bb in(0,.25,.5,.75,1) if a+bb<=1]; tP=np.concatenate([(mV[mT]*np.array(w)[None,:,None]).sum(1) for w in c]); tN=np.concatenate([(mN[mT]*np.array(w)[None,:,None]).sum(1) for w in c]); tN/=np.linalg.norm(tN,axis=1)[:,None]+1e-9; tree=cKDTree(tP)
pos=['root_ty','root_tz','root_rx']  # root_* sprawdzane niżej
side=['clavicle_ry','clavicle_rz','uparm_twist','uparm_ry','uparm_rz','elbow_bend','lowarm_twist','wrist_ry','wrist_rz','upleg_twist','upleg_ry','upleg_rz','knee_bend','lowleg_twist','foot_bend','foot_lean0','ball_bend']+[f'{f}{k}_rz' for f in('index','middle','ring','pinky') for k in(1,2,3)]+[f'{f}1_ry' for f in('index','middle','ring','pinky')]+['thumb0_ry','thumb0_rz','thumb1_rx','thumb1_ry','thumb1_rz','thumb2_rz','thumb3_rz']
cen=['spine_bend0','spine_bend1','neck_bend','head_bend']
scl=[n for n in PN if n.startswith('scale_') and '_r_' not in n and '_l_' not in n and 'eye' not in n]+['hands']+[n.replace('scale_l_','') for n in PN if n.startswith('scale_l_') and 'hands' not in n]
names=['ty','tz','pitch']+cen+side+scl; NI=45
def expand(x):
    v=np.zeros(PT.shape[1]); d=dict(zip(names,x)); rx,ry,rz=PN.index('root_rx'),PN.index('root_ry'),PN.index('root_rz')
    v[PN.index('root_ty')]=d['ty']; v[PN.index('root_tz')]=d['tz']; v[rx]=d['pitch']
    for n in cen: v[PN.index(n)]=d[n]
    for n in side:
        for s in 'lr': v[PN.index(f'{s}_{n}')]=d[n]
    for n in scl:
        if n=='hands': v[PN.index('scale_l_hands')]=v[PN.index('scale_r_hands')]=d[n]
        elif n in PN: v[PN.index(n)]=d[n]
        else:
            for s in 'lr': v[PN.index(f'scale_{s}_{n}')]=d[n]
    return PT@v
def sk(rest,idx,T,Q,s):
    G=Q@IBM; t=T+s[:,None]*np.einsum('jab,jb->ja',Q,IB[:,:3]); S=s*IB[:,7]; j=SI[idx]; w=SW[idx]
    return (w[:,:,None]*(t[j]+S[j][:,:,None]*np.einsum('vkab,vb->vka',G[j],rest))).sum(1)
K=.1 # cm -> dm
def verts(x,ic,idx): return K*sk(B[idx]+np.einsum('n,nvd->vd',ic,SV[:NI][:,idx]),idx,*fk(expand(x)))
Jm={'l_uparm':'upperarm01.L','l_lowarm':'lowerarm01.L','l_wrist':'wrist.L','l_upleg':'upperleg01.L','l_lowleg':'lowerleg01.L','l_foot':'foot.L','l_index1':'finger2-1.L','l_index3':'finger2-3.L','l_middle1':'finger3-1.L','l_middle3':'finger3-3.L','l_ring1':'finger4-1.L','l_ring3':'finger4-3.L','l_pinky1':'finger5-1.L','l_pinky3':'finger5-3.L','l_thumb1':'finger1-1.L','l_thumb2':'finger1-2.L','l_thumb3':'finger1-3.L','c_head':'head','c_neck':'neck01'}
ji=[N.index(a) for a in Jm]; jt=np.array([J[v]['head'] for v in Jm.values()]); jw=np.array([1,1,1,.6,1,1]+[1]*11+[.3,.3])
# skąd model patrzy i osie korzenia
x=np.zeros(len(names)); ic=np.zeros(NI); x[0]=0; x[names.index('uparm_ry')]=0
scale=np.array([10 if n in('ty','tz') else 1. for n in names])
reg=np.array([0 if n in('ty','tz') else .02 if n in('pitch',) else .05 if n in side or n in cen else .12 for n in names]); 
def solve_step(res,jac,x,ic,rx,ri,step=1.):
    nx=len(x); A=jac.T@jac+np.diag(np.concatenate([(rx)**2*len(res),np.full(NI,ri**2*len(res))])); g=jac.T@res+np.concatenate([rx**2*len(res)*(x),ri**2*len(res)*ic]); dl=np.linalg.solve(A,-g); return x+step*dl[:nx],ic+step*dl[nx:]
def jac_pose(fn,x,f0):
    Jc=np.zeros((f0.size,len(x)))
    for i in range(len(x)): h=1e-3*scale[i]; y=x.copy(); y[i]+=h; Jc[:,i]=((fn(y)-f0)/h).ravel()
    return Jc
for it in range(25):
    fn=lambda y: K*fk(expand(y))[0][ji]; f0=fn(x); r=((f0-jt)*jw[:,None]).ravel(); Jc=jac_pose(fn,x,f0)*np.repeat(jw,3)[:,None]; r0=r; 
    xn,_=solve_step(r,np.hstack([Jc,np.zeros((len(r),NI))]),x,ic*0,np.maximum(reg,1e-4)*.4,.1); x=x+np.clip(xn-x,-.4*scale,.4*scale)
print('stawy',np.abs(r).max().round(3),np.linalg.norm((fn(x)-jt),axis=1).round(2))
rng=np.random.RandomState(0); V0=B; left=np.where((V0[:,0]>-.5))[0]
face=(V0[:,1]>153)&(V0[:,2]>3); w_hand=SW[np.arange(len(B)),0]
for it in range(26):
    idx=rng.choice(left,3000,replace=False); idx=np.concatenate([idx[~face[idx]],idx[face[idx]][::4]])
    full=verts(x,ic,np.arange(len(B))); n=vnorm(full,F)[idx]; f0=full[idx]
    d,j=tree.query(f0,k=10); cs=(tN[j]*n[:,None]).sum(2); cost=d+(1-cs)*.5; bb=np.argmin(cost,1); jj=j[np.arange(len(idx)),bb]; lim=max(.35,1.2-.08*it); ok=(cs[np.arange(len(idx)),bb]>.5)&(d[np.arange(len(idx)),bb]<lim)
    idx,f0,jj=idx[ok],f0[ok],jj[ok]; P,Nn=tP[jj],tN[jj]; wp=.25
    fn=lambda y: verts(y,ic,idx); Jc=jac_pose(fn,x,f0); 
    Tt,Q,s=fk(expand(x)); G=Q@IBM; S=s*IB[:,7]; jn=SI[idx]; w=SW[idx]; M=(w[:,:,None,None]*S[jn][:,:,None,None]*G[jn]).sum(1); Ji=K*np.einsum('vab,nvb->van',M,SV[:NI][:,idx]).reshape(-1,NI)
    Jf=np.hstack([Jc,Ji]); D=f0-P; rb=1/(1+(np.linalg.norm(D,axis=1)/.25)**2)**.5
    Jn=np.einsum('va,vak->vk',Nn,Jf.reshape(len(idx),3,-1))*rb[:,None]; rn=(D*Nn).sum(1)*rb; res=np.concatenate([rn,(D*rb[:,None]).ravel()*wp]); JJ=np.vstack([Jn,Jf*np.repeat(rb,3)[:,None]*wp])
    # stawy jako miękka wskazówka
    fj=lambda y: K*fk(expand(y))[0][ji]; g0=fj(x); wj=np.sqrt(len(idx))*(.25 if it<8 else .08); res=np.concatenate([res,((g0-jt)*jw[:,None]).ravel()*wj]); JJ=np.vstack([JJ,np.hstack([jac_pose(fj,x,g0)*np.repeat(jw,3)[:,None]*wj,np.zeros((len(ji)*3,NI))])])
    xn,icn=solve_step(res,JJ,x,ic,reg*.06,.004); x=x+np.clip(xn-x,-.3*scale,.3*scale); ic=ic+np.clip(icn-ic,-1.5,1.5)
    if it%5==0 or it>23: print(it,len(idx),'odchyłka',np.median(np.abs((D*Nn).sum(1))).round(4),np.percentile(np.abs((D*Nn).sum(1)),90).round(3))
print({n:round(float(np.degrees(v) if n in side+cen+['pitch'] else v),2) for n,v in zip(names,x) if n in side[:17]+cen+scl[:14]+['ty','tz','pitch','hands']}); print('ident',ic.round(1))
np.savez('fit.npz',x=x,ic=ic,jp=expand(x),names=np.array(names),V=verts(x,ic,np.arange(len(B))))
U=verts(x,ic,np.arange(len(B))); im=Image.new('RGB',(450*4,900))
for i,y in enumerate((0,90,180,35)): im.paste(draw(U,F,y,S=450,h=19,c=np.array([0,.9,.5])),(i*450,0)); im.paste(draw(mV,mT,y,S=450,h=19,c=np.array([0,.9,.5])),(i*450,450))
im.save('fit.jpg')
