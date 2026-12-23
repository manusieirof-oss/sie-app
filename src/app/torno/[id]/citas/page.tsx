'use client'
import CaraPaciente from '@/components/CaraPaciente'
import ImagenEjercicio from '@/components/ImagenEjercicio'
import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import HorarioFavorito from '@/app/pacientes/[id]/components/HorarioFavorito'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { hoyISO } from '@/lib/fechas'
import { cargarSistema, sistemasDePaciente, tramos } from '@/lib/sistemas'
import { registrarSesion } from '@/lib/sesiones'
import { encargoDe, type Encargo } from '@/lib/asignarCita'
import { registrarCambio } from '@/lib/cambioSesion'
import { abrirEvaluacion, moverEvaluacion } from '@/lib/evaluaciones'
import MonedaObjetivo from '@/components/MonedaObjetivo'
import PiezaTorno, { FilaPieza } from './PiezaTorno'
import { repartoVacio, type EstadoReparto } from './RepartirPanel'
import PasosProgramar, { CSS_PASOS } from './PasosProgramar'
import { ModalQuitar, ModalFuerza } from './QuitarYFuerza'
import { planReparto, diaSemana, seguirAlternando } from '@/lib/repartir'
import { coloresDelPaciente } from '@/lib/coloresSesion'
import { avisarGuia } from '@/lib/guiaEventos'
import ModalEditarSesion from '@/app/entrenamiento/components/ModalEditarSesion'
import { traerTodo } from '@/lib/paginar'
import { usePuede } from '@/lib/permisos'

// ---------------------------------------------------------------------------
// PONERLO EN SUS CITAS
//
// Lo último del torno: lo programado se engancha a sus citas y queda listo. Un
// calendario grande con sus citas por delante y, arriba, sus sesiones como fichas
// de color. Dos formas, que se mezclan:
//
//   - A MANO: tocas una ficha (es el pincel) y tocas citas. Tocar una cita que ya
//     tiene esa sesión la vacía.
//   - REPARTIR: eliges una o varias sesiones (rotan en el orden en que las tocas),
//     cada cuántas citas y hasta cuándo. Se pinta en el calendario y se corrige a
//     mano antes de confirmar.
//
// Si es un ciclo, cada sesión solo cae en las citas de las fechas de su fase: la
// sesión de la fase 2 no puede acabar en un día de la fase 1.
//
// Nada se escribe hasta "Confirmar": se cambian de golpe solo las citas tocadas.
// ---------------------------------------------------------------------------

type Cita = { id: string, fecha: string, hora: string | null, sala: string | null, sesion_id: string | null }
type Ses = { id: string, nombre: string, color: string, desde: string | null, hasta: string | null, fase?: string, ciclo?: string, partes?: any[], objs?: any[] }
/**
 * UNA EVALUACIÓN POR PONER: al empezar o al salir de una fase de un ciclo.
 * `cita` es la que tiene ahora en la base; lo que se ve sale de `evalPlan`.
 */
type Ev = { key: string, asig: string, fase: string, faseNombre: string, momento: 'inicial' | 'final', ciclo: string, color: string,
  desde: string | null, hasta: string | null, existente: string | null, cita: string | null,
  /** Las sesiones de esa fase: sus citas son donde tiene sentido evaluar. */
  sesiones: string[],
  /** Los tests de "Cómo se evalúa" de los objetivos de la fase, con su foto y qué ítem se mira. */
  tests: { id: string, nombre: string, imagen: string, items: string[] }[] }
type Ciclo = { id: string, nombre: string, color: string, asig?: string | null, fases: { id?: string, nombre: string, desde: string | null, hasta: string | null, sesiones: string[], objetivos?: string[] }[] }

const COLORES = ['#5A969E', '#C9A84C', '#B0708C', '#6E8FC7', '#7C9A6B', '#C77F5A', '#8A7CC7', '#4F9C8A']
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const corta = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

export default function CitasTorno({ params }: { params: { id: string } }) {
  const router = useRouter()
  const pid = params.id
  // useSearchParams y no window.location: al llegar navegando, en el primer render
  // la dirección todavía es la de antes, y salía sin ninguna sesión.
  const sp = useSearchParams()
  const q = { ses: (sp.get('ses') || '').split(',').filter(Boolean), sis: (sp.get('sis') || '').split(',').filter(Boolean) }
  /* MONTAR DESDE AQUÍ. Para hacerle una sesión había que salir de esta pantalla, ir al
     torno y volver. Ahora los tres caminos salen desde aquí y vuelven aquí: con sus datos
     (mapa de calor) y por objetivos llevan su «desde=citas»; el libre abre el editor
     encima y la sesión nueva entra en la lista de esta pantalla para ponerla en sus citas. */
  const editaPlan = usePuede()('editar_plan')
  const [libre, setLibre] = useState<any | null>(null)
  const [bibLibre, setBibLibre] = useState<{ ejs: any[], ets: any[] }>({ ejs: [], ets: [] })
  async function abrirLibre() {
    if (!bibLibre.ejs.length) {
      const [{ filas }, { data: ets }] = await Promise.all([
        traerTodo((d, h) => supabase.from('ejercicios').select('*').order('nombre').order('id').range(d, h)),
        supabase.from('etiquetas').select('*').order('categoria').order('nombre'),
      ])
      setBibLibre({ ejs: filas || [], ets: ets || [] })
    }
    const f = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
    setLibre({ paciente_id: pid, nombre: `Sesión ${nombre || ''} · ${f}`.replace('  ', ' ').trim(), descripcion: '', partes: [{ nombre: 'Parte 1', ejercicios: [] }] })
  }
  function irAMontar(destino: string) {
    if (cambios.length > 0 && !confirm(`Hay ${cambios.length} cambios sin confirmar. ¿Salir sin guardarlos?`)) return
    router.push(destino)
  }
  const [nombre, setNombre] = useState('')
  const [citas, setCitas] = useState<Cita[]>([])
  const [sesiones, setSesiones] = useState<Ses[]>([])
  const [ciclos, setCiclos] = useState<Ciclo[]>([])
  /** El cuadrado abierto (grande, con lo que lleva dentro): 's:<id>' o 'c:<id>'. */
  const [abierto, setAbierto] = useState<string | null>(null)
  // LAS EVALUACIONES: se ponen igual que las sesiones, tocando su cuadrado y luego la cita.
  const [evals, setEvals] = useState<Ev[]>([])
  const [evalPlan, setEvalPlan] = useState<Record<string, string | null>>({})
  const [pincelEval, setPincelEval] = useState<string | null>(null)
  // La información abierta se cierra al tocar fuera o con Escape: antes no había forma.
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!(e.target as HTMLElement)?.closest?.('.tc-sq-w')) setAbierto(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(null) }
    document.addEventListener('mousedown', fuera); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])
  const [otras, setOtras] = useState<Record<string, string>>({})
  /**
   * LAS SESIONES CON CANDADO (fuerza en grupo). Repartir no las pisa nunca, ni con
   * "pisar" marcado: eran las que se cargaba asignar desde la ficha. A mano, con el
   * pincel, sí se pueden cambiar: tocar una cita concreta es querer cambiarla.
   */
  const [fijas, setFijas] = useState<Set<string>>(new Set())
  const [estrellas, setEstrellas] = useState<Set<string>>(new Set())
  /**
   * EL ENCARGO: se llega desde la agenda o el taller a poner la sesión de UNA cita.
   * Esa cita sale marcada y, si viene sesión elegida (de la biblioteca), ya puesta.
   * Al confirmar se vuelve a donde se estaba, y si era un cambio en la sala se apunta
   * el motivo, que se preguntó allí antes de salir.
   */
  const [encargo, setEncargo] = useState<Encargo | null>(null)
  /**
   * LO QUE SE VE = lo que ya tenía + lo último pintado + lo tocado a mano.
   * Antes "Pintar" escribía encima del plan, así que la segunda vez partía de la
   * primera y no se podía probar otra combinación. Ahora cada "Pintar" sale de lo
   * que había, y lo tocado a mano se respeta encima.
   */
  const [pintado, setPintado] = useState<Record<string, string | null>>({})
  const [aMano, setAMano] = useState<Record<string, string | null>>({})
  const [pincel, setPincel] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  // La pieza que se ve al programar: girando mientras guarda, y luego sus citas.
  const [pieza, setPieza] = useState<{ estado: 'girando' | 'lista' | 'error', error?: string, filas: FilaPieza[] } | null>(null)
  // Repartir
  // Repartir: por día, alternando o por bloques. Ver RepartirPanel y lib/repartir.
  const [rep, setRep] = useState<EstadoReparto>(repartoVacio())
  /** Las sesiones elegidas para repartir, en el orden en que se tocan sus fichas. */
  const [rot, setRot] = useState<string[]>([])
  /* EL PLAN QUE SE QUEDA (sql/plan-reparto.sql). Lo último que se pintó con «Pintar» se
     guarda al Programar como la regla del paciente: las citas que se creen después cogen
     su sesión solas, sin tener que volver aquí cada semana. */
  const [ultimoReparto, setUltimoReparto] = useState<any>(null)
  const [planGuardado, setPlanGuardado] = useState<any>(null)
  const [modal, setModal] = useState<null | 'quitar' | 'fuerza'>(null)
  /* LO QUE HIZO: las citas del mes pasado y de este mes hasta ayer, con la sesión que
     llevaban y si vino. Se ven en el calendario (el mes pasado a la izquierda, este en el
     centro) para decidir qué le toca sin ir a la ficha. */
  const [pasadas, setPasadas] = useState<{ id: string, fecha: string, hora: string | null, estado: string | null, sesion_id: string | null, nombre: string | null }[]>([])
  useEffect(() => {
    const d = new Date(); const ini = new Date(d.getFullYear(), d.getMonth() - 1, 1)
    const desde = `${ini.getFullYear()}-${String(ini.getMonth() + 1).padStart(2, '0')}-01`
    supabase.from('citas').select('id,fecha,hora,estado,sesion_id,sesiones:sesion_id(nombre)').eq('paciente_id', pid)
      .gte('fecha', desde).lt('fecha', hoyISO()).neq('estado', 'cancelada').order('fecha').order('hora')
      .then(({ data }) => setPasadas((data || []).map((c: any) => ({ id: c.id, fecha: c.fecha, hora: c.hora, estado: c.estado, sesion_id: c.sesion_id,
        nombre: (Array.isArray(c.sesiones) ? c.sesiones[0] : c.sesiones)?.nombre || null }))))
  }, [pid])
  useEffect(() => {
    supabase.from('reparto_paciente').select('*').eq('paciente_id', pid).maybeSingle().then(({ data }) => setPlanGuardado(data || null))
  }, [pid])

  useEffect(() => { cargar() }, [sp.toString(), pid]) // eslint-disable-line react-hooks/exhaustive-deps

  /* DE UN PACIENTE A OTRO sin salir de aquí: flechas y buscador con los activos (y en
     pausa), por nombre. Si hay cambios sin confirmar, se pregunta antes. */
  const [tipoClase, setTipoClase] = useState<string | null>(null)
  const [pacientes, setPacientes] = useState<{ id: string, nombre: string, completo: string, foto: string | null }[]>([])
  const [buscandoPac, setBuscandoPac] = useState(false)
  const [buscaPac, setBuscaPac] = useState('')
  useEffect(() => {
    /* CON FOTO Y NOMBRE ENTERO: con el de la clínica solo, dos «Juan» no se distinguían. */
    supabase.from('pacientes').select('id,nombre,apellidos,nombre_clinica,foto_url').in('estado', ['activo', 'pausa']).then(({ data }) =>
      setPacientes((data || []).map((x: any) => ({ id: x.id, nombre: (x.nombre_clinica || `${x.nombre || ''} ${x.apellidos || ''}`).trim(),
        completo: `${x.nombre || ''} ${x.apellidos || ''}`.trim(), foto: x.foto_url || null }))
        .sort((a, b) => a.completo.localeCompare(b.completo, 'es'))))
  }, [])
  const iPac = pacientes.findIndex(x => x.id === pid)
  const cara = (x: { foto: string | null, completo: string } | undefined, tam = 28) => (
    <span style={{ width: tam, height: tam, borderRadius: '50%', flexShrink: 0, overflow: 'hidden', background: 'var(--gl)', color: 'var(--gd)',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: tam * .42, fontWeight: 600 }}>
      {/* foto_url guarda la RUTA del almacén privado, no una URL: se usaba tal cual en el
          <img> y salía rota. CaraPaciente pide la URL firmada (y pone iniciales si falla). */}
      <CaraPaciente p={{ foto_url: x?.foto, nombre: (x?.completo || '?').split(' ')[0], apellidos: (x?.completo || '').split(' ').slice(1).join(' ') }}/>
    </span>)
  const txtPac = (x: { nombre: string, completo: string } | undefined) => x ? (x.completo && x.completo !== x.nombre ? `${x.completo} (${x.nombre})` : x.nombre) : ''
  function irAPaciente(id: string | undefined) {
    if (!id || id === pid) return
    if (cambios.length > 0 && !confirm(`Hay ${cambios.length} cambios sin confirmar en ${nombre}. ¿Salir sin guardarlos?`)) return
    setBuscandoPac(false); setBuscaPac('')
    router.push(`/torno/${id}/citas`)
  }

  async function cargar() {
    const hoy = hoyISO()
    const [{ data: p }, { data: cs }] = await Promise.all([
      supabase.from('pacientes').select('nombre,apellidos,nombre_clinica,tipo_clase').eq('id', pid).maybeSingle(),
      supabase.from('citas').select('id,fecha,hora,sala,sesion_id,sesion_auto,estado').eq('paciente_id', pid)
        .gte('fecha', hoy).neq('estado', 'cancelada').order('fecha').order('hora'),
    ])
    setNombre((p?.nombre_clinica || `${p?.nombre || ''} ${p?.apellidos || ''}`).trim())
    setTipoClase((p as any)?.tipo_clase || null)
    // DESDE AHORA, NO DESDE HOY: si tuvo clase esta mañana y se programa por la tarde,
    // esa clase ya pasó (o ya está marcada como hecha o falta) y no se reparte.
    // PERO LA CLASE EN CURSO SÍ: se le pone la sesión en plena sala, cuando su hora ya ha
    // empezado. Por eso cuentan las de hoy que empezaron hace menos de una hora, y
    // siempre la cita desde la que se viene (taller o agenda), aunque sea de esta mañana:
    // es justo la que se ha pedido programar.
    const ahora = new Date(Date.now() - 60 * 60000), hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
    const pedidaCita = encargoDe(new URLSearchParams(sp.toString()))?.citaId
    setCitas(((cs || []) as any[]).filter(c => c.fecha > hoy || c.id === pedidaCita
      || (c.estado === 'programada' && (ahora.getDate() !== new Date().getDate() || String(c.hora || '').slice(0, 5) > hhmm))) as Cita[])

    // El color de cada sesión, el mismo que en la ficha (lib/coloresSesion).
    const colorSes = await coloresDelPaciente(pid)
    // Las sesiones: las de la URL, o las del ciclo con las fechas de su fase.
    let lista: Ses[] = []
    const cics: Ciclo[] = []
    let k = 0
    // Los ciclos, con las fechas de cada fase.
    if (q.sis.length) {
      const asig = await sistemasDePaciente(pid)
      for (const sisId of q.sis) {
        const sis = await cargarSistema(sisId)
        const a = asig.find(x => x.sistema_id === sisId)
        if (sis && a) (sis as any)._asig = a.id
        const tr = sis && a ? tramos(sis, a) : []
        const ids = (sis?.fases || []).flatMap(f => f.sesiones || [])
        const { data: ss } = ids.length ? await supabase.from('sesiones').select('id,nombre,partes,sesiones_objetivos(objetivos(id,nombre,imagen_url))').in('id', ids) : { data: [] as any[] }
        if (sis) cics.push({ id: sis.id, nombre: sis.nombre, color: sis.color || '#5A969E', asig: (sis as any)._asig || null, fases: (sis.fases || []).map(f => { const t = tr.find(x => x.fase.id === f.id); return { id: f.id, nombre: f.nombre, desde: t?.desde || null, hasta: t?.hasta || null, sesiones: f.sesiones || [], objetivos: f.objetivos || [] } }) })
        ;(sis?.fases || []).forEach(f => {
          const t = tr.find(x => x.fase.id === f.id)
          ;(f.sesiones || []).forEach(sid => {
            const s = (ss || []).find((x: any) => x.id === sid)
            if (s) lista.push({ id: s.id, nombre: s.nombre, color: colorSes[s.id] || COLORES[k++ % COLORES.length], desde: t?.desde || null, hasta: t?.hasta || null, fase: f.nombre, ciclo: sisId, partes: s.partes || [], objs: (s.sesiones_objetivos || []).map((r: any) => r.objetivos).filter(Boolean) })
          })
        })
      }
    }
    // Las sesiones sueltas.
    if (q.ses.length) {
      const { data: ss } = await supabase.from('sesiones').select('id,nombre,partes,sesiones_objetivos(objetivos(id,nombre,imagen_url))').in('id', q.ses)
      q.ses.forEach(id => {
        const s = (ss || []).find((x: any) => x.id === id)
        if (s) lista.push({ id, nombre: s.nombre, color: colorSes[s.id] || COLORES[k++ % COLORES.length], desde: null, hasta: null, partes: s.partes || [], objs: (s.sesiones_objetivos || []).map((r: any) => r.objetivos).filter(Boolean) })
      })
    }
    /**
     * SIN NADA EN LA DIRECCIÓN: las sesiones del paciente.
     *
     * Esta pantalla es la única forma de poner sesiones en citas. Desde el torno llega
     * con las que se acaban de programar; desde la ficha, la agenda o el taller llega
     * sin ninguna, y entonces se ofrecen las que tiene el paciente (las finalizadas
     * no, que ya dieron paso a otra).
     */
    if (!q.ses.length && !q.sis.length) {
      const { data: ss } = await supabase.from('sesiones').select('*, sesiones_objetivos(objetivos(id,nombre,imagen_url))')
        .eq('paciente_id', pid).order('created_at', { ascending: false })
      ;(ss || []).filter((x: any) => !x.finalizada_en).forEach((x: any) => {
        lista.push({ id: x.id, nombre: x.nombre, color: colorSes[x.id] || COLORES[k++ % COLORES.length], desde: null, hasta: null, partes: x.partes || [],
          objs: (x.sesiones_objetivos || []).map((r: any) => r.objetivos).filter(Boolean) })
      })
    }
    setSesiones(lista)
    setCiclos(cics)

    // Cuáles llevan candado, de las que se ofrecen y de las que ya están en sus citas.
    // Sin la columna `fija` (falta el SQL) la consulta falla y ninguna lo lleva.
    const idsF = Array.from(new Set([...lista.map(x => x.id), ...(cs || []).map((c: any) => c.sesion_id).filter(Boolean)]))
    if (idsF.length) {
      const { data: fj, error: efj } = await supabase.from('sesiones').select('id,fija,finalizada_en').in('id', idsF)
      // Una finalizada ya no manda en sus citas: su candado no cuenta.
      setFijas(new Set(efj ? [] : (fj || []).filter((x: any) => x.fija && !x.finalizada_en).map((x: any) => x.id)))
      // Cuáles son estrella (aparte: sin la columna, falla solo esto).
      supabase.from('sesiones').select('id,estrella').in('id', idsF).then(({ data: es, error: ees }) =>
        setEstrellas(new Set(ees ? [] : (es || []).filter((x: any) => x.estrella).map((x: any) => x.id))))
      // CITAS CON UNA SESIÓN QUE YA NO ESTÁ (borrada o finalizada): se tratan como vacías.
      // Antes contaban como «otra sesión» y no se dejaban pintar: parecían tener candado.
      if (!efj) {
        const vivas = new Set((fj || []).filter((x: any) => !x.finalizada_en).map((x: any) => x.id))
        setCitas(cc => cc.map(c => c.sesion_id && !vivas.has(c.sesion_id) ? { ...c, sesion_id: null } : c))
      }
    }

    // LAS EVALUACIONES DE CADA FASE. Las que ya existen, en su cita; las que no,
    // propuestas: al empezar en la primera cita de la fase, al salir en la última (si la
    // fase tiene fin) o a las 5 semanas (si avanza por objetivos). Se corrigen tocando.
    const asigs = cics.map(c => c.asig).filter(Boolean) as string[]
    if (asigs.length) {
      const { data: ex } = await supabase.from('evaluaciones').select('id,asignacion_id,fase_id,momento,fecha,cita_id').in('asignacion_id', asigs)
      const objIds = Array.from(new Set(cics.flatMap(c => c.fases.flatMap(f => f.objetivos || []))))
      const { data: ot } = objIds.length
        ? await supabase.from('objetivos_tests').select('objetivo_id, item, tests:test_id(id,nombre,imagen_url)').in('objetivo_id', objIds)
        : { data: [] as any[] }
      const cl = (cs || []) as Cita[]
      const sumar = (f: string, d: number) => { const x = new Date(f + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10) }
      const lista2: Ev[] = []
      const plan0: Record<string, string | null> = {}
      for (const c of cics) {
        if (!c.asig) continue
        for (const f of c.fases) {
          if (!f.id) continue
          const enFase = cl.filter(x => (!f.desde || x.fecha >= f.desde) && (!f.hasta || x.fecha <= f.hasta))
          // Solo los de los objetivos de ESTA fase (los de sus sesiones), no todos los tests.
          const porTest = new Map<string, { id: string, nombre: string, imagen: string, items: string[] }>()
          ;(ot || []).filter((r: any) => (f.objetivos || []).includes(r.objetivo_id)).forEach((r: any) => {
            const t = Array.isArray(r.tests) ? r.tests[0] : r.tests
            if (!t?.id) return
            const x = porTest.get(t.id) || { id: t.id, nombre: t.nombre, imagen: t.imagen_url || '', items: [] as string[] }
            const it = r.item || 'Todo el test'
            if (!x.items.includes(it)) x.items.push(it)
            porTest.set(t.id, x)
          })
          const tests = Array.from(porTest.values())
          for (const momento of ['inicial', 'final'] as const) {
            const e = (ex || []).find((x: any) => x.asignacion_id === c.asig && x.fase_id === f.id && (x.momento || 'final') === momento)
            const citaEx = e ? (e.cita_id || cl.find(x => x.fecha === e.fecha)?.id || null) : null
            const key = `${c.asig}|${f.id}|${momento}`
            lista2.push({ key, asig: c.asig, fase: f.id, faseNombre: f.nombre, momento, ciclo: c.id, color: c.color,
              desde: f.desde, hasta: f.hasta, existente: e?.id || null, cita: citaEx, tests, sesiones: f.sesiones || [] })
            let propuesta = citaEx
            if (!e) {
              if (momento === 'inicial') propuesta = enFase[0]?.id || null
              else if (f.hasta) propuesta = enFase[enFase.length - 1]?.id || null
              else if (f.desde) propuesta = enFase.find(x => x.fecha >= sumar(f.desde!, 35))?.id || null
            }
            plan0[key] = propuesta
          }
        }
      }
      setEvals(lista2)
      setEvalPlan(plan0)
    }
    // Desde la ficha se puede llegar con una sesión ya elegida (?pincel=): es la que
    // se estaba mirando al pulsar "Asignar a citas".
    const pedida = sp.get('pincel')
    const primera = lista.find(x => x.id === pedida) || lista[0]
    // Desde el torno (sesiones o ciclo en la dirección) lo natural es alternarlas en su
    // orden; desde la ficha, la agenda o el taller se empieza por día de la semana.
    setRep(repartoVacio())
    // NINGUNA SESIÓN ELEGIDA DE ENTRADA (marcaba todas sin querer): solo la que se pide
    // expresamente al llegar (?pincel=, «Asignar a citas» de una sesión concreta).
    const pedidaOk = lista.find(x => x.id === pedida)
    setRot(pedidaOk ? [pedidaOk.id] : [])
    setPincel(pedidaOk?.id || null)
    const enc = encargoDe(new URLSearchParams(sp.toString()))
    setEncargo(enc)
    setAMano(enc?.citaId && primera && pedida === primera.id && (cs || []).some((c: any) => c.id === enc.citaId)
      ? { [enc.citaId]: primera.id } : {})

    // Lo que ya tienen sus citas: si es de las nuestras sale en su color; si es otra,
    // en gris con su nombre, y no se pisa salvo que se diga.
    const ajenas = Array.from(new Set((cs || []).map((c: any) => c.sesion_id).filter((id: any) => id && !lista.some(s => s.id === id))))
    if (ajenas.length) {
      const { data: aj } = await supabase.from('sesiones').select('id,nombre').in('id', ajenas)
      setOtras(Object.fromEntries((aj || []).map((x: any) => [x.id, x.nombre])))
    }
    setCargando(false)
  }

  const original: Record<string, string | null> = useMemo(() => Object.fromEntries(citas.map(c => [c.id, c.sesion_id || null])), [citas])
  const plan: Record<string, string | null> = { ...original, ...pintado, ...aMano }
  const sesDe = (id: string | null) => sesiones.find(s => s.id === id)
  const cabe = (s: Ses, f: string) => (!s.desde || f >= s.desde) && (!s.hasta || f <= s.hasta)

  function tocarCita(c: Cita) {
    if (pincelEval) {
      const e = evals.find(x => x.key === pincelEval)
      if (!e) return
      if ((e.desde && c.fecha < e.desde) || (e.hasta && c.fecha > e.hasta)) { alert(`Ese día cae fuera de ${e.faseNombre}.`); return }
      setEvalPlan(p => ({ ...p, [e.key]: p[e.key] === c.id ? null : c.id }))
      return
    }
    if (!pincel) return
    const s = sesDe(pincel)!
    if (!cabe(s, c.fecha)) { alert(`«${s.nombre}» es de ${s.fase || 'otra fase'}: ese día cae fuera.`); return }
    guardarPaso()
    // TOCAR OTRA VEZ = VOLVER ATRÁS. Si la pusiste tú a mano, se quita y vuelve lo que
    // tenía; antes la vaciaba y lo que había se perdía. Solo vacía si ya la tenía.
    if (aMano[c.id] === pincel) { setAMano(m => { const n = { ...m }; delete n[c.id]; return n }); return }
    if (plan[c.id] === pincel) { setAMano(m => ({ ...m, [c.id]: null })); return }
    setAMano(m => ({ ...m, [c.id]: pincel }))
    // PONER UNA CON CANDADO: la que había en esa cita no se pierde; pasa a la siguiente
    // cita sin candado y así una tras otra, respetando el orden que llevaban.
    if (fijas.has(pincel)) {
      let llevar = plan[c.id] && !fijas.has(plan[c.id]!) ? plan[c.id]! : null
      const nuevo: Record<string, string | null> = {}
      for (const x of citas) {
        if (!llevar) break
        if (!(x.fecha > c.fecha || (x.fecha === c.fecha && String(x.hora || '') > String(c.hora || '')))) continue
        if (x.id in aMano) continue
        const tiene = plan[x.id] || null
        if (tiene && fijas.has(tiene)) continue
        nuevo[x.id] = llevar
        llevar = tiene
      }
      if (Object.keys(nuevo).length) setPintado(p => ({ ...p, ...nuevo }))
      return
    }
    // CON "ALTERNANDO" ELEGIDO, las siguientes siguen la alternancia desde la nueva.
    if (rep.modo === 'alternar' && rot.length > 1 && rot.includes(pincel)) {
      const despues = citas.filter(x => x.fecha > c.fecha || (x.fecha === c.fecha && String(x.hora || '') > String(c.hora || '')))
        .map(x => ({ id: x.id, sesion_id: plan[x.id] || null, fija: x.id in aMano || (!!original[x.id] && fijas.has(original[x.id]!)) }))
      const nuevo = seguirAlternando(despues, rot, pincel)
      if (Object.keys(nuevo).length) setPintado(p => ({ ...p, ...nuevo }))
    }
  }

  /** DESHACER: cada toque, intercambio o pintado guarda cómo estaba antes. */
  const [pasos, setPasos] = useState<{ p: Record<string, string | null>, a: Record<string, string | null> }[]>([])
  function guardarPaso() { setPasos(h => [...h.slice(-30), { p: pintado, a: aMano }]) }
  function deshacer() {
    const u = pasos[pasos.length - 1]
    if (!u) return
    setPintado(u.p); setAMano(u.a); setPasos(h => h.slice(0, -1))
  }

  /** Intercambia lo que llevan dos citas (en el plan; se guarda al Confirmar). */
  function intercambiar(aId: string, bId: string) {
    if (!aId || aId === bId) return
    const sa = plan[aId] || null, sb = plan[bId] || null
    if (sa === sb) return
    if (((sa && fijas.has(sa)) || (sb && fijas.has(sb))) && !confirm('Una de las dos lleva una sesión con candado (fuerza). ¿Intercambiarlas igualmente?')) return
    guardarPaso()
    setAMano(m => ({ ...m, [aId]: sb, [bId]: sa }))
  }

  /** REPARTIR: la cuenta es de lib/repartir, la misma en toda la app. */
  function repartir(silencio = false) {
    // Por día: el primer día de la semana que viene se lleva la 1ª sesión tocada, el
    // segundo la 2ª… Por bloques: cada sesión tocada, las semanas elegidas.
    const porDia: Record<number, string> = {}
    diasConCitas.forEach((d, i) => { if (rot.length) porDia[d] = rot[i % rot.length] })
    if (!rep.modo || rep.modo === 'mano') return
    if (!silencio) guardarPaso()
    // DESDE: las citas antes de esa fecha no se tocan.
    const cuales = citas.filter(c => !rep.desde || c.fecha >= rep.desde)
    const libres = cuales.filter(c => !(c.id in aMano))
    setUltimoReparto({ modo: rep.modo, orden: rot, por_dia: porDia, semanas: Math.max(1, rep.semanas || 4),
      hasta_tipo: rep.hasta?.tipo || 'todas', hasta_fecha: rep.hasta?.fecha || null, hasta_semanas: rep.hasta?.semanas || null,
      inicio: libres[0]?.fecha || new Date().toISOString().slice(0, 10) })
    setPintado(planReparto({ citas: cuales, original, aMano, fijas, sesiones, modo: rep.modo, cada: rep.cada,
      porDia, orden: rot, bloques: rot.map(ses => ({ ses, semanas: rep.semanas })), hasta: rep.hasta, pisar: rep.pisar }))
  }
  /* SE VE AL MOMENTO: en cuanto se eligen sesiones o se cambia cómo se turnan, se pinta
     (sin guardar nada). Solo tras tocar algo a propósito en los pasos: al llegar con una
     sesión pedida (?pincel=, encargo de la sala) no se pinta nada solo. */
  const [tocado, setTocado] = useState(false)
  useEffect(() => {
    if (!tocado) return
    // A MANO no se repinta nada: lo puesto se queda y solo cambia lo que se toca.
    if (rep.modo === 'mano') return
    if (rep.modo && rot.length) repartir(true)
    else { setPintado({}); setUltimoReparto(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tocado, rot, rep])
  const setRotPasos = (f: (r: string[]) => string[]) => {
    setTocado(true); setPincelEval(null)
    setRot(r => { const n = f(r); setPincel(n.length ? (n.find(x => !r.includes(x)) || (pincel && n.includes(pincel) ? pincel : n[n.length - 1])) : null); return n })
  }
  const setRepPasos = (f: (r: EstadoReparto) => EstadoReparto) => { setTocado(true); setRep(f) }
  /** A MANO: tocar una sesión la deja marcada para ir poniéndola; otra vez, la suelta. */
  function elegirMano(id: string) {
    setTocado(true); setPincelEval(null)
    if (pincel === id) { setPincel(null); return }
    setRot(r => r.includes(id) ? r : [...r, id]); setPincel(id)
  }
  /** En la franja: tocar una cita le pone la siguiente sesión elegida (A → B → C → A…). */
  function ciclarCita(c: Cita) {
    if (!rot.length) return
    const act = plan[c.id] || null, i = act ? rot.indexOf(act) : -1
    let sig: string | null = null
    for (let k = 1; k <= rot.length; k++) { const id = rot[(i + k + rot.length) % rot.length]; const s = sesDe(id); if (s && cabe(s, c.fecha)) { sig = id; break } }
    if (!sig) { alert('Ninguna de las sesiones elegidas cabe ese día (es de otra fase).'); return }
    if (sig === act) return
    if (act && fijas.has(act) && !confirm('Esa cita lleva una sesión con candado. ¿Cambiarla igualmente?')) return
    guardarPaso()
    setAMano(m => ({ ...m, [c.id]: sig }))
  }
  function limpiar() {
    setRot([]); setPincel(null); setPintado({}); setAMano({}); setPasos([]); setUltimoReparto(null)
    setRep(repartoVacio()); setEvalPlan(Object.fromEntries(evals.map(e => [e.key, e.cita])))
  }
  const ultimaVez = (id: string) => {
    const v = pasadas.filter(c => c.sesion_id === id && c.estado !== 'falta').slice(-1)[0]
    return v ? v.fecha.split('-').reverse().slice(0, 2).join('/') : null
  }

  // Los días de la semana en que viene, para "Por día".
  const diasConCitas = Array.from(new Set(citas.map(c => diaSemana(c.fecha)))).sort()

  const cambios = citas.filter(c => (plan[c.id] || null) !== (c.sesion_id || null))
  const cambiosEval = evals.filter(e => (evalPlan[e.key] || null) !== (e.cita || null))

  async function confirmar() {
    setGuardando(true)
    // Lo que va a quedar, sacado ANTES de guardar: es lo que enseña la pieza.
    const filas: FilaPieza[] = citas.map(c => {
      const s = sesDe(plan[c.id] || null)
      const evs = evals.filter(e => evalPlan[e.key] === c.id)
      return { id: c.id, fecha: c.fecha, hora: c.hora,
        ses: s ? { nombre: s.nombre, color: s.color, fase: s.fase, partes: s.partes } : null,
        evs: evs.map(e => ({ momento: e.momento, faseNombre: e.faseNombre, color: e.color, tests: e.tests })),
        nueva: (plan[c.id] || null) !== (c.sesion_id || null) || evs.some(e => e.cita !== c.id) }
    }).filter(f => f.ses || f.evs.length > 0)
    setPieza({ estado: 'girando', filas })
    // El torno gira al menos lo que dura la animación, aunque guardar sea más rápido.
    const t0 = Date.now()
    const falla = (m: string) => { setGuardando(false); setPieza(p => p && { ...p, estado: 'error', error: m }) }
    // Agrupado por sesión: una actualización por cada una, no una por cita.
    const grupos: Record<string, string[]> = {}
    cambios.forEach(c => { const k = plan[c.id] || '∅'; (grupos[k] = grupos[k] || []).push(c.id) })
    for (const [k, ids] of Object.entries(grupos)) {
      const { error } = await supabase.from('citas').update({ sesion_id: k === '∅' ? null : k }).in('id', ids)
      if (error) { falla('Las citas: ' + error.message); return }
    }
    // Las evaluaciones: la que existe se mueve a su cita; la que no, se crea.
    for (const e of cambiosEval) {
      const cita = citas.find(c => c.id === evalPlan[e.key]) || null
      const r = e.existente
        ? await moverEvaluacion(e.existente, { fecha: cita?.fecha || null, citaId: cita?.id || null })
        : cita ? await abrirEvaluacion({ pacienteId: pid, asignacionId: e.asig, faseId: e.fase, fecha: cita.fecha, citaId: cita.id, momento: e.momento }) : { ok: true as const }
      if (r.ok === false) { falla('Una evaluación: ' + r.error); return }
    }
    // La regla del reparto se queda en el paciente (si la tabla aún no existe, no pasa nada).
    if (ultimoReparto) {
      const fila = { paciente_id: pid, ...ultimoReparto, actualizado: new Date().toISOString() }
      const { error } = await supabase.from('reparto_paciente').upsert(fila, { onConflict: 'paciente_id' })
      if (!error) setPlanGuardado(fila)
      setUltimoReparto(null)
    }
    if (cambios.length > 0) await registrarSesion(pid, `Sesiones puestas en ${cambios.length} cita${cambios.length === 1 ? '' : 's'}`, 'Desde el torno')
    // Cambio en la sala: el motivo viene del taller. Solo si de verdad ha cambiado.
    if (encargo?.citaId && encargo.motivo && cambios.some(c => c.id === encargo.citaId)) {
      const nueva = plan[encargo.citaId] || null
      if (nueva !== (encargo.antesId || null)) {
        const r = await registrarCambio({ citaId: encargo.citaId, pacienteId: pid,
          antesId: encargo.antesId, antesNombre: encargo.antesNombre,
          despuesId: nueva, despuesNombre: nueva ? (sesDe(nueva)?.nombre || otras[nueva] || null) : null,
          motivo: encargo.motivo, nota: encargo.nota })
        // La sesión ya está puesta: no se deshace por no poder apuntar el motivo. Se avisa.
        if (!r.ok) alert('La sesión está puesta, pero no se ha podido registrar el motivo del cambio:\n\n' + r.error)
      }
    }
    // Con encargo se vuelve directo: en la sala no hay tiempo para la animación.
    if (encargo) { setGuardando(false); avisarGuia('torno-programar'); router.push(encargo.volver); return }
    await new Promise(res => setTimeout(res, Math.max(0, 1600 - (Date.now() - t0))))
    setGuardando(false)
    avisarGuia('torno-programar')
    setPieza(p => p && { ...p, estado: 'lista' })
  }

  // ---- El calendario: de este mes al de la última cita ----------------------
  /* TRES MESES COMO MÍNIMO, CON ESTE EN EL CENTRO: el pasado (lo que hizo), este y el
     que viene; y más a la derecha si tiene citas más adelante. */
  const meses = useMemo(() => {
    const hoyD = new Date()
    const d = new Date(hoyD.getFullYear(), hoyD.getMonth() - 1, 1)
    const finMin = new Date(hoyD.getFullYear(), hoyD.getMonth() + 1, 1)
    const fin = citas.length ? new Date(Math.max(finMin.getTime(), new Date(citas[citas.length - 1].fecha + 'T12:00:00').getTime())) : finMin
    const out: Date[] = []
    while (d <= fin && out.length < 13) { out.push(new Date(d)); d.setMonth(d.getMonth() + 1) }
    return out
  }, [citas])
  const pasadasPorDia = useMemo(() => {
    const m: Record<string, typeof pasadas> = {}
    pasadas.forEach(c => { (m[c.fecha] ||= []).push(c) })
    return m
  }, [pasadas])
  /* El resumen de lo hecho: cuántas veces cada sesión y cuándo fue la última. */
  const resumenHecho = useMemo(() => {
    const vino = pasadas.filter(c => c.estado !== 'falta' && c.sesion_id)
    const n: Record<string, { nombre: string, veces: number }> = {}
    vino.forEach(c => { const k = c.sesion_id!; (n[k] ||= { nombre: c.nombre || 'Sesión', veces: 0 }).veces++ })
    const ultima = vino[vino.length - 1]
    const faltas = pasadas.filter(c => c.estado === 'falta').length
    return { lista: Object.entries(n).sort((a, b) => b[1].veces - a[1].veces), ultima, faltas }
  }, [pasadas])
  const porDia = useMemo(() => {
    const m: Record<string, Cita[]> = {}
    citas.forEach(c => { (m[c.fecha] = m[c.fecha] || []).push(c) })
    return m
  }, [citas])
  const hoy = hoyISO()

  return (
    <div className="tc">
      <style>{CSS_PASOS + `
        .tc { background:#fff; margin:-16px -18px; padding:18px 22px 110px; min-height:calc(100vh - 32px) }
        @keyframes tc-entra { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:none } }
        .tc-ficha { display:inline-flex; align-items:center; gap:7px; padding:7px 13px; border-radius:99px; cursor:pointer;
                    font-family:inherit; font-size:12.5px; background:#fff; transition: transform .15s ease, box-shadow .15s ease }
        .tc-ficha:hover { transform: translateY(-2px) }
        .tc-mes { animation: tc-entra .45s ease backwards }
        .tc-sq-w { position:relative }
        .tc-tres { display:grid; grid-template-columns: 210px minmax(0,1fr) 140px; gap:26px; align-items:start; max-width:1500px; margin:0 auto }
        .tc-lado { position:sticky; top:12px; display:flex; flex-direction:column; align-items:center; gap:12px;
                   padding:4px 0 20px; z-index:5 }
        .tc-lado-rot { font-size:10px; letter-spacing:.8px; text-transform:uppercase; color:var(--grl) }
        .tc-centro { min-width:0 }
        /* Al programar, todo se va al centro girando, como el barro al centrarlo. */
        .tc-recoge { animation: tc-recoge .6s ease-in forwards; transform-origin:50% 30vh; pointer-events:none }
        @keyframes tc-recoge { to { opacity:0; transform: scale(.15) rotate(40deg); filter: blur(3px) } }
        .tc-lado .tc-rep { flex-direction:column; align-items:stretch; gap:10px; margin:0 0 8px; padding-bottom:12px; border-bottom:1px solid var(--bd2); width:200px; font-size:12.5px }
        .tc-modos { display:flex; gap:2px; background:var(--bl); border:1px solid var(--bd); border-radius:8px; padding:2px }
        .tc-modos button { flex:1; border:0; background:transparent; font:inherit; font-size:11px; padding:5px 2px; border-radius:6px; color:var(--grl); cursor:pointer }
        .tc-modos button.on { background:#fff; color:var(--n); font-weight:500; box-shadow:0 1px 3px rgba(0,0,0,.08) }
        .tc-fila { display:flex; align-items:center; gap:6px; font-size:12px }
        .tc-fila b { font-weight:500; color:var(--n); min-width:22px }
        .tc-fila select { flex:1; min-width:0 }
        .tc-fila input[type=number] { width:52px !important }
        .tc-orden span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
        .tc-fila button, .tc-mas { border:0; background:transparent; color:var(--gd); font:inherit; cursor:pointer; padding:0 3px }
        .tc-bloque { display:flex; flex-direction:column; gap:4px; padding:6px 0; border-top:1px dashed var(--bd2) }
        .tc-sep { border-top:1px solid var(--bd2) }
        .tc-cambian { font-size:11px; color:var(--gd); text-align:center }
        .tc-cuad { display:grid; grid-template-columns:repeat(3,1fr); gap:5px }
        .tc-cuad button { display:flex; flex-direction:column; align-items:center; gap:1px; padding:7px 3px; border:1.5px solid var(--bd); border-radius:10px;
                          background:#fff; font:inherit; cursor:pointer; color:var(--gr); line-height:1.15 }
        .tc-cuad button i { font-style:normal; font-size:15px; color:var(--grl) }
        .tc-cuad button b { font-size:11px; font-weight:500; color:var(--n) }
        .tc-cuad button small { font-size:9px; color:var(--grl); text-align:center }
        .tc-cuad button.on { border-color:var(--g); background:var(--gl) }
        .tc-cuad button.on i { color:var(--gd) }
        .tc-resumen { font-size:11.5px; color:var(--gr); line-height:1.45; background:var(--bl); border-radius:8px; padding:6px 8px }
        .tc-resumen b { font-weight:500; color:var(--n) }
        .tc-lado .tc-rep select, .tc-lado .tc-rep input[type=number], .tc-lado .tc-rep input[type=date] { width:100% }
        .tc-lado .tc-rep label { font-size:11.5px; line-height:1.3; align-items:flex-start }
        .tc-lado .tc-rep .btn { align-self:center; margin-top:2px }
        .tc-lado .tc-info { left:calc(100% + 10px); top:0; transform:none; width:290px }
        .tc-lado:last-child .tc-info { left:auto; right:calc(100% + 10px) }
        .tc-cita { position:relative }
        .tc-ev { position:absolute; top:2px; right:2px; width:16px; height:16px; border-radius:99px; background:#fff;
                 display:flex; align-items:center; justify-content:center; box-shadow:0 1px 4px rgba(38,40,37,.25) }
        .tc-ev-sq { background:#fff; height:auto !important; min-height:104px }
        .tc-sq-orden { position:absolute; top:6px; right:6px; min-width:22px; height:20px; padding:0 5px; border-radius:99px; background:#fff;
                       font-size:10.5px; font-weight:700; display:flex; align-items:center; justify-content:center; box-shadow:0 1px 4px rgba(38,40,37,.18); z-index:2 }
        .tc-sq-i { position:absolute; bottom:6px; right:6px; width:18px; height:18px; border-radius:99px; background:#fff; color:var(--gd);
                   font-size:11px; font-style:italic; font-weight:700; display:flex; align-items:center; justify-content:center; z-index:3;
                   box-shadow:0 1px 4px rgba(38,40,37,.18); cursor:pointer }
        .tc-rep { display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center; justify-content:center; max-width:980px; margin:0 auto 18px;
                  font-size:13px; color:var(--gr) }
        .tc-rep b { color:var(--n); font-weight:500 } .tc-rep em { color:var(--grl) }
        .tc-rep select, .tc-rep input[type=number], .tc-rep input[type=date] { font-family:inherit; font-size:13px; color:var(--gd); background:transparent;
                  border:none; border-bottom:1.5px solid var(--gm); padding:2px 2px; cursor:pointer; outline:none }
        .tc-rep label { display:flex; align-items:center; gap:5px; font-size:12px; cursor:pointer }
        .tc-sq { position:relative; width:104px; height:104px; border:none; border-radius:16px; background:#fff; cursor:pointer; padding:0;
                 display:flex; flex-direction:column; align-items:center; font-family:inherit; text-align:center;
                 box-shadow:0 3px 12px rgba(38,40,37,.12); transition: transform .2s ease, box-shadow .2s ease; animation: tc-entra .45s ease backwards }
        .tc-sq:hover { transform: scale(1.06) }
        .tc-sq-fotos { position:absolute; inset:0; border-radius:16px; overflow:hidden; display:grid; background:var(--bl) }
        .tc-sq-fotos img { width:100%; height:100%; object-fit:cover; display:block; min-width:0; min-height:0 }
        /* A la derecha deja sitio a la "i": encima tapaba el final del nombre y no se
           distinguía "Alberto día 1" de "Alberto día 2". */
        .tc-sq-nom { position:absolute; left:0; right:0; bottom:0; padding:22px 24px 7px 6px; overflow-wrap:anywhere; font-size:11px; line-height:1.2; color:var(--n);
                     background:linear-gradient(rgba(255,255,255,0), rgba(255,255,255,.96) 48%); border-radius:0 0 16px 16px }
        .tc-sq-n { position:absolute; top:6px; left:6px; min-width:20px; height:20px; padding:0 6px; border-radius:99px; color:#fff;
                   font-size:10.5px; font-weight:600; display:flex; align-items:center; justify-content:center }
        .tc-info { position:absolute; left:50%; top:calc(100% + 10px); transform:translateX(-50%); width:260px; z-index:15; text-align:left;
                   background:#fff; border-radius:14px; padding:12px 14px; box-shadow:0 16px 36px rgba(38,40,37,.2); animation: tc-entra .2s ease backwards }
        .tc-cita { display:block; width:100%; min-width:0; overflow:hidden; border:none; border-radius:6px; padding:3px 4px; margin-top:3px; cursor:pointer;
                   font-family:inherit; font-size:10.5px; line-height:1.25; text-align:left; transition: transform .12s ease }
        .tc-cita:hover { transform: scale(1.04) }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        {/* VOLVER A LA MESA: si se vino de la mesa del paciente (torno), se vuelve a ella. */}
        {(sp.get('desde') === 'mesa' || sp.get('desde') === 'calor')
          ? <button className="btn btn-t btn-sm" onClick={() => router.push(`/torno/${pid}/calor`)}>← Mesa</button>
          : <button className="btn btn-t btn-sm" onClick={() => router.push(encargo?.volver || `/pacientes/${pid}?tab=entreno`)}>Ahora no</button>}
        <div style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            {/* Las flechas enseñan a quién se va: su cara y su nombre entero. */}
            <button type="button" className="btn btn-s btn-sm" disabled={iPac <= 0} onClick={() => irAPaciente(pacientes[iPac - 1]?.id)} title={txtPac(pacientes[iPac - 1])}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>‹ {iPac > 0 && cara(pacientes[iPac - 1], 22)}</button>
            <button type="button" onClick={() => setBuscandoPac(v => !v)} title="Cambiar de paciente"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--n)' }}>
              {cara(pacientes[iPac], 34)}
              <span style={{ textAlign: 'left', lineHeight: 1.2 }}>
                <span style={{ fontSize: 17, textDecoration: 'underline dotted', textUnderlineOffset: 4 }}>{pacientes[iPac]?.completo || nombre || '…'}</span>
                {pacientes[iPac] && pacientes[iPac].nombre !== pacientes[iPac].completo && <span style={{ display: 'block', fontSize: 11.5, color: 'var(--gr)' }}>{pacientes[iPac].nombre}</span>}
              </span>
            </button>
            <button type="button" className="btn btn-s btn-sm" disabled={iPac < 0 || iPac >= pacientes.length - 1} onClick={() => irAPaciente(pacientes[iPac + 1]?.id)} title={txtPac(pacientes[iPac + 1])}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{iPac >= 0 && iPac < pacientes.length - 1 && cara(pacientes[iPac + 1], 22)} ›</button>
          </div>
          {buscandoPac && (
            <div style={{ position: 'absolute', left: '50%', top: 34, transform: 'translateX(-50%)', zIndex: 30, background: '#fff', borderRadius: 14, padding: 10,
              boxShadow: '0 12px 30px rgba(38,40,37,.18)', width: 300, textAlign: 'left' }}>
              <input className="input" autoFocus value={buscaPac} onChange={e => setBuscaPac(e.target.value)} placeholder="Buscar paciente…" style={{ marginBottom: 6 }}/>
              <div style={{ maxHeight: 260, overflow: 'auto', display: 'grid' }}>
                {pacientes.filter(x => { const q = buscaPac.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
                    return !q || `${x.completo} ${x.nombre}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q) }).slice(0, 40).map(x => (
                  <button key={x.id} type="button" onClick={() => irAPaciente(x.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, border: 'none', background: x.id === pid ? 'var(--gl)' : 'none', textAlign: 'left', padding: '6px 8px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
                    {cara(x)}
                    <span style={{ lineHeight: 1.2 }}>{x.completo || x.nombre}
                      {x.nombre !== x.completo && <span style={{ display: 'block', fontSize: 11, color: 'var(--gr)' }}>{x.nombre}</span>}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div style={{ fontSize: 11.5, color: 'var(--gd)' }}>Ponerlo en sus citas</div>
          {editaPlan && !encargo && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <span style={{ fontSize: 11, color: 'var(--grl)' }}>Montarle sesiones:</span>
              <button type="button" className="btn btn-s btn-sm" onClick={() => irAMontar(`/torno/${pid}/calor?desde=citas`)}><Ic name="progreso" size={12}/> Con sus datos</button>
              <button type="button" className="btn btn-s btn-sm" onClick={() => irAMontar(`/torno/${pid}?modo=sesion&desde=citas`)}><Ic name="objetivo" size={12}/> Por objetivos</button>
              <button type="button" className="btn btn-s btn-sm" onClick={abrirLibre}><Ic name="editar" size={12}/> Libre</button>
            </div>
          )}
          {encargo?.citaId && (
            <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 2 }}>
              La cita de {encargo.etiqueta || 'hoy'} va marcada con un borde negro. Elige sesión, tócala y confirma.
            </div>
          )}
        </div>
        <div style={{ width: 80 }}/>
      </div>

      {/* AÑADIR MÁS CITAS CON SU PATRÓN (los días y horas a los que viene de verdad, como en
          su ficha). Las que ya tiene no se repiten; al crearlas salen aquí para pintarlas. */}
      {!cargando && (
        <div style={{ maxWidth: 1500, margin: '0 auto 10px' }}>
          {/* Hasta el final de su ciclo (la última fase con fecha), para que el ciclo tenga todas sus citas. */}
          <HorarioFavorito pacienteId={pid} tipoClase={tipoClase} onCreadas={() => cargar()}
            hastaCiclo={ciclos.flatMap(c => c.fases.map(f => f.hasta)).filter(Boolean).sort().pop() || null}/>
        </div>
      )}

      {cargando ? <div className="muted" style={{ textAlign: 'center', padding: 40 }}>Trayendo sus citas…</div> : citas.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--gr)', fontSize: 13.5 }}>
          No tiene citas por delante. Pónselas en la agenda y vuelve: lo programado ya está guardado en su ficha.
        </div>
      ) : (
        <>
          {/* LAS FICHAS, EN CUADRADO: el mosaico de sus ejercicios y su color (el que se
              ve en el calendario). Tocar una la coge como pincel y la abre en grande con
              lo que lleva. Las de un ciclo van detrás del cuadrado de su ciclo. */}
          {/* TRES COLUMNAS: a la izquierda sesiones y ciclos, en el centro el calendario y a
              la derecha las evaluaciones. Todo en una fila arriba era un lío. */}
          <div className={pieza ? 'tc-recoge' : ''}>
            <PasosProgramar sesiones={sesiones} ciclos={ciclos} citas={citas} rot={rot} setRot={setRotPasos} rep={rep} setRep={setRepPasos}
              plan={plan} original={original} aMano={aMano} esFija={c => !!original[c.id] && fijas.has(original[c.id]!)}
              esEstrella={c => !!original[c.id] && estrellas.has(original[c.id]!)}
              ultimaVez={ultimaVez} diasConCitas={diasConCitas} hoy={hoy} onCita={c => { const x = citas.find(y => y.id === c.id); if (!x) return; if (rep.modo === 'mano') { if (!pincel) { alert('Toca primero arriba la sesión que quieres poner.'); return } tocarCita(x) } else ciclarCita(x) }}
              pincel={pincel} onElegir={elegirMano}
              onLimpiar={limpiar} onPoner={confirmar}
              onQuitarDesde={editaPlan && !encargo ? () => setModal('quitar') : undefined} guardando={guardando} hayCambios={cambios.length + cambiosEval.length > 0}
              planTexto={
          (planGuardado || ultimoReparto) ? (() => {
            const pl = ultimoReparto || planGuardado
            const nom = (id: string) => sesDe(id)?.nombre || '—'
            const txt = pl.modo === 'alternar' ? `Alternando ${(pl.orden || []).map(nom).join(' → ')}`
              : pl.modo === 'bloques' ? `Por bloques de ${pl.semanas} semanas: ${(pl.orden || []).map(nom).join(' → ')}`
              : `Por día: ${Object.entries(pl.por_dia || {}).map(([d, id]) => `${['L', 'M', 'X', 'J', 'V', 'S', 'D'][Number(d)]} ${nom(String(id))}`).join(' · ')}`
            return (
              <div style={{ marginTop: 10, padding: '9px 11px', borderRadius: 10, background: 'var(--gl)', fontSize: 12, color: 'var(--gd)', lineHeight: 1.45 }}>
                <b>{ultimoReparto ? 'Se guardará como su plan' : 'Su plan'}</b>: {txt}
                {pl.hasta_tipo === 'fecha' && pl.hasta_fecha ? ` · hasta el ${pl.hasta_fecha.split('-').reverse().join('/')}` : pl.hasta_tipo === 'semanas' && pl.hasta_semanas ? ` · ${pl.hasta_semanas} semanas` : ''}.
                <div style={{ color: 'var(--gr)', marginTop: 3 }}>Las citas nuevas cogen su sesión solas. Si falta, la siguiente repite la que no hizo.</div>
                {planGuardado && !ultimoReparto && <button className="btn btn-t btn-sm" style={{ marginTop: 6 }} onClick={async () => {
                  if (!confirm('¿Quitar su plan? Las citas que ya tienen sesión se quedan como están; las nuevas vendrán sin sesión.')) return
                  await supabase.from('reparto_paciente').delete().eq('paciente_id', pid); setPlanGuardado(null)
                }}>Quitar su plan</button>}
              </div>
            )
          })() : (
            <div style={{ marginTop: 10, padding: '9px 11px', borderRadius: 10, background: 'var(--bl)', fontSize: 12, color: 'var(--gr)', lineHeight: 1.45 }}>
              Aún no tiene plan. Al ponerlo en sus citas, esto se queda como su plan y las citas nuevas cogen su sesión solas.
            </div>
          )
              }/>
          </div>
          {/* LA AGENDA, ANCHA EN EL CENTRO; a la derecha solo las evaluaciones, si tiene. */}
          <div className={`tc-tres ${pieza ? 'tc-recoge' : ''}`} style={{ gridTemplateColumns: evals.length ? 'minmax(0,1fr) 140px' : 'minmax(0,1fr)' }}>
          <div className="tc-centro">


          {/* EL CALENDARIO */}
          {/* Meses de ancho fijo, centrados. Con 1fr las celdas con cita se ensanchaban
              y descuadraban la semana entera. */}
          {pasadas.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center', fontSize: 12, color: 'var(--gr)', marginBottom: 14 }}>
              <span>Desde el mes pasado:</span>
              {resumenHecho.lista.map(([id, x]) => (
                <span key={id} style={{ padding: '2px 9px', borderRadius: 99, background: sesDe(id)?.color || 'var(--gm)', color: '#fff' }}>{x.nombre} ×{x.veces}</span>
              ))}
              {resumenHecho.faltas > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, border: '1px dashed var(--bd)' }}>{resumenHecho.faltas} falta{resumenHecho.faltas === 1 ? '' : 's'}</span>}
              {resumenHecho.ultima && <span>· la última, {resumenHecho.ultima.nombre || 'una sesión'} el {resumenHecho.ultima.fecha.split('-').reverse().slice(0, 2).join('/')}</span>}
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 28, maxWidth: 1300, margin: '0 auto' }}>
            {meses.map((m, mi) => {
              const primero = (new Date(m.getFullYear(), m.getMonth(), 1).getDay() + 6) % 7
              const nDias = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
              const celdas: (string | null)[] = [...Array(primero).fill(null), ...Array.from({ length: nDias }, (_, i) => iso(new Date(m.getFullYear(), m.getMonth(), i + 1)))]
              return (
                <div key={mi} className="tc-mes" style={{ animationDelay: `${mi * 60}ms`, width: 336 }}>
                  <div style={{ fontSize: 14, marginBottom: 8, textAlign: 'center', textTransform: 'capitalize' }}>
                    {m.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
                    {DIAS.map(d => <div key={d} style={{ fontSize: 10, color: 'var(--grl)', textAlign: 'center' }}>{d}</div>)}
                    {celdas.map((f, i) => {
                      if (!f) return <div key={i}/>
                      // LO PASADO: la sesión que hizo (o la falta), para mirar, no se toca.
                      if (f < hoy) {
                        const ps = pasadasPorDia[f] || []
                        return (
                          <div key={i} style={{ minHeight: 50, minWidth: 0, borderRadius: 8, padding: 3, background: ps.length ? 'var(--bl)' : 'transparent' }}>
                            <div style={{ fontSize: 10, color: 'var(--grl)' }}>{Number(f.slice(8))}</div>
                            {ps.map(c => {
                              const s = sesDe(c.sesion_id || null)
                              const falta = c.estado === 'falta'
                              return (
                                <div key={c.id} title={`${c.hora ? String(c.hora).slice(0, 5) + ' · ' : ''}${falta ? 'Faltó' : c.nombre || 'Sin sesión'}`}
                                  style={{ borderRadius: 6, padding: '2px 4px', marginTop: 2, fontSize: 9.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                    background: falta ? 'transparent' : s ? s.color : c.sesion_id ? 'var(--gm)' : '#fff',
                                    color: falta ? 'var(--grl)' : s || c.sesion_id ? '#fff' : 'var(--grl)', opacity: falta ? 1 : .75,
                                    border: falta ? '1px dashed var(--bd)' : 'none', textDecoration: falta ? 'line-through' : 'none' }}>
                                  {falta ? 'Faltó' : c.nombre || 'sin sesión'}
                                </div>
                              )
                            })}
                          </div>
                        )
                      }
                      const cs = porDia[f] || []
                      const pasado = f < hoy
                      return (
                        <div key={i} onClick={() => { if (cs.length === 1) tocarCita(cs[0]) }}
                          style={{ minHeight: 50, minWidth: 0, borderRadius: 8, padding: 3, cursor: cs.length ? 'pointer' : 'default',
                            background: cs.length ? 'var(--bl)' : 'transparent', opacity: pasado ? .35 : 1 }}>
                          <div style={{ fontSize: 10, color: f === hoy ? 'var(--gd)' : 'var(--grl)', fontWeight: f === hoy ? 700 : 400 }}>{Number(f.slice(8))}</div>
                          {cs.map(c => {
                            const sid = plan[c.id]
                            const s = sesDe(sid || null)
                            const ajena = sid && !s ? otras[sid] || 'otra sesión' : null
                            const evs = evals.filter(e => evalPlan[e.key] === c.id)
                            const ev = pincelEval ? evals.find(e => e.key === pincelEval) : null
                            const fueraEv = ev ? ((ev.desde && c.fecha < ev.desde) || (ev.hasta && c.fecha > ev.hasta)) : false
                            // Se iluminan solo las citas con una sesión de ESA fase: en una fase por
                            // objetivos no hay fecha de fin y antes se encendían todas.
                            const deSuFase = ev ? !fueraEv && (ev.sesiones || []).includes(plan[c.id] || '') : false
                            return (
                              <button key={c.id} className="tc-cita" onClick={e => { e.stopPropagation(); tocarCita(c) }}
                                // ARRASTRAR UNA CITA ENCIMA DE OTRA INTERCAMBIA SUS SESIONES, igual que en
                                // la Programación de la agenda y la ficha. Aquí se guarda al Confirmar.
                                draggable={!!plan[c.id]}
                                onDragStart={e => e.dataTransfer.setData('text/plain', c.id)}
                                onDragOver={e => e.preventDefault()}
                                onDrop={e => { e.preventDefault(); e.stopPropagation(); intercambiar(e.dataTransfer.getData('text/plain'), c.id) }}
                                title={`${c.hora ? String(c.hora).slice(0, 5) : ''} ${s ? s.nombre : ajena || 'sin sesión'}`}
                                style={{ background: s ? s.color : ajena ? 'var(--bm)' : '#fff', color: s ? '#fff' : 'var(--gr)',
                                  border: s ? 'none' : '1px dashed var(--bd)',
                                  // Eligiendo una evaluación: las citas de su fase se iluminan con el
                                  // color del ciclo y las de fuera se apagan.
                                  opacity: !ev || deSuFase ? 1 : fueraEv ? .2 : .4,
                                  boxShadow: deSuFase ? `0 0 0 2px ${ev!.color}` : c.id === encargo?.citaId ? '0 0 0 2px var(--n)' : 'none',
                                  // Lo que cambia respecto a lo guardado, con borde oscuro continuo (el de puntos
                                  // se confundía con unos puntos suspensivos): se ve qué va a
                                  // hacer Confirmar antes de pulsarlo.
                                  outline: (plan[c.id] || null) !== (c.sesion_id || null) ? '2px solid var(--n)' : 'none', outlineOffset: 1 }}>
                                {c.hora ? String(c.hora).slice(0, 5) : '·'}
                                {/* PUESTA POR SU PLAN (no a mano): un ⟳ pequeño. Si la cambias, deja de serlo. */}
                                {sid && (c as any).sesion_auto && sid === c.sesion_id && (
                                  <span title="La puso su plan. Si la cambias tú, se queda como la pongas." style={{ marginLeft: 3, fontSize: 9, opacity: .9 }}>⟳</span>
                                )}
                                {sid && fijas.has(sid) && (
                                  <span title={estrellas.has(sid) ? 'Estrella: repartir no la mueve; si falta, pasa a la siguiente clase (nunca al mes siguiente).' : 'Con candado: repartir no la mueve. A mano sí se puede cambiar.'} style={{ marginLeft: 3 }}>
                                    <Ic name={estrellas.has(sid) ? 'estrella' : 'candado'} size={9}/></span>
                                )}
                                {evs.length > 0 && (
                                  <span className="tc-ev" title={evs.map(e => `${e.momento === 'inicial' ? 'Al empezar' : 'Al salir'} · ${e.faseNombre}`).join('\n')}
                                    style={{ color: evs[0].color }}><Ic name="test" size={10}/></span>
                                )}
                                {/* En una línea con "…": entero estiraba mucho el calendario. El
                                    nombre completo sale al pasar por encima (title). */}
                                <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 9.5, opacity: .9 }}>
                                  {s ? s.nombre : ajena || ''}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          </div>
          {evals.length > 0 && <div className="tc-lado">
            <div className="tc-lado-rot">Evaluaciones</div>
                {/* LAS EVALUACIONES DE SU CICLO: cuadrados blancos con el borde del ciclo y
                    el icono de test, para no confundirlos con las sesiones. */}
                {evals.map(e => {
                  const on = pincelEval === e.key
                  const ab = abierto === 'e:' + e.key
                  const cita = citas.find(c => c.id === evalPlan[e.key])
                  return (
                    <div key={e.key} className="tc-sq-w">
                      <button type="button" className="tc-sq tc-ev-sq" onClick={() => { setPincelEval(on ? null : e.key); if (!on) setPincel(null) }}
                        style={{ border: `2px solid ${e.color}`, boxShadow: on ? `0 0 0 3px ${e.color}55, 0 12px 26px rgba(38,40,37,.18)` : undefined, justifyContent: 'center', padding: 8 }}>
                        {e.tests.some(t => t.imagen)
                          ? <span style={{ display: 'flex', gap: 3, marginBottom: 2 }}>
                              {e.tests.filter(t => t.imagen).slice(0, 3).map(t => <img key={t.id} src={t.imagen} alt="" style={{ width: 26, height: 26, objectFit: 'cover', borderRadius: 6 }}/>)}
                            </span>
                          : <span style={{ color: e.color, lineHeight: 0 }}><Ic name="test" size={22}/></span>}
                        <span style={{ fontSize: 11.5, marginTop: 5, lineHeight: 1.2 }}>{e.momento === 'inicial' ? 'Al empezar' : 'Al salir'}</span>
                        <span title={e.faseNombre} style={{ fontSize: 10, color: 'var(--grl)', lineHeight: 1.2, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', maxWidth: '100%' }}>{e.faseNombre}</span>
                        <span style={{ fontSize: 10, color: cita ? 'var(--gd)' : 'var(--grl)', marginTop: 3 }}>{cita ? corta(cita.fecha) : 'sin día'}</span>
                        <span className="tc-sq-i" title="Qué se mide" onClick={ev => { ev.stopPropagation(); setAbierto(ab ? null : 'e:' + e.key) }}>i</span>
                      </button>
                      {ab && (
                        <div className="tc-info">
                          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--gd)', marginBottom: 4 }}>
                            {e.momento === 'inicial' ? 'Medir al empezar' : 'Evaluar para salir'} · {e.faseNombre}
                          </div>
                          {e.tests.length > 0
                            ? e.tests.map(t => (
                                <div key={t.id} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', marginTop: 8 }}>
                                  {t.imagen
                                    ? <img src={t.imagen} alt="" style={{ width: 54, height: 54, objectFit: 'cover', borderRadius: 9, flexShrink: 0 }}/>
                                    : <span style={{ width: 54, height: 54, borderRadius: 9, background: 'var(--bl)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gm)', flexShrink: 0 }}><Ic name="test" size={20}/></span>}
                                  <span>
                                    <span style={{ display: 'block', fontSize: 12.5, color: 'var(--n)' }}>{t.nombre}</span>
                                    {(t.items || []).map(it => <span key={it} style={{ display: 'block', fontSize: 11, color: 'var(--gr)' }}>· {it}</span>)}
                                  </span>
                                </div>
                              ))
                            : <div style={{ fontSize: 11.5, color: 'var(--grl)' }}>Los objetivos de esta fase no tienen tests en "Cómo se evalúa".</div>}
                        </div>
                      )}
                    </div>
                  )
                })}
          </div>}
          </div>
        </>
      )}

      {/* CONFIRMAR, abajo y fijo. */}
      {pieza && (
        <PiezaTorno estado={pieza.estado} error={pieza.error} filas={pieza.filas} nombre={nombre}
          onFicha={() => router.push(`/pacientes/${pid}?tab=entreno`)}
          onVolver={() => router.push((sp.get('desde') === 'mesa' || sp.get('desde') === 'calor') ? `/torno/${pid}/calor` : `/torno/${pid}`)}
          // Al volver se recargan sus citas: lo que sí se guardó no se repite al reintentar.
          onCerrar={() => { setPieza(null); cargar() }}/>
      )}
      {modal === 'quitar' && <ModalQuitar pid={pid} hayPlan={!!planGuardado} onCerrar={() => setModal(null)}
        onHecho={() => { setModal(null); supabase.from('reparto_paciente').select('*').eq('paciente_id', pid).maybeSingle().then(({ data }) => setPlanGuardado(data || null)); limpiar(); cargar() }}/>}
      {modal === 'fuerza' && <ModalFuerza pid={pid} onCerrar={() => { setModal(null); cargar() }} onHecho={() => { limpiar(); cargar() }}/>}
      {libre && (
        <ModalEditarSesion sesion={libre} ejercicios={bibLibre.ejs} etiquetas={bibLibre.ets}
          onCerrar={() => setLibre(null)}
          onGuardado={(id?: string) => {
            // Si la pantalla llegó con unas sesiones concretas, la nueva se suma a ellas; si
            // no, sale sola al recargar (son las suyas).
            if (id && q.ses.length) { const n = new URLSearchParams(sp.toString()); n.set('ses', [...q.ses, id].join(',')); router.replace(`/torno/${pid}/citas?${n}`) }
            else cargar()
          }}/>
      )}

      {!pieza && (cambios.length > 0 || cambiosEval.length > 0) && (
        <div style={{ position: 'fixed', left: 0, right: 0, bottom: 'calc(22px + var(--franja-practica, 0px))', display: 'flex', justifyContent: 'center', zIndex: 20, pointerEvents: 'none' }}>
          <div style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--w)', border: '1px solid var(--bd)',
            borderRadius: 99, padding: '8px 10px 8px 18px', boxShadow: '0 12px 30px rgba(38,40,37,.18)' }}>
            <span style={{ fontSize: 13 }}>
              {[cambios.length > 0 && `${cambios.length} cita${cambios.length === 1 ? '' : 's'} cambiada${cambios.length === 1 ? '' : 's'}`,
                cambiosEval.length > 0 && `${cambiosEval.length} evaluaci${cambiosEval.length === 1 ? 'ón' : 'ones'}`].filter(Boolean).join(' · ')}
            </span>
            {pasos.length > 0 && <button className="btn btn-t btn-sm" onClick={deshacer} title="Vuelve atrás el último toque">↶ Deshacer</button>}
            <button className="btn btn-t btn-sm" onClick={() => { setPintado({}); setAMano({}); setPasos([]); setEvalPlan(Object.fromEntries(evals.map(e => [e.key, e.cita]))) }}>Deshacer todo</button>
            <button className="btn btn-p" data-guia="torno-programar" disabled={guardando} onClick={confirmar}><Ic name="ok" size={13}/> {guardando ? 'Guardando…' : 'Programar'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
