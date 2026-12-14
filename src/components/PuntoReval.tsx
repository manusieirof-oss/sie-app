import { diasHasta } from '@/lib/revaloracion'

/** Puntito rojo junto al nombre si su revaloración ya está vencida (lib/revaloracion). */
export default function PuntoReval({ fecha, texto = false }: { fecha?: string | null, texto?: boolean }) {
  const d = diasHasta(fecha)
  if (d == null || d >= 0) return null
  return <span title={`Revaloración pendiente (vencida hace ${-d} ${-d === 1 ? 'día' : 'días'})`}
    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 5, flexShrink: 0, verticalAlign: 'middle' }}>
    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#D93025', display: 'inline-block' }}/>
    {texto && <span style={{ fontSize: 11, color: '#B3261E', whiteSpace: 'nowrap' }}>revaloración</span>}
  </span>
}
