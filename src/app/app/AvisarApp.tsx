'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import CuerpoZonas from '@/components/CuerpoZonas'
import { ZONAS_CUERPO } from '@/lib/zonasCuerpo'

// AVISAR DESDE LA APP (sql/app-17): que no viene a su próxima clase (pasa a cancelada,
// como si llamara) y que le duele algo (os llega a su ficha, en Salud · Actualmente).

const MOTIVOS = ['Trabajo', 'Salud', 'Viaje', 'Familia', 'Otro']
const fechaLarga = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

export function NoPuedoIr({ cita, horas, onHecho }: { cita: { id: string, fecha: string, hora: string }, horas: number, onHecho: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'' | 'enviando' | 'ok'>('')
  const [error, setError] = useState('')
  async function avisar() {
    setEstado('enviando'); setError('')
    const { data, error } = await supabase.rpc('app_no_voy', { cid: cita.id, motivo: [motivo, texto.trim()].filter(Boolean).join(': ') })
    if (error || data !== 'ok') { setError(error ? 'No se ha podido avisar. Inténtalo otra vez.' : String(data)); setEstado(''); return }
    setEstado('ok'); onHecho()
  }
  if (estado === 'ok') return <section className="capp-aviso-ok"><b>✓ Avisado</b><p>Tu clase del {fechaLarga(cita.fecha)} a las {cita.hora} queda cancelada. ¡Te esperamos en la siguiente!</p></section>
  return (
    <section className="capp-avisar">
      <h3>¿No puedes venir?</h3>
      <p>Tu clase del <b>{fechaLarga(cita.fecha)} a las {cita.hora}</b> quedará cancelada con aviso, como si llamaras al centro.{horas > 0 ? ` Se puede avisar hasta ${horas} h antes.` : ''}</p>
      <div className="capp-avisar-op">{MOTIVOS.map(m => <button key={m} type="button" className={motivo === m ? 'on' : ''} onClick={() => setMotivo(motivo === m ? '' : m)}>{m}</button>)}</div>
      <textarea className="capp-campo" rows={2} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Algo más (si quieres)…"/>
      {error && <p style={{ color: 'var(--mora)' }}>{error}</p>}
      <button type="button" className="capp-boton" disabled={estado === 'enviando'} onClick={avisar}>{estado === 'enviando' ? 'Avisando…' : 'Avisar al centro'}</button>
    </section>
  )
}

const LADOS: [string, string][] = [['izquierdo', 'Izquierda'], ['derecho', 'Derecha'], ['bilateral', 'Las dos']]
const DESDE = ['Desde hoy', 'Hace unos días', 'Hace semanas']
export function MeDuele() {
  const [zona, setZona] = useState<string | null>(null)
  const [lado, setLado] = useState('')
  const [eva, setEva] = useState<number | null>(null)
  const [desde, setDesde] = useState('')
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'' | 'enviando' | 'ok'>('')
  const [error, setError] = useState('')
  const z = ZONAS_CUERPO.find(x => x.id === zona)
  async function enviar() {
    if (!z) { setError('Toca en el muñeco dónde te molesta.'); return }
    setEstado('enviando'); setError('')
    const { data, error } = await supabase.rpc('app_avisar_molestia', { zona: z.nombre, lado: lado || null, eva: eva ?? 0, desde, texto: texto.trim() })
    if (error || data !== 'ok') { setError(error ? 'No se ha podido enviar. Inténtalo otra vez.' : String(data)); setEstado(''); return }
    setEstado('ok')
  }
  if (estado === 'ok') return <section className="capp-aviso-ok"><b>✓ Enviado</b><p>Ya lo tiene tu entrenador. Lo tendremos en cuenta en tus próximas sesiones.</p></section>
  return (
    <section className="capp-avisar">
      <h3>¿Te duele algo?</h3>
      <p>Toca en el muñeco dónde te molesta.</p>
      <div style={{ display: 'flex', justifyContent: 'center' }}><CuerpoZonas ancho={170} marcadas={zona ? [zona] : []} color={id => id === zona ? 'rojo' : null} onZona={id => setZona(id)}/></div>
      {z && <p style={{ margin: '6px 0', fontWeight: 700, color: 'var(--tinta)' }}>{z.nombre}</p>}
      <div className="capp-avisar-op">{LADOS.map(([k, t]) => <button key={k} type="button" className={lado === k ? 'on' : ''} onClick={() => setLado(lado === k ? '' : k)}>{t}</button>)}</div>
      <p style={{ margin: '8px 0 4px' }}>¿Cuánto? (0 nada · 10 mucho)</p>
      <div className="capp-avisar-eva">{Array.from({ length: 11 }, (_, n) => <button key={n} type="button" className={eva === n ? 'on' : ''} onClick={() => setEva(n)}>{n}</button>)}</div>
      <div className="capp-avisar-op">{DESDE.map(d => <button key={d} type="button" className={desde === d ? 'on' : ''} onClick={() => setDesde(desde === d ? '' : d)}>{d}</button>)}</div>
      <textarea className="capp-campo" rows={2} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Cuéntanos qué te pasa (al bajar escaleras…)"/>
      {error && <p style={{ color: 'var(--mora)' }}>{error}</p>}
      <button type="button" className="capp-boton" disabled={estado === 'enviando'} onClick={enviar}>{estado === 'enviando' ? 'Enviando…' : 'Enviar al centro'}</button>
    </section>
  )
}
