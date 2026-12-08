'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// AL ABRIR LA APP: el logo del centro (el de Ajustes → Clínica) un momento y se desvanece.
// Solo al abrirla; al pasar de pantalla no sale. El logo se guarda en el móvil para que la
// próxima vez salga al instante.
let visto = false
export default function Bienvenida() {
  const [fase, setFase] = useState<'ver' | 'irse' | 'no'>(visto ? 'no' : 'ver')
  const [logo, setLogo] = useState('')
  useEffect(() => {
    if (visto) return
    visto = true
    let l = ''
    try { l = localStorage.getItem('capp_logo') || '' } catch {}
    setLogo(l)
    supabase.rpc('app_marca').then(({ data }) => {
      const n = (data as any)?.logo || ''
      try { localStorage.setItem('capp_logo', n) } catch {}
      if (!l && n) setLogo(n)
    })
    const a = setTimeout(() => setFase('irse'), 1300), b = setTimeout(() => setFase('no'), 1750)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  if (fase === 'no') return null
  return <div className={'capp-bienvenida' + (fase === 'irse' ? ' irse' : '')} aria-hidden="true">{logo && <img src={logo} alt=""/>}</div>
}
