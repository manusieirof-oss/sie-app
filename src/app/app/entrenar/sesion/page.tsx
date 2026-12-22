'use client'
import { CAPS_ORDEN, EJES, LADOS, textoAjuste, type AjusteEj } from '@/lib/dosisCap'
import Rueda from '../../Rueda'
import { FormaDos } from '../../AjustesEntreno'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { EjBib } from '../comun'
import Ico from '../../Ico'
import { useAlbum } from '../../progreso/CromoMini'
import { nivelDe } from '../../album/cromos'

// CREAR O CAMBIAR UNA SESIÓN SUYA: nombre y una lista de ejercicios (solo los verificados
// por el centro). Sencilla a propósito: sin series ni pesos; eso lo apunta al hacerla.
function Editor() {
  const router = useRouter(), q = useSearchParams(), id = q.get('id')
  const [bib, setBib] = useState<EjBib[]>([])
  const [nombre, setNombre] = useState('')
  // Cada ejercicio con su parte: calentamiento, principal o vuelta a la calma (sql/app-73).
  const [lista, setLista] = useState<({ id: string, parte: Parte } & AjusteEj)[]>([])
  // Ajustar un ejercicio (22 dic): objetivo, lado y ejecución; las series y reps salen solas.
  const [ajEj, setAjEj] = useState<number | null>(null)
  const [forma, setForma] = useState({ verificar: false, descansos: false })
  const ponAj = (i: number, a: AjusteEj) => setLista(l => l.map((x, z) => z === i ? { ...x, ...a } : x))
  const [eligiendo, setEligiendo] = useState<Parte | false>(false)
  const [buscar, setBuscar] = useState('')
  const [lupa, setLupa] = useState(false)
  const alb = useAlbum()
  const [guardando, setGuardando] = useState(false)
  // Buscar por GRUPO MUSCULAR (los músculos vienen de la biblioteca: sql/app-50).
  const [grupo, setGrupo] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('app_biblioteca').then(({ data }) => setBib(data || []))
    if (id) supabase.rpc('app_mis_sesiones').then(({ data }) => {
      const s = (data || []).find((x: any) => x.id === id)
      if (s) { setForma({ verificar: !!s.verificar, descansos: !!s.descansos }); setNombre(s.nombre); setLista((s.ejercicios || []).map((e: string, k: number) => ({ id: e, parte: (s.partes || [])[k] || 'principal', ...((s.ajustes || [])[k] || {}) }))) }
    })
  }, [id])

  const porId = useMemo(() => Object.fromEntries(bib.map(e => [e.id, e])), [bib])
  const enGrupo = (e: any) => { if (!grupo) return true; const re = GRUPOS.find(g => g[0] === grupo)?.[1]; return !!re && (e.mus || []).some((m: string) => re.test(m)) }
  const visibles = bib.filter(e => !lista.some(x => x.id === e.id && x.parte === eligiendo) && e.nombre.toLowerCase().includes(buscar.toLowerCase()) && enGrupo(e))
  const hayMus = bib.some((e: any) => Array.isArray((e as any).mus))
  const zonas = Array.from(new Set(visibles.map(e => e.zona)))
  // Subir o bajar dentro de su parte.
  const mover = (i: number, d: number) => setLista(l => { const n = [...l]; let j = i + d; while (j >= 0 && j < n.length && n[j].parte !== n[i].parte) j += d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n })
  const ordenada = (l: typeof lista) => PARTES.flatMap(([k]) => l.filter(x => x.parte === k))

  async function guardar() {
    setGuardando(true)
    const items = ordenada(lista)
    let { data, error } = await supabase.rpc('app_guardar_sesion_partes2', { sid: id, nom: nombre, items })
    if (error) ({ data, error } = await supabase.rpc('app_guardar_sesion_partes', { sid: id, nom: nombre, items }))
    // Sin el SQL de las partes (app-73), como antes: solo la lista.
    if (error) ({ data } = await supabase.rpc('app_guardar_sesion', { sid: id, nom: nombre, ejs: items.map(x => x.id) }))
    setGuardando(false)
    if (data) await supabase.rpc('app_sesion_forma', { sid: data, ver: forma.verificar, des: forma.descansos })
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

      <FormaDos v={forma} onCambio={f => setForma(x => ({ ...x, ...f }))}/>
      {/* LAS TRES PARTES (21 dic): calentamiento, parte principal y vuelta a la calma. */}
      {PARTES.map(([k, t]) => { const xs = lista.map((x, i) => ({ x, i })).filter(o => o.x.parte === k)
        return <section key={k} className="capp-sec capp-parte">
          <h3>{t}<small>{xs.length ? ` · ${xs.length}` : ''}</small></h3>
          {xs.length > 0 && <ul className="capp-elegidos">
            {xs.map(({ x, i }) => { const e = porId[x.id]; return (
              <li key={x.id + k}>
                <span className="img">{e?.imagen ? <img src={e.imagen} alt=""/> : null}</span>
                {k === 'principal' ? <button type="button" className="nom" onClick={() => setAjEj(ajEj === i ? null : i)}>
                  <b>{e?.nombre || '…'}</b><small className="chipaj">{textoAjuste(x, /tiempo/.test(e?.medida || ''))} <i>{ajEj === i ? '▴' : 'Cambiar ▾'}</i></small></button> : <b>{e?.nombre || '…'}</b>}
                <span className="acc">
                  <button type="button" aria-label="Subir" onClick={() => mover(i, -1)}>↑</button>
                  <button type="button" aria-label="Bajar" onClick={() => mover(i, 1)}>↓</button>
                  <button type="button" aria-label="Quitar" onClick={() => setLista(l => l.filter((_, z) => z !== i))}>✕</button>
                </span>
                {ajEj === i && k === 'principal' && <div className="capp-ajej">
                  <Rueda titulo="Estímulo" opciones={CAPS_ORDEN} valor={x.cap || 'hiper'} onCambio={v => ponAj(i, { cap: v })}/>
                  <Rueda titulo="Ejecución" opciones={EJES} valor={x.eje || 'conc'} onCambio={v => ponAj(i, { eje: v })}/>
                  <Rueda titulo="Lado" opciones={[['', 'El suyo'], ...LADOS.map(l => [l, l] as [string, string])]} valor={x.lado || ''} onCambio={v => ponAj(i, { lado: v || null })}/>
                </div>}
              </li>) })}
          </ul>}
          <button type="button" className="capp-anadir" onClick={() => setEligiendo(k)}>+ Añadir a {t.toLowerCase()}</button>
        </section> })}

      <button type="button" className="capp-boton" disabled={guardando || !lista.length} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar sesión'}</button>
      {id && <button type="button" className="capp-sobre-saltar" style={{ color: 'var(--mora)', width: '100%', marginTop: 8 }} onClick={borrar}>Borrar esta sesión</button>}

      {/* AÑADIR EJERCICIOS (21 dic): los ejercicios en cromos (imagen, nombre y su color),
          filtros por zona arriba y la lupa para escribir solo si se quiere: antes salía el
          teclado nada más abrir y tapaba casi toda la pantalla. Se pueden añadir varios seguidos. */}
      {eligiendo && (
        <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) setEligiendo(false) }}>
          <div className="capp-hoja capp-elige" role="dialog" aria-label="Elegir ejercicios">
            <div className="cab"><h2>Añadir a {(PARTES.find(p => p[0] === eligiendo)?.[1] || '').toLowerCase()}</h2>
              <button type="button" className={`lupa ${lupa ? 'on' : ''}`} onClick={() => { setLupa(l => !l); setBuscar('') }} aria-label="Buscar por nombre">⌕</button>
              <button type="button" className="cerrar2" onClick={() => setEligiendo(false)} aria-label="Cerrar">✕</button></div>
            {lupa && <input className="capp-campo" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Escribe el nombre…" autoFocus/>}
            {hayMus && <div className="zonas">
              <button type="button" className={!grupo ? 'on' : ''} onClick={() => setGrupo(null)}>Todos</button>
              {GRUPOS.map(([g]) => <button key={g} type="button" className={grupo === g ? 'on' : ''} onClick={() => setGrupo(grupo === g ? null : g)}>{g}</button>)}
            </div>}
            {visibles.length === 0 && bib.length > 0 && <p className="sub">No hay ejercicios con eso. Prueba otra zona o quita el filtro.</p>}
            {bib.length === 0 && <p className="sub">El centro todavía no ha verificado ejercicios para la app.</p>}
            {/* Pequeños (4-5 por fila): solo la imagen y el nombre; si ya lo ha hecho, el borde del color de su cromo. */}
            <div className="rej">{visibles.map(e => { const c = alb.mapa[e.id], nv = c && c.vistas > 0 ? nivelDe(c.vistas) : null
              return <button key={e.id} type="button" className={`ej-mini ${nv ? 'n-' + nv.clase : ''}`} onClick={() => eligiendo && setLista(l => [...l, { id: e.id, parte: eligiendo }])}>
                <span className="f">{e.imagen ? <img src={e.imagen} alt="" loading="lazy"/> : null}</span><span className="t">{e.nombre}</span></button> })}</div>
            <button type="button" className="capp-boton listo" onClick={() => setEligiendo(false)}>Listo{(() => { const n = lista.filter(x => x.parte === eligiendo).length; return n ? ` · ${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}` : '' })()}</button>
          </div>
        </div>
      )}
    </main>
  )
}
type Parte = 'calentar' | 'principal' | 'calma'
const PARTES: [Parte, string][] = [['calentar', 'Calentamiento'], ['principal', 'Parte principal'], ['calma', 'Vuelta a la calma']]
/** Grupos musculares para buscar (por el nombre de sus músculos). */
const GRUPOS: [string, RegExp][] = [
  ['Glúteos', /glúte|piramidal|tfl/i], ['Piernas', /cuádri|cuadri|isquio|aductor|vasto|recto femoral|grácil|sartorio/i],
  ['Gemelos y pie', /gastroc|sóleo|soleo|tríceps sural|tibial|peron|intrínseca|pie/i], ['Abdomen y core', /abdom|oblicu|transvers|psoas|diafragma/i],
  ['Espalda', /dorsal|romboid|erector|trapecio|espalda|multíf|cuadrado lumbar|semiespinoso/i], ['Pecho', /pectoral/i],
  ['Hombros', /deltoid|manguito|hombro|serrato|supraesp|infraesp|redondo|subescap/i], ['Brazos', /bíceps|biceps|tríceps|triceps|braqui|muñeca|dedos/i],
  ['Cuello', /cervical|ecom|escalen|elevador/i],
]
export default function Pagina() { return <Suspense><Editor/></Suspense> }
