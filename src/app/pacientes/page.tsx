'use client'
import ProximaRevaloracion from '@/components/ProximaRevaloracion'
import { estadoReval, textoReval, ordenReval, COLOR_REVAL } from '@/lib/revaloracion'
import { usePuede } from '@/lib/permisos'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import CaraPaciente from '@/components/CaraPaciente'
import { supabase } from '@/lib/supabase'
import { cargarBonosTipos, BonoTipo, cambiarEstadoPago, cuotaVigenteDe, sesionesDe as sesionesDeBonos, bonosActivos } from '@/lib/bonos'
import Link from 'next/link'
import ModalCobro from '@/components/ModalCobro'
import { Ic } from '@/lib/icons'
import { TIPOS_CLASE_FALLBACK, cargarTiposClase, nombreTipoClase, iconTipoClase, colorTipoClase } from '@/lib/tipos'
import { rondaAbierta, respuestasDe, marcar, contar, ESTADOS_RONDA, type Ronda, type Respuesta, type EstadoRonda } from '@/lib/rondas'
import { resumenCitasFuturas, CITAS_POCAS, type ResumenCitas } from '@/lib/citas'
import { ESTADOS_PACIENTE, estadoDe as situacionDe, ultimaClaseDe, textoDesde,
         mesesDesde, MESES_HASTA_REVISAR,
         estadosPrevistos, textoCuando, esReciente, DIAS_RECIENTE,
         esNuevo, DIAS_NUEVO, esRecienteAlta, DIAS_RECIENTE_ALTA, type EstadoPrevisto } from '@/lib/estadosPaciente'
import { cargarTarifas } from '@/lib/tarifas'
import { useVolverALaFila, idFila } from '@/lib/scrollRecordado'
import { contiene } from '@/lib/texto'
import { consumoDe, UMBRAL_POCAS, type BonoSesiones } from '@/lib/bonoSesiones'

const MESES_CORTO = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']

export default function PacientesPage() {
  // Cobrar y marcar pagos desde la lista: solo direccion o encargada.
  const esDir = usePuede()('direccion')
  const [pacientes, setPacientes] = useState<any[]>([])
  const [bonos, setBonos] = useState<any[]>([])
  const [bonosOpts, setBonosOpts] = useState<BonoTipo[]>([])
  const [loading, setLoading] = useState(true)
  const [buscar, setBuscar] = useState('')
  // Lo que se escribe sale al momento; la lista se filtra justo detrás, sin trabar el teclado.
  const buscarD = useDeferredValue(buscar)
  const [filtroPago, setFiltroPago] = useState('todos')
  const [filtroTipo, setFiltroTipo] = useState('todos')
  const [filtroEstado, setFiltroEstado] = useState('activo')
  /** Qué cuota tiene: un tipo concreto, o 'sin' para los que no tienen ninguna. */
  const [filtroBono, setFiltroBono] = useState('todos')
  /**
   * Solo los que acaban de entrar.
   *
   * No es un estado más —un nuevo está activo como los demás—, así que va aparte y no
   * en el grupo de Estado: se cruza con cualquier otro filtro. "Nuevos sin cuota" y
   * "nuevos sin citas" son las dos preguntas que se hacen de verdad con esto.
   */
  const [soloNuevos, setSoloNuevos] = useState(false)
  // Los que ya no son nuevos pero llevan menos de 3 meses. Excluye a "Nuevos": son
  // dos grupos seguidos, y marcar los dos a la vez daría siempre una lista vacía.
  const [soloRecientes, setSoloRecientes] = useState(false)
  // BONOS POR ACABAR: a quién le quedan pocas sesiones o ya no le quedan. Antes la
  // lista solo decía "8 sesiones" (las compradas) y no había forma de verlo sin
  // entrar ficha por ficha.
  const [soloPorAcabar, setSoloPorAcabar] = useState(false)
  const [consumo, setConsumo] = useState<Map<string, BonoSesiones>>(new Map())
  /**
   * Por qué columna se ordena y en qué sentido.
   *
   * La lista salía siempre por nombre, que sirve para buscar a alguien concreto pero no
   * para las preguntas que se hacen de verdad: a quién le quedan pocas citas, quién está
   * sin cuota, cuántos hay en pausa. Ordenar por la columna responde a las tres.
   */
  const [orden, setOrden] = useState<{col:string, asc:boolean}>({ col:'nombre', asc:true })
  // Aviso de los que se valoraron y nunca llegaron a dar una clase. Se pliega:
  // es información útil, no una alarma diaria.
  // Bajas y salidas ya firmadas, con su fecha. Saber esto por adelantado era
  // imposible: solo estaba en la cabeza de quien lo había hablado con el cliente.
  const [previstos, setPrevistos] = useState<EstadoPrevisto[]>([])
  const [tiposClase, setTiposClase] = useState<any[]>(TIPOS_CLASE_FALLBACK)
  const [modal, setModal] = useState(false)
  const [menuPago, setMenuPago] = useState<any>(null)
  /** Cambiar la fecha de la próxima revaloración desde la lista. */
  const [menuReval, setMenuReval] = useState<any>(null)
  // Cobro abierto desde el chip de la cuota. El modal es el mismo que usa el
  // pilar Cobros: un solo camino de escritura, varias puertas de entrada.
  const [cobrando, setCobrando] = useState<any>(null)
  const [planes, setPlanes] = useState<any[]>([])
  const [descuentos, setDescuentos] = useState<any[]>([])
  const [pagoBono, setPagoBono] = useState<Record<string, boolean>>({})
  // Ronda de preguntas abierta, si la hay. Ver lib/rondas.ts.
  const [ronda, setRonda] = useState<Ronda|null>(null)
  const [respuestas, setRespuestas] = useState<Record<string,Respuesta>>({})
  const [soloFaltan, setSoloFaltan] = useState(false)
  const [filtrosAbierto, setFiltrosAbierto] = useState(false)
  const [editRonda, setEditRonda] = useState<any>(null)
  const [nuevo, setNuevo] = useState({ nombre:'', apellidos:'', nombre_clinica:'', telefono:'', email:'', tipo_clase:'entrenamiento', dni:'', fecha_nacimiento:'', altura_cm:'', peso_kg:'' })
  
  const [citasPac, setCitasPac] = useState<Record<string, ResumenCitas>>({})
  // Última clase DADA de cada uno. De aquí sale "cuánto hace que no viene", que
  // es el dato que convierte "puede volver" en algo accionable en vez de en un
  // cajón donde la gente se queda para siempre.
  const [ultimaClase, setUltimaClase] = useState<Map<string,string>>(new Map())

  const mesActual = new Date().getMonth()+1
  const anioActual = new Date().getFullYear()

  useEffect(() => { cargar(); cargarBonosTipos(false).then(setBonosOpts) }, [])

  // Al volver de una ficha, la lista se coloca en el paciente que estabas viendo.
  const recordarFila = useVolverALaFila('pacientes')

  async function cargar() {
    setLoading(true)
    const [{ data: p }, b] = await Promise.all([
      supabase.from('pacientes').select('*').order('nombre'),
      // TODOS los activos, sin filtrar por mes.
      //
      // Antes se pedían solo los del mes en curso en adelante, para que una cuota dejada
      // lista para septiembre no desapareciera. Pero eso dejó fuera lo contrario: un bono
      // activo de un mes pasado —o un bono de sesiones comprado en junio al que le quedan
      // sesiones— no llegaba, y el paciente salía con "Asignar" teniendo bono en su ficha.
      //
      // Qué bono es "el suyo" lo decide `cuotaVigenteDe`, no la consulta.
      bonosActivos(),
    ])
    setPacientes(p || [])
    setBonos(b || [])
    // Lo gastado de cada bono de sesiones, en tandas para no pasarse de largo en la URL.
    {
      const ids = (b || []).filter((x: any) => x.sesiones_totales != null).map((x: any) => x.id)
      const mapa = new Map<string, BonoSesiones>()
      for (let i = 0; i < ids.length; i += 150) {
        const r = await consumoDe(ids.slice(i, i + 150))
        if (r.ok) r.mapa.forEach((v, k) => mapa.set(k, v))
      }
      setConsumo(mapa)
    }

    // Estado de pago DERIVADO: un bono está pagado si existe un cobro que lo
    // cubre. `bonos.estado_pago` solo se sigue leyendo para distinguir
    // "pendiente" de "impago", que es un juicio y no un hecho.
    const ids = (b || []).map((x:any)=>x.id)
    if (ids.length) {
      const { data: vp } = await supabase.from('v_bonos_pago').select('bono_id,pagado').in('bono_id', ids)
      setPagoBono(Object.fromEntries((vp || []).map((r:any)=>[r.bono_id, !!r.pagado])))
    } else setPagoBono({})

    // Catálogos para el modal de cobro.
    const { data: pl } = await supabase.from('planes').select('*').eq('activo', true)
    setPlanes(pl || [])
    const tar = await cargarTarifas()
    setDescuentos(tar.descuentos)
    // Una sola consulta para toda la lista: doscientos pacientes son doscientas
    // consultas si se pide uno a uno, y se nota al abrir.
    setCitasPac(await resumenCitasFuturas((p || []).filter((x:any)=>x.estado==='activo').map((x:any)=>x.id)))
    const uc = await ultimaClaseDe((p || []).map((x:any)=>x.id))
    setUltimaClase(uc.mapa)
    const prev = await estadosPrevistos()
    setPrevistos(prev.filas)
    setTiposClase(await cargarTiposClase())

    const r = await rondaAbierta()
    setRonda(r)
    setRespuestas(r ? await respuestasDe(r.id) : {})
    setLoading(false)
  }

  /**
   * Marca a un paciente en la ronda y refresca solo su casilla.
   *
   * Sin recargar la lista entera: se marcan cien seguidos y esperar a que vuelva la
   * consulta en cada clic convierte la tarea en algo que nadie termina.
   */
  async function marcarEnRonda(pacienteId: string, estado: EstadoRonda|null, respuesta?: string) {
    if (!ronda) return
    setRespuestas(prev => {
      const s = { ...prev }
      if (!estado) delete s[pacienteId]
      else s[pacienteId] = { paciente_id: pacienteId, estado, respuesta: respuesta ?? s[pacienteId]?.respuesta ?? '' }
      return s
    })
    const r = await marcar(ronda.id, pacienteId, estado, respuesta)
    if (!r.ok) { alert('No se pudo guardar: ' + r.error); cargar() }
  }

  /**
   * El bono que le toca a este paciente: el de ESTE mes si lo tiene, y si no el
   * más próximo de los que vengan.
   *
   * El orden importa. Alguien puede tener la cuota de agosto y además la de
   * septiembre ya dejada lista; en la lista manda la de agosto, que es la que se
   * está cobrando ahora. La de septiembre solo aparece cuando no hay otra.
   *
   * Las ventas puntuales (bonos de sesiones) se saltan: no son la cuota del
   * paciente y enseñarlas en esa columna haría creer que tiene cuota quien solo
   * compró ocho sesiones sueltas.
   */
  /* RÁPIDO AL BUSCAR (21 dic, otra vez lento): cada letra recorría todos los bonos por cada
     paciente, varias veces (lista, contadores, orden). Ahora los bonos se agrupan una vez
     por paciente y lo de cada uno se calcula una sola vez. */
  const bonosPorPac = useMemo(() => { const m = new Map<string, any[]>(); for (const b of bonos) { const l = m.get(b.paciente_id); if (l) l.push(b); else m.set(b.paciente_id, [b]) } return m }, [bonos])
  const cacheCuota = useMemo(() => new Map<string, any>(), [bonos])
  const cacheSes = useMemo(() => new Map<string, any[]>(), [bonos])
  const getBonoActual = (pacienteId: string) => { if (!cacheCuota.has(pacienteId)) cacheCuota.set(pacienteId, cuotaVigenteDe(bonosPorPac.get(pacienteId) || [], pacienteId)); return cacheCuota.get(pacienteId) }

  /**
   * Sus bonos de SESIONES vigentes, que no son la cuota pero sí son "tener bono".
   *
   * La columna sigue siendo la de la cuota mensual —enseñar ahí "8 sesiones" haría creer
   * que tiene mensualidad quien solo compró un bono suelto— pero decir "Asignar" a quien
   * acaba de comprar cuatro sesiones es peor: parece que no tiene nada y se le asigna otro
   * encima. Es justo lo que ha pasado.
   */
  const sesionesDe = (pacienteId: string) => { if (!cacheSes.has(pacienteId)) cacheSes.set(pacienteId, sesionesDeBonos(bonosPorPac.get(pacienteId) || [], pacienteId)); return cacheSes.get(pacienteId) as any[] }
  /**
   * Cómo va de sesiones: las que le quedan entre todos sus bonos vivos (sin caducar).
   * null si no tiene bonos de sesiones.
   */
  const sesionesQuedan = (pacienteId: string): { quedan: number, total: number, estado: 'ok' | 'pocas' | 'agotado' } | null => {
    const bs = sesionesDe(pacienteId).map((b: any) => consumo.get(b.id)).filter(Boolean) as BonoSesiones[]
    if (bs.length === 0) return null
    const vivos = bs.filter(b => !b.caducado)
    const quedan = vivos.reduce((n, b) => n + Math.max(0, b.restantes), 0)
    const total = vivos.reduce((n, b) => n + (b.sesiones_totales || 0), 0)
    return { quedan, total, estado: quedan <= 0 ? 'agotado' : quedan <= UMBRAL_POCAS ? 'pocas' : 'ok' }
  }
  const porAcabar = (p: any) => { const q = sesionesQuedan(p.id); return q != null && q.estado !== 'ok' }

  // Los que se valoraron y nunca dieron una clase. Derivado, no marcado.

  /** true si ese bono todavía no ha empezado: es una cuota dejada preparada. */
  const esFuturo = (b: any) => !!b && (b.anio > anioActual || (b.anio === anioActual && b.mes > mesActual))

  /**
   * Lo que se enseña en la columna Cuota. "Pagado" NO sale de `estado_pago`:
   * sale de que exista un cobro. Si no lo hay, manda el juicio guardado
   * (impago) y si no, pendiente.
   */
  function estadoPagoDe(bono: any): string {
    if (!bono) return 'pendiente'
    if (pagoBono[bono.id]) return 'pagado'
    return bono.estado_pago === 'impago' ? 'impago' : bono.estado_pago === 'sin_cuota' ? 'sin_cuota' : 'pendiente'
  }


  async function crearPaciente() {
    if (!nuevo.nombre || !nuevo.apellidos) { alert('Nombre y apellidos son obligatorios'); return }
    const { error } = await supabase.from('pacientes').insert({
      nombre: nuevo.nombre, apellidos: nuevo.apellidos, nombre_clinica: nuevo.nombre_clinica||null, telefono: nuevo.telefono,
      email: nuevo.email, tipo_clase: nuevo.tipo_clase, dni: nuevo.dni,
      fecha_nacimiento: nuevo.fecha_nacimiento || null,
      altura_cm: nuevo.altura_cm ? parseInt(nuevo.altura_cm) : null,
      peso_kg: nuevo.peso_kg ? parseFloat(nuevo.peso_kg) : null,
      estado: 'activo',
    })
    if (error) { alert('Error: ' + error.message); return }
    setModal(false)
    setNuevo({ nombre:'', apellidos:'', nombre_clinica:'', telefono:'', email:'', tipo_clase:'entrenamiento', dni:'', fecha_nacimiento:'', altura_cm:'', peso_kg:'' })
    cargar()
  }

  const labelTipo = (v:string) => v ? nombreTipoClase(tiposClase, v) : '—'
  // Los colores y las etiquetas salen de `lib/estadosPaciente`, que es donde se
  // decide qué significa cada estado. Duplicarlos aquí fue lo que permitió que
  // "pausa" acabara queriendo decir dos cosas distintas según la pantalla.
  const estadoBadge: Record<string,{txt:string,bg:string,col:string}> =
    Object.fromEntries(ESTADOS_PACIENTE.map(e => [e.id, { txt: e.badge, bg: e.bg, col: e.col }]))
  const pagoLabel: Record<string,string> = { pagado:'Pagado', pendiente:'Pendiente', impago:'Impago', sin_cuota:'Sin cuota este mes' }
  const pagoDot: Record<string,string> = { pagado:'var(--g)', pendiente:'var(--amb)', impago:'var(--red)' }
  const bonoLabel: Record<string,string> = Object.fromEntries(bonosOpts.map(b=>[b.id,b.nombre]))

  const CACTUS_TXT = [
    '', 'Entiende lo que hace', 'Recuerda lo que hace', 'Todo lo demás, y bien',
  ]

  /**
   * La habilidad del paciente, de 1 a 3 cactus.
   *
   * Se pone desde la lista y no desde la ficha a propósito: es un juicio que se forma
   * viendo a la gente entrenar, y se corrige de pasada. Obligar a entrar en cada ficha
   * significaría que nadie lo mantiene al día.
   *
   * Pulsar el cactus que ya está puesto lo quita: no hay nivel cero, hay "todavía no lo
   * he valorado", y eso tiene que poder decirse.
   */
  async function ponerCactus(p:any, n:number) {
    const nuevo = p.cactus === n ? null : n
    setPacientes(ps => ps.map(x => x.id===p.id ? { ...x, cactus:nuevo } : x))
    const { error } = await supabase.from('pacientes').update({ cactus:nuevo }).eq('id', p.id)
    // Si falla se deshace: dejarlo pintado sería enseñar un dato que no está guardado.
    if (error) { setPacientes(ps => ps.map(x => x.id===p.id ? { ...x, cactus:p.cactus } : x)); alert('No se ha podido guardar: ' + error.message) }
  }

  const filtrados = pacientes.filter(p=>{
    const q = buscarD
    const matchQ = !q || contiene(`${p.nombre} ${p.apellidos}`, q) || contiene(p.nombre_clinica, q) || (p.telefono||'').includes(q)
    const bono = getBonoActual(p.id)
    const matchPago = filtroPago==='todos' || estadoPagoDe(bono)===filtroPago
    const matchEstado = filtroEstado==='todos' || p.estado===filtroEstado
    const matchTipo = filtroTipo==='todos' || p.tipo_clase===filtroTipo
    // 'sin' incluye a quien tampoco tiene bono de sesiones: es "no tiene nada".
    const matchBono = filtroBono==='todos'
      || (filtroBono==='sin' ? (!bono && sesionesDe(p.id).length===0) : bono?.tipo===filtroBono)
    // "Los que faltan" es lo que hace que la ronda se termine: recorrer cien filas con la
    // vista buscando huecos es la hoja de Excel otra vez.
    const matchRonda = !soloFaltan || !ronda || !respuestas[p.id]
    const matchNuevo = (!soloNuevos || esNuevo(p)) && (!soloRecientes || esRecienteAlta(p)) && (!soloPorAcabar || porAcabar(p))
    return matchQ && matchPago && matchTipo && matchEstado && matchBono && matchRonda && matchNuevo
  })

  /**
   * La ordenación se aplica DESPUÉS de filtrar, sobre lo que se ve.
   *
   * El bono y las citas no están en la fila del paciente: salen de otras listas, así que
   * hay que ordenarlos por el valor calculado y no por un campo de la tabla.
   */
  const COLS_ORDEN = ['nombre','cactus','estado','bono','tipo','citas','pago','reval'] as const
  const ordenados = [...filtrados].sort((a,b)=>{
    const dir = orden.asc ? 1 : -1
    const valor = (p:any) => {
      switch (orden.col) {
        // Sin cactus va al final: es "no valorado", no un cero.
        case 'cactus': return p.cactus ?? 99
        case 'estado': return p.estado || ''
        case 'bono':   return bonoLabel[getBonoActual(p.id)?.tipo] || ''
        case 'tipo':   return p.tipo_clase ? nombreTipoClase(tiposClase, p.tipo_clase) : ''
        // Sin citas va primero al ordenar ascendente: es lo que hay que mirar.
        case 'citas':  return citasPac[p.id]?.citas ?? -1
        case 'pago':   return estadoPagoDe(getBonoActual(p.id)) || ''
        // Las vencidas primero (la más antigua antes); sin fecha, al final.
        case 'reval':  return ordenReval(p.proxima_revaloracion)
        default:       return `${p.nombre} ${p.apellidos}`.toLowerCase()
      }
    }
    const va = valor(a), vb = valor(b)
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir
    // Los vacíos al final siempre, se ordene como se ordene: son ausencia de dato, no
    // un valor que compita con los demás.
    if (!va && vb) return 1
    if (va && !vb) return -1
    return String(va).localeCompare(String(vb)) * dir
  })

  // El denominador son los ACTIVOS, no todos: preguntarle el horario de septiembre a
  // alguien de baja no es una tarea pendiente, y metido en la cuenta haría que la ronda
  // no llegara nunca al final.
  const cuenta = contar(pacientes.filter(p=>p.estado==='activo'), respuestas)

  // Conteo por categoria, respetando buscador y los OTROS filtros
  function baseFiltrada(excluir: string) {
    const q = buscarD
    return pacientes.filter(p=>{
      const matchQ = !q || contiene(`${p.nombre} ${p.apellidos}`, q) || contiene(p.nombre_clinica, q) || (p.telefono||'').includes(q)
      const bono = getBonoActual(p.id)
      const matchPago = excluir==='pago' || filtroPago==='todos' || estadoPagoDe(bono)===filtroPago
      const matchEstado = excluir==='estado' || filtroEstado==='todos' || p.estado===filtroEstado
      const matchTipo = excluir==='tipo' || filtroTipo==='todos' || p.tipo_clase===filtroTipo
      const matchBono = excluir==='bono' || filtroBono==='todos' || esDeBono(p.id, filtroBono)
      const matchNuevo = excluir==='nuevo' || ((!soloNuevos || esNuevo(p)) && (!soloRecientes || esRecienteAlta(p)) && (!soloPorAcabar || porAcabar(p)))
      return matchQ && matchPago && matchEstado && matchTipo && matchBono && matchNuevo
    })
  }

  /** Cuántos nuevos hay dentro de lo que ya está filtrado por lo demás. */
  const nNuevos = baseFiltrada('nuevo').filter(esNuevo).length
  const nRecientes = baseFiltrada('nuevo').filter(esRecienteAlta).length
  const nPorAcabar = baseFiltrada('nuevo').filter(porAcabar).length

  /**
   * ¿Este paciente es de ese bono?
   *
   * Mira TODOS sus bonos activos, no solo la cuota. `getBonoActual` devuelve la cuota
   * mensual y descarta los de sesiones a propósito —no son mensualidad—, así que
   * preguntando por ella los tipos por sesiones daban cero siempre, hubiera los que
   * hubiera. Filtrar por "Bono individual 8 sesiones" no encontraba a nadie.
   */
  function esDeBono(pacienteId: string, tipo: string) {
    const suyos = bonos.filter(b => b.paciente_id === pacienteId)
    if (tipo === 'sin') return suyos.length === 0
    return suyos.some(b => b.tipo === tipo)
  }
  function nPago(f: string) {
    const base = baseFiltrada('pago')
    if (f==='todos') return base.length
    return base.filter(p=>estadoPagoDe(getBonoActual(p.id))===f).length
  }
  function nEstado(f: string) {
    const base = baseFiltrada('estado')
    if (f==='todos') return base.length
    return base.filter(p=>p.estado===f).length
  }
  function nTipo(f: string) {
    const base = baseFiltrada('tipo')
    if (f==='todos') return base.length
    return base.filter(p=>p.tipo_clase===f).length
  }
  function nBono(f: string) {
    const base = baseFiltrada('bono')
    if (f==='todos') return base.length
    return base.filter(p=>esDeBono(p.id, f)).length
  }

  return (
    <>
      {/* CABECERA · como la de la agenda.
          Antes eran tres filas de botones (pago, estado, tipo, bono…) que ocupaban media
          pantalla y casi nunca se tocan. Ahora: título, buscador, los tres atajos que sí
          se usan a diario y el resto de filtros recogidos en un icono, con su numerito
          mientras haya alguno puesto. Toda la cabecera se queda fija al hacer scroll, así
          que el buscador sigue a mano con la lista a medio bajar. */}
      {(() => {
        const ESTADOS_F: [string,string][] = [['activo','Activos'],['pausa','Pausas'],['puede_volver','Pueden volver'],['baja','Bajas'],['todos','Todos']]
        const PAGOS_F: [string,string][] = [['todos','Todos'],['pagado','Pagado'],['pendiente','Pendiente'],['impago','Impago']]
        const BONOS_F: [string,string][] = [['todos','Todos'],['sin','Sin cuota'],...bonosOpts.map(b=>[b.id,b.nombre] as [string,string])]
        const TIPOS_F: [string,string][] = [['todos','Todos'],...tiposClase.map((t:any)=>[t.valor,t.nombre] as [string,string])]
        // Lo que no está en su valor de siempre: eso es "un filtro puesto".
        const puestos: { etiqueta:string, quitar:()=>void }[] = []
        if (filtroEstado!=='activo') puestos.push({ etiqueta: ESTADOS_F.find(e=>e[0]===filtroEstado)?.[1]||filtroEstado, quitar:()=>setFiltroEstado('activo') })
        if (filtroPago!=='todos') puestos.push({ etiqueta: 'Pago: '+(PAGOS_F.find(e=>e[0]===filtroPago)?.[1]||filtroPago), quitar:()=>setFiltroPago('todos') })
        if (filtroTipo!=='todos') puestos.push({ etiqueta: TIPOS_F.find(e=>e[0]===filtroTipo)?.[1]||filtroTipo, quitar:()=>setFiltroTipo('todos') })
        if (filtroBono!=='todos') puestos.push({ etiqueta: 'Bono: '+(BONOS_F.find(e=>e[0]===filtroBono)?.[1]||filtroBono), quitar:()=>setFiltroBono('todos') })
        const grupo = (titulo:string, ops:[string,string][], valor:string, poner:(v:string)=>void, n:(v:string)=>number) => (
          <div className="pf-grupo">
            <div className="ag-pop-t">{titulo}</div>
            <div className="pf-ops">
              {ops.map(([v,l])=>(
                <button key={v} className={`pf-op ${valor===v?'on':''}`} onClick={()=>poner(v)}>{l} <b>{n(v)}</b></button>
              ))}
            </div>
          </div>
        )
        return (
          <div className="pac-cab">
            <div className="pac-cab-fila">
              <div className="ag-fecha" style={{cursor:'default'}}>
                <span className="ag-fecha-g">Pacientes</span>
                <span className="ag-fecha-p">{filtrados.length}{filtrados.length!==pacientes.length?` de ${pacientes.length}`:''}</span>
              </div>
              <div className="pac-buscar">
                <Ic name="buscar" size={15}/>
                <input placeholder="Buscar por nombre, clínica o teléfono…" value={buscar} onChange={e=>setBuscar(e.target.value)}/>
                {buscar && <button onClick={()=>setBuscar('')} title="Borrar"><Ic name="cerrar" size={13}/></button>}
              </div>
              {/* Los tres atajos de cada día. Se excluyen entre sí, como antes. */}
              <button className={`pac-atajo nuevo ${soloNuevos?'on':''}`} title={`Alta en los últimos ${DIAS_NUEVO} días`}
                onClick={()=>{setSoloNuevos(v=>!v);setSoloRecientes(false);setSoloPorAcabar(false)}}>Nuevos <b>{nNuevos}</b></button>
              <button className={`pac-atajo reciente ${soloRecientes?'on':''}`} title={`Alta hace entre ${DIAS_NUEVO + 1} días y ${DIAS_RECIENTE_ALTA / 30} meses`}
                onClick={()=>{setSoloRecientes(v=>!v);setSoloNuevos(false);setSoloPorAcabar(false)}}>Recientes <b>{nRecientes}</b></button>
              <button className={`pac-atajo acabar ${soloPorAcabar?'on':''}`} title={`Bonos con ${UMBRAL_POCAS} sesiones o menos`}
                onClick={()=>{setSoloPorAcabar(v=>!v);setSoloNuevos(false);setSoloRecientes(false)}}>Bonos por acabar <b>{nPorAcabar}</b></button>
              <div style={{position:'relative'}}>
                <button className={`ag-ic ${puestos.length>0||filtrosAbierto?'activo':''}`} onClick={()=>setFiltrosAbierto(v=>!v)} title="Filtrar por estado, pago, tipo y bono">
                  <Ic name="filtro" size={16}/>
                  {puestos.length>0 && <span className="ag-badge" style={{background:'var(--g)'}}>{puestos.length}</span>}
                </button>
                {filtrosAbierto && (
                  <>
                    <div style={{position:'fixed',inset:0,zIndex:40}} onClick={()=>setFiltrosAbierto(false)}/>
                    <div className="ag-pop pf-pop">
                      {grupo('Estado', ESTADOS_F, filtroEstado, setFiltroEstado, nEstado)}
                      {grupo('Pago', PAGOS_F, filtroPago, setFiltroPago, nPago)}
                      {grupo('Tipo de clase', TIPOS_F, filtroTipo, setFiltroTipo, nTipo)}
                      {grupo('Bono', BONOS_F, filtroBono, setFiltroBono, nBono)}
                      {puestos.length>0 && <button className="ag-pop-quitar" onClick={()=>puestos.forEach(p=>p.quitar())}>Quitar filtros</button>}
                    </div>
                  </>
                )}
              </div>
              {esDir && <Link href="/pacientes/app-varios" className="ag-nueva" style={{textDecoration:'none'}}>📱 Dar la app</Link>}
              <button className="ag-nueva" onClick={()=>setModal(true)}><Ic name="mas" size={14}/> Paciente</button>
            </div>
            {/* Lo que está filtrado, a la vista y con su × para quitarlo. Si no, se olvida
                que hay un filtro puesto y parece que faltan pacientes. */}
            {puestos.length>0 && (
              <div className="pac-puestos">
                {puestos.map(p=>(
                  <span key={p.etiqueta} className="pac-puesto">{p.etiqueta}<button onClick={p.quitar} title="Quitar"><Ic name="cerrar" size={11}/></button></span>
                ))}
              </div>
            )}
          </div>
        )
      })()}

      {/* RONDA ABIERTA · el contador es lo que hace que la tarea se acabe */}
      {ronda && (
        <div className="fila-p" style={{borderLeftColor:cuenta.pendientes===0?'var(--g)':'var(--amb)',marginBottom:10,display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
          <span style={{fontSize:13,color:'var(--n)'}}>
            <b style={{fontWeight:500}}>{ronda.nombre}</b>
            {ronda.descripcion && <span style={{color:'var(--gr)'}}> · {ronda.descripcion}</span>}
          </span>
          <span style={{fontSize:13,color:'var(--gr)'}}>
            {cuenta.pendientes===0
              ? `Preguntados los ${cuenta.total}`
              : `Faltan ${cuenta.pendientes} de ${cuenta.total}`}
            {cuenta.preguntados>0 && <> · {cuenta.preguntados} sin contestar</>}
          </span>
          <button className={`chip-sel ${soloFaltan?'on':''}`} style={{marginLeft:'auto'}}
            onClick={()=>setSoloFaltan(v=>!v)}>
            Solo los que faltan
          </button>
        </div>
      )}

      {/* LO QUE VIENE
          Bajas ya habladas con el cliente y con fecha puesta. Esto antes no
          existía en ningún sitio: quien lo hablaba se lo guardaba en la cabeza,
          y el resto se enteraba el día que la persona dejaba de aparecer. */}
      {!loading && previstos.length > 0 && (
        <div style={{background:'var(--ambl)',border:'1px solid var(--amb)',borderRadius:'var(--rl)',padding:'10px 13px',marginBottom:10}}>
          <div style={{fontSize:10,fontWeight:600,color:'#7A5800',display:'flex',alignItems:'center',gap:5,marginBottom:7}}>
            <Ic name="calendario" size={12}/>
            {previstos.length===1 ? '1 salida prevista' : `${previstos.length} salidas previstas`}
          </div>
          <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
            {previstos.map(v=>(
              <Link key={v.paciente_id} href={`/pacientes/${v.paciente_id}`}
                style={{fontSize:10,padding:'4px 10px',borderRadius:99,background:'var(--w)',border:'1px solid #E5D3A8',
                        color:'var(--n)',textDecoration:'none',whiteSpace:'nowrap'}}>
                {v.nombre} {v.apellidos}
                <span style={{color:'#8A6410',marginLeft:5,fontWeight:600}}>{textoCuando(v.dias_para)}</span>
                {v.estado_programado==='puede_volver' && <span style={{color:'var(--grl)',marginLeft:4}}>· puede volver</span>}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* TABLA */}
      {loading ? <div className="loading">Cargando pacientes...</div> : (
        <div style={{background:'var(--w)',border:'1px solid var(--bd)',borderRadius:'var(--rl)',overflow:'hidden'}}>
          <div style={{display:'grid',gridTemplateColumns:ronda?'1fr 74px 95px 100px 120px 90px 105px 150px 170px':'1fr 74px 95px 100px 120px 90px 105px 150px',background:'var(--bl)',borderBottom:'1px solid var(--bd)'}}>
            {['Paciente','Cactus','Estado','Bono','Tipo clase','Citas','Cuota actual','Revaloración',...(ronda?[ronda.nombre]:[])].map((h,i)=>{
              // La columna de la ronda no ordena: es una respuesta de este mes, no un dato
              // del paciente, y ordenar por ella descolocaría la lista cada semana.
              const col = COLS_ORDEN[i]
              const activa = col && orden.col===col
              return (
                <div key={i}
                  onClick={()=>{ if (col) setOrden(o=>({ col, asc: o.col===col ? !o.asc : true })) }}
                  style={{fontSize:9,fontWeight:500,color:activa?'var(--gd)':'var(--grl)',letterSpacing:.5,
                    textTransform:'uppercase',padding:'7px 10px',borderLeft:i>0?'1px solid var(--bd)':'none',
                    cursor:col?'pointer':'default',userSelect:'none',display:'flex',alignItems:'center',gap:4}}>
                  {h}
                  {activa && <Ic name={orden.asc?'arriba':'abajo'} size={10}/>}
                </div>
              )
            })}
          </div>
          {ordenados.length===0 && <div className="loading">Sin resultados</div>}
          {ordenados.map(p=>{
            const bono = getBonoActual(p.id)
            const pago = estadoPagoDe(bono)
            /**
             * ACABA DE LLEGAR. Se marca la fila entera, igual que los impagos.
             *
             * Si además debe dinero manda el impago: el rojo es una tarea, el verde es un
             * recordatorio. Dos fondos a la vez no se leen, y de los dos el que hay que ver
             * es el que cuesta dinero.
             */
            const nuevo = esNuevo(p)
            const reciente = !nuevo && esRecienteAlta(p)
            const fondo = pago==='impago' ? 'var(--redl)' : nuevo ? '#F3F9EE' : 'var(--w)'
            const fondoHover = pago==='impago' ? '#fce8e8' : nuevo ? '#E9F3E1' : 'var(--gl)'
            return (
              <Link key={p.id} data-guia="pac-fila" id={idFila('pacientes', p.id)} href={`/pacientes/${p.id}`} style={{textDecoration:'none',display:'grid',gridTemplateColumns:ronda?'1fr 74px 95px 100px 120px 90px 105px 150px 170px':'1fr 74px 95px 100px 120px 90px 105px 150px',borderBottom:'1px solid var(--bl)',alignItems:'center',cursor:'pointer',background:fondo,transition:'background .1s',
                // Marca lateral, no borde: un borde de verdad correría las columnas y
                // desalinearía la fila del nuevo respecto a todas las demás.
                // Reciente: solo la marca, más clara, y sin fondo. Se lee como "aún algo
                // nuevo" sin competir con los nuevos.
                boxShadow: pago==='impago' ? 'none' : nuevo ? 'inset 3px 0 0 #7C9A6B' : reciente ? 'inset 3px 0 0 #C6DBB8' : 'none'}}
                onMouseDown={()=>recordarFila(p.id)}
                onMouseOver={e=>(e.currentTarget as HTMLElement).style.background=fondoHover}
                onMouseOut={e=>(e.currentTarget as HTMLElement).style.background=fondo}>
                <div style={{padding:'8px 10px'}}>
                  <div style={{fontSize:12,fontWeight:nuevo?600:400,color:nuevo?'#3F5C31':'var(--n)',display:'flex',alignItems:'center',gap:6}}><span className="pac-av"><CaraPaciente p={p}/></span>{p.nombre} {p.apellidos}
                    {/* El distintivo va aunque la fila ya esté teñida: con el filtro de
                        nuevos puesto están todas verdes y el color deja de decir nada.
                        Además dice CUÁNDO entró, que es lo que se quiere saber. */}
                    {nuevo && (
                      <span title={`Alta el ${new Date(p.created_at).toLocaleDateString('es-ES',{day:'numeric',month:'long'})}`}
                        style={{fontSize:8,fontWeight:700,padding:'2px 7px',borderRadius:99,background:'#5B7F4A',color:'#fff',whiteSpace:'nowrap',letterSpacing:.3}}>
                        NUEVO · {new Date(p.created_at).toLocaleDateString('es-ES',{day:'numeric',month:'short'})}
                      </span>
                    )}
                    {reciente && (
                      <span title={`Alta el ${new Date(p.created_at).toLocaleDateString('es-ES',{day:'numeric',month:'long'})}`}
                        style={{fontSize:8,fontWeight:600,padding:'1px 7px',borderRadius:99,border:'1px solid #A9C79A',color:'#5B7F4A',background:'transparent',whiteSpace:'nowrap',letterSpacing:.3}}>
                        RECIENTE · {new Date(p.created_at).toLocaleDateString('es-ES',{day:'numeric',month:'short'})}
                      </span>
                    )}
                    {p.pendiente_valoracion&&<span style={{fontSize:8,fontWeight:600,padding:'2px 7px',borderRadius:99,background:'var(--ambl)',color:'#8A6410',border:'1px solid var(--amb)',whiteSpace:'nowrap'}}>Pendiente valoración</span>}</div>
                  <div style={{fontSize:9,color:'var(--grl)',marginTop:1}}>{p.nombre_clinica ? `"${p.nombre_clinica}" · ` : ''}{p.email || p.telefono || '—'}</div>
                </div>
                {/* CACTUS · la habilidad. Se pulsa directamente en la lista. */}
                <div style={{padding:'8px 6px',borderLeft:'1px solid var(--bl)',display:'flex',gap:1,alignItems:'center'}}
                  onClick={e=>{e.preventDefault();e.stopPropagation()}}>
                  {[1,2,3].map(n=>(
                    <button key={n} title={`${n} · ${CACTUS_TXT[n]}`}
                      onClick={()=>ponerCactus(p,n)}
                      style={{background:'none',border:'none',padding:2,cursor:'pointer',lineHeight:0,
                        color: (p.cactus||0) >= n ? '#7C9A6B' : 'var(--bd)'}}>
                      <Ic name="cactus" size={15}/>
                    </button>
                  ))}
                </div>
                <div style={{padding:'8px 10px',borderLeft:'1px solid var(--bl)'}}>
                  <span style={{fontSize:9,fontWeight:500,padding:'2px 8px',borderRadius:99,background:estadoBadge[p.estado]?.bg||'var(--bl)',color:estadoBadge[p.estado]?.col||'var(--gr)'}}>{estadoBadge[p.estado]?.txt||p.estado}</span>
                  {/* Cuánto hace que no viene, solo en los que pueden volver:
                      es el dato con el que se decide si toca llamarles o
                      cerrarles la ficha. En un activo no dice nada útil. */}
                  {p.estado==='puede_volver' && (() => {
                    const m = mesesDesde(ultimaClase.get(p.id))
                    const revisar = m == null || m >= MESES_HASTA_REVISAR
                    return (
                      <div style={{fontSize:8,marginTop:2,color:revisar?'var(--red)':'var(--grl)',fontWeight:revisar?600:400}}>
                        {textoDesde(ultimaClase.get(p.id))}
                      </div>
                    )
                  })()}
                  {/* SALIDA PROGRAMADA. Va debajo del estado, no en el panel de
                      arriba solamente: el panel se lee una vez y se ignora, pero
                      esta línea la ves cada vez que buscas a esa persona por
                      cualquier otro motivo. Alguien que se va el mes que viene
                      no se le renueva el bono ni se le cierra un trimestre. */}
                  {p.estado_programado && p.estado_programado_desde && (
                    <div style={{fontSize:8,marginTop:2,color:'#8A6410',fontWeight:600,whiteSpace:'nowrap'}}>
                      {p.estado_programado==='baja' ? 'baja el '
                       : p.estado_programado==='activo' ? 'vuelve el '
                       : 'lo deja el '}
                      {new Date(p.estado_programado_desde+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short'})}
                    </div>
                  )}
                  {/* RECIENTE. Quien acaba de cambiar de estado necesita que le
                      mires la ficha: si acaba de volver, ¿tiene bono?, ¿tiene
                      citas? Pasados diez días ya es uno más y la marca sobra. */}
                  {esReciente(p) && (
                    <div style={{fontSize:8,marginTop:2,color:'var(--gd)',fontWeight:600}}>reciente</div>
                  )}
                </div>
                <div style={{padding:'8px 10px',borderLeft:'1px solid var(--bl)'}}>
                  {bono ? (
                    <>
                      <span className="badge badge-g">{bonoLabel[bono.tipo]||bono.tipo}</span>
                      {/* Una cuota preparada para más adelante no es lo mismo que
                          una vigente: se ve que tiene bono, y desde cuándo. */}
                      {esFuturo(bono) && (
                        <div style={{fontSize:8,color:'var(--gd)',marginTop:2,whiteSpace:'nowrap'}}>
                          desde {MESES_CORTO[bono.mes-1]}
                        </div>
                      )}
                    </>
                  ) : (()=>{
                    const ses = sesionesDe(p.id)
                    const nSes = ses.reduce((n:number,b:any)=>n+(b.sesiones_totales||0),0)
                    const q = sesionesQuedan(p.id)
                    // LO QUE LE QUEDA, no lo que compró: es lo que dice si hay que renovar.
                    const est = q?.estado || 'ok'
                    return (
                      <>
                        {ses.length>0 && (
                          <div title={`${ses.length} bono${ses.length>1?'s':''} de sesiones`}
                            style={{fontSize:9,fontWeight:est==='ok'?500:600,padding:'2px 8px',borderRadius:99,whiteSpace:'nowrap',display:'inline-block',marginBottom:3,
                              background: est==='agotado' ? 'var(--redl)' : est==='pocas' ? 'var(--ambl)' : 'var(--gl)',
                              color: est==='agotado' ? 'var(--red)' : est==='pocas' ? '#7A5800' : 'var(--gd)',
                              border: `1px solid ${est==='agotado' ? '#F5C8C8' : est==='pocas' ? 'var(--amb)' : 'var(--gm)'}`}}>
                            {q == null ? `${nSes} sesiones` : est==='agotado' ? 'Bono agotado' : `Quedan ${q.quedan} de ${q.total}`}
                          </div>
                        )}
                        {/* AQUÍ NO SE ASIGNA. Los bonos se ponen solo desde la ficha.
                            Había dos sitios para lo mismo y cada uno leía los bonos a su
                            manera, así que se asignaban bonos encima de otros que la lista
                            no estaba viendo. Un solo sitio y se acabó.
                            La columna sigue avisando de quién no tiene: para eso está. */}
                        {ses.length===0 && (
                          <span title="No tiene cuota. Se le asigna desde su ficha."
                            style={{fontSize:9,fontWeight:500,padding:'2px 8px',borderRadius:99,background:'var(--redl)',color:'var(--red)',border:'1px solid #F5C8C8',whiteSpace:'nowrap',display:'inline-block'}}>
                            Sin cuota
                          </span>
                        )}
                      </>
                    )
                  })()}
                </div>
                {/* TIPO DE CLASE. Era la única columna en texto pelado entre chips y
                    badges, y por eso cantaba. Va como distintivo, con el icono y el color
                    del propio tipo —los mismos que usa la agenda—, para que se reconozca
                    sin leerlo. No es pulsable: el tipo se cambia en su ficha, y un chip
                    con pinta de botón que no hace nada es peor que un texto. */}
                <div style={{padding:'8px 10px',borderLeft:'1px solid var(--bl)'}}>
                  {p.tipo_clase ? (() => {
                    const col = colorTipoClase(tiposClase, p.tipo_clase)
                    const t = tiposClase.find((x:any)=>x.valor===p.tipo_clase)
                    return (
                      <span title={labelTipo(p.tipo_clase)}
                        style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:10,fontWeight:600,
                          padding:'3px 9px',borderRadius:99,whiteSpace:'nowrap',
                          background:col+'1A',color:col}}>
                        <Ic name={iconTipoClase(p.tipo_clase, t?.icono)} size={11}/>
                        {labelTipo(p.tipo_clase)}
                      </span>
                    )
                  })() : <span style={{fontSize:11,color:'var(--grl)'}}>—</span>}
                </div>
                {/* CITAS POR DELANTE / DE ESAS, CUÁNTAS LLEVAN SESIÓN.
                    Sale de las citas, no de un contador guardado: cambiar, cancelar o
                    anular una cita lo recalcula solo. En pausa y en baja no se avisa:
                    quien está en pausa no se ha quedado sin citas. */}
                <div style={{padding:'8px 10px',borderLeft:'1px solid var(--bl)'}}>
                  {(() => {
                    if (p.estado!=='activo') return <span style={{fontSize:11,color:'var(--bm)'}}>—</span>
                    const c = citasPac[p.id]
                    if (!c || c.citas===0) return <span title="No tiene ninguna cita por delante" style={{fontSize:9,fontWeight:600,padding:'2px 8px',borderRadius:99,background:'var(--redl)',color:'var(--red)',border:'1px solid #F5C8C8',whiteSpace:'nowrap'}}>Sin citas</span>
                    const pocas = c.citas<=CITAS_POCAS
                    return (
                      <span title={`${c.citas} citas por delante · ${c.conSesion} con sesión asignada`}
                        style={{fontSize:11,fontWeight:500,padding:'2px 8px',borderRadius:99,whiteSpace:'nowrap',
                          background:pocas?'var(--redl)':'var(--bl)',color:pocas?'var(--red)':'var(--gr)',
                          border:`1px solid ${pocas?'#F5C8C8':'var(--bd)'}`}}>
                        {c.citas}/{c.conSesion}
                      </span>
                    )
                  })()}
                </div>
                <div style={{padding:'8px 10px',borderLeft:'1px solid var(--bl)'}}>
                  {bono ? (
                    <button className={`chip-ed ${pago==='impago'?'chip-ed-r':pago==='pendiente'?'chip-ed-a':''}`} title="Cambiar el estado de pago"
                      onClick={e=>{e.preventDefault();e.stopPropagation();if(!esDir)return;const r=(e.currentTarget as HTMLElement).getBoundingClientRect();setMenuPago({ bono, paciente:p, x:r.left, y:r.bottom+4 })}}>
                      {pagoLabel[pago]||'—'} <Ic name="abajo" size={12}/>
                    </button>
                  ) : (
                    <span style={{fontSize:11,color:'var(--grl)'}}>Sin cuota</span>
                  )}
                </div>
                {/* PRÓXIMA REVALORACIÓN: rojo vencida, naranja en 7 días, verde con fecha, gris sin fecha.
                    Tocar la cambia. Ver lib/revaloracion. */}
                <div style={{padding:'8px 10px',borderLeft:'1px solid var(--bl)'}}>
                  {(() => {
                    const est = estadoReval(p.proxima_revaloracion), c = COLOR_REVAL[est]
                    return (<>
                      <button type="button" title={p.proxima_revaloracion ? 'Próxima revaloración. Tocar para cambiarla' : 'Sin fecha de revaloración. Tocar para ponerla'}
                        onClick={e=>{e.preventDefault();e.stopPropagation();const r=(e.currentTarget as HTMLElement).getBoundingClientRect();setMenuReval({ paciente:p, x:Math.min(r.left, window.innerWidth-560), y:r.bottom+4 })}}
                        style={{fontSize:11,fontWeight:600,padding:'3px 9px',borderRadius:99,border:0,cursor:'pointer',whiteSpace:'nowrap',background:c.bg,color:c.fg,fontFamily:'inherit'}}>
                        {textoReval(p.proxima_revaloracion)}
                      </button>
                      {p.reval_pendiente && <span title={'Quedó pendiente: ' + p.reval_pendiente} style={{marginLeft:4,fontSize:11,fontWeight:700,padding:'3px 8px',borderRadius:99,background:'#FDEBD3',color:'#A15C00',whiteSpace:'nowrap'}}>! falta</span>}
                    </>)
                  })()}
                </div>
                {ronda && (()=>{
                  const r = respuestas[p.id]
                  // Cada estado, su propio relleno. Ver `.chip-rd-*` en globals.css.
                  const cls = r?.estado==='respondido' ? 'chip-rd-ok'
                    : r?.estado==='preguntado' ? 'chip-rd-esp'
                    : r?.estado==='no_procede' ? 'chip-rd-no'
                    : 'chip-ed-n'
                  return (
                    <div style={{padding:'6px 8px',borderLeft:'1px solid var(--bl)',minWidth:0}}>
                      <button className={`chip-ed chip-rd ${cls}`}
                        title={r?.respuesta || 'Marcar y anotar lo que diga'}
                        onClick={e=>{e.preventDefault();e.stopPropagation()
                          const b=(e.currentTarget as HTMLElement).getBoundingClientRect()
                          // Se guardan los DOS bordes del botón. El panel se pinta debajo si
                          // cabe y encima si no, y eso solo se puede decidir al pintarlo.
                          setEditRonda({ paciente:p, estado:r?.estado||null, texto:r?.respuesta||'', x:Math.min(b.left, window.innerWidth-300), y:b.bottom+4, yTop:b.top })}}>
                        {/* El icono dice el estado aunque el texto sea la respuesta
                            escrita: con una respuesta larga, "respondido" desaparecía. */}
                        <Ic name={r?.estado==='respondido' ? 'check'
                          : r?.estado==='preguntado' ? 'reloj'
                          : r?.estado==='no_procede' ? 'cerrar' : 'mas'} size={11}/>
                        <span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                          {r?.respuesta ? r.respuesta
                            : r?.estado==='respondido' ? 'Respondido'
                            : r?.estado==='preguntado' ? 'Sin contestar'
                            : r?.estado==='no_procede' ? 'No procede'
                            : 'Pendiente'}
                        </span>
                      </button>
                    </div>
                  )
                })()}
              </Link>
            )
          })}
        </div>
      )}

      {/* MARCAR EN LA RONDA · junto a la fila, no en un modal a pantalla completa:
          se marcan cien seguidos y abrir y cerrar un modal cada vez cansa a los diez. */}
      {editRonda && ronda && (()=>{
        /**
         * EL PANEL TIENE QUE CABER EN LA PANTALLA.
         *
         * Se pintaba en `position:fixed` con el borde inferior del botón como `top`, sin
         * ningún límite. En las últimas filas de la tabla eso lo dejaba por debajo del
         * borde de la ventana, y como es fijo no hay scroll que lo alcance: el panel
         * existía, tapaba el clic de fondo y no había forma de verlo ni de cerrarlo salvo
         * pulsando fuera a ciegas. La `x` sí estaba acotada desde el principio; la `y` no.
         *
         * Si no cabe debajo del botón, se pinta encima. Y en cualquier caso se le pone un
         * alto máximo con scroll propio, para que ni con una pantalla muy baja quede algo
         * fuera de alcance.
         */
        const alto = typeof window !== 'undefined' ? window.innerHeight : 800
        const ESTIMADO = 300
        const cabeDebajo = alto - editRonda.y >= ESTIMADO
        const arriba = !cabeDebajo && editRonda.yTop > alto - editRonda.y
        const top = arriba ? Math.max(8, editRonda.yTop - Math.min(ESTIMADO, editRonda.yTop - 12)) : editRonda.y
        const maxAlto = arriba ? editRonda.yTop - 12 : alto - editRonda.y - 12
        return (
        <>
          <div onClick={()=>setEditRonda(null)} style={{position:'fixed',inset:0,zIndex:60}}/>
          <div style={{position:'fixed',left:editRonda.x,top,zIndex:61,width:288,maxHeight:Math.max(160,maxAlto),overflowY:'auto',background:'var(--w)',border:'1px solid var(--bd)',borderRadius:'var(--rl)',boxShadow:'var(--sh-md)',padding:'11px 12px'}}>
            <div style={{fontSize:13,color:'var(--n)',marginBottom:8}}>
              {editRonda.paciente.nombre} {editRonda.paciente.apellidos}
            </div>
            <div style={{display:'flex',gap:4,flexWrap:'wrap',marginBottom:8}}>
              {ESTADOS_RONDA.map(e=>(
                <button key={e.id} className={`chip-sel ${editRonda.estado===e.id?'on':''}`} title={e.ayuda}
                  onClick={()=>setEditRonda((p:any)=>({...p,estado:p.estado===e.id?null:e.id}))}>
                  {e.nombre}
                </button>
              ))}
            </div>
            <textarea className="input" value={editRonda.texto} autoFocus
              onChange={e=>setEditRonda((p:any)=>({...p,texto:e.target.value}))}
              placeholder="Lo que te dijo. Ej: martes y jueves a las 19"
              style={{minHeight:52,fontSize:13}}/>
            <div style={{display:'flex',gap:6,alignItems:'center',marginTop:8}}>
              {editRonda.estado && (
                <button className="btn btn-t btn-sm" title="Vuelve a pendiente"
                  onClick={async()=>{await marcarEnRonda(editRonda.paciente.id,null);setEditRonda(null)}}>
                  Quitar
                </button>
              )}
              <button className="btn btn-t btn-sm" style={{marginLeft:'auto'}} onClick={()=>setEditRonda(null)}>Cancelar</button>
              <button className="btn btn-p btn-sm" onClick={async()=>{
                // Escribir la respuesta ya significa que contestó: obligar a marcar
                // además el estado sería pedir dos clics para decir una sola cosa.
                const estado = editRonda.texto.trim() ? 'respondido' : (editRonda.estado || 'preguntado')
                await marcarEnRonda(editRonda.paciente.id, estado, editRonda.texto.trim())
                setEditRonda(null)
              }}>Guardar</button>
            </div>
          </div>
        </>
        )
      })()}

      {/* MODAL NUEVO PACIENTE */}
      {modal && (
        <div className="modal-bg" onClick={e=>{if(e.target===e.currentTarget)setModal(false)}}>
          <div className="modal">
            <div className="modal-title">Nuevo paciente<button className="modal-close" onClick={()=>setModal(false)}>✕</button></div>
            <div style={{fontSize:10,color:'var(--grl)',marginBottom:14,fontWeight:300}}>Los campos marcados son obligatorios</div>
            <div className="g2">
              <div className="field"><label>Nombre *</label><input className="input" value={nuevo.nombre} onChange={e=>setNuevo(p=>({...p,nombre:e.target.value}))} placeholder="Nombre"/></div>
              <div className="field"><label>Apellidos *</label><input className="input" value={nuevo.apellidos} onChange={e=>setNuevo(p=>({...p,apellidos:e.target.value}))} placeholder="Apellidos"/></div>
              <div className="field"><label>Nombre en clínica</label><input className="input" value={nuevo.nombre_clinica||''} onChange={e=>setNuevo(p=>({...p,nombre_clinica:e.target.value}))} placeholder="ej. Manu (nombre corto)"/></div>
              <div className="field"><label>Teléfono</label><input className="input" value={nuevo.telefono} onChange={e=>setNuevo(p=>({...p,telefono:e.target.value}))} placeholder="+34 600 000 000"/></div>
              <div className="field"><label>Email</label><input className="input" type="email" value={nuevo.email} onChange={e=>setNuevo(p=>({...p,email:e.target.value}))} placeholder="correo@email.com"/></div>
              <div className="field"><label>DNI</label><input className="input" value={nuevo.dni} onChange={e=>setNuevo(p=>({...p,dni:e.target.value}))} placeholder="12345678A"/></div>
              <div className="field"><label>Fecha nacimiento</label><input className="input" type="date" value={nuevo.fecha_nacimiento} onChange={e=>setNuevo(p=>({...p,fecha_nacimiento:e.target.value}))}/></div>
              <div className="field"><label>Altura (cm)</label><input className="input" type="number" value={nuevo.altura_cm} onChange={e=>setNuevo(p=>({...p,altura_cm:e.target.value}))} placeholder="170"/></div>
              <div className="field"><label>Peso (kg)</label><input className="input" type="number" value={nuevo.peso_kg} onChange={e=>setNuevo(p=>({...p,peso_kg:e.target.value}))} placeholder="70"/></div>
            </div>
            <div className="field"><label>Tipo de clase</label>
              <select className="input" value={nuevo.tipo_clase} onChange={e=>setNuevo(p=>({...p,tipo_clase:e.target.value}))}>
                {tiposClase.map((t:any)=><option key={t.valor} value={t.valor}>{t.nombre}</option>)}
              </select>
            </div>
            <div style={{display:'flex',gap:8,marginTop:8}}>
              <button className="btn btn-d btn-sm" onClick={()=>setModal(false)}>Cancelar</button>
              <div style={{flex:1}}/>
              <button className="btn btn-p" onClick={crearPaciente}>✓ Crear paciente</button>
            </div>
          </div>
        </div>
      )}

      {/* MENU ESTADO DE PAGO
          "Pagado" ya no se escribe aquí: cobrar es emitir una factura, y eso
          solo puede pasar por un sitio. El menú abre el mismo modal de cobro que
          usa el pilar Cobros. Lo que sí se decide aquí es el juicio sobre lo que
          sigue sin pagarse: pendiente o impago. */}
      {menuReval && (
        <>
          <div style={{position:'fixed',inset:0,zIndex:59}} onClick={()=>setMenuReval(null)}/>
          <div className="menu-flot" style={{left:Math.max(8,menuReval.x),top:menuReval.y,padding:'12px 14px',maxWidth:560}}>
            <ProximaRevaloracion titulo={`Revaloración · ${menuReval.paciente.nombre}`} ayuda=""
              valor={menuReval.paciente.proxima_revaloracion || undefined}
              pendiente={menuReval.paciente.reval_pendiente ?? null}
              onPendiente={v => {
                const m = menuReval
                setMenuReval({ ...m, paciente: { ...m.paciente, reval_pendiente: v } })
                setPacientes((ps:any[]) => ps.map(x => x.id === m.paciente.id ? { ...x, reval_pendiente: v } : x))
                clearTimeout((window as any).__tPend); (window as any).__tPend = setTimeout(() => {
                  supabase.from('pacientes').update({ reval_pendiente: v && v.trim() ? v.trim() : null }).eq('id', m.paciente.id).then(({ error }) => { if (error) alert('No se ha guardado: ' + error.message) })
                }, 600)
              }}
              onCambio={async v => {
                if (v === undefined) return
                const m = menuReval; setMenuReval(null)
                const { error } = await supabase.from('pacientes').update({ proxima_revaloracion: v || null }).eq('id', m.paciente.id)
                if (error) { alert('No se ha guardado: ' + error.message); return }
                setPacientes((ps:any[]) => ps.map(x => x.id === m.paciente.id ? { ...x, proxima_revaloracion: v || null } : x))
              }}/>
          </div>
        </>
      )}
      {menuPago && (
        <>
          <div style={{position:'fixed',inset:0,zIndex:59}} onClick={()=>setMenuPago(null)}/>
          <div className="menu-flot" style={{left:menuPago.x,top:menuPago.y}}>
            <button className="menu-it" onClick={()=>{
              const m = menuPago; setMenuPago(null)
              setCobrando({ paciente: m.paciente, bono: m.bono })
            }}>
              <span style={{width:7,height:7,borderRadius:'50%',background:pagoDot['pagado'],flexShrink:0}}/>
              Cobrar y facturar…
            </button>
            {['pendiente','impago'].map(v=>(
              <button key={v} className="menu-it" onClick={async()=>{
                const b = menuPago.bono; setMenuPago(null)
                const r = await cambiarEstadoPago(b, v)
                if (!r.ok) { alert('Error: ' + r.error); return }
                cargar()
              }}>
                <span style={{width:7,height:7,borderRadius:'50%',background:pagoDot[v],flexShrink:0}}/>
                {pagoLabel[v]}
                {menuPago.bono?.estado_pago===v && <span style={{marginLeft:'auto',color:'var(--g)',display:'inline-flex'}}><Ic name="check" size={13}/></span>}
              </button>
            ))}
          </div>
        </>
      )}

      {cobrando && (
        <ModalCobro
          paciente={cobrando.paciente}
          bono={cobrando.bono}
          planes={planes}
          descuentos={descuentos}
          onCerrar={()=>setCobrando(null)}
          onEmitida={r=>{ alert(`Factura ${r.serie}/${String(r.numero).padStart(4,'0')} emitida.`); cargar() }}
        />
      )}
    </>
  )
}
