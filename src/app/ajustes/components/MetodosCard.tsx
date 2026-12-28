'use client'
import { Fragment, useState } from 'react'
import { CabezaGrupo, Tabla } from './Piezas'
import { Ic } from '@/lib/icons'
import { MODOS_PARTE, TIPOS_TIEMPO } from '@/lib/sesiones'
import {
  CLAVE_METODOS, CAMPOS_METODO, METODOS_DEFECTO, INFO_DEFECTO, CONOCIDOS, leerMetodos, leerInfo, leerPropios, leerTodoMetodos,
  textoProgresion, type ValoresMetodo, type MetodoPropio, type Progresion, olvidarPropios } from '@/lib/metodos'

/**
 * MÉTODOS DE TRABAJO (Manu, 24 dic). Cada método en su tarjeta, con su dibujo (cómo se
 * recorren los ejercicios), su descripción editable (cómo es y para qué: la misma que ve
 * el cliente en la app) y sus valores de partida. Debajo, los MÉTODOS PROPIOS: se crean
 * desde uno conocido (pirámide, Tabata, escalera…) o desde cero, sobre uno de los cuatro de
 * base y con su progresión (más reps, más carga, un ejercicio más o menos descanso cada
 * serie o vuelta). Todo se guarda con el botón general de Ajustes.
 */

const COLOR: Record<string, string> = { ejercicio: '#5A969E', circuito: '#C9A84C', superserie: '#B0708C', tiempo: '#6E8FC7', aerobico: '#d6336c' }

/** El dibujo de cada método: bloques de colores en el orden en que se hacen. */
function Dibujo({ base, color }: { base: string, color: string }) {
  const c = ['#5A969E', '#C9A84C', '#B0708C', '#6E8FC7']
  const b = (x: number, y: number, k: number, w = 10) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={10} rx={3} fill={c[k % 4]}/>
  return (
    <svg viewBox="0 0 64 40" width={64} height={40} aria-hidden style={{ flexShrink: 0, background: color + '18', borderRadius: 10 }}>
      {base === 'ejercicio' && <>{[0, 1, 2].map(i => b(6 + i * 13, 8, 0))}{[0, 1, 2].map(i => b(6 + i * 13, 22, 1))}</>}
      {base === 'circuito' && <>
        <circle cx={32} cy={20} r={13} fill="none" stroke={color} strokeWidth={2} strokeDasharray="4 3"/>
        {[[32, 7], [45, 20], [32, 33], [19, 20]].map(([x, y], k) => <circle key={k} cx={x} cy={y} r={4.5} fill={c[k]}/>)}
      </>}
      {base === 'superserie' && <>
        {[0, 1].map(i => <g key={i}>{b(8 + i * 26, 8, 0)}{b(19 + i * 26, 8, 1)}</g>)}
        {[0, 1].map(i => <g key={'b' + i}>{b(8 + i * 26, 22, 2)}{b(19 + i * 26, 22, 3)}</g>)}
      </>}
      {base === 'tiempo' && <>
        <circle cx={32} cy={21} r={13} fill="#fff" stroke={color} strokeWidth={2}/>
        <path d="M32 21 L32 11 A10 10 0 0 1 41 17 Z" fill={color}/>
        <rect x={29} y={4} width={6} height={3} rx={1} fill={color}/>
      </>}
      {base === 'aerobico' && <path d="M6 22 H20 L24 12 L30 32 L36 8 L41 26 L45 22 H58" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"/>}
      {base === 'propio' && <><circle cx={32} cy={20} r={12} fill={color}/><path d="M32 14v12M26 20h12" stroke="#fff" strokeWidth={2.5} strokeLinecap="round"/></>}
    </svg>
  )
}

const seg = (v: string) => v.replace(/[^0-9]/g, '')

const corto: React.CSSProperties = { fontSize: 12.5, padding: '5px 7px', width: 64, textAlign: 'center' }
const etq: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)', display: 'block', marginBottom: 2 }
const area: React.CSSProperties = { fontSize: 12.5, lineHeight: 1.45, width: '100%', resize: 'vertical', minHeight: 52 }

/** Los valores de un método (fuera del componente: si no, cada tecla perdía el foco). */
function Valores({ base, v, on }: { base: string, v: ValoresMetodo, on: (k: keyof ValoresMetodo, x: string) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
      {base === 'tiempo' && <label><span style={etq}>Tipo</span>
        <div style={{ display: 'flex', gap: 4 }}>{TIPOS_TIEMPO.map(t => <button key={t.id} type="button" title={t.ayuda} className={`chip-sel ${(v.tipo_tiempo || 'emom') === t.id ? 'on' : ''}`} onClick={() => on('tipo_tiempo', t.id)}>{t.nombre}</button>)}</div></label>}
      {(CAMPOS_METODO[base] || []).filter(c => base !== 'tiempo' || c.k === 'minutos' || (v.tipo_tiempo || 'emom') === 'intervalos').map(c => (
        <label key={c.k}><span style={etq}>{c.nombre}{c.seg ? ' (s)' : ''}</span>
          <input className="input" style={corto} inputMode="numeric" value={v[c.k] ?? ''} onChange={e => on(c.k, e.target.value)}/></label>
      ))}
    </div>
  )
}

export default function MetodosCard({ ajustes, set }: { ajustes: Record<string, string>, set: (k: string, v: string) => void }) {
  const m = leerMetodos(ajustes), info = leerInfo(ajustes), propios = leerPropios(ajustes)
  const guardar = (cambio: (t: any) => any) => { olvidarPropios(); return set(CLAVE_METODOS, JSON.stringify(cambio({ ...leerTodoMetodos(ajustes) }))) }
  const ponValor = (modo: string, k: keyof ValoresMetodo, v: string) => guardar(t => ({ ...t, [modo]: { ...m[modo], ...(t[modo] || {}), [k]: k === 'tipo_tiempo' ? v : seg(v) } }))
  const ponInfo = (modo: string, k: 'como' | 'para', v: string) => guardar(t => ({ ...t, _info: { ...(t._info || {}), [modo]: { ...info[modo], ...((t._info || {})[modo] || {}), [k]: v } } }))
  const ponPropios = (l: MetodoPropio[]) => guardar(t => ({ ...t, _propios: l }))
  const [abierto, setAbierto] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState(false)



  /* MISMA VISTA QUE INTENSIDADES (Manu, 28 dic): filas con raya de color, el dibujo, el
     nombre y su descripción (se abre al tocarla) y los valores a la derecha. Los métodos
     propios, por grupos según su base; cada uno se puede dejar en uso o apagar. */
  const COLS = '6px 70px minmax(180px,260px) 1fr 30px'
  const fila = (id: string, base: string, nombre: string, sub: string, desc: { como: string, para: string }, valores: React.ReactNode, extra?: React.ReactNode, punteado?: boolean, apagado?: boolean) => (<>
    <span style={{ alignSelf: 'stretch', borderRadius: 3, background: punteado ? `repeating-linear-gradient(${COLOR[base]} 0 6px, transparent 6px 10px)` : COLOR[base] }}/>
    <span style={{ opacity: apagado ? .45 : 1 }}><Dibujo base={base} color={COLOR[base] || '#999'}/></span>
    <div style={{ minWidth: 0, padding: '6px 0', opacity: apagado ? .55 : 1 }}>
      <div style={{ fontSize: 14, fontWeight: 600, padding: '0 6px' }}>{nombre}</div>
      {sub && <div style={{ fontSize: 11, color: 'var(--grl)', padding: '0 6px' }}>{sub}</div>}
      <button type="button" onClick={() => setAbierto(a => a === id ? null : id)}
        style={{ display: 'block', textAlign: 'left', border: 0, background: 'none', padding: '2px 6px 0', cursor: 'pointer', fontFamily: 'inherit', fontSize: 11.5, color: 'var(--gr)', lineHeight: 1.35 }}>
        {abierto === id ? '▴ cerrar' : desc.como ? (desc.como.length > 80 ? desc.como.slice(0, 80) + '… ▾' : desc.como + ' ▾') : '+ Añadir descripción'}</button>
    </div>
    <div style={{ padding: '6px 0', opacity: apagado ? .55 : 1 }}>{valores}</div>
    {extra || <span/>}
  </>)
  const grupos = MODOS_PARTE.map(md => ({ md, l: propios.map((p, i) => ({ p, i })).filter(x => x.p.base === md.id) })).filter(g => g.l.length)

  return (
    <div className="card">
      <div className="card-title" style={{ justifyContent: 'space-between' }}>
        <span className="ct-l"><Ic name="reloj"/> Métodos de trabajo</span>
        <button className="btn btn-t btn-sm" onClick={() => { if (confirm('¿Volver a los valores y textos de partida? Los métodos propios se quedan.')) guardar(t => ({ ...METODOS_DEFECTO, _propios: t._propios || propios })) }}>Restaurar</button>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Cómo se recorren los ejercicios de una parte. Los valores son con los que arranca cada método al ponérselo a una parte en el taller o en el editor;
        la descripción es la que ve el cliente en la app. Los descansos, en segundos.
      </div>

      <div style={{ marginBottom: 18 }}>
        <CabezaGrupo t="Métodos de base" ayuda="Los cinco con los que se monta cualquier parte."/>
        <Tabla cols={COLS} cabeceras={['', 'Método', 'Valores de partida']} ancho={720}>
          {MODOS_PARTE.map(md => (<Fragment key={md.id}>
            {fila(md.id, md.id, md.nombre, md.ayuda, info[md.id] || { como: '', para: '' }, <Valores base={md.id} v={m[md.id] || {}} on={(k, x) => ponValor(md.id, k, x)}/>)}
            {abierto === md.id && <div style={{ gridColumn: '2 / -1', display: 'grid', gap: 8, padding: '4px 0 12px' }}>
              <label><span style={etq}>Cómo es</span><textarea className="input" style={area} value={info[md.id]?.como || ''} onChange={e => ponInfo(md.id, 'como', e.target.value)}/></label>
              <label><span style={etq}>Para qué</span><textarea className="input" style={area} value={info[md.id]?.para || ''} onChange={e => ponInfo(md.id, 'para', e.target.value)}/></label>
              <div style={{ display: 'flex' }}><button className="btn btn-t btn-sm" style={{ marginLeft: 'auto' }} onClick={() => guardar(t => ({ ...t, _info: { ...(t._info || {}), [md.id]: { ...INFO_DEFECTO[md.id] } } }))}>Texto de partida</button></div>
            </div>}
          </Fragment>))}
        </Tabla>
      </div>

      {/* LOS PROPIOS, por su base. «En uso» = sale al elegir método en el editor y el taller. */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, margin: '6px 0 6px' }}>
        <b style={{ fontSize: 15, flex: 1 }}>Métodos propios <span style={{ color: 'var(--grl)', fontWeight: 400, fontSize: 12 }}>· {propios.filter(p => p.activo !== false).length} en uso de {propios.length}</span></b>
        {!nuevo && <button className="btn btn-p btn-sm" onClick={() => setNuevo(true)}><Ic name="mas" size={12}/> Nuevo método</button>}
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 10 }}>Los que están <b>en uso</b> salen al elegir el método de una parte (editor de sesiones y taller). Apágalos si no los quieres ver; se quedan guardados.</div>
      {nuevo && <NuevoMetodo onCancelar={() => setNuevo(false)} onCrear={p => { ponPropios([...propios, { ...p, activo: true }]); setNuevo(false); setAbierto(p.id) }} existentes={propios.map(x => x.nombre)}/>}
      {grupos.map(({ md, l }) => (
        <div key={md.id} style={{ marginBottom: 16 }}>
          <CabezaGrupo t={`Sobre «${md.nombre}»`} ayuda={md.ayuda}/>
          <Tabla cols={COLS} cabeceras={['', 'Método', 'Valores y progresión', '']} ancho={720}>
            {l.map(({ p, i }) => {
              const cambia = (x: Partial<MetodoPropio>) => ponPropios(propios.map((y, j) => j === i ? { ...y, ...x } : y))
              const usa = p.activo !== false
              return (<Fragment key={p.id}>
                {fila(p.id, p.base, p.nombre, textoProgresion(p.progresion, p.base), { como: p.como, para: p.para },
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <Valores base={p.base} v={p.valores} on={(k, x) => cambia({ valores: { ...p.valores, [k]: k === 'tipo_tiempo' ? x : seg(x) } })}/>
                    <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <span style={{ fontSize: 11, color: 'var(--grl)' }}>En uso</span>
                      <button type="button" className={`chip-sel ${usa ? 'on' : ''}`} onClick={() => cambia({ activo: true })}>Sí</button>
                      <button type="button" className={`chip-sel ${!usa ? 'on' : ''}`} onClick={() => cambia({ activo: false })}>No</button>
                    </span>
                  </div>,
                  <button type="button" title="Editar" onClick={() => setAbierto(a => a === p.id ? null : p.id)} style={{ border: 0, background: 'none', cursor: 'pointer', color: 'var(--grl)' }}><Ic name="editar" size={13}/></button>,
                  true, !usa)}
                {abierto === p.id && <div style={{ gridColumn: '2 / -1', display: 'grid', gap: 8, padding: '4px 0 12px' }}>
                  <label><span style={etq}>Nombre</span><input className="input" style={{ fontSize: 13.5, fontWeight: 600, padding: '4px 7px', maxWidth: 320 }} value={p.nombre} onChange={e => cambia({ nombre: e.target.value })}/></label>
                  <EditorProgresion base={p.base} p={p.progresion} on={pr => cambia({ progresion: pr })}/>
                  <label><span style={etq}>Cómo es</span><textarea className="input" style={area} value={p.como} onChange={e => cambia({ como: e.target.value })}/></label>
                  <label><span style={etq}>Para qué</span><textarea className="input" style={area} value={p.para} onChange={e => cambia({ para: e.target.value })}/></label>
                  <div style={{ display: 'flex' }}>
                    <button className="btn btn-t btn-sm" style={{ color: 'var(--red)' }} onClick={() => { if (confirm(`¿Borrar el método «${p.nombre}»? Si solo no lo quieres ver, mejor «En uso: No».`)) ponPropios(propios.filter((_, j) => j !== i)) }}><Ic name="papelera" size={11}/> Borrar</button>
                  </div>
                </div>}
              </Fragment>)
            })}
          </Tabla>
        </div>
      ))}
    </div>
  )
}

/** Cómo cambia cada serie o vuelta: más o menos reps, carga, ejercicios o descanso. */
function EditorProgresion({ base, p, on }: { base: string, p: Progresion, on: (p: Progresion) => void }) {
  const cada = base === 'ejercicio' || base === 'superserie' ? 'serie' : base === 'tiempo' ? 'ronda' : 'vuelta'
  const filas: [keyof Progresion, string, string][] = [['reps', 'Repeticiones', 'reps'], ['carga', 'Carga', '%'], ['ejercicios', 'Ejercicios', 'ej.'], ['descanso', 'Descanso', 's']]
  return (
    <div style={{ background: 'var(--bl)', borderRadius: 10, padding: '8px 10px' }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--n)', marginBottom: 6 }}>Cada {cada} que pasa…</div>
      <div style={{ display: 'grid', gap: 5 }}>
        {filas.filter(([k]) => k !== 'ejercicios' || base === 'circuito').map(([k, t, u]) => {
          const v = Number(p[k]) || 0
          return (
            <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
              <span style={{ flex: 1 }}>{t}</span>
              <button type="button" className="chip-sel" onClick={() => on({ ...p, [k]: v - (k === 'carga' ? 5 : k === 'descanso' ? 5 : 1) || undefined })}>−</button>
              <b style={{ minWidth: 64, textAlign: 'center', color: v ? (v > 0 ? 'var(--gd)' : '#B4544F') : 'var(--grl)' }}>{v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} ${u}` : 'igual'}</b>
              <button type="button" className="chip-sel" onClick={() => on({ ...p, [k]: v + (k === 'carga' ? 5 : k === 'descanso' ? 5 : 1) || undefined })}>+</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Crear uno: desde un conocido o desde cero (eligiendo la base). */
function NuevoMetodo({ onCrear, onCancelar, existentes }: { onCrear: (p: MetodoPropio) => void, onCancelar: () => void, existentes: string[] }) {
  const id = () => 'm' + Math.random().toString(36).slice(2, 8)
  const desde = (c: Omit<MetodoPropio, 'id'>) => onCrear({ ...JSON.parse(JSON.stringify(c)), id: id(), nombre: existentes.includes(c.nombre) ? c.nombre + ' (2)' : c.nombre })
  return (
    <div style={{ background: 'var(--bl)', borderRadius: 14, padding: '12px 14px', marginBottom: 10 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Empieza desde un método conocido…</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 6, marginBottom: 12 }}>
        {CONOCIDOS.map(c => (
          <button key={c.nombre} type="button" onClick={() => desde(c)}
            style={{ textAlign: 'left', fontFamily: 'inherit', border: '1px solid var(--bd)', background: '#fff', borderRadius: 10, padding: '8px 10px', cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center' }}>
            <Dibujo base={c.base} color={COLOR[c.base]}/>
            <span style={{ minWidth: 0 }}><b style={{ fontSize: 12.5, fontWeight: 600, display: 'block', color: 'var(--n)' }}>{c.nombre}</b>
              <small style={{ fontSize: 11, color: 'var(--gr)', lineHeight: 1.3, display: 'block' }}>{c.como.slice(0, 70)}{c.como.length > 70 ? '…' : ''}</small></span>
          </button>
        ))}
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>…o desde cero, sobre:</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {MODOS_PARTE.map(md => <button key={md.id} type="button" className="chip-sel" onClick={() => onCrear({ id: id(), nombre: 'Método nuevo', base: md.id, valores: { ...METODOS_DEFECTO[md.id] }, progresion: {}, como: '', para: '' })}>{md.nombre}</button>)}
        <button type="button" className="btn btn-t btn-sm" style={{ marginLeft: 'auto' }} onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  )
}
