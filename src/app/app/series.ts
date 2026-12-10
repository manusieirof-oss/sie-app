// LAS SERIES DE UN EJERCICIO (centro y app): lo mejor del día. Peso en kg, tiempo en s.
export const num = (v: any) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0 }
/** 1RM estimado (Epley), solo hasta 12 repeticiones (como en la ficha). */
export const rm1 = (peso: number, reps: number) => !(peso > 0) || !(reps > 0) || reps > 12 ? 0 : reps === 1 ? peso : peso * (1 + reps / 30)
export function mejorDe(series: any) {
  const ss: any[] = Array.isArray(series) ? series : []
  let rm = 0, peso = 0, reps = 0, seg = 0
  for (const s of ss) {
    const p = num(s?.peso), r = num(s?.reps), t = num(s?.segundos ?? s?.seg ?? s?.tiempo)
    rm = Math.max(rm, rm1(p, r)); peso = Math.max(peso, p); reps = Math.max(reps, r); seg = Math.max(seg, t)
  }
  return { rm, peso, reps, seg, n: Math.max(1, ss.length) }
}
export const deCasa = (o: string) => o !== 'centro'
