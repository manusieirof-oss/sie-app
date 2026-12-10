'use client'
import { useState } from 'react'
import { urlFirmada } from '@/lib/documentos'

// LAS FOTOS DEL MEJOR MOMENTO de un test grabado con la cámara (CamaraTest). Están en el
// almacén privado: se piden con enlace firmado al tocarlas, nunca con dirección pública.
export default function FotosCamara({ items }: { items: any[] }) {
  const con = (items || []).filter((i: any) => i?.foto)
  const [ver, setVer] = useState<{ url: string, nombre: string } | null>(null)
  if (!con.length) return null
  return (
    <div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 4 }}>📷 Fotos de la cámara</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {con.map((it: any, i: number) => (
          <button key={i} type="button" className="chip-sel" onClick={async () => { const u = await urlFirmada(it.foto, 600); if (u) setVer({ url: u, nombre: it.nombre }) }}>
            {it.nombre}{it.valor ? ` · ${it.valor}` : ''}
          </button>
        ))}
      </div>
      {ver && (
        <div className="modal-bg" style={{ zIndex: 260 }} onClick={() => setVer(null)}>
          <div style={{ background: '#111', borderRadius: 12, overflow: 'hidden', maxWidth: '92vw', maxHeight: '88vh' }} onClick={e => e.stopPropagation()}>
            <div style={{ color: '#fff', padding: '8px 12px', fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 12 }}><span>{ver.nombre}</span><button onClick={() => setVer(null)} style={{ background: 'none', border: 0, color: '#fff', cursor: 'pointer', fontSize: 16 }}>✕</button></div>
            <img src={ver.url} alt={ver.nombre} style={{ display: 'block', maxWidth: '92vw', maxHeight: '80vh' }}/>
          </div>
        </div>
      )}
    </div>
  )
}
