'use client'
import { useEffect } from 'react'
import GustaEntrenar from '@/components/GustaEntrenar'
import DesdeUltima from './DesdeUltima'
import { leerPrefPaciente, type PrefPaciente } from '@/lib/estiloEntreno'

/**
 * Paso de la revaloración: CÓMO QUIERE ENTRENAR. Sale relleno con lo de su ficha
 * (Cómo le gusta entrenar); al guardar la revaloración, lo cambiado queda en su perfil
 * y se enciende «Usar al crear sesiones».
 */
export default function PasoGusta({ form, up, modo, previo }: any) {
  const anterior = previo?.valoracion || null
  const pid = form.paciente_id
  const pref: PrefPaciente | undefined = form.pref_rev
  useEffect(() => {
    if (!pid || (pref && (pref as any)._de === pid)) return
    leerPrefPaciente(pid).then(x => up('pref_rev', { ...(x || {}), _de: pid }))
  }, [pid]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!pref) return <div className="card"><div style={{ color: 'var(--grl)', fontSize: 13 }}>Cargando…</div></div>
  const pon = (k: string, v: any) => up('pref_rev', { ...pref, [k]: v, _tocado: true })
  const VAR: [string, string][] = [['poca', 'Poca'], ['media', 'Media'], ['mucha', 'Mucha']]
  return (<>
    <div className="card">
      <div className="card-title">¿Qué te gustaría trabajar más?</div>
      <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 6 }}>
        Sale relleno con lo de su ficha. Lo que cambies se guarda en su perfil y se usa al crear sus sesiones, siempre detrás de sus condiciones y de lo que pida la fase.
      </div>
      <GustaEntrenar apilado valor={pref.gusta} onCambio={g => pon('gusta', g)}/>
      <div style={{ marginTop: 8 }}>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 3 }}>Variedad (cuánto cambia de lo que ya hacía)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <button type="button" className={`chip-sel ${!pref.variedad ? 'on' : ''}`} onClick={() => pon('variedad', undefined)}>Centro</button>
          {VAR.map(([id, n]) => <button key={id} type="button" className={`chip-sel ${pref.variedad === id ? 'on' : ''}`} onClick={() => pon('variedad', id)}>{n}</button>)}
        </div>
      </div>
    </div>
    {/* DESDE LA ÚLTIMA VALORACIÓN: cifras, cuerpo 3D, cómo estaba y lo que pidió, junto a las píldoras. */}
    {modo === 'revaloracion' && pid && anterior?.fecha && <div style={{ marginTop: 8 }}><DesdeUltima pacienteId={pid} anterior={anterior} borgHoy={form.borg} estresHoy={form.estres}/></div>}
  </>)
}
