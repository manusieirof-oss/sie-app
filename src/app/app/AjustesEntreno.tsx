'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Desplegable, Mandos3, minTxt, useOpciones } from './Mandos'

/* AJUSTAR MI ENTRENAMIENTO (Manu, 21-22 dic): varios ajustes guardados con nombre («10 min
   sin material», «1 h 30 con cardio»). Los tres mandos de «Entrena ya» (tiempo, estrellas,
   cardio), el material y qué trabajar en desplegables con casillas. Datos: sql/app-74. */
export type Ajuste = { id?: string, nombre: string, minutos: number, estrellas: number, cardio: boolean, material: string[], musculos: string[], movs: string[] }
export const resumenAjuste = (a: Ajuste) => [minTxt(a.minutos), '★'.repeat(a.estrellas || 3), a.cardio ? 'con cardio' : null, (a.material || []).length ? a.material.join(', ') : 'sin material'].filter(Boolean).join(' · ')
const nombreAuto = (a: Ajuste) => `${minTxt(a.minutos)} ${a.material.length ? 'con material' : 'sin material'}${a.cardio ? ' y cardio' : ''}`
const NUEVO: Ajuste = { nombre: '', minutos: 30, estrellas: 3, cardio: false, material: [], musculos: [], movs: [] }
export const limpiaAjuste = (a: any): Ajuste => ({ ...NUEVO, ...a, material: a?.material || [], musculos: a?.musculos || [], movs: a?.movs || [] })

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
    const { data, error } = await supabase.rpc('app_guardar_ajuste', { aid: ed.id || null, nom, mins: ed.minutos, est: ed.estrellas, card: ed.cardio, mat: ed.material, mus: ed.musculos, mov: ed.movs })
    // Lo último guardado queda también como «mi material y mi tiempo» (lo ve su entrenador).
    await supabase.rpc('app_guardar_prefs_casa', { material: ed.material, minutos: ed.minutos, veces: null })
    setMsg(error || !data ? 'No se ha podido guardar.' : '✓ Guardado'); setEd(null); cargar(); setTimeout(() => setMsg(''), 2500)
  }
  if (lista === null) return null
  if (ed) return <div className="capp-ajuste">
    <input className="capp-campo" value={ed.nombre} onChange={e => setEd({ ...ed, nombre: e.target.value })} placeholder={nombreAuto(ed)} maxLength={60} aria-label="Nombre del ajuste"/>
    <Mandos3 min={ed.minutos} est={ed.estrellas} cardio={ed.cardio} minimo={5} onMin={m => setEd({ ...ed, minutos: m })} onEst={n => setEd({ ...ed, estrellas: n })} onCardio={c => setEd({ ...ed, cardio: c })}/>
    <Desplegable titulo="¿Qué material tienes?" vacio="Sin material (pared, silla, toalla y suelo ya cuentan)" opciones={op.material} sel={ed.material} onCambio={l => setEd({ ...ed, material: l })}/>
    <Desplegable titulo="Músculos" vacio="Todos" opciones={op.musculos} sel={ed.musculos} onCambio={l => setEd({ ...ed, musculos: l })}/>
    <Desplegable titulo="Movimientos" vacio="Todos" opciones={op.movs} sel={ed.movs} onCambio={l => setEd({ ...ed, movs: l })}/>
    <div className="capp-mini-op dos"><button type="button" onClick={() => setEd(null)}>Cancelar</button><button type="button" className="on" onClick={guardar}>Guardar ajuste</button></div>
  </div>
  return <div className="capp-ajustes">
    {msg && <p className="ok">{msg}</p>}
    {lista.map(a => <div key={a.id} className="fila">
      <span><b>{a.nombre}</b><small>{resumenAjuste(a)}</small></span>
      <button type="button" onClick={() => setEd({ ...a })} aria-label="Cambiar">✎</button>
      <button type="button" onClick={async () => { if (!confirm('¿Borrar este ajuste?')) return; await supabase.rpc('app_borrar_ajuste', { aid: a.id }); cargar() }} aria-label="Borrar">✕</button>
    </div>)}
    {!lista.length && <p className="vac">Guarda tus formas de entrenar (por ejemplo, «10 min sin material» o «1 h con cardio») y elígelas al pedir una sesión.</p>}
    <button type="button" className="nuevo" onClick={() => setEd({ ...NUEVO })}>+ Nuevo ajuste</button>
  </div>
}
