'use client'
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { sistemasDePaciente, logradosDe, escalonesDe, faseEn, tramos, principalDe, fijarSesionesDeFase } from './sistemas'
import type { PlanCalor, Fase as FaseCalor } from './planCalor'
import { hoyISO } from './fechas'

// ---------------------------------------------------------------------------
// EN QUÉ FASE DE SU PLAN VA, para la barra dorada del momento. El momento dice qué le
// pasa; el ciclo que se le puso para él (nota «Su momento…») dice en qué punto del plan
// está. Sale junto al texto del momento: «Hombro doloroso · semana 3 · Fase 2 de 3».
// ---------------------------------------------------------------------------

export async function faseDelMomento(pid: string): Promise<string | null> {
  const as = (await sistemasDePaciente(pid)).filter(a => (a.nota || '').startsWith('Su momento') && a.sistema)
  const a = as[0]
  if (!a?.sistema) return null
  const [logr, esc] = await Promise.all([logradosDe(pid), escalonesDe(pid)])
  const t = faseEn(a.sistema, a, hoyISO(), logr, esc)
  if (!t) return null
  const fases = a.sistema.fases || []
  const i = fases.findIndex(f => f.id === t.fase.id)
  return `Fase ${i + 1} de ${fases.length}${t.fase.nombre ? ` (${t.fase.nombre})` : ''}`
}

/** La fase del plan de su momento, o null si no tiene momento o no lleva ciclo para él. */
export function useFaseMomento(pid?: string | null, momento?: string | null) {
  const [fase, setFase] = useState<string | null>(null)
  useEffect(() => {
    setFase(null)
    if (!pid || !momento) return
    let vivo = true
    faseDelMomento(pid).then(f => { if (vivo) setFase(f) }).catch(() => {})
    return () => { vivo = false }
  }, [pid, momento])
  return fase
}

// ---------------------------------------------------------------------------
// LAS FASES DEL MAPA DE CALOR SON LAS DE SU CICLO. Antes el mapa tenía sus propias fases,
// aparte del ciclo, y se podía preparar una cosa en cada sitio. Ahora, si lleva ciclo (el
// de su momento y, si no, el principal), el mapa usa sus fases con sus fechas; las sesiones
// que se crean van a esa fase del ciclo.
// ---------------------------------------------------------------------------
export type FasesCiclo = { sistemaId: string, nombre: string, color?: string, l: FaseCalor[], actual: number }

export async function fasesDelCiclo(pid: string): Promise<FasesCiclo | null> {
  const as = (await sistemasDePaciente(pid)).filter(a => a.sistema && (a.sistema.fases || []).length)
  const a = as.find(x => (x.nota || '').startsWith('Su momento')) || principalDe(as)
  if (!a?.sistema) return null
  const s = a.sistema, fases = s.fases
  const [logr, esc] = await Promise.all([logradosDe(pid), escalonesDe(pid)])
  const hoy = faseEn(s, a, hoyISO(), logr, esc)
  const actual = Math.max(0, fases.findIndex(f => f.id === hoy?.fase.id))
  const t = s.progresion === 'objetivos' ? [] : tramos(s, a)
  const l: FaseCalor[] = t.length
    ? fases.map(f => { const x = t.find(y => y.fase.id === f.id); return { n: f.nombre, v: 0, id: f.id, desde: x?.desde ?? null, hasta: x?.hasta ?? null, nunca: !x } })
    // Por objetivos (o sin fechas): no se sabe cuándo se pasará; lo que viene cae en la actual.
    // Si el ciclo tiene fecha de fin (la del momento), después de ese día no hay fase.
    : fases.map((f, k) => ({ n: f.nombre, v: 0, id: f.id, desde: null, hasta: a.fecha_fin || null, nunca: k !== actual }))
  return { sistemaId: s.id, nombre: s.nombre, color: (s as any).color || undefined, l, actual }
}

/** El plan con las fases de su ciclo (o de vuelta a las suyas si ya no lleva ciclo). */
export function aplicarCiclo(plan: PlanCalor, fc: FasesCiclo | null): PlanCalor {
  const q: PlanCalor = JSON.parse(JSON.stringify(plan))
  if (!fc) {
    if (q.fases.tipo !== 'ciclo') return plan
    const fp = q.fasesPropias
    if (fp) { q.fases = fp.fases; q.porFase = fp.porFase; q.estadoF = fp.estadoF; q.faseAct = fp.faseAct; delete q.fasesPropias }
    else { const m = q.porFase[q.faseAct]; q.fases = { tipo: 'ses', l: [] }; q.porFase = m ? { 0: m } : {}; q.estadoF = {}; q.faseAct = 0 }
    return q
  }
  if (q.fases.tipo === 'ciclo' && q.fases.ciclo?.sistemaId === fc.sistemaId) {
    // El mismo ciclo: se ponen al día las fechas y se sigue con lo preparado.
    q.fases.l = fc.l; q.fases.ciclo = { sistemaId: fc.sistemaId, nombre: fc.nombre, color: fc.color }
    if (q.faseAct >= fc.l.length) q.faseAct = fc.actual
    return q
  }
  // Empieza a seguir un ciclo: lo suyo se guarda aparte y lo que tenía preparado ahora pasa
  // a la fase en la que va hoy, para no perderlo.
  if (q.fases.tipo !== 'ciclo') q.fasesPropias = { fases: q.fases, porFase: q.porFase, estadoF: q.estadoF, faseAct: q.faseAct }
  const m = plan.porFase[plan.faseAct]
  q.fases = { tipo: 'ciclo', l: fc.l, ciclo: { sistemaId: fc.sistemaId, nombre: fc.nombre, color: fc.color } }
  q.porFase = m ? { [fc.actual]: m } : {}
  q.estadoF = {}
  q.faseAct = fc.actual
  return q
}

/** Las sesiones creadas en el mapa de calor, dentro de su fase del ciclo (detrás de las que ya tenía). */
export async function sesionesAFaseCiclo(faseId: string, ids: string[]) {
  const { data } = await supabase.from('sistema_fase_sesiones').select('sesion_id,orden').eq('fase_id', faseId).order('orden')
  const ya = (data || []).map((x: any) => x.sesion_id as string)
  return fijarSesionesDeFase(faseId, [...ya, ...ids.filter(id => !ya.includes(id))])
}
