'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import Ico from '../Ico'
import FiguraReto, { colorFigura } from '../FiguraReto'
import { faltaPara, type Forma } from '@/lib/forma'
import { RETOS_ABIERTOS, duracionDe, faseDe, semanaDe, totalSesiones, type MiReto, type Reto } from './datos'

/* RETOS (maqueta de Manu, 22 dic): tarjetones a todo lo ancho, la figura del entrenador a
   la izquierda sobresaliendo y «Info» a la derecha. En la info: duración, sesiones,
   objetivos, cómo está hecho y «Activar el reto», que lo pone en su agenda. Datos: sql/app-84. */
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

export default function Retos() {
  const [retos, setRetos] = useState<Reto[] | null>(null)
  const [mio, setMio] = useState<MiReto | null>(null)
  const [info, setInfo] = useState<Reto | null>(null)
  // Su forma (sql/app-85): qué retos son para él y qué le falta para los demás.
  const [forma, setForma] = useState<Forma | null | undefined>(undefined)
  const cargar = () => {
    supabase.rpc('app_retos').then(({ data, error }) => setRetos(error ? [] : (data as any[]) || []))
    supabase.rpc('app_mi_reto').then(({ data }) => setMio((data as any) || null))
    supabase.rpc('app_mi_forma').then(({ data, error }) => setForma(error ? null : (data as any)?.ultima?.niveles || null))
  }
  useEffect(() => { cargar() }, [])
  if (!RETOS_ABIERTOS) return <main className="capp-col"><Link href="/app" className="capp-volver">‹ Volver</Link><header className="capp-hola"><small>Aventúrate</small><h1>Retos</h1></header><p>Próximamente.</p></main>
  if (!retos) return <div className="capp-cargando" aria-busy="true"/>
  return (
    <main className="capp-col capp-retos" style={{ paddingBottom: 100 }}>
      <Link href="/app" className="capp-volver">‹ Volver</Link>
      <header className="capp-hola"><small>Aventúrate</small><h1>Retos</h1></header>
      <p className="int">Elige uno: te lo ponemos en tu agenda con todas sus sesiones.</p>
      {mio && <MiRetoCaja m={mio} onDejar={cargar}/>}
      {forma === null && <Link href="/app/forma" className="capp-ini-forma" style={{ margin: '0 0 30px' }}><Ico n="i_medidor"/><span><b>¿En qué forma estás?</b><small>Hazte la prueba y te decimos qué retos son para ti</small></span><i>›</i></Link>}
      {/* Primero los que son para él (22 dic). */}
      {[...retos].sort((a, b) => faltaPara(a.requisitos, forma || null).length - faltaPara(b.requisitos, forma || null).length)
        .map(r => <Tarjeton key={r.id} r={r} activo={mio?.reto.id === r.id} falta={forma ? faltaPara(r.requisitos, forma) : null} onInfo={() => setInfo(r)}/>)}
      {!retos.length && <p className="int">Pronto tendrás aquí los retos de tus entrenadores.</p>}
      {info && <Info r={info} falta={forma ? faltaPara(info.requisitos, forma) : null} yaTiene={!!mio} esEste={mio?.reto.id === info.id} onCerrar={() => setInfo(null)} onActivado={() => { setInfo(null); cargar() }}/>}
    </main>
  )
}

function Tarjeton({ r, activo, falta, onInfo }: { r: Reto, activo: boolean, falta: ReturnType<typeof faltaPara> | null, onInfo: () => void }) {
  return <div className="tj" style={{ background: `linear-gradient(135deg, ${r.color1}, ${r.color2})` }} onClick={onInfo}>
    <FiguraReto f={r.figura} color={colorFigura(r.figura)} className="fig"/>
    <div className="tx">{r.entrenador && <small>Con {r.entrenador}{activo ? ' · el tuyo' : ''}</small>}<h3>{r.titulo}</h3>{r.subtitulo && <p>{r.subtitulo}</p>}
      <div className="ch"><span>{duracionDe(r)}</span><span>{r.por_semana} por semana</span><span>{r.minutos} min</span></div></div>
    <button type="button" className="inf" onClick={e => { e.stopPropagation(); onInfo() }}>Info</button>
    {falta && <span className={`parati ${falta.length ? 'no' : ''}`}>{falta.length ? 'Aún no' : '✓ Para ti'}</span>}
  </div>
}

function MiRetoCaja({ m, onDejar }: { m: MiReto, onDejar: () => void }) {
  const tot = totalSesiones(m.reto), sem = semanaDe(m.inicio), f = faseDe(m.reto, sem)
  const fin = sem > m.reto.semanas
  return <div className="mio">
    <small>Tu reto</small><b>{m.reto.titulo}</b>
    <p>{fin ? '¡Terminado!' : `Semana ${sem} de ${m.reto.semanas}`}{f && !fin ? ` · ${f.texto}` : ''}</p>
    <div className="barra"><i style={{ width: `${Math.min(100, Math.round(m.hechas / tot * 100))}%` }}/></div>
    <p className="cuenta">{m.hechas} de {tot} sesiones · {m.dias.map(d => DIAS[d - 1]).join(' ')}{m.hora ? ` a las ${m.hora}` : ''}</p>
    <div className="bot">
      {!fin && <Link href="/app/entrenar/hazme?reto=1" className="capp-boton"><Ico n="i_rayo"/> Entrenar mi reto</Link>}
      <button type="button" className="dejar" onClick={async () => { if (!confirm('¿Dejar este reto? Se quita de tu agenda.')) return; await supabase.rpc('app_dejar_reto'); onDejar() }}>Dejar el reto</button>
    </div>
  </div>
}

function Info({ r, falta, yaTiene, esEste, onCerrar, onActivado }: { r: Reto, falta: ReturnType<typeof faltaPara> | null, yaTiene: boolean, esEste: boolean, onCerrar: () => void, onActivado: () => void }) {
  const [activar, setActivar] = useState(false)
  const [dias, setDias] = useState<number[]>(() => [[1], [1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6, 7]][Math.min(7, Math.max(1, r.por_semana)) - 1])
  const [hora, setHora] = useState('')
  const [donde, setDonde] = useState<'casa' | 'gimnasio'>('casa')
  const [error, setError] = useState('')
  async function ok() {
    if (!dias.length) { setError('Elige al menos un día.'); return }
    if (falta?.length && !confirm('Según tu prueba de forma, este reto aún te queda grande. ¿Lo activas igualmente?')) return
    if (yaTiene && !esEste && !confirm('Ya tienes un reto. ¿Cambiarlo por este?')) return
    const { data, error } = await supabase.rpc('app_activar_reto', { rid: r.id, ds: dias.sort(), h: hora, don: donde })
    if (error || !data) { setError('No se ha podido activar.'); return }
    onActivado()
  }
  return <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
    <div className="capp-hoja capp-reto-info" role="dialog" aria-label={r.titulo}>
      <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
      <div className="cab" style={{ background: `linear-gradient(135deg, ${r.color1}, ${r.color2})` }}>
        <FiguraReto f={r.figura} color={colorFigura(r.figura)} className="fig"/>
        <small>{[r.entrenador && `Con ${r.entrenador}`, r.tipo].filter(Boolean).join(' · ')}</small><h2>{r.titulo}</h2>{r.subtitulo && <p>{r.subtitulo}</p>}
      </div>
      <div className="cu">
        <div className="g4"><div><b>{r.duracion ? r.duracion.split(' ')[0] : r.semanas}</b><small>{r.duracion ? r.duracion.split(' ').slice(1).join(' ') : 'semanas'}</small></div>
          <div><b>{r.por_semana}</b><small>por semana</small></div><div><b>{r.minutos}'</b><small>cada sesión</small></div><div><b>{totalSesiones(r)}</b><small>sesiones</small></div></div>
        {r.objetivos?.length > 0 && <><h4>Qué vas a conseguir</h4><ul>{r.objetivos.map((o, k) => <li key={k}>{o}</li>)}</ul></>}
        {r.fases?.length > 0 && <><h4>Cómo está hecho</h4>{r.fases.map((f, k) => <div key={k} className="sem"><b>{f.desde === f.hasta ? `Semana ${f.desde}` : `Semanas ${f.desde}-${f.hasta}`}</b> · {f.texto}</div>)}</>}
        {r.necesitas && <><h4>Necesitas</h4><p className="nec">{r.necesitas}</p></>}
        {r.requisitos && Object.keys(r.requisitos).length > 0 && <><h4>¿Es para ti?</h4>
          {falta === null ? <p className="nec">Hazte la prueba <Link href="/app/forma">¿En qué forma estás?</Link> y te lo decimos.</p>
            : !falta.length ? <p className="nec ok">✓ Sí: llegas a todo lo que pide.</p>
            : <p className="nec no">Aún no. Te falta: {falta.map(f => `${f.t} ${'★'.repeat(f.n)} (tienes ${'★'.repeat(f.tiene) || 'ninguna'})`).join(', ')}.</p>}</>}
        {!activar ? <>
          <button type="button" className="capp-boton act" onClick={() => setActivar(true)}>{esEste ? 'Cambiar días y hora' : 'Activar el reto'}</button>
          <p className="not">Elige qué días y a qué hora, y se pone en tu agenda.</p>
        </> : <div className="activar">
          <h4>¿Dónde lo vas a hacer?</h4>
          <div className="capp-mini-op">{([['casa', 'En casa'], ['gimnasio', 'En el gimnasio']] as const).map(([k, t]) => <button key={k} type="button" className={donde === k ? 'on' : ''} onClick={() => setDonde(k)}>{t}</button>)}</div>
          <h4>¿Qué días? <small>(te proponemos {r.por_semana})</small></h4>
          <div className="capp-casa-dias">{DIAS.map((x, k) => <button key={x} type="button" className={dias.includes(k + 1) ? 'on' : ''} onClick={() => setDias(l => l.includes(k + 1) ? l.filter(y => y !== k + 1) : [...l, k + 1])}>{x}</button>)}</div>
          <h4>¿A qué hora?</h4>
          <input type="time" className="capp-campo" value={hora} onChange={e => setHora(e.target.value)}/>
          {error && <p className="error">{error}</p>}
          <button type="button" className="capp-boton act" onClick={ok}>✓ Activar y poner en mi agenda</button>
        </div>}
      </div>
    </div>
  </div>
}
