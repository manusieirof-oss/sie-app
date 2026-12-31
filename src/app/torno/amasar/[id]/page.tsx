'use client'
import UsosMaterial from './UsosMaterial'
import { useEffect, useMemo, useRef, useState } from 'react'
import ElegirMedida from '@/components/ElegirMedida'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { traerTodo } from '@/lib/paginar'
import { normalizar, contiene } from '@/lib/texto'
import { CATEGORIAS_ETIQUETA, categoriaDe, nivelDe, nombreConRama, agarresDe } from '@/lib/etiquetas'
import { TIPOS_MEDIDA, subirImagenEjercicio, leerDeCola, moverAFamilia, sacarDeFamilia, crearVariante, hacerPortada, eliminarEjercicio, usosDeEjercicio, similaresA, leerCola, leerGrupo, ponerEnComun, guardarCola, faltasAmasar, FALTAS_AMASAR } from '@/lib/ejercicios'
import ImagenEjercicio, { fotoCambiada } from '@/components/ImagenEjercicio'
import IconoEtiqueta from '@/components/IconoEtiqueta'
import CuerpoEtiquetas, { enMuneco } from '@/components/CuerpoEtiquetas'
import FiltroCuerpo from '@/components/FiltroCuerpo'
import { CARGAS, VOLUMENES, partesMedida, idMedida, type Carga, type Volumen } from '@/lib/medida'
import { EditorLista } from '@/app/entrenamiento/components/BibliotecaTab'
import { EditorTrabajo, EditorAnatomia, useConfigTrabajo, trabajoDe, anatomiaDe, idsAnatomia, trabajoVacio, anatomiaVacia, type TrabajoEj, type AnatomiaEj } from '@/components/TrabajoEjercicio'
import { proponerNivel } from '@/lib/nivelEjercicio'
import dynamic from 'next/dynamic'
import { EditorAnimacion } from '@/components/MediosEjercicio'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
const AnimacionPrescrita = dynamic(() => import('@/components/AnimacionPrescrita'), { ssr: false })
import { C, R0, R1, HUECO, polar, quesito } from './geometria'
import { ejecucionesPara } from '@/lib/usarTrabajo'
import { colorEjecucion } from '@/lib/trabajo'
import CuerpoAmasar from './CuerpoAmasar'
import { avisarGuia } from '@/lib/guiaEventos'

// ---------------------------------------------------------------------------
// AMASAR · EL ROSCO
//
// La pella en el centro —su foto o, mientras no tenga, la figura de sus músculos, que
// se va formando según le pones etiquetas— y alrededor, como un rosco, todo lo que se
// le puede dar: nombre, descripción, etiquetas, cómo se mide, ejecución, feedbacks,
// foto y familia. Cada quesito se rellena de color cuando ya tiene lo suyo, así se ve
// de un vistazo qué le falta. Tocar uno lo abre al lado; el rosco se aparta sin irse.
//
// Nada se escribe hasta "Guardar". Lo nuevo se crea entonces; lo existente se actualiza.
// ---------------------------------------------------------------------------

type Clave = 'nombre' | 'descripcion' | 'etiquetas' | 'medida' | 'trabajo' | 'ejecucion' | 'feedbacks' | 'foto' | 'familia' | 'manera'
  /* Los quesitos que juntan varias cosas (cinco en vez de diez, por la pregunta que responden). */
  | 'que' | 'como' | 'prescribe'
/** Qué lleva dentro cada quesito agrupado, en el orden en que se ve. */
const DENTRO: Partial<Record<Clave, Clave[]>> = {
  que: ['nombre', 'descripcion', 'foto', 'familia'],
  como: ['ejecucion', 'feedbacks'],
  prescribe: ['medida', 'manera'],
}
/** A qué quesito pertenece cada cosa (para abrirla desde la ficha). */
const QUESITO_DE: Partial<Record<Clave, Clave>> = { nombre: 'que', descripcion: 'que', foto: 'que', familia: 'que', ejecucion: 'como', feedbacks: 'como', medida: 'prescribe', manera: 'prescribe' }
type Datos = { nombre: string, descripcion: string, video_url: string, imagen_url: string, etiquetas: string[],
  tipo_medida: string, items_ejecucion: any[], feedbacks: any[], portada_id: string | null,
  /** Qué trabaja (ver components/TrabajoEjercicio): intensidades que admite, ejecución y anatomía. */
  trabajo: TrabajoEj, anatomia: AnatomiaEj,
  /** Quesitos que vienen copiados al crear una variante y hay que confirmar ('ejecucion', 'feedbacks'). */
  por_revisar: string[]
  /** Cómo se suele hacer: series, reps o segundos, descanso, régimen y lado. Con eso sale al meterlo en una sesión. */
  por_defecto: Record<string, string>
  /** ESFUERZO Y CONTROL (1-5). `auto` = propuesto por sus etiquetas; tocado aquí, a mano. */
  nivel?: { esf?: number, ctrl?: number, auto?: boolean, mano?: boolean } | null
  /** ANIMACIÓN 3D guardada a mano (null = la automática: por su nombre o, si no, de sus etiquetas). */
  animacion?: any }

/** Los grupos de etiquetas en el orden en que se rellenan, de lo más importante a lo menos. */
const ORDEN_GRUPOS = ['musculo', 'articulacion', 'movimiento', 'posicion', 'material', 'apoyo', 'agarre', 'patron', 'plano_eje', 'patologia']

const VACIO: Datos = { nombre: '', descripcion: '', video_url: '', imagen_url: '', etiquetas: [], tipo_medida: '',
  items_ejecucion: [], feedbacks: [], portada_id: null, por_revisar: [], trabajo: trabajoVacio(), anatomia: anatomiaVacia(), por_defecto: {} }

// ---------------------------------------------------------------------------
// BORRADORES DE LA TANDA. Trabajando varios ejercicios a la vez (la tanda de "completar
// uno a uno"), se salta de uno a otro desde la columna de la izquierda SIN guardar: lo
// tocado se queda aquí, cada ejercicio con su borrador, hasta "Guardar" (ese) o
// "Guardar todo". En sessionStorage para que una recarga no los tire.
// ---------------------------------------------------------------------------
type Borrador = { d: Datos, orig: Datos }

// ---------------------------------------------------------------------------
// CAMBIAR DE EJERCICIO SIN QUE SALTE TODO. Al pasar a otro de la familia la página se
// monta de nuevo: se pedían otra vez todas las etiquetas y ejercicios, salía «Preparando
// el barro…» y el rosco entero volvía a entrar con su animación. Ahora se guarda aquí
// (en memoria, mientras no se recargue) lo ya traído y las fichas de su familia, y el
// nuevo sale al momento. Lo de la base de datos se vuelve a pedir por detrás igual.
// `vuelo`: la foto que viaja del anillo al centro mientras se cambia.
// ---------------------------------------------------------------------------
const CACHE: { ets?: any[], ejs?: any[], objetivos?: any[], filas: Record<string, any>, vuelo?: HTMLElement | null } = { filas: {} }
function datosDe(e: any): Datos {
  return { nombre: e.nombre || '', descripcion: e.descripcion || '', video_url: e.video_url || '', imagen_url: e.imagen_url || '',
    etiquetas: e.etiquetas || [], tipo_medida: e.tipo_medida || '', items_ejecucion: e.items_ejecucion || [],
    feedbacks: e.feedbacks || [], portada_id: e.portada_id || null, por_revisar: e.por_revisar || [], por_defecto: e.por_defecto || {},
    trabajo: trabajoDe(e), anatomia: anatomiaDe(e), nivel: e.nivel || null, animacion: e.animacion ?? null }
}
/** Con lo tocado y sin guardar en la tanda, si lo hay. */
function conBorrador(id: string, x: Datos): Datos {
  const b = leerBorradores()[id]
  // Un borrador de antes de existir "Qué trabaja" no lo trae: se completa con lo guardado.
  return b ? { ...x, ...b.d, trabajo: b.d.trabajo || x.trabajo, anatomia: b.d.anatomia || x.anatomia } : x
}
const guardarFilas = (l: any[] | null | undefined) => (l || []).forEach((e: any) => { if (e?.id) CACHE.filas[e.id] = e })
const CLAVE_BORR = 'amasar_borradores'
function leerBorradores(): Record<string, Borrador> {
  try { return JSON.parse(sessionStorage.getItem(CLAVE_BORR) || '{}') } catch { return {} }
}
function ponerBorrador(id: string, b: Borrador | null) {
  try {
    const t = leerBorradores()
    if (b) t[id] = b; else delete t[id]
    sessionStorage.setItem(CLAVE_BORR, JSON.stringify(t))
  } catch {}
}


export default function AmasarRosco({ params }: { params: { id: string } }) {
  const router = useRouter()
  const nuevo = params.id === 'nuevo'
  // VARIOS: el mismo rosco, pero lo que se pone en cada quesito se AÑADE a todos los
  // elegidos en el torno. d guarda lo que se va a añadir, no un ejercicio.
  const grupo = params.id === 'varios'
  const [grupoEjs, setGrupoEjs] = useState<any[]>([])
  // Tras aplicar: el panel con cómo han quedado los elegidos (si no, no se veía nada).
  const [resumenOn, setResumenOn] = useState(false)
  // Recién creado: se dice, y la pella late. Antes se quedaba igual y solo cambiaba
  // el botón de abajo, que no decía nada.
  const sp = useSearchParams()
  const recien = sp.get('creado') === '1'
  // Si ya está en memoria (se viene de otro de su familia), sale al momento.
  const filaIni = !nuevo && !grupo && CACHE.ejs ? CACHE.filas[params.id] : null
  const fluye = useRef(!!filaIni)
  const [d, setD] = useState<Datos>(() => filaIni ? conBorrador(params.id, datosDe(filaIni)) : VACIO)
  const [orig, setOrig] = useState<Datos>(() => filaIni ? datosDe(filaIni) : VACIO)
  const [ets, setEts] = useState<any[]>(() => filaIni ? CACHE.ets || [] : [])
  const cfgTrabajo = useConfigTrabajo()
  const [ejs, setEjs] = useState<any[]>(() => filaIni ? CACHE.ejs || [] : [])
  const [objetivos, setObjetivos] = useState<any[]>(() => filaIni ? CACHE.objetivos || [] : [])
  const [cargando, setCargando] = useState(!filaIni)
  const [abierto, setAbierto] = useState<Clave | null>(null)
  const [encima, setEncima] = useState<Clave | null>(null)
  const [foto, setFoto] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [buscaEt, setBuscaEt] = useState('')
  // Etiquetas: el grupo que se mira (null = lo puesto) y las que tienen abiertas sus hijas.
  const [grupoEt, setGrupoEt] = useState<string | null>(null)
  const [abiertasEt, setAbiertasEt] = useState<string[]>([])
  // Poner las etiquetas con el cuerpo en 3D (el mismo de los filtros de la Biblioteca).
  const [cuerpo3D, setCuerpo3D] = useState(false)
  const [modoFam, setModoFam] = useState<'suelto' | 'variante' | 'portada' | null>(null)
  const [buscaFam, setBuscaFam] = useState('')
  // El enlace de vídeo se abre con su icono (si ya hay uno, se ve abierto).
  const [verEnlace, setVerEnlace] = useState(false)
  // VARIOS A LA VEZ: la familia (etiqueta) que se les pone a todos. Antes se elegía un
  // «principal» del sistema viejo y el resto pasaban a ser sus variantes.
  const [famGrupo, setFamGrupo] = useState<string | null>(null)
  /** Renombrando la familia elegida (texto) o null. */
  const [renFam, setRenFam] = useState<string | null>(null)
  // Fusionar: al elegir otra familia en la lista, esta se mete entera en aquella.
  const [fusionando, setFusionando] = useState(false)
  // Nombre de la variante que se está creando desde la ficha (null = no se está creando).
  const [nombreVar, setNombreVar] = useState<string | null>(null)
  // AÑADIR A LA FAMILIA desde la ficha: null = cerrado; si no, lo que se busca.
  const [anadir, setAnadir] = useState<string | null>(null)
  // VARIAR: variantes que cambian una sola cosa (agarre, material, posición, apoyo).
  const [variar, setVariar] = useState<{ cat: string, sel: string[] } | null>(null)
  // La ficha sale para revisar lo hecho: al crear y al guardar. En cuanto se abre un
  // quesito o se cierra, se va, y no vuelve hasta el siguiente guardado (o "Ver ficha").
  const [fichaOn, setFichaOn] = useState(recien)
  // La cola de ejercicios a completar seguidos (elegidos en el torno).
  const [cola, setCola] = useState<string[]>([])
  useEffect(() => { if (sp.get('cola')) { setCola(leerCola()); setDeCola(leerDeCola()) } }, [sp])
  const [deCola, setDeCola] = useState<string>('')
  // La columna de la tanda: sus ejercicios (nombre, imagen, qué les falta).
  const [colaEjs, setColaEjs] = useState<any[]>([])
  const [pendientes, setPendientes] = useState<Record<string, Borrador>>({})
  useEffect(() => { setPendientes(leerBorradores()) }, [params.id])
  // La guía del nivel 3 espera a que se abra un ejercicio para amasarlo.
  useEffect(() => { avisarGuia('amasar-abrir') }, [params.id])
  useEffect(() => {
    if (cola.length < 2) return
    supabase.from('ejercicios').select('*').in('id', cola).then(({ data }) => {
      guardarFilas(data)
      setColaEjs(cola.map(id => (data || []).find((e: any) => e.id === id)).filter(Boolean)) })
  }, [cola.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cargando) return
    const v = CACHE.vuelo; CACHE.vuelo = null
    if (!v) return
    // Se deja terminar el viaje (0,42 s) y luego se funde con el nuevo.
    const espera = Math.max(0, 440 - (Date.now() - Number(v.dataset.t || 0)))
    setTimeout(() => { v.style.transition = 'opacity .25s ease'; v.style.opacity = '0'; setTimeout(() => v.remove(), 280) }, espera)
  }, [cargando, params.id])
  useEffect(() => { setModoFam(null); cargar() }, [params.id]) // eslint-disable-line react-hooks/exhaustive-deps
  async function cargar() {
    const [a, b, o] = await Promise.all([
      traerTodo((dd, h) => supabase.from('etiquetas').select('*').order('id').range(dd, h)),
      // Con lo que cuenta para «completo» (faltasAmasar): la rejilla de la familia lo marca.
      traerTodo((dd, h) => supabase.from('ejercicios').select('id,nombre,portada_id,etiquetas,imagen_url,descripcion,tipo_medida,items_ejecucion,feedbacks,por_revisar,trabajo,anatomia,por_defecto').order('nombre').order('id').range(dd, h)),
      supabase.from('objetivos').select('id,nombre,imagen_url,articulacion_id,etiquetas,movimientos').eq('activo', true).order('nombre'),
    ])
    setEts(a.filas); setEjs(b.filas); setObjetivos(o.data || [])
    CACHE.ets = a.filas; CACHE.ejs = b.filas; CACHE.objetivos = o.data || []
    if (grupo) {
      const ids = leerGrupo()
      const { data } = ids.length ? await supabase.from('ejercicios').select('*').in('id', ids) : { data: [] }
      // En el orden en que se eligieron.
      setGrupoEjs(ids.map(id => (data || []).find((e: any) => e.id === id)).filter(Boolean))
    } else if (!nuevo) {
      const { data: e } = await supabase.from('ejercicios').select('*').eq('id', params.id).maybeSingle()
      if (e) {
        // Si ya salió de memoria y no ha cambiado nada, no se vuelve a poner (no se pisa lo
        // que se haya empezado a tocar en ese momento).
        const yaEstaba = fluye.current && JSON.stringify(CACHE.filas[params.id]) === JSON.stringify(e)
        CACHE.filas[params.id] = e
        // Lo tocado y sin guardar en la tanda se retoma tal cual se dejó.
        if (!yaEstaba) { const x = datosDe(e); setD(conBorrador(params.id, x)); setOrig(x) }
        // Las fichas de su familia, ya traídas para el siguiente cambio.
        const famIds = new Set((a.filas || []).filter((t: any) => t.categoria === 'familia').map((t: any) => t.id))
        const fId = (e.etiquetas || []).find((x: string) => famIds.has(x))
        const faltan = fId ? (b.filas || []).filter((x: any) => (x.etiquetas || []).includes(fId) && !CACHE.filas[x.id]).map((x: any) => x.id) : []
        if (faltan.length) supabase.from('ejercicios').select('*').in('id', faltan).then(({ data }) => guardarFilas(data))
      }
    }
    // "Añadir a la familia → uno nuevo": llega con ?familia=<principal> y sale ya dentro.
    if (nuevo && sp.get('familia')) {
      set('portada_id', sp.get('familia')); setModoFam('variante')
      // Y su familia (etiqueta), que es lo que manda ahora.
      const deFam = (b.filas || []).find((x: any) => x.id === sp.get('familia'))
      const famIds = new Set((a.filas || []).filter((e: any) => e.categoria === 'familia').map((e: any) => e.id))
      const fId = (deFam?.etiquetas || []).find((x: string) => famIds.has(x))
      if (fId) setD(p => ({ ...p, etiquetas: Array.from(new Set([...p.etiquetas, fId])) }))
    }
    setCargando(false)
    if (recien) { setAviso('✓ Creado. Ya está en la biblioteca'); setTimeout(() => setAviso(''), 4000) }
  }
  const set = (k: keyof Datos, v: any) => setD(p => ({ ...p, [k]: v }))
  // Tocar una lista copiada ya es revisarla: deja de estar en amarillo.
  const setRev = (k: 'items_ejecucion' | 'feedbacks', clave: Clave, v: any) =>
    setD(p => ({ ...p, [k]: v, por_revisar: p.por_revisar.filter(x => x !== clave) }))
  const rev = (k: Clave) => d.por_revisar.includes(k)
  /* BORRAR, con la papelera discreta de arriba. Lo hecho en sala se conserva (los
     registros guardan el nombre). Si es el principal de una familia, la familia no se
     queda huérfana: su primera variante pasa a ser la principal antes de borrarlo. */
  async function borrar() {
    const usos = await usosDeEjercicio(params.id)
    const hereda = variantes[0]
    const aviso = `¿Eliminar "${d.nombre || orig.nombre}"?`
      + (usos > 0 ? `\n\nSe ha hecho ${usos} ${usos === 1 ? 'vez' : 'veces'} en sala: esos registros se guardan con su nombre, pero sin ficha.` : '\n\nNunca se ha hecho en sala.')
      + (hereda ? `\n\nSus ${variantes.length} variante${variantes.length === 1 ? '' : 's'} se quedan: "${hereda.nombre}" pasa a ser la principal.` : '')
    if (!confirm(aviso)) return
    setGuardando(true)
    if (hereda) {
      const h = await hacerPortada({ id: hereda.id, portada_id: params.id })
      if (h.ok === false) { setGuardando(false); setAviso('No se pudo: ' + h.error); return }
    }
    const r = await eliminarEjercicio(params.id)
    setGuardando(false)
    if (r.ok === false) { setAviso('No se pudo eliminar: ' + r.error); return }
    /* EN UNA TANDA (completar uno a uno) se sigue con el siguiente, no se vuelve al
       torno: se perdía la selección a mitad de trabajo. Sale de la cola y listo. */
    if (enCola) {
      const resto = cola.filter(x => x !== params.id)
      const sig = cola[iCola + 1] || cola[iCola - 1]
      guardarCola(resto, (deCola || undefined) as any)
      if (sig) { router.push(`/torno/amasar/${sig}?cola=1`); return }
    }
    /* SI ERA DE UNA FAMILIA, se queda en la familia: va a la principal (o a otra de sus
       variantes, si la borrada era la principal). Antes echaba al inicio del taller. */
    const famEt = (orig.etiquetas || []).find(t => ets.some((e: any) => e.id === t && e.categoria === 'familia'))
    const deFam = ejs.filter(x => x.id !== params.id && (
      (famEt && (x.etiquetas || []).includes(famEt)) || (orig.portada_id && (x.id === orig.portada_id || x.portada_id === orig.portada_id)) || x.portada_id === params.id))
    const destino = deFam.find(x => x.id === orig.portada_id) || deFam.find(x => x.id === hereda?.id) || deFam[0]
    if (destino) { router.push(aEj(destino.id)); return }
    router.push('/torno?que=ejercicios')
  }
  async function pasarAPrincipal() {
    if (!(await asegurarGuardado())) return
    setGuardando(true)
    const r = await hacerPortada({ id: params.id, portada_id: orig.portada_id })
    setGuardando(false)
    if (r.ok === false) { setAviso('No se pudo: ' + r.error); return }
    await cargar(); setFichaOn(true); setAviso('✓ Ahora es el principal de la familia')
  }

  // ---- Los quesitos -----------------------------------------------------------
  const nEt = d.etiquetas.length
  const variantes = ejs.filter(x => !nuevo && x.portada_id === params.id)
  const familiasEt = ets.filter((e: any) => e.categoria === 'familia').sort((a: any, b: any) => (a.nombre || '').localeCompare(b.nombre || '', 'es'))
  const famActual = familiasEt.find((f: any) => d.etiquetas.includes(f.id)) || null
  /** Una sola familia: poner una quita la que hubiera. */
  const ponerFamilia = (id: string | null) => setD(p => ({ ...p, etiquetas: [...p.etiquetas.filter(x => !familiasEt.some((f: any) => f.id === x)), ...(id ? [id] : [])] }))
  /* CADA COSA, CON SU ESTADO. Lo mismo que antes era un quesito: si está hecha, si es
     opcional y si viene copiada sin revisar. Los quesitos agrupados se calculan con esto. */
  const nTxt = (l: any[]) => l.filter(i => i.texto?.trim()).length
  type Cosa = { t: string, lleno: boolean, opcional?: boolean, rev?: boolean, sub: string }
  const COSAS: Partial<Record<Clave, Cosa>> = grupo ? {
    etiquetas: { t: 'Etiquetas', lleno: nEt > 0, sub: nEt ? `+${nEt} a todos` : 'Nada' },
    medida: { t: 'Cómo se mide', lleno: !!d.tipo_medida, sub: TIPOS_MEDIDA.find(m => m.id === d.tipo_medida)?.nombre || 'No cambiar' },
    ejecucion: { t: 'Qué se mira', lleno: nTxt(d.items_ejecucion) > 0, sub: nTxt(d.items_ejecucion) ? `+${nTxt(d.items_ejecucion)} a todos` : 'Nada' },
    feedbacks: { t: 'Qué se le dice', lleno: nTxt(d.feedbacks) > 0, sub: nTxt(d.feedbacks) ? `+${nTxt(d.feedbacks)} a todos` : 'Nada' },
    familia: { t: 'Familia', lleno: !!famGrupo, sub: famGrupo ? (ets.find((e: any) => e.id === famGrupo)?.nombre || 'Familia') : 'No cambiar' },
  } : {
    nombre: { t: 'Nombre', lleno: !!d.nombre.trim(), sub: d.nombre || 'Sin nombre' },
    descripcion: { t: 'Descripción', lleno: !!d.descripcion.trim(), sub: d.descripcion ? 'Escrita' : 'Vacía' },
    // OPCIONALES: no cuentan para "listo". Sin foto ya sale la figura, y suelto es un
    // estado válido; si contaran, el rosco nunca se completaría.
    foto: { t: 'Foto y vídeo', opcional: true, lleno: !!(preview || d.imagen_url), sub: preview || d.imagen_url ? 'Con foto' : 'Figura automática' },
    // LA FAMILIA ES UNA ETIQUETA (categoría Familia): una por ejercicio.
    familia: { t: 'Familia', opcional: true, lleno: !!famActual, sub: famActual ? famActual.nombre : 'Sin familia' },
    etiquetas: { t: 'Etiquetas', lleno: nEt > 0, sub: nEt ? `${nEt} puesta${nEt === 1 ? '' : 's'}` : 'Ninguna' },
    // Lo que usa el mapa de calor y el generador de sesiones: sin anatomía ni intensidades
    // el ejercicio no cuenta en ninguna zona. Puede venir en amarillo (copiado o propuesto).
    trabajo: { t: 'Qué trabaja', rev: rev('trabajo'), lleno: !rev('trabajo') && d.anatomia.acc.length > 0 && d.trabajo.int.length > 0,
      sub: rev('trabajo') ? 'Por revisar' : d.anatomia.acc.length ? `${new Set(d.anatomia.acc.map(a => a.a)).size} articulaciones · ${d.trabajo.int.length} intens.` : 'Sin poner' },
    ejecucion: { t: 'Qué se mira', rev: rev('ejecucion'), lleno: !rev('ejecucion') && d.items_ejecucion.some(i => i.texto?.trim()),
      sub: rev('ejecucion') ? 'Por revisar' : `${nTxt(d.items_ejecucion)} criterios` },
    feedbacks: { t: 'Qué se le dice', rev: rev('feedbacks'), lleno: !rev('feedbacks') && d.feedbacks.some(i => i.texto?.trim()),
      sub: rev('feedbacks') ? 'Por revisar' : `${nTxt(d.feedbacks)} frases` },
    medida: { t: 'Cómo se mide', lleno: !!d.tipo_medida, sub: TIPOS_MEDIDA.find(m => m.id === d.tipo_medida)?.nombre || 'Sin decidir' },
    // CÓMO SE SUELE HACER: opcional. Al meterlo en una sesión sale ya así (se cambia allí).
    manera: { t: 'Cómo se suele hacer', opcional: true, lleno: !!(d.por_defecto?.regimen || d.por_defecto?.lado),
      sub: [d.por_defecto?.regimen, d.por_defecto?.lado, (() => { const n = d.nivel?.mano ? d.nivel : proponerNivel(d, ets); return `esfuerzo ${n.esf} · control ${n.ctrl}` })()].filter(Boolean).join(' · ') || 'Sin poner' },
  }
  /* CINCO QUESITOS en vez de diez, cada uno una pregunta (Qué es, Etiquetas, Qué trabaja,
     Cómo se hace, Cómo se prescribe). Se llena cuando lo necesario de dentro está hecho y
     sin nada por revisar; abajo dice lo que falta. */
  const agrupado = (k: Clave, t: string, ic: string) => {
    const hijos = (DENTRO[k] || [k]).filter(h => COSAS[h])
    const nec = hijos.filter(h => !COSAS[h]!.opcional)
    const faltan = nec.filter(h => !COSAS[h]!.lleno && !COSAS[h]!.rev).map(h => COSAS[h]!.t.toLowerCase())
    const porRev = hijos.filter(h => COSAS[h]!.rev)
    return { k, t, ic, rev: porRev.length > 0, opcional: nec.length === 0, lleno: nec.length > 0 ? nec.every(h => COSAS[h]!.lleno) : hijos.some(h => COSAS[h]!.lleno),
      sub: porRev.length ? 'Por revisar' : faltan.length ? `Falta ${faltan.join(', ')}` : hijos.length === 1 ? COSAS[hijos[0]]!.sub : 'Todo hecho' }
  }
  const UNO = [
    agrupado('que', 'Qué es', 'editar'),
    agrupado('etiquetas', 'Etiquetas', 'etiqueta'),
    agrupado('trabajo', 'Qué trabaja', 'fuerza'),
    agrupado('como', 'Cómo se hace', 'ok'),
    agrupado('prescribe', 'Cómo se prescribe', 'regla'),
  ]
  // En VARIOS solo lo que se puede compartir; nombre, descripción y foto son de cada uno.
  const VARIOS = [
    agrupado('etiquetas', 'Etiquetas', 'etiqueta'),
    agrupado('como', 'Cómo se hace', 'ok'),
    agrupado('prescribe', 'Cómo se prescribe', 'regla'),
    agrupado('familia', 'Familia', 'plantillas'),
  ]
  const QUESITOS = grupo ? VARIOS : UNO
  const paso = 360 / QUESITOS.length
  const necesarios = QUESITOS.filter(q => !q.opcional)
  const llenos = necesarios.filter(q => q.lleno).length

  const cambiado = JSON.stringify(d) !== JSON.stringify(orig) || !!foto
  const repetido = useMemo(() => ejs.some(x => x.id !== params.id && normalizar(x.nombre).trim() === normalizar(d.nombre).trim()), [ejs, d.nombre, params.id])
  const puedeGuardar = !!d.nombre.trim() && !!d.tipo_medida && !repetido && cambiado && !guardando

  async function guardar() {
    setGuardando(true); setAviso('')
    const famsEn = d.etiquetas.filter(x => familiasEt.some((f: any) => f.id === x))
    const etiquetasF = famsEn.length > 1 ? d.etiquetas.filter(x => !famsEn.slice(0, -1).includes(x)) : d.etiquetas
    const fila: any = { nombre: d.nombre.trim(), descripcion: d.descripcion, video_url: d.video_url, etiquetas: etiquetasF,
      tipo_medida: d.tipo_medida, items_ejecucion: d.items_ejecucion.filter(i => i.texto?.trim()),
      feedbacks: d.feedbacks.filter(i => i.texto?.trim()), trabajo: d.trabajo, anatomia: d.anatomia }
    // Solo si ha cambiado: así guardar no depende de la columna si nunca se usó.
    if (JSON.stringify(d.por_revisar) !== JSON.stringify(orig.por_revisar)) fila.por_revisar = d.por_revisar
    /* CON LA ETIQUETA «UNILATERAL», SALE UNILATERAL. Si el ejercicio la lleva y nadie ha
       dicho cómo se suele hacer de lado, se apunta «Unilateral»: así entra en las sesiones y
       en el torno por un lado. Si luego se hace bilateral, se cambia en el torno. */
    const conUni = d.etiquetas.some(x => ets.find((e: any) => e.id === x)?.nombre === 'Unilateral')
    const porDef: Record<string, string> = conUni && !d.por_defecto?.lado ? { ...(d.por_defecto || {}), lado: 'Unilateral' } : (d.por_defecto || {})
    // Igual con «cómo se suele hacer»: solo si se tocó (así no depende de la columna si nunca se usa).
    if (JSON.stringify(porDef) !== JSON.stringify(orig.por_defecto || {})) fila.por_defecto = Object.fromEntries(Object.entries(porDef).filter(([k, v]) => (k === 'regimen' || k === 'lado' || k === 'especifico') && String(v || '').trim()))
    // Esfuerzo y control: tocado a mano, queda así; si no, el propuesto por sus etiquetas
    // (un ejercicio nuevo ya sale con el suyo, y se recalcula al cambiar sus etiquetas).
    const nivelF = d.nivel?.mano ? { esf: d.nivel.esf, ctrl: d.nivel.ctrl, mano: true } : { ...proponerNivel({ ...d, etiquetas: etiquetasF }, ets), auto: true }
    if (JSON.stringify(nivelF) !== JSON.stringify(orig.nivel || null)) fila.nivel = nivelF
    // La animación 3D: solo si se tocó (null = automática).
    if (JSON.stringify(d.animacion ?? null) !== JSON.stringify(orig.animacion ?? null)) fila.animacion = d.animacion ?? null
    // Quitar la foto (vuelve la figura automática): antes no se guardaba nunca.
    if (!foto && !d.imagen_url && orig.imagen_url) fila.imagen_url = ''
    if (fila.imagen_url === '') fotoCambiada(params.id, null)
    let id = params.id
    if (nuevo) {
      const { data, error } = await supabase.from('ejercicios')
        .insert({ ...fila, imagen_url: '', variantes: [], portada_id: d.portada_id }).select('id').single()
      if (error || !data) { setGuardando(false); setAviso('No se ha guardado: ' + (error?.message || '')); return false }
      id = data.id
    } else {
      const { error } = await supabase.from('ejercicios').update(fila).eq('id', id)
      if (error) { setGuardando(false); setAviso('No se ha guardado: ' + error.message); return false }
      avisarGuia('amasar-guardar')
      // La familia, por sus funciones: si tenía variantes, se mueven con él.
      if (d.portada_id !== orig.portada_id) {
        const r = d.portada_id ? await moverAFamilia(id, { id: d.portada_id }) : await sacarDeFamilia(id)
        if (r.ok === false) setAviso('Guardado, pero la familia no: ' + r.error)
      }
    }
    let vectorizada = false, urlNueva: string | null = null
    if (foto) {
      const r = await subirImagenEjercicio(id, foto)
      if (r.ok === false) setAviso('Guardado, pero la foto no: ' + r.error)
      else {
        await supabase.from('ejercicios').update({ imagen_url: r.url }).eq('id', id)
        urlNueva = r.url
        fotoCambiada(id, r.url)
        if ('vector' in r && r.vector) vectorizada = true
      }
    }
    // LO GUARDADO SE VE YA en la familia y en la tanda: la lista se corrige aquí mismo,
    // sin esperar a la recarga entera de todos los ejercicios, que tarda.
    setEjs(prev => prev.map(x => x.id === id ? { ...x, nombre: fila.nombre, etiquetas: fila.etiquetas, portada_id: d.portada_id,
      imagen_url: urlNueva ?? (fila.imagen_url !== undefined ? fila.imagen_url : x.imagen_url) } : x))
    if (urlNueva) setD(p => ({ ...p, imagen_url: urlNueva! }))
    setColaEjs(prev => prev.map((x: any) => x.id === id ? { ...x, nombre: fila.nombre, imagen_url: urlNueva ?? x.imagen_url } : x))
    setGuardando(false); setFoto(null)
    if (!nuevo) { ponerBorrador(id, null); setPendientes(leerBorradores()) }
    if (nuevo) { recienGuardado.current = true; router.replace(aEj(id, true)); return true }
    const msg = vectorizada ? '✓ Amasado · dibujo pasado a SVG' : '✓ Amasado'
    cargar(); setFichaOn(true); setAviso(msg)
    setTimeout(() => setAviso(a => a === msg ? '' : a), 3000)
    return true
  }

  /* NADA SE PIERDE AL SALIR. Ir a otro ejercicio, sacar una variante o volver al torno
     con cambios sin guardar los tiraba sin avisar: se rellenaba el ejercicio, se iba a
     "Principal de una familia" → variante, y el original se quedaba como estaba en la
     base y la variante salía vacía. Ahora se guarda antes; si aún no se puede guardar
     (falta nombre o cómo se mide), se pregunta. */
  async function asegurarGuardado(): Promise<boolean> { return (await guardarOSalir()) !== 'no' }
  /** 'igual' sin cambios o guardado; 'descartar' si el usuario acepta perderlos; 'no' si se queda. */
  async function guardarOSalir(): Promise<'igual' | 'descartar' | 'no'> {
    if (!cambiado) return 'igual'
    if (puedeGuardar && !nuevo) return (await guardar()) ? 'igual' : 'no'
    return confirm('Hay cambios sin guardar' + (!d.nombre.trim() ? ' (falta el nombre)' : !d.tipo_medida ? ' (falta cómo se mide)' : '') + '. ¿Salir y perderlos?') ? 'descartar' : 'no'
  }
  const ir = async (url: string) => { if (await asegurarGuardado()) router.push(url) }
  /**
   * DE UN EJERCICIO A OTRO, FLUYENDO. La foto del anillo se copia encima de todo y viaja
   * hasta el centro creciendo; el resto se queda quieto. Al llegar el nuevo, se funde.
   */
  async function volarA(el: HTMLElement, id: string) {
    if (!(await asegurarGuardado())) return
    const foto = el.firstElementChild as HTMLElement | null
    const centro = document.querySelector('.am-centro') as HTMLElement | null
    if (foto && centro) {
      const a = foto.getBoundingClientRect(), b = centro.getBoundingClientRect()
      const v = foto.cloneNode(true) as HTMLElement
      Object.assign(v.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px',
        margin: '0', zIndex: '60', pointerEvents: 'none', outline: 'none', borderRadius: '12px', overflow: 'hidden', background: '#fff',
        transition: 'all .42s cubic-bezier(.3,.8,.3,1)' })
      v.dataset.t = String(Date.now())
      document.body.appendChild(v)
      CACHE.vuelo?.remove(); CACHE.vuelo = v
      requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(v.style, {
        left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', borderRadius: '50%' })))
      // Por si algo falla y no llega a montarse el nuevo, que no se quede pegada.
      setTimeout(() => { if (CACHE.vuelo === v) { v.remove(); CACHE.vuelo = null } }, 4000)
    }
    router.push(aEj(id))
  }
  /* LA TANDA NO SE PIERDE. Desde un ejercicio de la cola se puede ir a su variante, a
     uno de su familia o a un parecido; antes eso soltaba la cola y había que volver a
     elegirlos todos. Ahora la cola viaja con la URL y "desde" dice a cuál volver. */
  const desdeTanda = sp.get('desde')
  function aEj(id: string, creado = false) {
    const q = new URLSearchParams()
    if (creado) q.set('creado', '1')
    if (cola.length > 1) { q.set('cola', '1'); const vuelta = cola.includes(params.id) ? params.id : desdeTanda; if (vuelta) q.set('desde', vuelta) }
    const t = q.toString()
    return `/torno/amasar/${id}${t ? '?' + t : ''}`
  }
  // Y si se cierra la pestaña o se recarga, el navegador avisa.
  // Recién guardado no hay nada que perder: si Next recarga la página entera al ir al
  // ejercicio nuevo (pasa tras subir una versión nueva de SIE), que no pregunte.
  const recienGuardado = useRef(false)
  useEffect(() => { recienGuardado.current = false }, [params.id])
  useEffect(() => {
    if (!cambiado && Object.keys(pendientes).length === 0) return
    const f = (e: BeforeUnloadEvent) => { if (recienGuardado.current) return; e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [cambiado, pendientes])

  // ---- Etiquetas: raíces por categoría, sus hijas al abrir ----------------------
  const porCat = useMemo(() => {
    const m: Record<string, any[]> = {}
    ets.filter(e => !e.padre_id).forEach(e => { const c = categoriaDe(ets, e); (m[c] = m[c] || []).push(e) })
    Object.values(m).forEach(l => l.sort((a, b) => a.nombre.localeCompare(b.nombre)))
    return m
  }, [ets])
  /** Etiquetas que usan los objetivos para sugerirse (articulación, etiquetas, específicos). */
  const usadasObj = useMemo(() => {
    const s = new Set<string>()
    objetivos.forEach((o: any) => [o.articulacion_id, ...(o.etiquetas || []), ...(o.movimientos || [])].forEach((id: any) => { if (id) s.add(String(id)) }))
    // La raíz también, para que se vea desde fuera que dentro hay algo que importa.
    Array.from(s).forEach(id => { let e = ets.find(x => x.id === id); while (e?.padre_id) { s.add(e.padre_id); e = ets.find(x => x.id === e.padre_id) } })
    return s
  }, [objetivos, ets])
  const IMPORTA: Record<string, string> = { musculo: 'Dibuja la figura · sugiere objetivos', articulacion: 'Sugiere objetivos', movimiento: 'Sugiere objetivos',
    posicion: 'Dibuja la postura', material: 'Sale en la imagen' }
  const hijas = (id: string) => ets.filter(e => e.padre_id === id).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const togEt = (id: string) => set('etiquetas', d.etiquetas.includes(id) ? d.etiquetas.filter(x => x !== id) : [...d.etiquetas, id])
  const chipEt = (e: any, conRama = false) => {
    const on = d.etiquetas.includes(e.id)
    return (
      <button key={e.id} type="button" className={`chip-sel ${on ? 'on' : ''}`} onClick={() => togEt(e.id)}
        title={usadasObj.has(e.id) ? 'La usan los objetivos para sugerirse' : undefined}
        style={{ fontSize: 12.5, padding: '5px 11px', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        {usadasObj.has(e.id) && <span style={{ width: 6, height: 6, borderRadius: 99, background: on ? '#fff' : '#D4A24E', flexShrink: 0 }}/>}
        <IconoEtiqueta etiquetas={ets} et={e} size={17}/>
        {conRama ? nombreConRama(ets, e) : e.nombre}
      </button>
    )
  }

  /* UN QUESITO AGRUPADO POR DENTRO: sus cosas una debajo de otra, siempre en el mismo
     orden, cada una con su título y su estado (✓ hecho, vacío, opcional o por revisar). */
  function editor(k: Clave) {
    const hijos = (DENTRO[k] || []).filter(h => COSAS[h])
    if (hijos.length) return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {hijos.map(h => { const c = COSAS[h]!
          return (
            <section key={h}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid var(--bl)' }}>
                <b style={{ flex: 1, fontSize: 13.5, fontWeight: 600, color: 'var(--n)' }}>{c.t}</b>
                <span style={{ fontSize: 11, padding: '2px 9px', borderRadius: 99,
                  background: c.rev ? '#FBF1D3' : c.lleno ? 'var(--gl)' : 'var(--bl)', color: c.rev ? '#8A6410' : c.lleno ? 'var(--gd)' : 'var(--grl)' }}>
                  {c.rev ? 'Por revisar' : c.lleno ? '✓ Hecho' : c.opcional ? 'Opcional' : 'Vacío'}</span>
              </div>
              {c.rev && (h === 'ejecucion' || h === 'feedbacks') && (
                <div style={{ background: '#FBF1D3', borderRadius: 12, padding: '8px 10px', marginBottom: 10, fontSize: 12.5, color: '#6E5010' }}>
                  Viene copiado del ejercicio del que salió. Cambia lo que no valga, o:
                  <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                    <button className="btn btn-p btn-sm" onClick={() => set('por_revisar', d.por_revisar.filter((x: any) => x !== h))}>Sí, vale</button>
                    <button className="btn btn-t btn-sm" onClick={() => setRev(h === 'ejecucion' ? 'items_ejecucion' : 'feedbacks', h, [])}>Empezar de cero</button>
                  </div>
                </div>
              )}
              {editorDe(h)}
            </section>
          ) })}
      </div>
    )
    return editorDe(k)
  }

  function editorDe(k: Clave) {
    if (grupo && k === 'familia') {
      const qf = normalizar(buscaFam).trim()
      const lista = familiasEt.filter((f: any) => !qf || contiene(f.nombre, buscaFam)).slice(0, 40)
      return (<>
        <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 10 }}>Elige su familia: se les pone a todos (y se quita la que tuvieran).</div>
        <input className="input" value={buscaFam} onChange={e => setBuscaFam(e.target.value)} placeholder="Buscar familia"/>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8, maxHeight: 220, overflow: 'auto' }}>
          {lista.map((f: any) => <button key={f.id} type="button" className={'chip-sel' + (famGrupo === f.id ? ' on' : '')} style={{ textTransform: 'none', letterSpacing: 0 }}
            onClick={() => setFamGrupo(famGrupo === f.id ? null : f.id)}>{f.nombre}</button>)}
        </div>
      </>)
    }
    switch (k) {
      case 'nombre': return (<>
        <input className="input" autoFocus value={d.nombre} onChange={e => set('nombre', e.target.value)}
          placeholder="Ej. Sentadilla búlgara con mancuernas" style={{ fontSize: 16, padding: '12px 14px' }}/>
        {repetido && <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 6 }}>Ya hay un ejercicio con ese nombre.</div>}
      </>)
      case 'descripcion': return (
        <textarea className="input" value={d.descripcion} onChange={e => set('descripcion', e.target.value)}
          placeholder="Cómo se hace, paso a paso" style={{ minHeight: 180, fontSize: 13.5, lineHeight: 1.5 }}/>
      )
      case 'etiquetas': {
        /* DOS ZONAS. A la izquierda los grupos, de lo más importante a lo menos, con cuántas
           lleva puestas cada uno (es el resumen y a la vez el filtro); a la derecha, solo las
           del grupo tocado. «Ir por pasos» los recorre en orden con «Siguiente». Familia no
           sale: tiene su propio quesito. */
        const q = buscaEt.trim()
        const encontradas = q ? ets.filter(e => categoriaDe(ets, e) !== 'familia' && contiene(nombreConRama(ets, e), q)).slice(0, 30) : []
        const iPaso = grupoEt ? ORDEN_GRUPOS.indexOf(grupoEt) : -1
        const labelDe = (k: string) => CATEGORIAS_ETIQUETA.find(c => c.key === k)?.label || k
        // Lo puesto, sin repetir: si está «Cadera › Coxofemoral» no sale también «Cadera».
        const puestas = d.etiquetas.map(id => ets.find(e => e.id === id)).filter(Boolean)
        const esAncestro = (a: any, b: any) => { let x = b; const v = new Set(); while (x?.padre_id && !v.has(x.id)) { v.add(x.id); if (x.padre_id === a.id) return true; x = ets.find(e => e.id === x.padre_id) } return false }
        const visibles = puestas.filter((e: any) => !puestas.some((o: any) => o.id !== e.id && esAncestro(e, o)))
        const deGrupo = (k: string) => visibles.filter((e: any) => categoriaDe(ets, e) === k)
        // Las hijas de una raíz, ordenadas por su rama: cada subetiqueta justo detrás de su madre.
        const descendientes = (id: string) => {
          const out: any[] = []
          const bajar = (pid: string, nivel: number) => ets.filter(e => e.padre_id === pid).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
            .forEach(e => { out.push({ e, nivel }); bajar(e.id, nivel + 1) })
          bajar(id, 0)
          return out
        }
        const alternar = (id: string) => setAbiertasEt(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id])
        /** Un renglón de la lista: marca, icono, nombre y, si tiene, el desplegable. */
        const filaEt = (e: any, nivel: number, extra: any) => {
          const on = d.etiquetas.includes(e.id)
          return (
            <div onClick={() => togEt(e.id)} title={usadasObj.has(e.id) ? 'La usan los objetivos para sugerirse' : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '5px 8px', borderRadius: 9, cursor: 'pointer',
                fontSize: nivel ? 12.5 : 13.5, background: on ? 'var(--gl)' : 'transparent', color: on ? 'var(--gd)' : 'var(--n)', fontWeight: on ? 600 : 400 }}>
              <span style={{ width: 15, height: 15, borderRadius: 5, flexShrink: 0, border: `1.5px solid ${on ? 'var(--g)' : 'var(--bd)'}`,
                background: on ? 'var(--g)' : '#fff', color: '#fff', fontSize: 10, display: 'grid', placeItems: 'center' }}>{on ? '✓' : ''}</span>
              <IconoEtiqueta etiquetas={ets} et={e} size={17}/>
              <span style={{ minWidth: 0 }}>{e.nombre}</span>
              {usadasObj.has(e.id) && <span style={{ width: 6, height: 6, borderRadius: 99, background: '#D4A24E', flexShrink: 0 }}/>}
              {extra}
            </div>
          )
        }
        const btnGrupo = (k: string | null, txt: string, n: number) => (
          <button key={k || 'puestas'} type="button" onClick={() => { setGrupoEt(k); setBuscaEt('') }}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, width: '100%', textAlign: 'left',
              border: 'none', borderRadius: 10, padding: '7px 10px', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5,
              background: grupoEt === k && !q ? 'var(--g)' : 'transparent', color: grupoEt === k && !q ? '#fff' : 'var(--n)' }}>
            <span>{txt}</span>
            <span style={{ fontSize: 11, opacity: n ? 1 : .45 }}>{n || '–'}</span>
          </button>
        )
        return (
          <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 14, alignItems: 'start' }}>
            {/* IZQUIERDA: los grupos */}
            <div style={{ display: 'grid', gap: 2, position: 'sticky', top: 0, background: 'var(--bl)', borderRadius: 14, padding: 6 }}>
              {btnGrupo(null, 'Puestas', visibles.filter((e: any) => categoriaDe(ets, e) !== 'familia').length)}
              <div style={{ height: 1, background: 'var(--bd)', margin: '4px 6px' }}/>
              {ORDEN_GRUPOS.map(k => btnGrupo(k, labelDe(k), deGrupo(k).length))}
            </div>

            {/* DERECHA: lo del grupo elegido */}
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input className="input" value={buscaEt} onChange={e => setBuscaEt(e.target.value)} placeholder="Buscar etiqueta…" style={{ flex: 1 }}/>
                <button type="button" className="chip-sel" onClick={() => setCuerpo3D(true)} title="Poner las etiquetas con el cuerpo en 3D">Cuerpo 3D</button>
              </div>
              {cuerpo3D && <FiltroCuerpo etiquetas={ets} ejercicios={ejs} valor={d.etiquetas} onChange={v => set('etiquetas', v)}
                titulo="Etiquetas del ejercicio" textoCerrar="Hecho" onCerrar={() => setCuerpo3D(false)}/>}
              {q ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>{encontradas.map(e => chipEt(e, true))}</div>
              ) : !grupoEt ? (<>
                {/* LO PUESTO, por grupo y en el mismo orden */}
                {visibles.length === 0 && <div className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>Todavía no tiene etiquetas.</div>}
                <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
                  {ORDEN_GRUPOS.map(k => {
                    const l = deGrupo(k); if (!l.length) return null
                    return (
                      <div key={k}>
                        <div className="et-mini" style={{ marginBottom: 4, cursor: 'pointer' }} onClick={() => setGrupoEt(k)}>{labelDe(k)}</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {l.map((e: any) => <span key={e.id} className="chip-sel on" style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }} onClick={() => togEt(e.id)}>
                            <IconoEtiqueta etiquetas={ets} et={e} size={16}/>{nombreConRama(ets, e)} ✕</span>)}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <button type="button" className="btn btn-p btn-sm" onClick={() => setGrupoEt(ORDEN_GRUPOS[0])}>Ir por pasos ›</button>
              </>) : (<>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--n)' }}>{labelDe(grupoEt)}</span>
                  <span style={{ fontSize: 11, color: 'var(--grl)' }}>Paso {iPaso + 1} de {ORDEN_GRUPOS.length}</span>
                  {IMPORTA[grupoEt] && <span style={{ fontSize: 10.5, color: '#A87E2C' }}>{IMPORTA[grupoEt]}</span>}
                </div>
                {/* MÚSCULO Y ARTICULACIÓN, EN EL MUÑECO: cada una junto a su zona. */}
                {(grupoEt === 'musculo' || grupoEt === 'articulacion') && (
                  <CuerpoEtiquetas etiquetas={ets} cat={grupoEt} valor={d.etiquetas} onToggle={togEt} fila={(e, n) => filaEt(e, n, null)}/>
                )}
                {(grupoEt === 'musculo' || grupoEt === 'articulacion') && (porCat[grupoEt] || []).some(r => !enMuneco(grupoEt, r.nombre)) && (
                  <div className="et-mini" style={{ marginBottom: 6 }}>Las que no están en el muñeco</div>
                )}
                {/* EN COLUMNAS, UNA POR RENGLÓN: se lee de arriba abajo como una lista, no apiladas.
                    Las hijas, debajo de su madre y metidas hacia dentro, en la misma columna. */}
                <div style={{ columns: '3 170px', columnGap: 14 }}>
                  {(porCat[grupoEt] || []).filter(r => !enMuneco(grupoEt, r.nombre)).map(r => {
                    const n = hijas(r.id).length, ab = abiertasEt.includes(r.id)
                    return (
                      <div key={r.id} style={{ breakInside: 'avoid', marginBottom: 2 }}>
                        {filaEt(r, 0, n > 0 ? <button type="button" onClick={ev => { ev.stopPropagation(); alternar(r.id) }} title={ab ? 'Cerrar' : 'Ver sus subetiquetas'}
                          style={{ border: 'none', background: 'none', color: 'var(--g)', cursor: 'pointer', fontSize: 11, padding: '0 2px', marginLeft: 'auto', flexShrink: 0 }}>{ab ? '▴' : `${n}▾`}</button> : null)}
                        {ab && <div style={{ marginLeft: 10, paddingLeft: 6, borderLeft: '2px solid var(--gl)' }}>
                          {descendientes(r.id).map(({ e, nivel }) => <div key={e.id} style={{ marginLeft: nivel * 10 }}>{filaEt(e, nivel + 1, null)}</div>)}
                        </div>}
                      </div>
                    )
                  })}
                </div>
                {!(porCat[grupoEt] || []).length && <span className="muted" style={{ fontSize: 12.5 }}>No hay etiquetas en este grupo.</span>}
                <div style={{ display: 'flex', gap: 8, marginTop: 16, alignItems: 'center' }}>
                  <button type="button" className="btn btn-s btn-sm" onClick={() => setGrupoEt(iPaso > 0 ? ORDEN_GRUPOS[iPaso - 1] : null)}>‹</button>
                  {iPaso < ORDEN_GRUPOS.length - 1
                    ? <button type="button" className="btn btn-p btn-sm" onClick={() => setGrupoEt(ORDEN_GRUPOS[iPaso + 1])}>Siguiente: {labelDe(ORDEN_GRUPOS[iPaso + 1])} ›</button>
                    : <button type="button" className="btn btn-p btn-sm" onClick={() => setGrupoEt(null)}>Ver lo puesto ✓</button>}
                </div>
              </>)}
              <div style={{ fontSize: 11, color: 'var(--grl)', marginTop: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: 99, background: '#D4A24E' }}/> la usan los objetivos
              </div>
            </div>
          </div>
        )
      }
      case 'medida': {
        // CARGA × VOLUMEN (lib/medida), el mismo selector que en el taller.
        return (<>
          {grupo && (
            <span className={`chip-sel ${!d.tipo_medida ? 'on' : ''}`} style={{ fontSize: 12, marginBottom: 12, display: 'inline-block' }}
              onClick={() => set('tipo_medida', '')}>No cambiar</span>
          )}
          <ElegirMedida tipo={d.tipo_medida} onCambio={t => set('tipo_medida', t)}/>
        </>)
      }
      // Solo los criterios, sin objetivos por criterio (de momento): era demasiado aquí.
      // Los que ya tenían objetivos los conservan (EditorLista solo toca el texto).
      case 'trabajo': return (<>
        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Intensidades que admite y ejecución</div>
        <EditorTrabajo valor={d.trabajo} cfg={cfgTrabajo} onChange={v => setD(p => ({ ...p, trabajo: v }))}/>
        <div style={{ fontSize: 12, fontWeight: 600, margin: '14px 0 6px' }}>Anatomía</div>
        {/* Lo que se quita aquí sale también de las etiquetas, y lo que se añade entra. */}
        {/* Solo lo que ya tiene en Etiquetas: articulaciones, movimientos y músculos puestos. */}
        <EditorAnatomia valor={d.anatomia} etiquetas={ets} soloDe={d.etiquetas}
          onChange={v => setD(p => { const antes = idsAnatomia(p.anatomia), ahora = idsAnatomia(v); return { ...p, anatomia: v, etiquetas: Array.from(new Set([...p.etiquetas.filter(x => !antes.includes(x) || ahora.includes(x)), ...ahora])) } })}/>
      </>)
      case 'ejecucion': return <EditorLista items={d.items_ejecucion} onChange={(v: any[]) => setRev('items_ejecucion', 'ejecucion', v)} label="Qué tiene que cumplir" placeholder="Ej. Rodilla alineada con el pie" icono="ok"/>
      case 'feedbacks': return <EditorLista items={d.feedbacks} onChange={(v: any[]) => setRev('feedbacks', 'feedbacks', v)} label="Lo que se le dice en la sala" placeholder="Ej. Rodilla hacia fuera" icono="mensaje"/>
      case 'foto': return (<>
        {/* EN ICONOS: cambiar o subir la foto, quitarla (vuelve la figura) y el enlace del vídeo. */}
        <div className="am-iconos">
          <label className="am-ico" title={preview || d.imagen_url ? 'Cambiar la foto' : 'Subir foto'}>
            <Ic name="camara" size={16}/>
            <input type="file" accept="image/*" style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; if (f) { setFoto(f); setPreview(URL.createObjectURL(f)) }; e.target.value = '' }}/>
          </label>
          {(preview || d.imagen_url) && <button type="button" className="am-ico rojo" title="Quitar la foto (vuelve la figura automática)"
            onClick={() => { if (!confirm('¿Quitar la foto que tiene ahora?')) return; setFoto(null); setPreview(''); set('imagen_url', '') }}><Ic name="papelera" size={16}/></button>}
          <button type="button" className={'am-ico' + (d.video_url || verEnlace ? ' on' : '')} title={d.video_url ? 'Enlace de vídeo: ' + d.video_url : 'Poner enlace de vídeo'}
            onClick={() => setVerEnlace(v => !v)}><Ic name="play" size={16}/></button>
        </div>
        {(verEnlace || !!d.video_url) && <input className="input" style={{ marginTop: 10 }} value={d.video_url} onChange={e => set('video_url', e.target.value)} placeholder="Enlace del vídeo · https://…"/>}
      </>)
      case 'manera': {
        const p = d.por_defecto || {}
        const ponPd = (k: string, v: string) => setD(x => ({ ...x, por_defecto: { ...(x.por_defecto || {}), [k]: v } }))
        return (<>
          {/* Solo cómo se ejecuta y el lado: series, repes y descanso son de la sesión. */}
          <div style={{ fontSize: 12.5, color: 'var(--gr)', marginBottom: 4 }}>Lo más habitual. Al meterlo en una sesión sale ya así, y en la sesión se cambia lo que haga falta.</div>
          <div className="et-mini" style={{ margin: '8px 0 6px' }}>Ejecución</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {/* LAS SUYAS: las ejecuciones que tiene marcadas en «Qué trabaja» (un estiramiento,
                las de estirar); sin ninguna marcada, las de su tipo. */}
            {(cfgTrabajo.ejecuciones.filter(e => (d.trabajo?.eje || []).includes(e.id)).map(e => e.nombre).length
              ? cfgTrabajo.ejecuciones.filter(e => (d.trabajo?.eje || []).includes(e.id)).map(e => e.nombre)
              : ejecucionesPara(cfgTrabajo, d.trabajo)).map(r => <button key={r} type="button" className={'chip-sel' + ((p.regimen || '') === r ? ' on' : '')} style={{ textTransform: 'none', letterSpacing: 0 }}
              onClick={() => ponPd('regimen', p.regimen === r ? '' : r)}>{r}</button>)}
          </div>
          <div className="et-mini" style={{ margin: '12px 0 6px' }}>Lado</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {['Bilateral', 'Unilateral', 'Alterno'].map(l => <button key={l} type="button" className={'chip-sel' + ((p.lado || '') === l ? ' on' : '')} style={{ textTransform: 'none', letterSpacing: 0 }}
              onClick={() => ponPd('lado', p.lado === l ? '' : l)}>{l}</button>)}
          </div>
          {/* ESPECÍFICO: solo para casos concretos (una patología, un objetivo). Las sesiones
              automáticas no lo proponen salvo que la persona tenga algo que lo pida; a mano, siempre. */}
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 14, fontSize: 12.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={p.especifico === '1'} onChange={e => ponPd('especifico', e.target.checked ? '1' : '')} style={{ marginTop: 2 }}/>
            <span><b>Específico</b> · solo para casos concretos<br/><span style={{ color: 'var(--grl)', fontSize: 11.5 }}>Las sesiones automáticas no lo ponen salvo que la persona tenga un objetivo o una fase que lo pida. A mano se puede poner siempre.</span></span>
          </label>
          {Object.values(p).some(v => String(v || '').trim()) && <button className="btn btn-t btn-sm" style={{ marginTop: 12 }} onClick={() => setD(x => ({ ...x, por_defecto: {} }))}>Borrar todo</button>}
          {/* ANIMACIÓN 3D: la automática (por su nombre o, si no, el borrador de sus etiquetas) y,
              si no cuadra, se cambia aquí (postura, gesto, lado, material…) y queda guardada. */}
          <div className="et-mini" style={{ margin: '14px 0 6px' }}>Animación 3D</div>
          {(() => { const a = animacionDe({ ...d, nombre: d.nombre }, resolverEtiquetas(ets))
            return <>
              {/* Con lado, ejecución y agarre para probar cómo lo haría según lo prescrito. */}
              {a ? <div style={{ maxWidth: 360 }}><AnimacionPrescrita key={JSON.stringify(a)} anim={a} alto={300} base={{ lado: p.lado, regimen: p.regimen }} agarres={agarresDe(ets, d.etiquetas || [])} /></div>
                : <div style={{ fontSize: 12, color: 'var(--grl)' }}>Sin animación: le falta la posición o la articulación · movimiento principal en su anatomía.</div>}
              <div style={{ marginTop: 8 }}><EditorAnimacion nombre={d.nombre} valor={d.animacion ?? null} onChange={v => setD(x => ({ ...x, animacion: v }))} ej={d} etiquetas={ets} /></div>
            </> })()}
          {/* ESFUERZO Y CONTROL (1-5): del ejercicio, no de la persona. Propuestos por sus
              etiquetas; aquí se corrigen y quedan a mano. */}
          {(['esf', 'ctrl'] as const).map(k => { const v = (d.nivel?.mano ? d.nivel : proponerNivel(d, ets))[k] || 0
            return <div key={k}>
              <div className="et-mini" style={{ margin: '12px 0 6px' }}>{k === 'esf' ? 'Esfuerzo' : 'Control'} <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: 'var(--grl)' }}>
                {k === 'esf' ? '· carga, energía, fatiga' : '· técnica, equilibrio, percepción del cuerpo'}{!d.nivel?.mano ? ' · propuesto por sus etiquetas' : ' · a mano'}</span></div>
              <div style={{ display: 'flex', gap: 5 }}>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" title={`${n} de 5`}
                onClick={() => setD(x => ({ ...x, nivel: { ...(x.nivel || {}), [k]: n, auto: false, mano: true } }))}
                style={{ width: 30, height: 30, borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', border: '1px solid var(--bd)',
                  background: n <= v ? (k === 'esf' ? '#D4A24E' : 'var(--g)') : '#fff', color: n <= v ? '#fff' : 'var(--gr)' }}>{n}</button>)}</div>
            </div> })}
        </>)
      }
      case 'familia': {
        // Buscar la familia (o crearla) y elegirla. Todos los que la llevan son de la
        // misma familia, sin principal ni variantes.
        const qf = normalizar(buscaFam).trim()
        const lista = familiasEt.filter((f: any) => !qf || normalizar(f.nombre).includes(qf)).slice(0, 40)
        const existe = familiasEt.some((f: any) => normalizar(f.nombre).trim() === qf)
        const crear = async () => {
          const nombre = buscaFam.trim(); if (!nombre) return
          const { data, error } = await supabase.from('etiquetas').insert({ nombre, categoria: 'familia' }).select('*').single()
          if (error || !data) { setAviso('No se ha creado la familia: ' + (error?.message || '')); return }
          setEts(p => [...p, data]); ponerFamilia(data.id); setBuscaFam('')
        }
        const renombrarFamilia = async () => {
          const nombre = (renFam || '').trim(); if (!famActual || !nombre) return
          if (familiasEt.some((f: any) => f.id !== famActual.id && normalizar(f.nombre).trim() === normalizar(nombre).trim())) { setAviso('Ya hay una familia con ese nombre: elígela en la lista.'); return }
          const { error } = await supabase.from('etiquetas').update({ nombre }).eq('id', famActual.id)
          if (error) { setAviso('No se ha cambiado el nombre: ' + error.message); return }
          setEts(p => p.map((e: any) => e.id === famActual.id ? { ...e, nombre } : e)); setRenFam(null)
          setAviso(`✓ La familia se llama ahora «${nombre}»`)
        }
        const borrarFamilia = async () => {
          if (!famActual) return
          const llevan = ejs.filter(x => (x.etiquetas || []).includes(famActual.id))
          if (!confirm(`¿Borrar la familia «${famActual.nombre}»? ${llevan.length} ejercicio${llevan.length === 1 ? '' : 's'} se quedará${llevan.length === 1 ? '' : 'n'} sin familia (los ejercicios no se borran).`)) return
          // Primero se quita de cada ejercicio (la base de datos los deja sueltos) y luego la etiqueta.
          for (const x of llevan.filter(x => x.id !== params.id)) {
            const { error } = await supabase.from('ejercicios').update({ etiquetas: (x.etiquetas || []).filter((t: string) => t !== famActual.id) }).eq('id', x.id)
            if (error) { setAviso('No se ha podido quitar de ' + x.nombre + ': ' + error.message); return }
          }
          const { error: e1 } = await supabase.from('ejercicios').update({ etiquetas: (orig.etiquetas || []).filter((t: string) => t !== famActual.id) }).eq('id', params.id)
          if (e1) { setAviso('No se ha podido quitar de este: ' + e1.message); return }
          const { error } = await supabase.from('etiquetas').delete().eq('id', famActual.id)
          if (error) { setAviso('Quitada de los ejercicios, pero la familia no se ha borrado: ' + error.message); return }
          ponerFamilia(null); setOrig(o => ({ ...o, etiquetas: o.etiquetas.filter(t => t !== famActual.id) }))
          setAviso(`✓ Familia «${famActual.nombre}» borrada`); cargar()
        }
        /* FUSIONAR: todos los de esta familia pasan a la elegida y esta desaparece. Para
           cuando la misma familia se creó dos veces con nombres distintos. */
        const fusionarCon = async (destino: any) => {
          if (!famActual || destino.id === famActual.id) return
          const llevan = ejs.filter(x => x.id !== params.id && (x.etiquetas || []).includes(famActual.id))
          if (!confirm(`¿Fusionar «${famActual.nombre}» con «${destino.nombre}»? Los ${llevan.length + 1} ejercicios pasan a «${destino.nombre}» y «${famActual.nombre}» desaparece.`)) return
          const cambiar = (ets: string[]) => [...(ets || []).filter(t => t !== famActual.id && t !== destino.id), destino.id]
          for (const x of llevan) {
            const { error } = await supabase.from('ejercicios').update({ etiquetas: cambiar(x.etiquetas) }).eq('id', x.id)
            if (error) { setAviso('No se ha podido pasar ' + x.nombre + ': ' + error.message); return }
          }
          const { error: e1 } = await supabase.from('ejercicios').update({ etiquetas: cambiar(orig.etiquetas) }).eq('id', params.id)
          if (e1) { setAviso('No se ha podido pasar este: ' + e1.message); return }
          const { error } = await supabase.from('etiquetas').delete().eq('id', famActual.id)
          if (error) { setAviso('Ejercicios pasados, pero «' + famActual.nombre + '» no se ha borrado: ' + error.message); return }
          setD(x => ({ ...x, etiquetas: cambiar(x.etiquetas) })); setOrig(o => ({ ...o, etiquetas: cambiar(o.etiquetas) }))
          setEts(p => p.filter((e: any) => e.id !== famActual.id)); setFusionando(false); setBuscaFam('')
          setAviso(`✓ Fusionadas: ahora todo es «${destino.nombre}»`); cargar()
        }
        return (<>
          {fusionando && famActual && <div style={{ marginBottom: 10, fontSize: 12.5, background: 'var(--gl)', color: 'var(--gd)', borderRadius: 10, padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            Elige abajo la familia con la que juntar «{famActual.nombre}». <button className="btn btn-t btn-sm" onClick={() => setFusionando(false)}>Cancelar</button></div>}
          {famActual && !fusionando && (renFam === null
            ? <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
                <span className="chip-sel on" style={{ fontSize: 13, textTransform: 'none', letterSpacing: 0 }}>{famActual.nombre}</span>
                {/* EN ICONOS (el nombre sale al pasar por encima). Si te equivocaste: quitarlo de
                    la familia, renombrarla para todos, juntarla con otra o borrarla entera. */}
                <span className="am-iconos">
                  <button type="button" className="am-ico" title="Quitar de esta familia" onClick={() => ponerFamilia(null)}><Ic name="cerrar" size={15}/></button>
                  <button type="button" className="am-ico" title="Renombrar la familia (para todos)" onClick={() => setRenFam(famActual.nombre)}><Ic name="editar" size={15}/></button>
                  <button type="button" className="am-ico" title="Fusionar con otra familia" onClick={() => setFusionando(true)}><Ic name="cambio" size={15}/></button>
                  <button type="button" className="am-ico rojo" title="Borrar la familia (los ejercicios quedan sin familia)" onClick={borrarFamilia}><Ic name="papelera" size={15}/></button>
                </span>
              </div>
            : <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                <input className="input" autoFocus value={renFam} onChange={e => setRenFam(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') renombrarFamilia() }}/>
                <button className="btn btn-p btn-sm" disabled={!renFam.trim()} onClick={renombrarFamilia}>Guardar</button>
                <button className="btn btn-t btn-sm" onClick={() => setRenFam(null)}>Cancelar</button>
              </div>)}
          <input className="input" value={buscaFam} onChange={e => setBuscaFam(e.target.value)} placeholder={famActual ? 'Cambiar a otra familia: escribe para buscar' : 'Buscar o crear una familia (p. ej. Curl de bíceps)'}/>
          {/* SOLO AL BUSCAR: la lista entera de familias no aportaba nada aquí. Al escribir salen
              las que coinciden (y fusionando, también). */}
          {(qf || fusionando) && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8, maxHeight: 220, overflow: 'auto' }}>
            {lista.map((f: any) => <button key={f.id} type="button" className={'chip-sel' + (famActual?.id === f.id ? ' on' : '')} style={{ textTransform: 'none', letterSpacing: 0 }}
              onClick={() => fusionando ? fusionarCon(f) : ponerFamilia(famActual?.id === f.id ? null : f.id)}>{f.nombre}</button>)}
          </div>}
          {buscaFam.trim() && !existe && <button className="btn btn-s btn-sm" style={{ marginTop: 8 }} onClick={crear}>+ Crear la familia «{buscaFam.trim()}»</button>}
          <div style={{ fontSize: 11.5, color: 'var(--grl)', marginTop: 10 }}>Una sola familia por ejercicio. Se aplica al guardar.</div>
        </>)
      }
    }
  }

  const q = QUESITOS.find(x => x.k === abierto)

  // ---- La ficha -------------------------------------------------------------------
  // Con el rosco cerrado se ve TODO el ejercicio a la derecha, ya hecho, y desde ahí se
  // sigue amasando: otro nuevo o una variante. Una variante copia todo (etiquetas,
  // medida, ejecución, feedbacks) y este pasa a ser la portada de la familia; si este ya
  // es variante, la nueva va a la misma familia (no hay variantes de variantes).
  const verFicha = fichaOn && !abierto && !nuevo && !grupo

  // ---- Varios: aplicar --------------------------------------------------------------
  const hayAlgoGrupo = nEt > 0 || !!d.tipo_medida || nTxt(d.items_ejecucion) > 0 || nTxt(d.feedbacks) > 0 || !!famGrupo
  async function aplicarGrupo() {
    setGuardando(true); setAviso('')
    const r = await ponerEnComun(grupoEjs, ejs, {
      etiquetas: d.etiquetas, tipo_medida: d.tipo_medida, portada_id: null,
      familia: famGrupo ? { id: famGrupo, todas: familiasEt.map((f: any) => f.id) } : null,
      ejecucion: d.items_ejecucion.map(i => i.texto?.trim()).filter(Boolean),
      feedbacks: d.feedbacks.map(i => i.texto?.trim()).filter(Boolean),
    })
    setGuardando(false)
    if (r.ok === false) { setAviso('No se ha podido: ' + r.error); return }
    // Vacío otra vez: lo siguiente que se ponga es otra tanda.
    setD(VACIO); setOrig(VACIO); setAbierto(null); setFamGrupo(null)
    await cargar(); setResumenOn(true); setAviso(`✓ Guardado en los ${grupoEjs.length}`)
  }
  /** Cómo han quedado los elegidos: lo que aún les falta, y seguir uno a uno. */
  function resumen() {
    return (
      <div className="am-panel am-ficha">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ flex: 1, fontSize: 18 }}>Así han quedado</div>
          <button className="btn btn-t btn-sm" onClick={() => setResumenOn(false)}>Cerrar</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gr)', margin: '3px 0 12px' }}>Ya está guardado en los {grupoEjs.length}. Puedes seguir poniendo cosas en común.</div>
        <div style={{ display: 'grid', gap: 8 }}>
          {grupoEjs.map(e => {
            const f = faltasAmasar(e)
            return (
              <div key={e.id} className="am-sec" style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}
                onClick={() => ir(aEj(e.id))} title="Abrir su rosco">
                <div style={{ width: 46, flexShrink: 0, borderRadius: 10, overflow: 'hidden' }}>
                  <ImagenEjercicio src={e.imagen_url} etiquetasEj={e.etiquetas} ejercicioId={e.id} radio={0} fondo="var(--bl)" icono={18}/>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5 }}>{e.nombre}</div>
                  <div style={{ fontSize: 11.5, color: f.length ? '#A87E2C' : 'var(--gd)' }}>
                    {f.length ? 'Le falta: ' + FALTAS_AMASAR.filter(x => f.includes(x.k)).map(x => x.t.toLowerCase()).join(', ') : '✓ Completo'}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: '1px solid var(--bd)', marginTop: 14, paddingTop: 14 }}>
          <button className="btn btn-p btn-sm" onClick={() => {
            const ids = grupoEjs.map(e => e.id); guardarCola(ids, 'elegidos')
            router.push(`/torno/amasar/${ids[0]}?cola=1`)
          }}>Completar uno a uno</button>
          <button className="btn btn-t btn-sm" onClick={() => ir('/torno?que=ejercicios')}>Volver al taller</button>
        </div>
      </div>
    )
  }

  // ---- La cola: anterior / siguiente ---------------------------------------------
  const iCola = cola.indexOf(params.id)
  const enCola = cola.length > 1 && iCola >= 0
  /** Pasa a otro de la cola guardando antes lo hecho; si no se puede guardar, pregunta. */
  async function irCola(paso: number) {
    const id = cola[iCola + paso]
    if (id) cambiarA(id)
  }
  /** Salta a otro de la tanda dejando lo de este como borrador (sin guardar). */
  function cambiarA(id: string) {
    if (id === params.id) return
    if (!nuevo && !grupo) ponerBorrador(params.id, cambiado ? { d, orig } : null)
    setAbierto(null)
    router.push(aEj(id))
  }
  /** Guarda todos los borradores de la tanda (y el de pantalla). Los que no se pueden
   *  guardar (sin nombre o sin cómo se mide) se quedan como borrador y se dice. */
  async function guardarTodo() {
    if (cambiado && puedeGuardar) { if (!(await guardar())) return }
    const todos = leerBorradores()
    let ok = 0; const no: string[] = []
    setGuardando(true)
    for (const [id, b] of Object.entries(todos)) {
      if (id === params.id) continue
      const x = b.d
      if (!x.nombre.trim() || !x.tipo_medida) { no.push(x.nombre || 'sin nombre'); continue }
      const fila: any = { nombre: x.nombre.trim(), descripcion: x.descripcion, video_url: x.video_url, etiquetas: x.etiquetas,
        tipo_medida: x.tipo_medida, items_ejecucion: x.items_ejecucion.filter(i => i.texto?.trim()),
        feedbacks: x.feedbacks.filter(i => i.texto?.trim()) }
      // Solo si el borrador lo trae: uno de antes no lo tiene y no debe borrar lo guardado.
      if (x.trabajo) fila.trabajo = x.trabajo
      if (x.anatomia) fila.anatomia = x.anatomia
      if (JSON.stringify(x.por_revisar) !== JSON.stringify(b.orig.por_revisar)) fila.por_revisar = x.por_revisar
      const { error } = await supabase.from('ejercicios').update(fila).eq('id', id)
      if (error) { no.push(x.nombre); continue }
      if (x.portada_id !== b.orig.portada_id) {
        const r = x.portada_id ? await moverAFamilia(id, { id: x.portada_id }) : await sacarDeFamilia(id)
        if (r.ok === false) no.push(x.nombre)
      }
      ponerBorrador(id, null); ok++
    }
    setGuardando(false)
    setPendientes(leerBorradores())
    supabase.from('ejercicios').select('*').in('id', cola).then(({ data }) => {
      guardarFilas(data)
      setColaEjs(cola.map(id => (data || []).find((e: any) => e.id === id)).filter(Boolean)) })
    setAviso(`✓ Guardados ${ok + (cambiado ? 1 : 0)}` + (no.length ? ` · sin guardar: ${no.join(', ')}` : ''))
  }
  const nPendientes = Object.keys(pendientes).filter(id => id !== params.id && cola.includes(id)).length + (cambiado ? 1 : 0)
  // Los parecidos por su anatomía principal (fuera de su familia, que ya sale aparte).
  const parecidos = useMemo(() => nuevo || grupo ? [] : similaresA(ejs, { ...d, id: params.id }, 8, ets), [ejs, d.etiquetas, d.anatomia, d.trabajo, ets]) // eslint-disable-line react-hooks/exhaustive-deps
  // El mismo gesto y músculo, pero del otro tipo: estirar o mover si este es de fuerza, y al revés.
  const otroTipo = useMemo(() => nuevo || grupo ? [] : similaresA(ejs, { ...d, id: params.id }, 8, ets, true), [ejs, d.etiquetas, d.anatomia, d.trabajo, ets]) // eslint-disable-line react-hooks/exhaustive-deps
  async function nuevaVariante() {
    if (!nombreVar?.trim()) return
    if (ejs.some(x => normalizar(x.nombre).trim() === normalizar(nombreVar).trim())) { setAviso('Ese nombre ya existe'); return }
    // La variante copia lo que hay en pantalla (ya guardado); si se descartaron los
    // cambios, lo de la base.
    const paso = await guardarOSalir()
    if (paso === 'no') return
    const base = paso === 'descartar' ? orig : d
    setGuardando(true)
    const r = await crearVariante({ ...base, items_ejecucion: base.items_ejecucion.filter(i => i.texto?.trim()),
      feedbacks: base.feedbacks.filter(i => i.texto?.trim()), id: params.id, portada_id: orig.portada_id }, nombreVar)
    setGuardando(false)
    if (r.ok === false) { setAviso('No se pudo crear: ' + r.error); return }
    // Ejecución y feedbacks llegan copiados: se marcan para confirmarlos en la variante.
    const copiado = [base.items_ejecucion.some(i => i.texto?.trim()) ? 'ejecucion' : '', base.feedbacks.some(i => i.texto?.trim()) ? 'feedbacks' : ''].filter(Boolean)
    if (copiado.length) await supabase.from('ejercicios').update({ por_revisar: copiado }).eq('id', r.ejercicio.id)
    setNombreVar(null)
    router.push(aEj(r.ejercicio.id, true))
  }
  /* VARIANTE RÁPIDA: una por cada etiqueta elegida de UNA categoría. Copia todo (foto,
     descripción, medida, músculos y el resto de etiquetas) y solo cambia las etiquetas
     de esa categoría. Ejecución y feedbacks llegan en amarillo, por si el cambio de
     agarre o de material cambia alguna indicación. */
  // Músculo: para familias que solo cambian de zona (masajes, estiramientos).
  const CATS_VARIAR = ['agarre', 'material', 'posicion', 'apoyo', 'musculo']
  async function crearVariantesRapidas() {
    if (!variar || !variar.sel.length) return
    const paso = await guardarOSalir()
    if (paso === 'no') return
    const base = paso === 'descartar' ? orig : d
    const fuera = new Set(base.etiquetas.filter(id => { const e = ets.find(x => x.id === id); return e && categoriaDe(ets, e) === variar.cat }))
    const raiz = (base.nombre || '').split(' · ')[0]
    setGuardando(true)
    let n = 0, saltados: string[] = []
    for (const id of variar.sel) {
      const e = ets.find(x => x.id === id); if (!e) continue
      const nombre = `${raiz} · ${e.nombre}`
      if (ejs.some(x => normalizar(x.nombre).trim() === normalizar(nombre).trim())) { saltados.push(e.nombre); continue }
      const r = await crearVariante({ ...base, id: params.id, portada_id: orig.portada_id,
        etiquetas: [...base.etiquetas.filter(x => !fuera.has(x)), id],
        // Variar por MUSCULO (masajes, estiramientos por zona): su musculo pasa a ser ese.
        ...(variar.cat === 'musculo' ? { anatomia: { ...base.anatomia, mus: [{ u: id, p: true }] } } : {}),
        items_ejecucion: base.items_ejecucion.filter(i => i.texto?.trim()), feedbacks: base.feedbacks.filter(i => i.texto?.trim()) }, nombre)
      if (r.ok === false) { setGuardando(false); setAviso('No se pudo crear: ' + r.error); return }
      const copiado = [base.items_ejecucion.some(i => i.texto?.trim()) ? 'ejecucion' : '', base.feedbacks.some(i => i.texto?.trim()) ? 'feedbacks' : ''].filter(Boolean)
      if (copiado.length) await supabase.from('ejercicios').update({ por_revisar: copiado }).eq('id', r.ejercicio.id)
      n++
    }
    setGuardando(false); setVariar(null)
    await cargar()
    setAviso(`✓ ${n} variante${n === 1 ? '' : 's'} creada${n === 1 ? '' : 's'}` + (saltados.length ? ` · ya existían: ${saltados.join(', ')}` : ''))
  }
  function panelVariar() {
    if (!variar) return null
    const lista = ets.filter(e => categoriaDe(ets, e) === variar.cat && !d.etiquetas.includes(e.id))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
    const tog = (id: string) => setVariar(v => v && ({ ...v, sel: v.sel.includes(id) ? v.sel.filter(x => x !== id) : [...v.sel, id] }))
    return (
      <div>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 8 }}>¿Qué cambia? Se hace una variante por cada una que marques; el resto se copia igual.</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {CATS_VARIAR.map(c => (
            <span key={c} className={`chip-sel ${variar.cat === c ? 'on' : ''}`} style={{ fontSize: 12.5 }}
              onClick={() => setVariar({ cat: c, sel: [] })}>{CATEGORIAS_ETIQUETA.find(x => x.key === c)?.label}</span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', maxHeight: 180, overflow: 'auto', padding: '2px 0' }}>
          {lista.map(e => <span key={e.id} className={`chip-sel ${variar.sel.includes(e.id) ? 'on' : ''}`} style={{ fontSize: 12 }} onClick={() => tog(e.id)}>{e.nombre}</span>)}
          {lista.length === 0 && <span style={{ fontSize: 12, color: 'var(--grl)' }}>No hay más etiquetas de este tipo.</span>}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn btn-p btn-sm" disabled={guardando || !variar.sel.length} onClick={crearVariantesRapidas}>
            {guardando ? 'Creando…' : `Crear ${variar.sel.length || ''} variante${variar.sel.length === 1 ? '' : 's'}`}
          </button>
          <button className="btn btn-t btn-sm" onClick={() => setVariar(null)}>Cancelar</button>
        </div>
      </div>
    )
  }
  /** La familia entera (sin él): la principal primero y luego las variantes. */
  const principalFam = d.portada_id ? ejs.find(x => x.id === d.portada_id) : null
  const familia: any[] = principalFam
    ? [principalFam, ...ejs.filter(x => x.portada_id === principalFam.id && x.id !== params.id)]
    : variantes
  const idPrincipal = d.portada_id || params.id
  /* LA FAMILIA ALREDEDOR DEL ROSCO, SIEMPRE EN EL MISMO ORDEN: la principal primero y
     las variantes por nombre, INCLUIDO el que se está mirando (marcado). Antes se quitaba
     el actual y, al saltar de uno a otro, todos cambiaban de sitio. */
  const yoEj = ejs.find(x => x.id === params.id)
  const principalAn = principalFam || (variantes.length ? yoEj : null)
  /* La familia del anillo es la de su ETIQUETA, igual que en el torno y la biblioteca.
     Antes salía de la «principal» (sistema viejo) y por eso aquí se veían más o
     distintos. Mismo orden que el taller: por nombre. */
  const familiaAnillo: any[] = famActual
    ? ejs.filter(x => (x.id === params.id ? d.etiquetas : (x.etiquetas || [])).includes(famActual.id))
        .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'))
    : []
  /* LOS QUE YA HA VISTO en esta tanda (de esta pestaña): al pasar por uno se apunta. En la
     rejilla de la familia salen con su marca, para saber cuáles quedan por mirar. */
  const [vistos, setVistos] = useState<Set<string>>(() => { try { return new Set(JSON.parse(sessionStorage.getItem('amasar_vistos') || '[]')) } catch { return new Set() } })
  useEffect(() => {
    if (nuevo) return
    setVistos(v => { if (v.has(params.id)) return v; const n = new Set(v); n.add(params.id); try { sessionStorage.setItem('amasar_vistos', JSON.stringify(Array.from(n))) } catch { /* sin almacenamiento */ } return n })
  }, [params.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const completo = (x: any) => faltasAmasar(x.id === params.id ? d : x).length === 0
  /* QUÉ SE VE EN LA REJILLA DE LA FAMILIA: el nombre, o de cada uno su ejecución marcada,
     qué trabaja, cómo se mide o lo que le falta. Así se comparan los de la familia de un
     vistazo (si uno tiene otra ejecución, si a otro le falta la descripción…). */
  // «Qué trabaja» va partido en dos: ejecución + intensidad por un lado y la anatomía (solo lo
  // marcado con ★, lo principal) por otro. La vista antigua 'ejecucion' pasa a 'trabajo'.
  type VistaArc = 'nombre' | 'trabajo' | 'anatomia' | 'medida' | 'falta'
  const [vistaArc, setVistaArc] = useState<VistaArc>(() => { try { const v = sessionStorage.getItem('amasar_vista'); return (v === 'ejecucion' ? 'trabajo' : v as VistaArc) || 'nombre' } catch { return 'nombre' } })
  useEffect(() => { try { sessionStorage.setItem('amasar_vista', vistaArc) } catch { /* nada */ } }, [vistaArc])
  // Cada dato con su color si lo tiene (las intensidades y las ejecuciones, los mismos que en «Qué trabaja»).
  const infoDe = (x0: any): { t: string, c?: string, borde?: boolean, raya?: boolean }[] => {
    const x = x0.id === params.id ? { ...x0, ...d } : x0
    const vacio = (t: string) => [{ t }]
    if (vistaArc === 'trabajo') {
      // Primero la intensidad (pastilla rellena) y, separada por una raya, la ejecución (solo el
      // borde y la letra de su color): algunos colores se parecen y juntas no se distinguían.
      const ejs = ((x.trabajo?.eje || []) as string[]).map(id => cfgTrabajo.ejecuciones.find(e => e.id === id)).filter(Boolean).map((e: any) => ({ t: e.nombre, c: colorEjecucion(e.id), borde: true }))
      const ints = ((x.trabajo?.int || []) as string[]).map(id => cfgTrabajo.intensidades.find(i => i.id === id)).filter(Boolean).map((i: any) => ({ t: i.nombre, c: i.color }))
      return [...(ints.length ? ints : vacio('Sin intensidad')), { t: '', raya: true }, ...(ejs.length ? ejs : vacio('Sin ejecución'))]
    }
    if (vistaArc === 'anatomia') {
      const n = (id?: string | null) => (id && ets.find((e: any) => e.id === id)?.nombre) || ''
      const acc = ((x.anatomia?.acc || []) as any[]).filter(a => a.p).map(a => ({ t: [n(a.a), n(a.m)].filter(Boolean).join(' · ') })).filter(a => a.t)
      const mus = ((x.anatomia?.mus || []) as any[]).filter(m => m.p).map(m => ({ t: n(m.u) })).filter(m => m.t)
      return acc.length || mus.length ? [...acc, ...mus] : vacio('Sin anatomía ★')
    }
    if (vistaArc === 'medida') return [TIPOS_MEDIDA.find(m => m.id === x.tipo_medida)?.nombre || 'Sin medida', ...[x.por_defecto?.regimen, x.por_defecto?.lado].filter(Boolean)].map(t => ({ t }))
    if (vistaArc === 'falta') { const f = faltasAmasar(x); return f.length ? f.map(k => ({ t: FALTAS_AMASAR.find(z => z.k === k)?.t || k, c: '#C0504D' })) : [{ t: 'Todo hecho', c: 'var(--g)' }] }
    return []
  }
  /* DE FAMILIA EN FAMILIA: la anterior y la siguiente (por nombre) que tienen ejercicios;
     se va a su primero, también por nombre. */
  const famsConEj = familiasEt.filter((f: any) => ejs.some(x => (x.etiquetas || []).includes(f.id)))
  const iFam = famActual ? famsConEj.findIndex((f: any) => f.id === famActual.id) : -1
  const primeroDe = (f: any) => ejs.filter(x => (x.etiquetas || []).includes(f.id)).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'))[0]
  const famVecina = (paso: number) => iFam < 0 ? null : famsConEj[(iFam + paso + famsConEj.length) % famsConEj.length]
  const irFamilia = (paso: number) => { const f = famVecina(paso); const x = f && primeroDe(f); if (x) ir(aEj(x.id)) }
  /** El nombre corto en el anillo: sin repetir el de la principal ("con polea", no "Curl de bíceps con polea"). */
  const nombreCorto = (x: any) => {
    // Se recorta con el nombre de la FAMILIA (la etiqueta), igual en todos.
    const fam = famActual?.nombre || principalAn?.nombre || ''
    const base = normalizar(fam).trim(), n = x.nombre || ''
    if (!base || normalizar(n).trim() === base || !normalizar(n).startsWith(base)) return n
    const resto = n.slice(fam.trim().length).replace(/^[\s·,:-]+/, '')
    return resto ? resto.charAt(0).toUpperCase() + resto.slice(1) : n
  }

  /** Añadir a la familia: buscar uno que ya existe, o crear uno nuevo ya dentro. */
  function panelAnadir() {
    const q = (anadir || '').trim()
    const enFam = new Set([params.id, idPrincipal, ...familia.map(x => x.id)])
    const lista = q ? ejs.filter(x => !enFam.has(x.id) && contiene(x.nombre, q)).slice(0, 12) : []
    const meter = async (x: any) => {
      if (!confirm(`¿Añadir «${x.nombre}» como variante de ${principalFam ? principalFam.nombre : d.nombre}?` +
        (ejs.some(y => y.portada_id === x.id) ? '\nSus variantes se vienen con él.' : ''))) return
      // Añadir a la familia es ponerle su etiqueta: la base de datos lo coloca. Antes se
      // renombraba el ejercicio a «Principal · nombre», y de ahí los nombres raros.
      if (!famActual) { setAviso('Ponle antes una familia a este en el quesito Familia.'); return }
      setGuardando(true)
      const { error: eF } = await supabase.from('ejercicios').update({ etiquetas: [...(x.etiquetas || []).filter((t: string) => !familiasEt.some((f: any) => f.id === t)), famActual.id] }).eq('id', x.id)
      setGuardando(false)
      if (eF) { setAviso('No se ha añadido: ' + eF.message); return }
      setAnadir(null); await cargar(); setFichaOn(true); setAviso(`✓ ${x.nombre} ya es de la familia`)
    }
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <b style={{ fontSize: 13.5, flex: 1 }}>Añadir a la familia</b>
          <button className="btn btn-t btn-sm" onClick={() => setAnadir(null)}>✕</button>
        </div>
        <button className="am-accion" style={{ width: '100%', marginBottom: 10 }} onClick={() => ir(`/torno/amasar/nuevo?familia=${idPrincipal}`)}>
          <b>Uno nuevo desde cero</b><span>Se abre un rosco vacío que ya sale dentro de esta familia.</span></button>
        <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 6 }}>O uno que ya existe:</div>
        <input className="input" autoFocus value={anadir || ''} placeholder="Buscar ejercicio…" onChange={e => setAnadir(e.target.value)}/>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(88px,1fr))', gap: 8, marginTop: 8 }}>
          {lista.map(x => (
            <div key={x.id} onClick={() => !guardando && meter(x)} title="Añadirlo a esta familia"
              style={{ cursor: 'pointer', borderRadius: 12, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 9px rgba(38,40,37,.10)' }}>
              <ImagenEjercicio src={x.imagen_url} etiquetasEj={x.etiquetas} ejercicioId={x.id} radio={0} fondo="var(--bl)" icono={20}/>
              <div style={{ fontSize: 11, padding: '5px 7px', lineHeight: 1.2 }}>{x.nombre}</div>
            </div>
          ))}
        </div>
        {q && !lista.length && <div style={{ fontSize: 12, color: 'var(--grl)', marginTop: 6 }}>Ninguno con ese nombre fuera de la familia.</div>}
      </div>
    )
  }

  function ficha() {
    const sec = (k: Clave, titulo: string, hijos: any, vacio: boolean) => (
      <div className="am-sec" onClick={() => { setFichaOn(false); setAbierto(QUESITO_DE[k] || k) }} title="Tocar para cambiar" style={rev(k) ? { background: '#FBF1D3' } : undefined}>
        <div className="et-mini" style={{ marginBottom: 5 }}>{titulo}{rev(k) && <span style={{ color: '#8A6410', textTransform: 'none', letterSpacing: 0 }}>· copiado, por revisar</span>}</div>
        {vacio ? <div style={{ fontSize: 12.5, color: 'var(--grl)' }}>Nada todavía</div> : hijos}
      </div>
    )
    const medida = TIPOS_MEDIDA.find(m => m.id === d.tipo_medida)?.nombre
    const portada = d.portada_id ? ejs.find(x => x.id === d.portada_id) : null
    const ejec = d.items_ejecucion.filter(i => i.texto?.trim())
    const fbs = d.feedbacks.filter(i => i.texto?.trim())
    return (
      <div className="am-panel am-ficha am-ficha-full">
        <div className="am-fcab">
        {/* La foto grande a la izquierda; tocarla abre su quesito. */}
        <div className="am-ffoto" style={{ cursor: 'pointer' }} title="Tocar para cambiar la foto" onClick={() => { setFichaOn(false); setAbierto(QUESITO_DE.foto || 'foto') }}>
          <ImagenEjercicio src={preview || d.imagen_url} etiquetasEj={d.etiquetas} ejercicioId={params.id} radio={0} fondo="var(--bl)" icono={40}/>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ flex: 1, fontSize: 24, lineHeight: 1.2 }}>{d.nombre}</div>
          <button className="btn btn-t btn-sm" onClick={() => { setFichaOn(false); setNombreVar(null) }}>Cerrar</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gd)', margin: '4px 0 14px', cursor: 'pointer' }} onClick={() => { setFichaOn(false); setAbierto(grupo ? 'familia' : 'que') }}>
          {/* Su familia es la etiqueta; ya no hay «principal» ni «variante». */}
          {medida || 'Sin medida'} · {famActual ? `Familia ${famActual.nombre}` : 'Sin familia'}
        </div>
        {sec('descripcion', 'Descripción', <div style={{ fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-wrap', color: 'var(--n)' }}>{d.descripcion}</div>, !d.descripcion.trim())}
        </div>
        </div>
        <div className="am-fcols">
        {/* QUÉ TRABAJA: intensidad (rellena) y ejecución (con borde), y la anatomía, ★ lo principal. */}
        {sec('trabajo', 'Qué trabaja', (() => {
          const nE = (id?: string | null) => (id && ets.find((e: any) => e.id === id)?.nombre) || ''
          const ints = d.trabajo.int.map(id => cfgTrabajo.intensidades.find(i => i.id === id)).filter(Boolean) as any[]
          const ejsT = d.trabajo.eje.map(id => cfgTrabajo.ejecuciones.find(e => e.id === id)).filter(Boolean) as any[]
          const acc = d.anatomia.acc.map((x: any) => ({ t: [nE(x.a), nE(x.m)].filter(Boolean).join(' · '), p: x.p }))
          const mus = d.anatomia.mus.map((x: any) => ({ t: nE(x.u), p: x.p }))
          const linea = (l: { t: string, p: boolean }[]) => l.filter(x => x.t).map((x, n) => <span key={n} style={{ marginRight: 10, fontWeight: x.p ? 600 : 400, color: x.p ? 'var(--n)' : 'var(--gr)' }}>{x.p ? '★ ' : ''}{x.t}</span>)
          return <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
            <div>{ints.map(i => <span key={i.id} className="am-chipc" style={{ background: i.color }}>{i.nombre}</span>)}</div>
            <div>{ejsT.map(e => <span key={e.id} className="am-chipc borde" style={{ color: colorEjecucion(e.id), borderColor: colorEjecucion(e.id) }}>{e.nombre}</span>)}</div>
            {acc.length > 0 && <div><span style={{ fontSize: 11, color: 'var(--grl)', marginRight: 6 }}>Gesto</span>{linea(acc)}</div>}
            {mus.length > 0 && <div><span style={{ fontSize: 11, color: 'var(--grl)', marginRight: 6 }}>Músculos</span>{linea(mus)}</div>}
          </div>
        })(), !d.trabajo.int.length && !d.trabajo.eje.length && !d.anatomia.acc.length && !d.anatomia.mus.length)}
        {sec('manera', 'Cómo se suele hacer', (
          <div style={{ fontSize: 13.5 }}>{[d.por_defecto?.regimen, d.por_defecto?.lado].filter(Boolean).join(' · ')}</div>
        ), !(d.por_defecto?.regimen || d.por_defecto?.lado))}
        {sec('etiquetas', 'Etiquetas', (
          <div style={{ display: 'grid', gap: 5 }}>
            {CATEGORIAS_ETIQUETA.map(c => {
              const suyas = d.etiquetas.map(id => ets.find(e => e.id === id)).filter((e: any) => e && categoriaDe(ets, e) === c.key)
              if (!suyas.length) return null
              return (
                <div key={c.key} style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, color: 'var(--grl)', minWidth: 78 }}>{c.label}</span>
                  {suyas.map((e: any) => <span key={e.id} className="chip-sel on" style={{ fontSize: 12 }}>{e.nombre}</span>)}
                </div>
              )
            })}
          </div>
        ), !d.etiquetas.length)}
        {sec('ejecucion', 'Ejecución', (
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.55 }}>{ejec.map((i, n) => <li key={n}>{i.texto}</li>)}</ol>
        ), !ejec.length)}
        {sec('feedbacks', 'Feedbacks', (
          <div style={{ display: 'grid', gap: 4 }}>{fbs.map((i, n) => <div key={n} style={{ fontSize: 13.5, fontStyle: 'italic', color: 'var(--gd)' }}>«{i.texto}»</div>)}</div>
        ), !fbs.length)}
        {/* LA FAMILIA EN IMÁGENES: la principal y sus variantes, cada una con su foto. */}
        {(variantes.length > 0 || portada) && sec('familia', 'Familia', (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(88px,1fr))', gap: 8 }}>
            {familia.map(x => (
              <div key={x.id} onClick={ev => { ev.stopPropagation(); ir(aEj(x.id)) }} title="Abrir su rosco"
                style={{ cursor: 'pointer', borderRadius: 12, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 9px rgba(38,40,37,.10)' }}>
                <ImagenEjercicio src={x.imagen_url} etiquetasEj={x.etiquetas} ejercicioId={x.id} radio={0} fondo="var(--bl)" icono={20}/>
                <div style={{ fontSize: 11, padding: '5px 7px', lineHeight: 1.2 }}>{!x.portada_id && <b style={{ color: 'var(--gd)' }}>Principal · </b>}{x.nombre}</div>
              </div>
            ))}
          </div>
        ), false)}

        {parecidos.length > 0 && (
          <div className="am-sec" style={{ cursor: 'default' }}>
            <div className="et-mini" style={{ marginBottom: 7 }}>Parecidos (mismo gesto y músculo principal)</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(88px,1fr))', gap: 8 }}>
              {parecidos.map((x: any) => (
                <div key={x.id} onClick={() => ir(aEj(x.id))} title="Abrir su rosco"
                  style={{ cursor: 'pointer', borderRadius: 12, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 9px rgba(38,40,37,.10)' }}>
                  <ImagenEjercicio src={x.imagen_url} etiquetasEj={x.etiquetas} ejercicioId={x.id} radio={0} fondo="var(--bl)" icono={20}/>
                  <div style={{ fontSize: 11, padding: '5px 7px', lineHeight: 1.2 }}>{x.nombre}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {otroTipo.length > 0 && (
          <div className="am-sec" style={{ cursor: 'default' }}>
            <div className="et-mini" style={{ marginBottom: 7 }}>{d.trabajo.eje.some(e => ['eest', 'efnp', 'ebal', 'edin'].includes(e)) ? 'Mismo gesto, de fuerza' : 'Mismo gesto, para estirar o mover'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(88px,1fr))', gap: 8 }}>
              {otroTipo.map((x: any) => (
                <div key={x.id} onClick={() => ir(aEj(x.id))} title="Abrir su rosco"
                  style={{ cursor: 'pointer', borderRadius: 12, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 9px rgba(38,40,37,.10)' }}>
                  <ImagenEjercicio src={x.imagen_url} etiquetasEj={x.etiquetas} ejercicioId={x.id} radio={0} fondo="var(--bl)" icono={20}/>
                  <div style={{ fontSize: 11, padding: '5px 7px', lineHeight: 1.2 }}>{x.nombre}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SEGUIR AMASANDO */}
        <div style={{ borderTop: '1px solid var(--bd)', marginTop: 14, paddingTop: 14 }}>
          {variar ? panelVariar() : anadir !== null ? panelAnadir() : nombreVar === null ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {/* Dos acciones grandes y con su explicación: antes eran botones pequeños que
                  no decían qué hacían. */}
              <button className="am-accion" disabled={cambiado} title={cambiado ? 'Guarda antes los cambios' : ''}
                onClick={() => setNombreVar(`${d.nombre} · `)}>
                <b>Crear una variante</b><span>Sale copiando todo lo de este; luego cambias lo que la hace distinta.</span></button>
              <button className="am-accion" onClick={() => setAnadir('')}>
                <b>Añadir a la familia</b><span>Uno que ya existe, o uno nuevo desde cero, como variante de {portada ? portada.nombre : 'este'}.</span></button>
              <button className="btn btn-s btn-sm" title="Variantes que cambian solo el agarre, el material, la posición, el apoyo o el músculo"
                onClick={() => setVariar({ cat: 'agarre', sel: [] })}>Variar…</button>
              <button className="btn btn-t btn-sm" onClick={() => ir(aEj('nuevo'))}>+ Otro ejercicio suelto</button>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 6 }}>
                Nombre de la variante. Sale con todo lo de este; luego cambias lo que la hace distinta.
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="input" autoFocus value={nombreVar} onChange={e => setNombreVar(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') nuevaVariante(); if (e.key === 'Escape') setNombreVar(null) }} style={{ flex: 1 }}/>
                <button className="btn btn-p btn-sm" disabled={guardando || !nombreVar.trim()} onClick={nuevaVariante}>Crear</button>
                <button className="btn btn-t btn-sm" onClick={() => setNombreVar(null)}>✕</button>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    )
  }

  /* LA COLUMNA DE LA IZQUIERDA (antes una barra abajo y los botones repartidos): guardar,
     ver la ficha, pasar de familia y seguir amasando (variante, añadir, variar, nuevo), todo
     junto en el hueco que quedaba vacío. En pantalla estrecha vuelve a ser la barra de abajo. */
  const lado = cargando ? null : (() => {
    const estado = aviso || (grupo ? (hayAlgoGrupo ? 'Sin aplicar' : 'Toca un quesito: lo que pongas se añade a todos') : !d.nombre.trim() ? 'Falta el nombre' : !d.tipo_medida ? 'Falta cómo se mide' : repetido ? 'Ese nombre ya existe' : cambiado ? 'Sin guardar' : 'Todo guardado')
    const malo = !aviso.startsWith('✓') && (!!aviso || (!grupo && (!d.nombre.trim() || !d.tipo_medida || repetido)))
    // Cada botón: el icono grande en su círculo y debajo solo su nombre. `titulo` es lo largo (al pasar el ratón).
    const ico = (ic: string, titulo: string, fn: () => void, o: { on?: boolean, off?: boolean, t?: string } = {}) => (
      <button type="button" className={'am-lado-b' + (o.on ? ' on' : '')} title={titulo} disabled={o.off} onClick={fn}>
        <span className="c"><Ic name={ic} size={20}/></span>{o.t && <span className="t">{o.t}</span>}</button>)
    return (
      <div className="am-lado">
        {/* Guardar: relleno cuando hay algo sin guardar. El estado solo se escribe si no está todo bien. */}
        {grupo
          ? ico('guardar', `Añadir a los ${grupoEjs.length}`, aplicarGrupo, { on: hayAlgoGrupo, off: !hayAlgoGrupo || guardando || !grupoEjs.length, t: 'Añadir' })
          : ico('guardar', (nuevo ? 'Crear' : 'Guardar') + ' · ' + estado, guardar, { on: cambiado && puedeGuardar, off: !puedeGuardar, t: nuevo ? 'Crear' : 'Guardar' })}
        {(estado !== 'Todo guardado') && <span className={'am-lado-est' + (malo ? ' malo' : '')}>{guardando ? 'Guardando…' : estado}</span>}
        {enCola && nPendientes > 1 && ico('check', `Guardar todo (${nPendientes})`, guardarTodo, { off: guardando, t: 'Guardar todo' })}
        {!nuevo && !grupo && !verFicha && ico('ficha', 'Ver ficha', () => setFichaOn(true), { t: 'Ficha' })}
        {!enCola && cola.length > 1 && desdeTanda && ico('recuperar', 'Volver al ejercicio de la tanda del que saliste', () => ir(`/torno/amasar/${desdeTanda}?cola=1`), { t: 'Volver a la tanda' })}
        {enCola && (<>
          <i className="am-lado-sep"/>
          {ico('izq', 'Ejercicio anterior de los elegidos', () => irCola(-1), { off: iCola === 0 || guardando, t: 'Anterior' })}
          <span className="am-lado-est" title={deCola === 'familia' ? 'de la familia' : deCola === 'incompletos' ? 'por completar' : 'elegidos'}>{iCola + 1}/{cola.length}</span>
          {ico('der', 'Siguiente ejercicio de los elegidos', () => irCola(1), { off: iCola === cola.length - 1 || guardando, t: 'Siguiente' })}
        </>)}
        {!nuevo && !grupo && famActual && (famVecina(-1) || famVecina(1)) && (<>
          <i className="am-lado-sep"/>
          {ico('arriba', 'Familia anterior: ' + (famVecina(-1)?.nombre || ''), () => irFamilia(-1), { t: 'Familia anterior' })}
          {ico('abajo', 'Familia siguiente: ' + (famVecina(1)?.nombre || ''), () => irFamilia(1), { t: 'Familia siguiente' })}
        </>)}
        {!nuevo && !grupo && (<>
          <i className="am-lado-sep"/>
          {ico('copiar', cambiado ? 'Crear una variante (guarda antes los cambios)' : 'Crear una variante: sale copiando todo lo de este', () => { setFichaOn(true); setAnadir(null); setVariar(null); setNombreVar(`${d.nombre} · `) }, { off: cambiado, t: 'Variante' })}
          {ico('carpeta', 'Añadir a la familia: uno que ya existe o uno nuevo', () => { setFichaOn(true); setNombreVar(null); setVariar(null); setAnadir('') }, { t: 'Añadir a la familia' })}
          {ico('cambio', 'Variar: cambiar solo el agarre, el material, la posición, el apoyo o el músculo', () => { setFichaOn(true); setNombreVar(null); setAnadir(null); setVariar({ cat: 'agarre', sel: [] }) }, { t: 'Variar' })}
          {ico('mas', 'Ejercicio nuevo', () => ir(aEj('nuevo')), { t: 'Nuevo' })}
        </>)}
      </div>
    )
  })()

  return (
    <div className={`am ${fluye.current ? 'am-fluye' : ''}`}>
      <style>{`
        .am { background:#fff; margin:-16px -18px; padding:18px 22px 120px; min-height:calc(100vh - 32px); overflow:hidden }
        .am-zona { display:flex; align-items:center; justify-content:center; gap:28px; min-height:calc(100vh - 160px) }
        .am-rosco { position:relative; width:min(600px, 90vw); aspect-ratio:1; flex-shrink:0;
                    transition: transform .5s cubic-bezier(.3,.8,.3,1), width .5s ease }
        /* Con la familia a la izquierda y el panel a la derecha, el rosco cede sitio. */
        .am-abierto .am-rosco { width:min(440px, 36vw) }
        .am-ficha { width:min(460px, 44vw) }
        /* La columna de la izquierda: en el hueco libre; en pantalla estrecha, la barra de abajo. */
        /* Fija en el borde izquierdo (fuera del reparto del centro), con aire entre botones. */
        .am-lado { position:fixed; left:26px; top:96px; bottom:20px; z-index:15; width:96px; overflow-y:auto; display:flex; flex-direction:column; align-items:center; gap:14px; padding-bottom:10px }
        .am-lado-b { display:flex; flex-direction:column; align-items:center; gap:5px; border:none; background:none; cursor:pointer; font-family:inherit; padding:0; width:100% }
        .am-lado-b .c { width:50px; height:50px; border-radius:99px; border:1.5px solid var(--bd); background:#fff; color:var(--gd); display:flex; align-items:center; justify-content:center; transition:border-color .15s, background .15s }
        .am-lado-b:hover .c { border-color:var(--g); background:var(--gl) }
        .am-lado-b.on .c { background:var(--g); border-color:var(--g); color:#fff }
        .am-lado-b .t { font-size:11.5px; line-height:1.2; color:var(--gd); text-align:center }
        .am-lado-b:disabled { opacity:.4; cursor:default }
        .am-lado-est { font-size:11px; line-height:1.2; color:var(--gr); text-align:center; margin-top:-6px }
        .am-lado-est.malo { color:#8A6410 }
        .am-lado-sep { width:28px; border-top:1px solid var(--bd); margin:2px 0 }
        @media (max-width: 1150px) {
          .am-lado { left:50%; transform:translateX(-50%); top:auto; bottom:calc(22px + var(--franja-practica, 0px)); flex-direction:row; width:max-content; max-width:96vw; overflow:visible;
                     flex-wrap:wrap; justify-content:center; gap:10px; background:#fff; border-radius:22px; padding:8px 14px; box-shadow:0 12px 30px rgba(38,40,37,.18) }
          .am-lado-b { width:auto } .am-lado-b .c { width:40px; height:40px } .am-lado-b .t { font-size:10px }
          .am-lado-sep { width:0; height:30px; border-top:none; border-left:1px solid var(--bd); margin:0 2px }
          .am-lado-est { margin-top:0 }
        }
        /* LA FICHA, A PANTALLA COMPLETA: todo el ejercicio de un vistazo, en columnas. */
        .am-ficha-full { position:fixed; inset:0; z-index:40; width:auto !important; max-height:none; border-radius:0; box-shadow:none; padding:22px 32px 40px; overflow:auto }
        .am-ficha-full .am-fcab { display:flex; gap:22px; align-items:flex-start; margin-bottom:14px }
        .am-ficha-full .am-ffoto { width:220px; flex-shrink:0; border-radius:16px; overflow:hidden }
        .am-ficha-full .am-fcols { column-width:300px; column-gap:26px }
        .am-ficha-full .am-fcols > * { break-inside:avoid }
        .am-ficha-full .am-chipc { display:inline-block; font-size:12px; padding:2px 9px; border-radius:99px; margin:0 4px 4px 0; color:#fff }
        .am-ficha-full .am-chipc.borde { background:#fff; border:1.5px solid; padding:1px 8px }
        .am-tanda { position:fixed; left:max(14px, calc((100vw - 1400px) / 2)); top:110px; bottom:100px; width:86px; overflow-y:auto; z-index:15;
                    display:flex; flex-direction:column; gap:10px; padding:4px 6px 20px }
        .am-tanda-it { cursor:pointer; opacity:.62; transform:scale(.9); transform-origin:left center;
                       transition: transform .25s cubic-bezier(.2,.9,.3,1.2), opacity .2s }
        .am-tanda-it:hover { opacity:.9; transform:scale(.96) }
        .am-tanda-it.on { opacity:1; transform:scale(1); filter: drop-shadow(0 6px 14px rgba(38,40,37,.18)) }
        .am-tanda-it.on > div:first-child { outline:2.5px solid var(--g); outline-offset:-2.5px }
        .am-tanda-nom { font-size:10px; line-height:1.15; color:var(--gd); margin-top:4px; overflow:hidden; display:-webkit-box;
                        -webkit-line-clamp:2; -webkit-box-orient:vertical }
        .am-punto { position:absolute; top:6px; right:6px; width:10px; height:10px; border-radius:99px; border:2px solid #fff }
        .am-borrar { width:34px; height:34px; border-radius:99px; border:none; background:transparent; color:var(--grl);
                     cursor:pointer; display:flex; align-items:center; justify-content:center; transition: color .15s, background .15s }
        .am-borrar:hover { color:var(--red); background:#fff; box-shadow:0 3px 12px rgba(38,40,37,.12) }
        .am-accion { text-align:left; font-family:inherit; cursor:pointer; padding:12px 13px; border-radius:14px; border:1.5px solid var(--bd);
                     background:#fff; display:flex; flex-direction:column; gap:3px; transition:border-color .15s, box-shadow .15s }
        .am-accion:hover:not(:disabled) { border-color:var(--g); box-shadow:0 4px 14px rgba(90,150,158,.18) }
        .am-accion:disabled { opacity:.5; cursor:default }
        .am-accion b { font-size:13.5px; font-weight:600; color:var(--n) }
        .am-accion span { font-size:11.5px; color:var(--gr); line-height:1.35 }
        .am-fam { position:absolute; width:76px; transform:translate(-50%,-50%); cursor:pointer; opacity:.72; z-index:1;
                  transition:opacity .2s, transform .2s }
        .am-fam:hover { opacity:1; transform:translate(-50%,-50%) scale(1.06); z-index:5 }
        /* LA FAMILIA COMO PANTALLA DE ELEGIR PERSONAJE: rejilla fija a la izquierda, cada uno
           siempre en su casilla (por nombre), con su foto y su nombre entero. */
        .am-arcade { flex:0 1 min(560px, 40vw); align-self:stretch; max-height:calc(100vh - 170px); overflow:auto; padding:4px 6px 20px }
        .am-abierto .am-arcade { flex-basis:min(300px, 24vw) }
        .am-arcade h3 { font-size:12px; letter-spacing:.06em; text-transform:uppercase; color:var(--grl); font-weight:600; margin:0 0 10px; display:flex; gap:8px; align-items:baseline }
        .am-arcade h3 small { text-transform:none; letter-spacing:0; font-weight:400 }
        .am-rej { display:grid; grid-template-columns:repeat(auto-fill, minmax(118px, 1fr)); gap:12px }
        .am-abierto .am-rej { grid-template-columns:repeat(auto-fill, minmax(86px, 1fr)); gap:8px }
        .am-pj { position:relative; cursor:pointer; border-radius:14px; padding:6px; background:#fff; border:2px solid var(--bd2, #eee);
                 transition: transform .15s, border-color .15s, box-shadow .15s; text-align:center }
        .am-pj:hover { transform:translateY(-2px); border-color:var(--gm); box-shadow:0 6px 16px rgba(38,40,37,.12) }
        .am-pj.yo { border-color:var(--n); box-shadow:0 0 0 3px rgba(38,40,37,.12); cursor:default; transform:none }
        .am-pj.visto { background:var(--bl) }
        .am-pj .nom { font-size:11.5px; line-height:1.2; color:var(--n); margin-top:5px; overflow-wrap:anywhere }
        .am-abierto .am-pj .nom { font-size:10px }
        /* Al cambiar de vista la rejilla cambia con un velo (se difumina y vuelve). */
        .am-velo { animation: am-velo .35s ease }
        @keyframes am-velo { 0% { opacity:0; filter:blur(4px); transform:scale(.98) } 100% { opacity:1; filter:none; transform:none } }
        .am-pj .chips { display:flex; flex-wrap:wrap; gap:3px; justify-content:center; margin-top:4px }
        .am-pj .chips span { font-size:10px; line-height:1.2; padding:2px 6px; border-radius:99px; color:#fff }
        .am-pj .chips span.sin { color:var(--gd); background:var(--gl) }
        .am-pj .chips span.borde { background:#fff; border:1.5px solid; padding:1px 6px }
        .am-pj .chips hr { flex-basis:100%; border:none; border-top:1px dashed var(--bd); margin:3px 8px }
        .am-vistas { display:flex; flex-wrap:wrap; gap:4px; margin:-2px 0 10px }
        .am-vistas button { font-family:inherit; font-size:11.5px; padding:3px 10px; border-radius:99px; border:1px solid var(--bd); background:#fff; color:var(--gr); cursor:pointer }
        .am-vistas button.on { background:var(--n); border-color:var(--n); color:#fff }
        .am-famnav { display:flex; gap:6px; margin-bottom:8px }
        .am-famnav button { flex:1; min-width:0; font-family:inherit; font-size:11.5px; padding:5px 8px; border-radius:10px; border:1px solid var(--bd); background:#fff; color:var(--gd); cursor:pointer; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
        .am-famnav button:hover { border-color:var(--g); background:var(--gl) }
        .am-pj .info { font-size:10.5px; line-height:1.25; color:var(--gd); margin-top:3px; background:var(--gl); border-radius:6px; padding:2px 4px }
        .am-pj .marcas { position:absolute; top:4px; left:4px; right:4px; display:flex; justify-content:space-between; pointer-events:none; z-index:2 }
        .am-pj .marcas span { font-size:9.5px; font-weight:700; padding:1px 6px; border-radius:99px; background:#fff; box-shadow:0 1px 4px rgba(0,0,0,.12) }
        .am-iconos { display:inline-flex; gap:6px; align-items:center }
        .am-ico { width:36px; height:36px; border-radius:99px; border:1.5px solid var(--bd); background:#fff; color:var(--gd); cursor:pointer;
                  display:inline-flex; align-items:center; justify-content:center; transition:border-color .15s, background .15s }
        .am-ico:hover { border-color:var(--g); background:var(--gl) }
        .am-ico.on { background:var(--g); border-color:var(--g); color:#fff }
        .am-ico.rojo { color:var(--red) } .am-ico.rojo:hover { border-color:var(--red); background:#FBEAEA }
        .am-sec { padding:9px 10px; margin:0 -10px 4px; border-radius:12px; cursor:pointer; transition:background .15s }
        .am-sec:hover { background:var(--gl) }
        .am-q { cursor:pointer; transform-box:view-box; transform-origin:300px 300px;
                transition: transform .22s ease, fill .2s ease; animation: am-sale .55s cubic-bezier(.2,.9,.3,1.25) backwards }
        @keyframes am-sale { from { transform: scale(.55) rotate(-25deg); opacity:0 } to { transform:none; opacity:1 } }
        /* z-index 3: por encima del svg de los quesitos (z 2, puesto al meter la familia de fondo), que las tapaba. */
        .am-et { position:absolute; z-index:3; transform:translate(-50%,-50%); text-align:center; pointer-events:none; width:96px;
                 transition: transform .22s ease; animation: am-et .5s ease backwards }
        @keyframes am-et { from { opacity:0 } to { opacity:1 } }
.am-late { animation: am-late 1.1s ease 2 }
        @keyframes am-late { 50% { box-shadow:0 0 0 14px rgba(90,150,158,.18), 0 10px 34px rgba(38,40,37,.16) } }
        .am-fluye .am-q, .am-fluye .am-centro, .am-fluye .am-fam { animation:none }
        .am-centro { position:absolute; z-index:3; left:50%; top:50%; transform:translate(-50%,-50%); width:52%; height:52%; border-radius:50%;
                     overflow:hidden; background:#fff; box-shadow:0 10px 34px rgba(38,40,37,.16); animation: am-pella .7s cubic-bezier(.2,.9,.3,1.2) backwards }
        @keyframes am-pella { from { transform:translate(-50%,-50%) scale(.3,.15) } 60% { transform:translate(-50%,-50%) scale(1.06,.95) } to { transform:translate(-50%,-50%) } }
        .am-panel { width:min(440px, 42vw); max-height:calc(100vh - 170px); overflow:auto; background:#fff; border-radius:20px; padding:18px 20px;
                    box-shadow:0 18px 44px rgba(38,40,37,.16); animation: am-panel .4s cubic-bezier(.2,.9,.3,1.1) backwards }
        @keyframes am-panel { from { opacity:0; transform: translateX(40px) scale(.96) } to { opacity:1; transform:none } }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={() => ir('/torno?que=ejercicios')} title="Volver al taller"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
            background: '#fff', color: 'var(--gd)', borderRadius: 99, padding: '9px 15px 9px 11px', fontSize: 13,
            boxShadow: '0 3px 14px rgba(38,40,37,.14)' }}><Ic name="atras" size={15}/> Taller</button>
        <div style={{ flex: 1, textAlign: 'center' }}>
          {grupo ? (<>
            <div style={{ fontSize: 17 }}>En común a {grupoEjs.length} ejercicios</div>
            <div style={{ fontSize: 11.5, color: 'var(--gd)', maxWidth: 640, margin: '0 auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={grupoEjs.map(e => e.nombre).join('\n')}>{grupoEjs.map(e => e.nombre).join(' · ')}</div>
          </>) : (<>
            <div style={{ fontSize: 17 }}>{d.nombre || (nuevo ? 'Pella nueva' : '…')}</div>
            <div style={{ fontSize: 11.5, color: 'var(--gd)' }}>{/* Dicho claro: «Amasar · 3 de 7» no se entendía. En cuál de la tanda vas va abajo. */}
              {llenos === necesarios.length ? 'Todos los apartados rellenos' : `${llenos} de ${necesarios.length} apartados rellenos`}</div>
          </>)}
        </div>
        {!nuevo && !grupo && !cargando ? (
          <div style={{ width: 90, display: 'flex', justifyContent: 'flex-end' }}>
            <button className="am-borrar" onClick={borrar} disabled={guardando} title="Eliminar este ejercicio"><Ic name="papelera" size={15}/></button>
          </div>
        ) : <div style={{ width: 90 }}/>}
      </div>

      {/* CÓMO SE HA HECHO EN LA SALA: otra carga u otro material, y crear la variante. */}
      {!nuevo && !grupo && !cargando && <UsosMaterial ejercicioId={params.id} ir={ir}/>}

      <CuerpoAmasar {...{ lado, vistaArc, setVistaArc, infoDe, irFamilia, famAnt: famVecina(-1)?.nombre || '', famSig: famVecina(1)?.nombre || '', vistos, completo, famNombre: famActual?.nombre || '', QUESITOS, abierto, cargando, d, editor, encima, familiaAnillo, ficha, grupo, grupoEjs, nuevo, params, paso, preview, q, recien, resumen, resumenOn, rev, set, setAbierto, setD, setEncima, setFichaOn, setResumenOn, setRev, verFicha, volarA }} />

    </div>
  )
}
