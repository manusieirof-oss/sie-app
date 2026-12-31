'use client'
import { useLogoBlanco } from '@/lib/logoBlanco'
import { pasarA, haySesionGuardada } from '@/lib/dosSesiones'
import { RETOS_ABIERTOS } from './retos/datos'
import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { rpc, guardado } from './rapido'
import { OCULTAR_SESIONES } from './activas'
import Navegacion from './Navegacion'
import { tiene } from './activas'
import Avisos from './Avisos'
import Ico from './Ico'
import EsfuerzoApp from './EsfuerzoApp'
import { NoPuedoIr } from './AvisarApp'
import Mensajes from './Mensajes'
import { BilleteTren, Mazo } from './Billetes'

// INICIO DE LA APP DE CLIENTES, SERIO: en el centro la entrada de su próxima clase (como en
// «Tu clase»), meciéndose; arriba álbum, circuito, alertas y menú; abajo en casa, a distancia
// y cómo está. El juego (paisaje, célula, decorado) está en la pestaña de la célula. Todo
// llega por funciones app_… : el cliente no lee tablas.

const cuando = (f: string) => {
  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const d = Math.round((+new Date(f + 'T12:00:00') - +hoy) / 864e5)
  return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }).replace(/^./, c => c.toUpperCase())
}
const corta = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
const numero = (id: string) => String(parseInt((id || '0').replace(/[^0-9a-f]/gi, '').slice(-6) || '0', 16) % 10000).padStart(4, '0')

export default function InicioApp() {
  const [estado, setEstado] = useState<'cargando' | 'fuera' | 'equipo' | 'dentro'>(() => guardado('app_yo') && guardado('app_mis_citas') ? 'dentro' : 'cargando')
  const [yo, setYo] = useState<any>(() => guardado('app_yo') ?? null)
  const [citas, setCitas] = useState<any>(() => guardado('app_mis_citas') ?? null)
  const [esf, setEsf] = useState(false)
  // LO SIGUIENTE (14 días): clases del centro y entrenos en casa con su día y su hora.
  const [agenda, setAgenda] = useState<any[] | null>(() => guardado('app_mi_agenda') ?? null)
  const [hecho, setHecho] = useState<any[] | null>(() => guardado('app_mi_registro') ?? null)
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  const [citaAviso, setCitaAviso] = useState<any>(null)
  /** Mensajes sin leer (de su entrenador o de la app): el número rojo del ☰. */
  const [sinLeer, setSinLeer] = useState(0)
  const [hoja, setHoja] = useState<null | 'avisos' | 'menu' | 'esfuerzo' | 'nopuedo' | 'duele' | 'agenda' | 'sobre'>(null)
  // EL LOGO DE SU CENTRO (Ajustes → Clínica), guardado en el móvil para que salga al momento.
  const [logo, setLogo] = useState(() => { try { return localStorage.getItem('capp_logo') || '' } catch { return '' } })
  const logoB = useLogoBlanco(logo)
  const [equipoGuardado, setEquipoGuardado] = useState(false)
  // EL VIAJE EN TREN (31 dic): su plan (ciclo, fase, objetivos) y las coordenadas del centro.
  const [plan, setPlan] = useState<any>(() => guardado('app_mi_plan') ?? null)
  const [coords, setCoords] = useState(() => { try { return localStorage.getItem('capp_coords') || '' } catch { return '' } })
  useEffect(() => { setEquipoGuardado(haySesionGuardada('equipo')) }, [])
  useEffect(() => { supabase.rpc('app_marca').then(({ data }) => { const l = (data as any)?.logo || '', c = (data as any)?.coords || ''; setLogo(l); setCoords(c); try { localStorage.setItem('capp_logo', l); localStorage.setItem('capp_coords', c) } catch {} }) }, [])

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
      if (tiene(y.activas, 'esfuerzo')) supabase.rpc('app_mi_esfuerzo').then(({ data: e }) => setEsf(!!e && (e as any).esfuerzo == null))
      rpc('app_opciones').then(({ data: o }) => setOpc(o || null))
      supabase.rpc('app_mensajes_sin_leer').then(({ data: n, error }) => { if (!error) setSinLeer(Number(n) || 0) })
      // Desde el aviso del móvil de un mensaje: se abre el ☰ con los mensajes.
      if (new URLSearchParams(window.location.search).get('mensajes')) setHoja('menu')
      // EL DÍA DEL SOBRE: al entrar sale para abrirlo (una vez al día; «Luego» lo deja en el álbum).
      if (tiene(y.activas, 'album')) rpc('app_album').then(({ data: al }) => {
        let visto = ''; try { visto = localStorage.getItem('capp_sobre_aviso') || '' } catch {}
        // (El sobre ya no salta en el inicio: sale en grande al entrar en el álbum. Manu, 19 dic.)
        void visto; void al
      })
      rpc('app_mi_registro').then(({ data: rg, error }) => { if (!error) setHecho((rg as any[]) || []) })
      rpc('app_mi_agenda').then(({ data: ag, error }) => { if (!error) setAgenda((ag as any[]) || []) })
      rpc('app_mi_plan').then(({ data: pl, error }) => { if (!error) setPlan(pl || null) })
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
  const lista0: any[] = agenda ?? (citas.proximas || []).filter((c: any) => !(opc?.avisadas || []).includes(c.id)).map((c: any) => ({ ...c, tipo: 'centro', nombre: c.sesion }))
  const lista: any[] = OCULTAR_SESIONES ? lista0.filter(a => a.tipo !== 'casa').map(a => ({ ...a, nombre: null })) : lista0
  const casaSig = !prox ? lista.find(a => a.tipo === 'casa') : null
  const cerrarHoja = () => {
    if (hoja === 'sobre') { try { localStorage.setItem('capp_sobre_aviso', new Date().toDateString()) } catch {} } if (hoja === 'esfuerzo') setEsf(false); setHoja(null) }
  // Los botones de abajo: solo los que tiene.
  const abajo: React.ReactNode[] = []
  if (esf) abajo.push(<button key="esf" type="button" onClick={() => setHoja('esfuerzo')} className="peq"><Ico n="costo"/><small>¿Cuánto<br/>te costó?</small><sup>!</sup></button>)

  return (
    <>
      {/* EL INICIO, SERIO: arriba álbum y circuito, alertas y menú; en el centro la entrada de
          su próxima clase, meciéndose; abajo, lo de casa, a distancia y cómo está. El juego
          (paisaje, célula, decorado) vive en la pestaña de la célula. */}
      <main className="capp-ini">
        <div className="capp-ini-fondo" aria-hidden><i className="foco a"/><i className="foco b"/></div>
        <div className="capp-ini-pant">
        <div className="capp-ini-top">
          <div className="marca">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo ? (logoB ? <img src={logoB} alt={yo.centro || 'Tu centro'}/> : null) : <b>{yo.centro || 'Tu centro'}</b>}
          </div>
          <div className="grupo">
            {tiene(yo.activas, 'avisos') && <button type="button" onClick={() => setHoja('avisos')} aria-label="Avisos"><Ico n="avisos"/></button>}
            <button type="button" className="con-num" onClick={() => setHoja('menu')} aria-label="Menú"><Ico n="menu"/>{sinLeer > 0 && <b className="capp-num">{sinLeer > 9 ? '9+' : sinLeer}</b>}</button>
          </div>
        </div>

        <div className="capp-ini-centro">
          {/* EL MAZO (Manu, 31 dic): delante, su billete de tren (su viaje: objetivo, fase, próxima
              salida); detrás, la entrada de cine de lo siguiente. Se pasa deslizando con el dedo. */}
          <div className="capp-ini-mece capp-ini-mazo"><span className="hilo" aria-hidden/>
          <Mazo pasar={[true]} cartas={[
            <BilleteTren key="tren" plan={plan} yo={yo} logo={logoB || logo} centro={yo.centro || 'Tu centro'} coords={coords} hechas={citas?.hechas || 0}
              salida={prox ? { fecha: prox.fecha, hora: prox.hora } : casaSig ? { fecha: casaSig.fecha, hora: casaSig.hora } : (plan?.proxima || null)}/>,
            <Fragment key="cine">{opc?.solo_app && !prox && !lista.length
            ? <Link href="/app/camino" className="capp-ini-carta" aria-label="Empezar tu sesión de hoy">
                <div className="capp-billete2">
                  <div className="arriba"><span><Ico n="i_ticket"/> SIE · TU SESIÓN</span><small>HOY</small></div>
                  <div className="datos"><div><small>DÍA</small><b>Hoy</b></div><div><small>DURACIÓN</small><b>Unos min</b></div>
                    <div style={{ gridColumn: '1 / -1' }}><small>SESIÓN</small><b className="ses">Tu camino</b></div></div>
                  <div className="corte" aria-hidden/>
                  <div className="pie"><span className="cod" aria-hidden/><b>▶ Empezar</b></div>
                </div>
              </Link>
            : prox
            ? <button type="button" onClick={() => setHoja('agenda')} className="capp-ini-carta" aria-label="Ver lo siguiente">
                <div className="capp-billete2">
                  <div className="arriba"><span><Ico n="i_ticket"/> SIE · ENTRADA</span><small>Nº {numero(prox.id)}</small></div>
                  <div className="datos">
                    <div><small>DÍA</small><b>{cuando(prox.fecha)}</b></div>
                    <div><small>HORA</small><b>{prox.hora}</b></div>
                    <div><small>SALA</small><b>{prox.sala || '—'}</b></div>
                    <div><small>SESIÓN</small><b className="ses">{(!OCULTAR_SESIONES && prox.sesion) || 'Entrenamiento'}</b></div>
                  </div>
                  <div className="corte" aria-hidden/>
                  <div className="pie"><span className="cod" aria-hidden/><b>{corta(prox.fecha)}</b></div>
                </div>
              </button>
            : casaSig
            ? <button type="button" onClick={() => setHoja('agenda')} className="capp-ini-carta" aria-label="Ver lo siguiente">
                <div className="capp-billete2">
                  <div className="arriba"><span><Ico n="i_ticket"/> SIE · EN CASA</span><small><Ico n="i_casa"/></small></div>
                  <div className="datos">
                    <div><small>DÍA</small><b>{cuando(casaSig.fecha)}</b></div>
                    <div><small>HORA</small><b>{casaSig.hora || '—'}</b></div>
                    <div style={{ gridColumn: '1 / -1' }}><small>SESIÓN</small><b className="ses">{casaSig.nombre || 'Entreno en casa'}</b></div>
                  </div>
                  <div className="corte" aria-hidden/>
                  <div className="pie"><span className="cod" aria-hidden/><b>{corta(casaSig.fecha)}</b></div>
                </div>
              </button>
            /* SIN NADA APUNTADO: la entrada se ve igual, pero informa de qué puede hacer (Manu, 19 dic). */
            : <Link href="/app/casa" className="capp-ini-carta" aria-label="Ir a Entrenamiento">
                <div className="capp-billete2">
                  <div className="arriba"><span><Ico n="i_ticket"/> SIE · TU ENTRADA</span><small>LIBRE</small></div>
                  <div className="datos">
                    <div style={{ gridColumn: '1 / -1' }}><small>HOY</small><b className="ses">Aún no tienes nada apuntado</b></div>
                    <div style={{ gridColumn: '1 / -1' }}><small>PUEDES</small><b style={{ fontSize: 14, lineHeight: 1.35 }}><Ico n="i_rayo"/> Entrenar ya, aquí abajo<br/><Ico n="i_lista"/> Crear tus sesiones en Entreno<br/><Ico n="i_centro"/> Pedir una clase en el centro</b></div>
                  </div>
                  <div className="corte" aria-hidden/>
                  <div className="pie"><span className="cod" aria-hidden/><b>Ir a Entreno ›</b></div>
                </div>
              </Link>}</Fragment>,
          ]}/>
          </div>
          {(opc?.solo_app || prox || casaSig) && <p className="toca">{opc?.solo_app && !prox && !casaSig ? 'Toca para empezar' : 'Toca para ver lo siguiente'}</p>}
          {/* TU ENTRENO DE HOY, desde el inicio: entrar en la app y un toque (Manu y Blanca, 19 dic). */}
          <Link href="/app/entrenar/hoy" className="capp-ini-ya"><Ico n="i_rayo"/> Entrena ya</Link>
          {/* RETOS (22 dic): planes de varias semanas de los entrenadores. */}
          {RETOS_ABIERTOS ? <Link href="/app/retos" className="capp-ini-retos"><span aria-hidden>🏁</span><span><b>Retos</b><small>Planes de varias semanas de tus entrenadores</small></span><i>›</i></Link>
            : <div className="capp-ini-retos pronto" aria-disabled><span aria-hidden>🏁</span><span><b>Retos</b><small>Próximamente</small></span></div>}
          <Link href="/app/forma" className="capp-ini-forma"><Ico n="i_medidor"/><span><b>¿En qué forma estás?</b><small>Hazte la prueba y te proponemos lo tuyo</small></span><i>›</i></Link>
        </div>

        {abajo.length > 0 && <div className="capp-ini-abajo" style={{ gridTemplateColumns: `repeat(${abajo.length}, minmax(0, 1fr))` }}>{abajo}</div>}
        </div>
      </main>
      <Navegacion/>

      {hoja && <div className="capp-j-velo" onClick={cerrarHoja}>
        <div className="capp-j-hoja" onClick={e => e.stopPropagation()}>
          <button type="button" className="capp-hoja-x" onClick={cerrarHoja} aria-label="Cerrar">✕</button>
          {hoja === 'avisos' && <Avisos/>}
          {hoja === 'sobre' && <section className="capp-aviso-sobre">
            <span className="mini-sobre grande" aria-hidden/>
            <h3>¡Tienes un sobre nuevo!</h3>
            <p>Ábrelo y mira qué cromos te han tocado esta semana.</p>
            <Link href="/app/album?abrir=1" className="capp-boton" onClick={() => { try { localStorage.setItem('capp_sobre_aviso', new Date().toDateString()) } catch {} }}>Abrir el sobre</Link>
          </section>}
          {hoja === 'agenda' && <section className="capp-agenda">
            <h3>Lo siguiente</h3>
            {!lista.length ? <div className="capp-vacio">No tienes nada apuntado en los próximos días.</div>
              : Object.entries(lista.slice(0, 8).reduce((g: Record<string, any[]>, a: any) => { (g[a.fecha] = g[a.fecha] || []).push(a); return g }, {})).map(([f, xs]) => (
                <div key={f} className="dia"><small>{cuando(f)}</small>
                  {(xs as any[]).map((a: any) => (
                    <Link key={a.tipo + a.id + f} href={a.tipo === 'casa' ? '/app/casa' : '/app/cita'} className={'item ' + a.tipo} onClick={() => setHoja(null)}>
                      <i aria-hidden><Ico n={a.tipo === 'casa' ? 'encasa' : 'clase'}/></i>
                      <span><b>{a.nombre || (a.tipo === 'casa' ? 'Entreno en casa' : 'Entrenamiento')}</b><small>{a.tipo === 'casa' ? 'En casa' : `En el centro${a.sala ? ` · sala ${a.sala}` : ''}`}</small></span>
                      <em>{a.hora || '—'}</em>
                    </Link>
                  ))}
                </div>
              ))}
            {hecho && hecho.length > 0 && <>
              <h3 style={{ marginTop: 16 }}>Lo que has hecho</h3>
              {hecho.slice(0, 6).map((r: any, i: number) => (
                <div key={i} className="item hecho"><i aria-hidden><Ico n={r.tipo === 'clase' ? 'clase' : r.tipo === 'casa' ? 'encasa' : 'app'}/></i>
                  <span><b>{r.nombre || (r.tipo === 'clase' ? 'Clase en el centro' : 'Entreno')}</b><small>{r.tipo === 'clase' ? 'En el centro' : r.tipo === 'casa' ? 'En casa' : 'Con la app'}{r.total ? ` · ${r.hechos}/${r.total}` : ''}</small></span>
                  <em className="dia">{cuando(r.fecha)}</em></div>
              ))}
              <Link href="/app/casa" className="capp-ver-todo" onClick={() => setHoja(null)}>Ver todo en Entreno</Link>
            </>}
          </section>}
          {hoja === 'esfuerzo' && <EsfuerzoApp/>}
          {hoja === 'nopuedo' && citaAviso && <NoPuedoIr cita={citaAviso} horas={opc?.horas || 0} onCerrar={() => setHoja(null)} onHecho={() => setOpc((o: any) => ({ ...o, avisadas: [...(o?.avisadas || []), citaAviso.id] }))}/>}
          {hoja === 'menu' && <section className="capp-sec" style={{ marginTop: 0 }}>
            <Mensajes onLeidos={() => setSinLeer(0)}/>
            <Link href="/app/celula" className="capp-menu-celula" onClick={() => setHoja(null)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/app-avatar/celula-mini.png" alt="" className="cab"/><span><b>Tu célula</b><small>Logra recompensas con tus entrenamientos</small></span><em>›</em>
            </Link>
            {/* TODO EN UNO (lib/dosSesiones): quien es del equipo pasa a SIE sin volver a entrar. */}
            {equipoGuardado
              ? <button type="button" className="capp-boton" style={{ background: 'var(--verde)' }} onClick={() => pasarA('equipo')}>Ir a SIE (equipo)</button>
              : null}
            <button type="button" className="capp-boton" onClick={async () => { await supabase.auth.signOut(); window.location.href = '/app' }}>Cerrar sesión</button>
            {!equipoGuardado && <button type="button" onClick={() => pasarA('equipo')} style={{ display: 'block', margin: '14px auto 0', border: 0, background: 'none', color: 'var(--tinta)', opacity: .55, fontSize: 13, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' }}>Acceso del equipo</button>}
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
