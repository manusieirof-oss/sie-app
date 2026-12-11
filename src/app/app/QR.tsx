'use client'
import qrcode from '@/lib/qrcode-generator'

// UN QR en SVG, hecho en el propio móvil (el enlace no sale a ningún servicio de fuera).
export default function QR({ texto, tam = 200 }: { texto: string, tam?: number }) {
  const q = qrcode(0, 'M'); q.addData(texto); q.make()
  const n: number = q.getModuleCount(), m = 2, d: string[] = []
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d.push(`M${x + m} ${y + m}h1v1h-1z`)
  return <svg width={tam} height={tam} viewBox={`0 0 ${n + 2 * m} ${n + 2 * m}`} role="img" aria-label="Código QR" shapeRendering="crispEdges">
    <rect width="100%" height="100%" fill="#fff"/><path d={d.join('')} fill="#1F4A50"/></svg>
}
