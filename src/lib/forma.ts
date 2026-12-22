/* ¿EN QUÉ FORMA ESTÁS? (Manu, 22 dic): no se pregunta, se HACE. Cada patrón es una escalera
   de 5 escalones con estrellas (la dificultad del ejercicio): se empieza por el fácil y se
   sube mientras se consiga; su nivel es el último escalón superado (0 si ni el primero).
   Sirve para: limitar cada patrón a sus estrellas en Hazme y Entrena ya, desbloquear
   (zancadas y splits con sentadilla ★★★ y equilibrio ★★; saltos según su escalera) y
   proponer los retos que son para él. Datos: sql/app-85. */
export type Escalon = { t: string, meta: number, u: 'reps' | 'seg' | 'min', lado?: boolean, busca?: RegExp }
export type Patron = { k: string, t: string, ico: string, como: string, l: Escalon[] }
export const PATRONES: Patron[] = [
  { k: 'sentadilla', t: 'Sentadilla', ico: 'i_fuerza', como: 'Bajar y subir con las piernas, espalda recta.', l: [
    { t: 'Sentarse y levantarse de una silla', meta: 10, u: 'reps', busca: /sentarse.*silla|silla.*levant/i },
    { t: 'Sentadilla al aire', meta: 15, u: 'reps', busca: /^sentadilla( al aire| libre)?$/i },
    { t: 'Sentadilla profunda, talones en el suelo', meta: 15, u: 'reps', busca: /sentadilla profunda/i },
    { t: 'Zancada atrás', meta: 8, u: 'reps', lado: true, busca: /zancada.*atr/i },
    { t: 'Sentadilla búlgara', meta: 8, u: 'reps', lado: true, busca: /b[uú]lgara/i }] },
  { k: 'cadera', t: 'Extensión de cadera', ico: 'i_fuerza', como: 'Empujar con la cadera: glúteo e isquios.', l: [
    { t: 'Puente de glúteo', meta: 15, u: 'reps', busca: /^puente( de gl[uú]teo)?$/i },
    { t: 'Puente a una pierna', meta: 10, u: 'reps', lado: true, busca: /puente.*(una pierna|unilateral)/i },
    { t: 'Peso muerto a una pierna sin peso', meta: 8, u: 'reps', lado: true, busca: /peso muerto.*(una pierna|unilateral)/i },
    { t: 'Hip thrust a una pierna en banco', meta: 12, u: 'reps', lado: true, busca: /hip thrust.*(una pierna|unilateral)/i },
    { t: 'Peso muerto a una pierna con peso', meta: 10, u: 'reps', lado: true, busca: /peso muerto.*(una pierna|unilateral).*(mancuerna|kettle)/i }] },
  { k: 'empuje', t: 'Empuje', ico: 'i_fuerza', como: 'Empujar con los brazos: pecho, hombro y tríceps.', l: [
    { t: 'Flexión en la pared', meta: 15, u: 'reps', busca: /flexi[oó]n.*pared/i },
    { t: 'Flexión apoyado en una mesa', meta: 12, u: 'reps', busca: /flexi[oó]n.*inclinad/i },
    { t: 'Flexión de rodillas', meta: 12, u: 'reps', busca: /flexi[oó]n.*rodillas/i },
    { t: 'Flexión completa', meta: 10, u: 'reps', busca: /^flexi[oó]n( de brazos)?$/i },
    { t: 'Flexión con los pies elevados', meta: 10, u: 'reps', busca: /flexi[oó]n.*(declinad|pies elevad)/i }] },
  { k: 'traccion', t: 'Tracción', ico: 'i_fuerza', como: 'Tirar hacia ti: espalda y bíceps.', l: [
    { t: 'Remo con toalla en la puerta', meta: 12, u: 'reps', busca: /remo.*toalla/i },
    { t: 'Remo invertido alto (mesa o barra alta)', meta: 10, u: 'reps', busca: /remo invertido/i },
    { t: 'Remo invertido bajo', meta: 10, u: 'reps', busca: /remo invertido/i },
    { t: 'Dominada negativa (bajar en 5 s)', meta: 3, u: 'reps', busca: /dominada.*(negativ|exc[eé]ntric)/i },
    { t: 'Dominada', meta: 5, u: 'reps', busca: /^dominada/i }] },
  { k: 'core', t: 'Core', ico: 'i_salud', como: 'Aguantar el tronco firme.', l: [
    { t: 'Plancha de rodillas', meta: 20, u: 'seg', busca: /plancha.*rodillas/i },
    { t: 'Plancha', meta: 30, u: 'seg', busca: /^plancha( frontal)?$/i },
    { t: 'Plancha', meta: 60, u: 'seg', busca: /^plancha( frontal)?$/i },
    { t: 'Plancha lateral', meta: 30, u: 'seg', lado: true, busca: /plancha lateral/i },
    { t: 'Plancha con elevación alterna', meta: 45, u: 'seg', busca: /plancha.*(elevaci|alterna)/i }] },
  { k: 'salto', t: 'Salto', ico: 'i_rayo', como: 'Saltar y caer bien, sin ruido y estable.', l: [
    { t: 'Saltos en el sitio seguidos', meta: 20, u: 'reps', busca: /salto.*sitio|skipping|comba/i },
    { t: 'Salto hacia delante cayendo estable', meta: 5, u: 'reps', busca: /salto.*(horizontal|longitud|delante)/i },
    { t: 'Saltos a los lados', meta: 10, u: 'reps', busca: /salto.*lateral/i },
    { t: 'Salto a un escalón o cajón', meta: 5, u: 'reps', busca: /salto.*(caj[oó]n|step|escal)/i },
    { t: 'Caer desde una altura y rebotar', meta: 5, u: 'reps', busca: /drop jump|salto.*(ca[ií]da|profundidad)/i }] },
  { k: 'equilibrio', t: 'Equilibrio', ico: 'i_persona', como: 'Mantenerte estable sobre una pierna.', l: [
    { t: 'A una pierna', meta: 30, u: 'seg', lado: true, busca: /(apoyo|equilibrio).*(una pierna|unipodal)/i },
    { t: 'A una pierna con ojos cerrados', meta: 15, u: 'seg', lado: true, busca: /ojos cerrados/i },
    { t: 'Alcances en Y sin tocar el suelo', meta: 3, u: 'reps', lado: true, busca: /(star excursion|alcance|y balance)/i },
    { t: 'Zancada con pausa arriba a una pierna', meta: 6, u: 'reps', lado: true, busca: /zancada/i },
    { t: 'Salto a una pierna y aguantar', meta: 5, u: 'reps', lado: true, busca: /salto.*(una pierna|unipodal)/i }] },
  { k: 'fondo', t: 'Fondo', ico: 'i_corazon', como: 'Cuánto aguantas caminando o corriendo seguido.', l: [
    { t: 'Caminar', meta: 10, u: 'min' }, { t: 'Caminar a buen ritmo', meta: 30, u: 'min' },
    { t: 'Correr', meta: 10, u: 'min' }, { t: 'Correr', meta: 20, u: 'min' }, { t: 'Correr', meta: 30, u: 'min' }] },
]
export type Forma = Record<string, number>          // patrón → estrellas (0-5)
export const ESTADOS: [number, string][] = [[1.5, 'Empezando'], [2.5, 'En marcha'], [3.5, 'En forma'], [99, 'Atleta']]
export const media = (f: Forma) => { const v = PATRONES.map(p => f[p.k] ?? 0); return v.reduce((a, b) => a + b, 0) / v.length }
export const estadoDe = (f: Forma) => ESTADOS.find(([m]) => media(f) < m)![1]
export const NOMBRE_PAT: Record<string, string> = Object.fromEntries(PATRONES.map(p => [p.k, p.t]))

/** ¿Llega a lo que pide un reto? Devuelve lo que le falta. */
export function faltaPara(req: Record<string, number> | null | undefined, f: Forma | null) {
  if (!req || !f) return []
  return Object.entries(req).filter(([k, n]) => (f[k] ?? 0) < n).map(([k, n]) => ({ k, n, t: NOMBRE_PAT[k] || k, tiene: f[k] ?? 0 }))
}

/** El filtro de Hazme y Entrena ya: cada patrón hasta sus estrellas, saltos según su
    escalera y zancadas/splits solo con sentadilla ★★★ y equilibrio ★★. */
const PAT_FORMA: Record<string, string> = { rodilla: 'sentadilla', cadera: 'cadera', empuje: 'empuje', traccion: 'traccion', tronco: 'core' }
const SALTO = /salt|pliom|brinc|jump|skipping|comba|burpee/i
const SPLIT = /zancada|split|b[uú]lgar|pistol|una pierna|unipodal|lunge/i
export function vaConSuForma(f: Forma | null | undefined, c: { nombre: string, pats?: string[] }, esf: number) {
  if (!f) return true
  if (SALTO.test(c.nombre) && esf > (f.salto ?? 0)) return false
  if (SPLIT.test(c.nombre) && ((f.sentadilla ?? 0) < 3 || (f.equilibrio ?? 0) < 2)) return false
  const tope = (c.pats || []).map(p => PAT_FORMA[p]).filter(Boolean).map(k => Math.max(1, f[k] ?? 0))
  return !tope.length || esf <= Math.min(...tope)
}
