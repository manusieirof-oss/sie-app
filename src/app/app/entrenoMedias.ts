/**
 * ENTRENO A MEDIAS (Manu, 31 dic). Si se sale de la app o se bloquea el móvil, el teléfono
 * puede cerrarla y el entreno empezaba de cero. Lo que lleva se guarda en el propio móvil a
 * cada paso; al volver (menos de 3 horas) se pregunta «¿Quieres continuar?». Al terminar o
 * salir, se borra. Más de 3 horas: se descarta solo.
 */
export const HORAS_MEDIAS = 3
const CLAVE = 'sie_entreno_medias'
export type Medias = {
  nombre: string, ruta: string, url: string, ts: number, t0: number
  ejercicios: any[], res: any[], i: number, valor: any
  /** Para enseñarlo en la pregunta: ejercicio en el que va y cuántos hay. */
  va: number, total: number
}
export function leerMedias(): Medias | null {
  try {
    const m = JSON.parse(localStorage.getItem(CLAVE) || 'null') as Medias | null
    if (!m) return null
    if (Date.now() - m.ts > HORAS_MEDIAS * 3600e3) { localStorage.removeItem(CLAVE); return null }
    return m
  } catch { return null }
}
export function guardarMedias(m: Medias) { try { localStorage.setItem(CLAVE, JSON.stringify(m)) } catch {} }
export function borrarMedias() { try { localStorage.removeItem(CLAVE); sessionStorage.removeItem('sie_reanudar') } catch {} }
/** Viene de «Continuar» (aviso de fuera): se reanuda sin volver a preguntar. */
export const vieneAReanudar = () => { try { return new URLSearchParams(location.search).get('reanudar') === '1' } catch { return false } }
export const horaCorta = (t: number) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
