/* OBJETIVO DE CADA EJERCICIO (Manu, 22 dic): en «Crear mi sesión» y en «Hazme» se elige si
   es fuerza máxima, hipertrofia…, el lado y la ejecución; las series y repeticiones salen
   solas de eso, como en el entreno del centro. */
export const CAPS: [string, string][] = [['fuerza', 'Fuerza máxima'], ['hiper', 'Hipertrofia'], ['fres', 'Fuerza-resistencia'], ['res', 'Resistencia'], ['expl', 'Potencia']]
export const LADOS: string[] = ['Bilateral', 'Unilateral', 'Alterno']
export const EJES: [string, string][] = [['conc', 'Concéntrico'], ['exc', 'Excéntrico'], ['iso', 'Isométrico'], ['expl', 'Explosivo'], ['plio', 'Pliométrico']]
const D: Record<string, { s: number, r: number, t: number }> = {
  fuerza: { s: 4, r: 5, t: 20 }, hiper: { s: 4, r: 10, t: 40 }, fres: { s: 3, r: 15, t: 45 }, res: { s: 2, r: 20, t: 60 }, expl: { s: 4, r: 6, t: 15 },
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
