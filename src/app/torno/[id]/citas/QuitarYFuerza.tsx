'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { hoyISO } from '@/lib/fechas'
import { registrarSesion } from '@/lib/sesiones'
import { colocarFuerza, hayPrograma } from '@/lib/fuerzaMes'

const fechaTxt = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const PALABRA = 'QUITAR'

/**
 * QUITAR SESIONES DESDE UNA FECHA (Manu, 23 dic). Las citas se quedan en la agenda, vacías.
 * Dos pasos: primero la fecha y lo que se va a quitar; después escribir QUITAR.
 * Sin confirm() del navegador: si el navegador los bloquea, el botón «no hacía nada».
 */
export function ModalQuitar({ pid, hayPlan, onCerrar, onHecho }: { pid: string, hayPlan: boolean, onCerrar: () => void, onHecho: () => void }) {
  const [desde, setDesde] = useState(hoyISO())
  const [citas, setCitas] = useState<{ id: string, fecha: string }[] | null>(null)
  const [paso, setPaso] = useState<1 | 2>(1)
  const [txt, setTxt] = useState('')
  const [plan, setPlan] = useState(true)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    setCitas(null)
    supabase.from('citas').select('id,fecha').eq('paciente_id', pid).eq('estado', 'programada').gte('fecha', desde)
      .not('sesion_id', 'is', null).order('fecha').then(({ data }) => setCitas((data || []) as any))
  }, [pid, desde])

  async function quitar() {
    if (!citas?.length) return
    setGuardando(true); setError('')
    const { error: e } = await supabase.from('citas').update({ sesion_id: null, ajustes: null })
      .eq('paciente_id', pid).eq('estado', 'programada').gte('fecha', desde).not('sesion_id', 'is', null)
    if (e) { setGuardando(false); setError(e.message); return }
    if (plan && hayPlan) await supabase.from('reparto_paciente').delete().eq('paciente_id', pid)
    await registrarSesion(pid, `Sesiones quitadas de ${citas.length} cita${citas.length === 1 ? '' : 's'} desde el ${fechaTxt(desde)}`, 'Desde Programar')
    setGuardando(false); onHecho()
  }

  const n = citas?.length || 0
  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ width: 440 }}>
        <div className="modal-title"><span>Quitar sesiones</span><button className="modal-close" onClick={onCerrar}>✕</button></div>
        {paso === 1 ? (<>
          <div className="field"><label>Desde el día</label>
            <input className="input" type="date" value={desde} onChange={e => setDesde(e.target.value || hoyISO())}/></div>
          <p style={{ fontSize: 13, lineHeight: 1.5 }}>
            {citas === null ? 'Contando…' : n === 0 ? 'Desde ese día no tiene citas con sesión.'
              : <>Se quitará la sesión de <b>{n} cita{n === 1 ? '' : 's'}</b> (del {fechaTxt(citas![0].fecha)} al {fechaTxt(citas![n - 1].fecha)}). Las citas siguen en la agenda, sin sesión. Lo ya hecho no se toca.</>}
          </p>
          {hayPlan && <label style={{ display: 'flex', gap: 8, fontSize: 13, alignItems: 'flex-start' }}>
            <input type="checkbox" checked={plan} onChange={e => setPlan(e.target.checked)}/>
            <span>Quitar también su plan. Si no, las citas nuevas seguirán cogiendo sesión solas.</span></label>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button className="btn btn-s" onClick={onCerrar}>Cancelar</button>
            <button className="btn btn-d" disabled={!n} onClick={() => setPaso(2)}>Continuar</button>
          </div>
        </>) : (<>
          <p style={{ fontSize: 13, lineHeight: 1.5 }}>¿Seguro? Vas a quitar la sesión de <b>{n} cita{n === 1 ? '' : 's'}</b> desde el {fechaTxt(desde)}. No se puede deshacer.</p>
          <div className="field"><label>Escribe <b>{PALABRA}</b> para confirmar</label>
            <input className="input" value={txt} autoFocus onChange={e => setTxt(e.target.value)}/></div>
          {error && <p style={{ color: 'var(--r, #B33)', fontSize: 12 }}>No se ha podido: {error}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button className="btn btn-s" onClick={() => { setPaso(1); setTxt('') }}>Atrás</button>
            <button className="btn btn-d" disabled={txt.trim().toUpperCase() !== PALABRA || guardando} onClick={quitar}>{guardando ? 'Quitando…' : 'Quitar sesiones'}</button>
          </div>
        </>)}
      </div>
    </div>
  )
}

/** LAS PROGRAMADAS DEL MES: las sesiones con programación (editor › calendario), colocadas en sus citas. */
export function ModalFuerza({ pid, onCerrar, onHecho }: { pid: string, onCerrar: () => void, onHecho: () => void }) {
  const [ses, setSes] = useState<any[] | null>(null)
  const [dias, setDias] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [falta, setFalta] = useState(false)
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    supabase.from('sesiones').select('id,nombre,programa,finalizada_en,created_at').eq('paciente_id', pid).is('finalizada_en', null).order('created_at')
      .then(({ data, error }) => { if (error) { setFalta(true); setSes([]) } else setSes(((data || []) as any[]).filter(s => hayPrograma(s.programa))) })
    const d = new Date()
    supabase.from('bonos').select('dias_semana,mes,anio').eq('paciente_id', pid).order('anio', { ascending: false }).order('mes', { ascending: false })
      .then(({ data }) => { const b = ((data || []) as any[]).find(x => x.dias_semana && (x.anio < d.getFullYear() || (x.anio === d.getFullYear() && x.mes <= d.getMonth() + 1))); setDias(b ? b.dias_semana : null) })
  }, [pid])

  async function colocar() {
    setGuardando(true); setMsg('')
    const r = await colocarFuerza(pid)
    setGuardando(false)
    if (!r.ok) { setMsg(r.error); return }
    setMsg(`Hecho: ${r.puestas} cita${r.puestas === 1 ? '' : 's'} programada${r.puestas === 1 ? '' : 's'}; ${r.cambiadas} cita${r.cambiadas === 1 ? '' : 's'} cambiada${r.cambiadas === 1 ? '' : 's'}.${r.aviso ? ' ' + r.aviso : ''}`)
    onHecho()
  }

  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ width: 480 }}>
        <div className="modal-title"><span>Sesiones programadas del mes</span><button className="modal-close" onClick={onCerrar}>✕</button></div>
        {falta ? <p style={{ fontSize: 13 }}>Falta ejecutar el SQL del paso 95.</p> : (<>
          <p style={{ fontSize: 13, lineHeight: 1.5, margin: '0 0 10px' }}>
            {dias == null ? 'No tiene bono con días a la semana.' : <>Su bono: <b>{dias} día{dias === 1 ? '' : 's'} a la semana</b>.</>}
            {' '}Cada sesión va en su cita del mes, con estrella: si falta, pasa a la siguiente clase, pero nunca al mes siguiente. Las demás corren detrás.
          </p>
          {ses === null ? <div className="muted">Cargando…</div> : ses.length === 0
            ? <p style={{ fontSize: 13, color: 'var(--gr)' }}>Ninguna de sus sesiones tiene programación. Se pone en el editor de la sesión, con el botón del calendario.</p>
            : ses.map(s => {
              const pos = dias ? ((s.programa || {})[String(dias)] || []) as number[] : []
              return (
                <div key={s.id} style={{ display: 'flex', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--bd)', fontSize: 13 }}>
                  <span style={{ flex: 1 }}>{s.nombre}</span>
                  <span style={{ color: pos.length ? 'var(--gd)' : 'var(--grl)' }}>{pos.length ? `cita ${pos.join(', ')} del mes` : `nada para ${dias ?? '?'} días`}</span>
                </div>
              )
            })}
          {msg && <p style={{ fontSize: 13, marginTop: 10 }}>{msg}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button className="btn btn-s" onClick={onCerrar}>Cerrar</button>
            <button className="btn btn-p" disabled={guardando || !(ses || []).length} onClick={colocar}>{guardando ? 'Colocando…' : 'Colocar desde hoy'}</button>
          </div>
        </>)}
      </div>
    </div>
  )
}
