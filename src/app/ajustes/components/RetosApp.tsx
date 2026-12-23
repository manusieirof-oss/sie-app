'use client'
import { useEffect, useState } from 'react'
import { Ic } from '@/lib/icons'
import { supabase } from '@/lib/supabase'

/* RETOS DE LA APP (Manu, 22 dic): cada entrenador prepara los suyos. Lo que se pone aquí es
   lo que el cliente ve en el tarjetón y en su «Info»; las sesiones las monta la app con la
   fase de cada semana (estímulo y zonas). Se guarda al momento (no con «Guardar cambios»). */
const CAPS: [string, string][] = [['res', 'Resistencia'], ['fres', 'Fuerza-resistencia'], ['hiper', 'Hipertrofia'], ['expl', 'Explosiva'], ['fuerza', 'Fuerza'], ['fmax', 'Fuerza máxima']]
const FIGS: [string, string][] = [['fuerza', 'Fuerza (barra)'], ['espalda', 'Core / espalda'], ['reto', 'Carrera / activo'], ['movilidad', 'Movilidad']]
const ZONAS: [string, string][] = [['todo', 'Todo el cuerpo'], ['pierna', 'Pierna'], ['gluteo', 'Glúteo'], ['core', 'Core'], ['espalda', 'Espalda'], ['pectoral', 'Pecho'], ['brazo', 'Brazos y hombro']]
const NUEVO = { titulo: 'Nuevo reto', subtitulo: '', entrenador: '', tipo: '', color1: '#173B40', color2: '#2E6E73', figura: 'fuerza', semanas: 4, duracion: '', por_semana: 3, minutos: 30,
  zonas: ['todo'], cardio: false, estructura: 'uno', estr: {}, objetivos: [], fases: [{ desde: 1, hasta: 4, texto: 'Base', cap: 'hiper' }], necesitas: '', activo: false, orden: 9 }

const etq: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)', display: 'block', marginBottom: 2 }
// Fuera del componente: si se crea dentro, cada letra rehace el campo y se pierde el foco.
function C({ t, children, w = '1 1 160px' }: { t: string, children: React.ReactNode, w?: string }) { return <label style={{ flex: w }}><span style={etq}>{t}</span>{children}</label> }

export default function RetosApp() {
  const [l, setL] = useState<any[] | null>(null)
  const [ed, setEd] = useState<any | null>(null)
  const [msg, setMsg] = useState('')
  const cargar = () => supabase.from('retos').select('*').order('orden').then(({ data, error }) => { if (error) setMsg('Falta ejecutar sql/app-84-retos.sql'); setL(data || []) })
  useEffect(() => { cargar() }, [])
  async function guardar() {
    const { id, creado, ...d } = ed
    const fila = { ...d, duracion: d.duracion || null, objetivos: (d.objetivos || []).filter((x: string) => x.trim()) }
    const { error } = id ? await supabase.from('retos').update(fila).eq('id', id) : await supabase.from('retos').insert(fila)
    setMsg(error ? 'No se ha podido guardar: ' + error.message : '✓ Guardado'); if (!error) { setEd(null); cargar() }
  }
  async function borrar() {
    if (!ed?.id || !confirm('¿Borrar este reto? Quien lo tenga activo lo perderá.')) return
    await supabase.from('retos').delete().eq('id', ed.id); setEd(null); cargar()
  }
  const inp: React.CSSProperties = { fontSize: 12.5, padding: '5px 7px' }
  return (
    <div className="card">
      <div className="card-title" style={{ justifyContent: 'space-between' }}>
        <span className="ct-l"><Ic name="fuerza"/> App de clientes · Retos</span>
        {!ed && <button className="btn btn-t btn-sm" onClick={() => setEd({ ...NUEVO })}>+ Nuevo reto</button>}
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 10 }}>Planes de varias semanas que el cliente activa desde la app. Cada entrenador prepara los suyos. Lo apagado no se ve en la app.</div>
      {msg && <div style={{ fontSize: 12, marginBottom: 8, color: msg.startsWith('✓') ? 'var(--ok, #2C8C5A)' : '#B03A2E' }}>{msg}</div>}
      {!ed && (l || []).map(r => <div key={r.id} onClick={() => setEd({ ...r, objetivos: r.objetivos || [], fases: r.fases || [] })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10, background: '#fff', boxShadow: '0 1px 5px rgba(38,40,37,.08)', marginBottom: 6, cursor: 'pointer', borderLeft: `6px solid ${r.color1}`, opacity: r.activo ? 1 : .55 }}>
        <b style={{ flex: 1, fontSize: 13 }}>{r.titulo}</b><span style={{ fontSize: 12, color: 'var(--gr)' }}>{r.entrenador || '—'} · {r.duracion || `${r.semanas} sem`} · {r.por_semana}/sem · {r.minutos} min{r.activo ? '' : ' · apagado'}</span></div>)}
      {ed && <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <C t="Título" w="2 1 220px"><input className="input" style={inp} value={ed.titulo} onChange={e => setEd({ ...ed, titulo: e.target.value })}/></C>
          <C t="Frase corta"><input className="input" style={inp} value={ed.subtitulo || ''} onChange={e => setEd({ ...ed, subtitulo: e.target.value })}/></C>
          <C t="Entrenador"><input className="input" style={inp} value={ed.entrenador || ''} onChange={e => setEd({ ...ed, entrenador: e.target.value })}/></C>
          <C t="Tipo (Fuerza, Combinado…)"><input className="input" style={inp} value={ed.tipo || ''} onChange={e => setEd({ ...ed, tipo: e.target.value })}/></C>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <C t="Semanas" w="0 1 80px"><input className="input" style={inp} type="number" value={ed.semanas} onChange={e => setEd({ ...ed, semanas: +e.target.value || 1 })}/></C>
          <C t="Duración a mostrar (opcional)" w="1 1 140px"><input className="input" style={inp} placeholder="p. ej. 30 días" value={ed.duracion || ''} onChange={e => setEd({ ...ed, duracion: e.target.value })}/></C>
          <C t="Sesiones/semana" w="0 1 100px"><input className="input" style={inp} type="number" value={ed.por_semana} onChange={e => setEd({ ...ed, por_semana: +e.target.value || 1 })}/></C>
          <C t="Minutos/sesión" w="0 1 100px"><input className="input" style={inp} type="number" value={ed.minutos} onChange={e => setEd({ ...ed, minutos: +e.target.value || 10 })}/></C>
          <C t="Figura" w="1 1 140px"><select className="input" style={inp} value={ed.figura} onChange={e => setEd({ ...ed, figura: e.target.value })}>{FIGS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></C>
          <C t="Colores" w="0 1 110px"><span style={{ display: 'flex', gap: 4 }}><input type="color" value={ed.color1} onChange={e => setEd({ ...ed, color1: e.target.value })}/><input type="color" value={ed.color2} onChange={e => setEd({ ...ed, color2: e.target.value })}/></span></C>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          <C t="Zonas" w="2 1 260px"><span style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{ZONAS.map(([k, t]) => { const on = (ed.zonas || []).includes(k); return <button key={k} type="button" className={`btn btn-sm ${on ? 'btn-p' : 'btn-t'}`}
            onClick={() => setEd({ ...ed, zonas: k === 'todo' ? ['todo'] : on ? ed.zonas.filter((z: string) => z !== k) : [...(ed.zonas || []).filter((z: string) => z !== 'todo'), k] })}>{t}</button> })}</span></C>
          <C t="Estructura" w="0 1 140px"><select className="input" style={inp} value={ed.estructura} onChange={e => setEd({ ...ed, estructura: e.target.value })}><option value="uno">Uno a uno</option><option value="circuito">Circuito</option><option value="superseries">Superseries</option></select></C>
          <label style={{ fontSize: 12.5, display: 'flex', gap: 5, alignItems: 'center' }}><input type="checkbox" checked={!!ed.cardio} onChange={e => setEd({ ...ed, cardio: e.target.checked })}/> Con cardio</label>
          <label style={{ fontSize: 12.5, display: 'flex', gap: 5, alignItems: 'center' }}><input type="checkbox" checked={!!ed.activo} onChange={e => setEd({ ...ed, activo: e.target.checked })}/> Visible en la app</label>
        </div>
        <C t="Qué vas a conseguir (uno por línea)" w="1 1 100%"><textarea className="input" style={{ ...inp, minHeight: 64 }} value={(ed.objetivos || []).join('\n')} onChange={e => setEd({ ...ed, objetivos: e.target.value.split('\n') })}/></C>
        <div><span style={etq}>Cómo está hecho (fases por semanas: el estímulo decide las series y repes de cada sesión)</span>
          {(ed.fases || []).map((f: any, k: number) => <div key={k} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12 }}>Semanas</span><input className="input" style={{ ...inp, width: 50 }} type="number" value={f.desde} onChange={e => setEd({ ...ed, fases: ed.fases.map((x: any, z: number) => z === k ? { ...x, desde: +e.target.value } : x) })}/>
            <span style={{ fontSize: 12 }}>a</span><input className="input" style={{ ...inp, width: 50 }} type="number" value={f.hasta} onChange={e => setEd({ ...ed, fases: ed.fases.map((x: any, z: number) => z === k ? { ...x, hasta: +e.target.value } : x) })}/>
            <input className="input" style={{ ...inp, flex: '1 1 200px' }} value={f.texto} placeholder="Qué se hace" onChange={e => setEd({ ...ed, fases: ed.fases.map((x: any, z: number) => z === k ? { ...x, texto: e.target.value } : x) })}/>
            <select className="input" style={{ ...inp, width: 150 }} value={f.cap || 'hiper'} onChange={e => setEd({ ...ed, fases: ed.fases.map((x: any, z: number) => z === k ? { ...x, cap: e.target.value } : x) })}>{CAPS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            <button className="btn btn-t btn-sm" onClick={() => setEd({ ...ed, fases: ed.fases.filter((_: any, z: number) => z !== k) })}>✕</button>
          </div>)}
          <button className="btn btn-t btn-sm" onClick={() => { const u = ed.fases[ed.fases.length - 1]; setEd({ ...ed, fases: [...(ed.fases || []), { desde: (u?.hasta || 0) + 1, hasta: (u?.hasta || 0) + 1, texto: '', cap: 'hiper' }] }) }}>+ Fase</button>
        </div>
        <C t="Necesitas (material)" w="1 1 100%"><input className="input" style={inp} value={ed.necesitas || ''} onChange={e => setEd({ ...ed, necesitas: e.target.value })}/></C>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-p" onClick={guardar}>Guardar reto</button>
          <button className="btn btn-t" onClick={() => setEd(null)}>Cancelar</button>
          {ed.id && <button className="btn btn-t" style={{ marginLeft: 'auto', color: '#B03A2E' }} onClick={borrar}>Borrar</button>}
        </div>
      </div>}
    </div>
  )
}
