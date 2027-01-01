'use client'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { AnimEjercicio } from '@/lib/anim3d/tipos'
import { RirElegir, EsfuerzoElegir } from './Feedback'
import { supabase } from '@/lib/supabase'
import { mejorDe } from './series'
import Ico from './Ico'
import { leerMedias, guardarMedias, borrarMedias, vieneAReanudar, horaCorta, type Medias } from './entrenoMedias'
import { CAPS, consejo, PREF_DEFECTO, type PrefEst } from '@/lib/dosisCap'

const Animacion3D = dynamic(() => import('@/components/Animacion3D'), { ssr: false })

/**
 * ENTRENANDO: la sesión, un ejercicio cada vez (Entreno · «▶ Empezar»).
 * Arriba la animación 3D (o la foto); debajo sus series, ya rellenas con lo de la última
 * vez (o lo que le toca), y «✓ Serie hecha». Al marcarla salta el DESCANSO con cuenta atrás
 * (+15 s / saltar) y aviso al acabar. Al terminar un ejercicio, las repes en la recámara;
 * al terminar la sesión se guarda (onTerminar) y se pregunta cuánto le ha costado.
 */
export type EjEntreno = {
  id: string, nombre: string, imagen?: string | null, anim?: AnimEjercicio | null
  series: number, reps?: number | null, segundos?: number | null, peso?: number | null, banda?: string | null
  prescripcion?: { lado?: string | null, regimen?: string | null, agarre?: string | null } | null
  /** Su estímulo (fuerza, hiper…) y su descanso en segundos (Mi forma de entrenar, 22 dic). */
  cap?: string | null, descanso?: number | null
  /** Su parte (calentar, principal, calma): el circuito y las superseries son de la principal. */
  parte?: string
}
/** ESTRUCTURA (Manu, 22 dic): ejercicio a ejercicio, en circuito o en superseries. */
export type Estructura = 'uno' | 'circuito' | 'superseries'
export type SerieHecha = { reps?: number, peso?: number, segundos?: number }
export type Resultado = { id: string, hecho: boolean, series: SerieHecha[], rir: number | null }
const DESCANSO = 60

/** Pitido corto y vibración al acabar el descanso (si el móvil lo permite). */
/** MANTENER PULSADO PARA SUMAR RÁPIDO (Manu, 1 ene): un toque suma de uno en uno; si se deja
    el dedo, repite solo y, pasado un momento, salta de 5 en 5 (o de 15 s en 15 s). */
function Pulsa({ paso, grande, onPaso, style, children }: { paso: number, grande: number, onPaso: (d: number) => void, style?: React.CSSProperties, children: React.ReactNode }) {
  const t = useRef<any>(null), n = useRef(0), fn = useRef(onPaso); fn.current = onPaso
  const para = () => { clearTimeout(t.current); t.current = null }
  const bucle = () => { n.current++; fn.current(n.current > 6 ? grande : paso); t.current = setTimeout(bucle, n.current > 6 ? 170 : 110) }
  useEffect(() => para, [])
  return <button type="button" style={style}
    onPointerDown={e => { e.preventDefault(); n.current = 0; fn.current(paso); para(); t.current = setTimeout(bucle, 420) }}
    onPointerUp={para} onPointerLeave={para} onPointerCancel={para} onContextMenu={e => e.preventDefault()}
    onClick={e => { if (e.detail === 0) fn.current(paso) }}>{children}</button>
}

/** LA MISMA BASE EN TODOS LOS ENTRENOS (Manu, 1 ene): si nadie marcó cómo se hace, el programa
    propone. Por repeticiones, concéntrico (baja en 3 s, sube en 1 s); lo que venga marcado
    (entrenador, Crear mi sesión, biblioteca) manda. */
function prescribir(e: EjEntreno, pref?: PrefEst | null): any {
  const p = e.prescripcion || {}
  // El estímulo: el suyo o, si va por repeticiones, el que sale de ellas; con las repes en reserva.
  const r = e.reps || 0
  const cap = e.cap || (e.segundos == null && r > 0 ? (r <= 3 ? 'fmax' : r <= 6 ? 'fuerza' : r <= 12 ? 'hiper' : r <= 20 ? 'fres' : 'res') : null)
  const f = cap ? (pref || PREF_DEFECTO).tabla[cap] : null
  return { ...p, regimen: p.regimen || (e.segundos == null && e.reps != null ? 'Concéntrico' : null),
    estimulo: cap ? CAPS.find(c => c[0] === cap)?.[1] || null : null,
    reserva: f ? `deja ${f.rirMin === f.rirMax ? f.rirMin : `${f.rirMin}–${f.rirMax}`} en reserva` : null }
}

function aviso() {
  try { navigator.vibrate?.([200, 100, 200]) } catch {}
  try {
    const C = (window as any).AudioContext || (window as any).webkitAudioContext; if (!C) return
    const c = new C(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; o.connect(g); g.connect(c.destination)
    g.gain.setValueAtTime(.25, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .5); o.start(); o.stop(c.currentTime + .5)
  } catch {}
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`

export default function Entrenando({ nombre, ejercicios: ejercicios0, ultimo, logo, onTerminar, onSalir, onLista, guardable, pref, estructura = 'uno', estr }: {
  estructura?: Estructura
  /** Opciones de la estructura: ejercicios por grupo y descansos entre ejercicios y al acabar la vuelta. */
  estr?: { n: number, descEntre: number, descFin: number } | null
  /** Mi forma de entrenar: si verifica el esfuerzo, «¿cuántas te quedaban?» tras cada ejercicio y un consejo al final. */
  pref?: PrefEst | null
  nombre: string, ejercicios: EjEntreno[], ultimo: Record<string, SerieHecha>, logo?: string | null
  onTerminar: (r: Resultado[]) => Promise<string | null>, onSalir: () => void
  /** «¿Te ha gustado? Guárdala»: al acabar, guardarla en «Mis sesiones» (Entrena ya). */
  guardable?: boolean
  /** «Lista»: pasar a la lista de siempre (solo si aún no ha hecho nada). */
  onLista?: () => void
}) {
  /* ENTRENO A MEDIAS (Manu, 31 dic): si el móvil cerró la app, al volver se pregunta si continuar.
     Se reanuda con los mismos ejercicios (aunque la sesión se genere distinta al volver). */
  const [medias, setMedias] = useState<Medias | null>(() => { const m = leerMedias(); return m && m.nombre === nombre && m.ruta === (typeof location !== 'undefined' ? location.pathname : '') ? m : null })
  const [ejercicios, setEjercicios] = useState<EjEntreno[]>(ejercicios0)
  // Lo de cada ejercicio: sus series (la de arriba hecha o no) y su RIR.
  const inicial = (e: EjEntreno): SerieHecha => {
    const u = ultimo[e.id] || {}
    // Lo que le toca (si su entrenador lo puso); si no, lo de la última vez.
    return e.segundos ? { segundos: e.segundos || u.segundos } : { reps: e.reps || u.reps || 10, ...(e.peso || u.peso ? { peso: e.peso || u.peso || 0 } : {}) }
  }
  const [res, setRes] = useState<Resultado[]>(() => ejercicios.map(e => ({ id: e.id, hecho: false, series: [], rir: null })))
  const [i, setI] = useState(0)
  const [valor, setValor] = useState<SerieHecha>(() => ejercicios[0] ? inicial(ejercicios[0]) : {})
  const [fase, setFase] = useState<'serie' | 'descanso' | 'rir' | 'repaso' | 'revisar' | 'guardando' | 'fin'>('serie')
  const [quedan, setQuedan] = useState(DESCANSO)
  const [descT, setDescT] = useState(DESCANSO)
  const verifica = !!pref?.verificar
  // Los grupos de la parte principal: todos juntos (circuito) o de dos en dos (superseries).
  const [grupos] = useState<number[][]>(() => {
    if (estructura === 'uno') return []
    const pri = ejercicios.map((x, k) => ({ x, k })).filter(o => o.x.parte === 'principal').map(o => o.k)
    if (pri.length < 2) return []
    // De n en n (circuito de 3-5, superseries de 2-3); si sobra uno suelto, se une al último grupo.
    const n = Math.max(2, estr?.n || (estructura === 'circuito' ? pri.length : 2))
    const g: number[][] = []; for (let a = 0; a < pri.length; a += n) g.push(pri.slice(a, a + n))
    if (g.length > 1 && g[g.length - 1].length === 1) g[g.length - 2].push(...g.pop()!)
    return g.filter(x => x.length > 1)
  })
  const grupoDe = (k: number) => grupos.find(g => g.includes(k)) || null
  const [pend, setPend] = useState<null | (() => void)>(null)
  const [eid, setEid] = useState<string | null>(null)
  const [error, setError] = useState('')
  /* RÉCORDS Y META (sql/app-45): lo mejor que había hecho en cada ejercicio (antes de
     esta sesión) y, al acabar, cómo va su semana. */
  const [hist, setHist] = useState<any[] | null>(null)
  const [logros, setLogros] = useState<string[]>([])
  const [semana, setSemana] = useState<any>(null)
  useEffect(() => { supabase.rpc('app_mi_progreso').then(({ data }) => setHist(((data as any)?.registros) || [])) }, [])
  const t0 = useRef(Date.now()), [reloj, setReloj] = useState(0)
  const reanudar = (m: Medias) => { setEjercicios(m.ejercicios); setRes(m.res); setI(m.i); setValor(m.valor || {}); t0.current = m.t0; setFase('serie'); setMedias(null) }
  // Viene de «Continuar» del aviso: sin volver a preguntar.
  useEffect(() => { if (medias && vieneAReanudar()) reanudar(medias) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Se guarda a cada paso (y así también si el móvil cierra la app sin avisar).
  useEffect(() => {
    if (medias || !['serie', 'descanso', 'rir'].includes(fase) || !res.some(x => x.series.length)) return
    guardarMedias({ nombre, ruta: location.pathname, url: location.pathname + location.search.replace(/[?&]reanudar=1/, ''), ts: Date.now(), t0: t0.current,
      ejercicios, res, i, valor, va: i + 1, total: ejercicios.length })
  }, [res, i, valor, fase]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setReloj(Math.round((Date.now() - t0.current) / 1000)), 1000); return () => clearInterval(t) }, [])
  // La cuenta atrás del descanso.
  useEffect(() => {
    if (fase !== 'descanso') return
    if (quedan <= 0) { aviso(); setFase('serie'); return }
    const t = setTimeout(() => setQuedan(q => q - 1), 1000); return () => clearTimeout(t)
  }, [fase, quedan])

  if (medias) return (
    <div className="capp-entr" style={{ padding: '40px 20px', textAlign: 'center' }}>
      <h2>Tienes este entreno a medias</h2>
      <p className="sub">Empezado a las {horaCorta(medias.t0)} · ejercicio {medias.va} de {medias.total}. ¿Quieres continuar donde lo dejaste?</p>
      <button type="button" className="capp-boton" onClick={() => reanudar(medias)}>Continuar</button>
      <button type="button" className="capp-boton secundario" style={{ marginTop: 8 }} onClick={() => { borrarMedias(); setMedias(null) }}>Empezar de nuevo</button>
    </div>
  )
  const e = ejercicios[i], r = res[i]
  if (!e) return null
  const hechas = r.series.length, total = Math.max(1, e.series || 1)
  const progreso = (res.reduce((n, x, k) => n + Math.min(x.series.length, ejercicios[k].series || 1), 0)) / ejercicios.reduce((n, x) => n + (x.series || 1), 0)
  const pauta = [`${total} × ${e.segundos ? e.segundos + ' s' : (e.reps || '') + (e.reps ? ' reps' : '')}`, e.peso ? `${e.peso} kg` : e.banda ? `banda ${String(e.banda).toLowerCase()}` : ''].filter(Boolean).join(' · ')
  const u = ultimo[e.id]

  function cambiar(k: keyof SerieHecha, d: number) { setValor(v => ({ ...v, [k]: Math.max(0, Math.round(((v[k] || 0) + d) * 10) / 10) })) }
  function poner(nuevo: Resultado[]) { setRes(nuevo) }
  /** Pasar a otro ejercicio del grupo (con lo último que hizo en él) y, si toca, descansar antes. */
  function cambiarA(m: number, vuelta: boolean, r0: Resultado[]) {
    const ult = r0[m].series[r0[m].series.length - 1]
    setI(m); setValor(ult ? { ...ult } : inicial(ejercicios[m]))
    // Al cerrar la vuelta, el descanso de la vuelta; entre ejercicios, el suyo (o ninguno).
    // Sin «Descansos por estímulo» (en Hazme y Mis sesiones), sin cuenta atrás (22 dic).
    const dT = pref && !pref.descansos ? 0 : vuelta ? (estr?.descFin || (pref?.descansos && ejercicios[m].descanso) || DESCANSO) : (estr?.descEntre || 0)
    if (dT > 0) { setQuedan(dT); setDescT(dT); setFase('descanso') } else setFase('serie')
  }
  function serieHecha() {
    const nuevo = res.map((x, k) => k === i ? { ...x, hecho: true, series: [...x.series, valor] } : x); poner(nuevo)
    const G = grupoDe(i)
    if (G) {
      // CIRCUITO / SUPERSERIES: una serie de cada uno seguido; al cerrar la vuelta, descanso.
      const queda = (m: number) => nuevo[m].series.length < Math.max(1, ejercicios[m].series || 1)
      const pos = G.indexOf(i)
      let dest: number | null = null, vuelta = false
      for (let d = 1; d <= G.length; d++) { const m = G[(pos + d) % G.length]; if (queda(m)) { dest = m; vuelta = pos + d >= G.length; break } }
      const ir = () => {
        if (dest != null) return cambiarA(dest, vuelta, nuevo)
        const j = Math.max(...G) + 1
        if (j < ejercicios.length) { setI(j); setValor(inicial(ejercicios[j])); setFase('serie') } else terminar(nuevo)
      }
      if (!queda(i) && verifica && e.cap) { setPend(() => ir); setFase('rir') } else ir()
      return
    }
    const dT = (pref?.descansos && e.descanso) || DESCANSO
    if (hechas + 1 < total) { if (pref && !pref.descansos) setFase('serie'); else { setQuedan(dT); setDescT(dT); setFase('descanso') } }
    // Sin «¿cuánto te costó?» al acabar cada ejercicio: saturaba (Manu, 19 dic). Solo si
    // ha activado «Verificar el esfuerzo» y el ejercicio tiene estímulo (22 dic).
    else if (verifica && e.cap) setFase('rir')
    else siguiente(nuevo)
  }
  function siguiente(r0 = res) {
    if (i + 1 < ejercicios.length) { setI(i + 1); setValor(inicial(ejercicios[i + 1])); setFase('serie') }
    // Al acabar, directo a la celebración (se guarda ya); «Revisa tu entreno» va después.
    else if (r0.some(x => x.hecho)) terminar(r0)
    else terminar(r0)
  }
  /** REPASO: corregir lo apuntado de una serie antes de guardar. */
  function corregir(ei: number, si: number, k: keyof SerieHecha, d: number) {
    setRes(rs => rs.map((x, a) => a !== ei ? x : { ...x, series: x.series.map((s, b) => b !== si ? s : { ...s, [k]: Math.max(0, Math.round(((s[k] || 0) + d) * 10) / 10) }) }))
  }
  async function terminar(r0 = res) {
    if (!r0.some(x => x.hecho)) { borrarMedias(); onSalir(); return }
    setFase('guardando'); setError('')
    // Récords: más peso, o (sin peso) más repeticiones o más segundos que su mejor marca.
    if (hist) {
      const l: string[] = []
      r0.filter(x => x.hecho).forEach(x => {
        const ej0 = ejercicios.find(z => z.id === x.id); if (!ej0) return
        const ej = { nombre: ej0.nombre.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' } as any)[c]) }
        const antes = hist.filter((h: any) => h.e === x.id).map((h: any) => mejorDe(h.s)); if (!antes.length) return
        const a = { peso: Math.max(...antes.map(m => m.peso)), reps: Math.max(...antes.map(m => m.reps)), seg: Math.max(...antes.map(m => m.seg)) }
        const h = mejorDe(x.series)
        if (h.peso > 0 && a.peso > 0 && h.peso > a.peso) {
          const reps = Math.max(...x.series.filter(z => (z.peso || 0) === h.peso).map(z => z.reps || 0))
          l.push(`${ej.nombre} · <b>${h.peso} kg${reps ? ' × ' + reps : ''}</b> <small>(antes ${a.peso} kg)</small>`)
        } else if (!(h.peso > 0) && h.seg > 0 && a.seg > 0 && h.seg > a.seg) l.push(`${ej.nombre} · <b>${h.seg} s</b> <small>(antes ${a.seg} s)</small>`)
        else if (!(h.peso > 0) && !(h.seg > 0) && h.reps > 0 && a.reps > 0 && h.reps > a.reps) l.push(`${ej.nombre} · <b>${h.reps} reps</b> <small>(antes ${a.reps})</small>`)
      })
      setLogros(l)
    }
    const id = await onTerminar(r0)
    if (!id) { setError('No se ha podido guardar. Inténtalo otra vez.'); setFase('repaso'); return }
    borrarMedias(); setEid(id); setFase('fin')
    supabase.rpc('app_mi_semana').then(({ data, error }) => { if (!error && data) setSemana(data) })
  }

  /* AL TERMINAR (maqueta de Manu y Blanca, 19 dic): la célula lo celebra, un resumen corto,
     «¿cuánto te ha costado?» (una vez, para todo el entreno) y un solo camino: crear sus
     entrenamientos o volver al inicio. */
  if (fase === 'fin' || fase === 'guardando') return (
    <div className="capp-entr fin capp-fin2">
      <div className="hecho">
        {/* LA CÉLULA, sin fondo y viva: lo celebra con sus chispas y se puede tocar. */}
        {fase === 'fin' ? <div className="cel-fiesta">
          <iframe src="/app-avatar/celula.html?modo=app&pct=100&mini=1&escena=1" title="Tu célula lo celebra"
            onLoad={e => { const w = (e.target as HTMLIFrameElement).contentWindow; [400, 2200, 4200].forEach(t => setTimeout(() => w?.postMessage({ tipo: 'sie-final' }, location.origin), t)) }}/>
        </div> : <span className="ok">✓</span>}
        <h2>{fase === 'guardando' ? 'Guardando…' : '¡Entreno hecho!'}</h2>
        {fase === 'fin' && <div className="resumen"><div><b>{Math.max(1, Math.round(reloj / 60))}</b><small>minutos</small></div><div><b>{res.filter(x => x.hecho).length}</b><small>ejercicios</small></div><div><b>{res.reduce((n, x) => n + x.series.length, 0)}</b><small>series</small></div></div>}
        {fase === 'fin' && logros.length > 0 && <div className="logros"><h4><Ico n="i_trofeo"/> ¡{logros.length === 1 ? 'Nuevo récord' : 'Nuevos récords'}!</h4>{logros.map((t, k) => <div key={k} dangerouslySetInnerHTML={{ __html: t }}/>)}</div>}
        {fase === 'fin' && semana?.meta && <div className="semana-fin">{(semana.esta || 0) >= semana.meta
          ? <><Ico n="i_hecho"/> <b>Meta de la semana cumplida</b> · {semana.esta} de {semana.meta} días{semana.racha > 0 ? <><br/><span style={{ color: '#C0601A' }}><Ico n="i_racha"/> {semana.racha} {semana.racha === 1 ? 'semana' : 'semanas'} seguidas</span></> : null}</>
          : <>Llevas <b>{semana.esta} de {semana.meta}</b> días esta semana. ¡Te {semana.meta - semana.esta === 1 ? 'queda 1' : `quedan ${semana.meta - semana.esta}`}!</>}</div>}
        {fase === 'fin' && verifica && <Consejos ejercicios={ejercicios} res={res} pref={pref!}/>}
        {fase === 'fin' && <EsfuerzoElegir entrenoId={eid}/>}
        {fase === 'fin' && guardable && <GuardarSesion ids={ejercicios.map(e => e.id)}/>}
        {fase === 'fin' && <button type="button" className="capp-boton secundario revisa" onClick={() => setFase('revisar')}><Ico n="i_nota"/> Revisa tu entreno</button>}
        {fase === 'fin' && <a className="capp-boton dorado" href="/app/casa"><Ico n="i_lista"/> Crea tus entrenamientos</a>}
        {fase === 'fin' && <a className="capp-boton secundario" href="/app">Volver al inicio</a>}
      </div>
    </div>
  )

  /* REPASO AL ACABAR: lo apuntado de cada ejercicio, para corregir las repes (o los
     segundos o los kilos) que de verdad hizo. Luego se guarda. */
  if (fase === 'repaso' || fase === 'revisar') return (
    <div className="capp-entr repaso" style={{ padding: '16px 14px 30px' }}>
      <h2 style={{ margin: '4px 0 4px' }}>Repasa lo que hiciste</h2>
      <p className="suave" style={{ marginTop: 0 }}>Si alguna serie fue distinta, corrígela con − y +. Luego guarda.</p>
      {res.map((x, ei) => !x.hecho ? null : (
        <div key={x.id} style={{ background: '#fff', color: '#262825', borderRadius: 16, padding: '10px 12px', marginBottom: 10 }}>
          <b style={{ display: 'block', marginBottom: 6 }}>{ejercicios[ei].nombre}</b>
          {x.series.map((s, si) => (
            <div key={si} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
              <span style={{ width: 22, color: '#888' }}>{si + 1}</span>
              {(s.segundos != null ? ['segundos'] : ['reps', ...(s.peso != null ? ['peso'] : [])]).map(k => (
                <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Pulsa paso={k === 'segundos' ? -5 : -1} grande={k === 'segundos' ? -15 : -5} onPaso={d => corregir(ei, si, k as any, d)} style={{ width: 32, height: 32, borderRadius: 99, border: '1px solid #ddd', background: '#fff', fontSize: 16 }}>−</Pulsa>
                  <b style={{ minWidth: 30, textAlign: 'center' }}>{(s as any)[k] ?? 0}</b>
                  <Pulsa paso={k === 'segundos' ? 5 : 1} grande={k === 'segundos' ? 15 : 5} onPaso={d => corregir(ei, si, k as any, d)} style={{ width: 32, height: 32, borderRadius: 99, border: '1px solid #ddd', background: '#fff', fontSize: 16 }}>+</Pulsa>
                  <small style={{ color: '#888' }}>{k === 'segundos' ? 'seg' : k === 'peso' ? 'kg' : 'reps'}</small>
                </span>))}
            </div>))}
        </div>))}
      {error && <p className="error">{error}</p>}
      {fase === 'revisar'
        ? <button type="button" className="capp-boton" onClick={async () => {
            const { data, error: e2 } = await supabase.rpc('app_corregir_entreno', { eid, items: res.map(x => ({ ejercicio_id: x.id, series: x.series })) })
            if (e2 || !data) { setError(e2 && /app_corregir_entreno/.test(e2.message) ? 'Aún no se puede corregir (falta un paso en el centro).' : 'No se ha podido guardar.'); return }
            setError(''); setFase('fin')
          }}>✓ Guardar los cambios</button>
        : <button type="button" className="capp-boton" onClick={() => terminar()}>✓ Guardar la sesión</button>}
      {fase === 'revisar' && <button type="button" className="capp-boton secundario" style={{ marginTop: 8 }} onClick={() => setFase('fin')}>Volver</button>}
    </div>
  )

  if (fase === 'descanso') return (
    <div className="capp-entr descanso">
      <p>Descansa</p>
      <div className="reloj" style={{ background: `conic-gradient(#F2B33D ${Math.min(1, quedan / descT) * 360}deg, rgba(255,255,255,.14) 0)` }}><span>{mmss(quedan)}</span></div>
      <p className="suave">Bebe agua y respira 🙂</p>
      <div className="dos">
        <button type="button" onClick={() => setQuedan(q => q + 15)}>+15 s</button>
        <button type="button" onClick={() => { setQuedan(0) }}>Saltar ⏭</button>
      </div>
      <div className="sig"><b>Siguiente:</b> serie {hechas + 1} de {total} · {e.nombre}</div>
    </div>
  )

  return (
    <div className="capp-entr">
      <div className="top">
        <button type="button" onClick={() => { if (!res.some(x => x.hecho) || confirm('¿Terminar aquí? Se guarda lo que llevas hecho.')) terminar() }}>✕ {res.some(x => x.hecho) ? 'Terminar' : 'Salir'}</button>
        <span>Ejercicio {i + 1} de {ejercicios.length}</span>
        {onLista && !res.some(x => x.hecho) ? <button type="button" onClick={onLista}>☰ Lista</button> : <span>{mmss(reloj)}</span>}
      </div>
      <div className="barra"><i style={{ width: `${Math.round(progreso * 100)}%` }}/></div>
      <div className="anim">
        {e.anim ? <Animacion3D anim={e.anim} alto={240} limpio prescripcion={prescribir(e, pref)} logoUrl={logo ?? null}/>
          : e.imagen ? <img src={e.imagen} alt=""/> : <span className="sin">{e.nombre}</span>}
      </div>
      <div className="nom"><h2>{e.nombre}</h2><p>{grupoDe(i) ? <b className="capp-estr">{estructura === 'circuito' ? 'Circuito' : 'Superserie'} {grupoDe(i)!.indexOf(i) + 1}/{grupoDe(i)!.length}</b> : null}{nombre} · {pauta}</p></div>

      {fase === 'rir' ? <div className="rir">
        <RirElegir max={7} valor={r.rir} onCambio={v => poner(res.map((x, k) => k === i ? { ...x, rir: v } : x))}/>
        {error && <p className="error">{error}</p>}
        <button type="button" className="capp-boton" onClick={() => { if (pend) { const f = pend; setPend(null); f() } else siguiente() }}>{pend || i + 1 < ejercicios.length ? 'Siguiente ejercicio ›' : 'Terminar la sesión'}</button>
      </div> : <>
        <div className="series">
          {Array.from({ length: total }, (_, k) => {
            const s = r.series[k]
            if (s) return <div key={k} className="s ok"><span className="n">✓</span>{s.segundos != null ? `${s.segundos} s` : `${s.reps} reps`}{s.peso ? ` · ${s.peso} kg` : ''}</div>
            if (k === hechas) return <div key={k} className="s act"><span className="n">{k + 1}</span>
              {valor.segundos != null
                ? <><div className="c"><Pulsa paso={-5} grande={-15} onPaso={d => cambiar('segundos', d)}>−</Pulsa><b>{valor.segundos}</b><Pulsa paso={5} grande={15} onPaso={d => cambiar('segundos', d)}>+</Pulsa></div><small>seg</small></>
                : <><div className="c"><Pulsa paso={-1} grande={-5} onPaso={d => cambiar('reps', d)}>−</Pulsa><b>{valor.reps}</b><Pulsa paso={1} grande={5} onPaso={d => cambiar('reps', d)}>+</Pulsa></div><small>reps</small>
                  {valor.peso != null ? <><div className="c"><Pulsa paso={-1} grande={-5} onPaso={d => cambiar('peso', d)}>−</Pulsa><b>{valor.peso}</b><Pulsa paso={1} grande={5} onPaso={d => cambiar('peso', d)}>+</Pulsa></div><small>kg</small></>
                    // Sin peso puesto ni historial: que también se pueda apuntar (Manu, 31 dic).
                    : <button type="button" className="mas-kg" onClick={() => setValor(v => ({ ...v, peso: 0 }))}>+ kg</button>}</>}
            </div>
            return <div key={k} className="s"><span className="n">{k + 1}</span><small>{e.segundos ? `${e.segundos} s` : `${e.reps || ''} reps`}{e.peso ? ` · ${e.peso} kg` : ''}</small></div>
          })}
        </div>
        {u && (u.reps || u.segundos) && <p className="marca"><Ico n="i_medalla"/> La última vez: {u.segundos ? `${u.segundos} s` : `${u.reps} reps`}{u.peso ? ` · ${u.peso} kg` : ''}. ¡A por ello!</p>}
        <div className="pie">
          <button type="button" className="capp-boton" onClick={serieHecha}>✓ Serie hecha</button>
          <button type="button" className="saltar" onClick={() => siguiente()}>Saltar este ejercicio</button>
        </div>
      </>}
    </div>
  )
}

/** ¿TE HA GUSTADO? GUÁRDALA (Entrena ya, 21 dic): la sesión que te ha tocado, a «Mis sesiones», con el nombre que quieras. */
function GuardarSesion({ ids }: { ids: string[] }) {
  const [nom, setNom] = useState(`Mi entreno · ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`)
  const [abierto, setAbierto] = useState(false)
  const [ok, setOk] = useState<boolean | null>(null)
  async function guardar() { const { data } = await supabase.rpc('app_guardar_sesion', { sid: null, nom, ejs: ids }); setOk(!!data) }
  if (ok) return <p className="capp-guardada"><Ico n="i_hecho"/> Guardada en <b>Mis sesiones</b>. La tienes en Entreno.</p>
  if (!abierto) return <button type="button" className="capp-boton dorado" onClick={() => setAbierto(true)}><Ico n="i_corazon"/> ¿Te ha gustado? Guarda esta sesión</button>
  return <div className="capp-guardar-ses"><input className="capp-campo" value={nom} onChange={e => setNom(e.target.value)} maxLength={80} aria-label="Nombre de la sesión"/>
    <button type="button" className="capp-boton" onClick={guardar}>Guardar en mis sesiones</button>{ok === false && <small>No se ha podido guardar. Prueba otra vez.</small>}</div>
}

/** ¿LLEGASTE AL ESTÍMULO? (22 dic): un consejo por ejercicio con las repes que le quedaban. */
function Consejos({ ejercicios, res, pref }: { ejercicios: EjEntreno[], res: Resultado[], pref: PrefEst }) {
  const l = ejercicios.map((e, k) => ({ e, r: res[k] })).filter(x => x.r?.hecho && x.e.cap)
  if (!l.length) return null
  return <div className="capp-consejos"><h4>¿Llegaste al estímulo?</h4>
    {l.map(({ e, r }) => { const c = consejo(e.cap, r.rir, pref); return <div key={e.id} className={c.ok === true ? 'ok' : c.ok === false ? 'no' : ''}>
      <b>{e.nombre}</b><small>{CAPS.find(x => x[0] === e.cap)?.[1]}{r.rir != null ? ` · te quedaban ${r.rir >= 7 ? '7 o más' : r.rir}` : ''}</small><p>{c.t}</p></div> })}
  </div>
}
