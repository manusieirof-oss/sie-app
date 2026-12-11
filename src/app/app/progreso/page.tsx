'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { PATRONES, calcularProgreso, kg } from '../calcProgreso'

// TU PROGRESO: una gráfica cada vez, como un velo que se pasa (flechas o deslizando el
// dedo sobre la gráfica). Lo del centro y de casa, últimos 3 meses frente a los 3 anteriores.
// Datos: app_mi_progreso() (sql/app-27/28).
const VELOS = ['Patrones de movimiento', 'Fuerza máxima', 'Cómo entrenas', 'Músculos', 'Articulaciones']
const COLORES = ['#3F8F95', '#F2B33D', '#8FC5A6', '#A9B6D8', '#E0894A', '#C792C8', '#9A9C97']

export default function Progreso() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [error, setError] = useState(false)
  const [v, setV] = useState(0)
  useEffect(() => { rpc('app_mi_progreso').then(({ data, error }) => { if (error) setError(true); else setD(data || { registros: [], ejercicios: {} }) }) }, [])
  const c = useMemo(() => d ? calcularProgreso(d) : null, [d])
  const x0 = useRef<number | null>(null)
  const pasa = (k: number) => setV(i => (i + k + VELOS.length) % VELOS.length)

  const barras = (o: Record<string, number>) => {
    const xs = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 8), max = Math.max(1, ...xs.map(x => x[1]))
    return xs.length ? xs.map(([k, n]) => <div key={k} className="pb"><span>{k}</span><div className="b"><i style={{ width: `${(100 * n) / max}%` }}/></div><em>{n}</em></div>)
      : <p className="vacio">Aún no hay nada aquí.</p>
  }

  return (
    <>
      <main className="capp-col capp-con-nav capp-prog2">
        <header className="capp-hola"><small>Últimos 3 meses</small><h1>Tu progreso</h1></header>
        {error ? <div className="capp-vacio">Aún no está listo. Vuelve en un rato.</div>
          : !c ? <div className="capp-vacio">Un momento…</div> : <>
          <div className="res"><span><b>{c.sesiones}</b> días</span><span><b>{c.sesiones - c.enCasa}</b> en el centro</span><span><b>{c.enCasa}</b> en casa</span></div>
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
                return <div key={p.k} className="pb"><span>{p.t}</span><div className="b"><i style={{ width: `${(100 * n) / max}%`, background: poco ? '#E0894A' : undefined }}/></div>
                  <em className={poco ? 'dn' : typeof t === 'number' && t > 0 ? 'up' : ''}>{poco ? 'poco' : typeof t === 'number' ? (t > 0 ? `+${t}%` : t < 0 ? `${t}%` : '=') : t}</em></div>
              })}<p className="nota">Series de cada patrón. Naranja: lo que menos trabajas.</p></>
            })()}

            {v === 1 && (() => {
              const xs = Object.entries(c.fuerza).filter(([, f]) => f.cur > 0).sort((a, b) => b[1].cur - a[1].cur).slice(0, 8)
              if (!xs.length) return <p className="vacio">Cuando hagas ejercicios con peso, aquí verás tu fuerza.</p>
              return <>{xs.map(([id, f]) => {
                const dl = f.prev > 0 ? f.cur - f.prev : null
                return <div key={id} className="fm"><b>{c.ej[id]?.n || 'Ejercicio'}</b><strong>{kg(f.cur)}</strong>
                  <small className={dl && dl > 0 ? 'up' : dl && dl < 0 ? 'dn' : ''}>{dl == null ? 'nuevo' : Math.abs(dl) < .5 ? '=' : `${dl > 0 ? '+' : '−'}${kg(Math.abs(dl))}`}</small></div>
              })}<p className="nota">Lo que podrías levantar una vez, calculado con tus series.</p></>
            })()}

            {v === 2 && (() => {
              const xs = Object.entries(c.cap).sort((a, b) => b[1] - a[1]), tot = xs.reduce((s, x) => s + x[1], 0)
              if (!xs.length) return <p className="vacio">Aún no hay clases con tipo de trabajo.</p>
              return <><div className="pila">{xs.map(([k, n], i) => <i key={k} style={{ width: `${(100 * n) / tot}%`, background: COLORES[i % COLORES.length] }}/>)}</div>
                {xs.map(([k, n], i) => <div key={k} className="leyp"><i style={{ background: COLORES[i % COLORES.length] }}/>{k.charAt(0).toUpperCase() + k.slice(1)}<em>{Math.round((100 * n) / tot)}%</em></div>)}</>
            })()}

            {v === 3 && barras(c.mus)}
            {v === 4 && barras(c.zon)}
          </div>
        </>}
      </main>
      <Navegacion/>
    </>
  )
}
