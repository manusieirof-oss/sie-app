'use client'
import { useState } from 'react'
import dynamic from 'next/dynamic'
import type { AnimEjercicio } from '@/lib/anim3d/tipos'

const Animacion3D = dynamic(() => import('@/components/Animacion3D'), { ssr: false })

/**
 * LA ANIMACIÓN COMO SE PRESCRIBE (prueba en el torno). Debajo del muñeco, el lado, la
 * ejecución y el agarre; al cambiarlos, el muñeco lo hace así (lib/anim3d/adaptar). Parte
 * de lo que el ejercicio tiene por defecto. Es lo mismo que verá la persona en su app y
 * el taller cuando la animación salga allí con lo prescrito en su sesión.
 */
const LADOS = ['Bilateral', 'Unilateral', 'Alterno']
const EJECUCIONES = ['Concéntrico', 'Excéntrico', 'Isométrico', 'Explosivo']
export default function AnimacionPrescrita({ anim, alto = 300, base, agarres = [] }: {
  anim: AnimEjercicio, alto?: number, base?: { lado?: string, regimen?: string }, agarres?: string[]
}) {
  const [lado, setLado] = useState(base?.lado || 'Bilateral')
  const [regimen, setRegimen] = useState(base?.regimen || 'Concéntrico')
  const [agarre, setAgarre] = useState<string>('')
  const chip = (on: boolean): React.CSSProperties => ({ fontFamily: 'inherit', fontSize: 11.5, padding: '3px 9px', borderRadius: 99, border: 0, cursor: 'pointer', background: on ? 'var(--gd)' : '#EDEBE6', color: on ? '#fff' : 'var(--gr)' })
  const fila = (t: string, ops: string[], v: string, set: (x: string) => void) => (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', marginTop: 5 }}>
      <span style={{ fontSize: 11, color: 'var(--grl)', width: 62 }}>{t}</span>
      {ops.map(o => <button key={o} type="button" style={chip(v === o)} onClick={() => set(v === o && t === 'Agarre' ? '' : o)}>{o}</button>)}
    </div>)
  return (
    <div>
      <Animacion3D anim={anim} alto={alto} limpio prescripcion={{ lado, regimen, agarre }} />
      {fila('Lado', LADOS, lado, setLado)}
      {fila('Ejecución', EJECUCIONES, regimen, setRegimen)}
      {agarres.length > 0 && fila('Agarre', agarres, agarre, setAgarre)}
    </div>
  )
}
