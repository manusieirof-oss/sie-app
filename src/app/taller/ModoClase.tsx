'use client'
import ChipPulso, { NombrePulso } from '@/components/ChipPulso'
import { catalogoEjercicios } from '@/lib/catalogoEjercicios'
import CaraPaciente from '@/components/CaraPaciente'
import MetodoParte from './MetodoParte'
import { cargarMetodos, aplicarMetodo, METODOS_DEFECTO, seriesConProgresion, type ValoresMetodo, type ValoresMetodoP } from '@/lib/metodos'
import { pulsoActivo, hayPulso } from '@/lib/pulsoVivo'
import { apuntarHistorial, diasActiva, AVISO_DIAS_DEFECTO } from '@/lib/sesionViva'
import { avisosDeCondiciones } from '@/lib/avisosZona'
import { cargarReglas } from '@/lib/reglasClinicas'
import { planDeCarga, admitePropuesta, proponerSeries } from '@/lib/propuestaCarga'
import { useState, useRef, useEffect } from 'react'
import TodosTaller from './TodosTaller'
import { VeloAnadir } from './GestionCita'
import RoscoCita from './RoscoCita'
import { usePuede } from '@/lib/permisos'
import { supabase } from '@/lib/supabase'
import { modoParte, textoModo, descansoDeParte, transicionDeParte, descansoEfectivo, duplicarSesion, itemDeEjercicio } from '@/lib/sesiones'
import { textoDescanso } from '@/lib/capacidades'
import { repetidosSemana, type Repetido, diasDeFalta } from '@/lib/repetidosSemana'
import { enModoPractica } from '@/lib/practica'
import { partesMedida, idMedida, volumenDeUltimaVez } from '@/lib/medida'
import { normalizar } from '@/lib/texto'
import { alternarItem, itemMarcado } from '@/lib/ejecucion'
import { guardarVias, resolverVia } from '@/lib/objetivos'
import { propuestaDeEjecucion, sugeridosTaller } from '@/lib/propuestas'
import { pacientesDelDia, horasDelDia, horaActual } from '@/lib/taller'
import { rutaDeAsignacion } from '@/lib/asignarCita'
import { MOTIVOS_CAMBIO, nombreMotivo, cambiosDeCitas, registrarCambio, type CambioSesion } from '@/lib/cambioSesion'
import { useRouter } from 'next/navigation'
import { Ic } from '@/lib/icons'
import { hoyISO } from '@/lib/fechas'
import { aplicarAjustes, sinAjustes } from '@/lib/ajustesCita'
import { rotarVariantes } from '@/lib/rotarVariantes'
import { sinMaterialDelCentro } from '@/lib/montarCalor'
import { avisarGuia } from '@/lib/guiaEventos'
import { testsPorDia, pendientesHoy, moverTestDeEvaluacion, fijarDiaDeTest, ORIGENES, type EvaluacionPendiente } from '@/lib/evaluaciones'
import { testsPorConfirmar, confirmarAMano } from '@/lib/mantenimiento'
import { registrarResultadoTest, ladoOpuesto, esPatologia } from '@/lib/tests'
import { sugerirObjetivos } from '@/lib/ejercicioObjetivos'
import PulsoClase from './PulsoClase'
import ModalRealizarTest, { ladoVacio } from '@/components/ModalRealizarTest'
import RejillaParte from './RejillaParte'
import ExploradorEjercicios from '@/components/ExploradorEjercicios'
import { igualesA } from '@/lib/ejercicios'
import { traerTodo } from '@/lib/paginar'
import IconosContexto from './IconosContexto'
import HojaLibre from '@/components/HojaLibre'
import { leerHoja, registrosDeHoja, type Hoja } from '@/lib/hoja'
import { CAMPOS_MEDIDA, CAMPOS_SERIE, serieLlena, antesDeClase, sinEjerciciosBorrados, cerrarBorrador, guardarBorradorEjercicio, partePos, clavePendiente, apuntarPendiente, quitarPendiente, cuantosPendientes, leerPendientes, enviarPendientes } from './guardarTaller'
import ClaseEnCurso from './ClaseEnCurso'
import CabeceraTaller from './CabeceraTaller'
import VeloCambioSesion from './VeloCambioSesion'
import VeloSustituir from './VeloSustituir'
import FichasPersonas from './FichasPersonas'

// Ver lib/fechas: por UTC esto daba ayer entre las 00:00 y las 02:00.
const hoy = hoyISO

/* MODO SOLO: el entreno de UN paciente abierto desde la agenda. Es el mismo taller
   (mismo guardado, mismas reglas), con su cita fijada y en la vista de columnas, para
   que entrar desde la agenda se vea y funcione igual que en la sala. */
export type SoloTaller = { fecha: string, hora: string, pacienteId: string, onCerrar?: () => void }

/** Cambia cómo se mide hoy un ejercicio por el material: la carga manda en las casillas
    (con peso sale la de kg) y se recuerda para guardarla. Sin nada, vuelve a la biblioteca. */
function aplicarMaterial(e: any, carga: string | null, material: string | null) {
  const base = e.tipoBase || e.tipo_medida
  e.carga = carga || null
  e.material = (material || '').trim() || null
  e.tipo_medida = carga ? idMedida(carga as any, partesMedida(e.tipo_medida || base).volumen) : base
}

export default function ModoClase({ solo }: { solo?: SoloTaller } = {}) {
  // Las reglas de Clínico (qué evitar) llegan una vez; al llegar se repinta para que
  // salgan los avisos en los ejercicios. Ver lib/reglasClinicas.
  const [, setReglasV] = useState(0)
  useEffect(() => { cargarReglas(); const f = () => setReglasV(v => v + 1); window.addEventListener('sie-reglas', f); return () => window.removeEventListener('sie-reglas', f) }, [])
  // NIVELES (lib/permisos). El principiante da la clase tal como está planificada: apunta,
  // marca hechos y faltas. Cambiar ejercicios o sesiones, desde el nivel 2; tocar cómo
  // se mide un ejercicio en la biblioteca (vale para todos), desde el 3.
  const puede = usePuede()
  const cambiaEj = puede('cambiar_ejercicios'), cambiaSes = puede('cambiar_sesion')
  // Añadir a alguien sin cita es crear una cita (como en la agenda); los tests son valoración.
  const editaAgenda = puede('editar_agenda'), haceTests = puede('valoracion')
  /* FALTAS DESDE EL TALLER (nivel 2): marcar falta o cancelada cuando en sala nos avisan.
     Cambiar de sala y añadir a la clase siguen con su permiso, como en la agenda. */
  const citasTaller = puede('citas_taller')
  // Nivel 2: cambia la clase de HOY; cambiar su sesión para siempre, desde el 3.
  const editaPlan = puede('editar_plan')
  const [fecha, setFecha] = useState(solo?.fecha || hoy())
  const [seleccion, setSeleccion] = useState<any[]>([])
  const [activo, setActivo] = useState<string>('')
  /* UNO A UNO o TODOS. Todos pone una columna por paciente: con la sala llena se ve
     de un vistazo quien va por donde. Se recuerda en este dispositivo. */
  const [vista, setVistaE] = useState<'uno'|'todos'>(solo ? 'todos' : 'uno')
  // Se lee despues de montar: leerlo al crear el estado descuadraba el render del servidor.
  useEffect(() => { if (solo) return; try { if (localStorage.getItem('taller_vista') === 'todos') setVistaE('todos') } catch {} }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const setVista = (v:'uno'|'todos') => { setVistaE(v); if (!solo) try { localStorage.setItem('taller_vista', v) } catch {} }
  /* SERIES DESPLEGADAS: filtro de vista. Encendido, las repes y el peso salen a la
     izquierda de cada ejercicio para tocarlas una a una; apagado, en la chapa de
     siempre. Se recuerda en este dispositivo. */
  const [desplegar, setDesplegarE] = useState(false)
  useEffect(() => { try { if (localStorage.getItem('taller_series') === 'fuera') setDesplegarE(true) } catch {} }, [])
  const setDesplegar = (v:boolean) => { setDesplegarE(v); try { localStorage.setItem('taller_series', v ? 'fuera' : 'chapa') } catch {} }

  /* ── QUIEN ESTA CON CADA PACIENTE (presencia en directo) ─────────────────────
     Varias tablets y ordenadores trabajan a la vez. Si dos apuntan al mismo
     paciente, se queda lo ultimo que se escribio. Cada dispositivo anuncia que
     paciente tiene abierto (canal de presencia de Supabase, sin tocar la base) y
     los demas lo ven en su chip. No bloquea: avisa. */
  const [enOtros, setEnOtros] = useState<Record<string, string[]>>({})
  // Cuantos dispositivos hay en cada sala (lo que tienen elegido arriba). Si alguien
  // se mueve de sala, se ve en el selector.
  const [otrosPorSala, setOtrosPorSala] = useState<Record<string, number>>({})
  const canalRef = useRef<any>(null)
  const quienRef = useRef<string>('Otro dispositivo')
  const listoCanal = useRef(false)
  useEffect(() => {
    let yo = ''
    try { yo = sessionStorage.getItem('sie-dispositivo') || '' } catch {}
    if (!yo) { yo = Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('sie-dispositivo', yo) } catch {} }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
    const tipo = /iPad|Tablet|Android/i.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document) ? 'tablet' : 'ordenador'
    supabase.auth.getUser().then(({ data }) => {
      const u = data.user?.email?.split('@')[0]
      quienRef.current = u ? `${u} · ${tipo}` : `otro ${tipo}`
    })
    const ch = supabase.channel('taller-presencia', { config: { presence: { key: yo } } })
    ch.on('presence', { event: 'sync' }, () => {
      const st: any = ch.presenceState()
      const m: Record<string, string[]> = {}
      const ps: Record<string, number> = {}
      Object.entries(st).forEach(([k, metas]: any) => {
        if (k === yo) return
        ;(metas || []).forEach((x: any) => {
          if (x?.pid) (m[x.pid] ||= []).push(x.quien || 'otro dispositivo')
          if (x?.sala) ps[x.sala] = (ps[x.sala] || 0) + 1
        })
      })
      setEnOtros(m); setOtrosPorSala(ps)
    }).subscribe((estado: string) => {
      if (estado === 'SUBSCRIBED') { listoCanal.current = true; anunciar() }
    })
    canalRef.current = ch
    return () => { listoCanal.current = false; supabase.removeChannel(ch) }
  }, [])
  const activoRef = useRef<string>('')
  const salaRef = useRef<string>('')
  function anunciar() {
    if (!listoCanal.current) return
    canalRef.current?.track({ pid: activoRef.current || null, sala: salaRef.current || null, quien: quienRef.current })
  }

  /**
   * HOJA LIBRE. Una sesion dibujada no tiene partes: lo que se apunta son sus casillas.
   *
   * La hoja se lee por sesion y no viaja en `seleccion`: al cambiar la sesion de un
   * paciente desde aqui se rehace su fila por otro camino, y asi no hay que acordarse
   * de traerla en los dos. `undefined` = aun no leida; `null` = sesion normal.
   *
   * Lo apuntado se guarda tambien en sessionStorage mientras se escribe: si se recarga
   * la pagina a media clase no se pierde. A la base va al "Guardar y finalizar".
   */
  /**
   * BLOQUES PLEGADOS. Plegar lo ya hecho deja a la vista lo que queda, que es lo que
   * se mira en mitad de la clase. Por paciente y parte: plegar el calentamiento de uno
   * no pliega el de otro. No se guarda: al recargar vuelven abiertos, que es lo seguro.
   */
  const [plegadas, setPlegadas] = useState<Set<string>>(new Set())
  /* «ARREGLAR EJERCICIOS» (cambiar en la sala cómo se mide un ejercicio en la biblioteca)
     se quitó: cambiaba la naturaleza del ejercicio para todos desde mitad de una clase.
     Cómo se mide se cambia en la biblioteca; en la sala, solo reps o segundos para ese
     paciente. */
  const alternarPlegada = (k: string) => setPlegadas(prev => {
    const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n
  })
  /**
   * EJERCICIOS QUE NO SE HICIERON. Se parte de que la sesion se hace entera: lo que
   * se marca es la excepcion, no cada ejercicio hecho. Por paciente, sesion y dia; va
   * a sessionStorage para que recargar a media clase no lo pierda.
   */
  const [noHechos, setNoHechos] = useState<Record<string, number[]>>({})
  const claveNoHecho = (pid: string, sid: string) => `sie-nohecho:${pid}:${sid}:${fecha}`
  const leerNoHechos = (pid: string, sid: string): number[] => {
    const k = claveNoHecho(pid, sid)
    if (k in noHechos) return noHechos[k]
    try { return JSON.parse(sessionStorage.getItem(k) || '[]') } catch { return [] }
  }
  function ponerNoHechos(pid: string, sid: string, lista: number[], soloAqui = false) {
    const k = claveNoHecho(pid, sid)
    try { sessionStorage.setItem(k, JSON.stringify(lista)) } catch {}
    setNoHechos(prev => ({ ...prev, [k]: lista }))
    /* TAMBIÉN EN SU CITA (citas.no_hechos, por el sitio del ejercicio en la sesión). Solo
       en esta pestaña se perdía al salir del torno o en otra tablet, y volvía a salir
       como pendiente. Sin la columna (falta el SQL) sigue como antes. */
    if (soloAqui) return
    const item = seleccionRef.current.find((x:any) => x.paciente.id === pid)
    if (!item?.citaId) return
    const pos = lista.map(ei => item.datos?.[ei]?.pos).filter(Boolean)
    supabase.from('citas').update({ no_hechos: pos }).eq('id', item.citaId)
      .then(({ error }) => { if (error) console.warn('no_hechos', error.message) })
  }
  /**
   * Marcar "no lo hizo" borra lo que hubiera apuntado de ese ejercicio hoy: si no se
   * hizo, sus cifras no pueden llegar a la progresion. Desmarcar no recupera nada.
   */
  async function alternarNoHecho(pid: string, sid: string, ei: number) {
    avisarGuia('nolohizo')
    const lista = leerNoHechos(pid, sid)
    if (lista.includes(ei)) { ponerNoHechos(pid, sid, lista.filter(x => x !== ei)); return }
    ponerNoHechos(pid, sid, [...lista, ei])
    const key = `${pid}_${ei}`
    if (timers.current[key]) { clearTimeout(timers.current[key]); delete timers.current[key]; setPendientes(p=>Math.max(0,p-1)) }
    const ej = seleccion.find(s=>s.paciente.id===pid)?.datos?.[ei]
    if (!ej) return
    let q = supabase.from('registros_ejercicio').delete()
      .eq('paciente_id', pid).eq('sesion_id', sid).eq('finalizado', false)
    q = ej.ejercicio_id ? q.eq('ejercicio_id', ej.ejercicio_id) : q.is('ejercicio_id', null).eq('ejercicio_nombre', ej.nombre)
    q = ej.variante ? q.eq('variante', ej.variante) : q.is('variante', null)
    await q
    setSeleccion(prev => prev.map(s => {
      if (s.paciente.id !== pid) return s
      const datos = [...s.datos]; if (datos[ei]) datos[ei] = { ...datos[ei], guardado: false }
      return { ...s, datos }
    }))
  }
  const [hojas, setHojas] = useState<Record<string, Hoja | null>>({})
  const [hechosHoja, setHechosHoja] = useState<Record<string, Record<string, string>>>({})
  const claveHechos = (pid: string, sid: string) => `sie-hoja-hechos:${pid}:${sid}:${fecha}`
  const timers = useRef<Record<string, any>>({})
  const restaurado = useRef(false)
  // Un `ref` no vuelve a disparar los efectos al cambiar, así que la carga automática
  // necesita saberlo por estado: si no, al terminar la restauración no se enteraba nadie y
  // el taller se quedaba vacío hasta tocar el selector.
  const [listo, setListo] = useState(false)
  const SKEY = 'taller_clase'
  const [objetivosLib, setObjetivosLib] = useState<any[]>([])
  const [objsPorPaciente, setObjsPorPaciente] = useState<Record<string,any[]>>({})
  /** Los objetivos que el taller ya ha dejado como «cosa a mejorar» (lib/propuestas), por paciente. */
  const [sugPorPaciente, setSugPorPaciente] = useState<Record<string,string[]>>({})
  const [ctxPorPaciente, setCtxPorPaciente] = useState<Record<string,any>>({})
  /**
   * LO QUE HAY QUE MEDIRLE HOY.
   *
   * Sale de la evaluacion de su ciclo: se programa semanas antes desde la ficha y
   * tiene que llegar a la sala solo, igual que la sesion. Si hubiera que acordarse
   * de mirarlo, no serviria de nada haberlo programado.
   */
  const [testsHoy, setTestsHoy] = useState<Record<string, any[]>>({})
  // Lo programado para evaluar (revaloración, ficha, tras un test) que toca hoy o ya tocaba.
  const [evalHoy, setEvalHoy] = useState<Record<string, EvaluacionPendiente[]>>({})
  /** Logrados que toca confirmar y no tienen test: se miran y se dicen. */
  const [sinTest, setSinTest] = useState<Record<string, any[]>>({})
  /** El arbol entero, para cruzar zona de molestia con etiqueta de ejercicio. */
  const [etiquetas, setEtiquetas] = useState<any[]>([])
  // CAMBIAR UN EJERCICIO SOLO HOY (material ocupado, la sala no da...). Que ficha y
  // que hueco se esta cambiando; el catalogo se lee la primera vez que hace falta.
  const [sustituyendo, setSustituyendo] = useState<{ pid: string, i: number } | null>(null)
  const [cambioSiempre, setCambioSiempre] = useState(false)
  const [catalogoEj, setCatalogoEj] = useState<any[]>([])
  const [testEnCurso, setTestEnCurso] = useState<any>(null)
  const [guardandoTest, setGuardandoTest] = useState(false)
  const [listaTests, setListaTests] = useState(false)
  const [objsDeSesion, setObjsDeSesion] = useState<Record<string,any[]>>({})

  async function cargarObjsDeSesion(sesionId: string) {
    if (!sesionId) return
    const { data: rel } = await supabase.from('sesiones_objetivos')
      .select('objetivo_id').eq('sesion_id', sesionId)
    const ids = (rel||[]).map((r:any)=>r.objetivo_id).filter(Boolean)
    if (ids.length===0) { setObjsDeSesion(prev => ({ ...prev, [sesionId]: [] })); return }
    const { data: objs } = await supabase.from('objetivos')
      .select('id,nombre,imagen_url').in('id', ids)
    setObjsDeSesion(prev => ({ ...prev, [sesionId]: objs||[] }))
  }
  /**
   * Los cambios de sesión ya registrados en las citas de esta franja, por cita.
   *
   * Se leen al traer la franja, no se guardan en la fila del paciente: el cambio lo pudo
   * hacer otro compañero en otro ordenador hace diez minutos, y esta pantalla se abre
   * veinte veces al día.
   */
  const [cambios, setCambios] = useState<Record<string, CambioSesion>>({})
  /**
   * El panel de "¿por qué cambias la sesión?" mientras está abierto.
   *
   * Guarda a quién, qué tenía puesto y a dónde iba a ir a buscar la nueva, porque el
   * motivo se pide ANTES de salir del taller. Es donde está el paciente delante: en la
   * biblioteca ya no se acuerda uno de por qué venía.
   */
  const [cambiando, setCambiando] = useState<any>(null)
  const [pendientes, setPendientes] = useState(0)
  const [ultimoGuardado, setUltimoGuardado] = useState<Date|null>(null)
  /* LO QUE NO HA ENTRADO, A LA VISTA. Si un autoguardado fallaba (la wifi de la tablet,
     casi siempre) solo se apuntaba en la consola y arriba seguia el "Guardado 10:32" de
     la vez anterior: se seguia dando clase creyendo que estaba todo apuntado. Ahora cada
     ejercicio que no entra se anota aqui, arriba sale en rojo, y se reintenta solo con lo
     que haya en pantalla en ese momento hasta que entre. */
  const fallos = useRef<Record<string, { pid: string, ei: number, sesionId: string, fechaC: string, motivo: string }>>({})
  const [sinGuardar, setSinGuardar] = useState(0)
  const autoguardarRef = useRef<any>(null)
  autoguardarRef.current = autoguardar
  /* Lo que no entra se apunta ademas en este equipo (guardarTaller: pendientes), para
     que sobreviva a una recarga o a un apagado. El aviso rojo cuenta eso, que es todo lo
     que falta por entrar, este o no en pantalla. */
  const entro = (k: string, pk: string) => {
    delete fallos.current[k]
    quitarPendiente(pk)
    setSinGuardar(cuantosPendientes())
  }
  /* Al abrir el taller, primero se manda lo que quedo pendiente la ultima vez, y solo
     despues se carga la clase: asi lo recuperado ya sale en pantalla. Una sola vez. */
  const envioInicial = useRef<Promise<void> | null>(null)
  const esperarPendientes = () => {
    if (!envioInicial.current) envioInicial.current = enviarPendientes().catch(() => 0).then(() => setSinGuardar(cuantosPendientes()))
    return envioInicial.current
  }
  useEffect(() => {
    if (sinGuardar === 0) return
    const t = setInterval(() => {
      Object.entries(fallos.current).forEach(([k, f]) => {
        const s = seleccionRef.current.find((x:any) => x.paciente.id === f.pid)
        const ej = s?.datos?.[f.ei]
        // Ya no esta en pantalla, se le cambio la sesion o se finalizo (finalizar vuelve
        // a guardar y, si no puede, no cierra): no queda nada que reintentar.
        if (s?.finalizado && s.sesionId === f.sesionId) { entro(k, clavePendiente(f.pid, f.sesionId, f.ei)); return }
        // Ya no esta en pantalla (se cambio de dia, de hora o de sesion): deja de
        // reintentarlo la pantalla, pero sigue apuntado en el equipo y se manda abajo.
        if (!s || !ej || s.sesionId !== f.sesionId) { delete fallos.current[k]; return }
        // Si se acaba de tocar otra vez, ese guardado ya va en camino.
        if (timers.current[k]) return
        setPendientes(p => p + 1)
        autoguardarRef.current?.(f.pid, f.ei, ej, f.sesionId, f.fechaC)
      })
      // Lo pendiente que no esta en pantalla (de antes de recargar, o de otra hora).
      const enPantalla = new Set(Object.values(fallos.current).map(f => clavePendiente(f.pid, f.sesionId, f.ei)))
      enviarPendientes(enPantalla).catch(() => 0).then(() => setSinGuardar(cuantosPendientes()))
    }, 6000)
    return () => clearInterval(t)
  }, [sinGuardar])

  useEffect(() => {
    const antesDeSalir = (e: BeforeUnloadEvent) => {
      if (pendientes > 0 || sinGuardar > 0) { e.preventDefault(); e.returnValue = '' }
    }
    window.addEventListener('beforeunload', antesDeSalir)
    return () => window.removeEventListener('beforeunload', antesDeSalir)
  }, [pendientes, sinGuardar])

  /* REPETIDOS EN LA SEMANA: qué ejercicios de hoy ya hizo otro día o tiene en otra cita
     de esta semana (lib/repetidosSemana). Solo es un aviso en la tarjeta. */
  const [repPorPaciente, setRepPorPaciente] = useState<Record<string, Record<string, Repetido>>>({})
  async function cargarRepetidos(pid: string, dia: string) {
    try { const r = await repetidosSemana(pid, dia); setRepPorPaciente(prev => ({ ...prev, [pid]: r })) } catch {}
  }
  // Lo de «Actualmente» puesto o cerrado en cualquier sitio del taller: se relee su contexto.
  useEffect(() => {
    const oir = (e: any) => { if (e?.detail) cargarCtxPaciente(e.detail) }
    window.addEventListener('sie-alertas', oir); return () => window.removeEventListener('sie-alertas', oir)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  async function cargarCtxPaciente(pid: string) {
    // Las notas para el equipo de los últimos 7 días (components/ApuntarPaciente): 📝 en su cabecera.
    const hace7 = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)
    const [rm, rp, ra, rn] = await Promise.all([
      supabase.from('molestias').select('*').eq('paciente_id', pid).eq('activa', true),
      // Solo las que siguen (activas o crónicas): una resuelta ya no avisa en el taller.
      supabase.from('patologias').select('*').eq('paciente_id', pid).neq('estado', 'resuelta'),
      supabase.from('alertas_paciente').select('*').eq('paciente_id', pid).eq('activa', true),
      supabase.from('eventos_paciente').select('*').eq('paciente_id', pid).eq('tipo', 'nota').gte('fecha', hace7).order('created_at', { ascending: false }),
    ])
    setCtxPorPaciente(prev => ({ ...prev, [pid]: { molestias: rm.data||[], patologias: rp.data||[], alertas: ra.data||[], notas: rn.data||[] } }))
  }
  async function cargarTestsHoy(pid: string, dia: string) {
    pendientesHoy(pid, dia).then(l => setEvalHoy(prev => ({ ...prev, [pid]: l }))).catch(() => {})
    const [porDia, mant] = await Promise.all([testsPorDia(pid), testsPorConfirmar(pid, dia)])
    const deEval = porDia[dia] || []
    /* Y los que confirman lo ya logrado. No cuelgan de un dia: desde que vencen
       salen en cualquier clase que tenga. Si el test ya venia por la evaluacion
       es UNO, no dos: se pasa una vez. Ver `lib/mantenimiento`. */
    const yaEsta = new Set(deEval.map((x: any) => x.test.id))
    const suyos = [...deEval, ...mant.tests.filter((x: any) => yaEsta.has(x.test.id) === false)]
    setSinTest(prev => ({ ...prev, [pid]: mant.sinTest }))
    // Lo ya pasado hoy no vuelve a pedirse: el icono se apaga solo.
    const ids = suyos.map((x:any)=>x.test.id)
    const { data: hechos } = ids.length > 0
      ? await supabase.from('resultados_tests').select('test_id')
          .eq('paciente_id', pid).eq('fecha', dia).in('test_id', ids)
      : { data: [] as any[] }
    const ya = new Set((hechos||[]).map((r:any)=>r.test_id))
    setTestsHoy(prev => ({ ...prev, [pid]: suyos.map((x:any)=>({ ...x, hecho: ya.has(x.test.id) })) }))
  }

  /** Sigue bien: sube un escalon de la escalera de mantenimiento. */
  async function confirmar(pid: string, o: any) {
    await confirmarAMano(pid, o.objetivo_id, o.nombre)
    setSinTest(prev => ({ ...prev, [pid]: (prev[pid]||[]).filter((x:any)=>x.objetivo_id!==o.objetivo_id) }))
  }

  /** Lo ha perdido: se reabre por la regla de siempre, abriendo sus vias. */
  async function perdido(pid: string, o: any) {
    if (confirm(`¿«${o.nombre}» ha dejado de estar logrado?`) === false) return
    const { data } = await supabase.from('pacientes_objetivos').select('vias')
      .eq('paciente_id', pid).eq('objetivo_id', o.objetivo_id).maybeSingle()
    const vias = (Array.isArray(data?.vias) ? data!.vias : [])
      .map((v:any)=>({ ...v, resuelto:false, fecha_resuelto:null }))
    const r = await guardarVias(pid, o.objetivo_id, vias, { logradoAntes: true, contexto: 'el torno' })
    if (!r.ok) { alert('No se pudo guardar: ' + r.error); return }
    setSinTest(prev => ({ ...prev, [pid]: (prev[pid]||[]).filter((x:any)=>x.objetivo_id!==o.objetivo_id) }))
  }

  /** Abrirlo para pasarlo. Mismo formulario que la ficha y la valoracion. */
  function abrirTest(x: any, pid?: string) {
    setListaTests(false)
    const t = x.test
    const lateral = t.tipo_lado === 'lateral'
    const l = lateral ? '' : 'bilateral'
    setTestEnCurso({ pacienteId: pid || activo, items: x.items || [], test: t,
      tv: { ladoActivo: l, frecuencia_meses: t.frecuencia_meses,
            lados: l ? { [l]: ladoVacio(t) } : {} } })
  }

  /**
   * Guardarlo. Toda la logica —fila, evento, objetivos y a que evaluacion pertenece—
   * esta en `lib/tests.ts`, igual que desde la ficha: aqui solo cambia quien lo abre.
   */
  async function guardarTest() {
    if (testEnCurso == null) return
    const { test, tv, pacienteId } = testEnCurso
    const conDato = Object.keys(tv.lados||{}).filter((k:string) =>
      k && tv.lados[k]?.resultado && tv.lados[k].resultado !== 'sin_realizar')
    if (conDato.length === 0) {
      alert(test.tipo_lado === 'lateral'
        ? 'Elige el lado y marca el resultado antes de guardar.'
        : 'Marca el resultado antes de guardar')
      return
    }
    setGuardandoTest(true)
    let logrados = 0
    for (const lado of conDato) {
      const d = tv.lados[lado]
      const r = await registrarResultadoTest(pacienteId, test, {
        resultado: d.resultado, items: d.items_resultado || [],
        observaciones: d.observaciones, lado,
        fechaRepeticion: d.fecha_repeticion || null,
        contexto: 'el torno',
        otrosItems: tv.lados[ladoOpuesto(lado) || '']?.items_resultado || null,
      })
      if (r.ok === false) { alert('No se pudo guardar el resultado: ' + r.error); setGuardandoTest(false); return }
      logrados += r.logrados
    }
    setGuardandoTest(false)
    setTestEnCurso(null)
    await cargarTestsHoy(pacienteId, fecha)
    cargarObjsPaciente(pacienteId)
    if (logrados > 0) alert(`Con esto se ${logrados === 1 ? 'cierra 1 objetivo' : `cierran ${logrados} objetivos`}.`)
  }

  const [sala, setSala] = useState('')
  // Se anuncia el paciente abierto y la sala elegida a los demas dispositivos.
  useEffect(() => { activoRef.current = activo; salaRef.current = sala; anunciar() }, [activo, sala]) // eslint-disable-line react-hooks/exhaustive-deps
  // A y B por defecto, igual que la agenda: si `clinica_salas` no está puesto en Ajustes,
  // antes se quedaba en lista vacía y el selector de sala no llegaba a pintarse nunca.
  const [salas, setSalas] = useState<string[]>(['A','B'])
  const [hora, setHora] = useState('')
  const [horas, setHoras] = useState<{hora:string,n:number,porSala?:Record<string,number>}[]>([])
  // Si las franjas todavía no se han leído, `hora` vale '' y '' significa TODO EL DÍA. Sin
  // esta bandera el taller cargaba la clínica entera en cuanto abría y se corregía un
  // instante después, que es exactamente lo que se veía.
  const [horasListas, setHorasListas] = useState(false)
  const [trayendo, setTrayendo] = useState(false)
  const [avisoAgenda, setAvisoAgenda] = useState('')
  const [eligiendo, setEligiendo] = useState<any>(null)
  const router = useRouter()

  /**
   * Las franjas del día, y la de ahora puesta sola.
   *
   * SE TRABAJA POR FRANJA, NO POR DÍA. Por la clínica pueden pasar 110 personas en un día;
   * traerlas todas de golpe no sirve para nada. Al abrir el taller a las 10:05 lo que hace
   * falta es la gente de las 10:00, sin tocar nada.
   *
   * La hora elegida a mano se respeta mientras siga existiendo en el día: si estás mirando
   * la franja anterior a propósito, cambiar de sala no debe devolverte al presente.
   */
  useEffect(() => {
    let vigente = true
    setHorasListas(false)
    ;(async () => {
      /* MANDA LA HORA, NO LA SALA. Las horas salen del dia ENTERO: filtrarlas
         por sala hacia desaparecer las 07:00 del selector si ese dia solo habia
         gente en la otra, y parecia que el torno no cargaba. */
      const hs = await horasDelDia(fecha)
      if (!vigente) return   // cambió de día mientras se leía: manda lo último
      setHoras(hs)
      setHora(prev => solo ? solo.hora : (prev && hs.some(h => h.hora === prev)) ? prev : horaActual(hs))
      setHorasListas(true)
    })()
    return () => { vigente = false }
  }, [fecha])

  // Las salas se leen de Ajustes, igual que en la agenda: si mañana hay una tercera sala,
  // el taller se entera solo.
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('ajustes').select('clave,valor').eq('clave','clinica_salas').maybeSingle()
      try { const v = JSON.parse((data as any)?.valor || '[]'); if (Array.isArray(v) && v.length) setSalas(v) } catch {}
    })()
  }, [])

  /**
   * Traer de la agenda los que vienen en esa franja. Se llama sola.
   *
   * NO HAY BOTÓN. Al abrir el taller ya sabemos la fecha, la sala y la franja que está
   * corriendo: pedirle además que pulse "traer" era un paso sin decisión detrás.
   *
   * EN PANTALLA SOLO ESTÁ LA FRANJA ACTUAL. La primera versión acumulaba —cambiabas de
   * hora y los de la anterior seguían ahí— y con 110 personas al día la lista se hacía
   * inútil en dos cambios: solo cambiaba el número del selector.
   *
   * Lo ESCRITO de quien siga en la nueva franja se conserva: no se recarga su ficha, se
   * deja tal cual, porque recargarla borraría series a medio teclear. Y que alguien salga
   * de la lista no pierde nada: el autoguardado ya lo ha escrito.
   *
   * Se lee la selección por REFERENCIA y no del estado. Si `seleccion` fuera dependencia
   * del efecto que llama aquí, cada paciente añadido lo dispararía otra vez y la carga se
   * repetiría en bucle.
   */
  const trayendoRef = useRef(false)
  async function traerDeAgenda(silencio = false) {
    // Una sola a la vez: el repaso automatico no se cruza con un cambio de franja.
    if (trayendoRef.current && silencio) return
    trayendoRef.current = true
    if (!silencio) { setTrayendo(true); setAvisoAgenda('') }
    try {
      await esperarPendientes()
      let delDia = await pacientesDelDia(fecha, sala || undefined, hora || undefined)
      if (solo) delDia = delDia.filter(d => d.pacienteId === solo.pacienteId)
      /* LAS FALTAS FUERA. Salian en gris y ocupaban sitio en la sala; quien no viene no
         pinta nada en el torno. Se deshace desde la agenda. (Las canceladas ya no venian.) */
      delDia = delDia.filter(d => d.estado !== 'falta')
      /* La sala MANDA. Antes, si en la elegida no habia nadie se ensenaba la otra con un
         aviso largo arriba que descolocaba toda la cabecera. Ahora la pantalla dice, en
         el cuerpo, que en esa sala no hay nadie. */
      const previos = seleccionRef.current
      /* TODOS A LA VEZ. Se cargaba uno detrás de otro (cada uno con su sesión, su historial,
         su plan de carga…) y con 5-6 personas el cambio de franja tardaba muchos segundos.
         Ahora se piden todos en paralelo y se mantiene el orden de la agenda. */
      const lista: any[] = await Promise.all(delDia.map(async (d: any) => {
        const ya = previos.find((s:any) => s.paciente.id === d.pacienteId)
        // Lo suyo se queda como esté; de la agenda se toma lo que pueda haber cambiado
        // (marcado como falta, cambiado de sala).
        /* SALVO SI LE HAN CAMBIADO LA SESIÓN (desde la ficha, el calendario u otra tablet):
           entonces se rehace con la nueva. Antes se quedaba con la de antes (o sin sesión)
           y había que recargar la página para verla. */
        if (ya && (ya.sesionId || '') === (d.sesion?.id || '')) return ({ ...ya, estado: d.estado, sala: d.sala, hora: d.hora, duracion: d.duracion, citaId: d.citaId, posBono: d.posBono || null, pulsometro: !!(d.sesion as any)?.pulsometro })
        // La sesión de hoy es el plan CON lo ajustado para este día. Lo preparado
        // semanas antes tiene que llegar a la sala solo; si hubiera que acordarse
        // de mirarlo, no serviría de nada haberlo preparado.
        // ROTAR VARIANTES: si la sesión lo tiene, hoy toca la siguiente variante de cada ejercicio.
        const ajD = d.sesion ? await rotarVariantes(d.sesion, d.pacienteId, d.citaId, d.ajustes).catch(() => d.ajustes) : d.ajustes
        const datos = d.sesion ? await cargarDatosSesion(d.pacienteId, aplicarAjustes(d.sesion, ajD)) : []
        let objetivosSesion: any[] = []
        if (d.sesion?.id) {
          const { data: rel } = await supabase.from('sesiones_objetivos')
            .select('objetivos(id,nombre,imagen_url)').eq('sesion_id', d.sesion.id)
          objetivosSesion = (rel||[]).map((r:any)=>r.objetivos).filter(Boolean)
        }
        const item = {
          fechaClase: fecha,
          paciente: d.paciente,
          objetivosSesion,
          sesionId: d.sesion?.id || '',
          sesiones: d.disponibles,
          datos, cargado: !!d.sesion, finalizado: false,
          citaId: d.citaId, posBono: d.posBono || null, estado: d.estado, hora: d.hora, duracion: d.duracion, sala: d.sala,
          origen: d.origen, sesionVieja: d.sesionVieja,
          // Su sesión pide pulsómetro (se marca al hacerla, en el editor).
          pulsometro: !!(d.sesion as any)?.pulsometro,
          // Cuántos días lleva activa su sesión (Manu, 31 dic): se ve en el torno.
          sesionDias: d.sesion ? diasActiva(d.sesion) : null,
        }
        cargarObjsPaciente(d.pacienteId)
        cargarCtxPaciente(d.pacienteId)
        cargarRepetidos(d.pacienteId, fecha)
        cargarTestsHoy(d.pacienteId, fecha)
        return item
      }))

      const final = lista
      // Lo marcado «no lo hizo» en su cita (en esta u otra tablet) vuelve a salir marcado.
      const citasIds = lista.map((x:any) => x.citaId).filter(Boolean)
      if (citasIds.length) {
        const { data: nh, error: eNh } = await supabase.from('citas').select('id,no_hechos').in('id', citasIds)
        if (!eNh) (nh || []).forEach((c:any) => {
          const it = lista.find((x:any) => x.citaId === c.id)
          if (!it?.sesionId) return
          // Sin nada guardado se deja lo de esta tablet (lo recién marcado puede estar aún de camino).
          if (!Array.isArray(c.no_hechos)) return
          const pos: string[] = c.no_hechos
          const eis = (it.datos || []).map((e:any, i:number) => pos.includes(e.pos) ? i : -1).filter((i:number) => i >= 0)
          ponerNoHechos(it.paciente.id, it.sesionId, eis, true)
        })
      }
      /* LA CLASE QUE SE DEJA SIN GUARDAR SE AVISA. Al cambiar de franja, quien sale de
         pantalla sin finalizar pasa a un aviso con "Guardar ahora": si no se guarda,
         lo apuntado no cuenta como hecho. */
      /* SOLO SI ESA CLASE YA ACABO. Cambiar de sala o mirar otra hora no deja nada
         pendiente: en la tablet de una compania salia "sin guardar" Marisa, que
         estaba entrenando en la otra sala con otra tablet. */
      const ahoraMin = new Date().getHours() * 60 + new Date().getMinutes()
      const acabada = (x:any) => (x.fechaClase || fecha) < hoy() || (() => {
        const [h, m] = String(x.hora || '00:00').split(':').map(Number)
        return h * 60 + m + 90 < ahoraMin
      })()
      const dejados = porCerrar(previos.filter((s:any) => !final.some((f:any) => f.paciente.id === s.paciente.id))).filter(acabada)
      buscarViejos()
      if (dejados.length > 0) setPendClase(prev => [
        ...prev.filter((x:any) => !dejados.some((d:any) => d.citaId === x.citaId)), ...dejados])
      /* Con lo ULTIMO de cada uno: si mientras se leia la agenda se apunto una serie,
         la lista de arriba es de antes y la pisaria. Se cogen los datos vivos. */
      setSeleccion(prev => final.map((f:any) => {
        const vivo = prev.find((x:any) => x.paciente.id === f.paciente.id)
        // Si le han cambiado la sesión, manda la nueva (antes se quedaba la de antes, o
        // ninguna, y al finalizar no se guardaba nada de esa persona).
        return vivo && (vivo.sesionId || '') === (f.sesionId || '') ? { ...vivo, estado: f.estado, sala: f.sala, hora: f.hora, citaId: f.citaId } : f
      }))
      // Quién trae hoy una sesión distinta de la que se le había planificado.
      setCambios(await cambiosDeCitas(delDia.map(d => d.citaId).filter(Boolean)))
      // Si el que estaba abierto ya no está en la franja, no se deja un panel colgado.
      setActivo(a => final.some((x:any) => x.paciente.id === a) ? a : (final[0]?.paciente.id || ''))

      // AQUÍ NO SE CUENTA NADA. El recuento de "a X les falta sesión" se calcula en el
      // render a partir de la lista viva. Antes se congelaba en este texto y, al ponerle
      // la sesión a alguien, seguía diciendo que le faltaba a uno: el aviso hablaba de un
      // momento que ya había pasado. Mismo motivo por el que la versión de una sesión sale
      // de la cadena y no de una columna.
      setAvisoAgenda('')
    } catch (e: any) {
      // Antes esto no existía y el fallo salía como "no hay citas", que es mentira y manda
      // a buscar el problema al sitio equivocado.
      setAvisoAgenda(e?.message || 'No se ha podido leer la agenda')
    } finally { setTrayendo(false); trayendoRef.current = false }
  }

  /* CLASES DE DIAS ANTERIORES SIN GUARDAR. El aviso de franja solo vive mientras el
     taller esta abierto; esto mira la base al entrar, asi que sobrevive a cerrar la
     pagina. Solo se guarda lo que se llego a apuntar: lo no tocado de esos dias no
     se reconstruye. */
  /* CLASES SIN GUARDAR, SACADAS DE LA AGENDA. Antes el aviso salia de lo apuntado,
     y una clase en la que no se escribio nada (lo normal con la regla del gris) no
     dejaba rastro: no se avisaba y se perdia. Ahora: citas ya pasadas, con sesion,
     a las que vino (o sin marcar), y sin nada finalizado ese dia. Ultimos 7 dias. */
  const [viejos, setViejos] = useState<any[]>([])
  const [guardandoViejos, setGuardandoViejos] = useState(false)
  async function buscarViejos() {
    const d = new Date(hoy() + 'T12:00:00'); d.setDate(d.getDate() - 7)
    const desde = d.toISOString().slice(0, 10)
    /* SOLO LO QUE HACE FALTA PARA SABER SI HAY ALGO SIN GUARDAR. Traía la semana entera
       con cada sesión completa, cada minuto y en cada tablet: decenas de megas por minuto,
       y fue lo que agotó el plan gratis de Supabase. Lo completo se pide al guardar. */
    const { data: citas } = await supabase.from('citas')
      .select('id,fecha,hora,estado,paciente_id,guardada:ajustes->guardada, pacientes(id,nombre,apellidos,nombre_clinica), sesiones:sesion_id(id,hoja)')
      .not('sesion_id', 'is', null).not('paciente_id', 'is', null)
      .in('estado', ['programada', 'realizada']).gte('fecha', desde).lte('fecha', hoy())
      .order('fecha').order('hora')
    const ahora = new Date()
    const minAhora = ahora.getHours() * 60 + ahora.getMinutes()
    // Las de hoy, solo si ya acabaron (hora + 90 min): la que esta en marcha no es pendiente.
    const pasadas = (citas || []).filter((c: any) => {
      // Las de hoja libre se guardan por su propio camino; aqui no hay series que cerrar.
      const ses = Array.isArray(c.sesiones) ? c.sesiones[0] : c.sesiones
      if (!ses || ses.hoja) return false
      // Ya se guardó (aunque no quedara ningún registro): no se vuelve a avisar.
      if (c.guardada) return false
      if (c.fecha < hoy()) return true
      const [h, m] = String(c.hora || '00:00').split(':').map(Number)
      return h * 60 + m + 90 < minAhora
    })
    if (pasadas.length === 0) { setViejos([]); return }
    const pids = Array.from(new Set(pasadas.map((c: any) => c.paciente_id)))
    /* PAGINADO. Supabase corta en 1000 filas sin avisar: con toda la semana de todos
       los pacientes se pasaba de largo, los registros de Marisa y Jacobo de hoy
       quedaban fuera del corte y salian como "sin guardar" estando guardados. */
    const { filas: fin } = await traerTodo((d, h) => supabase.from('registros_ejercicio').select('id,paciente_id,fecha')
      .eq('finalizado', true).in('paciente_id', pids).gte('fecha', desde).order('id').range(d, h))
    const hechas = new Set((fin || []).map((r: any) => r.paciente_id + '|' + r.fecha))
    setViejos(pasadas.filter((c: any) => !hechas.has(c.paciente_id + '|' + c.fecha)))
  }
  /* SE VUELVE A MIRAR SOLO. Se calculaba una vez al abrir el taller: si otra tablet
     guardaba a Marisa despues, aqui seguia saliendo "sin guardar" hasta recargar.
     Ahora se repasa cada minuto, al volver a la pestaña y al cambiar de franja. */
  useEffect(() => {
    buscarViejos()
    const t = setInterval(buscarViejos, 5 * 60 * 1000)
    const alVolver = () => { if (document.visibilityState === 'visible') buscarViejos() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /** Guarda cada clase pendiente como si se hubiera pulsado Finalizar ese dia. */
  async function guardarViejos() {
    setGuardandoViejos(true)
    // Ahora sí, completas: la sesión y el paciente enteros, solo de las que se guardan.
    const { data: completas } = viejos.length ? await supabase.from('citas')
      .select('id,fecha,hora,estado,ajustes,paciente_id, pacientes(id,nombre,apellidos,nombre_clinica,sexo,fecha_nacimiento,foto_url), sesiones:sesion_id(*)')
      .in('id', viejos.map((v: any) => v.id)) : { data: [] as any[] }
    for (const c of (completas || [])) {
      const ses = Array.isArray(c.sesiones) ? c.sesiones[0] : c.sesiones
      const pac = Array.isArray(c.pacientes) ? c.pacientes[0] : c.pacientes
      if (!ses || !pac) continue
      const datos = await cargarDatosSesion(c.paciente_id, aplicarAjustes(ses, c.ajustes), c.fecha)
      await finalizarPaciente(c.paciente_id, { paciente: pac, sesionId: ses.id, datos, citaId: c.id,
        estado: c.estado, hora: (c.hora || '').slice(0, 5), fechaClase: c.fecha })
    }
    setGuardandoViejos(false)
    buscarViejos()
  }

  // Gente de una franja anterior que se quedo sin guardar al cambiar de franja.
  const [pendClase, setPendClase] = useState<any[]>([])
  const [cerrandoClase, setCerrandoClase] = useState(false)
  /** Menú de «Finalizar» cuando en pantalla hay más de una clase (varias salas u horas). */
  const [menuFin, setMenuFin] = useState(false)
  const seleccionRef = useRef<any[]>([])
  useEffect(() => { seleccionRef.current = seleccion }, [seleccion])

  // Cargar sola al abrir y cada vez que cambia el día, la sala o la franja.
  //
  // Se esperan las DOS cosas: los filtros recuperados y las franjas del día leídas. Con
  // solo la primera, `hora` seguía vacía y la primera carga se traía el día entero.
  useEffect(() => {
    if (!listo || !horasListas) return
    traerDeAgenda()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha, sala, hora, listo, horasListas])

  /* LA AGENDA SE VUELVE A MIRAR SOLA cada 30 s y al volver a la pestaña. Si alguien se
     quitaba o se marcaba falta en la agenda, el torno seguia ensenandolo hasta cambiar
     de franja. Lo apuntado no se toca: solo entra o sale gente y se actualiza su cita. */
  const repasoRef = useRef<() => void>(() => {})
  /* EL REPASO MIRA POCO. Cada 30 s se traía la clase entera (citas, sesiones completas
     de cada paciente…) aunque no hubiera cambiado nada. Ahora se pide solo una «firma»
     ligera de las citas de la franja (quién, estado, sala, sesión) y la carga completa
     solo si esa firma cambia. */
  const firmaRef = useRef('')
  repasoRef.current = async () => {
    if (!listo || !horasListas) return
    refrescarHoras() // solo las horas: es ligero
    let q = supabase.from('citas').select('id,hora,sala,estado,sesion_id,paciente_id').eq('fecha', fecha).neq('estado', 'cancelada')
    if (sala) q = q.eq('sala', sala)
    const { data, error } = await q
    if (error) return
    const firma = (data || []).filter((c: any) => !hora || String(c.hora || '').slice(0, 5) === hora)
      .map((c: any) => [c.id, c.estado, c.sala, c.sesion_id, String(c.hora || '').slice(0, 5)].join(':')).sort().join('|')
    if (firma === firmaRef.current) return
    firmaRef.current = firma
    traerDeAgenda(true)
  }
  useEffect(() => {
    const t = setInterval(() => repasoRef.current(), 30 * 1000)
    const alVolver = () => { if (document.visibilityState === 'visible') repasoRef.current() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver) }
  }, [])
  async function refrescarHoras() { const hs = await horasDelDia(fecha); setHoras(hs) }

  // Velos de la cita (tocar la foto) y de añadir a alguien a la clase.
  const [citaVelo, setCitaVelo] = useState<string | null>(null)
  const [anadiendoPac, setAnadiendoPac] = useState(false)
  /** Valores de partida de cada método (Ajustes → Entrenador). */
  const [metodos, setMetodos] = useState<Record<string, ValoresMetodo>>(METODOS_DEFECTO)
  useEffect(() => { cargarMetodos().then(setMetodos).catch(() => {}) }, [])
  /** Panel de pulsómetros abierto (el ❤ de la cabecera). */
  const [pulsoAbierto, setPulsoAbierto] = useState(false)
  /** Rehacer la clase de UNA persona con lo último de su sesión y su cita (p. ej. al activar rotar). */
  const recargarPersona = (pid: string) => {
    seleccionRef.current = seleccionRef.current.map((x:any) => x.paciente.id === pid ? { ...x, sesionId: '§rehacer' } : x)
    traerDeAgenda()
  }
  const trasCita = (aviso?: string) => {
    setCitaVelo(null); setAnadiendoPac(false)
    if (aviso) alert(aviso)
    traerDeAgenda(); refrescarHoras()
  }

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('objetivos').select('id,nombre,imagen_url').eq('activo',true).order('nombre')
      setObjetivosLib(data||[])
      const { data: ets } = await supabase.from('etiquetas').select('id,nombre,categoria,padre_id')
      setEtiquetas(ets||[])
    })()
  }, [])

  async function cargarObjsPaciente(pid: string) {
    const { data } = await supabase.from('pacientes_objetivos').select('objetivo_id,origen,vias').eq('paciente_id', pid)
    setObjsPorPaciente(prev => ({ ...prev, [pid]: data||[] }))
    const sug = await sugeridosTaller(pid)
    setSugPorPaciente(prev => ({ ...prev, [pid]: sug }))
  }

  async function toggleObjetivo(pid: string, objetivoId: string, ejercicioId?: string, ejercicioNombre?: string) {
    const actuales = objsPorPaciente[pid] || []
    const existe = actuales.find((o:any)=>o.objetivo_id===objetivoId)
    const ref = ejercicioId || ''
    const etiqueta = ejercicioNombre ? ('Ejercicio: ' + ejercicioNombre) : 'Ejecucion'
    if (existe) {
      const vias = Array.isArray(existe.vias) ? existe.vias : []
      const restantes = vias.filter((v:any)=>!(v.tipo==='ejecucion' && v.ref===ref))
      if (restantes.length===0) {
        const { error } = await supabase.from('pacientes_objetivos')
          .delete().eq('paciente_id', pid).eq('objetivo_id', objetivoId)
        if (error) { alert('Error: '+error.message); return }
      } else {
        const r = await guardarVias(pid, objetivoId, restantes, { logradoAntes: !!existe.logrado, contexto: 'la ejecución' })
        if (!r.ok) { alert('Error: '+r.error); return }
      }
    } else {
      /* SI NO LO TIENE, YA NO SE LE PONE: queda como «cosa a mejorar» con este objetivo
         sugerido, y en su ficha se decide (lib/propuestas). Otro toque la quita. */
      const nom = objetivosLib.find((o:any)=>o.id===objetivoId)?.nombre || 'Objetivo'
      await propuestaDeEjecucion(pid, objetivoId, ref, nom, ejercicioNombre)
      void etiqueta
    }
    await cargarObjsPaciente(pid)
  }

  async function resolverViaEjecucionClase(pid: string, objetivoIds: string[], ejercicioId: string, resuelto: boolean) {
    for (const oid of objetivoIds) {
      await resolverVia(pid, oid, 'ejecucion', ejercicioId, resuelto, 'la ejecución')
    }
    cargarObjsPaciente(pid)
  }


  // cargar ejercicios+borrador de una sesion sin depender del estado (para restaurar)
  /** Ejercicio + variante. Para el historial son dos cosas distintas. */
  const claveVar = (id: string, v: any) => `${id}|${String(v || '').trim()}`

  // Añadir un ejercicio a una parte de SU sesion (para siempre). pi = indice de la parte.
  const [anadiendo, setAnadiendo] = useState<{ pid: string, pi: number } | null>(null)
  /* ORDENAR UNA PARTE («paciente|parte»): cada ejercicio lleva flechas para moverlo
     dentro de su parte. Cambia su sesión, así que sale así en sus próximas clases. */
  const [ordenando, setOrdenando] = useState<string | null>(null)
  async function moverEnParte(pid: string, pos: string, dir: -1 | 1) {
    const [pi, pe] = String(pos).split('.').map(Number)
    return reordenarParte(pid, pi, pe, pe + dir)
  }
  /** Lleva el ejercicio `de` de la parte `pi` al sitio `a` (arrastrando o con las flechas). */
  async function reordenarParte(pid: string, pi: number, de: number, a: number) {
    const item = seleccion.find((x:any) => x.paciente.id === pid)
    if (!item?.sesionId || de === a) return
    const n = item.datos.filter((d:any) => String(d.pos || '').startsWith(pi + '.')).length
    if (a < 0 || a >= n || de < 0 || de >= n) return
    // Dónde acaba cada uno: el movido va a `a` y los de en medio se corren un puesto.
    const orden = Array.from({ length: n }, (_, k) => k)
    orden.splice(a, 0, orden.splice(de, 1)[0])
    const nuevoSitio: Record<number, number> = {}
    orden.forEach((viejo, nuevo) => { nuevoSitio[viejo] = nuevo })
    // Los ajustes del día van por posición (parte.ejercicio): se recolocan igual, o el
    // peso de hoy de uno caería en otro.
    const fechaC = item.fechaClase || fecha
    const { data: cs } = await supabase.from('citas').select('id,ajustes')
      .eq('paciente_id', pid).eq('sesion_id', item.sesionId).gte('fecha', fechaC).not('ajustes', 'is', null)
    for (const c of (cs || [])) {
      const ej = c.ajustes?.ejercicios || {}
      if (!Object.keys(ej).some(k => k.startsWith(pi + '.'))) continue
      const nuevo: Record<string, any> = {}
      Object.entries(ej).forEach(([k, v]) => {
        const [x, y] = k.split('.').map(Number)
        nuevo[x === pi && y in nuevoSitio ? `${x}.${nuevoSitio[y]}` : k] = v
      })
      const { error: eAj } = await supabase.from('citas').update({ ajustes: { ...c.ajustes, ejercicios: nuevo } }).eq('id', c.id)
      if (eAj) { alert('El cambio se ha hecho, pero el ajuste del día de alguna cita no se ha podido actualizar (' + eAj.message + '). Revisa sus próximas clases.'); break }
    }
    await editarSuSesion(pid, partes => {
      const l = partes[pi]?.ejercicios
      if (!l || l.length !== n) return partes
      partes[pi].ejercicios = orden.map(k => l[k])
      return partes
    })
  }

  /* LA BIBLIOTECA SE TRAE SOLA, al poco de abrir el taller: al pulsar «+» o «cambiar
     ejercicio» ya está y no sale una pantalla de «Cargando…» antes de poder elegir. */
  useEffect(() => { const t = setTimeout(() => { cargarCatalogo() }, 2500); return () => clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const cargandoCat = useRef(false)
  async function cargarCatalogo() {
    if (catalogoEj.length > 0 || cargandoCat.current) return
    cargandoCat.current = true
    const r = await catalogoEjercicios()
    setCatalogoEj(sinMaterialDelCentro(r.filas, etiquetas || []))  // sin máquinas ni poleas que no hay (23 dic)
    cargandoCat.current = false
  }

  /**
   * CAMBIAR SU SESION DESDE LA SALA, PARA SIEMPRE: quitar o añadir un ejercicio.
   *
   * Lo de "Cambiar" y "No lo hizo" vale solo para el dia; esto cambia la sesion del
   * paciente y sale asi en sus proximas citas. Solo la suya: si la cita apuntaba a
   * una sesion que no es suya (de la biblioteca o compartida), primero se le hace
   * su copia y sus citas de hoy en adelante pasan a ella.
   *
   * Lo ya hecho no cambia: sus registros guardan lo que se hizo cada dia.
   */
  /**
   * LO CAMBIADO EN LA SALA NO SE PIERDE AL RECARGAR. Añadir un ejercicio, cambiarlo para
   * siempre o tocar el método de una parte recargan su clase desde la sesión; la ejecución
   * (bilateral, unilateral…) y el régimen elegidos hoy solo vivían en pantalla y volvían a
   * los del plan. Se pasan a los mismos ejercicios de la clase recargada: mismo sitio y
   * mismo ejercicio, o si se ha movido (se quitó uno antes), el mismo ejercicio.
   */
  function conservarDelDia(viejos: any[] = [], nuevos: any[]) {
    const tocados = viejos.filter((v: any) => v.ladoHoy || v.regimenHoy || v.volumenHoy || v.agarreHoy)
    if (!tocados.length) return nuevos
    const usados = new Set<any>()
    return nuevos.map((e: any) => {
      const mismo = (v: any) => v.ejercicio_id === e.ejercicio_id && (v.variante || '') === (e.variante || '') && !usados.has(v)
      const v = tocados.find((v: any) => v.pos && v.pos === e.pos && mismo(v)) || tocados.find(mismo)
      if (!v) return e
      usados.add(v)
      return { ...e,
        ...(v.ladoHoy ? { lado: v.lado, ladoHoy: true } : {}),
        ...(v.regimenHoy ? { regimen: v.regimen, regimenHoy: true } : {}),
        ...(v.volumenHoy ? { volumen: v.volumen, volumenHoy: true } : {}),
        ...(v.agarreHoy ? { agarre: v.agarre, agarreHoy: true } : {}) }
    })
  }

  async function editarSuSesion(pid: string, cambiar: (partes: any[]) => any[], quitado?: { pi: number, pe: number }, texto?: string) {
    const item = seleccion.find((x:any) => x.paciente.id === pid)
    if (!item?.sesionId) return
    const fechaC = item.fechaClase || fecha
    const { data: ses, error: e1 } = await supabase.from('sesiones').select('*').eq('id', item.sesionId).maybeSingle()
    if (e1 || !ses) { alert('No se ha podido leer su sesión'); return }
    let destino: any = ses
    if (ses.paciente_id !== pid) {
      const r: any = await duplicarSesion(ses, pid, { sufijo: '', plantillaId: ses.id, motivo: 'Ajustada en el torno' })
      if (!r.ok || !r.sesion) { alert('No se ha podido hacer su copia de la sesión: ' + r.error); return }
      destino = r.sesion
      // Si sus citas no pasan a apuntar a SU copia, lo que se cambie abajo no lo veria en
      // clase (seguirian con la de la biblioteca). Mejor parar aqui y decirlo.
      const { error: eCit } = await supabase.from('citas').update({ sesion_id: destino.id })
        .eq('paciente_id', pid).eq('sesion_id', ses.id).gte('fecha', fechaC)
      if (eCit) { alert('No se ha podido poner su copia de la sesión en sus citas: ' + eCit.message + '\n\nNo se ha cambiado nada. Vuelve a intentarlo.'); return }
    }
    const partes = cambiar(JSON.parse(JSON.stringify(destino.partes || [])))
    const { error: e2 } = await supabase.from('sesiones').update({ partes }).eq('id', destino.id)
    if (e2) { alert('No se ha podido cambiar su sesión: ' + e2.message); return }
    // Sesion viva: el cambio para siempre hecho en la sala, a su historial.
    await apuntarHistorial(destino.id, pid, 'cambio', (texto || 'Cambiada en el torno').replace(/^Ejercicio /, ''), 'Torno', partes)
    avisarGuia('para-siempre')

    /* Los ajustes del dia van por POSICION (parte.ejercicio). Al quitar uno, los de
       detras de esa parte se corren un puesto en sus citas de hoy en adelante; si
       no, el ajuste de un ejercicio caeria en el siguiente. */
    if (quitado) {
      const { data: cs } = await supabase.from('citas').select('id,ajustes')
        .eq('paciente_id', pid).eq('sesion_id', destino.id).gte('fecha', fechaC).not('ajustes', 'is', null)
      for (const c of (cs || [])) {
        const ej = c.ajustes?.ejercicios || {}
        const nuevo: Record<string, any> = {}
        Object.entries(ej).forEach(([k, v]) => {
          const [a, b] = k.split('.').map(Number)
          if (a !== quitado.pi) { nuevo[k] = v; return }
          if (b === quitado.pe) return
          nuevo[`${a}.${b > quitado.pe ? b - 1 : b}`] = v
        })
        // Si le queda el método de alguna parte, el ajuste sigue aunque no queden ejercicios.
        const queda = { ...c.ajustes, ejercicios: nuevo }
        const { error: eAj } = await supabase.from('citas').update({ ajustes: sinAjustes(queda) ? null : queda }).eq('id', c.id)
        if (eAj) { alert('El cambio se ha hecho, pero el ajuste del día de alguna cita no se ha podido actualizar (' + eAj.message + '). Revisa sus próximas clases.'); break }
      }
    }
    if (texto) await supabase.from('eventos_paciente').insert({ paciente_id: pid, tipo: 'sesion', titulo: texto, fecha: fechaC })

    // Se recarga su clase con la sesion nueva y los ajustes del dia.
    const { data: cita } = item.citaId ? await supabase.from('citas').select('ajustes').eq('id', item.citaId).maybeSingle() : { data: null }
    const datos = await cargarDatosSesion(pid, aplicarAjustes({ ...destino, partes }, cita?.ajustes), fechaC)
    /* LO MARCADO «NO LO HIZO» SE QUEDA. Antes se borraba todo al cambiar algo para siempre.
       Se pasa por su sitio en la sesión (parte.ejercicio): si se quitó uno, los de detrás
       de esa parte se corren un puesto; el quitado deja de contar. */
    const posAntes: string[] = leerNoHechos(pid, item.sesionId).map((ei: number) => item.datos?.[ei]?.pos).filter(Boolean)
    const posAhora = posAntes.map(k => {
      if (!quitado) return k
      const [a, b] = String(k).split('.').map(Number)
      if (a !== quitado.pi) return k
      if (b === quitado.pe) return null
      return `${a}.${b > quitado.pe ? b - 1 : b}`
    }).filter(Boolean) as string[]
    const eisAhora = posAhora.map(k => datos.findIndex((e: any) => e.pos === k)).filter((i: number) => i >= 0)
    ponerNoHechos(pid, destino.id, eisAhora, true)
    if (item.citaId) supabase.from('citas').update({ no_hechos: posAhora }).eq('id', item.citaId)
      .then(({ error }) => { if (error) console.warn('no_hechos', error.message) })
    setSeleccion(prev => prev.map((x:any) => x.paciente.id !== pid ? x : { ...x, sesionId: destino.id, datos: conservarDelDia(x.datos, datos) }))
  }

  /** «AHORA SE MIDE CON PESO»: pone en su sesión cómo se mide en la biblioteca, para
      siempre. Antes solo avisaba y no había forma de cambiarlo desde la sala. */
  async function aceptarMedida(pid: string, pos: string, tipo: string, nombre?: string) {
    const [pi, pe] = String(pos).split('.').map(Number)
    await editarSuSesion(pid, partes => {
      const e = partes?.[pi]?.ejercicios?.[pe]
      if (e) e.tipo_medida = tipo
      return partes
    }, undefined, `Cómo se mide${nombre ? ' ' + nombre : ''}: como en la biblioteca`)
  }

  /**
   * EL MÉTODO DE UNA PARTE (modo, series o vueltas, pausas). «Solo hoy» va a los ajustes
   * de su cita (lib/ajustesCita, `partes`): el plan no se toca. «Para siempre» cambia su
   * sesión y quita el ajuste de hoy de esa parte, para que no tape el cambio.
   */
  async function aplicarMetodoParte(pid: string, pi: number, modo: string, v: ValoresMetodoP, alcance: 'hoy' | 'siempre') {
    avisarGuia('metodo')
    const item = seleccion.find((x:any) => x.paciente.id === pid)
    if (!item?.sesionId) return
    /* LAS SERIES QUE SE ACABAN DE PONER, MANDAN. Al cargar, el número de series sale de la
       última vez que lo hizo (para no volver al plan si se quitaron en la sala), así que
       cambiar aquí de 1 a 4 no se notaba. Tras aplicar, esa parte queda con las nuevas. */
    const nNuevas = parseInt(modo === 'circuito' ? (v.vueltas || '') : (v.series || '')) || 0
    const conSeries = (datos: any[]) => !nNuevas && !v.propio?.progresion ? datos : datos.map((e: any) => {
      if (String(e.pos || '').split('.')[0] !== String(pi)) return e
      const molde = e.series?.[e.series.length - 1] || { peso: '', reps: '', segundos: '' }
      const series = !nNuevas ? e.series : e.series.length >= nNuevas ? e.series.slice(0, nNuevas)
        : [...e.series, ...Array.from({ length: nNuevas - e.series.length }, () => ({ ...molde }))]
      return { ...e, series: v.propio?.progresion ? seriesConProgresion(series, v.propio.progresion) : series }
    })
    const ajustarSeries = () => { if (nNuevas || v.propio?.progresion) setSeleccion(prev => prev.map((x:any) => x.paciente.id !== pid ? x : { ...x, datos: conSeries(x.datos || []) })) }
    const fechaC = item.fechaClase || fecha
    const { data: c } = item.citaId ? await supabase.from('citas').select('ajustes').eq('id', item.citaId).maybeSingle() : { data: null as any }
    const aj: any = c?.ajustes ? { v: 1, ejercicios: {}, ...c.ajustes } : { v: 1, ejercicios: {} }
    const { data: ses } = await supabase.from('sesiones').select('*').eq('id', item.sesionId).maybeSingle()
    const nombreParte = ses?.partes?.[pi]?.nombre || 'la parte'
    if (alcance === 'siempre') {
      if (aj.partes?.[String(pi)] && item.citaId) {
        const resto = { ...aj.partes }; delete resto[String(pi)]
        const nuevo = { ...aj, partes: resto }
        const vacio = sinAjustes(nuevo)
        const { error: eAj } = await supabase.from('citas').update({ ajustes: vacio ? null : nuevo }).eq('id', item.citaId)
        if (eAj) { alert('No se ha podido guardar: ' + eAj.message); return }
      }
      await editarSuSesion(pid, partes => {
        if (partes[pi]) partes[pi] = aplicarMetodo(partes[pi], modo, v)
        return partes
      }, undefined, `Método de «${nombreParte}» cambiado en el torno`)
      ajustarSeries()
      return
    }
    if (!item.citaId) { alert('Sin cita no hay «solo hoy»: usa «Para siempre».'); return }
    aj.partes = { ...(aj.partes || {}), [String(pi)]: { modo, ...v, nombre: nombreParte } }
    const { error } = await supabase.from('citas').update({ ajustes: aj }).eq('id', item.citaId)
    if (error) { alert('No se ha podido guardar: ' + error.message); return }
    if (!ses) return
    const datos = conSeries(await cargarDatosSesion(pid, aplicarAjustes(ses, aj), fechaC))
    setSeleccion(prev => prev.map((x:any) => x.paciente.id !== pid ? x : { ...x, datos: conservarDelDia(x.datos, datos) }))
  }

  async function quitarDeSuSesion(pid: string, i: number) {
    const item = seleccion.find((x:any) => x.paciente.id === pid)
    const ej = item?.datos?.[i]
    if (!ej?.pos) return
    if (!confirm(`¿Quitar «${ej.sustituye || ej.nombre}» de su sesión? Dejará de salir en sus próximas clases. Lo que ya hizo no se pierde.`)) return
    setSustituyendo(null)
    const [pi, pe] = String(ej.pos).split('.').map(Number)
    await editarSuSesion(pid, partes => {
      if (partes[pi]?.ejercicios) partes[pi].ejercicios.splice(pe, 1)
      return partes
    }, { pi, pe }, `Ejercicio quitado de su sesión en el torno: ${ej.sustituye || ej.nombre}`)
  }

  /** Lo nuevo entra con las condiciones del bloque: copia series, repes y modo del ultimo de esa parte. */
  async function anadirASuSesion(pid: string, pi: number, nuevo: any) {
    setAnadiendo(null)
    await editarSuSesion(pid, partes => {
      const parte = partes[pi]
      if (!parte) return partes
      const ref = (parte.ejercicios || [])[(parte.ejercicios || []).length - 1] || {}
      ;(parte.ejercicios ||= []).push(itemDeEjercicio(nuevo, { ...ref, lado: undefined }))
      return partes
    }, undefined, `Ejercicio añadido a su sesión en el torno: ${nuevo.nombre}`)
  }

  /**
   * AÑADIR SOLO HOY (nivel 2): la sesión se queda corta y se mete un ejercicio más al
   * final de la parte, con sus series y reps. Va a los ajustes de la cita (`extras`):
   * su sesión no cambia y el próximo día sale como siempre.
   */
  async function anadirSoloHoy(pid: string, pi: number, nuevo: any) {
    setAnadiendo(null)
    const item = seleccion.find((x:any) => x.paciente.id === pid)
    if (!item?.citaId || !item?.sesionId) { alert('Sin cita no se puede añadir solo para hoy.'); return }
    const { data: ses } = await supabase.from('sesiones').select('*').eq('id', item.sesionId).maybeSingle()
    const parte = ses?.partes?.[pi]
    if (!ses || !parte) return
    const ref = (parte.ejercicios || [])[(parte.ejercicios || []).length - 1] || {}
    const extra = itemDeEjercicio(nuevo, { ...ref, lado: undefined })
    const { data: c } = await supabase.from('citas').select('ajustes').eq('id', item.citaId).maybeSingle()
    const aj: any = c?.ajustes ? { v: 1, ejercicios: {}, ...c.ajustes } : { v: 1, ejercicios: {} }
    aj.extras = { ...(aj.extras || {}), [String(pi)]: [...((aj.extras || {})[String(pi)] || []), extra] }
    const { error } = await supabase.from('citas').update({ ajustes: aj }).eq('id', item.citaId)
    if (error) { alert('No se ha podido añadir: ' + error.message); return }
    avisarGuia('anadir')
    const datos = await cargarDatosSesion(pid, aplicarAjustes(ses, aj), item.fechaClase || fecha)
    setSeleccion(prev => prev.map((x:any) => x.paciente.id !== pid ? x : { ...x, datos: conservarDelDia(x.datos, datos) }))
  }

  /** Los similares a los ejercicios de una parte: lo que se puede añadir en ese hueco. */
  function similaresDeParte(pid: string, pi: number) {
    const datos = seleccion.find((x:any) => x.paciente.id === pid)?.datos || []
    const vistos = new Set<string>(), items: any[] = []
    datos.filter((e:any) => String(e.pos || '').startsWith(pi + '.')).forEach((e:any) => {
      vistos.add(e.ejercicio_id)
      const base = catalogoEj.find((x:any) => x.id === e.ejercicio_id)
      igualesA(catalogoEj, base, etiquetas).items.forEach((x:any) => { if (!vistos.has(x.id)) { vistos.add(x.id); items.push(x) } })
    })
    return items.length ? { titulo: 'Similares a los de esta parte', items } : undefined
  }

  async function abrirSustituir(pid: string, i: number) {
    // Uno que ya no existe se cambia para siempre: así sale de su sesión y no vuelve.
    const ejA = seleccion.find((x:any) => x.paciente.id === pid)?.datos?.[i]
    setCambioSiempre(!!ejA?._perdido && editaPlan)
    setSustituyendo({ pid, i })
    if (catalogoEj.length === 0) {
      const r = await catalogoEjercicios()
      setCatalogoEj(sinMaterialDelCentro(r.filas, etiquetas || []))  // sin máquinas ni poleas que no hay (23 dic)
    }
  }

  /**
   * Pone otro ejercicio en ese hueco SOLO PARA ESTA CITA.
   *
   * Se guarda como ajuste del dia (`citas.ajustes`), igual que un cambio de peso o de
   * variante: la sesion no se toca, las demas citas siguen con el ejercicio del plan,
   * y si se recarga el taller el cambio sigue ahi. Lo que se apunte se registra con el
   * ejercicio que de verdad se hizo.
   */
  /**
   * CAMBIAR PARA SIEMPRE. El de "solo hoy" deja la sesion como estaba; este cambia el
   * ejercicio en SU sesion (con las mismas series, reps, ejecucion, lado y descanso) y
   * sale asi en sus proximas clases. Si hoy ya tenia un cambio de solo hoy en ese
   * sitio, se quita: ahora el cambio es de verdad.
   */
  /* CAMBIAR UNO YA TOCADO. Antes, si se le había cambiado algo o apuntado (unilateral,
     una serie…), ya no se dejaba cambiar por otro. Ahora sí: lo apuntado hoy del de antes
     se borra (no lo hizo; hace el nuevo), como al marcar «no lo hizo». */
  async function borrarApuntadoHoy(pid: string, ej: any, sid: string, i: number) {
    // Lo que estaba a punto de guardarse del de antes, tampoco.
    const kT = `${pid}_${i}`
    if (timers.current[kT]) { clearTimeout(timers.current[kT]); delete timers.current[kT]; setPendientes(p => Math.max(0, p - 1)) }
    if (!ej?.guardado || !sid) return
    let q = supabase.from('registros_ejercicio').delete()
      .eq('paciente_id', pid).eq('sesion_id', sid).eq('finalizado', false).eq('fecha', fecha)
    q = ej.ejercicio_id ? q.eq('ejercicio_id', ej.ejercicio_id) : q.is('ejercicio_id', null).eq('ejercicio_nombre', ej.nombre)
    q = ej.variante ? q.eq('variante', ej.variante) : q.is('variante', null)
    const { error } = await q
    if (error) console.warn('borrar lo apuntado del cambiado', error.message)
  }

  async function cambiarParaSiempre(pid: string, i: number, nuevo: any) {
    const item = seleccion.find((x:any) => x.paciente.id === pid)
    const ej = item?.datos?.[i]
    if (!item || !ej) return
    if (!ej.pos) { sustituir(pid, i, nuevo); return }
    setSustituyendo(null)
    const notaAntes = String(ej.comentario || '').trim()
    if (notaAntes) await supabase.from('eventos_paciente').insert({ paciente_id: pid, tipo: 'sesion', titulo: `Ejercicio cambiado en clase: «${ej.nombre}» → «${nuevo.nombre}»`, descripcion: notaAntes, fecha })
    // Que la nota no pase al nuevo mientras se recarga la sesión.
    setSeleccion(prev => prev.map((s:any) => s.paciente.id !== pid ? s : { ...s, datos: s.datos.map((e:any, k:number) => k !== i ? e : { ...e, comentario: '' }) }))
    await borrarApuntadoHoy(pid, ej, item.sesionId, i)
    const [pi, pe] = String(ej.pos).split('.').map(Number)
    if (item.citaId) {
      const { data: c } = await supabase.from('citas').select('ajustes').eq('id', item.citaId).maybeSingle()
      if (c?.ajustes?.ejercicios?.[ej.pos]) {
        const aj = { ...c.ajustes, ejercicios: { ...c.ajustes.ejercicios } }
        delete aj.ejercicios[ej.pos]
        const { error: eAj } = await supabase.from('citas').update({ ajustes: sinAjustes(aj) ? null : aj }).eq('id', item.citaId)
        if (eAj) { alert('No se ha podido guardar el cambio: ' + eAj.message); return }
      }
    }
    const antes = ej.sustituye || ej.nombre
    await editarSuSesion(pid, partes => {
      const viejo = partes[pi]?.ejercicios?.[pe]
      if (!viejo) return partes
      partes[pi].ejercicios[pe] = itemDeEjercicio(nuevo, viejo, { objetivos: viejo.objetivos || [] }, true)
      return partes
    }, undefined, `Ejercicio cambiado en su sesión en el torno: ${antes} → ${nuevo.nombre}`)
  }

  /** VOLVER AL DE ANTES (23 dic): el ejercicio del plan vuelve a su sitio (en pantalla y en la cita). */
  async function volverOriginal(pid: string, i: number) {
    const item = seleccion.find((x:any) => x.paciente.id === pid), ej = item?.datos?.[i]
    if (!item || !ej) return
    if ((ej.guardado || Object.keys(ej.hoy || {}).length) && !confirm(`¿Volver a «${ej.sustituye}»? Lo apuntado en «${ej.nombre}» se quita.`)) return
    if (!ej.sustituyeId) { alert('No encuentro el ejercicio de antes. Cámbialo a mano con «Cambiar».'); return }
    const { data: orig } = await supabase.from('ejercicios').select('*').eq('id', ej.sustituyeId).maybeSingle()
    if (!orig) { alert('No encuentro el ejercicio de antes.'); return }
    await sustituir(pid, i, orig, true)
  }

  async function sustituir(pid: string, i: number, nuevo: any, volver = false) {
    avisarGuia('cambiar')
    const item = seleccion.find((x:any) => x.paciente.id === pid)
    const ej = item?.datos?.[i]
    if (!item || !ej) return
    setSustituyendo(null)
    // La nota de hoy del de antes (lo normal: «le molestó») no se pierde ni pasa al nuevo:
    // queda en su historial con los dos nombres.
    const notaAntes = String(ej.comentario || '').trim()
    if (notaAntes) await supabase.from('eventos_paciente').insert({ paciente_id: pid, tipo: 'sesion', titulo: `Ejercicio cambiado en clase: «${ej.nombre}» → «${nuevo.nombre}»`, descripcion: notaAntes, fecha })
    await borrarApuntadoHoy(pid, ej, item.sesionId, i)
    const sustituto = { ejercicio_id: nuevo.id, nombre: nuevo.nombre, imagen_url: nuevo.imagen_url || null }
    if (item.citaId && ej.pos) {
      const { data: c } = await supabase.from('citas').select('ajustes').eq('id', item.citaId).maybeSingle()
      const aj: any = c?.ajustes && c.ajustes.ejercicios ? c.ajustes : { v: 1, ejercicios: {} }
      const previo = aj.ejercicios[ej.pos] || {}
      // Solo el nombre del original y el sustituto: los ajustes de peso o reps que
      // hubiera eran del ejercicio de antes y no valen para el nuevo.
      if (volver) { const e0 = { ...previo }; delete e0.sustituto; if (Object.keys(e0).filter(x => x !== 'nombre').length) aj.ejercicios[ej.pos] = e0; else delete aj.ejercicios[ej.pos] }
      else aj.ejercicios[ej.pos] = { nombre: previo.nombre || ej.sustituye || ej.nombre, sustituto }
      const { error } = await supabase.from('citas').update({ ajustes: aj }).eq('id', item.citaId)
      if (error) { alert('No se ha podido guardar el cambio: ' + error.message); return }
    }
    setSeleccion(prev => prev.map((s:any) => s.paciente.id !== pid ? s : {
      ...s,
      datos: s.datos.map((e:any, k:number) => k !== i ? e : {
        ...e,
        ejercicio_id: nuevo.id, nombre: nuevo.nombre, imagen_url: nuevo.imagen_url || '', variante: '',
        // El lado del nuevo si dice cómo se hace (un estiramiento unilateral); si no, el de antes.
        ...(nuevo.por_defecto?.lado ? { lado: nuevo.por_defecto.lado, ladoHoy: false } : {}),
        sustituye: volver ? '' : e.sustituye || e.nombre, sustituyeImg: volver ? '' : e.sustituye ? e.sustituyeImg : e.imagen_url,
        sustituyeId: volver ? '' : e.sustituye ? e.sustituyeId : e.ejercicio_id, varianteHoy: volver ? false : e.varianteHoy,
        tipo_medida: nuevo.tipo_medida || 'peso_reps', items: nuevo.items_ejecucion || [],
        feedbacks: nuevo.feedbacks || [], etiquetas: nuevo.etiquetas || [],
        items_evaluados: {}, ultimo: null, guardado: false, hoy: {},
        /* NADA DEL EJERCICIO DE ANTES. Se quedaban su nota del plan, sus dos últimas
           notas de sala, su última evaluación y las casillas con su peso y sus reps:
           parecía que el nuevo ya tenía historia y era la del otro. Se conservan solo
           el número de series y el descanso, que son de la sesión, no del ejercicio. */
        plan: { series: e.plan?.series, descanso: e.plan?.descanso },
        series: (e.series || []).map(() => ({ peso: '', reps: '', segundos: '' })),
        comentarios: [], ultimoComent: '', ultimaEval: null, ultimaEvalFecha: null, precargado: false,
        // Ni la nota escrita HOY en el de antes (p. ej. «le molestó»): se quedaba pegada al
        // nuevo y parecía suya (Manu, 21 dic). La del de antes ya se borró con lo apuntado.
        comentario: '', agarre: '', agarreHoy: false,
      }),
    }))
    // Y la historia DEL NUEVO: su última vez (peso, reps, notas) y su última evaluación.
    const [{ data: fin }, { data: ejec }] = await Promise.all([
      supabase.from('registros_ejercicio').select('variante,series,fecha,created_at,comentario')
        .eq('paciente_id', pid).eq('finalizado', true).eq('ejercicio_id', nuevo.id).lte('fecha', fecha)
        .order('fecha', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('ejecucion_paciente').select('items,fecha').eq('paciente_id', pid).eq('ejercicio_id', nuevo.id)
        .order('fecha', { ascending: false }).limit(1),
    ])
    // Sin variante: el sustituto entra sin ella, igual que en cargarDatosSesion.
    const suyos = (fin || []).filter((r: any) => String(r.variante || '').trim() === '')
    const ult = suyos.find((r: any) => Array.isArray(r.series) && r.series.length > 0)
    const coms = suyos.filter((r: any) => String(r.comentario || '').trim() !== '').slice(0, 2)
      .map((r: any) => ({ fecha: r.fecha, texto: String(r.comentario).trim() }))
    const ev = (ejec || [])[0]
    setSeleccion(prev => prev.map((s:any) => s.paciente.id !== pid ? s : {
      ...s,
      datos: s.datos.map((e:any, k:number) => {
        // Si mientras tanto se cambió por otro, no se pisa.
        if (k !== i || e.ejercicio_id !== nuevo.id) return e
        const lleno = (x:any) => x != null && String(x) !== ''
        const series = ult
          ? ult.series.map((x:any) => Object.fromEntries(CAMPOS_MEDIDA.map(f => [f, lleno(x?.[f]) ? x[f] : ''])))
          : e.series
        return { ...e, ultimo: ult?.series || null, ultimoComent: ult?.comentario || '', comentarios: coms,
          ultimaEval: ev?.items || null, ultimaEvalFecha: ev?.fecha || null,
          items_evaluados: ev?.items ? { ...ev.items } : {}, series, precargado: !!ult }
      }),
    }))
  }

  async function cargarDatosSesion(pid: string, ses: any, fechaC: string = fecha) {
    if (ses?.id) cargarObjsDeSesion(ses.id)
    const ejs: any[] = []
    ;(ses.partes||[]).forEach((parte:any, pi:number)=>{
      ;(parte.ejercicios||[]).forEach((ej:any, pe:number)=>{
        const esCircuito = parte.modo === 'circuito'
        const n = esCircuito ? (parseInt(parte.vueltas)||parseInt(ej.series)||4) : (parseInt(ej.series)||4)
        ejs.push({
          parte: parte.nombre || '',
          parteObj: parte,
          grupo: ej.grupo || '',
          ejercicio_id: ej.ejercicio_id||null, nombre: ej.nombre,
          imagen_url: ej.imagen_url||'', variante: ej.variante||'',
          // Cómo se mide EN ESTA SESIÓN (reps, segundos, metros, con o sin carga). Manda
          // sobre lo de la biblioteca: el mismo ejercicio puede ir por repes en una
          // sesión de fuerza y por tiempo en una de movilidad.
          tipo_medida_ses: ej.tipo_medida || null,
          seriesHoy: !!ej.series_hoy,
          // Su hueco en la sesion (parte.ejercicio): es la clave de los ajustes del dia.
          pos: `${pi}.${pe}`, sustituye: ej.sustituye || '', sustituyeImg: ej.sustituyeImg || '', sustituyeId: ej.sustituyeId || '', varianteHoy: !!ej.varianteHoy,
          // Qué objetivos trabaja este ejercicio, tal cual se dejó en la sesión.
          // null = la sesión es de antes del vínculo: se sugiere abajo por etiquetas.
          objetivos: Array.isArray(ej.objetivos) ? ej.objetivos : null,
          /**
           * LO PRESCRITO VIAJA ENTERO A LA SALA.
           *
           * Aqui solo se copiaban peso y reps, asi que la nota del ejercicio, el
           * tiempo, la capacidad, el regimen y el descanso propio se quedaban en la
           * ficha. Prescribias "excentrico, ojo con la rodilla derecha" y en la sala
           * salia el nombre, la foto y unas casillas vacias.
           */
          plan:{
            series:ej.series, peso:ej.peso, reps:ej.reps, tiempo:ej.tiempo, metros:ej.metros, banda:ej.banda,
            capacidad:ej.capacidad, regimen:ej.regimen, descanso:ej.descanso, nota:ej.nota, lado:ej.lado,
            agarre:ej.agarre,
          },
          /* LAS CASILLAS EMPIEZAN CON LO PRESCRITO. En la sala se sale de lo
             planificado y se corrige lo que cambie, que es casi nada; con las
             casillas vacias habia que teclear de nuevo lo que ya estaba escrito
             en la ficha. */
          series: Array.from({length:n},()=>({
            peso: ej.peso == null ? '' : String(ej.peso),
            reps: ej.reps == null ? '' : String(ej.reps),
            segundos: ej.tiempo == null ? '' : String(ej.tiempo),
            metros: ej.metros == null ? '' : String(ej.metros),
            banda: ej.banda == null ? '' : String(ej.banda),
          })),
          comentario:'', ultimo:null, guardado:false,
          // Casillas escritas HOY ('serie.campo'). Lo que viene de la ultima vez o
          // del plan se pinta claro; lo de hoy, oscuro. Ver CasillaSeries.
          hoy: {},
        })
      })
    })
    const ids = ejs.map(e=>e.ejercicio_id).filter(Boolean)
    if (ids.length) {
      const { data: tipos } = await supabase.from('ejercicios').select('id,tipo_medida,items_ejecucion,feedbacks,etiquetas,anatomia,trabajo,imagen_url').in('id', ids)
      const tipoMap:Record<string,any>={}
      ;(tipos||[]).forEach((t:any)=>{ tipoMap[t.id]=t })
      ejs.forEach(e=>{
        const t = e.ejercicio_id ? tipoMap[e.ejercicio_id] : null
        /* LA CARGA (peso, goma o peso corporal) ES DEL EJERCICIO: sale siempre de la biblioteca.
           De la sesión solo se coge si va por repes, segundos o metros, que eso sí es del plan.
           Antes mandaba la sesión entera y el torno decía lo contrario que el taller. */
        const pSes = e.tipo_medida_ses ? partesMedida(e.tipo_medida_ses) : null, pBib = t?.tipo_medida ? partesMedida(t.tipo_medida) : null
        e.tipo_medida = pSes || pBib ? idMedida((pBib || pSes)!.carga, (pSes || pBib)!.volumen) : 'peso_reps'
        // Lo de la biblioteca, para volver a ello si hoy se cambia el material.
        e.tipoBase = e.tipo_medida
        // LA FOTO, LA DE LA BIBLIOTECA. La sesión guarda una copia de cuando se metió el
        // ejercicio; si luego se cambió en la biblioteca, el taller seguía con la vieja.
        if (t?.imagen_url) e.imagen_url = t.imagen_url
        e.items = t?.items_ejecucion || []
        e.feedbacks = t?.feedbacks || []
        // Para cruzar con la zona de sus molestias. Ver `lib/avisosZona`.
        e.etiquetas = t?.etiquetas || []
        // Anatomia y "admite", para el cruce estricto con los objetivos.
        e._anat = t ? { anatomia: t.anatomia, trabajo: t.trabajo, etiquetas: t.etiquetas } : null
        /* AVISOS DEL EJERCICIO. Si ya no está en la biblioteca (se borró o se fusionó con
           otro) se dice, y al tocar el aviso se cambia por otro. Si sigue pero ha cambiado
           algo principal —cómo se mide: con peso, con goma o sin carga—, también. El
           nombre o la foto no avisan: eso no cambia lo que se hace. */
        e._perdido = !!e.ejercicio_id && !t
        // Ya no hace falta avisar de «ahora se mide con peso»: la carga de la biblioteca manda (ver arriba).
        e._cambio = null; e._tipoBib = null; e._cargaBib = null
        if (!e.items_evaluados) e.items_evaluados = {}
      })
    } else {
      ejs.forEach(e=>{ e.tipo_medida = e.tipo_medida_ses || 'peso_reps'; e.items = []; e.feedbacks = []; e.etiquetas = []; if(!e.items_evaluados) e.items_evaluados = {} })
    }
    /* SESIONES DE ANTES DEL VÍNCULO EJERCICIO-OBJETIVO. No lo llevan guardado hasta
       que se abren y se guardan, y en sala no salía nada. Se sugiere aquí igual que al
       editarla: por las etiquetas del ejercicio y las del objetivo. */
    if (ses?.id && ejs.some(e => e.objetivos == null)) {
      const { data: rel } = await supabase.from('sesiones_objetivos')
        .select('objetivo_id, movimientos, objetivos(id,nombre,articulacion_id,etiquetas,movimientos,busca)').eq('sesion_id', ses.id)
      const objs = (rel || []).map((x: any) => x.objetivos).filter(Boolean)
      const movs: Record<string, string[]> = {}
      ;(rel || []).forEach((x: any) => { if (Array.isArray(x.movimientos)) movs[x.objetivo_id] = x.movimientos })
      ejs.forEach(e => { if (e.objetivos == null) e.objetivos = sugerirObjetivos(e.etiquetas || [], objs, movs, e._anat && etiquetas.length ? { ej: e._anat, etiquetas } : undefined) })
    }
    ejs.forEach(e => { if (e.objetivos == null) e.objetivos = [] })
    if (ids.length) {
      /**
       * UNA VARIANTE ES OTRO EJERCICIO a efectos de progresion.
       *
       * El registro ya guardaba la variante —"sin esto, la progresion de cargas
       * mezclaba unilateral y bilateral"— pero al LEER la ultima vez no se miraba:
       * se cogia el registro mas reciente del ejercicio, fuera de la variante que
       * fuera. Si el lunes hizo press bilateral a 40 y el miercoles toca unilateral,
       * el taller le ponia "ultima vez: 40", que es justo el numero que no debe ver.
       *
       * Sin respaldo a proposito: si no ha hecho nunca ESA variante, lo honesto es
       * decir que no hay registro previo, no ensenarle el de otra cosa.
       */
      const leerFin = (campos: string) => supabase.from('registros_ejercicio')
        .select(campos)
        .eq('paciente_id', pid).eq('finalizado', true).in('ejercicio_id', ids).lte('fecha', fechaC)
        .order('fecha',{ascending:false}).order('created_at',{ascending:false})
      const BASE_FIN = 'ejercicio_id,variante,series,fecha,created_at,comentario,items_evaluados,regimen,lado,sesion_id'
      // Con el material del día (sql/material-dia.sql); sin esas columnas, como antes.
      // Y con el agarre del día (sql/agarre-dia.sql); sin esa columna, sin él.
      let { data: fin0, error: eFin } = await leerFin(BASE_FIN + ',carga,material,agarre') as any
      if (eFin) ({ data: fin0, error: eFin } = await leerFin(BASE_FIN + ',carga,material') as any)
      if (eFin) ({ data: fin0 } = await leerFin(BASE_FIN) as any)
      // Lo apuntado un día en que luego se marcó falta no es «la última vez».
      const faltas = await diasDeFalta(pid)
      const fin = (fin0 || []).filter((r: any) => !faltas.has(r.fecha))
      /**
       * MANDA LA SESIÓN. "La última vez" que rellena las casillas (series, peso, repes, y
       * si fue por repes o por tiempo) sale SOLO de esta misma sesión o de su versión
       * anterior. Antes salía del último registro del ejercicio en cualquier sesión, y
       * una de movilidad por tiempo le cambiaba las casillas a la de fuerza 3×10.
       * Lo de otras sesiones queda como REFERENCIA (ultimoRef): se ve, no rellena nada.
       */
      const sesIds = [ses?.id, ses?.evolucion_de].filter(Boolean)
      const misma = (r: any) => sesIds.includes(r.sesion_id)
      const ultMap:Record<string,any>={}
      const refMap:Record<string,any>={}
      /* LA ULTIMA VEZ, CON EL MISMO AGARRE. Prono y supino no se comparan, igual que un
         lado con otro. Lo apuntado antes de que hubiera agarre (sin agarre) vale para
         cualquiera: es lo único que hay. */
      const ultAg:Record<string,any>={}
      const refAg:Record<string,any>={}
      /* COMO LO HIZO LA ULTIMA VEZ (ejecucion y lateralidad), haya series o no. Si en la
         sala se cambio a excentrico o a unilateral, la clase siguiente sale asi: queda
         anotado sin tocar la sesion (puede ser de la biblioteca y la usan otros). Con
         "Volver a lo planificado" en la pildora se guarda lo del plan y se acaba. */
      const comoMap:Record<string,any>={}
      ;(fin||[]).forEach((r:any)=>{ if (!misma(r)) return; const k=claveVar(r.ejercicio_id,r.variante); if(!comoMap[k]) comoMap[k]=r })
      /* LAS DOS ULTIMAS NOTAS, con su fecha. Una sola y sin fecha no decia si
         era de la semana pasada o de marzo, y lo que se escribe en la sala es
         justo lo que hay que leer la proxima vez. */
      const comentMap:Record<string,{fecha:string,texto:string}[]>={}
      ;(fin||[]).forEach((r:any)=>{
        const k=claveVar(r.ejercicio_id,r.variante)
        // Un registro SIN series (hecho, sin cifras) no sirve de "ultima vez": si
        // lo cogiera, la carga de partida volveria a la del plan y se perderia la
        // progresion. Se salta hasta el ultimo que tenga numeros.
        /* LA ULTIMA VEZ, CON EL MISMO LADO. Unilateral y bilateral del mismo ejercicio no
           son comparables (20 kg a una pierna no es progresar desde 60 con las dos). Desde
           que el lado dejo de ir en el nombre, va en la clave. Sin lado = bilateral. */
        const kl = k + '|' + (r.lado || 'Bilateral')
        if (Array.isArray(r.series) && r.series.length>0) {
          const ka = kl + '|' + (r.agarre || '')
          if (misma(r)) { if (!ultMap[kl]) ultMap[kl]=r; if (!ultAg[ka]) ultAg[ka]=r }
          else { if (!refMap[kl]) refMap[kl]=r; if (!refAg[ka]) refAg[ka]=r }
        }
        const t = String(r.comentario||'').trim()
        if (t !== '') {
          if (comentMap[k] == null) comentMap[k] = []
          if (comentMap[k].length < 2) comentMap[k].push({ fecha: r.fecha, texto: t })
        }
      })
      const { data: ejec } = await supabase.from('ejecucion_paciente')
        .select('ejercicio_id,items,fecha').eq('paciente_id', pid).in('ejercicio_id', ids)
      const ejecMap:Record<string,any>={}
      ;(ejec||[]).forEach((r:any)=>{ ejecMap[r.ejercicio_id]=r })
      const { data: curso } = await supabase.from('registros_ejercicio')
        .select('*')
        .eq('paciente_id', pid).eq('sesion_id', ses.id).eq('finalizado', false).eq('fecha', fechaC).in('ejercicio_id', ids)
      // Solo el borrador de ESTE dia. Sin la fecha, uno olvidado de otra clase de la
      // misma sesion aparecia como apuntado hoy.
      const cursoMap:Record<string,any>={}
      // Por ejercicio Y parte: el mismo ejercicio en dos partes son dos registros.
      ;(curso||[]).forEach((r:any)=>{ cursoMap[r.ejercicio_id + '|' + (r.parte_pos || '')]=r })
      /* LA PROPUESTA DE CARGA sale del mapa de calor (lib/propuestaCarga): sube o baja
         solo si su proyeccion lo dice. Las molestias activas frenan la subida. */
      const prop = await planDeCarga(pid, fechaC).catch(() => null)
      const molPac = prop ? (await supabase.from('molestias').select('*').eq('paciente_id', pid).eq('activa', true)).data || [] : []
      const patPac = prop ? (await supabase.from('patologias').select('*').eq('paciente_id', pid).neq('estado', 'resuelta')).data || [] : []
      ejs.forEach(e=>{
        if (e.ejercicio_id){
          const kv = claveVar(e.ejercicio_id, e.variante)
          e.comentarios = comentMap[kv] || []
          const como = comoMap[kv]
          if (como?.regimen && como.regimen !== (e.plan?.regimen || '')) e.regimen = como.regimen
          if (como?.lado && como.lado !== (e.plan?.lado || 'Bilateral')) e.lado = como.lado
          // EL AGARRE DE LA ÚLTIMA VEZ, como el lado: si cambió en la sala, hoy sale igual.
          if (como?.agarre && como.agarre !== (e.plan?.agarre || '')) e.agarre = como.agarre
          // EL MATERIAL DE LA ÚLTIMA VEZ: si la hizo con goma o con peso, hoy sale igual.
          if (como?.carga || como?.material) aplicarMaterial(e, como.carga || null, como.material || null)
          const kl0 = kv + '|' + (e.lado || e.plan?.lado || 'Bilateral')
          const agHoy = e.agarre || e.plan?.agarre || ''
          // Con agarre: el de ese agarre, o lo de antes de que hubiera agarre. Sin agarre: lo último.
          const desde = (porAg: Record<string, any>, todos: Record<string, any>) =>
            agHoy ? (porAg[kl0 + '|' + agHoy] || porAg[kl0 + '|']) : todos[kl0]
          const ultR = desde(ultAg, ultMap), refR = desde(refAg, refMap)
          e.ultimo = ultR?.series || null
          e.ultimoComent = ultR?.comentario || ''
          // Primera vez en esta sesión: lo de otra, solo para mirar (con su fecha).
          e.ultimoRef = !ultR && refR ? { series: refR.series, fecha: refR.fecha } : null
          const ejec = ejecMap[e.ejercicio_id]
          e.ultimaEval = ejec?.items || null
          e.ultimaEvalFecha = ejec?.fecha || null
          e.items_evaluados = ejec?.items ? { ...ejec.items } : (e.items_evaluados || {})
          /* MANDA LO ULTIMO QUE HIZO. Lo planificado solo se ve la primera vez,
             cuando no hay de donde partir: de ahi en adelante la carga real es
             la que manda, porque es desde donde se progresa.
             Un hueco vacio de la ultima vez NO borra lo planificado. */
          if (Array.isArray(e.ultimo) && e.ultimo.length>0) {
            const lleno = (x:any) => x != null && String(x) !== ''
            /* CUANTAS SERIES, TAMBIEN DE LA ULTIMA VEZ. Si en la sala se quitaron series
               (la sesion se quedaba larga, o habia una errata en el plan), la clase
               siguiente volvia a salir con las del plan. Ahora manda lo que se hizo, igual
               que con el peso y las repes. */
            // Salvo que HOY se hayan cambiado las series de su parte (lápiz de la franja).
            if (e.ultimo.length !== e.series.length && !e.seriesHoy) {
              const molde = e.series[0] || { peso:'', reps:'', segundos:'' }
              e.series = Array.from({ length: e.ultimo.length }, (_:any, k:number) => e.series[k] || { ...molde })
            }
            e.series = e.series.map((orig:any, idx:number) => {
              const prev = e.ultimo[idx]
              if (!prev) return orig
              // Lo de la última vez manda en cada campo de la medida (no en el esfuerzo:
              // el RPE de otro día no es punto de partida de nada).
              return { ...orig, ...Object.fromEntries(CAMPOS_MEDIDA.map(f => [f, lleno(prev[f]) ? prev[f] : orig[f]])) }
            })
            e.precargado = true
            if (prop && ultR?.fecha && ultR.fecha !== fechaC && admitePropuesta(e)) {
              const pr = prop(ultR.fecha)
              if (pr) {
                const conMolestia = avisosDeCondiciones({ molestias: molPac, patologias: patPac }, etiquetas, e.etiquetas || [], e.anatomia?.acc).length > 0
                const r = proponerSeries(e.series, pr.r, conMolestia)
                if (r.cambio) { e.series = r.series; e.propuesta = pr }
                else if (conMolestia && pr.tipo === 'sube') e.propuesta = { ...pr, motivo: 'no sube: zona con molestia' }
              }
            }
            // Si "la ultima vez" es HOY (ya finalizado en esta clase), es de hoy.
            if (ultR?.fecha === fechaC) {
              const hoy: Record<string, boolean> = {}
              e.ultimo.forEach((x:any, k:number) => CAMPOS_SERIE.forEach(f => {
                if (x && x[f] != null && String(x[f]) !== '') hoy[`${k}.${f}`] = true
              }))
              e.hoy = hoy
            }
          }
          // MÉTODO PROPIO CON PROGRESIÓN (pirámide, +carga…): cada serie con lo suyo.
          // No toca lo que ya se apuntó hoy.
          if (e.parteObj?.propio?.progresion && !(e.hoy && Object.keys(e.hoy).length)) e.series = seriesConProgresion(e.series, e.parteObj.propio.progresion)
          const c = cursoMap[e.ejercicio_id + '|' + partePos(e)] || cursoMap[e.ejercicio_id + '|']
          if (c) {
            if (Array.isArray(c.series)) {
              // fusionar: mantener nº de series de la plantilla, rellenar con lo guardado
              const merged = e.series.map((orig:any, idx:number) => c.series[idx] || orig)
              // si el borrador tenia mas series que la plantilla, añadirlas
              for (let k=e.series.length; k<c.series.length; k++) merged.push(c.series[k])
              e.series = merged
              /* MANDA EL NÚMERO DE SERIES DE HOY. Si en la clase se quitó una, el
                 borrador lo sabe y al recargar no vuelve la del plan. */
              const n = Number(c.n_series) || 0
              if (n > 0 && n !== e.series.length) {
                e.series = n < e.series.length ? e.series.slice(0, n)
                  : [...e.series, ...Array.from({ length: n - e.series.length }, () => ({ peso:'', reps:'', segundos:'' }))]
              }
              // Lo del borrador es de hoy: se escribio en esta clase antes de recargar.
              const hoy: Record<string, boolean> = {}
              c.series.forEach((x:any, k:number) => CAMPOS_SERIE.forEach(f => {
                if (x && x[f] != null && String(x[f]) !== '') hoy[`${k}.${f}`] = true
              }))
              e.hoy = hoy
            }
            /* EL COMENTARIO Y EL REGIMEN, AUNQUE NO HAYA SERIES. Colgaban del
               mismo `if` que la fusion de series, asi que una nota escrita en un
               ejercicio sin numeros se perdia al recargar: se habia guardado
               bien y parecia que no. */
            e.comentario = c.comentario||''; e.guardado = true; e.precargado = false
            if (c.regimen) e.regimen = c.regimen
            /* REPS O SEGUNDOS, COMO SE APUNTÓ HOY. El borrador guarda las series pero no si iban
               por reps o por segundos: al salir y volver al torno se miraba la última clase
               cerrada y la tarjeta podía cambiar de reps a segundos (o al revés). */
            const vB = volumenDeUltimaVez(c.series)
            if (vB) e.volumenBorrador = vB
            if (c.lado) e.lado = c.lado
            if (c.agarre) e.agarre = c.agarre
            if (c.carga || c.material) aplicarMaterial(e, c.carga || null, c.material || null)
          }
          if (c && c.items_evaluados && typeof c.items_evaluados==='object') e.items_evaluados = c.items_evaluados
        }
      })
    }
    return ejs
  }

  /**
   * Solo se recuerda la SALA. Ni el día ni la franja.
   *
   * La sala es una preferencia —trabajas en la tuya— y no cambia sola. El día y la hora
   * sí: al volver al taller lo que hace falta es lo que está pasando AHORA, no la franja
   * que estabas mirando hace un rato. Recordarlas hacía que entrases por la mañana y te
   * saliera la clase de ayer por la tarde.
   *
   * Antes se guardaba en `sessionStorage` la lista entera de pacientes con su sesión, y al
   * volver se rehacía uno por uno. Ya no hace falta y era una segunda copia de algo que ya
   * está en dos sitios mejores: quién viene lo dice la agenda, y lo tecleado lo devuelve
   * `cargarDatosSesion`, que lee el borrador de `registros_ejercicio`. Recargar la página
   * en mitad de una clase no pierde nada.
   */
  useEffect(() => {
    try {
      const raw = solo ? null : sessionStorage.getItem(SKEY)
      if (raw) {
        const g = JSON.parse(raw)
        // En práctica, todas las salas: los de prueba están en la A y, con la sala real
        // recordada (p. ej. la B), el taller salía vacío en plena guía.
        if (g.sala && !enModoPractica()) setSala(g.sala)
        /* VOLVER DONDE ESTABAS. Si se sale un momento (a la ficha, a la agenda) y se
           vuelve, sigue en la misma hora y con el mismo paciente, aunque no sea la hora
           actual. Solo si fue hace poco (2 h): al dia siguiente, o tras la comida,
           manda otra vez lo que esta pasando ahora. */
        /* AL RECARGAR, A LA CLASE DE AHORA. Recargar (Cmd+R) es pedir lo actual, no volver
           de otra pantalla: se queda la sala y nada más. Se mira que la carga sea de hace
           un momento: al volver de la ficha sin recargar, el tipo de carga sigue siendo el
           de la primera vez. */
        let recarga = false
        try {
          const nav = performance.getEntriesByType('navigation')[0] as any
          recarga = nav?.type === 'reload' && performance.now() < 5000
        } catch {}
        if (!recarga && g.t && Date.now() - g.t < 2 * 3600 * 1000) {
          if (g.fecha) setFecha(g.fecha)
          if (g.hora != null) setHora(g.hora)
          if (g.activo) setActivo(g.activo)
        }
      }
      /* DESDE «HOY»: /taller?h=19:00&p=<paciente> abre esa clase con esa persona en
         Uno a uno. Manda sobre lo recordado: es a donde se acaba de pedir ir. */
      const q = new URLSearchParams(window.location.search)
      if (!solo && (q.get('h') || q.get('p'))) {
        if (q.get('f')) setFecha(q.get('f')!)
        if (q.get('h')) setHora(q.get('h')!)
        if (q.get('s')) setSala(q.get('s')!)
        if (q.get('p')) { setActivo(q.get('p')!); setVistaE('uno') }
        window.history.replaceState(null, '', '/taller')
      }
    } catch {}
    restaurado.current = true
    setListo(true)
  }, [])

  // `listo` y no `restaurado.current`: el ref ya vale true en el mismo ciclo en que se
  // recupera, así que este efecto llegaba a correr con los valores por defecto todavía
  // puestos y machacaba en disco lo que se acababa de leer.
  useEffect(() => {
    if (!listo) return
    if (solo) return
    try { sessionStorage.setItem(SKEY, JSON.stringify({ sala, fecha, hora, activo, t: Date.now() })) } catch {}
  }, [listo, sala, fecha, hora, activo]) // eslint-disable-line react-hooks/exhaustive-deps

  const nombrePac = (p:any) => `${p.nombre} ${p.apellidos||''}`.trim()
  /** El de la clínica («María Buceta»), para las fichas de arriba; si no tiene, el completo. */
  const nombreCorto = (p:any) => (p?.nombre_clinica || '').trim() || nombrePac(p)

  /**
   * NO SE AÑADE NI SE QUITA GENTE AQUÍ.
   *
   * Había un buscador de "añadir paciente", una ✕ en cada ficha y un "limpiar todo". Se
   * han quitado los tres: quién entrena lo decide la AGENDA. Con dos sitios donde apuntar
   * quién viene, el desajuste está garantizado —alguien acaba en el taller sin cita, o con
   * cita y fuera del taller— y no hay forma de saber cuál de los dos tiene razón.
   *
   * Si alguien se pasa sin avisar, se le pone la cita en la agenda y aparece aquí.
   */

  /**
   * AQUÍ NO SE PONE UNA SESIÓN DIRECTAMENTE.
   *
   * Hubo una `elegirSesion` que escribía `citas.sesion_id` desde el taller. Quedó sin usar
   * cuando la elección pasó a hacerse en la ficha o en la biblioteca —un solo mecanismo,
   * ver `lib/asignarCita`—, y se ha retirado ahora porque desde que el cambio de sesión
   * exige motivo, una segunda puerta de escritura es una puerta por la que el motivo se
   * pierde. El único camino es el encargo, y el encargo lo lleva.
   */

  function programarAutosave(pid:string, ei:number, ejData:any, sesionId:string){
    // Antes de su hora se prepara, no se apunta: nada de lo tecleado cuenta como hecho.
    if (antesDeClase(seleccionRef.current.find((x:any) => x.paciente.id === pid), fecha)) return
    // Si se apunta algo en uno marcado como "no lo hizo", es que si lo hizo.
    const nh = leerNoHechos(pid, sesionId)
    if (nh.includes(ei)) ponerNoHechos(pid, sesionId, nh.filter(x => x !== ei))
    const key = `${pid}_${ei}`
    if (timers.current[key]) clearTimeout(timers.current[key])
    else setPendientes(p=>p+1)
    timers.current[key] = setTimeout(()=>{ delete timers.current[key]; autoguardar(pid, ei, ejData, sesionId) }, 700)
  }

  async function autoguardar(pid:string, ei:number, ej:any, sesionId:string, fechaC:string = fecha): Promise<boolean> {
    const kFallo = `${pid}_${ei}`
    const seriesLlenas = ej.series.filter(serieLlena)
    const hayComent = (ej.comentario||'').trim()!==''
    const iv = ej.items_evaluados || {}
    const hayItems = Object.values(iv).some((v:any)=>v===true)
    const kPend = clavePendiente(pid, sesionId, ei)
    /* LO CAMBIADO HOY SE GUARDA AUNQUE NO HAYA NÚMEROS. Poner una kettlebell, cambiar el
       lado, el agarre o el régimen sin apuntar series no se guardaba, y al pasar a otra
       persona o salir del torno volvía lo de antes. */
    // También cuántas series (añadir o quitar una): sin números no se guardaba y volvían las de antes.
    const hayCambioHoy = !!(ej.materialHoy || ej.ladoHoy || ej.agarreHoy || ej.regimenHoy || ej.volumenHoy || ej.nSeriesHoy)
    if (ej.precargado && !hayComent && !hayItems && !hayCambioHoy) { setPendientes(p=>Math.max(0,p-1)); entro(kFallo, kPend); return true }
    if (seriesLlenas.length===0 && !hayComent && !hayItems && !hayCambioHoy) { setPendientes(p=>Math.max(0,p-1)); entro(kFallo, kPend); return true }
    let error: any
    // Por si la red corta de forma que lance en vez de devolver { error }: cuenta igual
    // como fallo, y el contador de "guardando" no se queda colgado.
    try {
      error = await guardarBorradorEjercicio(pid, ej, sesionId, fechaC)
    } catch (e: any) { error = { message: String(e?.message || e) } }
    if (error){
      console.error('autoguardar clase', error.message)
      fallos.current[kFallo] = { pid, ei, sesionId, fechaC, motivo: error.message || '' }
      apuntarPendiente(kPend, pid, sesionId, fechaC, ej, error.message || '')
      setSinGuardar(cuantosPendientes())
      setPendientes(p=>Math.max(0,p-1))
      return false
    }
    entro(kFallo, kPend)
    setPendientes(p=>Math.max(0,p-1))
    setUltimoGuardado(new Date())
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; if(datos[ei]) datos[ei]={...datos[ei],guardado:true}
      return {...s,datos}
    }))
    return true
  }

  function mutarSerie(pid:string, ei:number, si:number, campo:string, val:string){
    avisarGuia('serie')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; const series=[...datos[ei].series]
      series[si]={...series[si],[campo]:val}
      datos[ei]={...datos[ei],series,guardado:false,precargado:false,hoy:{...(datos[ei].hoy||{}),[`${si}.${campo}`]:true}}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }
  function addSerie(pid:string, ei:number){
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; datos[ei]={...datos[ei],series:[...datos[ei].series,{peso:'',reps:''}],guardado:false,precargado:false,nSeriesHoy:true}
      // Se apunta el número de series: si se recarga antes de escribir nada, sigue ahí.
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }
  function quitarSerie(pid:string, ei:number, si:number){
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      /* Quitar una serie ES un cambio de hoy. Antes, si las series venían precargadas
         de la última vez, el autoguardado lo ignoraba (no habías escrito nada) y al
         recargar la serie volvía. Y las marcas de "escrito hoy" iban por posición: al
         quitar una del medio se quedaban en la serie de al lado. */
      const datos=[...s.datos]
      const hoyAnt = datos[ei].hoy || {}
      const hoyN: Record<string, boolean> = {}
      Object.keys(hoyAnt).forEach(k => { const [i, c] = k.split('.'); const n = Number(i)
        if (n < si) hoyN[k] = hoyAnt[k]; else if (n > si) hoyN[`${n - 1}.${c}`] = hoyAnt[k] })
      datos[ei]={...datos[ei],series:datos[ei].series.filter((_:any,i:number)=>i!==si),guardado:false,precargado:false,hoy:hoyN,nSeriesHoy:true}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }
  /**
   * EL REGIMEN DEL DIA.
   *
   * La capacidad se deduce de las repeticiones, pero el regimen no sale de
   * ningun numero: si hoy lo hace excentrico porque no controla la subida, eso
   * solo lo sabes mirandolo. Se guarda en el registro de hoy y no toca la
   * sesion: manana vuelve a salir lo planificado.
   */
  /** EL MATERIAL DE HOY (rosco › Material): otra carga (peso, goma o nada) u otro material.
      Va en lo apuntado de hoy, no en la biblioteca. null = como en la biblioteca. */
  function setMaterial(pid:string, ei:number, carga:string|null, material:string|null){
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; const e={...datos[ei],guardado:false,precargado:false,materialHoy:true}
      aplicarMaterial(e, carga, material)
      datos[ei]=e
      programarAutosave(pid,ei,e,s.sesionId)
      return {...s,datos}
    }))
  }
  function setRegimen(pid:string, ei:number, val:string){
    avisarGuia('franja')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      // Al cambiar el regimen manda el (isometrico = segundos): se olvida el reps/seg de antes.
      const datos=[...s.datos]; datos[ei]={...datos[ei],regimen:val,regimenHoy:true,volumen:undefined,volumenHoy:false,guardado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }

  /**
   * CONFIRMAR UNA SERIE CON UN TOQUE (vista Todos). La casilla ya trae lo de la ultima
   * vez o lo prescrito; si lo hizo igual, no hay que escribir nada: se marca como hecha
   * hoy y se guarda. Otro toque la desmarca.
   */
  /** DESMARCAR UN EJERCICIO: quita lo apuntado hoy en todas sus series y vuelve a gris
      (punto de partida, como al llegar). Se borra el borrador de hoy para que al recargar
      no salga otra vez marcado. Al finalizar cuenta como siempre: lo gris es lo que se hizo. */
  function desmarcarEj(pid:string, ei:number){
    const s = seleccionRef.current.find((x:any) => x.paciente.id === pid)
    const ej = s?.datos?.[ei]
    if (!s || !ej) return
    const key = `${pid}_${ei}`
    if (timers.current[key]) { clearTimeout(timers.current[key]); delete timers.current[key]; setPendientes(p=>Math.max(0,p-1)) }
    setSeleccion(prev => prev.map((x:any)=>{
      if (x.paciente.id!==pid) return x
      const datos=[...x.datos]
      datos[ei]={...datos[ei],hoy:{},guardado:false,precargado:true}
      return {...x,datos}
    }))
    let q = supabase.from('registros_ejercicio').delete().eq('paciente_id', pid).eq('sesion_id', s.sesionId)
      .eq('finalizado', false).eq('fecha', fecha)
    q = ej.ejercicio_id ? q.eq('ejercicio_id', ej.ejercicio_id) : q.eq('ejercicio_nombre', ej.nombre)
    q = ej.variante ? q.eq('variante', ej.variante) : q.is('variante', null)
    q.then(({ error }: any) => { if (error) console.error('desmarcar', error.message) })
  }
  function confirmarSerie(pid:string, ei:number, si:number, on:boolean){
    avisarGuia('serie')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; const e=datos[ei]
      const hoyN:Record<string,boolean>={...(e.hoy||{})}
      Object.keys(hoyN).forEach(k=>{ if(k.startsWith(si+'.')) delete hoyN[k] })
      if (on) {
        const campos = Object.keys(e.series[si]||{}).filter(c=>String(e.series[si][c]??'').trim()!=='')
        ;(campos.length?campos:['reps']).forEach(c=>{ hoyN[`${si}.${c}`]=true })
      }
      datos[ei]={...e,hoy:hoyN,guardado:false,precargado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }

  /**
   * REPS O SEGUNDOS DESDE EL TALLER. Lo elegido se apunta asi en su registro y, como la
   * siguiente vez sale como la ultima (lib/medida, volumenDeUltimaVez), queda para este
   * paciente. No toca la biblioteca ni a los demas.
   */
  function setVolumen(pid:string, ei:number, val:'reps'|'segundos'){
    avisarGuia('franja')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      /* Se vacia la otra casilla (reps o segundos): si se guardaran las dos, la proxima
         vez no se sabria como lo hizo y volveria a lo del ejercicio. */
      const otro = val==='segundos' ? 'reps' : 'segundos'
      const e=s.datos[ei]
      const series=(e.series||[]).map((x:any)=>({...x,[otro]:''}))
      const hoy=Object.fromEntries(Object.entries(e.hoy||{}).filter(([k])=>!k.endsWith('.'+otro)))
      const datos=[...s.datos]; datos[ei]={...e,series,hoy,volumen:val,volumenHoy:true,guardado:false,precargado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }

  // Lateralidad de hoy: como el regimen, no toca la sesion.
  function setLado(pid:string, ei:number, val:string){
    avisarGuia('franja')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; datos[ei]={...datos[ei],lado:val,ladoHoy:true,guardado:false,precargado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }

  // Agarre de hoy: como el lado, no toca la sesion. '' = volver al planificado.
  function setAgarre(pid:string, ei:number, val:string){
    avisarGuia('franja')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; datos[ei]={...datos[ei],agarre:val,agarreHoy:true,guardado:false,precargado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }

  function setComent(pid:string, ei:number, val:string){
    avisarGuia('nota')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]; datos[ei]={...datos[ei],comentario:val,guardado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      return {...s,datos}
    }))
  }

  function toggleItem(pid:string, ei:number, ii:number){
    avisarGuia('ejecucion')
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]
      // Por TEXTO, no por posición: ver lib/ejecucion.ts.
      const itAct=(datos[ei].items||[])[ii]
      const texto=typeof itAct==='string'?itAct:itAct?.texto
      if(!texto) return prev
      const iv=alternarItem(datos[ei].items_evaluados, texto)
      datos[ei]={...datos[ei],items_evaluados:iv,guardado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      guardarEjecucion(pid, datos[ei].ejercicio_id, iv)
      const ej = datos[ei]
      const item = (ej.items||[])[ii]
      const cumplido = iv[texto]===true
      if (item && (item.objetivos||[]).length>0 && ej.ejercicio_id) {
        resolverViaEjecucionClase(pid, item.objetivos, ej.ejercicio_id, cumplido)
      }
      return {...s,datos}
    }))
  }

  async function guardarEjecucion(pid:string, ejercicioId:string, items:any){
    if (!ejercicioId) return
    const { error } = await supabase.from('ejecucion_paciente').upsert({
      paciente_id: pid, ejercicio_id: ejercicioId, items,
      fecha: new Date().toISOString().slice(0,10), updated_at: new Date().toISOString(),
    }, { onConflict: 'paciente_id,ejercicio_id' })
    if (error) console.error('guardarEjecucion', error.message)
  }

  function marcarTodosItems(pid:string, ei:number, valor:boolean){
    setSeleccion(prev => prev.map(s=>{
      if (s.paciente.id!==pid) return s
      const datos=[...s.datos]
      const ej = datos[ei]; if(!ej) return s
      const iv:any = {}
      ;(ej.items||[]).forEach((it:any)=>{
        const texto = typeof it==='string' ? it : it?.texto
        if (texto) iv[texto] = valor
      })
      datos[ei]={...ej,items_evaluados:valor?iv:{},guardado:false,precargado:false}
      programarAutosave(pid,ei,datos[ei],s.sesionId)
      guardarEjecucion(pid, ej.ejercicio_id, valor?iv:{})
      return {...s,datos}
    }))
  }

  /**
   * `itemArg` permite cerrar a alguien que ya no esta en pantalla (la clase anterior
   * que quedo sin guardar). `fechaC` es el dia de ESA clase, no el que se esta mirando.
   * Devuelve true si se cerro.
   */
  async function finalizarPaciente(pid:string, itemArg?:any): Promise<boolean>{
    const item = itemArg || seleccion.find(s=>s.paciente.id===pid); if(!item) return false
    const fechaC: string = item.fechaClase || fecha
    /* VARIOS DISPOSITIVOS. Cada tablet ve lo que cargo al abrir y no se refresca sola.
       Si otro dispositivo ya guardo esta clase, guardar desde aqui la rehace con lo
       que hay en ESTA pantalla, que puede estar viejo. Desde un aviso o "Finalizar
       clase" se salta sin preguntar; con el boton del paciente, se pregunta. */
    const { data: yaFin } = await supabase.from('registros_ejercicio').select('id')
      .eq('paciente_id', pid).eq('sesion_id', item.sesionId).eq('fecha', fechaC).eq('finalizado', true).limit(1)
    if ((yaFin || []).length > 0 && !item.finalizado) {
      if (itemArg) {
        setPendClase(prev => prev.filter((x:any) => !(x.paciente.id===pid && x.citaId===item.citaId)))
        setSeleccion(prev => prev.map(s=>s.paciente.id===pid?{...s,finalizado:true}:s))
        return true
      }
      if (!confirm(`${nombrePac(item.paciente)} ya está guardado desde otro dispositivo.\n\n¿Guardar otra vez con lo que se ve en esta pantalla? Sustituye lo guardado.`)) return false
    }
    // Borradores de otro dia de esta misma sesion: se cierran antes con su fecha, si
    // no chocan con los de hoy (un solo borrador por ejercicio y sesion).
    const { data: otrosDias } = await supabase.from('registros_ejercicio')
      .select('id,paciente_id,ejercicio_id,fecha,parte_pos').eq('paciente_id', pid).eq('sesion_id', item.sesionId)
      .eq('finalizado', false).neq('fecha', fechaC)
    for (const r of (otrosDias || [])) await cerrarBorrador(r)
    // forzar guardado de todo lo lleno
    Object.keys(timers.current).forEach(k=>{ if(k.startsWith(pid+'_')){ clearTimeout(timers.current[k]); delete timers.current[k] } })
    const noHizo = leerNoHechos(pid, item.sesionId)
    for (let i=0;i<item.datos.length;i++){
      if (noHizo.includes(i)) continue
      const ej=item.datos[i]
      const llenas=ej.series.filter(serieLlena)
      const hayComent=(ej.comentario||'').trim()!==''
      if (llenas.length>0 || hayComent) {
        // Si lo apuntado no entra, no se cierra: se cerraria con lo viejo y lo de la
        // pantalla se perderia al salir.
        const entro = await autoguardar(pid,i,ej,item.sesionId,fechaC)
        if (!entro) { alert(`No se ha podido guardar lo apuntado de ${nombrePac(item.paciente)} (¿hay conexión?).\n\nNo se ha finalizado. No cierres esta pantalla y vuelve a intentarlo.`); return false }
      }
    }
    /**
     * LO QUE NO SE MARCO COMO "NO LO HIZO", SE HIZO.
     *
     * Antes solo quedaba registro de lo que tenia cifras o comentario: unos burpees o
     * una cuerda, que no se miden, no constaban nunca, y para la dosis de los objetivos
     * era como si no se hubieran hecho. Ahora cada ejercicio hecho deja su registro,
     * sin series si no se apunto ninguna: consta que se hizo, sin inventar cifras.
     */
    const { data: yaHay } = await supabase.from('registros_ejercicio')
      .select('ejercicio_id,ejercicio_nombre,variante,parte_pos')
      .eq('paciente_id', pid).eq('sesion_id', item.sesionId).eq('finalizado', false)
    /**
     * LA CLAVE ES LA DEL INDICE DE LA BASE, NO OTRA.
     *
     * `uniq_regej_borrador` admite un solo borrador por paciente, EJERCICIO y sesion,
     * sin mirar la variante. Aqui se comparaba ademas por variante, y un mismo ejercicio
     * que sale dos veces en la sesion (en dos bloques, o en circuito y suelto) generaba
     * dos filas iguales: "duplicate key value violates unique constraint
     * uniq_regej_borrador" al finalizar, y la clase se quedaba sin cerrar. Paso con tres
     * pacientes el 1 de octubre a las 21:00.
     *
     * Ahora: por ejercicio si lo tiene (como el indice), por nombre si no; y cada clave
     * una sola vez. El registro vacio solo dice "se hizo", asi que con uno basta.
     */
    // Con la parte, como el índice: el mismo ejercicio en otra parte es otro registro.
    const claveReg = (id: any, nombre: any, pp: any) => id ? `id:${id}|${pp || ''}` : `n:${nombre || ''}`
    const existentes = new Set((yaHay || []).map((r: any) => claveReg(r.ejercicio_id, r.ejercicio_nombre, r.parte_pos)))
    const vacios: any[] = []
    item.datos.forEach((ej: any, i: number) => {
      if (noHizo.includes(i)) return
      const k = claveReg(ej.ejercicio_id, ej.nombre, partePos(ej))
      // Un borrador sin parte (de antes) cuenta para su ejercicio.
      if (existentes.has(k) || (ej.ejercicio_id && existentes.has(claveReg(ej.ejercicio_id, ej.nombre, '')))) return
      existentes.add(k)
      /* LO QUE SE VE EN GRIS ES LO QUE SE GUARDA. Una sola regla: el gris es lo
         ultimo anotado de ese ejercicio o, si nunca se anoto, lo de la sesion. Si no
         se toca, se hizo eso. Sin nada de base (ni historial ni sesion), consta que se
         hizo sin inventar cifras. */
      const lleno = (x: any) => x != null && String(x).trim() !== ''
      const seriesPlan = (ej.series || []).filter(serieLlena)
      vacios.push({
        paciente_id: pid, ejercicio_id: ej.ejercicio_id || null, ejercicio_nombre: ej.nombre,
        sesion_id: item.sesionId, series: seriesPlan, parte_pos: ej.ejercicio_id ? partePos(ej) : '',
        // Lo que haya en pantalla, no vacio: al volver a finalizar una clase ya
        // finalizada se borran los registros del dia y se rehacen desde aqui, y con
        // null se perdian la nota y la ejecucion de los ejercicios no retocados.
        comentario: (ej.comentario || '').trim() || null, items_evaluados: ej.items_evaluados || {}, finalizado: false,
        regimen: ej.regimen || ej.plan?.regimen || null, variante: ej.variante || null,
        lado: ej.lado || ej.plan?.lado || null,
        ...(ej.carga || ej.material ? { carga: ej.carga || null, material: ej.material || null } : {}),
        // Solo si lleva agarre: así, sin la columna (falta sql/agarre-dia.sql), se cierra igual.
        ...(ej.agarre || ej.plan?.agarre ? { agarre: ej.agarre || ej.plan?.agarre } : {}),
        // El dia de la clase, no el de hoy: si se finaliza al dia siguiente, la base
        // le pondria la fecha de hoy y la clase quedaria partida en dos dias.
        fecha: fechaC,
      })
    })
    if (vacios.length) {
      const { error } = await supabase.from('registros_ejercicio').insert(await sinEjerciciosBorrados(vacios))
      if (error) { alert('Error al finalizar: ' + error.message); return false }
    }
    /* "NO LO HIZO" SE GUARDA (sql/no_hechos.sql). Antes vivia solo en el navegador y se
       perdia al cerrar la clase: la adherencia no distinguia lo que no hizo de lo que
       se le cambio. Se rehace entero cada vez que se finaliza, como los registros. Si la
       tabla aun no existe, se avisa en consola y la clase se cierra igual. */
    {
      await supabase.from('no_hechos').delete().eq('paciente_id', pid).eq('sesion_id', item.sesionId).eq('fecha', fechaC)
      const filas = noHizo.map((i: number) => item.datos[i]).filter(Boolean).map((ej: any) => ({
        paciente_id: pid, sesion_id: item.sesionId, fecha: fechaC, ejercicio_id: ej.ejercicio_id || null, ejercicio_nombre: ej.nombre || null,
      }))
      if (filas.length) {
        const { error: eNo } = await supabase.from('no_hechos').insert(filas)
        if (eNo) console.error('no_hechos', eNo.message)
      }
    }
    // limpiar finalizados previos del dia y marcar
    const ids = item.datos.map((e:any)=>e.ejercicio_id).filter(Boolean)
    if (ids.length){
      await supabase.from('registros_ejercicio').delete()
        .eq('paciente_id',pid).eq('fecha',fechaC).eq('finalizado',true).in('ejercicio_id',ids)
    }
    const { error } = await supabase.from('registros_ejercicio')
      .update({ finalizado:true })
      .eq('paciente_id',pid).eq('sesion_id',item.sesionId).eq('finalizado',false)
    if (error){ alert('Error al finalizar: '+error.message); return false }
    /* LA CITA QUEDA MARCADA COMO GUARDADA. Si no había nada que apuntar (todo «no lo
       hizo», ejercicios ya borrados de la biblioteca…) no quedaba ningún registro y el
       aviso de «clase sin guardar» volvía a salir siempre (Pablo Tomé, 9 dic). */
    if (item.citaId) {
      const { data: ci } = await supabase.from('citas').select('ajustes').eq('id', item.citaId).maybeSingle()
      await supabase.from('citas').update({ ajustes: { v: 1, ejercicios: {}, ...((ci as any)?.ajustes || {}), guardada: fechaC } }).eq('id', item.citaId)
    }
    setSeleccion(prev => prev.map(s=>s.paciente.id===pid?{...s,finalizado:true}:s))
    setPendClase(prev => prev.filter((x:any) => !(x.paciente.id===pid && x.citaId===item.citaId)))
    if (!itemArg) buscarViejos()
    return true
  }

  /** Quien de esta lista se cierra con "Finalizar clase": con sesion, sin cerrar, y que vino. */
  const porCerrar = (lista:any[]) => lista.filter((x:any) => x.sesionId && !x.finalizado && x.estado !== 'falta' && !antesDeClase(x, fecha))

  /**
   * FINALIZAR LA CLASE ENTERA. Ir paciente a paciente se olvidaba; esto cierra a todos
   * los de la franja de una vez, con la misma regla (lo gris se guarda). El boton de
   * cada paciente sigue para quien se va antes.
   */
  /**
   * CAMBIAR LA SESIÓN DE HOY (desde el velo de su cita). 'ficha' o 'biblioteca' llevan a
   * elegir allí y vuelven aquí; 'quitar' la deja sin sesión. Si ya tenía una, primero el
   * porqué (setCambiando): cambiar lo planificado es una decisión clínica que tiene que
   * quedar escrita.
   */
  function elegirSesion(it: any, d: 'ficha' | 'biblioteca' | 'quitar') {
    setCitaVelo(null)
    const puesta = it.sesiones.find((x:any)=>x.id===it.sesionId)
    if (d === 'quitar') {
      setCambiando({ destino:'quitar', encargo:{ citaId: it.citaId, pacienteId: it.paciente.id },
        motivo:'', nota:'', antesId: it.sesionId, antesNombre: puesta?.nombre || '' })
      return
    }
    const encargo = { citaId: it.citaId, pacienteId: it.paciente.id,
      etiqueta: nombrePac(it.paciente) + (it.hora ? ' · ' + it.hora : ''), volver: '/taller' }
    if (it.sesionId && it.citaId) {
      setCambiando({ destino:d, encargo, motivo:'', nota:'', antesId: it.sesionId, antesNombre: puesta?.nombre || '' })
      return
    }
    router.push(rutaDeAsignacion(d, encargo))
  }

  async function finalizarClase(lista:any[]) {
    avisarGuia('finalizar')
    const quienes = porCerrar(lista)
    if (quienes.length === 0) return
    if (!confirm(`Se guardará la clase de ${quienes.length} ${quienes.length===1?'persona':'personas'}: ${quienes.map((x:any)=>nombrePac(x.paciente)).join(', ')}.\n\nLo que no se haya apuntado se guarda tal como sale en gris.`)) return
    setCerrandoClase(true)
    // TODOS A LA VEZ: cada persona se guarda por su lado (antes, una detrás de otra).
    await Promise.all(quienes.map(async (q: any) => {
      // Las sesiones de HOJA LIBRE se guardan con lo marcado en la hoja, no con la lista
      // de ejercicios. Si esa persona no se llegó a abrir, su hoja se lee aquí.
      let h: Hoja | null | undefined = hojas[q.sesionId]
      if (h === undefined) {
        const { data } = await supabase.from('sesiones').select('hoja').eq('id', q.sesionId).maybeSingle()
        h = data?.hoja ? leerHoja(data.hoja) : null
        const hh = h
        setHojas(prev => ({ ...prev, [q.sesionId]: hh }))
      }
      if (h) await finalizarHoja(q.paciente.id, q.sesionId, h, true)
      else await finalizarPaciente(q.paciente.id, q)
    }))
    setCerrandoClase(false)
  }

  const act = seleccion.find(s=>s.paciente.id===activo)
  const hojaAct = act?.sesionId ? hojas[act.sesionId] : null
  useEffect(() => {
    const sid = act?.sesionId, pid = act?.paciente?.id
    if (!sid || !pid) return
    if (!(sid in hojas)) {
      supabase.from('sesiones').select('hoja').eq('id', sid).maybeSingle().then(({ data, error }) => {
        if (error) return
        setHojas(prev => ({ ...prev, [sid]: data?.hoja ? leerHoja(data.hoja) : null }))
      })
    }
    const k = claveHechos(pid, sid)
    if (!(k in hechosHoja)) {
      let guardados: Record<string, string> = {}
      try { guardados = JSON.parse(sessionStorage.getItem(k) || '{}') } catch {}
      setHechosHoja(prev => ({ ...prev, [k]: guardados }))
    }
  }, [act?.sesionId, act?.paciente?.id, fecha]) // eslint-disable-line react-hooks/exhaustive-deps

  function apuntarHoja(pid: string, sid: string, casilla: string, valor: string) {
    const k = claveHechos(pid, sid)
    setHechosHoja(prev => {
      const nuevo = { ...(prev[k] || {}), [casilla]: valor }
      try { sessionStorage.setItem(k, JSON.stringify(nuevo)) } catch {}
      return { ...prev, [k]: nuevo }
    })
  }

  /**
   * Lo apuntado en la hoja pasa a `registros_ejercicio`, ya finalizado. Se borra antes lo
   * de esta sesion y este dia: si se finaliza dos veces (se corrigio una cifra), la
   * segunda sustituye a la primera en vez de duplicar el entrenamiento.
   */
  async function finalizarHoja(pid: string, sid: string, h: Hoja, deClase = false) {
    // Dos pegatinas del mismo ejercicio son UNA fila: `uniq_regej_finalizado_dia` admite
    // un registro finalizado por ejercicio y dia. Se juntan sus series.
    const porEj: Record<string, any> = {}
    const filas: any[] = []
    // Lo marcado: en memoria si se abrió; si no, lo que quedó en este equipo.
    let marcados = hechosHoja[claveHechos(pid, sid)]
    if (!marcados) { try { marcados = JSON.parse(sessionStorage.getItem(claveHechos(pid, sid)) || '{}') } catch { marcados = {} } }
    for (const f of registrosDeHoja(h, marcados || {})) {
      if (f.ejercicio_id && porEj[f.ejercicio_id]) {
        porEj[f.ejercicio_id].series = [...porEj[f.ejercicio_id].series, ...f.series]
        porEj[f.ejercicio_id].comentario = [porEj[f.ejercicio_id].comentario, f.comentario].filter(Boolean).join(' · ') || null
        continue
      }
      if (f.ejercicio_id) porEj[f.ejercicio_id] = f
      filas.push(f)
    }
    // Desde «Finalizar clase» ya se preguntó una vez por todos.
    if (filas.length === 0 && !deClase && !confirm('No hay nada apuntado en la hoja. ¿Finalizar igual?')) return
    const { error: e1 } = await supabase.from('registros_ejercicio').delete()
      .eq('paciente_id', pid).eq('sesion_id', sid).eq('fecha', fecha)
    if (e1) { alert('Error al finalizar: ' + e1.message); return }
    if (filas.length) {
      const { error } = await supabase.from('registros_ejercicio')
        .insert(await sinEjerciciosBorrados(filas.map(f => ({ ...f, paciente_id: pid, sesion_id: sid, finalizado: true, items_evaluados: {}, fecha }))))
      if (error) { alert('Error al finalizar: ' + error.message); return }
    }
    try { sessionStorage.removeItem(claveHechos(pid, sid)) } catch {}
    setSeleccion(prev => prev.map(s => s.paciente.id === pid ? { ...s, finalizado: true } : s))
  }
  // Derivado de la lista, no guardado: al poner una sesión, el número baja solo.
  const sinSesion = seleccion.filter(s=>!s.sesionId).length
  const progreso = (s:any)=> s.datos.length ? `${s.datos.filter((e:any)=>e.guardado).length}/${s.datos.length}` : ''

  return (
    <>
      {/* CABECERA EN UNA BANDA. Antes eran tres filas (fecha grande, horas, y salas +
          vistas + finalizar, más la fila de pulsómetros) antes de llegar al paciente. Ahora:
          fecha corta, horas, sala, vistas como iconos, pulsómetros y arreglar como botones
          redondos, y finalizar. En pantalla estrecha las horas pasan a un desplegable para
          que todo siga en una fila (ver .tl-cab en el <style> de abajo). */}
      <CabeceraTaller {...{ avisoAgenda, cerrandoClase, desplegar, fecha, finalizarClase, hora, horas, menuFin, otrosPorSala, pendientes, porCerrar, pulsoAbierto, sala, salas, seleccion, setDesplegar, setFecha, setHora, setMenuFin, setPulsoAbierto, setSala, setVista, sinGuardar, solo, trayendo, ultimoGuardado, vista }} />

      {/* Bandas de pulso: siempre montado (las conexiones viven ahí), visible con el ❤. */}
      <PulsoClase seleccion={seleccion} fecha={fecha} abierto={pulsoAbierto} editarFc={puede('pacientes')}/>

      {/* En práctica no: las clases de prueba de otros días se quedan sin guardar a propósito
          y el aviso solo liaba (salían 16 seguidas). */}
      {!solo && !enModoPractica() && viejos.length > 0 && (() => {
        const quien = viejos.map((r:any) => {
          const p = Array.isArray(r.pacientes) ? r.pacientes[0] : r.pacientes
          const n = (p?.nombre_clinica || `${p?.nombre||''} ${p?.apellidos||''}`).trim() || 'Paciente'
          const d = r.fecha === hoy() ? 'hoy' : new Date(r.fecha+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'})
          return `${n} (${d} ${(r.hora||'').slice(0,5)})`
        })
        return (
          <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',marginBottom:10,padding:'9px 12px',
            borderRadius:8,background:'var(--ambl)',border:'1px solid var(--amb)',color:'#7A5800',fontSize:12.5}}>
            <Ic name="alerta" size={14}/>
            <span style={{flex:1,minWidth:200,lineHeight:1.5}}>
              <b>{viejos.length} {viejos.length===1?'clase':'clases'} sin guardar</b> · {quien.join(', ')}.
              {' '}Si no se guardan, lo apuntado no cuenta como hecho.
            </span>
            <button className="btn btn-p btn-sm" disabled={guardandoViejos} onClick={guardarViejos}>
              {guardandoViejos ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        )
      })()}

      {!solo && pendClase.length > 0 && (
        <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',marginBottom:10,padding:'9px 12px',
          borderRadius:8,background:'var(--ambl)',border:'1px solid var(--amb)',color:'#7A5800',fontSize:12.5}}>
          <Ic name="alerta" size={14}/>
          <span style={{flex:1,minWidth:200,lineHeight:1.5}}>
            <b>Clase anterior sin guardar</b>
            {' · '}{Array.from(new Set(pendClase.map((x:any)=>x.hora).filter(Boolean))).join(', ')}
            {' · '}{pendClase.map((x:any)=>nombrePac(x.paciente)).join(', ')}.
            {' '}Si no se guarda, lo apuntado no cuenta como hecho.
          </span>
          <button className="btn btn-p btn-sm" disabled={cerrandoClase} onClick={()=>finalizarClase(pendClase)}>
            {cerrandoClase ? 'Guardando…' : 'Guardar ahora'}
          </button>
        </div>
      )}

      {/* CHIPS PACIENTES */}
      <FichasPersonas {...{ activo, editaAgenda, enOtros, hora, nombreCorto, progreso, seleccion, setActivo, setAnadiendoPac, setCitaVelo, solo, vista }} />
      {!solo && editaAgenda && seleccion.length>0 && vista==='todos' && (
        <div style={{display:'flex',justifyContent:'flex-end',marginBottom:8}}>
          <button onClick={()=>setAnadiendoPac(true)} title="Añadir a alguien a esta clase"
              style={{display:'flex',alignItems:'center',gap:4,padding:'5px 12px',borderRadius:99,cursor:'pointer',fontFamily:'inherit',
                border:'1.5px dashed var(--gm)',background:'transparent',color:'var(--gd)',fontSize:10.5,fontWeight:600}}>＋ Añadir</button>
        </div>
      )}

      {/* EVALUAR HOY: lo que toca medir a quien está en la clase. Tocar «Medir» abre el test
          (solo esos ítems si los hay); «Otro día» lo pasa una semana. */}
      {(() => {
        const filas = seleccion.flatMap((s: any) => {
          const pid = s.paciente.id
          const deFase = (testsHoy[pid] || []).filter((x: any) => !x.hecho && x.evaluacionId).map((x: any) => ({ pid, nombre: nombrePac(s.paciente), test: x.test, items: x.items || [], ev: x.evaluacionId, origen: 'para su ciclo' }))
          const sueltas = (evalHoy[pid] || []).filter(x => !deFase.some((y: any) => y.test.id === x.test.id)).map(x => ({ pid, nombre: nombrePac(s.paciente), test: x.test, items: x.items, ev: x.evaluacionId, origen: x.faseId ? 'para su ciclo' : (ORIGENES[x.origen || ''] || 'programada'), fecha: x.fecha }))
          return [...deFase, ...sueltas]
        })
        if (!filas.length) return null
        const enSemana = () => { const d = new Date(fecha + 'T12:00:00'); d.setDate(d.getDate() + 7); return d.toISOString().slice(0, 10) }
        return (
          <div style={{ border: '2px solid #F2C14E', background: '#FFFBF0', borderRadius: 14, padding: '10px 12px', margin: '0 0 12px' }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#7A5A12', marginBottom: 6 }}>🔍 Evaluar hoy <span style={{ fontWeight: 400, fontSize: 11.5, color: '#8A7A55' }}>· toca «Medir» y se abre el test</span></div>
            {filas.map((f: any, i: number) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: '1px solid #F0DFB0', borderRadius: 10, padding: '6px 10px', marginBottom: 5, fontSize: 12.5, flexWrap: 'wrap' }}>
                <b>{f.nombre}</b><span>{f.items.length ? f.items.map((i: string) => (esPatologia(f.test, i) ? '🩺 ' : '') + i).join(', ') : f.test.nombre}</span>
                {f.items.length > 0 && <span style={{ fontSize: 10.5, background: '#F4F2EE', borderRadius: 99, padding: '1px 7px', color: 'var(--gr)' }}>{f.test.nombre}</span>}
                <span style={{ fontSize: 10.5, color: '#8A7A55' }}>{f.origen}{f.fecha && f.fecha < fecha ? ' · con retraso' : ''}</span>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  <button className="btn btn-p btn-sm" onClick={() => { setActivo(f.pid); abrirTest({ test: f.test, items: f.items }, f.pid) }}>Medir</button>
                  <button className="btn btn-d btn-sm" onClick={async () => { await moverTestDeEvaluacion(f.ev, f.test.id, enSemana()).then(r => r.ok ? r : fijarDiaDeTest(f.ev, f.test.id, enSemana())); cargarTestsHoy(f.pid, fecha) }}>Otro día</button>
                </span>
              </div>
            ))}
          </div>
        )
      })()}

      {/* CUERPO */}
      <ClaseEnCurso puedeBiblio={puede('biblioteca')} trasCita={trasCita} recargarPersona={recargarPersona} {...{ abrirSustituir, abrirTest, act, addSerie, alternarNoHecho, alternarPlegada, aplicarMetodoParte, apuntarHoja, cambiaEj, cambiaSes, cambios, aceptarMedida, setMaterial, sugPorPaciente, cargarCatalogo, claveHechos, confirmar, confirmarSerie, desmarcarEj, ctxPorPaciente, desplegar, editaAgenda, editaPlan, enOtros, etiquetas, fecha, haceTests, hechosHoja, hojaAct, hojas, hora, leerNoHechos, listaTests, marcarTodosItems, metodos, moverEnParte, mutarSerie, nombrePac, objetivosLib, objsPorPaciente, ordenando, perdido, plegadas, quitarSerie, reordenarParte, repPorPaciente, sala, seleccion, setActivo, setAnadiendo, setAnadiendoPac, setCitaVelo, setComent, setLado, setAgarre, setListaTests, setOrdenando, setRegimen, setVista, setVolumen, sinTest, solo, sustituir, volverOriginal, testsHoy, toggleItem, toggleObjetivo, trayendo, vista }} />

      {/* ELEGIR EL EJERCICIO QUE SE HACE HOY EN SU LUGAR */}
      {citaVelo && (() => { const it = seleccion.find((x:any) => x.paciente.id === citaVelo); return it ? (
        <RoscoCita soloFalta={!puede('cancelar_cita') && !citasTaller} sinSala={!puede('cancelar_cita')} item={it} fecha={fecha} salas={salas} nombre={nombrePac(it.paciente)} onCerrar={() => setCitaVelo(null)} onHecho={trasCita}
          onAlertas={() => cargarCtxPaciente(it.paciente.id)}
          sesion={<>
            {/* SU SESIÓN Y SUS OBJETIVOS, en el quesito «Sesión de hoy» del rosco. */}
            <div style={{fontSize:14,fontWeight:600,color:'var(--n)',marginBottom:6}}>
              {it.sesionId ? (it.sesiones.find((x:any)=>x.id===it.sesionId)?.nombre || 'Sesión') : 'Sin sesión'}
              {it.sesionId && it.sesionDias != null && <span style={{fontSize:11.5,fontWeight:500,marginLeft:8,padding:'1px 8px',borderRadius:99,...(it.sesionDias>=AVISO_DIAS_DEFECTO?{background:'var(--ambl)',color:'#7A5800',border:'1px solid var(--amb)'}:{background:'var(--bl)',color:'var(--gr)'})}}>⏱ {it.sesionDias === 0 ? 'desde hoy' : `${it.sesionDias} ${it.sesionDias === 1 ? 'día' : 'días'} activa`}</span>}
            </div>
            {it.sesionId && <IconosContexto que="lista" ctx={{}} sesionId={it.sesionId}/>}
            {cambiaSes && it.citaId && <div className="gc-chips" style={{marginTop:8}}>
              <button onClick={() => elegirSesion(it, 'ficha')}>{it.sesionId ? 'Cambiar por otra suya' : 'Elegir de sus sesiones'}</button>
              {puede('biblioteca') && <button onClick={() => elegirSesion(it, 'biblioteca')}>De la biblioteca</button>}
              {it.sesionId && <button className="falta" onClick={() => elegirSesion(it, 'quitar')}>Hoy sin sesión</button>}
            </div>}
          </>}/>
      ) : null })()}
      {anadiendoPac && (
        <VeloAnadir fecha={fecha} hora={hora} horas={Array.from(new Set([...horas.map(h => h.hora), ...(hora ? [hora] : [])])).sort()}
          sala={sala} salas={salas} yaEstan={seleccion.map((x:any) => x.paciente.id)}
          onCerrar={() => setAnadiendoPac(false)} onHecho={trasCita}/>
      )}
      <VeloSustituir {...{ cambiarParaSiempre, cambioSiempre, catalogoEj, editaPlan, etiquetas, quitarDeSuSesion, seleccion, setCambioSiempre, setSustituyendo, sustituir, sustituyendo }} />

      {anadiendo && (
        <div className="modal-bg" style={{zIndex:150}} onClick={e=>{if(e.target===e.currentTarget)setAnadiendo(null)}}>
          <div className="modal" style={{width:'min(900px, 96vw)',maxHeight:'90vh',overflowY:'auto'}}>
            <div className="modal-title">
              {editaPlan ? 'Añadir a su sesión' : 'Añadir solo hoy'} · {seleccion.find((x:any)=>x.paciente.id===anadiendo.pid)?.datos?.find((e:any)=>String(e.pos||'').startsWith(anadiendo.pi+'.'))?.parte || 'esta parte'}
              <button className="modal-close" onClick={()=>setAnadiendo(null)}>✕</button>
            </div>
            <div style={{fontSize:12,color:'var(--gr)',marginBottom:10}}>{editaPlan
              ? 'Entra con las series y repes del bloque y se queda en su sesión para las próximas clases.'
              : 'Solo esta clase: entra con las series y repes del bloque y su sesión no cambia. Solo ejercicios similares a los de esta parte.'}</div>
            {catalogoEj.length === 0
              ? <div className="muted" style={{padding:20}}>Cargando ejercicios…</div>
              : <ExploradorEjercicios ejercicios={catalogoEj} etiquetas={etiquetas} botonCrear={false}
                  /* El nivel 2 solo añade similares a los de la parte (y solo hoy). */
                  {...(editaPlan ? {} : { sugeridos: similaresDeParte(anadiendo.pid, anadiendo.pi), soloSugeridos: true, soloSimilares: true })}
                  onAbrir={(ej:any)=>editaPlan ? anadirASuSesion(anadiendo.pid, anadiendo.pi, ej) : anadirSoloHoy(anadiendo.pid, anadiendo.pi, ej)}/>}
          </div>
        </div>
      )}

      {/* POR QUÉ SE CAMBIA LA SESIÓN
          Sale antes de ir a elegir la nueva. El motivo viaja en el encargo y lo escribe
          `asignarSesionYVolver`, que es quien toca la cita: si se preguntara al volver,
          bastaría con cerrar la pestaña para que el cambio quedara sin explicación. */}
      <VeloCambioSesion {...{ cambiando, fecha, router, setCambiando, setSeleccion }} />

      {/* PASAR EL TEST · el mismo formulario que la ficha y la valoracion. Si el
          objetivo cuelga de un item suelto, solo se pinta ese: sacar los otros doce
          invita a rellenarlos por inercia. */}
      {testEnCurso && (
        <ModalRealizarTest
          test={testEnCurso.test} tv={testEnCurso.tv}
          soloItems={testEnCurso.items.length > 0 ? testEnCurso.items : undefined}
          paciente={{ id: act?.paciente?.id, sexo: act?.paciente?.sexo, fecha_nacimiento: act?.paciente?.fecha_nacimiento }}
          onCambiar={(tv:any)=>setTestEnCurso((p:any)=>({...p,tv}))}
          onCerrar={()=>setTestEnCurso(null)}
          pie={<>
            <button className="btn btn-d" onClick={()=>setTestEnCurso(null)} disabled={guardandoTest}>Cancelar</button>
            <button className="btn btn-p" onClick={guardarTest} disabled={guardandoTest}>
              {guardandoTest ? 'Guardando…' : <><Ic name="guardar" size={13}/> Guardar resultado</>}
            </button>
          </>}/>
      )}
    </>
  )
}
