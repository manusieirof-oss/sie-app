'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { rondaAbierta, respuestasDe } from '@/lib/rondas'
import QR from '@/app/app/QR'

/*
 * DAR LA APP A VARIOS A LA VEZ (cena de Navidad 2026: la app como regalo).
 *
 * Se marcan los clientes (a mano o «los que van a la cena»), se generan sus accesos y
 * sale, para cada uno, su enlace con su código de 6 cifras. El enlace lleva el código
 * (/app/entrar?c=…), así que sirve 7 días y varias veces, no solo una hora como el de la
 * ficha. Se manda por WhatsApp o se enseña el QR para que lo escanee con su móvil.
 */
type Fila = { id: string, nombre: string, apellidos?: string, telefono?: string, tiene: boolean }
type Hecho = { enlace: string, codigo: string, error?: string }

const normal = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function AppVarios() {
  const [pacs, setPacs] = useState<Fila[]>([])
  const [cena, setCena] = useState<{ nombre: string, ids: string[] } | null>(null)
  const [sel, setSel] = useState<string[]>([])
  const [busca, setBusca] = useState('')
  const [hechos, setHechos] = useState<Record<string, Hecho>>({})
  const [andando, setAndando] = useState('')
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      const [{ data: p }, { data: ca }] = await Promise.all([
        supabase.from('pacientes').select('*').order('nombre'),
        supabase.from('clientes_app').select('paciente_id'),
      ])
      const con = new Set((ca || []).map((x: any) => x.paciente_id))
      setPacs((p || []).filter((x: any) => !x.practica && x.estado !== 'baja').map((x: any) => ({ ...x, tiene: con.has(x.id) })))
      const r = await rondaAbierta()
      if (r && /cena/i.test(r.nombre)) {
        const rs = await respuestasDe(r.id)
        const van = Object.values(rs).filter(x => x.estado === 'respondido' && !/^\s*no\b/i.test(x.respuesta || '')).map(x => x.paciente_id)
        setCena({ nombre: r.nombre, ids: van })
      }
    })()
  }, [])

  const lista = useMemo(() => {
    const b = normal(busca.trim())
    return pacs.filter(p => !b || normal(`${p.nombre} ${p.apellidos || ''}`).includes(b))
  }, [pacs, busca])

  async function generar() {
    let { data: { session } } = await supabase.auth.getSession()
    if (!session || (session.expires_at || 0) * 1000 < Date.now() + 60000) {
      const r = await supabase.auth.refreshSession(); if (r.data.session) session = r.data.session
    }
    const origen = window.location.origin
    let n = 0
    for (const id of sel) {
      const p = pacs.find(x => x.id === id); if (!p) continue
      setAndando(`${++n} de ${sel.length} · ${p.nombre}`)
      const r = await fetch('/api/app/invitar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ paciente_id: id }) })
      const j = await r.json().catch(() => ({}))
      setHechos(h => ({ ...h, [id]: r.ok && j.codigo ? { enlace: `${origen}/app/entrar?c=${j.codigo}`, codigo: j.codigo } : { enlace: '', codigo: '', error: j.error || 'No se ha podido' } }))
    }
    setAndando('')
    setPacs(l => l.map(p => sel.includes(p.id) ? { ...p, tiene: true } : p))
  }

  const mensaje = (p: Fila, h: Hecho) => `Hola ${p.nombre} 🎄 Este año nuestro regalo es la app del centro 💪

1️⃣ Abre este enlace en Safari (iPhone) o en Chrome (Android):
${h.enlace}

2️⃣ Instálala en tu móvil:
• iPhone: toca Compartir (el cuadrado con la flecha) → «Añadir a pantalla de inicio».
• Android: toca ⋮ (arriba a la derecha) → «Instalar app» o «Añadir a pantalla de inicio».

3️⃣ Ábrela desde el icono nuevo y, si te lo pide, escribe tu código: ${h.codigo.slice(0, 3)} ${h.codigo.slice(3)}
El enlace y el código valen 7 días.`
  const wa = (p: Fila, h: Hecho) => {
    const t = (p.telefono || '').replace(/\D/g, ''), num = t ? (t.length === 9 ? '34' + t : t) : ''
    return `https://wa.me/${num}?text=${encodeURIComponent(mensaje(p, h))}`
  }
  const conAcceso = pacs.filter(p => hechos[p.id] && !hechos[p.id].error)

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '18px 16px 60px' }}>
      <Link href="/pacientes" style={{ fontSize: 13, color: 'var(--gr)' }}>← Pacientes</Link>
      <h1 style={{ fontSize: 22, margin: '8px 0 4px' }}>Dar la app a varios</h1>
      <p style={{ fontSize: 13, color: 'var(--gr)', marginTop: 0 }}>Marca a quién, genera sus accesos y mándales el enlace por WhatsApp o enséñales el QR. Cada enlace lleva su código y vale 7 días.</p>

      {!conAcceso.length && <>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
          {cena && <button className="btn btn-s btn-sm" onClick={() => setSel(Array.from(new Set([...sel, ...cena.ids.filter(id => pacs.some(p => p.id === id))])))}>🎄 Los que van a la cena ({cena.ids.filter(id => pacs.some(p => p.id === id)).length})</button>}
          {sel.length > 0 && <button className="btn btn-t btn-sm" onClick={() => setSel([])}>Quitar todos</button>}
          <input className="input" placeholder="Buscar…" value={busca} onChange={e => setBusca(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
        </div>
        <div style={{ background: 'var(--w)', borderRadius: 14, border: '1px solid var(--bd)', maxHeight: '55vh', overflowY: 'auto' }}>
          {lista.map(p => { const on = sel.includes(p.id); return (
            <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderBottom: '1px solid var(--bl)', cursor: 'pointer' }}>
              <input type="checkbox" checked={on} onChange={() => setSel(l => on ? l.filter(x => x !== p.id) : [...l, p.id])} />
              <span style={{ flex: 1, fontSize: 14 }}>{p.nombre} {p.apellidos}</span>
              {!p.telefono && <small style={{ color: 'var(--grl)' }}>sin teléfono</small>}
              {p.tiene && <small style={{ color: 'var(--gd)' }}>ya tiene app</small>}
            </label>) })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <span style={{ flex: 1, fontSize: 13, color: 'var(--gr)' }}>{andando || `${sel.length} marcados`}</span>
          <button className="btn btn-p" disabled={!sel.length || !!andando} onClick={generar}>{andando ? 'Generando…' : `Generar accesos (${sel.length})`}</button>
        </div>
      </>}

      {conAcceso.length > 0 && <>
        <div style={{ fontSize: 13, color: 'var(--gd)', margin: '12px 0' }}>✓ {conAcceso.length} accesos listos. Toca WhatsApp para mandarlo o QR para que lo escaneen.</div>
        {pacs.filter(p => hechos[p.id]).map(p => { const h = hechos[p.id]; return (
          <div key={p.id} style={{ background: 'var(--w)', borderRadius: 14, border: '1px solid var(--bd)', padding: '10px 12px', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <b style={{ flex: 1, fontSize: 14 }}>{p.nombre} {p.apellidos}</b>
              {h.error ? <small style={{ color: 'var(--red)' }}>{h.error}</small> : <>
                <span style={{ fontFamily: 'monospace', fontSize: 15, letterSpacing: 1 }}>{h.codigo.slice(0, 3)} {h.codigo.slice(3)}</span>
                <a className="btn btn-p btn-sm" href={wa(p, h)} target="_blank" rel="noreferrer">WhatsApp</a>
                <button className="btn btn-s btn-sm" onClick={() => navigator.clipboard?.writeText(mensaje(p, h))}>Copiar</button>
                <button className="btn btn-s btn-sm" onClick={() => setQr(qr === p.id ? null : p.id)}>QR</button>
              </>}
            </div>
            {qr === p.id && !h.error && <div style={{ textAlign: 'center', padding: '14px 0 4px' }}>
              <QR texto={h.enlace} tam={240} />
              <div style={{ fontSize: 13, color: 'var(--gr)', marginTop: 6 }}>Que lo escanee con la cámara de su móvil</div>
            </div>}
          </div>) })}
        <button className="btn btn-t btn-sm" onClick={() => { setHechos({}); setSel([]) }}>← Dar a otros</button>
      </>}
    </div>
  )
}
