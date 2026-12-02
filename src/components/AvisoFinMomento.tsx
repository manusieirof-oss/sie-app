'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { COLOR_MOMENTO, progresoMomento, esEmbarazo } from '@/lib/momento'
import { quitarSistema } from '@/lib/sistemas'
import { Ic } from '@/lib/icons'

// ---------------------------------------------------------------------------
// AL ACABAR EL MOMENTO, QUÉ SIGUE. Cuando pasa su fecha de fin (la FPP, el día de la
// carrera…), en su ficha y en el torno sale un aviso: «Su embarazo terminó el 15 mar:
// ¿cerramos el ciclo y empezamos otro momento, como postparto?». Sin esto el momento y su
// ciclo seguían puestos semanas después sin que nadie lo notara.
//   · En la ficha: cerrar el ciclo y poner otro momento, alargar la fecha o quitarlo.
//   · En el torno: solo avisa y lleva a su ficha (el momento se cambia allí).
// «Más tarde» lo esconde en este navegador hasta que cambie la fecha.
// ---------------------------------------------------------------------------

/** Lo que suele venir después. Solo se sugiere cuando está claro; si no, se elige. */
const SIGUIENTE = (m: string) => (esEmbarazo(m) ? 'Postparto' : /postoperatorio/i.test(m) ? 'Vuelta de lesión' : '')
const fLarga = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')

export default function AvisoFinMomento({ pid, clave, enFicha, irAFicha }: {
  pid: string
  /** Cambia cuando se recarga el paciente, para volver a mirar. */
  clave?: string | number
  /** En la ficha: abre la ventana del momento (con el siguiente sugerido, o el actual para alargarlo) o lo quita. */
  enFicha?: { nuevo: (texto: string) => void, alargar: () => void, quitar: () => void }
  irAFicha?: () => void
}) {
  const [pac, setPac] = useState<any>(null)
  const [ciclo, setCiclo] = useState<{ id: string, nombre: string } | null>(null)
  const [oculto, setOculto] = useState(false)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { data } = await supabase.from('pacientes').select('momento,momento_desde,momento_hasta').eq('id', pid).maybeSingle()
      const { data: as } = await supabase.from('pacientes_sistemas').select('id, sistemas(nombre)').eq('paciente_id', pid).eq('activo', true).like('nota', 'Su momento%')
      if (!vivo) return
      setPac(data); setCiclo(as?.[0] ? { id: (as[0] as any).id, nombre: (as[0] as any).sistemas?.nombre || 'su ciclo' } : null)
      try { setOculto(sessionStorage.getItem(`fin_momento_${pid}`) === (data as any)?.momento_hasta) } catch { setOculto(false) }
    })()
    return () => { vivo = false }
  }, [pid, clave])

  const pr = progresoMomento(pac)
  if (!pac?.momento || !pr?.pasado || oculto) return null
  const sig = SIGUIENTE(pac.momento)
  const cerrarCiclo = async () => { if (ciclo) await quitarSistema(ciclo.id) }
  const masTarde = () => { try { sessionStorage.setItem(`fin_momento_${pid}`, pac.momento_hasta) } catch { /* nada */ } setOculto(true) }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: COLOR_MOMENTO.fondo, border: `1px solid ${COLOR_MOMENTO.borde}`,
      color: COLOR_MOMENTO.texto, borderRadius: 14, padding: '10px 14px', margin: '0 0 12px', fontSize: 13.5 }}>
      <Ic name="reloj" size={16}/>
      <div style={{ flex: 1, minWidth: 220 }}>
        <b style={{ fontWeight: 600 }}>{pac.momento} terminó el {fLarga(pac.momento_hasta)}.</b>{' '}
        {ciclo ? `¿Cerramos «${ciclo.nombre}» y empezamos otro momento${sig ? `, como ${sig.toLowerCase()}` : ''}?` : `¿Empezamos otro momento${sig ? `, como ${sig.toLowerCase()}` : ''}?`}
      </div>
      {enFicha ? <>
        <button className="btn btn-p btn-sm" onClick={async () => { await cerrarCiclo(); enFicha.nuevo(sig) }}>{ciclo ? 'Cerrar el ciclo y poner otro' : 'Poner otro momento'}</button>
        <button className="btn btn-s btn-sm" onClick={enFicha.alargar}>Alargar la fecha</button>
        <button className="btn btn-t btn-sm" onClick={async () => { await cerrarCiclo(); enFicha.quitar() }}>Quitar{ciclo ? ' momento y ciclo' : ''}</button>
      </> : irAFicha && <button className="btn btn-s btn-sm" onClick={irAFicha}>Ir a su ficha</button>}
      <button className="btn btn-t btn-sm" onClick={masTarde}>Más tarde</button>
    </div>
  )
}
