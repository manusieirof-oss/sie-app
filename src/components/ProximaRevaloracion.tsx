'use client'
import { MESES_REVAL, enMeses, fechaCorta } from '@/lib/revaloracion'

/**
 * ¿PRÓXIMA REVALORACIÓN? Botones de 1, 2, 3 o 6 meses, otra fecha o sin fecha.
 * `valor`: undefined = sin elegir (no se toca), '' = sin fecha, 'AAAA-MM-DD' = esa fecha.
 */
export default function ProximaRevaloracion({ valor, onCambio, titulo = '¿Próxima revaloración?', ayuda = 'Queda en su ficha y en la lista de pacientes.', pendiente, onPendiente }: {
  valor: string | undefined, onCambio: (v: string | undefined) => void, titulo?: string, ayuda?: string,
  /** QUEDÓ ALGO PENDIENTE (un test, una firma…): null/'' = nada. Sin onPendiente no sale. */
  pendiente?: string | null, onPendiente?: (v: string | null) => void
}) {
  const opciones = MESES_REVAL.map(n => ({ n, f: enMeses(n) }))
  const esOpcion = opciones.some(o => o.f === valor)
  const boton = (on: boolean): React.CSSProperties => ({ padding: '8px 14px', borderRadius: 10, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit',
    border: `1px solid ${on ? 'var(--gd)' : 'var(--gm)'}`, background: on ? 'var(--gd)' : 'var(--w)', color: on ? '#fff' : 'var(--n)' })
  return (
    <div>
      {titulo && <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--n)' }}>📅 {titulo}</div>}
      {ayuda && <div style={{ fontSize: 12, color: 'var(--gr)', margin: '3px 0 8px' }}>{ayuda}</div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {opciones.map(o => (
          <button key={o.n} type="button" style={boton(valor === o.f)} onClick={() => onCambio(valor === o.f ? undefined : o.f)}>
            {o.n} {o.n === 1 ? 'mes' : 'meses'}{valor === o.f ? ` · ${fechaCorta(o.f)}` : ''}
          </button>
        ))}
        <label style={{ ...boton(!!valor && !esOpcion), display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          Otra fecha
          <input type="date" value={valor && !esOpcion ? valor : ''} onChange={e => onCambio(e.target.value || undefined)}
            style={{ border: 0, background: 'transparent', color: 'inherit', fontFamily: 'inherit', fontSize: 13, width: 130, padding: 0 }}/>
        </label>
        <button type="button" style={boton(valor === '')} onClick={() => onCambio(valor === '' ? undefined : '')}>Sin fecha</button>
      </div>
      {/* QUEDÓ ALGO PENDIENTE: se marca y se escribe qué. Sale con un «!» naranja junto a su
          nombre (agenda, taller, lista) hasta que se quite. */}
      {onPendiente && (
        <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => onPendiente(pendiente != null ? null : '')}
            style={{ ...boton(pendiente != null), ...(pendiente != null ? { background: '#E8A33D', borderColor: '#E8A33D' } : {}) }}>
            {pendiente != null ? '! Quedó algo pendiente' : '＋ Quedó algo pendiente'}</button>
          {pendiente != null && <input className="input" autoFocus value={pendiente} onChange={e => onPendiente(e.target.value)}
            placeholder="Qué falta: test de hombro, firma de consentimiento…" style={{ flex: 1, minWidth: 220, fontSize: 13 }}/>}
          {pendiente != null && <button type="button" style={boton(false)} onClick={() => onPendiente(null)} title="Ya está hecho: quitarlo">✓ Hecho</button>}
        </div>
      )}
    </div>
  )
}
