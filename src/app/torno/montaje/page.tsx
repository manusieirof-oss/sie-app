'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// Los moldes viven ahora en el taller, como cuarta pestaña junto al buscador (Manu, 31 dic).
export default function MontajeTorno() {
  const router = useRouter()
  useEffect(() => { router.replace('/torno?que=moldes') }, [router])
  return null
}
