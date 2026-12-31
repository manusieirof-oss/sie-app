'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { CLAVE_AJUSTE, leerConfigTrabajo, type ConfigTrabajo } from '@/lib/trabajo'
import { OrdenMontaje } from '@/app/ajustes/components/EntrenadorTab'

// ORDEN Y MONTAJE, EN EL TORNO (Manu, 28 dic): lo de partida de las sesiones automáticas.
// Antes estaba en Ajustes › Entrenador. Se guarda al momento (solo esta parte de la
// configuración del trabajo; lo demás se lee justo antes, para no pisarlo).
export default function MontajeTorno() {
  const router = useRouter()
  const [cfg, setCfg] = useState<ConfigTrabajo | null>(null)
  const [msg, setMsg] = useState('')
  const [aviso, setAviso] = useState('90')
  useEffect(() => {
    supabase.from('ajustes').select('clave,valor').eq('clave', CLAVE_AJUSTE).maybeSingle()
      .then(({ data }) => setCfg(leerConfigTrabajo(data ? { [CLAVE_AJUSTE]: (data as any).valor || '' } : {})))
    supabase.from('ajustes').select('valor').eq('clave', 'sesion_aviso_dias').maybeSingle().then(({ data }) => { if ((data as any)?.valor) setAviso((data as any).valor) })
  }, [])
  // SESIONES MUY LARGAS (lib/sesionViva): antes en Ajustes (Manu, 28 dic). Se guarda al salir del campo.
  async function guardarAviso() {
    const n = Math.max(7, parseInt(aviso) || 90); setAviso(String(n)); setMsg('Guardando…')
    const { error } = await supabase.from('ajustes').upsert({ clave: 'sesion_aviso_dias', valor: String(n) }, { onConflict: 'clave' })
    setMsg(error ? 'No se ha podido guardar: ' + error.message : '✓ Guardado')
  }
  async function poner(c: ConfigTrabajo) {
    setCfg(c); setMsg('Guardando…')
    const { data } = await supabase.from('ajustes').select('valor').eq('clave', CLAVE_AJUSTE).maybeSingle()
    let g: any = {}; try { g = JSON.parse((data as any)?.valor || '{}') || {} } catch {}
    const { error } = await supabase.from('ajustes').upsert({ clave: CLAVE_AJUSTE, valor: JSON.stringify({ ...g, orden: c.orden, estilo: c.estilo }) }, { onConflict: 'clave' })
    setMsg(error ? 'No se ha podido guardar: ' + error.message : '✓ Guardado')
  }
  return (
    <div style={{ maxWidth: 980, margin: '0 auto', padding: '16px 16px 60px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <button className="btn btn-t btn-sm" onClick={() => router.push('/torno')}>‹ Taller</button>
        <span style={{ flex: 1 }}/>
        <span style={{ fontSize: 12, color: 'var(--gr)' }}>{msg}</span>
      </div>
      {cfg ? <OrdenMontaje cfg={cfg} poner={poner}/> : <div style={{ color: 'var(--gr)' }}>Cargando…</div>}
      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-title"><span className="ct-l">Sesiones muy largas</span></div>
        <div className="field">
          <label>Avisar cuando una sesión lleve activa (días)</label>
          <input className="input" type="number" min={7} value={aviso} onChange={e => setAviso(e.target.value)} onBlur={guardarAviso} style={{ maxWidth: 140 }}/>
          <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 3, lineHeight: 1.45 }}>En la ficha, en Entreno, la sesión sale con «⏱ N días» para que te acuerdes de cambiarla. Solo avisa: finalizarla lo decides tú.</div>
        </div>
      </div>
    </div>
  )
}
