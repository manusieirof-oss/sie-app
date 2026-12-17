// MISMOS COLORES EN TODAS LAS ILUSTRACIONES DE EJERCICIOS.
// Cada píxel se clasifica por su tono:
//   · FIGURA (verde azulado) ........ se pone el verde de la imagen modelo
//   · ZONA QUE TRABAJA (amarillo) .... se pone el amarillo del modelo
//   · MATERIAL (gris, madera, marrón)  se pone el gris del modelo
// Se conservan las luces y sombras de cada imagen (lo claro sigue claro y lo oscuro,
// oscuro), solo cambia el color. El contorno oscuro y el fondo blanco no se tocan.

export type Hsl = [number, number, number]       // tono 0-360, saturación 0-1, luz 0-1
export interface Paleta { figura: Hsl, zona: Hsl, material: Hsl }
export type Clase = 'figura' | 'zona' | 'material' | null

export function rgb2hsl(r: number, g: number, b: number): Hsl {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
export function hsl2rgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}

/** A qué parte del dibujo pertenece un color (o null: contorno, fondo u otro color que no se toca). */
export function clase([h, s, l]: Hsl): Clase {
  if (l < .2 || l > .965) return null                        // contorno y fondo
  if (s >= .12 && h >= 140 && h <= 215) return 'figura'
  // Muy claro y poco vivo es fondo que quedó (perla, beige), no la zona ni el material.
  if (l > .86 && s < .45) return null
  if (s >= .3 && h >= 38 && h <= 68 && l >= .45) return 'zona'
  if (s < .12 && l >= .25) return 'material'                 // grises
  if (s >= .12 && h >= 10 && h < 38 && l < .75) return 'material'   // madera, marrón
  return null
}

const mediana = (v: number[]) => { if (!v.length) return NaN; const o = [...v].sort((a, b) => a - b); return o[o.length >> 1] }

/** Los colores típicos de una imagen (para sacar la paleta del modelo, o la de cada imagen). */
export function paletaDe(d: Uint8ClampedArray): Partial<Record<'figura' | 'zona' | 'material', Hsl>> & { n: Record<string, number> } {
  const acc: Record<string, { h: number[], s: number[], l: number[] }> = { figura: { h: [], s: [], l: [] }, zona: { h: [], s: [], l: [] }, material: { h: [], s: [], l: [] } }
  for (let i = 0; i < d.length; i += 16) {    // uno de cada 4 píxeles basta
    const c = rgb2hsl(d[i], d[i + 1], d[i + 2]), k = clase(c)
    if (k) { acc[k].h.push(c[0]); acc[k].s.push(c[1]); acc[k].l.push(c[2]) }
  }
  const r: any = { n: {} }
  for (const k of ['figura', 'zona', 'material']) {
    r.n[k] = acc[k].h.length
    if (acc[k].h.length > 30) r[k] = [mediana(acc[k].h), mediana(acc[k].s), mediana(acc[k].l)]
  }
  return r
}

/** Repinta la imagen con la paleta del modelo. Devuelve cuántos píxeles han cambiado de forma visible. */
export function igualar(d: Uint8ClampedArray, modelo: Paleta): number {
  const propia = paletaDe(d)
  let cambiados = 0
  for (let i = 0; i < d.length; i += 4) {
    const c = rgb2hsl(d[i], d[i + 1], d[i + 2]), k = clase(c)
    if (!k) continue
    const m = modelo[k], p = propia[k]
    if (!p) continue
    // La luz: la misma diferencia respecto al color típico de su imagen, sobre el del modelo.
    const l = Math.max(.05, Math.min(.97, m[2] + (c[2] - p[2]) * (m[2] < .5 ? m[2] / Math.max(.05, p[2]) : (1 - m[2]) / Math.max(.05, 1 - p[2]))))
    const s = k === 'material' ? m[1] : Math.max(0, Math.min(1, m[1] * (p[1] > 0 ? c[1] / p[1] : 1)))
    const [r, g, b] = hsl2rgb(m[0], s, l)
    if (Math.abs(r - d[i]) + Math.abs(g - d[i + 1]) + Math.abs(b - d[i + 2]) > 12) cambiados++
    d[i] = r; d[i + 1] = g; d[i + 2] = b
  }
  return cambiados
}

export type ResultadoColor = { tipo: 'cambia', blob: Blob, url: string, cambio: number } | { tipo: 'igual' } | { tipo: 'no', motivo: string }

async function lienzo(url: string) {
  const r = await fetch(url, { mode: 'cors', cache: 'no-store' })
  if (!r.ok) throw new Error('no se pudo descargar')
  const bmp = await createImageBitmap(await r.blob())
  const esc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * esc); cv.height = Math.round(bmp.height * esc)
  const cx = cv.getContext('2d', { willReadFrequently: true })!
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height)
  return { cv, cx, img: cx.getImageData(0, 0, cv.width, cv.height) }
}

/** La paleta de la imagen elegida como modelo. */
export async function paletaModelo(url: string): Promise<Paleta | string> {
  try {
    const { img } = await lienzo(url)
    const p = paletaDe(img.data)
    if (!p.figura || !p.zona || !p.material) return 'En esta imagen no se distinguen bien la figura, la zona amarilla y el material. Elige otra que tenga las tres cosas.'
    return { figura: p.figura, zona: p.zona, material: p.material }
  } catch { return 'No se pudo abrir esa imagen.' }
}

export async function colorIgual(url: string, modelo: Paleta): Promise<ResultadoColor> {
  try {
    const { cv, cx, img } = await lienzo(url)
    const n = igualar(img.data, modelo)
    const pct = n / (img.data.length / 4)
    if (pct < .004) return { tipo: 'igual' }
    cx.putImageData(img, 0, 0)
    const blob: Blob | null = await new Promise(res => cv.toBlob(res, 'image/jpeg', .92))
    if (!blob) return { tipo: 'no', motivo: 'no se pudo guardar' }
    return { tipo: 'cambia', blob, url: URL.createObjectURL(blob), cambio: Math.round(pct * 100) }
  } catch { return { tipo: 'no', motivo: 'no se pudo descargar (¿está fuera de SIE?)' } }
}

export const hslCss = (c: Hsl) => `hsl(${Math.round(c[0])} ${Math.round(c[1] * 100)}% ${Math.round(c[2] * 100)}%)`

/** ¿Es una FOTO (persona real, sala) y no una ilustración? Las ilustraciones son de colores
    planos: pocos colores ocupan casi toda la imagen. En una foto están muy repartidos. */
export function esFoto(d: Uint8ClampedArray): boolean {
  const cubos = new Map<number, number>(); let n = 0
  for (let i = 0; i < d.length; i += 4 * 7) {
    const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4)
    cubos.set(k, (cubos.get(k) || 0) + 1); n++
  }
  const top = Array.from(cubos.values()).sort((a, b) => b - a).slice(0, 24).reduce((a, b) => a + b, 0)
  return top / n < .78
}
