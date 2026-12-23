'use client'
import { Ic } from '@/lib/icons'
import { CAPS_ORDEN, TABLA_DEFECTO, tablaDe, tramoDe, type FilaEst } from '@/lib/dosisCap'
import { leerConfigTrabajo } from '@/lib/trabajo'

/* APP DE CLIENTES · ESTÍMULOS (Manu, 22 dic): repes, cuántas deben quedar en la recámara y
   descanso de cada estímulo. Lo pone el centro; el cliente no lo cambia. La app lo usa en
   «Hazme» y «Mis sesiones» cuando el cliente activa verificar el esfuerzo o los descansos. */
export const CLAVE_APP_ESTIMULOS = 'app_estimulos'
export default function EstimulosApp({ ajustes, set }: { ajustes: Record<string, string>, set: (k: string, v: string) => void }) {
  let raw: any = {}; try { raw = JSON.parse(ajustes[CLAVE_APP_ESTIMULOS] || '{}') } catch { raw = {} }
  // Las repes y el descanso salen de Intensidades (arriba); aquí solo la recámara (23 dic).
  const cfg = leerConfigTrabajo(ajustes)
  const t = tablaDe(raw?.rir ? raw : { rir: raw }, cfg)
  const poner = (k: string, c: keyof FilaEst, v: string) => {
    const n = Math.max(0, Number(v.replace(',', '.')) || 0)
    const r = Object.fromEntries(Object.keys(t).map(x => [x, { rirMin: t[x].rirMin, rirMax: t[x].rirMax }]))
    set(CLAVE_APP_ESTIMULOS, JSON.stringify({ ...r, [k]: { ...r[k], [c]: n } }))
  }
  const corto: React.CSSProperties = { fontSize: 12.5, padding: '5px 7px', width: 64, textAlign: 'center' }
  const etq: React.CSSProperties = { fontSize: 10.5, color: 'var(--grl)', display: 'block', marginBottom: 2 }
  return (
    <div className="card">
      <div className="card-title" style={{ justifyContent: 'space-between' }}>
        <span className="ct-l"><Ic name="fuerza"/> App de clientes · Recámara por estímulo</span>
        <button className="btn btn-t btn-sm" onClick={() => { if (confirm('¿Volver a los valores de partida?')) set(CLAVE_APP_ESTIMULOS, JSON.stringify(Object.fromEntries(Object.entries(TABLA_DEFECTO).map(([x, f]) => [x, { rirMin: f.rirMin, rirMax: f.rirMax }])))) }}>Restaurar</button>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 10 }}>
        La app de clientes usa las mismas repes y descansos que <b>Intensidades</b> (arriba): se cambian allí y valen para las dos.
        Aquí solo la <b>recámara buena</b> («te quedan»), que el programa no tiene: si al cliente le quedan más repes, la app le
        dice que suba peso; si le quedan menos, que baje. El cliente no lo puede cambiar.
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        {CAPS_ORDEN.map(([k, nom]) => { const f = t[k]; return (
          <div key={k} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10, padding: '8px 10px', borderRadius: 10, background: '#fff', boxShadow: '0 1px 5px rgba(38,40,37,.08)' }}>
            <b style={{ flex: '1 1 150px', fontSize: 13 }}>{nom}</b>
            <label><span style={etq}>Repes (de Intensidades)</span><b style={{ display: 'block', fontSize: 13, padding: '5px 0' }}>{tramoDe(k, cfg)}</b></label>
            <label><span style={etq}>Te quedan (recámara)</span><span style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
              <input className="input" style={corto} value={f.rirMin} onChange={e => poner(k, 'rirMin', e.target.value)}/><span style={{ fontSize: 11, color: 'var(--grl)' }}>a</span>
              <input className="input" style={corto} value={f.rirMax} onChange={e => poner(k, 'rirMax', e.target.value)}/></span></label>
            <label><span style={etq}>Descanso (de Intensidades)</span><b style={{ display: 'block', fontSize: 13, padding: '5px 0' }}>{f.descanso} s</b></label>
          </div>) })}
      </div>
    </div>
  )
}
