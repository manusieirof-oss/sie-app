import { supabase } from './supabase'

/**
 * TODO EN UNO (Manu, 29 dic): en el mismo móvil (y en la app instalada, que no comparte la
 * sesión con Safari) se pasa de la app de cliente al SIE del equipo y al revés, sin volver
 * a entrar cada vez. Son dos cuentas distintas: al pasar, la que se deja se guarda en este
 * móvil y la otra se recupera. La primera vez hay que entrar en la otra (usuario de SIE o
 * código de la app). No se cierra la sesión que se deja (eso la anularía): solo se aparta.
 */
const CLAVE = 'sb-zlqoylbdgipbwnpsnsgr-auth-token'
const K = { app: 'sie_sesion_app', equipo: 'sie_sesion_equipo' } as const

export const haySesionGuardada = (de: 'app' | 'equipo') => { try { return !!localStorage.getItem(K[de]) } catch { return false } }

export async function pasarA(destino: 'equipo' | 'app') {
  const dejo = destino === 'equipo' ? 'app' : 'equipo'
  const ir = destino === 'equipo' ? '/movil' : '/app'
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session) localStorage.setItem(K[dejo], JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token }))
    const otra = localStorage.getItem(K[destino])
    if (otra) {
      const { error } = await supabase.auth.setSession(JSON.parse(otra))
      localStorage.removeItem(K[destino])
      if (!error) { window.location.href = ir; return }
    }
    // Sin la otra guardada (o caducada): se aparta esta y a entrar.
    localStorage.removeItem(CLAVE)
  } catch { /* sin almacenamiento: a entrar */ }
  window.location.href = destino === 'equipo' ? '/login' : '/app'
}
