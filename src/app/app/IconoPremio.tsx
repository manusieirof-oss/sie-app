import { premio } from './circuito'
/** El icono de un premio: su dibujo si lo tiene (material del centro) o su emoji. */
export default function IconoPremio({ id, alto = '1.2em' }: { id?: string, alto?: string }) {
  const p = premio(id)
  if (!p) return null
  return p.img ? <img src={p.img} alt="" style={{ height: alto, width: 'auto', verticalAlign: 'middle' }}/> : <span style={{ fontSize: alto, lineHeight: 1 }}>{p.emoji}</span>
}
