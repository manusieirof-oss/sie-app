'use client'
import { useEffect, useState } from 'react'
import { PREGUNTAS_SESION, cargarPercepcion, respuestasDia, guardarRespuesta } from '@/lib/percepcion'

/**
 * AL ACABAR LA SESIÓN, CÓMO LO HA SENTIDO (Ajustes › Entrenador › Percepción del cliente).
 * Solo las preguntas encendidas para el taller. Un toque en el número lo guarda; otro
 * toque en el mismo lo quita.
 */
export default function PercepcionSesion({ pacienteId, fecha, citaId, sesionId }: { pacienteId: string, fecha: string, citaId?: string | null, sesionId?: string | null }) {
  const [activas, setActivas] = useState<string[]>([])
  const [r, setR] = useState<Record<string, number>>({})
  const [error, setError] = useState('')
  useEffect(() => { cargarPercepcion().then(c => setActivas(PREGUNTAS_SESION.filter(p => c[p.id]?.taller).map(p => p.id))) }, [])
  useEffect(() => { if (activas.length) respuestasDia(pacienteId, fecha).then(setR) }, [pacienteId, fecha, activas.length])
  if (!activas.length) return null
  const poner = async (id: string, v: number) => {
    const nuevo = r[id] === v ? null : v
    setR(p => { const x = { ...p }; if (nuevo == null) delete x[id]; else x[id] = nuevo; return x })
    const { error: e } = await guardarRespuesta({ paciente_id: pacienteId, fecha, cita_id: citaId || null, sesion_id: sesionId || null, pregunta: id, valor: nuevo }) as any
    setError(e ? (/percepcion_sesion/.test(e.message) ? 'Falta ejecutar sql/app-102-percepcion-sesion.sql' : e.message) : '')
  }
  return (
    <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 10, background: 'var(--bl)', border: '1px solid var(--bd)' }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--gr)', marginBottom: 4 }}>Al acabar · cómo lo ha sentido</div>
      {PREGUNTAS_SESION.filter(p => activas.includes(p.id)).map(p => (
        <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '4px 0' }}>
          <span style={{ fontSize: 12.5, minWidth: 150 }} title={p.ayuda}>{p.nombre}</span>
          {Array.from({ length: p.max - p.min + 1 }, (_, i) => p.min + i).map(v => (
            <button key={v} type="button" onClick={() => poner(p.id, v)}
              style={{ width: 28, height: 28, borderRadius: 99, cursor: 'pointer', fontSize: 12, fontFamily: 'inherit',
                border: `1.5px solid ${r[p.id] === v ? 'var(--gd)' : 'var(--bd)'}`, background: r[p.id] === v ? 'var(--gd)' : '#fff', color: r[p.id] === v ? '#fff' : 'var(--n)' }}>{v}</button>
          ))}
        </div>
      ))}
      {error && <div style={{ fontSize: 11, color: 'var(--red)' }}>{error}</div>}
    </div>
  )
}
