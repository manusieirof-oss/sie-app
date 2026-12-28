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
import { BotonBorrar, CabezaGrupo, DescAbierta, NombreDesc, PuntoColor, SiNo, Tabla } from './Piezas'
import MedidasTab, { EsfuerzoSala } from './MedidasTab'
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

type Sub = 'metodos' | 'intensidades' | 'ejecuciones' | 'tiempo' | 'orden' | 'sala' | 'percepcion' | 'retos'
const SUBS: [Sub, string, string][] = [
  ['metodos', 'reloj', 'Métodos'], ['intensidades', 'fuerza', 'Intensidades'],
  ['ejecuciones', 'regla', 'Ejecución y lado'], ['sala', 'taller', 'Material'], ['percepcion', 'pacientes', 'Percepción del cliente'],
]  // Los retos de la app se pasaron al torno (Manu, 28 dic): /torno/retos
/** A qué afecta cada pestaña. */
const ALCANCE: Record<Sub, { donde: ('programa' | 'app' | 'sala')[], txt: string }> = {
  metodos: { donde: ['programa', 'app'], txt: 'Los valores, en el editor y el taller; la descripción la ve el cliente en la app.' },
  percepcion: { donde: ['sala'], txt: 'Lo que se le pregunta al cliente sobre cómo lo ha sentido: en cada serie del taller.' },
  intensidades: { donde: ['programa', 'app'], txt: 'Repeticiones, tiempo y descanso: el editor, el mapa de calor y la app. La recámara, solo la app.' },
  ejecuciones: { donde: ['programa'], txt: 'Cómo se hace cada repetición, con qué lado y qué se supone si falta algo: el tiempo de trabajo y el mapa de calor.' },
  tiempo: { donde: ['programa'], txt: 'Lo que se supone cuando no está apuntado.' },
  orden: { donde: ['programa'], txt: 'Cómo se montan solas las sesiones (mapa de calor y sesiones automáticas).' },
  sala: { donde: ['sala'], txt: 'El material de resistencia (gomas, mini band…) y sus niveles, para apuntar en el taller.' },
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
      {/* SESIONES MUY LARGAS (lib/sesionViva): antes estaba en Recuperaciones (Manu, 28 dic). */}
      {sub === 'metodos' && (
        <div className="card">
          <div className="card-title"><span className="ct-l"><Ic name="reloj"/> Sesiones muy largas</span></div>
          <div className="field">
            <label>Avisar cuando una sesión lleve activa (días)</label>
            <input className="input" type="number" min={7} value={ajustes.sesion_aviso_dias || '90'} onChange={e => set('sesion_aviso_dias', e.target.value)} style={{ maxWidth: 140 }}/>
            <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 3, lineHeight: 1.45 }}>En la ficha, en Entreno, la sesión sale con «⏱ N días» para que te acuerdes de cambiarla. Solo avisa: finalizarla lo decides tú.</div>
          </div>
        </div>)}
      {sub === 'percepcion' && <EsfuerzoSala ajustes={ajustes} set={set}/>}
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
                    <PuntoColor color={x.color} onColor={c => updInt(i, { color: c })}/>
                    <BotonBorrar onClick={() => { if (confirm(`¿Quitar «${x.nombre}»?`)) poner({ ...cfg, intensidades: cfg.intensidades.filter((_, j) => j !== i) }) }}/>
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
          <span className="ct-l"><Ic name="regla"/> Ejecución, lado y tiempo de trabajo</span>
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
                <PuntoColor color={x.color || COLOR_EJE[g]} onColor={c => updEje(x.id, { color: c })}/>
                <BotonBorrar onClick={() => { if (confirm(`¿Quitar «${x.nombre}»?`)) poner({ ...cfg, ejecuciones: cfg.ejecuciones.filter(y => y.id !== x.id), quitadas: [...(cfg.quitadas || []), x.id] }) }}/>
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
        <div style={{ marginBottom: 16 }}>
          <CabezaGrupo t="Tiempo de trabajo" ayuda="Cada serie cuenta lo apuntado en el taller: sus segundos, o sus repeticiones × los segundos de su ejecución. Cuando falta algo, se usa esto (y sale como «estimado»)."/>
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

/* QUÉ ENTRA EN CADA PARTE (Manu, 28 dic): todas las intensidades en cada parte, y el
   entrenador marca las que quiere (nada prohibido de antemano). «Ver todo junto» enseña
   las tres partes a la vez, cada una con su color. */
const PARTES_ORDEN: { k: 'inicio' | 'centro' | 'final', t: string, d: string, color: string }[] = [
  { k: 'inicio', t: 'Al principio', d: 'La primera parte: la activación.', color: '#E8A33D' },
  { k: 'centro', t: 'En el centro', d: 'Las partes de en medio: lo principal.', color: '#B23A3A' },
  { k: 'final', t: 'Al final', d: 'La última parte: la vuelta a la calma.', color: '#4FAE6A' },
]
function QueEntra({ cfg, poner }: { cfg: ConfigTrabajo, poner: (c: ConfigTrabajo) => void }) {
  const [todo, setTodo] = useState(false)
  const ord = { ...ORDEN_DEFECTO, ...(cfg.orden || {}) }
  const pon = (o: Partial<typeof ord>) => poner({ ...cfg, orden: { ...ord, ...o } })
  const tog = (k: 'inicio' | 'centro' | 'final', id: string) => pon({ [k]: ord[k].includes(id) ? ord[k].filter(y => y !== id) : [...ord[k], id] } as any)
  const calma = ord.calmaCon?.length ? ord.calmaCon : ['est']
  const chip = (on: boolean, color: string): React.CSSProperties => on
    ? { background: color, borderColor: color, color: '#fff', fontWeight: 600 } : {}
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: 1 }}><CabezaGrupo t="Qué entra en cada parte" ayuda="Todas las intensidades están en todas las partes: marca las que quieras en cada una."/></div>
        <button type="button" className={`chip-sel ${todo ? 'on' : ''}`} onClick={() => setTodo(v => !v)}>{todo ? 'Ver por partes' : 'Ver todo junto'}</button>
      </div>
      {!todo ? (
        <Tabla cols={'6px minmax(170px,220px) 1fr'} cabeceras={['Parte', 'Intensidades']} ancho={620}>
          {PARTES_ORDEN.map(P => (<Fragment key={P.k}>
            <span style={{ alignSelf: 'stretch', background: P.color, borderRadius: 3 }}/>
            <NombreDesc nombre={P.t} desc={P.d}/>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, padding: '6px 0' }}>
              {cfg.intensidades.map(x => { const on = ord[P.k].includes(x.id)
                return <button key={x.id} type="button" className="chip-sel" style={chip(on, P.color)} onClick={() => tog(P.k, x.id)}>{x.nombre}</button> })}
            </div>
          </Fragment>))}
        </Tabla>
      ) : (
        <Tabla cols={'6px minmax(170px,240px) 110px 110px 110px'} cabeceras={PARTES_ORDEN.map(P => P.t).reduce((a, t) => [...a, t], ['Intensidad'] as string[])} ancho={600}>
          {cfg.intensidades.map(x => (<Fragment key={x.id}>
            <span style={{ alignSelf: 'stretch', background: x.color, borderRadius: 3 }}/>
            <div style={{ fontSize: 13.5, fontWeight: 600, padding: '6px' }}>{x.nombre}</div>
            {PARTES_ORDEN.map(P => { const on = ord[P.k].includes(x.id)
              return <button key={P.k} type="button" onClick={() => tog(P.k, x.id)} title={`${on ? 'Quitar de' : 'Poner en'} «${P.t}»`}
                style={{ width: 26, height: 26, borderRadius: 99, cursor: 'pointer', border: `2px solid ${on ? P.color : 'var(--bd)'}`, background: on ? P.color : '#fff', color: '#fff', fontSize: 13 }}>{on ? '✓' : ''}</button> })}
          </Fragment>))}
        </Tabla>
      )}
      <div style={{ height: 10 }}/>
      <Tabla cols={'6px minmax(200px,260px) 1fr'} cabeceras={['Sobre lo que se trabaja', '']} ancho={620}>
        <span style={{ alignSelf: 'stretch', background: '#E8A33D', borderRadius: 3 }}/>
        <NombreDesc nombre="Activación sobre lo que se va a trabajar" desc="La primera parte activa las zonas que se trabajan en la parte principal."/>
        <SiNo v={ord.activarInicio !== false} on={v => pon({ activarInicio: v })}/>
        <span style={{ alignSelf: 'stretch', background: '#4FAE6A', borderRadius: 3 }}/>
        <NombreDesc nombre="Vuelta a la calma sobre lo trabajado" desc="La última parte lleva siempre algo de lo trabajado en la sesión: un estiramiento, un masaje o los dos."/>
        <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          <SiNo v={!!ord.estirarFinal} on={v => pon({ estirarFinal: v })}/>
          {ord.estirarFinal && <>
            <span style={{ fontSize: 11.5, color: 'var(--gr)', marginLeft: 6 }}>con</span>
            {([['est', 'Estiramiento'], ['lib', 'Masaje']] as const).map(([k, t]) => { const on = calma.includes(k)
              return <button key={k} type="button" className={`chip-sel ${on ? 'on' : ''}`}
                onClick={() => { const l = on ? calma.filter(x => x !== k) : [...calma, k]; if (l.length) pon({ calmaCon: l as any }) }}>{t}</button> })}
          </>}
        </span>
      </Tabla>
    </div>
  )
}

/* ORDEN Y MONTAJE (Manu, 28 dic): ya no está en Ajustes › Entrenador; vive en el torno
   (/torno/montaje) mientras se monta allí la «mesa» de las sesiones automáticas. */
export function OrdenMontaje({ cfg, poner }: { cfg: ConfigTrabajo, poner: (c: ConfigTrabajo) => void }) {
  return (<>
      {/* MISMA VISTA QUE LAS DEMÁS (Manu, 28 dic). EL ORDEN DE UNA SESIÓN MONTADA SOLA (mapa de
          calor): qué va al principio, en el centro y al final. Ver lib/trabajo y lib/montarCalor. */}
      <div className="card">
        <div className="card-title"><span className="ct-l"><Ic name="lista"/> Orden y montaje</span></div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
          Cómo se montan solas las sesiones (mapa de calor y sesiones automáticas). Esto es <b>lo de partida</b>: al crear una sesión,
          cada parte empieza con lo marcado aquí; lo que cambies después en el torno manda.
        </div>
        <QueEntra cfg={cfg} poner={poner}/>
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
        </>)
}
