import { supabase } from './supabase'

// ---------------------------------------------------------------------------
// PERCEPCIÓN DEL CLIENTE (Manu, 28 dic). Lo que se le pregunta sobre cómo lo ha sentido:
//   · en cada serie (RPE, RIR, dolor): lib/medida, ESFUERZOS (`medida_esfuerzo`);
//   · al acabar la sesión: estas. Cada una se enciende para el taller y/o la app
//     (`percepcion_sesion` en Ajustes). Las respuestas van a la tabla percepcion_sesion
//     (sql/app-102). El esfuerzo de la sesión × sus minutos es la «carga de la sesión».
// ---------------------------------------------------------------------------
export type PreguntaSesion = { id: string, nombre: string, ayuda: string, min: number, max: number }
export const PREGUNTAS_SESION: PreguntaSesion[] = [
  { id: 'rpe_ses', nombre: 'Esfuerzo de la sesión', ayuda: 'Lo dura que ha sido la sesión entera, de 0 (nada) a 10 (máximo).', min: 0, max: 10 },
  { id: 'animo', nombre: 'Cómo se encuentra', ayuda: 'Cómo se siente al acabar, de 1 (muy mal) a 5 (muy bien).', min: 1, max: 5 },
  { id: 'dolor_ses', nombre: 'Molestias en la sesión', ayuda: 'Dolor o molestias durante la sesión, de 0 (nada) a 10 (máximo).', min: 0, max: 10 },
]
export const CLAVE_PERCEPCION = 'percepcion_sesion'
export type ConfigPercepcion = Record<string, { taller?: boolean, app?: boolean }>

export function leerPercepcion(ajustes: Record<string, string>): ConfigPercepcion {
  try { const x = JSON.parse(ajustes[CLAVE_PERCEPCION] || '{}'); return x && typeof x === 'object' ? x : {} } catch { return {} }
}

let pedido: Promise<ConfigPercepcion> | null = null
/** Lo de Ajustes, una vez por página. */
export function cargarPercepcion(): Promise<ConfigPercepcion> {
  if (!pedido) pedido = (async () => {
    const { data } = await supabase.from('ajustes').select('valor').eq('clave', CLAVE_PERCEPCION).maybeSingle()
    return leerPercepcion({ [CLAVE_PERCEPCION]: (data as any)?.valor || '' })
  })().catch(() => ({}))
  return pedido
}

/** Las respuestas de un día (lo del taller). */
export async function respuestasDia(pacienteId: string, fecha: string): Promise<Record<string, number>> {
  const { data, error } = await supabase.from('percepcion_sesion').select('pregunta,valor').eq('paciente_id', pacienteId).eq('fecha', fecha).eq('origen', 'taller')
  if (error) return {}
  return Object.fromEntries((data || []).map((r: any) => [r.pregunta, Number(r.valor)]))
}

export async function guardarRespuesta(r: { paciente_id: string, fecha: string, cita_id?: string | null, sesion_id?: string | null, pregunta: string, valor: number | null }) {
  if (r.valor == null) {
    return supabase.from('percepcion_sesion').delete().eq('paciente_id', r.paciente_id).eq('fecha', r.fecha).eq('pregunta', r.pregunta).eq('origen', 'taller')
  }
  return supabase.from('percepcion_sesion').upsert({ ...r, origen: 'taller' }, { onConflict: 'paciente_id,fecha,pregunta,origen' })
}
