'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { catalogoEjercicios, olvidarCatalogo } from '@/lib/catalogoEjercicios'
import { partesMedida, idMedida, nombreMedida, type Volumen } from '@/lib/medida'
import { trabajoDe } from '@/components/TrabajoEjercicio'

// ---------------------------------------------------------------------------
// REVISAR CÓMO SE MIDE CADA EJERCICIO (Manu, 28 dic).
//
// Cada ejercicio tiene en la biblioteca su medida (reps, tiempo o metros), pero en el
// taller se puede apuntar de otra forma, y está bien: hay ejercicios que valen por reps y
// por tiempo. Aquí se ve, de un vistazo, cómo se han apuntado de verdad los últimos 60
// días frente a cómo están marcados:
//   - AL REVÉS: casi todo se apunta distinto a como está marcado → cambiar la marca.
//   - LAS DOS: se apunta de las dos formas → normal, no hay que hacer nada.
//   - ISOMÉTRICO CON REPES: un isométrico debería ir siempre por segundos.
// «Está bien así» lo quita de la lista (se guarda en ajustes_registro).
// ---------------------------------------------------------------------------
const CLAVE_OK = 'medida_revisada'
const DIAS = 60
const lleno = (v: any) => v != null && String(v).trim() !== '' && String(v) !== '0'
const NOMBRE_V: Record<Volumen, string> = { reps: 'Repes', segundos: 'Tiempo', metros: 'Metros' }
const COLOR_V: Record<Volumen, string> = { reps: '#3E7CB1', segundos: '#D4A24E', metros: '#6B9E78' }

type Fila = { ej: any, marcado: Volumen, n: Record<Volumen, number>, total: number, mayor: Volumen, cuota: number, iso: boolean, estado: 'reves' | 'dos' | 'iso' | 'bien' }
type Filtro = 'reves' | 'iso' | 'dos' | 'bien'

export default function RevisarMedida() {
  const [filas, setFilas] = useState<Fila[]>([])
  const [okIds, setOkIds] = useState<string[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('reves')
  const [haciendo, setHaciendo] = useState<string | null>(null)

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setCargando(true); setError('')
    const desde = new Date(Date.now() - DIAS * 864e5).toISOString().slice(0, 10)
    const [cat, rg, ok] = await Promise.all([
      catalogoEjercicios(),
      traerTodo((d, h) => supabase.from('registros_ejercicio').select('ejercicio_id,series').eq('finalizado', true).gte('fecha', desde).not('ejercicio_id', 'is', null).order('id').range(d, h)),
      supabase.from('ajustes_registro').select('valor').eq('clave', CLAVE_OK).maybeSingle(),
    ])
    if (cat.error || rg.error) { setError(String(cat.error || rg.error)); setCargando(false); return }
    try { setOkIds(JSON.parse((ok.data as any)?.valor || '[]')) } catch { setOkIds([]) }
    // Cada registro cuenta una vez, por cómo se apuntó (lo que tenga relleno).
    const cuenta: Record<string, Record<Volumen, number>> = {}
    for (const r of rg.filas as any[]) {
      const s = Array.isArray(r.series) ? r.series : []
      const v: Volumen | null = s.some((x: any) => lleno(x?.segundos)) ? 'segundos' : s.some((x: any) => lleno(x?.metros)) ? 'metros' : s.some((x: any) => lleno(x?.reps)) ? 'reps' : null
      if (!v) continue
      const c = cuenta[r.ejercicio_id] ||= { reps: 0, segundos: 0, metros: 0 }
      c[v]++
    }
    const out: Fila[] = []
    for (const ej of cat.filas) {
      const n = cuenta[ej.id]; if (!n) continue
      const total = n.reps + n.segundos + n.metros
      if (total < 2) continue
      const marcado = partesMedida(ej.tipo_medida).volumen
      const mayor = (['reps', 'segundos', 'metros'] as Volumen[]).reduce((a, b) => n[b] > n[a] ? b : a, 'reps')
      const iso = (trabajoDe(ej).eje || []).some((x: string) => /iso/i.test(x))
      const deMarca = n[marcado] / total
      const estado: Fila['estado'] = iso && n.reps > 0 ? 'iso' : deMarca < 0.3 ? 'reves' : deMarca < 0.7 ? 'dos' : 'bien'
      out.push({ ej, marcado, n, total, mayor, cuota: n[mayor] / total, iso, estado })
    }
    out.sort((a, b) => b.total - a.total)
    setFilas(out); setCargando(false)
  }

  const visibles = useMemo(() => filas.filter(f => f.estado === filtro && (filtro === 'bien' || !okIds.includes(f.ej.id))), [filas, filtro, okIds])
  const cuantos = (e: Filtro) => filas.filter(f => f.estado === e && (e === 'bien' || !okIds.includes(f.ej.id))).length

  async function marcarOk(id: string) {
    const l = Array.from(new Set([...okIds, id]))
    setOkIds(l)
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE_OK, valor: JSON.stringify(l) })
  }
  async function cambiar(f: Fila, a: Volumen) {
    const nuevo = idMedida(partesMedida(f.ej.tipo_medida).carga, a)
    if (!confirm(`«${f.ej.nombre}»: pasar de ${nombreMedida(f.ej.tipo_medida)} a ${nombreMedida(nuevo)}?\n\nLo ya apuntado no cambia.`)) return
    setHaciendo(f.ej.id)
    const { error } = await supabase.from('ejercicios').update({ tipo_medida: nuevo }).eq('id', f.ej.id)
    setHaciendo(null)
    if (error) { alert('No se ha podido cambiar: ' + error.message); return }
    olvidarCatalogo()
    setFilas(prev => prev.map(x => x.ej.id !== f.ej.id ? x : { ...x, ej: { ...x.ej, tipo_medida: nuevo }, marcado: a, estado: x.n[a] / x.total >= 0.7 ? 'bien' : 'dos' }))
  }

  const FILTROS: [Filtro, string, string][] = [
    ['reves', 'Al revés', 'Casi siempre se apunta distinto a como está marcado'],
    ['iso', 'Isométricos con repes', 'Un isométrico debería ir por segundos'],
    ['dos', 'De las dos formas', 'Se apunta por repes y por tiempo: normal, solo para mirar'],
    ['bien', 'Bien', 'Se apunta como está marcado'],
  ]

  return (
    <div style={{ maxWidth: 980, margin: '0 auto', padding: '20px 16px 60px' }}>
      <h1 style={{ fontSize: 22, margin: '0 0 4px' }}>Cómo se mide cada ejercicio</h1>
      <div style={{ fontSize: 13, color: 'var(--gr)', marginBottom: 14, lineHeight: 1.5 }}>
        Lo apuntado en el taller los últimos {DIAS} días frente a cómo está marcado en la biblioteca. Un ejercicio puede ir por repes o por tiempo
        según la sesión: eso está bien. Aquí salen los que <b>casi siempre</b> se apuntan al revés, para cambiar su marca. Cambiar la marca no toca lo ya apuntado.
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
        {FILTROS.map(([k, t, ay]) => (
          <button key={k} type="button" title={ay} className={`chip-sel ${filtro === k ? 'on' : ''}`} onClick={() => setFiltro(k)}>{t} · {cuantos(k)}</button>
        ))}
      </div>
      {cargando && <div style={{ color: 'var(--gr)' }}>Mirando lo apuntado…</div>}
      {error && <div style={{ color: '#b33' }}>{error}</div>}
      {!cargando && !visibles.length && <div style={{ color: 'var(--gr)' }}>Nada en esta lista.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 10 }}>
        {visibles.map(f => (
          <div key={f.ej.id} className="card" style={{ padding: 12, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div style={{ width: 56, height: 56, borderRadius: 10, background: '#f3f1ec', flexShrink: 0, overflow: 'hidden' }}>
                {f.ej.imagen_url && <img src={f.ej.imagen_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }}/>}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.25 }}>{f.ej.nombre}</div>
                <div style={{ fontSize: 12, color: 'var(--gr)', marginTop: 2 }}>
                  Marcado: <b style={{ color: COLOR_V[f.marcado] }}>{nombreMedida(f.ej.tipo_medida)}</b>{f.iso ? ' · isométrico' : ''}
                </div>
              </div>
            </div>
            {/* CÓMO SE HA APUNTADO: una barra partida, con cuántas veces cada forma. */}
            <div>
              <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', gap: 2, background: 'var(--w)' }}>
                {(['reps', 'segundos', 'metros'] as Volumen[]).filter(v => f.n[v]).map(v => (
                  <div key={v} title={`${NOMBRE_V[v]}: ${f.n[v]}`} style={{ flex: f.n[v], background: COLOR_V[v] }}/>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 10, fontSize: 11.5, color: 'var(--gr)', marginTop: 4 }}>
                {(['reps', 'segundos', 'metros'] as Volumen[]).filter(v => f.n[v]).map(v => (
                  <span key={v}><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: COLOR_V[v], marginRight: 4 }}/>{NOMBRE_V[v]} {f.n[v]}</span>
                ))}
                <span style={{ marginLeft: 'auto' }}>{f.total} veces</span>
              </div>
            </div>
            {filtro !== 'bien' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {f.estado === 'iso'
                  ? f.marcado !== 'segundos' && <button className="btn btn-p btn-sm" disabled={haciendo === f.ej.id} onClick={() => cambiar(f, 'segundos')}>Pasar a tiempo</button>
                  : f.mayor !== f.marcado && <button className="btn btn-p btn-sm" disabled={haciendo === f.ej.id} onClick={() => cambiar(f, f.mayor)}>Pasar a {NOMBRE_V[f.mayor].toLowerCase()}</button>}
                <button className="btn btn-s btn-sm" onClick={() => marcarOk(f.ej.id)}>Está bien así</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
