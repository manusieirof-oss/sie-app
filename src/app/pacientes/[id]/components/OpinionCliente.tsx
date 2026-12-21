'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

/* LO QUE DICE EL CLIENTE DE ESTE OBJETIVO desde su app (Progreso › Tu plan): va mejor,
   igual, peor o cree que lo ha conseguido. Feedback para el entrenador (sql/app-69).
   Sin opiniones (o sin la tabla aún), no pinta nada. */
const TXT: Record<string, string> = { mejor: '👍 lo nota mejor', igual: '➖ lo nota igual', peor: '👎 lo nota peor', conseguido: '🏁 cree que lo ha conseguido', valorar: '🙋 se nota bien y pide que se lo valoréis' }
export default function OpinionCliente({ pacienteId, objetivoId }: { pacienteId: string, objetivoId: string }) {
  const [ops, setOps] = useState<any[]>([])
  useEffect(() => {
    supabase.from('app_objetivo_opinion').select('valor,fecha').eq('paciente_id', pacienteId).eq('objetivo_id', objetivoId).order('fecha', { ascending: false }).limit(5)
      .then(({ data, error }) => setOps(error ? [] : data || []))
  }, [pacienteId, objetivoId])
  if (!ops.length) return null
  const f = (x: string) => new Date(x + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
  return <div style={{ background: 'var(--bl)', borderRadius: 10, padding: '8px 12px', margin: '6px 0 10px', fontSize: 13 }}>
    <b>📱 Desde su app:</b> {TXT[ops[0].valor]} <span style={{ color: 'var(--gr)' }}>({f(ops[0].fecha)})</span>
    {ops.length > 1 && <span style={{ color: 'var(--gr)', fontSize: 12 }}> · antes: {ops.slice(1).map(o => `${TXT[o.valor].split(' ')[0]} ${f(o.fecha)}`).join(', ')}</span>}
  </div>
}
