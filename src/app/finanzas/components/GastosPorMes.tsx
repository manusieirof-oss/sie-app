'use client'
import { useMemo, useState } from 'react'
import BotonVista from '@/components/BotonVista'
import { CATEGORIAS_GASTO } from '@/lib/gastos'

// ---------------------------------------------------------------------------
// GASTOS POR MES: una tabla para ver de un vistazo en qué se va el dinero.
// Filas = cada tipo de gasto (se despliega en sus conceptos), columnas = meses,
// a la derecha el total de cada cosa y abajo el total del mes.
//
// Todo SIN IVA y con la SS de empresa dentro, igual que el beneficio: el IVA no
// es gasto tuyo (te lo devuelve Hacienda) y si se mezclara, el alquiler pesaría
// un 21 % más de lo que cuesta de verdad. El capital del préstamo tampoco cuenta.
//
// El botón cambia la vista: euros, qué parte del gasto del mes es cada cosa, o
// cuánto de lo que facturas se va en cada cosa.
// ---------------------------------------------------------------------------

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const VISTAS = [{ k: 'eur', t: '€' }, { k: 'pct', t: '% del mes' }, { k: 'ing', t: '% de ingresos' }]
const AYUDA: Record<string, string> = {
  eur: 'Euros, sin IVA',
  pct: 'Qué parte del gasto del mes es cada cosa',
  ing: 'Cuánto de lo que facturas se va en cada cosa',
}

/** Lo que cuesta de verdad: base + parte exenta + SS de empresa. Sin IVA. */
const costeDe = (g: any) => {
  const base = g.base_imponible != null ? Number(g.base_imponible) : Number(g.importe) || 0
  return base + (Number(g.importe_exento) || 0) + (Number(g.ss_empresa) || 0)
}

export default function GastosPorMes({ gastos = [], facturas = [], ingresos = [], mesRef }: any) {
  const [vista, setVista] = useState('eur')
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({})
  const anio = String(mesRef || '').slice(0, 4) || String(new Date().getFullYear())

  const d = useMemo(() => {
    const delAnio = gastos.filter((g: any) => String(g.fecha || '').startsWith(anio))
    // Solo los meses que tienen algo: enero a agosto vacíos no dicen nada.
    const conDatos = new Set<number>()
    delAnio.forEach((g: any) => conDatos.add(Number(String(g.fecha).slice(5, 7)) - 1))
    const meses = Array.from(conDatos).sort((a, b) => a - b)
    const orden = [...CATEGORIAS_GASTO.map(c => c.id as string), 'Sin categoría']
    const cats: Record<string, { meses: number[], est: boolean[], conceptos: Record<string, { meses: number[], est: boolean[] }> }> = {}
    delAnio.forEach((g: any) => {
      const m = Number(String(g.fecha).slice(5, 7)) - 1
      const c = g.categoria || 'Sin categoría'
      const n = (g.concepto || 'Sin concepto').trim()
      const cat = (cats[c] ||= { meses: Array(12).fill(0), est: Array(12).fill(false), conceptos: {} })
      const con = (cat.conceptos[n] ||= { meses: Array(12).fill(0), est: Array(12).fill(false) })
      const v = costeDe(g)
      cat.meses[m] += v; con.meses[m] += v
      if (g.estimado) { cat.est[m] = true; con.est[m] = true }
    })
    const filas = Object.entries(cats).sort((a, b) => {
      const ia = orden.indexOf(a[0]), ib = orden.indexOf(b[0])
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    })
    const totMes = Array(12).fill(0)
    filas.forEach(([, c]) => c.meses.forEach((v, i) => { totMes[i] += v }))
    // Ingresos sin IVA de cada mes: facturas de SIE y lo metido a mano.
    const ingMes = Array(12).fill(0)
    facturas.forEach((f: any) => {
      if (!String(f.fecha_expedicion || '').startsWith(anio)) return
      ingMes[Number(String(f.fecha_expedicion).slice(5, 7)) - 1] += Number(f.base_total) || 0
    })
    ingresos.forEach((i: any) => {
      if (!String(i.fecha || '').startsWith(anio)) return
      ingMes[Number(String(i.fecha).slice(5, 7)) - 1] += i.base_imponible != null ? Number(i.base_imponible) : Number(i.importe) || 0
    })
    return { meses, filas, totMes, ingMes }
  }, [gastos, facturas, ingresos, anio])

  const { meses, filas, totMes, ingMes } = d
  const sumaGastos = meses.reduce((s, m) => s + totMes[m], 0)
  const sumaIng = meses.reduce((s, m) => s + ingMes[m], 0)

  const eur = (v: number) => v ? `${Math.round(v).toLocaleString('es-ES')} €` : '—'
  const pct = (v: number, de: number) => v && de ? `${Math.round(v / de * 100)}%` : '—'
  const celda = (v: number, m: number) => vista === 'eur' ? eur(v) : vista === 'pct' ? pct(v, totMes[m]) : pct(v, ingMes[m])
  const total = (v: number) => vista === 'eur' ? eur(v) : vista === 'pct' ? pct(v, sumaGastos) : pct(v, sumaIng)

  const th: React.CSSProperties = { textAlign: 'right', color: 'var(--grl)', fontWeight: 600, fontSize: 10, padding: '5px 8px' }
  const td: React.CSSProperties = { textAlign: 'right', padding: '7px 8px', borderTop: '1px solid var(--bd)', whiteSpace: 'nowrap', fontSize: 12 }
  const tdTot: React.CSSProperties = { ...td, background: 'var(--bl)', color: 'var(--gd)', fontWeight: 700, position: 'relative' }
  const prev = '#7A5800'

  if (!meses.length) return <div style={{ fontSize: 12, color: 'var(--grl)', padding: 20 }}>No hay gastos en {anio}.</div>

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 10 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Gastos por mes · {anio}</div>
          <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 2 }}>{AYUDA[vista]}. <span style={{ color: prev }}>En ocre, meses con previsiones sin confirmar.</span></div>
        </div>
        <BotonVista ciclo valor={vista} onChange={setVista} opciones={VISTAS} titulo="Euros, % del mes o % de ingresos"/>
      </div>
      {/* El velo: al cambiar de vista la tabla entra suave, como en la ficha. */}
      <div key={vista} style={{ overflowX: 'auto', animation: 'gpm-velo .25s ease' }}>
        <style>{`@keyframes gpm-velo{from{opacity:0}to{opacity:1}}`}</style>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>
            <th style={{ ...th, textAlign: 'left' }}></th>
            {meses.map(m => <th key={m} style={th}>{MESES[m]}</th>)}
            <th style={{ ...th, background: 'var(--bl)', color: 'var(--gd)' }}>Total</th>
          </tr></thead>
          <tbody>
            {filas.map(([cat, c]) => {
              const t = meses.reduce((s, m) => s + c.meses[m], 0)
              const abierta = !!abiertas[cat]
              const conceptos = Object.entries(c.conceptos).sort((a, b) => meses.reduce((s, m) => s + b[1].meses[m], 0) - meses.reduce((s, m) => s + a[1].meses[m], 0))
              return [
                <tr key={cat} style={{ cursor: 'pointer' }} onClick={() => setAbiertas(a => ({ ...a, [cat]: !a[cat] }))}>
                  <td style={{ ...td, textAlign: 'left', fontWeight: 600 }}>{abierta ? '▾' : '▸'} {cat}</td>
                  {meses.map(m => <td key={m} style={{ ...td, fontWeight: 600, color: c.est[m] ? prev : undefined }}>{celda(c.meses[m], m)}</td>)}
                  <td style={tdTot}>
                    <div style={{ position: 'absolute', right: 8, bottom: 3, height: 3, borderRadius: 2, background: 'var(--g)', opacity: .35, width: sumaGastos ? `${Math.max(2, t / sumaGastos * 80)}px` : 0 }}/>
                    {total(t)}
                  </td>
                </tr>,
                ...(abierta ? conceptos.map(([n, x]) => (
                  <tr key={cat + n}>
                    <td style={{ ...td, textAlign: 'left', paddingLeft: 24, fontSize: 11, color: 'var(--gr)' }}>{n}</td>
                    {meses.map(m => <td key={m} style={{ ...td, fontSize: 11, color: x.est[m] ? prev : 'var(--gr)' }}>{celda(x.meses[m], m)}</td>)}
                    <td style={{ ...tdTot, fontSize: 11, fontWeight: 600 }}>{total(meses.reduce((s, m) => s + x.meses[m], 0))}</td>
                  </tr>
                )) : []),
              ]
            })}
            <tr>
              <td style={{ ...td, textAlign: 'left', fontWeight: 800, borderTop: '2px solid var(--g)' }}>Total del mes</td>
              {meses.map(m => <td key={m} style={{ ...td, fontWeight: 800, borderTop: '2px solid var(--g)' }}>
                {vista === 'eur' ? eur(totMes[m]) : vista === 'pct' ? (totMes[m] ? '100%' : '—') : pct(totMes[m], ingMes[m])}</td>)}
              <td style={{ ...tdTot, color: 'var(--n)', fontWeight: 800, borderTop: '2px solid var(--g)' }}>
                {vista === 'eur' ? eur(sumaGastos) : vista === 'pct' ? '100%' : pct(sumaGastos, sumaIng)}</td>
            </tr>
            {vista === 'ing' && (
              <tr>
                <td style={{ ...td, textAlign: 'left', fontSize: 11, color: 'var(--grl)' }}>Facturado sin IVA</td>
                {meses.map(m => <td key={m} style={{ ...td, fontSize: 11, color: 'var(--grl)' }}>{eur(ingMes[m])}</td>)}
                <td style={{ ...td, fontSize: 11, color: 'var(--grl)' }}>{eur(sumaIng)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
