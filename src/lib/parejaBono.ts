import { supabase } from './supabase'
import { engancharCitas } from './bonoSesiones'
import { hoyISO } from './fechas'

// ---------------------------------------------------------------------------
// BONOS DE PAREJA (sql/bonos-pareja.sql). Cada uno tiene su bono y su factura; el de su
// pareja va en `pareja_bono_id`. Cuando a una clase viene solo uno, se decide cómo cuenta:
//   recamara → al que no vino se le gasta igual (los dos bonos siguen a la par) y esa clase
//              le queda EN LA RECÁMARA para usarla otro día, en este bono o en los siguientes
//   ambos    → al que no vino también se le gasta (no avisó), sin recámara
//   suelta   → al que vino no se le gasta: se cobra aparte como clase suelta
//   solo     → solo gasta el que vino (quedan descompensados)
// ---------------------------------------------------------------------------
export type Decision = 'recamara' | 'ambos' | 'suelta' | 'solo'
export const DECISIONES: [Decision, string, string][] = [
  ['recamara', '📦 Le queda en la recámara', 'Al que no vino se le gasta igual (van a la par) y la usa otro día, también en el siguiente bono.'],
  ['ambos', 'Gastan los dos', 'No avisó: al que no vino también se le gasta, sin recámara.'],
  ['suelta', 'Clase suelta', 'Al que vino no se le gasta del bono: se cobra aparte.'],
  ['solo', 'Solo gasta el que vino', 'Quedan descompensados.'],
]
export type Pendiente = { cita: any, vino: { id: string, nombre: string, bono: string }, falta: { id: string, nombre: string, bono: string } }
const nom = (p: any) => (p?.nombre_clinica || `${p?.nombre || ''} ${p?.apellidos || ''}`).trim() || 'Paciente'

/** Su pareja (por sus bonos enlazados), los bonos de los dos y las clases en que vino uno solo. */
export async function estadoPareja(pacienteId: string) {
  const { data: suyos, error } = await supabase.from('bonos').select('id,paciente_id,pareja_bono_id,fecha_inicio,caduca').eq('paciente_id', pacienteId).not('pareja_bono_id', 'is', null)
  if (error || !suyos?.length) return null
  const otros = Array.from(new Set(suyos.map((b: any) => b.pareja_bono_id)))
  const { data: deEllos } = await supabase.from('bonos').select('id,paciente_id,fecha_inicio,caduca').in('id', otros)
  const pareja = (deEllos || [])[0]?.paciente_id; if (!pareja) return null
  const { data: pacs } = await supabase.from('pacientes').select('id,nombre,apellidos,nombre_clinica').in('id', [pacienteId, pareja])
  const nombre = (id: string) => nom((pacs || []).find((x: any) => x.id === id))
  const pares = suyos.map((b: any) => ({ mio: b.id, suyo: b.pareja_bono_id })).filter(x => (deEllos || []).some((o: any) => o.id === x.suyo))
  const bonos = pares.flatMap(x => [x.mio, x.suyo])
  const [{ data: citas }, { data: rec }, { data: v }] = await Promise.all([
    supabase.from('citas').select('id,paciente_id,fecha,hora,estado,bono_id,pareja_decision,sala,tipo').in('paciente_id', [pacienteId, pareja])
      .gte('fecha', [...suyos, ...(deEllos || [])].map((b: any) => b.fecha_inicio).filter(Boolean).sort()[0] || '2000-01-01'),
    supabase.from('bonos_recamara').select('*').in('paciente_id', [pacienteId, pareja]),
    supabase.from('v_bonos_sesiones').select('bono_id,paciente_id,restantes,sesiones_totales').in('bono_id', bonos),
  ])
  const pend: Pendiente[] = []
  for (const par of pares) {
    for (const [bv, bf] of [[par.mio, par.suyo], [par.suyo, par.mio]]) {
      const pidV = bv === par.mio ? pacienteId : pareja, pidF = pidV === pacienteId ? pareja : pacienteId
      for (const c of (citas || []).filter((x: any) => x.bono_id === bv && x.estado === 'realizada' && !x.pareja_decision)) {
        const otra = (citas || []).find((x: any) => x.paciente_id === pidF && x.fecha === c.fecha && String(x.hora || '').slice(0, 5) === String(c.hora || '').slice(0, 5))
        if (otra && (otra.estado === 'realizada' || otra.estado === 'falta' || otra.estado === 'programada' && c.fecha >= hoyISO())) continue
        // Canceló y su clase quedó «por recuperar» (o ya recuperada): no hay nada que decidir.
        if (otra && ['por_recuperar', 'recuperada'].includes(otra.pareja_decision)) continue
        if ((rec || []).some((r: any) => r.cita_origen === c.id)) continue
        pend.push({ cita: c, vino: { id: pidV, nombre: nombre(pidV), bono: bv }, falta: { id: pidF, nombre: nombre(pidF), bono: bf } })
      }
    }
  }
  const quedan = (pid: string) => (v || []).filter((x: any) => x.paciente_id === pid).reduce((n: number, x: any) => n + Math.max(0, x.restantes || 0), 0)
  const recamara = (pid: string) => (rec || []).filter((r: any) => r.paciente_id === pid && r.tipo === 'recamara' && !r.usada_cita).length
  const proximas = (citas || []).filter((x: any) => x.paciente_id === pacienteId && x.estado === 'programada' && x.fecha >= hoyISO() && x.pareja_decision !== 'usa_recamara')
    .sort((a: any, b: any) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(0, 6)
  return {
    yo: { id: pacienteId, nombre: nombre(pacienteId), quedan: quedan(pacienteId), recamara: recamara(pacienteId) },
    pareja: { id: pareja, nombre: nombre(pareja), quedan: quedan(pareja), recamara: recamara(pareja) },
    pendientes: pend.sort((a, b) => a.cita.fecha.localeCompare(b.cita.fecha)), proximas,
  }
}

/** Decide cómo cuenta una clase en que vino solo uno. */
export async function decidir(p: Pendiente, d: Decision): Promise<string | null> {
  const f = (p.cita.fecha as string)
  if (d === 'recamara' || d === 'ambos') {
    const { error } = await supabase.from('bonos_recamara').insert({ paciente_id: p.falta.id, bono_id: p.falta.bono, fecha: f, cita_origen: p.cita.id, tipo: d === 'ambos' ? 'ambos' : 'recamara' })
    if (error) return error.message
  }
  if (d === 'suelta') {
    const { error } = await supabase.from('citas').update({ bono_id: null, pareja_decision: 'suelta' }).eq('id', p.cita.id)
    if (error) return error.message
    await engancharCitas(p.vino.bono)
  } else {
    const { error } = await supabase.from('citas').update({ pareja_decision: d }).eq('id', p.cita.id)
    if (error) return error.message
  }
  const fc = new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
  const txt: Record<Decision, [string, string]> = {
    recamara: [p.falta.id, `Clase del ${fc} a la recámara (vino solo ${p.vino.nombre})`],
    ambos: [p.falta.id, `Se le gasta la clase del ${fc} (vino solo ${p.vino.nombre}, no avisó)`],
    suelta: [p.vino.id, `Clase del ${fc} como clase suelta (vino sin ${p.falta.nombre}): cobrar aparte`],
    solo: [p.vino.id, `Clase del ${fc}: solo gasta ${p.vino.nombre} (vino sin ${p.falta.nombre})`],
  }
  await supabase.from('eventos_paciente').insert({ paciente_id: txt[d][0], tipo: 'cambio_bono', titulo: txt[d][1], fecha: hoyISO() })
  return null
}

/** Usar una clase de la recámara en una cita suya: esa cita ya no gasta de su bono. */
export async function usarRecamara(pacienteId: string, citaId: string): Promise<string | null> {
  const { data: r } = await supabase.from('bonos_recamara').select('id').eq('paciente_id', pacienteId).eq('tipo', 'recamara').is('usada_cita', null).order('fecha').limit(1)
  if (!r?.length) return 'No le queda ninguna en la recámara.'
  const { data: c } = await supabase.from('citas').select('bono_id,fecha').eq('id', citaId).maybeSingle()
  const { error } = await supabase.from('citas').update({ bono_id: null, pareja_decision: 'usa_recamara' }).eq('id', citaId)
  if (error) return error.message
  await supabase.from('bonos_recamara').update({ usada_cita: citaId }).eq('id', r[0].id)
  if ((c as any)?.bono_id) await engancharCitas((c as any).bono_id)
  const fc = (c as any)?.fecha ? new Date((c as any).fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : ''
  await supabase.from('eventos_paciente').insert({ paciente_id: pacienteId, tipo: 'cambio_bono', titulo: `Usa una clase de la recámara${fc ? ' el ' + fc : ''}`, fecha: hoyISO() })
  return null
}

/** Enlaza dos bonos recién creados como pareja (ModalBono). Sin la columna, no hace nada. */
export async function enlazarPareja(a: string, b: string) {
  await supabase.from('bonos').update({ pareja_bono_id: b }).eq('id', a)
  await supabase.from('bonos').update({ pareja_bono_id: a }).eq('id', b)
}

// ---------------------------------------------------------------------------
// CLASE «POR RECUPERAR» (Manu, 24 dic; sql/app-99-pareja-por-recuperar.sql).
// Solo en bonos de pareja. Al CANCELAR uno:
//   · el otro viene → su cita cancelada se queda en su bono como «por recuperar»: ocupa
//     la casilla y NO corre a la siguiente; se rellena cuando se le pone la recuperación.
//   · el otro ya había cancelado esa clase → cancelan los dos: el «por recuperar» del
//     primero se suelta y CORREN LOS DOS, como en un bono individual.
// ---------------------------------------------------------------------------
const hhmm = (h: any) => String(h || '').slice(0, 5)

/** La cita de su pareja a la misma hora ese día, si su bono es de pareja. */
async function citaDeLaPareja(c: any) {
  if (!c?.bono_id) return null
  const { data: b } = await supabase.from('bonos').select('pareja_bono_id').eq('id', c.bono_id).maybeSingle()
  if (!b?.pareja_bono_id) return null
  const { data: bp } = await supabase.from('bonos').select('paciente_id').eq('id', b.pareja_bono_id).maybeSingle()
  if (!bp?.paciente_id) return null
  const { data: cs } = await supabase.from('citas').select('id,estado,hora,bono_id,pareja_decision')
    .eq('paciente_id', bp.paciente_id).eq('fecha', c.fecha)
  return { otra: (cs || []).find((x: any) => hhmm(x.hora) === hhmm(c.hora)) || null }
}

/**
 * Tras CANCELAR una cita. Devuelve true si la ha resuelto como pareja (entonces no hay
 * que soltarla del bono); false si es individual o no aplica (corre como siempre).
 */
export async function parejaAlCancelar(citaId: string): Promise<boolean> {
  const { data: c } = await supabase.from('citas').select('id,paciente_id,fecha,hora,bono_id,pareja_decision').eq('id', citaId).maybeSingle()
  if (!c?.bono_id) return false
  const p = await citaDeLaPareja(c)
  if (!p) return false
  const o: any = p.otra
  // Su pareja no tenía clase a esa hora: no hay a quién ir a la par. Corre normal.
  if (!o) return false
  if (o.estado === 'cancelada') {
    // CANCELAN LOS DOS. Si el otro tenía su «por recuperar», se suelta y corre.
    if (o.pareja_decision === 'por_recuperar') {
      await supabase.from('citas').update({ pareja_decision: null, bono_id: null }).eq('id', o.id)
      if (o.bono_id) await engancharCitas(o.bono_id)
      return false
    }
    // El otro ya había recuperado (o corrió): este se queda con su propio hueco.
  }
  await supabase.from('citas').update({ pareja_decision: 'por_recuperar' }).eq('id', citaId)
  return true
}

/**
 * Tras DESHACER una cancelación (vuelve a programada, o se marca hecha o falta). Si era
 * «por recuperar», vuelve a su casilla. Si su hueco ya se había recuperado con otra cita,
 * se suelta de ese bono para que se ate al que le toque. Devuelve true si sigue en su bono.
 */
export async function parejaAlDescancelar(citaId: string): Promise<boolean> {
  const { data: c } = await supabase.from('citas').select('id,bono_id,pareja_decision').eq('id', citaId).maybeSingle()
  if (!c) return false
  if (c.pareja_decision === 'por_recuperar') {
    await supabase.from('citas').update({ pareja_decision: null }).eq('id', citaId)
    return true
  }
  if (c.pareja_decision === 'recuperada') {
    await supabase.from('citas').update({ pareja_decision: null, bono_id: null }).eq('id', citaId)
  }
  return false
}

/** Sus clases «por recuperar», la más antigua primero. */
export async function huecosPorRecuperar(pacienteId: string) {
  const { data } = await supabase.from('citas').select('id,fecha,hora,bono_id')
    .eq('paciente_id', pacienteId).eq('estado', 'cancelada').eq('pareja_decision', 'por_recuperar')
    .order('fecha').order('hora')
  return (data || []) as { id: string, fecha: string, hora: string, bono_id: string }[]
}

/**
 * Rellenar un hueco: la cita nueva pasa al bono de la clase que recupera (aunque sea de
 * otro mes) y la cancelada queda como «recuperada». Si la nueva estaba en otro bono, se
 * suelta de él y su hueco lo coge la siguiente.
 */
export async function recuperarHueco(huecoId: string, citaNuevaId: string): Promise<string | null> {
  const [{ data: h }, { data: n }] = await Promise.all([
    supabase.from('citas').select('id,bono_id,pareja_decision').eq('id', huecoId).maybeSingle(),
    supabase.from('citas').select('id,bono_id').eq('id', citaNuevaId).maybeSingle()])
  if (!h || h.pareja_decision !== 'por_recuperar' || !h.bono_id) return 'Esa clase ya no está por recuperar.'
  if (!n) return 'No se encuentra la cita nueva.'
  const antes = n.bono_id
  const { error: e1 } = await supabase.from('citas').update({ pareja_decision: 'recuperada' }).eq('id', huecoId)
  if (e1) return e1.message
  const { error: e2 } = await supabase.from('citas').update({ bono_id: h.bono_id, pareja_decision: 'recupera' }).eq('id', citaNuevaId)
  if (e2) return e2.message
  if (antes && antes !== h.bono_id) await engancharCitas(antes)
  return null
}
