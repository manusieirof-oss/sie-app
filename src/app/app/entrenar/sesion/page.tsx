'use client'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { EjBib } from '../comun'
import Ico from '../../Ico'

// CREAR O CAMBIAR UNA SESIÓN SUYA: nombre y una lista de ejercicios (solo los verificados
// por el centro). Sencilla a propósito: sin series ni pesos; eso lo apunta al hacerla.
function Editor() {
  const router = useRouter(), q = useSearchParams(), id = q.get('id')
  const [bib, setBib] = useState<EjBib[]>([])
  const [nombre, setNombre] = useState('')
  const [lista, setLista] = useState<string[]>([])
  const [eligiendo, setEligiendo] = useState(false)
  const [buscar, setBuscar] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Buscar por GRUPO MUSCULAR (los músculos vienen de la biblioteca: sql/app-50).
  const [grupo, setGrupo] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('app_biblioteca').then(({ data }) => setBib(data || []))
    if (id) supabase.rpc('app_mis_sesiones').then(({ data }) => {
      const s = (data || []).find((x: any) => x.id === id)
      if (s) { setNombre(s.nombre); setLista(s.ejercicios) }
    })
  }, [id])

  const porId = useMemo(() => Object.fromEntries(bib.map(e => [e.id, e])), [bib])
  const enGrupo = (e: any) => { if (!grupo) return true; const re = GRUPOS.find(g => g[0] === grupo)?.[1]; return !!re && (e.mus || []).some((m: string) => re.test(m)) }
  const visibles = bib.filter(e => !lista.includes(e.id) && e.nombre.toLowerCase().includes(buscar.toLowerCase()) && enGrupo(e))
  const hayMus = bib.some((e: any) => Array.isArray((e as any).mus))
  const zonas = Array.from(new Set(visibles.map(e => e.zona)))
  const mover = (i: number, d: number) => setLista(l => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n })

  async function guardar() {
    setGuardando(true)
    const { data } = await supabase.rpc('app_guardar_sesion', { sid: id, nom: nombre, ejs: lista })
    setGuardando(false)
    if (data) router.push('/app/casa')
  }
  async function borrar() {
    if (!id || !confirm('¿Borrar esta sesión?')) return
    await supabase.rpc('app_borrar_sesion', { sid: id }); router.push('/app/casa')
  }

  return (
    <main className="capp-col">
      {/* VOLVER: antes no había forma de salir de aquí sin guardar. */}
      <button type="button" onClick={() => { if (!lista.length || confirm('¿Salir sin guardar los cambios?')) router.push('/app/casa') }}
        style={{ border: 0, background: 'transparent', color: 'var(--tinta)', fontWeight: 700, fontSize: 15, padding: '10px 0 0', cursor: 'pointer', fontFamily: 'inherit' }}>‹ Volver</button>
      <header className="capp-hola"><small><Ico n="i_casa"/> En casa</small><h1>{id ? 'Tu sesión' : 'Tu sesión nueva'}</h1></header>
      {/* Lo que le llevaría: unos 2 minutos por ejercicio (3 series con su descanso). */}
      <div className="capp-casa-tiempo"><Ico n="i_cronometro"/> Te llevará unos <b>{Math.max(1, lista.length * 2)} min</b>{lista.length ? ` · ${lista.length} ${lista.length === 1 ? 'ejercicio' : 'ejercicios'}` : ''}</div>
      <input className="capp-campo" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ponle nombre (p. ej. Piernas en casa)" maxLength={80}/>

      <section className="capp-sec">
        <h3>Ejercicios</h3>
        {lista.length === 0 && <div className="capp-vacio">Aún no has elegido ninguno.</div>}
        {lista.length > 0 && <ul className="capp-elegidos">
          {lista.map((eid, i) => { const e = porId[eid]; return (
            <li key={eid}>
              <span className="img">{e?.imagen ? <img src={e.imagen} alt=""/> : null}</span>
              <b>{e?.nombre || '…'}</b>
              <span className="acc">
                <button type="button" aria-label="Subir" onClick={() => mover(i, -1)} disabled={i === 0}>↑</button>
                <button type="button" aria-label="Bajar" onClick={() => mover(i, 1)} disabled={i === lista.length - 1}>↓</button>
                <button type="button" aria-label="Quitar" onClick={() => setLista(l => l.filter(x => x !== eid))}>✕</button>
              </span>
            </li>) })}
        </ul>}
        <button type="button" className="capp-boton secundario" onClick={() => setEligiendo(true)}>+ Añadir ejercicio</button>
      </section>

      <button type="button" className="capp-boton" disabled={guardando || !lista.length} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar sesión'}</button>
      {id && <button type="button" className="capp-sobre-saltar" style={{ color: 'var(--mora)', width: '100%', marginTop: 8 }} onClick={borrar}>Borrar esta sesión</button>}

      {eligiendo && (
        <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) setEligiendo(false) }}>
          <div className="capp-hoja" style={{ textAlign: 'left' }} role="dialog" aria-label="Elegir ejercicio">
            <button type="button" className="cerrar" onClick={() => setEligiendo(false)} aria-label="Cerrar">✕</button>
            <h2 style={{ marginBottom: 12 }}>Añadir ejercicio</h2>
            <input className="capp-campo" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar…" autoFocus/>
            {hayMus && <div className="capp-avisar-op" style={{ marginTop: 8 }}>
              {GRUPOS.map(([g]) => <button key={g} type="button" className={grupo === g ? 'on' : ''} onClick={() => setGrupo(grupo === g ? null : g)}>{g}</button>)}
            </div>}
            {visibles.length === 0 && bib.length > 0 && <p className="sub">No hay ejercicios con eso. Prueba otro grupo o quita el filtro.</p>}
            {bib.length === 0 && <p className="sub">El centro todavía no ha verificado ejercicios para la app.</p>}
            {zonas.map(z => (
              <div key={z} style={{ marginTop: 14 }}>
                <h3 style={{ fontSize: 18, marginBottom: 6 }}>{z}</h3>
                <ul className="capp-elegidos">
                  {visibles.filter(e => e.zona === z).map(e => (
                    <li key={e.id} onClick={() => { setLista(l => [...l, e.id]) }} style={{ cursor: 'pointer' }}>
                      <span className="img">{e.imagen ? <img src={e.imagen} alt=""/> : null}</span>
                      <b>{e.nombre}</b><span className="acc"><span className="mas">+</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  )
}
/** Grupos musculares para buscar (por el nombre de sus músculos). */
const GRUPOS: [string, RegExp][] = [
  ['Glúteos', /glúte|piramidal|tfl/i], ['Piernas', /cuádri|cuadri|isquio|aductor|vasto|recto femoral|grácil|sartorio/i],
  ['Gemelos y pie', /gastroc|sóleo|soleo|tríceps sural|tibial|peron|intrínseca|pie/i], ['Abdomen y core', /abdom|oblicu|transvers|psoas|diafragma/i],
  ['Espalda', /dorsal|romboid|erector|trapecio|espalda|multíf|cuadrado lumbar|semiespinoso/i], ['Pecho', /pectoral/i],
  ['Hombros', /deltoid|manguito|hombro|serrato|supraesp|infraesp|redondo|subescap/i], ['Brazos', /bíceps|biceps|tríceps|triceps|braqui|muñeca|dedos/i],
  ['Cuello', /cervical|ecom|escalen|elevador/i],
]
export default function Pagina() { return <Suspense><Editor/></Suspense> }
