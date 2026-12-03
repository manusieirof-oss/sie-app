'use client'
import FiltroObjetivos from '@/components/FiltroObjetivos'
import { useEffect, useState } from 'react'
import { Ic } from '@/lib/icons'
import { esPlantilla } from '@/lib/sesiones'
import { cargarSistemas, borrarSistema, PROGRESIONES, Sistema } from '@/lib/sistemas'
import ModalSistema from './ModalSistema'

// ---------------------------------------------------------------------------
// SISTEMAS Y MÉTODOS · el nivel de arriba de la biblioteca
//
// Ejercicios → sesiones → sistemas. Aquí solo se define el molde: qué fases tiene,
// cómo se pasa de una a otra y qué sesiones propone cada una. A quién se le pone
// y desde cuándo es cosa de la ficha del paciente, no de la biblioteca.
// ---------------------------------------------------------------------------

export default function SistemasTab({ objetivos = [], sesiones = [], ejercicios = [], etiquetas = [], testsLib = [], cargar: recargarBiblio, objetivoInicial }: any) {
  const [lista, setLista] = useState<Sistema[]>([])
  const [cargando, setCargando] = useState(true)
  const [editando, setEditando] = useState<any>(undefined)
  /**
   * FILTRAR POR OBJETIVO.
   *
   * No lo había: con una docena de sistemas no hacía falta. Hace falta al llegar aquí
   * desde la ficha de un paciente preguntando «¿qué ciclo sirve para esto?», que es
   * una pregunta que no se responde leyendo doce nombres.
   *
   * Los objetivos de un sistema son los de las sesiones de sus fases, como en todo lo
   * demás: no se guardan, se deducen.
   */
  const [filtroObj, setFiltroObj] = useState<string>('')
  useEffect(() => { if (objetivoInicial) setFiltroObj(objetivoInicial) }, [objetivoInicial])

  const objetivosDe = (s: any) => {
    const ids: string[] = []
    ;(s.fases || []).forEach((f: any) => (f.objetivos || []).forEach((oid: string) => {
      if (ids.includes(oid) === false) ids.push(oid)
    }))
    return ids
  }

  useEffect(() => { cargar() }, [])
  async function cargar() {
    setCargando(true)
    setLista(await cargarSistemas(false))
    setCargando(false)
  }

  // Solo plantillas: una sesión que ya es de un paciente no es material de molde.
  const plantillas = (sesiones || []).filter(esPlantilla)

  async function eliminar(s: Sistema) {
    if (!confirm(`¿Borrar «${s.nombre}»? Lo que ya se copió a cada paciente se queda como está.`)) return
    const r = await borrarSistema(s.id)
    if (!r.ok) { alert(r.error); return }
    cargar()
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <div style={{ flex: 1, fontSize: 12, color: 'var(--gr)' }}>
          {cargando ? 'Cargando…' : `${lista.length} ciclo${lista.length === 1 ? '' : 's'}`}
        </div>
        {/* El mismo filtro de objetivo que en Sesiones: velo con bolas. */}
        <FiltroObjetivos objetivos={objetivos} valor={filtroObj ? [filtroObj] : []}
          onChange={v => setFiltroObj(v[v.length - 1] || '')}/>
        <button className="btn btn-p btn-sm" onClick={() => setEditando(null)}>+ Nuevo ciclo</button>
      </div>

      {!cargando && lista.length === 0 && (
        <div className="muted">
          Todavía no hay ninguno. Un ciclo es el calendario de una etapa: sus fases y lo que
          dura cada una (un embarazo por trimestres, un postoperatorio, unas oposiciones).
        </div>
      )}

      {/* Agrupados por como avanzan, que es lo que de verdad los diferencia: un
          sistema por tiempo y uno por objetivos se preparan y se usan distinto.
          Agrupar y no filtrar: con una docena de sistemas, un filtro es un control
          que hay que operar para no ahorrar nada. */}
      {PROGRESIONES.map(pr => {
        const suyos = lista
          .filter(x => filtroObj === '' || objetivosDe(x).includes(filtroObj))
          .filter(x => x.progresion === pr.valor)
        if (suyos.length === 0) return null
        return (
        <div key={pr.valor} style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--gr)', letterSpacing: '.5px',
              textTransform: 'uppercase' }}>{pr.nombre}</span>
            <span style={{ fontSize: 11, color: 'var(--grl)' }}>{pr.ayuda}</span>
          </div>
      {/* COMO BANNERS: anchos, con el fondo de su color y sus etapas a la vista, cada una
          con su ancho según lo que dura. Se distinguen de un vistazo de las sesiones. */}
      <div style={{ display: 'grid', gap: 12 }}>
        {suyos.map(s => {
          const fases = s.fases || []
          const dur = (f: any) => (Number(f.dias) || 0) * (f.unidad === 'meses' ? 30 : f.unidad === 'semanas' ? 7 : 1)
          const total = fases.reduce((a, f) => a + dur(f), 0)
          const txtDur = (f: any) => f.dias ? `${f.dias} ${f.unidad === 'meses' ? 'mes' + (f.dias == 1 ? '' : 'es') : f.unidad === 'semanas' ? 'sem.' : 'días'}` : ''
          return (
            <div key={s.id} className="test-clic" onClick={() => setEditando(s)}
              style={{ borderRadius: 16, overflow: 'hidden', background: s.color, color: '#fff', opacity: s.activo ? 1 : .55,
                boxShadow: '0 6px 18px rgba(38,40,37,.12)', position: 'relative' }}>
              <div style={{ padding: '14px 18px 10px', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                {s.icono && <span style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(255,255,255,.22)', display: 'grid', placeItems: 'center', flexShrink: 0 }}><Ic name={s.icono} size={17}/></span>}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 600 }}>{s.nombre}</div>
                  {s.descripcion && <div style={{ fontSize: 12, opacity: .9, marginTop: 3, lineHeight: 1.4 }}>{s.descripcion.slice(0, 160)}{s.descripcion.length > 160 ? '…' : ''}</div>}
                </div>
                {!s.activo && <span className="pill pill-soft">Inactivo</span>}
                <button className="btn btn-s btn-sm" title="Borrar" style={{ background: 'rgba(255,255,255,.9)' }}
                  onClick={e => { e.stopPropagation(); eliminar(s) }}>✕</button>
              </div>
              {/* SUS ETAPAS: un tramo por fase, con su nombre y lo que dura. */}
              <div style={{ display: 'flex', gap: 3, padding: '0 18px 14px' }}>
                {fases.length === 0 && <span style={{ fontSize: 12, opacity: .85 }}>Sin fases todavía</span>}
                {fases.map((f, k) => (
                  <div key={f.id || k} title={f.descripcion || f.nombre}
                    style={{ flex: total ? Math.max(1, dur(f)) : 1, minWidth: 0, background: `rgba(255,255,255,${.16 + (k % 2) * .08})`, borderRadius: 8, padding: '6px 8px' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k + 1}. {f.nombre}</div>
                    <div style={{ fontSize: 10.5, opacity: .85 }}>{txtDur(f) || '—'}</div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
        </div>
        )
      })}

      {editando !== undefined && (
        <ModalSistema sistema={editando} objetivos={objetivos} sesiones={plantillas}
          ejercicios={ejercicios} etiquetas={etiquetas} tests={testsLib} onRecargarBiblio={recargarBiblio}
          onCerrar={() => setEditando(undefined)} onGuardado={cargar}/>
      )}
    </>
  )
}
