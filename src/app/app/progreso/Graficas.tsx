'use client'
import { COLORES } from '@/lib/coloresEntreno'
import { useState } from 'react'

/* GRÁFICAS VISTOSAS de «Lo que entrenas» (Tu plan). Encima de las barras con números:
   la ARAÑA de patrones (lo de ahora en dorado, los 3 meses anteriores en blanco
   discontinuo) y el ROSCO grande de músculos, articulaciones, material… que se rellena
   al aparecer; al tocar un trozo, su nombre y su % en el centro. */
const COL = ['#F2C14E', '#FF8A65', '#8EC9FF', '#9BE7C4', '#C9B8FF', '#FFFFFF', '#F7A1C4', '#7FD1D8']

export function Arana({ ejes }: { ejes: [string, number, number][] }) {
  const W = 300, H = 270, cx = 150, cy = 140, R = 92, n = ejes.length
  const mx = Math.max(1, ...ejes.flatMap(e => [e[1], e[2]]))
  const P = (i: number, v: number) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n, r = (v / mx) * R; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] }
  const poly = (k: 1 | 2) => ejes.map((e, i) => P(i, e[k]).join(',')).join(' ')
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="pv-graf">
    {[.25, .5, .75, 1].map(f => <polygon key={f} points={ejes.map((_, i) => P(i, mx * f).join(',')).join(' ')} fill="none" stroke="rgba(255,255,255,.16)"/>)}
    {ejes.map((_, i) => { const [x, y] = P(i, mx); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(255,255,255,.16)"/> })}
    <polygon points={poly(2)} fill="none" stroke="#fff" strokeWidth={1.5} strokeDasharray="4 4" opacity={.7}/>
    <g style={{ transformOrigin: `${cx}px ${cy}px`, animation: 'pv-arana 1s cubic-bezier(.3,.7,.4,1) both' }}>
      <polygon points={poly(1)} fill="rgba(242,193,78,.38)" stroke="#F2C14E" strokeWidth={3} strokeLinejoin="round"/>
      {ejes.map((e, i) => { const [x, y] = P(i, e[1]); return <circle key={i} cx={x} cy={y} r={5} fill="#F2C14E" stroke="#fff" strokeWidth={2}/> })}
    </g>
    {ejes.map((e, i) => { const [x, y] = P(i, mx * 1.22), up = e[2] ? (e[1] >= e[2] ? ' ↑' : ' ↓') : ''
      return <text key={i} x={x} y={y} fill="#fff" fontSize={11} fontWeight={700} textAnchor={Math.abs(x - cx) < 10 ? 'middle' : x > cx ? 'start' : 'end'}>
        <tspan x={x} dy={0}>{e[0]}</tspan><tspan x={x} dy={13} fill="#F2D27A" fontWeight={800}>{e[1]}{up}</tspan></text> })}
  </svg>
}

export function RoscoGrande({ items, total }: { items: [string, number][], total: number }) {
  const [sel, setSel] = useState<number | null>(null)
  const top = items.slice(0, 7), resto = items.slice(7).reduce((s, x) => s + x[1], 0)
  const parts: [string, number][] = resto > 0 ? [...top, ['Otros', resto]] : top
  const sum = parts.reduce((s, p) => s + p[1], 0) || 1, r = 70, c = 2 * Math.PI * r
  let off = 0
  const s = sel != null ? parts[sel] : parts[0]
  return <div className="pv-rosco">
    <svg viewBox="0 0 200 200" width="100%" style={{ maxWidth: 230 }}>
      {parts.map(([n, v], i) => { const L = Math.max(0, (c * v) / sum - 2), el = <circle key={n} cx={100} cy={100} r={r} fill="none" stroke={COLORES[n] || COL[i % COL.length]}
        strokeWidth={sel === i ? 34 : 26} strokeDasharray={`0 ${c}`} strokeDashoffset={-off} transform="rotate(-90 100 100)" style={{ cursor: 'pointer', transition: 'stroke-width .2s' }} onClick={() => setSel(sel === i ? null : i)}>
        <animate attributeName="stroke-dasharray" from={`0 ${c}`} to={`${L} ${c - L}`} begin={`${i * .08}s`} dur=".9s" fill="freeze"/></circle>; off += (c * v) / sum; return el })}
      <text x={100} y={92} textAnchor="middle" fill="#fff" fontSize={26} fontWeight={900}>{Math.round((100 * s[1]) / sum)}%</text>
      <text x={100} y={112} textAnchor="middle" fill="#F2D27A" fontSize={11} fontWeight={800}>{s[0].length > 22 ? s[0].slice(0, 21) + '…' : s[0]}</text>
      <text x={100} y={127} textAnchor="middle" fill="#d7ecee" fontSize={9.5}>{s[1]} de {total} series</text>
    </svg>
    <div className="ley">{parts.map(([n], i) => <button key={n} type="button" className={sel === i ? 'on' : ''} onClick={() => setSel(sel === i ? null : i)}><i style={{ background: COLORES[n] || COL[i % COL.length] }}/>{n}</button>)}</div>
  </div>
}
