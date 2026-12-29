'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'

/**
 * EL CHAT DE UN EJERCICIO (entreno a distancia, sql/app-104). El cliente escribe o manda un
 * vídeo de cómo lo hace; el entrenador contesta, también con vídeo. Los vídeos van a su
 * carpeta privada del almacén «distancia» (solo él y el equipo los ven).
 */
const MAX_MB = 60, MAX_SEG = 60

/** Un vídeo del almacén privado: se pide un enlace que dura una hora. */
export function VideoPriv({ ruta }: { ruta: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => { supabase.storage.from('distancia').createSignedUrl(ruta, 3600).then(({ data }) => setUrl(data?.signedUrl || '')) }, [ruta])
  return url ? <video src={url} controls playsInline preload="metadata" style={{ width: '100%', maxHeight: 320, borderRadius: 12, background: '#000', marginTop: 6 }}/> : <div style={{ fontSize: 13, opacity: .7, marginTop: 6 }}>Cargando vídeo…</div>
}

const duracion = (f: File) => new Promise<number>(res => {
  const v = document.createElement('video'); v.preload = 'metadata'
  v.onloadedmetadata = () => { res(v.duration || 0); URL.revokeObjectURL(v.src) }; v.onerror = () => res(0)
  v.src = URL.createObjectURL(f)
})

export default function ChatEjercicio({ ejercicio, onCerrar }: { ejercicio: { id: string, nombre: string }, onCerrar: () => void }) {
  const [ms, setMs] = useState<any[] | null>(null)
  const [txt, setTxt] = useState('')
  const [video, setVideo] = useState<File | null>(null)
  const [estado, setEstado] = useState('')
  const fin = useRef<HTMLDivElement>(null)
  const cargar = () => supabase.rpc('app_chat_ejercicio', { eid: ejercicio.id }).then(({ data }) => setMs((data as any[]) || []))
  useEffect(() => { cargar() }, [ejercicio.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [ms])

  async function elegir(f: File | undefined) {
    if (!f) return
    if (f.size > MAX_MB * 1048576) { setEstado(`El vídeo es muy grande (máximo ${MAX_MB} MB). Graba uno más corto.`); return }
    const s = await duracion(f)
    if (s > MAX_SEG + 1) { setEstado(`El vídeo dura ${Math.round(s)} s. Mejor uno de ${MAX_SEG} s como mucho.`); return }
    setVideo(f); setEstado('')
  }

  async function enviar() {
    if (!txt.trim() && !video) return
    setEstado(video ? 'Subiendo el vídeo…' : 'Enviando…')
    let ruta: string | null = null
    if (video) {
      const { data: yo } = await supabase.rpc('app_mi_paciente')
      if (!yo) { setEstado('No se ha podido enviar.'); return }
      const ext = (video.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4'
      ruta = `${yo}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error } = await supabase.storage.from('distancia').upload(ruta, video, { contentType: video.type || 'video/mp4' })
      if (error) { setEstado('No se ha podido subir el vídeo. Inténtalo otra vez.'); return }
    }
    const { data, error } = await supabase.rpc('app_chat_enviar', { eid: ejercicio.id, txt: txt.trim(), vid: ruta || '' })
    if (error || data !== 'ok') { setEstado(error ? 'No se ha podido enviar.' : String(data)); return }
    setTxt(''); setVideo(null); setEstado('✓ Enviado. Tu entrenador lo verá en el centro.'); cargar()
  }

  return (
    <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <section className="capp-hoja capp-chat-ej">
        <button type="button" className="capp-hoja-x" onClick={onCerrar} aria-label="Cerrar">✕</button>
        <h3>{ejercicio.nombre}</h3>
        <p className="capp-chat-ej-ayuda">Pregunta a tu entrenador o mándale un vídeo de cómo lo haces y te dirá qué mejorar.</p>
        <div className="capp-chat-ej-lista">
          {ms === null ? <div className="capp-vacio">Cargando…</div>
            : !ms.length ? <div className="capp-vacio">Aún no habéis hablado de este ejercicio.</div>
            : ms.map(m => (
              <div key={m.id} className={`capp-chat-ej-m ${m.de === 'cliente' ? 'yo' : ''}`}>
                <small>{m.de === 'cliente' ? 'Tú' : (m.autor || 'Tu entrenador')} · {new Date(m.creado).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</small>
                {m.texto && <div>{m.texto}</div>}
                {m.video && <VideoPriv ruta={m.video}/>}
              </div>))}
          <div ref={fin}/>
        </div>
        <textarea className="capp-campo" rows={2} value={txt} onChange={e => setTxt(e.target.value)} placeholder="Escribe aquí…"/>
        <div className="capp-chat-ej-pie">
          <label className="capp-chat-ej-vid">
            🎥 {video ? 'Vídeo listo · cambiar' : 'Grabar o elegir vídeo'}
            <input type="file" accept="video/*" capture="environment" style={{ display: 'none' }} onChange={e => { elegir(e.target.files?.[0]); e.target.value = '' }}/>
          </label>
          {video && <button type="button" className="capp-chat-ej-quitar" onClick={() => setVideo(null)}>Quitar vídeo</button>}
        </div>
        {estado && <p className="capp-chat-ej-estado">{estado}</p>}
        <button type="button" className="capp-boton" disabled={(!txt.trim() && !video) || /Subiendo|Enviando/.test(estado)} onClick={enviar}>Enviar</button>
      </section>
    </div>
  )
}
