'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Mandos3, minTxt } from './Mandos'
import { Cuadros4, useOpciones } from './ElegirEntreno'
import { CAPS_ORDEN, PREF_DEFECTO, limpiaPref, type PrefEst } from '@/lib/dosisCap'

/* AJUSTAR MI ENTRENAMIENTO (Manu, 21-22 dic): varios ajustes guardados con nombre («10 min
   sin material», «1 h 30 con cardio»). Los tres mandos de «Entrena ya» (tiempo, estrellas,
   cardio), el material y qué trabajar en desplegables con casillas. Datos: sql/app-74. */
export type Ajuste = { id?: string, nombre: string, donde: 'casa' | 'gimnasio', minutos: number, estrellas: number, cardio: boolean, material: string[], musculos: string[], movs: string[], sinEst: string[] }
export const resumenAjuste = (a: Ajuste) => [a.donde === 'gimnasio' ? 'Gimnasio' : 'Casa', minTxt(a.minutos), '★'.repeat(a.estrellas || 3), a.cardio ? 'con cardio' : null, a.donde === 'gimnasio' ? null : (a.material || []).length ? a.material.join(', ') : 'sin material'].filter(Boolean).join(' · ')
const nombreAuto = (a: Ajuste) => a.donde === 'gimnasio' ? `${minTxt(a.minutos)} en el gimnasio${a.cardio ? ' con cardio' : ''}`
  : `${minTxt(a.minutos)} en casa ${a.material.length ? 'con material' : 'sin material'}${a.cardio ? ' y cardio' : ''}`
const NUEVO: Ajuste = { nombre: '', donde: 'casa', minutos: 30, estrellas: 3, cardio: false, material: [], musculos: [], movs: [], sinEst: [] }
export const limpiaAjuste = (a: any): Ajuste => ({ ...NUEVO, ...a, donde: a?.donde === 'gimnasio' ? 'gimnasio' : 'casa', material: a?.material || [], musculos: a?.musculos || [], movs: a?.movs || [], sinEst: a?.sinEst || [] })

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
    // Lo último guardado queda también como «mi material y mi tiempo» (lo ve su entrenador).
    await supabase.rpc('app_guardar_prefs_casa', { material: ed.material, minutos: ed.minutos, veces: null })
    setMsg(error || !data ? 'No se ha podido guardar.' : '✓ Guardado'); setEd(null); cargar(); setTimeout(() => setMsg(''), 2500)
  }
  if (lista === null) return null
  if (ed) return <div className="capp-ajuste">
    <input className="capp-campo" value={ed.nombre} onChange={e => setEd({ ...ed, nombre: e.target.value })} placeholder={nombreAuto(ed)} maxLength={60} aria-label="Nombre del ajuste"/>
    <div className="capp-mini-op">{([['casa', 'En casa'], ['gimnasio', 'En el gimnasio']] as const).map(([k, t]) => <button key={k} type="button" className={ed.donde === k ? 'on' : ''} onClick={() => setEd({ ...ed, donde: k })}>{t}</button>)}</div>
    <Mandos3 min={ed.minutos} est={ed.estrellas} cardio={ed.cardio} minimo={5} onMin={m => setEd({ ...ed, minutos: m })} onEst={n => setEd({ ...ed, estrellas: n })} onCardio={c => setEd({ ...ed, cardio: c })}/>
    <Cuadros4 op={op} val={ed} gimnasio={ed.donde === 'gimnasio'} onCambio={v => setEd({ ...ed, ...v })}/>
    <div className="capp-mini-op dos"><button type="button" onClick={() => setEd(null)}>Cancelar</button><button type="button" className="on" onClick={guardar}>Guardar ajuste</button></div>
  </div>
  return <div className="capp-ajustes">
    <FormaEntrenar/>
    <h5 className="capp-ajtit">Mis ajustes guardados</h5>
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

/* MI FORMA DE ENTRENAR (22 dic): verificar el esfuerzo y los descansos según el estímulo,
   apagados por defecto, y la tabla de cada estímulo, que se puede cambiar. Entrena ya no lo usa. */
function FormaEntrenar() {
  const [p, setP] = useState<PrefEst | null>(null)
  const [tabla, setTabla] = useState(false)
  const [ok, setOk] = useState('')
  useEffect(() => { supabase.rpc('app_mi_pref_estimulo').then(({ data, error }) => setP(error ? null : limpiaPref(data))) }, [])
  if (!p) return null
  const guarda = async (n: PrefEst) => {
    setP(n); const { data, error } = await supabase.rpc('app_guardar_pref_estimulo', { ver: n.verificar, des: n.descansos, tab: n.tabla })
    setOk(error || !data ? 'No se ha podido guardar.' : '✓ Guardado'); setTimeout(() => setOk(''), 1800)
  }
  const fila = (k: string, c: keyof PrefEst['tabla'][string], v: number) => setP({ ...p, tabla: { ...p.tabla, [k]: { ...p.tabla[k], [c]: Math.max(0, v) } } })
  return <div className="capp-forma">
    <h5 className="capp-ajtit">Mi forma de entrenar <small>(para Hazme y Mis sesiones)</small></h5>
    <label className="sw"><input type="checkbox" checked={p.verificar} onChange={e => guarda({ ...p, verificar: e.target.checked })}/>
      <span><b>Verificar el esfuerzo por estímulo</b><small>Tras cada ejercicio, cuántas repes te quedaban; al final, si llegaste al estímulo.</small></span></label>
    <label className="sw"><input type="checkbox" checked={p.descansos} onChange={e => guarda({ ...p, descansos: e.target.checked })}/>
      <span><b>Descansos según el estímulo</b><small>Si no, 1 minuto entre series.</small></span></label>
    <button type="button" className="ver" onClick={() => setTabla(t => !t)}>{tabla ? 'Ocultar los valores' : 'Ver y cambiar los valores'}</button>
    {tabla && <div className="tabla">
      <div className="f cab"><span>Estímulo</span><span>Repes</span><span>Te quedan</span><span>Descanso (s)</span></div>
      {CAPS_ORDEN.map(([k, t]) => { const f = p.tabla[k]; return <div key={k} className="f">
        <span>{t}</span>
        <input type="number" inputMode="numeric" value={f.reps} onChange={e => fila(k, 'reps', +e.target.value)} aria-label={`Repes de ${t}`}/>
        <span className="dos"><input type="number" inputMode="numeric" value={f.rirMin} onChange={e => fila(k, 'rirMin', +e.target.value)} aria-label={`Mínimo que te quedan en ${t}`}/>–<input type="number" inputMode="numeric" value={f.rirMax} onChange={e => fila(k, 'rirMax', +e.target.value)} aria-label={`Máximo que te quedan en ${t}`}/></span>
        <input type="number" inputMode="numeric" step={15} value={f.descanso} onChange={e => fila(k, 'descanso', +e.target.value)} aria-label={`Descanso de ${t}`}/>
      </div> })}
      <div className="bot"><button type="button" onClick={() => guarda({ ...p, tabla: PREF_DEFECTO.tabla })}>Volver a los de siempre</button><button type="button" className="on" onClick={() => guarda(p)}>Guardar valores</button></div>
    </div>}
    {ok && <p className="ok">{ok}</p>}
  </div>
}
