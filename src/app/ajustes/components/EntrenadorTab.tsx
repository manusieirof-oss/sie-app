'use client'
import { CLAVE_APP_ESTIMULOS } from './EstimulosApp'
import { tablaDe } from '@/lib/dosisCap'
import { Fragment, useState } from 'react'
import { Ic } from '@/lib/icons'
import { ESTILO_DEFECTO } from '@/lib/estiloEntreno'
import {
  CLAVE_AJUSTE, CONFIG_DEFECTO, FAMILIAS, leerConfigTrabajo, segundosSerie, segundosPorRep, textoSegundos,
  type ConfigTrabajo, type Intensidad, type FamiliaIntensidad, DESC_INTENSIDAD, CUENTAS, cuentaDe, type Cuenta, DESC_EJECUCION, DESC_LADO, type Ejecucion, ORDEN_DEFECTO, PESADAS, GRUPOS_DEFECTO, type GrupoIntensidad,
} from '@/lib/trabajo'
import MetodosCard from './MetodosCard'
import { CabezaGrupo, Tabla, NombreDesc, DescAbierta, SiNo } from './Piezas'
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

const CAPS_IDS = ['fmax', 'fuerza', 'hiper', 'fres', 'res', 'expl']

type Sub = 'metodos' | 'intensidades' | 'ejecuciones' | 'tiempo' | 'orden' | 'sala' | 'retos'
const SUBS: [Sub, string, string][] = [
  ['metodos', 'reloj', 'Métodos'], ['intensidades', 'fuerza', 'Intensidades'],
  ['ejecuciones', 'regla', 'Ejecución y lado'], ['tiempo', 'reloj', 'Tiempo de trabajo'], ['orden', 'lista', 'Orden y montaje'],
  ['sala', 'taller', 'Sala'],
]  // Los retos de la app se pasaron al torno (Manu, 28 dic): /torno/retos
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
  const grupos: GrupoIntensidad[] = cfg.grupos?.length ? cfg.grupos : GRUPOS_DEFECTO
  const ponGrupo = (gi: number, p: Partial<GrupoIntensidad>) => poner({ ...cfg, grupos: grupos.map((g, j) => j === gi ? { ...g, ...p } : g) })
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
        {grupos.map((gr, gi) => {
          const filas = cfg.intensidades.map((x, i) => ({ x, i })).filter(({ x }) => gr.fams.includes(x.familia))
          // COLUMNAS FIJAS (Manu, 24 dic): todas las filas alineadas; la cabecera una vez por bloque.
          const cols = '6px minmax(170px,240px) 150px 150px 96px 140px 140px 44px 30px'
          const cab: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)', lineHeight: 1.2 }
          return (
            <div key={gr.t} style={{ marginBottom: 16 }}>
              <CabezaGrupo t={gr.t} ayuda={gr.ayuda || ''} onT={t => ponGrupo(gi, { t })} onAyuda={ayuda => ponGrupo(gi, { ayuda })}
                onQuitar={filas.length ? undefined : () => { if (confirm(`¿Quitar el grupo «${gr.t}»?`)) poner({ ...cfg, grupos: grupos.filter((_, j) => j !== gi) }) }}/>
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
                onClick={() => { const id = nuevoId(); poner({ ...cfg, intensidades: [...cfg.intensidades, { id, nombre: 'Nueva', familia: gr.fams[0] as FamiliaIntensidad, carga: !['respiracion', 'liberacion'].includes(gr.fams[0]), color: '#888888', mide: { reps: gr.fams[0] === 'fuerza' || gr.fams[0] === 'potencia', seg: !(gr.fams[0] === 'fuerza') } }] }); setDescAbierta(id) }}>+ Añadir en {gr.t.toLowerCase()}</button>
            </div>
          )
        })}
        <button className="btn btn-s btn-sm" onClick={() => { const id = 'g' + nuevoId(); poner({ ...cfg, grupos: [...grupos, { id, t: 'Grupo nuevo', ayuda: '', fams: [id] }] }) }}>+ Nuevo grupo</button>
      </div>
      </>}
      {sub === 'ejecuciones' && <>
      {/* MISMA VISTA QUE INTENSIDADES (Manu, 28 dic): raya de color, nombre con su
          descripción debajo (se abre al tocarla), columnas fijas y cabecera por bloque. */}
      <div className="card">
        <div className="card-title" style={{ justifyContent: 'space-between' }}>
          <span className="ct-l"><Ic name="regla"/> Ejecución y lado</span>
          <button className="btn btn-t btn-sm" onClick={() => { if (confirm('¿Volver a las ejecuciones de partida?')) poner({ ...cfg, ejecuciones: CONFIG_DEFECTO.ejecuciones }) }}>Restaurar</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
          Cómo se hace cada repetición y con qué lado. Las ejecuciones se combinan: concéntrico + excéntrico dura la suma de las dos.
          Las que van <b>por tiempo</b> cuentan los segundos de la serie en vez de las repeticiones.
        </div>
        {(['fuerza', 'estiramiento'] as const).map(g => (
          <div key={g} style={{ marginBottom: 16 }}>
            <CabezaGrupo t={g === 'fuerza' ? 'Fuerza y control' : 'Estiramientos'} ayuda={g === 'fuerza' ? 'Cómo se mueve la carga en cada repetición.' : 'Cómo se mantiene o se mueve el estiramiento.'}/>
            <Tabla cols={COLS_EJE} cabeceras={['Ejecución', 'Cómo se mide', 'Segundos por repetición (entera)', 'Color']} ancho={620}>
              {cfg.ejecuciones.filter(x => x.grupo === g).map(x => (<Fragment key={x.id}>
                <span style={{ alignSelf: 'stretch', background: x.color || COLOR_EJE[g], borderRadius: 3 }}/>
                <NombreDesc nombre={x.nombre} desc={x.desc ?? DESC_EJECUCION[x.id] ?? ''} abierta={descAbierta === 'e' + x.id}
                  onAbrir={() => setDescAbierta(d => d === 'e' + x.id ? null : 'e' + x.id)}
                  onNombre={v => updEje(x.id, { nombre: v })} onDesc={v => updEje(x.id, { desc: v })}
                  onPartida={DESC_EJECUCION[x.id] ? () => updEje(x.id, { desc: undefined }) : undefined}/>
                <span style={{ display: 'flex', gap: 4 }}>
                  <button type="button" className={`chip-sel ${x.segRep != null ? 'on' : ''}`} onClick={() => updEje(x.id, { segRep: x.segRep ?? 2 })}>Por repetición</button>
                  <button type="button" className={`chip-sel ${x.segRep == null ? 'on' : ''}`} onClick={() => updEje(x.id, { segRep: null })}>Por tiempo</button>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input className="input" readOnly={x.segRep == null} style={x.segRep == null ? { ...corto, background: '#EEEDE8', color: 'var(--grl)', borderColor: 'transparent' } : corto}
                    value={x.segRep ?? ''} placeholder="–" onChange={e => updEje(x.id, { segRep: num(e.target.value) ?? 0 })}/>
                  <span style={{ fontSize: 11, color: 'var(--grl)' }}>s</span>
                </span>
                <input type="color" value={x.color || COLOR_EJE[g]} onChange={e => updEje(x.id, { color: e.target.value })} style={{ width: 34, height: 28, border: 'none', background: 'none', padding: 0 }}/>
                <button className="btn btn-t btn-sm" title="Quitar" style={{ padding: '4px 7px' }}
                  onClick={() => { if (confirm(`¿Quitar «${x.nombre}»?`)) poner({ ...cfg, ejecuciones: cfg.ejecuciones.filter(y => y.id !== x.id), quitadas: [...(cfg.quitadas || []), x.id] }) }}><Ic name="cerrar" size={11}/></button>
                {descAbierta === 'e' + x.id && <DescAbierta valor={x.desc ?? DESC_EJECUCION[x.id] ?? ''} onDesc={v => updEje(x.id, { desc: v })}
                  onPartida={DESC_EJECUCION[x.id] ? () => updEje(x.id, { desc: undefined }) : undefined}/>}
              </Fragment>))}
            </Tabla>
            <button className="btn btn-t btn-sm" style={{ marginTop: 6 }}
              onClick={() => { const id = nuevoId(); poner({ ...cfg, ejecuciones: [...cfg.ejecuciones, { id, nombre: 'Nueva', grupo: g, segRep: 2 }] }); setDescAbierta('e' + id) }}>+ Añadir en {g === 'fuerza' ? 'fuerza y control' : 'estiramientos'}</button>
          </div>
        ))}

        {/* EL LADO, con la misma forma: bilateral, unilateral o alterno, y cómo cuenta. */}
        <div style={{ marginBottom: 6 }}>
          <CabezaGrupo t="Lado" ayuda="Con qué lado se hace cada serie."/>
          <Tabla cols={COLS_EJE} cabeceras={['Lado', 'Cómo cuenta', '', '']} ancho={620}>
            {(['Bilateral', 'Unilateral', 'Alterno'] as const).map(l => (<Fragment key={l}>
              <span style={{ alignSelf: 'stretch', background: COLOR_LADO[l], borderRadius: 3 }}/>
              <NombreDesc nombre={l} desc={cfg.ladosDesc?.[l] ?? DESC_LADO[l]} abierta={descAbierta === 'l' + l}
                onAbrir={() => setDescAbierta(d => d === 'l' + l ? null : 'l' + l)}
                onDesc={v => poner({ ...cfg, ladosDesc: { ...(cfg.ladosDesc || {}), [l]: v } })}/>
              <span style={{ fontSize: 12, color: 'var(--gr)', lineHeight: 1.35 }}>{l === 'Unilateral' ? <>Tiempo: <b>doble</b> · cada músculo: una vez</> : <>Tiempo: una vez · cada músculo: una vez</>}</span>
              <span/><span/><span/>
              {descAbierta === 'l' + l && <DescAbierta valor={cfg.ladosDesc?.[l] ?? DESC_LADO[l]} onDesc={v => poner({ ...cfg, ladosDesc: { ...(cfg.ladosDesc || {}), [l]: v } })}
                onPartida={() => { const r = { ...(cfg.ladosDesc || {}) }; delete r[l]; poner({ ...cfg, ladosDesc: r }) }}/>}
            </Fragment>))}
          </Tabla>
        </div>
      </div>
      </>}
      {sub === 'tiempo' && <>
      <div className="card">
        <div className="card-title" style={{ justifyContent: 'space-between' }}>
          <span className="ct-l"><Ic name="reloj"/> Tiempo de trabajo</span>
          <button className="btn btn-t btn-sm" onClick={() => { if (confirm('¿Volver a los valores de partida?')) poner({ ...cfg, aguantaSeg: CONFIG_DEFECTO.aguantaSeg, segRepDefecto: CONFIG_DEFECTO.segRepDefecto, contarDescanso: CONFIG_DEFECTO.contarDescanso }) }}>Restaurar</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
          Lo que se usa cuando no está apuntado. Lo calculado con estos valores sale marcado como <b>estimado</b>.
        </div>
        <div style={{ marginBottom: 16 }}>
          <CabezaGrupo t="Cómo se calcula" ayuda="Para sumar los minutos de trabajo de una sesión, del mapa de calor y de la semana."/>
          <Tabla cols={COLS_TIEMPO} cabeceras={['Qué', 'Valor']} ancho={520}>
            {([
              ['aguanta', '«Aguanta lo que puedas»', 'Ejercicio por tiempo (plancha, isométrico…) sin segundos apuntados en el taller: cada serie cuenta estos segundos, marcado como estimado.', 'seg', cfg.aguantaSeg, (v: number) => poner({ ...cfg, aguantaSeg: v })],
              ['rep', 'Repetición sin ejecución elegida', 'Ejercicio por repeticiones sin ejecución, ni en el taller ni en la biblioteca: cada repetición cuenta estos segundos.', 'seg', cfg.segRepDefecto, (v: number) => poner({ ...cfg, segRepDefecto: v })],
              ['desc', 'Contar también el descanso', 'Sí: el descanso entre series también suma (los minutos se parecen a lo que dura la sesión). No: solo cuenta el tiempo moviéndose.', 'si', cfg.contarDescanso, null],
            ] as const).map(([k, n, d, tipo, val, pon]) => (<Fragment key={k}>
              <span style={{ alignSelf: 'stretch', background: '#8B9DA5', borderRadius: 3 }}/>
              <NombreDesc nombre={n} desc={d}/>
              {tipo === 'seg'
                ? <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input className="input" style={corto} value={String(val)} onChange={e => (pon as any)(num(e.target.value) ?? 0)}/>
                    <span style={{ fontSize: 11, color: 'var(--grl)' }}>s</span></span>
                : <span style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className={`chip-sel ${cfg.contarDescanso ? 'on' : ''}`} onClick={() => poner({ ...cfg, contarDescanso: true })}>Sí</button>
                    <button type="button" className={`chip-sel ${!cfg.contarDescanso ? 'on' : ''}`} onClick={() => poner({ ...cfg, contarDescanso: false })}>No</button>
                  </span>}
            </Fragment>))}
          </Tabla>
        </div>
        <Ejemplo cfg={cfg}/>
      </div>
      </>}
      {sub === 'orden' && <>
      {/* MISMA VISTA QUE LAS DEMÁS (Manu, 28 dic). EL ORDEN DE UNA SESIÓN MONTADA SOLA (mapa de
          calor): qué va al principio, en el centro y al final. Ver lib/trabajo y lib/montarCalor. */}
      <div className="card">
        <div className="card-title"><span className="ct-l"><Ic name="lista"/> Orden y montaje</span></div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
          Cómo se montan solas las sesiones (mapa de calor y sesiones automáticas). Lo que no esté marcado no entra en esa parte.
        </div>
        {(() => {
          const ord = cfg.orden || ORDEN_DEFECTO
          const pesadas = cfg.intensidades.filter(x => PESADAS.includes(x.id)).map(x => x.nombre.toLowerCase()).join(', ')
          const fila = (k: 'inicio' | 'centro' | 'final', t: string, d: string, color: string) => (<Fragment key={k}>
            <span style={{ alignSelf: 'stretch', background: color, borderRadius: 3 }}/>
            <NombreDesc nombre={t} desc={d}/>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, padding: '6px 0' }}>
              {cfg.intensidades.filter(x => k === 'centro' || !PESADAS.includes(x.id)).map(x => { const on = ord[k].includes(x.id)
                return <button key={x.id} type="button" className={`chip-sel ${on ? 'on' : ''}`}
                  onClick={() => poner({ ...cfg, orden: { ...ord, [k]: on ? ord[k].filter(y => y !== x.id) : [...ord[k], x.id] } })}>{x.nombre}</button> })}
            </div>
          </Fragment>)
          return <>
            <div style={{ marginBottom: 16 }}>
              <CabezaGrupo t="Qué entra en cada parte" ayuda={`Al principio y al final nunca entra ${pesadas}.`}/>
              <Tabla cols={COLS_ORDEN} cabeceras={['Parte', 'Intensidades que pueden entrar']} ancho={620}>
                {fila('inicio', 'Al principio', 'La primera parte: el calentamiento.', '#E8A33D')}
                {fila('centro', 'En el centro', 'Las partes de en medio: lo principal.', '#B23A3A')}
                {fila('final', 'Al final', 'La última parte: la vuelta a la calma.', '#4FAE6A')}
                <span style={{ alignSelf: 'stretch', background: '#8B9DA5', borderRadius: 3 }}/>
                <NombreDesc nombre="Estirar al final" desc="La última parte lleva siempre un estiramiento de lo trabajado en la sesión."/>
                <SiNo v={!!ord.estirarFinal} on={v => poner({ ...cfg, orden: { ...ord, estirarFinal: v } })}/>
                <span style={{ alignSelf: 'stretch', background: '#8B9DA5', borderRadius: 3 }}/>
                <NombreDesc nombre="Activar lo que se va a trabajar" desc="El calentamiento activa las zonas que se trabajan en la parte principal."/>
                <SiNo v={ord.activarInicio !== false} on={v => poner({ ...cfg, orden: { ...ord, activarInicio: v } })}/>
              </Tabla>
            </div>
          </>
        })()}
        {/* CÓMO MONTA EL CENTRO: lo estándar. Cada paciente puede tener lo suyo en su ficha
            (Cómo le gusta entrenar). Ver lib/estiloEntreno. */}
        {(() => {
          const es = { ...ESTILO_DEFECTO, ...(cfg.estilo || {}) }
          const pon = (k: string, v: any) => poner({ ...cfg, estilo: { ...es, [k]: v } })
          const seg = (k: string, t: string, d: string, ops: [any, string][]) => (<Fragment key={k}>
            <span style={{ alignSelf: 'stretch', background: '#5A969E', borderRadius: 3 }}/>
            <NombreDesc nombre={t} desc={d}/>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, padding: '6px 0' }}>{ops.map(([v, n]) =>
              <button key={String(v)} type="button" className={`chip-sel ${(es as any)[k] === v ? 'on' : ''}`} onClick={() => pon(k, v)}>{n}</button>)}</div>
          </Fragment>)
          return (
            <div style={{ marginBottom: 6 }}>
              <CabezaGrupo t="Cómo monta el centro las sesiones" ayuda="Lo estándar. Si un paciente tiene activado «Cómo le gusta entrenar» en su ficha, manda lo suyo."/>
              <Tabla cols={COLS_ORDEN} cabeceras={['Qué', 'Cómo']} ancho={620}>
                {seg('variedad', 'Variedad', 'Cuánto cambia de lo que ya hacía: poca (75 % igual), media o mucha (todo nuevo).', [['poca', 'Poca'], ['media', 'Media'], ['mucha', 'Mucha']])}
                {seg('ritmo', 'Ritmo de la parte principal', 'Mezclado: una zona tras otra (pierna, abdomen, brazo…) y vuelta a empezar. Por bloques: todo lo de una zona y luego la siguiente.', [['mezcla', 'Mezclado'], ['bloques', 'Por bloques']])}
                {seg('pareja', 'Descanso activo', 'Detrás de cada ejercicio principal, uno corto de control, equilibrio, movilidad o respiración (de otra zona si se puede).', [[true, 'Sí'], [false, 'No']])}
                {seg('movInicio', 'Movilidad en el calentamiento', 'El calentamiento empieza con movilidad.', [[true, 'Sí'], [false, 'No']])}
                {seg('org', 'Organización de la parte principal', 'El método con el que se monta lo principal.', [['ejercicio', 'Ejercicio a ejercicio'], ['superserie', 'Superserie'], ['circuito', 'Circuito']])}
              </Tabla>
            </div>)
        })()}
      </div>
      </>}
      {sub === 'sala' && <MedidasTab ajustes={ajustes} set={set}/>}
      </div>
    </div>
  )
}

/** Calculadora de prueba: para ver qué saldría con los valores de arriba. */
function Ejemplo({ cfg }: { cfg: ConfigTrabajo }) {
  const [series, setSeries] = useState('3')
  const [reps, setReps] = useState('10')
  const [seg, setSeg] = useState('')
  const [ej, setEj] = useState<string>('conc')
  const ejs = [ej]
  const s = segundosSerie(cfg, { reps, segundos: seg, ejecuciones: ejs, aguanta: !reps && !seg })
  const n = Number(series) || 0
  const corto: React.CSSProperties = { fontSize: 12.5, padding: '5px 7px', width: 52, textAlign: 'center', display: 'inline-block' }
  return (
    <div style={{ background: 'var(--bl)', border: '1px solid var(--bd)', borderRadius: 'var(--rl)', padding: '10px 12px' }}>
      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Prueba: elige una serie y su ejecución y mira cuánto trabajo cuenta</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 13, marginBottom: 8 }}>
        <input className="input" style={corto} value={series} onChange={e => setSeries(e.target.value)}/> series de
        <input className="input" style={corto} value={reps} placeholder="–" onChange={e => setReps(e.target.value)}/> reps o
        <input className="input" style={corto} value={seg} placeholder="–" onChange={e => setSeg(e.target.value)}/> s
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
        {cfg.ejecuciones.map(e => (
          <span key={e.id} className={`chip-sel ${ejs.includes(e.id) ? 'on' : ''}`} style={{ fontSize: 11.5 }}
            onClick={() => setEj(e.id)}>{e.nombre}</span>
        ))}
      </div>
      <div style={{ fontSize: 13 }}>
        {Number(seg) > 0 ? `${n} × ${seg} s` : reps ? `${n} × ${reps} reps × ${segundosPorRep(cfg, ejs)} s` : `${n} × ${cfg.aguantaSeg} s (aguanta lo que puedas)`}
        {' = '}<b>{textoSegundos(n * s.seg)}</b> de trabajo{s.estimado ? ' · estimado' : ''}
      </div>
    </div>
  )
}

const COLS_EJE = '6px minmax(170px,240px) 210px 150px 44px 30px'
const COLS_TIEMPO = '6px minmax(220px,340px) 160px'
const COLOR_EJE: Record<string, string> = { fuerza: '#5A969E', estiramiento: '#4fae6a' }
const COLS_ORDEN = '6px minmax(200px,260px) 1fr'
