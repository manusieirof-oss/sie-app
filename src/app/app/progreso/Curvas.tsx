'use client'
import { useRef, useState } from 'react'

/* LAS GRÁFICAS DE PROGRESO (Manu, 21 dic: «más interactivas y más guapas; la línea recta
   no motiva»). Curvas suaves con su sombra de color, que se dibujan creciendo al aparecer
   (1,2 s) y, al tocar o arrastrar el dedo, una raya con el dato de ese día.
   Varias series a la vez (izquierda azul, derecha naranja). Un null es un día sin dato. */
export type Serie = { v: (number | null)[], col: string, lab?: string }
let nId = 0
const r1 = (x: number) => Math.round(x * 10) / 10

function camino(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }
  return d
}

export default function Curvas({ etiq, series, alto = 160, uni = '', cero = true, mini = false, ini, fin, onToca }: {
  etiq: string[], series: Serie[], alto?: number, uni?: string, cero?: boolean, mini?: boolean, ini?: string, fin?: string, onToca?: () => void
}) {
  const id = useRef('cv' + (++nId)).current
  const [h, setH] = useState<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const W = 300, H = alto, pl = mini ? 6 : 14, pr = mini ? 58 : 14, pt = mini ? 8 : 30, pb = mini ? 8 : 22
  const n = etiq.length
  const vs = series.flatMap(s => s.v.filter((x): x is number => x != null))
  if (!vs.length) return null
  let mn = Math.min(...vs), mx = Math.max(...vs)
  if (cero) mn = Math.min(0, mn)
  const pad = (mx - mn) * .15 || Math.max(1, Math.abs(mx) * .1)
  mx += pad; if (!cero) mn -= pad
  const X = (i: number) => pl + (n > 1 ? (i * (W - pl - pr)) / (n - 1) : (W - pl - pr) / 2), Y = (v: number) => pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb)
  const base = H - pb
  const elegir = (e: React.PointerEvent) => {
    const r = svg.current?.getBoundingClientRect(); if (!r) return
    const x = ((e.clientX - r.left) / r.width) * W
    setH(Math.max(0, Math.min(n - 1, Math.round(((x - pl) / (W - pl - pr)) * (n - 1)))))
  }
  return <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf pv-curvas" style={{ touchAction: mini ? 'auto' : 'pan-y', cursor: onToca && mini ? 'pointer' : 'crosshair' }}
    onClick={mini ? onToca : undefined} onPointerDown={mini ? undefined : elegir} onPointerMove={mini ? undefined : e => { if (e.buttons || e.pointerType === 'mouse') elegir(e) }}
    onPointerLeave={mini ? undefined : e => { if (e.pointerType === 'mouse') setH(null) }}>
    <defs>
      {series.map((s, k) => <linearGradient key={k} id={`${id}g${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.col} stopOpacity={series.length > 1 ? .35 : .55}/><stop offset="1" stopColor={s.col} stopOpacity="0"/></linearGradient>)}
      <clipPath id={`${id}c`}><rect x={0} y={0} width={0} height={H}><animate attributeName="width" from="0" to={W} dur="1.2s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".3 .7 .4 1"/></rect></clipPath>
      <filter id={`${id}f`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
    </defs>
    {!mini && [0.33, 0.66].map(f => <line key={f} x1={pl} x2={W - pr} y1={pt + f * (H - pt - pb)} y2={pt + f * (H - pt - pb)} stroke="rgba(255,255,255,.12)" strokeDasharray="3 5"/>)}
    {!mini && <line x1={pl} x2={W - pr} y1={base} y2={base} stroke="rgba(255,255,255,.3)"/>}
    <g clipPath={`url(#${id}c)`}>
      {series.map((s, k) => { const pts = s.v.map((v, i) => v == null ? null : [X(i), Y(v)] as [number, number]).filter(Boolean) as [number, number][]
        if (!pts.length) return null
        const d = camino(pts)
        return <g key={k}>
          {pts.length > 1 && <path d={`${d} L${pts[pts.length - 1][0]},${base} L${pts[0][0]},${base} Z`} fill={`url(#${id}g${k})`}/>}
          <path d={d} fill="none" stroke={s.col} strokeWidth={mini ? 2.5 : 3} strokeLinecap="round" opacity=".35" filter={`url(#${id}f)`}/>
          <path d={d} fill="none" stroke={s.col} strokeWidth={mini ? 2.5 : 3} strokeLinecap="round" strokeLinejoin="round"/>
          {!mini && pts.length <= 16 && pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={2.6} fill={s.col}/>)}
        </g> })}
    </g>
    {/* El último dato de cada serie: punto que late y su número. */}
    {series.map((s, k) => { let i = s.v.length - 1; while (i >= 0 && s.v[i] == null) i--; if (i < 0) return null
      const v = s.v[i] as number, x = X(i), y = Y(v), prev = (() => { let j = i - 1; while (j >= 0 && s.v[j] == null) j--; return j >= 0 ? Y(s.v[j] as number) : y })(),
        // Por el lado de la curva que queda libre: si sube hasta el final, encima; si baja, debajo.
        ty = mini ? Math.max(12, Math.min(H - 4, y + 4 + (series.length > 1 ? (k ? 8 : -8) : 0))) : ((prev >= y && y > pt + 22) || y > base - 22 ? y - 14 : prev >= y ? y + 36 : y + 24) + (series.length > 1 ? (k ? 12 : -12) : 0)
      return <g key={k}>
        <circle cx={x} cy={y} r={0} fill={s.col} stroke="#fff" strokeWidth={2}><animate attributeName="r" values="0;0;6" keyTimes="0;.85;1" dur="1.2s" fill="freeze"/></circle>
        <circle cx={x} cy={y} r={6} fill="none" stroke={s.col} strokeWidth={2} opacity={0}><animate attributeName="r" values="6;14" dur="1.8s" begin="1.2s" repeatCount="indefinite"/><animate attributeName="opacity" values=".7;0" dur="1.8s" begin="1.2s" repeatCount="indefinite"/></circle>
        
        <text x={mini ? W - pr + 12 : x - 10} y={mini ? ty : Math.max(pt + 2, Math.min(base - 8, ty))} paintOrder="stroke" stroke={mini ? 'none' : 'rgba(46,122,128,.85)'} strokeWidth={4} strokeLinejoin="round" fill={mini ? s.col : '#fff'} fontSize={mini ? 12.5 : 14} fontWeight={800} textAnchor={mini ? 'start' : 'end'}>{r1(v)}{uni}</text>
      </g> })}
    {!mini && ini && <text x={pl} y={H - 6} fill="#d7ecee" fontSize={10}>{ini}</text>}
    {!mini && fin && <text x={W - pr} y={H - 6} fill="#d7ecee" fontSize={10} textAnchor="end">{fin}</text>}
    {!mini && h == null && <text x={pl} y={14} fill="#d7ecee" fontSize={10}>☝︎ toca o arrastra para ver cada día{onToca ? '' : ''}</text>}
    {!mini && onToca && <text x={W - pr} y={14} fill="#F2D27A" fontSize={10.5} fontWeight={700} textAnchor="end" style={{ cursor: 'pointer' }} onClick={e => { e.stopPropagation(); onToca() }} onPointerDown={e => e.stopPropagation()}>ver todo ⤢</text>}
    {/* El dato del día tocado. */}
    {!mini && h != null && (() => { const x = X(h), vals = series.map(s => ({ s, v: s.v[h] })).filter(o => o.v != null)
      const bw = 118, bx = Math.max(2, Math.min(W - bw - 2, x - bw / 2)), bh = 18 + vals.length * 15
      return <g pointerEvents="none">
        <line x1={x} x2={x} y1={pt - 6} y2={base} stroke="#fff" strokeWidth={1.2} strokeDasharray="3 3"/>
        {vals.map(({ s, v }, k) => <circle key={k} cx={x} cy={Y(v as number)} r={5.5} fill={s.col} stroke="#fff" strokeWidth={2}/>)}
        <rect x={bx} y={2} width={bw} height={bh} rx={8} fill="#fff" opacity={.96}/>
        <text x={bx + 8} y={15} fill="#1F4A50" fontSize={10.5} fontWeight={700}>{etiq[h]}</text>
        {vals.map(({ s, v }, k) => <text key={k} x={bx + 8} y={30 + k * 15} fill={s.col === '#fff' ? '#1F4A50' : s.col} fontSize={12} fontWeight={800}>{s.lab ? s.lab + ' ' : ''}{r1(v as number)}{uni}</text>)}
      </g> })()}
  </svg>
}
