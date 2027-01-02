import os, bpy,numpy as np,json,sys,struct
from collections import defaultdict
from scipy.spatial import cKDTree
from dens import dense; from mapa import Map
SIZE=1024
D=os.environ['MAKEHUMAN'].rstrip('/')+'/makehuman/data/'
B=np.load('body.npz'); V=B['V']; rig=json.load(open('body.json'))
# ściany z siatką UV; oczy osobno
vt=[];F=[];FT=[];eye=[];g=None
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='vt': vt.append([float(p[1]),float(p[2])])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f' and g in('body','helper-l-eye'):
        a=[[int(y)-1 for y in x.split('/')[:2]] for x in p[1:]]
        F.append([x[0] for x in a]); FT.append([x[1] for x in a]); eye.append(g!='body')
vt=np.array(vt); cx=np.array([V[f].mean(0) for f in F]); tx=np.array([vt[f].mean(0) for f in FT])
mouth=(tx[:,1]<.14)&(tx[:,0]>.755)
half=cx[:,0]>0
# wagi na uproszczony szkielet
CEN={'root':'hip','pelvis.L':'hip','pelvis.R':'hip','spine05':'low','spine04':'low','spine03':'mid','spine02':'mid','spine01':'chest','breast.L':'chest','breast.R':'chest','neck01':'neck','neck02':'neck','neck03':'neck'}
ARM={'clavicle':'clav','shoulder01':'clav','upperarm01':'ua','upperarm02':'ua2','lowerarm01':'fa','lowerarm02':'fa2','wrist':'hand','upperleg01':'th','upperleg02':'th2','lowerleg01':'sh','lowerleg02':'sh','foot':'ft'}
def bone(k):
    if k in CEN: return CEN[k]
    b,_,s=k.partition('.'); 
    if b in ARM: return ARM[b]+'.'+s
    if b.startswith('metac'): return 'hand.'+s
    if b.startswith('toe'): return 'toe.'+s
    if b.startswith('finger'): return 'f'+b[6]+b[8]+'.'+s
    return 'head'
W=defaultdict(lambda:np.zeros(len(V)))
for k,l in rig['weights'].items():
    for i,w in l: W[bone(k)][i]+=w
hd=rig['bones']; BN=['hip','low','mid','chest','neck','head']+[x+'.L' for x in ['clav','ua','ua2','fa','fa2','hand']+[f'f{a}{b}' for a in range(1,6) for b in range(1,4)]+['th','th2','sh','ft','toe']]
names=BN+[b[:-2]+'.R' for b in BN if b.endswith('.L')]
inv={'hip':'root','low':'spine05','mid':'spine03','chest':'spine01','neck':'neck01','head':'head'}
for a,b in [('clav','clavicle'),('ua','upperarm01'),('ua2','upperarm02'),('fa','lowerarm01'),('fa2','lowerarm02'),('hand','wrist'),('th','upperleg01'),('th2','upperleg02'),('sh','lowerleg01'),('ft','foot')]: inv[a+'.L']=b+'.L'
for a in range(1,6):
    for b in range(1,4): inv[f'f{a}{b}.L']=f'finger{a}-{b}.L'
inv['toe.L']='toe3-1.L'
head={b:hd[inv[b]]['head'] for b in BN}; tips={f'f{a}3.L':hd[f'finger{a}-3.L']['tail'] for a in range(1,6)}
ew=np.zeros(len(V)); ev=np.unique([i for f,e in zip(F,eye) if e for i in f])
for k in list(W): W[k][ev]=0
W['head'][ev]=1
# 1) półsiatka z UV: nowe rozwinięcie i pakowanie w Blenderze, 2) zagęszczenie
M=Map()
bpy.ops.wm.read_factory_settings(use_empty=True)
def make(sel,name):
    fs=[F[i] for i in sel]; u=np.unique(np.concatenate(fs)); mp={v:i for i,v in enumerate(u)}
    me=bpy.data.meshes.new(name); me.from_pydata(V[u].tolist(),[],[[mp[x] for x in f] for f in fs]); uv=me.uv_layers.new(name='uv'); k=0
    for i in sel:
        for t in FT[i]: uv.data[k].uv=vt[t]; k+=1
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    for n in names:
        if n in W and W[n][u].any():
            vg=o.vertex_groups.new(name=n)
            for i,v in enumerate(u):
                if W[n][v]>1e-4: vg.add([i],float(W[n][v]),'REPLACE')
    return o,u
allsel=[i for i in range(len(F)) if not mouth[i]]
o,u=make(allsel,'b')
bpy.context.view_layer.objects.active=o; o.select_set(True)
md=o.modifiers.new('s','SUBSURF'); md.levels=1; md.uv_smooth='PRESERVE_BOUNDARIES'; bpy.ops.object.modifier_apply(modifier='s')
me=o.data; n=len(me.vertices); P=np.zeros(n*3,'f'); me.vertices.foreach_get('co',P); P=P.reshape(-1,3).astype(float); N=np.zeros(n*3,'f'); me.vertices.foreach_get('normal',N); N=N.reshape(-1,3).astype(float)
H,Z,K,R=M.eval(P,N)
def smooth01(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def regions(P):
    P=M.wzor(P)
    x=np.abs(P[:,0]); y,z=P[:,1],P[:,2]
    hem=-1.75+.12*x; top=1.72-.16*z*0; cloth=(y<top)&(y>hem)&((x<2.35))
    hr=np.array([0,8.42,.42]); q=(P-hr)/np.array([.78,.95,1.02]); 
    line=np.interp(z,[-.3,-.05,.12,.3,.5,.85,1.2],[7.62,7.72,8.25,8.38,8.55,8.86,8.9])+.012*np.sin(x*31+y*3)*np.sin(z*27+1)
    hair=(y>line)&(y>7.2)
    ear=(x>.74)&(y<8.35)&(y>7.55)&(z<.75)&(z>-.1); return cloth,hair&~ear
cloth,hair=regions(P)
# spodenki: gładka, luźniejsza warstwa; włosy: lekko uniesione
nb=defaultdict(set)
for e in me.edges: a,b=e.vertices; nb[a].add(b); nb[b].add(a)
NB=[np.array(sorted(nb[i])) for i in range(n)]
Q=P+N*(H*np.where(cloth,.3,.55))[:,None]
C=np.where(cloth)[0]; S=Q.copy(); base=Q.copy()
for it in range(60):
    T=S.copy()
    for i in C: T[i]=S[NB[i]].mean(0)*.6+S[i]*.4
    S=T
PW=M.wzor(P); y=PW[:,1]; out=.02+.05*smooth01((1.5-y)/2.2)
d=((S-Q)*N).sum(1); Q[cloth]=Q[cloth]+N[cloth]*(np.maximum(d[cloth],0)+out[cloth])[:,None]
ys=np.clip((PW[:,1]-7.9)/.5,0,1); Q[hair]+=N[hair]*(.012+.06*ys[hair])[:,None]
me.vertices.foreach_set('co',Q.astype('f').ravel()); me.update()
# tylko lewa połowa (x>0), prostsza siatka twarzy, dłoni i stóp
import bmesh
bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().x<0],context='FACES'); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
vg=o.vertex_groups.new(name='dec'); 
for v,(x,y,z) in zip(me.vertices,M.wzor(np.array([v.co[:] for v in me.vertices]))):
    fine=.35
    if y>7.1: fine=.9
    if x>5.0: fine=.95
    if y<-7.0: fine=.95
    if x<.02: fine=0
    vg.add([v.index],fine,'REPLACE')
md=o.modifiers.new('d','DECIMATE'); md.ratio=float(sys.argv[1]) if len(sys.argv)>1 else .5; md.vertex_group='dec'; md.vertex_group_factor=2; bpy.ops.object.modifier_apply(modifier='d')
for v in me.vertices:
    if v.co.x<.012: v.co.x=0
# nowe UV
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.seams_from_islands(mark_seams=True)
bm=bmesh.from_edit_mesh(me); sh=np.array(hd['upperarm01.L']['head']); ax=np.array(hd['lowerarm01.L']['head'])-sh; ax/=np.linalg.norm(ax)
def cut(val): # szew wzdłuż przekroju
    for e in bm.edges:
        a,b=[val(np.array(v.co)) for v in e.verts]
        if a is None or b is None: continue
        if (a>0)!=(b>0) and False: e.seam=True
side={}
for f in bm.faces:
    c=np.array(f.calc_center_median()); q=c-sh; arm=q@ax>.75 and c[1]>1.2 and np.linalg.norm(q-(q@ax)*ax)<(1.0 if q@ax<2.2 else 9) and (q@ax>1.6 or c[0]>2.35); leg=c[1]<-1.2; side[f.index]=(arm,leg)
for e in bm.edges:
    if len(e.link_faces)==2 and side[e.link_faces[0].index]!=side[e.link_faces[1].index]: e.seam=True
bmesh.update_edit_mesh(me)
bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.004); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
bm=bmesh.from_edit_mesh(me); uvl=bm.loops.layers.uv.active
for f in bm.faces: # głowa, dłonie i stopy dostają trochę mniej miejsca
    pass
bpy.ops.uv.pack_islands(margin=.006,rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
# eksport: wierzchołki rozdzielone na szwach
me.calc_loop_triangles(); uv=np.zeros(len(me.loops)*2,'f'); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); print('uv',uv.min(0),uv.max(0))
VV=np.array([v.co[:] for v in me.vertices]); NN=np.array([v.normal[:] for v in me.vertices]); gi={g.index:g.name for g in o.vertex_groups}
c0=VV[:,0]==0; NN[c0,0]=0; ln=np.linalg.norm(NN,axis=1); NN[ln<1e-3]=[0,0,1]; NN/=np.maximum(ln,1e-3)[:,None]; NN[ln<1e-3]=[0,0,1]
idx={};OV=[];T=[]
for t in me.loop_triangles:
    r=[]
    for li in t.loops:
        v=me.loops[li].vertex_index; k=(v,round(float(uv[li][0]),5),round(float(uv[li][1]),5))
        if k not in idx: idx[k]=len(OV); OV.append((v,uv[li]))
        r.append(idx[k])
    T.append(r)
T=np.array(T); vi=np.array([a for a,_ in OV]); UV=np.array([b for _,b in OV]); PO=VV[vi]; NO=NN[vi]
SK=np.zeros((len(vi),4),'u1'); SW=np.zeros((len(vi),4),'u1')
for i,v in enumerate(vi):
    l=sorted([(g.weight,names.index(gi[g.group])) for g in me.vertices[v].groups if gi[g.group]!='dec'],reverse=True)[:4]; s=sum(a for a,_ in l); w=[round(a/s*255) for a,_ in l]; w[0]+=255-sum(w)
    for j,(a,b) in enumerate(l): SK[i,j]=b; SW[i,j]=w[j]
print('wierzchołki',len(PO),'trójkąty',len(T))
np.savez('low.npz',P=PO,N=NO,UV=UV,T=T,SK=SK,SW=SW); json.dump({'names':names,'head':head,'tips':tips},open('low.json','w'))
# ---- tekstury: każdy piksel liczony wprost na powierzchni
S=SIZE; buf=np.full((S,S),-1); bar=np.zeros((S,S,3))
uvp=UV*S
for ti,(a,b,c) in enumerate(T):
    A,Bb,Cc=uvp[a],uvp[b],uvp[c]; x0,y0=np.floor(np.minimum(np.minimum(A,Bb),Cc)-1.5).astype(int); x1,y1=np.ceil(np.maximum(np.maximum(A,Bb),Cc)+1.5).astype(int); x0=max(x0,0);y0=max(y0,0);x1=min(x1,S);y1=min(y1,S)
    X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5); den=(Bb[1]-Cc[1])*(A[0]-Cc[0])+(Cc[0]-Bb[0])*(A[1]-Cc[1])
    if abs(den)<1e-9: continue
    l1=((Bb[1]-Cc[1])*(X-Cc[0])+(Cc[0]-Bb[0])*(Y-Cc[1]))/den; l2=((Cc[1]-A[1])*(X-Cc[0])+(A[0]-Cc[0])*(Y-Cc[1]))/den; l3=1-l1-l2; mn=np.minimum(np.minimum(l1,l2),l3)
    sub=buf[y0:y1,x0:x1]; sb=bar[y0:y1,x0:x1]; inside=mn>=-1e-6; ok=inside|((sub<0)&(mn>-.6)&(mn*np.sqrt(abs(den))>-2.2)); sub[ok]=ti; sb[ok]=np.stack([l1,l2,l3],-1)[ok]
m=buf>=0; ti=buf[m]; w=bar[m]; tt=T[ti]; print('pokrycie',m.mean())
p=(PO[tt]*w[...,None]).sum(1); nl=(NO[tt]*w[...,None]).sum(1); nl/=np.linalg.norm(nl,axis=1)[:,None]
t1=cKDTree(P); dd,jj=t1.query(p,k=4); ww=1/(dd+1e-4)**2; ww/=ww.sum(1)[:,None]; n0=(N[jj]*ww[...,None]).sum(1); n0/=np.linalg.norm(n0,axis=1)[:,None]
p0=p # punkt na skórze (bez wypukłości)
cl,hr=regions(p); 
e1=np.cross(n0,np.where(np.abs(n0[:,1:2])<.9,[[0,1,0]],[[1,0,0]])); e1/=np.linalg.norm(e1,axis=1)[:,None]; e2=np.cross(n0,e1); eps=.012
def height(q):
    h,z,k,r=M.eval(q,n0); return h*.9+r*.0022,z,k
h0,z0,k0=height(p0); ha,_,_=height(p0+e1*eps); hb,_,_=height(p0+e2*eps)
# włosy i materiał spodenek
def noise(q,f): 
    s=np.zeros(len(q))
    for i,(a,b,c) in enumerate([(1,.3,.2),(.2,1,.4),(.5,-.3,1),(-.8,.6,.5)]): s+=np.sin(f*(a*q[:,0]+b*q[:,1]+c*q[:,2])+i*1.7+1.3*np.sin(f*.43*(c*q[:,0]-a*q[:,1]+b*q[:,2])+i))
    return s/4
def hairh(q): 
    a=np.arctan2(q[:,0],q[:,2]-.1); return .030*np.sin(a*46+2.2*noise(q,5))*(.5+.5*noise(q,7))+.022*noise(q,13)
def clothh(q): return .03*noise(q*[1,.5,1],3.1)+.006*noise(q,9)
for reg,fn in((hr,hairh),(cl,clothh)):
    h0[reg]=fn(p0[reg]); ha[reg]=fn((p0+e1*eps)[reg]); hb[reg]=fn((p0+e2*eps)[reg])
g1=np.clip((ha-h0)/eps,-1.6,1.6); g2=np.clip((hb-h0)/eps,-1.6,1.6)
base_n=np.where((cl)[:,None],nl,n0) # spodenki mają własny kształt siatki
# geometria siatki już zawiera część wypukłości, więc liczymy od gładkiej normalnej do układu siatki
gr=g1[:,None]*e1+g2[:,None]*e2; gr[:,0]*=np.clip(p[:,0]/.07,0,1); hi=base_n-gr; hi/=np.linalg.norm(hi,axis=1)[:,None]
# układ styczny wg pochodnych UV
d1=PO[T[:,1]]-PO[T[:,0]]; d2=PO[T[:,2]]-PO[T[:,0]]; u1=UV[T[:,1]]-UV[T[:,0]]; u2=UV[T[:,2]]-UV[T[:,0]]; det=u1[:,0]*u2[:,1]-u2[:,0]*u1[:,1]; det=np.where(np.abs(det)<1e-12,1e-12,det)
tf=(d1*u2[:,1:2]-d2*u1[:,1:2])/det[:,None]; tv=np.zeros_like(PO)
for k in range(3): np.add.at(tv,T[:,k],tf/np.maximum(np.linalg.norm(tf,axis=1),1e-9)[:,None])
tv-=(tv*NO).sum(1)[:,None]*NO; tv/=np.maximum(np.linalg.norm(tv,axis=1),1e-9)[:,None]; hand=np.sign(det)
tg=(tv[tt]*w[...,None]).sum(1); tg-=(tg*nl).sum(1)[:,None]*nl; tg/=np.linalg.norm(tg,axis=1)[:,None]; bt=np.cross(nl,tg)
nx=(hi*tg).sum(1); ny=(hi*bt).sum(1)
cav=np.where(z0>=0,.35+.65*np.clip(k0,0,1)**.8,.86); cav=np.where(hr,.55+.45*np.clip(h0/.04+.5,0,1),cav); cav=np.where(cl,.7+.3*np.clip(h0/.05+.5,0,1),cav)
ZN=['quad','ham','add','glute','calf','lat','low','trap','chest','delt','biceps','triceps','forearm','abs','obl','shin']; zi=np.array([ZN.index(z)+1 if z else 0 for z in M.zones()]+[0]); zid=zi[z0]; zid=np.where(z0<0,0,zid)
p_,p=p,M.wzor(p); zc=p[:,2]-(.18+.12*p[:,0]); yc=p[:,1]-.35*np.clip(.9-p[:,0],0,1)
back=zc<0; sh_=np.where(back,np.where(yc>-.42,4,2),np.where(p[:,1]<.95-.5*np.clip(.7-p[:,0],0,1),1,0)); sh_=np.where((p[:,0]<.62)&(p[:,1]<.45)&(np.abs(zc)<.55),3,sh_); sh_=np.where(back&(p[:,1]>1.45),0,sh_)
LA=M.order; zid=np.where(cl&(z0<0),sh_,zid); idm=zid+np.where(cl,32,0); idm=np.where(hr,64,idm)
p=p_; ec=V[np.unique([i for f,e in zip(F,eye) if e for i in f])]; ec0=(ec.min(0)+ec.max(0))/2; er=(ec.max(0)-ec.min(0)).max()/2
qq=p-ec0; isi=np.linalg.norm(qq,axis=1)<er*1.06; idm_eye=isi&(np.hypot(qq[:,0],qq[:,1])<er*.5)&(qq[:,2]>0)
idm=np.where(idm_eye,96,idm)
np.savez('tex.npz',m=m,nx=nx,ny=ny,cav=cav,idm=idm); np.savez('tan.npz',t=tv)
from PIL import Image
def im(v,fill):
    a=np.full((S,S),fill,float); a[m]=v; return a
A=np.vstack([im(nx*127+128,128),im(ny*127+128,128),im(cav*255,160)]).clip(0,255).astype('u1'); Image.fromarray(A).save('body.webp',quality=86,method=6)
Image.fromarray(im(idm,0).astype('u1')).save('zones.png',optimize=True)
# paczka binarna
hdr=struct.pack('<4sHHI',b'MORF',len(PO),0,len(T)*3); lo=PO.min(0); hi_=PO.max(0)
q=np.round((PO-lo)/(hi_-lo)*65535).astype('<u2'); nn=np.round(NO*127).astype('i1'); tn=np.round(tv*127).astype('i1'); u=np.round(UV.clip(0,1)*65535).astype('<u2')
# kolejność trójkątów pod pamięć podręczną i kompresję
open('body.bin','wb').write(hdr+struct.pack('<6f',*lo,*hi_)+b''.join(q[:,i].tobytes() for i in range(3))+b''.join(nn[:,i].tobytes() for i in range(3))+u[:,0].tobytes()+u[:,1].tobytes()+SK.T.tobytes()+SW.T.tobytes()+(b'\0' if (len(PO)*11)%2 else b'')+T.astype('<u2').tobytes())
# punkty zaczepienia kości dla src/figures/rig.js
r3=lambda d:json.dumps({k.replace('.L',''):[round(float(x),3) for x in v] for k,v in d.items()})
open('bones.js','w').write('// Plik z generatora postaci (figura/build.py): punkty zaczepienia kości w pozycji wyjściowej, w decymetrach; lewa strona, prawa jest lustrem\nexport const CENTER = %s\nexport const SIDE = %s\nexport const HEAD = %s\nexport const TIP = %s\n'%(json.dumps(names[:6]),json.dumps([n.replace('.L','') for n in names[6:]if not n.endswith('.R')]),r3(head if isinstance(head,dict) else dict(zip(names,head))),r3(tips)))
