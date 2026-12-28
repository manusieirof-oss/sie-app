'use client'
import { Fragment, useEffect, useState } from 'react'
import { CabezaGrupo, Tabla } from './Piezas'
import { indicePlanes, precioFinalPlan, type Plan } from '@/lib/bonos'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { cargarBonosTipos, BonoTipo } from '@/lib/bonos'
import { MODALIDADES, textoModalidad } from '@/lib/bonoSesiones'
import { cargarCategorias, CLAVE_CATEGORIAS, CATEGORIAS_POR_DEFECTO } from '@/lib/servicios'

// ---------------------------------------------------------------------------
// TODO LO QUE VENDES, EN UN SITIO
//
// Antes esto eran "Tipos de bono" aquí y "Tarifas" en otra pestaña, con los
// precios de las tarifas metidos dentro de un JSON. O sea: Finanzas controlaba
// la mitad de los precios y la otra mitad se editaba aquí sin que se enterara.
//
// EL PRECIO NO SE TOCA EN ESTA PANTALLA. Se ve, para no tener que ir a mirarlo,
// pero se edita en Finanzas -> Planes. Aquí defines QUÉ vendes; allí, a cuánto.
// Es lo único que impide volver a tener dos sitios donde cambiar un precio.
// ---------------------------------------------------------------------------

function slugify(nombre: string) {
  return nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

/**
 * Cuota mensual, bono de sesiones o venta suelta. Es la decisión que más cambia
 * el comportamiento —si se asigna, si se renueva, si se gasta, si caduca—, así
 * que va arriba y con su explicación debajo, no escondida en un desplegable.
 */
function SelectorModalidad({ valor, onChange }: { valor: string, onChange: (m: string) => void }) {
  const activa = MODALIDADES.find(m => m.id === valor) || MODALIDADES[0]
  return (
    <div className="field">
      <label>Modalidad</label>
      <div style={{ display: 'flex', gap: 6 }}>
        {MODALIDADES.map(m => {
          const on = m.id === valor
          return (
            <button key={m.id} type="button" onClick={() => onChange(m.id)}
              style={{ flex: 1, padding: '7px 6px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontSize: 10,
                       border: `1.5px solid ${on ? 'var(--g)' : 'var(--bd)'}`,
                       background: on ? 'var(--g)' : 'var(--w)', color: on ? '#fff' : 'var(--gr)' }}>
              {m.nombre}
            </button>
          )
        })}
      </div>
      <div style={{ fontSize: 9, color: 'var(--grl)', marginTop: 4, lineHeight: 1.5 }}>{activa.ayuda}</div>
    </div>
  )
}

const VACIO = { nombre: '', dias_semana: '2', descripcion: '', modalidad: 'mensual',
                sesiones: '8', caduca_meses: '3', categoria: '', individual: false }

export default function ServiciosTab() {
  const [bonos, setBonos] = useState<BonoTipo[]>([])
  const [categorias, setCategorias] = useState<string[]>(CATEGORIAS_POR_DEFECTO)
  const [loading, setLoading] = useState(true)
  const [modalBono, setModalBono] = useState(false)
  const [nuevoBono, setNuevoBono] = useState({ ...VACIO })
  const [editando, setEditando] = useState<string | null>(null)
  const [formEdit, setFormEdit] = useState({ ...VACIO })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [editaCats, setEditaCats] = useState(false)
  const [nuevaCat, setNuevaCat] = useState('')
  const [planes, setPlanes] = useState<Record<string, Plan>>({})
  /* EL PRECIO SE CAMBIA EN FINANZAS (Manu, 28 dic): por seguridad. Desde aquí, quien tiene
     Finanzas puede ir directo a Planes; quien no, solo lo ve. */
  const [veoFinanzas, setVeoFinanzas] = useState(false)
  useEffect(() => { (async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: pf } = await supabase.from('perfiles').select('rol,permisos').eq('user_id', user.id).maybeSingle()
    const p: any = pf || {}
    setVeoFinanzas((p.rol === 'admin' && p.permisos?.sin_finanzas !== true) || (p.rol !== 'admin' && p.permisos?.finanzas === true))
  })() }, [])

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setLoading(true)
    const [bs, cs, { data: pl }] = await Promise.all([cargarBonosTipos(false, true), cargarCategorias(), supabase.from('planes').select('*')])
    setBonos(bs)
    setPlanes(indicePlanes((pl || []) as Plan[]))
    setCategorias(cs.categorias)
    setLoading(false)
  }

  async function guardarCategorias(lista: string[]) {
    setCategorias(lista)
    const { error: err } = await supabase.from('ajustes')
      .upsert({ clave: CLAVE_CATEGORIAS, valor: JSON.stringify(lista) }, { onConflict: 'clave' })
    if (err) setError('No se han podido guardar las categorías: ' + err.message)
  }

  /** Cambiar el nombre de un grupo: la lista y los servicios que tiene dentro. */
  async function renombrarGrupo(viejo: string, nuevo: string) {
    const n = nuevo.trim(); if (!n || n === viejo || categorias.includes(n)) return
    await guardarCategorias(categorias.map(c => c === viejo ? n : c))
    const { error: err } = await supabase.from('bonos_tipos').update({ categoria: n }).eq('categoria', viejo)
    if (err) setError('No se ha podido cambiar el grupo de los servicios: ' + err.message)
    setBonos(bs => bs.map((b: any) => b.categoria === viejo ? { ...b, categoria: n } : b))
  }

  /** Los campos que la base espera según la modalidad. Mismo criterio al crear y al editar. */
  function camposDe(f: typeof VACIO) {
    const deSesiones = f.modalidad === 'sesiones'
    const suelto = f.modalidad === 'suelto'
    return {
      nombre: f.nombre.trim(),
      // Un suelto no tiene días: se vende una vez. Va a 1 porque la columna no
      // admite nulo, y no se enseña en ningún sitio.
      dias_semana: suelto ? 1 : (parseInt(f.dias_semana) || 1),
      descripcion: f.descripcion || null,
      modalidad: f.modalidad,
      categoria: f.categoria || categorias[0] || 'Presencial',
      // `sesiones` tiene que ir a null fuera de los bonos de sesiones: hay un
      // check en la base que lo impide, porque sería mentira.
      sesiones: deSesiones ? (parseInt(f.sesiones) || null) : null,
      caduca_meses: deSesiones ? (parseInt(f.caduca_meses) || null) : null,
      // Individual: lo gastan solo las citas de tipo «Individual» (lib/bonoSesiones).
      individual: deSesiones ? !!f.individual : false,
    }
  }

  function valida(f: typeof VACIO): string {
    if (f.modalidad === 'sesiones' && !(parseInt(f.sesiones) > 0))
      return 'Un bono de sesiones necesita cuántas sesiones trae'
    return ''
  }

  async function crear() {
    setError('')
    if (!nuevoBono.nombre.trim()) return
    const id = slugify(nuevoBono.nombre)
    if (!id || bonos.some(b => b.id === id)) { setError('Ya existe un servicio con ese nombre'); return }
    const fallo = valida(nuevoBono)
    if (fallo) { setError(fallo); return }
    setGuardando(true)
    const orden = bonos.length ? Math.max(...bonos.map(b => b.orden)) + 1 : 1
    const { error: err } = await supabase.from('bonos_tipos')
      .insert({ id, orden, activo: true, ...camposDe(nuevoBono) })
    if (err) { setError('Error al guardar: ' + err.message); setGuardando(false); return }
    setNuevoBono({ ...VACIO })
    setModalBono(false)
    setGuardando(false)
    cargar()
  }

  function iniciarEdicion(b: any) {
    setError('')
    setEditando(b.id)
    setFormEdit({
      nombre: b.nombre, dias_semana: String(b.dias_semana ?? 1), descripcion: b.descripcion || '',
      modalidad: b.modalidad || 'mensual', sesiones: String(b.sesiones ?? 8),
      caduca_meses: String(b.caduca_meses ?? 3), categoria: b.categoria || '',
      individual: b.individual != null ? !!b.individual : /individual/i.test(`${b.nombre} ${b.id}`),
    })
  }

  async function guardarEdicion(id: string) {
    setError('')
    const fallo = valida(formEdit)
    if (fallo) { setError(fallo); return }
    setGuardando(true)
    const { error: err } = await supabase.from('bonos_tipos').update(camposDe(formEdit)).eq('id', id)
    if (err) { setError('No se ha podido guardar: ' + err.message); setGuardando(false); return }
    setEditando(null)
    setGuardando(false)
    cargar()
  }

  async function toggleActivo(b: BonoTipo) {
    const { error } = await supabase.from('bonos_tipos').update({ activo: !b.activo }).eq('id', b.id)
    if (error) alert('No se ha podido cambiar: ' + error.message)
    cargar()
  }

  if (loading) return <div style={{ fontSize: 11, color: 'var(--grl)', padding: 20 }}>Cargando servicios...</div>

  // Primero las categorías definidas y en su orden; después las que aparezcan en
  // datos viejos y ya no estén en la lista, para que nada se quede sin pintar.
  const extras = Array.from(new Set(bonos.map((b: any) => b.categoria || 'Sin categoría')))
    .filter(c => !categorias.includes(c))
  const grupos = [...categorias, ...extras]
    .map(cat => ({ cat, items: bonos.filter((b: any) => (b.categoria || 'Sin categoría') === cat) }))
    .filter(g => g.items.length > 0 || categorias.includes(g.cat))

  return (
    <div>
      <div className="card">
        <div className="card-title" style={{ justifyContent: 'space-between' }}>
          <span className="ct-l"><Ic name="etiqueta"/> Servicios</span>
          <button className="btn btn-t btn-sm" onClick={() => { const n = prompt('Nombre del grupo nuevo (ej. Online, Empresas…)'); const v = (n || '').trim(); if (v && !categorias.includes(v)) guardarCategorias([...categorias, v]) }}>+ Nuevo grupo</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
          Lo que vendéis, por grupos. Se usa al asignar un plan o un bono (ficha, alta, valoración), para generar las cuotas y los cobros, y en las facturas.
          El <b>precio</b> se ve aquí, pero por seguridad se cambia en Finanzas › Planes (solo quien tiene Finanzas).
        </div>
        {grupos.map(({ cat, items }) => (
          <div key={cat} style={{ marginBottom: 16 }}>
            <CabezaGrupo t={cat} ayuda={`${items.length} servicio${items.length === 1 ? '' : 's'}`}
              onT={categorias.includes(cat) ? (v => renombrarGrupo(cat, v)) : undefined}
              onQuitar={!items.length ? () => guardarCategorias(categorias.filter(x => x !== cat)) : undefined}/>
            <Tabla cols={COLS_SERV} cabeceras={['Servicio y descripción (sale en la factura)', 'Qué es', 'Precio (con IVA)', '']} ancho={780}>
            {items.map((b: any) => {
              if (editando === b.id) {
                return (
                  <div key={b.id} style={{ gridColumn: '1 / -1', padding: 14, borderRadius: 8, background: 'var(--gl)', border: '1px solid var(--gm)', margin: '4px 0', maxWidth: 460 }}>
                    <div className="field"><label>Nombre</label><input className="input" value={formEdit.nombre} onChange={e => setFormEdit(p => ({ ...p, nombre: e.target.value }))} autoFocus /></div>

                    <SelectorModalidad valor={formEdit.modalidad} onChange={m => setFormEdit(p => ({ ...p, modalidad: m }))} />

                    <div className="field">
                      <label>Categoría</label>
                      <select className="input" value={formEdit.categoria} onChange={e => setFormEdit(p => ({ ...p, categoria: e.target.value }))}>
                        {categorias.map(c => <option key={c} value={c}>{c}</option>)}
                        {!categorias.includes(formEdit.categoria) && formEdit.categoria && (
                          <option value={formEdit.categoria}>{formEdit.categoria}</option>
                        )}
                      </select>
                    </div>

                    {formEdit.modalidad === 'sesiones' && (
                      <div className="g2">
                        <div className="field"><label>Sesiones</label><input className="input" type="number" value={formEdit.sesiones} onChange={e => setFormEdit(p => ({ ...p, sesiones: e.target.value }))} /></div>
                        <div className="field"><label>Caduca a los (meses)</label><input className="input" type="number" value={formEdit.caduca_meses} onChange={e => setFormEdit(p => ({ ...p, caduca_meses: e.target.value }))} placeholder="vacío = no caduca" /></div>
                      </div>
                    )}
                    {formEdit.modalidad === 'sesiones' && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, margin: '2px 0 8px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={!!formEdit.individual} onChange={e => setFormEdit(p => ({ ...p, individual: e.target.checked }))}/>
                      Bono individual: lo gastan solo las citas de tipo «Individual» (las clases en grupo, no)
                    </label>)}
                    {formEdit.modalidad === 'mensual' && (
                      <div className="field"><label>Días/semana</label><input className="input" type="number" value={formEdit.dias_semana} onChange={e => setFormEdit(p => ({ ...p, dias_semana: e.target.value }))} /></div>
                    )}

                    <div className="field"><label>Descripción</label><input className="input" value={formEdit.descripcion} onChange={e => setFormEdit(p => ({ ...p, descripcion: e.target.value }))} /></div>

                    {(b.modalidad || 'mensual') !== formEdit.modalidad && (
                      <div style={{ fontSize: 9.5, color: 'var(--amb)', marginTop: 4, display: 'flex', gap: 4, alignItems: 'flex-start', lineHeight: 1.5 }}>
                        <Ic name="alerta" size={11}/> Cambias la modalidad. Lo ya vendido de este tipo no se toca; solo cambia lo que se asigne a partir de ahora.
                      </div>
                    )}

                    {error && <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 6 }}>{error}</div>}
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginTop: 8 }}>
                      <button className="btn btn-d btn-sm" onClick={() => setEditando(null)}>Cancelar</button>
                      <button className="btn btn-p btn-sm" onClick={() => guardarEdicion(b.id)} disabled={guardando}>{guardando ? '…' : <><Ic name="guardar" size={12}/> Guardar</>}</button>
                    </div>
                  </div>
                )
              }
              const plan = planes[b.id]
              return (<Fragment key={b.id}>
                <span style={{ alignSelf: 'stretch', background: b.activo ? 'var(--g)' : 'var(--bm)', borderRadius: 3 }}/>
                <div style={{ minWidth: 0, padding: '10px 0', opacity: b.activo ? 1 : .55 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, padding: '0 6px', cursor: 'pointer' }} onClick={() => iniciarEdicion(b)}>{b.nombre}{!b.activo && ' (inactivo)'}</div>
                  {/* LA DESCRIPCIÓN, A LA VISTA Y EDITABLE AQUÍ: es la que sale en la factura detrás del nombre. */}
                  <DescServicio valor={b.descripcion || ''} onGuardar={async v => {
                    const { error: err } = await supabase.from('bonos_tipos').update({ descripcion: v || null }).eq('id', b.id)
                    if (err) setError('No se ha podido guardar la descripción: ' + err.message)
                    else setBonos(bs => bs.map((x: any) => x.id === b.id ? { ...x, descripcion: v || null } : x))
                  }}/>
                </div>
                <span style={{ fontSize: 12.5, color: 'var(--n)', opacity: b.activo ? 1 : .55 }}>{textoModalidad(b)}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: b.activo ? 1 : .55 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: plan ? 'var(--n)' : 'var(--amb)' }}>
                    {plan ? precioFinalPlan(plan).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €' : 'sin precio'}</span>
                  {veoFinanzas && <button type="button" title="El precio se cambia en Finanzas › Planes" style={{ border: 0, background: 'none', cursor: 'pointer', color: 'var(--gd)', fontSize: 11.5, padding: 0, fontFamily: 'inherit' }}
                    onClick={() => { if (confirm('El precio se cambia en Finanzas › Planes. ¿Ir allí?')) window.location.href = '/finanzas?tab=planes' }}>cambiar</button>}
                </span>
                <button onClick={() => iniciarEdicion(b)} title="Editar" style={{ color: 'var(--grl)', background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex' }}><Ic name="editar" size={13}/></button>
                <button onClick={() => toggleActivo(b)} title={b.activo ? 'Desactivar (no se borra)' : 'Volver a activar'} style={{ color: b.activo ? 'var(--red)' : 'var(--g)', background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex' }}>{b.activo ? <Ic name="papelera" size={13}/> : '↺'}</button>
              </Fragment>)
            })}
            </Tabla>
            <button className="btn btn-t btn-sm" style={{ marginTop: 6 }} onClick={() => { setNuevoBono({ ...VACIO, categoria: cat }); setModalBono(true) }}>+ Añadir en {cat.toLowerCase()}</button>
          </div>
        ))}
        {bonos.length === 0 && <div style={{ fontSize: 11, color: 'var(--grl)', padding: 10 }}>Sin servicios</div>}
      </div>

      {modalBono && (
        <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) setModalBono(false) }}>
          <div className="modal">
            <div className="modal-title">Nuevo servicio<button className="modal-close" onClick={() => setModalBono(false)}>✕</button></div>
            <div className="field"><label>Nombre *</label><input className="input" value={nuevoBono.nombre} onChange={e => setNuevoBono(p => ({ ...p, nombre: e.target.value }))} autoFocus placeholder="ej. Premium" /></div>

            <SelectorModalidad valor={nuevoBono.modalidad} onChange={m => setNuevoBono(p => ({ ...p, modalidad: m }))} />

            <div className="field">
              <label>Categoría</label>
              <select className="input" value={nuevoBono.categoria} onChange={e => setNuevoBono(p => ({ ...p, categoria: e.target.value }))}>
                {categorias.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {nuevoBono.modalidad === 'sesiones' && (
              <div className="g2">
                <div className="field"><label>Sesiones *</label><input className="input" type="number" value={nuevoBono.sesiones} onChange={e => setNuevoBono(p => ({ ...p, sesiones: e.target.value }))} placeholder="8" /></div>
                <div className="field"><label>Caduca a los (meses)</label><input className="input" type="number" value={nuevoBono.caduca_meses} onChange={e => setNuevoBono(p => ({ ...p, caduca_meses: e.target.value }))} placeholder="vacío = no caduca" /></div>
              </div>
            )}
            {nuevoBono.modalidad === 'sesiones' && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, margin: '2px 0 8px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={!!nuevoBono.individual} onChange={e => setNuevoBono(p => ({ ...p, individual: e.target.checked }))}/>
                      Bono individual: lo gastan solo las citas de tipo «Individual» (las clases en grupo, no)
                    </label>)}
            {nuevoBono.modalidad === 'mensual' && (
              <div className="field"><label>Días por semana</label><input className="input" type="number" value={nuevoBono.dias_semana} onChange={e => setNuevoBono(p => ({ ...p, dias_semana: e.target.value }))} /></div>
            )}

            <div className="field"><label>Descripción</label><input className="input" value={nuevoBono.descripcion} onChange={e => setNuevoBono(p => ({ ...p, descripcion: e.target.value }))} placeholder={nuevoBono.modalidad === 'sesiones' ? 'ej. Individual · 8 sesiones' : 'ej. 3 días/semana + 1 individual'} /></div>
            {error && <div style={{ fontSize: 10, color: 'var(--red)', marginBottom: 6 }}>{error}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn btn-d btn-sm" onClick={() => setModalBono(false)}>Cancelar</button>
              <div style={{ flex: 1 }} />
              <button className="btn btn-p" onClick={crear} disabled={guardando}>{guardando ? '…' : <><Ic name="guardar" size={13}/> Añadir servicio</>}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const COLS_SERV = '6px minmax(240px,380px) 200px 140px 28px 28px'

/** La descripción de un servicio, editable en su sitio: se guarda al salir del campo. */
function DescServicio({ valor, onGuardar }: { valor: string, onGuardar: (v: string) => void }) {
  const [ed, setEd] = useState(false)
  const [v, setV] = useState(valor)
  useEffect(() => { setV(valor) }, [valor])
  if (ed) return <input className="input" autoFocus style={{ fontSize: 12.5, padding: '4px 6px', margin: '3px 0 0 4px', width: 'calc(100% - 8px)' }} value={v}
    placeholder="ej. 2 días por semana, en grupo reducido" onChange={e => setV(e.target.value)}
    onBlur={() => { setEd(false); if (v.trim() !== valor.trim()) onGuardar(v.trim()) }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}/>
  return <button type="button" onClick={() => setEd(true)} title="Toca para escribirla"
    style={{ display: 'block', textAlign: 'left', border: 0, background: 'none', padding: '3px 6px 0', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, color: valor ? 'var(--gr)' : 'var(--gd)', lineHeight: 1.4 }}>
    {valor || '+ Añadir descripción'}</button>
}
