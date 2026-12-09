'use client'
import { useState } from 'react'
import { crearEvaluacionSuelta, fechaEn } from '@/lib/evaluaciones'

// ---------------------------------------------------------------------------
// AL TERMINAR UN TEST: «¿Cuándo lo volvemos a evaluar?». Con un toque queda programado
// (solo los ítems que han salido mal, si los hay) y saldrá en su ficha y en el taller.
// ---------------------------------------------------------------------------

export default function CuandoEvaluar({ pacienteId, test, items, resumen, onCerrar }: {
  pacienteId: string, test: any, items: string[], resumen?: string, onCerrar: () => void
}) {
  const [guardando, setGuardando] = useState(false)
  async function poner(k: '2s' | '1m' | '2m' | '3m') {
    setGuardando(true)
    const r = await crearEvaluacionSuelta({ pacienteId, fecha: fechaEn(k), origen: 'test', tests: [{ test_id: test.id, items }] })
    setGuardando(false)
    if (r.ok === false) { alert('No se ha podido programar: ' + r.error); return }
    onCerrar()
  }
  return (
    <div className="modal-bg" style={{ zIndex: 230 }} onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ maxWidth: 440 }}>
        <div className="modal-title"><span>{test.nombre} · guardado</span><button className="modal-close" onClick={onCerrar}>✕</button></div>
        {resumen && <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 8 }}>{resumen}</div>}
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>¿Cuándo lo volvemos a evaluar?</div>
        {items.length > 0 && <div style={{ fontSize: 11.5, color: 'var(--grl)', marginBottom: 8 }}>Solo lo que ha salido mal: {items.join(', ')}</div>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(['2s', '1m', '2m', '3m'] as const).map(k => (
            <button key={k} type="button" className="btn btn-s btn-sm" disabled={guardando} onClick={() => poner(k)}>
              {k === '2s' ? '2 semanas' : k === '1m' ? '1 mes' : `${k[0]} meses`}</button>
          ))}
          <button type="button" className="btn btn-d btn-sm" onClick={onCerrar}>No</button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--grl)', marginTop: 8 }}>Saldrá en su ficha y arriba en el taller desde ese día.</div>
      </div>
    </div>
  )
}
