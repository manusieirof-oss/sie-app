/* RETOS: utilidades comunes (app). */
/** Retos cerrados por ahora (Manu, 22 dic): «Próximamente»; los pacientes no los ven ni entran. */
export const RETOS_ABIERTOS = false
export type Fase = { desde: number, hasta: number, texto: string, cap?: string, caps?: string[] }
export type Reto = { id: string, titulo: string, subtitulo?: string, entrenador?: string, tipo?: string, color1: string, color2: string, figura: string,
  semanas: number, duracion?: string | null, por_semana: number, minutos: number, zonas: string[], cardio: boolean, estructura: string, estr: any,
  objetivos: string[], fases: Fase[], necesitas?: string, requisitos?: Record<string, number> }
export type MiReto = { reto: Reto, inicio: string, dias: number[], hora: string | null, donde: 'casa' | 'gimnasio', hechas: number }
export const duracionDe = (r: Reto) => r.duracion || `${r.semanas} ${r.semanas === 1 ? 'semana' : 'semanas'}`
export const totalSesiones = (r: Reto) => r.semanas * r.por_semana
/** La semana del reto en la que está (1…), según la fecha de inicio. */
export function semanaDe(inicio: string, hoy = new Date()) {
  const a = new Date(inicio + 'T12:00:00'), d = Math.floor((hoy.getTime() - a.getTime()) / 86400000)
  return Math.max(1, Math.floor(d / 7) + 1)
}
export const faseDe = (r: Reto, semana: number) => r.fases.find(f => semana >= f.desde && semana <= f.hasta) || r.fases[r.fases.length - 1]
/** ¿Toca sesión del reto ese día? (dentro de sus semanas y en sus días). */
export function tocaReto(m: MiReto | null, x: Date) {
  if (!m) return false
  const a = new Date(m.inicio + 'T00:00:00'), fin = new Date(a); fin.setDate(fin.getDate() + m.reto.semanas * 7)
  const dia = ((x.getDay() + 6) % 7) + 1
  return x >= a && x < fin && m.dias.includes(dia)
}
