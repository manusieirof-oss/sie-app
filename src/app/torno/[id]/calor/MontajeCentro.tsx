'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { CLAVE_AJUSTE, leerConfigTrabajo, type ConfigTrabajo } from '@/lib/trabajo'
import { OrdenMontaje } from '@/app/ajustes/components/EntrenadorTab'

/** ORDEN Y MONTAJE DEL CENTRO (lo que salió de Ajustes), dentro de «Ajustes de la sesión».
 *  Vale para TODOS los clientes; se guarda al momento solo esta parte de la configuración. */
export default function MontajeCentro() {
  const [cfg, setCfg] = useState<ConfigTrabajo | null>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    supabase.from('ajustes').select('valor').eq('clave', CLAVE_AJUSTE).maybeSingle()
      .then(({ data }) => setCfg(leerConfigTrabajo(data ? { [CLAVE_AJUSTE]: (data as any).valor || '' } : {})))
  }, [])
  async function poner(c: ConfigTrabajo) {
    setCfg(c); setMsg('Guardando…')
    const { data } = await supabase.from('ajustes').select('valor').eq('clave', CLAVE_AJUSTE).maybeSingle()
    let g: any = {}; try { g = JSON.parse((data as any)?.valor || '{}') || {} } catch {}
    const { error } = await supabase.from('ajustes').upsert({ clave: CLAVE_AJUSTE, valor: JSON.stringify({ ...g, orden: c.orden, estilo: c.estilo }) }, { onConflict: 'clave' })
    setMsg(error ? 'No se ha podido guardar: ' + error.message : '✓ Guardado para todo el centro')
  }
  if (!cfg) return <div className="mc-nota">Cargando…</div>
  return <div>
    <div style={{ fontSize: 12, color: 'var(--gr)', margin: '0 0 8px' }}>Esto es <b>del centro</b>: vale para todos los clientes. {msg && <b style={{ color: msg.startsWith('✓') ? 'var(--gd)' : 'var(--gr)' }}>{msg}</b>}</div>
    <OrdenMontaje cfg={cfg} poner={poner}/>
  </div>
}
