# Które poprawki kształtu włączają się w naszych ćwiczeniach i jak przesuwają punkty postaci -> Dm.npy, Act.npy, keep.json
from cechy import *
n=np.load('nowy.npz'); tr,bw=n['tr'],n['bw']; Xa=np.concatenate([cechy(PZ,0),cechy(PZ,1)]); A_=np.maximum(Xa@W.T,0); print('aktywne',(A_.max(0)>1e-4).sum(),'z',np.abs(A_).max().round(2))
blk=sorted({u//24 for u in np.where(A_.max(0)>1e-4)[0]}); keep=[b for b in blk if not any(k in N[b+2] for k in('pinky','ring','middle','index','thumb','jaw','teeth','tongue','eye','c_head'))]
print([N[b+2] for b in keep])
U=np.concatenate([np.arange(b*24,b*24+24) for b in keep]); Dm=np.stack([(np.asarray(D[u])[tr]*bw[:,:,None]).sum(1) for u in U]).astype('f4')*.1  # dm
np.save('Dm.npy',Dm); np.save('Act.npy',A_[:,U].astype('f4')); json.dump([N[b+2] for b in keep],open('keep.json','w'))
C=A_[:,U]@Dm.reshape(len(U),-1); C=np.linalg.norm(C.reshape(len(C),-1,3),axis=2); nm=NJ['names']*2
print('przesunięcia [dm]: mediana max na pozę',np.median(C.max(1)).round(3),'max',C.max().round(3)); o=np.argsort(-C.max(1)); seen=[]; 
for i in o:
    k=nm[i].split('|')[0]
    if k not in seen: seen.append(k); print(nm[i],C[i].max().round(2),(C[i]>.05).sum())
    if len(seen)>9: break
