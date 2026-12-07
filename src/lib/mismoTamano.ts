// MISMO TAMAÑO EN TODAS LAS ILUSTRACIONES DE EJERCICIOS.
// Cada dibujo tenía su propio margen blanco (unos ocupan casi todo y otros la mitad), y en
// el taller se veían de tamaños distintos. Aquí se recorta lo blanco de alrededor y el
// dibujo se pone centrado en un cuadrado blanco, siempre con el mismo margen.
export type ResultadoTam = { tipo: 'cambia', blob: Blob, url: string, ocupaba: number } | { tipo: 'igual' } | { tipo: 'no', motivo: string }

const LADO = 1000, MARGEN = .07, BLANCO = 244

export async function mismoTamano(url: string): Promise<ResultadoTam> {
  let bmp: ImageBitmap
  try {
    const r = await fetch(url, { mode: 'cors', cache: 'no-store' })
    if (!r.ok) return { tipo: 'no', motivo: 'no se pudo descargar' }
    bmp = await createImageBitmap(await r.blob())
  } catch { return { tipo: 'no', motivo: 'no se pudo descargar (¿está fuera de SIE?)' } }
  const w = bmp.width, h = bmp.height
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h
  const cx = cv.getContext('2d', { willReadFrequently: true })!
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0)
  const d = cx.getImageData(0, 0, w, h).data
  // Lo que no es blanco: la caja del dibujo.
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    if (d[i] < BLANCO || d[i + 1] < BLANCO || d[i + 2] < BLANCO) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) return { tipo: 'no', motivo: 'la imagen está en blanco' }
  // Si el fondo no es blanco (foto), no se toca: el recorte no tendría sentido.
  const borde = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4].filter(i => d[i] < BLANCO || d[i + 1] < BLANCO || d[i + 2] < BLANCO).length
  if (borde >= 3) return { tipo: 'no', motivo: 'el fondo no es blanco (pasa antes por «fondos blancos»)' }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1
  const ocupaba = Math.max(bw / w, bh / h)
  // Ya cuadrada y con el margen bueno: no se toca.
  const margenX = x0 / w, margenY = y0 / h
  if (Math.abs(w - h) < 4 && Math.abs(Math.max(bw, bh) / w - (1 - 2 * MARGEN)) < .03 && Math.abs(margenX - (1 - bw / w) / 2) < .02 && Math.abs(margenY - (1 - bh / h) / 2) < .02) return { tipo: 'igual' }
  const out = document.createElement('canvas'); out.width = out.height = LADO
  const ox = out.getContext('2d')!
  ox.fillStyle = '#fff'; ox.fillRect(0, 0, LADO, LADO)
  const esc = (LADO * (1 - 2 * MARGEN)) / Math.max(bw, bh)
  const dw = bw * esc, dh = bh * esc
  ox.imageSmoothingQuality = 'high'
  ox.drawImage(cv, x0, y0, bw, bh, (LADO - dw) / 2, (LADO - dh) / 2, dw, dh)
  const blob: Blob | null = await new Promise(res => out.toBlob(res, 'image/jpeg', .92))
  if (!blob) return { tipo: 'no', motivo: 'no se pudo guardar' }
  return { tipo: 'cambia', blob, url: URL.createObjectURL(blob), ocupaba: Math.round(ocupaba * 100) }
}
