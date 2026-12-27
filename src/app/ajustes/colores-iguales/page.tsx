'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { paletaModelo, colorIgual, hslCss, type Paleta, type ResultadoColor } from '@/lib/coloresIguales'

// ---------------------------------------------------------------------------
// MISMOS COLORES EN LAS IMÁGENES DE EJERCICIOS. Página de un solo uso.
//
// Se elige una imagen MODELO (la que mejor tenga los colores buenos) y todas las demás
// pasan a usar su verde de la figura, su amarillo de la zona que trabaja y su gris del
// material (pared, kettlebell, mancuerna, banco…), conservando las sombras de cada una.
// Se ve antes/después; al aplicar, la nueva se guarda APARTE (fotos/ejercicios-color/…)
// y la original no se borra. Lo cambiado se apunta en ajustes 'colores_iguales' para
// poder deshacerlo.
// ---------------------------------------------------------------------------

type Item = { url: string, nombres: string[], r?: ResultadoColor, marcada?: boolean, hecha?: boolean, error?: string }
const CLAVE = 'colores_iguales'

export default function ColoresIguales() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [modelo, setModelo] = useState<{ url: string, p: Paleta } | null>(null)
  const [aviso, setAviso] = useState('')
  const [fase, setFase] = useState<'modelo' | 'preparando' | 'lista' | 'aplicando' | 'fin'>('modelo')
  const [n, setN] = useState(0)
  const [cambios, setCambios] = useState<Record<string, string>>({})

  useEffect(() => {
    traerTodo<any>((d, h) => supabase.from('ejercicios').select('id,nombre,imagen_url').not('imagen_url', 'is', null).order('id').range(d, h)).then(r => {
      const por = new Map<string, string[]>()
      r.filas.forEach((e: any) => { const u = String(e.imagen_url || '').trim(); if (u && !u.includes('/ejercicios-color/')) por.set(u, [...(por.get(u) || []), e.nombre]) })
      setItems(Array.from(por.entries()).map(([url, nombres]) => ({ url, nombres })))
    })
    supabase.from('ajustes_registro').select('valor').eq('clave', CLAVE).maybeSingle().then(({ data }) => { try { setCambios(JSON.parse(data?.valor || '{}')) } catch {} })
  }, [])

  async function elegir(url: string) {
    setAviso('Mirando sus colores…')
    const p = await paletaModelo(url)
    if (typeof p === 'string') { setAviso(p); return }
    setModelo({ url, p }); setAviso('')
  }

  async function preparar() {
    if (!items || !modelo) return
    setFase('preparando')
    const lista = [...items]
    for (let i = 0; i < lista.length; i++) {
      const r = lista[i].url === modelo.url ? { tipo: 'igual' as const } : await colorIgual(lista[i].url, modelo.p)
      lista[i] = { ...lista[i], r, marcada: r.tipo === 'cambia' }
      setN(i + 1); if (i % 5 === 4 || i === lista.length - 1) setItems([...lista])
    }
    setFase('lista')
  }

  async function aplicar() {
    if (!items) return
    setFase('aplicando')
    const lista = [...items], hechos: Record<string, string> = { ...cambios }
    let k = 0
    for (let i = 0; i < lista.length; i++) {
      const it = lista[i]
      if (!it.marcada || it.hecha || it.r?.tipo !== 'cambia') continue
      const ruta = `ejercicios-color/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
      const { error: e1 } = await supabase.storage.from('fotos').upload(ruta, it.r.blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '604800' })
      if (e1) { lista[i] = { ...it, error: 'no se pudo guardar: ' + e1.message }; continue }
      const nueva = supabase.storage.from('fotos').getPublicUrl(ruta).data.publicUrl
      const { error: e2 } = await supabase.from('ejercicios').update({ imagen_url: nueva }).eq('imagen_url', it.url)
      if (e2) { lista[i] = { ...it, error: 'no se pudo cambiar en el ejercicio: ' + e2.message }; continue }
      hechos[nueva] = it.url
      lista[i] = { ...it, hecha: true }
      k++; setN(k)
      if (k % 10 === 0) await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(hechos) }, { onConflict: 'clave' })
      if (k % 5 === 0) setItems([...lista])
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(hechos) }, { onConflict: 'clave' })
    setCambios(hechos); setItems(lista); setFase('fin')
  }

  async function deshacer() {
    if (!confirm(`¿Volver a poner las ${Object.keys(cambios).length} imágenes como estaban antes de igualar los colores?`)) return
    const resto: Record<string, string> = { ...cambios }
    for (const [nueva, vieja] of Object.entries(cambios)) {
      const { error } = await supabase.from('ejercicios').update({ imagen_url: vieja }).eq('imagen_url', nueva)
      if (!error) delete resto[nueva]
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(resto) }, { onConflict: 'clave' })
    setCambios(resto); alert('Hecho. Recarga la página para verlas.')
  }

  const marcadas = (items || []).filter(i => i.marcada && !i.hecha && i.r?.tipo === 'cambia').length
  const cuenta = (t: string) => (items || []).filter(i => i.r?.tipo === t).length
  const caja = { width: '100%', aspectRatio: '1', objectFit: 'contain' as const, background: '#fff', borderRadius: 8, border: '1px solid #eee' }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>Imágenes de ejercicios con los mismos colores</h1>
      <p style={{ color: 'var(--gr)', fontSize: 14, lineHeight: 1.6, marginBottom: 16 }}>
        1) Toca la imagen que tenga los colores buenos: será el <b>modelo</b>. 2) <b>Prepara</b> y mira cómo quedan las demás con su verde,
        su amarillo y su gris del material. 3) <b>Aplica</b> las marcadas. Las originales no se borran y se puede deshacer. No cierres la pantalla mientras trabaja.
      </p>

      <div className="card">
        {items === null ? 'Mirando…' : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            {modelo ? <>
              <img src={modelo.url} alt="" style={{ width: 64, height: 64, objectFit: 'contain', background: '#fff', borderRadius: 8, border: '2px solid var(--p, #5A969E)' }}/>
              <div style={{ fontSize: 13.5, lineHeight: 1.8 }}>
                <b>Modelo</b><br/>
                {(['figura', 'zona', 'material'] as const).map(k => <span key={k} style={{ marginRight: 12 }}>
                  <span style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 4, background: hslCss(modelo.p[k]), border: '1px solid #ccc', verticalAlign: -2, marginRight: 4 }}/>
                  {k === 'figura' ? 'Figura' : k === 'zona' ? 'Zona que trabaja' : 'Material'}</span>)}
              </div>
            </> : <div style={{ fontSize: 15 }}>Elige abajo la imagen modelo ({items.length} imágenes)</div>}
            <span style={{ flex: 1 }}/>
            {modelo && (fase === 'modelo' || fase === 'preparando') && <>
              {fase === 'modelo' && <button className="btn" onClick={() => setModelo(null)}>Cambiar modelo</button>}
              <button className="btn btn-p" disabled={fase === 'preparando'} onClick={preparar}>{fase === 'preparando' ? `Preparando… ${n} de ${items.length}` : 'Preparar'}</button>
            </>}
            {(fase === 'lista' || fase === 'aplicando' || fase === 'fin') && <button className="btn btn-p" disabled={fase === 'aplicando' || !marcadas} onClick={aplicar}>
              {fase === 'aplicando' ? `Aplicando… ${n}` : `Aplicar a las marcadas (${marcadas})`}</button>}
          </div>
        )}
        {aviso && <div style={{ marginTop: 8, fontSize: 13.5, color: 'var(--red)' }}>{aviso}</div>}
        {fase !== 'modelo' && <div style={{ marginTop: 8, fontSize: 13.5, color: 'var(--gr)' }}>{cuenta('cambia')} cambian · {cuenta('igual')} ya iguales · {cuenta('no')} no se pueden abrir</div>}
        {fase === 'fin' && <div style={{ marginTop: 8, fontSize: 14 }}>✓ Hecho. Ya se ven en SIE y en la app.</div>}
      </div>

      {fase === 'lista' && <div style={{ display: 'flex', gap: 8, margin: '10px 0', justifyContent: 'flex-end' }}>
        <button className="btn" onClick={() => setItems(items!.map(i => ({ ...i, marcada: i.r?.tipo === 'cambia' })))}>Marcar todas</button>
        <button className="btn" onClick={() => setItems(items!.map(i => ({ ...i, marcada: false })))}>Desmarcar todas</button>
      </div>}

      <div style={{ display: 'grid', gridTemplateColumns: fase === 'modelo' ? 'repeat(auto-fill,minmax(120px,1fr))' : 'repeat(auto-fill,minmax(250px,1fr))', gap: 10, marginTop: 10 }}>
        {fase === 'modelo' ? (items || []).map(it => (
          <button key={it.url} type="button" onClick={() => elegir(it.url)} title={it.nombres[0]}
            style={{ padding: 4, border: modelo?.url === it.url ? '3px solid #5A969E' : '1px solid #eee', borderRadius: 10, background: '#fff', cursor: 'pointer' }}>
            <img src={it.url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'contain' }}/>
          </button>
        )) : (items || []).filter(i => i.r?.tipo === 'cambia' || i.r?.tipo === 'no').map(it => (
          <div key={it.url} className="card" style={{ padding: 10, margin: 0, opacity: it.r?.tipo === 'cambia' && !it.marcada ? .55 : 1 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <img src={it.url} alt="" style={caja}/>
              {it.r?.tipo === 'cambia' ? <img src={it.r.url} alt="" style={caja}/>
                : <div style={{ display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--gr)', textAlign: 'center' }}>{it.r?.tipo === 'no' ? it.r.motivo : ''}</div>}
            </div>
            <div style={{ fontSize: 12.5, marginTop: 6 }}>{it.nombres.slice(0, 2).join(' · ')}{it.nombres.length > 2 ? ` y ${it.nombres.length - 2} más` : ''}</div>
            {it.r?.tipo === 'cambia' && <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, marginTop: 6 }}>
              {it.hecha ? '✓ Cambiada' : <><input type="checkbox" checked={!!it.marcada} disabled={fase !== 'lista'}
                onChange={e => setItems(items!.map(x => x.url === it.url ? { ...x, marcada: e.target.checked } : x))}/> Cambiar esta</>}
            </label>}
            {it.error && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 4 }}>✕ {it.error}</div>}
          </div>
        ))}
      </div>

      {Object.keys(cambios).length > 0 && <div className="card" style={{ marginTop: 20, fontSize: 13.5 }}>
        Hay <b>{Object.keys(cambios).length}</b> imágenes con los colores igualados.{' '}
        <button className="btn" onClick={deshacer}>Deshacer: volver a como estaban</button>
      </div>}
    </div>
  )
}
