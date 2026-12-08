// EL CIRCUITO: un camino de casillas por tramos. Cada casilla pide unos puntos; en las
// doradas hay un regalo: ROPA para su célula o DECORADO para su escenario (material del
// centro, cosas del cielo, plantas, animales). Los regalos alternan ropa y decorado. El
// primer regalo llega pronto (unas 3 clases) para enganchar; los siguientes, más
// espaciados. Los puntos: app_circuito().
import { imgDecor } from './dibujosDecor'

export interface Casilla { pts: number, premio?: string }
export interface Tramo { nombre: string, casillas: Casilla[] }
/** sitio: dónde va en el escenario (en % del escenario); fondo = detrás de la célula. */
export interface Premio { id: string, nombre: string, emoji: string, tipo: 'ropa' | 'decor' | 'album' | 'mov', img?: string | null,
  sitio?: { left?: string, right?: string, top?: string, bottom?: string, alto: string, fondo?: boolean } }

const d = (id: string, nombre: string, emoji: string, sitio: Premio['sitio']): Premio => ({ id, nombre, emoji, tipo: 'decor', img: imgDecor(id), sitio })
export const PREMIOS: Premio[] = [
  // Ropa (el resto de la ropa de la célula es libre o va con medallas)
  { id: 'gorra', nombre: 'Gorra SIE', emoji: '🧢', tipo: 'ropa' },
  { id: 'bufanda', nombre: 'Bufanda', emoji: '🧣', tipo: 'ropa' },
  { id: 'camiseta', nombre: 'Camiseta SIE', emoji: '👕', tipo: 'ropa' },
  { id: 'sol', nombre: 'Gafas de sol', emoji: '🕶️', tipo: 'ropa' },
  { id: 'lana', nombre: 'Gorro de lana', emoji: '🧶', tipo: 'ropa' },
  // Decorado: en el cielo
  d('cielo_sol', 'Sol', '☀️', { left: '3%', top: '0%', alto: '15%' }),
  d('arcoiris', 'Arcoíris', '🌈', { right: '2%', top: '2%', alto: '17%', fondo: true }),
  d('nubes', 'Nubes', '☁️', { left: '40%', top: '3%', alto: '11%', fondo: true }),
  d('lluvia', 'Nube de lluvia', '🌧️', { right: '30%', top: '12%', alto: '11%', fondo: true }),
  d('pajaros', 'Pájaros', '🐦', { left: '20%', top: '17%', alto: '8%' }),
  d('mariposas', 'Mariposas', '🦋', { right: '6%', top: '34%', alto: '8%' }),
  // Decorado: plantas y animales, en la hierba
  d('flores', 'Flores', '🌷', { left: '13%', bottom: '24%', alto: '10%' }),
  d('plantas', 'Plantas', '🪴', { right: '14%', bottom: '25%', alto: '11%' }),
  d('perro', 'Perro', '🐕', { left: '2%', bottom: '16%', alto: '11%' }),
  d('gato', 'Gato', '🐈', { right: '3%', bottom: '17%', alto: '10%' }),
  d('conejo', 'Conejo', '🐇', { left: '24%', bottom: '4%', alto: '8%' }),
  // Decorado: material del centro
  d('mancuernas', 'Mancuernas', '🏋️', { left: '3%', bottom: '4%', alto: '8%' }),
  d('esterilla', 'Esterilla', '🧘', { left: '19%', bottom: '14%', alto: '8%' }),
  d('kettlebell', 'Kettlebell', '🔘', { right: '24%', bottom: '5%', alto: '10%' }),
  d('fitball', 'Fitball', '🔴', { right: '3%', bottom: '3%', alto: '14%' }),
  d('espaldera', 'Espaldera', '🪜', { left: '1%', bottom: '30%', alto: '36%', fondo: true }),
  d('rack', 'Rack', '🏗️', { right: '1%', bottom: '30%', alto: '34%', fondo: true }),
  d('banco', 'Banco', '🪑', { right: '22%', bottom: '32%', alto: '12%', fondo: true }),
  d('polea', 'Polea', '⚙️', { left: '20%', bottom: '32%', alto: '30%', fondo: true }),
  d('comba', 'Comba', '🪢', { right: '12%', bottom: '12%', alto: '9%' }),
  // Para su álbum: tapas y sobres decorados (album/Decorar.tsx)
  { id: 'tapa_madera', nombre: 'Tapa de madera', emoji: '📔', tipo: 'album' },
  { id: 'tapa_oro', nombre: 'Tapa dorada', emoji: '📒', tipo: 'album' },
  { id: 'tapa_galaxia', nombre: 'Tapa galaxia', emoji: '🌌', tipo: 'album' },
  { id: 'tapa_neon', nombre: 'Tapa neón', emoji: '💡', tipo: 'album' },
  { id: 'sobre_rayos', nombre: 'Sobres de rayos', emoji: '⚡', tipo: 'album' },
  { id: 'sobre_estrellas', nombre: 'Sobres de estrellas', emoji: '✨', tipo: 'album' },
  { id: 'sobre_holo', nombre: 'Sobres holográficos', emoji: '🌈', tipo: 'album' },
  { id: 'sobre_oro', nombre: 'Sobres de oro', emoji: '🥇', tipo: 'album' },
  // Bailes para la célula (ids de movimientos.ts con 'mov_')
  { id: 'mov_robot', nombre: 'Baile del robot', emoji: '🤖', tipo: 'mov' },
  { id: 'mov_disco', nombre: 'Baile disco', emoji: '🕺', tipo: 'mov' },
  { id: 'mov_coreo', nombre: 'Coreografía', emoji: '💃', tipo: 'mov' },
  { id: 'mov_salsa', nombre: 'Salsa', emoji: '🌶️', tipo: 'mov' },
  { id: 'mov_break', nombre: 'Breakdance', emoji: '🧢', tipo: 'mov' },
]
export const premio = (id?: string) => PREMIOS.find(p => p.id === id)

const NOMBRES = ['El parque', 'El bosque', 'La montaña', 'La playa', 'La ciudad', 'El volcán']
const CASILLAS = 12
// Los regalos de cada tramo: casilla (de 0 a 11) → premio. Alternan ropa y decorado.
const REGALOS: Record<number, string>[] = [
  { 2: 'gorra', 3: 'mov_robot', 4: 'flores', 6: 'bufanda', 7: 'mov_disco', 8: 'mancuernas', 9: 'camiseta', 11: 'arcoiris' },
  { 1: 'esterilla', 3: 'sol', 4: 'mov_coreo', 5: 'nubes', 7: 'kettlebell', 8: 'lana', 10: 'tapa_madera', 11: 'mariposas' },
  { 1: 'sobre_rayos', 2: 'fitball', 4: 'mov_salsa', 5: 'plantas', 8: 'espaldera', 10: 'tapa_oro', 11: 'pajaros' },
  { 1: 'sobre_estrellas', 2: 'banco', 5: 'perro', 7: 'mov_break', 8: 'cielo_sol', 10: 'tapa_galaxia', 11: 'rack' },
  { 2: 'gato', 5: 'comba', 8: 'polea', 10: 'sobre_holo', 11: 'lluvia' },
  { 4: 'conejo', 7: 'tapa_neon', 11: 'sobre_oro' },
]
function hazTramos(): Tramo[] {
  const tramos: Tramo[] = []
  // Tramo 1: arranque rápido. Luego, cada tramo pide algo más por casilla.
  const t1 = [15, 30, 60, 90, 120, 155, 190, 230, 275, 320, 375, 430]
  let base = 0
  for (let k = 0; k < NOMBRES.length; k++) {
    const paso = 50 + k * 10
    const pts = k === 0 ? t1 : Array.from({ length: CASILLAS }, (_, i) => base + paso * (i + 1))
    tramos.push({ nombre: NOMBRES[k], casillas: pts.map((p, i) => ({ pts: p, premio: REGALOS[k]?.[i] })) })
    base = pts[CASILLAS - 1]
  }
  return tramos
}
export const TRAMOS = hazTramos()

/** Dónde está con estos puntos: tramo, casilla alcanzada (-1 = ninguna del tramo), el siguiente regalo. */
export function dondeEstoy(puntos: number) {
  let ti = TRAMOS.findIndex(t => puntos < t.casillas[t.casillas.length - 1].pts)
  if (ti < 0) ti = TRAMOS.length - 1
  const tramo = TRAMOS[ti]
  let ci = -1
  tramo.casillas.forEach((c, i) => { if (puntos >= c.pts) ci = i })
  const todas = TRAMOS.flatMap(t => t.casillas)
  const sig = todas.find(c => c.pts > puntos)
  const sigPremio = todas.find(c => c.premio && c.pts > puntos)
  const ganados = todas.filter(c => c.premio && c.pts <= puntos).map(c => c.premio!)
  const antes = ti === 0 ? 0 : TRAMOS[ti - 1].casillas[CASILLAS - 1].pts
  return { ti, tramo, ci, sig, sigPremio, ganados, antes }
}

/** Una pista de cuánto falta en clases (cada clase suele dar 13: clase + esfuerzo). */
export const enClases = (pts: number) => Math.max(1, Math.ceil(pts / 13))

// El decorado que ha quitado (se recuerda en este móvil).
export const decorQuitado = (): string[] => { try { return JSON.parse(localStorage.getItem('capp_decor_quitado') || '[]') } catch { return [] } }
export const guardarDecorQuitado = (v: string[]) => { try { localStorage.setItem('capp_decor_quitado', JSON.stringify(v)) } catch {} }

// El extra del cromo al entrenar en el circuito (una vez al día), por su color.
export const BONO: Record<string, number> = { bronce: 1, plata: 2, oro: 3, diamante: 5 }
// El cielo y la hierba de cada tramo (como el escenario del inicio).
export const CIELOS = [
  'linear-gradient(180deg,#5FB6E0,#9AD7EE 40%,#D8F1E4 52%,#9BD39B 52%,#6FB872)',
  'linear-gradient(180deg,#5AAED6,#96D2E6 40%,#CFEBD8 52%,#7DBE7A 52%,#4E9A56)',
  'linear-gradient(180deg,#7FB9E6,#B5D8F2 40%,#E6F0F5 52%,#C4CFD4 52%,#98A9B1)',
  'linear-gradient(180deg,#4FC3EA,#9BE0F2 40%,#E8F7F7 52%,#F2DFA6 52%,#E2C47E)',
  'linear-gradient(180deg,#8EAEE3,#BACDEF 40%,#E9EEF7 52%,#BFC3CC 52%,#9DA2AE)',
  'linear-gradient(180deg,#F08F6A,#F6B992 40%,#FBE3CC 52%,#9C7B68 52%,#7A5C4C)',
]

export interface DatosCircuito {
  /** puntos = dónde está en el camino; ganados = todo lo ganado; energia = lo que le queda por gastar (sql/app-16). */
  ganados?: number, energia?: number, extra_hoy?: boolean,
  puntos: number, clases: number, racha: number, vino_semana: boolean,
  ultima: null | { fecha: string, clase: number, esfuerzo: number, racha: number, cuatro: number }
}
