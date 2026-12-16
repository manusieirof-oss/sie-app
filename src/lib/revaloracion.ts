/**
 * PRÓXIMA REVALORACIÓN (`pacientes.proxima_revaloracion`, fecha). Se pone al terminar una
 * valoración o revaloración (1, 2, 3 o 6 meses, u otra fecha) y se cambia desde la lista
 * de pacientes. Colores: rojo si ya pasó, naranja si toca en 7 días o menos, verde si
 * falta más, gris sin fecha.
 */
export type EstadoReval = 'vencida' | 'pronto' | 'futura' | 'sin'
export const MESES_REVAL = [1, 2, 3, 6]

const hoyLocal = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d }
const aFecha = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00')
export const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Hoy + n meses (si el día no existe en ese mes, el último del mes). */
export function enMeses(n: number, desde: Date = hoyLocal()): string {
  const d = new Date(desde); const dia = d.getDate()
  d.setDate(1); d.setMonth(d.getMonth() + n)
  const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(dia, ult))
  return isoDe(d)
}

export function diasHasta(iso?: string | null): number | null {
  if (!iso) return null
  return Math.round((aFecha(iso).getTime() - hoyLocal().getTime()) / 86400000)
}

export function estadoReval(iso?: string | null): EstadoReval {
  const d = diasHasta(iso)
  if (d == null) return 'sin'
  if (d < 0) return 'vencida'
  if (d <= 7) return 'pronto'
  return 'futura'
}

export const fechaCorta = (iso: string) => aFecha(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')

export function textoReval(iso?: string | null): string {
  const d = diasHasta(iso)
  if (d == null) return 'Sin fecha'
  if (d < 0) return `Vencida · hace ${-d} d`
  if (d === 0) return 'Hoy'
  if (d <= 7) return `En ${d} ${d === 1 ? 'día' : 'días'} · ${fechaCorta(iso!)}`
  return fechaCorta(iso!)
}

export const COLOR_REVAL: Record<EstadoReval, { bg: string, fg: string }> = {
  vencida: { bg: '#FBE3E1', fg: '#B3261E' },
  pronto: { bg: '#FDEBD3', fg: '#A15C00' },
  futura: { bg: '#E2F1E5', fg: '#2D7A3E' },
  sin: { bg: '#EEEDE8', fg: '#8A8F91' },
}

/** Para ordenar: las vencidas primero (más antigua antes), luego por fecha, sin fecha al final. */
export const ordenReval = (iso?: string | null) => { const d = diasHasta(iso); return d == null ? 999999 : d }

/**
 * Las fechas de revaloración de esos pacientes, aparte de la consulta principal: si la
 * columna aún no existe en Supabase, la agenda y el taller cargan igual (sin puntito).
 */
/** LO QUE QUEDÓ PENDIENTE de la última revaloración (un test, una firma…): pacientes.reval_pendiente. */
export const pendientesReval: Record<string, string | null> = {}
export async function fechasReval(sb: any, ids: string[]): Promise<Record<string, string | null>> {
  const u = Array.from(new Set(ids.filter(Boolean)))
  if (!u.length) return {}
  const out: Record<string, string | null> = {}
  for (let i = 0; i < u.length; i += 150) {
    let { data, error } = await sb.from('pacientes').select('id,proxima_revaloracion,reval_pendiente').in('id', u.slice(i, i + 150))
    // Sin la columna (falta sql/reval-pendiente.sql), solo la fecha.
    if (error && /reval_pendiente/.test(error.message)) ({ data, error } = await sb.from('pacientes').select('id,proxima_revaloracion').in('id', u.slice(i, i + 150)))
    if (error) return {}
    ;(data || []).forEach((p: any) => { out[p.id] = p.proxima_revaloracion || null; pendientesReval[p.id] = p.reval_pendiente || null })
  }
  return out
}
