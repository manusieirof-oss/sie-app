'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { VideoPriv } from './ChatEjercicio'

// MENSAJES (☰): los de su entrenador y los de la app (víspera de cita, sobre, cromo a
// punto de subir de color). Puede contestar a su entrenador: le llega a SIE, a Novedades.
// Al abrirlos quedan leídos. Datos: app_mis_mensajes(), app_mensaje_enviar() (sql/app-34).
const cuando = (f: string) => {
  const d = new Date(f), hoy = new Date(), ayer = new Date(Date.now() - 864e5)
  const h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === hoy.toDateString()) return 'hoy ' + h
  if (d.toDateString() === ayer.toDateString()) return 'ayer ' + h
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
}

export default function Mensajes({ onLeidos }: { onLeidos?: () => void }) {
  const [ms, setMs] = useState<any[] | null>(null)
  const [ver, setVer] = useState<'todos' | 'entrenador' | 'app'>('todos')
  const [txt, setTxt] = useState('')
  const [enviando, setEnviando] = useState(false)
  const fin = useRef<HTMLDivElement>(null)
  const cargar = () => supabase.rpc('app_mis_mensajes').then(({ data, error }) => setMs(error ? [] : (data as any[]) || []))
  useEffect(() => {
    cargar()
    supabase.rpc('app_mensajes_leidos').then(() => onLeidos?.())
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [ms, ver])

  async function enviar() {
    if (!txt.trim()) return
    setEnviando(true)
    await supabase.rpc('app_mensaje_enviar', { txt: txt.trim() })
    setTxt(''); setEnviando(false); setVer(v => v === 'app' ? 'todos' : v); cargar()
  }
  const lista = (ms || []).filter(m => ver === 'todos' || (ver === 'app' ? m.de === 'app' : m.de !== 'app'))
  return (
    <section className="capp-mensajes">
      <h3>Mensajes</h3>
      <div className="tabs">
        {([['todos', 'Todos'], ['entrenador', 'Tu entrenador'], ['app', 'La app']] as const).map(([k, t]) =>
          <button key={k} type="button" className={ver === k ? 'on' : ''} onClick={() => setVer(k)}>{t}</button>)}
      </div>
      <div className="lista">
        {!ms ? <p className="vacio">Un momento…</p>
          : !lista.length ? <p className="vacio">Aún no hay mensajes.</p>
          : lista.map(m => (
            <div key={m.id} className={'msg ' + m.de + (m.leido || m.de === 'cliente' ? '' : ' nuevo')}>
              <small>{m.de === 'cliente' ? 'Tú' : m.de === 'app' ? 'Mi entreno' : (m.autor || 'Tu entrenador')} · {cuando(m.creado)}</small>
              {m.ejercicio && <small style={{ display: 'block', opacity: .7 }}>Sobre {m.ejercicio}</small>}
              {m.texto}
              {m.video && <VideoPriv ruta={m.video}/>}
            </div>
          ))}
        <div ref={fin}/>
      </div>
      {ver !== 'app' && <div className="resp">
        <textarea rows={1} value={txt} onChange={e => setTxt(e.target.value)} placeholder="Escribe a tu entrenador…"/>
        <button type="button" disabled={enviando || !txt.trim()} onClick={enviar}>{enviando ? '…' : 'Enviar'}</button>
      </div>}
    </section>
  )
}
