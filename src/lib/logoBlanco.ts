'use client'
import { useEffect, useState } from 'react'

/**
 * EL LOGO EN BLANCO (Manu, 28 dic): en la app, sobre el fondo oscuro, el logo con su fondo
 * blanco se veía como un pegote. Aquí se le quita el fondo (lo casi blanco pasa a
 * transparente) y lo que queda se pinta de blanco, respetando los bordes suaves.
 * Si la imagen no se puede leer (CORS), se devuelve la original y no se rompe nada.
 */
const hechos: Record<string, string> = {}

export function logoEnBlanco(url: string): Promise<string> {
  if (hechos[url]) return Promise.resolve(hechos[url])
  return new Promise(res => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        // Un SVG pequeño se dibuja más grande para que no salga borroso.
        const esc = Math.max(1, Math.ceil(300 / Math.max(1, img.naturalHeight)))
        c.width = img.naturalWidth * esc; c.height = img.naturalHeight * esc
        const x = c.getContext('2d')!
        x.drawImage(img, 0, 0, c.width, c.height)
        const d = x.getImageData(0, 0, c.width, c.height), p = d.data
        for (let i = 0; i < p.length; i += 4) {
          // Cuánto "tinta" tiene el píxel: 0 = blanco puro (fondo), 1 = oscuro del todo.
          const claro = Math.min(p[i], p[i + 1], p[i + 2]) / 255
          const tinta = Math.max(0, Math.min(1, (1 - claro) / 0.75))
          p[i] = p[i + 1] = p[i + 2] = 255
          p[i + 3] = Math.round(p[i + 3] * tinta)
        }
        x.putImageData(d, 0, 0)
        hechos[url] = c.toDataURL('image/png')
        res(hechos[url])
      } catch { res(url) }
    }
    img.onerror = () => res(url)
    img.src = url
  })
}

export function useLogoBlanco(url: string | null | undefined) {
  const [v, setV] = useState<string>('')
  useEffect(() => { if (!url) { setV(''); return } let ok = true; logoEnBlanco(url).then(r => { if (ok) setV(r) }); return () => { ok = false } }, [url])
  return v
}
