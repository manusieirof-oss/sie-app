'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { animacionDe, animacionSugerida, animacionAuto, resolverEtiquetas } from '@/lib/anim3d/asignar'
import { gestoDe } from '@/lib/anim3d/generador'
import { MOVIMIENTOS } from '@/lib/anim3d/movimientos'
import { fotoAnimacion } from '@/lib/anim3d/fotos'
import type { AnimEjercicio } from '@/lib/anim3d/tipos'
import Animacion3D from '@/components/Animacion3D'
import { EditorAnimacion } from '@/components/MediosEjercicio'

/**
 * LAS ANIMACIONES DE LA BIBLIOTECA (torno). Cuántos ejercicios tienen la suya hecha a
 * medida, cuántos un borrador sacado de sus etiquetas y cuántos ninguna.
 *
 * REVISOR: arriba la animación grande en marcha y debajo todas en miniatura (fotos fijas,
 * para que cargue rápido aunque sean cientos). "Está bien" guarda la animación en el
 * ejercicio (pasa a hecha a medida) y salta a la siguiente; "Corregir aquí" abre el
 * editor sin salir; "Saltar" la deja para luego. Primero las que más se usan.
 */
type Estado = 'medida' | 'borrador' | 'ninguna'
type Grupo = 'todos' | 'pie' | 'sentado' | 'suelo' | 'core' | 'masaje' | 'otros'
const GRUPOS: [Grupo, string][] = [['todos', 'Todas'], ['pie', 'De pie'], ['sentado', 'Sentado'], ['suelo', 'Suelo'], ['core', 'Abdominales'], ['masaje', 'Masajes'], ['otros', 'Otros']]
function grupoDe(a: AnimEjercicio | null): Grupo {
  if (!a) return 'otros'
  if (a.mov === 'masaje') return 'masaje'
  if (a.mov === 'core') return 'core'
  if (a.mov !== 'generico') return 'otros'
  const pos = a.p?.pos
  return pos === 'de_pie' ? 'pie' : pos === 'sentado' ? 'sentado' : 'suelo'
}
/** "De pie · Mancuernas · Bilateral…": lo que ha elegido el generador, en palabras. */
function etiquetasDe(a: AnimEjercicio | null): string[] {
  const def = a ? MOVIMIENTOS[a.mov] : null
  if (!a || !def) return []
  const out = a.mov === 'generico' ? [] : [def.nombre]
  def.params.forEach(pa => {
    const v = a.p?.[pa.id]
    const op = pa.opciones.find(([k]) => k === v)
    if (op && !/^(ninguno|ninguna|no|normal)$/.test(String(op[0]))) out.push(op[1])
  })
  return out
}

/** Miniatura: la foto se pide cuando la tarjeta asoma en pantalla. */
function MiniFoto({ anim }: { anim: AnimEjercicio | null }) {
  const caja = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const clave = JSON.stringify(anim)
  useEffect(() => {
    setUrl(null)
    if (!anim || !caja.current) return
    let vivo = true
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      fotoAnimacion(anim).then(u => { if (vivo) setUrl(u) })
    }, { rootMargin: '200px' })
    io.observe(caja.current)
    return () => { vivo = false; io.disconnect() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return (
    <div ref={caja} style={{ aspectRatio: '1', borderRadius: 10, overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 42%,#FFFFFF 0%,#F8F7F3 45%,#EEECE6 80%,#E6E3DC 100%)', display: 'grid', placeItems: 'center' }}>
      {url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <span style={{ fontSize: 11, color: 'var(--grl)' }}>…</span>}
    </div>
  )
}

export default function AnimacionesBiblioteca() {
  const router = useRouter()
  const [ejs, setEjs] = useState<any[] | null>(null)
  const [ets, setEts] = useState<any[]>([])
  const [usos, setUsos] = useState<Record<string, number>>({})
  const [ver, setVer] = useState<Estado>('borrador')
  const [error, setError] = useState('')
  // Revisor
  const [sel, setSel] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'pend' | 'salt' | 'todas'>('pend')
  const [grupo, setGrupo] = useState<Grupo>('todos')
  const [saltadas, setSaltadas] = useState<Set<string>>(new Set())
  const [revisadas, setRevisadas] = useState(0)
  /** undefined = sin tocar; null = "Automática"; lo demás, lo corregido en el editor. */
  const [edit, setEdit] = useState<AnimEjercicio | null | undefined>(undefined)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const revisorEl = useRef<HTMLDivElement>(null)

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
    const anim = estado === 'ninguna' ? null : animacionDe(e, res)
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
    return { e, estado, anim, grupo: grupoDe(anim), falta, posicion, usos: usos[e.id] || 0 }
  }).sort((a, b) => b.usos - a.usos || String(a.e.nombre).localeCompare(String(b.e.nombre))), [ejs, res, usos])

  // Lo que entra en el revisor (pestaña + filtros).
  const lista = useMemo(() => filas.filter(f => f.estado === ver
    && (grupo === 'todos' || f.grupo === grupo)
    && (filtro === 'todas' || (filtro === 'salt') === saltadas.has(f.e.id))), [filas, ver, grupo, filtro, saltadas])
  const actual = lista.find(f => f.e.id === sel) || lista[0] || null
  const pos = actual ? lista.indexOf(actual) : -1
  const animVer: AnimEjercicio | null = !actual ? null : edit === undefined || edit === null ? actual.anim : edit.mov === 'ninguno' ? null : edit
  // Al cambiar de ejercicio, se cierra el editor y se olvida lo no guardado.
  useEffect(() => { setEdit(undefined); setCorrigiendo(false) }, [actual?.e.id])

  const ir = (d: number) => { const f = lista[pos + d]; if (f) setSel(f.e.id) }
  /** La que viene después de la actual (para cuando esta sale de la lista). */
  const siguienteId = () => (lista[pos + 1] || lista[pos - 1] || null)?.e.id ?? null
  async function vale() {
    if (!actual || guardando) return
    const valor = edit === undefined || edit === null ? actual.anim : edit
    // Ya guardada y sin tocar: nada que guardar, a la siguiente.
    if (actual.estado === 'medida' && edit === undefined) { ir(1); return }
    if (!valor) return
    setGuardando(true)
    const sig = siguienteId()
    const { error: er } = await supabase.from('ejercicios').update({ animacion: valor }).eq('id', actual.e.id)
    setGuardando(false)
    if (er) { setError('No se ha podido guardar: ' + er.message); return }
    setEjs(xs => (xs || []).map(x => x.id === actual.e.id ? { ...x, animacion: valor } : x))
    setSaltadas(s => { if (!s.has(actual.e.id)) return s; const n = new Set(s); n.delete(actual.e.id); return n })
    setRevisadas(n => n + 1); setSel(sig); setError('')
  }
  function saltar() {
    if (!actual) return
    const sig = filtro === 'pend' ? siguienteId() : lista[pos + 1]?.e.id ?? null
    setSaltadas(s => new Set(s).add(actual.e.id)); if (sig) setSel(sig)
  }
  // Teclado (Mac): espacio = está bien, flechas = anterior/siguiente. No mientras se escribe.
  const teclas = useRef<(e: KeyboardEvent) => void>(() => {})
  teclas.current = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (ver === 'ninguna' || /INPUT|SELECT|TEXTAREA/.test(t?.tagName || '') || t?.isContentEditable) return
    if (e.key === ' ') { e.preventDefault(); vale() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); ir(1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(-1) }
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => teclas.current(e)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const n = (s: Estado) => filas.filter(f => f.estado === s).length
  if (!ejs) return <div style={{ padding: 30, color: 'var(--grl)' }}>Mirando la biblioteca…{error && <div style={{ color: 'var(--red)', marginTop: 8 }}>{error}</div>}</div>
  const tarjeta = (s: Estado, t: string, sub: string, color: string) => (
    <button type="button" onClick={() => { setVer(s); setSel(null) }} style={{ flex: '1 1 200px', textAlign: 'left', border: `2px solid ${ver === s ? color : 'var(--bd)'}`, background: '#fff', borderRadius: 14, padding: '12px 14px', cursor: 'pointer', fontFamily: 'inherit' }}>
      <div style={{ fontSize: 26, fontWeight: 700, color }}>{n(s)}</div><div style={{ fontWeight: 600 }}>{t}</div><div style={{ fontSize: 12, color: 'var(--gr)' }}>{sub}</div>
    </button>)
  const chip = (on: boolean): React.CSSProperties => ({ fontFamily: 'inherit', fontSize: 12, padding: '5px 11px', borderRadius: 99, border: 0, cursor: 'pointer', background: on ? 'var(--gd)' : '#EDEBE6', color: on ? '#fff' : 'var(--gr)' })
  const btn = (bg: string, color: string, borde: string): React.CSSProperties => ({ fontFamily: 'inherit', fontWeight: 600, fontSize: 14, padding: '11px 10px', borderRadius: 12, border: `1.5px solid ${borde}`, background: bg, color, cursor: 'pointer' })
  const tecla: React.CSSProperties = { border: '1px solid var(--bd)', borderRadius: 6, padding: '0 6px', fontSize: 11, background: '#faf9f6' }
  const listaNinguna = filas.filter(f => f.estado === 'ninguna')

  return (
    <div style={{ padding: '18px 16px 60px', maxWidth: 1100, margin: '0 auto' }}>
      <button className="btn btn-t btn-sm" onClick={() => router.back()}>← Volver</button>
      <h2 style={{ margin: '12px 0 4px' }}>Animaciones 3D de la biblioteca</h2>
      <div style={{ fontSize: 13, color: 'var(--gr)', marginBottom: 14 }}>Los que más se usan (3 meses), primero.</div>
      {error && <div style={{ color: 'var(--red)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        {tarjeta('medida', 'Hechas a medida', 'por su nombre o guardadas a mano', '#3E7179')}
        {tarjeta('borrador', 'Borrador de sus etiquetas', 'para revisar', '#B8862F')}
        {tarjeta('ninguna', 'Sin animación', 'les falta algo en sus etiquetas', '#C25B5B')}
      </div>

      {ver === 'ninguna' ? (
        <div style={{ display: 'grid', gap: 6 }}>
          {listaNinguna.map(f => (
            <button key={f.e.id} type="button" onClick={() => router.push(`/torno/amasar/${f.e.id}`)}
              style={{ display: 'grid', gridTemplateColumns: '44px 1fr auto', gap: 10, alignItems: 'center', textAlign: 'left', background: '#fff', border: '1px solid var(--bd)', borderRadius: 10, padding: '6px 10px', cursor: 'pointer', fontFamily: 'inherit' }}>
              <span style={{ width: 44, height: 44, borderRadius: 8, overflow: 'hidden', background: 'var(--bl)' }}>{f.e.imagen_url ? <img src={f.e.imagen_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : null}</span>
              <span><b style={{ fontSize: 13.5 }}>{f.e.nombre}</b>
                <span style={{ display: 'block', fontSize: 12, color: '#C25B5B' }}>{[f.falta, !f.posicion ? 'Le falta la posición' : ''].filter(Boolean).join(' · ') || 'Revisar sus etiquetas'}</span></span>
              <small style={{ color: 'var(--grl)', whiteSpace: 'nowrap' }}>{f.usos ? `${f.usos} días en 3 meses` : 'sin usar'}</small>
            </button>))}
          {!listaNinguna.length && <div style={{ color: 'var(--grl)', padding: 20 }}>Ninguno aquí.</div>}
        </div>
      ) : (<>
        {ver === 'borrador' && <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 10 }}>Quedan {n('borrador')} por revisar{revisadas ? ` · ${revisadas} dadas por buenas en esta visita` : ''}{saltadas.size ? ` · ${saltadas.size} saltadas` : ''}</div>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
          {([['pend', 'Por revisar'], ['salt', `Saltadas${saltadas.size ? ' · ' + saltadas.size : ''}`], ['todas', 'Todas']] as const).map(([k, l]) =>
            <button key={k} type="button" style={chip(filtro === k)} onClick={() => { setFiltro(k); setSel(null) }}>{l}</button>)}
          <span style={{ width: 8 }} />
          {GRUPOS.map(([k, l]) => <button key={k} type="button" style={chip(grupo === k)} onClick={() => { setGrupo(k); setSel(null) }}>{l}</button>)}
        </div>

        {/* EL REVISOR */}
        {actual ? (
          <div ref={revisorEl} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16, background: '#fff', border: '1px solid var(--bd)', borderRadius: 18, padding: 14, marginBottom: 18 }}>
            <div style={{ position: 'relative' }}>
              {animVer ? <Animacion3D anim={animVer} foto={actual.e.imagen_url} alto={420} />
                : <div style={{ height: 420, display: 'grid', placeItems: 'center', color: 'var(--grl)', fontSize: 13, border: '1px solid var(--bd)', borderRadius: 10 }}>Sin animación</div>}
              <span style={{ position: 'absolute', right: 10, top: -2, transform: 'translateY(-50%)', background: 'rgba(38,40,37,.78)', color: '#fff', borderRadius: 99, padding: '3px 10px', fontSize: 12 }}>{pos + 1} de {lista.length}</span>
            </div>
            <div>
              <h3 style={{ fontSize: 17, margin: '2px 0 6px' }}>{actual.e.nombre}</h3>
              <div style={{ fontSize: 12.5, color: 'var(--gr)' }}>{actual.estado === 'borrador' ? 'Sale de sus etiquetas:' : 'Su animación:'}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, margin: '6px 0 10px' }}>
                {etiquetasDe(animVer).map((t, i) => <span key={i} style={{ fontSize: 12, padding: '3px 9px', borderRadius: 99, background: 'var(--gl)', color: 'var(--gd)' }}>{t}</span>)}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--gr)' }}>{actual.usos ? `${actual.usos} días en clase en 3 meses` : 'Sin usar en 3 meses'} · se gira arrastrando con el dedo</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
                <button type="button" disabled={guardando || !animVer && edit?.mov !== 'ninguno'} onClick={vale} style={{ ...btn('#2f7a5f', '#fff', '#2f7a5f'), gridColumn: '1/-1', fontSize: 15, opacity: guardando ? .6 : 1 }}>
                  {guardando ? 'Guardando…' : edit !== undefined ? '✓ Guardar así' : '✓ Está bien'}</button>
                <button type="button" onClick={() => setCorrigiendo(c => !c)} style={btn(corrigiendo ? '#fbf1de' : '#fff', '#B8862F', '#ecd3a3')}>✎ {corrigiendo ? 'Cerrar editor' : 'Corregir aquí'}</button>
                <button type="button" onClick={saltar} style={btn('#fff', 'var(--gr)', 'var(--bd)')}>Saltar →</button>
              </div>
              {corrigiendo && (
                <div style={{ marginTop: 10, padding: 10, borderRadius: 12, background: '#fbf8f1' }}>
                  <EditorAnimacion nombre={actual.e.nombre} ej={actual.e} etiquetas={ets}
                    valor={edit === undefined ? (actual.e.animacion ?? null) : edit} onChange={v => setEdit(v)} />
                  <div style={{ fontSize: 11.5, color: 'var(--gr)', marginTop: 6 }}>Se ve al momento en la animación. Para guardarlo, “Guardar así”.</div>
                </div>)}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, fontSize: 12.5, color: 'var(--gr)', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-t btn-sm" disabled={pos <= 0} onClick={() => ir(-1)}>← Anterior</button>
                  <button type="button" className="btn btn-t btn-sm" disabled={pos >= lista.length - 1} onClick={() => ir(1)}>Siguiente →</button>
                </span>
                <span><span style={tecla}>Espacio</span> vale · <span style={tecla}>←</span> <span style={tecla}>→</span> moverse</span>
              </div>
              <button type="button" onClick={() => router.push(`/torno/amasar/${actual.e.id}`)} style={{ marginTop: 10, background: 'none', border: 0, padding: 0, color: 'var(--gd)', fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>Abrir el ejercicio en el taller</button>
            </div>
          </div>
        ) : <div style={{ color: 'var(--grl)', padding: 20 }}>{ver === 'borrador' && filtro === 'pend' && grupo === 'todos' ? '¡Todas revisadas!' : 'Ninguna aquí.'}</div>}

        {/* TODAS EN MINIATURA */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gap: 10 }}>
          {lista.map(f => {
            const on = actual?.e.id === f.e.id
            return (
              <button key={f.e.id} type="button" onClick={() => { setSel(f.e.id); revisorEl.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
                style={{ textAlign: 'left', background: '#fff', border: `1.5px solid ${on ? 'var(--gd)' : 'var(--bd)'}`, boxShadow: on ? '0 0 0 3px var(--gl)' : 'none', borderRadius: 14, padding: 7, cursor: 'pointer', fontFamily: 'inherit', position: 'relative' }}>
                <MiniFoto anim={f.anim} />
                {saltadas.has(f.e.id) && <span style={{ position: 'absolute', left: 12, top: 12, fontSize: 10.5, padding: '2px 7px', borderRadius: 99, background: '#fbf1de', color: '#B8862F', fontWeight: 600 }}>Saltada</span>}
                <b style={{ display: 'block', marginTop: 6, fontSize: 12.5, lineHeight: 1.25 }}>{f.e.nombre}</b>
                <small style={{ color: 'var(--grl)', fontSize: 11 }}>{f.usos ? `${f.usos} días en 3 meses` : 'sin usar'}</small>
              </button>)
          })}
        </div>
      </>)}
    </div>
  )
}
