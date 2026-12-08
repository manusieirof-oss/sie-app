'use client'
import { useEffect, useRef } from 'react'
import type { Visor } from '@/lib/anim3d/motor'
import { ZONAS_CUERPO } from '@/lib/zonasCuerpo'

// EL MUÑECO 3D PARA DECIR DÓNDE MOLESTA (el mismo de los ejercicios). Se gira arrastrando y
// se toca la zona: se enciende y se avisa con su zona (de lib/zonasCuerpo) y su lado.

/** DE LO TOCADO A UNA ZONA: el punto del muñeco se pasa a la figura plana de Salud
 *  (frente o espalda, lib/zonasCuerpo, en % del alto y el ancho) y se mira en qué zona cae;
 *  si no cae en ninguna, la más cercana. El lado, por el lado del cuerpo (en el centro, sin
 *  lado). Devuelve también las zonas de alrededor, por si quería otra. */
export function zonaDe(h: { hueso: string, musculo: string | null, x: number, y: number, z: number }): { zona: string, lado: 'izquierdo' | 'derecho' | null, cerca: string[] } {
  const espalda = h.z < -.5
  const py = Math.max(2, Math.min(99, (88 - h.y) / 88 * 100))
  // De frente, su derecha queda a la izquierda de la figura; de espaldas, al revés.
  const px = 50 + (espalda ? 1 : -1) * h.x * 1.9
  const vista = espalda ? 'espalda' : 'frente'
  const dist = (r: number[]) => { const cx = Math.max(r[0], Math.min(r[0] + r[2], px)), cy = Math.max(r[1], Math.min(r[1] + r[3], py)); return Math.hypot(px - cx, py - cy) }
  const orden = ZONAS_CUERPO.map(z => ({ id: z.id, d: Math.min(...((z as any)[vista] || []).map(dist), 999) }))
    .filter(z => z.d < 999).sort((a, b) => a.d - b.d)
  // Por encima del cuello (la cabeza) cuenta como cuello.
  const zona = py < 12 ? 'cuello' : orden[0]?.id || 'pecho'
  const centro = Math.abs(h.x) < 2.6 && ['cuello', 'pecho', 'espalda', 'abdomen', 'lumbar'].includes(zona)
  const lado = centro ? null : h.x > 0 ? 'derecho' : 'izquierdo'
  return { zona, lado, cerca: orden.filter(z => z.id !== zona).slice(0, 3).map(z => z.id) }
}
// Qué músculos del muñeco se encienden para cada zona.
const MUSCULOS: Record<string, string[]> = {
  cuello: ['trapecio'], hombro: ['deltoides'], pecho: ['pectoral'], espalda: ['dorsal', 'trapecio'], brazo: ['biceps', 'triceps'],
  antebrazo: ['h:antebrazoD', 'h:antebrazoI', 'h:manoD', 'h:manoI'], abdomen: ['core'], lumbar: ['erectores'], cadera: ['gluteo', 'aductores'], muslo: ['cuadriceps', 'isquios'],
  rodilla: ['cuadriceps'], pierna: ['gemelos'], pie: ['h:pieD', 'h:pieI'],
}
// De pie y quieto, con los brazos un poco separados para poder tocarlos.
const QUIETO = { dur: 4, musculos: [] as [string, string][], apoyo: { a: ['pieD', 'pieI'] }, cam: { alto: 8, dist: 250, y: 45 },
  claves: [{ t: 0, p: { brazoD: [0, 0, 10], brazoI: [0, 0, -10] } }, { t: 1, p: { brazoD: [0, 0, 10], brazoI: [0, 0, -10] } }] }

export default function Cuerpo3DElegir({ zona, onElegir, alto = 300 }: { zona: string | null, onElegir: (z: { zona: string, lado: 'izquierdo' | 'derecho' | null, cerca: string[] }) => void, alto?: number }) {
  const caja = useRef<HTMLDivElement>(null)
  const visor = useRef<Visor | null>(null)
  const cb = useRef(onElegir); cb.current = onElegir
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { crearVisor } = await import('@/lib/anim3d/motor')
      if (!vivo || !caja.current) return
      const v = await crearVisor(caja.current)
      if (!vivo) { v.destruir(); return }
      visor.current = v
      v.poner(QUIETO as any); v.vista('frente')
      v.elegir(h => cb.current(zonaDe(h)))
    })()
    return () => { vivo = false; visor.current?.destruir(); visor.current = null }
  }, [])
  useEffect(() => { visor.current?.resaltar(zona ? MUSCULOS[zona] || [] : null) }, [zona])
  return <div ref={caja} style={{ position: 'relative', width: '100%', height: alto, borderRadius: 18, overflow: 'hidden', background: 'radial-gradient(circle at 50% 40%,#fff,#EEF5F3 70%)', touchAction: 'none' }}>
    <span style={{ position: 'absolute', left: 10, bottom: 8, fontSize: 12, color: 'var(--gris)', pointerEvents: 'none' }}>Arrastra para girar · toca la zona</span>
  </div>
}
