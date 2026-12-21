'use client'
import { useEffect, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import Link from 'next/link'
import RegistroHecho from '../RegistroHecho'
import Ico from '../Ico'

// ENTRENO A DISTANCIA (DE PAGO): lo que ofrece y un botón para pedirlo al centro.
// Todos lo ven desde el inicio; aún no se contrata desde la app, se habla con el centro.
const PUNTOS: [string, string, string][] = [
  ['📋', 'Programa hecho por tu entrenador', 'Tus sesiones de la semana, a tu medida y con tu material.'],
  ['🎥', 'Le mandas vídeos y te corrige', 'Grábate haciendo el ejercicio y tu entrenador te dice qué mejorar.'],
  ['💬', 'Comentarios y ajustes cada semana', 'Según cómo te va, te cambia el programa.'],
  ['📱', 'Más adelante: el móvil te corrige', 'La cámara mirará cómo lo haces y te dirá qué mejorar al momento.'],
]

export default function Plus() {
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  useEffect(() => { rpc('app_opciones').then(({ data }) => setOpc(data || null)) }, [])
  const wa = opc?.whatsapp ? `https://wa.me/${String(opc.whatsapp).replace(/[^0-9]/g, '')}?text=${encodeURIComponent('Hola, me interesa el entreno a distancia de la app')}` : null
  return (
    <>
    <main className="capp-col capp-con-nav capp-ses capp-plus">
      <Link href="/app/casa?v=servicios" style={{ fontSize: 14, color: 'var(--tinta)', fontWeight: 700, textDecoration: 'none' }}>← Entrenamiento</Link>
      <header className="capp-hola"><h1><Ico n="i_estrella"/> Entreno a distancia</h1></header>
      <p className="capp-plus-lema">Entrena donde quieras, con tu entrenador detrás.</p>
      <div className="capp-plus-lista">{PUNTOS.map(([i, t, d]) => <div key={t}><i>{i}</i><span><b>{t}</b><small>{d}</small></span></div>)}</div>
      <div className="capp-plus-pide">
        <b>Es un servicio de pago</b>
        <small>Pregunta en tu centro{opc?.centro ? ` (${opc.centro})` : ''} y te lo activan.</small>
        {wa ? <a className="capp-cita-si" href={wa} target="_blank" rel="noreferrer">Me interesa</a> : <span className="capp-plus-sinwa">Díselo a tu entrenador en tu próxima clase.</span>}
      </div>
      <RegistroHecho/>
    </main>
    <Navegacion/>
    </>
  )
}
