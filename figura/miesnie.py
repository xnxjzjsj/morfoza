# Mapa mięśni: przebieg od przyczepu do przyczepu na powierzchni ciała, połowa szerokości w dm. Liczone dla lewej strony (x > 0), prawa jest lustrem.
import numpy as np, json
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator
RIG=json.load(open('rig.json'))['bones']
class Map:
    def __init__(s,V,N):
        m=V[:,0]>-0.05; s.V=V[m]; s.N=N[m]; s.tree=cKDTree(s.V); s.build()
    def near(s,x,y,z): return s.tree.query([x,y,z])[1]
    def col(s,x,y,sg):
        d=np.hypot(s.V[:,0]-x,s.V[:,1]-y); q=np.where(d<max(.09,np.partition(d,6)[6]))[0]; return q[np.argmax(s.V[q,2]*sg)]
    def ang(s,a,b,front,t,phi):
        a,b=np.array(a),np.array(b); L=np.linalg.norm(b-a); d=(b-a)/L; f=np.array(front)-np.dot(front,d)*d; f/=np.linalg.norm(f); o=np.cross(f,d); o=o if s.outer(o) else -o
        q=s.V-a; T=q@d/L; R=q-np.outer(q@d,d); r=np.linalg.norm(R,axis=1); e=np.cos(np.radians(phi))*f+np.sin(np.radians(phi))*o
        c=(R@e)/np.maximum(r,1e-6); cost=(1-c)*8+((T-t)*L)**2*6+(r>1.25)*9+r*.05; return np.argmin(cost)
    def outer(s,o): return o[0]+o[1]*.2>0
    def build(s):
        f=lambda x,y:s.col(x,y,1); b=lambda x,y:s.col(x,y,-1); n=s.near
        B=RIG; h=lambda k:B[k+'.L']['head']
        A=lambda t,p:s.ang(h('upperarm01'),h('lowerarm01'),(0,0,1),t,p); G=lambda t,p:s.ang(h('lowerarm01'),h('wrist'),(0,1,0),t,p)
        T=lambda t,p:s.ang(h('upperleg01'),h('lowerleg01'),(0,0,1),t,p); C=lambda t,p:s.ang(h('lowerleg01'),h('foot'),(0,0,1),t,p)
        def d(y,p): # bok tułowia
            z0=.25; q=np.abs(s.V[:,1]-y)<.12; q&=s.V[:,0]<2.05+ (y>4.4)*.3; i=np.where(q)[0]; a=np.degrees(np.arctan2(s.V[i,0],s.V[i,2]-z0)); return i[np.argmin(np.abs(a-p)+np.abs(s.V[i,1]-y)*20)]
        M=[]
        def m(z,w,*p,h=.085,cut=()): M.append((z,w,p,h,cut))
        m('chest',(.6,.66,.46,.16),f(.1,5.0),f(.95,5.08),f(1.75,5.35),f(2.35,5.55),h=.12)
        m('chest',(.2,.3,.28,.14),f(.25,5.9),f(1.1,5.85),f(1.8,5.8),f(2.35,5.66),h=.09)
        m('abs',(.3,.34,.34,.3,.1),f(.33,4.3),f(.35,3.7),f(.35,2.9),f(.32,2.1),f(.15,1.0),h=.1,cut=(.19,.37,.55))
        m('obl',(.2,.34,.12),d(4.0,72),d(2.95,50),d(2.1,36)); m('obl',(.2,.38,.14),d(3.6,98),d(2.55,74),d(1.75,46)); m('obl',(.2,.34,.16),d(3.1,122),d(2.3,104),d(1.75,78))
        for y in (4.95,4.5,4.08,3.66): m('obl',(.12,.19,.05),d(y,108),d(y-.16,86),d(y-.36,62),h=.07)
        m('trap',(.24,.4,.36,.14),n(.3,7.35,-.15),n(.7,6.75,-.05),n(1.3,6.5,0),n(2.0,6.35,.05)); m('trap',(.34,.36,.12),b(.12,6.15),b(1.0,6.1),b(1.95,6.15)); m('trap',(.3,.34,.1),b(.1,5.6),b(.75,5.68),b(1.55,5.95)); m('trap',(.08,.26,.3,.08),b(.1,3.9),b(.3,4.6),b(.6,5.2),b(1.25,5.75))
        m('lat',(.3,.36,.1),b(1.0,5.3),b(1.55,5.45),b(2.15,5.62)); m('lat',(.16,.22,.1),b(1.1,4.85),b(1.7,5.05),b(2.25,5.4))
        m('lat',(.22,.34,.34,.1),b(.15,4.1),b(1.0,4.4),n(1.85,4.75,-.5),n(2.35,5.25,-.2),h=.1); m('lat',(.14,.46,.46,.12),b(.3,2.5),b(.85,3.35),d(4.2,122),n(2.25,5.05,-.1),h=.1)
        m('low',(.12,.25,.2,.1),b(.2,1.5),b(.27,2.3),b(.27,3.1),b(.2,3.9),h=.1)
        m('glute',(.45,.86,.3),b(.3,1.15),b(.95,.55),n(1.75,-.25,-.1),h=.1); m('glute',(.3,.36,.14),n(.9,1.9,-.7),n(1.55,1.35,-.1),n(1.8,.5,.15),h=.07)
        m('trap',(.1,.15,.07),n(.55,7.55,.25),n(.4,6.95,.6),n(.12,6.3,.75),h=.07)
        m('delt',(.22,.36,.07),n(1.55,6.2,.75),n(2.45,5.75,.75),A(.5,42),h=.11); m('delt',(.16,.36,.07),n(2.05,6.35,.2),n(2.85,5.85,.2),A(.52,88),h=.11); m('delt',(.2,.36,.07),n(1.5,6.15,-.45),n(2.45,5.75,-.4),A(.5,135),h=.11)
        m('biceps',(.1,.25,.06),A(.22,24),A(.6,26),A(.97,6),h=.1); m('biceps',(.1,.25,.06),A(.2,-20),A(.6,-16),A(.97,-2),h=.1); m('biceps',(.06,.15,.06),A(.48,72),A(.74,64),A(.97,45),h=.06)
        m('triceps',(.1,.26,.08),A(.22,125),A(.5,128),A(.84,162),h=.1); m('triceps',(.14,.3,.08),A(.14,205),A(.48,196),A(.84,180),h=.1); m('triceps',(.06,.16,.06),A(.5,245),A(.72,235),A(.93,212),h=.06)
        m('forearm',(.08,.22,.14,.04),A(.84,62),G(.18,-10),G(.5,-45),G(.95,-70)); m('forearm',(.1,.19,.05),G(.03,55),G(.33,38),G(.9,12)); m('forearm',(.1,.18,.05),G(.03,95),G(.36,82),G(.9,52)); m('forearm',(.12,.2,.05),G(.03,150),G(.38,152),G(.9,165)); m('forearm',(.14,.23,.06),G(.03,215),G(.35,208),G(.9,200)); m('forearm',(.1,.2,.05),G(.03,268),G(.35,255),G(.9,238))
        m('quad',(.16,.36,.1),T(.08,14),T(.48,10),T(.9,4),h=.11); m('quad',(.22,.44,.1),T(.16,62),T(.55,56),T(.92,34),h=.11); m('quad',(.1,.36,.14),T(.42,-34),T(.77,-38),T(.99,-28),h=.11)
        m('quad',(.1,.14,.13,.07),n(1.35,1.55,.85),T(.3,-22),T(.65,-78),T(1.02,-100),h=.06)
        m('add',(.16,.3,.08),T(.08,-38),T(.26,-58),T(.5,-62)); m('add',(.2,.3,.07),T(.14,-95),T(.42,-108),T(.96,-112)); m('quad',(.14,.2,.06),n(1.5,1.5,.5),T(.16,80),T(.6,92),h=.05)
        m('ham',(.16,.36,.08),T(.2,162),T(.56,152),T(1.0,118),h=.1); m('ham',(.16,.34,.08),T(.2,198),T(.56,205),T(1.0,236),h=.1)
        m('calf',(.16,.37,.08),C(-.02,150),C(.2,148),C(.47,165),h=.11); m('calf',(.16,.41,.08),C(-.02,208),C(.23,214),C(.53,196),h=.11); m('calf',(.08,.17,.05),C(.3,112),C(.56,128),C(.84,165),h=.06); m('calf',(.08,.18,.05),C(.3,255),C(.58,236),C(.84,198),h=.06)
        m('shin',(.1,.2,.05),C(.05,28),C(.32,26),C(.84,2)); m('shin',(.08,.13,.04),C(.1,58),C(.4,56),C(.86,34),h=.05); m('shin',(.1,.16,.05),C(.06,84),C(.36,88),C(.84,104),h=.06)
        s.M=[]
        for z,w,p,hh,cut in M:
            P=s.V[list(p)]; Q=s.N[list(p)]; k=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; L=k[-1]; u=np.linspace(0,L,70)
            c=PchipInterpolator(k,P)(u); nn=PchipInterpolator(k,Q)(u)
            for i in range(1,69): # środek trzyma się powierzchni
                j=s.tree.query(c[i])[1]; c[i]=s.V[j]*.7+c[i]*.3; nn[i]=s.N[j]*.5+nn[i]*.5
            ker=np.ones(7)/7
            for a in range(3): c[3:-3,a]=np.convolve(c[:,a],ker,'valid'); nn[3:-3,a]=np.convolve(nn[:,a],ker,'valid')
            nn/=np.linalg.norm(nn,axis=1)[:,None]; tg=np.gradient(c,axis=0); tg-=(tg*nn).sum(1)[:,None]*nn; tg/=np.linalg.norm(tg,axis=1)[:,None]
            kw=np.linspace(0,1,len(w)) if len(w)!=len(k) else k/L
            s.M.append((z,c,nn,tg,np.cross(nn,tg),PchipInterpolator(kw,w)(u/L),L,hh,cut))
    def eval(s,P,N):
        sg=np.where(P[:,0]<0,-1,1); P=P.copy(); N=N.copy(); P[:,0]*=sg; N[:,0]*=sg
        n=len(P); H=np.zeros(n); Z=np.full(n,-1); K=np.zeros(n); R=np.zeros(n); rng=np.random.RandomState(1)
        for i,(z,c,nn,tg,sd,w,L,hh,cut) in enumerate(s.M):
            t=cKDTree(c); d,j=t.query(P,distance_upper_bound=1.15); ok=np.where(np.isfinite(d))[0]; j=j[ok]; q=P[ok]-c[j]
            lat=(q*sd[j]).sum(1); al=(q*tg[j]).sum(1); dep=(q*nn[j]).sum(1); face=(N[ok]*nn[j]).sum(1)
            T=np.clip(j/69+al/L,0,1); end=np.where(j==0,np.minimum(al,0),np.where(j==69,np.maximum(al,0),0))
            ww=w[j]; lat=lat+np.sign(lat)*np.maximum(0,np.abs(dep)-.25)*.3; u=lat/ww; e=end/np.maximum(ww*1.2,.1); f=1-u*u-e*e
            g=np.sqrt(np.clip(f,0,1))*np.clip((face-.05)*3,0,1)
            for x in cut: g*=1-.75*np.exp(-((T-x)*L/.055)**2)
            belly=.55+.45*np.sin(np.pi*np.clip(T*.9+.05,0,1)); val=hh*g*belly
            b=val>H[ok]; k=ok[b]; H[k]=val[b]; Z[k]=i; K[k]=g[b]
            nf=max(4,round(w.max()/.05)); ph=u[b]*nf+.25*np.sin(T[b]*L*5+u[b]*9+i); R[k]=(np.abs(np.sin(ph*np.pi))-.64)*np.clip(f[b]*1.6,0,1)
        return H,Z,K,R
    def zones(s): return [m[0] for m in s.M]
