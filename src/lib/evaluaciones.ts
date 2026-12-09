import { supabase } from './supabase'
import { hoyISO } from './fechas'

/**
 * LA EVALUACION NO MIDE NADA.
 *
 * Es solo un nombre para agrupar QUE hay que pasarle a alguien y PARA CUANDO:
 * los tests y cuestionarios de los objetivos de la fase en la que esta. El test
 * se pasa como siempre y cierra el objetivo como siempre; la fase avanza sola
 * porque `faseEn` mira los objetivos logrados. La evaluacion solo da la lista.
 *
 * Por eso su contenido NO SE GUARDA: se calcula cada vez. Guardarlo seria una
 * foto que envejece en cuanto cambies los objetivos de la fase.
 */

export type Pendiente = {
  test: any
  objetivos: string[]
  hecho: boolean
  fecha?: string | null
}

/**
 * AL EMPEZAR o AL SALIR de la fase.
 *
 * La de salida es la de siempre: dice si se pasa a la siguiente. La inicial es el
 * punto de partida y, sobre todo, el sitio donde dejar programados los tests que hoy
 * no se pueden hacer por como esta el paciente y tocan al empezar una fase posterior.
 * No decide nada: no se cierra con una salida ni mueve la fase.
 */
export type Momento = 'inicial' | 'final'

/** La evaluacion de esa fase y ese momento, si existe. Una de cada por fase. */
export async function evaluacionDe(asignacionId: string, faseId: string, momento: Momento = 'final') {
  if (!asignacionId || !faseId) return null
  const { data } = await supabase.from('evaluaciones').select('*')
    .eq('asignacion_id', asignacionId).eq('fase_id', faseId).eq('momento', momento).maybeSingle()
  return data || null
}

/**
 * LAS EVALUACIONES ABIERTAS DE UN PACIENTE, DE UNA SOLA VEZ.
 *
 * La tarjeta del sistema quiere decir "tiene evaluacion el 27" sin montar el
 * bloque entero de la evaluacion, que solo se abre al pulsarla. Una consulta
 * para todas sus asignaciones en vez de una por fase.
 */
export async function evaluacionesDe(pacienteId: string) {
  const m: Record<string, { id: string, fecha: string | null }> = {}
  if (!pacienteId) return m
  // Solo las de salida: la banderita de la tarjeta dice cuando se decide la fase.
  const { data } = await supabase.from('evaluaciones')
    .select('id,asignacion_id,fase_id,fecha').eq('paciente_id', pacienteId).eq('momento', 'final')
  for (const e of data || []) m[e.asignacion_id + '|' + e.fase_id] = { id: e.id, fecha: e.fecha }
  return m
}

export async function abrirEvaluacion(d: {
  pacienteId: string, asignacionId: string, faseId: string,
  fecha?: string | null, citaId?: string | null, momento?: Momento,
}) {
  const { data, error } = await supabase.from('evaluaciones').insert({
    paciente_id: d.pacienteId, asignacion_id: d.asignacionId, fase_id: d.faseId,
    fecha: d.fecha || hoyISO(), cita_id: d.citaId || null, momento: d.momento || 'final',
  }).select().single()
  return error ? { ok: false as const, error: error.message } : { ok: true as const, evaluacion: data }
}

export async function moverEvaluacion(id: string, d: { fecha?: string | null, citaId?: string | null }) {
  const { error } = await supabase.from('evaluaciones')
    .update({ fecha: d.fecha || null, cita_id: d.citaId || null }).eq('id', id)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

export async function borrarEvaluacion(id: string) {
  const { error } = await supabase.from('evaluaciones').delete().eq('id', id)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

export type Hecho = { fecha: string, resultado: string | null, banda: string | null }

/**
 * LO YA PASADO PARA ESTA EVALUACION.
 *
 * Un resultado se atribuye a UNA evaluacion (`evaluacion_id`), pero la salida de la fase
 * 1 y la entrada de la 2 piden muchas veces el mismo test el mismo dia: es una sola
 * medicion y no se repite. Por eso tambien cuenta lo atribuido a OTRA evaluacion del
 * paciente mientras esta estaba abierta (desde que se creo hasta que se cerro).
 *
 * Lo pasado sin evaluacion sigue sin contar: un test pasado por otro motivo no es
 * parte de ninguna evaluacion.
 */
export async function hechosDe(evaluacionId: string): Promise<Record<string, Hecho>> {
  const { data: ev } = await supabase.from('evaluaciones')
    .select('id,paciente_id,created_at,cerrada_el').eq('id', evaluacionId).maybeSingle()
  if (ev == null) return {}
  const { data: suyas } = await supabase.from('evaluaciones').select('id').eq('paciente_id', ev.paciente_id)
  const ids = (suyas || []).map((e: any) => e.id)
  if (ids.length === 0) return {}
  const { data } = await supabase.from('resultados_tests')
    .select('test_id,fecha,resultado,banda,evaluacion_id').in('evaluacion_id', ids)
    .order('fecha', { ascending: false })
  const desde = String(ev.created_at || '').slice(0, 10)
  const hasta = ev.cerrada_el ? String(ev.cerrada_el).slice(0, 10) : null
  const m: Record<string, Hecho> = {}
  for (const r of (data || []) as any[]) {
    const propio = r.evaluacion_id === evaluacionId
    const enSuVentana = r.fecha >= desde && (hasta == null || r.fecha <= hasta)
    if (!propio && !enSuVentana) continue
    if (m[r.test_id] == null) m[r.test_id] = { fecha: r.fecha, resultado: r.resultado || null, banda: r.banda || null }
  }
  return m
}

/**
 * Que le queda por pasar. Sale de los objetivos de la fase, de los tests que los
 * evaluan y de lo que ya se haya registrado DENTRO de esta evaluacion.
 *
 * Un test pasado por otro motivo no cuenta: por eso los resultados llevan
 * `evaluacion_id` y no se mira solo la fecha.
 */
export async function contenidoDe(evaluacionId: string, objetivosDeLaFase: string[]): Promise<Pendiente[]> {
  if (objetivosDeLaFase.length === 0) return []

  const { data: enlaces } = await supabase.from('objetivos_tests')
    .select('objetivo_id, test_id, tests:test_id(id,nombre,descripcion,tipo,imagen_url,items,archivado_el)')
    .in('objetivo_id', objetivosDeLaFase)

  const porTest: Record<string, Pendiente> = {}
  ;(enlaces || []).forEach((e: any) => {
    const t = Array.isArray(e.tests) ? e.tests[0] : e.tests
    if (t == null) return
    // Archivado: no se le puede pasar a nadie, asi que no se puede pedir en una
    // evaluacion. Lo ya registrado con el sigue donde estaba.
    if (t.archivado_el != null) return
    if (porTest[t.id] == null) porTest[t.id] = { test: t, objetivos: [], hecho: false }
    porTest[t.id].objetivos.push(e.objetivo_id)
  })

  const ids = Object.keys(porTest)
  if (ids.length === 0) return []

  const hechos = await hechosDe(evaluacionId)
  Object.entries(hechos).forEach(([tid, h]) => {
    if (porTest[tid]) { porTest[tid].hecho = true; porTest[tid].fecha = h.fecha }
  })

  return Object.values(porTest)
}

/** Los objetivos de una fase que ESTE paciente lleva de verdad. */
export async function objetivosDeFaseDelPaciente(pacienteId: string, objetivosDeLaFase: string[]) {
  if (objetivosDeLaFase.length === 0) return []
  const { data } = await supabase.from('pacientes_objetivos')
    .select('objetivo_id').eq('paciente_id', pacienteId).in('objetivo_id', objetivosDeLaFase)
  return (data || []).map((r: any) => r.objetivo_id)
}

/**
 * La evaluacion abierta a la que pertenece este test, si alguna.
 *
 * Se resuelve AQUI y no en la pantalla que pasa el test: el proceso de pasar un
 * test no cambia —se hace como siempre—, y que ademas cuente para la evaluacion
 * que tenga abierta es consecuencia, no un paso mas que alguien deba acordarse
 * de dar. Si se pidiera a cada pantalla, la que se olvidara dejaria la
 * evaluacion eternamente a medias sin que nadie supiera por que.
 */
export async function evaluacionAbiertaPara(pacienteId: string, testId: string): Promise<string | null> {
  // Sin filtrar por `estado`: nadie lo escribe al crearla, asi que exigir
  // 'abierta' dejaba siempre cero evaluaciones y ningun resultado se atribuia.
  // Solo las que siguen abiertas: un resultado de hoy no pertenece a una evaluacion
  // que ya se cerro con su conclusion.
  const { data: evs } = await supabase.from('evaluaciones')
    .select('id,fase_id,fecha').eq('paciente_id', pacienteId).is('cerrada_el', null)
  if (evs == null || evs.length === 0) return null

  // Lo pedido A MANO (suelta o añadido a una fase) manda: es justo para lo que se programó.
  const { data: aMano } = await supabase.from('evaluaciones_tests')
    .select('evaluacion_id').eq('test_id', testId).eq('extra', true).in('evaluacion_id', evs.map((e: any) => e.id))
  if (aMano && aMano.length > 0) {
    const cand = evs.filter((e: any) => aMano.some((r: any) => r.evaluacion_id === e.id))
    cand.sort((a: any, b: any) => String(a.fecha || '').localeCompare(String(b.fecha || '')))
    return cand[0].id
  }

  const { data: objs } = await supabase.from('objetivos_tests')
    .select('objetivo_id').eq('test_id', testId)
  const ids = (objs || []).map((r: any) => r.objetivo_id)
  if (ids.length === 0) return null

  // Los objetivos de una fase salen de las SESIONES que lleva dentro; la tabla
  // `sistema_fase_objetivos` quedo sin escribirse al hacer ese cambio, y mirarla
  // aqui era mirar un sitio siempre vacio.
  const fases = evs.map((e: any) => e.fase_id).filter(Boolean)
  if (fases.length === 0) return null
  const { data: rel } = await supabase.from('sistema_fase_sesiones')
    .select('fase_id, sesiones(sesiones_objetivos(objetivo_id))').in('fase_id', fases)

  const conEsteTest = new Set<string>()
  ;(rel || []).forEach((r: any) => {
    const ses = Array.isArray(r.sesiones) ? r.sesiones[0] : r.sesiones
    const tiene = (ses?.sesiones_objetivos || []).some((o: any) => ids.includes(o.objetivo_id))
    if (tiene) conEsteTest.add(r.fase_id)
  })

  // La mas reciente de las que encajan: si hay dos fases con el mismo test, el
  // resultado de hoy es de la que se esta evaluando ahora.
  const candidatas = evs.filter((e: any) => conEsteTest.has(e.fase_id))
  if (candidatas.length === 0) return null
  candidatas.sort((a: any, b: any) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
  return candidatas[0].id
}

/* ─── LO QUE DE VERDAD HAY QUE MIRAR ─────────────────────────────────────────
 *
 * La lista de tests no contestaba la pregunta. La fase no se cierra pasando
 * tests: se cierra cuando sus OBJETIVOS estan logrados, y un objetivo puede
 * quedarse abierto por tres motivos distintos que la lista de tests no
 * distinguia —falta pasar su test, el paciente no lo lleva, o no tiene con que
 * medirse—. Los tres se arreglan en sitios distintos, asi que hay que decir
 * cual es.
 */

export type TestEnEvaluacion = {
  test: any
  hecho: boolean
  fecha?: string | null
  /** Los items concretos con los que se comprueba. Vacio = el test entero. */
  items: string[]
  /** Lo que dio, si ya se paso: positivo/negativo y, en los de puntuacion, la banda. */
  resultado?: string | null
  banda?: string | null
}

export type ObjetivoEnEvaluacion = {
  id: string
  nombre: string
  imagen_url?: string | null
  /** El paciente lo tiene en su ficha. Si no, no hay nada que pasarle. */
  lleva: boolean
  logrado: boolean
  tests: TestEnEvaluacion[]
  /** Por que sigue abierto, en una linea. Vacio si esta logrado. */
  motivo: string
}

export async function resumenDeEvaluacion(
  evaluacionId: string, pacienteId: string, objetivosDeLaFase: string[],
): Promise<ObjetivoEnEvaluacion[]> {
  if (objetivosDeLaFase.length === 0) return []

  const [{ data: dObj }, { data: dPac }, { data: dEnl }] = await Promise.all([
    supabase.from('objetivos').select('id,nombre,imagen_url').in('id', objetivosDeLaFase),
    supabase.from('pacientes_objetivos').select('objetivo_id,logrado,nombre')
      .eq('paciente_id', pacienteId).in('objetivo_id', objetivosDeLaFase),
    supabase.from('objetivos_tests')
      .select('objetivo_id, item, tests:test_id(id,nombre,descripcion,tipo,imagen_url,items,archivado_el)')
      .in('objetivo_id', objetivosDeLaFase),
  ])

  // Lo ya registrado para esta evaluacion. Ver `hechosDe`.
  const hechos = await hechosDe(evaluacionId)
  const hecho: Record<string, string> = {}
  Object.entries(hechos).forEach(([tid, h]) => { hecho[tid] = h.fecha })

  const delPaciente: Record<string, any> = {}
  ;(dPac || []).forEach((r: any) => { delPaciente[r.objetivo_id] = r })

  // Un mismo test puede estar colgado dos veces del mismo objetivo con items
  // distintos: es UN test que se pasa una vez, con dos items que mirar.
  const porObjetivo: Record<string, TestEnEvaluacion[]> = {}
  ;(dEnl || []).forEach((e: any) => {
    const t = Array.isArray(e.tests) ? e.tests[0] : e.tests
    // Archivado: no se le puede pasar a nadie, asi que no se puede pedir.
    if (t == null || t.archivado_el != null) return
    if (porObjetivo[e.objetivo_id] == null) porObjetivo[e.objetivo_id] = []
    let fila = porObjetivo[e.objetivo_id].find(p => p.test.id === t.id)
    if (fila == null) {
      fila = { test: t, hecho: hecho[t.id] != null, fecha: hecho[t.id] || null, items: [],
        resultado: hechos[t.id]?.resultado || null, banda: hechos[t.id]?.banda || null }
      porObjetivo[e.objetivo_id].push(fila)
    }
    if (e.item && fila.items.includes(e.item) === false) fila.items.push(e.item)
  })

  const filas = objetivosDeLaFase.map(id => {
    const suyo = delPaciente[id]
    const tests = porObjetivo[id] || []
    const lleva = suyo != null
    const logrado = !!suyo?.logrado
    // El nombre sale de SU copia cuando la tiene: es el que el paciente ve.
    const dela = (dObj || []).find((o: any) => o.id === id)
    const nombre = suyo?.nombre || dela?.nombre || 'Objetivo'

    let motivo = ''
    if (logrado === false) {
      if (lleva === false) motivo = 'El paciente no lleva este objetivo: añádeselo desde su ficha.'
      else if (tests.length === 0) motivo = 'Este objetivo no tiene con qué medirse: engánchale un test en Biblioteca → Objetivos.'
      else {
        const faltan = tests.filter(t => t.hecho === false).map(t => t.test.nombre)
        motivo = faltan.length === 0
          ? 'Pasado todo, pero sigue abierto: alguna parte se cierra a mano desde su ficha.'
          : 'Falta pasar: ' + faltan.join(', ') + '.'
      }
    }
    return { id, nombre, imagen_url: dela?.imagen_url || null, lleva, logrado, tests, motivo }
  })

  // Primero lo que falta: es a lo que se viene.
  return filas.sort((a, b) => Number(a.logrado) - Number(b.logrado))
}

/* ─── PARA CUANDO, TEST A TEST ───────────────────────────────────────────────
 *
 * La evaluacion tenia UN dia, y una evaluacion de verdad se reparte: tres el
 * jueves y el resto el lunes. Esto guarda el dia de cada test —solo el dia; QUE
 * tests toca se sigue calculando de los objetivos cada vez, que es lo que
 * permite cambiar los objetivos de la fase sin que la evaluacion envejezca.
 *
 * Sin fila = sin dia asignado: entra en el dia general de la evaluacion.
 */

export type DiaDeTest = { test_id: string, fecha: string | null, cita_id: string | null }

export async function diasDeEvaluacion(evaluacionId: string): Promise<Record<string, DiaDeTest>> {
  const { data } = await supabase.from('evaluaciones_tests')
    .select('test_id,fecha,cita_id').eq('evaluacion_id', evaluacionId)
  const m: Record<string, DiaDeTest> = {}
  ;(data || []).forEach((r: any) => { m[r.test_id] = r })
  return m
}

/** Pone o quita el dia de un test. `fecha` en null lo devuelve al dia general. */
export async function fijarDiaDeTest(evaluacionId: string, testId: string, fecha: string | null) {
  if (fecha == null) {
    const { error } = await supabase.from('evaluaciones_tests')
      .delete().eq('evaluacion_id', evaluacionId).eq('test_id', testId)
    return error ? { ok: false as const, error: error.message } : { ok: true as const }
  }
  const { error } = await supabase.from('evaluaciones_tests')
    .upsert({ evaluacion_id: evaluacionId, test_id: testId, fecha }, { onConflict: 'evaluacion_id,test_id' })
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

/**
 * Que hay que pasar cada dia, para la planificacion.
 *
 * Devuelve, por fecha, los tests que tocan: los que tienen dia propio en el suyo
 * y los demas en el dia general de su evaluacion.
 */
export type TestDelDia = {
  evaluacionId: string, faseId: string, asignacionId: string, test: any,
  /** Los items concretos que se miran. Vacio = el test entero. */
  items: string[],
}

export async function testsPorDia(pacienteId: string): Promise<Record<string, TestDelDia[]>> {
  const { data: evs } = await supabase.from('evaluaciones')
    .select('id,fecha,fase_id,asignacion_id').eq('paciente_id', pacienteId)
  if (evs == null || evs.length === 0) return {}

  const ids = evs.map((e: any) => e.id)

  // 1. Los que tienen DIA PROPIO. Sin fila no es que no toque: es que va en el dia
  //    general de su evaluacion, que es el caso normal mientras no repartas nada.
  const { data: dias } = await supabase.from('evaluaciones_tests')
    .select('evaluacion_id,test_id,fecha').in('evaluacion_id', ids)
  const propio: Record<string, string> = {}
  ;(dias || []).forEach((r: any) => { if (r.fecha) propio[r.evaluacion_id + '|' + r.test_id] = r.fecha })

  // 2. Que tests pide cada fase. Sus objetivos salen de las sesiones que lleva dentro.
  const fases = Array.from(new Set(evs.map((e: any) => e.fase_id).filter(Boolean)))
  const { data: rel } = fases.length > 0
    ? await supabase.from('sistema_fase_sesiones')
        .select('fase_id, sesiones(sesiones_objetivos(objetivo_id))').in('fase_id', fases)
    : { data: [] as any[] }
  const objsDeFase: Record<string, string[]> = {}
  ;(rel || []).forEach((r: any) => {
    const ses = Array.isArray(r.sesiones) ? r.sesiones[0] : r.sesiones
    ;(ses?.sesiones_objetivos || []).forEach((o: any) => {
      if (objsDeFase[r.fase_id] == null) objsDeFase[r.fase_id] = []
      if (objsDeFase[r.fase_id].includes(o.objetivo_id) === false) objsDeFase[r.fase_id].push(o.objetivo_id)
    })
  })

  const todosObj = Array.from(new Set(Object.values(objsDeFase).flat()))
  // Los añadidos a mano a una fase (las sueltas van por `pendientesHoy`).
  const extrasPorDia: Record<string, TestDelDia[]> = {}
  const deFase = evs.filter((e: any) => e.fase_id)
  if (deFase.length > 0) {
    const { data: ex } = await supabase.from('evaluaciones_tests')
      .select('evaluacion_id,test_id,items,fecha, tests:test_id(*)').in('evaluacion_id', deFase.map((e: any) => e.id)).eq('extra', true)
    ;(ex || []).forEach((r: any) => {
      const ev = deFase.find((e: any) => e.id === r.evaluacion_id), t = Array.isArray(r.tests) ? r.tests[0] : r.tests
      const f = r.fecha || ev?.fecha
      if (!ev || !t || !f || t.archivado_el) return
      ;(extrasPorDia[f] ||= []).push({ evaluacionId: ev.id, faseId: ev.fase_id, asignacionId: ev.asignacion_id, test: t, items: r.items || [] })
    })
  }
  if (todosObj.length === 0) return extrasPorDia

  // 3. Fuera solo lo YA LOGRADO. Que el paciente no lleve el objetivo en su ficha
  //    no quita el test de la sala: lo has programado para ese dia, asi que toca —y
  //    pasarlo es justo lo que puede abrirlo o cerrarlo—.
  const { data: suyos } = await supabase.from('pacientes_objetivos')
    .select('objetivo_id,logrado').eq('paciente_id', pacienteId).in('objetivo_id', todosObj)
  const cerrados = new Set((suyos || []).filter((r: any) => r.logrado === true).map((r: any) => r.objetivo_id))

  const { data: enl } = await supabase.from('objetivos_tests')
    .select('objetivo_id,test_id,item, tests:test_id(*)').in('objetivo_id', todosObj)

  const porDia: Record<string, TestDelDia[]> = {}
  evs.forEach((ev: any) => {
    const mios = (objsDeFase[ev.fase_id] || []).filter(id => cerrados.has(id) === false)
    if (mios.length === 0) return
    // Un mismo test puede venir de dos objetivos y con items distintos: es UN test
    // que se pasa una vez. Si en algun sitio cuelga entero, manda eso.
    const por: Record<string, { test: any, items: string[], entero: boolean }> = {}
    ;(enl || []).forEach((r: any) => {
      if (mios.includes(r.objetivo_id) === false) return
      const t = Array.isArray(r.tests) ? r.tests[0] : r.tests
      if (t == null || t.archivado_el != null) return
      if (por[t.id] == null) por[t.id] = { test: t, items: [], entero: false }
      if (r.item == null) por[t.id].entero = true
      else if (por[t.id].items.includes(r.item) === false) por[t.id].items.push(r.item)
    })
    Object.values(por).forEach(x => {
      const f = propio[ev.id + '|' + x.test.id] || ev.fecha
      if (f == null) return
      if (porDia[f] == null) porDia[f] = []
      porDia[f].push({
        evaluacionId: ev.id, faseId: ev.fase_id, asignacionId: ev.asignacion_id,
        test: x.test, items: x.entero ? [] : x.items,
      })
    })
  })
  Object.entries(extrasPorDia).forEach(([f, l]) => l.forEach(x => {
    const ya = (porDia[f] ||= []).find(y => y.test.id === x.test.id)
    if (ya) { if (ya.items.length && x.items.length) ya.items = Array.from(new Set([...ya.items, ...x.items])); else ya.items = [] }
    else porDia[f].push(x)
  }))
  return porDia
}

// ---------------------------------------------------------------------------
// LA CONCLUSION DE LA EVALUACION
//
// La evaluacion se diseno como un contenedor DERIVADO: no guarda su contenido
// a proposito, para que no envejezca al cambiar los objetivos de la fase. Eso
// sigue igual. Pero la conclusion no es contenido derivado: es un dato nuevo
// que solo existe ese dia -"sigue positivo pero mejora, mantenemos fase"- y
// sin el, dentro de un ano, sabras que avanzo de fase pero no por que.
//
// No manda sobre nada: la fase sigue avanzando por sus objetivos. Si la
// conclusion dice "avanza" y los objetivos no estan, esa contradiccion se ve,
// que ya es informacion.
// ---------------------------------------------------------------------------

export const SALIDAS = [
  { valor: 'avanza',    nombre: 'Avanza de fase',       color: '#3E7179', fondo: '#EBF4F5' },
  { valor: 'repite',    nombre: 'Repite fase',          color: '#7A5800', fondo: '#FBF1DC' },
  { valor: 'replantea', nombre: 'Se replantea el ciclo', color: '#B4544F', fondo: '#F9ECEB' },
] as const

export type Salida = typeof SALIDAS[number]['valor']

export const salidaDe = (v?: string | null) => SALIDAS.find(s => s.valor === v) || null

export async function cerrarEvaluacion(evaluacionId: string, d: {
  pacienteId: string, faseNombre?: string, salida: Salida, conclusion?: string,
}) {
  let quien = ''
  try {
    const { data } = await supabase.auth.getUser()
    quien = data?.user?.email || ''
  } catch { /* sin sesion: se queda sin firma */ }

  const { error } = await supabase.from('evaluaciones').update({
    cerrada_el: new Date().toISOString(),
    salida: d.salida,
    conclusion: (d.conclusion || '').trim() || null,
    cerrada_por: quien || null,
  }).eq('id', evaluacionId)
  if (error) return { ok: false as const, error: error.message }

  const s = salidaDe(d.salida)
  await supabase.from('eventos_paciente').insert({
    paciente_id: d.pacienteId,
    tipo: 'evaluacion_cerrada',
    titulo: `Evaluación cerrada${d.faseNombre ? ': ' + d.faseNombre : ''}`,
    descripcion: [s?.nombre, (d.conclusion || '').trim()].filter(Boolean).join(' · ') || null,
    fecha: hoyISO(),
  })
  return { ok: true as const }
}

/** Volver a abrirla. Lo escrito se borra: media conclusion miente mas que ninguna. */
export async function reabrirEvaluacion(evaluacionId: string) {
  const { error } = await supabase.from('evaluaciones')
    .update({ cerrada_el: null, salida: null, conclusion: null, cerrada_por: null })
    .eq('id', evaluacionId)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

/**
 * LA DECISIÓN DE LA EVALUACIÓN (ciclo por evaluación): «pasa» a la siguiente fase o se
 * «alarga» unas semanas. Va en la evaluación de salida de esa fase (una por fase): si no
 * existe se crea. «Pasa» la cierra con fecha de hoy; «alarga» suma semanas y la deja abierta.
 */
export async function decidirFase(d: { pacienteId: string, asignacionId: string, faseId: string, decision: 'pasa' | 'alarga', semanas?: number }) {
  let ev: any = await evaluacionDe(d.asignacionId, d.faseId, 'final')
  if (!ev) {
    const r = await abrirEvaluacion({ pacienteId: d.pacienteId, asignacionId: d.asignacionId, faseId: d.faseId, fecha: hoyISO(), momento: 'final' })
    if (r.ok === false) return r
    ev = r.evaluacion
  }
  const cambios: any = d.decision === 'pasa'
    ? { decision: 'pasa', cerrada_el: new Date().toISOString() }
    : { decision: 'alarga', alarga_semanas: (Number(ev.alarga_semanas) || 0) + (d.semanas || 2) }
  const { error } = await supabase.from('evaluaciones').update(cambios).eq('id', ev.id)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

// ---------------------------------------------------------------------------
// EVALUACIONES SUELTAS Y AÑADIDOS (sql/evaluaciones-sueltas.sql)
//
// Una evaluación sin ciclo: «evaluar esto para tal día». Sale de la revaloración, de la
// ficha o de terminar un test. Sus tests van en `evaluaciones_tests` con los ítems que se
// miran (vacío = el test entero). En la de un ciclo, una fila `extra` es algo añadido a
// mano además de lo que piden los objetivos de la fase.
//
// Medir sigue siendo pasar el test como siempre: el resultado se atribuye a la evaluación
// (`evaluacionAbiertaPara`) y, cuando ya está todo lo suyo, la suelta se cierra sola.
// ---------------------------------------------------------------------------

export type OrigenEvaluacion = 'revaloracion' | 'ficha' | 'test'
export type TestPedido = { test_id: string, items: string[] }

export async function crearEvaluacionSuelta(d: {
  pacienteId: string, fecha: string, origen: OrigenEvaluacion, tests: TestPedido[], nota?: string | null,
}) {
  if (!d.pacienteId || d.tests.length === 0) return { ok: false as const, error: 'No hay nada que evaluar' }
  const { data: ev, error } = await supabase.from('evaluaciones').insert({
    paciente_id: d.pacienteId, asignacion_id: null, fase_id: null, fecha: d.fecha,
    momento: 'final', origen: d.origen, nota: d.nota || null,
  }).select('id').single()
  if (error || !ev) return { ok: false as const, error: error?.message || 'No se ha podido crear' }
  const filas = d.tests.map(t => ({ evaluacion_id: ev.id, test_id: t.test_id, fecha: d.fecha, items: t.items || [], extra: true }))
  const { error: e2 } = await supabase.from('evaluaciones_tests').insert(filas)
  if (e2) { await supabase.from('evaluaciones').delete().eq('id', ev.id); return { ok: false as const, error: e2.message } }
  return { ok: true as const, id: ev.id as string }
}

/** Añadir tests o ítems a una evaluación que ya existe (la de una fase de un ciclo). */
export async function anadirAEvaluacion(evaluacionId: string, tests: TestPedido[], fecha?: string | null) {
  if (!evaluacionId || tests.length === 0) return { ok: true as const }
  const { error } = await supabase.from('evaluaciones_tests').upsert(
    tests.map(t => ({ evaluacion_id: evaluacionId, test_id: t.test_id, fecha: fecha || null, items: t.items || [], extra: true })),
    { onConflict: 'evaluacion_id,test_id' })
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

/** Lo añadido a mano a una evaluación (no lo que piden los objetivos de la fase). */
export async function extrasDe(evaluacionId: string): Promise<{ test: any, items: string[], fecha: string | null }[]> {
  const { data } = await supabase.from('evaluaciones_tests')
    .select('test_id,items,fecha,extra, tests:test_id(*)').eq('evaluacion_id', evaluacionId).eq('extra', true)
  return (data || []).map((r: any) => ({ test: Array.isArray(r.tests) ? r.tests[0] : r.tests, items: r.items || [], fecha: r.fecha || null }))
    .filter(x => x.test)
}

export async function quitarDeEvaluacion(evaluacionId: string, testId: string) {
  const { error } = await supabase.from('evaluaciones_tests').delete().eq('evaluacion_id', evaluacionId).eq('test_id', testId)
  if (error) return { ok: false as const, error: error.message }
  // Una suelta que se queda sin nada, fuera.
  const { data: ev } = await supabase.from('evaluaciones').select('id,fase_id').eq('id', evaluacionId).maybeSingle()
  if (ev && ev.fase_id == null) {
    const { count } = await supabase.from('evaluaciones_tests').select('test_id', { count: 'exact', head: true }).eq('evaluacion_id', evaluacionId)
    if (!count) await supabase.from('evaluaciones').delete().eq('id', evaluacionId)
  }
  return { ok: true as const }
}

/** Pasarlo a otro día (el botón «Otro día» del taller, o cambiar la fecha en la ficha). */
export async function moverTestDeEvaluacion(evaluacionId: string, testId: string, fecha: string) {
  const { error } = await supabase.from('evaluaciones_tests').update({ fecha }).eq('evaluacion_id', evaluacionId).eq('test_id', testId)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

export type EvaluacionPendiente = {
  evaluacionId: string, origen: string | null, faseId: string | null, test: any, items: string[],
  fecha: string | null, hecho: boolean, nota: string | null,
}

/**
 * LO QUE TIENE PENDIENTE DE EVALUAR (ficha y taller): las sueltas abiertas y lo añadido a
 * mano a las de sus ciclos. Lo de los objetivos de cada fase sigue en su ciclo, como siempre.
 */
export async function pendientesDe(pacienteId: string): Promise<EvaluacionPendiente[]> {
  if (!pacienteId) return []
  const { data: evs } = await supabase.from('evaluaciones')
    .select('id,fecha,fase_id,origen,nota,created_at').eq('paciente_id', pacienteId).is('cerrada_el', null)
  if (!evs || evs.length === 0) return []
  const { data: filas } = await supabase.from('evaluaciones_tests')
    .select('evaluacion_id,test_id,items,fecha,extra, tests:test_id(*)').in('evaluacion_id', evs.map((e: any) => e.id)).eq('extra', true)
  if (!filas || filas.length === 0) return []
  // Hecho = ya hay un resultado de ese test desde que se programó.
  const tids = Array.from(new Set(filas.map((f: any) => f.test_id)))
  const { data: res } = await supabase.from('resultados_tests').select('test_id,fecha,created_at')
    .eq('paciente_id', pacienteId).in('test_id', tids)
  const out: EvaluacionPendiente[] = []
  for (const f of filas as any[]) {
    const ev = evs.find((e: any) => e.id === f.evaluacion_id)
    const t = Array.isArray(f.tests) ? f.tests[0] : f.tests
    if (!ev || !t || t.archivado_el) continue
    const desde = String(ev.created_at || '')
    const hecho = (res || []).some((r: any) => r.test_id === f.test_id && String(r.created_at || '') >= desde)
    out.push({ evaluacionId: ev.id, origen: ev.origen || null, faseId: ev.fase_id || null, test: t, items: f.items || [],
      fecha: f.fecha || ev.fecha || null, hecho, nota: ev.nota || null })
  }
  return out.sort((a, b) => String(a.fecha || '9999').localeCompare(String(b.fecha || '9999')))
}

/** Para el taller: lo que toca hoy o ya tocaba y sigue sin medir. */
export async function pendientesHoy(pacienteId: string, dia: string) {
  return (await pendientesDe(pacienteId)).filter(p => !p.hecho && (p.fecha == null || p.fecha <= dia))
}

/** Una suelta con todo medido se cierra sola (tras guardar un test). */
export async function cerrarSueltaSiCompleta(evaluacionId: string | null) {
  if (!evaluacionId) return
  const { data: ev } = await supabase.from('evaluaciones').select('id,paciente_id,fase_id,created_at,cerrada_el').eq('id', evaluacionId).maybeSingle()
  if (!ev || ev.fase_id != null || ev.cerrada_el) return
  const p = (await pendientesDe(ev.paciente_id)).filter(x => x.evaluacionId === evaluacionId)
  if (p.length > 0 && p.every(x => x.hecho)) await supabase.from('evaluaciones').update({ cerrada_el: new Date().toISOString() }).eq('id', evaluacionId)
}

/** «Evaluar en 1 mes»… de hoy a la fecha. */
export function fechaEn(cuanto: '2s' | '1m' | '2m' | '3m' | '6m', desde = hoyISO()): string {
  const d = new Date(desde + 'T12:00:00')
  if (cuanto === '2s') d.setDate(d.getDate() + 14)
  else d.setMonth(d.getMonth() + Number(cuanto[0]))
  return d.toISOString().slice(0, 10)
}

export const ORIGENES: Record<string, string> = { revaloracion: 'de su revaloración', ficha: 'puesto en su ficha', test: 'tras un test' }
