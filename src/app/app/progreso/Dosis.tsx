'use client'
import { Fragment, useEffect, useState } from 'react'
import { rpc, guardado } from '../rapido'
import { mejorDe, num } from '../series'
import { PATRONES, patronesDe } from '../calcProgreso'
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
const FILAS = [...PATRONES.map(p => [p.k, p.t.split(' · ')[0]] as [string, string]), ['otros', 'Movilidad y otros'] as [string, string]]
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
    <div className="pv-hero"><b>{Math.round(total4 / 60)} min</b><span>activos a la semana (media de las 4 últimas) · {Math.round(porSesion / 60)} min por sesión</span></div>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
      {semanas.map((v, i) => { const bw = (W - 16) / 12 * .66, x = 8 + i * (W - 16) / 12 + ((W - 16) / 12 - bw) / 2, h = (v / mxS) * (H - 34)
        return <g key={i}><rect x={x} y={H - 18 - h} width={bw} height={h} rx={4} fill={i >= 8 ? '#F2C14E' : 'rgba(255,255,255,.5)'} style={{ transformOrigin: `0 ${H - 18}px`, animation: `pv-sube .7s ${(i * .04).toFixed(2)}s both` }}/>
          {i >= 8 && v > 0 && <text x={x + bw / 2} y={H - 22 - h} fill="#fff" fontSize={9} fontWeight={800} textAnchor="middle">{Math.round(v / 60)}</text>}</g> })}
      <line x1={8} x2={W - 8} y1={H - 18} y2={H - 18} stroke="rgba(255,255,255,.3)"/>
      <text x={8} y={H - 5} fill="#d7ecee" fontSize={10}>hace 12 semanas</text><text x={W - 8} y={H - 5} fill="#d7ecee" fontSize={10} textAnchor="end">minutos · esta</text>
    </svg>
    <h4 className="pv-h4">Minutos a la semana por patrón y estímulo</h4>
    <div className="pv-mapa" style={{ gridTemplateColumns: `92px repeat(${cols.length}, 1fr)` }}>
      <span/>{cols.map(t => <em key={t} style={{ color: COL[t] }}>{t === 'Fuerza-resistencia' ? 'F-resist.' : t === 'Fuerza máxima' ? 'F. máx.' : t === 'Estiramientos' ? 'Estirar' : t}</em>)}
      {FILAS.filter(([k]) => matriz[k]).map(([k, n]) => <Fragment key={k}>
        <b>{n}</b>
        {cols.map(t => { const v = matriz[k]?.[t] || 0, on = cel === `${k}|${t}`
          return <button key={k + t} type="button" className={on ? 'on' : ''} onClick={() => v && setCel(on ? null : `${k}|${t}`)}
            style={{ background: v ? COL[t] : 'rgba(255,255,255,.06)', opacity: v ? .3 + .7 * Math.sqrt(v / mxC) : 1 }}>{v >= 30 ? Math.round(v / 60) : v > 0 ? '·' : ''}</button> })}
      </Fragment>)}
    </div>
    {cel ? <div className="pv-obj-op"><b>{FILAS.find(f => f[0] === cp)?.[1]} · {ct}: {mm(matriz[cp]?.[ct] || 0)} a la semana</b>
      {Object.entries(ejs[cel] || {}).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, v]) => <p key={n}>{n}: {mm(v)}/semana</p>)}</div>
      : <p className="pv-exp" style={{ fontSize: 12.5 }}>Cada casilla son los minutos de trabajo real a la semana (media de las 4 últimas). Cuanto más intenso el color, más tiempo. Toca una para ver de qué ejercicios sale.</p>}
    <p className="pv-exp" style={{ fontSize: 11.5, opacity: .85 }}>Cómo se cuenta: los ejercicios por tiempo, sus segundos; los de repeticiones, cada repetición {SEG_REP.Concéntrico} s (excéntrico {SEG_REP.Excéntrico} s, explosivo {SEG_REP.Explosivo} s, pliométrico {SEG_REP.Pliométrico} s). Sin descansos.</p>
  </>
}
