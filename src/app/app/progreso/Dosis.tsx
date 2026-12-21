'use client'
import { Fragment, useEffect, useState } from 'react'
import { rpc, guardado } from '../rapido'
import { mejorDe, num } from '../series'
import { PATRONES, PATRON_CORTO, patronesDe } from '../calcProgreso'
import { clasifica, COL, TIPOS } from './Desglose'

/* TU DOSIS: MINUTOS ACTIVOS (Manu, 21 dic: «el dato más importante del programa»).
   Todo pasa a segundos de trabajo real: lo de tiempo, tal cual; lo de repeticiones,
   repeticiones × segundos por repetición según la ejecución (SEG_REP). Se reparte por
   PATRÓN de movimiento × CAPACIDAD (fuerza, hipertrofia, estiramientos…) y por semana.
   La idea: que vuestros protocolos se basen en cuántos minutos y de qué estímulo a la
   semana, y comparar más adelante con lo que mejora (tests, objetivos). El mismo cálculo
   está en la base para todos los pacientes: sql/dosis-minutos.sql. */
export const SEG_REP: Record<string, number> = { Concéntrico: 3, Excéntrico: 5, Isométrico: 3, Explosivo: 1.5, Pliométrico: 1 }
const D = (f: string) => new Date(f + 'T12:00:00').getTime()
const FILAS = [...PATRONES.map(p => [p.k, PATRON_CORTO[p.k]] as [string, string]), ['otros', 'Otros'] as [string, string]]
/** EL ÍNDICE SIE (Manu, 21 dic): los segundos activos de un día frente a los 86.400 del día
    entero (el 100 %), × FACTOR para dejarlo en un número con un decimal. Con 1000 es el «por
    mil» del día que pasas entrenando: 5 min al día ≈ 3,5; 14 min al día ≈ 10. Sirve igual por patrón y estímulo, para
    ver sobre qué índices hay que trabajar. Se cambia aquí si queréis otra escala. */
export const FACTOR = 1000
export const indice = (segDia: number) => Math.round((segDia / 86400) * FACTOR * 10) / 10
const ix = (segSemana: number) => indice(segSemana / 7).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
// Columnas del mapa con nombre corto: con nueve estímulos no cabía en el móvil.
const CORTO: Record<string, string> = { 'Fuerza máxima': 'F. máx', Fuerza: 'Fuerza', Hipertrofia: 'Hiper.', 'Fuerza-resistencia': 'F-res.', Resistencia: 'Resist.', Aeróbico: 'Aerób.', Movilidad: 'Movil.', Estiramientos: 'Estir.', Masaje: 'Masaje', Otro: 'Otro' }
// En las casillas los índices son pequeños: con dos decimales si no llegan a 1 (0,05 en vez de 0,0).
const ixC = (segSemana: number) => { const v = (segSemana / 7 / 86400) * FACTOR; return v >= 1 ? v.toLocaleString('es-ES', { maximumFractionDigits: 1 }) : v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
const mm = (s: number) => s >= 60 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`

/** Segundos reales de un registro: la suma de sus series. */
export function segundosDe(series: any, ejec: string) {
  let t = 0
  for (const s of Array.isArray(series) ? series : []) { const seg = num(s?.segundos ?? s?.seg ?? s?.tiempo), reps = num(s?.reps); t += seg > 0 ? seg : reps * (SEG_REP[ejec] || 3) }
  return t
}

export default function Dosis() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [cel, setCel] = useState<string | null>(null)
  useEffect(() => { rpc('app_mi_progreso').then(({ data }) => { if (data) setD(data) }) }, [])
  if (!d) return <p className="pv-exp">Un momento…</p>
  const hoy = D(d.hoy || new Date().toISOString().slice(0, 10))
  const semanas = Array(12).fill(0), sesiones: Record<string, number> = {}
  const matriz: Record<string, Record<string, number>> = {}, ejs: Record<string, Record<string, number>> = {}
  for (const r of d.registros || []) {
    const t = (hoy - D(r.f)) / 864e5, info = d.ejercicios?.[r.e]; if (!info || t < 0 || t >= 84) continue
    const c = clasifica(r, info, mejorDe(r.s)), seg = segundosDe(r.s, c.ejec); if (!seg) continue
    semanas[11 - Math.floor(t / 7)] += seg; sesiones[r.f] = (sesiones[r.f] || 0) + seg
    if (t >= 28) continue
    // Lo de las últimas 4 semanas, para la media semanal por patrón y capacidad.
    const ps = patronesDe(info.mus || []), filas = ps.length ? ps : ['otros']
    for (const p of filas) { const k = `${p}|${c.tipo}`; (matriz[p] ||= {})[c.tipo] = ((matriz[p] || {})[c.tipo] || 0) + seg / filas.length / 4; (ejs[k] ||= {})[info.n] = ((ejs[k] || {})[info.n] || 0) + seg / filas.length / 4 }
  }
  const total4 = semanas.slice(8).reduce((a, b) => a + b, 0) / 4
  const dias = Object.values(sesiones), porSesion = dias.length ? dias.reduce((a, b) => a + b, 0) / dias.length : 0
  if (!total4 && !semanas.some(Boolean)) return <p className="pv-exp">Cuando lleves unos entrenos, aquí verás tus minutos activos de cada estímulo.</p>
  const cols = TIPOS.filter(t => Object.values(matriz).some(o => o[t])).concat(Object.values(matriz).some(o => o['Otro']) ? ['Otro'] : [])
  const mxC = Math.max(1, ...Object.values(matriz).flatMap(o => Object.values(o)))
  const mxS = Math.max(1, ...semanas), W = 300, H = 120
  const [cp, ct] = (cel || '|').split('|')
  return <>
    {/* LA PRIMERA GRÁFICA, ESPECIAL: el índice en un medidor que se llena y, al lado, los
        minutos; debajo, las 12 semanas con barras de luz y el índice de cada una. */}
    <div className="pv-indice">
      <svg viewBox="0 0 120 120" width={128} height={128}>
        <defs><linearGradient id="ixg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFE29A"/><stop offset="1" stopColor="#FF8A65"/></linearGradient>
          <filter id="ixf" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter></defs>
        <circle cx={60} cy={60} r={50} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth={11} strokeDasharray="236 314" transform="rotate(135 60 60)" strokeLinecap="round"/>
        {(() => { const L = Math.min(1, indice(total4 / 7) / 10) * 236
          return <>
            <circle cx={60} cy={60} r={50} fill="none" stroke="url(#ixg)" strokeWidth={11} strokeDasharray={`0 314`} transform="rotate(135 60 60)" strokeLinecap="round" filter="url(#ixf)" opacity={.6}><animate attributeName="stroke-dasharray" from="0 314" to={`${L} 314`} dur="1.4s" fill="freeze"/></circle>
            <circle cx={60} cy={60} r={50} fill="none" stroke="url(#ixg)" strokeWidth={11} strokeDasharray={`0 314`} transform="rotate(135 60 60)" strokeLinecap="round"><animate attributeName="stroke-dasharray" from="0 314" to={`${L} 314`} dur="1.4s" fill="freeze"/></circle></> })()}
        <text x={60} y={62} textAnchor="middle" fill="#fff" fontSize={30} fontWeight={900}>{ix(total4)}</text>
        <text x={60} y={80} textAnchor="middle" fill="#F2D27A" fontSize={9.5} fontWeight={800}>ÍNDICE SIE</text>
        <text x={16} y={112} fill="#d7ecee" fontSize={8}>0</text><text x={98} y={112} fill="#d7ecee" fontSize={8}>10</text>
      </svg>
      <div><b>{Math.round(total4 / 60)} min</b><span>activos a la semana</span><b style={{ fontSize: 20, marginTop: 6 }}>{Math.round(porSesion / 60)} min</b><span>por sesión</span></div>
    </div>
    <svg viewBox={`0 0 ${W} ${H + 14}`} width="100%" className="pv-graf">
      <defs><linearGradient id="dbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFE29A"/><stop offset="1" stopColor="#F2A84E"/></linearGradient>
        <linearGradient id="dbw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".75"/><stop offset="1" stopColor="#fff" stopOpacity=".2"/></linearGradient>
        <filter id="dbf" x="-50%" y="-20%" width="200%" height="140%"><feGaussianBlur stdDeviation="2.5"/></filter></defs>
      {semanas.map((v, i) => { const bw = (W - 16) / 12 * .6, x = 8 + i * (W - 16) / 12 + ((W - 16) / 12 - bw) / 2, h = (v / mxS) * (H - 34), y = H + 14 - 18 - h, ult = i >= 8
        return <g key={i} style={{ transformOrigin: `0 ${H - 4}px`, animation: `pv-sube .8s ${(i * .05).toFixed(2)}s both` }}>
          {ult && <rect x={x - 1} y={y} width={bw + 2} height={h} rx={bw / 2} fill="#F2C14E" filter="url(#dbf)" opacity={.7}/>}
          <rect x={x} y={y} width={bw} height={h} rx={bw / 2} fill={ult ? 'url(#dbg)' : 'url(#dbw)'}/>
          {v > 0 && <text x={x + bw / 2} y={y - 4} fill={ult ? '#fff' : '#d7ecee'} fontSize={ult ? 9.5 : 8} fontWeight={800} textAnchor="middle">{ix(v)}</text>}</g> })}
      <line x1={8} x2={W - 8} y1={H - 4} y2={H - 4} stroke="rgba(255,255,255,.3)"/>
      <text x={8} y={H + 10} fill="#d7ecee" fontSize={10}>hace 12 semanas</text><text x={W - 8} y={H + 10} fill="#d7ecee" fontSize={10} textAnchor="end">índice de cada semana · esta</text>
    </svg>
    <p className="pv-exp" style={{ fontSize: 12 }}>El <b>índice SIE</b> mide qué parte de tu día pasas en movimiento real (por cada mil, media de las 4 últimas semanas): 5 minutos activos al día ≈ 3,5 y 14 minutos ≈ 10.</p>
    {/* LOS SEGUNDOS, A LA VISTA: de la clase de 50 min, del día y de la semana. */}
    {(() => { const n = (x: number) => Math.round(x).toLocaleString('es-ES'), p1 = (a: number, b: number) => ((100 * a) / b).toLocaleString('es-ES', { maximumFractionDigits: 1 })
      const filas: [string, number, number][] = [['Por clase (50 min)', porSesion, 3000], ['Por día', total4 / 7, 86400], ['Por semana', total4, 604800]]
      return <div className="pv-segs">{filas.map(([t, a, b]) => <div key={t}>
        <span>{t}</span><b>{n(a)} s</b><small>de {n(b)} s · {p1(a, b)} %</small>
        <i><em style={{ width: `${Math.min(100, (100 * a) / b * (b === 3000 ? 1 : b === 86400 ? 10 : 10))}%` }}/></i></div>)}</div> })()}
    <h4 className="pv-h4">Índice por patrón y estímulo</h4>
    <div className="pv-mapa" style={{ gridTemplateColumns: `64px repeat(${cols.length}, minmax(0, 1fr))` }}>
      <span/>{cols.map(t => <em key={t} style={{ color: COL[t] }}>{CORTO[t] || t}</em>)}
      {FILAS.filter(([k]) => matriz[k]).map(([k, n]) => <Fragment key={k}>
        <b>{n}</b>
        {cols.map(t => { const v = matriz[k]?.[t] || 0, on = cel === `${k}|${t}`
          return <button key={k + t} type="button" className={on ? 'on' : ''} onClick={() => v && setCel(on ? null : `${k}|${t}`)}
            style={{ background: v ? COL[t] : 'rgba(255,255,255,.06)', opacity: v ? .3 + .7 * Math.sqrt(v / mxC) : 1 }}>{v > 0 ? ixC(v) : ''}</button> })}
      </Fragment>)}
    </div>
    {cel ? <div className="pv-obj-op"><b>{FILAS.find(f => f[0] === cp)?.[1]} · {ct}: índice {ix(matriz[cp]?.[ct] || 0)} · {mm(matriz[cp]?.[ct] || 0)} a la semana</b>
      {Object.entries(ejs[cel] || {}).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, v]) => <p key={n}>{n}: {mm(v)}/semana</p>)}</div>
      : <p className="pv-exp" style={{ fontSize: 12.5 }}>Filas: patrones de movimiento (sentadilla = dominante de rodilla; bisagra = dominante de cadera). Cada casilla es el índice de ese patrón y estímulo (media de las 4 últimas semanas): dónde está tu tiempo y sobre qué índices hay que trabajar. Toca una para ver sus minutos y de qué ejercicios salen.</p>}
    <p className="pv-exp" style={{ fontSize: 11.5, opacity: .85 }}>Cómo se cuenta: los ejercicios por tiempo, sus segundos; los de repeticiones, cada repetición {SEG_REP.Concéntrico} s (excéntrico {SEG_REP.Excéntrico} s, explosivo {SEG_REP.Explosivo} s, pliométrico {SEG_REP.Pliométrico} s). Sin descansos.</p>
  </>
}
