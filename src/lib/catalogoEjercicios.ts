import { supabase } from './supabase'
import { traerTodo } from './paginar'

// ---------------------------------------------------------------------------
// LA BIBLIOTECA DE EJERCICIOS, GUARDADA EN EL EQUIPO (Manu, 27 dic: bajar el tráfico de
// Supabase para volver al plan gratis).
//
// Unas 20 pantallas bajaban la biblioteca entera (~860 ejercicios, ~2 MB) cada vez que se
// abrían: el taller la pedía sola a los 2,5 s de entrar, en cada tablet, varias veces al
// día. Ahora se guarda en el equipo (memoria y localStorage) con una «firma» (cuántos
// ejercicios hay y cuándo cambió el último, sql/app-100). Cada vez se pregunta solo la
// firma (unos bytes); si no ha cambiado, se usa la copia guardada.
//
// Si la firma no se puede leer (aún no está el SQL, sin red…), se baja como siempre.
// ---------------------------------------------------------------------------
const CLAVE = 'sie_catalogo_ej_v1'
let enMemoria: { firma: string, filas: any[] } | null = null
let enCamino: Promise<{ filas: any[], error: string | null, cortado: boolean }> | null = null

const bajar = () => traerTodo((d, h) => supabase.from('ejercicios').select('*').order('nombre').order('id').range(d, h))

/** Toda la biblioteca, ordenada por nombre (como `traerTodo` de siempre). */
export function catalogoEjercicios(): Promise<{ filas: any[], error: string | null, cortado: boolean }> {
  // Dos pantallas a la vez (la ficha y su pestaña) comparten la misma petición.
  if (enCamino) return enCamino
  enCamino = (async () => {
    const { data: firma, error } = await supabase.rpc('firma_ejercicios')
    if (error || typeof firma !== 'string') return bajar()
    if (enMemoria?.firma === firma) return { filas: enMemoria.filas, error: null, cortado: false }
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) || 'null')
      if (g?.firma === firma && Array.isArray(g.filas)) { enMemoria = g; return { filas: g.filas, error: null, cortado: false } }
    } catch {}
    const r = await bajar()
    if (!r.error && !r.cortado) {
      enMemoria = { firma, filas: r.filas }
      try { localStorage.setItem(CLAVE, JSON.stringify(enMemoria)) } catch {}  // si no cabe, solo en memoria
    }
    return r
  })().finally(() => { setTimeout(() => { enCamino = null }, 0) })
  return enCamino
}

/** Tras cambiar ejercicios desde esta pantalla: la próxima vez se pregunta de nuevo. */
export function olvidarCatalogo() { enMemoria = null; try { localStorage.removeItem(CLAVE) } catch {} }
