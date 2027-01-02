# zewnętrzna skóra atlasu, lewa strona, dm, y w górę, z w przód -> skora.npz
import numpy as np, json
from scipy import ndimage as nd
A=json.load(open('atlas.json')); V=np.load('atlas.npz')['V']; o=np.cumsum([0]+[a[3] for a in A]); i=[a[2] for a in A].index('s'); t=V[o[i]:o[i+1]].astype(float)
c=t.mean(1); h=4.; lo=c.min(0)-20; G=np.zeros(np.ceil((c.max(0)+20-lo)/h).astype(int),bool); g=np.floor((c-lo)/h).astype(int); G[tuple(g.T)]=True
out=~nd.binary_dilation(G,iterations=1); s=np.zeros_like(out); s[0]=s[-1]=s[:,0]=s[:,-1]=s[:,:,-1]=s[:,:,0]=True; out=nd.binary_propagation(s&out,mask=out)
F=nd.gaussian_filter((~out).astype('f4'),1.5); gr=np.stack(np.gradient(F),-1); n=-gr[tuple(g.T)]; n/=np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); ar=np.linalg.norm(fn,axis=1); fn/=np.maximum(ar,1e-9)[:,None]
k=nd.binary_dilation(out,iterations=2)[tuple(g.T)]&((fn*n).sum(1)>.3)&(c[:,0]<15)
T=lambda p:np.stack([-p[:,0],p[:,2],-p[:,1]],1)
np.savez('skora.npz',P=T(c[k])/100,N=T(fn[k])); print(k.sum())
