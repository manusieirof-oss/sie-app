'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { rotarVariantes } from '@/lib/rotarVariantes'

/**
 * ROTAR VARIANTES DESDE EL TALLER: el mismo botón que en el editor de la sesión (2, 3, 4 o no).
 * Se guarda en SU SESIÓN (`sesiones.rotar`), igual que desde el editor. Si aún no se ha
 * apuntado nada de hoy, se aplica ya en esta clase; si ya se apuntó, desde la próxima vez
 * (rehacer la clase borraría lo apuntado).
 */
export default function BotonRotar({ sesionId, pacienteId, citaId, apuntado, onRecargar }: {
  sesionId: string, pacienteId: string, citaId?: string | null, apuntado: boolean, onRecargar: () => void
}) {
  const [n, setN] = useState<number | null>(null)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => {
    let vivo = true
    supabase.from('sesiones').select('rotar').eq('id', sesionId).maybeSingle()
      .then(({ data }) => { if (vivo) setN(Number((data as any)?.rotar?.n) || 0) })
    return () => { vivo = false }
  }, [sesionId])
  if (n === null) return null

  async function pulsar() {
    if (ocupado) return
    const nuevo = n! >= 4 ? 0 : n! < 2 ? 2 : n! + 1
    setOcupado(true)
    try {
      const { error } = await supabase.from('sesiones').update({ rotar: nuevo ? { n: nuevo } : null }).eq('id', sesionId)
      if (error) { alert('No se ha podido guardar: ' + error.message); return }
      setN(nuevo)
      if (!citaId || apuntado) {
        if (citaId && apuntado) alert(nuevo ? `Guardado: rota entre ${nuevo} variantes desde la próxima vez (hoy ya hay cosas apuntadas).` : 'Guardado: deja de rotar desde la próxima vez.')
        return
      }
      // HOY: se quitan las variantes rotadas que hubiera y se vuelve a calcular con el número nuevo.
      const [{ data: cita }, { data: ses }] = await Promise.all([
        supabase.from('citas').select('ajustes').eq('id', citaId).maybeSingle(),
        supabase.from('sesiones').select('*').eq('id', sesionId).maybeSingle(),
      ])
      const aj: any = { v: 1, ejercicios: {}, ...((cita as any)?.ajustes || {}) }
      const ejs: any = { ...(aj.ejercicios || {}) }
      Object.keys(ejs).forEach(k => {
        if (ejs[k]?.sustituto?.rotada) {
          const { sustituto, ...resto } = ejs[k]
          if (Object.keys(resto).filter(x => x !== 'nombre').length) ejs[k] = resto; else delete ejs[k]
        }
      })
      aj.ejercicios = ejs
      delete aj.rotado
      if (nuevo && ses) {
        const r: any = await rotarVariantes(ses, pacienteId, citaId, aj)
        if (r?.rotado === 0) alert('Activado. Hoy le toca la versión original; la próxima vez que vuelva esta sesión, la siguiente variante.')
      }
      else { aj.rotado = 0; await supabase.from('citas').update({ ajustes: aj }).eq('id', citaId) }
      onRecargar()
    } finally { setOcupado(false) }
  }

  return (
    <button type="button" onClick={pulsar} disabled={ocupado}
      title={n ? `Rota entre ${n} variantes: cada vez que vuelve esta sesión, otra variante de cada ejercicio. Pulsa para cambiar (2, 3, 4 o no)` : 'Rotar variantes: cada vez que vuelve esta sesión, otra variante de cada ejercicio'}
      style={{ position: 'relative', width: 36, height: 36, borderRadius: '50%', border: 0, flexShrink: 0, cursor: 'pointer', alignSelf: 'center',
        display: 'grid', placeItems: 'center', background: n ? 'var(--gd)' : '#E8E7E1', color: n ? '#fff' : 'var(--gr)', opacity: ocupado ? .5 : 1 }}>
      <Ic name="sie_rotar" size={16}/>
      {!!n && <b style={{ position: 'absolute', right: -2, top: -2, fontSize: 10, background: '#fff', color: 'var(--gd)', borderRadius: 99, padding: '0 4px', border: '1px solid var(--gd)' }}>{n}</b>}
    </button>
  )
}
