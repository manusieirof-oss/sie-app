import { NextResponse } from 'next/server'

// LA CLAVE PÚBLICA DE LOS AVISOS, leída al momento (no la que quedó guardada al publicar):
// así, si se cambian las claves en Vercel, los móviles se apuntan con la buena.
export const dynamic = 'force-dynamic'

export async function GET() {
  const clave = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ''
  return NextResponse.json({ clave }, { headers: { 'Cache-Control': 'no-store' } })
}
