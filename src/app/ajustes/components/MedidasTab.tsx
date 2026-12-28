'use client'
import { Fragment, useState } from 'react'
import { CabezaGrupo, Tabla, NombreDesc, SiNo } from './Piezas'
import { Ic } from '@/lib/icons'
import { ESCALAS_BANDA, ESFUERZOS, COLOR_BANDA, leerAjustesMedida } from '@/lib/medida'

// ---------------------------------------------------------------------------
// LA SALA: cómo se apunta en el taller lo que no son kilos (ver lib/medida).
//   - Bandas: la escala del centro, de la más suave a la más dura. El orden importa:
//     es lo que dice si alguien ha progresado de banda.
//   - Esfuerzo: RPE, RIR y dolor. Apagado no sale nada en la sala; encendido sale una
//     casilla más por serie, siempre opcional.
// Se guardan con el botón general de Ajustes, como el resto.
// ---------------------------------------------------------------------------

export default function MedidasTab({ ajustes, set }: { ajustes: Record<string, string>, set: (k: string, v: string) => void }) {
  const { bandas, esfuerzo } = leerAjustesMedida(ajustes)
  const [nueva, setNueva] = useState('')
  const ponerBandas = (l: string[]) => set('medida_bandas', JSON.stringify(l))
  const mover = (i: number, d: number) => {
    const l = [...bandas]; const j = i + d
    if (j < 0 || j >= l.length) return
    ;[l[i], l[j]] = [l[j], l[i]]; ponerBandas(l)
  }
  const escalaActual = Object.keys(ESCALAS_BANDA).find(k => JSON.stringify(ESCALAS_BANDA[k]) === JSON.stringify(bandas))
  const togEsf = (id: string) => set('medida_esfuerzo', JSON.stringify(esfuerzo.includes(id) ? esfuerzo.filter(x => x !== id) : [...esfuerzo, id]))


  const COLS = '6px minmax(200px,260px) 150px 30px'
  return (
    // MISMA VISTA QUE LAS DEMÁS PESTAÑAS (Manu, 28 dic): bloques con raya, nombre y explicación.
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="taller"/> Sala</span></div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Cómo se apunta en el taller lo que no son kilos: las gomas que tenéis y el esfuerzo que se pregunta en cada serie.
      </div>

      <div style={{ marginBottom: 16 }}>
        <CabezaGrupo t="Gomas" ayuda="De la más suave a la más dura: el orden dice si alguien ha progresado de goma. Salen en los ejercicios que se miden con goma."/>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 8px' }}>
          <span style={{ fontSize: 11.5, color: 'var(--gr)' }}>Escala:</span>
          {([['gomas', 'Por niveles (Goma 1…)'], ['theraband', 'Thera-Band'], ['resistencia', 'Por resistencia'], ['kg', 'Por kg']] as const).map(([k, t]) => (
            <button key={k} type="button" className={`chip-sel ${escalaActual === k ? 'on' : ''}`} onClick={() => ponerBandas(ESCALAS_BANDA[k])}>{t}</button>
          ))}
          {!escalaActual && <span className="chip-sel on" style={{ cursor: 'default' }}>Propia</span>}
        </div>
        <Tabla cols={COLS} cabeceras={['Goma', 'Orden', '']} ancho={480}>
          {bandas.map((b, i) => (<Fragment key={b + i}>
            <span style={{ alignSelf: 'stretch', background: COLOR_BANDA[b] || 'var(--bm)', borderRadius: 3 }}/>
            <NombreDesc nombre={b} desc={i === 0 ? 'La más suave' : i === bandas.length - 1 ? 'La más dura' : `Nivel ${i + 1}`}/>
            <span style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn-t btn-sm" style={{ padding: '2px 9px' }} disabled={i === 0} onClick={() => mover(i, -1)} title="Más suave">↑</button>
              <button className="btn btn-t btn-sm" style={{ padding: '2px 9px' }} disabled={i === bandas.length - 1} onClick={() => mover(i, 1)} title="Más dura">↓</button>
            </span>
            <button className="btn btn-t btn-sm" style={{ padding: '4px 7px' }} disabled={bandas.length <= 1}
              onClick={() => ponerBandas(bandas.filter((_, j) => j !== i))} title="Quitar"><Ic name="cerrar" size={11}/></button>
          </Fragment>))}
        </Tabla>
        <div style={{ display: 'flex', gap: 6, marginTop: 8, maxWidth: 420 }}>
          <input className="input" value={nueva} placeholder="Añadir una goma…" onChange={e => setNueva(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && nueva.trim()) { ponerBandas([...bandas, nueva.trim()]); setNueva('') } }}/>
          <button className="btn btn-t btn-sm" disabled={!nueva.trim()} onClick={() => { ponerBandas([...bandas, nueva.trim()]); setNueva('') }}>+ Añadir</button>
        </div>
      </div>

      <div style={{ marginBottom: 6 }}>
        <CabezaGrupo t="Esfuerzo en la sala" ayuda="Lo que actives sale como una casilla más en cada serie del taller. Nunca es obligatorio."/>
        <Tabla cols={COLS} cabeceras={['Qué se pregunta', 'En el taller', '']} ancho={480}>
          {ESFUERZOS.map(x => (<Fragment key={x.id}>
            <span style={{ alignSelf: 'stretch', background: '#8B9DA5', borderRadius: 3 }}/>
            <NombreDesc nombre={x.nombre} desc={x.ayuda}/>
            <SiNo v={esfuerzo.includes(x.id)} on={v => { if (v !== esfuerzo.includes(x.id)) togEsf(x.id) }}/>
            <span/>
          </Fragment>))}
        </Tabla>
      </div>
    </div>
  )
}
