'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import Link from 'next/link'
import { zonaDe, ZONAS_CAMARA, esTestCamara } from '../autoTests'
import { mejorDe } from '../series'
import { capacidadPorReps } from '@/lib/capacidades'
import CromoMini, { useAlbum } from './CromoMini'
import TuPlan from './TuPlan'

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
/* MOVILIDAD NORMAL de referencia (grados, adultos; AAOS). Orientativa: cada persona es
   distinta. Se busca por zona y movimiento; el orden importa («flexión lateral» antes que
   «flexión»). Sin referencia (p. ej. extensión de rodilla = 0°) no se da porcentaje. */
const REF: Record<string, [RegExp, number][]> = {
  Hombro: [[/rotacion externa/, 90], [/rotacion interna/, 70], [/abduccion/, 180], [/extension/, 60], [/flexion/, 180]],
  Cadera: [[/rotacion externa/, 45], [/rotacion interna/, 45], [/abduccion/, 45], [/aduccion/, 30], [/extension/, 30], [/flexion/, 120]],
  Rodilla: [[/flexion/, 135]],
  Tobillo: [[/dorsiflexion/, 20], [/plantar/, 50]],
  Tronco: [[/lateral/, 30], [/rotacion/, 45], [/extension/, 25], [/flexion/, 80]],
  Cuello: [[/lateral/, 45], [/rotacion/, 70], [/extension/, 45], [/flexion/, 45]],
}
const refDe = (zona: string, n: string) => { const m = n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*\)/, ''); return (REF[zona] || []).find(([re]) => re.test(m))?.[1] || null }
/** Una medida de movilidad frente a lo normal: una barra por lado, la raya es lo normal. */
function Medidor({ fl, ref, onToca }: { fl: Fila, ref: number, onToca?: () => void }) {
  const ls = ([[fl.izq, C_IZQ, 'Izq.'], [fl.der, C_DER, 'Der.'], [fl.uno, '#fff', '']] as [P[], string, string][]).filter(([ps]) => ps.length)
  return <div className="pv-med" onClick={onToca} style={onToca ? { cursor: 'pointer' } : undefined}>
    <p><span>{fl.n}</span><small>normal ≈ {ref}°{onToca ? ' · ⤢' : ''}</small></p>
    {ls.map(([ps, col, l], k) => { const v = ps[ps.length - 1].v, pc = v / ref, ant = ps.length > 1 ? ps[0].v : null
      return <div key={k} className="l"><em style={{ color: col }}>{l || 'Tú'}</em>
        <i><b style={{ width: `${(Math.min(pc, 1.25) / 1.25) * 100}%`, background: col, animationDelay: `${k * .1}s` }}/><u style={{ left: `${100 / 1.25}%` }}/></i>
        <strong>{r1(v)}° <small>{Math.round(pc * 100)}%{ant != null ? (v > ant ? ' ↑' : v < ant ? ' ↓' : '') : ''}</small></strong></div> })}
  </div>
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
  const [zonaM, setZonaM] = useState<string | null>(null)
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
      const vacio = ancSel[k] && !conDato.some(c => c.id === ancSel[k]) ? cands.find(c => c.id === ancSel[k]) || null : null
      return { k, t, cands, conDato: conDato.map(c => c.id), ser: id ? serie(id) : null, vacio }
    })
    return { series, dias: diasSem.map(s => s.size), veces: Object.fromEntries(Object.entries(porEj).map(([id, fs]) => [id, Object.keys(fs).length])) as Record<string, number>, fuerza, anclas, semanas, lado, reg, cap, estira, masaje, aer }
  }, [d, anc, ancSel])

  // TU MOVILIDAD (cámara y centro, por zonas) y TUS TESTS (los demás tests con números).
  const ord = (l: any[]) => l.map(x => ({ f: x.f, v: x.v })).sort((x, y) => x.f.localeCompare(y.f))
  const cambio = (fl: Fila) => Math.max(...lados(fl).map(([ps]) => (ps[ps.length - 1].v - ps[0].v) / Math.max(1, Math.abs(ps[0].v))))
  const movZ = useMemo(() => {
    const g = agrupar(Array.isArray(mov) ? mov : [], true, false, () => true), out: Record<string, Fila[]> = {}
    for (const zn of Object.keys(g)) out[zn] = Object.values(g[zn].movs).map(m => ({ n: m.item.slice(0, 40), u: esGrados(m.uni) ? '°' : ' ' + m.uni, izq: ord(m.izq), der: ord(m.der), uno: ord(m.uno) }))
      .filter(fl => fl.izq.length + fl.der.length + fl.uno.length > 0)
    return out
  }, [mov]) // eslint-disable-line react-hooks/exhaustive-deps
  const valor = useMemo(() => {
    const out: Fila[] = []
    const g = agrupar(Array.isArray(tst) ? tst : [], false, false, t => !esTestCamara(t))
    for (const tn of Object.keys(g)) for (const m of Object.values(g[tn].movs)) {
      const fl: Fila = { n: `${tn.replace(/ · (fuerza|movilidad)$/i, '')} · ${m.item}`.slice(0, 44), u: esGrados(m.uni) ? '°' : m.uni ? ' ' + m.uni : '', izq: ord(m.izq), der: ord(m.der), uno: ord(m.uno) }
      if (lados(fl).length) out.push(fl)
    }
    return out.sort((x, y) => cambio(y) - cambio(x))
  }, [tst]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <><main className="capp-col capp-con-nav capp-prog3"><div className="capp-vacio">Aún no está listo. Vuelve en un rato.</div></main><Navegacion/></>
  if (!datos) return <><main className="capp-col capp-con-nav capp-prog3"><div className="capp-vacio">Un momento…</div></main><Navegacion/></>

  const s = datos.series, a4 = s.slice(0, 4).reduce((x, y) => x + y, 0), b4 = s.slice(8).reduce((x, y) => x + y, 0)
  const meta: number | null = sem?.meta || null
  const cumplidas = meta ? datos.dias.filter(x => x >= meta).length : 0
  const conAncla = datos.anclas.filter(a => a.ser)
  const fz: any = conAncla.find(a => a.ser!.id === ejF)?.ser || datos.fuerza.find(f => f.id === ejF) || conAncla[0]?.ser || datos.fuerza[0]
  const uniF = fz ? (fz.k === 'peso' || fz.k === 'rm' ? ' kg' : fz.k === 'seg' ? ' s' : '') : ''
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
  velos.push({ t: 'Tu constancia', c: <>
    <div className="pv-hero">{meta ? <><b>{cumplidas} de 12</b><span>semanas cumpliste tu meta{sem?.racha > 1 ? ` · 🔥 ${sem.racha} seguidas` : ''}</span></> : <><b>{datos.dias.reduce((x, y) => x + y, 0)}</b><span>días entrenados en 12 semanas</span></>}</div>
    <BarrasMeta vals={datos.dias} meta={meta} onToca={() => setDet({ t: 'Días que entrenaste cada semana', graf: <BarrasMeta vals={datos.dias} meta={meta}/>,
      filas: datos.semanas.map((w, k) => [w, `${datos.dias[k]} ${datos.dias[k] === 1 ? 'día' : 'días'}${meta && datos.dias[k] >= meta ? ' ✓' : ''}`] as [string, string]).reverse() })}/>
    <p className="pv-exp">{meta ? <>La línea de puntos es tu meta ({meta} {meta === 1 ? 'día' : 'días'}). En dorado, las semanas que la cumpliste.</> : <>Ponte una meta en Entreno → Mi meta de la semana y verás aquí si la cumples.</>}</p></> })
  const elegirPrueba = (a: typeof datos.anclas[number]) => setDet({ t: `Medir: ${a.t.toLowerCase()}`, filas: [],
    graf: <p className="pv-exp" style={{ marginTop: 0 }}>{a.conDato.length ? 'Elige cuál quieres ver.' : 'Aún no tienes datos de esta prueba. Elige uno para ver qué te falta.'}</p>,
    cuerpo: <div className="pv-cromos">{a.cands.map((c: any) => { const ok = a.conDato.includes(c.id)
      const v = datos.veces[c.id] || 0
      return <CromoMini key={c.id} id={c.id} alb={alb} img={c.img} n={c.n} on={a.ser?.id === c.id} pie={ok ? (a.ser?.id === c.id ? '✓ midiendo' : 'tienes datos') : v ? (a.k === 'core' ? 'sin segundos apuntados' : 'sin peso ni repeticiones') : 'aún sin hacer'}
        onClick={() => { elegirAncla(a.k, c.id); setEjF(c.id); setDet(null) }}/> })}</div> })
  // El «álbum» de sus ejercicios, para ver la gráfica de cualquiera.
  const verAlbum = () => setDet({ t: 'Tus ejercicios', filas: [], graf: <p className="pv-exp" style={{ marginTop: 0 }}>Toca uno para ver cómo has progresado.</p>,
    cuerpo: <div className="pv-cromos">{datos.fuerza.map(f => <CromoMini key={f.id} id={f.id} alb={alb} img={f.img} n={f.n} on={!!fz && fz.id === f.id}
      pie={`${datos.veces[f.id] || 0} veces`} onClick={() => { setEjF(f.id); setDet(null) }}/>)}</div> })
  const vacio = datos.anclas.find(a => a.vacio && a.vacio.id === ejF)
  const anclaDe = fz ? datos.anclas.find(a => a.ser?.id === fz.id) : undefined
  velos.push({ t: 'Tu fuerza', c: <>
    <div className="pv-anclas">{datos.anclas.map(a => { const on = vacio ? vacio.k === a.k : a.ser && fz && a.ser.id === fz.id
      return <button key={a.k} type="button" className={`${on ? 'on' : ''} ${a.ser ? '' : 'sin'}`} onClick={() => a.ser && !on ? setEjF(a.ser.id) : elegirPrueba(a)}>
        <span>{a.t}</span><b>{a.ser ? pctTxt(a.ser.ps[0], a.ser.ps[a.ser.ps.length - 1]) : '+ elegir'}</b></button> })}</div>
    {vacio ? <div className="pv-vacio">
      <b>{vacio.vacio.n}</b><p>Aún no tienes datos de este ejercicio. Hazlo en tus entrenos (2 veces o más) o autovalórate, y aquí verás cómo progresa tu fuerza.</p>
      <div><Link href={`/app/autovalorar/fuerza?e=${vacio.vacio.id}`} className="pv-link">💪 Autovalorarme con este ›</Link> · <button type="button" className="pv-mini" onClick={() => elegirPrueba(vacio)}>cambiar</button></div>
    </div> : fz ? <>
      <div className="pv-hero"><b>{pctTxt(fz.ps[0], fz.ps[fz.ps.length - 1])}</b><span>{fz.k === 'rm' ? 'más fuerza' : fz.k === 'peso' ? 'más peso' : fz.k === 'seg' ? 'más tiempo' : 'más repeticiones'} que la primera vez</span></div>
      <Area vals={fz.ps} ini="1ª vez" fin="última" uni={uniF} onToca={() => setDet({ t: fz.n, graf: <Area vals={fz.ps} ini="1ª vez" fin="última" uni={uniF} alto={220}/>,
        filas: fz.fp.map((f: string, k: number) => [dmy(f), `${fz.ps[k]}${uniF}`] as [string, string]).reverse() })}/>
      <p className="pv-exp">{anclaDe ? <>{anclaDe.t}, medido con <b>{fz.n}</b> · <button type="button" className="pv-mini" onClick={() => elegirPrueba(anclaDe)}>cambiar</button></> : <b>{fz.n}</b>}: de {fz.ps[0]}{uniF} a <b>{fz.ps[fz.ps.length - 1]}{uniF}</b>.{fz.k === 'rm' ? ' Es tu fuerza estimada: el peso que podrías mover 1 vez, calculado con tus kilos y repeticiones.' : ''}</p>
    </> : <p className="pv-exp">Estas son tus 6 pruebas de fuerza. Toca una para ver qué ejercicios sirven para medirla.</p>}
    {datos.fuerza.length > 0 && <button type="button" className="pv-otro" onClick={verAlbum}>🃏 Ver otro de tus {datos.fuerza.length} ejercicios</button>}
  </> })
  const verHist = (fl: Fila) => { const ls = lados(fl), fechas = Array.from(new Set(ls.flatMap(([ps]) => ps.map(p => p.f)))).sort().reverse()
    setDet({ t: fl.n, graf: <><div className="pv-ley"><span><i style={{ background: C_IZQ }}/>Izquierda</span><span><i style={{ background: C_DER }}/>Derecha</span></div><Historial fl={fl}/></>,
      filas: fechas.map(f => [dmy(f), ls.map(([ps, , l]) => { const x = ps.find(p => p.f === f); return x ? `${l ? l + ' ' : ''}${r1(x.v)}${fl.u}` : '' }).filter(Boolean).join(' · ')] as [string, string]) }) }
  // MOVILIDAD: 6 zonas (como las 6 pruebas de fuerza). Cada medida frente a lo normal, aunque
  // solo tenga una; al tocarla (si hay 2 o más), su historial.
  const zonas = ZONAS_CAMARA.filter(z => REF[z.zona]).map(z => {
    const fs = (movZ[z.zona] || []).map(fl => ({ fl, ref: refDe(z.zona, fl.n) })).filter(x => x.ref)
    const pcs = fs.flatMap(({ fl, ref }) => [fl.izq, fl.der, fl.uno].filter(ps => ps.length).map(ps => ps[ps.length - 1].v / (ref as number)))
    return { ...z, fs, pct: pcs.length ? Math.round((100 * pcs.reduce((a, b) => a + Math.min(b, 1.2), 0)) / pcs.length) : null } })
  const zSel = zonas.find(z => z.zona === zonaM) || zonas.find(z => z.fs.length) || zonas[0]
  velos.push({ t: 'Tu movilidad', tag: '📱 Cámara y centro', c: <>
    <div className="pv-anclas">{zonas.map(z => <button key={z.zona} type="button" className={`${z.zona === zSel.zona ? 'on' : ''} ${z.fs.length ? '' : 'sin'}`} onClick={() => setZonaM(z.zona)}>
      <span>{z.zona}</span><b>{z.pct != null ? `${z.pct}%` : '+ medir'}</b></button>)}</div>
    {zSel.fs.length ? <>
      <div key={zSel.zona}>{zSel.fs.map(({ fl, ref }) => <Medidor key={fl.n} fl={fl} ref={ref as number} onToca={lados(fl).length ? () => verHist(fl) : undefined}/>)}</div>
      <p className="pv-exp" style={{ fontSize: 12.5 }}>La raya blanca es la movilidad normal en adultos (orientativa: cada persona es distinta). El % es tu última medida frente a esa referencia.</p>
    </> : <div className="pv-vacio"><b>{zSel.zona}</b><p>Aún no tienes medidas de esta zona. Mídete con la cámara del móvil en un par de minutos.</p></div>}
    <Link href={`/app/autovalorar?test=${encodeURIComponent(zSel.test)}`} className="pv-link">📱 Medir {zSel.zona.toLowerCase()} con la cámara ›</Link></> })
  const medidas = valor.flatMap(fl => lados(fl).map(([ps]) => ps[ps.length - 1].v > ps[0].v))
  if (valor.length) velos.push({ t: 'Tus tests', tag: '🏢 En el centro', c: <>
    <div className="pv-hero"><b>{medidas.filter(Boolean).length} de {medidas.length}</b><span>medidas han mejorado</span></div>
    <div className="pv-ley"><span><i style={{ background: C_IZQ }}/>Izquierda</span><span><i style={{ background: C_DER }}/>Derecha</span></div>
    <Lados filas={valor.slice(0, 5)} onToca={verHist}/>
    <p className="pv-exp">Los tests que te hacemos en el centro (fuerza con el dinamómetro, equilibrio…), de la primera vez a la última. Toca uno para ver todas las veces.{valor.length > 5 ? ` Son los 5 que más han cambiado de ${valor.length}.` : ''}</p></> })
  velos.push({ t: 'Tu plan', tag: '🏢 Con tu entrenador', c: <TuPlan/> })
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
      // Con la posición, para que se entienda: «Flexión (de pie)», no «Flexión» a secas.
      const trozos = String(it.nombre || 'Movimiento').split('·').map(x => x.trim())
      let nom = porZona ? trozos[0] + (trozos[1] ? ` (${trozos[1].toLowerCase()})` : '') : String(it.nombre || 'Medida').trim()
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
