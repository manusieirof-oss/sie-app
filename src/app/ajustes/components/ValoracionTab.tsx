'use client'
import { Fragment, useState } from 'react'
import { Ic } from '@/lib/icons'
import { CabezaGrupo, Tabla } from './Piezas'
import { iconTipoClase, ICON_OPCIONES } from '@/lib/tipos'

export default function ValoracionTab({ ajustes, set, comoNosConocio, setComoNosConocio, tiposClase, setTiposClase, tiposJornada, setTiposJornada, tiposPlantilla, setTiposPlantilla, deportesLista, setDeportesLista, nuevoComoNos, setNuevoComoNos, nuevoJornada, setNuevoJornada, nuevoPlantilla, setNuevoPlantilla, nuevoDeporte, setNuevoDeporte }: any) {
  const [nuevo, setNuevo] = useState('')
  const añadir = () => { const nm = nuevo.trim(); if (!nm) return; setTiposClase((p: any[]) => [...p, { valor: nm.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_'), icono: '', nombre: nm, color: '#5A969E', duracion: 50 }]); setNuevo('') }
  const pon = (i: number, c: any) => setTiposClase((p: any[]) => p.map((x, j) => j === i ? { ...x, ...c } : x))
  const COLS = '6px 30px minmax(200px,300px) 130px 110px 44px 28px'
  const inp: React.CSSProperties = { fontSize: 13, padding: '4px 6px' }
  return (
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="entreno"/> Tipos de clase</span></div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Los tipos de cita (o de clase) con su color, su icono y lo que dura. Salen en la <b>agenda</b> (color de cada cita y duración al crearla),
        en la <b>ficha</b> del paciente (su tipo de clase de siempre, con el que se crean sus citas), al crear citas desde el <b>taller</b> y el
        <b> móvil</b>, y en la <b>valoración</b> al darlo de alta. «Individual» además dice qué citas gastan los bonos individuales.
        Más adelante: clases individuales y en grupo, con su horario.
      </div>
      <CabezaGrupo t="Tipos" ayuda={`${tiposClase.length} tipos`}/>
      <Tabla cols={COLS} cabeceras={['', 'Nombre', 'Icono', 'Duración', 'Color']} ancho={640}>
        {tiposClase.map((tc: any, i: number) => (<Fragment key={i}>
          <span style={{ alignSelf: 'stretch', background: tc.color || '#5A969E', borderRadius: 3 }}/>
          <span style={{ display: 'inline-flex', color: tc.color || '#5A969E' }}><Ic name={iconTipoClase(tc.valor, tc.icono)} size={18}/></span>
          <input className="input" style={{ ...inp, fontWeight: 600, fontSize: 14, border: '1px solid transparent', background: 'transparent' }} value={tc.nombre} onChange={e => pon(i, { nombre: e.target.value })} title="Toca para cambiar el nombre"/>
          <select className="input" value={tc.icono || ''} onChange={e => pon(i, { icono: e.target.value })} style={{ ...inp, fontSize: 12 }}>
            <option value="">Auto</option>
            {ICON_OPCIONES.map(o => <option key={o.name} value={o.name}>{o.label}</option>)}
          </select>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input className="input" type="number" value={tc.duracion || 50} onChange={e => pon(i, { duracion: parseInt(e.target.value) || 0 })} style={{ ...inp, width: 60, textAlign: 'center' }}/>
            <span style={{ fontSize: 11, color: 'var(--grl)' }}>min</span>
          </span>
          <input type="color" value={tc.color || '#5A969E'} onChange={e => pon(i, { color: e.target.value })} style={{ width: 34, height: 28, border: 'none', background: 'none', padding: 0 }}/>
          <button className="btn btn-t btn-sm" style={{ padding: '4px 7px' }} title="Quitar" onClick={() => { if (confirm(`¿Quitar «${tc.nombre}»? Las citas que ya lo tienen no cambian.`)) setTiposClase((p: any[]) => p.filter((_, j) => j !== i)) }}><Ic name="cerrar" size={11}/></button>
        </Fragment>))}
      </Tabla>
      <div style={{ display: 'flex', gap: 6, marginTop: 10, maxWidth: 480 }}>
        <input className="input" placeholder="Nuevo tipo (ej. Mayores)" style={{ ...inp, flex: 1 }} value={nuevo} onChange={e => setNuevo(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') añadir() }}/>
        <button className="btn btn-t btn-sm" onClick={añadir}>+ Añadir</button>
      </div>
    </div>
  )
}
