'use client'
import { useState } from 'react'
import { useConfigTrabajo } from '@/lib/usarTrabajo'
import { categoriaDe } from '@/lib/etiquetas'
import FiltroCuerpo from '@/components/FiltroCuerpo'
import { nombreRegla, sinReglas, esCap, esGesto, gesto, type ReglasFase as Reglas, type QueCopiar } from '@/lib/reglasFase'

// ---------------------------------------------------------------------------
// «QUÉ SE TRABAJA EN ESTA FASE», plegado bajo cada fase del ciclo. Dos líneas: ▲ Más y
// ✕ No hacer. Las capacidades se tocan aquí; lo del cuerpo (músculos, articulaciones,
// movimientos, agarres…) se elige con el MISMO FILTRO DEL CUERPO EN 3D de la biblioteca
// (el buscador de texto era un lío: salían nombres repetidos sin saber de qué eran).
// Un movimiento va siempre con su articulación: articulación + movimiento elegidos juntos
// se guardan como «Rodilla · Flexión». Ver lib/reglasFase.
// ---------------------------------------------------------------------------

export default function ReglasFase({ reglas, etiquetas, ejercicios = [], onCambio, copiar, soloNo, titulo }: { reglas?: Reglas | null, etiquetas: any[], ejercicios?: any[], onCambio: (r: Reglas) => void
  /** Solo la línea «✕ No hacer» (lo que un paciente no debe hacer nunca, en su ficha). */
  soloNo?: boolean, titulo?: string
  /** Copiar lo de esta fase a otra o a todas: los nombres de las otras fases y qué hacer. */
  copiar?: { otras: { i: number, nombre: string }[], onCopiar: (destinos: number[], que: QueCopiar) => void } }) {
  // Qué se copia: todo, o solo una de las dos listas (p. ej. «no arrodillarse» a todas).
  const [que, setQue] = useState<QueCopiar>('todo')
  const cfg = useConfigTrabajo()
  const [abierto, setAbierto] = useState(false)
  const [caps, setCaps] = useState<null | 'mas' | 'no'>(null)
  const [cuerpo, setCuerpo] = useState<null | { lado: 'mas' | 'no', sel: string[], pares: Record<string, string[]> }>(null)
  const r: Reglas = { mas: reglas?.mas || [], no: reglas?.no || [] }
  const resumen = sinReglas(r) ? 'todo permitido'
    : [r.mas.length ? 'Más: ' + r.mas.slice(0, 3).map(k => nombreRegla(k, cfg, etiquetas)).join(', ') + (r.mas.length > 3 ? '…' : '') : '',
       r.no.length ? `${r.no.length} no` : ''].filter(Boolean).join(' · ')
  const cat = (id: string) => { const e = etiquetas.find((x: any) => x.id === id); return e ? categoriaDe(etiquetas, e) : '' }

  const quitar = (lado: 'mas' | 'no', k: string) => onCambio({ ...r, [lado]: r[lado].filter(x => x !== k) })
  const alternarCap = (lado: 'mas' | 'no', k: string) => onCambio({ ...r, [lado]: r[lado].includes(k) ? r[lado].filter(x => x !== k) : [...r[lado], k] })

  // Lo del cuerpo de esa línea, deshecho en etiquetas sueltas para el filtro.
  const abrirCuerpo = (lado: 'mas' | 'no') => {
    const sel = new Set<string>(), pares: Record<string, string[]> = {}
    r[lado].filter(k => !esCap(k)).forEach(k => {
      if (esGesto(k)) { const [a, m] = k.slice(5).split('|'); sel.add(a); (pares[a] ||= []).push(m) } else sel.add(k)
    })
    setCuerpo({ lado, sel: Array.from(sel), pares })
  }
  // Y de vuelta: articulación + movimiento → «Rodilla · Flexión»; lo demás, tal cual.
  const cerrarCuerpo = () => {
    if (!cuerpo) return
    const arts = cuerpo.sel.filter(id => cat(id) === 'articulacion')
    const movs = cuerpo.sel.filter(id => cat(id) === 'movimiento')
    const resto = cuerpo.sel.filter(id => !arts.includes(id) && !movs.includes(id))
    if (movs.length) alert('Los movimientos sueltos no se guardan: elígelos arriba, debajo de su articulación (por ejemplo, Escápula → Retracción).')
    // Cada articulación con sus movimientos elegidos arriba; sin ninguno, la articulación entera.
    const nuevos = [...resto, ...arts.flatMap(a => (cuerpo.pares[a] || []).length ? cuerpo.pares[a].map(m => gesto(a, m)) : [a])]
    onCambio({ ...r, [cuerpo.lado]: [...r[cuerpo.lado].filter(k => esCap(k)), ...nuevos] })
    setCuerpo(null)
  }

  const boton = (t: string, fn: () => void) => <button type="button" onClick={fn}
    style={{ fontSize: 12, padding: '3px 10px', borderRadius: 99, border: '1.5px dashed var(--bd)', background: '#fff', color: 'var(--gd)', cursor: 'pointer', fontFamily: 'inherit' }}>{t}</button>

  const linea = (lado: 'mas' | 'no') => (
    <div style={{ display: 'grid', gridTemplateColumns: '96px 1fr', gap: 8, alignItems: 'start' }}>
      <span style={{ fontSize: 12, fontWeight: 600, paddingTop: 4, color: lado === 'mas' ? 'var(--gd)' : 'var(--red)' }}>{lado === 'mas' ? '▲ Más' : '✕ No hacer'}</span>
      <div style={{ display: 'grid', gap: 6 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
          {r[lado].map(k => (
            <span key={k} style={{ fontSize: 12, padding: '3px 6px 3px 10px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', gap: 4,
              border: `1.5px solid ${lado === 'mas' ? 'var(--g)' : '#e7b9b9'}`, background: lado === 'mas' ? 'var(--gl)' : '#fbecec', color: lado === 'mas' ? 'var(--gd)' : 'var(--red)' }}>
              {nombreRegla(k, cfg, etiquetas)}
              <button type="button" onClick={() => quitar(lado, k)} aria-label="Quitar"
                style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', fontSize: 13, lineHeight: 1, padding: '0 2px' }}>×</button>
            </span>
          ))}
          {boton(caps === lado ? 'Listo' : '+ capacidad', () => setCaps(c => c === lado ? null : lado))}
          {boton('+ del cuerpo', () => abrirCuerpo(lado))}
        </div>
        {caps === lado && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {cfg.intensidades.map(i => { const k = 'cap:' + i.id, on = r[lado].includes(k)
            return <button key={k} type="button" className={`chip-sel ${on ? 'on' : ''}`} onClick={() => alternarCap(lado, k)}>{i.nombre}</button> })}
        </div>}
      </div>
    </div>
  )

  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" onClick={() => setAbierto(a => !a)}
        style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, color: 'var(--gd)', display: 'flex', gap: 6 }}>
        {abierto ? '▾' : '▸'} {titulo || 'Qué se trabaja en esta fase'} <small style={{ color: 'var(--grl)' }}>· {resumen}</small>
      </button>
      {abierto && <div style={{ marginTop: 8, background: '#faf8f4', borderRadius: 9, padding: '10px 12px', display: 'grid', gap: 8 }}>
        {!soloNo && linea('mas')}
        {linea('no')}
        <div style={{ fontSize: 11, color: 'var(--grl)' }}>{soloNo ? 'Lo que no debe hacer nunca: el creador automático no lo propone.' : 'Sin nada, la fase lo permite todo.'} Para un movimiento, marca en el cuerpo la articulación y elige arriba su movimiento.</div>
        {/* COPIAR A OTRA FASE (o a todas): se sustituye lo que tuvieran. */}
        {copiar && copiar.otras.length > 0 && !sinReglas(r) && <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12, color: 'var(--gr)' }}>
          Copiar
          <select className="input" style={{ width: 'auto', fontSize: 12, padding: '3px 8px' }} value={que} onChange={e => setQue(e.target.value as QueCopiar)}>
            <option value="todo">todo</option>
            <option value="mas">solo ▲ Más</option>
            <option value="no">solo ✕ No hacer</option>
          </select>
          a
          <select className="input" style={{ width: 'auto', fontSize: 12, padding: '3px 8px' }} value="" onChange={e => {
            const v = e.target.value; if (!v) return
            const dest = v === 'todas' ? copiar.otras.map(o => o.i) : [Number(v)]
            const nombres = v === 'todas' ? 'todas las demás fases' : `«${copiar.otras.find(o => o.i === Number(v))?.nombre}»`
            const loQue = que === 'todo' ? 'lo de esta fase' : que === 'mas' ? 'el ▲ Más de esta fase' : 'el ✕ No hacer de esta fase'
            const pisa = que === 'todo' ? 'Lo que tuvieran se sustituye.' : `Su ${que === 'mas' ? '▲ Más' : '✕ No hacer'} se sustituye; lo otro se queda.`
            if (confirm(`¿Copiar ${loQue} a ${nombres}? ${pisa}`)) copiar.onCopiar(dest, que)
          }}>
            <option value="">elige…</option>
            <option value="todas">Todas las demás fases</option>
            {copiar.otras.map(o => <option key={o.i} value={o.i}>{o.nombre}</option>)}
          </select>
        </div>}
      </div>}
      {cuerpo && etiquetas.length > 0 && <FiltroCuerpo etiquetas={etiquetas} ejercicios={ejercicios} valor={cuerpo.sel}
        onChange={v => setCuerpo(c => c && { ...c, sel: v })} onCerrar={cerrarCuerpo}
        pares={{ valor: cuerpo.pares, onChange: v => setCuerpo(c => c && { ...c, pares: v }) }}
        titulo={cuerpo.lado === 'mas' ? '▲ Lo que más se trabaja' : '✕ Lo que no se hace'} textoCerrar="Listo"/>}
    </div>
  )
}
