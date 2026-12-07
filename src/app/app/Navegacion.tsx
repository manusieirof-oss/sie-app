'use client'
import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useActivas, tiene } from './activas'

// La barra de abajo de la app de clientes, como en un juego: Álbum, Sesión, Inicio (en el
// centro), Circuito y Célula (cada una si la tiene).
export default function Navegacion() {
  const p = usePathname()
  const activas = useActivas()
  const router = useRouter()
  // Las pantallas en el orden de la barra.
  const orden = [tiene(activas, 'album') && '/app/album', '/app/cita', '/app', tiene(activas, 'circuito') && '/app/circuito', tiene(activas, 'avatar') && '/app/celula'].filter(Boolean) as string[]
  /* DESLIZAR A LOS LADOS: a la pantalla de al lado, sin tener que tocar el icono. No cuenta
     si empieza en algo que ya se arrastra (la célula, un cromo, una lista que se desliza,
     un campo de texto o una hoja abierta) ni si el gesto es más vertical que horizontal. */
  useEffect(() => {
    let x0 = 0, y0 = 0, t0 = 0, vale = false
    const empieza = (e: TouchEvent) => {
      const el = e.target as HTMLElement
      vale = e.touches.length === 1 && !el.closest('iframe,canvas,input,textarea,.capp-filtros,.capp-j-velo,.capp-velo,.cromo.grande,[data-sin-deslizar]')
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now()
    }
    const acaba = (e: TouchEvent) => {
      if (!vale) return
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * .6 || Date.now() - t0 > 700) return
      const actual = orden.findIndex(h => h === '/app' ? p === h : (p || '').startsWith(h) || (h === '/app/cita' && (p || '').startsWith('/app/sesion')))
      if (actual < 0) return
      const sig = orden[actual + (dx < 0 ? 1 : -1)]
      if (sig) router.push(sig)
    }
    document.addEventListener('touchstart', empieza, { passive: true }); document.addEventListener('touchend', acaba, { passive: true })
    return () => { document.removeEventListener('touchstart', empieza); document.removeEventListener('touchend', acaba) }
  }, [p, orden.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const it = (href: string, txt: string, icono: string) => {
    const on = href === '/app' ? p === href : (p || '').startsWith(href) || (href === '/app/cita' && (p || '').startsWith('/app/sesion'))
    return <Link href={href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}><i aria-hidden>{icono}</i><span>{txt}</span></Link>
  }
  return (
    <nav className="capp-nav juego">
      {tiene(activas, 'album') && it('/app/album', 'Álbum', '🎴')}
      {it('/app/cita', 'Clase', '🎟️')}
      {it('/app', 'Inicio', '🏠')}
      {tiene(activas, 'circuito') && it('/app/circuito', 'Circuito', '🗺️')}
      {tiene(activas, 'avatar') && it('/app/celula', 'Célula', '👕')}
    </nav>
  )
}
