// EL FONDO Y EL FILO DE LOS CROMOS (sql/app-15).
// FONDO: el tipo de fuerza (por las repeticiones de cada serie) del que más series ha hecho.
// FILO de la foto: la ejecución programada que más ha hecho.
export const FUERZAS = [
  { id: 'fmax', nombre: 'Fuerza máxima', emoji: '⚡', color: '#C0392B', tramo: '1-3 repes' },
  { id: 'fuerza', nombre: 'Fuerza', emoji: '🔶', color: '#D9822B', tramo: '4-6 repes' },
  { id: 'hiper', nombre: 'Hipertrofia', emoji: '💪', color: '#8E44AD', tramo: '7-12 repes' },
  { id: 'fres', nombre: 'Fuerza-resistencia', emoji: '🔁', color: '#2E86C1', tramo: '13-20 repes' },
  { id: 'res', nombre: 'Resistencia', emoji: '🫁', color: '#27AE60', tramo: '21 o más' },
  { id: 'aguante', nombre: 'Aguante', emoji: '⏸️', color: '#5D6D7E', tramo: 'por tiempo' },
]
export const EJECUCIONES: Record<string, string> = { con: 'Concéntrico', exc: 'Excéntrico', explosivo: 'Explosivo', iso: 'Isométrico', plio: 'Pliométrico' }

/** La clave con más cuenta (o null). */
export const principal = (o?: Record<string, number> | null) => {
  const e = Object.entries(o || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  return e.length ? e[0][0] : null
}
// El fondo que ha elegido para un cromo (si no, el que más ha hecho). Se recuerda en el móvil.
export const fondoElegido = (id: string): string | null => { try { return localStorage.getItem('capp_fondo_' + id) } catch { return null } }
export const elegirFondo = (id: string, f: string) => { try { localStorage.setItem('capp_fondo_' + id, f) } catch {} }
export const fondoDe = (c: { id: string, fuerzas?: Record<string, number> }) => {
  const e = typeof window === 'undefined' ? null : fondoElegido(c.id)
  return e && c.fuerzas?.[e] ? e : principal(c.fuerzas)
}
export const fuerza = (id?: string | null) => FUERZAS.find(f => f.id === id)
