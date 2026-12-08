// LOS MOVIMIENTOS DE LA CÉLULA: lo que hace sola de vez en cuando (y al tocarlo en la
// pestaña «Movimientos»). Los de siempre van de serie; los bailes se ganan en el paseo del
// circuito; los deportes, subiendo de nivel los cromos; las celebraciones, llenando el álbum.
// Lo que quita de su rutina se recuerda en este móvil. Los ids son los de celula.html.
import { nivelDe, NIVELES } from './album/cromos'

export interface Mov { id: string, nombre: string, emoji: string }
export const MOVS_BASE: Mov[] = [
  { id: 'saluda', nombre: 'Saludar', emoji: '👋' }, { id: 'estira', nombre: 'Estirar', emoji: '🙆' }, { id: 'pesas', nombre: 'Pesas', emoji: '🏋️' },
  { id: 'saltos', nombre: 'Saltos de tijera', emoji: '🤸' }, { id: 'correr', nombre: 'Correr', emoji: '🏃' }, { id: 'comba', nombre: 'Comba', emoji: '🪢' },
  { id: 'musculo', nombre: 'Sacar bíceps', emoji: '💪' }, { id: 'voltereta', nombre: 'Voltereta', emoji: '🤸‍♀️' }, { id: 'trompo', nombre: 'Giro', emoji: '🌀' },
]
// Bailes: premios del circuito (id del premio = 'mov_' + id del baile).
export const MOVS_BAILE: Mov[] = [
  { id: 'robot', nombre: 'El robot', emoji: '🤖' }, { id: 'disco', nombre: 'Disco', emoji: '🕺' }, { id: 'coreo', nombre: 'Coreografía', emoji: '💃' },
  { id: 'salsa', nombre: 'Salsa', emoji: '🌶️' }, { id: 'break', nombre: 'Breakdance', emoji: '🧢' },
]
// Deportes: cada vez que un cromo sube de color (bronce, plata, oro, diamante) cuenta 1.
export const MOVS_DEPORTE: (Mov & { subidas: number })[] = [
  { id: 'triple', nombre: 'Triple de baloncesto', emoji: '🏀', subidas: 1 }, { id: 'raqueta', nombre: 'Raquetazo', emoji: '🎾', subidas: 3 },
  { id: 'futbol', nombre: 'Toques y chilena', emoji: '⚽', subidas: 6 }, { id: 'boxeo', nombre: 'Boxeo', emoji: '🥊', subidas: 10 },
  { id: 'natacion', nombre: 'Natación', emoji: '🏊', subidas: 15 },
]
// Celebraciones: por cromos conseguidos en el álbum.
export const MOVS_FIESTA: (Mov & { cromos: number })[] = [
  { id: 'aplausos', nombre: 'Aplausos', emoji: '👏', cromos: 5 }, { id: 'ola', nombre: 'La ola', emoji: '🙌', cromos: 15 }, { id: 'victoria', nombre: 'Baile de la victoria', emoji: '🏆', cromos: 30 },
]

export const movsQuitados = (): string[] => { try { return JSON.parse(localStorage.getItem('capp_movs_quitados') || '[]') } catch { return [] } }
export const cambiarMov = (id: string) => { const q = movsQuitados(); try { localStorage.setItem('capp_movs_quitados', JSON.stringify(q.includes(id) ? q.filter(x => x !== id) : [...q, id])) } catch {} }

/** Los grupos para la pestaña de la célula. premios: lo ganado en el circuito (null = circuito
 *  cerrado para él: los bailes, libres). album: app_album (null = sin álbum: todo libre). */
export function gruposMovs(premios: string[] | null, album: any) {
  const q = movsQuitados()
  const cromos: any[] = album?.cromos || []
  const subidas = cromos.reduce((s, c) => { const n = nivelDe(c.veces || 0); return s + Math.max(0, n ? NIVELES.indexOf(n) : 0) }, 0)
  const it = (m: Mov, ganado: boolean, como: string) => ({ id: m.id, nombre: m.nombre, emoji: m.emoji, ganado, puesto: !q.includes(m.id), como })
  const falta = (n: number, una: string, varias: string) => n === 1 ? `te falta 1 ${una}` : `te faltan ${n} ${varias}`
  return [
    { titulo: 'De siempre', items: MOVS_BASE.map(m => it(m, true, '')) },
    { titulo: 'Bailes · se ganan en tu circuito', items: MOVS_BAILE.map(m => it(m, premios === null || premios.includes('mov_' + m.id), 'se gana en el paseo de tu circuito')) },
    { titulo: 'Deportes · subiendo de color tus cromos', items: MOVS_DEPORTE.map(m => it(m, !album || subidas >= m.subidas, `sube de color tus cromos (${falta(m.subidas - subidas, 'subida', 'subidas')})`)) },
    { titulo: 'Celebraciones · llenando tu álbum', items: MOVS_FIESTA.map(m => it(m, !album || cromos.length >= m.cromos, `consigue más cromos (${falta(m.cromos - cromos.length, 'cromo', 'cromos')})`)) },
  ]
}
