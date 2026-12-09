'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'

// DAR ACCESO A LA APP DE CLIENTES. Genera un enlace para mandarle por WhatsApp; al
// abrirlo entra en su app sin contraseña. El enlace caduca pronto (si no lo abre a
// tiempo, se genera otro). Ver /api/app/invitar.
export default function ModalAppCliente({ pac, onCerrar }: { pac: any, onCerrar: () => void }) {
  const [tiene, setTiene] = useState<null | { ultimo: string | null, pruebas: boolean, solo: boolean }>(null)
  const [enlace, setEnlace] = useState('')
  /** El código de 6 cifras: vale 7 días, para entrar desde la app instalada. */
  const [codigo, setCodigo] = useState('')
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState('')

  const cargar = () => supabase.from('clientes_app').select('*').eq('paciente_id', pac.id).maybeSingle()
    .then(({ data }) => setTiene(data ? { ultimo: data.ultimo, pruebas: data.pruebas === true, solo: data.solo_app === true } : null))
  useEffect(() => { cargar() }, [pac.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function llamar(accion: 'enlace' | 'quitar') {
    setTrabajando(true); setError('')
    // Token recién renovado: con la pestaña mucho rato abierta, el guardado puede estar
    // caducado y el servidor contestaba «Sesión no válida».
    let { data: { session } } = await supabase.auth.getSession()
    if (!session || (session.expires_at || 0) * 1000 < Date.now() + 60000) {
      const r = await supabase.auth.refreshSession()
      if (r.data.session) session = r.data.session
    }
    const r = await fetch('/api/app/invitar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ accion, paciente_id: pac.id }) })
    const j = await r.json().catch(() => ({}))
    setTrabajando(false)
    if (!r.ok) { setError(j.error || 'No se ha podido.'); return }
    if (accion === 'enlace') { setEnlace(j.enlace); setCodigo(j.codigo || '') } else { setEnlace(''); setCodigo('') }
    cargar()
  }

  const tel = (pac.telefono || '').replace(/\D/g, '')
  const wa = tel ? (tel.length === 9 ? '34' + tel : tel) : ''
  const cod = codigo ? `${codigo.slice(0, 3)} ${codigo.slice(3)}` : ''
  // EL MENSAJE CON LOS PASOS: antes solo decía «ábrelo en tu móvil» y no explicaba cómo
  // instalarla ni cómo volver a entrar (aviso de Sara).
  const texto = `Hola ${pac.nombre}, esta es la app del centro 💪

1️⃣ Abre este enlace en Safari (iPhone) o en Chrome (Android):
${enlace}

2️⃣ Instálala en tu móvil:
• iPhone: toca Compartir (el cuadrado con la flecha) → «Añadir a pantalla de inicio».
• Android: toca ⋮ (arriba a la derecha) → «Instalar app» o «Añadir a pantalla de inicio».

3️⃣ Ábrela desde el icono nuevo${cod ? ` y, si te lo pide, escribe tu código: ${cod}` : ''}.${cod ? '\nEl código vale 7 días: sirve también para entrar desde otro móvil.' : ''}`

  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ maxWidth: 460 }}>
        <div className="modal-title">App de {pac.nombre}<button className="modal-close" onClick={onCerrar}>✕</button></div>
        <p style={{ fontSize: 13, color: 'var(--gr)', marginTop: 0 }}>
          {tiene ? <>Ya tiene acceso. {tiene.ultimo ? `Entró por última vez el ${new Date(tiene.ultimo).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}.` : 'Todavía no ha entrado.'}</>
            : 'Aún no tiene acceso. Genera su enlace y mándaselo: al abrirlo entra sin contraseña y se queda dentro.'}
        </p>
        {!enlace && <button className="btn btn-p" disabled={trabajando} onClick={() => llamar('enlace')}>{trabajando ? 'Generando…' : tiene ? 'Generar un enlace nuevo' : 'Generar su enlace'}</button>}
        {enlace && <>
          <input className="input" readOnly value={enlace} onFocus={e => e.currentTarget.select()} style={{ fontSize: 12, marginBottom: 10 }}/>
          {cod && <div style={{ fontSize: 13, marginBottom: 10 }}>Código para entrar desde la app: <b style={{ fontSize: 18, letterSpacing: 2 }}>{cod}</b> <span style={{ color: 'var(--grl)', fontSize: 12 }}>· vale 7 días</span></div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {wa && <a className="btn btn-p" href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"><Ic name="mensaje" size={13}/> Mandar por WhatsApp</a>}
            <button className="btn btn-s" onClick={() => navigator.clipboard?.writeText(texto)}>Copiar mensaje</button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--grl)', marginBottom: 0 }}>El mensaje lleva los pasos para instalarla. El enlace caduca pronto; el código sirve 7 días. Si no le funciona, genera otro.</p>
        </>}
        {error && <p style={{ color: 'var(--red)', fontSize: 13 }}>{error}</p>}
        {/* EN PRUEBAS: ve lo nuevo de la app antes que nadie (para probarlo tú). */}
        {tiene && <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 14, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={tiene.pruebas} onChange={async e => {
            const v = e.target.checked
            const { error } = await supabase.from('clientes_app').update({ pruebas: v }).eq('paciente_id', pac.id)
            if (error) { alert('No se ha podido: ' + error.message); return }
            setTiene(t => t && { ...t, pruebas: v })
          }}/>
          <span><b style={{ fontWeight: 600 }}>En pruebas</b><span style={{ display: 'block', fontSize: 12, color: 'var(--gr)' }}>Ve lo nuevo de la app antes que los demás clientes. Para probarlo tú.</span></span>
        </label>}
        {/* SOLO APP: no viene al centro; en la app tiene «Tu camino» (sql/app-23). */}
        {tiene && <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 10, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={tiene.solo} onChange={async e => {
            const v = e.target.checked
            const { error } = await supabase.from('clientes_app').update({ solo_app: v }).eq('paciente_id', pac.id)
            if (error) { alert('No se ha podido: ' + error.message); return }
            setTiene(t => t && { ...t, solo: v })
          }}/>
          <span><b style={{ fontWeight: 600 }}>Solo app (no viene al centro)</b><span style={{ display: 'block', fontSize: 12, color: 'var(--gr)' }}>Entrena por su cuenta con «Tu camino»: su nivel de estrellas, una mini sesión cada día y cromos.</span></span>
        </label>}
        {tiene && <div style={{ borderTop: '1px solid var(--bd)', marginTop: 14, paddingTop: 10 }}>
          <button className="btn btn-d btn-sm" disabled={trabajando} onClick={() => { if (confirm(`¿Quitar el acceso a la app de ${pac.nombre}? Su ficha no se toca.`)) llamar('quitar') }}>Quitar el acceso</button>
        </div>}
      </div>
    </div>
  )
}
