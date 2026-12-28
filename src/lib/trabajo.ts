/**
 * CÓMO SE MIDE EL TRABAJO (Ajustes › Entrenador).
 *
 * Para poder decir "este paciente dedica el 30 % al hombro" hace falta una unidad
 * común entre un 3×10 y una plancha de 45 s: los SEGUNDOS DE TRABAJO EFECTIVO.
 *   · Por repeticiones: reps × segundos por repetición. La repetición dura la suma de
 *     sus ejecuciones (concéntrico 2 s + excéntrico 4 s = 6 s), porque son combinables.
 *   · Por tiempo: los segundos de la serie. Si es "aguanta lo que puedas" y no se
 *     apuntó cuánto, se usa el valor por defecto y queda marcado como estimado.
 *   · El descanso no cuenta (se puede encender).
 *
 * Las intensidades dicen PARA QUÉ es el trabajo (fuerza máxima, movilidad, equilibrio…)
 * y con qué reps/tiempo suele hacerse. Las ejecuciones dicen CÓMO se hace.
 * Todo es editable: aquí solo están los valores de partida.
 */

export type FamiliaIntensidad =
  | 'fuerza' | 'potencia' | 'cardio' | 'movilidad' | 'estiramiento' | 'equilibrio' | 'control' | 'respiracion' | 'liberacion'

export const FAMILIAS: [FamiliaIntensidad, string][] = [
  ['fuerza', 'Fuerza'], ['potencia', 'Potencia'], ['cardio', 'Aeróbico'], ['movilidad', 'Movilidad'], ['estiramiento', 'Estiramiento'],
  ['equilibrio', 'Equilibrio'], ['control', 'Control motor'], ['respiracion', 'Respiración'], ['liberacion', 'Liberación'],
]

export interface Intensidad {
  id: string
  nombre: string
  familia: FamiliaIntensidad
  repsMin?: number | null
  repsMax?: number | null          // vacío = sin tope ("21 o más")
  segMin?: number | null
  segMax?: number | null
  descanso?: number | null         // segundos sugeridos entre series
  carga: boolean                   // si suma como carga en el mapa (un masaje pinta la zona, pero no es carga)
  /** EN QUÉ CONTADOR SUMA (Manu, 24 dic): carga muscular, trabajo de rango, aeróbico o nada (masaje).
   *  Sustituye a «carga» (que queda como «suma algo»). Sin poner, se deduce del tipo. */
  cuenta?: Cuenta
  /** Qué es y cómo se reconoce (Ajustes › Entrenador; Manu, 24 dic). */
  desc?: string
  /** Qué casillas lleva: por repeticiones, por tiempo. Sin poner, se deduce de lo que tenga. */
  mide?: { reps?: boolean, seg?: boolean }
  color: string
}

export interface Ejecucion {
  id: string
  nombre: string
  grupo: 'fuerza' | 'estiramiento'
  segRep: number | null            // segundos por repetición; null = se mide por tiempo
  desc?: string
  /** Color de su raya en Ajustes (como las intensidades). */
  color?: string
}

export interface ConfigTrabajo {
  v: 1
  intensidades: Intensidad[]
  ejecuciones: Ejecucion[]
  aguantaSeg: number               // "aguanta lo que puedas" sin tiempo apuntado
  segRepDefecto: number            // reps sin ejecución elegida
  contarDescanso: boolean
  /** Ya no se usa: el unilateral cuenta SIEMPRE doble en el tiempo (lib/trabajo, factorLado). */
  unilateralDoble?: boolean
  /** Ejecuciones de serie quitadas a propósito (para no volver a añadirlas). */
  quitadas?: string[]
  /** Descripción editable de cada lado (Bilateral, Unilateral, Alterno). */
  ladosDesc?: Record<string, string>
  /** Qué va al principio, en el centro y al final de una sesión montada sola. */
  orden?: OrdenSesion
  /** Cómo monta el centro (variedad, ritmo, descanso activo…): lib/estiloEntreno. */
  estilo?: import('./estiloEntreno').EstiloEntreno
  /** LOS GRUPOS DE INTENSIDADES (Manu, 28 dic): renombrables y se pueden crear más. Cada
   *  grupo junta una o varias familias; uno nuevo trae su propia familia (su id). */
  grupos?: GrupoIntensidad[]
}
export type GrupoIntensidad = { id: string, t: string, ayuda?: string, fams: string[] }
export const GRUPOS_DEFECTO: GrupoIntensidad[] = [
  { id: 'fuerza', t: 'Fuerza', ayuda: 'Por repeticiones: de la fuerza máxima a la resistencia.', fams: ['fuerza'] },
  { id: 'potencia', t: 'Potencia', ayuda: 'Se distinguen por el tipo de ejercicio, no por las repeticiones: con carga a máxima velocidad (potencia), sprints sin carga (velocidad) o saltos y rebotes (pliometría).', fams: ['potencia'] },
  { id: 'cardio', t: 'Aeróbico', ayuda: 'Cardio: cinta, bici, comba, burpees… Va por tiempo y no cuenta como fuerza.', fams: ['cardio'] },
  { id: 'rango', t: 'Movilidad y estiramiento', ayuda: 'Rango de movimiento.', fams: ['movilidad', 'estiramiento'] },
  { id: 'equilibrio', t: 'Equilibrio y control motor', ayuda: 'Estabilidad, propiocepción y activación.', fams: ['equilibrio', 'control'] },
  { id: 'calma', t: 'Respiración y liberación', ayuda: 'Calma, respiración y masaje.', fams: ['respiracion', 'liberacion'] },
]

/**
 * EL ORDEN DE UNA SESIÓN MONTADA SOLA (mapa de calor). Por el sitio de cada parte:
 *   · la primera es el inicio (calentamiento), la última la vuelta a la calma y las de en
 *     medio el centro (con dos partes: centro y final; con una, todo centro);
 *   · al inicio y al final solo entran ejercicios de esas capacidades y nunca uno que
 *     admita trabajo pesado (PESADAS): salían sentadillas con peso al calentar;
 *   · en el centro, lo de fuerza o con carga; lo puramente suave (movilidad, equilibrio,
 *     respiración) no entra, y se prefiere lo que más se puede cargar;
 *   · con `estirarFinal`, la última parte lleva un estiramiento de lo trabajado.
 */
export interface OrdenSesion { inicio: string[], centro: string[], final: string[], estirarFinal: boolean
  /** El calentamiento activa las zonas que se trabajan en la parte principal. */
  activarInicio?: boolean
  /** Con qué se vuelve a la calma sobre lo trabajado: estiramiento y/o masaje (Manu, 28 dic). */
  calmaCon?: ('est' | 'lib')[] }
/* Lo de partida de cada parte (Manu, 28 dic): igual que las partes de siempre del torno,
   para que las sesiones automáticas no cambien hasta que se toque. */
export const ORDEN_DEFECTO: OrdenSesion = {
  inicio: ['mov'],
  centro: ['fuerza', 'hiper'],
  final: ['est', 'resp'],
  estirarFinal: true,
  activarInicio: true,
  calmaCon: ['est'],
}
/** Lo que nunca va al inicio ni al final. */
export const PESADAS = ['fmax', 'fuerza', 'hiper', 'expl']

export const CONFIG_DEFECTO: ConfigTrabajo = {
  v: 1,
  // Los cinco primeros son los de capacidades.ts (mismos tramos y descansos), para que
  // lo que ya hay en las sesiones encaje sin tocar nada.
  intensidades: [
    { id: 'fmax', nombre: 'Fuerza máxima', familia: 'fuerza', repsMin: 1, repsMax: 3, descanso: 240, carga: true, color: '#7a1f2b' },
    { id: 'fuerza', nombre: 'Fuerza', familia: 'fuerza', repsMin: 4, repsMax: 6, descanso: 180, carga: true, color: '#b23a3a' },
    { id: 'hiper', nombre: 'Hipertrofia', familia: 'fuerza', repsMin: 7, repsMax: 12, descanso: 90, carga: true, color: '#d9663a' },
    { id: 'fres', nombre: 'Fuerza-resistencia', familia: 'fuerza', repsMin: 13, repsMax: 20, descanso: 60, carga: true, color: '#e8a33d' },
    { id: 'res', nombre: 'Resistencia', familia: 'fuerza', repsMin: 21, repsMax: null, descanso: 30, carga: true, color: '#e6c44a' },
    // EXPLOSIVA, EN TRES (Manu, 24 dic). `expl` sigue siendo el id de Potencia: es el que llevan ya los ejercicios.
    { id: 'expl', nombre: 'Potencia', familia: 'potencia', repsMin: 3, repsMax: 6, descanso: 180, carga: true, color: '#8e3fa8' },
    { id: 'vel', nombre: 'Velocidad', familia: 'potencia', repsMin: 1, repsMax: 5, segMax: 10, descanso: 180, carga: true, color: '#b05cc9' },
    { id: 'plio', nombre: 'Pliometría', familia: 'potencia', repsMin: 5, repsMax: 10, descanso: 120, carga: true, color: '#6a2c8a' },
    // AERÓBICO (Manu, 24 dic): cinta, bici, comba, burpees, boxeo… Va por tiempo y no cuenta como fuerza.
    { id: 'aer', nombre: 'Aeróbico', familia: 'cardio', segMin: 300, segMax: 1800, descanso: 60, carga: true, color: '#d6336c' },
    { id: 'mov', nombre: 'Movilidad', familia: 'movilidad', repsMin: 8, repsMax: 15, segMin: 30, segMax: 60, descanso: 30, carga: true, color: '#2f8f83' },
    { id: 'est', nombre: 'Estiramiento', familia: 'estiramiento', segMin: 20, segMax: 60, descanso: 15, carga: true, color: '#4fae6a' },
    { id: 'equi', nombre: 'Equilibrio / propiocepción', familia: 'equilibrio', segMin: 20, segMax: 45, descanso: 30, carga: true, color: '#3a78b2' },
    { id: 'ctrl', nombre: 'Control motor / activación', familia: 'control', repsMin: 8, repsMax: 15, segMin: 10, segMax: 30, descanso: 30, carga: true, color: '#5b8fd9' },
    { id: 'resp', nombre: 'Respiración', familia: 'respiracion', segMin: 60, segMax: 180, descanso: 0, carga: true, color: '#8fb8c9' },
    { id: 'lib', nombre: 'Liberación / masaje', familia: 'liberacion', segMin: 60, segMax: 120, descanso: 0, carga: false, color: '#a7a19a' },
  ],
  // Los nombres de fuerza coinciden con REGIMENES (capacidades.ts): es lo que ya llevan
  // los ejercicios de las sesiones en `regimen`.
  ejecuciones: [
    { id: 'conc', nombre: 'Concéntrico', grupo: 'fuerza', segRep: 3 },
    { id: 'exc', nombre: 'Excéntrico', grupo: 'fuerza', segRep: 6 },
    // Más hincapié en la bajada (Manu, 28 dic): 2 s subir + 6 s bajar = 8 s, el tope a partir del
    // cual la bibliografía ve que se pierde estímulo (8-10 s por repetición).
    { id: 'excl', nombre: 'Excéntrico lento', grupo: 'fuerza', segRep: 8 },
    { id: 'iso', nombre: 'Isométrico', grupo: 'fuerza', segRep: null },
    { id: 'expl', nombre: 'Explosivo', grupo: 'fuerza', segRep: 2 },
    { id: 'plio', nombre: 'Pliométrico', grupo: 'fuerza', segRep: 0.5 },
    { id: 'eest', nombre: 'Estático', grupo: 'estiramiento', segRep: null },
    { id: 'efnp', nombre: 'Isométrico (FNP)', grupo: 'estiramiento', segRep: null },
    { id: 'ebal', nombre: 'Balístico', grupo: 'estiramiento', segRep: 1 },
    { id: 'edin', nombre: 'Dinámico', grupo: 'estiramiento', segRep: 2 },
  ],
  aguantaSeg: 30,
  segRepDefecto: 3,
  contarDescanso: false,
}

const clonar = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

export const CLAVE_AJUSTE = 'trabajo_config'

/** Lo guardado en ajustes, completado con los valores de partida si falta algo. */
/** Ejecuciones añadidas de serie después de que el centro guardara las suyas. */
const NUEVAS_EJE = ['excl']
export function leerConfigTrabajo(ajustes: Record<string, string> | null | undefined): ConfigTrabajo {
  let g: any = null
  try { g = ajustes?.[CLAVE_AJUSTE] ? JSON.parse(ajustes[CLAVE_AJUSTE]) : null } catch { g = null }
  if (!g) return clonar(CONFIG_DEFECTO)
  return {
    ...clonar(CONFIG_DEFECTO),
    ...g,
    intensidades: Array.isArray(g.intensidades) ? g.intensidades : clonar(CONFIG_DEFECTO.intensidades),
    // Las ejecuciones nuevas de serie se añaden a lo guardado (salvo que se quitaran a propósito).
    ejecuciones: Array.isArray(g.ejecuciones)
      ? [...g.ejecuciones, ...CONFIG_DEFECTO.ejecuciones.filter(e => NUEVAS_EJE.includes(e.id) && !g.ejecuciones.some((x: any) => x.id === e.id) && !(g.quitadas || []).includes(e.id))]
      : clonar(CONFIG_DEFECTO.ejecuciones),
    orden: { ...clonar(ORDEN_DEFECTO), ...(g.orden || {}) },
  }
}

/** Busca por id o por nombre (las sesiones antiguas guardan el nombre: "Excéntrico"). */
const norm = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
export function ejecucionDe(cfg: ConfigTrabajo, clave: string) {
  return cfg.ejecuciones.find(e => e.id === clave) || cfg.ejecuciones.find(e => norm(e.nombre) === norm(clave)) || null
}
export function intensidadDe(cfg: ConfigTrabajo, clave: string) {
  return cfg.intensidades.find(e => e.id === clave) || cfg.intensidades.find(e => norm(e.nombre) === norm(clave)) || null
}

/** Intensidad que corresponde a unas reps, solo entre las de fuerza (como capacidadPorReps). */
export function intensidadPorReps(cfg: ConfigTrabajo, reps: number): Intensidad | null {
  if (!reps || reps < 1) return null
  return cfg.intensidades.find(i => i.familia === 'fuerza' && i.repsMin != null && reps >= i.repsMin && (i.repsMax == null || reps <= i.repsMax)) || null
}

/** Segundos que dura una repetición con esas ejecuciones (se suman: son fases). */
/**
 * LO QUE DURA UNA REPETICIÓN ENTERA (subir y bajar) con SU ejecución (Manu, 28 dic). Una serie
 * se hace de una sola forma: antes, si llegaban varias (las que admite el ejercicio), se
 * sumaban (2 + 4 + 1… s) y una repetición normal salía larguísima. Ahora vale una: la
 * normal (concéntrico) si está entre ellas, y si no la primera que se mida por repetición.
 */
export function segundosPorRep(cfg: ConfigTrabajo, ejecuciones: string[]): number {
  const l = (ejecuciones || []).map(e => ejecucionDe(cfg, e)).filter(Boolean) as Ejecucion[]
  const una = l.find(e => e.id === 'conc' && e.segRep) || l.find(e => typeof e.segRep === 'number' && e.segRep > 0)
  return una?.segRep || cfg.segRepDefecto
}

/**
 * Segundos de trabajo efectivo de UNA serie.
 *  · `segundos` > 0: es por tiempo y manda lo apuntado.
 *  · `aguanta`: por tiempo sin apuntar → el valor por defecto, estimado.
 *  · si no, reps × segundos por repetición.
 */
export function segundosSerie(cfg: ConfigTrabajo, s: { reps?: number | string | null, segundos?: number | string | null, aguanta?: boolean, ejecuciones?: string[], descanso?: number | null }): { seg: number, estimado: boolean } {
  const seg = Number(String(s.segundos ?? '').replace(',', '.')) || 0
  const reps = Number(String(s.reps ?? '').replace(',', '.')) || 0
  let total = 0, estimado = false
  if (seg > 0) total = seg
  else if (s.aguanta) { total = cfg.aguantaSeg; estimado = true }
  else if (reps > 0) total = reps * segundosPorRep(cfg, s.ejecuciones || [])
  if (cfg.contarDescanso && total > 0) total += Number(s.descanso) || 0
  return { seg: total, estimado }
}

/** 95 -> "1:35", 40 -> "40 s". */
export function textoSegundos(n: number): string {
  if (!n) return '0 s'
  const r = Math.round(n)
  if (r < 60) return `${r} s`
  const m = Math.floor(r / 60), s = r % 60
  return s ? `${m}:${String(s).padStart(2, '0')} min` : `${m} min`
}

/**
 * ¿ESTA EJECUCIÓN SE MIDE EN TIEMPO? Las que no tienen segundos por repetición
 * (isométrico, estiramiento estático, FNP… en Ajustes → Entrenador) van por segundos,
 * no por repeticiones. Si el nombre no está en la lista, vale «isométrico» como antes.
 */
export function ejecucionPorTiempo(cfg: ConfigTrabajo | null | undefined, regimen?: string | null): boolean {
  const r = String(regimen || '').trim().toLowerCase()
  if (!r) return false
  const e = (cfg?.ejecuciones || []).find(x => x.nombre.trim().toLowerCase() === r)
  if (e) return e.segRep == null
  return r.startsWith('isom')
}

/** Los segundos con los que arranca una ejecución por tiempo: estiramientos 60 s. */
export function segundosDeEjecucion(cfg: ConfigTrabajo | null | undefined, regimen?: string | null): string {
  const r = String(regimen || '').trim().toLowerCase()
  const e = (cfg?.ejecuciones || []).find(x => x.nombre.trim().toLowerCase() === r)
  return e?.grupo === 'estiramiento' ? '60' : ''
}

/**
 * EL COLOR DE CADA EJECUCIÓN, como cada intensidad tiene el suyo. Uno en toda la app (estaba
 * solo en el montaje del mapa de calor): «Qué trabaja», la rejilla del amasar y el montaje.
 */
export const COLOR_EJECUCION: Record<string, string> = { conc: '#5A969E', exc: '#B5527A', iso: '#4C7CB5', expl: '#D9663A', plio: '#C9A227', eest: '#6E9F5A', efnp: '#9A7B4F', ebal: '#B07A3B', edin: '#2F8F83' }
export const colorEjecucion = (id?: string | null) => (id && COLOR_EJECUCION[id]) || '#6E716C'

/** Las descripciones de partida de cada intensidad (si no tiene la suya). */
export const DESC_INTENSIDAD: Record<string, string> = {
  fmax: 'Cargas muy altas (85-100 % de tu máximo), pocas repeticiones y descansos largos. Mejora sobre todo el sistema nervioso: mover el máximo peso.',
  fuerza: 'Cargas altas (80-85 %). Fuerza con algo de ganancia de masa muscular.',
  hiper: 'Cargas moderadas (65-80 %) llevadas cerca del fallo. Lo mejor para ganar masa muscular.',
  fres: 'Cargas ligeras-moderadas (50-65 %). Aguantar esfuerzos repetidos sin perder técnica.',
  res: 'Cargas ligeras (menos del 50 %) y muchas repeticiones. Resistencia del músculo trabajado.',
  expl: 'POTENCIA: carga media (30-60 %) movida lo más rápido posible. Cuenta la velocidad de cada repetición, no el cansancio: se para antes de que se vuelva lenta. Ej.: cargadas, lanzamientos con balón medicinal, sentadilla con salto con peso.',
  vel: 'VELOCIDAD: sin carga o casi. Esfuerzos máximos muy cortos (hasta 10 s): sprints, salidas, cambios de dirección, skipping a tope. Descanso completo para que cada uno salga al máximo.',
  plio: 'PLIOMETRÍA: saltos, rebotes y bote: aterrizar y despegar lo más rápido posible (el músculo se estira y se contrae al momento). Se cuentan saltos o contactos con el suelo.',
  aer: 'Trabajo cardiovascular continuo o por bloques de varios minutos (cinta, bici, comba, burpees, boxeo). Mejora el corazón y los pulmones. Va por tiempo y no cuenta como fuerza.',
  mov: 'Mover la articulación por todo su recorrido, de forma activa y controlada, para ganar o mantener rango.',
  est: 'Mantener el músculo estirado un tiempo para ganar flexibilidad.',
  equi: 'Mantener el equilibrio y reaccionar a los desequilibrios (propiocepción).',
  ctrl: 'Aprender o activar un movimiento con control: la calidad manda sobre la carga.',
  resp: 'Respiración: controlar el ritmo y la profundidad para calmar o activar.',
  lib: 'Masaje y liberación: pinta la zona trabajada pero no suma carga.',
}

export const DESC_EJECUCION: Record<string, string> = {
  conc: 'La repetición normal: subir venciendo la carga y bajar controlando (unos 1-2 s cada fase). Los segundos son la repetición entera.',
  excl: 'Hincapié en la bajada: subir normal (2 s) y bajar muy lento (unos 6 s). Unos 8 s por repetición: más lento ya no suma estímulo de fuerza. Para control, tendones y técnica.',
  exc: 'Bajada más lenta que la subida: subir 2 s y bajar unos 4 s. Bajar entre 2 y 4 s da la misma hipertrofia; algo más lento puede dar un poco más de fuerza en gente entrenada.',
  iso: 'Mantener la posición sin moverse: se mide por tiempo.',
  expl: 'Subir lo más rápido posible y bajar controlado (unos 2 s la repetición).',
  plio: 'Rebote: aterrizar y despegar al momento (saltos, botes).',
  eest: 'Mantener el estiramiento quieto, sin rebotes.',
  efnp: 'Contraer-relajar: estira hasta notar tensión 10-30 s; sin moverte, empuja contra la resistencia con el músculo estirado 3-6 s, suave (20-60 % de tu fuerza: más no da más rango); suelta 2-3 s y estira un poco más 10-30 s. 2 a 4 veces. Se mide por el tiempo total.',
  ebal: 'Estirar con rebotes o impulsos rápidos. Solo con buen control.',
  edin: 'Llevar la articulación por su recorrido de forma controlada, sin parar.',
}
export const DESC_LADO: Record<string, string> = {
  Bilateral: 'Los dos lados a la vez (sentadilla, press con barra).',
  Unilateral: 'Un lado y después el otro (zancada, remo a una mano). Cada serie se hace con los dos lados: el tiempo de trabajo cuenta doble; cada músculo, una vez (el derecho uno y el izquierdo otro).',
  Alterno: 'Un lado y otro alternando dentro de la misma serie (curl alterno, zancadas alternas).',
}

/** LOS CONTADORES: cada intensidad suma en uno. */
export type Cuenta = 'musculo' | 'rango' | 'aerobico' | 'respiracion' | 'masaje' | 'ninguno'
export const CUENTAS: { id: Cuenta, nombre: string, ayuda: string, color: string }[] = [
  { id: 'musculo', nombre: 'Carga muscular', ayuda: 'Series de fuerza, potencia, equilibrio y control.', color: '#b23a3a' },
  { id: 'rango', nombre: 'Trabajo de rango', ayuda: 'Movilidad y estiramientos: minutos ganando recorrido.', color: '#2f8f83' },
  { id: 'aerobico', nombre: 'Aeróbico', ayuda: 'Cardio: minutos de trabajo cardiovascular.', color: '#d6336c' },
  // Respiración y masaje: se cuentan aparte (cuánto y dónde), pero no suman al trabajo total.
  { id: 'respiracion', nombre: 'Respiración', ayuda: 'Minutos de respiración. Se ven aparte; no suman al trabajo.', color: '#5b9bb5' },
  { id: 'masaje', nombre: 'Masaje', ayuda: 'Minutos de masaje y liberación, y en qué zona. Se ven aparte; no suman al trabajo.', color: '#a7a19a' },
  { id: 'ninguno', nombre: 'No suma', ayuda: 'No cuenta en ningún sitio.', color: '#c9c6bf' },
]
/** En qué contador suma una intensidad (lo puesto, o por su tipo). */
export function cuentaDe(i: Intensidad | undefined | null): Cuenta {
  if (!i) return 'musculo'
  if (i.cuenta) return i.cuenta
  if (i.familia === 'respiracion') return 'respiracion'
  if (i.familia === 'liberacion') return 'masaje'
  if (i.carga === false) return 'ninguno'
  if (i.familia === 'cardio') return 'aerobico'
  if (i.familia === 'movilidad' || i.familia === 'estiramiento') return 'rango'
  return 'musculo'
}

/** UNILATERAL (Manu, 28 dic): primero un lado y luego el otro, así que en el TIEMPO de
 *  trabajo cuenta doble. A cada músculo no: el derecho hace su serie y el izquierdo la suya. */
export function factorLado(lado?: string | null): number { return /uni/i.test(lado || '') ? 2 : 1 }
