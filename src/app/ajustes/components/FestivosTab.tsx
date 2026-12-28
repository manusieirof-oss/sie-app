'use client'
import { useEffect, useState } from 'react'
import { Ic } from '@/lib/icons'
import { supabase } from '@/lib/supabase'
import { festivoDe, COLOR_FESTIVO, LABEL_FESTIVO } from '@/lib/festivos'
import { eliminarCitaDel } from '@/lib/gestionCita'
import { CabezaGrupo, BotonBorrar } from './Piezas'

// ---------------------------------------------------------------------------
// FESTIVOS, CIERRES Y VACACIONES (Manu, 28 dic): el año entero en un calendario. Se elige
// qué se marca (festivo local, cierre o las vacaciones de alguien) y se tocan los días.
// Los nacionales y de Galicia ya vienen puestos (lib/festivos). Se guarda en la misma
// clave de siempre (`eventos_calendario`, por tramos), con «Guardar cambios».
// ---------------------------------------------------------------------------

type Ev = { tipo: string, titulo: string, fecha_inicio: string, fecha_fin: string, anual?: boolean }
const META: Record<string, { label: string, color: string, bg: string }> = {
  festivo: { label: 'Festivo local', color: '#9E4E74', bg: '#F7E5EE' },
  cierre: { label: 'Cierre del centro', color: '#5E6268', bg: '#E4E5E2' },
  vacaciones: { label: 'Vacaciones', color: '#4A557E', bg: '#E1E6F5' },
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const mas1 = (f: string, n = 1) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d) }
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const fmt = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

/** Los tramos que tocan un día (los de cada año, en cualquier año). */
function delDia(evs: Ev[], f: string) {
  return evs.filter(e => {
    if (e.anual) { const md = f.slice(5); return md >= e.fecha_inicio.slice(5) && md <= (e.fecha_fin || e.fecha_inicio).slice(5) }
    return f >= e.fecha_inicio && f <= (e.fecha_fin || e.fecha_inicio)
  })
}

export default function FestivosTab({ ajustes, set }: any) {
  let eventos: Ev[] = []
  try { const e = ajustes.eventos_calendario ? JSON.parse(ajustes.eventos_calendario) : null; if (Array.isArray(e)) eventos = e } catch {}
  const setEventos = (arr: Ev[]) => set('eventos_calendario', JSON.stringify(arr.sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio))))
  const [anio, setAnio] = useState(new Date().getFullYear())
  const [tipo, setTipo] = useState<'festivo' | 'cierre' | 'vacaciones'>('vacaciones')
  const [titulo, setTitulo] = useState('')
  const [anual, setAnual] = useState(false)
  const [equipo, setEquipo] = useState<string[]>([])
  const [borrando, setBorrando] = useState('')
  useEffect(() => { supabase.from('perfiles').select('nombre').order('nombre').then(({ data }) => setEquipo((data || []).map((p: any) => String(p.nombre || '').trim()).filter(Boolean))) }, [])

  /* TOCAR UN DÍA: si ya está marcado con lo que se está poniendo, se quita ese día (el tramo
     se parte); si no, se añade y se junta con los días de al lado iguales. */
  function tocar(f: string) {
    const t = titulo.trim()
    if (!t) { alert(tipo === 'vacaciones' ? 'Elige primero de quién son las vacaciones.' : 'Escribe primero el nombre (ej. «Virxe da Mercé» o «Cierre de agosto»).'); return }
    const igual = (e: Ev) => e.tipo === tipo && e.titulo === t && !!e.anual === anual
    const esta = eventos.find(e => igual(e) && delDia([e], f).length)
    let l = [...eventos]
    if (esta) {
      l = l.filter(e => e !== esta)
      const ini = esta.fecha_inicio, fin = esta.fecha_fin || esta.fecha_inicio
      const fx = anual ? esta.fecha_inicio.slice(0, 5) + f.slice(5) : f
      if (ini < fx) l.push({ ...esta, fecha_inicio: ini, fecha_fin: mas1(fx, -1) })
      if (fin > fx) l.push({ ...esta, fecha_inicio: mas1(fx, 1), fecha_fin: fin })
    } else {
      let nuevo: Ev = { tipo, titulo: t, fecha_inicio: f, fecha_fin: f, anual }
      // Juntar con el de antes y el de después.
      const antes = l.find(e => igual(e) && (e.fecha_fin || e.fecha_inicio) === mas1(f, -1))
      const despues = l.find(e => igual(e) && e.fecha_inicio === mas1(f, 1))
      if (antes) { l = l.filter(e => e !== antes); nuevo = { ...nuevo, fecha_inicio: antes.fecha_inicio } }
      if (despues) { l = l.filter(e => e !== despues); nuevo = { ...nuevo, fecha_fin: despues.fecha_fin || despues.fecha_inicio } }
      l.push(nuevo)
    }
    setEventos(l)
  }

  /* DÍA CERRADO: BORRAR SUS CITAS. Un festivo o un cierre no borra nada solo: con el botón
     se cuentan las citas de esos días, se pregunta dos veces (la segunda, escribiendo BORRAR)
     y se borran una a una como desde la agenda (recuperaciones, bonos y sesiones se recolocan). */
  async function borrarCitasDe(desde: string, hasta: string, nombre: string) {
    const { data, error } = await supabase.from('citas').select('id,bono_id').gte('fecha', desde).lte('fecha', hasta || desde)
    if (error) { alert('No se han podido mirar las citas: ' + error.message); return }
    const lista = data || []
    const dias = hasta && hasta !== desde ? `del ${fmt(desde)} al ${fmt(hasta)}` : `del ${fmt(desde)}`
    if (!lista.length) { alert(`No hay citas ${dias}.`); return }
    if (!confirm(`${nombre}: hay ${lista.length} ${lista.length === 1 ? 'cita' : 'citas'} ${dias}.\n\n¿Quieres BORRARLAS todas? No se puede deshacer.`)) return
    if ((prompt(`Para confirmar, escribe BORRAR (se borrarán ${lista.length} citas ${dias}):`) || '').trim().toUpperCase() !== 'BORRAR') { alert('No se ha borrado nada.'); return }
    let ok = 0; const fallos: string[] = []
    for (let i = 0; i < lista.length; i++) {
      setBorrando(`Borrando ${i + 1} de ${lista.length}…`)
      const r = await eliminarCitaDel(lista[i])
      if (r.ok) ok++; else fallos.push(r.error)
    }
    setBorrando('')
    alert(`Borradas ${ok} de ${lista.length} citas ${dias}.` + (fallos.length ? `\n\nNo se pudieron borrar ${fallos.length}:\n` + fallos.slice(0, 3).join('\n') : ''))
  }

  const hoy = iso(new Date())
  const delAnio = eventos.filter(e => e.anual || e.fecha_inicio.slice(0, 4) === String(anio) || (e.fecha_fin || '').slice(0, 4) === String(anio))
  const sugerencias = tipo === 'vacaciones' ? equipo : Array.from(new Set(eventos.filter(e => e.tipo === tipo).map(e => e.titulo)))

  return (
    <div className="card">
      <div className="card-title" style={{ justifyContent: 'space-between' }}>
        <span className="ct-l"><Ic name="calendario"/> Festivos, cierres y vacaciones</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="btn btn-t btn-sm" onClick={() => setAnio(a => a - 1)}>‹</button>
          <b style={{ fontSize: 15, minWidth: 48, textAlign: 'center' }}>{anio}</b>
          <button className="btn btn-t btn-sm" onClick={() => setAnio(a => a + 1)}>›</button>
        </span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Salen en la agenda (vista Mes) y los días de cierre o festivo no se ponen citas al programar. Los festivos nacionales y de Galicia
        ya vienen puestos. Elige qué marcas y toca los días; si vuelves a tocar uno, se quita. Se guarda con «Guardar cambios».
      </div>

      {/* QUÉ SE MARCA */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '10px 12px', background: 'var(--bl)', border: '1px solid var(--bd)', borderRadius: 12, marginBottom: 14, position: 'sticky', top: 0, zIndex: 2 }}>
        <span style={{ fontSize: 12, color: 'var(--gr)' }}>Marcar:</span>
        {(['vacaciones', 'festivo', 'cierre'] as const).map(k => (
          <button key={k} type="button" className={`chip-sel ${tipo === k ? 'on' : ''}`} onClick={() => { setTipo(k); setTitulo(''); setAnual(false) }}
            style={tipo === k ? { background: META[k].color, borderColor: META[k].color, color: '#fff' } : undefined}>{META[k].label}</button>
        ))}
        <span style={{ width: 1, height: 22, background: 'var(--bd)' }}/>
        {tipo === 'vacaciones'
          ? sugerencias.map(n => <button key={n} type="button" className={`chip-sel ${titulo === n ? 'on' : ''}`} onClick={() => setTitulo(n)}>{n}</button>)
          : <>
              <input className="input" list="nombres-ev" value={titulo} onChange={e => setTitulo(e.target.value)} placeholder={tipo === 'festivo' ? 'ej. Virxe da Mercé' : 'ej. Cierre de agosto'} style={{ fontSize: 13, padding: '4px 8px', width: 190 }}/>
              <datalist id="nombres-ev">{sugerencias.map(n => <option key={n} value={n}/>)}</datalist>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--gr)', cursor: 'pointer' }}>
                <input type="checkbox" checked={anual} onChange={e => setAnual(e.target.checked)}/> Todos los años</label>
            </>}
      </div>

      {/* EL AÑO */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))', gap: 14 }}>
        {MESES.map((nm, m) => {
          const primero = new Date(anio, m, 1), dias = new Date(anio, m + 1, 0).getDate()
          const hueco = (primero.getDay() + 6) % 7
          return (
            <div key={m}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{nm}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2 }}>
                {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => <span key={d} style={{ fontSize: 9.5, color: 'var(--grl)', textAlign: 'center' }}>{d}</span>)}
                {Array.from({ length: hueco }, (_, i) => <span key={'h' + i}/>)}
                {Array.from({ length: dias }, (_, i) => {
                  const f = iso(new Date(anio, m, i + 1)), fs = festivoDe(f), evs = delDia(eventos, f)
                  const ev = evs.find(e => e.tipo !== 'vacaciones') || evs[0]
                  const finde = (hueco + i) % 7 >= 5
                  const color = ev ? META[ev.tipo]?.color : fs ? COLOR_FESTIVO[fs.tipo] : null
                  const tit = [fs ? `${fs.nombre} (${LABEL_FESTIVO[fs.tipo]})` : '', ...evs.map(e => `${META[e.tipo]?.label}: ${e.titulo}`)].filter(Boolean).join('\n')
                  return (
                    <button key={f} type="button" title={tit || undefined} onClick={() => tocar(f)}
                      style={{ position: 'relative', height: 26, borderRadius: 6, border: f === hoy ? '1.5px solid var(--n)' : '1px solid transparent', cursor: 'pointer', fontSize: 11.5, fontFamily: 'inherit', padding: 0,
                        background: color ? color : finde ? 'var(--bl)' : '#fff', color: color ? '#fff' : finde ? 'var(--grl)' : 'var(--n)', fontWeight: color ? 600 : 400 }}>
                      {i + 1}
                      {evs.length > 1 && <i style={{ position: 'absolute', right: 2, top: 2, width: 5, height: 5, borderRadius: 99, background: '#fff' }}/>}
                    </button>)
                })}
              </div>
            </div>)
        })}
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--gr)', margin: '12px 0 16px' }}>
        {(['nacional', 'autonomico'] as const).map(k => <span key={k}><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: COLOR_FESTIVO[k], marginRight: 4 }}/>{LABEL_FESTIVO[k]}</span>)}
        {Object.entries(META).map(([k, m]) => <span key={k}><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: m.color, marginRight: 4 }}/>{m.label}</span>)}
      </div>

      {/* LA LISTA DEL AÑO, con borrar citas en festivos y cierres. */}
      <CabezaGrupo t={`Lo marcado en ${anio}`} ayuda={delAnio.length ? `${delAnio.length} tramos` : 'nada aún'}/>
      {borrando && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--red)', marginBottom: 8 }}>{borrando}</div>}
      {delAnio.map((e, i) => {
        const m = META[e.tipo] || META.festivo
        const ini = e.anual ? anio + e.fecha_inicio.slice(4) : e.fecha_inicio, fin = e.anual ? anio + (e.fecha_fin || e.fecha_inicio).slice(4) : (e.fecha_fin || e.fecha_inicio)
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--bl)' }}>
            <span style={{ width: 6, alignSelf: 'stretch', background: m.color, borderRadius: 3 }}/>
            <span style={{ fontSize: 11, fontWeight: 600, color: m.color, minWidth: 120 }}>{m.label}</span>
            <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{e.titulo}</span>
            <span style={{ fontSize: 12, color: 'var(--gr)' }}>{ini === fin ? fmt(ini) : `${fmt(ini)} – ${fmt(fin)}`}{e.anual ? ' · cada año' : ''}</span>
            {e.tipo !== 'vacaciones' && <button type="button" className="btn btn-t btn-sm" disabled={!!borrando} title="Borra las citas de esos días (pregunta antes)" onClick={() => borrarCitasDe(ini, fin, e.titulo)}>Borrar citas</button>}
            <BotonBorrar onClick={() => setEventos(eventos.filter(x => x !== e))} title="Quitar del calendario"/>
          </div>)
      })}
    </div>
  )
}
