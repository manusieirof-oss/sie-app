'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { Escribir, cuando } from '@/components/EscribirCliente'

// ---------------------------------------------------------------------------
// NOVEDADES: lo que los clientes hacen desde su app (no pueden venir, avisan de una
// molestia, cuentan cómo están, se miden con la cámara, entrenan por su cuenta, escriben).
// Entra solo (sql/app-34) y se queda pendiente hasta que alguien lo marca como visto: lo
// ve todo el equipo y, al marcarlo, desaparece para todos. Con 💬 se le escribe al
// cliente: le llega a su app (☰ → Mensajes) y al móvil si tiene los avisos puestos.
// ---------------------------------------------------------------------------

const TIPOS: Record<string, { t: string, ico: string, fondo: string }> = {
  cita: { t: 'Citas', ico: '✖', fondo: '#FDE7E5' },
  entreno: { t: 'Entrenos', ico: '🏠', fondo: '#E7F2EC' },
  entreno_no: { t: 'Entrenos', ico: '✕', fondo: '#FDE7E5' },
  medida: { t: 'Medidas', ico: '📷', fondo: '#EBF4F5' },
  molestia: { t: 'Molestias', ico: '⚠', fondo: '#FFF4D9' },
  como: { t: 'Molestias', ico: '↗', fondo: '#FFF4D9' },
  mensaje: { t: 'Mensajes', ico: '💬', fondo: '#F0EAF6' },
}
const FILTROS = [
  { k: 'cita', t: 'Citas' }, { k: 'entreno', t: 'Entrenos' }, { k: 'medida', t: 'Medidas' },
  { k: 'molestia', t: 'Molestias' }, { k: 'mensaje', t: 'Mensajes' },
]
const grupo = (tipo: string) => tipo === 'como' ? 'molestia' : tipo === 'entreno_no' ? 'entreno' : tipo
const nombre = (p: any) => p ? `${p.nombre || ''} ${p.apellidos || ''}`.trim() : 'Cliente'

export default function NovedadesPage() {
  const [items, setItems] = useState<any[] | null>(null)
  const [vistos, setVistos] = useState<any[] | null>(null)
  const [filtro, setFiltro] = useState<string>('')        // '' = pendientes de todo · 'vistos'
  const [error, setError] = useState('')
  const [yo, setYo] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)   // id de la novedad con la caja de escribir

  async function cargar() {
    const { data, error } = await supabase.from('novedades').select('*, pacientes(nombre, apellidos)')
      .is('visto_el', null).order('creado', { ascending: false }).limit(300)
    if (error) setError('No se pueden leer las novedades: ' + error.message + ' (¿falta ejecutar sql/app-34-novedades.sql?)')
    setItems(data || [])
  }
  async function cargarVistos() {
    const { data } = await supabase.from('novedades').select('*, pacientes(nombre, apellidos)')
      .not('visto_el', 'is', null).order('creado', { ascending: false }).limit(100)
    setVistos(data || [])
  }
  useEffect(() => {
    cargar()
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) supabase.from('perfiles').select('nombre').eq('user_id', data.user.id).maybeSingle().then(({ data: p }) => setYo(p?.nombre || ''))
    })
  }, [])
  useEffect(() => { if (filtro === 'vistos' && !vistos) cargarVistos() }, [filtro]) // eslint-disable-line react-hooks/exhaustive-deps

  async function marcar(ids: string[]) {
    if (!ids.length) return
    setItems(xs => (xs || []).filter(x => !ids.includes(x.id)))
    await supabase.from('novedades').update({ visto_el: new Date().toISOString(), visto_por: yo || null }).in('id', ids)
    setVistos(null); window.dispatchEvent(new Event('sie-novedades'))
  }
  async function reabrir(id: string) {
    await supabase.from('novedades').update({ visto_el: null, visto_por: null }).eq('id', id)
    setVistos(v => (v || []).filter(x => x.id !== id)); cargar(); window.dispatchEvent(new Event('sie-novedades'))
  }

  const pend = items || []
  const lista = filtro === 'vistos' ? (vistos || []) : filtro ? pend.filter(x => grupo(x.tipo) === filtro) : pend
  return (
    <div style={{ maxWidth: 820, margin: '0 auto', padding: '6px 0 40px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Novedades</h2>
      <div style={{ fontSize: 13, color: 'var(--gr)', marginBottom: 14 }}>Lo que los clientes hacen desde su app. Se queda aquí hasta que alguien lo marca como visto (para todo el equipo).</div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={`chip-sel ${filtro === '' ? 'on' : ''}`} onClick={() => setFiltro('')}>Pendientes · {pend.length}</button>
        {FILTROS.map(f => {
          const n = pend.filter(x => grupo(x.tipo) === f.k).length
          return <button key={f.k} className={`chip-sel ${filtro === f.k ? 'on' : ''}`} onClick={() => setFiltro(f.k)}>{f.t}{n ? ` · ${n}` : ''}</button>
        })}
        <button className={`chip-sel ${filtro === 'vistos' ? 'on' : ''}`} onClick={() => setFiltro('vistos')}>Vistos</button>
        <span style={{ flex: 1 }}/>
        {filtro !== 'vistos' && lista.length > 1 && <button className="btn btn-s btn-sm" onClick={() => { if (confirm(`¿Marcar como vistas las ${lista.length} novedades de esta lista?`)) marcar(lista.map(x => x.id)) }}>✓ Todo visto</button>}
      </div>
      {error && <div style={{ color: 'var(--red)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
      {items && lista.length === 0 && <div style={{ color: 'var(--gr)', fontSize: 14, padding: '30px 0', textAlign: 'center' }}>{filtro === 'vistos' ? 'Nada visto todavía.' : 'Todo al día. 👌'}</div>}
      {lista.map(x => {
        const tp = TIPOS[x.tipo] || { ico: '•', fondo: '#EEE' }
        return (
          <div key={x.id} style={{ background: 'var(--w)', border: '1px solid var(--bd)', borderLeft: x.visto_el ? '1px solid var(--bd)' : '4px solid #D9443B', borderRadius: 12, padding: '11px 13px', marginBottom: 8 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ width: 34, height: 34, borderRadius: '50%', background: tp.fondo, display: 'grid', placeItems: 'center', fontSize: 16, flex: 'none' }}>{tp.ico}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14.5, color: 'var(--n)', lineHeight: 1.35 }}>
                  <Link href={`/pacientes/${x.paciente_id}`} style={{ fontWeight: 700, color: 'var(--n)' }}>{nombre(x.pacientes)}</Link> · {x.titulo}
                </div>
                {x.detalle && <div style={{ fontSize: 13, color: 'var(--gr)', marginTop: 2, whiteSpace: 'pre-wrap' }}>{x.detalle}</div>}
                <div style={{ fontSize: 12, color: 'var(--grl)', marginTop: 3 }}>{cuando(x.creado)}{x.visto_el ? ` · visto${x.visto_por ? ' por ' + x.visto_por : ''}` : ''}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
                <button className="btn btn-t btn-sm" title="Escribirle" onClick={() => setAbierto(abierto === x.id ? null : x.id)}>💬</button>
                {x.visto_el ? <button className="btn btn-t btn-sm" onClick={() => reabrir(x.id)}>Reabrir</button>
                  : <button className="btn btn-p btn-sm" onClick={() => marcar([x.id])}>✓ Visto</button>}
              </div>
            </div>
            {abierto === x.id && <Escribir pacienteId={x.paciente_id} nombre={nombre(x.pacientes)} onEnviado={() => { setAbierto(null); if (!x.visto_el) marcar([x.id]) }}/>}
          </div>
        )
      })}
    </div>
  )
}
