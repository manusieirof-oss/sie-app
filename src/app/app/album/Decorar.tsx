'use client'
import { premio } from '../circuito'

// DECORA TU ÁLBUM: la tapa del álbum y el diseño de tus sobres, que se ganan en el circuito.
// Se elige aquí y se recuerda en el móvil (body[data-tapa], body[data-sobre] en app.css).
export const TAPAS = [
  { id: '', nombre: 'Clásica', color: 'linear-gradient(135deg,#2C6E76,#3F8F95)' },
  { id: 'tapa_madera', nombre: 'Madera', color: 'repeating-linear-gradient(100deg,#8B5A2B 0 14px,#A0693A 14px 22px,#7A4E25 22px 30px)' },
  { id: 'tapa_oro', nombre: 'Dorada', color: 'linear-gradient(135deg,#FFE7A0,#D9952B 50%,#FFE7A0)' },
  { id: 'tapa_galaxia', nombre: 'Galaxia', color: 'radial-gradient(circle at 30% 30%,#fff 0 1px,transparent 2px) 0 0/22px 22px,linear-gradient(135deg,#1B1446,#5B2A86)' },
  { id: 'tapa_neon', nombre: 'Neón', color: 'linear-gradient(135deg,#0B1A1E,#12343A)' },
]
export const SOBRES = [
  { id: '', nombre: 'Clásico', color: 'linear-gradient(160deg,#F2C14E,#D9952B)' },
  { id: 'sobre_rayos', nombre: 'Rayos', color: 'linear-gradient(160deg,#E2574C,#A8322A)' },
  { id: 'sobre_estrellas', nombre: 'Estrellas', color: 'radial-gradient(circle,#FFE29A 0 2px,transparent 3px) 0 0/18px 18px,linear-gradient(160deg,#1F3B73,#0E1F45)' },
  { id: 'sobre_holo', nombre: 'Holográfico', color: 'linear-gradient(135deg,#ff9ad5,#ffd36b,#8ef0c8,#8ec8ff,#c79bff)' },
  { id: 'sobre_oro', nombre: 'Oro puro', color: 'linear-gradient(160deg,#FFF3C4,#E0B54A 45%,#FFF0B8 70%,#C9962E)' },
]
const leer = (k: string) => { try { return localStorage.getItem(k) || '' } catch { return '' } }
export const tapaElegida = () => leer('capp_tapa')
export const sobreElegido = () => leer('capp_sobre')
export function aplicarDecorado(ganados: string[] | null) {
  if (typeof document === 'undefined') return
  const ok = (id: string) => !id || !ganados || ganados.includes(id)
  const t = tapaElegida(), s = sobreElegido()
  document.body.dataset.tapa = ok(t) ? t : ''; document.body.dataset.sobre = ok(s) ? s : ''
}

export default function Decorar({ ganados, onCambio }: { ganados: string[], onCambio: () => void }) {
  const elegir = (k: string, id: string) => { try { localStorage.setItem(k, id) } catch {}; aplicarDecorado(ganados); onCambio() }
  const fila = (lista: typeof TAPAS, k: string, actual: string, sobre = false) => (
    <div className="capp-decorar">
      {lista.map(x => {
        const ok = !x.id || ganados.includes(x.id)
        return <button key={x.id || 'base'} type="button" disabled={!ok} className={actual === x.id ? 'on' : ''} onClick={() => elegir(k, x.id)}>
          <i className={sobre ? 'sob' : ''} style={{ background: x.color }}>{x.id === 'tapa_neon' ? <b>SIE</b> : null}</i>
          {x.nombre}<small>{ok ? (actual === x.id ? '✓ Puesto' : '') : `🔒 ${premio(x.id)?.emoji || ''} Circuito`}</small></button>
      })}
    </div>
  )
  return (
    <section>
      <h3 style={{ margin: '0 0 8px' }}>🎨 Decora tu álbum</h3>
      <p style={{ margin: '0 0 6px', color: 'var(--gris)', fontSize: 14 }}>La tapa del álbum</p>
      {fila(TAPAS, 'capp_tapa', tapaElegida())}
      <p style={{ margin: '12px 0 6px', color: 'var(--gris)', fontSize: 14 }}>Tus sobres de entreno (los de la clínica llevan su logo)</p>
      {fila(SOBRES, 'capp_sobre', sobreElegido(), true)}
      <p style={{ margin: '10px 0 0', color: 'var(--gris)', fontSize: 13 }}>Las nuevas se ganan en tu circuito.</p>
    </section>
  )
}
