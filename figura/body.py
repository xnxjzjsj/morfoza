import os, numpy as np, json, sys
D=os.environ['MAKEHUMAN'].rstrip('/')+'/makehuman/data/'
V=[];F=[];VT=[];g=None
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': V.append([float(x) for x in p[1:4]])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f' and g=='body': F.append([int(x.split('/')[0])-1 for x in p[1:5]])
V=np.array(V)
def t(name,w=1.0):
    for l in open(D+'targets/'+name+'.target'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); V[int(a[0])]+=w*np.array([float(x) for x in a[1:4]])
t('macrodetails/caucasian-male-young'); t('macrodetails/universal-male-young-maxmuscle-averageweight')
t('macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions',1)
t('torso/torso-muscle-pectoral-incr',.5); t('torso/torso-muscle-dorsi-incr',.5); t('torso/torso-vshape-incr',.3); t('hip/hip-scale-horiz-decr',.55); t('stomach/stomach-tone-incr',1)
for s in 'lr':
    for m,w in [('lowerarm-muscle',.5),('upperarm-muscle',.6),('upperarm-shoulder-muscle',.5),('upperleg-muscle',.4),('lowerleg-muscle',.6)]: t(f'armslegs/{s}-{m}-incr',w)
sk=json.load(open(D+'rigs/default.mhskel')); wt=json.load(open(D+'rigs/default_weights.mhw'))['weights']
J={k:V[v].mean(0) for k,v in sk['joints'].items()}
F=[f if len(f)==4 else f+[f[-1]] for f in F]; F=np.array(F)
used=np.unique(F); print('wierzchołki',len(used),'czworokąty',len(F), V[used].min(0),V[used].max(0))
np.savez('body.npz',V=V,F=F,used=used)
json.dump({'bones':{k:{'head':J[b['head']].tolist(),'tail':J[b['tail']].tolist(),'parent':b['parent']} for k,b in sk['bones'].items()},'weights':wt},open('rig.json','w'))
with open('body.obj','w') as o:
    m={v:i+1 for i,v in enumerate(used)}
    for v in used: o.write('v %f %f %f\n'%tuple(V[v]))
    for f in F: o.write('f '+' '.join(str(m[x]) for x in dict.fromkeys(f))+'\n')
