'use client'
import { Ic } from '@/lib/icons'
import { CabezaGrupo, SiNo } from './Piezas'

// AJUSTES › CLÍNICA › RECUPERACIONES. «Las sesiones corren con las citas» ya no se toca
// aquí (Manu, 28 dic): queda siempre encendido; el candado 🔒 y la estrella lo controlan.
const NOTA: React.CSSProperties = { fontSize: 11.5, color: 'var(--grl)', marginTop: 3, lineHeight: 1.45 }
const FILA: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--bl)' }

export default function RecuperacionesTab({ ajustes, set }: any) {
  const activas = ajustes.recuperaciones_activas === 'true'
  return (
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="recuperar"/> Recuperaciones</span></div>
      <div style={FILA}>
        <div><div style={{ fontSize: 14, fontWeight: 600 }}>Permitir recuperaciones</div>
          <div style={NOTA}>Los clientes pueden recuperar las clases que pierden.</div></div>
        <SiNo v={activas} on={v => set('recuperaciones_activas', v ? 'true' : 'false')}/>
      </div>
      {activas && (
        <div className="g2" style={{ marginTop: 12 }}>
          <div className="field">
            <label>Plazo para recuperar (días)</label>
            <input className="input" type="number" value={ajustes.recuperaciones_plazo_dias || '30'} onChange={e => set('recuperaciones_plazo_dias', e.target.value)}/>
            <div style={NOTA}>Si el cliente se da de baja, pierde las que tenga pendientes.</div>
          </div>
          <div className="field">
            <label>Máximo al mes</label>
            <input className="input" type="number" value={ajustes.recuperaciones_max_mes || '0'} onChange={e => set('recuperaciones_max_mes', e.target.value)}/>
            <div style={NOTA}>0 = sin límite.</div>
          </div>
          <div className="field" style={{ gridColumn: '1/-1' }}>
            <label>Aviso mínimo para que la falta se pueda recuperar (horas)</label>
            <input className="input" type="number" value={ajustes.recuperaciones_aviso_horas || '0'} onChange={e => set('recuperaciones_aviso_horas', e.target.value)} style={{ maxWidth: 140 }}/>
            <div style={NOTA}>0 = siempre se puede recuperar, avise cuando avise.</div>
          </div>
        </div>
      )}

      <div style={{ marginTop: 18 }}/>
      <CabezaGrupo t="Sesiones muy largas" ayuda="Un recordatorio, no cambia nada solo."/>
      <div className="field">
        <label>Avisar cuando una sesión lleve activa (días)</label>
        <input className="input" type="number" min={7} value={ajustes.sesion_aviso_dias || '90'} onChange={e => set('sesion_aviso_dias', e.target.value)} style={{ maxWidth: 140 }}/>
        <div style={NOTA}>En la ficha, en Entreno, la sesión sale con «⏱ N días». Finalizarla lo decides tú.</div>
      </div>
    </div>
  )
}
