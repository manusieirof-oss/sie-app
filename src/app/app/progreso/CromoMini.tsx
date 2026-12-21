'use client'
import { nivelDe } from '../album/cromos'

/** Un cromo como los del álbum: el marco del color de su nivel (bronce, plata, oro, diamante). */
export default function CromoMini({ img, n, veces, pie, on, onClick }: { img?: string | null, n: string, veces: number, pie: string, on?: boolean, onClick: () => void }) {
  const nv = nivelDe(veces)
  return <button type="button" className={`cromo ${nv ? nv.clase : 'nuevo'} ${on ? 'pv-on' : ''}`} onClick={onClick}>
    <span className="foto">{img ? <img src={img} alt=""/> : <span className="sin"/>}</span>
    <span className="nom">{n}</span><span className="pie">{pie}</span></button>
}
