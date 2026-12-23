import { supabase } from './supabase'
import { hoyISO } from './fechas'

/**
 * LA FUERZA DEL MES (Manu, 23 dic). El centro hace tres sesiones de fuerza (I, II, III) y
 * cada una va en una cita concreta del mes según los días a la semana de su bono:
 * 2 días → citas 2 y 5; 3 días → citas 3, 6 y 9… (la tabla está en Ajustes › Recuperaciones,
 * clave `fuerza_mes`: {"3": [3, 6, 9]} = Fuerza I en la 3.ª cita, II en la 6.ª, III en la 9.ª).
 *
 * Cada sesión dice qué fuerza es (`sesiones.fuerza_n`). «Colocar» las pone en sus citas con
 * ESTRELLA (si falta, pasa a la siguiente clase: lib/correrSesiones) y las demás sesiones
 * corren detrás, en el orden en que iban. Cada mes empieza de nuevo: lo que no se hizo en
 * un mes no pasa al siguiente.
 */

export type TablaFuerza = Record<string, number[]>
export const AJUSTE_FUERZA = 'fuerza_mes'
export const TABLA_DEFECTO: TablaFuerza = { 1: [], 2: [2, 5], 3: [3, 6, 9], 4: [], 5: [] }
export const ROMANO = ['', 'I', 'II', 'III']

export function leerTablaTexto(v?: string | null): TablaFuerza {
  try { const t = JSON.parse(v || ''); if (t && typeof t === 'object') return { ...TABLA_DEFECTO, ...t } } catch {}
  return { ...TABLA_DEFECTO }
}
export async function leerTabla(): Promise<TablaFuerza> {
  const { data } = await supabase.from('ajustes').select('valor').eq('clave', AJUSTE_FUERZA).maybeSingle()
  return leerTablaTexto((data as any)?.valor)
}

const esClase = (c: { tipo?: string | null }) => !/valora/i.test(c.tipo || '')
const mes = (f: string) => f.slice(0, 7)

/** Días a la semana de su bono en ese mes (el del mes, o el último anterior). */
function diasDe(bonos: any[], m: string): number | null {
  const [a, mm] = m.split('-').map(Number)
  const delMes = bonos.find(b => b.anio === a && b.mes === mm && b.dias_semana)
  if (delMes) return delMes.dias_semana
  const antes = bonos.filter(b => b.dias_semana && (b.anio < a || (b.anio === a && b.mes <= mm)))
    .sort((x, y) => (y.anio - x.anio) || (y.mes - x.mes))[0]
  return antes ? antes.dias_semana : null
}

export type ResultadoFuerza = { ok: true, puestas: number, cambiadas: number, meses: string[], aviso?: string } | { ok: false, error: string }

/** Coloca la fuerza del mes en sus citas desde hoy. */
export async function colocarFuerza(pid: string): Promise<ResultadoFuerza> {
  const hoy = hoyISO()
  const tabla = await leerTabla()
  const { data: ses, error: es } = await supabase.from('sesiones').select('id,nombre,fuerza_n,fija,created_at,finalizada_en').eq('paciente_id', pid)
  if (es) return { ok: false, error: /fuerza_n/.test(es.message) ? 'Falta ejecutar el SQL del paso 94.' : es.message }
  const todas = (ses || []) as any[]
  const deFuerza = new Set(todas.filter(s => s.fuerza_n).map(s => s.id))
  // La vigente de cada fuerza: la más nueva sin finalizar.
  const porN: Record<number, string> = {}
  todas.filter(s => s.fuerza_n && !s.finalizada_en).sort((a, b) => a.created_at.localeCompare(b.created_at)).forEach(s => { porN[s.fuerza_n] = s.id })
  if (!Object.keys(porN).length) return { ok: false, error: 'Ninguna de sus sesiones está marcada como Fuerza I, II o III.' }
  const fijasOtras = new Set(todas.filter(s => s.fija && !s.fuerza_n).map(s => s.id))

  const { data: bonos } = await supabase.from('bonos').select('mes,anio,dias_semana').eq('paciente_id', pid)
  const primero = hoy.slice(0, 8) + '01'
  const { data: cs } = await supabase.from('citas').select('id,fecha,hora,tipo,estado,sesion_id,ajustes')
    .eq('paciente_id', pid).gte('fecha', primero).neq('estado', 'cancelada').order('fecha').order('hora')
  const citas = ((cs || []) as any[]).filter(esClase)

  // 1. Dónde va cada fuerza: la cita n.º X de cada mes (contando todas las del mes).
  const destino = new Map<string, string>()   // cita → sesión de fuerza
  const meses = Array.from(new Set(citas.map(c => mes(c.fecha))))
  const sinBono: string[] = []
  for (const m of meses) {
    const dias = diasDe((bonos || []) as any[], m)
    if (!dias) { sinBono.push(m); continue }
    const delMes = citas.filter(c => mes(c.fecha) === m)
    ;(tabla[String(dias)] || []).forEach((pos, k) => {
      const sid = porN[k + 1], c = delMes[pos - 1]
      if (sid && c && c.estado === 'programada' && c.fecha >= hoy) destino.set(c.id, sid)
    })
  }

  // 2. Las demás corren detrás, en el orden en que iban. Las de candado no se tocan.
  const futuras = citas.filter(c => c.estado === 'programada' && c.fecha >= hoy)
  const quedan = futuras.filter(c => !(c.sesion_id && fijasOtras.has(c.sesion_id)))
  const seq = quedan.filter(c => c.sesion_id && !deFuerza.has(c.sesion_id)).map(c => ({ sesion_id: c.sesion_id as string, ajustes: c.ajustes ?? null }))
  // Solo las citas que ya llevaban sesión: las vacías se quedan vacías.
  const huecos = quedan.filter(c => !destino.has(c.id) && c.sesion_id)
  // Si faltan, sigue la rotación: la que lleva más tiempo sin salir.
  const rot = Array.from(new Set(seq.map(x => x.sesion_id)))
  while (seq.length < huecos.length && rot.length) {
    const ult: Record<string, number> = {}; seq.forEach((x, i) => { ult[x.sesion_id] = i })
    seq.push({ sesion_id: rot.sort((a, b) => (ult[a] ?? -1) - (ult[b] ?? -1))[0], ajustes: null })
  }
  const nuevo = new Map<string, { sesion_id: string | null, ajustes: any }>()
  destino.forEach((sid, id) => nuevo.set(id, { sesion_id: sid, ajustes: null }))
  huecos.forEach((c, i) => nuevo.set(c.id, seq[i] || { sesion_id: null, ajustes: null }))

  // 3. Estrella a las de fuerza y escribir solo lo que cambia.
  const ids = Object.values(porN)
  await supabase.from('sesiones').update({ fija: true, estrella: true }).in('id', ids)
  let cambiadas = 0
  for (const c of quedan) {
    const x = nuevo.get(c.id); if (!x) continue
    if ((x.sesion_id || null) === (c.sesion_id || null) && JSON.stringify(x.ajustes ?? null) === JSON.stringify(c.ajustes ?? null)) continue
    const { error } = await supabase.from('citas').update({ sesion_id: x.sesion_id, ajustes: x.ajustes }).eq('id', c.id)
    if (error) return { ok: false, error: error.message }
    cambiadas++
  }
  const nombreMes = (m: string) => new Date(m + '-15T12:00:00').toLocaleDateString('es-ES', { month: 'long' })
  return { ok: true, puestas: destino.size, cambiadas, meses,
    aviso: sinBono.length ? `Sin bono con días a la semana en ${sinBono.map(nombreMes).join(', ')}: ahí no se ha puesto.` : undefined }
}

/** ¿Es una sesión de fuerza del mes? (Para no pasarla al mes siguiente.) */
export async function esFuerzaDelMes(sesionId: string): Promise<boolean> {
  const { data, error } = await supabase.from('sesiones').select('fuerza_n').eq('id', sesionId).maybeSingle()
  return !error && !!(data as any)?.fuerza_n
}
