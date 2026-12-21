'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { useActivas, tiene } from './activas'
import { dondeEstoy, premio, enClases, type DatosCircuito } from './circuito'
import IconoPremio from './IconoPremio'
import Ico from './Ico'

/**
 * ¿CUÁNTO TE COSTÓ? Tras su clase (hasta 3 días después), el cliente dice de 0 a 10
 * cuánto le costó. Es suyo, no de los ejercicios: el centro lo ve en el taller y en su
 * ficha. (Idea futura: que ir respondiendo dé recompensas.)
 */
const dia = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long' })
export default function EsfuerzoApp() {
  const [c, setC] = useState<null | { fecha: string, esfuerzo: number | null }>(null)
  const [hecho, setHecho] = useState(false)
  const [circ, setCirc] = useState<DatosCircuito | null>(null)
  const activas = useActivas()
  useEffect(() => { supabase.rpc('app_mi_esfuerzo').then(({ data, error }) => { if (!error && data) setC(data as any) }) }, [])
  if (!c || (c.esfuerzo != null && !hecho)) return null
  if (hecho && circ?.ultima) return <AvisoPuntos c={circ}/>
  if (hecho) return <section className="capp-sec"><div className="capp-vacio">Gracias. Se lo diremos a tu entrenador.</div></section>
  const poner = async (n: number) => {
    const { data } = await supabase.rpc('app_poner_esfuerzo', { valor: n })
    if (!data) return
    // Con el circuito: lo que ha sumado con esta clase y lo que le falta para el regalo.
    if (tiene(activas, 'circuito')) { const { data: c } = await supabase.rpc('app_circuito'); if (c) setCirc(c as DatosCircuito) }
    setHecho(true)
  }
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

/** AL ACABAR LA CLASE: los puntos que ha sumado y lo que le falta para el siguiente regalo. */
function AvisoPuntos({ c }: { c: DatosCircuito }) {
  const u = c.ultima!, suma = u.clase + u.esfuerzo + u.racha + u.cuatro
  // Con la energía que tiene por gastar, ¿a qué regalo llega?
  const llega = c.puntos + (c.energia || 0)
  const w = dondeEstoy(llega), sp = w.sigPremio
  const pct = sp ? Math.min(100, Math.round(100 * llega / sp.pts)) : 100
  const partes = [['🏋️ Clase', u.clase], ['💬 Esfuerzo', u.esfuerzo], ['🔥 Racha', u.racha], ['🔥🔥 4 semanas', u.cuatro]].filter(p => p[1])
  return (
    <section className="capp-sec" aria-label="Puntos de tu clase">
      <div className="capp-circ-aviso">
        <div style={{ fontSize: 14, color: 'var(--gris)' }}>¡Bien hecho! Has sumado</div>
        <div className="g">+{suma}</div>
        <div style={{ fontSize: 13, color: 'var(--gris)' }}>{partes.map(p => `${p[0]} +${p[1]}`).join(' · ')}</div>
        {sp && <><div className="bar"><span style={{ width: pct + '%' }}/></div>
          <div style={{ fontSize: 15 }}><b>Te {enClases(sp.pts - llega) === 1 ? 'falta 1 clase' : `faltan ${enClases(sp.pts - llega)} clases`}</b> para <IconoPremio id={sp.premio}/> {premio(sp.premio)?.nombre.toLowerCase()}</div></>}
        {c.racha > 0 ? <div style={{ fontSize: 13, color: '#C0601A', marginTop: 8 }}><Ico n="i_racha"/> Llevas {c.racha} {c.racha === 1 ? 'semana' : 'semanas'} seguidas. La semana que viene: +20</div> : null}
        <Link className="capp-boton" href="/app/circuito" style={{ display: 'block', textDecoration: 'none', marginTop: 14 }}>{c.energia ? `⚡ Usar tu energía (${c.energia})` : 'Ver mi circuito'}</Link>
      </div>
    </section>
  )
}
