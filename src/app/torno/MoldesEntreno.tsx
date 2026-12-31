'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { CLAVE_AJUSTE, leerConfigTrabajo, type ConfigTrabajo } from '@/lib/trabajo'
import { OrdenMontaje } from '@/app/ajustes/components/EntrenadorTab'
import { useConfigTrabajo } from '@/components/TrabajoEjercicio'
import { clonar, mesaVacia, LETRA, type Mesa } from '@/lib/planCalor'
import { leerMoldes, guardarMoldes, moldeMetodo, mesaDeMolde, moldeDeMesa, resumenMolde, type Moldes } from '@/lib/moldes'
import { Estructura, Mezcla, CSS_PIEZAS, VeloCaja, VeloZonas, Paso, etiquetasZona } from './[id]/calor/PiezasSesion'
import { CSS_MESA } from './[id]/calor/cssMesa'

// MOLDES DE ENTRENAMIENTO, EN EL TALLER (Manu, 31 dic): cuarta pestaña del taller, junto a personas, ejercicios y objetivos. Antes esta página era solo «Ajustes de
// las sesiones» (orden y montaje + aviso de sesiones largas): ahora el orden y montaje va
// dentro del molde base, que es el del centro. Ver lib/moldes y el documento «El método SIE».
type Tab = 'zonas' | 'estructura' | 'ejecucion' | 'sesiones' | 'montaje'

/** Embebido en el taller (cuarta pestaña junto al buscador): sin cabecera propia; `busca` filtra los guardados. */
export default function MoldesEntreno({ busca = '' }: { busca?: string }) {
  const cfg = useConfigTrabajo()
  const [cfgM, setCfgM] = useState<ConfigTrabajo | null>(null)
  const [moldes, setMoldes] = useState<Moldes | null>(null)
  const [dur, setDur] = useState(50)
  const [ets, setEts] = useState<any[]>([])
  const [msg, setMsg] = useState('')
  const [aviso, setAviso] = useState('90')
  // Lo que se edita: 'base' o el id de un molde guardado, como una mesa para usar las mismas piezas
  const [edit, setEdit] = useState<{ cual: string, nombre: string, mesa: Mesa } | null>(null)
  const [tab, setTab] = useState<Tab>('zonas')
  const [nuevo, setNuevo] = useState<string | null>(null)

  useEffect(() => {
    leerMoldes().then(setMoldes)
    supabase.from('ajustes').select('clave,valor').in('clave', [CLAVE_AJUSTE, 'sesion_aviso_dias', 'clinica_duracion_clase']).then(({ data }) => {
      const v = Object.fromEntries((data || []).map((r: any) => [r.clave, r.valor]))
      setCfgM(leerConfigTrabajo(v[CLAVE_AJUSTE] ? { [CLAVE_AJUSTE]: v[CLAVE_AJUSTE] } : {}))
      if (v.sesion_aviso_dias) setAviso(v.sesion_aviso_dias)
      if (+v.clinica_duracion_clase > 0) setDur(+v.clinica_duracion_clase)
    })
    supabase.from('etiquetas').select('id,nombre,categoria,padre_id').then(({ data }) => setEts(data || []))
  }, [])

  const base = moldes?.base || moldeMetodo(cfg.orden)

  async function guardar(m: Moldes, ok = '✓ Guardado') {
    setMoldes(m); setMsg('Guardando…')
    const e = await guardarMoldes(m)
    setMsg(e ? 'No se ha podido guardar: ' + e : ok)
  }
  function abrir(cual: string) {
    const d = cual === 'base' ? base : moldes!.lista.find(x => x.id === cual)!.datos
    const nombre = cual === 'base' ? 'Molde del centro' : moldes!.lista.find(x => x.id === cual)!.nombre
    setEdit({ cual, nombre, mesa: mesaDeMolde(d, mesaVacia()) }); setTab('zonas')
  }
  function cerrar() {
    if (!edit || !moldes) { setEdit(null); return }
    const d = moldeDeMesa(edit.mesa)
    const m = clonar(moldes)
    if (edit.cual === 'base') m.base = d
    else m.lista = m.lista.map(x => x.id === edit.cual ? { ...x, nombre: edit.nombre.trim() || x.nombre, datos: d } : x)
    guardar(m); setEdit(null)
  }
  const cambia = (fn: (m: Mesa) => void) => setEdit(e => {
    if (!e) return e
    const m = clonar(e.mesa); fn(m)
    m.nses = Math.max(1, Math.min(6, m.nses)); m.rep = Math.max(1, Math.min(m.rep, m.nses))
    return { ...e, mesa: m }
  })
  const ses = (edit?.mesa as any)?.ses
  const cambiaSes = (fn: (s: any) => void) => cambia(m => { const a: any = m; fn(a.ses) })
  const partes = ses ? (ses.E.todas || Object.values(ses.E)[0] || []) : []

  async function guardarAviso() {
    const n = Math.max(7, parseInt(aviso) || 90); setAviso(String(n)); setMsg('Guardando…')
    const { error } = await supabase.from('ajustes').upsert({ clave: 'sesion_aviso_dias', valor: String(n) }, { onConflict: 'clave' })
    setMsg(error ? 'No se ha podido guardar: ' + error.message : '✓ Guardado')
  }
  async function poner(c: ConfigTrabajo) {
    setCfgM(c); setMsg('Guardando…')
    const { data } = await supabase.from('ajustes').select('valor').eq('clave', CLAVE_AJUSTE).maybeSingle()
    let g: any = {}; try { g = JSON.parse((data as any)?.valor || '{}') || {} } catch {}
    const { error } = await supabase.from('ajustes').upsert({ clave: CLAVE_AJUSTE, valor: JSON.stringify({ ...g, orden: c.orden, estilo: c.estilo }) }, { onConflict: 'clave' })
    setMsg(error ? 'No se ha podido guardar: ' + error.message : '✓ Guardado')
  }

  const fila = (nombre: string, resumen: string, acciones: React.ReactNode) =>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid var(--bl)' }}>
      <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 13.5, fontWeight: 600 }}>{nombre}</div>
        <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 1 }}>{resumen}</div></div>
      {acciones}
    </div>

  return (
    <div>
      <style>{CSS_MESA + CSS_PIEZAS + CSS_MOLDES}</style>
      {msg && <div style={{ fontSize: 12, color: 'var(--gr)', textAlign: 'right', marginBottom: 6 }}>{msg}</div>}
      <div style={{ fontSize: 12, color: 'var(--gr)', margin: '0 0 12px', lineHeight: 1.5 }}>
        Con lo que arranca la mesa de cada cliente: qué entrena, partes y tiempo, ejecución y lado, y cuántas sesiones. Son del centro: todo el equipo usa los mismos. Luego, en cada persona, se cambia solo lo suyo.
      </div>

      {/* LOS MOLDES EN TARJETAS (Manu, 31 dic), como las personas del taller: el del centro y los
          guardados, de 3 o 4 por fila; tocar una la abre; la última, para añadir. */}
      {!moldes ? <div style={{ color: 'var(--gr)' }}>Cargando…</div> :
      <div className="md-rej">
        {(!busca.trim() || 'molde del centro'.includes(busca.trim().toLowerCase())) &&
          <Tarjeta nombre="Molde del centro" d={base} centro cfg={cfg} nota={moldes.base ? '' : 'valores del método'} onAbrir={() => abrir('base')}
            acciones={moldes.base ? <button className="md-link" title="Volver a los valores del método SIE"
              onClick={e => { e.stopPropagation(); if (confirm('¿Volver el molde del centro a los valores del método? Se pierden los cambios que le hayas hecho.')) guardar({ ...moldes, base: null }, '✓ Restablecido') }}>Restablecer</button> : null}/>}
        {moldes.lista.filter(x => !busca.trim() || x.nombre.toLowerCase().includes(busca.trim().toLowerCase())).map(x =>
          <Tarjeta key={x.id} nombre={x.nombre} d={x.datos} cfg={cfg} onAbrir={() => abrir(x.id)}
            acciones={<button className="et-b et-b-r" title="Borrar este molde"
              onClick={e => { e.stopPropagation(); if (confirm(`¿Borrar el molde «${x.nombre}»?`)) guardar({ ...moldes, lista: moldes.lista.filter(y => y.id !== x.id) }, '✓ Borrado') }}><Ic name="papelera" size={12}/></button>}/>)}
        <button type="button" className="md-card md-nuevo" onClick={() => setNuevo('')}><span>＋</span><b>Añadir molde</b><small>Recuperación, fuerza…</small></button>
      </div>}

      {nuevo !== null && moldes && (
        <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) setNuevo(null) }}>
          <div className="modal" style={{ maxWidth: 420, width: '100%' }}>
            <div className="modal-title">Molde nuevo<button className="modal-close" onClick={() => setNuevo(null)}><Ic name="cerrar" size={15}/></button></div>
            <div className="field"><label>Nombre</label>
              <input className="input" autoFocus value={nuevo} placeholder="Recuperación, fuerza…" onChange={e => setNuevo(e.target.value)}/>
              <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 3 }}>Parte del molde del centro; después cambias lo suyo.</div></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-t btn-sm" onClick={() => setNuevo(null)}>Cancelar</button>
              <button className="btn btn-p btn-sm" disabled={!nuevo.trim()} onClick={() => {
                const id = 'm' + Date.now().toString(36)
                const m = { ...moldes, lista: [...moldes.lista, { id, nombre: nuevo.trim(), datos: clonar(base) }] }
                setNuevo(null); guardar(m)
                setEdit({ cual: id, nombre: nuevo.trim(), mesa: mesaDeMolde(base, mesaVacia()) }); setTab('zonas')
              }}>Guardar</button>
            </div>
          </div>
        </div>
      )}

      {edit && <VeloCaja titulo={edit.cual === 'base' ? 'Molde del centro' : 'Molde: ' + (edit.nombre || '')} sub="se guarda al pulsar Listo" onCerrar={cerrar}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
          {edit.cual !== 'base' && <div className="field" style={{ margin: 0, maxWidth: 320 }}><label>Nombre</label>
            <input className="input" value={edit.nombre} onChange={e => setEdit({ ...edit, nombre: e.target.value })}/></div>}
          <div className="mc-seg" style={{ alignSelf: 'flex-start', flexWrap: 'wrap', flexShrink: 0 }}>
            {([['zonas', 'Qué entrena'], ['estructura', 'Partes y tiempo'], ['ejecucion', 'Ejecución y lado'], ['sesiones', 'Cuántas sesiones'], ...(edit.cual === 'base' ? [['montaje', 'Cómo se monta']] : [])] as [Tab, string][]).map(([k, t]) =>
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}
          </div>
          <div key={tab} style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {tab === 'zonas' && <>
              <div className="mc-nota">Sin elegir ninguna zona, trabaja todo el cuerpo.</div>
              <VeloZonas mesa={edit.mesa} etZona={etiquetasZona(ets)} cambia={cambia}/>
            </>}
            {tab === 'estructura' && <Estructura partes={partes} distintas={false} cfg={cfg} minSes={dur}
              onCambia={pp => cambiaSes(x => { Object.keys(x.E).forEach(k => { x.E[k] = clonar(pp) }); x.E.todas = pp })}/>}
            {tab === 'ejecucion' && ses && <Mezcla mix={ses.MIX.A || {}} cfg={cfg} usadas={new Set(partes.flatMap((x: any) => x.i))}
              onCambia={mx => cambiaSes(x => { for (let i = 0; i < Math.max(1, edit.mesa.nses); i++) x.MIX[LETRA[i]] = clonar(mx) })}/>}
            {tab === 'sesiones' && <div className="mc-ctl">
              <div className="mc-f4">Sesiones distintas <Paso v={edit.mesa.nses} min={1} max={6} on={v => cambia(m => { m.nses = v; m.rep = Math.min(m.rep, v) })}/>
                <span>{edit.mesa.nses === 1 ? 'la misma en todas las citas' : `se turnan: ${LETRA.slice(0, edit.mesa.nses).split('').join(', ')}…`}</span></div>
              <div className="mc-f4">Repartir todo el trabajo cada <Paso v={edit.mesa.rep} min={1} max={edit.mesa.nses} on={v => cambia(m => { m.rep = v })}/> sesiones
                <span style={{ color: 'var(--grl)' }}>{edit.mesa.rep === 1 ? '= todo en cada sesión' : ''}</span></div>
            </div>}
            {tab === 'montaje' && (cfgM ? <OrdenMontaje cfg={cfgM} poner={poner}/> : <div className="mc-nota">Cargando…</div>)}
          </div>
        </div>
      </VeloCaja>}
    </div>
  )
}

/** Una tarjeta de molde: nombre, de qué va y la barra de sus partes con el color de cada una. */
function Tarjeta({ nombre, d, centro, cfg, nota, acciones, onAbrir }: { nombre: string, d: any, centro?: boolean, cfg: any, nota?: string, acciones?: React.ReactNode, onAbrir: () => void }) {
  const partes: any[] = d?.ses?.E?.todas || Object.values(d?.ses?.E || {})[0] as any[] || []
  const colI = (id: string) => cfg?.intensidades?.find((i: any) => i.id === id)?.color || '#A9ABA6'
  return <div className={'md-card t-card' + (centro ? ' centro' : '')} onClick={onAbrir} role="button" title="Abrir el molde">
    <div className="md-cab">{centro ? <span className="md-sello">Del centro</span> : <span className="md-sello g">Guardado</span>}<span style={{ flex: 1 }}/>{acciones}</div>
    <div className="md-nom">{nombre}</div>
    <div className="md-barra">{partes.map((p, k) => <i key={k} style={{ width: (p.p || 0) + '%', background: colI(p.i?.[0]) }} title={`${p.n} · ${p.p}%`}/>)}</div>
    <div className="md-pills">
      <span className="pill pill-soft">{d?.z?.length ? `${d.z.length} ${d.z.length === 1 ? 'zona' : 'zonas'}` : 'todo el cuerpo'}</span>
      <span className="pill pill-soft">{partes.length} {partes.length === 1 ? 'parte' : 'partes'}</span>
      <span className="pill pill-soft">{d?.nses || 1} {(d?.nses || 1) === 1 ? 'sesión' : 'sesiones'}</span>
    </div>
    {nota && <div className="md-nota">{nota}</div>}
  </div>
}

const CSS_MOLDES = `
.md-rej{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
.md-card{background:var(--w);border:1px solid var(--bd);border-radius:14px;padding:12px 14px 14px;cursor:pointer;display:flex;flex-direction:column;gap:8px;text-align:left;font-family:inherit;transition:transform .15s,box-shadow .15s,border-color .15s}
.md-card:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(38,40,37,.1);border-color:var(--gm)}
.md-card.centro{border-top:4px solid var(--g);background:linear-gradient(180deg,rgba(90,150,158,.07),var(--w) 60%)}
.md-cab{display:flex;align-items:center;gap:6px;min-height:23px}
.md-sello{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--gd);background:var(--gl);padding:2px 8px;border-radius:99px}.md-sello.g{color:var(--gr);background:var(--bl)}
.md-nom{font-size:16px;font-weight:600;color:var(--n)}
.md-barra{display:flex;height:10px;border-radius:99px;overflow:hidden;background:var(--bl);gap:2px}.md-barra i{display:block;height:100%}
.md-pills{display:flex;gap:5px;flex-wrap:wrap}
.md-nota{font-size:11px;color:var(--grl)}
.md-link{border:none;background:none;font:inherit;font-size:11.5px;color:var(--gd);cursor:pointer;text-decoration:underline;padding:0}
.md-nuevo{border:1.5px dashed var(--gm);background:transparent;align-items:center;justify-content:center;color:var(--gd);min-height:140px}
.md-nuevo span{font-size:26px;line-height:1}.md-nuevo b{font-size:14px}.md-nuevo small{font-size:11px;color:var(--grl)}
`
