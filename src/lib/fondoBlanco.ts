// FONDO BLANCO PARA LAS IMÁGENES DE LOS EJERCICIOS.
// Se mira el color de los bordes de la imagen: si es un fondo liso (blanco, perla, gris
// claro), todo lo que toca los bordes y es de ese color se pinta de blanco puro. El dibujo
// no se toca (aunque tenga partes del mismo color, si no llegan al borde). El filo entre
// fondo y dibujo se suaviza para que no quede dentado.

export type ResultadoFondo =
  | { tipo: 'cambia', fondo: string, blob: Blob, url: string }
  | { tipo: 'ya', fondo: string }
  | { tipo: 'no', motivo: string }

const TOL = 26          // cuánto se puede separar un píxel del color del fondo para contar como fondo
const MAX_LADO = 1600

/** Toda la lógica sobre los píxeles (RGBA). Devuelve el color de fondo o un motivo para no tocarla. */
export function blanquear(d: Uint8ClampedArray, w: number, h: number): { ok: true, fondo: [number, number, number], ya: boolean } | { ok: false, motivo: string } {
  // 1. Lo transparente, sobre blanco.
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255
    if (a < 1) { d[i] = d[i] * a + 255 * (1 - a); d[i + 1] = d[i + 1] * a + 255 * (1 - a); d[i + 2] = d[i + 2] * a + 255 * (1 - a); d[i + 3] = 255 }
  }
  // 2. El color de los bordes (mediana) y si es liso.
  const bordes: number[] = []
  const paso = Math.max(1, Math.floor((w + h) / 400))
  for (let x = 0; x < w; x += paso) { bordes.push(x, (h - 1) * w + x) }
  for (let y = 0; y < h; y += paso) { bordes.push(y * w, y * w + w - 1) }
  const canal = (k: number) => bordes.map(p => d[p * 4 + k]).sort((a, b) => a - b)[bordes.length >> 1]
  const f: [number, number, number] = [canal(0), canal(1), canal(2)]
  const dist = (p: number) => Math.max(Math.abs(d[p * 4] - f[0]), Math.abs(d[p * 4 + 1] - f[1]), Math.abs(d[p * 4 + 2] - f[2]))
  const parecidos = bordes.filter(p => dist(p) <= TOL).length / bordes.length
  if (parecidos < .7) return { ok: false, motivo: 'el fondo no es liso (foto o dibujo hasta el borde)' }
  if (Math.min(...f) < 170) return { ok: false, motivo: 'el fondo es oscuro o de color' }
  if (Math.max(f[0], f[1], f[2]) - Math.min(f[0], f[1], f[2]) > 30) return { ok: false, motivo: 'el fondo es de color' }
  if (Math.min(...f) >= 253) {
    // Ya es blanco: aun así puede haber manchas grises cerca; si los bordes son todos blancos, se deja.
    if (bordes.every(p => Math.min(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) >= 250)) return { ok: true, fondo: f, ya: true }
  }
  // 3. Relleno desde los bordes: todo lo conectado que se parezca al fondo.
  const fondo = new Uint8Array(w * h)
  const pila: number[] = []
  const mete = (p: number) => { if (!fondo[p] && dist(p) <= TOL) { fondo[p] = 1; pila.push(p) } }
  for (let x = 0; x < w; x++) { mete(x); mete((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { mete(y * w); mete(y * w + w - 1) }
  while (pila.length) {
    const p = pila.pop()!, x = p % w, y = (p / w) | 0
    if (x > 0) mete(p - 1); if (x < w - 1) mete(p + 1); if (y > 0) mete(p - w); if (y < h - 1) mete(p + w)
  }
  /* 3b. LOS HUECOS ENCERRADOS (entre la pared y una barra, dentro de un aro, bajo el brazo):
     no tocan el borde, así que el relleno no llegaba y se quedaban con el fondo viejo (y
     luego el cambio de colores los pintaba de amarillo o gris). Una mancha del color del
     fondo, de buen tamaño, también es fondo. */
  const minHueco = Math.max(120, Math.round(w * h * 0.0006))
  const visto = new Uint8Array(w * h)
  for (let p0 = 0; p0 < w * h; p0++) {
    if (fondo[p0] || visto[p0] || dist(p0) > TOL) continue
    const comp: number[] = [p0]; visto[p0] = 1
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k], x = p % w, y = (p / w) | 0
      const v = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]
      for (const q of v) if (q >= 0 && !visto[q] && !fondo[q] && dist(q) <= TOL) { visto[q] = 1; comp.push(q) }
    }
    if (comp.length >= minHueco) for (const p of comp) fondo[p] = 1
  }
  // 4. El filo: los píxeles del dibujo que tocan el fondo se aclaran según lo que se parecen a él.
  const filo: [number, number][] = []
  for (let p = 0; p < w * h; p++) {
    if (fondo[p]) continue
    const x = p % w, y = (p / w) | 0
    const toca = (x > 0 && fondo[p - 1]) || (x < w - 1 && fondo[p + 1]) || (y > 0 && fondo[p - w]) || (y < h - 1 && fondo[p + w])
    if (!toca) continue
    const k = Math.max(0, Math.min(1, 1 - (dist(p) - TOL) / (TOL * 2.5)))
    if (k > 0) filo.push([p, k])
  }
  for (let p = 0; p < w * h; p++) if (fondo[p]) { d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = 255 }
  for (const [p, k] of filo) for (let c = 0; c < 3; c++) {
    // Se quita el tono del fondo y se pone el del blanco, en la medida en que el píxel es "fondo".
    const v = d[p * 4 + c] + (255 - f[c]) * k
    d[p * 4 + c] = Math.min(255, v)
  }
  return { ok: true, fondo: f, ya: false }
}

const hex = (c: number[]) => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')

/** Descarga la imagen, la deja con fondo blanco y la devuelve lista para guardar. */
export async function fondoBlanco(url: string): Promise<ResultadoFondo> {
  let bmp: ImageBitmap
  try {
    const r = await fetch(url, { mode: 'cors', cache: 'no-store' })
    if (!r.ok) return { tipo: 'no', motivo: 'no se pudo descargar' }
    bmp = await createImageBitmap(await r.blob())
  } catch { return { tipo: 'no', motivo: 'no se pudo descargar (¿está fuera de SIE?)' } }
  const esc = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * esc), h = Math.round(bmp.height * esc)
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h
  const cx = cv.getContext('2d', { willReadFrequently: true })!
  cx.drawImage(bmp, 0, 0, w, h)
  const img = cx.getImageData(0, 0, w, h)
  const r = blanquear(img.data, w, h)
  if (!r.ok) return { tipo: 'no', motivo: r.motivo }
  if (r.ya) return { tipo: 'ya', fondo: hex(r.fondo) }
  cx.putImageData(img, 0, 0)
  const blob: Blob | null = await new Promise(res => cv.toBlob(res, 'image/jpeg', .92))
  if (!blob) return { tipo: 'no', motivo: 'no se pudo guardar' }
  return { tipo: 'cambia', fondo: hex(r.fondo), blob, url: URL.createObjectURL(blob) }
}
