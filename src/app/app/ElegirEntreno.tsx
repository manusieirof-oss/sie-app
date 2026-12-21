'use client'
import { useMemo, useState } from 'react'
import { categoriaDe, normNombre } from '@/lib/etiquetas'
import Ico from './Ico'

/* LOS CUATRO CUADRADOS (Manu, 22 dic) de «Hazme una sesión» y «Ajustar mi entrenamiento»:
   Material · Músculos · Movimientos · Estímulo. Cada uno abre un velo con su lista de
   casillas: primero lo que ya tienes marcado y un botón para ver todo y añadir.
   Estímulo sale todo marcado y se quita lo que no se quiera. */
export type Opcion = { v: string, t: string, nivel: number, grupo?: boolean }

/** Opciones de una categoría de la biblioteca, en árbol. `soloRaices`: los principales. */
export function opcionesDe(ets: any[], categoria: string, porNombre = false, soloRaices = false): Opcion[] {
  const de = ets.filter(e => categoriaDe(ets, e) === categoria)
  const ids = new Set(de.map(e => e.id))
  const hijos: Record<string, any[]> = {}
  de.forEach(e => { const k = e.padre_id && ids.has(e.padre_id) ? e.padre_id : ''; (hijos[k] = hijos[k] || []).push(e) })
  Object.values(hijos).forEach(l => l.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')))
  const out: Opcion[] = [], visto = new Set<string>(), nombres = new Set<string>()
  const ir = (id: string, nivel: number) => (hijos[id] || []).forEach(e => {
    if (visto.has(e.id)) return; visto.add(e.id)
    const n = String(e.nombre || '').trim()
    if (n && !(porNombre && nombres.has(normNombre(n)))) { nombres.add(normNombre(n)); out.push({ v: porNombre ? n : e.id, t: n.charAt(0).toUpperCase() + n.slice(1), nivel, grupo: !soloRaices && !!(hijos[e.id] || []).length }) }
    if (!soloRaices) ir(e.id, nivel + 1)
  })
  ir('', 0)
  return out
}
// Estímulos: lado y tipo de ejecución (ids de trabajo.ts). Por defecto, todos.
export const ESTIMULOS: { g: string, l: [string, string][] }[] = [
  { g: 'Lado', l: [['Bilateral', 'Bilateral'], ['Unilateral', 'Unilateral'], ['Alterno', 'Alterno']] },
  { g: 'Ejecución', l: [['conc', 'Concéntrico'], ['exc', 'Excéntrico'], ['iso', 'Isométrico'], ['expl', 'Explosivo'], ['plio', 'Pliométrico']] },
]
const TODOS_EST = ESTIMULOS.flatMap(g => g.l.map(x => x[0]))
const DE_CASA = /^(pared|silla|toalla|suelo|peso corporal|sin material|ninguno)$/i

export function useOpciones(ets: any[] | null | undefined) {
  return useMemo(() => {
    const e = ets || []
    return {
      material: opcionesDe(e, 'material', true).filter(o => !DE_CASA.test(o.t)),
      musculos: opcionesDe(e, 'musculo', false, true),
      movs: opcionesDe(e, 'patron'),
    }
  }, [ets])
}

type Elegido = { material: string[], musculos: string[], movs: string[], sinEst: string[] }
type Cual = 'material' | 'musculos' | 'movs' | 'est'
export function Cuadros4({ op, val, onCambio, gimnasio = false, onGuardarMaterial }: { op: ReturnType<typeof useOpciones>, val: Elegido, onCambio: (v: Partial<Elegido>) => void, gimnasio?: boolean, onGuardarMaterial?: (l: string[]) => void }) {
  const [abre, setAbre] = useState<Cual | null>(null)
  const nEst = TODOS_EST.length - val.sinEst.filter(x => TODOS_EST.includes(x)).length
  const res = (l: string[], vacio: string) => !l.length ? vacio : l.length === 1 ? '1 elegido' : `${l.length} elegidos`
  const cuadros: [Cual, string, string, string][] = [
    ['material', 'Material', 'i_material', gimnasio ? 'Todo el gimnasio' : res(val.material, 'Sin material')],
    ['musculos', 'Músculos', 'i_fuerza', res(val.musculos, 'Todos')],
    ['movs', 'Movimientos', 'i_persona', res(val.movs, 'Todos')],
    ['est', 'Estímulo', 'i_rayo', nEst === TODOS_EST.length ? 'Todos' : `${nEst} de ${TODOS_EST.length}`],
  ]
  return <>
    <div className="capp-4q">{cuadros.map(([k, t, ic, r]) => <button key={k} type="button" disabled={k === 'material' && gimnasio} onClick={() => setAbre(k)}>
      <Ico n={ic}/><b>{t}</b><small>{r}</small></button>)}</div>
    {abre === 'material' && <Velo titulo="¿Qué material tienes?" nota="Pared, silla, toalla y suelo ya cuentan siempre." opciones={op.material} sel={val.material} guardar="Guardar mi material"
      onGuardar={l => { onCambio({ material: l }); onGuardarMaterial?.(l); setAbre(null) }} onCerrar={() => setAbre(null)}/>}
    {abre === 'musculos' && <Velo titulo="Músculos" nota="Sin marcar ninguno, todo el cuerpo." opciones={op.musculos} sel={val.musculos} onGuardar={l => { onCambio({ musculos: l }); setAbre(null) }} onCerrar={() => setAbre(null)}/>}
    {abre === 'movs' && <Velo titulo="Movimientos" nota="Sin marcar ninguno, todos." opciones={op.movs} sel={val.movs} onGuardar={l => { onCambio({ movs: l }); setAbre(null) }} onCerrar={() => setAbre(null)}/>}
    {abre === 'est' && <Velo titulo="Estímulo" nota="Quita lo que no quieras." todoVisible
      opciones={ESTIMULOS.flatMap(g => [{ v: '#' + g.g, t: g.g, nivel: 0, grupo: true }, ...g.l.map(([v, t]) => ({ v, t, nivel: 1 }))])}
      sel={TODOS_EST.filter(x => !val.sinEst.includes(x))} onGuardar={l => { onCambio({ sinEst: TODOS_EST.filter(x => !l.includes(x)) }); setAbre(null) }} onCerrar={() => setAbre(null)}/>}
  </>
}

/** El velo con casillas. Si ya hay algo marcado, sale eso primero y «Ver todo» para añadir. */
function Velo({ titulo, nota, opciones, sel, onGuardar, onCerrar, guardar = 'Guardar', todoVisible = false }: { titulo: string, nota?: string, opciones: Opcion[], sel: string[], onGuardar: (l: string[]) => void, onCerrar: () => void, guardar?: string, todoVisible?: boolean }) {
  const [m, setM] = useState<string[]>(sel)
  const [todo, setTodo] = useState(todoVisible || !sel.length)
  const [q, setQ] = useState('')
  const elegibles = opciones.filter(o => !o.v.startsWith('#'))
  const vis = !todo ? opciones.filter(o => sel.includes(o.v)) : q ? elegibles.filter(o => normNombre(o.t).includes(normNombre(q))) : opciones
  const cambia = (v: string) => setM(l => l.includes(v) ? l.filter(x => x !== v) : [...l, v])
  return <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
    <div className="capp-hoja capp-velo-lista" role="dialog" aria-label={titulo}>
      <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
      <h3>{titulo}</h3>{nota && <p className="nota">{nota}</p>}
      {todo && elegibles.length > 15 && <input className="busca" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar…" aria-label={`Buscar en ${titulo}`}/>}
      <div className="lista">
        {vis.map(o => o.v.startsWith('#') ? <p key={o.v} className="cab-g">{o.t}</p>
          : <label key={o.v} className={o.grupo && !q ? 'grupo' : ''} style={{ paddingLeft: 8 + (q || !todo ? 0 : o.nivel) * 16 }}>
            <input type="checkbox" checked={m.includes(o.v)} onChange={() => cambia(o.v)}/>{o.t}</label>)}
        {!vis.length && <p className="vac">Nada con ese nombre.</p>}
      </div>
      {!todo && <button type="button" className="ver" onClick={() => setTodo(true)}>+ Ver todo y añadir</button>}
      {todo && <div className="masmenos"><button type="button" onClick={() => setM(elegibles.map(o => o.v))}>Marcar todo</button><button type="button" onClick={() => setM([])}>Quitar todo</button></div>}
      <button type="button" className="capp-boton" onClick={() => onGuardar(m)}>{guardar}</button>
    </div>
  </div>
}
