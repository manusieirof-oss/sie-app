'use client'
import { useEffect, useState } from 'react'
import { rpc, guardado } from '../rapido'
import { mejorDe } from '../series'
import { PATRONES, patronesDe } from '../calcProgreso'
import { capacidadPorReps } from '@/lib/capacidades'
import Ico from '../Ico'

/* DESGLOSE DE LO QUE ENTRENA (Tu plan; Manu, 21 dic: «más concienzudo»).
   1) SEMANA A SEMANA: las series de cada semana apiladas por tipo de trabajo (fuerza,
      hipertrofia, resistencia, estiramientos, masaje, aeróbico…), por ejecución o por lados.
      Al tocar una semana, su desglose.
   2) QUÉ MEJORAS EN CADA ZONA: por articulación y por patrón, sus series, cómo las hace
      (isométrico, excéntrico…), qué capacidad trabaja y qué le aporta, con sus ejercicios.
   Datos: app_mi_progreso (registros con capacidad, ejecución y lado; sql/app-69). */
const ESTIRA = /estiramiento|estirar|stretch/i, MASAJE = /masaje|roller|foam|miofascial/i
const CARDIO = /salt|comba|cuerda|burpee|escalador|jumping|trote|carrera|correr|skipping|boxeador|rodillas al pecho|bici|remo erg|el[ií]ptic|cinta|escaladora/i
const D = (f: string) => new Date(f + 'T12:00:00').getTime()
/* SIN CLASIFICAR («Otro»), NO (Manu, 21 dic): lo de movilidad va como Movilidad, y los
   aguantes por tiempo sin capacidad marcada se clasifican por lo que dura la serie:
   hasta 15 s fuerza, de 16 a 45 s fuerza-resistencia, más de 45 s resistencia.
   Y lo dinámico hecho por tiempo (un curl de bíceps de 40 s) se pasa a las repeticiones que
   serían (3 s cada una: 40 s ≈ 13) y se clasifica como si fueran repeticiones. */
export const MOVILIDAD = /movilidad|moviliza/i
export const ISO = /plancha|isom[eé]tric|aguant|sostenid|mantener/i
export const capacidadPorSegundos = (seg: number, iso = true) => !(seg > 0) ? '' : !iso ? capacidadPorReps(Math.max(1, Math.round(seg / 3)))
  : seg <= 15 ? 'Fuerza' : seg <= 45 ? 'Fuerza-resistencia' : 'Resistencia'

export const TIPOS = ['Fuerza máxima', 'Fuerza', 'Hipertrofia', 'Fuerza-resistencia', 'Resistencia', 'Aeróbico', 'Movilidad', 'Estiramientos', 'Masaje']
const EJECS = ['Concéntrico', 'Excéntrico', 'Isométrico', 'Explosivo', 'Pliométrico']
const LADOS = ['Bilateral', 'Unilateral', 'Alterno']
export const COL: Record<string, string> = {
  'Fuerza máxima': '#FF6B6B', Fuerza: '#FF8A65', Hipertrofia: '#F2C14E', 'Fuerza-resistencia': '#9BE7C4', Resistencia: '#8EC9FF', Aeróbico: '#7FD1D8', Movilidad: '#B8E986', Estiramientos: '#C9B8FF', Masaje: '#F7A1C4',
  Concéntrico: '#F2C14E', Excéntrico: '#FF8A65', Isométrico: '#8EC9FF', Explosivo: '#FF6B6B', Pliométrico: '#C9B8FF',
  Bilateral: '#F2C14E', Unilateral: '#8EC9FF', Alterno: '#9BE7C4', Otro: 'rgba(255,255,255,.35)',
}
const PARA: Record<string, string> = {
  'Fuerza máxima': 'el máximo de fuerza', Fuerza: 'más fuerza y huesos más fuertes', Hipertrofia: 'ganar músculo', 'Fuerza-resistencia': 'aguantar la fuerza muchas veces',
  Resistencia: 'aguantar sin cansarte', Aeróbico: 'corazón y pulmones', Movilidad: 'moverte mejor y con más rango', Estiramientos: 'ganar rango de movimiento', Masaje: 'soltar tensión',
  Concéntrico: 'fuerza para moverte', Excéntrico: 'proteger tendones y músculos al frenar', Isométrico: 'estabilidad y control', Explosivo: 'potencia y velocidad', Pliométrico: 'reacción y saltos',
}
const PATRON_PARA: Record<string, string> = {
  rodilla: 'levantarte de la silla, subir escaleras y agacharte con seguridad',
  cadera: 'coger peso del suelo sin cargar la espalda y tener potencia al andar o correr',
  empuje: 'empujar, levantarte del suelo y llevar cosas por encima de la cabeza',
  traccion: 'tirar de cosas y mantener una buena postura de hombros y espalda',
  tronco: 'una columna estable que transmite la fuerza y protege tu espalda',
}

export function clasifica(r: any, info: any, m: any) {
  const nom = String(info?.n || '')
  const tipo = ESTIRA.test(nom) ? 'Estiramientos' : MASAJE.test(nom) ? 'Masaje' : MOVILIDAD.test(nom) ? 'Movilidad' : CARDIO.test(nom) && !/abdominal|crunch/i.test(nom) ? 'Aeróbico' : (() => {
    const c = String(r.c || capacidadPorReps(m.reps) || capacidadPorSegundos(m.seg, ISO.test(nom) || /iso|est[aá]t/i.test(String(r.r || '')))).toLowerCase()
    return /m[aá]x/.test(c) ? 'Fuerza máxima' : /fuerza.?resist/.test(c) ? 'Fuerza-resistencia' : /fuerza/.test(c) ? 'Fuerza' : /hiper/.test(c) ? 'Hipertrofia' : /resist/.test(c) ? 'Resistencia' : 'Otro' })()
  const R = String(r.r || '').toLowerCase()
  const ejec = /exc/.test(R) ? 'Excéntrico' : /iso|est[aá]t/.test(R) ? 'Isométrico' : /plio/.test(R) ? 'Pliométrico' : /explo/.test(R) ? 'Explosivo' : /conc|din/.test(R) ? 'Concéntrico' : (m.seg > 0 && !m.reps ? 'Isométrico' : 'Concéntrico')
  const L = String(r.l || '').toLowerCase()
  const lado = /alter/.test(L) ? 'Alterno' : /uni/.test(L) ? 'Unilateral' : 'Bilateral'
  return { tipo, ejec, lado }
}
const pc = (a: number, b: number) => Math.round((100 * a) / Math.max(1, b))
const reparto = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1])

export default function Desglose() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [modo, setModo] = useState<'tipo' | 'ejec' | 'lado'>('tipo')
  const [sem, setSem] = useState<number | null>(null)
  const [vista, setVista] = useState<'art' | 'pat'>('art')
  const [abierta, setAbierta] = useState<string | null>(null)
  useEffect(() => { rpc('app_mi_progreso').then(({ data }) => { if (data) setD(data) }) }, [])
  if (!d) return null
  const hoy = D(d.hoy || new Date().toISOString().slice(0, 10))
  const semanas: Record<string, number>[][] = [[], [], []].map(() => Array.from({ length: 12 }, () => ({}))) // tipo, ejec, lado
  const zonas: Record<string, { n: number, tipo: Record<string, number>, ejec: Record<string, number>, ej: Record<string, number>, mov: Record<string, number> }> = {}
  const pats: typeof zonas = {}
  const suma = (o: Record<string, number>, k: string, n: number) => { o[k] = (o[k] || 0) + n }
  const zona = (g: typeof zonas, k: string) => g[k] ||= { n: 0, tipo: {}, ejec: {}, ej: {}, mov: {} }
  for (const r of d.registros || []) {
    const t = (hoy - D(r.f)) / 864e5, info = d.ejercicios?.[r.e]; if (!info || t > 84 || t < 0) continue
    const m = mejorDe(r.s), n = m.n, w = 11 - Math.floor(t / 7), c = clasifica(r, info, m)
    // Estiramientos, masajes y aeróbico no tienen «ejecución» de fuerza: cuentan en su tipo, no ahí.
    const conEjec = !['Estiramientos', 'Masaje', 'Aeróbico', 'Movilidad'].includes(c.tipo)
    if (w >= 0) { suma(semanas[0][w], c.tipo, n); if (conEjec) { suma(semanas[1][w], c.ejec, n); suma(semanas[2][w], c.lado, n) } }
    const acc: any[] = Array.isArray(info.acc) ? info.acc : []
    for (const a of info.art || []) { const z = zona(zonas, a); z.n += n; suma(z.tipo, c.tipo, n); if (conEjec) suma(z.ejec, c.ejec, n); suma(z.ej, info.n, n); for (const x of acc) if (x.a === a) suma(z.mov, String(x.m).toLowerCase(), n) }
    for (const p of patronesDe(info.mus || [])) { const z = zona(pats, p); z.n += n; suma(z.tipo, c.tipo, n); if (conEjec) suma(z.ejec, c.ejec, n); suma(z.ej, info.n, n) }
  }
  const sel = modo === 'tipo' ? semanas[0] : modo === 'ejec' ? semanas[1] : semanas[2]
  const orden = modo === 'tipo' ? [...TIPOS, 'Otro'] : modo === 'ejec' ? EJECS : LADOS
  const tot = sel.map(o => Object.values(o).reduce((a, b) => a + b, 0)), mx = Math.max(1, ...tot)
  if (!tot.some(Boolean)) return null
  const usados = orden.filter(k => sel.some(o => o[k]))
  const W = 300, H = 170, pl = 8, pr = 8, pt = 10, pb = 22, bw = ((W - pl - pr) / 12) * .68
  const fechaSem = (w: number) => { const fin = new Date(hoy - (11 - w) * 7 * 864e5), ini = new Date(+fin - 6 * 864e5); const f = (x: Date) => x.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''); return w === 11 ? 'Esta semana' : `${f(ini)} – ${f(fin)}` }
  const lista = vista === 'art' ? reparto(Object.fromEntries(Object.entries(zonas).map(([k, z]) => [k, z.n]))).slice(0, 8)
    : PATRONES.map(p => [p.k, pats[p.k]?.n || 0] as [string, number]).filter(x => x[1] > 0)
  return <>
    <h4 className="pv-h4">Tus series, semana a semana</h4>
    <div className="pv-chips">{([['tipo', 'Tipo de trabajo'], ['ejec', 'Ejecución'], ['lado', 'Lados']] as const).map(([k, t]) => <button key={k} type="button" className={modo === k ? 'on' : ''} onClick={() => { setModo(k); setSem(null) }}>{t}</button>)}</div>
    <svg key={modo} viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
      {sel.map((o, w) => { const x = pl + (w * (W - pl - pr)) / 12 + ((W - pl - pr) / 12 - bw) / 2; let y = H - pb
        return <g key={w} onClick={() => setSem(sem === w ? null : w)} style={{ cursor: 'pointer' }} opacity={sem == null || sem === w ? 1 : .45}>
          <rect x={x - 3} y={pt} width={bw + 6} height={H - pt - pb} fill="transparent"/>
          {usados.map((k, j) => { const v = o[k] || 0; if (!v) return null; const h = (v / mx) * (H - pt - pb); y -= h
            return <rect key={k} x={x} y={y} width={bw} height={Math.max(0, h - 1.5)} rx={3} fill={COL[k]} style={{ transformOrigin: `0 ${H - pb}px`, animation: `pv-sube .7s ${(w * .04 + j * .03).toFixed(2)}s both` }}/> })}
        </g> })}
      <line x1={pl} x2={W - pr} y1={H - pb} y2={H - pb} stroke="rgba(255,255,255,.3)"/>
      <text x={pl} y={H - 6} fill="#d7ecee" fontSize={10}>hace 12 semanas</text><text x={W - pr} y={H - 6} fill="#d7ecee" fontSize={10} textAnchor="end">esta</text>
    </svg>
    <div className="pv-ley2">{usados.map(k => <span key={k}><i style={{ background: COL[k] }}/>{k}</span>)}</div>
    {sem != null ? <div className="pv-obj-op"><b>{fechaSem(sem)} · {tot[sem]} series</b>
      {reparto(sel[sem]).map(([k, v]) => <p key={k}><i className="pv-pt" style={{ background: COL[k] }}/>{k}: <b>{v}</b> ({pc(v, tot[sem])} %)</p>)}</div>
      : <p className="pv-exp" style={{ fontSize: 12.5 }}>Toca una semana para ver su desglose.</p>}

    <h4 className="pv-h4">Qué mejoras en cada zona</h4>
    <div className="pv-chips">{([['art', 'Articulaciones'], ['pat', 'Patrones de movimiento']] as const).map(([k, t]) => <button key={k} type="button" className={vista === k ? 'on' : ''} onClick={() => { setVista(k); setAbierta(null) }}>{t}</button>)}</div>
    {lista.map(([k]) => { const z = (vista === 'art' ? zonas : pats)[k]; const nom = vista === 'art' ? k : PATRONES.find(p => p.k === k)?.t || k
      const tp = reparto(z.tipo).filter(([t]) => t !== 'Otro'), ej = reparto(z.ejec), nEj = ej.reduce((a, b) => a + b[1], 0), top = reparto(z.ej).slice(0, 3).map(x => x[0]), on = abierta === k
      const frase = [tp[0] && `sobre todo ${tp[0][0].toLowerCase()} (${pc(tp[0][1], z.n)} %)${tp[1] ? ` y ${tp[1][0].toLowerCase()} (${pc(tp[1][1], z.n)} %)` : ''}`,
        ej[0] && `en los de fuerza, ${ej.slice(0, 3).map(([e, v]) => `${pc(v, nEj)} % ${e.toLowerCase()}`).join(', ')}`].filter(Boolean).join('; ')
      const mejora = Array.from(new Set([...tp.slice(0, 2), ...ej.slice(0, 2)].map(([t]) => PARA[t]).filter(Boolean)))
      return <div key={k} className={`pv-zona ${on ? 'on' : ''}`} onClick={() => setAbierta(on ? null : k)}>
        <p className="t"><b>{nom}</b><span>{z.n} series</span></p>
        <div className="bar">{tp.map(([e, v]) => <i key={e} style={{ width: `${pc(v, z.n)}%`, background: COL[e] }} title={e}/>)}</div>
        <p className="x">{frase.charAt(0).toUpperCase() + frase.slice(1)}.</p>
        {on && <>
          <p className="x"><Ico n="i_hecho"/> <b>Lo que mejoras:</b> {vista === 'pat' && PATRON_PARA[k] ? PATRON_PARA[k] + '; ' : ''}{mejora.join(', ')}.</p>
          <div className="ej">{tp.map(([e, v]) => <span key={e}><i style={{ background: COL[e] }}/>{e} {pc(v, z.n)} %</span>)}</div>
          {ej.length > 0 && <div className="ej">{ej.map(([e, v]) => <span key={e}><i style={{ background: COL[e] }}/>{e} {pc(v, nEj)} %</span>)}</div>}
          {Object.keys(z.mov).length > 0 && <p className="x">↔️ <b>Movimientos:</b> {reparto(z.mov).slice(0, 4).map(([m, v]) => `${m} (${pc(v, z.n)} %)`).join(' · ')}</p>}
          <p className="x"><Ico n="pesas"/> <b>Lo que más haces:</b> {top.join(' · ')}</p>
        </>}
        {!on && <p className="mas">Toca para ver qué mejoras ›</p>}
      </div> })}
  </>
}
