'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useActivas, tiene } from './activas'

// La barra de abajo de la app de clientes, como en un juego: Álbum, Sesión, Inicio (en el
// centro), Circuito y Célula (cada una si la tiene).
export default function Navegacion() {
  const p = usePathname()
  const activas = useActivas()
  const it = (href: string, txt: string, icono: string) => {
    const on = href === '/app' ? p === href : (p || '').startsWith(href)
    return <Link href={href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}><i aria-hidden>{icono}</i><span>{txt}</span></Link>
  }
  return (
    <nav className="capp-nav juego">
      {tiene(activas, 'album') && it('/app/album', 'Álbum', '🎴')}
      {tiene(activas, 'sesion') && it('/app/sesion', 'Sesión', '📋')}
      {it('/app', 'Inicio', '🏠')}
      {tiene(activas, 'circuito') && it('/app/circuito', 'Circuito', '🗺️')}
      {tiene(activas, 'avatar') && it('/app/celula', 'Célula', '👕')}
    </nav>
  )
}
