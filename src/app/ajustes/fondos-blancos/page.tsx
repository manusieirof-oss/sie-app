'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { fondoBlanco, type ResultadoFondo } from '@/lib/fondoBlanco'

// ---------------------------------------------------------------------------
// IMÁGENES DE EJERCICIOS CON FONDO BLANCO. Página de un solo uso.
//
// Las ilustraciones tienen fondos distintos (blanco, perla, grisáceo) y en la app se nota.
// Aquí se prepara cada una con el fondo en blanco puro y se enseña al lado de la original.
// Al aplicar, la nueva se guarda APARTE (fotos/ejercicios-blanco/…) y el ejercicio pasa a
// usarla; la original no se borra. Lo cambiado se apunta en ajustes 'fondos_blancos'
// (nueva → original) para poder deshacerlo con el botón de abajo.
// ---------------------------------------------------------------------------

type Item = { url: string, nombres: string[], r?: ResultadoFondo, marcada?: boolean, hecha?: boolean, error?: string }
const CLAVE = 'fondos_blancos'

export default function FondosBlancos() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [fase, setFase] = useState<'nada' | 'preparando' | 'lista' | 'aplicando' | 'fin'>('nada')
  const [n, setN] = useState(0)
  const [cambios, setCambios] = useState<Record<string, string>>({})
  const [filtro, setFiltro] = useState<'cambia' | 'todas'>('cambia')

  useEffect(() => {
    traerTodo<any>((d, h) => supabase.from('ejercicios').select('id,nombre,imagen_url').not('imagen_url', 'is', null).order('id').range(d, h)).then(r => {
      const por = new Map<string, string[]>()
      r.filas.forEach((e: any) => { const u = String(e.imagen_url || '').trim(); if (u && !u.includes('/ejercicios-blanco/')) por.set(u, [...(por.get(u) || []), e.nombre]) })
      setItems(Array.from(por.entries()).map(([url, nombres]) => ({ url, nombres })))
    })
    supabase.from('ajustes_registro').select('valor').eq('clave', CLAVE).maybeSingle().then(({ data }) => { try { setCambios(JSON.parse(data?.valor || '{}')) } catch {} })
  }, [])

  async function preparar() {
    if (!items) return
    setFase('preparando')
    const lista = [...items]
    for (let i = 0; i < lista.length; i++) {
      const r = await fondoBlanco(lista[i].url)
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
      const ruta = `ejercicios-blanco/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
      const { error: e1 } = await supabase.storage.from('fotos').upload(ruta, it.r.blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '604800' })
      if (e1) { lista[i] = { ...it, error: 'no se pudo guardar: ' + e1.message }; continue }
      const nueva = supabase.storage.from('fotos').getPublicUrl(ruta).data.publicUrl
      const { error: e2 } = await supabase.from('ejercicios').update({ imagen_url: nueva }).eq('imagen_url', it.url)
      if (e2) { lista[i] = { ...it, error: 'no se pudo cambiar en el ejercicio: ' + e2.message }; continue }
      hechos[nueva] = it.url
      lista[i] = { ...it, hecha: true }
      k++; setN(k)
      // Se apunta cada 10 (y al final) para poder deshacer aunque se corte a medias.
      if (k % 10 === 0) await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(hechos) }, { onConflict: 'clave' })
      if (k % 5 === 0) setItems([...lista])
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(hechos) }, { onConflict: 'clave' })
    setCambios(hechos); setItems(lista); setFase('fin')
  }

  async function deshacer() {
    if (!confirm(`¿Volver a poner las ${Object.keys(cambios).length} imágenes originales?`)) return
    const resto: Record<string, string> = { ...cambios }
    for (const [nueva, vieja] of Object.entries(cambios)) {
      const { error } = await supabase.from('ejercicios').update({ imagen_url: vieja }).eq('imagen_url', nueva)
      if (!error) delete resto[nueva]
    }
    await supabase.from('ajustes_registro').upsert({ clave: CLAVE, valor: JSON.stringify(resto) }, { onConflict: 'clave' })
    setCambios(resto); alert('Hecho. Recarga la página para verlas.')
  }

  const cuenta = (t: string) => (items || []).filter(i => i.r?.tipo === t).length
  const marcadas = (items || []).filter(i => i.marcada && !i.hecha && i.r?.tipo === 'cambia').length
  const vistas = (items || []).filter(i => filtro === 'todas' ? i.r : i.r?.tipo === 'cambia')

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>Imágenes de ejercicios con fondo blanco</h1>
      <p style={{ color: 'var(--gr)', fontSize: 14, lineHeight: 1.6, marginBottom: 16 }}>
        Pone en blanco puro el fondo de cada ilustración (solo el que llega a los bordes; el dibujo no se toca).
        Primero <b>prepara</b> y mira cómo quedan; luego <b>aplica</b> las marcadas. Las originales no se borran y se puede deshacer.
        No cierres la pantalla mientras trabaja.
      </p>
      <div className="card">
        {items === null ? 'Mirando…' : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 15 }}><b>{items.length}</b> imágenes distintas</div>
            {fase !== 'nada' && <div style={{ fontSize: 13.5, color: 'var(--gr)' }}>· {cuenta('cambia')} para cambiar · {cuenta('ya')} ya blancas · {cuenta('no')} no se tocan</div>}
            <span style={{ flex: 1 }}/>
            {(fase === 'nada' || fase === 'preparando') && <button className="btn btn-p" disabled={fase === 'preparando' || !items.length} onClick={preparar}>
              {fase === 'preparando' ? `Preparando… ${n} de ${items.length}` : 'Preparar'}</button>}
            {(fase === 'lista' || fase === 'aplicando' || fase === 'fin') && <button className="btn btn-p" disabled={fase === 'aplicando' || !marcadas} onClick={aplicar}>
              {fase === 'aplicando' ? `Aplicando… ${n}` : `Aplicar a las marcadas (${marcadas})`}</button>}
          </div>
        )}
        {fase === 'fin' && <div style={{ marginTop: 10, fontSize: 14 }}>✓ Hecho. Ya se ven en SIE y en la app.</div>}
      </div>

      {items && items.some(i => i.r) && <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
        <button className={'btn' + (filtro === 'cambia' ? ' btn-p' : '')} onClick={() => setFiltro('cambia')}>Las que cambian</button>
        <button className={'btn' + (filtro === 'todas' ? ' btn-p' : '')} onClick={() => setFiltro('todas')}>Todas</button>
        {fase === 'lista' && <><span style={{ flex: 1 }}/>
          <button className="btn" onClick={() => setItems(items.map(i => ({ ...i, marcada: i.r?.tipo === 'cambia' })))}>Marcar todas</button>
          <button className="btn" onClick={() => setItems(items.map(i => ({ ...i, marcada: false })))}>Desmarcar todas</button></>}
      </div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))', gap: 10 }}>
        {vistas.map(it => (
          <div key={it.url} className="card" style={{ padding: 10, margin: 0, opacity: it.r?.tipo === 'cambia' && !it.marcada ? .55 : 1 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <img src={it.url} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'contain', background: '#fff', borderRadius: 8, border: '1px solid #eee' }}/>
              {it.r?.tipo === 'cambia'
                ? <img src={it.r.url} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'contain', background: '#fff', borderRadius: 8, border: '1px solid #eee' }}/>
                : <div style={{ display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--gr)', textAlign: 'center', padding: 6 }}>{it.r?.tipo === 'ya' ? 'Ya es blanca' : it.r?.tipo === 'no' ? `No se toca: ${it.r.motivo}` : ''}</div>}
            </div>
            <div style={{ fontSize: 12.5, marginTop: 6, lineHeight: 1.35 }}>
              {it.r?.tipo === 'cambia' && <span title="Color del fondo que tenía" style={{ display: 'inline-block', width: 11, height: 11, borderRadius: 3, background: it.r.fondo, border: '1px solid #ccc', marginRight: 5, verticalAlign: -1 }}/>}
              {it.nombres.slice(0, 2).join(' · ')}{it.nombres.length > 2 ? ` y ${it.nombres.length - 2} más` : ''}
            </div>
            {it.r?.tipo === 'cambia' && <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, marginTop: 6 }}>
              {it.hecha ? '✓ Cambiada' : <><input type="checkbox" checked={!!it.marcada} disabled={fase !== 'lista'}
                onChange={e => setItems(items!.map(x => x.url === it.url ? { ...x, marcada: e.target.checked } : x))}/> Cambiar esta</>}
            </label>}
            {it.error && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 4 }}>✕ {it.error}</div>}
          </div>
        ))}
      </div>

      {Object.keys(cambios).length > 0 && <div className="card" style={{ marginTop: 20, fontSize: 13.5 }}>
        Hay <b>{Object.keys(cambios).length}</b> imágenes cambiadas a fondo blanco.{' '}
        <button className="btn" onClick={deshacer}>Deshacer: volver a las originales</button>
      </div>}
    </div>
  )
}
