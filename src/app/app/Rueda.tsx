'use client'
import { useEffect, useRef } from 'react'

/* RUEDA (Manu, 22 dic): como el selector de hora del móvil. Se desliza y el del centro es
   el elegido. En el estímulo, hacia abajo van los más intensos. */
const ALTO = 30
export default function Rueda({ titulo, opciones, valor, onCambio }: { titulo: string, opciones: [string, string][], valor: string, onCambio: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null), t = useRef<any>(null)
  const idx = Math.max(0, opciones.findIndex(o => o[0] === valor))
  useEffect(() => { const el = ref.current; if (el && Math.round(el.scrollTop / ALTO) !== idx) el.scrollTop = idx * ALTO }, [idx])
  const alMover = () => {
    clearTimeout(t.current)
    t.current = setTimeout(() => { const el = ref.current; if (!el) return; const k = Math.min(opciones.length - 1, Math.max(0, Math.round(el.scrollTop / ALTO))); if (opciones[k][0] !== valor) onCambio(opciones[k][0]) }, 120)
  }
  return <div className="capp-rueda"><small>{titulo}</small>
    <div className="marco"><div className="sel"/>
      <div ref={ref} className="rodillo" onScroll={alMover} role="listbox" aria-label={titulo}>
        <div style={{ height: ALTO }}/>
        {opciones.map(([v, tx], k) => <button key={v} type="button" role="option" aria-selected={k === idx} className={k === idx ? 'on' : ''}
          onClick={() => { ref.current?.scrollTo({ top: k * ALTO, behavior: 'smooth' }); onCambio(v) }}>{tx}</button>)}
        <div style={{ height: ALTO }}/>
      </div>
    </div>
  </div>
}
