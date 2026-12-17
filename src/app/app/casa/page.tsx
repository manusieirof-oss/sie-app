'use client'
import Entrenando, { type EjEntreno, type Resultado, type SerieHecha } from '../Entrenando'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { rpc, guardado as enMemoria } from '../rapido'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
import Link from 'next/link'
import Navegacion from '../Navegacion'
import Ico from '../Ico'
import PestanasEntreno from '../PestanasEntreno'
import RegistroHecho from '../RegistroHecho'
import TuSemana from '../TuSemana'

// 🏠 EN CASA (sql/app-21). Su semana: clases en el centro y sesiones cortas para casa que
// le pone el equipo. Cada ejercicio con su 3D; apunta cada serie por repeticiones o por
// segundos (como se le puso) y marca «Sesión hecha». Y «Mi casa»: su material, su tiempo
// y cuántas veces a la semana, para que le preparéis lo que le venga bien.

const MATERIAL_CASA = ['Esterilla', 'Silla', 'Gomas', 'Mancuernas', 'Kettlebell', 'Fitball', 'Escaleras', 'Step', 'Bici estática', 'Barra de dominadas', 'Rodillo', 'Banco']
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ll = (x: any) => x !== '' && x != null
const porTiempo = (e: any) => ll(e.tiempo) && !ll(e.reps)
// Lo que lleva una sesión: cada serie, sus repeticiones (unos 3 s cada una) o su tiempo, y 30 s de descanso.
const minutosDe = (partes: any[]) => Math.max(1, Math.round((partes || []).flatMap((p: any) => p.ejercicios || []).reduce((t: number, e: any) => t + (Number(e.series) || 3) * ((porTiempo(e) ? Number(e.tiempo) || 30 : (Number(e.reps) || 10) * 3) + 30), 0) / 60))
const pauta = (e: any) => { const v = porTiempo(e) ? `${e.tiempo} s` : ll(e.reps) ? `${e.reps}` : ''; return [ll(e.series) && v ? `${e.series} × ${v}` : v, ll(e.peso) ? `${e.peso} kg` : ll(e.banda) ? `banda ${String(e.banda).toLowerCase()}` : ''].filter(Boolean).join(' · ') }

export default function EnCasa() {
  const [d, setD] = useState<any>(() => enMemoria('app_mi_casa'))
  const [dia, setDia] = useState(0)                    // 0 = hoy … 6
  const [abierta, setAbierta] = useState<any>(null)    // la sesión que está haciendo
  const [hechas, setHechas] = useState<Record<string, string[]>>({})   // ejercicio → valores de cada serie
  const [guardado, setGuardado] = useState(false)
  const [prefs, setPrefs] = useState(false)
  const [mias, setMias] = useState<any[]>([])
  const cargar = () => rpc('app_mi_casa').then(({ data }) => setD(data ?? null))
  useEffect(() => { cargar(); supabase.rpc('app_mis_sesiones').then(({ data }) => setMias((data as any[]) || [])) }, [])
  const cambiarDias = async (s: any, d: number) => {
    const dias = (s.dias || []).includes(d) ? s.dias.filter((x: number) => x !== d) : [...(s.dias || []), d]
    setD((o: any) => ({ ...o, sesiones: o.sesiones.map((x: any) => x.id === s.id ? { ...x, dias } : x) }))
    await supabase.rpc('app_casa_dias', { aid: s.id, dias })
  }
  // Y LA HORA a la que la hará (sale en el inicio, en «Lo siguiente»).
  async function cambiarHora(s: any, hora: string) {
    setD((o: any) => ({ ...o, sesiones: o.sesiones.map((x: any) => x.id === s.id ? { ...x, hora } : x) }))
    await supabase.rpc('app_casa_hora', { aid: s.id, hora })
  }
  const res = useMemo(() => resolverEtiquetas(d?.etiquetas || []), [d])
  const animDe = (e: any) => { try { return e?.anim ? animacionDe(e.anim, res) : null } catch { return null } }

  /* (Los hooks van TODOS antes de los «return» de cargando: con ellos después, al llegar los
     datos React veía más hooks que la vez anterior y saltaba «Algo ha fallado en esta pantalla».) */
  // LO DE LA ÚLTIMA VEZ de cada ejercicio (para rellenar las series al entrenar).
  const [prog] = useState<any>(() => enMemoria('app_mi_progreso'))
  const [ultimo, setUltimo] = useState<Record<string, SerieHecha>>({})
  useEffect(() => {
    const leer = (dp: any) => {
      const u: Record<string, SerieHecha> = {}, f: Record<string, string> = {}
      for (const r of dp?.registros || []) {
        if (f[r.e] && f[r.e] >= r.f) continue
        const s0 = (Array.isArray(r.s) ? r.s : []).find((x: any) => x && (x.reps || x.segundos)); if (!s0) continue
        f[r.e] = r.f; u[r.e] = { reps: Number(s0.reps) || undefined, peso: Number(s0.peso) || undefined, segundos: Number(s0.segundos) || undefined }
      }
      setUltimo(u)
    }
    if (prog) leer(prog)
    rpc('app_mi_progreso').then(({ data }) => { if (data) leer(data) })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (d === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (d === null) return <div className="capp-centro"><h1>En casa</h1><p>Muy pronto podrás entrenar también en casa.</p><p><a href="/app" style={{ color: 'var(--tinta)', fontWeight: 700 }}>Volver</a></p></div>

  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const semana = Array.from({ length: 7 }, (_, i) => { const f = new Date(hoy); f.setDate(f.getDate() + i); return f })
  const diaSem = (f: Date) => ((f.getDay() + 6) % 7) + 1          // 1 lunes … 7 domingo
  const casaDe = (f: Date) => (d.sesiones || []).filter((s: any) => (s.dias || []).includes(diaSem(f)))
  const citasDe = (f: Date) => (d.citas || []).filter((c: any) => c.fecha === iso(f))
  const hecha = (f: Date, s: any) => (d.hechas || []).some((h: any) => h.fecha === iso(f) && h.sesion_id === s.sesion_id)
  const f = semana[dia]

  /** Guarda la sesión hecha (sql/app-21) y sus repes en la recámara (sql/app-39). */
  async function guardarEntreno(r: Resultado[]): Promise<string | null> {
    const items = r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.series }))
    const { data } = await supabase.rpc('app_guardar_casa', { aid: abierta.id, items })
    if (!data) return null
    const rirs = Object.fromEntries(r.filter(x => x.rir != null).map(x => [x.id, x.rir]))
    if (Object.keys(rirs).length) await supabase.rpc('app_entreno_feedback', { eid: data, esf: null, rirs })
    cargar()
    return String(data)
  }

  // ENTRENANDO: un ejercicio cada vez (Entrenando.tsx).
  if (abierta) {
    const ejs: EjEntreno[] = (abierta.partes || []).flatMap((p: any) => p.ejercicios || []).filter((e: any) => e.id).map((e: any) => ({
      id: e.id, nombre: e.nombre, imagen: e.imagen, anim: animDe(e),
      series: Math.max(1, Number(e.series) || 1), reps: porTiempo(e) ? null : Number(e.reps) || null, segundos: porTiempo(e) ? Number(e.tiempo) || 30 : null,
      peso: ll(e.peso) ? Number(e.peso) : null, banda: e.banda || null, prescripcion: { lado: e.lado, regimen: e.regimen, agarre: e.agarre },
    }))
    return <Entrenando nombre={abierta.nombre} ejercicios={ejs} ultimo={ultimo} logo={d.logo ?? null} onTerminar={guardarEntreno} onSalir={() => setAbierta(null)}/>
  }

  // SU SEMANA
  return (
    <>
      <main className="capp-col capp-con-nav capp-ses">
        <PestanasEntreno/>
        <header className="capp-hola"><small>Tu semana</small><h1>🏠 En casa</h1></header>
        {/* META SEMANAL Y RACHA (TuSemana.tsx). */}
        <TuSemana/>
        {/* LO DE HOY: la sesión que toca (o la clase, o día libre) con «▶ Empezar». */}
        {(() => {
          const hoyS = casaDe(semana[0]), pend = hoyS.find((x: any) => !hecha(semana[0], x)), clase = citasDe(semana[0])[0]
          if (pend) { const n = (pend.partes || []).flatMap((p: any) => p.ejercicios || []).filter((e: any) => e.id).length
            return <section className="capp-hoy-entreno"><small>HOY · {semana[0].toLocaleDateString('es-ES', { weekday: 'long' }).toUpperCase()}</small><h2>{pend.nombre}</h2><p>Te la preparó tu entrenador para casa</p>
              <div className="meta"><span>⏱ {minutosDe(pend.partes)} min</span><span>{n} ejercicios</span></div>
              <button type="button" onClick={() => { setAbierta(pend); setGuardado(false); setHechas({}) }}>▶ Empezar</button></section> }
          if (hoyS.length) return <section className="capp-hoy-entreno hecho"><small>HOY</small><h2>✓ Ya has entrenado</h2><p>¡Muy bien! Mañana más.</p></section>
          if (clase) return <section className="capp-hoy-entreno"><small>HOY</small><h2>Clase en el centro</h2><p>A las {clase.hora}. ¡Te esperamos!</p></section>
          return <section className="capp-hoy-entreno libre"><small>HOY</small><h2>Día libre</h2><p>Descansa o sal a caminar. Si te apetece, haz una de tus sesiones de abajo.</p></section>
        })()}
        <div className="capp-casa-semana">{semana.map((x, i) => {
          const c = citasDe(x).length > 0, k = casaDe(x).length > 0
          return <button key={i} type="button" className={`${i === dia ? 'on' : ''}${k ? ' casa' : ''}${c ? ' centro' : ''}`} onClick={() => setDia(i)}>
            {DIAS[diaSem(x) - 1]}<b>{x.getDate()}</b><i>{c ? '🏢' : ''}{k ? '🏠' : ''}</i></button>
        })}</div>
        {citasDe(f).map((c: any, i: number) => <div key={i} className="capp-casa-tarj centro">🏢 <b>Clase en el centro</b><span>{c.hora}</span></div>)}
        {casaDe(f).map((s: any) => (
          <button key={s.id} type="button" className="capp-casa-tarj" onClick={() => { setAbierta(s); setGuardado(false); setHechas({}) }}>
            🏠 <b>{s.nombre}</b><small className="min">⏱ {minutosDe(s.partes)} min</small><span>{hecha(f, s) ? '✓ Hecha' : dia === 0 ? '¡Hoy!' : 'Ver'}</span></button>
        ))}
        {!citasDe(f).length && !casaDe(f).length && <div className="capp-vacio">Día libre. ¡Descansa o sal a caminar!</div>}
        {/* TUS SESIONES: las hace cuando quiera; elige él sus días. */}
        <section className="capp-sec">
          <h3>Tus sesiones para casa</h3>
          {d.prefs?.minutos ? <p className="capp-casa-tiempo">⏱ Tienes unos <b>{d.prefs.minutos} min</b> cada vez{d.prefs.veces ? ` · ${d.prefs.veces === 7 ? 'todos los días' : d.prefs.veces + ' veces a la semana'}` : ''}</p>
            : <button type="button" className="capp-link" onClick={() => setPrefs(true)}>Dinos cuánto tiempo tienes y qué material, para prepararte lo justo</button>}
          {(d.sesiones || []).map((s: any) => (
            <div key={s.id} className="capp-estado-mol">
              <b>{s.nombre}</b><small>⏱ unos {minutosDe(s.partes)} min · te la preparó tu entrenador</small>
              <div className="capp-casa-dias">{DIAS.map((x, i) => <button key={x} type="button" className={(s.dias || []).includes(i + 1) ? 'on' : ''} onClick={() => cambiarDias(s, i + 1)}>{x}</button>)}</div>
              <label className="capp-casa-hora"><Ico n="hora"/> A qué hora <input type="time" value={s.hora || ''} onChange={e => cambiarHora(s, e.target.value)}/></label>
              <button type="button" className="capp-boton" onClick={() => { setAbierta(s); setGuardado(false); setHechas({}) }}>Hacerla ahora</button>
            </div>
          ))}
          {mias.map((s: any) => (
            <div key={s.id} className="capp-estado-mol">
              <b>{s.nombre}</b><small>⏱ unos {Math.max(1, (s.ejercicios || []).length * 2)} min · tu sesión</small>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <Link href={`/app/entrenar/hacer?de=${s.id}`} className="capp-boton" style={{ flex: 1, textAlign: 'center', textDecoration: 'none' }}>Hacerla ahora</Link>
                <Link href={`/app/entrenar/sesion?id=${s.id}`} className="capp-boton secundario" style={{ textAlign: 'center', textDecoration: 'none' }}>Cambiar</Link>
              </div>
            </div>
          ))}
          {!(d.sesiones || []).length && !mias.length && <div className="capp-vacio">Aún no tienes sesiones para casa. Tu entrenador te las preparará, o créate una tú.</div>}
          <Link href="/app/entrenar/hazme" className="capp-estado-nueva" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 10, fontWeight: 800 }}>✨ Hazme una sesión</Link>
          <Link href="/app/entrenar/sesion" className="capp-estado-nueva" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 10 }}>＋ Crear mi sesión con mis ejercicios</Link>
        </section>

        <section className="capp-sec">
          <button type="button" className="capp-estado-nueva" onClick={() => setPrefs(!prefs)}>🧰 Mi casa: material y tiempo</button>
          {prefs && <Prefs p={d.prefs} onHecho={() => { setPrefs(false); cargar() }}/>}
        </section>
        <RegistroHecho/>
      </main>
      <Navegacion/>
    </>
  )
}

function Prefs({ p, onHecho }: { p: any, onHecho: () => void }) {
  const [mat, setMat] = useState<string[]>(p?.material || [])
  const [min, setMin] = useState<number | null>(p?.minutos ?? null)
  const [veces, setVeces] = useState<number | null>(p?.veces ?? null)
  const [ok, setOk] = useState(false)
  const guardar = async () => { const { data } = await supabase.rpc('app_guardar_prefs_casa', { material: mat, minutos: min, veces }); if (data) { setOk(true); setTimeout(onHecho, 1000) } }
  return (
    <div className="capp-estado-mol" style={{ marginTop: 10 }}>
      <b>¿Qué material tienes en casa?</b>
      <div className="capp-avisar-op">{MATERIAL_CASA.map(m => <button key={m} type="button" className={mat.includes(m) ? 'on' : ''} onClick={() => setMat(mat.includes(m) ? mat.filter(x => x !== m) : [...mat, m])}>{m}</button>)}</div>
      <b>¿Cuánto tiempo tienes cada vez?</b>
      <div className="capp-avisar-op">{[5, 10, 15, 20, 30].map(m => <button key={m} type="button" className={min === m ? 'on' : ''} onClick={() => setMin(m)}>{m} min</button>)}</div>
      <b>¿Cuántas veces a la semana?</b>
      <div className="capp-avisar-op">{[1, 2, 3, 4, 5, 7].map(m => <button key={m} type="button" className={veces === m ? 'on' : ''} onClick={() => setVeces(m)}>{m === 7 ? 'Todos los días' : m}</button>)}</div>
      {ok ? <p className="ok">✓ Guardado. Tu entrenador lo verá.</p> : <button type="button" className="capp-boton" onClick={guardar}>Guardar</button>}
    </div>
  )
}
