'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// LAS PARTES DE LA APP QUE VE ESTE CLIENTE. Lo nuevo sale primero solo para quien está
// «en pruebas»; cuando se abre a todos, se añade a ajustes 'app_abierto'. La base lo
// comprueba igual (app_tiene): esto es solo para no enseñar botones que no van.
let cache: string[] | null = null
export function useActivas(): string[] | null {
  const [a, setA] = useState<string[] | null>(cache)
  useEffect(() => {
    if (cache) return
    supabase.rpc('app_activas').then(({ data }) => { cache = (data as string[]) || []; setA(cache) })
  }, [])
  return a
}
/* SIN SESIONES DE MOMENTO (Manu, 19 dic): los clientes ven sus citas, pero no el nombre ni
   el contenido de las sesiones (hechas ni por hacer) ni las de casa que les preparó el
   centro: son datos que se han ido cambiando y confunden. Los cromos sí. Poner a false
   para volver a enseñarlas. */
export const OCULTAR_SESIONES = true
export const tiene = (activas: string[] | null, parte: string) => !!activas && (activas.includes('*') || activas.includes(parte))

// ¿Es «solo app» (no viene al centro)? Entonces la barra lleva «Camino» en vez de «Clase».
let soloCache: boolean | null = null
export function useSoloApp(): boolean {
  const [s, setS] = useState<boolean>(soloCache ?? false)
  useEffect(() => {
    if (soloCache !== null) return
    supabase.rpc('app_opciones').then(({ data }) => { soloCache = !!(data as any)?.solo_app; setS(soloCache) })
  }, [])
  return s
}
