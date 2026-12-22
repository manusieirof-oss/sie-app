'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Mandos3, minTxt } from './Mandos'
import Ico from './Ico'
import type { Estructura } from './Entrenando'
import { ESTR_DEFECTO, EstructuraSel, limpiaEstr, resumenEstr, type EstrCfg } from './Estructura'
import { Cuadros4, useOpciones } from './ElegirEntreno'

/* AJUSTAR MI ENTRENAMIENTO (Manu, 21-22 dic): varios ajustes guardados con nombre («10 min
   sin material», «1 h 30 con cardio»). Los tres mandos de «Entrena ya» (tiempo, estrellas,
   cardio), el material y qué trabajar en desplegables con casillas. Datos: sql/app-74. */
export type Ajuste = { id?: string, nombre: string, donde: 'casa' | 'gimnasio', minutos: number, estrellas: number, cardio: boolean, material: string[], musculos: string[], movs: string[], sinEst: string[], verificar: boolean, descansos: boolean, estructura: Estructura, estr: EstrCfg }
export const resumenAjuste = (a: Ajuste) => [a.donde === 'gimnasio' ? 'Gimnasio' : 'Casa', minTxt(a.minutos), a.estructura !== 'uno' ? resumenEstr(a.estructura, a.estr).toLowerCase() : null, '★'.repeat(a.estrellas || 3), a.cardio ? 'con cardio' : null, a.donde === 'gimnasio' ? null : (a.material || []).length ? a.material.join(', ') : 'sin material'].filter(Boolean).join(' · ')
const nombreAuto = (a: Ajuste) => a.donde === 'gimnasio' ? `${minTxt(a.minutos)} en el gimnasio${a.cardio ? ' con cardio' : ''}`
  : `${minTxt(a.minutos)} en casa ${a.material.length ? 'con material' : 'sin material'}${a.cardio ? ' y cardio' : ''}`
const NUEVO: Ajuste = { nombre: '', donde: 'casa', minutos: 30, estrellas: 3, cardio: false, material: [], musculos: [], movs: [], sinEst: [], verificar: false, descansos: false, estructura: 'uno', estr: ESTR_DEFECTO.uno }
export const limpiaAjuste = (a: any): Ajuste => ({ ...NUEVO, ...a, donde: a?.donde === 'gimnasio' ? 'gimnasio' : 'casa', material: a?.material || [], musculos: a?.musculos || [], movs: a?.movs || [], sinEst: a?.sinEst || [], verificar: !!a?.verificar, descansos: !!a?.descansos, estructura: ['circuito', 'superseries'].includes(a?.estructura) ? a.estructura : 'uno',
  estr: limpiaEstr(['circuito', 'superseries'].includes(a?.estructura) ? a.estructura : 'uno', a?.estr) })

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
    if (data) { let r = await supabase.rpc('app_ajuste_forma3', { aid: data, ver: ed.verificar, des: ed.descansos, est: ed.estructura, cfg: ed.estr })
      if (r.error) r = await supabase.rpc('app_ajuste_forma2', { aid: data, ver: ed.verificar, des: ed.descansos, est: ed.estructura })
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
    <EstructuraSel e={ed.estructura} cfg={ed.estr} onCambio={(e, c) => setEd({ ...ed, estructura: e, estr: c })}/>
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
   defecto. Plegadas como «Estructura del entrenamiento»: al abrir, qué es y para qué sirve,
   y elegir sí o no. La tabla de cada estímulo la pone el centro (Ajustes › Entrenador). */
function Plegable({ t, si, onSi, como, para }: { t: string, si: boolean, onSi: (v: boolean) => void, como: string, para: string }) {
  const [abierto, setAbierto] = useState(false)
  return <div className={`capp-estrsel ${abierto ? 'abierto' : ''}`}>
    <button type="button" className="cab" onClick={() => setAbierto(a => !a)}><span><b className="una">{t}</b><small>{si ? 'Sí' : 'No'}</small></span><i>{abierto ? '▴' : '▾'}</i></button>
    {abierto && <div className="cuerpo"><div className="det" style={{ paddingLeft: 8 }}>
      <p><b>Qué hace:</b> {como}</p><p><b>Para qué sirve:</b> {para}</p>
      <div className="capp-mini-op"><button type="button" className={!si ? 'on' : ''} onClick={() => onSi(false)}>No</button><button type="button" className={si ? 'on' : ''} onClick={() => onSi(true)}>Sí</button></div>
    </div></div>}
  </div>
}
export function FormaDos({ v, onCambio }: { v: { verificar: boolean, descansos: boolean }, onCambio: (f: { verificar?: boolean, descansos?: boolean }) => void }) {
  return <>
    <Plegable t="Verificar esfuerzo por estímulo" si={v.verificar} onSi={x => onCambio({ verificar: x })}
      como="Al acabar cada ejercicio te pregunta cuántas repeticiones te quedaban en la recámara. Al final del entreno te dice, ejercicio a ejercicio, si llegaste al estímulo que buscabas (fuerza, hipertrofia…) y qué hacer: subir peso, bajarlo o mantenerlo."
      para="Para que el entreno sirva de verdad: si buscas hipertrofia y te quedaban 6 repes, el estímulo no llega. Así te vas corrigiendo tú solo."/>
    <Plegable t="Descansos por estímulo" si={v.descansos} onSi={x => onCambio({ descansos: x })}
      como="Al marcar cada serie como hecha te sale la cuenta atrás del descanso. Uno a uno, el que pide el estímulo de ese ejercicio (más largo en fuerza máxima, más corto en resistencia); en circuito o superseries, el que elegiste en su estructura. Si no lo activas, no hay cuenta atrás: pasas directamente a lo siguiente."
      para="Descansar lo justo: ni tan poco que no rindas, ni tanto que se pierda el estímulo."/>
  </>
}
