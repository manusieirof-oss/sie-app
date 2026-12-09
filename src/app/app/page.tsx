'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { rpc, guardado } from './rapido'
import Navegacion from './Navegacion'
import { tiene } from './activas'
import Avisos from './Avisos'
import Avatar from './Avatar'
import Ico from './Ico'
import EsfuerzoApp from './EsfuerzoApp'
import { NoPuedoIr } from './AvisarApp'
import { dondeEstoy, premio, PREMIOS, decorQuitado } from './circuito'

// INICIO DE LA APP DE CLIENTES, COMO UN JUEGO: arriba sus marcadores (puntos del circuito,
// racha, clases hechas), su célula en el centro en un escenario que cambia con el tramo
// del circuito, burbujas cuando hay algo que hacer, el botón grande de su próxima clase y
// la barra de abajo. Todo llega por funciones app_… : el cliente no lee tablas.

const leer = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
const cuando = (f: string) => {
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const d = Math.round((+new Date(f + 'T12:00:00') - +hoy) / 864e5)
  return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }).replace(/^./, c => c.toUpperCase())
}
// El paisaje de cada tramo del circuito (sin circuito: el parque).
const PAISAJES = [
  { cielo: '#5FB6E0, #9AD7EE 45%, #D8F1E4', suelo: '#9BD39B, #6FB872', deco: ['🌳', '🌼', '☁️'] },
  { cielo: '#5AAED6, #96D2E6 45%, #CFEBD8', suelo: '#7DBE7A, #4E9A56', deco: ['🌲', '🍄', '🌲'] },
  { cielo: '#7FB9E6, #B5D8F2 45%, #E6F0F5', suelo: '#C4CFD4, #98A9B1', deco: ['🏔️', '🌨️', '⛰️'] },
  { cielo: '#4FC3EA, #9BE0F2 45%, #E8F7F7', suelo: '#F2DFA6, #E2C47E', deco: ['🌴', '🐚', '☀️'] },
  { cielo: '#8EAEE3, #BACDEF 45%, #E9EEF7', suelo: '#BFC3CC, #9DA2AE', deco: ['🏙️', '🚲', '🏢'] },
  { cielo: '#F08F6A, #F6B992 45%, #FBE3CC', suelo: '#9C7B68, #7A5C4C', deco: ['🌋', '🔥', '🪨'] },
]

export default function InicioApp() {
  const [estado, setEstado] = useState<'cargando' | 'fuera' | 'equipo' | 'dentro'>(() => guardado('app_yo') && guardado('app_mis_citas') ? 'dentro' : 'cargando')
  const [yo, setYo] = useState<any>(() => guardado('app_yo') ?? null)
  const [citas, setCitas] = useState<any>(() => guardado('app_mis_citas') ?? null)
  const [circ, setCirc] = useState<any>(() => guardado('app_circuito') ?? null)
  const [ava, setAva] = useState<any>(() => guardado('app_avatar') ?? null)
  const [esf, setEsf] = useState(false)
  const [sobre, setSobre] = useState(() => guardado('app_album')?.sobre === true)
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  const [citaAviso, setCitaAviso] = useState<any>(null)
  const [hoja, setHoja] = useState<null | 'avisos' | 'menu' | 'esfuerzo' | 'nopuedo' | 'duele'>(null)

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) { setEstado('fuera'); return }
      const { data: y } = await rpc('app_yo')
      if (!y) { setEstado('equipo'); return }
      setYo(y)
      const { data: c } = await rpc('app_mis_citas')
      setCitas(c || { proximas: [], ultimas: [], hechas: 0 })
      setEstado('dentro')
      // Lo demás llega después, sin hacer esperar.
      if (tiene(y.activas, 'circuito')) rpc('app_circuito').then(({ data: k }) => setCirc(k || null))
      if (tiene(y.activas, 'avatar')) rpc('app_avatar').then(({ data: a }) => setAva(a || null))
      if (tiene(y.activas, 'esfuerzo')) supabase.rpc('app_mi_esfuerzo').then(({ data: e }) => setEsf(!!e && (e as any).esfuerzo == null))
      rpc('app_opciones').then(({ data: o }) => setOpc(o || null))
      if (tiene(y.activas, 'album')) rpc('app_album').then(({ data: al }) => setSobre((al as any)?.sobre === true))
    })
  }, [])

  if (estado === 'cargando') return <div className="capp-cargando juego" aria-busy="true"/>
  if (estado === 'fuera') return <Fuera/>
  if (estado === 'equipo') return (
    <div className="capp-centro">
      <h1>Esta es la app de los clientes</h1>
      <p>Has entrado con un usuario del equipo. Tu sitio es SIE.</p>
      <p><a href="/" style={{ color: 'var(--tinta)', fontWeight: 700 }}>Ir a SIE</a></p>
    </div>
  )

  // Las clases de las que ya avisó que no viene no salen (SIE las pasa a canceladas).
  const prox = citas.proximas.find((c: any) => !(opc?.avisadas || []).includes(c.id))
  const w = circ ? dondeEstoy(circ.puntos) : null
  const sp = w?.sigPremio
  const pctPremio = sp && circ ? Math.min(100, Math.round(100 * circ.puntos / sp.pts)) : 100
  const quitado = typeof window === 'undefined' ? [] : decorQuitado()
  const decor = w ? PREMIOS.filter(p => p.tipo === 'decor' && w.ganados.includes(p.id) && !quitado.includes(p.id)) : []
  const pinta = (fondo: boolean) => decor.filter(p => !!p.sitio?.fondo === fondo).map(p => {
    const { alto, fondo, ...pos } = p.sitio!; void fondo
    return p.img ? <img key={p.id} src={p.img} alt="" className="decor" style={{ ...pos, height: alto }}/>
      : <span key={p.id} className="decor" style={{ ...pos, fontSize: alto.replace('%', 'cqh') }} aria-hidden>{p.emoji}</span>
  })
  const pais = PAISAJES[Math.min(w?.ti ?? 0, PAISAJES.length - 1)]
  const novedades = ava ? (ava.medallas || []).filter((m: string) => !(leer('capp_med_vistas') || []).includes(m)).length
    + (ava.objetivos || []).filter((o: any) => o.hecho && !(leer('capp_obj_vistos') || []).includes(o.nombre)).length : 0
  const irSesion = tiene(yo.activas, 'sesion') && prox
  const cerrarHoja = () => { if (hoja === 'esfuerzo') setEsf(false); setHoja(null) }

  return (
    <>
      <main className="capp-juego" style={{ background: `linear-gradient(180deg, ${pais.cielo} 62%, transparent 62%), linear-gradient(180deg, ${pais.suelo})` }}>
        {/* MARCADORES */}
        <div className="capp-j-top">
          {circ && <Link href="/app/circuito" className="chip">⭐ {circ.puntos}</Link>}
          {circ && <Link href="/app/circuito" className="nivel"><span className="b"><span style={{ width: pctPremio + '%' }}/></span>
            <em>{sp ? `${circ.puntos} / ${sp.pts} · ${premio(sp.premio)?.emoji}` : '¡Todo ganado!'}</em></Link>}
          {circ && circ.energia > 0 && <Link href="/app/circuito" className="chip" style={{ background: '#F2B33D', color: '#5A3A06' }}>⚡ {circ.energia}</Link>}
          {circ && circ.racha > 0 && <span className="chip">🔥 {circ.racha}</span>}
          <span className="chip" style={!circ ? { marginLeft: 0 } : undefined}>🏋️ {citas.hechas}</span>
        </div>
        <div className="capp-j-yo">
          <div><h1>{yo.nombre}</h1><small>{yo.centro || 'Tu centro'}{w ? ` · ${w.tramo.nombre}` : ''}</small></div>
          <div className="btns">
            {tiene(yo.activas, 'avisos') && <button type="button" onClick={() => setHoja('avisos')} aria-label="Avisos"><Ico n="avisos"/></button>}
            <button type="button" onClick={() => setHoja('menu')} aria-label="Menú"><Ico n="menu"/></button>
          </div>
        </div>

        {/* LA CÉLULA EN SU ESCENARIO */}
        <div className="capp-j-escena">
          <span className="deco d1" aria-hidden>{pais.deco[0]}</span><span className="deco d2" aria-hidden>{pais.deco[1]}</span><span className="deco d3" aria-hidden>{pais.deco[2]}</span>
          {pinta(true)}
          <div className="suelo" aria-hidden/>
          {tiene(yo.activas, 'avatar') ? <Avatar escena/> : null}
          {pinta(false)}
          <div className="burbujas izq">
            {tiene(yo.activas, 'casa') && <Link href="/app/casa"><b><Ico n="encasa"/></b><small>En casa</small></Link>}
            {!opc?.solo_app && <Link href="/app/plus"><b><Ico n="distancia"/></b><small>Entreno a<br/>distancia</small></Link>}
          </div>
          <div className="burbujas">
            {esf && <button type="button" onClick={() => setHoja('esfuerzo')}><b><Ico n="costo"/><sup>!</sup></b><small>¿Cuánto<br/>te costó?</small></button>}
            {opc?.molestia && <Link href="/app/estado"><b><Ico n="quetal"/></b><small>¿Qué tal<br/>estás?</small></Link>}
            {novedades > 0 && <Link href="/app/celula"><b><Ico n="novedades"/><sup>{novedades}</sup></b><small>Novedades</small></Link>}
          </div>
          {ava && <Link href="/app/celula" className="cartel">🏃 Asistencia del mes: {ava.pct}%<span className="b"><span style={{ width: ava.pct + '%' }}/></span></Link>}
        </div>

        {/* ACCIÓN */}
        <div className="capp-j-accion">
          {tiene(yo.activas, 'album') ? <Link href="/app/album" className="peq"><Ico n="sobre"/><small>Álbum</small>{sobre && <sup>1</sup>}</Link> : <span/>}
          {opc?.solo_app
            ? <Link href="/app/camino" className="gran"><b>▶ Tu sesión de hoy</b><span>Tu camino · unos minutos</span></Link>
            : prox
            ? <Link href="/app/cita" className="gran"><b>{cuando(prox.fecha)} {prox.hora}</b>
                <span>{prox.sesion || 'Entrenamiento'}{prox.sala ? ` · sala ${prox.sala}` : ''}{' · ver tu entrada'}</span></Link>
            : <div className="gran"><b>Sin citas</b><span>Pídela en el centro</span></div>}
          {circ ? <Link href="/app/circuito" className="peq"><Ico n="circuito"/><small>Circuito</small></Link> : <span/>}
        </div>
      </main>
      <Navegacion/>

      {hoja && <div className="capp-j-velo" onClick={cerrarHoja}>
        <div className="capp-j-hoja" onClick={e => e.stopPropagation()}>
          {hoja === 'avisos' && <Avisos/>}
          {hoja === 'esfuerzo' && <EsfuerzoApp/>}
          {hoja === 'nopuedo' && citaAviso && <NoPuedoIr cita={citaAviso} horas={opc?.horas || 0} onCerrar={() => setHoja(null)} onHecho={() => setOpc((o: any) => ({ ...o, avisadas: [...(o?.avisadas || []), citaAviso.id] }))}/>}
          {hoja === 'menu' && <section className="capp-sec" style={{ marginTop: 0 }}>
            {opc?.molestia && <Link href="/app/estado" className="capp-boton" style={{ display: 'block', textDecoration: 'none', marginBottom: 10 }}>💬 ¿Qué tal estás?</Link>}
            <h3>Tu cuenta</h3>
            <button type="button" className="capp-boton" onClick={async () => { await supabase.auth.signOut(); window.location.href = '/app' }}>Cerrar sesión</button>
          </section>}
          {hoja !== 'nopuedo' && <button type="button" className="cerrar" onClick={cerrarHoja}>Cerrar</button>}
        </div>
      </div>}
    </>
  )
}

/* SIN SESIÓN: ENTRAR CON EL CÓDIGO. En iPhone la app instalada no comparte la sesión con
   Safari y el enlace solo vale una vez: con el código de 6 cifras (7 días) se entra desde
   el icono o desde otro móvil. Sigue valiendo pegar el enlace. */
function Fuera() {
  const [codigo, setCodigo] = useState('')
  const [texto, setTexto] = useState('')
  const [conEnlace, setConEnlace] = useState(false)
  const [error, setError] = useState('')
  const [entrando, setEntrando] = useState(false)
  async function conToken(t: string) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: t, type: 'magiclink' })
    if (error) { setError('No se ha podido entrar. Pide un código nuevo en el centro.'); return }
    window.location.reload()
  }
  async function entrarCodigo() {
    setError(''); setEntrando(true)
    const r = await fetch('/api/app/codigo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.t) { setEntrando(false); setError(j.error || 'Ese código no vale.'); return }
    await conToken(j.t); setEntrando(false)
  }
  async function entrarEnlace() {
    setError('')
    let t = ''
    // Vale el enlace solo o el mensaje entero de WhatsApp: se busca el «t=…» dentro.
    const m = texto.match(/[?&]t=([^\s&]+)/)
    if (m) { try { t = decodeURIComponent(m[1]) } catch { t = m[1] } }
    if (!t) { setError('Eso no parece tu enlace. Cópialo entero del mensaje del centro.'); return }
    setEntrando(true); await conToken(t); setEntrando(false)
  }
  return (
    <div className="capp-centro">
      <h1>Tu entreno, en el móvil</h1>
      {!conEnlace ? <>
        <p>Escribe el código de 6 cifras que te mandamos desde el centro:</p>
        <input className="capp-campo" value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000"
          inputMode="numeric" autoComplete="one-time-code" style={{ fontSize: 28, letterSpacing: 8, textAlign: 'center' }}/>
        <button type="button" className="capp-boton" disabled={entrando || codigo.length !== 6} onClick={entrarCodigo}>{entrando ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" onClick={() => { setConEnlace(true); setError('') }} style={{ background: 'none', border: 'none', color: 'inherit', opacity: .7, marginTop: 12, textDecoration: 'underline', fontFamily: 'inherit' }}>Tengo un enlace</button>
      </> : <>
        <p>Copia el enlace del mensaje del centro y pégalo aquí:</p>
        <input className="capp-campo" value={texto} onChange={e => setTexto(e.target.value)} placeholder="Pega aquí tu enlace" inputMode="url" autoCapitalize="off" autoCorrect="off"/>
        <button type="button" className="capp-boton" disabled={entrando || !texto.trim()} onClick={entrarEnlace}>{entrando ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" onClick={() => { setConEnlace(false); setError('') }} style={{ background: 'none', border: 'none', color: 'inherit', opacity: .7, marginTop: 12, textDecoration: 'underline', fontFamily: 'inherit' }}>Tengo un código</button>
      </>}
      {error && <p style={{ color: 'var(--mora)' }}>{error}</p>}
    </div>
  )
}
