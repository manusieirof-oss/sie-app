'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Ico from '../Ico'

// USAR LA ENERGÍA DEL ENTRENO (sql/app-20). La célula, en grande, hace el ejercicio del
// tramo (golpear el saco, pesas o saltos). Se toca rápido como mucho 5 segundos: cada
// toque carga la barra y suelta chispas; al llenarse (o al acabar el tiempo) se gasta TODA
// la energía de golpe y se avanza. Cuanto más rápido, más extra (hasta +5, una vez al día).

const TIEMPO = 5, TOQUES_LLENO = 25
export const TEMAS = [
  { id: 'saco', nombre: '¡Dale al saco!', icono: '🥊' },
  { id: 'pesas', nombre: '¡A levantar pesas!', icono: '🏋️' },
  { id: 'saltos', nombre: '¡A saltar!', icono: '⚡' },
]

export default function Entrenar({ energia, extraHoy, tema, onFin }: { energia: number, extraHoy: boolean, tema: number, onFin: () => void }) {
  const T = TEMAS[tema % TEMAS.length]
  const [toques, setToques] = useState(0)
  const [inicio, setInicio] = useState<number | null>(null)
  const [ahora, setAhora] = useState(0)
  const [fin, setFin] = useState<null | { gasto: number, extra: number }>(null)
  const [flash, setFlash] = useState(0)
  const marco = useRef<HTMLIFrameElement>(null)
  const acabado = useRef(false)

  const lleno = Math.min(1, toques / TOQUES_LLENO)
  const resta = inicio ? Math.max(0, TIEMPO - (ahora - inicio) / 1000) : TIEMPO

  // El reloj de 5 segundos, desde el primer toque.
  useEffect(() => {
    if (!inicio || fin) return
    const id = setInterval(() => setAhora(Date.now()), 100)
    return () => clearInterval(id)
  }, [inicio, fin])
  useEffect(() => { if (inicio && (resta <= 0 || lleno >= 1)) terminar() }) // eslint-disable-line react-hooks/exhaustive-deps

  async function terminar() {
    if (acabado.current) return
    acabado.current = true
    const plus = extraHoy ? 0 : Math.round(lleno * 5)
    marco.current?.contentWindow?.postMessage({ tipo: 'sie-final' }, location.origin)
    const { data } = await supabase.rpc('app_circuito_usar', { gasto: energia, plus })
    setTimeout(() => setFin({ gasto: (data as any)?.gasto ?? energia, extra: (data as any)?.extra ?? 0 }), 900)
  }
  const tocar = () => {
    if (acabado.current) return
    if (!inicio) { setInicio(Date.now()); setAhora(Date.now()) }
    setToques(n => n + 1); setFlash(f => f + 1)
    marco.current?.contentWindow?.postMessage({ tipo: 'sie-rep' }, location.origin)
  }

  if (fin) return (
    <div className="capp-ent">
      <h2>¡Energía usada!</h2>
      <p className="capp-ent-gran">+{fin.gasto + fin.extra}</p>
      <p>Avanzas {fin.gasto} {fin.gasto === 1 ? 'punto' : 'puntos'}{fin.extra > 0 ? <> y <b>+{fin.extra} extra</b> por tu ritmo</> : ''}.</p>
      <button type="button" className="capp-boton" onClick={onFin}>¡A ver dónde llego!</button>
    </div>
  )
  return (
    <div className="capp-ent">
      <h2>{T.icono} {T.nombre}</h2>
      <p>{inicio ? '¡Más rápido!' : `Toca rápido durante ${TIEMPO} segundos para cargar ⚡ ${energia}`}{!extraHoy && !inicio ? ' · cuanto más rápido, más extra' : ''}</p>
      <div className={`capp-ent-marco f${flash % 2}`}>
        <iframe ref={marco} className="capp-ent-cel grande" title="Tu célula entrenando"
          src={`/app-avatar/celula.html?modo=app&mini=1&escena=1&pct=85&juego=${T.id}`}/>
      </div>
      <div className={`capp-ent-barra${lleno >= 1 ? ' llena' : ''}`}><span style={{ width: lleno * 100 + '%' }}/></div>
      <div className="capp-ent-info"><span><Ico n="i_rayo"/> {Math.round(lleno * energia)} de {energia}</span><span><Ico n="i_cronometro"/> {resta.toFixed(1)} s</span></div>
      <button type="button" className="capp-ent-toca" onPointerDown={tocar}>{inicio ? '¡DALE!' : '¡EMPEZAR!'}</button>
    </div>
  )
}
