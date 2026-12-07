'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { nivelDe } from '../album/cromos'
import { BONO } from '../circuito'

// ENTRENAR PARA AVANZAR (sql/app-16). Elige un ejercicio de su álbum y la célula lo hace:
// cada toque es una repetición, gasta 1 de energía y avanza 1 punto. Al terminar, una vez
// al día, el extra de su cromo (bronce +1, plata +2, oro +3, diamante +5).

type Cromo = { id: string, nombre: string, imagen: string | null, zona: string, veces: number, vistas: number }
const bonoDe = (c: Cromo) => c.veces > 0 ? BONO[nivelDe(c.vistas)?.clase || ''] || 0 : 0
// Qué hace la célula según la zona del ejercicio.
const accion = (zona: string) => /pierna|cadera|gl[uú]teo|rodilla|tobillo/i.test(zona) ? 'saltos' : 'pesas'

export default function Entrenar({ energia, extraHoy, onFin }: { energia: number, extraHoy: boolean, onFin: () => void }) {
  const [cromos, setCromos] = useState<Cromo[] | null>(null)
  const [ej, setEj] = useState<Cromo | null>(null)
  const [jugando, setJugando] = useState(false)
  const [reps, setReps] = useState(0)
  const [fin, setFin] = useState<null | { gasto: number, extra: number }>(null)
  const [guardando, setGuardando] = useState(false)
  const marco = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    supabase.rpc('app_album').then(({ data }) => setCromos(((data as any)?.cromos || []).filter((c: Cromo) => c.veces > 0 || c.vistas > 0)))
  }, [])

  async function terminar(n = reps) {
    if (guardando || n < 1) { if (n < 1) onFin(); return }
    setGuardando(true)
    const { data } = await supabase.rpc('app_circuito_avanzar', { gasto: n, ej: ej?.id || null })
    setFin({ gasto: (data as any)?.gasto ?? n, extra: (data as any)?.extra ?? 0 })
    setGuardando(false)
  }
  const tocar = () => {
    if (reps >= energia || guardando) return
    const n = reps + 1
    setReps(n)
    marco.current?.contentWindow?.postMessage({ tipo: 'sie-rep' }, location.origin)
    if (n >= energia) setTimeout(() => terminar(n), 700)
  }

  // RESULTADO
  if (fin) return (
    <div className="capp-ent">
      <h2>¡Buen entreno!</h2>
      <p className="capp-ent-gran">+{fin.gasto + fin.extra}</p>
      <p>Has avanzado {fin.gasto} {fin.gasto === 1 ? 'punto' : 'puntos'}{fin.extra > 0 ? <> y tu cromo te ha dado <b>+{fin.extra} extra</b></> : ''}.</p>
      <button type="button" className="capp-boton" onClick={onFin}>Ver mi circuito</button>
    </div>
  )

  // EL JUEGO: la célula hace el ejercicio a cada toque.
  if (jugando && ej) {
    const pct = Math.round(100 * reps / Math.max(1, energia))
    return (
      <div className="capp-ent">
        <small>{ej.nombre}{!extraHoy && bonoDe(ej) ? ` · tu cromo suma +${bonoDe(ej)} al terminar` : ''}</small>
        <h2>¡Toca para hacerlo!</h2>
        <iframe ref={marco} className="capp-ent-cel" title="Tu célula entrenando"
          src={`/app-avatar/celula.html?modo=app&mini=1&escena=1&pct=85&juego=${accion(ej.zona)}`}/>
        <div className="capp-ent-barra"><span style={{ width: pct + '%' }}/></div>
        <div className="capp-ent-info"><span>⚡ {reps} de {energia}</span><span>{reps} {reps === 1 ? 'repetición' : 'repeticiones'}</span></div>
        <button type="button" className="capp-ent-toca" onClick={tocar} disabled={guardando}>¡TOCA!</button>
        <button type="button" className="capp-ent-salir" onClick={() => terminar()} disabled={guardando}>{reps ? 'Terminar aquí' : 'Volver'}</button>
      </div>
    )
  }

  // ELEGIR EL EJERCICIO
  return (
    <div className="capp-ent">
      <h2>Elige un ejercicio</h2>
      <p>Tienes <b>⚡ {energia}</b> de energía. {extraHoy ? 'Hoy ya usaste el extra de tus cromos.' : 'Cuanto mejor sea tu cromo, más extra: bronce +1, plata +2, oro +3, diamante +5 (una vez al día).'}</p>
      {cromos === null ? <p>Un momento…</p> : cromos.length === 0
        ? <p>Aún no tienes cromos: entrena con la célula y, cuando abras tu primer sobre, podrás elegir tus ejercicios.</p> : null}
      <div className="capp-ent-lista">
        {(cromos || []).map(c => {
          const n = c.veces > 0 ? nivelDe(c.vistas) : null, b = extraHoy ? 0 : bonoDe(c)
          return <button key={c.id} type="button" className={`${n?.clase || 'oscuro'}${ej?.id === c.id ? ' sel' : ''}`} onClick={() => setEj(c)}>
            {b > 0 && <em>+{b}</em>}
            <span>{c.imagen ? <img src={c.imagen} alt="" loading="lazy"/> : null}</span>{c.nombre}</button>
        })}
      </div>
      <button type="button" className="capp-boton" disabled={!ej && (cromos || []).length > 0}
        onClick={() => { if (!ej) setEj({ id: '', nombre: 'Entreno libre', imagen: null, zona: '', veces: 0, vistas: 0 }); setJugando(true) }}>
        {ej ? `¡A entrenar con ${ej.nombre}!` : (cromos || []).length ? 'Elige uno' : '¡A entrenar!'}</button>
    </div>
  )
}
