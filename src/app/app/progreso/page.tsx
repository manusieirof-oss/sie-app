'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { PATRONES, SEMANAS, calcularProgreso } from '../calcProgreso'
import Link from 'next/link'
import Figura from '../Figura'
import { zonaDe, ZONAS_CAMARA } from '../autoTests'
import Ico from '../Ico'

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
            onTouchStart={e => { x0.current = (e.target as HTMLElement).closest?.('.movs') ? null : e.touches[0].clientX }}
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

/* MOVILIDAD: una tarjeta por zona (Hombro, Cadera…). Dentro se elige el movimiento y se ve
   el muñeco con lo último y la GRÁFICA de todas las veces que se ha medido: derecho en
   verde, izquierdo en dorado discontinuo y la franja de lo normal. Punto relleno = en el
   centro; punto hueco = medido por el cliente. Datos: app_mi_movilidad() (sql/app-33). */
type Punto = { f: string, v: number, cli: boolean }
type Mov = { item: string, ref: number | null, der: Punto[], izq: Punto[], uno: Punto[] }
const dmy = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')

function Movilidad() {
  const [d, setD] = useState<any[] | null>(() => guardado('app_mi_movilidad') ?? null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [elegido, setElegido] = useState<Record<string, string>>({})
  useEffect(() => { rpc('app_mi_movilidad').then(({ data, error }) => { if (!error) setD((data as any[]) || []) }) }, [])
  if (!d) return <p className="vacio">Un momento…</p>

  // Zona → movimiento → puntos por lado (ya vienen ordenados por fecha).
  const zonas: Record<string, { ico: string, movs: Record<string, Mov> }> = {}
  for (const r of Array.isArray(d) ? d : []) {
    const z = zonaDe(r.test); if (!z) continue
    for (const it of r.items || []) {
      const v = parseFloat(String(it.valor).replace(',', '.')); if (!isFinite(v)) continue
      if (it.unidad && !/°|grad/i.test(String(it.unidad))) continue
      const nom = String(it.nombre || 'Movimiento').split('·')[0].trim()
      const zz = zonas[z.zona] || (zonas[z.zona] = { ico: z.ico, movs: {} })
      const m = zz.movs[nom] || (zz.movs[nom] = { item: nom, ref: null, der: [], izq: [], uno: [] })
      const u = parseFloat(String(it.umbral ?? '').replace(',', '.')); if (isFinite(u)) m.ref = u
      const p = { f: r.fecha, v, cli: r.origen === 'cliente' }
      ;(r.lado === 'derecho' ? m.der : r.lado === 'izquierdo' ? m.izq : m.uno).push(p)
    }
  }
  const orden = ZONAS_CAMARA.map(z => z.zona).filter(z => zonas[z])
  if (!orden.length) return <><p className="vacio">Aún no hay medidas de movilidad.</p><Link href="/app/autovalorar" className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 8 }}>Autovalórate con la cámara</Link></>
  const abiertaYa = abierta ?? orden[0]
  const ult = (a: Punto[]) => a.length ? a[a.length - 1].v : null
  const dif = (a: Punto[]) => a.length > 1 ? Math.round(a[a.length - 1].v - a[0].v) : null
  const difTxt = (n: number | null) => n == null ? '' : n > 0 ? `+${n}°` : n < 0 ? `${n}°` : '='

  return <>
    {orden.map(zn => {
      const zz = zonas[zn], nombres = Object.keys(zz.movs)
      const sel = zz.movs[elegido[zn]] ? elegido[zn] : nombres[0], m = zz.movs[sel]
      const principal = m.der.length ? m.der : m.uno
      if (zn !== abiertaYa) {
        const dd = dif(principal)
        return <button key={zn} type="button" className="movz cerrada" onClick={() => setAbierta(zn)}>
          <Ico n={zz.ico}/><b>{zn}</b><span>· {nombres.length} {nombres.length === 1 ? 'movimiento' : 'movimientos'}</span>
          <em className={dd && dd > 0 ? 'up' : dd && dd < 0 ? 'dn' : ''}>{difTxt(dd)} ›</em>
        </button>
      }
      const der = ult(principal), izq = ult(m.izq), dd = dif(principal), di = dif(m.izq)
      return <div key={zn} className="movz">
        <div className="zt"><Ico n={zz.ico}/><b>{zn}</b></div>
        {nombres.length > 1 && <div className="movs">{nombres.map(n => <button key={n} type="button" className={n === sel ? 'on' : ''} onClick={() => setElegido(e => ({ ...e, [zn]: n }))}>{n}</button>)}</div>}
        <div className="top">
          <div className="fig"><Figura zona={zn} mov={sel} der={der} izq={izq} norma={m.ref}/></div>
          <div className="val">
            {der != null && <p><i className="c-der"/>{m.der.length ? 'Der.' : 'Valor'} <strong>{Math.round(der)}°</strong>{dd ? <em className={dd > 0 ? 'up' : 'dn'}> {difTxt(dd)}</em> : null}</p>}
            {izq != null && <p><i className="c-izq"/>Izq. <strong>{Math.round(izq)}°</strong>{di ? <em className={di > 0 ? 'up' : 'dn'}> {difTxt(di)}</em> : null}</p>}
            {m.ref != null && <p className="ref">Normal: {m.ref}°</p>}
          </div>
        </div>
        <Grafica m={m}/>
        <div className="ley"><span><i className="c-der"/>{m.der.length ? 'Derecho' : 'Valor'}</span>{m.izq.length > 0 && <span><i className="c-izq"/>Izquierdo</span>}<span>● en el centro · ○ medido por ti</span></div>
      </div>
    })}
    <Link href="/app/autovalorar" className="capp-ver-todo">Medirme ahora con la cámara</Link>
  </>
}

/** La gráfica de un movimiento: una línea por lado a lo largo de las fechas. */
function Grafica({ m }: { m: Mov }) {
  const W = 300, H = 150, x0 = 34, x1 = 290, y0 = 12, y1 = 118
  const lados = [{ ps: m.der.length ? m.der : m.uno, c: '#3F8F95', dash: undefined as string | undefined }, { ps: m.izq, c: '#E0A12E', dash: '6 4' }].filter(l => l.ps.length)
  const todos = lados.flatMap(l => l.ps)
  if (!todos.length) return null
  const ts = todos.map(p => new Date(p.f + 'T12:00:00').getTime()), tMin = Math.min(...ts), tMax = Math.max(...ts)
  const vs = todos.map(p => p.v).concat(m.ref != null ? [m.ref] : [])
  let vMin = Math.floor((Math.min(...vs) - 8) / 10) * 10, vMax = Math.ceil((Math.max(...vs) + 8) / 10) * 10
  if (vMax - vMin < 30) { vMin -= 10; vMax += 10 }
  const X = (f: string) => tMax === tMin ? (x0 + x1) / 2 : x0 + 10 + ((new Date(f + 'T12:00:00').getTime() - tMin) / (tMax - tMin)) * (x1 - x0 - 20)
  const Y = (v: number) => y1 - ((v - vMin) / (vMax - vMin)) * (y1 - y0)
  const marcas = [vMin, Math.round((vMin + vMax) / 2), vMax]
  // Las fechas de abajo: como mucho 4, sin repetir.
  const fechas = Array.from(new Set(todos.map(p => p.f))).sort()
  const etq = fechas.length <= 4 ? fechas : [0, 1, 2, 3].map(i => fechas[Math.round((i * (fechas.length - 1)) / 3)])
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="graf" aria-hidden>
      {m.ref != null && m.ref <= vMax && <><rect x={x0} y={y0} width={x1 - x0} height={Math.max(0, Y(m.ref) - y0)} fill="#F2C14E" opacity={.18}/>
        <text x={x1 - 4} y={Y(m.ref) - 4} fontSize={9} fill="#9A7A2A" textAnchor="end">normal</text></>}
      {marcas.map(v => <g key={v}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke="#E7E4DC"/><text x={2} y={Y(v) + 3} fontSize={9} fill="#9A9C97">{v}°</text></g>)}
      {etq.map(f => <text key={f} x={X(f)} y={H - 10} fontSize={9} fill="#9A9C97" textAnchor="middle">{dmy(f)}</text>)}
      {lados.map((l, i) => <g key={i}>
        {l.ps.length > 1 && <polyline points={l.ps.map(p => `${X(p.f)},${Y(p.v)}`).join(' ')} fill="none" stroke={l.c} strokeWidth={3} strokeDasharray={l.dash} strokeLinejoin="round"/>}
        {l.ps.map((p, j) => <circle key={j} cx={X(p.f)} cy={Y(p.v)} r={4.5} fill={p.cli ? '#fff' : l.c} stroke={l.c} strokeWidth={2.5}/>)}
      </g>)}
    </svg>
  )
}
