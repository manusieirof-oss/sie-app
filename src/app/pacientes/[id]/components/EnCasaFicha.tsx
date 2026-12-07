'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/**
 * EN CASA (ficha · Sesiones; sql/app-21). Lo que el cliente ha dicho de su casa (material,
 * tiempo, veces a la semana), las sesiones cortas que tiene PARA CASA con sus días, y lo
 * último que ha hecho en casa desde la app. Añadir: una de sus sesiones y los días.
 */
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
export default function EnCasaFicha({ pacienteId, sesiones, editable = true }: { pacienteId: string, sesiones: any[], editable?: boolean }) {
  const [prefs, setPrefs] = useState<any>(null)
  const [asig, setAsig] = useState<any[] | null>(null)
  const [hechas, setHechas] = useState<any[]>([])
  const [sel, setSel] = useState('')
  const [dias, setDias] = useState<number[]>([])
  const [error, setError] = useState('')
  const cargar = () => {
    supabase.from('app_casa_prefs').select('*').eq('paciente_id', pacienteId).maybeSingle().then(({ data }) => setPrefs(data))
    supabase.from('app_casa_sesiones').select('id,sesion_id,dias').eq('paciente_id', pacienteId).eq('activa', true).order('creado')
      .then(({ data, error }) => { if (error) { setAsig([]); setError('Falta el SQL app-21 para usar esto.') } else setAsig(data || []) })
    supabase.from('app_entrenos').select('fecha,nombre,app_entreno_ejercicios(hecho)').eq('paciente_id', pacienteId).eq('origen', 'casa').order('fecha', { ascending: false }).limit(5)
      .then(({ data }) => setHechas(data || []))
  }
  useEffect(cargar, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (asig === null) return null
  const nombre = (id: string) => sesiones.find(s => s.id === id)?.nombre || 'Sesión'
  const anadir = async () => {
    if (!sel || !dias.length) return
    const { error } = await supabase.from('app_casa_sesiones').insert({ paciente_id: pacienteId, sesion_id: sel, dias: [...dias].sort() })
    if (error) { setError(error.message); return }
    setSel(''); setDias([]); cargar()
  }
  const quitar = async (id: string) => { await supabase.from('app_casa_sesiones').update({ activa: false }).eq('id', id); cargar() }
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="card-title"><span className="ct-l">🏠 En casa (app)</span></div>
      <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 8, lineHeight: 1.6 }}>
        {prefs ? <>Material: <b>{(prefs.material || []).join(', ') || '—'}</b> · Tiempo: <b>{prefs.minutos ? `${prefs.minutos} min` : '—'}</b> · Veces por semana: <b>{prefs.veces || '—'}</b></>
          : 'Aún no ha dicho qué material tiene en casa ni cuánto tiempo (lo marca en su app).'}
      </div>
      {asig.map(a => (
        <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid var(--bd)', fontSize: 13 }}>
          <b style={{ fontWeight: 500 }}>{nombre(a.sesion_id)}</b>
          <span style={{ color: 'var(--gr)' }}>{(a.dias || []).map((d: number) => DIAS[d - 1]).join(' ')}</span>
          <span style={{ flex: 1 }}/>
          {editable && <button className="btn btn-sm" onClick={() => quitar(a.id)}>Quitar</button>}
        </div>
      ))}
      {editable && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
        <select className="input" value={sel} onChange={e => setSel(e.target.value)} style={{ maxWidth: 260 }}>
          <option value="">Elige una de sus sesiones…</option>
          {sesiones.filter(s => !s.finalizada_en).map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
        {DIAS.map((d, i) => <button key={d} type="button" className={'chip-sel' + (dias.includes(i + 1) ? ' on' : '')} onClick={() => setDias(dias.includes(i + 1) ? dias.filter(x => x !== i + 1) : [...dias, i + 1])}>{d}</button>)}
        <button className="btn btn-p btn-sm" disabled={!sel || !dias.length} onClick={anadir}>Poner para casa</button>
      </div>}
      {hechas.length > 0 && <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--gr)' }}>
        Hecho en casa: {hechas.map((h, i) => <span key={i} style={{ marginRight: 10 }}>{h.fecha.slice(8, 10)}/{h.fecha.slice(5, 7)} {h.nombre} ({(h.app_entreno_ejercicios || []).filter((x: any) => x.hecho).length}/{(h.app_entreno_ejercicios || []).length})</span>)}
      </div>}
      {error && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 6 }}>{error}</div>}
    </div>
  )
}
