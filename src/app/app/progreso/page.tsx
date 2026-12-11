'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { PATRONES, SEMANAS, calcularProgreso } from '../calcProgreso'

// TU PROGRESO: una gráfica cada vez, como un velo que se pasa (flechas o deslizando sobre
// ella). En músculos y articulaciones: series o porcentaje, y al tocar uno, sus últimas
// 12 semanas. La fuerza de cada ejercicio va en su cromo (álbum). Datos: app_mi_progreso().
const VELOS = ['Patrones de movimiento', 'Cómo entrenas', 'Músculos', 'Articulaciones']
const COLORES = ['#3F8F95', '#F2B33D', '#8FC5A6', '#A9B6D8', '#E0894A', '#C792C8', '#9A9C97']

/** Barras de músculos o articulaciones: series o %, y al tocar una, su gráfica semanal. */
function Lista({ o, sem }: { o: Record<string, number>, sem: Record<string, number[]> }) {
  const [pct, setPct] = useState(false)
  const [abierta, setAbierta] = useState<string | null>(null)
  const xs = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10), max = Math.max(1, ...xs.map(x => x[1])), tot = Object.values(o).reduce((s, n) => s + n, 0)
  if (!xs.length) return <p className="vacio">Aún no hay nada aquí.</p>
  return <>
    <div className="modo"><button type="button" className={!pct ? 'on' : ''} onClick={() => setPct(false)}>Series</button><button type="button" className={pct ? 'on' : ''} onClick={() => setPct(true)}>% de tu entreno</button></div>
    {xs.map(([k, n]) => {
      const s = sem[k] || Array(SEMANAS).fill(0), smax = Math.max(1, ...s)
      return <div key={k} className={'pbx' + (abierta === k ? ' abierta' : '')}>
        <button type="button" className="pb" onClick={() => setAbierta(abierta === k ? null : k)}>
          <span>{k}</span><div className="b"><i style={{ width: `${(100 * n) / max}%` }}/></div><em>{pct ? `${Math.round((100 * n) / tot)}%` : n}</em></button>
        {abierta === k && <div className="semanas">
          <div className="cols">{s.map((v, i) => <i key={i} style={{ height: `${Math.max(3, (100 * v) / smax)}%` }} title={`${v} series`}/>)}</div>
          <small>Series por semana · últimas 12 semanas (la de la derecha es esta)</small>
        </div>}
      </div>
    })}
    <p className="nota">Toca uno para ver cómo lo has trabajado semana a semana.</p>
  </>
}

export default function Progreso() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [error, setError] = useState(false)
  const [v, setV] = useState(0)
  useEffect(() => { rpc('app_mi_progreso').then(({ data, error }) => { if (error) setError(true); else setD(data || { registros: [], ejercicios: {} }) }) }, [])
  const c = useMemo(() => d ? calcularProgreso(d) : null, [d])
  const x0 = useRef<number | null>(null)
  const pasa = (k: number) => setV(i => (i + k + VELOS.length) % VELOS.length)

  return (
    <>
      <main className="capp-col capp-con-nav capp-prog2">
        {error ? <div className="capp-vacio">Aún no está listo. Vuelve en un rato.</div>
          : !c ? <div className="capp-vacio">Un momento…</div> : <>
          <div className="res"><span><b>{c.sesiones}</b> días</span><span><b>{c.sesiones - c.enCasa}</b> en el centro</span><span><b>{c.enCasa}</b> en casa</span><span className="per">últimos 3 meses</span></div>
          <div className="velo" data-sin-deslizar
            onTouchStart={e => { x0.current = e.touches[0].clientX }}
            onTouchEnd={e => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(dx) > 50) pasa(dx < 0 ? 1 : -1) }}>
            <div className="cab">
              <button type="button" onClick={() => pasa(-1)} aria-label="Anterior">‹</button>
              <h3>{VELOS[v]}</h3>
              <button type="button" onClick={() => pasa(1)} aria-label="Siguiente">›</button>
            </div>
            <div className="puntos">{VELOS.map((_, i) => <i key={i} className={i === v ? 'on' : ''}/>)}</div>

            {v === 0 && (() => {
              const max = Math.max(1, ...PATRONES.map(p => c.pat.cur[p.k] || 0)), tot = PATRONES.reduce((s, p) => s + (c.pat.cur[p.k] || 0), 0)
              return <>{PATRONES.map(p => {
                const n = c.pat.cur[p.k] || 0, a = c.pat.prev[p.k] || 0, poco = tot > 0 && n / tot < .12
                const t = !n ? '' : !a ? 'nuevo' : Math.round((100 * (n - a)) / a)
                return <div key={p.k} className="patron">
                  <div className="tt"><b>{p.t}</b><em className={poco ? 'dn' : typeof t === 'number' && t > 0 ? 'up' : ''}>{n} series{poco ? ' · poco' : typeof t === 'number' ? (t > 0 ? ` · +${t}%` : t < 0 ? ` · ${t}%` : '') : t ? ` · ${t}` : ''}</em></div>
                  <div className="b"><i style={{ width: `${(100 * n) / max}%`, background: poco ? '#E0894A' : undefined }}/></div>
                  <small>{p.c}</small>
                </div>
              })}<p className="nota">El % compara con los 3 meses anteriores. En naranja, lo que menos trabajas.</p></>
            })()}

            {v === 1 && (() => {
              const xs = Object.entries(c.cap).sort((a, b) => b[1] - a[1]), tot = xs.reduce((s, x) => s + x[1], 0)
              if (!xs.length) return <p className="vacio">Aún no hay clases con tipo de trabajo.</p>
              return <><div className="pila">{xs.map(([k, n], i) => <i key={k} style={{ width: `${(100 * n) / tot}%`, background: COLORES[i % COLORES.length] }}/>)}</div>
                {xs.map(([k, n], i) => <div key={k} className="leyp"><i style={{ background: COLORES[i % COLORES.length] }}/>{k.charAt(0).toUpperCase() + k.slice(1)}<em>{Math.round((100 * n) / tot)}%</em></div>)}</>
            })()}

            {v === 2 && <Lista o={c.mus} sem={c.musSem}/>}
            {v === 3 && <Lista o={c.zon} sem={c.zonSem}/>}
          </div>
        </>}
      </main>
      <Navegacion/>
    </>
  )
}
