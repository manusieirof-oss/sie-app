'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { normalizar } from '@/lib/texto'
import { categoriaDe, CATEGORIAS_ETIQUETA } from '@/lib/etiquetas'
import { MUS_RIG } from '@/lib/mapaTrabajo'
import IconoEtiqueta from './IconoEtiqueta'
import { anatomiaDe } from './TrabajoEjercicio'
import type { CuerpoFiltro3D, Proyeccion } from '@/lib/anim3d/cuerpoFiltro'

// ---------------------------------------------------------------------------
// EL FILTRO DE LA BIBLIOTECA, CON EL CUERPO EN 3D. Ocupa toda la pantalla con el
// fondo medio transparente: detrás se ven los ejercicios filtrándose mientras se
// eligen etiquetas. En el centro el cuerpo gira (Músculos o Articulaciones) con cada
// etiqueta junto a su zona: delante grande y nítida, detrás pequeña y transparente,
// y siempre escrita para leerse. El material, abajo con sus iconos. El resto de
// grupos, en pestañas a los lados. Sustituye a «Filtros» y «Zona».
// ---------------------------------------------------------------------------

type P3 = [number, number, number]
/* DÓNDE VA CADA ETIQUETA (coordenadas del cuerpo-rig: de pie, 90 de alto, delante +z).
   Las de los dos lados van en un lado: las de delante a un lado y las de detrás al otro,
   para que no se amontonen. */
const MUSCULOS: Record<string, P3> = {
  'maxilar': [0, 80, 6], 'cervical': [0, 75, -3.5], 'pectoral': [4, 65, 5.5], 'hombro': [9.5, 70, 1.5],
  'biceps': [11, 62, 2.8], 'braquioradial': [13, 50, 2], 'flexor de muneca': [13.8, 46, 2], 'flexor de dedos': [14.6, 43, 1.6],
  'dedos': [15.6, 38, 1], 'abdomen': [0, 53, 6], 'intercostales': [5.5, 58, 4], 'diafragma': [2, 58, 5.6],
  'psoas': [2.5, 45, 5], 'abductor - tfl': [6.8, 42, 1.5], 'sartorio': [4, 36, 4.2], 'cuadriceps': [5, 31, 4],
  'aductores': [1.8, 34, 1.8], 'tibial': [6.6, 14, 2.6], 'peroneos': [7.6, 14, 0], 'pie': [7, 1.5, 3.5],
  'trapecio': [-4, 72, -3.8], 'espalda': [-3, 56, -5.2], 'triceps': [-10.8, 62, -2.6], 'extensor de munecas': [-13.8, 47, -1.6],
  'extensor de dedos': [-14.6, 43, -1.2], 'gluteo': [-3, 43, -5.6], 'gluteo - piramidal': [-4.8, 39.5, -5.2],
  'isquiotibial': [-4, 30, -4.2], 'triceps sural': [-6.6, 14, -4.2], 'dorsal ancho': [-6, 60, -3.5],
}
const ARTICULACIONES: Record<string, P3> = {
  'maxilar': [3, 79, 4], 'cervical': [0, 74.5, -2.5], 'hombro': [9, 70.3, 0], 'escapular': [-6, 66, -4.5],
  'columna': [0, 58, -5.5], 'codo': [12.3, 54, -.7], 'muneca': [15, 41.2, .2], 'mano': [-15.6, 37, .5],
  'cadera': [5, 44, 1.5], 'rodilla': [6.45, 20.5, 2], 'tobillo': [-7, 3.8, 0], 'pie': [7, 1, 4.5],
}
const clave = (n: string) => normalizar(n).replace(/\s+/g, ' ').trim()

/* LA POSTURA DEL CUERPO según lo que se filtra (ángulos por hueso, como las animaciones:
   muslo negativo = hacia delante, rodilla positiva = doblar, raíz = todo el cuerpo). */
type PoseF = Record<string, [number, number, number]>
const par = (n: string, v: [number, number, number]): PoseF => ({ [n + 'D']: v, [n + 'I']: [v[0], -v[1], -v[2]] })
const POSTURAS: Record<string, PoseF> = {
  'sentado': { ...par('muslo', [-88, 0, 10]), ...par('pierna', [84, 0, 0]) },
  'supino': { raiz: [-90, 0, 0], ...par('brazo', [0, 0, 12]) },
  'prono': { raiz: [90, 0, 0], ...par('brazo', [0, 0, 12]) },
  'decubito lateral': { raiz: [0, 0, 90], ...par('muslo', [-25, 0, 0]), ...par('pierna', [35, 0, 0]) },
  'cuadrupedia': { raiz: [90, 0, 0], ...par('muslo', [-90, 0, 0]), ...par('pierna', [90, 0, 0]), ...par('pie', [80, 0, 0]), ...par('brazo', [-90, 0, 0]), ...par('mano', [-90, 0, 0]) },
  'arrodillado': { ...par('pierna', [90, 0, 0]), ...par('pie', [60, 0, 0]) },
  'caballero': { musloD: [-90, 0, 4], piernaD: [90, 0, 0], musloI: [0, 0, -4], piernaI: [90, 0, 0], pieI: [60, 0, 0] },
}
const APOYOS: Record<string, PoseF> = {
  'unipodal': { musloI: [-45, 0, 0], piernaI: [80, 0, 0] },
  'rodilla': POSTURAS['arrodillado'],
  'codos': { raiz: [90, 0, 0], ...par('brazo', [-90, 0, 0]), ...par('antebrazo', [-90, 0, 0]) },
  'mano': { raiz: [90, 0, 0], ...par('brazo', [-90, 0, 0]) },
}
/* EL AGARRE: el brazo hacia delante y el antebrazo girado como en cada agarre. */
const AGARRES: Record<string, number> = { 'prono': 90, 'supino': -90, 'neutro': 0 }
/* Y QUÉ ES CADA UNO, dicho junto a la mano (el muñeco no tiene dedos para enseñarlo). */
const QUE_AGARRE: Record<string, string> = {
  'prono': 'Palma hacia abajo (o hacia atrás)', 'supino': 'Palma hacia arriba (o hacia delante)',
  'neutro': 'Palmas enfrentadas, pulgar arriba', 'abierto': 'Manos más separadas que los hombros',
  'cerrado': 'Manos juntas o más cerca que los hombros', 'mixto': 'Una mano en prono y la otra en supino',
  'giratorio': 'La mano gira durante el movimiento', 'unilateral': 'Con una sola mano',
}
// El material, en una pestaña más (antes iba abajo y se comía la pantalla).
const LATERAL_IZQ = ['movimiento', 'posicion', 'apoyo', 'material']
const LATERAL_DER = ['agarre', 'patron', 'plano_eje', 'patologia']

export default function FiltroCuerpo({ etiquetas, ejercicios = [], valor, onChange, nResultado, onCerrar, titulo = 'Filtros', textoCerrar = 'Ver ejercicios', unidad = ['ejercicio', 'ejercicios'], pares }: {
  /** MOVIMIENTO DE CADA ARTICULACIÓN (ciclos): por cada articulación marcada se eligen aquí
      sus movimientos («Escápula · Retracción»), sin cambiar de pestaña. */
  pares?: { valor: Record<string, string[]>, onChange: (v: Record<string, string[]>) => void }
  etiquetas: any[], ejercicios?: any[], valor: string[], onChange: (v: string[]) => void
  /** Cuántos ejercicios salen; sin él (al poner etiquetas a un ejercicio) no se dice. */
  nResultado?: number, onCerrar: () => void, titulo?: string, textoCerrar?: string
  /** Qué se cuenta: [singular, plural] (ejercicios, tests, objetivos). */
  unidad?: [string, string]
}) {
  const [modo, setModo] = useState<'musculo' | 'articulacion'>('musculo')
  const [pestana, setPestana] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  // ACERCARSE A UNA ZONA (la que tiene subetiquetas): la cámara va a ella y sus hijas
  // salen alrededor. Al elegir una, vuelve.
  const [zoom, setZoom] = useState<string | null>(null)
  // El agarre que se enseña en la mano (el último tocado en su pestaña).
  const [agarreVista, setAgarreVista] = useState<string | null>(null)
  const zoomRef = useRef<string | null>(null); zoomRef.current = zoom
  const corona = useRef<HTMLDivElement>(null)
  const [fallo, setFallo] = useState('')
  const [listo, setListo] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const motor = useRef<CuerpoFiltro3D | null>(null)
  const rotulos = useRef<Record<string, HTMLDivElement | null>>({})
  const hilos = useRef<Record<string, SVGLineElement | null>>({})

  const raices = (cat: string) => etiquetas.filter(e => !e.padre_id && categoriaDe(etiquetas, e) === cat)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const hijas = (id: string) => etiquetas.filter(e => e.padre_id === id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const alternar = (id: string) => onChange(valor.includes(id) ? valor.filter(x => x !== id) : [...valor, id])
  const tieneAlgo = (r: any) => valor.includes(r.id) || etiquetas.some(e => valor.includes(e.id) && (e.padre_id === r.id || etiquetas.find(p => p.id === e.padre_id)?.padre_id === r.id))

  // Las etiquetas del modo, con su sitio en el cuerpo.
  const tabla = modo === 'musculo' ? MUSCULOS : ARTICULACIONES
  const enCuerpo = useMemo(() => raices(modo).filter(r => tabla[clave(r.nombre)]), [etiquetas, modo]) // eslint-disable-line react-hooks/exhaustive-deps
  const sinSitio = useMemo(() => raices(modo).filter(r => !tabla[clave(r.nombre)]), [etiquetas, modo]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── El motor 3D: se crea una vez ──
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const { crearCuerpoFiltro } = await import('@/lib/anim3d/cuerpoFiltro')
        if (!vivo || !caja.current) return
        motor.current = await crearCuerpoFiltro(caja.current, (l: Proyeccion[]) => {
          /* Sin React: se mueven los rótulos directamente, en cada fotograma. Cada uno va
             en su órbita alrededor del cuerpo (lo calcula el motor), unido a su zona con un
             hilo. Delante, grande y encima de todo; detrás, pequeño y apagado. Si dos se
             tocan en pantalla, el de detrás se aparta hacia abajo. */
          // Acercado: los rótulos de órbita se esconden y la corona de hijas sigue a su zona.
          if (zoomRef.current) {
            const z = l.find(p => p.k === zoomRef.current)
            if (z && corona.current) corona.current.style.transform = `translate(${z.ax}px, ${z.ay}px)`
            l.forEach(p => { const d = rotulos.current[p.k], h = hilos.current[p.k]; if (d) { d.style.opacity = '0'; d.style.pointerEvents = 'none' } if (h) h.setAttribute('opacity', '0') })
            return
          }
          const caidas = l.map(p => {
            const d = rotulos.current[p.k]
            return { p, d, w: (d?.offsetWidth || 90) * (.7 + .3 * p.frente), y: p.y }
          }).sort((a, b) => b.p.frente - a.p.frente)
          const puestos: typeof caidas = []
          caidas.forEach(c => {
            for (let it = 0; it < 24; it++) {
              const choca = puestos.find(o => Math.abs(o.p.x - c.p.x) < (o.w + c.w) / 2 + 4 && Math.abs(o.y - c.y) < 28)
              if (!choca) break
              c.y = choca.y + (c.y >= choca.y ? 28 : -28)
            }
            puestos.push(c)
          })
          puestos.forEach(({ p, d, y }) => {
            const t = p.frente, h = hilos.current[p.k]
            if (d) {
              /* POR DETRÁS, EL CUERPO LOS TAPA: van debajo del dibujo y casi borrados.
                 Por delante, encima de todo y nítidos. */
              const detras = t < .5
              d.style.transform = `translate(${p.x}px, ${y}px) translate(-50%, -50%) scale(${detras ? .6 + .3 * t : .75 + .3 * t})`
              d.style.opacity = String(detras ? .06 + .5 * t : .5 + t * .5)
              d.style.zIndex = String(detras ? 5 : Math.round(30 + t * 40))
              d.style.pointerEvents = detras ? 'none' : 'auto'
            }
            if (h) {
              h.setAttribute('x1', String(p.x)); h.setAttribute('y1', String(y)); h.setAttribute('x2', String(p.ax)); h.setAttribute('y2', String(p.ay))
              h.setAttribute('opacity', String(t < .5 ? .05 + .2 * t : .25 + .55 * t))
            }
          })
        })
        if (!vivo) { motor.current.destruir(); motor.current = null } else setListo(true)
      } catch (e: any) { setFallo(e?.message || 'No se ha podido cargar el cuerpo 3D') }
    })()
    return () => { vivo = false; motor.current?.destruir(); motor.current = null }
  }, [])

  // Anclas del modo, y lo que se enciende.
  useEffect(() => {
    const m = motor.current; if (!m) return
    m.anclas(enCuerpo.map(r => ({ k: r.id, p: tabla[clave(r.nombre)] })))
  })
  useEffect(() => {
    const m = motor.current; if (!m) return
    const porId: Record<string, any> = Object.fromEntries(etiquetas.map(e => [e.id, e]))
    const subir = (e: any) => { const r: any[] = []; const v = new Set<string>(); while (e && !v.has(e.id)) { v.add(e.id); r.push(e); e = porId[e.padre_id] } return r }
    const grupos = new Set<string>(), puntos: P3[] = []
    valor.forEach(id => {
      const cad = subir(porId[id]); if (!cad.length) return
      const cat = categoriaDe(etiquetas, cad[0])
      if (cat === 'musculo') { const g = cad.map(x => MUS_RIG[x.nombre]).find(Boolean); if (g) grupos.add(g) }
      if (cat === 'articulacion') { const p = cad.map(x => ARTICULACIONES[clave(x.nombre)]).find(Boolean); if (p) puntos.push(p) }
    })
    m.musculos(Array.from(grupos)); m.articulaciones(puntos)
  })

  useEffect(() => {
    const r = zoom ? etiquetas.find(e => e.id === zoom) : null
    motor.current?.enfocar(r ? tabla[clave(r.nombre)] || null : null)
  }, [zoom]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setZoom(null) }, [modo])

  /* LA POSTURA: la de la posición marcada (o su madre: «Supino › Con piernas en alto» es
     supino); si no hay, la del apoyo (a una pierna, de rodillas, plancha…). Con la
     pestaña de Agarre abierta, el brazo delante con el antebrazo girado como el agarre, y
     la cámara a la mano. */
  useEffect(() => {
    const m = motor.current; if (!m) return
    const porId: Record<string, any> = Object.fromEntries(etiquetas.map(e => [e.id, e]))
    const nombres = (cat: string) => valor.map(id => porId[id]).filter(e => e && categoriaDe(etiquetas, e) === cat)
      .flatMap(e => { const r: string[] = []; let x = e; const v = new Set<string>(); while (x && !v.has(x.id)) { v.add(x.id); r.push(clave(x.nombre)); x = porId[x.padre_id] } return r })
    let pose: PoseF = {}
    const pos = nombres('posicion').find(n => POSTURAS[n])
    if (pos) pose = { ...POSTURAS[pos] }
    else { const ap = nombres('apoyo').find(n => APOYOS[n]); if (ap) pose = { ...APOYOS[ap] } }
    if (pestana === 'agarre') {
      const ag = agarreVista ? clave(porId[agarreVista]?.nombre || '') : nombres('agarre')[0]
      pose = { ...pose, brazoD: [-80, 0, 0], antebrazoD: [-10, AGARRES[ag || ''] ?? 0, 0] }
      m.enfocarHueso('manoD')
    } else if (!zoom) m.enfocarHueso(null)
    m.postura(pose as any)
  }, [valor, pestana, agarreVista, etiquetas, zoom, listo])

  /* MOVIMIENTOS QUE VAN CON LO MARCADO. Salen de «Qué trabaja» de cada ejercicio, que
     dice qué movimiento hace en qué articulación (articulación + movimiento): así con la
     cadera salen los de la cadera y no la dorsiflexión de un ejercicio que también
     trabaja el tobillo. Con un músculo, los de los ejercicios donde ese músculo es el
     principal. Solo los frecuentes (un ejercicio mal etiquetado no cuela) y como mucho 6. */
  const sugeridos = useMemo(() => {
    const porId: Record<string, any> = Object.fromEntries(etiquetas.map(e => [e.id, e]))
    const desc = (id: string) => { const out = new Set([id]); let cambia = true
      while (cambia) { cambia = false; etiquetas.forEach(e => { if (e.padre_id && out.has(e.padre_id) && !out.has(e.id)) { out.add(e.id); cambia = true } }) }
      return out }
    const arts = new Set<string>(), muss = new Set<string>()
    valor.forEach(id => { const e = porId[id]; if (!e) return; const c = categoriaDe(etiquetas, e)
      if (c === 'articulacion') desc(id).forEach(x => arts.add(x)); if (c === 'musculo') desc(id).forEach(x => muss.add(x)) })
    if (!arts.size && !muss.size) return [] as { e: any, n: number }[]
    const cuenta: Record<string, number> = {}
    ejercicios.forEach((ej: any) => {
      const a = anatomiaDe(ej)
      const deMus = muss.size && a.mus.some(m => muss.has(m.u) && (m.p || a.mus.length === 1))
      a.acc.forEach(x => { if (x.m && (arts.has(x.a) || deMus)) cuenta[x.m] = (cuenta[x.m] || 0) + 1 })
    })
    // Si los ejercicios aún no tienen «Qué trabaja», se mira qué movimientos llevan en sus
    // etiquetas los que tienen lo marcado (con un listón más alto, que es menos fino).
    let listonPct = .2
    if (!Object.keys(cuenta).length) {
      listonPct = .35
      const esMov = new Set(etiquetas.filter(e => categoriaDe(etiquetas, e) === 'movimiento').map(e => e.id))
      ejercicios.forEach((ej: any) => {
        const ets: string[] = ej.etiquetas || []
        if (!ets.some(id => arts.has(id) || muss.has(id))) return
        ets.forEach(id => { if (esMov.has(id)) cuenta[id] = (cuenta[id] || 0) + 1 })
      })
    }
    const lista = Object.entries(cuenta).sort((a, b) => b[1] - a[1])
    const tope = lista[0]?.[1] || 0
    return lista.filter(([, n]) => n >= Math.max(2, tope * listonPct)).slice(0, 6)
      .map(([id, n]) => ({ e: porId[id], n })).filter(x => x.e)
  }, [valor, etiquetas, ejercicios])

  // Cerrar con Escape.
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (zoomRef.current) setZoom(null); else onCerrar() } }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [onCerrar])

  const labelDe = (k: string) => CATEGORIAS_ETIQUETA.find(c => c.key === k)?.label || k
  const nGrupo = (k: string) => valor.filter(id => { const e = etiquetas.find(x => x.id === id); return e && categoriaDe(etiquetas, e) === k }).length
  const chip = (e: any, peq = false) => {
    const on = valor.includes(e.id)
    return (
      <button key={e.id} type="button" onClick={() => { alternar(e.id); if (pestana === 'agarre') setAgarreVista(e.id) }}
        onMouseEnter={pestana === 'agarre' ? () => setAgarreVista(e.id) : undefined}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: `1.5px solid ${on ? 'var(--g)' : 'var(--bd)'}`, borderRadius: 99,
          background: on ? 'var(--g)' : '#fff', color: on ? '#fff' : 'var(--n)', padding: peq ? '3px 10px' : '5px 12px', fontSize: peq ? 12 : 13,
          cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
        <IconoEtiqueta etiquetas={etiquetas} et={e} size={peq ? 15 : 18}/>{e.nombre}
      </button>
    )
  }
  const pestanaBtn = (k: string, lado: 'izq' | 'der') => (
    <button key={k} type="button" onClick={() => setPestana(pestana === k ? null : k)}
      style={{ border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, padding: '12px 14px', textAlign: lado === 'izq' ? 'left' : 'right',
        borderRadius: lado === 'izq' ? '0 12px 12px 0' : '12px 0 0 12px', background: pestana === k ? 'var(--g)' : 'rgba(255,255,255,.92)',
        color: pestana === k ? '#fff' : 'var(--n)', boxShadow: '0 3px 12px rgba(38,40,37,.12)', minWidth: 150 }}>
      {labelDe(k)}{nGrupo(k) ? <b style={{ marginLeft: 6 }}>· {nGrupo(k)}</b> : ''}
    </button>
  )

  /* A body (portal): dentro de un modal o de algo con transform, "fixed" deja de ocupar
     la pantalla entera. */
  if (typeof document === 'undefined') return null
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(246,244,239,.72)', backdropFilter: 'blur(2px)', display: 'flex', flexDirection: 'column' }}>
      {/* ARRIBA: Músculos / Articulaciones, cuántos salen y cerrar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 20px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 17, fontWeight: 600, color: 'var(--n)' }}>{titulo}</span>
        <div style={{ display: 'inline-flex', background: 'rgba(255,255,255,.9)', borderRadius: 99, padding: 3, margin: '0 auto', boxShadow: '0 3px 12px rgba(38,40,37,.1)' }}>
          {([['musculo', 'Músculos'], ['articulacion', 'Articulaciones']] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => { setModo(k); setAbierta(null) }}
              style={{ border: 0, borderRadius: 99, padding: '8px 20px', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit',
                background: modo === k ? 'var(--g)' : 'transparent', color: modo === k ? '#fff' : 'var(--n)' }}>
              {t}{nGrupo(k) ? ` · ${nGrupo(k)}` : ''}</button>
          ))}
        </div>
        {nResultado != null && <span style={{ fontSize: 13, color: 'var(--gd)', fontWeight: 600 }}>{nResultado} {nResultado === 1 ? unidad[0] : unidad[1]}</span>}
        {valor.length > 0 && <button type="button" className="chip-sel" onClick={() => onChange([])}>Limpiar · {valor.length}</button>}
        <button type="button" className="btn btn-p btn-sm" onClick={onCerrar}>{textoCerrar}</button>
      </div>

      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        {/* PESTAÑAS DE LOS LADOS */}
        <div style={{ position: 'absolute', left: 0, top: 20, display: 'grid', gap: 8, zIndex: 80 }}>{LATERAL_IZQ.map(k => pestanaBtn(k, 'izq'))}</div>
        <div style={{ position: 'absolute', right: 0, top: 20, display: 'grid', gap: 8, zIndex: 80, justifyItems: 'end' }}>{LATERAL_DER.map(k => pestanaBtn(k, 'der'))}</div>
        {pestana && (
          <div style={{ position: 'absolute', top: 20, [LATERAL_IZQ.includes(pestana) ? 'left' : 'right']: 170, width: 'min(420px, 40vw)', maxHeight: 'calc(100% - 40px)',
            overflow: 'auto', background: '#fff', borderRadius: 16, padding: 14, boxShadow: '0 12px 34px rgba(38,40,37,.18)', zIndex: 90 } as any}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
              <b style={{ flex: 1, fontSize: 14 }}>{labelDe(pestana)}</b>
              <button type="button" className="btn btn-t btn-sm" onClick={() => setPestana(null)}>✕</button>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {raices(pestana).map(r => (
                <div key={r.id}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>{chip(r)}</div>
                  {hijas(r.id).length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, margin: '5px 0 0 14px' }}>{hijas(r.id).map(h => chip(h, true))}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* EL CUERPO, y sus etiquetas encima */}
        <div ref={caja} style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, transform: 'translateX(-50%)', width: 'min(820px, 64vw)' }}>
          {fallo && <div className="muted" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{fallo}</div>}
          {/* Los hilos de cada etiqueta a su zona */}
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 25, overflow: 'visible' }}>
            {enCuerpo.map(r => <line key={r.id} ref={l => { hilos.current[r.id] = l }} stroke={tieneAlgo(r) ? '#3F7C84' : '#2F4F53'} strokeWidth={tieneAlgo(r) ? 2 : 1.2} strokeDasharray={tieneAlgo(r) ? undefined : '3 3'}/>)}
          </svg>
          {enCuerpo.map(r => {
            const n = hijas(r.id).length, on = valor.includes(r.id), algo = tieneAlgo(r)
            return (
              <div key={r.id} ref={d => { rotulos.current[r.id] = d }}
                style={{ position: 'absolute', left: 0, top: 0, willChange: 'transform, opacity', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                <button type="button" onClick={() => alternar(r.id)}
                  /* QUE SE LEAN SOBRE EL CUERPO: blanco macizo, letra oscura y gruesa, borde y
                     sombra marcados. La elegida, en verde con letra blanca. */
                  style={{ border: `2px solid ${algo ? 'var(--gd)' : '#2F4F53'}`, background: on ? 'var(--gd)' : algo ? '#E3F0F1' : '#fff',
                    color: on ? '#fff' : '#1E2B2D', borderRadius: 99, padding: '5px 13px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                    whiteSpace: 'nowrap', boxShadow: '0 3px 10px rgba(20,30,32,.28)' }}>{r.nombre}</button>
                {n > 0 && <button type="button" onClick={() => setZoom(r.id)} title="Acercar para ver sus subetiquetas"
                  style={{ border: 'none', background: 'rgba(255,255,255,.9)', borderRadius: 99, color: 'var(--g)', cursor: 'pointer', fontSize: 11, padding: '3px 6px' }}>{abierta === r.id ? '▴' : `${n}▾`}</button>}
                {abierta === r.id && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: 6, background: '#fff', borderRadius: 12, padding: 8, display: 'grid', gap: 5,
                    boxShadow: '0 8px 24px rgba(38,40,37,.2)', minWidth: 180 }}>
                    {hijas(r.id).map(h => <div key={h.id}>{chip(h, true)}</div>)}
                  </div>
                )}
              </div>
            )
          })}
          {/* ACERCADO: la zona y sus hijas en corona alrededor, unidas a ella. */}
          {zoom && (() => {
            const r = etiquetas.find(e => e.id === zoom); if (!r) return null
            const hs = hijas(r.id), R = 150
            const ang = (i: number) => -Math.PI / 2 + (i - (hs.length - 1) / 2) * Math.min(.62, 5.2 / Math.max(1, hs.length))
            return (
              <div ref={corona} style={{ position: 'absolute', left: 0, top: 0, zIndex: 70, width: 0, height: 0 }}>
                <svg style={{ position: 'absolute', left: -R - 120, top: -R - 60, width: 2 * R + 240, height: 2 * R + 120, overflow: 'visible', pointerEvents: 'none' }}>
                  {hs.map((h, i) => <line key={h.id} x1={R + 120} y1={R + 60} x2={R + 120 + Math.cos(ang(i)) * R} y2={R + 60 + Math.sin(ang(i)) * R} stroke="#2F4F53" strokeWidth={1.3} strokeDasharray="3 3"/>)}
                  <circle cx={R + 120} cy={R + 60} r={7} fill="#E0B24F" stroke="#fff" strokeWidth={2}/>
                </svg>
                {hs.map((h, i) => {
                  const on = valor.includes(h.id)
                  return (
                    <button key={h.id} type="button" onClick={() => { alternar(h.id); setZoom(null) }}
                      style={{ position: 'absolute', left: Math.cos(ang(i)) * R, top: Math.sin(ang(i)) * R, transform: 'translate(-50%, -50%)',
                        border: '2px solid #2F4F53', background: on ? 'var(--gd)' : '#fff', color: on ? '#fff' : '#1E2B2D', borderRadius: 99,
                        padding: '6px 14px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
                        boxShadow: '0 3px 10px rgba(20,30,32,.28)', animation: 'fc-entra .35s ease backwards', animationDelay: `${i * 40}ms` }}>{h.nombre}</button>
                  )
                })}
                {/* La zona entera también se elige, debajo del punto */}
                <button type="button" onClick={() => { alternar(r.id); setZoom(null) }}
                  style={{ position: 'absolute', left: 0, top: 34, transform: 'translateX(-50%)', border: '2px solid var(--gd)',
                    background: valor.includes(r.id) ? 'var(--gd)' : '#E3F0F1', color: valor.includes(r.id) ? '#fff' : 'var(--gd)', borderRadius: 99,
                    padding: '5px 13px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>{r.nombre} entero</button>
              </div>
            )
          })()}
          {zoom && (
            <button type="button" className="btn btn-s btn-sm" onClick={() => setZoom(null)}
              style={{ position: 'absolute', left: 8, top: 8, zIndex: 75 }}>← Volver al cuerpo</button>
          )}
          <style>{`@keyframes fc-entra { from { opacity: 0; transform: translate(-50%, -50%) scale(.6) } }`}</style>
        </div>
        {/* EL AGARRE QUE SE ENSEÑA, junto a la mano */}
        {pestana === 'agarre' && (() => {
          const porId: Record<string, any> = Object.fromEntries(etiquetas.map(e => [e.id, e]))
          const e = agarreVista ? porId[agarreVista] : valor.map(id => porId[id]).find(x => x && categoriaDe(etiquetas, x) === 'agarre')
          return (
            <div style={{ position: 'absolute', left: '50%', bottom: 16, transform: 'translateX(-50%)', zIndex: 85, background: '#fff', borderRadius: 14,
              padding: '10px 16px', boxShadow: '0 6px 20px rgba(38,40,37,.18)', textAlign: 'center', minWidth: 260 }}>
              {e ? <>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--n)' }}>{e.nombre}</div>
                <div style={{ fontSize: 13, color: 'var(--gr)', marginTop: 2 }}>{QUE_AGARRE[clave(e.nombre)] || 'Toca cada agarre para verlo en la mano'}</div>
              </> : <div style={{ fontSize: 13, color: 'var(--gr)' }}>Toca un agarre para verlo en la mano</div>}
            </div>
          )
        })()}
        {/* MOVIMIENTOS PROPUESTOS por lo marcado, arriba en el centro */}
        {/* CON PARES: por cada articulación marcada, sus movimientos para elegir aquí mismo. */}
        {pares && !zoom && (() => {
          const arts = valor.map(id => etiquetas.find(e => e.id === id)).filter(e => e && categoriaDe(etiquetas, e) === 'articulacion')
          if (!arts.length) return null
          const todosMovs = etiquetas.filter(e => categoriaDe(etiquetas, e) === 'movimiento')
          const movsDe = (a: string) => {
            const n: Record<string, number> = {}
            ejercicios.forEach((ej: any) => anatomiaDe(ej).acc.forEach(x => { if (x.a === a && x.m) n[x.m] = (n[x.m] || 0) + 1 }))
            const usados = todosMovs.filter(m => n[m.id]).sort((x, y) => n[y.id] - n[x.id])
            return usados.length ? usados : todosMovs
          }
          return (
            <div style={{ position: 'absolute', left: '50%', top: 6, transform: 'translateX(-50%)', zIndex: 85, background: 'rgba(255,255,255,.97)',
              borderRadius: 14, padding: '8px 12px', boxShadow: '0 6px 20px rgba(38,40,37,.15)', maxWidth: '62vw', maxHeight: '40vh', overflowY: 'auto', display: 'grid', gap: 8 }}>
              <div style={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--gr)' }}>Qué movimiento de cada articulación (sin elegir = toda)</div>
              {arts.map((a: any) => { const sel = pares.valor[a.id] || []
                return <div key={a.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                  <b style={{ fontSize: 13, marginRight: 4 }}>{a.nombre}</b>
                  {movsDe(a.id).map((m: any) => { const on = sel.includes(m.id)
                    return <button key={m.id} type="button" onClick={() => pares.onChange({ ...pares.valor, [a.id]: on ? sel.filter(x => x !== m.id) : [...sel, m.id] })}
                      style={{ border: `2px ${on ? 'solid' : 'dashed'} var(--gd)`, background: on ? 'var(--gd)' : '#fff', color: on ? '#fff' : 'var(--gd)',
                        borderRadius: 99, padding: '3px 11px', fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>{on ? '✓' : '+'} {m.nombre}</button> })}
                </div> })}
            </div>
          )
        })()}
        {!pares && sugeridos.length > 0 && !zoom && (
          <div style={{ position: 'absolute', left: '50%', top: 6, transform: 'translateX(-50%)', zIndex: 85, background: 'rgba(255,255,255,.95)',
            borderRadius: 14, padding: '8px 12px', boxShadow: '0 6px 20px rgba(38,40,37,.15)', maxWidth: '58vw' }}>
            <div style={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--gr)', marginBottom: 6 }}>Movimientos de lo marcado</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {/* Marcado: verde lleno con ✓. Sin marcar: borde punteado con +. */}
              {sugeridos.map(({ e, n }) => { const on = valor.includes(e.id); return (
                <button key={e.id} type="button" onClick={() => alternar(e.id)} title={on ? 'Marcado: toca para quitarlo' : `Lo llevan ${n} ejercicios de lo marcado`}
                  style={{ border: `2px ${on ? 'solid' : 'dashed'} var(--gd)`, background: on ? 'var(--gd)' : '#fff', color: on ? '#fff' : 'var(--gd)',
                    borderRadius: 99, padding: '4px 12px', fontSize: 13, fontWeight: on ? 700 : 500, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                  {on ? '✓' : '+'} {e.nombre} <span style={{ opacity: .65 }}>{n}</span></button>) })}
            </div>
          </div>
        )}
        {/* Las del modo que no tienen sitio en el cuerpo, debajo del cuerpo */}
        {sinSitio.length > 0 && (
          <div style={{ position: 'absolute', left: '50%', bottom: 8, transform: 'translateX(-50%)', display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center', maxWidth: '60vw', zIndex: 70 }}>
            {sinSitio.map(r => chip(r, true))}
          </div>
        )}
      </div>

    </div>, document.body)
}
