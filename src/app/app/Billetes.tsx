'use client'
import { useEffect, useRef, useState } from 'react'
import { principalDe, faseEn, type Asignacion } from '@/lib/sistemas'

/* LOS BILLETES DEL INICIO (Manu, 31 dic · 1 ene). Delante, el billete de tren de su viaje
   (destino: su objetivo); detrás, la entrada de cine de lo siguiente. Los dos con talón y su
   código, y con el ESTILO DE UNA DÉCADA (años 50 → 2020) que se va desbloqueando al entrenar:
   se empieza en los 50 y cada tantas sesiones se abre la siguiente. Se elige en «+» del billete. */

export const ESTILOS: { k: string, n: string, desde: number }[] = [
  { k: 'e50', n: 'Años 50', desde: 0 }, { k: 'e70', n: 'Años 70', desde: 5 }, { k: 'e80', n: 'Años 80', desde: 15 },
  { k: 'e90', n: 'Años 90', desde: 30 }, { k: 'e00', n: 'Años 2000', desde: 50 }, { k: 'e10', n: 'Años 2010', desde: 80 },
  { k: 'e20', n: 'Años 2020', desde: 120 },
]
const CLAVE = 'capp_estilo_billete'
/** El estilo elegido (si está desbloqueado) y los que tiene abiertos según sus sesiones hechas. */
export function useEstilo(hechas: number) {
  const abiertos = ESTILOS.filter(e => hechas >= e.desde).map(e => e.k)
  const [k, setK] = useState<string>(() => { try { return localStorage.getItem(CLAVE) || '' } catch { return '' } })
  useEffect(() => {
    const f = () => { try { setK(localStorage.getItem(CLAVE) || '') } catch {} }
    addEventListener('capp-estilo', f); return () => removeEventListener('capp-estilo', f)
  }, [])
  const actual = abiertos.includes(k) ? k : abiertos[abiertos.length - 1] || 'e50'
  const poner = (x: string) => { try { localStorage.setItem(CLAVE, x) } catch {}; setK(x); dispatchEvent(new Event('capp-estilo')) }
  return { estilo: actual, poner, abiertos }
}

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
export const numeroDe = (id?: string | null) => String(parseInt((id || '0').replace(/[^0-9a-f]/gi, '').slice(-6) || '0', 16) % 100000).padStart(5, '0')

/** Un billete con talón: cabecera, título grande, unos datos y el talón con su código. */
export function Ticket({ tipo, estilo, etiqueta, num, titulo, campos, talon, extra, pie }: {
  tipo: 'tren' | 'cine', estilo: string, etiqueta: string, num?: string, titulo: React.ReactNode
  campos: [string, React.ReactNode][], talon: string, extra?: React.ReactNode, pie?: React.ReactNode
}) {
  return <div className={`tk tk-${tipo} ${estilo}`}>
    <div className="tk-main">
      <div className="tk-top"><span>{etiqueta}</span>{num && <span className="tk-num">{num}</span>}</div>
      <div className="tk-tit">{titulo}</div>
      {campos.length > 0 && <div className="tk-fila">{campos.map(([k, v]) => <div key={k} className="tk-c"><small>{k}</small><b>{v}</b></div>)}</div>}
      {extra}
      {pie}
    </div>
    <div className="tk-talon"><span className="tk-vert">{talon}</span><span className="tk-cod" aria-hidden/></div>
  </div>
}

export function BilleteTren({ plan, yo, logo, centro, coords, salida, hechas }: {
  plan: any, yo: any, logo: string, centro: string, coords?: string | null
  salida: { fecha: string, hora?: string | null } | null, hechas: number
}) {
  const { estilo } = useEstilo(hechas)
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
  /* MANTENER PULSADO PARA AMPLIAR (Manu, 1 ene): mientras se aprieta se ve todo; al soltar,
     vuelve a lo mínimo. El estilo de la década se elige en el menú › Ajustes. */
  const [mas, setMas] = useState(false)
  const pulsa = useRef<{ t: any, x: number, y: number, largo: boolean } | null>(null)
  const suelta = () => { const p = pulsa.current; if (!p) return; clearTimeout(p.t); if (p.largo) setMas(false) }
  const brillo = useRef<HTMLSpanElement>(null)
  // EL BRILLO DEL LOGO: se mueve al inclinar el móvil (o al pasar el dedo).
  useEffect(() => {
    const ori = (e: DeviceOrientationEvent) => { if (e.gamma == null || e.beta == null) return
      brillo.current?.style.setProperty('--hx', `${50 + Math.max(-45, Math.min(45, e.gamma)) * 1.1}%`); brillo.current?.style.setProperty('--hy', `${50 + Math.max(-45, Math.min(45, e.beta - 40)) * 1.1}%`) }
    addEventListener('deviceorientation', ori); return () => removeEventListener('deviceorientation', ori)
  }, [])
  const limpia = (l: [string, React.ReactNode][]) => l.filter(([, v]) => v != null && v !== '')
  // Lo mínimo a la vista; con «+», lo demás y el estilo del billete.
  const campos = limpia([
    ['ORIGEN', a?.fecha_inicio ? corta(a.fecha_inicio) : null],
    ['SALIDA', salida ? `${cuando(salida.fecha)}${salida.hora ? ' · ' + salida.hora : ''}` : null],
    ['VAGÓN', fase ? `${i + 1}/${fases.length}` : null],
  ])
  const camposMas = limpia([
    ['PASAJERO', (yo?.nombre || '').split(' ')[0] || null], ['ASIENTO', hechas + 1],
    ['LLEGADA', llegada ? corta(llegada) : null], ['FASE', fase?.nombre || null], ['LÍNEA', s?.nombre || null],
  ])
  const ct = coordTxt(coords)
  return <div className={`tk-pulsar${mas ? ' largo' : ''}`}
    onPointerDown={e => { const p = { t: 0 as any, x: e.clientX, y: e.clientY, largo: false }; p.t = setTimeout(() => { p.largo = true; setMas(true) }, 260); pulsa.current = p }}
    onPointerMove={e => { const p = pulsa.current; if (p && !p.largo && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) clearTimeout(p.t) }}
    onPointerUp={suelta} onPointerCancel={suelta} onPointerLeave={suelta}
    onContextMenu={e => e.preventDefault()}
    // Tras mantener pulsado, soltar no cuenta como toque (no gira el mazo).
    onClickCapture={e => { if (pulsa.current?.largo) { e.preventDefault(); e.stopPropagation(); pulsa.current = null } }}>
  <Ticket tipo="tren" estilo={estilo} etiqueta="BILLETE DE TREN" num={`Nº ${numeroDe(yo?.id || a?.id)}`}
    titulo={meta?.n || 'Tu mejor versión'} campos={campos} talon={`ASIENTO ${hechas + 1}`}
    extra={mas && camposMas.length > 0 ? <div className="tk-mas" onClick={e => e.stopPropagation()}>
      <div className="tk-fila">{camposMas.map(([k, v]) => <div key={k} className="tk-c"><small>{k}</small><b>{v}</b></div>)}</div>
    </div> : null}
    pie={<div className="tk-pie">
      <span className="tk-lugar"><b>{centro}</b>{ct && <small>{ct}</small>}</span>
    </div>}/>
  </div>
}

/** EL MAZO EN CÍRCULO: la de delante y, asomando detrás, las demás. Se gira deslizando o tocando. */
export function Mazo({ cartas, pasar = [] }: { cartas: React.ReactNode[], pasar?: boolean[] }) {
  const [i, setI] = useState(0)
  const [dx, setDx] = useState(0)
  const ini = useRef<{ x: number, y: number, movio: boolean } | null>(null)
  const n = cartas.length
  if (!n) return null
  const ir = (k: number) => setI(((k % n) + n) % n)
  return <div className="capp-mazo">
    <div className="pila" data-sin-deslizar
      onPointerDown={e => { ini.current = { x: e.clientX, y: e.clientY, movio: false } }}
      onPointerMove={e => { const o = ini.current; if (!o) return; const d = e.clientX - o.x; if (Math.abs(d) > 8 && Math.abs(d) > Math.abs(e.clientY - o.y)) { o.movio = true; setDx(d) } }}
      onPointerUp={() => { const o = ini.current; ini.current = null; if (o?.movio) { if (dx < -50) ir(i + 1); else if (dx > 50) ir(i - 1) } setDx(0) }}
      onPointerCancel={() => { ini.current = null; setDx(0) }}
      onClickCapture={e => { if (Math.abs(dx) > 8) { e.preventDefault(); e.stopPropagation() } }}>
      {cartas.map((c, k) => { const d = ((k - i) % n + n) % n
        const st: React.CSSProperties = d === 0
          ? { transform: `translateX(${dx}px) rotate(${dx / 28}deg)`, zIndex: 20, transition: dx ? 'none' : undefined }
          : { transform: `translate(${14 * d}px, ${-14 * d}px) rotate(${3 * d}deg) scale(${1 - 0.05 * d})`, opacity: d > 2 ? 0 : 1, zIndex: 20 - d, filter: 'brightness(.88)', cursor: 'pointer' }
        return <div key={k} className="carta" style={st} aria-hidden={d !== 0}
          onClick={d > 0 ? (e => { e.preventDefault(); e.stopPropagation(); ir(k) }) : d === 0 && pasar[k] ? (() => ir(k + 1)) : undefined}>
          <div style={{ pointerEvents: d > 0 ? 'none' : undefined }}>{c}</div></div> })}
    </div>
    {n > 1 && <div className="puntos">{cartas.map((_, k) => <button key={k} type="button" className={k === i ? 'on' : ''} onClick={() => ir(k)} aria-label={`Ver ${k + 1} de ${n}`}/>)}
      <small>Desliza o toca para girar</small></div>}
  </div>
}

/** MANTENER PULSADO PARA AMPLIAR (Manu, 1 ene), para la entrada de cine: mientras se aprieta se ve
    en grande; al soltar vuelve. Un toque normal hace lo suyo (abrir lo siguiente). */
export function Pulsar({ children }: { children: React.ReactNode }) {
  const [largo, setLargo] = useState(false)
  const p = useRef<{ t: any, x: number, y: number, largo: boolean } | null>(null)
  const suelta = () => { const q = p.current; if (!q) return; clearTimeout(q.t); if (q.largo) setLargo(false) }
  return <div className={`tk-pulsar${largo ? ' largo' : ''}`}
    onPointerDown={e => { const q = { t: 0 as any, x: e.clientX, y: e.clientY, largo: false }; q.t = setTimeout(() => { q.largo = true; setLargo(true) }, 260); p.current = q }}
    onPointerMove={e => { const q = p.current; if (q && !q.largo && Math.hypot(e.clientX - q.x, e.clientY - q.y) > 8) clearTimeout(q.t) }}
    onPointerUp={suelta} onPointerCancel={suelta} onPointerLeave={suelta} onContextMenu={e => e.preventDefault()}
    onClickCapture={e => { if (p.current?.largo) { e.preventDefault(); e.stopPropagation(); p.current = null } }}>{children}</div>
}
