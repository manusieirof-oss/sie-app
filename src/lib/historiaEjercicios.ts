import { supabase } from './supabase'

// ---------------------------------------------------------------------------
// CÓMO ERA CADA EJERCICIO EL DÍA QUE SE HIZO (Manu, 28 dic; sql/app-101).
//
// La dosis (mapa de calor, carga semanal, intensidades) sale de las intensidades, músculos
// y medida del ejercicio en la biblioteca. Si luego se edita o se borra, lo hecho antes
// no debe cambiar. La base guarda cada versión vieja con el día HASTA el que valió
// (exclusivo): lo apuntado antes de ese día se calcula con ella.
//
// Se baja entera (son pocas filas: solo los ejercicios que han cambiado) y se guarda con la
// misma firma que la biblioteca, así que casi nunca se vuelve a pedir.
// ---------------------------------------------------------------------------
type Version = { ejercicio_id: string, hasta: string, nombre: string | null, trabajo: any, anatomia: any, tipo_medida: string | null, borrado: boolean }
const CLAVE = 'sie_historia_ej_v1'
let porEj: Map<string, Version[]> | null = null
let firmaMem = ''
let enCamino: Promise<void> | null = null

function indexar(filas: Version[]) {
  const m = new Map<string, Version[]>()
  for (const v of filas) { const l = m.get(v.ejercicio_id) || []; l.push(v); m.set(v.ejercicio_id, l) }
  m.forEach(l => l.sort((a, b) => a.hasta.localeCompare(b.hasta)))
  porEj = m
}

/** Bájala antes de calcular. Si la tabla aún no existe, todo sigue como antes. */
export function cargarHistoria(): Promise<void> {
  if (enCamino) return enCamino
  enCamino = (async () => {
    const { data: firma } = await supabase.rpc('firma_ejercicios')
    const f = typeof firma === 'string' ? firma : ''
    if (porEj && f && f === firmaMem) return
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) || 'null')
      if (f && g?.firma === f && Array.isArray(g.filas)) { indexar(g.filas); firmaMem = f; return }
    } catch {}
    const { data, error } = await supabase.from('ejercicios_historia').select('ejercicio_id,hasta,nombre,trabajo,anatomia,tipo_medida,borrado').order('id').limit(10000)
    if (error) { if (!porEj) indexar([]); return }
    indexar((data || []) as Version[]); firmaMem = f
    try { if (f) localStorage.setItem(CLAVE, JSON.stringify({ firma: f, filas: data })) } catch {}
  })().finally(() => { setTimeout(() => { enCamino = null }, 0) })
  return enCamino
}

/**
 * EL EJERCICIO DE UN REGISTRO, como era ese día. Sin historia, el de la biblioteca.
 * Si se borró, su última versión (así su dosis no se pierde).
 */
export function ejercicioEnFecha(id: string | null | undefined, fecha: string | null | undefined, actual: any): any {
  if (!id) return actual || null
  const l = porEj?.get(String(id))
  if (!l?.length) return actual || null
  const v = (fecha ? l.find(x => x.hasta > fecha) : null) || (actual ? null : l[l.length - 1])
  if (!v) return actual
  return { ...(actual || { id, nombre: v.nombre }), trabajo: v.trabajo, anatomia: v.anatomia, tipo_medida: v.tipo_medida }
}
