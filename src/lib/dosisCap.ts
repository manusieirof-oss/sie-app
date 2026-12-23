import { CLAVE_AJUSTE, CONFIG_DEFECTO, leerConfigTrabajo, type ConfigTrabajo } from './trabajo'
/* OBJETIVO DE CADA EJERCICIO (Manu, 22 dic): en «Crear mi sesión» y en «Hazme» se elige si
   es fuerza máxima, hipertrofia…, el lado y la ejecución; las series y repeticiones salen
   solas de eso, como en el entreno del centro. */
export const CAPS: [string, string][] = [['fmax', 'Fuerza máxima'], ['fuerza', 'Fuerza'], ['hiper', 'Hipertrofia'], ['fres', 'Fuerza-resistencia'], ['res', 'Resistencia'], ['expl', 'Explosiva']]
export const LADOS: string[] = ['Bilateral', 'Unilateral', 'Alterno']
export const EJES: [string, string][] = [['conc', 'Concéntrico'], ['exc', 'Excéntrico'], ['iso', 'Isométrico'], ['expl', 'Explosivo'], ['plio', 'Pliométrico']]
/* UNA SOLA FUENTE (Manu, 23 dic): las REPES y el DESCANSO de cada estímulo salen de las
   Intensidades del programa (Ajustes › Entrenador); aquí solo las series y los segundos de
   los ejercicios por tiempo, que el programa no tiene. */
const D: Record<string, { s: number, t: number }> = {
  fmax: { s: 5, t: 10 }, fuerza: { s: 4, t: 20 }, hiper: { s: 4, t: 40 }, fres: { s: 3, t: 45 }, res: { s: 2, t: 60 }, expl: { s: 4, t: 15 },
}
const intDe = (cap: string, cfg?: ConfigTrabajo | null) => (cfg || CONFIG_DEFECTO).intensidades.find(i => i.id === cap) || CONFIG_DEFECTO.intensidades.find(i => i.id === cap)
/** Las repes que se ponen: el máximo del tramo del programa (o el mínimo si no tiene tope). */
export const repsDe = (cap: string, cfg?: ConfigTrabajo | null) => { const x = intDe(cap, cfg); return x?.repsMax ?? x?.repsMin ?? 12 }
/** El tramo como texto: «1-3», «21+». */
export const tramoDe = (cap: string, cfg?: ConfigTrabajo | null) => { const x = intDe(cap, cfg); return x?.repsMin != null && x?.repsMax != null ? `${x.repsMin}-${x.repsMax}` : x?.repsMin != null ? `${x.repsMin}+` : String(repsDe(cap, cfg)) }
export const descansoDe = (cap: string, cfg?: ConfigTrabajo | null) => intDe(cap, cfg)?.descanso ?? 60
/** Series, reps (o segundos) de un objetivo. Siempre hay objetivo (Manu, 22 dic: sin
    objetivo las series no tienen sentido); si no se eligió, hipertrofia. */
export const CAP_DEFECTO = 'hiper'
export function dosisCap(cap: string | null | undefined, porTiempo: boolean, cfg?: ConfigTrabajo | null) {
  const k = cap && D[cap] ? cap : CAP_DEFECTO, d = D[k]
  return { series: d.s, reps: porTiempo ? null : repsDe(k, cfg), segundos: porTiempo ? d.t : null }
}
export type AjusteEj = { cap?: string | null, lado?: string | null, eje?: string | null }
export const textoAjuste = (a: AjusteEj, porTiempo: boolean) => {
  const d = dosisCap(a.cap, porTiempo)
  return [`${d.series} × ${d.reps != null ? tramoDe(a.cap && D[a.cap] ? a.cap : CAP_DEFECTO) : d.segundos + ' s'}`, CAPS.find(c => c[0] === (a.cap || CAP_DEFECTO))?.[1], a.lado, EJES.find(e => e[0] === (a.eje || 'conc'))?.[1]].filter(Boolean).join(' · ')
}

/* MI FORMA DE ENTRENAR (Manu, 22 dic): en «Ajustar mi entrenamiento», dos casillas apagadas
   por defecto y la tabla de cada estímulo, que el cliente puede cambiar:
   · Verificar el esfuerzo: tras cada ejercicio, «¿cuántas repes te quedaban?», y al final
     un consejo por ejercicio (sube peso, baja peso, bien).
   · Descansos según el estímulo.
   Vale para Hazme y Mis sesiones; «Entrena ya» sigue como está. Datos: sql/app-77. */
export type FilaEst = { reps: number, rirMin: number, rirMax: number, descanso: number }
export type PrefEst = { verificar: boolean, descansos: boolean, tabla: Record<string, FilaEst> }
// Orden de menos a más intenso (la rueda de «Crear mi sesión»).
// Los seis del programa (Ajustes › Entrenador), de menos a más intenso.
export const CAPS_ORDEN: [string, string][] = [['res', 'Resistencia'], ['fres', 'Fuerza-resistencia'], ['hiper', 'Hipertrofia'], ['expl', 'Explosiva'], ['fuerza', 'Fuerza'], ['fmax', 'Fuerza máxima']]
// Las repes y el descanso, del programa; la recámara buena (lo que deben quedar), de la app.
const RIR: Record<string, [number, number]> = { res: [3, 5], fres: [2, 4], hiper: [0, 3], expl: [3, 5], fuerza: [1, 3], fmax: [1, 2] }
export const TABLA_DEFECTO: Record<string, FilaEst> = Object.fromEntries(Object.keys(RIR).map(k => [k, { reps: repsDe(k), rirMin: RIR[k][0], rirMax: RIR[k][1], descanso: descansoDe(k) }]))
export const PREF_DEFECTO: PrefEst = { verificar: false, descansos: false, tabla: TABLA_DEFECTO }
/** La tabla del centro (Ajustes › Entrenador, clave 'app_estimulos') sobre la de siempre. */
export function tablaDe(t: any, cfg0?: ConfigTrabajo | null): Record<string, FilaEst> {
  // Lo que llega a la app: { rir: {...}, trabajo: {config del programa} } (sql/app-89); antes, solo la tabla.
  const cfg = cfg0 || (t?.trabajo ? leerConfigTrabajo({ [CLAVE_AJUSTE]: JSON.stringify(t.trabajo) }) : null)
  const rir = t?.rir || t || {}
  return Object.fromEntries(Object.keys(RIR).map(k => [k, { reps: repsDe(k, cfg), descanso: descansoDe(k, cfg),
    rirMin: rir?.[k]?.rirMin ?? RIR[k][0], rirMax: rir?.[k]?.rirMax ?? RIR[k][1] }]))
}
/** Lo de un ajuste o una sesión (las dos casillas) con la tabla del centro. */
export const prefDe = (f: { verificar?: boolean, descansos?: boolean } | null | undefined, tabla: any): PrefEst => ({ verificar: !!f?.verificar, descansos: !!f?.descansos, tabla: tablaDe(tabla) })
export const limpiaPref = (p: any): PrefEst => ({ verificar: !!p?.verificar, descansos: !!p?.descansos,
  tabla: Object.fromEntries(Object.keys(TABLA_DEFECTO).map(k => [k, { ...TABLA_DEFECTO[k], ...(p?.tabla?.[k] || {}) }])) })
/** Series y reps de un estímulo con la tabla del cliente (si la tiene). */
export function dosisPref(cap: string | null | undefined, porTiempo: boolean, pref?: PrefEst | null) {
  const d = dosisCap(cap, porTiempo), f = pref?.tabla?.[cap || CAP_DEFECTO]
  return f && !porTiempo ? { ...d, reps: f.reps } : d
}
/** El consejo al acabar: ¿llegó al estímulo? `rir` = repes que le quedaban (7 = 7 o más). */
export function consejo(cap: string | null | undefined, rir: number | null | undefined, pref: PrefEst): { ok: boolean | null, t: string } {
  const k = cap || CAP_DEFECTO, f = pref.tabla[k] || TABLA_DEFECTO[k], nom = (CAPS.find(c => c[0] === k)?.[1] || '').toLowerCase()
  if (rir == null) return { ok: null, t: 'Sin dato de las repes que te quedaban.' }
  if (rir > f.rirMax) return { ok: false, t: `Para ${nom} te quedaban demasiadas: sube el peso o haz más repes (busca quedarte con ${f.rirMin}–${f.rirMax}).` }
  if (rir < f.rirMin) return { ok: false, t: k === 'fuerza' || k === 'fmax' || k === 'expl' ? `Llegaste muy al límite: baja un poco el peso (en ${nom}, que te queden ${f.rirMin}–${f.rirMax}).` : `Muy al límite: baja un poco el peso o haz alguna repe menos (que te queden ${f.rirMin}–${f.rirMax}).` }
  return { ok: true, t: `Llegaste al estímulo de ${nom}. ¡Así!` }
}

/* FACTORES DE CADA PARTE (Manu, 22-23 dic): en «Crear mi sesión», cada ejercicio (o toda la
   parte) lleva lo suyo, cada valor con su color (lib/coloresEntreno):
   · Calentamiento: estímulo (movilidad, activación…), ejecución y lado.
   · Parte principal: tipo de fuerza, ejecución y lado.
   · Vuelta a la calma: método de estiramiento y lado. */
export type Factor = { t: string, campo: 'cap' | 'eje' | 'lado', ops: [string, string][], def: string }
const LADO_OPS: [string, string][] = LADOS.map(l => [l, l])
export const FACTORES: Record<string, Factor[]> = {
  calentar: [
    // Los mismos del programa para el inicio de la sesión (Ajustes › Entrenador).
    { t: 'Estímulo', campo: 'cap', def: 'mov', ops: [['mov', 'Movilidad'], ['ctrl', 'Control motor / activación'], ['equi', 'Equilibrio / propiocepción'], ['resp', 'Respiración']] },
    { t: 'Ejecución', campo: 'eje', def: '', ops: [['conc', 'Concéntrico'], ['exc', 'Excéntrico'], ['iso', 'Isométrico']] },
    { t: 'Lado', campo: 'lado', def: '', ops: LADO_OPS }],
  principal: [
    { t: 'Tipo de fuerza', campo: 'cap', def: 'hiper', ops: CAPS_ORDEN },
    { t: 'Ejecución', campo: 'eje', def: 'conc', ops: EJES },
    { t: 'Lado', campo: 'lado', def: '', ops: LADO_OPS }],
  calma: [
    // Los del programa para el final de la sesión.
    { t: 'Estímulo', campo: 'cap', def: 'est', ops: [['est', 'Estiramiento'], ['mov', 'Movilidad'], ['resp', 'Respiración'], ['lib', 'Liberación / masaje']] },
    { t: 'Método de estiramiento', campo: 'eje', def: 'eest', ops: [['eest', 'Estático'], ['edin', 'Dinámico'], ['efnp', 'Isométrico (FNP)'], ['ebal', 'Balístico']] },
    { t: 'Lado', campo: 'lado', def: '', ops: LADO_OPS }],
}
/* LA NATURALEZA DEL EJERCICIO MANDA (Manu, 23 dic): unos abdominales puestos en la vuelta a
   la calma no son un estiramiento. Con sus capacidades de la biblioteca (trabajo.int): si
   encaja en la parte, los factores de la parte; si no, los de lo que es (fuerza → los de la
   principal; estiramiento o liberación → los de la calma; movilidad, control, equilibrio o
   respiración → los del calentamiento). Y por defecto, su propia capacidad. */
const F_IDS = ['fmax', 'fuerza', 'hiper', 'fres', 'res', 'expl'], E_IDS = ['est', 'lib'], C_IDS = ['mov', 'ctrl', 'equi', 'resp']
export function tipoDe(parte: string, int?: string[] | null): string {
  const i = int || []; if (!i.length) return parte
  const f = i.some(x => F_IDS.includes(x)), e = i.some(x => E_IDS.includes(x)), c = i.some(x => C_IDS.includes(x))
  if ((parte === 'principal' && f) || (parte === 'calma' && (e || i.includes('mov') || i.includes('resp'))) || (parte === 'calentar' && c)) return parte
  return f ? 'principal' : e ? 'calma' : c ? 'calentar' : parte
}
/** El valor por defecto de un factor para ese ejercicio: su propia capacidad si está entre las opciones. */
export const defDe = (f: Factor, int?: string[] | null) => f.campo === 'cap' ? (f.ops.find(o => (int || []).includes(o[0]))?.[0] || f.def) : f.def
/** Los nombres de los factores elegidos de un ejercicio (para sus etiquetas de color). */
export const factoresDe = (parte: string, a: AjusteEj, int?: string[] | null) => { const t = tipoDe(parte, int)
  return (FACTORES[t] || []).map(f => f.ops.find(o => o[0] === ((a as any)[f.campo] || defDe(f, int)))?.[1]).filter(Boolean) as string[] }
