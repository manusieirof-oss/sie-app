'use client'
import { leerMedias, vieneAReanudar } from '../entrenoMedias'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { rpc, guardado as enMemoria } from '../rapido'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
import Entrenando, { type EjEntreno, type Resultado, type SerieHecha } from '../Entrenando'
import Navegacion from '../Navegacion'
import PestanasEntreno from '../PestanasEntreno'
import ChatEjercicio from '../ChatEjercicio'
import Ico from '../Ico'

// ENTRENO A DISTANCIA (de pago, sql/app-104). Lo activa el centro en su ficha y le pone sus
// sesiones con sus días. Aquí: su semana, qué toca cada día, hacer la sesión (apunta repes
// o segundos como se le puso) y, en cada ejercicio, 💬 para escribir o mandar un vídeo.

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ll = (x: any) => x !== '' && x != null
const porTiempo = (e: any) => ll(e.tiempo) && !ll(e.reps)
const pauta = (e: any) => {
  const v = porTiempo(e) ? `${e.tiempo} s` : ll(e.reps) ? `${e.reps} repes` : ''
  return [ll(e.series) && v ? `${e.series} × ${v}` : v, ll(e.peso) ? `${e.peso} kg` : ll(e.banda) ? `banda ${String(e.banda).toLowerCase()}` : ''].filter(Boolean).join(' · ')
}

export default function Distancia() {
  const [d, setD] = useState<any>(() => enMemoria('app_mi_distancia'))
  const [dia, setDia] = useState(0)
  const [abierta, setAbierta] = useState<any>(null)
  // Vuelve de «Continuar» (entreno a medias): se abre esa sesión.
  useEffect(() => { const m = leerMedias(); if (!d || abierta || !m || !vieneAReanudar()) return; const s = (d.sesiones || []).find((x: any) => x.nombre === m.nombre); if (s) setAbierta(s) }, [d]) // eslint-disable-line react-hooks/exhaustive-deps
  const [chat, setChat] = useState<{ id: string, nombre: string } | null>(null)
  const [ultimo, setUltimo] = useState<Record<string, SerieHecha>>({})
  const cargar = () => rpc('app_mi_distancia').then(({ data }) => setD(data ?? null))
  useEffect(() => { cargar() }, [])
  useEffect(() => {
    rpc('app_mi_progreso').then(({ data }) => {
      const u: Record<string, SerieHecha> = {}, f: Record<string, string> = {}
      for (const r of (data as any)?.registros || []) {
        if (f[r.e] && f[r.e] >= r.f) continue
        const s0 = (Array.isArray(r.s) ? r.s : []).find((x: any) => x && (x.reps || x.segundos)); if (!s0) continue
        f[r.e] = r.f; u[r.e] = { reps: Number(s0.reps) || undefined, peso: Number(s0.peso) || undefined, segundos: Number(s0.segundos) || undefined }
      }
      setUltimo(u)
    })
  }, [])
  const res = useMemo(() => resolverEtiquetas(d?.etiquetas || []), [d])
  const animDe = (e: any) => { try { return e?.anim ? animacionDe(e.anim, res) : null } catch { return null } }

  if (d === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (d === null) return (
    <><main className="capp-col capp-con-nav"><PestanasEntreno/>
      <div className="capp-vacio" style={{ marginTop: 30 }}>El entreno a distancia no está activado. Pregunta en tu centro.</div>
    </main><Navegacion/></>)

  async function guardar(r: Resultado[]): Promise<string | null> {
    const items = r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.series }))
    const { data } = await supabase.rpc('app_guardar_distancia', { aid: abierta.id, items })
    if (!data) return null
    const rirs = Object.fromEntries(r.filter(x => x.rir != null).map(x => [x.id, x.rir]))
    if (Object.keys(rirs).length) await supabase.rpc('app_entreno_feedback', { eid: data, esf: null, rirs })
    cargar()
    return String(data)
  }

  if (abierta) {
    const ejs: EjEntreno[] = (abierta.partes || []).flatMap((p: any) => p.ejercicios || []).filter((e: any) => e.id).map((e: any) => ({
      id: e.id, nombre: e.nombre, imagen: e.imagen, anim: animDe(e),
      series: Math.max(1, Number(e.series) || 1), reps: porTiempo(e) ? null : Number(e.reps) || null, segundos: porTiempo(e) ? Number(e.tiempo) || 30 : null,
      peso: ll(e.peso) ? Number(e.peso) : null, banda: e.banda || null, prescripcion: { lado: e.lado, regimen: e.regimen, agarre: e.agarre },
    }))
    return <Entrenando nombre={abierta.nombre} ejercicios={ejs} ultimo={ultimo} logo={d.logo ?? null} onTerminar={guardar} onSalir={() => setAbierta(null)}/>
  }

  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const semana = Array.from({ length: 7 }, (_, i) => { const f = new Date(hoy); f.setDate(f.getDate() + i); return f })
  const diaSem = (f: Date) => ((f.getDay() + 6) % 7) + 1
  const deDia = (f: Date) => (d.sesiones || []).filter((s: any) => (s.dias || []).includes(diaSem(f)))
  const hecha = (f: Date, s: any) => (d.hechas || []).some((h: any) => h.fecha === iso(f) && h.sesion_id === s.sesion_id)
  const f = semana[dia]
  const lista = deDia(f)
  const clases = (d.citas || []).filter((c: any) => c.fecha === iso(f))

  return (
    <>
      <main className="capp-col capp-con-nav capp-ses">
        <PestanasEntreno/>
        <header className="capp-hola"><h1>A distancia</h1></header>
        <div className="capp-dist-dias">
          {semana.map((x, i) => {
            const ss = deDia(x), todas = ss.length > 0 && ss.every((s: any) => hecha(x, s))
            return (
              <button key={i} type="button" className={i === dia ? 'on' : ''} onClick={() => setDia(i)}>
                <small>{i === 0 ? 'Hoy' : DIAS[diaSem(x) - 1]}</small><b>{x.getDate()}</b>
                {ss.length > 0 ? <i className={todas ? 'ok' : ''}/> : <i style={{ background: 'transparent' }}/>}
              </button>)
          })}
        </div>
        {clases.length > 0 && <p style={{ fontSize: 14, opacity: .75, margin: '0 0 10px' }}>Ese día tienes clase en el centro a las {clases.map((c: any) => c.hora).join(', ')}.</p>}
        {!lista.length && <div className="capp-vacio">Este día no tienes entreno a distancia. {(d.sesiones || []).length ? 'Toca otro día.' : 'Tu entrenador te pondrá tus sesiones muy pronto.'}</div>}
        {lista.map((s: any) => {
          const ejs = (s.partes || []).flatMap((p: any) => p.ejercicios || []).filter((e: any) => e.id)
          const ok = hecha(f, s)
          return (
            <section key={s.id} className="capp-dist-ses">
              <h4>{ok ? '✓ ' : ''}{s.nombre}</h4>
              <small>{ejs.length} ejercicios · te la preparó tu entrenador</small>
              {ejs.map((e: any, k: number) => {
                const c = d.chat?.[e.id]
                return (
                  <div key={k} className="capp-dist-ej">
                    {e.imagen ? <img src={e.imagen} alt=""/> : <Ico n="i_lista"/>}
                    <span><b>{e.nombre}</b><small>{pauta(e)}</small></span>
                    <button type="button" aria-label={`Hablar de ${e.nombre}`} onClick={() => setChat({ id: e.id, nombre: e.nombre })}>
                      💬{c?.nuevos > 0 && <sup>{c.nuevos}</sup>}
                    </button>
                  </div>)
              })}
              {dia === 0 || !ok ? <button type="button" className="capp-boton" onClick={() => setAbierta(s)}>{ok ? 'Hacerla otra vez' : 'Empezar'}</button> : null}
            </section>)
        })}
      </main>
      {chat && <ChatEjercicio ejercicio={chat} onCerrar={() => { setChat(null); cargar() }}/>}
      <Navegacion/>
    </>
  )
}
