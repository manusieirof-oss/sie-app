import { supabase } from './supabase'

// LOS MÉTODOS DE TRABAJO DE UNA PARTE Y SUS VALORES DE PARTIDA.
//
// Cada parte de una sesión se trabaja de un modo (ejercicio a ejercicio, circuito,
// superseries, por tiempo) y cada modo tiene SUS números: en un circuito importan las
// vueltas, la pausa entre estaciones y el descanso entre vueltas; ejercicio a ejercicio,
// las series y el descanso entre ellas. Al cambiar el modo en el taller, lo que no se
// sabe se rellena con los valores de partida de Ajustes → Entrenador.
//
// Los descansos van en SEGUNDOS, como en el editor de sesiones (textoDescanso los pinta).

export const CLAVE_METODOS = 'metodos_defecto'

/** `grupos`: en superseries, la letra de cada ejercicio en orden ("AABBC"). */
export type ValoresMetodo = { series?: string, vueltas?: string, transicion?: string, descanso?: string, minutos?: string, tipo_tiempo?: string, grupos?: string, trabajo?: string, pausa?: string, rondas?: string }
/** Lo mismo y, si se eligió, el método propio (null = quitarlo). */
export type ValoresMetodoP = ValoresMetodo & { propio?: PropioEnParte | null }

/** Las letras para N ejercicios agrupados de `tam` en `tam`: 5 de 2 en 2 → "AABBC". */
export function letrasGrupos(n: number, tam: number): string {
  const t = Math.max(1, tam)
  return Array.from({ length: n }, (_, i) => String.fromCharCode(65 + Math.floor(i / t))).join('')
}

export const METODOS_DEFECTO: Record<string, ValoresMetodo> = {
  ejercicio: { series: '3', descanso: '90' },
  circuito: { vueltas: '3', transicion: '15', descanso: '120' },
  superserie: { series: '3', transicion: '0', descanso: '90' },
  tiempo: { tipo_tiempo: 'emom', minutos: '12', trabajo: '40', pausa: '20', rondas: '8' },
  aerobico: { series: '1', descanso: '60' },
}

/** Los campos que tiene cada modo, con lo que significan en ESE modo. */
export const CAMPOS_METODO: Record<string, { k: keyof ValoresMetodo, nombre: string, seg?: boolean, paso: number }[]> = {
  ejercicio: [
    { k: 'series', nombre: 'Series', paso: 1 },
    { k: 'descanso', nombre: 'Descanso entre series', seg: true, paso: 15 },
  ],
  circuito: [
    { k: 'vueltas', nombre: 'Vueltas', paso: 1 },
    { k: 'transicion', nombre: 'Entre ejercicios', seg: true, paso: 5 },
    { k: 'descanso', nombre: 'Entre vueltas', seg: true, paso: 15 },
  ],
  superserie: [
    { k: 'series', nombre: 'Series', paso: 1 },
    { k: 'transicion', nombre: 'Entre ejercicios', seg: true, paso: 5 },
    { k: 'descanso', nombre: 'Tras cada vuelta del grupo', seg: true, paso: 15 },
  ],
  aerobico: [
    { k: 'series', nombre: 'Bloques', paso: 1 },
    { k: 'descanso', nombre: 'Entre bloques', seg: true, paso: 15 },
  ],
  tiempo: [
    { k: 'minutos', nombre: 'Minutos', paso: 1 },
    { k: 'trabajo', nombre: 'Trabajo', seg: true, paso: 5 },
    { k: 'pausa', nombre: 'Pausa', seg: true, paso: 5 },
    { k: 'rondas', nombre: 'Rondas', paso: 1 },
  ],
}

/** Los de Ajustes, con los de serie debajo para lo que no esté puesto. */
export function leerMetodos(ajustes: Record<string, string>): Record<string, ValoresMetodo> {
  let guardado: any = {}
  try { guardado = JSON.parse(ajustes[CLAVE_METODOS] || '{}') } catch {}
  const out: Record<string, ValoresMetodo> = {}
  Object.keys(METODOS_DEFECTO).forEach(m => { out[m] = { ...METODOS_DEFECTO[m], ...(guardado?.[m] || {}) } })
  return out
}

export async function cargarMetodos(): Promise<Record<string, ValoresMetodo>> {
  const { data } = await supabase.from('ajustes').select('clave,valor').eq('clave', CLAVE_METODOS).maybeSingle()
  return leerMetodos(data ? { [CLAVE_METODOS]: (data as any).valor || '' } : {})
}

/** Lo que tiene ahora una parte, para enseñarlo y editarlo. Las series, de su primer ejercicio. */
export function valoresDeParte(parte: any): ValoresMetodo {
  const ej0 = (parte?.ejercicios || [])[0] || {}
  return {
    series: String(ej0.series ?? ''), vueltas: String(parte?.vueltas ?? ''),
    transicion: String(parte?.transicion ?? ''), descanso: String(parte?.descanso ?? ''),
    minutos: String(parte?.minutos ?? ''), tipo_tiempo: String(parte?.tipo_tiempo ?? ''),
    grupos: (parte?.ejercicios || []).map((e: any) => (String(e.grupo || '').trim().toUpperCase() || 'A')[0]).join(''),
  }
}

/**
 * Lo que queda de una parte al aplicarle un modo y unos valores. Devuelve una copia.
 * Las series se ponen a TODOS los ejercicios de la parte: es lo que se cambia aquí.
 */
export function aplicarMetodo(parte: any, modo: string, v: ValoresMetodoP): any {
  const p = { ...parte, modo }
  ;(['vueltas', 'transicion', 'descanso', 'minutos', 'tipo_tiempo', 'trabajo', 'pausa', 'rondas'] as const).forEach(k => { if (v[k] !== undefined) p[k] = v[k] })
  if (v.series !== undefined && v.series !== '' && modo !== 'circuito') {
    p.ejercicios = (p.ejercicios || []).map((e: any) => ({ ...e, series: v.series }))
  }
  // Superseries: la letra de grupo de cada ejercicio, por orden.
  // MÉTODO PROPIO: la parte se queda con una copia (nombre, progresión, cómo), para que
  // borrarlo o cambiarlo en Ajustes no cambie las sesiones ya montadas.
  if (v.propio !== undefined) { if (v.propio) p.propio = v.propio; else delete p.propio }
  if (modo === 'superserie' && v.grupos) {
    p.ejercicios = (p.ejercicios || []).map((e: any, i: number) => ({ ...e, grupo: v.grupos![i] || v.grupos![v.grupos!.length - 1] || 'A' }))
  }
  return p
}

// ---------------------------------------------------------------------------
// LA DESCRIPCIÓN DE CADA MÉTODO Y LOS MÉTODOS PROPIOS (Manu, 24 dic). Van en la misma clave
// de Ajustes: `_info` (cómo es y para qué, editable) y `_propios` (los creados por el centro,
// sobre uno de los cuatro de base, con su progresión).
// ---------------------------------------------------------------------------
export type InfoMetodo = { como: string, para: string }
export const INFO_DEFECTO: Record<string, InfoMetodo> = {
  ejercicio: { como: 'Haces todas las series de un ejercicio, descansas entre series y pasas al siguiente.',
    para: 'Lo mejor para fuerza máxima e hipertrofia: llegas descansado a cada serie y puedes mover más peso.' },
  circuito: { como: 'Una serie de cada ejercicio seguido y, al acabar la vuelta, descanso. Repites las vueltas.',
    para: 'Para fuerza-resistencia, resistencia y quemar más en menos tiempo. Pulsaciones arriba todo el rato.' },
  superserie: { como: 'Ejercicios de 2 en 2 (o de 3 en 3) seguidos, sin descanso entre ellos; descanso al acabar el grupo.',
    para: 'Para hipertrofia y ahorrar tiempo: junta músculos opuestos (empuje y tracción) o dos del mismo para más estímulo.' },
  aerobico: { como: 'Trabajo cardiovascular: cinta, bici, remo, comba, burpees, boxeo… continuo o por bloques de varios minutos. Cada ejercicio lleva su tiempo.',
    para: 'Capacidad aeróbica, corazón y pulmones, y gasto calórico. Todo lo que se hace aquí cuenta como trabajo aeróbico, no como fuerza.' },
  tiempo: { como: 'Manda el reloj, no las repeticiones. EMOM: un bloque al arrancar cada minuto y descansas lo que sobre. AMRAP: todas las vueltas que puedas en el tiempo total. Intervalos: trabajo y pausa fijos que se repiten.',
    para: 'Trabajo largo y poco descanso (40 s o más, pausas de 15 s o menos): más aeróbico, para resistencia. Esfuerzos cortos e intensos con descanso (30 s o menos, pausa de la mitad o más): más anaeróbico, tipo HIIT.' },
}

/** Cómo cambia de una serie (o vuelta) a la siguiente. Vacío = no cambia. */
export type Progresion = { reps?: number, carga?: number, ejercicios?: number, descanso?: number }
export type MetodoPropio = { id: string, nombre: string, base: string, como: string, para: string, valores: ValoresMetodo, progresion: Progresion
  /** false = creado pero sin usar: no sale al elegir método (Manu, 28 dic). */
  activo?: boolean }

/** Métodos conocidos para empezar uno nuevo desde ellos. */
export const CONOCIDOS: Omit<MetodoPropio, 'id'>[] = [
  { nombre: 'Pirámide ascendente', base: 'ejercicio', valores: { series: '4', descanso: '120' }, progresion: { reps: -2, carga: 5 },
    como: 'Cada serie con más peso y menos repeticiones (p. ej. 12-10-8-6).', para: 'Calentar el músculo y llegar a cargas altas con seguridad. Fuerza e hipertrofia.' },
  { nombre: 'Pirámide descendente', base: 'ejercicio', valores: { series: '4', descanso: '120' }, progresion: { reps: 2, carga: -5 },
    como: 'Empieza con la carga más alta y pocas repeticiones; cada serie baja el peso y sube las repeticiones (6-8-10-12).', para: 'Aprovechar que estás fresco para lo más pesado. Fuerza e hipertrofia.' },
  { nombre: 'Escalera de repeticiones', base: 'circuito', valores: { vueltas: '5', transicion: '0', descanso: '60' }, progresion: { reps: 1 },
    como: 'Cada vuelta, una repetición más de cada ejercicio (1, 2, 3, 4…).', para: 'Volumen progresivo sin pensar: resistencia muscular y técnica bajo fatiga.' },
  { nombre: 'Acumulativo', base: 'circuito', valores: { vueltas: '4', transicion: '0', descanso: '60' }, progresion: { ejercicios: 1 },
    como: 'Cada vuelta se añade un ejercicio más: vuelta 1 = A; vuelta 2 = A+B; vuelta 3 = A+B+C…', para: 'Aprender una secuencia y aguantar cada vez más. Coordinación y resistencia.' },
  { nombre: 'Descanso decreciente', base: 'ejercicio', valores: { series: '4', descanso: '90' }, progresion: { descanso: -15 },
    como: 'Mismas series y repeticiones, pero cada descanso 15 s más corto.', para: 'Densidad: hacer lo mismo en menos tiempo. Fuerza-resistencia.' },
  { nombre: 'Tabata', base: 'tiempo', valores: { tipo_tiempo: 'intervalos', minutos: '4', trabajo: '20', pausa: '10', rondas: '8' }, progresion: {},
    como: '8 rondas de 20 s a tope y 10 s de pausa (4 minutos).', para: 'Anaeróbico puro, muy intenso y muy corto.' },
  { nombre: 'Death by (EMOM creciente)', base: 'tiempo', valores: { tipo_tiempo: 'emom', minutos: '10' }, progresion: { reps: 1 },
    como: 'Minuto 1: 1 repetición; minuto 2: 2; minuto 3: 3… hasta que no llegues dentro del minuto.', para: 'Saber hasta dónde llega y competir contra uno mismo.' },
  { nombre: 'Drop set', base: 'ejercicio', valores: { series: '3', descanso: '120' }, progresion: { carga: -20 },
    como: 'Al terminar la serie, bajas un 20 % el peso y sigues sin descanso, 2 o 3 veces.', para: 'Hipertrofia: agotar el músculo en poco tiempo.' },
  { nombre: 'Rest-pause', base: 'ejercicio', valores: { series: '3', descanso: '120' }, progresion: {},
    como: 'Llegas casi al fallo, paras 15 s y sigues con el mismo peso; así 2 o 3 veces dentro de la misma serie.', para: 'Más repeticiones con carga alta. Fuerza e hipertrofia.' },
  { nombre: 'Cluster', base: 'ejercicio', valores: { series: '4', descanso: '150' }, progresion: {},
    como: 'La serie se parte en bloques pequeños (p. ej. 3+3+3) con 10-20 s entre bloques.', para: 'Fuerza y potencia: cada repetición sale rápida y con buena técnica.' },
  { nombre: 'Series 21', base: 'ejercicio', valores: { series: '3', descanso: '90' }, progresion: {},
    como: '7 repeticiones en la mitad baja del recorrido, 7 en la mitad alta y 7 completas, seguidas.', para: 'Hipertrofia y romper la rutina (típico en bíceps).' },
]

export function leerInfo(ajustes: Record<string, string>): Record<string, InfoMetodo> {
  let g: any = {}
  try { g = JSON.parse(ajustes[CLAVE_METODOS] || '{}')?._info || {} } catch {}
  const out: Record<string, InfoMetodo> = {}
  Object.keys(INFO_DEFECTO).forEach(m => { out[m] = { ...INFO_DEFECTO[m], ...(g[m] || {}) } })
  return out
}
/** Los conocidos ya creados de serie (todos en uso), con un id fijo por nombre. */
export const PROPIOS_DE_SERIE = (): MetodoPropio[] => CONOCIDOS.map(c => ({ ...JSON.parse(JSON.stringify(c)),
  id: 'k-' + c.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'), activo: true }))
/** Todos los métodos propios (también los apagados). Si nunca se han guardado, los conocidos. */
export function leerPropios(ajustes: Record<string, string>): MetodoPropio[] {
  try { const p = JSON.parse(ajustes[CLAVE_METODOS] || '{}')?._propios; return Array.isArray(p) ? p : PROPIOS_DE_SERIE() } catch { return PROPIOS_DE_SERIE() }
}
/** Todo lo guardado (los cuatro, _info y _propios), para cambiar una cosa y guardar el resto. */
export function leerTodoMetodos(ajustes: Record<string, string>): any {
  try { return JSON.parse(ajustes[CLAVE_METODOS] || '{}') || {} } catch { return {} }
}
/** La progresión en palabras: «+1 rep · −15 s de descanso cada serie». */
export function textoProgresion(p: Progresion, base: string) {
  const cada = base === 'ejercicio' || base === 'superserie' ? 'cada serie' : base === 'tiempo' ? 'cada ronda' : 'cada vuelta'
  const t: string[] = []
  const sg = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n)
  if (p.reps) t.push(`${sg(p.reps)} rep${Math.abs(p.reps) === 1 ? '' : 's'}`)
  if (p.carga) t.push(`${sg(p.carga)} % de carga`)
  if (p.ejercicios) t.push(`${sg(p.ejercicios)} ejercicio${Math.abs(p.ejercicios) === 1 ? '' : 's'}`)
  if (p.descanso) t.push(`${sg(p.descanso)} s de descanso`)
  return t.length ? `${t.join(' · ')} ${cada}` : ''
}

// ---------------------------------------------------------------------------
// LOS MÉTODOS PROPIOS EN LAS SESIONES (Manu, 28 dic). Se eligen donde se elige el modo
// (editor de sesiones y lápiz del taller). La parte se recorre con su modo de base y guarda
// una copia del método: `parte.propio`.
// ---------------------------------------------------------------------------
export type PropioEnParte = { id: string, nombre: string, base: string, progresion: Progresion, como: string }

export function propioEnParte(m: MetodoPropio): PropioEnParte {
  return { id: m.id, nombre: m.nombre, base: m.base, progresion: { ...(m.progresion || {}) }, como: m.como || '' }
}

let propiosCache: Promise<MetodoPropio[]> | null = null
/** Los métodos propios de Ajustes → Entrenador. Una vez por visita. */
export function cargarPropios(): Promise<MetodoPropio[]> {
  if (!propiosCache) propiosCache = (async () => {
    const { data, error } = await supabase.from('ajustes').select('clave,valor').eq('clave', CLAVE_METODOS).maybeSingle()
    if (error) { propiosCache = null; return [] }
    // Solo los que están en uso: los apagados no salen al elegir método.
    return leerPropios(data ? { [CLAVE_METODOS]: (data as any).valor || '' } : {}).filter(m => m.activo !== false)
  })()
  return propiosCache
}
/** Tras guardar en Ajustes, para que se vuelvan a leer. */
export function olvidarPropios() { propiosCache = null }

/** Lo que el método propio cambia al elegirlo: su modo de base, sus números y la copia. */
export function valoresDePropio(m: MetodoPropio): ValoresMetodoP {
  return { ...(m.valores || {}), propio: propioEnParte(m) }
}

/**
 * LA PROGRESIÓN SOBRE LAS CASILLAS DEL TALLER. Pirámide 12-10-8-6, +5 % de carga cada
 * serie… Solo si las series están todas iguales (recién sacadas del plan, o la última vez
 * se hizo sin progresión): si ya vienen distintas, es lo que se hizo y manda.
 * Parte de la PRIMERA serie. Las cargas, redondeadas a 0,5.
 */
export function seriesConProgresion(series: any[], prog?: Progresion | null): any[] {
  if (!prog || !Array.isArray(series) || series.length < 2 || (!prog.reps && !prog.carga)) return series
  const num = (x: any) => Number(String(x ?? '').replace(',', '.'))
  const iguales = series.every(s => String(s?.reps ?? '') === String(series[0]?.reps ?? '') && String(s?.peso ?? '') === String(series[0]?.peso ?? ''))
  if (!iguales) return series
  const r0 = num(series[0]?.reps), p0 = num(series[0]?.peso)
  return series.map((s, k) => {
    if (k === 0) return s
    const out = { ...s }
    if (prog.reps && r0 > 0) out.reps = String(Math.max(1, Math.round(r0 + prog.reps * k)))
    if (prog.carga && p0 > 0) out.peso = String(Math.max(0, Math.round(p0 * (1 + prog.carga * k / 100) * 2) / 2)).replace('.', ',')
    return out
  })
}
