'use client'
import { Ic } from '@/lib/icons'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useNivel } from '@/lib/permisos'
import { Escribir, cuando } from '@/components/EscribirCliente'

// ---------------------------------------------------------------------------
// NOVEDADES: lo que los clientes hacen desde su app (no pueden venir, avisan de una
// molestia, cuentan cómo están, se miden con la cámara, entrenan o no su entreno de
// casa, escriben). Entra solo (sql/app-34, 35).
// «VISTO» ES DE CADA UNO (sql/app-37): todo el equipo tiene que ir viendo lo que pasa en
// el centro; al marcarlo, solo desaparece para quien lo marca.
// RESPONDER es de dirección y encargada (nivel 5). Lo respondido se ve en la novedad
// («Sara ha respondido: …») para que nadie conteste dos veces lo mismo.
// LO DEL EQUIPO (sql/app-46): molestias, patologías, alertas, momento, cambios de sesión,
// anamnesis y valoraciones que alguien marca en el programa, con quién lo marcó. A quien
// lo marca no le sale pendiente. No se responde desde aquí: no lo ha escrito el cliente.
// ---------------------------------------------------------------------------

const TIPOS: Record<string, { ico: string, fondo: string, icn?: string }> = {
  cita: { ico: '✖', fondo: '#FDE7E5' },
  entreno: { ico: '🏠', fondo: '#E7F2EC' },
  entreno_no: { ico: '✕', fondo: '#FDE7E5' },
  medida: { ico: '📷', fondo: '#EBF4F5' },
  molestia: { ico: '⚠', fondo: '#FFF4D9' },
  como: { ico: '↗', fondo: '#FFF4D9' },
  mensaje: { ico: '💬', fondo: '#F0EAF6' },
  esfuerzo: { ico: '💪', fondo: '#EBF4F5' },
  // Lo que apunta el equipo en el programa (sql/app-46).
  eq_molestia: { ico: '⚠', fondo: '#FFF4D9', icn: 'sie_molestia' },
  eq_patologia: { ico: '✚', fondo: '#FDE7E5', icn: 'sie_patologia' },
  eq_alerta: { ico: '⏱', fondo: '#FFF1CC', icn: 'sie_actual' },
  eq_nota: { ico: '📝', fondo: '#E8F0FB', icn: 'sie_nota' },
  eq_sesion: { ico: '✎', fondo: '#EBF4F5' },
  eq_valoracion: { ico: '📋', fondo: '#E7F2EC' },
}
const FILTROS = [
  { k: 'cita', t: 'Citas' }, { k: 'entreno', t: 'Entrenos' }, { k: 'medida', t: 'Medidas' },
  { k: 'molestia', t: 'Molestias' }, { k: 'mensaje', t: 'Mensajes' },
  // Lo del equipo, en las tres cosas que se apuntan (y lo demás: sesiones y valoraciones).
  { k: 'actual', t: 'Actualmente' }, { k: 'salud', t: 'Molestias y patologías' }, { k: 'nota', t: 'Notas' }, { k: 'equipo', t: 'Sesiones y valoraciones' },
]
const grupo = (tipo: string) => tipo === 'eq_alerta' ? 'actual' : tipo === 'eq_molestia' || tipo === 'eq_patologia' ? 'salud' : tipo === 'eq_nota' ? 'nota' : tipo?.startsWith('eq_') ? 'equipo' : tipo === 'como' ? 'molestia' : tipo === 'entreno_no' || tipo === 'esfuerzo' ? 'entreno' : tipo
const primero = (n: string) => (n || '').trim().split(/\s+/)[0] || 'Alguien'

export default function NovedadesPage() {
  const nivel = useNivel()
  const responde = nivel >= 5
  const [items, setItems] = useState<any[] | null>(null)
  const [vistos, setVistos] = useState<any[] | null>(null)
  const [filtro, setFiltro] = useState<string>('')        // '' = pendientes de todo · 'vistos'
  const [error, setError] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)   // id de la novedad con la caja de escribir

  async function cargar() {
    const { data, error } = await supabase.rpc('novedades_lista', { vistas: false })
    if (error) setError('No se pueden leer las novedades: ' + error.message + ' (¿falta ejecutar sql/app-37-novedades-por-persona.sql?)')
    setItems((data as any[]) || [])
  }
  async function cargarVistos() {
    const { data } = await supabase.rpc('novedades_lista', { vistas: true })
    setVistos((data as any[]) || [])
  }
  useEffect(() => { cargar() }, [])
  useEffect(() => { if (filtro === 'vistos' && !vistos) cargarVistos() }, [filtro]) // eslint-disable-line react-hooks/exhaustive-deps

  async function marcar(ids: string[]) {
    if (!ids.length) return
    setItems(xs => (xs || []).filter(x => !ids.includes(x.id)))
    await supabase.rpc('novedades_ver', { ids })
    setVistos(null); window.dispatchEvent(new Event('sie-novedades'))
  }
  async function reabrir(id: string) {
    await supabase.rpc('novedades_no_ver', { nid: id })
    setVistos(v => (v || []).filter(x => x.id !== id)); cargar(); window.dispatchEvent(new Event('sie-novedades'))
  }

  const pend = items || []
  const lista = filtro === 'vistos' ? (vistos || []) : filtro ? pend.filter(x => grupo(x.tipo) === filtro) : pend
  return (
    <div style={{ maxWidth: 820, margin: '0 auto', padding: '6px 0 40px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Novedades</h2>
      <div style={{ fontSize: 13, color: 'var(--gr)', marginBottom: 14 }}>Lo que los clientes hacen desde su app y lo que el equipo apunta en el programa. Cada uno marca lo que ya ha visto: solo desaparece para ti.{responde ? '' : ' Responder es de dirección y encargada.'}</div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={`chip-sel ${filtro === '' ? 'on' : ''}`} onClick={() => setFiltro('')}>Sin ver · {pend.length}</button>
        {FILTROS.map(f => {
          const n = pend.filter(x => grupo(x.tipo) === f.k).length
          return <button key={f.k} className={`chip-sel ${filtro === f.k ? 'on' : ''}`} onClick={() => setFiltro(f.k)}>{f.t}{n ? ` · ${n}` : ''}</button>
        })}
        <button className={`chip-sel ${filtro === 'vistos' ? 'on' : ''}`} onClick={() => setFiltro('vistos')}>Ya vistas</button>
        <span style={{ flex: 1 }}/>
        {filtro !== 'vistos' && lista.length > 1 && <button className="btn btn-s btn-sm" onClick={() => { if (confirm(`¿Marcar como vistas las ${lista.length} novedades de esta lista? (solo para ti)`)) marcar(lista.map(x => x.id)) }}>✓ Todo visto</button>}
      </div>
      {error && <div style={{ color: 'var(--red)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
      {items && lista.length === 0 && <div style={{ color: 'var(--gr)', fontSize: 14, padding: '30px 0', textAlign: 'center' }}>{filtro === 'vistos' ? 'Aún no has marcado nada como visto.' : 'Todo al día. 👌'}</div>}
      {lista.map(x => {
        // CÓMO ESTÁ: mejor ↑ verde · igual = · peor ↓ rojo · ya no le molesta ✓.
        const como = x.tipo === 'como' ? (/ya no le molesta/.test(x.titulo) ? { ico: '✓', fondo: '#DDEFE3', c: '#2F6B4F' } : /está mejor/.test(x.titulo) ? { ico: '↑', fondo: '#E7F2EC', c: '#2F6B4F' }
          : /está peor/.test(x.titulo) ? { ico: '↓', fondo: '#FDE7E5', c: '#B03A32' } : /está igual/.test(x.titulo) ? { ico: '=', fondo: '#EEECE6', c: '#555' } : null) : null
        const tp = como || TIPOS[x.tipo] || { ico: '•', fondo: '#EEE' }
        const resp: any[] = x.respuestas || []
        return (
          <div key={x.id} style={{ background: 'var(--w)', border: '1px solid var(--bd)', borderLeft: x.visto_el ? '1px solid var(--bd)' : '4px solid #D9443B', borderRadius: 12, padding: '11px 13px', marginBottom: 8 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ width: 34, height: 34, borderRadius: '50%', background: tp.fondo, display: 'grid', placeItems: 'center', fontSize: 16, fontWeight: 800, color: (tp as any).c, flex: 'none' }}>{(tp as any).icn ? <Ic name={(tp as any).icn} size={17}/> : tp.ico}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14.5, color: 'var(--n)', lineHeight: 1.35 }}>
                  <Link href={`/pacientes/${x.paciente_id}`} style={{ fontWeight: 700, color: 'var(--n)' }}>{x.nombre || 'Cliente'}</Link> · {x.titulo}
                </div>
                {x.autor && <div style={{ fontSize: 12, color: 'var(--gd)', fontWeight: 600, marginTop: 2 }}>Marcado por {primero(x.autor)}</div>}
                {x.detalle && <div style={{ fontSize: 13, color: 'var(--gr)', marginTop: 2, whiteSpace: 'pre-wrap' }}>{x.detalle}</div>}
                {x.entreno && <Paquete e={x.entreno}/>}
                <div style={{ fontSize: 12, color: 'var(--grl)', marginTop: 3 }}>{cuando(x.creado)}{x.visto_el ? ` · lo viste ${cuando(x.visto_el).toLowerCase()}` : ''}</div>
                {resp.map((r, i) => <div key={i} style={{ marginTop: 6, fontSize: 13, background: '#EBF4F5', borderRadius: 10, padding: '6px 10px', whiteSpace: 'pre-wrap' }}>
                  <b>{primero(r.autor)} ha respondido</b> <span style={{ fontSize: 11.5, color: 'var(--grl)' }}>· {cuando(r.creado)}</span><br/>{r.texto}</div>)}
              </div>
              <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
                {responde && !x.tipo?.startsWith('eq_') && <button className="btn btn-t btn-sm" title="Responder" onClick={() => setAbierto(abierto === x.id ? null : x.id)}>💬</button>}
                {x.visto_el ? <button className="btn btn-t btn-sm" onClick={() => reabrir(x.id)}>Reabrir</button>
                  : <button className="btn btn-p btn-sm" onClick={() => marcar([x.id])}>✓ Visto</button>}
              </div>
            </div>
            {abierto === x.id && <Escribir pacienteId={x.paciente_id} novedadId={x.id} nombre={x.nombre || 'Cliente'} onEnviado={() => { setAbierto(null); if (x.visto_el) cargarVistos(); else marcar([x.id]) }}/>}
          </div>
        )
      })}
    </div>
  )
}

/** EL ENTRENO COMO UN PAQUETE: cuánto le costó, en grande, y al abrirlo sus ejercicios
 *  con lo que hizo y las repes que le quedaban (RIR). */
function Paquete({ e }: { e: any }) {
  const [abierto, setAbierto] = useState(false)
  const ejs: any[] = e.ejercicios || [], hechos = ejs.filter(x => x.hecho)
  const serie = (s: any) => [s.peso && `${s.peso} kg`, s.reps && `${s.reps} rep`, s.segundos && `${s.segundos} s`, s.metros && `${s.metros} m`, s.banda].filter(Boolean).join(' × ')
  const color = e.esfuerzo == null ? '' : e.esfuerzo >= 8 ? '#B03A32' : e.esfuerzo >= 5 ? '#B9852A' : '#2F6B4F'
  return <div style={{ marginTop: 6 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {e.esfuerzo != null && <span style={{ fontSize: 15, fontWeight: 800, color, background: '#F6F5F1', borderRadius: 10, padding: '4px 10px' }}>Le costó {e.esfuerzo}/10</span>}
      <button className="btn btn-t btn-sm" onClick={() => setAbierto(a => !a)}>{abierto ? '▾' : '▸'} {hechos.length} de {ejs.length} ejercicios</button>
    </div>
    {abierto && <div style={{ marginTop: 6, display: 'grid', gap: 4 }}>
      {ejs.map((x, i) => <div key={i} style={{ fontSize: 12.5, color: x.hecho ? 'var(--n)' : 'var(--grl)', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <span>{x.hecho ? '✓' : '✕'}</span><b style={{ fontWeight: 600 }}>{x.nombre}</b>
        {x.hecho && (x.series || []).length > 0 && <span style={{ color: 'var(--gr)' }}>{(x.series || []).map(serie).filter(Boolean).join(' · ')}</span>}
        {x.rir != null && <span style={{ color: 'var(--gd)', fontWeight: 600 }}>· le quedaban {x.rir >= 5 ? '5+' : x.rir} rep</span>}
      </div>)}
    </div>}
  </div>
}
