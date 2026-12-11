'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { supabase } from '@/lib/supabase'
import { PROTOCOLOS, itemDe } from '@/lib/camara'
import { resultadoDeTest, conOtroLado } from '@/lib/tests'
import type { PorLado } from '@/components/CamaraTest'
import Ico from '../Ico'
import { ZONAS_CAMARA } from '../autoTests'

// AUTOVALORARSE CON LA CÁMARA: el cliente elige la zona y el movimiento, se mide con la
// cámara del móvil (la misma de SIE) y lo guarda en su ficha como «hecho por el cliente».
// Solo los movimientos que la cámara mide bien (las rotaciones se miden en el centro).
// Datos: app_tests_camara() y app_guardar_autovaloracion() (sql/app-33).
const CamaraTest = dynamic(() => import('@/components/CamaraTest'), { ssr: false })
const LADO = { izquierdo: 'izq', derecho: 'der' } as Record<string, string>
const fecha = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')

export default function Autovalorar() {
  const [d, setD] = useState<any>(undefined)
  const [test, setTest] = useState<any>(null)
  const [medir, setMedir] = useState<string[] | null>(null)   // ids de las medidas a medir
  const [hecho, setHecho] = useState('')
  const cargar = () => supabase.rpc('app_tests_camara').then(({ data, error }) => setD(error ? null : data || null))
  useEffect(() => { cargar() }, [])
  // Desde «Mejorar»: ?test=Nombre del test
  useEffect(() => {
    if (!d?.tests) return
    const t = new URLSearchParams(window.location.search).get('test')
    if (t && !test) { const x = d.tests.find((y: any) => y.nombre === t); if (x) setTest(x) }
  }, [d]) // eslint-disable-line react-hooks/exhaustive-deps

  if (d === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (!d) return <div className="capp-centro"><h1>Aún no está listo</h1><p>Vuelve en un rato.</p><p><Link href="/app/estado">Volver</Link></p></div>

  const prot = test ? PROTOCOLOS.find(p => p.test === test.nombre) : null
  const medibles = prot ? prot.medidas.filter(m => !m.aprox) : []
  // Lo último medido de cada ítem y lado.
  const ultimo = (itemNombre: string) => {
    const out: Record<string, { v: string, f: string }> = {}
    for (const u of d.ultimos || []) if (u.test_id === test?.id) {
      const it = (u.items || []).find((i: any) => i.nombre === itemNombre && (i.valor ?? '') !== '')
      if (it) out[LADO[u.lado] || 'uno'] = { v: it.valor, f: u.fecha }
    }
    return out
  }

  async function guardar(r: PorLado) {
    const lados = Object.keys(r)
    for (const l of lados) {
      const otro = l === 'derecho' ? 'izquierdo' : l === 'izquierdo' ? 'derecho' : null
      const items = (r[l].items || []).filter((i: any) => (i.valor ?? '') !== '' || i.marcado).map((i: any) => ({ ...i, foto: undefined }))
      const res = resultadoDeTest(test, conOtroLado(r[l].items, otro && r[otro] ? r[otro].items : null))
      await supabase.rpc('app_guardar_autovaloracion', { tid: test.id, lado: l === 'bilateral' ? '' : l, items, resultado: res })
    }
    setMedir(null); setHecho('✓ Guardado. Tu entrenador lo verá en tu ficha.'); cargar()
    setTimeout(() => setHecho(''), 3500)
  }

  // En la app del cliente, la cámara frontal por defecto (si no ha elegido otra antes).
  if (test && prot && medir) { try { if (!localStorage.getItem('sie_camara')) localStorage.setItem('sie_camara', 'user') } catch {} }
  if (test && prot && medir) return (
    <div className="capp-auto-cam" data-sin-deslizar>
      <div className="cab"><button type="button" onClick={() => setMedir(null)} aria-label="Salir">✕</button><b>{test.nombre.replace(' · movilidad', '')}</b></div>
      <CamaraTest prot={{ ...prot, medidas: medibles.filter(m => medir.includes(m.id)) }} test={test} paciente={{ id: null, fecha_nacimiento: null }}
        accion={{ texto: 'Guardar', hacer: guardar }} onCerrar={() => setMedir(null)} esperar/>
    </div>
  )

  return (
    <main className="capp-col capp-auto">
      <div className="cab">
        {test ? <button type="button" onClick={() => setTest(null)} aria-label="Volver">←</button> : <Link href="/app/estado" aria-label="Volver">←</Link>}
        <b>{test ? test.nombre.replace(' · movilidad', '') : 'Autovalórate'}</b>
      </div>
      {hecho && <p className="hecho">{hecho}</p>}

      {!test && <>
        <p className="sub conico"><Ico n="camara"/> Mide tu movilidad con la cámara del móvil, en un par de minutos.</p>
        <div className="zonas">{ZONAS_CAMARA.map(z => {
          const t = (d.tests || []).find((x: any) => x.nombre === z.test); if (!t) return null
          const ult = (d.ultimos || []).filter((u: any) => u.test_id === t.id).map((u: any) => u.fecha).sort().pop()
          return <button key={z.test} type="button" onClick={() => setTest(t)}><Ico n={z.ico}/><b>{z.zona}</b><em>{ult ? fecha(ult) : 'nunca'}</em></button>
        })}</div>
      </>}

      {test && prot && <>
        <p className="sub">Elige qué medir. Al lado, lo último (derecho / izquierdo).</p>
        {medibles.map(m => {
          const it = m.item ? itemDe(test.items || [], m.item) : null, u = it ? ultimo(it.nombre) : {}
          const val = u.der || u.izq ? `${u.der?.v ?? '—'}° / ${u.izq?.v ?? '—'}°` : u.uno ? `${u.uno.v}°` : 'sin medir'
          return <button key={m.id} type="button" className="mov" onClick={() => setMedir([m.id])}><b>{m.nombre}</b><em>{val}</em></button>
        })}
        {medibles.length > 1 && <button type="button" className="capp-boton" onClick={() => setMedir(medibles.map(m => m.id))}>Medir todo</button>}
        <p className="nota">Necesitas el móvil apoyado en una mesa o en el suelo, a 2–3 metros, y que se te vea entero. Las rotaciones se miden mejor en el centro.</p>
      </>}
    </main>
  )
}
