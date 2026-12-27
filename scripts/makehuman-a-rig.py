# CUERPO 3D DESDE MAKEHUMAN (27 dic 2026). Convierte cuerpo-makehuman.dae (MakeHuman 1.2, esqueleto
# Game engine, exportado en Collada) al cuerpo-rig.json de SIE: huesos MH -> los 17 de SIE, postura de
# reposo de las animaciones, pecho liso, musculos pasados del cuerpo anterior (nuevo2.json).
# Uso: en una carpeta con mh/cuerpo-makehuman.dae y nuevo2.json (el rig anterior): python3 makehuman-a-rig.py
import xml.etree.ElementTree as ET, numpy as np, json, base64, sys
from scipy.spatial import cKDTree
NS='{http://www.collada.org/2005/11/COLLADASchema}'
r=ET.parse('mh/cuerpo-makehuman.dae').getroot()
f=lambda e:np.array(e.text.split(),float)
def malla(gid):
  g=[x for x in r.iter(NS+'geometry') if x.get('id')==gid][0]; m=g.find(NS+'mesh')
  src={s.get('id'):f(s.find(NS+'float_array')) for s in m.findall(NS+'source')}
  pid=[s for s in src if s.endswith('Position')][0]; P=src[pid].reshape(-1,3)
  pl=m.find(NS+'polylist'); ins=pl.findall(NS+'input'); st=max(int(i.get('offset')) for i in ins)+1
  vc=f(pl.find(NS+'vcount')).astype(int); pp=f(pl.find(NS+'p')).astype(int).reshape(-1,st)[:,0]
  tris=[];k=0
  for n in vc:
    poly=pp[k:k+n];k+=n
    for j in range(1,n-1): tris.append((poly[0],poly[j],poly[j+1]))
  return P,np.array(tris)
def piel(cid,NV):
  c=[x for x in r.iter(NS+'controller') if x.get('id')==cid][0].find(NS+'skin')
  srcs={s.get('id'):s for s in c.findall(NS+'source')}
  joints=[s for k,s in srcs.items() if k.endswith('joints')][0][0].text.split()
  wts=f([s for k,s in srcs.items() if k.endswith('weights')][0][0])
  poses=f([s for k,s in srcs.items() if k.endswith('poses')][0][0]).reshape(-1,4,4)
  vw=c.find(NS+'vertex_weights'); vc=f(vw.find(NS+'vcount')).astype(int); v=f(vw.find(NS+'v')).astype(int).reshape(-1,2)
  W=np.zeros((NV,len(joints)));k=0
  for i,n in enumerate(vc):
    for j in range(n): W[i,v[k,0]]+=wts[v[k,1]];k+=1
  return joints,W,poses
PB,TB=malla('cuerpo_makehuman-baseMesh'); PE,TE=malla('cuerpo_makehuman-highpolyeyesMesh')
jn,WB,poses=piel('cuerpo_makehuman-base-skin',len(PB)); _,WE,_=piel('cuerpo_makehuman-highpolyeyes-skin',len(PE))
JW={n:np.linalg.inv(poses[i])[:3,3] for i,n in enumerate(jn)}   # joint heads (world)
print('alto MH',PB[:,1].min(),PB[:,1].max(),'upperarm_l x',JW['upperarm_l'][0])
# MAPA de huesos MH -> SIE. D = lado +x.
lado={'D':'l' if JW['upperarm_l'][0]>0 else 'r'}; lado['I']='r' if lado['D']=='l' else 'l'
def mapa(n):
  for L,s in lado.items():
    if n.endswith('_'+s):
      b=n[:-2]
      if b.startswith('clavicle'): return 'pecho'
      if b=='upperarm' or b.startswith('upperarm_twist'): return 'brazo'+L
      if b=='lowerarm' or b.startswith('lowerarm_twist'): return 'antebrazo'+L
      if b.startswith('thumb'): return 'pulgar'+L
      if any(b.startswith(x) for x in('index','middle','ring','pinky')): return ('dedos' if b.endswith('_01') else 'dedos2')+L
      if b=='hand': return 'mano'+L
      if b=='thigh' or b.startswith('thigh_twist'): return 'muslo'+L
      if b=='calf' or b.startswith('calf_twist'): return 'pierna'+L
      if b in('foot','ball'): return 'pie'+L
  return {'Root':'cadera','pelvis':'cadera','spine_01':'lumbar','spine_02':'pecho','spine_03':'pecho','neck_01':'cuello','head':'cabeza'}.get(n,'cabeza' if n.startswith(('eye','jaw','tongue','teeth','brow','lip','cheek','nose','ear')) else None)
VIEJO=json.load(open('nuevo2.json')); NOM=[h['n'] for h in VIEJO['huesos']]
# DEDOS (para agarrar y apoyar la mano plana): tres huesos por mano, al final de la lista.
EXTRA=[('dedosD','manoD'),('dedos2D','dedosD'),('pulgarD','manoD'),('dedosI','manoI'),('dedos2I','dedosI'),('pulgarI','manoI')]
NOM=NOM+[e[0] for e in EXTRA]; IX={n:i for i,n in enumerate(NOM)}
sin=[n for n in jn if mapa(n) is None]; print('sin mapa',sin)
M=np.zeros((len(jn),len(NOM)))
for i,n in enumerate(jn): M[i,IX[mapa(n) or 'cadera']]=1
P=np.vstack([PB,PE]); T=np.vstack([TB,TE+len(PB)]); W=np.vstack([WB,WE])@M
W/=W.sum(1,keepdims=True)
# Articulaciones SIE desde las de MH
L,R=lado['D'],lado['I']
J={'muslo'+'D':JW['thigh_'+L],'muslo'+'I':JW['thigh_'+R],'pierna'+'D':JW['calf_'+L],'pierna'+'I':JW['calf_'+R],
   'pie'+'D':JW['foot_'+L],'pie'+'I':JW['foot_'+R],'brazo'+'D':JW['upperarm_'+L],'brazo'+'I':JW['upperarm_'+R],
   'antebrazo'+'D':JW['lowerarm_'+L],'antebrazo'+'I':JW['lowerarm_'+R],'mano'+'D':JW['hand_'+L],'mano'+'I':JW['hand_'+R],
   'lumbar':JW['spine_01'],'pecho':JW['spine_03'],'cuello':JW['neck_01'],'cabeza':JW['head']}
J['cadera']=(J['musloD']+J['musloI'])/2*np.array([0,1,1])
for Ld,s_ in (('D',L),('I',R)):
  J['dedos'+Ld]=np.mean([JW[f+'_01_'+s_] for f in ('index','middle','ring','pinky')],0)
  J['dedos2'+Ld]=np.mean([JW[f+'_02_'+s_] for f in ('index','middle','ring','pinky')],0)
  J['pulgar'+Ld]=JW['thumb_01_'+s_]
# A escala del cuerpo actual (alto ~95) y pies en el suelo
s=95.3/(P[:,1].max()-P[:,1].min()); y0=P[:,1].min()
tr=lambda v:(v-np.array([0,y0,0]))*s
P=tr(P); J={k:tr(v) for k,v in J.items()}
J['cadera'][0]=0
# POSTURA DE REPOSO: la de las animaciones de SIE (brazos caidos y estirados, piernas como
# el cuerpo actual). Cada tramo (brazo, antebrazo, muslo, pierna) se gira para que apunte
# como en el cuerpo actual, arrastrando lo que cuelga de el (mezclado por los pesos).
VJ=VIEJO['huesos']; Jv={h['n']:np.array(h['x']) for h in VJ}
def rodr(u,v):
  u=u/np.linalg.norm(u); v=v/np.linalg.norm(v); ax=np.cross(u,v); sn=np.linalg.norm(ax); c=np.dot(u,v)
  if sn<1e-8: return np.eye(3)
  ax/=sn; K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+sn*K+(1-c)*K@K
cadena={}
for Ld in 'DI':
  dd=['dedos'+Ld,'dedos2'+Ld,'pulgar'+Ld]
  cadena['brazo'+Ld]=['brazo'+Ld,'antebrazo'+Ld,'mano'+Ld]+dd; cadena['antebrazo'+Ld]=['antebrazo'+Ld,'mano'+Ld]+dd
  cadena['muslo'+Ld]=['muslo'+Ld,'pierna'+Ld,'pie'+Ld]; cadena['pierna'+Ld]=['pierna'+Ld,'pie'+Ld]
sig={'brazo':'antebrazo','antebrazo':'mano','muslo':'pierna','pierna':'pie'}
for Ld in 'DI':
  for seg in ['brazo','antebrazo','muslo','pierna']:
    n=seg+Ld; c=sig[seg]+Ld; R_=rodr(J[c]-J[n],Jv[c]-Jv[n]); o0=J[n].copy()
    ch=cadena[n]; w=W[:,[IX[x] for x in ch]].sum(1)
    if seg in ('brazo','antebrazo'): w=w  # todo lo que cuelga
    Pr=(P-o0)@R_.T+o0; P=P+(Pr-P)*w[:,None]
    for x in ch[1:]: J[x]=(J[x]-o0)@R_.T+o0
# PECHO LISO (Manu): sin que se marquen pechos ni pezones. Se alisa la parte delantera del
# torax (suavizado de malla con caida suave hacia los bordes) antes de todo lo demas.
nbS=[set() for _ in range(len(P))]
for x,y,z in T: nbS[x]|={y,z}; nbS[y]|={x,z}; nbS[z]|={x,y}
nbS=[np.fromiter(q,int) for q in nbS]
cy,cz=J['pecho'][1],J['pecho'][2]
yc=(J['pecho'][1]+J['brazoD'][1])/2-1.5
ry=7.5
def zona():
  dy=np.clip(1-np.abs(P[:,1]-yc)/ry,0,1); dx=np.clip(1-np.maximum(np.abs(P[:,0])-6.5,0)/3,0,1)
  fr=(P[:,2]>cz+1.0).astype(float); return dy*dx*fr
w=zona()
# Perfil plano: en cada vertical (x), la linea recta entre la parte alta del torax y debajo
# del pecho; lo que sobresale de esa linea se mete (con caida suave en los bordes).
yA,yB=J['brazoD'][1]-2.5,J['pecho'][1]-0.5
def frente(x,y):
  m=(np.abs(P[:,0]-x)<0.7)&(np.abs(P[:,1]-y)<0.7)&(P[:,2]>0)
  return P[m,2].max() if m.any() else None
sel=np.where(w>0)[0]
for i in sel:
  x,y,z=P[i]
  za,zb=frente(x,yA),frente(x,yB)
  if za is None or zb is None: continue
  t=np.clip((y-yB)/(yA-yB),0,1); zl=zb+(za-zb)*t+0.1
  if z>zl: P[i,2]=z-(z-zl)*min(1,w[i]*2.5)
for it in range(6):
  L_=np.array([P[l].mean(0) for l in nbS])-P; P=P+L_*(0.5*w)[:,None]
# MUSCULOS: se pasan del cuerpo actual, deformandolo hueso a hueso hasta el nuevo y buscando el vertice mas cercano.
d=lambda k,t:np.frombuffer(base64.b64decode(VIEJO[k]),dtype=t)
PO=d('pos',np.float32).reshape(-1,3).astype(float); SIo=d('si',np.uint16).reshape(-1,4); SWo=d('sw',np.float32).reshape(-1,4)
MID=d('mid',np.float32); MM=d('mm',np.float32)
hijo={'cadera':None,'lumbar':'pecho','pecho':'cuello','cuello':'cabeza','cabeza':None}
for Ld in 'DI': hijo.update({'brazo'+Ld:'antebrazo'+Ld,'antebrazo'+Ld:'mano'+Ld,'mano'+Ld:None,'muslo'+Ld:'pierna'+Ld,'pierna'+Ld:'pie'+Ld,'pie'+Ld:None})
POm=np.zeros_like(PO)
for k in range(4):
  for bi,n in enumerate(NOM[:17]):
    sel=SIo[:,k]==bi
    if not sel.any(): continue
    a0,a1=Jv[n],J[n]; c=hijo[n]
    sc=(np.linalg.norm(J[c]-a1)/max(1e-6,np.linalg.norm(Jv[c]-a0))) if c else 1.0
    POm[sel]+=SWo[sel,k,None]*(a1+(PO[sel]-a0)*sc)
kd=cKDTree(POm); dist,nn=kd.query(P)
mid=MID[nn]; mm=MM[nn]
print('dist media',dist.mean(),'max',dist.max())
# Bordes de los musculos limpios: el musculo de cada vertice por mayoria de sus vecinos
# y la intensidad suavizada (al pasarlos por cercania quedaban dientes de sierra).
nb=[set() for _ in range(len(P))]
for x,y,z in T: nb[x]|={y,z}; nb[y]|={x,z}; nb[z]|={x,y}
nbl=[np.fromiter(q|{i},int) for i,q in enumerate(nb)]
for it in range(3):
  mm=np.array([np.where(mid[l]==mid[i],mm[l],0).mean() for i,l in enumerate(nbl)])
# normales
N=np.zeros_like(P); fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
for k in range(3): np.add.at(N,T[:,k],fn)
N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
o=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,o,1); w4/=w4.sum(1,keepdims=True)
out=dict(VIEJO)
enc=lambda a,t:base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode()
out.update(pos=enc(P,np.float32),nor=enc(N,np.float32),idx=enc(T,np.uint16),si=enc(o,np.uint16),sw=enc(w4,np.float32),mid=enc(mid,np.float32),mm=enc(mm,np.float32))
out['huesos']=[{'n':h['n'],'p':h['p'],'x':[round(float(v),3) for v in J[h['n']]]} for h in VJ]+[{'n':n,'p':IX[p_],'x':[round(float(v),3) for v in J[n]]} for n,p_ in EXTRA]
json.dump(out,open('mh-rig.json','w'),separators=(',',':'))
print('verts',len(P),'tris',len(T)); [print(h['n'],h['x']) for h in out['huesos']]
