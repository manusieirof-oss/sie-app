'use client'
import { useRouter } from 'next/navigation'
import RetosApp from '@/app/ajustes/components/RetosApp'

// LOS RETOS DE LA APP, EN EL TORNO (Manu, 28 dic): no son un ajuste del centro sino planes que
// se preparan, como las sesiones. Antes estaban en Ajustes › Entrenador.
export default function RetosTorno() {
  const router = useRouter()
  return (
    <div style={{ maxWidth: 980, margin: '0 auto', padding: '16px 16px 60px' }}>
      <button className="btn btn-t btn-sm" onClick={() => router.push('/torno')} style={{ marginBottom: 10 }}>‹ Taller</button>
      <RetosApp/>
    </div>
  )
}
