// EL CIRCUITO: un camino de casillas por tramos. Cada casilla pide unos puntos; en las
// doradas hay un regalo (una prenda para su célula). El primer regalo llega pronto (unas
// 3 clases) para enganchar; los siguientes, más espaciados. Los puntos: app_circuito().

export interface Casilla { pts: number, premio?: string }
export interface Tramo { nombre: string, casillas: Casilla[] }
export interface Premio { id: string, nombre: string, emoji: string }

// Las prendas que se ganan en el circuito (el resto de la ropa es libre o va con medallas).
export const PREMIOS: Premio[] = [
  { id: 'gorra', nombre: 'Gorra SIE', emoji: '🧢' },
  { id: 'bufanda', nombre: 'Bufanda', emoji: '🧣' },
  { id: 'camiseta', nombre: 'Camiseta SIE', emoji: '👕' },
  { id: 'sol', nombre: 'Gafas de sol', emoji: '🕶️' },
  { id: 'lana', nombre: 'Gorro de lana', emoji: '🧶' },
]
export const premio = (id?: string) => PREMIOS.find(p => p.id === id)

const NOMBRES = ['El parque', 'El bosque', 'La montaña', 'La playa', 'La ciudad', 'El volcán']
const CASILLAS = 12
function hazTramos(): Tramo[] {
  const tramos: Tramo[] = []
  // Tramo 1: arranque rápido.
  const t1 = [15, 30, 60, 90, 120, 155, 190, 230, 275, 320, 375, 430]
  tramos.push({ nombre: NOMBRES[0], casillas: t1.map((pts, i) => ({ pts, premio: i === 2 ? 'gorra' : i === 6 ? 'bufanda' : i === 9 ? 'camiseta' : undefined })) })
  // Tramo 2: dos regalos más. Luego, tramos sin prenda (solo la meta).
  let base = 430
  for (let k = 1; k < NOMBRES.length; k++) {
    const paso = 50 + k * 10
    const cas: Casilla[] = Array.from({ length: CASILLAS }, (_, i) => ({ pts: base + paso * (i + 1) }))
    if (k === 1) { cas[3].premio = 'sol'; cas[8].premio = 'lana' }
    tramos.push({ nombre: NOMBRES[k], casillas: cas })
    base = cas[CASILLAS - 1].pts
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

export interface DatosCircuito {
  puntos: number, clases: number, racha: number, vino_semana: boolean,
  ultima: null | { fecha: string, clase: number, esfuerzo: number, racha: number, cuatro: number }
}
