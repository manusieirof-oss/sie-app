'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { PATRONES, SEMANAS, calcularProgreso } from '../calcProgreso'
import Link from 'next/link'
import Figura from '../Figura'
import { zonaDe, ZONAS_CAMARA, esTestCamara } from '../autoTests'
import { deCasa, mejorDe } from '../series'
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

/* ============================================================================
   TU PROGRESO EN VELOS (maqueta de Manu, 21 dic): una tarjeta cada vez, con un número
   grande que ya dice si va a mejor y UNA gráfica que sube. Igual para todos; la de sus
   valoraciones y la del plan a distancia, solo si las tiene. Al final, su resumen: cómo
   entrena (lado, ejecución, capacidades) y qué le conviene.
   ========================================================================== */
const dia = (f: string) => new Date(f + 'T12:00:00').getTime()
const pctTxt = (a: number, b: number) => { const p = Math.round(((b - a) / a) * 100); return (p > 0 ? '+' : '') + p + ' %' }

/** Área que crece: un valor por punto, el primero y el último con su número. */
function Area({ vals, ini, fin, uni = '' }: { vals: number[], ini: string, fin: string, uni?: string }) {
  const W = 300, H = 160, p = 22, n = vals.length, mx = Math.max(1, ...vals) * 1.12
  const X = (i: number) => p + (i * (W - 2 * p)) / Math.max(1, n - 1), Y = (v: number) => H - p - (v / mx) * (H - 2 * p)
  const pts = vals.map((v, i) => `${X(i)},${Y(v)}`).join(' ')
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
    <defs><linearGradient id="pvg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient></defs>
    <line x1={p} x2={W - p} y1={H - p} y2={H - p} stroke="rgba(255,255,255,.35)"/>
    <path d={`M${X(0)},${H - p} L${pts.replace(/ /g, ' L')} L${X(n - 1)},${H - p} Z`} fill="url(#pvg)"/>
    <polyline points={pts} fill="none" stroke="#fff" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round"/>
    {vals.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r={10} fill="transparent"><title>{v}{uni}</title></circle>)}
    <circle cx={X(0)} cy={Y(vals[0])} r={4.5} fill="#fff"/>
    <circle cx={X(n - 1)} cy={Y(vals[n - 1])} r={6.5} fill="#C4A444" stroke="#fff" strokeWidth={2}/>
    <text x={X(0)} y={Y(vals[0]) - 10} fill="#d7ecee" fontSize={11}>{Math.round(vals[0] * 10) / 10}{uni}</text>
    <text x={X(n - 1)} y={Y(vals[n - 1]) - 12} fill="#fff" fontSize={14} fontWeight={800} textAnchor="end">{Math.round(vals[n - 1] * 10) / 10}{uni}</text>
    <text x={p} y={H - 6} fill="#d7ecee" fontSize={10}>{ini}</text><text x={W - p} y={H - 6} fill="#d7ecee" fontSize={10} textAnchor="end">{fin}</text>
  </svg>
}
/** Barras por semana con la línea de su meta; en dorado, las semanas que la cumplió. */
function BarrasMeta({ vals, meta }: { vals: number[], meta: number | null }) {
  const W = 300, H = 160, p = 22, n = vals.length, mx = Math.max(meta || 0, ...vals, 1) * 1.15, bw = ((W - 2 * p) / n) * .62
  const Y = (v: number) => H - p - (v / mx) * (H - 2 * p)
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
    {vals.map((v, i) => { const x = p + (i * (W - 2 * p)) / n + ((W - 2 * p) / n - bw) / 2
      return <rect key={i} x={x} y={Y(v)} width={bw} height={Math.max(0, H - p - Y(v))} rx={4} fill={meta && v >= meta ? '#C4A444' : 'rgba(255,255,255,.55)'}><title>{v} {v === 1 ? 'día' : 'días'}</title></rect> })}
    {meta ? <line x1={p} x2={W - p} y1={Y(meta)} y2={Y(meta)} stroke="#fff" strokeDasharray="5 4" strokeWidth={1.5}/> : null}
    <line x1={p} x2={W - p} y1={H - p} y2={H - p} stroke="rgba(255,255,255,.35)"/>
    <text x={p} y={H - 6} fill="#d7ecee" fontSize={10}>hace 12 semanas</text><text x={W - p} y={H - 6} fill="#d7ecee" fontSize={10} textAnchor="end">esta</text>
  </svg>
}
/** De la primera vez a la última, una línea por medida. */
function Pendiente({ items }: { items: { n: string, a: number, b: number, u: string, fa: string, fb: string }[] }) {
  const W = 300, H = 30 + items.length * 52
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
    {items.map((it, i) => { const ya = 46 + i * 52, yb = it.b > it.a ? ya - 14 : it.b < it.a ? ya + 10 : ya
      return <g key={i}>
        <text x={40} y={Math.min(ya, yb) - 14} fill="#fff" fontSize={11.5} fontWeight={700}>{it.n}</text>
        <line x1={40} y1={ya} x2={W - 44} y2={yb} stroke="#fff" strokeWidth={3} strokeLinecap="round"/>
        <circle cx={40} cy={ya} r={5} fill="#fff"><title>{dmy(it.fa)}: {it.a}{it.u}</title></circle>
        <circle cx={W - 44} cy={yb} r={7} fill={it.b >= it.a ? '#C4A444' : '#E0894A'} stroke="#fff" strokeWidth={2}><title>{dmy(it.fb)}: {it.b}{it.u}</title></circle>
        <text x={34} y={ya + 4} fill="#d7ecee" fontSize={11} textAnchor="end">{it.a}{it.u}</text>
        <text x={W - 32} y={yb + 4} fill="#fff" fontSize={12.5} fontWeight={800}>{it.b}{it.u}</text>
      </g> })}
  </svg>
}
const COL_R = ['#257de0', '#f47230', '#00b894', '#f2a600']
function Donut({ parts }: { parts: [string, number][] }) {
  const tot = parts.reduce((s, p) => s + p[1], 0) || 1, r = 34, c = 2 * Math.PI * r
  let off = 0
  return <svg viewBox="0 0 92 92" width={88} height={88}>{parts.map(([n, v], i) => { const L = Math.max(0, (c * v) / tot - 2), el = <circle key={n} cx={46} cy={46} r={r} fill="none" stroke={COL_R[i % 4]} strokeWidth={13} strokeDasharray={`${L} ${c - L}`} strokeDashoffset={-off} transform="rotate(-90 46 46)"><title>{n}: {Math.round((100 * v) / tot)}%</title></circle>; off += (c * v) / tot; return el })}</svg>
}
function Resumen({ titulo, parts, texto }: { titulo: string, parts: [string, number][], texto: React.ReactNode }) {
  const tot = parts.reduce((s, p) => s + p[1], 0) || 1
  return <div className="pv-rs"><Donut parts={parts}/><div><h3>{titulo}</h3>
    <div className="ley">{parts.map(([n, v], i) => <span key={n}><i style={{ background: COL_R[i % 4] }}/>{n} <b>{Math.round((100 * v) / tot)}%</b></span>)}</div>
    <p>{texto}</p></div></div>
}

export default function Progreso() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [sem, setSem] = useState<any>(null)
  const [mov, setMov] = useState<any[] | null>(() => guardado('app_mi_movilidad') ?? null)
  const [tst, setTst] = useState<any[] | null>(() => guardado('app_mis_tests') ?? null)
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  const [error, setError] = useState(false)
  const [v, setV] = useState(0)
  const [ejF, setEjF] = useState<string | null>(null)
  const x0 = useRef<number | null>(null)
  useEffect(() => {
    rpc('app_mi_progreso').then(({ data, error }) => { if (error) setError(true); else setD(data || { registros: [], ejercicios: {} }) })
    rpc('app_mi_semana').then(({ data }) => setSem(data || null))
    rpc('app_mi_movilidad').then(({ data, error }) => { if (!error) setMov((data as any[]) || []) })
    rpc('app_mis_tests').then(({ data, error }) => { if (!error) setTst((data as any[]) || []) })
    rpc('app_opciones').then(({ data }) => setOpc(data || null))
  }, [])

  const datos = useMemo(() => {
    if (!d) return null
    const hoy = dia(d.hoy || new Date().toISOString().slice(0, 10)), semDe = (f: string) => Math.floor((hoy - dia(f)) / 6048e5)
    const series = Array(12).fill(0), diasSem: Set<string>[] = Array.from({ length: 12 }, () => new Set<string>())
    const porEj: Record<string, Record<string, { peso: number, reps: number, seg: number }>> = {}
    const lado: Record<string, number> = {}, reg: Record<string, number> = {}, cap: Record<string, number> = {}
    for (const r of d.registros || []) {
      const s = semDe(r.f), m = mejorDe(r.s)
      if (s >= 0 && s < 12) { series[11 - s] += m.n; diasSem[11 - s].add(r.f) }
      const e = (porEj[r.e] ||= {}), a = e[r.f] || { peso: 0, reps: 0, seg: 0 }
      e[r.f] = { peso: Math.max(a.peso, m.peso), reps: Math.max(a.reps, m.reps), seg: Math.max(a.seg, m.seg) }
      if (s < 13) {
        const L = String(r.l || '').toLowerCase(), k = /alter/.test(L) ? 'Alterno' : /uni/.test(L) ? 'Unilateral' : L ? 'Bilateral' : ''
        if (k) lado[k] = (lado[k] || 0) + m.n
        const R = String(r.r || '').toLowerCase(), kr = /exc/.test(R) ? 'Excéntrico' : /iso|est[aá]t/.test(R) ? 'Isométrico' : /conc|din/.test(R) ? 'Concéntrico' : ''
        if (kr) reg[kr] = (reg[kr] || 0) + m.n
        if (r.c) { const c = String(r.c).toLowerCase(), kc = /fuerza/.test(c) ? 'Fuerza' : /hiper/.test(c) ? 'Hipertrofia' : /resist|fres/.test(c) ? 'Resistencia' : /mov|est|flex/.test(c) ? 'Movilidad' : 'Otras'; cap[kc] = (cap[kc] || 0) + m.n }
      }
    }
    // Fuerza: los ejercicios con más días con peso (o repeticiones, o segundos).
    const fuerza = Object.entries(porEj).map(([id, fs]) => {
      const fechas = Object.keys(fs).sort()
      const k: 'peso' | 'reps' | 'seg' = fechas.filter(f => fs[f].peso > 0).length >= 2 ? 'peso' : fechas.filter(f => fs[f].reps > 0).length >= 2 ? 'reps' : 'seg'
      const ps = fechas.map(f => fs[f][k]).filter(x => x > 0)
      return { id, n: d.ejercicios?.[id]?.n || 'Ejercicio', k, ps }
    }).filter(x => x.ps.length >= 2).sort((a, b) => (b.k === 'peso' ? 1 : 0) - (a.k === 'peso' ? 1 : 0) || b.ps.length - a.ps.length).slice(0, 4)
    return { series, dias: diasSem.map(s => s.size), fuerza, lado, reg, cap }
  }, [d])

  // Sus valoraciones (movilidad y tests con números): de la primera vez a la última.
  const valor = useMemo(() => {
    const out: { n: string, a: number, b: number, u: string, fa: string, fb: string }[] = []
    const g = { ...agrupar(Array.isArray(mov) ? mov : [], true, false, () => true), ...agrupar(Array.isArray(tst) ? tst : [], false, false, () => true) }
    for (const zn of Object.keys(g)) for (const m of Object.values(g[zn].movs)) {
      const ps = (m.der.length ? m.der : m.uno).slice().sort((x, y) => x.f.localeCompare(y.f))
      if (ps.length < 2 || ps[0].f === ps[ps.length - 1].f) continue
      const u = esGrados(m.uni) ? '°' : m.uni ? ' ' + m.uni : ''
      out.push({ n: `${m.item}${m.der.length ? ' (der.)' : ''}`.slice(0, 34), a: Math.round(ps[0].v * 10) / 10, b: Math.round(ps[ps.length - 1].v * 10) / 10, u, fa: ps[0].f, fb: ps[ps.length - 1].f })
    }
    return out.sort((x, y) => (y.b - y.a) / Math.max(1, Math.abs(y.a)) - (x.b - x.a) / Math.max(1, Math.abs(x.a))).slice(0, 4)
  }, [mov, tst])

  if (error) return <><main className="capp-col capp-con-nav capp-prog3"><div className="capp-vacio">Aún no está listo. Vuelve en un rato.</div></main><Navegacion/></>
  if (!datos) return <><main className="capp-col capp-con-nav capp-prog3"><div className="capp-vacio">Un momento…</div></main><Navegacion/></>

  const s = datos.series, a4 = s.slice(0, 4).reduce((x, y) => x + y, 0), b4 = s.slice(8).reduce((x, y) => x + y, 0)
  const meta: number | null = sem?.meta || null
  const cumplidas = meta ? datos.dias.filter(x => x >= meta).length : 0
  const fz = datos.fuerza.find(f => f.id === ejF) || datos.fuerza[0]
  const uniF = fz ? (fz.k === 'peso' ? ' kg' : fz.k === 'seg' ? ' s' : '') : ''
  const pagado = opc?.solo_app === true
  const tot = (o: Record<string, number>) => Object.values(o).reduce((x, y) => x + y, 0)
  const pct = (o: Record<string, number>, k: string) => tot(o) ? (o[k] || 0) / tot(o) : 0

  const velos: { t: string, tag?: string, claro?: boolean, c: React.ReactNode }[] = []
  velos.push({ t: 'Tu evolución', c: <>
    <div className="pv-hero"><b>{a4 > 0 && b4 > 0 ? pctTxt(a4, b4) : `${s[11]}`}</b><span>{a4 > 0 && b4 > 0 ? (b4 >= a4 ? 'entrenas más que hace 3 meses' : 'menos que hace 3 meses: ¡a por ello!') : 'series esta semana'}</span></div>
    <Area vals={s} ini="hace 12 semanas" fin="esta semana"/>
    <p className="pv-exp">Cada punto es todo lo que trabajaste esa semana (series). {b4 >= a4 ? <b>Va hacia arriba: estás progresando.</b> : 'Si sube, estás progresando.'}</p></> })
  if (fz) velos.push({ t: 'Tu fuerza', c: <>
    {datos.fuerza.length > 1 && <div className="pv-chips">{datos.fuerza.map(f => <button key={f.id} type="button" className={f.id === fz.id ? 'on' : ''} onClick={() => setEjF(f.id)}>{f.n}</button>)}</div>}
    <div className="pv-hero"><b>{pctTxt(fz.ps[0], fz.ps[fz.ps.length - 1])}</b><span>{fz.k === 'peso' ? 'más peso' : fz.k === 'seg' ? 'más tiempo' : 'más repeticiones'} que la primera vez</span></div>
    <Area vals={fz.ps} ini="1ª vez" fin="última" uni={uniF}/>
    <p className="pv-exp">{fz.n}: de {fz.ps[0]}{uniF} a <b>{fz.ps[fz.ps.length - 1]}{uniF}</b>.{datos.fuerza.length > 1 ? ' Toca otro ejercicio arriba.' : ''}</p></> })
  velos.push({ t: 'Tu constancia', c: <>
    <div className="pv-hero">{meta ? <><b>{cumplidas} de 12</b><span>semanas cumpliste tu meta{sem?.racha > 1 ? ` · 🔥 ${sem.racha} seguidas` : ''}</span></> : <><b>{datos.dias.reduce((x, y) => x + y, 0)}</b><span>días entrenados en 12 semanas</span></>}</div>
    <BarrasMeta vals={datos.dias} meta={meta}/>
    <p className="pv-exp">{meta ? <>La línea de puntos es tu meta ({meta} {meta === 1 ? 'día' : 'días'}). En dorado, las semanas que la cumpliste.</> : <>Ponte una meta en Entreno → Mi meta de la semana y verás aquí si la cumples.</>}</p></> })
  if (valor.length) velos.push({ t: 'Tus valoraciones', tag: '🏢 Centro y cámara', c: <>
    <div className="pv-hero"><b>{valor.filter(x => x.b > x.a).length} de {valor.length}</b><span>medidas han mejorado</span></div>
    <Pendiente items={valor}/>
    <p className="pv-exp">De la primera vez que se midió a la última. En dorado, lo que ha subido.</p></> })
  velos.push({ t: 'Tu plan', tag: '⭐ Entreno a distancia', c: pagado
    ? <><div className="pv-hero"><b>Tu camino</b><span>tu entrenador te sigue desde el centro</span></div><Link href="/app/camino" className="pv-link">Ir a mi camino ›</Link></>
    : <><div className="pv-bloq"><Area vals={[10, 12, 13, 15, 16, 18]} ini="inicio" fin="hoy"/></div>
      <p className="pv-exp"><b>🔒 Con el entreno a distancia</b> verás aquí tu plan, tus fases y cómo progresas con tu entrenador.</p>
      <Link href="/app/casa" className="pv-link">Saber más ›</Link></> })
  const bi = pct(datos.lado, 'Bilateral'), ex = pct(datos.reg, 'Excéntrico'), iso = pct(datos.reg, 'Isométrico')
  const capOrden = Object.entries(datos.cap).sort((x, y) => y[1] - x[1])
  velos.push({ t: 'Tu resumen', claro: true, c: <>
    {tot(datos.lado) > 0 && <Resumen titulo={bi >= .6 ? 'Sobre todo con los dos lados a la vez' : bi <= .3 ? 'Mucho trabajo a un lado' : 'Bien repartido entre lados'} parts={Object.entries(datos.lado) as [string, number][]}
      texto={bi >= .6 ? <>Con los dos lados mueves más peso y ganas fuerza general. <b>Mete algo más a una pierna o un brazo</b>: corrige diferencias entre lados y mejora el equilibrio.</> : bi <= .3 ? <>Trabajar un lado cada vez corrige diferencias y mejora el equilibrio. <b>Añade algo a dos lados</b> para cargar más peso.</> : <>Combinas lo mejor de cada uno: fuerza con los dos lados y equilibrio con uno. <b>Sigue así.</b></>}/>}
    {tot(datos.reg) > 0 && <Resumen titulo={ex + iso < .2 ? 'Casi todo subiendo el peso' : 'Ejecuciones variadas'} parts={Object.entries(datos.reg) as [string, number][]}
      texto={ex < .1 ? <>Bajar despacio (excéntrico) es lo que más protege tendones y músculos y más fuerza da. <b>Prueba a bajar en 3 segundos</b> en algún ejercicio.</> : iso < .1 ? <>Mantener la postura (isométrico) da estabilidad a las articulaciones. <b>Añade alguna plancha o aguante</b>.</> : <>Combinas subir, bajar y aguantar: así el músculo y el tendón se adaptan mejor. <b>Muy bien.</b></>}/>}
    {capOrden.length > 0 && <Resumen titulo={`Vas a mejorar sobre todo: ${capOrden[0][0].toLowerCase()}`} parts={capOrden as [string, number][]}
      texto={capOrden[0][0] === 'Fuerza' ? <>Bien para el día a día, los huesos y las articulaciones. {!datos.cap['Resistencia'] || pct(datos.cap, 'Resistencia') < .15 ? <>Un poco más de <b>resistencia</b> te dejaría más compensado.</> : null}</>
        : capOrden[0][0] === 'Hipertrofia' ? <>Ganas músculo, lo que protege tus articulaciones y acelera el metabolismo. {pct(datos.cap, 'Fuerza') < .15 ? <>Mete algo de <b>fuerza</b> (menos repeticiones, más peso).</> : null}</>
        : capOrden[0][0] === 'Resistencia' ? <>Aguantas más sin cansarte. Para equilibrar, añade algo de <b>fuerza</b> con más peso.</>
        : <>Ganas movilidad. Combínala con <b>fuerza</b> para que ese rango te sirva.</>}/>}
    {!tot(datos.lado) && !tot(datos.reg) && !capOrden.length && <p className="pv-exp" style={{ color: 'var(--gris)' }}>Cuando lleves unos cuantos entrenos, aquí te contaremos cómo entrenas y qué te conviene.</p>}
  </> })

  const n = velos.length, i = Math.min(v, n - 1), V = velos[i]
  const pasa = (k: number) => setV((i + k + n) % n)
  return (
    <>
      <main className={`capp-col capp-con-nav capp-prog3 ${V.claro ? 'claro' : ''}`} data-sin-deslizar
        onTouchStart={e => { x0.current = (e.target as HTMLElement).closest?.('.pv-chips') ? null : e.touches[0].clientX }}
        onTouchEnd={e => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(dx) > 50) pasa(dx < 0 ? 1 : -1) }}>
        <div className="pv-cab"><button type="button" onClick={() => pasa(-1)} aria-label="Anterior">‹</button><h1>{V.t}</h1><button type="button" onClick={() => pasa(1)} aria-label="Siguiente">›</button></div>
        <div className="pv-puntos">{velos.map((_, k) => <i key={k} className={k === i ? 'on' : ''} onClick={() => setV(k)}/>)}</div>
        {V.tag && <div className="pv-tag">{V.tag}</div>}
        {V.c}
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
