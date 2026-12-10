'use client'
/* EL MÓVIL COMO INCLINÓMETRO. Para lo que la cámara mide mal (las rotaciones): el móvil o la
   tablet, apoyado en el segmento que se mueve, mide cuánto ha girado desde la posición de
   inicio con su giroscopio y su acelerómetro. Se pone a cero al empezar, se hace el movimiento
   y se apunta el máximo. Sirve en iPhone, iPad y casi todos los Android (en iPhone pide permiso). */
import { useEffect, useRef, useState } from 'react'
import type { PorLado } from '@/components/CamaraTest'

type Q = [number, number, number, number] // w, x, y, z
const R = Math.PI / 180
/** Orientación del aparato (alpha, beta, gamma: orden Z-X'-Y'') como cuaternión. */
function cuaternion(a: number, b: number, g: number): Q {
  const [cz, sz] = [Math.cos(a * R / 2), Math.sin(a * R / 2)]
  const [cx, sx] = [Math.cos(b * R / 2), Math.sin(b * R / 2)]
  const [cy, sy] = [Math.cos(g * R / 2), Math.sin(g * R / 2)]
  return [cx * cy * cz - sx * sy * sz, sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz + sx * sy * cz]
}
/** Cuánto ha girado (en grados) entre dos orientaciones, sea cual sea el eje. */
const giro = (p: Q, q: Q) => 2 * Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3]))) / R

/** Dónde se pone el móvil, según el ítem y el test. */
function consejo(test: string, item: string) {
  const t = (test + ' ' + item).toLowerCase()
  if (t.includes('cervical')) return t.includes('rotación')
    ? 'Sujeta el móvil plano sobre la frente. Mejor tumbado boca arriba: así el giro es hacia la camilla y la medida es más exacta.'
    : 'Sujeta el móvil de canto sobre la sien o la frente, siguiendo el movimiento de la cabeza.'
  if (t.includes('hombro')) return t.includes('rotación')
    ? 'Apoya el móvil a lo largo del antebrazo (codo a 90°). Que gire con el antebrazo.'
    : 'Apoya el móvil a lo largo del brazo, por encima del codo.'
  if (t.includes('cadera')) return t.includes('rotación')
    ? 'Apoya el móvil a lo largo de la tibia, por delante de la pierna (rodilla a 90°).'
    : 'Apoya el móvil a lo largo del muslo.'
  if (t.includes('rodilla') || t.includes('tobillo')) return 'Apoya el móvil a lo largo de la tibia.'
  if (t.includes('codo') || t.includes('muñeca')) return 'Apoya el móvil a lo largo del antebrazo.'
  if (t.includes('tronco')) return 'Apoya el móvil plano sobre el esternón o la espalda alta.'
  return 'Apoya el móvil sobre el segmento que se mueve, sin que resbale.'
}

const LADOS = [{ k: 'derecho', t: 'Derecho' }, { k: 'izquierdo', t: 'Izquierdo' }]

export default function MovilTest({ test, accion, onCerrar }: {
  test: any, accion: { texto: string, hacer: (r: PorLado) => void }, onCerrar: () => void
}) {
  const lateral = test?.tipo_lado === 'lateral'
  const lados = lateral ? LADOS : [{ k: 'bilateral', t: '' }]
  // Los ítems que son números (grados): los de marcar sí/no no se miden con el móvil.
  const todos: any[] = test?.items || []
  const conGrados = todos.filter(i => i?.regla === 'medir' || /°|grad/i.test(String(i?.unidad || '')))
  const items = conGrados.length ? conGrados : todos
  const [itemSel, setItemSel] = useState<string>(items.find(i => /rotaci/i.test(i?.nombre))?.nombre || items[0]?.nombre || '')
  const [lado, setLado] = useState(lados[0].k)
  const [res, setRes] = useState<Record<string, number>>({})   // `${item}|${lado}`
  const [estado, setEstado] = useState<'pedir' | 'esperando' | 'ok' | 'sin'>('pedir')
  const [ahora, setAhora] = useState<number | null>(null)
  const [max, setMax] = useState<number | null>(null)
  const g = useRef({ q: null as Q | null, cero: null as Q | null, max: 0, ult: [] as number[], llego: false })

  useEffect(() => () => window.removeEventListener('deviceorientation', alMover), [])

  function alMover(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return
    const s = g.current
    s.llego = true
    s.q = cuaternion(e.alpha ?? 0, e.beta, e.gamma)
    if (!s.cero) return
    // Media de las últimas lecturas: quita los saltos del sensor.
    s.ult.push(giro(s.cero, s.q)); if (s.ult.length > 5) s.ult.shift()
    const v = s.ult.reduce((a, b) => a + b, 0) / s.ult.length
    if (v > s.max) s.max = v
    setAhora(Math.round(v)); setMax(Math.round(s.max))
  }

  async function activar() {
    try {
      const DO: any = (window as any).DeviceOrientationEvent
      if (!DO) { setEstado('sin'); return }
      if (typeof DO.requestPermission === 'function') {
        const p = await DO.requestPermission()
        if (p !== 'granted') { setEstado('sin'); return }
      }
      window.addEventListener('deviceorientation', alMover)
      setEstado('esperando')
      setTimeout(() => setEstado(e => g.current.llego ? 'ok' : e === 'esperando' ? 'sin' : e), 1500)
      const mira = setInterval(() => { if (g.current.llego) { setEstado('ok'); clearInterval(mira) } }, 150)
      setTimeout(() => clearInterval(mira), 1600)
    } catch { setEstado('sin') }
  }

  function cero() {
    const s = g.current
    if (!s.q) return
    s.cero = s.q; s.max = 0; s.ult = []
    setAhora(0); setMax(0)
    try { navigator.vibrate?.(60) } catch {}
  }

  function apuntar() {
    if (max == null || !g.current.cero) return
    const nuevos = { ...res, [`${itemSel}|${lado}`]: max }
    setRes(nuevos)
    g.current.cero = null; setAhora(null); setMax(null)
    // Lo siguiente: el otro lado del mismo ítem, o el siguiente ítem sin hacer.
    const pend = items.flatMap(i => lados.map(l => ({ i: i.nombre, l: l.k }))).filter(p => nuevos[`${p.i}|${p.l}`] == null)
    const otro = pend.find(p => p.i === itemSel) || pend[0]
    if (otro) { setItemSel(otro.i); setLado(otro.l) }
  }

  function llevar() {
    const out: PorLado = {}
    for (const l of lados) {
      const its = items.filter(i => res[`${i.nombre}|${l.k}`] != null).map(i => ({ nombre: i.nombre, valor: String(res[`${i.nombre}|${l.k}`]), marcado: false }))
      if (its.length) out[l.k] = { items: its, obs: 'Medido con el móvil (inclinómetro)' }
    }
    accion.hacer(out)
  }

  const btn = (on = false): React.CSSProperties => ({ border: 0, borderRadius: 99, padding: '9px 15px', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', background: on ? '#3E7179' : '#E8E7E1', color: on ? '#fff' : '#333' })
  const hechos = Object.keys(res).length

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap-reverse', gap: 12, alignItems: 'flex-end' }}>
      {/* LA LISTA: qué ítems hay y lo ya medido en cada lado. */}
      <div style={{ flex: '1 1 220px', maxWidth: 320, background: '#fff', border: '1px solid #E4E0D6', borderRadius: 12, padding: 10, alignSelf: 'flex-start' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#3E7179', textTransform: 'uppercase', letterSpacing: .5, marginBottom: 6 }}>Qué medir</div>
        <div style={{ display: 'grid', gap: 4 }}>
          {items.map(i => (
            <div key={i.nombre} style={{ padding: '6px 7px', borderRadius: 8, background: i.nombre === itemSel ? '#EBF4F5' : 'transparent', border: i.nombre === itemSel ? '1px solid #5FAEB9' : '1px solid transparent' }}>
              <button onClick={() => { setItemSel(i.nombre); g.current.cero = null; setAhora(null); setMax(null) }}
                style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: '#2A3B3D', textAlign: 'left', width: '100%' }}>{i.nombre}</button>
              <div style={{ display: 'flex', gap: 8, fontSize: 12, marginTop: 2 }}>
                {lados.map(l => { const v = res[`${i.nombre}|${l.k}`]; return (
                  <span key={l.k} style={{ color: v != null ? '#2F6B4F' : '#9CA3AF', fontWeight: v != null ? 700 : 400 }}>{l.t ? `${l.t.slice(0, 3)}. ` : ''}{v != null ? `✓ ${v}°` : 'pendiente'}</span>
                ) })}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
          <button style={{ ...btn(true), background: '#2F6B4F' }} disabled={!hechos} onClick={llevar}>✓ {accion.texto}</button>
          <button style={btn()} onClick={onCerrar}>Cancelar</button>
        </div>
      </div>

      {/* LA MEDIDA */}
      <div style={{ flex: '999 1 420px', minWidth: 0, background: '#fff', border: '1px solid #E4E0D6', borderRadius: 12, padding: 16, fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>{itemSel}{lateral ? ` · lado ${lado}` : ''}</div>
        {lateral && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            {lados.map(l => <button key={l.k} style={btn(lado === l.k)} onClick={() => { setLado(l.k); g.current.cero = null; setAhora(null); setMax(null) }}>{l.t}</button>)}
          </div>
        )}
        <div style={{ fontSize: 14, color: '#4A4C49', marginBottom: 12 }}>📱 {consejo(test?.nombre || '', itemSel)}</div>

        {estado !== 'ok' ? (
          <div>
            {estado === 'sin'
              ? <div style={{ fontSize: 14, color: '#B05A5A' }}>Este aparato no da el sensor de giro (o no se ha dado permiso). Hazlo desde el móvil o la tablet, y si pregunta, pulsa «Permitir».</div>
              : <button style={{ ...btn(true), fontSize: 16, padding: '12px 22px' }} onClick={activar}>{estado === 'esperando' ? 'Conectando…' : 'Empezar (activar el sensor)'}</button>}
          </div>
        ) : (
          <div>
            <ol style={{ fontSize: 13.5, color: '#4A4C49', margin: '0 0 12px', paddingLeft: 20 }}>
              <li>Con el móvil colocado y en la posición de inicio, pulsa <b>Cero</b>.</li>
              <li>Haz el movimiento hasta el final y vuelve.</li>
              <li>Pulsa <b>Apuntar</b>: se guarda el máximo.</li>
            </ol>
            <div style={{ display: 'flex', gap: 24, alignItems: 'flex-end', marginBottom: 14 }}>
              <div><div style={{ fontSize: 12, color: '#6B6D6A' }}>Ahora</div><div style={{ fontSize: 56, fontWeight: 700, lineHeight: 1, color: '#2A3B3D' }}>{ahora != null ? `${ahora}°` : '—'}</div></div>
              <div><div style={{ fontSize: 12, color: '#6B6D6A' }}>Máximo</div><div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1, color: '#2F6B4F' }}>{max != null ? `${max}°` : '—'}</div></div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button style={{ ...btn(true), fontSize: 18, padding: '14px 28px' }} onClick={cero}>{g.current.cero ? '↺ Cero otra vez' : '⊙ Cero'}</button>
              <button style={{ ...btn(true), background: '#2F6B4F', fontSize: 18, padding: '14px 28px' }} disabled={!g.current.cero || !max} onClick={apuntar}>✓ Apuntar {max ? `${max}°` : ''}</button>
            </div>
            <div style={{ fontSize: 12, color: '#6B6D6A', marginTop: 10 }}>Que el móvil no resbale ni se gire sobre la piel: el número es lo que gira el móvil.</div>
          </div>
        )}
      </div>
    </div>
  )
}
