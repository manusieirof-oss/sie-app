'use client'
import { useEffect, useState } from 'react'
import { sistemasDePaciente, logradosDe, escalonesDe, faseEn } from './sistemas'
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
