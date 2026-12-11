'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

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
export function Escribir({ pacienteId, novedadId, nombre, onEnviado }: { pacienteId: string, novedadId?: string, nombre: string, onEnviado?: () => void }) {
  const [hist, setHist] = useState<any[] | null>(null)
  const [txt, setTxt] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')
  useEffect(() => {
    supabase.from('app_mensajes').select('id,de,autor,texto,creado').eq('paciente_id', pacienteId).neq('de', 'app')
      .order('creado', { ascending: false }).limit(6).then(({ data }) => setHist((data || []).reverse()))
  }, [pacienteId])
  async function enviar() {
    if (!txt.trim()) return
    setEnviando(true); setAviso('')
    try {
      const { data: s } = await supabase.auth.getSession()
      const r = await fetch('/api/app/mensaje', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token || ''}` }, body: JSON.stringify({ paciente_id: pacienteId, novedad_id: novedadId || null, texto: txt.trim() }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'No se ha podido enviar.')
      setTxt(''); setAviso(j.movil ? '✓ Enviado. Le ha llegado también al móvil.' : '✓ Enviado. Lo verá al abrir su app.' + (j.motivo ? ' (Al móvil no: ' + j.motivo + ')' : ''))
      setTimeout(() => onEnviado?.(), j.movil ? 1500 : 6000)
    } catch (e: any) { setAviso(e.message || String(e)) }
    setEnviando(false)
  }
  return (
    <div style={{ marginTop: 10, borderTop: '1px solid var(--bd)', paddingTop: 10 }}>
      {!novedadId && hist && hist.length > 0 && <div style={{ display: 'grid', gap: 5, marginBottom: 8 }}>
        {hist.map(m => <div key={m.id} style={{ justifySelf: m.de === 'cliente' ? 'start' : 'end', maxWidth: '80%', background: m.de === 'cliente' ? '#F0EAF6' : '#EBF4F5', borderRadius: 12, padding: '6px 10px', fontSize: 13, whiteSpace: 'pre-wrap' }}>
          <div style={{ fontSize: 11, color: 'var(--grl)' }}>{m.de === 'cliente' ? nombre : (m.autor || 'Equipo')} · {cuando(m.creado)}</div>{m.texto}</div>)}
      </div>}
      <textarea className="input" rows={2} value={txt} onChange={e => setTxt(e.target.value)} placeholder={`Escribe a ${nombre.split(' ')[0] || 'tu cliente'}…`} style={{ width: '100%', fontSize: 13, resize: 'vertical' }}/>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
        <span style={{ fontSize: 12, color: aviso.startsWith('✓') ? 'var(--gd)' : 'var(--red)', flex: 1 }}>{aviso}</span>
        <button className="btn btn-p btn-sm" disabled={enviando || !txt.trim()} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </div>
  )
}
