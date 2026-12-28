'use client'
import { FranjaActualmente, textoActualmente } from '@/lib/actualmente'
import { useNivel } from '@/lib/permisos'
import { abrirAlerta, cerrarAlerta, seguirAlerta, LBL_ALERTA, type CuerpoAlerta } from '@/lib/alertas'
import { ZONAS } from '@/lib/mapaTrabajo'
import { avisarGuia } from '@/lib/guiaEventos'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { hoyISO } from '@/lib/fechas'
import { crearCita, ocupacionPorSala } from '@/lib/citas'
import { bonoTrasEstado } from '@/lib/bonoSesiones'
import { citaAntes, correrTrasEstado } from '@/lib/correrSesiones'
import { recuperacionAlCambiarEstado } from '@/lib/recuperaciones'
import { pacientesAgendables } from '@/lib/estadosPaciente'
import { parseTiposClase } from '@/lib/tipos'
import { horasDeAgenda } from '@/lib/generarHoras'
import { aforo, ponerAforos } from '@/lib/aforo'

// ---------------------------------------------------------------------------
// LA CITA DESDE EL TALLER. En la sala pasa lo que pasa: uno no viene, otro avisa,
// otro se cambia a la sala de al lado o se presenta sin cita. Ir a la agenda para
// eso era salir del taller en plena clase. Aqui se hace lo mismo que en la agenda
// (mismas reglas de bono y recuperaciones) y queda escrito en la agenda.
// ---------------------------------------------------------------------------

// "Viene" no hace falta: se da por hecho si no se marca lo contrario. Tocar otra vez
// la marcada la quita (vuelve a programada).
const ESTADOS = [
  { v: 'falta', l: 'Falta' },
  { v: 'cancelada', l: 'Cancelada' },
]

export async function maxPorSala() {
  const { data } = await supabase.from('ajustes').select('clave,valor').in('clave', ['clinica_max_personas_sala', 'clinica_aforo_salas'])
  const m: Record<string, string> = Object.fromEntries((data || []).map((x: any) => [x.clave, x.valor || '']))
  ponerAforos(m)
  return parseInt(m.clinica_max_personas_sala || '6') || 6
}

/** Cambia el estado igual que la agenda: cancelada suelta el bono y genera (o no) recuperacion. */
export async function cambiarEstado(cita: { id: string, paciente_id: string, fecha: string, hora?: string }, estado: string) {
  const antes = await citaAntes(cita.id)
  const { error } = await supabase.from('citas').update({ estado }).eq('id', cita.id)
  if (error) return 'No se ha podido cambiar: ' + error.message
  // Su sesion pasa a la siguiente clase si las sesiones corren (Ajustes).
  if (antes) await correrTrasEstado(antes, estado)
  await bonoTrasEstado(cita.id, estado)
  const rr = await recuperacionAlCambiarEstado(cita, estado)
  if (rr.ok === false) return 'La recuperación no se ha actualizado: ' + rr.error
  if (rr.motivo) return 'Cancelada sin recuperación: ' + rr.motivo + '.'
  return ''
}

/** El velo de la sala (fondo borroso y hoja blanca). Lo usa también la agenda. */
export function Velo({ titulo, sub, onCerrar, children }: { titulo: string, sub?: string, onCerrar: () => void, children: React.ReactNode }) {
  return (
    <div className="gc-fondo" onClick={onCerrar}>
      <style>{CSS_CITA}</style>
      <div className="gc-velo" onClick={e => e.stopPropagation()}>
        <div className="gc-cab"><b>{titulo}</b>{sub && <span>{sub}</span>}<button className="gc-x" onClick={onCerrar}>✕</button></div>
        {children}
      </div>
    </div>
  )
}

/**
 * ALERTAS DE UN PACIENTE: las activas (con «Cerrar») y poner una nueva. EL MISMO BLOQUE
 * en el taller (velo de la cita) y en la agenda (botón de alertas): antes eran dos
 * pantallas distintas —en la agenda un desplegable y en el taller botones— y parecían
 * cosas diferentes. Van por lib/alertas, así quedan también en el historial.
 */
export function BloqueAlertas({ pacienteId, onCambio }: { pacienteId: string, onCambio?: () => void }) {
  /* Al poner, cambiar o cerrar algo, se avisa a todo el taller (su tarjeta, su cabecera y la
     fila de personas): antes solo se enteraba la pantalla desde la que se había puesto. */
  const cambio = () => { onCambio?.(); window.dispatchEvent(new CustomEvent('sie-alertas', { detail: pacienteId })) }
  // El seguimiento abierto: qué ha pasado y las fechas.
  const [seg, setSeg] = useState<{ id: string, texto: string, desde: string, hasta: string } | null>(null)
  const [alertas, setAlertas] = useState<any[]>([])
  const [tipoA, setTipoA] = useState('dolor')
  // Desde cuándo le pasa y, si se sabe, hasta cuándo (la franja de «Actualmente»).
  const [desdeA, setDesdeA] = useState(hoyISO())
  const [hastaA, setHastaA] = useState('')
  const [afecta, setAfecta] = useState(true)
  const [desc, setDesc] = useState('')
  // Marcarlo en el cuerpo (solo dolor y lesión): zona, lado y si es molestia o patología a trabajar.
  const [enCuerpo, setEnCuerpo] = useState(true)
  const [zonaA, setZonaA] = useState('')
  const [ladoA, setLadoA] = useState<CuerpoAlerta['lado']>(null)
  const [comoA, setComoA] = useState<CuerpoAlerta['como']>('molestia')
  /* SE ELIGE DE LA BIBLIOTECA (Clínico: molestias, patologías y operaciones), no se escribe:
     así es algo que ya se registra, con su zona y con lo que dice Clínico que hay que evitar. */
  const [cat, setCat] = useState<{ tipo: 'molestia' | 'patologia' | 'operacion', id: string, nombre: string, zona: string | null, desc?: string }[]>([])
  const [buscaC, setBuscaC] = useState('')
  const [elegidoC, setElegidoC] = useState<{ tipo: 'molestia' | 'patologia' | 'operacion', id: string, nombre: string, zona: string | null } | null>(null)
  useEffect(() => {
    const tablas: ['molestia' | 'patologia' | 'operacion', string][] = [['molestia', 'molestias_biblioteca'], ['patologia', 'patologias_biblioteca'], ['operacion', 'operaciones_biblioteca']]
    Promise.all(tablas.map(([, t]) => supabase.from(t).select('*').eq('activo', true).order('nombre'))).then(rs =>
      setCat(rs.flatMap((r, i) => (r.data || []).map((x: any) => ({ tipo: tablas[i][0], id: x.id, nombre: x.nombre, zona: x.zona || null, desc: (x.descripcion || x.observaciones || '').trim() })))))
  }, [])
  const conCuerpo = tipoA === 'dolor' || tipoA === 'lesion'
  const zDef = ZONAS.find(z => z.n === zonaA)
  const pares = !!zDef && zDef.huesos.some((h: string) => h.endsWith('D')) && zDef.huesos.some((h: string) => h.endsWith('I'))
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  const leerAlertas = () => supabase.from('alertas_paciente').select('*').eq('paciente_id', pacienteId).eq('activa', true)
    .order('fecha_inicio', { ascending: false }).then(({ data }) => setAlertas(data || []))
  useEffect(() => { leerAlertas() }, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps
  async function nuevaElegida() {
    if (!elegidoC || ocupado) return
    setOcupado(true); setMsg('')
    const zEl = ZONAS.find(z => z.n === elegidoC.zona)
    const dosLados = !!zEl && zEl.huesos.some((h: string) => h.endsWith('D')) && zEl.huesos.some((h: string) => h.endsWith('I'))
    const lado = dosLados ? (ladoA || 'bilateral') : null
    const tipo = elegidoC.tipo === 'molestia' ? 'dolor' : elegidoC.tipo === 'patologia' ? 'lesion' : 'otro'
    // El nombre tal cual está en la biblioteca: con él Clínico sabe qué evitar.
    const r = await abrirAlerta(pacienteId, tipo, true, elegidoC.nombre,
      zEl && elegidoC.tipo !== 'operacion' ? { zona: zEl.n, lado, como: elegidoC.tipo === 'molestia' ? 'molestia' : 'patologia' } : null,
      { desde: desdeA, hasta: hastaA || null },
      { lado, zona: elegidoC.zona, bib_tipo: elegidoC.tipo, bib_id: String(elegidoC.id) })
    setOcupado(false)
    if (!r.ok) { setMsg('No se ha podido guardar: ' + r.error); return }
    setElegidoC(null); setBuscaC(''); setLadoA(null); setDesdeA(hoyISO()); setHastaA('')
    avisarGuia('alerta')
    await leerAlertas(); cambio()
  }
  /* ESCRITO A MANO (no está en la biblioteca: un embarazo, «viene cansada de un viaje»…).
     Antes «Activar» solo se encendía al tocar algo de la lista, así que con el texto escrito
     no hacía nada. Ahora se apunta tal cual. */
  async function nuevaEscrita() {
    const t = buscaC.trim()
    if (!t || ocupado) return
    setOcupado(true); setMsg('')
    const r = await abrirAlerta(pacienteId, 'otro', true, t, null, { desde: desdeA, hasta: hastaA || null })
    setOcupado(false)
    if (!r.ok) { setMsg('No se ha podido guardar: ' + r.error); return }
    setBuscaC(''); setDesdeA(hoyISO()); setHastaA('')
    avisarGuia('alerta')
    await leerAlertas(); cambio()
  }
  async function nuevaAlerta() {
    if (!desc.trim() || ocupado) return
    setOcupado(true); setMsg('')
    const r = await abrirAlerta(pacienteId, tipoA, afecta, desc.trim(), conCuerpo && enCuerpo && zonaA ? { zona: zonaA, lado: pares ? (ladoA || 'bilateral') : null, como: comoA } : null, { desde: desdeA, hasta: hastaA || null })
    setOcupado(false)
    if (!r.ok) { setMsg('No se ha podido guardar: ' + r.error); return }
    setDesc(''); setTipoA('dolor'); setDesdeA(hoyISO()); setHastaA(''); setAfecta(true); setZonaA(''); setLadoA(null); setComoA('molestia'); setEnCuerpo(true)
    avisarGuia('alerta')
    await leerAlertas(); cambio()
  }
  async function quitarAlerta(a: any) {
    setOcupado(true)
    const r = await cerrarAlerta(a)
    setOcupado(false)
    if (!r.ok) { setMsg('No se ha podido cerrar: ' + r.error); return }
    await leerAlertas(); cambio()
  }
  /* ANOTAR: el mismo bloque sirve para una ALERTA o para la ANAMNESIS. Se elige antes
     qué es y se guarda en su sitio. La anamnesis se añade al final de la de su última
     valoración, con la fecha, sin borrar lo que había. */
  const [modo, setModo] = useState<'alerta' | 'anamnesis'>('alerta')
  // La anamnesis es del entrenador 2 en adelante (el 1 observa y anota alertas). La base
  // tampoco se lo deja, y como un cambio sin permiso no da error, parecia guardada.
  const puedeAnamnesis = useNivel() >= 2
  const [anam, setAnam] = useState('')
  const [anamPrevia, setAnamPrevia] = useState<{ id: string, texto: string } | null | undefined>(undefined)
  useEffect(() => {
    if (modo !== 'anamnesis' || anamPrevia !== undefined) return
    supabase.from('valoraciones').select('id,anamnesis').eq('paciente_id', pacienteId).order('fecha', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => setAnamPrevia(data ? { id: data.id, texto: data.anamnesis || '' } : null))
  }, [modo, pacienteId, anamPrevia])
  async function guardarAnamnesis() {
    if (!anam.trim() || ocupado || !anamPrevia) return
    setOcupado(true); setMsg('')
    const dia = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
    const nuevo = (anamPrevia.texto.trim() ? anamPrevia.texto.trimEnd() + '\n\n' : '') + `${dia}: ${anam.trim()}`
    const { data: tocadas, error } = await supabase.from('valoraciones').update({ anamnesis: nuevo }).eq('id', anamPrevia.id).select('id')
    if (error) { setOcupado(false); setMsg('No se ha podido guardar la anamnesis: ' + error.message); return }
    if (!tocadas || tocadas.length === 0) { setOcupado(false); setMsg('La anamnesis no se ha guardado: no tienes permiso para cambiarla.'); return }
    await supabase.from('eventos_paciente').insert({ paciente_id: pacienteId, tipo: 'anamnesis', titulo: 'Anamnesis completada', descripcion: anam.trim(), fecha: hoyISO() })
    setOcupado(false); setAnam(''); setAnamPrevia({ ...anamPrevia, texto: nuevo }); setMsg('')
    cambio()
  }
  return <>
    {/* Sus estilos van con él: en la revaloración se usa fuera del velo y salía sin ellos
        (botones sueltos, la «X» y el texto estirado). */}
    <style>{CSS_CITA}</style>
    <div className="gc-chips" style={{ marginBottom: 8 }}>
      <button className={modo === 'alerta' ? 'on' : ''} onClick={() => setModo('alerta')}>Actualmente</button>
      {puedeAnamnesis && <button className={modo === 'anamnesis' ? 'on' : ''} onClick={() => setModo('anamnesis')}>Anamnesis</button>}
    </div>
    {modo === 'anamnesis' ? <>
      <div className="gc-lbl">Anamnesis</div>
      {anamPrevia === undefined ? <div className="gc-nota">Cargando…</div>
        : anamPrevia === null ? <div className="gc-nota">Aún no tiene valoración: la anamnesis se apunta al hacérsela.</div>
        : <>
          {anamPrevia.texto && <div style={{ fontSize: 12, color: 'var(--gr)', whiteSpace: 'pre-line', maxHeight: 120, overflow: 'auto', marginBottom: 8, lineHeight: 1.5 }}>{anamPrevia.texto.length > 600 ? '…' + anamPrevia.texto.slice(-600) : anamPrevia.texto}</div>}
          <textarea className="input" value={anam} onChange={e => setAnam(e.target.value)} placeholder="Lo que te ha contado: cómo está, qué ha cambiado, algo de su historia…"
            style={{ width: '100%', minHeight: 80, fontSize: 13, boxSizing: 'border-box' }}/>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
            <button className="btn btn-p btn-sm" disabled={!anam.trim() || ocupado} onClick={guardarAnamnesis}>Añadir a su anamnesis</button>
          </div>
          <div className="gc-nota">Se añade al final de la anamnesis de su última valoración, con la fecha de hoy.</div>
        </>}
      {msg && <div className="gc-error">{msg}</div>}
    </> : <>
    {/* ACTUALMENTE (antes «alertas» y «momento»): solo lo que cambia su entreno. */}
    <div className="gc-lbl">Actualmente</div>
    {alertas.map(a => (
      <Fragment key={a.id}>
      <div className={'gc-alerta' + (a.afecta_sesion ? ' afecta' : '')}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Lo de la biblioteca: su nombre con el lado, de qué tipo es, su zona y su descripción. */}
          <b>{textoActualmente(a)}</b>
          <div style={{ fontSize: 11.5, color: 'var(--grl)' }}>{[({ molestia: 'Molestia', patologia: 'Patología', operacion: 'Operación' } as any)[a.bib_tipo] || LBL_ALERTA[a.tipo] || a.tipo, a.zona].filter(Boolean).join(' · ')}</div>
          {(() => { const d = cat.find(x => a.bib_id && String(x.id) === String(a.bib_id))?.desc; return d ? <div style={{ fontSize: 12, color: 'var(--gr)', marginTop: 2, lineHeight: 1.45 }}>{d}</div> : null })()}
          {a.fecha_inicio && <div style={{ marginTop: 4 }}><FranjaActualmente a={a} ancho={300}/></div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <button disabled={ocupado} onClick={() => seg?.id === a.id ? setSeg(null) : setSeg({ id: a.id, texto: '', desde: a.fecha_inicio || '', hasta: a.fecha_fin_prevista || '' })}>{seg?.id === a.id ? 'Ocultar' : 'Seguimiento'}</button>
          <button disabled={ocupado} onClick={() => quitarAlerta(a)}>Cerrar</button>
        </div>
      </div>
      {/* SU HISTORIAL: lo que ha ido pasando, con fecha y quién. Se ve siempre; añadir, al abrir «Seguimiento». */}
      {(Array.isArray(a.notas) && a.notas.length > 0) && (
        <div style={{ margin: '-2px 0 8px 10px', paddingLeft: 10, borderLeft: '2px solid var(--bd)' }}>
          {a.notas.map((n: any, i: number) => <div key={i} style={{ fontSize: 12, color: 'var(--gr)', lineHeight: 1.45, marginBottom: 2 }}>
            <b style={{ fontWeight: 600, color: 'var(--n)' }}>{String(n.fecha || '').split('-').reverse().join('/')}</b>{n.autor ? ` · ${String(n.autor).split(/\s+/)[0]}` : ''} · {n.texto}</div>)}
        </div>
      )}
      {seg?.id === a.id && (
        <div style={{ margin: '0 0 10px', padding: 10, borderRadius: 10, background: 'var(--bl)' }}>
          <textarea className="input" value={seg!.texto} onChange={e => setSeg(v => v && { ...v, texto: e.target.value })} placeholder="Qué ha pasado: le han hecho una prueba, está mejor, le duele al…"
            style={{ width: '100%', minHeight: 60, fontSize: 13, boxSizing: 'border-box' }}/>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, color: 'var(--gr)', marginTop: 6 }}>
            <label>Desde <input className="input" type="date" value={seg!.desde} onChange={e => setSeg(v => v && { ...v, desde: e.target.value })} style={{ fontSize: 12, padding: '3px 6px' }}/></label>
            <label>Hasta <input className="input" type="date" value={seg!.hasta} onChange={e => setSeg(v => v && { ...v, hasta: e.target.value })} style={{ fontSize: 12, padding: '3px 6px' }}/></label>
            <button className="btn btn-p btn-sm" style={{ marginLeft: 'auto' }} disabled={ocupado} onClick={async () => {
              setOcupado(true); setMsg('')
              const sg = seg!; const r = await seguirAlerta(a, { texto: sg.texto, desde: sg.desde || null, hasta: sg.hasta || null })
              setOcupado(false)
              if (!r.ok) { setMsg('No se ha podido guardar: ' + r.error); return }
              setSeg(null); await leerAlertas(); cambio()
            }}>Guardar</button>
          </div>
          <div className="gc-nota">Se añade con la fecha de hoy y tu nombre, sin borrar lo anterior.</div>
        </div>
      )}
      </Fragment>
    ))}
    {/* Elegir de la biblioteca: se busca por nombre o zona y se toca. */}
    <input className="input" value={buscaC} onChange={e => { setBuscaC(e.target.value); setElegidoC(null) }} placeholder="Buscar: hombro, esguince, lumbalgia…"
      style={{ width: '100%', fontSize: 13, boxSizing: 'border-box', marginBottom: 6 }}/>
    {(() => {
      const q = buscaC.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      const n = (t: string) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      const lista = q ? cat.filter(x => n(x.nombre).includes(q) || n(x.zona || '').includes(q)) : []
      const ETQ = { molestia: 'Molestia', patologia: 'Patología', operacion: 'Operación' }
      if (elegidoC) {
        const zEl = ZONAS.find(z => z.n === elegidoC.zona)
        const dosLados = !!zEl && zEl.huesos.some((h: string) => h.endsWith('D')) && zEl.huesos.some((h: string) => h.endsWith('I'))
        return <>
          <div className="gc-alerta afecta" style={{ marginBottom: 6 }}>
            <div style={{ flex: 1 }}><b>{elegidoC.nombre}</b> <span style={{ color: 'var(--grl)', fontSize: 11.5 }}>· {ETQ[elegidoC.tipo]}{elegidoC.zona ? ' · ' + elegidoC.zona : ''}</span></div>
            <button onClick={() => setElegidoC(null)}>Cambiar</button>
          </div>
          {dosLados && <div className="gc-chips">{([['izquierdo', 'Izquierda'], ['derecho', 'Derecha'], ['bilateral', 'Las dos']] as const).map(([k, t]) =>
            <button key={k} className={(ladoA || 'bilateral') === k ? 'on' : ''} onClick={() => setLadoA(k)}>{t}</button>)}</div>}
        </>
      }
      if (!q) return <div className="gc-nota" style={{ marginTop: 0 }}>Escribe para buscar en las molestias, patologías y operaciones de la biblioteca.</div>
      if (!lista.length) return <div className="gc-nota" style={{ marginTop: 0 }}>No está en la biblioteca: pulsa «Activar» y se apunta tal cual lo has escrito.</div>
      return <div style={{ maxHeight: 180, overflow: 'auto', display: 'grid', gap: 3, marginBottom: 6 }}>
        <div className="gc-nota" style={{ marginTop: 0 }}>Toca uno de la lista, o pulsa «Activar» para apuntarlo tal cual lo has escrito.</div>
        {lista.slice(0, 30).map(x => <button key={x.tipo + x.id} type="button" onClick={() => { setElegidoC(x); setLadoA(null) }}
          style={{ textAlign: 'left', fontFamily: 'inherit', fontSize: 13, padding: '6px 10px', borderRadius: 9, border: '1px solid var(--bd)', background: '#fff', cursor: 'pointer' }}>
          {x.nombre} <span style={{ color: 'var(--grl)', fontSize: 11.5 }}>· {ETQ[x.tipo]}{x.zona ? ' · ' + x.zona : ''}</span></button>)}
      </div>
    })()}
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, color: 'var(--gr)', marginTop: 4 }}>
      <label>Desde <input className="input" type="date" value={desdeA} onChange={e => setDesdeA(e.target.value)} style={{ fontSize: 12, padding: '3px 6px' }}/></label>
      <label>Hasta <span style={{ color: 'var(--grl)' }}>(si se sabe)</span> <input className="input" type="date" value={hastaA} onChange={e => setHastaA(e.target.value)} style={{ fontSize: 12, padding: '3px 6px' }}/></label>
      <button className="btn btn-p btn-sm" style={{ marginLeft: 'auto' }} disabled={(!elegidoC && !buscaC.trim()) || ocupado} onClick={() => elegidoC ? nuevaElegida() : nuevaEscrita()}>Activar</button>
    </div>
    {msg && <div className="gc-error">{msg}</div>}
    </>}
  </>
}

/** Velo de la cita de un paciente: falta, cancelada o cambio de sala. */
export function VeloCita({ item, fecha, salas, nombre, onCerrar, onHecho, soloFalta = false, sinSala = false, arriba, onAlertas }: {
  /** Sin cambiar de sala (nivel 2: solo falta o cancelada desde el taller). */
  sinSala?: boolean
  item: any, fecha: string, salas: string[], nombre: string, onCerrar: () => void, onHecho: (aviso?: string) => void,
  /** Lo primero del velo: su sesión de hoy y sus objetivos (lo pone el taller). */
  arriba?: React.ReactNode,
  /** Tras abrir o cerrar una alerta: el taller recarga los avisos de esa persona. */
  onAlertas?: () => void,
  /** Nivel 1 (lib/permisos): no toca la cita (falta, cancelada, sala); desde el 2, sí. */
  soloFalta?: boolean
}) {
  const [ocup, setOcup] = useState<Record<string, number>>({})
  const [max, setMax] = useState(6)
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (item.hora) ocupacionPorSala(fecha, item.hora).then(r => setOcup(r.porSala))
    maxPorSala().then(setMax)
  }, [fecha, item.hora])
  const estado = item.estado === 'realizada' ? 'programada' : (item.estado || 'programada')
  const cita = { id: item.citaId, paciente_id: item.paciente.id, fecha, hora: item.hora }

  async function ponerEstado(v0: string) {
    if (ocupado) return
    const v = v0 === estado ? 'programada' : v0
    if (v === 'cancelada' && !confirm(`¿Cancelar la clase de ${nombre}? Sale del taller y libera su plaza.`)) return
    setOcupado(true)
    const aviso = await cambiarEstado(cita, v)
    setOcupado(false)
    if (aviso && aviso.startsWith('No se ha')) { setMsg(aviso); return }
    onHecho(aviso)
  }
  async function ponerSala(s: string) {
    if (s === item.sala || ocupado) return
    if ((ocup[s] || 0) >= aforo(s, max) && !confirm(`La sala ${s} ya tiene ${ocup[s]} a esta hora (máximo ${aforo(s, max)}). ¿Cambiar igualmente?`)) return
    setOcupado(true)
    const { error } = await supabase.from('citas').update({ sala: s }).eq('id', item.citaId)
    setOcupado(false)
    if (error) { setMsg('No se ha podido cambiar la sala: ' + error.message); return }
    onHecho()
  }

  return (
    <Velo titulo={nombre} sub={`Cita de las ${item.hora || '—'}${item.sala ? ' · sala ' + item.sala : ''}`} onCerrar={onCerrar}>
      {arriba}
      {!item.citaId ? <div className="gc-nota">No tiene cita en la agenda.</div> : <>
        {/* El nivel 1 no toca la cita: ni falta, ni cancelada, ni sala. Si ya está marcada, se ve. */}
        {soloFalta ? (estado !== 'programada' && <div className="gc-nota">Hoy: {ESTADOS.find(e => e.v === estado)?.l || estado}.</div>) : <>
        <div className="gc-lbl">Clase de hoy</div>
        <div className="gc-chips">{ESTADOS.map(e => (
          <button key={e.v} disabled={ocupado} className={(estado === e.v ? 'on ' : '') + e.v} onClick={() => ponerEstado(e.v)}>{e.l}</button>
        ))}</div>
        </>}
        {!soloFalta && <div className="gc-nota">Igual que en la agenda: cancelada no gasta del bono y genera recuperación si toca; falta, no.</div>}
        {salas.length > 1 && !soloFalta && !sinSala && <>
          <div className="gc-lbl">Grupo</div>
          <div className="gc-chips">{salas.map(s => (
            <button key={s} disabled={ocupado} className={item.sala === s ? 'on' : ''} onClick={() => ponerSala(s)}>
              Sala {s}<small>{(ocup[s] || 0) - (item.sala === s ? 1 : 0)}/{aforo(s, max)}</small></button>
          ))}</div>
          <div className="gc-nota">Solo esta clase. Para cambiarle todas las citas, desde su ficha.</div>
        </>}
        <BloqueAlertas pacienteId={item.paciente.id} onCambio={onAlertas}/>
      </>}
      {msg && <div className="gc-error">{msg}</div>}
      <div className="gc-pie"><button className="btn btn-p btn-sm" onClick={onCerrar}>Listo</button></div>
    </Velo>
  )
}

const norm = (t: string) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Añadir a alguien a la clase: se le crea la cita en la agenda, con su bono. */
export function VeloAnadir({ fecha, hora, horas, sala, salas, yaEstan, onCerrar, onHecho }: {
  fecha: string, hora: string, horas: string[], sala: string, salas: string[], yaEstan: string[],
  onCerrar: () => void, onHecho: (aviso?: string) => void
}) {
  const [pacs, setPacs] = useState<any[] | null>(null)
  const [tipos, setTipos] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [h, setH] = useState(hora || horas[0] || '')
  const [s, setS] = useState(sala || salas[0] || 'A')
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  // Las horas de la agenda (no solo las que ya tienen gente): se puede abrir una franja.
  const [horasAg, setHorasAg] = useState<string[]>([])
  useEffect(() => {
    pacientesAgendables('id,nombre,apellidos,nombre_clinica,tipo_clase').then(setPacs)
    supabase.from('ajustes').select('clave,valor').then(({ data }) => {
      const map: Record<string, string> = Object.fromEntries((data || []).map((x: any) => [x.clave, x.valor]))
      setTipos(parseTiposClase(map.tipos_clase).map((t: any) => t.valor))
      setHorasAg(horasDeAgenda(map))
    })
  }, [])
  const opcHoras = Array.from(new Set([...horasAg, ...horas])).sort()
  const lista = useMemo(() => {
    const t = norm(q).trim()
    if (t.length < 2 || !pacs) return []
    const partes = t.split(/\s+/)
    return pacs.filter(p => { const n = norm(`${p.nombre} ${p.apellidos || ''} ${p.nombre_clinica || ''}`); return partes.every(x => n.includes(x)) }).slice(0, 12)
  }, [q, pacs])

  async function anadir(p: any) {
    if (!h) { setMsg('Elige la hora.'); return }
    setOcupado(true); setMsg('')
    const r = await crearCita(fecha, { pacienteId: p.id, hora: h, sala: s,
      ...(p.tipo_clase && tipos.includes(p.tipo_clase) ? { tipo: p.tipo_clase } : {}) })
    setOcupado(false)
    if (r.ok === false) { setMsg(r.error); return }
    onHecho(`${p.nombre} añadido a las ${h} · sala ${s}.`)
  }

  const fechaTxt = new Date(fecha + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })
  return (
    <Velo titulo="Añadir a la clase" sub={fechaTxt} onCerrar={onCerrar}>
      <div className="gc-fila">
        <select className="input" value={h} onChange={e => setH(e.target.value)} style={{ maxWidth: 120 }}>
          {!h && <option value="">Hora…</option>}
          {opcHoras.map(x => <option key={x} value={x}>{x}{horas.includes(x) ? '' : ' · vacía'}</option>)}
        </select>
        {salas.length > 1 && <div className="gc-chips">{salas.map(x => <button key={x} className={s === x ? 'on' : ''} onClick={() => setS(x)}>Sala {x}</button>)}</div>}
      </div>
      <input className="input gc-buscar" autoFocus placeholder="Buscar paciente…" value={q} onChange={e => setQ(e.target.value)}/>
      <div className="gc-lista">
        {pacs === null ? <div className="gc-nota">Cargando pacientes…</div>
          : q.trim().length < 2 ? <div className="gc-nota">Escribe al menos dos letras del nombre.</div>
          : lista.length === 0 ? <div className="gc-nota">Nadie con ese nombre entre los activos.</div>
          : lista.map(p => {
            const ya = yaEstan.includes(p.id)
            return <button key={p.id} className="gc-pac" disabled={ocupado || ya} onClick={() => anadir(p)}>
              <span>{p.nombre} {p.apellidos || ''}{p.nombre_clinica ? <em> · «{p.nombre_clinica}»</em> : null}</span>
              <b>{ya ? 'Ya está' : '＋ Añadir'}</b>
            </button>
          })}
      </div>
      {msg && <div className="gc-error">{msg}</div>}
      <div className="gc-nota">Se crea la cita en la agenda (gasta de su bono si tiene).</div>
    </Velo>
  )
}

/** Los estilos del velo y de sus bloques (alertas, chips): el rosco de la cita los usa también. */
export const CSS_CITA = `
.gc-fondo{position:fixed;inset:0;z-index:130;background:rgba(38,40,37,.28);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}
.gc-velo{width:min(520px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:22px;box-shadow:0 20px 60px rgba(38,40,37,.2);padding:20px 22px;display:flex;flex-direction:column;gap:8px}
.gc-cab{display:flex;align-items:baseline;gap:10px;margin-bottom:4px}.gc-cab b{font-size:20px}.gc-cab span{color:var(--gr);font-size:14px}
.gc-x{margin-left:auto;width:34px;height:34px;border-radius:50%;border:1px solid var(--bd);background:#fff;cursor:pointer;font-size:15px}
.gc-lbl{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--grl);font-weight:700;margin-top:6px}
.gc-chips{display:flex;gap:6px;flex-wrap:wrap}
.gc-chips button{padding:9px 16px;border-radius:99px;border:1.5px solid var(--bd);background:#fff;font-size:14px;cursor:pointer;font-family:inherit;display:inline-flex;gap:6px;align-items:baseline}
.gc-chips button small{font-size:11px;color:var(--grl)}
.gc-chips button.on{background:var(--g);border-color:var(--g);color:#fff}.gc-chips button.on small{color:#e6f2f3}
.gc-alerta{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:8px;background:var(--bl);border:1px solid var(--bd);font-size:12.5px;color:var(--gr);margin-bottom:6px;line-height:1.45}
.gc-alerta b{color:var(--n);font-weight:600}
.gc-alerta.afecta{background:var(--redl);border-color:#F5C8C8}
.gc-afecta{font-size:10.5px;color:var(--red);margin-left:6px}
.gc-alerta button{border:1px solid var(--g);color:var(--gd);background:#fff;border-radius:99px;padding:3px 10px;font-size:11.5px;cursor:pointer;flex-shrink:0;font-family:inherit}
.gc-chips button.on.falta{background:#C0504D;border-color:#C0504D}
.gc-chips button.on.cancelada{background:#6E716C;border-color:#6E716C}
.gc-nota{font-size:12px;color:var(--grl);line-height:1.45}
.gc-error{font-size:12.5px;color:#7A5800;background:var(--ambl);border-radius:10px;padding:8px 10px}
.gc-pie{display:flex;justify-content:flex-end;margin-top:6px}
.gc-fila{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.gc-buscar{font-size:15px;padding:10px 14px;border-radius:99px}
.gc-lista{display:flex;flex-direction:column;gap:2px;min-height:120px}
.gc-pac{display:flex;align-items:center;justify-content:space-between;gap:10px;border:0;background:transparent;padding:10px 8px;border-radius:10px;cursor:pointer;font-family:inherit;font-size:14px;text-align:left;color:var(--n)}
.gc-pac:hover{background:var(--bl)}.gc-pac em{color:var(--grl);font-style:normal}.gc-pac b{color:var(--gd);font-size:13px;white-space:nowrap}
.gc-pac:disabled{opacity:.5;cursor:default}
`
