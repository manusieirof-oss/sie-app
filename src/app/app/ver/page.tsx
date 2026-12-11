'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PATRONES, calcularProgreso, kg } from '../calcProgreso'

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
        <div><small>Informe compartido por</small><h1>{d.nombre}</h1><small>Válido hasta el {fecha(d.caduca)}</small></div>
      </header>

      <section><h2>Molestias actuales</h2>
        {d.molestias?.length ? d.molestias.map((m: any, i: number) => <div key={i} className="fila"><b>{m.zona}{m.lado && m.lado !== 'bilateral' ? ` · ${m.lado}` : ''}</b>{m.eva != null && <small>{m.eva}/10</small>}</div>) : <p className="vacio">Ninguna.</p>}
      </section>
      <section><h2>Historial</h2>
        {!s.patologias?.length && !s.operaciones?.length && <p className="vacio">Nada registrado.</p>}
        {(s.patologias || []).map((p: any, i: number) => <div key={'p' + i} className="fila"><b>{p.nombre}{p.lado && p.lado !== 'bilateral' ? ` · ${p.lado}` : ''}</b>{p.estado && <small>{p.estado}</small>}</div>)}
        {(s.operaciones || []).map((o: any, i: number) => <div key={'o' + i} className="fila"><b>Operación: {o.nombre}</b>{o.fecha && <small>{fecha(o.fecha)}</small>}</div>)}
      </section>
      {s.mejorar?.length > 0 && <section><h2>Lo que está mejorando</h2>
        {s.mejorar.map((m: any, i: number) => <div key={i} className="fila"><b>{m.texto}{m.lado && m.lado !== 'bilateral' ? ` · ${m.lado}` : ''}</b><small>{m.test || 'Test'} · {fecha(m.fecha)}</small></div>)}
      </section>}
      {c && <>
        <section><h2>Entrenamiento · últimos 3 meses</h2>
          <p className="sub">{c.sesiones} días entrenados ({c.sesiones - c.enCasa} en el centro, {c.enCasa} en casa). Series por patrón:</p>
          {(() => { const max = Math.max(1, ...PATRONES.map(p => c.pat.cur[p.k] || 0)); return PATRONES.map(p => <div key={p.k} className="pb"><span>{p.t}</span><div className="b"><i style={{ width: `${(100 * (c.pat.cur[p.k] || 0)) / max}%` }}/></div><em>{c.pat.cur[p.k] || 0}</em></div>) })()}
        </section>
        <section><h2>Músculos</h2>{barras(c.mus)}</section>
        <section><h2>Articulaciones</h2>{barras(c.zon)}</section>
        {Object.values(c.fuerza).some(f => f.cur > 0) && <section><h2>Fuerza máxima estimada</h2>
          {Object.entries(c.fuerza).filter(([, f]) => f.cur > 0).sort((a, b) => b[1].cur - a[1].cur).slice(0, 10).map(([id, f]) =>
            <div key={id} className="fila"><b>{c.ej[id]?.n || 'Ejercicio'}</b><small>{kg(f.cur)}{f.prev > 0 ? ` (antes ${kg(f.prev)})` : ''}</small></div>)}
        </section>}
      </>}
      {d.tests?.length > 0 && <section><h2>Tests</h2>
        {d.tests.map((t: any, i: number) => (
          <div key={i} className="test"><b>{t.nombre}{t.lado && t.lado !== 'bilateral' ? ` · ${t.lado}` : ''}</b><small>{fecha(t.fecha)}</small>
            <ul>{(Array.isArray(t.items) ? t.items : []).filter((it: any) => (it?.valor ?? '') !== '' || it?.marcado).map((it: any, j: number) =>
              <li key={j}>{it.nombre}: <b>{(it.valor ?? '') !== '' ? `${it.valor}${it.unidad ? ' ' + it.unidad : ''}` : 'sí'}</b></li>)}</ul>
          </div>
        ))}
      </section>}
      <p className="pie">Datos registrados en {d.centro || 'el centro'}. Solo informativo.</p>
    </main>
  )
}
