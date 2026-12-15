'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import VertebrasElegir, { textoVertebras, zonaDeVertebras } from './VertebrasElegir'

/** En la ficha: las vértebras de una patología de columna, con botón para marcarlas. */
export default function VertebrasPatologia({ p }: { p: any }) {
  const [v, setV] = useState<string[]>(p.vertebras || [])
  const [abierto, setAbierto] = useState(false)
  const [error, setError] = useState('')
  async function guardar(n: string[]) {
    setV(n); setError('')
    const z = zonaDeVertebras(n)
    const { error } = await supabase.from('patologias').update({ vertebras: n.length ? n : null, ...(z ? { zona: z } : {}) }).eq('id', p.id)
    if (error) setError(/vertebras/.test(error.message) ? 'Falta el SQL (patologias-vertebras.sql).' : error.message)
  }
  return (
    <div style={{ marginTop: 3 }} onClick={e => e.stopPropagation()}>
      <button type="button" onClick={() => setAbierto(a => !a)}
        style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, color: v.length ? 'var(--gd)' : 'var(--grl)' }}>
        🦴 {v.length ? textoVertebras(v) : 'Marcar vértebras'}{abierto ? ' ▴' : ' ▾'}</button>
      {abierto && <VertebrasElegir valor={v} onCambio={guardar}/>}
      {error && <div style={{ fontSize: 11.5, color: 'var(--red)' }}>{error}</div>}
    </div>
  )
}
