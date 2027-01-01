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

/* CÓMO CUELGA EL BILLETE DEL INICIO (Manu + Gemini, 1 ene): pinza en su barra (la de siempre
   ahora), chincheta, celo, grapa o el hilo de antes. Se elige en el menú › Ajustes. */
export type Anclaje = 'pinza' | 'chincheta' | 'celo' | 'grapa' | 'hilo'
export const ANCLAJES: { k: Anclaje, n: string }[] = [
  { k: 'pinza', n: 'Pinza' }, { k: 'chincheta', n: 'Chincheta' }, { k: 'celo', n: 'Celo' }, { k: 'grapa', n: 'Grapa' }, { k: 'hilo', n: 'Hilo' },
]
export function useAnclaje(): [Anclaje, (a: Anclaje) => void] {
  const [a, setA] = useState<Anclaje>('pinza')
  useEffect(() => {
    const f = () => { try { const v = localStorage.getItem('capp_anclaje') as Anclaje; if (ANCLAJES.some(x => x.k === v)) setA(v) } catch {} }
    f(); addEventListener('capp-anclaje', f); return () => removeEventListener('capp-anclaje', f)
  }, [])
  const poner = (x: Anclaje) => { try { localStorage.setItem('capp_anclaje', x) } catch {}; setA(x); dispatchEvent(new Event('capp-anclaje')) }
  return [a, poner]
}
