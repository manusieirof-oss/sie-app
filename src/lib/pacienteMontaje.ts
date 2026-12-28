import { supabase } from './supabase'
import { cargarHistoria } from '@/lib/historiaEjercicios'
import { traerTodo } from './paginar'
import { ampliarPrevios } from './ejercicios'
import { indices, calcularMapa } from './mapaTrabajo'
import { grupoDe, MIN_SESIONES_GRUPO, trabajoPropio, pctConRitmo, type Ritmo } from './planCalor'
import type { Ultima } from './montarCalor'
import type { ConfigTrabajo } from './trabajo'

// ---------------------------------------------------------------------------
// LO QUE HAY QUE SABER DE ÉL PARA MONTARLE UNA SESIÓN A MANO (banco por objetivos y
// editor libre). Lo mismo que ya usa el montaje con el mapa de calor, en un sitio:
//   · cuánto trabajo cabe en su clase (su ritmo: su historial frente a su grupo);
//   · lo que hizo la última vez con cada ejercicio (para la dosis a su medida);
//   · lo que ya hacía (sesiones activas y 6 últimas semanas), para ver si la nueva se
//     parece mucho a lo anterior.
// ---------------------------------------------------------------------------

export type DatosMontaje = {
  dur: number, minTrabajo: number, pct: number, pctGrupo: number, ritmo: Ritmo, fuente: string,
  propio: { p: number, n: number } | null
  ultima: Record<string, Ultima>, previos: Set<string>
}

const num = (v: any) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) && n > 0 ? n : null }

export function ultimaDe(regs: any[]): Record<string, Ultima> {
  const u: Record<string, Ultima> = {}, fecha: Record<string, string> = {}
  regs.forEach((r: any) => {
    if (!r.ejercicio_id || (fecha[r.ejercicio_id] && fecha[r.ejercicio_id] >= r.fecha)) return
    const ss = (Array.isArray(r.series) ? r.series : []).filter((x: any) => ['peso', 'reps', 'segundos'].some(k => x?.[k] != null && String(x[k]).trim() !== ''))
    if (!ss.length) return
    const reps = ss.map((x: any) => num(x.reps)).filter(Boolean) as number[], seg = ss.map((x: any) => num(x.segundos)).filter(Boolean) as number[]
    const pesos = ss.map((x: any) => String(x.peso ?? '').trim()).filter(Boolean)
    fecha[r.ejercicio_id] = r.fecha
    u[r.ejercicio_id] = { series: ss.length, reps: reps.length ? Math.round(reps.reduce((a, b) => a + b, 0) / reps.length) : null,
      seg: seg.length ? Math.max(...seg) : null, peso: pesos.length ? pesos[pesos.length - 1] : null }
  })
  return u
}

export async function datosMontaje(pacienteId: string, cfg: ConfigTrabajo): Promise<DatosMontaje | null> {
  if (!pacienteId) return null
  const desde = new Date(Date.now() - 91 * 864e5).toISOString().slice(0, 10)
  const [pac, aj, et, rg, sa] = await Promise.all([
    supabase.from('pacientes').select('fecha_nacimiento,sexo').eq('id', pacienteId).maybeSingle(),
    supabase.from('ajustes').select('clave,valor').in('clave', ['clinica_duracion_clase', 'calor_trabajo_medio']),
    supabase.from('etiquetas').select('id,nombre,categoria,padre_id'),
    traerTodo((d, h) => supabase.from('registros_ejercicio').select('fecha,ejercicio_id,series,regimen,sesion_id,capacidad,lado').eq('paciente_id', pacienteId).gte('fecha', desde).order('id').range(d, h)),
    supabase.from('sesiones').select('partes').eq('paciente_id', pacienteId).is('finalizada_en', null),
  ])
  const a = Object.fromEntries((aj.data || []).map((x: any) => [x.clave, x.valor]))
  const dur = parseInt(a.clinica_duracion_clase || '50') || 50
  let tm: any = null
  try { tm = JSON.parse(a.calor_trabajo_medio || '') } catch { /* sin media */ }
  const g = tm?.grupos?.[grupoDe((pac.data as any)?.fecha_nacimiento, (pac.data as any)?.sexo)]
  const pctGrupo = g && g.n >= MIN_SESIONES_GRUPO ? g.p : tm?.general || 40
  const regs = rg.filas || []
  // Solo los ejercicios que hizo, para calcular su trabajo real por clase.
  const ids = Array.from(new Set(regs.map((r: any) => r.ejercicio_id).filter(Boolean))) as string[]
  const ej: Record<string, any> = {}
  await cargarHistoria().catch(() => {})
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase.from('ejercicios').select('id,trabajo,anatomia,tipo_medida,etiquetas').in('id', ids.slice(i, i + 200))
    ;(data || []).forEach((e: any) => { ej[e.id] = e })
  }
  const ix = indices(et.data || [])
  const propio = trabajoPropio(rs => calcularMapa(rs, ej, ix, cfg, { int: [], eje: [], combinada: false }).total, regs, dur)
  const r = pctConRitmo(pctGrupo, propio, 'auto')
  const s6 = new Date(Date.now() - 42 * 864e5).toISOString().slice(0, 10)
  const previos = new Set<string>()
  ;(sa.data || []).forEach((s: any) => (s.partes || []).forEach((pt: any) => (pt.ejercicios || []).forEach((e: any) => { if (e?.ejercicio_id) previos.add(e.ejercicio_id) })))
  regs.forEach((x: any) => { if (x.ejercicio_id && x.fecha >= s6) previos.add(x.ejercicio_id) })
  // Con su familia y los muy parecidos (como en el montaje con el mapa de calor).
  const todos = previos.size ? (await traerTodo((d, h) => supabase.from('ejercicios').select('id,etiquetas,anatomia,trabajo').order('id').range(d, h))).filas || [] : []
  const previosAmp = ampliarPrevios(previos, todos, et.data || [])
  return { dur, minTrabajo: dur * r.pct / 100, pct: r.pct, pctGrupo, ritmo: r.ritmo, fuente: r.fuente, propio, ultima: ultimaDe(regs), previos: previosAmp }
}

/**
 * AJUSTAR A SU MEDIDA unas partes ya montadas: cada ejercicio que ya hizo toma sus
 * series, repeticiones o segundos y su peso de la última vez, dentro del rango de la
 * intensidad que lleva (su «capacidad»). Lo que nunca hizo se queda como está.
 */
export function aSuMedida(partes: any[], ultima: Record<string, Ultima>, cfg: ConfigTrabajo): { partes: any[], cambiados: number } {
  let cambiados = 0
  const out = (partes || []).map((p: any) => ({ ...p, ejercicios: (p.ejercicios || []).map((e: any) => {
    const u = e?.ejercicio_id ? ultima[e.ejercicio_id] : null
    if (!u) return e
    const I: any = cfg.intensidades.find((i: any) => i.nombre === e.capacidad)
    const cl = (v: number | null, mi?: number | null, ma?: number | null) => v == null ? null : Math.round(Math.max(mi ?? v, Math.min(ma ?? v, v)))
    const n = { ...e, series: String(Math.max(1, Math.min(6, u.series))) }
    if (num(e.tiempo) || (!num(e.reps) && u.seg)) { const s = cl(u.seg, I?.segMin, I?.segMax); if (s) n.tiempo = String(s) }
    else { const r = cl(u.reps, I?.repsMin, I?.repsMax); if (r) n.reps = String(r) }
    if (u.peso && !String(e.peso || '').trim()) n.peso = u.peso
    if (JSON.stringify(n) !== JSON.stringify(e)) cambiados++
    return n
  }) }))
  return { partes: out, cambiados }
}

/** Cuánto se parece a lo que ya hacía: ejercicios conocidos sobre el total. */
export function parecido(partes: any[], previos: Set<string>) {
  const ids = (partes || []).flatMap((p: any) => (p.ejercicios || []).map((e: any) => e?.ejercicio_id)).filter(Boolean)
  const rep = ids.filter((id: string) => previos.has(id)).length
  return { rep, total: ids.length, pct: ids.length ? Math.round(rep / ids.length * 100) : 0 }
}
