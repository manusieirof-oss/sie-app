'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import Entrenando, { type EjEntreno, type Resultado } from '../../Entrenando'
import CromoMini, { useAlbum } from '../../progreso/CromoMini'
import Ico from '../../Ico'

// AUTOVALÓRATE · FUERZA (¿Cómo estás? › Autovalórate, el 8º recuadro). Las 6 pruebas con
// sus ejercicios ancla (sql/app-65): elige uno, varios o uno de cada, y hazla ahora o
// agéndala para un día (le llega el aviso ese día; sql/app-66). Se guarda como un entreno
// suyo, así Progreso › Tu fuerza empieza a tener datos.
const PRUEBAS: [string, string][] = [['empuje', 'Empuje'], ['tiron', 'Tirón'], ['rodilla', 'Rodilla'], ['cadera', 'Cadera'], ['pierna', 'Una pierna'], ['core', 'Core']]
const hoyISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const larga = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

export default function Fuerza() {
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  const [anc, setAnc] = useState<Record<string, any[]> | null>(null)
  const [pend, setPend] = useState<any[]>([])
  const [sel, setSel] = useState<string[]>([])
  const [aid, setAid] = useState<string | null>(q?.get('a') || null)
  const [agendar, setAgendar] = useState(false)
  const [dia, setDia] = useState('')
  const [msg, setMsg] = useState('')
  const [vamos, setVamos] = useState(false)
  const alb = useAlbum()

  const cargarPend = () => supabase.rpc('app_mis_valoraciones').then(({ data }) => setPend(((data as any[]) || []).filter(v => v.tipo === 'fuerza')))
  useEffect(() => {
    supabase.rpc('app_anclas').then(({ data }) => setAnc((data as any) || {}))
    cargarPend().then(() => {})
    const e = q?.get('e'); if (e) setSel([e])
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Si viene del aviso (?a=…), con los ejercicios que eligió al agendarla.
  useEffect(() => { const v = pend.find(x => x.id === aid); if (v && Array.isArray(v.ejercicios)) setSel(v.ejercicios) }, [pend, aid])

  const todos = anc ? PRUEBAS.flatMap(([k]) => (anc[k] || []).map(c => ({ ...c, k }))) : []
  const cambiar = (id: string) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  // Uno de cada prueba: el que más ha hecho (si no, el primero).
  const unoDeCada = () => setSel(PRUEBAS.map(([k]) => { const l = anc?.[k] || []; return (l.slice().sort((a, b) => (alb.mapa[b.id]?.vistas || 0) - (alb.mapa[a.id]?.vistas || 0))[0] || {}).id }).filter(Boolean))

  async function guardar(r: Resultado[]): Promise<string | null> {
    const { data } = await supabase.rpc('app_guardar_hazme', { nom: 'Autovaloración de fuerza', items: r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.hecho ? x.series : [] })) })
    await supabase.rpc('app_valoracion_hecha', { vid: aid, t: 'fuerza' })
    return data ? String(data) : null
  }
  async function guardarAgenda() {
    if (!dia || !sel.length) return
    const { data } = await supabase.rpc('app_agendar_valoracion', { f: dia, t: 'fuerza', ejs: sel })
    if (!data) { setMsg('No se pudo agendar. Prueba otra vez.'); return }
    setAgendar(false); setMsg(`📅 Agendada para el ${larga(dia)}. Ese día te llegará un aviso (si tienes los avisos activados).`); setSel([]); cargarPend()
  }

  if (vamos && sel.length) {
    const ejs: EjEntreno[] = sel.map(id => { const c = todos.find(x => x.id === id) || { id, n: 'Ejercicio' }
      return c.k === 'core' ? { id, nombre: c.n, imagen: c.img, series: 2, segundos: 60, reps: null, peso: null, banda: null, prescripcion: null }
        : { id, nombre: c.n, imagen: c.img, series: 4, reps: 5, segundos: null, peso: /flexi|dominad/i.test(c.n) ? null : /mancuerna|kettlebell/i.test(c.n) ? 10 : 20, banda: null, prescripcion: null } })
    return <Entrenando nombre="Autovaloración de fuerza" ejercicios={ejs} ultimo={{}} onTerminar={guardar} onSalir={() => { window.location.href = '/app/progreso' }}/>
  }

  return (
    <main className="capp-col capp-prog3" style={{ paddingBottom: 130 }}>
      <Link href="/app/estado" style={{ color: '#d7ecee', fontWeight: 700, textDecoration: 'none', fontSize: 14 }}>← ¿Cómo estás?</Link>
      <h1 style={{ margin: '10px 0 4px', fontSize: 22 }}>Autovalora tu fuerza</h1>
      {msg && <p className="pv-ok">{msg}</p>}
      {pend.map(v => <div key={v.id} className="pv-agenda"><span><Ico n="i_calendario"/> <b>{larga(v.fecha)}</b> · {v.ejercicios?.length || 0} ejercicios</span>
        <button type="button" onClick={() => { setAid(v.id); setSel(v.ejercicios || []) }}>Elegir</button>
        <button type="button" onClick={async () => { await supabase.rpc('app_quitar_valoracion', { vid: v.id }); cargarPend() }} aria-label="Quitar">✕</button></div>)}
      <p className="pv-exp" style={{ marginTop: 4 }}>En los de peso, calienta con una serie ligera y ve subiendo hasta el máximo con el que hagas <b>entre 3 y 8 repeticiones bien hechas</b>, descansando 2 o 3 minutos. En el core, aguanta todo lo que puedas con buena postura. Apunta lo que hagas: con eso vemos tu fuerza.</p>
      <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
        <button type="button" className="pv-otro" style={{ margin: 0 }} onClick={unoDeCada}>Uno de cada</button>
        {sel.length > 0 && <button type="button" className="pv-otro" style={{ margin: 0 }} onClick={() => setSel([])}>Ninguno</button>}
      </div>
      {anc === null ? <p className="pv-exp">Un momento…</p> : PRUEBAS.map(([k, t]) => (anc[k] || []).length ? <section key={k} style={{ marginBottom: 12 }}>
        <h3 style={{ margin: '6px 0', fontSize: 15 }}>{t}</h3>
        <div className="pv-cromos">{(anc[k] || []).map(c => <CromoMini key={c.id} id={c.id} alb={alb} img={c.img} n={c.n} on={sel.includes(c.id)} pie={sel.includes(c.id) ? '✓ elegido' : 'elegir'} onClick={() => cambiar(c.id)}/>)}</div>
      </section> : null)}
      <p className="pv-exp" style={{ fontSize: 12.5 }}>Si tienes alguna molestia o no conoces bien un ejercicio, hazlo con tu entrenador en el centro.</p>
      {sel.length > 0 && <div className="capp-pie-fijo pv-pie2">
        {agendar ? <>
          <input type="date" min={hoyISO()} value={dia} onChange={e => setDia(e.target.value)}/>
          <button type="button" className="capp-boton" disabled={!dia} onClick={guardarAgenda}>Guardar</button>
          <button type="button" className="pv-x" onClick={() => setAgendar(false)} aria-label="Cancelar">✕</button>
        </> : <>
          <button type="button" className="capp-boton" onClick={() => setVamos(true)}>▶ Hacerla ahora ({sel.length})</button>
          <button type="button" className="capp-boton sec" onClick={() => setAgendar(true)}><Ico n="i_calendario"/> Agendar</button>
        </>}
      </div>}
    </main>
  )
}
