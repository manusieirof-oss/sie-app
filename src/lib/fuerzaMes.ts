import { supabase } from './supabase'
import { hoyISO } from './fechas'

/**
 * SESIONES PROGRAMADAS EN EL MES (Manu, 23 dic). Una sesión puede llevar su programación
 * (`sesiones.programa`): en qué cita del mes va según los días a la semana del bono.
 *   {"2": [2], "3": [3]} → con 2 días, en la 2.ª cita del mes; con 3, en la 3.ª.
 * Se pone en el editor de la sesión. Las copias de una plantilla la heredan, y al cambiarla
 * en la plantilla se pasa a todas (como el candado).
 *
 * «Colocar» las pone en sus citas con ESTRELLA (si falta, pasa a la siguiente clase:
 * lib/correrSesiones) y las demás sesiones corren detrás, en el orden en que iban. Cada mes
 * empieza de nuevo: lo que no se hizo en un mes no pasa al siguiente.
 */

/** Programa → texto: «2 días: cita 2 · 3 días: cita 3». */
export function textoPrograma(p: any): string {
  if (!p || typeof p !== 'object') return ''
  return Object.entries(p).filter(([, v]) => Array.isArray(v) && (v as number[]).length)
    .map(([d, v]) => `${d} día${d === '1' ? '' : 's'}: cita ${(v as number[]).join(', ')}`).join(' · ')
}
export const hayPrograma = (p: any) => !!textoPrograma(p)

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
  const { data: ses, error: es } = await supabase.from('sesiones').select('id,nombre,programa,fija,created_at,finalizada_en').eq('paciente_id', pid)
  if (es) return { ok: false, error: /programa/.test(es.message) ? 'Falta ejecutar el SQL del paso 95.' : es.message }
  const todas = (ses || []) as any[]
  const deFuerza = new Set(todas.filter(s => hayPrograma(s.programa)).map(s => s.id))
  // Las vigentes (sin finalizar), de la más antigua a la más nueva: si dos piden la misma
  // cita, gana la primera.
  const vivas = todas.filter(s => hayPrograma(s.programa) && !s.finalizada_en).sort((a, b) => a.created_at.localeCompare(b.created_at))
  if (!vivas.length) return { ok: false, error: 'Ninguna de sus sesiones tiene programación en el mes (se pone en el editor de la sesión, botón del calendario).' }
  const fijasOtras = new Set(todas.filter(s => s.fija && !deFuerza.has(s.id)).map(s => s.id))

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
    for (const v of vivas) {
      // YA HECHA ESTE MES (Carles, 23 dic): no se le vuelve a poner.
      // (También si la hizo con otra versión de la misma: misma programación.)
      const igual = (id: string | null) => !!id && (id === v.id || JSON.stringify(todas.find(t => t.id === id)?.programa || null) === JSON.stringify(v.programa))
      const hecha = delMes.some(c => c.estado === 'realizada' && igual(c.sesion_id))
      if (hecha) continue
      for (const pos of ((v.programa || {})[String(dias)] || []) as number[]) {
      const c = delMes[pos - 1]
      if (c && c.estado === 'programada' && c.fecha > hoy && !destino.has(c.id)) destino.set(c.id, v.id)
    } }
  }

  // 2. Las demás corren detrás, en el orden en que iban. Las de candado no se tocan.
  // LA CLASE DE HOY NO SE TOCA: puede estar en marcha en el taller (lo de Carles, 23 dic).
  const futuras = citas.filter(c => c.estado === 'programada' && c.fecha > hoy)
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
  const ids = vivas.map(v => v.id)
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

/** ¿Es una sesión programada en el mes? (Para no pasarla al mes siguiente.) */
export async function esFuerzaDelMes(sesionId: string): Promise<boolean> {
  const { data, error } = await supabase.from('sesiones').select('programa').eq('id', sesionId).maybeSingle()
  return !error && hayPrograma((data as any)?.programa)
}

/** Tras crear citas o asignar una sesión: si tiene programadas, las recoloca. Sin ruido. */
export async function colocarSiHay(pid: string) {
  try {
    const { data, error } = await supabase.from('sesiones').select('id').eq('paciente_id', pid).not('programa', 'is', null).is('finalizada_en', null).limit(1)
    if (error || !data?.length) return
    await colocarFuerza(pid)
  } catch {}
}
