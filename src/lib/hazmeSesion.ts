import { vaConSuForma, type Forma } from '@/lib/forma'
import { dosisCap } from '@/lib/dosisCap'
import { catalogo, ESQUELETO, ZONAS_PEQUENAS, type EjCat } from '@/lib/montarCalor'
import { indices } from '@/lib/mapaTrabajo'
import { categoriaDe } from '@/lib/etiquetas'
import { encajaEn } from '@/lib/reglasFase'
import { avisosDeEjercicio } from '@/lib/avisosZona'
import { anatomiaDe } from '@/components/TrabajoEjercicio'
import { type Gusta } from '@/lib/estiloEntreno'

/**
 * «HAZME UNA SESIÓN» (app de clientes): monta una sesión con lo que pide la persona
 * (dónde, cuánto tiempo, qué zonas, qué material, qué intensidad), lo que le gusta
 * (su ficha) y SIN lo que no debe hacer ni lo que toque sus molestias activas.
 * Calentamiento (~15 %), principal (~70 %) y vuelta a la calma (~15 %).
 */
export type Donde = 'casa' | 'gimnasio'
export type Intensidad = 'suave' | 'media' | 'intensa'
export interface Pedido { donde: Donde, minutos: number, zonas: string[], material: string[], intensidad: Intensidad,
  /** «Tu entreno de hoy»: dificultad en estrellas (1-5, tope de esfuerzo) y si mezcla cardio. */
  estrellas?: number, cardio?: boolean,
  /** Lo que quiere trabajar (22 dic): ids de etiquetas de músculos y de movimientos (patrones). */
  musculos?: string[], movs?: string[],
  /** Estímulos que NO quiere (lado: Bilateral/Unilateral/Alterno; ejecución: conc, exc, iso, expl, plio). */
  sinEst?: string[]
  /** Retos (22 dic): las capacidades de la parte principal (p. ej. ['mov'] en movilidad, ['ctrl'] en control). */
  capsPri?: string[]
  /** ¿En qué forma estás? (lib/forma): cada patrón hasta sus estrellas. */
  forma?: Forma | null }
/** Material para el pedido: las claves de siempre y los nombres de la lista completa (n:…). */
export const materialPedido = (nombres: string[]) => ['nada', ...MATERIAL_CASA.filter(m => m[0] !== 'nada' && nombres.some(x => m[2].test(x) || x === m[1])).map(m => m[0]), ...nombres.map(n => 'n:' + n)]
/** Cardio: saltos, comba, burpees, escaladores… (por el nombre). */
const CARDIO = /salt|comba|cuerda|burpee|escalador|jumping|trote|carrera|correr|skipping|boxeador|rodillas al pecho|bici|remo erg|el[ií]ptic|cinta/i
/** Cardio en máquina (cinta, bici, elíptica, remo…): un bloque de 5 minutos seguidos. */
const MAQ_CARDIO = /cinta|bicicleta est[aá]tica|bicicleta de aire|el[ií]ptic|remo erg|escaladora/i
const esCardio = (n: string) => CARDIO.test(n) && !/abdominal|crunch/i.test(n)
/** Estrellas → intensidad (para la dosis y lo que se elige). */
export const intensidadDe = (e: number): Intensidad => e <= 2 ? 'suave' : e === 3 ? 'media' : 'intensa'
export interface EjHazme { id: string, nombre: string, imagen: string | null, raw: any, parte: 'calentar' | 'principal' | 'calma', series: number, reps: number | null, segundos: number | null, clave: string, cap?: string
  /** Cómo se hace (Manu, 1 ene: «en Entrena ya no dice si es isométrico…»): su lado y la primera ejecución que admite y no ha quitado. */
  lado?: string | null, regimen?: string | null }

export const ZONAS_HAZME: [string, string][] = [['todo', 'Todo el cuerpo'], ['pierna', 'Pierna'], ['gluteo', 'Glúteo'], ['core', 'Core'], ['espalda', 'Espalda'], ['pectoral', 'Pecho'], ['brazo', 'Brazos y hombro']]
export const MATERIAL_CASA: [string, string, RegExp][] = [
  ['nada', 'Nada', /^$/], ['gomas', 'Gomas', /goma|banda|miniband|el[aá]stic|tubing/i], ['mancuernas', 'Mancuernas', /mancuern/i],
  ['kettlebell', 'Kettlebell', /kettle|pesa rusa/i], ['esterilla', 'Esterilla', /esterilla|colchoneta|\bmat\b/i], ['fitball', 'Fitball', /fitball|pelota|bal[oó]n/i],
  // Lo que más hay en casa además (21 dic): la misma lista en «Mi material» y en «Hazme una sesión».
  ['barra', 'Barra de dominadas', /barra de dominad|barra fija/i], ['banco', 'Banco', /banco/i], ['step', 'Step o escalón', /step|escal[oó]n|caj[oó]n/i],
  ['rodillo', 'Rodillo (foam)', /rodillo|roller|foam/i], ['bici', 'Bici estática', /bici/i], ['trx', 'TRX o suspensión', /trx|suspensi/i],
  ['lastre', 'Disco o lastre', /disco|lastre|chaleco/i],
]
/** Lo que hay en cualquier casa: no hace falta marcarlo. */
// El stick vale con un palo de escoba y el deslizador con un trapo o un calcetín.
const DE_CASA = /pared|silla|toalla|suelo|escal[oó]n|sof[aá]|cama|mesa|peso corporal|sin material|stick|pica|palo|bast[oó]n|deslizador/i

const PRINCIPAL: Record<Intensidad, string[]> = { suave: ['fres', 'res', 'ctrl'], media: ['hiper', 'fres', 'fuerza'], intensa: ['fmax', 'fuerza', 'hiper', 'expl'] }
const CALENTAR = ['mov', 'ctrl', 'equi', 'resp']
const DOSIS: Record<Intensidad, { s: number, r: number, t: number }> = { suave: { s: 2, r: 15, t: 30 }, media: { s: 3, r: 12, t: 40 }, intensa: { s: 4, r: 8, t: 45 } }

export interface Datos { etiquetas: any[], ejercicios: any[], pref?: any, molestias?: any[] }

/** El catálogo listo (se prepara una vez). */
export function prepararCatalogo(d: Datos) {
  const ets = d.etiquetas || []
  const idx = indices(ets)
  const nombreTag = Object.fromEntries(ets.map((e: any) => [e.id, e.nombre]))
  const raices = new Set(ets.filter((e: any) => !e.padre_id).map((e: any) => e.id))
  const tags = ets.filter((e: any) => (categoriaDe(ets, e) === 'patron' || categoriaDe(ets, e) === 'plano_eje') && !raices.has(e.id))
  const cat = catalogo(d.ejercicios || [], idx, nombreTag, new Set(tags.map((t: any) => t.id)), [], ets)
  const raw: Record<string, any> = Object.fromEntries((d.ejercicios || []).map((e: any) => [e.id, e]))
  // Materiales de cada ejercicio (nombre de la etiqueta y de sus madres).
  const porId: Record<string, any> = Object.fromEntries(ets.map((e: any) => [e.id, e]))
  const camino = (id: string) => { const r: string[] = []; let e = porId[id]; const v = new Set<string>(); while (e && !v.has(e.id)) { v.add(e.id); r.push(e.nombre); e = porId[e.padre_id] } return r.join(' ') }
  const material: Record<string, string[]> = {}
  cat.forEach(c => { material[c.id] = (c.etiquetas || []).filter(id => porId[id] && categoriaDe(ets, porId[id]) === 'material').map(camino) })
  // Lo que no debe hacer (ficha) y lo que toca sus molestias: fuera.
  const no: string[] = d.pref?.activo && Array.isArray(d.pref?.no) ? d.pref.no : []
  const mols = (d.molestias || []).filter((m: any) => m?.zona)
  const fuera = new Set<string>()
  /* EJERCICIOS CLÍNICOS FUERA (Manu, 19 dic: salía «movilidad de ciático»): los marcados
     como específicos y los de familias de una patología (nervio ciático, embarazo) no salen
     solos en la app; son para quien tiene esa patología y se los pone su entrenador. */
  const CLINICAS = /nervio ci[aá]tico|embarazo/i
  const famNom = (id: string) => String(porId[id]?.nombre || '')
  cat.forEach(c => {
    const e = raw[c.id]
    if (e?.por_defecto?.especifico === '1' || (c.fams || []).some(f => CLINICAS.test(famNom(f)))) { fuera.add(c.id); return }
    if (no.some(k => encajaEn(e, k, c.int, ets))) { fuera.add(c.id); return }
    if (mols.length) {
      const a = anatomiaDe(e)
      const ids = [...(c.etiquetas || []), ...a.mus.map((x: any) => x.u), ...a.acc.flatMap((x: any) => [x.a, x.m])].filter(Boolean)
      if (avisosDeEjercicio(mols, ets, ids).length) fuera.add(c.id)
    }
  })
  // Cada ejercicio con sus etiquetas, sus músculos y todas las madres: para «qué quieres trabajar».
  const anc: Record<string, Set<string>> = {}
  cat.forEach(c => {
    const st = new Set<string>()
    const ids = [...(c.etiquetas || []), ...anatomiaDe(raw[c.id]).mus.map((x: any) => x.u)].filter(Boolean)
    for (const id of ids) { let e = porId[id]; let v = 0; while (e && v++ < 8 && !st.has(e.id)) { st.add(e.id); e = porId[e.padre_id] } }
    anc[c.id] = st
  })
  const gusta: Gusta | null = d.pref?.activo ? d.pref?.gusta || null : null
  return { cat, raw, material, fuera, gusta, anc }
}
export type Preparado = ReturnType<typeof prepararCatalogo>

function vale(p: Preparado, c: EjCat, ped: Pedido) {
  if (p.fuera.has(c.id)) return false
  const mats = p.material[c.id] || []
  if (ped.donde === 'casa') {
    const quiere = MATERIAL_CASA.filter(m => ped.material.includes(m[0]) && m[0] !== 'nada').map(q => q[2])
    // Y los de la lista completa (22 dic): el nombre de la etiqueta de material elegido.
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    ped.material.filter(x => x.startsWith('n:')).forEach(n => quiere.push(new RegExp(`(^| )${esc(n.slice(2))}( |$)`, 'i')))
    // Cada material del ejercicio tiene que estar en casa (marcado o de los de siempre).
    if (!mats.every(m => DE_CASA.test(m) || quiere.some(q => q.test(m)))) return false
  }
  return true
}
const esf = (c: EjCat) => c.nivel?.esf || 1
const porTiempo = (c: EjCat) => c.porTiempo

/** Un número pseudoaleatorio estable por semilla y texto (para «Otra distinta»). */
/* Azar repetible por semilla. Antes, cambiar la semilla movía todos los ejercicios lo mismo
   (solo «giraba» el orden), así que 🔄 cambiaba la primera vez y luego casi nada. Ahora la
   semilla se mezcla en cada letra y cada semilla da un orden distinto de verdad. */
const azar = (s: number, id: string) => {
  let h = (s ^ 0x9e3779b9) >>> 0
  for (let i = 0; i < id.length; i++) { h = Math.imul(h ^ id.charCodeAt(i), 2654435761) >>> 0; h ^= h >>> 13 }
  h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0; h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

export function montarHazme(p: Preparado, ped: Pedido, semilla: number): EjHazme[] {
  const sel = [...(ped.musculos || []), ...(ped.movs || [])]
  const todo = !sel.length && (ped.zonas.includes('todo') || ped.zonas.length === 0)
  const zonas = todo ? [] : ped.zonas
  const tiene = (c: EjCat, id: string) => !!p.anc?.[c.id]?.has(id)
  const g = p.gusta
  const tope = ped.estrellas ? ped.estrellas : ped.intensidad === 'suave' ? 2 : ped.intensidad === 'media' ? 3 : 5
  const base = p.cat.filter(c => vale(p, c, ped) && vaConSuForma(ped.forma, c, esf(c)))
  const usados = new Set<string>(), familias = new Set<string>()
  const libre = (c: EjCat) => !usados.has(c.id) && !(c.fams || []).some(f => familias.has(f))
  const enZona = (c: EjCat) => sel.length ? sel.some(i => tiene(c, i)) : todo ? (!c.zonas.length || !c.zonas.every(z => ZONAS_PEQUENAS.includes(z))) : c.zonas.some(z => zonas.includes(z))
  const nota = (c: EjCat) => azar(semilla, c.id) * 40
    + (g ? ((g.zonas || []).filter(z => c.zonas.includes(z)).length + (g.caps || []).filter(i => c.int.includes(i)).length) * 30 : 0)
    + (ped.intensidad === 'intensa' ? esf(c) * 6 : ped.intensidad === 'suave' ? (6 - esf(c)) * 6 : 0)
    + (c.multi || 0) * 4
  const coger = (l: EjCat[], parte: EjHazme['parte']) => {
    const c = l.filter(libre).sort((a, b) => nota(b) - nota(a))[0]
    if (!c) return null
    usados.add(c.id); (c.fams || []).forEach(f => familias.add(f))
    return aEj(p, c, parte, ped)
  }
  const out: EjHazme[] = []
  // Cuántos caben: principal ~4 min por ejercicio, calentamiento y calma ~1,5 min.
  const nCal = Math.max(1, Math.round(ped.minutos * 0.15 / 1.5))
  const nPri = Math.max(2, Math.round(ped.minutos * 0.7 / (ped.intensidad === 'intensa' ? 4.5 : 4)))
  const nCalma = Math.max(1, Math.round(ped.minutos * 0.15 / 1.5))
  // PRINCIPAL: de su intensidad, a su nivel y de las zonas pedidas. Con «Todo el cuerpo»,
  // un patrón de cada (rodilla, empuje, cadera, tracción, tronco) antes de repetir.
  // Estímulo (22 dic): fuera los de un lado que no quiere y los que solo se hacen con ejecuciones quitadas.
  const sinE = ped.sinEst || []
  const FZA = ['conc', 'exc', 'iso', 'expl', 'plio']
  const CAPS5 = ['fmax', 'fuerza', 'hiper', 'fres', 'res', 'expl']
  const capOk = (c: EjCat) => !c.int.some(i => CAPS5.includes(i)) || c.int.some(i => CAPS5.includes(i) && !sinE.includes('c:' + i))
  const estOk = (c: EjCat) => capOk(c) && !sinE.includes(c.lado) && (!(c.eje || []).some(x => FZA.includes(x)) || (c.eje || []).some(x => FZA.includes(x) && !sinE.includes(x)))
  const cp = ped.capsPri?.length ? ped.capsPri : null
  const pri = cp ? base.filter(c => c.int.some(i => cp.includes(i)) && esf(c) <= Math.max(tope, 2) && enZona(c)) : base.filter(c => estOk(c) && (!c.int.length || c.int.some(i => PRINCIPAL[ped.intensidad].includes(i))) && !c.int.every(i => CALENTAR.includes(i) || i === 'est') && esf(c) <= tope && enZona(c))
  const priAmplio = pri.length >= nPri ? pri : cp ? base.filter(c => c.int.some(i => cp.includes(i)) && enZona(c)) : base.filter(c => estOk(c) && !c.int.every(i => CALENTAR.includes(i) || i === 'est') && enZona(c))
  // CARDIO: uno de cada tres de la principal (intercalado), si lo pide.
  const nCardio = ped.cardio ? Math.max(1, Math.round(nPri / 3)) : 0
  const cardio = ped.cardio ? base.filter(c => esCardio(c.nombre) && esf(c) <= Math.max(tope, 2)) : []
  const maquina = cardio.filter(c => MAQ_CARDIO.test(c.nombre)), corporal = cardio.filter(c => !MAQ_CARDIO.test(c.nombre))
  let nCar = 0
  for (let k = 0; k < nPri; k++) {
    let e: EjHazme | null = null
    // El primero de cardio, en máquina (5 min de cinta, bici…); los siguientes, alternando con los de peso corporal (escaladores, comba…).
    if (nCardio && k % 3 === 2) { const l = nCar++ % 2 === 0 ? (maquina.length ? maquina : corporal) : (corporal.length ? corporal : maquina); e = coger(l, 'principal') || coger(cardio, 'principal'); if (e) { out.push(e); continue } }
    if (todo) { const pat = ESQUELETO[k % ESQUELETO.length]; e = coger(priAmplio.filter(c => (c.pats || []).includes(pat)), 'principal') }
    else if (sel.length) { const i = sel[k % sel.length]; e = coger(priAmplio.filter(c => tiene(c, i)), 'principal') }
    else { const z = zonas[k % zonas.length]; e = coger(priAmplio.filter(c => c.zonas.includes(z)), 'principal') }
    if (!e) e = coger(priAmplio, 'principal')
    if (e) out.push(e)
  }
  // CALENTAMIENTO: movilidad y activación de lo que se va a trabajar.
  const trabajadas = new Set(out.flatMap(e => p.cat.find(c => c.id === e.id)?.zonas || []))
  const cal = base.filter(c => c.int.some(i => CALENTAR.includes(i)) && esf(c) <= 3)
  const calZ = cal.filter(c => c.zonas.some(z => trabajadas.has(z)))
  // Si eligió músculos o movimientos (22 dic), primero los que preparan justo eso.
  const calS = sel.length ? cal.filter(c => sel.some(i => tiene(c, i))) : []
  const calentar: EjHazme[] = []
  for (let k = 0; k < nCal; k++) { const e = coger(calS, 'calentar') || coger(calZ.length ? calZ : cal, 'calentar') || coger(cal, 'calentar'); if (e) calentar.push(e) }
  // VUELTA A LA CALMA: estirar lo trabajado.
  const est = base.filter(c => c.int.includes('est'))
  const estZ = est.filter(c => c.zonas.some(z => trabajadas.has(z)))
  const estS = sel.length ? est.filter(c => sel.some(i => tiene(c, i))) : []
  const calma: EjHazme[] = []
  for (let k = 0; k < nCalma; k++) { const e = coger(estS, 'calma') || coger(estZ.length ? estZ : est, 'calma') || coger(est, 'calma'); if (e) calma.push(e) }
  return [...calentar, ...out, ...calma]
}

function aEj(p: Preparado, c: EjCat, parte: EjHazme['parte'], ped: Pedido): EjHazme {
  // Si ha quitado objetivos en Estímulo, la dosis del primero que le quede (fuerza máxima, hipertrofia…).
  const sinE = ped.sinEst || []
  const cap = sinE.some(x => x.startsWith('c:')) ? ['fmax', 'fuerza', 'hiper', 'fres', 'res', 'expl'].find(k => !sinE.includes('c:' + k) && c.int.includes(k)) : undefined
  const dc = cap ? dosisCap(cap, false) : null
  const d = dc ? { s: dc.series, r: dc.reps || 12, t: dosisCap(cap, true).segundos || 40 } : DOSIS[ped.intensidad], t = porTiempo(c)
  const s = parte === 'principal' ? d.s : 2
  if (MAQ_CARDIO.test(c.nombre) && esCardio(c.nombre)) return { id: c.id, nombre: c.nombre, imagen: c.imagen_url || null, raw: p.raw[c.id], parte, series: 1, reps: null, segundos: 300, clave: parte + '-' + c.id }
  return {
    // Su estímulo (para verificar el esfuerzo): el elegido o el de la intensidad.
    cap: parte === 'principal' ? cap || (ped.intensidad === 'suave' ? 'fres' : ped.intensidad === 'intensa' ? 'fuerza' : 'hiper') : undefined,
    id: c.id, nombre: c.nombre, imagen: c.imagen_url || null, raw: p.raw[c.id], parte, series: parte === 'calma' ? 1 : s,
    reps: t ? null : parte === 'principal' ? d.r : 10, segundos: t ? (parte === 'principal' ? d.t : 30) : null,
    clave: parte + '-' + c.id,
    lado: c.lado || null,
    regimen: (() => { const k = ['conc', 'exc', 'iso', 'expl', 'plio'].find(x => (c.eje || []).includes(x) && !sinE.includes(x)); return k ? ({ conc: 'Concéntrico', exc: 'Excéntrico', iso: 'Isométrico', expl: 'Explosivo', plio: 'Pliométrico' } as Record<string, string>)[k] : null })(),
  }
}

/** ↻ Cambiar uno: otro de la misma parte, de su zona o patrón, que no esté ya. */
export function cambiarUno(p: Preparado, ped: Pedido, lista: EjHazme[], i: number, semilla: number): EjHazme | null {
  const ya = lista[i], c0 = p.cat.find(c => c.id === ya.id)
  const usados = new Set(lista.map(x => x.id)), fams = new Set(lista.filter((_, k) => k !== i).flatMap(x => p.cat.find(c => c.id === x.id)?.fams || []))
  const mismaParte = (c: EjCat) => ya.parte === 'calma' ? c.int.includes('est') : ya.parte === 'calentar' ? c.int.some(i => CALENTAR.includes(i)) : !c.int.every(i => CALENTAR.includes(i) || i === 'est')
  const parecido = (c: EjCat) => !c0 ? true : ((c0.pats || []).some(x => (c.pats || []).includes(x)) || c0.zonas.some(z => c.zonas.includes(z)))
  const l = p.cat.filter(c => vale(p, c, ped) && !usados.has(c.id) && !(c.fams || []).some(f => fams.has(f)) && mismaParte(c))
  const mejor = (xs: EjCat[]) => xs.sort((a, b) => azar(semilla, b.id) - azar(semilla, a.id))[0]
  const c = mejor(l.filter(parecido)) || mejor(l)
  return c ? aEj(p, c, ya.parte, ped) : null
}
