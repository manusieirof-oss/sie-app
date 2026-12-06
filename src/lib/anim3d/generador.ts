import type { Angulos, Apoyo, Clave, Movimiento, Pose, Prop } from './tipos'

/**
 * EL GENERADOR: una animación a partir de lo que dicen las etiquetas del ejercicio.
 *
 *   POSTURA DE PARTIDA (etiqueta de posición) × GESTO (articulación · movimiento de su
 *   anatomía) × LADO (los dos, uno o alterno) × MATERIAL (mancuerna, kettlebell, barra,
 *   goma…) × RITMO (subir y bajar, o aguantar).
 *
 * Cada postura y cada gesto se escribe UNA vez y vale para todos los ejercicios que lo
 * tengan. Es un borrador: lo que no cuadre se ajusta en el torno (sus parámetros) y se
 * guarda en el ejercicio. Mismas convenciones de ángulos que tipos.ts: los ángulos de
 * un gesto son ABSOLUTOS de ese hueso (respecto a su padre), así el mismo gesto vale de
 * pie, sentado o tumbado.
 */

const sim = (n: string, v: Angulos): Pose => ({ [n + 'D']: v, [n + 'I']: [v[0], -v[1], -v[2]] })
const une = (...ps: Pose[]): Pose => Object.assign({}, ...ps)
const espejoH = (h: string) => h.endsWith('D') ? h.slice(0, -1) + 'I' : h.endsWith('I') ? h.slice(0, -1) + 'D' : h
const espejoA = (v: Angulos): Angulos => [v[0], -v[1], -v[2]]

// ── POSTURAS DE PARTIDA ──────────────────────────────────────────────────────
interface Base { n: string, p: Pose, apoyo: Apoyo, suelo?: boolean, cam: { alto?: number, dist?: number, y?: number }, props?: Prop[] }
const CUATRO: Pose = une({ raiz: [90, 0, 0] }, sim('muslo', [-90, 0, 0]), sim('pierna', [90, 0, 0]), sim('pie', [80, 0, 0]), sim('brazo', [-90, 0, 0]), sim('mano', [-90, 0, 0]))
export const BASES: Record<string, Base> = {
  de_pie: { n: 'De pie', p: sim('brazo', [0, 0, 6]), apoyo: { a: ['pieD', 'pieI'] }, cam: { alto: 8, dist: 250, y: 45 } },
  sentado: { n: 'Sentado', p: une(sim('muslo', [-88, 0, 10]), sim('pierna', [84, 0, 0]), sim('brazo', [0, 0, 8])), apoyo: { a: ['pieD', 'pieI'], aY: 3.8 },
    cam: { alto: 8, dist: 250, y: 38 }, props: [{ tipo: 'silla', bajo: 'cadera', clave: 0, hueco: 8, off: [0, 0, 3] }] },
  supino: { n: 'Boca arriba', p: une({ raiz: [-90, 0, 0] }, sim('brazo', [0, 0, 14])), apoyo: { a: ['cadera'], aY: 8 }, suelo: true, cam: { alto: 22, dist: 230, y: 12 } },
  prono: { n: 'Boca abajo', p: une({ raiz: [90, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [0, 0, 14])), apoyo: { a: ['cadera'], aY: 8 }, suelo: true, cam: { alto: 22, dist: 230, y: 12 } },
  cuadrupedia: { n: 'A cuatro patas', p: CUATRO, apoyo: { a: ['piernaD', 'piernaI'], aY: 2.6, b: ['manoD', 'manoI'], bY: 2.2 }, suelo: true, cam: { alto: 28, dist: 200, y: 14 } },
  rodillas: { n: 'De rodillas', p: une(sim('muslo', [0, 0, 4]), sim('pierna', [92, 0, 0]), sim('pie', [60, 0, 0]), sim('brazo', [0, 0, 6])), apoyo: { a: ['piernaD', 'piernaI'], aY: 3 },
    suelo: true, cam: { alto: 10, dist: 230, y: 26 } },
  lateral: { n: 'De lado', p: une({ raiz: [0, 0, 90] }, { brazoI: [-170, 0, 0], antebrazoI: [-30, 0, 0] }, sim('muslo', [-10, 0, 0])), apoyo: { a: ['cadera'], aY: 9 },
    suelo: true, cam: { alto: 24, dist: 230, y: 12 } },
}

/** Altura de la cadera sentado en la silla (pies en el suelo). */
const SENTADO_CADERA = 33

// ── GESTOS ───────────────────────────────────────────────────────────────────
// `h`: huesos del lado D que se mueven, con dónde acaban (absoluto). `ini`: dónde
// empiezan si no es la postura de partida. `parte`: brazo, pierna, tronco o cuello
// (dice si va por lados y qué material puede llevar).
type Parte = 'brazo' | 'pierna' | 'tronco' | 'cuello'
/** En un gesto, un eje a null = se queda como en la postura de partida (abrir la pierna
    sentado sin dejar de tenerla doblada). */
type PoseG = Record<string, [number | null, number | null, number | null]>
interface Gesto { n: string, parte: Parte, ini?: PoseG, fin: PoseG, fases: [string, string], mus: [string, string][] }
export const GESTOS: Record<string, Gesto> = {
  codo_flex: { n: 'Flexión de codo', parte: 'brazo', fin: { antebrazoD: [-135, 0, 0] }, fases: ['⬆️ Dobla el codo', '⬇️ Baja despacio'], mus: [['biceps', 'Bíceps']] },
  codo_ext: { n: 'Extensión de codo', parte: 'brazo', ini: { brazoD: [-170, 0, 6], antebrazoD: [-140, 0, 0] }, fin: { brazoD: [-170, 0, 6], antebrazoD: [0, 0, 0] }, fases: ['⬆️ Estira el codo', '⬇️ Dobla despacio'], mus: [['triceps', 'Tríceps']] },
  hombro_flex: { n: 'Flexión de hombro', parte: 'brazo', fin: { brazoD: [-165, 0, 6] }, fases: ['⬆️ Sube el brazo por delante', '⬇️ Baja despacio'], mus: [['deltoides', 'Deltoides anterior']] },
  hombro_ext: { n: 'Extensión de hombro', parte: 'brazo', ini: { brazoD: [-90, 0, 6] }, fin: { brazoD: [35, 0, 6] }, fases: ['⬇️ Lleva el brazo atrás', '⬆️ Vuelve despacio'], mus: [['dorsal', 'Dorsal'], ['deltoides', 'Deltoides posterior']] },
  hombro_abd: { n: 'Abducción de hombro', parte: 'brazo', fin: { brazoD: [0, 0, 88] }, fases: ['⬆️ Sube el brazo por el lado', '⬇️ Baja despacio'], mus: [['deltoides', 'Deltoides medio'], ['trapecio', 'Trapecio']] },
  hombro_aduc: { n: 'Aducción de hombro', parte: 'brazo', ini: { brazoD: [0, 0, 150] }, fin: { brazoD: [0, 0, 8] }, fases: ['⬇️ Baja el brazo pegándolo al cuerpo', '⬆️ Vuelve despacio'], mus: [['dorsal', 'Dorsal'], ['pectoral', 'Pectoral']] },
  hombro_aduc_h: { n: 'Aducción horizontal', parte: 'brazo', ini: { brazoD: [-10, 0, 88], antebrazoD: [-15, 0, 0] }, fin: { brazoD: [-88, 0, 8], antebrazoD: [-15, 0, 0] }, fases: ['➡️ Junta los brazos por delante', '⬅️ Abre despacio'], mus: [['pectoral', 'Pectoral'], ['deltoides', 'Deltoides anterior']] },
  hombro_abd_h: { n: 'Abducción horizontal', parte: 'brazo', ini: { brazoD: [-88, 0, 8] }, fin: { brazoD: [-10, 0, 88] }, fases: ['⬅️ Abre los brazos', '➡️ Vuelve despacio'], mus: [['deltoides', 'Deltoides posterior'], ['trapecio', 'Romboides y trapecio']] },
  hombro_rotext: { n: 'Rotación externa de hombro', parte: 'brazo', ini: { brazoD: [0, 0, 10], antebrazoD: [-90, 0, 0] }, fin: { brazoD: [0, 70, 10], antebrazoD: [-90, 0, 0] }, fases: ['↪️ Gira el antebrazo hacia fuera', '↩️ Vuelve despacio'], mus: [['deltoides', 'Manguito rotador'], ['trapecio', 'Trapecio']] },
  hombro_rotint: { n: 'Rotación interna de hombro', parte: 'brazo', ini: { brazoD: [0, 60, 10], antebrazoD: [-90, 0, 0] }, fin: { brazoD: [0, -40, 10], antebrazoD: [-90, 0, 0] }, fases: ['↩️ Gira el antebrazo hacia dentro', '↪️ Vuelve despacio'], mus: [['pectoral', 'Subescapular y pectoral'], ['deltoides', 'Deltoides']] },
  muneca_flex: { n: 'Flexión de muñeca', parte: 'brazo', ini: { brazoD: [-10, 0, 6], antebrazoD: [-90, 0, 0] }, fin: { brazoD: [-10, 0, 6], antebrazoD: [-90, 0, 0], manoD: [-60, 0, 0] }, fases: ['⬆️ Dobla la muñeca', '⬇️ Baja despacio'], mus: [['biceps', 'Flexores del antebrazo']] },
  muneca_ext: { n: 'Extensión de muñeca', parte: 'brazo', ini: { brazoD: [-10, 0, 6], antebrazoD: [-90, 0, 0] }, fin: { brazoD: [-10, 0, 6], antebrazoD: [-90, 0, 0], manoD: [55, 0, 0] }, fases: ['⬆️ Sube el dorso de la mano', '⬇️ Baja despacio'], mus: [['triceps', 'Extensores del antebrazo']] },
  rodilla_ext: { n: 'Extensión de rodilla', parte: 'pierna', fin: { piernaD: [2, 0, 0], pieD: [-10, 0, 0] }, fases: ['⬆️ Estira la rodilla', '⬇️ Baja despacio'], mus: [['cuadriceps', 'Cuádriceps']] },
  rodilla_flex: { n: 'Flexión de rodilla', parte: 'pierna', fin: { piernaD: [110, 0, 0] }, fases: ['⬅️ Dobla la rodilla', '➡️ Estira despacio'], mus: [['isquios', 'Isquiotibiales'], ['gemelos', 'Gemelos']] },
  cadera_flex: { n: 'Flexión de cadera', parte: 'pierna', fin: { musloD: [-95, 0, 4], piernaD: [90, 0, 0] }, fases: ['⬆️ Sube la rodilla', '⬇️ Baja despacio'], mus: [['cuadriceps', 'Psoas y recto femoral'], ['core', 'Core']] },
  cadera_ext: { n: 'Extensión de cadera', parte: 'pierna', fin: { musloD: [30, 0, 4] }, fases: ['⬅️ Lleva la pierna atrás', '➡️ Vuelve despacio'], mus: [['gluteo', 'Glúteo mayor'], ['isquios', 'Isquiotibiales']] },
  cadera_abd: { n: 'Abducción de cadera', parte: 'pierna', fin: { musloD: [null, 0, 38] }, fases: ['⬅️ Abre la pierna', '➡️ Vuelve despacio'], mus: [['gluteo', 'Glúteo medio']] },
  cadera_aduc: { n: 'Aducción de cadera', parte: 'pierna', ini: { musloD: [null, 0, 32] }, fin: { musloD: [null, 0, 2] }, fases: ['➡️ Junta la pierna', '⬅️ Abre despacio'], mus: [['aductores', 'Aductores']] },
  cadera_rotext: { n: 'Rotación externa de cadera', parte: 'pierna', ini: { musloD: [-60, 0, 4], piernaD: [90, 0, 0] }, fin: { musloD: [-60, -40, 4], piernaD: [90, 0, 0] }, fases: ['↪️ Gira la rodilla hacia fuera', '↩️ Vuelve despacio'], mus: [['gluteo', 'Rotadores y glúteo']] },
  cadera_rotint: { n: 'Rotación interna de cadera', parte: 'pierna', ini: { musloD: [-60, 0, 4], piernaD: [90, 0, 0] }, fin: { musloD: [-60, 35, 4], piernaD: [90, 0, 0] }, fases: ['↩️ Gira la rodilla hacia dentro', '↪️ Vuelve despacio'], mus: [['gluteo', 'Glúteo medio'], ['aductores', 'Aductores']] },
  tobillo_plantar: { n: 'Flexión plantar', parte: 'pierna', fin: { pieD: [45, 0, 0] }, fases: ['⬇️ Estira la punta del pie', '⬆️ Vuelve despacio'], mus: [['gemelos', 'Gemelos y sóleo']] },
  tobillo_dorsi: { n: 'Dorsiflexión', parte: 'pierna', fin: { pieD: [-25, 0, 0] }, fases: ['⬆️ Sube la punta del pie', '⬇️ Vuelve despacio'], mus: [['gemelos', 'Tibial anterior']] },
  tronco_flex: { n: 'Flexión de tronco', parte: 'tronco', ini: une(sim('brazo', [-20, 0, 12]), sim('antebrazo', [-125, 0, 0])), fin: une(sim('brazo', [-20, 0, 12]), sim('antebrazo', [-125, 0, 0]), { lumbar: [18, 0, 0], pecho: [28, 0, 0], cuello: [10, 0, 0] }), fases: ['⬆️ Enrolla el tronco', '⬇️ Baja despacio'], mus: [['core', 'Recto abdominal']] },
  tronco_ext: { n: 'Extensión de tronco', parte: 'tronco', fin: { lumbar: [-14, 0, 0], pecho: [-16, 0, 0], cuello: [-8, 0, 0] }, fases: ['⬆️ Extiende la espalda', '⬇️ Vuelve despacio'], mus: [['erectores', 'Erectores'], ['gluteo', 'Glúteo']] },
  tronco_rot: { n: 'Rotación de tronco', parte: 'tronco', fin: { lumbar: [0, 14, 0], pecho: [0, 26, 0] }, fases: ['↪️ Gira el tronco', '↩️ Vuelve al centro'], mus: [['core', 'Oblicuos']] },
  tronco_flexlat: { n: 'Flexión lateral de tronco', parte: 'tronco', fin: { lumbar: [0, 0, 12], pecho: [0, 0, 16] }, fases: ['↘️ Inclina el tronco al lado', '↗️ Vuelve al centro'], mus: [['core', 'Oblicuos'], ['erectores', 'Cuadrado lumbar']] },
  cuello_flex: { n: 'Flexión cervical', parte: 'cuello', fin: { cuello: [22, 0, 0], cabeza: [16, 0, 0] }, fases: ['⬇️ Lleva la barbilla al pecho', '⬆️ Vuelve despacio'], mus: [['trapecio', 'Flexores del cuello']] },
  cuello_ext: { n: 'Extensión cervical', parte: 'cuello', fin: { cuello: [-18, 0, 0], cabeza: [-14, 0, 0] }, fases: ['⬆️ Mira hacia arriba', '⬇️ Vuelve despacio'], mus: [['trapecio', 'Extensores del cuello']] },
  cuello_rot: { n: 'Rotación cervical', parte: 'cuello', fin: { cuello: [0, 20, 0], cabeza: [0, 34, 0] }, fases: ['↪️ Gira la cabeza', '↩️ Vuelve al centro'], mus: [['trapecio', 'Rotadores del cuello']] },
  cuello_flexlat: { n: 'Inclinación cervical', parte: 'cuello', fin: { cuello: [0, 0, 16], cabeza: [0, 0, 14] }, fases: ['↘️ Lleva la oreja al hombro', '↗️ Vuelve al centro'], mus: [['trapecio', 'Trapecio superior']] },
  retraccion: { n: 'Retracción escapular', parte: 'brazo', ini: { brazoD: [-80, 0, 8], antebrazoD: [-10, 0, 0] }, fin: { brazoD: [-45, 0, 14], antebrazoD: [-80, 0, 0] }, fases: ['⬅️ Junta las escápulas tirando de los codos', '➡️ Vuelve despacio'], mus: [['trapecio', 'Romboides y trapecio medio'], ['dorsal', 'Dorsal']] },
}

// ── MATERIAL ─────────────────────────────────────────────────────────────────
export const MATERIALES: [string, string][] = [['ninguno', 'Sin material'], ['mancuerna', 'Mancuerna'], ['kettlebell', 'Kettlebell'], ['barra', 'Barra'], ['disco', 'Disco'], ['goma', 'Goma'], ['pelota', 'Pelota']]
function propsDe(mat: string, parte: Parte, lados: string[], gesto: string): Prop[] {
  if (mat === 'ninguno') return []
  if (parte === 'brazo') {
    const manos = lados.map(l => 'mano' + l)
    if ((mat === 'barra' || mat === 'disco' || mat === 'pelota') && manos.length === 2) return [{ tipo: mat === 'pelota' ? 'pelota' : mat as any, entre: ['manoD', 'manoI'] }]
    if (mat === 'goma') {
      // Tira hacia donde vuelve el brazo: abajo en los que suben, delante y arriba en los que bajan.
      const hacia: [number, number, number] = /rotext|abd_h/.test(gesto) ? [-60, 0, 30] : /rotint|aduc_h/.test(gesto) ? [60, 0, 30] : /ext|aduc$/.test(gesto) ? [0, 60, 70] : [0, -80, 8]
      return manos.map(m => ({ tipo: 'goma', desde: m, hacia: m.endsWith('I') ? [-hacia[0], hacia[1], hacia[2]] as [number, number, number] : hacia }))
    }
    const tipo = mat === 'kettlebell' ? 'kettlebell' : 'mancuerna'
    return manos.map(m => ({ tipo, en: m }))
  }
  if (parte === 'pierna') {
    if (mat === 'goma' && /abd|aduc/.test(gesto)) return [{ tipo: 'banda', entre: ['piernaD', 'piernaI'] }]
    if (mat === 'goma') return lados.map(l => ({ tipo: 'goma', desde: 'pie' + l, hacia: [0, 0, 70] as [number, number, number] }))
    if (mat === 'pelota') return [{ tipo: 'pelota', entre: ['musloD', 'musloI'] }]
    return []
  }
  if (parte === 'tronco' && mat !== 'goma') {
    // Lo que se sujeta con las dos manos al pecho (disco, kettlebell, pelota…).
    return [{ tipo: mat === 'barra' ? 'barra' : mat === 'pelota' ? 'pelota' : mat === 'kettlebell' ? 'kettlebell' : mat === 'disco' ? 'disco' : 'mancuerna', entre: ['manoD', 'manoI'] }]
  }
  return []
}

// ── EL MOVIMIENTO ────────────────────────────────────────────────────────────
function aplicaLado(gest: PoseG, l: 'D' | 'I'): PoseG {
  if (l === 'D') return gest
  const o: PoseG = {}
  for (const [h, v] of Object.entries(gest)) o[espejoH(h)] = [v[0], v[1] == null ? null : -v[1], v[2] == null ? null : -v[2]]
  return o
}
/** Pone un gesto sobre una pose: los ejes a null se quedan como estaban. */
function sobre(base: Pose, g: PoseG): Pose {
  const o: Pose = { ...base }
  for (const [h, v] of Object.entries(g)) { const b = base[h] || [0, 0, 0]; o[h] = [v[0] ?? b[0], v[1] ?? b[1], v[2] ?? b[2]] }
  return o
}
/** Las dos posturas (inicio y final) de un gesto sobre una postura de partida, por lados. */
function poses(base: Pose, g: Gesto, lados: ('D' | 'I')[]): { ini: Pose, fin: Pose } {
  let ini = { ...base }, fin = { ...base }
  for (const l of lados) {
    if (g.ini) ini = sobre(ini, aplicaLado(g.ini, l))
    fin = sobre(fin, aplicaLado(g.fin, l))
  }
  if (g.ini) for (const l of lados) for (const h of Object.keys(aplicaLado(g.ini, l))) if (!(h in fin)) fin[h] = ini[h]
  return { ini, fin }
}

export const generico: Movimiento = {
  id: 'generico', nombre: 'Por sus etiquetas (automático)',
  params: [
    { id: 'gesto', nombre: 'Gesto', opciones: Object.entries(GESTOS).map(([k, g]) => [k, g.n]) },
    { id: 'pos', nombre: 'Postura', opciones: Object.entries(BASES).map(([k, b]) => [k, b.n]) },
    { id: 'lado', nombre: 'Lado', opciones: [['bi', 'Los dos'], ['uni', 'Uno'], ['alterno', 'Alterno']] },
    { id: 'mat', nombre: 'Material', opciones: MATERIALES },
    { id: 'ritmo', nombre: 'Ritmo', opciones: [['dinamico', 'Subir y bajar'], ['iso', 'Aguantar']] },
  ],
  crear(p) {
    const g = GESTOS[p.gesto] || GESTOS.codo_flex
    const b = BASES[p.pos] || BASES.de_pie
    const porLados = g.parte === 'brazo' || g.parte === 'pierna'
    // De pie, las piernas van de una en una (con las dos a la vez no se sostiene).
    let lado = porLados ? (p.lado || 'bi') : 'bi'
    // De pie, a cuatro patas o de rodillas, las piernas van de una en una: la otra sostiene.
    const sostiene = ['de_pie', 'cuadrupedia', 'rodillas'].includes(p.pos || 'de_pie')
    if (g.parte === 'pierna' && sostiene && lado === 'bi') lado = 'uni'
    const lados: ('D' | 'I')[] = !porLados ? ['D'] : lado === 'bi' ? ['D', 'I'] : ['D']
    const mat0 = p.mat || 'ninguno'
    // Tronco con material: se sujeta con las dos manos delante del pecho.
    const baseP: Pose = g.parte === 'tronco' && mat0 !== 'ninguno' ? une(b.p, sim('brazo', [-40, 0, 14]), sim('antebrazo', [-100, 0, 0])) : b.p
    let claves: Clave[]
    if (porLados && lado === 'alterno') {
      const d = poses(baseP, g, ['D']), i = poses(baseP, g, ['I'])
      claves = [{ t: 0, fase: g.fases[0], p: d.ini }, { t: .22, fase: g.fases[1], p: d.fin }, { t: .5, fase: g.fases[0] + ' (el otro)', p: i.ini }, { t: .72, fase: g.fases[1], p: i.fin }, { t: 1, p: d.ini }]
    } else {
      const { ini, fin } = poses(baseP, g, lados)
      claves = p.ritmo === 'iso'
        ? [{ t: 0, fase: '⏸️ Aguanta', p: fin }, { t: .5, p: une(fin, { pecho: [(fin.pecho?.[0] || 0) - 2, fin.pecho?.[1] || 0, fin.pecho?.[2] || 0] }) }, { t: 1, p: fin }]
        : [{ t: 0, fase: g.fases[0], p: ini }, { t: .45, fase: g.fases[1], p: fin }, { t: .55, fase: g.fases[1], p: fin }, { t: 1, p: ini }]
    }
    // De pie con una pierna en el aire: se apoya solo en la otra.
    let apoyo: Apoyo = b.apoyo
    const otraPierna = lados[0] === 'D' ? 'I' : 'D'
    if (g.parte === 'pierna') {
      if ((p.pos || 'de_pie') === 'de_pie') apoyo = { a: ['pie' + otraPierna] }
      else if (p.pos === 'cuadrupedia') apoyo = { a: ['pierna' + otraPierna], aY: 2.6, b: ['manoD', 'manoI'], bY: 2.2 }
      else if (p.pos === 'rodillas') apoyo = { a: ['pierna' + otraPierna], aY: 3 }
      // Sentado, el que sostiene es el asiento (los pies se mueven).
      else if (p.pos === 'sentado') apoyo = { a: ['cadera'], aY: SENTADO_CADERA }
    }
    const mat = p.mat || 'ninguno'
    return {
      dur: p.ritmo === 'iso' ? 4 : lado === 'alterno' ? 5 : 3, claves, apoyo, suelo: b.suelo, cam: b.cam,
      props: [...(b.props || []), ...propsDe(mat, g.parte, lado === 'alterno' ? ['D', 'I'] : lados, p.gesto || '')],
      musculos: g.mus,
    }
  },
}

// ── DE LAS ETIQUETAS A LOS PARÁMETROS ────────────────────────────────────────
const llano = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
/** Articulación + movimiento (nombres de la biblioteca) → gesto. null si no hay uno hecho. */
export function gestoDe(art: string, mov: string): string | null {
  const a = llano(art), m = llano(mov)
  const es = (re: RegExp) => re.test(m)
  if (/codo/.test(a)) return es(/flex/) ? 'codo_flex' : es(/ext/) ? 'codo_ext' : null
  if (/glenohumeral|hombro/.test(a)) {
    if (es(/rotacion externa|rot\.? ext/)) return 'hombro_rotext'
    if (es(/rotacion interna|rot\.? int/)) return 'hombro_rotint'
    if (es(/horizontal/) && es(/abd/)) return 'hombro_abd_h'
    if (es(/horizontal/) && es(/ad+uc/)) return 'hombro_aduc_h'
    if (es(/^flex/)) return 'hombro_flex'
    if (es(/^ext/)) return 'hombro_ext'
    if (es(/^abd/)) return 'hombro_abd'
    if (es(/^ad+uc/)) return 'hombro_aduc'
    return null
  }
  if (/escapul/.test(a)) return es(/retrac|aduc/) ? 'retraccion' : null
  if (/muneca/.test(a)) return es(/flex/) ? 'muneca_flex' : es(/ext/) ? 'muneca_ext' : null
  if (/rodilla/.test(a)) return es(/ext/) ? 'rodilla_ext' : es(/flex/) ? 'rodilla_flex' : null
  if (/coxofemoral|cadera/.test(a)) {
    if (es(/rotacion externa/)) return 'cadera_rotext'
    if (es(/rotacion interna/)) return 'cadera_rotint'
    return es(/^flex/) ? 'cadera_flex' : es(/^ext/) ? 'cadera_ext' : es(/^abd/) ? 'cadera_abd' : es(/^ad+uc/) ? 'cadera_aduc' : null
  }
  if (/tobillo/.test(a)) return es(/plantar/) ? 'tobillo_plantar' : es(/dorsi/) ? 'tobillo_dorsi' : null
  if (/lumbar|dorsal|columna|toracic/.test(a)) return es(/lateral/) ? 'tronco_flexlat' : es(/rotacion/) ? 'tronco_rot' : es(/^flex/) ? 'tronco_flex' : es(/^ext/) ? 'tronco_ext' : null
  if (/cervical/.test(a)) return es(/lateral/) ? 'cuello_flexlat' : es(/rotacion/) ? 'cuello_rot' : es(/^flex/) ? 'cuello_flex' : es(/^ext/) ? 'cuello_ext' : null
  return null
}
/** Etiqueta de posición → postura de partida. */
export function posDe(nombres: string[]): string {
  const t = llano(nombres.join(' '))
  if (/cuadrupedia|cuatro patas/.test(t)) return 'cuadrupedia'
  if (/supino|decubito supino|boca arriba/.test(t)) return 'supino'
  if (/prono|decubito prono|boca abajo/.test(t)) return 'prono'
  if (/decubito lateral|de lado|tumbado de lado/.test(t)) return 'lateral'
  if (/rodillas|arrodillad|caballero/.test(t)) return 'rodillas'
  if (/sentad|sedestacion/.test(t)) return 'sentado'
  return 'de_pie'
}
/** Etiqueta de material → material. */
export function matDe(nombres: string[]): string {
  const t = llano(nombres.join(' '))
  if (/kettlebell/.test(t)) return 'kettlebell'
  if (/mancuerna/.test(t)) return 'mancuerna'
  if (/barra/.test(t) && !/dominad/.test(t)) return 'barra'
  if (/disco/.test(t)) return 'disco'
  if (/goma|banda|miniband|elastic/.test(t)) return 'goma'
  if (/pelota|balon/.test(t)) return 'pelota'
  return 'ninguno'
}

/**
 * LA ANIMACIÓN QUE SALE DE SUS ETIQUETAS (borrador). `nombre(id)` da el nombre y la
 * categoría de una etiqueta. El gesto es el de su anatomía marcado como principal (o
 * el primero con movimiento). null si no hay un gesto hecho para lo que tiene.
 */
export function desdeEtiquetas(ej: any, etiqueta: (id: string) => { nombre: string, cat: string } | null): { mov: 'generico', p: Record<string, string> } | null {
  const acc: any[] = Array.isArray(ej?.anatomia?.acc) ? ej.anatomia.acc : []
  const orden = [...acc.filter(x => x?.p && x?.m), ...acc.filter(x => !x?.p && x?.m)]
  let gesto: string | null = null
  for (const x of orden) { const a = etiqueta(String(x.a)), m = etiqueta(String(x.m)); if (a && m) { gesto = gestoDe(a.nombre, m.nombre); if (gesto) break } }
  if (!gesto) return null
  const ets = (Array.isArray(ej?.etiquetas) ? ej.etiquetas : []).map((id: string) => etiqueta(String(id))).filter(Boolean) as { nombre: string, cat: string }[]
  const nombres = (cat: string) => ets.filter(e => e.cat === cat).map(e => e.nombre)
  const todo = [ej?.nombre || '', ...ets.map(e => e.nombre)]
  const lado = String(ej?.por_defecto?.lado || '')
  const iso = /isometric/i.test(llano(String(ej?.por_defecto?.regimen || '')))
  return { mov: 'generico', p: {
    gesto, pos: posDe([...nombres('posicion'), ej?.nombre || '']), mat: matDe([...nombres('material'), ej?.nombre || '']),
    lado: /alterno/i.test(lado) || /altern/i.test(llano(todo.join(' '))) ? 'alterno' : /unilateral/i.test(lado) ? 'uni' : 'bi',
    ritmo: iso ? 'iso' : 'dinamico',
  } }
}
