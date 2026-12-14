'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PROTOCOLOS, Protocolo, Medida, Lado, Cuerpo, Pt, IDX, Vista, cuerpo, itemDe, itemPorEdad, mediana } from '@/lib/camara'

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
export type Res = { valor?: number, marcas?: Record<string, boolean | undefined>, datos?: string[], foto?: string, serie?: number[]
  /** El ítem y la postura elegidos en la cámara (si el movimiento tiene varias posturas). */
  item?: string, postura?: string }
const LADO_SIE: Record<Lado, string> = { izq: 'izquierdo', der: 'derecho' }
export const edadDe = (f?: string | null) => { if (!f) return null; const d = new Date(f + 'T12:00:00'), h = new Date(); let e = h.getFullYear() - d.getFullYear(); if (h < new Date(h.getFullYear(), d.getMonth(), d.getDate())) e--; return e }

/** El protocolo de cámara de un test de la biblioteca, si lo tiene. */
export const protocoloDe = (test: any) => PROTOCOLOS.find(p => p.test === test?.nombre) || null

/** Por lado del test ('izquierdo' | 'derecho' | 'bilateral'): los ítems con lo medido y una nota. */
export type PorLado = Record<string, { items: any[], obs: string }>

/** LA CÁMARA ELEGIDA (frontal o trasera) se queda para las siguientes medidas y para la próxima vez. */
let camaraGuardada: 'environment' | 'user' | null = null
const camaraInicial = (): 'environment' | 'user' => {
  if (camaraGuardada) return camaraGuardada
  try { const c = localStorage.getItem('sie_camara'); if (c === 'user' || c === 'environment') return (camaraGuardada = c) } catch {}
  return 'environment'
}
/** La postura elegida para cada movimiento se recuerda (si se cambia a tumbado, sigue tumbado). */
const posturaGuardada: Record<string, string> = {}

/** ICONOS DE LA APP DEL CLIENTE (solo con «esperar»; en SIE se queda como estaba). blanco = sobre botón de color. */
const IcoC = ({ n, blanco }: { n: string, blanco?: boolean }) =>
  <img src={`/app-iconos/${n}.png`} alt="" style={{ width: '1.3em', height: '1.3em', verticalAlign: '-0.3em', marginRight: 6, filter: blanco ? 'brightness(0) invert(1)' : undefined }}/>
const icoCheck = (t: string) => /de lado/i.test(t) ? 'de_lado' : /frente/i.test(t) ? 'de_frente' : /luz/i.test(t) ? 'luz' : ''

/** Hablar (instrucciones y cuenta atrás). Sin voz en el aparato, no pasa nada. */
let voz = true
function decir(t: string) {
  if (!voz || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; u.rate = 1; window.speechSynthesis.speak(u) } catch { /* sin voz */ }
}

/** La foto del mejor momento: de dataURL al almacén privado. Devuelve la ruta. */
async function subirFoto(dataUrl: string, pacienteId?: string | null): Promise<string | null> {
  // Como mucho 10 s por foto: si la red se cuelga, se guarda sin ella y «Guardar» no se queda bloqueado.
  return Promise.race([subirFotoYa(dataUrl, pacienteId), new Promise<null>(r => setTimeout(() => r(null), 10000))])
}
async function subirFotoYa(dataUrl: string, pacienteId?: string | null): Promise<string | null> {
  try {
    const blob = await (await fetch(dataUrl)).blob()
    const ruta = `camara/${pacienteId || 'sin-ficha'}/${crypto.randomUUID()}.jpg`
    const { error } = await supabase.storage.from('documentos').upload(ruta, blob, { contentType: 'image/jpeg', upsert: false })
    return error ? null : ruta
  } catch { return null }
}

export default function CamaraTest({ prot, test, paciente, accion, onCerrar, esperar = false }: {
  esperar?: boolean
  prot: Protocolo, test: any, paciente?: { id?: string | null, fecha_nacimiento?: string | null } | null
  accion: { texto: string, hacer: (r: PorLado) => Promise<void> | void }
  onCerrar?: () => void
}) {
  const [elegidas, setElegidas] = useState<string[]>(prot.medidas.map(m => m.id))
  const [ladoUnico, setLadoUnico] = useState<Lado>('der')
  const [res, setRes] = useState<Record<string, Res>>({})       // `${medida}|${lado}`
  const [paso, setPaso] = useState<{ m: Medida, lado: Lado } | null>(null)
  // Se abre directamente en la cámara con la primera medida.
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
  const todos = prot.medidas.flatMap(m => lados.map(lado => ({ m, lado })))
    .sort((a, b) => (a.lado === b.lado ? 0 : a.lado === 'der' ? -1 : 1) || (a.m.vista === b.m.vista ? 0 : a.m.vista === 'lado' ? -1 : 1))
  const pasos = todos.filter(p => elegidas.includes(p.m.id))
  const clave = (p: { m: Medida, lado: Lado }) => `${p.m.id}|${p.lado}`
  const pendientes = pasos.filter(p => !res[clave(p)])

  /** El ítem del test al que va una medida (el de la postura elegida, si la hay). */
  const itemDeMedida = (items: any[], m: Medida, r?: Res) => {
    const edad = edadDe(paciente?.fecha_nacimiento)
    const nom = r?.item || m.item
    return nom === '@edad' ? itemPorEdad(items, edad) : nom ? (itemDe(items, nom) || (m.item ? itemDe(items, m.item) : null)) : null
  }
  function itemsDe(lado: Lado, rutas: Record<string, string>) {
    const items = (test?.items || []).map((i: any) => ({ ...i, valor: '', marcado: false }))
    const obs: string[] = []
    for (const m of prot.medidas) {
      const r = res[`${m.id}|${lado}`]; if (!r) continue
      const it = itemDeMedida(items, m, r)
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
  const nLado = (l: Lado) => prot.porLados ? (l === 'izq' ? 'izquierdo' : 'derecho') : ''

  if (!arrancado && pasos.length) { setArrancado(true); setPaso(pasos[0]) }

  /* LA LISTA DE LA IZQUIERDA (fuera de la cámara): qué hay, qué está hecho y con cuánto.
     Se puede saltar a cualquiera, quitar los que no se quieran hacer y terminar cuando se quiera. */
  const Lista = (
    <div style={{ background: '#fff', border: '1px solid #E4E0D6', borderRadius: 12, padding: 10, alignSelf: 'start' }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#3E7179', textTransform: 'uppercase', letterSpacing: .5, marginBottom: 6 }}>{test?.nombre || prot.test}</div>
      {!prot.porLados && (
        <div style={{ fontSize: 11.5, color: '#6B6D6A', marginBottom: 6 }}>Pie de apoyo / lado:{' '}
          {(['izq', 'der'] as Lado[]).map(l => <button key={l} onClick={() => setLadoUnico(l)} style={{ ...btn(ladoUnico === l), padding: '3px 9px', fontSize: 12, marginLeft: 3 }}>{l === 'izq' ? 'Izq.' : 'Der.'}</button>)}
        </div>
      )}
      <div style={{ display: 'grid', gap: 4 }}>
        {todos.map(p => {
          const k = clave(p), r = res[k], dentro = elegidas.includes(p.m.id), ahora = paso && clave(paso) === k
          return (
            <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 7px', borderRadius: 8, background: ahora ? '#EBF4F5' : 'transparent', border: ahora ? '1px solid #5FAEB9' : '1px solid transparent', opacity: dentro ? 1 : .45 }}>
              <input type="checkbox" checked={dentro} title="Hacerlo o no" onChange={e => setElegidas(x => e.target.checked ? [...x, p.m.id] : x.filter(y => y !== p.m.id))}/>
              <button disabled={!dentro} onClick={() => setPaso(p)} style={{ flex: 1, textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: dentro ? 'pointer' : 'default', fontFamily: 'inherit', fontSize: 13, color: '#2A3B3D' }}>
                {p.m.nombre}{nLado(p.lado) ? <span style={{ color: '#6B6D6A' }}> · {nLado(p.lado)}</span> : null}
              </button>
              <span style={{ fontSize: 12, fontWeight: 700, color: r ? '#2F6B4F' : ahora ? '#3E7179' : '#9CA3AF', whiteSpace: 'nowrap' }}>{r ? `✓ ${resumen(p.m, r)}` : ahora ? '● ahora' : 'pendiente'}</span>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
        {paso && pendientes.some(p => clave(p) !== clave(paso)) && <button style={btn(true)} onClick={() => { const i = pasos.findIndex(p => clave(p) === clave(paso)); setPaso(pasos.slice(i + 1).find(p => !res[clave(p)]) || pendientes.find(p => clave(p) !== clave(paso)) || null) }}>Siguiente ▶</button>}
        <button style={{ ...btn(true), background: '#2F6B4F' }} disabled={!Object.keys(res).length} onClick={() => setPaso(null)}>✓ Todo listo</button>
      </div>
    </div>
  )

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
    // Solo las posiciones que este test tiene como ítem (si queda una sola, no se enseña elegir).
    const mPaso: Medida = paso.m.posturas ? { ...paso.m, posturas: paso.m.posturas.filter(p => { const x = itemDe(test?.items || [], p.item); return x && (x.nombre || '').toLowerCase().trim() === p.item.toLowerCase().trim() }) } : paso.m
    const ant = it ? anterior[`${it.nombre}|${prot.porLados ? LADO_SIE[paso.lado] : 'bilateral'}`] : undefined
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap-reverse', gap: 12, alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 220px', maxWidth: 300 }}>{Lista}</div>
        <div style={{ flex: '999 1 420px', minWidth: 0 }}><Grabar key={`${paso.m.id}|${paso.lado}`} m={mPaso} lado={paso.lado} num={{ i: Math.max(0, i) + 1, n: pasos.length }} cambio={cambio} referencia={ref} anterior={ant} refNum={refNum} auto={!prot.porLados} esperar={esperar}
          onListo={r => {
            const nuevos = { ...res, [clave(paso)]: r }
            setRes(nuevos)
            const sig = pasos.slice(i + 1).find(x => !nuevos[clave(x)]) || pasos.find(x => !nuevos[clave(x)])
            setPaso(sig || null)
          }}
          onSalir={() => setPaso(null)}/></div>
      </div>
    )
  }

  // EL FINAL: los grados de cada movimiento, lado a lado, y guardar.
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 2 }}>{pendientes.length ? 'Te faltan algunas medidas' : '✓ Todo medido'}</div>
      <div style={{ fontSize: 13, color: '#6B6D6A', marginBottom: 10 }}>{pendientes.length ? `${pendientes.length} sin hacer. Puedes seguir o guardar lo que hay.` : 'Revisa los resultados y guárdalos en el test.'}</div>
      <Resumen prot={prot} lados={lados} res={res} elegidas={elegidas} test={test} porLados={prot.porLados}
        onRepetir={(m, l) => setPaso({ m, lado: l })}/>
      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <button style={{ ...btn(true), background: '#2F6B4F', fontSize: 16, padding: '12px 22px' }} disabled={ocupado || !Object.keys(res).length} onClick={aplicar}>{ocupado ? 'Guardando fotos…' : esperar ? <><IcoC n="guardar" blanco/>{accion.texto}</> : `✓ ${accion.texto}`}</button>
        {pendientes.length > 0 && <button style={btn(true)} onClick={() => setPaso(pendientes[0])}>▶ Seguir con lo que falta</button>}
        {onCerrar && <button style={btn()} onClick={onCerrar}>Cancelar</button>}
      </div>
      {aviso && <div style={{ marginTop: 10, fontSize: 14, color: '#B05A5A' }}>{aviso}</div>}
    </div>
  )
}

/** EL RESUMEN: cada movimiento con sus dos lados en barras que crecen, la referencia y ↺. */
function Resumen({ prot, lados, res, elegidas, test, porLados, onRepetir }: {
  prot: Protocolo, lados: Lado[], res: Record<string, Res>, elegidas: string[], test: any, porLados: boolean, onRepetir: (m: Medida, l: Lado) => void
}) {
  const [crece, setCrece] = useState(false)
  useEffect(() => { const t = setTimeout(() => setCrece(true), 80); return () => clearTimeout(t) }, [])
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {prot.medidas.filter(m => elegidas.includes(m.id)).map(m => {
        const it = m.item && m.item !== '@edad' ? itemDe(test?.items || [], m.item) : null
        const ref = it?.umbral != null && it.umbral !== '' && isFinite(Number(it.umbral)) ? Number(it.umbral) : null
        const top = m.rango ? m.rango[1] : m.modo === 'crono' ? 60 : m.modo === 'reps' ? 30 : 180
        const pc = (x: number) => `${Math.max(0, Math.min(100, x / top * 100))}%`
        return (
          <div key={m.id} style={{ background: '#fff', border: '1px solid #E4E0D6', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>{m.nombre}</div>
            {lados.map(l => {
              const r = res[`${m.id}|${l}`], v = r?.valor
              const bajo = ref != null && v != null && m.modo === 'max' ? v < ref : null
              return (
                <div key={l} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 90px', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 12, color: '#6B6D6A' }}>{porLados ? (l === 'izq' ? 'Izquierdo' : 'Derecho') : 'Resultado'}</span>
                  {m.modo === 'analisis'
                    ? <span style={{ fontSize: 13 }}>{r ? resumen(m, r) : '—'}{r?.datos?.length ? <span style={{ color: '#6B6D6A' }}> · {r.datos.join(' · ')}</span> : null}</span>
                    : <div style={{ position: 'relative', height: 16, background: '#F0EEE8', borderRadius: 8 }}>
                        {v != null && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: crece ? pc(v) : '0%', transition: 'width .9s cubic-bezier(.2,.8,.2,1)', borderRadius: 8, background: bajo == null ? '#5FAEB9' : bajo ? '#E0894A' : '#4CAF7A' }}/>}
                        {ref != null && <div title={`Referencia ${ref}`} style={{ position: 'absolute', top: -3, bottom: -3, width: 2, left: pc(ref), background: '#C9A227' }}/>}
                      </div>}
                  <span style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                    {m.modo !== 'analisis' && <b style={{ fontSize: 15 }}>{v != null ? resumen(m, r!) : '—'}</b>}
                    <button title={r ? 'Repetir' : 'Medir'} onClick={() => onRepetir(m, l)} style={{ border: 0, background: '#E8E7E1', borderRadius: 99, padding: '3px 8px', cursor: 'pointer', fontSize: 12 }}>{r ? '↺' : '●'}</button>
                  </span>
                </div>
              )
            })}
            {ref != null && m.modo === 'max' && <div style={{ fontSize: 11, color: '#6B6D6A' }}>Línea dorada: referencia {ref}°{porLados && lados.every(l => res[`${m.id}|${l}`]?.valor != null) ? ` · diferencia entre lados ${Math.abs((res[`${m.id}|der`]!.valor! - res[`${m.id}|izq`]!.valor!))}°` : ''}</div>}
          </div>
        )
      })}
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
  // El talón y la punta del pie, MediaPipe los ve con menos seguridad: se les pide menos.
  const dentro = pts.every((p, k) => (p.visibility ?? 1) > (/talon|pie/.test(m.puntos[k]) ? 0.3 : 0.55) && p.x > 0.02 && p.x < 0.98 && p.y > 0.02 && p.y < 0.98)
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

function Grabar({ m, lado, num, cambio, referencia, anterior, refNum, auto, onListo, onSalir, esperar = false }: {
  esperar?: boolean
  m: Medida, lado: Lado, num: { i: number, n: number }, cambio: string, referencia: string, anterior?: { fecha: string, valor: number }
  /** El valor de referencia del ítem (para la barra en directo). */
  refNum?: number
  /** Test de un solo lado: el lado se coge solo (el que mira a la cámara). */
  auto?: boolean
  onListo: (r: Res) => void, onSalir: () => void
}) {
  const video = useRef<HTMLVideoElement>(null), lienzo = useRef<HTMLCanvasElement>(null)
  const flujoRef = useRef<MediaStream | null>(null)
  const [estado, setEstado] = useState('Cargando el detector…')
  const [camara, setCamara] = useState<'environment' | 'user'>(camaraInicial)
  // HORIZONTAL o VERTICAL: al girar la tablet se vuelve a pedir la cámara con esa forma
  // (antes se quedaba en vertical y no entraba una persona sentada o tumbada).
  const [horiz, setHoriz] = useState(() => typeof window === 'undefined' || window.innerWidth >= window.innerHeight)
  useEffect(() => {
    const mira = () => setHoriz(window.innerWidth >= window.innerHeight)
    window.addEventListener('resize', mira); window.addEventListener('orientationchange', mira)
    return () => { window.removeEventListener('resize', mira); window.removeEventListener('orientationchange', mira) }
  }, [])
  const [fase, setFase] = useState<Fase>('colocar')
  /* EMPEZAR (app del cliente): hasta pulsarlo no se comprueba nada ni arranca la cuenta atrás.
     Después salen las comprobaciones en amarillo, se ponen en verde y, con todo en verde, 3-2-1. */
  const [armado, setArmado] = useState(!esperar)
  const [checks, setChecks] = useState<Check[]>([])
  const [cuenta, setCuenta] = useState<number | null>(null)
  const [ahora, setAhora] = useState<number | null>(null)
  const [mejor, setMejor] = useState<number | null>(null)
  const [reloj, setReloj] = useState<number | null>(null)
  const [hablar, setHablar] = useState(voz)
  const [resul, setResul] = useState<Res | null>(null)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [manual, setManual] = useState('')
  const [aspecto, setAspecto] = useState(() => typeof window !== 'undefined' && window.innerHeight > window.innerWidth ? 3 / 4 : 16 / 9)
  /** El lado que se mide de verdad: el elegido o, si es automático, el que mira a la cámara. */
  const [ladoV, setLadoV] = useState<Lado>(lado)
  const [vivo, setVivo] = useState<{ t: string, ok: boolean | null }[]>([])
  /* LA POSTURA (tumbado, de pie, sentado…): se cambia aquí mismo sin salir de la cámara.
     Cambia cómo se explica, desde dónde se graba y a qué ítem del test va. */
  const [postura, setPostura] = useState<string>(() => (m.posturas?.some(p => p.k === posturaGuardada[m.id]) ? posturaGuardada[m.id] : m.posturas?.[0]?.k) || '')
  const pos = m.posturas?.find(p => p.k === postura) || null
  const vistaV = pos?.vista || m.vista, comoV = pos?.como || m.como
  const [raro, setRaro] = useState(false)
  const g = useRef({ fase: 'colocar' as Fase, ini: null as Cuerpo | null, max: null as number | null, v0: null as number | null, vuelta: 0,
    ventana: [] as number[], fot: [] as Cuerpo[], serie: [] as number[], foto: '' as string, fotos: [] as string[], ultFoto: 0,
    reps: 0, fase2: '' as '' | 'abajo' | 'arriba', t0: 0, enAire: false, bajadas: 0, fin: false, okDesde: 0, frame: 0, luz: null as number | null, lado: lado as Lado, armado: !esperar, vista: ((m.posturas?.find(p => p.k === posturaGuardada[m.id]) || m.posturas?.[0])?.vista || m.vista) as Vista })
  const ponFase = (f: Fase) => { g.current.fase = f; setFase(f) }
  // Al volver del resultado (Repetir) el vídeo es otro: se le vuelve a dar la cámara.
  useEffect(() => {
    const v = video.current, f = flujoRef.current
    if (fase !== 'resultado' && v && f && v.srcObject !== f) { v.srcObject = f; v.play().catch(() => {}) }
  }, [fase])

  useEffect(() => { cargarDetector().then(() => setEstado('')).catch(e => setEstado('No se ha podido cargar el detector: ' + e.message)) }, [])
  useEffect(() => {
    let flujo: MediaStream | null = null
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: camara, width: { ideal: horiz ? 1280 : 720 }, height: { ideal: horiz ? 720 : 1280 } }, audio: false })
      .then(s => { flujo = s; flujoRef.current = s; if (video.current) { video.current.srcObject = s; video.current.play() } })
      .catch(e => setEstado('Sin acceso a la cámara: ' + e.message))
    return () => flujo?.getTracks().forEach(t => t.stop())
  }, [camara, horiz])
  // Al llegar a cada medida: qué toca y, si hay que cambiar de postura, se dice.
  useEffect(() => { decir(`${cambio ? cambio + '. ' : ''}${m.nombre}. ${comoV}`) }, []) // eslint-disable-line react-hooks/exhaustive-deps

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
  function repetir() { g.current.okDesde = 0; g.current.armado = !esperar; setArmado(!esperar); setResul(null); setCorrigiendo(false); ponFase('colocar') }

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
      if (auto && s.vista === 'lado' && (s.fase === 'colocar') && s.frame % 6 === 0) {
        const zi = lm[11]?.z ?? 0, zd = lm[12]?.z ?? 0, l: Lado = zi < zd ? 'izq' : 'der'
        if (l !== s.lado) { s.lado = l; setLadoV(l) }
      }
      const c = cuerpo(lm as Pt[], s.lado, cv.width, cv.height)
      const ok = m.puntos.every(k => (c.s[k].visibility ?? 1) > (/talon|pie/.test(k) ? 0.3 : 0.55))
      ctx.lineWidth = 6; ctx.strokeStyle = ok ? '#5FAEB9' : '#D4A24E'; ctx.fillStyle = '#fff'
      ctx.beginPath(); m.puntos.forEach((k, i) => i ? ctx.lineTo(c.s[k].x, c.s[k].y) : ctx.moveTo(c.s[k].x, c.s[k].y)); ctx.stroke()
      m.puntos.forEach(k => { ctx.beginPath(); ctx.arc(c.s[k].x, c.s[k].y, 9, 0, 7); ctx.fill() })

      // 1. COLOCAR: comprobaciones y, con todo en verde 1,2 s seguidos, la cuenta atrás.
      if (s.fase === 'colocar' || s.fase === 'cuenta') {
        s.ini = c
        if (m.vivo && s.frame % 3 === 0) setVivo(m.vivo(c, c))
        if (m.valor && ok) { const x = m.valor(c); if (x != null) setAhora(Math.round(x)) }
        if (s.fase === 'colocar' && s.frame % 6 === 0) {
          const ch = comprobar(lm, { ...m, vista: s.vista }, s.lado, cv.width, cv.height, s.luz); setChecks(ch)
          if (ch.every(x => x.ok) && s.armado) { if (!s.okDesde) s.okDesde = performance.now(); else if (performance.now() - s.okDesde > 1200) cuentaAtras() }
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
        <button onClick={onSalir} style={gris}>Resumen</button>
        <span style={{ fontSize: 12, background: '#EBF4F5', color: '#3E7179', borderRadius: 99, padding: '3px 10px', fontWeight: 600 }}>{num.i} de {num.n}</span>
        <b style={{ fontSize: 17 }}>{m.nombre} · {ladoV === 'izq' ? 'lado izquierdo' : 'lado derecho'}{auto && vistaV === 'lado' ? ' (el que mira a la cámara)' : ''}</b>
        <span style={{ flex: 1 }}/>
        <button onClick={() => { voz = !voz; setHablar(voz); if (!voz) window.speechSynthesis?.cancel() }} style={gris} title="Instrucciones habladas">{hablar ? '🔊' : '🔇'}</button>
        <button onClick={() => setCamara(c => { const n = c === 'environment' ? 'user' : 'environment'; camaraGuardada = n; try { localStorage.setItem('sie_camara', n) } catch {}; return n })} style={gris}>{camara === 'user' ? 'Cámara frontal' : 'Cámara trasera'} ⇄</button>
      </div>
      {cambio && fase !== 'resultado' && (
        <div style={{ fontSize: 16, fontWeight: 700, background: '#FFF4D9', color: '#7A5A12', border: '2px solid #F2C14E', padding: '10px 14px', borderRadius: 10, marginBottom: 8 }}>↻ {cambio}</div>
      )}
      <div style={{ fontSize: 14, background: '#EBF4F5', color: '#3E7179', padding: '9px 12px', borderRadius: 8, marginBottom: 8 }}>
        {esperar && <IcoC n={vistaV === 'lado' ? 'de_lado' : 'de_frente'}/>}<b>{vistaV === 'lado' ? 'De lado' : 'De frente'}</b>{vistaV === 'lado' ? <>, {ladoV === 'izq' ? 'el lado IZQUIERDO' : 'el lado DERECHO'} hacia la cámara</> : ''}. {comoV}
      </div>
      {m.posturas && m.posturas.length > 1 && fase !== 'midiendo' && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: '#6B6D6A' }}>Posición:</span>
          {m.posturas.map(p => (
            <button key={p.k} onClick={() => { posturaGuardada[m.id] = p.k; setPostura(p.k); g.current.vista = p.vista || m.vista; g.current.okDesde = 0; decir(p.como) }}
              style={{ border: 0, borderRadius: 99, padding: '7px 13px', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', background: postura === p.k ? '#3E7179' : '#E8E7E1', color: postura === p.k ? '#fff' : '#333' }}>{p.t}</button>
          ))}
        </div>
      )}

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
              <button style={gris} onClick={repetir}>{esperar ? <IcoC n="repetir"/> : '↺ '}Repetir</button>
              {m.modo !== 'analisis' && <button style={gris} onClick={() => setCorrigiendo(c => !c)}>✎ Corregir a mano</button>}
              <button style={{ ...B, background: '#2F6B4F' }} onClick={() => {
                const v = corrigiendo && manual.trim() !== '' && isFinite(Number(manual)) ? Number(manual) : resul.valor
                onListo({ ...resul, valor: v, ...(pos?.item ? { item: pos.item, postura: pos.t } : {}) })
              }}>✓ Vale{num.i < num.n ? ', siguiente' : ''}</button>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ position: 'relative', background: '#111', borderRadius: 12, overflow: 'hidden', margin: '0 auto', width: '100%', maxWidth: `calc(${horiz ? 72 : 80}vh * ${aspecto})`, aspectRatio: String(aspecto) }}>
          <video ref={video} playsInline muted
            onLoadedMetadata={e => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) setAspecto(v.videoWidth / v.videoHeight) }}
            onResize={e => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) setAspecto(v.videoWidth / v.videoHeight) }}
            style={{ width: '100%', height: '100%', display: 'block', transform: camara === 'user' ? 'scaleX(-1)' : undefined }}/>
          <canvas ref={lienzo} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: camara === 'user' ? 'scaleX(-1)' : undefined }}/>
          {/* 1. COLOCAR: la silueta guía y las comprobaciones. */}
          {fase === 'colocar' && !estado && (
            <>
              <div style={{ position: 'absolute', ...(/tumbad|boca (arriba|abajo)|sentad|supino|prono|en el suelo/i.test(comoV || '') ? { top: '22%', bottom: '6%', left: '6%', right: '6%' } : { top: '4%', bottom: '4%', left: horiz ? '30%' : '14%', right: horiz ? '30%' : '14%' }), border: '3px dashed rgba(95,174,185,.8)', borderRadius: 16, pointerEvents: 'none' }}/>
              <div style={{ position: 'absolute', top: 12, left: 12, display: 'grid', gap: 6 }}>
                {armado && checks.map((x, i) => <div key={i} style={{ background: x.ok ? 'rgba(47,107,79,.92)' : 'rgba(212,162,78,.95)', color: '#fff', borderRadius: 10, padding: '6px 11px', fontSize: 14 }}>{esperar && icoCheck(x.t) ? <IcoC n={icoCheck(x.t)} blanco/> : (x.ok ? '✓ ' : '⚠ ')}{x.t}</div>)}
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
              disabled={!!estado || (esperar && armado)} onClick={() => { if (!armado) { g.current.armado = true; g.current.okDesde = 0; setArmado(true); decir('Colócate. Cuando todo esté en verde, empezamos') } else cuentaAtras() }}>
              {estado ? 'Preparando…' : !armado ? (esperar ? <><IcoC n="empezar" blanco/>Empezar</> : '▶ Empezar') : esperar ? (todoVerde ? 'Empezando…' : 'Colócate hasta que todo esté en verde') : todoVerde ? 'Empezando…' : '● Empezar ya'}</button>}
            {fase === 'midiendo' && <button style={{ ...B, background: '#B05A5A', fontSize: 17, padding: '13px 26px', boxShadow: '0 3px 14px rgba(0,0,0,.35)' }} onClick={terminar}>■ Terminar</button>}
          </div>
        </div>
      )}
      {fase === 'colocar' && esperar && (
        <div style={{ fontSize: 14, color: '#4A4D4A', marginTop: 10, lineHeight: 1.5, display: 'grid', gap: 8 }}>
          <div><IcoC n="movil_apoyado"/>Apoya el móvil de pie a <b>2–3 m</b>, a la <b>altura de la cadera</b>.</div>
          <div><IcoC n="luz"/>Con <b>luz de frente</b>, no detrás. Ropa ajustada y fondo despejado.</div>
          <div><IcoC n="empezar"/>Pulsa <b>Empezar</b> y colócate: cuando todo esté en verde, empieza solo (3-2-1).</div>
        </div>
      )}
      {fase === 'colocar' && !esperar && (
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
