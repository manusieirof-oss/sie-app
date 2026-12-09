'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { hoyISO } from '@/lib/fechas'
import { ultimosResultadosDe, evaluaItem, esPatologia } from '@/lib/tests'
import { crearEvaluacionSuelta, anadirAEvaluacion, fechaEn, type OrigenEvaluacion, type TestPedido } from '@/lib/evaluaciones'
import ExploradorTests from '@/components/ExploradorTests'

// ---------------------------------------------------------------------------
// PROGRAMAR UNA EVALUACIÓN: qué tests o ítems se le van a medir y para cuándo.
//
// Arriba sale LO QUE TIENE QUE MEJORAR (los ítems que dieron mal en sus últimos tests, y
// lo que pida quien lo abre: los criterios de una fase, por ejemplo), y se marcan los que
// se quieran. Se puede añadir cualquier otro test o ítem de la biblioteca. Sin ítems
// marcados de un test, se mide el test entero.
//
// Suelta: crea una evaluación con su fecha (sale en la ficha y en el taller ese día).
// Añadir: lo suma a una evaluación que ya existe (la de una fase de su ciclo).
// ---------------------------------------------------------------------------

export type Sugerido = { test_id: string, items: string[], motivo: string }
type Sel = Record<string, { test: any, items: string[], entero: boolean }>

export default function ProgramarEvaluacion({ pacienteId, origen = 'ficha', evaluacionId, sugeridos = [], titulo, onCerrar, onHecho }: {
  pacienteId: string
  origen?: OrigenEvaluacion
  /** Si se pasa, se añade a esa evaluación (la de una fase) en vez de crear una suelta. */
  evaluacionId?: string | null
  sugeridos?: Sugerido[]
  titulo?: string
  onCerrar: () => void
  onHecho: () => void
}) {
  const [tests, setTests] = useState<any[]>([])
  const [etiquetas, setEtiquetas] = useState<any[]>([])
  const [mejorar, setMejorar] = useState<{ test: any, items: string[], motivo: string }[]>([])
  const [sel, setSel] = useState<Sel>({})
  const [buscando, setBuscando] = useState(false)
  const [fecha, setFecha] = useState(evaluacionId ? '' : fechaEn('1m'))
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    (async () => {
      const [{ data: ts }, { data: ets }, ult] = await Promise.all([
        supabase.from('tests').select('*').is('archivado_el', null).order('nombre'),
        supabase.from('etiquetas').select('*'),
        ultimosResultadosDe(pacienteId),
      ])
      const lista = ts || []
      setTests(lista); setEtiquetas(ets || [])
      // Lo que dio mal en su último resultado de cada test (positivo y sus ítems marcados o fuera de regla).
      const porTest: Record<string, { test: any, items: string[], motivo: string }> = {}
      for (const s of sugeridos) {
        const t = lista.find((x: any) => x.id === s.test_id); if (!t) continue
        const p = (porTest[t.id] ||= { test: t, items: [], motivo: s.motivo })
        s.items.forEach(i => { if (!p.items.includes(i)) p.items.push(i) })
      }
      for (const r of ult) {
        if (r.resultado !== 'positivo') continue
        const t = lista.find((x: any) => x.id === r.test_id); if (!t) continue
        const malos = (r.items_resultado || []).filter((it: any) => it?.marcado === true || evaluaItem(it) === true).map((it: any) => String(it.nombre))
        const p = (porTest[t.id] ||= { test: t, items: [], motivo: `positivo el ${new Date(r.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` })
        malos.forEach((i: string) => { if (!p.items.includes(i)) p.items.push(i) })
      }
      setMejorar(Object.values(porTest))
      // Lo que pide quien lo abre (criterios de fase) ya sale marcado.
      const pre: Sel = {}
      for (const s of sugeridos) { const t = lista.find((x: any) => x.id === s.test_id); if (t) pre[t.id] = { test: t, items: [...s.items], entero: s.items.length === 0 } }
      setSel(pre)
    })()
  }, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps

  const alternarItem = (t: any, item: string) => setSel(prev => {
    const n = { ...prev }, x = n[t.id] ? { ...n[t.id], items: [...n[t.id].items] } : { test: t, items: [] as string[], entero: false }
    x.items = x.items.includes(item) ? x.items.filter(i => i !== item) : [...x.items, item]
    x.entero = false
    if (x.items.length === 0) delete n[t.id]; else n[t.id] = x
    return n
  })
  const alternarEntero = (t: any) => setSel(prev => {
    const n = { ...prev }
    if (n[t.id]?.entero) delete n[t.id]; else n[t.id] = { test: t, items: [], entero: true }
    return n
  })
  const elegidos = Object.values(sel)
  const extra = useMemo(() => elegidos.filter(x => !mejorar.some(m => m.test.id === x.test.id)), [elegidos, mejorar])

  async function guardar() {
    const pedidos: TestPedido[] = elegidos.map(x => ({ test_id: x.test.id, items: x.entero ? [] : x.items }))
    if (pedidos.length === 0) { alert('Marca al menos un test o un ítem.'); return }
    setGuardando(true)
    const r = evaluacionId
      ? await anadirAEvaluacion(evaluacionId, pedidos, fecha || null)
      : await crearEvaluacionSuelta({ pacienteId, fecha: fecha || hoyISO(), origen, tests: pedidos })
    setGuardando(false)
    if (r.ok === false) { alert('No se ha podido guardar: ' + r.error + '\n\n(¿Se ha ejecutado sql/evaluaciones-sueltas.sql?)'); return }
    onHecho()
  }

  const fila = (t: any, items: string[], destacados: string[] = []) => (
    <div key={t.id} style={{ border: '1px solid var(--bd)', borderRadius: 10, marginBottom: 8, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: 'var(--bl)' }}>
        <b style={{ fontSize: 13, fontWeight: 600 }}>{t.nombre}</b>
        <label style={{ marginLeft: 'auto', fontSize: 12, display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
          <input type="checkbox" checked={!!sel[t.id]?.entero} onChange={() => alternarEntero(t)}/> Test entero</label>
      </div>
      {items.map(i => (
        <label key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px', borderTop: '1px solid var(--bd)', fontSize: 12.5, cursor: 'pointer' }}>
          <input type="checkbox" checked={!!sel[t.id]?.items.includes(i)} onChange={() => alternarItem(t, i)}/>
          {destacados.includes(i) && <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#E08C80' }}/>}
          {esPatologia(t, i) ? <span style={{ color: '#A3245B', fontWeight: 600 }}>🩺 {i}</span> : i}
        </label>
      ))}
    </div>
  )

  return (
    <div className="modal-bg" style={{ zIndex: 210 }} onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="modal" style={{ maxWidth: 680, width: '96vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-title"><span>{titulo || (evaluacionId ? 'Añadir a la evaluación' : 'Programar una evaluación')}</span>
          <button className="modal-close" onClick={onCerrar}>✕</button></div>
        <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase', letterSpacing: .4, margin: '2px 0 8px' }}>🔧 Lo que tiene que mejorar</div>
          {mejorar.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--grl)', marginBottom: 10 }}>Ningún test suyo ha quedado positivo. Añade el que quieras medir.</div>}
          {mejorar.map(m => (
            <div key={m.test.id}>
              <div style={{ fontSize: 11, color: 'var(--grl)', margin: '0 0 3px 2px' }}>{m.motivo}</div>
              {fila(m.test, Array.from(new Set([...m.items, ...(m.test.items || []).map((i: any) => String(i.nombre))])).filter(Boolean), m.items)}
            </div>
          ))}
          {extra.length > 0 && <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase', letterSpacing: .4, margin: '12px 0 8px' }}>➕ Añadidos</div>}
          {extra.map(x => fila(x.test, (x.test.items || []).map((i: any) => String(i.nombre)).filter(Boolean)))}
          <button type="button" className="btn btn-s btn-sm" onClick={() => setBuscando(true)} style={{ marginTop: 4 }}>+ Añadir otro test o ítem</button>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--grl)', textTransform: 'uppercase', letterSpacing: .4, margin: '16px 0 8px' }}>📅 {evaluacionId ? 'Día (vacío = el de la evaluación)' : 'Para cuándo'}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['2s', '1m', '2m', '3m', '6m'] as const).map(k => {
              const f = fechaEn(k), on = fecha === f
              return <button key={k} type="button" className={`chip-sel ${on ? 'on' : ''}`} onClick={() => setFecha(f)}>
                {k === '2s' ? '2 semanas' : k === '1m' ? '1 mes' : `${k[0]} meses`}</button>
            })}
            <input type="date" className="input" value={fecha} onChange={e => setFecha(e.target.value)} style={{ width: 160 }}/>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 6 }}>Saldrá en su ficha y, desde ese día, arriba en el taller hasta que se mida.</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button className="btn btn-d btn-sm" onClick={onCerrar}>Cancelar</button>
          <button className="btn btn-p btn-sm" disabled={guardando || elegidos.length === 0} onClick={guardar}>
            {guardando ? 'Guardando…' : `Guardar${elegidos.length ? ` · ${elegidos.length} ${elegidos.length === 1 ? 'test' : 'tests'}` : ''}`}</button>
        </div>
      </div>
      {buscando && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 220, background: 'var(--w)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px', borderBottom: '1px solid var(--bd)' }}>
            <div style={{ fontSize: 15, fontWeight: 500 }}>Qué test añadir</div>
            <button className="modal-close" onClick={() => setBuscando(false)}>✕</button></div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 18px' }}>
            <ExploradorTests tests={tests} etiquetas={etiquetas} autoFocus yaAnadidos={Object.keys(sel)}
              onAbrir={(t: any) => { setBuscando(false); setSel(p => ({ ...p, [t.id]: { test: t, items: [], entero: true } })) }}/>
          </div>
        </div>
      )}
    </div>
  )
}
