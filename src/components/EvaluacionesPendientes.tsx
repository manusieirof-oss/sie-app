'use client'
import { esPatologia } from '@/lib/tests'
import { useEffect, useState } from 'react'
import { hoyISO } from '@/lib/fechas'
import { pendientesDe, quitarDeEvaluacion, moverTestDeEvaluacion, ORIGENES, type EvaluacionPendiente } from '@/lib/evaluaciones'
import ProgramarEvaluacion from '@/components/ProgramarEvaluacion'

// ---------------------------------------------------------------------------
// EVALUACIONES PENDIENTES, en su ficha (Salud). Qué hay que medirle y para cuándo:
// lo programado desde la revaloración, desde aquí o al terminar un test, y lo añadido a
// las evaluaciones de sus ciclos. «Medir» abre el test (solo esos ítems si los hay).
// ---------------------------------------------------------------------------

const fmt = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

export default function EvaluacionesPendientes({ pacienteId, abrirTest, puede = true, refrescar = 0 }: {
  pacienteId: string
  abrirTest: (testId: string, lado: string, items?: string[]) => void
  puede?: boolean
  /** Cambia cuando se guarda un test en la ficha, para volver a mirar. */
  refrescar?: number
}) {
  const [lista, setLista] = useState<EvaluacionPendiente[] | null>(null)
  const [programando, setProgramando] = useState(false)
  const [cambiando, setCambiando] = useState<string | null>(null)
  const cargar = () => pendientesDe(pacienteId).then(l => setLista(l.filter(x => !x.hecho))).catch(() => setLista([]))
  useEffect(() => { cargar() }, [pacienteId, refrescar]) // eslint-disable-line react-hooks/exhaustive-deps
  if (lista === null) return null
  const hoy = hoyISO()
  return (
    <div className="panel" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: lista.length ? 8 : 0 }}>
        <b style={{ fontSize: 13, fontWeight: 600 }}>🔍 Evaluaciones pendientes</b>
        <span style={{ fontSize: 11.5, color: 'var(--grl)' }}>{lista.length || 'nada programado'}</span>
        {puede && <button className="btn btn-s btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setProgramando(true)}>+ Programar evaluación</button>}
      </div>
      {lista.map(p => {
        const k = p.evaluacionId + '|' + p.test.id
        const toca = p.fecha != null && p.fecha <= hoy
        return (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 4px', borderTop: '1px solid var(--bd)', fontSize: 12.5, flexWrap: 'wrap' }}>
            <span style={{ width: 82, fontWeight: 600, color: toca ? 'var(--red)' : 'var(--gd)' }}>{p.fecha ? (p.fecha === hoy ? 'hoy' : fmt(p.fecha)) : 'cuando toque'}</span>
            <span style={{ flex: 1, minWidth: 180 }}>{p.test.nombre}{p.items.length ? <span style={{ color: 'var(--grl)' }}> · {p.items.map(i => (esPatologia(p.test, i) ? '🩺 ' : '') + i).join(', ')}</span> : null}</span>
            <span style={{ fontSize: 10.5, padding: '2px 8px', borderRadius: 99, background: 'var(--bl)', color: 'var(--gr)' }}>{p.faseId ? 'de su ciclo' : ORIGENES[p.origen || ''] || 'programada'}</span>
            {cambiando === k
              ? <input type="date" className="input" autoFocus defaultValue={p.fecha || ''} style={{ width: 150 }}
                  onBlur={async e => { setCambiando(null); if (e.target.value && e.target.value !== p.fecha) { await moverTestDeEvaluacion(p.evaluacionId, p.test.id, e.target.value); cargar() } }}/>
              : puede && <button className="btn btn-d btn-sm" onClick={() => setCambiando(k)}>Cambiar fecha</button>}
            {puede && <button className="btn btn-p btn-sm" onClick={() => abrirTest(p.test.id, p.test.tipo_lado === 'lateral' ? '' : 'bilateral', p.items.length ? p.items : undefined)}>Medir</button>}
            {puede && <button title="Quitar" style={{ border: 0, background: 'none', color: 'var(--red)', cursor: 'pointer' }}
              onClick={async () => { if (!confirm(`¿Quitar «${p.test.nombre}» de lo pendiente?`)) return; await quitarDeEvaluacion(p.evaluacionId, p.test.id); cargar() }}>✕</button>}
          </div>
        )
      })}
      {programando && <ProgramarEvaluacion pacienteId={pacienteId} origen="ficha" onCerrar={() => setProgramando(false)} onHecho={() => { setProgramando(false); cargar() }}/>}
    </div>
  )
}
