'use client'
import { useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { ZONAS_CUERPO } from '@/lib/zonasCuerpo'
import Cuerpo3DElegir from './Cuerpo3DElegir'
import Ico from './Ico'

// AVISAR DESDE LA APP (sql/app-17 y 18): que no viene a su próxima clase (pasa a
// cancelada, como si llamara) y cómo se encuentra (molestias: llegan a su ficha).

const fechaLarga = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
/** «de hoy (martes 23 de diciembre)», «de mañana (…)» o «del martes 23 de diciembre»: que no haya duda de qué clase es. */
const queClase = (f: string) => {
  const d = new Date(); const hoy = d.toLocaleDateString('sv-SE'); d.setDate(d.getDate() + 1); const man = d.toLocaleDateString('sv-SE')
  return f === hoy ? `de hoy (${fechaLarga(f)})` : f === man ? `de mañana (${fechaLarga(f)})` : `del ${fechaLarga(f)}`
}

/** «NO PUEDO IR»: primero, ¿seguro? (la célula llorando y el demonio al oído); luego avisa. */
export function NoPuedoIr({ cita, horas, onHecho, onCerrar }: { cita: { id: string, fecha: string, hora: string }, horas: number, onHecho: () => void, onCerrar: () => void }) {
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'' | 'enviando' | 'ok'>('')
  const [error, setError] = useState('')
  const [voy, setVoy] = useState(false)
  // Fuera del plazo de aviso: se puede avisar igual, pero cuenta como falta.
  const tarde = horas > 0 && new Date(`${cita.fecha}T${cita.hora}:00`).getTime() - horas * 3600000 < Date.now()
  const marco = useRef<HTMLIFrameElement>(null)
  const mejorVoy = () => { setVoy(true); marco.current?.contentWindow?.postMessage({ tipo: 'sie-mejorvoy' }, location.origin); setTimeout(onCerrar, 2600) }
  async function avisar() {
    setEstado('enviando'); setError('')
    const { data, error } = await supabase.rpc('app_no_voy', { cid: cita.id, motivo: texto.trim() })
    if (error || data !== 'ok') { setError(error ? 'No se ha podido avisar. Inténtalo otra vez.' : String(data)); setEstado(''); return }
    setEstado('ok'); onHecho()
  }
  if (estado === 'ok') return <section className="capp-aviso-ok"><b>✓ Avisado</b><p>{tarde ? 'Tu clase' : 'Cancelada tu clase'} {queClase(cita.fecha)} a las {cita.hora}{tarde ? ' cuenta como falta' : ''}. Solo esa: tus demás clases siguen igual.</p></section>
  return (
    <section className="capp-avisar">
      <iframe ref={marco} className="capp-avisar-cel" title="Tu célula" src="/app-avatar/celula.html?modo=app&mini=1&escena=1&pena=1&pct=60"/>
      <h3>¿Seguro que no puedes venir?</h3>
      {tarde
        ? <p>Ya han pasado las {horas} h de aviso: tu clase <b>{queClase(cita.fecha)} a las {cita.hora}</b> contará como <b>falta</b> y no se podrá recuperar.</p>
        : <p>Se cancelará solo tu clase <b>{queClase(cita.fecha)} a las {cita.hora}</b>, con aviso, como si llamaras al centro.{horas > 0 ? ` Se puede avisar hasta ${horas} h antes.` : ''}</p>}
      <textarea className="capp-campo" rows={2} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Si quieres, déjanos una nota…"/>
      {error && <p style={{ color: 'var(--mora)' }}>{error}</p>}
      <button type="button" className="capp-boton" disabled={estado === 'enviando'} onClick={avisar}>{estado === 'enviando' ? 'Avisando…' : 'Sí, no puedo ir'}</button>
      <button type="button" className="capp-avisar-voy" disabled={voy} onClick={mejorVoy}>{voy ? '¡Así me gusta! 💪' : '¡Mejor voy! 💪'}</button>
    </section>
  )
}

const LADOS: [string, string][] = [['izquierdo', 'Izquierda'], ['derecho', 'Derecha'], ['bilateral', 'Las dos']]
const DESDE = ['Desde hoy', 'Hace unos días', 'Hace semanas']
/** MARCAR UNA ZONA en el muñeco 3D: dónde, qué lado, cuánto, desde cuándo y qué le pasa. */
export function MeDuele({ onHecho, inicial, recaida = false }: { onHecho?: () => void, inicial?: { zona: string, lado?: string | null }, recaida?: boolean }) {
  // «ME HA VUELTO»: la zona y el lado de la molestia que tuvo, ya puestos.
  const [zona, setZona] = useState<string | null>(() => inicial ? (ZONAS_CUERPO.find(x => x.nombre === inicial.zona)?.id ?? null) : null)
  const [cerca, setCerca] = useState<string[]>([])
  const [todas, setTodas] = useState(false)
  const [lado, setLado] = useState(inicial?.lado || '')
  const [eva, setEva] = useState<number | null>(null)
  const [desde, setDesde] = useState('')
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'' | 'enviando' | 'ok'>('')
  const [error, setError] = useState('')
  const z = ZONAS_CUERPO.find(x => x.id === zona)
  async function enviar() {
    if (!z) { setError('Toca en el muñeco la zona.'); return }
    setEstado('enviando'); setError('')
    const { data, error } = await supabase.rpc('app_avisar_molestia', { zona: z.nombre, lado: lado || null, eva: eva ?? 0, desde, texto: recaida ? 'Le ha vuelto (recaída)' + (texto.trim() ? ' · ' + texto.trim() : '') : texto.trim() })
    if (error || data !== 'ok') { setError(error ? 'No se ha podido enviar. Inténtalo otra vez.' : String(data)); setEstado(''); return }
    setEstado('ok'); onHecho?.()
  }
  if (estado === 'ok') return <section className="capp-aviso-ok"><b>✓ Enviado</b><p>Ya lo tiene tu entrenador. Lo tendremos en cuenta en tus próximas clases.</p></section>
  return (
    <section className="capp-avisar">
      <Cuerpo3DElegir zona={zona} onElegir={r => { setZona(r.zona); setCerca(r.cerca); setLado(r.lado || '') }}/>
      {z ? <div className="capp-zona-elegida"><b><Ico n="i_ubicacion"/> {z.nombre}</b>
        {cerca.length > 0 && <span>¿No es aquí? {cerca.map(c => <button key={c} type="button" onClick={() => { setZona(c); setCerca(cerca.filter(x => x !== c).concat(zona!)) }}>{ZONAS_CUERPO.find(x => x.id === c)?.nombre}</button>)}</span>}
      </div> : <p style={{ margin: '8px 0 4px' }}>Toca en el muñeco la zona (o <button type="button" className="capp-link" onClick={() => setTodas(true)}>elígela de la lista</button>).</p>}
      {(todas || z) && <details className="capp-zonas-todas" open={todas && !z}><summary>Todas las zonas</summary>
        <div className="capp-avisar-op">{ZONAS_CUERPO.map(x => <button key={x.id} type="button" className={zona === x.id ? 'on' : ''} onClick={() => setZona(x.id)}>{x.nombre}</button>)}</div></details>}
      <div className="capp-avisar-op">{LADOS.map(([k, t]) => <button key={k} type="button" className={lado === k ? 'on' : ''} onClick={() => setLado(lado === k ? '' : k)}>{t}</button>)}</div>
      <p style={{ margin: '8px 0 4px' }}>¿Cuánto lo notas? (0 nada · 10 mucho)</p>
      <div className="capp-avisar-eva">{Array.from({ length: 11 }, (_, n) => <button key={n} type="button" className={eva === n ? 'on' : ''} onClick={() => setEva(n)}>{n}</button>)}</div>
      <div className="capp-avisar-op">{DESDE.map(d => <button key={d} type="button" className={desde === d ? 'on' : ''} onClick={() => setDesde(desde === d ? '' : d)}>{d}</button>)}</div>
      <textarea className="capp-campo" rows={2} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Cuéntanos qué notas (por ejemplo, al bajar escaleras)"/>
      {error && <p style={{ color: 'var(--mora)' }}>{error}</p>}
      <button type="button" className="capp-boton" disabled={estado === 'enviando'} onClick={enviar}>{estado === 'enviando' ? 'Enviando…' : 'Enviar a mi entrenador'}</button>
    </section>
  )
}
