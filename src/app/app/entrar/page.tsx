'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'

// EL ENLACE DE WHATSAPP. Comprueba el token del enlace y deja la sesión abierta en
// este móvil. Ver /api/app/invitar.
function Entrar() {
  const router = useRouter(), q = useSearchParams()
  const [error, setError] = useState(false)
  useEffect(() => {
    /* CON CÓDIGO (?c=123456): el enlace de «Dar la app a varios». Vale 7 días y varias
       veces; el de solo token (?t=) caduca en una hora y sirve una vez. */
    const c = (q.get('c') || '').replace(/\D/g, '')
    if (c.length === 6) {
      fetch('/api/app/codigo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo: c }) })
        .then(r => r.json().catch(() => ({}))).then((j: any) => {
          if (!j?.t) { setError(true); return }
          supabase.auth.verifyOtp({ token_hash: j.t, type: 'magiclink' }).then(({ error }) => { if (error) setError(true); else router.replace('/app') })
        }, () => setError(true))
      return
    }
    const t = q.get('t')
    if (!t) { setError(true); return }
    supabase.auth.verifyOtp({ token_hash: t, type: 'magiclink' }).then(({ error }) => {
      if (error) setError(true); else router.replace('/app')
    })
  }, [q, router])
  return (
    <div className="capp-centro">
      {error ? <>
        <h1>Este enlace ya no sirve</h1>
        <p>Los enlaces solo sirven una vez. Si tienes tu código de 6 cifras, entra con él:</p>
        <a className="capp-boton" href="/app">Entrar con mi código</a>
      </> : <h1>Entrando…</h1>}
    </div>
  )
}
export default function Pagina() { return <Suspense><Entrar/></Suspense> }
