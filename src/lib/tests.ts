import { supabase } from './supabase'
import { guardarVias, abrirObjetivo, resolverViasDeTest, type Via } from './objetivos'
import { marcarVia } from './viasObjetivo'
import { revisarMetasDeTest } from './metasVia'
import { revisarMetas } from './metas'
import { hoyISO, aISO } from '@/lib/fechas'
import { evaluacionAbiertaPara, cerrarSueltaSiCompleta } from './evaluaciones'
import { guardarHallazgos, type Hallazgo } from './propuestas'

/**
 * Registrar el resultado de un test. UN SOLO SITIO.
 *
 * Registrar un test no es guardar una fila: es guardar la fila, dejar el evento en el
 * historial y mover los objetivos del paciente —los del test entero y los de cada ítem
 * marcado—. Eso estaba escrito tres veces y las tres hacían cosas distintas:
 *
 *  - La ficha hacía lo completo... salvo que al registrar un NEGATIVO no cerraba la vía
 *    del test. Se quedaba abierta para siempre y solo la cerraba el botón "resolver" de
 *    Salud, que es otro camino distinto.
 *  - La valoración SOLO guardaba la fila. Ni evento ni objetivos. Un positivo detectado
 *    en la valoración inicial —que es cuando se detectan— no abría nada, y nadie se
 *    enteraba porque la fila sí quedaba guardada.
 *  - Salud, al resolver, guardaba fila, evento y cerraba vías, pero por su cuenta.
 *
 * Mismo patrón que `lib/objetivos.ts` y `lib/alertas.ts`: la escritura y sus
 * consecuencias van en la misma función, para que no se pueda hacer una sin la otra.
 */

const hoy = () => hoyISO()

export type ResultadoTest = 'positivo' | 'negativo' | 'sin_realizar'

export type ItemTest = {
  nombre: string
  marcado?: boolean
  /** 🩺 Este ítem anota una patología (sale de otro color). Lo demás se completa en anotaciones. */
  patologia?: boolean
  /** Unidad en la que se mide, si se mide. Vacío = cualitativo, solo la casilla. */
  unidad?: string
  /** Lo medido. Se lee de `grados` en lo guardado antes de que hubiera unidades. */
  valor?: string
  /** @deprecated Booleano anterior: solo permitía grados. Se sigue leyendo. */
  tiene_grados?: boolean
  /** @deprecated Valor anterior. Se sigue leyendo. */
  grados?: string
  /** Objetivos que abre ESTE ítem al quedar marcado. Vienen del test de la biblioteca. */
  objetivos?: string[]

  // ── ÍTEM CON BARRA ────────────────────────────────────────────────────────
  // Cuando el ítem trae `regla`, deja de ser una casilla que se marca a ojo y pasa a ser
  // una MEDIDA que se decide sola. El lunge no es "¿hay restricción? sí/no": son los
  // centímetros que llega, y por debajo de 10 hay restricción. Marcarlo a mano era pedir
  // que hicieras tú la comparación cada vez, y que la hicieras igual cada vez.
  /** Extremos de la barra. `min` admite negativos: hay medidas que los tienen. */
  min?: number
  max?: number
  /** Qué valor lo hace POSITIVO (hallazgo). Sin regla, manda la casilla de siempre. */
  //
  // 'medir' es una barra SIN veredicto: se guarda el numero y se compara con la vez
  // anterior. Antes la barra solo aparecia si ponias "mayor que", "menor que"..., asi
  // que un test de fuerza general, donde lo que importa es si ha mejorado y no si pasa
  // un umbral, obligaba a inventarse un umbral.
  regla?: 'menor' | 'mayor' | 'entre' | 'fuera' | 'medir'
  /** Solo en 'medir': si mejorar es subir (fuerza, grados) o bajar (tiempo, dolor). */
  mejor?: 'mas' | 'menos'
  /**
   * Solo en 'medir' y en tests de izquierdo/derecho: el % de diferencia entre lados a
   * partir del cual el lado PEOR da positivo. La fuerza "buena" depende de demasiadas
   * cosas para poner un umbral fijo; la diferencia con el otro lado no.
   */
  asimetria?: number
  /** Lo que midió el OTRO lado. No viene de la biblioteca: se pone al evaluar. */
  otro?: number
  /**
   * Solo en 'medir': el veredicto puesto A MANO al pasar el test. Manda sobre la
   * asimetría. La fuerza o los grados no siempre se pueden leer con una regla, y
   * quien lo está mirando sabe si es un hallazgo o no.
   */
  manual?: 'positivo' | 'negativo'
  umbral?: number
  /** Segundo extremo, solo en 'entre' y 'fuera'. */
  umbral2?: number
}

/** true si el ítem se mide para comparar, sin decidir positivo ni negativo. */
export const soloMideItem = (i: any) => i?.regla === 'medir' && mide(i) && i?.manual == null && asimetriaDe(i) == null

/**
 * LA DIFERENCIA ENTRE LADOS de un ítem que solo mide. null si no hay con qué
 * compararlo: sin % puesto, o sin el valor de alguno de los dos lados. En ese caso
 * el ítem sigue siendo una medida sin veredicto, como antes.
 *
 * Solo da positivo el lado PEOR (el más débil si mejor es más alto). El otro lado
 * sale negativo: está bien, es el de referencia.
 */
export function asimetriaDe(i: any): { pct: number, debil: boolean, hallazgo: boolean } | null {
  const lim = Number(i?.asimetria)
  if (i?.regla !== 'medir' || !(lim > 0)) return null
  const v = parseFloat(valorDe(i))
  const o = i?.otro == null ? NaN : Number(i.otro)
  if (!isFinite(v) || !isFinite(o)) return null
  const ref = Math.max(Math.abs(v), Math.abs(o))
  if (ref === 0) return { pct: 0, debil: false, hallazgo: false }
  const pct = Math.abs(v - o) / ref * 100
  const debil = i.mejor === 'menos' ? v > o : v < o
  return { pct, debil, hallazgo: debil && pct > lim }
}

export const ladoOpuesto = (l?: string | null) => l === 'izquierdo' ? 'derecho' : l === 'derecho' ? 'izquierdo' : null

/**
 * Le pone a cada ítem con asimetría lo que midió el otro lado (`otro`), emparejando
 * por nombre. Hace falta antes de evaluar: un lado solo no sabe si es el débil.
 */
export function conOtroLado(items: any[], otros?: any[] | null): any[] {
  const n = (x: any) => String(x || '').toLowerCase().trim()
  return (items || []).map((i: any) => {
    if (!(i?.regla === 'medir' && Number(i?.asimetria) > 0)) return i
    const o = (otros || []).find((x: any) => n(x?.nombre) === n(i?.nombre))
    const ov = o ? parseFloat(valorDe(o)) : NaN
    return { ...i, otro: isFinite(ov) ? ov : undefined }
  })
}

/**
 * Un test hecho solo de medidas sin veredicto. No cierra objetivos por su resultado:
 * su "negativo" no significa "esta bien", significa que ningun item decide nada.
 */
export const soloMide = (items: any[]) => (items || []).length > 0 && (items || []).every(soloMideItem)

/** true si el ítem se rellena con la barra y no con la casilla. */
export const tieneBarra = (i: any) => !!i?.regla && mide(i)

/**
 * ¿Este ítem es un hallazgo? null si todavía no se ha medido.
 *
 * Se separa de `resultadoDeItems` para poder pintarlo ítem a ítem mientras se rellena: hay
 * que ver que ese número concreto está fuera de rango, no solo el veredicto del test.
 */
export function evaluaItem(item: any): boolean | null {
  if (!tieneBarra(item)) return null
  // El veredicto a mano vale aunque no se haya escrito el número.
  if (item.regla === 'medir' && (item.manual === 'positivo' || item.manual === 'negativo')) return item.manual === 'positivo'
  const v = parseFloat(valorDe(item))
  if (!isFinite(v)) return null
  const a = Number(item.umbral)
  const b = Number(item.umbral2)
  switch (item.regla) {
    case 'menor': return v < a
    case 'mayor': return v > a
    case 'entre': return v >= Math.min(a, b) && v <= Math.max(a, b)
    case 'fuera': return v < Math.min(a, b) || v > Math.max(a, b)
    // Solo medir no decide nada... salvo que compare lados y tenga los dos.
    // A mano manda; si no, la asimetría si la hay.
    case 'medir': {
      /* «SOLO MEDIR» CON UN MÍNIMO NORMAL (umbral): en los rangos del DynaMo, que ya comparan
         los dos lados, también es hallazgo quedar por debajo de lo normal. */
      const as = asimetriaDe(item)
      const tieneMin = item.umbral !== undefined && item.umbral !== null && item.umbral !== '' && isFinite(a)
      const bajo = tieneMin ? (item.mejor === 'menos' ? v > a : v < a) : null
      if (as?.hallazgo || bajo) return true
      return as ? false : bajo
    }
    default: return null
  }
}

/** La regla en una línea, para que se lea al rellenar y no haya que recordarla. */
export function textoRegla(item: any): string {
  if (!tieneBarra(item)) return ''
  const u = unidadDe(item).simbolo.trim()
  const a = item.umbral, b = item.umbral2
  switch (item.regla) {
    case 'menor': return `Positivo por debajo de ${a}${u}`
    case 'mayor': return `Positivo por encima de ${a}${u}`
    case 'entre': return `Positivo entre ${Math.min(a, b)} y ${Math.max(a, b)}${u}`
    case 'fuera': return `Positivo fuera de ${Math.min(a, b)}–${Math.max(a, b)}${u}`
    case 'medir': return Number(item.asimetria) > 0
      ? `Positivo si este lado rinde más de un ${item.asimetria}% peor que el otro${a !== undefined && a !== null && a !== '' ? ` o ${item.mejor === 'menos' ? 'por encima' : 'por debajo'} de ${a}${u}` : ''}`
      : `Sin positivo · mejor cuanto más ${item.mejor === 'menos' ? 'bajo' : 'alto'}`
    default: return ''
  }
}

/**
 * En qué se puede medir un ítem.
 *
 * Antes solo había grados: `tiene_grados`, un booleano, y el símbolo `°` escrito a mano
 * en la valoración, la ficha, Salud y la biblioteca. Con eso, media biblioteca de tests
 * no se podía escribir: la sentadilla a una pierna se mide en segundos, el sit-and-reach
 * en centímetros y el sentarse-levantarse en repeticiones. Anotarlos en una casilla que
 * pinta un grado no es un apaño, es un dato falso.
 *
 * La unidad va por ÍTEM y no por test: un mismo test tiene ítems cualitativos —"hay dolor
 * en el arco medio"— y medidos, y forzar a elegir una de las dos naturalezas por test
 * obligaría a partir en dos tests lo que en la camilla es uno.
 */
export const UNIDADES = [
  { id: '', nombre: 'Sin medida', simbolo: '' },
  { id: 'grados', nombre: 'Grados', simbolo: '°' },
  { id: 'cm', nombre: 'Centímetros', simbolo: ' cm' },
  { id: 'segundos', nombre: 'Segundos', simbolo: ' s' },
  { id: 'repeticiones', nombre: 'Repeticiones', simbolo: ' reps' },
  { id: 'kg', nombre: 'Kilos', simbolo: ' kg' },
  // Las escalas clínicas puntúan, no miden: Ashworth va de 0 a 4, Berg de 0 a 56. Sin esto
  // habría que anotarlas en "repeticiones", que es escribir un dato falso en un campo que
  // luego se pinta como "3 reps" en el historial.
  { id: 'puntos', nombre: 'Puntos', simbolo: ' pts' },
  { id: 'metros', nombre: 'Metros', simbolo: ' m' },
  { id: 'meses', nombre: 'Meses', simbolo: ' meses' },
] as const

/** La unidad de un ítem. Lo guardado con el booleano antiguo se lee como grados. */
export function unidadDe(item: any) {
  const id = item?.unidad ?? (item?.tiene_grados ? 'grados' : '')
  return UNIDADES.find(u => u.id === id) || UNIDADES[0]
}

/** true si el ítem lleva un número al lado de la casilla. */
export const mide = (item: any) => unidadDe(item).id !== ''

/** Lo medido, tolerando el nombre de campo anterior. */
export const valorDe = (item: any): string => String(item?.valor ?? item?.grados ?? '')

/** "35°", "12 cm", o vacío si no se midió. Es lo que se pinta en todas partes. */
export function textoMedida(item: any): string {
  const v = valorDe(item)
  if (!v) return ''
  return v + unidadDe(item).simbolo
}

/** El nombre con el que se refiere uno a un ítem en los avisos. */
const nombreItem = (it: any, i: number) => String(it?.nombre || '').trim() || `ítem ${i + 1}`

/**
 * Los ítems con barra que todavía no se han medido.
 *
 * Una barra sin valor NO es un cero ni un "no hay hallazgo": es una medición que no se ha
 * hecho. `resultadoDeItems` la trata como no marcada, que para un test de tres barras con
 * una sola medida significa anunciar "negativo · calculado automáticamente" habiendo
 * mirado un tercio del test. El cálculo se deja como está —cambiarlo rompería los tests
 * que sí se rellenan enteros— pero quien decide tiene que ver qué le falta.
 */
export function medicionesPendientes(items: any[]): string[] {
  return (items || [])
    .map((it, i) => ({ it, nombre: nombreItem(it, i) }))
    .filter(x => tieneBarra(x.it) && valorDe(x.it) === '')
    .map(x => x.nombre)
}

/* ─── TESTS DE PUNTUACIÓN ───────────────────────────────────────────────────
 *
 * Hay tests que no se resuelven ítem a ítem sino por el TOTAL. El FPI-6 puntúa seis
 * observaciones de -2 a +2 y lo que dice del pie sale de la suma: de -12 a -5 muy
 * supinado, de 0 a 5 normal, 10 o más muy pronado. Los ítems por separado no significan
 * nada, y forzarlos a "positivo si alguno está marcado" convierte una escala en un sí/no.
 *
 * El tipo va en `logica`, donde ya viven 'cualquiera' y 'todos', porque decide exactamente
 * lo mismo que ellas: cómo se pasa de los ítems al veredicto.
 *
 * El positivo/negativo NO desaparece: es lo que mueve objetivos, vías y contraindicaciones
 * en el resto de la app. Lo decide la BANDA en la que cae el total, y cada banda dice si
 * caer ahí es un hallazgo. Así "Normal" sale negativo y "Pronado" positivo sin que nada
 * más abajo tenga que enterarse de que este test es de otro tipo.
 */

export type Banda = {
  /** Techo de la banda, incluido. Manda la primera que lo alcance. */
  hasta: number
  etiqueta: string
  /** Si caer aquí cuenta como hallazgo. Es lo que se traduce a positivo/negativo. */
  hallazgo: boolean
  /**
   * Los objetivos que abre caer en ESTA banda.
   *
   * La banda es, en un test de puntuación, lo que el ítem es en uno de casillas: el sitio
   * concreto del que cuelga el trabajo. Un FPI-6 positivo no dice qué hacer —un pie
   * supinado y uno pronado piden lo contrario— y la banda sí.
   *
   * Por eso se cuelgan desde el test y no desde el objetivo: así todos los objetivos se
   * enganchan igual, y una misma banda puede abrir varios —fortalecer peroneos, liberar la
   * planta, ganar movilidad— cada uno con su específico.
   */
  objetivos?: string[]
  /** Qué específico de cada objetivo concreta esta banda. Igual que en los ítems. */
  objetivos_mov?: Record<string, string>
}

/** true si el test se resuelve por el total de sus ítems. */
export const esSuma = (test: any) => test?.logica === 'suma'

/** Las bandas ordenadas por techo. Se guardan en el orden en que se escriban. */
export function bandasDe(test: any): Banda[] {
  return (Array.isArray(test?.bandas) ? test.bandas : [])
    .filter((b: any) => b && b.hasta !== '' && b.hasta !== null && isFinite(Number(b.hasta)))
    .map((b: any) => ({
      hasta: Number(b.hasta), etiqueta: String(b.etiqueta || ''), hallazgo: !!b.hallazgo,
      objetivos: Array.isArray(b.objetivos) ? b.objetivos : [],
      objetivos_mov: (b.objetivos_mov && typeof b.objetivos_mov === 'object') ? b.objetivos_mov : {},
    }))
    .sort((a: Banda, b: Banda) => a.hasta - b.hasta)
}

/**
 * El total. `null` si falta algún ítem por puntuar.
 *
 * Una suma incompleta no es una suma más pequeña: es que no hay resultado. Aquí sí se
 * puede ser tajante, al revés que con las barras sueltas, donde cada ítem se sostiene solo.
 */
export function puntuacionDe(items: any[]): number | null {
  const lista = items || []
  if (lista.length === 0) return null
  const valores = lista.map(i => { const v = valorDe(i); return v === '' ? NaN : parseFloat(v) })
  if (valores.some(v => !isFinite(v))) return null
  return valores.reduce((a, b) => a + b, 0)
}

/** Los ítems que quedan por puntuar. Para poder decir QUÉ falta, no solo que falta. */
export function puntuacionesPendientes(items: any[]): string[] {
  return (items || [])
    .map((it, i) => ({ it, nombre: nombreItem(it, i) }))
    .filter(x => valorDe(x.it) === '')
    .map(x => x.nombre)
}

/**
 * En qué banda cae un total. `null` si no cae en ninguna: eso es un test mal configurado
 * y hay que decirlo, no repartirlo al extremo más cercano y dar un veredicto inventado.
 */
export function bandaDe(test: any, total: number | null): Banda | null {
  if (total === null) return null
  return bandasDe(test).find(b => total <= b.hasta) || null
}

/** Hasta dónde puede llegar el total, según los mín/máx de los ítems. */
export function rangoTotal(items: any[]): { min: number, max: number } | null {
  const lista = items || []
  if (lista.length === 0) return null
  let min = 0, max = 0
  for (const i of lista) {
    const a = Number(i?.min), b = Number(i?.max)
    if (!isFinite(a) || !isFinite(b)) return null
    min += a; max += b
  }
  return { min, max }
}

/* ─── TESTS CONTRA BAREMO ───────────────────────────────────────────────────
 *
 * El otro tipo que faltaba. En el fitness de mayores no hay un total que sumar: son seis
 * pruebas independientes —sentarse y levantarse en 30 s, flexiones de brazo, levantarse y
 * andar 2,4 m— y cada una se compara con SU norma, que depende del sexo y de la edad.
 * Sumarlas sería sumar segundos con repeticiones, que da un número sin significado.
 *
 * Lo que sí se puede contar es CUÁNTAS pruebas quedan por debajo de su norma, y ese
 * recuento cae en las mismas bandas que un test de puntuación. Así no hay una tercera
 * mecánica: 'suma' y 'baremo' se diferencian solo en de dónde sale el número.
 *
 * Y una cosa que aquí importa más que en ningún otro tipo: si falta el sexo, falta la
 * fecha de nacimiento, o el paciente cae fuera de los tramos de la tabla, el test NO tiene
 * resultado. Dar un negativo ahí sería decir "está bien" sobre alguien a quien no se ha
 * podido comparar con nada.
 */

export type FilaBaremo = {
  /** Nombre del ítem al que se aplica, tal cual está escrito en `items`. */
  item: string
  /** 'hombre' | 'mujer'. Vacío = vale para cualquiera. */
  sexo?: string
  edad_min?: number
  edad_max?: number
  /** El intervalo NORMAL. Los dos son opcionales por separado: hay pruebas donde más es
   *  mejor (repeticiones, normal ≥ min) y otras donde menos lo es (segundos, normal ≤ max). */
  min?: number
  max?: number
  fuente?: string
}

export type ContextoPaciente = { sexo?: string | null, edad?: number | null }

export const esBaremo = (test: any) => test?.logica === 'baremo'

export function baremosDe(test: any): FilaBaremo[] {
  return (Array.isArray(test?.baremos) ? test.baremos : []).filter((b: any) => b && String(b.item || '').trim())
}

/** Edad cumplida en una fecha. Sin fecha de nacimiento no hay edad, y eso se dice. */
export function edadEn(fechaNacimiento?: string | null, fecha?: string): number | null {
  if (!fechaNacimiento) return null
  const n = new Date(String(fechaNacimiento).slice(0, 10) + 'T12:00:00')
  const d = new Date((fecha ? String(fecha).slice(0, 10) : hoy()) + 'T12:00:00')
  if (!isFinite(n.getTime()) || !isFinite(d.getTime())) return null
  let e = d.getFullYear() - n.getFullYear()
  const m = d.getMonth() - n.getMonth()
  if (m < 0 || (m === 0 && d.getDate() < n.getDate())) e--
  return e >= 0 && e < 130 ? e : null
}

/** Cuánto de concreta es una fila. Gana la más concreta cuando encajan varias. */
const concrecion = (b: FilaBaremo) => (b.sexo ? 2 : 0) + (b.edad_min != null || b.edad_max != null ? 1 : 0)

/**
 * La fila de baremo que aplica a un ítem para este paciente.
 *
 * Se empareja por NOMBRE del ítem, igual que las metas se emparejan con el movimiento:
 * es lo que permite escribir la tabla una vez y que siga valiendo al reordenar los ítems.
 */
export function baremoDe(test: any, nombre: any, ctx: ContextoPaciente): FilaBaremo | null {
  const n = String(nombre || '').trim().toLowerCase()
  if (!n) return null
  const encaja = (b: FilaBaremo) => {
    // Una fila con sexo no vale para un paciente sin sexo: no es que valga "para
    // cualquiera", es que no se sabe cuál mirar.
    if (b.sexo && b.sexo !== (ctx.sexo || '')) return false
    if (b.edad_min != null && (ctx.edad == null || ctx.edad < Number(b.edad_min))) return false
    if (b.edad_max != null && (ctx.edad == null || ctx.edad > Number(b.edad_max))) return false
    return true
  }
  return baremosDe(test)
    .filter(b => String(b.item).trim().toLowerCase() === n)
    .filter(encaja)
    .sort((a, b) => concrecion(b) - concrecion(a))[0] || null
}

/** ¿Está el valor dentro de su norma? null si no se puede saber. */
export function dentroDeNorma(fila: FilaBaremo | null, valor: any): boolean | null {
  if (!fila) return null
  const v = parseFloat(String(valor))
  if (!isFinite(v)) return null
  const tieneMin = fila.min !== undefined && fila.min !== null && isFinite(Number(fila.min))
  const tieneMax = fila.max !== undefined && fila.max !== null && isFinite(Number(fila.max))
  if (!tieneMin && !tieneMax) return null
  if (tieneMin && v < Number(fila.min)) return false
  if (tieneMax && v > Number(fila.max)) return false
  return true
}

/** La norma en una línea, para leerla al lado del número mientras se rellena. */
export function textoNorma(fila: FilaBaremo | null, item?: any): string {
  if (!fila) return ''
  const u = item ? unidadDe(item).simbolo.trim() : ''
  const tieneMin = fila.min !== undefined && fila.min !== null
  const tieneMax = fila.max !== undefined && fila.max !== null
  if (tieneMin && tieneMax) return `Normal entre ${fila.min} y ${fila.max}${u}`
  if (tieneMin) return `Normal a partir de ${fila.min}${u}`
  if (tieneMax) return `Normal hasta ${fila.max}${u}`
  return ''
}

export type EvaluacionBaremo = {
  /** Por qué no se puede resolver. null = sí se puede. */
  motivo: string | null
  filas: { nombre: string, valor: string, baremo: FilaBaremo | null, dentro: boolean | null }[]
  /** Ítems por debajo de su norma. null si no se puede resolver. */
  fallos: number | null
}

export function evaluarBaremo(test: any, items: any[], ctx: ContextoPaciente): EvaluacionBaremo {
  const filas = (items || []).map((it, i) => {
    const baremo = baremoDe(test, it?.nombre, ctx)
    return { nombre: nombreItem(it, i), valor: valorDe(it), baremo, dentro: dentroDeNorma(baremo, valorDe(it)) }
  })

  let motivo: string | null = null
  if (filas.length === 0) motivo = 'El test no tiene ítems que comparar.'
  else if (!ctx.sexo) motivo = 'Falta el sexo del paciente. Los baremos se leen por sexo y edad, así que sin él no hay con qué comparar.'
  else if (ctx.edad == null) motivo = 'Falta la fecha de nacimiento del paciente. Los baremos se leen por sexo y edad.'
  else {
    const sinMedir = filas.filter(f => f.valor === '').map(f => f.nombre)
    const sinTabla = filas.filter(f => f.valor !== '' && !f.baremo).map(f => f.nombre)
    if (sinMedir.length > 0) motivo = `Falta medir: ${sinMedir.join(', ')}.`
    else if (sinTabla.length > 0) motivo = `No hay baremo para ${sinTabla.join(', ')} en ${ctx.sexo} de ${ctx.edad} años. Añádelo en la biblioteca: sin él, este test no significa nada.`
  }

  return { motivo, filas, fallos: motivo ? null : filas.filter(f => f.dentro === false).length }
}

/**
 * Qué le falta a un test de la biblioteca para poder guardarse.
 *
 * Un ítem con `regla` pero sin umbral, o sin barra de mín/máx, no da error al guardar: se
 * guarda tal cual y el fallo aparece semanas después con el paciente delante, en forma de
 * barra que va de 0 a 100 por defecto o de regla que nunca se cumple. El sitio donde se
 * toma la decisión es este formulario, así que el aviso va aquí.
 *
 * Devuelve la lista de problemas en el mismo orden en que se leen en pantalla. Vacía = se
 * puede guardar.
 */
export function problemasDelTest(test: any): string[] {
  const p: string[] = []
  // '' y null son "sin poner"; Number() los convertiría en 0 y daría por válido un umbral
  // que nadie ha escrito.
  const num = (v: any) => (v === '' || v === null || v === undefined) ? NaN : Number(v)

  if (!String(test?.nombre || '').trim()) p.push('El test no tiene nombre.')

  const items: any[] = test?.items || []
  items.forEach((it, i) => {
    const como = `«${nombreItem(it, i)}»`

    if (!String(it?.nombre || '').trim()) {
      p.push(`${como}: sin nombre. El nombre del ítem es lo que empareja la meta con el movimiento del objetivo, así que en blanco no resuelve nada.`)
    }
    // En suma y en baremo la regla por ítem no decide nada; se revisa en su propio bloque.
    if (!it?.regla || esSuma(test) || esBaremo(test)) return

    if (!mide(it)) {
      p.push(`${como}: tiene regla pero no tiene unidad, así que la regla se ignora y el ítem vuelve a ser una casilla. Ponle unidad o quítale la regla.`)
      return
    }

    // Solo medir: no hay umbral, y el limite de la barra es opcional (sin maximo se
    // escribe el numero). Lo unico que puede estar mal es un rango al reves.
    if (it.regla === 'medir') {
      const mn = num(it.min), mx = num(it.max)
      if (isFinite(mn) && isFinite(mx) && mn >= mx) p.push(`${como}: el mínimo de la barra (${mn}) no es menor que el máximo (${mx}).`)
      return
    }

    const dos = it.regla === 'entre' || it.regla === 'fuera'
    const a = num(it.umbral), b = num(it.umbral2)
    if (!isFinite(a)) p.push(`${como}: falta el valor del umbral.`)
    if (dos && !isFinite(b)) p.push(`${como}: la regla «${it.regla}» necesita dos valores y solo tiene uno.`)

    const min = num(it.min), max = num(it.max)
    if (!isFinite(min) || !isFinite(max)) {
      p.push(`${como}: la barra no tiene mínimo y máximo. Sin ellos se pinta de 0 a 100, que casi nunca es el rango real.`)
      return
    }
    if (min >= max) { p.push(`${como}: el mínimo de la barra (${min}) no es menor que el máximo (${max}).`); return }

    for (const u of [a, ...(dos ? [b] : [])]) {
      if (isFinite(u) && (u < min || u > max)) {
        p.push(`${como}: el umbral ${u} queda fuera de la barra ${min}–${max}, así que nunca se podrá alcanzar.`)
      }
    }
  })

  if (esSuma(test)) {
    if (items.length === 0) p.push('Un test de puntuación necesita ítems: el resultado es la suma de todos.')

    items.forEach((it, i) => {
      const como = `«${nombreItem(it, i)}»`
      if (!mide(it)) {
        p.push(`${como}: en un test de puntuación todos los ítems puntúan, así que necesita unidad. Para el FPI-6, puntos.`)
      } else if (!isFinite(num(it.min)) || !isFinite(num(it.max))) {
        p.push(`${como}: falta el mínimo o el máximo. Sin ellos no se sabe hasta dónde puede llegar el total ni se puede pintar el selector.`)
      } else if (num(it.min) >= num(it.max)) {
        p.push(`${como}: el mínimo (${it.min}) no es menor que el máximo (${it.max}).`)
      }
      if (it?.regla) p.push(`${como}: tiene regla propia, y en un test de puntuación el veredicto lo da el total. Quítasela para que no parezca que decide algo.`)
    })

    p.push(...problemasDeBandas(test, rangoTotal(items)?.max, 'el total'))
  }

  if (esBaremo(test)) {
    if (items.length === 0) p.push('Un test de baremo necesita ítems: cada uno se compara con su norma.')
    const filas = baremosDe(test)
    const nombres = items.map((it, i) => nombreItem(it, i).toLowerCase())

    items.forEach((it, i) => {
      const como = `«${nombreItem(it, i)}»`
      if (it?.regla) p.push(`${como}: tiene regla propia, y en un test de baremo el umbral lo pone la tabla de normas. Quítasela para que no parezca que decide algo.`)
      if (!mide(it)) { p.push(`${como}: en un test de baremo todos los ítems se miden, así que necesita unidad.`); return }
      const suyas = filas.filter(b => String(b.item).trim().toLowerCase() === nombreItem(it, i).toLowerCase())
      if (suyas.length === 0) p.push(`${como}: no tiene ninguna condición de baremo. Sin norma no se puede decir si el resultado está bien o mal.`)
    })

    filas.forEach((b, i) => {
      const como = `Condición ${i + 1} (${b.item || 'sin ítem'})`
      if (!nombres.includes(String(b.item).trim().toLowerCase())) {
        p.push(`${como}: no coincide con ningún ítem del test. Se empareja por nombre, así que un ítem renombrado deja su baremo huérfano.`)
      }
      const min = num(b.min), max = num(b.max)
      if (!isFinite(min) && !isFinite(max)) p.push(`${como}: no dice ni mínimo ni máximo, así que no marca ninguna norma.`)
      if (isFinite(min) && isFinite(max) && min > max) p.push(`${como}: el mínimo normal (${b.min}) es mayor que el máximo (${b.max}).`)
      const eMin = num(b.edad_min), eMax = num(b.edad_max)
      if (isFinite(eMin) && isFinite(eMax) && eMin > eMax) p.push(`${como}: el tramo de edad va de ${b.edad_min} a ${b.edad_max}, al revés.`)
      if (b.sexo && b.sexo !== 'hombre' && b.sexo !== 'mujer') p.push(`${como}: el sexo «${b.sexo}» no es ni hombre ni mujer, así que no va a encajar con ningún paciente.`)
    })

    // El número que cae en las bandas es cuántos ítems fallan: como mucho, todos.
    p.push(...problemasDeBandas(test, items.length, 'el recuento de pruebas por debajo de la norma'))
  }

  return p
}

/** Lo que le puede faltar a un juego de bandas, sea de suma o de baremo. */
function problemasDeBandas(test: any, techoNecesario: number | undefined, queEs: string): string[] {
  const p: string[] = []
  const bandas = bandasDe(test)
  if (bandas.length === 0) {
    p.push(`No hay bandas. Sin ellas ${queEs} es un número suelto y el test no puede dar ni positivo ni negativo.`)
  } else {
    if (bandas.some(b => !b.etiqueta.trim())) p.push('Hay bandas sin nombre. El nombre de la banda es lo que se guarda en el historial y lo que se lee luego.')
    // Aquí se avisaba de las bandas que no abrían ningún objetivo. Ya no cuelga nada de
    // la banda: el objetivo se engancha a ella desde "Cómo se evalúa".
    const techos = bandas.map(b => b.hasta)
    if (new Set(techos).size !== techos.length) p.push('Hay dos bandas con el mismo techo: la segunda nunca se alcanzaría.')
    const ultima = bandas[bandas.length - 1].hasta
    if (techoNecesario !== undefined && isFinite(techoNecesario) && ultima < techoNecesario) {
      p.push(`La última banda llega hasta ${ultima} y ${queEs} puede llegar a ${techoNecesario}. Por encima no caería en ninguna banda y el test se quedaría sin resultado.`)
    }
  }
  return p
}

/**
 * El resultado que sale de los ítems.
 *
 * `logica: 'todos'` exige que estén todos marcados; cualquier otra cosa, con uno basta.
 * Si el test no tiene ítems manda lo que se haya elegido a mano.
 *
 * SIN REALIZAR NO SE PISA. Un test con ítems y ninguno marcado podría calcularse como
 * negativo, pero "no se lo hice" y "se lo hice y salió limpio" no son lo mismo: lo
 * segundo es un hallazgo clínico y lo primero un hueco. La valoración deja marcar una u
 * otra a propósito y aquí se respeta.
 */
export function resultadoDeItems(items: ItemTest[], logica?: string, aMano: ResultadoTest = 'positivo'): ResultadoTest {
  if (aMano === 'sin_realizar') return 'sin_realizar'
  if (!items || items.length === 0) return aMano
  // El ítem con barra no se marca: lo decide su valor. Se traduce a marcado y a partir de
  // ahí manda la misma lógica de siempre, para no tener dos formas de resolver un test.
  const marcado = (i: ItemTest) => tieneBarra(i) ? evaluaItem(i) === true : !!i.marcado
  const marcados = items.filter(marcado).length
  if (logica === 'todos') return marcados === items.length ? 'positivo' : 'negativo'
  return marcados > 0 ? 'positivo' : 'negativo'
}

/**
 * El veredicto de un test entero. ES LO QUE HAY QUE LLAMAR DESDE FUERA.
 *
 * `resultadoDeItems` solo sabe de casillas. Quien tuviera el `logica` a mano podía
 * llamarlo con un test de puntuación y recibir un "negativo" salido de contar casillas que
 * en ese test no existen, sin que nada fallara. Por eso lo que se pasa aquí es el TEST, no
 * su lógica suelta: las bandas viven en él.
 */
export function resultadoDeTest(test: any, items: ItemTest[], aMano: ResultadoTest = 'positivo', ctx?: ContextoPaciente): ResultadoTest {
  if (aMano === 'sin_realizar') return 'sin_realizar'
  // Suma y baremo acaban igual: un número que cae en una banda. Cambia de dónde sale el
  // número —el total de los ítems, o cuántos quedan por debajo de su norma—.
  const numero = esSuma(test) ? puntuacionDe(items)
    : esBaremo(test) ? evaluarBaremo(test, items, ctx || {}).fallos
    : undefined
  if (numero === undefined) return resultadoDeItems(items, test?.logica, aMano)
  // Número incompleto, o número que no cae en ninguna banda: NO hay veredicto. Devolver
  // 'negativo' aquí sería exactamente el fallo que estos tipos vienen a evitar.
  const banda = bandaDe(test, numero)
  if (!banda) return 'sin_realizar'
  return banda.hallazgo ? 'positivo' : 'negativo'
}

/** Fecha de revisión por defecto, a partir de la frecuencia del test. Vacío si no la tiene. */
export function fechaRevisionDe(test: any): string {
  if (!test?.frecuencia_meses) return ''
  const d = new Date()
  d.setMonth(d.getMonth() + Number(test.frecuencia_meses))
  return aISO(d)
}

export type DatosResultado = {
  /** Solo se usa si el test no tiene ítems; con ítems lo decide la lógica. */
  resultado?: ResultadoTest
  items?: ItemTest[]
  observaciones?: string
  lado?: string
  fechaRepeticion?: string | null
  /** Por defecto hoy. La valoración registra con la fecha del día igualmente. */
  fecha?: string
  /** De dónde viene, para que el historial lo diga: 'la valoración', 'la ficha'... */
  contexto?: string
  /** Los ítems del OTRO lado, pasados a la vez. Solo los usa la asimetría. */
  otrosItems?: ItemTest[] | null
}

export type ResultadoRegistro = {
  ok: true
  resultado: ResultadoTest
  /** Objetivos que han pasado a logrados al cerrarse sus vías. */
  logrados: number
  /** Metas medibles que este resultado ha dado por alcanzadas. */
  metasCerradas: number
  /** Cosas a mejorar nuevas que ha dejado (lib/propuestas). */
  propuestas?: number
  /**
   * Objetivos que este resultado ha ABIERTO.
   *
   * Se devuelve para poder avisar del caso mudo: test positivo que no abre ninguno. Eso
   * casi siempre significa que el objetivo cuelga de un ítem distinto del que ha dado
   * positivo —una casilla que nadie marcó— y hasta ahora no había forma de enterarse:
   * el test se guardaba, decía "positivo", y en la ficha no aparecía nada.
   */
  abiertos: number
  /** Solo en tests de puntuación: el total y la banda en la que ha caído. */
  puntuacion?: number | null
  banda?: string | null
  /** Objetivos por fases que han cambiado de fase por este resultado. */
  fases?: { objetivo: string, desde: number | null, hasta: number }[]
} | {
  ok: false
  error: string
}

/**
 * Guarda el resultado y mueve lo que tenga que moverse.
 *
 * `test` es la fila de la biblioteca: hace falta su nombre para el evento, su `logica`
 * para calcular el resultado y su `id` para buscar los objetivos vinculados.
 */
export async function registrarResultadoTest(
  pacienteId: string, test: any, datos: DatosResultado,
): Promise<ResultadoRegistro> {
  if (!pacienteId || !test?.id) return { ok: false, error: 'Falta el paciente o el test' }

  /**
   * Se traduce la barra a `marcado` UNA VEZ, aquí, y a partir de ahí todo lee lo mismo.
   *
   * Estaba escrito en tres sitios: `resultadoDeItems`, el insert del resultado y —este se
   * olvidó— la apertura de objetivos, que seguía mirando el `marcado` crudo. Como un ítem
   * con barra nunca se marca a mano, para esa tercera copia SIEMPRE estaba a false: metías
   * una distancia por debajo del umbral, el test salía positivo y aun así el objetivo no
   * se abría. Peor: se iba por la rama del `else` y RESOLVÍA la vía, cerrando por buena
   * una restricción que se acababa de medir.
   */
  const items = conOtroLado(datos.items || [], datos.otrosItems).map((i: any) => ({
    ...i, marcado: tieneBarra(i) ? evaluaItem(i) === true : !!i.marcado,
  }))
  const lado = datos.lado || 'bilateral'
  const fecha = datos.fecha || hoy()

  /**
   * El baremo necesita al PACIENTE, no solo lo medido: la norma depende de su sexo y de la
   * edad que tenía el día del test. Se lee aquí, en la función que escribe, y no se pide a
   * quien llama, porque si dependiera de que cada pantalla lo pase, la que se olvidara
   * guardaría un resultado comparado contra nada.
   *
   * Y si falta el dato, NO SE GUARDA. Es el único caso en el que registrar un test se
   * niega: un veredicto sin baremo aplicable sería "está bien" dicho sobre alguien a quien
   * no se ha comparado con nada, y quedaría en el historial igual que uno de verdad.
   */
  let ctx: ContextoPaciente = {}
  if (esBaremo(test)) {
    const { data: pac, error: errPac } = await supabase.from('pacientes')
      .select('sexo,fecha_nacimiento').eq('id', pacienteId).maybeSingle()
    if (errPac) return { ok: false, error: errPac.message }
    ctx = { sexo: pac?.sexo || null, edad: edadEn(pac?.fecha_nacimiento, fecha) }
    const ev = evaluarBaremo(test, items, ctx)
    if (ev.motivo) return { ok: false, error: ev.motivo }
  }

  const resultado = resultadoDeTest(test, items, datos.resultado || 'positivo', ctx)

  // El número se recalcula siempre de los ítems —lo derivado no se guarda— pero la BANDA
  // sí se congela, igual que la unidad y la regla: si mañana mueves los cortes, el registro
  // de marzo tiene que seguir diciendo "Pronado".
  const evalBaremo = esBaremo(test) ? evaluarBaremo(test, items, ctx) : null
  const puntuacion = esSuma(test) ? puntuacionDe(items) : evalBaremo ? evalBaremo.fallos : null
  const banda = (esSuma(test) || esBaremo(test)) ? bandaDe(test, puntuacion) : null

  // Si este test forma parte de una evaluacion abierta, el resultado queda
  // atribuido a ella. Un test pasado por otro motivo no cuenta para la fase.
  const evaluacionId = await evaluacionAbiertaPara(pacienteId, test.id)

  const { error } = await supabase.from('resultados_tests').insert({
    paciente_id: pacienteId,
    test_id: test.id,
    evaluacion_id: evaluacionId,
    fecha,
    resultado,
    observaciones: datos.observaciones || null,
    fecha_repeticion: datos.fechaRepeticion || null,
    lado,
    banda: banda?.etiqueta || null,
    // Se congela la unidad con el resultado, igual que la sesión congela el nombre del
    // ejercicio: si mañana el test pasa a medirse en centímetros, el registro de marzo
    // tiene que seguir diciendo los grados que se anotaron aquel día.
    items_resultado: items.map((i, n) => ({
      nombre: i.nombre, marcado: i.marcado,
      unidad: unidadDe(i).id, valor: valorDe(i),
      // El BAREMO aplicado se congela también. La tabla de normas se va a corregir con el
      // tiempo, y sin esto un resultado de marzo cambiaría de sentido al retocarla.
      ...(evalBaremo?.filas[n]?.baremo ? {
        norma_min: evalBaremo.filas[n].baremo!.min,
        norma_max: evalBaremo.filas[n].baremo!.max,
        dentro: evalBaremo.filas[n].dentro,
      } : {}),
      // Los extremos se congelan siempre que estén: son los que dan sentido al número
      // guardado —un 2 sobre 4 no es un 2 sobre 10— y en un test de puntuación son además
      // lo que permite volver a pintar el selector tal y como estaba.
      ...(i.min !== undefined && i.min !== null ? { min: i.min } : {}),
      ...(i.max !== undefined && i.max !== null ? { max: i.max } : {}),
      // La REGLA se congela igual que la unidad. Si mañana subes el umbral del lunge de 10
      // a 12, el registro de marzo tiene que seguir explicando por qué salió positivo
      // aquel día. Sin esto, el histórico cambiaría de sentido al tocar la biblioteca.
      ...(tieneBarra(i) ? { regla: i.regla, umbral: i.umbral, umbral2: i.umbral2, ...(i.mejor ? { mejor: i.mejor } : {}) } : {}),
      // La asimetría también: el % que se usó y lo que midió el otro lado ese día.
      ...(i.regla === 'medir' && Number(i.asimetria) > 0 ? { asimetria: i.asimetria, ...(i.otro != null ? { otro: i.otro } : {}) } : {}),
      ...(i.regla === 'medir' && i.manual ? { manual: i.manual } : {}),
      ...(i.patologia ? { patologia: true } : {}),
      // La foto del mejor momento si se grabó con la cámara (ruta del almacén privado).
      ...(i.foto ? { foto: i.foto } : {}),
    })),
  })
  if (error) return { ok: false, error: error.message }
  // Si era de una evaluación suelta y ya está todo lo suyo, se cierra sola.
  await cerrarSueltaSiCompleta(evaluacionId)

  // El evento va SIEMPRE, también cuando el test es negativo: que un test haya dado
  // negativo en marzo es información clínica, no ausencia de ella.
  // En un test de puntuación lo que hay que leer en la cronología es el total y su banda:
  // la lista de ítems marcados está vacía porque ahí no se marca nada.
  const medidas = soloMide(items)
  const marcados = medidas
    ? (items.map(i => { const m = textoMedida(i); return m ? `${i.nombre} ${m}` : null }).filter(Boolean).join(', ') || null)
    : esBaremo(test)
    ? `${puntuacion} de ${items.length} por debajo de su norma${banda ? ` · ${banda.etiqueta}` : ''}`
    : esSuma(test)
    ? (puntuacion === null ? null : `Total ${puntuacion}${banda ? ` · ${banda.etiqueta}` : ''}`)
    : (items.filter(i => i.marcado)
        .map(i => { const m = textoMedida(i); return i.nombre + (m ? ` (${m})` : '') }).join(', ') || null)
  await supabase.from('eventos_paciente').insert({
    paciente_id: pacienteId, tipo: 'test',
    titulo: `${medidas ? 'Medición' : `Test ${resultado}`}: ${test.nombre || 'test'}${lado && lado !== 'bilateral' ? ' · ' + lado : ''}`,
    descripcion: [marcados, datos.observaciones || null, datos.contexto ? `Desde ${datos.contexto}` : null]
      .filter(Boolean).join(' · ') || null,
    fecha,
  })

  let logrados = 0
  let abiertos = 0

  // YA NO SE ABRE NADA DESDE EL TEST. Antes el ítem o la banda llevaban colgados los
  // objetivos que abrían (`items[].objetivos`, `bandas[].objetivos`), y aparte el
  // objetivo decía con qué test se evaluaba. Dos sitios para lo mismo: un objetivo
  // evaluado por dos tests salía como que no lo abría ninguno. Ahora solo manda
  // "Cómo se evalúa" del objetivo (`cerrarObjetivosQueEvalua`, más abajo), que abre
  // con positivo y cierra con negativo. Lo que había colgado se pasó a esa tabla.
  if (resultado === 'negativo') {
    // Negativo = no queda nada marcado, así que se cierran la vía del test y las de sus
    // ítems de una vez. Hacerlo ítem a ítem dejaba abierta la del test entero.
    const r = await resolverViasDeTest(pacienteId, test.id, datos.contexto || 'un test', lado)
    logrados += r.logrados
  }
  // 'sin_realizar' no toca ningún objetivo: no haber hecho el test no dice nada.

  // Y LOS OBJETIVOS QUE SE COMPRUEBAN CON ESTE TEST (`objetivos_tests`).
  //
  // Son otra relacion distinta de "que test lo abre": aquella cuelga del item y es
  // diagnostico; esta dice con que se mira si YA ESTA CONSEGUIDO. Nadie la leia al
  // registrar, asi que un objetivo cuya unica medida era esta no se cerraba nunca
  // por mucho que pasaras su test —que es justo para lo que se engancho—.
  // Un test que solo mide no cierra ni abre objetivos por su resultado: su "negativo"
  // solo quiere decir que no hay veredicto. Las METAS con numero, mas abajo, si cuentan.
  const ov = soloMide(items) ? { logrados: 0, abiertos: 0 }
    : await cerrarObjetivosQueEvalua(pacienteId, test, items, resultado, datos.contexto, lado, banda)
  logrados += ov.logrados
  abiertos += ov.abiertos

  // COSAS A MEJORAR: lo que ha salido hoy (cada ítem marcado, la banda o el test
  // entero). Salir bien en ese lado resuelve lo que quedaba pendiente. Ver lib/propuestas.
  let propuestas = 0
  if (!soloMide(items) && resultado !== 'sin_realizar') {
    const hz: Hallazgo[] = []
    if (resultado === 'positivo') {
      if (esSuma(test) || esBaremo(test)) {
        if (banda?.etiqueta) hz.push({ tipo: 'test', ref: refDeBanda(test.id, banda.etiqueta), banda: banda.etiqueta, texto: banda.etiqueta })
        else hz.push({ tipo: 'test', ref: test.id, texto: 'Ha salido positivo' })
      } else {
        items.forEach((it, i) => { if (it.marcado) { const m = textoMedida(it); hz.push({ tipo: 'test_item', ref: test.id + ':' + i, item: it.nombre, texto: it.nombre + (m ? ` (${m})` : '') }) } })
        if (!hz.length) hz.push({ tipo: 'test', ref: test.id, texto: 'Ha salido positivo' })
      }
    }
    const pr = await guardarHallazgos(pacienteId, test, lado || null, hz, datos.contexto)
    propuestas = pr.nuevas; logrados += pr.logrados
  }

  // LAS METAS. Es lo que cierra —o reabre— un objetivo con número: el listón de ESTE
  // paciente sobre un ítem que ya lo mide. Ver `lib/metasVia`. Va aquí por lo mismo que
  // todo lo demás: un test es el único momento en que un valor puede haber cambiado.
  const me = await revisarMetasDeTest(pacienteId, test.id, items, lado, datos.contexto)
  logrados += me.logrados

  // Y las metas medibles, que es lo que cierra los objetivos con número. Un test es el
  // único momento en que un valor puede haber cambiado, así que se revisan aquí y no en
  // un proceso aparte que habría que acordarse de lanzar.
  const { cerradas } = await revisarMetas(pacienteId)

  // Las FASES ya no se recalculan: los objetivos no las tienen. `lib/fases.ts` sigue
  // entero en el repositorio por si vuelven, pero nadie lo llama.
  return { ok: true, resultado, logrados, metasCerradas: cerradas.length, abiertos, propuestas, puntuacion, banda: banda?.etiqueta || null, fases: [] }
}

/**
 * Los tests que el paciente tiene abiertos: los que dieron POSITIVO la última vez.
 *
 * Un positivo no se cierra solo. Deja vías de objetivo abiertas y etiquetas de
 * ejercicio desaconsejadas, y ahí se queda hasta que otro test lo levante. Por eso
 * es exactamente lo que hay que volver a pasar en una revaloración.
 *
 * Se mira POR TEST Y POR LADO: una rodilla derecha positiva y la izquierda limpia
 * son dos historias distintas, y quedarse con "el último resultado del test" haría
 * desaparecer una de las dos según cuál se registrara después.
 *
 * Lo derivado no se guarda: esto se calcula al abrir la revaloración, no hay una
 * columna `tiene_test_pendiente` que mantener en su sitio.
 */
export type UltimoResultado = {
  test_id: string
  lado: string
  fecha: string
  resultado: ResultadoTest
  observaciones: string | null
  items_resultado: ItemTest[]
  /** Solo en tests de puntuación: la banda congelada aquel día. */
  banda: string | null
}

export async function ultimosResultadosDe(pacienteId: string): Promise<UltimoResultado[]> {
  if (!pacienteId) return []
  const { data } = await supabase.from('resultados_tests')
    .select('test_id,lado,fecha,resultado,observaciones,items_resultado,banda,created_at')
    .eq('paciente_id', pacienteId)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  const visto = new Set<string>()
  const ultimos: UltimoResultado[] = []
  for (const r of (data || [])) {
    const lado = r.lado || 'bilateral'
    const clave = r.test_id + '|' + lado
    // Viene ordenado de más nuevo a más viejo: el primero de cada clave es el vigente.
    if (visto.has(clave)) continue
    visto.add(clave)
    ultimos.push({
      test_id: r.test_id, lado, fecha: r.fecha, resultado: r.resultado,
      observaciones: r.observaciones, items_resultado: Array.isArray(r.items_resultado) ? r.items_resultado : [],
      banda: r.banda ?? null,
    })
  }
  return ultimos
}

/** Los que siguen positivos. Es lo que precarga la revaloración. */
export async function testsPositivosDe(pacienteId: string): Promise<UltimoResultado[]> {
  return (await ultimosResultadosDe(pacienteId)).filter(r => r.resultado === 'positivo')
}

/** La referencia de una vía abierta por una banda. Lleva el test y la banda dentro. */
export const refDeBanda = (testId: string, etiqueta: string) => `${testId}|${String(etiqueta || '').trim()}`

/**
 * Añade la vía al objetivo del paciente, creándolo si aún no lo tenía y reabriéndola si
 * ya estaba pero resuelta. Es el trozo que estaba copiado cuatro veces en la ficha.
 */
/**
 * LOS OBJETIVOS QUE SE COMPRUEBAN CON ESTE TEST.
 *
 * `objetivos_tests` dice con que se mira si un objetivo esta conseguido, y puede
 * apuntar al test ENTERO o a un ITEM suelto. Se traduce a una VIA, que es la
 * maquinaria que ya sabe abrir y cerrar objetivos: asi cuenta igual en la ficha,
 * en la cronologia y para cerrar la fase.
 *
 *   - test entero: negativo cierra, positivo abre.
 *   - un item: sin hallazgo en ESE item cierra; con hallazgo abre. Lo que digan
 *     los otros doce items no es asunto de este objetivo.
 *
 * Y SI EL PACIENTE NO LO LLEVA, UN POSITIVO SE LO PONE.
 *
 * Antes no se le hacia nada, con la idea de que ponerlo era una decision clinica y
 * no la consecuencia de medir. Pero la decision clinica ya esta tomada al enganchar
 * el objetivo al test: se crea el test "Conciencia corporal", se dice que lo comprueba
 * "Mejorar la propiocepcion postural", sale positivo en Veronica... y no pasaba nada,
 * porque el objetivo no colgaba de ningun item. Dos enlaces que parecen el mismo y
 * solo uno abria. Ahora los dos abren:
 *   - enganchado al test entero: cualquier positivo lo pone.
 *   - enganchado a un item: solo si ESE item ha dado hallazgo.
 */
/**
 * Vuelve a pasar por los objetivos un resultado YA GUARDADO, sin apuntar otro.
 *
 * Hace falta cuando se engancha un objetivo a un test que ya tenía resultados (los del
 * DynaMo, por ejemplo): esos resultados se guardaron cuando ningún objetivo miraba ese
 * test, así que no abrieron nada. Repetirlos duplicaría el historial; esto solo aplica
 * su veredicto a los objetivos, igual que lo habría hecho al guardarlo.
 */
export async function reevaluarObjetivos(pacienteId: string, test: any, items: ItemTest[], resultado: ResultadoTest, lado?: string, contexto?: string) {
  if (soloMide(items)) return { logrados: 0, abiertos: 0 }
  return cerrarObjetivosQueEvalua(pacienteId, test, items, resultado, contexto, lado, null)
}

async function cerrarObjetivosQueEvalua(
  pacienteId: string, test: any, items: ItemTest[],
  resultado: ResultadoTest, contexto?: string, lado?: string, banda?: Banda | null,
) {
  // ENGANCHADO A UNA BANDA (FPI-6 y parecidos): abre solo si el resultado cae en ESA
  // banda; cualquier otro resultado la da por resuelta. Así un pie supinado no abre
  // el trabajo del pronado, y un pie que pasa de pronado a normal lo cierra.
  const nb = (x: any) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const enEsaBanda = (b: any) => resultado === 'positivo' && banda != null && nb(banda.etiqueta) === nb(b)
  let logrados = 0, abiertos = 0
  if (resultado === 'sin_realizar') return { logrados, abiertos }

  // Los objetivos que se comprueban con ESTE test.
  const { data: mios } = await supabase.from('objetivos_tests')
    .select('objetivo_id').eq('test_id', test.id)
  const ids = Array.from(new Set((mios || []).map((r: any) => r.objetivo_id)))
  if (ids.length === 0) return { logrados, abiertos }

  const { data: suyos } = await supabase.from('pacientes_objetivos')
    .select('objetivo_id,vias,logrado').eq('paciente_id', pacienteId).in('objetivo_id', ids)

  /* YA NO SE LE PONEN OBJETIVOS NUEVOS (nov 2026). Lo que sale en el test queda como
     «cosas a mejorar» (lib/propuestas) y en la ficha se juntan en un objetivo. Aquí
     solo se reabren o cierran los que YA tiene. */
  const ABRIR_NUEVOS = false as boolean
  if (resultado === 'positivo' && ABRIR_NUEVOS) {
    const tiene = new Set((suyos || []).map((r: any) => r.objetivo_id))
    const nuevos = ids.filter(id => !tiene.has(id))
    if (nuevos.length > 0) {
      const { data: evs } = await supabase.from('objetivos_tests')
        .select('objetivo_id,item,banda,movimiento').eq('test_id', test.id).in('objetivo_id', nuevos)
      const n = (x: any) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      for (const oid of nuevos) {
        let via: Via | null = null
        for (const e of (evs || []).filter((x: any) => x.objetivo_id === oid)) {
          // `mov`: qué parte del objetivo es, para que la meta nazca ya concretada.
          // Antes lo ponía el ítem del test (`objetivos_mov`); ahora el evaluador.
          const mov = e.movimiento || null
          if (e.banda) {
            if (!enEsaBanda(e.banda)) continue
            via = { tipo: 'test', ref: refDeBanda(test.id, e.banda), etiqueta: 'Test: ' + (test.nombre || 'test') + ' · ' + e.banda,
              resuelto: false, fecha_resuelto: null, mov, lado: lado || null } as Via
            break
          }
          if (e.item == null) {
            via = { tipo: 'test', ref: test.id, etiqueta: 'Test: ' + (test.nombre || 'test'), resuelto: false, fecha_resuelto: null, mov, lado: lado || null } as Via
            break
          }
          const i = items.findIndex(it => n(it?.nombre) === n(e.item))
          if (i >= 0 && items[i].marcado) {
            via = { tipo: 'test_item', ref: test.id + ':' + i, etiqueta: 'Test: ' + (test.nombre || 'test') + ' · ' + (items[i].nombre || `ítem ${i + 1}`),
              resuelto: false, fecha_resuelto: null, mov, lado: lado || null } as Via
            break
          }
        }
        if (via == null) continue
        await abrirOReabrir(pacienteId, oid, via, contexto)
        abiertos++
      }
    }
  }
  if (suyos == null || suyos.length === 0) return { logrados, abiertos }

  // Y TODOS los evaluadores de esos objetivos, no solo los de este test: si un
  // objetivo se comprueba con tres cosas, pasar una no puede darlo por logrado.
  const { data: todos } = await supabase.from('objetivos_tests')
    .select('objetivo_id,test_id,item,banda').in('objetivo_id', suyos.map((r: any) => r.objetivo_id))

  const otros = Array.from(new Set((todos || []).map((r: any) => r.test_id))).filter(id => id !== test.id)
  const { data: libs } = otros.length > 0
    ? await supabase.from('tests').select('id,nombre,items,archivado_el').in('id', otros)
    : { data: [] as any[] }
  const porId: Record<string, any> = { [test.id]: { ...test, items } }
  ;(libs || []).forEach((t: any) => { porId[t.id] = t })

  const norm = (x: any) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

  /** A que via corresponde un evaluador. null si el enlace esta roto. */
  const viaDe = (e: any): { tipo: string, ref: string, etiqueta: string } | null => {
    const t = porId[e.test_id]
    if (t == null || t.archivado_el != null) return null
    // La banda va en la `ref`, con el mismo formato que usaba el test: las vías que
    // abrió antes una banda se siguen reconociendo y cerrando.
    if (e.banda) return { tipo: 'test', ref: refDeBanda(t.id, e.banda), etiqueta: 'Test: ' + (t.nombre || 'test') + ' · ' + e.banda }
    if (e.item == null) return { tipo: 'test', ref: t.id, etiqueta: 'Test: ' + (t.nombre || 'test') }
    const its = Array.isArray(t.items) ? t.items : []
    const i = its.findIndex((x: any) => norm(x?.nombre) === norm(e.item))
    if (i < 0) return null
    return { tipo: 'test_item', ref: t.id + ':' + i,
      etiqueta: 'Test: ' + (t.nombre || 'test') + ' · ' + (its[i]?.nombre || `ítem ${i + 1}`) }
  }

  for (const po of suyos as any[]) {
    const evs = (todos || []).filter((r: any) => r.objetivo_id === po.objetivo_id)
    let vias: Via[] = Array.isArray(po.vias) ? [...po.vias] : []
    let tocada = false

    for (const e of evs) {
      const v = viaDe(e)
      if (v == null) continue
      const deEsteTest = e.test_id === test.id

      if (deEsteTest === false) {
        /* PENDIENTE, aunque todavia no se haya pasado.
           Sin esta via el evaluador no existia para nadie, y "logrado" —que es
           tener todas las vias resueltas— se cumplia con la unica que si estaba:
           un objetivo con tres pruebas se daba por bueno con una. */
        if (vias.some((x: any) => x.tipo === v.tipo && x.ref === v.ref)) continue
        vias.push({ tipo: v.tipo, ref: v.ref, etiqueta: v.etiqueta, lado: null,
          resuelto: false, fecha_resuelto: null } as any)
        tocada = true
        continue
      }

      // De este test: manda lo que se acaba de medir.
      let resuelto: boolean
      if (e.banda) resuelto = !enEsaBanda(e.banda)
      else if (e.item == null) resuelto = resultado === 'negativo'
      else {
        const i = Number(String(v.ref).slice(test.id.length + 1))
        resuelto = items[i]?.marcado === false
      }
      // Fuera la version sin lado —es la pendiente, o la de antes de que hubiera
      // lados—, y una via por lado: izquierdo y derecho son dos historias.
      vias = vias.filter((x: any) => (x.tipo === v.tipo && x.ref === v.ref && x.lado == null) === false)
      const yaEsta = vias.some((x: any) => x.tipo === v.tipo && x.ref === v.ref && x.lado === (lado || null))
      const nueva: any = { tipo: v.tipo, ref: v.ref, etiqueta: v.etiqueta, lado: lado || null,
        resuelto, fecha_resuelto: null }
      vias = yaEsta
        ? vias.map((x: any) => (x.tipo === v.tipo && x.ref === v.ref && x.lado === (lado || null)) ? { ...x, ...nueva } : x)
        : [...vias, nueva]
      tocada = true
      if (resuelto === false) { abiertos++; await marcarVia(pacienteId, po.objetivo_id, 'test') }
    }

    if (tocada === false) continue
    const r = await guardarVias(pacienteId, po.objetivo_id, vias, {
      logradoAntes: !!po.logrado, contexto: contexto || 'un test',
      // Si ya estaba logrado, volver a pasarlo lo confirma: sube un escalon.
      confirma: true,
    })
    if (r.ok && r.logrado && po.logrado !== true) logrados++
  }
  return { logrados, abiertos }
}

async function abrirOReabrir(pacienteId: string, objetivoId: string, via: Via, contexto?: string) {
  const { data: exist } = await supabase.from('pacientes_objetivos')
    .select('vias,origen,logrado').eq('paciente_id', pacienteId).eq('objetivo_id', objetivoId).maybeSingle()

  if (!exist) {
    await abrirObjetivo(pacienteId, objetivoId, via, 'test')
    return
  }
  // Un test que abre el objetivo es una de sus tres vias de origen, aunque el
  // objetivo ya estuviera puesto a mano: que ademas lo diga una medicion no se
  // pierde. Ver `viasObjetivo`.
  await marcarVia(pacienteId, objetivoId, 'test')
  const vias: Via[] = Array.isArray(exist.vias) ? exist.vias : []
  const yaEsta = vias.some((v: any) => v.tipo === via.tipo && v.ref === via.ref)
  // Al reabrir se refrescan movimiento y lado: manda la medición de hoy, no la de marzo.
  // El resto de la vía se conserva por si trae datos que aquí no se calculan.
  const nuevas = yaEsta
    ? vias.map((v: any) => (v.tipo === via.tipo && v.ref === via.ref)
      ? { ...v, resuelto: false, fecha_resuelto: null, mov: via.mov ?? v.mov ?? null, lado: via.lado ?? v.lado ?? null }
      : v)
    : [...vias, via]
  const origen = (exist.origen || '').includes('test') ? exist.origen : (exist.origen ? exist.origen + '+test' : 'test')
  await guardarVias(pacienteId, objetivoId, nuevas, { origen, logradoAntes: !!exist.logrado, contexto: contexto || 'un test' })
}

/* ─── BORRAR UN TEST DE LA BIBLIOTECA ───────────────────────────────────────
 *
 * Borrar el test no era borrar el test. Se iban su fila y sus resultados, pero las VÍAS
 * que había abierto en los pacientes —`test` con ref = id del test, `test_item` con ref
 * `id:índice`— se quedaban en `pacientes_objetivos` apuntando a algo que ya no existe. Un
 * objetivo sostenido por una vía fantasma no se puede cerrar nunca: la única forma de
 * resolverla era volver a pasar el test, y el test ya no está.
 *
 * Además ninguno de los dos `delete` miraba su error, así que un borrado bloqueado por la
 * clave ajena de `resultados_tests` se veía igual que uno correcto.
 *
 * Se sigue el patrón de `lib/borrarPaciente.ts`: primero lo que apunta al test, el test al
 * final, parando en el primer fallo en vez de dejarlo a medias.
 */

const esViaDeTest = (v: any, testId: string) =>
  // `test|banda` para las que abre una banda, `test:índice` para las de un ítem.
  (v?.tipo === 'test' && typeof v?.ref === 'string' && (v.ref === testId || v.ref.startsWith(testId + '|'))) ||
  (v?.tipo === 'test_item' && typeof v?.ref === 'string' && v.ref.startsWith(testId + ':'))

export type AlcanceBorradoTest = {
  resultados: number
  /** Pacientes con alguna vía de objetivo abierta por este test. */
  pacientes: number
  /** Objetivos que este test abre desde sus ítems o sus bandas: se quedarían sin quien los abra. */
  objetivos: string[]
  /** Objetivos que se MIDEN con él: se quedarían sin con qué comprobarse. */
  evaluan: string[]
  /** Nada cuelga de él: se puede borrar de verdad sin perder nada. */
  limpio: boolean
}

/** Qué se lleva por delante el borrado. Para poder preguntarlo ANTES de hacerlo. */
export async function alcanceBorradoTest(testId: string): Promise<AlcanceBorradoTest> {
  // Los objetivos que cuelgan de este test ya no se buscan por `objetivos.test_id`: viven
  // dentro del propio test, en sus ítems y en sus bandas.
  const [{ count }, { data: t }, { data: pos }] = await Promise.all([
    supabase.from('resultados_tests').select('id', { count: 'exact', head: true }).eq('test_id', testId),
    supabase.from('tests').select('items,bandas').eq('id', testId).maybeSingle(),
    supabase.from('pacientes_objetivos').select('paciente_id,vias'),
  ])

  // Lo que colgaba de ítems y bandas ya no abre nada (se pasó a `objetivos_tests`, que
  // es `evaluan`, abajo). Contarlo aquí lo repetía dos veces en el aviso.
  void t
  const ids: string[] = []
  const { data: objs } = ids.length > 0
    ? await supabase.from('objetivos').select('nombre').in('id', ids)
    : { data: [] as any[] }
  const pacientes = new Set(
    (pos || [])
      .filter(po => (Array.isArray(po.vias) ? po.vias : []).some((v: any) => esViaDeTest(v, testId)))
      .map(po => po.paciente_id),
  )
  // Y con qué objetivos se usa para MEDIR, que es la relación nueva y la que no se
  // miraba: borrar el test los dejaba sin forma de comprobarse, en silencio.
  const { data: ev } = await supabase.from('objetivos_tests')
    .select('objetivos(nombre)').eq('test_id', testId)
  const evaluan = Array.from(new Set((ev || []).map((r: any) => {
    const o = Array.isArray(r.objetivos) ? r.objetivos[0] : r.objetivos
    return o?.nombre
  }).filter(Boolean))) as string[]

  return {
    resultados: count || 0,
    pacientes: pacientes.size,
    objetivos: (objs || []).map((o: any) => o.nombre),
    evaluan,
    limpio: (count || 0) === 0 && pacientes.size === 0 && evaluan.length === 0 && (objs || []).length === 0,
  }
}

export type ResultadoBorradoTest =
  | { ok: true, resultados: number, viasQuitadas: number }
  | { ok: false, error: string }

export async function borrarTest(testId: string): Promise<ResultadoBorradoTest> {
  if (!testId) return { ok: false, error: 'Falta el test' }

  // 1. Las vías, primero: si el borrado del test falla después, al menos no quedan
  // apuntando a un test que sí sigue existiendo (una vía de menos se puede reabrir
  // pasando el test otra vez; una vía fantasma no se puede cerrar de ninguna forma).
  const { data: pos, error: errPos } = await supabase.from('pacientes_objetivos')
    .select('paciente_id,objetivo_id,vias,logrado')
  if (errPos) return { ok: false, error: errPos.message }

  let viasQuitadas = 0
  for (const po of (pos || [])) {
    const vias: Via[] = Array.isArray(po.vias) ? po.vias : []
    const restantes = vias.filter(v => !esViaDeTest(v, testId))
    if (restantes.length === vias.length) continue
    // La fila NO se borra aunque se quede sin vías: un objetivo con `vias: []` es un
    // estado legítimo —así nacen los que se añaden a mano desde la ficha— y borrarlo se
    // llevaría por delante un objetivo que el paciente puede tener por otro motivo.
    const r = await guardarVias(po.paciente_id, po.objetivo_id, restantes, {
      logradoAntes: !!po.logrado, contexto: 'un test eliminado',
    })
    if (!r.ok) return { ok: false, error: r.error }
    viasQuitadas += vias.length - restantes.length
  }

  // 2. Los resultados. `resultados_tests.test_id` no tiene cascada, así que sin esto el
  // borrado del test se bloquea por clave ajena.
  const { count, error: errCount } = await supabase.from('resultados_tests')
    .select('id', { count: 'exact', head: true }).eq('test_id', testId)
  if (errCount) return { ok: false, error: errCount.message }

  const { error: errRes } = await supabase.from('resultados_tests').delete().eq('test_id', testId)
  if (errRes) return { ok: false, error: errRes.message }

  // 3. El test.
  const { error: errTest } = await supabase.from('tests').delete().eq('id', testId)
  if (errTest) return { ok: false, error: errTest.message }

  // 4. Y comprobar que de verdad se ha ido: `delete` devuelve ok aunque no borre ninguna
  // fila, por ejemplo si una política RLS lo impide.
  const { data: sigue } = await supabase.from('tests').select('id').eq('id', testId).maybeSingle()
  if (sigue) return { ok: false, error: 'El test sigue en la biblioteca después de borrarlo. Probablemente lo impide una política de la base de datos.' }

  return { ok: true, resultados: count || 0, viasQuitadas }
}

/**
 * ARCHIVAR UN TEST, que es lo que se hace casi siempre en vez de borrarlo.
 *
 * Borrarlo se lleva sus resultados —el historial de mediciones del paciente— y
 * deja sin medida a los objetivos que se comprobaban con él; peor aún, al
 * quitarle la vía a un paciente, un objetivo que tenía LOGRADO se le reabre.
 * Archivado desaparece de la biblioteca y de todo lo que sirva para elegir, y
 * lo pasado se queda donde estaba.
 */
export async function archivarTest(testId: string, archivar = true) {
  const { error } = await supabase.from('tests')
    .update({ archivado_el: archivar ? new Date().toISOString() : null }).eq('id', testId)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

/* ─── EDITAR LOS ÍTEMS DE UN TEST SIN ROMPER LO QUE CUELGA ───────────────────
 *
 * Un ítem lo referencian dos cosas, y cada una por su lado:
 *
 *   - `objetivos_tests.item` guarda el NOMBRE. Renombrarlo dejaba al objetivo
 *     apuntando a un ítem que ya no existe: pasaba a "por completar" sin que
 *     nadie lo dijera.
 *   - las vías de `pacientes_objetivos` guardan `testId:índice`, o sea la
 *     POSICIÓN. Subir el tercer ítem al primer puesto cambiaba de qué ítem
 *     dependía cada objetivo; borrar uno dejaba la vía colgando de un hueco, y
 *     un objetivo con una vía fantasma no se puede cerrar nunca.
 *
 * Los resultados ya guardados no entran aquí: congelan nombre, unidad y regla
 * en el momento de medir, así que la medición de marzo dice lo que dijo.
 */

const normIt = (x: any) => String(x || '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

export type PlanItems = {
  /** Mismo ítem, otro nombre. */
  renombres: { de: string, a: string }[]
  /** Mismo ítem, otra posición. */
  movidos: { de: number, a: number }[]
  /** Ítems que ya no están. */
  borrados: { nombre: string, indice: number }[]
  /** Índice de antes → índice de ahora, o null si se ha ido. */
  mapa: (number | null)[]
  /** Los nombres de ahora, para reescribir la etiqueta de la vía. */
  nombres: string[]
  hayCambios: boolean
}

/**
 * Qué le ha pasado a cada ítem entre una versión y otra.
 *
 * No hay ids en los ítems, así que se deduce: primero se casan por NOMBRE —ese
 * es el mismo ítem, se haya movido o no—, y lo que sobra se casa por ORDEN, que
 * es un renombre en su sitio. Es la forma en que se edita de verdad: se cambia
 * el texto de una fila, o se arrastra la fila entera.
 */
export function planDeItems(antes: any[], despues: any[]): PlanItems {
  const A = (Array.isArray(antes) ? antes : []).map((i: any) => String(i?.nombre || ''))
  const B = (Array.isArray(despues) ? despues : []).map((i: any) => String(i?.nombre || ''))
  const usados = new Set<number>()
  const mapa: (number | null)[] = A.map(() => null)

  A.forEach((n, i) => {
    if (normIt(n) === '') return
    const j = B.findIndex((m, k) => usados.has(k) === false && normIt(m) === normIt(n))
    if (j >= 0) { mapa[i] = j; usados.add(j) }
  })
  const sueltosA = A.map((_, i) => i).filter(i => mapa[i] == null)
  const sueltosB = B.map((_, k) => k).filter(k => usados.has(k) === false)
  sueltosA.forEach((i, n) => {
    const j = sueltosB[n]
    if (j !== undefined) { mapa[i] = j; usados.add(j) }
  })

  const renombres: { de: string, a: string }[] = []
  const movidos: { de: number, a: number }[] = []
  const borrados: { nombre: string, indice: number }[] = []
  A.forEach((n, i) => {
    const j = mapa[i]
    if (j == null) { borrados.push({ nombre: n, indice: i }); return }
    if (normIt(B[j]) !== normIt(n)) renombres.push({ de: n, a: B[j] })
    if (j !== i) movidos.push({ de: i, a: j })
  })

  return {
    renombres, movidos, borrados, mapa, nombres: B,
    hayCambios: renombres.length + movidos.length + borrados.length > 0,
  }
}

/** Qué cuelga de los ítems que van a desaparecer. Para preguntarlo ANTES. */
export async function alcanceItemsBorrados(testId: string, plan: PlanItems) {
  if (plan.borrados.length === 0) return { objetivos: [] as string[], vias: 0, pacientes: 0 }

  const nombres = plan.borrados.map(b => b.nombre).filter(n => n !== '')
  const { data: ot } = nombres.length > 0
    ? await supabase.from('objetivos_tests').select('objetivos(nombre)').eq('test_id', testId).in('item', nombres)
    : { data: [] as any[] }
  const objetivos = Array.from(new Set((ot || []).map((r: any) => {
    const o = Array.isArray(r.objetivos) ? r.objetivos[0] : r.objetivos
    return o?.nombre
  }).filter(Boolean))) as string[]

  const refs = new Set(plan.borrados.map(b => testId + ':' + b.indice))
  const { data: pos } = await supabase.from('pacientes_objetivos').select('paciente_id,vias')
  let vias = 0
  const pacientes = new Set<string>()
  ;(pos || []).forEach((po: any) => {
    const n = (Array.isArray(po.vias) ? po.vias : [])
      .filter((v: any) => v?.tipo === 'test_item' && refs.has(v?.ref)).length
    if (n > 0) { vias += n; pacientes.add(po.paciente_id) }
  })
  return { objetivos, vias, pacientes: pacientes.size }
}

/**
 * Arrastra el cambio: los renombres a `objetivos_tests`, y las posiciones y las
 * bajas a las vías de los pacientes. Se llama DESPUÉS de guardar el test.
 */
export async function aplicarCambioDeItems(testId: string, plan: PlanItems, nombreTest: string) {
  if (plan.hayCambios === false) return { ok: true as const }

  // 1. Los renombres, en la tabla que guarda el nombre.
  for (const r of plan.renombres) {
    const { error } = await supabase.from('objetivos_tests')
      .update({ item: r.a }).eq('test_id', testId).eq('item', r.de)
    if (error) return { ok: false as const, error: error.message }
  }
  // 2. Los ítems que se van: el objetivo se queda sin ellos.
  const fuera = plan.borrados.map(b => b.nombre).filter(n => n !== '')
  if (fuera.length > 0) {
    const { error } = await supabase.from('objetivos_tests')
      .delete().eq('test_id', testId).in('item', fuera)
    if (error) return { ok: false as const, error: error.message }
  }
  // 3. Las vías, que van por posición. Se reescriben todas las del test a la vez:
  //    mover una por una cruzaría índices a mitad de camino.
  if (plan.movidos.length > 0 || plan.borrados.length > 0) {
    const { data: pos, error } = await supabase.from('pacientes_objetivos')
      .select('paciente_id,objetivo_id,vias,logrado')
    if (error) return { ok: false as const, error: error.message }

    for (const po of (pos || [])) {
      const vias: Via[] = Array.isArray(po.vias) ? po.vias : []
      let tocada = false
      const nuevas = vias.flatMap((v: any) => {
        if (v?.tipo !== 'test_item' || typeof v?.ref !== 'string') return [v]
        if (v.ref.startsWith(testId + ':') === false) return [v]
        const i = Number(v.ref.slice(testId.length + 1))
        const j = plan.mapa[i]
        if (j == null) { tocada = true; return [] }
        if (j === i) return [v]
        tocada = true
        return [{ ...v, ref: testId + ':' + j,
          etiqueta: 'Test: ' + (nombreTest || 'test') + ' · ' + (plan.nombres[j] || `ítem ${j + 1}`) }]
      })
      if (tocada === false) continue
      const r = await guardarVias(po.paciente_id, po.objetivo_id, nuevas, {
        logradoAntes: !!po.logrado, contexto: 'un cambio en el test',
      })
      if (r.ok === false) return { ok: false as const, error: r.error }
    }
  }
  return { ok: true as const }
}


/** ¿Este ítem del test anota una patología? (marca 🩺 en la biblioteca) */
export function esPatologia(test: any, nombre: string): boolean {
  return !!(test?.items || []).find((i: any) => i?.nombre === nombre && i?.patologia)
}

/** QUÉ DIO POSITIVO dentro de un test con ítems (p. ej. «Hombro · movilidad»): los ítems
 *  marcados, con su valor. Sin esto solo se ve el nombre del test y no se sabe qué mejorar. */
export function textoHallazgos(items: any[] | null | undefined, banda?: string | null): string[] {
  const out = (Array.isArray(items) ? items : []).filter((it: any) => it?.marcado).map((it: any) => {
    const v = it.valor !== '' && it.valor != null ? ` ${it.valor}${it.unidad === 'grados' ? '°' : it.unidad ? ' ' + it.unidad : ''}` : ''
    const otro = it.otro != null && it.otro !== '' ? ` (el otro lado ${it.otro}${it.unidad === 'grados' ? '°' : it.unidad ? ' ' + it.unidad : ''})` : ''
    return `${it.nombre}${v}${otro}`
  })
  if (banda) out.unshift(String(banda))
  return out
}
