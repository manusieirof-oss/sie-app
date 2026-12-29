'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Escribir } from '@/components/EscribirCliente'

/**
 * ENTRENO A DISTANCIA (ficha · Sesiones; sql/app-104). Se activa aquí (lo cobra el centro, a
 * mano). Con él activado: sus sesiones A DISTANCIA con sus días (las ve en su app, Entreno ›
 * A distancia), lo último que ha hecho y la conversación por ejercicio, con vídeos en los
 * dos sentidos. Lo que escribe el cliente os llega también a Novedades.
 */
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
export default function DistanciaFicha({ pacienteId, nombre, sesiones, editable = true }: { pacienteId: string, nombre: string, sesiones: any[], editable?: boolean }) {
  const [activo, setActivo] = useState<boolean | null>(null)
  const [asig, setAsig] = useState<any[]>([])
  const [hechas, setHechas] = useState<any[]>([])
  const [sel, setSel] = useState('')
  const [dias, setDias] = useState<number[]>([])
  const [error, setError] = useState('')
  const cargar = () => {
    supabase.from('pacientes').select('a_distancia').eq('id', pacienteId).maybeSingle()
      .then(({ data, error }) => { if (error) { setActivo(null); setError('Falta el SQL app-104 para usar esto.') } else setActivo(!!(data as any)?.a_distancia) })
    supabase.from('app_distancia_sesiones').select('id,sesion_id,dias').eq('paciente_id', pacienteId).eq('activa', true).order('creado').then(({ data }) => setAsig(data || []))
    supabase.from('app_entrenos').select('fecha,nombre,app_entreno_ejercicios(hecho)').eq('paciente_id', pacienteId).eq('origen', 'distancia').order('fecha', { ascending: false }).limit(6)
      .then(({ data }) => setHechas(data || []))
  }
  useEffect(cargar, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (activo === null && !error) return null

  async function cambiar(v: boolean) {
    if (!v && !confirm(`¿Quitar el entreno a distancia a ${nombre}? Deja de verlo en su app (lo hecho se queda).`)) return
    const { error } = await supabase.from('pacientes').update({ a_distancia: v }).eq('id', pacienteId)
    if (error) { setError(error.message); return }
    setActivo(v)
  }
  const nombreSes = (id: string) => sesiones.find(s => s.id === id)?.nombre || 'Sesión'
  const anadir = async () => {
    if (!sel || !dias.length) return
    const { error } = await supabase.from('app_distancia_sesiones').insert({ paciente_id: pacienteId, sesion_id: sel, dias: [...dias].sort() })
    if (error) { setError(error.message); return }
    setSel(''); setDias([]); cargar()
  }
  const quitar = async (id: string) => { await supabase.from('app_distancia_sesiones').update({ activa: false }).eq('id', id); cargar() }
  // Los ejercicios de sus sesiones a distancia, para hablar de uno en concreto.
  const ejercicios: { id: string, nombre: string }[] = []
  for (const a of asig) for (const p of (sesiones.find(s => s.id === a.sesion_id)?.partes || [])) for (const e of (p?.ejercicios || []))
    if (e?.ejercicio_id && !ejercicios.some(x => x.id === e.ejercicio_id)) ejercicios.push({ id: e.ejercicio_id, nombre: e.nombre || 'Ejercicio' })

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="card-title" style={{ justifyContent: 'space-between' }}>
        <span className="ct-l">📱 Entreno a distancia (de pago)</span>
        {editable && activo !== null && <span style={{ display: 'flex', gap: 4 }}>
          <button type="button" className={`chip-sel ${activo ? 'on' : ''}`} onClick={() => !activo && cambiar(true)}>Sí</button>
          <button type="button" className={`chip-sel ${!activo ? 'on' : ''}`} onClick={() => activo && cambiar(false)}>No</button>
        </span>}
      </div>
      {!activo ? <div style={{ fontSize: 12.5, color: 'var(--gr)', lineHeight: 1.6 }}>
          Sin activar. Con «Sí», en su app (Entreno › A distancia) verá las sesiones que le pongas aquí, por días, y podrá escribiros o mandaros vídeos de cada ejercicio.
        </div> : <>
        <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 6 }}>Sus sesiones a distancia y qué días tocan:</div>
        {asig.map(a => (
          <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid var(--bd)', fontSize: 13 }}>
            <b style={{ fontWeight: 500 }}>{nombreSes(a.sesion_id)}</b>
            <span style={{ color: 'var(--gr)' }}>{(a.dias || []).map((d: number) => DIAS[d - 1]).join(' ')}</span>
            <span style={{ flex: 1 }}/>
            {editable && <button className="btn btn-sm" onClick={() => quitar(a.id)}>Quitar</button>}
          </div>))}
        {!asig.length && <div style={{ fontSize: 12.5, color: 'var(--grl)', padding: '4px 0' }}>Aún no tiene ninguna.</div>}
        {editable && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
          <select className="input" value={sel} onChange={e => setSel(e.target.value)} style={{ maxWidth: 260 }}>
            <option value="">Elige una de sus sesiones…</option>
            {sesiones.filter(s => !s.finalizada_en).map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
          {DIAS.map((d, i) => <button key={d} type="button" className={'chip-sel' + (dias.includes(i + 1) ? ' on' : '')} onClick={() => setDias(dias.includes(i + 1) ? dias.filter(x => x !== i + 1) : [...dias, i + 1])}>{d}</button>)}
          <button className="btn btn-p btn-sm" disabled={!sel || !dias.length} onClick={anadir}>Poner a distancia</button>
        </div>}
        {hechas.length > 0 && <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--gr)' }}>
          Hecho: {hechas.map((h, i) => <span key={i} style={{ marginRight: 10 }}>{h.fecha.slice(8, 10)}/{h.fecha.slice(5, 7)} {h.nombre} ({(h.app_entreno_ejercicios || []).filter((x: any) => x.hecho).length}/{(h.app_entreno_ejercicios || []).length})</span>)}
        </div>}
        <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 12 }}>Conversación</div>
        <Escribir pacienteId={pacienteId} nombre={nombre} ejercicios={ejercicios}/>
      </>}
      {error && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 6 }}>{error}</div>}
    </div>
  )
}
