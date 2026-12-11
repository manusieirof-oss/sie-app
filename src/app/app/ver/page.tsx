'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PATRONES, calcularProgreso } from '../calcProgreso'

// LO QUE VE SU SANITARIO (fisio, médico, otro entrenador) al abrir el enlace o el QR que le
// mandó el cliente. Sin entrar: el enlace lleva un código largo al azar que caduca a los 30
// días y el cliente puede quitar. Datos: compartido_ver() (sql/app-28).
const fecha = (f: string) => f ? new Date(String(f).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

export default function Ver() {
  const [d, setD] = useState<any>(undefined)
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('t') || ''
    supabase.rpc('compartido_ver', { tok: t }).then(({ data, error }) => setD(error ? null : data || null))
  }, [])
  const c = useMemo(() => d?.progreso ? calcularProgreso(d.progreso) : null, [d])
  if (d === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (!d) return <div className="capp-centro"><h1>Enlace no válido</h1><p>Ha caducado o la persona ha dejado de compartirlo. Pídele uno nuevo.</p></div>

  const barras = (o: Record<string, number>, max8 = 8) => {
    const xs = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, max8), max = Math.max(1, ...xs.map(x => x[1]))
    return xs.length ? xs.map(([k, n]) => <div key={k} className="pb"><span>{k}</span><div className="b"><i style={{ width: `${(100 * n) / max}%` }}/></div><em>{n}</em></div>) : <p className="vacio">Sin datos.</p>
  }
  const s = d.salud || {}
  return (
    <main className="capp-col capp-ver">
      <header className="cab">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {d.logo ? <img src={d.logo} alt={d.centro || ''}/> : <b>{d.centro}</b>}
        <div><small>Informe compartido por</small><h1>{d.nombre}</h1><small>Válido hasta el {fecha(d.caduca)}</small>{d.acepta_el && <small className="consent">Compartido con el consentimiento de {d.nombre} el {fecha(d.acepta_el)}</small>}</div>
      </header>

      {c && <section><h2>1 · Su entreno (últimos 3 meses)</h2>
        <p className="sub">{c.sesiones} días entrenados ({c.sesiones - c.enCasa} en el centro, {c.enCasa} en casa). Las barras son las series de cada cosa.</p>
        <h3>Patrones de movimiento</h3>
        {(() => { const max = Math.max(1, ...PATRONES.map(p => c.pat.cur[p.k] || 0)); return PATRONES.map(p => <div key={p.k} className="pb"><span>{p.t}</span><div className="b"><i style={{ width: `${(100 * (c.pat.cur[p.k] || 0)) / max}%` }}/></div><em>{c.pat.cur[p.k] || 0}</em></div>) })()}
        {Object.keys(c.cap).length > 0 && <><h3>Tipo de trabajo</h3>{barras(c.cap)}</>}
        <h3>Músculos</h3>{barras(c.mus)}
        <h3>Articulaciones</h3>{barras(c.zon)}
      </section>}
      {!(d.ocultas || []).includes('mejorar') && <section><h2>2 · Lo que tiene que mejorar</h2>
        <p className="sub">Lo valorado en el centro con sus tests.</p>
        {s.mejorar?.length ? s.mejorar.map((m: any, i: number) => <div key={i} className="fila"><b>{m.texto}{m.lado && m.lado !== 'bilateral' ? ` · ${m.lado}` : ''}</b><small>{m.test || 'Test'} · {fecha(m.fecha)}</small></div>) : <p className="vacio">Nada pendiente.</p>}
      </section>}
      {!(d.ocultas || []).includes('historial') && <section><h2>3 · Historial</h2>
        {(() => {
          const G: [string, string][] = [['patologias', 'Patologías'], ['operaciones', 'Operaciones'], ['medicacion', 'Medicación'], ['alergias', 'Alergias'], ['intolerancias', 'Intolerancias']]
          const hay = G.some(([k]) => (s[k] || []).length) || (d.molestias || []).length
          if (!hay) return <p className="vacio">Nada registrado.</p>
          return <>{G.filter(([k]) => (s[k] || []).length).map(([k, t]) => <div key={k}><h3>{t}</h3>
            {s[k].map((x: any, i: number) => <div key={i} className="fila"><b>{x.nombre}{x.lado && x.lado !== 'bilateral' ? ` · ${x.lado}` : ''}{x.nota ? <span className="nota"> — {x.nota}</span> : null}</b>
              <small>{[x.estado, x.frecuencia, x.fecha ? fecha(x.fecha) : ''].filter(Boolean).join(' · ')}</small></div>)}</div>)}
            {(d.molestias || []).length > 0 && <><h3>Molestias actuales</h3>{d.molestias.map((m: any, i: number) => <div key={i} className="fila"><b>{m.zona}{m.lado && m.lado !== 'bilateral' ? ` · ${m.lado}` : ''}</b>{m.eva != null && <small>{m.eva}/10</small>}</div>)}</>}
          </>
        })()}
      </section>}
      {/* PARA EL PROFESIONAL: qué es esta app y cómo usarla él también. */}
      <section className="promo">
        <h2>¿Te interesa esta app?</h2>
        <p className="sub">Con ella {d.centro || 'el centro'} sigue el entreno de cada persona. Tú también puedes usarla con tus pacientes:</p>
        <div className="planes">
          <div><b>Gratis</b><p>Anota el tratamiento y los ejercicios que recomiendas: le saldrán a tu paciente en su app, con tus indicaciones y tu nombre.</p></div>
          <div><b>Premium</b><p>Prepara tú las sesiones con todo detalle y haz el seguimiento: sabrás si hizo los ejercicios.</p></div>
          <div><b>Pack negocio</b><p>Todo lo anterior y la gestión de tu centro: agenda, reserva de sesiones, valoraciones y aviso de faltas.</p></div>
        </div>
        <div className="contacto">
          {d.instagram && <a href={`https://instagram.com/${String(d.instagram).replace(/^@/, '')}`} target="_blank" rel="noreferrer">Instagram</a>}
          {d.web && <a href={d.web} target="_blank" rel="noreferrer">Web</a>}
          {(d.whatsapp || d.email) && <a className="si" href={d.whatsapp ? `https://wa.me/${String(d.whatsapp).replace(/[^0-9]/g, '')}?text=${encodeURIComponent('Hola, soy profesional y me interesa vuestra app')}` : `mailto:${d.email}?subject=${encodeURIComponent('Me interesa vuestra app')}`} target="_blank" rel="noreferrer">Contáctanos</a>}
        </div>
      </section>
      <p className="pie">Datos registrados en {d.centro || 'el centro'}. Solo informativo.</p>
    </main>
  )
}
