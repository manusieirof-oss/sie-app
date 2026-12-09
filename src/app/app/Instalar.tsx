'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

// INSTALAR LA APP EN EL MÓVIL. Registra el service worker (lo necesitan la instalación y
// los avisos) y, si aún no está instalada, ofrece hacerlo: en Android con el botón del
// propio navegador; en iPhone explicando los dos toques (Compartir → Añadir a inicio).
// Si dice «Ahora no», no vuelve a salir en 2 semanas.
export default function Instalar() {
  const ruta = usePathname()
  const [aviso, setAviso] = useState<null | 'android' | 'iphone' | 'dentro'>(null)
  const [evento, setEvento] = useState<any>(null)

  // Sin zoom en la app (en iPhone, Safari no siempre respeta el viewport): ni pellizcando ni con dos toques.
  useEffect(() => {
    const no = (e: Event) => e.preventDefault()
    document.addEventListener('gesturestart', no); document.addEventListener('dblclick', no)
    return () => { document.removeEventListener('gesturestart', no); document.removeEventListener('dblclick', no) }
  }, [])

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app-sw.js', { scope: '/app' }).catch(() => {})
    const instalada = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone
    let tarde = false
    try { tarde = Date.now() < Number(localStorage.getItem('capp_instalar_no') || 0) } catch {}
    if (instalada || tarde) return
    const ua = navigator.userAgent
    // Abierta dentro de WhatsApp o Instagram: desde ahí no se puede instalar.
    if (/FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(ua)) { setAviso('dentro'); return }
    const ios = /iphone|ipad|ipod/i.test(ua)
    if (ios) { setAviso('iphone'); return }
    // En Android se explica siempre a mano; si el navegador ofrece instalar, sale el botón.
    setAviso('android')
    const antes = (e: any) => { e.preventDefault(); setEvento(e) }
    window.addEventListener('beforeinstallprompt', antes)
    return () => window.removeEventListener('beforeinstallprompt', antes)
  }, [])

  // Solo en el inicio, y no en la pantalla de entrar.
  if (!aviso || ruta !== '/app') return null
  const ahoraNo = () => { try { localStorage.setItem('capp_instalar_no', String(Date.now() + 14 * 864e5)) } catch {}; setAviso(null) }
  return (
    <div className="capp-instalar" role="dialog" aria-label="Instalar la app">
      <img src="/app-icono-192.png" alt="" width={46} height={46}/>
      <div>
        <b>Tenla en tu pantalla de inicio</b>
        {aviso === 'iphone'
          ? <span>Toca <span aria-label="Compartir">Compartir</span> (el cuadrado con la flecha, abajo) y luego «Añadir a pantalla de inicio». Después ábrela desde el icono; si te pide el código, es el del mensaje del centro.</span>
          : aviso === 'dentro'
            ? <span>Estás dentro de otra app. Toca ⋯ o ⋮ y elige «Abrir en el navegador» (Safari o Chrome) para poder instalarla.</span>
            : evento
              ? <span>Se abre como una app y te podemos avisar de tus citas.</span>
              : <span>Toca ⋮ (arriba a la derecha) y elige «Instalar app» o «Añadir a pantalla de inicio». Después ábrela desde el icono.</span>}
        <div className="botones">
          {aviso === 'android' && <button type="button" className="si" onClick={async () => { await evento?.prompt?.(); setAviso(null) }}>Instalar</button>}
          <button type="button" onClick={ahoraNo}>{evento ? 'Ahora no' : 'Ya lo he hecho'}</button>
        </div>
      </div>
    </div>
  )
}
