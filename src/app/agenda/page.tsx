'use client'
import ApuntarPaciente from '@/components/ApuntarPaciente'
import { Velo } from '@/app/taller/GestionCita'
import { fechasReval, pendientesReval } from '@/lib/revaloracion'
import { useEffect, useRef, useState } from 'react'
import { cambiarEstadoDeCita, moverCita, eliminarCitaDel } from '@/lib/gestionCita'
import { supabase } from '@/lib/supabase'
import { horasDeAgenda } from '@/lib/generarHoras'
import { cargarTurnos } from '@/lib/turnos'
import { Ic } from '@/lib/icons'
import { iconTipoClase, TIPOS_CLASE_FALLBACK, parseTiposClase } from '@/lib/tipos'
import { soloVigentes } from '@/lib/linaje'
import VistaDia from './components/VistaDia'
import VistaSemana from './components/VistaSemana'
import VistaMes from './components/VistaMes'
import ModalNuevaCita from './components/ModalNuevaCita'
import ModalEditarCita from './components/ModalEditarCita'
import ModalEditarCitas from './components/ModalEditarCitas'
import ModalDatosCita from './components/ModalDatosCita'
import ModoClase from '../taller/ModoClase'
import ProgramacionCitas from '@/components/ProgramacionCitas'
import ModalAlertasCita from './components/ModalAlertasCita'
import { avisarGuia } from '@/lib/guiaEventos'
import ModalTareas from './components/ModalTareas'
import AvisoTareas, { esAvisoEquipo } from './components/AvisoTareas'
import { crearCita as crearUnaCita, crearCitas, crearCitasPlan, planDeFechas, planDeFechasAlterno, finDePeriodo, type Periodo } from '@/lib/citas'
import { useRouter } from 'next/navigation'
import { posicionesDeBono } from '@/lib/bonoSesiones'
import { huecosPorRecuperar, recuperarHueco } from '@/lib/parejaBono'
import { hoyISO } from '@/lib/fechas'
import { porRecuperar } from '@/lib/recuperaciones'
import { pacientesAgendables } from '@/lib/estadosPaciente'
import { usePuede } from '@/lib/permisos'
import { LENTES_AGENDA, type LenteAgenda } from '@/lib/lenteAgenda'
import { aforo, ponerAforos } from '@/lib/aforo'
import { ponerHorarioGrupo } from '@/lib/clasesGrupo'

const HORAS = ['08:30','09:30','10:30','11:30','15:30','16:30','17:30','18:30','19:30','20:30','21:30']
const DIAS_SEMANA = ['Lun','Mar','Mié','Jue','Vie','Sáb']

export default function AgendaPage() {
  // NIVEL 1 (lib/permisos): la agenda solo se consulta. Ve las clases y abre el entreno
  // (que es el taller, con sus propios límites), pero no crea, mueve ni borra citas.
  const puedeAg = usePuede()
  const consulta = !puedeAg('editar_agenda')
  const tocaTurnos = puedeAg('turnos')
  const [lente, setLente] = useState<LenteAgenda>('normal')
  useEffect(() => { try { const v = localStorage.getItem('agenda_lente') as LenteAgenda; if (LENTES_AGENDA.some(l => l.k === v)) setLente(v) } catch {} }, [])
  const [vista, setVista] = useState<'dia'|'semana'|'mes'>('dia')
  const [citas, setCitas] = useState<any[]>([])
  const [alertasPaciente, setAlertasPaciente] = useState<any[]>([])
  const [perfiles, setPerfiles] = useState<any[]>([])
  const [turnos, setTurnos] = useState<any[]>([])
  const [userId, setUserId] = useState<string|null>(null)
  const [tareas, setTareas] = useState<any[]>([])
  const [pacientes, setPacientes] = useState<any[]>([])
  const [fecha, setFecha] = useState(hoyISO())
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [modalTareas, setModalTareas] = useState(false)
  const [apuntar, setApuntar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [panelPac, setPanelPac] = useState<any>(null)
  const [panelTab, setPanelTab] = useState<'sesion'|'datos'>('sesion')
  const [sesionDetalle, setSesionDetalle] = useState<any>(null)
  const [sesionesPaciente, setSesionesPaciente] = useState<any[]>([])
  const [loadingSesion, setLoadingSesion] = useState(false)
  const [mostrarSesiones, setMostrarSesiones] = useState(false)
  const [anotaciones, setAnotaciones] = useState<Record<string,string>>({})
  const [pesos, setPesos] = useState<Record<string,string>>({})
  const [guardandoAnot, setGuardandoAnot] = useState<string|null>(null)
  const [editandoCita, setEditandoCita] = useState<any>(null)
  const [editandoMulti, setEditandoMulti] = useState<any>(null)
  const [verDatosCita, setVerDatosCita] = useState<any>(null)
  const [verEntrenoCita, setVerEntrenoCita] = useState<any>(null)
  /**
   * El entreno de la agenda tiene dos vistas: el taller de ese paciente y su
   * PROGRAMACIÓN (próximas citas, para cambiar o intercambiar sesiones sin salir).
   * `versionEntreno` rehace el taller al volver, para que enseñe la sesión nueva.
   */
  const [vistaEntreno, setVistaEntreno] = useState<'entreno' | 'programacion'>('entreno')
  const [versionEntreno, setVersionEntreno] = useState(0)
  const [verAlertasCita, setVerAlertasCita] = useState<any>(null)
  const [buscarPac, setBuscarPac] = useState('')
  const [resultadosBusqueda, setResultadosBusqueda] = useState<any[]>([])
  const [salaFiltro, setSalaFiltro] = useState<string>('ambas')
  const [tiposFiltro, setTiposFiltro] = useState<string[]>([])
  const [salas, setSalas] = useState<string[]>(['A','B'])
  const [soloHueco, setSoloHueco] = useState(false)
  /** Huecos por colores (lib/semaforoAgenda): verde vacío, amarillo 1-2 plazas, rojo lleno. Se recuerda. */
  const [semaforo, setSemaforo] = useState(false)
  useEffect(() => { try { setSemaforo(localStorage.getItem('agenda_semaforo') === '1') } catch {} }, [])
  const [panelAbierto, setPanelAbierto] = useState<null|'alertas'|'tareas'>(null)
  const [buscando, setBuscando] = useState(false)
  const [filtroAbierto, setFiltroAbierto] = useState(false)
  const fechaInputRef = useRef<HTMLInputElement|null>(null)
  const [eventos, setEventos] = useState<any[]>([])
  const [nuevaCita, setNuevaCita] = useState({
    paciente_id:'', fecha:'', hora:'08:30', sala:'A', tipo:'entrenamiento', notas:'',
    repetir:false, dias_repetir:[] as string[], fecha_fin:'', periodo:'3meses', sesion_id:'',
    es_recuperacion:false, recuperacion_id:'',
    nuevo:false, nuevo_nombre:'', nuevo_telefono:'',
    alterno:false, dias_repetir_b:[] as string[], hora_b:'', sala_b:'A'
  })
  const [recuperacionesPaciente, setRecuperacionesPaciente] = useState<any[]>([])
  const [horas, setHoras] = useState<string[]>(['08:30','09:30','10:30','11:30','15:30','16:30','17:30','18:30','19:30','20:30','21:30'])
  const [tiposCita, setTiposCita] = useState<any[]>([{id:'clase',nombre:'Clase grupal',color:'#5A969E',duracion:50,cuenta_clase:true},{id:'individual',nombre:'Individual / Pareja',color:'#3E7179',duracion:50,cuenta_clase:false},{id:'valoracion',nombre:'Valoración inicial',color:'#C9A84C',duracion:60,cuenta_clase:false},{id:'revaloracion',nombre:'Revaloración',color:'#C9A84C',duracion:60,cuenta_clase:false}])
  const [tiposClase, setTiposClase] = useState<any[]>(TIPOS_CLASE_FALLBACK)
  const [pausaInicio, setPausaInicio] = useState('12:30')
  const [pausaFin, setPausaFin] = useState('15:30')
  const [descanso, setDescanso] = useState(10)
  const [maxPersonas, setMaxPersonas] = useState(6)
  const router = useRouter()
  /**
   * Venimos de terminar una valoración: el paciente y cuántas citas se le acaban de
   * poner. Al guardarlas se ofrece seguir con las sesiones, que es el paso siguiente y
   * el que se olvida — la cita sin sesión no se ve hasta que el paciente está delante.
   */
  const [desdeValoracion, setDesdeValoracion] = useState<string|null>(null)
  const [ofrecerSesiones, setOfrecerSesiones] = useState<{pacienteId:string,citas:number}|null>(null)

  const hoy = hoyISO()
  const fechaObj = new Date(fecha+'T12:00:00')
  const fechaDisplay = fechaObj.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'})

  useEffect(() => { cargarPacientes(); cargarAjustes() }, [])

  /**
   * Llegar desde la valoración con el paciente puesto: `/agenda?nuevaCitaPara=<id>`.
   *
   * Se lee de `window.location` y no con `useSearchParams` para no arrastrar el
   * Suspense que ese hook exige al compilar. Se limpia la URL después, para que
   * recargar la página no vuelva a abrir el modal.
   */
  useEffect(() => {
    const pid = new URLSearchParams(window.location.search).get('nuevaCitaPara')
    if (!pid) return
    setNuevaCita(p => ({ ...p, paciente_id: pid, fecha: fecha, repetir: true }))
    setDesdeValoracion(pid)
    setModal(true)
    window.history.replaceState({}, '', '/agenda')
  }, [])

  async function cargarAjustes() {
    const { data } = await supabase.from('ajustes').select('clave,valor')
    if (data) {
      const map: Record<string,string> = {}
      data.forEach((a:any) => { map[a.clave] = a.valor || '' })
      const pInicio = map.clinica_pausa_inicio || '12:30'
      const pFin = map.clinica_pausa_fin || '15:30'
      const descanso = parseInt(map.clinica_tiempo_cambio || '10')
      setPausaInicio(pInicio)
      setPausaFin(pFin)
      setDescanso(descanso)
      setMaxPersonas(parseInt(map.clinica_max_personas_sala || '6'))
      ponerAforos(map)
      ponerHorarioGrupo(map)
      setHoras(horasDeAgenda(map))
      if (map.tipos_cita) setTiposCita(JSON.parse(map.tipos_cita))
      setTiposClase(parseTiposClase(map.tipos_clase))
      if (map.clinica_salas) { try { const s = JSON.parse(map.clinica_salas); if (Array.isArray(s) && s.length) setSalas(s) } catch {} }
      if (map.eventos_calendario) { try { const ev = JSON.parse(map.eventos_calendario); if (Array.isArray(ev)) setEventos(ev) } catch {} }
    }
  }
  useEffect(() => { cargar() }, [fecha, vista])

  async function cargarPacientes() {
    // Activos Y los que tienen la vuelta programada. Ver `pacientesAgendables`:
    // saber que alguien vuelve el 1 de octubre no sirve de nada si no puedes
    // ponerle las clases de octubre.
    setPacientes(await pacientesAgendables('id,nombre,apellidos,nombre_clinica,fecha_nacimiento,tipo_clase'))
  }

  const primeraCarga = useRef(true)
  async function cargar() {
    if (primeraCarga.current) setLoading(true)
    let fechaInicio = fecha, fechaFin = fecha
    if (vista==='semana') {
      const d=new Date(fecha+'T12:00:00'), day=d.getDay()
      const diff=day===0?-6:1-day
      const lunes=new Date(d); lunes.setDate(d.getDate()+diff)
      const sabado=new Date(lunes); sabado.setDate(lunes.getDate()+5)
      fechaInicio=lunes.toISOString().split('T')[0]; fechaFin=sabado.toISOString().split('T')[0]
    } else if (vista==='mes') {
      fechaInicio=fecha.slice(0,7)+'-01'
      const ult=new Date(parseInt(fecha.slice(0,4)),parseInt(fecha.slice(5,7)),0).getDate()
      fechaFin=fecha.slice(0,7)+'-'+String(ult).padStart(2,'0')
    }
    // POR PÁGINAS, no de una: Supabase corta en 1000 filas y no avisa. Una semana cabe
    // de sobra, pero un mes entero se pasa, y como vienen ordenadas por fecha lo que se
    // perdía era el final del mes: pacientes a los que les faltaban sesiones sin motivo
    // aparente. Se ordena también por id para que el corte entre páginas sea estable
    // (con fecha+hora repetidas, sin desempate único, se colarían filas dos veces o ninguna).
    const TAM_PAGINA = 1000
    const todas: any[] = []
    for (let desde = 0; desde < 20000; desde += TAM_PAGINA) {
      const { data: pagina, error } = await supabase.from('citas')
        .select('*, pacientes(id,nombre,apellidos,nombre_clinica,telefono,email,tipo_clase,notas_fijas,foto_url,momento,momento_desde,momento_hasta,momento_cosas), sesiones:sesion_id(id,nombre,partes,descripcion)')
        .gte('fecha',fechaInicio).lte('fecha',fechaFin)
        .order('fecha').order('hora').order('id')
        .range(desde, desde + TAM_PAGINA - 1)
      if (error || !pagina) break
      todas.push(...pagina)
      if (pagina.length < TAM_PAGINA) break
    }
    // LA ÚLTIMA SESIÓN DEL BONO, marcada: es la que dice que toca renovar.
    // Y EL NÚMERO DE CADA CITA EN SU BONO («2/4») y si está pagado (Manu, 24 dic).
    const pos = await posicionesDeBono(todas)
    todas.forEach(c => { const p = pos.get(c.id); c._ultimaBono = !!p?.ultima; c._posBono = p || null })
    /* LA FASE DEL CICLO de cada cita (por su sesión): «F1, F2…» del color del ciclo, en
       pequeño junto a la sesión. Si falla (o no hay ciclos), no sale nada. */
    const sids = Array.from(new Set(todas.map(c => c.sesion_id).filter(Boolean)))
    if (sids.length) {
      const { data: sf } = await supabase.from('sistema_fase_sesiones').select('sesion_id, sistema_fases:fase_id(orden,nombre,sistemas:sistema_id(nombre,color))').in('sesion_id', sids)
      const m: Record<string, any> = {}
      ;(sf || []).forEach((r: any) => { const f = Array.isArray(r.sistema_fases) ? r.sistema_fases[0] : r.sistema_fases; const s = f && (Array.isArray(f.sistemas) ? f.sistemas[0] : f.sistemas)
        if (f) m[r.sesion_id] = { n: (Number(f.orden) || 0) + 1, nombre: f.nombre, ciclo: s?.nombre || '', color: s?.color || '#5A969E' } })
      todas.forEach(c => { if (c.sesion_id && m[c.sesion_id]) c._fase = m[c.sesion_id] })
    }
    // PRÓXIMA REVALORACIÓN: para el puntito rojo de quien la tiene vencida.
    const rev = await fechasReval(supabase, todas.map(c => c.paciente_id))
    todas.forEach(c => { if (c.pacientes) { c.pacientes.proxima_revaloracion = rev[c.paciente_id] ?? null; c.pacientes.reval_pendiente = pendientesReval[c.paciente_id] ?? null } })
    setCitas(todas)
    const { data: alPac } = await supabase.from('alertas_paciente').select('*').eq('activa',true)
    setAlertasPaciente(alPac||[])
    const { data: perf } = await supabase.from('perfiles').select('id,user_id,nombre,rol')
    setPerfiles(perf||[])
    // Quien lleva cada franja. Ver `lib/turnos`.
    setTurnos(await cargarTurnos())
    const { data: { user } } = await supabase.auth.getUser()
    setUserId(user?.id||null)
    const { data: tar } = await supabase.from('tareas').select('*').order('fecha_limite',{ascending:true,nullsFirst:false})
    setTareas(tar||[])
    if (primeraCarga.current) { setLoading(false); primeraCarga.current = false }
  }

  function getFechasSemana() {
    const d=new Date(fecha+'T12:00:00'),day=d.getDay(),diff=day===0?-6:1-day
    const lunes=new Date(d); lunes.setDate(d.getDate()+diff)
    return Array.from({length:6},(_,i)=>{const fd=new Date(lunes);fd.setDate(lunes.getDate()+i);return fd.toISOString().split('T')[0]})
  }

  function getDiasMes() {
    const anio=parseInt(fecha.slice(0,4)),mes=parseInt(fecha.slice(5,7))
    const primero=new Date(anio,mes-1,1),ultimo=new Date(anio,mes,0)
    const dias:(string|null)[]=[]
    let ds=primero.getDay()===0?7:primero.getDay()
    for(let i=1;i<ds;i++) dias.push(null)
    for(let i=1;i<=ultimo.getDate();i++) dias.push(`${anio}-${String(mes).padStart(2,'0')}-${String(i).padStart(2,'0')}`)
    return dias
  }

  async function abrirDatosCita(c:any) {
    const { data: bonoData } = await supabase.from('bonos').select('*').eq('paciente_id',c.paciente_id).eq('activo',true).maybeSingle()
    setVerDatosCita({...c, bono_info: bonoData||null})
  }

  async function abrirPanel(c:any) {
    const { data: bonoData } = await supabase.from('bonos').select('*').eq('paciente_id',c.paciente_id).eq('activo',true).maybeSingle()
    setPanelPac({...c, bono_info: bonoData||null})
    setPanelTab('sesion'); setSesionDetalle(null)
    setAnotaciones({}); setPesos({}); setMostrarSesiones(false); setLoadingSesion(true)
    if (c.sesiones) {
      setSesionDetalle(c.sesiones)
      const { data: anots } = await supabase.from('anotaciones_ejercicios').select('*').eq('paciente_id',c.paciente_id).eq('cita_id',c.id)
      if (anots) {
        const am:Record<string,string>={}, pm:Record<string,string>={}
        anots.forEach((a:any)=>{am[a.ejercicio_id]=a.anotacion||'';pm[a.ejercicio_id]=a.peso_real?.toString()||''})
        setAnotaciones(am); setPesos(pm)
      }
    }
    // Solo las versiones vigentes: elegir aquí la de hace tres meses sería prescribir
    // el programa antiguo sin enterarse. La ya asignada se conserva aunque sea vieja.
    const { data: sp } = await supabase.from('sesiones').select('id,nombre,descripcion,partes,evolucion_de').eq('paciente_id',c.paciente_id).order('created_at',{ascending:false})
    setSesionesPaciente(soloVigentes(sp||[], c.sesion_id))
    setLoadingSesion(false)
  }

  async function abrirEntrenoCita(c:any) {
    avisarGuia('agenda-entreno')
    setVerEntrenoCita(c)
    setSesionDetalle(null)
    setAnotaciones({}); setPesos({}); setMostrarSesiones(false); setLoadingSesion(true)
    if (c.sesiones) {
      setSesionDetalle(c.sesiones)
      const { data: anots } = await supabase.from('anotaciones_ejercicios').select('*').eq('paciente_id',c.paciente_id).eq('cita_id',c.id)
      if (anots) {
        const am:Record<string,string>={}, pm:Record<string,string>={}
        anots.forEach((a:any)=>{am[a.ejercicio_id]=a.anotacion||'';pm[a.ejercicio_id]=a.peso_real?.toString()||''})
        setAnotaciones(am); setPesos(pm)
      }
    }
    // Solo las versiones vigentes: elegir aquí la de hace tres meses sería prescribir
    // el programa antiguo sin enterarse. La ya asignada se conserva aunque sea vieja.
    const { data: sp } = await supabase.from('sesiones').select('id,nombre,descripcion,partes,evolucion_de').eq('paciente_id',c.paciente_id).order('created_at',{ascending:false})
    setSesionesPaciente(soloVigentes(sp||[], c.sesion_id))
    setLoadingSesion(false)
  }

  async function buscarPacienteDirecto(q: string) {
    setBuscarPac(q)
    if (!q.trim()) { setResultadosBusqueda([]); return }
    const matchingPacs = pacientes.filter(p => `${p.nombre} ${p.apellidos} ${p.nombre_clinica||''}`.toLowerCase().includes(q.toLowerCase()))
    if (matchingPacs.length === 0) { setResultadosBusqueda([]); return }
    const ids = matchingPacs.map(p => p.id)
    const { data } = await supabase.from('citas').select('*, pacientes(id,nombre,apellidos,nombre_clinica)').in('paciente_id', ids).gte('fecha', hoyISO()).neq('estado','cancelada').order('fecha').limit(15)
    setResultadosBusqueda(data||[])
  }

  async function asignarSesion(sesionId:string) {
    const citaActiva = verEntrenoCita || panelPac
    if (!citaActiva) return
    await supabase.from('citas').update({sesion_id:sesionId}).eq('id',citaActiva.id)
    setMostrarSesiones(false)
    setSesionDetalle(sesionesPaciente.find(s=>s.id===sesionId)||null)
    cargar()
  }

  async function guardarAnotacion(ejercicioId:string) {
    const citaActiva = verEntrenoCita || panelPac
    if (!citaActiva) return
    setGuardandoAnot(ejercicioId)
    const { data: ex } = await supabase.from('anotaciones_ejercicios').select('id').eq('paciente_id',citaActiva.paciente_id).eq('ejercicio_id',ejercicioId).eq('cita_id',citaActiva.id).maybeSingle()
    const datos = {paciente_id:citaActiva.paciente_id,ejercicio_id:ejercicioId,cita_id:citaActiva.id,anotacion:anotaciones[ejercicioId]||'',peso_real:pesos[ejercicioId]?parseFloat(pesos[ejercicioId]):null,fecha}
    if (ex) await supabase.from('anotaciones_ejercicios').update(datos).eq('id',ex.id)
    else await supabase.from('anotaciones_ejercicios').insert(datos)
    setGuardandoAnot(null)
  }

  // Mover, cambiar de estado y eliminar viven en lib/gestionCita: un solo sitio para la
  // agenda y la ficha, y que mira si el cambio ha entrado antes de seguir.
  async function guardarEdicionCita() {
    if (!editandoCita) return
    setGuardando(true)
    const original = citas.find((c:any)=>c.id===editandoCita.id)
    const r = await moverCita(editandoCita, original)
    setGuardando(false)
    // Si no ha entrado, el modal se queda abierto con lo que se habia puesto.
    if (!r.ok) { alert(r.error); return }
    setEditandoCita(null); cargar()
  }

  /**
   * UNA CITA MAS PARA EL MISMO PACIENTE, desde el modal de sus sesiones.
   *
   * Reaprovecha todo lo que ya se sabe de el —quien es, que tipo de clase, en
   * que sala— y solo pregunta cuando. Antes habia que cerrar, cambiar de dia y
   * abrir el alta completa, y eso para añadir un dia suelto a alguien que ya
   * viene es una vuelta larga.
   *
   * Devuelve la cita creada para que el modal la pinte sin recargar: si
   * desapareciera hasta volver a abrirlo, no sabrias si se ha guardado.
   */
  /**
   * BONO DE PAREJA: si tiene una clase «por recuperar», se pregunta si la cita nueva es
   * para recuperarla. Si sí, va al bono de esa clase y la casilla queda hecha.
   */
  async function ofrecerRecuperar(pacienteId: string, citaId: string, fecha: string) {
    const hs = await huecosPorRecuperar(pacienteId)
    const h = hs.find(x => x.fecha < fecha) || hs[0]
    if (!h) return
    const f = new Date(h.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
    if (!confirm(`Tiene por recuperar la clase del ${f} (bono de pareja).\n\n¿Esta cita es para recuperarla?`)) return
    const err = await recuperarHueco(h.id, citaId)
    if (err) alert('La cita se ha creado, pero no se ha podido poner como recuperación: ' + err)
  }

  async function crearCitaSuelta(d:{fecha:string,hora:string,sala:string,tipo:string,pacienteId:string}) {
    setGuardando(true)
    const r = await crearUnaCita(d.fecha, { pacienteId: d.pacienteId, hora: d.hora, sala: d.sala, tipo: d.tipo })
    if (r.ok) await ofrecerRecuperar(d.pacienteId, r.cita.id, d.fecha)
    setGuardando(false)
    if (!r.ok) return { ok: false as const, error: r.error }
    cargar()
    return { ok: true as const, cita: r.cita }
  }

  async function guardarCitasMultiple(editados:any[]) {
    if (!editados || editados.length===0) { setEditandoMulti(null); return }
    setGuardando(true)
    const fallos:string[]=[]
    for (const e of editados) {
      const orig = citas.find((c:any)=>c.id===e.id)
      // Aqui las notas no se editan: no se tocan.
      const r = await moverCita(e, orig, false)
      if (!r.ok) fallos.push(`${e.fecha} ${(e.hora||'').slice(0,5)} · ${r.error}`)
    }
    setGuardando(false)
    if (fallos.length>0) alert(`ATENCIÓN: ${fallos.length} de ${editados.length} citas NO se han cambiado.\n\n${fallos.join('\n')}`)
    setEditandoMulti(null); cargar()
  }

  async function crearCita() {
    if (guardando) return
    if (nuevaCita.nuevo) { if (!(nuevaCita.nuevo_nombre||'').trim()) { alert('Escribe el nombre del paciente'); return } }
    else if (!nuevaCita.paciente_id) { alert('Selecciona un paciente'); return }
    const fechaCita = nuevaCita.fecha || fecha
    if (!fechaCita) { alert('Selecciona el día de la cita'); return }
    if (!nuevaCita.hora) { alert('Selecciona la hora de la cita'); return }
    setGuardando(true)
    let pid = nuevaCita.paciente_id
    if (nuevaCita.nuevo) {
      const full=(nuevaCita.nuevo_nombre||'').trim().replace(/\s+/g,' ')
      const sp=full.indexOf(' ')
      const nombre=sp===-1?full:full.slice(0,sp)
      const apellidos=sp===-1?'':full.slice(sp+1)
      const { data: pac, error: errPac } = await supabase.from('pacientes').insert({nombre,apellidos,telefono:nuevaCita.nuevo_telefono||null,tipo_clase:nuevaCita.tipo,estado:'activo',pendiente_valoracion:true}).select().single()
      if (errPac || !pac) { alert('Error al crear el paciente: '+(errPac?.message||'')); setGuardando(false); return }
      pid=pac.id
    }
    // El cómo se crean las citas vive en `lib/citas.ts`: aquí solo se validan los datos
    // del formulario. Estaba escrito a mano en este mismo bloque y la valoración
    // necesitaba lo mismo, así que iba camino de ser la segunda copia.
    const datos = {
      pacienteId: pid, hora: nuevaCita.hora, sala: nuevaCita.sala, tipo: nuevaCita.tipo,
      notas: nuevaCita.notas,
      duracionMin: (tiposClase.find((t:any)=>t.valor===nuevaCita.tipo)?.duracion)||50,
      sesionId: nuevaCita.sesion_id||null,
    }
    if (!nuevaCita.repetir) {
      const r = await crearUnaCita(fechaCita, datos)
      if (!r.ok) { alert('Error: '+r.error); setGuardando(false); return }
      await ofrecerRecuperar(pid, r.cita.id, fechaCita)
      if (nuevaCita.es_recuperacion && nuevaCita.recuperacion_id) {
        // Si falla, la cita queda creada pero la falta seguiría en el banco: se avisa.
        const { error } = await supabase.from('recuperaciones').update({cita_recuperacion_id:r.cita.id}).eq('id',nuevaCita.recuperacion_id)
        if (error) alert('La cita se ha creado, pero no se ha marcado como recuperación: '+error.message)
      }
      if (desdeValoracion===pid) setOfrecerSesiones({pacienteId:pid,citas:1})
    } else if (nuevaCita.alterno) {
      const diasA = nuevaCita.dias_repetir, diasB = nuevaCita.dias_repetir_b
      if (diasA.length===0 || diasB.length===0) { alert('Selecciona los días de las dos semanas (inicio y alterna)'); setGuardando(false); return }
      if (!nuevaCita.hora_b) { alert('Selecciona la hora de la semana alterna'); setGuardando(false); return }
      const fechaFin = nuevaCita.fecha_fin || finDePeriodo(fechaCita, nuevaCita.periodo as Periodo)
      const { fechasA, fechasB } = planDeFechasAlterno(fechaCita, fechaFin, diasA, diasB)
      const items = [
        ...fechasA.map(f=>({fecha:f, hora:nuevaCita.hora, sala:nuevaCita.sala})),
        ...fechasB.map(f=>({fecha:f, hora:nuevaCita.hora_b, sala:nuevaCita.sala_b})),
      ]
      const r = await crearCitasPlan(items, datos)
      if (!r.ok) { alert(`Error al crear las citas (${r.error}). Se crearon ${r.creadas} de ${items.length}.`); setGuardando(false); return }
      const aviso = (r.sinBono ? `\n\n${r.sinBono} no descuentan del bono de sesiones: se le habían acabado.` : '')
        + (r.yaTenia ? `\n\n${r.yaTenia} no se han creado: ya tenía cita ese día a esa hora.` : '')
      if (desdeValoracion===pid) setOfrecerSesiones({pacienteId:pid,citas:r.creadas})
      else if (r.creadas>0 || r.yaTenia) alert(`✓ ${r.creadas} citas creadas (horario alterno)${aviso}`)
    } else {
      if (nuevaCita.dias_repetir.length===0) { alert('Selecciona al menos un día'); setGuardando(false); return }
      const fechaFin = nuevaCita.fecha_fin || finDePeriodo(fechaCita, nuevaCita.periodo as Periodo)
      const fechas = planDeFechas(fechaCita, fechaFin, nuevaCita.dias_repetir)
      const r = await crearCitas(fechas, datos)
      if (!r.ok) { alert(`Error al crear las citas (${r.error}). Se crearon ${r.creadas} de ${fechas.length}.`); setGuardando(false); return }
      // Viniendo de una valoración el aviso no es un alert: es la pregunta de qué toca
      // ahora. Un alert se cierra sin leer y el paciente se queda sin sesiones.
      // Las que no cupieron en el bono se dicen aquí. Callarlo dejaría creer que
      // las doce descuentan sesiones cuando solo lo hacen ocho.
      const aviso = (r.sinBono ? `\n\n${r.sinBono} no descuentan del bono de sesiones: se le habían acabado.` : '')
        + (r.yaTenia ? `\n\n${r.yaTenia} no se han creado: ya tenía cita ese día a esa hora.` : '')
      if (desdeValoracion===pid) setOfrecerSesiones({pacienteId:pid,citas:r.creadas})
      else if (r.creadas>0 || r.yaTenia) alert(`✓ ${r.creadas} citas creadas${aviso}`)
    }
    setModal(false)
    const eraNuevo = nuevaCita.nuevo
    setNuevaCita({paciente_id:'',fecha:'',hora:'08:30',sala:'A',tipo:'entrenamiento',notas:'',repetir:false,dias_repetir:[],fecha_fin:'',periodo:'3meses',sesion_id:'',es_recuperacion:false,recuperacion_id:'',nuevo:false,nuevo_nombre:'',nuevo_telefono:'',alterno:false,dias_repetir_b:[],hora_b:'',sala_b:'A'})
    setGuardando(false); cargar(); if (eraNuevo) cargarPacientes()
  }

  async function cambiarEstado(id:string,estado:string) {
    const r = await cambiarEstadoDeCita(id, estado)
    if (!r.ok) { alert(r.error); cargar(); return }
    if (r.aviso) alert(r.aviso)
    setPanelPac((prev:any)=>prev?{...prev,estado}:null)
    cargar()
  }

  async function cambiarEstadoCita(cita:any, estado:string) {
    const r = await cambiarEstadoDeCita(cita.id, estado)
    if (!r.ok) { alert(r.error); cargar(); return }
    if (r.aviso) alert(r.aviso)
    setEditandoCita(null); cargar()
  }

  async function eliminarCita(cita:any) {
    if (!confirm('Al eliminar esta cita NO se guardará ningún dato (ni realizada, ni falta, ni recuperación). Úsalo solo para errores.\n\n¿Eliminar la cita?')) return
    const r = await eliminarCitaDel(cita)
    if (!r.ok) { alert(r.error); cargar(); return }
    setEditandoCita(null); cargar()
  }

  async function borrarCitaDirecto(cita:any) {
    const r = await eliminarCitaDel(cita)
    if (!r.ok) alert(r.error)
    cargar()
  }

  async function recargarTareas() {
    const { data: tar } = await supabase.from('tareas').select('*').order('fecha_limite',{ascending:true,nullsFirst:false})
    setTareas(tar||[])
  }

  async function crearTarea(titulo:string, asignadoA:string, fechaLimite:string, pacienteId:string) {
    const { error } = await supabase.from('tareas').insert({titulo,asignado_a:asignadoA||null,fecha_limite:fechaLimite||null,paciente_id:pacienteId||null,creada_por:userId,completada:false})
    if (error) alert('La tarea no se ha guardado: ' + error.message)
    recargarTareas()
  }

  async function completarTarea(tareaId:string, completada:boolean) {
    const { error } = await supabase.from('tareas').update({completada,fecha_completada:completada?new Date().toISOString():null,completada_por:completada?userId:null}).eq('id',tareaId)
    if (error) alert('La tarea no se ha podido marcar: ' + error.message)
    recargarTareas()
  }

  async function borrarTarea(tareaId:string) {
    const { error } = await supabase.from('tareas').delete().eq('id',tareaId)
    if (error) alert('La tarea no se ha podido borrar: ' + error.message)
    recargarTareas()
  }


  async function cargarRecuperaciones(pacienteId: string) {
    if (!pacienteId) { setRecuperacionesPaciente([]); return }
    const { data } = await supabase.from('recuperaciones').select('*').eq('paciente_id',pacienteId).eq('estado','pendiente').is('cita_recuperacion_id',null).order('fecha_limite')
    // Solo las que siguen en plazo: las caducadas ya no se ofrecen para recuperar.
    setRecuperacionesPaciente(porRecuperar(data||[]))
  }

  function SesionSelector({ pacienteId, sesionId, onChange }: { pacienteId: string, sesionId: string, onChange: (id: string) => void }) {
    const [sesiones, setSesiones] = useState<any[]>([])
    useEffect(() => {
      if (!pacienteId) return
      supabase.from('sesiones').select('id,nombre,descripcion,partes,evolucion_de').eq('paciente_id',pacienteId).order('created_at',{ascending:false})
        .then(({data})=>setSesiones(data||[]))
    }, [pacienteId])
    if (sesiones.length===0) return <div style={{fontSize:10,color:'var(--grl)',padding:'6px 0'}}>Sin sesiones creadas aún</div>
    // El filtro va al pintar y no al traer: así la ya elegida sigue en la lista aunque
    // sea una versión vieja, sin tener que volver a la base cada vez que se cambia.
    return (
      <select className="input" value={sesionId} onChange={e=>onChange(e.target.value)}>
        <option value="">— Sin sesión —</option>
        {soloVigentes(sesiones, sesionId).map(s=><option key={s.id} value={s.id}>{s.nombre} · {(s.partes||[]).reduce((acc:number,p:any)=>acc+(p.ejercicios||[]).length,0)} ejercicios</option>)}
      </select>
    )
  }

  const prevPeriodo=()=>{const d=new Date(fecha+'T12:00:00');if(vista==='dia')d.setDate(d.getDate()-1);else if(vista==='semana')d.setDate(d.getDate()-7);else d.setMonth(d.getMonth()-1);setFecha(d.toISOString().split('T')[0])}
  const nextPeriodo=()=>{const d=new Date(fecha+'T12:00:00');if(vista==='dia')d.setDate(d.getDate()+1);else if(vista==='semana')d.setDate(d.getDate()+7);else d.setMonth(d.getMonth()+1);setFecha(d.toISOString().split('T')[0])}
  const citasHoyActivas=citas.filter(c=>c.fecha===fecha&&c.estado!=='cancelada'&&(salaFiltro==='ambas'||c.sala===salaFiltro))
  // Personas DISTINTAS, no citas: el que viene a dos clases el mismo día es una persona.
  const totalPersonas=new Set(citasHoyActivas.map(c=>c.paciente_id)).size
  const clases=new Set(citasHoyActivas.map(c=>`${(c.hora||'').slice(0,5)}|${c.sala}`)).size
  const pacsHoy=new Set(citasHoyActivas.map((c:any)=>c.paciente_id))
  const alertasHoy=(alertasPaciente||[]).filter((a:any)=>pacsHoy.has(a.paciente_id))
  // Sin los avisos del equipo: esos son privados de quien los recibe (ver AvisoTareas).
  const tareasPend=(tareas||[]).filter((t:any)=>!t.completada && (!esAvisoEquipo(t) || t.asignado_a===userId))
  const nombrePacDe=(pid:string)=>{const c=citas.find((x:any)=>x.paciente_id===pid);return c?.pacientes?`${c.pacientes.nombre} ${c.pacientes.apellidos||''}`.trim():''}
  // Las alertas se leen siguiendo el día: agrupadas por paciente (las dos suyas juntas)
  // y en el orden en que van llegando, de primera a última hora.
  const horaPacHoy=(pid:string)=>citasHoyActivas.filter((c:any)=>c.paciente_id===pid).map((c:any)=>(c.hora||'').slice(0,5)).sort()[0]||'99:99'
  const alertasPorPaciente=Array.from(new Set(alertasHoy.map((a:any)=>a.paciente_id)))
    .map((pid:any)=>({pid,nombre:nombrePacDe(pid),hora:horaPacHoy(pid),items:alertasHoy.filter((a:any)=>a.paciente_id===pid)}))
    .sort((a,b)=>a.hora.localeCompare(b.hora)||a.nombre.localeCompare(b.nombre))
  const tipoActivo=(v:string)=>tiposFiltro.length===0||tiposFiltro.includes(v)
  const toggleTipo=(v:string)=>setTiposFiltro(prev=>prev.length===0?[v]:prev.includes(v)?prev.filter(x=>x!==v):[...prev,v])

  return (
    <>
      {/* CABECERA · una sola línea y sin caja.
          Antes eran dos filas (controles + tipos de clase y resumen) que se comían media
          pantalla en tablet. Lo de consulta puntual (buscar, filtrar, alertas, tareas)
          pasa a iconos con su número: está a un toque, pero no ocupa sitio en reposo. */}
      <div className="ag-cab">
        <button className="ag-fecha" onClick={()=>{const el=fechaInputRef.current as any; if(el?.showPicker) el.showPicker(); else el?.focus()}} title="Elegir fecha">
          <span className="ag-fecha-g">{vista==='dia'
            ? fechaObj.toLocaleDateString('es-ES',{weekday:'long',day:'numeric'})
            : vista==='semana' ? 'Semana del '+new Date(getFechasSemana()[0]+'T12:00:00').getDate()
            : fechaObj.toLocaleDateString('es-ES',{month:'long'})}</span>
          <span className="ag-fecha-p">{vista==='mes' ? fechaObj.getFullYear() : fechaObj.toLocaleDateString('es-ES',{month:'long',year:'numeric'})}</span>
          <input ref={fechaInputRef} type="date" value={fecha} onChange={e=>e.target.value&&setFecha(e.target.value)} tabIndex={-1}
            style={{position:'absolute',left:0,bottom:0,width:1,height:1,opacity:0,pointerEvents:'none'}}/>
        </button>
        {/* Tareas con fecha de este dia: exclamacion roja junto a la fecha. */}
        {vista==='dia'&&<AvisoTareas tareas={tareas} fecha={fecha} hoy={hoy} perfiles={perfiles} completarTarea={completarTarea} tam={20}/>}
        {/* APUNTAR DE UN PACIENTE (por si avisan por WhatsApp): Actualmente, una molestia o una
            nota para el equipo. Sale en Novedades a todos. Ver components/ApuntarPaciente. */}
        <button className="btn btn-s btn-sm" onClick={()=>setApuntar(true)} title="Apuntar algo de un paciente: Actualmente, una molestia o una nota para el equipo">📝 Apuntar</button>
        <div style={{display:'flex',gap:2}}>
          <button className="ag-ic" onClick={prevPeriodo} title="Anterior"><Ic name="izq" size={18}/></button>
          <button className="ag-ic" onClick={nextPeriodo} title="Siguiente"><Ic name="der" size={18}/></button>
        </div>
        {fecha!==hoy&&<button className="ag-hoy" onClick={()=>setFecha(hoy)}>Hoy</button>}
        <div className="ag-seg">
          {(['dia','semana','mes'] as const).map(v=>(
            <button key={v} className={vista===v?'on':''} onClick={()=>setVista(v)}>{v==='dia'?'Día':v==='semana'?'Semana':'Mes'}</button>
          ))}
        </div>

        <div style={{flex:1}}/>

        {/* LA LENTE: un solo botón que va cambiando lo que se ve de cada persona. */}
        {vista==='dia'&&(()=>{ const ls = LENTES_AGENDA.filter(l=>l.k!=='cobro'||puedeAg('cobros')); const l = ls.find(x=>x.k===lente)||ls[0]
          return <button type="button" data-guia="agenda-lente" className="chip-sel on" title="Cambiar lo que se ve de cada persona" style={{display:'inline-flex',alignItems:'center',gap:6}}
            onClick={()=>{ const n = ls[(ls.indexOf(l)+1)%ls.length].k; setLente(n); try{localStorage.setItem('agenda_lente',n)}catch{} }}>
            <Ic name={l.ic} size={13}/> {l.t}
            <span style={{display:'inline-flex',gap:2,marginLeft:2}}>{ls.map(x=><i key={x.k} style={{width:4,height:4,borderRadius:'50%',background:'currentColor',opacity:x.k===l.k?1:.3}}/>)}</span>
          </button> })()}
        {vista==='dia'&&<span className="ag-resumen" title="Personas distintas y clases del día"><b>{totalPersonas}</b> personas · <b>{clases}</b> clases</span>}
        {vista==='dia'&&salas.length>1&&(
          <div className="ag-seg">
            {[{v:'ambas',l:'Ambas'},...salas.map(s=>({v:s,l:s}))].map(({v,l})=>(
              <button key={v} className={salaFiltro===v?'on':''} onClick={()=>setSalaFiltro(v)} title={v==='ambas'?'Las dos salas':'Sala '+v}>{l}</button>
            ))}
          </div>
        )}
        {(vista==='dia'||vista==='semana')&&(
          <button onClick={()=>setSemaforo(v=>{ const n=!v; try{localStorage.setItem('agenda_semaforo',n?'1':'0')}catch{}; return n })}
            title="Colorear los grupos: verde con sitio, amarillo con 1 o 2 plazas, rojo completos" className={`ag-hoy ${semaforo?'on':''}`}
            style={{display:'inline-flex',alignItems:'center',gap:5}}>
            <span style={{display:'inline-flex',gap:2}}>{['#7FB06D','#D9B04F','#C97070'].map(c=><i key={c} style={{width:7,height:7,borderRadius:'50%',background:c}}/>)}</span> Huecos
          </button>
        )}
        {vista==='semana'&&(
          <button onClick={()=>setSoloHueco(v=>!v)} title="Mostrar solo clases con hueco" className={`ag-hoy ${soloHueco?'on':''}`}>Solo con hueco</button>
        )}

        {/* Buscar: el icono se abre en campo al pulsarlo y vuelve a icono si se deja vacío. */}
        <div style={{position:'relative'}}>
          {buscando||buscarPac ? (
            <input className="input" autoFocus placeholder="Buscar paciente..." value={buscarPac}
              onChange={e=>buscarPacienteDirecto(e.target.value)}
              onBlur={()=>{ if(!buscarPac) setBuscando(false) }}
              onKeyDown={e=>{ if(e.key==='Escape'){ buscarPacienteDirecto(''); setBuscando(false) } }}
              style={{width:200,fontSize:12,borderRadius:99,padding:'6px 12px'}}/>
          ) : (
            <button className="ag-ic" onClick={()=>setBuscando(true)} title="Buscar paciente"><Ic name="buscar" size={16}/></button>
          )}
          {buscarPac && resultadosBusqueda.length>0 && (
            <div className="ag-pop" style={{left:0,right:'auto',width:260,padding:4,maxHeight:300,overflowY:'auto'}}>
              {resultadosBusqueda.map(c=>(
                <div key={c.id} className="ag-pop-it" onMouseDown={e=>e.preventDefault()}
                  onClick={()=>{setFecha(c.fecha);buscarPacienteDirecto('');setBuscando(false);setVista('dia')}}>
                  <div style={{fontSize:12,color:'var(--n)'}}>{c.pacientes?.nombre} {c.pacientes?.apellidos}{c.pacientes?.nombre_clinica?<span style={{color:'var(--grl)'}}> · "{c.pacientes.nombre_clinica}"</span>:null}</div>
                  <div style={{fontSize:10,color:'var(--grl)',marginTop:1}}>{new Date(c.fecha+'T12:00:00').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'})} · {c.hora?.slice(0,5)} · Sala {c.sala}</div>
                </div>
              ))}
            </div>
          )}
          {buscarPac && resultadosBusqueda.length===0 && buscarPac.length>1 && (
            <div className="ag-pop" style={{left:0,right:'auto',width:200,fontSize:11,color:'var(--grl)'}}>Sin citas futuras</div>
          )}
        </div>

        {/* Los tipos de clase ya no están a la vista: quedan detrás de este icono, que
            se marca en verde mientras haya un filtro puesto para que no se olvide. */}
        {vista==='dia'&&(
          <div style={{position:'relative'}}>
            <button className={`ag-ic ${tiposFiltro.length>0?'activo':''}`} onClick={()=>setFiltroAbierto(v=>!v)} title="Filtrar por tipo de clase">
              <Ic name="filtro" size={16}/>
              {tiposFiltro.length>0&&<span className="ag-badge" style={{background:'var(--g)'}}>{tiposFiltro.length}</span>}
            </button>
            {filtroAbierto&&(
              <>
                <div style={{position:'fixed',inset:0,zIndex:40}} onClick={()=>setFiltroAbierto(false)}/>
                <div className="ag-pop" style={{width:230}}>
                  <div className="ag-pop-t">Ver solo</div>
                  {tiposClase.map((t:any)=>(
                    <label key={t.valor} className="ag-pop-chk">
                      <input type="checkbox" checked={tiposFiltro.includes(t.valor)} onChange={()=>toggleTipo(t.valor)}/>
                      <span className="ag-punto" style={{background:t.color||'#5A969E'}}/>{t.nombre}
                    </label>
                  ))}
                  {tiposFiltro.length>0&&<button className="ag-pop-quitar" onClick={()=>setTiposFiltro([])}>Ver todos</button>}
                </div>
              </>
            )}
          </div>
        )}

        {vista==='dia'&&(
          <button className={`ag-ic ${panelAbierto==='alertas'?'activo':''}`} onClick={()=>setPanelAbierto(p=>p==='alertas'?null:'alertas')} title="Alertas de los pacientes de hoy">
            <Ic name="alerta" size={16}/>
            {alertasHoy.length>0&&<span className="ag-badge" style={{background:'var(--red)'}}>{alertasHoy.length}</span>}
          </button>
        )}
        {vista==='dia'&&(
          <button className={`ag-ic ${panelAbierto==='tareas'?'activo':''}`} onClick={()=>setPanelAbierto(p=>p==='tareas'?null:'tareas')} title="Tareas pendientes">
            <Ic name="lista" size={16}/>
            {tareasPend.length>0&&<span className="ag-badge" style={{background:'var(--amb)'}}>{tareasPend.length}</span>}
          </button>
        )}
        {/* El nivel 1 no crea citas: sin botón, y sin rótulo que parezca un botón. */}
        {consulta
          ? null
          : <button className="ag-nueva" onClick={()=>{setNuevaCita((p:any)=>({...p,fecha:'',hora:'',sala:salas[0]||'A',nuevo:false,nuevo_nombre:'',nuevo_telefono:''}));setModal(true)}}>
          <Ic name="mas" size={14}/> Cita
        </button>}
      </div>

      {vista==='dia'&&panelAbierto==='alertas'&&(
        <div className="card" style={{padding:'12px 14px',marginBottom:10}}>
          <div className="card-title" style={{marginBottom:10}}><span className="ct-l"><Ic name="alerta"/> Alertas de hoy</span><span style={{fontSize:10,color:'var(--grl)',cursor:'pointer',fontWeight:400,textTransform:'none',letterSpacing:0}} onClick={()=>setPanelAbierto(null)}>Cerrar</span></div>
          {alertasHoy.length===0 ? <div style={{fontSize:11,color:'var(--grl)'}}>Ningún paciente de hoy tiene alertas activas.</div> : (
            <div style={{maxHeight:'46vh',overflowY:'auto',paddingRight:4}}>
              {alertasPorPaciente.map(g=>(
                <div key={g.pid} style={{marginBottom:8}}>
                  <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:4}}>
                    <span style={{fontSize:10,fontWeight:600,color:'var(--gd)',background:'var(--gl)',borderRadius:99,padding:'2px 8px',flexShrink:0}}>{g.hora==='99:99'?'—':g.hora}</span>
                    <span style={{fontSize:11,fontWeight:500,color:'var(--n)'}}>{g.nombre}</span>
                    {g.items.length>1&&<span style={{fontSize:9,color:'var(--grl)'}}>· {g.items.length} alertas</span>}
                  </div>
                  {g.items.map((a:any)=>(
                    <div key={a.id} style={{borderRadius:6,padding:'7px 10px',marginBottom:4,borderLeft:`2px solid ${a.afecta_sesion?'var(--red)':'var(--g)'}`,background:a.afecta_sesion?'var(--redl)':'var(--gl)',display:'flex',alignItems:'baseline',gap:7}}>
                      {a.afecta_sesion&&<span style={{fontSize:9,color:'var(--red)',fontWeight:600,flexShrink:0}}>Afecta sesión ·</span>}
                      <span style={{fontSize:11,color:'var(--n)',fontWeight:300,lineHeight:1.4}}>{a.descripcion}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {vista==='dia'&&panelAbierto==='tareas'&&(
        <div className="card" style={{padding:'12px 14px',marginBottom:10}}>
          <div className="card-title" style={{marginBottom:10}}><span className="ct-l"><Ic name="lista"/> Tareas pendientes</span>
            <span style={{display:'flex',gap:12,alignItems:'center'}}>
              <span style={{fontSize:10,color:'var(--g)',cursor:'pointer',fontWeight:500,textTransform:'none',letterSpacing:0}} onClick={()=>setModalTareas(true)}>+ Nueva / ver todas</span>
              <span style={{fontSize:10,color:'var(--grl)',cursor:'pointer',fontWeight:400,textTransform:'none',letterSpacing:0}} onClick={()=>setPanelAbierto(null)}>Cerrar</span>
            </span>
          </div>
          {tareasPend.length===0 ? <div style={{fontSize:11,color:'var(--grl)'}}>Sin tareas pendientes.</div> : (
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(240px,1fr))',gap:7}}>
              {tareasPend.map((t:any)=>{
                const venc=t.fecha_limite&&t.fecha_limite<hoy, esHoy=t.fecha_limite===hoy
                return (
                  <div key={t.id} style={{display:'flex',alignItems:'flex-start',gap:8,borderRadius:7,padding:'7px 10px',borderLeft:`2px solid ${venc?'var(--red)':esHoy?'var(--amb)':'var(--bm)'}`,background:venc?'var(--redl)':esHoy?'var(--ambl)':'var(--bl)'}}>
                    <div onClick={()=>completarTarea(t.id,true)} style={{width:15,height:15,borderRadius:3,border:'2px solid var(--bm)',cursor:'pointer',flexShrink:0,marginTop:1,background:'var(--w)'}} title="Marcar hecha"/>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:11,color:'var(--n)',fontWeight:300,lineHeight:1.35}}>{t.titulo}</div>
                      {t.fecha_limite&&<div style={{fontSize:9,color:venc?'var(--red)':esHoy?'#7A5800':'var(--grl)',marginTop:2,fontWeight:venc||esHoy?600:400,display:'flex',alignItems:'center',gap:3}}><Ic name="calendario" size={10}/> {t.fecha_limite}{venc?' · vencida':esHoy?' · hoy':''}</div>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {loading?<div className="loading">Cargando agenda...</div>:(
        <>
          {vista==='dia'&&<VistaDia fecha={fecha} hoy={hoy} fechaDisplay={fechaDisplay} citas={citas} totalPersonas={totalPersonas} clases={clases} abrirPanel={abrirPanel} setNuevaCita={setNuevaCita} setModal={setModal} horas={horas} pausaInicio={pausaInicio} pausaFin={pausaFin} descanso={descanso} maxPersonas={maxPersonas} tiposCita={tiposCita} tiposClase={tiposClase} setEditandoCita={setEditandoCita} abrirDatosCita={abrirDatosCita} abrirEntrenoCita={abrirEntrenoCita} setVerAlertasCita={setVerAlertasCita} alertasPaciente={alertasPaciente} tareas={tareas} completarTarea={completarTarea} setModalTareas={setModalTareas} salaFiltro={salaFiltro} tiposFiltro={tiposFiltro} salas={salas} consulta={consulta} tocaTurnos={tocaTurnos} miUserId={userId} semaforo={semaforo} lente={lente==='cobro'&&!puedeAg('cobros')?'normal':lente}
            turnos={turnos} perfiles={perfiles} onTurnos={cargar}/>}
          {vista==='semana'&&<VistaSemana fecha={fecha} hoy={hoy} citas={citas} getFechasSemana={getFechasSemana} setFecha={setFecha} setVista={setVista} setNuevaCita={setNuevaCita} setModal={setModal} abrirPanel={abrirPanel} horas={horas} pausaInicio={pausaInicio} pausaFin={pausaFin} tiposCita={tiposCita} tiposClase={tiposClase} maxPersonas={maxPersonas} setEditandoCita={setEditandoCita} alertasPaciente={alertasPaciente} setVerAlertasCita={setVerAlertasCita} soloHueco={soloHueco} semaforo={semaforo} salas={salas} turnos={turnos} tareas={tareas} perfiles={perfiles} completarTarea={completarTarea}/>}
          {vista==='mes'&&<VistaMes fecha={fecha} hoy={hoy} citas={citas} getDiasMes={getDiasMes} setFecha={setFecha} setVista={setVista} pacientes={pacientes} tiposClase={tiposClase} onEditarMulti={(cts:any[],nombre:string,pacienteId:string)=>setEditandoMulti({citas:cts,nombre,pacienteId})} maxPersonas={maxPersonas} eventos={eventos} tareas={tareas} perfiles={perfiles} completarTarea={completarTarea}/>}
        </>
      )}



      {/* SEGUIR CON LAS SESIONES · solo al venir de una valoración.
          La cita sin sesión no se nota hasta que el paciente está delante, así que el
          paso siguiente se ofrece aquí y no se deja a la memoria. */}
      {ofrecerSesiones && (
        <div className="modal-bg" onClick={e=>{if(e.target===e.currentTarget)setOfrecerSesiones(null)}}>
          <div className="modal" style={{width:420,textAlign:'center'}}>
            <div style={{color:'var(--g)',marginBottom:8}}><Ic name="ok" size={40} strokeWidth={1.5}/></div>
            <div style={{fontSize:16,fontWeight:400,color:'var(--n)',marginBottom:6}}>
              {ofrecerSesiones.citas===1 ? 'Cita creada' : `${ofrecerSesiones.citas} citas creadas`}
            </div>
            <div style={{fontSize:13,color:'var(--gr)',lineHeight:1.6,marginBottom:16}}>
              Le falta la sesión. Puedes repartírsela ahora en todas sus citas de una vez.
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:8}}>
              <button className="btn btn-p" style={{justifyContent:'center',padding:'11px'}}
                onClick={()=>router.push(`/pacientes/${ofrecerSesiones.pacienteId}?tab=entreno`)}>
                <Ic name="entreno" size={14}/> Asignarle las sesiones
              </button>
              <button className="btn btn-t" onClick={()=>{setOfrecerSesiones(null);setDesdeValoracion(null)}}>
                Ahora no · queda avisado en la lista
              </button>
            </div>
          </div>
        </div>
      )}

      {modal&&!consulta&&<ModalNuevaCita fechaDisplay={fechaDisplay} pacientes={pacientes} nuevaCita={nuevaCita} setNuevaCita={setNuevaCita} guardando={guardando} recuperacionesPaciente={recuperacionesPaciente} cargarRecuperaciones={cargarRecuperaciones} crearCita={crearCita} onCerrar={()=>setModal(false)} SesionSelector={SesionSelector} horas={horas} tiposCita={tiposCita} tiposClase={tiposClase} salas={salas} tareas={tareas} perfiles={perfiles}/>}
      {editandoCita&&!consulta&&<ModalEditarCita editandoCita={editandoCita} setEditandoCita={setEditandoCita} guardando={guardando} guardarEdicionCita={guardarEdicionCita} onCerrar={()=>setEditandoCita(null)} horas={horas} tiposCita={tiposCita} tiposClase={tiposClase} cambiarEstadoCita={cambiarEstadoCita} eliminarCita={eliminarCita} salas={salas}/>}
      {editandoMulti&&!consulta&&<ModalEditarCitas citas={editandoMulti.citas} pacienteNombre={editandoMulti.nombre} pacienteId={editandoMulti.pacienteId} horas={horas} salas={salas} tiposClase={tiposClase} maxPersonas={maxPersonas} guardando={guardando} onGuardar={guardarCitasMultiple} onEstado={cambiarEstadoCita} onEliminar={borrarCitaDirecto} onCrear={crearCitaSuelta} onCerrar={()=>setEditandoMulti(null)}/>}
      {verDatosCita&&!consulta&&<ModalDatosCita verDatosCita={verDatosCita} guardando={guardando} cambiarEstado={cambiarEstado} horas={horas} onCerrar={()=>setVerDatosCita(null)}/>}
      {/* EL ENTRENO DESDE LA AGENDA ES EL TALLER, con solo ese paciente y en columnas: mismo
          aspecto y mismas funciones que en la sala, en vez de una ventana distinta. */}
      {verEntrenoCita&&(
        <div style={{position:'fixed',inset:0,zIndex:100,background:'rgba(38,40,37,.28)',backdropFilter:'blur(3px)',display:'flex',justifyContent:'center',padding:'16px'}}
          onClick={e=>{ if(e.target===e.currentTarget){ setVerEntrenoCita(null); setVistaEntreno('entreno'); cargar() } }}>
          <div style={{width:'min(1100px,100%)',background:'#F2F1EC',borderRadius:22,padding:'14px 18px',overflow:'auto',boxShadow:'0 20px 60px rgba(38,40,37,.2)'}}>
            <div className="vista-sw" style={{margin:'0 auto 10px',width:'fit-content'}}>
              {([['entreno','entreno','Entreno'],['programacion','calendario','Programación']] as const).map(([k,ic,l])=>(
                <button key={k} className={`vista-b ${vistaEntreno===k?'on':''}`} onClick={()=>setVistaEntreno(k)}><Ic name={ic} size={12}/> {l}</button>
              ))}
            </div>
            {vistaEntreno==='programacion' ? (
              <div style={{maxWidth:560,margin:'0 auto',paddingBottom:10}}>
                {/* Mover sesiones entre días es PLANIFICAR: desde el nivel 3. El 2 cambia solo la de
                    hoy (otra suya o de la biblioteca); el 1 solo mira. */}
                <ProgramacionCitas pacienteId={verEntrenoCita.paciente_id} citaFoco={verEntrenoCita.id} volver="/agenda" soloVer={!puedeAg('cambiar_sesion')} soloHoy={!puedeAg('editar_plan')}
                  etiqueta={`${verEntrenoCita.pacientes?.nombre_clinica || verEntrenoCita.pacientes?.nombre || ''}`.trim()}
                  onCambio={()=>{ setVersionEntreno(v=>v+1); cargar() }}/>
              </div>
            ) : (
              <ModoClase key={versionEntreno} solo={{ fecha: verEntrenoCita.fecha, hora: String(verEntrenoCita.hora||'').slice(0,5), pacienteId: verEntrenoCita.paciente_id,
                onCerrar: ()=>{ setVerEntrenoCita(null); setVistaEntreno('entreno'); cargar() } }}/>
            )}
          </div>
        </div>
      )}
      {verAlertasCita&&<ModalAlertasCita verAlertasCita={verAlertasCita} onCerrar={()=>setVerAlertasCita(null)}
        onCambio={async()=>{ const { data: alPac } = await supabase.from('alertas_paciente').select('*').eq('activa',true); setAlertasPaciente(alPac||[]) }}/>}
      {apuntar&&<Velo titulo="Apuntar de un paciente" sub="Actualmente · molestia · nota" onCerrar={()=>setApuntar(false)}>
        <ApuntarPaciente/>
        <div className="gc-pie"><button className="btn btn-p btn-sm" onClick={()=>setApuntar(false)}>Listo</button></div>
      </Velo>}
      {modalTareas&&<ModalTareas tareas={tareas} perfiles={perfiles} pacientes={pacientes} userId={userId} crearTarea={crearTarea} completarTarea={completarTarea} borrarTarea={borrarTarea} onCerrar={()=>setModalTareas(false)}/>}
    </>
  )
}
// restore
