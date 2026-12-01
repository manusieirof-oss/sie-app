import { supabase } from './supabase'
import { avisosDeCondiciones, tituloAviso, type AvisoZona } from './avisosZona'
import { contraindicacionesDe, motivoDe, type Contraindicacion } from './contraindicaciones'

// ---------------------------------------------------------------------------
// LO QUE HAY QUE TENER EN CUENTA DE UN PACIENTE AL MONTARLE LA SESIÓN. UN SOLO SITIO.
//
// Antes cada pantalla miraba una parte: el taller, molestias, patologías y su momento;
// el editor, solo los tests positivos; y el mapa de calor y el banco por objetivos, nada.
// Se podía montar sola una sesión que cargara la rodilla que le duele o un ejercicio que
// su ficha de Clínico dice que evite. Aquí se junta todo, igual en todas partes:
//   · sus molestias activas y sus patologías (cruzan por zona);
//   · su momento (embarazo, postoperatorio…) y las operaciones de ese momento, que
//     traen su «qué evitar» de Clínico;
//   · los tests positivos que desaconsejan etiquetas (el último resultado manda).
//
// DOS NIVELES:
//   · EVITAR: lo que Clínico dice que evite o un test positivo desaconseja. Al montar
//     solo (mapa de calor, banco) no se propone; a mano se puede poner, con el aviso.
//   · AVISO: la zona coincide con una molestia o patología. No se aparta —muchas veces
//     esa zona es justo lo que hay que trabajar—, se marca para dosificar.
// ---------------------------------------------------------------------------

export type Condiciones = {
  fuentes: { molestias: any[], patologias: any[], operaciones: any[] }
  contra: Record<string, Contraindicacion>
  /** «Embarazo · semana 22», para decir por qué se aparta algo. */
  momento: string | null
}

export const SIN_CONDICIONES: Condiciones = { fuentes: { molestias: [], patologias: [], operaciones: [] }, contra: {}, momento: null }

export async function condicionesDe(pacienteId: string): Promise<Condiciones> {
  if (!pacienteId) return SIN_CONDICIONES
  const [m, p, pac, contra] = await Promise.all([
    supabase.from('molestias').select('*').eq('paciente_id', pacienteId).eq('activa', true),
    supabase.from('patologias').select('*').eq('paciente_id', pacienteId),
    supabase.from('pacientes').select('momento,momento_cosas').eq('id', pacienteId).maybeSingle(),
    contraindicacionesDe(pacienteId),
  ])
  const mo = (pac.data as any)?.momento || null
  // Igual que en el taller: el propio momento («Embarazo») puede tener su ficha en Clínico,
  // y las operaciones que importan ahora son las de su momento (postoperatorio…).
  const operaciones = mo ? [{ nombre: mo }, ...(((pac.data as any)?.momento_cosas || []) as any[]).filter((c: any) => c?.tipo === 'operacion')] : []
  return { fuentes: { molestias: m.data || [], patologias: p.data || [], operaciones }, contra, momento: mo }
}

export type AvisoEj = { evitar: boolean, avisos: { texto: string, evitar: boolean, nota?: string | null }[] }

/** Qué dice de un ejercicio (de la biblioteca, con sus etiquetas) lo que tiene el paciente. */
export function avisosDe(cond: Condiciones, etiquetasLib: any[], ej: any): AvisoEj {
  const ids: string[] = Array.isArray(ej?.etiquetas) ? ej.etiquetas : []
  const zona: AvisoZona[] = ids.length ? avisosDeCondiciones(cond.fuentes, etiquetasLib, ids) : []
  const avisos = zona.map(a => ({ texto: tituloAviso(a), evitar: a.clase === 'evitar', nota: a.nota || null }))
  const t = motivoDe(ej, cond.contra, etiquetasLib)
  if (t) avisos.unshift({ texto: `Desaconsejado · ${t.texto}`, evitar: true, nota: `Positivo el ${t.fecha}` })
  return { evitar: avisos.some(a => a.evitar), avisos }
}
