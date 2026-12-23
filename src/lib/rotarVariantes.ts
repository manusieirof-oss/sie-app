import { supabase } from './supabase'
import { familiasDe, similaresA } from './ejercicios'
import { trabajoDe } from '@/components/TrabajoEjercicio'
import { cargarConfigTrabajo } from './usarTrabajo'
import { encajaEn } from './reglasFase'
import { leerPrefPaciente } from './estiloEntreno'
import { clave, type AjustesCita } from './ajustesCita'
import { sinMaterialDelCentro } from './montarCalor'

/**
 * ROTAR VARIANTES (`sesiones.rotar = { n }`). Cada vez que la sesión vuelve, el taller
 * propone la siguiente variante de cada ejercicio (misma familia): pullover con goma, la
 * vez siguiente con mancuerna… Entre las `n` primeras de la familia (el del plan, primero).
 * Solo las que admiten la misma intensidad y no están en «Que no haga» de su ficha.
 * Va a los ajustes de ESA cita (como un cambio de solo hoy): la sesión no se toca y se
 * puede volver al original. Se calcula una vez por cita (`ajustes.rotado`).
 */
export async function rotarVariantes(sesion: any, pacienteId: string, citaId: string | null | undefined, ajustes: AjustesCita | null | undefined,
  /** «Cambiar ahora» (23 dic): aunque hoy tocara el original, ya la siguiente variante; y sin tocar los que ya tienen algo apuntado. */
  op: { forzar?: boolean, noTocar?: string[] } = {}): Promise<AjustesCita | null | undefined> {
  const n = Number(sesion?.rotar?.n) || 0
  if (n < 2 || !citaId || !sesion?.id || (ajustes as any)?.rotado !== undefined) return ajustes
  // Qué vuelta toca: las veces que ya se ha hecho esta sesión.
  const { count } = await supabase.from('citas').select('id', { count: 'exact', head: true })
    .eq('paciente_id', pacienteId).eq('sesion_id', sesion.id).eq('estado', 'realizada')
  const vuelta = ((count || 0) % n) || (op.forzar ? 1 : 0)
  const aj: any = { v: 1, ejercicios: {}, ...(ajustes || {}) }
  aj.ejercicios = { ...(aj.ejercicios || {}) }
  aj.rotado = vuelta
  if (vuelta > 0) {
    const ids = (sesion.partes || []).flatMap((p: any) => (p.ejercicios || []).map((e: any) => e.ejercicio_id)).filter(Boolean)
    const [{ data: fams }, cfg, pref] = await Promise.all([
      supabase.from('etiquetas').select('id,nombre,categoria,padre_id'),
      cargarConfigTrabajo(), leerPrefPaciente(pacienteId),
    ])
    const ets = fams || []
    const { data: suyos } = await supabase.from('ejercicios').select('id,nombre,etiquetas,anatomia,trabajo,portada_id').in('id', ids)
    const famIds = Array.from(new Set((suyos || []).flatMap((e: any) => familiasDe(e, ets))))
    const { data: cand } = famIds.length ? await supabase.from('ejercicios').select('id,nombre,imagen_url,etiquetas,anatomia,trabajo,practica').or(famIds.map(id => `etiquetas.cs.["${id}"]`).join(',')) : { data: [] as any[] }
    const no = pref?.activo ? pref.no || [] : []
    // Toda la biblioteca, solo si hace falta buscar parecidos (ejercicios sin familia).
    const { data: todos } = await supabase.from('ejercicios').select('id,nombre,imagen_url,etiquetas,anatomia,trabajo,practica,portada_id')
    /* QUÉ EJERCICIOS VARÍAN (Manu, 23 dic): todos (como antes), un número por parte (cada
       vez otros, por turnos) o solo los elegidos (siempre esos, cada vez otra variante). */
    const modo = sesion.rotar?.modo || 'todos'
    const tocaEste = (pi: number, ei: number, m: number) => {
      if (modo === 'elegidos') return (sesion.rotar?.elegidos || []).includes(clave(pi, ei))
      if (modo === 'cantidad') {
        const k = Math.min(m, Number(sesion.rotar?.cantidad?.[pi]) || 0); if (!k) return false
        const ini = (((count || 0) - 1) * k) % m
        return Array.from({ length: k }, (_, j) => (ini + j + m) % m).includes(ei)
      }
      return true
    }
    ;(sesion.partes || []).forEach((p: any, pi: number) => (p.ejercicios || []).forEach((e: any, ei: number) => {
      const k = clave(pi, ei)
      if (!e.ejercicio_id || aj.ejercicios[k]?.sustituto || (op.noTocar || []).includes(k) || !tocaEste(pi, ei, (p.ejercicios || []).length)) return
      const yo = (suyos || []).find((x: any) => x.id === e.ejercicio_id)
      const mias = yo ? familiasDe(yo, ets) : []
      const intId = cfg.intensidades.find(i => i.nombre === e.capacidad || i.id === e.capacidad)?.id
      const vale = (c: any) => !c.practica && c.id !== e.ejercicio_id && familiasDe(c, ets).some(f => mias.includes(f))
        && (!intId || !trabajoDe(c).int.length || trabajoDe(c).int.includes(intId))
        && !no.some(r => encajaEn(c, r, trabajoDe(c).int, ets))
      // Sin las de máquinas que no hay en el centro (vinieron con los de gimnasio).
      let otras = sinMaterialDelCentro(cand || [], ets).filter(vale).sort((a: any, b: any) => String(a.nombre).localeCompare(String(b.nombre)))
      // SIN FAMILIA o sin variantes en ella (23 dic): los más parecidos de la biblioteca
      // (músculos, articulación, movimiento y patrón), con la misma intensidad.
      if (!otras.length && todos && yo) {
        const mismo = (c: any) => !c.practica && c.id !== e.ejercicio_id && (!intId || !trabajoDe(c).int.length || trabajoDe(c).int.includes(intId)) && !no.some(r => encajaEn(c, r, trabajoDe(c).int, ets))
        otras = similaresA(sinMaterialDelCentro(todos, ets).filter(mismo), yo, Math.max(1, n - 1), ets)
      }
      const rueda = [null, ...otras].slice(0, n)
      const toca = rueda[vuelta % rueda.length] as any
      if (!toca) return
      aj.ejercicios[k] = { ...(aj.ejercicios[k] || {}), nombre: e.nombre, sustituto: { ejercicio_id: toca.id, nombre: toca.nombre, imagen_url: toca.imagen_url || null, rotada: true } }
    }))
  }
  await supabase.from('citas').update({ ajustes: aj }).eq('id', citaId)
  return aj
}
