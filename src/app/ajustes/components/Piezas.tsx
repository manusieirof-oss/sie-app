'use client'
import { useRef, useState } from 'react'
import { Ic } from '@/lib/icons'

// ---------------------------------------------------------------------------
// LAS PIEZAS COMUNES de Intensidades, Ejecución y lado y Tiempo de trabajo: así las tres
// pestañas se ven igual (Manu, 28 dic).
// ---------------------------------------------------------------------------

/** Título del bloque y su explicación; con lápiz, se pueden cambiar. */
export function CabezaGrupo({ t, ayuda, onT, onAyuda, onQuitar }: { t: string, ayuda: string, onT?: (v: string) => void, onAyuda?: (v: string) => void, onQuitar?: () => void }) {
  const [ed, setEd] = useState(false)
  if (ed && onT) return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
      <input className="input" style={{ fontSize: 14, fontWeight: 600, padding: '4px 6px', width: 220 }} value={t} onChange={e => onT(e.target.value)} autoFocus/>
      <input className="input" style={{ fontSize: 12, padding: '4px 6px', flex: 1, minWidth: 200 }} value={ayuda} placeholder="Qué entra en este grupo…" onChange={e => onAyuda?.(e.target.value)}/>
      <button className="btn btn-s btn-sm" onClick={() => setEd(false)}>Listo</button>
    </div>)
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
      <b style={{ fontSize: 14 }}>{t}</b><span style={{ fontSize: 11.5, color: 'var(--gr)' }}>{ayuda}</span>
      {onT && <BotonEditar onClick={() => setEd(true)} title="Cambiar el nombre del grupo"/>}
      {onQuitar && <BotonBorrar onClick={onQuitar} title="Quitar el grupo (está vacío)"/>}
    </div>)
}

/** La rejilla con su cabecera, igual que la de Intensidades. */
export function Tabla({ cols, cabeceras, ancho, children }: { cols: string, cabeceras: string[], ancho: number, children: React.ReactNode }) {
  const cab: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)', lineHeight: 1.2 }
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '4px 10px', alignItems: 'center', minWidth: ancho }}>
        <span/>{cabeceras.map((c, i) => <span key={i} style={cab}>{c}</span>)}
        {cols.split(' ').length > cabeceras.length + 1 && Array.from({ length: cols.split(' ').length - cabeceras.length - 1 }, (_, i) => <span key={'v' + i}/>)}
        {children}
      </div>
    </div>)
}

/** Nombre (editable si se puede) y, debajo, su descripción recortada que se abre al tocarla. */
export function NombreDesc({ nombre, desc, abierta, onAbrir, onNombre }: { nombre: string, desc: string, abierta?: boolean, onAbrir?: () => void, onNombre?: (v: string) => void, onDesc?: (v: string) => void, onPartida?: () => void }) {
  return (
    <div style={{ minWidth: 0, padding: '6px 0' }}>
      {onNombre
        ? <input className="input" style={{ fontSize: 14, fontWeight: 600, padding: '4px 6px', border: '1px solid transparent', background: 'transparent', width: '100%' }}
            value={nombre} onChange={e => onNombre(e.target.value)} title="Toca para cambiar el nombre"/>
        : <div style={{ fontSize: 14, fontWeight: 600, padding: '4px 6px' }}>{nombre}</div>}
      {onAbrir
        ? <button type="button" onClick={onAbrir}
            style={{ display: 'block', textAlign: 'left', border: 0, background: 'none', padding: '0 6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: 11.5, color: desc ? 'var(--gr)' : 'var(--gd)', lineHeight: 1.35 }}>
            {abierta ? '▴ cerrar' : desc ? (desc.length > 70 ? desc.slice(0, 70) + '… ▾' : desc + ' ▾') : '+ Añadir descripción'}</button>
        : <div style={{ padding: '0 6px', fontSize: 11.5, color: 'var(--gr)', lineHeight: 1.35 }}>{desc}</div>}
    </div>)
}

/** La descripción abierta, a lo ancho de la fila. */
export function DescAbierta({ valor, onDesc, onPartida }: { valor: string, onDesc: (v: string) => void, onPartida?: () => void }) {
  return (
    <div style={{ gridColumn: '2 / -1', display: 'grid', gap: 6, padding: '4px 0 10px' }}>
      <textarea className="input" rows={3} style={{ fontSize: 12.5, lineHeight: 1.45 }} value={valor} onChange={e => onDesc(e.target.value)} placeholder="Qué es, cómo se reconoce, ejemplos…"/>
      {onPartida && <div style={{ display: 'flex' }}><button type="button" className="btn btn-t btn-sm" style={{ marginLeft: 'auto' }} onClick={onPartida}>Texto de partida</button></div>}
    </div>)
}

/** Sí / No con dos chips, como en el resto de pestañas. */
export function SiNo({ v, on }: { v: boolean, on: (v: boolean) => void }) {
  return (
    <span style={{ display: 'flex', gap: 4 }}>
      <button type="button" className={`chip-sel ${v ? 'on' : ''}`} onClick={() => on(true)}>Sí</button>
      <button type="button" className={`chip-sel ${!v ? 'on' : ''}`} onClick={() => on(false)}>No</button>
    </span>)
}

/* LOS MISMOS BOTONES EN TODO AJUSTES (Manu, 28 dic): un lápiz gris para editar y una
   papelera roja para quitar, como en Servicios. Nada de ✕ ni botones con borde. */
export function BotonEditar({ onClick, title = 'Editar' }: { onClick: () => void, title?: string }) {
  return <button type="button" onClick={onClick} title={title} style={{ color: 'var(--grl)', background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', padding: 4 }}><Ic name="editar" size={14}/></button>
}
export function BotonBorrar({ onClick, title = 'Quitar' }: { onClick: () => void, title?: string }) {
  return <button type="button" onClick={onClick} title={title} style={{ color: 'var(--red)', background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', padding: 4 }}><Ic name="papelera" size={14}/></button>
}
/** El color como un punto redondo: al tocarlo se elige otro (sin el cuadrado del navegador). */
export function PuntoColor({ color, onColor }: { color: string, onColor: (c: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" title="Cambiar el color" onClick={() => ref.current?.click()}
        style={{ width: 20, height: 20, borderRadius: 99, background: color, border: '2px solid #fff', boxShadow: '0 0 0 1px var(--bd)', cursor: 'pointer', padding: 0 }}/>
      <input ref={ref} type="color" value={color} onChange={e => onColor(e.target.value)} style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }} tabIndex={-1}/>
    </span>)
}
