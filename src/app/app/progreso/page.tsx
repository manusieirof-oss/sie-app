'use client'
import { useEffect, useMemo, useState } from 'react'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { mejorDe, deCasa } from '../series'

// TU PROGRESO: las barras del mapa de la ficha, sin el muñeco. Lo hecho en el centro y en
// casa en los últimos 3 meses, comparado con los 3 anteriores. Con velos: patrones de
// movimiento, fuerza máxima estimada, cómo ha entrenado (capacidades) y zonas.
// Datos: app_mi_progreso() (sql/app-27).

type Velo = 'patrones' | 'fuerza' | 'capacidades' | 'zonas'
const VELOS: [Velo, string][] = [['patrones', 'Patrones'], ['fuerza', 'Fuerza máxima'], ['capacidades', 'Cómo entrenas'], ['zonas', 'Zonas']]
const PATRONES = [
  { k: 'rodilla', t: 'Rodilla', e: '🦵' }, { k: 'cadera', t: 'Cadera', e: '🍑' }, { k: 'empuje', t: 'Empuje', e: '🫸' },
  { k: 'traccion', t: 'Tracción', e: '🧗' }, { k: 'tronco', t: 'Tronco', e: '🧍' },
]
/** El patrón de cada ejercicio, por sus músculos (como el generador de sesiones). */
function patronesDe(mus: string[]) {
  const m = mus.join(' ').toLowerCase(), p: string[] = []
  if (/cu[aá]driceps/.test(m)) p.push('rodilla')
  if (/gl[uú]teo|isquio/.test(m)) p.push('cadera')
  if (/pectoral|tr[ií]ceps/.test(m) || (/deltoides/.test(m) && !/dorsal|trapecio/.test(m))) p.push('empuje')
  if (/dorsal|trapecio|b[ií]ceps|romboides/.test(m)) p.push('traccion')
  if (/abdom|oblicu|transverso|cuadrado lumbar/.test(m)) p.push('tronco')
  return p
}
const COLORES = ['#3F8F95', '#F2B33D', '#8FC5A6', '#A9B6D8', '#E0894A', '#C792C8', '#9A9C97']
const kg = (x: number) => `${Math.round(x * 2) / 2} kg`.replace('.', ',')

export default function Progreso() {
  const [d, setD] = useState<any>(() => guardado('app_mi_progreso') ?? null)
  const [error, setError] = useState(false)
  const [velo, setVelo] = useState<Velo>('patrones')
  useEffect(() => { rpc('app_mi_progreso').then(({ data, error }) => { if (error) setError(true); else setD(data || { registros: [], ejercicios: {} }) }) }, [])

  const calc = useMemo(() => {
    if (!d) return null
    const hoy = new Date((d.hoy || new Date().toISOString().slice(0, 10)) + 'T12:00:00')
    const dias = (f: string) => Math.round((+hoy - +new Date(f + 'T12:00:00')) / 864e5)
    const ej = d.ejercicios || {}
    const pat = { cur: {} as Record<string, number>, prev: {} as Record<string, number> }
    const zon: Record<string, number> = {}, cap: Record<string, number> = {}
    const fuerza: Record<string, { cur: number, prev: number }> = {}
    const fechas = new Set<string>(), casa = new Set<string>()
    for (const r of d.registros || []) {
      const t = dias(r.f), cur = t <= 90, info = ej[r.e]; if (!info) continue
      const m = mejorDe(r.s)
      for (const p of patronesDe(info.mus || [])) { const o = cur ? pat.cur : pat.prev; o[p] = (o[p] || 0) + m.n }
      if (cur) {
        fechas.add(r.f); if (deCasa(r.o)) casa.add(r.f)
        for (const a of info.art || []) zon[a] = (zon[a] || 0) + m.n
        if (r.c) cap[r.c] = (cap[r.c] || 0) + m.n
      }
      if (m.rm > 0) { const f = fuerza[r.e] || (fuerza[r.e] = { cur: 0, prev: 0 }); if (cur) f.cur = Math.max(f.cur, m.rm); else f.prev = Math.max(f.prev, m.rm) }
    }
    return { pat, zon, cap, fuerza, ej, sesiones: fechas.size, enCasa: casa.size }
  }, [d])

  const barras = (o: Record<string, number>, nombre: (k: string) => string) => {
    const xs = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 8), max = Math.max(1, ...xs.map(x => x[1]))
    return xs.length ? xs.map(([k, v]) => <div key={k} className="pb"><span>{nombre(k)}</span><div className="b"><i style={{ width: `${(100 * v) / max}%` }}/></div><em>{v}</em></div>)
      : <p className="capp-prog-vacio">Aún no hay nada aquí.</p>
  }

  return (
    <>
      <main className="capp-col capp-con-nav capp-prog">
        <header className="capp-hola"><small>Últimos 3 meses</small><h1>Tu progreso</h1></header>
        {error ? <div className="capp-vacio">Aún no está listo. Vuelve en un rato.</div>
          : !calc ? <div className="capp-vacio">Un momento…</div> : <>
          <div className="capp-prog-res"><div><b>{calc.sesiones}</b><small>días entrenados</small></div><div><b>{calc.sesiones - calc.enCasa}</b><small>en el centro</small></div><div><b>{calc.enCasa}</b><small>en casa</small></div></div>
          <div className="capp-prog-velos">{VELOS.map(([k, t]) => <button key={k} type="button" className={velo === k ? 'on' : ''} onClick={() => setVelo(k)}>{t}</button>)}</div>

          {velo === 'patrones' && <section className="capp-prog-tarj">
            <h3>Patrones de movimiento</h3><p className="sub">Series de cada patrón, y cómo va frente a los 3 meses anteriores.</p>
            {(() => {
              const max = Math.max(1, ...PATRONES.map(p => calc.pat.cur[p.k] || 0)), tot = PATRONES.reduce((s, p) => s + (calc.pat.cur[p.k] || 0), 0)
              return PATRONES.map(p => {
                const v = calc.pat.cur[p.k] || 0, a = calc.pat.prev[p.k] || 0, poco = tot > 0 && v / tot < .12
                const tend = !v ? '' : !a ? 'nuevo' : Math.round((100 * (v - a)) / a)
                return <div key={p.k} className="pb"><span>{p.e} {p.t}</span><div className="b"><i style={{ width: `${(100 * v) / max}%`, background: poco ? '#E0894A' : undefined }}/></div>
                  <em className={poco ? 'dn' : typeof tend === 'number' && tend > 0 ? 'up' : ''}>{poco ? 'poco' : typeof tend === 'number' ? (tend > 0 ? `↑ ${tend}%` : tend < 0 ? `↓ ${-tend}%` : '=') : tend}</em></div>
              })
            })()}
          </section>}

          {velo === 'fuerza' && <section className="capp-prog-tarj">
            <h3>Fuerza máxima</h3><p className="sub">Lo máximo que podrías levantar una vez, calculado con tus series.</p>
            {(() => {
              const xs = Object.entries(calc.fuerza).filter(([, f]) => f.cur > 0).sort((a, b) => b[1].cur - a[1].cur).slice(0, 10)
              if (!xs.length) return <p className="capp-prog-vacio">Cuando hagas ejercicios con peso, aquí verás tu fuerza.</p>
              return xs.map(([id, f]) => {
                const dlt = f.prev > 0 ? f.cur - f.prev : null, e = calc.ej[id]
                return <div key={id} className="fm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {e?.img ? <img src={e.img} alt=""/> : <i>🏋️</i>}
                  <b>{e?.n || 'Ejercicio'}</b><strong>{kg(f.cur)}</strong>
                  <small className={dlt && dlt > 0 ? 'up' : dlt && dlt < 0 ? 'dn' : ''}>{dlt == null ? 'nuevo' : Math.abs(dlt) < .5 ? '=' : `${dlt > 0 ? '+' : '−'}${kg(Math.abs(dlt))}`}</small></div>
              })
            })()}
          </section>}

          {velo === 'capacidades' && <section className="capp-prog-tarj">
            <h3>Cómo has entrenado</h3><p className="sub">El tipo de trabajo de tus clases (series de cada uno).</p>
            {(() => {
              const xs = Object.entries(calc.cap).sort((a, b) => b[1] - a[1]), tot = xs.reduce((s, x) => s + x[1], 0)
              if (!xs.length) return <p className="capp-prog-vacio">Aún no hay clases con tipo de trabajo.</p>
              return <>
                <div className="pila">{xs.map(([k, v], i) => <i key={k} style={{ width: `${(100 * v) / tot}%`, background: COLORES[i % COLORES.length] }}/>)}</div>
                {xs.map(([k, v], i) => <div key={k} className="leyp"><i style={{ background: COLORES[i % COLORES.length] }}/>{k.charAt(0).toUpperCase() + k.slice(1)}<em>{Math.round((100 * v) / tot)}%</em></div>)}
              </>
            })()}
          </section>}

          {velo === 'zonas' && <section className="capp-prog-tarj">
            <h3>Zonas que has trabajado</h3><p className="sub">Series por articulación.</p>
            {barras(calc.zon, k => k)}
          </section>}
        </>}
      </main>
      <Navegacion/>
    </>
  )
}
