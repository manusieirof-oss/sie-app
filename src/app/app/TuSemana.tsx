'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Ico from './Ico'

/**
 * TU SEMANA (sql/app-45): cuántos días lleva frente a su meta, los 7 días (🏢 centro,
 * 🏠 casa), la racha de semanas cumpliéndola y su mejor racha. La meta la elige él (1-7).
 */
const LETRA = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
export default function TuSemana() {
  const [s, setS] = useState<any>(undefined)
  const [cambiando, setCambiando] = useState(false)
  const cargar = () => supabase.rpc('app_mi_semana').then(({ data, error }) => setS(error ? null : data))
  useEffect(() => { cargar() }, [])
  if (!s) return null
  async function poner(d: number) { setS((x: any) => ({ ...x, meta: d })); setCambiando(false); await supabase.rpc('app_poner_meta', { d }); cargar() }
  const lunes = new Date(s.lunes + 'T12:00:00'), hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(lunes); d.setDate(d.getDate() + i); return d })
  const de = (d: Date) => (s.dias || []).filter((x: any) => x.fecha === iso(d)).map((x: any) => x.donde)
  const meta = s.meta as number | null, n = s.esta || 0
  const elegir = <div className="capp-meta">{[1, 2, 3, 4, 5, 6, 7].map(d => <button key={d} type="button" className={meta === d ? 'on' : ''} onClick={() => poner(d)}>{d}</button>)}</div>
  if (!meta) return (
    <section className="capp-semana">
      <h3>Ponte una meta</h3>
      <small>¿Cuántos días a la semana quieres entrenar? Cuentan las clases en el centro y lo que hagas en casa.</small>
      {elegir}
    </section>
  )
  const falta = Math.max(0, meta - n)
  return (
    <section className="capp-semana">
      <h3>{n} de {meta} {meta === 1 ? 'día' : 'días'} esta semana</h3>
      <small>{falta ? `Te ${falta === 1 ? 'queda 1 día' : `quedan ${falta} días`} para cumplir tu meta` : '✅ ¡Meta de la semana cumplida!'}</small>
      <div className="dias">{dias.map((d, i) => {
        const w = de(d), c = w.includes('centro'), k = w.includes('casa')
        return <div key={i} className="d"><i className={`${c ? 'c' : k ? 'k' : ''}${iso(d) === iso(hoy) ? ' h' : ''}`}>{c ? '🏢' : k ? '🏠' : '·'}</i>{LETRA[i]}</div>
      })}</div>
      <div className="barra"><b style={{ width: `${Math.min(100, Math.round(n / meta * 100))}%` }}/></div>
      {s.racha > 0 && <div className="fuego"><span><Ico n="i_racha"/></span>{s.racha} {s.racha === 1 ? 'semana' : 'semanas'} seguidas cumpliendo tu meta</div>}
      <div className="pie">
        <small>{s.mejor > 1 ? `Tu mejor racha: ${s.mejor} semanas.` : ''}</small>
        <button type="button" onClick={() => setCambiando(c => !c)}>{cambiando ? 'Cerrar' : 'Cambiar meta'}</button>
      </div>
      {cambiando && elegir}
    </section>
  )
}
