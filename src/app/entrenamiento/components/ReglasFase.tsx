'use client'
import { useState } from 'react'
import { useConfigTrabajo } from '@/lib/usarTrabajo'
import { categoriaDe } from '@/lib/etiquetas'
import { contiene } from '@/lib/texto'
import { nombreRegla, sinReglas, gesto, type ReglasFase as Reglas } from '@/lib/reglasFase'

// ---------------------------------------------------------------------------
// «QUÉ SE TRABAJA EN ESTA FASE», plegado bajo cada fase del ciclo (maqueta
// «reglas de fase»). Dos líneas: ▲ Más y ✕ No hacer. Se elige de las capacidades y de
// las etiquetas que ya tienen los ejercicios. Ver lib/reglasFase.
// ---------------------------------------------------------------------------

const NOMBRE_CAT: Record<string, string> = { movimiento: 'movimiento', articulacion: 'articulación', musculo: 'músculo', zona: 'zona' }

export default function ReglasFase({ reglas, etiquetas, ejercicios = [], onCambio }: { reglas?: Reglas | null, etiquetas: any[], ejercicios?: any[], onCambio: (r: Reglas) => void }) {
  const cfg = useConfigTrabajo()
  const [abierto, setAbierto] = useState(false)
  const [buscando, setBuscando] = useState<null | { lado: 'mas' | 'no', q: string }>(null)
  /* ARTICULACIÓN ELEGIDA: ahora sus movimientos. «Rodilla · Flexión» es un solo chip. */
  const [art, setArt] = useState<null | { lado: 'mas' | 'no', id: string }>(null)
  const r: Reglas = { mas: reglas?.mas || [], no: reglas?.no || [] }
  const resumen = sinReglas(r) ? 'todo permitido'
    : [r.mas.length ? 'Más: ' + r.mas.slice(0, 3).map(k => nombreRegla(k, cfg, etiquetas)).join(', ') + (r.mas.length > 3 ? '…' : '') : '',
       r.no.length ? `${r.no.length} no` : ''].filter(Boolean).join(' · ')

  // Lo que se puede elegir: capacidades y etiquetas (sin familias, que son de la biblioteca).
  const opciones = (q: string) => {
    const caps = cfg.intensidades.map(i => ({ k: 'cap:' + i.id, n: i.nombre, t: 'capacidad' }))
    // Sin familias (son de la biblioteca) ni movimientos sueltos: el movimiento se elige
    // después de su articulación.
    const ets = etiquetas.map((e: any) => ({ e, c: categoriaDe(etiquetas, e) }))
      .filter(x => x.c !== 'familia' && x.c !== 'movimiento')
      .map(x => ({ k: x.e.id, n: x.e.nombre, t: NOMBRE_CAT[x.c] || x.c || 'etiqueta' }))
    const ya = new Set([...r.mas, ...r.no])
    // TODAS, en una lista que se desplaza (antes se cortaba en 14 y no se llegaba al resto).
    // Primero las capacidades; luego las etiquetas por orden alfabético.
    return [...caps, ...ets.sort((a, b) => a.n.localeCompare(b.n, 'es'))].filter(o => !ya.has(o.k) && (!q.trim() || contiene(o.n, q)))
  }
  const poner = (lado: 'mas' | 'no', k: string) => onCambio({ ...r, [lado]: [...r[lado], k] })
  const esArt = (id: string) => { const e = etiquetas.find((x: any) => x.id === id); return !!e && categoriaDe(etiquetas, e) === 'articulacion' }
  // Los movimientos de esa articulación: primero los que más llevan los ejercicios con ella.
  const movsDe = (a: string) => {
    const cuenta: Record<string, number> = {}
    ejercicios.forEach((ej: any) => (ej?.anatomia?.acc || []).forEach((x: any) => { if (x?.a === a && x?.m) cuenta[x.m] = (cuenta[x.m] || 0) + 1 }))
    const todos = etiquetas.filter((e: any) => categoriaDe(etiquetas, e) === 'movimiento')
    return todos.map((e: any) => ({ id: e.id, n: e.nombre, c: cuenta[e.id] || 0 }))
      .sort((x: any, y: any) => y.c - x.c || x.n.localeCompare(y.n, 'es'))
  }
  const quitar = (lado: 'mas' | 'no', k: string) => onCambio({ ...r, [lado]: r[lado].filter(x => x !== k) })

  const linea = (lado: 'mas' | 'no') => (
    <div style={{ display: 'grid', gridTemplateColumns: '96px 1fr', gap: 8, alignItems: 'start' }}>
      <span style={{ fontSize: 12, fontWeight: 600, paddingTop: 4, color: lado === 'mas' ? 'var(--gd)' : 'var(--red)' }}>{lado === 'mas' ? '▲ Más' : '✕ No hacer'}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
        {r[lado].map(k => (
          <span key={k} style={{ fontSize: 12, padding: '3px 6px 3px 10px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', gap: 4,
            border: `1.5px solid ${lado === 'mas' ? 'var(--g)' : '#e7b9b9'}`, background: lado === 'mas' ? 'var(--gl)' : '#fbecec', color: lado === 'mas' ? 'var(--gd)' : 'var(--red)' }}>
            {nombreRegla(k, cfg, etiquetas)}
            <button type="button" onClick={() => quitar(lado, k)} aria-label="Quitar"
              style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', fontSize: 13, lineHeight: 1, padding: '0 2px' }}>×</button>
          </span>
        ))}
        {buscando?.lado === lado
          ? <span style={{ display: 'grid', gap: 4, width: '100%' }}>
              <input className="input" autoFocus value={buscando.q} placeholder="Buscar: fuerza, rodilla, suelo pélvico…"
                onChange={e => setBuscando({ lado, q: e.target.value })} onBlur={() => setTimeout(() => setBuscando(null), 150)}
                style={{ width: 240, fontSize: 12, padding: '5px 9px' }}/>
              {/* En la página, no flotando: flotando, el modal lo cortaba y solo se veían tres. */}
              <span style={{ background: '#fff', border: '1px solid var(--bd)',
                borderRadius: 9, maxWidth: 380, maxHeight: 300, overflowY: 'auto', display: 'block' }}>
                {opciones(buscando.q).map(o => (
                  <button key={o.k} type="button" onMouseDown={e => { e.preventDefault(); if (esArt(o.k)) { setArt({ lado, id: o.k }); setBuscando(null); return } poner(lado, o.k); setBuscando({ lado, q: '' }) }}
                    style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 10, padding: '6px 10px', border: 0, background: 'none',
                      textAlign: 'left', fontFamily: 'inherit', fontSize: 12.5, cursor: 'pointer', color: 'var(--n)' }}>
                    <span>{o.n}</span><small style={{ color: 'var(--grl)' }}>{o.t}</small>
                  </button>))}
                {!opciones(buscando.q).length && <span style={{ display: 'block', padding: '6px 10px', fontSize: 12, color: 'var(--grl)' }}>Nada con ese nombre</span>}
              </span>
            </span>
          : art?.lado === lado ? (() => {
              const nA = etiquetas.find((e: any) => e.id === art.id)?.nombre || ''
              const usados = movsDe(art.id)
              const con = usados.filter((m: any) => m.c > 0), resto = usados.filter((m: any) => m.c === 0)
              const chip = (k: string, t: string) => r[lado].includes(k)
                ? <span key={k} style={{ fontSize: 12, padding: '3px 9px', borderRadius: 99, background: 'var(--gl)', color: 'var(--gd)' }}>✓ {t}</span>
                : <button key={k} type="button" onClick={() => poner(lado, k)}
                    style={{ fontSize: 12, padding: '3px 9px', borderRadius: 99, border: '1.5px solid var(--bd)', background: '#fff', cursor: 'pointer', fontFamily: 'inherit' }}>{t}</button>
              return <span style={{ display: 'grid', gap: 5, background: '#fff', border: '1px solid var(--bd)', borderRadius: 9, padding: '8px 10px', width: '100%' }}>
                <span style={{ fontSize: 12, color: 'var(--gr)' }}><b>{nA}</b>: ¿qué movimientos? (o toda la articulación)</span>
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {chip(art.id, `Toda la ${nA.toLowerCase()}`)}
                  {(con.length ? con : resto).map((m: any) => chip(gesto(art.id, m.id), m.n))}
                </span>
                {con.length > 0 && resto.length > 0 && <details><summary style={{ fontSize: 11.5, color: 'var(--grl)', cursor: 'pointer' }}>Otros movimientos</summary>
                  <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>{resto.map((m: any) => chip(gesto(art.id, m.id), m.n))}</span></details>}
                <button type="button" className="btn btn-s btn-sm" style={{ justifySelf: 'start' }} onClick={() => setArt(null)}>Listo</button>
              </span>
            })()
          : <button type="button" onClick={() => setBuscando({ lado, q: '' })}
              style={{ fontSize: 12, padding: '3px 10px', borderRadius: 99, border: '1.5px dashed var(--bd)', background: '#fff', color: 'var(--grl)', cursor: 'pointer', fontFamily: 'inherit' }}>+ añadir</button>}
      </div>
    </div>
  )

  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" onClick={() => setAbierto(a => !a)}
        style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, color: 'var(--gd)', display: 'flex', gap: 6 }}>
        {abierto ? '▾' : '▸'} Qué se trabaja en esta fase <small style={{ color: 'var(--grl)' }}>· {resumen}</small>
      </button>
      {abierto && <div style={{ marginTop: 8, background: '#faf8f4', borderRadius: 9, padding: '10px 12px', display: 'grid', gap: 8 }}>
        {linea('mas')}
        {linea('no')}
        <div style={{ fontSize: 11, color: 'var(--grl)' }}>Sin nada, la fase lo permite todo. Una etiqueta cuenta con lo que cuelga de ella (un músculo con sus partes).</div>
      </div>}
    </div>
  )
}
