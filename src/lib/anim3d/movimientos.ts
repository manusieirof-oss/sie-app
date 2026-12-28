import type { Angulos, Animacion, Apoyo, Clave, Movimiento, Pose, Prop } from './tipos'
import { generico, masaje, core, flexionBrazos, varios, patron } from './generador'

/**
 * LOS MOVIMIENTOS: cada uno sabe construir su animación según los parámetros del
 * ejercicio (tipo, carga, piernas…). Así una búlgara no es "una zancada cualquiera":
 * es la zancada con el pie de atrás en un banco; y la del deslizador atrás no es la
 * del deslizador lateral.
 *
 * Convención de ángulos en tipos.ts. Las poses se escriben con el lado D como el
 * que trabaja (pierna delantera, pierna de apoyo…); `espejo()` da la del otro lado.
 */

// ── Ayudas ───────────────────────────────────────────────────────────────────
const sim = (n: string, v: Angulos): Pose => ({ [n + 'D']: v, [n + 'I']: [v[0], -v[1], -v[2]] })
const une = (...ps: Pose[]): Pose => Object.assign({}, ...ps)
/** Cambia de lado una pose: D↔I y se invierten los giros laterales (y, z). */
export function espejo(p: Pose): Pose {
  const o: Pose = {}
  for (const [k, v] of Object.entries(p)) {
    const n = k.endsWith('D') ? k.slice(0, -1) + 'I' : k.endsWith('I') ? k.slice(0, -1) + 'D' : k
    o[n] = [v[0], -v[1], -v[2]]
  }
  return o
}
/** Repetición típica: arriba → abajo (pausa) → arriba. */
function rep(arriba: Pose, abajo: Pose, baja: string, sube: string, pausa = .1): Clave[] {
  return [
    { t: 0, fase: baja, p: arriba },
    { t: .45, fase: sube, p: abajo },
    { t: .45 + pausa, fase: sube, p: abajo },
    { t: 1, p: arriba },
  ]
}
/** Isométrico: una postura que se mantiene, con una respiración leve para que se vea vivo. */
function aguanta(p: Pose, fase: string): Clave[] {
  const r = (k: number): Pose => ({ ...p, pecho: [(p.pecho?.[0] || 0) - k, p.pecho?.[1] || 0, p.pecho?.[2] || 0] })
  return [{ t: 0, fase, p: r(0) }, { t: .5, p: r(2.5) }, { t: 1, p: r(0) }]
}
const ladoDe = (p: Record<string, string>) => p.lado === 'I' ? 'I' : 'D'
const conLado = (claves: Clave[], p: Record<string, string>) => ladoDe(p) === 'I' ? claves.map(c => ({ ...c, p: espejo(c.p) })) : claves
const otro = (h: string) => h.endsWith('D') ? h.slice(0, -1) + 'I' : h.slice(0, -1) + 'D'
const conLadoH = (hs: string[], p: Record<string, string>) => ladoDe(p) === 'I' ? hs.map(otro) : hs

// ── Cargas en las manos ──────────────────────────────────────────────────────
// Cada carga es una postura de brazos y las piezas que la acompañan. `inclina` es
// cuánto se inclina el tronco en esa clave: los brazos que cuelgan la compensan
// para seguir verticales (las mancuernas caen a plomo).
type Carga = { brazos: (inclina: number) => Pose, props: Prop[], manosEn?: Animacion['manosEn'] }
const CARGAS: Record<string, Carga> = {
  ninguna: { brazos: () => ({}), props: [] },
  mancuernas: { brazos: k => sim('brazo', [k, 0, 6]), props: [{ tipo: 'mancuerna', en: 'manoD' }, { tipo: 'mancuerna', en: 'manoI' }] },
  goblet_kettlebell: { brazos: () => une(sim('brazo', [-36, -48, -8]), sim('antebrazo', [-112, 0, 0])), props: [{ tipo: 'kettlebell', entre: ['manoD', 'manoI'], off: [0, -2, 2] }] },
  goblet_mancuerna: { brazos: () => une(sim('brazo', [-36, -48, -8]), sim('antebrazo', [-112, 0, 0])), props: [{ tipo: 'mancuerna', entre: ['manoD', 'manoI'], off: [0, -3, 2], rot: [90, 0, 0] }] },
  goblet_disco: { brazos: () => une(sim('brazo', [-36, -48, -8]), sim('antebrazo', [-112, 0, 0])), props: [{ tipo: 'disco', entre: ['manoD', 'manoI'], off: [0, -2, 2] }] },
  // BARRA A LA ESPALDA: codos abiertos y abajo, manos a lo ancho sobre los trapecios. Las
  // muñecas van a su sitio respecto al cuello (manosEn), sea cual sea el muñeco.
  barra_trasera: { brazos: () => une(sim('brazo', [10, 0, 62]), sim('antebrazo', [-20, 0, 120])), props: [{ tipo: 'barra', entre: ['manoD', 'manoI'] }],
    manosEn: { D: { h: 'cuello', off: [17, -1, -5] }, I: { h: 'cuello', off: [-17, -1, -5] } } },
  barra_frontal: { brazos: () => une(sim('brazo', [-86, 0, 24]), sim('antebrazo', [-138, 0, 0])), props: [{ tipo: 'barra', entre: ['manoD', 'manoI'], off: [0, 1, 0] }] },
  barra_colgando: { brazos: k => une(sim('brazo', [k, 0, 4])), props: [{ tipo: 'barra', entre: ['manoD', 'manoI'] }] },
  manos_nuca: { brazos: () => une(sim('brazo', [10, 0, 62]), sim('antebrazo', [-20, 0, 125])), props: [] },
  brazos_delante: { brazos: k => sim('brazo', [-90 + k, 0, 6]), props: [] },
}
const OPC_CARGA_SENT: [string, string][] = [
  ['ninguna', 'Peso corporal'], ['goblet_kettlebell', 'Goblet con kettlebell'], ['goblet_mancuerna', 'Goblet con mancuerna'],
  ['goblet_disco', 'Goblet con disco'], ['barra_trasera', 'Barra a la espalda'], ['barra_frontal', 'Barra delante'], ['mancuernas', 'Mancuernas a los lados'],
]

const LADO = { id: 'lado', nombre: 'Lado que trabaja', opciones: [['D', 'Derecho'], ['I', 'Izquierdo']] as [string, string][] }

// ── SENTADILLA ───────────────────────────────────────────────────────────────
const sentadilla: Movimiento = {
  id: 'sentadilla', nombre: 'Sentadilla',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['libre', 'Libre'], ['banco', 'Al banco o cajón'], ['silla', 'Sentarse y levantarse'], ['pared_iso', 'Isométrica en pared'], ['profunda', 'Profunda sostenida'], ['pared_cara', 'Cara a la pared']] },
    { id: 'carga', nombre: 'Carga', opciones: OPC_CARGA_SENT },
    { id: 'piernas', nombre: 'Piernas', opciones: [['dos', 'Las dos'], ['una', 'A una pierna']] },
    { id: 'manos', nombre: 'Manos (al sentarse)', opciones: [['libres', 'Libres al frente'], ['cruzadas', 'Brazos cruzados'], ['apoyo', 'Apoyando las manos']] },
    { id: 'pausa', nombre: 'Pausa abajo', opciones: [['no', 'No'], ['si', 'Sí']] },
    { id: 'cuna', nombre: 'Talones en cuña', opciones: [['no', 'No'], ['si', 'Sí']] },
    { id: 'pelota', nombre: 'Entre las rodillas', opciones: [['no', 'Nada'], ['si', 'Pelota'], ['aro', 'Aro']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'libre', carga = CARGAS[p.carga || 'ninguna'] || CARGAS.ninguna, una = p.piernas === 'una'
    const arriba: Pose = {}
    // Profundidad y tronco según el tipo. "inclina" = cuánto se va el pecho hacia delante.
    let abajo: Pose, inclina = 40
    if (tipo === 'banco' || tipo === 'silla') {
      abajo = une({ raiz: [24, 0, 0], lumbar: [6, 0, 0], pecho: [6, 0, 0], cabeza: [-20, 0, 0] }, sim('muslo', [-98, 0, 8]), sim('pierna', [104, 0, 0]), sim('pie', [-14, 0, 0]))
      inclina = 36
    } else if (tipo === 'pared_iso') {
      abajo = une({ raiz: [0, 0, 0] }, sim('muslo', [-88, 0, 6]), sim('pierna', [88, 0, 0]))
      inclina = 0
    } else if (tipo === 'profunda') {
      abajo = une({ raiz: [30, 0, 0], lumbar: [8, 0, 0], pecho: [4, 0, 0], cabeza: [-24, 0, 0] }, sim('muslo', [-128, 0, 16]), sim('pierna', [142, 0, 0]), sim('pie', [-36, 0, 0]))
      inclina = 42
    } else if (tipo === 'pared_cara') {
      abajo = une({ raiz: [10, 0, 0], lumbar: [2, 0, 0], cabeza: [-8, 0, 0] }, sim('muslo', [-100, 0, 14]), sim('pierna', [112, 0, 0]), sim('pie', [-26, 0, 0]))
      inclina = 12
    } else {
      abajo = une({ raiz: [22, 0, 0], lumbar: [10, 0, 0], pecho: [8, 0, 0], cabeza: [-22, 0, 0] }, sim('muslo', [-112, 0, 10]), sim('pierna', [118, 0, 0]), sim('pie', [-24, 0, 0]))
    }
    // Brazos: los de la carga; sin carga, al frente para equilibrar (o lo que pida el tipo).
    let bArr: Pose = carga.brazos(0), bAb: Pose = carga.brazos(inclina)
    if ((p.carga || 'ninguna') === 'ninguna') {
      if (tipo === 'pared_cara') { bArr = sim('brazo', [-172, 0, 12]); bAb = sim('brazo', [-172 + inclina, 0, 12]) }
      else if (tipo === 'pared_iso') { bArr = bAb = sim('brazo', [0, 0, 8]) }
      else if (tipo === 'silla' && p.manos === 'cruzadas') { bArr = bAb = une(sim('brazo', [-28, 0, -16]), sim('antebrazo', [-100, 0, -62])) }
      else if (tipo === 'silla' && p.manos === 'apoyo') { bArr = sim('brazo', [-8, 0, 10]); bAb = une(sim('brazo', [-20 + inclina * .2, 0, 14]), sim('antebrazo', [-30, 0, 0])) }
      else if (tipo === 'profunda') { bArr = bAb = une(sim('brazo', [-40, 0, -10]), sim('antebrazo', [-100, 0, 0])) }
      else { bArr = sim('brazo', [-10, 0, 4]); bAb = sim('brazo', [-128 + (40 - inclina), 0, 6]) }
    }
    let up = une(arriba, bArr), dn = une(abajo, bAb)
    // A una pierna: la libre (I) se queda estirada al frente.
    if (una) {
      up = une(up, { musloI: [-25, 0, -2], piernaI: [30, 0, 0] })
      dn = une(dn, { musloI: [dn.musloD[0] - 8, 0, -2], piernaI: [6, 0, 0], pieI: [-10, 0, 0] })
    }
    const props: Prop[] = [...carga.props]
    if (tipo === 'banco') props.push({ tipo: 'cajon', bajo: 'cadera', clave: 1, hueco: 9 })
    if (tipo === 'silla') props.push({ tipo: 'silla', bajo: 'cadera', clave: 1, hueco: 8, off: [0, 0, -3] })
    if (tipo === 'pared_iso') props.push({ tipo: 'pared', bajo: 'pecho', clave: 0, off: [0, 0, -7.5] })
    if (tipo === 'pared_cara') props.push({ tipo: 'pared', bajo: 'pieD', clave: 0, off: [0, 0, 14], rot: [0, 180, 0] })
    if (p.cuna === 'si') props.push({ tipo: 'cuna', bajo: 'pieD', clave: 0 }, { tipo: 'cuna', bajo: 'pieI', clave: 0 })
    if (p.pelota === 'si') props.push({ tipo: 'pelota', entre: ['piernaD', 'piernaI'], off: [0, 1, 1] })
    if (p.pelota === 'aro') props.push({ tipo: 'aro', entre: ['piernaD', 'piernaI'], off: [0, 4, 0] })
    const est = tipo === 'pared_iso' || tipo === 'profunda'
    const claves = est ? aguanta(dn, tipo === 'pared_iso' ? '⏸️ Aguanta con la espalda en la pared' : '⏸️ Aguanta abajo, respira')
      : tipo === 'silla' ? [
        { t: 0, fase: '⬇️ Siéntate despacio', p: up }, { t: .4, fase: '🪑 Sentado', p: dn }, { t: .55, fase: '⬆️ Levántate sin impulso', p: dn }, { t: 1, p: up },
      ] : rep(up, dn, tipo === 'banco' ? '⬇️ Baja hasta rozar el cajón' : '⬇️ Baja controlando, cadera atrás', '⬆️ Sube empujando el suelo', p.pausa === 'si' ? .2 : .1)
    const apoyo = { a: una ? conLadoH(['pieD'], p) : ['pieD', 'pieI'] }
    return {
      dur: est ? 4 : tipo === 'silla' ? 4.4 : 3.4, claves: conLado(claves, p), apoyo,
      cam: { alto: 12, dist: 245, y: 42 }, props: conLadoProps(props, p), manosEn: carga.manosEn,
      musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor'], ['aductores', 'Aductores'], ['core', 'Core']],
    }
  },
}

// ── ZANCADA ──────────────────────────────────────────────────────────────────
const zancada: Movimiento = {
  id: 'zancada', nombre: 'Zancada',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['estatica', 'Estática (split)'], ['atras', 'Paso atrás'], ['adelante', 'Paso adelante'], ['bulgara', 'Búlgara (pie atrás en banco)'], ['deslizador_atras', 'Deslizando el pie atrás'], ['lateral', 'Lateral'], ['deslizador_lateral', 'Lateral deslizando']] },
    { id: 'carga', nombre: 'Carga', opciones: [['ninguna', 'Peso corporal'], ['mancuernas', 'Mancuernas'], ['barra_trasera', 'Barra a la espalda'], ['goblet_mancuerna', 'Mancuerna al pecho']] },
    { id: 'tronco', nombre: 'Tronco', opciones: [['recto', 'Recto'], ['rotacion', 'Con rotación']] },
    { id: 'elevado', nombre: 'Pie delantero elevado', opciones: [['no', 'No'], ['si', 'Sí']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'estatica', cargaId = p.carga || 'ninguna', carga = CARGAS[cargaId] || CARGAS.ninguna
    const brazosBase: Pose = cargaId === 'ninguna' ? sim('brazo', [0, 0, 10]) : carga.brazos(0)
    const props: Prop[] = [...carga.props]
    const mus: [string, string][] = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor'], ['isquios', 'Isquiotibiales'], ['aductores', 'Aductores']]
    let claves: Clave[], apoyo: Apoyo = { a: ['pieD'] }, ikBulgara = false, ikZancada = false, ajusteLat = false, clavaLat = false, ajusteAtras = false
    // Abajo en split: delantera (D) muslo horizontal, trasera (I) rodilla casi al suelo.
    const splitArr: Pose = { musloD: [-28, 0, 3], piernaD: [28, 0, 0], musloI: [22, 0, -3], piernaI: [14, 0, 0], pieI: [-8, 0, 0] }
    const splitAb: Pose = { musloD: [-84, 0, 3], piernaD: [86, 0, 0], pieD: [-2, 0, 0], musloI: [14, 0, -3], piernaI: [86, 0, 0], pieI: [-32, 0, 0] }
    const rot: Pose = p.tronco === 'rotacion' ? { lumbar: [0, 18, 0], pecho: [0, 22, 0] } : {}
    const brazosRot: Pose = p.tronco === 'rotacion' && cargaId === 'ninguna' ? sim('brazo', [-80, 0, -10]) : {}
    if (tipo === 'estatica') {
      claves = rep(une(splitArr, brazosBase), une(splitAb, brazosBase, rot, brazosRot), '⬇️ Baja la rodilla de atrás', '⬆️ Sube con el talón de delante')
      if (p.elevado === 'si') props.push({ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 4, alto: 8 })
      // El pie de atrás se queda en el suelo, de puntillas, mientras se baja (sea cual sea el largo de pierna).
      ikZancada = true
    } else if (tipo === 'atras' || tipo === 'adelante') {
      // De pie con los pies juntos, da el paso, baja, y vuelve. El pie que se queda
      // quieto es el apoyo: el de delante si el paso es atrás, el de atrás si es adelante.
      const pie: Pose = brazosBase
      const levanta: Pose = tipo === 'atras' ? { musloI: [8, 0, -2], piernaI: [62, 0, 0], pieI: [-12, 0, 0] } : { musloD: [-55, 0, 2], piernaD: [72, 0, 0] }
      claves = [
        { t: 0, fase: tipo === 'atras' ? '⬅️ Da un paso atrás y baja' : '➡️ Da un paso adelante y baja', p: pie },
        { t: .18, p: une(pie, levanta) },
        { t: .45, fase: '⬆️ Empuja y vuelve juntando los pies', p: une(splitAb, brazosBase, rot, brazosRot) },
        { t: .55, p: une(splitAb, brazosBase, rot, brazosRot) },
        { t: .8, p: une(pie, levanta) },
        { t: 1, p: pie },
      ]
      apoyo = { a: tipo === 'atras' ? ['pieD'] : ['pieI'] }
      // Abajo, la rodilla de atrás se dobla lo justo para que ese pie quede en el suelo.
      ajusteAtras = tipo === 'atras'
      
    } else if (tipo === 'bulgara') {
      // Pie de atrás encima del banco (empeine apoyado). Se busca la inclinación que lo
      // deja a la altura del banco.
      // Arriba: delantera casi estirada; la de atrás, con el empeine a la altura del banco.
      const arr: Pose = { musloD: [-14, 0, 3], piernaD: [10, 0, 0], musloI: [34, 0, -3], piernaI: [58, 0, 0], pieI: [90, 0, 0] }
      const ab: Pose = { raiz: [10, 0, 0], musloD: [-92, 0, 3], piernaD: [96, 0, 0], pieD: [-4, 0, 0], musloI: [40, 0, -3], piernaI: [90, 0, 0], pieI: [50, 0, 0] }
      claves = rep(une(arr, brazosBase), une(ab, brazosBase), '⬇️ Baja en vertical', '⬆️ Sube empujando con la de delante')
      apoyo = { a: ['pieD'] }
      // La pierna de atrás la coloca la IK: su pie se queda quieto encima del banco.
      ikBulgara = true
      props.push({ tipo: 'banco', bajo: 'pieI', clave: 0, hueco: 4, off: [0, 0, -6], rot: [0, 90, 0] })
    } else if (tipo === 'deslizador_atras') {
      // La delantera no se mueve; la de atrás se desliza estirada sobre el suelo.
      const arr: Pose = une({ musloI: [6, 0, -2], piernaI: [6, 0, 0], pieI: [0, 0, 0] }, brazosBase)
      const ab: Pose = une({ musloD: [-82, 0, 3], piernaD: [84, 0, 0], pieD: [-4, 0, 0], musloI: [50, 0, -3], piernaI: [14, 0, 0], pieI: [30, 0, 0], raiz: [12, 0, 0] }, brazosBase)
      claves = rep(arr, ab, '⬅️ Desliza el pie hacia atrás', '➡️ Tráelo de vuelta empujando con la de delante')
      apoyo = { a: ['pieD'] }
      props.push({ tipo: 'deslizador', en: 'pieI', off: [0, -4, 4] })
    } else {
      // Lateral: la pierna D se dobla, la I se queda estirada. El cuerpo se inclina
      // de lado (eje z) lo justo para que la estirada siga en el suelo.
      const desl = tipo === 'deslizador_lateral'
      const arr: Pose = desl ? une(brazosBase, { musloI: [0, 0, -4] }) : une({ musloD: [0, 0, 31], musloI: [0, 0, -31], pieD: [0, 0, -31], pieI: [0, 0, 31] }, brazosBase)
      const brazosAb = cargaId === 'ninguna' ? sim('brazo', [-70, 0, -4]) : carga.brazos(30)
      // Abajo: la D se dobla con la cadera atrás; la I, estirada y abierta de lado (no hacia
      // delante: antes se levantaba al frente y el cuerpo se tumbaba de lado para bajarla).
      const ab: Pose = une({ raiz: [22, 0, 0], lumbar: [6, 0, 0], musloD: [-78, -6, 26], piernaD: [92, 0, 0], pieD: [-14, 0, -26], musloI: [-8, 0, -44], piernaI: [0, 0, 0], pieI: [0, 0, 44], cabeza: [-14, 0, 0] }, brazosAb)
      claves = rep(arr, ab, desl ? '↔️ Desliza el pie hacia fuera' : '↔️ Paso lateral, cadera atrás', '⬆️ Vuelve al centro')
      // Sin inclinar el cuerpo: la pierna estirada se abre lo justo para tocar el suelo (ajuste).
      apoyo = { a: ['pieD'] }; ajusteLat = true; clavaLat = !desl
      if (desl) props.push({ tipo: 'deslizador', en: 'pieI', off: [0, -4, 4] })
      mus.splice(2, 2, ['aductores', 'Aductores'], ['isquios', 'Isquiotibiales'])
    }
    return {
      dur: tipo === 'atras' || tipo === 'adelante' ? 4.2 : 3.6, claves: conLado(claves, p),
      apoyo: { ...apoyo, a: conLadoH(apoyo.a, p), b: apoyo.b ? conLadoH(apoyo.b, p) : undefined },
      cam: { alto: 12, dist: 250, y: 42 }, props: conLadoProps(props, p), musculos: mus, manosEn: carga.manosEn,
      // Paso lateral: el pie de la estirada no se mueve del sitio (clavaPie), no solo a su altura.
      clavaPie: clavaLat ? (ladoDe(p) === 'I' ? 'D' : 'I') as 'D' | 'I' : undefined,
      ajuste: ajusteLat ? (([h, pie, con]) => ({ hueso: h, eje: 'z' as const, pie, con }))(conLadoH(['musloI', 'pieI', 'pieD'], p))
        : ajusteAtras ? (([h, pie, con]) => ({ hueso: h, eje: 'x' as const, pie, con, hasta: 9 }))(conLadoH(['piernaI', 'pieI', 'pieD'], p)) : undefined,
      ik: ikBulgara ? [{ pierna: ladoDe(p) === 'I' ? 'D' : 'I', pie: 190 }] : ikZancada ? [{ pierna: ladoDe(p) === 'I' ? 'D' : 'I', pie: -40, suelo: true }] : undefined,
    }
  },
}

// ── PESO MUERTO / BISAGRA ────────────────────────────────────────────────────
const pesoMuerto: Movimiento = {
  id: 'peso_muerto', nombre: 'Peso muerto / bisagra',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['rumano', 'Rumano (rodillas casi estiradas)'], ['convencional', 'Convencional (desde el suelo)'], ['sumo', 'Sumo'], ['buenos_dias', 'Buenos días'], ['una_pierna', 'A una pierna']] },
    { id: 'carga', nombre: 'Carga', opciones: [['barra', 'Barra'], ['mancuernas', 'Mancuernas'], ['mancuerna_contralateral', 'Una mancuerna en la mano contraria'], ['kettlebell', 'Kettlebell'], ['ninguna', 'Sin carga']] },
    { id: 'deficit', nombre: 'Desde déficit', opciones: [['no', 'No'], ['si', 'Sí (sobre un escalón)']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'rumano', carga = p.carga || (tipo === 'buenos_dias' ? 'ninguna' : 'barra')
    let ab: Pose, inc: number
    if (tipo === 'convencional') { inc = 52; ab = une({ raiz: [inc, 0, 0], cabeza: [-22, 0, 0] }, sim('muslo', [-96, 0, 6]), sim('pierna', [58, 0, 0]), sim('pie', [-14, 0, 0])) }
    else if (tipo === 'sumo') { inc = 42; ab = une({ raiz: [inc, 0, 0], cabeza: [-20, 0, 0] }, sim('muslo', [-92, 24, 30]), sim('pierna', [70, 0, 0]), sim('pie', [-14, 18, -30])) }
    else if (tipo === 'buenos_dias') { inc = 70; ab = une({ raiz: [inc, 0, 0], cabeza: [-16, 0, 0] }, sim('muslo', [-80, 0, 0]), sim('pierna', [14, 0, 0]), sim('pie', [-4, 0, 0])) }
    else if (tipo === 'una_pierna') { inc = 80; ab = { raiz: [inc, 0, 0], cabeza: [-14, 0, 0], musloD: [-92, 0, 0], piernaD: [16, 0, 0], pieD: [-4, 0, 0], musloI: [6, 0, -2], piernaI: [4, 0, 0], pieI: [-60, 0, 0] } }
    else { inc = 72; ab = une({ raiz: [inc, 0, 0], cabeza: [-18, 0, 0] }, sim('muslo', [-84, 0, 0]), sim('pierna', [16, 0, 0]), sim('pie', [-4, 0, 0])) }
    const arr: Pose = tipo === 'sumo' ? une(sim('muslo', [0, 24, 22]), sim('pie', [0, 18, -22])) : {}
    // Brazos y carga: colgando a plomo (compensan la inclinación), o en la nuca/espalda.
    const props: Prop[] = []
    let bArr: Pose, bAb: Pose
    if (tipo === 'buenos_dias') {
      const c = carga === 'barra' ? CARGAS.barra_trasera : CARGAS.manos_nuca
      bArr = c.brazos(0); bAb = c.brazos(inc); props.push(...c.props)
    } else {
      const ancho = tipo === 'sumo' ? 2 : 6
      bArr = sim('brazo', [0, 0, ancho]); bAb = sim('brazo', [-inc + 2, 0, ancho])
      if (carga === 'barra') props.push({ tipo: 'barra', entre: ['manoD', 'manoI'] })
      else if (carga === 'mancuernas') props.push({ tipo: 'mancuerna', en: 'manoD' }, { tipo: 'mancuerna', en: 'manoI' })
      else if (carga === 'mancuerna_contralateral') props.push({ tipo: 'mancuerna', en: 'manoI' })
      else if (carga === 'kettlebell') { props.push({ tipo: 'kettlebell', entre: ['manoD', 'manoI'], off: [0, -5, 0] }); bArr = sim('brazo', [0, 0, -6]); bAb = sim('brazo', [-inc + 2, 0, -6]) }
    }
    if (p.deficit === 'si') props.push({ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 4, alto: 7, ancho: 70 })
    const claves = rep(une(arr, bArr), une(ab, bAb), '⬇️ Cadera atrás, espalda recta', '⬆️ Sube apretando glúteos')
    return {
      dur: 3.6, claves: conLado(claves, p), apoyo: { a: tipo === 'una_pierna' ? conLadoH(['pieD'], p) : ['pieD', 'pieI'] },
      cam: { alto: 10, dist: 245, y: 42 }, props: conLadoProps(props, p),
      musculos: [['isquios', 'Isquiotibiales'], ['gluteo', 'Glúteo mayor'], ['erectores', 'Erectores de la columna'], ['dorsal', 'Dorsal']],
    }
  },
}

// ── PRESS DE HOMBROS ─────────────────────────────────────────────────────────
const pressHombros: Movimiento = {
  id: 'press_hombros', nombre: 'Press de hombros',
  params: [
    { id: 'posicion', nombre: 'Posición', opciones: [['de_pie', 'De pie'], ['sentado', 'Sentado con respaldo']] },
    { id: 'carga', nombre: 'Carga', opciones: [['mancuernas', 'Mancuernas'], ['barra', 'Barra'], ['kettlebell', 'Kettlebell']] },
    { id: 'brazos', nombre: 'Brazos', opciones: [['dos', 'Los dos'], ['una', 'A una mano'], ['alterno', 'Alternos']] },
    LADO,
  ],
  crear(p) {
    const carga = p.carga || 'mancuernas', brazos = p.brazos || 'dos'
    const abajoB = (s: 'D' | 'I'): Pose => carga === 'barra'
      ? { ['brazo' + s]: [-60, 0, (s === 'D' ? 1 : -1) * 40], ['antebrazo' + s]: [-130, 0, 0] }
      : { ['brazo' + s]: [-18, 0, (s === 'D' ? 1 : -1) * 84], ['antebrazo' + s]: [0, 0, (s === 'D' ? 1 : -1) * 96] }
    const arribaB = (s: 'D' | 'I'): Pose => carga === 'barra'
      ? { ['brazo' + s]: [-168, 0, (s === 'D' ? 1 : -1) * 18], ['antebrazo' + s]: [-6, 0, 0] }
      : { ['brazo' + s]: [-6, 0, (s === 'D' ? 1 : -1) * 168], ['antebrazo' + s]: [0, 0, (s === 'D' ? 1 : -1) * 8] }
    const sentado: Pose = p.posicion === 'sentado' ? une(sim('muslo', [-88, 0, 10]), sim('pierna', [84, 0, 0])) : {}
    const libre: Pose = { brazoI: [-8, 0, -22], antebrazoI: [-50, 0, 0] }       // a una mano: la otra en la cadera
    let claves: Clave[]
    if (brazos === 'alterno') {
      claves = [
        { t: 0, fase: '⬆️ Sube un brazo', p: une(sentado, abajoB('D'), abajoB('I')) },
        { t: .22, p: une(sentado, arribaB('D'), abajoB('I')) },
        { t: .5, fase: '⬆️ Ahora el otro', p: une(sentado, abajoB('D'), abajoB('I')) },
        { t: .72, p: une(sentado, abajoB('D'), arribaB('I')) },
        { t: 1, p: une(sentado, abajoB('D'), abajoB('I')) },
      ]
    } else {
      const ab = une(sentado, abajoB('D'), brazos === 'una' ? libre : abajoB('I'))
      const ar = une(sentado, arribaB('D'), brazos === 'una' ? libre : arribaB('I'))
      claves = [{ t: 0, fase: '⬆️ Empuja hacia arriba', p: ab }, { t: .4, fase: '⬇️ Baja despacio hasta las orejas', p: ar }, { t: .52, fase: '⬇️ Baja despacio hasta las orejas', p: ar }, { t: 1, p: ab }]
    }
    const props: Prop[] = carga === 'barra' ? [{ tipo: 'barra', entre: ['manoD', 'manoI'] }]
      : carga === 'kettlebell' ? [{ tipo: 'kettlebell', en: 'manoD', off: [0, -2, -3] }, ...(brazos === 'una' ? [] : [{ tipo: 'kettlebell', en: 'manoI', off: [0, -2, -3] } as Prop])]
      : [{ tipo: 'mancuerna', en: 'manoD' }, ...(brazos === 'una' ? [] : [{ tipo: 'mancuerna', en: 'manoI' } as Prop])]
    if (p.posicion === 'sentado') props.push({ tipo: 'silla', bajo: 'cadera', clave: 0, hueco: 8, off: [0, 0, 3] })
    return {
      dur: brazos === 'alterno' ? 4.4 : 3, claves: conLado(claves, p), apoyo: p.posicion === 'sentado' ? PIES_SENTADO : { a: ['pieD', 'pieI'] },
      cam: { alto: 8, dist: 255, y: p.posicion === 'sentado' ? 40 : 50 }, props: conLadoProps(props, p),
      musculos: [['deltoides', 'Deltoides'], ['triceps', 'Tríceps'], ['trapecio', 'Trapecio'], ['core', 'Core']],
    }
  },
}

// ── PUENTE DE GLÚTEO / HIP THRUST ────────────────────────────────────────────
const puente: Movimiento = {
  id: 'puente', nombre: 'Puente de glúteo',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['suelo', 'En el suelo'], ['hip_thrust', 'Hip thrust (espalda en banco)'], ['pies_elevados', 'Con pies elevados'], ['talones', 'Sobre talones']] },
    { id: 'piernas', nombre: 'Piernas', opciones: [['dos', 'Las dos'], ['una', 'A una pierna']] },
    { id: 'carga', nombre: 'Carga', opciones: [['ninguna', 'Sin carga'], ['barra', 'Barra en la cadera'], ['disco', 'Disco en la cadera']] },
    { id: 'banda', nombre: 'Banda en rodillas', opciones: [['no', 'No'], ['si', 'Sí'], ['aperturas', 'Sí, con aperturas']] },
    { id: 'ritmo', nombre: 'Ritmo', opciones: [['dinamico', 'Subir y bajar'], ['estatico', 'Aguantar arriba']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'suelo', una = p.piernas === 'una', ht = tipo === 'hip_thrust'
    const base: Pose = { raiz: [-90, 0, 0], ...sim('brazo', [0, 0, 12]) }
    let ab: Pose = une(base, sim('muslo', [-62, 0, 4]), sim('pierna', [112, 0, 0]), sim('pie', [40, 0, 0]))
    let ar: Pose = une(base, sim('muslo', [-14, 0, 4]), sim('pierna', [100, 0, 0]), sim('pie', [4, 0, 0]))
    if (ht) {
      ab = une(base, sim('muslo', [-80, 0, 6]), sim('pierna', [100, 0, 0]), sim('pie', [70, 0, 0]), sim('brazo', [-30, 0, 30]))
      ar = une(base, sim('muslo', [-6, 0, 6]), sim('pierna', [92, 0, 0]), sim('pie', [4, 0, 0]), sim('brazo', [-10, 0, 30]))
    }
    if (tipo === 'pies_elevados') { ab = une(ab, sim('muslo', [-52, 0, 4]), sim('pierna', [96, 0, 0]), sim('pie', [30, 0, 0])); ar = une(ar, sim('muslo', [-2, 0, 4]), sim('pierna', [70, 0, 0]), sim('pie', [-10, 0, 0])) }
    if (tipo === 'talones') { ab = une(ab, sim('pie', [-10, 0, 0])); ar = une(ar, sim('pie', [-40, 0, 0])) }
    if (una) {
      // La libre, estirada en la línea del muslo de apoyo.
      ab = une(ab, { musloI: [-70, 0, -2], piernaI: [0, 0, 0], pieI: [0, 0, 0] })
      ar = une(ar, { musloI: [ar.musloD[0], 0, -2], piernaI: [0, 0, 0], pieI: [0, 0, 0] })
    }
    let claves: Clave[]
    if (p.ritmo === 'estatico') claves = aguanta(ar, '⏸️ Aguanta arriba apretando glúteos')
    else if (p.banda === 'aperturas') {
      const abre = une(ar, sim('muslo', [ar.musloD[0], 0, 26]))
      claves = [{ t: 0, fase: '⬆️ Eleva la cadera', p: ab }, { t: .3, fase: '↔️ Abre las rodillas contra la banda', p: ar }, { t: .45, p: abre }, { t: .6, p: ar }, { t: .75, p: abre }, { t: .88, fase: '⬇️ Baja despacio', p: ar }, { t: 1, p: ab }]
    } else claves = rep(ab, ar, '⬆️ Eleva la cadera', '⏸️ Aprieta glúteos y baja', .17)
    const props: Prop[] = []
    const pies = una ? ['pieD'] : ['pieD', 'pieI']
    let apoyo: Apoyo = { a: pies, aY: 4, b: ['brazoD', 'brazoI'], bY: 3.2 }
    if (ht) { apoyo = { a: pies, aY: 4, b: ['brazoD', 'brazoI'], bY: 25 }; props.push({ tipo: 'banco', bajo: 'pecho', clave: 1, hueco: 9, rot: [0, 90, 0] }) }
    if (tipo === 'pies_elevados') { apoyo = { a: pies, aY: 26, b: ['brazoD', 'brazoI'], bY: 3.2 }; props.push({ tipo: 'banco', bajo: 'pieD', clave: 0, hueco: 4, off: [-4, 0, 0], rot: [0, 90, 0] }) }
    if (p.carga === 'barra') props.push({ tipo: 'barra', en: 'cadera', off: [0, -2, 9] })
    if (p.carga === 'disco') props.push({ tipo: 'disco', en: 'cadera', off: [0, -2, 9], rot: [90, 0, 0] })
    if (p.banda && p.banda !== 'no') props.push({ tipo: 'banda', entre: ['piernaD', 'piernaI'], off: [0, 3, 0] })
    return {
      dur: p.banda === 'aperturas' ? 5 : 3.4, claves: conLado(claves, p), apoyo: { ...apoyo, a: conLadoH(apoyo.a, p) },
      suelo: true, cam: { alto: 30, dist: 200, y: 10 }, props: conLadoProps(props, p),
      musculos: [['gluteo', 'Glúteo mayor'], ['isquios', 'Isquiotibiales'], ['erectores', 'Erectores'], ['core', 'Core']],
    }
  },
}

// ── BIRD-DOG ─────────────────────────────────────────────────────────────────
const birdDog: Movimiento = {
  id: 'bird_dog', nombre: 'Bird-dog',
  params: [{ id: 'tipo', nombre: 'Qué se estira', opciones: [['completo', 'Brazo y pierna contrarios'], ['brazo', 'Solo el brazo'], ['pierna', 'Solo la pierna']] }, LADO],
  crear(p) {
    const tipo = p.tipo || 'completo'
    const cuatro: Pose = une({ raiz: [90, 0, 0] }, sim('muslo', [-90, 0, 0]), sim('pierna', [90, 0, 0]), sim('pie', [80, 0, 0]), sim('brazo', [-90, 0, 0]), sim('mano', [-90, 0, 0]))
    const estira: Pose = { ...cuatro }
    if (tipo !== 'pierna') Object.assign(estira, { brazoD: [-178, 0, 0], manoD: [0, 0, 0] })
    if (tipo !== 'brazo') Object.assign(estira, { musloI: [0, 0, 0], piernaI: [0, 0, 0], pieI: [20, 0, 0] })
    const claves = rep(cuatro, estira, tipo === 'brazo' ? '➡️ Estira el brazo' : tipo === 'pierna' ? '➡️ Estira la pierna' : '➡️ Estira brazo y pierna contrarios', '⏸️ Aguanta sin mover la espalda', .2)
    return {
      dur: 4, claves: conLado(claves, p), suelo: true, cam: { alto: 28, dist: 200, y: 14 },
      apoyo: { a: conLadoH(['piernaD'], p), aY: 2.6, b: conLadoH(['manoI'], p), bY: 2.2 },
      musculos: [['core', 'Core'], ['erectores', 'Multífidos y erectores'], ['gluteo', 'Glúteo mayor'], ['deltoides', 'Deltoides']],
    }
  },
}

// ════════════════════════════════════════════════════════════════════════════
// MÁS MOVIMIENTOS (noviembre 2026). Los que más ejercicios de la biblioteca cubren.
// Misma convención de ángulos que arriba. Truco de las piernas de pie: para que el
// pie quede plano, raiz + muslo + pierna + pie ≈ 0 (en x).
// 'alto' no es un hueso: sube o baja todo el cuerpo (talones, saltos). Ver motor.
// ════════════════════════════════════════════════════════════════════════════
const CAM_PIE = { alto: 8, dist: 250, y: 45 }
const DOS_PIES: Apoyo = { a: ['pieD', 'pieI'] }
/** Sentado: sin aY, los pies se quedaban a la altura que tenían de pie (flotando). */
const PIES_SENTADO: Apoyo = { a: ['pieD', 'pieI'], aY: 3.8 }
const MANCUERNAS: Prop[] = [{ tipo: 'mancuerna', en: 'manoD' }, { tipo: 'mancuerna', en: 'manoI' }]
const SENTADO: Pose = une(sim('muslo', [-88, 0, 10]), sim('pierna', [84, 0, 0]))
const SILLA: Prop = { tipo: 'silla', bajo: 'cadera', clave: 0, hueco: 8, off: [0, 0, 3] }
/** Inclinado hacia delante con las rodillas algo dobladas (remo, pájaro). */
const inclinado = (inc: number): Pose => une({ raiz: [inc, 0, 0], cabeza: [-inc * .5, 0, 0] }, sim('muslo', [-inc - 10, 0, 4]), sim('pierna', [18, 0, 0]), sim('pie', [-8, 0, 0]))
/** Tumbado boca arriba en un banco plano, pies en el suelo. */
const EN_BANCO: Pose = une({ raiz: [-90, 0, 0] }, sim('muslo', [30, 0, 10]), sim('pierna', [60, 0, 0]))
// Tumbado en el banco: cadera y pecho a la altura del banco (el cuerpo recto, no arqueado),
// con las rodillas dobladas y los pies en el suelo.
const APOYO_BANCO: Apoyo = { a: ['cadera'], aY: 31, b: ['pecho'], bY: 32 }
// A lo largo del cuerpo (antes iba cruzado y la espalda quedaba en el aire).
// Más hacia la cabeza que antes: con el muñeco nuevo la cabeza quedaba fuera del banco.
const BANCO_ESPALDA: Prop = { tipo: 'banco', bajo: 'pecho', clave: 0, hueco: 9, off: [0, 0, -2] }
/** A cuatro patas: rodillas bajo la cadera, manos bajo los hombros. */
const CUATRO: Pose = une({ raiz: [90, 0, 0] }, sim('muslo', [-90, 0, 0]), sim('pierna', [90, 0, 0]), sim('pie', [80, 0, 0]), sim('brazo', [-90, 0, 0]), sim('mano', [-90, 0, 0]))
/** Plancha: el cuerpo recto boca abajo. */
const PLANCHA: Pose = { raiz: [90, 0, 0], cabeza: [-10, 0, 0] }
/** Tumbado boca arriba con las rodillas dobladas (crunch, puente). */
const SUPINO_RODILLAS: Pose = une({ raiz: [-90, 0, 0] }, sim('muslo', [-30, 0, 6]), sim('pierna', [130, 0, 0]), sim('pie', [-10, 0, 0]))
/** Alternar brazos: la clave de un brazo, la del otro y vuelta. */
function alterna(base: Pose, d: Pose, i: Pose, f1: string, f2: string): Clave[] {
  return [{ t: 0, fase: f1, p: base }, { t: .22, p: une(base, d) }, { t: .5, fase: f2, p: base }, { t: .72, p: une(base, i) }, { t: 1, p: base }]
}

// ── REMO ─────────────────────────────────────────────────────────────────────
const remo: Movimiento = {
  id: 'remo', nombre: 'Remo',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['barra', 'Con barra, inclinado'], ['mancuernas', 'Con mancuernas, inclinado'], ['una_mano', 'A una mano apoyado en banco'], ['polea', 'En polea o con banda, de pie']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'barra'
    let claves: Clave[], props: Prop[] = []
    if (tipo === 'polea') {
      const piernas = une(sim('muslo', [-12, 0, 4]), sim('pierna', [14, 0, 0]), sim('pie', [-2, 0, 0]))
      claves = rep(une(piernas, sim('brazo', [-82, 0, 6])), une(piernas, sim('brazo', [18, 0, 12]), sim('antebrazo', [-96, 0, 0]), { pecho: [-6, 0, 0] }),
        '⬅️ Tira con los codos pegados', '➡️ Estira despacio', .12)
    } else {
      const inc = tipo === 'una_mano' ? 60 : 45, base = inclinado(inc), ancho = tipo === 'barra' ? 12 : 6
      const cuelga = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [-inc + 2, 0, (s === 'D' ? 1 : -1) * ancho] })
      const tira = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [-inc + 72, 0, (s === 'D' ? 1 : -1) * (ancho + 4)], ['antebrazo' + s]: [-72, 0, 0] })
      if (tipo === 'una_mano') {
        const apoya: Pose = { brazoI: [-inc + 2, 0, -4] }
        claves = rep(une(base, cuelga('D'), apoya), une(base, tira('D'), apoya), '⬆️ Lleva el codo hacia la cadera', '⬇️ Baja estirando el brazo')
        props = [{ tipo: 'mancuerna', en: 'manoD' }, { tipo: 'banco', bajo: 'manoI', clave: 0, hueco: 2, off: [0, 0, -10] }]
      } else {
        claves = rep(une(base, cuelga('D'), cuelga('I')), une(base, tira('D'), tira('I')), '⬆️ Tira hacia el ombligo, espalda recta', '⬇️ Baja controlando')
        props = tipo === 'barra' ? [{ tipo: 'barra', entre: ['manoD', 'manoI'] }] : [...MANCUERNAS]
      }
    }
    return {
      dur: 3.2, claves: conLado(claves, p), apoyo: DOS_PIES, cam: CAM_PIE, props: conLadoProps(props, p),
      musculos: [['dorsal', 'Dorsal'], ['trapecio', 'Trapecio y romboides'], ['biceps', 'Bíceps'], ['erectores', 'Erectores']],
    }
  },
}

// ── CURL DE BÍCEPS ───────────────────────────────────────────────────────────
const curl: Movimiento = {
  id: 'curl', nombre: 'Curl de bíceps',
  params: [
    { id: 'carga', nombre: 'Carga', opciones: [['mancuernas', 'Mancuernas'], ['barra', 'Barra'], ['polea', 'Polea o banda']] },
    { id: 'brazos', nombre: 'Brazos', opciones: [['dos', 'Los dos'], ['alterno', 'Alternos'], ['una', 'A una mano']] },
    { id: 'posicion', nombre: 'Posición', opciones: [['de_pie', 'De pie'], ['sentado', 'Sentado']] },
    LADO,
  ],
  crear(p) {
    const carga = p.carga || 'mancuernas', brazos = p.brazos || 'dos', sentado = p.posicion === 'sentado'
    const z = carga === 'barra' ? 10 : 5
    const ab = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [-4, 0, (s === 'D' ? 1 : -1) * z], ['antebrazo' + s]: [-6, 0, 0] })
    const ar = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [-14, 0, (s === 'D' ? 1 : -1) * z], ['antebrazo' + s]: [-138, 0, 0] })
    const piernas = sentado ? SENTADO : {}
    const libre: Pose = { brazoI: [-8, 0, -22], antebrazoI: [-50, 0, 0] }
    let claves: Clave[]
    if (brazos === 'alterno') claves = alterna(une(piernas, ab('D'), ab('I')), ar('D'), ar('I'), '⬆️ Sube un brazo sin mover el codo', '⬆️ Ahora el otro')
    else claves = rep(une(piernas, ab('D'), brazos === 'una' ? libre : ab('I')), une(piernas, ar('D'), brazos === 'una' ? libre : ar('I')), '⬆️ Sube sin mover los codos', '⬇️ Baja despacio')
    const props: Prop[] = carga === 'barra' ? [{ tipo: 'barra', entre: ['manoD', 'manoI'] }]
      : carga === 'polea' ? [] : brazos === 'una' ? [{ tipo: 'mancuerna', en: 'manoD' }] : [...MANCUERNAS]
    if (sentado) props.push(SILLA)
    return {
      dur: brazos === 'alterno' ? 4.2 : 3, claves: conLado(claves, p), apoyo: sentado ? PIES_SENTADO : DOS_PIES, cam: { ...CAM_PIE, y: sentado ? 38 : 45 }, props: conLadoProps(props, p),
      musculos: [['biceps', 'Bíceps'], ['deltoides', 'Deltoides anterior']],
    }
  },
}

// ── ELEVACIÓN DE TALONES ─────────────────────────────────────────────────────
const talones: Movimiento = {
  id: 'talones', nombre: 'Elevación de talones',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['suelo', 'En el suelo'], ['escalon', 'En un escalón (baja el talón)']] },
    { id: 'piernas', nombre: 'Piernas', opciones: [['dos', 'Las dos'], ['una', 'A una pierna']] },
    { id: 'carga', nombre: 'Carga', opciones: [['ninguna', 'Sin peso'], ['mancuernas', 'Mancuernas']] },
    LADO,
  ],
  crear(p) {
    const esc = p.tipo === 'escalon', una = p.piernas === 'una'
    const brazos: Pose = p.carga === 'mancuernas' ? sim('brazo', [0, 0, 6]) : sim('brazo', [-4, 0, 10])
    const libre: Pose = una ? { musloI: [10, 0, -2], piernaI: [70, 0, 0], pieI: [10, 0, 0] } : {}
    const pies = (a: number): Pose => una ? { pieD: [a, 0, 0] } : sim('pie', [a, 0, 0])
    const arriba = une(brazos, libre, pies(esc ? 34 : 30), { alto: [esc ? 8 : 7, 0, 0] })
    const abajo = une(brazos, libre, pies(esc ? -14 : 0), { alto: [esc ? -3 : 0, 0, 0] })
    const props: Prop[] = p.carga === 'mancuernas' ? (una ? [{ tipo: 'mancuerna', en: 'manoD' }] : [...MANCUERNAS]) : []
    if (esc) props.push({ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 4, alto: 12, ancho: 60, off: una ? [-4, 0, 6] : [-7, 0, 6] })
    return {
      dur: 3, claves: conLado(rep(abajo, arriba, '⬆️ Sube de puntillas', '⬇️ Baja despacio' + (esc ? ' por debajo del escalón' : ''), .15), p),
      apoyo: { a: una ? conLadoH(['pieD'], p) : ['pieD', 'pieI'], aY: esc ? 16 : undefined },
      cam: CAM_PIE, props: conLadoProps(props, p),
      musculos: [['gemelos', 'Gemelos y sóleo']],
    }
  },
}

// ── ELEVACIÓN LATERAL / FRONTAL ──────────────────────────────────────────────
const elevacionBrazos: Movimiento = {
  id: 'elevacion_brazos', nombre: 'Elevación lateral o frontal',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['lateral', 'Lateral'], ['frontal', 'Frontal']] },
    { id: 'brazos', nombre: 'Brazos', opciones: [['dos', 'Los dos'], ['alterno', 'Alternos']] },
    { id: 'carga', nombre: 'Carga', opciones: [['mancuernas', 'Mancuernas'], ['disco', 'Un disco con las dos manos'], ['banda', 'Banda']] },
    { id: 'posicion', nombre: 'Posición', opciones: [['de_pie', 'De pie'], ['sentado', 'Sentado']] },
    LADO,
  ],
  crear(p) {
    const lat = (p.tipo || 'lateral') === 'lateral', disco = !lat && p.carga === 'disco', sentado = p.posicion === 'sentado'
    const ab = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [disco ? -10 : 0, 0, (s === 'D' ? 1 : -1) * (disco ? -6 : 8)], ['antebrazo' + s]: [-8, 0, 0] })
    const ar = (s: 'D' | 'I'): Pose => lat
      ? { ['brazo' + s]: [-4, 0, (s === 'D' ? 1 : -1) * 86], ['antebrazo' + s]: [-10, 0, 0] }
      : { ['brazo' + s]: [-90, 0, (s === 'D' ? 1 : -1) * (disco ? -8 : 6)], ['antebrazo' + s]: [-4, 0, 0] }
    const piernas = sentado ? SENTADO : {}
    const claves = p.brazos === 'alterno' && !disco
      ? alterna(une(piernas, ab('D'), ab('I')), ar('D'), ar('I'), '⬆️ Sube un brazo hasta el hombro', '⬆️ Ahora el otro')
      : rep(une(piernas, ab('D'), ab('I')), une(piernas, ar('D'), ar('I')), '⬆️ Sube hasta la altura del hombro', '⬇️ Baja despacio')
    const props: Prop[] = disco ? [{ tipo: 'disco', entre: ['manoD', 'manoI'], rot: [0, 90, 0] }] : p.carga === 'banda' ? [] : [...MANCUERNAS]
    if (sentado) props.push(SILLA)
    return {
      dur: p.brazos === 'alterno' ? 4.2 : 3.2, claves: conLado(claves, p), apoyo: sentado ? PIES_SENTADO : DOS_PIES, cam: { ...CAM_PIE, y: sentado ? 40 : 48 }, props: conLadoProps(props, p),
      musculos: [['deltoides', 'Deltoides'], ['trapecio', 'Trapecio']],
    }
  },
}

// ── EXTENSIÓN DE TRÍCEPS ─────────────────────────────────────────────────────
const triceps: Movimiento = {
  id: 'triceps', nombre: 'Extensión de tríceps',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['cabeza', 'Sobre la cabeza'], ['polea', 'En polea o banda (hacia abajo)'], ['frances', 'Press francés tumbado']] },
    { id: 'brazos', nombre: 'Brazos', opciones: [['dos', 'Los dos'], ['una', 'A una mano']] },
    { id: 'posicion', nombre: 'Posición', opciones: [['de_pie', 'De pie'], ['sentado', 'Sentado']] },
    { id: 'carga', nombre: 'Carga (press francés)', opciones: [['barra', 'Barra'], ['mancuernas', 'Mancuernas']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'cabeza', una = p.brazos === 'una', sentado = p.posicion === 'sentado' && tipo === 'cabeza'
    const libre: Pose = { brazoI: [-8, 0, -22], antebrazoI: [-50, 0, 0] }
    let claves: Clave[], props: Prop[] = [], apoyo = DOS_PIES, cam = CAM_PIE, suelo = false
    if (tipo === 'frances') {
      const ab = une(EN_BANCO, sim('brazo', [-112, 0, 6]), sim('antebrazo', [-120, 0, 0]))
      const ar = une(EN_BANCO, sim('brazo', [-100, 0, 6]), sim('antebrazo', [-4, 0, 0]))
      claves = rep(ab, ar, '⬆️ Estira los codos sin moverlos', '⬇️ Baja hacia la frente')
      props = [BANCO_ESPALDA, ...(p.carga === 'mancuernas' ? MANCUERNAS : [{ tipo: 'barra', entre: ['manoD', 'manoI'] } as Prop])]
      apoyo = APOYO_BANCO; cam = { alto: 28, dist: 230, y: 28 }
    } else if (tipo === 'polea') {
      const ab = une(sim('brazo', [-14, 0, 4]), sim('antebrazo', [-100, 0, 0]), una ? libre : {})
      const ar = une(sim('brazo', [-8, 0, 4]), sim('antebrazo', [-4, 0, 0]), una ? libre : {})
      claves = rep(ab, ar, '⬇️ Empuja hacia abajo con los codos pegados', '⬆️ Sube despacio hasta 90°')
    } else {
      const piernas = sentado ? SENTADO : {}
      const s = (z: number): Pose => una ? { brazoD: [-168, 0, z], ...libre } : sim('brazo', [-168, 0, z])
      const ab = une(piernas, s(4), una ? { antebrazoD: [-135, 0, 0] } : sim('antebrazo', [-135, 0, 0]))
      const ar = une(piernas, s(4), una ? { antebrazoD: [-8, 0, 0] } : sim('antebrazo', [-8, 0, 0]))
      claves = rep(ab, ar, '⬆️ Estira hacia el techo', '⬇️ Baja detrás de la cabeza')
      props = una ? [{ tipo: 'mancuerna', en: 'manoD' }] : [{ tipo: 'mancuerna', entre: ['manoD', 'manoI'], rot: [90, 0, 0] }]
      if (sentado) { props.push(SILLA); apoyo = PIES_SENTADO }
    }
    return {
      dur: 3, claves: conLado(claves, p), apoyo, cam, suelo, props: conLadoProps(props, p),
      musculos: [['triceps', 'Tríceps']],
    }
  },
}

// ── PRESS DE BANCA ───────────────────────────────────────────────────────────
const pressBanca: Movimiento = {
  id: 'press_banca', nombre: 'Press de banca',
  params: [
    { id: 'carga', nombre: 'Carga', opciones: [['barra', 'Barra'], ['mancuernas', 'Mancuernas']] },
    { id: 'brazos', nombre: 'Brazos', opciones: [['dos', 'Los dos'], ['alterno', 'Alternos']] },
    { id: 'banco', nombre: 'Banco', opciones: [['plano', 'Plano'], ['inclinado', 'Inclinado'], ['declinado', 'Declinado']] },
  ],
  crear(p) {
    const barra = (p.carga || 'barra') === 'barra', banco = p.banco || 'plano'
    // INCLINADO: recostado ~40° (muslos horizontales); el brazo empuja algo más hacia la cara.
    // DECLINADO: la cabeza más baja que la cadera y las rodillas enganchadas arriba.
    const cuerpo: Pose = banco === 'inclinado' ? une({ raiz: [-50, 0, 0] }, sim('muslo', [-40, 0, 10]), sim('pierna', [88, 0, 0]))
      : banco === 'declinado' ? une({ raiz: [-104, 0, 0] }, sim('muslo', [-28, 0, 8]), sim('pierna', [96, 0, 0]), sim('pie', [10, 0, 0])) : EN_BANCO
    const empuje = banco === 'inclinado' ? -112 : banco === 'declinado' ? -72 : -82
    const ab = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [-6, 0, (s === 'D' ? 1 : -1) * 72], ['antebrazo' + s]: [-90, 0, 0] })
    const ar = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [empuje, 0, (s === 'D' ? 1 : -1) * (barra ? 14 : 6)], ['antebrazo' + s]: [-2, 0, 0] })
    const claves = p.brazos === 'alterno'
      ? alterna(une(cuerpo, ab('D'), ab('I')), ar('D'), ar('I'), '⬆️ Empuja un brazo', '⬆️ Ahora el otro')
      : rep(une(cuerpo, ar('D'), ar('I')), une(cuerpo, ab('D'), ab('I')), banco === 'inclinado' ? '⬇️ Baja a la parte alta del pecho' : banco === 'declinado' ? '⬇️ Baja a la parte baja del pecho' : '⬇️ Baja hasta el pecho', '⬆️ Empuja hacia el techo')
    const bancoProps: Prop[] = banco === 'inclinado'
      ? [{ tipo: 'banco', bajo: 'pecho', clave: 0, hueco: 10, off: [0, 0, -6], rot: [40, 0, 0] }, { tipo: 'banco', bajo: 'cadera', clave: 0, hueco: 9, off: [0, 0, 8] }]
      : banco === 'declinado' ? [{ tipo: 'banco', bajo: 'pecho', clave: 0, hueco: 9, off: [0, 0, 8], rot: [-14, 0, 0] }] : [BANCO_ESPALDA]
    const apoyo: Apoyo = banco === 'inclinado' ? { a: ['pieD', 'pieI'], aY: 4 } : banco === 'declinado' ? { a: ['cadera'], aY: 33, b: ['pecho'], bY: 25 } : APOYO_BANCO
    return {
      dur: p.brazos === 'alterno' ? 4.2 : 3.2, claves, apoyo, cam: { alto: 30, dist: 230, y: banco === 'inclinado' ? 38 : 28 },
      props: [...bancoProps, ...(barra ? [{ tipo: 'barra', entre: ['manoD', 'manoI'] } as Prop] : MANCUERNAS)],
      musculos: [['pectoral', 'Pectoral'], ['triceps', 'Tríceps'], ['deltoides', 'Deltoides anterior']],
    }
  },
}

// ── PLANCHA FRONTAL ──────────────────────────────────────────────────────────
const planchaFrontal: Movimiento = {
  id: 'plancha', nombre: 'Plancha frontal',
  params: [
    { id: 'tipo', nombre: 'Apoyo', opciones: [['antebrazos', 'Sobre los antebrazos'], ['manos', 'Sobre las manos'], ['rodillas', 'Con las rodillas apoyadas']] },
    { id: 'toques', nombre: 'Toques de hombro', opciones: [['no', 'No'], ['si', 'Sí']] },
  ],
  crear(p) {
    const tipo = p.tipo || 'antebrazos', toques = p.toques === 'si'
    const manos = tipo === 'manos' || toques
    const brazos: Pose = manos ? une(sim('brazo', [-90, 0, 4]), sim('mano', [-90, 0, 0])) : une(sim('brazo', [-90, 0, 4]), sim('antebrazo', [-90, 0, 0]))
    const piernas: Pose = tipo === 'rodillas' ? sim('pierna', [90, 0, 0]) : {}
    const base = une(PLANCHA, brazos, piernas)
    const claves = toques
      ? alterna(base, { brazoD: [-40, 0, -40], antebrazoD: [-120, 0, 0], manoD: [0, 0, 0] }, { brazoI: [-40, 0, 40], antebrazoI: [-120, 0, 0], manoI: [0, 0, 0] }, '✋ Toca el hombro contrario sin mover la cadera', '✋ Ahora con la otra mano')
      : aguanta(base, '⏸️ Aguanta con el cuerpo recto')
    const a = tipo === 'rodillas' ? ['piernaD', 'piernaI'] : ['pieD', 'pieI']
    return {
      dur: toques ? 4 : 4, claves, suelo: true, cam: { alto: 22, dist: 230, y: 14 },
      apoyo: { a, aY: tipo === 'rodillas' ? 3 : 9, b: manos ? ['manoD', 'manoI'] : ['antebrazoD', 'antebrazoI'], bY: manos ? 2.2 : 3 },
      musculos: [['core', 'Core'], ['deltoides', 'Deltoides'], ['pectoral', 'Pectoral'], ['cuadriceps', 'Cuádriceps']],
    }
  },
}

// ── PLANCHA LATERAL ──────────────────────────────────────────────────────────
const planchaLateral: Movimiento = {
  id: 'plancha_lateral', nombre: 'Plancha lateral',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['estatica', 'Aguantar'], ['elevacion', 'Bajar y subir la cadera']] },
    { id: 'rodillas', nombre: 'Rodillas apoyadas', opciones: [['no', 'No'], ['si', 'Sí']] },
    LADO,
  ],
  crear(p) {
    const rod = p.rodillas === 'si'
    // De costado sobre el lado D: girar sobre su eje (y) y tumbar (x). El apoyo inclina lo justo.
    const base: Pose = une({ raiz: [-80, 90, 0], brazoD: [0, 0, 88], antebrazoD: [-90, 0, 0], brazoI: [0, 0, -14], antebrazoI: [-40, 0, 0] },
      rod ? sim('pierna', [90, 0, 0]) : {}, rod ? sim('muslo', [-20, 0, 0]) : {})
    const baja = une(base, { lumbar: [0, 0, 14] })
    const claves = p.tipo === 'elevacion' ? rep(base, baja, '⬇️ Baja la cadera', '⬆️ Súbela hasta alinear', .1) : aguanta(base, '⏸️ Cadera arriba, cuerpo en línea')
    const lado = ladoDe(p)
    return {
      dur: p.tipo === 'elevacion' ? 3.4 : 4, claves: conLado(claves, p), suelo: true, cam: { alto: 14, dist: 230, y: 14 },
      apoyo: { a: rod ? conLadoH(['piernaD'], p) : conLadoH(['pieD'], p), aY: 4, b: lado === 'I' ? ['antebrazoI'] : ['antebrazoD'], bY: 3 },
      musculos: [['core', 'Oblicuos y core'], ['gluteo', 'Glúteo'], ['deltoides', 'Deltoides']],
    }
  },
}

// ── CRUNCH ───────────────────────────────────────────────────────────────────
const crunch: Movimiento = {
  id: 'crunch', nombre: 'Crunch abdominal',
  params: [{ id: 'manos', nombre: 'Manos', opciones: [['nuca', 'En la nuca'], ['pecho', 'Cruzadas al pecho'], ['rodillas', 'Hacia las rodillas']] },
    // Oblicuos: el mismo crunch girando el tronco hacia la rodilla contraria. Va al final
    // para que su opción por defecto (recto) deje igual los crunch que ya había.
    { id: 'giro', nombre: 'Giro', opciones: [['no', 'Recto'], ['si', 'Oblicuo (hombro hacia la rodilla contraria)']] }],
  crear(p) {
    const manos = p.manos || 'nuca', oblicuo = p.giro === 'si'
    const br: Pose = manos === 'nuca' ? CARGAS.manos_nuca.brazos(0) : manos === 'pecho' ? une(sim('brazo', [-28, 0, -16]), sim('antebrazo', [-100, 0, -62])) : sim('brazo', [-40, 0, 8])
    const ab = une(SUPINO_RODILLAS, br, { cabeza: [6, 0, 0] })
    // Solo despegar los hombros (unos 30-35°): antes subía casi a sentarse, como un sit-up.
    const ar = une(SUPINO_RODILLAS, br, oblicuo ? { lumbar: [8, -10, 0], pecho: [14, -16, 0], cabeza: [12, -6, 0] } : { lumbar: [8, 0, 0], pecho: [16, 0, 0], cabeza: [12, 0, 0] }, manos === 'rodillas' ? sim('brazo', [-60, 0, 8]) : {})
    return {
      dur: 2.8, claves: rep(ab, ar, '⬆️ Despega los hombros, ombligo dentro', '⬇️ Baja despacio'),
      suelo: true, cam: { alto: 24, dist: 210, y: 12 }, apoyo: { a: ['cadera'], aY: 9 },
      musculos: [['core', oblicuo ? 'Oblicuos y recto abdominal' : 'Recto abdominal']],
    }
  },
}

// ── SUBIDA AL CAJÓN ──────────────────────────────────────────────────────────
const subidaCajon: Movimiento = {
  id: 'subida_cajon', nombre: 'Subida al cajón',
  params: [{ id: 'carga', nombre: 'Carga', opciones: [['ninguna', 'Sin peso'], ['mancuernas', 'Mancuernas']] }, LADO],
  crear(p) {
    const br: Pose = p.carga === 'mancuernas' ? sim('brazo', [0, 0, 6]) : sim('brazo', [0, 0, 10])
    const abajo = une(br, { raiz: [10, 0, 0], musloD: [-80, 0, 3], piernaD: [70, 0, 0], musloI: [-2, 0, -3], piernaI: [6, 0, 0], pieI: [-14, 0, 0] })
    const arriba = une(br, { musloI: [-70, 0, -3], piernaI: [80, 0, 0], pieI: [10, 0, 0] })
    const claves: Clave[] = [
      { t: 0, fase: '⬆️ Sube empujando con el pie del cajón', p: abajo }, { t: .42, p: arriba },
      { t: .55, fase: '⬇️ Baja despacio', p: arriba }, { t: 1, p: abajo },
    ]
    const props: Prop[] = [{ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 4, alto: 15, ancho: 40, off: [0, 0, 4] }, ...(p.carga === 'mancuernas' ? MANCUERNAS : [])]
    return {
      dur: 3.6, claves: conLado(claves, p), apoyo: { a: conLadoH(['pieD'], p) }, cam: CAM_PIE, props: conLadoProps(props, p),
      musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor'], ['isquios', 'Isquiotibiales']],
    }
  },
}

// ── MARCHA LATERAL CON BANDA ─────────────────────────────────────────────────
const marchaLateral: Movimiento = {
  id: 'marcha_lateral', nombre: 'Marcha lateral con banda',
  params: [{ id: 'banda', nombre: 'Banda', opciones: [['rodillas', 'Encima de las rodillas'], ['tobillos', 'En los tobillos']] }, LADO],
  crear(p) {
    const base = une({ raiz: [14, 0, 0] }, sim('muslo', [-40, 0, 8]), sim('pierna', [44, 0, 0]), sim('pie', [-18, 0, 0]), sim('brazo', [-30, 0, 6]), sim('antebrazo', [-60, 0, 0]))
    const abre = une(base, { musloD: [-40, 0, 26], pieD: [-18, 0, -18] })
    return {
      dur: 2.6, claves: conLado(rep(base, abre, '↔️ Paso lateral contra la banda', '⬅️ Acerca el pie sin perder la tensión', .08), p),
      apoyo: { a: conLadoH(['pieI'], p) }, cam: { ...CAM_PIE, y: 36 },
      props: [{ tipo: 'banda', entre: p.banda === 'tobillos' ? ['pieD', 'pieI'] : ['piernaD', 'piernaI'], off: [0, p.banda === 'tobillos' ? 2 : 3, 0] }],
      musculos: [['gluteo', 'Glúteo medio y mayor'], ['cuadriceps', 'Cuádriceps']],
    }
  },
}

// ── FACE PULL / RETRACCIÓN ───────────────────────────────────────────────────
const facePull: Movimiento = {
  id: 'face_pull', nombre: 'Face pull',
  params: [],
  crear() {
    const ext = une(sim('brazo', [-88, 0, 8]), sim('antebrazo', [-4, 0, 0]))
    const tira = une(sim('brazo', [-90, 0, 84]), sim('antebrazo', [-90, 0, 0]))
    return {
      dur: 3.2, claves: rep(ext, tira, '⬅️ Tira hacia la cara abriendo los codos', '➡️ Estira despacio', .12), apoyo: DOS_PIES, cam: CAM_PIE,
      // La polea delante, a la altura de la cara (antes no se dibujaba nada).
      props: [{ tipo: 'polea', desde: 'manoD', hacia: [-8, 4, 70] }],
      musculos: [['deltoides', 'Deltoides posterior'], ['trapecio', 'Trapecio y romboides']],
    }
  },
}

// ── ROTACIÓN EXTERNA / INTERNA DE HOMBRO ─────────────────────────────────────
const rotacionHombro: Movimiento = {
  id: 'rotacion_hombro', nombre: 'Rotación de hombro',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['externa', 'Externa'], ['interna', 'Interna']] },
    { id: 'posicion', nombre: 'Posición del brazo', opciones: [['pegado', 'Codo pegado al cuerpo'], ['a90', 'Brazo a 90° de abducción']] },
    LADO,
  ],
  crear(p) {
    const ext = (p.tipo || 'externa') === 'externa', a90 = p.posicion === 'a90'
    let ini: Pose, fin: Pose
    if (a90) { ini = { brazoD: [ext ? 0 : -60, 0, 88], antebrazoD: [-90, 0, 0] }; fin = { brazoD: [ext ? -80 : 60, 0, 88], antebrazoD: [-90, 0, 0] } }
    else { ini = { brazoD: [0, ext ? -10 : 40, 8], antebrazoD: [-90, 0, 0] }; fin = { brazoD: [0, ext ? 60 : -40, 8], antebrazoD: [-90, 0, 0] } }
    const otro: Pose = { brazoI: [0, 0, -8] }
    return {
      dur: 3, claves: conLado(rep(une(otro, ini), une(otro, fin), ext ? '↪️ Gira hacia fuera sin mover el codo' : '↩️ Gira hacia dentro sin mover el codo', '⬅️ Vuelve despacio', .1), p),
      apoyo: DOS_PIES, cam: { ...CAM_PIE, y: 50 },
      musculos: [['deltoides', 'Manguito rotador y deltoides']],
    }
  },
}

// ── ABDUCCIÓN / EXTENSIÓN DE CADERA DE PIE ───────────────────────────────────
const abduccionPie: Movimiento = {
  id: 'abduccion_pie', nombre: 'Abducción de cadera de pie',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['abduccion', 'Hacia el lado'], ['extension', 'Hacia atrás (patada)']] },
    { id: 'banda', nombre: 'Banda', opciones: [['no', 'Sin banda'], ['tobillos', 'En los tobillos'], ['rodillas', 'Sobre las rodillas']] },
    LADO,
  ],
  crear(p) {
    const ext = p.tipo === 'extension'
    const base: Pose = une(sim('brazo', [0, 0, 10]), { musloI: [-4, 0, -2], piernaI: [6, 0, 0], pieI: [-2, 0, 0] })
    const fin = une(base, ext ? { raiz: [10, 0, 0], musloD: [24, 0, 2], piernaD: [6, 0, 0] } : { musloD: [0, 0, 30], pieD: [0, 0, -6] })
    const props: Prop[] = p.banda === 'tobillos' ? [{ tipo: 'banda', entre: ['pieD', 'pieI'], off: [0, 2, 0] }] : p.banda === 'rodillas' ? [{ tipo: 'banda', entre: ['piernaD', 'piernaI'], off: [0, 3, 0] }] : []
    return {
      dur: 2.8, claves: conLado(rep(base, fin, ext ? '⬅️ Lleva la pierna atrás sin arquear' : '↔️ Abre la pierna sin inclinarte', '⬇️ Vuelve despacio'), p),
      apoyo: { a: conLadoH(['pieI'], p) }, cam: CAM_PIE, props: conLadoProps(props, p),
      // Solo el glúteo: con el core encendido, de frente lo que se veía era el abdomen.
      musculos: [['gluteo', 'Glúteo medio y mayor']],
    }
  },
}

// ── FLEXIONES ────────────────────────────────────────────────────────────────
const flexiones: Movimiento = {
  id: 'flexiones', nombre: 'Flexiones',
  params: [{ id: 'rodillas', nombre: 'Rodillas apoyadas', opciones: [['no', 'No'], ['si', 'Sí']] }],
  crear(p) {
    const rod = p.rodillas === 'si'
    const piernas: Pose = rod ? sim('pierna', [90, 0, 0]) : {}
    const ar = une(PLANCHA, piernas, sim('brazo', [-86, 0, 12]), sim('mano', [-86, 0, 0]))
    const ab = une(PLANCHA, piernas, sim('brazo', [-10, 0, 50]), sim('antebrazo', [-84, 0, 0]), sim('mano', [-86, 0, 0]))
    return {
      dur: 3, claves: rep(ar, ab, '⬇️ Baja el pecho, cuerpo recto', '⬆️ Empuja el suelo'), suelo: true, cam: { alto: 18, dist: 230, y: 14 },
      apoyo: { a: rod ? ['piernaD', 'piernaI'] : ['pieD', 'pieI'], aY: rod ? 3 : 9, b: ['manoD', 'manoI'], bY: 2.2 },
      musculos: [['pectoral', 'Pectoral'], ['triceps', 'Tríceps'], ['deltoides', 'Deltoides anterior'], ['core', 'Core']],
    }
  },
}

// ── PÁJARO (APERTURAS INVERTIDAS) ────────────────────────────────────────────
const pajaro: Movimiento = {
  id: 'pajaro', nombre: 'Pájaro',
  params: [{ id: 'carga', nombre: 'Carga', opciones: [['mancuernas', 'Mancuernas'], ['banda', 'Banda']] }],
  crear(p) {
    const inc = 50, base = inclinado(inc)
    const ab = une(base, sim('brazo', [-inc + 2, 0, 6]), sim('antebrazo', [-14, 0, 0]))
    const ar = une(base, sim('brazo', [-inc, 0, 82]), sim('antebrazo', [-14, 0, 0]))
    return {
      dur: 3, claves: rep(ab, ar, '↔️ Abre los brazos juntando escápulas', '⬇️ Baja despacio'), apoyo: DOS_PIES, cam: CAM_PIE,
      props: p.carga === 'banda' ? [] : [...MANCUERNAS],
      musculos: [['deltoides', 'Deltoides posterior'], ['trapecio', 'Trapecio y romboides']],
    }
  },
}

// ── SWING CON KETTLEBELL ─────────────────────────────────────────────────────
const swing: Movimiento = {
  id: 'swing', nombre: 'Swing con kettlebell',
  params: [],
  crear() {
    const abajo = une({ raiz: [55, 0, 0], cabeza: [-30, 0, 0] }, sim('muslo', [-75, 0, 6]), sim('pierna', [28, 0, 0]), sim('pie', [-8, 0, 0]), sim('brazo', [-30, 0, -4]))
    const arriba = une(sim('brazo', [-90, 0, -4]))
    return {
      dur: 2.4, claves: [{ t: 0, fase: '💥 Empuja la cadera adelante', p: abajo }, { t: .42, p: arriba }, { t: .52, fase: '⬇️ Deja caer y cadera atrás', p: arriba }, { t: 1, p: abajo }],
      apoyo: DOS_PIES, cam: CAM_PIE, props: [{ tipo: 'kettlebell', entre: ['manoD', 'manoI'], off: [0, -1.5, 1] }],
      musculos: [['gluteo', 'Glúteo mayor'], ['isquios', 'Isquiotibiales'], ['erectores', 'Erectores'], ['core', 'Core']],
    }
  },
}

// ── GATO-CAMELLO ─────────────────────────────────────────────────────────────
const gatoCamello: Movimiento = {
  id: 'gato_camello', nombre: 'Gato-camello',
  params: [{ id: 'tipo', nombre: 'Tipo', opciones: [['completo', 'Redondear y arquear'], ['flexion', 'Solo redondear']] }],
  crear(p) {
    const gato = une(CUATRO, { lumbar: [18, 0, 0], pecho: [16, 0, 0], cabeza: [26, 0, 0] })
    const vaca = une(CUATRO, { lumbar: [-14, 0, 0], pecho: [-12, 0, 0], cabeza: [-26, 0, 0] })
    const claves = p.tipo === 'flexion' ? rep(CUATRO, gato, '⬆️ Redondea la espalda', '⬇️ Vuelve a neutra', .15)
      : [{ t: 0, fase: '⬆️ Redondea, mirada al ombligo', p: gato }, { t: .45, fase: '⬇️ Arquea, mirada al frente', p: vaca }, { t: 1, p: gato }]
    return {
      dur: 5, claves, suelo: true, cam: { alto: 18, dist: 210, y: 16 },
      apoyo: { a: ['piernaD', 'piernaI'], aY: 2.6, b: ['manoD', 'manoI'], bY: 2.2 },
      musculos: [['erectores', 'Erectores y multífidos'], ['core', 'Core']],
    }
  },
}

// ── ELEVACIÓN DE BRAZOS ASISTIDA (BASTÓN, PARED) ─────────────────────────────
const brazosAsistida: Movimiento = {
  id: 'brazos_asistida', nombre: 'Elevación de brazos asistida',
  params: [{ id: 'tipo', nombre: 'Tipo', opciones: [['baston', 'Con bastón'], ['pared', 'Deslizando en la pared']] }],
  crear(p) {
    if (p.tipo === 'pared') {
      const ab = une(sim('brazo', [-80, 0, 14]), sim('antebrazo', [-80, 0, 0]))
      const ar = une(sim('brazo', [-170, 0, 12]), sim('antebrazo', [-12, 0, 0]))
      return {
        dur: 4, claves: rep(ab, ar, '⬆️ Desliza los brazos hacia arriba', '⬇️ Baja despacio', .12), apoyo: DOS_PIES, cam: CAM_PIE,
        props: [{ tipo: 'pared', bajo: 'pieD', clave: 0, off: [-9, 0, 19], rot: [0, 180, 0] }],
        musculos: [['deltoides', 'Deltoides'], ['trapecio', 'Trapecio inferior']],
      }
    }
    const ab = une(sim('brazo', [-12, 0, 10]), sim('antebrazo', [-10, 0, 0]))
    const ar = une(sim('brazo', [-172, 0, 10]), sim('antebrazo', [-4, 0, 0]))
    return {
      dur: 4, claves: rep(ab, ar, '⬆️ Sube el bastón con los brazos estirados', '⬇️ Baja despacio', .12), apoyo: DOS_PIES, cam: CAM_PIE,
      props: [{ tipo: 'baston', entre: ['manoD', 'manoI'] }],
      musculos: [['deltoides', 'Deltoides'], ['trapecio', 'Trapecio']],
    }
  },
}

// ── MARCHA EN EL SITIO / PASEO DEL GRANJERO ──────────────────────────────────
const marcha: Movimiento = {
  id: 'marcha', nombre: 'Marcha',
  params: [{ id: 'carga', nombre: 'Carga', opciones: [['ninguna', 'Sin peso'], ['granjero', 'Paseo del granjero (mancuernas)']] }],
  crear(p) {
    const granjero = p.carga === 'granjero', k = granjero ? .6 : 1
    const brazo = (d: number, i: number): Pose => granjero ? sim('brazo', [0, 0, 6]) : { brazoD: [d, 0, 6], brazoI: [i, 0, -6], antebrazoD: [-30, 0, 0], antebrazoI: [-30, 0, 0] }
    const sube = (s: 'D' | 'I'): Pose => ({ ['muslo' + s]: [-50 * k, 0, 0], ['pierna' + s]: [70 * k, 0, 0], ['pie' + s]: [10, 0, 0] })
    return {
      dur: 2, claves: [
        { t: 0, fase: granjero ? '🚶 Camina erguido, hombros abajo' : '🚶 Sube las rodillas alternando', p: brazo(0, 0) },
        { t: .25, p: une(brazo(20, -25), sube('D')) }, { t: .5, p: brazo(0, 0) }, { t: .75, p: une(brazo(-25, 20), sube('I')) }, { t: 1, p: brazo(0, 0) },
      ],
      cam: CAM_PIE, props: granjero ? [...MANCUERNAS] : [],
      musculos: granjero ? [['trapecio', 'Trapecio'], ['core', 'Core'], ['gluteo', 'Glúteo']] : [['cuadriceps', 'Flexores de cadera y cuádriceps'], ['core', 'Core']],
    }
  },
}

// ── EQUILIBRIO A UNA PIERNA / ELEVACIÓN DE RODILLA ───────────────────────────
const unaPierna: Movimiento = {
  id: 'una_pierna', nombre: 'Equilibrio a una pierna',
  params: [{ id: 'tipo', nombre: 'Tipo', opciones: [['aguanta', 'Aguantar con la rodilla arriba'], ['rodilla', 'Subir y bajar la rodilla'], ['abduccion', 'Separar la pierna hacia el lado']] }, LADO],
  crear(p) {
    const base: Pose = sim('brazo', [0, 0, 24])
    const arriba = une(base, { musloI: [-80, 0, -2], piernaI: [90, 0, 0], pieI: [10, 0, 0] })
    // Abducción: la pierna libre, estirada, se separa hacia el lado sin inclinar el tronco.
    const fuera = une(base, { musloI: [-6, 0, -32], piernaI: [6, 0, 0], pieI: [0, 0, 0] }), junto = une(base, { musloI: [-6, 0, -6], piernaI: [8, 0, 0] })
    const claves = p.tipo === 'rodilla' ? rep(base, arriba, '⬆️ Sube la rodilla a la altura de la cadera', '⬇️ Baja despacio')
      : p.tipo === 'abduccion' ? rep(junto, fuera, '↔️ Separa la pierna sin inclinarte', '⬇️ Vuelve sin apoyar el pie')
      : aguanta(arriba, '⏸️ Aguanta sin que se mueva la cadera')
    return {
      dur: p.tipo !== 'aguanta' && p.tipo ? 2.8 : 4, claves: conLado(claves, p), apoyo: { a: conLadoH(['pieD'], p) }, cam: CAM_PIE,
      musculos: [['gluteo', 'Glúteo medio'], ['core', 'Core'], ['gemelos', 'Tobillo y pie']],
    }
  },
}

// ── SALTOS EN EL SITIO ───────────────────────────────────────────────────────
const saltos: Movimiento = {
  id: 'saltos', nombre: 'Saltos en el sitio',
  params: [{ id: 'piernas', nombre: 'Piernas', opciones: [['dos', 'Las dos'], ['una', 'A una pierna']] }, LADO],
  crear(p) {
    const una = p.piernas === 'una'
    const libre: Pose = una ? { musloI: [-30, 0, -2], piernaI: [80, 0, 0] } : {}
    const de = une(libre, sim('brazo', [-6, 0, 10]))
    const flex = une(libre, { raiz: [12, 0, 0] }, una ? { musloD: [-36, 0, 3], piernaD: [42, 0, 0], pieD: [-18, 0, 0] } : une(sim('muslo', [-36, 0, 4]), sim('pierna', [42, 0, 0]), sim('pie', [-18, 0, 0])), sim('brazo', [20, 0, 10]))
    const aire = une(libre, { alto: [10, 0, 0] }, una ? { pieD: [26, 0, 0] } : sim('pie', [26, 0, 0]), sim('brazo', [-40, 0, 10]))
    return {
      dur: 1.4, claves: conLado([
        { t: 0, fase: '⬆️ Salta suave', p: de }, { t: .25, p: flex }, { t: .5, fase: '⬇️ Cae amortiguando', p: aire }, { t: .75, p: flex }, { t: 1, p: de },
      ], p),
      apoyo: { a: una ? conLadoH(['pieD'], p) : ['pieD', 'pieI'] }, cam: CAM_PIE,
      musculos: [['gemelos', 'Gemelos'], ['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo']],
    }
  },
}

const MOVIMIENTOS_MAS: Movimiento[] = [remo, curl, talones, elevacionBrazos, triceps, pressBanca, planchaFrontal, planchaLateral, crunch,
  subidaCajon, marchaLateral, facePull, rotacionHombro, abduccionPie, flexiones, pajaro, swing, gatoCamello, brazosAsistida, marcha, unaPierna, saltos]

// ════════════════════════════════════════════════════════════════════════════
// SACADOS DE LOS VÍDEOS DE LA CLÍNICA (noviembre 2026): mismas posturas, mismo ritmo.
// ════════════════════════════════════════════════════════════════════════════

// ── ESCALADORES CON DESLIZADORES ─────────────────────────────────────────────
// Vídeo «Escaladores 2 piernas»: plancha alta con los pies sobre deslizadores; las
// dos rodillas van juntas al pecho (la cadera sube) y vuelven a plancha. ~2 s por rep.
const escaladores: Movimiento = {
  id: 'escaladores', nombre: 'Escaladores',
  params: [
    { id: 'piernas', nombre: 'Piernas', opciones: [['juntas', 'Las dos a la vez (deslizadores)'], ['alternas', 'Alternando'], ['cruzando', 'Cruzando (rodilla al codo contrario)'], ['rodilla_codo', 'Rodilla al codo del mismo lado']] },
    { id: 'deslizadores', nombre: 'Deslizadores', opciones: [['si', 'Sí'], ['no', 'No']] },
  ],
  crear(p) {
    const plancha = une(PLANCHA, sim('brazo', [-84, 0, 6]), sim('mano', [-84, 0, 0]), sim('pie', [10, 0, 0]))
    const recogeD: Pose = { musloD: [-92, 0, 4], piernaD: [112, 0, 0], pieD: [-6, 0, 0] }
    const recogeI: Pose = { musloI: [-92, 0, -4], piernaI: [112, 0, 0], pieI: [-6, 0, 0] }
    const juntas = (p.piernas || 'juntas') === 'juntas'
    /* Cruzando, la rodilla va hacia dentro (al codo contrario); al codo, por fuera. */
    const z = p.piernas === 'cruzando' ? -22 : p.piernas === 'rodilla_codo' ? 30 : 0
    if (z) { recogeD.musloD = [-92, 0, z]; recogeI.musloI = [-92, 0, -z] }
    const claves: Clave[] = juntas
      ? rep(plancha, une(plancha, recogeD, recogeI, { lumbar: [14, 0, 0], pecho: [6, 0, 0] }), '⬅️ Lleva las rodillas al pecho deslizando', '➡️ Estira hasta la plancha', .06)
      : alterna(plancha, recogeD, recogeI, '⬅️ Rodilla al pecho', '⬅️ Ahora la otra')
    return {
      dur: juntas ? 2.2 : 1.6, claves, suelo: true, cam: { alto: 16, dist: 230, y: 18 },
      // Las manos no se mueven; el cuerpo se inclina lo justo para que los pies sigan en el suelo.
      apoyo: { a: ['manoD', 'manoI'], aY: 2.2, b: ['pieD', 'pieI'], bY: 6 },
      props: p.deslizadores === 'no' ? [] : [{ tipo: 'deslizador', en: 'pieD', off: [0, -3, 9], rot: [90, 0, 0] }, { tipo: 'deslizador', en: 'pieI', off: [0, -3, 9], rot: [90, 0, 0] }],
      musculos: [['core', 'Core'], ['deltoides', 'Hombros'], ['cuadriceps', 'Flexores de cadera'], ['pectoral', 'Pectoral']],
    }
  },
}

// ── ROTACIÓN DE CADERA SENTADO ───────────────────────────────────────────────
// Vídeo «Rotación interna de cadera sentado con pelota»: sentado en el cajón, pelota
// entre las rodillas (no se mueven) y los pies se abren hacia fuera y vuelven.
const rotacionCaderaSentado: Movimiento = {
  id: 'rotacion_cadera_sentado', nombre: 'Rotación de cadera sentado',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['interna', 'Interna (pies hacia fuera)'], ['externa', 'Externa (pies hacia dentro)']] },
    { id: 'pelota', nombre: 'Pelota entre rodillas', opciones: [['si', 'Sí'], ['no', 'No']] },
  ],
  crear(p) {
    const int = (p.tipo || 'interna') === 'interna'
    const base = une(sim('muslo', [-86, 0, 8]), sim('pierna', [84, 0, 0]), sim('brazo', [-34, 0, 4]), sim('antebrazo', [-22, 0, 0]))
    const gira = une(base, sim('muslo', [-86, int ? -34 : 26, 8]))
    return {
      dur: 3, claves: rep(base, gira, int ? '↔️ Abre los pies, rodillas quietas' : '↔️ Cruza los pies, rodillas quietas', '⬅️ Vuelve despacio', .12),
      // Banco a la altura de una silla (antes muy alto: los pies colgaban).
      apoyo: { a: ['cadera'], aY: 46 }, cam: { alto: 10, dist: 270, y: 52 },
      props: [{ tipo: 'cajon', bajo: 'cadera', clave: 0, hueco: 9, alto: 37, ancho: 50 }, ...(p.pelota === 'no' ? [] : [{ tipo: 'pelota', entre: ['piernaD', 'piernaI'], off: [0, 1, 4] } as Prop])],
      musculos: [['gluteo', 'Rotadores de cadera'], ['aductores', 'Aductores']],
    }
  },
}

// ── FLEXOR DE CADERA CON PIE EN EL CAJÓN ─────────────────────────────────────
// Foto «Flexión de cadera sobre cajón»: pie de delante en el cajón, la pierna de atrás
// estirada, manos en la rodilla; la cadera se lleva adelante para estirar la de atrás.
const flexorCajon: Movimiento = {
  id: 'flexor_cajon', nombre: 'Flexor de cadera con pie en el cajón',
  params: [LADO],
  crear(p) {
    const brazos = une(sim('brazo', [-40, 0, -4]), sim('antebrazo', [-22, 0, 0]))
    const ini = une(brazos, { raiz: [6, 0, 0], cabeza: [-6, 0, 0], musloD: [-96, 0, 4], piernaD: [104, 0, 0], pieD: [-14, 0, 0], musloI: [30, 0, -3], piernaI: [6, 0, 0], pieI: [-42, 0, 0] })
    const fin = une(ini, { raiz: [10, 0, 0], musloD: [-112, 0, 4], piernaD: [110, 0, 0], pieD: [-8, 0, 0], musloI: [40, 0, -3], piernaI: [2, 0, 0], pieI: [-52, 0, 0] })
    return {
      dur: 4, claves: conLado(rep(ini, fin, '➡️ Lleva la cadera adelante', '⏸️ Nota el estiramiento delante de la cadera de atrás', .2), p),
      apoyo: { a: conLadoH(['pieI'], p) }, cam: CAM_PIE,
      props: conLadoProps([{ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 4, alto: 40, ancho: 40, off: [0, 0, 6] }], p),
      musculos: [['cuadriceps', 'Psoas y recto femoral'], ['gluteo', 'Glúteo']],
    }
  },
}

MOVIMIENTOS_MAS.push(escaladores, rotacionCaderaSentado, flexorCajon)

// ════════════════════════════════════════════════════════════════════════════
// TANDA 1 DE LOS VÍDEOS DEL DRIVE («Nuevos ejercicios»): camilla, goma, aro y pelota.
// Sentado en la camilla: la cadera se clava a la altura que deja los pies en el suelo.
// ════════════════════════════════════════════════════════════════════════════
const EN_CAMILLA: Pose = une(sim('muslo', [-84, 0, 8]), sim('pierna', [80, 0, 0]), sim('pie', [4, 0, 0]))
const APOYO_CAMILLA: Apoyo = { a: ['cadera'], aY: 22 }
const CAMILLA: Prop = { tipo: 'camilla', bajo: 'cadera', clave: 0, hueco: 8, off: [0, 0, -6] }
const MANOS_CAMILLA: Pose = une(sim('brazo', [6, 0, 16]), sim('antebrazo', [-10, 0, 0]))
const CAM_CAMILLA = { alto: 10, dist: 250, y: 32 }

// ── SENTADILLA A LA CAMILLA ──────────────────────────────────────────────────
// Vídeos «Sentadilla con camilla alta / media / baja»: de pie delante de la camilla,
// baja hasta rozarla con los glúteos y vuelve a subir. Cuanto más baja, más rango.
const sentadillaCamilla: Movimiento = {
  id: 'sentadilla_camilla', nombre: 'Sentadilla a la camilla',
  params: [{ id: 'altura', nombre: 'Altura de la camilla', opciones: [['media', 'Media'], ['alta', 'Alta'], ['baja', 'Baja']] }],
  crear(p) {
    const alt = p.altura || 'media'
    const abajo = alt === 'alta' ? une({ raiz: [14, 0, 0], cabeza: [-10, 0, 0] }, sim('muslo', [-56, 0, 8]), sim('pierna', [60, 0, 0]), sim('pie', [-18, 0, 0]))
      : alt === 'baja' ? une({ raiz: [26, 0, 0], cabeza: [-18, 0, 0] }, sim('muslo', [-100, 0, 8]), sim('pierna', [104, 0, 0]), sim('pie', [-30, 0, 0]))
      : une({ raiz: [20, 0, 0], cabeza: [-14, 0, 0] }, sim('muslo', [-78, 0, 8]), sim('pierna', [82, 0, 0]), sim('pie', [-24, 0, 0]))
    const arriba: Pose = sim('brazo', [-4, 0, 8])
    const claves = rep(arriba, une(abajo, sim('brazo', [-22, 0, 8])), '⬇️ Baja hasta rozar la camilla', '⬆️ Levántate sin impulso', .1)
    return {
      dur: 3.6, claves, apoyo: DOS_PIES, cam: CAM_PIE,
      props: [{ tipo: 'camilla', bajo: 'cadera', clave: 1, hueco: 8, off: [0, 0, -10] }],
      musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor']],
    }
  },
}

// ── PASO LATERAL (MANOS EN LA CINTURA) ───────────────────────────────────────
// Vídeo «Marcha lateral»: erguido, manos en la cintura, pasos laterales cortos.
const pasoLateral: Movimiento = {
  id: 'paso_lateral', nombre: 'Marcha lateral',
  params: [LADO],
  crear(p) {
    const manos = une(sim('brazo', [14, 0, 34]), sim('antebrazo', [-104, 0, -30]))
    const base = une(manos, sim('muslo', [-10, 0, 3]), sim('pierna', [12, 0, 0]), sim('pie', [-2, 0, 0]))
    const abre = une(base, { musloD: [-16, 0, 20], piernaD: [18, 0, 0], pieD: [-2, 0, -16] })
    return {
      dur: 2, claves: conLado(rep(base, abre, '↔️ Paso al lado', '⬅️ Junta el otro pie', .06), p),
      apoyo: { a: conLadoH(['pieI'], p) }, cam: CAM_PIE,
      musculos: [['gluteo', 'Glúteo medio'], ['aductores', 'Aductores']],
    }
  },
}

// ── RODILLA SENTADO EN CAMILLA ───────────────────────────────────────────────
// Vídeos «Extensión de rodilla con kettle en camilla», «… apretando pelota con tobillos»
// y «Flexión de rodilla con goma en tobillos».
const rodillaSentado: Movimiento = {
  id: 'rodilla_sentado', nombre: 'Rodilla sentado en camilla',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['extension', 'Extensión (estirar)'], ['flexion_goma', 'Flexión contra la goma']] },
    { id: 'carga', nombre: 'Carga', opciones: [['ninguna', 'Sin peso'], ['kettlebell', 'Kettlebell en el pie'], ['pelota', 'Pelota entre los tobillos (las dos piernas)']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'extension', carga = p.carga || 'ninguna'
    const base = une(EN_CAMILLA, MANOS_CAMILLA)
    let claves: Clave[], props: Prop[] = [CAMILLA], mus: [string, string][]
    if (tipo === 'flexion_goma') {
      // La de apoyo estirada delante (talón en el suelo); la otra tira hacia atrás.
      const fija: Pose = { musloI: [-64, 0, -8], piernaI: [24, 0, 0], pieI: [-20, 0, 0] }
      claves = rep(une(base, fija, { piernaD: [40, 0, 0] }), une(base, fija, { piernaD: [112, 0, 0], pieD: [10, 0, 0] }), '⬅️ Lleva el talón atrás contra la goma', '➡️ Vuelve despacio')
      props.push({ tipo: 'banda', entre: ['pieD', 'pieI'], off: [0, 2, 0] })
      mus = [['isquios', 'Isquiotibiales']]
    } else {
      const dos = carga === 'pelota'
      const estira: Pose = dos ? sim('pierna', [6, 0, 0]) : { piernaD: [6, 0, 0], pieD: [-6, 0, 0] }
      claves = rep(base, une(base, estira, dos ? sim('muslo', [-84, 0, 4]) : {}), '⬆️ Estira la rodilla del todo', '⬇️ Baja despacio', .15)
      if (carga === 'kettlebell') props.push({ tipo: 'kettlebell', en: 'pieD', off: [0, -2, 4] })
      if (dos) props.push({ tipo: 'pelota', entre: ['pieD', 'pieI'], off: [0, 2, 3] })
      mus = [['cuadriceps', 'Cuádriceps']]
    }
    return {
      dur: 3.2, claves: conLado(claves, p), apoyo: APOYO_CAMILLA, cam: CAM_CAMILLA, props: conLadoProps(props, p), musculos: mus,
    }
  },
}

// ── CADERA SENTADO EN CAMILLA ────────────────────────────────────────────────
// Vídeos «Abducción de cadera con goma sentado», «Apretar aro / pelota con las rodillas»
// y «Flexión de cadera sentado con goma».
const caderaSentado: Movimiento = {
  id: 'cadera_sentado', nombre: 'Cadera sentado en camilla',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['abduccion', 'Abrir rodillas contra la goma'], ['aduccion', 'Apretar entre las rodillas'], ['flexion', 'Subir la rodilla con goma']] },
    { id: 'objeto', nombre: 'Entre las rodillas', opciones: [['pelota', 'Pelota'], ['aro', 'Aro']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'abduccion'
    const base = une(EN_CAMILLA, MANOS_CAMILLA)
    let claves: Clave[], props: Prop[] = [CAMILLA], mus: [string, string][]
    if (tipo === 'aduccion') {
      const junta = une(base, sim('muslo', [-84, 0, 3]))
      claves = [{ t: 0, fase: '⬅️➡️ Aprieta y suelta', p: une(base, sim('muslo', [-84, 0, 7])) }, { t: .3, p: junta }, { t: .6, p: junta }, { t: 1, p: une(base, sim('muslo', [-84, 0, 7])) }]
      props.push(p.objeto === 'aro' ? { tipo: 'aro', entre: ['piernaD', 'piernaI'], off: [0, 4, 0], rot: [0, 90, 0] } : { tipo: 'pelota', entre: ['piernaD', 'piernaI'], off: [0, 2, 3] })
      mus = [['aductores', 'Aductores']]
    } else if (tipo === 'flexion') {
      claves = rep(base, une(base, { musloD: [-112, 0, 8], piernaD: [86, 0, 0] }), '⬆️ Sube la rodilla contra la goma', '⬇️ Baja despacio')
      props.push({ tipo: 'banda', entre: ['pieD', 'pieI'], off: [0, 2, 0] })
      mus = [['cuadriceps', 'Psoas y recto femoral']]
    } else {
      claves = rep(base, une(base, sim('muslo', [-84, 0, 26]), sim('pie', [4, 0, -14])), '↔️ Abre las rodillas contra la goma', '⬅️ Ciérralas despacio')
      props.push({ tipo: 'banda', entre: ['piernaD', 'piernaI'], off: [0, 3, 0] })
      mus = [['gluteo', 'Glúteo medio']]
    }
    return { dur: 3, claves: conLado(claves, p), apoyo: APOYO_CAMILLA, cam: { ...CAM_CAMILLA, alto: 16 }, props: conLadoProps(props, p), musculos: mus }
  },
}

// ── APRETAR ARO CON LAS MANOS (SENTADO) ──────────────────────────────────────
const aroManos: Movimiento = {
  id: 'aro_manos', nombre: 'Apretar aro con las manos',
  params: [],
  crear() {
    const suelta = une(EN_CAMILLA, sim('brazo', [-70, 0, -2]), sim('antebrazo', [-52, 0, 0]))
    const aprieta = une(EN_CAMILLA, sim('brazo', [-70, 0, -10]), sim('antebrazo', [-52, 0, 0]))
    return {
      dur: 3, claves: [{ t: 0, fase: '🤲 Aprieta el aro', p: suelta }, { t: .3, p: aprieta }, { t: .65, fase: '😮‍💨 Suelta sin dejar de sujetar', p: aprieta }, { t: 1, p: suelta }],
      apoyo: APOYO_CAMILLA, cam: CAM_CAMILLA, props: [CAMILLA, { tipo: 'aro', entre: ['manoD', 'manoI'], off: [0, 0, 0] }],
      musculos: [['pectoral', 'Pectoral'], ['deltoides', 'Deltoides anterior']],
    }
  },
}

MOVIMIENTOS_MAS.push(sentadillaCamilla, pasoLateral, rodillaSentado, caderaSentado, aroManos)

// ════════════════════════════════════════════════════════════════════════════
// TANDA 2 DE LOS VÍDEOS DEL DRIVE: fitball, taco, goma y deslizador en el suelo,
// balón y rueda en la pared, de rodillas.
// ════════════════════════════════════════════════════════════════════════════
const SUPINO: Pose = { raiz: [-90, 0, 0] }
const BRAZOS_SUELO: Pose = sim('brazo', [0, 0, 18])
/** Sentado en el suelo con las piernas estiradas, manos apoyadas detrás. */
const SENTADO_SUELO: Pose = une({ raiz: [-12, 0, 0], lumbar: [6, 0, 0], pecho: [6, 0, 0] }, sim('muslo', [-80, 0, 4]), sim('brazo', [28, 0, 14]))

// ── FITBALL Y TACO TUMBADO BOCA ARRIBA ───────────────────────────────────────
// Vídeos «Flexo-extensión de rodilla con pies sobre fitball», «… con extensión de
// cadera», «Extensión de cadera con pies sobre el fitball», «Flexión de cadera con pies
// sobre fitball» y «Extensión de cadera unilateral con talón sobre taco ISO».
const fitballSupino: Movimiento = {
  id: 'fitball_supino', nombre: 'Tumbado con fitball o taco',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['flexo_rodilla', 'Flexo-extensión de rodillas (cadera en el suelo)'], ['curl', 'Flexo-extensión con la cadera arriba'], ['puente', 'Puente con los pies en el fitball'], ['elevar_pierna', 'Elevar una pierna estirada'], ['taco_iso', 'Puente a una pierna, talón en taco (isométrico)']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'flexo_rodilla'
    const recto = une(SUPINO, BRAZOS_SUELO, sim('muslo', [-20, 0, 2]))
    const doblado = une(SUPINO, BRAZOS_SUELO, sim('muslo', [-62, 0, 4]), sim('pierna', [82, 0, 0]), sim('pie', [-10, 0, 0]))
    const bola: Prop = { tipo: 'fitball', entre: ['pieD', 'pieI'], off: [0, -12, 3] }
    let claves: Clave[], apoyo: Apoyo, props: Prop[] = [bola], mus: [string, string][]
    if (tipo === 'flexo_rodilla') {
      claves = rep(recto, doblado, '⬅️ Lleva el balón hacia ti doblando las rodillas', '➡️ Estira despacio')
      apoyo = { a: ['cadera'], aY: 8 }; mus = [['isquios', 'Isquiotibiales'], ['core', 'Core']]
    } else if (tipo === 'curl' || tipo === 'puente') {
      const arriba = une(SUPINO, BRAZOS_SUELO, sim('muslo', [0, 0, 2]))
      const abajo = tipo === 'curl' ? une(SUPINO, BRAZOS_SUELO, sim('muslo', [-48, 0, 4]), sim('pierna', [96, 0, 0]), sim('pie', [-10, 0, 0])) : une(recto, sim('muslo', [-34, 0, 2]))
      claves = rep(abajo, arriba, tipo === 'curl' ? '⬆️ Sube la cadera estirando las piernas' : '⬆️ Sube la cadera', '⬇️ Baja despacio')
      apoyo = { a: ['brazoD', 'brazoI'], aY: 4, b: ['pieD', 'pieI'], bY: 22 }; mus = [['isquios', 'Isquiotibiales'], ['gluteo', 'Glúteo mayor'], ['core', 'Core']]
    } else if (tipo === 'elevar_pierna') {
      claves = rep(recto, une(recto, { musloI: [-88, 0, -2] }), '⬆️ Sube la pierna estirada', '⬇️ Bájala sin tocar el balón')
      apoyo = { a: ['cadera'], aY: 8 }; props = [{ tipo: 'fitball', en: 'pieD', off: [0, -12, 3] }]; mus = [['cuadriceps', 'Psoas y recto femoral'], ['core', 'Core']]
    } else {
      const iso = une(SUPINO, BRAZOS_SUELO, { musloD: [-26, 0, 3], piernaD: [56, 0, 0], pieD: [-30, 0, 0], musloI: [-26, 0, -3] })
      claves = aguanta(iso, '⏸️ Cadera arriba, empuja con el talón')
      apoyo = { a: ['brazoD', 'brazoI'], aY: 4, b: ['pieD'], bY: 9 }; props = [{ tipo: 'taco', bajo: 'pieD', clave: 0, hueco: 3 }]
      mus = [['isquios', 'Isquiotibiales'], ['gluteo', 'Glúteo mayor']]
    }
    return { dur: tipo === 'taco_iso' ? 4 : 3.4, claves: conLado(claves, p), apoyo: { ...apoyo, a: conLadoH(apoyo.a, p), b: apoyo.b ? conLadoH(apoyo.b, p) : undefined },
      suelo: true, cam: { alto: 22, dist: 220, y: 14 }, props: conLadoProps(props, p), musculos: mus }
  },
}

// ── SENTADO EN EL SUELO, PIERNAS ESTIRADAS ───────────────────────────────────
// Vídeos «Flexo-extensión de rodilla con goma», «… con pie sobre deslizador» e
// «Hiperextensión de rodilla con pie sobre taco».
const sentadoSuelo: Movimiento = {
  id: 'sentado_suelo', nombre: 'Rodilla sentado en el suelo',
  params: [{ id: 'tipo', nombre: 'Tipo', opciones: [['goma', 'Flexo-extensión con goma en el pie'], ['deslizador', 'Deslizar el talón hacia ti'], ['taco', 'Talón en taco, apretar la rodilla abajo']] }, LADO],
  crear(p) {
    const tipo = p.tipo || 'goma'
    const base = une(SENTADO_SUELO, { musloI: [-80, 0, -4] })
    let claves: Clave[], props: Prop[] = [], mus: [string, string][]
    if (tipo === 'goma') {
      const manos = une(sim('brazo', [-40, 0, 8]), sim('antebrazo', [-80, 0, 0]))
      claves = rep(une(base, manos, { musloD: [-80, 0, 4] }), une(base, manos, { musloD: [-122, 0, 4], piernaD: [96, 0, 0] }), '⬅️ Dobla la rodilla tirando de la goma', '➡️ Estira empujando la goma')
      props = [{ tipo: 'banda', entre: ['manoD', 'pieD'], off: [0, 0, 0] }]; mus = [['cuadriceps', 'Cuádriceps'], ['isquios', 'Isquiotibiales']]
    } else if (tipo === 'deslizador') {
      claves = rep(une(base, { musloD: [-80, 0, 4] }), une(base, { musloD: [-128, 0, 4], piernaD: [110, 0, 0], pieD: [-12, 0, 0] }), '⬅️ Desliza el talón hacia el glúteo', '➡️ Estira despacio')
      props = [{ tipo: 'deslizador', en: 'pieD', off: [0, -2, -3], rot: [90, 0, 0] }]; mus = [['isquios', 'Isquiotibiales'], ['cuadriceps', 'Cuádriceps']]
    } else {
      const iso = une(base, { musloD: [-84, 0, 4], piernaD: [-4, 0, 0], pieD: [-14, 0, 0] })
      claves = aguanta(iso, '⏸️ Aprieta la rodilla hacia el suelo')
      props = [{ tipo: 'taco', bajo: 'pieD', clave: 0, hueco: 3 }]; mus = [['cuadriceps', 'Cuádriceps']]
    }
    return { dur: 3.2, claves: conLado(claves, p), apoyo: { a: ['cadera'], aY: 7 }, suelo: true, cam: { alto: 16, dist: 220, y: 16 }, props: conLadoProps(props, p), musculos: mus }
  },
}

// ── GOMA TUMBADO, PIERNA ARRIBA ──────────────────────────────────────────────
// Vídeo «Flexo-extensión de rodilla con goma supino».
const supinoGoma: Movimiento = {
  id: 'supino_goma', nombre: 'Rodilla tumbado con goma',
  params: [LADO],
  crear(p) {
    const manos = une(sim('brazo', [-70, 0, 6]), sim('antebrazo', [-50, 0, 0]))
    const estirada = une(SUPINO, manos, { musloD: [-84, 0, 2], piernaD: [2, 0, 0] })
    const doblada = une(SUPINO, manos, { musloD: [-96, 0, 2], piernaD: [90, 0, 0] })
    return {
      dur: 3.2, claves: conLado(rep(doblada, estirada, '⬆️ Estira la rodilla contra la goma', '⬇️ Dobla despacio'), p),
      apoyo: { a: ['cadera'], aY: 8 }, suelo: true, cam: { alto: 18, dist: 220, y: 16 },
      props: conLadoProps([{ tipo: 'banda', entre: ['manoD', 'pieD'] }], p), musculos: [['cuadriceps', 'Cuádriceps'], ['isquios', 'Isquiotibiales']],
    }
  },
}

// ── EXTENSIÓN DE RODILLA CON FITBALL EN LA PARED ─────────────────────────────
// Vídeo «Extensión de rodilla con fitball»: de pie, el fitball entre la parte de atrás
// de la rodilla y la pared; se estira la rodilla aplastando el balón.
const rodillaFitballPared: Movimiento = {
  id: 'rodilla_fitball_pared', nombre: 'Extensión de rodilla con fitball en la pared',
  params: [LADO],
  crear(p) {
    const manos = une(sim('brazo', [14, 0, 34]), sim('antebrazo', [-104, 0, -30]))
    const doblada = une(manos, { musloD: [-14, 0, 3], piernaD: [24, 0, 0], pieD: [-10, 0, 0] })
    const estirada = une(manos, { musloD: [-2, 0, 3], piernaD: [0, 0, 0] })
    return {
      dur: 3, claves: conLado(rep(doblada, estirada, '⬅️ Estira la rodilla aplastando el balón', '➡️ Suelta despacio', .15), p),
      apoyo: { a: conLadoH(['pieI'], p) }, cam: CAM_PIE,
      props: conLadoProps([{ tipo: 'fitball', bajo: 'piernaD', clave: 0, hueco: 0, off: [0, 0, -15] }, { tipo: 'pared', bajo: 'pieD', clave: 0, off: [0, 0, -29] }], p),
      musculos: [['cuadriceps', 'Cuádriceps (vasto interno)']],
    }
  },
}

// ── DE RODILLAS: FLEXIÓN COMPLETA ────────────────────────────────────────────
// Vídeo «Flexión completa de rodillas sobre rodillas»: de rodillas erguido, se sienta
// hacia los talones y vuelve a subir.
const arrodillado: Movimiento = {
  id: 'arrodillado', nombre: 'Flexión de rodillas de rodillas',
  params: [],
  crear() {
    const alto = une(sim('muslo', [0, 0, 4]), sim('pierna', [92, 0, 0]), sim('pie', [60, 0, 0]), sim('brazo', [-10, 0, 8]))
    const sentado = une({ raiz: [24, 0, 0], cabeza: [-16, 0, 0] }, sim('muslo', [-104, 0, 6]), sim('pierna', [164, 0, 0]), sim('pie', [60, 0, 0]), sim('brazo', [-30, 0, 8]))
    return {
      dur: 3.6, claves: rep(alto, sentado, '⬇️ Siéntate hacia los talones', '⬆️ Sube hasta quedar de rodillas', .12),
      apoyo: { a: ['piernaD', 'piernaI'], aY: 3 }, suelo: true, cam: { alto: 10, dist: 230, y: 26 },
      musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo']],
    }
  },
}

// ── BALÓN O RUEDA EN LA PARED ────────────────────────────────────────────────
// Vídeos «Retracción escapular con abducción / con rotación externa de hombro con balón
// en pared» (espalda a la pared), «Flexión de hombro con protección escapular con balón»
// y «Flexión de hombro con rueda» (de cara a la pared).
const balonPared: Movimiento = {
  id: 'balon_pared', nombre: 'Balón o rueda en la pared',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['abduccion', 'Retracción con brazos en cruz (espalda a la pared)'], ['rotacion_externa', 'Retracción con brazos a 90/90 (espalda a la pared)'], ['flexion', 'Subir el brazo por la pared (de cara)']] },
    { id: 'objeto', nombre: 'Objeto', opciones: [['balon', 'Balón'], ['rueda', 'Rueda']] },
    LADO,
  ],
  crear(p) {
    const tipo = p.tipo || 'abduccion'
    let claves: Clave[], props: Prop[], mus: [string, string][] = [['trapecio', 'Trapecio medio e inferior'], ['deltoides', 'Deltoides']]
    if (tipo === 'flexion') {
      const otro: Pose = { brazoI: [0, 0, -8] }
      claves = rep(une(otro, { brazoD: [-84, 0, 4], antebrazoD: [-6, 0, 0] }), une(otro, { brazoD: [-164, 0, 4], antebrazoD: [-4, 0, 0] }), '⬆️ Sube rodando por la pared', '⬇️ Baja despacio', .12)
      props = [p.objeto === 'rueda' ? { tipo: 'aro', en: 'manoD', off: [0, -2, 4], rot: [0, 90, 0] } : { tipo: 'balon', en: 'manoD', off: [0, -3, 6] }, { tipo: 'pared', bajo: 'pieD', clave: 0, off: [-9, 0, 30], rot: [0, 180, 0] }]
    } else {
      const ab = tipo === 'abduccion'
      const brazos = (k: number): Pose => ab ? une(sim('brazo', [k, 0, 86]), sim('antebrazo', [-4, 0, 0])) : une(sim('brazo', [-90 + k, 0, 86]), sim('antebrazo', [-90, 0, 0]))
      claves = [{ t: 0, fase: '⬅️ Empuja los balones contra la pared juntando escápulas', p: brazos(0) }, { t: .35, p: brazos(8) }, { t: .65, fase: '😮‍💨 Suelta sin bajar los brazos', p: brazos(8) }, { t: 1, p: brazos(0) }]
      props = [{ tipo: 'balon', en: 'manoD', off: [0, -3, -6] }, { tipo: 'balon', en: 'manoI', off: [0, -3, -6] }, { tipo: 'pared', bajo: 'pecho', clave: 0, off: [0, 0, -12] }]
    }
    return {
      dur: 3.4, claves: conLado(claves, p), apoyo: DOS_PIES, cam: { ...CAM_PIE, y: 52 }, props: conLadoProps(props, p), musculos: mus,
    }
  },
}

MOVIMIENTOS_MAS.push(fitballSupino, sentadoSuelo, supinoGoma, rodillaFitballPared, arrodillado, balonPared)

// ════════════════════════════════════════════════════════════════════════════
// CARPETA «CADERA» DEL DRIVE: flexión de cadera tumbado, psoas en caballero,
// rotaciones tumbado y a cuatro patas.
// ════════════════════════════════════════════════════════════════════════════
/** Tumbado boca arriba, rodillas dobladas y pies apoyados (espalda plana). */
const SUPINO_PIES: Pose = une({ raiz: [-90, 0, 0] }, sim('muslo', [-30, 0, 6]), sim('pierna', [130, 0, 0]), sim('pie', [-10, 0, 0]), sim('brazo', [0, 0, 18]))
/** Tumbado boca arriba, cadera y rodillas a 90° (piernas en el aire). */
const SUPINO_90: Pose = une({ raiz: [-90, 0, 0] }, sim('muslo', [-90, 0, 4]), sim('pierna', [90, 0, 0]), sim('brazo', [0, 0, 18]))

// ── FLEXIÓN DE CADERA TUMBADO ────────────────────────────────────────────────
// Vídeos «Flexión de cadera supino», «… con miniband» y «Flexión de cadera + puente
// de glúteo»: boca arriba con los pies apoyados, una rodilla sube al pecho y baja.
const flexionCaderaSupino: Movimiento = {
  id: 'flexion_cadera_supino', nombre: 'Flexión de cadera tumbado',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['alterna', 'Alternando piernas'], ['puente', 'Con puente (cadera arriba)']] },
    { id: 'banda', nombre: 'Miniband en los pies', opciones: [['no', 'No'], ['si', 'Sí']] },
  ],
  crear(p) {
    const puente = p.tipo === 'puente'
    const sube = (s: 'D' | 'I'): Pose => ({ ['muslo' + s]: [-92, 0, s === 'D' ? 6 : -6], ['pierna' + s]: [96, 0, 0] })
    const base = puente ? une(SUPINO_PIES, sim('muslo', [-12, 0, 6]), sim('pierna', [100, 0, 0]), sim('pie', [2, 0, 0])) : SUPINO_PIES
    const claves = alterna(base, sube('D'), sube('I'), puente ? '⬆️ Cadera arriba y sube una rodilla' : '⬆️ Sube una rodilla al pecho', '⬆️ Ahora la otra')
    return {
      dur: 3.6, claves, suelo: true, cam: { alto: 22, dist: 220, y: 12 },
      apoyo: puente ? { a: ['brazoD', 'brazoI'], aY: 4, b: ['pieD', 'pieI'], bY: 4 } : { a: ['cadera'], aY: 9 },
      props: p.banda === 'si' ? [{ tipo: 'banda', entre: ['pieD', 'pieI'], off: [0, 2, 0] }] : [],
      musculos: puente ? [['gluteo', 'Glúteo mayor'], ['cuadriceps', 'Psoas'], ['core', 'Core']] : [['cuadriceps', 'Psoas y recto femoral'], ['core', 'Core']],
    }
  },
}

// ── MOVILIDAD DE PSOAS EN CABALLERO ──────────────────────────────────────────
// Vídeo «Movilidad de psoas en posición de caballero»: rodilla de atrás en el suelo,
// se lleva la cadera adelante y atrás.
const caballeroPsoas: Movimiento = {
  id: 'caballero_psoas', nombre: 'Psoas en posición de caballero',
  params: [LADO],
  crear(p) {
    const manos = une(sim('brazo', [14, 0, 34]), sim('antebrazo', [-104, 0, -30]))
    const atras = une(manos, { musloI: [-88, 0, -4], piernaI: [90, 0, 0], pieI: [-2, 0, 0], musloD: [4, 0, 4], piernaD: [92, 0, 0], pieD: [60, 0, 0] })
    const delante = une(manos, { musloI: [-70, 0, -4], piernaI: [96, 0, 0], pieI: [-22, 0, 0], musloD: [24, 0, 4], piernaD: [88, 0, 0], pieD: [60, 0, 0] })
    return {
      dur: 3.6, claves: conLado(rep(atras, delante, '➡️ Lleva la cadera adelante sin arquear', '⬅️ Vuelve atrás', .15), p),
      apoyo: { a: conLadoH(['piernaD'], p), aY: 3 }, suelo: true, cam: { alto: 8, dist: 230, y: 30 },
      musculos: [['cuadriceps', 'Psoas y recto femoral'], ['gluteo', 'Glúteo']],
    }
  },
}

// ── ROTACIÓN DE CADERA TUMBADO (90/90) ───────────────────────────────────────
// Vídeos «Rotación interna/externa de cadera supino con pelota / goma / goma y pelota»:
// piernas en el aire a 90°, rodillas juntas (pelota) y los pies se abren o se cierran.
const rotacionCaderaSupino: Movimiento = {
  id: 'rotacion_cadera_supino', nombre: 'Rotación de cadera tumbado',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['interna', 'Interna (pies hacia fuera)'], ['externa', 'Externa (pies hacia dentro)']] },
    { id: 'objeto', nombre: 'Material', opciones: [['pelota', 'Pelota entre rodillas'], ['goma', 'Goma en los pies'], ['ambos', 'Goma y pelota']] },
  ],
  crear(p) {
    const int = (p.tipo || 'interna') === 'interna', obj = p.objeto || 'pelota'
    const gira = une(SUPINO_90, sim('muslo', [-90, int ? -32 : 22, 4]))
    const props: Prop[] = []
    if (obj !== 'goma') props.push({ tipo: 'pelota', entre: ['piernaD', 'piernaI'], off: [0, 1, 3] })
    if (obj !== 'pelota') props.push({ tipo: 'banda', entre: ['pieD', 'pieI'], off: [0, 2, 0] })
    return {
      dur: 3, claves: rep(SUPINO_90, gira, int ? '↔️ Abre los pies, rodillas juntas' : '↔️ Junta los pies, rodillas quietas', '⬅️ Vuelve despacio', .12),
      apoyo: { a: ['cadera'], aY: 9 }, suelo: true, cam: { alto: 30, dist: 220, y: 18 }, props,
      musculos: [['gluteo', 'Rotadores de cadera'], ['aductores', 'Aductores']],
    }
  },
}

// ── ROTACIÓN EXTERNA A CUATRO PATAS ──────────────────────────────────────────
// Vídeo «Rotación externa en cuadrúpeda con balón»: a cuatro patas, la rodilla queda
// en el suelo y el pie se lleva hacia dentro (rotación externa) y vuelve.
const rotacionCuadrupedia: Movimiento = {
  id: 'rotacion_cuadrupedia', nombre: 'Rotación de cadera a cuatro patas',
  params: [LADO],
  crear(p) {
    const gira = une(CUATRO, { musloD: [-90, 30, 0], pieD: [80, 0, 0] })
    return {
      dur: 3, claves: conLado(rep(CUATRO, gira, '↪️ Lleva el pie hacia dentro sin mover la rodilla', '⬅️ Vuelve despacio', .12), p),
      apoyo: { a: ['piernaD', 'piernaI'], aY: 2.6, b: ['manoD', 'manoI'], bY: 2.2 }, suelo: true, cam: { alto: 22, dist: 210, y: 16 },
      props: conLadoProps([{ tipo: 'balon', en: 'pieD', off: [0, 0, 6] }], p),
      musculos: [['gluteo', 'Rotadores de cadera'], ['core', 'Core']],
    }
  },
}

MOVIMIENTOS_MAS.push(flexionCaderaSupino, caballeroPsoas, rotacionCaderaSupino, rotacionCuadrupedia)

// ════════════════════════════════════════════════════════════════════════════
// CARPETA «PIERNA» DEL DRIVE: roller bajo la rodilla, fitball sentado y goma
// anclada a la pared (boca abajo, sentado y boca arriba).
// ════════════════════════════════════════════════════════════════════════════

// ── EXTENSIÓN DE RODILLA CON ROLLER ──────────────────────────────────────────
// Vídeo «Extensión de rodilla sentado con roller»: sentado en el suelo, el roller bajo
// la rodilla; se estira la rodilla levantando el talón. La otra pierna, doblada.
const rollerRodilla: Movimiento = {
  id: 'roller_rodilla', nombre: 'Extensión de rodilla con roller',
  params: [LADO],
  crear(p) {
    const base = une(SENTADO_SUELO, { musloI: [-124, 0, -8], piernaI: [118, 0, 0], pieI: [-8, 0, 0] })
    const doblada = une(base, { musloD: [-66, 0, 4], piernaD: [34, 0, 0], pieD: [-6, 0, 0] })
    const estirada = une(base, { musloD: [-70, 0, 4], piernaD: [0, 0, 0], pieD: [-12, 0, 0] })
    return {
      dur: 3, claves: conLado(rep(doblada, estirada, '⬆️ Estira la rodilla levantando el talón', '⬇️ Baja despacio', .15), p),
      apoyo: { a: ['cadera'], aY: 7 }, suelo: true, cam: { alto: 14, dist: 220, y: 16 },
      props: conLadoProps([{ tipo: 'roller', bajo: 'piernaD', clave: 0, hueco: 5 }], p),
      musculos: [['cuadriceps', 'Cuádriceps (vasto interno)']],
    }
  },
}

// ── EXTENSIÓN DE RODILLA SENTADO EN FITBALL ──────────────────────────────────
// Vídeo «Extensión unilateral de cuádriceps en fitball con goma».
const fitballSentado: Movimiento = {
  id: 'fitball_sentado', nombre: 'Extensión de rodilla sentado en fitball',
  params: [{ id: 'goma', nombre: 'Goma en los tobillos', opciones: [['si', 'Sí'], ['no', 'No']] }, LADO],
  crear(p) {
    const manos = une(sim('brazo', [-20, 0, 12]), sim('antebrazo', [-30, 0, 0]))
    const base = une(manos, sim('muslo', [-62, 0, 10]), sim('pierna', [62, 0, 0]))
    const estira = une(base, { piernaD: [4, 0, 0], pieD: [-8, 0, 0] })
    const props: Prop[] = [{ tipo: 'fitball', bajo: 'cadera', clave: 0, hueco: 19, off: [0, 0, -4] }]
    if (p.goma !== 'no') props.push({ tipo: 'banda', entre: ['pieD', 'pieI'], off: [0, 2, 0] })
    return {
      dur: 3, claves: conLado(rep(base, estira, '⬆️ Estira la rodilla sin mover el balón', '⬇️ Baja despacio', .12), p),
      apoyo: PIES_SENTADO, cam: { ...CAM_CAMILLA, y: 34 }, props: conLadoProps(props, p),
      musculos: [['cuadriceps', 'Cuádriceps'], ['core', 'Core (equilibrio)']],
    }
  },
}

// ── FLEXIÓN DE RODILLA CON GOMA ANCLADA EN LA PARED ──────────────────────────
// Vídeos «Flexión de rodilla prono / sentado / supino con goma en pared»: la goma
// sale de la pared al tobillo y se dobla la rodilla tirando de ella.
const gomaPared: Movimiento = {
  id: 'goma_pared', nombre: 'Flexión de rodilla con goma en la pared',
  params: [{ id: 'posicion', nombre: 'Posición', opciones: [['prono', 'Boca abajo'], ['sentado', 'Sentado en el suelo'], ['supino', 'Boca arriba']] }, LADO],
  crear(p) {
    const pos = p.posicion || 'prono'
    let ini: Pose, fin: Pose, cam = { alto: 18, dist: 220, y: 14 }
    if (pos === 'prono') {
      const base = une({ raiz: [90, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [-150, 0, 30]), sim('antebrazo', [-110, 0, 0]), sim('pie', [50, 0, 0]))
      ini = base; fin = une(base, { piernaD: [110, 0, 0], pieD: [20, 0, 0] })
    } else if (pos === 'sentado') {
      const base = une(SENTADO_SUELO, { musloI: [-80, 0, -4] })
      ini = une(base, { musloD: [-80, 0, 4] }); fin = une(base, { musloD: [-124, 0, 4], piernaD: [104, 0, 0], pieD: [-10, 0, 0] })
    } else {
      const base = une({ raiz: [-90, 0, 0] }, sim('brazo', [0, 0, 18]), { musloI: [0, 0, -3] })
      ini = une(base, { musloD: [0, 0, 3] }); fin = une(base, { musloD: [-56, 0, 3], piernaD: [104, 0, 0], pieD: [-10, 0, 0] })
    }
    return {
      dur: 3, claves: conLado(rep(ini, fin, '⬅️ Dobla la rodilla tirando de la goma', '➡️ Estira despacio', .1), p),
      apoyo: { a: ['cadera'], aY: pos === 'sentado' ? 7 : 8 }, suelo: true, cam,
      props: conLadoProps([{ tipo: 'pared', bajo: 'pieD', clave: 0, off: [0, 0, pos === 'prono' ? -30 : 30], rot: [0, pos === 'prono' ? 0 : 180, 0] }], p),
      musculos: [['isquios', 'Isquiotibiales']],
    }
  },
}

MOVIMIENTOS_MAS.push(rollerRodilla, fitballSentado, gomaPared)

// ════════════════════════════════════════════════════════════════════════════
// CARPETA «BRAZO» DEL DRIVE: curl araña y Scott, patada de tríceps.
// ════════════════════════════════════════════════════════════════════════════

// ── CURL ARAÑA / SCOTT ───────────────────────────────────────────────────────
// Vídeos «Biceps araña alterno / unilateral» (pecho sobre el banco inclinado, brazos
// colgando) y «Biceps Scot alterno con goma» (brazos apoyados delante en el banco).
const curlBanco: Movimiento = {
  id: 'curl_banco', nombre: 'Curl araña o Scott',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: [['arana', 'Araña (brazos colgando)'], ['scott', 'Scott (brazos apoyados)']] },
    { id: 'brazos', nombre: 'Brazos', opciones: [['alterno', 'Alternos'], ['dos', 'Los dos'], ['una', 'A una mano']] },
    { id: 'carga', nombre: 'Carga', opciones: [['mancuernas', 'Mancuernas'], ['goma', 'Goma']] },
    LADO,
  ],
  crear(p) {
    const scott = p.tipo === 'scott', inc = 52, brazos = p.brazos || 'alterno'
    // SCOTT: sentado en el banco Scott, los brazos sobre el atril (antes salía de pie, sin banco).
    // ARAÑA: de pie, inclinado con el pecho apoyado en un banco inclinado y los brazos colgando.
    const base = scott ? une(sim('muslo', [-88, 0, 9]), sim('pierna', [84, 0, 0]), { raiz: [10, 0, 0] }) : inclinado(inc)
    const brazo0 = scott ? -58 : -inc + 2
    const ab = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [brazo0, 0, s === 'D' ? 8 : -8], ['antebrazo' + s]: [-8, 0, 0] })
    const ar = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [brazo0, 0, s === 'D' ? 8 : -8], ['antebrazo' + s]: [-128, 0, 0] })
    let claves: Clave[]
    if (brazos === 'alterno') claves = alterna(une(base, ab('D'), ab('I')), ar('D'), ar('I'), '⬆️ Sube un brazo sin mover el codo', '⬆️ Ahora el otro')
    else claves = rep(une(base, ab('D'), brazos === 'una' ? ab('I') : ab('I')), une(base, ar('D'), brazos === 'una' ? ab('I') : ar('I')), '⬆️ Sube sin mover el codo', '⬇️ Baja despacio')
    const props: Prop[] = p.carga === 'goma' ? [] : brazos === 'una' ? [{ tipo: 'mancuerna', en: 'manoD' }] : [...MANCUERNAS]
    props.unshift(scott ? { tipo: 'maquina', modelo: 'scott', bajo: 'cadera', clave: 0, hueco: 8 }
      : { tipo: 'maquina', modelo: 'romano45', bajo: 'pecho', clave: 0, hueco: 7, off: [0, 0, 2] })
    return {
      dur: brazos === 'alterno' ? 4.2 : 3, claves: conLado(claves, p), apoyo: scott ? PIES_SENTADO : DOS_PIES, cam: scott ? { alto: 10, dist: 250, y: 42 } : CAM_PIE, props: conLadoProps(props, p),
      musculos: [['biceps', 'Bíceps']],
    }
  },
}

// ── PATADA DE TRÍCEPS ────────────────────────────────────────────────────────
// Vídeos «Patada de tríceps con goma / alterno / unilateral (con mancuerna)»: inclinado,
// el brazo pegado al tronco y se estira el codo hacia atrás.
const patadaTriceps: Movimiento = {
  id: 'patada_triceps', nombre: 'Patada de tríceps',
  params: [
    { id: 'brazos', nombre: 'Brazos', opciones: [['dos', 'Los dos'], ['alterno', 'Alternos'], ['una', 'A una mano']] },
    { id: 'carga', nombre: 'Carga', opciones: [['mancuernas', 'Mancuernas'], ['goma', 'Goma']] },
    LADO,
  ],
  crear(p) {
    const inc = 50, base = inclinado(inc), brazos = p.brazos || 'dos'
    const dob = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [40, 0, s === 'D' ? 6 : -6], ['antebrazo' + s]: [-96, 0, 0] })
    const est = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [46, 0, s === 'D' ? 6 : -6], ['antebrazo' + s]: [-4, 0, 0] })
    const apoya: Pose = { brazoI: [-inc + 6, 0, -4], antebrazoI: [-20, 0, 0] }
    let claves: Clave[]
    if (brazos === 'alterno') claves = alterna(une(base, dob('D'), dob('I')), est('D'), est('I'), '⬅️ Estira un codo hacia atrás', '⬅️ Ahora el otro')
    else if (brazos === 'una') claves = rep(une(base, dob('D'), apoya), une(base, est('D'), apoya), '⬅️ Estira el codo sin moverlo', '➡️ Vuelve despacio a 90°')
    else claves = rep(une(base, dob('D'), dob('I')), une(base, est('D'), est('I')), '⬅️ Estira los codos sin moverlos', '➡️ Vuelve despacio a 90°')
    const props: Prop[] = p.carga === 'goma' ? [] : brazos === 'una' ? [{ tipo: 'mancuerna', en: 'manoD' }] : [...MANCUERNAS]
    return {
      dur: brazos === 'alterno' ? 4 : 3, claves: conLado(claves, p), apoyo: DOS_PIES, cam: CAM_PIE, props: conLadoProps(props, p),
      musculos: [['triceps', 'Tríceps']],
    }
  },
}

MOVIMIENTOS_MAS.push(curlBanco, patadaTriceps)

// ── DOMINADA (colgado de una barra) ──────────────────────────────────────────
// Las manos se quedan clavadas en la barra (apoyo en las manos) y es el cuerpo el
// que sube: así se ve como en la sala, no como un remo de pie.
const dominada: Movimiento = {
  id: 'dominada', nombre: 'Dominada',
  params: [{ id: 'agarre', nombre: 'Agarre', opciones: [['prono', 'Prono (palmas al frente)'], ['neutro', 'Neutro (palmas enfrentadas)']] }],
  crear(p) {
    const ancho = p.agarre === 'neutro' ? 8 : 16
    const piernas = une(sim('muslo', [-14, 0, 2]), sim('pierna', [38, 0, 0]), sim('pie', [14, 0, 0]))
    const abajo = une(piernas, sim('brazo', [-176, 0, ancho]), sim('antebrazo', [0, 0, 0]), { cabeza: [-6, 0, 0] })
    const arriba = une(piernas, sim('brazo', [-34, 0, ancho + 18]), sim('antebrazo', [-138, 0, 0]), { pecho: [-8, 0, 0], cabeza: [-14, 0, 0] })
    return {
      dur: 3.4, claves: rep(abajo, arriba, '⬆️ Tira hasta pasar la barbilla', '⬇️ Baja despacio hasta estirar', .12),
      apoyo: { a: ['manoD', 'manoI'], aY: 196 }, cam: { alto: 6, dist: 290, y: 150 },
      props: [{ tipo: 'baston', entre: ['manoD', 'manoI'], off: [0, 3, 0] }],
      musculos: [['dorsal', 'Dorsal'], ['biceps', 'Bíceps'], ['trapecio', 'Trapecio y romboides'], ['core', 'Core']],
    }
  },
}

// ── CUERDAS DE COMBATE (battle ropes) ────────────────────────────────────────
// Brazos que suben y bajan rápido con la cuerda en la mano, en semiflexión o en
// sentadilla; alternas (uno arriba, otro abajo) o las dos a la vez.
const cuerdas: Movimiento = {
  id: 'cuerdas', nombre: 'Cuerdas de combate',
  params: [
    { id: 'estilo', nombre: 'Ondas', opciones: [['alternas', 'Alternas'], ['dobles', 'Las dos a la vez']] },
    { id: 'postura', nombre: 'Postura', opciones: [['semi', 'Semiflexión'], ['sentadilla', 'En sentadilla']] },
  ],
  crear(p) {
    const sent = p.postura === 'sentadilla'
    const base: Pose = sent
      ? une({ raiz: [24, 0, 0], lumbar: [8, 0, 0], pecho: [4, 0, 0], cabeza: [-24, 0, 0] }, sim('muslo', [-104, 0, 14]), sim('pierna', [108, 0, 0]), sim('pie', [-18, 0, 0]))
      : une({ raiz: [16, 0, 0], lumbar: [4, 0, 0], cabeza: [-14, 0, 0] }, sim('muslo', [-46, 0, 10]), sim('pierna', [52, 0, 0]), sim('pie', [-8, 0, 0]))
    const inc = sent ? 36 : 20
    const alto = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [-82 - inc * .5, 0, (s === 'D' ? 1 : -1) * 10], ['antebrazo' + s]: [-38, 0, 0] })
    const bajo = (s: 'D' | 'I'): Pose => ({ ['brazo' + s]: [-28 - inc * .5, 0, (s === 'D' ? 1 : -1) * 10], ['antebrazo' + s]: [-22, 0, 0] })
    const claves: Clave[] = p.estilo === 'dobles'
      ? [{ t: 0, fase: '🌊 Sube y baja las dos a la vez, rápido', p: une(base, alto('D'), alto('I')) }, { t: .5, p: une(base, bajo('D'), bajo('I')) }, { t: 1, p: une(base, alto('D'), alto('I')) }]
      : [{ t: 0, fase: '🌊 Alterna los brazos, rápido y sin parar', p: une(base, alto('D'), bajo('I')) }, { t: .5, p: une(base, bajo('D'), alto('I')) }, { t: 1, p: une(base, alto('D'), bajo('I')) }]
    return {
      dur: .9, claves, apoyo: DOS_PIES, cam: { alto: 12, dist: 250, y: 50 },
      props: [{ tipo: 'cuerda', desde: 'manoD' }, { tipo: 'cuerda', desde: 'manoI' }],
      musculos: [['deltoides', 'Deltoides'], ['core', 'Core'], ['dorsal', 'Dorsal'], ['cuadriceps', 'Cuádriceps']],
    }
  },
}

MOVIMIENTOS_MAS.push(dominada, cuerdas)

// ── TORSO: POSICIONES DE BASE ────────────────────────────────────────────────
// De pie, sentado (silla o fitball) o de rodillas. El tronco gira o se inclina
// sobre ellas; las piernas no se mueven.
type BaseTorso = { pose: Pose, apoyo: Apoyo, props: Prop[], cam: { alto?: number, dist?: number, y?: number }, suelo?: boolean }
function baseTorso(pos: string): BaseTorso {
  if (pos === 'sentado') return { pose: SENTADO, apoyo: PIES_SENTADO, props: [SILLA], cam: { ...CAM_PIE, y: 38 } }
  if (pos === 'fitball') return { pose: SENTADO, apoyo: PIES_SENTADO, props: [{ tipo: 'fitball', bajo: 'cadera', clave: 0, hueco: 14 }], cam: { ...CAM_PIE, y: 38 } }
  if (pos === 'arrodillado') return {
    pose: une(sim('muslo', [0, 0, 6]), sim('pierna', [90, 0, 0]), sim('pie', [60, 0, 0])),
    apoyo: { a: ['piernaD', 'piernaI'], aY: 3 }, props: [], cam: { alto: 10, dist: 230, y: 32 }, suelo: true,
  }
  return { pose: une(sim('muslo', [-4, 0, 8]), sim('pierna', [6, 0, 0])), apoyo: DOS_PIES, props: [], cam: CAM_PIE }
}
const giro = (g: number): Pose => ({ lumbar: [0, g * .45, 0], pecho: [0, g * .55, 0], cabeza: [0, g * .2, 0] })
const inclinaLado = (g: number): Pose => ({ lumbar: [0, 0, g * .5], pecho: [0, 0, g * .5], cabeza: [0, 0, g * .2] })
const OPC_POS_TORSO: [string, string][] = [['de_pie', 'De pie'], ['sentado', 'Sentado en silla'], ['fitball', 'Sentado en fitball'], ['arrodillado', 'De rodillas']]

// ── ROTACIÓN DE TORSO ────────────────────────────────────────────────────────
// Vídeos de la carpeta Torso: con goma anclada a un lado (y empuje al final), con
// pica en los hombros, con disco o kettlebell delante. El tronco gira, la cadera no.
const rotacionTorso: Movimiento = {
  id: 'rotacion_torso', nombre: 'Rotación de torso',
  params: [
    { id: 'posicion', nombre: 'Posición', opciones: OPC_POS_TORSO },
    { id: 'material', nombre: 'Material', opciones: [['goma', 'Goma anclada a un lado'], ['pica', 'Pica en los hombros'], ['disco', 'Disco delante'], ['kettlebell', 'Kettlebell al pecho'], ['nada', 'Sin material']] },
    { id: 'empuje', nombre: 'Empuje al girar', opciones: [['no', 'No'], ['si', 'Sí, extiende los brazos']] },
    LADO,
  ],
  crear(p) {
    const b = baseTorso(p.posicion || 'de_pie'), mat = p.material || 'goma', empuje = p.empuje === 'si'
    const juntas = (codo: number): Pose => une(sim('brazo', [-80, 0, -24]), sim('antebrazo', [codo, 0, 0]))
    let brazos: Pose = juntas(-12), brazosFin: Pose = empuje ? juntas(-8) : juntas(-12), props: Prop[] = []
    if (mat === 'pica') {
      // Brazos cruzados sobre el pecho sujetando la pica, como en los vídeos.
      brazos = brazosFin = une(sim('brazo', [-28, 0, -16]), sim('antebrazo', [-100, 0, -62]))
      props = [{ tipo: 'baston', en: 'pecho', off: [0, 2, 12] }]
    }
    else if (mat === 'disco' || mat === 'kettlebell') {
      brazos = juntas(-100); brazosFin = empuje ? juntas(-12) : juntas(-100)
      props = [{ tipo: mat, entre: ['manoD', 'manoI'], off: mat === 'disco' ? [0, 0, 2] : [0, -2, 2] }]
    } else if (mat === 'goma') {
      if (empuje) brazos = juntas(-110)
      props = [{ tipo: 'goma', desde: 'manoD', hacia: [-140, 0, 10] }]
    } else if (mat === 'nada') brazos = brazosFin = une(sim('brazo', [-20, 0, -30]), sim('antebrazo', [-110, 0, -40]))
    const ini = une(b.pose, brazos, giro(-30)), fin = une(b.pose, brazosFin, giro(32))
    return {
      dur: 3.2, claves: conLado(rep(ini, fin, empuje ? '↪️ Gira el tronco y estira los brazos' : '↪️ Gira el tronco, la cadera quieta', '↩️ Vuelve despacio'), p),
      apoyo: b.apoyo, cam: b.cam, suelo: b.suelo, props: conLadoProps([...b.props, ...props], p),
      musculos: [['core', 'Oblicuos y core'], ['erectores', 'Erectores'], ['deltoides', 'Hombros']],
    }
  },
}

// ── FLEXIÓN LATERAL DE TORSO ─────────────────────────────────────────────────
const flexionLateral: Movimiento = {
  id: 'flexion_lateral', nombre: 'Flexión lateral de torso',
  params: [
    { id: 'posicion', nombre: 'Posición', opciones: OPC_POS_TORSO },
    { id: 'material', nombre: 'Material', opciones: [['kettlebell', 'Kettlebell en una mano'], ['mancuerna', 'Mancuerna en una mano'], ['pica', 'Pica en diagonal a la espalda'], ['nada', 'Sin material']] },
    LADO,
  ],
  crear(p) {
    const b = baseTorso(p.posicion || 'de_pie'), mat = p.material || 'kettlebell'
    let brazos: Pose, props: Prop[] = []
    if (mat === 'pica') {
      // Una mano arriba por encima de la cabeza, la otra abajo a la espalda: la pica en diagonal.
      brazos = { brazoI: [-10, 0, -160], antebrazoI: [0, 0, -10], brazoD: [20, 0, 22], antebrazoD: [-10, 0, 0] }
      props = [{ tipo: 'baston', entre: ['manoD', 'manoI'], off: [0, 0, -4] }]
    } else {
      // La carga cuelga en la mano del lado que baja; la otra, en la cadera.
      brazos = une({ brazoD: [0, 0, 6] }, { brazoI: [10, 0, -38], antebrazoI: [-60, 0, -60] })
      if (mat !== 'nada') props = [{ tipo: mat === 'mancuerna' ? 'mancuerna' : 'kettlebell', en: 'manoD' }]
    }
    const ini = une(b.pose, brazos, inclinaLado(-6)), fin = une(b.pose, brazos, inclinaLado(34))
    return {
      dur: 3.2, claves: conLado(rep(ini, fin, '↘️ Inclina el tronco de lado, sin girarlo', '↗️ Sube despacio'), p),
      apoyo: b.apoyo, cam: { ...b.cam, alto: 4 }, suelo: b.suelo, props: conLadoProps([...b.props, ...props], p),
      musculos: [['core', 'Oblicuos y cuadrado lumbar'], ['erectores', 'Erectores']],
    }
  },
}

MOVIMIENTOS_MAS.push(rotacionTorso, flexionLateral)

// ════════════════════════════════════════════════════════════════════════════
// FUNCIONALES, ESTIRAMIENTOS Y CERVICAL (ejercicios sin foto de la biblioteca).
// Solo los que el muñeco representa bien; el resto sigue sin animación.
// ════════════════════════════════════════════════════════════════════════════

// ── SEDESTACIÓN AL BORDE DE LA CAMILLA ───────────────────────────────────────
// Control de tronco sentado: erguido, pequeños balanceos a los lados y vuelta al
// centro. Con las manos en la camilla o sin apoyo (brazos cruzados), que es más difícil.
const sedestacionCamilla: Movimiento = {
  id: 'sedestacion_camilla', nombre: 'Sentado al borde de la camilla',
  params: [{ id: 'manos', nombre: 'Manos', opciones: [['apoyo', 'Apoyadas en la camilla'], ['sin', 'Sin apoyo (brazos cruzados)']] }],
  crear(p) {
    const manos = p.manos === 'sin' ? une(sim('brazo', [-30, 0, 20]), sim('antebrazo', [-110, 0, -70])) : MANOS_CAMILLA
    const base = une(EN_CAMILLA, manos)
    const lado = (g: number): Pose => une(base, { raiz: [0, 0, g * .4], lumbar: [0, 0, g * .4], pecho: [0, 0, g * .2] })
    const claves: Clave[] = [
      { t: 0, fase: '⚖️ Siéntate erguido, pies en el suelo', p: lado(0) },
      { t: .25, fase: '↔️ Lleva el peso a un lado sin caerte', p: lado(8) },
      { t: .5, p: lado(0) }, { t: .75, p: lado(-8) }, { t: 1, fase: '⚖️ Vuelve al centro', p: lado(0) },
    ]
    return {
      dur: 5, claves, apoyo: APOYO_CAMILLA, cam: CAM_CAMILLA, props: [CAMILLA],
      musculos: [['core', 'Abdomen y oblicuos'], ['erectores', 'Erectores']],
    }
  },
}

// ── ALCANCE FUNCIONAL SENTADO ────────────────────────────────────────────────
// Sentado en la camilla, estira un brazo hacia delante, cruzando la línea media, hacia
// el lado o hasta el suelo, y vuelve a sentarse erguido.
const alcanceSentado: Movimiento = {
  id: 'alcance_sentado', nombre: 'Alcance funcional sentado',
  params: [
    { id: 'hacia', nombre: 'Hacia dónde', opciones: [['delante', 'Hacia delante'], ['cruzando', 'Cruzando la línea media'], ['lado', 'Hacia el lado'], ['suelo', 'Hasta el suelo']] },
    LADO,
  ],
  crear(p) {
    const h = p.hacia || 'delante'
    const ini = une(EN_CAMILLA, MANOS_CAMILLA)
    const otraMano: Pose = { brazoI: [6, 0, -16], antebrazoI: [-10, 0, 0] }
    const fin = h === 'cruzando' ? une(ini, otraMano, { lumbar: [10, -12, 0], pecho: [8, -14, 0], brazoD: [-84, 0, -34], antebrazoD: [-4, 0, 0] })
      : h === 'lado' ? une(ini, otraMano, { lumbar: [0, 0, 10], pecho: [0, 0, 10], brazoD: [-6, 0, 86], antebrazoD: [-4, 0, 0] })
      : h === 'suelo' ? une(ini, otraMano, { lumbar: [32, 0, 4], pecho: [30, 0, 4], cabeza: [-10, 0, 0], brazoD: [-72, 0, 12], antebrazoD: [-4, 0, 0] })
      : une(ini, otraMano, { lumbar: [14, 0, 0], pecho: [12, 0, 0], brazoD: [-92, 0, 8], antebrazoD: [-4, 0, 0] })
    return {
      dur: 3.6, claves: conLado(rep(ini, fin, '👉 Estira el brazo todo lo que puedas', '↩️ Vuelve a sentarte erguido', .15), p),
      apoyo: APOYO_CAMILLA, cam: CAM_CAMILLA, props: [CAMILLA],
      musculos: [['core', 'Abdomen y oblicuos'], ['deltoides', 'Hombro']],
    }
  },
}

// ── TRASLADO DE PESO DE PIE ──────────────────────────────────────────────────
// De pie, pies separados: lleva el peso a una pierna y luego a la otra, sin levantar
// los pies. La cadera se desplaza; el tronco sigue recto.
const trasladoPeso: Movimiento = {
  id: 'traslado_peso', nombre: 'Traslado de peso de pie',
  params: [],
  crear() {
    const manos = une(sim('brazo', [14, 0, 34]), sim('antebrazo', [-104, 0, -30]))
    const a = (g: number): Pose => une(manos, { musloD: [-2, 0, 10 + g], musloI: [-2, 0, -10 + g], pieD: [0, 0, -10 - g], pieI: [0, 0, 10 - g] })
    const claves: Clave[] = [
      { t: 0, fase: '⬅️ Lleva el peso a una pierna', p: a(0) }, { t: .25, p: a(-9) },
      { t: .5, fase: '➡️ Ahora a la otra', p: a(0) }, { t: .75, p: a(9) }, { t: 1, p: a(0) },
    ]
    return {
      dur: 4, claves, apoyo: DOS_PIES, cam: CAM_PIE,
      musculos: [['gluteo', 'Glúteo medio'], ['core', 'Core']],
    }
  },
}

// ── ESTIRAMIENTO DE GEMELO EN LA PARED ───────────────────────────────────────
// Manos en la pared, la pierna de atrás estirada con el talón en el suelo; la de
// delante flexionada. Se lleva la cadera hacia la pared.
const estiramientoGemelo: Movimiento = {
  id: 'estiramiento_gemelo', nombre: 'Estiramiento de gemelo en la pared',
  params: [LADO],
  crear(p) {
    const brazos = une(sim('brazo', [-76, 0, 10]), sim('antebrazo', [-24, 0, 0]))
    const ini = une(brazos, { raiz: [8, 0, 0], musloI: [-26, 0, -4], piernaI: [30, 0, 0], pieI: [-4, 0, 0], musloD: [22, 0, 4], piernaD: [0, 0, 0], pieD: [-20, 0, 0] })
    const fin = une(ini, { raiz: [12, 0, 0], musloI: [-32, 0, -4], piernaI: [40, 0, 0], pieI: [-8, 0, 0], musloD: [26, 0, 4], pieD: [-26, 0, 0] })
    return {
      dur: 5, claves: conLado(rep(ini, fin, '➡️ Lleva la cadera hacia la pared', '⏸️ Talón de atrás en el suelo; nota el gemelo', .3), p),
      apoyo: { a: conLadoH(['pieD', 'pieI'], p) }, cam: CAM_PIE,
      props: [{ tipo: 'pared', bajo: 'pieI', clave: 0, off: [0, 0, 40], rot: [0, 180, 0] }],
      musculos: [['gemelos', 'Gemelo y sóleo']],
    }
  },
}

// ── ESTIRAMIENTO DE HOMBRO (BRAZO CRUZADO) ───────────────────────────────────
// El brazo estirado cruza por delante del pecho; la otra mano lo acerca por el codo.
const estiramientoHombro: Movimiento = {
  id: 'estiramiento_hombro', nombre: 'Estiramiento de hombro con brazo cruzado',
  params: [LADO],
  crear(p) {
    const pose = (k: number): Pose => ({ brazoD: [-88, 0, -34 - k], antebrazoD: [-4, 0, 0], brazoI: [-56, 0, -14], antebrazoI: [-96, 0, 0] })
    return {
      dur: 5, claves: conLado(rep(pose(0), pose(10), '⬅️ Acerca el brazo al pecho', '⏸️ Nota la parte de atrás del hombro', .3), p),
      apoyo: DOS_PIES, cam: CAM_PIE,
      musculos: [['deltoides', 'Deltoides posterior'], ['trapecio', 'Romboides y trapecio']],
    }
  },
}

// ── ESTIRAMIENTO DE ABDUCTOR DE PIE ──────────────────────────────────────────
// La pierna que se estira cruza por detrás; la cadera se lleva hacia ese lado y el
// tronco se inclina al contrario.
const estiramientoAbductor: Movimiento = {
  id: 'estiramiento_abductor', nombre: 'Estiramiento de abductor de pie',
  params: [LADO],
  crear(p) {
    const pose = (k: number): Pose => une(sim('brazo', [0, 0, 8]),
      { brazoI: [0, 0, -150], musloD: [8, 0, -12 - k * .3], piernaD: [2, 0, 0], pieD: [-6, 0, 10], musloI: [-4, 0, -6 + k * .3], pieI: [0, 0, 6] },
      inclinaLado(-k))
    return {
      dur: 5, claves: conLado(rep(pose(4), pose(20), '↖️ Cadera hacia fuera, tronco hacia el otro lado', '⏸️ Nota el lado de la cadera', .3), p),
      apoyo: DOS_PIES, cam: CAM_PIE,
      musculos: [['gluteo', 'Glúteo medio y TFL']],
    }
  },
}

// ── CERVICAL ─────────────────────────────────────────────────────────────────
// Sentado y erguido: inclina la cabeza hacia un hombro y luego al otro, o la lleva
// hacia delante (barbilla al pecho) y hacia atrás. Despacio y sin dolor.
const cervical: Movimiento = {
  id: 'cervical', nombre: 'Movilidad cervical',
  params: [{ id: 'tipo', nombre: 'Tipo', opciones: [['lateral', 'Inclinación lateral'], ['flexoext', 'Flexión y extensión']] }],
  crear(p) {
    const base = une(SENTADO, sim('brazo', [-30, 0, 10]), sim('antebrazo', [-60, 0, 0]))
    const c = (x: number, z: number): Pose => une(base, { cuello: [x * .6, 0, z * .6], cabeza: [x * .4, 0, z * .4] })
    const lat = p.tipo !== 'flexoext'
    const claves: Clave[] = lat ? [
      { t: 0, fase: '↘️ Oreja hacia el hombro', p: c(0, 0) }, { t: .25, p: c(0, 34) },
      { t: .5, fase: '↙️ Ahora al otro lado', p: c(0, 0) }, { t: .75, p: c(0, -34) }, { t: 1, p: c(0, 0) },
    ] : [
      { t: 0, fase: '⬇️ Barbilla al pecho', p: c(0, 0) }, { t: .25, p: c(40, 0) },
      { t: .5, fase: '⬆️ Mira arriba sin forzar', p: c(0, 0) }, { t: .75, p: c(-36, 0) }, { t: 1, p: c(0, 0) },
    ]
    return {
      dur: 6, claves, apoyo: PIES_SENTADO, cam: { ...CAM_PIE, y: 52, dist: 170 }, props: [SILLA],
      musculos: [['trapecio', 'Trapecio superior y cervicales']],
    }
  },
}

MOVIMIENTOS_MAS.push(sedestacionCamilla, alcanceSentado, trasladoPeso, estiramientoGemelo, estiramientoHombro, estiramientoAbductor, cervical)

/** Los props también cambian de lado cuando el ejercicio se hace con el izquierdo. */
function conLadoProps(props: Prop[], p: Record<string, string>): Prop[] {
  if (ladoDe(p) === 'D') return props
  const h = (x?: string) => x && /[DI]$/.test(x) ? otro(x) : x
  return props.map(o => ({ ...o, en: h(o.en), bajo: h(o.bajo), entre: o.entre ? [h(o.entre[0])!, h(o.entre[1])!] : undefined, off: o.off ? [-o.off[0], o.off[1], o.off[2]] : undefined }))
}


// ── MÁQUINAS DE GIMNASIO ─────────────────────────────────────────────────────
// El armazón (motor.ts · hazMaquina) va fijo bajo la cadera; lo que se mueve (rodillo,
// asas) va con el cuerpo. Mismas posturas que el resto: sentado, tumbado…
const maquina: Movimiento = {
  id: 'maquina', nombre: 'Máquina de gimnasio',
  params: [
    { id: 'tipo', nombre: 'Máquina', opciones: [['extension', 'Extensión de cuádriceps'], ['curl_sentado', 'Curl femoral sentado'], ['curl_tumbado', 'Curl femoral tumbado'],
      ['press_pecho', 'Press de pecho'], ['contractor', 'Contractor de pecho'], ['pajaros', 'Contractor inverso (pájaros)'], ['remo', 'Remo sentado'], ['press_hombro', 'Press de hombro'],
      ['prensa', 'Prensa de piernas'], ['hack', 'Sentadilla hack'], ['talones_pie', 'Elevación de talones de pie'], ['abductora', 'Abducción de cadera'], ['aductora', 'Aducción de cadera'], ['talones_sentado', 'Elevación de talones sentado'], ['curl_biceps', 'Curl de bíceps'], ['triceps', 'Extensión de tríceps'], ['lateral', 'Elevación lateral'], ['fondos', 'Fondos de tríceps'], ['crunch', 'Crunch abdominal'], ['rotacion', 'Rotación de tronco'], ['prensa_h', 'Prensa horizontal'], ['talones_prensa', 'Talones en la prensa'], ['prensa_v', 'Prensa vertical'], ['lumbar', 'Extensión lumbar'], ['pullover', 'Pullover']] },
  ],
  crear(p) {
    const tipo = p.tipo || 'extension'
    const SENT: Pose = une(sim('muslo', [-88, 0, 9]), sim('pierna', [84, 0, 0]))
    const manosAgarre: Pose = une(sim('brazo', [-8, 0, 20]), sim('antebrazo', [-35, 0, 0]))   // agarrado a las asas del asiento
    let claves: Clave[], props: Prop[] = [], apoyo: Apoyo = PIES_SENTADO, musculos: [string, string][] = [], dur = 3, cam = { alto: 10, dist: 260, y: 42 }
    const asiento = (modelo: string, hueco = 8): Prop => ({ tipo: 'maquina', modelo, bajo: 'cadera', clave: 0, hueco })
    switch (tipo) {
      case 'extension': case 'curl_sentado': {
        const dobl = une(manosAgarre, sim('muslo', [-88, 0, 6]), sim('pierna', [86, 0, 0])), estir = une(manosAgarre, sim('muslo', [-88, 0, 6]), sim('pierna', [4, 0, 0]))
        claves = tipo === 'extension' ? rep(dobl, estir, '⬆️ Estira las rodillas', '⬇️ Baja despacio') : rep(estir, dobl, '⬇️ Dobla las rodillas hacia atrás', '⬆️ Vuelve despacio')
        apoyo = { a: ['cadera'], aY: 54 }
        props = [asiento(tipo === 'extension' ? 'extension' : 'curl_sentado'), { tipo: 'rodillo', entre: ['pieD', 'pieI'], off: [0, tipo === 'extension' ? 9 : 10, tipo === 'extension' ? 4 : -5] }]
        musculos = tipo === 'extension' ? [['cuadriceps', 'Cuádriceps']] : [['isquios', 'Isquiotibiales'], ['gemelo', 'Gemelo']]
        break
      }
      case 'curl_tumbado': {
        const base: Pose = une({ raiz: [90, 0, 0], cabeza: [-25, 0, 0] }, sim('brazo', [-150, 0, 20]), sim('antebrazo', [-60, 0, 0]))
        claves = rep(une(base, sim('pierna', [4, 0, 0])), une(base, sim('pierna', [110, 0, 0])), '⬆️ Lleva los talones hacia el glúteo', '⬇️ Baja despacio')
        apoyo = { a: ['cadera'], aY: 58 }; cam = { alto: 26, dist: 260, y: 50 }
        props = [asiento('tumbado', 9), { tipo: 'rodillo', entre: ['pieD', 'pieI'], off: [0, 9, -2] }]
        musculos = [['isquios', 'Isquiotibiales'], ['gemelo', 'Gemelo']]
        break
      }
      case 'abductora': case 'aductora': {
        const juntas = une(SENT, sim('brazo', [-8, 0, 20]), sim('antebrazo', [-35, 0, 0])), abiertas = une(juntas, sim('muslo', [-88, 0, 36]), sim('pierna', [84, 0, 0]))
        claves = tipo === 'abductora' ? rep(juntas, abiertas, '↔️ Abre las piernas', '⬅️ Cierra despacio') : rep(abiertas, juntas, '➡️ Cierra las piernas', '↔️ Abre despacio')
        props = [asiento('asiento')]
        musculos = tipo === 'abductora' ? [['gluteo', 'Glúteo medio']] : [['aductores', 'Aductores']]
        break
      }
      case 'prensa': {
        const brazosP: Pose = une(sim('brazo', [-10, 0, 22]), sim('antebrazo', [-20, 0, 0]))
        const arriba = une({ raiz: [-58, 0, 0] }, brazosP, sim('muslo', [-80, 0, 10]), sim('pierna', [6, 0, 0]), sim('pie', [-30, 0, 0]))
        const abajo = une({ raiz: [-58, 0, 0] }, brazosP, sim('muslo', [-128, 0, 14]), sim('pierna', [108, 0, 0]), sim('pie', [-10, 0, 0]))
        claves = rep(arriba, abajo, '⬇️ Baja la plataforma doblando las rodillas', '⬆️ Empuja sin bloquear las rodillas')
        apoyo = { a: ['cadera'], aY: 46 }; cam = { alto: 18, dist: 340, y: 55 }
        props = [asiento('prensa', 9), { tipo: 'plataforma', entre: ['pieD', 'pieI'], off: [0, 4, 6], rot: [-45, 0, 0] }]
        musculos = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor'], ['aductores', 'Aductores']]
        break
      }
      case 'hack': {
        const s0 = sentadilla.crear({ carga: 'ninguna' })
        claves = s0.claves.map(c => ({ ...c, p: une(c.p, sim('brazo', [-150, 0, 40]), sim('antebrazo', [-120, 0, 0])) }))
        apoyo = s0.apoyo!; cam = s0.cam as any
        props = [{ tipo: 'maquina', modelo: 'hack', bajo: 'pecho', clave: 0, hueco: -10 }]
        musculos = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor']]
        break
      }
      case 'talones_pie': {
        const t0 = talones.crear({ tipo: 'suelo' })
        claves = t0.claves.map(c => ({ ...c, p: une(c.p, sim('brazo', [-150, 0, 38]), sim('antebrazo', [-130, 0, 0])) }))
        apoyo = t0.apoyo!; cam = t0.cam as any
        props = [{ tipo: 'maquina', modelo: 'talones_pie', bajo: 'pecho', clave: 0, hueco: -14 }]
        musculos = [['gemelo', 'Gemelo y sóleo']]
        break
      }
      case 'talones_sentado': {
        const ab = une(SENT, sim('brazo', [-30, 0, 10]), sim('antebrazo', [-60, 0, 0]), sim('pie', [10, 0, 0])), ar = une(ab, sim('pie', [-28, 0, 0]))
        claves = rep(ab, ar, '⬆️ Sube los talones', '⬇️ Baja despacio'); props = [asiento('talones_sentado')]
        musculos = [['gemelo', 'Sóleo y gemelo']]
        break
      }
      default: {
        // De brazos, sentado con los pies en el suelo.
        const G: Record<string, [Pose, Pose, string, string, [string, string][]]> = {
          press_pecho: [{ brazoD: [-22, 0, 48], antebrazoD: [-105, 0, 0] }, { brazoD: [-90, 0, 8], antebrazoD: [-2, 0, 0] }, '⬆️ Empuja al frente', '⬇️ Vuelve despacio', [['pectoral', 'Pectoral'], ['triceps', 'Tríceps']]],
          contractor: [{ brazoD: [-10, 0, 88], antebrazoD: [-15, 0, 0] }, { brazoD: [-88, 0, 4], antebrazoD: [-15, 0, -6] }, '➡️ Junta los brazos por delante', '⬅️ Abre despacio', [['pectoral', 'Pectoral'], ['deltoides', 'Deltoides anterior']]],
          pajaros: [{ brazoD: [-88, 0, 4], antebrazoD: [-6, 0, 0] }, { brazoD: [-15, 0, 86], antebrazoD: [-6, 0, 0] }, '⬅️ Abre los brazos hacia atrás', '➡️ Vuelve despacio', [['deltoides', 'Deltoides posterior'], ['trapecio', 'Romboides']]],
          remo: [{ brazoD: [-80, 0, 8], antebrazoD: [-5, 0, 0] }, { brazoD: [20, 0, 14], antebrazoD: [-100, 0, 0] }, '⬅️ Tira con los codos hacia atrás', '➡️ Estira despacio', [['dorsal', 'Dorsal'], ['trapecio', 'Romboides'], ['biceps', 'Bíceps']]],
          press_hombro: [{ brazoD: [-18, 0, 84], antebrazoD: [0, 0, 96] }, { brazoD: [-6, 0, 168], antebrazoD: [0, 0, 8] }, '⬆️ Empuja hacia arriba', '⬇️ Baja despacio', [['deltoides', 'Deltoides'], ['triceps', 'Tríceps']]],
          curl_biceps: [{ brazoD: [-40, 0, 14], antebrazoD: [-8, 0, 0] }, { brazoD: [-40, 0, 14], antebrazoD: [-130, 0, 0] }, '⬆️ Dobla los codos', '⬇️ Baja despacio', [['biceps', 'Bíceps']]],
          triceps: [{ brazoD: [-40, 0, 14], antebrazoD: [-120, 0, 0] }, { brazoD: [-40, 0, 14], antebrazoD: [-6, 0, 0] }, '⬇️ Estira los codos', '⬆️ Vuelve despacio', [['triceps', 'Tríceps']]],
          pullover: [{ brazoD: [-165, 0, 12], antebrazoD: [-60, 0, 0] }, { brazoD: [-20, 0, 12], antebrazoD: [-60, 0, 0] }, '⬇️ Baja los brazos en arco', '⬆️ Vuelve despacio arriba', [['dorsal', 'Dorsal'], ['pectoral', 'Pectoral']]],
          lateral: [{ brazoD: [-6, 0, 12], antebrazoD: [-20, 0, 0] }, { brazoD: [-6, 0, 86], antebrazoD: [-20, 0, 0] }, '⬆️ Sube los brazos por los lados', '⬇️ Baja despacio', [['deltoides', 'Deltoides medio']]],
          fondos: [{ brazoD: [-30, 0, 16], antebrazoD: [-100, 0, 0] }, { brazoD: [8, 0, 14], antebrazoD: [-4, 0, 0] }, '⬇️ Empuja las asas hacia abajo', '⬆️ Vuelve despacio', [['triceps', 'Tríceps'], ['pectoral', 'Pectoral']]],
        }
        if (tipo === 'lumbar') {
          const cruz = une(sim('brazo', [-60, 0, 30]), sim('antebrazo', [-130, 0, 0]))
          claves = rep(une(SENT, cruz, { lumbar: [26, 0, 0], pecho: [20, 0, 0] }), une(SENT, cruz, { lumbar: [-10, 0, 0], pecho: [-6, 0, 0] }), '⬅️ Lleva la espalda atrás contra el respaldo', '➡️ Vuelve despacio')
          props = [asiento('asiento')]; musculos = [['erectores', 'Erectores'], ['gluteo', 'Glúteo']]
          break
        }
        if (tipo === 'prensa_v') {
          const base: Pose = une({ raiz: [-90, 0, 0] }, sim('brazo', [-10, 0, 20]))
          const arriba = une(base, sim('muslo', [-92, 0, 10]), sim('pierna', [4, 0, 0]), sim('pie', [-10, 0, 0])), abajo = une(base, sim('muslo', [-138, 0, 14]), sim('pierna', [104, 0, 0]), sim('pie', [0, 0, 0]))
          claves = rep(arriba, abajo, '⬇️ Baja la plataforma doblando las rodillas', '⬆️ Empuja hacia arriba'); apoyo = { a: ['cadera'], aY: 13 }; cam = { alto: 16, dist: 320, y: 60 }
          props = [asiento('prensa_v', 9), { tipo: 'plataforma', entre: ['pieD', 'pieI'], off: [0, 4, 0] }]; musculos = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor']]
          break
        }
        if (tipo === 'crunch' || tipo === 'rotacion') {
          const cruz = une(sim('brazo', [-60, 0, 30]), sim('antebrazo', [-130, 0, 0]))
          const a = une(SENT, cruz), b = tipo === 'crunch' ? une(SENT, cruz, { lumbar: [24, 0, 0], pecho: [22, 0, 0], cabeza: [12, 0, 0] }) : une(SENT, cruz, { lumbar: [0, 22, 0], pecho: [0, 22, 0] })
          claves = rep(a, b, tipo === 'crunch' ? '⬇️ Encoge el tronco hacia delante' : '↪️ Gira el tronco sin mover la cadera', '⬆️ Vuelve despacio')
          props = [asiento('asiento')]; musculos = tipo === 'crunch' ? [['core', 'Recto abdominal']] : [['core', 'Oblicuos']]
          break
        }
        if (tipo === 'prensa_h' || tipo === 'talones_prensa') {
          const brazosP: Pose = une(sim('brazo', [-10, 0, 22]), sim('antebrazo', [-20, 0, 0]))
          const h = tipo === 'prensa_h'
          const est = une({ raiz: [h ? -22 : -58, 0, 0] }, brazosP, sim('muslo', [h ? -66 : -80, 0, 10]), sim('pierna', [6, 0, 0]), sim('pie', [-20, 0, 0]))
          const otra = h ? une({ raiz: [-22, 0, 0] }, brazosP, sim('muslo', [-118, 0, 14]), sim('pierna', [110, 0, 0]), sim('pie', [-6, 0, 0])) : une(est, sim('pie', [-55, 0, 0]))
          claves = h ? rep(est, otra, '⬇️ Dobla las rodillas', '➡️ Empuja sin bloquear las rodillas') : rep(est, otra, '⬆️ Empuja con las puntas', '⬇️ Baja los talones despacio')
          apoyo = { a: ['cadera'], aY: 46 }; cam = { alto: 18, dist: 340, y: 55 }
          props = [asiento(h ? 'prensa_h' : 'prensa', 9), { tipo: 'plataforma', entre: ['pieD', 'pieI'], off: [0, 4, 6], rot: [h ? -80 : -45, 0, 0] }]
          musculos = h ? [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo mayor']] : [['gemelos', 'Gemelo y sóleo']]
          break
        }
        const [ini, fin, f1, f2, mus] = G[tipo] || G.press_pecho
        const a = une(SENT, ini, espejo(ini)), b = une(SENT, fin, espejo(fin))
        claves = rep(a, b, f1, f2)
        props = [asiento(tipo === 'remo' ? 'remo' : 'asiento')]
        musculos = mus
      }
    }
    return { dur, claves, apoyo, cam, props, musculos }
  },
}

// ── GIMNASIO: lo que no es máquina de pesas ni peso libre al uso (cardio, banco romano,
// Scott, elevación de piernas en banco). Mismas piezas que las máquinas (hazMaquina).
const gimnasio: Movimiento = {
  id: 'gimnasio', nombre: 'Gimnasio (cardio, banco romano…)',
  params: [{ id: 'tipo', nombre: 'Ejercicio', opciones: [['cinta', 'Caminar en cinta'], ['correr', 'Correr en cinta'], ['bici', 'Bicicleta estática'], ['bici_aire', 'Bicicleta de aire'], ['eliptica', 'Elíptica'],
    ['remo_ergo', 'Remo ergómetro'], ['escaladora', 'Escaladora'], ['hiper45', 'Hiperextensión a 45°'], ['hiper90', 'Hiperextensión a 90°'], ['hiper_inversa', 'Hiperextensión inversa'],
    ['piernas_banco', 'Elevación de piernas en banco'], ['piernas_declinado', 'Elevación de piernas en banco declinado'], ['scott_barra', 'Curl Scott con barra'], ['scott_mancuerna', 'Curl Scott con mancuerna'], ['fondos', 'Fondos en paralelas'], ['fondos_asistidos', 'Fondos asistidos en máquina'], ['dominada_asistida', 'Dominada asistida en máquina'], ['curl_pie', 'Curl femoral de pie en máquina'], ['rack_pull', 'Peso muerto parcial desde rack']] }],
  crear(p) {
    const tipo = p.tipo || 'cinta'
    const maq = (modelo: string, bajo = 'cadera', hueco = 8): Prop => ({ tipo: 'maquina', modelo, bajo, clave: 0, hueco })
    const ciclo = (a: Pose, b: Pose, c: Pose, d: Pose, fase: string): Clave[] => [{ t: 0, fase, p: a }, { t: .25, p: b }, { t: .5, p: c }, { t: .75, p: d }, { t: 1, p: a }]
    switch (tipo) {
      case 'cinta': case 'correr': {
        const m = marcha.crear({ carga: 'ninguna' })
        const k = tipo === 'correr' ? 1.35 : 1
        const claves = m.claves.map(c => ({ ...c, fase: c.fase ? (tipo === 'correr' ? '🏃 Corre a ritmo constante' : '🚶 Camina a ritmo vivo') : undefined,
          p: Object.fromEntries(Object.entries(c.p).map(([h, v]) => [h, /muslo|pierna|brazo/.test(h) ? [v[0] * k, v[1], v[2]] : v])) as Pose }))
        return { ...m, dur: tipo === 'correr' ? 1 : 1.6, claves, props: [maq('cinta', 'cadera')], musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['gemelos', 'Gemelos']] }
      }
      case 'escaladora': {
        const m = marcha.crear({ carga: 'ninguna' })
        const claves = m.claves.map(c => ({ ...c, fase: c.fase ? '🪜 Sube los escalones a ritmo constante' : undefined,
          p: Object.fromEntries(Object.entries(c.p).map(([h, v]) => [h, /muslo|pierna/.test(h) ? [v[0] * 1.5, v[1], v[2]] : v])) as Pose }))
        return { ...m, dur: 1.8, claves, props: [maq('escaladora', 'cadera')], musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['gemelos', 'Gemelos']] }
      }
      case 'eliptica': {
        const b = (d: number): Pose => ({ brazoD: [-40 + d, 0, 12], brazoI: [-40 - d, 0, -12], antebrazoD: [-70, 0, 0], antebrazoI: [-70, 0, 0] })
        const pD = (k: number): Pose => ({ musloD: [-25 * k, 0, 0], piernaD: [30 * k, 0, 0], musloI: [-25 * (1 - k), 0, 0], piernaI: [30 * (1 - k), 0, 0] })
        return { dur: 1.6, claves: ciclo(une(b(20), pD(1)), une(b(0), pD(.5)), une(b(-20), pD(0)), une(b(0), pD(.5)), '🔁 Pedalea de pie moviendo los brazos'), apoyo: { a: ['pieD', 'pieI'], aY: 8 }, cam: CAM_PIE,
          props: [maq('eliptica', 'cadera')], musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['dorsal', 'Brazos y espalda']] }
      }
      case 'bici': case 'bici_aire': {
        const tronco: Pose = { raiz: [24, 0, 0], cabeza: [-18, 0, 0] }
        const manos: Pose = tipo === 'bici' ? une(sim('brazo', [-70, 0, 14]), sim('antebrazo', [-20, 0, 0])) : {}
        const brazosA = (k: number): Pose => tipo === 'bici_aire' ? { brazoD: [-60 + 30 * k, 0, 14], brazoI: [-60 - 30 * k, 0, -14], antebrazoD: [-40 - 30 * k, 0, 0], antebrazoI: [-40 + 30 * k, 0, 0] } : {}
        const pierna = (s: 'D' | 'I', fase: number): Pose => {
          const a = fase * Math.PI * 2, m = -75 + 30 * Math.cos(a), r = 70 + 40 * Math.cos(a + .6)
          return { ['muslo' + s]: [m, 0, s === 'D' ? 4 : -4], ['pierna' + s]: [r, 0, 0], ['pie' + s]: [-10, 0, 0] }
        }
        const pose = (f: number) => une(tronco, manos, brazosA(Math.cos(f * Math.PI * 2)), pierna('D', f), pierna('I', f + .5))
        const claves: Clave[] = [0, .25, .5, .75, 1].map((t, i) => ({ t, ...(i === 0 ? { fase: tipo === 'bici' ? '🚴 Pedalea a ritmo constante' : '🚴 Pedalea empujando y tirando con los brazos' } : {}), p: pose(t) }))
        return { dur: 1.2, claves, apoyo: { a: ['cadera'], aY: 82 }, cam: { alto: 10, dist: 270, y: 60 }, props: [maq('bici', 'cadera', 6)],
          musculos: [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['isquios', 'Isquiotibiales']] }
      }
      case 'remo_ergo': {
        const ataque = une({ raiz: [24, 0, 0] }, sim('muslo', [-150, 0, 10]), sim('pierna', [130, 0, 0]), sim('pie', [-30, 0, 0]), sim('brazo', [-80, 0, 8]), sim('antebrazo', [-4, 0, 0]))
        const piernas = une({ raiz: [10, 0, 0] }, sim('muslo', [-95, 0, 6]), sim('pierna', [10, 0, 0]), sim('pie', [-10, 0, 0]), sim('brazo', [-80, 0, 8]), sim('antebrazo', [-4, 0, 0]))
        const final = une({ raiz: [-24, 0, 0] }, sim('muslo', [-68, 0, 6]), sim('pierna', [4, 0, 0]), sim('pie', [-10, 0, 0]), sim('brazo', [20, 0, 16]), sim('antebrazo', [-110, 0, 0]))
        return { dur: 2.4, claves: [{ t: 0, fase: '1️⃣ Empuja con las piernas', p: ataque }, { t: .25, fase: '2️⃣ Lleva el tronco atrás y tira', p: piernas }, { t: .42, p: final }, { t: .55, fase: '↩️ Vuelve: brazos, tronco y piernas', p: final }, { t: 1, p: ataque }],
          apoyo: { a: ['cadera'], aY: 34 }, cam: { alto: 12, dist: 300, y: 40 }, props: [maq('remo_ergo', 'cadera', 6)],
          musculos: [['cuadriceps', 'Cuádriceps'], ['dorsal', 'Dorsal'], ['gluteo', 'Glúteo'], ['biceps', 'Bíceps']] }
      }
      case 'hiper45': case 'hiper90': {
        // La cadera sobre el apoyo; el tronco baja y sube hasta la línea de las piernas.
        const inc = tipo === 'hiper45' ? 45 : 90
        const manos = une(sim('brazo', [-150, 0, 40]), sim('antebrazo', [-130, 0, 0]))
        const arriba = une({ raiz: [inc, 0, 0] }, manos), abajo = une({ raiz: [inc + 70, 0, 0], cabeza: [-10, 0, 0] }, sim('muslo', [-70, 0, 0]), manos)
        return { dur: 3, claves: rep(arriba, abajo, '⬇️ Baja el tronco con la espalda recta', '⬆️ Sube hasta la línea de las piernas'), apoyo: { a: ['pieD', 'pieI'], aY: tipo === 'hiper45' ? 18 : 62 },
          cam: { alto: 12, dist: 280, y: 60 }, props: [maq(tipo === 'hiper45' ? 'romano45' : 'romano90', 'cadera', 6)], musculos: [['erectores', 'Erectores'], ['gluteo', 'Glúteo'], ['isquios', 'Isquiotibiales']] }
      }
      case 'hiper_inversa': {
        const base: Pose = une({ raiz: [90, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [-60, 0, 20]), sim('antebrazo', [-40, 0, 0]))
        return { dur: 3, claves: rep(une(base, sim('muslo', [-80, 0, 4])), une(base, sim('muslo', [4, 0, 4])), '⬆️ Sube las piernas estiradas', '⬇️ Baja despacio'), apoyo: { a: ['pecho'], aY: 66 },
          cam: { alto: 14, dist: 280, y: 55 }, props: [maq('romano90', 'pecho', 8)], musculos: [['gluteo', 'Glúteo'], ['isquios', 'Isquiotibiales'], ['erectores', 'Erectores']] }
      }
      case 'piernas_banco': case 'piernas_declinado': {
        const dec = tipo === 'piernas_declinado'
        const base: Pose = une({ raiz: [dec ? -70 : -90, 0, 0] }, sim('brazo', [-170, 0, 10]), sim('antebrazo', [-60, 0, 0]))
        return { dur: 3, claves: rep(une(base, sim('muslo', [-8, 0, 4])), une(base, sim('muslo', [-92, 0, 4])), '⬆️ Sube las piernas hasta la vertical', '⬇️ Bájalas sin tocar el banco'),
          apoyo: { a: ['pecho'], aY: dec ? 52 : 46 }, cam: { alto: 24, dist: 260, y: 40 },
          props: [{ tipo: 'banco', bajo: 'pecho', clave: 0, hueco: 9, off: [0, 0, -10], rot: dec ? [-20, 0, 0] : [0, 0, 0] }], musculos: [['core', 'Abdomen'], ['cuadriceps', 'Flexores de cadera']] }
      }
      case 'scott_barra': case 'scott_mancuerna': {
        const base: Pose = une(sim('muslo', [-88, 0, 9]), sim('pierna', [84, 0, 0]), { raiz: [10, 0, 0] })
        const ab = une(base, sim('brazo', [-58, 0, 8]), sim('antebrazo', [-10, 0, 0])), ar = une(base, sim('brazo', [-58, 0, 8]), sim('antebrazo', [-125, 0, 0]))
        return { dur: 3, claves: rep(ab, ar, '⬆️ Sube sin despegar los brazos del atril', '⬇️ Baja despacio'), apoyo: PIES_SENTADO, cam: { alto: 10, dist: 250, y: 42 },
          props: [maq('scott'), ...(tipo === 'scott_barra' ? [{ tipo: 'barra', entre: ['manoD', 'manoI'] } as Prop] : MANCUERNAS)], musculos: [['biceps', 'Bíceps']] }
      }
      case 'fondos': case 'fondos_asistidos': {
        const asist = tipo === 'fondos_asistidos'
        const piernas: Pose = asist ? une(sim('muslo', [0, 0, 6]), sim('pierna', [92, 0, 0]), sim('pie', [40, 0, 0])) : une(sim('muslo', [-14, 0, 4]), sim('pierna', [70, 0, 0]))
        const arriba = une(piernas, sim('brazo', [4, 0, 10]), sim('antebrazo', [0, 0, 0]))
        const abajo = une(piernas, sim('brazo', [52, 0, 10]), sim('antebrazo', [-92, 0, 0]), { pecho: [14, 0, 0] })
        return { dur: 3, claves: rep(arriba, abajo, '⬇️ Baja doblando los codos', '⬆️ Empuja hasta estirar los brazos'), apoyo: { a: ['manoD', 'manoI'], aY: 100 }, cam: { alto: 8, dist: 280, y: 90 },
          props: [maq('paralelas', 'cadera'), ...(asist ? [{ tipo: 'plataforma', entre: ['piernaD', 'piernaI'], off: [0, -6, 4] } as Prop] : [])],
          musculos: [['triceps', 'Tríceps'], ['pectoral', 'Pectoral'], ['deltoides', 'Deltoides anterior']] }
      }
      case 'dominada_asistida': {
        const d = MOVIMIENTOS.dominada.crear({})
        const rodillas: Pose = une(sim('muslo', [0, 0, 6]), sim('pierna', [92, 0, 0]), sim('pie', [40, 0, 0]))
        return { ...d, claves: d.claves.map(c => ({ ...c, p: une(c.p, rodillas) })),
          props: [...(d.props || []), maq('dominadas', 'cadera'), { tipo: 'plataforma', entre: ['piernaD', 'piernaI'], off: [0, -6, 4] }] }
      }
      case 'curl_pie': {
        const g = MOVIMIENTOS.generico.crear({ gesto: 'rodilla_flex', pos: 'de_pie', lado: 'uni', mat: 'ninguno', ritmo: 'dinamico' })
        const manos: Pose = une(sim('brazo', [-60, 0, 14]), sim('antebrazo', [-50, 0, 0]))
        return { ...g, claves: g.claves.map(c => ({ ...c, p: une(c.p, manos) })), props: [...(g.props || []), maq('curl_pie', 'cadera')] }
      }
      case 'rack_pull': {
        const m = MOVIMIENTOS.peso_muerto.crear({ tipo: 'convencional', carga: 'barra' })
        // Solo la mitad de arriba del recorrido: la pose de abajo, a medio camino.
        const arriba = m.claves[0].p
        const medio = (q: Pose): Pose => Object.fromEntries(Object.keys({ ...arriba, ...q }).map(h => { const a = arriba[h] || [0, 0, 0], b = q[h] || [0, 0, 0]; return [h, [a[0] + (b[0] - a[0]) * .5, a[1] + (b[1] - a[1]) * .5, a[2] + (b[2] - a[2]) * .5]] })) as Pose
        return { ...m, claves: m.claves.map((c, i) => i === 0 ? c : { ...c, p: medio(c.p) }), props: [...(m.props || []), maq('rack', 'cadera')] }
      }
    }
    return marcha.crear({})
  },
}

// ── EN EL MULTIPOWER: el mismo ejercicio con barra, entre los dos raíles de la barra guiada.
const guiada: Movimiento = {
  id: 'guiada', nombre: 'En el multipower',
  params: [{ id: 'base', nombre: 'Ejercicio', opciones: [['sentadilla', 'Sentadilla'], ['press_banca', 'Press de banca'], ['press_hombros', 'Press militar'], ['zancada', 'Zancada'], ['peso_muerto', 'Peso muerto'], ['puente', 'Hip thrust'], ['remo', 'Remo']] }],
  crear(p) {
    const base = MOVIMIENTOS[p.base || 'sentadilla'] || sentadilla
    // En el multipower siempre hay barra: sin esto la sentadilla salía con los brazos al frente.
    const conBarra: Record<string, Record<string, string>> = { sentadilla: { carga: 'barra_trasera' }, zancada: { carga: 'barra_trasera' }, press_hombros: { carga: 'barra' }, puente: { tipo: 'hip_thrust', carga: 'barra' }, remo: { tipo: 'barra' }, press_banca: { carga: 'barra' }, peso_muerto: { carga: 'barra' } }
    const a = base.crear({ ...paramsPorDefecto(base.id), ...(conBarra[base.id] || {}), ...p })
    return { ...a, props: [...(a.props || []), { tipo: 'maquina', modelo: 'multipower', bajo: 'pecho', clave: 0 }] }
  },
}

export const MOVIMIENTOS: Record<string, Movimiento> = Object.fromEntries(
  [maquina, guiada, gimnasio, sentadilla, zancada, pesoMuerto, pressHombros, puente, birdDog, ...MOVIMIENTOS_MAS, generico, masaje, core, flexionBrazos, varios, patron].map(m => [m.id, m]))

/** Valores por defecto de los parámetros de un movimiento (la primera opción de cada uno). */
export function paramsPorDefecto(mov: string): Record<string, string> {
  const m = MOVIMIENTOS[mov]; if (!m) return {}
  return Object.fromEntries(m.params.map(x => [x.id, x.opciones[0][0]]))
}
