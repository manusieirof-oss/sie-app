import { trabajoDe, anatomiaDe } from '@/components/TrabajoEjercicio'

/**
 * ESFUERZO Y CONTROL PROPUESTOS (1-5) por lo que dice el ejercicio: su nombre, sus
 * etiquetas, las intensidades que admite y cuántas articulaciones mueve. Son las mismas
 * reglas que sql/nivel-ejercicios.sql (si se cambian aquí, cambiarlas también allí).
 * Lo corregido a mano en el torno (`nivel.mano`) manda siempre.
 *
 * ESFUERZO: si se puede cargar (fuerza, hipertrofia, máxima, explosiva), cuántas
 * articulaciones mueve (multiarticular, grande; también en fuerza-resistencia con el
 * propio cuerpo, como las planchas), barra / colgado, saltos, palanca larga;
 * menos si es solo con goma, sin peso o asistido.
 * CONTROL: a un apoyo, superficie inestable, equilibrio o control motor, antirrotación o
 * cruzado, cuadrupedia con control, barra libre en multiarticular, explosivo, ojos cerrados.
 */
const llano = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const entre = (v: number) => Math.max(1, Math.min(5, v))

export function proponerNivel(ej: any, etiquetas: any[]): { esf: number, ctrl: number } {
  const ids: string[] = Array.isArray(ej?.etiquetas) ? ej.etiquetas : []
  const t = llano([ej?.nombre || '', ...ids.map(id => etiquetas.find((e: any) => e.id === id)?.nombre || '')].join(' '))
  const ints = trabajoDe(ej).int || []
  const narts = new Set((anatomiaDe(ej).acc || []).map((x: any) => x.a)).size
  const tiene = (l: string[]) => l.some(i => ints.includes(i))
  const cargable = tiene(['fmax', 'fuerza', 'hiper', 'expl'])
  const saltos = ints.includes('expl') || /(salto|pliometr|olimpic|arrancada|cargada)/.test(t)
  // Palanca larga (Copenhague, pierna o brazos estirados): sube esfuerzo y control aunque sea sin peso.
  const palanca = /(copenhag|palanca larga|pierna estirada|piernas estiradas|brazos estirados)/.test(t)
  // Fuerza-resistencia con el propio cuerpo en varias articulaciones (planchas) también cuesta.
  const resiste = tiene(['fres', 'res'])
  const esf = 1 + (cargable ? 1 : 0) + ((cargable || resiste) && narts >= 2 ? 1 : 0) + (cargable && narts >= 3 ? 1 : 0)
    + (cargable && /(barra|dominad)/.test(t) && !/asistid/.test(t) ? 1 : 0) + (saltos ? 1 : 0) + (palanca ? 1 : 0)
    - (/asistid/.test(t) || (/(goma|sin peso)/.test(t) && !/(barra|mancuern|kettlebell)/.test(t)) ? 1 : 0)
  const ctrl = 1 + (/(unipodal|una pierna|un pie|bulgara|pistol|zancada|monopodal)/.test(t) ? 1 : 0)
    + (/(bosu|fitball|trx|cincha|deslizador|inestable|plato de equilibrio)/.test(t) ? 1 : 0)
    + (tiene(['equi', 'ctrl']) ? 1 : 0)
    + (/(antirrot|antirot|antiext|antiflex|bird dog|cruzad|contralateral)/.test(t) ? 1 : 0)
    + (/cuadrupedia/.test(t) && tiene(['equi', 'ctrl']) ? 1 : 0)
    + (/barra/.test(t) && !/dominad/.test(t) && narts >= 2 && cargable ? 2 : 0)
    + (saltos ? 1 : 0) + (palanca ? 1 : 0) + (/ojos cerrados/.test(t) ? 1 : 0)
  return { esf: entre(esf), ctrl: entre(ctrl) }
}

/** El que vale: el guardado (a mano o de la clasificación) o, si no tiene, el propuesto. */
export function nivelDe(ej: any, etiquetas: any[]): { esf: number, ctrl: number, propuesto: boolean } {
  const n = ej?.nivel
  if (n?.esf) return { esf: n.esf, ctrl: n.ctrl || 1, propuesto: !!n.auto && !n.mano }
  return { ...proponerNivel(ej, etiquetas), propuesto: true }
}

/**
 * LO QUE AÑADE CÓMO SE HACE HOY (las estrellas «de más», que se ven detrás de las del
 * ejercicio). Esfuerzo: fuerza máxima, fuerza o explosiva +1; excéntrico +1.
 * Control: unilateral o alterno +1 (no en estiramientos, respiración o masaje);
 * explosivo o pliométrico +1.
 * `int` = id de la intensidad (o su nombre), `eje` = id de la ejecución (o su nombre).
 */
export function extrasNivel(o: { int?: string | null, eje?: string | null, lado?: string | null }): { esf: number, ctrl: number } {
  const i = llano(String(o.int || '')), e = llano(String(o.eje || '')), l = llano(String(o.lado || ''))
  const esf = (/^(fmax|fuerza|expl)$|fuerza maxima|^fuerza$|explosiv/.test(i) ? 1 : 0) + (/^exc$|excentric/.test(e) ? 1 : 0)
  // En estiramientos, respiración o masaje, hacerlo de un lado no pide más control: es por
  // centrarse en ese lado (si pide equilibrio, ya lo dice su etiqueta de apoyo).
  const suave = /^(est|resp|lib)$|estiramiento|respiracion|liberacion|masaje/.test(i)
  const ctrl = (!suave && /unilateral|alterno/.test(l) ? 1 : 0) + (/^(expl|plio)$|explosiv|pliometric/.test(e) ? 1 : 0)
  return { esf, ctrl }
}

/**
 * EL NIVEL DE UNA PERSONA POR LO QUE HACE (ejercicio → días que lo hizo, en 3 meses):
 *   · media: de todos sus ejercicios por los días que los hizo (a qué nivel entrena; los
 *     estiramientos y lo suave la bajan, y está bien que la bajen);
 *   · techo: hasta dónde llega, la media de sus 3 ejercicios más exigentes que haya hecho
 *     al menos 2 días (si no hay, de todos). Es lo que usa el creador para «a su nivel».
 */
export function nivelPersona(veces: Record<string, number>, nivelDeId: (id: string) => { esf: number, ctrl: number } | null) {
  const filas = Object.entries(veces).map(([id, d]) => ({ n: nivelDeId(id), d })).filter(x => x.n) as { n: { esf: number, ctrl: number }, d: number }[]
  const w = filas.reduce((a, x) => a + x.d, 0)
  if (!w) return null
  const media = { esf: filas.reduce((a, x) => a + x.n.esf * x.d, 0) / w, ctrl: filas.reduce((a, x) => a + x.n.ctrl * x.d, 0) / w }
  const repetidos = filas.filter(x => x.d >= 2), base = repetidos.length >= 3 ? repetidos : filas
  const top = (k: 'esf' | 'ctrl') => { const l = base.map(x => x.n[k]).sort((a, b) => b - a).slice(0, 3); return l.reduce((a, b) => a + b, 0) / l.length }
  return { media, techo: { esf: top('esf'), ctrl: top('ctrl') }, ejercicios: filas.length }
}
