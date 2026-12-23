'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { factoresDe, textoAjuste, tipoDe } from '@/lib/dosisCap'

/* INFO DE UNA SESIÓN SUYA (Manu, 22 dic): qué tipo de entreno es (sus partes, cada ejercicio
   con su estímulo), cuándo la tiene puesta y su HISTORIAL (cuándo la hizo). sql/app-86. */
const PARTES: [string, string][] = [['calentar', 'Calentamiento'], ['principal', 'Parte principal'], ['calma', 'Vuelta a la calma']]
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
export default function SesionInfo({ s, onCerrar }: { s: any, onCerrar: () => void }) {
  const [bib, setBib] = useState<Record<string, any>>({})
  const [hist, setHist] = useState<any[] | null>(null)
  useEffect(() => {
    supabase.rpc('app_biblioteca').then(({ data }) => setBib(Object.fromEntries(((data as any[]) || []).map(e => [e.id, e]))))
    supabase.rpc('app_historial_sesion', { sid: s.id }).then(({ data, error }) => setHist(error ? [] : (data as any[]) || []))
  }, [s.id])
  const items = (s.ejercicios || []).map((id: string, k: number) => ({ id, parte: (s.partes || [])[k] || 'principal', aj: (s.ajustes || [])[k] || {} }))
  return <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
    <div className="capp-hoja capp-ses-info" role="dialog" aria-label={s.nombre}>
      <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
      <h3>{s.nombre}</h3>
      <p className="sub">Unos {Math.max(1, items.length * 2)} min · {items.length} ejercicios
        {(s.dias || []).length > 0 ? ` · ${(s.dias as number[]).map(x => DIAS[x - 1]).join(' ')}${s.hora ? ` a las ${s.hora}` : ''}` : ' · sin día puesto'}</p>
      {(s.verificar || s.descansos) && <p className="sub">{[s.verificar && 'Verifica el esfuerzo', s.descansos && 'Descansos según el estímulo'].filter(Boolean).join(' · ')}</p>}
      <h4>Estructura</h4>
      <p className="sub">Parte principal: uno a uno (todas las series de un ejercicio y luego el siguiente). Calentamiento y vuelta a la calma, siempre uno a uno.</p>
      {PARTES.map(([k, t]) => { const xs = items.filter((x: any) => x.parte === k); if (!xs.length) return null
        return <div key={k} className="parte"><h4>{t}</h4>{xs.map((x: any, i: number) => { const e = bib[x.id]
          return <div key={x.id + i} className="ej">{e?.imagen ? <img src={e.imagen} alt=""/> : <span className="img"/>}
            <span><b>{e?.nombre || '…'}</b><small>{tipoDe(k, e?.int, e?.nombre) === 'principal' ? textoAjuste(x.aj, /tiempo/.test(e?.medida || '')) : factoresDe(k, x.aj, e?.int, e?.nombre).join(' · ')}</small></span></div> })}</div> })}
      <h4>Historial</h4>
      {hist === null ? <p className="sub">Cargando…</p> : !hist.length ? <p className="sub">Aún no la has hecho.</p>
        : <div className="hist">{hist.map((h, k) => <div key={k}><b>{new Date(h.fecha + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
          <span>{h.hechos} de {h.total} ejercicios · {h.series} series</span></div>)}</div>}
    </div>
  </div>
}
