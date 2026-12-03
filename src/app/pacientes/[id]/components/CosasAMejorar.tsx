'use client'
import { useEffect, useState } from 'react'
import { consejoVerbo } from '@/lib/objetivos'
import { createPortal } from 'react-dom'
import { propuestasDe, sugerenciasPara, crearObjetivoCon, anadirAObjetivo, cambiarEstado, apuntarCosa, cosasDeObjetivos, objetivosGrandes, itemsDeGrupo, traerGrupo, buscarItems, apuntarItem, type Propuesta, type ItemGrupo } from '@/lib/propuestas'
import { VIAS, type ViaOrigen } from '@/lib/viasObjetivo'

// ---------------------------------------------------------------------------
// COSAS A MEJORAR, en la ficha (maqueta «Objetivos: cosas a mejorar»).
//
// Lo que han dicho sus tests y el taller, sin ser todavía objetivos. Se marcan las que
// se quieran y se juntan en un objetivo con su nombre, o se añaden a uno que ya tiene,
// o se descartan. Lo descartado se puede recuperar. Ver lib/propuestas.
// ---------------------------------------------------------------------------

export default function CosasAMejorar({ pacienteId, objetivos = [], puede, onCambio, abiertoDeEntrada = false }: {
  pacienteId: string, objetivos: { id: string, nombre: string, logrado?: boolean }[], puede: boolean, onCambio: () => void
  /** Montando su sesión se ve abierto: es lo que se viene a mirar. En la ficha, plegado. */
  abiertoDeEntrada?: boolean
}) {
  const [props, setProps] = useState<Propuesta[] | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [sugs, setSugs] = useState<{ objetivo: { id: string, nombre: string }, ids: string[] }[]>([])
  const [form, setForm] = useState<null | { modo: 'nuevo' | 'anadir', nombre: string, via: ViaOrigen, base: string | null, destino: string | null }>(null)
  const [guardando, setGuardando] = useState(false)
  const [verDesc, setVerDesc] = useState(false)
  // PLEGADO DE ENTRADA: con muchas cosas a mejorar se comía la ficha. Se abre tocando el título.
  const [abierto, setAbierto] = useState(abiertoDeEntrada)
  // Las cosas a mejorar que tiene dentro cada objetivo, y cuál está desplegado.
  const [deObj, setDeObj] = useState<Record<string, Propuesta[]>>({})
  const [verObj, setVerObj] = useState<string | null>(null)
  // Apuntar algo que nos han dicho (no sale de nuestros tests).
  // Mientras se escribe, los ítems de la biblioteca que se parecen (para no repetir).
  const [apuntando, setApuntando] = useState<null | { texto: string, quien: 'cliente' | 'profesional', detalle: string, parecidos: { id: string, nombre: string }[] }>(null)
  // Traer un objetivo grande de la biblioteca: primero se elige cuál, luego sus ítems.
  const [grandes, setGrandes] = useState<{ id: string, nombre: string }[]>([])
  const [trayendo, setTrayendo] = useState<null | { q: string }>(null)
  const [eligiendo, setEligiendo] = useState<null | { grupo: { id: string, nombre: string }, items: ItemGrupo[], sel: Set<string>, via: ViaOrigen, cambiar: boolean }>(null)

  async function cargar() {
    const ps = await propuestasDe(pacienteId)
    setProps(ps)
    setSugs(await sugerenciasPara(ps, objetivos.map(o => o.id)))
    setDeObj(await cosasDeObjetivos(pacienteId))
    setGrandes(await objetivosGrandes())
  }
  /* ELEGIR SUS ÍTEMS. De entrada van marcados los que ya han salido en sus tests o se
     apuntaron (o, si ya lo tiene, los que tiene dentro). Luego se añaden o se quitan. */
  async function abrirGrupo(grupo: { id: string, nombre: string }, cambiar: boolean) {
    const items = await itemsDeGrupo(pacienteId, grupo.id)
    const sel = new Set(items.filter(i => cambiar ? i.dentro : i.props.length > 0).map(i => i.id))
    const deTest = items.some(i => sel.has(i.id) && i.props.some(p => !!p.test_id))
    setTrayendo(null)
    setEligiendo({ grupo, items, sel, via: deTest ? 'test' : 'pide', cambiar })
  }
  async function guardarGrupo() {
    if (!eligiendo) return
    setGuardando(true)
    const r = await traerGrupo(pacienteId, eligiendo.grupo, eligiendo.items, Array.from(eligiendo.sel), eligiendo.via)
    setGuardando(false)
    if (r.ok === false) { alert('No se ha podido guardar: ' + r.error); return }
    setEligiendo(null); await cargar(); onCambio()
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar() }, [pacienteId, objetivos.map(o => o.id).join(',')])

  if (props === null) return null
  const pend = props.filter(p => p.estado === 'pendiente'), desc = props.filter(p => p.estado === 'descartada')
  const marcadas = pend.filter(p => sel.has(p.id))
  const toggle = (id: string) => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  /* DE DÓNDE SALE, SOLO: si todo lo marcado viene de tests, «lo dice un test»; si todo viene
     del taller (lo visto en clase), «lo ponemos». Solo se pregunta si está mezclado. */
  const viaSola = (ps: Propuesta[]): ViaOrigen | null => {
    const deTaller = (p: Propuesta) => /^taller/i.test(p.origen || '') || p.tipo === 'ejecucion'
    // Lo apuntado a mano: si lo pide el cliente, «lo pide»; si lo dice otro profesional, «lo ponemos».
    const aMano = (p: Propuesta) => p.tipo === 'nota' || p.tipo === 'item'
    if (ps.length && ps.every(aMano)) return ps.every(p => /cliente/i.test(p.origen || '')) ? 'pide' : ps.every(p => !/cliente/i.test(p.origen || '')) ? 'plan' : null
    if (ps.some(aMano)) return null
    if (ps.length && ps.every(p => !deTaller(p))) return 'test'
    if (ps.length && ps.every(deTaller)) return 'plan'
    return null
  }
  const nuevoForm = (nombre: string, base: string | null) => setForm({ modo: 'nuevo', nombre, via: viaSola(marcadas) || 'test', base, destino: null })
  const fmt = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

  // Por de dónde salió y cuándo: «Sentadilla · 12 nov».
  const grupos: { k: string, t: string, f: string, ps: Propuesta[] }[] = []
  // Lo apuntado a mano va junto, en «Nos lo han dicho» (y dentro dice quién).
  const dicho = pend.filter(p => p.tipo === 'nota' || p.tipo === 'item')
  dicho.length && grupos.push({ k: 'nota', t: 'Nos lo han dicho', f: '', ps: dicho })
  pend.filter(p => !dicho.includes(p)).forEach(p => { const k = (p.origen || 'Test') + '|' + p.fecha; const g = grupos.find(x => x.k === k); if (g) g.ps.push(p); else grupos.push({ k, t: p.origen || 'Test', f: p.fecha, ps: [p] }) })

  async function guardar() {
    if (!form) return
    setGuardando(true)
    const r = form.modo === 'nuevo'
      ? await crearObjetivoCon(pacienteId, marcadas, { nombre: form.nombre, via: form.via, base: form.base })
      : await anadirAObjetivo(pacienteId, form.destino!, marcadas)
    setGuardando(false)
    if (!r.ok) { alert('No se ha podido guardar: ' + r.error); return }
    setForm(null); setSel(new Set()); await cargar(); onCambio()
  }

  return (
    <section className="cam">
      <style>{CSS}</style>
      <button type="button" className="cam-cab" onClick={() => setAbierto(a => !a)} aria-expanded={abierto}>
        <h3>Cosas a mejorar <small>{pend.length}</small></h3>
        <span>{abierto ? 'Marca a la izquierda lo que quieras trabajar y decide a la derecha.' : 'Toca para verlas'}</span>
        <i style={{ transform: abierto ? 'rotate(180deg)' : 'none' }}>▾</i>
      </button>
      {abierto && <div className="cam-cols">
      {/* IZQUIERDA: sus cosas a mejorar (de sus tests y del taller). Se toca para marcar y otra
          vez para desmarcar. Si una coincide con un objetivo de la biblioteca, lo dice al lado. */}
      <div className="cam-col">
        <div className="cam-h"><span>Cosas a mejorar · {pend.length}</span><span>{marcadas.length ? `${marcadas.length} marcada${marcadas.length === 1 ? '' : 's'}` : ''}</span></div>
        {grupos.map(g => (
          <div key={g.k}>
            <div className="cam-gr">{g.t}{g.f && <small>{fmt(g.f)}</small>}</div>
            {g.ps.map(p => {
              return <button key={p.id} type="button" className={`cam-p ${sel.has(p.id) ? 'on' : ''}`} disabled={!puede} onClick={() => toggle(p.id)} aria-pressed={sel.has(p.id)}>
                {puede && <i>{sel.has(p.id) ? '✓' : ''}</i>}
                <b>{p.texto}</b>{p.lado && p.lado !== 'bilateral' && <span className="cam-lado">{p.lado}</span>}
                {(p.tipo === 'nota' || p.tipo === 'item') && <span className="cam-lado">{p.origen}</span>}
              </button>
            })}
          </div>
        ))}
        {!pend.length && <div className="cam-vacio">No hay nada pendiente.</div>}
        {puede && (apuntando ? <div className="cam-apunta">
            <input className="input" autoFocus value={apuntando.texto} placeholder="Qué hay que mejorar: ganar extensión de rodilla…" onChange={async e => { const texto = e.target.value
              setApuntando(a => a && { ...a, texto }); const parecidos = await buscarItems(texto); setApuntando(a => a && a.texto === texto ? { ...a, parecidos } : a) }}/>
            {/* Si ya existe como ítem, mejor usar ese: luego encaja solo en su objetivo grande. */}
            {apuntando.parecidos.length > 0 && <div className="cam-nota">Ya existe en la biblioteca, toca uno para usarlo:
              <div className="cam-org2" style={{ marginTop: 4 }}>{apuntando.parecidos.map(it => <button key={it.id} type="button" onClick={async () => {
                const r = await apuntarItem(pacienteId, it, apuntando.quien, apuntando.detalle); if (r.ok === false) { alert(r.error); return } setApuntando(null); cargar() }}>{it.nombre}</button>)}</div></div>}
            <div className="cam-org2">{([['cliente', 'Lo pide el cliente'], ['profesional', 'Otro profesional']] as const).map(([k, t]) =>
              <button key={k} type="button" className={apuntando.quien === k ? 'on' : ''} onClick={() => setApuntando({ ...apuntando, quien: k })}>{t}</button>)}</div>
            {apuntando.quien === 'profesional' && <input className="input" value={apuntando.detalle} placeholder="Quién: traumatólogo, fisio…" onChange={e => setApuntando({ ...apuntando, detalle: e.target.value })}/>}
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-p btn-sm" disabled={!apuntando.texto.trim()} onClick={async () => { const r = await apuntarCosa(pacienteId, apuntando.texto, apuntando.quien, apuntando.detalle); if (r.ok === false) { alert(r.error); return } setApuntando(null); cargar() }}>{apuntando.parecidos.length ? 'Apuntar como lo he escrito' : 'Apuntar'}</button>
              <button type="button" className="btn btn-t btn-sm" onClick={() => setApuntando(null)}>Cancelar</button></div>
          </div>
          : <button type="button" className="cam-link" style={{ padding: '6px 0 0' }} onClick={() => setApuntando({ texto: '', quien: 'cliente', detalle: '', parecidos: [] })}>+ Apuntar algo que nos han dicho</button>)}
        {desc.length > 0 && <div className="cam-desc">
          <button type="button" onClick={() => setVerDesc(v => !v)}>Descartadas ({desc.length}) {verDesc ? '▾' : '▸'}</button>
          {verDesc && desc.map(p => (
            <div key={p.id}><span>{p.texto} <small>· {p.origen}</small></span>
              {puede && <button type="button" className="btn btn-t btn-sm" onClick={async () => { await cambiarEstado([p.id], 'pendiente'); cargar() }}>Recuperar</button>}</div>
          ))}
        </div>}
      </div>
      {/* DERECHA: sus objetivos y qué hacer con lo marcado. */}
      <div className="cam-col">
        <div className="cam-h"><span>Sus objetivos · {objetivos.filter(o => !o.logrado).length}</span></div>
        {/* Al tocar un objetivo se ven las cosas a mejorar que tiene dentro. */}
        {objetivos.filter(o => !o.logrado).map(o => { const cs = deObj[o.id] || []; const ab = verObj === o.id
          return <div key={o.id} className="cam-obj" onClick={() => setVerObj(ab ? null : o.id)} style={{ cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><b style={{ flex: 1 }}>{o.nombre}</b><small style={{ color: 'var(--grl)' }}>{cs.length ? `${cs.length} cosa${cs.length === 1 ? '' : 's'}` : 'sin cosas'} {ab ? '▴' : '▾'}</small></div>
            {ab && <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--gr)', lineHeight: 1.5 }}>
              {cs.length ? cs.map(c => <div key={c.id}>· {c.texto}{c.lado && c.lado !== 'bilateral' ? ` (${c.lado})` : ''} <small style={{ color: 'var(--grl)' }}>— {c.origen}</small></div>)
                : 'Traído de la biblioteca o puesto a mano: no tiene cosas a mejorar detrás.'}
              {puede && grandes.some(g => g.id === o.id) && <button type="button" className="cam-link" style={{ padding: '4px 0 0' }}
                onClick={e => { e.stopPropagation(); abrirGrupo({ id: o.id, nombre: o.nombre }, true) }}>Añadir o quitar ítems</button>}
            </div>}
          </div> })}
        {!objetivos.some(o => !o.logrado) && <div className="cam-vacio">Aún no tiene objetivos.</div>}
        {puede && (trayendo ? <div className="cam-apunta">
            <input className="input" autoFocus value={trayendo.q} placeholder="Filtrar…" onChange={e => setTrayendo({ q: e.target.value })}/>
            {(() => {
              const n = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
              const lista = grandes.filter(g => !objetivos.some(o => o.id === g.id) && n(g.nombre).includes(n(trayendo.q.trim())))
              return <>{lista.map(g => <button key={g.id} type="button" className="cam-btn" onClick={() => abrirGrupo(g, false)}>{g.nombre}</button>)}
                {!lista.length && <div className="cam-vacio">No hay ninguno con ese nombre.</div>}</>
            })()}
            <button type="button" className="btn btn-t btn-sm" onClick={() => setTrayendo(null)}>Cancelar</button>
          </div>
          : <button type="button" className="cam-link" style={{ padding: '2px 0 6px' }} onClick={() => setTrayendo({ q: '' })}>+ Traer un objetivo de la biblioteca</button>)}
        {puede && <div className="cam-acc">
          {(() => {
            // Si todo lo marcado coincide con el mismo objetivo de la biblioteca, se propone ese nombre.
            const comun = marcadas.length ? sugs.find(sg => marcadas.every(m => sg.ids.includes(m.id)))?.objetivo : undefined
            return <button type="button" className="cam-btn p" disabled={!marcadas.length} onClick={() => nuevoForm(comun?.nombre || '', comun?.id || null)}>
              Crear un objetivo con las marcadas<small>{comun ? `Se propone «${comun.nombre}» (de la biblioteca); puedes cambiar el nombre` : 'Le pones el nombre que quieras'}</small></button>
          })()}
          {objetivos.some(o => !o.logrado) && <button type="button" className="cam-btn" disabled={!marcadas.length}
            onClick={() => setForm({ modo: 'anadir', nombre: '', via: 'test', base: null, destino: objetivos.find(o => !o.logrado)!.id })}>Añadir las marcadas a un objetivo que tiene</button>}
          <button type="button" className="cam-btn" disabled={!marcadas.length}
            onClick={async () => { await cambiarEstado(marcadas.map(p => p.id), 'descartada'); setSel(new Set()); cargar() }}>No hace falta trabajarlas (descartar)<small>Se pueden recuperar luego</small></button>
          {marcadas.length > 0 && <button type="button" className="cam-link" style={{ padding: 0, textAlign: 'left' }} onClick={() => setSel(new Set())}>Desmarcar todas</button>}
        </div>}
      </div>
      </div>}

      {form && createPortal(
        <div className="modal-bg" style={{ zIndex: 150 }} onClick={e => { if (e.target === e.currentTarget) setForm(null) }}>
          <div className="cam-modal">
            {form.modo === 'nuevo' ? <>
              <h2>Nuevo objetivo</h2>
              <p className="cam-nota">Con {marcadas.length} cosa{marcadas.length === 1 ? '' : 's'} a mejorar. Cuando sus tests salgan bien, se dan por resueltas solas.</p>
              <label>Nombre</label>
              <input className="input" autoFocus value={form.nombre} placeholder="Ej.: Mejorar la sentadilla" onChange={e => setForm({ ...form, nombre: e.target.value })}/>
              {consejoVerbo(form.nombre) && <p className="cam-nota" style={{ color: '#b7791f' }}>{consejoVerbo(form.nombre)}</p>}
              {form.base && <p className="cam-nota">Es «{sugs.find(s => s.objetivo.id === form.base)?.objetivo.nombre}» de la biblioteca. Puedes cambiarle el nombre solo para este cliente.
                <button type="button" className="cam-link" onClick={() => setForm({ ...form, base: null })}>Hacer uno nuevo</button></p>}
              {!form.base && <p className="cam-nota">Se guarda también en la biblioteca, para proponerlo la próxima vez.</p>}
              {viaSola(marcadas) ? <p className="cam-nota">Sale de: <b>{VIAS.find(v => v.valor === viaSola(marcadas))?.nombre}</b></p> : <>
              <label>De dónde sale <span style={{ fontWeight: 400 }}>(lo marcado viene de tests y del taller)</span></label>
              <div className="cam-org">{VIAS.map(v => (
                <button key={v.valor} type="button" className={form.via === v.valor ? 'on' : ''} onClick={() => setForm({ ...form, via: v.valor })}
                  style={form.via === v.valor ? { borderColor: v.color, background: v.fondo } : undefined}>
                  <span className="cam-moneda" style={{ background: `radial-gradient(circle at 35% 30%, ${v.claro}, ${v.oscuro})` }}/>{v.nombre}</button>
              ))}</div></>}
            </> : <>
              <h2>Añadir a un objetivo que tiene</h2>
              <p className="cam-nota">Las {marcadas.length} marcadas pasan a ser parte de ese objetivo.</p>
              {objetivos.filter(o => !o.logrado).map(o => (
                <button key={o.id} type="button" className={`cam-p ${form.destino === o.id ? 'on' : ''}`} onClick={() => setForm({ ...form, destino: o.id })}><i>{form.destino === o.id ? '✓' : ''}</i><b>{o.nombre}</b></button>
              ))}
            </>}
            <label>Lo que junta</label>
            <div className="cam-lista">{marcadas.map(p => <div key={p.id}>· {p.texto}{p.lado && p.lado !== 'bilateral' ? ` (${p.lado})` : ''} <small>— {p.origen}</small></div>)}</div>
            <div className="cam-pie">
              <button type="button" className="btn btn-s" onClick={() => setForm(null)}>Cancelar</button>
              <button type="button" className="btn btn-p" disabled={guardando || (form.modo === 'nuevo' ? !form.nombre.trim() : !form.destino)} onClick={guardar}>
                {guardando ? 'Guardando…' : form.modo === 'nuevo' ? 'Crear objetivo' : 'Añadir'}</button>
            </div>
          </div>
        </div>, document.body)}

      {eligiendo && createPortal(
        <div className="modal-bg" style={{ zIndex: 150 }} onClick={e => { if (e.target === e.currentTarget) setEligiendo(null) }}>
          <div className="cam-modal">
            <h2>{eligiendo.grupo.nombre}</h2>
            <p className="cam-nota">Marca lo que tiene que mejorar. {eligiendo.items.some(i => i.props.length) ? 'Van marcados los que ya han salido en sus tests o se apuntaron.' : 'Aún no ha salido nada de esto en sus tests.'}</p>
            <label>Sus ítems · {eligiendo.sel.size} de {eligiendo.items.length}</label>
            {eligiendo.items.map(it => { const on = eligiendo.sel.has(it.id)
              return <button key={it.id} type="button" className={`cam-p ${on ? 'on' : ''}`} aria-pressed={on}
                onClick={() => setEligiendo(el => { if (!el) return el; const sel = new Set(el.sel); sel.has(it.id) ? sel.delete(it.id) : sel.add(it.id); return { ...el, sel } })}>
                <i>{on ? '✓' : ''}</i>
                <span style={{ display: 'grid', gap: 2 }}><b>{it.nombre}</b>
                  {it.props.length > 0 && <small style={{ fontSize: 11.5, color: 'var(--gd)' }}>Ha salido: {it.props.map(p => `${p.origen || 'Test'}${p.lado && p.lado !== 'bilateral' ? ' (' + p.lado + ')' : ''}`).filter((x, i, a) => a.indexOf(x) === i).join(' · ')}</small>}</span>
              </button> })}
            {!eligiendo.items.length && <div className="cam-vacio">Este objetivo aún no tiene ítems.</div>}
            {!eligiendo.cambiar && <><label>De dónde sale</label>
              <div className="cam-org2">{VIAS.map(v => <button key={v.valor} type="button" className={eligiendo.via === v.valor ? 'on' : ''} onClick={() => setEligiendo({ ...eligiendo, via: v.valor })}>{v.nombre}</button>)}</div></>}
            <div className="cam-pie">
              <button type="button" className="btn btn-s" onClick={() => setEligiendo(null)}>Cancelar</button>
              <button type="button" className="btn btn-p" disabled={guardando || (!eligiendo.cambiar && !eligiendo.sel.size)} onClick={guardarGrupo}>
                {guardando ? 'Guardando…' : eligiendo.cambiar ? 'Guardar' : 'Traer objetivo'}</button>
            </div>
          </div>
        </div>, document.body)}
    </section>
  )
}

const CSS = `
  .cam { border:1px solid var(--bd); border-radius:16px; padding:14px 16px; background:#fff; margin:0 0 16px }
  .cam-cab { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 10px; width:100%; background:none; border:0; padding:0; text-align:left; font-family:inherit; cursor:pointer }
  .cam-cab h3 { margin:0; font-size:15px; font-weight:600; color:var(--n) }
  .cam-cab h3 small { font-size:12px; font-weight:600; color:#fff; background:var(--g); border-radius:99px; padding:1px 8px; margin-left:4px }
  .cam-cab i { font-style:normal; margin-left:auto; color:var(--gr); transition:transform .15s }
  .cam-cab span { font-size:12.5px; color:var(--gr) }
  .cam-sug { background:var(--ambl); border:1px solid #E7D29A; border-radius:12px; padding:9px 12px; font-size:13px; color:#6B5214; margin-bottom:8px; display:flex; flex-wrap:wrap; align-items:center; gap:8px }
  .cam-sug b { color:#4E3C0E }
  .cam-gr { font-size:12.5px; font-weight:600; color:var(--gd); margin:10px 0 5px; display:flex; gap:8px }
  .cam-gr small { font-weight:400; color:var(--grl) }
  .cam-p { display:flex; align-items:center; gap:9px; width:100%; text-align:left; font-family:inherit; padding:8px 10px; border-radius:11px; border:1.5px solid var(--bd); background:#fff; margin-bottom:5px; cursor:pointer; color:var(--n) }
  .cam-p:disabled { cursor:default }
  .cam-p.on { border-color:var(--gd); background:var(--gl) }
  .cam-p i { font-style:normal; flex-shrink:0; width:20px; height:20px; border-radius:6px; border:2px solid var(--bd); display:flex; align-items:center; justify-content:center; color:#fff; font-size:12px }
  .cam-p.on i { background:var(--gd); border-color:var(--gd) }
  .cam-p b { font-weight:500; font-size:13.5px }
  .cam-lado { font-size:11px; padding:1px 7px; border-radius:99px; background:var(--bl); color:var(--gr) }
  .cam-vacio { font-size:13px; color:var(--grl); padding:6px 0 }
  .cam-cols { display:grid; grid-template-columns:1.25fr 1fr; gap:14px; margin-top:10px }
  .cam-col { border:1px solid var(--bd); border-radius:14px; padding:10px 12px; min-width:0 }
  .cam-h { display:flex; justify-content:space-between; font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--grl); font-weight:600; margin-bottom:4px }
  .cam-enc { margin-left:auto; font-size:11px; color:#8A6410; background:#FBF3DC; border-radius:99px; padding:1px 8px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:45% }
  .cam-obj { border:1.5px solid var(--g); border-radius:12px; padding:8px 11px; margin-bottom:7px; font-size:13.5px }
  .cam-obj b { font-weight:600 }
  .cam-acc { display:grid; gap:8px; margin-top:10px }
  .cam-apunta { display:grid; gap:6px; margin-top:8px; padding:10px; border-radius:12px; background:var(--bl) }
  .cam-org2 { display:flex; gap:6px; flex-wrap:wrap }
  .cam-org2 button { font-family:inherit; font-size:12px; padding:5px 10px; border-radius:99px; border:1.5px solid var(--bd); background:#fff; cursor:pointer }
  .cam-org2 button.on { border-color:var(--g); background:var(--gl); color:var(--gd) }
  .cam-btn { font-family:inherit; font-size:13px; text-align:left; padding:9px 12px; border-radius:11px; border:1.5px solid var(--bd); background:#fff; color:var(--n); cursor:pointer }
  .cam-btn.p { background:var(--g); border-color:var(--g); color:#fff }
  .cam-btn small { display:block; font-size:11.5px; opacity:.85; margin-top:2px }
  .cam-btn:disabled { opacity:.45; cursor:default }
  @media (max-width: 800px) { .cam-cols { grid-template-columns:1fr } }
  .cam-barra { position:sticky; bottom:12px; z-index:5; margin-top:10px; background:var(--n); color:#fff; border-radius:14px; padding:9px 12px; display:flex; gap:8px; align-items:center; flex-wrap:wrap }
  .cam-barra span { flex:1; font-size:13px; min-width:110px }
  .cam-barra .btn-t { color:#fff; border-color:rgba(255,255,255,.4) }
  .cam-desc { margin-top:10px; font-size:13px }
  .cam-desc > button { font-family:inherit; font-size:12.5px; color:var(--gr); background:none; border:0; padding:2px 0; cursor:pointer }
  .cam-desc > div { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:5px 0; border-top:1px solid var(--bl); color:var(--gr) }
  .cam-modal { width:min(500px, 94vw); max-height:90vh; overflow:auto; background:#fff; border-radius:20px; padding:20px 22px; box-shadow:0 18px 44px rgba(38,40,37,.25) }
  .cam-modal h2 { margin:0 0 4px; font-size:18px; font-weight:600 }
  .cam-modal label { display:block; font-size:12.5px; font-weight:600; color:var(--gr); margin:14px 0 5px }
  .cam-modal .input { width:100% }
  .cam-nota { font-size:12.5px; color:var(--gr); margin:6px 0 0; line-height:1.45 }
  .cam-link { font-family:inherit; font-size:12.5px; background:none; border:0; color:var(--gd); text-decoration:underline; cursor:pointer; padding:0 0 0 6px }
  .cam-org { display:grid; grid-template-columns:repeat(3,1fr); gap:6px }
  .cam-org button { font-family:inherit; font-size:12.5px; padding:9px 6px; border-radius:12px; border:1.5px solid var(--bd); background:#fff; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:5px; color:var(--n) }
  .cam-moneda { width:22px; height:22px; border-radius:99px; box-shadow:inset 0 -3px 5px rgba(0,0,0,.18) }
  .cam-lista { font-size:13px; background:var(--bl); border-radius:12px; padding:8px 12px }
  .cam-lista div { padding:2px 0 } .cam-lista small { color:var(--grl) }
  .cam-pie { display:flex; justify-content:flex-end; gap:8px; margin-top:18px }
`
