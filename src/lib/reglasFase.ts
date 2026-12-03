import { type ConfigTrabajo } from './trabajo'
import { conDescendientes } from './etiquetas'

// ---------------------------------------------------------------------------
// QUÉ SE TRABAJA EN UNA FASE DEL CICLO (sistema_fases.reglas). Opcional: sin nada, la
// fase lo permite todo y el ciclo es solo calendario.
//   · mas: lo que más se trabaja (al montar solas, la mayoría de ejercicios salen de aquí;
//     a mano, los que encajan salen marcados).
//   · no:  lo que no se hace (no se propone solo; a mano, avisa).
// Cada cosa es una capacidad ('cap:fuerza') o una etiqueta de la biblioteca (su id):
// movimiento, articulación, músculo, zona… Una etiqueta cuenta con todo lo que cuelga de
// ella (Suelo pélvico incluye sus músculos).
// UN MOVIMIENTO VA SIEMPRE CON SU ARTICULACIÓN ('gest:rodilla|flexión'): «Flexión» suelta
// encajaba con la flexión de cualquier articulación (ya pasó con los ejercicios).
// ---------------------------------------------------------------------------

export type ReglasFase = { mas: string[], no: string[] }
export const reglasVacias = (): ReglasFase => ({ mas: [], no: [] })
export const sinReglas = (r?: ReglasFase | null) => !r || (!(r.mas || []).length && !(r.no || []).length)

export const esCap = (k: string) => k.startsWith('cap:')
export const esGesto = (k: string) => k.startsWith('gest:')
export const gesto = (art: string, mov: string) => `gest:${art}|${mov}`
const partesGesto = (k: string) => k.slice(5).split('|') as [string, string]

/** El nombre de una cosa de la regla, para enseñarlo. */
export function nombreRegla(k: string, cfg: ConfigTrabajo, etiquetas: any[]): string {
  if (esCap(k)) return cfg.intensidades.find(i => i.id === k.slice(4))?.nombre || k.slice(4)
  if (esGesto(k)) { const [a, m] = partesGesto(k); const n = (id: string) => etiquetas.find((e: any) => e.id === id)?.nombre || '—'; return `${n(a)} · ${n(m)}` }
  return etiquetas.find((e: any) => e.id === k)?.nombre || '—'
}

/** Todo lo que lleva un ejercicio para comparar: sus etiquetas y su anatomía (músculos y articulaciones). */
function idsDelEjercicio(ej: any): Set<string> {
  const s = new Set<string>((Array.isArray(ej?.etiquetas) ? ej.etiquetas : []).map(String))
  const a = ej?.anatomia || {}
  ;(a.mus || []).forEach((m: any) => m?.u && s.add(String(m.u)))
  ;(a.acc || []).forEach((x: any) => { if (x?.a) s.add(String(x.a)); if (x?.m) s.add(String(x.m)) })
  return s
}

/** ¿Encaja el ejercicio en esa cosa de la regla? `int` = las capacidades que admite. */
export function encajaEn(ej: any, k: string, int: string[], etiquetas: any[]): boolean {
  if (esCap(k)) return int.includes(k.slice(4))
  if (esGesto(k)) {
    // Ese movimiento EN esa articulación, por su anatomía. Sin anatomía, sus etiquetas
    // tienen que llevar las dos cosas.
    const [a, m] = partesGesto(k)
    const ra = conDescendientes(etiquetas, a), rm = conDescendientes(etiquetas, m)
    const acc: any[] = Array.isArray(ej?.anatomia?.acc) ? ej.anatomia.acc : []
    if (acc.length) return acc.some(x => ra.includes(String(x?.a)) && x?.m && rm.includes(String(x.m)))
    const et = new Set<string>((Array.isArray(ej?.etiquetas) ? ej.etiquetas : []).map(String))
    return ra.some(id => et.has(id)) && rm.some(id => et.has(id))
  }
  const rama = conDescendientes(etiquetas, k)
  const suyos = idsDelEjercicio(ej)
  return rama.some(id => suyos.has(id))
}
