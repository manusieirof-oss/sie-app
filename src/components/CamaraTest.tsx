'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PROTOCOLOS, Protocolo, Medida, Lado, Cuerpo, Pt, IDX, cuerpo, itemDe, itemPorEdad, mediana } from '@/lib/camara'

// CÁMARA DENTRO DE UN TEST.
//
// Lo usan dos sitios: la pantalla /camara (que guarda en la ficha) y el modal de pasar
// un test (ficha y valoración), que solo RELLENA el test y deja que se guarde como
// siempre. Por eso esto no escribe el resultado: devuelve, por lado, los ítems con lo
// medido (`accion.hacer`) y quien lo abre decide.
//
// EN TRES PASOS (dic 2026, «es complicado de visualizar y los resultados no se ven bien»):
//   1. COLOCARLO: silueta y comprobaciones en verde/naranja (se le ve entero, de lado o de
//      frente y el lado bueno, luz). Cuando todo está en verde empieza solo con 3-2-1.
//   2. MEDIR: el ángulo en grande; se para solo al volver a la postura de salida.
//   3. RESULTADO: la foto del mejor momento con el ángulo, la gráfica, Repetir / Corregir /
//      Vale. Al dar a Vale pasa sola a la siguiente medida, diciendo si hay que cambiar de
//      postura, sin salir de la cámara.
// El vídeo no se guarda: MediaPipe corre en el propio aparato. Solo quedan los números y la
// foto del mejor momento, que va al almacén privado («documentos») y se ve en la ficha.

const VERSION = '0.10.14'
const MODELO = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'
export type Res = { valor?: number, marcas?: Record<string, boolean | undefined>, datos?: string[], foto?: string, serie?: number[] }
const LADO_SIE: Record<Lado, string> = { izq: 'izquierdo', der: 'derecho' }
export const edadDe = (f?: string | null) => { if (!f) return null; const d = new Date(f + 'T12:00:00'), h = new Date(); let e = h.getFullYear() - d.getFullYear(); if (h < new Date(h.getFullYear(), d.getMonth(), d.getDate())) e--; return e }

/** El protocolo de cámara de un test de la biblioteca, si lo tiene. */
export const protocoloDe = (test: any) => PROTOCOLOS.find(p => p.test === test?.nombre) || null

/** Por lado del test ('izquierdo' | 'derecho' | 'bilateral'): los ítems con lo medido y una nota. */
export type PorLado = Record<string, { items: any[], obs: string }>

/** Hablar (instrucciones y cuenta atrás). Sin voz en el aparato, no pasa nada. */
let voz = true
function decir(t: string) {
  if (!voz || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; u.rate = 1; window.speechSynthesis.speak(u) } catch { /* sin voz */ }
}

/** La foto del mejor momento: de dataURL al almacén privado. Devuelve la ruta. */
async function subirFoto(dataUrl: string, pacienteId?: string | null): Promise<string | null> {
  try {
    const blob = await (await fetch(dataUrl)).blob()
    const ruta = `camara/${pacienteId || 'sin-ficha'}/${crypto.randomUUID()}.jpg`
    const { error } = await supabase.storage.from('documentos').upload(ruta, blob, { contentType: 'image/jpeg', upsert: false })
    return error ? null : ruta
  } catch { return null }
}

export default function CamaraTest({ prot, test, paciente, accion, onCerrar }: {
  prot: Protocolo, test: any, paciente?: { id?: string | null, fecha_nacimiento?: string | null } | null
  accion: { texto: string, hacer: (r: PorLado) => Promise<void> | void }
  onCerrar?: () => void
}) {
  const [elegidas, setElegidas] = useState<string[]>(prot.medidas.map(m => m.id))
  const [ladoUnico, setLadoUnico] = useState<Lado>('der')
  const [res, setRes] = useState<Record<string, Res>>({})       // `${medida}|${lado}`
  const [paso, setPaso] = useState<{ m: Medida, lado: Lado } | null>(null)
  // Se abre directamente en la cámara con la primera medida (la lista queda para el final).
  const [arrancado, setArrancado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  /* LA VEZ ANTERIOR de cada ítem y lado, para compararla al ver el resultado. */
  const [anterior, setAnterior] = useState<Record<string, { fecha: string, valor: number }>>({})
  useEffect(() => {
    if (!paciente?.id || !test?.id) return
    supabase.from('resultados_tests').select('fecha,lado,items_resultado').eq('paciente_id', paciente.id).eq('test_id', test.id)
      .order('fecha', { ascending: false }).limit(20).then(({ data }) => {
        const a: Record<string, { fecha: string, valor: number }> = {}
        for (const r of data || []) for (const it of (r as any).items_resultado || []) {
          const v = parseFloat(String(it?.valor ?? '').replace(',', '.')), k = `${it?.nombre}|${(r as any).lado || 'bilateral'}`
          if (isFinite(v) && !a[k]) a[k] = { fecha: (r as any).fecha, valor: v }
        }
        setAnterior(a)
      })
  }, [paciente?.id, test?.id])
  const lados: Lado[] = prot.porLados ? ['der', 'izq'] : [ladoUnico]
  /* EL ORDEN: por postura, para cambiar de posición lo menos posible (todo lo de lado de un
     lado, luego de frente…). */
  const pasos = prot.medidas.filter(m => elegidas.includes(m.id))
    .flatMap(m => lados.map(lado => ({ m, lado })))
    .sort((a, b) => (a.lado === b.lado ? 0 : a.lado === 'der' ? -1 : 1) || (a.m.vista === b.m.vista ? 0 : a.m.vista === 'lado' ? -1 : 1))

  function itemsDe(lado: Lado, rutas: Record<string, string>) {
    const edad = edadDe(paciente?.fecha_nacimiento)
    const items = (test?.items || []).map((i: any) => ({ ...i, valor: '', marcado: false }))
    const obs: string[] = []
    for (const m of prot.medidas) {
      const r = res[`${m.id}|${lado}`]; if (!r) continue
      const it = m.item === '@edad' ? itemPorEdad(items, edad) : m.item ? itemDe(items, m.item) : null
      if (it && r.valor != null) it.valor = String(r.valor)
      if (it && rutas[`${m.id}|${lado}`]) it.foto = rutas[`${m.id}|${lado}`]
      const marcas = { ...(r.marcas || {}), ...(m.marcar && r.valor != null ? m.marcar(r.valor) : {}) }
      for (const [pref, si] of Object.entries(marcas)) {
        const x = itemDe(items, pref)
        if (x && si) { x.marcado = true; if (!x.foto && rutas[`${m.id}|${lado}`]) x.foto = rutas[`${m.id}|${lado}`] }
      }
      if (r.datos?.length) obs.push(`${m.nombre}: ${r.datos.join(', ')}`)
    }
    return { items, obs: ['Grabado con la cámara', ...obs].join(' · ') }
  }
  async function aplicar() {
    setOcupado(true); setAviso('')
    try {
      // Las fotos al almacén privado; si una no sube, se guarda igual sin ella.
      const rutas: Record<string, string> = {}
      for (const [k, r] of Object.entries(res)) if (r.foto) { const ruta = await subirFoto(r.foto, paciente?.id); if (ruta) rutas[k] = ruta }
      const hechos = lados.filter(l => prot.medidas.some(m => res[`${m.id}|${l}`]))
      const out: PorLado = {}
      for (const l of hechos) out[prot.porLados ? LADO_SIE[l] : 'bilateral'] = itemsDe(l, rutas)
      await accion.hacer(out)
      setRes({})
    } catch (e: any) { setAviso(e.message || String(e)) }
    setOcupado(false)
  }

  const btn = (on = false): React.CSSProperties => ({ border: 0, borderRadius: 99, padding: '9px 15px', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', background: on ? '#3E7179' : '#E8E7E1', color: on ? '#fff' : '#333' })

  if (!arrancado && pasos.length) { setArrancado(true); setPaso(pasos[0]) }
  if (paso) {
    const i = pasos.findIndex(x => x.m.id === paso.m.id && x.lado === paso.lado)
    const antes = i > 0 ? pasos[i - 1] : null
    // ¿Hay que cambiar de postura respecto a la medida anterior? Se dice en grande y en voz.
    const cambio = antes && (antes.m.vista !== paso.m.vista || antes.lado !== paso.lado)
      ? `Cambia de postura: ${paso.m.vista === 'lado' ? `de LADO, con el lado ${paso.lado === 'izq' ? 'IZQUIERDO' : 'DERECHO'} hacia la cámara` : 'de FRENTE a la cámara'}` : ''
    const it = paso.m.item && paso.m.item !== '@edad' ? itemDe(test?.items || [], paso.m.item) : null
    const uni = paso.m.modo === 'crono' ? ' s' : paso.m.modo === 'reps' ? '' : '°'
    const ref = it?.umbral != null && it.umbral !== '' ? `Referencia: ${it.regla === 'menor' ? 'por debajo de ' : ''}${it.umbral}${uni} es hallazgo` : ''
    const refNum = it?.umbral != null && it.umbral !== '' && isFinite(Number(it.umbral)) ? Number(it.umbral) : undefined
    const ant = it ? anterior[`${it.nombre}|${prot.porLados ? LADO_SIE[paso.lado] : 'bilateral'}`] : undefined
    return <Grabar key={`${paso.m.id}|${paso.lado}`} m={paso.m} lado={paso.lado} num={{ i: Math.max(0, i) + 1, n: pasos.length }} cambio={cambio} referencia={ref} anterior={ant} refNum={refNum} auto={!prot.porLados}
      onListo={r => {
        const nuevos = { ...res, [`${paso.m.id}|${paso.lado}`]: r }
        setRes(nuevos)
        const sig = pasos.slice(i + 1).find(x => !nuevos[`${x.m.id}|${x.lado}`])
        setPaso(sig || null)
      }}
      onSalir={() => setPaso(null)}/>
  }

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif' }}>
      {prot.nota && <div style={{ fontSize: 13, color: '#6B6D6A', marginBottom: 6 }}>{prot.nota}</div>}
      {!prot.porLados && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: '#6B6D6A' }}>Lado que mira a la cámara / pie de apoyo:</span>
          <button style={btn(ladoUnico === 'izq')} onClick={() => setLadoUnico('izq')}>Izquierdo</button>
          <button style={btn(ladoUnico === 'der')} onClick={() => setLadoUnico('der')}>Derecho</button>
        </div>
      )}
      <div style={{ display: 'grid', gap: 6 }}>
        {prot.medidas.map(m => (
          <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', border: '1px solid #E4E0D6', borderRadius: 8, background: '#fff' }}>
            <input type="checkbox" checked={elegidas.includes(m.id)} onChange={e => setElegidas(p => e.target.checked ? [...p, m.id] : p.filter(x => x !== m.id))}/>
            <span style={{ flex: 1, minWidth: 160, fontSize: 14 }}>{m.nombre} <span style={{ color: '#6B6D6A', fontSize: 12 }}>· {m.vista === 'lado' ? 'de lado' : 'de frente'}{m.aprox ? ' · aproximado' : ''}</span></span>
            {lados.map(l => {
              const r = res[`${m.id}|${l}`]
              return (
                <button key={l} disabled={!elegidas.includes(m.id)} style={{ ...btn(!!r), borderRadius: 8, minWidth: 110 }} onClick={() => setPaso({ m, lado: l })}>
                  {prot.porLados ? (l === 'izq' ? 'Izq. ' : 'Der. ') : ''}{r ? resumen(m, r) : '● Grabar'}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button style={{ ...btn(true), fontSize: 15, padding: '11px 18px' }} onClick={() => setPaso(pasos.find(p => !res[`${p.m.id}|${p.lado}`]) || null)}>
          {Object.keys(res).length ? '▶ Seguir con lo que falta' : `▶ Empezar · ${pasos.length} medida${pasos.length === 1 ? '' : 's'} seguidas`}</button>
        <button style={{ ...btn(true), background: '#2F6B4F' }} disabled={ocupado || !Object.keys(res).length} onClick={aplicar}>{ocupado ? 'Guardando fotos…' : accion.texto}</button>
        {onCerrar && <button style={btn()} onClick={onCerrar}>Cancelar</button>}
      </div>
      <div style={{ fontSize: 12, color: '#6B6D6A', marginTop: 8 }}>Van una detrás de otra sin salir de la cámara; cuando haya que cambiar de postura, te lo dice.</div>
      {aviso && <div style={{ marginTop: 10, fontSize: 14, color: '#B05A5A' }}>{aviso}</div>}
      {Object.keys(res).length > 0 && (
        <div style={{ marginTop: 10, fontSize: 12.5, color: '#6B6D6A' }}>
          {Object.entries(res).map(([k, r]) => r.datos?.length ? <div key={k}>{prot.medidas.find(m => k.startsWith(m.id + '|'))?.nombre} ({k.endsWith('izq') ? 'izq.' : 'der.'}): {r.datos.join(' · ')}</div> : null)}
        </div>
      )}
    </div>
  )
}

function resumen(m: Medida, r: Res) {
  if (m.modo === 'analisis') { const n = Object.values(r.marcas || {}).filter(Boolean).length; return r.valor != null ? `${r.valor}°` : n ? `${n} hallazgo${n > 1 ? 's' : ''}` : 'Sin hallazgos' }
  if (m.modo === 'crono') return `${r.valor} s`
  if (m.modo === 'reps') return `${r.valor} reps`
  return `${r.valor}°`
}

// ===========================================================================
// GRABAR UNA MEDIDA
// ===========================================================================
let detector: any = null
async function cargarDetector() {
  if (detector) return detector
  const vision: any = await import(/* webpackIgnore: true */ `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs` as any)
  const files = await vision.FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`)
  detector = await vision.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODELO, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1 })
  return detector
}

type Fase = 'colocar' | 'cuenta' | 'midiendo' | 'resultado'
type Check = { ok: boolean, t: string }

/** Las comprobaciones de la colocación, con los puntos crudos de MediaPipe (0-1). */
function comprobar(lm: any[], m: Medida, lado: Lado, w: number, h: number, luz: number | null): Check[] {
  const out: Check[] = []
  const P = (i: number) => lm[i] || { x: 0, y: 0, visibility: 0 }
  // SE LE VE ENTERO: los puntos de la medida, visibles y dentro de la imagen.
  const pts = m.puntos.map(k => P(IDX[lado][k]))
  const dentro = pts.every(p => (p.visibility ?? 1) > 0.55 && p.x > 0.02 && p.x < 0.98 && p.y > 0.02 && p.y < 0.98)
  const ys = pts.map(p => p.y), alto = Math.max(...ys) - Math.min(...ys)
  out.push(dentro ? (alto < 0.2 && m.puntos.length >= 3 ? { ok: false, t: 'Acércate un poco: se ve muy pequeño' } : { ok: true, t: 'Se le ve entero' })
    : { ok: false, t: 'No se le ve entero: aléjate o encuádralo' })
  // POSTURA: ancho de hombros frente al largo del tronco (de frente, hombros anchos; de lado, casi juntos).
  const hi = P(11), hd = P(12), ci = P(23), cd = P(24)
  const anchoH = Math.hypot((hi.x - hd.x) * w, (hi.y - hd.y) * h)
  const tronco = Math.hypot(((hi.x + hd.x) / 2 - (ci.x + cd.x) / 2) * w, ((hi.y + hd.y) / 2 - (ci.y + cd.y) / 2) * h) || 1
  const r = anchoH / tronco
  if (m.vista === 'lado') {
    if (r > 0.38) out.push({ ok: false, t: `Ponlo de LADO a la cámara` })
    else {
      // El lado que mira a la cámara está más cerca (z más pequeña en MediaPipe).
      const zs = P(IDX[lado].hombro).z ?? 0, zo = P(IDX[lado === 'izq' ? 'der' : 'izq'].hombro).z ?? 0
      out.push(zs <= zo + 0.05 ? { ok: true, t: `De lado, el ${lado === 'izq' ? 'izquierdo' : 'derecho'} hacia la cámara` }
        : { ok: false, t: `Gíralo: que mire a la cámara el lado ${lado === 'izq' ? 'IZQUIERDO' : 'DERECHO'}` })
    }
  } else {
    out.push(r >= 0.4 ? { ok: true, t: 'De frente a la cámara' } : { ok: false, t: 'Ponlo de FRENTE a la cámara' })
  }
  if (luz != null) out.push(luz >= 55 ? { ok: true, t: 'Luz suficiente' } : { ok: false, t: 'Poca luz: enciende la de la sala o gira la tablet' })
  return out
}

function Grabar({ m, lado, num, cambio, referencia, anterior, refNum, auto, onListo, onSalir }: {
  m: Medida, lado: Lado, num: { i: number, n: number }, cambio: string, referencia: string, anterior?: { fecha: string, valor: number }
  /** El valor de referencia del ítem (para la barra en directo). */
  refNum?: number
  /** Test de un solo lado: el lado se coge solo (el que mira a la cámara). */
  auto?: boolean
  onListo: (r: Res) => void, onSalir: () => void
}) {
  const video = useRef<HTMLVideoElement>(null), lienzo = useRef<HTMLCanvasElement>(null)
  const [estado, setEstado] = useState('Cargando el detector…')
  const [camara, setCamara] = useState<'environment' | 'user'>('environment')
  const [fase, setFase] = useState<Fase>('colocar')
  const [checks, setChecks] = useState<Check[]>([])
  const [cuenta, setCuenta] = useState<number | null>(null)
  const [ahora, setAhora] = useState<number | null>(null)
  const [mejor, setMejor] = useState<number | null>(null)
  const [reloj, setReloj] = useState<number | null>(null)
  const [hablar, setHablar] = useState(voz)
  const [resul, setResul] = useState<Res | null>(null)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [manual, setManual] = useState('')
  const [aspecto, setAspecto] = useState(16 / 9)
  /** El lado que se mide de verdad: el elegido o, si es automático, el que mira a la cámara. */
  const [ladoV, setLadoV] = useState<Lado>(lado)
  const [vivo, setVivo] = useState<{ t: string, ok: boolean | null }[]>([])
  const [raro, setRaro] = useState(false)
  const g = useRef({ fase: 'colocar' as Fase, ini: null as Cuerpo | null, max: null as number | null, v0: null as number | null, vuelta: 0,
    ventana: [] as number[], fot: [] as Cuerpo[], serie: [] as number[], foto: '' as string, fotos: [] as string[], ultFoto: 0,
    reps: 0, fase2: '' as '' | 'abajo' | 'arriba', t0: 0, enAire: false, bajadas: 0, fin: false, okDesde: 0, frame: 0, luz: null as number | null, lado: lado as Lado })
  const ponFase = (f: Fase) => { g.current.fase = f; setFase(f) }

  useEffect(() => { cargarDetector().then(() => setEstado('')).catch(e => setEstado('No se ha podido cargar el detector: ' + e.message)) }, [])
  useEffect(() => {
    let flujo: MediaStream | null = null
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: camara, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(s => { flujo = s; if (video.current) { video.current.srcObject = s; video.current.play() } })
      .catch(e => setEstado('Sin acceso a la cámara: ' + e.message))
    return () => flujo?.getTracks().forEach(t => t.stop())
  }, [camara])
  // Al llegar a cada medida: qué toca y, si hay que cambiar de postura, se dice.
  useEffect(() => { decir(`${cambio ? cambio + '. ' : ''}${m.nombre}. ${m.como}`) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Foto del momento: el fotograma con los puntos y el ángulo dibujados (máx. 720 px). */
  function hacerFoto(c: Cuerpo, texto: string) {
    const vd = video.current; if (!vd || !vd.videoWidth) return ''
    const k = Math.min(1, 720 / vd.videoWidth), W = Math.round(vd.videoWidth * k), H = Math.round(vd.videoHeight * k)
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H
    const x = cv.getContext('2d')!; x.drawImage(vd, 0, 0, W, H)
    x.lineWidth = 5; x.strokeStyle = '#5FAEB9'; x.fillStyle = '#fff'
    x.beginPath(); m.puntos.forEach((p, i) => i ? x.lineTo(c.s[p].x * k, c.s[p].y * k) : x.moveTo(c.s[p].x * k, c.s[p].y * k)); x.stroke()
    m.puntos.forEach(p => { x.beginPath(); x.arc(c.s[p].x * k, c.s[p].y * k, 6, 0, 7); x.fill() })
    if (texto) { x.font = 'bold 44px system-ui'; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(12, 12, x.measureText(texto).width + 24, 58); x.fillStyle = '#F2C14E'; x.fillText(texto, 24, 58) }
    return cv.toDataURL('image/jpeg', 0.72)
  }

  function terminar() {
    const s = g.current; if (s.fin) return; s.fin = true
    let r: Res
    if (m.modo === 'max') r = { valor: s.max != null ? Math.round(s.max) : undefined }
    else if (m.modo === 'reps') r = { valor: s.reps }
    else if (m.modo === 'crono') r = { valor: s.t0 ? Math.round((performance.now() - s.t0) / 100) / 10 : 0 }
    else { const a = m.analizar!(s.fot); r = { marcas: a.marcas, datos: a.datos, valor: a.valor } }
    r.foto = s.foto || s.fotos[Math.floor(s.fotos.length / 2)] || undefined
    r.serie = s.serie.slice()
    setResul(r); setManual(r.valor != null ? String(r.valor) : ''); ponFase('resultado')
    decir(r.valor != null && m.modo !== 'analisis' ? `${r.valor}${m.modo === 'crono' ? ' segundos' : m.modo === 'reps' ? ' repeticiones' : ' grados'}` : 'Hecho')
  }

  function empezar() {
    const s = g.current
    Object.assign(s, { max: null, v0: null, vuelta: 0, ventana: [], fot: [], serie: [], foto: '', fotos: [], ultFoto: 0, reps: 0, fase2: '', t0: performance.now(), enAire: false, bajadas: 0, fin: false })
    setMejor(null); setReloj(null); setResul(null); ponFase('midiendo')
  }
  function cuentaAtras() {
    if (g.current.fase !== 'colocar') return
    ponFase('cuenta'); let n = 3; setCuenta(n); decir('Tres')
    const t = setInterval(() => {
      n--; if (g.current.fase !== 'cuenta') { clearInterval(t); return }
      if (n > 0) { setCuenta(n); decir(n === 2 ? 'Dos' : 'Uno') } else { clearInterval(t); setCuenta(null); decir('Ya'); empezar() }
    }, 900)
  }
  function repetir() { g.current.okDesde = 0; setResul(null); setCorrigiendo(false); ponFase('colocar') }

  useEffect(() => {
    let raf = 0, ultimo = -1
    const muestra = document.createElement('canvas'); muestra.width = 16; muestra.height = 9
    const bucle = () => {
      raf = requestAnimationFrame(bucle)
      const vd = video.current, cv = lienzo.current, s = g.current
      if (!vd || !cv || !detector || vd.readyState < 2 || vd.currentTime === ultimo || s.fase === 'resultado') return
      ultimo = vd.currentTime; s.frame++
      cv.width = vd.videoWidth; cv.height = vd.videoHeight
      const ctx = cv.getContext('2d')!; ctx.clearRect(0, 0, cv.width, cv.height)
      // LA LUZ: la media de un fotograma muy pequeño, cada 15.
      if (s.frame % 15 === 1) {
        const mx = muestra.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D
        mx.drawImage(vd, 0, 0, 16, 9); const d = mx.getImageData(0, 0, 16, 9).data
        let t = 0; for (let i = 0; i < d.length; i += 4) t += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        s.luz = t / (d.length / 4)
      }
      const det = detector.detectForVideo(vd, performance.now())
      const lm: any[] | undefined = det?.landmarks?.[0]
      if (!lm) {
        setAhora(null)
        if (s.fase === 'colocar' && s.frame % 6 === 0) { s.okDesde = 0; setChecks([{ ok: false, t: 'No veo a nadie: que se ponga delante de la cámara' }]) }
        return
      }
      /* LADO AUTOMÁTICO (tests de un solo lado, como la sentadilla): de lado se mide el que
         mira a la cámara (está más cerca: z menor). Se fija al empezar. */
      if (auto && m.vista === 'lado' && (s.fase === 'colocar') && s.frame % 6 === 0) {
        const zi = lm[11]?.z ?? 0, zd = lm[12]?.z ?? 0, l: Lado = zi < zd ? 'izq' : 'der'
        if (l !== s.lado) { s.lado = l; setLadoV(l) }
      }
      const c = cuerpo(lm as Pt[], s.lado, cv.width, cv.height)
      const ok = m.puntos.every(k => (c.s[k].visibility ?? 1) > 0.55)
      ctx.lineWidth = 6; ctx.strokeStyle = ok ? '#5FAEB9' : '#D4A24E'; ctx.fillStyle = '#fff'
      ctx.beginPath(); m.puntos.forEach((k, i) => i ? ctx.lineTo(c.s[k].x, c.s[k].y) : ctx.moveTo(c.s[k].x, c.s[k].y)); ctx.stroke()
      m.puntos.forEach(k => { ctx.beginPath(); ctx.arc(c.s[k].x, c.s[k].y, 9, 0, 7); ctx.fill() })

      // 1. COLOCAR: comprobaciones y, con todo en verde 1,2 s seguidos, la cuenta atrás.
      if (s.fase === 'colocar' || s.fase === 'cuenta') {
        s.ini = c
        if (m.vivo && s.frame % 3 === 0) setVivo(m.vivo(c, c))
        if (m.valor && ok) { const x = m.valor(c); if (x != null) setAhora(Math.round(x)) }
        if (s.fase === 'colocar' && s.frame % 6 === 0) {
          const ch = comprobar(lm, m, s.lado, cv.width, cv.height, s.luz); setChecks(ch)
          if (ch.every(x => x.ok)) { if (!s.okDesde) s.okDesde = performance.now(); else if (performance.now() - s.okDesde > 1200) cuentaAtras() }
          else s.okDesde = 0
        }
        return
      }
      // 2. MEDIR
      if (m.modo === 'analisis') {
        if (m.vivo && s.frame % 3 === 0) setVivo(m.vivo(c, s.ini || undefined))
        if (ok) s.fot.push(c)
        if (ok && performance.now() - s.ultFoto > 500 && s.fotos.length < 40) { s.ultFoto = performance.now(); s.fotos.push(hacerFoto(c, '')) }
        return
      }
      if (m.modo === 'crono') {
        if (!s.foto) s.foto = hacerFoto(c, '')
        const pierna = Math.hypot(c.s.cadera.x - c.s.tobillo.x, c.s.cadera.y - c.s.tobillo.y)
        const alto = (c.s.tobillo.y - c.o.tobillo.y) / pierna   // el pie libre más alto que el de apoyo
        if (!s.enAire && alto > 0.06) { s.enAire = true; s.t0 = performance.now() }
        if (s.enAire) {
          s.bajadas = alto < 0.025 ? s.bajadas + 1 : 0
          const t = (performance.now() - s.t0) / 1000; setReloj(Math.round(t * 10) / 10)
          if (s.bajadas >= 3 || t >= 60) terminar()
        }
        return
      }
      if (!ok || !m.valor) { setAhora(null); return }
      const x = m.valor(c, s.ini || undefined); if (x == null) { setAhora(null); return }
      /* RESULTADOS IMPOSIBLES FUERA: lo que sale del rango posible del movimiento o salta de
         golpe más de 35° respecto a lo anterior es el detector confundiéndose; no cuenta. */
      const prev = s.ventana.length ? mediana(s.ventana) : null
      if ((m.rango && (x < m.rango[0] - 3 || x > m.rango[1])) || (prev != null && Math.abs(x - prev) > 35)) { if (s.frame % 4 === 0) setRaro(true); return }
      if (s.frame % 4 === 0) setRaro(false)
      s.ventana.push(x); if (s.ventana.length > 5) s.ventana.shift()
      const med = mediana(s.ventana); setAhora(Math.round(med))
      if (s.serie.length < 900) s.serie.push(Math.round(med))
      if (m.modo === 'max') {
        if (s.v0 == null && s.ventana.length >= 5) s.v0 = med
        if (s.ventana.length >= 5 && (s.max == null || med > s.max)) {
          s.max = med; setMejor(Math.round(med))
          // La foto del mejor momento (como mucho cada 250 ms; la última es la del máximo).
          if (performance.now() - s.ultFoto > 250) { s.ultFoto = performance.now(); s.foto = hacerFoto(c, `${Math.round(med)}°`) }
        }
        // SE PARA SOLO: cuando ha movido de verdad (15° o más) y vuelve cerca de la salida.
        if (s.v0 != null && s.max != null && s.max - s.v0 >= 15) {
          s.vuelta = med < s.v0 + 0.35 * (s.max - s.v0) ? s.vuelta + 1 : 0
          if (s.vuelta >= 8) { s.foto = s.foto || hacerFoto(c, `${Math.round(s.max)}°`); terminar() }
        }
      }
      if (m.modo === 'reps') {
        if (!s.foto) s.foto = hacerFoto(c, '')
        const f = m.fases!
        if (f.abajo(med)) s.fase2 = 'abajo'
        else if (f.arriba(med) && s.fase2 === 'abajo') { s.fase2 = 'arriba'; s.reps++; setMejor(s.reps) }
        const t = (performance.now() - s.t0) / 1000; setReloj(Math.max(0, Math.ceil(f.segundos - t)))
        if (t >= f.segundos) terminar()
      }
    }
    raf = requestAnimationFrame(bucle)
    return () => cancelAnimationFrame(raf)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const etiqueta = m.modo === 'crono' ? 'Tiempo' : m.modo === 'reps' ? 'Repeticiones' : 'Máximo'
  const B: React.CSSProperties = { border: 0, borderRadius: 99, padding: '12px 22px', fontSize: 16, cursor: 'pointer', fontFamily: 'inherit', color: '#fff' }
  const gris: React.CSSProperties = { ...B, background: '#E8E7E1', color: '#333', padding: '8px 14px', fontSize: 14 }
  const todoVerde = checks.length > 0 && checks.every(x => x.ok)
  const unidad = m.modo === 'crono' ? ' s' : m.modo === 'reps' ? '' : '°'

  return (
    <div style={{ maxWidth: 980, margin: '0 auto', padding: 12, fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <button onClick={onSalir} style={gris}>← Lista</button>
        <span style={{ fontSize: 12, background: '#EBF4F5', color: '#3E7179', borderRadius: 99, padding: '3px 10px', fontWeight: 600 }}>{num.i} de {num.n}</span>
        <b style={{ fontSize: 17 }}>{m.nombre} · {ladoV === 'izq' ? 'lado izquierdo' : 'lado derecho'}{auto && m.vista === 'lado' ? ' (el que mira a la cámara)' : ''}</b>
        <span style={{ flex: 1 }}/>
        <button onClick={() => { voz = !voz; setHablar(voz); if (!voz) window.speechSynthesis?.cancel() }} style={gris} title="Instrucciones habladas">{hablar ? '🔊' : '🔇'}</button>
        <button onClick={() => setCamara(c => c === 'environment' ? 'user' : 'environment')} style={gris}>Cambiar cámara</button>
      </div>
      {cambio && fase !== 'resultado' && (
        <div style={{ fontSize: 16, fontWeight: 700, background: '#FFF4D9', color: '#7A5A12', border: '2px solid #F2C14E', padding: '10px 14px', borderRadius: 10, marginBottom: 8 }}>↻ {cambio}</div>
      )}
      <div style={{ fontSize: 14, background: '#EBF4F5', color: '#3E7179', padding: '9px 12px', borderRadius: 8, marginBottom: 8 }}>
        <b>{m.vista === 'lado' ? 'De lado' : 'De frente'}</b>{m.vista === 'lado' ? <>, {ladoV === 'izq' ? 'el lado IZQUIERDO' : 'el lado DERECHO'} hacia la cámara</> : ''}. {m.como}
      </div>

      {fase === 'resultado' && resul ? (
        // 3. RESULTADO
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
          <div style={{ background: '#111', borderRadius: 12, overflow: 'hidden', minHeight: 120, display: 'grid', placeItems: 'center' }}>
            {resul.foto ? <img src={resul.foto} alt="Mejor momento" style={{ width: '100%', display: 'block' }}/> : <span style={{ color: '#ccc', fontSize: 13, padding: 20 }}>Sin foto</span>}
          </div>
          <div>
            <div style={{ fontSize: 13, color: '#6B6D6A' }}>{m.nombre} · {lado === 'izq' ? 'izquierdo' : 'derecho'}</div>
            {m.modo === 'analisis'
              ? <div style={{ fontSize: 15, margin: '6px 0' }}>{resumen(m, resul)}{resul.datos?.length ? <div style={{ fontSize: 13, color: '#6B6D6A', marginTop: 4 }}>{resul.datos.join(' · ')}</div> : null}</div>
              : <div style={{ fontSize: 46, fontWeight: 800, color: '#2A3B3D', lineHeight: 1.1 }}>{resul.valor ?? '—'}{resul.valor != null ? unidad : ''}</div>}
            {referencia && <div style={{ fontSize: 12.5, color: '#6B6D6A', marginTop: 2 }}>{referencia}</div>}
            {anterior && resul.valor != null && m.modo !== 'analisis' && (() => {
              const d = Math.round((resul.valor - anterior.valor) * 10) / 10
              return <div style={{ fontSize: 13, color: '#6B6D6A', marginTop: 4 }}>La última vez ({new Date(anterior.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}): <b>{anterior.valor}{unidad}</b>
                {d !== 0 && <> → <b style={{ color: d > 0 ? '#2F6B4F' : '#B05A5A' }}>{d > 0 ? '+' : ''}{d}{unidad}</b></>}</div>
            })()}
            {(resul.serie?.length || 0) > 5 && <Grafica serie={resul.serie!}/>}
            {corrigiendo && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 8 }}>
                <input type="number" inputMode="decimal" value={manual} onChange={e => setManual(e.target.value)} style={{ width: 100, fontSize: 18, padding: '6px 8px', borderRadius: 8, border: '1px solid #ccc' }}/>
                <span>{unidad}</span>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <button style={gris} onClick={repetir}>↺ Repetir</button>
              {m.modo !== 'analisis' && <button style={gris} onClick={() => setCorrigiendo(c => !c)}>✎ Corregir a mano</button>}
              <button style={{ ...B, background: '#2F6B4F' }} onClick={() => {
                const v = corrigiendo && manual.trim() !== '' && isFinite(Number(manual)) ? Number(manual) : resul.valor
                onListo({ ...resul, valor: v })
              }}>✓ Vale{num.i < num.n ? ', siguiente' : ''}</button>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ position: 'relative', background: '#111', borderRadius: 12, overflow: 'hidden', margin: '0 auto', width: '100%', maxWidth: `calc(62vh * ${aspecto})` }}>
          <video ref={video} playsInline muted
            onLoadedMetadata={e => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) setAspecto(v.videoWidth / v.videoHeight) }}
            style={{ width: '100%', display: 'block', transform: camara === 'user' ? 'scaleX(-1)' : undefined }}/>
          <canvas ref={lienzo} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: camara === 'user' ? 'scaleX(-1)' : undefined }}/>
          {/* 1. COLOCAR: la silueta guía y las comprobaciones. */}
          {fase === 'colocar' && !estado && (
            <>
              <div style={{ position: 'absolute', top: '4%', bottom: '4%', left: '30%', right: '30%', border: '3px dashed rgba(95,174,185,.8)', borderRadius: 16, pointerEvents: 'none' }}/>
              <div style={{ position: 'absolute', top: 12, left: 12, display: 'grid', gap: 6 }}>
                {checks.map((x, i) => <div key={i} style={{ background: x.ok ? 'rgba(47,107,79,.92)' : 'rgba(212,162,78,.95)', color: '#fff', borderRadius: 10, padding: '6px 11px', fontSize: 14 }}>{x.ok ? '✓' : '⚠'} {x.t}</div>)}
              </div>
            </>
          )}
          {fase === 'cuenta' && cuenta != null && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
              <div style={{ fontSize: 140, fontWeight: 800, color: '#fff', textShadow: '0 4px 24px rgba(0,0,0,.6)' }}>{cuenta}</div>
            </div>
          )}
          {/* EN DIRECTO (sentadillas): cada dato en verde o naranja mientras lo hace. */}
          {m.vivo && fase !== 'colocar' && vivo.length > 0 && (
            <div style={{ position: 'absolute', top: 12, left: 12, display: 'grid', gap: 6 }}>
              {vivo.map((x, i) => <div key={i} style={{ background: x.ok == null ? 'rgba(0,0,0,.6)' : x.ok ? 'rgba(47,107,79,.92)' : 'rgba(212,120,60,.95)', color: '#fff', borderRadius: 10, padding: '7px 12px', fontSize: 17, fontWeight: 700 }}>{x.ok == null ? '' : x.ok ? '✓ ' : '⚠ '}{x.t}</div>)}
            </div>
          )}
          {m.modo !== 'analisis' && m.modo !== 'crono' && fase !== 'colocar' && (
            <div style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,.6)', color: '#fff', borderRadius: 10, padding: '8px 14px', minWidth: 170 }}>
              <div style={{ fontSize: 12, opacity: .8 }}>Ahora</div><div style={{ fontSize: 40, fontWeight: 800 }}>{ahora != null ? `${ahora}°` : '—'}</div>
              {/* LA BARRA DEL RANGO: dónde está ahora, su máximo y la referencia; verde si la pasa. */}
              {m.modo === 'max' && (() => {
                const top = m.rango ? m.rango[1] : 180, pc = (x: number) => `${Math.max(0, Math.min(100, x / top * 100))}%`
                const bien = refNum != null && mejor != null ? mejor >= refNum : null
                return (
                  <div style={{ position: 'relative', height: 12, background: 'rgba(255,255,255,.18)', borderRadius: 6, marginTop: 6, width: 200 }}>
                    {mejor != null && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pc(mejor), background: bien == null ? '#5FAEB9' : bien ? '#4CAF7A' : '#E0894A', borderRadius: 6 }}/>}
                    {ahora != null && <div style={{ position: 'absolute', top: -3, bottom: -3, width: 3, left: pc(ahora), background: '#fff' }}/>}
                    {refNum != null && <div title="Referencia" style={{ position: 'absolute', top: -5, bottom: -5, width: 2, left: pc(refNum), background: '#F2C14E' }}/>}
                  </div>
                )
              })()}
              {m.modo === 'max' && refNum != null && <div style={{ fontSize: 11, opacity: .85, marginTop: 4 }}>Referencia {refNum}° {mejor != null ? (mejor >= refNum ? '· ✓ la pasa' : '· aún por debajo') : ''}</div>}
              {raro && <div style={{ fontSize: 12, color: '#F2C14E', marginTop: 4 }}>⚠ Lectura imposible: no cuenta</div>}
            </div>
          )}
          {fase === 'midiendo' && (
            <div style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(176,90,90,.9)', color: '#fff', borderRadius: 10, padding: '8px 14px', textAlign: 'right' }}>
              <div style={{ fontSize: 12 }}>{m.modo === 'analisis' ? 'Grabando' : etiqueta}{m.modo === 'reps' && reloj != null ? ` · quedan ${reloj} s` : ''}</div>
              <div style={{ fontSize: 40, fontWeight: 800 }}>{m.modo === 'crono' ? `${reloj ?? 0} s` : m.modo === 'reps' ? (mejor ?? 0) : m.modo === 'max' ? (mejor != null ? `${mejor}°` : '—') : '●'}</div>
            </div>
          )}
          {estado && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#fff', padding: 20, textAlign: 'center' }}>{estado}</div>}
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 14, display: 'flex', justifyContent: 'center', gap: 10 }}>
            {fase === 'colocar' && <button style={{ ...B, background: estado ? '#7d8a8c' : todoVerde ? '#2F6B4F' : '#3E7179', fontSize: 17, padding: '13px 26px', boxShadow: '0 3px 14px rgba(0,0,0,.35)' }}
              disabled={!!estado} onClick={cuentaAtras}>{estado ? 'Preparando…' : todoVerde ? 'Empezando…' : '● Empezar ya'}</button>}
            {fase === 'midiendo' && <button style={{ ...B, background: '#B05A5A', fontSize: 17, padding: '13px 26px', boxShadow: '0 3px 14px rgba(0,0,0,.35)' }} onClick={terminar}>■ Terminar</button>}
          </div>
        </div>
      )}
      {fase === 'colocar' && (
        <div style={{ fontSize: 13, color: '#6B6D6A', marginTop: 8, lineHeight: 1.7 }}>
          📏 Tablet a <b>2,5–3 m</b>, a la <b>altura de la cadera</b> · 📐 La cámara <b>perpendicular</b> al movimiento · 👕 Ropa ajustada, fondo despejado · 🔆 Luz de frente, no detrás.
          <br/>Cuando todo esté en verde empieza solo (3-2-1). {m.modo === 'max' ? 'Se para solo al volver a la postura de salida.' : ''}
        </div>
      )}
    </div>
  )
}

/** El movimiento entero, con el máximo marcado. */
function Grafica({ serie }: { serie: number[] }) {
  const W = 300, H = 70, max = Math.max(...serie), min = Math.min(...serie), r = (max - min) || 1
  const pts = serie.map((v, i) => `${(i / (serie.length - 1)) * W},${H - 6 - ((v - min) / r) * (H - 14)}`).join(' ')
  const iMax = serie.indexOf(max)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ marginTop: 8 }}>
      <line x1="0" y1={H - 2} x2={W} y2={H - 2} stroke="#ddd"/>
      <polyline points={pts} fill="none" stroke="#3E7179" strokeWidth="2.5"/>
      <circle cx={(iMax / (serie.length - 1)) * W} cy={H - 6 - ((max - min) / r) * (H - 14)} r="4" fill="#F2C14E"/>
    </svg>
  )
}
