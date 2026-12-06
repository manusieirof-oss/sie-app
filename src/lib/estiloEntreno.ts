import { supabase } from './supabase'

/**
 * CÓMO SE MONTAN LAS SESIONES: lo del centro (Ajustes › Entrenador, `ConfigTrabajo.estilo`)
 * y lo de cada paciente (ficha › Cómo le gusta entrenar, `pacientes.pref_entreno`).
 * Lo que el paciente deja en «Centro» (sin valor) sigue lo del centro. El creador
 * automático usa el resultado; lo que se cambie allí a mano manda solo en esa sesión.
 */
export type Org = 'ejercicio' | 'superserie' | 'circuito'
export interface EstiloEntreno {
  /** Cuánto cambia de lo que ya hacía: poca (75 % igual), media (sin preferencia), mucha (todo nuevo). */
  variedad?: 'poca' | 'media' | 'mucha'
  ritmo?: 'mezcla' | 'bloques'
  pareja?: boolean
  /** Movilidad en el calentamiento. */
  movInicio?: boolean
  /** Organización de la parte principal. */
  org?: Org
}
export interface PrefPaciente extends EstiloEntreno {
  activo?: boolean
  /** Lo que no debe hacer nunca (mismas claves que «✕ No hacer» de las fases). */
  no?: string[]
}
export const ESTILO_DEFECTO: Required<EstiloEntreno> = { variedad: 'media', ritmo: 'mezcla', pareja: false, movInicio: true, org: 'ejercicio' }

export type EstiloFinal = Required<EstiloEntreno> & { no: string[], dePaciente: (keyof EstiloEntreno)[] }

/** Lo que vale al montar: lo del paciente (si lo tiene activado) sobre lo del centro. */
export function estiloFinal(centro?: EstiloEntreno | null, pac?: PrefPaciente | null): EstiloFinal {
  const base = { ...ESTILO_DEFECTO, ...(centro || {}) } as Required<EstiloEntreno>
  const out: EstiloFinal = { ...base, no: [], dePaciente: [] }
  if (!pac?.activo) return out
  ;(Object.keys(ESTILO_DEFECTO) as (keyof EstiloEntreno)[]).forEach(k => {
    if (pac[k] !== undefined && pac[k] !== null) { (out as any)[k] = pac[k]; out.dePaciente.push(k) }
  })
  out.no = Array.isArray(pac.no) ? pac.no : []
  return out
}

/** Las del paciente. Sin la columna (falta el SQL), ninguna. */
export async function leerPrefPaciente(pacienteId: string): Promise<PrefPaciente | null> {
  const { data, error } = await supabase.from('pacientes').select('pref_entreno').eq('id', pacienteId).maybeSingle()
  if (error) return null
  return ((data as any)?.pref_entreno as PrefPaciente) || null
}
export async function guardarPrefPaciente(pacienteId: string, p: PrefPaciente) {
  const { error } = await supabase.from('pacientes').update({ pref_entreno: p }).eq('id', pacienteId)
  if (error) return { ok: false as const, error: /pref_entreno/.test(error.message) ? 'Falta el SQL (pacientes.pref_entreno).' : error.message }
  return { ok: true as const }
}
