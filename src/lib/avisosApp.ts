import { supabase } from './supabase'
import { hoyISO } from './fechas'
import { cambiarEstadoDeCita } from './gestionCita'

/**
 * LOS AVISOS DE «NO PUEDO IR» DE LA APP DE CLIENTES (sql/app-17).
 *
 * El cliente avisa desde la app y su cita tiene que pasar a CANCELADA con las reglas de
 * siempre (recuperación según Ajustes, bono, sesiones que corren). Esas reglas viven aquí,
 * en SIE, así que el aviso se guarda 'pendiente' y lo aplica el primer SIE abierto del
 * equipo. Para que dos ordenadores no lo apliquen a la vez, primero se "coge" (pasa a
 * 'procesando' solo si seguía pendiente) y solo quien lo coge lo aplica.
 */
let andando = false
export async function procesarAvisosApp(): Promise<number> {
  if (andando) return 0
  andando = true
  let hechos = 0
  try {
    const { data, error } = await supabase.from('app_avisos').select('*')
      .eq('estado', 'pendiente').eq('tipo', 'falta').order('creado').limit(20)
    if (error || !data?.length) return 0
    for (const a of data) {
      const { data: cogido } = await supabase.from('app_avisos').update({ estado: 'procesando' }).eq('id', a.id).eq('estado', 'pendiente').select('id')
      if (!cogido?.length) continue
      if (!a.cita_id) { await supabase.from('app_avisos').update({ estado: 'error', resultado: 'La cita ya no existe' }).eq('id', a.id); continue }
      const { data: c } = await supabase.from('citas').select('estado,fecha,hora').eq('id', a.cita_id).maybeSingle()
      if (!c || c.estado !== 'programada') {
        await supabase.from('app_avisos').update({ estado: 'hecho', resultado: c ? `La cita ya estaba ${c.estado}` : 'La cita ya no existe' }).eq('id', a.id)
        continue
      }
      // Avisó tarde (fuera del plazo de Ajustes): cuenta como FALTA, no se recupera.
      const nuevo = a.tarde ? 'falta' : 'cancelada'
      const r = await cambiarEstadoDeCita(a.cita_id, nuevo)
      if (r.ok === false) { await supabase.from('app_avisos').update({ estado: 'error', resultado: r.error }).eq('id', a.id); continue }
      await supabase.from('app_avisos').update({ estado: 'hecho', resultado: r.aviso || (a.tarde ? 'Falta (aviso tarde)' : 'Cancelada') }).eq('id', a.id)
      await supabase.from('eventos_paciente').insert({ paciente_id: a.paciente_id, tipo: 'cita', fecha: hoyISO(),
        titulo: `Avisó desde la app que no viene (${c.fecha} ${String(c.hora || '').slice(0, 5)}): ${a.tarde ? 'falta, avisó tarde' : 'cancelada'}`, descripcion: a.texto || r.aviso || null })
      hechos++
    }
  } catch { /* sin la tabla (falta el SQL) o sin red: se reintenta luego */ } finally { andando = false }
  return hechos
}
