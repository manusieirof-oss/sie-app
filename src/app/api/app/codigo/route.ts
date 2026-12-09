import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

// APP DE CLIENTES: ENTRAR CON EL CÓDIGO DE 6 CIFRAS.
//
// El cliente escribe el código que le dio el centro (vale 7 días y varias veces) y aquí
// se cambia por un enlace de entrada de un solo uso, que la app comprueba al momento.
// Así puede entrar desde la app instalada en iPhone (que no comparte la sesión con
// Safari) o desde otro móvil sin pedir nada al centro. Ver /api/app/invitar.
//
// Contra probar códigos a lo loco: 10 fallos por hora desde la misma conexión y se para.

export const dynamic = 'force-dynamic'

const hashDe = (c: string) => createHash('sha256').update('sie-app:' + c).digest('hex')

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, servicio = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !servicio) return NextResponse.json({ error: 'Falta la configuración del servidor.' }, { status: 500 })
  const adm = createClient(url, servicio, { auth: { persistSession: false, autoRefreshToken: false } })
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'desconocida'

  const haceUnaHora = new Date(Date.now() - 3600 * 1000).toISOString()
  const { count } = await adm.from('app_intentos').select('id', { count: 'exact', head: true }).eq('ip', ip).gte('creado', haceUnaHora)
  if ((count || 0) >= 10) return NextResponse.json({ error: 'Demasiados intentos. Espera un rato o pide ayuda en el centro.' }, { status: 429 })

  let cuerpo: any = {}
  try { cuerpo = await req.json() } catch { /* sin cuerpo */ }
  const codigo = String(cuerpo.codigo || '').replace(/\D/g, '')
  const fallo = async () => {
    await adm.from('app_intentos').insert({ ip })
    await new Promise(r => setTimeout(r, 800))
    return NextResponse.json({ error: 'Ese código no vale o ha caducado. Pide uno nuevo en el centro.' }, { status: 400 })
  }
  if (codigo.length !== 6) return fallo()

  const { data: c } = await adm.from('app_codigos').select('id,paciente_id,usos')
    .eq('hash', hashDe(codigo)).gt('expira', new Date().toISOString()).lt('usos', 20).maybeSingle()
  if (!c) return fallo()

  const { data: link, error } = await adm.auth.admin.generateLink({ type: 'magiclink', email: `c-${c.paciente_id}@clientes.sie` })
  if (error) return NextResponse.json({ error: 'No se ha podido entrar. Pide ayuda en el centro.' }, { status: 500 })
  await adm.from('app_codigos').update({ usos: c.usos + 1 }).eq('id', c.id)
  return NextResponse.json({ t: link.properties.hashed_token })
}
