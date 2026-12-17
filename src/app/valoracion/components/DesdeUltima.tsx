'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import MapaTrabajo from '@/components/MapaTrabajo'
import { type Mapa } from '@/lib/mapaTrabajo'
import { ZPLAN } from '@/lib/planCalor'
import { GUSTA_ZONAS, GUSTA_CAPS, leerPrefPaciente } from '@/lib/estiloEntreno'

// ---------------------------------------------------------------------------
// «DESDE LA ÚLTIMA VALORACIÓN» (revaloración, arriba del paso Anamnesis). Lo que pasó
// desde entonces, para revalorar sabiéndolo:
//   · Cifras: clases hechas, asistencia, faltas, días por semana y cuánto de su sesión hace.
//   · El cuerpo 3D y el % por zona de ese periodo (el mapa de trabajo de la ficha).
//   · Cómo se encontraba la última vez (bienestar y estrés) frente a lo que se marca hoy.
//   · Lo que dijo que le gustaría trabajar, y si de verdad lo trabajó.
// ---------------------------------------------------------------------------

const fecha = (f?: string | null) => f ? String(f).slice(0, 10).split('-').reverse().join('/') : ''
const semanasEntre = (desde: string) => Math.max(1, (Date.now() - new Date(desde + 'T12:00:00').getTime()) / (7 * 864e5))

export default function DesdeUltima({ pacienteId, anterior, borgHoy, estresHoy }: {
  pacienteId: string, anterior: any, borgHoy?: number | null, estresHoy?: number | null
}) {
  // DESDE CUÁNDO: la última valoración ANTERIOR A HOY (si la de hoy ya se guardó, no vale:
  // daría un periodo vacío). Si no hay ninguna en SIE, desde su primera clase hecha.
  const hoy0 = new Date().toISOString().slice(0, 10)
  const [desdeBD, setDesdeBD] = useState<{ f: string, tipo: 'valoracion' | 'primera' } | null>(null)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { data: v } = await supabase.from('valoraciones').select('fecha').eq('paciente_id', pacienteId).lt('fecha', hoy0).order('fecha', { ascending: false }).limit(1)
      if (v?.[0]?.fecha) { if (vivo) setDesdeBD({ f: String(v[0].fecha).slice(0, 10), tipo: 'valoracion' }); return }
      const { data: c } = await supabase.from('citas').select('fecha').eq('paciente_id', pacienteId).eq('estado', 'realizada').order('fecha').limit(1)
      if (vivo) setDesdeBD(c?.[0]?.fecha ? { f: String(c[0].fecha).slice(0, 10), tipo: 'primera' } : null)
    })()
    return () => { vivo = false }
  }, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps
  const desde = desdeBD?.f || ''
  // Lo «de la última vez» solo si es de antes de hoy (la de hoy guardada no cuenta).
  const antes = anterior && String(anterior.fecha || '').slice(0, 10) < hoy0 ? anterior : null
  const [abierto, setAbierto] = useState(true)
  const [cifras, setCifras] = useState<{ hechas: number, faltas: number, canceladas: number, pctSesion: number | null } | null>(null)
  const [gusta, setGusta] = useState<any>(null)
  const [mapa, setMapa] = useState<Mapa | null>(null)

  useEffect(() => {
    if (!desde) return
    let vivo = true
    ;(async () => {
      const hoy = new Date().toISOString().slice(0, 10)
      const { data: citas } = await supabase.from('citas').select('id,fecha,estado,sesion_id')
        .eq('paciente_id', pacienteId).gte('fecha', desde).lte('fecha', hoy).limit(1000)
      const cs = citas || []
      const hechas = cs.filter((c: any) => c.estado === 'realizada')
      // CUÁNTO DE SU SESIÓN HACE: ejercicios apuntados ese día entre los que tenía su sesión.
      let pctSesion: number | null = null
      const conSes = hechas.filter((c: any) => c.sesion_id)
      if (conSes.length) {
        const sids = Array.from(new Set(conSes.map((c: any) => c.sesion_id)))
        const [{ data: ses }, { data: regs }] = await Promise.all([
          supabase.from('sesiones').select('id,partes').in('id', sids),
          supabase.from('registros_ejercicio').select('fecha,sesion_id,ejercicio_id').eq('paciente_id', pacienteId).gte('fecha', desde).limit(5000),
        ])
        const nEj: Record<string, number> = {}
        ;(ses || []).forEach((s: any) => { nEj[s.id] = (Array.isArray(s.partes) ? s.partes : []).reduce((n: number, p: any) => n + ((p?.ejercicios || []).length), 0) })
        const hechosDia: Record<string, Set<string>> = {}
        ;(regs || []).forEach((r: any) => { const k = r.fecha + '|' + r.sesion_id; (hechosDia[k] ||= new Set()).add(r.ejercicio_id) })
        const ps = conSes.map((c: any) => { const n = nEj[c.sesion_id]; return n ? Math.min(1, (hechosDia[c.fecha + '|' + c.sesion_id]?.size || 0) / n) : null }).filter((x: any) => x != null) as number[]
        if (ps.length) pctSesion = Math.round(100 * ps.reduce((a, b) => a + b, 0) / ps.length)
      }
      const p = await leerPrefPaciente(pacienteId).catch(() => null)
      if (!vivo) return
      setCifras({ hechas: hechas.length, faltas: cs.filter((c: any) => c.estado === 'falta').length, canceladas: cs.filter((c: any) => c.estado === 'cancelada').length, pctSesion })
      setGusta(p?.gusta || null)
    })()
    return () => { vivo = false }
  }, [pacienteId, desde])

  if (!desde) return null
  const asis = cifras && (cifras.hechas + cifras.faltas) ? Math.round(100 * cifras.hechas / (cifras.hechas + cifras.faltas)) : null
  const porSemana = cifras ? (cifras.hechas / semanasEntre(desde)).toFixed(1).replace('.', ',') : '—'
  const dif = (hoy?: number | null, antes?: number | null) => (hoy == null || antes == null) ? null : hoy - antes

  // LO QUE PIDIÓ FRENTE A LO QUE HIZO: zonas por los músculos (grupos del muñeco) y tipo de trabajo por la intención.
  const totMus = mapa ? Object.values(mapa.musculos).reduce((n, v) => n + v, 0) : 0
  const pctZona = (k: string) => {
    const Z = ZPLAN.find(z => z.k === k); if (!mapa || !Z || !Z.rig.length || !totMus) return null
    return Math.round(100 * Z.rig.reduce((n, g) => n + (mapa.musculos[g] || 0), 0) / totMus)
  }
  const pctCap = (k: string) => mapa && mapa.total ? Math.round(100 * (mapa.porInt[k] || 0) / mapa.total) : null
  const pedido: { n: string, pct: number | null }[] = [
    ...(gusta?.zonas || []).map((k: string) => ({ n: GUSTA_ZONAS.find(z => z[0] === k)?.[1] || k, pct: pctZona(k) })),
    ...(gusta?.caps || []).map((k: string) => ({ n: GUSTA_CAPS.find(z => z[0] === k)?.[1] || k, pct: pctCap(k) })),
  ]
  const verde = '#2F6B4F', rojo = '#B03A32'
  const k = (n: any, t: string) => <div style={{ background: 'var(--bl)', borderRadius: 10, padding: '9px 10px' }}><b style={{ fontSize: 20, display: 'block' }}>{n}</b><span style={{ fontSize: 11.5, color: 'var(--gr)' }}>{t}</span></div>
  const tit = (t: string) => <div style={{ fontSize: 11, letterSpacing: '.05em', textTransform: 'uppercase', color: 'var(--grl)', fontWeight: 600, marginBottom: 8 }}>{t}</div>

  return (
    <div className="card" style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }} onClick={() => setAbierto(a => !a)}>
        <div className="card-title" style={{ margin: 0 }}>{desdeBD?.tipo === 'primera' ? 'Desde su primera clase' : 'Desde la última valoración'} · {fecha(desde)} → hoy</div>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--grl)' }}>{abierto ? 'Plegar ▴' : 'Ver ▾'}</span>
      </div>
      {abierto && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8, margin: '10px 0 12px' }}>
          {k(cifras ? cifras.hechas : '…', 'clases hechas')}
          {k(asis != null ? asis + ' %' : '—', `asistencia${cifras ? ` (${cifras.faltas} faltas)` : ''}`)}
          {k(cifras?.pctSesion != null ? cifras.pctSesion + ' %' : '—', 'de su sesión hecha, de media')}
          {k(porSemana, 'días por semana')}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 10, marginBottom: 12 }}>
          <div style={{ border: '1px solid var(--bd)', borderRadius: 12, padding: '10px 12px' }}>
            {tit('Cómo se encontraba la última vez')}
            {([['Bienestar', antes?.borg, borgHoy, true], ['Estrés', antes?.estres, estresHoy, false]] as [string, any, any, boolean][]).map(([n, a, h, masEsMejor]) => {
              const d = dif(h, a)
              return <div key={n} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 13, marginBottom: 5 }}>
                <span style={{ width: 80 }}>{n}</span><b>{a != null ? `${a}/10` : '—'}</b>
                {d != null && d !== 0 && <span style={{ fontSize: 12, fontWeight: 600, color: (d > 0) === masEsMejor ? verde : rojo }}>hoy {h}/10 · {d > 0 ? '+' : ''}{d}</span>}
                {d === 0 && <span style={{ fontSize: 12, color: 'var(--grl)' }}>hoy igual</span>}
              </div>
            })}
            <div style={{ fontSize: 11.5, color: 'var(--grl)' }}>Hoy: lo que marcaste en Escalas.</div>
          </div>
          <div style={{ border: '1px solid var(--bd)', borderRadius: 12, padding: '10px 12px' }}>
            {tit('Lo que dijo que le gustaría trabajar')}
            {!pedido.length ? <div style={{ fontSize: 12.5, color: 'var(--grl)' }}>La otra vez no marcó nada.</div>
              : pedido.map(x => <div key={x.n} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 13, marginBottom: 4 }}>
                <span style={{ fontSize: 12, padding: '2px 9px', borderRadius: 99, background: '#E7F2EC', color: verde }}>{x.n}</span>
                {x.pct == null ? <span style={{ fontSize: 12, color: 'var(--grl)' }}>no se puede medir aquí</span>
                  : x.pct >= 10 ? <span style={{ fontSize: 12, fontWeight: 600, color: verde }}>✓ {x.pct} % de su trabajo</span>
                  : <span style={{ fontSize: 12, fontWeight: 600, color: rojo }}>poco · {x.pct} %</span>}
              </div>)}
          </div>
        </div>

        {tit('Su trabajo en este periodo')}
        <MapaTrabajo pacienteId={pacienteId} desde={desde} onMapa={setMapa} alto={300} chipsZona/>
      </>}
    </div>
  )
}
