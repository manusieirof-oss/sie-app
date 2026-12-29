import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'

// MENSAJE DEL EQUIPO A UN CLIENTE (Novedades → 💬). Lo guarda en app_mensajes (lo verá
// en su app, ☰ → Mensajes) y, si tiene los avisos al móvil puestos, se lo manda también
// como aviso. Solo dirección y encargada (rol admin), con su propio token (sql/app-37).
// Variables en Vercel: las de Supabase y las VAPID de los avisos (sin VAPID se guarda
// igual, solo que no llega al móvil).

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const servicio = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon || !servicio) return NextResponse.json({ error: 'Falta la configuración de Supabase en el servidor.' }, { status: 500 })

  const auth = req.headers.get('authorization') || ''
  const tk = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!tk) return NextResponse.json({ error: 'Sin sesión.' }, { status: 401 })
  const sb = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${tk}` } }, auth: { persistSession: false, autoRefreshToken: false } })
  const { data: { user } } = await sb.auth.getUser(tk)
  if (!user?.id) return NextResponse.json({ error: 'Sesión no válida.' }, { status: 401 })
  const { data: yo } = await sb.from('perfiles').select('nombre,rol').eq('user_id', user.id).maybeSingle()
  if (yo?.rol !== 'admin') return NextResponse.json({ error: 'Responder a los clientes es de dirección y encargada.' }, { status: 403 })

  let cuerpo: any = {}
  try { cuerpo = await req.json() } catch { /* sin cuerpo */ }
  const pacienteId = String(cuerpo.paciente_id || ''), novedadId = cuerpo.novedad_id ? String(cuerpo.novedad_id) : null, texto = String(cuerpo.texto || '').trim().slice(0, 1000)
  // Entreno a distancia (sql/app-104): de qué ejercicio habla y su vídeo (ya subido a la carpeta del cliente).
  const ejercicioId = cuerpo.ejercicio_id ? String(cuerpo.ejercicio_id) : null
  const video = cuerpo.video ? String(cuerpo.video) : null
  if (video && video.split('/')[0] !== pacienteId) return NextResponse.json({ error: 'Ese vídeo no es de este cliente.' }, { status: 400 })
  if (!pacienteId || (!texto && !video)) return NextResponse.json({ error: 'Falta el cliente o el mensaje.' }, { status: 400 })

  const adm = createClient(url, servicio, { auth: { persistSession: false, autoRefreshToken: false } })
  const autor = String(yo.nombre || '').trim() || 'Tu entrenador'
  const { error } = await adm.from('app_mensajes').insert({ paciente_id: pacienteId, de: 'entrenador', autor, texto, novedad_id: novedadId, ...(ejercicioId ? { ejercicio_id: ejercicioId } : {}), ...(video ? { video } : {}) })
  if (error) return NextResponse.json({ error: 'No se ha guardado: ' + error.message }, { status: 500 })

  // Al móvil, si tiene avisos. El mensaje YA está guardado: pase lo que pase aquí, se
  // contesta «ok» y se dice por qué no llegó al móvil (motivo), para poder arreglarlo.
  let movil = false, motivo = ''
  try {
    const pub = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY
    if (!pub || !priv) motivo = 'Faltan las claves de los avisos en Vercel (VAPID).'
    else {
      webpush.setVapidDetails('mailto:info@esieiro.es', pub, priv)
      const { data: subs } = await adm.from('app_push').select('endpoint,suscripcion').eq('paciente_id', pacienteId)
      if (!subs?.length) motivo = 'No tiene los avisos activados en su móvil (la campana de su app).'
      for (const s of (subs || []) as any[]) {
        try {
          await webpush.sendNotification(s.suscripcion, JSON.stringify({ titulo: 'Mensaje de ' + autor.split(' ')[0], cuerpo: (texto || 'Te ha mandado un vídeo').slice(0, 140), url: ejercicioId ? '/app/distancia' : '/app?mensajes=1' }))
          movil = true
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) { await adm.from('app_push').delete().eq('endpoint', s.endpoint); motivo = 'Su móvil ya no acepta avisos: que los vuelva a activar.' }
          else if (/VapidPkHashMismatch|mismatch/i.test(String(e?.body || ''))) { await adm.from('app_push').delete().eq('endpoint', s.endpoint); motivo = 'Su móvil se apuntó con una clave antigua: que abra la app y vuelva a activar los avisos.' }
          else motivo = 'El aviso no salió: ' + (e?.statusCode ? e.statusCode + ' ' : '') + String(e?.body || e?.message || e).slice(0, 160)
        }
      }
    }
  } catch (e: any) { motivo = 'El aviso no salió: ' + String(e?.message || e).slice(0, 160) }
  return NextResponse.json({ ok: true, movil, motivo })
}
