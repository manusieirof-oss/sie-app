'use client'
import { Fragment, useEffect, useState } from 'react'
import { Ic } from '@/lib/icons'
import { supabase } from '@/lib/supabase'
import { ESCALAS_BANDA, ESFUERZOS, COLOR_BANDA, leerAjustesMedida, type MaterialRes, type NivelMaterial } from '@/lib/medida'
import { CabezaGrupo, Tabla, SiNo, NombreDesc } from './Piezas'
import { PREGUNTAS_SESION, CLAVE_PERCEPCION, leerPercepcion } from '@/lib/percepcion'

// ---------------------------------------------------------------------------
// MATERIAL (antes «Sala»; Manu, 28 dic): el material de resistencia del centro —gomas,
// mini band, Thera-Band, aro…—, cada uno con sus niveles de más suave a más duro y, si se
// sabe, los kg aproximados. Cada material se enlaza con su etiqueta: un ejercicio con la
// etiqueta «Mini band» ofrece en el taller los niveles de la mini band. El orden importa:
// es lo que dice si alguien ha progresado. Se guarda con el botón general de Ajustes.
// ---------------------------------------------------------------------------

const nuevoId = () => Math.random().toString(36).slice(2, 9)
const PLANTILLAS: [string, string, NivelMaterial[]][] = [
  ['gomas', 'Por niveles (1, 2, 3…)', ESCALAS_BANDA.gomas.map((_, i) => ({ n: `Nivel ${i + 1}` }))],
  ['theraband', 'Colores Thera-Band', ESCALAS_BANDA.theraband.map(n => ({ n, color: COLOR_BANDA[n] }))],
  ['resistencia', 'Suave a fuerte', ESCALAS_BANDA.resistencia.map(n => ({ n }))],
  ['vacio', 'Vacío', []],
]

export default function MedidasTab({ ajustes, set }: { ajustes: Record<string, string>, set: (k: string, v: string) => void }) {
  const { materiales } = leerAjustesMedida(ajustes)
  const [ets, setEts] = useState<{ id: string, nombre: string }[]>([])
  const [usos, setUsos] = useState<Record<string, number>>({})
  const [nuevoNivel, setNuevoNivel] = useState<Record<string, string>>({})
  const cargarEts = () => supabase.from('etiquetas').select('id,nombre').eq('categoria', 'material').order('nombre').then(({ data }) => setEts((data || []) as any))
  useEffect(() => { cargarEts() }, [])
  // Cuántos ejercicios llevan la etiqueta de cada material (para ver que está bien enlazado).
  useEffect(() => {
    const ids = materiales.map(m => ets.find(e => e.nombre.toLowerCase() === m.nombre.trim().toLowerCase())).filter(Boolean) as { id: string, nombre: string }[]
    ids.forEach(e => supabase.from('ejercicios').select('id', { count: 'exact', head: true }).contains('etiquetas', [e.id])
      .then(({ count }) => setUsos(u => ({ ...u, [e.nombre.toLowerCase()]: count || 0 }))))
  }, [ets.length, materiales.map(m => m.nombre).join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  const existe = (n: string) => ets.some(e => e.nombre.toLowerCase() === n.trim().toLowerCase())
  async function crearEtiqueta(n: string) {
    const t = n.trim(); if (!t || existe(t)) return
    const { error } = await supabase.from('etiquetas').insert({ nombre: t, categoria: 'material' })
    if (error) alert('No se ha podido crear la etiqueta: ' + error.message); else cargarEts()
  }

  // Se guardan los materiales y, para lo de antes (Resultados, objetivos), los niveles del primero.
  const guardar = (l: MaterialRes[]) => {
    set('medida_materiales', JSON.stringify(l))
    if (l[0]) set('medida_bandas', JSON.stringify(l[0].niveles.map(x => x.n)))
  }
  const ponMat = (i: number, p: Partial<MaterialRes>) => guardar(materiales.map((m, j) => j === i ? { ...m, ...p } : m))
  const ponNivel = (i: number, k: number, p: Partial<NivelMaterial>) => ponMat(i, { niveles: materiales[i].niveles.map((n, j) => j === k ? { ...n, ...p } : n) })
  const mover = (i: number, k: number, d: number) => {
    const l = [...materiales[i].niveles]; const j = k + d
    if (j < 0 || j >= l.length) return
    ;[l[k], l[j]] = [l[j], l[k]]; ponMat(i, { niveles: l })
  }
  const COLS = '6px minmax(160px,220px) 120px 110px 44px 30px'
  const inp: React.CSSProperties = { fontSize: 13, padding: '4px 6px' }

  return (
    <div className="card">
      <div className="card-title" style={{ justifyContent: 'space-between' }}>
        <span className="ct-l"><Ic name="taller"/> Material</span>
        <button className="btn btn-t btn-sm" onClick={() => guardar([...materiales, { id: nuevoId(), nombre: '', etiqueta: '', niveles: [] }])}>+ Nuevo material</button>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        El material de resistencia que tenéis (gomas, mini band, banda elástica, aro…) con sus niveles, de más suave a más duro. El <b>nombre es
        la etiqueta de material</b>: los ejercicios con esa etiqueta ofrecen en el taller los niveles de ese material (si no existe, se crea).
        Los que no tengan ninguna, los del primero.
      </div>
      {materiales.map((m, i) => (
        <div key={m.id} style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
            {/* EL NOMBRE ES LA ETIQUETA (Manu, 28 dic): los ejercicios con la etiqueta de material
                de este nombre usan estos niveles. Si no existe, se crea al salir del campo. */}
            <input className="input" style={{ fontSize: 14, fontWeight: 600, padding: '4px 6px', width: 220 }} value={m.nombre}
              onChange={e => ponMat(i, { nombre: e.target.value, etiqueta: e.target.value })} onBlur={() => crearEtiqueta(m.nombre)}/>
            {m.nombre.trim() && (existe(m.nombre)
              ? <span style={{ fontSize: 11.5, color: 'var(--gd)' }}>✓ etiqueta de material: {usos[m.nombre.trim().toLowerCase()] ?? '…'} ejercicios</span>
              : <span style={{ fontSize: 11.5, color: '#B26A00' }}>Se creará la etiqueta de material «{m.nombre.trim()}»</span>)}
            {i === 0 && <span style={{ fontSize: 11, color: 'var(--grl)' }}>· el de por defecto</span>}
            <span style={{ flex: 1 }}/>
            {i > 0 && <button className="btn btn-t btn-sm" title="Ponerlo el primero (el de por defecto)" onClick={() => guardar([m, ...materiales.filter((_, j) => j !== i)])}>↑ Primero</button>}
            {materiales.length > 1 && <button className="btn btn-t btn-sm" onClick={() => { if (confirm(`¿Quitar «${m.nombre}»? Lo ya apuntado no cambia.`)) guardar(materiales.filter((_, j) => j !== i)) }}><Ic name="cerrar" size={11}/></button>}
          </div>
          {!m.niveles.length && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 11.5, color: 'var(--gr)' }}>Empezar con:</span>
              {PLANTILLAS.filter(p => p[0] !== 'vacio').map(([k, t, l]) => <button key={k} type="button" className="chip-sel" onClick={() => ponMat(i, { niveles: l.map(x => ({ ...x })) })}>{t}</button>)}
            </div>
          )}
          {m.niveles.length > 0 && (
            <Tabla cols={COLS} cabeceras={['Nivel', 'Equivale a (kg)', 'Orden', 'Color']} ancho={560}>
              {m.niveles.map((n, k) => (<Fragment key={k}>
                <span style={{ alignSelf: 'stretch', background: n.color || COLOR_BANDA[n.n] || '#C9CCC5', borderRadius: 3 }}/>
                <input className="input" style={{ ...inp, fontWeight: 600 }} value={n.n} onChange={e => ponNivel(i, k, { n: e.target.value })}/>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input className="input" style={{ ...inp, width: 64, textAlign: 'center' }} value={n.kg || ''} placeholder="–" onChange={e => ponNivel(i, k, { kg: e.target.value })}/>
                  <span style={{ fontSize: 11, color: 'var(--grl)' }}>kg</span>
                </span>
                <span style={{ display: 'flex', gap: 4 }}>
                  <button className="btn btn-t btn-sm" style={{ padding: '2px 9px' }} disabled={k === 0} onClick={() => mover(i, k, -1)} title="Más suave">↑</button>
                  <button className="btn btn-t btn-sm" style={{ padding: '2px 9px' }} disabled={k === m.niveles.length - 1} onClick={() => mover(i, k, 1)} title="Más duro">↓</button>
                </span>
                <input type="color" value={n.color || COLOR_BANDA[n.n] || '#c9ccc5'} onChange={e => ponNivel(i, k, { color: e.target.value })} style={{ width: 34, height: 28, border: 'none', background: 'none', padding: 0 }}/>
                <button className="btn btn-t btn-sm" style={{ padding: '4px 7px' }} title="Quitar" onClick={() => ponMat(i, { niveles: m.niveles.filter((_, j) => j !== k) })}><Ic name="cerrar" size={11}/></button>
              </Fragment>))}
            </Tabla>
          )}
          <div style={{ display: 'flex', gap: 6, marginTop: 6, maxWidth: 380 }}>
            <input className="input" style={inp} value={nuevoNivel[m.id] || ''} placeholder="Añadir un nivel…" onChange={e => setNuevoNivel(p => ({ ...p, [m.id]: e.target.value }))}
              onKeyDown={e => { const v = (nuevoNivel[m.id] || '').trim(); if (e.key === 'Enter' && v) { ponMat(i, { niveles: [...m.niveles, { n: v }] }); setNuevoNivel(p => ({ ...p, [m.id]: '' })) } }}/>
            <button className="btn btn-t btn-sm" disabled={!(nuevoNivel[m.id] || '').trim()}
              onClick={() => { ponMat(i, { niveles: [...m.niveles, { n: (nuevoNivel[m.id] || '').trim() }] }); setNuevoNivel(p => ({ ...p, [m.id]: '' })) }}>+ Añadir</button>
          </div>
        </div>
      ))}
    </div>
  )
}

/** ESFUERZO EN LA SALA (pasó a Métodos, Manu 28 dic): RPE, RIR y dolor, una casilla más por serie. */
export function EsfuerzoSala({ ajustes, set }: { ajustes: Record<string, string>, set: (k: string, v: string) => void }) {
  const { esfuerzo } = leerAjustesMedida(ajustes)
  const togEsf = (id: string) => set('medida_esfuerzo', JSON.stringify(esfuerzo.includes(id) ? esfuerzo.filter(x => x !== id) : [...esfuerzo, id]))
  const per = leerPercepcion(ajustes)
  const ponPer = (id: string, p: { taller?: boolean, app?: boolean }) => set(CLAVE_PERCEPCION, JSON.stringify({ ...per, [id]: { ...(per[id] || {}), ...p } }))
  return (
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="pacientes"/> Percepción del cliente</span></div>
      <CabezaGrupo t="En cada serie (taller)" ayuda="Lo que actives sale como una casilla más en cada serie del taller. Nunca es obligatorio."/>
      <Tabla cols={'6px minmax(200px,260px) 150px'} cabeceras={['Qué', 'En el taller']} ancho={440}>
        {ESFUERZOS.map(x => (<Fragment key={x.id}>
          <span style={{ alignSelf: 'stretch', background: '#8B9DA5', borderRadius: 3 }}/>
          <NombreDesc nombre={x.nombre} desc={x.ayuda}/>
          <SiNo v={esfuerzo.includes(x.id)} on={v => { if (v !== esfuerzo.includes(x.id)) togEsf(x.id) }}/>
        </Fragment>))}
      </Tabla>
      <div style={{ height: 16 }}/>
      <CabezaGrupo t="Al acabar la sesión" ayuda="Cómo ha sentido la sesión entera. En el taller sale debajo de «Sesión de hoy»; en la app, al terminar (lo podrá encender o apagar el cliente)."/>
      <Tabla cols={'6px minmax(220px,300px) 150px 150px'} cabeceras={['Qué', 'En el taller', 'En la app']} ancho={600}>
        {PREGUNTAS_SESION.map(x => { const c = per[x.id] || {}
          return (<Fragment key={x.id}>
            <span style={{ alignSelf: 'stretch', background: '#5A969E', borderRadius: 3 }}/>
            <NombreDesc nombre={x.nombre} desc={x.ayuda}/>
            <SiNo v={!!c.taller} on={v => ponPer(x.id, { taller: v })}/>
            <SiNo v={!!c.app} on={v => ponPer(x.id, { app: v })}/>
          </Fragment>) })}
      </Tabla>
      <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 8 }}>El esfuerzo de la sesión por los minutos que dura da la carga de la sesión, para ver cómo va la carga semana a semana.</div>
    </div>
  )
}
