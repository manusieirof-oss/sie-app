'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import VideoPriv, { subirVideoCliente } from './VideoPriv'

/** Cuándo, corto: «Hoy 9:12», «Ayer 19:40», «lun, 8 dic 20:15». */
export const cuando = (f: string) => {
  const d = new Date(f), hoy = new Date(), ayer = new Date(Date.now() - 864e5)
  const h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === hoy.toDateString()) return 'Hoy ' + h
  if (d.toDateString() === ayer.toDateString()) return 'Ayer ' + h
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + h
}

/** ESCRIBIR AL CLIENTE: la conversación reciente y la caja. Lo envía /api/app/mensaje
 *  (lo guarda y, si tiene los avisos puestos, le llega al móvil). */
/* ENTRENO A DISTANCIA (sql/app-104): los mensajes pueden ir sobre un ejercicio y llevar un
   vídeo, en los dos sentidos. Se contesta sobre el mismo ejercicio del último que escribió;
   `ejercicios` deja elegir otro. */
export function Escribir({ pacienteId, novedadId, nombre, onEnviado, ejercicios = [] }: { pacienteId: string, novedadId?: string, nombre: string, onEnviado?: () => void, ejercicios?: { id: string, nombre: string }[] }) {
  const [hist, setHist] = useState<any[] | null>(null)
  const [txt, setTxt] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [video, setVideo] = useState<File | null>(null)
  const [ej, setEj] = useState('')
  useEffect(() => {
    supabase.from('app_mensajes').select('id,de,autor,texto,creado,video,ejercicio_id,ejercicios(nombre)').eq('paciente_id', pacienteId).neq('de', 'app')
      .order('creado', { ascending: false }).limit(6).then(({ data, error }) => {
        if (error) { supabase.from('app_mensajes').select('id,de,autor,texto,creado').eq('paciente_id', pacienteId).neq('de', 'app').order('creado', { ascending: false }).limit(6).then(({ data: d2 }) => setHist((d2 || []).reverse())); return }
        const l = (data || []).reverse(); setHist(l)
        const u = [...l].reverse().find((m: any) => m.de === 'cliente' && m.ejercicio_id); if (u) setEj(u.ejercicio_id)
      })
  }, [pacienteId])
  async function enviar() {
    if (!txt.trim() && !video) return
    setEnviando(true); setAviso('')
    try {
      let ruta: string | null = null
      if (video) { setAviso('Subiendo el vídeo…'); const r0 = await subirVideoCliente(pacienteId, video); if (r0.error) throw new Error(r0.error); ruta = r0.ruta || null }
      const { data: s } = await supabase.auth.getSession()
      const r = await fetch('/api/app/mensaje', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token || ''}` }, body: JSON.stringify({ paciente_id: pacienteId, novedad_id: novedadId || null, texto: txt.trim(), ejercicio_id: ej || null, video: ruta }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'No se ha podido enviar.')
      setTxt(''); setVideo(null); setAviso(j.movil ? '✓ Enviado. Le ha llegado también al móvil.' : '✓ Enviado. Lo verá al abrir su app.' + (j.motivo ? ' (Al móvil no: ' + j.motivo + ')' : ''))
      setTimeout(() => onEnviado?.(), j.movil ? 1500 : 6000)
    } catch (e: any) { setAviso(e.message || String(e)) }
    setEnviando(false)
  }
  return (
    <div style={{ marginTop: 10, borderTop: '1px solid var(--bd)', paddingTop: 10 }}>
      {hist && hist.length > 0 && (!novedadId || hist.some((m: any) => m.video || m.ejercicio_id)) && <div style={{ display: 'grid', gap: 5, marginBottom: 8 }}>
        {hist.map(m => <div key={m.id} style={{ justifySelf: m.de === 'cliente' ? 'start' : 'end', maxWidth: '80%', background: m.de === 'cliente' ? '#F0EAF6' : '#EBF4F5', borderRadius: 12, padding: '6px 10px', fontSize: 13, whiteSpace: 'pre-wrap' }}>
          <div style={{ fontSize: 11, color: 'var(--grl)' }}>{m.de === 'cliente' ? nombre : (m.autor || 'Equipo')} · {cuando(m.creado)}{m.ejercicios?.nombre ? ' · ' + m.ejercicios.nombre : ''}</div>{m.texto}{m.video && <VideoPriv ruta={m.video}/>}</div>)}
      </div>}
      <textarea className="input" rows={2} value={txt} onChange={e => setTxt(e.target.value)} placeholder={`Escribe a ${nombre.split(' ')[0] || 'tu cliente'}…`} style={{ width: '100%', fontSize: 13, resize: 'vertical' }}/>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
        <span style={{ fontSize: 12, color: aviso.startsWith('✓') ? 'var(--gd)' : 'var(--red)', flex: 1 }}>{aviso}</span>
        {(ejercicios.length > 0 || ej) && <select className="input" value={ej} onChange={e => setEj(e.target.value)} style={{ maxWidth: 200, fontSize: 12, padding: '4px 6px' }} title="De qué ejercicio habla">
          <option value="">Sin ejercicio</option>
          {ej && !ejercicios.some(x => x.id === ej) && <option value={ej}>{(hist || []).find((m: any) => m.ejercicio_id === ej)?.ejercicios?.nombre || 'Su ejercicio'}</option>}
          {ejercicios.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
        </select>}
        <label className="btn btn-t btn-sm" style={{ cursor: 'pointer' }} title="Mandarle un vídeo">{video ? '🎥 Vídeo listo' : '🎥 Vídeo'}
          <input type="file" accept="video/*" style={{ display: 'none' }} onChange={e => { setVideo(e.target.files?.[0] || null); e.target.value = '' }}/></label>
        <button className="btn btn-p btn-sm" disabled={enviando || (!txt.trim() && !video)} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </div>
  )
}
