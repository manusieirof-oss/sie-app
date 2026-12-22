'use client'
import { useState } from 'react'
import type { Estructura } from './Entrenando'

/* ESTRUCTURA DEL ENTRENAMIENTO (Manu, 22 dic): se abre y se elige uno a uno, circuito o
   superseries. Cada una explica cómo es y para qué se recomienda, y tiene sus opciones:
   circuito de 3, 4 o 5 ejercicios, descanso entre ejercicios o solo al acabar la vuelta, y
   contar por repeticiones o POR TIEMPO (trabajo y descanso: aeróbico o anaeróbico);
   superseries de 2 o 3 ejercicios sin descanso entre ellos y descanso al acabar. */
export type EstrCfg = { n: number, descEntre: number, descFin: number, tiempo: boolean, trabajo: number }
export const ESTR_DEFECTO: Record<Estructura, EstrCfg> = {
  uno: { n: 1, descEntre: 0, descFin: 60, tiempo: false, trabajo: 30 },
  circuito: { n: 4, descEntre: 0, descFin: 90, tiempo: false, trabajo: 30 },
  superseries: { n: 2, descEntre: 0, descFin: 90, tiempo: false, trabajo: 30 },
}
export const limpiaEstr = (e: Estructura, c: any): EstrCfg => ({ ...ESTR_DEFECTO[e], ...(c || {}) })
const INFO: Record<Estructura, { t: string, como: string, para: string }> = {
  uno: { t: 'Uno a uno', como: 'Haces todas las series de un ejercicio, descansas entre series y pasas al siguiente.',
    para: 'Lo mejor para fuerza máxima e hipertrofia: llegas descansado a cada serie y puedes mover más peso.' },
  circuito: { t: 'Circuito', como: 'Una serie de cada ejercicio seguido y, al acabar la vuelta, descanso. Repites las vueltas.',
    para: 'Para fuerza-resistencia, resistencia y quemar más en menos tiempo. Pulsaciones arriba todo el rato.' },
  superseries: { t: 'Superseries', como: 'Ejercicios de 2 en 2 (o de 3 en 3) seguidos, sin descanso entre ellos; descanso al acabar el grupo.',
    para: 'Para hipertrofia y ahorrar tiempo: junta músculos opuestos (empuje y tracción) o dos del mismo para más estímulo.' },
}
/** ¿Aeróbico o anaeróbico? Por cuánto trabaja seguido y cuánto descansa. */
export function tipoTiempo(c: EstrCfg) {
  if (c.trabajo >= 40 && c.descEntre <= 15) return 'Más aeróbico: trabajo largo y poco descanso (resistencia).'
  if (c.trabajo <= 30 && c.descEntre >= Math.round(c.trabajo / 2)) return 'Más anaeróbico (tipo HIIT): esfuerzos cortos e intensos con descanso.'
  return 'Mixto: entre aeróbico y anaeróbico.'
}
export const resumenEstr = (e: Estructura, c: EstrCfg) => e === 'uno' ? 'Uno a uno'
  : e === 'circuito' ? `Circuito de ${c.n}${c.tiempo ? ` · ${c.trabajo} s trabajo` : ''}` : `Superseries de ${c.n}`

const Op = ({ l, v, on }: { l: [number, string][], v: number, on: (n: number) => void }) =>
  <div className="capp-mini-op">{l.map(([n, t]) => <button key={n} type="button" className={v === n ? 'on' : ''} onClick={() => on(n)}>{t}</button>)}</div>

export function EstructuraSel({ e, cfg, onCambio }: { e: Estructura, cfg: EstrCfg, onCambio: (e: Estructura, c: EstrCfg) => void }) {
  const [abierto, setAbierto] = useState(false)
  const pon = (p: Partial<EstrCfg>) => onCambio(e, { ...cfg, ...p })
  return <div className={`capp-estrsel ${abierto ? 'abierto' : ''}`}>
    <button type="button" className="cab" onClick={() => setAbierto(a => !a)}><span><b>Estructura del entrenamiento</b><small>{resumenEstr(e, cfg)}</small></span><i>{abierto ? '▴' : '▾'}</i></button>
    {abierto && <div className="cuerpo">
      <p className="solo">Solo para la parte principal: el calentamiento y la vuelta a la calma van siempre uno a uno.</p>
      {(['uno', 'circuito', 'superseries'] as Estructura[]).map(k => <div key={k} className={`op ${e === k ? 'on' : ''}`}>
        <button type="button" className="tit" onClick={() => onCambio(k, limpiaEstr(k, k === e ? cfg : null))}><span className="rad"/>{INFO[k].t}</button>
        {e === k && <div className="det">
          <p><b>Cómo es:</b> {INFO[k].como}</p><p><b>Para qué:</b> {INFO[k].para}</p>
          {k === 'circuito' && <>
            <small>¿Cuántos ejercicios por circuito?</small><Op l={[[3, '3'], [4, '4'], [5, '5']]} v={cfg.n} on={n => pon({ n })}/>
            <small>¿Cómo cuentas?</small>
            <div className="capp-mini-op"><button type="button" className={!cfg.tiempo ? 'on' : ''} onClick={() => pon({ tiempo: false })}>Repeticiones</button><button type="button" className={cfg.tiempo ? 'on' : ''} onClick={() => pon({ tiempo: true })}>Por tiempo</button></div>
            {cfg.tiempo && <><small>Trabajo seguido</small><Op l={[[20, '20 s'], [30, '30 s'], [40, '40 s'], [45, '45 s'], [60, '1 min']]} v={cfg.trabajo} on={n => pon({ trabajo: n })}/></>}
            <small>Descanso entre ejercicios</small><Op l={[[0, 'Sin'], [10, '10 s'], [15, '15 s'], [20, '20 s'], [30, '30 s']]} v={cfg.descEntre} on={n => pon({ descEntre: n })}/>
            <small>Descanso al acabar la vuelta</small><Op l={[[60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min']]} v={cfg.descFin} on={n => pon({ descFin: n })}/>
            {cfg.tiempo && <p className="tipo">{tipoTiempo(cfg)}</p>}
          </>}
          {k === 'superseries' && <>
            <small>¿De cuántos ejercicios?</small><Op l={[[2, '2'], [3, '3']]} v={cfg.n} on={n => pon({ n })}/>
            <small>Descanso al acabar cada grupo (entre ellos, ninguno)</small><Op l={[[60, '1 min'], [90, '1:30'], [120, '2 min']]} v={cfg.descFin} on={n => pon({ descFin: n })}/>
          </>}
        </div>}
      </div>)}
    </div>}
  </div>
}
