# Przenosi na naszą siatkę sposób, w jaki porusza się MHR: wagi kości, stawy i poprawki kształtu. low.npz + fit.npz -> nowy.npz, nowy.json
import json
from mhr import *
from scipy.spatial import cKDTree
L=np.load('low.npz'); f=np.load('fit.npz'); K=.1
P,NO,T=L['P'].astype(float),L['N'].astype(float),L['T']; jp=f['jp']; z=jp.copy().reshape(127,7); z[:,3:6]=0; z[1,0:3]=0
Tf,Qf,sf=fk(jp); T0,Q0,s0=fk(z); base=B+np.einsum('n,nvd->vd',f['ic'],SV[:45])
U=K*skin(base,Tf,Qf,sf); FF=F[(U[F][:,:,0].mean(1)>-.6)]
# najbliższy punkt na powierzchni MHR
def closest(p,tri):
    a,b,c=tri[:,0],tri[:,1],tri[:,2]; ab,ac,ap=b-a,c-a,p-a; d1=(ab*ap).sum(1);d2=(ac*ap).sum(1); bp=p-b; d3=(ab*bp).sum(1);d4=(ac*bp).sum(1); cp=p-c; d5=(ab*cp).sum(1);d6=(ac*cp).sum(1)
    va=d3*d6-d5*d4; vb=d5*d2-d1*d6; vc=d1*d4-d3*d2; den=np.maximum(np.abs(va+vb+vc),1e-15); v=vb/den; w=vc/den; W=np.stack([1-v-w,v,w],1)
    e=(W<0).any(1)
    if e.any():
        best=np.full(e.sum(),1e9); R_=np.zeros((e.sum(),3)); q=p[e]
        for i,j in((0,1),(1,2),(0,2)):
            x,y=tri[e][:,i],tri[e][:,j]; t=np.clip(((q-x)*(y-x)).sum(1)/np.maximum(((y-x)**2).sum(1),1e-15),0,1); d=np.linalg.norm(x+t[:,None]*(y-x)-q,axis=1); k=d<best; best[k]=d[k]; r=np.zeros((k.sum(),3)); r[:,i]=1-t[k]; r[:,j]=t[k]; R_[k]=r
        W[e]=R_
    return W
cen=U[FF].mean(1); fn=np.cross(U[FF][:,1]-U[FF][:,0],U[FF][:,2]-U[FF][:,0]); fn/=np.linalg.norm(fn,axis=1)[:,None]+1e-12
_,cj=cKDTree(cen).query(P,k=24); best=np.full(len(P),1e9); tr=np.zeros(len(P),int); bw=np.zeros((len(P),3))
for k in range(24):
    t=FF[cj[:,k]]; W=closest(P,U[t]); q=(U[t]*W[:,:,None]).sum(1); c=np.linalg.norm(q-P,axis=1)+.25*(1-(fn[cj[:,k]]*NO).sum(1)); m=c<best; best[m]=c[m]; tr[m]=cj[m,k]; bw[m]=W[m]
print('odległość od wzoru',np.percentile(np.linalg.norm((U[FF[tr]]*bw[:,:,None]).sum(1)-P,axis=1),[50,90,99,100]).round(3))
# wagi: połączone z trzech rogów, wygładzone po siatce
nj=127; Wd=np.zeros((len(B),nj)); [np.add.at(Wd,(np.arange(len(B)),SI[:,k]),SW[:,k]) for k in range(8)]
w=(Wd[FF[tr]]*bw[:,:,None]).sum(1)
key=np.round(P*1e4).astype(int); _,uq=np.unique(key,axis=0,return_inverse=True); uq=uq.ravel(); nu=uq.max()+1
import scipy.sparse as sp
E_=np.concatenate([uq[T[:,[0,1]]],uq[T[:,[1,2]]],uq[T[:,[2,0]]]]); A_=sp.coo_matrix((np.ones(len(E_)*2),(np.r_[E_[:,0],E_[:,1]],np.r_[E_[:,1],E_[:,0]])),(nu,nu)).tocsr(); A_.data[:]=1; A_=sp.diags(1/np.asarray(A_.sum(1)).ravel())@A_
first=np.zeros(nu,int); first[uq]=np.arange(len(P)); wu=w[first]; handu=wu[:,[N.index(n) for n in N if n.startswith('l_') and any(k in n for k in('pinky','ring','middle','index','thumb'))]].sum(1)>.05
for _ in range(3): wu=np.where(handu[:,None],wu,.5*wu+.5*(A_@wu))
w=wu[uq]
# nasze kości i to, co do nich należy w MHR
CEN={'hip':['root'],'low':['c_spine0'],'mid':['c_spine1'],'up':['c_spine2'],'chest':['c_spine3'],'neck':['c_neck','c_neck_twist0_proc','c_neck_twist1_proc'],'head':['c_head','c_jaw']}
SID={'clav':['clavicle'],'ua0':['uparm_twist0_proc'],'ua1':['uparm_twist1_proc'],'ua2':['uparm_twist2_proc'],'ua3':['uparm_twist3_proc'],'ua':['uparm','uparm_twist4_proc'],'fa':['lowarm'],**{f'fa{k}':[f'lowarm_twist{k}_proc'] for k in(1,2,3,4)},'wr':['wrist_twist'],'hand':['wrist','pinky0','thumb0'],
 **{f'f{a}{b}':[f'{n}{b}']+([f'{n}_null'] if b==3 else []) for a,n in((1,'thumb'),(2,'index'),(3,'middle'),(4,'ring'),(5,'pinky')) for b in(1,2,3)},
 'th0':['upleg_twist0_proc'],'th1':['upleg_twist1_proc'],'th2':['upleg_twist2_proc'],'th3':['upleg_twist3_proc'],'th':['upleg','upleg_twist4_proc'],'sh':['lowleg'],**{f'sh{k}':[f'lowleg_twist{k}_proc'] for k in(1,2,3,4)},'ft':['foot','talocrural','subtalar','transversetarsal'],'toe':['ball']}
names=list(CEN)+[k+s for s in('.L','.R') for k in SID]; G=np.zeros((len(P),len(names))); HEAD={}; Q={}
for k,v in CEN.items():
    G[:,names.index(k)]+=w[:,[N.index(n) for n in v]].sum(1); HEAD[k]=(K*T0[N.index(v[0])]).round(3).tolist(); Q[k]=Q0[N.index(v[0])]
for s,t in(('.L','l_'),('.R','r_')):
    for k,v in SID.items():
        G[:,names.index(k+s)]+=w[:,[N.index(t+n) for n in v]].sum(1)
        if s=='.L': i=N.index(t+v[1 if k=='ft' else 0]); HEAD[k]=(K*T0[i]).round(3).tolist(); Q[k]=Q0[i]
TIP={f'f{a}3':(K*T0[N.index(f'l_{n}_null')]).round(3).tolist() for a,n in((1,'thumb'),(2,'index'),(3,'middle'),(4,'ring'),(5,'pinky'))}
print('wagi poza kośćmi',(1-G.sum(1)).max())
# do pozycji wyjściowej MHR (odwrotne zgięcie)
def blend(T,Q,s): g=np.einsum('j,jab->jab',s*IB[:,7],Q@IBM); t=K*(T+s[:,None]*np.einsum('jab,jb->ja',Q,IB[:,:3])); return np.einsum('vj,jab->vab',w,g),w@t
Ma,ta=blend(Tf,Qf,sf); Mb,tb=blend(T0,Q0,s0); R_=Mb@np.linalg.inv(Ma); Pn=np.einsum('vab,vb->va',R_,P-ta)+tb; Nn=np.einsum('vab,vb->va',np.linalg.inv(R_).transpose(0,2,1),NO); Nn/=np.linalg.norm(Nn,axis=1)[:,None]
c0=P[:,0]==0; Pn[c0,0]=0; Nn[c0,0]=0; Nn/=np.linalg.norm(Nn,axis=1)[:,None]
c0=Pn[:,0]==0; sw_=[names.index(n[:-2]+('.R' if n.endswith('.L') else '.L')) if '.' in n else names.index(n) for n in names]; G[c0]=(G[c0]+G[c0][:,sw_])/2 # na linii środka obie połowy muszą się schodzić
o=np.argsort(-G,1)[:,:6]; sw=np.take_along_axis(G,o,1); print('wagi poza szóstką',np.percentile(1-sw.sum(1)/G.sum(1),[99,100]).round(3)); sw/=sw.sum(1)[:,None]; q=np.round(sw*255).astype(int); q[:,0]+=255-q.sum(1)
np.savez('nowy.npz',P=Pn,N=Nn,UV=L['UV'],T=T,SK=o.astype('u1'),SW=q.astype('u1'),tr=FF[tr],bw=bw,w=w)
json.dump({'names':names,'HEAD':HEAD,'TIP':TIP,'Q':{k:v.tolist() for k,v in Q.items()},'sole':float(Pn[:,1].min())},open('nowy.json','w'))
print('dół',Pn[:,1].min(),'góra',Pn[:,1].max()); 
for k in('clav','ua','fa','hand','th','sh','ft','toe'): print(k,HEAD[k],'oś zgięcia',Q[k][:,2].round(2))
