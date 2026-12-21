import { mejorDe, deCasa } from './series'

// LOS CÁLCULOS DEL PROGRESO (la pestaña Progreso y el enlace para el sanitario): de lo
// hecho en 180 días, los últimos 90 frente a los 90 anteriores. Y, por músculo y por
// articulación, las series de cada una de las últimas 12 semanas (para su gráfica).
export const PATRONES = [
  { k: 'rodilla', t: 'Rodilla · empujar con las piernas', c: 'Sentadillas, zancadas, prensa…' },
  { k: 'cadera', t: 'Cadera · bisagra', c: 'Peso muerto, puente de glúteo, hip thrust…' },
  { k: 'empuje', t: 'Empuje con los brazos', c: 'Flexiones, press de pecho y de hombro…' },
  { k: 'traccion', t: 'Tracción · tirar', c: 'Remos, dominadas, jalones…' },
  { k: 'tronco', t: 'Tronco · core', c: 'Planchas, antirotación, abdominales…' },
]
/** Nombre corto del PATRÓN (no de la articulación): «Rodilla» se leía como la articulación. */
export const PATRON_CORTO: Record<string, string> = { rodilla: 'Sentadilla', cadera: 'Bisagra', empuje: 'Empuje', traccion: 'Tracción', tronco: 'Core', otros: 'Otros' }
export const SEMANAS = 12
/** El patrón de cada ejercicio, por sus músculos (como el generador de sesiones). */
export function patronesDe(mus: string[]) {
  const m = mus.join(' ').toLowerCase(), p: string[] = []
  if (/cu[aá]driceps/.test(m)) p.push('rodilla')
  if (/gl[uú]teo|isquio/.test(m)) p.push('cadera')
  if (/pectoral|tr[ií]ceps/.test(m) || (/deltoides/.test(m) && !/dorsal|trapecio/.test(m))) p.push('empuje')
  if (/dorsal|trapecio|b[ií]ceps|romboides/.test(m)) p.push('traccion')
  if (/abdom|oblicu|transverso|cuadrado lumbar/.test(m)) p.push('tronco')
  return p
}
export function calcularProgreso(d: any) {
  const hoy = new Date((d?.hoy || new Date().toISOString().slice(0, 10)) + 'T12:00:00')
  const dias = (f: string) => Math.round((+hoy - +new Date(f + 'T12:00:00')) / 864e5)
  const ej = d?.ejercicios || {}
  const pat = { cur: {} as Record<string, number>, prev: {} as Record<string, number> }
  const zon: Record<string, number> = {}, mus: Record<string, number> = {}, cap: Record<string, number> = {}
  const zonSem: Record<string, number[]> = {}, musSem: Record<string, number[]> = {}
  const fuerza: Record<string, { cur: number, prev: number }> = {}
  const fechas = new Set<string>(), casa = new Set<string>()
  const suma = (o: Record<string, number[]>, k: string, sem: number, n: number) => { const a = o[k] || (o[k] = Array(SEMANAS).fill(0)); a[SEMANAS - 1 - sem] += n }
  for (const r of d?.registros || []) {
    const t = dias(r.f), cur = t <= 90, info = ej[r.e]; if (!info) continue
    const m = mejorDe(r.s), sem = Math.floor(t / 7)
    for (const p of patronesDe(info.mus || [])) { const o = cur ? pat.cur : pat.prev; o[p] = (o[p] || 0) + m.n }
    if (cur) {
      fechas.add(r.f); if (deCasa(r.o)) casa.add(r.f)
      for (const a of info.art || []) zon[a] = (zon[a] || 0) + m.n
      for (const a of info.mus || []) mus[a] = (mus[a] || 0) + m.n
      if (r.c) cap[r.c] = (cap[r.c] || 0) + m.n
    }
    if (sem < SEMANAS) { for (const a of info.art || []) suma(zonSem, a, sem, m.n); for (const a of info.mus || []) suma(musSem, a, sem, m.n) }
    if (m.rm > 0) { const f = fuerza[r.e] || (fuerza[r.e] = { cur: 0, prev: 0 }); if (cur) f.cur = Math.max(f.cur, m.rm); else f.prev = Math.max(f.prev, m.rm) }
  }
  return { pat, zon, mus, cap, zonSem, musSem, fuerza, ej, sesiones: fechas.size, enCasa: casa.size }
}
export const kg = (x: number) => `${Math.round(x * 2) / 2} kg`.replace('.', ',')
