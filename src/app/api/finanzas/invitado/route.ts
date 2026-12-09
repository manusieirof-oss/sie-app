import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// INVITAR A FINANZAS 24 H (solo mirar).
//
// Crea una cuenta de usar y tirar para que alguien de fuera (un amigo, un asesor) vea
// Finanzas con los datos reales sin poder tocar nada. Lo que le impide escribir o ver
// otra cosa está en la base (sql/invitado-finanzas.sql), no aquí: aunque alguien se
// saltara la pantalla, Supabase no le deja.
//
// La cuenta caduca sola (invitado_hasta) y el cron de cada noche la borra.
// Solo dirección. Variable en Vercel: SUPABASE_SERVICE_ROLE_KEY.

export const dynamic = 'force-dynamic'

const HORAS = 24

function aleatorio(n: number, abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789') {
  const v = crypto.getRandomValues(new Uint32Array(n))
  return Array.from(v, x => abc[x % abc.length]).join('')
}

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
  const { data: yo } = await sb.from('perfiles').select('rol,invitado_hasta').eq('user_id', user.id).maybeSingle()
  if (yo?.rol !== 'admin' || yo?.invitado_hasta) return NextResponse.json({ error: 'Solo dirección puede invitar.' }, { status: 403 })

  const adm = createClient(url, servicio, { auth: { persistSession: false, autoRefreshToken: false } })
  let cuerpo: any = {}
  try { cuerpo = await req.json() } catch { /* sin cuerpo */ }

  try {
    await limpiarInvitados(adm)

    if (cuerpo.accion === 'lista') {
      const { data, error } = await adm.from('perfiles').select('id,nombre,invitado_hasta').not('invitado_hasta', 'is', null).order('invitado_hasta')
      if (error) throw error
      return NextResponse.json({ invitados: data || [] })
    }

    if (cuerpo.accion === 'crear') {
      const nombre = String(cuerpo.nombre || '').trim().slice(0, 40) || 'Invitado'
      const email = `invitado-${aleatorio(10, 'abcdefghijkmnpqrstuvwxyz23456789')}@invitados.sie-app.com`
      const password = aleatorio(24)
      const hasta = new Date(Date.now() + HORAS * 3600 * 1000).toISOString()
      const { data, error } = await adm.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nombre, invitado: true } })
      if (error) throw error
      const uid = data.user.id
      const { error: e2 } = await adm.from('perfiles').insert({ user_id: uid, nombre: `${nombre} (invitado)`, rol: 'usuario', nivel: 1, permisos: { finanzas: true }, invitado_hasta: hasta })
      if (e2) { await adm.auth.admin.deleteUser(uid); throw e2 }
      return NextResponse.json({ email, password, hasta })
    }

    if (cuerpo.accion === 'quitar') {
      const { data: p } = await adm.from('perfiles').select('id,user_id,invitado_hasta').eq('id', cuerpo.perfilId).maybeSingle()
      if (!p?.invitado_hasta) return NextResponse.json({ error: 'No es una invitación.' }, { status: 400 })
      await adm.from('perfiles').delete().eq('id', p.id)
      await adm.auth.admin.deleteUser(p.user_id)
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: 'Acción desconocida.' }, { status: 400 })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || String(e) }, { status: 500 })
  }
}

/** Borra las invitaciones caducadas (perfil y cuenta). */
async function limpiarInvitados(adm: any) {
  const { data } = await adm.from('perfiles').select('id,user_id').lt('invitado_hasta', new Date().toISOString())
  for (const p of data || []) {
    await adm.from('perfiles').delete().eq('id', p.id)
    await adm.auth.admin.deleteUser(p.user_id).catch(() => {})
  }
}
