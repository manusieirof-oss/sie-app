'use client'
import { Fragment, useState } from 'react'
import { Ic } from '@/lib/icons'
import { Tabla, BotonEditar, BotonBorrar, PuntoColor, SiNo } from './Piezas'
import { iconTipoClase, ICON_OPCIONES } from '@/lib/tipos'
import HorarioGrupo from './HorarioGrupo'

export default function ValoracionTab({ ajustes, set, comoNosConocio, setComoNosConocio, tiposClase, setTiposClase, tiposJornada, setTiposJornada, tiposPlantilla, setTiposPlantilla, deportesLista, setDeportesLista, nuevoComoNos, setNuevoComoNos, nuevoJornada, setNuevoJornada, nuevoPlantilla, setNuevoPlantilla, nuevoDeporte, setNuevoDeporte }: any) {
  /* MISMA FORMA QUE EL RESTO (Manu, 28 dic): cada tipo es una fila con lo que es; el lápiz
     abre el editor (nombre, icono, duración y color) y la papelera lo quita. «+ Añadir»
     abre el mismo editor vacío. */
  const [ed, setEd] = useState<{ i: number | null, tc: any } | null>(null)
  const guardar = () => {
    if (!ed) return
    const nm = String(ed.tc.nombre || '').trim(); if (!nm) return
    if (ed.i == null) setTiposClase((p: any[]) => [...p, { ...ed.tc, nombre: nm, valor: nm.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_') }])
    else setTiposClase((p: any[]) => p.map((x, j) => j === ed.i ? { ...x, ...ed.tc, nombre: nm } : x))
    setEd(null)
  }
  const COLS = '6px 30px minmax(200px,320px) 90px 90px 28px 28px'
  return (
    <>
    <div className="card">
      <div className="card-title" style={{ justifyContent: 'space-between' }}>
        <span className="ct-l"><Ic name="entreno"/> Tipos de clase</span>
        <button className="btn btn-p btn-sm" onClick={() => setEd({ i: null, tc: { nombre: '', icono: '', color: '#5A969E', duracion: 50 } })}>+ Añadir</button>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Los tipos de cita (o de clase) con su color, su icono y lo que dura. Salen en la <b>agenda</b> (color de cada cita y duración al crearla),
        en la <b>ficha</b> del paciente (su tipo de clase de siempre, con el que se crean sus citas), al crear citas desde el <b>taller</b> y el
        <b> móvil</b>, y en la <b>valoración</b> al darlo de alta. «Individual» además dice qué citas gastan los bonos individuales.
      </div>
      <Tabla cols={COLS} cabeceras={['', 'Tipo', 'Duración', 'En grupo']} ancho={610}>
        {tiposClase.map((tc: any, i: number) => (<Fragment key={i}>
          <span style={{ alignSelf: 'stretch', background: tc.color || '#5A969E', borderRadius: 3 }}/>
          <span style={{ display: 'inline-flex', color: tc.color || '#5A969E' }}><Ic name={iconTipoClase(tc.valor, tc.icono)} size={18}/></span>
          <div style={{ fontSize: 14, fontWeight: 600, padding: '10px 6px', cursor: 'pointer' }} onClick={() => setEd({ i, tc: { ...tc } })}>{tc.nombre}</div>
          <span style={{ fontSize: 13 }}>{tc.duracion || 50} min</span>
          <span style={{ fontSize: 13, color: tc.grupo ? 'var(--gd)' : 'var(--grl)', fontWeight: tc.grupo ? 600 : 400 }}>{tc.grupo ? 'Sí' : '—'}</span>
          <BotonEditar onClick={() => setEd({ i, tc: { ...tc } })}/>
          <BotonBorrar onClick={() => { if (tc.valor === 'individual') { alert('«Individual» no se puede quitar: dice qué citas gastan los bonos individuales.'); return } if (confirm(`¿Quitar «${tc.nombre}»? Las citas que ya lo tienen no cambian.`)) setTiposClase((p: any[]) => p.filter((_, j) => j !== i)) }}/>
        </Fragment>))}
      </Tabla>
      {ed && (
        <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) setEd(null) }}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-title">{ed.i == null ? 'Nuevo tipo de clase' : 'Editar tipo de clase'}<button className="modal-close" onClick={() => setEd(null)}><Ic name="cerrar" size={14}/></button></div>
            <div className="field"><label>Nombre</label><input className="input" autoFocus value={ed.tc.nombre} onChange={e => setEd(p => p && ({ ...p, tc: { ...p.tc, nombre: e.target.value } }))} placeholder="ej. Mayores"/></div>
            <div className="g2">
              <div className="field"><label>Icono</label>
                <select className="input" value={ed.tc.icono || ''} onChange={e => setEd(p => p && ({ ...p, tc: { ...p.tc, icono: e.target.value } }))}>
                  <option value="">El de su nombre</option>
                  {ICON_OPCIONES.map(o => <option key={o.name} value={o.name}>{o.label}</option>)}
                </select></div>
              <div className="field"><label>Duración (min)</label><input className="input" type="number" value={ed.tc.duracion || 50} onChange={e => setEd(p => p && ({ ...p, tc: { ...p.tc, duracion: parseInt(e.target.value) || 0 } }))}/></div>
            </div>
            <div className="field"><label>¿Se da también en grupo?</label>
              <SiNo v={!!ed.tc.grupo} on={v => setEd(p => p && ({ ...p, tc: { ...p.tc, grupo: v } }))}/>
              <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 3 }}>Si es que sí, se puede poner en el horario de clases en grupo.</div></div>
            <div className="field"><label>Color en la agenda</label>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <PuntoColor color={ed.tc.color || '#5A969E'} onColor={c => setEd(p => p && ({ ...p, tc: { ...p.tc, color: c } }))}/>
                <span style={{ display: 'inline-flex', color: ed.tc.color || '#5A969E' }}><Ic name={iconTipoClase(ed.tc.valor || '', ed.tc.icono)} size={18}/></span>
                <span style={{ fontSize: 12, color: 'var(--gr)' }}>Así se verá</span>
              </span></div>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn btn-d btn-sm" onClick={() => setEd(null)}>Cancelar</button>
              <button className="btn btn-p btn-sm" onClick={guardar} disabled={!String(ed.tc.nombre || '').trim()}>Guardar</button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--grl)', marginTop: 8 }}>Se guarda en Ajustes con «Guardar cambios».</div>
          </div>
        </div>
      )}
    </div>
    <HorarioGrupo ajustes={ajustes} set={set} tiposClase={tiposClase}/>
    </>
  )
}
