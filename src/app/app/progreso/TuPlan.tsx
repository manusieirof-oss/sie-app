'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { rpc, guardado } from '../rapido'
import { mejorDe } from '../series'
import { PATRONES, patronesDe } from '../calcProgreso'
import { principalDe, faseEn, enEvaluacion, tramos, type Asignacion } from '@/lib/sistemas'

/* TU PLAN (Progreso, velo 5; maqueta del 21 dic). Para los clientes del centro y los de
   pago: su ciclo y su fase (calculada como en SIE, lib/sistemas), qué trabaja ahora, lo
   próximo y cómo va la fase. Sin ciclo: sus objetivos, sesiones y citas. Sin nada de
   eso, bloqueado (entreno a distancia). Datos: app_mi_plan() (sql/app-67). */
const D = (f: string) => new Date(f + 'T12:00:00').getTime()
const corta = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
const sumar = (f: string, n: number) => new Date(D(f) + n * 864e5).toISOString().slice(0, 10)
const dentro = (dias: number) => dias <= 0 ? 'hoy' : dias === 1 ? 'mañana' : dias < 14 ? `en ${dias} días` : `en ${Math.round(dias / 7)} semanas`

/** Una bola de objetivo, como en la ficha del centro: su imagen o su inicial; apagada si ya está logrado. */
function Bola({ o }: { o: any }) {
  return <div className={`pv-bola ${o.logrado ? 'log' : ''}`}>
    <span className="b">{o.img ? <img src={o.img} alt=""/> : <b>{String(o.n || '?').trim().charAt(0).toUpperCase()}</b>}</span>
    <small>{o.n}{o.logrado ? ' ✓' : ''}</small></div>
}
/** Barras tumbadas que crecen al aparecer. */
function Barras({ items, suf = 'series' }: { items: [string, number][], suf?: string }) {
  const mx = Math.max(1, ...items.map(x => x[1]))
  return <div className="pv-hb">{items.map(([n, v], i) => <div key={n}><span>{n}</span><i><em style={{ width: `${(100 * v) / mx}%`, animationDelay: `${i * .06}s` }}/></i><b>{v} {suf}</b></div>)}</div>
}
const TIPOS: [string, string][] = [['pat', 'Patrones'], ['mus', 'Músculos'], ['art', 'Articulaciones'], ['mat', 'Material']]

/* LO QUE ENTRENAS (últimos 3 meses): patrones de movimiento, músculos, articulaciones y
   material, por las etiquetas de los ejercicios. Datos: app_mi_progreso (sql/app-68). */
function LoQueEntrenas() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [tipo, setTipo] = useState('pat')
  useEffect(() => { rpc('app_mi_progreso').then(({ data }) => { if (data) setD(data) }) }, [])
  if (!d) return null
  const hoy = D(d.hoy || new Date().toISOString().slice(0, 10))
  const cur: Record<string, Record<string, number>> = { pat: {}, mus: {}, art: {}, mat: {} }, prev: Record<string, number> = {}
  let total = 0
  for (const r of d.registros || []) {
    const t = (hoy - D(r.f)) / 864e5, info = d.ejercicios?.[r.e]; if (!info || t > 180) continue
    const n = mejorDe(r.s).n, pats = patronesDe(info.mus || [])
    if (t > 90) { for (const k of pats) prev[k] = (prev[k] || 0) + n; continue }
    total += n
    for (const k of pats) cur.pat[k] = (cur.pat[k] || 0) + n
    for (const k of info.mus || []) cur.mus[k] = (cur.mus[k] || 0) + n
    for (const k of info.art || []) cur.art[k] = (cur.art[k] || 0) + n
    const mats: string[] = info.mat?.length ? info.mat : ['Sin material (tu cuerpo)']
    for (const k of mats) cur.mat[k] = (cur.mat[k] || 0) + n
  }
  if (!total) return null
  const top = (o: Record<string, number>, n = 8) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n) as [string, number][]
  const pats = PATRONES.map(x => [x.t.split(' · ')[0], cur.pat[x.k] || 0, prev[x.k] || 0, x.k] as [string, number, number, string])
  return <>
    <h4 className="pv-h4">Lo que entrenas · últimos 3 meses</h4>
    <p className="pv-exp" style={{ marginTop: 0 }}><b>{total} series</b> en total. Mira con qué trabajas más:</p>
    <div className="pv-chips" style={{ marginTop: 8 }}>{TIPOS.map(([k, t]) => <button key={k} type="button" className={tipo === k ? 'on' : ''} onClick={() => setTipo(k)}>{t}</button>)}</div>
    <div key={tipo}>{tipo === 'pat'
      ? <><div className="pv-hb">{pats.map(([n, c, pv], i) => { const mx = Math.max(1, ...pats.map(x => Math.max(x[1], x[2])))
          return <div key={n}><span>{n}</span><i><em style={{ width: `${(100 * c) / mx}%`, animationDelay: `${i * .06}s` }}/><u style={{ left: `${(100 * pv) / mx}%` }}/></i><b>{c}{pv ? <small> {c >= pv ? '↑' : '↓'}</small> : null}</b></div> })}</div>
        <p className="pv-exp" style={{ fontSize: 12.5 }}>Series de cada patrón. La rayita blanca es lo que hacías los 3 meses anteriores.</p></>
      : <Barras items={top(cur[tipo])}/>}</div>
  </>
}

export default function TuPlan() {
  const [p, setP] = useState<any>(() => guardado('app_mi_plan') ?? null)
  const [err, setErr] = useState(false)
  useEffect(() => { rpc('app_mi_plan').then(({ data, error }) => { if (error) setErr(true); else setP(data || null) }) }, [])
  if (err) return <p className="pv-exp">Aún no está listo. Vuelve en un rato.</p>
  if (!p) return <p className="pv-exp">Un momento…</p>

  const hoy: string = p.hoy
  const a = principalDe((p.ciclos || []) as Asignacion[])
  const s: any = a?.sistema
  const fases: any[] = s?.fases || []
  const t = a && s ? faseEn(s, a, hoy) : null
  const i = t ? fases.findIndex(f => f.id === t.fase.id) : -1
  const fase: any = i >= 0 ? fases[i] : null
  // Hasta cuándo dura la fase y cuándo se evalúa o se cambia.
  const tr = a && s && fase ? tramos(s, a).find(x => x.fase.id === fase.id) : null
  const ev = a && s && s.progresion === 'objetivos' ? enEvaluacion(s, a, hoy) : null
  const desde = (ev?.desde || tr?.desde || t?.desde || null) as string | null
  const hasta = (tr?.hasta || null) as string | null
  const cambio = ev?.toca || (hasta && i < fases.length - 1 ? sumar(hasta, 1) : null)
  const semana = desde ? Math.floor((D(hoy) - D(desde)) / 6048e5) + 1 : null
  const semanas = desde && hasta ? Math.ceil((D(hasta) - D(desde) + 864e5) / 6048e5) : null

  // Objetivos: los suyos (bolas, como en la ficha); si no tiene, los de la fase.
  const objetivos: any[] = ((p.objetivos || []).length ? p.objetivos : fase?.objetivos || []).filter((o: any) => o && o.n).slice(0, 9)
  const sesiones: any[] = (fase?.sesiones?.length ? fase.sesiones : p.sesiones || []).slice(0, 4)
  const ini = desde || sumar(hoy, -28), fin = hasta || null
  const hechas = (p.hechas || []).filter((f: string) => f >= ini && f <= hoy).length
  const previstas = (p.previstas || []).filter((f: string) => !fin || f <= fin).length
  const total = hechas + (fin ? previstas : 0)

  if (!fase && !objetivos.length && !sesiones.length && !p.proxima) return <>
    <div className="pv-bloq"><div className="pv-fases"><i className="ok"/><i/><i/></div></div>
    <p className="pv-exp"><b>🔒 Tu plan con un entrenador.</b> Un entrenador te prepara fases, sesiones y evaluaciones, y verifica que haces bien los ejercicios: así tus cromos brillan.</p>
    <Link href="/app/casa" className="pv-link">Saber más ›</Link></>

  return <>
    {fase ? <div className="pv-hero"><b style={{ fontSize: 30 }}>Fase {i + 1} de {fases.length} · {fase.nombre}</b>
      <span>{semana && semanas ? `semana ${Math.min(semana, semanas)} de ${semanas} · ` : semana ? `semana ${semana} · ` : ''}ciclo «{s.nombre}»</span></div>
      : <div className="pv-hero"><b style={{ fontSize: 30 }}>Tu entreno en el centro</b><span>lo que estás trabajando con tu entrenador</span></div>}
    {fase && <>
      <div className="pv-fases">{fases.map((f, k) => <i key={f.id} className={k < i ? 'ok' : k === i ? 'ya' : ''}
        style={k === i && semana && semanas ? { background: `linear-gradient(90deg,#fff ${Math.min(100, (100 * semana) / semanas)}%,rgba(255,255,255,.25) 0)` } : undefined}/>)}</div>
      <div className="pv-fn">{fases.map((f, k) => <span key={f.id}>{k + 1} · {f.nombre}{k < i ? ' ✓' : ''}</span>)}</div>
    </>}
    {(objetivos.length > 0 || sesiones.length > 0) && <h4 className="pv-h4">Qué trabajas ahora</h4>}
    {objetivos.length > 0 && <div className="pv-bolas">{objetivos.map((o, k) => <Bola key={k} o={o}/>)}</div>}
    {sesiones.length > 0 && <div className="pv-ses">{sesiones.map(x => <div key={x.id}>{x.nombre}</div>)}</div>}
    {(p.proxima || cambio) && <h4 className="pv-h4">Lo próximo</h4>}
    {p.proxima && <div className="pv-prox"><span>Próxima cita</span><b>{corta(p.proxima.fecha)}{p.proxima.hora ? ' · ' + String(p.proxima.hora).slice(0, 5) : ''}</b></div>}
    {cambio && <div className="pv-prox"><span>{s?.progresion === 'objetivos' ? 'Evaluación y cambio de fase' : 'Cambio de fase'}</span><b>{dentro(Math.round((D(cambio) - D(hoy)) / 864e5))}</b></div>}
    <h4 className="pv-h4">{fase ? 'Cómo va esta fase' : 'Cómo vas (último mes)'}</h4>
    {total > 0 && fin ? <>
      <div className="pv-barra"><div style={{ width: `${(100 * hechas) / total}%` }}/></div>
      <p className="pv-exp" style={{ marginTop: 4 }}>{hechas} de {total} sesiones hechas{hechas / total >= .5 ? ' · ¡vas bien!' : ''}</p></>
      : <p className="pv-exp" style={{ marginTop: 4 }}>{hechas} {hechas === 1 ? 'sesión hecha' : 'sesiones hechas'}{previstas ? ` · ${previstas} por delante` : ''}</p>}
    <LoQueEntrenas/>
  </>
}
