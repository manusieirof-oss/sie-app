'use client'
import { useEffect, useRef, useState } from 'react'
import { principalDe, faseEn, type Asignacion } from '@/lib/sistemas'
import Ico from './Ico'

/* EL VIAJE EN TREN (Manu, 31 dic). En el inicio, delante, su billete de tren: el destino es su
   objetivo (su «main event»), el vagón la fase de su ciclo, el asiento la sesión que le toca,
   la salida su próxima clase y abajo las coordenadas del centro. El logo del centro brilla al
   mover el móvil, como en los cromos. Detrás, las entradas de cine (su próxima clase, eventos,
   retos): se desliza con el dedo para pasar de una a otra. */

const corta = (f?: string | null) => f ? new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '') : '—'
const cuando = (f?: string | null) => {
  if (!f) return '—'
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const d = Math.round((+new Date(f + 'T12:00:00') - +hoy) / 864e5)
  return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : corta(f)
}
/** «42.4310, -8.6446» → «42°25′ N · 8°38′ O». */
function coordTxt(c?: string | null) {
  const m = String(c || '').match(/(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)/)
  if (!m) return null
  const g = (v: number, p: string, n: string) => { const a = Math.abs(v), d = Math.floor(a), mi = Math.round((a - d) * 60); return `${d}°${String(mi).padStart(2, '0')}′ ${v >= 0 ? p : n}` }
  return `${g(parseFloat(m[1].replace(',', '.')), 'N', 'S')} · ${g(parseFloat(m[2].replace(',', '.')), 'E', 'O')}`
}

export function BilleteTren({ plan, yo, logo, centro, coords, salida, hechas }: {
  plan: any, yo: any, logo: string, centro: string, coords?: string | null
  salida: { fecha: string, hora?: string | null } | null, hechas: number
}) {
  const hoy: string = plan?.hoy || new Date().toISOString().slice(0, 10)
  const a = plan ? principalDe((plan.ciclos || []) as Asignacion[]) : null
  const s: any = a?.sistema
  const fases: any[] = s?.fases || []
  const t = a && s ? faseEn(s, a, hoy) : null
  const i = t ? fases.findIndex(f => f.id === t.fase.id) : -1
  const fase = i >= 0 ? fases[i] : null
  const objs: any[] = (plan?.objetivos || []).filter((o: any) => o && o.n)
  const meta = objs.find(o => !o.logrado) || (fase?.objetivos || [])[0] || null
  const llegada = meta?.revisar || a?.fecha_fin || null
  const brillo = useRef<HTMLDivElement>(null)
  // EL BRILLO DEL LOGO: se mueve al inclinar el móvil (o al pasar el dedo / el ratón).
  useEffect(() => {
    const poner = (x: number, y: number) => { brillo.current?.style.setProperty('--hx', `${x}%`); brillo.current?.style.setProperty('--hy', `${y}%`) }
    const ori = (e: DeviceOrientationEvent) => { if (e.gamma == null || e.beta == null) return; poner(50 + Math.max(-45, Math.min(45, e.gamma)) * 1.1, 50 + Math.max(-45, Math.min(45, e.beta - 40)) * 1.1) }
    addEventListener('deviceorientation', ori)
    return () => removeEventListener('deviceorientation', ori)
  }, [])
  const mover = (e: React.PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); brillo.current?.style.setProperty('--hx', `${(e.clientX - r.left) / r.width * 100}%`); brillo.current?.style.setProperty('--hy', `${(e.clientY - r.top) / r.height * 100}%`) }
  const ct = coordTxt(coords)
  // Solo lo que tenga dato (Manu, 31 dic): si no hay fase, salida… no se pinta.
  // LO MÍNIMO A LA VISTA (Manu, 1 ene): salida y vagón; con «+», lo demás.
  const [mas, setMas] = useState(false)
  const limpia = (l: [string, React.ReactNode][]) => l.filter(([, v]) => v != null && v !== '')
  const datos = limpia([
    ['SALIDA', salida ? <>{cuando(salida.fecha)}{salida.hora ? <em> · {salida.hora}</em> : null}</> : null],
    ['VAGÓN', fase ? <>{i + 1}<em> de {fases.length}</em></> : null],
  ])
  const datosMas = limpia([
    ['PASAJERO', (yo?.nombre || '').split(' ')[0] || null],
    ['ASIENTO', hechas + 1],
    ['LLEGADA', llegada ? corta(llegada) : null],
    ['FASE', fase?.nombre || null],
    ['LÍNEA', s?.nombre || null],
  ])
  return <div className="capp-tren" aria-label="Tu viaje" onPointerMove={mover}>
    <div className="cab">
      <span><Ico n="i_ticket"/> SIE · BILLETE</span>
      <small>{a ? 'IDA' : 'TU VIAJE'}</small>
    </div>
    <div className="ruta">
      <div className="ext"><small>ORIGEN</small><b>{a?.fecha_inicio ? corta(a.fecha_inicio) : 'Hoy'}</b></div>
      <div className="ext d"><small>DESTINO</small><b>{meta?.n || 'Tu mejor versión'}</b></div>
    </div>
    <div className="via" aria-hidden>
        {fases.length ? fases.map((f, k) => <i key={f.id} className={k < i ? 'ya' : k === i ? 'aqui' : ''} title={f.nombre}/>) : <><i className="aqui"/><i/><i/></>}
    </div>

    {datos.length > 0 && <div className="datos">
      {datos.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}
    </div>}
    {mas && datosMas.length > 0 && <div className="datos mas">
      {datosMas.map(([k, v]) => <div key={k}><small>{k}</small><b className={k === 'LÍNEA' || k === 'FASE' ? 'lin' : undefined}>{v}</b></div>)}
    </div>}
    <div className="corte" aria-hidden/>
    <div className="pie">
      <div className="holo" ref={brillo}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo ? <img src={logo} alt={centro}/> : <b>{centro}</b>}
      </div>
      <div className="lugar"><b>{centro}</b>{mas && ct && <small>{ct}</small>}</div>
      <button type="button" className="masb" aria-label={mas ? 'Menos' : 'Ver más'} onClick={e => { e.stopPropagation(); setMas(v => !v) }}>{mas ? '−' : '+'}</button>
    </div>
  </div>
}

/** EL MAZO: la de delante y, asomando detrás, las demás. Se pasa deslizando con el dedo. */
export function Mazo({ cartas, pasar = [] }: { cartas: React.ReactNode[], pasar?: boolean[] }) {
  const [i, setI] = useState(0)
  const [dx, setDx] = useState(0)
  const ini = useRef<{ x: number, y: number, movio: boolean } | null>(null)
  const n = cartas.length
  if (!n) return null
  // EN CÍRCULO, como un móvil de cuna (Manu, 31 dic): la que se pasa se va detrás, nunca desaparece.
  const ir = (k: number) => setI(((k % n) + n) % n)
  return <div className="capp-mazo">
    <div className="pila" data-sin-deslizar
      onPointerDown={e => { ini.current = { x: e.clientX, y: e.clientY, movio: false } }}
      onPointerMove={e => { const o = ini.current; if (!o) return; const d = e.clientX - o.x; if (Math.abs(d) > 8 && Math.abs(d) > Math.abs(e.clientY - o.y)) { o.movio = true; setDx(d) } }}
      onPointerUp={() => { const o = ini.current; ini.current = null; if (o?.movio) { if (dx < -50) ir(i + 1); else if (dx > 50) ir(i - 1) } setDx(0) }}
      onPointerCancel={() => { ini.current = null; setDx(0) }}
      // Si ha deslizado, que no cuente como toque en la carta.
      onClickCapture={e => { if (Math.abs(dx) > 8) { e.preventDefault(); e.stopPropagation() } }}>
      {cartas.map((c, k) => { const d = ((k - i) % n + n) % n
        const st: React.CSSProperties = d === 0 ? { transform: `translateX(${dx}px) rotate(${dx / 28}deg)`, zIndex: 20, transition: dx ? 'none' : undefined }
          : { transform: `translate(${18 * d}px, ${-16 * d}px) rotate(${4 * d}deg) scale(${1 - 0.05 * d})`, opacity: d > 2 ? 0 : 1, zIndex: 20 - d, filter: 'brightness(.9)', cursor: 'pointer' }
        // La de detrás se ve asomar y se puede tocar para traerla delante.
        return <div key={k} className="carta" style={st} aria-hidden={d !== 0}
          onClick={d > 0 ? (e => { e.preventDefault(); e.stopPropagation(); ir(k) }) : d === 0 && pasar[k] ? (() => ir(k + 1)) : undefined}>
          <div style={{ pointerEvents: d > 0 ? 'none' : undefined }}>{c}</div></div> })}
    </div>
    {n > 1 && <div className="puntos">{cartas.map((_, k) => <button key={k} type="button" className={k === i ? 'on' : ''} onClick={() => ir(k)} aria-label={`Ver ${k + 1} de ${n}`}/>)}
      <small>Desliza o toca para girar</small></div>}
  </div>
}
