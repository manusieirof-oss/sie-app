'use client'
import ImagenEjercicio from '@/components/ImagenEjercicio'
import { Ic } from '@/lib/icons'
import CasillaSeries from './CasillaSeries'
import RoscoEjercicio from './RoscoEjercicio'
import { avisosDeCondiciones, tituloAviso } from '@/lib/avisosZona'
import { capacidadPorReps } from '@/lib/capacidades'
import PildoraRegimen, { LADOS, cambiadoHoy } from './PildoraRegimen'
import { agarresDe } from '@/lib/etiquetas'
import MonedaObjetivo from '@/components/MonedaObjetivo'
import { useState } from 'react'
import { CromoDeId } from '@/components/FichaEjercicio'
import { supabase } from '@/lib/supabase'
import { Velo } from './GestionCita'
import { nombreMedida, camposDelEjercicio, partesMedida } from '@/lib/medida'
import { useConfigTrabajo, ejecucionesPara } from '@/lib/usarTrabajo'
import { ejecucionPorTiempo } from '@/lib/trabajo'
import ElegirMedida from '@/components/ElegirMedida'
import { createPortal } from 'react-dom'

// ---------------------------------------------------------------------------
// UNA PARTE ENTERA, DE IZQUIERDA A DERECHA
//
// Nacio para el circuito -que se anota cruzando- y resulto leerse mejor en
// todo lo demas: la parte completa de un vistazo, sin fondos ni recuadros, y
// las siguientes debajo.
//
// MANDA LA FOTO. En la sala el ejercicio se reconoce mirandolo, no leyendolo,
// asi que todo lo que antes ocupaba lineas bajo cada columna -ejecucion,
// feedbacks, comentario, serie a serie- vive ahora en chapas sobre la imagen o
// detras de la casilla. Lo unico que no se esconde es el aviso de molestia:
// eso hay que verlo sin pedirlo.
// ---------------------------------------------------------------------------

/** Mismo aspecto que las chapas de notas y feedback (ChapasEjercicio). */
const chapa = (pos: any): any => ({
  position: 'absolute', minWidth: 23, height: 23, borderRadius: 99,
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3,
  fontSize: 11, fontWeight: 600, fontFamily: 'inherit', padding: '0 6px',
  border: '2px solid var(--w)', cursor: 'pointer',
  boxShadow: '0 1px 5px rgba(38,40,37,.20)', ...pos,
})

export default function RejillaParte({ pacienteId, ejercicios, mutarSerie, desmarcarEj, setMaterial, onAceptarMedida, setComent,
  toggleItem, marcarTodosItems, itemMarcado, objetivosLib = [], objsPac = [], toggleObjetivo,
  addSerie, quitarSerie, setRegimen, setLado, setAgarre, setVolumen, molestias = [], patologias = [], etiquetas = [],
  superserie = false, noHechos = [], onNoHecho, repetidos = {}, paciente, onSustituir, onCambiarA, onVolver, arreglar = false, onMedida, ordenando = false, onMover, onMoverA, desplegar = false }: any) {
  const [moviendo, setMoviendo] = useState(false)
  const [cambiandoMedida, setCambiandoMedida] = useState<string | null>(null)
  /* ARRASTRAR (ordenando): con el dedo o el ratón, por eventos de puntero para que vaya
     también en la tablet. Se coge una tarjeta y se suelta encima de otra: ocupa su sitio. */
  const [arrastra, setArrastra] = useState<{ pos: string, sobre: number | null } | null>(null)
  const peDe = (pos: any) => Number(String(pos).split('.')[1])
  const tarjetaBajo = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-pe]') as HTMLElement | null
    return el ? Number(el.dataset.pe) : null
  }

  /* NI UNA BARRA DE SCROLL POR FILA. Si no caben en el ancho, bajan de linea:
     la parte se sigue leyendo de izquierda a derecha y nadie tiene que
     arrastrar nada en mitad de una clase. */
  /* EN SUPERSERIE, UNA FILA POR GRUPO: A arriba, B debajo... Todos seguidos no se
     veia donde acababa un par y empezaba el otro. Por letra y no por orden, por si
     estan guardados intercalados. */
  const cfgTrabajo = useConfigTrabajo()
  // El cromo abierto: de qué ejercicio y en qué hueco de la parte está (para cambiarlo desde él).
  const [cromo, setCromo] = useState<{ id: string, ei: number, cambia: boolean } | null>(null)
  /** El rosco abierto (tocando la foto): de qué ejercicio. */
  const [rosco, setRosco] = useState<number | null>(null)
  /* REVISAR UN EJERCICIO (cualquier nivel): si en sala se ve que está mal, se apunta qué
     y queda como tarea del equipo en «Hoy»; desde ahí se va a su torno a arreglarlo. */
  const [revisar, setRevisar] = useState<{ id: string, nombre: string } | null>(null)
  const [notaRev, setNotaRev] = useState('')
  const [guardandoRev, setGuardandoRev] = useState(false)
  async function guardarRevision() {
    if (!revisar || !notaRev.trim()) return
    setGuardandoRev(true)
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('tareas').insert({ titulo: `Revisar «${revisar.nombre}»: ${notaRev.trim()}`,
      ejercicio_id: revisar.id, creada_por: u.user?.id || null, asignado_a: null, completada: false })
    setGuardandoRev(false)
    if (error) { alert('No se ha podido guardar: ' + error.message); return }
    setRevisar(null)
  }
  const grupos: { g: string, items: any[] }[] = []
  ejercicios.forEach((o: any) => {
    const g = superserie ? (o.ej.grupo || 'A') : ''
    const ya = grupos.find(x => x.g === g)
    if (ya) ya.items.push(o); else grupos.push({ g, items: [o] })
  })
  grupos.sort((a, b) => a.g.localeCompare(b.g))

  return (
    <div style={{ marginBottom: 14, paddingLeft: 14 }}>
      {revisar && (
        <Velo titulo="Revisar el ejercicio" sub={revisar.nombre} onCerrar={() => setRevisar(null)}>
          <div className="gc-lbl">¿Qué está mal?</div>
          <textarea className="input" autoFocus value={notaRev} onChange={e => setNotaRev(e.target.value)} rows={3}
            placeholder="Ej.: la foto no es este ejercicio, se mide en segundos, falta la variante…" style={{ width: '100%', resize: 'vertical' }}/>
          <div className="gc-nota">Queda como tarea del equipo en «Hoy».</div>
          <div className="gc-pie"><button className="btn btn-p btn-sm" disabled={!notaRev.trim() || guardandoRev} onClick={guardarRevision}>
            {guardandoRev ? 'Guardando…' : 'Guardar'}</button></div>
        </Velo>
      )}
      {/* EL ROSCO DEL EJERCICIO: todo lo que antes iba en chapas sobre la foto. */}
      {rosco != null && (() => {
        const o = ejercicios.find((x: any) => x.ei === rosco); if (!o) return null
        const ej = o.ej, ei = o.ei
        return <RoscoEjercicio ej={ej} ei={ei} pacienteId={pacienteId} noLoHizo={noHechos.includes(ei)}
          itemMarcado={itemMarcado} onToggle={(ii: number) => toggleItem(pacienteId, ei, ii)} onTodos={(v: boolean) => marcarTodosItems(pacienteId, ei, v)}
          objetivosLib={objetivosLib} objsPac={objsPac}
          onObjetivo={toggleObjetivo ? (oid: string) => toggleObjetivo(pacienteId, oid, ej.ejercicio_id, ej.nombre) : undefined}
          setComent={setComent}
          onNoHecho={onNoHecho ? () => onNoHecho(ei) : undefined}
          onCambiar={onSustituir ? () => onSustituir(ei) : undefined}
          onMaterial={setMaterial ? (c: string | null, m: string | null) => setMaterial(pacienteId, ei, c, m) : undefined}
          onVer={ej.ejercicio_id ? () => setCromo({ id: ej.ejercicio_id, ei, cambia: !ej.guardado }) : undefined}
          onRevisar={ej.ejercicio_id ? () => { setRevisar({ id: ej.ejercicio_id, nombre: ej.nombre }); setNotaRev('') } : undefined}
          onCerrar={() => setRosco(null)}/>
      })()}
      {/* El 3D del cromo, como se va a hacer HOY: lado, ejecución y agarre de este ejercicio en
          la clase (lo cambiado en el taller manda sobre lo de la sesión). */}
      {cromo && <CromoDeId id={cromo.id} paciente={paciente || null} onCerrar={() => setCromo(null)}
        prescripcion={(() => { const e = ejercicios.find((x: any) => x.ei === cromo.ei)?.ej; return e ? { lado: e.lado || e.plan?.lado, regimen: e.regimen || e.plan?.regimen, agarre: e.agarre || e.plan?.agarre } : null })()}
        onUsar={cromo.cambia && onCambiarA ? (nuevo: any) => { onCambiarA(cromo.ei, nuevo); setCromo(null) } : undefined}/>}
      {grupos.map(gr => (
      <div key={gr.g || '-'} style={{ marginBottom: superserie ? 14 : 0 }}>
      {superserie && (
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--gd)', marginBottom: 6 }}>Grupo {gr.g}</div>
      )}
      <div style={{ display: 'grid', gap: 9,
        gridTemplateColumns: `repeat(auto-fill, minmax(${desplegar ? 290 : 170}px, 1fr))` }}>

        {gr.items.map(({ ej, ei }: any) => {
          // LIGADO A SU MOMENTO: las operaciones que ahora le importan son las de su momento
          // (postoperatorio…), y el propio momento («Embarazo») puede tener su ficha en Clínico.
          const deMomento = paciente?.momento ? [{ nombre: paciente.momento }, ...((paciente.momento_cosas || []) as any[]).filter((c: any) => c.tipo === 'operacion')] : []
          const avisos = avisosDeCondiciones({ molestias, patologias, operaciones: deMomento }, etiquetas, ej.etiquetas || [], ej.anatomia?.acc)
          /* LA CAPACIDAD, SEGUN LO QUE DE VERDAD HACE. Prescribiste
             fuerza-resistencia, pero si acaba haciendo 25 repeticiones esta
             estimulando otra cosa y la etiqueta tiene que decirlo. Lo
             planificado se guarda como punto de partida en la chapa. */
          const reps = (ej.series || []).map((x: any) => parseInt(String(x?.reps || '')))
            .filter((n: number) => Number.isFinite(n) && n > 0)
          const mediaReps = reps.length > 0
            ? Math.round(reps.reduce((a: number, b: number) => a + b, 0) / reps.length) : null
          const capReal = mediaReps != null ? capacidadPorReps(mediaReps) : ''
          const capPlan = ej.plan?.capacidad || ''
          const capacidad = capReal || capPlan
          const cambiada = capReal !== '' && capPlan !== '' && capReal !== capPlan
          const noLoHizo = noHechos.includes(ei)
          const hayRegimen = !!(ej.regimen || ej.plan?.regimen)
          // Reps o segundos: solo en ejercicios que se cuentan por reps o por tiempo (no metros).
          const volCambiable = ['reps', 'segundos'].includes(partesMedida(ej.tipo_medida).volumen)
          const porSeg = camposDelEjercicio(ej, ejecucionPorTiempo(cfgTrabajo, String(ej.regimen || ej.plan?.regimen || '').toLowerCase())).includes('segundos')
          // LOS AGARRES QUE ADMITE (sus etiquetas de agarre). Con uno solo no hay nada que
          // elegir (el curl invertido es prono, el martillo neutro): no sale.
          const agarres = agarresDe(etiquetas, ej.etiquetas || [])
          const franjaCambiada = cambiadoHoy(ej, 'lado', 'Bilateral') || (agarres.length > 1 && !!ej.plan?.agarre && cambiadoHoy(ej, 'agarre')) || (hayRegimen && cambiadoHoy(ej, 'regimen')) || !!ej.volumenHoy
          const pe = ej.pos != null ? peDe(ej.pos) : null
          const cogida = arrastra?.pos === ej.pos, destino = arrastra && arrastra.sobre === pe && !cogida
          return (
            <div key={ei} data-pe={ordenando && pe != null ? pe : undefined}
              onPointerDown={ordenando && onMoverA && ej.pos != null ? e => {
                if ((e.target as HTMLElement).closest('button')) return
                ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setArrastra({ pos: ej.pos, sobre: pe })
              } : undefined}
              onPointerMove={arrastra && cogida ? e => { const s = tarjetaBajo(e.clientX, e.clientY); if (s !== arrastra.sobre) setArrastra({ ...arrastra, sobre: s }) } : undefined}
              onPointerUp={arrastra && cogida ? async e => {
                const s = tarjetaBajo(e.clientX, e.clientY); setArrastra(null)
                if (s != null && s !== pe) { setMoviendo(true); await onMoverA(ej.pos, s); setMoviendo(false) }
              } : undefined}
              onPointerCancel={() => setArrastra(null)}
              style={{ textAlign: 'center', ...(ordenando ? { cursor: cogida ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none',
                opacity: cogida ? .45 : 1, outline: destino ? '3px dashed var(--g)' : 'none', outlineOffset: 3, borderRadius: 12,
                transition: 'opacity .1s' } : {}) }}>
              {/* CÓMO SE HACE, EN LA CABEZA DE LA TARJETA. En píldoras pequeñas, junto a la
                  capacidad, la lateralidad y la ejecución no se distinguían (lo vio Mario en
                  sala). Una franja que se lee de lejos: verde si es lo del plan, ámbar si hoy
                  se ha cambiado. Cada palabra se toca para cambiarla solo para hoy. */}
              <div data-guia="taller-franja" style={{ background: franjaCambiada ? 'var(--amb)' : 'var(--gd)', color: '#fff', borderRadius: '12px 12px 0 0',
                padding: '5px 8px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 7, flexWrap: 'wrap',
                opacity: noLoHizo ? .35 : 1 }}>
                <PildoraRegimen texto ej={ej} campo="lado" opciones={LADOS} defecto="Bilateral" titulo="Lateralidad hoy"
                  onCambio={setLado ? (v: string) => setLado(pacienteId, ei, v) : undefined}/>
                {/* EL AGARRE, como el lado: el planificado o el de la última vez, y se cambia
                    solo para hoy. Sin elegir, «+ agarre». */}
                {agarres.length > 1 && <>
                  <span style={{ opacity: .7 }}>·</span>
                  <PildoraRegimen texto ej={ej} campo="agarre" opciones={agarres} titulo="Agarre hoy" vacio="+ agarre"
                    onCambio={setAgarre ? (v: string) => setAgarre(pacienteId, ei, v) : undefined}/>
                </>}
                {/* Sin régimen en el plan también se puede poner (isométrico, excéntrico…):
                    antes, si la sesión no lo traía, no había dónde marcarlo. */}
                {(hayRegimen || setRegimen) && <>
                  <span style={{ opacity: .7 }}>·</span>
                  <PildoraRegimen texto ej={ej} vacio="+ ejecución" opciones={ejecucionesPara(cfgTrabajo, ej._anat?.trabajo)} onCambio={setRegimen ? (v: string) => setRegimen(pacienteId, ei, v) : undefined}/>
                </>}
                {/* REPS O SEGUNDOS, CON UN TOQUE. Queda para este paciente: la próxima vez
                    sale como se apuntó hoy. */}
                {volCambiable && <>
                  <span style={{ opacity: .7 }}>·</span>
                  {setVolumen
                    ? <button type="button" title="Cambiar entre repeticiones y segundos (para este paciente)"
                        onClick={() => setVolumen(pacienteId, ei, porSeg ? 'reps' : 'segundos')}
                        style={{ background: 'none', border: 'none', color: 'inherit', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, letterSpacing: .4, textTransform: 'uppercase',
                          cursor: 'pointer', padding: 0, textDecoration: 'underline dotted', textUnderlineOffset: 3 }}>
                        {porSeg ? 'seg' : 'reps'}</button>
                    : <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: .4, textTransform: 'uppercase' }}>{porSeg ? 'seg' : 'reps'}</span>}
                </>}
              </div>
              {/* LA FOTO, SIN MARCO Y LLENANDO. Con `contain` y un borde quedaba
                  una imagen pequeña dentro de un rectangulo, que es justo lo que
                  no queremos: manda la imagen. */}
              {/* NO LO HIZO: la foto se apaga y el nombre se tacha. Lo normal es hacerlo
                  todo, asi que es lo unico que se marca y tiene que verse de lejos. */}
              {/* DESPLEGADO: las series salen a la izquierda de la foto (filtro del taller). */}
              <div style={desplegar ? { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 } : undefined}>
              {desplegar && <CasillaSeries desplegado pacienteId={pacienteId} ej={ej} ei={ei}
                mutarSerie={mutarSerie} desmarcarEj={desmarcarEj} addSerie={addSerie} quitarSerie={quitarSerie}/>}
              {/* Desplegado: la foto, SIEMPRE del mismo tamaño (un 42 % de la tarjeta), tenga las
                  series una columna (seg) o dos (goma y reps); si no, unas salían grandes y otras pequeñas. */}
              <div style={{ position: 'relative', display: 'block', ...(desplegar ? { flex: '0 0 42%', width: '42%', minWidth: 0, marginLeft: 'auto' } : {}) }}>
                {/* ORDENANDO: flechas grandes encima de la foto para moverlo antes o después. */}
                {ordenando && onMover && ej.pos != null && (() => {
                  const pe = Number(String(ej.pos).split('.')[1]), n = ejercicios.length
                  const flecha = (dir: -1 | 1, txt: string, off: boolean) => (
                    <button type="button" disabled={off || moviendo} title={dir < 0 ? 'Antes' : 'Después'}
                      onClick={async e => { e.stopPropagation(); setMoviendo(true); await onMover(ej.pos, dir); setMoviendo(false) }}
                      style={{ width: 44, height: 44, borderRadius: '50%', border: 0, fontSize: 20, cursor: off ? 'default' : 'pointer',
                        background: off ? 'rgba(255,255,255,.4)' : '#fff', color: 'var(--gd)', boxShadow: '0 2px 8px rgba(0,0,0,.18)', opacity: off ? .5 : 1 }}>{txt}</button>)
                  return (
                    <div style={{ position: 'absolute', inset: 0, zIndex: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14,
                      background: 'rgba(38,40,37,.25)', borderRadius: '0 0 12px 12px' }}>
                      {flecha(-1, '‹', pe <= 0)}{flecha(1, '›', pe >= n - 1)}
                    </div>)
                })()}
                {/* Se apaga solo la foto: la chapa de "no lo hizo" tiene que seguir viva
                    para poder deshacerlo. */}
                {/* TOCAR LA FOTO ABRE SU ROSCO (RoscoEjercicio): bien hecho, feedbacks, notas,
                    gráfica, no lo hizo y cambiar. El cromo, en el centro del rosco. */}
                <div data-guia="taller-rosco" onClick={() => { if (!ordenando) setRosco(ei) }} title="Abrir su rosco"
                  style={{ opacity: noLoHizo ? .35 : 1, transition: 'opacity .15s', borderRadius: '0 0 12px 12px', cursor: 'pointer',
                  overflow: 'hidden', boxShadow: '0 2px 10px rgba(38,40,37,.10)' }}>
                {/* Su foto, o la figura con sus músculos, o el icono. */}
                <ImagenEjercicio insignias={false} src={ej.imagen_url} ejercicioId={ej.ejercicio_id} etiquetasEj={ej.etiquetas?.length ? ej.etiquetas : undefined}
                  radio={0} icono={34} alt={ej.nombre}/>
                </div>
                {/* SOBRE LA FOTO SOLO DOS SEÑALES (no se tocan: la foto abre el rosco).
                    Arriba a la izquierda, cuántas cosas hace bien; a la derecha, un punto
                    ámbar si tiene algo anotado. Y si no lo hizo, la chapa para deshacerlo. */}
                {(() => {
                  const its = ej.items || []
                  const nb = its.filter((it: any, ii: number) => itemMarcado(ej.items_evaluados, typeof it === 'string' ? it : it?.texto, ii)).length
                  // Con nota de la sesión, de hoy O DE OTROS DÍAS (las últimas que se le anotaron):
                  // antes solo se veía el día que se ponía y al siguiente ya no avisaba.
                  const notas = String(ej.plan?.nota || '').trim() !== '' || String(ej.comentario || '').trim() !== '' || (ej.comentarios || []).length > 0
                  return <>
                    {its.length > 0 && <span title="Cosas que hace bien" style={{ ...chapa({ left: 5, top: 5, cursor: 'pointer', pointerEvents: 'none' }),
                      ...(nb === its.length ? { background: 'var(--gd)', color: '#fff' } : nb > 0 ? { background: 'var(--amb)', color: '#fff' } : { background: 'var(--w)', color: 'var(--gr)' }) }}>
                      {nb}/{its.length}</span>}
                    {notas && <span title="Tiene algo anotado" style={{ ...chapa({ right: 5, top: 5, minWidth: 0, width: 14, height: 14, padding: 0, pointerEvents: 'none' }), background: 'var(--amb)' }}/>}
                    {noLoHizo && onNoHecho && <button type="button" onClick={e => { e.stopPropagation(); onNoHecho(ei) }} title="No lo hizo · pulsa para deshacer"
                      style={chapa({ left: '50%', top: '42%', transform: 'translateX(-50%)', background: 'var(--gr)', color: '#fff', fontSize: 11.5, padding: '0 10px' })}>No lo hizo ↺</button>}
                  </>
                })()}
                {!desplegar && <CasillaSeries pacienteId={pacienteId} ej={ej} ei={ei}
                  mutarSerie={mutarSerie} desmarcarEj={desmarcarEj} addSerie={addSerie} quitarSerie={quitarSerie}/>}
              </div>
              </div>

              <div style={{ fontSize: 12, marginTop: 7, lineHeight: 1.3 }}>
                {/* La letra solo significa algo si la parte es superserie. */}
                {/* Sin letra puesta, es del grupo A (así se agrupan): se dice también. */}
                {superserie && (
                  <span style={{ fontSize: 10.5, fontWeight: 700, padding: '1px 6px', borderRadius: 5,
                    background: 'var(--gl)', color: 'var(--gd)', marginRight: 5 }}>{ej.grupo || 'A'}</span>
                )}
                <span style={{ textDecoration: noLoHizo ? 'line-through' : 'none', color: noLoHizo ? 'var(--grl)' : undefined }}>{ej.nombre}</span>
                {ej.guardado && !noLoHizo && <span style={{ color: 'var(--g)', marginLeft: 4 }}>✓</span>}
              </div>
              {/* YA NO ESTÁ EN LA BIBLIOTECA (se borró o se fusionó): se dice y, al tocar, se
                  cambia por otro de los parecidos. Al cambiarlo para siempre sale de su sesión. */}
              {ej._perdido && (
                <div onClick={onSustituir ? () => onSustituir(ei) : undefined}
                  title={onSustituir ? 'Toca para cambiarlo por otro' : undefined}
                  style={{ fontSize: 11, color: 'var(--red)', marginTop: 3, lineHeight: 1.35, cursor: onSustituir ? 'pointer' : 'default' }}>
                  ⚠ Este ejercicio ya no está en la biblioteca: se cambió o se fusionó con otro.{onSustituir ? <b> Toca para cambiarlo.</b> : ''}
                </div>
              )}
              {/* HA CAMBIADO ALGO PRINCIPAL desde que se puso en la sesión (cómo se mide). */}
              {!ej._perdido && ej._cambio && (
                <div style={{ fontSize: 11, color: '#8A6410', marginTop: 3, lineHeight: 1.35 }}>⚠ Este ejercicio ha cambiado: {ej._cambio}.
                  {/* Y SE PUEDE CAMBIAR: pasa su sesión a como está en la biblioteca. */}
                  {onAceptarMedida && ej._tipoBib && ej.pos != null && (
                    <button type="button" disabled={!!cambiandoMedida} onClick={async e => {
                        e.stopPropagation(); setCambiandoMedida(String(ej.pos))
                        try { await onAceptarMedida(String(ej.pos), ej._tipoBib, ej.nombre) } finally { setCambiandoMedida(null) }
                      }}
                      style={{ display: 'block', margin: '5px auto 0', fontFamily: 'inherit', fontSize: 11.5, fontWeight: 600, padding: '4px 10px', borderRadius: 99,
                        border: '1.5px solid #C99A2E', background: '#FFF6DF', color: '#7A5800', cursor: cambiandoMedida ? 'default' : 'pointer' }}>
                      {cambiandoMedida === String(ej.pos) ? 'Cambiando…' : `Medirlo ${ej._cargaBib} en su sesión`}
                    </button>
                  )}
                </div>
              )}
              {/* EL MATERIAL DE HOY, si no es el de la biblioteca (rosco › Material). */}
              {(ej.carga || ej.material) && (
                <div style={{ fontSize: 11, color: '#8A6410', marginTop: 2 }}>
                  {[ej.carga === 'kg' ? 'con peso' : ej.carga === 'banda' ? 'con goma' : ej.carga === 'corporal' ? 'sin carga' : '', ej.material].filter(Boolean).join(' · ')}
                </div>
              )}
              {ej.propuesta && <ChipPropuesta p={ej.propuesta}/>}
              {/* REPETIDO EN LA SEMANA: ya lo hizo otro día o lo tiene en otra cita. Solo
                  avisa (lib/repetidosSemana). Debajo del nombre y no sobre la foto: abajo de
                  la foto ya van las series y la ejecución, y se montaban encima. */}
              {repetidos[ej.ejercicio_id] && (
                <div title={repetidos[ej.ejercicio_id].detalle.join('\n')}
                  style={{ fontSize: 11, color: '#8A6410', marginTop: 2 }}>↻ {repetidos[ej.ejercicio_id].corto}</div>
              )}
              {arreglar && ej.ejercicio_id && onMedida && <div><MedidaRapida tipo={ej.tipo_medida} nombre={ej.nombre} onCambio={(t: string) => onMedida(ej.ejercicio_id, t)}/></div>}
              {/* PARA QUÉ ES. Los objetivos que trabaja este ejercicio, como se dejó en la
                  sesión: que en sala se vea para qué sirve lo que se está haciendo. */}
              <ObjetivosEj ids={ej.objetivos || []} objetivosLib={objetivosLib}/>
              {/* CAMBIADO HOY. Se dice de que se cambio: el plan sigue diciendo el otro. */}
              {/* ANTES ERA… (23 dic): la foto en miniatura y el nombre del de antes; «↺» para volver a él. */}
              {ej.sustituye && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', marginTop: 4, padding: '3px 6px', borderRadius: 8, background: '#FFF6DF', border: '1px solid #F0D9A0' }}>
                  {ej.sustituyeImg ? <img src={ej.sustituyeImg} alt="" style={{ width: 26, height: 26, borderRadius: 5, objectFit: 'cover', opacity: .8, flexShrink: 0 }}/> : null}
                  <span style={{ fontSize: 10.5, color: '#8A6410', lineHeight: 1.2, textAlign: 'left' }}>{ej.varianteHoy ? '↻ Variante de hoy' : 'Cambiado hoy'}<br/>antes: <b>{ej.sustituye}</b></span>
                  {/* ↺: otra parecida (si no te gusta) o volver al de antes (23 dic). */}
                  {(onVolver || onSustituir) && <span style={{ display: 'flex', flexDirection: 'column', gap: 3, flexShrink: 0 }}>
                    {onSustituir && <button type="button" title="Otro parecido" onClick={e => { e.stopPropagation(); onSustituir(ei) }}
                      style={{ border: '1px solid #C99A2E', background: '#fff', color: '#7A5800', borderRadius: 99, fontSize: 10.5, fontWeight: 700, padding: '2px 8px', cursor: 'pointer', fontFamily: 'inherit' }}>Otro</button>}
                    {onVolver && <button type="button" title={`Volver a ${ej.sustituye}`} onClick={e => { e.stopPropagation(); onVolver(ei) }}
                      style={{ border: '1px solid #C99A2E', background: '#fff', color: '#7A5800', borderRadius: 99, fontSize: 10.5, fontWeight: 700, padding: '2px 8px', cursor: 'pointer', fontFamily: 'inherit' }}>↺ Volver</button>}
                  </span>}
                </div>
              )}
              {/* LA VARIANTE SE LEE. En 8px y gris claro pasaba por una etiqueta
                  cualquiera, y es lo que distingue este ejercicio de otro: a una
                  pierna no es lo mismo que a dos. */}
              {ej.variante && (
                <div style={{ fontSize: 11.5, marginTop: 3, color: 'var(--gd)', fontWeight: 500,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Ic name="etiqueta" size={11}/> {ej.variante}
                </div>
              )}
              {/* COMO SE HACE Y PARA QUE. Regimen -concentrico, isometrico,
                  excentrico- y capacidad -fuerza, fuerza resistencia, maxima-.
                  Estaban en el plan y no llegaban a la sala, que es donde hay que
                  saberlos. Mismos colores que en el editor de la sesion. */}
              {(
                <div style={{ display: 'flex', justifyContent: 'center', gap: 4, flexWrap: 'wrap',
                  marginTop: 4 }}>
                  {/* EL REGIMEN SE PUEDE CAMBIAR EN LA SALA. No sale de ningun
                      numero: si hoy lo hace excentrico, solo lo sabes mirandolo.
                      Se guarda con el registro de hoy, no toca la sesion. */}
                  {/* Régimen y lateralidad van en la franja de arriba. */}
                  {capacidad && (
                    <span title={cambiada
                      ? `Planificado: ${capPlan} · está haciendo ${mediaReps} repeticiones`
                      : 'Capacidad'}
                      style={{ fontSize: 10.5, padding: '2px 9px', borderRadius: 99,
                        border: '1px solid var(--amb)',
                        color: cambiada ? '#fff' : '#7A5800',
                        background: cambiada ? 'var(--amb)' : 'var(--w)' }}>
                      {capacidad}
                    </span>
                  )}
                </div>
              )}
              {/* Solo el texto, sin recuadro: el color ya dice de donde viene
                  -rojo la patologia, ambar la molestia- y el rectangulo pesaba
                  mas que el aviso. */}
              {avisos.map((a: any, k: number) => (
                <div key={k} style={{ fontSize: 10, lineHeight: 1.4, marginTop: 4, textAlign: 'left',
                  color: a.clase === 'patologia' || a.clase === 'evitar' ? 'var(--rj, #B4544F)' : '#7A5800' }}>
                  ⚠ <b style={{ fontWeight: 600 }}>{tituloAviso(a)}</b>{a.nota && a.clase !== 'evitar' ? ' — ' + a.nota : ''}
                </div>
              ))}
            </div>
          )
        })}
      </div>
      </div>
      ))}
    </div>
  )
}


/**
 * LOS OBJETIVOS DE UN EJERCICIO, PLEGADOS. Con tres o cuatro por ejercicio la tarjeta
 * se alargaba el doble y la rejilla dejaba de leerse. Sale el primero con su nombre y
 * un "+N"; pulsando se ven todos.
 */
function ObjetivosEj({ ids, objetivosLib }: { ids: string[], objetivosLib: any[] }) {
  const [abierto, setAbierto] = useState(false)
  const objs = ids.map(id => (objetivosLib || []).find((x: any) => x.id === id)).filter(Boolean)
  if (objs.length === 0) return null
  const vistos = abierto ? objs : objs.slice(0, 1)
  const resto = objs.length - 1
  const pastilla = (o: any) => (
    <span key={o.id} title={o.nombre}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%',
        padding: '1px 7px 1px 1px', borderRadius: 99, background: 'var(--gl)',
        border: '1px solid var(--gm)', fontSize: 10, color: 'var(--gd)' }}>
      <span style={{ lineHeight: 0, flexShrink: 0, transform: 'scale(.75)', margin: '-3px -3px' }}>
        <MonedaObjetivo objetivo={o} tam="mini" titulo="" />
      </span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.nombre}</span>
    </span>
  )
  return (
    <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
      {vistos.map(pastilla)}
      {resto > 0 && (
        <button type="button" onClick={e => { e.stopPropagation(); setAbierto(v => !v) }}
          title={abierto ? 'Ver menos' : objs.slice(1).map((o: any) => o.nombre).join(' · ')}
          style={{ fontFamily: 'inherit', fontSize: 10, padding: '1px 8px', borderRadius: 99, cursor: 'pointer',
            border: '1px solid var(--gm)', background: 'var(--w)', color: 'var(--gd)', fontWeight: 600 }}>
          {abierto ? 'menos' : `+${resto}`}
        </button>
      )}
    </div>
  )
}


/**
 * COMO SE MIDE, desde la sala ("Arreglar ejercicios"): una pastilla con lo que hay
 * ahora y, al tocarla, el mismo panel que en el torno. Cambia la base del ejercicio.
 */
export function MedidaRapida({ tipo, nombre, onCambio }: { tipo?: string, nombre?: string, onCambio: (t: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  return (<>
    <button type="button" onClick={() => setAbierto(true)} title="Cambiar cómo se mide (en la biblioteca)"
      style={{ marginTop: 6, fontFamily: 'inherit', fontSize: 11.5, padding: '4px 10px', borderRadius: 99, cursor: 'pointer',
        border: '1.5px dashed var(--amb)', background: 'var(--ambl)', color: '#7A5800', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <Ic name="regla" size={12}/> {nombreMedida(tipo)}
    </button>
    {abierto && createPortal(
      <div className="modal-bg" style={{ zIndex: 160 }} onClick={e => { if (e.target === e.currentTarget) setAbierto(false) }}>
        <div style={{ width: 'min(520px, 94vw)', background: '#fff', borderRadius: 22, boxShadow: '0 18px 50px rgba(38,40,37,.22)', overflow: 'hidden', textAlign: 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px', boxShadow: '0 6px 10px -8px rgba(38,40,37,.18)' }}>
            <span style={{ color: 'var(--g)', lineHeight: 0 }}><Ic name="regla" size={20}/></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 17, display: 'block' }}>Cómo se mide</span>
              {nombre && <span style={{ fontSize: 12, color: 'var(--grl)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nombre} · se cambia en la biblioteca</span>}
            </span>
            <button className="btn btn-p btn-sm" onClick={() => setAbierto(false)}>Hecho</button>
          </div>
          <div style={{ padding: '16px 20px 20px', background: 'var(--bl)' }}>
            <ElegirMedida tipo={tipo || 'peso_reps'} onCambio={onCambio}/>
          </div>
        </div>
      </div>, document.body)}
  </>)
}

/** "▲ +3 % · creciente" bajo el ejercicio: la carga de partida viene del plan, no solo de la ultima vez. */
export function ChipPropuesta({ p }: { p: any }) {
  const sube = p.tipo === 'sube' && !/no sube/.test(p.motivo)
  return (
    <div title={`Propuesta de hoy: ${p.motivo}. Cámbiala si no te vale.`}
      style={{ fontSize: 11.5, marginTop: 3, color: sube ? '#3F6E2E' : '#8A6410', fontWeight: 600 }}>
      {/no sube/.test(p.motivo) ? '■' : sube ? '▲' : '▼'} {/no sube/.test(p.motivo) ? '' : `${p.pct > 0 ? '+' : ''}${String(p.pct).replace('.', ',')} % · `}{p.motivo}
    </div>
  )
}
