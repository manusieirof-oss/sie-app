'use client'

/**
 * VÉRTEBRAS de una patología de columna (sql/patologias-vertebras.sql): C1-C7, D1-D12,
 * L1-L5 y S1. Se tocan las que estén afectadas; la zona sale sola de la primera.
 */
export const VERTEBRAS: [string, string[]][] = [
  ['Cervical', Array.from({ length: 7 }, (_, i) => 'C' + (i + 1))],
  ['Dorsal', Array.from({ length: 12 }, (_, i) => 'D' + (i + 1))],
  ['Lumbar', [...Array.from({ length: 5 }, (_, i) => 'L' + (i + 1)), 'S1']],
]
const ORDEN = VERTEBRAS.flatMap(x => x[1])
/** ¿Es de columna? (para enseñar el selector). */
export const esDeColumna = (...t: (string | null | undefined)[]) => /columna|cervical|dorsal|lumbar|espondil|disc|hernia|protrusi|v[eé]rtebr|raqu|escoliosis|cifosis|lordosis|estenosis|sacro|coxis|lumbalgia|cervicalgia|dorsalgia/i.test(t.filter(Boolean).join(' '))
/** La zona del cuerpo por la vértebra más alta: Cervical, Dorsal o Lumbar. */
export function zonaDeVertebras(v?: string[] | null): string | null {
  const o = (v || []).filter(x => ORDEN.includes(x)).sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b))
  if (!o.length) return null
  return o[0][0] === 'C' ? 'Cervical' : o[0][0] === 'D' ? 'Dorsal' : 'Lumbar'
}
/** «C5–C6, L4–S1»: seguidas, en tramo. */
export function textoVertebras(v?: string[] | null): string {
  const o = Array.from(new Set((v || []).filter(x => ORDEN.includes(x)))).sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b))
  const out: string[] = []
  for (let i = 0; i < o.length; i++) {
    let j = i
    while (j + 1 < o.length && ORDEN.indexOf(o[j + 1]) === ORDEN.indexOf(o[j]) + 1) j++
    out.push(j > i ? `${o[i]}–${o[j]}` : o[i]); i = j
  }
  return out.join(', ')
}

export default function VertebrasElegir({ valor, onCambio }: { valor?: string[] | null, onCambio: (v: string[]) => void }) {
  const v = valor || []
  const alterna = (x: string) => onCambio(v.includes(x) ? v.filter(y => y !== x) : [...v, x])
  return (
    <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
      {VERTEBRAS.map(([t, xs]) => (
        <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11.5, color: 'var(--gr)', width: 58 }}>{t}</span>
          {xs.map(x => (
            <button key={x} type="button" onClick={() => alterna(x)}
              style={{ minWidth: 34, padding: '4px 6px', borderRadius: 7, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
                border: `1px solid ${v.includes(x) ? 'var(--gd)' : 'var(--bd)'}`, background: v.includes(x) ? 'var(--gd)' : 'var(--w)', color: v.includes(x) ? '#fff' : 'var(--n)' }}>{x}</button>
          ))}
        </div>
      ))}
    </div>
  )
}
