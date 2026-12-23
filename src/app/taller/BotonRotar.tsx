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
export type Rotar = { n: number, modo?: 'todos' | 'cantidad' | 'elegidos', cantidad?: Record<number, number>, elegidos?: string[] }
/* EL MISMO BOTÓN EN EL EDITOR DE LA SESIÓN (Manu, 23 dic): con `local` no lee ni guarda nada:
   trabaja sobre lo que hay en el editor y lo devuelve; se guarda con la sesión. */
export default function BotonRotar({ sesionId, pacienteId, citaId, apuntado = false, apuntados = [], onRecargar, local }: {
  sesionId?: string, pacienteId?: string, citaId?: string | null, apuntado?: boolean, apuntados?: string[], onRecargar?: () => void
  local?: { valor: Rotar | null, partes: any[], onCambio: (r: Rotar | null) => void }
}) {
  const [ses, setSes] = useState<any>(undefined)
  const [abierto, setAbierto] = useState(false)
  const [r, setR] = useState<Rotar>({ n: 0 })
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => {
    if (local) { setSes({ partes: local.partes, rotar: local.valor }); setR({ modo: 'cantidad', ...(local.valor || {}), n: Number(local.valor?.n) || 4 }); return }
    if (!sesionId) return
    let vivo = true
    supabase.from('sesiones').select('*').eq('id', sesionId).maybeSingle()
      .then(({ data }) => { if (!vivo) return; setSes(data || null); setR({ modo: 'cantidad', ...((data as any)?.rotar || {}), n: Number((data as any)?.rotar?.n) || 4 }) })
    return () => { vivo = false }
  }, [sesionId, local?.valor, local?.partes]) // eslint-disable-line react-hooks/exhaustive-deps
  if (ses === undefined) return null
  const n = Number(ses?.rotar?.n) || 0

  /** «Cambiar ahora» aplica ya en esta clase (sin tocar lo que ya tenga algo apuntado);
      «Guardar para la próxima vez» solo deja puesta la sesión. */
  const guardar = (ahora: boolean) => guardarCon(r, ahora)
  async function guardarCon(r: Rotar, ahora: boolean) {
    if (ocupado) return
    setOcupado(true)
    try {
      const nuevo = r.n >= 2 ? { ...r, modo: r.modo || 'cantidad' } : null
      if (local) { local.onCambio(nuevo); setSes({ ...ses, rotar: nuevo }); setAbierto(false); return }
      const { error } = await supabase.from('sesiones').update({ rotar: nuevo }).eq('id', sesionId)
      if (error) { alert('No se ha podido guardar: ' + error.message); return }
      const s2 = { ...ses, rotar: nuevo }; setSes(s2); setAbierto(false)
      if (!citaId || !ahora) return
      // HOY: se quitan las variantes rotadas que hubiera y se vuelve a calcular.
      const { data: cita } = await supabase.from('citas').select('ajustes').eq('id', citaId).maybeSingle()
      const aj: any = { v: 1, ejercicios: {}, ...((cita as any)?.ajustes || {}) }
      const ejs: any = { ...(aj.ejercicios || {}) }
      Object.keys(ejs).forEach(k => {
        if (ejs[k]?.sustituto?.rotada && !apuntados.includes(k)) {
          const { sustituto, ...resto } = ejs[k]
          if (Object.keys(resto).filter(x => x !== 'nombre').length) ejs[k] = resto; else delete ejs[k]
        }
      })
      aj.ejercicios = ejs
      delete aj.rotado
      if (nuevo) {
        const res: any = await rotarVariantes(s2, pacienteId!, citaId, aj, { forzar: true, noTocar: apuntados })
        const cambiados = Object.values(res?.ejercicios || {}).filter((x: any) => x?.sustituto?.rotada).length
        if (!cambiados) alert('No he encontrado ejercicios parecidos para cambiar (misma intensidad y sin lo que no debe hacer). Prueba con otros o con más por parte.')
        else if (apuntado) alert(`Cambiados ${cambiados}. Los que ya tenían algo apuntado hoy se quedan como estaban.`)
      } else { aj.rotado = 0; await supabase.from('citas').update({ ajustes: aj }).eq('id', citaId) }
      onRecargar?.()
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
        <p style={{ fontSize: 12.5, color: 'var(--gr)', margin: '0 0 12px' }}>Cambia ejercicios por otros parecidos (de su familia o, si no tiene, los más parecidos de la biblioteca; misma intensidad y sin lo que no debe hacer). Cada vez que vuelve la sesión, otros distintos; cada cuatro veces, el original. Se guarda en la sesión: vale para todas las veces que vuelva. «Cambiar ahora» cambia además los de hoy.</p>
        {/* PRIMERO CUÁNTOS DE CADA PARTE (23 dic): p. ej. 1 del calentamiento, 2 de la principal y 3 de los estiramientos. */}
        <>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>¿Qué ejercicios cambian?</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {[['cantidad', 'Cuántos de cada parte'], ['elegidos', 'Solo los que elija'], ['todos', 'Todos']].map(([v, t]) => <button key={v} type="button" style={op((r.modo || 'cantidad') === v)} onClick={() => setR(x => ({ ...x, modo: v as any }))}>{t}</button>)}
          </div>
          {(r.modo || 'cantidad') === 'cantidad' && <div style={{ display: 'grid', gap: 6 }}>
            <p style={{ fontSize: 12, color: 'var(--gr)', margin: 0 }}>Cuántos cambian cada vez en cada parte; van por turnos, así cada vez varían otros.</p>
            {partes.map((p: any, pi: number) => { const m = (p.ejercicios || []).length, v = Number(r.cantidad?.[pi]) || 0
              if (!m) return null
              return <div key={pi} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', borderRadius: 10, padding: '6px 10px', boxShadow: '0 1px 4px rgba(0,0,0,.06)' }}>
                <span style={{ flex: 1, fontSize: 13 }}><b>{p.nombre || `Parte ${pi + 1}`}</b> <small style={{ color: 'var(--grl)' }}>({m} ejercicios)</small>
                  <small style={{ display: 'block', color: 'var(--gr)', fontSize: 11 }}>{(p.ejercicios || []).map((e: any) => e.nombre).filter(Boolean).join(' · ')}</small></span>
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
        </>
        <div style={{ marginTop: 14 }}/>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}>
          {n > 0 && <button className="btn btn-t" style={{ marginRight: 'auto', color: '#B03A2E' }} disabled={ocupado} onClick={() => guardarCon({ ...r, n: 0 }, !!citaId && !local)}>Dejar de variar</button>}
          <button className="btn btn-t" onClick={() => setAbierto(false)}>Cancelar</button>
          <button className={citaId ? 'btn btn-s' : 'btn btn-p'} disabled={ocupado} onClick={() => guardar(false)}>{local ? 'Listo' : 'Guardar para la próxima vez'}</button>
          {citaId && <button className="btn btn-p" disabled={ocupado} onClick={() => guardar(true)}>{ocupado ? 'Cambiando…' : r.n >= 2 ? 'Cambiar ahora' : 'Quitar ahora'}</button>}
        </div>
      </div>
    </div>}
  </>)
}
