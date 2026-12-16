'use client'
import ElegirCuando from '@/components/ElegirCuando'
import { Ic } from '@/lib/icons'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { hoyISO } from '@/lib/fechas'
import { ZONAS } from '@/lib/mapaTrabajo'
import { BloqueAlertas } from '@/app/taller/GestionCita'

// ---------------------------------------------------------------------------
// APUNTAR ALGO DE UN PACIENTE: LAS TRES COSAS, EN UN SITIO.
//
//   · ACTUALMENTE: lo temporal que cambia lo que puede hacer (puntos de un lunar, esguince).
//   · MOLESTIA: le molesta algo (rodilla, codo…). Sale como chapa ⚠ en el taller.
//   · NOTA PARA EL EQUIPO: todo lo demás que el equipo debe saber («viene con su hija»).
//
// Las tres salen en Novedades a todo el equipo, cada una con su icono (sql/app-48). Se usa
// en el taller (su tarjeta) y en la agenda (botón «Apuntar», por si avisan por WhatsApp).
// ---------------------------------------------------------------------------

export type QueApuntar = 'actual' | 'molestia' | 'nota'
const PESTANAS: [QueApuntar, string, string, string][] = [
  ['actual', 'Actualmente', 'Algo temporal que cambia lo que puede hacer', 'sie_actual'],
  ['molestia', 'Molestia', 'Le molesta algo: sale como chapa en el taller', 'sie_molestia'],
  ['nota', 'Nota para el equipo', 'Cualquier otra cosa que el equipo deba saber', 'sie_nota'],
]
const avisar = (pid: string) => window.dispatchEvent(new CustomEvent('sie-alertas', { detail: pid }))

async function miNombre(): Promise<string> {
  try {
    const { data: u } = await supabase.auth.getUser()
    if (!u?.user?.id) return ''
    const { data } = await supabase.from('perfiles').select('nombre').eq('user_id', u.user.id).maybeSingle()
    return String((data as any)?.nombre || '').trim()
  } catch { return '' }
}

/** Las tres pestañas para un paciente (o, sin paciente, primero se busca). */
export default function ApuntarPaciente({ pacienteId, inicial = 'actual', onHecho }: { pacienteId?: string | null, inicial?: QueApuntar, onHecho?: () => void }) {
  const [que, setQue] = useState<QueApuntar>(inicial)
  const [pac, setPac] = useState<{ id: string, nombre: string } | null>(null)
  const pid = pacienteId || pac?.id || null
  return (
    <div>
      {!pacienteId && <ElegirPaciente pac={pac} onElegir={setPac}/>}
      {pid && <>
        <div className="gc-chips" style={{ marginBottom: 6 }}>
          {PESTANAS.map(([k, t, , ic]) => <button key={k} className={que === k ? 'on' : ''} onClick={() => setQue(k)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Ic name={ic} size={13}/>{t}</button>)}
        </div>
        <div className="gc-nota" style={{ marginTop: 0, marginBottom: 8 }}>{PESTANAS.find(p => p[0] === que)?.[2]}. Sale en Novedades a todo el equipo.</div>
        {que === 'actual' && <BloqueAlertas key={pid} pacienteId={pid} onCambio={onHecho}/>}
        {que === 'molestia' && <AnadirMolestia key={pid} pacienteId={pid} onHecho={onHecho}/>}
        {que === 'nota' && <AnadirNota key={pid} pacienteId={pid} onHecho={onHecho}/>}
      </>}
    </div>
  )
}

/** Buscar al paciente por su nombre (desde la agenda, sin cita delante). */
function ElegirPaciente({ pac, onElegir }: { pac: { id: string, nombre: string } | null, onElegir: (p: { id: string, nombre: string } | null) => void }) {
  const [q, setQ] = useState('')
  const [lista, setLista] = useState<any[]>([])
  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) { setLista([]); return }
    const h = setTimeout(async () => {
      const { data } = await supabase.from('pacientes').select('id,nombre,apellidos,estado')
        .or(`nombre.ilike.%${t}%,apellidos.ilike.%${t}%`).in('estado', ['activo', 'pausa']).order('nombre').limit(12)
      setLista(data || [])
    }, 250)
    return () => clearTimeout(h)
  }, [q])
  if (pac) return (
    <div className="gc-alerta" style={{ marginBottom: 10 }}>
      <div style={{ flex: 1 }}><b>{pac.nombre}</b></div>
      <button onClick={() => { onElegir(null); setQ('') }}>Cambiar</button>
    </div>
  )
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="gc-lbl">¿De quién?</div>
      <input className="input" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Escribe su nombre…"
        style={{ width: '100%', fontSize: 13, boxSizing: 'border-box', marginBottom: 6 }}/>
      <div style={{ display: 'grid', gap: 3, maxHeight: 220, overflow: 'auto' }}>
        {lista.map(p => <button key={p.id} type="button" onClick={() => onElegir({ id: p.id, nombre: `${p.nombre || ''} ${p.apellidos || ''}`.trim() })}
          style={{ textAlign: 'left', fontFamily: 'inherit', fontSize: 13, padding: '6px 10px', borderRadius: 9, border: '1px solid var(--bd)', background: '#fff', cursor: 'pointer' }}>
          {p.nombre} {p.apellidos}{p.estado === 'pausa' ? <span style={{ color: 'var(--grl)', fontSize: 11.5 }}> · en pausa</span> : null}</button>)}
      </div>
    </div>
  )
}

/** UNA MOLESTIA NUEVA: de la biblioteca (o escrita), con su lado, EVA y lo que cuenta. */
function AnadirMolestia({ pacienteId, onHecho }: { pacienteId: string, onHecho?: () => void }) {
  const [cat, setCat] = useState<{ id: string, nombre: string, zona: string | null }[]>([])
  const [q, setQ] = useState('')
  const [elegida, setElegida] = useState<{ id: string | null, nombre: string, zona: string | null } | null>(null)
  const [lado, setLado] = useState<'izquierdo' | 'derecho' | 'bilateral' | null>(null)
  const [eva, setEva] = useState<number | null>(null)
  const [nota, setNota] = useState('')
  const [cuando, setCuando] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    supabase.from('molestias_biblioteca').select('*').eq('activo', true).order('nombre')
      .then(({ data }) => setCat((data || []).map((x: any) => ({ id: x.id, nombre: x.nombre, zona: x.zona || null }))))
  }, [])
  const n = (t: string) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const lista = q.trim() ? cat.filter(x => n(x.nombre).includes(n(q.trim())) || n(x.zona || '').includes(n(q.trim()))) : []
  const zEl = elegida?.zona ? ZONAS.find(z => z.n === elegida.zona) : null
  const dosLados = !zEl || (zEl.huesos.some((h: string) => h.endsWith('D')) && zEl.huesos.some((h: string) => h.endsWith('I')))
  async function guardar() {
    const m = elegida || (q.trim() ? { id: null, nombre: q.trim(), zona: null } : null)
    if (!m || ocupado) return
    setOcupado(true); setMsg('')
    const h = hoyISO(), dd = h.slice(8, 10) + '/' + h.slice(5, 7)
    const autor = await miNombre()
    const obs = nota.trim() ? `${dd} · ${nota.trim()}${autor ? ` (${autor.split(/\s+/)[0]})` : ''}` : null
    const fila: any = { paciente_id: pacienteId, zona: m.nombre, biblioteca_id: m.id, tipo: 'molestia', eva, lado: dosLados ? (lado || 'bilateral') : null, sensacion: cuando || null, observaciones: obs, activa: true }
    let { error } = await supabase.from('molestias').insert(fila)
    if (error && /biblioteca_id/.test(error.message)) { delete fila.biblioteca_id; ({ error } = await supabase.from('molestias').insert(fila)) }
    if (error) { setOcupado(false); setMsg('No se ha podido guardar: ' + error.message); return }
    const ladoTxt = fila.lado && fila.lado !== 'bilateral' ? ' ' + fila.lado : ''
    await supabase.from('eventos_paciente').insert({ paciente_id: pacienteId, tipo: 'molestia',
      titulo: `Molestia: ${m.nombre}${ladoTxt}${eva != null ? ` (EVA ${eva}/10)` : ''}`, descripcion: nota.trim() || null, fecha: h })
    setOcupado(false); setElegida(null); setQ(''); setLado(null); setEva(null); setNota(''); setCuando(''); setMsg('✓ Molestia apuntada')
    avisar(pacienteId); onHecho?.()
  }
  const chip = (on: boolean): any => ({ fontFamily: 'inherit', fontSize: 12, padding: '3px 9px', borderRadius: 99, cursor: 'pointer',
    border: `1px solid ${on ? 'var(--g)' : 'var(--bd)'}`, background: on ? 'var(--g)' : 'var(--w)', color: on ? '#fff' : 'var(--gr)' })
  return (
    <div>
      {elegida ? (
        <div className="gc-alerta afecta" style={{ marginBottom: 6 }}>
          <div style={{ flex: 1 }}><b>{elegida.nombre}</b>{elegida.zona ? <span style={{ color: 'var(--grl)', fontSize: 11.5 }}> · {elegida.zona}</span> : null}</div>
          <button onClick={() => setElegida(null)}>Cambiar</button>
        </div>
      ) : <>
        <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Qué le molesta: rodilla, codo, lumbar…"
          style={{ width: '100%', fontSize: 13, boxSizing: 'border-box', marginBottom: 6 }}/>
        {q.trim() && <div style={{ maxHeight: 160, overflow: 'auto', display: 'grid', gap: 3, marginBottom: 6 }}>
          {lista.slice(0, 25).map(x => <button key={x.id} type="button" onClick={() => setElegida(x)}
            style={{ textAlign: 'left', fontFamily: 'inherit', fontSize: 13, padding: '6px 10px', borderRadius: 9, border: '1px solid var(--bd)', background: '#fff', cursor: 'pointer' }}>
            {x.nombre}{x.zona ? <span style={{ color: 'var(--grl)', fontSize: 11.5 }}> · {x.zona}</span> : null}</button>)}
          {!lista.length && <div className="gc-nota" style={{ marginTop: 0 }}>No está en la biblioteca: se apunta tal cual lo has escrito.</div>}
        </div>}
      </>}
      {dosLados && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
        {([['izquierdo', 'Izquierda'], ['derecho', 'Derecha'], ['bilateral', 'Las dos']] as const).map(([k, t]) =>
          <button key={k} type="button" style={chip((lado || 'bilateral') === k)} onClick={() => setLado(k)}>{t}</button>)}
      </div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 6, alignItems: 'center' }}>
        <span style={{ fontSize: 11.5, color: 'var(--grl)', marginRight: 2 }}>EVA</span>
        {Array.from({ length: 11 }, (_, k) => <button key={k} type="button" style={{ ...chip(eva === k), padding: '2px 7px' }} onClick={() => setEva(eva === k ? null : k)}>{k}</button>)}
      </div>
      <div style={{ marginBottom: 6 }}><ElegirCuando valor={cuando} onCambio={setCuando}/></div>
      <textarea className="input" value={nota} onChange={e => setNota(e.target.value)} placeholder="Qué te ha contado: cuándo le molesta, desde cuándo… (opcional)"
        style={{ width: '100%', minHeight: 54, fontSize: 13, boxSizing: 'border-box' }}/>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
        <button className="btn btn-p btn-sm" disabled={ocupado || (!elegida && !q.trim())} onClick={guardar}>Apuntar molestia</button>
      </div>
      {msg && <div className={msg.startsWith('✓') ? 'gc-nota' : 'gc-error'}>{msg}</div>}
    </div>
  )
}

/** NOTA PARA EL EQUIPO: se escribe y sale en Novedades a todos y, unos días, en el taller. */
function AnadirNota({ pacienteId, onHecho }: { pacienteId: string, onHecho?: () => void }) {
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  async function guardar() {
    if (!texto.trim() || ocupado) return
    setOcupado(true); setMsg('')
    const autor = await miNombre()
    const { error } = await supabase.from('eventos_paciente').insert({ paciente_id: pacienteId, tipo: 'nota',
      titulo: autor ? `Nota de ${autor.split(/\s+/)[0]} para el equipo` : 'Nota para el equipo', descripcion: texto.trim(), fecha: hoyISO() })
    setOcupado(false)
    if (error) { setMsg('No se ha podido guardar: ' + error.message); return }
    setTexto(''); setMsg('✓ Nota guardada: ya la ve todo el equipo en Novedades')
    avisar(pacienteId); onHecho?.()
  }
  return (
    <div>
      <textarea className="input" autoFocus value={texto} onChange={e => setTexto(e.target.value)} placeholder="Lo que el equipo debe saber: «el jueves viene con su hija», «pagará el bono el viernes»…"
        style={{ width: '100%', minHeight: 80, fontSize: 13, boxSizing: 'border-box' }}/>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
        <button className="btn btn-p btn-sm" disabled={ocupado || !texto.trim()} onClick={guardar}>Guardar nota</button>
      </div>
      <div className="gc-nota">Queda en su historial; en el taller se ve 7 días en «Su salud», en la fila de Notas.</div>
      {msg && <div className={msg.startsWith('✓') ? 'gc-nota' : 'gc-error'}>{msg}</div>}
    </div>
  )
}
