import { posicionesDeBono, type PosBono } from './bonoSesiones'
import { supabase } from './supabase'
import { fechasReval, pendientesReval } from './revaloracion'
import { soloVigentes } from './linaje'

/**
 * Quién viene hoy al taller, y con qué sesión. UN SOLO SITIO.
 *
 * EL ESLABÓN QUE FALTABA. El taller no leía `citas` en ningún sitio —ni `taller/page.tsx`
 * ni `ModoClase.tsx`—, así que la cadena se cortaba justo al final:
 *
 *     agenda (quién viene)  →  planificación (qué sesión le toca)  →  ✗  →  taller
 *
 * Se tecleaban los pacientes a mano cada mañana teniendo la agenda al lado, y la sesión
 * que se había asignado en Planificación no llegaba: había que volver a elegirla en un
 * desplegable. Dos oportunidades diarias de entrenar a alguien con la sesión de otro día.
 *
 * QUÉ SESIÓN LE TOCA. Por orden:
 *
 *   1. La de la cita (`citas.sesion_id`). Es la que se repartió con la rotación y la que
 *      manda: dice qué se planificó para HOY, no qué se planificó en general.
 *   2. Si la cita no tiene, la única vigente que tenga el paciente. Con una sola no hay
 *      duda posible y preguntar sería un clic de más cada día.
 *   3. Si tiene varias vigentes, ninguna. Se ofrecen todas y se elige, porque acertar por
 *      sorteo entre "Empujes" y "Tirones" es peor que preguntar.
 *
 * Nunca se escoge una sesión de una tanda vieja: `soloVigentes` las deja fuera. Si la cita
 * apunta a una vieja se respeta igual —es lo que se decidió para ese día— y se avisa.
 */

export type PacienteDelDia = {
  citaId: string
  /** Su número dentro del bono (2/4) y si el bono está pagado. null si no va con bono. */
  posBono?: PosBono | null
  pacienteId: string
  nombre: string
  hora: string
  /** Minutos que dura la cita (para el rosco del taller). */
  duracion?: number
  sala: string
  tipo: string
  /** 'programada' | 'realizada' | 'falta' | 'cancelada' */
  estado: string
  notas: string
  /** La sesión que toca, ya resuelta. null si hay que elegirla. */
  sesion: any | null
  /**
   * Lo que cambia ESE día respecto al plan, preparado de antes desde la ficha.
   *
   * Viaja aparte y no aplicado dentro de `sesion` porque quien llama puede querer
   * las dos cosas: el plan para compararlo y lo de hoy para hacerlo.
   */
  ajustes: any | null
  /** De dónde ha salido, para poder decirlo en pantalla sin volver a calcularlo. */
  origen: 'cita' | 'unica' | 'ninguna'
  /** Las vigentes del paciente, para el desplegable de cambiar sobre la marcha. */
  disponibles: any[]
  /** true si la sesión de la cita pertenece a una tanda ya superada. */
  sesionVieja: boolean
  /** El paciente tal cual, del propio join. Ver el porqué en `pacientesDelDia`. */
  paciente: any
}

const nombreDe = (p: any) =>
  (p?.nombre_clinica || `${p?.nombre || ''} ${p?.apellidos || ''}`).trim() || 'Sin nombre'

/**
 * Qué sesión toca. Es la decisión del módulo, así que va aparte y se puede probar sola.
 *
 * Sin esto separado, la regla habría quedado enterrada dentro de la consulta y solo se
 * podría comprobar con la clínica abierta y pacientes de verdad delante.
 */
export function sesionQueToca(deLaCita: any | null, vigentes: any[]): { sesion: any | null, origen: PacienteDelDia['origen'] } {
  if (deLaCita) return { sesion: deLaCita, origen: 'cita' }
  /* AQUI SE CAIA A "su unica sesion vigente" cuando la cita venia sin ninguna, para no
     dejar la pantalla en blanco. Se ha quitado: el taller pintaba una sesion con su
     nombre mientras la ficha decia "0 de 28 con sesion", y no habia forma de saber cual
     de las dos pantallas mentia. Si no esta asignada, no esta: sus sesiones siguen en
     `disponibles`, a un clic del desplegable de arriba. */
  return { sesion: null, origen: 'ninguna' }
}

/**
 * Las horas que tienen gente ese día, con cuánta. Para el selector de franja.
 *
 * Sale de las citas y no de una rejilla de horarios fija: si un día hay una a las 07:30
 * porque alguien lo pidió, tiene que aparecer igual.
 */
export async function horasDelDia(fecha: string, sala?: string): Promise<{ hora: string, n: number, porSala: Record<string, number> }[]> {
  if (!fecha) return []
  let q = supabase.from('citas').select('hora,sala')
    .eq('fecha', fecha).neq('estado', 'cancelada').not('paciente_id', 'is', null)
  if (sala) q = q.eq('sala', sala)
  const { data, error } = await q
  if (error) throw new Error('No se han podido leer las horas: ' + error.message)
  const cuenta: Record<string, number> = {}
  // Y por sala: el numero de cada hora tiene que coincidir con las personas que se ven,
  // y la pantalla enseña solo las de la sala elegida.
  const porSala: Record<string, Record<string, number>> = {}
  ;(data || []).forEach((c: any) => {
    const h = (c.hora || '').slice(0, 5); if (!h) return
    cuenta[h] = (cuenta[h] || 0) + 1
    const sa = c.sala || ''; (porSala[h] ||= {})[sa] = (porSala[h][sa] || 0) + 1
  })
  return Object.entries(cuenta).map(([hora, n]) => ({ hora, n, porSala: porSala[hora] || {} })).sort((a, b) => a.hora.localeCompare(b.hora))
}

/**
 * La franja que está corriendo ahora: la última que ya ha empezado.
 *
 * No hace falta configurar cuánto dura una clase. Si son las 10:05 y hay citas a las 9:00,
 * 10:00 y 11:00, la de ahora es la de las 10:00. Antes de la primera del día se devuelve
 * esa primera, que es lo que se quiere ver al abrir por la mañana temprano.
 */
export function horaActual(horas: { hora: string }[], ahora?: string): string {
  if (horas.length === 0) return ''
  const h = ahora || new Date().toTimeString().slice(0, 5)
  const empezadas = horas.filter(x => x.hora <= h)
  return empezadas.length ? empezadas[empezadas.length - 1].hora : horas[0].hora
}

/**
 * Los pacientes con cita ese día, en orden de hora.
 *
 * `sala` y `hora` vacíos = todas. **La hora importa**: en un día pueden pasar 110 personas
 * por la clínica y traerlas todas de golpe no sirve de nada. Se trabaja por franja.
 *
 * Las canceladas no salen: no vienen, y dejarlas obligaría a distinguirlas de un vistazo
 * cada mañana. Las faltas SÍ salen, porque el estado se pone en la agenda y puede cambiar.
 */
export async function pacientesDelDia(fecha: string, sala?: string, hora?: string): Promise<PacienteDelDia[]> {
  if (!fecha) return []

  let q = supabase.from('citas')
    .select('id,fecha,hora,duracion_min,sala,tipo,estado,notas,ajustes,paciente_id,bono_id, pacientes(id,nombre,apellidos,nombre_clinica,sexo,fecha_nacimiento,foto_url,momento,momento_desde,momento_hasta,momento_cosas), sesiones:sesion_id(*)')
    .eq('fecha', fecha)
    .neq('estado', 'cancelada')
    .not('paciente_id', 'is', null)
    .order('hora')
  if (sala) q = q.eq('sala', sala)

  // LA HORA SE FILTRA AQUÍ, NO EN LA CONSULTA.
  //
  // El primer intento fue `.like('hora', '10:30%')`, porque la columna guarda segundos
  // ("10:30:00") y el selector maneja "10:30". Pero `like` es de textos y `hora` es de tipo
  // `time`: Postgres no tiene ese operador, la consulta devolvía error, el error no se
  // miraba y la pantalla decía "no hay citas". El selector de al lado contaba ocho.
  //
  // Recortar a HH:MM en JavaScript funciona sea cual sea el tipo de la columna, y el coste
  // es traer las citas de ese día y esa sala, que son decenas, no miles.
  const { data: citas, error } = await q
  if (error) throw new Error('No se han podido leer las citas: ' + error.message)
  const delDia = (citas || []).filter((c: any) => !hora || (c.hora || '').slice(0, 5) === hora)
  if (delDia.length === 0) return []

  // Las sesiones de todos los pacientes del día en UNA consulta. Una por paciente serían
  // veinte consultas en una mañana de clase, y la pantalla se abre veinte veces al día.
  const ids = Array.from(new Set(delDia.map((c: any) => c.paciente_id).filter(Boolean)))
  const { data: todas } = await supabase.from('sesiones')
    .select('*').in('paciente_id', ids).order('created_at', { ascending: false })

  const porPaciente: Record<string, any[]> = {}
  ;(todas || []).forEach((s: any) => { (porPaciente[s.paciente_id] ||= []).push(s) })
  // PRÓXIMA REVALORACIÓN: para el puntito rojo junto al nombre (lib/revaloracion).
  const rev = await fechasReval(supabase, ids as string[])
  // Su número en el bono («2/4») y si está pagado. Si falla, no sale y ya.
  const posBono = await posicionesDeBono(delDia).catch(() => new Map<string, PosBono>())

  return delDia.map((c: any) => {
    const suyas = porPaciente[c.paciente_id] || []
    const vigentes = soloVigentes(suyas)
    const deLaCita = Array.isArray(c.sesiones) ? c.sesiones[0] : c.sesiones

    const { sesion, origen } = sesionQueToca(deLaCita, vigentes)
    const p0 = Array.isArray(c.pacientes) ? c.pacientes[0] : c.pacientes
    const p = p0 ? { ...p0, proxima_revaloracion: rev[c.paciente_id] ?? null, reval_pendiente: pendientesReval[c.paciente_id] ?? null } : p0

    return {
      citaId: c.id,
      pacienteId: c.paciente_id,
      posBono: posBono.get(c.id) || null,
      nombre: nombreDe(p),
      hora: (c.hora || '').slice(0, 5),
      duracion: Number(c.duracion_min) || 50,
      sala: c.sala || '',
      tipo: c.tipo || '',
      estado: c.estado || 'programada',
      notas: c.notas || '',
      sesion,
      // Solo cuenta si la sesión que se va a hacer es la de la cita: el ajuste se
      // preparó contra ESA, y aplicarlo sobre otra pondría la variante en el
      // ejercicio que haya caído en esa posición.
      ajustes: origen === 'cita' ? (c.ajustes || null) : null,
      origen,
      // Las de la cita se añaden a la lista aunque sean viejas: si hoy se entrena esa, en
      // el desplegable tiene que poder volver a elegirse tras haber mirado otra.
      disponibles: sesion && !vigentes.some(v => v.id === sesion.id) ? [sesion, ...vigentes] : vigentes,
      sesionVieja: !!(deLaCita && !vigentes.some(v => v.id === deLaCita.id)),
      // EL PACIENTE VIENE DE AQUÍ Y NO SE BUSCA FUERA.
      //
      // La primera versión cruzaba esto contra la lista de pacientes activos que ya tenía
      // el taller cargada, y al que no estuviera en ella lo saltaba sin decir nada. Si un
      // paciente no está marcado como activo —o acaba de darse de alta y la lista se cargó
      // antes— tenía cita, salía en la agenda, y en el taller simplemente no aparecía.
      // Un filtro que borra filas en silencio es el peor fallo posible: no hay nada que
      // mirar para entender por qué falta alguien.
      paciente: p || { id: c.paciente_id, nombre: 'Paciente', apellidos: '' },
    }
  })
}

/**
 * LA SESIÓN DE UNA CITA NO SE ESCRIBE DESDE AQUÍ.
 *
 * Hubo una `asignarSesionACita` que hacía el `update` directo. Se ha retirado: desde que
 * cambiar una sesión ya puesta exige decir por qué (ver `lib/cambioSesion`), una función
 * que escribe la cita sin pasar por el motivo es exactamente el agujero por el que el
 * motivo se pierde. Y no sería un fallo ruidoso: la sesión quedaría bien puesta y solo
 * faltaría el registro, que es lo que nadie mira hasta que hace falta.
 *
 * El único camino es el encargo de `lib/asignarCita`, que pone la sesión y deja constancia
 * en la misma operación.
 */

/**
 * EL ESTADO DE LA CITA NO SE TOCA DESDE AQUÍ.
 *
 * Vino, no vino, canceló: eso se pone en la AGENDA y solo en la agenda. El taller lo lee
 * para pintarlo y nada más.
 *
 * Hubo una versión de esto con botones de "Vino / No vino" en el taller. Estaba mal por la
 * razón de siempre: dos sitios escribiendo el mismo dato acaban discrepando, y entonces no
 * hay forma de saber cuál manda. Que el taller traiga a alguien y no se le llegue a anotar
 * nada no es un problema —no se cubre nada— y el estado se pone después desde la agenda.
 */

/*
 * NO HAY RESUMEN AQUÍ. Lo hubo —`resumenDelDia`, con el total y cuántos sin sesión— y se
 * ha retirado: contaba lo que devolvía la agenda en ese instante y el número se quedaba
 * congelado, así que al ponerle la sesión a alguien la pantalla seguía diciendo que le
 * faltaba a uno. El recuento se calcula en el render sobre la lista viva, que es la única
 * que sabe lo que acabas de tocar.
 */
