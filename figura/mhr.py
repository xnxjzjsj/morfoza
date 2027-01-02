# Momentum Human Rig (Meta, Apache 2.0) w samym numpy: szkielet, wagi i poprawki kształtu. MHR=katalog z rig.npz i lod1.npz
import numpy as np,os
G_=os.environ['MHR'].rstrip('/')+'/'; A='mhr_'
R=np.load(G_+'rig.npz'); N=[str(x) for x in R['joint_names']]; PN=[str(x) for x in R['parameter_names']]; PAR=R['joint_parents']
if not os.path.exists(A+'D.npy'):
    z=np.load(G_+'lod1.npz')
    for k,n in(('corrective_blendshapes','D'),('base_shape','B'),('faces','F'),('shape_vectors','S'),('skin_indices','SI'),('skin_weights','SW')): np.save(A+n+'.npy',z[k])
D=np.load(A+'D.npy',mmap_mode='r'); B=np.load(A+'B.npy').astype(float); F=np.load(A+'F.npy'); SV=np.load(A+'S.npy'); SI=np.load(A+'SI.npy'); SW=np.load(A+'SW.npy').astype(float)
PT=R['parameter_transform'].astype(float); OFF=R['joint_offsets'].astype(float); PRE=R['joint_prerotations'].astype(float); IB=R['inverse_bind_pose'].astype(float)
def qm(q): # kwaternion xyzw -> macierz
    x,y,z,w=np.moveaxis(q/np.linalg.norm(q,axis=-1,keepdims=True),-1,0); return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def eul(r): # xyz: Rz Ry Rx
    c,s=np.cos(r),np.sin(r); cx,cy,cz=np.moveaxis(c,-1,0); sx,sy,sz=np.moveaxis(s,-1,0)
    return np.stack([np.stack([cy*cz,-cx*sz+sx*sy*cz,sx*sz+cx*sy*cz],-1),np.stack([cy*sz,cx*cz+sx*sy*sz,-sx*cz+cx*sy*sz],-1),np.stack([-sy,sx*cy,cx*cy],-1)],-2)
PM=qm(PRE); IBM=qm(IB[:,3:7])
si=R['0.sparse_indices']; sw=R['0.sparse_weight']; W=np.zeros((3000,750)); W[si[0],si[1]]=sw
def feats(jp):
    M=eul(jp.reshape(127,7)[2:,3:6]); f=np.concatenate([M[:,0,:],M[:,1,:]],-1).copy(); f[:,0]-=1; f[:,4]-=1; return f.ravel()
def act(jp): return np.maximum(W@feats(jp),0)
def fk(jp):
    jp=jp.reshape(127,7); T=np.zeros((127,3)); Q=np.zeros((127,3,3)); s=np.ones(127); L=PM@eul(jp[:,3:6])
    for j in range(127):
        t=jp[j,:3]+OFF[j]; sc=2**jp[j,6]; p=PAR[j]
        if p<0: T[j],Q[j],s[j]=t,L[j],sc
        else: T[j]=T[p]+s[p]*Q[p]@t; Q[j]=Q[p]@L[j]; s[j]=s[p]*sc
    return T,Q,s
def run(pose={},ident=None,corr=True,extra=None):
    v=np.zeros(PT.shape[1]); 
    for k,x in pose.items(): v[PN.index(k)]=x
    jp=PT@v; rest=B.copy()
    if ident is not None: rest+=np.einsum('n,nvd->vd',ident,SV[:len(ident)])
    if corr:
        a=act(jp); i=np.where(a>1e-5)[0]; rest+=np.tensordot(a[i],np.asarray(D[i]),1)
    return skin(rest,*fk(jp)),fk(jp)
def skin(rest,T,Q,s):
    G=Q@IBM; t=T+s[:,None]*np.einsum('jab,jb->ja',Q,IB[:,:3]); S=s*IB[:,7]
    o=np.zeros_like(rest)
    for k in range(8): j=SI[:,k]; o+=SW[:,k:k+1]*(t[j]+S[j][:,None]*np.einsum('vab,vb->va',G[j],rest))
    return o
from PIL import Image
def draw(V,F,yaw=0,pitch=0,S=420,c=None,h=200,col=None):
    y,p=np.radians(yaw),np.radians(pitch); Ry=np.array([[np.cos(y),0,-np.sin(y)],[0,1,0],[np.sin(y),0,np.cos(y)]]); Rx=np.array([[1,0,0],[0,np.cos(p),-np.sin(p)],[0,np.sin(p),np.cos(p)]])
    c=(V.min(0)+V.max(0))/2 if c is None else c; q=(V-c)@(Rx@Ry).T; k=S/h; t=q[F]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); ar=np.linalg.norm(n,axis=1)
    vn=np.zeros_like(q); [np.add.at(vn,F[:,i],n) for i in range(3)]; vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-9
    m=max(2,int(np.ceil(np.sqrt(ar.max())*k*.9))); m=min(m,9); im=np.full((S,S),-1e9); sh=np.zeros((S,S,3))
    for a in range(m+1):
        for b in range(m+1-a):
            w=np.array([a,b,m-a-b])/m; P=np.tensordot(t,w,([1],[0])); nn=np.tensordot(vn[F],w,([1],[0])); nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9
            x=(P[:,0]*k+S/2).astype(int); yy=(S/2-P[:,1]*k).astype(int); g=(x>=0)&(x<S)&(yy>=0)&(yy<S); x,yy,z,nn=x[g],yy[g],P[g,2],nn[g]; o=np.argsort(z); x,yy,z,nn=x[o],yy[o],z[o],nn[o]
            f=z>im[yy,x]; x,yy,z,nn=x[f],yy[f],z[f],nn[f]; im[yy,x]=z
            l=np.clip(nn@np.array([-.45,.55,.7]),0,1)*.75+.22; sh[yy,x]=l[:,None]*(230 if col is None else col[F[g.nonzero()[0][o][f]][:,0]])
    return Image.fromarray(sh.clip(0,255).astype('u1'))
