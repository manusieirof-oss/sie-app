'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Barra, MaterialSel, minTxt } from './Mandos'

/* AJUSTAR MI ENTRENAMIENTO (Manu, 21 dic): varios ajustes guardados con nombre («10 min sin
   material», «30 min con material», «1 h 30 con cardio»): tiempo, dificultad, cardio y
   material. «Hazme una sesión» los ofrece para elegir uno. Datos: sql/app-74. */
export type Ajuste = { id?: string, nombre: string, minutos: number, intensidad: 'suave' | 'media' | 'intensa', cardio: boolean, material: string[] }
export const resumenAjuste = (a: Ajuste) => [minTxt(a.minutos), a.intensidad, a.cardio ? 'con cardio' : null, a.material.length ? a.material.join(', ') : 'sin material'].filter(Boolean).join(' · ')
const nombreAuto = (a: Ajuste) => `${minTxt(a.minutos)} ${a.material.length ? 'con material' : 'sin material'}${a.cardio ? ' y cardio' : ''}`
const NUEVO: Ajuste = { nombre: '', minutos: 30, intensidad: 'media', cardio: false, material: [] }

export default function AjustesEntreno() {
  const [lista, setLista] = useState<Ajuste[] | null>(null)
  const [ed, setEd] = useState<Ajuste | null>(null)
  const [msg, setMsg] = useState('')
  const cargar = () => supabase.rpc('app_mis_ajustes').then(({ data, error }) => setLista(error ? [] : (data as any[]) || []))
  useEffect(() => { cargar() }, [])
  async function guardar() {
    if (!ed) return
    const nom = ed.nombre.trim() || nombreAuto(ed)
    const { data, error } = await supabase.rpc('app_guardar_ajuste', { aid: ed.id || null, nom, mins: ed.minutos, inten: ed.intensidad, card: ed.cardio, mat: ed.material })
    // Lo último guardado queda también como «mi material y mi tiempo» (lo ve su entrenador).
    await supabase.rpc('app_guardar_prefs_casa', { material: ed.material, minutos: ed.minutos, veces: null })
    setMsg(error || !data ? 'No se ha podido guardar.' : '✓ Guardado'); setEd(null); cargar(); setTimeout(() => setMsg(''), 2500)
  }
  if (lista === null) return null
  if (ed) return <div className="capp-ajuste">
    <input className="capp-campo" value={ed.nombre} onChange={e => setEd({ ...ed, nombre: e.target.value })} placeholder={nombreAuto(ed)} maxLength={60} aria-label="Nombre del ajuste"/>
    <Barra titulo="Tiempo" valor={ed.minutos} min={5} max={120} paso={5} texto={minTxt} onCambio={m => setEd({ ...ed, minutos: m })}/>
    <b>Dificultad</b>
    <div className="capp-mini-op">{(['suave', 'media', 'intensa'] as const).map(k => <button key={k} type="button" className={ed.intensidad === k ? 'on' : ''} onClick={() => setEd({ ...ed, intensidad: k })}>{k[0].toUpperCase() + k.slice(1)}</button>)}</div>
    <b>Cardio</b>
    <div className="capp-mini-op">{[[false, 'Sin cardio'], [true, 'Con cardio']].map(([v, t]) => <button key={String(v)} type="button" className={ed.cardio === v ? 'on' : ''} onClick={() => setEd({ ...ed, cardio: v as boolean })}>{t as string}</button>)}</div>
    <b>Material</b>
    <MaterialSel sel={ed.material} onCambio={m => setEd({ ...ed, material: m })}/>
    <div className="capp-mini-op dos"><button type="button" onClick={() => setEd(null)}>Cancelar</button><button type="button" className="on" onClick={guardar}>Guardar ajuste</button></div>
  </div>
  return <div className="capp-ajustes">
    {msg && <p className="ok">{msg}</p>}
    {lista.map(a => <div key={a.id} className="fila">
      <span><b>{a.nombre}</b><small>{resumenAjuste(a)}</small></span>
      <button type="button" onClick={() => setEd({ ...a, material: a.material || [] })} aria-label="Cambiar">✎</button>
      <button type="button" onClick={async () => { if (!confirm('¿Borrar este ajuste?')) return; await supabase.rpc('app_borrar_ajuste', { aid: a.id }); cargar() }} aria-label="Borrar">✕</button>
    </div>)}
    {!lista.length && <p className="vac">Guarda tus formas de entrenar (por ejemplo, «10 min sin material» o «1 h con cardio») y elígelas al pedir una sesión.</p>}
    <button type="button" className="nuevo" onClick={() => setEd({ ...NUEVO })}>+ Nuevo ajuste</button>
  </div>
}
