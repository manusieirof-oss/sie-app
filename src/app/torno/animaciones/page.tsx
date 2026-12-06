'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { animacionSugerida, animacionAuto, resolverEtiquetas } from '@/lib/anim3d/asignar'
import { gestoDe } from '@/lib/anim3d/generador'

/**
 * LAS ANIMACIONES DE LA BIBLIOTECA (torno). Cuántos ejercicios tienen la suya hecha a
 * medida, cuántos un borrador sacado de sus etiquetas y cuántos ninguna, y de estos qué
 * les falta para tenerla. Primero los que más se usan (lo hecho en clase en 6 meses).
 */
type Estado = 'medida' | 'borrador' | 'ninguna'
export default function AnimacionesBiblioteca() {
  const router = useRouter()
  const [ejs, setEjs] = useState<any[] | null>(null)
  const [ets, setEts] = useState<any[]>([])
  const [usos, setUsos] = useState<Record<string, number>>({})
  const [ver, setVer] = useState<Estado>('ninguna')
  const [error, setError] = useState('')
  useEffect(() => {
    // Primero la biblioteca (se ve enseguida); lo que se usa llega después y reordena.
    ;(async () => {
      try {
        const [e, et] = await Promise.all([
          traerTodo<any>((d, h) => supabase.from('ejercicios').select('id,nombre,etiquetas,anatomia,animacion,por_defecto,imagen_url,practica').order('nombre').order('id').range(d, h)),
          supabase.from('etiquetas').select('id,nombre,categoria,padre_id'),
        ])
        if (e.error) setError('No se ha podido leer la biblioteca: ' + e.error)
        setEts(et.data || []); setEjs((e.filas || []).filter((x: any) => !x.practica))
      } catch (x: any) { setError(String(x?.message || x)); setEjs([]) }
    })()
    ;(async () => {
      try {
        const desde = new Date(Date.now() - 91 * 864e5).toISOString().slice(0, 10)
        const rg = await traerTodo<any>((d, h) => supabase.from('registros_ejercicio').select('ejercicio_id,fecha').gte('fecha', desde).not('ejercicio_id', 'is', null).order('id').range(d, h), { tope: 20000 })
        const dias: Record<string, Set<string>> = {}
        ;(rg.filas || []).forEach((r: any) => { if (r.ejercicio_id) (dias[r.ejercicio_id] ||= new Set()).add(r.fecha) })
        setUsos(Object.fromEntries(Object.entries(dias).map(([k, v]) => [k, v.size])))
      } catch { /* sin usos: por nombre */ }
    })()
  }, [])
  const res = useMemo(() => resolverEtiquetas(ets), [ets])
  const filas = useMemo(() => (ejs || []).map(e => {
    const guardada = e.animacion && e.animacion.mov !== 'ninguno'
    const estado: Estado = guardada || animacionSugerida(e.nombre) ? 'medida' : animacionAuto(e, res) ? 'borrador' : 'ninguna'
    // Qué le falta (solo para las que no tienen).
    const acc: any[] = Array.isArray(e.anatomia?.acc) ? e.anatomia.acc : []
    const conMov = acc.filter(x => x?.m)
    const posicion = (e.etiquetas || []).some((id: string) => res(id)?.cat === 'posicion')
    let falta = ''
    if (estado === 'ninguna') {
      if (!conMov.length) falta = 'Le falta articulación · movimiento en su anatomía'
      else {
        const pares = conMov.map(x => `${res(x.a)?.nombre || '?'} · ${res(x.m)?.nombre || '?'}`)
        falta = conMov.some(x => gestoDe(res(x.a)?.nombre || '', res(x.m)?.nombre || '')) ? '' : `Gesto aún no hecho: ${pares.slice(0, 2).join(', ')}`
      }
    }
    return { e, estado, falta, posicion, usos: usos[e.id] || 0 }
  }).sort((a, b) => b.usos - a.usos || String(a.e.nombre).localeCompare(String(b.e.nombre))), [ejs, res, usos])
  const n = (s: Estado) => filas.filter(f => f.estado === s).length
  if (!ejs) return <div style={{ padding: 30, color: 'var(--grl)' }}>Mirando la biblioteca…{error && <div style={{ color: 'var(--red)', marginTop: 8 }}>{error}</div>}</div>
  const lista = filas.filter(f => f.estado === ver)
  const tarjeta = (s: Estado, t: string, sub: string, color: string) => (
    <button type="button" onClick={() => setVer(s)} style={{ flex: '1 1 200px', textAlign: 'left', border: `2px solid ${ver === s ? color : 'var(--bd)'}`, background: '#fff', borderRadius: 14, padding: '12px 14px', cursor: 'pointer', fontFamily: 'inherit' }}>
      <div style={{ fontSize: 26, fontWeight: 700, color }}>{n(s)}</div><div style={{ fontWeight: 600 }}>{t}</div><div style={{ fontSize: 12, color: 'var(--gr)' }}>{sub}</div>
    </button>)
  return (
    <div style={{ padding: '18px 20px', maxWidth: 1000, margin: '0 auto' }}>
      <button className="btn btn-t btn-sm" onClick={() => router.back()}>← Volver</button>
      <h2 style={{ margin: '12px 0 4px' }}>Animaciones 3D de la biblioteca</h2>
      <div style={{ fontSize: 13, color: 'var(--gr)', marginBottom: 14 }}>Los que más se usan (3 meses), primero. Toca uno para abrirlo en el torno y ajustar su animación.</div>
      {error && <div style={{ color: 'var(--red)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        {tarjeta('medida', 'Hechas a medida', 'por su nombre o guardadas a mano', '#3E7179')}
        {tarjeta('borrador', 'Borrador de sus etiquetas', 'conviene revisarlas', '#B8862F')}
        {tarjeta('ninguna', 'Sin animación', 'les falta algo en sus etiquetas', '#C25B5B')}
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        {lista.map(f => (
          <button key={f.e.id} type="button" onClick={() => router.push(`/torno/amasar/${f.e.id}`)}
            style={{ display: 'grid', gridTemplateColumns: '44px 1fr auto', gap: 10, alignItems: 'center', textAlign: 'left', background: '#fff', border: '1px solid var(--bd)', borderRadius: 10, padding: '6px 10px', cursor: 'pointer', fontFamily: 'inherit' }}>
            <span style={{ width: 44, height: 44, borderRadius: 8, overflow: 'hidden', background: 'var(--bl)' }}>{f.e.imagen_url ? <img src={f.e.imagen_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : null}</span>
            <span><b style={{ fontSize: 13.5 }}>{f.e.nombre}</b>
              {f.estado === 'ninguna' && <span style={{ display: 'block', fontSize: 12, color: '#C25B5B' }}>{[f.falta, !f.posicion ? 'Le falta la posición' : ''].filter(Boolean).join(' · ') || 'Revisar sus etiquetas'}</span>}</span>
            <small style={{ color: 'var(--grl)', whiteSpace: 'nowrap' }}>{f.usos ? `${f.usos} días en 3 meses` : 'sin usar'}</small>
          </button>))}
        {!lista.length && <div style={{ color: 'var(--grl)', padding: 20 }}>Ninguno aquí.</div>}
      </div>
    </div>
  )
}
