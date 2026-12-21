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
const larga = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const hoyISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const fecha = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')

export default function Autovalorar() {
  const [d, setD] = useState<any>(undefined)
  const [test, setTest] = useState<any>(null)
  const [medir, setMedir] = useState<string[] | null>(null)   // ids de las medidas a medir
  const [hecho, setHecho] = useState('')
  // Valoraciones que se puso para un día (sql/app-66) y el día que elige para agendar.
  const [pend, setPend] = useState<any[]>([])
  const [dia, setDia] = useState<string | null>(null)
  const cargarPend = () => supabase.rpc('app_mis_valoraciones').then(({ data }) => setPend((data as any[]) || []))
  useEffect(() => { cargarPend() }, [])
  async function agendar() {
    if (!dia || !test) return
    const { data } = await supabase.rpc('app_agendar_valoracion', { f: dia, t: test.nombre, ejs: [] })
    setDia(null); setHecho(data ? `📅 Agendada para el ${larga(dia)}. Ese día te llegará un aviso (si tienes los avisos activados).` : 'No se pudo agendar.'); cargarPend()
    setTimeout(() => setHecho(''), 5000)
  }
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
    await supabase.rpc('app_valoracion_hecha', { vid: null, t: test.nombre })
    setMedir(null); setHecho('✓ Guardado. Tu entrenador lo verá en tu ficha.'); cargar(); cargarPend()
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
          const ag = pend.find(v => v.tipo === z.test)
          return <button key={z.test} type="button" onClick={() => setTest(t)}><Ico n={z.ico}/><b>{z.zona}</b><em>{ag ? '📅 ' + fecha(ag.fecha) : ult ? fecha(ult) : 'nunca'}</em></button>
        })}
          <Link href="/app/autovalorar/fuerza" className="zona-fz"><Ico n="pesas"/><b>Fuerza</b><em>{(() => { const ag = pend.find(v => v.tipo === 'fuerza'); return ag ? '📅 ' + fecha(ag.fecha) : '6 pruebas' })()}</em></Link>
        </div>
      </>}

      {test && prot && <>
        <p className="sub">Elige qué medir. Al lado, lo último (derecho / izquierdo).</p>
        {medibles.map(m => {
          const it = m.item ? itemDe(test.items || [], m.item) : null, u = it ? ultimo(it.nombre) : {}
          const val = u.der || u.izq ? `${u.der?.v ?? '—'}° / ${u.izq?.v ?? '—'}°` : u.uno ? `${u.uno.v}°` : 'sin medir'
          return <button key={m.id} type="button" className="mov" onClick={() => setMedir([m.id])}><b>{m.nombre}</b><em>{val}</em></button>
        })}
        {medibles.length > 1 && <button type="button" className="capp-boton" onClick={() => setMedir(medibles.map(m => m.id))}>Medir todo</button>}
        {/* Agendar: ponérsela para otro día; ese día le llega el aviso. */}
        {(() => { const ag = pend.find(v => v.tipo === test.nombre)
          return ag ? <p className="sub"><Ico n="i_calendario"/> La tienes puesta para el {larga(ag.fecha)}. <button type="button" style={{ border: 0, background: "none", color: "var(--tinta)", fontWeight: 800, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }} onClick={async () => { await supabase.rpc('app_quitar_valoracion', { vid: ag.id }); cargarPend() }}>Quitar</button></p>
            : dia === null ? <button type="button" className="capp-boton secundario" onClick={() => setDia('')}><Ico n="i_calendario"/> Agendar para otro día</button>
            : <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input type="date" min={hoyISO()} value={dia} onChange={e => setDia(e.target.value)} style={{ flex: 1, borderRadius: 12, border: '1px solid #ccd', padding: 10, fontSize: 15 }}/>
                <button type="button" className="capp-boton" disabled={!dia} onClick={agendar}>Guardar</button><button type="button" className="capp-boton secundario" style={{ marginTop: 0, width: 50 }} onClick={() => setDia(null)}>✕</button></div> })()}
        <p className="nota">Necesitas el móvil apoyado en una mesa o en el suelo, a 2–3 metros, y que se te vea entero. Las rotaciones se miden mejor en el centro.</p>
      </>}
    </main>
  )
}
