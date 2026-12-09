'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'

// ---------------------------------------------------------------------------
// EL CANDADO DE FINANZAS: un código de 4 cifras cada vez que se entra.
//
// Para el día que el ordenador se queda con la sesión abierta: quien se siente
// delante ve la agenda, pero no el dinero. El código se comprueba en Supabase
// (finanzas_pin_ok) y nunca viaja al navegador. Al salir de Finanzas se olvida
// y vuelve a pedirse.
// ---------------------------------------------------------------------------

export default function CandadoFinanzas({ onAbierto }: { onAbierto: () => void }) {
  const [hay, setHay] = useState<boolean | null>(null)
  const [pin, setPin] = useState('')
  const [mal, setMal] = useState(false)
  const [mirando, setMirando] = useState(false)

  useEffect(() => {
    supabase.rpc('finanzas_pin_hay').then(({ data, error }) => {
      // Sin la función (SQL sin ejecutar) o sin código puesto: no se bloquea.
      if (error || !data) { setHay(false); onAbierto(); return }
      setHay(true)
    })
  }, [])

  async function comprobar(p: string) {
    setMirando(true)
    const { data } = await supabase.rpc('finanzas_pin_ok', { p })
    setMirando(false)
    if (data === true) { onAbierto(); return }
    setMal(true); setPin('')
    setTimeout(() => setMal(false), 600)
  }

  function tecla(n: string) {
    if (mirando) return
    if (n === '⌫') { setPin(p => p.slice(0, -1)); return }
    if (pin.length >= 4) return
    const p = pin + n
    setPin(p)
    if (p.length === 4) comprobar(p)
  }

  useEffect(() => {
    if (!hay) return
    const k = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) tecla(e.key)
      else if (e.key === 'Backspace') tecla('⌫')
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (!hay) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '50vh' }}>
      <span style={{ color: 'var(--grl)', fontSize: 12 }}>Verificando acceso...</span>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: 16 }}>
      <style>{`@keyframes cf-mal{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}`}</style>
      <div style={{ color: 'var(--gd)' }}><Ic name="candado" size={34} strokeWidth={1.5}/></div>
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--n)' }}>Código de Finanzas</div>
      <div style={{ display: 'flex', gap: 12, animation: mal ? 'cf-mal .3s' : undefined }}>
        {[0, 1, 2, 3].map(i => (
          <span key={i} style={{ width: 14, height: 14, borderRadius: '50%', border: `2px solid ${mal ? 'var(--red)' : 'var(--gd)'}`,
            background: i < pin.length ? (mal ? 'var(--red)' : 'var(--gd)') : 'transparent', transition: 'background .1s' }}/>
        ))}
      </div>
      <div style={{ fontSize: 11, color: mal ? 'var(--red)' : 'var(--grl)', height: 14 }}>{mal ? 'Código incorrecto' : mirando ? 'Comprobando…' : ''}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 64px)', gap: 10 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((n, i) => n === '' ? <span key={i}/> : (
          <button key={i} type="button" onClick={() => tecla(n)}
            style={{ height: 64, borderRadius: '50%', border: '1px solid var(--bd)', background: 'var(--w)', fontSize: n === '⌫' ? 18 : 22,
              fontWeight: 300, color: 'var(--n)', cursor: 'pointer', fontFamily: 'inherit' }}>{n}</button>
        ))}
      </div>
    </div>
  )
}

/** Poner, cambiar o quitar el código. Solo lo ve dirección. */
export function ModalCodigoFinanzas({ onCerrar }: { onCerrar: () => void }) {
  const [hay, setHay] = useState<boolean | null>(null)
  const [actual, setActual] = useState('')
  const [nuevo, setNuevo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)
  useEffect(() => { supabase.rpc('finanzas_pin_hay').then(({ data, error }) => { if (error) setError('Falta ejecutar sql/finanzas-pin.sql'); setHay(!!data) }) }, [])

  async function guardar(quitar = false) {
    setError(null)
    if (!quitar && !/^[0-9]{4}$/.test(nuevo)) { setError('El código tiene que ser de 4 cifras.'); return }
    const { error } = await supabase.rpc('finanzas_pin_poner', { actual: actual || null, nuevo: quitar ? null : nuevo })
    if (error) { setError(error.message.replace(/codigo/g, 'código').replace(/direccion/g, 'dirección')); return }
    setHecho(quitar ? 'Código quitado: Finanzas ya no lo pide.' : 'Código guardado. Lo pedirá cada vez que entres en Finanzas.')
  }
  const campo = (v: string, set: (s: string) => void, ph: string) => (
    <input className="input" inputMode="numeric" type="password" maxLength={4} value={v} placeholder={ph}
      onChange={e => set(e.target.value.replace(/\D/g, '').slice(0, 4))} style={{ letterSpacing: 8, fontSize: 18, textAlign: 'center', width: 140 }}/>
  )
  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ maxWidth: 360 }}>
        <div className="modal-title"><span>Código de Finanzas</span><button className="modal-close" onClick={onCerrar}>✕</button></div>
        {hecho ? (
          <div style={{ fontSize: 13, color: 'var(--gd)', padding: '6px 0 4px' }}>{hecho}</div>
        ) : hay === null ? null : (
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
            {hay && <div style={{ display: 'grid', gap: 4, justifyItems: 'center' }}><span style={{ fontSize: 11, color: 'var(--grl)' }}>Código actual</span>{campo(actual, setActual, '••••')}</div>}
            <div style={{ display: 'grid', gap: 4, justifyItems: 'center' }}><span style={{ fontSize: 11, color: 'var(--grl)' }}>{hay ? 'Código nuevo' : 'Pon un código de 4 cifras'}</span>{campo(nuevo, setNuevo, '••••')}</div>
            {error && <div style={{ fontSize: 11.5, color: 'var(--red)' }}>{error}</div>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-p btn-sm" onClick={() => guardar(false)}>Guardar</button>
              {hay && <button className="btn btn-d btn-sm" onClick={() => guardar(true)}>Quitar código</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
