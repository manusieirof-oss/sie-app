import { supabase } from './supabase'
import { hoyISO } from '@/lib/fechas'

// Etiquetas de tipo de alerta. Fuente única: antes estaban duplicadas en la ficha
// (LBL_ALERTA) y en el modal, y podían desincronizarse.
export const LBL_ALERTA: Record<string, string> = {
  dolor: 'Dolor / molestia',
  lesion: 'Lesión',
  cita_medica: 'Cita médica',
  personal: 'Situación personal',
  duda: 'Duda / consulta',
  otro: 'Otro',
}

const hoy = () => hoyISO()

// Abrir y cerrar alertas SIEMPRE por aquí. La agenda hacía el update a pelo y no
// dejaba traza en eventos_paciente, así que esas alertas no salían en el historial.
/** MARCARLO EN EL CUERPO: una alerta de dolor o lesión puede apuntarse a la vez en su
    salud, con zona y lado, para que salga en el muñeco de la ficha. Como MOLESTIA (se
    quita sola al cerrar la alerta) o como PATOLOGÍA a trabajar (se queda hasta que se
    resuelva en Salud). Lo que se hace para eso sale solo: el muñeco cruza esa zona con lo
    que trabajan sus sesiones. */
export type CuerpoAlerta = { zona: string, lado: 'izquierdo' | 'derecho' | 'bilateral' | null, como: 'molestia' | 'patologia' }

export async function abrirAlerta(pacienteId: string, tipo: string, afectaSesion: boolean, descripcion: string, cuerpo?: CuerpoAlerta | null,
  /** «Actualmente»: desde cuándo le pasa (si no, hoy) y hasta cuándo se espera (opcional). */
  fechas?: { desde?: string | null, hasta?: string | null },
  /** Elegido de la biblioteca: su lado, su zona y de qué ficha viene (para enseñarlo luego). */
  extra?: { lado?: string | null, zona?: string | null, bib_tipo?: string | null, bib_id?: string | null }) {
  const fila: any = { paciente_id: pacienteId, tipo, afecta_sesion: afectaSesion, descripcion, activa: true }
  if (fechas?.desde) fila.fecha_inicio = fechas.desde
  if (fechas?.hasta) fila.fecha_fin_prevista = fechas.hasta
  if (extra) Object.entries(extra).forEach(([k, v]) => { if (v) fila[k] = v })
  let { data: al, error } = await supabase.from('alertas_paciente').insert(fila).select('id').single()
  // Sin las columnas del detalle (falta sql/actualmente-detalle.sql) se guarda sin ellas.
  if (error && /lado|zona|bib_tipo|bib_id/.test(error.message)) { ['lado', 'zona', 'bib_tipo', 'bib_id'].forEach(k => delete fila[k]); ({ data: al, error } = await supabase.from('alertas_paciente').insert(fila).select('id').single()) }
  // Sin la columna nueva (falta sql/actualmente.sql) se guarda igual, sin la fecha de fin.
  if (error && /fecha_fin_prevista/.test(error.message)) { delete fila.fecha_fin_prevista; ({ data: al, error } = await supabase.from('alertas_paciente').insert(fila).select('id').single()) }
  if (error) return { ok: false, error: error.message }

  if (cuerpo?.zona) {
    // Con alerta_id para poder quitarla al cerrar; si aún no existe la columna, sin él.
    const fila: { tabla: string, datos: Record<string, any> } = cuerpo.como === 'molestia'
      ? { tabla: 'molestias', datos: { paciente_id: pacienteId, zona: cuerpo.zona, lado: cuerpo.lado, observaciones: descripcion || null, activa: true } }
      : { tabla: 'patologias', datos: { paciente_id: pacienteId, nombre: descripcion || cuerpo.zona, zona: cuerpo.zona, lado: cuerpo.lado, estado: 'activa', descripcion: descripcion || '' } }
    let r = await supabase.from(fila.tabla).insert({ ...fila.datos, alerta_id: al?.id })
    if (r.error) r = await supabase.from(fila.tabla).insert(fila.datos)
    if (!r.error) await supabase.from('eventos_paciente').insert({ paciente_id: pacienteId, tipo: cuerpo.como === 'molestia' ? 'molestia' : 'patologia',
      titulo: `${cuerpo.como === 'molestia' ? 'Molestia' : 'Patología'}: ${cuerpo.zona}${cuerpo.lado && cuerpo.lado !== 'bilateral' ? ' ' + cuerpo.lado : ''} (desde una alerta)`, descripcion: descripcion || null, fecha: hoy() })
  }

  await supabase.from('eventos_paciente').insert({
    paciente_id: pacienteId,
    tipo: 'alerta_abierta',
    titulo: `${LBL_ALERTA[tipo] || tipo}${afectaSesion ? ' · afecta sesión' : ''}`,
    descripcion: descripcion || null,
    fecha: hoy(),
  })
  return { ok: true }
}

// Recibe la alerta entera (no solo el id) porque el evento necesita paciente_id,
// tipo y descripción, y después del update ya no se pueden leer del estado.
export async function cerrarAlerta(alerta: { id: string, paciente_id: string, tipo: string, descripcion?: string | null }) {
  const { error } = await supabase.from('alertas_paciente')
    .update({ activa: false, fecha_cierre: new Date().toISOString() })
    .eq('id', alerta.id)
  if (error) return { ok: false, error: error.message }
  // La molestia que se apuntó con esta alerta se quita con ella (la patología no: se
  // resuelve en Salud cuando toque). Si no hay columna o no hay ninguna, no pasa nada.
  await supabase.from('molestias').update({ activa: false, resuelta_el: hoy() }).eq('alerta_id', alerta.id).eq('activa', true)

  await supabase.from('eventos_paciente').insert({
    paciente_id: alerta.paciente_id,
    tipo: 'alerta_cerrada',
    titulo: LBL_ALERTA[alerta.tipo] || alerta.tipo,
    descripcion: alerta.descripcion || null,
    fecha: hoy(),
  })
  return { ok: true }
}

/** Mi nombre (perfiles), para firmar lo que se apunta. Si no se puede leer, vacío. */
async function miNombre(): Promise<string> {
  try {
    const { data: u } = await supabase.auth.getUser()
    if (!u?.user?.id) return ''
    const { data } = await supabase.from('perfiles').select('nombre').eq('user_id', u.user.id).maybeSingle()
    return String((data as any)?.nombre || '').trim()
  } catch { return '' }
}

/**
 * SEGUIMIENTO DE «ACTUALMENTE». Lo que va pasando con esa situación se añade con su fecha y
 * quién lo apunta (alertas_paciente.notas, sql/app-47), sin borrar lo de antes. Y se pueden
 * cambiar las fechas (desde, hasta). Queda en su historial y en Novedades.
 */
export async function seguirAlerta(alerta: any, cambios: { texto?: string, desde?: string | null, hasta?: string | null }) {
  const texto = (cambios.texto || '').trim()
  const upd: any = {}
  const notas: string[] = []
  if (cambios.desde !== undefined && (cambios.desde || null) !== (alerta.fecha_inicio || null) && cambios.desde) {
    upd.fecha_inicio = cambios.desde; notas.push(`desde el ${String(cambios.desde).split('-').reverse().join('/')}`)
  }
  if (cambios.hasta !== undefined && (cambios.hasta || null) !== (alerta.fecha_fin_prevista || null)) {
    upd.fecha_fin_prevista = cambios.hasta || null
    notas.push(cambios.hasta ? `hasta el ${String(cambios.hasta).split('-').reverse().join('/')}` : 'sin fecha de fin')
  }
  if (!texto && !Object.keys(upd).length) return { ok: true as const, nada: true }
  const autor = await miNombre()
  if (texto) upd.notas = [...(Array.isArray(alerta.notas) ? alerta.notas : []), { fecha: hoy(), texto, autor: autor || null }]
  const { error } = await supabase.from('alertas_paciente').update(upd).eq('id', alerta.id)
  if (error) return { ok: false as const, error: /notas/.test(error.message) ? 'falta ejecutar sql/app-47-seguimiento-actualmente.sql' : error.message }
  const nombre = (alerta.descripcion || '').trim() || LBL_ALERTA[alerta.tipo] || alerta.tipo
  await supabase.from('eventos_paciente').insert({
    paciente_id: alerta.paciente_id, tipo: 'alerta_nota',
    titulo: `Seguimiento · ${nombre.length > 70 ? nombre.slice(0, 68) + '…' : nombre}`,
    descripcion: [texto, notas.length ? 'Fechas: ' + notas.join(', ') : ''].filter(Boolean).join(' · ') || null,
    fecha: hoy(),
  })
  return { ok: true as const }
}

/**
 * CÓMO VA UNA MOLESTIA (desde el taller o la ficha), igual que en la revaloración: mejor,
 * igual, peor o ya no le molesta, con su EVA y una nota. Se añade a sus observaciones con
 * la fecha, cambia su EVA y, si ya no le molesta, se cierra (con su alerta).
 */
export async function seguirMolestia(m: any, s: { como?: 'mejor' | 'igual' | 'peor' | 'curada' | null, eva?: number | null, nota?: string }, donde = 'taller') {
  const nota = (s.nota || '').trim()
  if (!s.como && s.eva == null && !nota) return { ok: true as const, nada: true }
  const h = hoy(), dd = h.slice(8, 10) + '/' + h.slice(5, 7)
  const eva = s.como === 'curada' ? 0 : (s.eva ?? null)
  const autor = await miNombre()
  const linea = `${dd} · en el ${donde}${s.como ? ': ' + (s.como === 'curada' ? 'ya no le molesta' : s.como) : ''}${eva != null ? ` · ${eva}/10` : ''}${nota ? ` · «${nota}»` : ''}${autor ? ` (${autor.split(/\s+/)[0]})` : ''}`
  const { data: act } = await supabase.from('molestias').select('observaciones').eq('id', m.id).maybeSingle()
  const upd: any = { observaciones: [(act as any)?.observaciones, linea].filter(Boolean).join('\n') }
  if (eva != null) upd.eva = eva
  if (s.como === 'curada') { upd.activa = false; upd.resuelta_el = h }
  let { error } = await supabase.from('molestias').update(upd).eq('id', m.id)
  if (error && /resuelta_el/.test(error.message)) { delete upd.resuelta_el; ({ error } = await supabase.from('molestias').update(upd).eq('id', m.id)) }
  if (error) return { ok: false as const, error: error.message }
  if (s.como === 'curada') {
    const { data: al } = await supabase.from('molestias').select('alerta_id').eq('id', m.id).maybeSingle()
    if ((al as any)?.alerta_id) await supabase.from('alertas_paciente').update({ activa: false, fecha_cierre: new Date().toISOString() }).eq('id', (al as any).alerta_id).eq('activa', true)
  }
  const como = s.como === 'curada' ? 'ya no le molesta' : s.como ? 'está ' + s.como : 'actualizada'
  await supabase.from('eventos_paciente').insert({ paciente_id: m.paciente_id, tipo: 'molestia',
    titulo: `Molestia: ${m.zona} — ${como}${eva != null && s.como !== 'curada' ? ` (EVA ${eva}/10)` : ''} (${donde})`, descripcion: nota || null, fecha: h })
  return { ok: true as const }
}

/**
 * ESTADO DE UNA PATOLOGÍA (desde el taller): activa, crónica o resuelta. Una resuelta deja
 * de salir y de avisar en el taller (p. ej. una rotura de hace años). Queda en su historial
 * con la fecha y quién, igual que si se cambia en la ficha o en la revaloración.
 */
export async function estadoPatologia(pt: any, estado: 'activa' | 'cronica' | 'resuelta', donde = 'taller') {
  if (!pt?.id || pt.estado === estado) return { ok: true as const, nada: true }
  const h = hoy(), dd = h.slice(8, 10) + '/' + h.slice(5, 7)
  const autor = await miNombre()
  const lbl: Record<string, string> = { activa: 'Activa', cronica: 'Crónica', resuelta: 'Resuelta' }
  const linea = `${dd} · en el ${donde}: pasa a ${lbl[estado].toLowerCase()}${autor ? ` (${autor.split(/\s+/)[0]})` : ''}`
  const { error } = await supabase.from('patologias').update({ estado, descripcion: [pt.descripcion, linea].filter(Boolean).join('\n') }).eq('id', pt.id)
  if (error) return { ok: false as const, error: error.message }
  await supabase.from('eventos_paciente').insert({ paciente_id: pt.paciente_id, tipo: estado === 'resuelta' ? 'patologia_resuelta' : 'patologia',
    titulo: `Patología ${pt.nombre}: ${lbl[estado]} (${donde})`, fecha: h })
  return { ok: true as const }
}
