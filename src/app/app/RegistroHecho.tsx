'use client'
import { OCULTAR_SESIONES } from './activas'
import { useEffect, useState } from 'react'
import { rpc, guardado } from './rapido'
import Ico from './Ico'

// LO QUE HAS HECHO (en Entreno, al bajar): clases del centro y entrenos de la app, con su día.
// Datos: app_mi_registro() (sql/app-26).
const dia = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')

export default function RegistroHecho() {
  // Cerrado hasta que lo toque (Manu, 1 ene): así no alarga la pantalla.
  const [abierto, setAbierto] = useState(false)
  const [r, setR] = useState<any[] | null>(() => guardado('app_mi_registro') ?? null)
  useEffect(() => { rpc('app_mi_registro').then(({ data, error }) => { if (!error) setR((data as any[]) || []) }) }, [])
  if (!r || !r.length) return null
  return (
    <section className="capp-hecho">
      <button type="button" className="desliza" aria-expanded={abierto} onClick={() => setAbierto(v => !v)}>{abierto ? '▲' : '▼'} Lo que has hecho <small>({r.length > 30 ? '30+' : r.length})</small></button>
      {abierto && r.slice(0, 30).map((x: any, i: number) => (
        <div key={i} className="hecho"><i aria-hidden><Ico n={x.tipo === 'clase' ? 'clase' : x.tipo === 'casa' ? 'encasa' : 'app'}/></i>
          <span><b>{(x.tipo === 'clase' && OCULTAR_SESIONES ? '' : x.nombre) || (x.tipo === 'clase' ? 'Clase en el centro' : 'Entreno')}</b>
            <small>{x.tipo === 'clase' ? 'En el centro' : x.tipo === 'casa' ? 'En casa' : 'Con la app'}{x.total ? ` · ${x.hechos}/${x.total} ejercicios` : ''}</small></span>
          <em>{dia(x.fecha)}</em></div>
      ))}
    </section>
  )
}
