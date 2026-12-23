'use client'
import { OCULTAR_SESIONES } from '../activas'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { NoPuedoIr } from '../AvisarApp'
import Ico from '../Ico'

// TU PRÓXIMA CLASE, COMO UN BILLETE DE CINE (que viene se da por hecho). Desde aquí: ver lo que le
// toca (la sesión) y, más discreto, «No puedo ir» (sql/app-17). Debajo, sus demás citas.

const cuando = (f: string) => {
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const d = Math.round((+new Date(f + 'T12:00:00') - +hoy) / 864e5)
  return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long' }).replace(/^./, c => c.toUpperCase())
}
const corta = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
const larga = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
const numero = (id: string) => String(parseInt((id || '0').replace(/[^0-9a-f]/gi, '').slice(-6) || '0', 16) % 10000).padStart(4, '0')

export default function Cita() {
  const [citas, setCitas] = useState<any>(() => guardado('app_mis_citas') ?? null)
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  const [nopuedo, setNopuedo] = useState(false)
  // TU REGISTRO: lo que ya has hecho, con su día (clases del centro y entrenos de la app).
  const [registro, setRegistro] = useState<any[] | null>(() => guardado('app_mi_registro') ?? null)
  useEffect(() => { rpc('app_mi_registro').then(({ data, error }) => { if (!error) setRegistro((data as any[]) || []) }) }, [])
  useEffect(() => {
    rpc('app_mis_citas').then(({ data }) => setCitas(data || { proximas: [] }))
    rpc('app_opciones').then(({ data }) => setOpc(data || null))
  }, [])
  const lista = (citas?.proximas || []).filter((c: any) => !(opc?.avisadas || []).includes(c.id))
  const prox = lista[0]

  return (
    <>
      <main className="capp-col capp-con-nav capp-cita">
        <header className="capp-hola"><small>Tu clase</small><h1>{prox && prox.fecha === new Date().toLocaleDateString('sv-SE') ? 'Tu clase de hoy' : 'Tu próxima clase'}</h1></header>
        {citas === null ? null : !prox ? <div className="capp-vacio">No tienes clases próximas. Pídela en el centro.</div> : <>
          <div className="capp-billete2">
            <div className="arriba"><span><Ico n="i_ticket"/> SIE · ENTRADA</span><small>Nº {numero(prox.id)}</small></div>
            <div className="datos">
              <div><small>DÍA</small><b>{cuando(prox.fecha)}</b></div>
              <div><small>HORA</small><b>{prox.hora}</b></div>
              <div><small>SALA</small><b>{prox.sala || '—'}</b></div>
              <div><small>SESIÓN</small><b className="ses">{(!OCULTAR_SESIONES && prox.sesion) || 'Entrenamiento'}</b></div>
            </div>
            <div className="corte" aria-hidden/>
            <div className="pie"><span className="cod" aria-hidden/><b>{corta(prox.fecha)}</b></div>
          </div>
          {!OCULTAR_SESIONES && prox.sesion && <Link href="/app/sesion" className="capp-cita-ver"><Ico n="i_lista"/> Ver lo que me toca</Link>}
          {opc?.faltar && <button type="button" className="capp-cita-no" onClick={() => setNopuedo(true)}>No puedo ir a esta clase</button>}
        </>}
        {lista.length > 1 && (
          <section className="capp-sec">
            <h3>Tus siguientes clases</h3>
            <ul className="capp-lista">{lista.slice(1).map((c: any) => <li key={c.id}><b>{larga(c.fecha)}</b>{c.hora}<span>{OCULTAR_SESIONES ? '' : c.sesion || ''}</span></li>)}</ul>
          </section>
        )}
        {registro && registro.length > 0 && (
          <section className="capp-sec capp-registro">
            <h3>Tu registro</h3>
            <ul>{registro.map((r: any, i: number) => (
              <li key={i}><i aria-hidden>{r.tipo === 'clase' ? '🏢' : r.tipo === 'casa' ? '🏠' : '📱'}</i>
                <span><b>{r.nombre || (r.tipo === 'clase' ? 'Clase en el centro' : 'Entreno')}</b>
                  <small>{r.tipo === 'clase' ? 'En el centro' : r.tipo === 'casa' ? 'En casa' : 'Con la app'}{r.total ? ` · ${r.hechos}/${r.total} ejercicios` : ''}</small></span>
                <em>{larga(r.fecha)}</em></li>
            ))}</ul>
          </section>
        )}
      </main>
      {nopuedo && prox && <div className="capp-j-velo" onClick={() => setNopuedo(false)}>
        <div className="capp-j-hoja" onClick={e => e.stopPropagation()}>
          <NoPuedoIr cita={prox} horas={opc?.horas || 0} onCerrar={() => setNopuedo(false)}
            onHecho={() => setOpc((o: any) => ({ ...o, avisadas: [...(o?.avisadas || []), prox.id] }))}/>
        </div>
      </div>}
      <Navegacion/>
    </>
  )
}
