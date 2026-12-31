'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { CLAVE_AJUSTE, leerConfigTrabajo, type ConfigTrabajo } from '@/lib/trabajo'
import { OrdenMontaje } from '@/app/ajustes/components/EntrenadorTab'
import { useConfigTrabajo } from '@/components/TrabajoEjercicio'
import { clonar, mesaVacia, LETRA, type Mesa } from '@/lib/planCalor'
import { leerMoldes, guardarMoldes, moldeMetodo, mesaDeMolde, moldeDeMesa, resumenMolde, type Moldes } from '@/lib/moldes'
import { Estructura, Mezcla, CSS_PIEZAS, VeloCaja, VeloZonas, Paso, etiquetasZona } from '../[id]/calor/PiezasSesion'
import { CSS_MESA } from '../[id]/calor/cssMesa'

// MOLDES DE ENTRENAMIENTO, EN EL TALLER (Manu, 31 dic). Antes esta página era solo «Ajustes de
// las sesiones» (orden y montaje + aviso de sesiones largas): ahora el orden y montaje va
// dentro del molde base, que es el del centro. Ver lib/moldes y el documento «El método SIE».
type Tab = 'zonas' | 'estructura' | 'ejecucion' | 'sesiones' | 'montaje'

export default function MoldesTaller() {
  const router = useRouter()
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
    <div style={{ maxWidth: 980, margin: '0 auto', padding: '16px 16px 60px' }}>
      <style>{CSS_MESA + CSS_PIEZAS}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <button className="btn btn-t btn-sm" onClick={() => router.push('/torno')}>‹ Taller</button>
        <span style={{ fontSize: 17, fontWeight: 700 }}>Moldes de entrenamiento</span>
        <span style={{ flex: 1 }}/>
        <span style={{ fontSize: 12, color: 'var(--gr)' }}>{msg}</span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', margin: '0 0 12px', lineHeight: 1.5 }}>
        Con lo que arranca la mesa de cada cliente: qué entrena, partes y tiempo, ejecución y lado, y cuántas sesiones. Son del centro: todo el equipo usa los mismos. Luego, en cada persona, se cambia solo lo suyo.
      </div>

      {!moldes ? <div style={{ color: 'var(--gr)' }}>Cargando…</div> : <>
        <div className="card">
          <div className="card-title"><span className="ct-l">Molde del centro</span></div>
          {fila('Molde del centro', resumenMolde(base) + (moldes.base ? '' : ' · valores del método'), <>
            <button className="et-b" title="Cambiar el molde del centro" onClick={() => abrir('base')}><Ic name="editar" size={13}/></button>
            <button className="btn btn-t btn-sm" title="Volver a los valores del método SIE" disabled={!moldes.base}
              onClick={() => { if (confirm('¿Volver el molde del centro a los valores del método? Se pierden los cambios que le hayas hecho.')) guardar({ ...moldes, base: null }, '✓ Restablecido') }}>Restablecer</button>
          </>)}
        </div>

        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-title"><span className="ct-l">Moldes guardados</span>
            <button className="btn btn-p btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setNuevo('')}>+ Añadir</button></div>
          {moldes.lista.length ? moldes.lista.map(x => <div key={x.id}>{fila(x.nombre, resumenMolde(x.datos), <>
            <button className="et-b" title="Cambiar este molde" onClick={() => abrir(x.id)}><Ic name="editar" size={13}/></button>
            <button className="et-b et-b-r" title="Borrar este molde"
              onClick={() => { if (confirm(`¿Borrar el molde «${x.nombre}»?`)) guardar({ ...moldes, lista: moldes.lista.filter(y => y.id !== x.id) }, '✓ Borrado') }}><Ic name="papelera" size={12}/></button>
          </>)}</div>)
            : <div style={{ fontSize: 12, color: 'var(--grl)', padding: '6px 0' }}>Aún no hay ninguno. Por ejemplo: recuperación, fuerza…</div>}
        </div>
      </>}

      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-title"><span className="ct-l">Sesiones muy largas</span></div>
        <div className="field">
          <label>Avisar cuando una sesión lleve activa (días)</label>
          <input className="input" type="number" min={7} value={aviso} onChange={e => setAviso(e.target.value)} onBlur={guardarAviso} style={{ maxWidth: 140 }}/>
          <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 3, lineHeight: 1.45 }}>En la ficha, en Entreno, la sesión sale con «⏱ N días» para que te acuerdes de cambiarla. Solo avisa: finalizarla lo decides tú.</div>
        </div>
      </div>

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
