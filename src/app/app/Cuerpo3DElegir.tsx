'use client'
import { useEffect, useRef } from 'react'
import type { Visor } from '@/lib/anim3d/motor'

// EL MUÑECO 3D PARA DECIR DÓNDE MOLESTA (el mismo de los ejercicios). Se gira arrastrando y
// se toca la zona: se enciende y se avisa con su zona (de lib/zonasCuerpo) y su lado.

/** De lo tocado en el muñeco (hueso, músculo y altura) a una zona del cuerpo y su lado. */
export function zonaDe(h: { hueso: string, musculo: string | null, y: number }): { zona: string, lado: 'izquierdo' | 'derecho' | null } {
  const base = h.hueso.replace(/[DI]$/, ''), m = h.musculo
  const lado = /D$/.test(h.hueso) ? 'derecho' : /I$/.test(h.hueso) ? 'izquierdo' : null
  let zona = 'pecho'
  if (base === 'cabeza' || base === 'cuello') zona = 'cuello'
  else if (base === 'pecho') zona = m === 'deltoides' ? 'hombro' : m === 'pectoral' ? 'pecho' : m === 'core' ? 'abdomen' : m === 'erectores' ? (h.y < 56 ? 'lumbar' : 'espalda') : m === 'dorsal' || m === 'trapecio' ? 'espalda' : 'pecho'
  else if (base === 'lumbar') zona = m === 'erectores' || m === 'dorsal' ? 'lumbar' : m === 'gluteo' ? 'cadera' : 'abdomen'
  else if (base === 'cadera') zona = m === 'cuadriceps' || m === 'isquios' ? 'muslo' : 'cadera'
  else if (base === 'brazo') zona = m === 'deltoides' || h.y > 64 ? 'hombro' : 'brazo'
  else if (base === 'antebrazo' || base === 'mano') zona = 'antebrazo'
  else if (base === 'muslo') zona = m === 'gluteo' ? 'cadera' : h.y < 26 ? 'rodilla' : 'muslo'
  else if (base === 'pierna') zona = h.y > 16 ? 'rodilla' : 'pierna'
  else if (base === 'pie') zona = 'pie'
  return { zona, lado }
}
// Qué músculos del muñeco se encienden para cada zona.
const MUSCULOS: Record<string, string[]> = {
  cuello: ['trapecio'], hombro: ['deltoides'], pecho: ['pectoral'], espalda: ['dorsal', 'trapecio'], brazo: ['biceps', 'triceps'],
  antebrazo: [], abdomen: ['core'], lumbar: ['erectores'], cadera: ['gluteo', 'aductores'], muslo: ['cuadriceps', 'isquios'],
  rodilla: ['cuadriceps'], pierna: ['gemelos'], pie: [],
}
// De pie y quieto, con los brazos un poco separados para poder tocarlos.
const QUIETO = { dur: 4, musculos: [] as [string, string][], apoyo: { a: ['pieD', 'pieI'] }, cam: { alto: 8, dist: 250, y: 45 },
  claves: [{ t: 0, p: { brazoD: [0, 0, 10], brazoI: [0, 0, -10] } }, { t: 1, p: { brazoD: [0, 0, 10], brazoI: [0, 0, -10] } }] }

export default function Cuerpo3DElegir({ zona, onElegir, alto = 300 }: { zona: string | null, onElegir: (z: { zona: string, lado: 'izquierdo' | 'derecho' | null }) => void, alto?: number }) {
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
