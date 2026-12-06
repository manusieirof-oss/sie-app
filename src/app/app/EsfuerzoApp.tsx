'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/**
 * ¿CUÁNTO TE COSTÓ? Tras su clase (hasta 3 días después), el cliente dice de 0 a 10
 * cuánto le costó. Es suyo, no de los ejercicios: el centro lo ve en el taller y en su
 * ficha. (Idea futura: que ir respondiendo dé recompensas.)
 */
const dia = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long' })
export default function EsfuerzoApp() {
  const [c, setC] = useState<null | { fecha: string, esfuerzo: number | null }>(null)
  const [hecho, setHecho] = useState(false)
  useEffect(() => { supabase.rpc('app_mi_esfuerzo').then(({ data, error }) => { if (!error && data) setC(data as any) }) }, [])
  if (!c || (c.esfuerzo != null && !hecho)) return null
  if (hecho) return <section className="capp-sec"><div className="capp-vacio">Gracias. Se lo diremos a tu entrenador.</div></section>
  const poner = async (n: number) => { const { data } = await supabase.rpc('app_poner_esfuerzo', { valor: n }); if (data) setHecho(true) }
  return (
    <section className="capp-sec" aria-label="Cuánto te costó tu última clase">
      <h3>¿Cuánto te costó la clase del {dia(c.fecha)}?</h3>
      <p style={{ margin: '0 0 8px', fontSize: 13, opacity: .75 }}>0 nada · 10 lo máximo que puedes</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(11, 1fr)', gap: 4 }}>
        {Array.from({ length: 11 }, (_, n) => <button key={n} type="button" onClick={() => poner(n)}
          style={{ aspectRatio: '1', borderRadius: 10, border: '1px solid rgba(0,0,0,.12)', background: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
            color: n >= 8 ? '#C25B5B' : n >= 5 ? '#B8862F' : '#3E7179' }}>{n}</button>)}
      </div>
    </section>
  )
}
