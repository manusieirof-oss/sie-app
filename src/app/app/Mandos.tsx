'use client'
import { MATERIAL_CASA } from '@/lib/hazmeSesion'

/* MANDOS DE LA APP (Entrenamiento, 21 dic): la barrita para subir y bajar (tiempo, días)
   y el material en un desplegable con su lista, en vez de una fila larga de botones. */
export function Barra({ titulo, valor, min, max, paso = 1, texto, onCambio }: { titulo: string, valor: number, min: number, max: number, paso?: number, texto: (v: number) => string, onCambio: (v: number) => void }) {
  return <label className="capp-barra"><span>{titulo}<b>{texto(valor)}</b></span>
    <input type="range" min={min} max={max} step={paso} value={valor} onChange={e => onCambio(+e.target.value)}/>
    <small><i>{texto(min)}</i><i>{texto(max)}</i></small></label>
}
export const minTxt = (m: number) => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`

/** El material: una rejilla de 5 columnas; se toca para marcar lo que tienes (21 dic: el
    desplegable y los botones grandes ocupaban mucho). `sel` son los NOMBRES, como se guarda. */
const CORTO: Record<string, string> = { 'Barra de dominadas': 'Barra dominadas', 'Step o escalón': 'Step', 'Rodillo (foam)': 'Rodillo', 'Bici estática': 'Bici', 'TRX o suspensión': 'TRX', 'Disco o lastre': 'Disco' }
export function MaterialSel({ sel, onCambio }: { sel: string[], onCambio: (l: string[]) => void, titulo?: string }) {
  const lista = MATERIAL_CASA.filter(m => m[0] !== 'nada')
  const elegidos = lista.filter(m => sel.some(x => m[2].test(x) || x === m[1])).map(m => m[1])
  const cambia = (n: string) => onCambio(elegidos.includes(n) ? elegidos.filter(x => x !== n) : [...elegidos, n])
  return <div className="capp-matrej">{lista.map(m => <button key={m[0]} type="button" className={elegidos.includes(m[1]) ? 'on' : ''} onClick={() => cambia(m[1])}>{CORTO[m[1]] || m[1]}</button>)}
    <small>Pared, silla, toalla y suelo ya cuentan siempre.</small></div>
}
/** De nombres (lo guardado) a las claves de «Hazme una sesión». */
export const clavesMaterial = (nombres: string[]) => ['nada', ...MATERIAL_CASA.filter(m => m[0] !== 'nada' && nombres.some(x => m[2].test(x) || x === m[1])).map(m => m[0])]
