'use client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import type { AnimEjercicio } from '@/lib/anim3d/tipos'
import Ico from './Ico'

const Animacion3D = dynamic(() => import('@/components/Animacion3D'), { ssr: false })

/**
 * EL EJERCICIO EN 3D, en una hoja que sube desde abajo (app de clientes · Tu sesión).
 * El muñeco lo hace como se lo habéis programado: lado, ejecución (con su ritmo) y
 * agarre, que además salen escritos arriba a la izquierda de la imagen. Con la pestaña
 * «Foto», la foto de siempre.
 */
export default function Hoja3D({ nombre, pauta, imagen, anim, prescripcion, logo, onCerrar }: {
  nombre: string, pauta?: string, imagen?: string | null, anim: AnimEjercicio
  prescripcion?: { lado?: string | null, regimen?: string | null, agarre?: string | null } | null
  logo?: string | null, onCerrar: () => void
}) {
  const [ver, setVer] = useState<'3d' | 'foto'>('3d')
  // Esc cierra; la página de detrás no se mueve mientras está abierta.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onCerrar])
  return (
    <div className="capp-hoja3d" role="dialog" aria-label={nombre} onClick={onCerrar}>
      <div className="hoja" onClick={e => e.stopPropagation()}>
        <button type="button" className="asa" aria-label="Cerrar" onClick={onCerrar}/>
        {ver === '3d'
          ? <Animacion3D anim={anim} alto={340} limpio prescripcion={prescripcion} logoUrl={logo ?? null}/>
          : <div className="foto">{imagen ? <img src={imagen} alt=""/> : <span>Sin foto</span>}</div>}
        <div className="tabs">
          <button type="button" className={ver === '3d' ? 'on' : ''} onClick={() => setVer('3d')}><Ico n="i_persona"/> 3D</button>
          {imagen && <button type="button" className={ver === 'foto' ? 'on' : ''} onClick={() => setVer('foto')}>Foto</button>}
        </div>
        <h3>{nombre}</h3>
        {pauta && <p>{pauta}</p>}
        <button type="button" className="cerrar" onClick={onCerrar}>Cerrar</button>
      </div>
    </div>
  )
}
