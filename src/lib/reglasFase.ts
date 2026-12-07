import { type ConfigTrabajo } from './trabajo'
import { supabase } from './supabase'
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


/**
 * LO QUE PIDE UNA FASE PARA UN PACIENTE: lo de la fase del ciclo o, si en su mesa se ha
 * personalizado para él (pacientes_sistemas.reglas, por fase), eso. Así el ciclo de la
 * biblioteca no cambia para los demás.
 */
export async function reglasDeFase(faseId: string, pacienteId?: string | null): Promise<{ nombre: string, reglas: ReglasFase | null, propias: boolean } | null> {
  const { data: f } = await supabase.from('sistema_fases').select('nombre,reglas,sistema_id,orden').eq('id', faseId).maybeSingle()
  if (!f) return null
  /* COPIA SIN REGLAS: las copias de cada persona hechas sin copiar las reglas (▲ más /
     ✕ no hacer) se quedaban sin ellas y el creador no las tenía en cuenta (embarazo;
     aviso de Sara, 7 dic). Si la fase no tiene, se cogen las de la misma fase del molde. */
  if (!(f as any).reglas) {
    const { data: sis } = await supabase.from('sistemas').select('plantilla_id').eq('id', (f as any).sistema_id).maybeSingle()
    const molde = (sis as any)?.plantilla_id
    if (molde) {
      const { data: fm } = await supabase.from('sistema_fases').select('reglas').eq('sistema_id', molde).eq('orden', (f as any).orden).maybeSingle()
      if ((fm as any)?.reglas) (f as any).reglas = (fm as any).reglas
    }
  }
  if (pacienteId) {
    const { data: a, error } = await supabase.from('pacientes_sistemas').select('reglas').eq('paciente_id', pacienteId)
      .eq('sistema_id', (f as any).sistema_id).eq('activo', true).limit(1).maybeSingle()
    const suyas = !error ? (a as any)?.reglas?.[faseId] : null
    if (suyas) return { nombre: (f as any).nombre, reglas: suyas, propias: true }
  }
  return { nombre: (f as any).nombre, reglas: (f as any).reglas || null, propias: false }
}

/** Guarda lo personalizado de una fase para el paciente (null = volver a lo del ciclo). */
export async function guardarReglasSuyas(asignacionId: string, faseId: string, r: ReglasFase | null) {
  const { data, error: e1 } = await supabase.from('pacientes_sistemas').select('reglas').eq('id', asignacionId).maybeSingle()
  if (e1) return { ok: false as const, error: e1.message }
  const todas = { ...((data as any)?.reglas || {}) }
  if (r) todas[faseId] = r; else delete todas[faseId]
  const { error } = await supabase.from('pacientes_sistemas').update({ reglas: todas }).eq('id', asignacionId)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

/** Qué se copia de una fase a otra: todo, o solo una de las dos listas. */
export type QueCopiar = 'todo' | 'mas' | 'no'
/** Lo que queda en la fase de destino al copiar: con «solo Más» o «solo No», lo otro se respeta. */
export function copiarReglas(origen: ReglasFase | null | undefined, destino: ReglasFase | null | undefined, que: QueCopiar): ReglasFase {
  const o: ReglasFase = JSON.parse(JSON.stringify(origen || { mas: [], no: [] }))
  if (que === 'todo') return o
  const d: ReglasFase = JSON.parse(JSON.stringify(destino || { mas: [], no: [] }))
  return { ...d, [que]: o[que] || [] }
}
