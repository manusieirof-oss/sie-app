'use client'
import { useEffect, useState } from 'react'

/* LOS MODELOS DE SOBRE (Manu + Gemini, 1 ene). Como los billetes: se van abriendo con las
   sesiones hechas y cada uno elige el suyo en Menú › Ajustes. Dos salen solos: el ÉLITE
   cuando el sobre trae un cromo diamante, y el DE TEMPORADA en sus fechas. */
export type ModeloSobre = 'clasico' | 'basico' | 'retro70' | 'club' | 'metal' | 'neon80' | 'pasaporte' | 'temporada' | 'elite'
export const MODELOS_SOBRE: { k: ModeloSobre, n: string, desde: number, tit?: string, sub?: string }[] = [
  { k: 'clasico', n: 'Clásico', desde: 0 },
  { k: 'basico', n: 'Básico', desde: 0, tit: 'Sobre de ejercicios', sub: '5 cromos' },
  { k: 'retro70', n: 'Retro 70', desde: 5, tit: 'Colección retro', sub: '70s Gym' },
  { k: 'club', n: 'Club', desde: 15, tit: 'SIE Athletic Club', sub: 'Cromos de fuerza' },
  { k: 'metal', n: 'Metal', desde: 30, tit: 'Hierro & Potencia', sub: 'Sobre de entrenamiento' },
  { k: 'neon80', n: 'Neón 80', desde: 50, tit: 'Aeróbic & Fuerza', sub: 'Retro 80s' },
  { k: 'pasaporte', n: 'Pasaporte', desde: 80, tit: 'Edición viaje', sub: 'Expedido por SIE' },
]
/** La temporada de hoy (o null): Navidad, Halloween o verano. */
export function temporada(d = new Date()): { tit: string, sub: string } | null {
  const m = d.getMonth() + 1, dia = d.getDate(), md = m * 100 + dia
  if (md >= 1215 || md <= 106) return { tit: 'Edición Navidad', sub: 'Edición limitada' }
  if (md >= 1015 && md <= 1102) return { tit: 'Otoño / Halloween', sub: 'Edición limitada' }
  if (md >= 621 && md <= 915) return { tit: 'Edición verano', sub: 'Edición limitada' }
  return null
}
const CLAVE = 'capp_sobre_modelo'
export function useModeloSobre(hechas: number) {
  const abiertos = MODELOS_SOBRE.filter(m => hechas >= m.desde).map(m => m.k)
  const [k, setK] = useState<string>('')
  useEffect(() => {
    const f = () => { try { setK(localStorage.getItem(CLAVE) || '') } catch {} }
    f(); addEventListener('capp-sobre-modelo', f); return () => removeEventListener('capp-sobre-modelo', f)
  }, [])
  const actual = (abiertos as string[]).includes(k) ? k as ModeloSobre : 'clasico'
  const poner = (x: ModeloSobre) => { try { localStorage.setItem(CLAVE, x) } catch {}; setK(x); dispatchEvent(new Event('capp-sobre-modelo')) }
  return { modelo: actual, poner, abiertos }
}
/** El que toca al abrir: élite si trae diamante; si no, el de temporada en sus fechas; si no, el elegido. */
export function modeloAlAbrir(top?: string | null): { k: ModeloSobre, tit?: string, sub?: string } {
  if (top === 'diamante') return { k: 'elite', tit: 'Sobre élite', sub: 'Diamante' }
  const t = temporada()
  if (t) return { k: 'temporada', ...t }
  let k = 'clasico'; try { k = localStorage.getItem(CLAVE) || 'clasico' } catch {}
  const m = MODELOS_SOBRE.find(x => x.k === k) || MODELOS_SOBRE[0]
  return { k: m.k, tit: m.tit, sub: m.sub }
}
