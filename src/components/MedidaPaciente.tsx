'use client'
import { useEffect, useState } from 'react'
import { useConfigTrabajo } from '@/components/TrabajoEjercicio'
import { previstoPorEjercicioPartes, sumar } from '@/lib/tiempoSesion'
import { datosMontaje, aSuMedida, parecido, type DatosMontaje } from '@/lib/pacienteMontaje'

// ---------------------------------------------------------------------------
// LA SESIÓN FRENTE A ÉL, montándola a mano (editor libre y banco por objetivos).
// Tres cosas en una línea, para no pasarse sin darse cuenta:
//   · TIEMPO: lo que suma la sesión frente a lo que suele trabajar en su clase (su
//     ritmo). Avisa si va más de un 10 % por encima o por debajo.
//   · PARECIDO: cuánto se parece a lo que ya hacía.
//   · A SU MEDIDA: un botón que pone en cada ejercicio que ya hizo sus series,
//     repeticiones y peso de la última vez (dentro del rango de su intensidad).
// Los datos se leen una vez por paciente y se guardan en memoria.
// ---------------------------------------------------------------------------

const cache: Record<string, Promise<DatosMontaje | null>> = {}

export default function MedidaPaciente({ pacienteId, partes, onAjustar, compacto = false }: {
  pacienteId?: string | null, partes: any[]
  /** Si viene, sale «Ajustar a su medida» y devuelve las partes ajustadas. */
  onAjustar?: (partes: any[]) => void
  compacto?: boolean
}) {
  const cfg = useConfigTrabajo()
  const [d, setD] = useState<DatosMontaje | null>(null)
  useEffect(() => {
    let vivo = true
    if (!pacienteId) { setD(null); return }
    ;(cache[pacienteId] ||= datosMontaje(pacienteId, cfg)).then(x => { if (vivo) setD(x) })
    return () => { vivo = false }
  }, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!pacienteId || !d) return null
  const seg = sumar(previstoPorEjercicioPartes(cfg, partes))
  if (!seg) return null
  const min = seg / 60, r = min / (d.minTrabajo || 1)
  const fuera = r > 1.1 ? 'mas' : r < 0.9 ? 'menos' : ''
  const par = parecido(partes, d.previos)
  const ajustables = onAjustar ? aSuMedida(partes, d.ultima, cfg).cambiados : 0
  const tit = `Su clase: ${d.dur} min. Suele trabajar el ${d.pct} % (${Math.round(d.minTrabajo)} min) · ritmo ${d.ritmo}, por ${d.fuente}${d.propio ? ` (${d.propio.p} % en ${d.propio.n} clases)` : ''}; su grupo, el ${d.pctGrupo} %.`
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: compacto ? 11 : 12 }}>
      <span title={tit} style={{ padding: '2px 9px', borderRadius: 99, fontWeight: 600,
        background: fuera === 'mas' ? '#FBEAEA' : fuera === 'menos' ? 'var(--ambl)' : 'var(--gl)',
        color: fuera === 'mas' ? '#B4544F' : fuera === 'menos' ? '#7A5800' : 'var(--gd)' }}>
        {Math.round(min)} de ~{Math.round(d.minTrabajo)} min
        {fuera === 'mas' ? ` · un ${Math.round((r - 1) * 100)} % por encima de lo que suele trabajar` : fuera === 'menos' ? ` · un ${Math.round((1 - r) * 100)} % por debajo` : ' · a su ritmo'}
      </span>
      {d.previos.size > 0 && par.total > 0 && (
        <span title="Ejercicios que están en sus sesiones activas o que ha hecho en las 6 últimas semanas"
          style={{ padding: '2px 9px', borderRadius: 99, background: '#F4EFFA', color: '#8C6BB1' }}>{par.pct} % igual a lo que ya hacía</span>
      )}
      {onAjustar && ajustables > 0 && (
        <button type="button" className="btn btn-s btn-sm" style={{ fontSize: compacto ? 11 : 12 }}
          title="Pone en los ejercicios que ya hizo sus series, repeticiones y peso de la última vez (dentro del rango de su intensidad)"
          onClick={e => { e.stopPropagation(); onAjustar(aSuMedida(partes, d.ultima, cfg).partes) }}>Ajustar a su medida ({ajustables})</button>
      )}
    </div>
  )
}
