'use client'
import { esFalloDeVersion, recargarPorVersion } from '@/lib/recargaVersion'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import AvisoRenovacion from './AvisoRenovacion'
import { renovarCuotas } from '@/lib/bonos'
import { procesarAvisosApp } from '@/lib/avisosApp'
import { borrarBorradores } from '@/lib/borradores'
import { aplicarEstadosProgramados } from '@/lib/estadosPaciente'
import { finalizarProgramadas } from '@/lib/sesionViva'
import { Ic } from '@/lib/icons'
import HojaCita from './movil/components/HojaCita'
import { PuertaConfidencialidad } from '@/components/Confidencialidad'
import { firmaVigente } from '@/lib/confidencialidad'
import { esCompartido, marcarCompartido, recordar, apuntarActividad, caducada, MINUTOS_INACTIVO, MINUTOS_INACTIVO_TALLER } from '@/lib/compartido'
import { pulsoActivo } from '@/lib/pulsoVivo'
import GuiaInicio, { guiaVista } from '@/components/GuiaInicio'
import VideoBienvenida, { VIDEOS, videoVisto } from '@/components/VideoBienvenida'
import { AvisarDeAlgo } from '@/components/BuzonAvisos'
import { enModoPractica, entrarPractica, salirPractica, prepararSiToca, guiaEnPractica, guiaPendiente, claseAEstaHora } from '@/lib/practica'
import { hoyISO } from '@/lib/fechas'
import { nivelDe, MINIMO, RUTAS, ProveedorNivel, NIVELES, mezclarMinimos, tienePermiso, type Minimos, type Accion } from '@/lib/permisos'

// Los pilares van en tres bloques, separados por una rayita: lo del día a día,
// lo de programar y lo de gestión. Ajustes baja al pie, junto a tu inicial.
// `acc`: la acción que pide (lib/permisos). Sin `acc`, lo ve todo el equipo.
const NAV_DIA = [
  { href: '/hoy', icon: 'sol', label: 'Hoy' },
  { href: '/agenda', icon: 'agenda', label: 'Agenda' },
  { href: '/pacientes', icon: 'pacientes', label: 'Pacientes', acc: 'pacientes' as Accion },
  { href: '/taller', icon: 'taller', label: 'Taller' },
]
const NAV_PROGRAMAR = [
  { href: '/torno', icon: 'recuperar', label: 'El torno', acc: 'torno' as Accion },
  { href: '/entrenamiento', icon: 'biblioteca', label: 'Biblioteca', acc: 'ver_biblioteca' as Accion },
  { href: '/valoracion', icon: 'valoracion', label: 'Valoración', acc: 'valoracion' as Accion },
]
const NAV_STATS = { href: '/estadisticas', icon: 'stats', label: 'Stats' }
const NAV_AJUSTES = { href: '/ajustes', icon: 'ajustes', label: 'Ajustes' }

// Dos permisos distintos y a propósito: COBROS lo necesitan los empleados para
// cobrar y facturar; FINANZAS es el dinero de la clínica y solo lo ve quien
// deba. Tener Finanzas implica Cobros, no al revés.
const NAV_COBROS   = { href: '/cobros',   icon: 'recibo',   label: 'Cobros' }
const NAV_FINANZAS = { href: '/finanzas', icon: 'finanzas', label: 'Finanzas' }

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(undefined)
  const [perfil, setPerfil] = useState<any>(null)
  const [avisando, setAvisando] = useState(false)
  // Dirección: cuántos avisos nuevos hay (se mira al abrir el menú, no a cada rato).
  const [avisosNuevos, setAvisosNuevos] = useState(0)
  /** Bonos activos sin cobrar (pendientes + impagos): el numerito de Cobros. */
  const [porCobrar, setPorCobrar] = useState(0)
  /** Novedades de la app de clientes sin ver (sql/app-34): el número rojo del pilar. */
  const [novedades, setNovedades] = useState(0)
  const [menuUsuario, setMenuUsuario] = useState(false)
  const [citaMovil, setCitaMovil] = useState(false)
  /** ¿Ha aceptado el compromiso de confidencialidad vigente? undefined = mirando. */
  const [firmada, setFirmada] = useState<boolean | undefined>(undefined)
  const [perfilListo, setPerfilListo] = useState(false)
  /** La guía de inicio en pantalla (sale sola la primera vez al nivel 1; siempre desde el menú). */
  /** La guía en pantalla: 1 = de inicio (nivel 1), 2 = del entrenador (nivel 2), 3 = del que programa (nivel 3). */
  const [guia, setGuia] = useState<false | 1 | 2 | 3 | 4>(false)
  /* Primero el vídeo de su nivel y, al acabar o saltarlo, la guía (VideoBienvenida). */
  const [video, setVideo] = useState<false | 1 | 2 | 3 | 4>(false)
  const [guiaTrasVideo, setGuiaTrasVideo] = useState(false)
  /* MODO PRÁCTICA (lib/practica): pacientes inventados. Al entrar se les pone la clase a
     la hora de ahora y se recarga para verla. */
  const [practica, setPractica] = useState(false)
  useEffect(() => {
    if (!enModoPractica()) return
    setPractica(true)
    prepararSiToca().then(async r => {
      if (r.error) alert('No se ha podido preparar la práctica: ' + r.error + '\n¿Falta ejecutar sql/modo-practica.sql?')
      else if (r.hecho) window.location.reload()
      // Si la clase quedó a otra hora (se entró antes), se trae a la de ahora; la guía
      // pendiente se abre tras recargar (no se pierde: sigue en sessionStorage).
      else if (await claseAEstaHora()) window.location.reload()
      else { const g = guiaPendiente(); if (g) setGuia(g) }
    })
  }, [])
  /** Abrir la guía: siempre en modo práctica (si no se está, entra y la abre allí). */
  const abrirGuia = async (n: 1 | 2 | 3 | 4) => {
    if (guiaEnPractica(n)) return
    // Ya en práctica: que la clase esté a esta hora antes de enseñar el taller.
    if (await claseAEstaHora()) { try { sessionStorage.setItem('sie_guia_pendiente', String(n)) } catch {} ; window.location.reload(); return }
    setGuia(n)
  }
  // Al acabar se queda en práctica, para probar lo aprendido (se sale con «Salir»).
  const cerrarGuia = () => setGuia(false)
  const empezarDeNuevo = async () => {
    if (!confirm('¿Empezar la práctica de nuevo? Se borra lo que hayas apuntado hoy con los pacientes de práctica.')) return
    const r = await prepararSiToca(true)
    if (r.error) alert('No se ha podido: ' + r.error); else window.location.reload()
  }
  /* EN PRÁCTICA SE TIENE QUE NOTAR SIEMPRE: una franja abajo que no se quita. */
  /* Dirección ve TODO aunque esté en práctica: para probar lo de cada nivel, la franja
     deja elegir «como nivel 1 / 2» (lo mismo que «Ver como» del menú, sin salir de aquí). */
  const practicarComo = (v: string | null) => {
    try { v ? localStorage.setItem('sie_ver_como', v) : localStorage.removeItem('sie_ver_como') } catch {}
    window.location.reload()
  }
  /* EL AVISO DE PRÁCTICA, PEQUEÑO. Era una franja naranja ancha abajo, encima de todo:
     molestaba y tapaba botones (la barra de «Aceptar» del torno). Ahora es una pastilla
     en la esquina de abajo a la derecha, más una línea naranja fina arriba para que no
     se olvide que se está en práctica. Al tocarla se abren las opciones. */
  const [franjaAbierta, setFranjaAbierta] = useState(false)
  const franjaPractica = () => practica && (<>
    <div style={{ position: 'fixed', left: 0, right: 0, top: 0, height: 3, background: '#E8A33D', zIndex: 200, pointerEvents: 'none' }}/>
    <div data-guia-no style={{ position: 'fixed', right: 14, bottom: pathname.startsWith('/movil') ? 'calc(78px + env(safe-area-inset-bottom))' : 14, zIndex: 200, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
      {franjaAbierta && (
        <div style={{ background: '#fff', border: '2px solid #E8A33D', borderRadius: 14, padding: '12px 14px', boxShadow: '0 10px 30px rgba(0,0,0,.18)',
          fontSize: 15, lineHeight: 1.45, color: '#2b1d05', width: 330, display: 'grid', gap: 12 }}>
          <div><b>Modo práctica.</b> Pacientes y ejercicios de prueba: practica tranquilo, no toca nada real.</div>
          {perfil?.rol === 'admin' && (() => {
            let vc: string | null = null; try { vc = localStorage.getItem('sie_ver_como') } catch {}
            const chip = (v: string | null, t: string) => (
              <button key={t} onClick={() => practicarComo(v)} style={{ border: '1px solid #2b1d05', borderRadius: 99, padding: '5px 12px', cursor: 'pointer', font: 'inherit', fontSize: 14,
                background: vc === v ? '#2b1d05' : 'transparent', color: vc === v ? '#fff' : '#2b1d05' }}>{t}</button>)
            return <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>Como: {chip('1', 'Nivel 1')}{chip('2', 'Nivel 2')}{chip('3', 'Nivel 3')}{chip('4', 'Nivel 4')}{chip(null, 'Todo')}</div>
          })()}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={empezarDeNuevo} style={{ border: '1px solid #E8A33D', borderRadius: 99, padding: '7px 14px', background: '#fff8ea', cursor: 'pointer', font: 'inherit', fontSize: 14 }}>Empezar de nuevo</button>
            <span style={{ flex: 1 }}/>
            <button onClick={salirPractica} style={{ border: 0, borderRadius: 99, padding: '7px 14px', background: '#2b1d05', color: '#fff', cursor: 'pointer', font: 'inherit', fontSize: 14 }}>Salir de práctica</button>
          </div>
        </div>
      )}
      <button onClick={() => setFranjaAbierta(v => !v)} title="Opciones del modo práctica"
        style={{ border: 0, borderRadius: 99, padding: '9px 16px', background: '#E8A33D', color: '#2b1d05', cursor: 'pointer', font: 'inherit', fontSize: 15, fontWeight: 600,
          boxShadow: '0 4px 14px rgba(0,0,0,.15)' }}>
        Modo práctica {franjaAbierta ? '▾' : '▴'}
      </button>
    </div>
  </>)
  /** Este equipo es compartido (tablet de sala, ordenador central): lib/compartido. */
  const [compartido, setCompartido] = useState(false)
  useEffect(() => { setCompartido(esCompartido()) }, [])
  /** Mínimos de cada acción: los de la tabla permisos_nivel, o los de serie. */
  const [minimos, setMinimos] = useState<Minimos>(MINIMO)
  const router = useRouter()
  const pathname = usePathname()

  // VERSIÓN NUEVA CON LA APP ABIERTA: un trozo de código que ya no existe se recarga en
  // vez de romper la pantalla (lib/recargaVersion).
  useEffect(() => {
    const err = (e: ErrorEvent) => { if (esFalloDeVersion(e.error || e.message)) recargarPorVersion() }
    const rej = (e: PromiseRejectionEvent) => { if (esFalloDeVersion(e.reason)) recargarPorVersion() }
    window.addEventListener('error', err)
    window.addEventListener('unhandledrejection', rej)
    return () => { window.removeEventListener('error', err); window.removeEventListener('unhandledrejection', rej) }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!user?.id) return
    // Si la tabla aún no existe (antes de lanzar el SQL) no se bloquea a nadie: mejor
    // dejar entrar que dejar a toda la clínica fuera por un paso pendiente.
    firmaVigente(user.id).then(f => setFirmada(!!f)).catch(() => setFirmada(true))
  }, [user?.id])

  useEffect(() => {
    if (user?.id) {
      supabase.from('perfiles').select('*').eq('user_id', user.id).maybeSingle().then(({ data }) => {
        setPerfil(data)
        setPerfilListo(true)
        if (esCompartido()) recordar(user.email || '', data?.nombre || '')
        supabase.from('permisos_nivel').select('accion,minimo').then(({ data: f }) => { if (f) setMinimos(mezclarMinimos(f)) })
        // El invitado de Finanzas solo mira: nada de renovar cuotas ni procesos de fondo.
        if ((data?.rol==='admin' || data?.permisos?.finanzas===true) && !data?.invitado_hasta) {
          /**
           * Los estados programados ANTES de renovar cuotas.
           *
           * El orden importa: si alguien tenía la baja puesta para hoy, hay que aplicarla
           * primero, o la renovación le vería todavía como activo y le generaría la cuota
           * del mes que no debe pagar.
           */
          aplicarEstadosProgramados().then(e => {
            if (e.aplicados > 0) console.log(`Estados aplicados: ${e.aplicados}`)
            if (e.fallidos?.length) console.error('Estados que NO se han podido aplicar:', e.fallidos)
          })
          // Sesiones que acaban el día que empieza la fase siguiente del ciclo.
          finalizarProgramadas().then(n => { if (n > 0) console.log(`Sesiones finalizadas por cambio de fase: ${n}`) }).catch(() => {})
          renovarCuotas().then(r => {
            if (!r.ejecutado) return
            if (r.renovados > 0) console.log(`Cuotas renovadas: ${r.renovados}`)
            if (r.omitidos) console.log('Cuotas no renovadas (paciente de baja):', r.omitidos)
            // Un bono que no se ha podido renovar deja a alguien sin cuota este
            // mes. Que se vea, aunque de momento sea solo en la consola.
            if (r.fallidos?.length) {
              console.error('Cuotas que NO se han podido renovar:', r.fallidos)
              // A la vista, una vez por sesion del navegador: en la consola no lo ve nadie
              // y quien se queda sin cuota no aparece en Cobros.
              let avisado = false
              try { avisado = sessionStorage.getItem('sie_aviso_cuotas') === '1'; sessionStorage.setItem('sie_aviso_cuotas', '1') } catch {}
              if (!avisado) alert(`ATENCIÓN: ${r.fallidos.length} ${r.fallidos.length === 1 ? 'cuota de este mes no se ha podido renovar' : 'cuotas de este mes no se han podido renovar'}.\n\nSe volverá a intentar la próxima vez que entres. Si el aviso se repite, haz una captura y revísalo.\n\nMotivo: ${String(r.fallidos[0]).split(': ').slice(1).join(': ') || r.fallidos[0]}`)
            }
          })
        }
      })
    }
  }, [user])

  // El numerito de Cobros se refresca al cambiar de pantalla: así, al volver de cobrar,
  // ya ha bajado sin tener que recargar.
  useEffect(() => {
    if (!user?.id) return
    supabase.from('bonos').select('estado_pago').eq('activo', true).in('estado_pago', ['pendiente', 'impago'])
      .then(({ data }) => setPorCobrar((data || []).length))
  }, [user, pathname])
  // NOVEDADES: al cambiar de pantalla, cada minuto y al marcar algo visto en Novedades.
  useEffect(() => {
    if (!user?.id) return
    // Las mías sin ver: «visto» es de cada uno (sql/app-37).
    const mira = () => supabase.rpc('novedades_sin_ver').then(({ data, error }) => { if (!error) setNovedades(Number(data) || 0) })
    // Los entrenos de casa sin marcar 24 h después pasan a Novedades (sql/app-35).
    const revisa = () => supabase.rpc('novedades_revisar_casa').then(({ data }) => { if (Number(data) > 0) mira() })
    mira(); revisa()
    const t = setInterval(mira, 60000), t2 = setInterval(revisa, 600000)
    window.addEventListener('sie-novedades', mira)
    return () => { clearInterval(t); clearInterval(t2); window.removeEventListener('sie-novedades', mira) }
  }, [user])

  /* «NO PUEDO IR» DE LA APP DE CLIENTES (lib/avisosApp): sus citas pasan a canceladas con
     las reglas de siempre. Lo hace cualquier SIE abierto del equipo, al entrar y cada minuto. */
  useEffect(() => {
    if (!perfil || perfil?.invitado_hasta || enModoPractica() || pathname.startsWith('/app')) return
    procesarAvisosApp()
    const t = setInterval(() => { procesarAvisosApp() }, 60000)
    return () => clearInterval(t)
  }, [perfil]) // eslint-disable-line react-hooks/exhaustive-deps

  /* USO DEL EQUIPO: cada pantalla que abre cada uno, una vez al día (pantalla /uso de
     dirección). Si la tabla aún no existe, falla en silencio. */
  useEffect(() => {
    if (!user?.id) return
    const pantalla = pathname.split('/')[1] || 'hoy'
    if (pantalla === 'login') return
    supabase.from('uso_app').upsert({ user_id: user.id, dia: hoyISO(), pantalla, practica: enModoPractica() },
      { onConflict: 'user_id,dia,pantalla,practica', ignoreDuplicates: true }).then(() => {})
  }, [user?.id, pathname])

  /* DESDE EL MÓVIL («Yo»): ver el vídeo o abrir una guía. En el móvil no hay menú de la
     inicial, así que no había forma de volver a verlos. */
  useEffect(() => {
    const video = () => { setGuiaTrasVideo(false); setVideo(Math.min(Math.max(nivelDe(perfil), 1), 4) as 1 | 2 | 3 | 4) }
    const guia = (e: Event) => { const n = Number((e as CustomEvent).detail); if (n >= 1 && n <= 4) abrirGuia(n as 1 | 2 | 3 | 4) }
    window.addEventListener('sie-ver-video', video); window.addEventListener('sie-abrir-guia', guia)
    return () => { window.removeEventListener('sie-ver-video', video); window.removeEventListener('sie-abrir-guia', guia) }
  }, [perfil]) // eslint-disable-line react-hooks/exhaustive-deps

  // Red de seguridad: la página en sí nunca debe quedar desplazada (lo que hace scroll
  // es la caja de contenido). Si algo la ha movido, al cambiar de pantalla vuelve a su sitio.
  useEffect(() => {
    const raiz = document.scrollingElement
    if (raiz && raiz.scrollTop) raiz.scrollTop = 0
    const shell = document.querySelector('.shell') as HTMLElement | null
    if (shell && shell.scrollTop) shell.scrollTop = 0
  }, [pathname])

  useEffect(() => {
    if (user === null && pathname !== '/login' && !pathname.startsWith('/invitado')) router.push('/login')
  }, [user, pathname])

  // UN CLIENTE (usuario sin ficha de equipo) que acaba aquí, a su app: SIE no es para él.
  useEffect(() => {
    if (user && perfilListo && !perfil) router.replace('/app')
  }, [user, perfilListo, perfil])

  // EN EL MÓVIL, A LA VERSIÓN MÓVIL. Al abrir la app (o la agenda) en una pantalla
  // estrecha se va a /movil. Si alguien eligió la versión completa desde "Yo", se
  // respeta: queda apuntado en este móvil.
  useEffect(() => {
    if (!user) return
    const estrecha = window.matchMedia?.('(max-width: 760px)').matches
    let completa = false
    try { completa = localStorage.getItem('sie_version') === 'completa' } catch {}
    if (estrecha && !completa && (pathname === '/' || pathname === '/agenda' || pathname === '/hoy')) router.replace('/movil')
  }, [user, pathname])

  // QUIEN ENTRA POR UNA DIRECCIÓN QUE NO LE TOCA (un enlace guardado, la ficha desde
  // la agenda…) vuelve a Hoy. Se espera a tener el perfil para no echar a nadie
  // mientras carga.
  useEffect(() => {
    if (!user || !perfilListo) return
    // El invitado de Finanzas no sale de Finanzas.
    if (perfil?.invitado_hasta) { if (!pathname.startsWith('/finanzas')) router.replace('/finanzas'); return }
    const n = nivelDe(perfil)
    // Un prefijo que acaba en «/» vale solo para lo que cuelga de él (/entrenamiento/…).
    const regla = RUTAS.find(([pre]) => pre.endsWith('/') ? pathname.startsWith(pre) : (pathname === pre || pathname.startsWith(pre + '/')))
    const dinero = pathname.startsWith('/finanzas') ? !((n >= 5 && perfil?.permisos?.sin_finanzas !== true) || (perfil?.rol !== 'admin' && perfil?.permisos?.finanzas === true))
      : pathname.startsWith('/cobros') ? !(n >= minimos.cobros || perfil?.permisos?.cobros === true || perfil?.permisos?.finanzas === true)
      : false
    if ((regla && !tienePermiso(regla[1], n, minimos, perfil?.permisos)) || dinero) router.replace('/hoy')
  }, [user, perfilListo, perfil, pathname, minimos])

  // EQUIPO COMPARTIDO: la sesión se cierra sola tras MINUTOS_INACTIVO sin tocarlo. La
  // marca de «último toque» se guarda, así que también vale si la tablet se durmió o
  // se recarga a la mañana siguiente. Con bandas de pulso emitiendo no se cierra:
  // en plena clase la pantalla puede estar un buen rato sin que nadie la toque.
  useEffect(() => {
    if (!user?.id || !compartido) return
    const cerrar = async () => {
      await supabase.auth.signOut()
      window.location.href = '/login?motivo=inactivo'
    }
    if (caducada()) { cerrar(); return }
    apuntarActividad()
    let ultimo = Date.now()
    // Cada toque no se escribe: basta con uno cada 15 s.
    const toque = () => { const n = Date.now(); if (n - ultimo > 15_000) { ultimo = n; apuntarActividad() } }
    const mirar = () => {
      if (pulsoActivo()) { apuntarActividad(); return }
      // En el taller aguanta más: en clase se pasa un buen rato sin tocar la tablet, y al
      // cerrarse sola sacaba a quien iba a otra pestaña (aviso de Sara, 7 dic).
      if (caducada(window.location.pathname.startsWith('/taller') ? MINUTOS_INACTIVO_TALLER : MINUTOS_INACTIVO)) cerrar()
    }
    const ev = ['pointerdown', 'keydown', 'touchstart', 'wheel']
    /* EN FASE DE CAPTURA. El taller (y otras pantallas) paran los toques para que no
       lleguen más arriba, y entonces no contaban: tras 20 min anotando en el taller, al
       ir a la agenda se cerraba la sesión. Así cuentan todos. */
    ev.forEach(e => window.addEventListener(e, toque, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', mirar)
    const iv = setInterval(mirar, 30_000)
    return () => {
      ev.forEach(e => window.removeEventListener(e, toque, { capture: true } as any))
      document.removeEventListener('visibilitychange', mirar)
      clearInterval(iv)
    }
  }, [user?.id, compartido])

  const alternarCompartido = () => {
    const v = !compartido
    marcarCompartido(v)
    if (v && user) recordar(user.email || '', perfil?.nombre || '')
    setCompartido(v)
  }

  // LA PRIMERA VEZ DE QUIEN EMPIEZA: la guía sale sola, una vez por persona y equipo,
  // ya firmado el compromiso de confidencialidad (que va antes que nada).
  useEffect(() => {
    if (!user?.id || !perfilListo || firmada !== true || perfil?.invitado_hasta) return
    const n = nivelDe(perfil)
    // Primero su vídeo (si hay y no lo ha visto) y después la guía.
    if ((n === 1 || n === 2 || n === 3 || n === 4) && VIDEOS[n] && !videoVisto(user.id, n) && !enModoPractica()) { setGuiaTrasVideo(!guiaVista(user.id, n)); setVideo(n); return }
    if (n === 1 && !guiaVista(user.id, 1)) abrirGuia(1)
    else if (n === 2 && !guiaVista(user.id, 2)) abrirGuia(2)
    else if (n === 3 && !guiaVista(user.id, 3)) abrirGuia(3)
    else if (n === 4 && !guiaVista(user.id, 4)) abrirGuia(4)
  }, [user?.id, perfilListo, firmada, perfil])

  const handleLogout = async () => {
    borrarBorradores()
    await supabase.auth.signOut()
    router.push('/login')
  }

  // Dirección: cuántos avisos nuevos hay, al abrir el menú. Va ANTES de los «return»
  // de arriba: un hook después de ellos rompía la app entera («SIE ha tenido un fallo»).
  useEffect(() => {
    if (!menuUsuario || nivelDe(perfil) < 5) return
    supabase.from('avisos').select('id', { count: 'exact', head: true }).eq('estado', 'nuevo')
      .then(({ count }) => setAvisosNuevos(count || 0))
  }, [menuUsuario, perfil])
  if (user === undefined) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',background:'var(--n)'}}>
      <span style={{color:'var(--g)',fontSize:14,letterSpacing:4}}>SIE</span>
    </div>
  )

  if (pathname === '/login' || pathname.startsWith('/invitado')) return <>{children}</>
  if (!user) return null

  // Sin el compromiso de confidencialidad aceptado no se ve nada de SIE.
  if (firmada === undefined) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',background:'var(--n)'}}>
      <span style={{color:'var(--g)',fontSize:14,letterSpacing:4}}>SIE</span>
    </div>
  )
  if (!firmada) return <PuertaConfidencialidad nombre={perfil?.nombre || user.email || ''} onAceptado={() => setFirmada(true)} onSalir={handleLogout}/>

  // INVITADO DE FINANZAS: solo la pantalla de Finanzas, sin menú ni nada más.
  if (perfil?.invitado_hasta) return (
    <main className="content" style={{ padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}><button className="btn btn-d btn-sm" onClick={handleLogout}>Salir</button></div>
      <ProveedorNivel value={{ nivel: 1, minimos, sueltos: { finanzas: true } }}>{children}</ProveedorNivel>
    </main>
  )

  // NIVELES (lib/permisos): Dirección lo ve todo; cada nivel de entrenador, lo suyo,
  // para que la barra no le pese. Dirección puede «ver como» un nivel para comprobar
  // qué ven los demás; queda apuntado en este equipo.
  const nivel = nivelDe(perfil)
  const esAdmin = perfil?.rol==='admin'
  const esDireccion = nivel >= 5
  // Dirección sin Finanzas (perfiles.permisos.sin_finanzas): todo menos el dinero de la clínica.
  const veFinanzas = (esDireccion && perfil?.permisos?.sin_finanzas !== true) || (!esAdmin && perfil?.permisos?.finanzas===true)
  const veCobros   = veFinanzas || nivel >= minimos.cobros || perfil?.permisos?.cobros===true
  const ve = (n: { acc?: Accion }) => !n.acc || tienePermiso(n.acc, nivel, minimos, perfil?.permisos)
  /** Dirección «ve como» un nivel (1-3) o vuelve a lo suyo (null). */
  const cambiarVista = (v: string | null) => {
    try { v ? localStorage.setItem('sie_ver_como', v) : localStorage.removeItem('sie_ver_como') } catch {}
    setMenuUsuario(false)
    window.location.href = '/hoy'
  }

  // Un pilar de la barra: icono grande, el nombre en una burbuja al pasar el ratón y,
  // si toca, un numerito (Cobros).
  const enlace = (n: { href: string, icon: string, label: string, n?: number, acc?: Accion, rojo?: boolean }) => (
    <Link key={n.href} href={n.href} data-guia={'nav' + n.href} className={`nav-item ${pathname.startsWith(n.href) ? 'active' : ''}`} aria-label={n.label}>
      <Ic name={n.icon} size={21} strokeWidth={1.7}/>
      {!!n.n && <span className={n.rojo ? 'sb-b rojo' : 'sb-b'}>{n.n > 99 ? '99+' : n.n}</span>}
      <span className="sb-tip">{n.label}</span>
    </Link>
  )

  // VERSIÓN MÓVIL: sin barra lateral; abajo, una barra de pestañas a un pulgar.
  if (pathname.startsWith('/movil')) {
    const tab = (href: string, icono: string, txt: string) => {
      const on = href === '/movil' ? pathname === '/movil' || pathname.startsWith('/movil/clase') : pathname.startsWith(href)
      return <Link href={href} className={`m-tab ${on ? 'on' : ''}`}><Ic name={icono} size={21} strokeWidth={1.8}/>{txt}</Link>
    }
    return (
      <div className="m-shell">
        <main className="m-main"><ProveedorNivel value={{ nivel, minimos, sueltos: perfil?.permisos || {} }}>{children}</ProveedorNivel></main>
        <nav className="m-tabs">
          {tab('/movil', 'agenda', 'Hoy')}
          {tienePermiso('pacientes', nivel, minimos, perfil?.permisos) && tab('/movil/pacientes', 'pacientes', 'Pacientes')}
          {/* Dar citas, solo quien lleva la agenda (nivel o interruptor «Agenda» de la persona). */}
          {(nivel >= minimos.editar_agenda || perfil?.permisos?.agenda === true) && <button className="m-tab-mas" onClick={() => setCitaMovil(true)} aria-label="Nueva cita"><Ic name="mas" size={22}/></button>}
          {tab('/movil/avisos', 'campana', 'Avisos')}
          {tab('/movil/yo', 'usuario', 'Yo')}
        </nav>
        {citaMovil && <HojaCita onCerrar={() => setCitaMovil(false)} onCreada={() => window.dispatchEvent(new Event('sie-cita'))}/>}
        {guia && <GuiaInicio uid={user.id} nivel={guia} onCerrar={cerrarGuia}/>}
      {franjaPractica()}
      {avisando && <AvisarDeAlgo nombre={perfil?.nombre} onCerrar={() => setAvisando(false)}/>}
      {video && <VideoBienvenida uid={user.id} nivel={video} conGuia={guiaTrasVideo} onFin={() => { const n = video; setVideo(false); if (guiaTrasVideo) abrirGuia(n) }}/>}
      </div>
    )
  }

  return (
    <div className={`shell ${pathname.startsWith('/torno') ? 'inmersivo' : ''}`}>
      {/* Todo el torno es inmersivo, no solo su primera pantalla: el menú negro
          aparecía en cuanto entrabas a programar a alguien. */}
      {pathname.startsWith('/torno') && <div className="borde-izq"/>}
      <AvisoRenovacion visible={veFinanzas}/>
      <nav className="sidebar">
        {/* El logo del PROGRAMA, siempre. El de Ajustes → Clínica es el de la clínica y va
            en informes y facturas; mezclarlos obligaba a elegir entre los dos. */}
        <img src="/marca/sie-logo.svg" alt="SIE" className="sb-marca"/>
        {NAV_DIA.filter(ve).map(enlace)}
        {enlace({ href: '/novedades', icon: 'campana', label: 'Novedades', n: novedades, rojo: true })}
        {NAV_PROGRAMAR.some(ve) && <span className="sb-sep"/>}
        {NAV_PROGRAMAR.filter(ve).map(enlace)}
        <span className="sb-sep"/>
        {veCobros && enlace({ ...NAV_COBROS, n: porCobrar })}
        {veFinanzas && enlace(NAV_FINANZAS)}
        {esDireccion && enlace(NAV_STATS)}
        <div className="sb-pie">
          {esDireccion && enlace(NAV_AJUSTES)}
          <div style={{ position: 'relative' }}>
            <button className="sb-av" data-guia="menu-usuario" onClick={() => setMenuUsuario(v => !v)} title={perfil?.nombre || user.email}>
              {((perfil?.nombre || user.email || '?').trim()[0] || '?').toUpperCase()}
            </button>
            {menuUsuario && (
              <>
                <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setMenuUsuario(false)}/>
                <div className="sb-menu">
                  <div style={{ fontSize: 13, color: 'var(--n)', fontWeight: 500 }}>{perfil?.nombre || 'Tu cuenta'}</div>
                  <div style={{ fontSize: 11, color: 'var(--grl)', marginBottom: 8 }}>{user.email}</div>
                  <Link href="/movil" className="sb-menu-it" style={{ color: 'var(--gd)' }}
                    onClick={() => { try { localStorage.removeItem('sie_version') } catch {}; setMenuUsuario(false) }}>
                    <Ic name="telefono" size={15}/> Versión móvil
                  </Link>
                  {/* Solo dirección marca o desmarca un equipo como compartido: si lo pudiera
                      quitar cualquiera, la sesión volvería a quedarse abierta en la tablet. */}
                  {esAdmin && <button className="sb-menu-it" onClick={alternarCompartido}
                    title={`Se cierra la sesión tras ${MINUTOS_INACTIVO} min sin tocarlo y al entrar se elige quién eres`}>
                    <Ic name={compartido ? 'check' : 'pacientes'} size={15}/> {compartido ? 'Equipo compartido ✓' : 'Este equipo es compartido'}
                  </button>}
                  {/* BUZÓN: cualquiera avisa de un fallo o una idea; dirección lo lee en /avisos. */}
                  <button className="sb-menu-it" onClick={() => { setMenuUsuario(false); setAvisando(true) }}>
                    <Ic name="mensaje" size={15}/> Avisar de algo
                  </button>
                  {nivel >= 5 && <Link href="/uso" className="sb-menu-it" onClick={() => setMenuUsuario(false)}>
                    <Ic name="progreso" size={15}/> Uso del equipo
                  </Link>}
                  {nivel >= 5 && <Link href="/avisos" className="sb-menu-it" onClick={() => setMenuUsuario(false)}>
                    <Ic name="campana" size={15}/> Avisos del equipo{avisosNuevos > 0 ? ` · ${avisosNuevos}` : ''}
                  </Link>}
                  <Link href="/ajustes?tab=cuenta" className="sb-menu-it" onClick={() => setMenuUsuario(false)}>
                    <Ic name="candado" size={15}/> Mi cuenta
                  </Link>
                  <button className="sb-menu-it" onClick={() => { setMenuUsuario(false); abrirGuia(1) }}>
                    <Ic name="ayuda" size={15}/> Guía del entrenador 1
                  </button>
                  {VIDEOS[Math.min(Math.max(nivel, 1), 4) as 1 | 2 | 3 | 4] && <button className="sb-menu-it" onClick={() => { setMenuUsuario(false); setGuiaTrasVideo(false); setVideo(Math.min(Math.max(nivel, 1), 4) as 1 | 2 | 3 | 4) }}>
                    <Ic name="ojo" size={15}/> Ver el vídeo
                  </button>}
                  {nivel >= 2 && <button className="sb-menu-it" onClick={() => { setMenuUsuario(false); abrirGuia(2) }}>
                    <Ic name="ayuda" size={15}/> Guía del entrenador 2
                  </button>}
                  {nivel >= 3 && <button className="sb-menu-it" onClick={() => { setMenuUsuario(false); abrirGuia(3) }}>
                    <Ic name="ayuda" size={15}/> Guía del entrenador 3
                  </button>}
                  {nivel >= 4 && <button className="sb-menu-it" onClick={() => { setMenuUsuario(false); abrirGuia(4) }}>
                    <Ic name="ayuda" size={15}/> Guía del entrenador 4
                  </button>}
                  {/* Para aprender sin miedo: pacientes de prueba, no toca a ningún paciente real. */}
                  <button className="sb-menu-it" onClick={() => { setMenuUsuario(false); practica ? salirPractica() : entrarPractica() }}>
                    <Ic name="entreno" size={15}/> {practica ? 'Salir del modo práctica' : 'Modo práctica'}
                  </button>
                  <Link href="/confidencialidad" className="sb-menu-it" onClick={() => setMenuUsuario(false)}>
                    <Ic name="firmar" size={15}/> Confidencialidad
                  </Link>
                  {esAdmin && (esDireccion
                    ? NIVELES.map(x => (
                      <button key={x.n} className="sb-menu-it" onClick={() => cambiarVista(String(x.n))}>
                        <Ic name="ojo" size={15}/> Ver como {x.nombre.toLowerCase()}
                      </button>))
                    : <button className="sb-menu-it" onClick={() => cambiarVista(null)}>
                        <Ic name="ojo" size={15}/> Volver a dirección
                      </button>)}
                  <button className="sb-menu-it" onClick={handleLogout}><Ic name="salir" size={15}/> {compartido ? 'Cambiar de usuario' : 'Cerrar sesión'}</button>
                </div>
              </>
            )}
          </div>
        </div>
      </nav>
      {/* Sin barra superior: cada pantalla ya dice dónde estás (y la agenda pone la
          fecha en grande). Eran 52 px de alto en todas las pantallas. */}
      <main className="content"><ProveedorNivel value={{ nivel, minimos, sueltos: perfil?.permisos || {} }}>{children}</ProveedorNivel></main>
      {guia && <GuiaInicio uid={user.id} nivel={guia} onCerrar={cerrarGuia}/>}
      {franjaPractica()}
      {avisando && <AvisarDeAlgo nombre={perfil?.nombre} onCerrar={() => setAvisando(false)}/>}
      {video && <VideoBienvenida uid={user.id} nivel={video} conGuia={guiaTrasVideo} onFin={() => { const n = video; setVideo(false); if (guiaTrasVideo) abrirGuia(n) }}/>}
    </div>
  )
}
