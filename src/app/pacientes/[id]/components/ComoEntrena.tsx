'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import ReglasFase from '@/app/entrenamiento/components/ReglasFase'
import { useConfigTrabajo } from '@/lib/usarTrabajo'
import { ESTILO_DEFECTO, leerPrefPaciente, guardarPrefPaciente, hayGusta, textoGusta, type PrefPaciente } from '@/lib/estiloEntreno'
import GustaEntrenar from '@/components/GustaEntrenar'

/**
 * CÓMO LE GUSTA ENTRENAR (ficha). Con el interruptor encendido, el creador automático usa
 * esto; cada opción puede quedarse en «Centro» (lo de Ajustes) o tener lo suyo. «Que no
 * haga» vale para todas sus sesiones, haya ciclo o no (se suma a lo que prohíba la fase).
 */
export default function ComoEntrena({ pacienteId, editable = true }: { pacienteId: string, editable?: boolean }) {
  const cfg = useConfigTrabajo()
  const [p, setP] = useState<PrefPaciente | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [ets, setEts] = useState<any[]>([])
  const [ejs, setEjs] = useState<any[]>([])
  const [error, setError] = useState('')
  useEffect(() => { leerPrefPaciente(pacienteId).then(x => setP(x || {})) }, [pacienteId])
  // Las etiquetas y la biblioteca, para el cuerpo 3D de «Que no haga»: solo al abrir.
  useEffect(() => {
    if (!abierto || ets.length) return
    supabase.from('etiquetas').select('*').then(({ data }) => setEts(data || []))
    traerTodo<any>((d, h) => supabase.from('ejercicios').select('id,nombre,etiquetas,anatomia').order('id').range(d, h)).then(r => setEjs(r.filas || []))
  }, [abierto]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return null
  const centro = { ...ESTILO_DEFECTO, ...(cfg.estilo || {}) }
  const guardar = async (n: PrefPaciente) => { setP(n); setError(''); const r = await guardarPrefPaciente(pacienteId, n); if (!r.ok) setError(r.error) }
  const pon = (k: keyof PrefPaciente, v: any) => guardar({ ...p, [k]: v })
  const nom: Record<string, string> = { poca: 'Poca', media: 'Media', mucha: 'Mucha', mezcla: 'Mezclado', bloques: 'Por bloques', ejercicio: 'Ejercicio a ejercicio', superserie: 'Superserie', circuito: 'Circuito', true: 'Sí', false: 'No' }
  const fila = (k: keyof PrefPaciente, t: string, ops: any[]) => (
    <div key={k} style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 10, alignItems: 'center', padding: '6px 0', borderTop: '1px solid #f1efea' }}>
      <span style={{ fontSize: 13 }}>{t}</span>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        <button type="button" disabled={!editable} className={`chip-sel ${p[k] === undefined || p[k] === null ? 'on' : ''}`} title="Sigue lo del centro (Ajustes)"
          onClick={() => pon(k, undefined)}>Centro · {nom[String((centro as any)[k])]}</button>
        {ops.map(v => <button key={String(v)} type="button" disabled={!editable} className={`chip-sel ${p[k] === v ? 'on' : ''}`} onClick={() => pon(k, v)}>{nom[String(v)]}</button>)}
      </span>
    </div>)
  const nNo = (p.no || []).length
  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" onClick={() => setAbierto(a => !a)} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, color: 'var(--n)' }}>
          {abierto ? '▾' : '▸'} Cómo le gusta entrenar</button>
        <small style={{ color: 'var(--grl)' }}>{p.activo ? `lo suyo${hayGusta(p.gusta) ? ` · le gusta más: ${textoGusta(p.gusta)}` : ''}${nNo ? ` · ${nNo} que no haga` : ''}` : 'lo del centro'}</small>
        <label style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: editable ? 'pointer' : 'default' }}>
          <input type="checkbox" disabled={!editable} checked={!!p.activo} onChange={e => guardar({ ...p, activo: e.target.checked })}/> Usar al crear sesiones</label>
      </div>
      {error && <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 6 }}>{error}</div>}
      {abierto && <div style={{ marginTop: 8, opacity: p.activo ? 1 : .55 }}>
        {fila('variedad', 'Variedad', ['poca', 'media', 'mucha'])}
        {fila('ritmo', 'Ritmo de la parte principal', ['mezcla', 'bloques'])}
        {fila('pareja', 'Descanso activo', [true, false])}
        {fila('movInicio', 'Movilidad en el calentamiento', [true, false])}
        {fila('org', 'Organización', ['ejercicio', 'superserie', 'circuito'])}
        {/* LE GUSTARÍA TRABAJAR MÁS: llena el hueco que deja la fase al crear sesiones. */}
        <div style={{ background: '#FFF8E6', border: '1px dashed #E0B44C', borderRadius: 10, padding: '6px 12px', margin: '8px 0' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#A15C00', letterSpacing: .5, paddingTop: 4 }}>LE GUSTARÍA TRABAJAR MÁS</div>
          <GustaEntrenar valor={p.gusta} editable={editable} onCambio={g => pon('gusta', g)}/>
        </div>
        <div style={{ borderTop: '1px solid #f1efea', paddingTop: 4 }}>
          {ets.length > 0 ? <ReglasFase soloNo titulo="Que no haga" reglas={{ mas: [], no: p.no || [] }} etiquetas={ets} ejercicios={ejs}
            onCambio={r => editable && pon('no', r.no)} /> : <div style={{ fontSize: 12, color: 'var(--grl)', paddingTop: 6 }}>Cargando…</div>}
        </div>
        {!p.activo && <div style={{ fontSize: 12, color: 'var(--gr)', marginTop: 8 }}>Apagado: al crear sesiones se usa lo del centro. Enciende «Usar al crear sesiones» para que cuente lo suyo.</div>}
      </div>}
    </div>
  )
}
