import { supabase } from './supabase'
import { hoyISO, inicioDeMes } from '@/lib/fechas'

export type BonoTipo = {
  id: string
  nombre: string
  dias_semana: number
  descripcion: string | null
  orden: number
  activo: boolean
  // Modalidad y sesiones: ver lib/bonoSesiones.ts. Opcionales porque las filas
  // creadas antes del cambio no las traen; ahí `modalidad` se lee como mensual.
  modalidad?: string | null
  sesiones?: number | null
  caduca_meses?: number | null
}

/**
 * LOS SUELTOS SE QUEDAN FUERA SALVO QUE SE PIDAN.
 *
 * Una venta suelta —una valoracion, una sesion individual— vive en esta misma
 * tabla desde que el catalogo se unifico, pero NO se asigna a nadie: no crea
 * fila en `bonos`. Ofrecerla en un selector de "asignar bono" crearia una cuota
 * mensual fantasma que apareceria en Cobros todos los meses.
 *
 * Por eso el defecto excluye: todos los selectores escritos antes de que los
 * sueltos existieran siguen siendo correctos sin tocarlos. Los pide quien los
 * necesita —Ajustes, Finanzas, Valoracion— y sabe que hacer con ellos.
 */
export async function cargarBonosTipos(soloActivos = true, incluirSueltos = false): Promise<BonoTipo[]> {
  let q = supabase.from('bonos_tipos').select('*').order('orden')
  if (soloActivos) q = q.eq('activo', true)
  if (!incluirSueltos) q = q.or('modalidad.is.null,modalidad.neq.suelto')
  const { data, error } = await q
  if (error) { console.error('Error cargando bonos_tipos:', error.message); return [] }
  return data || []
}

// Cambia el estado de pago de un bono Y registra el evento en el historial del paciente.
// Usar SIEMPRE esta función en vez de update directo, para que quede traza.
export async function cambiarEstadoPago(bono: { id: string, paciente_id: string, estado_pago?: string }, nuevoEstado: string) {
  const anterior = bono.estado_pago || 'pendiente'
  if (anterior === nuevoEstado) return { ok: true }

  const { error } = await supabase.from('bonos').update({ estado_pago: nuevoEstado }).eq('id', bono.id)
  if (error) return { ok: false, error: error.message }

  const LBL: Record<string,string> = { pagado: 'Pagado', pendiente: 'Pendiente', impago: 'Impago' }
  await supabase.from('eventos_paciente').insert({
    paciente_id: bono.paciente_id,
    tipo: 'pago_bono',
    titulo: `Estado de pago: ${LBL[nuevoEstado] || nuevoEstado}`,
    descripcion: `Cambiado de "${LBL[anterior] || anterior}" a "${LBL[nuevoEstado] || nuevoEstado}".`,
    fecha: hoyISO(),
  })
  return { ok: true }
}

// ---------------------------------------------------------------------------
// PRECIO. Único sitio donde se decide qué vale un plan y qué vale un bono.
// Estaba escrito seis veces (ResumenTab, PlanesTab x2, ImpuestosTab x2,
// RentabilidadTab) y ya divergía en los redondeos.
// ---------------------------------------------------------------------------

export const redondear = (n: number) => Math.round(n * 100) / 100

export type Plan = {
  bono_tipo: string
  nombre?: string | null
  precio_base: number
  precio_final?: number | null
  iva: number
}

// Precio final (con IVA) de un plan. `precio_final` es un derivado guardado:
// mientras exista en la tabla manda él, y si falta se recalcula desde la base.
export function precioFinalPlan(plan?: Plan | null): number {
  if (!plan) return 0
  if (plan.precio_final != null) return Number(plan.precio_final)
  return redondear(Number(plan.precio_base) * (1 + Number(plan.iva) / 100))
}

// Desglose fiscal de un plan: qué parte es base y qué parte es IVA repercutido.
export function desglosePlan(plan?: Plan | null): { base: number, iva: number, final: number } {
  const final = precioFinalPlan(plan)
  const pct = Number(plan?.iva || 0)
  const base = pct > 0 ? redondear(final / (1 + pct / 100)) : final
  return { base, iva: redondear(final - base), final }
}

// Índice tipo de bono -> plan. Lo usan las cuatro pestañas.
export function indicePlanes(planes: Plan[] = []): Record<string, Plan> {
  const idx: Record<string, Plan> = {}
  planes.forEach(p => { idx[p.bono_tipo] = p })
  return idx
}

// Lo que ingresa un bono concreto: precio de su plan menos su descuento.
export function precioBono(bono: any, idx: Record<string, Plan>): number {
  return precioConDescuento(precioFinalPlan(idx[bono?.tipo]), bono)
}

export const TIPOS_DESCUENTO = [
  { id: 'porcentaje', label: '% Porcentaje',   ayuda: 'Ej. 10 → un 10% menos' },
  { id: 'fijo',       label: '€ Importe fijo', ayuda: 'Ej. 8 → ocho euros menos' },
  { id: 'precio',     label: '€ Precio pactado', ayuda: 'Ej. 55 → paga 55 € y punto' },
] as const

export const LBL_DESCUENTO: Record<string, string> = {
  porcentaje: 'Porcentaje', fijo: 'Importe fijo', precio: 'Precio pactado',
}

/**
 * Lo que paga un bono, aplicando su descuento. precioBase = precio del plan.
 *
 * Tres formas de decir lo mismo, y la tercera existe por los céntimos: un
 * porcentaje sobre 63 € deja cosas como 55,44 €, que nadie cobra. Con
 * `precio` guardas directamente lo acordado —"a ella la cuota le queda en
 * 55 €"— y el descuento se calcula al revés solo para enseñarlo.
 *
 * Es también lo más fiel a la conversación real: con un cliente se pacta un
 * precio, no un coeficiente.
 */
export function precioConDescuento(precioBase: number, bono: { descuento_tipo?: string|null, descuento_valor?: number|null }): number {
  // SIN CUOTA ESTE MES: ese mes no se cobra, así que no vale nada (ni previsto ni pendiente).
  if ((bono as any)?.estado_pago === SIN_CUOTA) return 0
  const valor = bono?.descuento_valor
  if (!bono?.descuento_tipo || valor == null) return precioBase
  // Ojo: el precio pactado SÍ admite 0 (una cuota regalada), así que no vale
  // descartar por falsy como hacen los otros dos.
  if (bono.descuento_tipo === 'precio') return Math.max(0, redondear(Number(valor)))
  if (!valor) return precioBase
  if (bono.descuento_tipo === 'porcentaje') return Math.max(0, redondear(precioBase * (1 - Number(valor)/100)))
  if (bono.descuento_tipo === 'fijo')       return Math.max(0, redondear(precioBase - Number(valor)))
  return precioBase
}

/** Cuánto se le está descontando, en euros, sea cual sea la forma de decirlo. */
export function importeDescuento(precioBase: number, bono: any): number {
  return redondear(precioBase - precioConDescuento(precioBase, bono))
}

/** Cómo se le explica el descuento a alguien que mira la ficha. */
export function textoDescuento(precioBase: number, bono: any): string | null {
  if (!bono?.descuento_tipo || bono?.descuento_valor == null) return null
  const final = precioConDescuento(precioBase, bono)
  const ahorro = redondear(precioBase - final)
  const motivo = bono.descuento_motivo ? ` (${bono.descuento_motivo})` : ''
  if (bono.descuento_tipo === 'precio')     return `Precio pactado ${final.toFixed(2)} € · ${ahorro.toFixed(2)} € menos${motivo}`
  if (bono.descuento_tipo === 'porcentaje') return `${bono.descuento_valor}% · ${ahorro.toFixed(2)} € menos${motivo}`
  return `${Number(bono.descuento_valor).toFixed(2)} € menos${motivo}`
}

// ---------------------------------------------------------------------------
// QUÉ CUENTA COMO INGRESO DE UN MES
//
// Hay dos cosas distintas metidas en la misma tabla y no se cobran igual:
//
//   CUOTA MENSUAL   → se repite todos los meses. Vale como ingreso recurrente.
//   BONO DE SESIONES → se vende una vez. Vale como ingreso UNA vez, el mes que
//                      se vendió, y luego se gasta a lo largo de dos o tres.
//
// Contar los de sesiones por `activo`, que es lo que hacía Finanzas, los suma
// otra vez cada mes mientras al paciente le queden sesiones. Y como
// `renovarCuotas` ya no los toca, nadie los desactiva nunca: seguirían sumando
// para siempre. Ocho sesiones vendidas en septiembre aparecerían como ingreso
// en septiembre, octubre y noviembre.
// ---------------------------------------------------------------------------

/** true si el bono es una venta puntual (sesiones) y no una cuota que se repite. */
export const esVentaPuntual = (b: any) => b?.sesiones_totales != null

/** Las cuotas que se repiten cada mes. Lo único que sirve para prever. */
export function cuotasRecurrentes(bonos: any[] = []): any[] {
  return bonos.filter(b => b.activo && !esVentaPuntual(b))
}

/**
 * Lo que se factura en un mes: TODO lo que lleva ese mes y año, sea cuota o
 * venta puntual. Una sola regla para los dos.
 *
 * Antes esto tenía dos: las ventas por mes y las cuotas por `activo`. Funcionó
 * mientras "activo" y "este mes" significaban lo mismo, y dejó de funcionar en
 * cuanto se pudo dejar una cuota preparada para septiembre. El resultado era un
 * previsto que sumaba las cuotas de septiembre con las ventas de agosto, y que
 * se dejaba fuera los bonos de sesiones de cualquier mes que no fuera el de hoy.
 *
 * `activo` dice si un bono sigue vigente, no de qué mes es. Para preguntar por
 * un mes hay que preguntar por el mes.
 */
export function ingresoDelMes(bonos: any[] = [], mes: number, anio: number): any[] {
  return bonos.filter(b => b.mes === mes && b.anio === anio)
}

/**
 * Quita un bono asignado por error.
 *
 * SOLO SI NO SE HA COBRADO. Un bono cobrado tiene una factura detrás, y las
 * facturas son inmutables por ley: borrarlo dejaría un documento fiscal
 * apuntando a algo que ya no existe. Para deshacer un cobro está la
 * rectificativa, que es lo que Hacienda espera ver.
 *
 * Si la comprobación falla, NO se borra. Ante la duda de si hay cobro, no
 * tocar: equivocarse por no borrar se arregla; equivocarse borrando, no.
 */
/**
 * «SIN CUOTA ESTE MES» (Manu, 24 dic). La papelera de Cobros BORRABA el bono del mes, y
 * como la renovación del mes siguiente copia los bonos activos, quien se quitaba un mes
 * (Katusha) desaparecía también de los siguientes. Ahora el bono se queda, activo, y solo
 * se marca que ESE mes no se cobra: vale 0, no cuenta como pendiente ni como ingreso, sus
 * clases siguen contando, y el mes que viene se le renueva normal y vuelve a pagar.
 */
export const SIN_CUOTA = 'sin_cuota'
export async function quitarCuotaDelMes(bono: { id: string }) {
  const { count, error } = await supabase.from('cobro_lineas')
    .select('id', { count: 'exact', head: true }).eq('bono_id', bono.id)
  if (error) return { ok: false as const, error: `No se ha podido comprobar si está cobrada, así que no se ha cambiado nada: ${error.message}` }
  if ((count ?? 0) > 0) return { ok: false as const, error: 'Esta cuota ya se ha cobrado y tiene factura. Para deshacerlo hay que emitir una factura rectificativa.' }
  const { error: e } = await supabase.from('bonos').update({ estado_pago: SIN_CUOTA }).eq('id', bono.id)
  return e ? { ok: false as const, error: `No se ha podido quitar la cuota: ${e.message}` } : { ok: true as const }
}
export async function devolverCuotaDelMes(bono: { id: string }) {
  const { error } = await supabase.from('bonos').update({ estado_pago: 'pendiente' }).eq('id', bono.id)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

export async function quitarBono(bono: { id: string, paciente_id: string, tipo?: string }) {
  const { count, error } = await supabase.from('cobro_lineas')
    .select('id', { count: 'exact', head: true }).eq('bono_id', bono.id)
  if (error) {
    return { ok: false as const, cobrado: false, error: `No se ha podido comprobar si está cobrado, así que no se ha borrado nada: ${error.message}` }
  }
  if ((count ?? 0) > 0) {
    return { ok: false as const, cobrado: true, error: 'Este bono ya se ha cobrado y tiene factura. Para deshacerlo hay que emitir una factura rectificativa, no borrarlo.' }
  }

  const { error: errDel } = await supabase.from('bonos').delete().eq('id', bono.id)
  if (errDel) return { ok: false as const, cobrado: false, error: `No se ha podido quitar el bono: ${errDel.message}` }

  // Sin apunte en el historial, a propósito (lo pidió Manu): una cuota sin cobrar que se
  // quita es un error de la renovación, no algo que haya pasado con el paciente.
  return { ok: true as const }
}

// Renueva las cuotas al entrar en un mes nuevo: por cada bono activo del mes anterior,
// crea uno nuevo del mes actual (mismo tipo y descuento, estado 'pendiente') y desactiva el viejo.
// Se ejecuta como mucho una vez por mes (marca en ajustes: ultima_renovacion = 'YYYY-MM').
// modoPrueba=true -> no toca nada, solo devuelve qué haría.
export async function renovarCuotas(modoPrueba = false) {
  const hoy = new Date()
  const mes = hoy.getMonth() + 1
  const anio = hoy.getFullYear()
  const claveMes = `${anio}-${String(mes).padStart(2,'0')}`

  // ¿Ya se renovó este mes?
  const { data: marca } = await supabase.from('ajustes').select('valor').eq('clave','ultima_renovacion').maybeSingle()
  if (marca?.valor === claveMes) return { ejecutado: false, motivo: 'ya_renovado', renovados: 0 }

  // Bonos activos que NO son ya del mes actual (los de meses anteriores)
  const { data: activos, error } = await supabase.from('bonos').select('*').eq('activo', true)
  if (error) return { ejecutado: false, motivo: 'error_lectura', error: error.message, renovados: 0 }

  // Se renueva la cuota de quien sigue siendo cliente: ACTIVO y PAUSA.
  //
  // Antes esto solo miraba `bonos.activo` y no el estado del paciente, así que a
  // los de BAJA se les seguía generando cuota cada mes, inflando el "pendiente"
  // de Finanzas con gente que ya no viene.
  //
  // La pausa SÍ se renueva, y es deliberado: pausa significa vacaciones o
  // descanso, no se ha ido. Sigue pagando el mes y vuelve cuando termina el
  // periodo. Dejar de renovarle la cuota le quitaría la plaza sin que nadie lo
  // haya decidido.
  const { data: pacientes, error: errPac } = await supabase.from('pacientes')
    .select('id,estado,estado_programado,estado_programado_desde')
  if (errPac) return { ejecutado: false, motivo: 'error_lectura', error: errPac.message, renovados: 0 }

  /**
   * El estado que le toca HOY, no el que tiene guardado.
   *
   * Hay una carrera entre esto y el cron: la renovación se dispara al entrar en
   * la app y el cron corre a su hora. Si alguien tenía la baja puesta para el 1
   * y entras antes de que el cron pase, su fila todavía dice "activo" y se le
   * generaría una cuota del mes que no debe pagar —y que además hay que
   * localizar y borrar después—.
   *
   * Mirar aquí la fecha programada cuesta nada y quita la dependencia del orden.
   */
  const estadoPaciente = new Map((pacientes || []).map((p: any) => {
    const yaToca = p.estado_programado && p.estado_programado_desde
      && p.estado_programado_desde <= hoyISO()
    return [p.id, yaToca ? p.estado_programado : p.estado]
  }))
  const SIGUE_SIENDO_CLIENTE = ['activo', 'pausa']

  // Los bonos POR SESIONES no se renuevan: se compran, se gastan y se acaban.
  // Sin esto, el día 1 de cada mes se le regalaría al paciente otro bono de 8
  // sesiones, y otro al mes siguiente. Se reconocen porque tienen sesiones.
  // A QUIEN YA TIENE CUOTA DE ESTE MES NO SE LE CREA OTRA.
  //
  // Desde que se puede elegir cuándo empieza un bono, se puede dejar la cuota de
  // septiembre puesta en agosto. Si esa persona conservaba además su bono de
  // agosto, el día 1 esto veía un bono viejo sin renovar y le creaba una SEGUNDA
  // cuota de septiembre: dos filas, dos cobros y, si alguien no se fija, dos
  // facturas por el mismo mes.
  //
  // Se mira contra todos los bonos activos, no solo contra los que se van a
  // renovar, porque el que ya existe es justamente el que no está en esa lista.
  const yaTieneDelMes = new Set(
    (activos || [])
      .filter((b: any) => b.sesiones_totales == null && b.mes === mes && b.anio === anio)
      .map((b: any) => b.paciente_id))

  const pendientesDeMes = (activos || [])
    .filter((b: any) => b.sesiones_totales == null)
    .filter((b: any) => !(b.mes === mes && b.anio === anio))
    .filter((b: any) => !yaTieneDelMes.has(b.paciente_id))
  const deClientes = pendientesDeMes.filter((b: any) => SIGUE_SIENDO_CLIENTE.includes(estadoPaciente.get(b.paciente_id)))
  /* UNA CUOTA NUEVA POR PERSONA, AUNQUE TENGA VARIAS VIEJAS ACTIVAS. Quien tenía activas
     la de octubre y la de noviembre (una sin cobrar que no se retiró) entraba dos veces:
     la primera creaba la de diciembre y la segunda chocaba con ella («idx_bono_activo_unico»)
     y salía el aviso de cuotas sin renovar. Se renueva desde la MÁS RECIENTE (es la que
     dice qué bono y qué descuento lleva ahora) y las demás viejas se retiran con ella. */
  const masReciente = new Map<string, any>()
  for (const b of deClientes) {
    const y = masReciente.get(b.paciente_id)
    if (!y || b.anio > y.anio || (b.anio === y.anio && b.mes > y.mes)) masReciente.set(b.paciente_id, b)
  }
  const aRenovar = Array.from(masReciente.values())
  const otrasViejas = (pid: string, menos: string) => deClientes.filter((b: any) => b.paciente_id === pid && b.id !== menos)
  // Se cuentan aparte para poder decirlo, no para esconderlo.
  const omitidos = {
    baja:  pendientesDeMes.filter((b: any) => estadoPaciente.get(b.paciente_id) === 'baja').length,
    sinPaciente: pendientesDeMes.filter((b: any) => !estadoPaciente.has(b.paciente_id)).length,
    yaTenian: yaTieneDelMes.size,
  }

  if (modoPrueba) {
    return { ejecutado: false, modoPrueba: true, renovados: aRenovar.length, omitidos, detalle: aRenovar.map((b:any)=>({ paciente_id:b.paciente_id, tipo:b.tipo, desde:`${b.mes}/${b.anio}` })) }
  }

  // Retirar los bonos de meses pasados de quien ya tiene el de este mes puesto
  // a mano. Si se dejaran activos, quedarían dos cuotas vigentes por persona y
  // Finanzas sumaría las dos: el previsto del mes saldría al doble.
  const superados = (activos || []).filter((b: any) =>
    b.sesiones_totales == null
    && yaTieneDelMes.has(b.paciente_id)
    && (b.anio < anio || (b.anio === anio && b.mes < mes)))
  for (const b of superados) {
    await supabase.from('bonos').update({ activo: false }).eq('id', b.id)
  }

  let ok = 0
  const fallidos: string[] = []
  for (const b of aRenovar) {
    // Crear el bono nuevo del mes actual. SIEMPRE pendiente: renovar la cuota no
    // es cobrarla. La factura solo sale de un cobro, y esto no crea ninguno.
    const { error: errIns } = await supabase.from('bonos').insert({
      paciente_id: b.paciente_id, tipo: b.tipo, dias_semana: b.dias_semana,
      estado_pago: 'pendiente', mes, anio,
      fecha_inicio: inicioDeMes(anio, mes), activo: true,
      descuento_tipo: b.descuento_tipo, descuento_valor: b.descuento_valor, descuento_motivo: b.descuento_motivo,
    })
    // Si falla (p.ej. duplicado), se salta ese sin romper el resto, pero se
    // apunta: una renovación que se come tres bonos en silencio deja a tres
    // pacientes sin cuota y nadie se entera hasta que alguien la echa en falta.
    if (errIns) { fallidos.push(`${b.paciente_id}: ${errIns.message}`); continue }
    // Desactivar el viejo (y las otras viejas que tuviera activas: ya hay cuota del mes)
    await supabase.from('bonos').update({ activo: false }).in('id', [b.id, ...otrasViejas(b.paciente_id, b.id).map((x: any) => x.id)])
    // Registrar en el historial del paciente
    await supabase.from('eventos_paciente').insert({
      paciente_id: b.paciente_id, tipo: 'cambio_bono',
      titulo: `Cuota renovada (${mes}/${anio})`,
      descripcion: `Nueva cuota mensual pendiente de pago.${b.descuento_tipo?' Descuento mantenido.':''}`,
      fecha: hoyISO(),
    })
    ok++
  }

  // Marcar que este mes ya se renovó. SOLO SI ENTRARON TODAS. Antes se marcaba igual
  // aunque alguna fallara: esa persona se quedaba sin cuota del mes, no salia en Cobros y
  // ya no se volvia a intentar. Sin la marca, la proxima vez que entre direccion se
  // repite, y como los ya renovados tienen su cuota del mes, solo se reintentan los que
  // faltan.
  if (fallidos.length === 0) {
    const { error: errMarca } = await supabase.from('ajustes').upsert({ clave: 'ultima_renovacion', valor: claveMes }, { onConflict: 'clave' })
    if (errMarca) console.error('No se pudo marcar la renovacion del mes:', errMarca.message)
  }
  return { ejecutado: true, renovados: ok, omitidos, fallidos, retirados: superados.length }
}

/**
 * CUÁL ES LA CUOTA DE UN PACIENTE. Una regla, un sitio.
 *
 * Estaba escrita dos veces —`getBonoActual` en la lista y `cuotaVigente` en la ficha— con
 * un comentario en cada una avisando de que tenían que coincidir. Coincidían en la regla,
 * pero no en los datos: la lista solo leía los bonos DEL MES EN CURSO EN ADELANTE y la
 * ficha los leía todos. Un bono activo de un mes pasado no llegaba a la lista, así que el
 * paciente salía con "Asignar" mientras en su ficha tenía bono.
 *
 * EL ORDEN IMPORTA, Y "LA MÁS ANTIGUA" NO VALE COMO RESPALDO.
 *
 * Manda la del mes en curso. Si no la hay, la SIGUIENTE que venga; y solo si
 * todas quedaron atrás, la más reciente.
 *
 * Antes el respaldo era `cuotas[0]`, la más antigua de todas. Con una cuota
 * pasada y otra futura y ninguna de este mes —una pausa, una baja con vuelta
 * programada— devolvía la vieja, y eso no era solo una etiqueta equivocada:
 * `ModalBono` desactiva "la actual" al asignar una nueva, así que asignarle un
 * bono le tumbaba la cuota pasada. Si estaba sin cobrar, esa deuda salía de
 * Cobros —que solo lee las activas— sin que nadie lo decidiera.
 *
 * Las ventas puntuales —los bonos de sesiones— se saltan: no son la cuota del paciente, y
 * enseñarlas en esa columna haría creer que tiene mensualidad quien compró ocho sesiones.
 */
export function cuotaVigenteDe(bonos: any[], pacienteId?: string) {
  const hoy = new Date()
  const mes = hoy.getMonth() + 1, anio = hoy.getFullYear()
  const cuotas = (bonos || [])
    .filter(b => (!pacienteId || b.paciente_id === pacienteId) && b.sesiones_totales == null)
    .sort((a, b) => (a.anio - b.anio) || (a.mes - b.mes))
  const enCurso = cuotas.find(b => b.mes === mes && b.anio === anio)
  if (enCurso) return enCurso
  // Ordenadas de antigua a reciente: la primera futura es la más próxima, y la
  // última de todas es la más reciente que ya pasó.
  const proxima = cuotas.find(b => b.anio > anio || (b.anio === anio && b.mes > mes))
  return proxima || cuotas[cuotas.length - 1] || null
}

/** Sus bonos de SESIONES. No caducan con el mes: valen mientras les queden sesiones. */
export function sesionesDe(bonos: any[], pacienteId?: string) {
  return (bonos || []).filter(b =>
    (!pacienteId || b.paciente_id === pacienteId) && b.sesiones_totales != null)
}

/**
 * Todos los bonos activos, por páginas.
 *
 * Supabase corta en 1000 filas sin decirlo, y los bonos se acumulan mes a mes: doscientos
 * pacientes son dos mil cuotas al año. Pasado el corte, a unos pacientes les llegaba su
 * bono y a otros no, sin ningún criterio.
 */
export async function bonosActivos(): Promise<any[]> {
  const TAM = 1000
  const filas: any[] = []
  for (let desde = 0; ; desde += TAM) {
    const { data, error } = await supabase.from('bonos').select('*').eq('activo', true)
      .order('anio').order('mes').range(desde, desde + TAM - 1)
    if (error) { console.error('No se han podido leer los bonos:', error.message); return filas }
    filas.push(...(data || []))
    if (!data || data.length < TAM) break
  }
  return filas
}

/**
 * ADELANTAR LA CUOTA DE UN MES QUE AUN NO HA LLEGADO.
 *
 * La renovacion automatica corre el dia 1 y solo crea las cuotas del mes en
 * curso, asi que el 29 de septiembre las de octubre no existen. Quien venia a
 * pagar octubre por adelantado no aparecia por ningun lado y no se le podia
 * cobrar: habia que ir a su ficha y ponerle un bono con fecha de inicio a mano.
 *
 * Esto hace eso mismo en un clic, copiando su cuota vigente -tipo, dias y
 * descuento- como manda la renovacion.
 *
 * NO desactiva la cuota del mes en curso: septiembre sigue vivo y puede estar
 * sin cobrar. De retirarla ya se encarga la renovacion del dia 1, que reconoce
 * a quien ya tiene la del mes puesta a mano y no le crea una segunda.
 */
export async function adelantarCuota(pacienteId: string, mes: number, anio: number) {
  const { data: suyos, error } = await supabase.from('bonos').select('*')
    .eq('paciente_id', pacienteId).eq('activo', true)
  if (error) return { ok: false as const, error: error.message }

  const mensuales = (suyos || []).filter((b: any) => b.sesiones_totales == null)
  if (mensuales.some((b: any) => b.mes === mes && b.anio === anio)) {
    return { ok: false as const, error: 'Ya tiene cuota de ese mes.' }
  }
  // La mas reciente: es la que se renovaria, con el descuento al dia.
  const base = mensuales.sort((a: any, b: any) =>
    (b.anio - a.anio) || (b.mes - a.mes))[0]
  if (!base) return { ok: false as const, error: 'No tiene cuota que adelantar. Asignale un bono desde su ficha.' }

  const { error: errIns } = await supabase.from('bonos').insert({
    paciente_id: pacienteId, tipo: base.tipo, dias_semana: base.dias_semana,
    estado_pago: 'pendiente', mes, anio,
    fecha_inicio: inicioDeMes(anio, mes), activo: true,
    descuento_tipo: base.descuento_tipo, descuento_valor: base.descuento_valor,
    descuento_motivo: base.descuento_motivo,
  })
  if (errIns) return { ok: false as const, error: errIns.message }

  await supabase.from('eventos_paciente').insert({
    paciente_id: pacienteId, tipo: 'cambio_bono',
    titulo: `Cuota de ${mes}/${anio} adelantada`,
    descripcion: `Creada antes de tiempo para poder cobrarla por adelantado.${base.descuento_tipo?' Descuento mantenido.':''}`,
    fecha: hoyISO(),
  })
  return { ok: true as const }
}

/**
 * Un bono por paciente y mes, el más reciente.
 *
 * Cambiar el bono de alguien a mitad de mes deja dos filas del mismo mes: la
 * vieja desactivada y la nueva activa. Sumarlas cobraba dos veces a esa persona
 * en la evolución mensual y, peor, en el IVA repercutido de Impuestos.
 *
 * No vale filtrar por `activo`: un bono de mayo está desactivado porque lo
 * sustituyó la renovación de junio, y sin él la gráfica perdería mayo entero.
 * Lo que hay que resolver es la duplicidad dentro de un mismo mes.
 *
 * La usan Finanzas y Cobros: las dos tienen que ver el mismo mes con las mismas cuotas.
 */
export function unaCuotaPorPacienteYMes(bonos: any[], pagados: Set<string> = new Set()): any[] {
  const ultimo = new Map<string, any>()
  // Las VENTAS PUNTUALES no se deduplican: cada una es una venta de verdad.
  //
  // Alguien puede pagar su cuota de septiembre Y comprar ocho sesiones en
  // septiembre, y son dos ingresos distintos. Si pasaran por aquí, la clave
  // paciente·mes las juntaría y una de las dos desaparecería de la evolución y
  // del IVA repercutido. Peor que contar de más: contar de menos y en silencio.
  const puntuales = bonos.filter(esVentaPuntual)
  for (const b of bonos.filter(b => !esVentaPuntual(b))) {
    const clave = `${b.paciente_id}·${b.anio}-${b.mes}`
    const previo = ultimo.get(clave)
    // Manda el que está COBRADO: si hay dos cuotas del mismo mes y una tiene cobro,
    // esa es la de verdad y la otra sobra. Quedarse con la otra dejaba como pendiente
    // a alguien que ya había pagado (pasó con una cuota cobrada en agosto y otra
    // creada después para septiembre). Luego el activo, y entre iguales el más nuevo.
    const pb = pagados.has(b.id), pp = previo ? pagados.has(previo.id) : false
    if (!previo
      || (pb && !pp)
      || (pb === pp && b.activo && !previo.activo)
      || (pb === pp && b.activo === previo.activo && String(b.created_at) > String(previo.created_at))) {
      ultimo.set(clave, b)
    }
  }
  return [...Array.from(ultimo.values()), ...puntuales]
}

/**
 * DESDE QUE MES SE COBRA CON LA APP ('YYYY-MM'), de `ajustes.cobros_desde`.
 *
 * Antes de ese mes las cuotas se cobraban fuera (efectivo, transferencias apuntadas en
 * otro sitio), asi que no tienen cobro aqui. Contarlas como pendientes llenaba agosto y
 * los meses anteriores de deudas que no existen. Para esos meses una cuota sin cobro se
 * da por cobrada fuera de la app; desde ese mes en adelante, sin cobro es pendiente.
 *
 * Sin el ajuste (null) no se presupone nada: todo se trata como siempre.
 */
export async function cobrosDesde(): Promise<string | null> {
  const { data } = await supabase.from('ajustes').select('valor').eq('clave', 'cobros_desde').maybeSingle()
  const v = String(data?.valor || '').trim()
  return /^\d{4}-\d{2}$/.test(v) ? v : null
}

/** El mes ('YYYY-MM') es anterior a cobrar con la app. */
export const antesDeCobrarConLaApp = (clave: string, desde: string | null) => !!desde && clave < desde

