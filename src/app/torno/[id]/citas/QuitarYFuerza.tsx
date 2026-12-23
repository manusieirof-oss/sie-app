'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { hoyISO } from '@/lib/fechas'
import { registrarSesion } from '@/lib/sesiones'
import { colocarFuerza, leerTabla, ROMANO, type TablaFuerza } from '@/lib/fuerzaMes'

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

/** LA FUERZA DEL MES: qué sesión es la Fuerza I, II y III, y colocarlas en sus citas. */
export function ModalFuerza({ pid, onCerrar, onHecho }: { pid: string, onCerrar: () => void, onHecho: () => void }) {
  const [ses, setSes] = useState<any[] | null>(null)
  const [tabla, setTabla] = useState<TablaFuerza | null>(null)
  const [dias, setDias] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [falta, setFalta] = useState(false)
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    supabase.from('sesiones').select('id,nombre,fuerza_n,finalizada_en,created_at').eq('paciente_id', pid).is('finalizada_en', null).order('created_at')
      .then(({ data, error }) => { if (error) { setFalta(true); setSes([]) } else setSes((data || []) as any[]) })
    leerTabla().then(setTabla)
    const d = new Date()
    supabase.from('bonos').select('dias_semana,mes,anio').eq('paciente_id', pid).order('anio', { ascending: false }).order('mes', { ascending: false })
      .then(({ data }) => { const b = ((data || []) as any[]).find(x => x.dias_semana && (x.anio < d.getFullYear() || (x.anio === d.getFullYear() && x.mes <= d.getMonth() + 1))); setDias(b ? b.dias_semana : null) })
  }, [pid])

  async function marcar(id: string, n: number | null) {
    // Cada fuerza en una sola sesión: la que la tenía se queda sin ella.
    if (n) {
      const otras = (ses || []).filter(s => s.fuerza_n === n && s.id !== id).map(s => s.id)
      if (otras.length) await supabase.from('sesiones').update({ fuerza_n: null }).in('id', otras)
    }
    const { error } = await supabase.from('sesiones').update({ fuerza_n: n }).eq('id', id)
    if (error) { setMsg(error.message); return }
    setSes(l => (l || []).map(s => s.id === id ? { ...s, fuerza_n: n } : n && s.fuerza_n === n ? { ...s, fuerza_n: null } : s))
  }
  async function colocar() {
    setGuardando(true); setMsg('')
    const r = await colocarFuerza(pid)
    setGuardando(false)
    if (!r.ok) { setMsg(r.error); return }
    setMsg(`Hecho: ${r.puestas} cita${r.puestas === 1 ? '' : 's'} de fuerza; ${r.cambiadas} cita${r.cambiadas === 1 ? '' : 's'} cambiada${r.cambiadas === 1 ? '' : 's'}.${r.aviso ? ' ' + r.aviso : ''}`)
    onHecho()
  }

  const pos = dias && tabla ? tabla[String(dias)] || [] : []
  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ width: 480 }}>
        <div className="modal-title"><span>Fuerza del mes</span><button className="modal-close" onClick={onCerrar}>✕</button></div>
        {falta ? <p style={{ fontSize: 13 }}>Falta ejecutar el SQL del paso 94.</p> : (<>
          <p style={{ fontSize: 13, lineHeight: 1.5, margin: '0 0 10px' }}>
            {dias == null ? 'No tiene bono con días a la semana.'
              : pos.length ? <>Su bono: <b>{dias} día{dias === 1 ? '' : 's'} a la semana</b> → {pos.map((p, k) => `Fuerza ${ROMANO[k + 1]} en la ${p}.ª cita`).join(', ')} de cada mes.</>
              : <>Su bono: <b>{dias} días a la semana</b>. En la tabla (Ajustes › Recuperaciones) aún no hay citas de fuerza para {dias} días.</>}
            {' '}Van con estrella: si falta, pasa a la siguiente clase, pero nunca al mes siguiente.
          </p>
          <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 6 }}>¿Qué sesión es cada fuerza?</div>
          {ses === null ? <div className="muted">Cargando…</div> : ses.map(s => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--bd)' }}>
              <span style={{ flex: 1, fontSize: 13 }}>{s.nombre}</span>
              {[null, 1, 2, 3].map(n => (
                <button key={String(n)} type="button" className={`btn btn-sm ${s.fuerza_n === n || (!s.fuerza_n && n === null) ? 'btn-p' : 'btn-s'}`}
                  onClick={() => marcar(s.id, n)} style={{ minWidth: 34 }}>{n ? ROMANO[n] : '—'}</button>
              ))}
            </div>
          ))}
          {msg && <p style={{ fontSize: 13, marginTop: 10 }}>{msg}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button className="btn btn-s" onClick={onCerrar}>Cerrar</button>
            <button className="btn btn-p" disabled={guardando || !(ses || []).some(s => s.fuerza_n)} onClick={colocar}>{guardando ? 'Colocando…' : 'Colocar desde hoy'}</button>
          </div>
        </>)}
      </div>
    </div>
  )
}
