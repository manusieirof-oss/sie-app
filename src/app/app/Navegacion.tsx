'use client'
import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useActivas, tiene, useSoloApp } from './activas'
import Ico from './Ico'

// La barra de abajo de la app de clientes, como en un juego: Álbum, Clase, Inicio (en el
// centro), Circuito y Célula (cada una si la tiene). Además se pasa de una a otra
// DESLIZANDO EL DEDO: la pantalla sigue al dedo y, al soltar, se va hacia el lado y entra la
// siguiente desde el otro (sin salto). Las de al lado se cargan antes, para que no espere.
const ORDEN_TODAS = ['/app/album', '/app/cita', '/app', '/app/circuito', '/app/celula']

export default function Navegacion() {
  const p = usePathname()
  const activas = useActivas()
  const solo = useSoloApp()
  const router = useRouter()
  const orden = ORDEN_TODAS.map(h => h === '/app/cita' && solo ? '/app/camino' : h).filter(h => h === '/app/album' ? tiene(activas, 'album') : h === '/app/circuito' ? tiene(activas, 'circuito') : h === '/app/celula' ? tiene(activas, 'avatar') : true)
  const actual = orden.findIndex(h => h === '/app' ? p === h : (p || '').startsWith(h) || (h === '/app/cita' && (p || '').startsWith('/app/sesion')))
  const vecinos = useRef<{ izq?: string, der?: string }>({})
  vecinos.current = { izq: actual > 0 ? orden[actual - 1] : undefined, der: actual >= 0 ? orden[actual + 1] : undefined }

  // Las de al lado, ya cargadas.
  useEffect(() => { Object.values(vecinos.current).forEach(h => h && router.prefetch(h)) }, [p, orden.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  // Al llegar deslizando: la pantalla entra desde el lado.
  useEffect(() => {
    let dir = ''
    try { dir = sessionStorage.getItem('capp_entra') || ''; sessionStorage.removeItem('capp_entra') } catch {}
    const main = document.querySelector('main') as HTMLElement | null
    if (!dir || !main) return
    main.classList.add(dir === 'der' ? 'capp-entra-der' : 'capp-entra-izq')
    const t = setTimeout(() => main.classList.remove('capp-entra-der', 'capp-entra-izq'), 400)
    return () => clearTimeout(t)
  }, [p])

  useEffect(() => {
    let x0 = 0, y0 = 0, vale = false, horizontal: boolean | null = null
    const main = () => document.querySelector('main') as HTMLElement | null
    const empieza = (x: number, y: number) => { x0 = x; y0 = y; vale = true; horizontal = null }
    const mueve = (x: number, y: number) => {
      if (!vale) return
      const dx = x - x0, dy = y - y0
      if (horizontal === null && Math.hypot(dx, dy) > 10) horizontal = Math.abs(dx) > Math.abs(dy) * 1.2
      if (!horizontal) return
      const m = main(); if (!m) return
      const hay = dx < 0 ? vecinos.current.der : vecinos.current.izq
      m.style.transition = 'none'; m.style.transform = `translateX(${hay ? dx : dx * .25}px)`
    }
    const acaba = (x: number) => {
      if (!vale) return
      vale = false
      const m = main(); if (!m || !horizontal) return
      const dx = x - x0, sig = dx < 0 ? vecinos.current.der : vecinos.current.izq
      m.style.transition = 'transform .2s ease-out'
      if (sig && Math.abs(dx) > 60) {
        m.style.transform = `translateX(${dx < 0 ? -105 : 105}vw)`
        try { sessionStorage.setItem('capp_entra', dx < 0 ? 'der' : 'izq') } catch {}
        setTimeout(() => router.push(sig), 150)
      } else m.style.transform = ''
    }
    const tStart = (e: TouchEvent) => {
      const el = e.target as HTMLElement
      if (e.touches.length !== 1 || el.closest('iframe,canvas,input,textarea,.capp-filtros,.capp-decorar,.capp-j-velo,.capp-velo,.capp-sobre-velo,.cromo.grande,[data-sin-deslizar]')) { vale = false; return }
      empieza(e.touches[0].clientX, e.touches[0].clientY)
    }
    const tMove = (e: TouchEvent) => mueve(e.touches[0].clientX, e.touches[0].clientY)
    const tEnd = (e: TouchEvent) => acaba(e.changedTouches[0].clientX)
    // La célula del inicio (dentro de su marco) avisa cuando se arrastra el fondo.
    let bx = 0
    const msg = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.tipo !== 'sie-arrastre') return
      if (e.data.fase === 'inicio') { bx = 0; empieza(0, 0) }
      else if (e.data.fase === 'mueve') { bx = e.data.dx; mueve(e.data.dx, e.data.dy) }
      else acaba(bx)
    }
    document.addEventListener('touchstart', tStart, { passive: true }); document.addEventListener('touchmove', tMove, { passive: true })
    document.addEventListener('touchend', tEnd, { passive: true }); window.addEventListener('message', msg)
    return () => {
      document.removeEventListener('touchstart', tStart); document.removeEventListener('touchmove', tMove)
      document.removeEventListener('touchend', tEnd); window.removeEventListener('message', msg)
    }
  }, [router])

  const it = (href: string, txt: string, icono: string) => {
    const on = href === '/app' ? p === href : (p || '').startsWith(href) || (href === '/app/cita' && (p || '').startsWith('/app/sesion'))
    return <Link href={href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}><i aria-hidden><Ico n={icono}/></i><span>{txt}</span></Link>
  }
  return (
    <nav className="capp-nav juego">
      {tiene(activas, 'album') && it('/app/album', 'Álbum', 'album')}
      {solo ? it('/app/camino', 'Camino', 'camino') : it('/app/cita', 'Clase', 'clase')}
      {it('/app', 'Inicio', 'inicio')}
      {tiene(activas, 'circuito') && it('/app/circuito', 'Circuito', 'circuito')}
      {tiene(activas, 'avatar') && it('/app/celula', 'Célula', 'celula')}
    </nav>
  )
}
