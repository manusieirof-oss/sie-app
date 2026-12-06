'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { nivelPersona } from '@/lib/nivelEjercicio'

/**
 * NIVEL DE SUS EJERCICIOS (ficha). La media del esfuerzo y del control (1-5) de los
 * ejercicios que ha hecho en los últimos 3 meses, cada uno contado por los días que lo
 * hizo. Es de los EJERCICIOS, no una nota de la persona. Lo usará el creador automático.
 */
export default function NivelEjercicios({ pacienteId }: { pacienteId: string }) {
  const [r, setR] = useState<null | { media: { esf: number, ctrl: number }, techo: { esf: number, ctrl: number }, n: number, dias: number }>(null)
  // Cuánto le cuesta (0-10, lo que dice él en su app o se apunta en el taller): media de 3 meses.
  const [cuesta, setCuesta] = useState<null | { media: number, n: number }>(null)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const desde = new Date(Date.now() - 91 * 864e5).toISOString().slice(0, 10)
      supabase.from('citas').select('esfuerzo').eq('paciente_id', pacienteId).gte('fecha', desde).not('esfuerzo', 'is', null).then(({ data, error }) => {
        if (!vivo || error || !data?.length) return
        setCuesta({ media: data.reduce((a: number, x: any) => a + x.esfuerzo, 0) / data.length, n: data.length })
      })
      const rg = await traerTodo<any>((d, h) => supabase.from('registros_ejercicio').select('ejercicio_id,fecha').eq('paciente_id', pacienteId)
        .eq('finalizado', true).gte('fecha', desde).order('id').range(d, h))
      const veces: Record<string, Set<string>> = {}
      ;(rg.filas || []).forEach((x: any) => { if (x.ejercicio_id) (veces[x.ejercicio_id] ||= new Set()).add(x.fecha) })
      const ids = Object.keys(veces)
      const vacio = { media: { esf: 0, ctrl: 0 }, techo: { esf: 0, ctrl: 0 }, n: 0, dias: 0 }
      if (!ids.length) { if (vivo) setR(vacio); return }
      const { data, error } = await supabase.from('ejercicios').select('id,nivel').in('id', ids)
      if (error) { if (vivo) setR(null); return }
      const v = Object.fromEntries(Object.entries(veces).map(([k, d]) => [k, d.size]))
      const np = nivelPersona(v, id => { const e: any = (data || []).find((x: any) => x.id === id); return e?.nivel?.esf ? { esf: e.nivel.esf, ctrl: e.nivel.ctrl || 1 } : null })
      const dias = new Set((rg.filas || []).map((x: any) => x.fecha)).size
      if (vivo) setR(np ? { ...np, n: np.ejercicios, dias } : vacio)
    })()
    return () => { vivo = false }
  }, [pacienteId])
  if (!r) return null
  const f = (v: number) => v.toFixed(1).replace('.', ',')
  const barra = (v: number, c: string) => <span style={{ display: 'inline-block', width: 80, height: 8, borderRadius: 6, background: '#EEECE7', overflow: 'hidden', verticalAlign: 'middle', margin: '0 6px' }}>
    <i style={{ display: 'block', height: '100%', width: `${v / 5 * 100}%`, background: c }} /></span>
  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>Nivel de sus ejercicios</b>
        {r.n ? <>
          {/* DOS COSAS: a qué nivel entrena (media de todo lo que hace) y hasta dónde llega
              (sus 3 más exigentes). La diferencia dice si entrena por debajo de lo que puede. */}
          <span style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontSize: 13 }}><small style={{ color: 'var(--grl)', display: 'inline-block', width: 92 }}>Entrena a</small>Esfuerzo{barra(r.media.esf, '#D4A24E')}<b style={{ color: '#B8862F' }}>{f(r.media.esf)}</b>
              <span style={{ marginLeft: 12 }}>Control{barra(r.media.ctrl, 'var(--g)')}<b style={{ color: 'var(--gd)' }}>{f(r.media.ctrl)}</b></span></span>
            <span style={{ fontSize: 13 }}><small style={{ color: 'var(--grl)', display: 'inline-block', width: 92 }}>Llega a</small>Esfuerzo{barra(r.techo.esf, '#D4A24E')}<b style={{ color: '#B8862F' }}>{f(r.techo.esf)}</b>
              <span style={{ marginLeft: 12 }}>Control{barra(r.techo.ctrl, 'var(--g)')}<b style={{ color: 'var(--gd)' }}>{f(r.techo.ctrl)}</b></span></span>
          </span>
          <small style={{ color: 'var(--grl)' }}>{r.n} ejercicios en {r.dias} clases · últimos 3 meses</small>
          {cuesta && <span style={{ fontSize: 13 }} title="Lo que dice él (app) o se apunta en el taller, de 0 a 10">Le cuesta <b>{f(cuesta.media)}/10</b> <small style={{ color: 'var(--grl)' }}>({cuesta.n} clases)</small></span>}
        </> : <small style={{ color: 'var(--grl)' }}>Sin clases apuntadas en los últimos 3 meses</small>}
      </div>
      <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 4 }}>De los ejercicios que hace (de 1 a 5), no una nota de la persona. «Entrena a»: la media de todo, contando lo suave. «Llega a»: sus 3 ejercicios más exigentes que repite.</div>
    </div>
  )
}
