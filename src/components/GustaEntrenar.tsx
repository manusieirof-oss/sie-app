'use client'
import { GUSTA_ZONAS, GUSTA_CAPS, GUSTA_EJES, GUSTA_INT, type Gusta } from '@/lib/estiloEntreno'

/**
 * LE GUSTARÍA TRABAJAR MÁS: zonas, tipo de trabajo, cómo se ejecuta e intensidad.
 * Lo usan la ficha (Cómo le gusta entrenar) y la revaloración. Ver lib/estiloEntreno.
 */
export default function GustaEntrenar({ valor, onCambio, editable = true, apilado = false }: {
  valor?: Gusta | null, onCambio: (g: Gusta) => void, editable?: boolean, apilado?: boolean
}) {
  const g: Gusta = valor || {}
  const alterna = (k: 'zonas' | 'caps' | 'ejes', id: string) => {
    const l = g[k] || []
    onCambio({ ...g, [k]: l.includes(id) ? l.filter(x => x !== id) : [...l, id] })
  }
  const fila = (t: string, cont: React.ReactNode) => apilado
    ? <div style={{ marginTop: 8 }}><div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 3 }}>{t}</div><div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{cont}</div></div>
    : <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 10, alignItems: 'center', padding: '6px 0', borderTop: '1px solid #f1efea' }}>
        <span style={{ fontSize: 13 }}>{t}</span><span style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{cont}</span></div>
  const chips = (k: 'zonas' | 'caps' | 'ejes', l: [string, string][]) => l.map(([id, n]) =>
    <button key={id} type="button" disabled={!editable} className={`chip-sel ${(g[k] || []).includes(id) ? 'on' : ''}`} onClick={() => alterna(k, id)}>{n}</button>)
  return <>
    {fila('Zonas', chips('zonas', GUSTA_ZONAS))}
    {fila('Tipo de trabajo', chips('caps', GUSTA_CAPS))}
    {fila('Cómo se ejecuta', chips('ejes', GUSTA_EJES))}
    {fila('Intensidad', <>
      <button type="button" disabled={!editable} className={`chip-sel ${!g.intensidad ? 'on' : ''}`} title="Sigue lo del centro" onClick={() => onCambio({ ...g, intensidad: undefined })}>Centro</button>
      {GUSTA_INT.map(([id, n]) => <button key={id} type="button" disabled={!editable} className={`chip-sel ${g.intensidad === id ? 'on' : ''}`} onClick={() => onCambio({ ...g, intensidad: id })}>{n}</button>)}
    </>)}
  </>
}
