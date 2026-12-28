'use client'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '@/lib/supabase'
import { ocupacionPorSala } from '@/lib/citas'
import CaraPaciente from '@/components/CaraPaciente'
import { BloqueAlertas, cambiarEstado, maxPorSala, CSS_CITA } from './GestionCita'
import { aforo, ponerAforos } from '@/lib/aforo'

// ---------------------------------------------------------------------------
// EL ROSCO DE LA CITA, EN EL TALLER. Tocar el nombre del paciente abría una lista
// larga (falta, sala, alertas…) y había que leerla entera para encontrar una cosa.
// Ahora es un rosco como el del ejercicio: cada cosa en su quesito, y lo que es un
// solo toque (falta, cancelada) se hace sin abrir nada.
//   Falta · Cancelada · Sesión de hoy · Sala · Alerta y anamnesis
// Las reglas son las de siempre (lib de la agenda: bono, recuperación, sesiones que
// corren): solo cambia cómo se ve. En el centro, su cara y su cita.
// ---------------------------------------------------------------------------

const C = 300, R0 = 168, R1 = 286
const polar = (r: number, a: number) => [C + r * Math.cos(a * Math.PI / 180), C + r * Math.sin(a * Math.PI / 180)]
function quesito(a0: number, a1: number) {
  const [x0, y0] = polar(R1, a0), [x1, y1] = polar(R1, a1), [x2, y2] = polar(R0, a1), [x3, y3] = polar(R0, a0)
  const g = a1 - a0 > 180 ? 1 : 0
  return `M${x0},${y0} A${R1},${R1} 0 ${g} 1 ${x1},${y1} L${x2},${y2} A${R0},${R0} 0 ${g} 0 ${x3},${y3} Z`
}

type K = 'falta' | 'cancelada' | 'sesion' | 'sala' | 'alerta'

export default function RoscoCita({ item, fecha, salas, nombre, sesion, soloFalta, sinSala, onCerrar, onHecho, onAlertas }: {
  item: any, fecha: string, salas: string[], nombre: string
  /** Lo que sale al tocar «Sesión de hoy»: su sesión, objetivos y cambiarla (lo pone el taller). */
  sesion: React.ReactNode
  /** Nivel 1: no toca la cita (ni falta, ni cancelada, ni sala). */
  soloFalta?: boolean
  /** Sin cambiar de sala (nivel 2). */
  sinSala?: boolean
  onCerrar: () => void, onHecho: (aviso?: string) => void, onAlertas?: () => void
}) {
  const [abierto, setAbierto] = useState<K | null>(null)
  const [ocup, setOcup] = useState<Record<string, number>>({})
  const [max, setMax] = useState(6)
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (item.hora) ocupacionPorSala(fecha, item.hora).then(r => setOcup(r.porSala))
    maxPorSala().then(setMax)
  }, [fecha, item.hora])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc)
  }, [onCerrar])

  const conCita = !!item.citaId
  const estado = item.estado === 'realizada' ? 'programada' : (item.estado || 'programada')
  const tocaCita = conCita && !soloFalta
  const verSala = tocaCita && !sinSala && salas.length > 1
  const sesNombre = item.sesionId ? (item.sesiones || []).find((x: any) => x.id === item.sesionId)?.nombre || 'Sesión' : 'Sin sesión'

  const QS: { k: K, t: string, extra: string, on?: boolean, color?: string }[] = [
    ...(tocaCita ? [
      { k: 'falta' as K, t: 'Falta', extra: estado === 'falta' ? 'marcada' : '', on: estado === 'falta', color: '#C0504D' },
      { k: 'cancelada' as K, t: 'Cancelada', extra: estado === 'cancelada' ? 'marcada' : '', on: estado === 'cancelada', color: '#6E716C' },
    ] : []),
    { k: 'sesion', t: 'Sesión de hoy', extra: sesNombre },
    ...(verSala ? [{ k: 'sala' as K, t: 'Sala', extra: item.sala ? 'sala ' + item.sala : '' }] : []),
    // «Alerta y anamnesis» ya no va aquí: se pone con «Actualmente» en su tarjeta (lo mismo, una vez).
  ]
  const paso = 360 / QS.length

  async function ponerEstado(v0: string) {
    if (ocupado) return
    const v = v0 === estado ? 'programada' : v0
    if (v === 'cancelada' && !confirm(`¿Cancelar la clase de ${nombre}? Sale del taller y libera su plaza.`)) return
    setOcupado(true); setMsg('')
    const aviso = await cambiarEstado({ id: item.citaId, paciente_id: item.paciente.id, fecha, hora: item.hora }, v)
    setOcupado(false)
    if (aviso && aviso.startsWith('No se ha')) { setMsg(aviso); return }
    onHecho(aviso)
  }
  async function ponerSala(s: string) {
    if (s === item.sala || ocupado) return
    if ((ocup[s] || 0) >= aforo(s, max) && !confirm(`La sala ${s} ya tiene ${ocup[s]} a esta hora (máximo ${aforo(s, max)}). ¿Cambiar igualmente?`)) return
    setOcupado(true); setMsg('')
    const { error } = await supabase.from('citas').update({ sala: s }).eq('id', item.citaId)
    setOcupado(false)
    if (error) { setMsg('No se ha podido cambiar la sala: ' + error.message); return }
    onHecho()
  }
  function tocar(k: K) {
    // Falta y cancelada son un toque: se marcan (o se quitan) sin abrir nada.
    if (k === 'falta' || k === 'cancelada') { ponerEstado(k); return }
    setAbierto(a => a === k ? null : k)
  }

  return createPortal(
    <div className="rc-velo" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <style>{CSS_CITA}</style><style>{CSS}</style>
      <div className={`rc-zona ${abierto ? 'abierto' : ''}`} onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
        <div className="rc-rosco">
          <svg viewBox="0 0 600 600" className="rc-q">
            {QS.map((q, i) => {
              const a0 = -90 + i * paso + 1, a1 = -90 + (i + 1) * paso - 1, am = (a0 + a1) / 2
              const [tx, ty] = polar((R0 + R1) / 2, am)
              const sel = abierto === q.k
              const fill = q.on ? q.color! : sel ? 'var(--g)' : '#fff'
              const tinta = q.on || sel ? '#fff' : q.color || 'var(--n)'
              const extra = q.extra.length > 18 ? q.extra.slice(0, 17) + '…' : q.extra
              return (
                <g key={q.k} style={{ opacity: ocupado ? .6 : 1 }}>
                  <path d={quesito(a0, a1)} fill={fill} className="rc-qs" style={{ animationDelay: `${i * 40}ms` }}
                    onClick={() => tocar(q.k)} role="button" aria-label={q.t}><title>{q.t}{q.extra ? ' · ' + q.extra : ''}</title></path>
                  <text x={tx} y={ty + (extra ? -4 : 6)} fontSize="19" fontWeight="600" fill={tinta} textAnchor="middle" style={{ pointerEvents: 'none' }}>{q.t}</text>
                  {extra && <text x={tx} y={ty + 19} fontSize="14" fill={q.on || sel ? '#fff' : 'var(--gd)'} textAnchor="middle" style={{ pointerEvents: 'none' }}>{extra}</text>}
                </g>
              )
            })}
          </svg>
          {/* EN EL CENTRO, LA PERSONA Y SU CITA. */}
          <div className="rc-centro">
            <span className="rc-cara"><CaraPaciente p={item.paciente}/></span>
            <b>{nombre}</b>
            <small>{conCita ? `Cita de las ${String(item.hora || '—').slice(0, 5)}${item.sala ? ' · sala ' + item.sala : ''}` : 'Sin cita en la agenda'}</small>
            {estado !== 'programada' && <em className={estado}>Hoy: {estado === 'falta' ? 'falta' : estado}</em>}
          </div>
          <button type="button" className="rc-cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>

        {abierto && (
          <div className="rc-panel">
            {abierto === 'sesion' && <><h2>Sesión de hoy</h2>{sesion}</>}
            {abierto === 'sala' && <>
              <h2>Sala</h2>
              <p className="rc-sub">Solo esta clase. Para cambiarle todas las citas, desde su ficha.</p>
              <div className="rc-chips">{salas.map(s => (
                <button key={s} disabled={ocupado} className={item.sala === s ? 'on' : ''} onClick={() => ponerSala(s)}>
                  Sala {s}<small>{(ocup[s] || 0) - (item.sala === s ? 1 : 0)}/{aforo(s, max)}</small></button>
              ))}</div>
            </>}
            {abierto === 'alerta' && <><h2>Alerta y anamnesis</h2><BloqueAlertas pacienteId={item.paciente.id} onCambio={onAlertas}/></>}
          </div>
        )}
      </div>
      {(msg || (tocaCita && !abierto)) && (
        <div className="rc-pie">{msg ? <span className="rc-error">{msg}</span>
          : 'Falta y Cancelada se marcan con un toque (otro toque lo quita). Cancelada no gasta del bono y genera recuperación si toca; falta, no.'}</div>
      )}
    </div>,
    document.body
  )
}

const CSS = `
  .rc-velo { position:fixed; inset:0; z-index:140; background:rgba(38,40,37,.36); backdrop-filter:blur(2px); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px }
  .rc-zona { display:flex; align-items:center; justify-content:center; gap:24px; width:100%; flex:1; min-height:0 }
  .rc-rosco { position:relative; width:min(500px, 86vw, 76vh); aspect-ratio:1; flex-shrink:0; transition:width .35s ease }
  .rc-zona.abierto .rc-rosco { width:min(400px, 44vw, 76vh) }
  .rc-q { position:absolute; inset:0; width:100%; height:100% }
  .rc-qs { cursor:pointer; stroke:#fff; stroke-width:4; transform-box:view-box; transform-origin:300px 300px;
           transition: transform .2s ease, fill .2s; animation: rc-sale .5s cubic-bezier(.2,.9,.3,1.25) backwards }
  .rc-qs:hover { transform:scale(1.035) }
  @keyframes rc-sale { from { transform:scale(.55) rotate(-25deg); opacity:0 } to { transform:none; opacity:1 } }
  .rc-centro { position:absolute; left:50%; top:50%; width:52%; height:52%; transform:translate(-50%,-50%); border-radius:50%; background:#fff;
               box-shadow:0 10px 34px rgba(38,40,37,.22); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; padding:12px; text-align:center }
  .rc-cara { width:64px; height:64px; border-radius:50%; overflow:hidden; background:var(--gl); color:var(--gd); display:flex; align-items:center; justify-content:center; font-size:24px; font-weight:600; margin-bottom:4px }
  .rc-centro b { font-size:16px; font-weight:600; color:var(--n); line-height:1.2 }
  .rc-centro small { font-size:12px; color:var(--gr) }
  .rc-centro em { font-style:normal; font-size:11.5px; font-weight:700; color:#fff; border-radius:99px; padding:2px 10px; margin-top:2px; background:#6E716C }
  .rc-centro em.falta { background:#C0504D }
  .rc-cerrar { position:absolute; top:0; right:0; width:42px; height:42px; border-radius:99px; border:0; background:#fff; cursor:pointer; box-shadow:0 4px 14px rgba(38,40,37,.2); font-size:17px; color:var(--gr) }
  .rc-panel { width:min(440px, 46vw); max-height:84vh; overflow:auto; background:#fff; border-radius:20px; padding:18px 20px; box-shadow:0 18px 44px rgba(38,40,37,.2);
              animation: rc-panel .3s cubic-bezier(.2,.9,.3,1.1); text-align:left; display:flex; flex-direction:column; gap:8px }
  @keyframes rc-panel { from { opacity:0; transform:translateX(30px) } to { opacity:1; transform:none } }
  .rc-panel h2 { font-size:17px; font-weight:600; margin:0; color:var(--n) }
  .rc-sub { font-size:12.5px; color:var(--gr); margin:0; line-height:1.4 }
  .rc-chips { display:flex; gap:6px; flex-wrap:wrap }
  .rc-chips button { padding:9px 16px; border-radius:99px; border:1.5px solid var(--bd); background:#fff; font-size:14px; cursor:pointer; font-family:inherit; display:inline-flex; gap:6px; align-items:baseline }
  .rc-chips button small { font-size:11px; color:var(--grl) }
  .rc-chips button.on { background:var(--g); border-color:var(--g); color:#fff }
  .rc-chips button.on small { color:#e6f2f3 }
  .rc-pie { max-width:560px; font-size:12px; color:#fff; text-align:center; line-height:1.45; text-shadow:0 1px 3px rgba(0,0,0,.35); margin-top:6px }
  .rc-error { display:inline-block; font-size:12.5px; color:#7A5800; background:var(--ambl); border-radius:10px; padding:8px 10px; text-shadow:none }
  @media (max-width:820px) { .rc-zona.abierto { flex-direction:column; justify-content:flex-start; overflow:auto } .rc-zona.abierto .rc-rosco { width:min(300px, 76vw) } .rc-panel { width:100%; max-height:none } }
`
