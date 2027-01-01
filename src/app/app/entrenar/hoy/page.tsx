'use client'
import { PREF_DEFECTO } from '@/lib/dosisCap'
import { leerMedias, vieneAReanudar } from '../../entrenoMedias'
import type { Forma } from '@/lib/forma'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Entrenando, { type EjEntreno, type Resultado, type SerieHecha } from '../../Entrenando'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
import { useAlbum } from '../../progreso/CromoMini'
import { nivelDe, NIVELES } from '../../album/cromos'
import { prepararCatalogo, montarHazme, cambiarUno, intensidadDe, type Pedido, type EjHazme, type Preparado } from '@/lib/hazmeSesion'
import Ico from '../../Ico'

// «TU ENTRENO DE HOY» (Manu y Blanca, 19 dic): en 3 toques, entrar en la app → Entreno →
// esto, y ya tiene el entreno en la mano. Sale montado al abrir; arriba solo tres mandos
// (tiempo, estrellas de dificultad y cardio sí/no) y 🔄 para otro distinto.
const PARTES: [EjHazme['parte'], string][] = [['calentar', 'Calentamiento'], ['principal', 'Principal'], ['calma', 'Vuelta a la calma']]
const leer = () => { try { return JSON.parse(localStorage.getItem('capp_hoy') || '{}') } catch { return {} } }

export default function EntrenoHoy() {
  const g = typeof window !== 'undefined' ? leer() : {}
  const [datos, setDatos] = useState<any>(undefined)
  const [min, setMin] = useState<number>(g.min || 30)
  const [est, setEst] = useState<number>(g.est || 3)
  const [cardio, setCardio] = useState<boolean>(!!g.cardio)
  const [semilla, setSemilla] = useState(() => Math.floor(Math.random() * 1e6))
  const [lista, setLista] = useState<EjHazme[] | null>(null)
  const [entrenando, setEntrenando] = useState(false)
  // Vuelve de «Continuar» (entreno a medias): directo a entrenar.
  useEffect(() => { if (lista?.length && vieneAReanudar() && leerMedias()) setEntrenando(true) }, [lista]) // eslint-disable-line react-hooks/exhaustive-deps
  const [ultimo, setUltimo] = useState<Record<string, SerieHecha>>({})
  const alb = useAlbum()
  // LA FRANJA DEL CROMO: el color que lleva y cuántas veces le faltan para el siguiente.
  const franja = (id: string) => { const v = alb.mapa[id]?.vistas || 0, n = nivelDe(v), sg = NIVELES.find(x => x.desde > v && x.clase !== 'nuevo')
    const ant = n && v > 0 && n.clase !== 'nuevo' ? n.desde : 0
    return { clase: n && v > 0 ? n.clase : 'nuevo', pct: sg ? Math.round((100 * (v - ant)) / Math.max(1, sg.desde - ant)) : 100,
      txt: sg ? `${v}/${sg.desde} · ${sg.desde - v} más para ${sg.nombre.toLowerCase()}` : '💎 diamante' } }

  useEffect(() => { supabase.rpc('app_hazme_datos').then(({ data, error }) => setDatos(error ? null : data ?? null)) }, [])
  useEffect(() => {
    supabase.rpc('app_mi_progreso').then(({ data }) => {
      const u: Record<string, SerieHecha> = {}, f: Record<string, string> = {}
      for (const r of (data as any)?.registros || []) {
        if (f[r.e] && f[r.e] >= r.f) continue
        const s0 = (Array.isArray(r.s) ? r.s : []).find((x: any) => x && (x.reps || x.segundos)); if (!s0) continue
        f[r.e] = r.f; u[r.e] = { reps: Number(s0.reps) || undefined, peso: Number(s0.peso) || undefined, segundos: Number(s0.segundos) || undefined }
      }
      setUltimo(u)
    })
  }, [])
  const prep: Preparado | null = useMemo(() => datos ? prepararCatalogo(datos) : null, [datos])
  const res = useMemo(() => resolverEtiquetas(datos?.etiquetas || []), [datos])
  const ped: Pedido = { donde: 'gimnasio', minutos: min, zonas: ['todo'], material: [], intensidad: intensidadDe(est), estrellas: est, cardio }
  // Su forma (¿En qué forma estás?): se espera a tenerla para no montar dos veces.
  const [miForma, setMiForma] = useState<Forma | null | undefined>(undefined)
  useEffect(() => { supabase.rpc('app_mi_forma').then(({ data, error }) => setMiForma(error ? null : (data as any)?.ultima?.niveles || null)) }, [])
  // Se monta solo al abrir y cada vez que cambia un mando.
  useEffect(() => {
    if (!prep || miForma === undefined) return
    setLista(montarHazme(prep, { ...ped, forma: miForma }, semilla))
    try { localStorage.setItem('capp_hoy', JSON.stringify({ min, est, cardio })) } catch { /* sin almacenamiento */ }
  }, [prep, min, est, cardio, semilla, miForma]) // eslint-disable-line react-hooks/exhaustive-deps

  async function guardarHecha(r: Resultado[]): Promise<string | null> {
    const { data } = await supabase.rpc('app_guardar_hazme', { nom: 'Tu entreno de hoy', items: r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.hecho ? x.series : [] })) })
    if (!data) return null
    const rirs = Object.fromEntries(r.filter(x => x.hecho && x.rir != null).map(x => [x.id, x.rir]))
    if (Object.keys(rirs).length) await supabase.rpc('app_entreno_feedback', { eid: data, esf: null, rirs })
    return String(data)
  }

  if (datos === undefined || (prep && !lista)) return <div className="capp-cargando" aria-busy="true"/>
  if (datos === null) return <div className="capp-centro"><h1>Tu entreno de hoy</h1><p>Muy pronto.</p><p><a href="/app/casa" style={{ color: 'var(--tinta)', fontWeight: 700 }}>Volver</a></p></div>

  if (entrenando && lista?.length) {
    const ejs: EjEntreno[] = lista.map(x => {
      let an = null; try { an = x.raw ? animacionDe(x.raw, res) : null } catch { an = null }
      return { id: x.id, nombre: x.nombre, imagen: x.imagen, anim: an, series: x.series, reps: x.reps, segundos: x.segundos, peso: null, banda: null, prescripcion: { lado: x.lado || null, regimen: x.regimen || null } }
    })
    return <Entrenando nombre="Tu entreno de hoy" ejercicios={ejs} ultimo={ultimo} pref={PREF_DEFECTO} guardable onTerminar={guardarHecha} onSalir={() => { window.location.href = '/app' }}/>
  }

  return (
    <main className="capp-col capp-hazme capp-hoy2" style={{ paddingBottom: 110 }}>
      <header className="capp-hola"><a href="/app" className="volver-a">← Inicio</a><h1>Tu entreno de hoy</h1></header>
      <div className="mandos">
        <label className="tiempo"><span><Ico n="i_cronometro"/> <b>{min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`}</b></span>
          <input type="range" min={15} max={120} step={5} value={min} onChange={e => setMin(+e.target.value)}/></label>
        <div className="fila">
          <div className="estrellas" aria-label="Dificultad">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" className={n <= est ? 'on' : ''} onClick={() => setEst(n)} aria-label={`${n} estrellas`}>★</button>)}</div>
          <button type="button" className={`cardio ${cardio ? 'on' : ''}`} onClick={() => setCardio(c => !c)}><Ico n="i_corazon"/> Cardio {cardio ? 'sí' : 'no'}</button>
          <button type="button" className="otra" onClick={() => setSemilla(Math.floor(Math.random() * 1e9))} aria-label="Otro entreno"><Ico n="i_refrescar"/></button>
        </div>
      </div>
      {!lista?.length ? <p className="aviso">No encontramos ejercicios con eso. Prueba con más tiempo o más estrellas.</p> : PARTES.map(([k, t]) => {
        const xs = lista.map((x, i) => ({ x, i })).filter(o => o.x.parte === k)
        if (!xs.length) return null
        return <section key={k}>
          <h3>{t}</h3>
          {xs.map(({ x, i }) => (
            <div key={x.clave + i} className="ej">
              {/* El color de su cromo rodea la foto por dentro (no agranda la tarjeta); debajo,
                  una barrita con lo que lleva y lo que le falta para el siguiente color. */}
              <span className={`img fr-${franja(x.id).clase}`}>{x.imagen ? <img src={x.imagen} alt=""/> : null}</span>
              <span className="txt"><b>{x.nombre}</b><small>{x.series} × {x.segundos ? `${x.segundos} s` : x.reps}</small>
                <span className={`frb fr-${franja(x.id).clase}`}><i style={{ width: `${franja(x.id).pct}%` }}/></span><em className="fr">{franja(x.id).txt}</em></span>
              <button type="button" aria-label="Cambiar este ejercicio" onClick={() => { const n = cambiarUno(prep!, ped, lista, i, Math.floor(Math.random() * 1e6)); if (n) setLista(l => l!.map((y, k2) => k2 === i ? n : y)) }}>↻</button>
            </div>
          ))}
        </section>
      })}
      {!!lista?.length && <div className="capp-pie-fijo"><button type="button" className="capp-boton" onClick={() => setEntrenando(true)}>▶ Empezar</button></div>}
    </main>
  )
}
