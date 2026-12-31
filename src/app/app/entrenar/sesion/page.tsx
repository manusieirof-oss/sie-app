'use client'
import { CAPS_ORDEN, EJES, FACTORES, LADOS, RECO, avisoDe, defDe, explica, factoresDe, natDe, textoAjuste, tipoDe, visibles as factoresVisibles, type AjusteEj } from '@/lib/dosisCap'
import Rueda from '../../Rueda'
import { COLORES, letraSobre } from '@/lib/coloresEntreno'
import { FormaDos } from '../../AjustesEntreno'
import { Fragment, Suspense, useEffect, useMemo, useRef, useState } from 'react'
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
  const [lista, setLista] = useState<({ id: string, parte: Parte, uid?: string } & AjusteEj)[]>([])
  // Ajustar un ejercicio (22 dic): objetivo, lado y ejecución; las series y reps salen solas.
  const [ajEj, setAjEj] = useState<number | null>(null)
  const [parteAj, setParteAj] = useState<Parte | null>(null)
  const [expl, setExpl] = useState<{ i: number, v: string, nom: string } | null>(null)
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
      if (s) { setForma({ verificar: !!s.verificar, descansos: !!s.descansos }); setNombre(s.nombre); setLista((s.ejercicios || []).map((e: string, k: number) => ({ id: e, parte: (s.partes || [])[k] || 'principal', ...((s.ajustes || [])[k] || {}), uid: nuevoUid() }))) }
    })
  }, [id])

  const porId = useMemo(() => Object.fromEntries(bib.map(e => [e.id, e])), [bib])
  // Sin depender de tildes ni mayúsculas: «Gluteo medio» también es glúteo (31 dic).
  const sinT = (x: string) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const reGrupo = (() => { const re0 = grupo ? GRUPOS.find(g => g[0] === grupo)?.[1] : null; return re0 ? new RegExp(sinT(re0.source), 'i') : null })()
  const tiene = (l: any, re: RegExp) => (Array.isArray(l) ? l : []).some((m: string) => re.test(sinT(m)))
  const enGrupo = (e: any) => { if (!grupo) return true; return !!reGrupo && tiene(e.mus, reGrupo) }
  /* PRIMERO LOS DE PRINCIPAL (Manu, 31 dic): con un grupo elegido, arriba los que lo tienen como
     músculo principal (★ de la anatomía, sql/app-105) y después los que lo tienen de secundario. */
  const esPrincipal = (e: any) => !!reGrupo && tiene(e.musp, reGrupo)
  const visibles = bib.filter(e => !lista.some(x => x.id === e.id && x.parte === eligiendo) && e.nombre.toLowerCase().includes(buscar.toLowerCase()) && enGrupo(e))
    .sort((a, b) => grupo ? Number(esPrincipal(b)) - Number(esPrincipal(a)) : 0)
  const hayMus = bib.some((e: any) => Array.isArray((e as any).mus))
  const zonas = Array.from(new Set(visibles.map(e => e.zona)))
  // Subir o bajar dentro de su parte.
  /* ARRASTRAR (Manu, 22 dic): mantener el dedo sobre un ejercicio (o tocar su asa ≡) y
     llevarlo donde quieras, también a otra parte; el ejercicio va pegado al dedo y los demás
     se apartan. Si la lista es larga, la pantalla baja o sube sola. */
  const drag = useRef<{ uid: string, sx: number, sy: number, dy: number, activo: boolean, timer?: any, y: number } | null>(null)
  const [fant, setFant] = useState<{ uid: string, top: number, left: number, w: number } | null>(null)
  function colocar(uid: string, y: number) {
    const secs = Array.from(document.querySelectorAll<HTMLElement>('section[data-parte]'))
    if (!secs.length) return
    const dist = (r: DOMRect) => y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
    const sec = secs.reduce((a, b) => dist(b.getBoundingClientRect()) < dist(a.getBoundingClientRect()) ? b : a)
    const parte = sec.dataset.parte as Parte
    const filas = Array.from(sec.querySelectorAll<HTMLElement>('li[data-uid]')).filter(f => f.dataset.uid !== uid)
    const pos = filas.filter(f => { const r = f.getBoundingClientRect(); return r.top + r.height / 2 < y }).length
    setLista(l => {
      const it = l.find(x => x.uid === uid); if (!it) return l
      const resto = l.filter(x => x !== it), deP = resto.filter(x => x.parte === parte)
      const yaEsta = it.parte === parte && l.filter(x => x.parte === parte).indexOf(it) === pos
      if (yaEsta) return l
      const nuevo = { ...it, parte }
      if (pos < deP.length) { const g = resto.indexOf(deP[pos]); resto.splice(g, 0, nuevo) } else resto.push(nuevo)
      return resto
    })
  }
  function empezar(uid: string, e: React.PointerEvent, yaActivo = false) {
    if (e.button > 0) return
    const li = (e.currentTarget as HTMLElement).closest('li') as HTMLElement; const r = li.getBoundingClientRect()
    const d: { uid: string, sx: number, sy: number, dy: number, activo: boolean, timer?: any, y: number } = { uid, sx: e.clientX, sy: e.clientY, dy: e.clientY - r.top, activo: false, y: e.clientY }
    drag.current = d
    const activar = () => { d.activo = true; setAjEj(null); setFant({ uid, top: r.top, left: r.left, w: r.width }); try { navigator.vibrate?.(15) } catch {} }
    if (yaActivo) activar(); else d.timer = setTimeout(activar, 280)
  }
  useEffect(() => {
    const mov = (e: PointerEvent) => {
      const d = drag.current; if (!d) return
      if (!d.activo) { if (Math.abs(e.clientY - d.sy) > 8 || Math.abs(e.clientX - d.sx) > 8) { clearTimeout(d.timer); drag.current = null } return }
      d.y = e.clientY; setFant(f => f ? { ...f, top: e.clientY - d.dy } : f); colocar(d.uid, e.clientY)
    }
    const fin = () => { const d = drag.current; if (!d) return; clearTimeout(d.timer); drag.current = null; setFant(null) }
    const tm = (e: TouchEvent) => { if (drag.current?.activo) e.preventDefault() }
    // Bajar o subir sola si se lleva cerca del borde.
    const t = setInterval(() => { const d = drag.current; if (!d?.activo) return
      const v = d.y < 90 ? -10 : d.y > window.innerHeight - 110 ? 10 : 0; if (v) { window.scrollBy(0, v); colocar(d.uid, d.y) } }, 30)
    window.addEventListener('pointermove', mov); window.addEventListener('pointerup', fin); window.addEventListener('pointercancel', fin)
    document.addEventListener('touchmove', tm, { passive: false })
    return () => { window.removeEventListener('pointermove', mov); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', fin); document.removeEventListener('touchmove', tm); clearInterval(t) }
  }, [])
  const mover = (i: number, d: number) => setLista(l => { const n = [...l]; let j = i + d; while (j >= 0 && j < n.length && n[j].parte !== n[i].parte) j += d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n })
  // ¿Toda la principal es de estiramientos o movilidad? Entonces es una clase así y no se avisa.
  const principalSuave = (() => { const ps = lista.filter(x => x.parte === 'principal'); return ps.length > 0 && ps.every(x => tipoDe('principal', porId[x.id]?.int, porId[x.id]?.nombre) !== 'principal') })()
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
      <header className="capp-hola"><small>Mis sesiones</small><h1>{id ? 'Tu sesión' : 'Tu sesión nueva'}</h1></header>
      <input className="capp-campo" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ponle nombre (p. ej. Piernas en casa)" maxLength={80}/>

      {/* CREAR MI SESIÓN, NUEVO DISEÑO (Manu, 22 dic): solo los ejercicios en cada parte.
          Cada parte con su «+ Añadir»; cada ejercicio, foto y nombre, y «⋯» para subir,
          bajar o quitar. (Estímulo, ejecución y estructura, más adelante.) */}
      {PARTES.map(([k, t]) => { const xs = lista.map((x, i) => ({ x, i })).filter(o => o.x.parte === k)
        return <section key={k} className="capp-parte2" data-parte={k}>
          <div className="cab"><h3>{t}{xs.length ? <small>{xs.length}</small> : null}</h3>
            <span>{xs.length > 1 && <button type="button" className={`todaparte ${parteAj === k ? 'on' : ''}`} onClick={() => setParteAj(a => a === k ? null : k)}>Toda la parte ⋯</button>}
              <button type="button" onClick={() => setEligiendo(k)}>+ Añadir</button></span></div>
          {/* A TODA LA PARTE (22 dic): lo que se toque aquí se pone en todos sus ejercicios. */}
          {parteAj === k && xs.length > 1 && <div className="ops toda"><div className="facs">
            {FACTORES[k].map(f => <div key={f.t} className="g"><small>{f.t}</small><div>{f.ops.map(([val, nom]) => { const on = xs.every(o => ((o.x as any)[f.campo] || f.def) === val), c = COLORES[nom]
              return <button key={val} type="button" className={on ? 'on' : ''} style={on ? { background: c, borderColor: c, color: letraSobre(c) } : { borderColor: c }}
                onClick={() => setLista(l => l.map(y => y.parte === k ? { ...y, [f.campo]: on && !f.def ? null : val } : y))}>{nom}</button> })}</div></div>)}
            <small className="nota">Se pone en todos los ejercicios de esta parte. Luego puedes cambiar uno suelto con su «⋯».</small>
          </div></div>}
          {!xs.length ? <button type="button" className="vacia" onClick={() => setEligiendo(k)}>Aún sin ejercicios</button>
          : <ul>{xs.map(({ x, i }) => { const e = porId[x.id]; return (
              <li key={x.uid || x.id + k} data-uid={x.uid} className={fant?.uid === x.uid ? 'hueco' : ''}>
                <div className="fila" onPointerDown={e => x.uid && empezar(x.uid, e)} onContextMenu={e => e.preventDefault()}>
                  <span className="img">{e?.imagen ? <img src={e.imagen} alt=""/> : null}</span>
                  <span className="nom2"><b>{e?.nombre || '…'}</b>
                    {/* Sus factores, cada uno con su color (los de las gráficas). */}
                    <span className="tags">{factoresDe(k, x, e?.int, e?.nombre).map(t => <i key={t} style={{ background: COLORES[t], color: letraSobre(COLORES[t]) }}>{t}</i>)}</span>
                    {/* ¿En su sitio? Si no pega con la parte, se avisa y se ofrece moverlo (23 dic). */}
                    {(() => { const av = avisoDe(k, e?.int, e?.nombre, x, principalSuave); return av ? <span className="aviso-parte">⚠ {av.t}
                      <span className="bots">{av.acciones.map(ac => <button key={ac.txt} type="button" onPointerDown={ev => ev.stopPropagation()}
                        onClick={() => setLista(l => l.map((y, z) => z === i ? { ...y, ...(ac.parte ? { parte: ac.parte as Parte } : {}), ...(ac.cap ? { cap: ac.cap } : {}) } : y))}>{ac.txt}</button>)}</span></span> : null })()}</span>
                  <button type="button" className="mas" aria-label="Opciones" onPointerDown={e => e.stopPropagation()} onClick={() => setAjEj(ajEj === i ? null : i)}>⋯</button>
                </div>
                {ajEj === i && <div className="ops">
                  {/* ⋯ (22 dic): tipo de fuerza, ejecución y lado, cada uno con su color; y quitar. */}
                  {/* Lo aconsejado para ESTA parte, resaltado; lo demás, más apagado. Al tocar, qué es y en qué fase se aconseja. */}
                  <div className="facs">
                    {(() => { const int = natDe(e?.int, e?.nombre), t = tipoDe(k, int)
                      return factoresVisibles(t, x, int).map(f => <div key={f.t} className="g"><small>{f.t}</small><div>{f.ops.map(([val, nom]) => { const v = (x as any)[f.campo] || defDe(f, int), on = v === val, c = COLORES[nom]
                        const reco = f.campo === 'lado' || (RECO[k]?.[f.campo] || []).includes(val)
                        return <button key={val} type="button" className={`${on ? 'on' : ''} ${reco ? '' : 'noreco'}`} style={on ? { background: c, borderColor: c, color: letraSobre(c) } : { borderColor: c }}
                          onClick={() => { ponAj(i, { [f.campo]: on && !f.def ? null : val } as AjusteEj); if (f.campo !== 'lado') setExpl({ i, v: val, nom }) }}>{nom}</button> })}</div></div>) })()}
                    {expl?.i === i && <p className="expl"><b>{expl.nom}:</b> {explica(expl.v)}</p>}
                  </div>
                  <button type="button" className="quitar" onClick={() => { setLista(l => l.filter((_, z) => z !== i)); setAjEj(null) }}>Quitar</button>
                </div>}
              </li>) })}</ul>}
        </section> })}

      {/* El ejercicio que se arrastra, pegado al dedo. */}
      {fant && (() => { const x = lista.find(y => y.uid === fant.uid), e = x ? porId[x.id] : null
        return <div className="capp-fantasma" style={{ top: fant.top, left: fant.left, width: fant.w }}>
          <span className="img">{e?.imagen ? <img src={e.imagen} alt=""/> : null}</span><b>{e?.nombre || '…'}</b><span className="asa">≡</span></div> })()}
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
            <div className="rej">{visibles.map((e, k) => { const c = alb.mapa[e.id], nv = c && c.vistas > 0 ? nivelDe(c.vistas) : null
              // Separador entre los de principal y los de secundario.
              const corte = grupo && !esPrincipal(e) && (k === 0 ? false : esPrincipal(visibles[k - 1]))
              return <Fragment key={e.id}>{corte && <p className="sub" style={{ gridColumn: '1 / -1', margin: '6px 0 0' }}>También lo trabajan, de secundario</p>}<button key={e.id} type="button" className={`ej-mini ${nv ? 'n-' + nv.clase : ''}`} onClick={() => eligiendo && setLista(l => [...l, { id: e.id, parte: eligiendo, uid: nuevoUid() }])}>
                <span className="f">{e.imagen ? <img src={e.imagen} alt="" loading="lazy"/> : null}</span><span className="t">{e.nombre}</span></button></Fragment> })}</div>
            <button type="button" className="capp-boton listo" onClick={() => setEligiendo(false)}>Listo{(() => { const n = lista.filter(x => x.parte === eligiendo).length; return n ? ` · ${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}` : '' })()}</button>
          </div>
        </div>
      )}
    </main>
  )
}
const nuevoUid = () => Math.random().toString(36).slice(2, 10)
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
