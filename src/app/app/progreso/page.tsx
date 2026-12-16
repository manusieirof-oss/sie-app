'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { PATRONES, SEMANAS, calcularProgreso } from '../calcProgreso'
import Link from 'next/link'
import Figura from '../Figura'
import { zonaDe, ZONAS_CAMARA, esTestCamara } from '../autoTests'
import { deCasa } from '../series'
import Ico from '../Ico'

// TU PROGRESO: una gráfica cada vez, como un velo que se pasa (flechas o deslizando sobre
// ella). En músculos y articulaciones: series o porcentaje, y al tocar uno, sus últimas
// 12 semanas. La fuerza de cada ejercicio va en su cromo (álbum). Datos: app_mi_progreso().
/** Barras de músculos o articulaciones: series o %, y al tocar una, su gráfica semanal. */
function Lista({ o, sem }: { o: Record<string, number>, sem: Record<string, number[]> }) {
  const [pct, setPct] = useState(false)
  const [abierta, setAbierta] = useState<string | null>(null)
  // Los 10 primeros y, con «Ver todos», el resto: antes los demás no salían nunca.
  const [todos, setTodos] = useState(false)
  const todas = Object.entries(o).sort((a, b) => b[1] - a[1])
  const xs = todos ? todas : todas.slice(0, 10), max = Math.max(1, ...xs.map(x => x[1])), tot = Object.values(o).reduce((s, n) => s + n, 0)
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
    {todas.length > 10 && <div className="modo" style={{ marginTop: 8 }}><button type="button" onClick={() => setTodos(!todos)}>{todos ? 'Ver solo los 10 primeros' : `Ver todos (${todas.length})`}</button></div>}
    <p className="nota">Toca uno para ver cómo lo has trabajado semana a semana.</p>
  </>
}

// DOS PESTAÑAS: «Lo tuyo» (lo que hace por su cuenta: entrenos en casa o con la app y lo
// que se mide con la cámara) y «En el centro» (todo: también las clases, la movilidad del
// centro, la fuerza del DynaMo y los demás tests con números de su ficha).
const VELOS_TUYO = ['Tu constancia', 'Tu movilidad', 'Patrones de movimiento', 'Músculos']
const VELOS_CENTRO = ['Patrones de movimiento', 'Cómo entrenas', 'Músculos', 'Articulaciones', 'Movilidad', 'Fuerza', 'Tests']
const COLORES = ['#3F8F95', '#F2B33D', '#8FC5A6', '#A9B6D8', '#E0894A', '#C792C8', '#9A9C97']

function Patrones({ c }: { c: any }) {
  const max = Math.max(1, ...PATRONES.map(p => c.pat.cur[p.k] || 0)), tot = PATRONES.reduce((s, p) => s + (c.pat.cur[p.k] || 0), 0)
  if (!tot) return <p className="vacio">Aún no hay nada aquí.</p>
  return <>{PATRONES.map(p => {
    const n = c.pat.cur[p.k] || 0, a = c.pat.prev[p.k] || 0, poco = tot > 0 && n / tot < .12
    const t = !n ? '' : !a ? 'nuevo' : Math.round((100 * (n - a)) / a)
    return <div key={p.k} className="patron">
      <div className="tt"><b>{p.t}</b><em className={poco ? 'dn' : typeof t === 'number' && t > 0 ? 'up' : ''}>{n} series{poco ? ' · poco' : typeof t === 'number' ? (t > 0 ? ` · +${t}%` : t < 0 ? ` · ${t}%` : '') : t ? ` · ${t}` : ''}</em></div>
      <div className="b"><i style={{ width: `${(100 * n) / max}%`, background: poco ? '#E0894A' : undefined }}/></div>
      <small>{p.c}</small>
    </div>
  })}<p className="nota">El % compara con los 3 meses anteriores. En naranja, lo que menos trabajas.</p></>
}

export default function Progreso() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [error, setError] = useState(false)
  const [pest, setPest] = useState<'tuyo' | 'centro'>('tuyo')
  const [v, setV] = useState(0)
  useEffect(() => { rpc('app_mi_progreso').then(({ data, error }) => { if (error) setError(true); else setD(data || { registros: [], ejercicios: {} }) }) }, [])
  const c = useMemo(() => d ? calcularProgreso(d) : null, [d])
  // Lo suyo: solo lo hecho fuera del centro (en casa o con la app).
  const cT = useMemo(() => d ? calcularProgreso({ ...d, registros: (d.registros || []).filter((r: any) => deCasa(r.o)) }) : null, [d])
  const x0 = useRef<number | null>(null)
  const VELOS = pest === 'tuyo' ? VELOS_TUYO : VELOS_CENTRO
  const pasa = (k: number) => setV(i => (i + k + VELOS.length) % VELOS.length)
  const cambia = (p: 'tuyo' | 'centro') => { setPest(p); setV(0) }
  const titulo = VELOS[v] || VELOS[0]

  return (
    <>
      <main className="capp-col capp-con-nav capp-prog2">
        {error ? <div className="capp-vacio">Aún no está listo. Vuelve en un rato.</div>
          : !c || !cT ? <div className="capp-vacio">Un momento…</div> : <>
          <div className="pest">
            <button type="button" className={pest === 'tuyo' ? 'on' : ''} onClick={() => cambia('tuyo')}>Lo tuyo</button>
            <button type="button" className={pest === 'centro' ? 'on' : ''} onClick={() => cambia('centro')}>En el centro</button>
          </div>
          {pest === 'tuyo'
            ? <div className="res"><span><b>{c.enCasa}</b> días por tu cuenta</span><span className="per">últimos 3 meses</span></div>
            : <div className="res"><span><b>{c.sesiones}</b> días</span><span><b>{c.sesiones - c.enCasa}</b> en el centro</span><span><b>{c.enCasa}</b> en casa</span><span className="per">últimos 3 meses</span></div>}
          <div className="velo" data-sin-deslizar
            onTouchStart={e => { x0.current = (e.target as HTMLElement).closest?.('.movs') ? null : e.touches[0].clientX }}
            onTouchEnd={e => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(dx) > 50) pasa(dx < 0 ? 1 : -1) }}>
            <div className="cab">
              <button type="button" onClick={() => pasa(-1)} aria-label="Anterior">‹</button>
              <h3>{titulo}</h3>
              <button type="button" onClick={() => pasa(1)} aria-label="Siguiente">›</button>
            </div>
            <div className="puntos">{VELOS.map((_, i) => <i key={i} className={i === v ? 'on' : ''}/>)}</div>

            {titulo === 'Tu constancia' && <Constancia/>}
            {titulo === 'Tu movilidad' && <Movilidad solo/>}
            {titulo === 'Patrones de movimiento' && <Patrones c={pest === 'tuyo' ? cT : c}/>}
            {titulo === 'Cómo entrenas' && (() => {
              const xs = Object.entries(c.cap).sort((a, b) => b[1] - a[1]), tot = xs.reduce((s, x) => s + x[1], 0)
              if (!xs.length) return <p className="vacio">Aún no hay clases con tipo de trabajo.</p>
              return <><div className="pila">{xs.map(([k, n], i) => <i key={k} style={{ width: `${(100 * n) / tot}%`, background: COLORES[i % COLORES.length] }}/>)}</div>
                {xs.map(([k, n], i) => <div key={k} className="leyp"><i style={{ background: COLORES[i % COLORES.length] }}/>{k.charAt(0).toUpperCase() + k.slice(1)}<em>{Math.round((100 * n) / tot)}%</em></div>)}</>
            })()}
            {titulo === 'Músculos' && (pest === 'tuyo' ? <Lista o={cT.mus} sem={cT.musSem}/> : <Lista o={c.mus} sem={c.musSem}/>)}
            {titulo === 'Articulaciones' && <Lista o={c.zon} sem={c.zonSem}/>}
            {titulo === 'Movilidad' && <Movilidad/>}
            {titulo === 'Fuerza' && <Tests clase="fuerza"/>}
            {titulo === 'Tests' && <Tests clase="otros"/>}
          </div>
        </>}
      </main>
      <Navegacion/>
    </>
  )
}

/* TU CONSTANCIA: los entrenos que ha hecho por su cuenta cada semana (12 semanas) y,
   si tiene entrenos de casa puestos, cuántos tocaban. Datos: app_mi_constancia() (sql/app-36). */
function Constancia() {
  const [d, setD] = useState<any[] | null>(() => guardado('app_mi_constancia') ?? null)
  useEffect(() => { rpc('app_mi_constancia').then(({ data, error }) => { if (!error) setD((data as any[]) || []) }) }, [])
  if (!d) return <p className="vacio">Un momento…</p>
  if (!d.some(s => s.hechos || s.previstos)) return <p className="vacio">Aún no has entrenado por tu cuenta. Cuando hagas un entreno en casa o con la app, márcalo y saldrá aquí.</p>
  const max = Math.max(1, ...d.map(s => Math.max(s.hechos, s.previstos))), est = d[d.length - 1]
  const conPlan = d.some(s => s.previstos > 0)
  const tot = d.reduce((a, s) => a + s.hechos, 0), prev = d.reduce((a, s) => a + s.previstos, 0)
  return <div className="const">
    <p className="grande"><b>{est.hechos}</b>{conPlan && est.previstos ? <> de <b>{est.previstos}</b></> : null} {est.hechos === 1 ? 'entreno' : 'entrenos'} esta semana</p>
    <div className="cols">{d.map((s, i) => <div key={i} className="col" title={`${s.hechos}${s.previstos ? ' de ' + s.previstos : ''}`}>
      {s.previstos > 0 && <i className="prev" style={{ height: `${(100 * s.previstos) / max}%` }}/>}
      <i className={'hecho' + (s.previstos && s.hechos >= s.previstos ? ' ok' : '')} style={{ height: `${Math.max(s.hechos ? 6 : 0, (100 * s.hechos) / max)}%` }}/>
    </div>)}</div>
    <small>Últimas 12 semanas (la de la derecha es esta){conPlan ? ' · el hueco es lo que tocaba en casa' : ''}</small>
    {conPlan && prev > 0 && <p className="nota">En estas semanas has hecho <b>{tot}</b> de los <b>{prev}</b> entrenos de casa que tenías ({Math.round((100 * Math.min(tot, prev)) / prev)}%). Los que no marcas cuentan como no hechos.</p>}
  </div>
}

/* LAS MEDIDAS CON GRÁFICA: una tarjeta por zona o por test; dentro se elige el movimiento
   o la medida y se ve lo último (con el muñeco si son grados) y la GRÁFICA de todas las
   veces: derecho en verde, izquierdo en dorado discontinuo, la franja de lo normal. Punto
   relleno = en el centro; punto hueco = medido por el cliente. */
type Punto = { f: string, v: number, cli: boolean }
type Mov = { item: string, ref: number | null, uni: string, der: Punto[], izq: Punto[], uno: Punto[] }
type Grupo = { ico: string, zona: string | null, movs: Record<string, Mov> }
const dmy = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
const ICO_ZONA: Record<string, string> = { hombro: 'zona_hombro', cadera: 'zona_cadera', rodilla: 'zona_rodilla', tobillo: 'zona_pie', pie: 'zona_pie', codo: 'zona_codo', mano: 'zona_mano', muñeca: 'zona_mano', cuello: 'zona_cuello', cervical: 'zona_cuello', tronco: 'columna', columna: 'columna', lumbar: 'columna' }
const icoDe = (t: string) => { const k = Object.keys(ICO_ZONA).find(z => t.toLowerCase().includes(z)); return k ? ICO_ZONA[k] : 'zona_cuerpo' }
const esGrados = (u: string) => !u || /°|grad/i.test(u)
const num = (x: any) => parseFloat(String(x ?? '').replace(',', '.'))

/** Agrupa filas de tests ({test, fecha, lado, origen, items}) por zona o por test. */
function agrupar(filas: any[], porZona: boolean, solo: boolean, filtro: (test: string) => boolean) {
  const g: Record<string, Grupo> = {}
  for (const r of filas) {
    if (!filtro(r.test) || (solo && r.origen !== 'cliente')) continue
    const z = porZona ? zonaDe(r.test) : null
    const clave = z ? z.zona : String(r.test).replace(/ · (fuerza|movilidad)$/i, '')
    for (const it of r.items || []) {
      const v = num(it.valor); if (!isFinite(v)) continue
      const uni = String(it.unidad || '').trim()
      if (porZona && !esGrados(uni)) continue
      const nom = porZona ? String(it.nombre || 'Movimiento').split('·')[0].trim() : String(it.nombre || 'Medida').trim()
      const gg = g[clave] || (g[clave] = { ico: z ? z.ico : icoDe(clave), zona: z ? z.zona : null, movs: {} })
      const m = gg.movs[nom] || (gg.movs[nom] = { item: nom, ref: null, uni, der: [], izq: [], uno: [] })
      const u = num(it.umbral); if (isFinite(u)) m.ref = u
      if (uni) m.uni = uni
      const p = { f: r.fecha, v, cli: r.origen === 'cliente' }
      ;(r.lado === 'derecho' ? m.der : r.lado === 'izquierdo' ? m.izq : m.uno).push(p)
    }
  }
  return g
}

/** MOVILIDAD (los tests de la cámara, por zonas). solo = solo lo medido por él. Datos: app_mi_movilidad() (sql/app-33). */
function Movilidad({ solo = false }: { solo?: boolean }) {
  const [d, setD] = useState<any[] | null>(() => guardado('app_mi_movilidad') ?? null)
  useEffect(() => { rpc('app_mi_movilidad').then(({ data, error }) => { if (!error) setD((data as any[]) || []) }) }, [])
  if (!d) return <p className="vacio">Un momento…</p>
  const g = agrupar(Array.isArray(d) ? d : [], true, solo, () => true)
  const orden = ZONAS_CAMARA.map(z => z.zona).filter(z => g[z])
  if (!orden.length) return <><p className="vacio">{solo ? 'Aún no te has medido con la cámara.' : 'Aún no hay medidas de movilidad.'}</p><Link href="/app/autovalorar" className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 8 }}>Autovalórate con la cámara</Link></>
  return <><Tarjetas g={g} orden={orden}/><Link href="/app/autovalorar" className="capp-ver-todo">Medirme ahora con la cámara</Link></>
}

/** FUERZA (los tests «· fuerza», como el DynaMo) u OTROS tests con números de su ficha. Datos: app_mis_tests() (sql/app-36). */
function Tests({ clase }: { clase: 'fuerza' | 'otros' }) {
  const [d, setD] = useState<any[] | null>(() => guardado('app_mis_tests') ?? null)
  useEffect(() => { rpc('app_mis_tests').then(({ data, error }) => { if (!error) setD((data as any[]) || []) }) }, [])
  if (!d) return <p className="vacio">Un momento…</p>
  const filtro = (t: string) => clase === 'fuerza' ? / · fuerza$/i.test(t) : !/ · fuerza$/i.test(t) && !esTestCamara(t)
  const g = agrupar(Array.isArray(d) ? d : [], false, false, filtro)
  const orden = Object.keys(g).sort()
  if (!orden.length) return <p className="vacio">{clase === 'fuerza' ? 'Aún no hay medidas de fuerza.' : 'Aún no hay otros tests con números.'}</p>
  return <Tarjetas g={g} orden={orden}/>
}

function Tarjetas({ g, orden }: { g: Record<string, Grupo>, orden: string[] }) {
  const [abierta, setAbierta] = useState<string | null>(null)
  const [elegido, setElegido] = useState<Record<string, string>>({})
  const abiertaYa = abierta && g[abierta] ? abierta : orden[0]
  const ult = (a: Punto[]) => a.length ? a[a.length - 1].v : null
  const dif = (a: Punto[]) => a.length > 1 ? Math.round((a[a.length - 1].v - a[0].v) * 10) / 10 : null
  const difTxt = (n: number | null, u: string) => n == null ? '' : n > 0 ? `+${n}${u}` : n < 0 ? `${n}${u}` : '='
  const fmt = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')
  return <>
    {orden.map(zn => {
      const zz = g[zn], nombres = Object.keys(zz.movs)
      const sel = zz.movs[elegido[zn]] ? elegido[zn] : nombres[0], m = zz.movs[sel]
      const u = esGrados(m.uni) ? '°' : ' ' + m.uni
      const principal = m.der.length ? m.der : m.uno
      if (zn !== abiertaYa) {
        const dd = dif(principal)
        return <button key={zn} type="button" className="movz cerrada" onClick={() => setAbierta(zn)}>
          <Ico n={zz.ico}/><b>{zn}</b><span>· {nombres.length} {nombres.length === 1 ? 'medida' : 'medidas'}</span>
          <em className={dd && dd > 0 ? 'up' : dd && dd < 0 ? 'dn' : ''}>{difTxt(dd, u.trim() === '°' ? '°' : '')} ›</em>
        </button>
      }
      const der = ult(principal), izq = ult(m.izq), dd = dif(principal), di = dif(m.izq)
      const muneco = zz.zona && esGrados(m.uni)
      return <div key={zn} className="movz">
        <div className="zt"><Ico n={zz.ico}/><b>{zn}</b></div>
        {nombres.length > 1 && (() => {
          const i = nombres.indexOf(sel), ir = (k: number) => setElegido(e => ({ ...e, [zn]: nombres[(i + k + nombres.length) % nombres.length] }))
          return <div className="movs movs-velo">
            <div className="fila"><button type="button" onClick={() => ir(-1)} aria-label="Anterior">‹</button><b onClick={() => ir(1)}>{sel}</b><button type="button" onClick={() => ir(1)} aria-label="Siguiente">›</button></div>
            <div className="pts">{nombres.map((n, j) => <i key={n} className={j === i ? 'on' : ''}/>)}</div>
          </div>
        })()}
        <div className="top">
          {muneco && <div className="fig"><Figura zona={zz.zona!} mov={sel} der={der} izq={izq} norma={m.ref}/></div>}
          <div className="val">
            {der != null && <p><i className="c-der"/>{m.der.length ? 'Der.' : 'Valor'} <strong>{fmt(der)}{u}</strong>{dd ? <em className={dd > 0 ? 'up' : 'dn'}> {difTxt(dd, u)}</em> : null}</p>}
            {izq != null && <p><i className="c-izq"/>Izq. <strong>{fmt(izq)}{u}</strong>{di ? <em className={di > 0 ? 'up' : 'dn'}> {difTxt(di, u)}</em> : null}</p>}
            {m.ref != null && <p className="ref">Normal: {fmt(m.ref)}{u}</p>}
          </div>
        </div>
        <Grafica m={m} u={u}/>
        <div className="ley"><span><i className="c-der"/>{m.der.length ? 'Derecho' : 'Valor'}</span>{m.izq.length > 0 && <span><i className="c-izq"/>Izquierdo</span>}<span>● en el centro · ○ medido por ti</span></div>
      </div>
    })}
  </>
}

/** La gráfica de una medida: una línea por lado a lo largo de las fechas. */
function Grafica({ m, u }: { m: Mov, u: string }) {
  const W = 300, H = 150, x0 = 38, x1 = 290, y0 = 12, y1 = 118
  const lados = [{ ps: m.der.length ? m.der : m.uno, c: '#3F8F95', dash: undefined as string | undefined }, { ps: m.izq, c: '#E0A12E', dash: '6 4' }].filter(l => l.ps.length)
  const todos = lados.flatMap(l => l.ps)
  if (!todos.length) return null
  const ts = todos.map(p => new Date(p.f + 'T12:00:00').getTime()), tMin = Math.min(...ts), tMax = Math.max(...ts)
  const vs = todos.map(p => p.v).concat(m.ref != null ? [m.ref] : [])
  const lo = Math.min(...vs), hi = Math.max(...vs), rango = Math.max(hi - lo, Math.abs(hi) * 0.2, 1)
  const paso = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 500].find(s => s * 3 >= rango * 1.3) || 1000
  const vMin = Math.floor((lo - rango * 0.15) / paso) * paso, vMax = Math.max(vMin + paso * 3, Math.ceil((hi + rango * 0.15) / paso) * paso)
  const X = (f: string) => tMax === tMin ? (x0 + x1) / 2 : x0 + 10 + ((new Date(f + 'T12:00:00').getTime() - tMin) / (tMax - tMin)) * (x1 - x0 - 20)
  const Y = (v: number) => y1 - ((v - vMin) / (vMax - vMin)) * (y1 - y0)
  const marcas = [vMin, (vMin + vMax) / 2, vMax]
  const fechas = Array.from(new Set(todos.map(p => p.f))).sort()
  const etq = fechas.length <= 4 ? fechas : Array.from(new Set([0, 1, 2, 3].map(i => fechas[Math.round((i * (fechas.length - 1)) / 3)])))
  const t = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',') + (u === '°' ? '°' : '')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="graf" aria-hidden>
      {m.ref != null && m.ref <= vMax && m.ref >= vMin && <><rect x={x0} y={y0} width={x1 - x0} height={Math.max(0, Y(m.ref) - y0)} fill="#F2C14E" opacity={.18}/>
        <text x={x1 - 4} y={Y(m.ref) - 4} fontSize={9} fill="#9A7A2A" textAnchor="end">normal</text></>}
      {marcas.map(v => <g key={v}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke="#E7E4DC"/><text x={2} y={Y(v) + 3} fontSize={9} fill="#9A9C97">{t(v)}</text></g>)}
      {etq.map(f => <text key={f} x={X(f)} y={H - 10} fontSize={9} fill="#9A9C97" textAnchor="middle">{dmy(f)}</text>)}
      {lados.map((l, i) => <g key={i}>
        {l.ps.length > 1 && <polyline points={l.ps.map(p => `${X(p.f)},${Y(p.v)}`).join(' ')} fill="none" stroke={l.c} strokeWidth={3} strokeDasharray={l.dash} strokeLinejoin="round"/>}
        {l.ps.map((p, j) => <circle key={j} cx={X(p.f)} cy={Y(p.v)} r={4.5} fill={p.cli ? '#fff' : l.c} stroke={l.c} strokeWidth={2.5}/>)}
      </g>)}
    </svg>
  )
}
