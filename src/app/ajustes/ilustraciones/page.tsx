'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { categoriaDe } from '@/lib/etiquetas'
import { esFoto, rgb2hsl } from '@/lib/coloresIguales'
import { textoTanda, cortarHoja, rejilla } from '@/lib/hojaGemini'

// ---------------------------------------------------------------------------
// ILUSTRACIONES PARA TODA LA BIBLIOTECA, 9 DE CADA VEZ (con Gemini).
//
// 1) «Revisar»: busca los ejercicios SIN imagen y los que tienen una FOTO real (se quieren
//    quitar). Los reparte en tandas de 9 y las guarda (ajustes 'tandas_gemini').
// 2) Cada tanda trae su mensaje para Gemini (postura, material y zona amarilla, sacados de
//    la biblioteca): se copia y se pega en el chat de Gemini.
// 3) La hoja que devuelve se sube aquí: se corta en 9, se quita el texto de debajo, se
//    centra y se deja en blanco. Se miran y se guardan las buenas en su ejercicio.
// Lo cambiado se apunta (ajustes 'ilustraciones_ia': nueva → anterior) para poder deshacer.
// ---------------------------------------------------------------------------

const CLAVE_T = 'tandas_gemini', CLAVE_H = 'ilustraciones_ia', CLAVE_R = 'ilustraciones_repetir'
type Corte = { blob: Blob, url: string, ok: boolean }

async function esFotoUrl(url: string) {
  const r = await fetch(url, { mode: 'cors', cache: 'force-cache' }); if (!r.ok) throw new Error('x')
  const b = await createImageBitmap(await r.blob())
  const c = document.createElement('canvas'); c.width = c.height = 160
  const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 160); x.drawImage(b, 0, 0, 160, 160)
  return esFoto(x.getImageData(0, 0, 160, 160).data)
}

/** Cuánto encaja con el estilo. <0,5 = sospechosa (foto, colores cambiados o invertidos, fondo de color);
 *  dentro de cada grupo, más alto = más verde azulado (el color del cuerpo). */
async function encajePaleta(url: string) {
  const r = await fetch(url, { mode: 'cors', cache: 'force-cache' }); if (!r.ok) throw new Error('x')
  const b = await createImageBitmap(await r.blob())
  const c = document.createElement('canvas'); c.width = c.height = 120
  const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, 120, 120); x.drawImage(b, 0, 0, 120, 120)
  const d = x.getImageData(0, 0, 120, 120).data
  let n = 0, v = 0, a = 0, fondo = 0
  for (const [cx, cy] of [[2, 2], [117, 2], [2, 117], [117, 117]]) { const i = (cy * 120 + cx) * 4; if (Math.min(d[i], d[i + 1], d[i + 2]) < 225) fondo++ }
  for (let i = 0; i < d.length; i += 4) {
    if (Math.min(d[i], d[i + 1], d[i + 2]) > 232) continue
    n++
    const [h, sa, l] = rgb2hsl(d[i], d[i + 1], d[i + 2])
    if (h >= 165 && h <= 205 && sa > .12 && l > .12 && l < .75) v++
    else if (h >= 30 && h <= 65 && sa > .3 && l > .35) a++
  }
  if (n < 50) return 1
  const fv = v / n, fa = a / n
  const rara = fv < .35 || fa > fv || fondo >= 2
  return rara ? fv * .49 : .5 + fv * .5
}

export default function Ilustraciones() {
  const [ejs, setEjs] = useState<any[] | null>(null)
  const [ets, setEts] = useState<any[]>([])
  const [tandas, setTandas] = useState<string[][]>([])
  const [motivo, setMotivo] = useState<Record<string, 'falta' | 'foto'>>({})
  const [hechos, setHechos] = useState<Record<string, string>>({})
  // PARA REPETIR: ya tienen dibujo pero no vale del todo; vuelven a salir pendientes en su tanda.
  const [repetir, setRepetir] = useState<string[]>([])
  const [revisando, setRevisando] = useState<number | null>(null)
  const [abierta, setAbierta] = useState<number | null>(null)
  const [cortes, setCortes] = useState<Corte[] | null>(null)
  const [msg, setMsg] = useState('')
  // REPASO A MANO: todas las imágenes que no son de Gemini, para marcar las que hay que rehacer.
  const [repaso, setRepaso] = useState<string[] | null>(null)
  const [encaje, setEncaje] = useState<Record<string, number>>({})
  const [marcadas, setMarcadas] = useState<string[]>([])
  const [midiendo, setMidiendo] = useState<number | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [textoEd, setTextoEd] = useState('')
  const [guardandoEd, setGuardandoEd] = useState(false)

  useEffect(() => {
    Promise.all([
      traerTodo<any>((d, h) => supabase.from('ejercicios').select('id,nombre,descripcion,etiquetas,anatomia,imagen_url').order('nombre').range(d, h)),
      supabase.from('etiquetas').select('id,nombre,categoria,padre_id'),
      supabase.from('ajustes_registro').select('clave,valor').in('clave', [CLAVE_T, CLAVE_H, CLAVE_R]),
    ]).then(([r, e, { data }]) => {
      setEjs(r.filas); setEts(e.data || [])
      ;(data || []).forEach((x: any) => {
        try {
          const v = JSON.parse(x.valor || '{}')
          if (x.clave === CLAVE_T) { setTandas(v.tandas || []); setMotivo(v.motivo || {}) } else if (x.clave === CLAVE_R) setRepetir(Array.isArray(v) ? v : []); else setHechos(v)
        } catch {}
      })
    })
  }, [])

  const porId = useMemo(() => Object.fromEntries((ejs || []).map(e => [e.id, e])), [ejs])
  const etId = useMemo(() => Object.fromEntries(ets.map(e => [e.id, e])), [ets])
  const nombreEt = (id: string) => etId[id]?.nombre || ''
  const catDe = (id: string) => etId[id] ? categoriaDe(ets, etId[id]) : ''
  const familia = (e: any) => (e.etiquetas || []).map((i: string) => etId[i]).find((t: any) => t && categoriaDe(ets, t) === 'familia')?.nombre || 'zzz'
  const hecho = (id: string) => String(porId[id]?.imagen_url || '').includes('/ejercicios-ia/') && !repetir.includes(id)
  async function guardarRepetir(v: string[]) { setRepetir(v); await supabase.from('ajustes_registro').upsert({ clave: CLAVE_R, valor: JSON.stringify(v) }, { onConflict: 'clave' }) }

  // ✏️ Corregir la descripción del ejercicio (se guarda en la biblioteca y entra en el mensaje).
  function editar(id: string) { setEditando(editando === id ? null : id); setTextoEd(porId[id]?.descripcion || '') }
  async function guardarEd() {
    if (!editando) return
    setGuardandoEd(true)
    const { error } = await supabase.from('ejercicios').update({ descripcion: textoEd.trim() }).eq('id', editando)
    setGuardandoEd(false)
    if (error) { alert('No se pudo guardar: ' + error.message); return }
    setEjs(xs => (xs || []).map(e => e.id === editando ? { ...e, descripcion: textoEd.trim() } : e))
    setEditando(null)
  }

  async function revisar() {
    if (!ejs) return
    const m: Record<string, 'falta' | 'foto'> = {}
    for (let i = 0; i < ejs.length; i++) {
      const e = ejs[i]; setRevisando(i + 1)
      if (!e.imagen_url) { m[e.id] = 'falta'; continue }
      if (String(e.imagen_url).includes('/ejercicios-ia/')) continue
      try { if (await esFotoUrl(e.imagen_url)) m[e.id] = 'foto' } catch { m[e.id] = 'falta' }
    }
    // Por familias, para que en cada hoja vayan ejercicios parecidos.
    const ids = Object.keys(m).sort((a, b) => familia(porId[a]).localeCompare(familia(porId[b]), 'es') || String(porId[a].nombre).localeCompare(porId[b].nombre, 'es'))
    const t: string[][] = []; for (let i = 0; i < ids.length; i += 9) t.push(ids.slice(i, i + 9))
    setTandas(t); setMotivo(m); setRevisando(null)
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE_T, valor: JSON.stringify({ tandas: t, motivo: m }) }, { onConflict: 'clave' })
  }

  // Solo lo que falta de la tanda (las ya guardadas no se vuelven a pedir).
  const pend = (t: string[]) => t.filter(id => !hecho(id) && porId[id])
  async function copiar(t: string[]) {
    const txt = textoTanda(pend(t).map(id => porId[id]), nombreEt, catDe)
    // Primero el método clásico (funciona también en el navegador de Claude); si no, el moderno.
    const ta = document.getElementById('texto-gemini') as HTMLTextAreaElement | null
    let ok = false
    if (ta) { ta.focus(); ta.select(); try { ok = document.execCommand('copy') } catch { ok = false } }
    if (!ok) { try { await navigator.clipboard.writeText(txt); ok = true } catch { ok = false } }
    setMsg(ok ? '✓ Mensaje copiado: pégalo en el chat de Gemini.' : 'No se pudo copiar: el texto está seleccionado abajo, pulsa Cmd+C.')
  }

  async function subirHoja(f: File, n: number) {
    setMsg('Cortando la hoja…'); setCortes(null)
    try { const [fi, co] = rejilla(n); const bs = (await cortarHoja(f, fi, co)).slice(0, n); setCortes(bs.map(b => ({ blob: b, url: URL.createObjectURL(b), ok: true }))); setMsg('') }
    catch { setMsg('No se pudo abrir esa imagen.') }
  }

  async function guardar(t0: string[]) {
    if (!cortes) return
    const t = pend(t0)
    const h = { ...hechos }, nuevos: Record<string, string> = {}
    for (let k = 0; k < t.length && k < cortes.length; k++) {
      if (!cortes[k].ok) continue
      const e = porId[t[k]]; if (!e) continue
      const ruta = `ejercicios-ia/${e.id}-${Date.now()}.jpg`
      const { error } = await supabase.storage.from('fotos').upload(ruta, cortes[k].blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '604800' })
      if (error) { setMsg('No se pudo guardar ' + e.nombre + ': ' + error.message); continue }
      const url = supabase.storage.from('fotos').getPublicUrl(ruta).data.publicUrl
      const { error: e2 } = await supabase.from('ejercicios').update({ imagen_url: url }).eq('id', e.id)
      if (e2) { setMsg('No se pudo poner en ' + e.nombre + ': ' + e2.message); continue }
      h[url] = e.imagen_url || ''; nuevos[e.id] = url
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE_H, valor: JSON.stringify(h) }, { onConflict: 'clave' })
    if (repetir.some(id => nuevos[id])) await guardarRepetir(repetir.filter(id => !nuevos[id]))
    setHechos(h); setEjs(xs => (xs || []).map(x => nuevos[x.id] ? { ...x, imagen_url: nuevos[x.id] } : x))
    setCortes(null); setMsg(`✓ Guardadas ${Object.keys(nuevos).length}. Las que no marcaste siguen en la tanda para repetirlas.`)
  }

  async function deshacer() {
    if (!confirm(`¿Quitar las ${Object.keys(hechos).length} ilustraciones nuevas y volver a lo de antes?`)) return
    const resto = { ...hechos }
    for (const [nueva, vieja] of Object.entries(hechos)) {
      const { error } = await supabase.from('ejercicios').update({ imagen_url: vieja || null }).eq('imagen_url', nueva)
      if (!error) delete resto[nueva]
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE_H, valor: JSON.stringify(resto) }, { onConflict: 'clave' })
    setHechos(resto); alert('Hecho. Recarga la página.')
  }

  const pendTotal = tandas.flat().filter(id => !hecho(id)).length

  function abrirRepaso() {
    const enTanda = new Set(tandas.flat())
    const ids = (ejs || []).filter(e => !String(e.imagen_url || '').includes('/ejercicios-ia/') && !enTanda.has(e.id)).map(e => e.id)
    setRepaso(ids); setMarcadas(ids.filter(id => !porId[id]?.imagen_url))
  }
  async function medir() {
    if (!repaso) return
    const m: Record<string, number> = { ...encaje }
    for (let i = 0; i < repaso.length; i++) {
      const e = porId[repaso[i]]; setMidiendo(i + 1)
      if (!e?.imagen_url || m[e.id] != null) continue
      try { m[e.id] = await encajePaleta(e.imagen_url) } catch { m[e.id] = 0 }
      if (i % 20 === 0) setEncaje({ ...m })
    }
    setEncaje(m); setMidiendo(null)
    setRepaso(r => [...(r || [])].sort((a, b) => (m[a] ?? -1) - (m[b] ?? -1)))
  }
  async function anadirATandas() {
    if (!marcadas.length) return
    const ids = [...marcadas].sort((a, b) => familia(porId[a]).localeCompare(familia(porId[b]), 'es') || String(porId[a].nombre).localeCompare(porId[b].nombre, 'es'))
    const t = [...tandas]; for (let i = 0; i < ids.length; i += 9) t.push(ids.slice(i, i + 9))
    const m = { ...motivo }; ids.forEach(id => { m[id] = porId[id]?.imagen_url ? 'foto' : 'falta' })
    setTandas(t); setMotivo(m)
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE_T, valor: JSON.stringify({ tandas: t, motivo: m }) }, { onConflict: 'clave' })
    setRepaso(null); setMarcadas([]); setMsg(`✓ Añadidas ${ids.length} en ${Math.ceil(ids.length / 9)} tandas nuevas, al final.`)
  }
  // El panel de una tanda abierta (mensaje, subir hoja, cortes y guardar). También para «Para repetir».
  const panel = (t: string[]) => (
<div style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <button className="btn btn-p" onClick={() => copiar(t)}>📋 Copiar el mensaje para Gemini</button>
                {msg && <span style={{ alignSelf: 'center', fontSize: 13, color: msg.startsWith('✓') ? 'var(--gd)' : 'var(--red)' }}>{msg}</span>}
                <label className="btn" style={{ cursor: 'pointer' }}>⬆ Subir la hoja de Gemini<input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) subirHoja(f, pend(t).length); e.target.value = '' }}/></label>
              </div>
              <textarea id="texto-gemini" readOnly className="input" onFocus={e => e.currentTarget.select()} value={textoTanda(pend(t).map(id => porId[id]), nombreEt, catDe)} style={{ width: '100%', minHeight: 140, fontSize: 12 }}/>
              {cortes && <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(160px,1fr))', gap: 8, marginTop: 10 }}>
                  {cortes.map((c, k) => (
                    <label key={k} style={{ border: `2px solid ${c.ok ? 'var(--g)' : 'var(--bd)'}`, borderRadius: 10, padding: 6, background: '#fff', cursor: 'pointer', opacity: c.ok ? 1 : .5 }}>
                      {/* ANTES Y DESPUÉS: la que tiene ahora (pequeña) y la nueva. */}
                      <div style={{ position: 'relative' }}>
                        <img src={c.url} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'contain' }}/>
                        {porId[pend(t)[k]]?.imagen_url && <img src={porId[pend(t)[k]].imagen_url} alt="" title="La que tiene ahora"
                          style={{ position: 'absolute', left: 4, top: 4, width: '34%', aspectRatio: '1', objectFit: 'contain', background: '#fff', borderRadius: 6, border: '2px solid #fff', boxShadow: '0 1px 6px rgba(0,0,0,.25)' }}/>}
                      </div>
                      <div style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input type="checkbox" checked={c.ok} onChange={e => setCortes(cs => cs!.map((x, j) => j === k ? { ...x, ok: e.target.checked } : x))}/>
                        {k + 1}. {porId[pend(t)[k]]?.nombre || '(sobra)'}
                      </div>
                    </label>))}
                </div>
                <button className="btn btn-p" style={{ marginTop: 10 }} onClick={() => guardar(t)}>✓ Guardar las marcadas en sus ejercicios</button>
              </>}
            </div>
  )

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>Ilustraciones para la biblioteca (Gemini, de 9 en 9)</h1>
      <p style={{ color: 'var(--gr)', fontSize: 14, lineHeight: 1.6, marginBottom: 14 }}>
        1) <b>Revisa</b> la biblioteca: salen los ejercicios sin imagen y los que tienen una foto real. 2) En cada tanda, <b>copia el mensaje</b> y pégalo en tu chat de
        Gemini. 3) <b>Sube la hoja</b> que te devuelva: se corta en 9, se quita el texto y se deja en blanco. 4) Desmarca las que no valgan y <b>guarda</b>. Las desmarcadas se quedan en la tanda para repetirlas.
      </p>
      <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        {ejs === null ? 'Cargando la biblioteca…' : <>
          <button className="btn btn-p" disabled={revisando != null} onClick={revisar}>{revisando != null ? `Revisando… ${revisando} de ${ejs.length}` : tandas.length ? 'Volver a revisar' : 'Revisar la biblioteca'}</button>
          {tandas.length > 0 && <span style={{ fontSize: 14 }}>{tandas.length} tandas · <b>{pendTotal}</b> ejercicios pendientes ({Object.values(motivo).filter(x => x === 'foto').length} con foto real, {Object.values(motivo).filter(x => x === 'falta').length} sin imagen)</span>}
          <span style={{ flex: 1 }}/>
          {Object.keys(hechos).length > 0 && <button className="btn" onClick={deshacer}>Deshacer las {Object.keys(hechos).length} nuevas</button>}
        </>}
      </div>
      {msg && <div style={{ margin: '8px 0', fontSize: 14, color: msg.startsWith('✓') ? 'var(--gd)' : 'var(--red)' }}>{msg}</div>}
      {ejs && tandas.length > 0 && <div className="card" style={{ marginTop: 10 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <b>🔎 Repasar a mano las demás imágenes</b>
          <span style={{ flex: 1 }}/>
          {repaso ? <button className="btn" onClick={() => setRepaso(null)}>Cerrar</button> : <button className="btn" onClick={abrirRepaso}>Abrir</button>}
        </div>
        {repaso && <>
          <div style={{ fontSize: 13, color: 'var(--gr)', margin: '6px 0' }}>{repaso.length} ejercicios con imagen que no es de Gemini y no están en ninguna tanda. Toca las que haya que rehacer (fotos, colores raros, muy musculadas…) y añádelas. «Ordenar por colores» pone primero las que menos se parecen al estilo.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <button className="btn" disabled={midiendo != null} onClick={medir}>{midiendo != null ? `Mirando colores… ${midiendo} de ${repaso.length}` : 'Ordenar por colores'}</button>
            {Object.keys(encaje).length > 0 && <button className="btn" onClick={() => setMarcadas(m => Array.from(new Set([...m, ...repaso.filter(id => (encaje[id] ?? 1) < .5)])))}>Marcar las de colores raros ({repaso.filter(id => (encaje[id] ?? 1) < .5).length})</button>}
            <button className="btn btn-p" disabled={!marcadas.length} onClick={anadirATandas}>Añadir {marcadas.length} a tandas nuevas</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(104px,1fr))', gap: 8 }}>
            {repaso.map(id => { const e = porId[id], on = marcadas.includes(id); return (
              <button key={id} onClick={() => setMarcadas(m => on ? m.filter(x => x !== id) : [...m, id])} title={e?.nombre}
                style={{ border: on ? '3px solid var(--red)' : '1px solid var(--bd)', borderRadius: 10, background: '#fff', padding: 3, cursor: 'pointer', textAlign: 'left', position: 'relative' }}>
                {e?.imagen_url ? <img src={e.imagen_url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'contain' }}/> : <div style={{ aspectRatio: '1', display: 'grid', placeItems: 'center', fontSize: 11 }}>Sin imagen</div>}
                {on && <span style={{ position: 'absolute', top: 4, right: 6, color: 'var(--red)', fontWeight: 700 }}>↺</span>}
                {encaje[id] != null && encaje[id] < .5 && <span style={{ position: 'absolute', top: 4, left: 6, fontSize: 12 }}>⚠</span>}
                <div style={{ fontSize: 11, lineHeight: 1.25, color: 'var(--gr)', marginTop: 2 }}>{e?.nombre}</div>
              </button>) })}
          </div>
        </>}
      </div>}
      {repetir.length > 0 && <div className="card" style={{ marginTop: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <b>↺ Para repetir ({repetir.length})</b><span style={{ flex: 1 }}/>
          <button className="btn" onClick={() => { setAbierta(abierta === -1 ? null : -1); setCortes(null); setMsg('') }}>{abierta === -1 ? 'Cerrar' : 'Hacerlas juntas'}</button>
        </div>
        <div style={{ fontSize: 13, color: 'var(--gr)', margin: '4px 0 6px' }}>Tienen dibujo pero no vale del todo: vuelven a salir pendientes en su tanda. Al guardar uno nuevo sale de esta lista.</div>
        {repetir.map(id => { const ti = tandas.findIndex(t => t.includes(id)); return <div key={id} style={{ fontSize: 14, padding: '2px 0' }}>· {porId[id]?.nombre || id}{ti >= 0 ? ` — tanda ${ti + 1}` : ''} <button className="btn" style={{ padding: '0 8px', fontSize: 12, marginLeft: 6 }} onClick={() => guardarRepetir(repetir.filter(x => x !== id))}>Quitar</button></div> })}
        {abierta === -1 && panel(repetir.slice(0, 9))}
      </div>}

      {tandas.map((t, ti) => {
        const quedan = t.filter(id => !hecho(id)).length
        return (
          <div key={ti} className="card" style={{ marginTop: 10, opacity: quedan ? 1 : .55 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <b>Tanda {ti + 1}</b><span style={{ fontSize: 13, color: 'var(--gr)' }}>{quedan ? `${quedan} de ${t.length} por hacer` : '✓ Hecha'}</span>
              <span style={{ flex: 1 }}/>
              {/* REHACER TODA LA TANDA: sus dibujos pasan a «Para repetir» y se puede volver a subir la hoja. */}
              {t.some(id => hecho(id)) && <button className="btn" title="Volver a subir la hoja de esta tanda" onClick={() => {
                if (!confirm(`¿Rehacer la tanda ${ti + 1}? Sus ejercicios vuelven a salir pendientes (conservan su dibujo hasta que guardes los nuevos).`)) return
                guardarRepetir(Array.from(new Set([...repetir, ...t.filter(id => String(porId[id]?.imagen_url || '').includes('/ejercicios-ia/'))])))
                setAbierta(ti); setCortes(null); setMsg('')
              }}>↺ Rehacer tanda</button>}
              <button className="btn" onClick={() => { setAbierta(abierta === ti ? null : ti); setCortes(null); setMsg('') }}>{abierta === ti ? 'Cerrar' : 'Abrir'}</button>
            </div>
            {/* LO QUE TIENE AHORA cada uno (la foto real o nada), para decidir si cambiarla. */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>{t.map((id, k) => (
              <div key={id} title={porId[id]?.nombre} style={{ width: 96, fontSize: 11.5, color: 'var(--gr)', textDecoration: hecho(id) ? 'line-through' : 'none' }}>
                {porId[id]?.imagen_url ? <a href={porId[id].imagen_url} target="_blank" rel="noreferrer" title="Ver en grande"><img src={porId[id].imagen_url} alt="" loading="lazy" style={{ width: 96, height: 96, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--bd)', background: '#fff' }}/></a>
                  : <div style={{ width: 96, height: 96, borderRadius: 8, border: '1px dashed var(--bd)', display: 'grid', placeItems: 'center', fontSize: 11 }}>Sin imagen</div>}
                <div style={{ marginTop: 3, lineHeight: 1.3 }}>{k + 1}. {porId[id]?.nombre}{motivo[id] === 'foto' ? ' 📷' : ''}{' '}
                  <button onClick={() => editar(id)} title="Corregir la descripción" style={{ border: 0, background: editando === id ? 'var(--bd)' : 'none', borderRadius: 6, cursor: 'pointer', padding: '0 3px', fontSize: 13 }}>✏️</button>
                  {String(porId[id]?.imagen_url || '').includes('/ejercicios-ia/') && <button onClick={() => guardarRepetir(repetir.includes(id) ? repetir.filter(x => x !== id) : [...repetir, id])} title={repetir.includes(id) ? 'Quitar de «para repetir»' : 'Marcar para repetir'} style={{ border: 0, background: repetir.includes(id) ? 'var(--bd)' : 'none', borderRadius: 6, cursor: 'pointer', padding: '0 3px', fontSize: 13 }}>↺</button>}</div>
              </div>))}</div>
            {editando && t.includes(editando) && <div style={{ marginTop: 10, padding: 10, border: '1px solid var(--bd)', borderRadius: 10, background: 'var(--bg, #fafafa)' }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>✏️ {porId[editando]?.nombre}</div>
              <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 6 }}>Cómo se hace. Pon también la dirección de la fuerza: de dónde tira la carga y hacia dónde se mueve (p. ej. «la polea tira hacia fuera; se lleva la pierna hacia dentro»). Lo más importante, al principio: a Gemini le llegan unas 600 letras.</div>
              <textarea className="input" value={textoEd} onChange={e => setTextoEd(e.target.value)} style={{ width: '100%', minHeight: 110, fontSize: 14 }}/>
              <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                <button className="btn btn-p" disabled={guardandoEd} onClick={guardarEd}>{guardandoEd ? 'Guardando…' : 'Guardar en la biblioteca'}</button>
                <button className="btn" onClick={() => setEditando(null)}>Cancelar</button>
                <span style={{ fontSize: 12, color: textoEd.length > 600 ? 'var(--red)' : 'var(--gr)' }}>{textoEd.length} letras</span>
              </div>
            </div>}
            {abierta === ti && panel(t)}
          </div>
        )
      })}
    </div>
  )
}
