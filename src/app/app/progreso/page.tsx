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
import { capacidadPorReps } from '@/lib/capacidades'
import CromoMini, { useAlbum } from './CromoMini'

const ESTIRA = /estiramiento|estirar|stretch/i
const MASAJE = /masaje|roller|foam|miofascial/i
const CARDIO = /salt|comba|cuerda|burpee|escalador|jumping|trote|carrera|correr|skipping|boxeador|rodillas al pecho|bici|remo erg|el[ií]ptic|cinta|escaladora/i
/** Para qué sirve cada cosa (Tu resumen). Solo describe lo que hace; los consejos irán aparte. */
const TXT: Record<string, Record<string, string>> = {
  lado: { Bilateral: 'con los dos lados a la vez. Mueves más peso y ganas fuerza general.', Unilateral: 'a un lado cada vez. Igualas los dos lados y mejoras el equilibrio.', Alterno: 'un lado y luego el otro. Mejoras la coordinación y el ritmo, como al andar o correr.' },
  reg: { Concéntrico: 'venciendo el peso (subir, empujar, tirar). Fuerza para moverte.', Excéntrico: 'frenando el peso al bajar. Protege tendones y músculos y es donde más fuerza se gana.', Isométrico: 'aguantando quieto. Estabilidad en las articulaciones y control de la postura.', Explosivo: 'lo más rápido posible. Potencia y velocidad.', Pliométrico: 'saltos y rebotes. Potencia y reacción: los tendones devuelven la energía como un muelle.' },
  cap: { 'Fuerza máxima': '1 a 3 repeticiones muy pesadas. El máximo de fuerza que puedes dar.', Fuerza: '4 a 6 repeticiones pesadas. Más fuerza, y huesos y articulaciones más fuertes.', Hipertrofia: '7 a 12 repeticiones. Ganas músculo, que protege tus articulaciones y acelera el metabolismo.', 'Fuerza-resistencia': '13 a 20 repeticiones. Mantener la fuerza muchas veces seguidas.', Resistencia: 'más de 20 repeticiones. Aguantar mucho tiempo sin cansarte.' },
  estira: { Estático: 'mantener el estiramiento quieto. Ganas rango de movimiento y toleras mejor el estiramiento.', Dinámico: 'estirar en movimiento. Preparas músculos y articulaciones para entrenar sin perder fuerza.', FNP: 'estirar contrayendo y soltando. La forma más rápida de ganar rango.' },
  masaje: { 'Menos de 1 minuto': 'suelta la sensación de rigidez y prepara la zona para moverse, sin quitarle fuerza.', '1 a 2 minutos': 'relaja la zona y baja la sensibilidad durante un rato.', 'Más de 2 minutos': 'relajación más profunda. Mejor al final del entreno o en días de descanso.' },
  aer: { Explosivo: 'esfuerzos de menos de 15 segundos. Vía rápida sin oxígeno: potencia y velocidad.', Intenso: 'esfuerzos de 15 segundos a 2 minutos. Vía anaeróbica: aguantar esfuerzos fuertes y cortos (el ardor que notas).', Continuo: 'más de 2 minutos seguidos. Vía aeróbica: corazón, pulmones y quemar grasa; te cansas menos en el día a día.' },
}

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

/* ANIMADAS: cada vez que se llega a un velo, la gráfica se dibuja creciendo (1,2 s).
   Al tocarla se abre grande con el detalle de cada punto (Detalle). */
const DUR = '1.2s'
const ANCLAS: [string, string][] = [['empuje', 'Empuje'], ['tiron', 'Tirón'], ['rodilla', 'Rodilla'], ['cadera', 'Cadera'], ['pierna', 'Una pierna'], ['core', 'Core']]
let nId = 0
const useUid = () => { const r = useRef(''); if (!r.current) r.current = 'pv' + (++nId); return r.current }

/** Área que crece: un valor por punto, el primero y el último con su número. */
function Area({ vals, ini, fin, uni = '', alto = 160, onToca }: { vals: number[], ini: string, fin: string, uni?: string, alto?: number, onToca?: () => void }) {
  const id = useUid(), W = 300, H = alto, p = 30, n = vals.length, mx = Math.max(1, ...vals) * 1.15
  const X = (i: number) => p + (i * (W - 2 * p)) / Math.max(1, n - 1), Y = (v: number) => H - 22 - (v / mx) * (H - 44)
  const pts = vals.map((v, i) => `${X(i)},${Y(v)}`).join(' ')
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf" onClick={onToca} style={onToca ? { cursor: 'pointer' } : undefined}>
    <defs>
      <linearGradient id={id + 'g'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
      <clipPath id={id + 'c'}><rect x={0} y={0} width={0} height={H}><animate attributeName="width" from="0" to={W} dur={DUR} fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".3 .7 .4 1"/></rect></clipPath>
    </defs>
    <line x1={p} x2={W - p} y1={H - 22} y2={H - 22} stroke="rgba(255,255,255,.35)"/>
    <g clipPath={`url(#${id}c)`}>
      <path d={`M${X(0)},${H - 22} L${pts.replace(/ /g, ' L')} L${X(n - 1)},${H - 22} Z`} fill={`url(#${id}g)`}/>
      <polyline points={pts} fill="none" stroke="#fff" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round"/>
      {alto > 160 && vals.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r={3} fill="#fff"/>)}
    </g>
    <circle cx={X(0)} cy={Y(vals[0])} r={4.5} fill="#fff"/>
    <circle cx={X(n - 1)} cy={Y(vals[n - 1])} r={0} fill="#C4A444" stroke="#fff" strokeWidth={2}><animate attributeName="r" values="0;0;6.5" keyTimes="0;.85;1" dur={DUR} fill="freeze"/></circle>
    <text x={X(0)} y={Y(vals[0]) - 10} fill="#d7ecee" fontSize={11} textAnchor="start">{Math.round(vals[0] * 10) / 10}{uni}</text>
    <text x={X(n - 1)} y={Y(vals[n - 1]) - 12} fill="#fff" fontSize={14} fontWeight={800} textAnchor="end" opacity={0}>{Math.round(vals[n - 1] * 10) / 10}{uni}<animate attributeName="opacity" values="0;0;1" keyTimes="0;.85;1" dur={DUR} fill="freeze"/></text>
    <text x={p} y={H - 6} fill="#d7ecee" fontSize={10}>{ini}</text><text x={W - p} y={H - 6} fill="#d7ecee" fontSize={10} textAnchor="end">{fin}</text>
    {onToca && <text x={W - 4} y={12} fill="#d7ecee" fontSize={10} textAnchor="end">toca para ver más ⤢</text>}
  </svg>
}
/** Barras por semana con la línea de su meta; en dorado, las semanas que la cumplió. Suben al aparecer. */
function BarrasMeta({ vals, meta, onToca }: { vals: number[], meta: number | null, onToca?: () => void }) {
  const W = 300, H = 160, p = 22, n = vals.length, mx = Math.max(meta || 0, ...vals, 1) * 1.15, bw = ((W - 2 * p) / n) * .62
  const Y = (v: number) => H - p - (v / mx) * (H - 2 * p)
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf" onClick={onToca} style={onToca ? { cursor: 'pointer' } : undefined}>
    {vals.map((v, i) => { const x = p + (i * (W - 2 * p)) / n + ((W - 2 * p) / n - bw) / 2, h = Math.max(0, H - p - Y(v)), b = `${(i * .06).toFixed(2)}s`
      return <rect key={i} x={x} y={H - p} width={bw} height={0} rx={4} fill={meta && v >= meta ? '#C4A444' : 'rgba(255,255,255,.55)'}>
        <animate attributeName="y" from={H - p} to={Y(v)} begin={b} dur=".6s" fill="freeze"/><animate attributeName="height" from="0" to={h} begin={b} dur=".6s" fill="freeze"/></rect> })}
    {meta ? <line x1={p} x2={W - p} y1={Y(meta)} y2={Y(meta)} stroke="#fff" strokeDasharray="5 4" strokeWidth={1.5}/> : null}
    <line x1={p} x2={W - p} y1={H - p} y2={H - p} stroke="rgba(255,255,255,.35)"/>
    <text x={p} y={H - 6} fill="#d7ecee" fontSize={10}>hace 12 semanas</text><text x={W - p} y={H - 6} fill="#d7ecee" fontSize={10} textAnchor="end">esta</text>
    {onToca && <text x={W - 4} y={10} fill="#d7ecee" fontSize={10} textAnchor="end">toca para ver más ⤢</text>}
  </svg>
}
type P = { f: string, v: number }
type Fila = { n: string, u: string, izq: P[], der: P[], uno: P[] }
const C_IZQ = '#8EC9FF', C_DER = '#FFA45C'
const lados = (fl: Fila) => ([[fl.izq, C_IZQ, 'Izq.'], [fl.der, C_DER, 'Der.'], [fl.uno, '#fff', '']] as [P[], string, string][]).filter(([ps]) => ps.length >= 2 && ps[0].f !== ps[ps.length - 1].f)
const r1 = (x: number) => Math.round(x * 10) / 10
/** Separa dos etiquetas que caerían una encima de otra. */
const separa = (ys: number[]) => { const o = ys.slice(); if (o.length === 2 && Math.abs(o[0] - o[1]) < 12) { const m = (o[0] + o[1]) / 2, s = o[0] <= o[1] ? -1 : 1; o[0] = m + s * 6.5; o[1] = m - s * 6.5 } return o }
/** VALORACIONES: una fila por medida; izquierda (azul) y derecha (naranja) en la misma fila,
    de la primera vez a la última. Al tocar una fila, su historial entero. */
function Lados({ filas, onToca }: { filas: Fila[], onToca: (f: Fila) => void }) {
  const W = 300, RH = 66, H = 8 + filas.length * RH, xa = 58, xb = W - 66
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
    {filas.map((fl, i) => { const ls = lados(fl), top = 8 + i * RH, ya0 = top + 40
      const vs = ls.flatMap(([ps]) => [ps[0].v, ps[ps.length - 1].v]), mn = Math.min(...vs), mx = Math.max(...vs)
      const Y = (v: number) => mx === mn ? ya0 : ya0 + 13 - ((v - mn) / (mx - mn)) * 26
      const ia = separa(ls.map(([ps]) => Y(ps[0].v))), ib = separa(ls.map(([ps]) => Y(ps[ps.length - 1].v)))
      return <g key={i} onClick={() => onToca(fl)} style={{ cursor: 'pointer' }}>
        <rect x={0} y={top} width={W} height={RH - 4} fill="transparent"/>
        <text x={xa} y={top + 13} fill="#fff" fontSize={11.5} fontWeight={700}>{fl.n}</text>
        <text x={W - 4} y={top + 13} fill="#d7ecee" fontSize={10} textAnchor="end">ver historial ›</text>
        {ls.map(([ps, col], k) => { const a = ps[0], b = ps[ps.length - 1], y1 = Y(a.v), y2 = Y(b.v), bg = `${(i * .15 + k * .1).toFixed(2)}s`
          return <g key={k}>
            <line x1={xa} y1={y1} x2={xa} y2={y1} stroke={col} strokeWidth={3} strokeLinecap="round"><animate attributeName="x2" from={xa} to={xb} begin={bg} dur=".8s" fill="freeze"/><animate attributeName="y2" from={y1} to={y2} begin={bg} dur=".8s" fill="freeze"/></line>
            <circle cx={xa} cy={y1} r={4} fill={col}/>
            <circle cx={xb} cy={y2} r={0} fill={col} stroke="#fff" strokeWidth={1.5}><animate attributeName="r" from="0" to="5.5" begin={`${(i * .15 + k * .1 + .7).toFixed(2)}s`} dur=".25s" fill="freeze"/></circle>
            <text x={xa - 8} y={ia[k] + 4} fill={col} fontSize={11} fontWeight={700} textAnchor="end">{r1(a.v)}{fl.u}</text>
            <text x={xb + 10} y={ib[k] + 4} fill={col} fontSize={12.5} fontWeight={800}>{r1(b.v)}{fl.u}</text>
          </g> })}
      </g> })}
  </svg>
}
/** Historial completo de una medida: todas las fechas, un color por lado. */
function Historial({ fl }: { fl: Fila }) {
  const ls = lados(fl), fechas = Array.from(new Set(ls.flatMap(([ps]) => ps.map(p => p.f)))).sort()
  const W = 300, H = 200, p = 34, vs = ls.flatMap(([ps]) => ps.map(x => x.v)), mn = Math.min(...vs), mx = Math.max(...vs), pad = (mx - mn) * .15 || 1
  const X = (f: string) => p + (fechas.indexOf(f) * (W - 2 * p)) / Math.max(1, fechas.length - 1), Y = (v: number) => H - 28 - ((v - mn + pad) / (mx - mn + 2 * pad)) * (H - 50)
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
    <line x1={p} x2={W - p} y1={H - 28} y2={H - 28} stroke="rgba(255,255,255,.35)"/>
    {ls.map(([ps, col], k) => <g key={k}>
      <polyline points={ps.map(x => `${X(x.f)},${Y(x.v)}`).join(' ')} fill="none" stroke={col} strokeWidth={2.5} strokeLinejoin="round"/>
      {ps.map((x, j) => <circle key={j} cx={X(x.f)} cy={Y(x.v)} r={4} fill={col}/>)}
    </g>)}
    <text x={p} y={H - 10} fill="#d7ecee" fontSize={10}>{dmy(fechas[0])}</text><text x={W - p} y={H - 10} fill="#d7ecee" fontSize={10} textAnchor="end">{dmy(fechas[fechas.length - 1])}</text>
  </svg>
}
const COL_R = ['#F2C14E', '#FF8A65', '#FFFFFF', '#9BE7C4', '#C9B8FF']
function Donut({ parts }: { parts: [string, number][] }) {
  const tot = parts.reduce((s, p) => s + p[1], 0) || 1, r = 34, c = 2 * Math.PI * r
  let off = 0
  return <svg viewBox="0 0 92 92" width={88} height={88}>{parts.map(([n, v], i) => { const L = Math.max(0, (c * v) / tot - 2), el = v > 0 ? <circle key={n} cx={46} cy={46} r={r} fill="none" stroke={COL_R[i % COL_R.length]} strokeWidth={13} strokeDasharray={`0 ${c}`} strokeDashoffset={-off} transform="rotate(-90 46 46)"><animate attributeName="stroke-dasharray" from={`0 ${c}`} to={`${L} ${c - L}`} dur="1s" fill="freeze"/><title>{n}: {Math.round((100 * v) / tot)}%</title></circle> : null; off += (c * v) / tot; return el })}</svg>
}
/** RESUMEN: qué está trabajando y para qué sirve. Solo lo que hace (aunque sea un 5 %). */
function Resumen({ titulo, parts, txt }: { titulo: string, parts: [string, number][], txt: Record<string, string> }) {
  const tot = parts.reduce((s, p) => s + p[1], 0) || 1, ps = parts.filter(p => p[1] > 0).sort((a, b) => b[1] - a[1])
  return <div className="pv-rs"><Donut parts={ps}/><div><h3>{titulo}</h3>
    {ps.map(([n, v], i) => <p key={n}><i style={{ background: COL_R[i % COL_R.length] }}/><b>{Math.max(1, Math.round((100 * v) / tot))} % {n.toLowerCase()}:</b> {txt[n] || ''}</p>)}
  </div></div>
}
/** Lo que sale al tocar una gráfica: grande y con el dato de cada punto. */
type Det = { t: string, graf: React.ReactNode, filas: [string, string][], cuerpo?: React.ReactNode, pie?: React.ReactNode }
function Detalle({ d, cerrar }: { d: Det, cerrar: () => void }) {
  return <div className="pv-det" onClick={e => { if (e.target === e.currentTarget) cerrar() }}>
    <div className="pv-det-c">
      <div className="pv-det-cab"><b>{d.t}</b><button type="button" onClick={cerrar} aria-label="Cerrar">✕</button></div>
      {d.graf}
      {d.cuerpo}
      <div className="pv-det-filas">{d.filas.map(([a, b], i) => <div key={i}><span>{a}</span><b>{b}</b></div>)}</div>
      {d.pie}
    </div>
  </div>
}

export default function Progreso() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [sem, setSem] = useState<any>(null)
  const [mov, setMov] = useState<any[] | null>(() => guardado('app_mi_movilidad') ?? null)
  const [tst, setTst] = useState<any[] | null>(() => guardado('app_mis_tests') ?? null)
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  const alb = useAlbum()
  const [anc, setAnc] = useState<any>(() => guardado('app_anclas') ?? null)
  // Con qué ejercicio mide cada prueba, si la persona eligió uno (se recuerda en este móvil).
  const [ancSel, setAncSel] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem('sie_anclas') || '{}') } catch { return {} } })
  const elegirAncla = (k: string, id: string) => { const n = { ...ancSel, [k]: id }; setAncSel(n); try { localStorage.setItem('sie_anclas', JSON.stringify(n)) } catch { /* sin almacenamiento */ } }
  const [error, setError] = useState(false)
  const [v, setV] = useState(0)
  const [ejF, setEjF] = useState<string | null>(null)
  const [det, setDet] = useState<Det | null>(null)
  const x0 = useRef<number | null>(null)
  useEffect(() => {
    rpc('app_mi_progreso').then(({ data, error }) => { if (error) setError(true); else setD(data || { registros: [], ejercicios: {} }) })
    rpc('app_mi_semana').then(({ data }) => setSem(data || null))
    rpc('app_mi_movilidad').then(({ data, error }) => { if (!error) setMov((data as any[]) || []) })
    rpc('app_mis_tests').then(({ data, error }) => { if (!error) setTst((data as any[]) || []) })
    rpc('app_opciones').then(({ data }) => setOpc(data || null))
    rpc('app_anclas').then(({ data, error }) => { if (!error) setAnc(data || null) })
  }, [])

  const datos = useMemo(() => {
    if (!d) return null
    const hoy = dia(d.hoy || new Date().toISOString().slice(0, 10)), semDe = (f: string) => Math.floor((hoy - dia(f)) / 6048e5)
    const series = Array(12).fill(0), diasSem: Set<string>[] = Array.from({ length: 12 }, () => new Set<string>())
    const porEj: Record<string, Record<string, { peso: number, reps: number, seg: number, rm: number }>> = {}
    const lado: Record<string, number> = {}, reg: Record<string, number> = {}, cap: Record<string, number> = {}
    const estira: Record<string, number> = {}, masaje: Record<string, number> = {}, aer: Record<string, number> = {}
    const suma = (o: Record<string, number>, k: string, n: number) => { if (k) o[k] = (o[k] || 0) + n }
    for (const r of d.registros || []) {
      const s = semDe(r.f), m = mejorDe(r.s)
      if (s >= 0 && s < 12) { series[11 - s] += m.n; diasSem[11 - s].add(r.f) }
      const e = (porEj[r.e] ||= {}), a = e[r.f] || { peso: 0, reps: 0, seg: 0, rm: 0 }
      e[r.f] = { peso: Math.max(a.peso, m.peso), reps: Math.max(a.reps, m.reps), seg: Math.max(a.seg, m.seg), rm: Math.max(a.rm, m.rm) }
      if (s < 13) {
        // Cada serie cuenta en su rosco: estiramientos, masajes, aeróbico o el resto (fuerza).
        const nom = String(d.ejercicios?.[r.e]?.n || '')
        if (ESTIRA.test(nom)) suma(estira, /fnp|pnf|contrac/i.test(nom) ? 'FNP' : /din[aá]mic|bal[ai]nc|activ/i.test(nom) ? 'Dinámico' : 'Estático', m.n)
        else if (MASAJE.test(nom)) suma(masaje, m.seg > 120 ? 'Más de 2 minutos' : m.seg >= 60 ? '1 a 2 minutos' : 'Menos de 1 minuto', m.n)
        else if (CARDIO.test(nom) && !/abdominal|crunch/i.test(nom)) { const t = m.seg || m.reps * 3; suma(aer, t > 120 ? 'Continuo' : t >= 15 ? 'Intenso' : 'Explosivo', m.n) }
        else {
          const L = String(r.l || '').toLowerCase()
          suma(lado, /alter/.test(L) ? 'Alterno' : /uni/.test(L) ? 'Unilateral' : L ? 'Bilateral' : '', m.n)
          const R = String(r.r || '').toLowerCase()
          suma(reg, /exc/.test(R) ? 'Excéntrico' : /iso|est[aá]t/.test(R) ? 'Isométrico' : /plio/.test(R) ? 'Pliométrico' : /explo/.test(R) ? 'Explosivo' : /conc|din/.test(R) ? 'Concéntrico' : '', m.n)
          const c = String(r.c || capacidadPorReps(m.reps)).toLowerCase()
          suma(cap, /m[aá]x/.test(c) ? 'Fuerza máxima' : /fuerza.?resist/.test(c) ? 'Fuerza-resistencia' : /fuerza/.test(c) ? 'Fuerza' : /hiper/.test(c) ? 'Hipertrofia' : /resist/.test(c) ? 'Resistencia' : '', m.n)
        }
      }
    }
    // Fuerza: los ejercicios con más días con peso (o repeticiones, o segundos).
    const fuerza = Object.entries(porEj).map(([id, fs]) => {
      const fechas = Object.keys(fs).sort()
      const k: 'peso' | 'reps' | 'seg' | 'rm' = fechas.filter(f => fs[f].peso > 0).length >= 2 ? 'peso' : fechas.filter(f => fs[f].reps > 0).length >= 2 ? 'reps' : 'seg'
      const fp = fechas.filter(f => fs[f][k] > 0), ps = fp.map(f => fs[f][k])
      return { id, n: d.ejercicios?.[id]?.n || 'Ejercicio', img: d.ejercicios?.[id]?.img || null, k, ps, fp }
    }).filter(x => x.ps.length >= 2 && !ESTIRA.test(x.n) && !MASAJE.test(x.n)).sort((a, b) => (b.k === 'peso' ? 1 : 0) - (a.k === 'peso' ? 1 : 0) || b.ps.length - a.ps.length)
    // Para el detalle: de qué día a qué día va cada una de las 12 semanas.
    const semanas = Array.from({ length: 12 }, (_, i) => { const s = 11 - i, ini = new Date(hoy - (s * 7 + 6) * 864e5), fin = new Date(hoy - s * 7 * 864e5)
      const t = (x: Date) => x.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''); return s === 0 ? 'Esta semana' : `${t(ini)} – ${t(fin)}` })
    // EJERCICIOS ANCLA: de cada patrón, el ejercicio de la lista que más ha hecho. Con peso se
    // compara la fuerza estimada (el peso que podría mover 1 vez); sin peso, repeticiones o segundos.
    const anclas = ANCLAS.map(([k, t]) => {
      const cands: any[] = Array.isArray(anc?.[k]) ? anc[k] : []
      // Qué mide cada prueba: el core, segundos; el resto, fuerza estimada si hay peso y, si no, repeticiones.
      const serie = (id: string) => {
        const fs = porEj[id]; if (!fs) return null
        const fechas = Object.keys(fs).sort(), cuenta = (q: 'rm' | 'reps' | 'seg') => fechas.filter(f => fs[f][q] > 0).length
        const q: 'rm' | 'reps' | 'seg' = k === 'core' ? 'seg' : cuenta('rm') >= 2 ? 'rm' : 'reps'
        const fp = fechas.filter(f => fs[f][q] > 0), ps = fp.map(f => Math.round(fs[f][q] * 10) / 10)
        return ps.length >= 2 ? { id, n: d.ejercicios?.[id]?.n || 'Ejercicio', k: q, ps, fp } : null
      }
      const conDato = cands.filter(c => serie(c.id)).sort((x, y) => Object.keys(porEj[y.id]).length - Object.keys(porEj[x.id]).length)
      const id = conDato.some(c => c.id === ancSel[k]) ? ancSel[k] : conDato[0]?.id
      return { k, t, cands, conDato: conDato.map(c => c.id), ser: id ? serie(id) : null }
    })
    return { series, dias: diasSem.map(s => s.size), veces: Object.fromEntries(Object.entries(porEj).map(([id, fs]) => [id, Object.keys(fs).length])) as Record<string, number>, fuerza, anclas, semanas, lado, reg, cap, estira, masaje, aer }
  }, [d, anc, ancSel])

  // Sus valoraciones (movilidad y tests con números): una fila por medida, con sus lados.
  const valor = useMemo(() => {
    const out: Fila[] = []
    const g = { ...agrupar(Array.isArray(mov) ? mov : [], true, false, () => true), ...agrupar(Array.isArray(tst) ? tst : [], false, false, () => true) }
    const ord = (l: any[]) => l.map(x => ({ f: x.f, v: x.v })).sort((x, y) => x.f.localeCompare(y.f))
    for (const zn of Object.keys(g)) for (const m of Object.values(g[zn].movs)) {
      const fl: Fila = { n: m.item.slice(0, 30), u: esGrados(m.uni) ? '°' : m.uni ? ' ' + m.uni : '', izq: ord(m.izq), der: ord(m.der), uno: ord(m.uno) }
      if (lados(fl).length) out.push(fl)
    }
    const cambio = (fl: Fila) => Math.max(...lados(fl).map(([ps]) => (ps[ps.length - 1].v - ps[0].v) / Math.max(1, Math.abs(ps[0].v))))
    return out.sort((x, y) => cambio(y) - cambio(x))
  }, [mov, tst])

  if (error) return <><main className="capp-col capp-con-nav capp-prog3"><div className="capp-vacio">Aún no está listo. Vuelve en un rato.</div></main><Navegacion/></>
  if (!datos) return <><main className="capp-col capp-con-nav capp-prog3"><div className="capp-vacio">Un momento…</div></main><Navegacion/></>

  const s = datos.series, a4 = s.slice(0, 4).reduce((x, y) => x + y, 0), b4 = s.slice(8).reduce((x, y) => x + y, 0)
  const meta: number | null = sem?.meta || null
  const cumplidas = meta ? datos.dias.filter(x => x >= meta).length : 0
  const conAncla = datos.anclas.filter(a => a.ser)
  const fz: any = conAncla.find(a => a.ser!.id === ejF)?.ser || datos.fuerza.find(f => f.id === ejF) || conAncla[0]?.ser || datos.fuerza[0]
  const uniF = fz ? (fz.k === 'peso' || fz.k === 'rm' ? ' kg' : fz.k === 'seg' ? ' s' : '') : ''
  const pagado = opc?.solo_app === true
  const tot = (o: Record<string, number>) => Object.values(o).reduce((x, y) => x + y, 0)
  const pct = (o: Record<string, number>, k: string) => tot(o) ? (o[k] || 0) / tot(o) : 0

  const velos: { t: string, tag?: string, claro?: boolean, c: React.ReactNode }[] = []
  velos.push({ t: 'Tu evolución', c: <>
    <div className="pv-hero"><b>{a4 > 0 && b4 > 0 ? pctTxt(a4, b4) : `${s[11]}`}</b><span>{a4 > 0 && b4 > 0 ? (b4 >= a4 ? 'entrenas más que hace 3 meses' : 'menos que hace 3 meses: ¡a por ello!') : 'series esta semana'}</span></div>
    <Area vals={s} ini="hace 12 semanas" fin="esta semana" onToca={() => setDet({ t: 'Lo que entrenaste cada semana', graf: <Area vals={s} ini="hace 12 semanas" fin="esta semana" alto={220}/>,
      filas: datos.semanas.map((w, k) => [w, datos.dias[k] ? `${datos.dias[k]} ${datos.dias[k] === 1 ? 'día' : 'días'} · ${s[k]} series` : '—'] as [string, string]).reverse() })}/>
    <p className="pv-exp">Cada punto es todo lo que trabajaste esa semana (series). {b4 >= a4 ? <b>Va hacia arriba: estás progresando.</b> : 'Si sube, estás progresando.'}</p></> })
  /* Elegir con qué ejercicio se mide una prueba: sus ejercicios en cromos; los que ya ha hecho
     se pueden elegir, los demás dicen que los haga para empezar a medir. */
  const elegirPrueba = (a: typeof datos.anclas[number]) => setDet({ t: `Medir: ${a.t.toLowerCase()}`, filas: [],
    graf: <p className="pv-exp" style={{ marginTop: 0 }}>{a.conDato.length ? 'Elige con cuál quieres ver tu progreso.' : 'Aún no tienes datos. Haz uno de estos en tus entrenos (2 veces o más) o autovalórate abajo, y aquí verás cómo progresa tu fuerza.'}</p>,
    cuerpo: <div className="pv-cromos">{a.cands.map((c: any) => { const ok = a.conDato.includes(c.id)
      const v = datos.veces[c.id] || 0
      return <CromoMini key={c.id} id={c.id} alb={alb} img={c.img} n={c.n} on={a.ser?.id === c.id} pie={ok ? (a.ser?.id === c.id ? '✓ midiendo' : 'tienes datos') : v ? (a.k === 'core' ? 'sin segundos apuntados' : 'sin peso ni repeticiones') : 'aún sin hacer'}
        onClick={() => { if (ok) { elegirAncla(a.k, c.id); setEjF(c.id); setDet(null) } else window.location.href = `/app/progreso/medir?k=${a.k}&e=${c.id}` }}/> })}</div>, pie: <Link href={`/app/progreso/medir?k=${a.k}`} className="pv-autov">💪 Autovalorar mi fuerza ({a.t.toLowerCase()})</Link> })
  // El «álbum» de sus ejercicios, para ver la gráfica de cualquiera.
  const verAlbum = () => setDet({ t: 'Tus ejercicios', filas: [], graf: <p className="pv-exp" style={{ marginTop: 0 }}>Toca uno para ver cómo has progresado.</p>,
    cuerpo: <div className="pv-cromos">{datos.fuerza.map(f => <CromoMini key={f.id} id={f.id} alb={alb} img={f.img} n={f.n} on={!!fz && fz.id === f.id}
      pie={`${datos.veces[f.id] || 0} veces`} onClick={() => { setEjF(f.id); setDet(null) }}/>)}</div> })
  const anclaDe = fz ? datos.anclas.find(a => a.ser?.id === fz.id) : undefined
  velos.push({ t: 'Tu fuerza', c: <>
    <div className="pv-anclas">{datos.anclas.map(a => { const on = a.ser && fz && a.ser.id === fz.id
      return <button key={a.k} type="button" className={`${on ? 'on' : ''} ${a.ser ? '' : 'sin'}`} onClick={() => a.ser && !on ? setEjF(a.ser.id) : elegirPrueba(a)}>
        <span>{a.t}</span><b>{a.ser ? pctTxt(a.ser.ps[0], a.ser.ps[a.ser.ps.length - 1]) : '+ elegir'}</b></button> })}</div>
    {fz ? <>
      <div className="pv-hero"><b>{pctTxt(fz.ps[0], fz.ps[fz.ps.length - 1])}</b><span>{fz.k === 'rm' ? 'más fuerza' : fz.k === 'peso' ? 'más peso' : fz.k === 'seg' ? 'más tiempo' : 'más repeticiones'} que la primera vez</span></div>
      <Area vals={fz.ps} ini="1ª vez" fin="última" uni={uniF} onToca={() => setDet({ t: fz.n, graf: <Area vals={fz.ps} ini="1ª vez" fin="última" uni={uniF} alto={220}/>,
        filas: fz.fp.map((f: string, k: number) => [dmy(f), `${fz.ps[k]}${uniF}`] as [string, string]).reverse() })}/>
      <p className="pv-exp">{anclaDe ? <>{anclaDe.t}, medido con <b>{fz.n}</b> · <button type="button" className="pv-mini" onClick={() => elegirPrueba(anclaDe)}>cambiar</button></> : <b>{fz.n}</b>}: de {fz.ps[0]}{uniF} a <b>{fz.ps[fz.ps.length - 1]}{uniF}</b>.{fz.k === 'rm' ? ' Es tu fuerza estimada: el peso que podrías mover 1 vez, calculado con tus kilos y repeticiones.' : ''}</p>
    </> : <p className="pv-exp">Estas son tus 6 pruebas de fuerza. Toca una para ver qué ejercicios sirven para medirla.</p>}
    {datos.fuerza.length > 0 && <button type="button" className="pv-otro" onClick={verAlbum}>🃏 Ver otro de tus {datos.fuerza.length} ejercicios</button>}
  </> })
  velos.push({ t: 'Tu constancia', c: <>
    <div className="pv-hero">{meta ? <><b>{cumplidas} de 12</b><span>semanas cumpliste tu meta{sem?.racha > 1 ? ` · 🔥 ${sem.racha} seguidas` : ''}</span></> : <><b>{datos.dias.reduce((x, y) => x + y, 0)}</b><span>días entrenados en 12 semanas</span></>}</div>
    <BarrasMeta vals={datos.dias} meta={meta} onToca={() => setDet({ t: 'Días que entrenaste cada semana', graf: <BarrasMeta vals={datos.dias} meta={meta}/>,
      filas: datos.semanas.map((w, k) => [w, `${datos.dias[k]} ${datos.dias[k] === 1 ? 'día' : 'días'}${meta && datos.dias[k] >= meta ? ' ✓' : ''}`] as [string, string]).reverse() })}/>
    <p className="pv-exp">{meta ? <>La línea de puntos es tu meta ({meta} {meta === 1 ? 'día' : 'días'}). En dorado, las semanas que la cumpliste.</> : <>Ponte una meta en Entreno → Mi meta de la semana y verás aquí si la cumples.</>}</p></> })
  const medidas = valor.flatMap(fl => lados(fl).map(([ps]) => ps[ps.length - 1].v > ps[0].v))
  const verHist = (fl: Fila) => { const ls = lados(fl), fechas = Array.from(new Set(ls.flatMap(([ps]) => ps.map(p => p.f)))).sort().reverse()
    setDet({ t: fl.n, graf: <><div className="pv-ley"><span><i style={{ background: C_IZQ }}/>Izquierda</span><span><i style={{ background: C_DER }}/>Derecha</span></div><Historial fl={fl}/></>,
      filas: fechas.map(f => [dmy(f), ls.map(([ps, , l]) => { const x = ps.find(p => p.f === f); return x ? `${l ? l + ' ' : ''}${r1(x.v)}${fl.u}` : '' }).filter(Boolean).join(' · ')] as [string, string]) }) }
  if (valor.length) velos.push({ t: 'Tus valoraciones', tag: '🏢 Centro y cámara', c: <>
    <div className="pv-hero"><b>{medidas.filter(Boolean).length} de {medidas.length}</b><span>medidas han mejorado</span></div>
    <div className="pv-ley"><span><i style={{ background: C_IZQ }}/>Izquierda</span><span><i style={{ background: C_DER }}/>Derecha</span></div>
    <Lados filas={valor.slice(0, 5)} onToca={verHist}/>
    <p className="pv-exp">De la primera vez que se midió a la última. Toca una medida para ver todas las veces.{valor.length > 5 ? ` Son las 5 que más han cambiado de ${valor.length}.` : ''}</p></> })
  velos.push({ t: 'Tu plan', tag: '⭐ Entreno a distancia', c: pagado
    ? <><div className="pv-hero"><b>Tu camino</b><span>tu entrenador te sigue desde el centro</span></div><Link href="/app/camino" className="pv-link">Ir a mi camino ›</Link></>
    : <><div className="pv-bloq"><Area vals={[10, 12, 13, 15, 16, 18]} ini="inicio" fin="hoy"/></div>
      <p className="pv-exp"><b>🔒 Con el entreno a distancia</b> verás aquí tu plan, tus fases y cómo progresas con tu entrenador.</p>
      <Link href="/app/casa" className="pv-link">Saber más ›</Link></> })
  const roscos: [string, Record<string, number>, string][] = [['Cómo usas los lados', datos.lado, 'lado'], ['Cómo mueves el peso', datos.reg, 'reg'], ['Qué fuerza desarrollas', datos.cap, 'cap'],
    ['Cómo estiras', datos.estira, 'estira'], ['Tus masajes', datos.masaje, 'masaje'], ['Tu trabajo aeróbico', datos.aer, 'aer']]
  const conDatos = roscos.filter(([, o]) => tot(o) > 0)
  velos.push({ t: 'Tu resumen', c: <>
    <p className="pv-exp" style={{ marginTop: 0 }}>Lo que has entrenado en las últimas 12 semanas y qué estímulo recibe tu cuerpo con cada cosa.</p>
    {conDatos.map(([t, o, k]) => <Resumen key={k} titulo={t} parts={Object.entries(o) as [string, number][]} txt={TXT[k]}/>)}
    {!conDatos.length && <p className="pv-exp">Cuando lleves unos cuantos entrenos, aquí te contaremos cómo entrenas.</p>}
  </> })

  const n = velos.length, i = Math.min(v, n - 1), V = velos[i]
  const pasa = (k: number) => setV((i + k + n) % n)
  return (
    <>
      <main className={`capp-col capp-con-nav capp-prog3 ${V.claro ? 'claro' : ''}`} data-sin-deslizar
        onTouchStart={e => { x0.current = (e.target as HTMLElement).closest?.('.pv-chips, .pv-det') ? null : e.touches[0].clientX }}
        onTouchEnd={e => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(dx) > 50) pasa(dx < 0 ? 1 : -1) }}>
        <div className="pv-cab"><button type="button" onClick={() => pasa(-1)} aria-label="Anterior">‹</button><h1>{V.t}</h1><button type="button" onClick={() => pasa(1)} aria-label="Siguiente">›</button></div>
        <div className="pv-puntos">{velos.map((_, k) => <i key={k} className={k === i ? 'on' : ''} onClick={() => setV(k)}/>)}</div>
        {V.tag && <div className="pv-tag">{V.tag}</div>}
        <div key={`${i}-${fz?.id || ''}`}>{V.c}</div>
        {det && <Detalle d={det} cerrar={() => setDet(null)}/>}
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
      let nom = porZona ? String(it.nombre || 'Movimiento').split('·')[0].trim() : String(it.nombre || 'Medida').trim()
      // El lado viene en el resultado (derecho, der, d…) o escrito en el nombre («Flexión Izq.»).
      const ld = String(r.lado || '').toLowerCase().trim()
      let lado = ld.startsWith('d') ? 'der' : ld.startsWith('i') ? 'izq' : ''
      const reI = /\s*\(?\b(izq(uierd[oa])?|izda)\b\.?\)?/i, reD = /\s*\(?\b(der(ech[oa])?|dcha)\b\.?\)?/i
      if (reI.test(nom)) { if (!lado) lado = 'izq'; nom = nom.replace(reI, '').trim() }
      else if (reD.test(nom)) { if (!lado) lado = 'der'; nom = nom.replace(reD, '').trim() }
      const gg = g[clave] || (g[clave] = { ico: z ? z.ico : icoDe(clave), zona: z ? z.zona : null, movs: {} })
      const m = gg.movs[nom] || (gg.movs[nom] = { item: nom, ref: null, uni, der: [], izq: [], uno: [] })
      const u = num(it.umbral); if (isFinite(u)) m.ref = u
      if (uni) m.uni = uni
      const p = { f: r.fecha, v, cli: r.origen === 'cliente' }
      ;(lado === 'der' ? m.der : lado === 'izq' ? m.izq : m.uno).push(p)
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
