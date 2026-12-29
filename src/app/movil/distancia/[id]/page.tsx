'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { nombreDe } from '@/lib/movil'
import VideoPriv, { subirVideoCliente } from '@/components/VideoPriv'
import { cuando } from '@/components/EscribirCliente'

/**
 * UN CLIENTE A DISTANCIA (móvil del equipo). Su semana (qué toca y qué ha hecho) y, por
 * ejercicio, la conversación: leer lo que manda, ver sus vídeos y contestarle con texto o
 * grabando un vídeo con el móvil. Contestar sigue siendo de dirección y encargada (como
 * en Novedades); los demás lo ven.
 */
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function MovilDistanciaCliente() {
  const { id } = useParams() as { id: string }
  const [p, setP] = useState<any>(null)
  const [asig, setAsig] = useState<any[]>([])
  const [hechas, setHechas] = useState<any[]>([])
  const [ms, setMs] = useState<any[]>([])
  const [abierto, setAbierto] = useState<string | null>(null)   // ejercicio_id o 'general'
  // PONER SUS SESIONES DESDE EL MÓVIL: una de las suyas y los días (crearlas, en la ficha completa).
  const [suyas, setSuyas] = useState<any[]>([])
  const [sel, setSel] = useState('')
  const [dias, setDias] = useState<number[]>([])
  const [poniendo, setPoniendo] = useState(false)
  const cargarAsig = () => supabase.from('app_distancia_sesiones').select('id,dias,sesiones(id,nombre,partes)').eq('paciente_id', id).eq('activa', true).order('creado').then(({ data }) => setAsig(data || []))
  const cargarMs = () => supabase.from('app_mensajes').select('id,de,autor,texto,creado,video,ejercicio_id').eq('paciente_id', id).neq('de', 'app').order('creado').limit(300).then(({ data }) => setMs(data || []))
  useEffect(() => {
    supabase.from('pacientes').select('id,nombre,apellidos,nombre_clinica').eq('id', id).maybeSingle().then(({ data }) => setP(data))
    cargarAsig()
    supabase.from('sesiones').select('id,nombre,finalizada_en').eq('paciente_id', id).order('created_at', { ascending: false }).then(({ data }) => setSuyas((data || []).filter((x: any) => !x.finalizada_en)))
    const d = new Date(); d.setDate(d.getDate() - 13)
    supabase.from('app_entrenos').select('fecha,sesion_id').eq('paciente_id', id).eq('origen', 'distancia').gte('fecha', iso(d)).then(({ data }) => setHechas(data || []))
    cargarMs()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const lun = new Date(hoy); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7))
  const semana = Array.from({ length: 7 }, (_, i) => { const f = new Date(lun); f.setDate(f.getDate() + i); return f })
  const ejercicios: { id: string, nombre: string }[] = []
  for (const a of asig) for (const pt of (a.sesiones?.partes || [])) for (const e of (pt?.ejercicios || []))
    if (e?.ejercicio_id && !ejercicios.some(x => x.id === e.ejercicio_id)) ejercicios.push({ id: e.ejercicio_id, nombre: e.nombre || 'Ejercicio' })
  // También los ejercicios de los que ha escrito aunque ya no estén en sus sesiones.
  for (const m of ms) if (m.ejercicio_id && !ejercicios.some(x => x.id === m.ejercicio_id)) ejercicios.push({ id: m.ejercicio_id, nombre: 'Ejercicio de antes' })
  async function poner() {
    if (!sel || !dias.length) return
    const { error } = await supabase.from('app_distancia_sesiones').insert({ paciente_id: id, sesion_id: sel, dias: [...dias].sort() })
    if (error) { alert('No se ha podido poner: ' + error.message); return }
    setSel(''); setDias([]); setPoniendo(false); cargarAsig()
  }
  async function quitar(aid: string) {
    if (!confirm('¿Quitar esta sesión de su entreno a distancia?')) return
    await supabase.from('app_distancia_sesiones').update({ activa: false }).eq('id', aid); cargarAsig()
  }
  const deEj = (eid: string | null) => ms.filter(m => (m.ejercicio_id || null) === eid)
  const pendiente = (eid: string | null) => { const l = deEj(eid); return l.length > 0 && l[l.length - 1].de === 'cliente' }

  return (
    <div className="m-pag">
      <Link href="/movil/distancia" className="m-volver"><Ic name="izq" size={18}/> A distancia</Link>
      <div className="m-cab"><div><h1>{p ? nombreDe(p) : '…'}</h1><small>Entreno a distancia</small></div></div>

      <div className="m-sec">Esta semana</div>
      <div className="m-tarj">
        {!asig.length && <div className="m-vacio" style={{ padding: 8 }}>Aún no tiene sesiones a distancia.</div>}
        {asig.map(a => (
          <div key={a.id} style={{ padding: '6px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center' }}><b style={{ fontSize: 14, flex: 1 }}>{a.sesiones?.nombre || 'Sesión'}</b>
              <button type="button" onClick={() => quitar(a.id)} aria-label="Quitar" style={{ border: 0, background: 'none', color: 'var(--red)', padding: 4 }}><Ic name="papelera" size={15}/></button></div>
            <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
              {semana.map((f, i) => {
                const toca = (a.dias || []).includes(i + 1), ok = hechas.some(h => h.fecha === iso(f) && h.sesion_id === a.sesiones?.id)
                return <span key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, padding: '4px 0', borderRadius: 8,
                  background: ok ? 'var(--gl)' : toca ? 'var(--bl)' : 'transparent', color: ok ? 'var(--gd)' : toca ? 'var(--n)' : 'var(--bm)', fontWeight: toca ? 600 : 400 }}>
                  {DIAS[i]}{ok ? ' ✓' : ''}</span>
              })}
            </div>
          </div>))}
        {!poniendo ? <button type="button" className="m-pildora" style={{ marginTop: 8 }} onClick={() => setPoniendo(true)}>+ Poner una sesión</button> : (
          <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
            <select className="m-campo" value={sel} onChange={e => setSel(e.target.value)}>
              <option value="">Elige una de sus sesiones…</option>
              {suyas.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 4 }}>{DIAS.map((d, i) => <button key={d} type="button" className={'m-chip' + (dias.includes(i + 1) ? ' on' : '')} style={{ flex: 1 }}
              onClick={() => setDias(dias.includes(i + 1) ? dias.filter(x => x !== i + 1) : [...dias, i + 1])}>{d}</button>)}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="m-pildora" onClick={() => setPoniendo(false)}>Cancelar</button>
              <button type="button" className="m-boton" style={{ flex: 1 }} disabled={!sel || !dias.length} onClick={poner}>Ponerla</button>
            </div>
            {!suyas.length && <small style={{ color: 'var(--grl)' }}>No tiene sesiones. Créalas en su ficha (versión completa).</small>}
          </div>)}
      </div>

      <div className="m-sec">Conversación por ejercicio</div>
      <div className="m-lista">
        {[{ id: 'general', nombre: 'General (sin ejercicio)' }, ...ejercicios].map(e => {
          const eid = e.id === 'general' ? null : e.id, l = deEj(eid)
          if (e.id === 'general' && !l.length) return null
          return (
            <div key={e.id}>
              <button type="button" className="m-lista-it" style={{ width: '100%', border: 0, background: 'none', textAlign: 'left', fontFamily: 'inherit' }} onClick={() => setAbierto(abierto === e.id ? null : e.id)}>
                <span className="m-lista-m"><b>{e.nombre}</b><small>{l.length ? `${l.length} ${l.length === 1 ? 'mensaje' : 'mensajes'} · ${cuando(l[l.length - 1].creado)}` : 'Sin mensajes'}</small></span>
                {pendiente(eid) && <span style={{ width: 9, height: 9, borderRadius: 9, background: 'var(--red)' }}/>}
                <Ic name={abierto === e.id ? 'abajo' : 'der'} size={15} style={{ color: 'var(--bm)' }}/>
              </button>
              {abierto === e.id && <Hilo pacienteId={id} ejercicioId={eid} mensajes={l} nombre={p ? nombreDe(p) : ''} onEnviado={cargarMs}/>}
            </div>)
        })}
      </div>
    </div>
  )
}

function Hilo({ pacienteId, ejercicioId, mensajes, nombre, onEnviado }: { pacienteId: string, ejercicioId: string | null, mensajes: any[], nombre: string, onEnviado: () => void }) {
  const [txt, setTxt] = useState('')
  const [video, setVideo] = useState<File | null>(null)
  const [estado, setEstado] = useState('')
  async function enviar() {
    if (!txt.trim() && !video) return
    try {
      let ruta: string | null = null
      if (video) { setEstado('Subiendo el vídeo…'); const r0 = await subirVideoCliente(pacienteId, video); if (r0.error) throw new Error(r0.error); ruta = r0.ruta || null }
      setEstado('Enviando…')
      const { data: s } = await supabase.auth.getSession()
      const r = await fetch('/api/app/mensaje', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token || ''}` },
        body: JSON.stringify({ paciente_id: pacienteId, texto: txt.trim(), ejercicio_id: ejercicioId, video: ruta }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'No se ha podido enviar.')
      setTxt(''); setVideo(null); setEstado(j.movil ? '✓ Enviado. Le ha llegado al móvil.' : '✓ Enviado. Lo verá al abrir su app.'); onEnviado()
    } catch (e: any) { setEstado(e.message || String(e)) }
  }
  return (
    <div style={{ padding: '4px 12px 14px', display: 'grid', gap: 6 }}>
      {mensajes.map(m => (
        <div key={m.id} style={{ justifySelf: m.de === 'cliente' ? 'start' : 'end', maxWidth: '88%', background: m.de === 'cliente' ? '#F0EAF6' : '#EBF4F5', borderRadius: 12, padding: '6px 10px', fontSize: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--grl)' }}>{m.de === 'cliente' ? nombre : (m.autor || 'Equipo')} · {cuando(m.creado)}</div>
          {m.texto}{m.video && <VideoPriv ruta={m.video}/>}
        </div>))}
      <textarea className="m-campo" rows={2} value={txt} onChange={e => setTxt(e.target.value)} placeholder="Contestar…" style={{ width: '100%' }}/>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <label className="m-pildora" style={{ cursor: 'pointer' }}>{video ? '🎥 Vídeo listo' : '🎥 Grabar vídeo'}
          <input type="file" accept="video/*" capture="environment" style={{ display: 'none' }} onChange={e => { setVideo(e.target.files?.[0] || null); e.target.value = '' }}/></label>
        {video && <button type="button" className="m-pildora" onClick={() => setVideo(null)}>Quitar</button>}
        <span style={{ flex: 1 }}/>
        <button type="button" className="m-boton" disabled={(!txt.trim() && !video) || /Subiendo|Enviando/.test(estado)} onClick={enviar} style={{ width: 'auto', padding: '8px 16px' }}>Enviar</button>
      </div>
      {estado && <div style={{ fontSize: 12.5, color: estado.startsWith('✓') ? 'var(--gd)' : estado.endsWith('…') ? 'var(--gr)' : 'var(--red)' }}>{estado}</div>}
    </div>
  )
}
