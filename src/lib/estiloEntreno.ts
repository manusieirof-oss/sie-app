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
/**
 * LE GUSTARÍA TRABAJAR MÁS (ficha y revaloración). Al montar solas, llena el hueco que deja
 * la fase del ciclo: siempre por detrás de nuestras condiciones y de lo que pide la fase.
 *   · zonas: claves de Zonas del torno (core, gluteo, pierna…)
 *   · caps:  capacidades (fuerza, hiper, mov…)
 *   · ejes:  ejecuciones (iso, exc, expl, plio) y 'uni' = unilateral
 *   · intensidad: suave / media / intensa (sin nada, lo del centro)
 */
export interface Gusta { zonas?: string[], caps?: string[], ejes?: string[], intensidad?: 'suave' | 'media' | 'intensa' }
export const GUSTA_ZONAS: [string, string][] = [['core', 'Core'], ['gluteo', 'Glúteos'], ['pierna', 'Pierna'], ['espalda', 'Espalda'], ['pectoral', 'Pectoral'], ['brazo', 'Brazo'], ['gemelo', 'Gemelo'], ['pie', 'Pie'], ['cervical', 'Cervical'], ['suelo', 'Suelo pélvico']]
export const GUSTA_CAPS: [string, string][] = [['fuerza', 'Fuerza'], ['hiper', 'Hipertrofia'], ['fres', 'Fuerza-resistencia'], ['res', 'Resistencia'], ['expl', 'Explosiva'], ['mov', 'Movilidad'], ['equi', 'Equilibrio'], ['ctrl', 'Control motor / postural'], ['est', 'Estiramiento']]
export const GUSTA_EJES: [string, string][] = [['iso', 'Isométrico'], ['exc', 'Excéntrico'], ['expl', 'Explosivo'], ['plio', 'Pliométrico'], ['uni', 'Unilateral']]
export const GUSTA_INT: [Gusta['intensidad'], string][] = [['suave', 'Suave'], ['media', 'Media'], ['intensa', 'Intensa']]
export const hayGusta = (g?: Gusta | null) => !!g && !!((g.zonas || []).length || (g.caps || []).length || (g.ejes || []).length || g.intensidad)
/** «core, espalda, fuerza, isométricos · intensa» */
export function textoGusta(g?: Gusta | null): string {
  if (!hayGusta(g)) return ''
  const n = (l: [any, string][], ks?: string[]) => (ks || []).map(k => l.find(x => x[0] === k)?.[1] || k)
  const cosas = [...n(GUSTA_ZONAS, g!.zonas), ...n(GUSTA_CAPS, g!.caps), ...n(GUSTA_EJES, g!.ejes)].map(x => x.toLowerCase())
  return cosas.join(', ') + (g!.intensidad ? `${cosas.length ? ' · ' : ''}${g!.intensidad}` : '')
}
export interface PrefPaciente extends EstiloEntreno {
  activo?: boolean
  gusta?: Gusta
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
