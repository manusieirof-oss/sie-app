'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { mejorDe, deCasa } from '../series'
import Ico from '../Ico'

// LA HISTORIA DE UN CROMO: al abrirlo, su línea se dibuja sola, punto a punto. Cada punto
// lleva el color de dónde lo hizo (centro o casa); el récord, en rojo. Debajo, el primer
// día, hoy y cuánto ha mejorado. Datos: app_cromo_historia() (sql/app-27).
const W = 260, H = 130, PX = 14, PY = 20
const fecha = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }).replace('.', '')

export default function Historia({ id, compacta = false }: { id: string, compacta?: boolean }) {
  const [d, setD] = useState<any[] | null>(null)
  useEffect(() => { supabase.rpc('app_cromo_historia', { eid: id }).then(({ data, error }) => setD(error ? [] : (data as any[]) || [])) }, [id])
  if (!d) return null
  // Lo mejor de cada día; si un día lo hizo en los dos sitios, cuenta el centro.
  const dias: Record<string, { f: string, o: string, rm: number, peso: number, reps: number, seg: number }> = {}
  for (const r of d) {
    const m = mejorDe(r.s), x = dias[r.f] || (dias[r.f] = { f: r.f, o: r.o, rm: 0, peso: 0, reps: 0, seg: 0 })
    if (r.o === 'centro') x.o = 'centro'
    x.rm = Math.max(x.rm, m.rm); x.peso = Math.max(x.peso, m.peso); x.reps = Math.max(x.reps, m.reps); x.seg = Math.max(x.seg, m.seg)
  }
  const lista = Object.values(dias).sort((a, b) => a.f.localeCompare(b.f))
  const k = lista.some(x => x.rm > 0) ? 'rm' : lista.some(x => x.peso > 0) ? 'peso' : lista.some(x => x.reps > 0) ? 'reps' : lista.some(x => x.seg > 0) ? 'seg' : null
  if (!k) return null
  const pts = lista.filter(x => (x as any)[k] > 0).map(x => ({ ...x, v: (x as any)[k] as number }))
  const u = (v: number) => k === 'reps' ? `${Math.round(v)} rep` : k === 'seg' ? `${Math.round(v)} s` : `${(Math.round(v * 2) / 2).toString().replace('.', ',')} kg`
  const que = k === 'rm' ? 'Tu fuerza (máximo estimado)' : k === 'peso' ? 'El peso que mueves' : k === 'reps' ? 'Tus repeticiones' : 'Tu tiempo'
  if (pts.length < 2) return compacta ? null : <div className="capp-hist"><p className="que">{que}</p><p className="poco">Cuando lo hagas unas veces más, aquí verás tu línea.</p></div>
  const t0 = +new Date(pts[0].f), t1 = +new Date(pts[pts.length - 1].f), vmin = Math.min(...pts.map(p => p.v)), vmax = Math.max(...pts.map(p => p.v))
  const x = (f: string) => PX + (t1 > t0 ? ((+new Date(f) - t0) / (t1 - t0)) : .5) * (W - 2 * PX)
  const y = (v: number) => H - PY - (vmax > vmin ? (v - vmin) / (vmax - vmin) : .5) * (H - 2 * PY)
  const iRec = pts.reduce((b, p, i) => p.v >= pts[b].v ? i : b, 0)
  const linea = pts.map(p => `${x(p.f).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const primero = pts[0], ultimo = pts[pts.length - 1], fac = ultimo.v / primero.v
  const meses = Math.max(1, Math.round((t1 - t0) / (30 * 864e5)))
  const frase = fac >= 1.9 ? `Hace ${meses} ${meses === 1 ? 'mes' : 'meses'} hacías ${u(primero.v)}. Hoy, ${fac >= 2.8 ? 'el triple' : 'el doble'}.`
    : fac >= 1.05 ? `En ${meses} ${meses === 1 ? 'mes' : 'meses'} has ganado ${u(ultimo.v - primero.v)}.`
    : 'Sigue así: lo importante es la constancia.'
  return (
    <div className={'capp-hist' + (compacta ? ' compacta' : '')}>
      <p className="que">{que}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${que}: de ${u(primero.v)} a ${u(ultimo.v)}`}>
        <line x1={PX} y1={H - PY} x2={W - PX} y2={H - PY} stroke="#E8DFC4"/>
        <polygon points={`${linea} ${x(ultimo.f)},${H - PY} ${x(primero.f)},${H - PY}`} fill="#3F8F95" opacity=".1"/>
        <polyline className="linea" pathLength={1} points={linea} fill="none" stroke="#3F8F95" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round"/>
        {pts.map((p, i) => <circle key={p.f} className="pt" style={{ animationDelay: `${.2 + (1.8 * i) / pts.length}s` }} cx={x(p.f)} cy={y(p.v)}
          r={i === iRec ? 6.5 : 4.5} fill={i === iRec ? '#E2574C' : deCasa(p.o) ? '#F2B33D' : '#3F8F95'} stroke="#fff" strokeWidth={i === iRec ? 2 : 1}/>)}
        <text x={Math.min(W - PX, Math.max(PX + 40, x(pts[iRec].f)))} y={Math.max(11, y(pts[iRec].v) - 10)} fontSize="10" fontWeight="800" textAnchor="middle" fill="#E2574C">Récord {u(pts[iRec].v)}</text>
        <text x={PX} y={H - 5} fontSize="9" fill="#8a7a45">{fecha(primero.f)}</text>
        <text x={W - PX} y={H - 5} fontSize="9" textAnchor="end" fill="#8a7a45">{fecha(ultimo.f)}</text>
      </svg>
      <div className="ley"><span style={{ color: '#3F8F95' }}>● en el centro</span><span style={{ color: '#C99318' }}>● en casa</span><span style={{ color: '#E2574C' }}>● récord</span></div>
      <div className="datos3"><div><b>{u(primero.v)}</b><small>EL 1.º DÍA</small></div><div><b>{u(ultimo.v)}</b><small>LA ÚLTIMA</small></div>
        <div><b>{fac >= 1.05 ? `×${fac.toFixed(1).replace('.', ',')}` : '='}</b><small>{fac >= 1.05 ? 'MÁS' : 'IGUAL'}</small></div></div>
      {!compacta && <p className="hito"><Ico n="i_estrella"/> {frase}</p>}
    </div>
  )
}
