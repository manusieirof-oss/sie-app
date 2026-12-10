'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Navegacion from '../Navegacion'
import { MeDuele } from '../AvisarApp'

// CUÉNTANOS CÓMO ESTÁS (sql/app-18). Sin hacer hincapié en dolores: lo que nos contó,
// para decir si va mejor, igual o peor (con cuánto y una nota) o que ya no le molesta, y
// marcar una zona nueva en el muñeco 3D. Todo llega a su ficha (Salud · Actualmente).

const COMO: [string, string, string][] = [['mejor', '↑', 'Mejor'], ['igual', '=', 'Igual'], ['peor', '↓', 'Peor'], ['curada', '✓', 'Ya estoy bien']]
const fecha = (f: string) => new Date(f.slice(0, 10) + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
const ladoTxt = (l?: string | null) => l === 'izquierdo' ? ' izquierda' : l === 'derecho' ? ' derecha' : l === 'bilateral' ? ' (las dos)' : ''

function Seguir({ m, onHecho }: { m: any, onHecho: () => void }) {
  const [como, setComo] = useState('')
  const [eva, setEva] = useState<number | null>(m.eva ?? null)
  const [nota, setNota] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [ok, setOk] = useState('')
  async function enviar() {
    setEnviando(true)
    const { data } = await supabase.rpc('app_seguir_molestia', { mid: m.id, como, eva: como === 'curada' ? 0 : eva, nota: nota.trim() })
    setEnviando(false)
    if (data === 'ok') { setOk(como === 'curada' ? '¡Qué bien! Se lo decimos a tu entrenador.' : 'Gracias, ya lo tiene tu entrenador.'); setTimeout(onHecho, 1400) }
  }
  return (
    <div className="capp-estado-mol">
      <b>{m.zona}{ladoTxt(m.lado)}</b>
      <small>Desde el {fecha(m.desde || new Date().toISOString())}{m.eva != null ? ` · la última vez ${m.eva}/10` : ''}</small>
      {ok ? <p className="ok">✓ {ok}</p> : <>
        <div className="capp-como">{COMO.map(([k, s, t]) => <button key={k} type="button" className={`c-${k}${como === k ? ' on' : ''}`} onClick={() => setComo(como === k ? '' : k)}><b>{s}</b>{t}</button>)}</div>
        {como && <>
          {como !== 'curada' && <><p style={{ margin: '4px 0' }}>¿Cuánto lo notas ahora? (0-10)</p>
            <div className="capp-avisar-eva">{Array.from({ length: 11 }, (_, n) => <button key={n} type="button" className={eva === n ? 'on' : ''} onClick={() => setEva(n)}>{n}</button>)}</div></>}
          <textarea className="capp-campo" rows={2} value={nota} onChange={e => setNota(e.target.value)} placeholder="Si quieres, cuéntanos algo más…"/>
          <button type="button" className="capp-boton" disabled={enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar'}</button>
        </>}
      </>}
    </div>
  )
}

export default function Estado() {
  const [mols, setMols] = useState<any[] | null>(null)
  const [nueva, setNueva] = useState(false)
  const cargar = () => supabase.rpc('app_mis_molestias').then(({ data }) => setMols((data as any[]) || []))
  // Lo que sus tests dicen que mejore, sus patologías y operaciones (sql/app-27).
  const [salud, setSalud] = useState<any>(null)
  useEffect(() => { supabase.rpc('app_mi_salud').then(({ data, error }) => { if (!error) setSalud(data) }) }, [])
  useEffect(() => { cargar() }, [])
  return (
    <>
      <main className="capp-col capp-con-nav">
        <header className="capp-hola"><h1>¿Cómo estás?</h1></header>
        <p style={{ color: 'var(--gris)', marginTop: -10 }}>¡Cuéntanos qué tal vas! Tu entrenador lo verá para preparar tus clases a tu medida.</p>
        {mols === null ? <div className="capp-vacio">Un momento…</div> : <>
          <section className="capp-sec" style={{ marginTop: 12 }}>
            {!nueva ? <button type="button" className="capp-estado-nueva" onClick={() => setNueva(true)}>
              ＋ Contarnos algo nuevo</button>
              : <MeDuele onHecho={() => { cargar(); setTimeout(() => setNueva(false), 1800) }}/>}
          </section>
          {mols.length > 0 && <section className="capp-sec" style={{ marginTop: 16 }}>
            <h3>Lo último que nos contaste</h3>
            {mols.map(m => <Seguir key={m.id} m={m} onHecho={cargar}/>)}
          </section>}
        </>}
        {salud?.mejorar?.length > 0 && <section className="capp-sec capp-salud">
          <h3>Lo que tienes que mejorar</h3>
          <p className="sub">Lo que han dicho tus tests. Lo trabajamos en tus clases.</p>
          {salud.mejorar.map((m: any, i: number) => <div key={i} className="fila"><b>{m.texto}{m.lado && m.lado !== 'bilateral' ? ` · ${m.lado}` : ''}</b><small>{m.test || 'Test'} · {fecha(m.fecha)}</small></div>)}
        </section>}
        {(salud?.patologias?.length > 0 || salud?.operaciones?.length > 0) && <section className="capp-sec capp-salud">
          <h3>Tu historial</h3>
          {salud.patologias.map((p: any, i: number) => <div key={'p' + i} className="fila"><b>🩺 {p.nombre}{p.lado && p.lado !== 'bilateral' ? ` · ${p.lado}` : ''}</b>{p.estado && <small>{p.estado}</small>}</div>)}
          {salud.operaciones.map((o: any, i: number) => <div key={'o' + i} className="fila"><b>🏥 {o.nombre}</b>{o.fecha && <small>{fecha(o.fecha)}</small>}</div>)}
        </section>}
      </main>
      <Navegacion/>
    </>
  )
}
