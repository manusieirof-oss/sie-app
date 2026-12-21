'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import { TRAMOS, PREMIOS, premio, dondeEstoy, enClases, decorQuitado, guardarDecorQuitado, CIELOS, type DatosCircuito } from '../circuito'
import Entrenar from './Entrenar'
import IconoPremio from '../IconoPremio'
import Ico from '../Ico'

// TU CIRCUITO: el camino de casillas del tramo en el que está, sus puntos, cómo se suman y
// la ropa que gana para su célula. Un regalo nuevo sale con su aviso la primera vez.

const leer = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
const guardar = (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

// Dónde va cada casilla en el dibujo (de abajo arriba), en un lienzo de 304 × 450.
const SITIOS: [number, number][] = [[40, 410], [120, 368], [220, 340], [252, 288], [160, 258], [70, 225], [44, 175], [120, 146], [220, 122], [262, 76], [150, 44], [60, 40]]
const SALIDA: [number, number] = [26, 440]

export default function Circuito() {
  const [d, setD] = useState<DatosCircuito | null | 'no'>(() => guardado('app_circuito') ?? null)
  const [nuevo, setNuevo] = useState<string[]>([])
  const [quitado, setQuitado] = useState<string[]>([])
  useEffect(() => setQuitado(decorQuitado()), [])
  const [entrenando, setEntrenando] = useState(false)
  const cargar = () => {
    rpc('app_circuito').then(({ data }) => {
      if (!data) { setD('no'); return }
      const c = data as DatosCircuito
      setD(c)
      const vistos: string[] = leer('capp_premios_vistos') || []
      const ganados = dondeEstoy(c.puntos).ganados
      setNuevo(ganados.filter(p => !vistos.includes(p)))
      guardar('capp_premios_vistos', ganados)
    })
  }
  useEffect(cargar, [])

  if (d === null) return <div className="capp-cargando" aria-busy="true"/>
  if (d === 'no') return <div className="capp-centro"><h1>El circuito aún no está abierto</h1><p><Link href="/app">Volver</Link></p></div>

  const w = dondeEstoy(d.puntos)
  const sp = w.sigPremio, prev = TRAMOS.flatMap(t => t.casillas).filter(c => c.premio && c.pts <= d.puntos).pop()?.pts || 0
  const pct = sp ? Math.round(100 * (d.puntos - prev) / (sp.pts - prev)) : 100
  const yo = w.ci < 0 ? SALIDA : SITIOS[w.ci]
  const camino = [SALIDA, ...SITIOS].map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ')

  return (
    <>
      <main className="capp-col capp-con-nav">
        <header className="capp-hola"><small>Tu circuito · tramo {w.ti + 1}</small><h1>{w.tramo.nombre}</h1></header>

        <div className="capp-circ-pts">
          <div><b>{d.puntos}</b><small>puntos</small></div>
          <div className="barra"><i><span style={{ width: pct + '%' }}/></i>
            <em>{sp ? <>Faltan {sp.pts - d.puntos} para {premio(sp.premio)?.emoji} {premio(sp.premio)?.nombre.toLowerCase()}</> : '¡Tienes todos los regalos!'}</em></div>
        </div>

        <svg className="capp-circ-mapa" viewBox="0 0 304 460" role="img" aria-label="El camino del tramo" style={{ background: CIELOS[Math.min(w.ti, CIELOS.length - 1)] }}>
          <path d={camino} fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 16"/>
          <text x={SALIDA[0]} y={SALIDA[1] + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#5E6B69">{w.ti ? '' : 'Salida'}</text>
          {w.tramo.casillas.map((c, i) => {
            const [x, y] = SITIOS[i], hecha = d.puntos >= c.pts, meta = i === w.tramo.casillas.length - 1
            const pr = premio(c.premio), grande = !!pr || meta
            return <g key={i}>
              <circle cx={x} cy={y} r={grande ? 25 : 19} fill={pr || meta ? (hecha ? '#F2C14E' : '#FFF3D1') : hecha ? '#5A969E' : '#fff'}
                stroke={pr || meta ? '#F2C14E' : hecha ? '#5A969E' : '#A8CDD1'} strokeWidth="3"/>
              {pr?.img ? <image href={pr.img} x={x - 15} y={y - 15} width="30" height="30"/>
                : <text x={x} y={y + (grande ? 8 : 4)} textAnchor="middle" fontSize={grande ? 22 : 12} fontWeight="800" fill={hecha ? '#fff' : '#5E6B69'}>
                {pr ? pr.emoji : meta ? '🏁' : i + 1}</text>}
            </g>
          })}
          <g transform={`translate(${yo[0]} ${yo[1] - 34})`} className="capp-circ-yo">
            {/* Su célula (en vez de la carita) */}
            <image href="/app-avatar/celula-mini.png" x="-30" y="-36" width="60" height="57"/>
            <text y="34" textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff" stroke="#1F4A50" strokeWidth="3" paintOrder="stroke">Tú</text>
          </g>
        </svg>

        {/* ENERGÍA: lo ganado en clase se gasta entrenando para avanzar (sql/app-16). */}
        {d.energia != null && <button type="button" className="capp-circ-energia" disabled={!d.energia} onClick={() => setEntrenando(true)}>
          <b><Ico n="i_rayo"/> {d.energia}</b><span>{d.energia ? 'Usar la energía del entreno' : 'Ven a clase para ganar energía'}</span></button>}

        {d.racha > 0 && <div className="capp-circ-racha"><Ico n="i_racha"/> Llevas <b>{d.racha} {d.racha === 1 ? 'semana' : 'semanas'}</b> seguidas
          <small>{d.vino_semana ? 'Esta semana ya cuenta. ' : 'Si vienes esta semana: +20. '}Si un día fallas, no pierdes puntos: solo empieza otra racha.</small></div>}

        {sp && <div className="capp-circ-prox"><span><IconoPremio id={sp.premio} alto="36px"/></span><div><b>Siguiente regalo: {premio(sp.premio)?.nombre.toLowerCase()}</b>
          <small>Faltan {sp.pts - d.puntos} puntos (unas {enClases(sp.pts - d.puntos)} clases)</small></div></div>}

        <section className="capp-sec">
          <h3>Cómo avanzas</h3>
          <ul className="capp-circ-como">
            <li><Ico n="pesas"/> Venir a clase<b>+10</b></li>
            <li><Ico n="i_mensaje"/> Decir cuánto te costó<b>+3</b></li>
            <li><Ico n="i_racha"/> Cada semana que vienes<b>+20</b></li>
            <li><Ico n="i_racha"/><Ico n="i_racha"/> 4 semanas seguidas<b>+60</b></li>
            <li><Ico n="i_rayo"/> Lo ganado es energía: úsala aquí entrenando con tu célula<b><Ico n="i_rayo"/></b></li>
            <li><Ico n="i_racha"/> Extra por tu ritmo (1 vez al día)<b>hasta +5</b></li>
          </ul>
        </section>

        <section className="capp-sec">
          <h3>Ropa para tu célula</h3>
          <div className="capp-circ-ropa">
            {PREMIOS.filter(p => p.tipo === 'ropa').map(p => { const ok = w.ganados.includes(p.id); return <Link key={p.id} href="/app/celula" className={ok ? '' : 'lock'}><i>{p.emoji}</i>{p.nombre}{ok ? ' ✓' : ''}</Link> })}
          </div>
        </section>

        <section className="capp-sec">
          <h3>Bailes para tu célula</h3>
          <div className="capp-circ-ropa">
            {PREMIOS.filter(p => p.tipo === 'mov').map(p => { const ok = w.ganados.includes(p.id); return <Link key={p.id} href="/app/celula" className={ok ? '' : 'lock'}><i>{p.emoji}</i>{p.nombre}{ok ? ' ✓' : ''}</Link> })}
          </div>
        </section>

        <section className="capp-sec">
          <h3>Para tu álbum</h3>
          <div className="capp-circ-ropa">
            {PREMIOS.filter(p => p.tipo === 'album').map(p => { const ok = w.ganados.includes(p.id); return <Link key={p.id} href="/app/album" className={ok ? '' : 'lock'}><i>{p.emoji}</i>{p.nombre}{ok ? ' ✓' : ''}</Link> })}
          </div>
        </section>

        <section className="capp-sec">
          <h3>Decora tu escenario</h3>
          <p style={{ margin: '-4px 0 10px', fontSize: 13.5, color: 'var(--gris)' }}>Lo que ganas sale en el inicio, alrededor de tu célula. Toca lo ganado para quitarlo o ponerlo.</p>
          <div className="capp-circ-ropa">
            {PREMIOS.filter(p => p.tipo === 'decor').map(p => {
              const ok = w.ganados.includes(p.id), fuera = quitado.includes(p.id)
              return <button key={p.id} type="button" className={!ok ? 'lock' : fuera ? 'fuera' : ''} disabled={!ok}
                onClick={() => { const v = fuera ? quitado.filter(x => x !== p.id) : [...quitado, p.id]; setQuitado(v); guardarDecorQuitado(v) }}>
                <i><IconoPremio id={p.id} alto="28px"/></i>{p.nombre}{ok ? (fuera ? ' · quitado' : ' ✓') : ''}</button>
            })}
          </div>
        </section>
      </main>

      {nuevo.length > 0 && <div className="capp-circ-velo" onClick={() => setNuevo([])}>
        <div className="capp-circ-regalo" onClick={e => e.stopPropagation()}>
          <span><IconoPremio id={nuevo[0]} alto="64px"/></span>
          <h2>¡Regalo nuevo!</h2>
          <p>Has ganado {premio(nuevo[0])?.nombre.toLowerCase()} para tu {premio(nuevo[0])?.tipo === 'decor' ? 'escenario' : premio(nuevo[0])?.tipo === 'album' ? 'álbum' : 'célula'}.</p>
          <Link className="capp-boton" href={premio(nuevo[0])?.tipo === 'decor' ? '/app' : premio(nuevo[0])?.tipo === 'album' ? '/app/album' : '/app/celula'}>{premio(nuevo[0])?.tipo === 'decor' || premio(nuevo[0])?.tipo === 'mov' ? 'Verlo' : 'Ponérsela'}</Link>
          <button type="button" onClick={() => setNuevo(nuevo.slice(1))}>Luego</button>
        </div>
      </div>}
      {entrenando && d.energia ? <div className="capp-j-velo">
        <div className="capp-j-hoja"><Entrenar energia={d.energia} extraHoy={!!d.extra_hoy} tema={w.ti} onFin={() => { setEntrenando(false); cargar() }}/></div>
      </div> : null}
      <Navegacion/>
    </>
  )
}
