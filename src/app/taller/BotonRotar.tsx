'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { rotarVariantes } from '@/lib/rotarVariantes'
import { clave } from '@/lib/ajustesCita'

/**
 * VARIAR EJERCICIOS DESDE EL TALLER (Manu, 23 dic): se abre una hoja para elegir
 *  · cuántas variantes (2, 3, 4 o no): cada vez que vuelve la sesión, la siguiente;
 *  · qué ejercicios varían: todos, un número por parte (cada vez otros) o solo los que elijas.
 * Se guarda en SU SESIÓN (`sesiones.rotar`). Si aún no se ha apuntado nada de hoy, se aplica
 * ya en esta clase; si ya se apuntó, desde la próxima vez.
 */
type Rotar = { n: number, modo?: 'todos' | 'cantidad' | 'elegidos', cantidad?: Record<number, number>, elegidos?: string[] }
export default function BotonRotar({ sesionId, pacienteId, citaId, apuntado, onRecargar }: {
  sesionId: string, pacienteId: string, citaId?: string | null, apuntado: boolean, onRecargar: () => void
}) {
  const [ses, setSes] = useState<any>(undefined)
  const [abierto, setAbierto] = useState(false)
  const [r, setR] = useState<Rotar>({ n: 0 })
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => {
    let vivo = true
    supabase.from('sesiones').select('*').eq('id', sesionId).maybeSingle()
      .then(({ data }) => { if (!vivo) return; setSes(data || null); setR({ n: Number((data as any)?.rotar?.n) || 0, ...((data as any)?.rotar || {}) }) })
    return () => { vivo = false }
  }, [sesionId])
  if (ses === undefined) return null
  const n = Number(ses?.rotar?.n) || 0

  async function guardar() {
    if (ocupado) return
    setOcupado(true)
    try {
      const nuevo = r.n >= 2 ? { ...r, modo: r.modo || 'todos' } : null
      const { error } = await supabase.from('sesiones').update({ rotar: nuevo }).eq('id', sesionId)
      if (error) { alert('No se ha podido guardar: ' + error.message); return }
      const s2 = { ...ses, rotar: nuevo }; setSes(s2); setAbierto(false)
      if (!citaId || apuntado) {
        if (citaId && apuntado) alert(nuevo ? 'Guardado: varía desde la próxima vez (hoy ya hay cosas apuntadas).' : 'Guardado: deja de variar desde la próxima vez.')
        return
      }
      // HOY: se quitan las variantes rotadas que hubiera y se vuelve a calcular.
      const { data: cita } = await supabase.from('citas').select('ajustes').eq('id', citaId).maybeSingle()
      const aj: any = { v: 1, ejercicios: {}, ...((cita as any)?.ajustes || {}) }
      const ejs: any = { ...(aj.ejercicios || {}) }
      Object.keys(ejs).forEach(k => {
        if (ejs[k]?.sustituto?.rotada) {
          const { sustituto, ...resto } = ejs[k]
          if (Object.keys(resto).filter(x => x !== 'nombre').length) ejs[k] = resto; else delete ejs[k]
        }
      })
      aj.ejercicios = ejs
      delete aj.rotado
      if (nuevo) {
        const res: any = await rotarVariantes(s2, pacienteId, citaId, aj)
        if (res?.rotado === 0) alert('Activado. Hoy le toca la versión original; la próxima vez que vuelva esta sesión, la siguiente variante.')
      } else { aj.rotado = 0; await supabase.from('citas').update({ ajustes: aj }).eq('id', citaId) }
      onRecargar()
    } finally { setOcupado(false) }
  }

  const partes: any[] = ses?.partes || []
  const op = (on: boolean): React.CSSProperties => ({ padding: '6px 12px', borderRadius: 99, border: `1.5px solid ${on ? 'var(--gd)' : 'var(--bd)'}`, background: on ? 'var(--gd)' : '#fff', color: on ? '#fff' : 'var(--n)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' })
  return (<>
    <button type="button" onClick={() => setAbierto(true)} disabled={ocupado}
      title={n ? `Varía entre ${n} variantes (${ses?.rotar?.modo === 'cantidad' ? 'unos cuantos por parte' : ses?.rotar?.modo === 'elegidos' ? 'solo los elegidos' : 'todos'}). Toca para cambiar` : 'Variar ejercicios cada vez que vuelve esta sesión'}
      style={{ position: 'relative', width: 36, height: 36, borderRadius: '50%', border: 0, flexShrink: 0, cursor: 'pointer', alignSelf: 'center',
        display: 'grid', placeItems: 'center', background: n ? 'var(--gd)' : '#E8E7E1', color: n ? '#fff' : 'var(--gr)', opacity: ocupado ? .5 : 1 }}>
      <Ic name="sie_rotar" size={16}/>
      {!!n && <b style={{ position: 'absolute', right: -2, top: -2, fontSize: 10, background: '#fff', color: 'var(--gd)', borderRadius: 99, padding: '0 4px', border: '1px solid var(--gd)' }}>{n}</b>}
    </button>
    {abierto && <div className="modal-bg" style={{ zIndex: 170 }} onClick={e => { if (e.target === e.currentTarget) setAbierto(false) }}>
      <div className="modal" style={{ width: 'min(560px, 96vw)', maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="modal-title">Variar ejercicios</div>
        <p style={{ fontSize: 12.5, color: 'var(--gr)', margin: '0 0 12px' }}>Cada vez que vuelve esta sesión, el taller cambia ejercicios por una variante parecida (misma familia, misma intensidad y sin lo que no debe hacer). La sesión no se toca: va en la cita del día.</p>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>¿Entre cuántas variantes?</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {[[0, 'No variar'], [2, '2'], [3, '3'], [4, '4']].map(([v, t]) => <button key={v} type="button" style={op(r.n === v)} onClick={() => setR(x => ({ ...x, n: v as number }))}>{t}</button>)}
        </div>
        {r.n >= 2 && <>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>¿Qué ejercicios?</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {[['todos', 'Todos'], ['cantidad', 'Un número por parte'], ['elegidos', 'Solo los que elija']].map(([v, t]) => <button key={v} type="button" style={op((r.modo || 'todos') === v)} onClick={() => setR(x => ({ ...x, modo: v as any }))}>{t}</button>)}
          </div>
          {r.modo === 'cantidad' && <div style={{ display: 'grid', gap: 6 }}>
            <p style={{ fontSize: 12, color: 'var(--gr)', margin: 0 }}>Cuántos cambian cada vez en cada parte; van por turnos, así cada vez varían otros.</p>
            {partes.map((p: any, pi: number) => { const m = (p.ejercicios || []).length, v = Number(r.cantidad?.[pi]) || 0
              return <div key={pi} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', borderRadius: 10, padding: '6px 10px', boxShadow: '0 1px 4px rgba(0,0,0,.06)' }}>
                <span style={{ flex: 1, fontSize: 13 }}>{p.nombre || `Parte ${pi + 1}`} <small style={{ color: 'var(--grl)' }}>({m} ejercicios)</small></span>
                <button type="button" style={op(false)} onClick={() => setR(x => ({ ...x, cantidad: { ...(x.cantidad || {}), [pi]: Math.max(0, v - 1) } }))}>−</button>
                <b style={{ minWidth: 18, textAlign: 'center' }}>{v}</b>
                <button type="button" style={op(false)} onClick={() => setR(x => ({ ...x, cantidad: { ...(x.cantidad || {}), [pi]: Math.min(m, v + 1) } }))}>+</button>
              </div> })}
          </div>}
          {r.modo === 'elegidos' && <div style={{ display: 'grid', gap: 8 }}>
            <p style={{ fontSize: 12, color: 'var(--gr)', margin: 0 }}>Solo estos cambian, siempre, por una variante parecida cada vez.</p>
            {partes.map((p: any, pi: number) => <div key={pi}><div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--grl)', marginBottom: 3 }}>{p.nombre || `Parte ${pi + 1}`}</div>
              {(p.ejercicios || []).map((e: any, ei: number) => { const k = clave(pi, ei), on = (r.elegidos || []).includes(k)
                return <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 2px', fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={on} onChange={() => setR(x => ({ ...x, elegidos: on ? (x.elegidos || []).filter(y => y !== k) : [...(x.elegidos || []), k] }))}/>{e.nombre || '—'}</label> })}</div>)}
          </div>}
        </>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn btn-t" onClick={() => setAbierto(false)}>Cancelar</button>
          <button className="btn btn-p" disabled={ocupado} onClick={guardar}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>}
  </>)
}
