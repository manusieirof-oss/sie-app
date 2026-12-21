'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import CromoMini, { useAlbum } from '../CromoMini'
import Entrenando, { type EjEntreno, type Resultado } from '../../Entrenando'

// AUTOVALORAR LA FUERZA (Progreso › Tu fuerza): una prueba corta con uno de los ejercicios
// ancla de ese patrón (sql/app-65). Se guarda como un entreno suyo, así su gráfica de esa
// prueba empieza a tener datos. Core: aguantar el máximo; el resto: subir peso hasta
// el máximo con el que haga 3 a 8 repeticiones bien hechas.
const NOMBRE: Record<string, string> = { empuje: 'Empuje', tiron: 'Tirón', rodilla: 'Rodilla', cadera: 'Cadera', pierna: 'Una pierna', core: 'Core' }

export default function Medir() {
  const k = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('k') || 'empuje' : 'empuje'
  const [cands, setCands] = useState<any[] | null>(null)
  const [sel, setSel] = useState<any>(null)
  const alb = useAlbum()
  const [vamos, setVamos] = useState(false)
  useEffect(() => { supabase.rpc('app_anclas').then(({ data }) => {
    const l: any[] = Array.isArray((data as any)?.[k]) ? (data as any)[k] : []; setCands(l)
    const e = new URLSearchParams(window.location.search).get('e'); if (e) setSel(l.find(c => c.id === e) || null)
  }) }, [k])
  const core = k === 'core'

  async function guardar(r: Resultado[]): Promise<string | null> {
    const { data } = await supabase.rpc('app_guardar_hazme', { nom: `Autovaloración de fuerza · ${NOMBRE[k] || ''}`, items: r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.hecho ? x.series : [] })) })
    return data ? String(data) : null
  }

  if (vamos && sel) {
    const ej: EjEntreno = core ? { id: sel.id, nombre: sel.n, imagen: sel.img, series: 2, segundos: 60, reps: null, peso: null, banda: null, prescripcion: null }
      : { id: sel.id, nombre: sel.n, imagen: sel.img, series: 4, reps: 5, segundos: null, peso: /flexi|dominad/i.test(sel.n) ? null : /mancuerna|kettlebell/i.test(sel.n) ? 10 : 20, banda: null, prescripcion: null }
    return <Entrenando nombre={`Autovaloración · ${NOMBRE[k] || ''}`} ejercicios={[ej]} ultimo={{}} onTerminar={guardar} onSalir={() => { window.location.href = '/app/progreso' }}/>
  }

  return (
    <main className="capp-col capp-prog3" style={{ paddingBottom: 110 }}>
      <a href="/app/progreso" style={{ color: '#d7ecee', fontWeight: 700, textDecoration: 'none', fontSize: 14 }}>← Progreso</a>
      <h1 style={{ margin: '10px 0 4px', fontSize: 22 }}>Autovalora tu fuerza: {(NOMBRE[k] || '').toLowerCase()}</h1>
      <p className="pv-exp" style={{ marginTop: 0 }}>{core
        ? <>Aguanta la plancha todo lo que puedas con buena postura. Haz 2 intentos descansando 2 minutos y apunta los segundos de cada uno.</>
        : <>Calienta con una serie ligera. Después ve subiendo el peso en cada serie hasta llegar al máximo con el que hagas <b>entre 3 y 8 repeticiones bien hechas</b>. Descansa 2 o 3 minutos entre series y apunta el peso y las repeticiones de cada una. Con eso calculamos tu fuerza.</>}</p>
      <p className="pv-exp" style={{ fontWeight: 800, color: '#fff' }}>Elige con qué ejercicio:</p>
      {cands === null ? <p className="pv-exp">Un momento…</p> : !cands.length ? <p className="pv-exp">Aún no hay ejercicios para esta prueba.</p> :
        <div className="pv-cromos">{cands.map(c => <CromoMini key={c.id} id={c.id} alb={alb} img={c.img} n={c.n} on={sel?.id === c.id} pie={sel?.id === c.id ? '✓ elegido' : 'elegir'} onClick={() => setSel(c)}/>)}</div>}
      <p className="pv-exp" style={{ fontSize: 12.5 }}>Si tienes alguna molestia o no conoces bien el ejercicio, hazlo con tu entrenador en el centro.</p>
      {sel && <div className="capp-pie-fijo"><button type="button" className="capp-boton" onClick={() => setVamos(true)}>▶ Empezar con {sel.n}</button></div>}
    </main>
  )
}
