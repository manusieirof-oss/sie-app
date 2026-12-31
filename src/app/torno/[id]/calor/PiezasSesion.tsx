'use client'
import { useEffect, useRef, useState } from 'react'
import { clonar, segTxt, nombreZona, ZPLAN, TRENES, type Mesa } from '@/lib/planCalor'
import { MUS_RIG } from '@/lib/mapaTrabajo'
import { categoriaDe } from '@/lib/etiquetas'
import { opcionesEje, MIX_DEFECTO, LADOS, type ParteEst, type MixSes } from '@/lib/montarCalor'
import { COLOR_EJECUCION } from '@/lib/trabajo'

// PIEZAS DE LAS SESIONES (Manu, 29 dic): la estructura (partes, tiempo, organización) y la
// mezcla de ejecución y lateralidad. Las usan las sesiones montadas y los «Ajustes de la
// sesión» de la mesa del cliente (lo que lleva y lo que se le pide).
const LATC: Record<string, string> = { Bilateral: '#6E716C', Unilateral: '#8C6BB1', Alterno: '#2F8F83' }
const EJEC = COLOR_EJECUCION

/** Barra con asas: arrastrar una pasa % solo entre los dos tramos que separa (siempre suma 100). */
export function Barra({ ent, cols, edit, onFin, alto = 40 }: { ent: [string, number, string?][], cols: (k: string) => string, edit: boolean, onFin: (v: Record<string, number>) => void, alto?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [vals, setVals] = useState<number[] | null>(null)
  const t = ent.reduce((n, [, v]) => n + v, 0) || 1
  const ps = vals || ent.map(([, v]) => v / t * 100)
  let acc = 0
  return <div className="ms-bar" ref={ref} style={{ height: alto }}>
    {ent.map(([k, , et], j) => { const p = ps[j]; acc += p; const izq = acc; return [
      <div key={k} className="sg" style={{ width: p + '%', background: cols(k) }}><b>{et || k}</b><span>{Math.round(p)}%</span></div>,
      edit && j < ent.length - 1 && <div key={k + 'a'} className="asa" style={{ left: izq + '%' }} onPointerDown={e => {
        const el = e.currentTarget; el.setPointerCapture(e.pointerId)
        const base = ent.map(([, v]) => v / t * 100), ini = base.slice(0, j).reduce((n, v) => n + v, 0), par = base[j] + base[j + 1]
        let cur = base
        el.onpointermove = ev => { const r = ref.current!.getBoundingClientRect(); const v = Math.max(0, Math.min(par, Math.round((ev.clientX - r.left) / r.width * 100 - ini))); cur = base.slice(); cur[j] = v; cur[j + 1] = par - v; setVals(cur) }
        el.onpointerup = () => { el.onpointermove = null; setVals(null); onFin(Object.fromEntries(ent.map(([k2], i) => [k2, Math.round(cur[i])]))) }
      }} />] })}
  </div>
}

export function Estructura({ partes, distintas, cfg, minSes, onCambia }: { partes: ParteEst[], distintas: boolean, cfg: any, minSes: number, onCambia: (p: ParteEst[]) => void }) {
  const ed = (fn: (b: ParteEst[]) => void) => { const b = clonar(partes); fn(b); onCambia(b) }
  const ints = cfg.intensidades.filter((i: any) => i.id !== 'lib')
  const colI = (id: string) => cfg.intensidades.find((i: any) => i.id === id)?.color || '#A9ABA6'
  const [zonasDe, setZonasDe] = useState<number | null>(null)
  return <div className="ms-ctl">
    {distintas && <div className="ms-nota" style={{ color: '#C9A227' }}>Las elegidas tienen estructuras distintas: al tocar algo se igualan a la primera.</div>}
    <div className="ms-lbl">Reparto del tiempo · arrastra las asas blancas</div>
    <Barra ent={partes.map((p, i) => [String(i), p.p, `${p.n} · ${segTxt(minSes * p.p / 100)}`] as [string, number, string])} cols={k => colI(partes[+k].i[0])} edit
      onFin={v => ed(b => b.forEach((p, i) => { p.p = v[String(i)] }))} />
    <div className="ms-lbl">Partes</div>
    {partes.map((x, i) => <div key={i} className="ms-pcard">
      <div className="ms-pfila"><span className="dot" style={{ background: colI(x.i[0]) }} />
        <input className="input" value={x.n} onChange={e => ed(b => { b[i].n = e.target.value })} />
        <span className="ms-nota"><b style={{ color: 'var(--n)' }}>{x.p}%</b> · {segTxt(minSes * x.p / 100)}</span>
        <span className="ints">{ints.map((I: any) => { const on = x.i.includes(I.id); return <button key={I.id} className={on ? 'on' : ''} style={on ? { background: I.color } : {}}
          onClick={() => ed(b => { const y = b[i]; y.i = on ? y.i.filter(z => z !== I.id) : [...y.i, I.id]; if (!y.i.length) y.i = [I.id] })}>{I.nombre}</button> })}</span>
        <span className="acc2"><button disabled={i === 0} onClick={() => ed(b => { [b[i], b[i - 1]] = [b[i - 1], b[i]] })}>↑</button><button disabled={i === partes.length - 1} onClick={() => ed(b => { [b[i], b[i + 1]] = [b[i + 1], b[i]] })}>↓</button>
          <button disabled={partes.length < 2} onClick={() => ed(b => { const q = b[i].p; b.splice(i, 1); b[Math.max(0, i - 1)].p += q })}>✕</button></span>
      </div>
      <div className="ms-pfila2">Organización <span className="seg2">{([['ejercicio', 'Ejercicio a ejercicio'], ['superserie', 'Superserie'], ['circuito', 'Circuito']] as const).map(([k, t]) =>
        <button key={k} className={x.org === k ? 'on' : ''} onClick={() => ed(b => { b[i].org = k; (b[i] as any).orgMano = true })}>{t}</button>)}</span>
        {x.org !== 'ejercicio' && <> de <span className="seg2"><button onClick={() => ed(b => { b[i].g = Math.max(2, (b[i].g || 3) - 1) })}>−</button><button className="on">{x.g || 3}</button><button onClick={() => ed(b => { b[i].g = Math.min(6, (b[i].g || 3) + 1) })}>+</button></span> en {x.g || 3}</>}
        {/* SERIES DE LA PARTE (vueltas en circuito), para todos sus ejercicios. «Auto» = las de cada uno. */}
        <span style={{ marginLeft: 10 }}>{x.org === 'circuito' ? 'Vueltas' : 'Series'} <span className="seg2">
          <button onClick={() => ed(b => { const v = (b[i].s || 0) - 1; b[i].s = v > 0 ? v : undefined })}>−</button>
          <button className="on">{x.s || 'auto'}</button>
          <button onClick={() => ed(b => { b[i].s = Math.min(8, (b[i].s || 2) + 1) })}>+</button></span></span>
      </div>
      {/* RITMO DE LA PARTE: rotando zonas o por bloques; y el descanso activo entre principales. */}
      <div className="ms-pfila2">Ritmo <span className="seg2">{([['mezcla', 'Mezclado'], ['bloques', 'Por bloques']] as const).map(([k, t]) =>
        <button key={k} className={(x.ritmo || 'mezcla') === k ? 'on' : ''} title={k === 'mezcla' ? 'Va rotando zonas: pierna, abdomen, brazo…' : 'Primero todo lo de una zona y luego la siguiente'}
          onClick={() => ed(b => { b[i].ritmo = k })}>{t}</button>)}</span>
        <label style={{ marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} title="Detrás de cada ejercicio principal, uno corto de control o equilibrio (descanso activo)">
          <input type="checkbox" checked={!!x.pareja} onChange={e => ed(b => { b[i].pareja = e.target.checked || undefined })}/> Descanso activo</label>
        <label style={{ marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} title="En las partes principales, los ejercicios con un esfuerzo parecido (a 1 del más exigente). Quitado, puede mezclar esfuerzos muy distintos.">
          <input type="checkbox" checked={x.parejaDif !== false} onChange={e => ed(b => { b[i].parejaDif = e.target.checked ? undefined : false })}/> Dificultad pareja</label>
        {/* NÚMERO POR ZONA EN ESTA PARTE (si no, vale el de Zonas para las principales). */}
        {(() => { const n = Object.entries(x.cuantos || {}).filter(([, v]) => v > 0)
          return <button type="button" className="chip-sel" style={{ marginLeft: 12 }} onClick={() => setZonasDe(zonasDe === i ? null : i)}>
            {n.length ? n.map(([k, v]) => `${v} ${nombreZona(k).toLowerCase()}`).join(' · ') : 'Número por zona'} {zonasDe === i ? '▴' : '▾'}</button> })()}
      </div>
      {zonasDe === i && <div className="ms-pfila2" style={{ flexWrap: 'wrap', gap: 10 }}>
        {ZPLAN.map(z => { const n = x.cuantos?.[z.k] || 0
          const pon = (v: number) => ed(b => { const c = { ...(b[i].cuantos || {}) }; if (v > 0) c[z.k] = v; else delete c[z.k]; b[i].cuantos = Object.keys(c).length ? c : undefined })
          return <span key={z.k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: n ? 'var(--n)' : 'var(--grl)' }}>{z.n}
            <span className="seg2"><button onClick={() => pon(Math.max(0, n - 1))}>−</button><button className={n ? 'on' : ''}>{n}</button><button onClick={() => pon(Math.min(8, n + 1))}>+</button></span></span> })}
      </div>}
    </div>)}
    <button className="ms-ch" onClick={() => ed(b => { const m = b.reduce((a, x) => (x.p > a.p ? x : a), b[0]), q = Math.min(10, Math.floor(m.p / 2)); m.p -= q; b.push({ n: 'Parte nueva', p: q, i: ['hiper'], org: 'ejercicio', g: 3 }) })}>+ Añadir parte</button>
    <div className="ms-nota">Cada parte llena su % del tiempo de trabajo con ejercicios: 2 series cada uno y 4 en fuerza. La intensidad decide la dosis y qué ejercicios caben. Ejecución y lateralidad se cambian en cada ejercicio y luego en el torno.</div>
  </div>
}

export function Mezcla({ mix, cfg, usadas, onCambia }: { mix: MixSes, cfg: any, usadas: Set<string>, onCambia: (m: MixSes) => void }) {
  const ed = (fn: (m: MixSes) => void) => { const m = clonar(mix); fn(m); onCambia(m) }
  const nomE = (id: string) => cfg.ejecuciones.find((e: any) => e.id === id)?.nombre || id
  return <div className="ms-ctl">
    <div className="ms-lbl">Lateralidad</div>
    <div className="ms-mixrow"><b>Todos los ejercicios</b>
      <span className="seg2"><button className={mix.lat ? '' : 'on'} onClick={() => ed(m => { delete m.lat })}>Biblioteca</button><button className={mix.lat ? 'on' : ''} onClick={() => ed(m => { m.lat = { Bilateral: 60, Unilateral: 25, Alterno: 15 } })}>A mano</button></span>
      {mix.lat ? <Barra alto={32} ent={LADOS.map(l => [l, mix.lat![l] || 0] as [string, number])} cols={k => LATC[k]} edit onFin={v => ed(m => { m.lat = v })} /> : <span className="ms-nota">cada ejercicio con la de la biblioteca</span>}
    </div>
    <div className="ms-lbl">Ejecución por capacidad</div>
    {cfg.intensidades.filter((i: any) => i.id !== 'lib').map((I: any) => {
      const ops = opcionesEje(cfg, I.id), man = mix.eje?.[I.id], base = man || MIX_DEFECTO[I.id] || {}
      const ent = ops.map(o => [o, base[o] || 0, nomE(o)] as [string, number, string]).filter(([, v]) => man || v > 0)
      return <div key={I.id} className={'ms-mixrow' + (usadas.has(I.id) ? '' : ' apag')}>
        <span><b style={{ color: I.color }}>{I.nombre}</b>{!usadas.has(I.id) && <small>no está en esta sesión</small>}</span>
        {ops.length ? <>
          <span className="seg2"><button className={man ? '' : 'on'} onClick={() => ed(m => { if (m.eje) { delete m.eje[I.id]; if (!Object.keys(m.eje).length) delete m.eje } })}>Ajustes</button>
            <button className={man ? 'on' : ''} onClick={() => ed(m => { m.eje ||= {}; m.eje[I.id] = Object.fromEntries(ops.map(o => [o, (MIX_DEFECTO[I.id] || {})[o] || 0])) })}>A mano</button></span>
          {ent.length ? <Barra alto={32} ent={ent} cols={k => EJEC[k] || '#A9ABA6'} edit={!!man} onFin={v => ed(m => { m.eje![I.id] = v })} /> : <span className="ms-nota">—</span>}
        </> : <span className="ms-nota">sin ejecución</span>}
      </div>
    })}
    <div className="ms-nota">«Ajustes» usa la mezcla por defecto de cada capacidad. Arrastra las asas para repartir a mano. Tocar la etiqueta de un ejercicio manda sobre esto.</div>
  </div>
}


export const CSS_PIEZAS = `
.ms-nota{font-size:11.5px;color:var(--grl);line-height:1.4}
.ms-lbl{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--grl);margin:14px 0 6px;font-weight:600}
.ms-ctl{display:flex;flex-direction:column;gap:10px}
.ms-bar{position:relative;border-radius:12px;overflow:hidden;display:flex;touch-action:none;user-select:none;flex:1;min-width:240px}
.ms-bar .sg{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-size:11px;line-height:1.15;white-space:nowrap;overflow:hidden;min-width:0}
.ms-bar .asa{position:absolute;top:0;bottom:0;width:18px;margin-left:-9px;cursor:ew-resize;display:grid;place-items:center;z-index:2}
.ms-bar .asa::after{content:'';width:5px;height:60%;border-radius:3px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.18)}
.ms-pcard{border-bottom:1px dashed var(--bd);padding:6px 0 10px}
.ms-pfila{display:grid;grid-template-columns:14px 1.2fr 110px 1.8fr 96px;gap:10px;align-items:center;padding:4px 0}
.ms-pfila .dot{width:12px;height:12px;border-radius:50%}
.ints{display:flex;gap:4px;flex-wrap:wrap}.ints button{font-size:11.5px;padding:3px 9px;border-radius:99px;border:1px solid var(--bd);background:#fff;cursor:pointer;font-family:inherit}.ints button.on{color:#fff;border-color:transparent}
.acc2{display:flex;gap:4px;justify-content:flex-end}.acc2 button{width:26px;height:26px;border-radius:8px;border:1px solid var(--bd);background:#fff;color:var(--gr);cursor:pointer}.acc2 button:disabled{opacity:.3}
.ms-pfila2{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding-left:24px;font-size:12px;color:var(--gr)}
.seg2{display:inline-flex;border:1px solid var(--bd);border-radius:9px;overflow:hidden}
.seg2 button{border:0;background:#fff;padding:4px 10px;font-size:11.5px;border-right:1px solid var(--bd);cursor:pointer;font-family:inherit;white-space:nowrap}.seg2 button:last-child{border-right:0}.seg2 button.on{background:var(--g);color:#fff}
.ms-ch{align-self:flex-start;padding:6px 12px;border-radius:99px;border:1px solid var(--bd);background:#fff;font-size:13px;cursor:pointer;font-family:inherit}
.ms-mixrow{display:grid;grid-template-columns:180px auto 1fr;gap:12px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--bd)}
.ms-mixrow small{display:block;font-size:10.5px;color:var(--grl)}.ms-mixrow.apag{opacity:.5}
`

/** Etiquetas del cuerpo de cada zona del plan (músculos de la biblioteca; el pie y el cuello, por articulación). */
export function etiquetasZona(ets: any[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  ZPLAN.forEach(z => {
    out[z.k] = z.rig.length
      ? Object.entries(MUS_RIG).filter(([, g]) => z.rig.includes(g)).map(([n]) => n)
      : ets.filter(e => categoriaDe(ets, e) === 'articulacion' && (z.k === 'cervical' ? /cervical/i : /tobillo|^pie/i).test(e.nombre)).map(e => e.nombre).slice(0, 6)
  })
  return out
}

export function VeloCaja({ titulo, sub, onCerrar, children }: { titulo: string, sub?: string, onCerrar: () => void, children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onCerrar])
  return (
    <div className="mc-velo">
      <div className="vh"><b>{titulo}</b>{sub && <span>{sub}</span>}<span style={{ flex: 1 }} /><button className="cb-mini" onClick={onCerrar}>✕</button></div>
      <div className="vc">{children}</div>
      <div className="pie"><button className="btn btn-p" onClick={onCerrar}>Listo</button></div>
    </div>
  )
}

export function VeloZonas({ mesa, etZona, cambia }: { mesa: Mesa, etZona: Record<string, string[]>, cambia: (fn: (m: Mesa) => void) => void }) {
  const entero = (t: string) => ZPLAN.filter(z => z.t === t).every(z => mesa.z.includes(z.k))
  const conEt = ZPLAN.filter(z => mesa.z.includes(z.k))
  return <div className="mc-zcols">
    <div className="zc"><div className="mc-lbl">Tren</div>
      {TRENES.map(t => <button key={t.k} className={'mc-ztren' + (entero(t.k) ? ' on' : '')} onClick={() => cambia(m => {
        const zs = ZPLAN.filter(z => z.t === t.k).map(z => z.k)
        if (entero(t.k)) { m.z = m.z.filter(k => !zs.includes(k)); m.t = m.t.filter(e => !zs.some(k => etZona[k]?.includes(e))) } else m.z = Array.from(new Set([...m.z, ...zs]))
      })}><b>{t.n}</b><span>{t.d}</span></button>)}</div>
    <div className="zc"><div className="mc-lbl">Zona</div>
      {TRENES.map(t => <div key={t.k} style={{ marginBottom: 10 }}><div style={{ fontSize: 11, color: 'var(--grl)', marginBottom: 6 }}>{t.n}</div>
        {ZPLAN.filter(z => z.t === t.k).map(z => <button key={z.k} className={'mc-zsub' + (mesa.z.includes(z.k) ? ' on' : '')} onClick={() => cambia(m => {
          if (m.z.includes(z.k)) { m.z = m.z.filter(k => k !== z.k); m.t = m.t.filter(e => !etZona[z.k]?.includes(e)) } else m.z = [...m.z, z.k]
        })}>{z.n}</button>)}</div>)}</div>
    <div className="zc"><div className="mc-lbl">Etiquetas del cuerpo</div>
      {conEt.length ? conEt.map(z => <div key={z.k} style={{ marginBottom: 10 }}><div style={{ fontSize: 11, color: 'var(--grl)', marginBottom: 6 }}>{z.n}</div>
        {(etZona[z.k] || []).map(e => <button key={e} className={'mc-ch' + (mesa.t.includes(e) ? ' on' : '')} onClick={() => cambia(m => { m.t = m.t.includes(e) ? m.t.filter(x => x !== e) : [...m.t, e] })}>{e}</button>)}</div>)
        : <div className="mc-nota">Elige una zona para ver sus etiquetas.</div>}</div>
  </div>
}

export function Paso({ v, min, max, on }: { v: number, min: number, max: number, on: (n: number) => void }) {
  return <span className="mc-paso"><button disabled={v <= min} onClick={() => on(v - 1)}>−</button><b>{v}</b><button disabled={v >= max} onClick={() => on(v + 1)}>+</button></span>
}
