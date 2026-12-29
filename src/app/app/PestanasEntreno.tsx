'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { rpc, guardado } from './rapido'
import Ico from './Ico'

// ENTRENAMIENTO (pestaña de la barra): dos pestañas arriba, «En casa» y «A distancia».
// A distancia es la parte de pago: si la tiene, su camino; si no, lo que ofrece.
export default function PestanasEntreno() {
  const p = usePathname() || ''
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  useEffect(() => { rpc('app_opciones').then(({ data }) => setOpc(data || null)) }, [])
  // Con el entreno a distancia activado (sql/app-104), su semana; si no, lo que ofrece.
  const dist = opc?.distancia ? '/app/distancia' : opc?.solo_app ? '/app/camino' : '/app/plus'
  const enDist = p.startsWith('/app/camino') || p.startsWith('/app/plus') || p.startsWith('/app/distancia')
  return (
    <nav className="capp-pest-entreno" aria-label="Entrenamiento">
      <Link href="/app/casa" className={!enDist ? 'on' : ''}><Ico n="encasa"/> En casa</Link>
      <Link href={dist} className={enDist ? 'on' : ''}><Ico n="distancia"/> A distancia</Link>
    </nav>
  )
}
