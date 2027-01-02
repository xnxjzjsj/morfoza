import os, numpy as np, json, sys
D=os.environ['MAKEHUMAN'].rstrip('/')+'/makehuman/data/'
V=[];F=[];VT=[];g=None
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': V.append([float(x) for x in p[1:4]])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f' and g=='body': F.append([int(x.split('/')[0])-1 for x in p[1:5]])
V0=np.array(V)
def t(V,name,w=1.0):
    for l in open(D+'targets/'+name+'.target'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); V[int(a[0])]+=w*np.array([float(x) for x in a[1:4]])
def sylwetka(kulturysta,dodatki): # kulturysta: 0 przeciętne mięśnie, 1 największe
    V=V0.copy(); t(V,'macrodetails/caucasian-male-young')
    for m,w in(('average',1-kulturysta),('max',kulturysta)):
        if w: t(V,f'macrodetails/universal-male-young-{m}muscle-averageweight',w); t(V,f'macrodetails/proportions/male-young-{m}muscle-averageweight-idealproportions',w)
    for n,w in dodatki.items():
        for m in([n.replace('$',s) for s in 'lr'] if '$' in n else [n]): t(V,m,w)
    return V
# WZOR: do tej sylwetki dopasowany jest atlas mięśni (rejestr.py, mapa.py). CIALO: postać w aplikacji, długości i szerokości według norm antropometrycznych (ramię 17% wzrostu, barki 22%).
A='armslegs/$-'
WZOR=sylwetka(1,{'torso/torso-muscle-pectoral-incr':.5,'torso/torso-muscle-dorsi-incr':.5,'torso/torso-vshape-incr':.3,'hip/hip-scale-horiz-decr':.55,'stomach/stomach-tone-incr':1,A+'lowerarm-muscle-incr':.5,A+'upperarm-muscle-incr':.6,A+'upperarm-shoulder-muscle-incr':.5,A+'upperleg-muscle-incr':.4,A+'lowerleg-muscle-incr':.6})
CIALO=sylwetka(.6,{A+'upperarm-scale-horiz-incr':.72,'torso/torso-scale-vert-incr':.5,'torso/torso-scale-horiz-decr':.42,'torso/torso-vshape-decr':.12,A+'lowerleg-scale-vert-decr':.2,'stomach/stomach-tone-incr':.6})
sk=json.load(open(D+'rigs/default.mhskel')); wt=json.load(open(D+'rigs/default_weights.mhw'))['weights']
F=[f if len(f)==4 else f+[f[-1]] for f in F]; F=np.array(F); used=np.unique(F)
for nazwa,V in(('wzor',WZOR),('body',CIALO)):
    J={k:V[v].mean(0) for k,v in sk['joints'].items()}; np.savez(nazwa+'.npz',V=V,F=F,used=used)
    json.dump({'bones':{k:{'head':J[b['head']].tolist(),'tail':J[b['tail']].tolist(),'parent':b['parent']} for k,b in sk['bones'].items()},'weights':wt},open(nazwa+'.json','w'))
    with open(nazwa+'.obj','w') as o:
        m={v:i+1 for i,v in enumerate(used)}
        for v in used: o.write('v %f %f %f\n'%tuple(V[v]))
        for f in F: o.write('f '+' '.join(str(m[x]) for x in dict.fromkeys(f))+'\n')
