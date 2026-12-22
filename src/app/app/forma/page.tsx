'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { PATRONES, estadoDe, faltaPara, type Forma } from '@/lib/forma'
import Ico from '../Ico'
import { RETOS_ABIERTOS, type Reto } from '../retos/datos'

/* ¿EN QUÉ FORMA ESTÁS? (Manu, 22 dic): se hace, no se pregunta. Patrón a patrón, escalera
   de 5 escalones con estrellas: haces el ejercicio, anotas y, si llegas, subes al siguiente.
   Al acabar: estrellas por patrón, tu estado y los retos que son para ti. Datos: sql/app-85. */
const est = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)

export default function FormaPage() {
  const [prev, setPrev] = useState<any>(undefined)
  const [paso, setPaso] = useState<'intro' | 'test' | 'fin'>('intro')
  const [pi, setPi] = useState(0), [ei, setEi] = useState(0)
  const [niv, setNiv] = useState<Forma>({})
  const [datos, setDatos] = useState<Record<string, any>>({})
  const [val, setVal] = useState(0)
  const [bib, setBib] = useState<any[]>([])
  const [retos, setRetos] = useState<Reto[]>([])
  const [guardado, setGuardado] = useState<boolean | null>(null)
  useEffect(() => {
    supabase.rpc('app_mi_forma').then(({ data, error }) => setPrev(error ? null : (data as any)?.ultima || null))
    supabase.rpc('app_biblioteca').then(({ data }) => setBib((data as any[]) || []))
    // Retos cerrados por ahora: no se recomiendan.
    if (RETOS_ABIERTOS) supabase.rpc('app_retos').then(({ data }) => setRetos((data as any[]) || []))
  }, [])
  const p = PATRONES[pi], e = p?.l[ei]
  useEffect(() => { if (e) setVal(e.meta) }, [pi, ei]) // eslint-disable-line react-hooks/exhaustive-deps
  // La foto del ejercicio, si está en la biblioteca.
  const foto = useMemo(() => e?.busca ? bib.find(x => e.busca!.test(x.nombre))?.imagen || null : null, [e, bib])

  function siguientePatron(n: Forma) {
    if (pi + 1 < PATRONES.length) { setPi(pi + 1); setEi(0) } else acabar(n)
  }
  function anotar(hecho: number) {
    const n = { ...niv }, d = { ...datos, [`${p.k}.${ei + 1}`]: hecho }
    setDatos(d)
    if (hecho >= e.meta) { n[p.k] = ei + 1; setNiv(n); if (ei + 1 < p.l.length) setEi(ei + 1); else siguientePatron(n) }
    else { n[p.k] = ei; setNiv(n); siguientePatron(n) }
  }
  async function acabar(n: Forma) {
    setPaso('fin')
    const { data, error } = await supabase.rpc('app_guardar_forma', { niv: n, dat: datos, est: estadoDe(n) })
    setGuardado(!error && !!data)
  }

  if (prev === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (paso === 'intro') return (
    <main className="capp-col capp-forma-p" style={{ paddingBottom: 100 }}>
      <Link href="/app" className="capp-volver">‹ Volver</Link>
      <header className="capp-hola"><small>Tu nivel</small><h1>¿En qué forma estás?</h1></header>
      <p className="int">No te preguntamos: lo haces. En cada movimiento empiezas por lo más fácil y subes mientras lo consigas. Anota lo que hagas, sin trampas. Unos 15 minutos.</p>
      {prev && <div className="prev"><small>Tu última vez · {new Date(prev.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}</small><b>{prev.estado}</b>
        <div className="mini">{PATRONES.map(x => <span key={x.k}>{x.t}<i>{est(prev.niveles?.[x.k] ?? 0)}</i></span>)}</div></div>}
      <ul className="lista">{PATRONES.map(x => <li key={x.k}><Ico n={x.ico}/><span><b>{x.t}</b><small>{x.como}</small></span></li>)}</ul>
      <p className="aviso">Si algo te duele, para y salta ese movimiento. Ten a mano una silla, una pared y una esterilla.</p>
      <div className="capp-pie-fijo"><button type="button" className="capp-boton" onClick={() => { setPi(0); setEi(0); setNiv({}); setDatos({}); setPaso('test') }}>{prev ? 'Repetir la prueba' : 'Empezar'}</button></div>
    </main>
  )

  if (paso === 'test' && p && e) {
    const fondo = p.k === 'fondo'
    return (
      <main className="capp-col capp-forma-p" style={{ paddingBottom: 100 }}>
        <div className="top"><button type="button" onClick={() => setPaso('intro')}>✕ Salir</button><span>{pi + 1} de {PATRONES.length} · {p.t}</span></div>
        <div className="barra"><i style={{ width: `${Math.round(((pi + ei / 5) / PATRONES.length) * 100)}%` }}/></div>
        {fondo ? <>
          <h2>{p.t}</h2><p className="int">{p.como} ¿Cuánto aguantas seguido?</p>
          <div className="opciones">{[...p.l].map((x, k) => ({ x, k })).reverse().map(({ x, k }) =>
            <button key={k} type="button" onClick={() => { const n = { ...niv, fondo: k + 1 }; setNiv(n); acabar(n) }}><i>{est(k + 1)}</i>{x.t} {x.meta} min{k === 4 ? ' o más' : ''}</button>)}
            <button type="button" onClick={() => { const n = { ...niv, fondo: 0 }; setNiv(n); acabar(n) }}>Menos de 10 min caminando</button></div>
        </> : <>
          <div className="esc"><span className="estr">{est(ei + 1)}</span><small>{p.t} · escalón {ei + 1} de 5</small>
            <h2>{e.t}</h2>
            {foto ? <img src={foto} alt=""/> : <div className="sinfoto"><Ico n={p.ico}/></div>}
            <p className="meta">Objetivo: <b>{e.meta} {e.u === 'seg' ? 'segundos' : e.u === 'min' ? 'minutos' : 'repeticiones'}</b>{e.lado ? ' por lado' : ''}</p>
          </div>
          <div className="anota"><small>{e.u === 'seg' ? '¿Cuántos segundos aguantaste?' : '¿Cuántas hiciste bien?'}{e.lado ? ' (con el lado más flojo)' : ''}</small>
            <div className="c"><button type="button" onClick={() => setVal(v => Math.max(0, v - (e.u === 'seg' ? 5 : 1)))}>−</button><b>{val}</b><button type="button" onClick={() => setVal(v => v + (e.u === 'seg' ? 5 : 1))}>+</button></div></div>
          <div className="capp-pie-fijo dos">
            <button type="button" className="capp-boton" onClick={() => anotar(val)}>Anotar{val >= e.meta ? ' · ¡conseguido!' : ''}</button>
            <button type="button" className="nopuedo" onClick={() => anotar(0)}>No puedo hacerlo</button>
          </div>
        </>}
      </main>
    )
  }

  const para = retos.filter(r => !faltaPara((r as any).requisitos, niv).length)
  const aun = retos.filter(r => faltaPara((r as any).requisitos, niv).length)
  return (
    <main className="capp-col capp-forma-p" style={{ paddingBottom: 100 }}>
      <header className="capp-hola"><small>Tu resultado</small><h1>{estadoDe(niv)}</h1></header>
      <div className="res">{PATRONES.map(x => <div key={x.k}><span>{x.t}</span><i>{est(niv[x.k] ?? 0)}</i></div>)}</div>
      <p className="int">{guardado === false ? 'No se ha podido guardar. Inténtalo otra vez más tarde.' : 'Guardado. Tus entrenos se ajustan a esto y tu entrenador lo verá. Repítela cada mes para ver cómo subes.'}</p>
      {para.length > 0 && <><h3>Retos para ti</h3>{para.map(r => <Link key={r.id} href="/app/retos" className="reto" style={{ borderLeftColor: r.color1 }}><b>{r.titulo}</b><small>{r.subtitulo}</small></Link>)}</>}
      {aun.length > 0 && <><h3>Aún no, pero pronto</h3>{aun.map(r => <div key={r.id} className="reto aun" style={{ borderLeftColor: r.color1 }}><b>{r.titulo}</b>
        <small>Te falta: {faltaPara((r as any).requisitos, niv).map(f => `${f.t} ${'★'.repeat(f.n)}`).join(', ')}</small></div>)}</>}
      <div className="capp-pie-fijo"><Link href="/app" className="capp-boton">Volver al inicio</Link></div>
    </main>
  )
}
