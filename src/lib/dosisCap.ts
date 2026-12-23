/* OBJETIVO DE CADA EJERCICIO (Manu, 22 dic): en «Crear mi sesión» y en «Hazme» se elige si
   es fuerza máxima, hipertrofia…, el lado y la ejecución; las series y repeticiones salen
   solas de eso, como en el entreno del centro. */
export const CAPS: [string, string][] = [['fmax', 'Fuerza máxima'], ['fuerza', 'Fuerza'], ['hiper', 'Hipertrofia'], ['fres', 'Fuerza-resistencia'], ['res', 'Resistencia'], ['expl', 'Explosiva']]
export const LADOS: string[] = ['Bilateral', 'Unilateral', 'Alterno']
export const EJES: [string, string][] = [['conc', 'Concéntrico'], ['exc', 'Excéntrico'], ['iso', 'Isométrico'], ['expl', 'Explosivo'], ['plio', 'Pliométrico']]
const D: Record<string, { s: number, r: number, t: number }> = {
  fmax: { s: 5, r: 3, t: 10 }, fuerza: { s: 4, r: 5, t: 20 }, hiper: { s: 4, r: 10, t: 40 }, fres: { s: 3, r: 15, t: 45 }, res: { s: 2, r: 20, t: 60 }, expl: { s: 4, r: 6, t: 15 },
}
/** Series, reps (o segundos) de un objetivo. Siempre hay objetivo (Manu, 22 dic: sin
    objetivo las series no tienen sentido); si no se eligió, hipertrofia. */
export const CAP_DEFECTO = 'hiper'
export function dosisCap(cap: string | null | undefined, porTiempo: boolean) {
  const d = D[cap || CAP_DEFECTO] || D[CAP_DEFECTO]
  return { series: d.s, reps: porTiempo ? null : d.r, segundos: porTiempo ? d.t : null }
}
export type AjusteEj = { cap?: string | null, lado?: string | null, eje?: string | null }
export const textoAjuste = (a: AjusteEj, porTiempo: boolean) => {
  const d = dosisCap(a.cap, porTiempo)
  return [`${d.series} × ${d.reps ?? d.segundos + ' s'}`, CAPS.find(c => c[0] === (a.cap || CAP_DEFECTO))?.[1], a.lado, EJES.find(e => e[0] === (a.eje || 'conc'))?.[1]].filter(Boolean).join(' · ')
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
// Repes y descansos como en el programa (Ajustes › Entrenador · Intensidades).
export const TABLA_DEFECTO: Record<string, FilaEst> = {
  res: { reps: 25, rirMin: 3, rirMax: 5, descanso: 30 }, fres: { reps: 15, rirMin: 2, rirMax: 4, descanso: 60 },
  hiper: { reps: 10, rirMin: 0, rirMax: 3, descanso: 90 }, expl: { reps: 5, rirMin: 3, rirMax: 5, descanso: 180 },
  fuerza: { reps: 5, rirMin: 1, rirMax: 3, descanso: 180 }, fmax: { reps: 3, rirMin: 1, rirMax: 2, descanso: 240 },
}
export const PREF_DEFECTO: PrefEst = { verificar: false, descansos: false, tabla: TABLA_DEFECTO }
/** La tabla del centro (Ajustes › Entrenador, clave 'app_estimulos') sobre la de siempre. */
export const tablaDe = (t: any): Record<string, FilaEst> => Object.fromEntries(Object.keys(TABLA_DEFECTO).map(k => [k, { ...TABLA_DEFECTO[k], ...(t?.[k] || {}) }]))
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
/** Los nombres de los factores elegidos de un ejercicio (para sus etiquetas de color). */
export const factoresDe = (parte: string, a: AjusteEj) => (FACTORES[parte] || []).map(f => f.ops.find(o => o[0] === ((a as any)[f.campo] || f.def))?.[1]).filter(Boolean) as string[]
