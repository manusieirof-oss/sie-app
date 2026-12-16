'use client'
import { esDeApp, limpiarApp } from '@/lib/actualmente'
import { seguirMolestia, estadoPatologia } from '@/lib/alertas'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import Flotante from './Flotante'

// ---------------------------------------------------------------------------
// LO QUE HAY QUE SABER DE ESTE PACIENTE, EN LA CABECERA
//
// El detalle se abria EN LINEA, al lado de los iconos, asi que al pulsar uno
// se ensanchaba la fila y se movia el taller entero. Ahora flota anclado al
// icono y nada se mueve.
//
// Y los objetivos no llevan icono generico: llevan su moneda, la misma esfera
// que en la ficha, porque es asi como se reconocen.
// ---------------------------------------------------------------------------

type Grupo = { k: string, icon: string, label: string, items: any[], color: string }

/** La misma esfera que en la ficha: con su foto si la tiene, y si no la inicial. */
function Bola({ o, tam = 34 }: { o: any, tam?: number }) {
  const base: any = { width: tam, height: tam, borderRadius: '50%', flexShrink: 0,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    border: '2px solid var(--w)', boxShadow: '0 2px 6px rgba(38,40,37,.25)' }
  if (o?.imagen_url) {
    return (
      <span title={o?.nombre} style={{ ...base, background: 'var(--bl)' }}>
        <img src={o.imagen_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
      </span>
    )
  }
  return (
    <span title={o?.nombre} style={{ ...base,
      fontSize: tam > 26 ? 14 : 11, color: '#fff', textShadow: '0 1px 2px #23474D',
      background: 'radial-gradient(circle at 33% 28%, #fff 0%, #A8CDD1 20%, #3E7179 58%, #23474D 100%)',
      boxShadow: 'inset -3px -5px 9px rgba(35,71,77,.33), 0 2px 6px rgba(38,40,37,.25)' }}>
      {String(o?.nombre || '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

function Boton({ g, abierto, onPulsar }: { g: Grupo, abierto: boolean, onPulsar: () => void }) {
  const ancla = useRef<HTMLSpanElement>(null)
  return (
    <>
      <span ref={ancla} onClick={onPulsar} title={g.label}
        style={{ width: 38, height: 38, borderRadius: '50%', cursor: 'pointer', flexShrink: 0,
          background: abierto ? g.color : 'var(--w)', color: abierto ? '#fff' : g.color,
          border: '2px solid ' + g.color, display: 'inline-flex', alignItems: 'center',
          justifyContent: 'center', fontSize: 9, fontWeight: 600, position: 'relative' }}>
        <Ic name={g.icon} size={17}/>
        <span style={{ position: 'absolute', top: -4, right: -4, minWidth: 17, height: 17,
          borderRadius: '50%', background: g.color, color: '#fff', fontSize: 10, fontWeight: 600,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px',
          border: '2px solid var(--w)' }}>{g.items.length}</span>
      </span>
      <Flotante abierto={abierto} ancla={ancla} onCerrar={onPulsar} ancho={272}>
        <div style={{ fontSize: 8, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase',
          letterSpacing: .4, marginBottom: 6 }}>{g.label}</div>
        {g.items.map((it: any, i: number) => (
          <div key={i} style={{ fontSize: 12, color: 'var(--n)', padding: '4px 0', lineHeight: 1.45 }}>
            · {esDeApp(it) ? <>{limpiarApp(it.descripcion || it.observaciones)} <span style={{ color: 'var(--gr)' }}>· 📱 desde la app</span></> : <>{it.nombre || it.titulo || it.texto || it.descripcion || '—'}
            {it.zona && <span style={{ color: 'var(--grl)' }}> · {it.zona}</span>}</>}
          </div>
        ))}
      </Flotante>
    </>
  )
}

/**
 * `que`: 'objetivos' solo las bolas de los objetivos (van en la píldora de la sesión),
 * 'contexto' solo patologías, molestias y alertas, 'todo' las dos cosas, 'lista' los
 * objetivos con su nombre, uno por línea.
 */
export default function IconosContexto({ ctx = {}, sesionId, que = 'todo', tam = 34 }: any) {
  const [abierto, setAbierto] = useState('')
  const [verObjs, setVerObjs] = useState(false)
  const anclaObjs = useRef<HTMLSpanElement>(null)
  /* Los objetivos se leen AQUI y no se reciben hechos: venian de una cache por
     sesion que se quedaba con el valor de antes de tocar la sesion, y entonces
     no salia nada sin saber por que. */
  const [objetivos, setObjetivos] = useState<any[]>([])

  useEffect(() => {
    let vivo = true
    if (!sesionId || que === 'contexto') { setObjetivos([]); return }
    ;(async () => {
      const { data: rel } = await supabase.from('sesiones_objetivos')
        .select('objetivo_id').eq('sesion_id', sesionId)
      const ids = (rel || []).map((r: any) => r.objetivo_id).filter(Boolean)
      if (ids.length === 0) { if (vivo) setObjetivos([]); return }
      const { data } = await supabase.from('objetivos').select('id,nombre,imagen_url').in('id', ids)
      if (vivo) setObjetivos(data || [])
    })()
    return () => { vivo = false }
  }, [sesionId, que])

  const grupos: Grupo[] = que === 'objetivos' ? [] : [
    { k: 'patologias', icon: 'patologia', label: 'Patologías', items: ctx.patologias || [], color: 'var(--red)' },
    { k: 'molestias', icon: 'molestia', label: 'Molestias', items: ctx.molestias || [], color: 'var(--amb)' },
    { k: 'alertas', icon: 'alerta', label: 'Alertas', items: ctx.alertas || [], color: 'var(--red)' },
  ].filter(g => g.items.length > 0)

  // 'lista': los objetivos uno debajo de otro, con su nombre (para el velo de la cita).
  if (que === 'lista') {
    if (objetivos.length === 0) return <div style={{ fontSize: 12, color: 'var(--grl)' }}>Sin objetivos enlazados.</div>
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {objetivos.map((o: any, i: number) => (
          <div key={o.id || i} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Bola o={o} tam={24}/><span style={{ fontSize: 12.5, color: 'var(--n)' }}>{o.nombre}</span>
          </div>
        ))}
      </div>
    )
  }
  const verObjetivos = que !== 'contexto'
  if (grupos.length === 0 && (!verObjetivos || objetivos.length === 0)) return null

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
      {verObjetivos && objetivos.length > 0 && (
        <span ref={anclaObjs} onClick={() => setVerObjs(v => v === false)}
          title="Objetivos de la sesión"
          style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
          {objetivos.slice(0, 3).map((o: any, i: number) => (
            <span key={o.id || i} style={{ marginLeft: i === 0 ? 0 : -Math.round(tam / 3) }}><Bola o={o} tam={tam}/></span>
          ))}
          {objetivos.length > 3 && (
            <span style={{ marginLeft: 5, fontSize: 11, color: 'var(--gr)' }}>+{objetivos.length - 3}</span>
          )}
        </span>
      )}
      <Flotante abierto={verObjs} ancla={anclaObjs} onCerrar={() => setVerObjs(false)} ancho={272}>
        <div style={{ fontSize: 8, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase',
          letterSpacing: .4, marginBottom: 7 }}>Objetivos de la sesión</div>
        {objetivos.map((o: any, i: number) => (
          <div key={o.id || i} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '4px 0' }}>
            <Bola o={o} tam={26}/>
            <span style={{ fontSize: 12.5 }}>{o.nombre}</span>
          </div>
        ))}
      </Flotante>

      {grupos.map(g => (
        <Boton key={g.k} g={g} abierto={abierto === g.k}
          onPulsar={() => setAbierto(a => a === g.k ? '' : g.k)}/>
      ))}
    </div>
  )
}

/**
 * SUS MOLESTIAS Y PATOLOGÍAS, EN PEQUEÑO Y CON DÓNDE. Antes salía «MOLESTIA · Codo»,
 * «MOLESTIA · Otros»… en grande, que no decía nada, y lo de «Actualmente» salía otra vez
 * como «Alerta» (ya está arriba de su tarjeta). Ahora cada cosa es una chapa con su icono
 * (⚠ molestia, ✚ patología) y dónde está («Codo dcho»); al tocarla se abre lo que hay
 * apuntado: desde cuándo, EVA, cuándo aparece y las notas (también las de la revaloración).
 */
const LADO_CORTO: Record<string, string> = { derecho: 'dcho', izquierdo: 'izdo', bilateral: 'ambos' }
const fechaCorta = (f?: string | null) => f ? String(f).slice(0, 10).split('-').reverse().slice(0, 2).join('/') + '/' + String(f).slice(2, 4) : ''
function nombreChapa(it: any, esMol: boolean) {
  const generico = /^(otros?|otra|general|varios)$/i.test(String(it.zona || '').trim())
  let base = esMol
    ? (esDeApp(it) ? limpiarApp(it.descripcion || it.observaciones) : (!generico && it.zona) || String(it.observaciones || '').split('\n')[0] || it.zona || 'Molestia')
    : (it.nombre || it.zona || 'Patología')
  base = String(base).trim()
  // TODO EN MAYÚSCULAS («SIGNOS NEURÓGENOS…»): se pasa a normal para que no grite.
  if (base.length > 6 && base === base.toUpperCase()) base = base.charAt(0) + base.slice(1).toLowerCase()
  if (base.length > 38) base = base.slice(0, 36) + '…'
  const lado = LADO_CORTO[String(it.lado || '').toLowerCase()]
  return lado && lado !== 'ambos' ? `${base} ${lado}` : base
}
function Chapa({ it, esMol }: { it: any, esMol: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const ancla = useRef<HTMLButtonElement>(null)
  const color = esMol ? '#7A5800' : 'var(--red)', fondo = esMol ? 'var(--ambl)' : 'var(--redl)'
  const tipoMol: Record<string, string> = { molestia: 'Molestia', dolor_agudo: 'Dolor agudo', dolor_cronico: 'Dolor crónico', rigidez: 'Rigidez' }
  const estPat: Record<string, string> = { activa: 'Activa', cronica: 'Crónica', resuelta: 'Resuelta' }
  const filas: [string, any][] = esMol ? [
    ['Qué', [tipoMol[it.tipo] || null, it.zona].filter(Boolean).join(' · ')],
    ['Lado', it.lado], ['EVA', it.eva != null ? `${it.eva}/10` : null], ['Cuándo aparece', it.sensacion],
    ['Desde', fechaCorta(it.created_at)],
  ] : [
    ['Estado', estPat[it.estado] || it.estado], ['Zona', it.zona], ['Lado', it.lado && it.lado !== 'no_aplica' ? it.lado : null],
    ['Vértebras', Array.isArray(it.vertebras) && it.vertebras.length ? it.vertebras.join(', ') : null], ['Desde', fechaCorta(it.created_at)],
  ]
  const notas = String((esMol ? it.observaciones : it.descripcion) || '').trim()
  return <>
    <button ref={ancla} type="button" onClick={() => setAbierto(a => !a)} title="Tocar para ver lo apuntado"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'inherit', fontSize: 12, lineHeight: 1.2, padding: '3px 9px',
        borderRadius: 99, border: `1px solid ${abierto ? color : 'transparent'}`, background: fondo, color: 'var(--n)', cursor: 'pointer' }}>
      <span style={{ color, display: 'inline-flex' }}><Ic name={esMol ? 'sie_molestia' : 'sie_patologia'} size={13}/></span>{nombreChapa(it, esMol)}
      {esMol && it.eva != null && <span style={{ color, fontSize: 10.5, fontWeight: 600 }}>{it.eva}</span>}
    </button>
    <Flotante abierto={abierto} ancla={ancla} onCerrar={() => setAbierto(false)} ancho={290}>
      <div style={{ fontSize: 9, fontWeight: 600, color, textTransform: 'uppercase', letterSpacing: .4, marginBottom: 6 }}>{esMol ? 'Molestia' : 'Patología'}{esDeApp(it) ? ' · 📱 desde la app' : ''}</div>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{esMol ? (it.zona || 'Molestia') : (it.nombre || 'Patología')}</div>
      {filas.filter(([, v]) => v != null && String(v).trim() !== '').map(([k, v]) => (
        <div key={k} style={{ fontSize: 12, display: 'flex', gap: 6, marginBottom: 2 }}><span style={{ color: 'var(--grl)', minWidth: 92 }}>{k}</span><span>{String(v)}</span></div>
      ))}
      {notas && <div style={{ fontSize: 12, color: 'var(--gr)', whiteSpace: 'pre-wrap', marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--bd)', maxHeight: 180, overflow: 'auto', lineHeight: 1.45 }}>{esDeApp(it) ? limpiarApp(notas) : notas}</div>}
      {esMol && it.id && <ActualizarMolestia m={it} onHecho={() => setAbierto(false)}/>}
      {!esMol && it.id && <EstadoPatologia pt={it} onHecho={() => setAbierto(false)}/>}
    </Flotante>
  </>
}
/** CÓMO VA HOY (desde el taller): mejor, igual, peor o ya no le molesta, su EVA y una nota.
    Queda en sus observaciones con la fecha y en su historial (lib/alertas, seguirMolestia). */
/** 📝 NOTA PARA EL EQUIPO (7 días): al tocar se lee entera, con quién y cuándo. */
function ChapaNota({ n }: { n: any }) {
  const [abierto, setAbierto] = useState(false)
  const ancla = useRef<HTMLButtonElement>(null)
  const t = String(n.descripcion || '').trim()
  return <>
    <button ref={ancla} type="button" onClick={() => setAbierto(a => !a)} title="Nota para el equipo · tocar para leer"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'inherit', fontSize: 12, lineHeight: 1.2, padding: '3px 9px',
        borderRadius: 99, border: `1px solid ${abierto ? '#2F5D8A' : 'transparent'}`, background: '#E8F0FB', color: 'var(--n)', cursor: 'pointer', maxWidth: 260 }}>
      <span style={{ color: '#2F5D8A', display: 'inline-flex' }}><Ic name="sie_nota" size={13}/></span><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.length > 34 ? t.slice(0, 32) + '…' : t}</span>
    </button>
    <Flotante abierto={abierto} ancla={ancla} onCerrar={() => setAbierto(false)} ancho={290}>
      <div style={{ fontSize: 9, fontWeight: 600, color: '#2F5D8A', textTransform: 'uppercase', letterSpacing: .4, marginBottom: 6 }}>{n.titulo || 'Nota para el equipo'} · {fechaCorta(n.fecha)}</div>
      <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>{t}</div>
    </Flotante>
  </>
}
/** ACTIVA, CRÓNICA O YA NO (resuelta) desde el taller: lo resuelto deja de salir y de avisar. */
function EstadoPatologia({ pt, onHecho }: { pt: any, onHecho: () => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  async function poner(e: 'activa' | 'cronica' | 'resuelta') {
    if (e === 'resuelta' && !confirm(`¿Dar «${pt.nombre}» por resuelta? Deja de salir y de avisar en el taller (queda en su historial).`)) return
    setOcupado(true); setMsg('')
    const r = await estadoPatologia(pt, e)
    setOcupado(false)
    if (!r.ok) { setMsg('No se ha podido guardar: ' + r.error); return }
    window.dispatchEvent(new CustomEvent('sie-alertas', { detail: pt.paciente_id }))
    onHecho()
  }
  const b = (on: boolean): any => ({ fontFamily: 'inherit', fontSize: 11.5, padding: '3px 10px', borderRadius: 99, cursor: on ? 'default' : 'pointer',
    border: `1px solid ${on ? 'var(--g)' : 'var(--bd)'}`, background: on ? 'var(--g)' : 'var(--w)', color: on ? '#fff' : 'var(--gr)' })
  return (
    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--bd)' }}>
      <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase', letterSpacing: .4, marginBottom: 5 }}>Estado</div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        <button type="button" disabled={ocupado} style={b(pt.estado === 'activa')} onClick={() => poner('activa')}>Activa</button>
        <button type="button" disabled={ocupado} style={b(pt.estado === 'cronica')} onClick={() => poner('cronica')}>Crónica</button>
        <button type="button" disabled={ocupado} style={b(false)} onClick={() => poner('resuelta')}>Ya no (resuelta)</button>
      </div>
      {msg && <div style={{ fontSize: 11.5, color: 'var(--red)', marginTop: 4 }}>{msg}</div>}
    </div>
  )
}
function ActualizarMolestia({ m, onHecho }: { m: any, onHecho: () => void }) {
  const [como, setComo] = useState<'mejor' | 'igual' | 'peor' | 'curada' | null>(null)
  const [eva, setEva] = useState<number | null>(null)
  const [nota, setNota] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  const OPC: [typeof como, string][] = [['mejor', 'Mejor'], ['igual', 'Igual'], ['peor', 'Peor'], ['curada', 'Ya no le molesta']]
  async function guardar() {
    setOcupado(true); setMsg('')
    const r = await seguirMolestia(m, { como, eva, nota })
    setOcupado(false)
    if (!r.ok) { setMsg('No se ha podido guardar: ' + r.error); return }
    window.dispatchEvent(new CustomEvent('sie-alertas', { detail: m.paciente_id }))
    onHecho()
  }
  const chip = (on: boolean): any => ({ fontFamily: 'inherit', fontSize: 11.5, padding: '3px 9px', borderRadius: 99, cursor: 'pointer',
    border: `1px solid ${on ? 'var(--g)' : 'var(--bd)'}`, background: on ? 'var(--g)' : 'var(--w)', color: on ? '#fff' : 'var(--gr)' })
  return (
    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--bd)' }}>
      <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase', letterSpacing: .4, marginBottom: 5 }}>Cómo va hoy</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
        {OPC.map(([k, t]) => <button key={String(k)} type="button" style={chip(como === k)} onClick={() => setComo(como === k ? null : k)}>{t}</button>)}
      </div>
      {como !== 'curada' && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 6, alignItems: 'center' }}>
        <span style={{ fontSize: 11, color: 'var(--grl)', marginRight: 2 }}>EVA</span>
        {Array.from({ length: 11 }, (_, n) => <button key={n} type="button" style={{ ...chip(eva === n), padding: '2px 6px' }} onClick={() => setEva(eva === n ? null : n)}>{n}</button>)}
      </div>}
      <textarea className="input" value={nota} onChange={e => setNota(e.target.value)} placeholder="Qué te ha contado (opcional)"
        style={{ width: '100%', minHeight: 44, fontSize: 12, boxSizing: 'border-box' }}/>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 5 }}>
        <button type="button" className="btn btn-p btn-sm" disabled={ocupado || (!como && eva == null && !nota.trim())} onClick={guardar}>Guardar</button>
      </div>
      {msg && <div style={{ fontSize: 11.5, color: 'var(--red)', marginTop: 4 }}>{msg}</div>}
    </div>
  )
}
export function TextoContexto({ ctx = {} }: { ctx?: any }) {
  const pats: any[] = (ctx.patologias || []).filter((x: any) => x.estado !== 'resuelta')
  const mols: any[] = ctx.molestias || []
  const notas: any[] = ctx.notas || []
  if (!pats.length && !mols.length && !notas.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
      {notas.map((n: any, i: number) => <ChapaNota key={'n' + (n.id || i)} n={n}/>)}
      {mols.map((it: any, i: number) => <Chapa key={'m' + (it.id || i)} it={it} esMol/>)}
      {pats.map((it: any, i: number) => <Chapa key={'p' + (it.id || i)} it={it} esMol={false}/>)}
    </div>
  )
}

/* ── CABECERA ORDENADA DEL TALLER (ClaseEnCurso) ─────────────────────────────────────── */

export const CSS_CABECERA = `
.taller-cab{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:12px;margin-bottom:12px;clear:both}
@media (max-width:900px){.taller-cab{grid-template-columns:1fr}}
.tc-caja{background:var(--w);border:1px solid var(--bd);border-radius:12px;padding:10px 12px;min-width:0}
.tc-tit{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.tc-tit b{font-size:11px;letter-spacing:.5px;text-transform:uppercase;color:var(--grl);font-weight:600}
.tc-n{font-size:11.5px;color:var(--grl)}
.tc-fila{display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px dashed var(--bd)}
.tc-fila:first-of-type{border-top:0}
.tc-lbl{width:88px;flex:none;font-size:11.5px;color:var(--grl);padding-top:4px}
`

const pats = (ctx: any) => (ctx?.patologias || []).filter((x: any) => x.estado !== 'resuelta')
export const haySalud = (ctx: any) => !!((ctx?.molestias || []).length || pats(ctx).length || (ctx?.notas || []).length)
/** «1 actualmente · 1 molestia · 4 patologías». */
export function resumenSalud(actual: any[], ctx: any) {
  const p = (n: number, a: string, b: string) => n ? `${n} ${n === 1 ? a : b}` : ''
  const t = [p(actual.length, 'actualmente', 'actualmente'), p((ctx?.molestias || []).length, 'molestia', 'molestias'),
    p(pats(ctx).length, 'patología', 'patologías'), p((ctx?.notas || []).length, 'nota', 'notas')].filter(Boolean).join(' · ')
  return t ? '· ' + t : ''
}
/** Molestias, patologías y notas, cada cosa en su fila (las vacías no salen). */
export function FilasSalud({ ctx = {} }: { ctx?: any }) {
  const mols: any[] = ctx.molestias || [], ps: any[] = pats(ctx), notas: any[] = ctx.notas || []
  const fila = (lbl: string, hijos: any) => <div className="tc-fila"><span className="tc-lbl">{lbl}</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, flex: 1, minWidth: 0 }}>{hijos}</div></div>
  return <>
    {mols.length > 0 && fila('Molestias', mols.map((it: any, i: number) => <Chapa key={'m' + (it.id || i)} it={it} esMol/>))}
    {ps.length > 0 && fila('Patologías', ps.map((it: any, i: number) => <Chapa key={'p' + (it.id || i)} it={it} esMol={false}/>))}
    {notas.length > 0 && fila('Notas', notas.map((n: any, i: number) => <ChapaNota key={'n' + (n.id || i)} n={n}/>))}
  </>
}
/** UN SOLO «＋ APUNTAR» con las tres cosas dentro. */
export function MenuApuntar({ onElegir }: { onElegir: (k: 'actual' | 'molestia' | 'nota') => void }) {
  const [abierto, setAbierto] = useState(false)
  const ancla = useRef<HTMLButtonElement>(null)
  const OPC: ['actual' | 'molestia' | 'nota', string, string, string, string][] = [
    ['actual', 'sie_actual', 'Actualmente', 'Algo temporal que cambia lo que puede hacer', '#FFF1CC'],
    ['molestia', 'sie_molestia', 'Molestia', 'Le molesta algo', '#FFE9B8'],
    ['nota', 'sie_nota', 'Nota para el equipo', 'Cualquier otra cosa que deba saber el equipo', '#E3EDFA'],
  ]
  return <span style={{ marginLeft: 'auto' }}>
    <button ref={ancla} type="button" className="btn btn-p btn-sm" onClick={() => setAbierto(a => !a)}>＋ Apuntar ▾</button>
    <Flotante abierto={abierto} ancla={ancla} onCerrar={() => setAbierto(false)} ancho={270}>
      {OPC.map(([k, ic, t, ay, f]) => (
        <button key={k} type="button" onClick={() => { setAbierto(false); onElegir(k) }}
          style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', fontFamily: 'inherit', padding: '7px 8px', border: 0, borderRadius: 8, background: 'transparent', cursor: 'pointer' }}>
          <span style={{ width: 26, height: 26, borderRadius: 8, background: f, display: 'grid', placeItems: 'center', color: 'var(--n)', flex: 'none' }}><Ic name={ic} size={15}/></span>
          <span><span style={{ fontSize: 13, color: 'var(--n)', display: 'block' }}>{t}</span><span style={{ fontSize: 11, color: 'var(--grl)' }}>{ay}</span></span>
        </button>))}
    </Flotante>
  </span>
}
