'use client'
import { useEffect, useState } from 'react'
import { Ic } from '@/lib/icons'
import { supabase } from '@/lib/supabase'
import { numSes,
  type BonoSesiones, estadoDe, LBL_ESTADO, COLOR_ESTADO, resumenDe, UMBRAL_POCAS, bonosDe,
  ESTADOS_QUE_GASTAN, ESTADO_RESERVA, cambiarInicioBono, quitarCitaDeBono, ponerCitaEnBono, citasSinBono, proximaSinBono, esBonoIndividual } from '@/lib/bonoSesiones'
import { aISO } from '@/lib/fechas'

// Cuántas sesiones le quedan de un bono. Se pinta donde haga falta: la ficha del
// paciente, la lista y el panel de la agenda.
//
// Los números vienen ya calculados de `v_bonos_sesiones`, que los cuenta desde
// las citas. Este componente no suma ni resta nada: si lo hiciera, sería una
// segunda forma de contar el consumo y acabaría discrepando de la primera.

export default function SesionesBono({ bono, nombre, compacto, plegado, onRenovar, onRetirar, onCambio }: {
  bono: BonoSesiones
  nombre?: string
  compacto?: boolean
  /** Renovar: crea otro bono igual y abre el cobro. Solo aparece si se acabó. */
  onRenovar?: (bono: BonoSesiones, inicio?: string | null, cobrar?: boolean) => void
  /**
   * Retirar el bono. Solo si no está cobrado; lo comprueba `quitarBono`.
   *
   * Antes esto no existía: la cuota mensual sí se podía retirar y los bonos de sesiones
   * no, así que un bono asignado por error solo se quitaba entrando a la base de datos.
   * Y asignar uno por error es fácil justo cuando no se ven en la ficha, que es como
   * salió esto.
   */
  onRetirar?: (bono: BonoSesiones) => void
  /** Tras cambiar cuándo empezó: hay que releer el bono, sus casillas han cambiado. */
  onCambio?: () => void
  /** Acabado y con otro detrás: sale en una línea, y se abre al tocarla. */
  plegado?: boolean
}) {
  const [abiertoPlegado, setAbiertoPlegado] = useState(false)
  const [cambiandoInicio, setCambiandoInicio] = useState(false)
  const [eligiendoInicio, setEligiendoInicio] = useState<string | null>(null)
  // Renovar y cobrar, o SOLO RENOVAR (el bono nace pendiente y se cobra otro día).
  const [cobrarAlRenovar, setCobrarAlRenovar] = useState(true)
  const [fechaPago, setFechaPago] = useState<string | null>(null)
  async function nuevoInicio(f: string) {
    if (!f || f === bono.fecha_inicio) { setCambiandoInicio(false); return }
    const r = await cambiarInicioBono(bono.bono_id, f)
    setCambiandoInicio(false)
    if (r.ok === false) { alert('No se ha cambiado: ' + r.error); return }
    onCambio?.()
  }
  const [retirando, setRetirando] = useState(false)
  const [citas, setCitas] = useState<{ id: string, fecha: string, estado: string }[]>([])
  // A MANO: la casilla tocada (para sacarla del bono) y la lista de citas sin bono.
  const [tocada, setTocada] = useState<string | null>(null)
  const [eligiendo, setEligiendo] = useState(false)
  const [sueltas, setSueltas] = useState<any[]>([])
  const [ocupado, setOcupado] = useState(false)
  async function abrirElegir() {
    setEligiendo(true); setSueltas(await citasSinBono(bono.paciente_id))
  }
  async function sacar(id: string) {
    setOcupado(true); const r = await quitarCitaDeBono(id); setOcupado(false); setTocada(null)
    if (r.ok === false) { alert('No se ha podido: ' + r.error); return }
    onCambio?.()
  }
  async function meter(id: string) {
    setOcupado(true); const r = await ponerCitaEnBono(id, bono.bono_id); setOcupado(false)
    if (r.ok === false) { alert('No se ha podido: ' + r.error); return }
    setSueltas(l => l.filter(x => x.id !== id)); onCambio?.()
  }
  const [pago, setPago] = useState<'cobrado' | 'impago' | 'pendiente' | null>(null)
  const estado = estadoDe(bono)
  const color = COLOR_ESTADO[estado]
  const total = bono.sesiones_totales || 0
  const gastadas = Math.min(bono.gastadas, total)
  const reservadas = Math.min(bono.reservadas, Math.max(0, total - gastadas))
  const restantes = Math.max(0, bono.restantes)
  const libres = Math.max(0, bono.libres)

  // Las fechas de cada sesion y si esta cobrado. Antes la tarjeta solo tenia
  // numeros sueltos ("3 de 4" dos veces, "1 usadas") y no decia si el bono se
  // habia pagado, asi que habia que ir a Cobros para saberlo. Los NUMEROS siguen
  // saliendo de la vista; las citas solo ponen fecha a cada casilla.
  useEffect(() => {
    if (compacto) return
    let vivo = true
    ;(async () => {
      const [c, vp, bo] = await Promise.all([
        // Con las de pareja «por recuperar»: ocupan su casilla (sql/app-99).
        supabase.from('citas').select('id,fecha,estado,pareja_decision').eq('bono_id', bono.bono_id)
          .or(`estado.in.(${[...ESTADOS_QUE_GASTAN, ESTADO_RESERVA].join(',')}),pareja_decision.eq.por_recuperar`).order('fecha'),
        supabase.from('v_bonos_pago').select('pagado,fecha_cobro').eq('bono_id', bono.bono_id).maybeSingle(),
        supabase.from('bonos').select('estado_pago').eq('id', bono.bono_id).maybeSingle(),
      ])
      if (!vivo) return
      setCitas((c.data || []) as any)
      // Igual que la cuota: cobrado lo dice el cobro, impago lo marca uno a mano.
      setPago(vp.data?.pagado ? 'cobrado' : bo.data?.estado_pago === 'impago' ? 'impago' : 'pendiente')
      setFechaPago(vp.data?.pagado ? (vp.data as any).fecha_cobro || null : null)
    })()
    return () => { vivo = false }
    // Con lo gastado y el inicio en las dependencias: al cambiar cuándo empezó, el
    // bono es el mismo pero sus citas no, y las casillas se quedaban con las de antes
    // ("hecha" sin fecha).
  }, [bono.bono_id, compacto, bono.fecha_inicio, bono.gastadas, bono.reservadas])

  if (compacto) {
    return (
      <span title={resumenDe(bono)} style={{fontSize:10,fontWeight:600,color,whiteSpace:'nowrap'}}>
        {numSes(restantes)}/{total}
      </span>
    )
  }

  // Una casilla por sesion comprada: primero las gastadas, luego las citadas y
  // el resto en blanco. Asi se lee de un vistazo sin interpretar una barra.
  const hechas = citas.filter(c => (ESTADOS_QUE_GASTAN as readonly string[]).includes(c.estado))
  const citadas = citas.filter((c: any) => c.estado === ESTADO_RESERVA || (c.estado === 'cancelada' && c.pareja_decision === 'por_recuperar'))
  const casillas = Array.from({ length: total }, (_, i) => {
    if (i < gastadas) { const c = hechas[i]; return { tipo: 'usada', id: c?.id, fecha: c?.fecha, txt: c?.estado === 'falta' ? 'no vino' : 'hecha' } }
    if (i < gastadas + reservadas) { const c: any = citadas[i - gastadas]
      // BONO DE PAREJA: canceló y su pareja vino. La casilla queda abierta hasta recuperarla.
      if (c?.estado === 'cancelada') return { tipo: 'hueco', id: undefined as string | undefined, fecha: c.fecha, txt: 'por recuperar' }
      return { tipo: 'citada', id: c?.id, fecha: c?.fecha, txt: c?.pareja_decision === 'recupera' ? 'recupera' : 'con cita' } }
    return { tipo: 'libre', id: undefined as string | undefined, fecha: undefined, txt: 'sin cita' }
  })

  // UN BONO YA ACABADO, EN UNA LÍNEA. Con tres o cuatro bonos uno debajo de otro, los
  // gastados ocupaban la ficha entera y tapaban el que está en uso.
  if (plegado && !abiertoPlegado) {
    const desde = citas[0]?.fecha, hasta = citas[citas.length - 1]?.fecha
    return (
      <button type="button" onClick={() => setAbiertoPlegado(true)} title="Ver el bono entero"
        style={{display:'flex',alignItems:'center',gap:10,width:'100%',textAlign:'left',border:'1px solid var(--bd)',borderRadius:10,
          padding:'8px 13px',background:'var(--bl)',cursor:'pointer',fontFamily:'inherit',fontSize:12.5,color:'var(--gr)'}}>
        <span style={{color:'var(--n)',fontWeight:500}}>{nombre || 'Bono de sesiones'}</span>
        <span>{desde ? `${fechaCorta(desde)}${hasta && hasta !== desde ? ' – ' + fechaCorta(hasta) : ''}` : ''}</span>
        <span>· {numSes(gastadas)} de {total} {estado === 'caducado' ? '· caducado' : 'gastadas'}</span>
        <span style={{flex:1}}/>
        {pago && <span style={{fontSize:11,color:pago==='cobrado'?'var(--gd)':pago==='impago'?'var(--red)':'#8A6410'}}>
          {pago==='cobrado'?'Cobrado':pago==='impago'?'Impago':'Sin cobrar'}</span>}
        <span style={{color:'var(--g)'}}>▾</span>
      </button>
    )
  }

  const ses = (n: number) => `${n} ${n === 1 ? 'sesión' : 'sesiones'}`
  const frase = restantes <= 0
    ? <>Ha gastado las <b>{total}</b> sesiones.</>
    : reservadas <= 0
      ? <>Le quedan <b>{ses(restantes)}</b>, ninguna con cita.</>
      : libres <= 0
        ? <>Le quedan <b>{ses(restantes)}</b> y {restantes === 1 ? 'ya tiene cita' : 'todas tienen cita'}.</>
        : <>Le quedan <b>{ses(restantes)}</b>: {reservadas === 1 ? 'una ya tiene cita' : `${reservadas} ya tienen cita`} y <b>{libres === 1 ? '1 está sin citar' : `${libres} están sin citar`}</b>.</>

  const semanas = bono.caduca && !bono.caducado
    ? Math.round((new Date(bono.caduca + 'T12:00:00').getTime() - Date.now()) / (7 * 864e5)) : null

  const PILL: Record<string, [string, string, string]> = {
    cobrado: ['Cobrado', 'var(--gl)', 'var(--gd)'],
    pendiente: ['Sin cobrar', 'var(--ambl)', '#8A6410'],
    impago: ['Impago', 'var(--redl)', 'var(--red)'],
  }

  return (
    <div style={{border:`1px solid ${estado==='ok'?'var(--bd)':color}`,borderRadius:10,padding:'13px 15px',
                 background: estado==='ok' ? 'var(--w)' : estado==='pocas' ? 'var(--ambl)' : 'var(--redl)'}}>
      <div style={{display:'flex',alignItems:'flex-start',gap:10}}>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:14,fontWeight:500,color:'var(--n)'}}>{nombre || 'Bono de sesiones'}
            {plegado && <button type="button" onClick={() => setAbiertoPlegado(false)} style={{marginLeft:8,border:'none',background:'none',color:'var(--g)',cursor:'pointer',fontSize:12}}>▴ plegar</button>}
          </div>
          <div style={{fontSize:11.5,color:'var(--gr)',marginTop:2}}>
            {/* EMPEZÓ EL: se puede cambiar. Si el bono se creó después de la primera
                clase, se pone aquí el día de esa clase y la recoge. */}
            {cambiandoInicio
              ? <input type="date" className="input" autoFocus defaultValue={bono.fecha_inicio || ''}
                  onBlur={e => nuevoInicio(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') nuevoInicio((e.target as HTMLInputElement).value) }}
                  style={{ width: 'auto', fontSize: 12, padding: '3px 6px' }}/>
              : <button type="button" onClick={() => setCambiandoInicio(true)} title="Cambiar cuándo empezó (recoge las clases desde ese día)"
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 11.5, color: 'var(--gd)', textDecoration: 'underline dotted' }}>
                  {bono.fecha_inicio ? `Empezó el ${fechaCorta(bono.fecha_inicio)}` : 'Poner cuándo empezó'}
                </button>}
            {bono.caduca && ` · ${bono.caducado ? 'caducó' : 'caduca'} el ${fechaCorta(bono.caduca)}`}
          </div>
        </div>
        {pago && (
          <span style={{fontSize:11,padding:'2px 10px',borderRadius:99,whiteSpace:'nowrap',
                        background:PILL[pago][1],color:PILL[pago][2],border:`1px solid ${PILL[pago][2]}55`}}>
            {/* El inicio y el pago son dos fechas: «Pagado el 11 dic» aunque empezara el 4. */}
            {pago === 'cobrado' && fechaPago ? `Pagado el ${fechaCorta(fechaPago)}` : PILL[pago][0]}
          </span>
        )}
      </div>

      <div style={{display:'grid',gridTemplateColumns:`repeat(auto-fill,minmax(64px,1fr))`,gap:6,margin:'14px 0 6px'}}
           aria-label={`Las ${total} sesiones del bono`}>
        {casillas.map((c, i) => (
          <div key={i} onClick={() => c.id && setTocada(tocada === c.id ? null : c.id)} title={c.id ? 'Toca para sacarla de este bono' : undefined}
            style={{borderRadius:7,padding:'8px 4px',textAlign:'center',fontSize:11,lineHeight:1.35,cursor:c.id?'pointer':'default',
            outline: tocada && tocada === c.id ? '2px solid var(--red)' : 'none', outlineOffset: 1,
            border: c.tipo==='usada' ? '1px solid var(--gd)' : c.tipo==='citada' ? '1px solid var(--gm)' : c.tipo==='hueco' ? '1px dashed #8A6410' : '1px dashed var(--bd)',
            background: c.tipo==='usada' ? 'var(--gd)' : c.tipo==='citada' ? 'var(--gl)' : c.tipo==='hueco' ? 'var(--ambl)' : 'var(--w)',
            color: c.tipo==='usada' ? '#fff' : c.tipo==='citada' ? 'var(--gd)' : c.tipo==='hueco' ? '#8A6410' : 'var(--gr)'}}>
            <b style={{display:'block',fontSize:12,fontWeight:600}}>{c.fecha ? fechaCorta(c.fecha) : '—'}</b>{c.txt}
          </div>
        ))}
      </div>
      {/* SACAR UNA CITA DEL BONO: se toca su casilla y se confirma aquí. */}
      {tocada && (() => { const c = citas.find(x => x.id === tocada); return c && (
        <div style={{display:'flex',alignItems:'center',gap:8,margin:'4px 0 8px',fontSize:12,color:'var(--n)'}}>
          <span style={{flex:1}}>¿Sacar la cita del <b>{fechaCorta(c.fecha)}</b> de este bono? Deja de descontar.</span>
          <button className="btn btn-t btn-sm" onClick={() => setTocada(null)}>No</button>
          <button className="btn btn-d btn-sm" disabled={ocupado} onClick={() => sacar(c.id)}>Sacar</button>
        </div>) })()}
      <div style={{fontSize:13,color:'var(--n)',marginTop:4}}>{frase}</div>

      {/* METER UNA CITA: de las suyas que no están en ningún bono. */}
      {!eligiendo ? (
        <button type="button" className="btn btn-s btn-sm" style={{marginTop:8}} onClick={abrirElegir}>
          + Añadir una cita suya a este bono
        </button>
      ) : (
        <div style={{marginTop:8,border:'1px solid var(--bd)',borderRadius:8,padding:8,background:'var(--w)'}}>
          <div style={{display:'flex',alignItems:'center',marginBottom:6}}>
            <span style={{fontSize:12,fontWeight:600,flex:1}}>Sus citas que no están en ningún bono</span>
            <button className="btn btn-t btn-sm" onClick={() => setEligiendo(false)}>Cerrar</button>
          </div>
          {gastadas + reservadas >= total && <div style={{fontSize:11.5,color:'#8A6410',marginBottom:6}}>El bono está lleno: saca antes una cita para meter otra.</div>}
          {sueltas.length === 0 ? <div className="muted" style={{fontSize:12}}>No tiene citas fuera de un bono en los últimos 6 meses.</div> : (
            <div style={{display:'grid',gap:4,maxHeight:220,overflow:'auto'}}>
              {sueltas.map(x => (
                <div key={x.id} style={{display:'flex',alignItems:'center',gap:8,fontSize:12.5}}>
                  <span style={{minWidth:90}}>{fechaCorta(x.fecha)} {String(x.hora||'').slice(0,5)}</span>
                  <span style={{color:'var(--gr)',flex:1}}>{x.estado === 'realizada' ? 'hecha' : x.estado === 'falta' ? 'no vino' : 'con cita'}</span>
                  <button className="btn btn-s btn-sm" disabled={ocupado || gastadas + reservadas >= total} onClick={() => meter(x.id)}>Añadir</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {estado !== 'ok' && (
        <div style={{marginTop:8,paddingTop:8,borderTop:`1px solid ${color}33`,fontSize:11,color,display:'flex',alignItems:'center',gap:5,lineHeight:1.5}}>
          <Ic name="alerta" size={11}/>
          {estado === 'caducado' ? <span><strong>{LBL_ESTADO[estado]}.</strong> Le quedaban {restantes} sin usar. Puedes dejárselas gastar igual: la app avisa, no impide.</span>
           : estado === 'agotado' ? <span><strong>{LBL_ESTADO[estado]}.</strong> Toca ofrecerle uno nuevo.</span>
           : <span>Buen momento para hablar de la renovación.</span>}
        </div>
      )}

      {/* El boton va donde esta el aviso: el momento de renovar es este. Tambien
          sale con "pocas", para renovar ANTES de quedarse a cero. */}
      {onRenovar && estado !== 'ok' && (eligiendoInicio === null ? (() => {
        // ¿CUÁNDO EMPIEZA? Si ya tiene puesta su próxima clase sin bono, se pregunta:
        // hoy, o esa clase (paga hoy por adelantado y el bono empieza allí).
        const renovar = async (cobrar: boolean) => {
          setCobrarAlRenovar(cobrar)
          const prox = await proximaSinBono(bono.paciente_id, esBonoIndividual({ id: bono.tipo, nombre }))
          if (!prox || prox <= aISO(new Date())) { onRenovar(bono, null, cobrar); return }
          setEligiendoInicio(prox)
        }
        return (
          <div style={{display:'flex',gap:6,marginTop:8}}>
            <button className="btn btn-p btn-sm" style={{flex:1}} onClick={()=>renovar(true)}>
              <Ic name="euro" size={12}/> Renovar y cobrar
            </button>
            <button className="btn btn-s btn-sm" style={{flex:1}} title="Crea el bono nuevo sin cobrarlo: queda pendiente y se cobra otro día desde Cobros"
              onClick={()=>renovar(false)}>Solo renovar</button>
          </div>
        )
      })() : (
        <div style={{marginTop:8}}>
          <div style={{fontSize:12,color:'var(--n)',marginBottom:6}}>¿Cuándo empieza el bono nuevo?</div>
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            <button className="btn btn-p btn-sm" style={{flex:1}} onClick={()=>{ const f = eligiendoInicio; setEligiendoInicio(null); onRenovar(bono, f, cobrarAlRenovar) }}>
              En su próxima clase ({fechaCorta(eligiendoInicio)})
            </button>
            <button className="btn btn-s btn-sm" style={{flex:1}} onClick={()=>{ setEligiendoInicio(null); onRenovar(bono, aISO(new Date()), cobrarAlRenovar) }}>Hoy</button>
            <button className="btn btn-t btn-sm" onClick={()=>setEligiendoInicio(null)}>Cancelar</button>
          </div>
        </div>
      ))}

      {/* RETIRAR. Antes era el boton mas grande de la tarjeta y es lo que menos se
          usa; ahora es un enlace en el pie. Pide confirmacion en el sitio y, si el
          bono esta cobrado, lo corta `quitarBono` y explica por que. */}
      <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center',marginTop:12,paddingTop:10,
                   borderTop:'1px solid var(--bd)',fontSize:11.5,color:'var(--grl)'}}>
        {retirando ? (
          <>
            <span style={{color:'var(--gr)',flex:1,lineHeight:1.5}}>
              ¿Retirar este bono? {gastadas > 0
                ? `Ya tiene ${gastadas} ${gastadas===1?'sesión gastada':'sesiones gastadas'}: esas citas se quedarán sin bono al que descontar.`
                : 'No se ha gastado ninguna sesión.'}
            </span>
            <button className="btn btn-t btn-sm" style={{fontSize:10}} onClick={()=>setRetirando(false)}>No</button>
            <button className="btn btn-d btn-sm" style={{fontSize:10}} onClick={()=>{setRetirando(false);onRetirar?.(bono)}}>Sí, retirar</button>
          </>
        ) : (
          <>
            <span>{semanas == null ? (bono.caducado ? 'Caducado' : 'Sin caducidad')
                   : semanas <= 0 ? 'Caduca esta semana' : `Caduca en ${semanas} ${semanas===1?'semana':'semanas'}`}</span>
            <span style={{flex:1}}/>
            {onRetirar && (
              <button type="button" onClick={()=>setRetirando(true)}
                style={{font:'inherit',fontSize:11.5,background:'none',border:'none',color:'var(--gr)',cursor:'pointer',textDecoration:'underline',padding:0}}>
                Retirar bono
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const fechaCorta = (f: string) =>
  new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

/** Aviso corto para cabeceras y listas: solo aparece si hay algo que decir. */
export function AvisoSesiones({ bonos }: { bonos: BonoSesiones[] }) {
  const alerta = bonos.filter(b => estadoDe(b) !== 'ok')
  if (!alerta.length) return null
  const caducados = alerta.filter(b => estadoDe(b) === 'caducado').length
  const agotados = alerta.filter(b => estadoDe(b) === 'agotado').length
  const pocas = alerta.length - caducados - agotados
  const partes = [
    agotados && `${agotados} agotado${agotados>1?'s':''}`,
    caducados && `${caducados} caducado${caducados>1?'s':''}`,
    pocas && `${pocas} con ${UMBRAL_POCAS} o menos`,
  ].filter(Boolean)
  return (
    <span style={{fontSize:9,color:'var(--red)',fontWeight:600,display:'inline-flex',alignItems:'center',gap:3}}>
      <Ic name="alerta" size={10}/> {partes.join(' · ')}
    </span>
  )
}

/**
 * Cuántas sesiones le quedarían al paciente si se crean estas citas.
 *
 * Va DENTRO del modal de nueva cita, no en un aviso posterior: el momento de
 * saber que le quedan dos sesiones y estás citando cuatro es antes de darle a
 * crear, no después. Y avisa, no impide: si quieres citarle de más porque va a
 * renovar, se cita y ya.
 */
export function AvisoBonoEnCita({ pacienteId, nCitas = 1 }: { pacienteId?: string, nCitas?: number }) {
  const [bonos, setBonos] = useState<BonoSesiones[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    if (!pacienteId) { setBonos([]); setError(null); return }
    bonosDe(pacienteId).then(r => {
      if (!vivo) return
      setError(r.ok ? null : r.error)
      setBonos(r.bonos)
    })
    return () => { vivo = false }
  }, [pacienteId])

  // Un fallo de lectura se dice. Callarlo haría creer que no tiene bonos.
  if (error) return (
    <div style={{fontSize:9,color:'var(--red)',marginBottom:8,display:'flex',alignItems:'center',gap:4}}>
      <Ic name="alerta" size={10}/> No se han podido leer sus bonos de sesiones: {error}
    </div>
  )

  // Sin bonos de sesiones no hay nada que decir: viene por cuota mensual.
  const vivos = bonos.filter(b => !b.caducado && b.restantes > 0)
  if (!bonos.length) return null

  const libres = vivos.reduce((s, b) => s + Math.max(0, b.libres), 0)
  const faltan = Math.max(0, nCitas - libres)
  const color = faltan > 0 ? 'var(--amb)' : 'var(--gd)'

  return (
    <div style={{background: faltan>0?'var(--ambl)':'var(--gl)', border:`1px solid ${faltan>0?'var(--amb)':'var(--gm)'}`,
                 borderRadius:'var(--rl)', padding:'8px 11px', marginBottom:8, fontSize:9.5, color, lineHeight:1.6}}>
      <div style={{display:'flex',alignItems:'center',gap:5,fontWeight:600,marginBottom:2}}>
        <Ic name={faltan>0?'alerta':'ok'} size={11}/> Bono de sesiones
      </div>
      {libres > 0
        ? <>Le quedan <strong>{libres}</strong> {libres===1?'sesión':'sesiones'} sin citar. {nCitas>1 && <>Estás creando <strong>{nCitas}</strong>.</>}</>
        : <>No le queda <strong>ninguna sesión</strong> sin citar.</>}
      {faltan > 0 && <> {faltan} {faltan===1?'quedará fuera del bono':'quedarán fuera del bono'} y {faltan===1?'no descontará':'no descontarán'} nada. Se crean igual.</>}
    </div>
  )
}
