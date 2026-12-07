'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
import Navegacion from '../Navegacion'
import Hoja3D from '../Hoja3D'

// 🏠 EN CASA (sql/app-21). Su semana: clases en el centro y sesiones cortas para casa que
// le pone el equipo. Cada ejercicio con su 3D; apunta cada serie por repeticiones o por
// segundos (como se le puso) y marca «Sesión hecha». Y «Mi casa»: su material, su tiempo
// y cuántas veces a la semana, para que le preparéis lo que le venga bien.

export const MATERIAL_CASA = ['Esterilla', 'Silla', 'Gomas', 'Mancuernas', 'Kettlebell', 'Fitball', 'Escaleras', 'Step', 'Bici estática', 'Barra de dominadas', 'Rodillo', 'Banco']
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ll = (x: any) => x !== '' && x != null
const porTiempo = (e: any) => ll(e.tiempo) && !ll(e.reps)
const pauta = (e: any) => { const v = porTiempo(e) ? `${e.tiempo} s` : ll(e.reps) ? `${e.reps}` : ''; return [ll(e.series) && v ? `${e.series} × ${v}` : v, ll(e.peso) ? `${e.peso} kg` : ll(e.banda) ? `banda ${String(e.banda).toLowerCase()}` : ''].filter(Boolean).join(' · ') }

export default function EnCasa() {
  const [d, setD] = useState<any>(undefined)
  const [dia, setDia] = useState(0)                    // 0 = hoy … 6
  const [abierta, setAbierta] = useState<any>(null)    // la sesión que está haciendo
  const [hechas, setHechas] = useState<Record<string, string[]>>({})   // ejercicio → valores de cada serie
  const [ver3d, setVer3d] = useState<any>(null)
  const [guardado, setGuardado] = useState(false)
  const [prefs, setPrefs] = useState(false)
  const cargar = () => supabase.rpc('app_mi_casa').then(({ data }) => setD(data ?? null))
  useEffect(() => { cargar() }, [])
  const res = useMemo(() => resolverEtiquetas(d?.etiquetas || []), [d])
  const animDe = (e: any) => { try { return e?.anim ? animacionDe(e.anim, res) : null } catch { return null } }

  if (d === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (d === null) return <div className="capp-centro"><h1>En casa</h1><p>Muy pronto podrás entrenar también en casa.</p><p><a href="/app" style={{ color: 'var(--tinta)', fontWeight: 700 }}>Volver</a></p></div>

  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const semana = Array.from({ length: 7 }, (_, i) => { const f = new Date(hoy); f.setDate(f.getDate() + i); return f })
  const diaSem = (f: Date) => ((f.getDay() + 6) % 7) + 1          // 1 lunes … 7 domingo
  const casaDe = (f: Date) => (d.sesiones || []).filter((s: any) => (s.dias || []).includes(diaSem(f)))
  const citasDe = (f: Date) => (d.citas || []).filter((c: any) => c.fecha === iso(f))
  const hecha = (f: Date, s: any) => (d.hechas || []).some((h: any) => h.fecha === iso(f) && h.sesion_id === s.sesion_id)
  const f = semana[dia]

  async function terminar() {
    const items = (abierta.partes || []).flatMap((p: any) => p.ejercicios || []).filter((e: any) => e.id).map((e: any) => {
      const vals = hechas[e.id] || []
      return { ejercicio_id: e.id, hecho: vals.some(v => ll(v)), series: vals.filter(v => ll(v)).map(v => porTiempo(e) ? { segundos: Number(v) } : { reps: Number(v), peso: ll(e.peso) ? Number(e.peso) : undefined }) }
    })
    const { data } = await supabase.rpc('app_guardar_casa', { aid: abierta.id, items })
    if (data) { setGuardado(true); cargar() }
  }

  // HACIENDO UNA SESIÓN
  if (abierta) return (
    <>
      <main className="capp-col capp-con-nav capp-ses">
        <header className="capp-hola"><small>🏠 En casa</small><h1>{abierta.nombre}</h1></header>
        {guardado ? <div className="capp-aviso-ok capp-casa-ok"><b>✓ ¡Sesión hecha!</b><p>Suma a tus cromos. ¡Muy bien!</p>
          <button type="button" className="capp-boton" onClick={() => { setAbierta(null); setGuardado(false); setHechas({}) }}>Volver</button></div> : <>
          {(abierta.partes || []).map((p: any, i: number) => (
            <section key={i} className="capp-parte">
              {p.nombre && <h2>{p.nombre}</h2>}
              {(p.ejercicios || []).map((e: any, k: number) => {
                const n = Math.max(1, Number(e.series) || 1), vals = hechas[e.id] || []
                const poner = (j: number, v: string) => setHechas(h => { const a = [...(h[e.id] || [])]; a[j] = v; return { ...h, [e.id]: a } })
                return <div key={k} className="capp-casa-ej">
                  <div className="cab">
                    <span className="img">{e.imagen ? <img src={e.imagen} alt=""/> : null}</span>
                    <span className="txt"><b>{e.nombre}</b><small>{pauta(e)}</small></span>
                    {animDe(e) && <button type="button" className="capp-ver3d" onClick={() => setVer3d(e)}>▶ Ver</button>}
                  </div>
                  <div className="series">{Array.from({ length: n }, (_, j) => (
                    <label key={j}><input inputMode="numeric" value={vals[j] ?? ''} placeholder={porTiempo(e) ? String(e.tiempo || '') : String(e.reps || '')}
                      onChange={ev => poner(j, ev.target.value.replace(/[^0-9]/g, ''))}/><small>{porTiempo(e) ? 's' : 'rep'}</small></label>))}
                    <button type="button" className="todo" onClick={() => setHechas(h => ({ ...h, [e.id]: Array.from({ length: n }, () => String(porTiempo(e) ? e.tiempo || '' : e.reps || '')) }))}>✓ Como me tocaba</button>
                  </div>
                </div>
              })}
            </section>
          ))}
          <button type="button" className="capp-cita-si" onClick={terminar}>✓ Sesión hecha</button>
          <button type="button" className="capp-cita-no" style={{ color: 'var(--gris)' }} onClick={() => setAbierta(null)}>Volver</button>
        </>}
      </main>
      {ver3d && animDe(ver3d) && <Hoja3D nombre={ver3d.nombre} pauta={pauta(ver3d)} imagen={ver3d.imagen} anim={animDe(ver3d)!}
        prescripcion={{ lado: ver3d.lado, regimen: ver3d.regimen, agarre: ver3d.agarre }} logo={d.logo ?? null} onCerrar={() => setVer3d(null)}/>}
      <Navegacion/>
    </>
  )

  // SU SEMANA
  return (
    <>
      <main className="capp-col capp-con-nav capp-ses">
        <header className="capp-hola"><small>Tu semana</small><h1>🏠 En casa</h1></header>
        <div className="capp-casa-semana">{semana.map((x, i) => {
          const c = citasDe(x).length > 0, k = casaDe(x).length > 0
          return <button key={i} type="button" className={`${i === dia ? 'on' : ''}${k ? ' casa' : ''}${c ? ' centro' : ''}`} onClick={() => setDia(i)}>
            {DIAS[diaSem(x) - 1]}<b>{x.getDate()}</b><i>{c ? '🏢' : ''}{k ? '🏠' : ''}</i></button>
        })}</div>
        {citasDe(f).map((c: any, i: number) => <div key={i} className="capp-casa-tarj centro">🏢 <b>Clase en el centro</b><span>{c.hora}</span></div>)}
        {casaDe(f).map((s: any) => (
          <button key={s.id} type="button" className="capp-casa-tarj" onClick={() => { setAbierta(s); setGuardado(false); setHechas({}) }}>
            🏠 <b>{s.nombre}</b><span>{hecha(f, s) ? '✓ Hecha' : dia === 0 ? '¡Hoy!' : 'Ver'}</span></button>
        ))}
        {!citasDe(f).length && !casaDe(f).length && <div className="capp-vacio">Día libre. ¡Descansa o sal a caminar!</div>}
        {!(d.sesiones || []).length && <div className="capp-vacio" style={{ marginTop: 10 }}>Aún no tienes sesiones para casa. Tu entrenador te las preparará con lo que tengas.</div>}

        <section className="capp-sec">
          <button type="button" className="capp-estado-nueva" onClick={() => setPrefs(!prefs)}>🧰 Mi casa: material y tiempo</button>
          {prefs && <Prefs p={d.prefs} onHecho={() => { setPrefs(false); cargar() }}/>}
        </section>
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
