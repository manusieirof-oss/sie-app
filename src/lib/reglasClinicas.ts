import { supabase } from './supabase'
import { normNombre, conDescendientes } from './etiquetas'

// ---------------------------------------------------------------------------
// QUÉ EVITAR Y QUÉ CONVIENE (Clínico): cada patología, operación o molestia de la
// biblioteca guarda dos listas de etiquetas. Con ellas un ejercicio avisa si lleva algo
// que esa persona debe evitar (más fino que el aviso por zona) y se pueden sugerir los
// que convienen. Se cruza por el NOMBRE: el paciente guarda «Hernia L5-S1» y la
// biblioteca tiene la ficha con ese nombre.
//
// Se cargan una vez y se guardan aquí: el taller pinta muchas tarjetas y no puede ir a
// la base por cada una. Al llegar avisan con el evento 'sie-reglas' para repintar.
// ---------------------------------------------------------------------------

export type Regla = { nombre: string, tipo: 'patologia' | 'operacion' | 'molestia', evitar: string[], conviene: string[] }

let reglas: Record<string, Regla[]> | null = null
let pidiendo = false

export function cargarReglas(forzar = false) {
  if ((reglas && !forzar) || pidiendo) return
  pidiendo = true
  const tablas: [string, Regla['tipo']][] = [['patologias_biblioteca', 'patologia'], ['operaciones_biblioteca', 'operacion'], ['molestias_biblioteca', 'molestia']]
  Promise.all(tablas.map(([t]) => supabase.from(t).select('nombre,evitar,conviene'))).then(rs => {
    const m: Record<string, Regla[]> = {}
    rs.forEach((r, i) => (r.data || []).forEach((x: any) => {
      const ev = Array.isArray(x.evitar) ? x.evitar : [], co = Array.isArray(x.conviene) ? x.conviene : []
      if (!ev.length && !co.length) return
      const k = normNombre(x.nombre || '')
      ;(m[k] = m[k] || []).push({ nombre: x.nombre, tipo: tablas[i][1], evitar: ev, conviene: co })
    }))
    reglas = m; pidiendo = false
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('sie-reglas'))
  }, () => { pidiendo = false })
}

/**
 * Espera a que estén las reglas (para quien las necesita antes de decidir, como el banco
 * del torno, y no le vale repintar cuando lleguen). Si ya están, vuelve enseguida.
 */
export function reglasListas(): Promise<void> {
  if (reglas) return Promise.resolve()
  return new Promise(res => {
    if (typeof window === 'undefined') { res(); return }
    const f = () => { window.removeEventListener('sie-reglas', f); res() }
    window.addEventListener('sie-reglas', f)
    cargarReglas()
    // Si la carga falla no llega el aviso: no se espera para siempre.
    setTimeout(f, 4000)
  })
}

/** Las reglas de un nombre (de patología, operación o molestia). Vacío si aún no han llegado. */
export function reglasDe(nombre: string | null | undefined): Regla[] {
  if (!reglas) { cargarReglas(); return [] }
  return reglas[normNombre(nombre || '')] || []
}

/**
 * Las reglas de `lista` que el ejercicio cumple (contando subetiquetas). Una regla puede
 * ser COMBINADA, con sus ids unidos por «+»: «Flexión+Lumbar» solo casa si el ejercicio
 * lleva las dos. Así «evitar flexión lumbar» no avisa en un curl de bíceps (que también
 * es flexión, pero de codo).
 */
export function etiquetasQueCasan(etiquetas: any[], lista: string[], idsEjercicio: string[], acc?: any[] | null): string[] {
  const salida: string[] = []
  const catDe = (id: string) => etiquetas.find((e: any) => e.id === id)?.categoria
  for (const regla of lista || []) {
    const partes = String(regla).split('+').filter(Boolean)
    /* ARTICULACIÓN + MOVIMIENTO, JUNTOS EN EL MISMO GESTO (aviso de Manu, 18 dic: con
       «evitar Flexión + Columna» por una hernia se apartaban el bird dog, el dead bug y las
       planchas, que flexionan hombro o cadera con la columna quieta). Si el ejercicio tiene
       anatomía, el movimiento tiene que ser DE esa articulación. */
    const art = partes.find(id => catDe(id) === 'articulacion'), mov = partes.find(id => catDe(id) === 'movimiento')
    const pares = Array.isArray(acc) ? acc.filter((x: any) => x?.a && x?.m) : []
    let resto = partes
    if (art && mov && pares.length) {
      const ra = conDescendientes(etiquetas, art), rm = conDescendientes(etiquetas, mov)
      if (!pares.some((x: any) => ra.includes(String(x.a)) && rm.includes(String(x.m)))) continue
      resto = partes.filter(id => id !== art && id !== mov)
    }
    const casa = partes.length > 0 && resto.every(id => {
      const rama = conDescendientes(etiquetas, id)
      return (idsEjercicio || []).some(x => rama.includes(x))
    })
    if (casa) salida.push(regla)
  }
  return salida
}

/** El nombre de una regla: «Flexión + Lumbar». */
export function nombreRegla(etiquetas: any[], regla: string): string {
  return String(regla).split('+').map(id => etiquetas.find((e: any) => e.id === id)?.nombre).filter(Boolean).join(' + ')
}
