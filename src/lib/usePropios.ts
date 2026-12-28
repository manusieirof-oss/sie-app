'use client'
import { useEffect, useState } from 'react'
import { MODOS_PARTE, modoParte } from './sesiones'
import { cargarPropios, aplicarMetodo, valoresDePropio, type MetodoPropio } from './metodos'

/** Los métodos propios de Ajustes → Entrenador, para los selectores de método. */
export function usePropios(): MetodoPropio[] {
  const [l, setL] = useState<MetodoPropio[]>([])
  useEffect(() => { cargarPropios().then(setL).catch(() => {}) }, [])
  return l
}

/**
 * EL SELECTOR DE MÉTODO DEL EDITOR: los modos de base y, debajo, los del centro.
 * Devuelve lo que necesita el ChipMenu (valor, opciones, ayuda) y qué cambiar al elegir.
 */
export function opcionesMetodo(parte: any, propios: MetodoPropio[]) {
  const nombres = MODOS_PARTE.map(m => m.nombre as string)
  const deCentro = propios.filter(p => !nombres.includes(p.nombre)).map(p => p.nombre)
  return {
    valor: parte?.propio?.nombre || modoParte(parte?.modo).nombre,
    titulo: parte?.propio?.como || modoParte(parte?.modo).ayuda,
    opciones: [...nombres, ...deCentro],
    /** Los cambios para editarParte, o null si no es ninguno. */
    cambios(n: string): any | null {
      const m = MODOS_PARTE.find(x => x.nombre === n)
      if (m) return { modo: m.id, propio: undefined }
      const p = propios.find(x => x.nombre === n)
      return p ? aplicarMetodo(parte || {}, p.base, valoresDePropio(p)) : null
    },
  }
}
