'use client'
import { useEffect, useState } from 'react'
import { diasHasta } from '@/lib/revaloracion'

/** Junto al nombre: puntito rojo si su revaloración está vencida, y un «!» naranja si de la
    última quedó algo pendiente (un test, una firma…: pacientes.reval_pendiente).
    TOCÁNDOLO SE LEE QUÉ ES (Manu, 23 dic): en la tablet no hay ratón para el «title». */
export default function PuntoReval({ fecha, pendiente, texto = false }: { fecha?: string | null, pendiente?: string | null, texto?: boolean }) {
  const [ver, setVer] = useState<{ x: number, y: number } | null>(null)
  useEffect(() => { if (!ver) return; const t = setTimeout(() => setVer(null), 6000); return () => clearTimeout(t) }, [ver])
  const d = diasHasta(fecha)
  const vencida = d != null && d < 0
  if (!vencida && !pendiente) return null
  const msg = [vencida && `Revaloración vencida hace ${-d!} ${-d! === 1 ? 'día' : 'días'}`, pendiente && `De la revaloración quedó pendiente: ${pendiente}`].filter(Boolean).join(' · ')
  return <span onClick={e => { e.stopPropagation(); setVer(v => v ? null : { x: Math.min(e.clientX, window.innerWidth - 240), y: e.clientY + 14 }) }} title={msg}
    style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 5, flexShrink: 0, verticalAlign: 'middle', cursor: 'pointer', padding: '4px 2px', margin: '-4px 0 -4px 3px' }}>
    {vencida && <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#D93025', display: 'inline-block' }}/>}
    {pendiente && <span style={{ width: 14, height: 14, borderRadius: '50%', background: '#E8A33D', color: '#fff', fontSize: 10, fontWeight: 800, display: 'inline-grid', placeItems: 'center', lineHeight: 1 }}>!</span>}
    {texto && vencida && <span style={{ fontSize: 11, color: '#B3261E', whiteSpace: 'nowrap' }}>revaloración</span>}
    {ver && <span style={{ position: 'fixed', top: ver.y, left: Math.max(8, ver.x - 20), zIndex: 999, background: '#262825', color: '#fff',
      fontSize: 12, fontWeight: 500, lineHeight: 1.35, padding: '7px 10px', borderRadius: 8, width: 220, whiteSpace: 'normal', boxShadow: '0 4px 14px rgba(0,0,0,.25)', textAlign: 'left' }}>{msg}</span>}
  </span>
}
