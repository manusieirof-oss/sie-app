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
/** Boca arriba: pies apoyados con las rodillas dobladas, o cadera y rodillas a 90° (en el aire). */
const PIERNAS_DOBLADAS: Pose = une(sim('muslo', [-30, 0, 6]), sim('pierna', [130, 0, 0]), sim('pie', [-10, 0, 0]))
const PIERNAS_90: Pose = une(sim('muslo', [-90, 0, 4]), sim('pierna', [90, 0, 0]))
/** La barra de dominadas, entre las dos manos (como en la dominada). */
const BARRA_DOMINADAS: Prop = { tipo: 'baston', entre: ['manoD', 'manoI'], off: [0, 3, 0] }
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
  // Etiquetas de posición que matizan: «Supino + Rodillas flexionadas», «Supino + Piernas a 90»,
  // «Sentado + En el suelo» y «Suspendido» (colgado de la barra de dominadas).
  supino_rodillas: { n: 'Boca arriba, rodillas dobladas', p: une({ raiz: [-90, 0, 0] }, PIERNAS_DOBLADAS, sim('brazo', [0, 0, 14])), apoyo: { a: ['cadera'], aY: 8 }, suelo: true, cam: { alto: 22, dist: 230, y: 12 } },
  supino_90: { n: 'Boca arriba, piernas a 90°', p: une({ raiz: [-90, 0, 0] }, PIERNAS_90, sim('brazo', [0, 0, 14])), apoyo: { a: ['cadera'], aY: 8 }, suelo: true, cam: { alto: 22, dist: 230, y: 12 } },
  suelo_sentado: { n: 'Sentado en el suelo', p: une({ raiz: [-12, 0, 0], lumbar: [6, 0, 0], pecho: [6, 0, 0] }, sim('muslo', [-78, 0, 6]), sim('brazo', [0, 0, 8])), apoyo: { a: ['cadera'], aY: 7 },
    suelo: true, cam: { alto: 16, dist: 220, y: 16 } },
  // Boca arriba en un banco plano (pies en el suelo) o inclinado.
  en_banco: { n: 'Tumbado en un banco', p: une({ raiz: [-90, 0, 0] }, sim('muslo', [30, 0, 10]), sim('pierna', [60, 0, 0]), sim('brazo', [0, 0, 14])), apoyo: { a: ['pieD', 'pieI'], aY: 4, b: ['pecho'], bY: 32 },
    cam: { alto: 14, dist: 240, y: 30 }, props: [{ tipo: 'banco', bajo: 'pecho', clave: 0, hueco: 9, off: [0, 0, 12] }] },
  // Recostado unos 50° hacia atrás: muslos horizontales (muslo = −90 − raíz) y el respaldo detrás.
  en_banco_inclinado: { n: 'En un banco inclinado', p: une({ raiz: [-50, 0, 0] }, sim('muslo', [-40, 0, 10]), sim('pierna', [88, 0, 0]), sim('brazo', [0, 0, 14])), apoyo: { a: ['pieD', 'pieI'], aY: 4 },
    cam: { alto: 12, dist: 250, y: 40 }, props: [{ tipo: 'banco', bajo: 'pecho', clave: 0, hueco: 10, off: [0, 0, -6], rot: [40, 0, 0] }, { tipo: 'banco', bajo: 'cadera', clave: 0, hueco: 9, off: [0, 0, 8] }] },
  caballero: { n: 'En caballero (una rodilla en el suelo)', p: { musloD: [-90, 0, 6], piernaD: [90, 0, 0], pieD: [0, 0, 0], musloI: [8, 0, -4], piernaI: [84, 0, 0], pieI: [60, 0, 0] }, apoyo: { a: ['pieD', 'piernaI'], aY: 3 }, suelo: true, cam: { alto: 10, dist: 240, y: 30 } },
  sentadilla: { n: 'En sentadilla', p: une({ raiz: [22, 0, 0] }, sim('muslo', [-80, 0, 8]), sim('pierna', [86, 0, 0]), sim('pie', [-6, 0, 0])), apoyo: { a: ['pieD', 'pieI'] }, cam: { alto: 8, dist: 250, y: 40 } },
  colgado: { n: 'Colgado de la barra', p: une(sim('brazo', [-176, 0, 12]), sim('muslo', [-6, 0, 2]), sim('pierna', [10, 0, 0])), apoyo: { a: ['manoD', 'manoI'], aY: 196 },
    cam: { alto: 6, dist: 360, y: 135 }, props: [BARRA_DOMINADAS] },
}

/** Altura de la cadera sentado en la silla (pies en el suelo). */
const SENTADO_CADERA = 33
/** Sentido de la flexo-extensión de la mano con el antebrazo girado (ver generico · agarre). */
const SIGNO_MUNECA = 1
/** Hacia dónde gira el tronco en la apertura en libro (el lado de arriba se abre hacia atrás). */
const SIGNO_LIBRO = 1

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
  hombro_aduc_h: { n: 'Aducción horizontal', parte: 'brazo', ini: { brazoD: [-10, 0, 88], antebrazoD: [-15, 0, 0] }, fin: { brazoD: [-88, 0, 0], antebrazoD: [-15, 0, -6] }, fases: ['➡️ Junta los brazos por delante', '⬅️ Abre despacio'], mus: [['pectoral', 'Pectoral'], ['deltoides', 'Deltoides anterior']] },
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
  // ── Sin movimiento de articulación (aguantar) y respiración ──
  aguanta: { n: 'Aguantar la postura (estabilidad)', parte: 'tronco', fin: {}, fases: ['⏸️ Aguanta sin mover la espalda', '⏸️ Respira y sigue'], mus: [['core', 'Core'], ['erectores', 'Erectores']] },
  respira: { n: 'Respiración (expansión)', parte: 'tronco', fin: { pecho: [-6, 0, 0], lumbar: [-3, 0, 0] }, fases: ['🌬️ Coge aire: se abren costillas y abdomen', '💨 Suelta el aire despacio'], mus: [['core', 'Diafragma y transverso']] },
  // ── Cuello: barbilla adelante (protracción) y atrás (retracción) ──
  cuello_retrac: { n: 'Retracción cervical', parte: 'cuello', ini: { cuello: [16, 0, 0], cabeza: [-18, 0, 0] }, fin: { cuello: [-10, 0, 0], cabeza: [12, 0, 0] }, fases: ['⬅️ Lleva la barbilla atrás (doble papada)', '➡️ Adelanta la barbilla'], mus: [['trapecio', 'Flexores profundos del cuello']] },
  // ── Tobillo y antebrazo ──
  // El pie un poco en el aire (rodilla algo estirada) para que el giro se vea.
  tobillo_inv: { n: 'Inversión de tobillo', parte: 'pierna', ini: { piernaD: [30, 0, 0] }, fin: { piernaD: [30, 0, 0], pieD: [null, 0, -35] }, fases: ['↩️ Gira la planta hacia dentro', '↪️ Vuelve despacio'], mus: [['gemelos', 'Tibial posterior']] },
  tobillo_ev: { n: 'Eversión de tobillo', parte: 'pierna', ini: { piernaD: [30, 0, 0] }, fin: { piernaD: [30, 0, 0], pieD: [null, 0, 32] }, fases: ['↪️ Gira la planta hacia fuera', '↩️ Vuelve despacio'], mus: [['gemelos', 'Peroneos']] },
  codo_supin: { n: 'Supinación y pronación', parte: 'brazo', ini: { brazoD: [0, 0, 8], antebrazoD: [-90, -70, 0] }, fin: { brazoD: [0, 0, 8], antebrazoD: [-90, 70, 0] }, fases: ['↪️ Gira la palma hacia arriba', '↩️ Gira la palma hacia abajo'], mus: [['biceps', 'Supinadores y pronadores']] },
  // Press de hombro (por encima de la cabeza) y press de pecho (tumbado, hacia el techo).
  press_hombro: { n: 'Press de hombro', parte: 'brazo', ini: { brazoD: [-60, 0, 40], antebrazoD: [-130, 0, 0] }, fin: { brazoD: [-168, 0, 16], antebrazoD: [-6, 0, 0] }, fases: ['⬆️ Empuja por encima de la cabeza', '⬇️ Baja a los hombros'], mus: [['deltoides', 'Deltoides'], ['triceps', 'Tríceps']] },
  press_pecho: { n: 'Press de pecho', parte: 'brazo', ini: { brazoD: [-22, 0, 48], antebrazoD: [-105, 0, 0] }, fin: { brazoD: [-90, 0, 8], antebrazoD: [-2, 0, 0] }, fases: ['⬆️ Empuja', '⬇️ Baja despacio'], mus: [['pectoral', 'Pectoral'], ['triceps', 'Tríceps'], ['deltoides', 'Deltoides anterior']] },
  // Remo: codo atrás doblándolo (no es una extensión de hombro con el brazo estirado).
  remo_menton: { n: 'Remo al mentón', parte: 'brazo', ini: { brazoD: [-6, 0, 10], antebrazoD: [-6, 0, 0] }, fin: { brazoD: [-24, 0, 80], antebrazoD: [-120, 0, -30] }, fases: ['⬆️ Sube los codos por los lados', '⬇️ Baja despacio'], mus: [['deltoides', 'Deltoides medio'], ['trapecio', 'Trapecio']] },
  remo: { n: 'Remo', parte: 'brazo', ini: { brazoD: [-80, 0, 8], antebrazoD: [-5, 0, 0] }, fin: { brazoD: [20, 0, 14], antebrazoD: [-100, 0, 0] }, fases: ['⬅️ Tira con el codo hacia atrás', '➡️ Estira despacio'], mus: [['dorsal', 'Dorsal'], ['trapecio', 'Romboides'], ['biceps', 'Bíceps']] },
  retraccion: { n: 'Retracción escapular', parte: 'brazo', ini: { brazoD: [-80, 0, 8], antebrazoD: [-10, 0, 0] }, fin: { brazoD: [-45, 0, 14], antebrazoD: [-80, 0, 0] }, fases: ['⬅️ Junta las escápulas tirando de los codos', '➡️ Vuelve despacio'], mus: [['trapecio', 'Romboides y trapecio medio'], ['dorsal', 'Dorsal']] },
}

/** Circunducción: cuatro posiciones del círculo (absolutas, eje a null = la de partida). */
const CIRCULOS: Record<string, PoseG[]> = {
  cadera_circ: [{ musloD: [-40, 0, 4] }, { musloD: [-20, 0, 34] }, { musloD: [18, 0, 18] }, { musloD: [-10, 0, -6] }],
  hombro_circ: [{ brazoD: [-90, 0, 10] }, { brazoD: [-170, 0, 20] }, { brazoD: [-40, 0, 95] }, { brazoD: [30, 0, 15] }],
  tobillo_circ: [{ pieD: [30, 0, 0] }, { pieD: [null, 0, 22] }, { pieD: [-20, 0, 0] }, { pieD: [null, 0, -22] }],
}
GESTOS_CIRC()
function GESTOS_CIRC() {
  GESTOS.cadera_circ = { n: 'Circunducción de cadera', parte: 'pierna', fin: {}, fases: ['🔄 Círculo con la pierna', ''], mus: [['gluteo', 'Glúteo'], ['aductores', 'Aductores']] }
  GESTOS.hombro_circ = { n: 'Circunducción de hombro', parte: 'brazo', fin: {}, fases: ['🔄 Círculo con el brazo', ''], mus: [['deltoides', 'Deltoides']] }
  GESTOS.tobillo_circ = { n: 'Circunducción de tobillo', parte: 'pierna', fin: {}, fases: ['🔄 Círculo con el pie', ''], mus: [['gemelos', 'Tobillo']] }
}

// ── MATERIAL ─────────────────────────────────────────────────────────────────
export const MATERIALES: [string, string][] = [['ninguno', 'Sin material'], ['mancuerna', 'Mancuerna'], ['kettlebell', 'Kettlebell'], ['barra', 'Barra'], ['disco', 'Disco'], ['goma', 'Goma'], ['polea', 'Polea'], ['fitball', 'Fitball (sentado encima)'], ['pelota', 'Pelota'], ['baston', 'Pica'], ['roller', 'Roller'], ['bosu', 'Bosu (de pie encima)']]
function propsDe(mat: string, parte: Parte, lados: string[], gesto: string, pelotaEn = 'rodillas'): Prop[] {
  if (mat === 'ninguno') return []
  if (parte === 'brazo') {
    const manos = lados.map(l => 'mano' + l)
    if ((mat === 'barra' || mat === 'disco' || mat === 'pelota' || mat === 'baston' || mat === 'roller') && manos.length === 2) return [{ tipo: mat as any, entre: ['manoD', 'manoI'] }]
    // La pica con una mano: de pie, como un bastón.
    if (mat === 'baston') return manos.map(m => ({ tipo: 'baston' as const, en: m, rot: [0, 90, 0] as [number, number, number] }))
    if (mat === 'roller' || mat === 'bosu' || mat === 'fitball') return []
    if (mat === 'goma' || mat === 'polea') {
      // Tira hacia donde vuelve el brazo: abajo en los que suben, delante y arriba en los que bajan.
      // La polea igual, con su torre en el punto de anclaje.
      const hacia: [number, number, number] = /rotext|abd_h/.test(gesto) ? [-60, 0, 30] : /aduc_h/.test(gesto) ? [80, 30, -40] : /aduc$/.test(gesto) ? [70, 80, -35] : /rotint/.test(gesto) ? [60, 0, 30] : /ext|aduc$/.test(gesto) ? [0, 60, 70] : [0, -80, 8]
      return manos.map(m => ({ tipo: mat, desde: m, hacia: m.endsWith('I') ? [-hacia[0], hacia[1], hacia[2]] as [number, number, number] : hacia }))
    }
    const tipo = mat === 'kettlebell' ? 'kettlebell' : 'mancuerna'
    return manos.map(m => ({ tipo, en: m }))
  }
  if (parte === 'pierna') {
    // Aducción con goma: tira desde fuera (anclada al lado). Abducción: banda entre las piernas.
    if (mat === 'goma' && /aduc/.test(gesto)) return lados.map(l => ({ tipo: 'goma', desde: 'pie' + l, hacia: [l === 'I' ? -80 : 80, 0, 0] as [number, number, number] }))
    if (mat === 'goma' && /abd/.test(gesto)) return [{ tipo: 'banda', entre: ['piernaD', 'piernaI'] }]
    // Inversión/eversión: la goma tira del pie hacia el lado contrario al movimiento.
    if (mat === 'goma' && /tobillo_(inv|ev)/.test(gesto)) return lados.map(l => { const x = (/inv/.test(gesto) ? 60 : -60) * (l === 'I' ? -1 : 1); return { tipo: 'goma' as const, desde: 'pie' + l, hacia: [x, 0, 10] as [number, number, number] } })
    if (mat === 'goma') return lados.map(l => ({ tipo: 'goma', desde: 'pie' + l, hacia: [0, 0, 70] as [number, number, number] }))
    // La pelota entre las rodillas (donde empieza la pierna) o entre los tobillos (el pie).
    if (mat === 'pelota') return [{ tipo: 'pelota', entre: pelotaEn === 'tobillos' ? ['pieD', 'pieI'] : ['piernaD', 'piernaI'] }]
    if (mat === 'roller') return [{ tipo: 'roller', bajo: 'pierna' + lados[0], clave: 0, hueco: 5 }]
    return []
  }
  if (parte === 'tronco' && /^(barra|pelota|kettlebell|disco|mancuerna|baston)$/.test(mat)) {
    // Lo que se sujeta con las dos manos al pecho (disco, kettlebell, pelota…).
    return [{ tipo: mat as any, entre: ['manoD', 'manoI'] }]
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
    { id: 'agarre', nombre: 'Agarre', opciones: [['normal', 'Normal'], ['supino', 'Palma arriba (supino)'], ['prono', 'Palma abajo (prono)']] },
    { id: 'pelota', nombre: 'Pelota (piernas)', opciones: [['rodillas', 'Entre las rodillas'], ['tobillos', 'Entre los tobillos']] },
    { id: 'sobre', nombre: 'Antebrazos sobre', opciones: [['nada', 'Nada'], ['cajon', 'El cajón']] },
  ],
  crear(p) {
    const g = GESTOS[p.gesto] || GESTOS.codo_flex
    const b = BASES[p.pos] || BASES.de_pie
    const porLados = g.parte === 'brazo' || g.parte === 'pierna'
    // De pie, las piernas van de una en una (con las dos a la vez no se sostiene).
    let lado = porLados ? (p.lado || 'bi') : 'bi'
    // Muñeca alterna no: en la sesión se hace con las dos (se cambió así).
    if (/^muneca/.test(p.gesto || '') && lado === 'alterno') lado = 'bi'
    // De pie, a cuatro patas o de rodillas, las piernas van de una en una: la otra sostiene.
    const sostiene = ['de_pie', 'cuadrupedia', 'rodillas'].includes(p.pos || 'de_pie')
    if (g.parte === 'pierna' && sostiene && lado === 'bi') lado = 'uni'
    const lados: ('D' | 'I')[] = !porLados ? ['D'] : lado === 'bi' ? ['D', 'I'] : ['D']
    const mat0 = p.mat || 'ninguno'
    // Tronco con material: se sujeta con las dos manos delante del pecho.
    const baseP: Pose = g.parte === 'tronco' && mat0 !== 'ninguno' ? une(b.p, sim('brazo', [-40, 0, 14]), sim('antebrazo', [-100, 0, 0])) : b.p
    let claves: Clave[]
    const circ = CIRCULOS[p.gesto || '']
    // Aguantar es siempre isométrico; respirar, lento.
    const iso = p.ritmo === 'iso' || p.gesto === 'aguanta'
    if (circ) {
      // CIRCUNDUCCIÓN: un círculo pasando por cuatro posiciones.
      const pts = circ.map(c => { let q = { ...baseP }; for (const l of lados) q = sobre(q, aplicaLado(c, l)); return q })
      claves = [...pts.map((q, k) => ({ t: k / pts.length, fase: k === 0 ? '🔄 Dibuja un círculo amplio y lento' : undefined, p: q })), { t: 1, p: pts[0] }]
    } else if (porLados && lado === 'alterno') {
      const d = poses(baseP, g, ['D']), i = poses(baseP, g, ['I'])
      claves = [{ t: 0, fase: g.fases[0], p: d.ini }, { t: .22, fase: g.fases[1], p: d.fin }, { t: .5, fase: g.fases[0] + ' (el otro)', p: i.ini }, { t: .72, fase: g.fases[1], p: i.fin }, { t: 1, p: d.ini }]
    } else {
      const { ini, fin } = poses(baseP, g, lados)
      claves = iso
        ? [{ t: 0, fase: '⏸️ Aguanta', p: fin }, { t: .5, p: une(fin, { pecho: [(fin.pecho?.[0] || 0) - 2, fin.pecho?.[1] || 0, fin.pecho?.[2] || 0] }) }, { t: 1, p: fin }]
        : [{ t: 0, fase: g.fases[0], p: ini }, { t: .45, fase: g.fases[1], p: fin }, { t: .55, fase: g.fases[1], p: fin }, { t: 1, p: ini }]
    }
    // AGARRE supino/prono: es la mano (palma arriba o abajo), no el cuerpo. Se gira el
    // antebrazo en todas las claves, dejando su flexión como esté.
    if (g.parte === 'brazo' && (p.agarre === 'supino' || p.agarre === 'prono') && p.gesto !== 'codo_supin') {
      // En la muñeca el giro es completo (palma arriba/abajo): si no, la flexión parece una desviación.
      const g90 = /^muneca/.test(p.gesto || '') ? 90 : 70
      const giro = p.agarre === 'supino' ? g90 : -g90
      const ls = lado === 'alterno' ? ['D', 'I'] : lados
      claves = claves.map(c => {
        const q = { ...c.p }
        for (const l of ls) {
          const v = q['antebrazo' + l] || [0, 0, 0]; q['antebrazo' + l] = [v[0], l === 'D' ? giro : -giro, v[2]]
          // Con el antebrazo girado, la flexo-extensión de la mano va en su otro eje (z):
          // en x saldría una desviación radial/cubital.
          const m = q['mano' + l]
          if (m && /^muneca/.test(p.gesto || '')) q['mano' + l] = [0, m[1], (l === 'D' ? 1 : -1) * SIGNO_MUNECA * m[0]]
        }
        return { ...c, p: q }
      })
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
    if (mat === 'bosu' && (p.pos || 'de_pie') === 'de_pie') apoyo = { ...apoyo, aY: 23.8 }
    return {
      dur: p.gesto === 'respira' ? 6 : iso ? 4 : circ ? 4 : lado === 'alterno' ? 5 : 3, claves, apoyo, suelo: b.suelo, cam: b.cam,
      // Sentado con fitball: encima del fitball en vez de la silla.
      props: [...(b.props || []).map(pr => pr.tipo === 'silla' && mat === 'fitball' ? { tipo: 'fitball' as const, bajo: 'cadera', clave: 0, hueco: 19 } : pr),
        ...propsDe(mat, g.parte, lado === 'alterno' ? ['D', 'I'] : lados, p.gesto || '', p.pelota),
        // Muñeca con los antebrazos apoyados en el cajón (la mano queda fuera del borde).
        ...(p.sobre === 'cajon' ? [{ tipo: 'cajon' as const, bajo: 'antebrazoD', clave: 0, hueco: 4, off: [-8, 0, -6] as [number, number, number] }] : []),
        // De pie sobre el bosu: el bosu bajo los pies que apoyan.
        ...(mat === 'bosu' && (p.pos || 'de_pie') === 'de_pie' ? [{ tipo: 'bosu' as const, bajo: apoyo.a[0], clave: 0, off: apoyo.a.length > 1 ? [-8, 0, 0] as [number, number, number] : undefined }] : [])],
      musculos: g.mus,
    }
  },
}

// ── MASAJE CON ROLLER O PELOTA ────────────────────────────────────────────────
// La postura según la zona, el roller (o la pelota) debajo de ella, y el cuerpo que va y
// viene encima rodando. Para pies, de pie o sentado rodando la planta.
const S_SUELO: Pose = une({ raiz: [-12, 0, 0], lumbar: [6, 0, 0], pecho: [6, 0, 0] }, sim('muslo', [-80, 0, 4]), sim('brazo', [28, 0, 14]))
const RODILLAS_ARRIBA: Pose = une(sim('muslo', [-60, 0, 6]), sim('pierna', [110, 0, 0]), sim('pie', [40, 0, 0]))
interface Zona { n: string, a: Pose, b: Pose, bajo: string, apoyo: Apoyo, suelo: boolean, cam: { alto?: number, dist?: number, y?: number }, mus: [string, string][], pared?: boolean, hueco?: number }
const ZONAS_MASAJE: Record<string, Zona> = {
  espalda: { n: 'Espalda', a: une({ raiz: [-80, 0, 0] }, RODILLAS_ARRIBA, sim('brazo', [-150, 0, 30]), sim('antebrazo', [-120, 0, 0])), b: une({ raiz: [-90, 0, 0] }, une(sim('muslo', [-40, 0, 6]), sim('pierna', [80, 0, 0]), sim('pie', [30, 0, 0])), sim('brazo', [-150, 0, 30]), sim('antebrazo', [-120, 0, 0])),
    bajo: 'pecho', apoyo: { a: ['pecho'], aY: 16 }, suelo: true, cam: { alto: 18, dist: 230, y: 16 }, mus: [['erectores', 'Espalda']], hueco: 6 },
  lumbar: { n: 'Lumbar', a: une({ raiz: [-80, 0, 0] }, RODILLAS_ARRIBA), b: une({ raiz: [-90, 0, 0] }, une(sim('muslo', [-40, 0, 6]), sim('pierna', [80, 0, 0]), sim('pie', [30, 0, 0]))),
    bajo: 'lumbar', apoyo: { a: ['lumbar'], aY: 16 }, suelo: true, cam: { alto: 18, dist: 230, y: 16 }, mus: [['erectores', 'Lumbar']], hueco: 6 },
  gluteo: { n: 'Glúteo', a: une(S_SUELO, { raiz: [-30, 0, 0] }, { musloD: [-70, 0, 4], piernaD: [100, 0, 0], musloI: [-90, 0, -20], piernaI: [100, 0, 0] }), b: une(S_SUELO, { raiz: [-42, 0, 0], musloD: [-80, 0, 4], piernaD: [110, 0, 0], musloI: [-100, 0, -20], piernaI: [110, 0, 0] }),
    bajo: 'cadera', apoyo: { a: ['cadera'], aY: 16 }, suelo: true, cam: { alto: 14, dist: 220, y: 16 }, mus: [['gluteo', 'Glúteo']], hueco: 6 },
  piernas_atras: { n: 'Isquios y gemelos', a: une(S_SUELO, sim('muslo', [-80, 0, 4]), sim('pierna', [0, 0, 0])), b: une(S_SUELO, { raiz: [-24, 0, 0] }, sim('muslo', [-70, 0, 4]), sim('pierna', [0, 0, 0])),
    bajo: 'piernaD', apoyo: { a: ['piernaD'], aY: 15 }, suelo: true, cam: { alto: 14, dist: 220, y: 16 }, mus: [['isquios', 'Isquiotibiales'], ['gemelos', 'Gemelos']], hueco: 5 },
  piernas_delante: { n: 'Cuádriceps y aductores', a: une({ raiz: [80, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [-80, 0, 10]), sim('antebrazo', [-90, 0, 0])), b: une({ raiz: [90, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [-50, 0, 10]), sim('antebrazo', [-110, 0, 0])),
    bajo: 'musloD', apoyo: { a: ['musloD'], aY: 15 }, suelo: true, cam: { alto: 18, dist: 230, y: 14 }, mus: [['cuadriceps', 'Cuádriceps'], ['aductores', 'Aductores']], hueco: 5 },
  // Aductores: boca abajo con la rodilla abierta hacia fuera y doblada (en rana), el roller
  // bajo la cara interna del muslo, a lo largo del cuerpo.
  aductores: { n: 'Aductores', a: une({ raiz: [86, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [-80, 0, 10]), sim('antebrazo', [-90, 0, 0]), { musloD: [-60, 0, 70], piernaD: [90, 0, 0] }),
    b: une({ raiz: [86, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [-60, 0, 10]), sim('antebrazo', [-100, 0, 0]), { musloD: [-70, 0, 55], piernaD: [95, 0, 0] }),
    bajo: 'musloD', apoyo: { a: ['musloD'], aY: 14 }, suelo: true, cam: { alto: 30, dist: 230, y: 14 }, mus: [['aductores', 'Aductores']], hueco: 5 },
  // Dorsal ancho: de costado, el roller bajo la axila y el brazo de abajo estirado por encima de la cabeza.
  dorsal: { n: 'Dorsal ancho (de costado)', a: une(BASES.lateral.p, { brazoI: [-175, 0, 0], antebrazoI: [0, 0, 0], musloD: [-40, 0, 0], piernaD: [70, 0, 0] }), b: une(BASES.lateral.p, { raiz: [0, 0, 84], brazoI: [-175, 0, 0], antebrazoI: [0, 0, 0], musloD: [-45, 0, 0], piernaD: [75, 0, 0] }),
    bajo: 'brazoI', apoyo: { a: ['brazoI'], aY: 15 }, suelo: true, cam: { alto: 22, dist: 230, y: 14 }, mus: [['dorsal', 'Dorsal ancho']], hueco: 5 },
  // Tibial anterior: a cuatro patas con las espinillas sobre el roller.
  tibial: { n: 'Tibial anterior', a: une(CUATRO, sim('pie', [60, 0, 0])), b: une(CUATRO, { raiz: [86, 0, 0] }, sim('muslo', [-80, 0, 0]), sim('pie', [60, 0, 0])),
    bajo: 'piernaD', apoyo: { a: ['piernaD', 'piernaI'], aY: 14, b: ['manoD', 'manoI'], bY: 2.2 }, suelo: true, cam: { alto: 22, dist: 220, y: 14 }, mus: [['gemelos', 'Tibial anterior']], hueco: 4 },
  pecho: { n: 'Pectoral y dorsal', a: une({ raiz: [86, 0, 0], cabeza: [-20, 0, 0] }, { brazoD: [-10, 0, 80], brazoI: [-80, 0, -10], antebrazoI: [-90, 0, 0] }), b: une({ raiz: [92, 0, 0], cabeza: [-20, 0, 0] }, { brazoD: [-10, 0, 100], brazoI: [-80, 0, -10], antebrazoI: [-90, 0, 0] }),
    bajo: 'pecho', apoyo: { a: ['pecho'], aY: 15 }, suelo: true, cam: { alto: 18, dist: 230, y: 14 }, mus: [['pectoral', 'Pectoral'], ['dorsal', 'Dorsal']], hueco: 5 },
  lado: { n: 'Lateral del muslo (TFL)', a: une(BASES.lateral.p, { musloD: [-40, 0, 0], piernaD: [70, 0, 0] }), b: une(BASES.lateral.p, { raiz: [0, 0, 84], musloD: [-50, 0, 0], piernaD: [80, 0, 0] }),
    bajo: 'musloI', apoyo: { a: ['musloI'], aY: 15 }, suelo: true, cam: { alto: 22, dist: 230, y: 12 }, mus: [['gluteo', 'TFL y cintilla']], hueco: 5 },
  cuello: { n: 'Cuello y trapecio (contra la pared)', a: sim('brazo', [0, 0, 8]), b: une(sim('muslo', [-30, 0, 4]), sim('pierna', [50, 0, 0]), sim('pie', [-20, 0, 0]), sim('brazo', [0, 0, 8])),
    bajo: 'pecho', apoyo: { a: ['pieD', 'pieI'] }, suelo: false, cam: { alto: 8, dist: 250, y: 45 }, mus: [['trapecio', 'Trapecio']], pared: true },
  pie: { n: 'Planta del pie', a: une(BASES.sentado.p, { musloD: [-80, 0, 10], piernaD: [70, 0, 0] }), b: une(BASES.sentado.p, { musloD: [-92, 0, 10], piernaD: [100, 0, 0] }),
    bajo: 'pieD', apoyo: { a: ['pieI'], aY: 3.8 }, suelo: false, cam: { alto: 8, dist: 250, y: 38 }, mus: [['gemelos', 'Fascia plantar']], hueco: 4 },
}
export const masaje: Movimiento = {
  id: 'masaje', nombre: 'Masaje con roller o pelota',
  params: [
    { id: 'zona', nombre: 'Zona', opciones: Object.entries(ZONAS_MASAJE).map(([k, z]) => [k, z.n]) },
    { id: 'con', nombre: 'Con', opciones: [['roller', 'Roller'], ['pelota', 'Pelota']] },
  ],
  crear(p) {
    const z = ZONAS_MASAJE[p.zona] || ZONAS_MASAJE.espalda
    const tipo = p.con === 'pelota' ? 'pelota' : 'roller'
    const props: Prop[] = z.pared
      ? [{ tipo: 'pared', bajo: 'pecho', clave: 0, off: [0, 0, -14], rot: [0, 0, 0] }, { tipo, en: 'pecho', off: [0, 4, -9] }]
      // De lado el muslo va a lo ancho: el roller se gira para quedar cruzado bajo él.
      : [{ tipo, bajo: z.bajo, clave: 0, hueco: z.hueco ?? 5, ...(p.zona === 'lado' || p.zona === 'aductores' || p.zona === 'dorsal' ? { rot: [0, 90, 0] as [number, number, number] } : {}), ...(p.zona === 'tibial' ? { off: [-8, 0, -12] as [number, number, number] } : {}) }]
    if (z.bajo === 'pieD') props.push(BASES.sentado.props![0])
    return {
      dur: 3.4, claves: [{ t: 0, fase: '↔️ Rueda despacio, buscando los puntos tensos', p: z.a }, { t: .5, p: z.b }, { t: 1, p: z.a }],
      apoyo: z.apoyo, suelo: z.suelo, cam: z.cam, props, musculos: z.mus,
    }
  },
}
/** Por el nombre: qué zona se masajea. */
export function zonaMasaje(nombre: string): string | null {
  const t = llano(nombre)
  if (!/masaje|rodillo plantar|roller|liberacion/.test(t)) return null
  if (/plantar|planta|pie/.test(t)) return 'pie'
  if (/cervical|trapecio/.test(t)) return 'cuello'
  if (/lumbar/.test(t)) return 'lumbar'
  if (/romboides|espalda/.test(t) && /pelota/.test(t)) return 'espalda'
  if (/dorsal ancho/.test(t)) return 'dorsal'
  if (/tibial/.test(t)) return 'tibial'
  if (/dorsal|pectoral/.test(t)) return 'pecho'
  if (/gluteo|piramidal/.test(t)) return 'gluteo'
  if (/isquio|gemelo|aquiles/.test(t)) return 'piernas_atras'
  if (/aductor/.test(t)) return 'aductores'
  if (/cuadriceps/.test(t)) return 'piernas_delante'
  if (/tfl|cintilla/.test(t)) return 'lado'
  if (/romboides|espalda/.test(t)) return 'espalda'
  return null
}

// ── ABDOMINALES Y CORE ───────────────────────────────────────────────────────
// Los abdominales no salen bien combinando postura × gesto (un crunch con las piernas a
// 90°, colgado de la barra o en polea son posturas enteras), así que van aparte: cada
// tipo es una animación completa y el nombre + las etiquetas de posición y material
// eligen cuál (ver coreDe). Boca arriba la cadera queda clavada al suelo.
const SUP: Pose = { raiz: [-90, 0, 0] }
const BR_NUCA: Pose = une(sim('brazo', [10, 0, 62]), sim('antebrazo', [-20, 0, 125]))
const BR_SUELO: Pose = sim('brazo', [0, 0, 18])
const BR_TECHO: Pose = sim('brazo', [-90, 0, 6])
const SUBE: Pose = { lumbar: [20, 0, 0], pecho: [18, 0, 0], cabeza: [14, 0, 0] }
/** Crunch girando: el hombro de un lado hacia la rodilla contraria. */
const SUBE_GIRO = (l: 'D' | 'I'): Pose => { const s = l === 'D' ? -1 : 1; return { lumbar: [18, 12 * s, 0], pecho: [16, 18 * s, 0], cabeza: [14, 6 * s, 0] } }
const PIERNA_ESTIRADA = (l: 'D' | 'I', alto = 20): Pose => ({ ['muslo' + l]: [-alto, 0, l === 'D' ? 4 : -4], ['pierna' + l]: [0, 0, 0], ['pie' + l]: [10, 0, 0] })
const RODILLA_90 = (l: 'D' | 'I'): Pose => ({ ['muslo' + l]: [-90, 0, l === 'D' ? 4 : -4], ['pierna' + l]: [90, 0, 0], ['pie' + l]: [0, 0, 0] })
const ARRODILLADO: Pose = une(sim('muslo', [0, 0, 4]), sim('pierna', [92, 0, 0]), sim('pie', [60, 0, 0]))
const CABALLERO: Pose = { musloD: [-90, 0, 6], piernaD: [90, 0, 0], pieD: [0, 0, 0], musloI: [8, 0, -4], piernaI: [84, 0, 0], pieI: [60, 0, 0] }

function repC(a: Pose, b: Pose, f1: string, f2: string, pausa = .1): Clave[] {
  return [{ t: 0, fase: f1, p: a }, { t: .45, fase: f2, p: b }, { t: .45 + pausa, fase: f2, p: b }, { t: 1, p: a }]
}
function alternaC(base: Pose, d: Pose, i: Pose, f1: string, f2: string): Clave[] {
  return [{ t: 0, fase: f1, p: base }, { t: .22, p: une(base, d) }, { t: .5, fase: f2, p: base }, { t: .72, p: une(base, i) }, { t: 1, p: base }]
}
function aguantaC(p: Pose, fase: string): Clave[] {
  const r = (k: number): Pose => ({ ...p, pecho: [(p.pecho?.[0] || 0) - k, p.pecho?.[1] || 0, p.pecho?.[2] || 0] })
  return [{ t: 0, fase, p: r(0) }, { t: .5, p: r(2.5) }, { t: 1, p: r(0) }]
}

const TIPOS_CORE: [string, string][] = [
  ['crunch', 'Crunch'], ['oblicuo', 'Crunch oblicuo alterno'], ['crisscross', 'Criss-cross (codo a la rodilla contraria, piernas a 90°)'], ['inverso', 'Crunch inverso (elevando caderas)'], ['almeja', 'Almeja (rodillas y pecho a la vez)'],
  ['roll_up', 'Roll up (subir hasta sentado)'], ['piernas_alternas', 'Estirar una pierna y otra desde 90°'], ['bicicleta', 'Bicicleta (pedalear: cadera y rodilla)'],
  ['piernas_45', 'Piernas estiradas a 45° (aguantar)'], ['piernas_45_aro', 'Piernas a 45° apretando un aro'], ['batida_45', 'Batida de piernas a 45° (solo cadera)'],
  ['hollow', 'Hollow / barquita (aguantar)'], ['hollow_rodillas', 'Hollow con rodillas dobladas'], ['hollow_balon', 'Hollow pasando el balón de manos a pies'], ['dead_bug', 'Dead bug (brazo y pierna contrarios)'],
  ['marcha', 'Subir una rodilla y otra (pies apoyados)'], ['elevacion_pierna', 'Elevar una pierna estirada'], ['abrazar', 'Abrazar las rodillas'],
  ['limpiaparabrisas', 'Rodillas de lado a lado'], ['hueco', 'Hacer y deshacer hueco (báscula de pelvis)'], ['activacion', 'Activación (aguantar)'],
  ['colgado_rodillas', 'Colgado: rodillas al pecho'], ['colgado_batida', 'Colgado: batida de piernas'], ['colgado_oblicuo', 'Colgado: rodillas a un lado y al otro'],
  ['colgado_bici', 'Colgado: bicicleta'], ['colgado_l', 'Colgado: piernas estiradas arriba (aguantar)'], ['almeja_estirada', 'Almeja con piernas estiradas (manos a los pies)'], ['crunch_abd', 'Crunch aguantando con plantas juntas y rodillas abiertas'],
  ['polea_crunch', 'Crunch de rodillas en polea'], ['sierra', 'Sierra (sentado en el suelo)'],
  ['rueda_rodillas', 'Rueda abdominal de rodillas'], ['rueda_pies', 'Rueda abdominal de pie'], ['fitball_rodillo', 'Rodar el fitball de rodillas'],
  ['oso', 'Plancha cuadrúpeda (rodillas elevadas)'], ['oso_pierna', 'Plancha cuadrúpeda estirando la pierna'], ['oso_hombro', 'Plancha cuadrúpeda tocando el hombro'],
  ['pallof', 'Press Pallof de pie'], ['pallof_caballero', 'Press Pallof en caballero'],
]
export const core: Movimiento = {
  id: 'core', nombre: 'Abdominales y core',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: TIPOS_CORE },
    { id: 'piernas', nombre: 'Piernas (boca arriba)', opciones: [['dobladas', 'Rodillas dobladas, pies apoyados'], ['90', 'Cadera y rodillas a 90°'], ['fitball', 'A 90° sobre el fitball'], ['estiradas', 'Estiradas'], ['verticales', 'Estiradas hacia el techo']] },
    { id: 'peso', nombre: 'Peso (crunch)', opciones: [['no', 'Sin peso'], ['si', 'Con peso (disco)']] },
    { id: 'tira', nombre: 'Tirando de (crunch)', opciones: [['no', 'Nada'], ['goma', 'Goma por detrás de la cabeza'], ['polea', 'Polea baja por detrás de la cabeza']] },
    { id: 'con', nombre: 'Con (Pallof)', opciones: [['goma', 'Goma'], ['polea', 'Polea']] },
  ],
  crear(p) {
    const tipo = p.tipo || 'crunch'
    const leg = p.piernas === '90' || p.piernas === 'fitball' ? PIERNAS_90 : p.piernas === 'verticales' ? une({ musloD: [-88, 0, 3], musloI: [-88, 0, -3] }, sim('pierna', [0, 0, 0]), sim('pie', [10, 0, 0])) : p.piernas === 'estiradas' ? {} : PIERNAS_DOBLADAS
    const SUELO_CAM = { alto: 22, dist: 230, y: 12 }
    const tumbado: Apoyo = { a: ['cadera'], aY: 8 }
    let claves: Clave[] = [], apoyo: Apoyo = tumbado, props: Prop[] = [], suelo = true, cam: { alto?: number, dist?: number, y?: number } = SUELO_CAM, dur = 3
    let mus: [string, string][] = [['core', 'Recto abdominal']]
    switch (tipo) {
      case 'crunch': {
        // Con las piernas hacia el techo, las manos (o el peso) suben hacia los pies; con peso
        // y piernas dobladas, el disco va sobre el pecho.
        const vert = p.piernas === 'verticales', peso = p.peso === 'si'
        const brazos = vert ? sim('brazo', [-95, 0, 6]) : peso ? une(sim('brazo', [-30, 0, 8]), sim('antebrazo', [-110, 0, 0])) : BR_NUCA
        const b = une(SUP, leg, brazos)
        claves = repC(b, une(b, SUBE, vert ? sim('brazo', [-80, 0, 6]) : {}), vert ? '⬆️ Despega los hombros, manos hacia los pies' : '⬆️ Despega los hombros, ombligo dentro', '⬇️ Baja despacio')
        if (peso) props = [{ tipo: 'disco', entre: ['manoD', 'manoI'] }]
        if (p.tira === 'goma' || p.tira === 'polea') props = [{ tipo: p.tira, desde: 'manoD', hacia: [0, -6, -70] }]
        if (p.piernas === 'fitball') props = [{ tipo: 'fitball', bajo: 'pieD', clave: 0, hueco: 12, off: [-8, 0, -6] }]
        break
      }
      case 'oblicuo': {
        const b = une(SUP, leg, p.peso === 'si' ? une(sim('brazo', [-30, 0, 8]), sim('antebrazo', [-110, 0, 0])) : BR_NUCA)
        if (p.peso === 'si') props = [{ tipo: 'disco', entre: ['manoD', 'manoI'] }]
        claves = alternaC(b, SUBE_GIRO('D'), SUBE_GIRO('I'), '↗️ Hombro hacia la rodilla contraria', '↖️ Ahora hacia el otro lado'); dur = 4.4
        mus = [['core', 'Oblicuos y recto abdominal']]; break
      }
      case 'crisscross': {
        // Piernas a 90°: el codo va a la rodilla contraria mientras la otra pierna se estira.
        const b = une(SUP, PIERNAS_90, BR_NUCA)
        claves = alternaC(b, une(SUBE_GIRO('D'), { musloI: [-118, 0, -4], piernaI: [110, 0, 0] }, PIERNA_ESTIRADA('D', 30)), une(SUBE_GIRO('I'), { musloD: [-118, 0, 4], piernaD: [110, 0, 0] }, PIERNA_ESTIRADA('I', 30)), '↗️ Codo a la rodilla contraria, estira la otra pierna', '↖️ Cambia de lado'); dur = 3.6
        mus = [['core', 'Oblicuos y recto abdominal'], ['cuadriceps', 'Psoas']]; break
      }
      case 'inverso': {
        // Desde 90°, las rodillas al pecho despegando la pelvis: lo que queda clavado es la espalda.
        const b = une(SUP, PIERNAS_90, BR_SUELO)
        claves = repC(b, une(b, { raiz: [-112, 0, 0], lumbar: [22, 0, 0] }, sim('muslo', [-112, 0, 4]), sim('pierna', [100, 0, 0])), '⬆️ Rodillas al pecho, despega la pelvis', '⬇️ Baja despacio sin dejar caer las piernas')
        apoyo = { a: ['pecho'], aY: 10 }; mus = [['core', 'Recto abdominal (parte baja)']]; break
      }
      case 'almeja': {
        const b = une(SUP, PIERNA_ESTIRADA('D', 20), PIERNA_ESTIRADA('I', 20), sim('brazo', [-160, 0, 8]))
        claves = repC(b, une(SUP, { lumbar: [30, 0, 0], pecho: [26, 0, 0], cabeza: [14, 0, 0] }, sim('muslo', [-118, 0, 6]), sim('pierna', [118, 0, 0]), sim('brazo', [-60, 0, 10])), '⬆️ Junta rodillas y pecho a la vez', '⬇️ Abre despacio'); dur = 3.2
        break
      }
      case 'roll_up': {
        // Las piernas siguen en el suelo mientras el tronco sube: muslo = −(raíz + 90).
        const b = une(SUP, sim('brazo', [-170, 0, 8]))
        const medio = une({ raiz: [-60, 0, 0], lumbar: [16, 0, 0], pecho: [14, 0, 0], cabeza: [10, 0, 0] }, sim('muslo', [-30, 0, 0]), sim('brazo', [-90, 0, 8]))
        const arriba = une({ raiz: [-20, 0, 0], lumbar: [26, 0, 0], pecho: [20, 0, 0], cabeza: [10, 0, 0] }, sim('muslo', [-70, 0, 0]), sim('brazo', [-70, 0, 8]))
        claves = [{ t: 0, fase: '⬆️ Sube vértebra a vértebra con los brazos delante', p: b }, { t: .25, p: medio }, { t: .45, p: arriba }, { t: .55, fase: '⬇️ Baja enrollando despacio', p: arriba }, { t: .78, p: medio }, { t: 1, p: b }]
        dur = 5; break
      }
      case 'piernas_alternas': {
        const b = une(SUP, PIERNAS_90, BR_SUELO)
        claves = alternaC(b, PIERNA_ESTIRADA('D', 25), PIERNA_ESTIRADA('I', 25), '➡️ Estira una pierna sin arquear la espalda', '➡️ Ahora la otra'); dur = 4
        mus = [['core', 'Core (transverso y recto)'], ['cuadriceps', 'Psoas']]; break
      }
      case 'bicicleta': {
        // Pedalear: una pierna se estira mientras la otra se dobla hacia el pecho, en círculo
        // (cadera y rodilla a la vez), sin que la lumbar se despegue.
        const b = une(SUP, BR_SUELO)
        const est = (l: 'D' | 'I'): Pose => ({ ['muslo' + l]: [-35, 0, l === 'D' ? 4 : -4], ['pierna' + l]: [10, 0, 0], ['pie' + l]: [10, 0, 0] })
        const dob = (l: 'D' | 'I'): Pose => ({ ['muslo' + l]: [-115, 0, l === 'D' ? 4 : -4], ['pierna' + l]: [120, 0, 0], ['pie' + l]: [0, 0, 0] })
        const med = (l: 'D' | 'I', arriba: boolean): Pose => ({ ['muslo' + l]: [arriba ? -95 : -70, 0, l === 'D' ? 4 : -4], ['pierna' + l]: [arriba ? 60 : 95, 0, 0], ['pie' + l]: [5, 0, 0] })
        claves = [{ t: 0, fase: '🚲 Pedalea: una pierna se estira y la otra se dobla', p: une(b, est('D'), dob('I')) }, { t: .25, p: une(b, med('D', false), med('I', true)) },
          { t: .5, fase: '🚲 Sin despegar la lumbar', p: une(b, dob('D'), est('I')) }, { t: .75, p: une(b, med('D', true), med('I', false)) }, { t: 1, p: une(b, est('D'), dob('I')) }]
        dur = 2.4; mus = [['core', 'Core (transverso y recto)'], ['cuadriceps', 'Psoas y cuádriceps']]; break
      }
      case 'piernas_45': case 'piernas_45_aro': {
        const aro = tipo === 'piernas_45_aro'
        const b = une(SUP, BR_SUELO, { musloD: [-45, 0, aro ? 7 : 3], musloI: [-45, 0, aro ? -7 : -3] }, sim('pierna', [0, 0, 0]), sim('pie', [10, 0, 0]))
        claves = aguantaC(b, aro ? '⏸️ Piernas a 45°, aprieta el aro con los tobillos' : '⏸️ Piernas a 45°, lumbar pegada al suelo'); dur = 4
        if (aro) props = [{ tipo: 'aro', entre: ['pieD', 'pieI'], rot: [0, 90, 0] }]
        mus = aro ? [['core', 'Core (antiextensión)'], ['cuadriceps', 'Psoas'], ['aductores', 'Aductores']] : [['core', 'Core (antiextensión)'], ['cuadriceps', 'Psoas']]; break
      }
      case 'batida_45': {
        // Solo se mueve la cadera: las rodillas siguen estiradas.
        const b = une(SUP, BR_SUELO, { musloD: [-45, 0, 3], musloI: [-45, 0, -3] }, sim('pierna', [0, 0, 0]), sim('pie', [10, 0, 0]))
        claves = alternaC(b, { musloD: [-58, 0, 3], musloI: [-32, 0, -3] }, { musloD: [-32, 0, 3], musloI: [-58, 0, -3] }, '↕️ Piernas estiradas, sube una y baja la otra', '↕️ Cortas y seguidas'); dur = 1.6
        mus = [['core', 'Core (antiextensión)'], ['cuadriceps', 'Psoas']]; break
      }
      case 'hollow': case 'hollow_rodillas': case 'hollow_balon': {
        // La barquita: hombros despegados, lumbar pegada, brazos por encima de la cabeza.
        const tronco: Pose = { lumbar: [10, 0, 0], pecho: [16, 0, 0], cabeza: [10, 0, 0] }
        const brazosArriba = sim('brazo', [-155, 0, 6])
        const piernasLargas = une({ musloD: [-25, 0, 3], musloI: [-25, 0, -3] }, sim('pierna', [0, 0, 0]), sim('pie', [10, 0, 0]))
        const hueco = une(SUP, tronco, brazosArriba, piernasLargas)
        if (tipo === 'hollow') claves = aguantaC(hueco, '⏸️ Hombros arriba, brazos y piernas largos, lumbar pegada')
        else if (tipo === 'hollow_rodillas') claves = aguantaC(une(SUP, tronco, brazosArriba, PIERNAS_90), '⏸️ Hombros arriba y rodillas dobladas, lumbar pegada')
        else {
          // Cadera y hombros: brazos y piernas suben a la vez, el balón pasa de manos a pies y vuelta.
          const cierra = une(SUP, tronco, { lumbar: [16, 0, 0], pecho: [22, 0, 0] }, sim('brazo', [-95, 0, 6]), { musloD: [-88, 0, 3], musloI: [-88, 0, -3] }, sim('pierna', [0, 0, 0]), sim('pie', [10, 0, 0]))
          claves = [{ t: 0, fase: '⬆️ Sube brazos y piernas, pasa el balón a los pies', p: hueco }, { t: .25, p: cierra }, { t: .5, fase: '⬇️ Baja a la barquita con el balón en los pies', p: hueco },
            { t: .62, fase: '⬆️ Sube otra vez y devuélvelo a las manos', p: hueco }, { t: .82, p: cierra }, { t: 1, p: hueco }]
          props = [{ tipo: 'fitball', ruta: [{ t: 0, entre: ['manoD', 'manoI'] }, { t: .25, entre: ['manoD', 'manoI'] }, { t: .3, entre: ['pieD', 'pieI'], off: [0, 0, 0] },
            { t: .82, entre: ['pieD', 'pieI'] }, { t: .87, entre: ['manoD', 'manoI'] }, { t: 1, entre: ['manoD', 'manoI'] }] }]
          dur = 5.2
        }
        if (tipo !== 'hollow_balon') dur = 4
        mus = tipo === 'hollow_balon' ? [['core', 'Core (antiextensión)'], ['cuadriceps', 'Psoas'], ['deltoides', 'Hombros']] : [['core', 'Core (antiextensión)'], ['cuadriceps', 'Psoas']]; break
      }
      case 'almeja_estirada': {
        // Brazos y piernas estirados se juntan por encima (manos hacia los pies).
        const b = une(SUP, sim('brazo', [-165, 0, 6]), { musloD: [-12, 0, 3], musloI: [-12, 0, -3] }, sim('pierna', [0, 0, 0]), sim('pie', [10, 0, 0]))
        const cierra = une(SUP, { lumbar: [30, 0, 0], pecho: [24, 0, 0], cabeza: [12, 0, 0] }, sim('brazo', [-80, 0, 6]), { musloD: [-75, 0, 3], musloI: [-75, 0, -3] }, sim('pierna', [0, 0, 0]), sim('pie', [10, 0, 0]))
        claves = repC(b, cierra, '⬆️ Sube tronco y piernas estirados, manos a los pies', '⬇️ Baja despacio sin apoyar del todo'); dur = 3
        apoyo = { a: ['cadera'], aY: 8 }; mus = [['core', 'Recto abdominal'], ['cuadriceps', 'Psoas']]; break
      }
      case 'crunch_abd': {
        // Plantas de los pies juntas y rodillas separadas; se aguanta arriba en el crunch.
        const mariposa = une(sim('muslo', [-38, 0, 42]), sim('pierna', [118, 0, 0]), sim('pie', [-10, 0, 0]))
        claves = aguantaC(une(SUP, mariposa, BR_NUCA, SUBE), '⏸️ Arriba, plantas juntas y rodillas abiertas'); dur = 4
        mus = [['core', 'Recto abdominal'], ['gluteo', 'Glúteo medio']]; break
      }
      case 'dead_bug': {
        const b = une(SUP, PIERNAS_90, BR_TECHO)
        claves = alternaC(b, une(PIERNA_ESTIRADA('D', 20), { brazoI: [-175, 0, -8] }), une(PIERNA_ESTIRADA('I', 20), { brazoD: [-175, 0, 8] }), '➡️ Estira brazo y pierna contrarios', '➡️ Ahora los otros dos'); dur = 4.4
        mus = [['core', 'Core (transverso y recto)'], ['cuadriceps', 'Psoas']]; break
      }
      case 'marcha': {
        const b = une(SUP, PIERNAS_DOBLADAS, BR_SUELO)
        claves = alternaC(b, RODILLA_90('D'), RODILLA_90('I'), '⬆️ Sube una rodilla sin mover la pelvis', '⬆️ Ahora la otra'); dur = 4
        mus = [['core', 'Transverso'], ['cuadriceps', 'Psoas']]; break
      }
      case 'elevacion_pierna': {
        const b = une(SUP, BR_SUELO)
        claves = repC(b, une(b, PIERNA_ESTIRADA('D', 70)), '⬆️ Sube la pierna estirada', '⬇️ Baja despacio sin tocar el suelo')
        mus = [['cuadriceps', 'Psoas y recto femoral'], ['core', 'Core']]; break
      }
      case 'abrazar': {
        const b = une(SUP, sim('muslo', [-128, 0, 8]), sim('pierna', [130, 0, 0]), sim('brazo', [-50, 0, 14]), sim('antebrazo', [-70, 0, 0]))
        claves = repC(b, une(b, sim('muslo', [-138, 0, 8]), { lumbar: [6, 0, 0], cabeza: [8, 0, 0] }), '🤲 Abraza las rodillas hacia el pecho', '😮‍💨 Suelta un poco, respira', .2); dur = 4.4
        mus = [['erectores', 'Lumbar (se estira)']]; break
      }
      case 'limpiaparabrisas': {
        const b = une(SUP, PIERNAS_DOBLADAS, sim('brazo', [0, 0, 70]))
        // Las rodillas caen hasta tocar el suelo de cada lado; la pelvis gira, la espalda alta no.
        const cae = (s: number): Pose => ({ musloD: [-34, 0, 6 + 62 * s], musloI: [-34, 0, -6 + 62 * s], lumbar: [0, -16 * s, 0] })
        claves = alternaC(b, cae(1), cae(-1), '↘️ Deja caer las rodillas a un lado', '↙️ Ahora al otro'); dur = 4.4
        mus = [['core', 'Oblicuos'], ['erectores', 'Lumbar']]; break
      }
      case 'hueco': {
        const b = une(SUP, PIERNAS_DOBLADAS, BR_SUELO)
        claves = repC(une(b, { lumbar: [-8, 0, 0] }), une(b, { lumbar: [8, 0, 0], raiz: [-84, 0, 0] }), '⬇️ Pega la lumbar al suelo', '⬆️ Haz hueco despacio', .15); dur = 3.4
        mus = [['core', 'Transverso'], ['erectores', 'Lumbar']]; break
      }
      case 'activacion': {
        claves = aguantaC(une(SUP, PIERNAS_DOBLADAS, BR_SUELO), '⏸️ Ombligo hacia dentro, respira sin soltar'); dur = 4
        mus = [['core', 'Transverso']]; break
      }
      case 'colgado_rodillas': case 'colgado_batida': case 'colgado_oblicuo': case 'colgado_bici': case 'colgado_l': {
        const b = BASES.colgado.p
        if (tipo === 'colgado_bici') {
          const d = une(b, { musloD: [-100, 0, 3], piernaD: [100, 0, 0], musloI: [-30, 0, -3], piernaI: [10, 0, 0] }), i = une(b, { musloI: [-100, 0, -3], piernaI: [100, 0, 0], musloD: [-30, 0, 3], piernaD: [10, 0, 0] })
          claves = [{ t: 0, fase: '🚲 Colgado, pedalea en el aire', p: d }, { t: .5, fase: '🚲 Sin balancearte', p: i }, { t: 1, p: d }]; dur = 1.8
        } else if (tipo === 'colgado_l') claves = aguantaC(une(b, sim('muslo', [-88, 0, 3]), sim('pierna', [0, 0, 0])), '⏸️ Piernas estiradas a la altura de la cadera')
        else if (tipo === 'colgado_rodillas') claves = repC(b, une(b, { raiz: [-14, 0, 0] }, sim('muslo', [-110, 0, 4]), sim('pierna', [100, 0, 0])), '⬆️ Rodillas al pecho, enrolla la pelvis', '⬇️ Baja despacio sin balancearte')
        else if (tipo === 'colgado_batida') {
          const arriba = une(b, sim('muslo', [-45, 0, 3]), sim('pierna', [0, 0, 0]))
          claves = alternaC(arriba, { musloD: [-65, 0, 3], musloI: [-25, 0, -3] }, { musloD: [-25, 0, 3], musloI: [-65, 0, -3] }, '↕️ Piernas estiradas, sube y baja una y otra', '↕️ Sin parar'); dur = 2.4
        } else {
          const sube = (s: number): Pose => une({ raiz: [-10, 26 * s, 0] }, sim('muslo', [-100, 0, 4]), sim('pierna', [100, 0, 0]))
          claves = alternaC(b, sube(1), sube(-1), '↗️ Rodillas arriba hacia un lado', '↖️ Ahora hacia el otro'); dur = 4.4
          mus = [['core', 'Oblicuos'], ['cuadriceps', 'Psoas']]
        }
        apoyo = BASES.colgado.apoyo; props = [BARRA_DOMINADAS]; suelo = false; cam = BASES.colgado.cam
        if (tipo !== 'colgado_oblicuo') mus = [['core', 'Recto abdominal'], ['cuadriceps', 'Psoas'], ['dorsal', 'Agarre y dorsal']]
        break
      }
      case 'polea_crunch': {
        // De rodillas, la cuerda junto a la cabeza y la polea arriba delante: el tronco baja
        // doblando la espalda (no la cadera: los muslos se quedan casi verticales).
        const manos = une(sim('brazo', [-150, 0, 24]), sim('antebrazo', [-135, 0, 0]))
        const b = une(ARRODILLADO, manos, { raiz: [10, 0, 0], musloD: [-10, 0, 4], musloI: [-10, 0, -4] })
        claves = repC(b, une(b, { raiz: [30, 0, 0], musloD: [-30, 0, 4], musloI: [-30, 0, -4], lumbar: [28, 0, 0], pecho: [22, 0, 0], cabeza: [8, 0, 0] }), '⬇️ Enrolla el tronco hacia las rodillas', '⬆️ Vuelve despacio')
        apoyo = { a: ['piernaD', 'piernaI'], aY: 3 }; cam = { alto: 10, dist: 260, y: 40 }
        props = [{ tipo: 'polea', desde: 'manoD', hacia: [-6, 70, 60] }]; break
      }
      case 'sierra': {
        const b = une({ raiz: [-10, 0, 0], lumbar: [4, 0, 0] }, sim('muslo', [-80, 0, 30]), sim('brazo', [0, 0, 88]))
        const gira = (s: number): Pose => ({ lumbar: [26, 30 * s, 0], pecho: [18, 20 * s, 0], raiz: [10, 0, 0], musloD: [-100, 0, 30], musloI: [-100, 0, -30] })
        claves = alternaC(b, gira(1), gira(-1), '↘️ Gira y lleva la mano al pie contrario', '↙️ Ahora al otro lado'); dur = 4.6
        apoyo = { a: ['cadera'], aY: 7 }; cam = { alto: 16, dist: 220, y: 16 }
        mus = [['core', 'Oblicuos'], ['erectores', 'Espalda'], ['isquios', 'Isquiotibiales (se estiran)']]; break
      }
      case 'rueda_rodillas': case 'rueda_pies': case 'fitball_rodillo': {
        const pies = tipo === 'rueda_pies', fit = tipo === 'fitball_rodillo'
        // Cerrado: la cadera doblada y los brazos abajo, a la rueda. Abierto: el cuerpo casi
        // en línea con los brazos por delante de la cabeza.
        const cerrado = pies
          ? une({ raiz: [70, 0, 0], cabeza: [-20, 0, 0] }, sim('muslo', [-70, 0, 2]), sim('pie', [-10, 0, 0]), sim('brazo', [-70, 0, 6]))
          : une(ARRODILLADO, { raiz: [60, 0, 0], cabeza: [-20, 0, 0] }, sim('muslo', [-50, 0, 4]), fit ? une(sim('brazo', [-40, 0, 10]), sim('antebrazo', [-80, 0, 0])) : sim('brazo', [-60, 0, 6]))
        const abierto = pies
          ? une({ raiz: [86, 0, 0], cabeza: [-30, 0, 0] }, sim('muslo', [-4, 0, 2]), sim('pie', [-10, 0, 0]), sim('brazo', [-166, 0, 6]))
          : une(ARRODILLADO, { raiz: [82, 0, 0], cabeza: [-30, 0, 0] }, sim('muslo', [-12, 0, 4]), fit ? une(sim('brazo', [-120, 0, 10]), sim('antebrazo', [-30, 0, 0])) : sim('brazo', [-160, 0, 6]))
        claves = repC(cerrado, abierto, '➡️ Rueda hacia delante sin arquear la espalda', '⬅️ Vuelve tirando del abdomen', .12); dur = 3.6
        apoyo = pies ? { a: ['pieD', 'pieI'], aY: 4, b: ['manoD', 'manoI'], bY: 9 } : fit ? { a: ['piernaD', 'piernaI'], aY: 3, b: ['antebrazoD', 'antebrazoI'], bY: 24 } : { a: ['piernaD', 'piernaI'], aY: 3, b: ['manoD', 'manoI'], bY: 9 }
        props = fit ? [{ tipo: 'fitball', entre: ['antebrazoD', 'antebrazoI'], off: [0, -15, 0] }] : [{ tipo: 'rueda', entre: ['manoD', 'manoI'], off: [0, -3, 0] }]
        cam = { alto: 14, dist: 240, y: 20 }; mus = [['core', 'Core (antiextensión)'], ['dorsal', 'Dorsal'], ['deltoides', 'Hombros']]; break
      }
      case 'oso': case 'oso_pierna': case 'oso_hombro': {
        // A cuatro patas con las rodillas a un palmo del suelo: apoyan las puntas y las manos.
        const b = une({ raiz: [90, 0, 0], cabeza: [-10, 0, 0] }, sim('muslo', [-84, 0, 2]), sim('pierna', [70, 0, 0]), sim('pie', [30, 0, 0]), sim('brazo', [-90, 0, 0]), sim('mano', [-90, 0, 0]))
        if (tipo === 'oso') claves = aguantaC(b, '⏸️ Rodillas a un palmo del suelo, espalda plana')
        else if (tipo === 'oso_pierna') claves = repC(b, une(b, { musloD: [0, 0, 2], piernaD: [0, 0, 0], pieD: [20, 0, 0] }), '➡️ Estira una pierna atrás sin girar la cadera', '⬅️ Vuelve sin apoyar la rodilla', .15)
        else claves = repC(b, une(b, { brazoD: [-40, 0, -40], antebrazoD: [-120, 0, 0], manoD: [0, 0, 0] }), '✋ Toca el hombro contrario sin mover la cadera', '⬇️ Apoya y aguanta', .15)
        apoyo = tipo === 'oso' ? { a: ['pieD', 'pieI'], aY: 2, b: ['manoD', 'manoI'], bY: 2.2 } : tipo === 'oso_pierna' ? { a: ['pieI'], aY: 2, b: ['manoD', 'manoI'], bY: 2.2 } : { a: ['pieD', 'pieI'], aY: 2, b: ['manoI'], bY: 2.2 }
        cam = { alto: 24, dist: 210, y: 16 }; dur = 3.6; mus = [['core', 'Core'], ['deltoides', 'Hombros'], ['cuadriceps', 'Cuádriceps']]; break
      }
      case 'pallof': case 'pallof_caballero': {
        const cab = tipo === 'pallof_caballero'
        const pecho = une(sim('brazo', [-30, 0, 8]), sim('antebrazo', [-110, 0, 0]))
        const fuera = une(sim('brazo', [-86, 0, 4]), sim('antebrazo', [-4, 0, 0]))
        const piernas = cab ? CABALLERO : une(sim('muslo', [-10, 0, 8]), sim('pierna', [14, 0, 0]), sim('pie', [-4, 0, 0]))
        claves = repC(une(piernas, pecho), une(piernas, fuera), '➡️ Empuja al frente sin dejar que te gire', '⬅️ Vuelve al pecho despacio', .25); dur = 3.8
        apoyo = cab ? { a: ['pieD', 'piernaI'], aY: 3 } : { a: ['pieD', 'pieI'] }; suelo = cab; cam = { alto: 10, dist: 260, y: cab ? 30 : 45 }
        props = [{ tipo: p.con === 'polea' ? 'polea' : 'goma', desde: 'manoD', hacia: [-90, 0, 10] }]
        mus = [['core', 'Oblicuos (antirrotación)'], ['deltoides', 'Hombros']]; break
      }
    }
    return { dur, claves, apoyo, suelo, cam, props, musculos: mus }
  },
}

/** Por el nombre y las etiquetas de posición y material: qué tipo de abdominal es (o null). */
export function coreDe(nombre: string, pos: string[], mat: string[]): Record<string, string> | null {
  const n = llano(nombre), ps = llano(pos.join(' ')), ms = llano(mat.join(' '))
  const supino = /supino|boca arriba/.test(ps)
  const piernas = /fitball/.test(ms) || /fitball/.test(n) ? 'fitball' : /piernas verticales/.test(n) ? 'verticales' : /piernas a 90/.test(ps) || /90/.test(n) ? '90' : 'dobladas'
  const r = (tipo: string, extra: Record<string, string> = {}) => ({ tipo, piernas, con: /polea/.test(ms) ? 'polea' : 'goma', peso: /con peso|y peso/.test(n) ? 'si' : 'no', tira: /con goma/.test(n) ? 'goma' : /polea baja/.test(n) ? 'polea' : 'no', ...extra })
  if (/suspendid|colgad/.test(ps + ' ' + n) && /abdominal|crunch|oblicu|batida/.test(n)) return r(/bicicleta/.test(n) ? 'colgado_bici' : /piernas estiradas/.test(n) ? 'colgado_l' : /batida/.test(n) ? 'colgado_batida' : /oblicu/.test(n) ? 'colgado_oblicuo' : 'colgado_rodillas')
  if (/polea/.test(ms + ' ' + n) && /crunch|abdominal/.test(n) && !/oblicu|polea baja/.test(n)) return r('polea_crunch')
  if (/almeja con piernas estiradas/.test(n)) return r('almeja_estirada')
  if (/crunch con abd?uc/.test(n)) return r('crunch_abd')
  if (/^rueda abdominal/.test(n)) return r(/sobre (los )?pies|de pie/.test(n) ? 'rueda_pies' : 'rueda_rodillas')
  if (/^rodillo de fitball/.test(n)) return r('fitball_rodillo')
  if (/^plancha cuadrupeda/.test(n)) return r(/pierna/.test(n) ? 'oso_pierna' : /hombro/.test(n) ? 'oso_hombro' : 'oso')
  if (/^press pallof/.test(n) && !/paso lateral/.test(n)) return r(/lunge|caballero/.test(n + ' ' + ps) ? 'pallof_caballero' : 'pallof')
  if (/^sierra$/.test(n)) return r('sierra')
  if (/^hollow/.test(n)) return r(/fitball|balon|pelota/.test(n) ? 'hollow_balon' : /rodillas dobladas/.test(n) ? 'hollow_rodillas' : 'hollow')
  if (/piernas (a )?45/.test(n)) return r(/batida/.test(n) ? 'batida_45' : /aro/.test(n) ? 'piernas_45_aro' : 'piernas_45')
  if (!supino) return null
  if (/^dead bug/.test(n)) return r('dead_bug')
  if (/^bicicleta/.test(n)) return r('bicicleta')
  if (/flexo.?extension de cadera/.test(n)) return r('piernas_alternas')
  if (/almeja/.test(n)) return r('almeja')
  if (/^roll ?up/.test(n)) return r('roll_up')
  if (/elevando (las )?caderas|crunch inverso/.test(n)) return r('inverso')
  if (/cris.?cros/.test(n)) return r('crisscross')
  if (/oblicuo/.test(n)) return r('oblicuo')
  if (/crunch/.test(n)) return r('crunch')
  if (/^activacion abdominal profunda con movimiento de pierna/.test(n)) return r('marcha')
  if (/^activacion abdominal profunda$/.test(n)) return r('activacion')
  if (/^elevacion de pierna extendida/.test(n)) return r('elevacion_pierna')
  if (/abrazar (las )?piernas/.test(n)) return r('abrazar')
  if (/^rotacion de cadera de lado a lado/.test(n)) return r('limpiaparabrisas')
  if (/^hacer y deshacer hueco$/.test(n)) return r('hueco')
  return null
}

// ── FLEXIONES DE BRAZOS (variantes) ──────────────────────────────────────────
// «Flexiones con rodillas apoyadas», «con pies elevados», «en pared» y «en suspensión»
// son nombres propios (no variantes de «Flexiones»), así que el generador las cogía como
// codo + prono: tumbado moviendo un brazo. Aquí, el empuje entero. En suspensión, muy
// inclinado = más horizontal = más difícil.
const FLEX_ARRIBA: Pose = une(sim('brazo', [-86, 0, 12]), sim('mano', [-86, 0, 0]))
const FLEX_ABAJO: Pose = une(sim('brazo', [-10, 0, 50]), sim('antebrazo', [-84, 0, 0]), sim('mano', [-86, 0, 0]))
export const flexionBrazos: Movimiento = {
  id: 'flexion_brazos', nombre: 'Flexiones de brazos (variantes)',
  params: [{ id: 'variante', nombre: 'Variante', opciones: [['suelo', 'En el suelo'], ['rodillas', 'Con las rodillas apoyadas'], ['pies_elevados', 'Con los pies elevados en cajón'],
    ['pared', 'En la pared'], ['susp_poco', 'En suspensión, poco inclinado'], ['susp', 'En suspensión'], ['susp_muy', 'En suspensión, muy inclinado']] }],
  crear(p) {
    const v = p.variante || 'suelo'
    const mus: [string, string][] = [['pectoral', 'Pectoral'], ['triceps', 'Tríceps'], ['deltoides', 'Deltoides anterior'], ['core', 'Core']]
    const fases: [string, string] = ['⬇️ Baja el pecho, cuerpo recto', '⬆️ Empuja']
    if (v === 'pared' || v.startsWith('susp')) {
      // De pie inclinado hacia delante, el cuerpo recto: la raíz inclina y los pies
      // compensan para quedar planos. Los brazos, horizontales respecto al suelo (con el tronco
      // inclinado hacia delante, el brazo sube lo que se inclina: −90 − inc).
      const inc = v === 'pared' ? 22 : v === 'susp_poco' ? 28 : v === 'susp' ? 42 : 56
      const cuerpo = (k: number): Pose => une({ raiz: [k, 0, 0], cabeza: [-k * .3, 0, 0] }, sim('pie', [-k, 0, 0]))
      const ar = une(cuerpo(inc), sim('brazo', [-90 - inc, 0, 10]))
      const ab = une(cuerpo(inc + 10), sim('brazo', [-20 - inc, 0, 46]), sim('antebrazo', [-100, 0, 0]))
      const props: Prop[] = v === 'pared'
        ? [{ tipo: 'pared', bajo: 'manoD', clave: 0, off: [-8, 0, 3], rot: [0, 0, 0] }]
        : [{ tipo: 'goma', desde: 'manoD', hacia: [-2, 170, 10] }, { tipo: 'goma', desde: 'manoI', hacia: [2, 170, 10] }]
      return { dur: 3, claves: [{ t: 0, fase: fases[0], p: ar }, { t: .45, fase: fases[1], p: ab }, { t: .55, fase: fases[1], p: ab }, { t: 1, p: ar }],
        apoyo: { a: ['pieD', 'pieI'] }, cam: { alto: 8, dist: 260, y: 40 }, props, musculos: mus }
    }
    const rod = v === 'rodillas'
    const piernas: Pose = rod ? sim('pierna', [90, 0, 0]) : {}
    const ar = une({ raiz: [90, 0, 0], cabeza: [-10, 0, 0] }, piernas, FLEX_ARRIBA)
    const ab = une({ raiz: [90, 0, 0], cabeza: [-10, 0, 0] }, piernas, FLEX_ABAJO)
    const elev = v === 'pies_elevados'
    return {
      dur: 3, claves: [{ t: 0, fase: fases[0], p: ar }, { t: .45, fase: fases[1], p: ab }, { t: .55, fase: fases[1], p: ab }, { t: 1, p: ar }], suelo: true, cam: { alto: 18, dist: 240, y: 18 },
      apoyo: { a: rod ? ['piernaD', 'piernaI'] : ['pieD', 'pieI'], aY: rod ? 3 : elev ? 42 : 9, b: ['manoD', 'manoI'], bY: 2.2 },
      props: elev ? [{ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 5, off: [-8, 0, -4] }] : [], musculos: mus,
    }
  },
}
/** Flexiones de brazos por el nombre (o null). */
export function flexionDe(nombre: string): Record<string, string> | null {
  const n = llano(nombre)
  if (!/^flexiones\b/.test(n)) return null
  if (/suspension/.test(n)) return { variante: /muy inclinad/.test(n) ? 'susp_muy' : /poco inclinad/.test(n) ? 'susp_poco' : 'susp' }
  if (/pared/.test(n)) return { variante: 'pared' }
  if (/pies elevados/.test(n)) return { variante: 'pies_elevados' }
  if (/rodillas/.test(n)) return { variante: 'rodillas' }
  return { variante: 'suelo' }
}

// ── VARIOS (diciembre 2026): los que no salen combinando postura × gesto ─────
// Remos apoyados, en suspensión e invertidos; saltos (al cajón, laterales, zancada con
// salto); sissy y curl nórdico; equilibrio en bosu; marchas y zancadas que se
// desplazan ('avance' + desplaza); báscula de pelvis; y otros sueltos. El nombre los elige
// (ver porNombre).
const PIES: Apoyo = { a: ['pieD', 'pieI'] }
const CAM_DE_PIE = { alto: 8, dist: 260, y: 45 }
const AGACHADO: Pose = une({ raiz: [25, 0, 0] }, sim('muslo', [-62, 0, 4]), sim('pierna', [72, 0, 0]), sim('pie', [-10, 0, 0]), sim('brazo', [30, 0, 10]))
const EN_AIRE: Pose = une(sim('muslo', [-40, 0, 4]), sim('pierna', [50, 0, 0]), sim('pie', [25, 0, 0]), sim('brazo', [-150, 0, 12]))
const av = (x: number, z: number, y = 0): Pose => ({ avance: [x, 0, z], alto: [y, 0, 0] })
/** Pelvis hacia delante y atrás (hacer y deshacer hueco): la pelvis gira y la lumbar y los
    muslos compensan, así el pecho y las piernas se quedan donde estaban. */
const pelvis = (base: Pose, d: number): Pose => {
  const q = { ...base }, r0 = base.raiz || [0, 0, 0]
  q.raiz = [r0[0] + d, r0[1], r0[2]]; q.lumbar = [(base.lumbar?.[0] || 0) - d, 0, 0]
  for (const l of ['D', 'I']) { const m = base['muslo' + l] || [0, 0, 0]; q['muslo' + l] = [m[0] - d, m[1], m[2]] }
  return q
}
const TIPOS_VARIOS: [string, string][] = [
  ['remo_pecho', 'Remo con el pecho apoyado en banco inclinado'], ['remo_susp', 'Remo en suspensión'], ['remo_invertido', 'Remo invertido (bajo la barra)'], ['remo_suelo', 'Remo sentado en el suelo con goma'],
  ['salto_cajon', 'Salto al cajón'], ['caida_cajon', 'Caída desde el cajón'], ['caida_lateral', 'Salto desde el cajón con salida lateral'], ['saltos_laterales', 'Saltos laterales'], ['saltos_frontales', 'Saltos adelante y atrás (con fitball)'], ['zancada_salto', 'Zancada con salto'],
  ['zancada_caminando', 'Zancadas caminando'], ['marcha', 'Marcha (se desplaza)'], ['pallof_paso', 'Press Pallof con paso lateral'],
  ['sissy', 'Sentadilla sissy'], ['nordico', 'Curl nórdico'], ['nordico_inverso', 'Curl nórdico de cuádriceps (hacia atrás)'],
  ['equilibrio', 'Equilibrio a una pierna'], ['muneca_pared', 'Extensión de muñeca contra la pared'], ['fitball_extension', 'Brazo y pierna sobre el fitball'],
  ['cadera_cajon', 'Rodilla al pecho con los pies en el cajón'], ['pelvis', 'Hacer y deshacer hueco (báscula de pelvis)'], ['deslizar_piernas', 'Deslizar las manos por las piernas'], ['hip_hike', 'Inclinación lateral de pelvis'],
]
export const varios: Movimiento = {
  id: 'varios', nombre: 'Otros (remos, saltos, equilibrio…)',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: TIPOS_VARIOS },
    { id: 'var', nombre: 'Variante', opciones: [['normal', 'Normal'], ['poco', 'Poco inclinado / parcial'], ['muy', 'Muy inclinado'], ['rodillas', 'Rodillas dobladas'], ['pies_elevados', 'Pies elevados'],
      ['talones', 'De talones'], ['puntas', 'De puntas'], ['tandem', 'En tándem'], ['banda', 'Con banda'], ['stick', 'Con pica'], ['bosu', 'En bosu'], ['aro', 'Apretando un aro'], ['bastones', 'Con bastones'],
      ['mancuernas', 'Con mancuernas'], ['barra', 'Con barra'], ['de_pie', 'De pie'], ['arrodillado', 'Arrodillado'], ['fitball', 'Sentado en fitball'], ['sentadilla', 'En sentadilla']] },
  ],
  crear(p) {
    const t = p.tipo || 'remo_pecho', v = p.var || 'normal'
    let claves: Clave[] = [], apoyo: Apoyo | undefined = PIES, props: Prop[] = [], suelo = false, cam: { alto?: number, dist?: number, y?: number } = CAM_DE_PIE, dur = 3, desplaza: number | undefined
    let mus: [string, string][] = [['core', 'Core']]
    const rep4 = (a: Pose, b: Pose, f1: string, f2: string, pausa = .1) => repC(a, b, f1, f2, pausa)
    switch (t) {
      case 'remo_pecho': {
        // Tumbado boca abajo en un banco inclinado, los brazos cuelgan y se tira con los codos.
        const b = une({ raiz: [50, 0, 0], cabeza: [-25, 0, 0] }, sim('muslo', [-6, 0, 6]), sim('pie', [-44, 0, 0]))
        claves = rep4(une(b, sim('brazo', [-55, 0, 8])), une(b, sim('brazo', [20, 0, 18]), sim('antebrazo', [-95, 0, 0])), '⬆️ Tira con los codos hacia atrás', '⬇️ Baja estirando los brazos')
        apoyo = { a: ['pieD', 'pieI'], aY: 4 }; cam = { alto: 10, dist: 260, y: 45 }
        // El banco inclinado es el del curl araña (pecho sobre el respaldo, pies en el suelo):
        // el banco plano girado se clavaba en el suelo.
        props = [{ tipo: 'maquina', modelo: 'romano45', bajo: 'pecho', clave: 0, hueco: 7, off: [0, 0, 2] }, ...(v === 'barra' ? [{ tipo: 'barra' as const, entre: ['manoD', 'manoI'] as [string, string] }] : [{ tipo: 'mancuerna' as const, en: 'manoD' }, { tipo: 'mancuerna' as const, en: 'manoI' }])]
        mus = [['dorsal', 'Dorsal'], ['trapecio', 'Romboides y trapecio'], ['biceps', 'Bíceps']]; break
      }
      case 'remo_susp': {
        // Echado hacia atrás colgado de las cinchas. Muy inclinado = más horizontal = más difícil.
        const inc = v === 'poco' ? 25 : v === 'muy' ? 55 : 40
        const cuerpo: Pose = une({ raiz: [-inc, 0, 0], cabeza: [inc * .3, 0, 0] }, sim('pie', [inc, 0, 0]))
        claves = rep4(une(cuerpo, sim('brazo', [-90, 0, 10])), une(cuerpo, { raiz: [-inc + 12, 0, 0] }, sim('brazo', [-15, 0, 30]), sim('antebrazo', [-120, 0, 0])), '⬅️ Tira del cuerpo hacia las manos, cuerpo recto', '➡️ Baja despacio')
        const r = rad(inc), L = 160, h: [number, number, number] = [0, Math.sin(r) * L, Math.cos(r) * L]
        props = [{ tipo: 'goma', desde: 'manoD', hacia: [-2, h[1], h[2]] }, { tipo: 'goma', desde: 'manoI', hacia: [2, h[1], h[2]] }]
        mus = [['dorsal', 'Dorsal'], ['trapecio', 'Romboides'], ['biceps', 'Bíceps'], ['core', 'Core']]; break
      }
      case 'remo_invertido': {
        // Boca arriba bajo la barra, el cuerpo recto (o rodillas dobladas, o pies en el cajón).
        const piernas: Pose = v === 'rodillas' ? une(sim('muslo', [-50, 0, 6]), sim('pierna', [95, 0, 0]), sim('pie', [-10, 0, 0])) : sim('pie', [-20, 0, 0])
        const b = une({ raiz: [-75, 0, 0], cabeza: [10, 0, 0] }, piernas)
        claves = rep4(une(b, sim('brazo', [-90, 0, 12])), une(b, sim('brazo', [-20, 0, 40]), sim('antebrazo', [-110, 0, 0])), '⬆️ Lleva el pecho a la barra', '⬇️ Baja con el cuerpo recto')
        apoyo = { a: ['pieD', 'pieI'], aY: v === 'pies_elevados' ? 44 : 4, b: ['manoD', 'manoI'], bY: 58 }; suelo = true; cam = { alto: 12, dist: 270, y: 40 }
        props = [BARRA_DOMINADAS, ...(v === 'pies_elevados' ? [{ tipo: 'cajon' as const, bajo: 'pieD', clave: 0, hueco: 4, off: [-8, 0, 0] as [number, number, number] }] : [])]
        mus = [['dorsal', 'Dorsal'], ['trapecio', 'Romboides'], ['biceps', 'Bíceps'], ['core', 'Core']]; break
      }
      case 'remo_suelo': {
        const b = BASES.suelo_sentado.p
        claves = rep4(une(b, sim('brazo', [-70, 0, 8])), une(b, sim('brazo', [25, 0, 14]), sim('antebrazo', [-100, 0, 0])), '⬅️ Tira de la goma con los codos pegados', '➡️ Estira despacio')
        apoyo = BASES.suelo_sentado.apoyo; suelo = true; cam = BASES.suelo_sentado.cam
        props = [{ tipo: 'banda', entre: ['manoD', 'pieD'] }, { tipo: 'banda', entre: ['manoI', 'pieI'] }]
        mus = [['dorsal', 'Dorsal'], ['trapecio', 'Romboides'], ['biceps', 'Bíceps']]; break
      }
      case 'salto_cajon': {
        claves = [{ t: 0, fase: '⬇️ Coge impulso', p: av(0, 0) }, { t: .18, p: une(AGACHADO, av(0, 0)) }, { t: .32, fase: '⬆️ Salta al cajón', p: une(EN_AIRE, av(0, 18, 30)) },
          { t: .45, fase: '⬇️ Cae suave sobre el cajón', p: une(AGACHADO, av(0, 36, 40)) }, { t: .62, p: av(0, 36, 40) }, { t: .82, fase: '🔙 Baja del cajón', p: une({ musloD: [-40, 0, 4], piernaD: [40, 0, 0] }, av(0, 18, 20)) }, { t: 1, p: av(0, 0) }]
        props = [{ tipo: 'cajon', bajo: 'pieD', clave: 3, hueco: 3, off: [-8, 0, 0] }]; dur = 3.4
        mus = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['gemelos', 'Gemelos']]; break
      }
      case 'caida_cajon': case 'caida_lateral': {
        const lat = t === 'caida_lateral', d = (k: number) => lat ? av(k, 0) : av(0, k)
        const ad = (k: number, y: number): Pose => lat ? av(k, 0, y) : av(0, k, y)
        claves = [{ t: 0, fase: '➡️ Da un paso fuera del cajón', p: ad(0, 40) }, { t: .2, p: une(EN_AIRE, ad(18, 22)) }, { t: .35, fase: '⬇️ Cae amortiguando, rodillas alineadas', p: une(AGACHADO, ad(36, 0)) },
          { t: .55, p: d(36) }, { t: .8, fase: '🔙 Vuelve a subir al cajón', p: une({ musloD: [-60, 0, 4], piernaD: [60, 0, 0] }, ad(18, 25)) }, { t: 1, p: ad(0, 40) }]
        props = [{ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 3, off: [-8, 0, 0] }]; dur = 3.4
        mus = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['gemelos', 'Gemelos']]; break
      }
      case 'saltos_laterales': case 'saltos_frontales': {
        const fr = t === 'saltos_frontales', d = (k: number, y = 0) => fr ? av(0, k, y) : av(k, 0, y)
        const brazos: Pose = fr ? une(sim('brazo', [-60, 0, 20]), sim('antebrazo', [-20, 0, 0])) : {}
        claves = [{ t: 0, fase: fr ? '⬆️ Salta adelante' : '➡️ Salta a un lado', p: une(brazos, d(0)) }, { t: .12, p: une(AGACHADO, brazos, d(0)) }, { t: .25, p: une(EN_AIRE, brazos, d(15, 15)) }, { t: .38, p: une(AGACHADO, brazos, d(30)) },
          { t: .5, fase: fr ? '⬆️ Y atrás' : '⬅️ Y al otro', p: une(brazos, d(30)) }, { t: .62, p: une(AGACHADO, brazos, d(30)) }, { t: .75, p: une(EN_AIRE, brazos, d(15, 15)) }, { t: .88, p: une(AGACHADO, brazos, d(0)) }, { t: 1, p: une(brazos, d(0)) }]
        if (fr) props = [{ tipo: 'fitball', entre: ['manoD', 'manoI'], off: [0, 0, 6] }]
        dur = 2.4; mus = [['cuadriceps', 'Cuádriceps'], ['gemelos', 'Gemelos'], ['gluteo', 'Glúteo']]; break
      }
      case 'zancada_salto': {
        const zD: Pose = { musloD: [-80, 0, 6], piernaD: [85, 0, 0], pieD: [-5, 0, 0], musloI: [22, 0, -6], piernaI: [82, 0, 0], pieI: [50, 0, 0], brazoD: [25, 0, 8], brazoI: [-40, 0, -8] }
        const zI: Pose = { musloI: [-80, 0, -6], piernaI: [85, 0, 0], pieI: [-5, 0, 0], musloD: [22, 0, 6], piernaD: [82, 0, 0], pieD: [50, 0, 0], brazoI: [25, 0, -8], brazoD: [-40, 0, 8] }
        const aire = une(sim('muslo', [-30, 0, 5]), sim('pierna', [40, 0, 0]), sim('brazo', [-60, 0, 10]), { alto: [22, 0, 0] })
        claves = [{ t: 0, fase: '⬆️ Salta y cambia de pierna en el aire', p: zD }, { t: .25, p: aire }, { t: .5, fase: '⬇️ Cae en zancada', p: zI }, { t: .75, p: aire }, { t: 1, p: zD }]
        apoyo = { a: ['pieD', 'pieI'], aY: 7 }; dur = 2; mus = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['gemelos', 'Gemelos']]; break
      }
      case 'zancada_caminando': {
        // Sin pies clavados: la cadera baja ('alto') y avanza ('avance'); cada repetición son dos zancadas.
        const zD: Pose = { musloD: [-75, 0, 6], piernaD: [80, 0, 0], pieD: [-5, 0, 0], musloI: [22, 0, -6], piernaI: [80, 0, 0], pieI: [45, 0, 0] }
        const zI: Pose = { musloI: [-75, 0, -6], piernaI: [80, 0, 0], pieI: [-5, 0, 0], musloD: [22, 0, 6], piernaD: [80, 0, 0], pieD: [45, 0, 0] }
        claves = [{ t: 0, fase: '🚶 Zancada adelante', p: av(0, 0) }, { t: .25, p: une(zD, av(0, 32, -28)) }, { t: .5, fase: '🚶 Y con la otra', p: av(0, 64) }, { t: .75, p: une(zI, av(0, 96, -28)) }, { t: 1, p: av(0, 128) }]
        if (v === 'mancuernas') props = [{ tipo: 'mancuerna', en: 'manoD' }, { tipo: 'mancuerna', en: 'manoI' }]
        apoyo = undefined; desplaza = 2; dur = 3.6; mus = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo']]; break
      }
      case 'marcha': {
        // Tándem: un pie justo delante del otro (talón con punta), en línea.
        const paso = v === 'tandem' ? 22 : v === 'talones' || v === 'puntas' ? 30 : 36
        const pies: Pose = v === 'talones' ? sim('pie', [-25, 0, 0]) : v === 'puntas' ? une(sim('pie', [28, 0, 0]), { alto: [6, 0, 0] }) : {}
        const z = v === 'tandem' ? 7 : 0
        const anda = (l: 'D' | 'I'): Pose => { const o = l === 'D' ? 'I' : 'D'; return une(pies, { ['muslo' + l]: [-28, 0, l === 'D' ? -z : z], ['pierna' + l]: [30, 0, 0], ['muslo' + o]: [14, 0, o === 'D' ? -z : z], ['brazo' + l]: [20, 0, 0], ['brazo' + o]: [-22, 0, 0] }) }
        const fase = v === 'talones' ? '🚶 Camina sobre los talones, puntas arriba' : v === 'puntas' ? '🚶 Camina de puntillas' : v === 'tandem' ? '🚶 Un pie justo delante del otro' : '🚶 Camina'
        claves = [{ t: 0, fase, p: une(pies, av(0, 0)) }, { t: .25, p: une(anda('D'), av(0, paso * .5)) }, { t: .5, p: une(pies, av(0, paso)) }, { t: .75, p: une(anda('I'), av(0, paso * 1.5)) }, { t: 1, p: une(pies, av(0, paso * 2)) }]
        apoyo = undefined; desplaza = 3; dur = 1.8; mus = v === 'talones' ? [['gemelos', 'Tibial anterior']] : v === 'puntas' ? [['gemelos', 'Gemelos']] : [['gluteo', 'Glúteo'], ['cuadriceps', 'Cuádriceps']]; break
      }
      case 'pallof_paso': {
        const brazos = une(sim('brazo', [-86, 0, 4]), sim('antebrazo', [-4, 0, 0]))
        const abre: Pose = une(brazos, { musloD: [-6, 0, 12], musloI: [-6, 0, -12] })
        claves = [{ t: 0, fase: '➡️ Paso al lado sin dejar que la goma te gire', p: une(brazos, av(0, 0)) }, { t: .25, p: une(abre, av(15, 0)) }, { t: .5, fase: '⬅️ Y vuelve', p: une(brazos, av(30, 0)) }, { t: .75, p: une(abre, av(15, 0)) }, { t: 1, p: une(brazos, av(0, 0)) }]
        apoyo = undefined; props = [{ tipo: 'goma', desde: 'manoD', hacia: [-90, 0, 10] }]; dur = 4
        mus = [['core', 'Oblicuos (antirrotación)'], ['gluteo', 'Glúteo medio']]; break
      }
      case 'sissy': {
        // Rodillas adelante y el cuerpo recto de rodillas a cabeza echado hacia atrás; de puntillas.
        const mano: Pose = v === 'stick' ? { brazoD: [-30, 0, 10], antebrazoD: [-40, 0, 0] } : {}
        const arriba = une(mano, v === 'stick' ? {} : { brazoD: [-90, 0, 8] })
        const abajo = une({ raiz: [-40, 0, 0], cabeza: [20, 0, 0] }, sim('pierna', [110, 0, 0]), sim('pie', [-28, 0, 0]), mano, v === 'stick' ? {} : { brazoD: [-50, 0, 8] })
        claves = rep4(arriba, abajo, '⬇️ Rodillas adelante, cuerpo recto hacia atrás', '⬆️ Sube sin doblar la cadera')
        props = v === 'stick' ? [{ tipo: 'baston', en: 'manoD', rot: [0, 90, 0] }] : [{ tipo: 'pared', bajo: 'manoD', clave: 0, off: [-8, 0, 3], rot: [0, 0, 0] }]
        dur = 3.4; mus = [['cuadriceps', 'Cuádriceps'], ['core', 'Core']]; break
      }
      case 'nordico': case 'nordico_inverso': {
        // De rodillas en el banco con los tobillos sujetos: el cuerpo entero (rodillas a cabeza)
        // se inclina; la cadera no se dobla. La pierna compensa para que la espinilla siga apoyada.
        const k = t === 'nordico_inverso' ? -35 : v === 'poco' ? 35 : 62
        const arriba = une(ARRODILLADO, sim('brazo', [-20, 0, 10]))
        const abajo = une(ARRODILLADO, { raiz: [k, 0, 0], cabeza: [-k * .3, 0, 0] }, sim('pierna', [92 - k, 0, 0]), sim('brazo', k > 0 ? [-70, 0, 12] : [-10, 0, 10]))
        claves = rep4(arriba, abajo, k > 0 ? '⬇️ Baja despacio con el cuerpo recto' : '⬅️ Échate atrás con el cuerpo recto', '⬆️ Vuelve tirando de los isquios', .08)
        apoyo = { a: ['piernaD', 'piernaI'], aY: 30 }; cam = { alto: 10, dist: 260, y: 40 }
        props = [{ tipo: 'banco', bajo: 'piernaD', clave: 0, hueco: 3, off: [-8, 0, -14] }, ...(v === 'banda' ? [{ tipo: 'goma' as const, desde: 'pecho', hacia: [0, 90, 90] as [number, number, number] }] : [])]
        mus = t === 'nordico_inverso' ? [['cuadriceps', 'Cuádriceps']] : [['isquios', 'Isquiotibiales'], ['gluteo', 'Glúteo']]; dur = 4; break
      }
      case 'equilibrio': {
        const dos = v === 'aro'
        const libre: Pose = dos ? {} : v === 'banda' ? { musloI: [-8, 0, -16], piernaI: [20, 0, 0] } : { musloI: [-30, 0, -4], piernaI: [50, 0, 0] }
        const brazos: Pose = v === 'bastones' ? une(sim('brazo', [-20, 0, 14]), sim('antebrazo', [-60, 0, 0])) : sim('brazo', [0, 0, 20])
        const b = une(libre, brazos)
        claves = [{ t: 0, fase: dos ? '⏸️ Aprieta el aro con los tobillos y aguanta' : '⏸️ Aguanta en equilibrio', p: une(b, { pecho: [0, 0, 2] }) }, { t: .5, p: une(b, { pecho: [0, 0, -2], raiz: [0, 0, 1.5] }) }, { t: 1, p: une(b, { pecho: [0, 0, 2] }) }]
        apoyo = dos ? PIES : { a: ['pieD'], aY: v === 'bosu' ? 23.8 : undefined }; dur = 4
        if (v === 'bosu') props = [{ tipo: 'bosu', bajo: 'pieD', clave: 0 }]
        if (v === 'aro') props = [{ tipo: 'aro', entre: ['pieD', 'pieI'], rot: [0, 90, 0] }]
        // Mini band rodeando los dos tobillos (la pierna libre tira de ella hacia fuera).
        if (v === 'banda') props = [{ tipo: 'banda', entre: ['pieD', 'pieI'] }]
        if (v === 'bastones') props = [{ tipo: 'baston', en: 'manoD', rot: [0, 90, 0] }, { tipo: 'baston', en: 'manoI', rot: [0, 90, 0] }]
        mus = [['gemelos', 'Tobillo (peroneos y tibiales)'], ['gluteo', 'Glúteo medio'], ['core', 'Core']]; break
      }
      case 'muneca_pared': {
        const b: Pose = { brazoD: [-90, 0, 6], antebrazoD: [0, 0, 0], manoD: [80, 0, 0] }
        claves = aguantaC(b, '⏸️ Palma contra la pared, brazo estirado'); dur = 4
        props = [{ tipo: 'pared', bajo: 'manoD', clave: 0, off: [-8, 0, 4], rot: [0, 0, 0] }]
        mus = [['biceps', 'Flexores del antebrazo (se estiran)']]; break
      }
      case 'fitball_extension': {
        // Boca abajo sobre el fitball, manos y pies en el suelo; se estiran brazo y pierna del mismo lado.
        const b = une({ raiz: [78, 0, 0], cabeza: [-15, 0, 0] }, sim('muslo', [8, 0, 6]), sim('pie', [-60, 0, 0]), sim('brazo', [-78, 0, 6]), sim('mano', [-80, 0, 0]))
        claves = rep4(b, une(b, { brazoD: [-170, 0, 10], manoD: [0, 0, 0], musloD: [-12, 0, 6], pieD: [0, 0, 0] }), '➡️ Estira brazo y pierna del mismo lado', '⏸️ Aguanta sin rodar', .25)
        apoyo = { a: ['pieI'], aY: 3, b: ['manoI'], bY: 2.2 }; suelo = true; cam = { alto: 18, dist: 230, y: 20 }
        props = [{ tipo: 'fitball', bajo: 'cadera', clave: 0, hueco: 22 }]; dur = 4
        mus = [['erectores', 'Erectores'], ['gluteo', 'Glúteo'], ['core', 'Core']]; break
      }
      case 'cadera_cajon': {
        const b = une(SUP, PIERNAS_90, BR_SUELO)
        claves = alternaC(b, { musloD: [-122, 0, 4], piernaD: [110, 0, 0] }, { musloI: [-122, 0, -4], piernaI: [110, 0, 0] }, '⬆️ Rodilla al pecho', '⬆️ Ahora la otra')
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 20, dist: 230, y: 14 }
        props = [{ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 6, off: [-8, 0, -4] }]; dur = 4
        mus = [['cuadriceps', 'Psoas'], ['core', 'Core']]; break
      }
      case 'pelvis': {
        const base: Pose = v === 'arrodillado' ? ARRODILLADO : v === 'fitball' ? BASES.sentado.p : v === 'sentadilla' ? une({ raiz: [22, 0, 0] }, sim('muslo', [-78, 0, 6]), sim('pierna', [84, 0, 0]), sim('pie', [-6, 0, 0])) : {}
        claves = rep4(pelvis(base, 12), pelvis(base, -12), '⬆️ Saca el culo (haz hueco en la lumbar)', '⬇️ Mete el culo (aplana la lumbar)', .15); dur = 3.6
        apoyo = v === 'arrodillado' ? { a: ['piernaD', 'piernaI'], aY: 3 } : v === 'fitball' ? BASES.sentado.apoyo : PIES
        suelo = v === 'arrodillado'
        if (v === 'fitball') props = [{ tipo: 'fitball', bajo: 'cadera', clave: 0, hueco: 19 }]
        mus = [['core', 'Transverso'], ['erectores', 'Lumbar']]; break
      }
      case 'deslizar_piernas': {
        const b = BASES.sentado.p
        claves = rep4(une(b, sim('brazo', [-22, 0, 10]), sim('antebrazo', [-62, 0, 0])), une(b, { lumbar: [14, 0, 0], pecho: [10, 0, 0] }, sim('brazo', [-58, 0, 10]), sim('antebrazo', [-22, 0, 0])), '➡️ Desliza las manos hacia las rodillas', '⬅️ Vuelve despacio')
        apoyo = BASES.sentado.apoyo; cam = BASES.sentado.cam; props = [...(BASES.sentado.props || [])]
        mus = [['deltoides', 'Hombros'], ['core', 'Tronco']]; break
      }
      case 'hip_hike': {
        // La pelvis sube de un lado (la pierna de ese lado se acorta); el tronco no se mueve.
        const h = (s: number): Pose => ({ raiz: [-90, 0, 8 * s], lumbar: [0, 0, -8 * s], musloD: [0, 0, 4 - 8 * s], musloI: [0, 0, -4 - 8 * s] })
        claves = [{ t: 0, fase: '↕️ Sube la cadera de un lado, acortando la pierna', p: h(0) }, { t: .25, p: h(1) }, { t: .5, fase: '↕️ Ahora del otro', p: h(0) }, { t: .75, p: h(-1) }, { t: 1, p: h(0) }]
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 30, dist: 230, y: 12 }; dur = 4
        mus = [['core', 'Cuadrado lumbar y oblicuos']]; break
      }
    }
    return { dur, claves, apoyo, suelo, cam, props, musculos: mus, ...(desplaza ? { desplaza } : {}) }
  },
}
const rad = (g: number) => g * Math.PI / 180

/** Por el nombre: los que tienen animación propia (existente o de `varios`). null si ninguno. */
export function porNombre(nombre: string, mat: string[]): { mov: string, p: Record<string, string> } | null {
  const n = llano(nombre), ms = llano(mat.join(' '))
  const V = (tipo: string, v = 'normal') => ({ mov: 'varios', p: { tipo, var: v } })
  const mancu = /mancuerna/.test(ms) ? 'mancuernas' : 'ninguna'
  const inc = /muy inclinad/.test(n) ? 'muy' : /poco inclinad/.test(n) ? 'poco' : 'normal'
  if (/^zancada atras con barra/.test(n)) return { mov: 'zancada', p: { tipo: 'atras', carga: 'barra_trasera' } }
  if (/^zancada atras con deslizador/.test(n)) return { mov: 'zancada', p: { tipo: 'deslizador_atras', carga: 'ninguna' } }
  if (/^zancada atras/.test(n)) return { mov: 'zancada', p: { tipo: 'atras', carga: mancu } }
  if (/^zancada en el sitio/.test(n)) return { mov: 'zancada', p: { tipo: 'estatica', carga: mancu } }
  if (/^zancada caminando/.test(n)) return V('zancada_caminando', mancu === 'mancuernas' ? 'mancuernas' : 'normal')
  if (/^zancada con salto/.test(n)) return V('zancada_salto')
  if (/^sentadilla en pared/.test(n)) return { mov: 'sentadilla', p: { tipo: 'pared_iso', pelota: /aro/.test(n + ' ' + ms) ? 'aro' : /pelota/.test(n + ' ' + ms) ? 'si' : 'no' } }
  if (/^remo en banco/.test(n)) return { mov: 'remo', p: { tipo: 'una_mano' } }
  if (/^remo con mancuerna/.test(n)) return { mov: 'remo', p: { tipo: 'mancuernas' } }
  if (/^remo apoyando el pecho/.test(n)) return V('remo_pecho', /barra/.test(n + ' ' + ms) && !/mancuerna/.test(n) ? 'barra' : 'mancuernas')
  if (/^remo en suspension/.test(n)) return V('remo_susp', inc)
  if (/^remo invertido/.test(n)) return V('remo_invertido', /rodillas/.test(n) ? 'rodillas' : /pies elevados/.test(n) ? 'pies_elevados' : 'normal')
  if (/^remo sentado con goma/.test(n)) return V('remo_suelo')
  if (/^(salto al cajon|multisaltos)/.test(n)) return V('salto_cajon')
  if (/^caida controlada desde el cajon/.test(n)) return V('caida_cajon')
  if (/^salto desde el cajon con salida lateral/.test(n)) return V('caida_lateral')
  if (/^saltos laterales/.test(n)) return V('saltos_laterales')
  if (/^saltos frontales/.test(n)) return V('saltos_frontales')
  if (/^sentadilla sissy/.test(n)) return V('sissy', /stick|pica/.test(n + ' ' + ms) ? 'stick' : 'normal')
  if (/^curl nordico de cuadriceps/.test(n)) return V('nordico_inverso')
  if (/^curl nordico/.test(n)) return V('nordico', /banda/.test(n) ? 'banda' : /parcial/.test(n) ? 'poco' : 'normal')
  if (/^equilibrio en bosu/.test(n)) return V('equilibrio', 'bosu')
  if (/^equilibrio apretando aro/.test(n)) return V('equilibrio', 'aro')
  if (/^equilibrio con bastones/.test(n)) return V('equilibrio', 'bastones')
  if (/^equilibrio unipodal.*mini ?band/.test(n)) return V('equilibrio', 'banda')
  if (/^extension de muneca en pared/.test(n)) return V('muneca_pared')
  if (/^extension de pierna y brazo del mismo lado sobre fitball/.test(n)) return V('fitball_extension')
  if (/^flexion de cadera con pies en cajon/.test(n)) return V('cadera_cajon')
  if (/^hacer y deshacer hueco (arrodillado|en bipedestacion|en fitball|en sentadilla)/.test(n)) return V('pelvis', /arrodillado/.test(n) ? 'arrodillado' : /fitball/.test(n) ? 'fitball' : /sentadilla/.test(n) ? 'sentadilla' : 'de_pie')
  if (/^marcha de talones/.test(n)) return V('marcha', 'talones')
  if (/^marcha de puntas/.test(n)) return V('marcha', 'puntas')
  if (/^marcha en tandem/.test(n)) return V('marcha', 'tandem')
  if (/^marcha( con obstaculos.*)?$/.test(n)) return V('marcha')
  if (/^marcha lateral \(monster walk\)/.test(n)) return { mov: 'marcha_lateral', p: { banda: /tobillo/.test(n) ? 'tobillos' : 'rodillas' } }
  if (/^press pallof con paso lateral/.test(n)) return V('pallof_paso')
  if (/^deslizar las manos por las piernas/.test(n)) return V('deslizar_piernas')
  if (/^inclinacion lateral de pelvis/.test(n)) return V('hip_hike')
  return null
}

// ── PATRONES COMPLETOS (diciembre 2026, 2ª tanda) ────────────────────────────
// Ejercicios con un patrón propio que no sale de combinar gestos: burpee, arrancada,
// cargada, thruster, landmine, boxeo, lanzamientos, fondos, Copenhague, pullover…
const CAB: Pose = { musloD: [-90, 0, 6], piernaD: [90, 0, 0], pieD: [0, 0, 0], musloI: [8, 0, -4], piernaI: [84, 0, 0], pieI: [60, 0, 0] }
const SEMI: Pose = une({ raiz: [22, 0, 0] }, sim('muslo', [-80, 0, 8]), sim('pierna', [86, 0, 0]), sim('pie', [-6, 0, 0]))
const SENTADILLA_ABAJO: Pose = une({ raiz: [30, 0, 0], cabeza: [-20, 0, 0] }, sim('muslo', [-112, 0, 12]), sim('pierna', [118, 0, 0]), sim('pie', [-6, 0, 0]))
const MANOS_HOMBRO: Pose = une(sim('brazo', [-40, 0, 30]), sim('antebrazo', [-140, 0, 0]))
const MANOS_ARRIBA: Pose = une(sim('brazo', [-170, 0, 12]), sim('antebrazo', [-5, 0, 0]))
/** La barra del landmine: de las manos a su anclaje en el suelo, delante. */
/** Sentado en los talones con el tronco doblado sobre los muslos y los brazos estirados delante
    en el suelo (postura del niño). Muslo = −90 − raíz (hacia delante); la pierna, doblada del todo. */
// Sentado sobre los talones (postura del niño): la cadera encima de los talones, las
// espinillas en el suelo y el tronco sobre los muslos. Antes los muslos quedaban en
// horizontal a la altura de la cadera y las piernas salían dobladas por encima del cuerpo.
const TALONES: Pose = une({ raiz: [80, 0, 0], lumbar: [20, 0, 0], pecho: [15, 0, 0], cabeza: [-6, 0, 0] }, sim('muslo', [-135, 0, 8]), sim('pierna', [150, 0, 0]), sim('pie', [60, 0, 0]), sim('brazo', [-190, 0, 10]))
const LANDMINE = (mano = 'manoD', x = -8): Prop => ({ tipo: 'cuerda', desde: mano, hacia: [x, -100, 115] })
const TIPOS_PATRON: [string, string][] = [
  ['burpee', 'Burpee'], ['thruster', 'Sentadilla con press de hombro'], ['arrancada', 'Arrancada con mancuerna'], ['cargada', 'Cargada con mancuerna'], ['cargada_press', 'Cargada y press'],
  ['landmine_sentadilla', 'Sentadilla landmine'], ['landmine_giro', 'Sentadilla landmine con giro'], ['landmine_press', 'Press de hombro en landmine'],
  ['boxeador', 'Boxeador (golpes alternos)'], ['lanzar', 'Lanzar la pelota contra la pared'], ['botar', 'Botar la pelota'], ['marcha_lateral', 'Marcha lateral con mini band (se desplaza)'],
  ['curl_femoral_polea', 'Curl femoral de pie en polea'], ['ecom', 'Estiramiento del ECOM'], ['cervical_pared', 'Estiramiento cervical con la palma en la pared'], ['retraccion_pared', 'Retracción cervical contra la pared'],
  ['dorsal_pelota', 'Estiramiento dorsal de lado sobre la pelota'], ['lunge_tobillo', 'Lunge de tobillo (caballero)'], ['rodilla_fitball_pared', 'Extensión de rodilla de pie con fitball en la pared'],
  ['press_pecho_pelota', 'Press de pecho apretando pelota con las rodillas'], ['abd_hombro_pica', 'Abducción de hombro con pica (un brazo empuja al otro)'],
  ['isquio_banda', 'Estiramiento de isquios con banda'], ['skipping', 'Skipping con pica'], ['curl_arana', 'Curl araña en banco inclinado'], ['cuadriceps_roller', 'Extensión de cuádriceps sentado con roller y kettlebell'],
  ['toracica_roller', 'Extensión torácica sobre el roller'], ['rotacion_deslizador', 'Rotación de cadera de pie con deslizador'], ['fondos', 'Fondos en banco'],
  ['copenhague', 'Plancha Copenhague'], ['pullover', 'Pullover tumbado'], ['almeja', 'Almeja (abducción de cadera de lado)'], ['talones_sentadilla', 'Elevación de talones en sentadilla'],
  ['postural', 'Trabajo postural (pelvis neutra y sacar el pecho)'], ['cuadriceps_est', 'Estiramiento de cuádriceps (mano al pie)'], ['elevador', 'Estiramiento del elevador de la escápula'],
  ['triceps_goma', 'Extensión de tríceps con goma (anclada arriba)'], ['empuje_fitball', 'Empuje frontal sobre fitball en la pared'], ['sentadilla_cinchas', 'Sentadilla con cinchas de suspensión'],
  ['mariposa', 'Estiramiento mariposa'], ['flexion_tronco', 'Flexión de tronco de pie (manos al suelo)'], ['abductor_aro', 'Estiramiento de abductor con aro (tumbado)'], ['abductor_pie', 'Estiramiento de abductor de pie (piernas cruzadas)'],
  ['psoas_rotacion', 'Psoas en caballero con rotación de tronco'], ['rodilla_aro', 'Flexo-extensión de rodilla con aro (cadera a 90°)'],
  ['abrazo_bebe', 'Abrazo al bebé (sentadilla isométrica en la pared)'], ['libro', 'Apertura en libro'], ['caida_talones', 'Caída de talones en escalón'], ['mesa', 'Deslizar la mano por la mesa'],
  ['cervical_iso', 'Estabilización cervical (la mano hace resistencia)'], ['muneca_estira', 'Estiramiento de muñeca'], ['tke', 'Extensión terminal de rodilla con goma'], ['flexion_activa', 'Flexión de rodilla abrazando la pierna'],
  ['fitball_rodilla_goma', 'Flexión de rodilla sentado en fitball con goma'], ['fitball_prono_rodilla', 'Flexión de rodilla boca abajo sobre el fitball'], ['muneca_pasiva', 'Flexo-extensión de muñeca pasiva'],
  ['muneca_roller', 'Enrollar el peso con la pica (muñecas)'], ['muneca_cadera', 'Muñecas con la pica detrás de la cadera'], ['lanzamiento_muneca', 'Lanzamiento de muñeca (como un dardo)'],
  ['pm_rodilla_cajon', 'Peso muerto con la rodilla en el cajón'], ['sumo_kb', 'Sentadilla sumo con kettlebell'], ['letras', 'Y, T, W boca abajo'], ['pectoral_cajon', 'Estiramiento de pectoral con cajón'],
  ['gluteo_sentado', 'Estiramiento de glúteo sentado (tobillo sobre la rodilla)'], ['pectoral_aro', 'Apretar el aro delante del pecho'], ['rotacion_pierna_estirada', 'Rotación de cadera con la pierna estirada (tumbado)'],
  ['jalon', 'Jalón al pecho en polea'], ['extension_dorsal_fitball', 'Extensión dorsal con los brazos en el fitball'], ['dorsal_fitball', 'Movilidad dorsal sentado en el fitball'], ['talones_sentado_disco', 'Elevación de talones sentado con disco'],
  ['pull_apart', 'Separar los brazos con la goma (retracción)'], ['piernas_pared', 'Subir las piernas a la pared'], ['noventa', 'Rotación de cadera 90/90 sentado'],
  ['toracica_talones', 'Movilidad torácica sentado sobre los talones'], ['dorsal_pared', 'Estiramiento de dorsal contra la pared'], ['cinchas_estira', 'Estiramiento en cinchas'], ['ciatico', 'Movilidad del ciático'], ['cervical_triceps', 'Rotación cervical con estiramiento de tríceps'],
  ['biceps_est', 'Estiramiento de bíceps (brazos atrás)'], ['coord_pierna', 'Coordinación: mano a la rodilla contraria'], ['coord_palmas', 'Coordinación: palmas y muslos'], ['pectoral_cuadrupedia', 'Estiramiento de pectoral a cuatro patas'],
  ['isquio_suelo', 'Estiramiento de isquios sentado en el suelo'], ['triceps_est', 'Estiramiento de tríceps'], ['esfinge', 'Esfinge y sentarse en los talones'], ['psoas_est', 'Estiramiento de psoas en caballero'], ['nino', 'Descompresión: de cuatro patas a los talones'],
  ['espaldera', 'Estiramiento de espalda en la espaldera'], ['swing_lunge', 'Zancadas pasando la kettlebell por debajo de la pierna'], ['antirrotacion_rodillas', 'Antirrotación de rodillas sacudiendo la goma'],
]
export const patron: Movimiento = {
  id: 'patron', nombre: 'Patrones completos (burpee, cargada, landmine…)',
  params: [
    { id: 'tipo', nombre: 'Tipo', opciones: TIPOS_PATRON },
    { id: 'var', nombre: 'Variante', opciones: [['normal', 'Normal'], ['de_pie', 'De pie'], ['caballero', 'En caballero'], ['rodillas', 'De rodillas'], ['sentado', 'Sentado'], ['sentadilla', 'En sentadilla'],
      ['roller', 'Con roller'], ['lados', 'A los lados y en diagonal'], ['empuja', 'Empujando con la otra mano'], ['lateral_cab', 'Lateral'], ['posterior', 'Por detrás'],
      ['mesa', 'Palma en la mesa'], ['mano', 'La otra mano tira'], ['flexion_mano', 'La otra mano empuja (flexión)'], ['rezo', 'Palma con palma'], ['dorso', 'Dorso con dorso'], ['cajon', 'En el cajón'],
      ['supino', 'Palmas arriba'], ['abiertas', 'Piernas abiertas'], ['aro', 'Con aro'], ['codos', 'Codos a 90°'], ['arriba', 'Por encima de la cabeza'], ['saco', 'Con saco de agua'], ['unipodal', 'A una pierna'], ['t', 'T'], ['y', 'Y'], ['w', 'W'], ['ytw', 'Y, T y W'],
      ['pared', 'Contra la pared'], ['supino', 'Tumbado boca arriba'], ['prono', 'Boca abajo'], ['lateral', 'De lado'], ['respira', 'Respirando en sentadilla profunda'],
      ['extendidas', 'Piernas extendidas'], ['pies_elevados', 'Pies elevados'], ['rodilla', 'Rodilla apoyada'], ['mano', 'Sobre la mano'], ['barra', 'Con barra'], ['cruzado', 'Cruzado en el banco'], ['tobillos', 'Banda en los tobillos'], ['banda', 'Con banda']] },
  ],
  crear(p) {
    const t = p.tipo || 'burpee', v = p.var || 'normal'
    let claves: Clave[] = [], apoyo: Apoyo | undefined = PIES, props: Prop[] = [], suelo = false, cam: { alto?: number, dist?: number, y?: number } = CAM_DE_PIE, dur = 3, desplaza: number | undefined
    let mus: [string, string][] = [['core', 'Core']]
    const R2 = (a: Pose, b: Pose, f1: string, f2: string, pausa = .1) => repC(a, b, f1, f2, pausa)
    switch (t) {
      case 'burpee': {
        // De pie → agachado con las manos en el suelo → plancha (los pies saltan atrás) → vuelta → salto.
        const agach = une({ raiz: [50, 0, 0], cabeza: [-30, 0, 0] }, sim('muslo', [-120, 0, 10]), sim('pierna', [125, 0, 0]), sim('pie', [-10, 0, 0]), sim('brazo', [-50, 0, 6]))
        const plancha = une({ raiz: [86, 0, 0], cabeza: [-15, 0, 0] }, sim('brazo', [-86, 0, 8]), sim('mano', [-80, 0, 0]))
        claves = [{ t: 0, fase: '⬇️ Agáchate y apoya las manos', p: {} }, { t: .18, p: une(agach, { alto: [-50, 0, 0] }) },
          { t: .34, fase: '🦵 Salta atrás a plancha', p: une(plancha, { alto: [-78, 0, 0], avance: [0, 0, -55] }) }, { t: .48, p: une(plancha, { alto: [-78, 0, 0], avance: [0, 0, -55] }) },
          { t: .62, fase: '🦵 Recoge los pies', p: une(agach, { alto: [-50, 0, 0] }) }, { t: .8, fase: '⬆️ Salta con los brazos arriba', p: une(sim('brazo', [-165, 0, 12]), sim('pie', [25, 0, 0]), { alto: [16, 0, 0] }) }, { t: 1, p: {} }]
        apoyo = undefined; dur = 3.4; cam = { alto: 10, dist: 300, y: 32 }; mus = [['cuadriceps', 'Piernas'], ['pectoral', 'Pectoral y hombros'], ['core', 'Core']]; break
      }
      case 'thruster': {
        claves = R2(une(SENTADILLA_ABAJO, MANOS_HOMBRO), une(MANOS_ARRIBA), '⬆️ Sube y empuja el disco arriba a la vez', '⬇️ Baja a la sentadilla con el disco al pecho', .08)
        claves = [claves[0], { t: .3, p: une(MANOS_HOMBRO) }, ...claves.slice(1)]
        props = [{ tipo: 'disco', entre: ['manoD', 'manoI'] }]; dur = 3.2; mus = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['deltoides', 'Hombros']]; break
      }
      case 'arrancada': case 'cargada': case 'cargada_press': {
        // Mancuerna entre los pies → extensión explosiva de cadera y rodilla → arriba (arrancada)
        // o al hombro (cargada) y, en la cargada y press, empuje por encima de la cabeza.
        const abajo = une({ raiz: [55, 0, 0], cabeza: [-35, 0, 0] }, sim('muslo', [-100, 0, 14]), sim('pierna', [80, 0, 0]), sim('pie', [-6, 0, 0]), { brazoD: [-55, 0, 0], antebrazoD: [0, 0, 0] })
        const tiron = une({ alto: [4, 0, 0] }, sim('pie', [20, 0, 0]), { brazoD: [-60, 0, 30], antebrazoD: [-90, 0, 0] })
        const hombro = une({ brazoD: [-40, 0, 30], antebrazoD: [-140, 0, 0] })
        const arriba = { brazoD: [-172, 0, 10], antebrazoD: [-4, 0, 0] } as Pose
        const recibe = une(SEMI, t === 'arrancada' ? arriba : hombro)
        claves = t === 'arrancada'
          ? [{ t: 0, fase: '⬇️ Coge la mancuerna entre los pies', p: abajo }, { t: .3, fase: '💥 Estira cadera y rodillas de golpe', p: tiron }, { t: .45, fase: '⬆️ Recíbela arriba con el brazo estirado', p: recibe }, { t: .6, p: arriba }, { t: 1, p: abajo }]
          : t === 'cargada'
            ? [{ t: 0, fase: '⬇️ Coge la mancuerna entre los pies', p: abajo }, { t: .3, fase: '💥 Estira cadera y rodillas de golpe', p: tiron }, { t: .45, fase: '🏋️ Recíbela en el hombro', p: recibe }, { t: .62, p: hombro }, { t: 1, p: abajo }]
            : [{ t: 0, fase: '⬇️ Coge la mancuerna entre los pies', p: abajo }, { t: .22, p: tiron }, { t: .34, fase: '🏋️ Al hombro', p: recibe }, { t: .46, p: hombro }, { t: .62, fase: '⬆️ Empuja arriba', p: arriba }, { t: .74, p: hombro }, { t: 1, p: abajo }]
        props = [{ tipo: 'mancuerna', en: 'manoD' }]; dur = t === 'cargada_press' ? 4 : 3.2
        mus = [['gluteo', 'Glúteo'], ['cuadriceps', 'Cuádriceps'], ['trapecio', 'Trapecio'], ['deltoides', 'Hombro']]; break
      }
      case 'landmine_sentadilla': case 'landmine_giro': {
        const manos = une(sim('brazo', [-50, 0, 14]), sim('antebrazo', [-120, 0, 0]))
        if (t === 'landmine_sentadilla') claves = R2(manos, une(SENTADILLA_ABAJO, manos), '⬇️ Baja con la barra al pecho', '⬆️ Sube empujando el suelo')
        else {
          // Todo el rato en sentadilla: lo que se mueve es el tronco y los brazos, de un lado al otro.
          const gira = (s: number): Pose => une(SEMI, { lumbar: [0, 30 * s, 0], pecho: [0, 20 * s, 0] }, sim('brazo', [-70, 0, 14]), sim('antebrazo', [-30, 0, 0]))
          claves = [{ t: 0, fase: '↗️ Gira y lleva la barra a un lado', p: une(SEMI, manos) }, { t: .25, p: gira(1) }, { t: .5, fase: '↖️ Ahora al otro', p: une(SEMI, manos) }, { t: .75, p: gira(-1) }, { t: 1, p: une(SEMI, manos) }]; dur = 4
        }
        props = [LANDMINE('manoD', -6)]; mus = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo'], ['core', 'Core']]; break
      }
      case 'landmine_press': {
        // Empuje en diagonal, hacia delante y arriba (no es una flexión de hombro con el brazo estirado).
        const base: Pose = v === 'caballero' ? CAB : v === 'rodillas' ? une(sim('muslo', [0, 0, 4]), sim('pierna', [92, 0, 0]), sim('pie', [60, 0, 0])) : v === 'sentado' ? BASES.sentado.p : v === 'sentadilla' ? SEMI : {}
        claves = R2(une(base, { brazoD: [-40, 0, 25], antebrazoD: [-125, 0, 0] }), une(base, { brazoD: [-125, 0, 12], antebrazoD: [-5, 0, 0], lumbar: [6, 0, 0] }), '↗️ Empuja la barra hacia delante y arriba', '↙️ Baja al hombro')
        apoyo = v === 'caballero' ? { a: ['pieD', 'piernaI'], aY: 3 } : v === 'rodillas' ? { a: ['piernaD', 'piernaI'], aY: 3 } : v === 'sentado' ? BASES.sentado.apoyo : PIES
        if (v === 'sentado') props = [...(BASES.sentado.props || [])]
        props.push(LANDMINE('manoD', -14)); suelo = v === 'caballero' || v === 'rodillas'
        mus = [['deltoides', 'Hombro'], ['triceps', 'Tríceps'], ['pectoral', 'Pectoral alto'], ['core', 'Core']]; break
      }
      case 'boxeador': {
        const guardia = une({ musloD: [-14, 0, 8], musloI: [8, 0, -8], piernaD: [16, 0, 0], piernaI: [12, 0, 0] }, sim('brazo', [-30, 0, 18]), sim('antebrazo', [-135, 0, 0]))
        claves = alternaC(guardia, { brazoD: [-90, 0, 6], antebrazoD: [-4, 0, 0], lumbar: [0, -18, 0] }, { brazoI: [-90, 0, -6], antebrazoI: [-4, 0, 0], lumbar: [0, 18, 0] }, '👊 Golpe al frente girando el tronco', '👊 Ahora con la otra')
        dur = 1.6; mus = [['deltoides', 'Hombros'], ['core', 'Oblicuos'], ['pectoral', 'Pectoral']]; break
      }
      case 'lanzar': case 'botar': {
        if (t === 'lanzar') {
          // Por encima de la cabeza contra la pared (a 1,6 m delante) y la recoge al volver.
          const carga = une(MANOS_ARRIBA, sim('antebrazo', [-90, 0, 0]), { lumbar: [-10, 0, 0] })
          const suelta = une(sim('brazo', [-110, 0, 10]), sim('antebrazo', [-5, 0, 0]), { lumbar: [10, 0, 0] })
          claves = [{ t: 0, fase: '🏐 Brazos atrás con la pelota', p: carga }, { t: .2, fase: '💥 Lánzala contra la pared', p: suelta }, { t: .5, p: suelta }, { t: .75, fase: '🤲 Recógela al volver', p: une(sim('brazo', [-70, 0, 10]), sim('antebrazo', [-40, 0, 0])) }, { t: 1, p: carga }]
          props = [{ tipo: 'pared', pos: [0, 0, 160] }, { tipo: 'balon', ruta: [{ t: 0, entre: ['manoD', 'manoI'] }, { t: .2, entre: ['manoD', 'manoI'] }, { t: .42, pos: [0, 150, 152] }, { t: .75, entre: ['manoD', 'manoI'] }, { t: 1, entre: ['manoD', 'manoI'] }] }]
          mus = [['deltoides', 'Hombros'], ['triceps', 'Tríceps'], ['core', 'Core']]
        } else {
          const pie: Pose = v === 'unipodal' ? { musloI: [-30, 0, -4], piernaI: [50, 0, 0] } : {}
          claves = R2(une(pie, { brazoD: [-40, 0, 8], antebrazoD: [-60, 0, 0] }), une(pie, { brazoD: [-30, 0, 8], antebrazoD: [-20, 0, 0], manoD: [-30, 0, 0] }), '⬇️ Bota la pelota', '⬆️ Recíbela')
          if (v === 'unipodal') apoyo = { a: ['pieD'] }
          props = [{ tipo: 'balon', ruta: [{ t: 0, en: 'manoD', off: [0, -4, 0] }, { t: .45, pos: [8, 5, 30] }, { t: .55, pos: [8, 5, 30] }, { t: 1, en: 'manoD', off: [0, -4, 0] }] }]
          mus = [['deltoides', 'Hombro'], ['biceps', 'Antebrazo']]; dur = 1.4
        }
        break
      }
      case 'marcha_lateral': {
        const abre: Pose = une(SEMI, { musloD: [-80, 0, 22], musloI: [-80, 0, -14] })
        claves = [{ t: 0, fase: '➡️ Paso al lado sin juntar del todo los pies', p: une(SEMI, av(0, 0)) }, { t: .5, p: une(abre, av(14, 0)) }, { t: 1, p: une(SEMI, av(28, 0)) }]
        apoyo = undefined; desplaza = 4; dur = 1.6
        props = [{ tipo: 'banda', entre: v === 'tobillos' ? ['pieD', 'pieI'] : ['piernaD', 'piernaI'] }]
        mus = [['gluteo', 'Glúteo medio'], ['cuadriceps', 'Cuádriceps']]; break
      }
      case 'curl_femoral_polea': {
        if (v === 'sentado') {
          // Sentado con la pierna estirada delante; la polea tira desde delante y se dobla la rodilla.
          const b = BASES.sentado.p
          claves = R2(une(b, { musloD: [-88, 0, 10], piernaD: [5, 0, 0] }), une(b, { musloD: [-88, 0, 10], piernaD: [100, 0, 0] }), '⬇️ Dobla la rodilla tirando del cable', '⬆️ Estira despacio')
          apoyo = { a: ['cadera'], aY: SENTADO_CADERA }; cam = BASES.sentado.cam
          props = [...(BASES.sentado.props || []), { tipo: 'polea', desde: 'pieD', hacia: [0, 10, 70] }]
        } else {
          claves = R2({ musloD: [6, 0, 4] }, { musloD: [8, 0, 4], piernaD: [100, 0, 0] }, '⬆️ Lleva el talón al glúteo', '⬇️ Baja despacio')
          apoyo = { a: ['pieI'] }; props = [{ tipo: 'polea', desde: 'pieD', hacia: [0, 6, 70] }]
        }
        mus = [['isquios', 'Isquiotibiales'], ['gemelos', 'Gemelos']]; break
      }
      case 'ecom': case 'cervical_pared': {
        // ECOM: la cabeza a un lado y hacia atrás (girando un poco). Con la palma en la pared,
        // el brazo estirado hacia atrás contra la pared y la cabeza al lado contrario.
        const cab: Pose = t === 'ecom' ? { cuello: [-14, 18, -22], cabeza: [-10, 8, -8] } : { cuello: [8, 0, -34], cabeza: [0, 0, -8] }
        const b = t === 'cervical_pared' ? une({ brazoD: [30, 0, 40], antebrazoD: [0, 0, 0], manoD: [70, 0, 0] }) : BASES.sentado.p
        claves = aguantaC(une(b, cab), t === 'ecom' ? '⏸️ Cabeza a un lado y atrás, despacio' : '⏸️ Palma en la pared, cabeza al lado contrario'); dur = 5
        if (t === 'ecom') { apoyo = BASES.sentado.apoyo; props = [...(BASES.sentado.props || [])]; cam = BASES.sentado.cam }
        else props = [{ tipo: 'pared', bajo: 'manoD', clave: 0, off: [3, 0, 0], rot: [0, 90, 0] }]
        mus = [['trapecio', t === 'ecom' ? 'Esternocleidomastoideo (se estira)' : 'Trapecio y escalenos (se estiran)']]; break
      }
      case 'retraccion_pared': {
        claves = R2({ cuello: [6, 0, 0], cabeza: [4, 0, 0] }, { cuello: [-6, 0, 0], cabeza: [8, 0, 0] }, '⬅️ Lleva la nuca a la pared (doble mentón)', '➡️ Suelta despacio', .25)
        props = [{ tipo: 'pared', bajo: 'pecho', clave: 0, off: [0, 0, -14], rot: [0, 0, 0] }]
        mus = [['trapecio', 'Flexores profundos del cuello']]; dur = 3.6; break
      }
      case 'dorsal_pelota': {
        // De lado con la pelota bajo el costado y el brazo de arriba por encima de la cabeza.
        const b = une(BASES.lateral.p, { lumbar: [0, 0, -16], pecho: [0, 0, -10], brazoD: [-170, 0, 0], antebrazoD: [-10, 0, 0], musloI: [-30, 0, 0], piernaI: [60, 0, 0] })
        claves = aguantaC(b, '⏸️ Déjate caer sobre la pelota, brazo arriba'); dur = 5
        apoyo = { a: ['lumbar'], aY: 16 }; suelo = true; cam = { alto: 18, dist: 230, y: 16 }
        props = [{ tipo: 'pelota', bajo: 'lumbar', clave: 0, hueco: 10 }]
        mus = [['dorsal', 'Dorsal ancho (se estira)'], ['core', 'Oblicuos']]; break
      }
      case 'lunge_tobillo': {
        // De pie en posición de zancada: la rodilla de delante va hacia delante todo lo posible sin levantar el talón.
        const b: Pose = { musloD: [-30, 0, 6], piernaD: [30, 0, 0], pieD: [0, 0, 0], musloI: [20, 0, -4], piernaI: [6, 0, 0], pieI: [-18, 0, 0], raiz: [4, 0, 0] }
        claves = R2(b, une(b, { musloD: [-36, 0, 6], piernaD: [70, 0, 0], pieD: [-34, 0, 0], musloI: [28, 0, -4] }), '➡️ Lleva la rodilla adelante sin levantar el talón', '⬅️ Vuelve', .2)
        dur = 3.4
        mus = [['gemelos', 'Gemelo y sóleo (se estiran)']]; break
      }
      case 'rodilla_fitball_pared': {
        // De espaldas a la pared con el fitball entre la pared y la parte de atrás de la rodilla.
        claves = R2({ musloD: [-12, 0, 4], piernaD: [28, 0, 0] }, { musloD: [-4, 0, 4], piernaD: [0, 0, 0] }, '⬅️ Estira la rodilla aplastando el fitball', '➡️ Suelta despacio', .2)
        apoyo = { a: ['pieI'] }
        props = [{ tipo: 'fitball', en: 'piernaD', off: [0, -2, -16] }, { tipo: 'pared', bajo: 'piernaD', clave: 0, off: [-8, 0, -30], rot: [0, 0, 0] }]
        mus = [['cuadriceps', 'Cuádriceps']]; break
      }
      case 'press_pecho_pelota': {
        const b = une(SUP, PIERNAS_DOBLADAS)
        const ab: Pose = une(sim('brazo', [-22, 0, 48]), sim('antebrazo', [-105, 0, 0])), ar: Pose = une(sim('brazo', [-90, 0, 8]), sim('antebrazo', [-2, 0, 0]))
        claves = R2(une(b, ab, { musloD: [-30, 0, 4], musloI: [-30, 0, -4] }), une(b, ar, { musloD: [-30, 0, 1], musloI: [-30, 0, -1] }), '⬆️ Empuja las mancuernas y aprieta la pelota', '⬇️ Baja y afloja')
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 22, dist: 230, y: 14 }
        props = [{ tipo: 'mancuerna', en: 'manoD' }, { tipo: 'mancuerna', en: 'manoI' }, { tipo: 'pelota', entre: ['piernaD', 'piernaI'] }]
        mus = [['pectoral', 'Pectoral'], ['aductores', 'Aductores'], ['triceps', 'Tríceps']]; break
      }
      case 'abd_hombro_pica': {
        // De pie con la pica en las dos manos: un brazo empuja al otro hacia arriba por el lado.
        const b = une(sim('brazo', [-10, 0, 20]), sim('antebrazo', [-40, 0, 0]))
        claves = alternaC(b, { brazoD: [0, 0, 110], antebrazoD: [-10, 0, 0], brazoI: [-30, 0, 30], antebrazoI: [-70, 0, 0] }, { brazoI: [0, 0, -110], antebrazoI: [-10, 0, 0], brazoD: [-30, 0, -30], antebrazoD: [-70, 0, 0] }, '↗️ Un brazo empuja la pica y sube el otro por el lado', '↖️ Ahora al otro lado')
        props = [{ tipo: 'baston', entre: ['manoD', 'manoI'] }]; dur = 4.4
        mus = [['deltoides', 'Deltoides (movilidad)']]; break
      }
      case 'isquio_banda': {
        const b = une(SUP, { musloD: [-80, 0, 4], piernaD: [0, 0, 0], pieD: [-10, 0, 0] }, sim('brazo', [-120, 0, 12]), sim('antebrazo', [-20, 0, 0]))
        claves = aguantaC(b, '⏸️ Pierna estirada arriba, tira suave de la banda'); dur = 5
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 20, dist: 230, y: 16 }
        props = v === 'aro' ? [{ tipo: 'aro', en: 'pieD', off: [0, 4, 6], rot: [90, 0, 0] }] : [{ tipo: 'banda', entre: ['manoD', 'pieD'] }, { tipo: 'banda', entre: ['manoI', 'pieD'] }]
        mus = [['isquios', 'Isquiotibiales (se estiran)']]; break
      }
      case 'skipping': {
        const pica = une(sim('brazo', [-60, 0, 14]), sim('antebrazo', [-70, 0, 0]))
        const sube = (l: 'D' | 'I'): Pose => une(pica, { ['muslo' + l]: [-95, 0, l === 'D' ? 4 : -4], ['pierna' + l]: [95, 0, 0], ['pie' + l]: [20, 0, 0], alto: [5, 0, 0] })
        claves = alternaC(pica, sube('D'), sube('I'), '🏃 Rodillas arriba, rápido', '🏃 Sin parar')
        apoyo = undefined; props = [{ tipo: 'baston', entre: ['manoD', 'manoI'] }]; dur = .9
        mus = [['cuadriceps', 'Flexores de cadera'], ['gemelos', 'Gemelos'], ['core', 'Core']]; break
      }
      case 'curl_arana': {
        const b = une({ raiz: [50, 0, 0], cabeza: [-25, 0, 0] }, sim('muslo', [-6, 0, 6]), sim('pie', [-44, 0, 0]), sim('brazo', [-50, 0, 8]))
        claves = R2(b, une(b, sim('antebrazo', [-130, 0, 0])), '⬆️ Dobla los codos sin mover los brazos', '⬇️ Baja despacio')
        apoyo = { a: ['pieD', 'pieI'], aY: 4 }; cam = { alto: 10, dist: 260, y: 45 }
        props = [{ tipo: 'maquina', modelo: 'romano45', bajo: 'pecho', clave: 0, hueco: 7, off: [0, 0, 2] }, { tipo: 'mancuerna', en: 'manoD' }, { tipo: 'mancuerna', en: 'manoI' }]
        mus = [['biceps', 'Bíceps']]; break
      }
      case 'cuadriceps_roller': {
        const b = une(BASES.suelo_sentado.p, { musloD: [-78, 0, 6], piernaD: [28, 0, 0] })
        claves = R2(b, une(b, { piernaD: [0, 0, 0], pieD: [-10, 0, 0] }), '⬆️ Estira la rodilla levantando el talón', '⬇️ Baja despacio')
        apoyo = BASES.suelo_sentado.apoyo; suelo = true; cam = BASES.suelo_sentado.cam
        props = [{ tipo: 'roller', bajo: 'piernaD', clave: 0, hueco: 5, rot: [0, 90, 0] }, { tipo: 'kettlebell', en: 'pieD', off: [0, -2, 12] }]
        mus = [['cuadriceps', 'Cuádriceps (vasto interno)']]; break
      }
      case 'toracica_roller': {
        const b = une(SUP, PIERNAS_DOBLADAS, BR_NUCA)
        claves = R2(b, une(b, { pecho: [-18, 0, 0], cabeza: [-10, 0, 0], lumbar: [-4, 0, 0] }), '⬇️ Echa la espalda alta hacia atrás sobre el roller', '⬆️ Vuelve', .2)
        apoyo = { a: ['cadera'], aY: 9, b: ['pecho'], bY: 17 }; suelo = true; cam = { alto: 18, dist: 230, y: 16 }
        props = [{ tipo: 'roller', bajo: 'pecho', clave: 0, hueco: 6 }]; dur = 3.6
        mus = [['erectores', 'Espalda alta (extensión)']]; break
      }
      case 'rotacion_deslizador': {
        claves = alternaC({ musloD: [-10, 0, 8], piernaD: [10, 0, 0] }, { musloD: [-10, 30, 8], piernaD: [10, 0, 0] }, { musloD: [-10, -30, 8], piernaD: [10, 0, 0] }, '↪️ Gira la pierna hacia fuera deslizando el pie', '↩️ Y hacia dentro')
        apoyo = { a: ['pieI'] }; props = [{ tipo: 'deslizador', en: 'pieD', off: [0, -3, 3], rot: [90, 0, 0] }]; dur = 4
        mus = [['gluteo', 'Rotadores de cadera']]; break
      }
      case 'fondos': {
        // Manos en el banco detrás, el cuerpo baja doblando los codos.
        const piernas: Pose = v === 'extendidas' || v === 'pies_elevados' ? une(sim('muslo', [-80, 0, 6]), sim('pierna', [0, 0, 0])) : une(sim('muslo', [-80, 0, 6]), sim('pierna', [80, 0, 0]))
        // Las manos en el borde del banco con los dedos hacia delante (hacia los pies).
        const ar = une({ raiz: [-6, 0, 0] }, piernas, sim('brazo', [30, 0, 10]), sim('antebrazo', [0, 0, 0]), sim('mano', [-80, 0, 0]))
        const ab = une({ raiz: [-6, 0, 0] }, piernas, sim('brazo', [75, 0, 10]), sim('antebrazo', [-85, 0, 0]), sim('mano', [-80, 0, 0]))
        claves = R2(ar, ab, '⬇️ Baja doblando los codos, espalda cerca del banco', '⬆️ Sube estirando')
        apoyo = { a: ['manoD', 'manoI'], aY: 36, b: ['pieD', 'pieI'], bY: v === 'pies_elevados' ? 36 : 4 }; cam = { alto: 10, dist: 250, y: 35 }
        props = [{ tipo: 'banco', bajo: 'manoD', clave: 0, hueco: 1, off: [-8, 0, -4], rot: [0, 90, 0] }, ...(v === 'pies_elevados' ? [{ tipo: 'cajon' as const, bajo: 'pieD', clave: 0, hueco: 4, off: [-8, 0, 0] as [number, number, number] }] : [])]
        mus = [['triceps', 'Tríceps'], ['pectoral', 'Pectoral'], ['deltoides', 'Deltoides anterior']]; break
      }
      case 'copenhague': {
        // Plancha lateral con la pierna de arriba en el banco (o la rodilla); abajo, el antebrazo o la mano.
        const mano = v === 'mano'
        const b = une({ raiz: [-80, 90, 0], brazoD: [0, 0, mano ? 90 : 88], antebrazoD: [mano ? 0 : -90, 0, 0], brazoI: [0, 0, -14], antebrazoI: [-40, 0, 0], musloD: [0, 0, 6] }, v === 'rodilla' ? { piernaI: [90, 0, 0] } : {})
        claves = aguantaC(b, '⏸️ Cadera arriba, la pierna de arriba aprieta el banco'); dur = 4
        apoyo = { a: [v === 'rodilla' ? 'piernaI' : 'pieI'], aY: 42, b: [mano ? 'manoD' : 'antebrazoD'], bY: mano ? 2 : 3 }; suelo = true; cam = { alto: 14, dist: 240, y: 22 }
        props = [{ tipo: 'banco', bajo: v === 'rodilla' ? 'piernaI' : 'pieI', clave: 0, hueco: 3 }]
        mus = [['aductores', 'Aductores'], ['core', 'Oblicuos']]; break
      }
      case 'pullover': {
        // Desde encima del pecho hasta detrás de la cabeza con los brazos casi estirados.
        const cruz = v === 'cruzado'
        const cuerpo: Pose = BASES.en_banco.p
        claves = R2(une(cuerpo, sim('brazo', [-90, 0, 8]), sim('antebrazo', [-15, 0, 0])), une(cuerpo, sim('brazo', [-175, 0, 8]), sim('antebrazo', [-25, 0, 0])), '⬇️ Lleva el peso por detrás de la cabeza', '⬆️ Vuelve encima del pecho')
        apoyo = cruz ? { a: ['pieD', 'pieI'], aY: 4, b: ['pecho'], bY: 34 } : BASES.en_banco.apoyo; cam = { alto: 14, dist: 240, y: 30 }
        props = [cruz ? { tipo: 'banco', bajo: 'pecho', clave: 0, hueco: 9, rot: [0, 90, 0] } : BASES.en_banco.props![0], v === 'barra' ? { tipo: 'barra', entre: ['manoD', 'manoI'] } : { tipo: 'mancuerna', entre: ['manoD', 'manoI'] }]
        mus = [['dorsal', 'Dorsal'], ['pectoral', 'Pectoral'], ['triceps', 'Tríceps']]; break
      }
      case 'almeja': {
        // De lado, caderas y rodillas dobladas, pies juntos: la rodilla de arriba se abre contra la banda.
        const b = une(BASES.lateral.p, sim('muslo', [-45, 0, 0]), sim('pierna', [80, 0, 0]), { brazoD: [-20, 0, 30], antebrazoD: [-60, 0, 0] })
        claves = R2(b, une(b, { musloD: [-45, -10, 40] }), '⬆️ Abre la rodilla sin separar los pies', '⬇️ Cierra despacio')
        apoyo = BASES.lateral.apoyo; suelo = true; cam = { alto: 22, dist: 220, y: 14 }
        props = [{ tipo: 'banda', entre: ['piernaD', 'piernaI'] }]
        mus = [['gluteo', 'Glúteo medio'], ['gluteo', 'Rotadores']]; break
      }
      case 'postural': {
        // De la postura encorvada (pelvis atrás, espalda alta redonda, cabeza adelante) a la
        // neutra: pelvis neutra y el pecho hacia fuera y arriba. Contra la pared: espalda plana en ella.
        const base: Pose = v === 'sentado' ? BASES.sentado.p : v === 'sentadilla' ? SEMI : v === 'supino' ? une(SUP, PIERNAS_DOBLADAS, BR_SUELO) : {}
        const sup = v === 'supino'
        // Tumbado: solo la espalda alta se flexiona y se extiende; la lumbar no se mueve.
        const mal = une(base, { lumbar: [(base.lumbar?.[0] || 0) + (sup ? 0 : 8), 0, 0], pecho: [sup ? 8 : 16, 0, 0], cuello: [sup ? 0 : -12, 0, 0], cabeza: [-6, 0, 0] }, sim('brazo', [-8, 0, 4]))
        const bien = une(base, { lumbar: [base.lumbar?.[0] || 0, 0, 0], pecho: [sup ? -4 : -6, 0, 0], cuello: [4, 0, 0], cabeza: [4, 0, 0] }, sup ? BR_SUELO : sim('brazo', [8, 0, 10]))
        claves = R2(mal, bien, '⬆️ Pelvis neutra, saca el pecho hacia fuera y arriba', '⏸️ Aguanta sin arquear la lumbar', .3); dur = 4
        apoyo = v === 'sentado' ? BASES.sentado.apoyo : v === 'supino' ? { a: ['cadera'], aY: 8 } : PIES
        if (v === 'sentado') { props = [...(BASES.sentado.props || [])]; cam = BASES.sentado.cam }
        if (v === 'supino') { suelo = true; cam = { alto: 20, dist: 230, y: 14 } }
        if (v === 'pared') props = [{ tipo: 'pared', bajo: 'pecho', clave: 1, off: [0, 0, -13], rot: [0, 0, 0] }]
        mus = [['trapecio', 'Espalda alta y romboides'], ['core', 'Core']]; break
      }
      case 'cuadriceps_est': {
        // La mano lleva el talón al glúteo: se estira el cuádriceps (no trabaja el isquio).
        const tumb = v === 'prono' || v === 'lateral'
        const b: Pose = v === 'prono' ? une({ raiz: [90, 0, 0], cabeza: [-20, 0, 0] }, sim('brazo', [-20, 0, 30]), { antebrazoI: [-90, 0, 0] })
          : v === 'lateral' ? une(BASES.lateral.p, { musloI: [-30, 0, 0], piernaI: [50, 0, 0] }) : sim('brazo', [0, 0, 20])
        const est = une(b, { musloD: [8, 0, 4], piernaD: [145, 0, 0], pieD: [30, 0, 0], brazoD: [35, 0, 12], antebrazoD: [-50, 0, 0] })
        claves = aguantaC(est, '⏸️ Talón al glúteo con la mano, rodillas juntas'); dur = 5
        apoyo = tumb ? (v === 'prono' ? { a: ['cadera'], aY: 8 } : BASES.lateral.apoyo) : { a: ['pieI'] }; suelo = tumb
        if (tumb) cam = { alto: 22, dist: 230, y: 14 }
        mus = [['cuadriceps', 'Cuádriceps (se estira)']]; break
      }
      case 'elevador': {
        // Cabeza de lado y hacia abajo (mirando a la axila contraria), la mano ayuda desde arriba.
        const b = une(BASES.sentado.p, { cuello: [25, -15, -15], cabeza: [8, 0, 0], brazoI: [10, 0, -62], antebrazoI: [-20, 0, -125], brazoD: [10, 0, 10] })
        claves = aguantaC(b, '⏸️ Cabeza abajo y de lado, mirando a la axila'); dur = 5
        apoyo = BASES.sentado.apoyo; props = [...(BASES.sentado.props || [])]; cam = BASES.sentado.cam
        mus = [['trapecio', 'Elevador de la escápula (se estira)']]; break
      }
      case 'triceps_goma': {
        // Codos pegados al cuerpo, la goma enganchada arriba: se empuja hacia abajo.
        claves = R2(une(sim('brazo', [-8, 0, 6]), sim('antebrazo', [-110, 0, 0])), une(sim('brazo', [-4, 0, 6]), sim('antebrazo', [-4, 0, 0])), '⬇️ Empuja la goma abajo sin despegar los codos', '⬆️ Sube despacio')
        props = [{ tipo: 'goma', desde: 'manoD', hacia: [-6, 110, 35] }, { tipo: 'goma', desde: 'manoI', hacia: [6, 110, 35] }]
        mus = [['triceps', 'Tríceps']]; break
      }
      case 'empuje_fitball': {
        // De pie inclinado, las manos en el fitball contra la pared: empuje como una flexión en pared.
        const inc = 24, cuerpo = (k: number): Pose => une({ raiz: [k, 0, 0], cabeza: [-k * .3, 0, 0] }, sim('pie', [-k, 0, 0]))
        claves = R2(une(cuerpo(inc), sim('brazo', [-90 - inc, 0, 10])), une(cuerpo(inc + 10), sim('brazo', [-20 - inc, 0, 46]), sim('antebrazo', [-100, 0, 0])), '⬇️ Baja el pecho hacia el fitball', '⬆️ Empuja')
        props = [{ tipo: 'fitball', entre: ['manoD', 'manoI'], off: [0, 0, 13] }, { tipo: 'pared', bajo: 'manoD', clave: 0, off: [-8, 0, 28], rot: [0, 0, 0] }]
        mus = [['pectoral', 'Pectoral'], ['triceps', 'Tríceps'], ['core', 'Core']]; break
      }
      case 'sentadilla_cinchas': {
        const brazos = sim('brazo', [-75, 0, 10])
        const abajo = une({ raiz: [10, 0, 0] }, sim('muslo', [-120, 0, 12]), sim('pierna', [125, 0, 0]), sim('pie', [-12, 0, 0]), sim('brazo', [-80, 0, 10]))
        claves = v === 'respira' ? aguantaC(abajo, '😮‍💨 Abajo en sentadilla, respira hondo') : R2(brazos, abajo, '⬇️ Baja agarrado a las cinchas', '⬆️ Sube ayudándote de los brazos')
        props = [{ tipo: 'goma', desde: 'manoD', hacia: [-2, 150, 70] }, { tipo: 'goma', desde: 'manoI', hacia: [2, 150, 70] }]; dur = v === 'respira' ? 6 : 3.2
        mus = [['cuadriceps', 'Cuádriceps'], ['gluteo', 'Glúteo']]; break
      }
      case 'mariposa': {
        // Sentado en el suelo: rodillas dobladas y abiertas, plantas de los pies juntas.
        // Tumbado boca arriba: rodillas dobladas y abiertas, plantas de los pies juntas.
        const b = une(SUP, BR_SUELO, { musloD: [-50, 30, 45], musloI: [-50, -30, -45], piernaD: [120, 0, 0], piernaI: [120, 0, 0], pieD: [0, 0, -40], pieI: [0, 0, 40] })
        claves = R2(b, une(b, { musloD: [-45, 30, 60], musloI: [-45, -30, -60] }), '⬇️ Deja caer las rodillas hacia el suelo', '⬆️ Suelta un poco', .3); dur = 4
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 30, dist: 220, y: 14 }
        mus = [['aductores', 'Aductores (se estiran)']]; break
      }
      case 'flexion_tronco': {
        const abajo = une({ raiz: [80, 0, 0], lumbar: [25, 0, 0], pecho: [15, 0, 0], cabeza: [10, 0, 0] }, sim('muslo', [-80, 0, 4]), sim('brazo', [-10, 0, 6]))
        claves = R2({}, abajo, '⬇️ Baja enrollando hasta tocar el suelo', '⬆️ Sube vértebra a vértebra', .2); dur = 4
        mus = [['isquios', 'Isquiotibiales y espalda (se estiran)']]; break
      }
      case 'abductor_aro': {
        // Tumbado: la pierna estirada cruza por encima (cadera a 90°) y el aro en el pie tira hacia el otro lado.
        const b = une(SUP, BR_SUELO, { musloD: [-90, 0, -35], piernaD: [0, 0, 0], brazoI: [-80, 0, -10], antebrazoI: [-10, 0, 0] })
        claves = aguantaC(b, '⏸️ Cruza la pierna por encima y tira con el aro'); dur = 5
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 26, dist: 230, y: 14 }
        props = [{ tipo: 'aro', en: 'pieD', off: [0, 2, 4] }]
        mus = [['gluteo', 'Abductores y TFL (se estiran)']]; break
      }
      case 'abductor_pie': {
        // De pie con las piernas cruzadas: se deja caer hacia la punta de los pies (flexión de cadera).
        const cruz: Pose = { musloD: [0, 0, -10], musloI: [0, 0, 10] }
        const abajo = une(cruz, { raiz: [80, 0, 0], lumbar: [20, 0, 0], musloD: [-80, 0, -10], musloI: [-80, 0, 10] }, sim('brazo', [-10, 0, 6]))
        claves = R2(cruz, abajo, '⬇️ Piernas cruzadas, baja hacia la punta de los pies', '⬆️ Sube despacio', .3); dur = 4.4
        mus = [['gluteo', 'Abductores y TFL (se estiran)'], ['isquios', 'Isquiotibiales']]; break
      }
      case 'psoas_rotacion': {
        // Caballero con la cadera adelante (estira el psoas de atrás) + giro del tronco hacia la pierna de delante.
        const b = une(CAB, sim('brazo', [-10, 0, 20]))
        claves = R2(b, une(b, { musloD: [-80, 0, 6], piernaD: [100, 0, 0], musloI: [20, 0, -4], lumbar: [0, 30, 0], pecho: [0, 20, 0], brazoI: [-10, 0, -80], brazoD: [-90, 0, 10] }, { avance: [0, 0, 6] }), '↪️ Cadera adelante y gira el tronco hacia la pierna de delante', '↩️ Vuelve', .25)
        apoyo = { a: ['pieD', 'piernaI'], aY: 3 }; suelo = true; dur = 4
        mus = [['cuadriceps', 'Psoas (se estira)'], ['core', 'Rotación torácica']]; break
      }
      case 'rodilla_aro': {
        // Tumbado, las dos caderas a 90° con el aro entre las rodillas: estirar y doblar las rodillas.
        // Una pierna con la cadera a 90°, el aro en la punta del pie y agarrado con las dos manos.
        const b = une(SUP, PIERNAS_DOBLADAS, { musloD: [-90, 0, 4], piernaD: [90, 0, 0] })
        claves = R2(une(b, sim('brazo', [-95, 0, 6]), sim('antebrazo', [-40, 0, 0])), une(b, { piernaD: [5, 0, 0] }, sim('brazo', [-130, 0, 6]), sim('antebrazo', [-5, 0, 0])), '⬆️ Estira la rodilla sin bajar el muslo', '⬇️ Dobla despacio')
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 22, dist: 230, y: 16 }
        props = [{ tipo: 'aro', en: 'pieD', off: [0, 4, 6], rot: [90, 0, 0] }]
        mus = [['cuadriceps', 'Cuádriceps'], ['isquios', 'Isquiotibiales (se estiran)']]; break
      }
      case 'abrazo_bebe': {
        // Sentadilla isométrica con la espalda en la pared, abrazando la pelota contra el pecho.
        const b = une(sim('muslo', [-88, 0, 10]), sim('pierna', [88, 0, 0]), sim('brazo', [-45, 0, 22]), sim('antebrazo', [-110, 0, -35]))
        claves = aguantaC(b, '⏸️ Espalda en la pared, abraza la pelota y aguanta'); dur = 4
        props = [{ tipo: 'fitball', entre: ['manoD', 'manoI'], off: [0, 0, -4] }, { tipo: 'pared', bajo: 'pecho', clave: 0, off: [0, 0, -13], rot: [0, 0, 0] }]
        mus = [['cuadriceps', 'Cuádriceps'], ['pectoral', 'Pectoral (abrazo)']]; break
      }
      case 'libro': {
        // De lado con caderas y rodillas a 90°, brazos delante juntos: el de arriba se abre
        // hacia atrás girando el tronco, como abrir un libro.
        // El brazo de abajo, estirado por encima de la cabeza a lo largo del suelo: al girar el tronco
        // se queda en el suelo. El de arriba empieza delante y se abre.
        const b = une(BASES.lateral.p, sim('muslo', [-90, 0, 0]), sim('pierna', [90, 0, 0]), { brazoD: [-90, 0, 0], antebrazoD: [0, 0, 0], brazoI: [-170, 0, 0], antebrazoI: [-10, 0, 0] })
        claves = R2(b, une(b, { pecho: [0, SIGNO_LIBRO * 45, 0], lumbar: [0, SIGNO_LIBRO * 20, 0], brazoD: [-10, 0, 100], cabeza: [0, SIGNO_LIBRO * 35, 0] }), '↩️ Abre el brazo de arriba girando el tronco hasta el otro lado', '↪️ Cierra despacio', .25); dur = 4
        apoyo = BASES.lateral.apoyo; suelo = true; cam = { alto: 30, dist: 220, y: 14 }
        if (v === 'roller') props = [{ tipo: 'roller', entre: ['piernaD', 'piernaI'], rot: [0, 90, 0] }]
        mus = [['erectores', 'Rotación torácica'], ['pectoral', 'Pectoral (se estira)']]; break
      }
      case 'caida_talones': {
        // De puntillas en el borde de un escalón: los talones bajan por debajo del escalón y suben.
        claves = R2(une(sim('pie', [24, 0, 0]), { alto: [5, 0, 0] }), une(sim('pie', [-22, 0, 0]), { alto: [-5, 0, 0] }), '⬇️ Deja caer los talones por debajo del escalón', '⬆️ Sube de puntillas')
        apoyo = { a: ['pieD', 'pieI'], aY: 24 }; props = [{ tipo: 'cajon', bajo: 'pieD', clave: 0, hueco: 4, off: [-8, 0, 14], alto: 20 }]
        mus = [['gemelos', 'Gemelos y sóleo (excéntrico)']]; break
      }
      case 'mesa': {
        // Sentado a la mesa: la mano (sobre un deslizador o un trapo) se desliza por la mesa.
        const b = une(BASES.sentado.p, { brazoD: [-40, 0, 10], antebrazoD: [-70, 0, 0] })
        const lejos: Pose = v === 'lados' ? { brazoD: [-70, 0, 45], antebrazoD: [-15, 0, 0], lumbar: [8, 12, 0] } : { brazoD: [-80, 0, 8], antebrazoD: [-8, 0, 0], lumbar: [12, 0, 0] }
        const otra: Pose = v === 'empuja' ? { brazoI: [-60, 0, 20], antebrazoI: [-50, 0, -30] } : { brazoI: [-30, 0, -8], antebrazoI: [-80, 0, 0] }
        claves = R2(une(b, otra), une(b, lejos, otra), v === 'lados' ? '↗️ Desliza la mano hacia el lado y en diagonal' : '➡️ Desliza la mano por la mesa hacia delante', '⬅️ Vuelve despacio', .15); dur = 3.4
        apoyo = BASES.sentado.apoyo; cam = BASES.sentado.cam
        props = [...(BASES.sentado.props || []), { tipo: 'cajon', bajo: 'manoD', clave: 0, hueco: 2, alto: 74, ancho: 90, off: [-10, 0, 14] }, { tipo: 'deslizador', en: 'manoD', off: [0, -2, 0], rot: [90, 0, 0] }]
        mus = [['deltoides', 'Hombro'], ['triceps', 'Codo (extensión)']]; break
      }
      case 'cervical_iso': {
        // Isométrico: la mano empuja la cabeza y el cuello aguanta sin moverse.
        const mano: Pose = v === 'lateral' ? { brazoD: [-20, 0, 120], antebrazoD: [-130, 0, 0] } : v === 'posterior' ? une(sim('brazo', [10, 0, 120]), sim('antebrazo', [-20, 0, 125])) : { brazoD: [-130, 0, 20], antebrazoD: [-120, 0, 0] }
        claves = aguantaC(une(BASES.sentado.p, mano), '⏸️ Empuja con la mano y aguanta sin mover la cabeza'); dur = 4
        apoyo = BASES.sentado.apoyo; props = [...(BASES.sentado.props || [])]; cam = BASES.sentado.cam
        mus = [['trapecio', 'Musculatura del cuello (isométrico)']]; break
      }
      case 'muneca_estira': {
        // Estiramientos de muñeca: palma en la mesa, la otra mano tira de los dedos, palma con palma
        // (codos paralelos al suelo), dorso con dorso, o las palmas apoyadas en el cajón.
        let b: Pose = {}
        if (v === 'mesa') b = une(BASES.sentado.p, { brazoD: [-60, 0, 10], antebrazoD: [-5, 0, 0], manoD: [80, 0, 0] })
        else if (v === 'mano') b = { brazoD: [-90, 0, 6], antebrazoD: [0, 0, 0], manoD: [75, 0, 0], brazoI: [-70, 0, -10], antebrazoI: [-70, 0, 0] }
        else if (v === 'flexion_mano') b = { brazoD: [-90, 0, 6], antebrazoD: [0, 0, 0], manoD: [-75, 0, 0], brazoI: [-70, 0, -10], antebrazoI: [-70, 0, 0] }
        // Palma con palma delante del pecho, codos abiertos.
        else if (v === 'rezo') b = une(sim('brazo', [-45, 0, 10]), sim('antebrazo', [-125, 0, -45]), sim('mano', [60, 0, 0]))
        // Dorso con dorso, los dedos hacia abajo.
        else if (v === 'dorso') b = une(sim('brazo', [-45, 0, 10]), sim('antebrazo', [-100, 0, -45]), sim('mano', [-80, 0, 0]))
        else b = une({ raiz: [40, 0, 0], cabeza: [-20, 0, 0] }, sim('muslo', [-40, 0, 6]), sim('brazo', [-50, 0, 8]), sim('antebrazo', [0, 0, 0]), sim('mano', [80, 0, 0]))
        claves = aguantaC(b, '⏸️ Estira suave y aguanta'); dur = 5
        if (v === 'mesa') { apoyo = BASES.sentado.apoyo; cam = BASES.sentado.cam; props = [...(BASES.sentado.props || []), { tipo: 'cajon', bajo: 'manoD', clave: 0, hueco: 1, alto: 74, ancho: 90, off: [-10, 0, 6] }] }
        if (v === 'cajon') props = [{ tipo: 'cajon', bajo: 'manoD', clave: 0, hueco: 1, off: [-8, 0, 4] }]
        mus = [['biceps', 'Antebrazo (se estira)']]; break
      }
      case 'tke': {
        // Extensión terminal de rodilla: la goma por detrás de la rodilla, anclada delante.
        claves = R2({ musloD: [-14, 0, 4], piernaD: [28, 0, 0], pieD: [-8, 0, 0] }, { musloD: [-2, 0, 4], piernaD: [0, 0, 0], pieD: [0, 0, 0] }, '⬅️ Estira del todo la rodilla contra la goma', '➡️ Suelta un poco')
        apoyo = { a: ['pieD', 'pieI'] }; props = [{ tipo: 'goma', desde: 'piernaD', hacia: [0, 0, 80] }]
        mus = [['cuadriceps', 'Cuádriceps (vasto interno)']]; break
      }
      case 'flexion_activa': {
        // Sentado en el suelo: abraza la pierna llevando la rodilla al pecho y suelta estirándola.
        const b = BASES.suelo_sentado.p
        claves = R2(une(b, sim('brazo', [-40, 0, 10]), sim('antebrazo', [-30, 0, 0])), une(b, { musloD: [-125, 0, 6], piernaD: [130, 0, 0], brazoD: [-50, 0, 20], antebrazoD: [-80, 0, 0], brazoI: [-50, 0, -10], antebrazoI: [-90, 0, 0], lumbar: [14, 0, 0] }), '🤲 Abraza la pierna, rodilla al pecho', '➡️ Suelta y estírala')
        apoyo = BASES.suelo_sentado.apoyo; suelo = true; cam = BASES.suelo_sentado.cam; dur = 3.6
        mus = [['isquios', 'Flexión de rodilla (movilidad)']]; break
      }
      case 'fitball_rodilla_goma': {
        // Sentado en el fitball, la goma del tobillo a la pared de delante: dobla la rodilla.
        const b = BASES.sentado.p
        claves = R2(une(b, { musloD: [-80, 0, 10], piernaD: [20, 0, 0] }), une(b, { musloD: [-80, 0, 10], piernaD: [115, 0, 0] }), '⬅️ Lleva el talón hacia atrás tirando de la goma', '➡️ Estira despacio')
        apoyo = { a: ['cadera'], aY: SENTADO_CADERA }; cam = BASES.sentado.cam
        props = [{ tipo: 'fitball', bajo: 'cadera', clave: 0, hueco: 19 }, { tipo: 'goma', desde: 'pieD', hacia: [0, 0, 70] }, { tipo: 'pared', bajo: 'pieD', clave: 0, off: [-8, 0, 72], rot: [0, 0, 0] }]
        mus = [['isquios', 'Isquiotibiales']]; break
      }
      case 'fitball_prono_rodilla': {
        // Tumbado boca abajo sobre el fitball (manos y pies en el suelo): dobla la rodilla contra la goma.
        const b = une({ raiz: [78, 0, 0], cabeza: [-15, 0, 0] }, sim('muslo', [8, 0, 6]), sim('pie', [-60, 0, 0]), sim('brazo', [-78, 0, 6]), sim('mano', [-80, 0, 0]))
        claves = R2(b, une(b, { musloD: [-4, 0, 6], piernaD: [100, 0, 0], pieD: [0, 0, 0] }), '⬆️ Dobla la rodilla llevando el talón al glúteo', '⬇️ Estira despacio')
        apoyo = { a: ['pieI'], aY: 3, b: ['manoD', 'manoI'], bY: 2.2 }; suelo = true; cam = { alto: 18, dist: 230, y: 20 }
        props = [{ tipo: 'fitball', bajo: 'cadera', clave: 0, hueco: 22 }, { tipo: 'goma', desde: 'pieD', hacia: [0, -10, -70] }]
        mus = [['isquios', 'Isquiotibiales']]; break
      }
      case 'muneca_pasiva': {
        // La otra mano sujeta la mano y la lleva arriba y abajo (la muñeca no hace fuerza).
        const pal = v === 'supino' ? 90 : -90
        claves = R2({ brazoD: [-80, 0, 8], antebrazoD: [-10, pal, 0], manoD: [0, 0, 50], brazoI: [-70, 0, -14], antebrazoI: [-60, 0, 0] }, { brazoD: [-80, 0, 8], antebrazoD: [-10, pal, 0], manoD: [0, 0, -50], brazoI: [-75, 0, -14], antebrazoI: [-50, 0, 0] }, '⬆️ La otra mano lleva la muñeca arriba', '⬇️ Y abajo, sin hacer fuerza')
        apoyo = BASES.sentado.apoyo; props = [...(BASES.sentado.props || [])]; cam = BASES.sentado.cam
        claves = claves.map(c => ({ ...c, p: une(BASES.sentado.p, c.p) }))
        mus = [['biceps', 'Muñeca (movilidad pasiva)']]; break
      }
      case 'muneca_roller': {
        // Enrollar el peso: la pica en las manos con los brazos delante; las muñecas giran una y
        // otra (palmas abajo, o arriba en supino) y la cuerda va subiendo el peso.
        const pal = v === 'supino' ? 90 : -90
        const b = une(sim('brazo', [-85, 0, 10]), { antebrazoD: [0, pal, 0], antebrazoI: [0, -pal, 0] })
        claves = alternaC(b, { manoD: [0, 0, 45] }, { manoI: [0, 0, -45] }, '🔄 Gira una muñeca y otra enrollando la cuerda', '🔄 Sin parar')
        props = [{ tipo: 'baston', entre: ['manoD', 'manoI'] }, { tipo: 'cuerda', desde: 'manoD', hacia: [-10, -55, 0] }, { tipo: 'disco', ruta: [{ t: 0, en: 'manoD', off: [-10, -58, 0] }, { t: 1, en: 'manoD', off: [-10, -50, 0] }] }]
        dur = 2.4; mus = [['biceps', v === 'supino' ? 'Flexores del antebrazo' : 'Extensores del antebrazo']]; break
      }
      case 'muneca_cadera': {
        // La pica por detrás de la cadera con los brazos estirados: las muñecas suben y bajan la pica.
        const b = une(sim('brazo', [16, 0, 8]), sim('antebrazo', [0, 0, 0]))
        claves = R2(une(b, sim('mano', [-40, 0, 0])), une(b, sim('mano', [40, 0, 0])), '⬆️ Sube la pica doblando las muñecas', '⬇️ Baja despacio')
        props = [{ tipo: 'baston', entre: ['manoD', 'manoI'] }]; mus = [['biceps', 'Antebrazo']]; break
      }
      case 'lanzamiento_muneca': {
        // Como un dardo: el codo quieto y solo la muñeca lanza la pelota.
        const b = { brazoD: [-70, 0, 10], antebrazoD: [-80, 0, 0] } as Pose
        claves = [{ t: 0, fase: '🎯 La muñeca atrás', p: une(b, { manoD: [50, 0, 0] }) }, { t: .2, fase: '💥 Lanza solo con la muñeca', p: une(b, { manoD: [-50, 0, 0] }) }, { t: .7, p: b }, { t: 1, p: une(b, { manoD: [50, 0, 0] }) }]
        props = [{ tipo: 'balon', ruta: [{ t: 0, en: 'manoD' }, { t: .2, en: 'manoD' }, { t: .5, pos: [10, 120, 140] }, { t: .51, pos: [10, 120, 140] }, { t: .85, en: 'manoD' }, { t: 1, en: 'manoD' }] }]
        dur = 2; mus = [['biceps', 'Flexores de la muñeca']]; break
      }
      case 'pm_rodilla_cajon': {
        // La rodilla de atrás apoyada en el cajón, la pierna de delante sostiene: bisagra de cadera con la kettlebell.
        const b: Pose = { musloD: [-6, 0, 6], piernaD: [10, 0, 0], musloI: [20, 0, -6], piernaI: [80, 0, 0], pieI: [40, 0, 0] }
        claves = R2(une(b, sim('brazo', [0, 0, 6])), une(b, { raiz: [60, 0, 0], musloD: [-66, 0, 6], musloI: [-40, 0, -6], cabeza: [-25, 0, 0] }, sim('brazo', [-60, 0, 6])), '⬇️ Baja la kettlebell con la espalda recta', '⬆️ Sube apretando el glúteo')
        apoyo = { a: ['pieD'] }; props = [{ tipo: 'cajon', bajo: 'piernaI', clave: 0, hueco: 3, off: [0, 0, -6] }, { tipo: 'kettlebell', entre: ['manoD', 'manoI'] }]
        mus = [['gluteo', 'Glúteo'], ['isquios', 'Isquiotibiales']]; break
      }
      case 'sumo_kb': {
        // Piernas abiertas y puntas fuera, la kettlebell colgando con las dos manos; un taco de corcho bajo un pie.
        const b: Pose = une({ musloD: [0, 30, 26], musloI: [0, -30, -26] }, sim('brazo', [-10, 0, 4]))
        claves = R2(b, une(b, { raiz: [25, 0, 0], musloD: [-85, 30, 30], musloI: [-85, -30, -30], piernaD: [95, 0, 0], piernaI: [95, 0, 0], cabeza: [-15, 0, 0] }), '⬇️ Baja abriendo las rodillas', '⬆️ Sube empujando el suelo')
        props = [{ tipo: 'kettlebell', entre: ['manoD', 'manoI'] }, { tipo: 'taco', bajo: 'pieI', clave: 0, hueco: 4 }]
        if (v === 'cajon') props.push({ tipo: 'cajon', bajo: 'cadera', clave: 1, hueco: 10, off: [0, 0, -10] })
        mus = [['cuadriceps', 'Cuádriceps'], ['aductores', 'Aductores'], ['gluteo', 'Glúteo']]; break
      }
      case 'letras': {
        // Boca abajo en el banco: los brazos cuelgan y suben dibujando la letra (T abiertos,
        // Y por delante en diagonal, W con los codos doblados).
        const cuelga = sim('brazo', [-90, 0, 8])
        const T = sim('brazo', [-5, 0, 88]), Y = sim('brazo', [-160, 0, 40]), W = une(sim('brazo', [-10, 0, 55]), sim('antebrazo', [-95, 0, 0]))
        const b = une({ raiz: [90, 0, 0], cabeza: [-10, 0, 0] })
        claves = v === 'ytw'
          ? [{ t: 0, fase: '⬆️ Y', p: une(b, cuelga) }, { t: .15, p: une(b, Y) }, { t: .33, fase: '⬆️ T', p: une(b, cuelga) }, { t: .48, p: une(b, T) }, { t: .66, fase: '⬆️ W', p: une(b, cuelga) }, { t: .81, p: une(b, W) }, { t: 1, p: une(b, cuelga) }]
          : R2(une(b, cuelga), une(b, v === 'w' ? W : v === 'y' ? Y : T), `⬆️ Sube los brazos en ${v === 'w' ? 'W (codos doblados)' : v === 'y' ? 'Y' : 'T'}, junta las escápulas`, '⬇️ Baja despacio', .15)
        apoyo = { a: ['cadera'], aY: 52 }; cam = { alto: 18, dist: 250, y: 40 }; dur = v === 'ytw' ? 6 : 3
        props = [{ tipo: 'banco', bajo: 'cadera', clave: 0, hueco: 10, off: [0, 0, 10] }]
        mus = [['trapecio', 'Trapecio medio e inferior'], ['deltoides', 'Deltoides posterior']]; break
      }
      case 'pectoral_cajon': {
        // De rodillas, los codos en el cajón y las manos a la nuca: el pecho baja hacia el suelo.
        const b = une(ARRODILLADO, { raiz: [70, 0, 0], musloD: [-30, 0, 4], musloI: [-30, 0, -4], cabeza: [-10, 0, 0] }, sim('brazo', [-165, 0, 14]), sim('antebrazo', [-120, 0, 0]))
        claves = R2(b, une(b, { pecho: [-14, 0, 0], lumbar: [-6, 0, 0] }), '⬇️ Deja caer el pecho hacia el suelo', '⬆️ Suelta', .3); dur = 4.4
        apoyo = { a: ['piernaD', 'piernaI'], aY: 3, b: ['antebrazoD', 'antebrazoI'], bY: 44 }; suelo = true; cam = { alto: 12, dist: 240, y: 30 }
        props = [{ tipo: 'cajon', bajo: 'antebrazoD', clave: 0, hueco: 3, off: [-8, 0, 0] }]
        mus = [['pectoral', 'Pectoral y dorsal (se estiran)']]; break
      }
      case 'espaldera': {
        // Agarrado a la espaldera con los brazos estirados: la cadera atrás y la espalda se estira.
        const b = une(sim('brazo', [-90, 0, 8]))
        claves = R2(b, une({ raiz: [75, 0, 0], lumbar: [10, 0, 0], cabeza: [-10, 0, 0] }, sim('muslo', [-80, 0, 6]), sim('pierna', [10, 0, 0]), sim('brazo', [-170, 0, 8])), '⬅️ Lleva la cadera atrás con los brazos estirados', '➡️ Vuelve', .3); dur = 4.4
        props = [{ tipo: 'espaldera', bajo: 'manoD', clave: 1, off: [-8, 0, 3] }]
        mus = [['dorsal', 'Dorsal y espalda (se estiran)']]; break
      }
      case 'swing_lunge': {
        // Zancada atrás alterna pasando la kettlebell por debajo de la pierna de delante (cambio de mano).
        const zD: Pose = { musloD: [-80, 0, 6], piernaD: [85, 0, 0], pieD: [-5, 0, 0], musloI: [22, 0, -6], piernaI: [82, 0, 0], pieI: [50, 0, 0], raiz: [20, 0, 0], brazoD: [-20, 0, 10], brazoI: [-20, 0, -10] }
        const zI: Pose = { musloI: [-80, 0, -6], piernaI: [85, 0, 0], pieI: [-5, 0, 0], musloD: [22, 0, 6], piernaD: [82, 0, 0], pieD: [50, 0, 0], raiz: [20, 0, 0], brazoD: [-20, 0, 10], brazoI: [-20, 0, -10] }
        claves = [{ t: 0, fase: '⬇️ Zancada y pasa la pesa por debajo de la pierna', p: {} }, { t: .25, p: zD }, { t: .5, fase: '⬇️ Ahora con la otra', p: {} }, { t: .75, p: zI }, { t: 1, p: {} }]
        props = [{ tipo: 'kettlebell', ruta: [{ t: 0, en: 'manoI' }, { t: .25, en: 'piernaD', off: [0, -8, 0] }, { t: .5, en: 'manoD' }, { t: .75, en: 'piernaI', off: [0, -8, 0] }, { t: 1, en: 'manoI' }] }]
        apoyo = { a: ['pieD', 'pieI'], aY: 7 }; dur = 4; mus = [['gluteo', 'Glúteo'], ['cuadriceps', 'Cuádriceps'], ['core', 'Core']]; break
      }
      case 'antirrotacion_rodillas': {
        // De frente a la goma (anclada delante), brazos estirados: se sacude de lado a lado sin girar
        // el tronco. Con el saco de agua, igual pero de pie y con el saco entre las manos.
        const saco = v === 'saco'
        const b = une(saco ? une(sim('muslo', [-10, 0, 8]), sim('pierna', [14, 0, 0])) : ARRODILLADO, sim('brazo', [saco ? -60 : -88, 0, saco ? 14 : 4]), sim('antebrazo', [-4, 0, 0]))
        claves = [{ t: 0, fase: '↔️ Sacude la goma de lado a lado sin girar el tronco', p: une(b, { brazoD: [-88, 0, -6], brazoI: [-88, 0, -14] }) }, { t: .5, p: une(b, { brazoD: [-88, 0, 14], brazoI: [-88, 0, 6] }) }, { t: 1, p: une(b, { brazoD: [-88, 0, -6], brazoI: [-88, 0, -14] }) }]
        apoyo = saco ? PIES : { a: ['piernaD', 'piernaI'], aY: 3 }; suelo = !saco; cam = saco ? CAM_DE_PIE : { alto: 10, dist: 240, y: 30 }; dur = .8
        props = saco ? [{ tipo: 'saco', entre: ['manoD', 'manoI'] }] : [{ tipo: 'goma', desde: 'manoD', hacia: [-8, 0, 90] }]
        mus = [['core', 'Oblicuos (antirrotación)'], ['deltoides', 'Hombros']]; break
      }
      case 'gluteo_sentado': {
        // Sentado: el tobillo de una pierna sobre la rodilla contraria y el peso sobre la rodilla doblada.
        const b = une(BASES.sentado.p, { musloD: [-110, 60, 0], piernaD: [105, 0, 0], pieD: [0, 0, -20], brazoD: [-40, 0, 10], antebrazoD: [-40, 0, 0], brazoI: [-40, 0, -10], antebrazoI: [-40, 0, 0] })
        claves = R2(b, une(b, { lumbar: [14, 0, 0], pecho: [8, 0, 0] }), '⬇️ Inclínate adelante con la espalda recta', '⬆️ Suelta', .3); dur = 4.4
        apoyo = BASES.sentado.apoyo; cam = BASES.sentado.cam
        props = [...(BASES.sentado.props || []), { tipo: 'disco', ruta: [{ t: 0, en: 'piernaD', off: [0, 7, 0] }, { t: 1, en: 'piernaD', off: [0, 7, 0] }] }]
        mus = [['gluteo', 'Glúteo y piramidal (se estiran)']]; break
      }
      case 'pectoral_aro': {
        // Brazos delante a la altura del pecho, el aro entre las manos: se aprieta hacia dentro.
        const b = une(sim('brazo', [-85, 0, 16]), sim('antebrazo', [-20, 0, 0]))
        claves = R2(b, une(b, sim('brazo', [-85, 0, 8])), '➡️⬅️ Aprieta el aro con las manos', '↔️ Suelta un poco', .25)
        props = [{ tipo: 'aro', entre: ['manoD', 'manoI'], rot: [0, 90, 0] }]
        mus = [['pectoral', 'Pectoral'], ['deltoides', 'Deltoides anterior']]; break
      }
      case 'rotacion_pierna_estirada': {
        // Tumbado, la cadera neutra y la pierna estirada: la punta del pie va hacia dentro y hacia fuera (casi 180°).
        const b = une(SUP, BR_SUELO)
        claves = R2(une(b, { musloD: [0, -80, 4] }), une(b, { musloD: [0, 80, 4] }), '↪️ Gira la pierna llevando la punta hacia fuera', '↩️ Y hacia dentro', .1); dur = 3.2
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 24, dist: 220, y: 14 }
        mus = [['gluteo', 'Rotadores de cadera']]; break
      }
      case 'jalon': {
        // Sentado, la barra arriba colgando de la polea: tira hacia abajo llevando los codos al costado.
        const b = BASES.sentado.p
        claves = R2(une(b, sim('brazo', [-160, 0, 28]), sim('antebrazo', [-5, 0, 0])), une(b, { pecho: [-6, 0, 0] }, sim('brazo', [-30, 0, 55]), sim('antebrazo', [-120, 0, 0])), '⬇️ Baja la barra al pecho, codos al costado', '⬆️ Sube despacio estirando')
        apoyo = BASES.sentado.apoyo; cam = { alto: 8, dist: 270, y: 70 }
        props = [...(BASES.sentado.props || []), { tipo: 'baston', entre: ['manoD', 'manoI'] }, { tipo: 'polea', desde: 'manoD', hacia: [-8, 70, 25] }]
        mus = [['dorsal', 'Dorsal'], ['biceps', 'Bíceps'], ['trapecio', 'Romboides']]; break
      }
      case 'extension_dorsal_fitball': {
        // De rodillas con las manos en el fitball: se deja caer adelante estirando los brazos y rodando el fitball.
        const b = une(ARRODILLADO, { raiz: [30, 0, 0], musloD: [-30, 0, 4], musloI: [-30, 0, -4] }, sim('brazo', [-60, 0, 10]), sim('antebrazo', [-10, 0, 0]))
        const fuera = une(ARRODILLADO, { raiz: [70, 0, 0], musloD: [-40, 0, 4], musloI: [-40, 0, -4], pecho: [-12, 0, 0], cabeza: [-10, 0, 0] }, sim('brazo', [-160, 0, 10]), sim('antebrazo', [-5, 0, 0]))
        claves = R2(b, fuera, '➡️ Déjate caer adelante empujando el fitball con los brazos', '⬅️ Vuelve', .3); dur = 4.4
        apoyo = { a: ['piernaD', 'piernaI'], aY: 3, b: ['manoD', 'manoI'], bY: 26 }; suelo = true; cam = { alto: 12, dist: 240, y: 30 }
        props = [{ tipo: 'fitball', entre: ['manoD', 'manoI'], off: [0, -13, 2] }]
        mus = [['dorsal', 'Dorsal y espalda alta (se estiran)']]; break
      }
      case 'dorsal_fitball': {
        // Sentado en el fitball: saca el pecho (extensión) y lo hunde (flexión) moviendo la espalda alta.
        const pared = v === 'pared'
        const b = une(pared ? {} : BASES.sentado.p, sim('brazo', [-30, 0, 10]), sim('antebrazo', [-60, 0, 0]))
        // Solo se mueve el pecho (hinchar y deshinchar); la lumbar no.
        claves = R2(une(b, { pecho: [-14, 0, 0], cabeza: [-6, 0, 0] }), une(b, { pecho: [18, 0, 0], cabeza: [10, 0, 0] }), '⬆️ Hincha el pecho hacia delante', '⬇️ Deshíncalo redondeando la espalda alta', .2); dur = 4
        if (pared) props = [{ tipo: 'pared', bajo: 'pecho', clave: 0, off: [0, 0, -13], rot: [0, 0, 0] }]
        else { apoyo = BASES.sentado.apoyo; cam = BASES.sentado.cam; props = [{ tipo: 'fitball', bajo: 'cadera', clave: 0, hueco: 19 }] }
        mus = [['trapecio', 'Espalda alta (dorsal)']]; break
      }
      case 'talones_sentado_disco': {
        // Sentado en un cajón con el disco en el regazo: sube los talones (la rodilla sube con ellos).
        const b = BASES.sentado.p
        claves = R2(b, une(b, sim('muslo', [-96, 0, 10]), sim('pie', [32, 0, 0])), '⬆️ Sube los talones', '⬇️ Baja despacio')
        apoyo = { a: ['cadera'], aY: SENTADO_CADERA }; cam = BASES.sentado.cam
        props = [{ tipo: 'cajon', bajo: 'cadera', clave: 0, hueco: 8, off: [0, 0, 3] }, { tipo: 'disco', entre: ['piernaD', 'piernaI'], off: [0, 5, -14], rot: [90, 0, 0] }]
        mus = [['gemelos', 'Sóleo y gemelos']]; break
      }
      case 'pull_apart': if (v === 'codos' || v === 'arriba') {
        // Codos a 90° pegados al cuerpo: las manos se abren hacia fuera (rotación externa) juntando
        // las escápulas. Por encima de la cabeza: los brazos arriba se abren y bajan un poco.
        claves = v === 'codos'
          ? R2({ brazoD: [-4, 0, 8], antebrazoD: [-90, 0, 0], brazoI: [-4, 0, -8], antebrazoI: [-90, 0, 0] }, { brazoD: [-4, 65, 12], antebrazoD: [-90, 0, 0], brazoI: [-4, -65, -12], antebrazoI: [-90, 0, 0] }, '↔️ Abre las manos hacia fuera con los codos pegados', '➡️⬅️ Vuelve despacio')
          : R2(sim('brazo', [-170, 0, 10]), sim('brazo', [-150, 0, 55]), '↔️ Abre los brazos estirando la goma', '⬆️ Vuelve arriba despacio')
        props = [{ tipo: 'banda', entre: ['manoD', 'manoI'] }]
        mus = [['trapecio', 'Romboides y trapecio'], ['deltoides', 'Manguito rotador']]; break
      } else {
        // Brazos estirados delante, paralelos al suelo, la goma entre las manos: se separan
        // hacia los lados apretando las escápulas (la goma resiste en horizontal).
        claves = R2(une(sim('brazo', [-88, 0, 8]), sim('antebrazo', [-4, 0, 0])), une(sim('brazo', [-10, 0, 86]), sim('antebrazo', [-4, 0, 0])), '↔️ Abre los brazos apretando las escápulas', '➡️⬅️ Vuelve despacio')
        props = [{ tipo: 'banda', entre: ['manoD', 'manoI'] }]
        mus = [['trapecio', 'Romboides y trapecio medio'], ['deltoides', 'Deltoides posterior']]; break
      }
      case 'toracica_talones': {
        // Sentado sobre los talones con el tronco adelante, una mano en el suelo y la otra detrás de la
        // cabeza: el codo va hacia la muñeca de apoyo y luego se abre girando el tronco.
        // Base: la de sentado en los talones, con el tronco algo más alto para que quepa el brazo de apoyo.
        const b = une(TALONES, { raiz: [70, 0, 0], lumbar: [10, 0, 0], pecho: [8, 0, 0], cabeza: [-14, 0, 0] }, sim('muslo', [-125, 0, 8]), { brazoI: [-92, 0, -4], antebrazoI: [0, 0, 0], manoI: [-70, 0, 0], brazoD: [10, 0, 62], antebrazoD: [-20, 0, 125] })
        claves = R2(une(b, { pecho: [8, 20, 0], lumbar: [10, 8, 0] }), une(b, { pecho: [8, -45, 0], lumbar: [10, -15, 0], cabeza: [-14, -20, 0] }), '↘️ Lleva el codo hacia la muñeca de apoyo', '↗️ Abre girando hacia el techo', .15); dur = 4
        apoyo = { a: ['piernaD', 'piernaI'], aY: 3 }; suelo = true; cam = { alto: 24, dist: 220, y: 16 }
        mus = [['erectores', 'Rotación torácica']]; break
      }
      case 'piernas_pared': {
        // Boca arriba junto a la pared: las piernas suben estiradas y se quedan apoyadas en ella.
        const b = une(SUP, BR_SUELO)
        const z = v === 'abiertas' ? 38 : 4
        claves = [{ t: 0, fase: '⬆️ Sube las piernas a la pared', p: une(b, PIERNAS_DOBLADAS) }, { t: .3, p: une(b, sim('muslo', [-88, 0, 4]), sim('pierna', [0, 0, 0])) }, { t: .45, fase: v === 'abiertas' ? '↔️ Sepáralas y aguanta' : '⏸️ Déjalas ahí estiradas', p: une(b, sim('muslo', [-88, 0, z]), sim('pierna', [0, 0, 0])) }, { t: .9, p: une(b, sim('muslo', [-88, 0, z]), sim('pierna', [0, 0, 0])) }, { t: 1, p: une(b, PIERNAS_DOBLADAS) }]
        if (v === 'abiertas') mus = [['aductores', 'Aductores (se estiran)']]
        apoyo = { a: ['cadera'], aY: 8 }; suelo = true; cam = { alto: 18, dist: 240, y: 30 }; dur = 6
        props = [{ tipo: 'pared', bajo: 'cadera', clave: 1, off: [0, 0, 12], rot: [0, 0, 0] }]
        if (v !== 'abiertas') mus = [['isquios', 'Isquiotibiales (se estiran)']]; break
      }
      case 'noventa': {
        // Sentado en el suelo, rodillas a 90°: las dos rodillas caen a un lado y al otro (90/90),
        // girando la cadera de interna a externa.
        const b = une({ raiz: [-14, 0, 0], lumbar: [8, 0, 0] }, sim('muslo', [-105, 0, 12]), sim('pierna', [115, 0, 0]), sim('brazo', [30, 0, 20]))
        const cae = (s: number): Pose => ({ musloD: [-95, 0, 12 + 55 * s], musloI: [-95, 0, -12 + 55 * s], lumbar: [8, -12 * s, 0] })
        claves = alternaC(b, cae(1), cae(-1), '↘️ Rodillas a un lado (90/90)', '↙️ Y al otro'); dur = 4.4
        apoyo = { a: ['cadera'], aY: 7 }; suelo = true; cam = { alto: 22, dist: 220, y: 16 }
        mus = [['gluteo', 'Rotadores de cadera (movilidad)']]; break
      }
      case 'dorsal_pared': {
        // De cara a la pared con las manos apoyadas arriba: la cadera atrás y el pecho baja.
        const b = une({ raiz: [30, 0, 0], musloD: [-30, 0, 6], musloI: [-30, 0, -6] }, sim('brazo', [-150, 0, 10]))
        const fuera = une({ raiz: [78, 0, 0], musloD: [-78, 0, 6], musloI: [-78, 0, -6], pecho: [-12, 0, 0], cabeza: [-10, 0, 0] }, sim('brazo', [-170, 0, 10]))
        claves = R2(b, fuera, '⬇️ Cadera atrás, deja caer el pecho', '⬆️ Vuelve', .3); dur = 4.4
        props = [{ tipo: 'pared', bajo: 'manoD', clave: 1, off: [-8, 0, 3], rot: [0, 0, 0] }]
        mus = [['dorsal', 'Dorsal (se estira)']]; break
      }
      case 'cinchas_estira': {
        // Agarrado a las cinchas con los brazos estirados: se deja caer hacia atrás.
        const b = sim('brazo', [-110, 0, 12])
        claves = R2(b, une({ raiz: [-25, 0, 0], musloD: [-30, 0, 6], musloI: [-30, 0, -6], piernaD: [40, 0, 0], piernaI: [40, 0, 0] }, sim('brazo', [-150, 0, 12])), '⬅️ Déjate caer hacia atrás con los brazos estirados', '➡️ Vuelve', .3); dur = 4.4
        props = [{ tipo: 'goma', desde: 'manoD', hacia: [-2, 120, 70] }, { tipo: 'goma', desde: 'manoI', hacia: [2, 120, 70] }]
        mus = [['dorsal', 'Dorsal y pectoral (se estiran)']]; break
      }
      case 'ciatico': {
        // Sentado con la rodilla estirada: cabeza abajo y punta del pie adelante, cabeza arriba y punta atrás.
        const b = une(BASES.sentado.p, { musloD: [-88, 0, 10], piernaD: [12, 0, 0], lumbar: [10, 0, 0] })
        claves = R2(une(b, { cuello: [28, 0, 0], cabeza: [10, 0, 0], pieD: [30, 0, 0] }), une(b, { cuello: [-14, 0, 0], cabeza: [-8, 0, 0], pieD: [-25, 0, 0] }), '⬇️ Cabeza abajo y punta del pie adelante', '⬆️ Cabeza arriba y punta hacia ti', .1); dur = 3
        apoyo = { a: ['cadera'], aY: SENTADO_CADERA }; cam = BASES.sentado.cam; props = [...(BASES.sentado.props || [])]
        mus = [['isquios', 'Nervio ciático (movilidad)']]; break
      }
      case 'cervical_triceps': {
        // Estiramiento de tríceps (brazo arriba con el codo doblado y la otra mano en el codo) + giros de cabeza.
        const b = une(BASES.sentado.p, { brazoD: [-172, 0, 6], antebrazoD: [-150, 0, 0], brazoI: [-155, 0, 25], antebrazoI: [-95, 0, 0] })
        claves = alternaC(b, { cuello: [0, 40, 0] }, { cuello: [0, -40, 0] }, '↪️ Gira la cabeza a un lado', '↩️ Y al otro'); dur = 4.4
        apoyo = BASES.sentado.apoyo; cam = BASES.sentado.cam; props = [...(BASES.sentado.props || [])]
        mus = [['triceps', 'Tríceps (se estira)'], ['trapecio', 'Cuello (movilidad)']]; break
      }
      case 'biceps_est': {
        // Brazos estirados por detrás, palmas hacia abajo y manos juntas: se suben un poco y se abre el pecho.
        const b = une(sim('brazo', [30, 0, 8]), sim('antebrazo', [0, 0, 0]), { antebrazoD: [0, -70, 0], antebrazoI: [0, 70, 0] })
        claves = R2(b, une(b, sim('brazo', [52, 0, 6]), { pecho: [-8, 0, 0] }), '⬆️ Sube los brazos por detrás, codos estirados', '⏸️ Aguanta abriendo el pecho', .4); dur = 4.4
        mus = [['biceps', 'Bíceps (se estira)'], ['pectoral', 'Pectoral']]; break
      }
      case 'coord_pierna': {
        // Sube una rodilla y la mano contraria la toca (y al revés).
        const d: Pose = { musloD: [-90, 0, 4], piernaD: [90, 0, 0], brazoI: [-50, 0, 20], antebrazoI: [-30, 0, 0], lumbar: [6, 12, 0] }
        const i: Pose = { musloI: [-90, 0, -4], piernaI: [90, 0, 0], brazoD: [-50, 0, -20], antebrazoD: [-30, 0, 0], lumbar: [6, -12, 0] }
        claves = alternaC({}, d, i, '🤚 Sube la rodilla y chócala con la mano contraria', '🤚 Ahora la otra'); dur = 2.4
        apoyo = undefined; mus = [['core', 'Coordinación'], ['cuadriceps', 'Flexores de cadera']]; break
      }
      case 'coord_palmas': {
        // Palmada delante y luego las palmas a los muslos.
        const palmas = une(sim('brazo', [-80, 0, 2]), sim('antebrazo', [-20, 0, 0]))
        const muslos = une(sim('brazo', [-20, 0, 6]), sim('antebrazo', [-30, 0, 0]))
        claves = [{ t: 0, fase: '👏 Choca las palmas', p: palmas }, { t: .45, fase: '🦵 Ahora en los muslos', p: muslos }, { t: .55, p: muslos }, { t: 1, p: palmas }]; dur = 1.4
        mus = [['deltoides', 'Coordinación de brazos']]; break
      }
      case 'pectoral_cuadrupedia': {
        // A cuatro patas, el brazo que estira apoyado de lado en el cajón: el pecho baja hacia el suelo.
        const b = une(CUATRO, { brazoD: [-10, 0, 85], manoD: [0, 0, 0], antebrazoD: [0, 0, 0] })
        claves = R2(b, une(b, { pecho: [0, -18, 0], raiz: [90, 0, -8] }), '⬇️ Deja caer el pecho al suelo', '⬆️ Suelta', .3); dur = 4.4
        apoyo = { a: ['piernaD', 'piernaI'], aY: 2.6, b: ['manoI'], bY: 2.2 }; suelo = true; cam = { alto: 26, dist: 220, y: 16 }
        props = [{ tipo: 'cajon', bajo: 'manoD', clave: 0, hueco: 2 }]
        mus = [['pectoral', 'Pectoral (se estira)']]; break
      }
      case 'isquio_suelo': {
        // Sentado en el suelo con las piernas estiradas: las manos van a la punta de los pies.
        const b = une(BASES.suelo_sentado.p, sim('brazo', [-60, 0, 8]))
        claves = R2(b, une({ raiz: [30, 0, 0], lumbar: [20, 0, 0], pecho: [12, 0, 0], cabeza: [6, 0, 0] }, sim('muslo', [-120, 0, 6]), sim('brazo', [-80, 0, 6])), '⬇️ Lleva las manos a la punta de los pies', '⬆️ Suelta', .3); dur = 4.4
        apoyo = BASES.suelo_sentado.apoyo; suelo = true; cam = BASES.suelo_sentado.cam
        mus = [['isquios', 'Isquiotibiales (se estiran)']]; break
      }
      case 'triceps_est': {
        // El brazo estirado arriba y luego se dobla el codo llevando la mano detrás de la cabeza;
        // la otra mano empuja el codo.
        const arriba: Pose = { brazoD: [-172, 0, 6], antebrazoD: [0, 0, 0] }
        const doblado: Pose = { brazoD: [-172, 0, 6], antebrazoD: [-150, 0, 0], brazoI: [-155, 0, 25], antebrazoI: [-95, 0, 0] }
        claves = [{ t: 0, fase: '⬆️ Brazo estirado arriba', p: arriba }, { t: .3, fase: '⤵️ Dobla el codo, la mano detrás de la cabeza', p: doblado }, { t: .85, fase: '⏸️ La otra mano empuja el codo', p: doblado }, { t: 1, p: arriba }]; dur = 5
        mus = [['triceps', 'Tríceps (se estira)']]; break
      }
      case 'esfinge': {
        // Boca abajo en esfinge (antebrazos, pecho arriba) y luego sentado en los talones con los brazos delante.
        // Esfinge: los antebrazos en el suelo bajo los hombros (brazo vertical, antebrazo hacia delante).
        const esf = une({ raiz: [90, 0, 0], lumbar: [-22, 0, 0], pecho: [-14, 0, 0], cabeza: [-15, 0, 0] }, sim('brazo', [-54, 0, 10]), sim('antebrazo', [-90, 0, 0]))
        const talones = TALONES
        claves = R2(esf, talones, '⬅️ Lleva el peso atrás, sentado en los talones', '➡️ Vuelve a la esfinge', .2); dur = 5
        apoyo = { a: ['piernaD', 'piernaI'], aY: 3 }; suelo = true; cam = { alto: 20, dist: 240, y: 16 }
        mus = [['erectores', 'Columna (movilidad)'], ['dorsal', 'Dorsal (se estira)']]; break
      }
      case 'psoas_est': {
        // Mantenido en caballero con la cadera adelante.
        claves = aguantaC(une(CAB, { musloD: [-80, 0, 6], piernaD: [100, 0, 0], musloI: [20, 0, -4] }, sim('brazo', [-10, 0, 10]), { avance: [0, 0, 6] }), '⏸️ Cadera adelante, aguanta'); dur = 5
        apoyo = { a: ['pieD', 'piernaI'], aY: 3 }; suelo = true
        mus = [['cuadriceps', 'Psoas (se estira)']]; break
      }
      case 'nino': {
        // Desde cuatro patas: siéntate en los talones estirando los brazos adelante (la cabeza no se mueve).
        const talones = TALONES
        claves = R2(CUATRO, talones, '⬅️ Siéntate en los talones con los brazos adelante', '➡️ Vuelve a cuatro patas', .3); dur = 4.4
        apoyo = { a: ['piernaD', 'piernaI'], aY: 2.6 }; suelo = true; cam = { alto: 24, dist: 230, y: 16 }
        mus = [['dorsal', 'Espalda (descompresión)']]; break
      }
      case 'talones_sentadilla': {
        claves = R2(SEMI, une(SEMI, sim('pie', [24, 0, 0]), { alto: [7, 0, 0] }), '⬆️ Sube los talones sin subir la cadera', '⬇️ Baja despacio')
        mus = [['gemelos', 'Gemelos y sóleo'], ['cuadriceps', 'Cuádriceps (isométrico)']]; break
      }
    }
    return { dur, claves, apoyo, suelo, cam, props, musculos: mus, ...(desplaza ? { desplaza } : {}) }
  },
}

/** Por el nombre: los patrones completos. */
export function patronDe(nombre: string, pos: string[], mat: string[]): { mov: string, p: Record<string, string> } | null {
  const n = llano(nombre), ps = llano(pos.join(' ')), ms = llano(mat.join(' '))
  const P = (tipo: string, v = 'normal') => ({ mov: 'patron', p: { tipo, var: v } })
  if (/^trabajo postural/.test(n)) return P('postural', /pared/.test(n + ' ' + ms) ? 'pared' : /supino/.test(n + ' ' + ps) ? 'supino' : /sedestacion|sentado/.test(n + ' ' + ps) ? 'sentado' : /sentadilla/.test(n) ? 'sentadilla' : 'normal')
  if (/^estiramiento (de )?cuadriceps/.test(n)) return P('cuadriceps_est', /prono|boca abajo/.test(n + ' ' + ps) ? 'prono' : /lateral|de lado/.test(n + ' ' + ps) ? 'lateral' : 'normal')
  if (/elevador de la escapula/.test(n)) return P('elevador')
  if (/^extension de triceps con (goma|banda)/.test(n)) return P('triceps_goma')
  if (/^empuje frontal (sobre|con) fitball/.test(n)) return P('empuje_fitball')
  if (/^sentadilla asistida en suspension/.test(n)) return P('sentadilla_cinchas')
  if (/^respiracion en sentadilla profunda con cinchas/.test(n)) return P('sentadilla_cinchas', 'respira')
  if (/mariposa/.test(n)) return P('mariposa')
  if (/^flexion de tronco en bipedestacion/.test(n)) return P('flexion_tronco')
  if (/^estiramiento (de |del )?abductor/.test(n)) return P(/aro/.test(n + ' ' + ms) ? 'abductor_aro' : 'abductor_pie')
  if (/psoas.*rotacion/.test(n)) return P('psoas_rotacion')
  if (/^flexo.?extension de rodilla con aro/.test(n)) return P('rodilla_aro')
  if (/^abrazo al bebe/.test(n)) return P('abrazo_bebe')
  if (/^coordinacion.*palma.*pierna contraria|^coordinacion.*mano.*rodilla/.test(n)) return P('coord_pierna')
  if (/^coordinacion.*palmas y muslos/.test(n)) return P('coord_palmas')
  if (/^curl de isquios con balon/.test(n)) return { mov: 'fitball_supino', p: { tipo: 'curl' } }
  if (/^estiramiento (de )?pectoral en cuadrupedia/.test(n)) return P('pectoral_cuadrupedia')
  if (/^sentarse y levantarse de una silla/.test(n)) return { mov: 'sentadilla', p: { tipo: 'silla' } }
  if (/^estiramiento (de |del )?isquio.*sentado en el suelo|^estiramiento (de |del )?isquio.*piernas estiradas/.test(n)) return P('isquio_suelo')
  if (/^estiramiento (de |del )?aductores? en (la )?pared/.test(n)) return P('piernas_pared', 'abiertas')
  if (/^rotacion de cadera pies en (el )?suelo/.test(n)) return { mov: 'core', p: { tipo: 'limpiaparabrisas', piernas: 'dobladas', con: 'goma' } }
  if (/^estiramiento (de )?triceps/.test(n)) return P('triceps_est')
  if (/^estiramiento (de |del )?biceps/.test(n)) return P('biceps_est')
  if (/esfinge/.test(n)) return P('esfinge')
  if (/^estiramiento (de |del )?psoas$/.test(n)) return P('psoas_est')
  if (/^estiramiento (de |del )?isquio.*aro/.test(n)) return P('isquio_banda', 'aro')
  if (/^descompresion en cuadrupedia/.test(n)) return P('nino')
  if (/^retraccion escapular con banda$/.test(n)) return P('pull_apart')
  if (/^retraccion escapular con banda con codos/.test(n)) return P('pull_apart', 'codos')
  if (/^retraccion escapular con banda por encima/.test(n)) return P('pull_apart', 'arriba')
  if (/^movilidad toracica en cuadrupedia sentado sobre los talones/.test(n)) return P('toracica_talones')
  if (/^flexo.?extension de munecas? supino$/.test(n)) return P('muneca_roller', 'supino')
  if (/piernas? (a|en) la pared/.test(n)) return P('piernas_pared')
  if (/90.?90|^rotacion de cadera.*suelo/.test(n)) return P('noventa')
  if (/^estiramiento (de |del )?dorsal( en| contra)?( la)? pared$|^estiramiento (de |del )?dorsal$/.test(n)) return P('dorsal_pared')
  if (/^estiramiento (en|con) cinchas/.test(n)) return P('cinchas_estira')
  if (/ciatic/.test(n)) return P('ciatico')
  if (/^rotacion cervical con/.test(n)) return P('cervical_triceps')
  if (/^movilidad dorsal (apoyad[oa] )?(en|contra) (la )?pared/.test(n)) return P('dorsal_fitball', 'pared')
  if (/^estiramiento (de )?gluteo (en )?sedestacion/.test(n)) return P('gluteo_sentado')
  if (/^flexion de rodilla sobre fitball/.test(n)) return { mov: 'fitball_supino', p: { tipo: 'flexo_rodilla' } }
  if (/^pectoral con aro|^apretar (el )?aro.*pecho/.test(n)) return P('pectoral_aro')
  if (/^rotacion de cadera con pierna estirada/.test(n)) return P('rotacion_pierna_estirada')
  if (/^jalon al pecho/.test(n)) return P('jalon')
  if (/^equilibrio unipodal botando/.test(n)) return P('botar', 'unipodal')
  if (/^extension dorsal con brazos sobre fitball/.test(n)) return P('extension_dorsal_fitball')
  if (/^movilidad dorsal en fitball/.test(n)) return P('dorsal_fitball')
  if (/^elevacion de talones (en )?sedestacion con disco/.test(n)) return P('talones_sentado_disco')
  if (/^apertura en libro/.test(n)) return P('libro', /rodillo|roller/.test(n + ' ' + ms) ? 'roller' : 'normal')
  if (/^caida de talones/.test(n)) return P('caida_talones')
  if (/mano sobre la mesa|manos? por la mesa/.test(n)) return P('mesa', /lados|diagonal/.test(n) ? 'lados' : /otra mano/.test(n) ? 'empuja' : 'normal')
  if (/^estabilizacion cervical/.test(n)) return P('cervical_iso', /lateral/.test(n) ? 'lateral' : /extension|posterior|nuca/.test(n) ? 'posterior' : 'normal')
  if (/^estiramiento mantenido de muneca.*(mesa|palma)/.test(n)) return P('muneca_estira', 'mesa')
  if (/^estiramiento mantenido de muneca/.test(n)) return P('muneca_estira', 'mano')
  if (/^extension de muneca agarrando/.test(n)) return P('muneca_estira', 'mano')
  if (/^flexion de muneca agarrando/.test(n)) return P('muneca_estira', 'flexion_mano')
  if (/^extension de muneca con manos/.test(n)) return P('muneca_estira', 'rezo')
  if (/^flexion de muneca entre manos/.test(n)) return P('muneca_estira', 'dorso')
  if (/^extension de muneca con cajon/.test(n)) return P('muneca_estira', 'cajon')
  if (/^extension terminal de rodilla/.test(n)) return P('tke')
  if (/^flexion activa.*rodilla/.test(n)) return P('flexion_activa')
  if (/^flexion de rodilla sentado en fitball/.test(n)) return P('fitball_rodilla_goma')
  if (/^flexion de rodilla prono (en|sobre) fitball/.test(n)) return P('fitball_prono_rodilla')
  if (/^flexo.?extension de munecas? (prono|supin[oa]) pasiva/.test(n)) return P('muneca_pasiva', /supin/.test(n) ? 'supino' : 'normal')
  if (/^flexo.?extension de munecas?.*(subiendo peso|con roller)/.test(n)) return P('muneca_roller', /supin/.test(n) ? 'supino' : 'normal')
  if (/^flexo.?extension de munecas? tras la cadera/.test(n)) return P('muneca_cadera')
  if (/^lanzamiento de muneca/.test(n)) return P('lanzamiento_muneca')
  if (/^peso muerto con rodilla sobre cajon/.test(n)) return P('pm_rodilla_cajon')
  if (/^sentadilla sumo/.test(n)) return P('sumo_kb', /cajon/.test(n) ? 'cajon' : 'normal')
  if (/^y-t-w|^ytw/.test(n)) return P('letras', 'ytw')
  if (/^(t|w|y) en prono/.test(n)) return P('letras', n[0])
  if (/^estiramiento (de )?pectoral.*cajon/.test(n)) return P('pectoral_cajon')
  if (/espaldera/.test(n)) return P('espaldera')
  if (/^balanceo de kettlebell cruzando/.test(n)) return P('swing_lunge')
  if (/^antirrotacion de rodillas/.test(n)) return P('antirrotacion_rodillas')
  if (/^antirrotacion sacudiendo saco/.test(n)) return P('antirrotacion_rodillas', 'saco')
  if (/^burpee/.test(n)) return P('burpee')
  if (/^sentadilla con press de hombro/.test(n)) return P('thruster')
  if (/^arrancada/.test(n)) return P('arrancada')
  if (/^cargada y press/.test(n)) return P('cargada_press')
  if (/^cargada/.test(n)) return P('cargada')
  if (/^sentadilla landmine con giro/.test(n)) return P('landmine_giro')
  if (/^sentadilla landmine/.test(n)) return P('landmine_sentadilla')
  if (/^press de hombro.*landmine/.test(n)) return P('landmine_press', /caballero/.test(n) ? 'caballero' : /rodillas/.test(n) ? 'rodillas' : /sedestacion|sentado/.test(n) ? 'sentado' : /sentadilla/.test(n) ? 'sentadilla' : 'de_pie')
  if (/^press militar|^press de hombros?\b/.test(n)) return { mov: 'press_hombros', p: { posicion: /sentado|sedestacion/.test(n + ' ' + ps) ? 'sentado' : 'de_pie', carga: /barra/.test(n + ' ' + ms) ? 'barra' : /kettlebell/.test(n + ' ' + ms) ? 'kettlebell' : 'mancuernas' } }
  if (/^boxeador/.test(n)) return P('boxeador')
  if (/^lanzar (la )?pelota|^lanzamiento de pelota/.test(n)) return P('lanzar')
  if (/^botar (la )?pelota/.test(n)) return P('botar')
  if (/^marcha lateral/.test(n) && /band/.test(n + ' ' + ms)) return P('marcha_lateral', /tobillo/.test(n) ? 'tobillos' : 'normal')
  if (/curl (femoral|de isquios).*polea/.test(n)) return P('curl_femoral_polea', /sentado|sedestacion/.test(n + ' ' + ps) ? 'sentado' : 'normal')
  if (/ecom|esternocleido/.test(n)) return P('ecom')
  if (/retraccion cervical.*pared/.test(n)) return P('retraccion_pared')
  if (/^estiramiento cervical.*pared/.test(n)) return P('cervical_pared')
  if (/^estiramiento dorsal decubito lateral sobre pelota/.test(n)) return P('dorsal_pelota')
  if (/^lunge de tobillo/.test(n)) return P('lunge_tobillo')
  if (/^extension de rodilla de pie con fitball/.test(n)) return P('rodilla_fitball_pared')
  if (/^press de pecho con aduccion con pelota/.test(n)) return P('press_pecho_pelota')
  if (/^abduccion de hombro con pica/.test(n)) return P('abd_hombro_pica')
  if (/^estiramiento (de )?isquio.*banda/.test(n)) return P('isquio_banda')
  if (/^skipping/.test(n)) return P('skipping')
  if (/^curl.*arana/.test(n)) return P('curl_arana')
  if (/^extension de cuadriceps sentado con kettlebell y roller/.test(n)) return P('cuadriceps_roller')
  if (/^extension toracica (en|sobre) (el )?roller/.test(n)) return P('toracica_roller')
  if (/^rotacion de cadera.*deslizador/.test(n)) return P('rotacion_deslizador')
  if (/^fondos en banco/.test(n)) return P('fondos', /extendidas/.test(n) ? 'extendidas' : /pies elevados/.test(n) ? 'pies_elevados' : 'normal')
  if (/^plancha copenha/.test(n)) return P('copenhague', /rodilla/.test(n) ? 'rodilla' : /mano/.test(n) ? 'mano' : 'normal')
  if (/^pull ?over/.test(n) && !/polea|banda/.test(n + ' ' + ms)) return P('pullover', /cruzado/.test(n) ? 'cruzado' : /barra/.test(n + ' ' + ms) ? 'barra' : 'normal')
  if (/^abduccion de cadera.*almeja|^almeja/.test(n)) return P('almeja')
  if (/^elevacion de talones en sentadilla/.test(n)) return P('talones_sentadilla')
  if (/^peso muerto sumo/.test(n)) return { mov: 'peso_muerto', p: { tipo: 'sumo', carga: /kettlebell/.test(ms) ? 'kettlebell' : 'barra' } }
  if (/^balanceo de kettlebell/.test(n)) return { mov: 'swing', p: {} }
  if (/psoas.*cajon/.test(n)) return { mov: 'flexor_cajon', p: {} }
  if (/^equilibrio.*abduccion/.test(n)) return { mov: 'una_pierna', p: { tipo: 'abduccion' } }
  if (/^subir y bajar del cajon|^subida al cajon/.test(n)) return { mov: 'subida_cajon', p: { carga: /mancuerna/.test(ms) ? 'mancuernas' : 'ninguna' } }
  return null
}

// ── DE LAS ETIQUETAS A LOS PARÁMETROS ────────────────────────────────────────
const llano = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
/** Articulación + movimiento (nombres de la biblioteca) → gesto. null si no hay uno hecho. */
export function gestoDe(art: string, mov: string): string | null {
  const a = llano(art), m = llano(mov)
  const es = (re: RegExp) => re.test(m)
  // Lo que se aguanta sin mover (antiextensión, antirrotación…): estabilidad en su postura.
  if (es(/^anti/)) return 'aguanta'
  if (/costal|torac/.test(a) && es(/expansion|inspir|respir/)) return 'respira'
  if (es(/circunduc/)) return /coxofemoral|cadera/.test(a) ? 'cadera_circ' : /glenohumeral|hombro/.test(a) ? 'hombro_circ' : /tobillo/.test(a) ? 'tobillo_circ' : null
  if (/codo|radio/.test(a) && es(/supin|pronac/)) return 'codo_supin'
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
  if (/tobillo/.test(a)) return es(/plantar/) ? 'tobillo_plantar' : es(/dorsi/) ? 'tobillo_dorsi' : es(/inversion/) ? 'tobillo_inv' : es(/eversion/) ? 'tobillo_ev' : null
  if (/lumbar|dorsal|columna|toracic/.test(a)) return es(/lateral/) ? 'tronco_flexlat' : es(/rotacion/) ? 'tronco_rot' : es(/^flex/) ? 'tronco_flex' : es(/^ext/) ? 'tronco_ext' : null
  if (/cervical/.test(a) && es(/retrac|protrac/)) return 'cuello_retrac'
  if (/cervical/.test(a)) return es(/lateral/) ? 'cuello_flexlat' : es(/rotacion/) ? 'cuello_rot' : es(/^flex/) ? 'cuello_flex' : es(/^ext/) ? 'cuello_ext' : null
  return null
}
/** Etiqueta de posición → postura de partida. */
export function posDe(nombres: string[], materiales: string[] = []): string {
  const t = llano(nombres.join(' ')), mt = llano(materiales.join(' '))
  if (/suspendid|colgad/.test(t)) return 'colgado'
  if (/cuadrupedia|cuatro patas/.test(t)) return 'cuadrupedia'
  // Boca arriba: «Piernas a 90» = en el aire; «Rodillas flexionadas» = pies apoyados.
  // Boca arriba con banco de material (o «En banco»): tumbado en el banco; inclinado si lo dice.
  if (/supino|decubito supino|boca arriba|en banco/.test(t) && (/banco/.test(mt) || /en banco/.test(t))) return /inclinad/.test(t) ? 'en_banco_inclinado' : 'en_banco'
  if (/supino|decubito supino|boca arriba/.test(t)) return /piernas a 90/.test(t) ? 'supino_90' : /rodillas flexionadas/.test(t) ? 'supino_rodillas' : 'supino'
  if (/prono|decubito prono|boca abajo/.test(t)) return 'prono'
  if (/decubito lateral|de lado|tumbado de lado/.test(t)) return 'lateral'
  // Solo arrodillado: «Rodillas flexionadas / elevadas / al pecho» no son estar de rodillas.
  if (/caballero/.test(t)) return 'caballero'
  if (/arrodillad|de rodillas/.test(t)) return 'rodillas'
  // «sentadilla» no es estar sentado.
  if (/\bsentad[oa]s?\b|sedestacion/.test(t)) return /en el suelo/.test(t) ? 'suelo_sentado' : 'sentado'
  if (/sentadilla/.test(t)) return 'sentadilla'
  return 'de_pie'
}
/** Etiqueta de material → material. */
export function matDe(nombres: string[]): string {
  const t = llano(nombres.join(' '))
  if (/polea/.test(t)) return 'polea'
  if (/fitball/.test(t)) return 'fitball'
  if (/bosu/.test(t)) return 'bosu'
  if (/roller|rodillo/.test(t)) return 'roller'
  if (/stick|pica|baston/.test(t)) return 'baston'
  if (/kettlebell/.test(t)) return 'kettlebell'
  if (/mancuerna/.test(t)) return 'mancuerna'
  if (/barra/.test(t) && !/dominad/.test(t)) return 'barra'
  if (/disco/.test(t)) return 'disco'
  if (/goma|banda|mini ?band|elastic/.test(t)) return 'goma'
  if (/pelota|balon/.test(t)) return 'pelota'
  return 'ninguno'
}

/**
 * LA ANIMACIÓN QUE SALE DE SUS ETIQUETAS (borrador). `nombre(id)` da el nombre y la
 * categoría de una etiqueta. El gesto es el de su anatomía marcado como principal (o
 * el primero con movimiento). null si no hay un gesto hecho para lo que tiene.
 */
export function desdeEtiquetas(ej: any, etiqueta: (id: string) => { nombre: string, cat: string } | null): { mov: string, p: Record<string, string> } | null {
  // Masaje (roller, pelota, rodillo plantar): por la zona de su nombre.
  const zm = zonaMasaje(ej?.nombre || '')
  if (zm && !/aquiles con crema/.test(llano(ej?.nombre || ''))) return { mov: 'masaje', p: { zona: zm, con: /pelota|rodillo plantar/.test(llano(ej?.nombre || '')) ? 'pelota' : 'roller' } }
  // Abdominales y core: animación entera según el nombre y la posición/material.
  const etsC = (Array.isArray(ej?.etiquetas) ? ej.etiquetas : []).map((id: string) => etiqueta(String(id))).filter(Boolean) as { nombre: string, cat: string }[]
  const pc = coreDe(ej?.nombre || '', etsC.filter(e => e.cat === 'posicion').map(e => e.nombre), etsC.filter(e => e.cat === 'material').map(e => e.nombre))
  if (pc) return { mov: 'core', p: pc }
  const pt = patronDe(ej?.nombre || '', etsC.filter(e => e.cat === 'posicion').map(e => e.nombre), etsC.filter(e => e.cat === 'material').map(e => e.nombre))
  if (pt) return pt
  const pn = porNombre(ej?.nombre || '', etsC.filter(e => e.cat === 'material').map(e => e.nombre))
  if (pn) return pn
  const pf = flexionDe(ej?.nombre || '')
  if (pf) return { mov: 'flexion_brazos', p: pf }
  const acc: any[] = Array.isArray(ej?.anatomia?.acc) ? ej.anatomia.acc : []
  const orden = [...acc.filter(x => x?.p && x?.m), ...acc.filter(x => !x?.p && x?.m)]
  let gesto: string | null = null
  for (const x of orden) { const a = etiqueta(String(x.a)), m = etiqueta(String(x.m)); if (a && m) { gesto = gestoDe(a.nombre, m.nombre); if (gesto) break } }
  const nombres0 = (cat: string) => (Array.isArray(ej?.etiquetas) ? ej.etiquetas : []).map((id: string) => etiqueta(String(id))).filter((e: any) => e && e.cat === cat).map((e: any) => e.nombre as string)
  // Codo que se dobla + hombro que se extiende = remo (si no, salía un pullover).
  const pares = orden.map(x => [llano(etiqueta(String(x.a))?.nombre || ''), llano(etiqueta(String(x.m))?.nombre || '')])
  if (pares.some(([a, m]) => /codo/.test(a) && /^flex/.test(m)) && pares.some(([a, m]) => /glenohumeral|hombro/.test(a) && /^ext/.test(m))) gesto = 'remo'
  // Aperturas de pecho: aducción HORIZONTAL (cerrar los brazos por delante).
  if (/^aperturas? de pecho/.test(llano(ej?.nombre || ''))) gesto = 'hombro_aduc_h'
  // Codo que se estira + hombro que sube (flexión/abducción) = press; tumbado, press de pecho.
  // Codo que se estira + aducción de hombro = press de pecho.
  const codoExt = pares.some(([a, m]) => /codo/.test(a) && /^ext/.test(m))
  const tumbadoP = /supino|en banco/.test(llano(nombres0('posicion').join(' ')))
  if (codoExt && pares.some(([a, m]) => /glenohumeral|hombro/.test(a) && /^(flex|abd)/.test(m))) gesto = tumbadoP ? 'press_pecho' : 'press_hombro'
  else if (codoExt && pares.some(([a, m]) => /glenohumeral|hombro/.test(a) && /^ad+uc/.test(m))) gesto = 'press_pecho'
  if (!gesto) return null
  const ets = (Array.isArray(ej?.etiquetas) ? ej.etiquetas : []).map((id: string) => etiqueta(String(id))).filter(Boolean) as { nombre: string, cat: string }[]
  const nombres = (cat: string) => ets.filter(e => e.cat === cat).map(e => e.nombre)
  const todo = [ej?.nombre || '', ...ets.map(e => e.nombre)]
  const lado = String(ej?.por_defecto?.lado || '')
  const iso = /isometric/i.test(llano(String(ej?.por_defecto?.regimen || '')))
  // En los de muñeca (y con «agarre supino/prono» en el nombre), supino y prono hablan de
  // la MANO, no de estar tumbado: se quitan de la postura y pasan al agarre.
  const nom = llano(ej?.nombre || '')
  const deMano = /^muneca|^codo_supin/.test(gesto)
  const esAgarre = (t: string) => /^(supino|prono|supinacion|pronacion)$/.test(llano(t))
  const posN = deMano ? nombres('posicion').filter(t => !esAgarre(t)) : nombres('posicion')
  const nomPos = deMano ? nom.replace(/\b(agarre )?(supino|prono|supinacion|pronacion)\b/g, '') : nom.replace(/\bagarre (supino|prono|neutro)\b/g, '')
  // Si el nombre lo dice, manda el nombre; si no, la etiqueta.
  const tAg = deMano ? (/supin|pron/.test(nom) ? nom : llano(nombres('posicion').join(' '))) : (nom.match(/agarre (supino|prono)/)?.[0] || '')
  // Muñeca sin agarre dicho: la flexión con la palma arriba y la extensión con la palma abajo (como
  // se hacen con mancuerna); así se ve como flexo-extensión y no como desviación.
  const agarre = /supin/.test(tAg) ? 'supino' : /pron/.test(tAg) ? 'prono' : gesto === 'muneca_flex' ? 'supino' : /^muneca/.test(gesto) ? 'prono' : 'normal'
  return { mov: 'generico', p: {
    // Tobillo «sentado»: en el suelo con las piernas estiradas (así se hace en el centro).
    gesto, pos: ((q: string) => /^tobillo/.test(gesto) && (q === 'sentado' || /^(eversion|inversion) con banda/.test(nom)) ? 'suelo_sentado' : q)(posDe([...posN, nomPos], nombres('material'))), mat: matDe([...nombres('material'), ej?.nombre || '']), agarre,
    pelota: /tobillo/.test(nom) ? 'tobillos' : 'rodillas',
    sobre: deMano && /caj/.test(llano(nombres('material').join(' '))) ? 'cajon' : 'nada',
    lado: /alterno/i.test(lado) || /altern/i.test(llano(todo.join(' '))) ? 'alterno' : /unilateral/i.test(lado) ? 'uni' : 'bi',
    ritmo: iso ? 'iso' : 'dinamico',
  } }
}
