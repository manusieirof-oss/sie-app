'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { PROGRESIONES } from '@/lib/sistemas'
import dynamic from 'next/dynamic'
import { avisarGuia } from '@/lib/guiaEventos'
// El cuerpo 3D (three.js) se carga aparte, para no frenar la entrada.
const MapaCalorMini = dynamic(() => import('@/components/MapaCalorMini'), { ssr: false })

// ---------------------------------------------------------------------------
// ¿CON QUÉ LO MONTAMOS?
//
// EL SITIO ÚNICO PARA MONTAR. Se llega igual desde el torno y desde «+ Nueva sesión» de
// su ficha, y hay tres maneras de hacerlo, una al lado de otra. Tocar una ya lleva a su
// montaje, sin "Seguir".
//   · Con sus datos: el mapa de calor (lo que ha trabajado, sus objetivos como una capa
//     más, el % por zona e intención) y se monta solo. Un ciclo aquí son sus fases.
//   · Por objetivos, a mano: el banco de siempre (sus objetivos y lo que ya los trabaja);
//     ahí se elige si es un ciclo o una sesión.
//   · Libre, a mano: el editor de sesión de la ficha, desde cero. Solo sesiones sueltas.
// Lo que llegó en la URL (modo, progresión, fecha fin) se pasa tal cual al siguiente.
// ---------------------------------------------------------------------------

const CALOR_LISTO = true   // se enciende cuando esté el montaje con el mapa de calor
type Via = 'bib' | 'calor' | 'libre'

export default function OrigenPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const sp = useSearchParams()
  const pid = params.id
  const [nombre, setNombre] = useState('')
  const [yendo, setYendo] = useState<Via | null>(null)
  // Desde la ficha: «Atrás» vuelve a la ficha, no al torno.
  const desdeFicha = sp.get('desde') === 'ficha'
  // Sus objetivos abiertos (lo logrado no se programa), para las bolas de la biblioteca.
  const [objetivos, setObjetivos] = useState<string[] | null>(null)
  const modo = sp.get('modo') || 'sesion'
  const prog = sp.get('prog') || ''
  const fin = sp.get('fin') || ''

  useEffect(() => {
    supabase.from('pacientes').select('nombre,apellidos,nombre_clinica').eq('id', pid).maybeSingle()
      .then(({ data: p }) => setNombre((p?.nombre_clinica || `${p?.nombre || ''} ${p?.apellidos || ''}`).trim()))
    supabase.from('pacientes_objetivos').select('logrado,nombre,objetivos(nombre)').eq('paciente_id', pid)
      .then(({ data }) => setObjetivos((data || []).filter((r: any) => !r.logrado && r.objetivos).map((r: any) => r.nombre || r.objetivos.nombre)))
  }, [pid])

  const que = modo === 'ciclo'
    ? `Un ciclo · ${PROGRESIONES.find(p => p.valor === prog)?.nombre || ''}${fin ? ` hasta el ${new Date(fin + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : ''}`
    : 'Una sesión'

  function ir(via: Via) {
    if (via === 'calor' && !CALOR_LISTO) return
    setYendo(via)
    // Biblioteca: vuelve al torno a elegir ciclo o sesión. Mapa de calor: directo a la mesa.
    // Libre: su ficha con el editor de sesión ya abierto (nueva=1).
    const destino = via === 'bib' ? `/torno?elegir=${pid}` : via === 'calor' ? `/torno/${pid}/calor` : `/pacientes/${pid}?tab=entreno&nueva=1`
    setTimeout(() => router.push(destino), 300)
  }

  const boton = (via: Via, ic: string, titulo: string, texto: string, dibujo: React.ReactNode, listo = true) => (
    <button type="button" onClick={() => { if (via === 'bib') avisarGuia('torno-origen'); ir(via) }} disabled={!listo}
      data-guia={'origen-' + via} className="origen-b"
      style={{ fontFamily: 'inherit', textAlign: 'left', cursor: listo ? 'pointer' : 'default', padding: 26, borderRadius: 24,
        background: '#fff', border: '1.5px solid var(--bd)', minHeight: 'min(62vh, 520px)', display: 'flex', flexDirection: 'column',
        opacity: yendo && yendo !== via ? .35 : 1, transform: yendo === via ? 'scale(1.02)' : 'none', transition: 'all .25s' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ width: 46, height: 46, borderRadius: 14, display: 'grid', placeItems: 'center', background: 'var(--gl)', color: 'var(--gd)' }}><Ic name={ic} size={22}/></span>
        <span style={{ fontSize: 22, fontWeight: 600, color: 'var(--n)' }}>{titulo}</span>
        {!listo && <span style={{ marginLeft: 'auto', fontSize: 11, padding: '3px 10px', borderRadius: 99, background: 'var(--bl)', color: 'var(--gr)' }}>En preparación</span>}
      </div>
      <div style={{ fontSize: 14, color: 'var(--gr)', marginTop: 10, lineHeight: 1.5, maxWidth: 420 }}>{texto}</div>
      <div style={{ flex: 1, position: 'relative', marginTop: 16, minHeight: 220 }}>{dibujo}</div>
    </button>
  )

  return (
    <div>
      <style>{`.origen-b:not(:disabled):hover{border-color:var(--g)!important;box-shadow:0 10px 30px rgba(90,150,158,.2)}`}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <button className="btn btn-t btn-sm" onClick={() => router.push(desdeFicha ? `/pacientes/${pid}?tab=entreno` : '/torno')}>{desdeFicha ? '← Su ficha' : '← Torno'}</button>
        <div style={{ flex: 1 }}/>
        <span style={{ fontSize: 16, fontWeight: 600 }}>{nombre}</span>
      </div>
      <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--grl)', marginBottom: 14, letterSpacing: '.04em', textTransform: 'uppercase' }}>¿Cómo lo montamos?</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 20 }}>
        {boton('calor', 'progreso', 'Con sus datos', 'Lo que ha trabajado y sus objetivos en el mapa de calor: pones el % por zona e intención y se monta solo. Luego lo retocas. Para un ciclo, por fases.', <MapaCalorMini pacienteId={pid}/>, CALOR_LISTO)}
        {boton('bib', 'objetivo', 'Por objetivos, a mano', 'Eliges sus objetivos y salen los ciclos, sesiones y ejercicios de la biblioteca que ya los trabajan. Tú eliges qué entra.', <Bolas nombres={objetivos}/>)}
        {boton('libre', 'editar', 'Libre, a mano', 'El editor de sesión de su ficha, desde cero: partes, ejercicios y series como quieras. Una sesión suelta.', <Hoja/>)}
      </div>
    </div>
  )
}

/**
 * SUS OBJETIVOS, FLOTANDO Y REBOTANDO dentro de la tarjeta. Si tiene objetivos abiertos
 * salen con su nombre; si no, bolas sin nombre. Cada bola va a su ritmo y rebota en los
 * bordes; se mueve sola (requestAnimationFrame) y se para si la pestaña no se ve.
 */
function Bolas({ nombres }: { nombres: string[] | null }) {
  const caja = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const lista = nombres && nombres.length ? nombres.slice(0, 9) : Array.from({ length: 7 }, () => '')
  const tam = lista.map((_, i) => (nombres && nombres.length ? 92 : 70) - (i % 4) * 10)
  useEffect(() => {
    const el = caja.current; if (!el) return
    let W = el.clientWidth, H = el.clientHeight
    const b = lista.map((_, i) => ({
      x: Math.random() * Math.max(1, W - tam[i]), y: Math.random() * Math.max(1, H - tam[i]),
      vx: (Math.random() < .5 ? -1 : 1) * (14 + Math.random() * 16), vy: (Math.random() < .5 ? -1 : 1) * (12 + Math.random() * 14),
      f: Math.random() * 6.28,
    }))
    let raf = 0, antes = performance.now()
    const paso = (t: number) => {
      raf = requestAnimationFrame(paso)
      const dt = Math.min(.05, (t - antes) / 1000); antes = t
      if (document.hidden) return
      W = el.clientWidth; H = el.clientHeight
      b.forEach((p, i) => {
        const s = tam[i]
        p.x += p.vx * dt; p.y += p.vy * dt
        if (p.x < 0) { p.x = 0; p.vx = Math.abs(p.vx) } else if (p.x > W - s) { p.x = W - s; p.vx = -Math.abs(p.vx) }
        if (p.y < 0) { p.y = 0; p.vy = Math.abs(p.vy) } else if (p.y > H - s) { p.y = H - s; p.vy = -Math.abs(p.vy) }
        // Un leve latido, como si flotara.
        const e = 1 + .04 * Math.sin(t / 700 + p.f)
        const d = refs.current[i]; if (d) d.style.transform = `translate(${p.x}px, ${p.y}px) scale(${e})`
      })
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [lista.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={caja} style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {lista.map((n, i) => (
        <div key={i} ref={d => { refs.current[i] = d }}
          style={{ position: 'absolute', left: 0, top: 0, width: tam[i], height: tam[i], borderRadius: '50%', display: 'grid', placeItems: 'center',
            textAlign: 'center', padding: 8, fontSize: 11, lineHeight: 1.2, color: 'var(--gd)', border: '1.5px solid #cfe2e4',
            background: 'radial-gradient(circle at 35% 30%, #fff, var(--gl))', boxShadow: '0 6px 16px rgba(90,150,158,.15)', willChange: 'transform' }}>
          {n}
        </div>
      ))}
    </div>
  )
}

/** EL DIBUJO DEL EDITOR LIBRE: una hoja con sus partes y unas líneas de ejercicios. */
function Hoja() {
  const partes: [string, number][] = [['Calentamiento', 2], ['Parte principal', 4], ['Vuelta a la calma', 2]]
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ width: 'min(260px, 90%)', background: '#fff', border: '1.5px solid var(--bd)', borderRadius: 14, padding: '14px 16px', boxShadow: '0 10px 26px rgba(38,40,37,.08)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {partes.map(([n, k]) => (
          <div key={n}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--gd)', marginBottom: 5 }}>{n}</div>
            {Array.from({ length: k }, (_, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
                <span style={{ width: 18, height: 18, borderRadius: 5, background: 'var(--gl)' }}/>
                <span style={{ height: 6, borderRadius: 3, background: 'var(--bl)', width: `${45 + ((i * 23 + n.length * 7) % 40)}%` }}/>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
