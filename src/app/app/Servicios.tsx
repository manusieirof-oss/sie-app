'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { rpc, guardado } from './rapido'
import Ico from './Ico'

// SERVICIOS (carpeta de Entrenamiento): el entreno a distancia (de pago) y lo que ofrece
// el centro. Quien ya lo tiene (solo app) ve el acceso a su camino.
export const PUNTOS_DISTANCIA: [string, string, string][] = [
  ['📋', 'Programa hecho por tu entrenador', 'Tus sesiones de la semana, a tu medida y con tu material.'],
  ['🎥', 'Le mandas vídeos y te corrige', 'Grábate haciendo el ejercicio y tu entrenador te dice qué mejorar.'],
  ['💬', 'Comentarios y ajustes cada semana', 'Según cómo te va, te cambia el programa.'],
  ['📱', 'Más adelante: el móvil te corrige', 'La cámara mirará cómo lo haces y te dirá qué mejorar al momento.'],
]

export default function Servicios() {
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  useEffect(() => { rpc('app_opciones').then(({ data }) => setOpc(data || null)) }, [])
  const wa = (t: string) => opc?.whatsapp ? `https://wa.me/${String(opc.whatsapp).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(t)}` : null
  const solo = opc?.solo_app === true
  return (
    <section className="capp-sec capp-plus">
      <h3><Ico n="i_estrella"/> Entrenamiento a distancia</h3>
      {opc?.distancia ? <>
        <p className="capp-plus-lema">Ya lo tienes: tu entrenador te prepara la semana y te corrige.</p>
        <Link href="/app/distancia" className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>Ir a mi entreno a distancia</Link>
      </> : solo ? <>
        <p className="capp-plus-lema">Ya lo tienes: tu entrenador te sigue desde el centro.</p>
        <Link href="/app/camino" className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>Ir a mi camino</Link>
      </> : <>
        <p className="capp-plus-lema">Entrena donde quieras, con tu entrenador detrás.</p>
        <div className="capp-plus-lista">{PUNTOS_DISTANCIA.map(([i, t, d]) => <div key={t}><i>{i}</i><span><b>{t}</b><small>{d}</small></span></div>)}</div>
        <div className="capp-plus-pide">
          <b>Es un servicio de pago</b>
          <small>Pregunta en tu centro{opc?.centro ? ` (${opc.centro})` : ''} y te lo activan.</small>
          {wa('Hola, me interesa el entreno a distancia de la app') ? <a className="capp-cita-si" href={wa('Hola, me interesa el entreno a distancia de la app')!} target="_blank" rel="noreferrer">Me interesa</a> : <span className="capp-plus-sinwa">Díselo a tu entrenador en tu próxima clase.</span>}
        </div>
      </>}
      {wa('Hola, me gustaría pedir una revaloración') && <>
        <h3 style={{ marginTop: 18 }}>También en el centro</h3>
        <a className="capp-casa-tarj" href={wa('Hola, me gustaría pedir una revaloración')!} target="_blank" rel="noreferrer"><Ico n="i_salud"/> <b>Pedir una revaloración</b><span>Escribir</span></a>
        <a className="capp-casa-tarj" href={wa('Hola, me gustaría reservar una clase')!} target="_blank" rel="noreferrer"><Ico n="i_calendario"/> <b>Reservar una clase</b><span>Escribir</span></a>
      </>}
    </section>
  )
}
