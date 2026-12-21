'use client'
import { useMemo, useState } from 'react'
import { MATERIAL_CASA } from '@/lib/hazmeSesion'
import { categoriaDe, normNombre } from '@/lib/etiquetas'
import Ico from './Ico'

/* MANDOS DE LA APP (Entrenamiento, 21 dic): la barrita para subir y bajar (tiempo, días)
   y el material en un desplegable con su lista, en vez de una fila larga de botones. */
export function Barra({ titulo, valor, min, max, paso = 1, texto, onCambio }: { titulo: string, valor: number, min: number, max: number, paso?: number, texto: (v: number) => string, onCambio: (v: number) => void }) {
  return <label className="capp-barra"><span>{titulo}<b>{texto(valor)}</b></span>
    <input type="range" min={min} max={max} step={paso} value={valor} onChange={e => onCambio(+e.target.value)}/>
    <small><i>{texto(min)}</i><i>{texto(max)}</i></small></label>
}
export const minTxt = (m: number) => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`

/** El material: una rejilla de 5 columnas; se toca para marcar lo que tienes (21 dic: el
    desplegable y los botones grandes ocupaban mucho). `sel` son los NOMBRES, como se guarda. */
const CORTO: Record<string, string> = { 'Barra de dominadas': 'Barra dominadas', 'Step o escalón': 'Step', 'Rodillo (foam)': 'Rodillo', 'Bici estática': 'Bici', 'TRX o suspensión': 'TRX', 'Disco o lastre': 'Disco' }
export function MaterialSel({ sel, onCambio }: { sel: string[], onCambio: (l: string[]) => void, titulo?: string }) {
  const lista = MATERIAL_CASA.filter(m => m[0] !== 'nada')
  const elegidos = lista.filter(m => sel.some(x => m[2].test(x) || x === m[1])).map(m => m[1])
  const cambia = (n: string) => onCambio(elegidos.includes(n) ? elegidos.filter(x => x !== n) : [...elegidos, n])
  return <div className="capp-matrej">{lista.map(m => <button key={m[0]} type="button" className={elegidos.includes(m[1]) ? 'on' : ''} onClick={() => cambia(m[1])}>{CORTO[m[1]] || m[1]}</button>)}
    <small>Pared, silla, toalla y suelo ya cuentan siempre.</small></div>
}
/** De nombres (lo guardado) a las claves de «Hazme una sesión». */
export const clavesMaterial = (nombres: string[]) => ['nada', ...MATERIAL_CASA.filter(m => m[0] !== 'nada' && nombres.some(x => m[2].test(x) || x === m[1])).map(m => m[0])]

/* LOS TRES MANDOS DE «ENTRENA YA» (Manu, 22 dic): tiempo en una barra, dificultad en
   estrellas y cardio sí/no, en un solo bloque pequeño. Para Hazme y para Ajustes. */
export function Mandos3({ min, est, cardio, onMin, onEst, onCardio, minimo = 10 }: { min: number, est: number, cardio: boolean, onMin: (v: number) => void, onEst: (v: number) => void, onCardio: (v: boolean) => void, minimo?: number }) {
  return <div className="capp-m3">
    <label className="tiempo"><span><Ico n="i_cronometro"/> <b>{minTxt(min)}</b></span>
      <input type="range" min={minimo} max={120} step={5} value={min} onChange={e => onMin(+e.target.value)}/></label>
    <div className="fila">
      <div className="estrellas" aria-label="Dificultad">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" className={n <= est ? 'on' : ''} onClick={() => onEst(n)} aria-label={`${n} estrellas`}>★</button>)}</div>
      <button type="button" className={`cardio ${cardio ? 'on' : ''}`} onClick={() => onCardio(!cardio)}><Ico n="i_corazon"/> Cardio {cardio ? 'sí' : 'no'}</button>
    </div>
  </div>
}

/* DESPLEGABLE CON CHECKLIST (22 dic): un botón con el nombre y lo elegido; al tocarlo, la
   lista con casillas, agrupada como en la biblioteca y con buscador si es larga. */
export type Opcion = { v: string, t: string, nivel: number }
export function Desplegable({ titulo, vacio, opciones, sel, onCambio }: { titulo: string, vacio: string, opciones: Opcion[], sel: string[], onCambio: (l: string[]) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [q, setQ] = useState('')
  const elegidos = opciones.filter(o => sel.includes(o.v))
  const vis = q ? opciones.filter(o => normNombre(o.t).includes(normNombre(q))) : opciones
  const cambia = (v: string) => onCambio(sel.includes(v) ? sel.filter(x => x !== v) : [...sel, v])
  return <div className={`capp-desp ${abierto ? 'abierto' : ''}`}>
    <button type="button" className="cab" onClick={() => setAbierto(a => !a)}>
      <span><b>{titulo}</b><small>{elegidos.length ? elegidos.map(o => o.t).join(', ') : vacio}</small></span><i>{abierto ? '▴' : '▾'}</i></button>
    {abierto && <div className="lista">
      {opciones.length > 15 && <input className="busca" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar…" aria-label={`Buscar en ${titulo}`}/>}
      {vis.map(o => <label key={o.v} className={o.nivel === 0 && !q ? 'grupo' : ''} style={{ paddingLeft: 10 + (q ? 0 : o.nivel) * 14 }}>
        <input type="checkbox" checked={sel.includes(o.v)} onChange={() => cambia(o.v)}/>{o.t}</label>)}
      {!vis.length && <p className="vac">Nada con ese nombre.</p>}
      <div className="pie">{sel.length > 0 && <button type="button" onClick={() => onCambio([])}>Quitar todo</button>}<button type="button" className="ok" onClick={() => { setAbierto(false); setQ('') }}>Listo</button></div>
    </div>}
  </div>
}

/** Las opciones de una categoría de la biblioteca (material, musculo, patron), en árbol.
    `porNombre`: el valor es el nombre (material, como se guarda); si no, el id. */
export function opcionesDe(ets: any[], categoria: string, porNombre = false): Opcion[] {
  const de = ets.filter(e => categoriaDe(ets, e) === categoria)
  const raices = new Set(de.filter(e => !e.padre_id).map(e => e.id))
  const hijos: Record<string, any[]> = {}
  de.forEach(e => { const k = e.padre_id || ''; (hijos[k] = hijos[k] || []).push(e) })
  Object.values(hijos).forEach(l => l.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')))
  const out: Opcion[] = [], visto = new Set<string>(), nombres = new Set<string>()
  const ir = (id: string, nivel: number) => (hijos[id] || []).forEach(e => {
    if (visto.has(e.id)) return; visto.add(e.id)
    const n = String(e.nombre || '').trim()
    if (!raices.has(e.id) && n && !(porNombre && nombres.has(normNombre(n)))) { nombres.add(normNombre(n)); out.push({ v: porNombre ? n : e.id, t: n.charAt(0).toUpperCase() + n.slice(1), nivel }) }
    ir(e.id, raices.has(e.id) ? nivel : nivel + 1)
  })
  ir('', 0)
  return out
}
export function useOpciones(ets: any[] | null | undefined) {
  return useMemo(() => {
    const e = ets || []
    // Lo que hay en cualquier casa no hace falta marcarlo.
    const material = opcionesDe(e, 'material', true).filter(o => !/^(pared|silla|toalla|suelo|peso corporal|sin material)$/i.test(o.t))
    return { material, musculos: opcionesDe(e, 'musculo'), movs: opcionesDe(e, 'patron') }
  }, [ets])
}
