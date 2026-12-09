'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// INVITAR A ALGUIEN 24 H A VER FINANZAS (solo mirar). Saca un enlace para mandarlo
// por WhatsApp. Quien lo abre entra directo a Finanzas, sin código, y no puede tocar nada.
export default function InvitarFinanzas({ onCerrar }: { onCerrar: () => void }) {
  const [nombre, setNombre] = useState('')
  const [enlace, setEnlace] = useState<string | null>(null)
  const [lista, setLista] = useState<any[]>([])
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [copiado, setCopiado] = useState(false)

  async function llamar(cuerpo: any) {
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch('/api/finanzas/invitado', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify(cuerpo) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'No se ha podido.')
    return j
  }
  const cargar = () => llamar({ accion: 'lista' }).then(j => setLista(j.invitados || [])).catch(e => setError(e.message))
  useEffect(() => { cargar() }, [])

  async function crear() {
    setOcupado(true); setError(null)
    try {
      const j = await llamar({ accion: 'crear', nombre })
      setEnlace(`${window.location.origin}/invitado#e=${encodeURIComponent(j.email)}&p=${encodeURIComponent(j.password)}`)
      cargar()
    } catch (e: any) { setError(e.message) }
    setOcupado(false)
  }
  async function quitar(id: string) {
    if (!confirm('¿Quitar esta invitación? El enlace dejará de funcionar ya.')) return
    try { await llamar({ accion: 'quitar', perfilId: id }); cargar() } catch (e: any) { setError(e.message) }
  }
  const hora = (s: string) => new Date(s).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ maxWidth: 460 }}>
        <div className="modal-title"><span>Invitar a ver Finanzas · 24 h</span><button className="modal-close" onClick={onCerrar}>✕</button></div>
        <div style={{ fontSize: 12, color: 'var(--gr)', lineHeight: 1.55, marginBottom: 12 }}>
          Ve Finanzas con tus datos reales durante 24 horas, <b>solo para mirar</b>: no puede cambiar nada, ni ver pacientes, agenda o salud. Entra sin código. Antes de ver nada tiene que aceptar la confidencialidad.
        </div>
        {enlace ? (
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>Mándale este enlace (por WhatsApp, por ejemplo):</div>
            <textarea readOnly className="input" value={enlace} style={{ fontSize: 11, height: 70, resize: 'none' }} onFocus={e => e.currentTarget.select()}/>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-p btn-sm" onClick={() => { navigator.clipboard.writeText(enlace); setCopiado(true) }}>{copiado ? '✓ Copiado' : 'Copiar enlace'}</button>
              <a className="btn btn-s btn-sm" href={`https://wa.me/?text=${encodeURIComponent('Te dejo ver las finanzas de SIE 24 h: ' + enlace)}`} target="_blank" rel="noreferrer">WhatsApp</a>
            </div>
            <div style={{ fontSize: 11, color: 'var(--grl)' }}>Quien tenga el enlace puede entrar hasta que caduque. No lo abras tú en este ordenador: te cerraría tu sesión.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="input" placeholder="Nombre (ej. Pablo)" value={nombre} onChange={e => setNombre(e.target.value)} style={{ flex: 1 }}/>
            <button className="btn btn-p btn-sm" disabled={ocupado} onClick={crear}>{ocupado ? 'Creando…' : 'Crear enlace'}</button>
          </div>
        )}
        {error && <div style={{ fontSize: 11.5, color: 'var(--red)', marginTop: 8 }}>{error}</div>}
        {lista.length > 0 && (
          <div style={{ marginTop: 14, borderTop: '1px solid var(--bd)', paddingTop: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase', letterSpacing: .4, marginBottom: 6 }}>Invitaciones activas</div>
            {lista.map(i => (
              <div key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, padding: '4px 0' }}>
                <span style={{ flex: 1 }}>{i.nombre}</span>
                <span style={{ color: 'var(--grl)', fontSize: 11 }}>hasta {hora(i.invitado_hasta)}</span>
                <button className="btn btn-d btn-sm" onClick={() => quitar(i.id)}>Quitar</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
