'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { PATRONES } from '@/lib/forma'

/* SU FORMA (¿En qué forma estás?, app del cliente, sql/app-85): las estrellas de cada patrón
   que se hizo él mismo, para orientarle (si tiene sentadilla y equilibrio, splits…). */
export default function FormaFicha({ pacienteId }: { pacienteId: string }) {
  const [f, setF] = useState<any>(undefined)
  useEffect(() => { supabase.rpc('forma_de', { pid: pacienteId }).then(({ data, error }) => setF(error ? null : data || null)) }, [pacienteId])
  if (!f) return null
  return <div className="sec">
    <div className="sec-h"><span className="ct-l"><Ic name="fuerza" size={13}/> Su forma · {f.estado}</span>
      <span style={{ fontSize: 11.5, color: 'var(--grl)' }}>Se la hizo en la app el {new Date(f.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: '4px 14px', paddingTop: 8 }}>
      {PATRONES.map(p => { const n = f.niveles?.[p.k] ?? 0; return <div key={p.k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
        <span>{p.t}</span><span style={{ color: '#C4A444', letterSpacing: 1 }}>{'★'.repeat(n)}<span style={{ color: '#ddd' }}>{'★'.repeat(5 - n)}</span></span></div> })}
    </div>
  </div>
}
