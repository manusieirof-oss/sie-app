'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// ENTRADA DEL INVITADO DE FINANZAS. El enlace lleva la cuenta de usar y tirar detrás
// de «#»: lo que va detrás de la almohadilla no sale del navegador (no llega a ningún
// servidor ni queda en registros). Se entra y se va directo a Finanzas.
export default function InvitadoPage() {
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1))
    const email = h.get('e'), password = h.get('p')
    if (!email || !password) { setError('El enlace no está completo.'); return }
    ;(async () => {
      await supabase.auth.signOut().catch(() => {})
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) { setError('Esta invitación ya no vale: ha caducado o la han quitado.'); return }
      history.replaceState(null, '', '/invitado')
      window.location.replace('/finanzas')
    })()
  }, [])
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--n)', flexDirection: 'column', gap: 12 }}>
      <span style={{ color: 'var(--g)', fontSize: 14, letterSpacing: 4 }}>SIE</span>
      <span style={{ color: error ? '#E8A0A0' : 'rgba(255,255,255,.6)', fontSize: 13 }}>{error || 'Entrando como invitado…'}</span>
    </div>
  )
}
