'use client'
import { useEffect, useMemo, useState } from 'react'
import { limpiaAjuste, type Ajuste } from '../../AjustesEntreno'
import { ESTR_DEFECTO, type EstrCfg } from '../../Estructura'
import { faseDe, semanaDe, type MiReto } from '../../retos/datos'
import type { Forma } from '@/lib/forma'
import { supabase } from '@/lib/supabase'
import Entrenando, { type Estructura, type EjEntreno, type Resultado, type SerieHecha } from '../../Entrenando'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
import { prepararCatalogo, montarHazme, cambiarUno, intensidadDe, materialPedido, type Pedido, type EjHazme, type Preparado } from '@/lib/hazmeSesion'
import Ico from '../../Ico'
import { Mandos3, minTxt } from '../../Mandos'
import { dosisPref, prefDe, type PrefEst } from '@/lib/dosisCap'
import { Cuadros4, useOpciones } from '../../ElegirEntreno'

// «HAZME UNA SESIÓN»: elige dónde, cuánto tiempo, qué trabajar, su material y cómo de
// intensa, y la app le monta la sesión (lib/hazmeSesion). Puede cambiar un ejercicio (↻),
// pedir otra, guardarla en sus sesiones o empezar ya (modo Entrenando).
const PARTES: [EjHazme['parte'], string][] = [['calentar', 'Calentamiento'], ['principal', 'Principal'], ['calma', 'Vuelta a la calma']]

export default function Hazme() {
  const [datos, setDatos] = useState<any>(undefined)
  const [ped, setPed] = useState<Pedido>({ donde: 'casa', minutos: 30, zonas: ['todo'], material: materialPedido(['esterilla']), intensidad: 'media', estrellas: 3, cardio: false, musculos: [], movs: [], sinEst: [] })
  const [lista, setLista] = useState<EjHazme[] | null>(null)
  const [semilla, setSemilla] = useState(() => Math.floor(Math.random() * 1e6))
  const [entrenando, setEntrenando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [ultimo, setUltimo] = useState<Record<string, SerieHecha>>({})

  // MIS MEDIDAS (21 dic): si guardó su material y su tiempo en «Mi material y mi tiempo»,
  // salen ya puestos (marcado «Usar mis medidas»); se puede quitar y elegir otra cosa.
  const [mis, setMis] = useState<{ material: string[], minutos: number | null } | null>(null)
  const [usarMis, setUsarMis] = useState(true)
  const [matNom, setMatNom] = useState<string[]>([])
  useEffect(() => { supabase.rpc('app_hazme_datos').then(({ data, error }) => setDatos(error ? null : data ?? null)) }, [])
  // Mis ajustes guardados (Ajustar mi entrenamiento): se elige uno y lo rellena todo.
  const [ajustes, setAjustes] = useState<Ajuste[]>([])
  const [ajOn, setAjOn] = useState<string | null>(null)
  useEffect(() => { supabase.rpc('app_mis_ajustes').then(({ data, error }) => { if (!error) setAjustes(((data as any[]) || []).map(limpiaAjuste)) }) }, [])
  function usarAjuste(a: Ajuste) {
    setAjOn(a.id || null); setUsarMis(false); setMatNom(a.material || []); setForma({ verificar: a.verificar, descansos: a.descansos, estructura: a.estructura, estr: a.estr })
    setPed(p => ({ ...p, donde: a.donde, sinEst: a.sinEst, minutos: a.minutos, estrellas: a.estrellas, intensidad: intensidadDe(a.estrellas), cardio: a.cardio, material: materialPedido(a.material), musculos: a.musculos, movs: a.movs }))
  }
  useEffect(() => { supabase.rpc('app_mi_casa').then(({ data }) => { const p = (data as any)?.prefs; if (p && ((p.material || []).length || p.minutos)) setMis({ material: p.material || [], minutos: p.minutos ?? null }) }) }, [])
  useEffect(() => {
    if (!mis || !usarMis) return
    setMatNom(mis.material); setPed(p => ({ ...p, donde: 'casa', material: materialPedido(mis.material), minutos: mis.minutos || p.minutos }))
  }, [mis, usarMis])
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
  const op = useOpciones(datos?.etiquetas)
  // Las dos casillas vienen del ajuste elegido; la tabla de cada estímulo, del centro (22 dic).
  const [tabla, setTabla] = useState<any>({})
  // Su forma (¿En qué forma estás?): cada patrón hasta sus estrellas.
  const [miForma, setMiForma] = useState<Forma | null>(null)
  useEffect(() => { supabase.rpc('app_mi_forma').then(({ data, error }) => { if (!error) setMiForma((data as any)?.ultima?.niveles || null) }) }, [])
  useEffect(() => { supabase.rpc('app_tabla_estimulos').then(({ data, error }) => { if (!error) setTabla(data || {}) }) }, [])
  const [forma, setForma] = useState<{ verificar: boolean, descansos: boolean, estructura: Estructura, estr: EstrCfg } | null>(null)
  const pref: PrefEst | null = useMemo(() => forma ? prefDe(forma, tabla) : null, [forma, tabla])
  const res = useMemo(() => resolverEtiquetas(datos?.etiquetas || []), [datos])

  const alterna = (k: 'zonas' | 'material', v: string) => setPed(p => {
    let l = p[k].includes(v) ? p[k].filter(x => x !== v) : [...p[k], v]
    if (k === 'zonas') l = v === 'todo' ? (l.includes('todo') ? ['todo'] : []) : l.filter(x => x !== 'todo')
    return { ...p, [k]: l }
  })
  function hacer(s = semilla) {
    if (!prep) return
    const l = montarHazme(prep, { ...ped, forma: miForma }, s)
    // Solo de lo elegido: si hay pocos, la sesión sale más corta y se avisa (no se rellena con otros).
    const nPri = l.filter(x => x.parte === 'principal').length, pide = Math.max(2, Math.round(ped.minutos * 0.7 / 4))
    setLista(l); setAviso(!l.length ? 'Con lo que has elegido no encontramos ejercicios. Prueba con más material o más zonas.'
      : nPri < pide && ((ped.musculos || []).length || (ped.movs || []).length) ? `Con lo que has elegido solo hay ${nPri} ${nPri === 1 ? 'ejercicio' : 'ejercicios'} para la parte principal: la sesión sale más corta. Añade más músculos, movimientos o material si quieres más.` : '')
  }
  /* SESIÓN DEL RETO (?reto=1, sql/app-84): se monta sola con lo que dice la fase de esta
     semana (estímulo, zonas, estructura) y se guarda como «Reto · …» para contarla. */
  const [reto, setReto] = useState<MiReto | null>(null)
  useEffect(() => {
    if (!/[?&]reto=/.test(window.location.search)) return
    supabase.rpc('app_mi_reto').then(({ data }) => { if (data) setReto(data as any) })
  }, [])
  useEffect(() => {
    if (!reto || !prep || lista) return
    const r = reto.reto, f = faseDe(r, semanaDe(reto.inicio)), cap = f?.cap || 'hiper'
    const p: Pedido = { donde: reto.donde, minutos: r.minutos, zonas: r.zonas?.length ? r.zonas : ['todo'],
      material: reto.donde === 'casa' ? materialPedido(mis?.material?.length ? mis.material : ['esterilla']) : [],
      intensidad: cap === 'fuerza' || cap === 'expl' ? 'intensa' : cap === 'hiper' ? 'media' : 'suave', cardio: r.cardio,
      sinEst: ['fuerza', 'hiper', 'fres', 'res', 'expl'].filter(k => k !== cap).map(k => 'c:' + k), capsPri: f?.caps, musculos: [], movs: [] }
    setPed(p)
    if (r.estructura !== 'uno') setForma({ verificar: false, descansos: false, estructura: r.estructura as Estructura, estr: { ...ESTR_DEFECTO[r.estructura as Estructura], ...(r.estr || {}) } })
    const l = montarHazme(prep, { ...p, forma: miForma }, semilla); setLista(l)
    setAviso(l.length ? '' : 'No hemos podido montar la sesión del reto con tu material. Prueba en el gimnasio o añade material.')
  }, [reto, prep]) // eslint-disable-line react-hooks/exhaustive-deps
  async function guardarEnMias() {
    if (!lista?.length) return
    const nom = `Mi sesión · ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`
    const { data } = await supabase.rpc('app_guardar_sesion', { sid: null, nom, ejs: lista.map(x => x.id) })
    setAviso(data ? '✓ Guardada en tus sesiones.' : 'No se ha podido guardar.')
  }
  async function guardarHecha(r: Resultado[]): Promise<string | null> {
    const { data } = await supabase.rpc('app_guardar_hazme', { nom: reto ? `Reto · ${reto.reto.titulo}` : 'Hazme una sesión', items: r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.hecho ? x.series : [] })) })
    if (!data) return null
    const rirs = Object.fromEntries(r.filter(x => x.hecho && x.rir != null).map(x => [x.id, x.rir]))
    if (Object.keys(rirs).length) await supabase.rpc('app_entreno_feedback', { eid: data, esf: null, rirs })
    return String(data)
  }

  if (datos === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (datos === null) return <div className="capp-centro"><h1>Hazme una sesión</h1><p>Muy pronto podrás pedir aquí una sesión a tu medida.</p><p><a href="/app/casa" style={{ color: 'var(--tinta)', fontWeight: 700 }}>Volver</a></p></div>

  if (entrenando && lista?.length) {
    const ejs: EjEntreno[] = lista.map(x => {
      let an = null; try { an = x.raw ? animacionDe(x.raw, res) : null } catch { an = null }
      // Con «Mi forma de entrenar»: las repes de su tabla, su estímulo y su descanso.
      const reps = x.cap && x.reps != null && pref ? dosisPref(x.cap, false, pref).reps : x.reps
      // Circuito por tiempo: la principal, a segundos de trabajo en vez de repes.
      const porT = forma?.estructura === 'circuito' && forma.estr?.tiempo && x.parte === 'principal'
      return { id: x.id, nombre: x.nombre, imagen: x.imagen, anim: an, series: x.series, reps: porT ? null : reps, segundos: porT ? forma!.estr.trabajo : x.segundos, peso: null, banda: null, prescripcion: null, cap: x.cap || null, descanso: x.cap ? pref?.tabla[x.cap]?.descanso : null, parte: x.parte }
    })
    return <Entrenando nombre="Tu sesión" ejercicios={ejs} ultimo={ultimo} pref={pref} estructura={forma?.estructura || 'uno'} estr={forma?.estr} onTerminar={guardarHecha} onSalir={() => { window.location.href = '/app/casa' }}/>
  }

  if (lista) return (
    <main className="capp-col capp-hazme" style={{ paddingBottom: 150 }}>
      <header className="capp-hola"><small>{reto ? `Reto · semana ${semanaDe(reto.inicio)}` : 'Hazme una sesión'} · {ped.donde === 'casa' ? 'casa' : 'gimnasio'} · {ped.minutos} min</small><h1>{reto ? reto.reto.titulo : 'Tu sesión'}</h1></header>
      <p className="nota">Hecha con lo que te gusta y sin lo que tu entrenador te ha dicho que evites ni lo que te molesta.</p>
      {aviso && <p className="aviso">{aviso}</p>}
      {PARTES.map(([k, t]) => {
        const xs = lista.map((x, i) => ({ x, i })).filter(o => o.x.parte === k)
        if (!xs.length) return null
        return <section key={k}>
          <h3>{t}</h3>
          {xs.map(({ x, i }) => (
            <div key={x.clave + i} className="ej">
              <span className="img">{x.imagen ? <img src={x.imagen} alt=""/> : null}</span>
              <span className="txt"><b>{x.nombre}</b><small>{x.series} × {x.segundos ? `${x.segundos} s` : x.reps}</small></span>
              <button type="button" aria-label="Cambiar este ejercicio" onClick={() => { const n = cambiarUno(prep!, ped, lista, i, Math.floor(Math.random() * 1e6)); if (n) setLista(l => l!.map((y, k2) => k2 === i ? n : y)) }}>↻</button>
            </div>
          ))}
        </section>
      })}
      <div className="capp-pie-fijo">
        <button type="button" className="capp-boton" onClick={() => setEntrenando(true)}>▶ Empezar ya</button>
        <div className="dos">
          <button type="button" onClick={guardarEnMias}>Guardar en mis sesiones</button>
          <button type="button" onClick={() => { const s = semilla + 1; setSemilla(s); hacer(s) }}><Ico n="i_dado"/> Otra distinta</button>
        </div>
        <button type="button" className="volver" onClick={() => setLista(null)}>← Cambiar lo que pedí</button>
      </div>
    </main>
  )

  const chip = (on: boolean, t: string, f: () => void) => <button key={t} type="button" className={on ? 'on' : ''} onClick={f}>{t}</button>
  return (
    <main className="capp-col capp-hazme" style={{ paddingBottom: 120 }}>
      <a href="/app/casa" className="capp-volver">‹ Volver</a>
      <header className="capp-hola"><small>Entrenar</small><h1>Hazme una sesión</h1></header>
      {ajustes.length > 0 && <><h4>Mis ajustes</h4><div className="capp-ajchips">{ajustes.map(a => <button key={a.id} type="button" className={ajOn === a.id ? 'on' : ''} onClick={() => usarAjuste(a)}>{a.nombre}</button>)}</div></>}
      {mis && !ajustes.length && <label className="capp-mis"><input type="checkbox" checked={usarMis} onChange={e => setUsarMis(e.target.checked)}/>
        <span><b>Usar mis medidas</b><small>{[mis.minutos ? minTxt(mis.minutos) : null, mis.material.length ? mis.material.join(', ') : 'sin material'].filter(Boolean).join(' · ')}</small></span></label>}
      {/* EN ORDEN (21 dic): dónde → si es en casa, su material justo debajo → tiempo →
          qué trabajar → intensidad. Todo más pequeño y sin emojis. */}
      <h4>¿Dónde vas a entrenar?</h4>
      <div className="grande">
        {chip(ped.donde === 'casa', 'En casa', () => setPed(p => ({ ...p, donde: 'casa' })))}
        {chip(ped.donde === 'gimnasio', 'En el gimnasio', () => setPed(p => ({ ...p, donde: 'gimnasio' })))}
      </div>
      {/* LOS TRES MANDOS DE «ENTRENA YA» (22 dic): tiempo, estrellas y cardio en un bloque. */}
      <Mandos3 min={ped.minutos} est={ped.estrellas || 3} cardio={!!ped.cardio} onMin={m => { setUsarMis(false); setAjOn(null); setPed(p => ({ ...p, minutos: m })) }}
        onEst={n => { setAjOn(null); setPed(p => ({ ...p, estrellas: n, intensidad: intensidadDe(n) })) }} onCardio={c => { setAjOn(null); setPed(p => ({ ...p, cardio: c })) }}/>
      {/* LOS CUATRO CUADRADOS (22 dic): material, músculos, movimientos y estímulo. */}
      <Cuadros4 op={op} gimnasio={ped.donde === 'gimnasio'} val={{ material: matNom, musculos: ped.musculos || [], movs: ped.movs || [], sinEst: ped.sinEst || [] }}
        onCambio={v => { setAjOn(null); if (v.material) { setUsarMis(false); setMatNom(v.material) } setPed(p => ({ ...p, ...v, material: v.material ? materialPedido(v.material) : p.material })) }}
        onGuardarMaterial={l => { supabase.rpc('app_guardar_prefs_casa', { material: l, minutos: ped.minutos, veces: null }) }}/>
      {aviso && <p className="aviso">{aviso}</p>}
      <div className="capp-pie-fijo"><button type="button" className="capp-boton" onClick={() => hacer()}><Ico n="i_brillo"/> Hazme la sesión</button></div>
    </main>
  )
}
