'use client'
import { Ic } from '@/lib/icons'
import { SiNo } from './Piezas'

// AJUSTES › CLÍNICA › APP DE CLIENTES (sql/app-17): lo que pueden hacer desde su app.
const NOTA: React.CSSProperties = { fontSize: 11.5, color: 'var(--grl)', marginTop: 3, lineHeight: 1.45 }
const FILA: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--bl)' }

export default function AppClientesTab({ ajustes, set }: any) {
  const si = (k: string) => ajustes[k] !== 'false'
  return (
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="telefono"/> App de clientes</span></div>
      <div style={FILA}>
        <div><div style={{ fontSize: 14, fontWeight: 600 }}>Pueden avisar de que no vienen</div>
          <div style={NOTA}>Su cita pasa a Cancelada (con aviso), como si llamaran al centro.</div></div>
        <SiNo v={si('app_falta_activa')} on={v => set('app_falta_activa', v ? 'true' : 'false')}/>
      </div>
      {si('app_falta_activa') && (
        <div className="field" style={{ padding: '10px 0', borderBottom: '1px solid var(--bl)' }}>
          <label>Hasta cuántas horas antes de la clase</label>
          <input className="input" type="number" min={0} value={ajustes.app_falta_horas ?? '2'} onChange={e => set('app_falta_horas', e.target.value)} style={{ maxWidth: 140 }}/>
          <div style={NOTA}>Si avisan antes, la clase queda Cancelada (con aviso). Si avisan más tarde, cuenta como Falta y no se recupera. 0 = siempre a tiempo hasta la hora de la clase.</div>
        </div>
      )}
      <div style={FILA}>
        <div><div style={{ fontSize: 14, fontWeight: 600 }}>Pueden avisar de molestias</div>
          <div style={NOTA}>Marcan la zona, cuánto les duele y qué les pasa. Os llega a su ficha (Salud · Actualmente).</div></div>
        <SiNo v={si('app_molestia_activa')} on={v => set('app_molestia_activa', v ? 'true' : 'false')}/>
      </div>
      <div style={{ ...NOTA, marginTop: 10 }}>El WhatsApp de «Habla con nosotros» se pone en Datos. Las preguntas de cómo se sintieron, en Entrenador › Percepción del cliente.</div>
    </div>
  )
}
