'use client'
import { useEffect, useState } from 'react'
import { cargarSistemas, sistemasDePaciente, asignarSistema, quitarSistema, faseEn, enEvaluacion, PROGRESIONES, type Sistema, type Asignacion } from '@/lib/sistemas'
import { hoyISO } from '@/lib/fechas'
import { supabase } from '@/lib/supabase'
import ReglasFase from '@/app/entrenamiento/components/ReglasFase'
import { guardarReglasSuyas, sinReglas, copiarReglas, type ReglasFase as Reglas } from '@/lib/reglasFase'

// ---------------------------------------------------------------------------
// EL CICLO, DENTRO DE LA MESA. Antes «Ponerle un ciclo» llevaba a su ficha › Planificación ›
// Sistemas, no se sabía si se había guardado y no había vuelta. Ahora se elige aquí, de la
// biblioteca (como banners, con sus etapas), se pone con la fecha que pida y la nebulosa se
// tiñe al momento. El ciclo es solo el calendario: fases y cuánto dura cada una.
// ---------------------------------------------------------------------------

const durDias = (f: any) => (Number(f.dias) || 0) * (f.unidad === 'meses' ? 30 : f.unidad === 'semanas' ? 7 : 1)
const txtDur = (f: any) => f.dias ? `${f.dias} ${f.unidad === 'meses' ? 'mes.' : f.unidad === 'semanas' ? 'sem.' : 'días'}` : ''

/** Un ciclo como banner: su color de fondo, su nombre y sus etapas (marcada la actual). */
export function BannerCiclo({ s, actual, chico, onClick, extra }: { s: Sistema, actual?: number, chico?: boolean, onClick?: () => void
  /** Lo de cada fase debajo de su nombre (en la mesa: sus citas y «Crear sesiones»). */
  extra?: (k: number, enBlanco: boolean) => React.ReactNode }) {
  const fases = s.fases || []
  const total = fases.reduce((a, f) => a + durDias(f), 0)
  return (
    <div onClick={onClick} style={{ borderRadius: 14, background: s.color || '#5A969E', color: '#fff', padding: chico ? '10px 14px' : '12px 16px', cursor: onClick ? 'pointer' : 'default', boxShadow: '0 4px 14px rgba(38,40,37,.10)' }}>
      <div style={{ fontSize: chico ? 14 : 16, fontWeight: 600 }}>{s.nombre}</div>
      {!chico && s.descripcion && <div style={{ fontSize: 11.5, opacity: .9, marginTop: 2, lineHeight: 1.4 }}>{s.descripcion.slice(0, 170)}{s.descripcion.length > 170 ? '…' : ''}</div>}
      <div style={{ display: 'flex', gap: 3, marginTop: 8 }}>
        {fases.map((f, k) => (
          <div key={f.id || k} title={f.descripcion || f.nombre} style={{ flex: total ? Math.max(1, durDias(f)) : 1, minWidth: 0, borderRadius: 7, padding: '4px 7px',
            background: actual === k ? '#fff' : `rgba(255,255,255,${.16 + (k % 2) * .08})`, color: actual === k ? (s.color || '#3E7179') : '#fff' }}>
            <div style={{ fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k + 1}. {f.nombre}</div>
            <div style={{ fontSize: 10, opacity: .85 }}>{txtDur(f) || '—'}</div>
            {extra?.(k, actual === k)}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function CicloMesa({ pid, onCambio, faseExtra }: { pid: string, onCambio: () => void, faseExtra?: (k: number, enBlanco: boolean) => React.ReactNode }) {
  const [suyos, setSuyos] = useState<Asignacion[]>([])
  const [bib, setBib] = useState<Sistema[]>([])
  const [eligiendo, setEligiendo] = useState(false)
  const [elegido, setElegido] = useState<Sistema | null>(null)
  const [inicio, setInicio] = useState(hoyISO())
  const [fin, setFin] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const leer = async () => setSuyos(await sistemasDePaciente(pid))
  /* QUÉ SE TRABAJA, PARA ÉL: se puede personalizar cada fase desde su mesa sin tocar el
     ciclo de la biblioteca (pacientes_sistemas.reglas). Sin nada propio, lo del ciclo. */
  const [personalizando, setPersonalizando] = useState(false)
  const [ets, setEts] = useState<any[]>([])
  useEffect(() => { if (personalizando && !ets.length) supabase.from('etiquetas').select('*').then(({ data }) => setEts(data || [])) }, [personalizando]) // eslint-disable-line react-hooks/exhaustive-deps
  async function ponerSuyas(faseId: string, r: Reglas | null) {
    if (!principal) return
    const x = await guardarReglasSuyas(principal.id, faseId, r && !sinReglas(r) ? r : null)
    if (x.ok === false) { alert(/reglas/.test(x.error) ? 'Falta ejecutar sql/ciclo-reglas-paciente.sql' : 'No se ha podido guardar: ' + x.error); return }
    await leer(); onCambio()
  }
  useEffect(() => { leer(); cargarSistemas(true).then(setBib) }, [pid]) // eslint-disable-line react-hooks/exhaustive-deps

  const principal = suyos.find(a => a.principal) || suyos[0]
  const actualDe = (a: Asignacion) => {
    if (!a.sistema) return -1
    if (a.sistema.progresion === 'objetivos' && Array.isArray(a.decisiones)) return enEvaluacion(a.sistema, a, hoyISO())?.indice ?? -1
    const t = faseEn(a.sistema, a, hoyISO()); return t ? (a.sistema.fases || []).findIndex(f => f.id === t.fase.id) : -1
  }
  const porFin = elegido?.progresion === 'fecha_fin'

  async function poner() {
    if (!elegido || ocupado) return
    if (porFin && !fin) { alert('Pon la fecha del día clave (parto, operación, examen…).'); return }
    if (principal && !confirm(`Ahora lleva «${principal.sistema?.nombre}». ¿Lo cambiamos por «${elegido.nombre}»? El anterior queda en su historial.`)) return
    setOcupado(true)
    if (principal) await quitarSistema(principal.id)
    const r = await asignarSistema(pid, elegido.id, { fecha_inicio: porFin ? null : inicio, fecha_fin: porFin ? fin : null, principal: true, nota: 'Desde la mesa' })
    // Por fecha fin, la fecha de inicio es el principio de su primera fase (hacia atrás).
    setOcupado(false)
    if (r.ok === false) { alert('No se ha podido poner el ciclo: ' + r.error); return }
    setEligiendo(false); setElegido(null); setFin('')
    await leer(); onCambio()
  }
  async function quitar() {
    if (!principal || !confirm(`¿Quitarle «${principal.sistema?.nombre}»? Queda en su historial; sus sesiones y citas no cambian.`)) return
    await quitarSistema(principal.id); await leer(); onCambio()
  }

  return (
    <div>
      {principal?.sistema && !eligiendo && <>
        <BannerCiclo s={principal.sistema} actual={actualDe(principal)} extra={faseExtra}/>
        <div style={{ fontSize: 11.5, color: 'var(--gr)', marginTop: 6 }}>
          {PROGRESIONES.find(p => p.valor === principal.sistema!.progresion)?.nombre}
          {principal.fecha_inicio ? ` · desde ${principal.fecha_inicio.split('-').reverse().join('/')}` : ''}
          {principal.fecha_fin ? ` · hasta ${principal.fecha_fin.split('-').reverse().join('/')}` : ''}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-s btn-sm" onClick={() => setEligiendo(true)}>Cambiar de ciclo</button>
          <button className="btn btn-t btn-sm" onClick={quitar}>Quitar ciclo</button>
          <button className="btn btn-t btn-sm" onClick={() => setPersonalizando(v => !v)}>{personalizando ? 'Cerrar' : 'Qué se trabaja en cada fase (para él)'}</button>
        </div>
        {personalizando && <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
          <div className="mc-nota" style={{ margin: 0 }}>Solo para esta persona: el ciclo de la biblioteca no cambia. Sin nada propio, vale lo del ciclo.</div>
          {(principal.sistema.fases || []).map((f: any) => {
            const suyas = (principal as any).reglas?.[f.id] as Reglas | undefined
            return <div key={f.id} style={{ border: '1px solid var(--bd)', borderRadius: 10, padding: '8px 10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <b style={{ fontSize: 13 }}>{f.nombre}</b>
                <small style={{ color: suyas ? 'var(--gd)' : 'var(--grl)' }}>{suyas ? 'personalizado' : 'lo del ciclo'}</small>
                {suyas && <button className="btn btn-t btn-sm" style={{ marginLeft: 'auto' }} onClick={() => ponerSuyas(f.id, null)}>Volver a lo del ciclo</button>}
              </div>
              <ReglasFase reglas={suyas || f.reglas || null} etiquetas={ets} onCambio={r => ponerSuyas(f.id, r)}
                copiar={{ otras: (principal.sistema!.fases || []).map((y: any, j: number) => ({ i: j, nombre: y.nombre })).filter((o: any) => (principal.sistema!.fases || [])[o.i]?.id !== f.id),
                  onCopiar: async (dest, que) => { const r0 = suyas || f.reglas || null; for (const j of dest) { const fj = (principal.sistema!.fases || [])[j]; if (fj?.id) await guardarReglasSuyas(principal.id, fj.id, copiarReglas(r0, (principal as any).reglas?.[fj.id] || (fj as any).reglas, que)) } await leer(); onCambio() } }}/>
            </div>
          })}
        </div>}
      </>}
      {!principal?.sistema && !eligiendo && <>
        <div className="mc-nota" style={{ marginTop: 0 }}>Sin ciclo, la programación va de una vez, sin fases. Si está en una etapa (embarazo, postoperatorio, oposición…), ponle su ciclo.</div>
        <button className="btn btn-p btn-sm" style={{ marginTop: 8 }} onClick={() => setEligiendo(true)}>Ponerle un ciclo</button>
      </>}
      {eligiendo && <>
        <div style={{ display: 'grid', gap: 8 }}>
          {bib.map(s => <div key={s.id} style={{ outline: elegido?.id === s.id ? '3px solid var(--n)' : 'none', borderRadius: 14 }}>
            <BannerCiclo s={s} chico onClick={() => setElegido(s)}/></div>)}
          {!bib.length && <div className="mc-nota">No hay ciclos en la biblioteca.</div>}
        </div>
        {elegido && <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12, fontSize: 13 }}>
          {porFin
            ? <label>Día clave (parto, operación, examen…) <input className="input" type="date" value={fin} onChange={e => setFin(e.target.value)} style={{ width: 'auto' }}/></label>
            : <label>Empieza el <input className="input" type="date" value={inicio} onChange={e => setInicio(e.target.value)} style={{ width: 'auto' }}/></label>}
          <span style={{ color: 'var(--grl)', fontSize: 11.5 }}>{PROGRESIONES.find(p => p.valor === elegido.progresion)?.ayuda}</span>
        </div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn btn-p btn-sm" disabled={!elegido || ocupado} onClick={poner}>{ocupado ? 'Poniendo…' : 'Ponerle este ciclo'}</button>
          <button className="btn btn-t btn-sm" onClick={() => { setEligiendo(false); setElegido(null) }}>Cancelar</button>
        </div>
      </>}
    </div>
  )
}
