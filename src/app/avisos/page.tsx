'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { TarjetaAviso } from '@/components/BuzonAvisos'

// ---------------------------------------------------------------------------
// AVISOS DEL EQUIPO (dirección). Lo que el equipo ha avisado desde «Avisar de algo»,
// lo nuevo primero. Cada uno pasa de nuevo → visto → arreglado con un toque; al
// marcarlo arreglado, quien avisó lo ve en su «Hoy». Ver components/BuzonAvisos.
// ---------------------------------------------------------------------------

const ESTADOS = [
  { k: 'nuevo', t: 'Nuevos', color: 'var(--amb)' },
  { k: 'visto', t: 'Vistos', color: 'var(--g)' },
  { k: 'arreglado', t: 'Arreglados', color: 'var(--grl)' },
] as const

export default function AvisosPage() {
  const [avisos, setAvisos] = useState<any[] | null>(null)
  const [ver, setVer] = useState<'nuevo' | 'visto' | 'arreglado'>('nuevo')
  const [error, setError] = useState('')
  async function cargar() {
    const { data, error } = await supabase.from('avisos').select('*').order('created_at', { ascending: false })
    if (error) setError('No se pueden leer los avisos: ' + error.message + ' (¿falta ejecutar sql/buzon-avisos.sql?)')
    setAvisos(data || [])
  }
  useEffect(() => { cargar() }, [])
  const lista = (avisos || []).filter(a => a.estado === ver)
  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '6px 0 40px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Avisos del equipo</h2>
      <div style={{ fontSize: 13, color: 'var(--gr)', marginBottom: 14 }}>Lo que avisan desde «Avisar de algo» del menú. Al marcar uno arreglado, quien lo avisó lo ve en su «Hoy».</div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {ESTADOS.map(e => {
          const n = (avisos || []).filter(a => a.estado === e.k).length
          return <button key={e.k} className={`chip-sel ${ver === e.k ? 'on' : ''}`} onClick={() => setVer(e.k)}>{e.t} · {n}</button>
        })}
      </div>
      {error && <div style={{ color: 'var(--red)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
      {avisos && lista.length === 0 && <div style={{ color: 'var(--gr)', fontSize: 14, padding: '30px 0', textAlign: 'center' }}>Nada aquí.</div>}
      {lista.map(a => <TarjetaAviso key={a.id + a.estado} a={a} onCambio={cargar}/>)}
    </div>
  )
}
