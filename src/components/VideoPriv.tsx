'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/** Un vídeo del almacén privado «distancia» (sql/app-104): enlace que dura una hora. */
export default function VideoPriv({ ruta, alto = 260 }: { ruta: string, alto?: number }) {
  const [url, setUrl] = useState('')
  useEffect(() => { supabase.storage.from('distancia').createSignedUrl(ruta, 3600).then(({ data }) => setUrl(data?.signedUrl || '')) }, [ruta])
  return url ? <video src={url} controls playsInline preload="metadata" style={{ width: '100%', maxWidth: 360, maxHeight: alto, borderRadius: 10, background: '#000', marginTop: 4, display: 'block' }}/>
    : <div style={{ fontSize: 12, color: 'var(--grl)', marginTop: 4 }}>Cargando vídeo…</div>
}

/** Subir un vídeo del equipo a la carpeta del cliente. Devuelve la ruta o un error. */
export async function subirVideoCliente(pacienteId: string, f: File): Promise<{ ruta?: string, error?: string }> {
  if (f.size > 60 * 1048576) return { error: 'El vídeo es muy grande (máximo 60 MB).' }
  const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4'
  const ruta = `${pacienteId}/equipo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage.from('distancia').upload(ruta, f, { contentType: f.type || 'video/mp4' })
  return error ? { error: 'No se ha podido subir el vídeo: ' + error.message } : { ruta }
}
