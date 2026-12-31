'use client'
import { useEffect, useState } from 'react'
import { leerMedias, borrarMedias, horaCorta, type Medias } from './entrenoMedias'

/** Al abrir la app con un entreno a medias (en otra pantalla): «¿Quieres continuar?». */
export default function AvisoMedias() {
  const [m, setM] = useState<Medias | null>(null)
  useEffect(() => {
    const x = leerMedias()
    // En su propia pantalla ya pregunta el entreno; aquí solo si está en otra.
    if (x && location.pathname !== x.ruta) setM(x)
  }, [])
  if (!m) return null
  return <div className="capp-velo" style={{ zIndex: 90 }}>
    <div className="capp-hoja" role="dialog" aria-label="Entreno a medias" style={{ textAlign: 'center' }}>
      <h2>Tienes un entreno a medias</h2>
      <p className="sub">{m.nombre} · empezado a las {horaCorta(m.t0)} · ejercicio {m.va} de {m.total}</p>
      <button type="button" className="capp-boton" onClick={() => { const u = m.url + (m.url.includes('?') ? '&' : '?') + 'reanudar=1'; window.location.href = u }}>Continuar</button>
      <button type="button" className="capp-boton secundario" style={{ marginTop: 8 }} onClick={() => { borrarMedias(); setM(null) }}>Empezar de nuevo</button>
    </div>
  </div>
}
