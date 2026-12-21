'use client'
import { useState } from 'react'
import { MATERIAL_CASA } from '@/lib/hazmeSesion'

/* MANDOS DE LA APP (Entrenamiento, 21 dic): la barrita para subir y bajar (tiempo, días)
   y el material en un desplegable con su lista, en vez de una fila larga de botones. */
export function Barra({ titulo, valor, min, max, paso = 1, texto, onCambio }: { titulo: string, valor: number, min: number, max: number, paso?: number, texto: (v: number) => string, onCambio: (v: number) => void }) {
  return <label className="capp-barra"><span>{titulo}<b>{texto(valor)}</b></span>
    <input type="range" min={min} max={max} step={paso} value={valor} onChange={e => onCambio(+e.target.value)}/>
    <small><i>{texto(min)}</i><i>{texto(max)}</i></small></label>
}
export const minTxt = (m: number) => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`

/** El material: un botón que enseña lo elegido y, al tocarlo, la lista para marcar lo que tienes.
    `sel` son los NOMBRES (como se guarda en «Mi material»); «Nada» siempre vale. */
export function MaterialSel({ sel, onCambio, titulo = '¿Qué material tienes?' }: { sel: string[], onCambio: (l: string[]) => void, titulo?: string }) {
  const [abierto, setAbierto] = useState(false)
  const lista = MATERIAL_CASA.filter(m => m[0] !== 'nada')
  const elegidos = lista.filter(m => sel.some(x => m[2].test(x) || x === m[1])).map(m => m[1])
  const cambia = (n: string) => onCambio(elegidos.includes(n) ? elegidos.filter(x => x !== n) : [...elegidos, n])
  return <>
    <button type="button" className="capp-matsel" onClick={() => setAbierto(true)}>
      <span><small>{titulo}</small><b>{elegidos.length ? elegidos.join(', ') : 'Sin material (tu cuerpo)'}</b></span><i>▾</i></button>
    {abierto && <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) setAbierto(false) }}>
      <div className="capp-hoja capp-matlista" role="dialog" aria-label="Material">
        <button type="button" className="cerrar" onClick={() => setAbierto(false)} aria-label="Cerrar">✕</button>
        <h2>Tu material</h2><p className="sub">Marca lo que tienes. Pared, silla, toalla o suelo ya se cuentan siempre.</p>
        {lista.map(m => <button key={m[0]} type="button" className={elegidos.includes(m[1]) ? 'on' : ''} onClick={() => cambia(m[1])}><i>{elegidos.includes(m[1]) ? '✓' : ''}</i>{m[1]}</button>)}
        <button type="button" className="capp-boton" onClick={() => setAbierto(false)}>Listo</button>
      </div></div>}
  </>
}
/** De nombres (lo guardado) a las claves de «Hazme una sesión». */
export const clavesMaterial = (nombres: string[]) => ['nada', ...MATERIAL_CASA.filter(m => m[0] !== 'nada' && nombres.some(x => m[2].test(x) || x === m[1])).map(m => m[0])]
