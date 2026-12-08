import { supabase } from './supabase'
import { traerTodo } from './paginar'
import { comprimirImagen, MAX_EJERCICIO } from './imagen'
import { categoriaDe } from './etiquetas'
import { normalizar } from './texto'
import { TODAS_MEDIDAS, partesMedida, nombreMedida as nombreMedidaLib, CARGAS, VOLUMENES } from './medida'

// Ejercicios de la biblioteca: subida de imágenes y borrado.
//
// El bucket 'fotos' es PÚBLICO a propósito: aquí viven imágenes de ejercicios y de
// tests, que son catálogo y no datos personales. La cara de un paciente va al bucket
// privado, en `fotos.ts`.

const BUCKET = 'fotos'

/**
 * Lateralidades sugeridas al crear una variante. Estaban escritas a mano dentro de
 * BibliotecaTab; se sacan aquí porque el explorador y el taller acabarán mostrándolas.
 * No es una lista cerrada: el editor deja escribir cualquier otra.
 */
export const LATERALIDADES = ['Bilateral', 'Unilateral', 'Alterno', 'Unipodal', 'Bipodal', 'Contralateral']

/**
 * Cómo se mide un ejercicio. Decide qué campos pide la sesión y qué pregunta el taller,
 * así que no se puede dejar en blanco ni adivinar: una plancha creada con el valor por
 * defecto pediría kilos y nadie sabría por qué.
 */
// Todas las combinaciones de carga × volumen (ver lib/medida). Los tres primeros son
// los de siempre; el resto llegaron con peso corporal, bandas y distancia.
export const TIPOS_MEDIDA: { id: string, nombre: string, ayuda: string }[] = TODAS_MEDIDAS.map(id => {
  const { carga, volumen } = partesMedida(id)
  return { id, nombre: nombreMedidaLib(id),
    ayuda: `${CARGAS.find(c => c.id === carga)!.nombre} · ${VOLUMENES.find(v => v.id === volumen)!.nombre.toLowerCase()}` }
})

export const nombreMedida = (id?: string | null) => nombreMedidaLib(id)

// ---------------------------------------------------------------------------
// LO QUE LE FALTA PARA EL ROSCO DE AMASAR: los mismos quesitos que cuentan allí, para
// que "Por completar" del torno y el "x de 6" del rosco digan lo mismo. La foto no
// cuenta: sin ella sale la figura.
// ---------------------------------------------------------------------------
const conTexto = (l: any[] | null | undefined) => (l || []).some((i: any) => i?.texto?.trim())
export const FALTAS_AMASAR = [
  { k: 'etiquetas', t: 'Etiquetas', falta: (e: any) => !(e.etiquetas || []).length },
  { k: 'descripcion', t: 'Descripción', falta: (e: any) => !(e.descripcion || '').trim() },
  { k: 'medida', t: 'Cómo se mide', falta: (e: any) => !e.tipo_medida },
  { k: 'ejecucion', t: 'Ejecución', falta: (e: any) => !conTexto(e.items_ejecucion) },
  { k: 'feedbacks', t: 'Feedbacks', falta: (e: any) => !conTexto(e.feedbacks) },
  { k: 'revisar', t: 'Copiado sin revisar', falta: (e: any) => (e.por_revisar || []).length > 0 },
]
export const faltasAmasar = (e: any) => FALTAS_AMASAR.filter(f => f.falta(e)).map(f => f.k)

/* LA COLA DE AMASAR: los ejercicios que se van a ir completando uno detrás de otro.
   Va en sessionStorage (solo esta pestaña, solo esta tanda): no es un dato del centro. */
const CLAVE_COLA = 'amasar_cola'
// `de` dice de dónde sale la cola (su familia, los elegidos, los incompletos), para que el
// amasar diga «3 de 5 de la familia» y no un «3 de 3» que no se entendía.
export type DeCola = 'familia' | 'elegidos' | 'incompletos'
export function guardarCola(ids: string[], de?: DeCola) { try { sessionStorage.setItem(CLAVE_COLA, JSON.stringify(ids)); sessionStorage.setItem(CLAVE_COLA + '_de', de || '') } catch {} }
export function leerCola(): string[] { try { return JSON.parse(sessionStorage.getItem(CLAVE_COLA) || '[]') } catch { return [] } }
export function leerDeCola(): DeCola | '' { try { return (sessionStorage.getItem(CLAVE_COLA + '_de') || '') as any } catch { return '' } }
// Los elegidos para "poner en común" (rosco de varios, /torno/amasar/varios).
const CLAVE_GRUPO = 'amasar_grupo'
export function guardarGrupo(ids: string[]) { try { sessionStorage.setItem(CLAVE_GRUPO, JSON.stringify(ids)) } catch {} }
export function leerGrupo(): string[] { try { return JSON.parse(sessionStorage.getItem(CLAVE_GRUPO) || '[]') } catch { return [] } }

/**
 * PONER EN COMÚN: lo mismo a varios ejercicios de una vez.
 *
 * SOLO AÑADE, NUNCA QUITA. Etiquetas y frases se suman a las que ya tenga cada uno
 * (sin repetir, sin mirar mayúsculas ni tildes); así aplicarlo a uno ya hecho no le
 * borra nada. Lo único que se sustituye es "cómo se mide", porque solo hay uno.
 * La familia va al final: si el principal es uno de ellos, los demás cuelgan de él.
 */
export async function ponerEnComun(elegidos: any[], todos: any[], c: {
  etiquetas: string[], tipo_medida: string, ejecucion: string[], feedbacks: string[], portada_id: string | null,
  /** La familia (etiqueta) para todos: quita la que tuvieran y pone esta. */
  familia?: { id: string, todas: string[] } | null,
}) {
  const sumar = (lista: any[] | null, nuevas: string[]) => {
    const l = (lista || []).filter((i: any) => i?.texto?.trim())
    const tiene = new Set(l.map((i: any) => normalizar(i.texto).trim()))
    return [...l, ...nuevas.filter(t => !tiene.has(normalizar(t).trim())).map(texto => ({ texto }))]
  }
  for (const e of elegidos) {
    const cambio: any = {}
    if (c.etiquetas.length) cambio.etiquetas = Array.from(new Set([...(e.etiquetas || []), ...c.etiquetas]))
    // Una sola familia por ejercicio: la elegida sustituye a la que tuviera.
    if (c.familia) cambio.etiquetas = [...(cambio.etiquetas || e.etiquetas || []).filter((t: string) => !c.familia!.todas.includes(t)), c.familia.id]
    if (c.tipo_medida) cambio.tipo_medida = c.tipo_medida
    if (c.ejecucion.length) cambio.items_ejecucion = sumar(e.items_ejecucion, c.ejecucion)
    if (c.feedbacks.length) cambio.feedbacks = sumar(e.feedbacks, c.feedbacks)
    if (!Object.keys(cambio).length) continue
    const { error } = await supabase.from('ejercicios').update(cambio).eq('id', e.id)
    if (error) return { ok: false as const, error: `${e.nombre}: ${error.message}` }
  }
  if (c.portada_id) {
    const destino = todos.find(x => x.id === c.portada_id) || { id: c.portada_id }
    const raiz = destino.portada_id || destino.id
    for (const e of elegidos) {
      if (e.id === raiz || e.portada_id === raiz) continue
      const r = await moverAFamilia(e.id, destino)
      if (r.ok === false) return { ok: false as const, error: `${e.nombre}: ${r.error}` }
    }
  }
  return { ok: true as const }
}

// ---------------------------------------------------------------------------
// EJERCICIOS POR COMPLETAR
//
// Montando una sesión hace falta un ejercicio que no está en la biblioteca y no hay
// tiempo de rellenarlo entero. Se crea con lo mínimo y queda en una cola.
//
// SE CALCULA, NO SE GUARDA. No hay columna "pendiente" que alguien pueda dejar
// marcada en un ejercicio ya completo, ni al revés. La cola son los huecos que el
// ejercicio tiene AHORA MISMO, así que rellenar el último lo saca solo.
//
// Y no hay botón de "déjalo estar": completo significa completo. Si algún día un
// ejercicio no puede tener foto de verdad, se hablará entonces; hoy un silenciador
// solo serviría para que la cola no bajara nunca y acabara ignorándose.
// ---------------------------------------------------------------------------

export type ProblemaEjercicio = {
  campo: 'etiquetas' | 'imagen' | 'descripcion' | 'ejecucion'
  texto: string
  /** Rompe algo de verdad, no es solo un hueco. */
  grave?: boolean
}

/**
 * Qué le falta a un ejercicio para estar completo. Único sitio que lo decide.
 */
export function problemasDeEjercicio(ej: any): ProblemaEjercicio[] {
  const p: ProblemaEjercicio[] = []
  if (!ej) return p

  // El grave, y encima silencioso: sin etiquetas `motivoDe` no puede avisar de
  // contraindicaciones, `similaresA` no encuentra nada y no sale en ningún filtro. El
  // ejercicio funciona, pero la app deja de protegerte con él.
  if ((ej.etiquetas || []).length === 0)
    p.push({ campo: 'etiquetas', texto: 'Sin etiquetas: no avisa de contraindicaciones ni sale en los filtros', grave: true })

  if (!ej.imagen_url) p.push({ campo: 'imagen', texto: 'Sin imagen' })
  if (!(ej.descripcion || '').trim()) p.push({ campo: 'descripcion', texto: 'Sin descripción' })
  if ((ej.items_ejecucion || []).length === 0)
    p.push({ campo: 'ejecucion', texto: 'Sin ítems de ejecución correcta' })
  // Variante recién sacada: su ejecución o feedbacks son los de otro hasta que se confirman.
  if ((ej.por_revisar || []).length)
    p.push({ campo: 'ejecucion', texto: 'Ejecución o feedbacks copiados sin revisar' })

  return p
}

export const estaCompleto = (ej: any) => problemasDeEjercicio(ej).length === 0

/** Los que tienen algún hueco. Es la cola de "por completar". */
export const ejerciciosPendientes = (lista: any[] = []) => lista.filter(e => !estaCompleto(e))

/**
 * Crea un ejercicio con lo mínimo: nombre y cómo se mide.
 *
 * ES UNA FILA DE VERDAD en `ejercicios`, no un nombre suelto dentro del JSON de la
 * sesión. El `ejercicio_id` es lo que engancha el histórico de ejecución, la progresión
 * de cargas, las contraindicaciones y los criterios de ejecución; un nombre tecleado
 * funcionaría hoy y rompería todo eso sin decir nada.
 *
 * Se comprueba el nombre repetido porque crear a las prisas es justo donde nacen los
 * duplicados, y dos ejercicios iguales parten en dos la progresión del paciente.
 */
export async function crearEjercicioRapido(nombre: string, tipoMedida: string) {
  const limpio = (nombre || '').trim()
  if (!limpio) return { ok: false as const, error: 'Hace falta el nombre' }
  if (!TIPOS_MEDIDA.some(m => m.id === tipoMedida))
    return { ok: false as const, error: 'Hay que decir cómo se mide' }

  // `ilike` de Postgres distingue acentos: "flexion" no encontraba "Flexión" y se
  // colaba el duplicado. Se traen los nombres y se comparan normalizados, que es
  // como los compara quien los lee.
  // Todos: Supabase corta cada respuesta en 1000 y el duplicado podia estar detras.
  const { filas: ya } = await traerTodo((d, h) => supabase.from('ejercicios').select('id,nombre').order('id').range(d, h))
  const clon = (ya || []).find((e: any) => normalizar(e.nombre).trim() === normalizar(limpio).trim())
  if (clon) return { ok: false as const, error: `Ya existe "${clon.nombre}" en la biblioteca` }

  const { data, error } = await supabase.from('ejercicios').insert({
    nombre: limpio, descripcion: '', video_url: '', imagen_url: '',
    etiquetas: [], tipo_medida: tipoMedida,
    variantes: [], items_ejecucion: [], feedbacks: [],
  }).select().single()

  if (error || !data) return { ok: false as const, error: error?.message || 'No se pudo crear el ejercicio' }
  return { ok: true as const, ejercicio: data }
}

/**
 * Categorías que dicen si dos ejercicios se parecen.
 *
 * El material NO cuenta: un press de banca y un remo con barra comparten "Barra" y con
 * eso salían como similares, que es absurdo. Lo que los hace parecidos es qué músculo
 * trabajan, qué articulación mueven y con qué patrón — no que se usen con el mismo
 * hierro. Lo mismo con el agarre, el apoyo o la posición.
 */
export const CATEGORIAS_SIMILITUD = ['musculo', 'articulacion', 'movimiento', 'patron', 'patologia']

/* ---------------------------------------------------------------------------
 * CUÁNTO SE PARECEN DOS EJERCICIOS (0-100; 0 = no son parecidos).
 *
 * Antes se contaban las etiquetas sueltas en común, y la anatomía se guarda también en
 * `etiquetas` troceada: «Rodilla», «Extensión», «Cuádriceps»… cada una por su lado y sin
 * distinguir lo principal de lo secundario. Con eso una extensión de rodilla sentada se
 * parecía a un burpee (rodilla + extensión + cuádriceps) o a un estiramiento de isquio.
 *
 * Ahora se mira la ANATOMÍA PRINCIPAL (lo marcado con ★; si no hay nada marcado, todo):
 *  - el gesto: articulación + movimiento JUNTOS («Rodilla · Extensión», no «Extensión»);
 *  - los músculos, contando el músculo padre (Vasto medial cuenta como Cuádriceps);
 *  - el tipo de ejecución: un estiramiento no se parece a uno de fuerza;
 *  - y el techo (hasta dónde se puede cargar), que acerca o aleja.
 * Tienen que compartir al menos un gesto y un músculo principal, y la nota es cuánto
 * coinciden (lo común entre todo lo de los dos): un burpee, que mueve medio cuerpo, se
 * queda muy lejos de una extensión de rodilla aunque comparta el gesto.
 * Sin anatomía en alguno de los dos, se usa el criterio antiguo de etiquetas.
 * ------------------------------------------------------------------------- */
const EJE_ESTIRAR = ['eest', 'efnp', 'ebal', 'edin']
// 40 y no 30: el techo siempre suma algo, y con 30 volvía a colarse el burpee.
const NOTA_MINIMA = 40

function principalDe(ej: any) {
  const a = ej?.anatomia || {}
  const acc: any[] = Array.isArray(a.acc) ? a.acc : [], mus: any[] = Array.isArray(a.mus) ? a.mus : []
  const accP = acc.some(x => x.p) ? acc.filter(x => x.p) : acc
  const musP = mus.some(x => x.p) ? mus.filter(x => x.p) : mus
  const eje: string[] = Array.isArray(ej?.trabajo?.eje) ? ej.trabajo.eje : Array.isArray(ej?.eje) ? ej.eje : []
  const int: string[] = Array.isArray(ej?.trabajo?.int) ? ej.trabajo.int : Array.isArray(ej?.int) ? ej.int : []
  return { gestos: accP.map(x => `${x.a}|${x.m || ''}`), mus: musP.map(x => x.u as string), eje, techo: techoDe(int) }
}
/* EL TECHO: hasta dónde se puede cargar (la intensidad más alta que admite). Una sentadilla
   frontal con barra llega a fuerza máxima; una sentadilla al cajón sin peso, a fuerza-
   resistencia: mueven lo mismo pero no sirven para lo mismo. Sin intensidades de fuerza, 0. */
const NIVEL_TECHO: Record<string, number> = { fmax: 5, fuerza: 4, hiper: 3, fres: 2, res: 1 }
export const techoDe = (int: string[]) => Math.max(0, ...int.map(i => NIVEL_TECHO[i] || 0))
/** Lo que suma el techo según cuántos escalones los separan (igual, 1, 2, 3 o más). */
const CERCA_TECHO = [1, .7, .4, .1]
/** El músculo y sus padres (para que Vasto medial y Cuádriceps cuenten como lo mismo). */
const cachePorId = new WeakMap<any[], Record<string, any>>()
function conPadres(ids: string[], etiquetas: any[]) {
  // El índice se hace una vez por lista de etiquetas: se llama miles de veces al montar.
  let porId = cachePorId.get(etiquetas)
  if (!porId) { porId = {}; etiquetas.forEach(e => { porId![e.id] = e }); cachePorId.set(etiquetas, porId) }
  const out = new Set<string>()
  ids.forEach(id => { let q = porId![id], v = 0; out.add(id); while (q?.padre_id && v++ < 6) { q = porId![q.padre_id]; if (q && categoriaDe(etiquetas, q) === 'musculo') out.add(q.id) } })
  return out
}
const jaccard = (a: Set<string>, b: Set<string>) => {
  const u = new Set([...Array.from(a), ...Array.from(b)]).size
  return u ? Array.from(a).filter(x => b.has(x)).length / u : 0
}
const tipoEje = (eje: string[]) => new Set(eje.map(e => EJE_ESTIRAR.includes(e) ? 'estirar' : 'fuerza'))

function parecidoPorEtiquetas(a: any, b: any, etiquetas: any[]): number {
  const relevante = (id: string) => {
    if (etiquetas.length === 0) return true
    const et = etiquetas.find((e: any) => e.id === id)
    return !!et && CATEGORIAS_SIMILITUD.includes(categoriaDe(etiquetas, et))
  }
  const propias = (a?.etiquetas || []).filter(relevante)
  if (!propias.length) return 0
  const comunes = (b?.etiquetas || []).filter((id: string) => propias.includes(id)).length
  if (comunes < Math.min(2, propias.length)) return 0
  return Math.round(comunes / propias.length * 100)
}

export function parecidoEntre(a: any, b: any, etiquetas: any[] = [], cruzado = false): number {
  const pa = principalDe(a), pb = principalDe(b)
  if (!pa.gestos.length || !pb.gestos.length) return cruzado ? 0 : parecidoPorEtiquetas(a, b, etiquetas)
  const ta = tipoEje(pa.eje), tb = tipoEje(pb.eje)
  const mismoTipo = !ta.size || !tb.size || Array.from(ta).some(t => tb.has(t))
  // Normal: solo del mismo tipo (fuerza con fuerza, estirar con estirar). `cruzado`: al
  // revés, el mismo gesto del otro tipo (para el día que no puede hacer fuerza, o al revés).
  if (cruzado ? (mismoTipo || !ta.size || !tb.size) : !mismoTipo) return 0
  const ga = new Set(pa.gestos), gb = new Set(pb.gestos)
  const ma = conPadres(pa.mus, etiquetas), mb = conPadres(pb.mus, etiquetas)
  const gComun = Array.from(ga).some(g => gb.has(g))
  const mComun = !ma.size || !mb.size || Array.from(ma).some(m => mb.has(m))
  if (!gComun || !mComun) return 0
  // Gesto 45 %, músculos 35 % y techo 20 %: con el mismo movimiento, sale antes el que se
  // puede cargar parecido; el que se queda lejos baja, pero no desaparece.
  // Cruzado, el techo no cuenta: un estiramiento no tiene techo de fuerza.
  const techo = cruzado ? 1 : CERCA_TECHO[Math.min(3, Math.abs(pa.techo - pb.techo))]
  const nota = Math.round((jaccard(ga, gb) * .45 + (ma.size && mb.size ? jaccard(ma, mb) : jaccard(ga, gb)) * .35 + techo * .2) * 100)
  return nota >= NOTA_MINIMA ? nota : 0
}

/**
 * Ejercicios parecidos al dado, del más al menos parecido (con `parecidoEntre`).
 * La misma consulta estaba escrita tres veces: en la ficha del ejercicio, en el panel
 * del editor de sesión y en el explorador.
 */
export function similaresA(ejercicios: any[], ejercicio: any, max = 6, etiquetas: any[] = [], cruzado = false) {
  /* FAMILIAS: los de su propia familia ya se ven en "Familia", así que aquí no se
     repiten; y de cada familia parecida sale solo la portada, una vez. Si no, el curl
     con barra enseñaba sus propias dos variantes como "similares". */
  const raiz = (e: any) => e?.portada_id && ejercicios.some(x => x.id === e.portada_id) ? e.portada_id : e?.id
  const suya = raiz(ejercicio)
  return ejercicios
    .filter(e => e.id !== ejercicio.id && raiz(e) !== suya && raiz(e) === e.id)
    .map(e => ({ ejercicio: e, nota: parecidoEntre(ejercicio, e, etiquetas, cruzado) }))
    .filter(x => x.nota > 0)
    .sort((a, b) => b.nota - a.nota)
    .slice(0, max)
    .map(x => x.ejercicio)
}

/** Las familias (etiquetas de categoría familia) que lleva un ejercicio. */
export function familiasDe(ej: any, etiquetas: any[]): string[] {
  const fam = new Set(etiquetas.filter(e => e.categoria === 'familia').map(e => e.id))
  return ((ej?.etiquetas || []) as string[]).filter(id => fam.has(id))
}
/** A partir de esta nota, dos ejercicios cuentan como «casi lo mismo». */
export const MUY_PARECIDO = 60

/**
 * LO QUE YA HACÍA, AMPLIADO: además de los ejercicios exactos, los de su misma familia y
 * los muy parecidos. Si la semana pasada hizo peso muerto rumano con barra, el de
 * mancuernas no es «nuevo».
 */
export function ampliarPrevios(previos: Set<string>, ejercicios: any[], etiquetas: any[]): Set<string> {
  if (!previos.size) return previos
  const porId: Record<string, any> = Object.fromEntries(ejercicios.map(e => [e.id, e]))
  const hechos = Array.from(previos).map(id => porId[id]).filter(Boolean)
  const fams = new Set(hechos.flatMap(e => familiasDe(e, etiquetas)))
  const out = new Set(previos)
  ejercicios.forEach(e => {
    if (out.has(e.id)) return
    if (familiasDe(e, etiquetas).some(f => fams.has(f)) || hechos.some(h => parecidoEntre(h, e, etiquetas) >= MUY_PARECIDO)) out.add(e.id)
  })
  return out
}

/**
 * Convierte una variante en un ejercicio propio del catálogo.
 *
 * Una variante no se puede prescribir por su cuenta ni tiene criterios de ejecución
 * propios, y hasta ahora tampoco progresión separada. Cuando una variante ya es otro
 * ejercicio —tiene su técnica, sus fallos y sus objetivos— esto la saca del padre.
 *
 * Hereda del padre lo que define al movimiento (etiquetas, cómo se mide, criterios y
 * feedbacks) y se queda con lo suyo (nombre, descripción, foto y vídeo). La imagen se
 * REFERENCIA, no se copia: son el mismo fichero en el bucket y duplicarlo solo
 * ocuparía el doble.
 *
 * No borra la variante del padre: puede seguir teniendo sentido ahí, y borrarla
 * rompería el desplegable de las sesiones que ya la usan.
 */
export async function promoverVariante(padre: any, indice: number) {
  const v = (padre?.variantes || [])[indice]
  if (!v) return { ok: false as const, error: 'La variante ya no existe' }

  const nombre = (v.nombre || '').trim()
  if (!nombre) return { ok: false as const, error: 'La variante no tiene nombre' }

  const { data, error } = await supabase.from('ejercicios').insert({
    nombre: `${padre.nombre} · ${nombre}`,
    descripcion: v.descripcion || padre.descripcion || '',
    video_url: v.video_url || padre.video_url || '',
    imagen_url: v.imagen_url || padre.imagen_url || '',
    etiquetas: padre.etiquetas || [],
    tipo_medida: padre.tipo_medida || 'peso_reps',
    items_ejecucion: padre.items_ejecucion || [],
    feedbacks: padre.feedbacks || [],
    variantes: [],
  }).select().single()

  if (error || !data) return { ok: false as const, error: error?.message || 'No se pudo crear' }
  return { ok: true as const, ejercicio: data }
}

/**
 * Sube la imagen de un ejercicio, comprimida, y devuelve su URL pública.
 *
 * La ruta es fija por ejercicio (`ejercicios/{id}/foto.jpg`) para que al cambiarla se
 * sustituya en vez de acumular ficheros huérfanos, que es lo que pasaba antes con el
 * nombre basado en la extensión original: subir un PNG y luego un JPG dejaba los dos.
 */
/** Las imágenes en pantalla se enteran de la foto nueva (ver fotoCambiada). Se importa al
    vuelo para no meter un componente en la librería al cargarla. */
function avisarFoto(ejercicioId: string, url: string) {
  if (typeof window === 'undefined') return
  import('@/components/ImagenEjercicio').then(m => m.fotoCambiada(ejercicioId, url)).catch(() => {})
}

export async function subirImagenEjercicio(ejercicioId: string, file: File) {
  /* Antes los dibujos se redibujaban como vector (SVG), pero eso los dejaba en 6 colores
     planos y con el verde de la casa: se perdían las sombras y cambiaban los colores de la
     imagen descargada. Ahora se sube tal cual (en JPG con fondo blanco), con sus colores. */
  const svg: Blob | null = null
  if (svg) {
    const rutaSvg = `ejercicios/${ejercicioId}/figura.svg`
    const { error } = await supabase.storage.from(BUCKET).upload(rutaSvg, svg, { contentType: 'image/svg+xml', upsert: true })
    if (!error) {
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(rutaSvg)
      const url = `${data.publicUrl}?v=${Date.now()}`
      avisarFoto(ejercicioId, url)
      return { ok: true as const, url, vector: true }
    }
    // Si el almacén no acepta SVG, se sube como imagen normal: mejor eso que nada.
  }
  let preparado: File
  try { preparado = await comprimirImagen(file, MAX_EJERCICIO) }
  catch { return { ok: false as const, error: 'No se pudo procesar la imagen. Prueba con un JPG.' } }

  const ruta = `ejercicios/${ejercicioId}/foto.jpg`
  const { error } = await supabase.storage.from(BUCKET)
    .upload(ruta, preparado, { contentType: 'image/jpeg', upsert: true })
  if (error) return { ok: false as const, error: error.message }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(ruta)
  // La URL pública se cachea: sin el sufijo, al cambiar la foto seguirías viendo la
  // anterior porque la ruta es la misma.
  const url = `${data.publicUrl}?v=${Date.now()}`
  avisarFoto(ejercicioId, url)
  return { ok: true as const, url }
}

/**
 * Imagen de un TEST. Misma mecánica que la del ejercicio.
 *
 * Vive aquí y no en un `lib/tests.ts` propio para no tener dos formas de subir la misma
 * clase de imagen: el bucket, la compresión y el truco del sufijo contra la caché son
 * exactamente los mismos, y separarlos garantizaría que un día divergieran.
 */
export async function subirImagenTest(testId: string, file: File) {
  let preparado: File
  try { preparado = await comprimirImagen(file, MAX_EJERCICIO) }
  catch { return { ok: false as const, error: 'No se pudo procesar la imagen. Prueba con un JPG.' } }

  const ruta = `tests/${testId}/foto.jpg`
  const { error } = await supabase.storage.from(BUCKET)
    .upload(ruta, preparado, { contentType: 'image/jpeg', upsert: true })
  if (error) return { ok: false as const, error: error.message }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(ruta)
  return { ok: true as const, url: `${data.publicUrl}?v=${Date.now()}` }
}

/** Imagen de un OBJETIVO. Misma mecánica que las anteriores. */
export async function subirImagenObjetivo(objetivoId: string, file: File) {
  let preparado: File
  try { preparado = await comprimirImagen(file, MAX_EJERCICIO) }
  catch { return { ok: false as const, error: 'No se pudo procesar la imagen. Prueba con un JPG.' } }

  const ruta = `objetivos/${objetivoId}/foto.jpg`
  const { error } = await supabase.storage.from(BUCKET)
    .upload(ruta, preparado, { contentType: 'image/jpeg', upsert: true })
  if (error) return { ok: false as const, error: error.message }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(ruta)
  return { ok: true as const, url: `${data.publicUrl}?v=${Date.now()}` }
}

/** Imagen de una variante. Ruta fija por índice, mismo motivo. */
export async function subirImagenVariante(ejercicioId: string, indice: number, file: File) {
  let preparado: File
  try { preparado = await comprimirImagen(file, MAX_EJERCICIO) }
  catch { return { ok: false as const, error: 'No se pudo procesar la imagen. Prueba con un JPG.' } }

  const ruta = `ejercicios/${ejercicioId}/variante-${indice}.jpg`
  const { error } = await supabase.storage.from(BUCKET)
    .upload(ruta, preparado, { contentType: 'image/jpeg', upsert: true })
  if (error) return { ok: false as const, error: error.message }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(ruta)
  return { ok: true as const, url: `${data.publicUrl}?v=${Date.now()}` }
}

/**
 * Cuántas veces se ha usado el ejercicio. Sirve para avisar antes de borrarlo.
 *
 * Se mira `registros_ejercicio` (lo ejecutado) y no las sesiones: las sesiones
 * congelan nombre e imagen dentro de su JSON, así que sobreviven al borrado y siguen
 * viéndose igual. Lo que no se puede reconstruir es el histórico de ejecución.
 */
export async function usosDeEjercicio(ejercicioId: string) {
  const { count } = await supabase.from('registros_ejercicio')
    .select('id', { count: 'exact', head: true })
    .eq('ejercicio_id', ejercicioId)
  return count || 0
}

/**
 * Borra el ejercicio y sus imágenes.
 *
 * El histórico de `registros_ejercicio` NO se toca: guarda `ejercicio_nombre`, así que
 * las sesiones pasadas siguen contando qué se hizo aunque el ejercicio ya no exista.
 * Borrar ese rastro sería reescribir la historia clínica para limpiar el catálogo.
 */
export async function eliminarEjercicio(ejercicioId: string) {
  // Primero la fila: si falla, no se ha borrado ninguna imagen y se puede reintentar.
  const { error } = await supabase.from('ejercicios').delete().eq('id', ejercicioId)
  if (error) return { ok: false as const, error: error.message }

  // Las imágenes después, y sin bloquear: un fichero suelto en el bucket no rompe
  // nada, y fallar aquí no debe dejar el ejercicio a medio borrar.
  try {
    const { data: ficheros } = await supabase.storage.from(BUCKET).list(`ejercicios/${ejercicioId}`)
    if (ficheros && ficheros.length > 0) {
      await supabase.storage.from(BUCKET)
        .remove(ficheros.map(f => `ejercicios/${ejercicioId}/${f.name}`))
    }
  } catch { /* el ejercicio ya no existe: las imágenes sobrantes son inocuas */ }

  return { ok: true as const }
}

// ---------------------------------------------------------------------------
// FAMILIAS DE EJERCICIOS.
//
// Una variante es un ejercicio completo (sus criterios, feedbacks, objetivos y su
// propia progresión) con `portada_id` apuntando al ejercicio de portada. La familia
// tiene UN solo nivel: una variante no tiene variantes. En la biblioteca se ven las
// portadas con "N variantes" y se despliegan. Ver `entrenamiento/familias`.
// ---------------------------------------------------------------------------

/**
 * EL NOMBRE DE UNA VARIANTE se lee igual en todas las pantallas: el de su principal
 * encima, en pequeño, y debajo lo que la distingue. Si el nombre ya lleva delante el
 * del principal ("Curl con barra · Agarre ancho") se quita para no repetirlo.
 */
export function nombreCorto(nombre: string, principal?: string | null) {
  const n = String(nombre || '')
  const p = String(principal || '')
  return p && n.toLowerCase().startsWith(p.toLowerCase()) ? (n.slice(p.length).replace(/^\s*[·\-–:]\s*/, '') || n) : n
}
/** En una sola línea (listas, sesiones, registros): "Principal · Variante". */
export function nombreCompleto(nombre: string, principal?: string | null) {
  const c = nombreCorto(nombre, principal)
  return principal && c !== principal ? `${principal} · ${c}` : String(nombre || '')
}

const malE = (e: any) => ({ ok: false as const, error: e?.message || String(e) })

/** Nueva variante a partir de un ejercicio: copia lo que define el movimiento, con otro nombre. */
export async function crearVariante(base: any, nombre: string) {
  const portada = base.portada_id || base.id
  const { data, error } = await supabase.from('ejercicios').insert({
    nombre: nombre.trim(), portada_id: portada,
    descripcion: base.descripcion || '', video_url: '', imagen_url: base.imagen_url || '',
    etiquetas: base.etiquetas || [], tipo_medida: base.tipo_medida || 'peso_reps',
    items_ejecucion: base.items_ejecucion || [], feedbacks: base.feedbacks || [], variantes: [],
    // QUE TRABAJA tambien: una variante de agarre, posicion o material mueve lo mismo y
    // admite lo mismo. Sin copiarlo, cada variante nacia "sin anatomia" y no contaba en
    // filtros, zonas ni objetivos. Se cambia en el torno si esa variante es distinta.
    ...(base.anatomia ? { anatomia: base.anatomia } : {}),
    ...(base.trabajo ? { trabajo: base.trabajo } : {}),
  }).select().single()
  if (error || !data) return malE(error || 'No se pudo crear')
  return { ok: true as const, ejercicio: data }
}

/**
 * Mete un ejercicio en la familia de otro. Si el que se mueve tenía su propia
 * familia, se va entera con él: no hay variantes de variantes.
 */
export async function moverAFamilia(ejId: string, destino: any) {
  const portada = destino.portada_id || destino.id
  if (portada === ejId) return { ok: false as const, error: 'No puede ser variante de sí mismo' }
  const { error: e1 } = await supabase.from('ejercicios').update({ portada_id: portada }).eq('portada_id', ejId)
  if (e1) return malE(e1)
  const { error } = await supabase.from('ejercicios').update({ portada_id: portada }).eq('id', ejId)
  if (error) return malE(error)
  // Ya NO se renombra a «Principal · Variante»: la familia es la etiqueta, y el nombre de
  // cada uno es el suyo. Se le pone la etiqueta de familia del destino (si la tiene) para
  // que la base de datos no lo vuelva a sacar al recolocar la familia.
  const { data: dos } = await supabase.from('ejercicios').select('id,etiquetas').in('id', [ejId, portada])
  const yo = (dos || []).find((x: any) => x.id === ejId), pr = (dos || []).find((x: any) => x.id === portada)
  if (yo && pr) {
    const { data: fams } = await supabase.from('etiquetas').select('id').eq('categoria', 'familia')
    const esFam = new Set((fams || []).map((f: any) => f.id))
    const fam = (pr.etiquetas || []).find((t: string) => esFam.has(t))
    if (fam) await supabase.from('ejercicios').update({ etiquetas: [...(yo.etiquetas || []).filter((t: string) => !esFam.has(t)), fam] }).eq('id', ejId)
  }
  return { ok: true as const }
}

/** Esta variante pasa a ser la portada: la antigua y las demás cuelgan de ella. */
export async function hacerPortada(ej: any) {
  const antigua = ej.portada_id
  if (!antigua) return { ok: true as const }
  const { error: e1 } = await supabase.from('ejercicios').update({ portada_id: ej.id }).eq('portada_id', antigua).neq('id', ej.id)
  if (e1) return malE(e1)
  const { error: e2 } = await supabase.from('ejercicios').update({ portada_id: ej.id }).eq('id', antigua)
  if (e2) return malE(e2)
  const { error } = await supabase.from('ejercicios').update({ portada_id: null }).eq('id', ej.id)
  return error ? malE(error) : { ok: true as const }
}

/** Sale de su familia y queda suelto. */
export async function sacarDeFamilia(ejId: string) {
  // También se le quita la etiqueta de familia: si no, al recolocar volvería a entrar.
  const [{ data: yo }, { data: fams }] = await Promise.all([
    supabase.from('ejercicios').select('etiquetas').eq('id', ejId).maybeSingle(),
    supabase.from('etiquetas').select('id').eq('categoria', 'familia')])
  const esFam = new Set((fams || []).map((f: any) => f.id))
  const etiquetas = ((yo as any)?.etiquetas || []).filter((t: string) => !esFam.has(t))
  const { error } = await supabase.from('ejercicios').update({ portada_id: null, etiquetas }).eq('id', ejId)
  return error ? malE(error) : { ok: true as const }
}

/**
 * PARA CAMBIAR UN EJERCICIO POR OTRO «IGUAL»: los que hacen el MISMO MOVIMIENTO (sus
 * etiquetas de movimiento, p. ej. abducción de cadera), variantes de su familia
 * incluidas. Si no tiene movimiento etiquetado, los parecidos por músculo y patrón.
 * Lo usan el editor de sesiones y el taller.
 */
export function igualesA(ejercicios: any[], base: any, etiquetas: any[] = []): { titulo: string, items: any[] } {
  if (!base) return { titulo: '', items: [] }
  const movs = (base.etiquetas || []).filter((id: string) => {
    const et = etiquetas.find((x: any) => x.id === id)
    return et && categoriaDe(etiquetas, et) === 'movimiento'
  })
  const iguales = movs.length ? ejercicios
    .filter((x: any) => x.id !== base.id && movs.every((m: string) => (x.etiquetas || []).includes(m)))
    .map((x: any) => ({ x, n: (x.etiquetas || []).filter((id: string) => (base.etiquetas || []).includes(id)).length }))
    .sort((a: any, b: any) => b.n - a.n).slice(0, 24).map((o: any) => o.x) : []
  return iguales.length
    ? { titulo: `Hacen el mismo movimiento que ${base.nombre}`, items: iguales }
    : { titulo: `Parecidos a ${base.nombre}`, items: similaresA(ejercicios, base, 10, etiquetas).filter((x: any) => x.id !== base.id) }
}
