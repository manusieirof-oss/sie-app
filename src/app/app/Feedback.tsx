'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'

// LO QUE DICE AL ENTRENAR POR SU CUENTA (sql/app-39): en cada ejercicio, si quiere,
// cuántas repes le quedaban (RIR); y al terminar, cuánto le ha costado de 0 a 10.
// Lo ve su entrenador en Novedades, dentro del entreno.

/** Repes en la recámara: 0, 1, 2, 3, 4 o 5+ (opcional; se quita tocando otra vez). */
export function RirElegir({ valor, onCambio, max = 5 }: { valor?: number | null, onCambio: (v: number | null) => void, max?: number }) {
  return <div className="capp-rir">
    <small>¿Cuántas repes te quedaban?</small>
    <div>{Array.from({ length: max + 1 }, (_, n) => n).map(n => <button key={n} type="button" className={valor === n ? 'on' : ''} onClick={() => onCambio(valor === n ? null : n)}>{n === max ? `${max}+` : n}</button>)}</div>
  </div>
}

/** ¿Cuánto te ha costado? 0-10, tras «Sesión hecha». */
export function EsfuerzoElegir({ entrenoId }: { entrenoId: string | null }) {
  const [v, setV] = useState<number | null>(null)
  const [ok, setOk] = useState(false)
  if (!entrenoId) return null
  async function poner(n: number) {
    setV(n)
    const { data } = await supabase.rpc('app_entreno_feedback', { eid: entrenoId, esf: n, rirs: null })
    setOk(!!data)
  }
  return <div className="capp-esf-tras">
    <b>¿Cuánto te ha costado?</b>
    <small>0 nada · 10 lo máximo</small>
    <div>{Array.from({ length: 11 }, (_, n) => <button key={n} type="button" className={v === n ? 'on' : ''} onClick={() => poner(n)}>{n}</button>)}</div>
    {ok && <p>✓ Apuntado.</p>}
  </div>
}
