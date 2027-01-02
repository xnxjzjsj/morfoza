# Zapis siatki i kości dla aplikacji: body.bin i bones.js w katalogu z argumentu
import numpy as np,json,struct,sys,os
n=np.load('nowy.npz'); j=json.load(open('nowy.json')); PO,NO,UV,T,SK,SW=[n[k] for k in('P','N','UV','T','SK','SW')]
hdr=struct.pack('<4sHHI',b'MORF',len(PO),0,len(T)*3); lo=PO.min(0); hi=PO.max(0); q=np.round((PO-lo)/(hi-lo)*65535).astype('<u2'); nn=np.round(NO*127).astype('i1'); u=np.round(UV.clip(0,1)*65535).astype('<u2')
open(sys.argv[1]+'/body.bin','wb').write(hdr+struct.pack('<6f',*lo,*hi)+b''.join(q[:,i].tobytes() for i in range(3))+b''.join(nn[:,i].tobytes() for i in range(3))+u[:,0].tobytes()+u[:,1].tobytes()+SK.T.tobytes()+SW.T.tobytes()+(b'\0' if len(PO)%2 else b'')+T.astype('<u2').tobytes())
names=j['names']; nc=len([x for x in names if '.' not in x]); d=json.dumps
open(sys.argv[1]+'/bones.js','w').write(f"""// Plik z generatora postaci (figura/kosci.py): punkty zaczepienia kości w pozycji wyjściowej, w decymetrach; lewa strona, prawa jest lustrem
export const CENTER = {d(names[:nc])}
export const SIDE = {d([x[:-2] for x in names if x.endswith('.L')])}
export const HEAD = {d(j['HEAD'])}
export const TIP = {d(j['TIP'])}
export const AXIS = {d({'knee':[round(x,4) for x in np.array(j['Q']['sh'])[:,2]]})}
export const SOLE = {round(j['sole'],3)}
export const JOINTS = {d(json.load(open('stawy.json')) if os.path.exists('stawy.json') else [])}
""")
