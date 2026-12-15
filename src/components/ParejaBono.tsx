'use client'
import { useEffect, useState } from 'react'
import { estadoPareja, decidir, usarRecamara, DECISIONES, type Pendiente } from '@/lib/parejaBono'

/**
 * BONO DE PAREJA en la ficha (lib/parejaBono): cuántas le quedan a cada uno, las clases
 * guardadas en la recámara y las clases en que vino solo uno, para decidir cómo cuentan.
 */
export default function ParejaBono({ pacienteId, onCambio }: { pacienteId: string, onCambio?: () => void }) {
  const [e, setE] = useState<any>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [usar, setUsar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const cargar = () => estadoPareja(pacienteId).then(setE).catch(() => setE(null))
  useEffect(() => { cargar() }, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null
  const fc = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
  async function elegir(p: Pendiente, d: any) {
    setOcupado(true); const err = await decidir(p, d); setOcupado(false)
    if (err) { alert('No se ha podido guardar: ' + err); return }
    setAbierta(null); cargar(); onCambio?.()
  }
  async function usarEn(citaId: string) {
    setOcupado(true); const err = await usarRecamara(pacienteId, citaId); setOcupado(false)
    if (err) { alert(err); return }
    setUsar(false); cargar(); onCambio?.()
  }
  const desc = e.yo.quedan !== e.pareja.quedan
  return (
    <div style={{ border: '1px solid var(--bd)', borderRadius: 10, padding: '10px 12px', background: 'var(--w)' }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--n)' }}>👥 Bono de pareja con {e.pareja.nombre}</div>
      <div style={{ fontSize: 12.5, color: desc ? '#8A6410' : 'var(--gr)', marginTop: 3 }}>
        Quedan {e.yo.nombre}: <b>{e.yo.quedan}</b> · {e.pareja.nombre}: <b>{e.pareja.quedan}</b>{desc ? ' · descompensados' : ''}
      </div>
      {(e.yo.recamara > 0 || e.pareja.recamara > 0) && (
        <div style={{ fontSize: 12.5, color: 'var(--gd)', marginTop: 3 }}>
          📦 En la recámara: {e.yo.recamara > 0 ? `${e.yo.nombre} ${e.yo.recamara}` : ''}{e.yo.recamara > 0 && e.pareja.recamara > 0 ? ' · ' : ''}{e.pareja.recamara > 0 ? `${e.pareja.nombre} ${e.pareja.recamara}` : ''}
          {e.yo.recamara > 0 && <button type="button" className="btn btn-s btn-sm" style={{ marginLeft: 8 }} onClick={() => setUsar(u => !u)}>Usar una</button>}
        </div>
      )}
      {usar && (
        <div style={{ marginTop: 6, fontSize: 12.5 }}>
          {e.proximas.length ? <>¿En qué cita? No gastará de su bono:
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>{e.proximas.map((c: any) => (
              <button key={c.id} type="button" className="chip-sel" disabled={ocupado} onClick={() => usarEn(c.id)}>{fc(c.fecha)} · {String(c.hora || '').slice(0, 5)}</button>
            ))}</div></> : 'No tiene citas por delante.'}
        </div>
      )}
      {e.pendientes.length > 0 && (
        <div style={{ marginTop: 8, borderTop: '1px solid var(--bl)', paddingTop: 7 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: '#8A6410' }}>Vino solo uno · {e.pendientes.length} por decidir</div>
          {e.pendientes.map((p: Pendiente) => (
            <div key={p.cita.id} style={{ padding: '6px 0', fontSize: 12.5 }}>
              <div>{fc(p.cita.fecha)} {String(p.cita.hora || '').slice(0, 5)} · vino <b>{p.vino.nombre}</b>, no vino {p.falta.nombre}
                {abierta !== p.cita.id && <button type="button" className="btn btn-s btn-sm" style={{ marginLeft: 8 }} onClick={() => setAbierta(p.cita.id)}>Decidir</button>}</div>
              {abierta === p.cita.id && (
                <div style={{ display: 'grid', gap: 5, marginTop: 6 }}>
                  {DECISIONES.map(([k, t, ayuda]) => (
                    <button key={k} type="button" disabled={ocupado} onClick={() => elegir(p, k)} title={ayuda}
                      style={{ textAlign: 'left', border: '1px solid var(--bd)', background: k === 'recamara' ? 'var(--gl)' : 'var(--w)', borderRadius: 8, padding: '7px 10px', cursor: 'pointer', fontFamily: 'inherit' }}>
                      <b style={{ fontSize: 12.5 }}>{t}</b><div style={{ fontSize: 11.5, color: 'var(--gr)' }}>{ayuda}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
