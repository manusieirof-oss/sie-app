'use client'
import { useEffect, useState } from 'react'

/* MODO CLARO U OSCURO (Manu, 1 ene). Se guarda en el móvil y se pone en <html data-tema>.
   El layout lo aplica antes de pintar para que no se vea el claro un instante. */
const CLAVE = 'capp_tema'
export type Tema = 'claro' | 'oscuro'
export function useTema(): [Tema, (t: Tema) => void] {
  const [t, setT] = useState<Tema>('claro')
  useEffect(() => { try { setT(localStorage.getItem(CLAVE) === 'oscuro' ? 'oscuro' : 'claro') } catch {} }, [])
  const poner = (x: Tema) => {
    try { localStorage.setItem(CLAVE, x) } catch {}
    setT(x); document.documentElement.dataset.tema = x
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', x === 'oscuro' ? '#0F2D32' : '#1F4A50')
  }
  return [t, poner]
}
