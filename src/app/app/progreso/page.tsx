'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { PATRONES, SEMANAS, calcularProgreso } from '../calcProgreso'
import Link from 'next/link'
import Figura from '../Figura'
import { zonaDe } from '../autoTests'

// TU PROGRESO: una gráfica cada vez, como un velo que se pasa (flechas o deslizando sobre
// ella). En músculos y articulaciones: series o porcentaje, y al tocar uno, sus últimas
// 12 semanas. La fuerza de cada ejercicio va en su cromo (álbum). Datos: app_mi_progreso().
const VELOS = ['Patrones de movimiento', 'Movilidad', 'Cómo entrenas', 'Músculos', 'Articulaciones']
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

            {v === 1 && <Movilidad/>}
            {v === 2 && (() => {
              const xs = Object.entries(c.cap).sort((a, b) => b[1] - a[1]), tot = xs.reduce((s, x) => s + x[1], 0)
              if (!xs.length) return <p className="vacio">Aún no hay clases con tipo de trabajo.</p>
              return <><div className="pila">{xs.map(([k, n], i) => <i key={k} style={{ width: `${(100 * n) / tot}%`, background: COLORES[i % COLORES.length] }}/>)}</div>
                {xs.map(([k, n], i) => <div key={k} className="leyp"><i style={{ background: COLORES[i % COLORES.length] }}/>{k.charAt(0).toUpperCase() + k.slice(1)}<em>{Math.round((100 * n) / tot)}%</em></div>)}</>
            })()}

            {v === 3 && <Lista o={c.mus} sem={c.musSem}/>}
            {v === 4 && <Lista o={c.zon} sem={c.zonSem}/>}
          </div>
        </>}
      </main>
      <Navegacion/>
    </>
  )
}

/* MOVILIDAD: lo último de cada movimiento (lo medido en el centro y lo que te has medido tú),
   con el muñeco: derecho en verde, izquierdo en dorado y la zona hasta lo normal sombreada. */
function Movilidad() {
  const [d, setD] = useState<any[] | null>(() => guardado('app_mi_movilidad') ?? null)
  useEffect(() => { rpc('app_mi_movilidad').then(({ data, error }) => { if (!error) setD((data as any[]) || []) }) }, [])
  if (!d) return <p className="vacio">Un momento…</p>
  // Por test e ítem: lo último de cada lado y lo de antes (para ver si mejora).
  const g: Record<string, { test: string, item: string, ref: number | null, der: number[], izq: number[], uno: number[], f: string, cli: boolean }> = {}
  for (const r of Array.isArray(d) ? d : []) for (const it of r.items || []) {
    const v = parseFloat(String(it.valor).replace(',', '.')); if (!isFinite(v)) continue
    if (it.unidad && !/°|grad/i.test(String(it.unidad))) continue
    const nom = String(it.nombre || 'Movimiento'), k = r.test + '|' + nom, x = g[k] || (g[k] = { test: r.test, item: nom, ref: null, der: [], izq: [], uno: [], f: r.fecha, cli: false })
    const u = parseFloat(String(it.umbral ?? '').replace(',', '.')); if (isFinite(u)) x.ref = u
    ;(r.lado === 'derecho' ? x.der : r.lado === 'izquierdo' ? x.izq : x.uno).push(v); x.f = r.fecha; x.cli = r.origen === 'cliente'
  }
  const xs = Object.values(g)
  if (!xs.length) return <><p className="vacio">Aún no hay medidas de movilidad.</p><Link href="/app/autovalorar" className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 8 }}>Autovalórate con la cámara</Link></>
  const ult = (a: number[]) => a.length ? a[a.length - 1] : null
  const dif = (a: number[]) => a.length > 1 ? Math.round(a[a.length - 1] - a[a.length - 2]) : null
  return <>
    {xs.map(x => {
      const zona = zonaDe(x.test)?.zona || 'Hombro', der = ult(x.der) ?? ult(x.uno), izq = ult(x.izq)
      const dd = dif(x.der.length ? x.der : x.uno), di = dif(x.izq)
      return <div key={x.test + x.item} className="movi">
        <div className="fig"><Figura zona={zona} mov={x.item} der={der} izq={izq} norma={x.ref}/></div>
        <div className="txt">
          <small>{zona}</small><b>{x.item.split('·')[0].trim()}</b>
          {der != null && <p><i className="c-der"/>{x.der.length ? 'Der.' : 'Valor'} <strong>{Math.round(der)}°</strong>{dd ? <em className={dd > 0 ? 'up' : 'dn'}> {dd > 0 ? '+' : ''}{dd}°</em> : null}</p>}
          {izq != null && <p><i className="c-izq"/>Izq. <strong>{Math.round(izq)}°</strong>{di ? <em className={di > 0 ? 'up' : 'dn'}> {di > 0 ? '+' : ''}{di}°</em> : null}</p>}
          {x.ref != null && <p className="ref">Normal: {x.ref}°</p>}
          <p className="ref">{new Date(x.f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}{x.cli ? ' · medido por ti' : ' · en el centro'}</p>
        </div>
      </div>
    })}
    <Link href="/app/autovalorar" className="capp-ver-todo">Medirme ahora con la cámara</Link>
  </>
}
