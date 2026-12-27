'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { blanquear } from '@/lib/fondoBlanco'
import { paletaModelo, igualar, esFoto, hslCss, type Paleta } from '@/lib/coloresIguales'

// ---------------------------------------------------------------------------
// REHACER LAS IMÁGENES QUE QUEDARON MAL (fondo blanco + mismos colores). Página de un uso.
//
// Fallaban dos cosas: 1) los huecos encerrados (entre pared y barra, dentro de un aro) no
// se ponían blancos y luego el cambio de color los pintaba de amarillo o gris; 2) también
// se repintaron FOTOS reales (paredes y ropa en verde). Aquí se parte de la ORIGINAL de cada
// una (las de antes de los dos cambios, que no se borraron):
//   · si es una foto, vuelve a la original tal cual;
//   · si es ilustración, se rehace con el fondo blanco (también los huecos) y los colores.
// Solo salen las que cambian respecto a como están ahora. Se puede deshacer.
// ---------------------------------------------------------------------------

type R = { tipo: 'foto' } | { tipo: 'dibujo', blob: Blob, url: string } | { tipo: 'igual' } | { tipo: 'no', motivo: string }
type Item = { url: string, orig: string, nombres: string[], r?: R, marcada?: boolean, hecha?: boolean, error?: string }
const CLAVE = 'imagenes_rehechas'
const LADO = 1600

async function pixeles(url: string) {
  const r = await fetch(url, { mode: 'cors', cache: 'no-store' })
  if (!r.ok) throw new Error('no se pudo descargar')
  const bmp = await createImageBitmap(await r.blob())
  const esc = Math.min(1, LADO / Math.max(bmp.width, bmp.height))
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * esc); cv.height = Math.round(bmp.height * esc)
  const cx = cv.getContext('2d', { willReadFrequently: true })!
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height)
  return { cv, cx, img: cx.getImageData(0, 0, cv.width, cv.height) }
}
/** Cuánto se parecen dos imágenes (0 = iguales): a 64 px, diferencia media por canal. */
async function diferencia(a: HTMLCanvasElement, urlB: string) {
  const pq = (src: CanvasImageSource) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.drawImage(src, 0, 0, 64, 64); return x.getImageData(0, 0, 64, 64).data }
  const r = await fetch(urlB, { mode: 'cors', cache: 'no-store' }); const b = await createImageBitmap(await r.blob())
  const da = pq(a), db = pq(b); let s = 0
  for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])
  return s / (da.length / 4 * 3)
}

export default function RehacerImagenes() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [modelo, setModelo] = useState<{ url: string, p: Paleta } | null>(null)
  const [aviso, setAviso] = useState('')
  const [fase, setFase] = useState<'modelo' | 'preparando' | 'lista' | 'aplicando' | 'fin'>('modelo')
  const [n, setN] = useState(0)
  const [cambios, setCambios] = useState<Record<string, string>>({})

  useEffect(() => {
    Promise.all([
      traerTodo<any>((d, h) => supabase.from('ejercicios').select('id,nombre,imagen_url').not('imagen_url', 'is', null).order('id').range(d, h)),
      supabase.from('ajustes_registro').select('clave,valor').in('clave', ['fondos_blancos', 'colores_iguales', CLAVE]),
    ]).then(([r, { data }]) => {
      const m: Record<string, Record<string, string>> = {}
      ;(data || []).forEach((x: any) => { try { m[x.clave] = JSON.parse(x.valor || '{}') } catch { m[x.clave] = {} } })
      setCambios(m[CLAVE] || {})
      // LA ORIGINAL: se deshacen los cambios guardados (rehecha → color → fondo → original).
      const origen = (u: string) => { let x = u; for (let k = 0; k < 4; k++) { const y = (m[CLAVE] || {})[x] || (m.colores_iguales || {})[x] || (m.fondos_blancos || {})[x]; if (!y) break; x = y } return x }
      const por = new Map<string, string[]>()
      r.filas.forEach((e: any) => { const u = String(e.imagen_url || '').trim(); if (u) por.set(u, [...(por.get(u) || []), e.nombre]) })
      setItems(Array.from(por.entries()).map(([url, nombres]) => ({ url, orig: origen(url), nombres })))
    })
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
      const it = lista[i]; let r: R
      try {
        const { cv, cx, img } = await pixeles(it.orig)
        if (esFoto(img.data)) r = it.orig === it.url ? { tipo: 'igual' } : { tipo: 'foto' }
        else {
          const b = blanquear(img.data, cv.width, cv.height)
          if (b.ok) igualar(img.data, modelo.p)
          cx.putImageData(img, 0, 0)
          if (await diferencia(cv, it.url) < 2.5) r = { tipo: 'igual' }
          else {
            const blob: Blob | null = await new Promise(res => cv.toBlob(res, 'image/jpeg', .92))
            r = blob ? { tipo: 'dibujo', blob, url: URL.createObjectURL(blob) } : { tipo: 'no', motivo: 'no se pudo preparar' }
          }
        }
      } catch { r = { tipo: 'no', motivo: 'no se pudo descargar' } }
      lista[i] = { ...it, r, marcada: r.tipo === 'foto' || r.tipo === 'dibujo' }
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
      if (!it.marcada || it.hecha || !(it.r?.tipo === 'foto' || it.r?.tipo === 'dibujo')) continue
      let nueva = it.orig
      if (it.r.tipo === 'dibujo') {
        const ruta = `ejercicios-rehecha/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
        const { error: e1 } = await supabase.storage.from('fotos').upload(ruta, it.r.blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '604800' })
        if (e1) { lista[i] = { ...it, error: 'no se pudo guardar: ' + e1.message }; continue }
        nueva = supabase.storage.from('fotos').getPublicUrl(ruta).data.publicUrl
        hechos[nueva] = it.url
      }
      const { error: e2 } = await supabase.from('ejercicios').update({ imagen_url: nueva }).eq('imagen_url', it.url)
      if (e2) { lista[i] = { ...it, error: 'no se pudo cambiar en el ejercicio: ' + e2.message }; continue }
      lista[i] = { ...it, hecha: true }
      k++; setN(k)
      if (k % 10 === 0) await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(hechos) }, { onConflict: 'clave' })
      if (k % 5 === 0) setItems([...lista])
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(hechos) }, { onConflict: 'clave' })
    setCambios(hechos); setItems(lista); setFase('fin')
  }

  async function deshacer() {
    if (!confirm(`¿Volver a poner las ${Object.keys(cambios).length} imágenes como estaban antes de rehacerlas?`)) return
    const resto: Record<string, string> = { ...cambios }
    for (const [nueva, vieja] of Object.entries(cambios)) {
      const { error } = await supabase.from('ejercicios').update({ imagen_url: vieja }).eq('imagen_url', nueva)
      if (!error) delete resto[nueva]
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(resto) }, { onConflict: 'clave' })
    setCambios(resto); alert('Hecho.')
  }

  const caja: React.CSSProperties = { width: '100%', aspectRatio: '1', objectFit: 'contain', background: '#fff', borderRadius: 8, border: '1px solid #eee' }
  const cuenta = (t: string) => (items || []).filter(i => i.r?.tipo === t).length
  const marcadas = (items || []).filter(i => i.marcada && !i.hecha).length
  const verLista = (items || []).filter(i => i.r?.tipo === 'foto' || i.r?.tipo === 'dibujo' || i.r?.tipo === 'no')

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>Rehacer las imágenes que quedaron mal</h1>
      <p style={{ color: 'var(--gr)', fontSize: 14, lineHeight: 1.6, marginBottom: 16 }}>
        Parte de la imagen <b>original</b> de cada ejercicio. Las <b>fotos</b> vuelven a como eran (sin colores cambiados). Los <b>dibujos</b> se rehacen con el
        fondo blanco, también en los huecos encerrados, y con los colores del modelo. 1) Toca una imagen que esté <b>bien</b>: será el modelo. 2) <b>Prepara</b>.
        3) Mira el antes y después y <b>aplica</b> las marcadas. Se puede deshacer. No cierres la pantalla mientras trabaja.
      </p>
      <div className="card">
        {items === null ? 'Mirando…' : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            {modelo ? <>
              <img src={modelo.url} alt="" style={{ width: 64, height: 64, objectFit: 'contain', background: '#fff', borderRadius: 8, border: '2px solid #5A969E' }}/>
              <div style={{ fontSize: 13.5, lineHeight: 1.8 }}><b>Modelo</b><br/>
                {(['figura', 'zona', 'material'] as const).map(k => <span key={k} style={{ marginRight: 12 }}>
                  <span style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 4, background: hslCss(modelo.p[k]), border: '1px solid #ccc', verticalAlign: -2, marginRight: 4 }}/>
                  {k === 'figura' ? 'Figura' : k === 'zona' ? 'Músculo que trabaja' : 'Material'}</span>)}
              </div>
            </> : <div style={{ fontSize: 15 }}>Elige abajo una imagen que esté bien ({items.length} imágenes)</div>}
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
        {fase !== 'modelo' && <div style={{ marginTop: 8, fontSize: 13.5, color: 'var(--gr)' }}>{cuenta('dibujo')} dibujos se rehacen · {cuenta('foto')} fotos vuelven a la original · {cuenta('igual')} ya están bien · {cuenta('no')} no se pueden abrir</div>}
        {fase === 'fin' && <div style={{ marginTop: 8, fontSize: 14 }}>✓ Hecho. Ya se ven en SIE y en la app.</div>}
      </div>

      {fase === 'lista' && <div style={{ display: 'flex', gap: 8, margin: '10px 0', justifyContent: 'flex-end' }}>
        <button className="btn" onClick={() => setItems(items!.map(i => ({ ...i, marcada: i.r?.tipo === 'foto' || i.r?.tipo === 'dibujo' })))}>Marcar todas</button>
        <button className="btn" onClick={() => setItems(items!.map(i => ({ ...i, marcada: false })))}>Desmarcar todas</button>
      </div>}

      <div style={{ display: 'grid', gridTemplateColumns: fase === 'modelo' ? 'repeat(auto-fill,minmax(120px,1fr))' : 'repeat(auto-fill,minmax(250px,1fr))', gap: 10, marginTop: 10 }}>
        {fase === 'modelo' ? (items || []).map(it => (
          <button key={it.url} type="button" onClick={() => elegir(it.url)} title={it.nombres[0]}
            style={{ padding: 4, border: modelo?.url === it.url ? '3px solid #5A969E' : '1px solid #eee', borderRadius: 10, background: '#fff', cursor: 'pointer' }}>
            <img src={it.url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'contain' }}/>
          </button>
        )) : verLista.map(it => (
          <div key={it.url} className="card" style={{ padding: 10, margin: 0, opacity: !it.marcada && it.r?.tipo !== 'no' ? .55 : 1 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <img src={it.url} alt="" style={caja}/>
              {it.r?.tipo === 'dibujo' ? <img src={it.r.url} alt="" style={caja}/>
                : it.r?.tipo === 'foto' ? <img src={it.orig} alt="" style={caja}/>
                : <div style={{ display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--gr)', textAlign: 'center' }}>{it.r?.tipo === 'no' ? it.r.motivo : ''}</div>}
            </div>
            <div style={{ fontSize: 12.5, marginTop: 6 }}>{it.r?.tipo === 'foto' ? '📷 Foto: vuelve a la original · ' : ''}{it.nombres.slice(0, 2).join(' · ')}{it.nombres.length > 2 ? ` y ${it.nombres.length - 2} más` : ''}</div>
            {(it.r?.tipo === 'foto' || it.r?.tipo === 'dibujo') && <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, marginTop: 6 }}>
              {it.hecha ? '✓ Cambiada' : <><input type="checkbox" checked={!!it.marcada} disabled={fase !== 'lista'}
                onChange={e => setItems(items!.map(x => x.url === it.url ? { ...x, marcada: e.target.checked } : x))}/> Cambiar esta</>}
            </label>}
            {it.error && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 4 }}>✕ {it.error}</div>}
          </div>
        ))}
      </div>

      {Object.keys(cambios).length > 0 && <div className="card" style={{ marginTop: 20, fontSize: 13.5 }}>
        Hay <b>{Object.keys(cambios).length}</b> imágenes rehechas.{' '}
        <button className="btn" onClick={deshacer}>Deshacer: volver a como estaban</button>
      </div>}
    </div>
  )
}
