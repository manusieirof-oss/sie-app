/**
 * MONTAR LAS SESIONES DEL MAPA DE CALOR — sin pantalla.
 *
 * De la mesa (a qué apunta, reparto en sus citas) salen N sesiones distintas. Cada una se
 * monta así:
 *   · Su ESTRUCTURA: partes (activación, parte principal, vuelta a la calma… o las que
 *     se pongan) con su % del tiempo, sus intensidades y su organización (ejercicio a
 *     ejercicio, superserie o circuito, de N en N).
 *   · En cada parte entran ejercicios de la biblioteca que ADMITEN su intensidad y que
 *     cubren lo que la mesa pide a esa sesión (zona, movimiento u objetivo), hasta llenar
 *     su tiempo de trabajo. Las series son fijas (2; 4 en fuerza): el tiempo se llena con
 *     ejercicios, no con series.
 *   · Ejecución y lateralidad salen de la mezcla de cada capacidad (Ajustes) o de la que
 *     se ponga a mano para la sesión; un ejercicio concreto se puede cambiar a mano.
 */
import { segundosPorRep, ORDEN_DEFECTO, PESADAS, type ConfigTrabajo } from '@/lib/trabajo'
import { trabajoDe, anatomiaDe } from '@/components/TrabajoEjercicio'
import { nivelDe } from '@/lib/nivelEjercicio'
import { sugerirObjetivos } from '@/lib/ejercicioObjetivos'
import { parecidoEntre, familiasDe, techoDe, MUY_PARECIDO } from '@/lib/ejercicios'
import { type Mesa, ZPLAN, contenido, pctCapa, pctItem, type Elemento } from '@/lib/planCalor'
import { type Gusta } from '@/lib/estiloEntreno'
import { encajaEn, esCap, type ReglasFase } from '@/lib/reglasFase'

export type Org = 'ejercicio' | 'superserie' | 'circuito'
/** `s`: las series de la parte (en circuito, las vueltas). Sin ponerlas, las de cada ejercicio. */
export interface ParteEst { n: string, p: number, i: string[], org: Org, g: number, s?: number
  /** RITMO de la parte: 'mezcla' va rotando zonas (pierna, abdomen, brazo…); 'bloques',
      primero todo lo de una zona y luego la siguiente (la de más peso en Zonas, primero). */
  ritmo?: 'mezcla' | 'bloques'
  /** DESCANSO ACTIVO: detrás de cada ejercicio principal, uno corto de control o equilibrio. */
  pareja?: boolean
  /** false = se permite mezclar esfuerzos muy distintos en la parte (por defecto, parejos). */
  parejaDif?: boolean
  /** Cuántos ejercicios de cada zona en ESTA parte (si no, los de la sesión en las principales). */
  cuantos?: Record<string, number> }
/** Lo que vale como descanso activo: control, equilibrio, movilidad o respiración. */
export const LIGERAS = ['ctrl', 'equi', 'mov', 'resp']
/** Lo que puede mandar en la parte principal cuando la fase pide «Más» o le gusta trabajarlo. */
const CARGA_CENTRO = ['fmax', 'fuerza', 'hiper', 'fres', 'res', 'expl']
/* LAS PARTES DE PARTIDA. Sus intensidades salen de Ajustes › Orden y montaje (Manu, 28 dic):
   Ajustes da los valores de partida y lo que se cambie en el taller manda. Ya no es un
   segundo filtro por encima del taller. */
export const EST_DEFECTO = (ord?: { inicio: string[], centro: string[], final: string[] } | null): ParteEst[] => {
  const o = ord || ORDEN_DEFECTO
  const o2 = (l: string[], d: string[]) => (l && l.length ? [...l] : d)
  return [
    { n: 'Activación', p: 15, i: o2(o.inicio, ['mov']), org: 'ejercicio', g: 3 },
    { n: 'Parte principal', p: 65, i: o2(o.centro, ['fuerza', 'hiper']), org: 'ejercicio', g: 3 },
    { n: 'Vuelta a la calma', p: 20, i: o2(o.final, ['est', 'resp']), org: 'ejercicio', g: 3 },
  ]
}
export type Lado = 'Bilateral' | 'Unilateral' | 'Alterno'
export const LADOS: Lado[] = ['Bilateral', 'Unilateral', 'Alterno']
/** Unilateral cuenta los dos lados; alterno se va cambiando, más rápido. */
export const factorLado = (l: Lado) => (l === 'Unilateral' ? 2 : l === 'Alterno' ? 1.5 : 1)

/** Mezcla de ejecuciones por defecto de cada capacidad (ids de Ajustes › Entrenador). */
export const MIX_DEFECTO: Record<string, Record<string, number>> = {
  fmax: { conc: 50, exc: 30, iso: 20 }, fuerza: { conc: 50, exc: 30, iso: 20 }, hiper: { conc: 60, exc: 30, iso: 10 },
  fres: { conc: 70, expl: 30 }, res: { conc: 80, expl: 20 }, expl: { expl: 70, plio: 30 },
  ctrl: { iso: 60, conc: 40 }, mov: { edin: 100 }, est: { eest: 70, efnp: 30 }, equi: {}, resp: {}, lib: {},
}
/** Ejecuciones que tienen sentido en cada familia de capacidad. */
export function opcionesEje(cfg: ConfigTrabajo, intId: string): string[] {
  const fam = cfg.intensidades.find(i => i.id === intId)?.familia
  const g = fam === 'estiramiento' || fam === 'movilidad' ? 'estiramiento' : fam === 'fuerza' || fam === 'potencia' || fam === 'control' ? 'fuerza' : null
  return g ? cfg.ejecuciones.filter(e => e.grupo === g).map(e => e.id) : []
}
/** Series fijas por ahora: 4 en fuerza, 2 en lo demás. En el taller se suben o bajan. */
export const seriesDe = (intId: string) => (intId === 'fuerza' || intId === 'fmax' ? 4 : 2)

export interface MixSes { lat?: Record<string, number>, eje?: Record<string, Record<string, number>> }
export interface ConfigSes { E: Record<string, ParteEst[]>, MIX: Record<string, MixSes>
  /** Preferir los ejercicios que nunca ha hecho o que menos hace. */
  nov?: boolean
  /** Su ritmo en clase: 'auto' (por su historial y su grupo) o forzado. Ver planCalor. */
  ritmo?: 'auto' | 'alto' | 'medio' | 'bajo'
  /** Cuánto igual a lo que ya hacía: 0 totalmente nuevas … 100; sin poner, sin preferencia. */
  igual?: number | null
  /** DIFICULTAD de la sesión: tope de estrellas (esfuerzo y control). baja ≤2, media ≤3, alta sin tope. */
  dif?: 'baja' | 'media' | 'alta'
  /** COMPENSAR (desde «Lo más entrenado»): de cada cosa, el % que llevaba (h) y el que se quiere (t).
      Claves 'ej:<id>', 'int:<id>', 'eje:<id>' o 'tag:<nombre>' (movimientos y planos). */
  comp?: Record<string, { h: number, t: number }> }
export const configVacia = (ord?: { inicio: string[], centro: string[], final: string[] } | null): ConfigSes => ({ E: { todas: EST_DEFECTO(ord) }, MIX: {} })

// ---------------------------------------------------------------------------
// CATÁLOGO: lo que cubre cada ejercicio de la biblioteca, preparado una vez.
// ---------------------------------------------------------------------------
export interface EjCat {
  id: string, nombre: string, imagen_url: string, tipo_medida: string, variantes: any[]
  etiquetas: string[], int: string[], zonas: string[], movs: string[], objs: string[], lado: Lado, porTiempo: boolean
  /** Trabaja SUELO PÉLVICO (una etiqueta o el nombre lo dicen): para «le gustaría trabajar más». */
  suelo?: boolean
  /** Las ejecuciones que admite (trabajo.eje): un estiramiento no se monta en concéntrico. */
  eje: string[]
  /** Su anatomía, para medir el parecido con el mismo criterio que la biblioteca. */
  anatomia?: any
  /** Sus familias: dos de la misma familia en la misma sesión son casi lo mismo. */
  fams?: string[]
  /** Su lado viene de «cómo se suele hacer»: la mezcla de lateralidad no lo cambia. */
  ladoFijo?: boolean
  /** El agarre con que se suele hacer (por_defecto.agarre), para verlo al montar. */
  agarre?: string | null
  /** Lo que dicen sus condiciones (lib/condiciones). Con `evitar`, montando solo no se propone. */
  evitar?: boolean
  avisos?: { texto: string, evitar: boolean }[]
  /** Esfuerzo y control del ejercicio (1-5), de la biblioteca (ejercicios.nivel). */
  nivel?: { esf?: number, ctrl?: number } | null
  /** PATRONES de movimiento por su musculatura principal: rodilla, cadera, empuje, tracción, tronco. */
  pats?: string[]
  /** Cuántas articulaciones mueve (multiarticular ≥ 2): los grandes van primero. */
  multi?: number
  /** ESPECÍFICO (por_defecto.especifico): solo para casos concretos. Montando solo, no sale
      salvo que la persona tenga algo que lo pida (un objetivo, lo que pide la fase). */
  especifico?: boolean
}
/** Zonas pequeñas: en el calentamiento solo si la parte principal las usa o la persona tiene algo ahí. */
export const ZONAS_PEQUENAS = ['pie', 'gemelo', 'cervical']
/**
 * EL ESQUELETO DE LA PARTE PRINCIPAL: un ejercicio de cada patrón antes de repetir ninguno,
 * alternando pierna y tronco superior (cada uno descansa mientras se trabaja el otro).
 * Así la sesión cubre todo el cuerpo con lógica en vez de juntar lo que caiga.
 */
export const ESQUELETO = ['rodilla', 'empuje', 'cadera', 'traccion', 'tronco']
export function patronesDe(grupos: Set<string>): string[] {
  const p: string[] = []
  if (grupos.has('cuadriceps')) p.push('rodilla')
  if (grupos.has('gluteo') || grupos.has('isquios')) p.push('cadera')
  if (grupos.has('pectoral') || grupos.has('triceps') || (grupos.has('deltoides') && !grupos.has('dorsal') && !grupos.has('trapecio'))) p.push('empuje')
  if (grupos.has('dorsal') || grupos.has('trapecio') || grupos.has('biceps')) p.push('traccion')
  if (grupos.has('core')) p.push('tronco')
  return p
}
export function ladoPorNombre(n: string): Lado {
  if (/altern/i.test(n)) return 'Alterno'
  if (/unilateral|a una (mano|pierna)|un brazo|una pierna|b[uú]lgara|step ?up|zancada|pistol/i.test(n)) return 'Unilateral'
  return 'Bilateral'
}
/**
 * EL LADO, por lo que dice el ejercicio y no solo por su nombre: primero cómo se suele
 * hacer (por_defecto.lado, lo que se marcó en el amasar), luego la etiqueta «Unilateral»
 * de apoyo, y si no hay nada, lo que deja adivinar el nombre.
 */
function ladoDe(e: any, nombreTag: Record<string, string>): Lado {
  const pd = e?.por_defecto?.lado
  if (pd === 'Unilateral' || pd === 'Alterno' || pd === 'Bilateral') return pd
  const et: string[] = Array.isArray(e?.etiquetas) ? e.etiquetas : []
  if (et.some(id => nombreTag[id] === 'Unilateral')) return 'Unilateral'
  return ladoPorNombre(e?.nombre || '')
}
/**
 * MATERIAL QUE NO HAY EN EL CENTRO: «Máquina» (y lo que cuelga, como «Multipower») entró con
 * los ejercicios de gimnasio para la app. Montando solo NO se proponen (dominada asistida,
 * prensa…): no hay esas máquinas y la sesión no se podría hacer. A mano se pueden poner igual.
 */
// Lo que no hay en el centro: las máquinas (con el multipower). La polea sí la hay (Manu, 23 dic).
export const MATERIAL_NO_CENTRO = ['Máquina']
export function sinMaterialDelCentro(ejs: any[], ets: any[]): any[] {
  const no = new Set<string>()
  const raiz = ets.filter(e => e.categoria === 'material' && !e.padre_id && MATERIAL_NO_CENTRO.includes(e.nombre)).map(e => e.id)
  const pend = [...raiz]
  while (pend.length) { const id = pend.pop()!; if (no.has(id)) continue; no.add(id); ets.forEach(e => { if (e.padre_id === id) pend.push(e.id) }) }
  if (!no.size) return ejs
  return ejs.filter(e => !(Array.isArray(e.etiquetas) && e.etiquetas.some((id: string) => no.has(id))))
}
export function catalogo(ejs: any[], idx: { rigDe: Record<string, string | null>, zonaDe: Record<string, string | null>, porId?: Record<string, any> },
  nombreTag: Record<string, string>, tagsMov: Set<string>, objetivos: { id: string, nombre: string }[],
  /** Etiquetas de la biblioteca: con ellas se usa el CRUCE ESTRICTO, como en el resto. */
  etiquetasLib: any[] = [],
  /**
   * EL VÍNCULO GUARDADO: los objetivos con que se enganchó cada ejercicio en las sesiones
   * de la biblioteca (ejercicio → ids de objetivo). Igual que el banco por objetivos: así un
   * ejercicio que alguien enganchó a un objetivo cuenta para él aquí también.
   */
  vinculos: Record<string, string[]> = {}): EjCat[] {
  return ejs.map(e => {
    const t = trabajoDe(e), a = anatomiaDe(e)
    const mus = a.mus.some(x => x.p) ? a.mus.filter(x => x.p) : a.mus
    const zonas = new Set<string>()
    const grupos = new Set<string>()
    mus.forEach(x => { const g = idx.rigDe[x.u]; if (g) grupos.add(g); const z = ZPLAN.find(Z => g && Z.rig.includes(g)); if (z) zonas.add(z.k) })
    // Las zonas que van por articulación (pie, cervical): por la que tenga marcada.
    a.acc.forEach(x => { const z = idx.zonaDe[x.a]; ZPLAN.forEach(Z => { if (z && Z.art.includes(z)) zonas.add(Z.k) }) })
    // CERVICAL APARTE DE ESPALDA: los músculos del cuello van en el grupo del trapecio y un
    // ejercicio de cuello contaba como espalda (y no se podía quitar). Si solo es por eso, no.
    if (zonas.has('cervical') && zonas.has('espalda') && Array.from(grupos).every(g => g === 'trapecio' || !ZPLAN.find(Z => Z.k === 'espalda')!.rig.includes(g))) zonas.delete('espalda')
    // La musculatura del pie (Pie › Intrínseca) no tiene grupo en la malla: sin esto, un
    // ejercicio de planta sin articulación marcada no caía en ninguna zona y no salía nunca.
    if (idx.porId) mus.forEach(x => { let q = idx.porId![x.u]; const v = new Set<string>(); while (q && !v.has(q.id)) { v.add(q.id); if (q.nombre === 'Pie') { zonas.add('pie'); break } q = idx.porId![q.padre_id] } })
    const et: string[] = Array.isArray(e.etiquetas) ? e.etiquetas : []
    const porCruce = sugerirObjetivos(et, objetivos, {}, etiquetasLib.length ? { ej: e, etiquetas: etiquetasLib } : undefined)
    const objs = Array.from(new Set([...porCruce, ...(vinculos[e.id] || []).filter(id => objetivos.some(o => o.id === id))]))
      .map(id => objetivos.find(o => o.id === id)!.nombre)
    return {
      id: e.id, nombre: e.nombre, imagen_url: e.imagen_url || '', tipo_medida: e.tipo_medida || '', variantes: e.variantes || [],
      etiquetas: et, int: t.int, zonas: Array.from(zonas), movs: et.filter(i => tagsMov.has(i)).map(i => nombreTag[i]),
      objs, lado: ladoDe(e, nombreTag), ladoFijo: ['Unilateral', 'Alterno', 'Bilateral'].includes(e?.por_defecto?.lado), agarre: e?.por_defecto?.agarre || null, porTiempo: /tiempo/i.test(e.tipo_medida || ''), eje: t.eje || [], anatomia: e.anatomia, fams: familiasDe(e, etiquetasLib), nivel: nivelDe(e, etiquetasLib),
      pats: patronesDe(grupos), multi: new Set(a.acc.map((x: any) => x.a).filter(Boolean)).size,
      especifico: e?.por_defecto?.especifico === '1',
      // SUELO PÉLVICO: no es una zona del muñeco; se reconoce por una etiqueta suya o por el nombre.
      suelo: SUELO.test(e.nombre || '') || et.some(i => SUELO.test(String(idx.porId?.[i]?.nombre || nombreTag[i] || ''))),
    }
  })
}
const SUELO = /suelo p[eé]lvico|perin[eé]|kegel|hipopresiv/i
/** ¿Admite el ejercicio esa intensidad? Sin configurar: por tiempo vale para lo suave, por reps para fuerza. */
export function admite(c: EjCat, intId: string, cfg: ConfigTrabajo) {
  if (c.int.length) return c.int.includes(intId)
  const fam = cfg.intensidades.find(i => i.id === intId)?.familia
  return c.porTiempo ? ['movilidad', 'estiramiento', 'equilibrio', 'control', 'respiracion'].includes(fam || '') : ['fuerza', 'potencia', 'control'].includes(fam || '')
}
/** EL SITIO DE CADA PARTE: con 3 o más, la primera es inicio y la última final; con 2, centro y final. */
export const rolDeParte = (pi: number, n: number): 'inicio' | 'centro' | 'final' => n >= 3
  ? (pi === 0 ? 'inicio' : pi === n - 1 ? 'final' : 'centro')
  : n === 2 ? (pi === 0 ? 'centro' : 'final') : 'centro'
/** Qué parte del tiempo de trabajo es parte principal (0-1): las zonas se reparten en ella. */
export const fraccionCentro = (partes: { p: number }[]) => {
  const t = partes.reduce((n, x) => n + (x.p || 0), 0) || 1
  return partes.reduce((n, x, i) => n + (rolDeParte(i, partes.length) === 'centro' ? (x.p || 0) : 0), 0) / t || 1
}
/** Cuántos ejercicios como mucho monta solo en una parte. */
export const topeEjercicios = (rol: 'inicio' | 'centro' | 'final') => rol === 'centro' ? 16 : 8
export const cubre = (c: EjCat, el: Elemento) => (el.capa === 'zon' ? c.zonas.includes(el.k) : el.capa === 'mov' ? c.movs.includes(el.k) : c.objs.includes(el.k))

// ---------------------------------------------------------------------------
// DOSIS
// ---------------------------------------------------------------------------
export function dosis(cfg: ConfigTrabajo, c: EjCat, intId: string, eje: string | undefined, lado: Lado) {
  const I = cfg.intensidades.find(i => i.id === intId)
  const series = seriesDe(intId)
  const porSeg = c.porTiempo || (I?.repsMin == null && I?.segMin != null)
  if (porSeg) {
    const seg = Math.round(((I?.segMin ?? 30) + (I?.segMax ?? I?.segMin ?? 30)) / 2 / 5) * 5
    return { series, seg, reps: 0, trabajo: series * seg * factorLado(lado) }
  }
  const reps = I?.repsMin != null ? Math.round((I.repsMin + (I.repsMax ?? I.repsMin + 4)) / 2) : 10
  // isométrico "con pausa": la repetición normal más 2 s parado
  const sr = eje === 'iso' ? segundosPorRep(cfg, ['conc']) + 2 : segundosPorRep(cfg, eje ? [eje] : [])
  return { series, seg: 0, reps, trabajo: series * reps * sr * factorLado(lado) }
}

/**
 * LA DOSIS A SU MEDIDA. Si ya hizo el ejercicio, se parte de lo que hizo la última vez
 * (series, repeticiones o segundos, y su peso), pero DENTRO del rango de la intensidad
 * que pide la parte: si la última vez hizo 20 repeticiones y ahora toca fuerza (6-8),
 * se queda en 8. Si nunca lo hizo, la de siempre (el centro del rango). El tiempo de
 * trabajo se recalcula con lo que queda.
 */
export function dosisSuya(cfg: ConfigTrabajo, c: EjCat, intId: string, eje: string | undefined, lado: Lado, u?: Ultima) {
  const d = dosis(cfg, c, intId, eje, lado)
  if (!u) return d
  const I = cfg.intensidades.find(i => i.id === intId)
  const ajusta = (v: number | null, min?: number | null, max?: number | null) => v == null ? null : Math.round(Math.max(min ?? v, Math.min(max ?? v, v)))
  const series = Math.max(1, Math.min(6, u.series || d.series))
  if (d.seg) {
    const seg = ajusta(u.seg, I?.segMin, I?.segMax) ?? d.seg
    return { ...d, series, seg, trabajo: d.trabajo / (d.series * d.seg || 1) * series * seg, peso: u.peso || undefined, aSuMedida: true }
  }
  const reps = ajusta(u.reps, I?.repsMin, I?.repsMax) ?? d.reps
  return { ...d, series, reps, trabajo: d.trabajo / (d.series * (d.reps || 1)) * series * reps, peso: u.peso || undefined, aSuMedida: true }
}

/** Reparte una mezcla (% por clave) entre n elementos, en orden. */
export function asigna<T extends string>(mix: Record<string, number>, n: number): (T | undefined)[] {
  const l = Object.entries(mix).filter(([, v]) => v > 0), t = l.reduce((a, [, v]) => a + v, 0)
  if (!t) return Array(n).fill(undefined)
  return Array.from({ length: n }, (_, j) => { let x = (j + 0.5) / n * t; for (const [k, v] of l) { if (x < v) return k as T; x -= v } return l[l.length - 1][0] as T })
}

// ---------------------------------------------------------------------------
// MONTAR UNA SESIÓN
// ---------------------------------------------------------------------------
export interface EjMontado { id: string, k: string, int: string, eje?: string, lado: Lado, series: number, reps: number, seg: number, trabajo: number
  /** Peso de partida: el de la última vez que lo hizo. */
  peso?: string
  /** La dosis sale de lo que hizo la última vez (dentro del rango de la intensidad). */
  aSuMedida?: boolean
  /** Ya lo hacía (en sus sesiones activas o en las últimas semanas). */
  repetido?: boolean }
/** Lo que hizo la última vez con un ejercicio. */
export type Ultima = { series: number, reps: number | null, seg: number | null, peso: string | null }
export interface ParteMontada { p: ParteEst, ejs: EjMontado[], seg: number }
export interface Ov { k: string, eje?: string, lado?: Lado, series?: number }

/** Peso (minutos) de lo que la mesa pide a esta sesión. */
export function pideSesion(m: Mesa, si: number, minSes: number) {
  const its = contenido(m, si)
  const w = its.map(x => pctCapa(m, x.capa) * pctItem(m, x.capa, x.k))
  const t = w.reduce((a, v) => a + v, 0) || 1
  return its.map((x, i) => ({ el: x, min: minSes * w[i] / t }))
}

export function montarSesion(o: {
  m: Mesa, si: number, partes: ParteEst[], cat: EjCat[], cfg: ConfigTrabajo, minSes: number,
  mix: MixSes, elegido: Record<string, string[]>, ov: Record<string, Ov>, semilla: number,
  /** Los ya puestos en las otras sesiones: no se repiten entre sesiones si hay con qué llenar. */
  yaUsados?: Set<string>
  /** Cuántos días ha hecho cada ejercicio, para preferir lo nuevo o lo que menos hace. */
  veces?: Record<string, number>, novedad?: boolean
  /** Lo que hizo la última vez con cada ejercicio: la dosis sale de ahí. */
  ultima?: Record<string, Ultima>
  /** Lo que ya hacía (sesiones activas y últimas semanas) y cuánto se quiere igual (0-100). */
  previos?: Set<string>, pctIgual?: number | null
  /** Las etiquetas de la biblioteca, para medir el parecido (músculos con su padre). */
  etiquetasLib?: any[]
  /** Lo que pide la fase del ciclo (lib/reglasFase): lo de «No hacer» no entra; lo de «Más», primero. */
  reglas?: ReglasFase | null
  /** false = se permite la misma familia en otra sesión (por defecto, se evita). */
  familiasDistintas?: boolean
  /** NIVEL DE SUS EJERCICIOS (media de lo que hace, 1-5). Se proponen hasta 1 por encima. */
  nivelPersona?: { esf: number, ctrl: number } | null
  /** TOPE DE DIFICULTAD (estrellas de esfuerzo y control). Firme: lo que pase de ahí no entra. */
  maxNivel?: number | null
  /** false = sin esqueleto por patrones en la parte principal. */
  esqueleto?: boolean
  /** LO QUE LE GUSTA (ficha › Cómo le gusta entrenar): llena el hueco que deja la fase. */
  gusta?: Gusta | null
  /** SUS PATOLOGÍAS (nombres): un ejercicio clínico de una patología solo sale si la tiene. */
  patologiasPac?: string[]
  /** COMPENSAR: menos o más de un ejercicio, método, ejecución, movimiento o plano (ConfigSes.comp). */
  comp?: Record<string, { h: number, t: number }>
  /** Para revisar: si viene, se apunta cuántos quedan tras cada filtro en cada elección. */
  debug?: any[]
}): ParteMontada[] {
  const { m, si, partes, cat, cfg, minSes, mix, elegido, ov, semilla, yaUsados, veces, novedad, ultima, previos, pctIgual } = o
  const etiquetasLib = o.etiquetasLib || []
  /* COMPENSAR (Manu, 31 dic): un ejercicio llevado a 0 % no se propone; lo demás sube o
     baja la puntuación de los que lo tienen, según cuánto cambia su %. */
  const compS = o.comp || {}, hayComp = Object.keys(compS).length > 0
  const nomEtC: Record<string, string> = hayComp ? Object.fromEntries(etiquetasLib.map((e: any) => [e.id, e.nombre])) : {}
  // Cuanto más sube lo que se quiere respecto a lo que llevaba, más empuja (y al revés).
  const dC = (k: string) => { const x: any = compS[k]; return x && typeof x === 'object' ? (x.t || 0) - (x.h || 0) : 0 }
  const compNota = (c: EjCat) => !hayComp ? 0 : dC('ej:' + c.id) * 40
    + c.int.reduce((s, i) => s + dC('int:' + i) * 25, 0) + c.eje.reduce((s, e) => s + dC('eje:' + e) * 20, 0)
    + Array.from(new Set([...c.movs, ...c.etiquetas.map(i => nomEtC[i]).filter(Boolean)])).reduce((s, n) => s + dC('tag:' + n) * 20, 0)
  const compFuera = (c: EjCat) => compS['ej:' + c.id]?.t === 0
  /* LA FASE DEL CICLO MANDA. Lo de «No hacer» no se propone (como lo que hay que evitar) y
     lo de «Más» pasa por delante: cuantas más cosas de «Más» cubre, más arriba. */
  const reglasNo = o.reglas?.no || [], reglasMas = o.reglas?.mas || []
  const prohibido = (c: EjCat) => reglasNo.some(k => encajaEn(c, k, c.int, etiquetasLib))
  const cuantosMas = (c: EjCat) => reglasMas.filter(k => encajaEn(c, k, c.int, etiquetasLib)).length
  /* LO DEL CUERPO PESA MÁS QUE LAS CAPACIDADES: con «Más: Movilidad + Cadera», una movilidad
     de muñeca encajaba igual (por la capacidad) y salía en vez de la de cadera. */
  const masCuerpo = reglasMas.filter(k => !esCap(k))
  const cuantosCuerpo = (c: EjCat) => masCuerpo.filter(k => encajaEn(c, k, c.int, etiquetasLib)).length
  /* LO QUE LE GUSTA: cuántas de sus cosas cubre el ejercicio (zona, capacidad, ejecución o
     unilateral). Va por detrás de la fase: solo decide cuando la fase no lo ha hecho. */
  const gZ = o.gusta?.zonas || [], gC = o.gusta?.caps || [], gE = (o.gusta?.ejes || []).filter(e => e !== 'uni'), gUni = (o.gusta?.ejes || []).includes('uni')
  const hayG = !!(gZ.length || gC.length || gE.length || gUni)
  const cuantosGusta = (c: EjCat) => gZ.filter(z => z === 'suelo' ? !!c.suelo : c.zonas.includes(z)).length + gC.filter(i => c.int.includes(i)).length
    + gE.filter(e => c.eje.includes(e)).length + (gUni && c.lado !== 'Bilateral' ? 1 : 0)
  const intG = o.gusta?.intensidad
  /* NO DOS CASI IGUALES EN LA MISMA SESIÓN: ni de la misma familia ni muy parecidos (una
     goblet y una frontal, tres curls). Solo si no queda otra cosa que admita la parte. */
  const yaEnSesion: EjCat[] = []
  /* NI LA MISMA FAMILIA EN OTRA SESIÓN: no repetía el mismo ejercicio entre sesiones, pero sí
     sus variantes (el pullover en las tres, cambiando la posición). Se prefiere otra familia;
     solo si no queda nada más que encaje, se repite. */
  const famsOtras = new Set<string>(o.familiasDistintas === false ? [] : cat.filter(c => yaUsados?.has(c.id)).flatMap(c => c.fams || []))
  const deOtraFamilia = (c: EjCat) => !(c.fams || []).some(f => famsOtras.has(f))
  const esfDe = (c: EjCat) => c.nivel?.esf || 1, ctrlDe = (c: EjCat) => c.nivel?.ctrl || 1
  const np = o.nivelPersona && o.nivelPersona.esf > 0 ? o.nivelPersona : null
  /* LA DIFICULTAD ES UN TOPE FIRME (aviso de Sara, 9 dic: «dificultad media/baja y me pone
     dominadas»). No hay «si no queda nada, cualquiera»: si no hay con qué llenar, la parte
     queda corta y la pantalla lo avisa. */
  const dentroDif = (c: EjCat) => !o.maxNivel || (esfDe(c) <= o.maxNivel && ctrlDe(c) <= o.maxNivel)
  /* LO QUE MÁS SE QUIERE TRABAJAR MANDA EN LA PARTE PRINCIPAL. Si la fase pide «Más:
     Fuerza-resistencia», la parte principal es de fuerza-resistencia (13-20 reps, descanso
     corto) y no de fuerza + hipertrofia como venía por defecto (aviso de Sara, 9 dic). */
  const capsMas = reglasMas.filter(esCap).map(k => k.slice(4)).filter(i => CARGA_CENTRO.includes(i))
  const pideObj = (c: EjCat) => pide.some(x => x.el.capa === 'obj' && cubre(c, x.el))
  /* EJERCICIOS CLÍNICOS (aviso de Manu, 18 dic: a Begoña le salía «movilidad de ciático» y
     «abrazo al bebé» en el calentamiento). Los marcados como específicos y los de familias
     clínicas (nervio ciático) solo salen si lo pide un objetivo, la fase, o si la persona
     tiene la patología con que están marcados. */
  const nomEt = (id: string) => String(etiquetasLib.find((x: any) => x.id === id)?.nombre || '')
  const catEt = (id: string) => String(etiquetasLib.find((x: any) => x.id === id)?.categoria || '')
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const patsPac = (o.patologiasPac || []).map(norm)
  const FAM_CLINICAS = ['nervio ciatico']
  const esClinico = (c: EjCat) => !!c.especifico || (c.fams || []).some(f => FAM_CLINICAS.includes(norm(nomEt(f))))
  const tieneSuPat = (c: EjCat) => c.etiquetas.some(i => catEt(i) === 'patologia' && patsPac.some(p => { const t = norm(nomEt(i)).slice(0, 5); return t.length >= 4 && p.includes(t) }))
  const especificoNo = (c: EjCat) => esClinico(c) && !pideObj(c) && !(masCuerpo.length && cuantosCuerpo(c) > 0) && !tieneSuPat(c)
  /* MUÑECA, MANO Y DEDOS: en el calentamiento solo si la parte principal carga la muñeca
     (apoyos con las manos, ejercicios de muñeca), como el pie, el gemelo y el cervical. */
  const esMuneca = (c: EjCat) => (c.fams || []).some(f => /muneca|^mano$|dedos de la mano/.test(norm(nomEt(f))))
  const APOYO_MANO = ['mano', 'puno', 'dedos']
  const cargaMuneca = (c: EjCat) => esMuneca(c) || c.etiquetas.some(i => catEt(i) === 'apoyo' && APOYO_MANO.includes(norm(nomEt(i))))
  /* ESCALA DE PARECIDO DENTRO DE LA SESIÓN (aviso de Manu, 18 dic). Se baja de escalón
     solo si en el anterior no queda nada:
       1. de otra familia y nada parecido a lo que ya lleva;
       2. de la misma familia pero otra variante (press banca plano con barra → inclinado
          con mancuernas): cambia el ángulo, el material o la posición;
       3. cualquiera, menos el mismo ejercicio (ese no se repite nunca en la sesión). */
  const mismaFam = (c: EjCat) => yaEnSesion.some(x => (c.fams || []).some(f => (x.fams || []).includes(f)))
  const muyParecido = (c: EjCat) => yaEnSesion.some(x => parecidoEntre(x, c, etiquetasLib) >= MUY_PARECIDO)
  const escala = (l: EjCat[]) => { const a = l.filter(c => !mismaFam(c) && !muyParecido(c)); if (a.length) return a; const b = l.filter(c => !muyParecido(c)); return b.length ? b : l }
  const casiIgual = (c: EjCat) => yaEnSesion.some(x => (c.fams || []).some(f => (x.fams || []).includes(f)) || parecidoEntre(x, c, etiquetasLib) >= MUY_PARECIDO)
  // PARECIDO A LO ANTERIOR: se lleva la cuenta en toda la sesión para acercarse al % pedido.
  let nTot = 0, nRep = 0
  const esPrevio = (id: string) => !!previos?.has(id)
  const pide = pideSesion(m, si, minSes)
  const falta = new Map(pide.map(x => [x.el.capa + '|' + x.el.k, x.min * 60]))
  const usados = new Set<string>()
  /* CUÁNTOS DE CADA ZONA (Zonas › «Por número»: 2 de pecho, 2 de pierna…). En las partes del
     centro solo entran zonas que aún no han llegado a su número; sin número, como siempre. */
  const cuantosSes: Record<string, number> = (m as any).cuantos || {}
  const porZonaSes: Record<string, number> = {}
  const azar = (id: string) => { let h = semilla * 9301; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 233280; return h / 233280 }
  /* EL SITIO DE CADA PARTE (Ajustes › Entrenador › Orden): inicio, centro o final. */
  const ord = cfg.orden || ORDEN_DEFECTO
  /* LAS ZONAS SE CUMPLEN EN LA PARTE PRINCIPAL (aviso de Manu, 18 dic): el % de Zonas es
     del tiempo de la parte principal; el calentamiento y la vuelta a la calma no lo gastan
     (un estiramiento de gemelo de 4 min daba a «gemelo» más que a glúteo). */
  const fC = fraccionCentro(partes)
  pide.forEach(x => { if (x.el.capa === 'zon') falta.set('zon|' + x.el.k, x.min * 60 * fC) })
  const rolDe = (pi: number): 'inicio' | 'centro' | 'final' => partes.length >= 3
    ? (pi === 0 ? 'inicio' : pi === partes.length - 1 ? 'final' : 'centro')
    : partes.length === 2 ? (pi === 0 ? 'centro' : 'final') : 'centro'
  /* AL PRINCIPIO Y AL FINAL, MEJOR LO QUE NO ES DE CARGA (salían sentadillas con peso al
     calentar). Ya no es una regla escondida: si el entrenador pone fuerza, hipertrofia o
     potencia en esa parte, entran. Y si no hay otra cosa, también. */
  const encaja = (c: EjCat, r: 'inicio' | 'centro' | 'final', pi: string[]) =>
    r === 'centro' || pi.some(i => PESADAS.includes(i)) || !PESADAS.some(i => c.int.includes(i))
  /* SE MONTAN PRIMERO LAS PARTES PRINCIPALES: así el calentamiento sabe qué zonas se van
     a trabajar (activa esas) y la vuelta a la calma estira lo trabajado. Se devuelven en su orden. */
  const hacer = (p0: ParteEst, pi: number) => {
    const rol = rolDe(pi)
    const deMas = p0.i.filter(i => capsMas.includes(i))
    // Sin capacidades de la fase, las que le gustan (de las que pueden ir en la principal).
    const capsG = capsMas.length ? [] : gC.filter(i => CARGA_CENTRO.includes(i))
    // Se SUMAN a las de la parte (no las quitan): la parte sigue pudiendo llevar lo suyo.
    const p: ParteEst = rol === 'centro' && capsMas.length ? { ...p0, i: deMas.length ? deMas : capsMas }
      : rol === 'centro' && capsG.length ? { ...p0, i: Array.from(new Set([...capsG, ...p0.i])) } : p0
    const key = `${si}-${pi}`, meta = minSes * 60 * p.p / 100
    // NÚMERO POR ZONA: el de la parte si lo tiene; si no, el de la sesión (solo en las principales).
    const propio = p.cuantos && Object.values(p.cuantos).some(v => v > 0)
    const cuantos: Record<string, number> = propio ? p.cuantos! : rol === 'centro' ? cuantosSes : {}
    const conCuantos = Object.values(cuantos).some(v => v > 0)
    const porZona: Record<string, number> = propio ? {} : porZonaSes
    const zonaQueCuenta = (c: EjCat) => c.zonas.find(z => (cuantos[z] || 0) > (porZona[z] || 0))
    // ACTIVAR AL PRINCIPIO lo que se trabaja en las principales (ya montadas).
    const activar = rol === 'inicio' && ord.activarInicio !== false ? new Set(yaEnSesion.flatMap(x => x.zonas)) : null
    const patsPpal = new Set(yaEnSesion.flatMap(x => x.pats || [])), movsPpal = new Set(yaEnSesion.flatMap(x => x.movs || []))
    const munecaPpal = yaEnSesion.some(cargaMuneca)
    // Con descanso activo, el ejercicio corto va con su intensidad ligera, no con la de la parte.
    const intDe = (c: EjCat) => p.i.find(i => admite(c, i, cfg)) || (p.pareja ? LIGERAS.find(i => admite(c, i, cfg)) : null) || p.i[0]
    const esLigero = (c: EjCat) => !p.i.some(i => admite(c, i, cfg)) && LIGERAS.some(i => admite(c, i, cfg))
    let toca: 'principal' | 'ligero' = 'principal'
    // Puntuación: cuánto de lo que aún falta cubre; un poco de azar para que "rehacer" cambie
    // LO NUEVO PRIMERO (si se pide): un empujón al que nunca ha hecho y menos cuanto más
    // lo ha hecho. No pasa por delante de lo que hace falta cubrir: solo desempata.
    const extra = (c: EjCat) => !novedad ? 0 : !(veces?.[c.id]) ? 500 : 300 / (1 + veces![c.id])
    // En el centro, un empujón a lo que más se puede cargar (no pasa por delante de cubrir lo que falta).
    const nota = (c: EjCat) => pide.reduce((s, x) => s + (cubre(c, x.el) ? (falta.get(x.el.capa + '|' + x.el.k) || 0) : 0), 0) + azar(c.id) * 30 + extra(c)
      + (rol === 'centro' ? techoDe(c.int) * 60 : 0) + cuantosMas(c) * 300 + cuantosCuerpo(c) * 900
      + (activar ? c.zonas.filter(z => activar.has(z)).length * 400 : 0)
      + cuantosGusta(c) * 250
      + compNota(c)
      // INTENSIDAD QUE LE GUSTA: intensa empuja a los de más esfuerzo; suave, a los de menos.
      + (intG === 'intensa' ? esfDe(c) * 60 : intG === 'suave' ? (6 - esfDe(c)) * 60 : 0)
      // CALENTAMIENTO QUE PREPARA LO QUE VIENE: mismos patrones de movimiento que la principal
      // (si hay sentadilla, algo de sentadilla o cadera), no solo la misma zona.
      + (activar ? (c.pats || []).filter(pt => patsPpal.has(pt)).length * 400 + c.movs.filter(mv => movsPpal.has(mv)).length * 120 : 0)
      // Si le gusta intenso, activación dinámica (control, equilibrio) antes que movilidad suave.
      + (activar && intG === 'intensa' && (c.int.includes('ctrl') || c.int.includes('equi')) ? 300 : 0)
    // SIN REPETIR ENTRE SESIONES: con dos días salía la misma sesión. Lo puesto en las otras
    // queda fuera; solo si así no queda nada que admita la intensidad, se repite.
    const candidatos = () => {
      // DESCANSO ACTIVO: toca el corto (control, equilibrio…) detrás de cada principal.
      if (p.pareja && toca === 'ligero') {
        const lig = cat.filter(c => !c.evitar && !prohibido(c) && !especificoNo(c) && dentroDif(c) && !usados.has(c.id) && !(lista || []).includes(c.id) && esLigero(c) && !PESADAS.some(i => c.int.includes(i)))
        const sinRep = yaUsados ? lig.filter(c => !yaUsados.has(c.id)) : lig
        if (sinRep.length || lig.length) return sinRep.length ? sinRep : lig
      }
      // Lo que tiene que evitar (Clínico, su momento, un test positivo) no se propone solo.
      /* LO YA PUESTO EN ESTA PARTE, FUERA DESDE EL PRINCIPIO (aviso de Manu, 18 dic). Antes se
         quitaba al final: si el filtro de turno (la zona que falta, lo que le gusta, lo
         conocido) dejaba solo ejercicios ya puestos, no quedaba nada y la parte se cerraba a
         medias con «no hay más ejercicios», habiendo muchos que encajaban. */
      const l0 = cat.filter(c => !c.evitar && !compFuera(c) && !prohibido(c) && !especificoNo(c) && dentroDif(c) && !usados.has(c.id) && !(lista || []).includes(c.id) && p.i.some(i => admite(c, i, cfg)))
      // Solo los que encajan en el sitio de la parte; si ninguno encaja, como antes.
      const enSitio = l0.filter(c => encaja(c, rol, p.i))
      const l1 = enSitio.length ? enSitio : l0
      /* LA ACTIVACIÓN PREPARA LO QUE VIENE (modelo RAMP; Fradkin 2010): movilidad y activación
         de las zonas que trabaja la parte principal. Antes solo se les daba preferencia y
         colaba, por ejemplo, una movilidad de tobillo en una sesión de tren superior. Las zonas
         pequeñas (pie, gemelo, cervical) solo si la principal las usa o la mesa las pide. */
      const pedidas = new Set(pide.filter(x => x.el.capa === 'zon').map(x => x.el.k))
      const prepara = (c: EjCat) => c.zonas.some(z => activar!.has(z) || (pedidas.has(z) && !ZONAS_PEQUENAS.includes(z)) || (ZONAS_PEQUENAS.includes(z) && pedidas.has(z)))
      const soloPequenas = (c: EjCat) => c.zonas.length > 0 && c.zonas.every(z => ZONAS_PEQUENAS.includes(z) && !activar!.has(z) && !pedidas.has(z))
      const deLaSesion = rol === 'inicio' && activar && activar.size ? l1.filter(c => prepara(c) && !soloPequenas(c)) : []
      const l2 = deLaSesion.length ? deLaSesion : l1
      // Muñeca solo si la principal la carga; y A SU NIVEL también al calentar: no más de 3
      // por debajo de hasta dónde llega (a quien llega a 5, nada de nivel 1).
      const sinMuneca = rol === 'inicio' && !munecaPpal ? l2.filter(c => !esMuneca(c)) : l2
      const l3 = sinMuneca.length ? sinMuneca : l2
      const suelo = rol === 'inicio' && np ? Math.max(1, Math.ceil(np.esf) - 3) : 1
      const noTanFacil = suelo > 1 ? l3.filter(c => esfDe(c) >= suelo) : l3
      const l = noTanFacil.length ? noTanFacil : l3
      const sinRepetir = yaUsados ? l.filter(c => !yaUsados.has(c.id)) : l
      const sinFamilia = sinRepetir.filter(deOtraFamilia)
      const base0 = sinFamilia.length ? sinFamilia : sinRepetir.length ? sinRepetir : l
      const base1 = escala(base0)
      const distintos = base1
      /* NÚMERO POR ZONA = MÍNIMO. Primero lo que aún falta de cada zona; cuando están todos,
         se sigue llenando el tiempo con lo demás (antes se paraba y la parte quedaba corta). */
      const deLasQueFaltan = conCuantos ? base1.filter(c => !!zonaQueCuenta(c)) : []
      const baseZ = deLasQueFaltan.length ? deLasQueFaltan : base1
      /* A SU NIVEL: hasta 1 por encima del nivel de sus ejercicios en esfuerzo y control
         (si no queda nada así, como antes). */
      // Si le gusta suave, sin pasar de su nivel; si intensa, hasta 2 por encima en esfuerzo.
      const sube = intG === 'suave' ? 0 : intG === 'intensa' ? 2 : 1
      const aSuNivel = np ? baseZ.filter(c => esfDe(c) <= Math.ceil(np.esf) + sube && ctrlDe(c) <= Math.ceil(np.ctrl) + 1) : []
      const baseN = aSuNivel.length ? aSuNivel : baseZ
      /* DIFICULTAD PAREJA en las principales: no meter un esfuerzo 1 entre esfuerzos 4-5.
         Se queda a 1 del más exigente que ya lleva la parte (el descanso activo va aparte). */
      const principalesYa = (lista || []).map(k => cat.find(x => x.id === k)).filter(c => c && !esLigero(c)) as EjCat[]
      const ref = principalesYa.length ? Math.max(...principalesYa.map(esfDe)) : 0
      /* LA ZONA QUE VA MÁS ATRASADA MANDA (aviso de Manu, 18 dic: pedía glúteo 21 % y salía
         lo que menos). Si a una zona pedida le falta más de la mitad de lo suyo, se elige de
         entre los que la trabajan, por delante del esqueleto y de la dificultad pareja
         (que antes, con un peso muerto de 5★, dejaba fuera todos los puentes de glúteo). */
      const zAtras = rol === 'centro' ? pide.filter(x => x.el.capa === 'zon' && x.min > 0)
        .map(x => ({ x, r: (falta.get('zon|' + x.el.k) || 0) / (x.min * 60 * fC), f: falta.get('zon|' + x.el.k) || 0 }))
        .filter(z => z.r > 0.2).sort((a, b) => b.f - a.f) : []
      /* CADA SESIÓN, INDEPENDIENTE (aviso de Manu, 18 dic): cada una tiene que llegar a sus
         % por sí misma. Si para una zona ya no queda nada nuevo (lo bueno se lo llevó la A),
         se repite uno de otra sesión antes que quedarse corta. Dentro de la sesión, nunca. */
      const aNivel = (x: EjCat[]) => np ? x.filter(c => esfDe(c) <= Math.ceil(np.esf) + (intG === 'suave' ? 0 : intG === 'intensa' ? 2 : 1) && ctrlDe(c) <= Math.ceil(np.ctrl) + 1) : x
      const deZona = zAtras.length ? (() => {
        for (const z of zAtras) { const l = baseN.filter(c => cubre(c, z.x.el)); if (l.length) return l }
        // Entre sesiones, la misma escala: primero otra variante (no el mismo de la otra sesión); si no hay, el mismo.
        for (const z of zAtras) { const l = aNivel(escala(l2.filter(c => cubre(c, z.x.el) && !yaUsados?.has(c.id)))); if (l.length) return l }
        for (const z of zAtras) { const l = aNivel(escala(l2.filter(c => cubre(c, z.x.el)))); if (l.length) return l }
        return []
      })() : []
      const baseZn = deZona.length ? deZona : baseN
      const parejos = rol === 'centro' && p.parejaDif !== false && ref ? baseZn.filter(c => esfDe(c) >= ref - 1) : []
      const baseP = parejos.length ? parejos : baseZn
      const base = rol === 'centro' && o.esqueleto !== false ? porEsqueleto(baseP) : baseP
      if (o.debug) o.debug.push({ parte: key, rol, ya: (lista || []).length, l0: l0.length, sitio: l1.length, l: l.length, sinRep: sinRepetir.length, fam: base0.length, distintos: base1.length, zonaNum: baseZ.length, nivel: baseN.length,
        atrasada: zAtras.map(z => z.x.el.k + ' ' + Math.round(z.r * 100) + '%').join(', '), deZona: deZona.length, parejos: baseP.length, esqueleto: base.length,
        gusta: hayG ? base.filter(c => cuantosGusta(c) > 0).length : '-', top: base.slice().sort((a, b) => nota(b) - nota(a)).slice(0, 3).map(c => c.nombre) })
      // CUÁNTO IGUAL A LO QUE YA HACÍA: si toca uno conocido para acercarse al %, de los
      // conocidos; si no, de los nuevos. Si no hay de los que tocan, de todos.
      /* «MÁS» MANDA DE VERDAD: en cada parte, al menos 7 de cada 10 ejercicios salen de lo que
         la fase pide trabajar más (si hay de esos que encajen en la parte). Antes era solo un
         empujón en la puntuación y lo tapaba cubrir lo de la mesa: en un ciclo de cadera
         salía un calentamiento de muñeca, brazos y rótula. */
      if (reglasMas.length) {
        const delCuerpo = masCuerpo.length ? base.filter(c => cuantosCuerpo(c) > 0) : []
        const conMas = delCuerpo.length ? delCuerpo : base.filter(c => cuantosMas(c) > 0)
        if (conMas.length && (nMasParte + 0.5) / (nParte + 1) <= 0.7) return conMas
      }
      /* LO QUE LE GUSTA LLENA EL HUECO: si la fase no ha decidido, la mitad de cada parte
         sale de lo que le gusta (si hay de eso que encaje aquí). */
      if (hayG) {
        const conG = base.filter(c => cuantosGusta(c) > 0)
        if (conG.length && (nGParte + 0.5) / (nParte + 1) <= 0.5) return conG
      }
      if (pctIgual == null || !previos?.size) return base
      const quiereConocido = (nRep + 0.5) / (nTot + 1) <= pctIgual / 100
      const pref = base.filter(c => esPrevio(c.id) === quiereConocido)
      return pref.length ? pref : base
    }
    /* EL ESQUELETO: el siguiente patrón que falta en la parte (rodilla, empuje, cadera,
       tracción, tronco), de entre los que cubren algo de lo que pide la mesa. Cuando están
       todos, se sigue llenando con lo demás. */
    const porEsqueleto = (l: EjCat[]) => {
      const ya = new Set((lista || []).map(k => cat.find(x => x.id === k)).filter(c => c && !esLigero(c)).flatMap(c => c!.pats || []))
      const utiles = pide.length ? l.filter(c => pide.some(x => cubre(c, x.el) && (falta.get(x.el.capa + '|' + x.el.k) || 0) > 0)) : l
      for (const pat of ESQUELETO) {
        if (ya.has(pat)) continue
        const c = (utiles.length ? utiles : l).filter(x => (x.pats || []).includes(pat))
        if (c.length) return c
      }
      return l
    }
    let lista = elegido[key]
    // Cuántos van en esta parte y cuántos de ellos son de «Más» (para el 7 de cada 10).
    let nParte = 0, nMasParte = 0, nGParte = 0
    const calc = (l: string[]) => {
      // ejecución: por capacidad, con la mezcla de la sesión (a mano) o la de Ajustes
      const porInt: Record<string, number[]> = {}
      l.forEach((k, j) => { const c = cat.find(x => x.id === k); if (c) (porInt[intDe(c)] ||= []).push(j) })
      const ejes: (string | undefined)[] = []
      Object.entries(porInt).forEach(([ii, js]) => { const a = asigna(mix.eje?.[ii] || MIX_DEFECTO[ii] || {}, js.length); js.forEach((j, n) => { ejes[j] = a[n] }) })
      // LA EJECUCIÓN TIENE QUE SER UNA QUE EL EJERCICIO ADMITA. La mezcla reparte por
      // intensidad sin mirar el ejercicio, y salía un estiramiento en «concéntrico» o una
      // plancha en «excéntrico». Si la que toca no es suya, se usa la primera de las suyas
      // que esté en la mezcla, y si ninguna, la primera suya.
      l.forEach((k, j) => {
        const c = cat.find(x => x.id === k); if (!c || !c.eje.length) return
        if (ejes[j] && c.eje.includes(ejes[j]!)) return
        const enMix = Object.keys(mix.eje?.[intDe(c)] || MIX_DEFECTO[intDe(c)] || {})
        ejes[j] = c.eje.find(e => enMix.includes(e)) || c.eje[0]
      })
      /* LA EJECUCIÓN QUE LE GUSTA (isométrico, excéntrico…): uno de cada dos de los que la
         admiten la lleva (sin tocar lo puesto a mano). */
      if (gE.length) {
        let n = 0
        l.forEach((k, j) => {
          const c = cat.find(x => x.id === k); if (!c) return
          const suya = gE.find(e => c.eje.includes(e)); if (!suya) return
          if (n++ % 2 === 0) ejes[j] = suya
        })
      }
      const lados = mix.lat ? asigna<Lado>(mix.lat, l.length) : null
      const r = l.map((k, j): EjMontado | null => {
        const c = cat.find(x => x.id === k); if (!c) return null
        const id = `${key}-${j}`, v = ov[id]?.k === k ? ov[id] : null, ii = intDe(c)
        /* EL LADO ES EL DEL EJERCICIO. La mezcla de lateralidad cambiaba ejercicios
           bilaterales a unilaterales que no se pueden hacer así (aviso de Sara, 7 dic) y no
           respetaba lo que dice el ejercicio. Ahora solo cambia entre unilateral y alterno
           (lo que se hace a un lado se puede alternar, y al revés); un bilateral sigue
           bilateral, y lo marcado en el amasar (por defecto) no se toca. */
        const quiere = lados?.[j]
        const ladoMix = !c.ladoFijo && c.lado !== 'Bilateral' && quiere && quiere !== 'Bilateral' ? quiere : c.lado
        const eje = v?.eje || ejes[j], lado = (v?.lado || ladoMix) as Lado
        const d = dosisSuya(cfg, c, ii, eje, lado, ultima?.[k])
        // LAS SERIES A MANO (menú del ejercicio): mandan, y su tiempo se recalcula.
        // Las de la parte (estructura) para todos; las puestas a mano en un ejercicio, por encima.
        const sP = p.s && p.s > 0 ? p.s : 0
        const sv = v?.series && v.series > 0 ? { series: v.series, trabajo: d.trabajo / (d.series || 1) * v.series, seriesMano: true }
          : sP ? { series: sP, trabajo: d.trabajo / (d.series || 1) * sP } : {}
        return { id, k, int: ii, eje, lado, ...d, ...sv, repetido: esPrevio(k) }
      }).filter(Boolean) as EjMontado[]
      /* EN SUPERSERIE O CIRCUITO, LAS MISMAS SERIES EN TODO EL GRUPO. Cada ejercicio traía
         las suyas (4 en fuerza, 2 en lo demás, o las de la última vez) y en una superserie
         de 3 salían 4, 2 y 2: no se pueden hacer seguidos. Todo el grupo lleva las del que
         más tiene, y su tiempo se recalcula. */
      if (p.org !== 'ejercicio') {
        const g = Math.max(2, p.g || 3)
        for (let i = 0; i < r.length; i += g) {
          // Si en el grupo se han puesto a mano (las vueltas del circuito), mandan esas.
          const grupo = r.slice(i, i + g), mano = grupo.find(e => (e as any).seriesMano), s = mano ? mano.series : Math.max(...grupo.map(e => e.series))
          grupo.forEach(e => { if (e.series !== s) { e.trabajo = e.trabajo / (e.series || 1) * s; e.series = s } })
        }
      }
      return r
    }
    if (!lista) {
      lista = []
      /* LA VUELTA A LA CALMA LLEVA UN ESTIRAMIENTO DE LO TRABAJADO: de los que estiran, el
         que más zonas comparte con lo que ya lleva la sesión. */
      /* Y CON MASAJE, SI ASÍ SE ELIGE (Ajustes › Orden y montaje › «Vuelta a la calma sobre lo
         trabajado», Manu 28 dic): un estiramiento y/o un masaje de lo trabajado. */
      if (rol === 'final' && ord.estirarFinal) {
        const trabajadas = new Set(yaEnSesion.flatMap(x => x.zonas))
        const comun = (c: EjCat) => c.zonas.filter(z => trabajadas.has(z)).length
        for (const que of (ord.calmaCon?.length ? ord.calmaCon : ['est'])) {
          const est = cat.filter(c => !c.evitar && !prohibido(c) && !especificoNo(c) && dentroDif(c) && !usados.has(c.id) && !lista!.includes(c.id) && (c.int.includes(que) || (!c.int.length && admite(c, que, cfg))) && !casiIgual(c))
            .sort((a, b) => comun(b) - comun(a) || azar(a.id) - azar(b.id))[0]
          if (est) { lista.push(est.id); yaEnSesion.push(est); nTot++; if (esPrevio(est.id)) nRep++ }
        }
      }
      // se llena hasta su tiempo con lo que más cubre de lo que falta
      /* TOPE DE EJERCICIOS: 8 por parte se quedaba corto en la principal con dosis cortas
         (2 × 17 = 1 min de trabajo): 8 ejercicios daban 9 min de 17 y el aviso decía que no
         había más (aviso de Manu, 18 dic). En la principal, hasta 16. */
      while (lista.length < topeEjercicios(rol)) {
        const tot = calc(lista).reduce((n, e) => n + e.trabajo, 0)
        if (tot >= meta * 0.9) break
        const c = candidatos().filter(x => !lista!.includes(x.id)).sort((a, b) => nota(b) - nota(a))[0]
        if (!c) break
        lista.push(c.id); yaEnSesion.push(c); nTot++; if (esPrevio(c.id)) nRep++
        if (p.pareja) toca = esLigero(c) ? 'principal' : 'ligero'
        if (conCuantos && !esLigero(c)) { const z = zonaQueCuenta(c); if (z) porZona[z] = (porZona[z] || 0) + 1 }
        nParte++; if (masCuerpo.length ? cuantosCuerpo(c) > 0 : cuantosMas(c) > 0) nMasParte++
        if (hayG && cuantosGusta(c) > 0) nGParte++
        const t = calc([c.id])[0]?.trabajo || 0
        pide.forEach(x => { if (cubre(c, x.el) && (x.el.capa !== 'zon' || rol === 'centro')) { const kk = x.el.capa + '|' + x.el.k; falta.set(kk, Math.max(0, (falta.get(kk) || 0) - t)) } })
      }
      // EL ORDEN: primero los multiarticulares (lo que va primero es lo que más fuerza gana:
      // meta-análisis de Nunes et al. 2021; ACSM), luego los que más se pueden cargar y al
      // final los pequeños. Solo al montarlo solo; si lo has colocado a mano, se respeta.
      const techo = (k: string) => techoDe(cat.find(x => x.id === k)?.int || [])
      const multi = (k: string) => Math.min(2, cat.find(x => x.id === k)?.multi || 0)
      lista = lista.map((k, n) => ({ k, n })).sort((a, b) => multi(b.k) - multi(a.k) || techo(b.k) - techo(a.k) || a.n - b.n).map(x => x.k)
      lista = ordenarRitmo(lista, p, cat, m, esLigero)
      elegido[key] = lista
    } else {
      nTot += lista.length; nRep += lista.filter(esPrevio).length
      if (conCuantos) lista.forEach(k => { const c = cat.find(x => x.id === k); if (c && !esLigero(c)) { const z = zonaQueCuenta(c); if (z) porZona[z] = (porZona[z] || 0) + 1 } })
      lista.forEach(k => { const c = cat.find(x => x.id === k); if (c) yaEnSesion.push(c) })
    }
    lista.forEach(k => usados.add(k))
    const ejs = calc(lista)
    return { p: p0, ejs, seg: ejs.reduce((n, e) => n + e.trabajo, 0) }
  }
  const ordenMontaje = partes.map((_, i) => i).sort((a, b) => (rolDe(a) === 'centro' ? 0 : rolDe(a) === 'inicio' ? 1 : 2) - (rolDe(b) === 'centro' ? 0 : rolDe(b) === 'inicio' ? 1 : 2) || a - b)
  const res: ParteMontada[] = new Array(partes.length)
  ordenMontaje.forEach(i => { res[i] = hacer(partes[i], i) })
  return res
}

/**
 * ALTERNATIVAS PARA CAMBIAR UN EJERCICIO: las parecidas con el MISMO criterio que el
 * editor y el taller (`parecidoEntre`: músculo, articulación, movimiento y patrón), que
 * admitan la intensidad de la parte y que no haya que evitar. Antes aquí «parecido» era
 * compartir zona, movimiento u objetivo, y daba alternativas distintas a las del taller.
 */
/**
 * EL ORDEN DE UNA PARTE SEGÚN SU RITMO. La zona de cada ejercicio es la suya de más peso en
 * Zonas. 'mezcla': una de cada zona y vuelta a empezar (cada zona descansa mientras se
 * trabaja otra). 'bloques': todo lo de una zona y luego la siguiente. Con descanso activo,
 * detrás de cada principal va uno corto, de otra zona si se puede.
 */
export function ordenarRitmo(lista: string[], p: ParteEst, cat: EjCat[], m: Mesa, esLigero: (c: EjCat) => boolean): string[] {
  const c = (k: string) => cat.find(x => x.id === k)
  const peso = (z: string) => (m.z.includes(z) ? pctItem(m, 'zon', z) : 0)
  const zona = (k: string) => { const zs = c(k)?.zonas || []; return zs.length ? [...zs].sort((a, b) => peso(b) - peso(a))[0] : '·' }
  const ligeros = p.pareja ? lista.filter(k => { const e = c(k); return !!e && esLigero(e) }) : []
  const principales = lista.filter(k => !ligeros.includes(k))
  const grupos: Record<string, string[]> = {}
  principales.forEach(k => { (grupos[zona(k)] ||= []).push(k) })
  const orden = Object.keys(grupos).sort((a, b) => peso(b) - peso(a))
  let base: string[] = []
  if ((p.ritmo || 'mezcla') === 'bloques') base = orden.flatMap(z => grupos[z])
  else { const q = orden.map(z => [...grupos[z]]); while (q.some(g => g.length)) q.forEach(g => { const k = g.shift(); if (k) base.push(k) }) }
  if (!ligeros.length) return base
  const libres = [...ligeros], out: string[] = []
  base.forEach(k => {
    out.push(k)
    if (!libres.length) return
    const j = libres.findIndex(l => zona(l) !== zona(k))
    out.push(libres.splice(j >= 0 ? j : 0, 1)[0])
  })
  return [...out, ...libres]
}

export function alternativas(cat: EjCat[], k: string, p: ParteEst, cfg: ConfigTrabajo, etiquetasLib: any[] = []) {
  const c = cat.find(x => x.id === k)
  if (!c) return []
  return cat.filter(x => x.id !== k && !x.evitar && p.i.some(i => admite(x, i, cfg)))
    .map(x => ({ c: x, enc: parecidoEntre(c, x, etiquetasLib) }))
    .filter(a => a.enc > 0).sort((a, b) => b.enc - a.enc).slice(0, 40)
}

// ---------------------------------------------------------------------------
// A SESIÓN DE LA APP (sesiones.partes)
// ---------------------------------------------------------------------------
export function aPartes(mont: ParteMontada[], cat: EjCat[], cfg: ConfigTrabajo, objetivos: { id: string, nombre: string }[]) {
  const item = (e: EjMontado, grupo?: string) => {
    const c = cat.find(x => x.id === e.k)!, I = cfg.intensidades.find(i => i.id === e.int)
    return {
      ejercicio_id: c.id, nombre: c.nombre, variante: '', capacidad: I?.nombre || '',
      regimen: cfg.ejecuciones.find(x => x.id === e.eje)?.nombre || 'Concéntrico',
      series: String(e.series), reps: e.reps ? String(e.reps) : '', peso: e.peso || '', tiempo: e.seg ? String(e.seg) : '',
      descanso: I?.descanso != null ? String(I.descanso) : '', nota: (e as any).aprox ? 'Antes: 1-2 series suaves de aproximación' : '',
      lado: e.lado, agarre: c.agarre || '', imagen_url: c.imagen_url, variantes_disp: c.variantes || [], tipo_medida: c.tipo_medida,
      objetivos: objetivos.filter(o => c.objs.includes(o.nombre)).map(o => o.id), ...(grupo ? { grupo } : {}),
    }
  }
  const out: any[] = []
  /* POTENCIAR (último paso del calentamiento): 1-2 series suaves del primer ejercicio con
     carga antes de las efectivas. Va como nota en ese ejercicio, que es donde se hace. */
  const iCentro = mont.length >= 3 ? 1 : 0
  const primero = mont[iCentro]?.ejs.find(e => cfg.intensidades.find(i => i.id === e.int)?.carga)
  mont.forEach((x, xi) => {
    const g = Math.max(2, x.p.g || 3)
    if (xi === iCentro && primero) { const k0 = primero.id; x = { ...x, ejs: x.ejs.map(e => e.id === k0 ? { ...e, aprox: true } as any : e) } }
    if (x.p.org === 'circuito' && x.ejs.length > 1) {
      // un circuito por cada grupo de N ejercicios
      for (let i = 0; i < x.ejs.length; i += g) {
        const tr = x.ejs.slice(i, i + g)
        out.push({ nombre: x.ejs.length > g ? `${x.p.n} · circuito ${i / g + 1}` : x.p.n, modo: 'circuito', vueltas: Math.max(...tr.map(e => e.series)), ejercicios: tr.map(e => item(e)) })
      }
    } else if (x.p.org === 'superserie' && x.ejs.length > 1) {
      // `tam_grupo`: la hoja y el taller saben que es de N en N y ponen las letras solas.
      out.push({ nombre: x.p.n, modo: 'superserie', tam_grupo: g, ejercicios: x.ejs.map((e, i) => item(e, String.fromCharCode(65 + Math.floor(i / g)))) })
    } else out.push({ nombre: x.p.n, ejercicios: x.ejs.map(e => item(e)) })
  })
  return out
}
