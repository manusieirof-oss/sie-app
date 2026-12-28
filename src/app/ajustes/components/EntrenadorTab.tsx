'use client'
import { CLAVE_APP_ESTIMULOS } from './EstimulosApp'
import { tablaDe } from '@/lib/dosisCap'
import RetosApp from './RetosApp'
import { Fragment, useState } from 'react'
import { Ic } from '@/lib/icons'
import { ESTILO_DEFECTO } from '@/lib/estiloEntreno'
import {
  CLAVE_AJUSTE, CONFIG_DEFECTO, FAMILIAS, leerConfigTrabajo, segundosSerie, segundosPorRep, textoSegundos,
  type ConfigTrabajo, type Intensidad, type FamiliaIntensidad, DESC_INTENSIDAD, CUENTAS, cuentaDe, type Cuenta, DESC_EJECUCION, DESC_LADO, type Ejecucion, ORDEN_DEFECTO, PESADAS,
} from '@/lib/trabajo'
import MetodosCard from './MetodosCard'
import MedidasTab from './MedidasTab'
import { COLOR_LADO } from '@/lib/mapaTrabajo'
import { MODOS_PARTE } from '@/lib/sesiones'

// ---------------------------------------------------------------------------
// AJUSTES DEL ENTRENADOR: con qué se mide el trabajo (ver lib/trabajo).
//   - Intensidades: para qué es el trabajo y con qué reps/tiempo suele hacerse.
//   - Ejecuciones: cómo se hace; cada una con sus segundos por repetición, o por tiempo.
//   - Tiempo: valores por defecto para lo que no se apunta.
// De aquí sale la unidad común del mapa de calor (segundos de trabajo efectivo).
// Se guarda con el botón general de Ajustes, como el resto.
// ---------------------------------------------------------------------------

const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')))
const nuevoId = () => Math.random().toString(36).slice(2, 9)

/** Los bloques de Intensidades: el «tipo» ya no se elige, va por el bloque. */
const GRUPOS_INT: { t: string, ayuda: string, fams: FamiliaIntensidad[] }[] = [
  { t: 'Fuerza', ayuda: 'Por repeticiones: de la fuerza máxima a la resistencia.', fams: ['fuerza'] },
  { t: 'Potencia', ayuda: 'Se distinguen por el tipo de ejercicio, no por las repeticiones: con carga a máxima velocidad (potencia), sprints sin carga (velocidad) o saltos y rebotes (pliometría).', fams: ['potencia'] },
  { t: 'Aeróbico', ayuda: 'Cardio: cinta, bici, comba, burpees… Va por tiempo y no cuenta como fuerza.', fams: ['cardio'] },
  { t: 'Movilidad y estiramiento', ayuda: 'Rango de movimiento.', fams: ['movilidad', 'estiramiento'] },
  { t: 'Equilibrio y control motor', ayuda: 'Estabilidad, propiocepción y activación.', fams: ['equilibrio', 'control'] },
  { t: 'Respiración y liberación', ayuda: 'Calma, respiración y masaje.', fams: ['respiracion', 'liberacion'] },
]
const CAPS_IDS = ['fmax', 'fuerza', 'hiper', 'fres', 'res', 'expl']

type Sub = 'metodos' | 'intensidades' | 'ejecuciones' | 'tiempo' | 'orden' | 'sala' | 'retos'
const SUBS: [Sub, string, string][] = [
  ['metodos', 'reloj', 'Métodos'], ['intensidades', 'fuerza', 'Intensidades'],
  ['ejecuciones', 'regla', 'Ejecución y lado'], ['tiempo', 'reloj', 'Tiempo de trabajo'], ['orden', 'lista', 'Orden y montaje'],
  ['sala', 'taller', 'Sala'], ['retos', 'trofeo', 'Retos'],
]
/** A qué afecta cada pestaña. */
const ALCANCE: Record<Sub, { donde: ('programa' | 'app' | 'sala')[], txt: string }> = {
  metodos: { donde: ['programa', 'app'], txt: 'Los valores, en el editor y el taller; la descripción la ve el cliente en la app.' },
  intensidades: { donde: ['programa', 'app'], txt: 'Repeticiones, tiempo y descanso: el editor, el mapa de calor y la app. La recámara, solo la app.' },
  ejecuciones: { donde: ['programa'], txt: 'Cómo se hace cada repetición y con qué lado: el tiempo de trabajo y el mapa de calor.' },
  tiempo: { donde: ['programa'], txt: 'Lo que se supone cuando no está apuntado.' },
  orden: { donde: ['programa'], txt: 'Cómo se montan solas las sesiones (mapa de calor y sesiones automáticas).' },
  sala: { donde: ['sala'], txt: 'Las gomas y el esfuerzo que se pregunta en el taller.' },
  retos: { donde: ['app'], txt: 'Los retos de la app de clientes (ahora ocultos, «Próximamente»).' },
}
const ETQ: Record<string, [string, string]> = { programa: ['Todo el programa', '#5A969E'], app: ['App de clientes', '#B0708C'], sala: ['Sala / taller', '#C9A84C'] }
function Alcance({ k }: { k: Sub }) {
  const a = ALCANCE[k]
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gr)', marginBottom: 12 }}>
      <span>Afecta a:</span>
      {a.donde.map(d => <span key={d} style={{ fontSize: 11, fontWeight: 600, padding: '2px 9px', borderRadius: 99, background: ETQ[d][1] + '22', color: ETQ[d][1] }}>{ETQ[d][0]}</span>)}
      <span>{a.txt}</span>
    </div>
  )
}

export default function EntrenadorTab({ ajustes, set }: { ajustes: Record<string, string>, set: (k: string, v: string) => void }) {
  const [sub, setSub] = useState<Sub>('metodos')
  const [descAbierta, setDescAbierta] = useState<string | null>(null)
  // LA RECÁMARA va con cada intensidad de fuerza (antes en su pestaña: Manu, 24 dic).
  let rawRir: any = {}; try { rawRir = JSON.parse(ajustes[CLAVE_APP_ESTIMULOS] || '{}') } catch { rawRir = {} }
  const tRir = tablaDe(rawRir?.rir ? rawRir : { rir: rawRir }, leerConfigTrabajo(ajustes))
  const ponRir = (k: string, c: 'rirMin' | 'rirMax', v: string) => {
    const n = Math.max(0, Number(v.replace(',', '.')) || 0)
    const r = Object.fromEntries(Object.keys(tRir).map(x => [x, { rirMin: tRir[x].rirMin, rirMax: tRir[x].rirMax }]))
    set(CLAVE_APP_ESTIMULOS, JSON.stringify({ ...r, [k]: { ...r[k], [c]: n } }))
  }
  const cfg = leerConfigTrabajo(ajustes)
  const poner = (c: ConfigTrabajo) => set(CLAVE_AJUSTE, JSON.stringify(c))
  const updInt = (i: number, p: Partial<Intensidad>) => poner({ ...cfg, intensidades: cfg.intensidades.map((x, j) => j === i ? { ...x, ...p } : x) })
  const updEje = (id: string, p: Partial<Ejecucion>) => poner({ ...cfg, ejecuciones: cfg.ejecuciones.map(x => x.id === id ? { ...x, ...p } : x) })

  const inp: React.CSSProperties = { fontSize: 12.5, padding: '5px 7px' }
  const corto: React.CSSProperties = { ...inp, width: 58, textAlign: 'center' }
  const etq: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)', display: 'block', marginBottom: 2 }

  return (
    <div>
      {/* PESTAÑAS DEL ENTRENADOR (Manu, 24 dic): todo junto quedaba apretujado. Cada una dice
          a qué afecta: a todo el programa, a la app de clientes o a la sala. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        {SUBS.map(([k, ic, t]) => (
          <button key={k} type="button" className={`chip-sel ${sub === k ? 'on' : ''}`} onClick={() => setSub(k)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Ic name={ic} size={12}/> {t}</button>
        ))}
      </div>
      <Alcance k={sub}/>
      <div style={{ display: 'grid', gap: 14 }}>
      {sub === 'metodos' && <MetodosCard ajustes={ajustes} set={set}/>}
      {sub === 'intensidades' && <a href="/entrenamiento/revisar-medida" className="card" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none', color: 'var(--n)', fontSize: 13 }}>
        <Ic name="lista" size={14}/> <span style={{ flex: 1 }}><b>Revisar cómo se mide cada ejercicio</b> · los que se apuntan al revés de como están marcados</span> ›</a>}
      {sub === 'intensidades' && <>
      <div className="card">
        <div className="card-title" style={{ justifyContent: 'space-between' }}>
          <span className="ct-l"><Ic name="fuerza"/> Intensidades</span>
          <button className="btn btn-t btn-sm" onClick={() => { if (confirm('¿Volver a las intensidades de partida?')) poner({ ...cfg, intensidades: CONFIG_DEFECTO.intensidades }) }}>Restaurar</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
          Para qué es el trabajo, agrupado por tipo. Repeticiones y tiempo son lo habitual de cada una: sirven para proponer la dosis y para
          reconocer la intensidad de lo que ya está hecho. <b>Recámara</b>: cuántas repeticiones deben quedar al acabar la serie (la app le dice al
          cliente que suba o baje peso). <b>Cuenta como</b>: en qué contador suma en el mapa de calor: carga muscular (series), trabajo de rango (movilidad y
          estiramientos), aeróbico (cardio), respiración o masaje (estos dos se ven aparte, cuánto y en qué zona, pero no suman al trabajo).
        </div>
        {GRUPOS_INT.map(gr => {
          const filas = cfg.intensidades.map((x, i) => ({ x, i })).filter(({ x }) => gr.fams.includes(x.familia))
          // COLUMNAS FIJAS (Manu, 24 dic): todas las filas alineadas; la cabecera una vez por bloque.
          const cols = '6px minmax(170px,240px) 150px 150px 96px 140px 140px 44px 30px'
          const cab: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)', lineHeight: 1.2 }
          return (
            <div key={gr.t} style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                <b style={{ fontSize: 14 }}>{gr.t}</b><span style={{ fontSize: 11.5, color: 'var(--gr)' }}>{gr.ayuda}</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '4px 10px', alignItems: 'center', minWidth: 900 }}>
                <span/><span style={cab}>Intensidad</span><span style={cab}>Repeticiones por serie</span><span style={cab}>Tiempo por serie (s)</span>
                <span style={cab}>Descanso entre series (s)</span><span style={cab}>Recámara (reps que deben quedar)</span><span style={cab}>Cuenta como</span><span style={cab}>Color</span><span/>
                {filas.map(({ x, i }) => {
                  const rec = CAPS_IDS.includes(x.id)
                  const usaR = x.mide?.reps ?? (x.repsMin != null || x.repsMax != null)
                  const usaS = x.mide?.seg ?? (x.segMin != null || x.segMax != null)
                  const gris = (on: boolean): React.CSSProperties => on ? corto : { ...corto, background: '#EEEDE8', color: 'var(--grl)', borderColor: 'transparent' }
                  const par = (on: boolean, a: any, b: any, pa: (v: string) => void, pb: (v: string) => void, inf = false, toggle?: () => void) => (
                    <span style={{ display: 'flex', gap: 3, alignItems: 'center' }} title={on ? undefined : 'No lo lleva. Toca para añadirlo.'} onClick={!on ? toggle : undefined}>
                      <input className="input" style={gris(on)} readOnly={!on} value={on ? a ?? '' : ''} placeholder="–" onChange={e => pa(e.target.value)}/>
                      <span style={{ fontSize: 11, color: 'var(--grl)' }}>a</span>
                      <input className="input" style={gris(on)} readOnly={!on} value={on ? b ?? '' : ''} placeholder={on && inf ? '∞' : '–'} onChange={e => pb(e.target.value)}/>
                    </span>)
                  const desc = x.desc ?? DESC_INTENSIDAD[x.id] ?? ''
                  return (<Fragment key={x.id}>
                    <span style={{ alignSelf: 'stretch', background: x.color, borderRadius: 3 }}/>
                    <div style={{ minWidth: 0, padding: '6px 0' }}>
                      <input className="input" style={{ fontSize: 14, fontWeight: 600, padding: '4px 6px', border: '1px solid transparent', background: 'transparent', width: '100%' }}
                        value={x.nombre} onChange={e => updInt(i, { nombre: e.target.value })} title="Toca para cambiar el nombre"/>
                      <button type="button" onClick={() => setDescAbierta(d => d === x.id ? null : x.id)}
                        style={{ display: 'block', textAlign: 'left', border: 0, background: 'none', padding: '0 6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: 11.5, color: desc ? 'var(--gr)' : 'var(--gd)', lineHeight: 1.35 }}>
                        {descAbierta === x.id ? '▴ cerrar' : desc ? (desc.length > 70 ? desc.slice(0, 70) + '… ▾' : desc + ' ▾') : '+ Añadir descripción'}</button>
                    </div>
                    {par(usaR, x.repsMin, x.repsMax, v => updInt(i, { repsMin: num(v) }), v => updInt(i, { repsMax: num(v) }), x.repsMin != null, () => updInt(i, { mide: { ...(x.mide || {}), reps: true, seg: usaS } }))}
                    {par(usaS, x.segMin, x.segMax, v => updInt(i, { segMin: num(v) }), v => updInt(i, { segMax: num(v) }), false, () => updInt(i, { mide: { ...(x.mide || {}), seg: true, reps: usaR } }))}
                    <input className="input" style={corto} value={x.descanso ?? ''} placeholder="–" onChange={e => updInt(i, { descanso: num(e.target.value) })}/>
                    {rec ? <span style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                        <input className="input" style={corto} value={tRir[x.id]?.rirMin ?? ''} onChange={e => ponRir(x.id, 'rirMin', e.target.value)}/>
                        <span style={{ fontSize: 11, color: 'var(--grl)' }}>a</span>
                        <input className="input" style={corto} value={tRir[x.id]?.rirMax ?? ''} onChange={e => ponRir(x.id, 'rirMax', e.target.value)}/>
                      </span>
                      : <span style={{ display: 'flex', gap: 3 }} title="La app solo pregunta la recámara en fuerza, hipertrofia, resistencia y potencia"><input className="input" style={gris(false)} disabled placeholder="–"/><span style={{ fontSize: 11, color: 'var(--grl)' }}>a</span><input className="input" style={gris(false)} disabled placeholder="–"/></span>}
                    <select className="input" style={{ fontSize: 12, padding: '4px 5px', color: CUENTAS.find(c => c.id === cuentaDe(x))?.color, fontWeight: 600 }}
                      value={cuentaDe(x)} title={CUENTAS.find(c => c.id === cuentaDe(x))?.ayuda}
                      onChange={e => updInt(i, { cuenta: e.target.value as Cuenta, carga: e.target.value !== 'ninguno' })}>
                      {CUENTAS.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                    <input type="color" value={x.color} onChange={e => updInt(i, { color: e.target.value })} style={{ width: 34, height: 28, border: 'none', background: 'none', padding: 0 }}/>
                    <button className="btn btn-t btn-sm" title="Quitar" style={{ padding: '4px 7px' }}
                      onClick={() => { if (confirm(`¿Quitar «${x.nombre}»?`)) poner({ ...cfg, intensidades: cfg.intensidades.filter((_, j) => j !== i) }) }}><Ic name="cerrar" size={11}/></button>
                    {descAbierta === x.id && <div style={{ gridColumn: '2 / -1', display: 'grid', gap: 6, padding: '4px 0 10px' }}>
                      <textarea className="input" rows={3} style={{ fontSize: 12.5, lineHeight: 1.45 }} value={desc} onChange={e => updInt(i, { desc: e.target.value })} placeholder="Qué es, cómo se reconoce, ejemplos…"/>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
                        <span style={{ color: 'var(--gr)' }}>Lleva:</span>
                        <button type="button" className={`chip-sel ${usaR ? 'on' : ''}`} onClick={() => updInt(i, { mide: { reps: !usaR, seg: usaS }, ...(usaR ? { repsMin: null, repsMax: null } : {}) })}>Repeticiones</button>
                        <button type="button" className={`chip-sel ${usaS ? 'on' : ''}`} onClick={() => updInt(i, { mide: { reps: usaR, seg: !usaS }, ...(usaS ? { segMin: null, segMax: null } : {}) })}>Tiempo</button>
                        {DESC_INTENSIDAD[x.id] && <button type="button" className="btn btn-t btn-sm" style={{ marginLeft: 'auto' }} onClick={() => updInt(i, { desc: undefined })}>Texto de partida</button>}
                      </div>
                    </div>}
                  </Fragment>)
                })}
              </div>
              </div>
              <button className="btn btn-t btn-sm" style={{ marginTop: 6 }}
                onClick={() => { const id = nuevoId(); poner({ ...cfg, intensidades: [...cfg.intensidades, { id, nombre: 'Nueva', familia: gr.fams[0], carga: !['respiracion', 'liberacion'].includes(gr.fams[0]), color: '#888888', mide: { reps: gr.fams[0] === 'fuerza' || gr.fams[0] === 'potencia', seg: !(gr.fams[0] === 'fuerza') } }] }); setDescAbierta(id) }}>+ Añadir en {gr.t.toLowerCase()}</button>
            </div>
          )
        })}
      </div>
      </>}
      {sub === 'ejecuciones' && <>
      <div className="card">
        <div className="card-title" style={{ justifyContent: 'space-between' }}>
          <span className="ct-l"><Ic name="regla"/> Ejecuciones</span>
          <button className="btn btn-t btn-sm" onClick={() => { if (confirm('¿Volver a las ejecuciones de partida?')) poner({ ...cfg, ejecuciones: CONFIG_DEFECTO.ejecuciones }) }}>Restaurar</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
          Cómo se hace cada repetición y con qué lado. Las ejecuciones se combinan: concéntrico + excéntrico dura la suma de las dos.
          Las que van <b>por tiempo</b> cuentan los segundos de la serie en vez de las repeticiones.
        </div>
        {(['fuerza', 'estiramiento'] as const).map(g => {
          const cols = 'minmax(170px,240px) 210px 120px minmax(200px,1fr) 30px'
          const cab: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)' }
          return (
            <div key={g} style={{ marginBottom: 16 }}>
              <b style={{ fontSize: 14, display: 'block', marginBottom: 4 }}>{g === 'fuerza' ? 'Fuerza y control' : 'Estiramientos'}</b>
              <div style={{ overflowX: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '6px 10px', alignItems: 'center', minWidth: 760 }}>
                <span style={cab}>Ejecución</span><span style={cab}>Cómo se mide</span><span style={cab}>Segundos por repetición</span><span style={cab}>Qué es</span><span/>
                {cfg.ejecuciones.filter(x => x.grupo === g).map(x => (<Fragment key={x.id}>
                  <input className="input" style={{ fontSize: 14, fontWeight: 600, padding: '4px 6px', border: '1px solid transparent', background: 'transparent' }} value={x.nombre} onChange={e => updEje(x.id, { nombre: e.target.value })}/>
                  <span style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className={`chip-sel ${x.segRep != null ? 'on' : ''}`} onClick={() => updEje(x.id, { segRep: x.segRep ?? 2 })}>Por repetición</button>
                    <button type="button" className={`chip-sel ${x.segRep == null ? 'on' : ''}`} onClick={() => updEje(x.id, { segRep: null })}>Por tiempo</button>
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input className="input" readOnly={x.segRep == null} style={x.segRep == null ? { ...corto, width: 56, background: '#EEEDE8', borderColor: 'transparent' } : { ...corto, width: 56 }}
                      value={x.segRep ?? ''} placeholder="–" onChange={e => updEje(x.id, { segRep: num(e.target.value) ?? 0 })}/>
                    <span style={{ fontSize: 11, color: 'var(--grl)' }}>s</span>
                  </span>
                  <input className="input" style={{ fontSize: 12.5, padding: '5px 7px', color: 'var(--gr)' }} value={x.desc ?? DESC_EJECUCION[x.id] ?? ''} placeholder="Qué es…" onChange={e => updEje(x.id, { desc: e.target.value })}/>
                  <button className="btn btn-t btn-sm" title="Quitar" style={{ padding: '3px 7px' }}
                    onClick={() => { if (confirm(`¿Quitar «${x.nombre}»?`)) poner({ ...cfg, ejecuciones: cfg.ejecuciones.filter(y => y.id !== x.id) }) }}><Ic name="cerrar" size={11}/></button>
                </Fragment>))}
              </div>
              </div>
              <button className="btn btn-t btn-sm" style={{ marginTop: 6 }}
                onClick={() => poner({ ...cfg, ejecuciones: [...cfg.ejecuciones, { id: nuevoId(), nombre: 'Nueva', grupo: g, segRep: 2 }] })}>+ Añadir en {g === 'fuerza' ? 'fuerza y control' : 'estiramientos'}</button>
            </div>
          )
        })}

        {/* EL LADO (Manu, 24 dic): bilateral, unilateral o alterno, con qué es cada uno y cómo cuenta. */}
        <div style={{ marginBottom: 6 }}>
          <b style={{ fontSize: 14, display: 'block', marginBottom: 4 }}>Lado</b>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 8 }}>
            {(['Bilateral', 'Unilateral', 'Alterno'] as const).map(l => (
              <div key={l} style={{ background: '#fff', border: '1px solid var(--bd)', borderRadius: 12, padding: '10px 12px', borderTop: `4px solid ${COLOR_LADO[l]}` }}>
                <b style={{ fontSize: 13.5 }}>{l}</b>
                <textarea className="input" rows={2} style={{ fontSize: 12.5, lineHeight: 1.4, marginTop: 4, width: '100%' }}
                  value={cfg.ladosDesc?.[l] ?? DESC_LADO[l]} onChange={e => poner({ ...cfg, ladosDesc: { ...(cfg.ladosDesc || {}), [l]: e.target.value } })}/>
                {l === 'Unilateral' && <label style={{ display: 'flex', gap: 6, alignItems: 'flex-start', fontSize: 12, marginTop: 6 }}>
                  <input type="checkbox" checked={!!cfg.unilateralDoble} onChange={e => poner({ ...cfg, unilateralDoble: e.target.checked })}/>
                  <span>Contar el trabajo doble (las series se hacen con cada lado) en el mapa de calor y el tiempo de trabajo.</span></label>}
              </div>
            ))}
          </div>
        </div>
      </div>
      </>}
      {sub === 'tiempo' && <>
      <div className="card">
        <div className="card-title"><span className="ct-l"><Ic name="reloj"/> Tiempo de trabajo</span></div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 10 }}>
          Lo que se usa cuando no está apuntado. Lo calculado con estos valores sale marcado como estimado.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', marginBottom: 12 }}>
          <label style={{ fontSize: 13 }}>"Aguanta lo que puedas" ={' '}
            <input className="input" style={{ ...corto, display: 'inline-block' }} value={cfg.aguantaSeg} onChange={e => poner({ ...cfg, aguantaSeg: num(e.target.value) ?? 0 })}/> s</label>
          <label style={{ fontSize: 13 }}>Repetición sin ejecución elegida ={' '}
            <input className="input" style={{ ...corto, display: 'inline-block' }} value={cfg.segRepDefecto} onChange={e => poner({ ...cfg, segRepDefecto: num(e.target.value) ?? 0 })}/> s</label>
          <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={cfg.contarDescanso} onChange={e => poner({ ...cfg, contarDescanso: e.target.checked })}/> Contar también el descanso</label>
        </div>
        <Ejemplo cfg={cfg}/>
      </div>
      </>}
      {sub === 'orden' && <>
      {/* EL ORDEN DE UNA SESIÓN MONTADA SOLA (mapa de calor): qué va al principio, en el
          centro y al final. Ver lib/trabajo (OrdenSesion) y lib/montarCalor. */}
      <div className="card">
        <div className="card-title"><span className="ct-l"><Ic name="lista"/> Orden de los ejercicios en la sesión</span></div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 10 }}>
          Al montar sesiones solas. La primera parte es el inicio, la última la vuelta a la calma y las de en medio el centro.
          Al inicio y al final nunca entra un ejercicio de {cfg.intensidades.filter(x => PESADAS.includes(x.id)).map(x => x.nombre.toLowerCase()).join(', ')}.
        </div>
        {(() => {
          const ord = cfg.orden || ORDEN_DEFECTO
          const fila = (k: 'inicio' | 'centro' | 'final', t: string) => (
            <div key={k} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 10, alignItems: 'start', marginBottom: 10 }}>
              <b style={{ fontSize: 13, paddingTop: 4 }}>{t}</b>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {cfg.intensidades.filter(x => k === 'centro' || !PESADAS.includes(x.id)).map(x => { const on = ord[k].includes(x.id)
                  return <button key={x.id} type="button" className={`chip-sel ${on ? 'on' : ''}`}
                    onClick={() => poner({ ...cfg, orden: { ...ord, [k]: on ? ord[k].filter(y => y !== x.id) : [...ord[k], x.id] } })}>{x.nombre}</button> })}
              </div>
            </div>)
          return <>
            {fila('inicio', 'Al principio')}
            {fila('centro', 'En el centro')}
            {fila('final', 'Al final')}
            <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={ord.estirarFinal} onChange={e => poner({ ...cfg, orden: { ...ord, estirarFinal: e.target.checked } })}/>
              La última parte lleva siempre un estiramiento de lo trabajado en la sesión</label>
            <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={ord.activarInicio !== false} onChange={e => poner({ ...cfg, orden: { ...ord, activarInicio: e.target.checked } })}/>
              El calentamiento activa las zonas que se trabajan en la parte principal</label>
          </>
        })()}
      </div>
      {/* CÓMO MONTA EL CENTRO: lo estándar. Cada paciente puede tener lo suyo en su ficha
          (Cómo le gusta entrenar). Ver lib/estiloEntreno. */}
      <div className="card">
        <div className="card-title"><span className="ct-l"><Ic name="lista"/> Cómo monta el centro las sesiones</span></div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 10 }}>Lo estándar al crear sesiones automáticas. Si un paciente tiene activado «Cómo le gusta entrenar» en su ficha, manda lo suyo.</div>
        {(() => {
          const es = { ...ESTILO_DEFECTO, ...(cfg.estilo || {}) }
          const pon = (k: string, v: any) => poner({ ...cfg, estilo: { ...es, [k]: v } })
          const seg = (k: string, t: string, ops: [any, string][]) => (
            <div key={k} style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 10, alignItems: 'center', marginBottom: 8 }}>
              <b style={{ fontSize: 13 }}>{t}</b>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>{ops.map(([v, n]) =>
                <button key={String(v)} type="button" className={`chip-sel ${(es as any)[k] === v ? 'on' : ''}`} onClick={() => pon(k, v)}>{n}</button>)}</div>
            </div>)
          return <>
            {seg('variedad', 'Variedad', [['poca', 'Poca'], ['media', 'Media'], ['mucha', 'Mucha']])}
            {seg('ritmo', 'Ritmo de la parte principal', [['mezcla', 'Mezclado'], ['bloques', 'Por bloques']])}
            {seg('pareja', 'Descanso activo', [[true, 'Sí'], [false, 'No']])}
            {seg('movInicio', 'Movilidad en el calentamiento', [[true, 'Sí'], [false, 'No']])}
            {seg('org', 'Organización de la parte principal', [['ejercicio', 'Ejercicio a ejercicio'], ['superserie', 'Superserie'], ['circuito', 'Circuito']])}
          </>
        })()}
      </div>
      </>}
      {sub === 'sala' && <MedidasTab ajustes={ajustes} set={set}/>}
      {sub === 'retos' && <RetosApp/>}
      </div>
    </div>
  )
}

/** Calculadora de prueba: para ver qué saldría con los valores de arriba. */
function Ejemplo({ cfg }: { cfg: ConfigTrabajo }) {
  const [series, setSeries] = useState('3')
  const [reps, setReps] = useState('10')
  const [seg, setSeg] = useState('')
  const [ejs, setEjs] = useState<string[]>(['conc', 'exc'])
  const s = segundosSerie(cfg, { reps, segundos: seg, ejecuciones: ejs, aguanta: !reps && !seg })
  const n = Number(series) || 0
  const corto: React.CSSProperties = { fontSize: 12.5, padding: '5px 7px', width: 52, textAlign: 'center', display: 'inline-block' }
  return (
    <div style={{ background: 'var(--bl)', border: '1px solid var(--bd)', borderRadius: 'var(--rl)', padding: '10px 12px' }}>
      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Prueba</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 13, marginBottom: 8 }}>
        <input className="input" style={corto} value={series} onChange={e => setSeries(e.target.value)}/> series de
        <input className="input" style={corto} value={reps} placeholder="–" onChange={e => setReps(e.target.value)}/> reps o
        <input className="input" style={corto} value={seg} placeholder="–" onChange={e => setSeg(e.target.value)}/> s
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
        {cfg.ejecuciones.map(e => (
          <span key={e.id} className={`chip-sel ${ejs.includes(e.id) ? 'on' : ''}`} style={{ fontSize: 11.5 }}
            onClick={() => setEjs(ejs.includes(e.id) ? ejs.filter(x => x !== e.id) : [...ejs, e.id])}>{e.nombre}</span>
        ))}
      </div>
      <div style={{ fontSize: 13 }}>
        {Number(seg) > 0 ? `${n} × ${seg} s` : reps ? `${n} × ${reps} reps × ${segundosPorRep(cfg, ejs)} s` : `${n} × ${cfg.aguantaSeg} s (aguanta lo que puedas)`}
        {' = '}<b>{textoSegundos(n * s.seg)}</b> de trabajo{s.estimado ? ' · estimado' : ''}
      </div>
    </div>
  )
}
