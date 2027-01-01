'use client'
import { useEffect, useRef, useState } from 'react'
import type { AnimEjercicio } from '@/lib/anim3d/tipos'
import type { Visor, Vista, Acabado } from '@/lib/anim3d/motor'
import { MOVIMIENTOS } from '@/lib/anim3d/movimientos'
import { adaptarAnimacion, type Prescripcion } from '@/lib/anim3d/adaptar'

/**
 * Visor 3D de un ejercicio: el cuerpo lo hace en bucle mientras la cámara da la
 * vuelta y parpadean los músculos que trabaja. Se puede arrastrar para girarlo.
 *
 * `foto`: si el ejercicio tiene foto, sale en pequeño en una esquina para poder
 * comparar la animación con la foto real (y corregir el movimiento si no cuadra).
 *
 * El motor (three.js) se carga al montar: no entra en el primer render de la página.
 */
/** El logo del centro, una vez por página (Ajustes › Clínica · clinica_logo). */
let logoPedido: Promise<string | null> | null = null
function logoCentro(): Promise<string | null> {
  return logoPedido ||= (async () => {
    const { supabase } = await import('@/lib/supabase')
    const { data } = await supabase.from('ajustes').select('valor').eq('clave', 'clinica_logo').maybeSingle()
    return (data as any)?.valor || null
  })().catch(() => null)
}
/** Lo programado, en palabras cortas para las chapas: solo lo que se aparta de lo normal y la ejecución. */
// EL LADO CON SU DIBUJO (dos brazos): bilateral, los dos a la vez; unilateral, uno solo;
// alterno, uno y luego el otro. Antes eran emojis que según el móvil salían distintos.
function IconoLado({ tipo }: { tipo: 'bi' | 'uni' | 'alt' }) {
  const lleno = '#fff', vacio = 'rgba(255,255,255,.35)'
  return <svg viewBox="0 0 24 16" width="13" height="9" aria-hidden style={{ flexShrink: 0 }}>
    <rect x="3" y="2" width="6" height="12" rx="3" fill={tipo === 'uni' ? vacio : lleno}/>
    <rect x="15" y="2" width="6" height="12" rx="3" fill={lleno}/>
    {tipo === 'alt' && <path d="M8 8h8M13.5 5.5 16 8l-2.5 2.5M10.5 5.5 8 8l2.5 2.5" stroke="#1F4A50" strokeWidth="1.6" fill="none" strokeLinecap="round"/>}
  </svg>
}
/* CÓMO SE HACE, BIEN VISIBLE (Manu, 1 ene): pastillas de color con la palabra en mayúsculas
   y el ritmo en pequeño: el lado, la ejecución y el estímulo (con las repes en reserva). */
type Chapa = { t: string, sub?: string, c: string, ico?: React.ReactNode }
function textosPrescripcion(p?: Prescripcion | null): Chapa[] {
  if (!p) return []
  const n = (x?: string | null) => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const out: Chapa[] = []
  const l = n(p.lado)
  if (/altern/.test(l)) out.push({ t: 'Alterno', sub: 'un lado y otro', c: '#5A969E', ico: <IconoLado tipo="alt"/> })
  else if (/unilateral/.test(l)) out.push({ t: 'Unilateral', sub: 'con un lado', c: '#5A969E', ico: <IconoLado tipo="uni"/> })
  else if (/bilateral/.test(l)) out.push({ t: 'Bilateral', sub: 'los dos', c: '#5A969E', ico: <IconoLado tipo="bi"/> })
  const r = n(p.regimen)
  if (/isometric/.test(r)) out.push({ t: 'Isométrico', sub: 'aguanta', c: '#2E86C1' })
  else if (/excentric/.test(r)) out.push({ t: 'Excéntrico', sub: 'baja 7 s', c: '#D9822B' })
  else if (/explosiv/.test(r)) out.push({ t: 'Explosivo', sub: 'con fuerza', c: '#C0392B' })
  else if (/pliometric/.test(r)) out.push({ t: 'Pliométrico', sub: 'rápido', c: '#8E44AD' })
  else if (/concentric/.test(r)) out.push({ t: 'Concéntrico', sub: 'baja 3 s · sube 1', c: '#2E7D6B' })
  if (p.agarre) out.push({ t: 'Agarre ' + String(p.agarre).toLowerCase(), c: '#5E6B69' })
  if (p.estimulo) out.push({ t: p.estimulo, sub: p.reserva || undefined, c: '#B8891A' })
  return out
}
/** Sin iconos de móvil en los textos del movimiento (Manu, 1 ene). */
const quitarEmojis = (t: string) => (t || '').replace(/[\u2190-\u21FF\u2300-\u23FF\u2460-\u27BF\u2B00-\u2BFF\uFE0F\u200D]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDEFF]/g, '').replace(/\s+/g, ' ').trim()
const VISTAS: [Vista, string][] = [['giro', '360°'], ['lado', 'Lateral'], ['frente', 'Frontal'], ['arriba', 'Arriba']]
const ACABADOS: [Acabado, string][] = [['corporativo', 'Verde'], ['blanco', 'Blanco'], ['cristal', 'Cristal']]

export default function Animacion3D({ anim, foto, alto = 420, musculos = true, limpio = false, prescripcion, logoUrl }: {
  anim: AnimEjercicio
  /** Lado, ejecución y agarre prescritos: el muñeco lo hace así (ver lib/anim3d/adaptar). */
  prescripcion?: Prescripcion | null
  /** El logo del centro ya conocido (la app de clientes no puede leer Ajustes): sin él, se busca. */
  logoUrl?: string | null
  foto?: string | null
  alto?: number
  musculos?: boolean
  /** Solo la figura moviéndose (el cromo de la Biblioteca): sin la botonera de vistas y
      colores, sin la foto pequeña y sin los músculos, que allí ya salen en otro sitio.
      Se gira arrastrando. */
  limpio?: boolean
}) {
  const caja = useRef<HTMLDivElement>(null)
  const visor = useRef<Visor | null>(null)
  const faseEl = useRef<HTMLDivElement>(null), repsEl = useRef<HTMLElement>(null), progEl = useRef<HTMLElement>(null)
  const [listo, setListo] = useState(false)
  const [error, setError] = useState('')
  const [vista, setVista] = useState<Vista>('giro')
  const [acabado, setAcabado] = useState<Acabado>('corporativo')
  const [pausa, setPausa] = useState(false)
  const [lento, setLento] = useState(false)
  const [solo, setSolo] = useState<string | null>(null)
  const [fotoGrande, setFotoGrande] = useState(false)
  const [logo, setLogo] = useState<string | null>(null)

  const chipsPresc = textosPrescripcion(prescripcion)
  const def = MOVIMIENTOS[anim.mov]
  const animacion = def ? adaptarAnimacion(def.crear(anim.p || {}), prescripcion) : null
  const clave = JSON.stringify([anim, prescripcion || null])

  // Montar el visor una vez.
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const { crearVisor } = await import('@/lib/anim3d/motor')
        if (!vivo || !caja.current) return
        const v = await crearVisor(caja.current, {
          // Fase, repeticiones y barra se pintan a mano: van a 60 fps y no deben re-renderizar React.
          fase: t => { const x = quitarEmojis(t); if (faseEl.current && faseEl.current.textContent !== x) { faseEl.current.textContent = x; faseEl.current.style.opacity = x ? '1' : '0' } },
          rep: n => { if (repsEl.current) repsEl.current.textContent = String(Math.max(0, n)) },
          progreso: u => { if (progEl.current) progEl.current.style.width = (u * 100) + '%' },
        })
        if (!vivo) { v.destruir(); return }
        visor.current = v; setListo(true)
        // El logo del centro (Ajustes › Clínica), en el suelo del estudio.
        if (logoUrl !== undefined) setLogo(logoUrl); else logoCentro().then(u => { if (vivo) setLogo(u) })
      } catch (e: any) { setError(e?.message || 'No se pudo cargar la animación') }
    })()
    return () => { vivo = false; visor.current?.destruir(); visor.current = null }
  }, [])

  // Cambiar de ejercicio (o de parámetros) sin rehacer el visor.
  useEffect(() => {
    if (listo && visor.current && animacion) { visor.current.poner(animacion); setSolo(null); visor.current.soloMusculo(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, clave])

  if (!animacion) return null
  const btn = (on: boolean): React.CSSProperties => ({
    fontFamily: 'inherit', fontSize: 12, padding: '5px 10px', borderRadius: 99, border: 0, cursor: 'pointer',
    background: on ? 'var(--g)' : 'rgba(255,255,255,.92)', color: on ? '#fff' : 'var(--n)',
  })
  return (
    <div>
      <div ref={caja} style={{ position: 'relative', width: '100%', height: alto, borderRadius: 10, overflow: 'hidden', touchAction: 'none', cursor: 'grab',
        // ESTUDIO BLANCO PERLA: el fondo se funde con el suelo (ver motor · estudio).
        background: 'radial-gradient(ellipse at 50% 42%,#FFFFFF 0%,#F8F7F3 45%,#EEECE6 80%,#E6E3DC 100%)', border: '1px solid var(--bd)', isolation: 'isolate' }}>
        {/* EL LOGO DEL CENTRO COMO RÓTULO DE NEÓN en la pared, a la derecha (por debajo del contador de
            repeticiones, que va en la esquina) y en el verde
            del centro: el logo en blanco con su resplandor. Detrás del muñeco (el lienzo es transparente). */}
        {logo && <img src={logo} alt="" aria-hidden style={{ position: 'absolute', right: '6%', top: '20%', width: '20%', maxHeight: '16%', objectFit: 'contain', zIndex: -1, pointerEvents: 'none',
          filter: 'brightness(0) invert(1) drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 5px #5A969E) drop-shadow(0 0 12px #5A969E) drop-shadow(0 0 26px #3E7179)' }} />}
        {!listo && !error && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--grl)' }}>Cargando animación…</div>}
        {error && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--grl)', padding: 20, textAlign: 'center' }}>{error}</div>}
        <div style={{ position: 'absolute', right: 12, top: 10, textAlign: 'right', pointerEvents: 'none' }}>
          <b ref={repsEl} style={{ fontSize: 24, color: 'var(--gd)', lineHeight: 1 }}>0</b>
          <div style={{ fontSize: 11, color: 'var(--grl)' }}>repeticiones</div>
        </div>
        {foto && !limpio && (
          // La foto real del ejercicio, para comparar. Tocando se agranda.
          <img src={foto} alt="" onClick={() => setFotoGrande(g => !g)} onPointerDown={e => e.stopPropagation()}
            style={{ position: 'absolute', left: 10, top: 10, width: fotoGrande ? '46%' : 74, aspectRatio: '1', objectFit: 'cover', borderRadius: 8,
              border: '2px solid #fff', boxShadow: '0 2px 8px rgba(0,0,0,.15)', cursor: 'zoom-in', transition: 'width .2s', zIndex: 2 }} title="Foto del ejercicio: toca para agrandar" />
        )}
        {/* EL CONSEJO DEL MOVIMIENTO: cabe siempre en la pantalla (en dos líneas si hace falta). */}
        <div ref={faseEl} style={{ position: 'absolute', left: '50%', bottom: limpio ? 12 : 48, transform: 'translateX(-50%)', background: 'rgba(255,255,255,.94)', padding: '6px 14px',
          borderRadius: 14, fontSize: 13.5, fontWeight: 700, color: 'var(--gd)', pointerEvents: 'none', whiteSpace: 'normal', textAlign: 'center', width: 'max-content', maxWidth: 'calc(100% - 24px)',
          lineHeight: 1.25, boxShadow: '0 2px 8px rgba(0,0,0,.08)', transition: 'opacity .2s', zIndex: 2 }} />
        {/* CÓMO SE HACE HOY, arriba a la izquierda (zona libre): lado, ejecución con su ritmo y
            agarre, según lo programado. El muñeco ya lo hace así (lib/anim3d/adaptar). */}
        {/* Pequeñas para el móvil (Manu, 1 ene: «tapan la imagen»): una línea cada una. */}
        {chipsPresc.length > 0 && <div style={{ position: 'absolute', left: 8, top: 8, display: 'grid', gap: 3, justifyItems: 'start', pointerEvents: 'none', zIndex: 1, maxWidth: '58%' }}>
          {chipsPresc.map((c, i) => <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 7px', borderRadius: 6, background: c.c, color: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.15)', lineHeight: 1.2, whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden' }}>
            {c.ico}<b style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.05em', textTransform: 'uppercase' }}>{c.t}</b>{c.sub && <small style={{ fontSize: 9, opacity: .9, overflow: 'hidden', textOverflow: 'ellipsis' }}>· {c.sub}</small>}</span>)}
        </div>}
        {!limpio && <div onPointerDown={e => e.stopPropagation()} style={{ position: 'absolute', left: 8, right: 8, bottom: 10, display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
          {VISTAS.map(([k, l]) => <button key={k} type="button" style={btn(vista === k)} onClick={() => { setVista(k); visor.current?.vista(k) }}>{l}</button>)}
          <span style={{ width: 6 }} />
          {ACABADOS.map(([k, l]) => <button key={k} type="button" style={btn(acabado === k)} onClick={() => { setAcabado(k); visor.current?.acabado(k) }}>{l}</button>)}
          <span style={{ width: 6 }} />
          <button type="button" style={btn(pausa)} onClick={() => { visor.current?.pausa(!pausa); setPausa(!pausa) }}>{pausa ? '▶ Seguir' : '❚❚ Pausa'}</button>
          <button type="button" style={btn(lento)} onClick={() => { visor.current?.velocidad(lento ? 1 : .5); setLento(!lento) }}>Lento</button>
        </div>}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, background: 'rgba(62,113,121,.12)' }}>
          <i ref={progEl} style={{ display: 'block', height: '100%', width: 0, background: 'var(--gd)' }} />
        </div>
      </div>
      {musculos && !limpio && (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 7, alignItems: 'center' }}>
          <span style={{ fontSize: 11.5, color: 'var(--grl)' }}>Trabaja:</span>
          {animacion.musculos.map(([id, nom], i) => (
            <button key={id} type="button" onClick={() => { const n = solo === id ? null : id; setSolo(n); visor.current?.soloMusculo(n) }}
              style={{ fontFamily: 'inherit', fontSize: 11.5, padding: '3px 9px', borderRadius: 99, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                border: `1px solid ${solo === id ? '#D4A24E' : 'var(--bd)'}`, background: solo === id ? '#FBF1DC' : 'var(--w)', color: 'var(--n)' }}>
              <i style={{ width: 7, height: 7, borderRadius: '50%', background: '#D4A24E', opacity: i < 2 ? 1 : .5 }} />{nom}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
