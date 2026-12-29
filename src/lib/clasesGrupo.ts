/**
 * EL HORARIO DE CLASES EN GRUPO (Manu, 29 dic). En Ajustes › Clases se dice qué clase hay
 * cada semana en cada hueco: día + hora + sala → tipo de clase (Pilates, Mayores…).
 * La agenda lo enseña en el hueco y una cita nueva en ese hueco coge ese tipo (se puede
 * cambiar). Se guarda en `clases_grupo_horario`: [{ dia: 1-7 (lunes=1), hora, sala, tipo }].
 * Idea para más adelante: cambiar la clase de un hueco desde la propia agenda.
 */
export type HuecoGrupo = { dia: number, hora: string, sala: string, tipo: string }
export const CLAVE_HORARIO_GRUPO = 'clases_grupo_horario'

export function leerHorarioGrupo(map: Record<string, string>): HuecoGrupo[] {
  try { const x = JSON.parse(map[CLAVE_HORARIO_GRUPO] || '[]'); return Array.isArray(x) ? x.filter(h => h && h.tipo && h.hora) : [] } catch { return [] }
}

let horario: HuecoGrupo[] = []
export function ponerHorarioGrupo(map: Record<string, string>) { horario = leerHorarioGrupo(map) }

/** Lunes = 1 … domingo = 7 (fecha 'AAAA-MM-DD'). */
export const diaSemana = (fecha: string) => { const d = new Date(fecha + 'T12:00:00').getDay(); return d === 0 ? 7 : d }

/** El tipo de clase de un hueco, o null si no hay clase en grupo puesta. */
export function claseDelHueco(fecha: string, hora: string, sala: string, lista: HuecoGrupo[] = horario): string | null {
  const dia = diaSemana(fecha), h = String(hora || '').slice(0, 5)
  return lista.find(x => x.dia === dia && x.hora === h && String(x.sala) === String(sala))?.tipo || null
}
