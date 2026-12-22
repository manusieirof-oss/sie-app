'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Mandos3, minTxt } from './Mandos'
import Ico from './Ico'
import type { Estructura } from './Entrenando'
import { Cuadros4, useOpciones } from './ElegirEntreno'

/* AJUSTAR MI ENTRENAMIENTO (Manu, 21-22 dic): varios ajustes guardados con nombre («10 min
   sin material», «1 h 30 con cardio»). Los tres mandos de «Entrena ya» (tiempo, estrellas,
   cardio), el material y qué trabajar en desplegables con casillas. Datos: sql/app-74. */
export type Ajuste = { id?: string, nombre: string, donde: 'casa' | 'gimnasio', minutos: number, estrellas: number, cardio: boolean, material: string[], musculos: string[], movs: string[], sinEst: string[], verificar: boolean, descansos: boolean, estructura: Estructura }
export const ESTRUCTURAS: [Estructura, string, string][] = [
  ['uno', 'Uno a uno', 'Todas las series de un ejercicio y luego el siguiente.'],
  ['circuito', 'Circuito', 'Una serie de cada ejercicio seguido; descanso al acabar la vuelta.'],
  ['superseries', 'Superseries', 'Ejercicios de dos en dos, alternando sin descanso; descanso tras cada pareja.'],
]
export const resumenAjuste = (a: Ajuste) => [a.donde === 'gimnasio' ? 'Gimnasio' : 'Casa', minTxt(a.minutos), a.estructura !== 'uno' ? ESTRUCTURAS.find(x => x[0] === a.estructura)?.[1].toLowerCase() : null, '★'.repeat(a.estrellas || 3), a.cardio ? 'con cardio' : null, a.donde === 'gimnasio' ? null : (a.material || []).length ? a.material.join(', ') : 'sin material'].filter(Boolean).join(' · ')
const nombreAuto = (a: Ajuste) => a.donde === 'gimnasio' ? `${minTxt(a.minutos)} en el gimnasio${a.cardio ? ' con cardio' : ''}`
  : `${minTxt(a.minutos)} en casa ${a.material.length ? 'con material' : 'sin material'}${a.cardio ? ' y cardio' : ''}`
const NUEVO: Ajuste = { nombre: '', donde: 'casa', minutos: 30, estrellas: 3, cardio: false, material: [], musculos: [], movs: [], sinEst: [], verificar: false, descansos: false, estructura: 'uno' }
export const limpiaAjuste = (a: any): Ajuste => ({ ...NUEVO, ...a, donde: a?.donde === 'gimnasio' ? 'gimnasio' : 'casa', material: a?.material || [], musculos: a?.musculos || [], movs: a?.movs || [], sinEst: a?.sinEst || [], verificar: !!a?.verificar, descansos: !!a?.descansos, estructura: ['circuito', 'superseries'].includes(a?.estructura) ? a.estructura : 'uno' })

export default function AjustesEntreno() {
  const [lista, setLista] = useState<Ajuste[] | null>(null)
  const [ets, setEts] = useState<any[] | null>(null)
  const [ed, setEd] = useState<Ajuste | null>(null)
  const [msg, setMsg] = useState('')
  const op = useOpciones(ets)
  const cargar = () => supabase.rpc('app_mis_ajustes').then(({ data, error }) => setLista(error ? [] : ((data as any[]) || []).map(limpiaAjuste)))
  useEffect(() => { cargar(); supabase.rpc('app_etiquetas_app').then(({ data }) => setEts((data as any[]) || [])) }, [])
  async function guardar() {
    if (!ed) return
    const nom = ed.nombre.trim() || nombreAuto(ed)
    let { data, error } = await supabase.rpc('app_guardar_ajuste2', { aid: ed.id || null, nom, don: ed.donde, mins: ed.minutos, est: ed.estrellas, card: ed.cardio, mat: ed.material, mus: ed.musculos, mov: ed.movs, sin: ed.sinEst })
    // Sin el SQL nuevo (app-75), como antes.
    if (error) ({ data, error } = await supabase.rpc('app_guardar_ajuste', { aid: ed.id || null, nom, mins: ed.minutos, est: ed.estrellas, card: ed.cardio, mat: ed.material, mus: ed.musculos, mov: ed.movs }))
    if (data) { const r = await supabase.rpc('app_ajuste_forma2', { aid: data, ver: ed.verificar, des: ed.descansos, est: ed.estructura })
      if (r.error) await supabase.rpc('app_ajuste_forma', { aid: data, ver: ed.verificar, des: ed.descansos }) }
    // Lo último guardado queda también como «mi material y mi tiempo» (lo ve su entrenador).
    await supabase.rpc('app_guardar_prefs_casa', { material: ed.material, minutos: ed.minutos, veces: null })
    setMsg(error || !data ? 'No se ha podido guardar.' : '✓ Guardado'); setEd(null); cargar(); setTimeout(() => setMsg(''), 2500)
  }
  if (lista === null) return null
  if (ed) return <div className="capp-ajuste">
    <input className="capp-campo" value={ed.nombre} onChange={e => setEd({ ...ed, nombre: e.target.value })} placeholder={nombreAuto(ed)} maxLength={60} aria-label="Nombre del ajuste"/>
    <div className="capp-mini-op">{([['casa', 'En casa'], ['gimnasio', 'En el gimnasio']] as const).map(([k, t]) => <button key={k} type="button" className={ed.donde === k ? 'on' : ''} onClick={() => setEd({ ...ed, donde: k })}>{t}</button>)}</div>
    <Mandos3 min={ed.minutos} est={ed.estrellas} cardio={ed.cardio} minimo={5} onMin={m => setEd({ ...ed, minutos: m })} onEst={n => setEd({ ...ed, estrellas: n })} onCardio={c => setEd({ ...ed, cardio: c })}/>
    {/* ESTRUCTURA (22 dic): cómo se hace la parte principal. */}
    <b className="capp-ajtit2">Estructura del entrenamiento</b>
    <div className="capp-mini-op">{ESTRUCTURAS.map(([k, t]) => <button key={k} type="button" className={ed.estructura === k ? 'on' : ''} onClick={() => setEd({ ...ed, estructura: k })}>{t}</button>)}</div>
    <small className="capp-ajnota">{ESTRUCTURAS.find(x => x[0] === ed.estructura)?.[2]}</small>
    <FormaDos v={ed} onCambio={f => setEd({ ...ed, ...f })}/>
    <Cuadros4 op={op} val={ed} gimnasio={ed.donde === 'gimnasio'} onCambio={v => setEd({ ...ed, ...v })}/>
    <div className="capp-mini-op dos"><button type="button" onClick={() => setEd(null)}>Cancelar</button><button type="button" className="on" onClick={guardar}>Guardar ajuste</button></div>
  </div>
  return <div className="capp-ajustes">
    {msg && <p className="ok">{msg}</p>}
    {/* Como «Mis sesiones» (22 dic): tarjetas con su color (casa o gimnasio) y botones a la derecha. */}
    {lista.map(a => <div key={a.id} className={`capp-mia capp-aj-${a.donde}`}>
      <Ico n={a.donde === 'gimnasio' ? 'i_centro' : 'i_casa'}/>
      <span><b>{a.nombre}</b><small>{resumenAjuste(a)}{a.verificar || a.descansos ? ' · ' + [a.verificar && 'verifica esfuerzo', a.descansos && 'descansos por estímulo'].filter(Boolean).join(', ') : ''}</small></span>
      <span className="acc">
        <button type="button" className="prog" onClick={() => setEd({ ...a })} aria-label="Cambiar">✎</button>
        <button type="button" className="prog" onClick={async () => { if (!confirm('¿Borrar este ajuste?')) return; await supabase.rpc('app_borrar_ajuste', { aid: a.id }); cargar() }} aria-label="Borrar">✕</button>
      </span>
    </div>)}
    {!lista.length && <p className="vac">Guarda tus formas de entrenar (por ejemplo, «10 min sin material» o «1 h con cardio») y elígelas al pedir una sesión.</p>}
    <button type="button" className="nuevo" onClick={() => setEd({ ...NUEVO })}>+ Nuevo ajuste</button>
  </div>
}

/* LAS DOS CASILLAS (Manu, 22 dic), en cada ajuste y en cada sesión suya, apagadas por
   defecto. La tabla de cada estímulo la pone el centro (Ajustes › Entrenador). */
export function FormaDos({ v, onCambio }: { v: { verificar: boolean, descansos: boolean }, onCambio: (f: { verificar?: boolean, descansos?: boolean }) => void }) {
  return <div className="capp-forma">
    <label className="sw"><input type="checkbox" checked={v.verificar} onChange={e => onCambio({ verificar: e.target.checked })}/>
      <span><b>Verificar el esfuerzo por estímulo</b><small>Tras cada ejercicio, cuántas repes te quedaban; al final, si llegaste al estímulo.</small></span></label>
    <label className="sw"><input type="checkbox" checked={v.descansos} onChange={e => onCambio({ descansos: e.target.checked })}/>
      <span><b>Descansos según el estímulo</b><small>Si no, 1 minuto entre series.</small></span></label>
  </div>
}
