'use client'
import { Fragment, useState } from 'react'
import { Ic } from '@/lib/icons'
import { iconTipoClase } from '@/lib/tipos'
import { horasDeAgenda } from '@/lib/generarHoras'
import { CLAVE_HORARIO_GRUPO, leerHorarioGrupo, type HuecoGrupo } from '@/lib/clasesGrupo'

// HORARIO DE CLASES EN GRUPO (Manu, 29 dic): como el calendario de festivos. Se elige la
// clase arriba y se tocan los huecos de la semana; tocar otra vez lo quita. Con varias
// salas, cada hueco tiene una casilla por sala. Ver lib/clasesGrupo.
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

export default function HorarioGrupo({ ajustes, set, tiposClase }: any) {
  const lista = leerHorarioGrupo(ajustes)
  const guardar = (l: HuecoGrupo[]) => set(CLAVE_HORARIO_GRUPO, JSON.stringify(l))
  const grupales = (tiposClase || []).filter((t: any) => t.grupo)
  const [tipo, setTipo] = useState<string>('')
  const elegido = grupales.find((t: any) => t.valor === tipo) ? tipo : grupales[0]?.valor || ''
  let salas: string[] = ['A', 'B']
  try { const s = ajustes.clinica_salas ? JSON.parse(ajustes.clinica_salas) : null; if (Array.isArray(s) && s.length) salas = s } catch {}
  const horas = horasDeAgenda(ajustes)
  const de = (v: string) => (tiposClase || []).find((t: any) => t.valor === v)

  function tocar(dia: number, hora: string, sala: string) {
    if (!elegido) return
    const i = lista.findIndex(x => x.dia === dia && x.hora === hora && x.sala === sala)
    if (i >= 0 && lista[i].tipo === elegido) guardar(lista.filter((_, j) => j !== i))
    else guardar([...lista.filter((_, j) => j !== i), { dia, hora, sala, tipo: elegido }])
  }

  return (
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="calendario"/> Horario de clases en grupo</span></div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Qué clase hay cada semana en cada hueco. En la <b>agenda</b> sale en ese hueco con su color, y una cita nueva ahí coge ese tipo
        (se puede cambiar). Elige la clase y toca los huecos; si vuelves a tocar uno, se quita. Se guarda con «Guardar cambios».
      </div>
      {!grupales.length
        ? <div style={{ fontSize: 13, color: 'var(--grl)', padding: '8px 0' }}>Primero marca arriba qué tipos de clase son «En grupo».</div>
        : <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '10px 12px', background: 'var(--bl)', border: '1px solid var(--bd)', borderRadius: 12, marginBottom: 12, position: 'sticky', top: 0, zIndex: 2 }}>
            <span style={{ fontSize: 12, color: 'var(--gr)' }}>Poner:</span>
            {grupales.map((t: any) => (
              <button key={t.valor} type="button" className={`chip-sel ${elegido === t.valor ? 'on' : ''}`} onClick={() => setTipo(t.valor)}
                style={elegido === t.valor ? { background: t.color || '#5A969E', borderColor: t.color || '#5A969E', color: '#fff' } : undefined}>
                <span style={{ display: 'inline-flex', marginRight: 4, verticalAlign: '-3px' }}><Ic name={iconTipoClase(t.valor, t.icono)} size={13}/></span>{t.nombre}</button>
            ))}
            <span style={{ flex: 1 }}/>
            <span style={{ fontSize: 12, color: 'var(--gr)' }}>{lista.length} {lista.length === 1 ? 'hueco' : 'huecos'} con clase</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ display: 'grid', gridTemplateColumns: `52px repeat(${DIAS.length},minmax(${salas.length > 1 ? 120 : 84}px,1fr))`, gap: 3, minWidth: 560 }}>
              <span/>
              {DIAS.map(d => <div key={d} style={{ fontSize: 12, fontWeight: 600, textAlign: 'center', padding: '4px 0' }}>{d}</div>)}
              {horas.map(h => (<Fragment key={h}>
                <div style={{ fontSize: 12, color: 'var(--gr)', alignSelf: 'center' }}>{h}</div>
                {DIAS.map((_, di) => (
                  <div key={h + di} style={{ display: 'flex', gap: 3 }}>
                    {salas.map(s => {
                      const x = lista.find(y => y.dia === di + 1 && y.hora === h && y.sala === s), t = x ? de(x.tipo) : null
                      return (
                        <button key={s} type="button" onClick={() => tocar(di + 1, h, s)} title={`${DIAS[di]} ${h} · sala ${s}${t ? ' · ' + t.nombre : ''}`}
                          style={{ flex: 1, minWidth: 0, height: 30, borderRadius: 7, border: t ? 'none' : '1px dashed var(--bd)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 11, padding: '0 4px',
                            background: t ? (t.color || '#5A969E') : '#fff', color: t ? '#fff' : 'var(--grl)', fontWeight: t ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {t ? t.nombre : salas.length > 1 ? s : '·'}
                        </button>)
                    })}
                  </div>))}
              </Fragment>))}
            </div>
          </div>
        </>}
    </div>
  )
}
