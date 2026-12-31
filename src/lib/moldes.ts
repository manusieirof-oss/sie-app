/**
 * MOLDES DE ENTRENAMIENTO (Manu, 31 dic) — ver el documento «El método SIE».
 *
 * Un molde guarda los ajustes de la sesión con los que arranca la mesa de un cliente:
 * qué entrena, partes y tiempo, ejecución y lado, y cuántas sesiones. Son del centro
 * (todo el equipo usa los mismos). Hay uno BASE (con «Restablecer» vuelve a los valores
 * del método) y los guardados (recuperación, fuerza…), que parten del base.
 * Todo va en un JSON en `ajustes` (clave moldes_entreno).
 */
import { supabase } from '@/lib/supabase'
import { clonar, type Mesa } from '@/lib/planCalor'
import { configVacia, type ConfigSes } from '@/lib/montarCalor'

export const CLAVE_MOLDES = 'moldes_entreno'

export interface DatosMolde {
  /** Zonas y etiquetas (vacío = todo el cuerpo) y movimientos. */
  z: string[]; t: string[]; m: string[]
  nses: number; rep: number
  ses: ConfigSes
}
export interface Molde { id: string, nombre: string, datos: DatosMolde }
export interface Moldes { base: DatosMolde | null, lista: Molde[] }

type Orden = { inicio: string[], centro: string[], final: string[] } | null | undefined

/** Los valores del método: cuerpo entero, 3 partes (activación, principal, vuelta a la calma), 2 sesiones. */
export const moldeMetodo = (orden?: Orden): DatosMolde => ({ z: [], t: [], m: [], nses: 2, rep: 1, ses: configVacia(orden || null) })

export async function leerMoldes(): Promise<Moldes> {
  const { data } = await supabase.from('ajustes').select('valor').eq('clave', CLAVE_MOLDES).maybeSingle()
  try { const j = JSON.parse((data as any)?.valor || '{}') || {}; return { base: j.base || null, lista: Array.isArray(j.lista) ? j.lista : [] } } catch { return { base: null, lista: [] } }
}
export async function guardarMoldes(m: Moldes): Promise<string | null> {
  const { error } = await supabase.from('ajustes').upsert({ clave: CLAVE_MOLDES, valor: JSON.stringify(m) }, { onConflict: 'clave' })
  return error ? error.message : null
}

/** Un molde como mesa (para usar las mismas piezas de los ajustes de la sesión). */
export const mesaDeMolde = (d: DatosMolde, base: Mesa): Mesa => {
  const m: any = clonar(base)
  m.z = [...d.z]; m.t = [...d.t]; m.m = [...d.m]; m.nses = d.nses; m.rep = d.rep; m.ses = clonar(d.ses)
  return m
}
export const moldeDeMesa = (m: Mesa): DatosMolde => {
  const a: any = m
  return { z: [...m.z], t: [...m.t], m: [...m.m], nses: m.nses, rep: m.rep, ses: clonar(a.ses || configVacia(null)) }
}

/** Resumen corto para la fila: «todo el cuerpo · 3 partes · 2 sesiones». */
export function resumenMolde(d: DatosMolde): string {
  const partes = d.ses?.E?.todas || Object.values(d.ses?.E || {})[0] || []
  return [
    d.z.length ? `${d.z.length} ${d.z.length === 1 ? 'zona' : 'zonas'}` : 'todo el cuerpo',
    `${partes.length} ${partes.length === 1 ? 'parte' : 'partes'}`,
    `${d.nses} ${d.nses === 1 ? 'sesión' : 'sesiones distintas'}`,
  ].join(' · ')
}
