# REPROPORCIONAR EL CUERPO 3D (27 dic 2026). Se ejecuto UNA VEZ sobre el cuerpo-rig.json
# antiguo: espinilla +6,5 (la pierna era muy corta: 0,71 del muslo; ahora ~1), cabeza al 93 %
# y pesos de la piel suavizados en rodillas, codos, caderas y hombros (12 pasadas, radio 9).
# NO volver a pasarlo sobre el cuerpo actual: volveria a alargar las piernas.
# Uso: python3 reproporcionar-cuerpo.py 6.5 0.93 12 salida.json 9   (en la carpeta del rig viejo)
import json,base64,numpy as np,sys
r=json.load(open('cuerpo-rig.json'))
d=lambda k,t:np.frombuffer(base64.b64decode(r[k]),dtype=t).copy()
P=d('pos',np.float32).reshape(-1,3).astype(np.float64)
SI=d('si',np.uint16).reshape(-1,4); SW=d('sw',np.float32).reshape(-1,4).astype(np.float64)
IDX=d('idx',np.uint16).reshape(-1,3)
H=r['huesos']; nom=[h['n'] for h in H]; ix={n:i for i,n in enumerate(nom)}
NV,NB=len(P),len(H)
W=np.zeros((NV,NB)); 
for k in range(4): np.add.at(W,(np.arange(NV),SI[:,k]),SW[:,k])
W/=W.sum(1,keepdims=True)
J={h['n']:np.array(h['x'],float) for h in H}
DSHIN=float(sys.argv[1]) if len(sys.argv)>1 else 6.5
SHEAD=float(sys.argv[2]) if len(sys.argv)>2 else 0.93
SMOOTH=int(sys.argv[3]) if len(sys.argv)>3 else 4
# 1) PROPORCIONES. Espinilla mas larga: todo lo que esta por encima de la rodilla sube DSHIN;
#    la pierna (rodilla->tobillo) se estira; el pie no se mueve.
disp=np.zeros((NV,3))
arriba=[n for n in nom if n not in ('piernaD','pieD','piernaI','pieI')]
for n in arriba: disp[:,1]+=W[:,ix[n]]*DSHIN
for L in 'DI':
  k,a=J['pierna'+L],J['pie'+L]; s=(k[1]-a[1]+DSHIN)/(k[1]-a[1])
  disp[:,1]+=W[:,ix['pierna'+L]]*(P[:,1]-a[1])*(s-1)
# Cabeza un poco mas pequena (era ~1/6,6 de la altura; lo normal ~1/7,5), sobre la base del craneo.
c=J['cabeza']; disp+=W[:,[ix['cabeza']]]*((P-c)*(SHEAD-1))
P2=P+disp
J2={}
for n in nom:
  j=J[n].copy()
  if n in arriba: j[1]+=DSHIN
  if n.startswith('pierna'): j[1]+=DSHIN
  J2[n]=j
# 2) PESOS MAS SUAVES en articulaciones (rodilla, codo, cadera, hombro): la piel se dobla
#    redondeada en vez de pellizcarse. Promedio con vecinos, solo cerca de esas articulaciones.
nb=[set() for _ in range(NV)]
for a,b,cc in IDX: nb[a]|={b,cc}; nb[b]|={a,cc}; nb[cc]|={a,b}
nbl=[np.fromiter(s,int) for s in nb]
art=['piernaD','piernaI','antebrazoD','antebrazoI','musloD','musloI','brazoD','brazoI','lumbar','pecho','pieD','pieI','manoD','manoI']
dist=np.min([np.linalg.norm(P2-J2[n],axis=1) for n in art],axis=0)
mask=dist<float(sys.argv[5]) if len(sys.argv)>5 else dist<7.0
for it in range(SMOOTH):
  Wn=np.array([W[l].mean(0) if len(l) else W[i] for i,l in enumerate(nbl)])
  W=np.where(mask[:,None],0.5*W+0.5*Wn,W)
# quedarse con 4
order=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,order,1); w4/=w4.sum(1,keepdims=True)
r['pos']=base64.b64encode(P2.astype(np.float32).tobytes()).decode()
r['si']=base64.b64encode(order.astype(np.uint16).tobytes()).decode()
r['sw']=base64.b64encode(w4.astype(np.float32).tobytes()).decode()
for h in r['huesos']: h['x']=[round(float(v),3) for v in J2[h['n']]]
json.dump(r,open(sys.argv[4] if len(sys.argv)>4 else 'nuevo-rig.json','w'),separators=(',',':'))
print('alto',P2[:,1].max(),'cadera',J2['cadera'][1],'rodilla',J2['piernaD'][1])
