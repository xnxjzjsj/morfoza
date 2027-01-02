# Wczytuje z BodyParts3D powierzchowne mięśnie prawej strony, kości i skórę; zapis do atlas.npz
import numpy as np, re, json, os, sys
D=os.environ['BP3D'].rstrip('/')+'/assets/BodyParts3D_data/'
names={}
for l in open(D+'parts_list_e.txt'):
    p=l.rstrip('\n').split('\t')
    if len(p)==2: names[p[0].strip('"')]=p[1].strip('"')
comp={}
for l in open(D+'conventional_part_of.txt'): pass
M=re.compile(r'deltoid|pectoralis major|trapezius|latissimus|biceps|triceps|brachialis|brachioradialis|carpi|digitorum|digiti|pollicis|indicis|palmaris|external oblique|rectus abd|rectus fem|vastus|sartorius|gracilis|adductor (longus|brevis|magnus|minimus)|semitend|semimemb|gastroc|soleus|tibialis|fibularis|hallucis longus|gluteus|tensor fasc|serratus anterior|teres|infraspin|supraspin|rhomboid|sternocleid|longissimus thor|iliocostalis (lum|thor)|calcaneal tendon|iliotibial|patellar? lig|pectineus|scalen|splenius|levator scap|sternohyoid|omohyoid|sternothyroid|platysma|coracobr|plantaris|popliteus|semispinalis cap|inguinal|patella$')
B=re.compile(r'^right (humerus|radius|ulna|femur|tibia|fibula|clavicle|scapula|hip bone|calcaneus|talus|patella)$|sternum|manubr|sacrum|rib$|vertebra$|skull|mandible|cranium|hand|foot|metac|metat|phalan',re.I)
def stl(p):
    b=open(p,'rb').read(); n=int.from_bytes(b[80:84],'little'); a=np.frombuffer(b,np.dtype([('n','<3f4'),('v','<9f4'),('a','<u2')]),n,84); return a['v'].reshape(-1,3,3).copy()
out=[];V=[]
for k,n in names.items():
    p=D+'stl/'+k+'.stl'
    if not os.path.exists(p) or n.startswith('left'): continue
    t='m' if M.search(n) else 'b' if B.search(n) else 's' if k=='FMA7163' else None
    if not t: continue
    a=stl(p); out.append((k,n,t,len(a))); V.append(a)
json.dump(out,open('atlas.json','w')); np.savez('atlas.npz',V=np.concatenate(V))
for o in out: print(*o, V[out.index(o)].reshape(-1,3).min(0).round(),V[out.index(o)].reshape(-1,3).max(0).round())
