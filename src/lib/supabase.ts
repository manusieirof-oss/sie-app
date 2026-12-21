import { createClient } from '@supabase/supabase-js'

// MODO PRÁCTICA (lib/practica): con esta cabecera la base solo enseña los pacientes
// inventados, y sin ella, nunca. Se lee al crear el cliente; por eso cambiar de modo
// recarga la página.
const practica = (() => { if (typeof window === 'undefined') return false; try { return localStorage.getItem('sie_practica') === '1' } catch { return false } })()

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    global: {
      ...(practica ? { headers: { 'x-sie-practica': '1' } } : {}),
      /* «SU APP» (ficha › Resultados): mientras está abierta, cada consulta lleva la ficha
         que se mira (x-sie-ver) y la base responde como si fuera esa persona (sql/app-64).
         Solo vale para el equipo; un cliente siempre ve lo suyo. */
      fetch: (url: any, init?: any) => {
        let ver = ''
        try { ver = typeof window !== 'undefined' ? sessionStorage.getItem('sie_ver') || '' : '' } catch { /* sin almacenamiento */ }
        if (!ver) return fetch(url, init)
        const h = new Headers(init?.headers || {}); h.set('x-sie-ver', ver)
        return fetch(url, { ...init, headers: h })
      },
    },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    }
  }
)
