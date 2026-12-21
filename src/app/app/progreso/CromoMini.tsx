'use client'
import { useEffect, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Carta from '../album/Carta'
import type { Cromo } from '../album/cromos'

/* LOS EJERCICIOS COMO EN EL ÁLBUM (Progreso y Autovalorar): el mismo cromo, con los mismos
   datos (app_album). Regla de Manu (21 dic): lo que hace sube de color aunque nadie lo haya
   visto; brillo y sello solo si alguien del centro lo marcó bien hecho. Lo que nunca ha
   hecho sale en blanco, normal (no oscuro), para que se vea qué es. */
export function useAlbum() {
  const [a, setA] = useState<any>(() => guardado('app_album') ?? null)
  useEffect(() => { rpc('app_album').then(({ data }) => { if (data) setA(data) }) }, [])
  const mapa: Record<string, Cromo> = {}
  for (const c of (a?.cromos || []) as Cromo[]) mapa[c.id] = c
  return { mapa, sello: a?.sello }
}

export default function CromoMini({ id, img, n, pie, on, onClick, alb }: { id: string, img?: string | null, n: string, pie: string, on?: boolean, onClick: () => void, alb: ReturnType<typeof useAlbum> }) {
  const c = alb.mapa[id]
  const carta = c && c.vistas > 0
    ? <Carta c={{ ...c, veces: Math.max(c.veces, 1), brilla: c.veces > 0 && c.brilla, numero: undefined }} sello={c.veces > 0 ? alb.sello : undefined}/>
    : <span className="cromo nuevo"><span className="foto">{img ? <img src={img} alt=""/> : <span className="sin"/>}</span><span className="nom">{n}</span><span className="pie">Sin hacer</span></span>
  return <div className={`pv-cm ${on ? 'pv-on' : ''}`} onClick={onClick} role="button">{carta}<small>{pie}</small></div>
}
