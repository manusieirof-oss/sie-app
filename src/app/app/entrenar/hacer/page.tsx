'use client'
import { CAP_DEFECTO, EJES, dosisPref, prefDe, textoAjuste, tipoDe, type PrefEst } from '@/lib/dosisCap'
import { RirElegir, EsfuerzoElegir } from '../../Feedback'
import { Suspense, useEffect, useMemo, useState } from 'react'
import Entrenando, { type EjEntreno, type Resultado, type SerieHecha } from '../../Entrenando'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { camposDe, ETIQUETA, EjBib } from '../comun'
import Ico from '../../Ico'

// HACER UNA SESIÓN POR SU CUENTA. Cada ejercicio con su foto, lo que le puso el centro (si
// es la del centro), sus series para anotar y «Hecho». Al acabar, «Sesión hecha»: antes
// le pide anotar lo de los que marcó hechos. Se guarda con app_guardar_entreno.

interface Item { cap?: string, id: string, nombre: string, imagen: string | null, medida: string, pauta?: string, hecho: boolean, series: Record<string, string>[], rir?: number | null
  /** Lo que le puso el centro (si es la del centro): para el modo Entrenando. */
  plan?: { series?: any, reps?: any, tiempo?: any, peso?: any, banda?: any, lado?: any, regimen?: any, agarre?: any } }
const ll = (x: any) => x !== '' && x != null

function Hacer() {
  const q = useSearchParams(), de = q.get('de') || '', ejsHoy = q.get('ejs') || ''
  const [items, setItems] = useState<Item[] | null>(null)
  const [pref, setPref] = useState<PrefEst | null>(null)
  const [nombre, setNombre] = useState('')
  const [falta, setFalta] = useState<string[]>([])
  const [hecho, setHecho] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [eid, setEid] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      const { data: bib } = await supabase.rpc('app_biblioteca')
      const porId: Record<string, EjBib> = Object.fromEntries((bib || []).map((e: EjBib) => [e.id, e]))
      if (de === 'centro') {
        const { data } = await supabase.rpc('app_mi_sesion')
        const s = data?.sesion
        setNombre(s?.nombre || 'Sesión del centro')
        const lista: Item[] = []
        for (const p of (s?.partes || [])) for (const e of (p.ejercicios || [])) if (e.id) lista.push({
          id: e.id, nombre: e.nombre, imagen: e.imagen, medida: porId[e.id]?.medida || 'peso_reps', hecho: false,
          pauta: [ll(e.series) && `${e.series} series`, ll(e.reps) && `${e.reps} reps`, ll(e.tiempo) && `${e.tiempo} s`, ll(e.peso) && `${e.peso} kg`].filter(Boolean).join(' · '),
          series: [{}], plan: { series: e.series, reps: e.reps, tiempo: e.tiempo, peso: e.peso, banda: e.banda, lado: e.lado, regimen: e.regimen, agarre: e.agarre },
        })
        setItems(lista)
      } else if (de === 'hoy') {
        // Tu camino: la sesión de hoy (los ejercicios vienen en la dirección).
        setNombre('Tu sesión de hoy')
        setItems(ejsHoy.split(',').filter(id => porId[id]).map(id => ({ id, nombre: porId[id].nombre, imagen: porId[id].imagen, medida: porId[id].medida, hecho: false, series: [{}] })))
      } else {
        // Las dos casillas son de la sesión; la tabla de cada estímulo, del centro (22 dic).
        const { data: tb } = await supabase.rpc('app_tabla_estimulos')
        const { data } = await supabase.rpc('app_mis_sesiones')
        const s = (data || []).find((x: any) => x.id === de)
        const pf = prefDe(s, tb); setPref(pf)
        setNombre(s?.nombre || 'Mi sesión')
        // Con su objetivo, lado y ejecución (Crear mi sesión): las series y reps salen de ahí.
        setItems((s?.ejercicios || []).map((id: string, k: number) => ({ id, k })).filter(({ id }: any) => porId[id]).map(({ id, k }: any) => {
          const a = (s?.ajustes || [])[k] || {}, pt = /tiempo/.test(porId[id].medida || ''), d = dosisPref(a.cap, pt, pf), ej = EJES.find(e => e[0] === a.eje)?.[1]
          // Siempre con objetivo: si no lo eligió, hipertrofia; en calentamiento y calma, lo suyo.
          // Con dosis de fuerza si el ejercicio ES de fuerza, esté en la parte que esté (23 dic).
          const pri = tipoDe((s?.partes || [])[k] || 'principal', porId[id]?.int, porId[id]?.nombre) === 'principal'
          return { id, nombre: porId[id].nombre, imagen: porId[id].imagen, medida: porId[id].medida, hecho: false, series: [{}],
            ...(pri ? { cap: a.cap || CAP_DEFECTO, pauta: textoAjuste(a, pt), plan: { series: d.series, reps: d.reps, tiempo: d.segundos, lado: a.lado || undefined, regimen: ej || 'Concéntrico' } } : {}) }
        }))
      }
    })()
  }, [de, ejsHoy])

  /* MODO ENTRENANDO (como «En casa»): un ejercicio cada vez, con su animación, series,
     descanso y RIR. Con «Ver como lista» se vuelve a la lista de siempre. */
  const [lista, setLista] = useState(q.get('lista') === '1')
  const [anim, setAnim] = useState<any>(null)
  const [ultimo, setUltimo] = useState<Record<string, SerieHecha>>({})
  useEffect(() => {
    if (!items?.length) return
    supabase.rpc('app_anim_ejercicios', { ids: Array.from(new Set(items.map(x => x.id))) }).then(({ data, error }) => { if (!error) setAnim(data || {}) ; else setAnim({}) })
    supabase.rpc('app_mi_progreso').then(({ data }) => {
      const u: Record<string, SerieHecha> = {}, f: Record<string, string> = {}
      for (const r of (data as any)?.registros || []) {
        if (f[r.e] && f[r.e] >= r.f) continue
        const s0 = (Array.isArray(r.s) ? r.s : []).find((x: any) => x && (x.reps || x.segundos)); if (!s0) continue
        f[r.e] = r.f; u[r.e] = { reps: Number(s0.reps) || undefined, peso: Number(s0.peso) || undefined, segundos: Number(s0.segundos) || undefined }
      }
      setUltimo(u)
    })
  }, [items?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const res = useMemo(() => resolverEtiquetas(anim?.etiquetas || []), [anim])
  const volver = de === 'hoy' ? '/app/camino' : '/app/casa'

  /** Guarda lo hecho en modo Entrenando (igual que «Sesión hecha»). */
  async function guardarEntrenando(r: Resultado[]): Promise<string | null> {
    const { data } = await guardarEntreno({
      orig: de === 'centro' ? 'centro' : 'propia', sid: de === 'centro' || de === 'hoy' ? null : de, nom: nombre,
      items: r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.hecho ? x.series : [] })),
    }, de === 'hoy')
    if (!data) return null
    const rirs = Object.fromEntries(r.filter(x => x.hecho && x.rir != null).map(x => [x.id, x.rir]))
    if (Object.keys(rirs).length) await supabase.rpc('app_entreno_feedback', { eid: data, esf: null, rirs })
    return String(data)
  }

  const cambiar = (i: number, f: (x: Item) => Item) => setItems(l => (l || []).map((x, k) => k === i ? f(x) : x))
  const anotado = (x: Item) => x.series.some(s => Object.values(s).some(ll))

  async function terminar() {
    const sinAnotar = (items || []).filter(x => x.hecho && !anotado(x)).map(x => x.id)
    if (sinAnotar.length) { setFalta(sinAnotar); document.getElementById('ej-' + sinAnotar[0])?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    if (!(items || []).some(x => x.hecho)) { alert('Marca como hecho al menos un ejercicio.'); return }
    setGuardando(true)
    const { data } = await guardarEntreno({
      orig: de === 'centro' ? 'centro' : 'propia', sid: de === 'centro' || de === 'hoy' ? null : de, nom: nombre,
      items: (items || []).map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.hecho ? x.series.filter(s => Object.values(s).some(ll)) : [] })),
    }, de === 'hoy')
    // Las repes en la recámara de cada ejercicio (si las puso).
    const rirs = Object.fromEntries((items || []).filter(x => x.hecho && x.rir != null).map(x => [x.id, x.rir]))
    if (data && Object.keys(rirs).length) await supabase.rpc('app_entreno_feedback', { eid: data, esf: null, rirs })
    setGuardando(false)
    if (data) { setEid(String(data)); setHecho(true) } else alert('No se ha podido guardar. Inténtalo otra vez.')
  }

  if (hecho) return (
    <div className="capp-centro" style={{ textAlign: 'center' }}>
      <h1>¡Sesión hecha!</h1>
      <p>Has hecho {(items || []).filter(x => x.hecho).length} de {(items || []).length} ejercicios. Sumarán veces a tus cromos en el sobre del miércoles.</p>
      <EsfuerzoElegir entrenoId={eid}/>
      <a href={volver} className="capp-boton" style={{ textDecoration: 'none' }}>Volver</a>
    </div>
  )
  if (!items) return <div className="capp-cargando" aria-busy="true"/>
  if (!lista && items.length > 0) {
    if (anim === null) return <div className="capp-cargando" aria-busy="true"/>
    const porTiempo = (x: Item) => x.plan ? (ll(x.plan.tiempo) && !ll(x.plan.reps)) : /tiempo/.test(x.medida)
    const ejs: EjEntreno[] = items.map(x => {
      const a = anim?.ejs?.[x.id]
      let an = null; try { an = a ? animacionDe(a, res) : null } catch { an = null }
      return {
        id: x.id, nombre: x.nombre, imagen: x.imagen, anim: an,
        series: Math.max(1, Number(x.plan?.series) || 3),
        reps: porTiempo(x) ? null : Number(x.plan?.reps) || null,
        segundos: porTiempo(x) ? Number(x.plan?.tiempo) || 30 : null,
        peso: ll(x.plan?.peso) ? Number(x.plan!.peso) : null, banda: x.plan?.banda || null,
        prescripcion: x.plan ? { lado: x.plan.lado, regimen: x.plan.regimen, agarre: x.plan.agarre } : null,
        cap: x.cap || null, descanso: x.cap ? pref?.tabla[x.cap]?.descanso : null,
      }
    })
    return <Entrenando nombre={nombre} ejercicios={ejs} ultimo={ultimo} pref={pref} onTerminar={guardarEntrenando} onSalir={() => { window.location.href = volver }} onLista={() => setLista(true)}/>
  }
  return (
    <main className="capp-col" style={{ paddingBottom: 120 }}>
      <header className="capp-hola"><small><Ico n="i_casa"/> En casa</small><h1>{nombre}</h1></header>
      {items.length === 0 && <div className="capp-vacio">Esta sesión no tiene ejercicios que puedas hacer por tu cuenta.</div>}
      {items.map((x, i) => {
        const [carga, vol] = camposDe(x.medida)
        const campos = [carga, vol].filter(Boolean) as string[]
        return (
          <section key={x.id} id={'ej-' + x.id} className={`capp-hacer${x.hecho ? ' hecho' : ''}${falta.includes(x.id) ? ' falta' : ''}`}>
            <div className="cab">
              <span className="img">{x.imagen ? <img src={x.imagen} alt=""/> : null}</span>
              <span className="txt"><b>{x.nombre}</b>{x.pauta && <span>{x.pauta}</span>}</span>
              <button type="button" className="marca" aria-pressed={x.hecho} onClick={() => { cambiar(i, y => ({ ...y, hecho: !y.hecho })); setFalta(f => f.filter(z => z !== x.id)) }}>{x.hecho ? '✓ Hecho' : 'Hecho'}</button>
            </div>
            {x.hecho && <>
              {falta.includes(x.id) && <p className="aviso">Anota lo que hiciste antes de terminar.</p>}
              <div className="series">
                {x.series.map((s, k) => (
                  <div key={k} className="serie">
                    <span className="n">{k + 1}</span>
                    {campos.map(c => (
                      <label key={c}><input inputMode={c === 'banda' ? 'text' : 'decimal'} value={s[c] || ''} placeholder={ETIQUETA[c]}
                        onChange={e => cambiar(i, y => ({ ...y, series: y.series.map((z, m) => m === k ? { ...z, [c]: e.target.value } : z) }))}/></label>
                    ))}
                  </div>
                ))}
                <button type="button" className="mas" onClick={() => cambiar(i, y => ({ ...y, series: [...y.series, { ...y.series[y.series.length - 1] }] }))}>+ Serie</button>
              </div>
              <RirElegir valor={x.rir} onCambio={v => cambiar(i, y => ({ ...y, rir: v }))}/>
            </>}
          </section>
        )
      })}
      <div className="capp-pie-fijo">
        <button type="button" className="capp-boton" disabled={guardando} onClick={terminar}>{guardando ? 'Guardando…' : 'Sesión hecha'}</button>
      </div>
    </main>
  )
}
/** Guarda el entreno; los de «Entrena ya» van marcados (su sobre es otro). Sin el paso 92, como antes. */
async function guardarEntreno(a: Record<string, unknown>, rap = false) {
  const r = await supabase.rpc('app_guardar_entreno2', { ...a, rap })
  if (!r.error) return r
  return supabase.rpc('app_guardar_entreno', a)
}

export default function Pagina() { return <Suspense><Hacer/></Suspense> }
