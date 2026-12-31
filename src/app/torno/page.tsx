'use client'
import MoldesEntreno from './MoldesEntreno'
import { useEffect, useState } from 'react'
import { catalogoEjercicios } from '@/lib/catalogoEjercicios'
import { useRouter } from 'next/navigation'
import { createPortal } from 'react-dom'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { contiene, normalizar } from '@/lib/texto'
import { hoyISO } from '@/lib/fechas'
import { traerTodo } from '@/lib/paginar'
import { pacientesAgendables } from '@/lib/estadosPaciente'
import { PROGRESIONES } from '@/lib/sistemas'
import { FALTAS_AMASAR, faltasAmasar, guardarCola, guardarGrupo, nombreCorto, type DeCola } from '@/lib/ejercicios'
import ImagenEjercicio from '@/components/ImagenEjercicio'
import FiltroCuerpo from '@/components/FiltroCuerpo'
import { conDescendientes } from '@/lib/etiquetas'
import { avisarGuia } from '@/lib/guiaEventos'
import { enModoPractica } from '@/lib/practica'

// Los mismos iconos que los quesitos del rosco de Amasar.
// FOTO PROPIA. Sin foto ya sale una figura automática, así que no cuenta para "listo"
// (no sale en "Faltan N cosas"), pero sí se puede filtrar: son las fotos por subir.
const FALTA_FOTO = { k: 'foto', t: 'Foto propia', falta: (e: any) => !(e.imagen_url || '').trim() }
const faltasConFoto = (e: any) => [...faltasAmasar(e), ...(FALTA_FOTO.falta(e) ? ['foto'] : [])]

const ICONO_FALTA: Record<string, string> = { foto: 'camara', etiquetas: 'etiqueta', descripcion: 'nota', medida: 'regla', ejecucion: 'ok', feedbacks: 'mensaje', revisar: 'editar' }

// ---------------------------------------------------------------------------
// EL TORNO
//
// Donde se le da forma al entreno. Empieza VACIO a proposito: el logo, una
// pregunta y un buscador. Ver de entrada las cien fichas de la clinica no es
// informacion, es ruido — y ademas hay que ir a buscarla a la base para nada.
// Al pinchar el buscador, o al elegir un camino, es cuando se trae la gente.
//
// Lo primero que se ofrece no es quien viene hoy —eso es el taller— sino A
// QUIEN LE FALTA: quien tiene citas por delante y nada preparado.
// ---------------------------------------------------------------------------

type Fila = { id: string, nombre: string, sesiones: number, citas: number, sinSesion: number,
  /** Todos sus nombres juntos (el de la clínica, el real y apellidos), para buscar. */
  busq?: string,
  /** Dias desde su primera cita. null si nunca ha tenido ninguna. */
  desdeQue: number | null, reciente: boolean }

/** Cuanto dura ser nuevo. Un mes: lo que tardas en aprenderte una cara. */
const DIAS_NUEVO = 30

const CAMINOS = [
  { valor: 'falta',  nombre: 'A quien más le falta', ayuda: 'Citas por delante sin nada preparado' },
  { valor: 'pocas',  nombre: 'Con menos sesiones',   ayuda: 'Los que tienen menos montado' },
  { valor: 'nombre', nombre: 'Por nombre',           ayuda: 'Toda la clínica, en orden' },
  // Recien llegado NO es "cambio de estado hace poco", que es lo que marca la
  // lista de pacientes: ese campo esta vacio en 160 fichas y nunca se rellena
  // solo. Aqui la pregunta de verdad es quien EMPEZO A VENIR hace poco, y eso
  // lo dice su primera cita, que la tiene todo el mundo.
  { valor: 'recientes', nombre: 'Recién llegados',   ayuda: `Empezaron a venir en los últimos ${DIAS_NUEVO} días` },
] as const

export default function TornoPage() {
  const router = useRouter()
  const [logo, setLogo] = useState('')
  const [abierto, setAbierto] = useState(false)
  // Al volver de Amasar se vuelve a los ejercicios, no a los pacientes.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('que')
    if (q === 'ejercicios' || q === 'mapa' || q === 'moldes') { setQue(q); setAbierto(true) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [filas, setFilas] = useState<Fila[]>([])
  const [cargando, setCargando] = useState(false)
  const [busca, setBusca] = useState('')
  /* EL FILTRO DEL CUERPO EN 3D, el mismo que en la Biblioteca: también aquí para buscar. */
  const [filtroEt, setFiltroEt] = useState<string[]>([])
  const [verFiltro, setVerFiltro] = useState(false)
  const [todasEts, setTodasEts] = useState<any[]>([])
  useEffect(() => { if (verFiltro && !todasEts.length) supabase.from('etiquetas').select('*').then(({ data }) => setTodasEts(data || [])) }, [verFiltro]) // eslint-disable-line react-hooks/exhaustive-deps
  const casaFiltro = (e: any) => filtroEt.length === 0 || filtroEt.every(id => { const rama = conDescendientes(todasEts, id); return (e.etiquetas || []).some((x: string) => rama.includes(x)) })
  const [camino, setCamino] = useState<string>('falta')
  const [menu, setMenu] = useState(false)
  /* QUÉ SE BUSCA: gente (tornear su entreno) o ejercicios (amasar el barro). El mismo
     buscador: a su derecha se elige. Los ejercicios se traen al abrir, como la gente. */
  /* Y OBJETIVOS Y TESTS (el "mapa"): tocar uno abre su mapa, con lo que se relaciona
     alrededor (ver torno/mapa). Un tercer botón en el mismo selector, nada más: la
     pantalla de entrada no se llena de botones. */
  const [que, setQue] = useState<'pacientes' | 'ejercicios' | 'mapa' | 'moldes'>('pacientes')
  const [mapa, setMapa] = useState<{ objetivos: any[], tests: any[] } | null>(null)
  useEffect(() => {
    if (!abierto || que !== 'mapa' || mapa) return
    Promise.all([
      supabase.from('objetivos').select('id,nombre,imagen_url,archivado_el').order('nombre'),
      supabase.from('tests').select('id,nombre,imagen_url,tipo,archivado_el').order('nombre'),
      supabase.from('objetivos_tests').select('objetivo_id,test_id'),
    ]).then(([o, t, r]) => {
      // Cuántos tiene alrededor cada uno: se ve qué objetivo no tiene con qué medirse.
      const cuenta: Record<string, Set<string>> = {}
      ;(r.data || []).forEach((x: any) => {
        ;(cuenta[x.objetivo_id] = cuenta[x.objetivo_id] || new Set()).add(x.test_id)
        ;(cuenta[x.test_id] = cuenta[x.test_id] || new Set()).add(x.objetivo_id)
      })
      const con = (l: any[]) => l.filter(x => x.archivado_el == null).map(x => ({ ...x, n: cuenta[x.id]?.size || 0 }))
      setMapa({ objetivos: con(o.data || []), tests: con(t.data || []) })
    })
  }, [abierto, que]) // eslint-disable-line react-hooks/exhaustive-deps
  function irMapa(t: 'objetivo' | 'test', id: string) {
    setYendo(id); setTimeout(() => router.push(`/torno/mapa/${t}/${id}`), 360)
  }
  const [ejs, setEjs] = useState<any[] | null>(null)
  // Nombre del principal de cada variante, para escribirla como en la biblioteca.
  const nomPorId = new Map<string, string>((ejs || []).map((x: any) => [x.id, x.nombre]))
  const principalDe = (x: any) => nomPorId.get(x.portada_id) || ''
  const [soloIncompletos, setSoloIncompletos] = useState(false)
  // Por completar: qué falta (vacío = cualquier cosa).
  const [faltaFiltro, setFaltaFiltro] = useState<string[]>([])
  // Elegir varios: para completarlos seguidos o ponerles algo en común.
  const [modoSel, setModoSel] = useState(false)
  const [selec, setSelec] = useState<string[]>([])
  // La familia desplegada en la lista: sus variantes salen justo detrás de la principal.
  const [familiaAbierta, setFamiliaAbierta] = useState<string | null>(null)
  /* POR FAMILIAS: los ejercicios agrupados por su familia (etiqueta), para ver de un
     vistazo qué hay en cada una y qué queda sin familia o mal puesto. */
  const [familias, setFamilias] = useState<any[]>([])
  const [porFamilias, setPorFamilias] = useState(false)
  // Al entrar en un ejercicio y volver, sigue en «Por familias» (y con la lista abierta):
  // se recuerda en esta pestaña del navegador.
  useEffect(() => { try {
    if (sessionStorage.getItem('torno-familias') === '1') { setPorFamilias(true); setAbierto(true) }
    // En práctica no se recupera la búsqueda de antes: sería de la biblioteca de verdad.
    const b = enModoPractica() ? '' : sessionStorage.getItem('torno-busca'); if (b) { setBusca(b); setAbierto(true) }
    if (Number(sessionStorage.getItem('torno-scroll') || 0) > 0) setAbierto(true)
    /* VUELTA DE «¿CON QUÉ LO MONTAMOS?» (?elegir=…): hay que traer a la gente para abrir
       su panel de ciclo o sesión. Antes se traía solo porque se recuperaba la búsqueda
       guardada; en práctica (y sin búsqueda) no se traía, el panel no salía y te dejaba
       en el buscador. */
    if (new URLSearchParams(window.location.search).get('elegir')) { setQue('pacientes'); setAbierto(true) }
  } catch {} }, [])
  /* AL VOLVER DE UN EJERCICIO, A LA MISMA ALTURA: cuando ya están cargados los ejercicios
     (y las familias, si se ven por familias) se baja a donde estaba, una sola vez. */
  const [alturaPuesta, setAlturaPuesta] = useState(false)
  useEffect(() => {
    if (alturaPuesta || !ejs || (porFamilias && !familias.length)) return
    setAlturaPuesta(true)
    let y = 0; try { y = Number(sessionStorage.getItem('torno-scroll') || 0); sessionStorage.removeItem('torno-scroll') } catch {}
    if (y <= 0) return
    // Varias veces durante el primer segundo: la página se abre con animación y las
    // tarjetas van ocupando sitio, y un solo intento se quedaba arriba. Si tocas la
    // rueda o la pantalla, se deja de insistir.
    let parar = false
    const quieto = () => { parar = true }
    window.addEventListener('wheel', quieto, { once: true, capture: true }); window.addEventListener('touchstart', quieto, { once: true, capture: true })
    ;[50, 250, 500, 800, 1200].forEach(ms => setTimeout(() => { if (!parar) desplazador().scrollTop = y }, ms))
    setTimeout(() => { window.removeEventListener('wheel', quieto, true); window.removeEventListener('touchstart', quieto, true) }, 1300)
  }, [ejs, familias, porFamilias, alturaPuesta])
  useEffect(() => { try { sessionStorage.setItem('torno-familias', porFamilias ? '1' : '0') } catch {} }, [porFamilias])
  useEffect(() => { if (!familias.length) supabase.from('etiquetas').select('id,nombre').eq('categoria', 'familia').then(({ data }) => setFamilias((data || []).sort((a: any, b: any) => (a.nombre || '').localeCompare(b.nombre || '', 'es')))) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // A quien se va. La ficha no aparece de golpe: la tarjeta se acerca y el
  // resto se apaga, asi que el salto se lee como entrar y no como un corte.
  const [yendo, setYendo] = useState<string | null>(null)
  // EL PANEL DEL NOMBRE: qué se le prepara. Ciclo (y cómo avanza) o una sesión.
  const [panel, setPanel] = useState<Fila | null>(null)
  const [tipo, setTipo] = useState<'ciclo' | 'sesion' | null>(null)
  const [prog, setProg] = useState<string>('objetivos')
  const [fin, setFin] = useState('')
  function empezar() {
    if (!panel || !tipo) return
    avisarGuia('torno-empezar')
    const q = new URLSearchParams({ modo: tipo })
    if (tipo === 'ciclo') { q.set('prog', prog); if (prog === 'fecha_fin' && fin) q.set('fin', fin) }
    setYendo(panel.id)
    // Ya se eligió "de la biblioteca" antes (en origen): de aquí, directo al montaje.
    setTimeout(() => router.push(`/torno/${panel.id}?${q.toString()}`), 360)
  }
  // ORDEN NUEVO: paciente → ¿con qué lo montamos? (biblioteca o mapa de calor) → y solo en la
  // biblioteca, ciclo o sesión. En el mapa de calor eso lo deciden sus citas y sus fases.
  function irOrigen(f: Fila) {
    avisarGuia('torno-paciente')
    setYendo(f.id)
    // Directo al mapa de calor: desde allí se pasa al torno y a la lista con el botón de vistas.
    setTimeout(() => router.push(`/torno/${f.id}/calor`), 360)
  }
  // Vuelta desde origen eligiendo la biblioteca: se abre aquí el panel de ciclo o sesión.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('elegir')
    if (!id || !filas.length || panel) return
    const f = filas.find(x => x.id === id)
    // Directo a montar una sesión: ya no se pregunta «¿ciclo o sesión?» (el ciclo se pone en su ficha).
    if (f) { window.history.replaceState(null, '', '/torno'); router.push(`/torno/${f.id}?modo=sesion`) }
  }, [filas]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    supabase.from('ajustes').select('valor').eq('clave', 'clinica_logo').maybeSingle()
      .then(({ data }) => setLogo(data?.valor || ''))
  }, [])

  // Solo al abrir, y una vez.
  useEffect(() => { if (abierto && que === 'pacientes' && filas.length === 0 && cargando === false) cargar() }, [abierto, que]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!abierto || que !== 'ejercicios' || ejs) return
    recargarEjs()
  }, [abierto, que]) // eslint-disable-line react-hooks/exhaustive-deps
  const recargarEjs = () => catalogoEjercicios().then(r => setEjs(r.filas))
  /** Los ejercicios que se enseñan: buscando, todo lo que casa; por completar, todos
   *  (las variantes también se rellenan); si no, las portadas y los sueltos. */
  const listaEj = (ejs || [])
    .filter(e => busca.trim() ? contiene(e.nombre, busca) : soloIncompletos || filtroEt.length > 0 || !e.portada_id)
    .filter(casaFiltro)
    .filter(e => {
      if (!soloIncompletos) return true
      // Sin filtro elegido, "por completar" es lo de siempre (la foto no cuenta); con
      // filtros, vale cualquiera de los marcados, también "Foto propia".
      if (faltaFiltro.length === 0) return faltasAmasar(e).length > 0
      const f = faltasConFoto(e)
      return faltaFiltro.some(k => f.includes(k))
    })
    // Principal con sus variantes desplegadas justo detrás.
    .flatMap(e => familiaAbierta === e.id && !busca.trim() && !soloIncompletos
      ? [e, ...(ejs || []).filter(v => v.portada_id === e.id)] : [e])
  /** Cuántas variantes tiene cada principal (para el botón de desplegarlas). */
  const nVariantes: Record<string, number> = {}
  ;(ejs || []).forEach(e => { if (e.portada_id) nVariantes[e.portada_id] = (nVariantes[e.portada_id] || 0) + 1 })
  /** Abre su rosco. Desde una lista, la lista entera queda de cola para ir pasando al siguiente. */
  /** Lo que se desplaza no es la ventana sino la caja de contenido del diseño (.content,
   *  o .m-main en el móvil). Con window.scrollY siempre salía 0 y no volvía a su sitio. */
  const desplazador = (): HTMLElement => (document.querySelector('.content') || document.querySelector('.m-main') || document.scrollingElement || document.documentElement) as HTMLElement
  function amasar(id: string, cola?: string[], de?: DeCola) {
    if (cola && cola.length > 1) guardarCola(cola, de)
    // Se apunta dónde estaba (altura y búsqueda) para volver al mismo sitio al salir.
    try { sessionStorage.setItem('torno-scroll', String(desplazador().scrollTop)); sessionStorage.setItem('torno-busca', busca) } catch {}
    setYendo(id); setTimeout(() => router.push(`/torno/amasar/${id}${cola && cola.length > 1 ? '?cola=1' : ''}`), 360)
  }

  function abrir(c?: string) {
    if (c) setCamino(c)
    setMenu(false)
    setAbierto(true)
  }

  async function cargar() {
    setCargando(true)
    const hoy = hoyISO()
    /* MÁS RÁPIDO: antes se pedía todo una cosa detrás de otra, y además TODAS las citas de
       la historia de la clínica (miles, en tandas de mil) solo para saber desde cuándo viene
       cada uno. Ahora lo necesario va a la vez y la lista sale ya; el «viene desde hace…»
       se rellena después, sin hacer esperar. */
    // RÁPIDO (paso 96): la base de datos cuenta sesiones y citas de cada uno y lo devuelve
    // en una fila por paciente. Antes se traían todas las citas (miles) para contarlas aquí.
    const [pacs, { data: res, error: eRes }] = await Promise.all([
      pacientesAgendables('id,nombre,apellidos,nombre_clinica'),
      supabase.rpc('torno_resumen'),
    ])
    const r: Record<string, any> = {}
    if (!eRes) (res as any[] || []).forEach(x => { r[x.paciente_id] = x })
    const nSes: Record<string, number> = {}, nCitas: Record<string, number> = {}, nSin: Record<string, number> = {}
    if (eRes) {
      // Sin el SQL del paso 96: como antes.
      const [{ filas: ses }, { filas: citas }] = await Promise.all([
        traerTodo<any>((d, h) => supabase.from('sesiones').select('id,paciente_id').not('paciente_id', 'is', null).order('id').range(d, h)),
        traerTodo<any>((d, h) => supabase.from('citas').select('id,paciente_id,sesion_id').gte('fecha', hoy).neq('estado', 'cancelada').order('id').range(d, h)),
      ])
      ses.forEach((s: any) => { nSes[s.paciente_id] = (nSes[s.paciente_id] || 0) + 1 })
      citas.forEach((c: any) => {
        nCitas[c.paciente_id] = (nCitas[c.paciente_id] || 0) + 1
        if (c.sesion_id == null) nSin[c.paciente_id] = (nSin[c.paciente_id] || 0) + 1
      })
    } else Object.values(r).forEach((x: any) => { nSes[x.paciente_id] = x.sesiones; nCitas[x.paciente_id] = x.citas; nSin[x.paciente_id] = x.sin_sesion })
    const desde = (id: string) => {
      const f0 = r[id]?.primera
      const dias = f0 ? Math.floor((Date.now() - new Date(f0 + 'T12:00:00').getTime()) / 86400000) : null
      return { desdeQue: dias, reciente: dias != null && dias <= DIAS_NUEVO }
    }
    setFilas((pacs || []).map((p: any) => ({
      id: p.id,
      nombre: (p.nombre_clinica || `${p.nombre || ''} ${p.apellidos || ''}`).trim(),
      // Se busca por cualquiera de sus nombres: con nombre de clínica puesto, buscar por el
      // nombre real ("Miguel") no lo encontraba.
      busq: [p.nombre_clinica, p.nombre, p.apellidos].filter(Boolean).join(' '),
      sesiones: nSes[p.id] || 0,
      citas: nCitas[p.id] || 0,
      sinSesion: nSin[p.id] || 0,
      ...(eRes ? { desdeQue: null, reciente: false } : desde(p.id)),
    })))
    setCargando(false)
    if (!eRes) return

    // La primera cita de cada uno: dice desde cuándo viene (no hay campo que lo guarde).
    const { filas: todas } = await traerTodo<any>((d, h) =>
      supabase.from('citas').select('paciente_id,fecha').neq('estado', 'cancelada').order('fecha').range(d, h))
    const primera: Record<string, string> = {}
    todas.forEach((c: any) => {
      if (primera[c.paciente_id] == null || c.fecha < primera[c.paciente_id]) primera[c.paciente_id] = c.fecha
    })
    setFilas(fs => fs.map(f => {
      const f0 = primera[f.id]
      const dias = f0 ? Math.floor((Date.now() - new Date(f0 + 'T12:00:00').getTime()) / 86400000) : null
      return { ...f, desdeQue: dias, reciente: dias != null && dias <= DIAS_NUEVO }
    }))
  }

  const lista = filas
    .filter(f => camino === 'recientes' ? f.reciente : true)
    .filter(f => contiene(f.busq || f.nombre, busca))
    .sort((a, b) => {
      if (camino === 'recientes') return (a.desdeQue ?? 9e9) - (b.desdeQue ?? 9e9)
      if (camino === 'nombre') return a.nombre.localeCompare(b.nombre)
      if (camino === 'pocas') {
        if (a.sesiones !== b.sesiones) return a.sesiones - b.sesiones
        return a.nombre.localeCompare(b.nombre)
      }
      if (b.sinSesion !== a.sinSesion) return b.sinSesion - a.sinSesion
      if (a.sesiones !== b.sesiones) return a.sesiones - b.sesiones
      return a.nombre.localeCompare(b.nombre)
    })

  const urgentes = filas.filter(f => f.sinSesion > 0).length
  const elegido = CAMINOS.find(c => c.valor === camino)

  return (
    <div className={`torno ${yendo ? 't-yendo' : ''}`}>
      <style>{`
        .torno { background: var(--w); margin: -16px -18px; padding: 16px 18px;
                 min-height: calc(100vh - 32px); display: flex; flex-direction: column;
                 align-items: center; position: relative }
        @keyframes t-entra { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:none } }
        /* UNA GOTA QUE CAE. Cae, toca el logo, y el agua se abre en ondas.
           El logo no aparece: lo descubre el golpe del agua. */
        @keyframes t-cae { 0% { transform:translateY(-120px) scaleY(1.4); opacity:0 }
                           30% { opacity:1 } 100% { transform:translateY(0) scaleY(.5); opacity:0 } }
        @keyframes t-onda { from { transform:scale(.3); opacity:.5 } to { transform:scale(1.85); opacity:0 } }
        @keyframes t-asoma { 0% { opacity:0; transform:scale(.9) }
                             60% { opacity:1; transform:scale(1.04) }
                             100% { opacity:1; transform:scale(1) } }
        .t-gota { animation: t-cae .68s cubic-bezier(.55,.06,.68,.19) both }
        .t-onda { animation: t-onda 1.6s ease-out .66s both }
        .t-onda.b { animation-delay: .92s }
        .t-onda.c { animation-delay: 1.18s }
        .t-logo { animation: t-asoma .75s cubic-bezier(.2,.9,.3,1.2) .64s both }
        .t-fade { animation: t-entra .45s ease both }
        .t-card { transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease }
        .t-falta { display:inline-flex; align-items:center; gap:5px; padding:5px 9px; border-radius:99px; font-size:12.5px;
                   color:var(--gr); cursor:pointer; user-select:none; transition: color .15s, background .15s }
        .t-falta:hover { color:var(--gd) }
        .t-falta.on { color:var(--gd); background:#fff; box-shadow:0 2px 9px rgba(38,40,37,.12) }
        .t-card:hover { transform: translateY(-3px); box-shadow: 0 10px 22px rgba(38,40,37,.13); border-color: var(--g) }
        .t-menu-it { padding: 9px 12px; cursor: pointer; border-radius: 7px }
        .t-menu-it:hover { background: var(--bl) }
        @keyframes t-acerca { from { transform:scale(1); opacity:1 }
                              to { transform:scale(2.1); opacity:0 } }
        @keyframes t-apaga { to { opacity:0; transform:scale(.97) } }
        .t-yendo .t-card { animation: t-apaga .26s ease both }
        .t-yendo .t-cab { animation: t-apaga .26s ease both }
        .t-card.t-elegida { animation: t-acerca .42s cubic-bezier(.4,0,.2,1) both;
                            position: relative; z-index: 5; pointer-events: none }
      `}</style>

      {/* Sin nada abierto, todo vive en el centro de la pantalla. */}
      {/* CERRADO: el buscador cae EXACTAMENTE en la mitad de la pantalla y el logo
          cuelga justo encima. Centrar el bloque entero dejaba el buscador muy por
          debajo del centro, que es donde miras al entrar.
          ABIERTO: se vuelve una cabecera normal y las fichas van debajo. */}
      <div className="t-cab" style={ abierto
        ? { display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', paddingTop: 10 }
        : { position: 'absolute', top: '50%', left: 0, right: 0, padding: '0 18px' } }>

        <div style={ abierto
          ? { display: 'flex', flexDirection: 'column', alignItems: 'center' }
          : { position: 'absolute', bottom: '100%', left: 0, right: 0,
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'flex-end', paddingBottom: 48 } }>

        <div style={{ position: 'relative', width: abierto ? 130 : 'min(560px, 42vh)', height: abierto ? 130 : 'min(560px, 42vh)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'width .35s ease, height .35s ease' }}>
          <span className="t-gota" style={{ position: 'absolute', width: 16, height: 22,
            borderRadius: '50% 50% 50% 50% / 60% 60% 40% 40%', background: 'var(--gm)' }}/>
          {['', 'b', 'c'].map(k => (
            <span key={k || 'a'} className={`t-onda ${k}`} style={{ position: 'absolute',
              width: '92%', height: '92%', borderRadius: '50%', border: '1.5px solid var(--gm)' }}/>
          ))}
          <div className="t-logo" style={{ width: '82%', height: '82%', display: 'flex',
            alignItems: 'center', justifyContent: 'center' }}>
            {logo
              ? <img src={logo} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}/>
              : <span style={{ color: 'var(--g)' }}><Ic name="recuperar" size={abierto ? 54 : 190}/></span>}
          </div>
        </div>

        {abierto === false && (
          <div className="t-fade" style={{ fontSize: 17, marginTop: 16 }}>
            {que === 'pacientes' ? '¿A quién le preparamos el entreno?' : que === 'ejercicios' ? '¿Qué ejercicio amasamos?' : que === 'moldes' ? '¿Qué molde de entrenamiento miramos?' : '¿Qué objetivo o test miramos?'}
          </div>
        )}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', width: '100%',
          maxWidth: 520, margin: abierto ? '14px auto 0' : '0 auto',
          transform: abierto ? 'none' : 'translateY(-50%)', position: 'relative' }}>
          <input className="input" value={busca} data-guia="torno-buscar"
            onFocus={() => setAbierto(true)}
            onChange={e => { setBusca(e.target.value); setAbierto(true) }}
            placeholder={que === 'pacientes' ? 'Busca a alguien de la clínica…' : que === 'ejercicios' ? 'Busca un ejercicio…' : que === 'moldes' ? 'Busca un molde…' : 'Busca un objetivo o un test…'}
            style={{ flex: 1, fontSize: 14, padding: '11px 14px' }}/>
          {que === 'ejercicios' && (
            <button type="button" className={`chip-sel ${filtroEt.length ? 'on' : ''}`} onClick={() => { setVerFiltro(true); setAbierto(true) }} title="Filtrar con el cuerpo">
              Filtros{filtroEt.length ? ` · ${filtroEt.length}` : ''}</button>
          )}
          {verFiltro && todasEts.length > 0 && (
            <FiltroCuerpo etiquetas={todasEts} ejercicios={ejs || []} valor={filtroEt} onChange={setFiltroEt}
              nResultado={(ejs || []).filter(casaFiltro).length} onCerrar={() => setVerFiltro(false)}/>
          )}

          {/* GENTE O EJERCICIOS: lo que se busca. */}
          <div data-guia="torno-que" style={{ display: 'inline-flex', background: 'var(--bl)', borderRadius: 99, padding: 3, gap: 2 }}>
            {([['pacientes', 'pacientes', 'Pacientes'], ['ejercicios', 'fuerza', 'Ejercicios'], ['mapa', 'objetivo', 'Objetivos y tests'], ['moldes', 'plantillas', 'Moldes de entrenamiento']] as const).map(([v, ic, t]) => (
              <button key={v} type="button" title={t} onClick={() => { setQue(v); setMenu(false); setBusca(''); if (v === 'moldes') setAbierto(true) }}
                style={{ border: 'none', cursor: 'pointer', borderRadius: 99, padding: '7px 11px', lineHeight: 0,
                  background: que === v ? '#fff' : 'transparent', color: que === v ? 'var(--gd)' : 'var(--grl)',
                  boxShadow: que === v ? '0 1px 5px rgba(38,40,37,.15)' : 'none' }}>
                <Ic name={ic} size={15}/>
              </button>
            ))}
          </div>
          {/* Los caminos, escondidos: son atajos, no la forma normal de entrar. */}
          {que !== 'moldes' && <div style={{ position: 'relative' }}>
            <button className="btn btn-s" onClick={() => setMenu(v => v === false)}
              title="Otras formas de mirarlo" style={{ whiteSpace: 'nowrap' }}>
              <Ic name="lista" size={13}/>
            </button>
            {menu && (
              <div style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: 250,
                background: 'var(--w)', border: '1px solid var(--bd)', borderRadius: 9,
                boxShadow: '0 10px 28px rgba(38,40,37,.16)', padding: 5, zIndex: 30 }}>
                {que === 'mapa' ? (<>
                  <div className="t-menu-it" onClick={() => { setMenu(false); router.push('/torno/mapa/objetivo/nuevo') }}>
                    <div style={{ fontSize: 12.5 }}>+ Objetivo nuevo</div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>Y después, alrededor, los tests que lo evalúan</div>
                  </div>
                  <div className="t-menu-it" onClick={() => { setMenu(false); router.push('/torno/mapa/test/nuevo') }}>
                    <div style={{ fontSize: 12.5 }}>+ Test nuevo</div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>Y después, alrededor, los objetivos que evalúa</div>
                  </div>
                </>) : que === 'ejercicios' ? (<>
                  <div className="t-menu-it" onClick={() => { setMenu(false); router.push('/torno/amasar/nuevo') }}>
                    <div style={{ fontSize: 12.5 }}>+ Amasar uno nuevo</div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>Un ejercicio que aún no está en la biblioteca</div>
                  </div>
                  <div className="t-menu-it" onClick={() => { setMenu(false); router.push('/torno/animaciones') }}>
                    <div style={{ fontSize: 12.5 }}>Animaciones 3D</div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>Cuáles tienen la suya, cuáles un borrador y qué les falta a las demás</div>
                  </div>
                  <div className="t-menu-it" onClick={() => { setPorFamilias(v => !v); setSoloIncompletos(false); setMenu(false); setAbierto(true) }}>
                    <div style={{ fontSize: 12.5, color: porFamilias ? 'var(--gd)' : 'var(--n)' }}>{porFamilias ? '✓ ' : ''}Por familias</div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>Cada familia con sus ejercicios, y los que no tienen familia</div>
                  </div>
                  <div className="t-menu-it" onClick={() => { setSoloIncompletos(v => !v); setPorFamilias(false); setMenu(false); setAbierto(true) }}>
                    <div style={{ fontSize: 12.5, color: soloIncompletos ? 'var(--gd)' : 'var(--n)' }}>{soloIncompletos ? '✓ ' : ''}Por completar</div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>Los que les falta foto, etiquetas, descripción…</div>
                  </div>
                </>) : (<>{CAMINOS.map(c => (
                  <div key={c.valor} className="t-menu-it" onClick={() => abrir(c.valor)}>
                    <div style={{ fontSize: 12.5, color: camino === c.valor ? 'var(--gd)' : 'var(--n)' }}>
                      {camino === c.valor ? '✓ ' : ''}{c.nombre}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>{c.ayuda}</div>
                  </div>
                ))}
                  <div style={{ borderTop: '1px solid var(--bl)', margin: '4px 0' }}/>
                  <div className="t-menu-it" onClick={() => { setMenu(false); router.push('/torno/retos') }}>
                    <div style={{ fontSize: 12.5 }}>Retos de la app</div>
                    <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 1 }}>Planes de varias semanas que el cliente activa desde su app</div>
                  </div>
                </>)}
              </div>
            )}
          </div>}
        </div>
      </div>

      {abierto === false && <div style={{ flex: 1 }}/>}

      {/* LOS EJERCICIOS: tarjetas con su imagen; tocar una va a su rosco. */}
      {abierto && que === 'ejercicios' && (
        <div className="t-fade" style={{ width: '100%', maxWidth: 980, margin: '16px auto 40px' }}>
          {!ejs ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>Trayendo la biblioteca…</div> : (<>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 11 }}>
              <span style={{ fontSize: 11, color: 'var(--gr)' }}>
                {porFamilias ? 'Por familias' : soloIncompletos ? 'Por completar' : busca.trim() ? 'Lo que casa' : 'Principales y sueltos'}{porFamilias ? '' : ` · ${listaEj.length}`}
              </span>
              <span className={`t-falta ${modoSel ? 'on' : ''}`} onClick={() => { setModoSel(v => !v); setSelec([]) }}>
                <Ic name="ok" size={13}/> {modoSel ? 'Dejar de elegir' : 'Elegir varios'}</span>
              {modoSel && listaEj.length > 0 && (
                <span className="t-falta" onClick={() => setSelec(selec.length === listaEj.length ? [] : listaEj.map(e => e.id))}>
                  {selec.length === listaEj.length ? 'Ninguno' : 'Todos'}</span>
              )}
            </div>
            {/* QUÉ FALTA: filtra la cola. Cada uno con cuántos hay. */}
            {soloIncompletos && (
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 4, marginBottom: 16 }}>
                <span style={{ fontSize: 11, color: 'var(--grl)', marginRight: 4 }}>Le falta</span>
                {[FALTA_FOTO, ...FALTAS_AMASAR].map(f => {
                  const n = (ejs || []).filter(e => (!busca.trim() || contiene(e.nombre, busca)) && f.falta(e)).length
                  if (!n) return null
                  const on = faltaFiltro.includes(f.k)
                  // Texto con su icono, sin caja ni número (el número va al pasar el ratón):
                  // se lee como una frase, "lo que falta: etiquetas, feedbacks…".
                  return (
                    <span key={f.k} className={`t-falta ${on ? 'on' : ''}`} title={`${n} ejercicios`}
                      onClick={() => setFaltaFiltro(l => on ? l.filter(x => x !== f.k) : [...l, f.k])}>
                      <Ic name={ICONO_FALTA[f.k] || 'ok'} size={13}/> {f.t}
                    </span>
                  )
                })}
              </div>
            )}
            {porFamilias ? (() => {
              // Cada familia con sus ejercicios (tocar uno abre su rosco y la tanda es su familia).
              const q = busca.trim()
              const famDe = (e: any) => familias.find(f => (e.etiquetas || []).includes(f.id))
              const todos = (ejs || []).filter(e => !q || contiene(e.nombre, q) || contiene(famDe(e)?.nombre || '', q))
              const grupos = [...familias.map(f => ({ id: f.id, nombre: f.nombre, ejs: todos.filter(e => (e.etiquetas || []).includes(f.id)) })),
                { id: 'sin', nombre: 'Sin familia', ejs: todos.filter(e => !famDe(e)) }].filter(g => g.ejs.length)
              if (!familias.length) return <div className="muted" style={{ textAlign: 'center', padding: 24 }}>Trayendo las familias…</div>
              return <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--gr)' }}>{grupos.filter(g => g.id !== 'sin').length} familias · {grupos.find(g => g.id === 'sin')?.ejs.length || 0} sin familia</div>
                {grupos.map(g => (
                  <div key={g.id}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: g.id === 'sin' ? '#8A6410' : 'var(--n)', marginBottom: 6 }}>{g.nombre} <span style={{ fontWeight: 400, color: 'var(--grl)' }}>· {g.ejs.length}</span></div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(110px,1fr))', gap: 8 }}>
                      {g.ejs.sort((a: any, b: any) => (a.nombre || '').localeCompare(b.nombre || '', 'es')).map((e: any) => (
                        <div key={e.id} className={`t-card ${yendo === e.id ? 't-elegida' : ''}`} onClick={() => amasar(e.id, (g.id === 'sin' ? g.ejs : (ejs || []).filter((x: any) => (x.etiquetas || []).includes(g.id)).sort((a: any, b: any) => (a.nombre || '').localeCompare(b.nombre || '', 'es'))).map((x: any) => x.id), g.id === 'sin' ? undefined : 'familia')}
                          style={{ background: '#fff', borderRadius: 12, overflow: 'hidden', cursor: 'pointer', boxShadow: '0 2px 9px rgba(38,40,37,.08)' }}>
                          <ImagenEjercicio src={e.imagen_url} etiquetasEj={e.etiquetas} ejercicioId={e.id} radio={0} fondo="var(--bl)" icono={22}/>
                          <div style={{ padding: '6px 8px', fontSize: 11.5, lineHeight: 1.2 }}>{e.nombre}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            })() : <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 12 }}>
              {listaEj.map((e, i) => {
                const fs = faltasAmasar(e)
                const faltan = fs.length
                const sel = selec.includes(e.id)
                return (
                  <div key={e.id} className={`t-card t-fade ${yendo === e.id ? 't-elegida' : ''}`}
                    title={faltan ? 'Falta: ' + FALTAS_AMASAR.filter(f => fs.includes(f.k)).map(f => f.t.toLowerCase()).join(', ') : ''}
                    onClick={() => modoSel ? setSelec(l => sel ? l.filter(x => x !== e.id) : [...l, e.id])
                      : amasar(e.id, soloIncompletos ? listaEj.map(x => x.id) : undefined, 'incompletos')}
                    style={{ animationDelay: `${Math.min(i, 14) * 22}ms`, background: '#fff', borderRadius: 14, overflow: 'hidden', position: 'relative',
                      cursor: 'pointer', boxShadow: sel ? '0 0 0 2.5px var(--g), 0 6px 18px rgba(38,40,37,.14)' : '0 3px 12px rgba(38,40,37,.08)' }}>
                    {modoSel && (
                      <span style={{ position: 'absolute', top: 8, right: 8, zIndex: 2, width: 22, height: 22, borderRadius: 99,
                        background: sel ? 'var(--g)' : 'rgba(255,255,255,.9)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        boxShadow: '0 1px 5px rgba(38,40,37,.2)', fontSize: 13 }}>{sel ? '✓' : ''}</span>
                    )}
                    <ImagenEjercicio src={e.imagen_url} etiquetasEj={e.etiquetas} ejercicioId={e.id} radio={0} fondo="var(--bl)" icono={30}/>
                    <div style={{ padding: '8px 10px' }}>
                      {/* Igual que en la biblioteca: su principal encima y lo que la distingue debajo. */}
                      {/* Su familia (la etiqueta) encima y su nombre entero, igual que en la biblioteca. */}
                      {(() => { const f = familias.find(f => (e.etiquetas || []).includes(f.id)); return f && normalizar(f.nombre) !== normalizar(e.nombre) ? <div style={{ fontSize: 10.5, color: 'var(--g)', letterSpacing: .2, marginBottom: 1 }}>{f.nombre}</div> : null })()}
                      <div style={{ fontSize: 12.5, lineHeight: 1.25 }}>{e.nombre}</div>
                      {faltan > 0 && <div style={{ fontSize: 10.5, color: '#A87E2C', marginTop: 3 }}>Falta{faltan > 1 ? `n ${faltan} cosas` : ' 1 cosa'}</div>}
                      {!e.imagen_url && <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 3 }}><Ic name="camara" size={10}/> Sin foto propia</div>}
                      {!e.portada_id && nVariantes[e.id] > 0 && !busca.trim() && !soloIncompletos && (
                        <span className="t-falta" style={{ marginTop: 5, padding: '2px 8px', fontSize: 11, background: familiaAbierta === e.id ? 'var(--gl)' : 'var(--bl)' }}
                          onClick={ev => { ev.stopPropagation(); setFamiliaAbierta(familiaAbierta === e.id ? null : e.id) }}>
                          {familiaAbierta === e.id ? 'Ocultar' : 'Ver'} {nVariantes[e.id]} variante{nVariantes[e.id] > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            {listaEj.length === 0 && <div className="muted" style={{ textAlign: 'center', padding: 24 }}>Ningún ejercicio coincide.</div>}
            </>}
          </>)}
          {/* La barra y el panel van al <body> con un portal: dentro de .t-fade (que anima
              con transform) un position:fixed se pega a ese contenedor y no a la pantalla,
              así que la barra acababa al final de la lista y el panel ni se veía. */}
          {modoSel && selec.length > 0 && createPortal(
            <div style={{ position: 'fixed', left: 0, right: 0, bottom: 'calc(22px + var(--franja-practica, 0px))', display: 'flex', justifyContent: 'center', zIndex: 40, pointerEvents: 'none' }}>
              <div className="t-fade" style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 10, background: '#fff', borderRadius: 99,
                padding: '8px 10px 8px 18px', boxShadow: '0 12px 30px rgba(38,40,37,.18)' }}>
                <span style={{ fontSize: 12.5, color: 'var(--gd)' }}>{selec.length} elegido{selec.length === 1 ? '' : 's'}</span>
                <button className="btn btn-s btn-sm" onClick={() => {
                  // Al rosco de varios: el mismo que uno a uno, pero lo que se pone va a todos.
                  guardarGrupo(listaEj.map(e => e.id).filter(id => selec.includes(id)))
                  router.push('/torno/amasar/varios')
                }}>Poner en común</button>
                <button className="btn btn-p btn-sm" onClick={() => {
                  // En el orden en que se ven en la rejilla.
                  const cola = listaEj.map(e => e.id).filter(id => selec.includes(id))
                  amasar(cola[0], cola, 'elegidos')
                }}>Completar uno a uno</button>
              </div>
            </div>, document.body
          )}
          {/* Hueco al final para que la barra no tape la última fila. */}
          {modoSel && <div style={{ height: 90 }}/>}
        </div>
      )}

      {/* OBJETIVOS Y TESTS: círculos, como se ven en su mapa. Tocar uno lo abre. */}
      {abierto && que === 'mapa' && (
        <div className="t-fade" style={{ width: '100%', maxWidth: 980, margin: '16px auto 40px' }}>
          {!mapa ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>Trayendo objetivos y tests…</div> : (
            ([['objetivo', 'Objetivos', mapa.objetivos], ['test', 'Tests y cuestionarios', mapa.tests]] as const).map(([t, titulo, l]) => {
              const vis = (l as any[]).filter(x => !busca.trim() || contiene(x.nombre, busca))
              if (!vis.length) return null
              return (
                <div key={t} style={{ marginBottom: 22 }}>
                  <div style={{ fontSize: 11, color: 'var(--gr)', textAlign: 'center', marginBottom: 12 }}>{titulo} · {vis.length}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(104px,1fr))', gap: 14 }}>
                    {vis.map((x: any) => (
                      <div key={x.id} onClick={() => irMapa(t, x.id)} title={x.nombre}
                        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer',
                          opacity: yendo && yendo !== x.id ? .25 : 1, transform: yendo === x.id ? 'scale(1.12)' : 'none', transition: 'opacity .3s, transform .3s' }}>
                        <span style={{ position: 'relative', width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: '0 4px 12px rgba(38,40,37,.16)',
                          background: x.imagen_url ? 'var(--bl)' : t === 'objetivo'
                            ? 'radial-gradient(circle at 33% 28%, #fff 0%, #A8CDD1 20%, #3E7179 58%, #23474D 100%)'
                            : 'radial-gradient(circle at 33% 28%, #fff 0%, #FBF1DC 35%, #E6CF8E 100%)',
                          color: t === 'objetivo' ? '#fff' : '#7A5800', fontSize: 22, fontWeight: 500 }}>
                          {x.imagen_url ? <img src={x.imagen_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                            : t === 'objetivo' ? String(x.nombre || '?').trim().charAt(0).toUpperCase() : <Ic name={x.tipo === 'cuestionario' ? 'anamnesis' : 'test'} size={24}/>}
                        </span>
                        <div style={{ fontSize: 11.5, lineHeight: 1.25, textAlign: 'center', marginTop: 6, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{x.nombre}</div>
                        {/* Un objetivo sin test no se puede abrir ni cerrar: se avisa aquí. */}
                        <div style={{ fontSize: 10, color: x.n === 0 && t === 'objetivo' ? 'var(--amb)' : 'var(--grl)', marginTop: 1 }}>
                          {x.n === 0 ? (t === 'objetivo' ? 'sin test' : 'sin objetivo') : `${x.n} ${t === 'objetivo' ? (x.n === 1 ? 'test' : 'tests') : (x.n === 1 ? 'objetivo' : 'objetivos')}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* MOLDES DE ENTRENAMIENTO (Manu, 31 dic): la cuarta pestaña, junto a personas, ejercicios y objetivos. */}
      {abierto && que === 'moldes' && (
        <div className="t-fade" style={{ width: '100%', maxWidth: 820, margin: '16px auto 40px' }}>
          <MoldesEntreno busca={busca}/>
        </div>
      )}

      {abierto && que === 'pacientes' && (
        <div className="t-fade" style={{ width: '100%', maxWidth: 820, margin: '16px auto 40px' }}>
          {cargando
            ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>Trayendo a la gente…</div>
            : (
              <>
                <div style={{ fontSize: 11, color: 'var(--gr)', marginBottom: 11, textAlign: 'center' }}>
                  {elegido?.nombre}
                  {urgentes > 0 && ` · ${urgentes} ${urgentes === 1 ? 'tiene' : 'tienen'} citas sin preparar`}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(235px,1fr))', gap: 11 }}>
                  {lista.map((f, i) => (
                    <div key={f.id} className={`t-card t-fade ${yendo === f.id ? 't-elegida' : ''}`}
                      style={{ animationDelay: `${Math.min(i, 12) * 26}ms`,
                        background: 'var(--w)', border: '1px solid var(--bd)', borderRadius: 10,
                        padding: '13px 14px', cursor: 'pointer' }}
                      data-guia="torno-paciente" onClick={() => irOrigen(f)}>
                      <div style={{ fontSize: 14, color: 'var(--n)' }}>{f.nombre}</div>
                      {f.reciente && (
                        <div style={{ fontSize: 9, color: 'var(--gd)', fontWeight: 600, marginTop: 2 }}>
                          {f.desdeQue === 0 ? 'empieza hoy'
                            : `viene desde hace ${f.desdeQue} ${f.desdeQue === 1 ? 'día' : 'días'}`}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                        <span className={`pill ${f.sesiones > 0 ? 'pill-o on' : 'pill-soft'}`}>
                          {f.sesiones} {f.sesiones === 1 ? 'sesión' : 'sesiones'}
                        </span>
                        <span className="pill pill-soft">{f.citas} citas</span>
                      </div>
                      {f.sinSesion > 0 && (
                        <div style={{ marginTop: 7, fontSize: 11, color: '#7A5800', background: 'var(--ambl)',
                          border: '1px solid var(--amb)', borderRadius: 6, padding: '4px 8px' }}>
                          {f.sinSesion} sin preparar
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {lista.length === 0 && (
                  <div className="muted" style={{ textAlign: 'center', padding: 24 }}>Nadie con ese nombre.</div>
                )}
              </>
            )}
        </div>
      )}
      {/* EL PANEL: qué se le prepara. Flota sobre el blanco; fuera de él, se cierra. */}
      {panel && !yendo && (
        <div onClick={() => setPanel(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(255,255,255,.72)', backdropFilter: 'blur(3px)' }}>
          <div className="t-fade" onClick={e => e.stopPropagation()}
            style={{ width: 'min(520px, 92vw)', background: 'var(--w)', borderRadius: 18, padding: '22px 22px 18px',
              boxShadow: '0 24px 60px rgba(38,40,37,.18)', border: '1px solid var(--bd2)' }}>
            <div style={{ textAlign: 'center', fontSize: 18 }}>{panel.nombre}</div>
            <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--gr)', marginTop: 2 }}>¿Qué le preparamos?</div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 16 }}>
              {([['ciclo', 'Un ciclo', 'Fases con sus sesiones'], ['sesion', 'Una sesión', 'Partes y ejercicios']] as const).map(([v, n, a]) => (
                <button key={v} type="button" className="t-card" data-guia={'torno-' + v} onClick={() => setTipo(v)}
                  style={{ fontFamily: 'inherit', cursor: 'pointer', textAlign: 'center', padding: '16px 10px', borderRadius: 12,
                    background: tipo === v ? 'var(--gl)' : 'var(--w)', border: `1.5px solid ${tipo === v ? 'var(--g)' : 'var(--bd)'}` }}>
                  <div style={{ fontSize: 15, color: tipo === v ? 'var(--gd)' : 'var(--n)' }}>{n}</div>
                  <div style={{ fontSize: 11, color: 'var(--grl)', marginTop: 3 }}>{a}</div>
                </button>
              ))}
            </div>

            {/* EL CICLO PIDE CÓMO AVANZA: por objetivos, por tiempo o hasta una fecha. */}
            {tipo === 'ciclo' && (
              <div className="t-fade" style={{ marginTop: 14, display: 'grid', gap: 6 }}>
                {PROGRESIONES.map(p => (
                  <label key={p.valor} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', cursor: 'pointer', padding: '8px 10px',
                    borderRadius: 9, border: `1px solid ${prog === p.valor ? 'var(--gm)' : 'var(--bd2)'}`, background: prog === p.valor ? 'var(--gl)' : 'transparent' }}>
                    <input type="radio" checked={prog === p.valor} onChange={() => setProg(p.valor)} style={{ marginTop: 3, accentColor: 'var(--g)' }}/>
                    <span>
                      <span style={{ display: 'block', fontSize: 13 }}>{p.nombre}</span>
                      <span style={{ display: 'block', fontSize: 11, color: 'var(--grl)' }}>{p.ayuda}</span>
                    </span>
                  </label>
                ))}
                {prog === 'fecha_fin' && (
                  <input type="date" className="input" value={fin} min={hoyISO()} onChange={e => setFin(e.target.value)}/>
                )}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
              <button className="btn btn-t btn-sm" onClick={() => router.push(`/pacientes/${panel.id}?tab=entreno`)}>Ver su ficha</button>
              <div style={{ flex: 1 }}/>
              <button className="btn btn-s" onClick={() => setPanel(null)}>Cancelar</button>
              <button className="btn btn-p" data-guia="torno-empezar" disabled={!tipo || (tipo === 'ciclo' && prog === 'fecha_fin' && !fin)} onClick={empezar}>Empezar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
