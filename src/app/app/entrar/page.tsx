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
