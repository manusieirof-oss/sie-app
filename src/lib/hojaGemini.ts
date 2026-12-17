// HOJAS DE GEMINI: 9 ILUSTRACIONES EN UNA IMAGEN (cuadrícula 3×3).
//
// 1) textoTanda: el mensaje para Gemini con los 9 ejercicios (postura, material y la zona en
//    amarillo, sacados de la biblioteca).
// 2) cortarHoja: la imagen que devuelve se corta en 9; a cada una se le quita el nombre que
//    Gemini suele escribir debajo, se centra en un cuadrado blanco y el fondo queda blanco puro.
import { blanquear } from '@/lib/fondoBlanco'

/** Versión anterior (hasta la tanda 1), por si hay que volver: cambiar ESTILO_GEMINI por esta. */
export const ESTILO_GEMINI_ANTERIOR = `Hazme UNA sola imagen con una cuadrícula de FILAS filas y COLS columnas (N viñetas iguales, cuadradas), separadas por un margen blanco fino. En cada viñeta, un ejercicio distinto, con EXACTAMENTE el mismo estilo que las ilustraciones que ya me has hecho:

- Maniquí plano 2D, sin cara, no musculado, descalzo.
- Figura en verde azulado liso con contorno oscuro fino.
- La zona del cuerpo que trabaja, en amarillo suave.
- El material (mancuernas, gomas, banco, cajón, pared, fitball, barra…) en gris liso.
- Fondo blanco puro en todas las viñetas, sin suelo de color, sin sombras grandes.
- La figura centrada y ENTERA en cada viñeta (con los pies y las manos dentro), del mismo tamaño en todas.
- Muy importante: NO escribas ningún texto, nombre ni número en la imagen.
- Fíjate bien en la postura y en la zona amarilla que pido en cada uno: son lo más importante.

Orden de las viñetas (de izquierda a derecha y de arriba abajo):`

export const ESTILO_GEMINI = `Hazme UNA sola imagen con una cuadrícula de FILAS filas y COLS columnas (N viñetas iguales, cuadradas), separadas por un margen blanco fino. En cada viñeta, un ejercicio distinto, con el mismo estilo de dibujo que las ilustraciones que ya me has hecho, pero con un cuerpo más normal:

- Maniquí plano 2D, sin cara, descalzo.
- PROPORCIONES de adulto normal: la cabeza pequeña (más o menos 1/7 de la altura), nunca cabezona, también en los ejercicios de cuello.
- Cuerpo de complexión media y normal, nada musculado: sin abdominales ni pectorales marcados, sin músculos dibujados, con muy pocas líneas dentro del cuerpo. Solo destaca el músculo que trabaja, en amarillo.
- Figura en verde azulado liso con contorno oscuro fino.
- La zona del cuerpo que trabaja, en amarillo suave, como una mancha lisa (sin dibujar las fibras ni el contorno de cada músculo).
- SOLO ESTOS COLORES en toda la imagen: cuerpo verde azulado #5C9CA4, contorno fino #1E5C64, músculo que trabaja amarillo #C4A444, material gris #7C9494 y fondo blanco #FFFFFF. Ningún otro color: nada de rojo, naranja, azul ni degradados.
- El material (mancuernas, gomas, banco, cajón, pared, fitball, barra…) en gris liso.
- Fondo blanco puro en todas las viñetas, sin suelo de color, sin sombras grandes.
- La figura centrada y ENTERA en cada viñeta (con los pies y las manos dentro), del mismo tamaño en todas.
- Muy importante: NO escribas ningún texto, nombre ni número en la imagen. Sin flechas, sin marcos ni recuadros alrededor de cada viñeta y sin franjas grises entre ellas: todo el fondo blanco.
- Fíjate bien en la postura y en la zona amarilla que pido en cada uno: son lo más importante.
- Figura neutra, como un maniquí de dibujo: ni de hombre ni de mujer, sin pechos, sin caderas marcadas, sin ombligo ni pezones ni detalles del cuerpo. Silueta sencilla y lisa, igual que en las imágenes de referencia.
- MUY IMPORTANTE, la dirección de la fuerza: dibuja de dónde viene la resistencia y hacia dónde empuja o tira la persona. En máquinas, la almohadilla va en el lado contra el que se empuja: en ADUCCIÓN (cerrar las piernas o el brazo hacia el cuerpo) las almohadillas van por DENTRO de las rodillas y la pierna o el brazo se mueve hacia el centro del cuerpo; en ABDUCCIÓN (abrir) van por FUERA y se mueve hacia fuera. En poleas y gomas, el cable o la goma sale del anclaje y queda tenso en sentido CONTRARIO al movimiento, enganchado solo a la mano o al tobillo que trabaja. El anclaje (pared, espaldera, poste o polea) va SEPARADO de la persona, a un metro o más, y a la ALTURA de la mano o el tobillo que trabaja (salvo que se diga polea alta o baja), para que la goma o el cable se vea largo, recto y tenso. En las rotaciones de cadera, el anclaje va al lado de la persona, por fuera o por dentro según se pida, a la altura del tobillo.
- RODILLOS Y ALMOHADILLAS de las máquinas: dibújalos EXACTAMENTE donde dice cada ejercicio (por DELANTE o por DETRÁS del tobillo, ENCIMA de los muslos o de los hombros, en el pecho…). Es lo que más se equivoca: el rodillo empuja contra la parte del cuerpo que hace la fuerza.
- TAMAÑOS DEL MATERIAL: la «pelota de masaje» es PEQUEÑA y dura, del tamaño de una pelota de tenis (cabe en la mano), y va justo debajo del músculo que se masajea. El «roller» es un cilindro de espuma de unos 30 cm de largo. El «fitball» es la pelota grande. La «pelota» o «balón» entre rodillas o pies, mediana.
- MULTIPOWER = máquina Smith: la barra va sujeta entre DOS RAÍLES VERTICALES de metal, uno a cada lado, y solo sube y baja por ellos. Si el ejercicio dice multipower, dibuja siempre esos raíles con la barra.
- INCLINADO / DECLINADO: en un banco, es la inclinación del banco (declinado = la cabeza MÁS BAJA que la cadera; inclinado = la cabeza más alta). En poleas y gomas de pie NO hay banco: es la dirección de los brazos (declinado = de arriba abajo; inclinado = de abajo arriba).
- ROTACIONES DE CADERA con la rodilla doblada: la rotación EXTERNA gira el muslo hacia fuera y por eso el PIE va hacia DENTRO (hacia el otro pie); la rotación INTERNA lleva el PIE hacia FUERA. Dibuja el pie en esa dirección.
- «CADERAS Y RODILLAS A 90°» TUMBADO BOCA ARRIBA: los muslos en VERTICAL apuntando al techo, las espinillas en horizontal (paralelas al suelo) y los pies en el aire, SIN tocar el suelo. Sentado a 90°: muslos horizontales sobre el asiento y espinillas verticales.

Orden de las viñetas (de izquierda a derecha y de arriba abajo):`

const limpio = (t: string) => String(t || '').replace(/\s+/g, ' ').trim()
const corto = (t: string, n = 450) => { const x = limpio(t); return x.length > n ? x.slice(0, n).replace(/[,;.\s][^,;.\s]*$/, '') + '…' : x }

/** Una línea por ejercicio: nombre, cómo es (descripción), material y lo que va en amarillo. */
export function lineaEjercicio(n: number, e: any, nombreEt: (id: string) => string, catDe: (id: string) => string) {
  const et: string[] = Array.isArray(e.etiquetas) ? e.etiquetas : []
  const mat = et.filter(i => catDe(i) === 'material').map(nombreEt).filter(Boolean)
  const pos = et.filter(i => catDe(i) === 'posicion').map(nombreEt).filter(Boolean)
  const mus = Array.isArray(e.anatomia?.mus) ? e.anatomia.mus : []
  const princ = (mus.some((m: any) => m.p) ? mus.filter((m: any) => m.p) : mus).map((m: any) => nombreEt(m.u)).filter(Boolean)
  const amarillo = princ.length ? princ.join(', ') : et.filter(i => catDe(i) === 'musculo').map(nombreEt).filter(Boolean).slice(0, 3).join(', ')
  const partes = [
    `${n}. ${limpio(e.nombre)}`,
    e.descripcion ? corto(e.descripcion) : '',
    pos.length ? `Posición: ${pos.join(', ')}.` : '',
    mat.length ? `Material (en gris): ${mat.join(', ')}.` : 'Sin material.',
    amarillo ? `Amarillo: ${amarillo}.` : '',
  ].filter(Boolean)
  return partes.join(' ')
}

/** Filas y columnas de la hoja según cuántos ejercicios lleve (9 → 3×3, 6 → 2×3, 4 → 2×2…). */
export function rejilla(n: number): [number, number] {
  if (n <= 1) return [1, 1]; if (n <= 2) return [1, 2]; if (n <= 3) return [1, 3]; if (n <= 4) return [2, 2]; if (n <= 6) return [2, 3]; return [3, 3]
}
export function textoTanda(ejs: any[], nombreEt: (id: string) => string, catDe: (id: string) => string) {
  const [f, c] = rejilla(ejs.length)
  return ESTILO_GEMINI.replace('FILAS', String(f)).replace('COLS', String(c)).replace('N viñetas', `${ejs.length} viñetas`) + '\n' + ejs.map((e, i) => lineaEjercicio(i + 1, e, nombreEt, catDe)).join('\n')
}

/** Corta la hoja en 9 ilustraciones (JPEG 800×800, fondo blanco, sin el texto de debajo). */
export async function cortarHoja(archivo: Blob, filas = 3, cols = 3): Promise<Blob[]> {
  const bmp = await createImageBitmap(archivo)
  const W = bmp.width, H = bmp.height, cw = W / cols, ch = H / filas, inset = Math.round(Math.min(cw, ch) * 0.012)
  const salida: Blob[] = []
  for (let k = 0; k < filas * cols; k++) {
    const r = Math.floor(k / cols), c = k % cols
    const x0 = Math.round(c * cw) + inset, y0 = Math.round(r * ch) + inset, w = Math.round(cw) - 2 * inset, h = Math.round(ch) - 2 * inset
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    const cx = cv.getContext('2d', { willReadFrequently: true })!
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, x0, y0, w, h, 0, 0, w, h)
    const img = cx.getImageData(0, 0, w, h), d = img.data
    const oscuro = (i: number) => Math.min(d[i], d[i + 1], d[i + 2]) < 200
    // MARCOS: a veces Gemini dibuja un recuadro en cada viñeta. Líneas casi enteras (>80 %)
    // cerca del borde (15 % exterior) → se borran. Las mesas o barras del dibujo no llegan a tanto.
    const blanco = (x: number, y: number) => { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 }
    // También las bandas GRIS CLARO entre viñetas (<245): un marco o separador lleno, no solo una línea.
    const noBlanco = (i: number) => Math.min(d[i], d[i + 1], d[i + 2]) < 245
    for (let y = 0; y < h; y++) {
      if (y > h * 0.15 && y < h * 0.85) continue
      let n = 0; for (let x = 0; x < w; x++) if (noBlanco((y * w + x) * 4)) n++
      if (n > w * 0.8) for (let yy = Math.max(0, y - 3); yy <= Math.min(h - 1, y + 3); yy++) for (let x = 0; x < w; x++) blanco(x, yy)
    }
    for (let x = 0; x < w; x++) {
      if (x > w * 0.15 && x < w * 0.85) continue
      let n = 0; for (let y = 0; y < h; y++) if (noBlanco((y * w + x) * 4)) n++
      if (n > h * 0.8) for (let xx = Math.max(0, x - 3); xx <= Math.min(w - 1, x + 3); xx++) for (let y = 0; y < h; y++) blanco(xx, y)
    }
    // Filas con algo dibujado, agrupadas en bandas separadas por blanco.
    const lleno: boolean[] = []
    for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x += 2) if (oscuro((y * w + x) * 4)) n++; lleno.push(n > 1) }
    const bandas: [number, number][] = []
    for (let y = 0; y < h; y++) if (lleno[y]) { const a = y; while (y < h && lleno[y]) y++; bandas.push([a, y - 1]) }
    // EL NOMBRE DE DEBAJO: la última banda, baja y separada del dibujo → se borra.
    if (bandas.length > 1) {
      const [a, b] = bandas[bandas.length - 1], prev = bandas[bandas.length - 2]
      if (b - a < h * 0.12 && a > h * 0.55 && a - prev[1] > h * 0.012) for (let y = Math.max(0, a - 2); y <= Math.min(h - 1, b + 2); y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 }
    }
    // Lo dibujado, recortado y centrado en un cuadrado blanco con margen.
    let minX = w, minY = h, maxX = -1, maxY = -1
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (Math.min(d[i], d[i + 1], d[i + 2]) < 232) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y } }
    cx.putImageData(img, 0, 0)
    const L = 800, out = document.createElement('canvas'); out.width = out.height = L
    const ox = out.getContext('2d', { willReadFrequently: true })!
    ox.fillStyle = '#fff'; ox.fillRect(0, 0, L, L)
    if (maxX > minX && maxY > minY) {
      const bw = maxX - minX + 1, bh = maxY - minY + 1, esc = (L * 0.86) / Math.max(bw, bh)
      ox.drawImage(cv, minX, minY, bw, bh, (L - bw * esc) / 2, (L - bh * esc) / 2, bw * esc, bh * esc)
    }
    const im2 = ox.getImageData(0, 0, L, L); blanquear(im2.data, L, L); ox.putImageData(im2, 0, 0)
    const blob: Blob | null = await new Promise(res => out.toBlob(res, 'image/jpeg', .92))
    if (blob) salida.push(blob)
  }
  return salida
}
