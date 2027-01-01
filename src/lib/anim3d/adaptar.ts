import type { Animacion, Clave, Pose, Angulos } from './tipos'

/**
 * LA ANIMACIÓN SEGÚN LO PRESCRITO: la misma animación del ejercicio, pero hecha como se
 * ha pedido en la sesión o en la sala.
 *
 *  · LADO: unilateral = solo se mueve un lado (el otro se queda quieto); alterno = un
 *    lado, luego el otro. Solo en animaciones simétricas de brazos (o de piernas sin
 *    apoyar en ellas) y sin material cogido con las dos manos (una barra no va a una mano).
 *  · EJECUCIÓN (ritmo de cada repetición):
 *      concéntrico  → baja en 3 s y sube en 1 s (3-1)
 *      excéntrico   → baja muy despacio, 7 s, y sube en 1,5 s
 *      explosivo    → baja controlado (1,2 s) y sube con fuerza (0,5 s)
 *      pliométrico  → rápido en los dos sentidos
 *      isométrico   → llega a la posición y aguanta (5 s), respirando
 *    "Bajar" es la fase excéntrica: en una sentadilla es la primera mitad; en un curl,
 *    la segunda. Se sabe por el texto de la primera fase ("Baja…" = empieza excéntrico).
 *  · AGARRE: prono (palmas abajo/atrás), supino (palmas arriba/delante) o neutro, girando
 *    los antebrazos en todas las poses. Solo si hay algo en las manos.
 *
 * No toca las que no encajan (alternas de origen, varias fases, circulares…): esas se
 * quedan como están.
 */
export interface Prescripcion { lado?: string | null, regimen?: string | null, agarre?: string | null
  /** Solo para las chapas del visor: el estímulo y las repes en reserva (Entrenando). */
  estimulo?: string | null, reserva?: string | null }

const llano = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const PARES = ['brazo', 'antebrazo', 'mano', 'muslo', 'pierna', 'pie']
const BRAZOS = ['brazo', 'antebrazo', 'mano']
const espejo = (v: Angulos): Angulos => [v[0], -v[1], -v[2]]
const casi = (a: Angulos | undefined, b: Angulos | undefined, tol = 4) => {
  const x = a || [0, 0, 0], y = b || [0, 0, 0]
  return Math.abs(x[0] - y[0]) <= tol && Math.abs(x[1] - y[1]) <= tol && Math.abs(x[2] - y[2]) <= tol
}
/** Cuánto se separa una pose de otra (suma de grados). */
const distancia = (a: Pose, b: Pose) => {
  let d = 0
  new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => {
    if (k === 'avance') return
    const x = a[k] || [0, 0, 0], y = b[k] || [0, 0, 0]
    d += Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2])
  })
  return d
}

// ── RITMO ────────────────────────────────────────────────────────────────────
/** Segundos de la fase excéntrica y de la concéntrica (o null = isométrico / no se toca). */
function tempo(regimen: string): { exc: number, con: number } | 'iso' | null {
  const r = llano(regimen)
  if (/isometric/.test(r)) return 'iso'
  if (/excentric/.test(r)) return { exc: 7, con: 1.5 }
  if (/explosiv/.test(r)) return { exc: 1.2, con: .5 }
  if (/pliometric/.test(r)) return { exc: .45, con: .4 }
  if (/concentric/.test(r)) return { exc: 3, con: 1 }
  return null
}
/** La pose más lejana a la de partida: el final de la primera fase. */
function pico(claves: Clave[]): number {
  let k = 0, max = -1
  claves.forEach((c, i) => { const d = distancia(c.p, claves[0].p); if (d > max + .5) { max = d; k = i } })
  return k
}
function ritmo(a: Animacion, regimen: string): Animacion {
  const tp = tempo(regimen)
  const cl = a.claves
  if (!tp || cl.length < 3 || cl.length > 6) return a
  const k = pico(cl)
  if (k === 0 || k === cl.length - 1) return a
  // ¿Vuelve a la de partida? (una repetición de ida y vuelta)
  if (!casi(cl[cl.length - 1].p.raiz, cl[0].p.raiz) || distancia(cl[cl.length - 1].p, cl[0].p) > 20) return a
  const f1 = llano(cl[0].fase || '')
  const empiezaBajando = /baja|abajo|desciende|⬇/.test(f1) && !/empuja|tira/.test(f1)
  const tA = cl[k].t, resto = 1 - tA
  if (tp === 'iso') {
    // Llega en 1 s, aguanta 5 s respirando y vuelve en 1 s.
    const p = cl[k].p, r = (d: number): Pose => ({ ...p, pecho: [(p.pecho?.[0] || 0) - d, p.pecho?.[1] || 0, p.pecho?.[2] || 0] })
    const dur = 7
    return { ...a, dur, claves: [
      { t: 0, fase: cl[0].fase, p: cl[0].p }, { t: 1 / dur, fase: '⏸️ Aguanta en esta posición', p: r(0) },
      { t: 3.5 / dur, p: r(2.5) }, { t: 6 / dur, p: r(0) }, { t: 1, p: cl[0].p },
    ] }
  }
  const d1 = empiezaBajando ? tp.exc : tp.con, d2 = empiezaBajando ? tp.con : tp.exc
  const dur = d1 + d2
  const claves = cl.map((c, i) => ({ ...c, t: i <= k ? (c.t / (tA || 1)) * d1 / dur : (d1 + ((c.t - tA) / (resto || 1)) * d2) / dur }))
  return { ...a, dur, claves }
}

// ── LADO ─────────────────────────────────────────────────────────────────────
/** Huesos del lado D que se mueven de forma simétrica con el I (o null si no es simétrica). */
function simetricos(a: Animacion): string[] | null {
  const cl = a.claves, mueven: string[] = []
  for (const parte of PARES) {
    const d = parte + 'D', i = parte + 'I'
    const seMueve = cl.some(c => !casi(c.p[d], cl[0].p[d]))
    if (!seMueve) continue
    if (!cl.every(c => casi(c.p[i], c.p[d] ? espejo(c.p[d]) : undefined, 6))) return null
    mueven.push(parte)
  }
  return mueven.length ? mueven : null
}
function lado(a: Animacion, ladoP: string): Animacion {
  const l = llano(ladoP)
  const uni = /unilateral/.test(l), alt = /altern/.test(l)
  if (!uni && !alt) return a
  const partes = simetricos(a)
  if (!partes) return a
  const esBrazo = partes.every(p => BRAZOS.includes(p))
  // Piernas: solo si no se apoya en ellas (una sentadilla a una pierna es otro ejercicio).
  const apoyaPiernas = (a.apoyo?.a || []).some(h => /pie|pierna|muslo/.test(h))
  if (!esBrazo && apoyaPiernas) return a
  // Una barra (o algo entre las dos manos) no se hace a una mano.
  if (esBrazo && (a.props || []).some(p => p.entre && p.entre.some(h => /mano/.test(h)) && p.entre.some(h => /manoD/.test(h)) && p.entre.some(h => /manoI/.test(h)))) return a
  const quieto = (c: Clave, s: 'D' | 'I'): Clave => {
    const p = { ...c.p }
    for (const parte of partes) p[parte + s] = a.claves[0].p[parte + s] || [0, 0, 0]
    return { ...c, p }
  }
  // El lado I hace lo que hacía el D (en espejo), y el D se queda quieto.
  const delOtro = (c: Clave): Clave => {
    const p = { ...c.p }
    for (const parte of partes) { p[parte + 'I'] = espejo(c.p[parte + 'D'] || [0, 0, 0]); p[parte + 'D'] = a.claves[0].p[parte + 'D'] || [0, 0, 0] }
    return { ...c, p }
  }
  // Las mancuernas: con un lado, solo en la mano que trabaja.
  const props = (a.props || []).filter(p => !(uni && p.en && /I$/.test(p.en)))
  if (uni) return { ...a, props, claves: a.claves.map(c => quieto(c, 'I')) }
  const mitad = (c: Clave, desde: number, otro: boolean): Clave => ({ ...(otro ? delOtro(c) : quieto(c, 'I')), t: desde + c.t / 2, fase: c.fase ? c.fase + (otro ? ' (el otro lado)' : '') : undefined })
  const claves = [...a.claves.slice(0, -1).map(c => mitad(c, 0, false)), ...a.claves.map(c => mitad(c, .5, true))]
  return { ...a, props, dur: a.dur * 2, claves }
}

// ── AGARRE ───────────────────────────────────────────────────────────────────
function agarre(a: Animacion, ag: string): Animacion {
  const g = llano(ag)
  const y = /supin/.test(g) ? 70 : /pron/.test(g) ? -70 : /neutr/.test(g) ? 0 : null
  if (y === null) return a
  const enManos = (a.props || []).some(p => (p.en && /mano/.test(p.en)) || (p.entre && p.entre.some(h => /mano/.test(h))) || (p.desde && /mano/.test(p.desde)))
  if (!enManos) return a
  return { ...a, claves: a.claves.map(c => {
    const p = { ...c.p }
    for (const s of ['D', 'I'] as const) { const v = p['antebrazo' + s] || [0, 0, 0]; p['antebrazo' + s] = [v[0], s === 'D' ? y : -y, v[2]] }
    return { ...c, p }
  }) }
}

/** La animación hecha como se ha prescrito (lado, ejecución y agarre). */
export function adaptarAnimacion(a: Animacion, pr: Prescripcion | null | undefined): Animacion {
  if (!pr) return a
  let r = a
  if (pr.agarre) r = agarre(r, pr.agarre)
  if (pr.regimen) r = ritmo(r, pr.regimen)
  if (pr.lado) r = lado(r, pr.lado)
  return r
}
