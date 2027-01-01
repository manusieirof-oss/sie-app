'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { type Cromo, nivelDe, siguienteDe, tiempo, mejoras } from './cromos'
import { FUERZAS, EJECUCIONES, fondoDe, elegirFondo } from './cromosFondo'
import Historia from './Historia'

/* LA PARTE DE ATRÁS DEL CROMO (Manu, 1 ene): sencillo y con datos que llamen la atención.
   · Arriba, el anillo de su color (veces que lo ha hecho) y lo que le falta para el siguiente.
   · La dificultad del ejercicio: esfuerzo y control, de 1 a 5.
   · Sus marcas según cómo se mide el ejercicio (kilos, repeticiones, tiempo o metros), con lo
     que ha ganado desde el primer día.
   · Su línea en el tiempo y cómo lo entrena: el reparto de fuerza en un anillo y las ejecuciones.
   Datos de la ficha del ejercicio: app_cromo_ficha (sql/app-107). */

const COL_NIVEL: Record<string, string> = { nuevo: '#B9B2A0', bronce: '#C07A3E', plata: '#9AA3AE', oro: '#E0A526', diamante: '#4FC3E0' }
const f2 = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }).replace('.', '')

/** Anillo con tramos (valores que suman lo que sea) y algo en el centro. */
function Anillo({ tramos, tam = 84, grosor = 10, fondo = '#EFE5C8', children }: { tramos: { v: number, c: string }[], tam?: number, grosor?: number, fondo?: string, children?: React.ReactNode }) {
  const r = (tam - grosor) / 2, L = 2 * Math.PI * r, tot = tramos.reduce((s, t) => s + t.v, 0) || 1
  let acc = 0
  return <div className="cd-anillo" style={{ width: tam, height: tam }}>
    <svg viewBox={`0 0 ${tam} ${tam}`} width={tam} height={tam}>
      <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={fondo} strokeWidth={grosor}/>
      {tramos.map((t, k) => { const l = (t.v / tot) * L, el = <circle key={k} className="tr" cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={t.c} strokeWidth={grosor}
        strokeDasharray={`${Math.max(0, l - (tramos.length > 1 ? 2 : 0))} ${L}`} strokeDashoffset={-acc} strokeLinecap={tramos.length > 1 ? 'butt' : 'round'}
        transform={`rotate(-90 ${tam / 2} ${tam / 2})`} style={{ animationDelay: `${k * .12}s` }}/>; acc += l; return el })}
    </svg>
    <div className="centro">{children}</div>
  </div>
}

/** Cinco pastillas: cuántas encendidas y de qué color (de verde a rojo). */
function Cinco({ n }: { n: number }) {
  const COL = ['#4CAF7A', '#9BC34A', '#E0B23A', '#E67E3A', '#D9483B']
  return <span className="cd-cinco">{[0, 1, 2, 3, 4].map(k => <i key={k} style={k < n ? { background: COL[Math.max(0, Math.min(4, n - 1))], animationDelay: `${k * .07}s` } : undefined} className={k < n ? 'on' : ''}/>)}</span>
}

export default function DorsoCromo({ c, detalle, fondoSel, setFondoSel }: { c: Cromo, detalle: boolean, fondoSel: string | null, setFondoSel: (f: string) => void }) {
  const [ficha, setFicha] = useState<any>(null)
  useEffect(() => { supabase.rpc('app_cromo_ficha', { eid: c.id }).then(({ data, error }) => setFicha(error ? null : data || null)) }, [c.id])
  const nivel = nivelDe(c.vistas), sig = siguienteDe(c.vistas), col = COL_NIVEL[nivel?.clase || 'nuevo'] || '#B9B2A0'
  const base = nivel?.desde || 0
  const pct = sig ? Math.round((100 * (c.vistas - base)) / Math.max(1, sig.desde - base)) : 100
  const bienPct = c.vistas ? Math.round((100 * c.veces) / c.vistas) : 0

  // SUS MARCAS, según cómo se mide el ejercicio (y lo ganado desde el primer día).
  const med: string = ficha?.medida || ''
  const i = c.inicio || { peso: null, reps: null, seg: null, metros: null }
  const marca = (titulo: string, v: number | null, ini: number | null, u: (x: number) => string) => v == null ? null
    : { titulo, valor: u(v), gana: ini != null && v > ini ? '+' + u(v - ini) : null }
  const porTiempo = /tiempo/.test(med) || (c.seg_max != null && c.reps_max == null && c.peso_max == null)
  const porDist = /dist|metro/.test(med) || (c.metros_max != null && c.peso_max == null)
  const marcas = [
    porDist ? marca('Distancia', c.metros_max, i.metros, x => `${x} m`) : null,
    porTiempo ? marca('Aguante', c.seg_max, i.seg, tiempo) : null,
    !porTiempo && !porDist ? marca('Carga máxima', c.peso_max, i.peso, x => `${String(x).replace('.', ',')} kg`) : null,
    !porTiempo && !porDist ? marca('Repeticiones', c.reps_max, i.reps, x => `${x}`) : null,
  ].filter(Boolean) as { titulo: string, valor: string, gana: string | null }[]

  const fz = FUERZAS.filter(f => c.fuerzas?.[f.id]).map(f => ({ ...f, n: c.fuerzas![f.id] }))
  const totF = fz.reduce((s, f) => s + f.n, 0)
  const top = [...fz].sort((a, b) => b.n - a.n)[0]
  const ejs = Object.entries(c.ejecuciones || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  const actual = fondoSel || fondoDe(c)

  // Número grande y unidad pequeña («22,5» «kg»), como en el modelo minimalista.
  const num = (v: string) => { const [n, ...u] = v.split(' '); return <>{n}{u.length > 0 && <small className="u"> {u.join(' ')}</small>}</> }
  const f3 = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')

  /* MODELO 4 · MINIMALISTA (Manu, 1 ene): nivel y veces en grande, una línea de brillo,
     tres números con su nombre debajo, clase / por tu cuenta, cómo lo entrenas en etiquetas y
     la última vez. El anillo pequeño dice cuánto falta para el siguiente color. */
  return <div className="cd cd4">
    <div className="cd4-top">
      <div className="txt">
        <div className="big"><b style={{ color: col }}>{c.veces === 0 ? 'Por conseguir' : nivel?.nombre}</b><span> · {c.vistas}</span></div>
        <small>{c.vistas} {c.vistas === 1 ? 'vez' : 'veces'} en total{c.veces === 0 ? ' · hazlo bien en clase' : sig ? ` / ${sig.desde - c.vistas} para ${sig.nombre.toLowerCase()}` : ' · nivel máximo'}</small>
      </div>
      <Anillo tramos={[{ v: pct, c: col }, { v: 100 - pct, c: 'transparent' }]} tam={54} grosor={6}><b style={{ fontSize: 13 }}>{pct}%</b></Anillo>
    </div>

    {c.brilla && <p className="cd4-brilla"><i/>Brilla · {mejoras(c).join(' · ') || 'has mejorado'}</p>}

    <div className="cd4-nums">
      {marcas.map(m => <div key={m.titulo}><b>{num(m.valor)}</b><small>{m.titulo}{m.gana ? '' : ' (tu mejor)'}</small>{m.gana && <em>▲ {m.gana}</em>}</div>)}
      <div><b>{bienPct}<small className="u">%</small></b><small>Bien hechas</small></div>
    </div>

    <div className="cd4-dos">
      <div><b>{c.veces}</b><small>en clase,<br/>bien hechas</small></div>
      <div><b>{c.por_su_cuenta || 0}</b><small>por tu<br/>cuenta</small></div>
    </div>

    {ficha?.esf > 0 && <div className="cd-dif cd4-sec">
      <div className="fila"><span>Esfuerzo</span><Cinco n={ficha.esf}/><b>{ficha.esf}/5</b></div>
      <div className="fila"><span>Control</span><Cinco n={ficha.ctrl || 1}/><b>{ficha.ctrl || 1}/5</b></div>
    </div>}

    {c.vistas > 0 && detalle && <div className="cd4-sec"><Historia id={c.id} compacta/></div>}

    {(fz.length > 0 || ejs.length > 0) && <div className="cd4-sec">
      <div className="cd4-chips">
        {fz.sort((a, b) => b.n - a.n).slice(0, 4).map(f => <button key={f.id} type="button" title={`Fondo del cromo: ${f.nombre}`}
          className={actual === f.id && fz.length > 1 ? 'on' : ''} onClick={() => { if (fz.length > 1) { elegirFondo(c.id, f.id); setFondoSel(f.id) } }}>
          <i style={{ background: f.color }}/>{f.nombre} <em>{Math.round((100 * f.n) / Math.max(1, totF))}%</em></button>)}
        {ejs.map(([k, n]) => <span key={k}>{EJECUCIONES[k] || k} <em>{n}</em></span>)}
      </div>
      {fz.length > 1 && <small className="pista">Toca un tipo de fuerza para ponerlo de fondo del cromo</small>}
    </div>}

    {c.ultima && <p className="cd4-ult">Última vez: {f3(c.ultima)}{c.primera ? ` · desde ${f2(c.primera)}` : ''}</p>}
  </div>
}
