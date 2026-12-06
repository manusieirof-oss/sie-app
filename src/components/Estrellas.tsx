'use client'
/**
 * ESTRELLAS DE UN EJERCICIO: las suyas rellenas (del ejercicio) y las «de más» por cómo se
 * hace hoy (estímulo, lateralidad, ejecución) detrás, transparentes. Esfuerzo en dorado,
 * control en verde azulado.
 */
export default function Estrellas({ base, extra = 0, tipo, size = 11 }: { base: number, extra?: number, tipo: 'esf' | 'ctrl', size?: number }) {
  const c = tipo === 'esf' ? '#D4A24E' : '#5A969E'
  return <span title={`${tipo === 'esf' ? 'Esfuerzo' : 'Control'} ${base}${extra ? ` +${extra} por cómo se hace hoy` : ''}`}
    style={{ display: 'inline-flex', gap: 1, fontSize: size, lineHeight: 1, verticalAlign: 'middle' }}>
    {Array.from({ length: base }, (_, i) => <span key={'b' + i} style={{ color: c }}>★</span>)}
    {Array.from({ length: extra }, (_, i) => <span key={'x' + i} style={{ color: c, opacity: .35 }}>★</span>)}
  </span>
}
