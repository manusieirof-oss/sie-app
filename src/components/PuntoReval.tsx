import { diasHasta } from '@/lib/revaloracion'

/** Junto al nombre: puntito rojo si su revaloración está vencida, y un «!» naranja si de la
    última quedó algo pendiente (un test, una firma…: pacientes.reval_pendiente). */
export default function PuntoReval({ fecha, pendiente, texto = false }: { fecha?: string | null, pendiente?: string | null, texto?: boolean }) {
  const d = diasHasta(fecha)
  const vencida = d != null && d < 0
  if (!vencida && !pendiente) return null
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 5, flexShrink: 0, verticalAlign: 'middle' }}>
    {vencida && <span title={`Revaloración pendiente (vencida hace ${-d!} ${-d! === 1 ? 'día' : 'días'})`} style={{ width: 8, height: 8, borderRadius: '50%', background: '#D93025', display: 'inline-block' }}/>}
    {pendiente && <span title={`De la revaloración quedó pendiente: ${pendiente}`} style={{ width: 14, height: 14, borderRadius: '50%', background: '#E8A33D', color: '#fff', fontSize: 10, fontWeight: 800, display: 'inline-grid', placeItems: 'center', lineHeight: 1 }}>!</span>}
    {texto && vencida && <span style={{ fontSize: 11, color: '#B3261E', whiteSpace: 'nowrap' }}>revaloración</span>}
  </span>
}
