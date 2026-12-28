import { supabase } from './supabase'

// ---------------------------------------------------------------------------
// CÓMO SE MIDE UN EJERCICIO: CARGA × VOLUMEN (+ ESFUERZO OPCIONAL)
//
// Antes eran tres tipos cerrados (peso y reps, tiempo, peso y tiempo) y el taller
// pedía kg a todo: a una flexión, a un ejercicio con banda… Ahora son dos piezas:
//   - CARGA: con peso (kg), peso corporal (nada que apuntar) o banda (cuál).
//   - VOLUMEN: repeticiones, segundos o metros.
// El ESFUERZO (RPE, RIR, dolor) no es del ejercicio: se apunta en la sala si en
// Ajustes está encendido, en cualquier ejercicio y siempre opcional.
//
// En la base sigue siendo un texto en `ejercicios.tipo_medida`. Los tres de siempre
// conservan su nombre ('peso_reps', 'tiempo', 'peso_tiempo') para no migrar nada.
// En las series se guarda cada campo por su nombre: peso, banda, reps, segundos,
// metros, rpe, rir, dolor.
// ---------------------------------------------------------------------------

export type Carga = 'kg' | 'corporal' | 'banda'
export type Volumen = 'reps' | 'segundos' | 'metros'

const IDS: Record<string, [Carga, Volumen]> = {
  peso_reps: ['kg', 'reps'], peso_tiempo: ['kg', 'segundos'], peso_metros: ['kg', 'metros'],
  reps: ['corporal', 'reps'], tiempo: ['corporal', 'segundos'], metros: ['corporal', 'metros'],
  banda_reps: ['banda', 'reps'], banda_tiempo: ['banda', 'segundos'], banda_metros: ['banda', 'metros'],
}

export const CARGAS: { id: Carga, nombre: string, ayuda: string }[] = [
  { id: 'kg', nombre: 'Con peso', ayuda: 'Se apuntan los kg' },
  { id: 'corporal', nombre: 'Peso corporal', ayuda: 'Sin carga: no se apunta nada' },
  // En el centro se dice «goma» y se distinguen por nivel (Goma 1 la más suave). Por
  // dentro sigue llamándose 'banda' para no tocar lo ya apuntado.
  { id: 'banda', nombre: 'Goma', ayuda: 'Se apunta el nivel de goma' },
]
export const VOLUMENES: { id: Volumen, nombre: string, ayuda: string }[] = [
  { id: 'reps', nombre: 'Repeticiones', ayuda: 'Cuántas' },
  { id: 'segundos', nombre: 'Tiempo', ayuda: 'Segundos' },
  { id: 'metros', nombre: 'Distancia', ayuda: 'Metros' },
]

export function partesMedida(id?: string | null): { carga: Carga, volumen: Volumen } {
  const p = IDS[id || ''] || IDS.peso_reps
  return { carga: p[0], volumen: p[1] }
}
export function idMedida(carga: Carga, volumen: Volumen): string {
  return Object.keys(IDS).find(k => IDS[k][0] === carga && IDS[k][1] === volumen) || 'peso_reps'
}
export const esMedida = (id?: string | null) => !!id && id in IDS

/** "Con peso · Repeticiones" → corto, para chapas: "Kg × reps". */
export function nombreMedida(id?: string | null): string {
  const { carga, volumen } = partesMedida(id)
  const c = carga === 'kg' ? 'Peso' : carga === 'banda' ? 'Goma' : ''
  const v = volumen === 'reps' ? 'reps' : volumen === 'segundos' ? 'tiempo' : 'metros'
  return c ? `${c} y ${v}` : (volumen === 'reps' ? 'Reps' : volumen === 'segundos' ? 'Tiempo' : 'Metros')
}
export const TODAS_MEDIDAS = Object.keys(IDS)

/**
 * Los campos de cada serie en la sala. El ISOMÉTRICO va por segundos aunque el
 * ejercicio se mida por repeticiones (y con kg si lleva carga), como antes.
 */
export function camposSerie(id?: string | null, opts: { isometrico?: boolean } = {}): string[] {
  let { carga, volumen } = partesMedida(id)
  if (opts.isometrico && volumen === 'reps') volumen = 'segundos'
  const c = carga === 'kg' ? ['peso'] : carga === 'banda' ? ['banda'] : []
  return [...c, volumen]
}
/**
 * REPS O SEGUNDOS, COMO SE HIZO LA ULTIMA VEZ. Si la ultima vez de este paciente se
 * apunto en segundos (o en reps), hoy sale igual: asi un cambio hecho en el taller
 * queda para ese paciente sin tocar la biblioteca ni a los demas.
 */
export function volumenDeUltimaVez(series?: any[] | null): 'reps' | 'segundos' | null {
  if (!Array.isArray(series) || !series.length) return null
  const hay = (c: string) => series.some(x => x?.[c] != null && String(x[c]).trim() !== '')
  const r = hay('reps'), s = hay('segundos')
  return r && !s ? 'reps' : s && !r ? 'segundos' : null
}

/**
 * LAS CASILLAS DE UN EJERCICIO EN EL TALLER (tarjeta y vista Todos, la misma regla).
 * Manda, por orden: lo elegido hoy en la franja (reps/seg); si hoy se cambio el
 * regimen, el regimen (isometrico = segundos); como lo hizo la ultima vez; y si no,
 * lo del ejercicio con su regimen. Por tiempo y sin peso apuntado, sin kg.
 */
export function camposDelEjercicio(ej: any, isometrico: boolean): string[] {
  const base = ej?.tipo_medida || 'peso_reps'
  const p = partesMedida(base)
  const cambiable = p.volumen === 'reps' || p.volumen === 'segundos'
  const elegido = !cambiable ? null
    : ej?.volumenHoy ? ej.volumen
    : ej?.regimenHoy ? null
    // Lo apuntado hoy antes de salir del taller (borrador): si se hizo por segundos, sigue así.
    : ej?.volumenBorrador || volumenDeUltimaVez(ej?.ultimo)
  let c: string[] = elegido
    ? [...(p.carga === 'kg' ? ['peso'] : p.carga === 'banda' ? ['banda'] : []), elegido]
    : camposSerie(base, { isometrico })
  /* LLEVAR PESO ES COSA DEL EJERCICIO, NO DE SI VA POR REPES O POR SEGUNDOS. Antes, por
     segundos y sin peso apuntado se quitaba la casilla de kg, así que al cambiar de reps a
     segundos (o al revés) el peso aparecía o desaparecía. Ahora la carga manda siempre. */
  return c
}

export const UNIDAD: Record<string, string> = { peso: 'kg', reps: 'reps', segundos: 'seg', metros: 'm', banda: 'goma' }

// ---- Ajustes: bandas y esfuerzo -------------------------------------------------

export const ESCALAS_BANDA: Record<string, string[]> = {
  gomas: ['Goma 1', 'Goma 2', 'Goma 3', 'Goma 4', 'Goma 5'],
  theraband: ['Amarilla', 'Roja', 'Verde', 'Azul', 'Negra', 'Plata', 'Oro'],
  resistencia: ['Extra suave', 'Suave', 'Media', 'Fuerte', 'Extra fuerte'],
  kg: ['5 kg', '10 kg', '15 kg', '25 kg', '35 kg', '50 kg'],
}
/** Color para pintar la chapa de cada banda Thera-Band (las demás, gris). */
export const COLOR_BANDA: Record<string, string> = {
  Amarilla: '#E8C93A', Roja: '#C9483C', Verde: '#4E9A55', Azul: '#3B6FB0', Negra: '#2E2E2C', Plata: '#A9ABAE', Oro: '#C2A14A',
}

export const ESFUERZOS = [
  { id: 'rpe', nombre: 'RPE', ayuda: 'Lo duro que fue, de 1 a 10', min: 1, max: 10 },
  { id: 'rir', nombre: 'RIR', ayuda: 'Repeticiones que le quedaban (0 a 5)', min: 0, max: 5 },
  { id: 'dolor', nombre: 'Dolor', ayuda: 'Dolor durante el ejercicio, de 0 a 10', min: 0, max: 10 },
] as const

/* EL MATERIAL DE RESISTENCIA (Manu, 28 dic): gomas, mini band, Thera-Band, aro… Cada uno
   con sus niveles, de más suave a más duro, y si se sabe, cuántos kg viene a ser. Se enlaza
   con su etiqueta de material: un ejercicio con la etiqueta «Mini band» ofrece en el taller
   los niveles de la mini band; si no tiene ninguna, los del primero (las gomas). */
export type NivelMaterial = { n: string, kg?: string, color?: string }
export type MaterialRes = { id: string, nombre: string, etiqueta?: string, niveles: NivelMaterial[] }
export type AjustesMedida = { bandas: string[], esfuerzo: string[], materiales: MaterialRes[], etiquetasMat: Record<string, string> }
const PREDETERMINADO: AjustesMedida = { bandas: ESCALAS_BANDA.gomas, esfuerzo: [], materiales: [{ id: 'goma', nombre: 'Goma', etiqueta: 'Goma', niveles: ESCALAS_BANDA.gomas.map(n => ({ n })) }], etiquetasMat: {} }

/** Lee de los ajustes `medida_materiales`, `medida_bandas` (lo de antes) y `medida_esfuerzo`. */
export function leerAjustesMedida(m: Record<string, string>, etiquetasMat: Record<string, string> = {}): AjustesMedida {
  const lista = (v: string | undefined, def: string[]) => { try { const x = JSON.parse(v || ''); return Array.isArray(x) ? x.map(String) : def } catch { return def } }
  const bandas0 = lista(m.medida_bandas, PREDETERMINADO.bandas).filter(Boolean)
  let materiales: MaterialRes[] = []
  try { const x = JSON.parse(m.medida_materiales || ''); if (Array.isArray(x)) materiales = x.filter((y: any) => y && Array.isArray(y.niveles)) } catch {}
  if (!materiales.length) materiales = [{ id: 'goma', nombre: 'Goma', etiqueta: 'Goma', niveles: (bandas0.length ? bandas0 : PREDETERMINADO.bandas).map(n => ({ n })) }]
  // `bandas` = los niveles del primero: lo que usaban hasta ahora Resultados y los objetivos.
  const bandas = materiales[0].niveles.map(x => x.n).filter(Boolean)
  return { bandas: bandas.length ? bandas : PREDETERMINADO.bandas, esfuerzo: lista(m.medida_esfuerzo, []), materiales, etiquetasMat }
}

/** El material de un ejercicio, por sus etiquetas (ids); si no tiene, el primero. */
export function materialDe(etiquetas: string[] | null | undefined, aj: AjustesMedida | null): MaterialRes | null {
  if (!aj?.materiales?.length) return null
  const nombres = (etiquetas || []).map(id => (aj.etiquetasMat[id] || '').toLowerCase()).filter(Boolean)
  // El nombre del material ES su etiqueta (Manu, 28 dic); `etiqueta` queda por lo de antes.
  return aj.materiales.find(x => nombres.includes(String(x.nombre || '').trim().toLowerCase()) || (x.etiqueta && nombres.includes(x.etiqueta.toLowerCase()))) || aj.materiales[0]
}

// Una vez por página: el taller los pide desde cada casilla.
let pedido: Promise<AjustesMedida> | null = null
export function ajustesMedida(): Promise<AjustesMedida> {
  if (!pedido) pedido = (async () => {
    const [{ data }, { data: ets }] = await Promise.all([
      supabase.from('ajustes').select('clave,valor').in('clave', ['medida_bandas', 'medida_esfuerzo', 'medida_materiales']),
      supabase.from('etiquetas').select('id,nombre').eq('categoria', 'material'),
    ])
    const m: Record<string, string> = {}; (data || []).forEach((a: any) => { m[a.clave] = a.valor || '' })
    return leerAjustesMedida(m, Object.fromEntries((ets || []).map((e: any) => [e.id, e.nombre])))
  })().catch(() => PREDETERMINADO)
  return pedido
}

/** Posición de una banda en la escala (1 = la más suave), para comparar progresos. */
export const nivelBanda = (banda: any, bandas: string[]) => {
  const i = bandas.findIndex(b => b.toLowerCase() === String(banda ?? '').toLowerCase())
  return i < 0 ? null : i + 1
}
