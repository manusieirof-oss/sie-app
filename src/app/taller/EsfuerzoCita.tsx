'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/**
 * CUÁNTO LE HA COSTADO (0-10), opcional en el taller. Lo normal es que lo diga el
 * cliente desde su app; aquí se puede apuntar si lo cuenta en clase. Es suyo, no del
 * ejercicio (escala de esfuerzo percibido de la sesión). Sin la columna, no sale.
 */
export default function EsfuerzoCita({ citaId }: { citaId: string }) {
  const [v, setV] = useState<number | null | undefined>(undefined)
  const [de, setDe] = useState<string | null>(null)
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    let vivo = true
    supabase.from('citas').select('esfuerzo,esfuerzo_de').eq('id', citaId).maybeSingle().then(({ data, error }) => {
      if (!vivo) return
      if (error) { setV(undefined); return }
      setV((data as any)?.esfuerzo ?? null); setDe((data as any)?.esfuerzo_de || null)
    })
    return () => { vivo = false }
  }, [citaId])
  if (v === undefined) return null
  const poner = async (n: number | null) => {
    setV(n); setAbierto(false); setDe(n == null ? null : 'taller')
    await supabase.from('citas').update({ esfuerzo: n, esfuerzo_de: n == null ? null : 'taller' }).eq('id', citaId)
  }
  return <span style={{ position: 'relative', display: 'inline-flex' }}>
    <button type="button" onClick={() => setAbierto(a => !a)} title="Cuánto le ha costado la clase (0 nada · 10 máximo). Lo puede decir él desde su app."
      style={{ fontSize: v != null ? 15 : 11, fontWeight: v != null ? 700 : 400, padding: v != null ? '5px 14px' : '3px 10px', borderRadius: 99, border: '1px solid var(--bd)', background: v != null ? 'var(--gl)' : '#fff', color: 'var(--gd)', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
      Le costó: {v != null ? <b>{v}/10</b> : '—'}{v != null && de === 'app' ? ' · lo dijo él' : ''}</button>
    {abierto && <span style={{ position: 'absolute', top: '110%', left: 0, zIndex: 50, background: '#fff', border: '1px solid var(--bd)', borderRadius: 10, padding: 6, display: 'flex', gap: 3, boxShadow: '0 6px 18px rgba(0,0,0,.12)' }}>
      {Array.from({ length: 11 }, (_, n) => <button key={n} type="button" onClick={() => poner(n)}
        style={{ width: 26, height: 26, borderRadius: 7, border: '1px solid var(--bd)', background: v === n ? 'var(--gd)' : '#fff', color: v === n ? '#fff' : 'var(--n)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12 }}>{n}</button>)}
      {v != null && <button type="button" onClick={() => poner(null)} title="Quitar" style={{ border: 0, background: 'none', color: 'var(--red)', cursor: 'pointer' }}>✕</button>}
    </span>}
  </span>
}
