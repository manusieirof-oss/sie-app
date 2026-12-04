'use client'
import ReglasFase from './ReglasFase'
import { copiarReglas } from '@/lib/reglasFase'
import { useEffect, useState } from 'react'
import { Ic, ICON_NAMES } from '@/lib/icons'
import SelectorSesiones from './SelectorSesiones'
import ModalEditarSesion from './ModalEditarSesion'
import { modoDeSesion, esPlantilla, duplicarSesion, duplicarPlantilla } from '@/lib/sesiones'
import { supabase } from '@/lib/supabase'
import SelectorObjetivos from './SelectorObjetivos'
import MonedaObjetivo from '@/components/MonedaObjetivo'
import { PROGRESIONES, guardarSistema, guardarFase, borrarFase, tinte,
         fijarObjetivosDeFase, fijarSesionesDeFase } from '@/lib/sistemas'

// ---------------------------------------------------------------------------
// CREAR Y EDITAR UN SISTEMA
//
// La progresión del sistema decide QUÉ SE LE PIDE A CADA FASE, y nada más: días
// si va por calendario, objetivos si va por logros. Todo lo demás —nombre, color,
// sesiones de cada fase— es igual en los tres casos. Por eso no hay tres editores.
// ---------------------------------------------------------------------------

const COLORES = ['#5A969E','#C486A0','#C9A84C','#6E7CA8','#7EA98F','#C08457','#B05A5A','#A0689C']

function Fila({ etiqueta, children }: any) {
  return <div className="field"><label>{etiqueta}</label>{children}</div>
}

export default function ModalSistema({ sistema, objetivos = [], sesiones = [],
  ejercicios = [], etiquetas = [], tests = [], onRecargarBiblio, onCerrar, onGuardado, paraPaciente }: any) {
  const [f, setF] = useState<any>({
    id: sistema?.id, nombre: sistema?.nombre || '', descripcion: sistema?.descripcion || '',
    color: sistema?.color || '#5A969E', icono: sistema?.icono || '',
    progresion: sistema?.progresion || 'tiempo', activo: sistema?.activo !== false,
  })
  const [fases, setFases] = useState<any[]>(
    (sistema?.fases || []).map((x: any) => ({ ...x, objetivos: x.objetivos || [], sesiones: x.sesiones || [] }))
  )
  const [borradas, setBorradas] = useState<string[]>([])
  const [picker, setPicker] = useState(false)
  const [eligiendo, setEligiendo] = useState<number | null>(null)
  const [eligiendoObj, setEligiendoObj] = useState<number | null>(null)
  // La sesion se edita desde aqui mismo: montar la fase y tener que irte a la
  // biblioteca a cambiar una sesion es perder el hilo de lo que estabas montando.
  const [editandoSesion, setEditandoSesion] = useState<any>(null)

  /**
   * Las plantillas las relee el propio modal.
   *
   * Dependia de que quien lo abriera pasara un recargador, y desde la ficha del
   * paciente no se pasaba: la sesion se creaba de verdad pero el sistema no se
   * enteraba, asi que su tarjeta salia vacia y parecia que no se habia guardado.
   */
  const [sesionesLocal, setSesionesLocal] = useState<any[]>(sesiones)
  useEffect(() => { setSesionesLocal(sesiones) }, [sesiones])
  /**
   * EL CICLO DE UN PACIENTE ES SUYO, Y SUS SESIONES TAMBIEN.
   *
   * El ciclo se copia al ponerselo (ver `duplicarSistema`), pero sus fases seguian
   * apuntando a las sesiones de la BIBLIOTECA. Editar una sesion desde la programacion
   * de un paciente cambiaba la plantilla para todos: se cambio "Movilidad de cadera" por
   * "Desbloqueo de cadera" en la de Veronica y cambio tambien la de la biblioteca.
   *
   * Ahora, en el ciclo de un paciente, la primera vez que se edita una plantilla se le
   * hace una copia suya y la fase pasa a apuntar a la copia. La biblioteca no se toca.
   */
  const delPaciente: string | null = sistema?.paciente_id || null
  /**
   * PARA QUIÉN SE ESTÁ HACIENDO, aunque el ciclo no sea suyo. Un ciclo creado desde la
   * ficha nace en la biblioteca (sin paciente), y por eso ni el selector de objetivos
   * ni el de sesiones ni una sesión nueva marcaban los objetivos de su ficha. Esto solo
   * sirve para resaltarlos: no cambia de quién es nada.
   */
  const destacarPara: string | null = delPaciente || paraPaciente || null
  const [objsDestacar, setObjsDestacar] = useState<string[]>([])
  useEffect(() => {
    if (!destacarPara) { setObjsDestacar([]); return }
    supabase.from('pacientes_objetivos').select('objetivo_id, logrado').eq('paciente_id', destacarPara)
      .then(({ data }) => setObjsDestacar((data || []).filter((r: any) => !r.logrado && r.objetivo_id).map((r: any) => r.objetivo_id)))
  }, [destacarPara])
  async function recargarSesiones() {
    const { data } = await supabase.from('sesiones').select('*, sesiones_objetivos(objetivo_id,movimientos)').order('nombre')
    setSesionesLocal((data || []).filter((s: any) => esPlantilla(s) || (delPaciente != null && s.paciente_id === delPaciente)))
    onRecargarBiblio?.()
  }
  // Las copias suyas no vienen en las plantillas que llegan por props.
  useEffect(() => { if (delPaciente) recargarSesiones() }, [delPaciente]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * EN LA BIBLIOTECA, UNA SESION PUEDE ESTAR EN VARIOS CICLOS. Cambiarla pensando en
   * este la cambia en todos. Antes de editarla se dice en cuales mas esta, y se puede
   * elegir entre cambiarla para todos o hacerle una variante solo para este ciclo.
   */
  const [decidiendo, setDecidiendo] = useState<{ i: number, ses: any, otros: string[] } | null>(null)
  const [haciendoVariante, setHaciendoVariante] = useState(false)

  /** Cambia en la fase `i` una sesion por otra: en pantalla y, si la fase existe, ya en la base. */
  async function sustituirEnFase(i: number, viejaId: string, nuevaId: string) {
    const fid = fases[i]?.id
    if (fid) {
      await supabase.from('sistema_fase_sesiones').update({ sesion_id: nuevaId })
        .eq('fase_id', fid).eq('sesion_id', viejaId)
    }
    setFase(i, 'sesiones', (fases[i]?.sesiones || []).map((y: string) => y === viejaId ? nuevaId : y))
  }

  async function abrirCompleta(id: string, respaldo: any) {
    await recargarSesiones()
    const { data } = await supabase.from('sesiones')
      .select('*, sesiones_objetivos(objetivo_id,movimientos)').eq('id', id).maybeSingle()
    setEditandoSesion(data || respaldo)
  }

  async function hacerVariante() {
    if (decidiendo == null) return
    setHaciendoVariante(true)
    const { i, ses } = decidiendo
    const nombre = `${ses.nombre} (variante para ${f.nombre || 'este ciclo'})`
    const r = await duplicarPlantilla(ses, nombre)
    setHaciendoVariante(false)
    if (!r.ok || !r.sesion) { alert('No se ha podido crear la variante: ' + (r as any).error); return }
    await sustituirEnFase(i, ses.id, r.sesion.id)
    setDecidiendo(null)
    await abrirCompleta(r.sesion.id, r.sesion)
  }

  /**
   * DUPLICAR UNA SESION DE LA FASE para hacer otra parecida. La copia entra en la
   * misma fase y se abre para editarla. En el ciclo de un paciente la copia es suya;
   * en uno de la biblioteca es otra plantilla. Antes no habia forma de hacerlo desde
   * aqui: habia que ir a la ficha o a la biblioteca y volver a traerla.
   */
  async function duplicarEnFase(i: number, ses: any) {
    const r: any = delPaciente
      ? await duplicarSesion(ses, delPaciente, { sufijo: ' (copia)', motivo: 'Duplicada desde su ciclo' })
      : await duplicarPlantilla(ses, `${ses.nombre} (copia)`)
    if (!r.ok || !r.sesion) { alert('No se ha podido duplicar: ' + r.error); return }
    setFase(i, 'sesiones', [...(fases[i]?.sesiones || []), r.sesion.id])
    await abrirCompleta(r.sesion.id, r.sesion)
  }

  async function editarSesion(i: number, ses: any) {
    if (delPaciente == null && esPlantilla(ses)) {
      const { data } = await supabase.from('sistema_fase_sesiones')
        .select('sistema_fases(sistema_id, sistemas(id,nombre,paciente_id))').eq('sesion_id', ses.id)
      const otros = Array.from(new Set((data || [])
        .map((r: any) => {
          const fa = Array.isArray(r.sistema_fases) ? r.sistema_fases[0] : r.sistema_fases
          const si = Array.isArray(fa?.sistemas) ? fa.sistemas[0] : fa?.sistemas
          return si && si.paciente_id == null && si.id !== f.id ? String(si.nombre || 'Sin nombre') : null
        })
        .filter(Boolean))) as string[]
      if (otros.length > 0) { setDecidiendo({ i, ses, otros }); return }
    }
    if (delPaciente == null || !esPlantilla(ses)) { setEditandoSesion(ses); return }
    const r = await duplicarSesion(ses, delPaciente, { sufijo: '', plantillaId: ses.id, motivo: 'Ajustada en su programación' })
    if (!r.ok || !r.sesion) { alert('No se ha podido hacer su copia de la sesión: ' + (r as any).error); return }
    const nueva = r.sesion
    // Se guarda ya, sin esperar a "Guardar" el ciclo: si se cerrara sin guardar, la
    // copia quedaria suelta en su ficha y la fase seguiria apuntando a la plantilla.
    const fid = fases[i]?.id
    if (fid) {
      await supabase.from('sistema_fase_sesiones').update({ sesion_id: nueva.id })
        .eq('fase_id', fid).eq('sesion_id', ses.id)
    }
    setFase(i, 'sesiones', (fases[i]?.sesiones || []).map((y: string) => y === ses.id ? nueva.id : y))
    await recargarSesiones()
    const { data: completa } = await supabase.from('sesiones')
      .select('*, sesiones_objetivos(objetivo_id,movimientos)').eq('id', nueva.id).maybeSingle()
    setEditandoSesion(completa || nueva)
  }
  // Mismo arrastre que en las sesiones: manilla propia y no la fila entera, que
  // con `draggable` en la fila no se puede ni seleccionar texto en un input.
  const [arrastra, setArrastra] = useState<number|null>(null)
  const [sobre, setSobre] = useState<number|null>(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  /* EL CICLO ES EL CALENDARIO: fases y cuánto duran (o cuánto se estima, si va por
     evaluación). Ya no lleva sesiones ni objetivos: las sesiones se hacen aparte y se
     ponen en sus citas, encima del ciclo. Lo guardado de antes se conserva, no se ve. */
  const porTiempo = true
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }))
  // Lo que habia al abrir el ciclo, para avisar antes de perder cambios al cerrar.
  const [snap] = useState(() => ({ f: JSON.stringify(f), fases: JSON.stringify(fases) }))
  function cerrarSinGuardar() {
    const sucio = JSON.stringify(f) !== snap.f || JSON.stringify(fases) !== snap.fases
    if (sucio && !confirm('Hay cambios sin guardar en este ciclo. ¿Salir y perderlos?')) return
    onCerrar()
  }
  const setFase = (i: number, k: string, v: any) =>
    setFases(p => p.map((x, j) => j === i ? { ...x, [k]: v } : x))

  function anadirFase() {
    setFases(p => [...p, { nombre: `Fase ${p.length + 1}`, dias: porTiempo ? 4 : null, unidad: 'semanas', objetivos: [], sesiones: [], orden: p.length }])
  }
  function quitarFase(i: number) {
    const x = fases[i]
    // Por si se toca sin querer: se pregunta antes (se borra al guardar el ciclo).
    if (!confirm(`¿Quitar la fase «${x?.nombre || `Fase ${i + 1}`}»?`)) return
    if (x.id) setBorradas(b => [...b, x.id])
    setFases(p => p.filter((_, j) => j !== i))
  }
  function mover(i: number, d: number) {
    const j = i + d
    if (j < 0 || j >= fases.length) return
    setFases(p => { const c = [...p]; const [x] = c.splice(i, 1); c.splice(j, 0, x); return c })
  }

  async function guardar() {
    setError(''); setGuardando(true)
    const r = await guardarSistema(f)
    if (!r.ok || !r.id) { setError(r.error || 'No se pudo guardar.'); setGuardando(false); return }
    for (const id of borradas) await borrarFase(id)
    for (let i = 0; i < fases.length; i++) {
      const x = fases[i]
      const rf = await guardarFase({ ...x, sistema_id: r.id, orden: i })
      if (!rf.ok || !rf.id) { setError(rf.error || 'No se pudo guardar una fase.'); setGuardando(false); return }
      await fijarSesionesDeFase(rf.id, x.sesiones || [])
    }
    // Se pasa el id: desde la ficha de un paciente, el ciclo recién hecho se le pone.
    setGuardando(false); onGuardado(r.id); onCerrar()
  }

  const nombreObj = (id: string) => objetivos.find((o: any) => o.id === id)?.nombre || '—'
  const nombreEt = (id: string) => etiquetas.find((e: any) => e.id === id)?.nombre || id
  const nombreSes = (id: string) => sesionesLocal.find((s: any) => s.id === id)?.nombre || '—'

  return (
    /* Pinchar fuera ya no cierra: montando un ciclo se pierde todo sin querer. Solo la X
       o Cancelar, que avisan si hay cambios sin guardar. */
    <div className="modal-bg">
      <div style={{ background: 'var(--w)', border: '1px solid var(--bd)', borderRadius: 14,
                    width: '94vw', maxWidth: 820, maxHeight: '90vh', display: 'flex',
                    flexDirection: 'column', overflow: 'hidden', boxShadow: 'var(--sh-md)' }}>

        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--bd)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 26, height: 26, borderRadius: 7, background: f.color, color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {f.icono ? <Ic name={f.icono} size={13}/> : null}
          </span>
          <div style={{ flex: 1, fontSize: 16, fontWeight: 500, color: 'var(--n)' }}>
            {f.id ? 'Editar ciclo' : 'Nuevo ciclo'}
          </div>
          <button className="modal-close" onClick={cerrarSinGuardar}>✕</button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>

          <Fila etiqueta="Nombre">
            <input className="input" value={f.nombre} onChange={e => set('nombre', e.target.value)}
              placeholder="Embarazo, Vuelta de lesión, Reto 8 semanas…"/>
          </Fila>

          <Fila etiqueta="Descripción">
            <input className="input" value={f.descripcion} onChange={e => set('descripcion', e.target.value)}
              placeholder="Para qué sirve y a quién se le pone"/>
          </Fila>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <Fila etiqueta="Color">
              <div style={{ display: 'flex', gap: 6 }}>
                {COLORES.map(c => (
                  <button key={c} onClick={() => set('color', c)} title={c}
                    style={{ width: 24, height: 24, borderRadius: 6, background: c, cursor: 'pointer',
                      border: f.color === c ? '2px solid var(--n)' : '1px solid var(--bd)' }}/>
                ))}
              </div>
            </Fila>
          </div>

          <Fila etiqueta="Icono">
            <button onClick={() => setPicker(true)}
              style={{ display:'inline-flex', alignItems:'center', gap:9, padding:'6px 12px 6px 8px',
                borderRadius:7, border:'1px solid var(--bd)', background:'var(--w)', cursor:'pointer' }}>
              <span style={{ width:26, height:26, borderRadius:6, background:f.color, color:'#fff',
                display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                {f.icono ? <Ic name={f.icono} size={14}/> : null}
              </span>
              <span style={{ fontSize:12, color:'var(--n)' }}>{f.icono || 'Sin icono'}</span>
              <span style={{ fontSize:10, color:'var(--gr)' }}>cambiar</span>
            </button>
          </Fila>

          <Fila etiqueta="Cómo avanza">
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              {PROGRESIONES.map(p => (
                <button key={p.valor} onClick={() => set('progresion', p.valor)}
                  className={`pill ${f.progresion === p.valor ? 'pill-o on' : 'pill-soft'}`}
                  style={{ border: 'none', cursor: 'pointer' }} title={p.ayuda}>{p.nombre}</button>
              ))}
            </div>
            <div style={{ fontSize: 11, color: 'var(--gr)', marginTop: 5 }}>
              {PROGRESIONES.find(p => p.valor === f.progresion)?.ayuda}
            </div>
          </Fila>

          <div style={{ borderTop: '1px solid var(--bd)', marginTop: 14, paddingTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 9 }}>
              <label style={{ flex: 1, fontSize: 10, fontWeight: 500, color: 'var(--gr)',
              letterSpacing: '.5px', textTransform: 'uppercase' }}>Fases</label>
              <button className="btn btn-s btn-sm" onClick={anadirFase}>+ Añadir fase</button>
            </div>

            {fases.length === 0 && (
              <div style={{ fontSize: 11, color: 'var(--gr)' }}>
                Sin fases todavía. Añade las fases y lo que dura cada una.
              </div>
            )}

            {fases.map((x, i) => (
              <div key={i}
                onDragOver={e => { if (arrastra === null) return; e.preventDefault(); if (sobre !== i) setSobre(i) }}
                onDragLeave={() => { if (sobre === i) setSobre(null) }}
                onDrop={e => { if (arrastra === null) return; e.preventDefault(); mover(arrastra, i - arrastra); setArrastra(null); setSobre(null) }}
                style={{ border: '1px solid var(--bd)', borderLeft: `3px solid ${f.color}`,
                  borderRadius: 7, padding: 11, marginBottom: 8,
                  opacity: arrastra === i ? .4 : 1,
                  boxShadow: (sobre === i && arrastra !== null && arrastra !== i) ? 'inset 3px 0 0 var(--gd)' : undefined }}>

                <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 8 }}>
                  <span draggable title="Arrastra para cambiar el orden"
                    onDragStart={() => setArrastra(i)}
                    onDragEnd={() => { setArrastra(null); setSobre(null) }}
                    onMouseOver={e => (e.currentTarget as HTMLElement).style.color = 'var(--g)'}
                    onMouseOut={e => (e.currentTarget as HTMLElement).style.color = 'var(--grl)'}
                    style={{ cursor: arrastra !== null ? 'grabbing' : 'grab', color: 'var(--grl)', fontSize: 17,
                      lineHeight: 1, flexShrink: 0, userSelect: 'none', padding: '2px 3px' }}>⠿</span>
                  <span style={{ fontSize: 11, color: 'var(--grl)', width: 14, textAlign: 'right', flexShrink: 0 }}>{i + 1}</span>
                  <input className="input" style={{ flex: 1 }} value={x.nombre}
                    onChange={e => setFase(i, 'nombre', e.target.value)} placeholder="Nombre de la fase"/>
                  {porTiempo && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <input className="input" style={{ width: 70 }} type="number" min={1} value={x.dias ?? ''}
                        onChange={e => setFase(i, 'dias', e.target.value)}/>
                      {/* Un trimestre son 13 semanas, no 91 dias. Se guarda lo que se
                          escribe y las fechas se calculan con su unidad. */}
                      <select className="input" style={{ width: 106 }} value={x.unidad || 'dias'}
                        onChange={e => setFase(i, 'unidad', e.target.value)}>
                        <option value="dias">días</option>
                        <option value="semanas">semanas</option>
                        <option value="meses">meses</option>
                      </select>
                    </span>
                  )}
                  <button className="btn btn-s btn-sm" onClick={() => quitarFase(i)} title="Quitar fase">✕</button>
                </div>
                {/* Qué se trabaja más y qué no en esta fase (opcional). */}
                <ReglasFase reglas={x.reglas} etiquetas={etiquetas} ejercicios={ejercicios} onCambio={r => setFase(i, 'reglas', r)}
                  copiar={{ otras: fases.map((y, j) => ({ i: j, nombre: y.nombre || `Fase ${j + 1}` })).filter(o => o.i !== i),
                    onCopiar: (dest, que) => setFases(p => p.map((y, j) => dest.includes(j) ? { ...y, reglas: copiarReglas(x.reglas, y.reglas, que) } : y)) }}/>

                {/* LOS OBJETIVOS SON LOS DE SUS SESIONES. No se eligen aqui: una
                    fase que pide A mientras sus sesiones trabajan B no se cierra
                    nunca y nadie avisa. Si hay que exigir algo, se pone la sesion
                    que lo trabaje. */}
                {false && (() => {
                  const ids: string[] = []
                  const sinObj: string[] = []
                  ;(x.sesiones || []).forEach((sid: string) => {
                    const ses = sesionesLocal.find((y: any) => y.id === sid)
                    const suyos = (ses?.sesiones_objetivos || []).map((o: any) => o.objetivo_id)
                    if (suyos.length === 0) sinObj.push(ses?.nombre || '—')
                    suyos.forEach((oid: string) => { if (ids.includes(oid) === false) ids.push(oid) })
                  })
                  return (
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 10, fontWeight: 500, color: 'var(--gr)',
                        letterSpacing: '.5px', textTransform: 'uppercase', marginBottom: 5 }}>
                        Se sale de esta fase cuando estén logrados
                      </div>
                      {ids.length === 0
                        ? <div style={{ fontSize: 11, color: 'var(--gr)' }}>
                            Nada todavía. Los objetivos de la fase son los de sus sesiones:
                            añade sesiones que trabajen algo y aparecerán aquí.
                          </div>
                        : <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            {ids.map(id => (
                              <div key={id} style={{ display: 'flex', flexDirection: 'column',
                                alignItems: 'center', gap: 4, width: 88 }}>
                                <MonedaObjetivo objetivo={objetivos.find((y: any) => y.id === id)} tam="g"/>
                                <span style={{ fontSize: 10, textAlign: 'center', lineHeight: 1.3 }}>{nombreObj(id)}</span>
                              </div>
                            ))}
                          </div>}
                      {sinObj.length > 0 && (
                        <div style={{ fontSize: 10, color: '#7A5800', background: 'var(--ambl)',
                          border: '1px solid var(--amb)', borderRadius: 6, padding: '5px 8px',
                          marginTop: 7, lineHeight: 1.5 }}>
                          Sin objetivos, así que no cuentan para salir de la fase: {sinObj.join(', ')}
                        </div>
                      )}
                    </div>
                  )
                })()}

                {f.progresion === 'objetivos' && <div style={{ fontSize: 11, color: 'var(--gr)' }}>Duración estimada: al cumplirse toca evaluar, y ahí se decide si pasa a la siguiente o se alarga.</div>}
                <div style={{ display: 'none' }}>
                  <div style={{ fontSize: 10, fontWeight: 500, color: 'var(--gr)',
                    letterSpacing: '.5px', textTransform: 'uppercase', marginBottom: 5 }}>Sesiones de esta fase</div>
                  {/* En tarjeta, como en la biblioteca: de una pildora con el nombre
                      no se sabe si esa sesion tiene tres ejercicios o quince. */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(195px,1fr))',
                    gap: 8, marginBottom: 8 }}>
                    {(x.sesiones || []).map((id: string) => {
                      const ses = sesionesLocal.find((y: any) => y.id === id)
                      const nEj = ((ses?.partes) || []).reduce((a: number, pp: any) => a + (pp.ejercicios || []).length, 0)
                      const nP = ((ses?.partes) || []).length
                      return (
                        <div key={id} style={{ border: '1px solid var(--bd)', borderRadius: 7,
                          padding: '9px 10px', background: 'var(--w)' }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                            <div style={{ flex: 1, minWidth: 0, fontSize: 12.5 }}>{nombreSes(id)}</div>
                            <button className="btn btn-t btn-sm"
                              title={delPaciente && ses && esPlantilla(ses) ? 'Editar: se le hace una copia suya, la biblioteca no cambia' : 'Editar la sesión'}
                              onClick={() => ses && editarSesion(i, ses)}>
                              <Ic name="editar" size={12}/>
                            </button>
                            <button className="btn btn-t btn-sm" title="Duplicar para hacer una parecida"
                              onClick={() => ses && duplicarEnFase(i, ses)}>
                              <Ic name="copiar" size={12}/>
                            </button>
                            <button className="btn btn-t btn-sm" title="Quitarla de la fase"
                              onClick={() => setFase(i, 'sesiones', x.sesiones.filter((y: string) => y !== id))}>
                              <Ic name="cerrar" size={12}/>
                            </button>
                          </div>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                            {nEj > 0 && <span className="pill pill-o on">{modoDeSesion(ses?.partes || []).nombre}</span>}
                            <span className="pill pill-soft">{nP} {nP === 1 ? 'parte' : 'partes'}</span>
                            <span className="pill pill-soft">{nEj} {nEj === 1 ? 'ejercicio' : 'ejercicios'}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <button className="btn btn-s btn-sm" onClick={() => setEligiendo(i)}>
                    + Añadir sesiones
                  </button>
                </div>
              </div>
            ))}
          </div>

          {decidiendo && (
            <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) setDecidiendo(null) }}>
              <div className="modal" style={{ width: 'min(480px, 94vw)' }}>
                <div className="modal-title">
                  {decidiendo.ses.nombre}
                  <button className="modal-close" onClick={() => setDecidiendo(null)}>✕</button>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--gr)', lineHeight: 1.6, marginBottom: 12 }}>
                  Esta sesión también está en{' '}
                  <b style={{ color: 'var(--n)', fontWeight: 600 }}>{decidiendo.otros.join(', ')}</b>.
                  Si la cambias, cambia en todos. A los pacientes que ya la tienen no les afecta: llevan su copia.
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button className="btn btn-p" disabled={haciendoVariante} onClick={hacerVariante}>
                    {haciendoVariante ? 'Creando…' : `Crear una variante para «${f.nombre || 'este ciclo'}»`}
                  </button>
                  <div style={{ fontSize: 11, color: 'var(--grl)', marginTop: -3, lineHeight: 1.5 }}>
                    Se llamará «{decidiendo.ses.nombre} (variante para {f.nombre || 'este ciclo'})» y solo este ciclo la usará.
                    Queda en la biblioteca de sesiones como una más.
                  </div>
                  <button className="btn btn-s" onClick={() => { const s = decidiendo.ses; setDecidiendo(null); setEditandoSesion(s) }}>
                    Cambiarla para todos
                  </button>
                </div>
              </div>
            </div>
          )}

          {editandoSesion && (
            <ModalEditarSesion sesion={editandoSesion} ejercicios={ejercicios} etiquetas={etiquetas}
              paraPaciente={destacarPara || undefined}
              onGuardado={recargarSesiones}
              onCerrar={() => setEditandoSesion(null)}/>
          )}

          {eligiendoObj !== null && (
            <SelectorObjetivos objetivos={objetivos} ya={fases[eligiendoObj]?.objetivos || []}
              destacados={objsDestacar}
              tests={tests} etiquetas={etiquetas} onRecargarBiblio={onRecargarBiblio}
              titulo={`Condiciones de salida de «${fases[eligiendoObj]?.nombre || 'la fase'}»`}
              onCerrar={() => setEligiendoObj(null)}
              onElegir={(ids: string[], movs: Record<string, string[]>) => setFases(p => p.map((y, j) =>
                j === eligiendoObj
                  ? { ...y, objetivos: [...(y.objetivos || []), ...ids],
                      movimientos: { ...(y.movimientos || {}), ...movs } }
                  : y))}/>
          )}

          {eligiendo !== null && (
            <SelectorSesiones sesiones={sesionesLocal} ya={fases[eligiendo]?.sesiones || []} pacienteId={destacarPara}
              objetivosFase={(fases[eligiendo]?.objetivos || []).map((id: string) => ({
                id, nombre: (objetivos || []).find((o: any) => o.id === id)?.nombre || 'Objetivo' }))}
              ejercicios={ejercicios} etiquetas={etiquetas} onRecargarBiblio={recargarSesiones}
              titulo={`Sesiones de «${fases[eligiendo]?.nombre || 'la fase'}»`}
              onCerrar={() => setEligiendo(null)}
              onElegir={(ids: string[]) => setFases(p => p.map((y, j) =>
                j === eligiendo ? { ...y, sesiones: [...(y.sesiones || []), ...ids] } : y))}/>
          )}

          {error && <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 10 }}>{error}</div>}
        </div>

        {picker && (
          <div className="modal-bg" style={{ zIndex: 200 }}
            onClick={e => { if (e.target === e.currentTarget) setPicker(false) }}>
            <div style={{ background:'var(--w)', borderRadius:'var(--rl)', width:'92vw', maxWidth:620,
              maxHeight:'80vh', display:'flex', flexDirection:'column', overflow:'hidden', boxShadow:'var(--sh-md)' }}>
              <div style={{ padding:'13px 17px', borderBottom:'1px solid var(--bd)', display:'flex', alignItems:'center', gap:10 }}>
                <div style={{ flex:1, fontSize:16, fontWeight:500, color:'var(--n)' }}>Elige el icono</div>
                <button className="modal-close" onClick={() => setPicker(false)}>✕</button>
              </div>
              <div style={{ flex:1, overflowY:'auto', padding:14, display:'grid',
                gridTemplateColumns:'repeat(auto-fill,minmax(92px,1fr))', gap:8 }}>
                {['', ...ICON_NAMES].map((n: string) => (
                  <button key={n||'ninguno'} onClick={() => { set('icono', n); setPicker(false) }}
                    style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:6, padding:'13px 4px',
                      borderRadius:8, cursor:'pointer',
                      background: f.icono===n ? tinte(f.color,.16) : 'var(--w)',
                      border: f.icono===n ? `1px solid ${f.color}` : '1px solid var(--bd2)',
                      color: f.icono===n ? f.color : 'var(--gr)' }}>
                    {n ? <Ic name={n} size={26}/> : <span style={{ fontSize:22, lineHeight:'26px' }}>—</span>}
                    <span style={{ fontSize:10, lineHeight:1.2, textAlign:'center', wordBreak:'break-word' }}>{n||'ninguno'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div style={{ padding: '12px 18px', borderTop: '1px solid var(--bd)', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn btn-s" onClick={cerrarSinGuardar}>Cancelar</button>
          <button className="btn btn-p" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar sistema'}
          </button>
        </div>
      </div>
    </div>
  )
}
