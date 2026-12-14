import type { AnimEjercicio } from './tipos'
import { MOVIMIENTOS, paramsPorDefecto } from './movimientos'
import { desdeEtiquetas } from './generador'
import { categoriaDe } from '@/lib/etiquetas'

/** Para el generador: de un id de etiqueta, su nombre y su categoría (la de su raíz). */
export type ResolverEtiqueta = (id: string) => { nombre: string, cat: string } | null
export function resolverEtiquetas(etiquetas: any[]): ResolverEtiqueta {
  const m = new Map<string, { nombre: string, cat: string }>()
  ;(etiquetas || []).forEach((e: any) => m.set(String(e.id), { nombre: e.nombre, cat: categoriaDe(etiquetas, e) }))
  return id => m.get(String(id)) || null
}

/**
 * QUÉ ANIMACIÓN LE TOCA A UN EJERCICIO.
 *
 * Si el ejercicio tiene `animacion` guardada (alguien la eligió en la ficha), manda
 * esa. Si no, se deduce del nombre — incluida la variante ("Zancada con deslizador ·
 * Lateral" no es la misma que "· Atrás").
 *
 * Regla de oro: sólo se asigna cuando el movimiento la representa BIEN. Si el
 * nombre no encaja con ningún movimiento hecho, se devuelve null y en la ficha
 * sigue saliendo la foto. Mejor sin animación que con una que no es.
 */

const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

type Regla = [RegExp, (n: string, v: string) => AnimEjercicio | null]

const tiene = (s: string, re: RegExp) => re.test(s)

/** Gimnasio sin una animación fiel todavía (poleas que tapan, barras olímpicas, gestos que no
 *  están): ni por el nombre ni por el borrador de sus etiquetas. */
const SIN_ANIMACION = /^elevacion frontal con barra|^curl de biceps en polea (alta|por detras)|^press frances en polea|^sentadilla sumo con barra|^lenador|^cargada (de potencia|colgante) con barra|^envion|^push press|^encogimiento de hombros (con mancuernas|en multipower|en polea)|^curl de muneca en polea/

const REGLAS: Regla[] = [
  // ── EJERCICIOS DE GIMNASIO (sql/gimnasio-ejercicios.sql) ──
  // Las MÁQUINAS aún no se dibujan: sin animación (mejor la foto que una que no es).
  // Máquinas dibujadas (motor.ts · hazMaquina) y el multipower (movimiento «guiada»).
  [/^(press de banca|press de pecho inclinado|press de pecho declinado) en maquina/, () => ({ mov: 'maquina', p: { tipo: 'press_pecho' } })],
  [/^aperturas en maquina/, () => ({ mov: 'maquina', p: { tipo: 'contractor' } })],
  [/^pajaros en maquina/, () => ({ mov: 'maquina', p: { tipo: 'pajaros' } })],
  [/^remo (alto )?en maquina/, () => ({ mov: 'maquina', p: { tipo: 'remo' } })],
  [/^press de hombro en maquina/, () => ({ mov: 'maquina', p: { tipo: 'press_hombro' } })],
  [/^extension de cuadriceps en maquina/, () => ({ mov: 'maquina', p: { tipo: 'extension' } })],
  [/^curl femoral sentado en maquina/, () => ({ mov: 'maquina', p: { tipo: 'curl_sentado' } })],
  [/^curl femoral tumbado en maquina/, () => ({ mov: 'maquina', p: { tipo: 'curl_tumbado' } })],
  [/^prensa de piernas inclinada/, () => ({ mov: 'maquina', p: { tipo: 'prensa' } })],
  [/^sentadilla hack en maquina/, () => ({ mov: 'maquina', p: { tipo: 'hack' } })],
  [/^abduccion de cadera en maquina/, () => ({ mov: 'maquina', p: { tipo: 'abductora' } })],
  [/^aduccion de cadera en maquina/, () => ({ mov: 'maquina', p: { tipo: 'aductora' } })],
  [/^elevacion de talones de pie en maquina/, () => ({ mov: 'maquina', p: { tipo: 'talones_pie' } })],
  [/^elevacion de talones sentado en maquina/, () => ({ mov: 'maquina', p: { tipo: 'talones_sentado' } })],
  [/^curl de biceps en maquina/, () => ({ mov: 'maquina', p: { tipo: 'curl_biceps' } })],
  [/^extension de triceps en maquina/, () => ({ mov: 'maquina', p: { tipo: 'triceps' } })],
  [/^elevacion lateral en maquina/, () => ({ mov: 'maquina', p: { tipo: 'lateral' } })],
  [/^fondos de triceps en maquina/, () => ({ mov: 'maquina', p: { tipo: 'fondos' } })],
  [/^crunch abdominal en maquina/, () => ({ mov: 'maquina', p: { tipo: 'crunch' } })],
  [/^rotacion de tronco en maquina/, () => ({ mov: 'maquina', p: { tipo: 'rotacion' } })],
  [/^prensa de piernas horizontal/, () => ({ mov: 'maquina', p: { tipo: 'prensa_h' } })],
  [/^elevacion de talones en prensa/, () => ({ mov: 'maquina', p: { tipo: 'talones_prensa' } })],
  [/^patada de gluteo en maquina/, () => ({ mov: 'abduccion_pie', p: { tipo: 'extension', banda: 'no' } })],
  [/^face pull en maquina/, () => ({ mov: 'face_pull', p: {} })],
  [/^extension lumbar en maquina/, () => ({ mov: 'maquina', p: { tipo: 'lumbar' } })],
  [/^pullover en maquina/, () => ({ mov: 'maquina', p: { tipo: 'pullover' } })],
  [/^prensa de piernas vertical/, () => ({ mov: 'maquina', p: { tipo: 'prensa_v' } })],
  [/^sentadilla en maquina pendulo/, () => ({ mov: 'maquina', p: { tipo: 'hack' } })],
  [/^hip thrust en maquina/, () => ({ mov: 'puente', p: { tipo: 'hip_thrust', carga: 'ninguna' } })],
  [/^fondos asistidos en maquina/, () => ({ mov: 'gimnasio', p: { tipo: 'fondos_asistidos' } })],
  [/^dominada asistida en maquina/, () => ({ mov: 'gimnasio', p: { tipo: 'dominada_asistida' } })],
  [/^curl femoral de pie en maquina/, () => ({ mov: 'gimnasio', p: { tipo: 'curl_pie' } })],
  [/^press de banca en multipower/, () => ({ mov: 'guiada', p: { base: 'press_banca', carga: 'barra' } })],
  [/^press inclinado en multipower/, () => ({ mov: 'guiada', p: { base: 'press_banca', carga: 'barra', banco: 'inclinado' } })],
  [/^press militar en multipower/, () => ({ mov: 'guiada', p: { base: 'press_hombros', carga: 'barra', posicion: 'sentado' } })],
  [/^sentadilla en multipower/, () => ({ mov: 'guiada', p: { base: 'sentadilla', carga: 'barra_trasera' } })],
  [/^zancada bulgara en multipower/, () => ({ mov: 'guiada', p: { base: 'zancada', tipo: 'bulgara', carga: 'barra_trasera' } })],
  [/^zancada en multipower/, () => ({ mov: 'guiada', p: { base: 'zancada', tipo: 'estatica', carga: 'barra_trasera' } })],
  [/^hip thrust en multipower/, () => ({ mov: 'guiada', p: { base: 'puente', tipo: 'hip_thrust', carga: 'barra' } })],
  [/^peso muerto rumano en multipower/, () => ({ mov: 'guiada', p: { base: 'peso_muerto', tipo: 'rumano', carga: 'barra' } })],
  [/^buenos dias en multipower/, () => ({ mov: 'guiada', p: { base: 'peso_muerto', tipo: 'buenos_dias', carga: 'barra' } })],
  [/^remo en multipower/, () => ({ mov: 'guiada', p: { base: 'remo', tipo: 'barra' } })],
  [/maquina|contractor|silla romana/, () => null],
  [SIN_ANIMACION, () => null],
  // Cardio, banco romano, Scott y elevación de piernas (movimiento «gimnasio»).
  [/^caminar en cinta/, () => ({ mov: 'gimnasio', p: { tipo: 'cinta' } })],
  [/^correr en cinta/, () => ({ mov: 'gimnasio', p: { tipo: 'correr' } })],
  [/^bicicleta estatica/, () => ({ mov: 'gimnasio', p: { tipo: 'bici' } })],
  [/^bicicleta de aire/, () => ({ mov: 'gimnasio', p: { tipo: 'bici_aire' } })],
  [/^eliptica/, () => ({ mov: 'gimnasio', p: { tipo: 'eliptica' } })],
  [/^remo ergometro/, () => ({ mov: 'gimnasio', p: { tipo: 'remo_ergo' } })],
  [/^escaladora/, () => ({ mov: 'gimnasio', p: { tipo: 'escaladora' } })],
  [/^hiperextension lumbar en banco a 45/, () => ({ mov: 'gimnasio', p: { tipo: 'hiper45' } })],
  [/^hiperextension lumbar en banco a 90/, () => ({ mov: 'gimnasio', p: { tipo: 'hiper90' } })],
  [/^hiperextension inversa/, () => ({ mov: 'gimnasio', p: { tipo: 'hiper_inversa' } })],
  [/^elevacion de piernas tumbado en banco/, () => ({ mov: 'gimnasio', p: { tipo: 'piernas_banco' } })],
  [/^elevacion de piernas en banco declinado/, () => ({ mov: 'gimnasio', p: { tipo: 'piernas_declinado' } })],
  [/^curl de biceps en banco scott con barra/, () => ({ mov: 'gimnasio', p: { tipo: 'scott_barra' } })],
  [/^curl de biceps en banco scott con mancuerna/, () => ({ mov: 'gimnasio', p: { tipo: 'scott_mancuerna' } })],
  [/^fondos en paralelas/, () => ({ mov: 'gimnasio', p: { tipo: 'fondos' } })],
  [/^peso muerto parcial desde rack/, () => ({ mov: 'gimnasio', p: { tipo: 'rack_pull' } })],
  [/^remo al menton/, n => ({ mov: 'generico', p: { gesto: 'remo_menton', pos: 'de_pie', mat: /polea/.test(n) ? 'polea' : /mancuerna/.test(n) ? 'mancuerna' : 'barra', lado: 'bi' } })],
  [/^press de banca declinado|^press declinado con mancuernas/, n => ({ mov: 'press_banca', p: { carga: /mancuerna/.test(n) ? 'mancuernas' : 'barra', banco: 'declinado' } })],
  [/^press de banca inclinado con barra/, () => ({ mov: 'press_banca', p: { carga: 'barra', banco: 'inclinado' } })],
  [/^press inclinado con mancuernas/, () => ({ mov: 'press_banca', p: { carga: 'mancuernas', banco: 'inclinado' } })],
  [/^cruces de pectoral en polea (alta|media)|^cruces de pectoral inclinado en polea baja/, () => ({ mov: 'generico', p: { gesto: 'hombro_aduc_h', pos: 'de_pie', mat: 'polea', lado: 'bi' } })],
  [/^press de pecho en polea de pie/, () => ({ mov: 'generico', p: { gesto: 'press_pecho', pos: 'de_pie', mat: 'polea', lado: 'bi' } })],
  [/^press svend/, () => ({ mov: 'generico', p: { gesto: 'press_pecho', pos: 'de_pie', mat: 'disco', lado: 'bi' } })],
  [/^jalon con brazos rectos en polea/, () => ({ mov: 'generico', p: { gesto: 'hombro_ext', pos: 'de_pie', mat: 'polea', lado: 'bi' } })],
  [/^remo en barra t|^remo pendlay/, () => ({ mov: 'remo', p: { tipo: 'barra' } })],
  [/^remo con kettlebell/, () => ({ mov: 'remo', p: { tipo: 'mancuernas' } })],
  [/^remo alto en polea/, () => ({ mov: 'face_pull', p: {} })],
  [/^pajaros en banco inclinado con mancuernas/, () => ({ mov: 'pajaro', p: { carga: 'mancuernas' } })],
  [/^peso muerto con barra hexagonal/, () => ({ mov: 'peso_muerto', p: { tipo: 'convencional', carga: 'barra' } })],
  [/^peso muerto piernas rigidas/, () => ({ mov: 'peso_muerto', p: { tipo: 'rumano', carga: 'barra' } })],
  [/^peso muerto con kettlebell/, () => ({ mov: 'peso_muerto', p: { tipo: 'convencional', carga: 'kettlebell' } })],
  [/^press arnold/, () => ({ mov: 'press_hombros', p: { carga: 'mancuernas', posicion: 'sentado' } })],
  [/^elevacion lateral en polea/, () => ({ mov: 'generico', p: { gesto: 'hombro_abd', pos: 'de_pie', mat: 'polea', lado: 'uni' } })],
  [/^elevacion frontal con disco/, () => ({ mov: 'elevacion_brazos', p: { tipo: 'frontal', carga: 'disco' } })],
  [/^elevacion frontal en polea/, () => ({ mov: 'elevacion_brazos', p: { tipo: 'frontal', carga: 'banda' } })],
  [/^elevacion frontal con barra/, () => ({ mov: 'generico', p: { gesto: 'hombro_flex', pos: 'de_pie', mat: 'barra', lado: 'bi' } })],
  [/^rotacion externa en polea/, () => ({ mov: 'rotacion_hombro', p: { tipo: 'externa', posicion: 'pegado' } })],
  [/^rotacion interna en polea/, () => ({ mov: 'rotacion_hombro', p: { tipo: 'interna', posicion: 'pegado' } })],
  [/^curl de biceps concentrado/, () => ({ mov: 'generico', p: { gesto: 'codo_flex', pos: 'sentado', mat: 'mancuerna', lado: 'uni' } })],
  [/^curl de biceps en polea por detras/, () => ({ mov: 'curl', p: { carga: 'polea' } })],
  [/^curl de biceps con kettlebell/, () => ({ mov: 'generico', p: { gesto: 'codo_flex', pos: 'de_pie', mat: 'kettlebell', lado: 'bi' } })],
  [/^extension de triceps sobre la cabeza en polea/, () => ({ mov: 'triceps', p: { tipo: 'cabeza' } })],
  [/^patada de triceps en polea/, () => ({ mov: 'patada_triceps', p: { brazos: 'una', carga: 'goma' } })],
  [/^curl femoral tumbado con mancuerna/, () => ({ mov: 'generico', p: { gesto: 'rodilla_flex', pos: 'prono', mat: 'mancuerna', lado: 'bi' } })],
  [/^aduccion de cadera en polea/, () => ({ mov: 'generico', p: { gesto: 'cadera_aduc', pos: 'de_pie', mat: 'polea', lado: 'uni' } })],
  [/^elevacion de puntas con disco/, () => ({ mov: 'generico', p: { gesto: 'tobillo_dorsi', pos: 'sentado', mat: 'disco', lado: 'bi' } })],
  [/^abdominal crunch declinado/, () => ({ mov: 'crunch', p: { manos: 'pecho' } })],
  [/^lenador en polea/, n => ({ mov: 'rotacion_torso', p: { posicion: 'de_pie', material: 'goma' } })],
  [/^rotacion de tronco con landmine/, () => ({ mov: 'patron', p: { tipo: 'landmine_giro' } })],
  [/^rollout con barra/, () => ({ mov: 'core', p: { tipo: 'rueda_rodillas' } })],
  [/^curl de muneca con barra/, () => ({ mov: 'generico', p: { gesto: 'muneca_flex', pos: 'sentado', mat: 'barra', lado: 'bi' } })],
  [/^curl de muneca inverso con barra/, () => ({ mov: 'generico', p: { gesto: 'muneca_ext', pos: 'sentado', mat: 'barra', lado: 'bi' } })],
  // ── Ejercicios sin foto de la biblioteca: funcionales, estiramientos, cervical ──
  // Van primero porque algunos nombres empiezan igual que reglas de más abajo.
  [/^sedestacion al borde de la camilla/, (_, v) => ({ mov: 'sedestacion_camilla', p: { manos: !v || tiene(v, /apoyo de manos/) ? 'apoyo' : 'sin' } })],
  [/^alcance funcional sentado/, (_, v) => ({ mov: 'alcance_sentado', p: { hacia: tiene(v, /cruzando/) ? 'cruzando' : tiene(v, /lado/) ? 'lado' : tiene(v, /suelo/) ? 'suelo' : 'delante' } })],
  // Con las manos apoyadas o en una báscula no se ve bien: solo la de sin apoyo.
  [/^traslado de peso en bipedestacion/, (_, v) => !v || tiene(v, /sin apoyo/) ? ({ mov: 'traslado_peso', p: {} }) : null],
  [/^paso lateral con apoyo/, (_, v) => tiene(v, /sin apoyo/) ? ({ mov: 'paso_lateral', p: {} }) : null],
  [/^subir y bajar un escalon/, () => ({ mov: 'subida_cajon', p: {} })],
  [/^flexion de hombro rodando pelota en pared/, () => ({ mov: 'balon_pared', p: { tipo: 'flexion', objeto: 'balon' } })],
  [/^rueda por la pared/, () => ({ mov: 'balon_pared', p: { tipo: 'flexion', objeto: 'rueda' } })],
  [/^rotacion toracica con stick/, () => ({ mov: 'rotacion_torso', p: { posicion: 'de_pie', material: 'pica' } })],
  [/^extension de cuadriceps sentado$/, () => ({ mov: 'rodilla_sentado', p: { tipo: 'extension' } })],
  [/^flexion de rodilla en deslizador/, () => ({ mov: 'sentado_suelo', p: { tipo: 'deslizador' } })],
  [/^flexion de rodillas con goma/, (_, v) => tiene(v, /tumbad/) ? ({ mov: 'supino_goma', p: {} }) : null],
  [/^sentarse en talones/, () => ({ mov: 'arrodillado', p: {} })],
  [/^estiramiento (de )?gemelo$/, () => ({ mov: 'estiramiento_gemelo', p: {} })],
  [/^estiramiento de hombros?$/, () => ({ mov: 'estiramiento_hombro', p: {} })],
  // «Estiramiento abductor - bipedestación» ya no va por nombre: lo hace el generador (piernas
  // cruzadas y bajar hacia la punta de los pies; ver patron · abductor_pie).
  [/^flexion lateral de cervical/, (_, v) => v ? null : ({ mov: 'cervical', p: { tipo: 'lateral' } })],
  [/^flexo.extension cervical/, () => ({ mov: 'cervical', p: { tipo: 'flexoext' } })],
  // «oblicuos» es la variante de la familia de los crunch; «Con abducción de pierna», de la
  // de equilibrio unipodal (los nombres sueltos vienen de cuando eran variantes).
  [/^oblicuos$/, () => ({ mov: 'crunch', p: { giro: 'si' } })],
  [/^con abduc?cion de pierna/, () => ({ mov: 'una_pierna', p: { tipo: 'abduccion' } })],
  // ── Sentadillas ──
  [/^sentadilla goblet/, (_, v) => ({ mov: 'sentadilla', p: { carga: tiene(v, /disco/) ? 'goblet_disco' : tiene(v, /mancuerna/) ? 'goblet_mancuerna' : 'goblet_kettlebell' } })],
  [/^sentadilla trasera/, (_, v) => ({ mov: 'sentadilla', p: { carga: 'barra_trasera', tipo: tiene(v, /cajon/) ? 'banco' : 'libre', pausa: tiene(v, /pausa/) ? 'si' : 'no', cuna: tiene(v, /cuna/) ? 'si' : 'no' } })],
  [/^sentadilla frontal/, () => ({ mov: 'sentadilla', p: { carga: 'barra_frontal' } })],
  [/^sentadilla al banco/, (_, v) => ({ mov: 'sentadilla', p: { tipo: 'banco', piernas: tiene(v, /una pierna/) ? 'una' : 'dos', carga: tiene(v, /mancuerna/) ? 'goblet_mancuerna' : 'ninguna' } })],
  [/^sentadilla isometrica en pared/, (_, v) => ({ mov: 'sentadilla', p: { tipo: 'pared_iso', piernas: tiene(v, /unipodal/) ? 'una' : 'dos', pelota: tiene(v, /pelota/) ? 'si' : 'no' } })],
  [/^sentadilla profunda sostenida/, (_, v) => ({ mov: 'sentadilla', p: { tipo: 'profunda', cuna: tiene(v, /cuna/) ? 'si' : 'no' } })],
  [/^sentadilla cara a la pared/, () => ({ mov: 'sentadilla', p: { tipo: 'pared_cara' } })],
  [/^sentarse y levantarse de la silla/, (_, v) => ({ mov: 'sentadilla', p: { tipo: 'silla', piernas: tiene(v, /una pierna/) ? 'una' : 'dos', manos: tiene(v, /apoyo de manos/) ? 'apoyo' : tiene(v, /sin manos/) ? 'cruzadas' : 'libres' } })],
  [/^levantarse y sentarse con apoyo/, (_, v) => tiene(v, /hacia un lado/) ? null : ({ mov: 'sentadilla', p: { tipo: 'silla', manos: tiene(v, /cruzados/) ? 'cruzadas' : 'apoyo' } })],
  [/^sentadilla split/, (_, v) => ({ mov: 'zancada', p: { tipo: 'estatica', carga: tiene(v, /mancuerna/) ? 'mancuernas' : 'ninguna', elevado: tiene(v, /elevado/) ? 'si' : 'no' } })],
  // ── Zancadas ──
  [/^zancada bulgara/, (_, v) => ({ mov: 'zancada', p: { tipo: 'bulgara', carga: tiene(v, /barra/) ? 'barra_trasera' : tiene(v, /mancuerna/) ? 'mancuernas' : 'ninguna' } })],
  [/^zancada con deslizador/, (_, v) => ({ mov: 'zancada', p: { tipo: tiene(v, /lateral/) ? 'deslizador_lateral' : 'deslizador_atras' } })],
  [/^zancada lateral/, (_, v) => ({ mov: 'zancada', p: { tipo: tiene(v, /deslizador/) ? 'deslizador_lateral' : 'lateral', carga: tiene(v, /mancuerna/) ? 'goblet_mancuerna' : 'ninguna' } })],
  [/^zancada con rotacion/, (_, v) => tiene(v, /mano en el suelo|stick/) ? null : ({ mov: 'zancada', p: { tipo: 'estatica', tronco: 'rotacion' } })],
  [/^zancadas atras con barra/, () => ({ mov: 'zancada', p: { tipo: 'atras', carga: 'barra_trasera' } })],
  [/^zancadas alternas con salto/, () => null],
  [/^zancadas? hac[ií]a delante|^zancadas?$/, (_, v) => ({ mov: 'zancada', p: { tipo: tiene(v, /atras/) ? 'atras' : tiene(v, /en el sitio/) ? 'estatica' : 'adelante' } })],
  // ── Bisagra ──
  [/^peso muerto rumano/, (_, v) => ({ mov: 'peso_muerto', p: { tipo: tiene(v, /una pierna/) ? 'una_pierna' : 'rumano', carga: tiene(v, /mancuerna/) ? 'mancuernas' : 'barra', deficit: tiene(v, /deficit/) ? 'si' : 'no' } })],
  [/^peso muerto convencional/, (_, v) => ({ mov: 'peso_muerto', p: { tipo: tiene(v, /sumo/) ? 'sumo' : 'convencional', carga: 'barra' } })],
  [/^peso muerto a una pierna/, (_, v) => tiene(v, /stick/) ? null : ({ mov: 'peso_muerto', p: { tipo: 'una_pierna', carga: tiene(v, /contralateral/) ? 'mancuerna_contralateral' : 'mancuernas' } })],
  [/^buenos dias/, (_, v) => tiene(v, /sentado|banda/) ? null : ({ mov: 'peso_muerto', p: { tipo: 'buenos_dias', carga: tiene(v, /barra/) ? 'barra' : 'ninguna' } })],
  // ── Press de hombros ──
  [/^press militar de pie/, (_, v) => ({ mov: 'press_hombros', p: { posicion: tiene(v, /sentado/) ? 'sentado' : 'de_pie', carga: tiene(v, /mancuerna|sentado|una mano/) ? 'mancuernas' : 'barra', brazos: tiene(v, /una mano/) ? 'una' : 'dos' } })],
  // ── Puente ──
  [/^puente con banda en rodillas/, (_, v) => ({ mov: 'puente', p: { banda: tiene(v, /aperturas/) ? 'aperturas' : 'si', piernas: tiene(v, /una pierna/) ? 'una' : 'dos', ritmo: tiene(v, /estatico/) ? 'estatico' : 'dinamico' } })],
  [/^puente de gluteo sobre talones/, (_, v) => ({ mov: 'puente', p: { tipo: 'talones', piernas: tiene(v, /unilateral/) ? 'una' : 'dos' } })],
  [/^puente de gluteo/, (_, v) => ({ mov: 'puente', p: { tipo: tiene(v, /pies elevados/) ? 'pies_elevados' : 'suelo', piernas: tiene(v, /una pierna/) ? 'una' : 'dos', banda: tiene(v, /banda/) ? 'si' : 'no' } })],
  [/^hip thrust/, (_, v) => ({ mov: 'puente', p: { tipo: 'hip_thrust', piernas: tiene(v, /una pierna/) ? 'una' : 'dos', carga: tiene(v, /barra/) ? 'barra' : tiene(v, /disco/) ? 'disco' : 'ninguna' } })],
  // ── Espalda (carpeta del Drive) ──
  [/^dominadas?/, (n, v) => ({ mov: 'dominada', p: { agarre: tiene(n + ' ' + v, /neutr/) ? 'neutro' : 'prono' } })],
  [/^cuerdas?( de combate)?/, (n, v) => ({ mov: 'cuerdas', p: { estilo: tiene(n + ' ' + v, /alterna/) ? 'alternas' : 'dobles', postura: tiene(n + ' ' + v, /sentadilla/) ? 'sentadilla' : 'semi' } })],
  // ── Torso (carpeta del Drive) ──
  [/^rotacion de torso/, (n, v) => { const x = n + ' ' + v; return { mov: 'rotacion_torso', p: {
    posicion: tiene(x, /arrodillado/) ? 'arrodillado' : tiene(x, /sentado/) ? (tiene(x, /pica|stick/) ? 'fitball' : 'sentado') : 'de_pie',
    material: tiene(x, /goma/) ? 'goma' : tiene(x, /pica|stick/) ? 'pica' : tiene(x, /disco/) ? 'disco' : tiene(x, /kett?[eñ]l|kettle/) ? 'kettlebell' : 'nada',
    empuje: tiene(x, /empuje/) ? 'si' : 'no' } } }],
  [/^flexion lateral de torso/, (n, v) => { const x = n + ' ' + v; return { mov: 'flexion_lateral', p: {
    posicion: tiene(x, /arrodillado/) ? 'arrodillado' : tiene(x, /sentado/) ? 'sentado' : 'de_pie',
    material: tiene(x, /pica|stick/) ? 'pica' : tiene(x, /mancuerna/) ? 'mancuerna' : tiene(x, /kett?[eñ]l|kettle/) ? 'kettlebell' : 'nada' } } }],
  // ── Bird-dog ──
  [/^bird dog/, (_, v) => ({ mov: 'bird_dog', p: { tipo: tiene(v, /solo brazo/) ? 'brazo' : tiene(v, /solo pierna/) ? 'pierna' : 'completo' } })],
  // ── Remo ──
  [/^remo con barra/, () => ({ mov: 'remo', p: { tipo: 'barra' } })],
  [/^remo con mancuerna a una mano/, (_, v) => tiene(v, /banda/) ? null : ({ mov: 'remo', p: { tipo: 'una_mano' } })],
  [/^remo en polea/, (_, v) => tiene(v, /una mano/) ? null : ({ mov: 'remo', p: { tipo: 'polea' } })],
  // ── Curl de bíceps ──
  [/^curl con barra/, () => ({ mov: 'curl', p: { carga: 'barra' } })],
  [/^curl de biceps con mancuernas/, (_, v) => ({ mov: 'curl', p: { brazos: tiene(v, /alterno/) ? 'alterno' : 'dos', posicion: tiene(v, /sentado/) ? 'sentado' : 'de_pie' } })],
  [/^curl de biceps en polea/, () => ({ mov: 'curl', p: { carga: 'polea' } })],
  [/^(curl martillo|biceps martillo)/, (_, v) => tiene(v, /cruzado/) ? null : ({ mov: 'curl', p: { carga: tiene(v, /cuerda|polea/) ? 'polea' : 'mancuernas', brazos: tiene(v, /unilateral/) ? 'una' : 'dos' } })],
  // ── Talones ──
  [/^elevacion de talones de pie/, (_, v) => ({ mov: 'talones', p: { piernas: tiene(v, /una pierna/) ? 'una' : 'dos', carga: tiene(v, /peso/) ? 'mancuernas' : 'ninguna' } })],
  [/^elevacion de talon en escalon|^excentrico de aquiles/, (_, v) => tiene(v, /rodilla flexionada/) ? null : ({ mov: 'talones', p: { tipo: 'escalon', piernas: tiene(v, /una pierna/) ? 'una' : 'dos', carga: tiene(v, /peso/) ? 'mancuernas' : 'ninguna' } })],
  // ── Elevaciones de hombro ──
  [/^elevacion lateral/, (_, v) => ({ mov: 'elevacion_brazos', p: { tipo: 'lateral', carga: tiene(v, /banda|goma/) ? 'banda' : 'mancuernas', posicion: tiene(v, /sentado/) ? 'sentado' : 'de_pie' } })],
  [/^elevacion frontal/, (_, v) => ({ mov: 'elevacion_brazos', p: { tipo: 'frontal', brazos: tiene(v, /alterna/) ? 'alterno' : 'dos', carga: tiene(v, /disco/) ? 'disco' : tiene(v, /banda/) ? 'banda' : 'mancuernas' } })],
  // ── Tríceps ──
  [/^extension de triceps en polea/, () => ({ mov: 'triceps', p: { tipo: 'polea' } })],
  [/^extension de triceps sobre la cabeza/, (_, v) => ({ mov: 'triceps', p: { tipo: 'cabeza', brazos: tiene(v, /una mano/) ? 'una' : 'dos', posicion: tiene(v, /sentado/) ? 'sentado' : 'de_pie' } })],
  [/^press frances/, (n, v) => tiene(v, /de pie/) ? null : ({ mov: 'triceps', p: { tipo: 'frances', carga: tiene(n + ' ' + v, /barra/) ? 'barra' : 'mancuernas' } })],
  // ── Press de banca ──
  [/^press de banca con mancuernas/, (_, v) => ({ mov: 'press_banca', p: { carga: 'mancuernas', brazos: tiene(v, /alterno/) ? 'alterno' : 'dos' } })],
  [/^press de banca/, (_, v) => tiene(v, /inclinado/) ? null : ({ mov: 'press_banca', p: { carga: 'barra' } })],
  // ── Planchas ──
  [/^plancha frontal/, (_, v) => tiene(v, /pies elevados/) ? null : ({ mov: 'plancha', p: { tipo: tiene(v, /rodillas/) ? 'rodillas' : tiene(v, /toques/) ? 'manos' : 'antebrazos', toques: tiene(v, /toques/) ? 'si' : 'no' } })],
  [/^plancha lateral/, (_, v) => tiene(v, /pierna elevada/) ? null : ({ mov: 'plancha_lateral', p: { tipo: tiene(v, /elevacion/) ? 'elevacion' : 'estatica', rodillas: tiene(v, /rodillas/) ? 'si' : 'no' } })],
  [/^puente lateral con elevacion/, (_, v) => tiene(v, /banda/) ? null : ({ mov: 'plancha_lateral', p: { tipo: 'elevacion', rodillas: tiene(v, /rodillas/) ? 'si' : 'no' } })],
  // ── Crunch ──
  [/^abdominal crunch$/, (_, v) => tiene(v, /fitball/) ? null : ({ mov: 'crunch', p: {} })],
  // ── Subida al cajón ──
  [/^subida al cajon/, (_, v) => tiene(v, /lateral/) ? null : ({ mov: 'subida_cajon', p: { carga: tiene(v, /mancuerna/) ? 'mancuernas' : 'ninguna' } })],
  // ── Marcha lateral con banda ──
  [/^marcha lateral con mini band/, (_, v) => ({ mov: 'marcha_lateral', p: { banda: tiene(v, /tobillo/) ? 'tobillos' : 'rodillas' } })],
  // ── Face pull ──
  [/^face pull/, (_, v) => tiene(v, /rodillas/) ? null : ({ mov: 'face_pull', p: {} })],
  // ── Rotación de hombro ──
  [/^rotacion (externa|interna) con banda/, (n, v) => tiene(v, /tumbado/) ? null : ({ mov: 'rotacion_hombro', p: { tipo: tiene(n, /interna/) ? 'interna' : 'externa', posicion: tiene(v, /90 grados/) ? 'a90' : 'pegado' } })],
  [/^rotacion (externa|interna) de hombro/, (n) => ({ mov: 'rotacion_hombro', p: { tipo: tiene(n, /interna/) ? 'interna' : 'externa' } })],
  // ── Cadera de pie ──
  [/^abduccion de cadera de pie/, (_, v) => ({ mov: 'abduccion_pie', p: { banda: tiene(v, /tobillo/) ? 'tobillos' : tiene(v, /rodilla/) ? 'rodillas' : 'no' } })],
  [/^(patada de gluteo|extensiones de gluteo) en polea/, () => ({ mov: 'abduccion_pie', p: { tipo: 'extension' } })],
  // ── Flexiones ──
  [/^flexiones$/, (_, v) => tiene(v, /pies elevados|pared/) ? null : ({ mov: 'flexiones', p: { rodillas: tiene(v, /rodillas/) ? 'si' : 'no' } })],
  // ── Pájaro ──
  [/^pajaro/, (_, v) => tiene(v, /sentado|banco/) ? null : ({ mov: 'pajaro', p: { carga: tiene(v, /banda/) ? 'banda' : 'mancuernas' } })],
  // ── Swing ──
  [/^swing con kettlebell/, (_, v) => tiene(v, /una mano/) ? null : ({ mov: 'swing', p: {} })],
  // ── Gato-camello ──
  [/^gato.camello/, (_, v) => tiene(v, /sentado/) ? null : ({ mov: 'gato_camello', p: { tipo: tiene(v, /solo flexion/) ? 'flexion' : 'completo' } })],
  // ── Brazos asistidos ──
  [/^autoasistido de hombro con baston/, (_, v) => tiene(v, /sentado|tumbado|rotacion|sin baston/) ? null : ({ mov: 'brazos_asistida', p: { tipo: 'baston' } })],
  [/^(elevacion de brazos con stick|flexion de hombro con stick)/, () => ({ mov: 'brazos_asistida', p: { tipo: 'baston' } })],
  [/^(deslizamiento en pared|elevacion de brazos en pared)/, (_, v) => tiene(v, /tumbado|banda|rodillas/) ? null : ({ mov: 'brazos_asistida', p: { tipo: 'pared' } })],
  // ── Marcha ──
  [/^marcha$/, (_, v) => v ? null : ({ mov: 'marcha', p: {} })],
  [/^paseo del granjero/, (_, v) => v ? null : ({ mov: 'marcha', p: { carga: 'granjero' } })],
  // ── Una pierna ──
  [/^equilibrio unipodal en bosu/, (_, v) => tiene(v, /en el suelo/) ? ({ mov: 'una_pierna', p: {} }) : null],
  // Tumbado y sentado son los que antes se llamaban «Flexión de cadera supino con
  // miniband» y «… sentado con goma» (unidos aquí): mantienen su animación.
  [/^elevacion de rodilla con banda/, (_, v) => tiene(v, /tumbado/) ? ({ mov: 'flexion_cadera_supino', p: { banda: 'si' } })
    : tiene(v, /sentado/) ? ({ mov: 'cadera_sentado', p: { tipo: 'flexion' } }) : ({ mov: 'una_pierna', p: { tipo: 'rodilla' } })],
  // ── Saltos ──
  [/^saltos suaves en el sitio/, (_, v) => tiene(v, /talones/) ? null : ({ mov: 'saltos', p: { piernas: tiene(v, /una pierna/) ? 'una' : 'dos' } })],
  // ── Sacados de los vídeos de la clínica ──
  // «Escaladores» a secas alterna; «2 / dos piernas», juntas con deslizadores; «rodilla» (desde rodillas), sin animación.
  [/^escaladores/, n => tiene(n, /^escaladores rodilla$/) ? null : ({ mov: 'escaladores', p: {
    piernas: tiene(n, /cruzando/) ? 'cruzando' : tiene(n, /codo/) ? 'rodilla_codo' : tiene(n, /2 piernas|dos piernas|juntas/) ? 'juntas' : 'alternas',
    deslizadores: tiene(n, /2 piernas|dos piernas|deslizador/) ? 'si' : 'no' } })],
  [/^rotacion (interna|externa) de cadera sentad[oa]/, (n, v) => ({ mov: 'rotacion_cadera_sentado', p: { tipo: tiene(n, /externa/) ? 'externa' : 'interna', pelota: tiene(n + ' ' + v, /pelota/) ? 'si' : 'no' } })],
  [/^(flexion de cadera sobre cajon|estiramiento psoas en cajon)/, () => ({ mov: 'flexor_cajon', p: {} })],
  // ── Tanda 1 de vídeos (camilla, goma, aro, pelota) ──
  [/^sentadilla con camilla/, n => ({ mov: 'sentadilla_camilla', p: { altura: tiene(n, /alta/) ? 'alta' : tiene(n, /baja/) ? 'baja' : 'media' } })],
  [/^marcha lateral$/, () => ({ mov: 'paso_lateral', p: {} })],
  [/^extension de rodilla con (ketlle|kettle|kettlebell|pesa)/, () => ({ mov: 'rodilla_sentado', p: { tipo: 'extension', carga: 'kettlebell' } })],
  [/^extension de rodilla apretando pelota/, () => ({ mov: 'rodilla_sentado', p: { tipo: 'extension', carga: 'pelota' } })],
  [/^flexion de rodilla con goma en tobillos/, () => ({ mov: 'rodilla_sentado', p: { tipo: 'flexion_goma' } })],
  [/^abduccion de cadera con goma sentado/, () => ({ mov: 'cadera_sentado', p: { tipo: 'abduccion' } })],
  [/^apretar (el |la )?(aro|pelota) con (las )?rodillas/, n => ({ mov: 'cadera_sentado', p: { tipo: 'aduccion', objeto: tiene(n, /aro/) ? 'aro' : 'pelota' } })],
  [/^flexion de cadera sentado con goma/, () => ({ mov: 'cadera_sentado', p: { tipo: 'flexion' } })],
  // Unidos a otros al quitar repetidos: siguen con la animación que tenían.
  [/^aduccion de cadera en sedestacion con pelota/, () => ({ mov: 'cadera_sentado', p: { tipo: 'aduccion', objeto: 'pelota' } })],
  [/^apretando aro/, () => ({ mov: 'sentadilla', p: { tipo: 'pared_iso', pelota: 'aro' } })],
  [/^apretar (el )?aro con las manos/, () => ({ mov: 'aro_manos', p: {} })],
  // ── Tanda 2 de vídeos (fitball, taco, goma y deslizador en el suelo, pared) ──
  [/^flexo.extension de rodilla con pies sobre fitball/, () => ({ mov: 'fitball_supino', p: { tipo: 'flexo_rodilla' } })],
  [/^flexo.extension de rodilla con extension de cadera y pies sobre fitball/, () => ({ mov: 'fitball_supino', p: { tipo: 'curl' } })],
  [/^extension de cadera con pies sobre (el )?fitball/, () => ({ mov: 'fitball_supino', p: { tipo: 'puente' } })],
  [/^flexion de cadera con pies sobre fitball/, () => ({ mov: 'fitball_supino', p: { tipo: 'elevar_pierna' } })],
  [/^extension de cadera unilateral con talon sobre taco/, () => ({ mov: 'fitball_supino', p: { tipo: 'taco_iso' } })],
  [/^flexo.extension de rodilla con goma supino/, () => ({ mov: 'supino_goma', p: {} })],
  [/^flexo.extension de rodilla con goma$/, () => ({ mov: 'sentado_suelo', p: { tipo: 'goma' } })],
  [/^flexo.extension de rodilla con pie sobre deslizador/, () => ({ mov: 'sentado_suelo', p: { tipo: 'deslizador' } })],
  [/^hiperextension de rodilla con pie sobre taco/, () => ({ mov: 'sentado_suelo', p: { tipo: 'taco' } })],
  [/^extension de rodilla con fitball/, () => ({ mov: 'rodilla_fitball_pared', p: {} })],
  [/^flexion completa de rodillas/, () => ({ mov: 'arrodillado', p: {} })],
  [/^retraccion escapular con abduccion de hombro con balon/, () => ({ mov: 'balon_pared', p: { tipo: 'abduccion' } })],
  [/^retraccion escapular con rotacion externa de hombro con balon/, () => ({ mov: 'balon_pared', p: { tipo: 'rotacion_externa' } })],
  [/^flexion de hombro con proteccion escapular con balon/, () => ({ mov: 'balon_pared', p: { tipo: 'flexion', objeto: 'balon' } })],
  [/^flexion de hombro con rueda/, () => ({ mov: 'balon_pared', p: { tipo: 'flexion', objeto: 'rueda' } })],
  // ── Carpeta «Cadera» ──
  [/^flexion de cadera supino con miniband/, () => ({ mov: 'flexion_cadera_supino', p: { banda: 'si' } })],
  [/^flexion de cadera supino/, () => ({ mov: 'flexion_cadera_supino', p: {} })],
  [/^flexion de cadera \+ puente/, () => ({ mov: 'flexion_cadera_supino', p: { tipo: 'puente' } })],
  [/^flexion de cadera (en )?bipedestacion/, () => ({ mov: 'una_pierna', p: { tipo: 'rodilla' } })],
  [/^movilidad de psoas en posicion de caballero/, () => ({ mov: 'caballero_psoas', p: {} })],
  [/^rotacion (interna|externa|iexterna) de cadera supino/, n => ({ mov: 'rotacion_cadera_supino', p: { tipo: tiene(n, /interna/) ? 'interna' : 'externa', objeto: tiene(n, /goma y pelota/) ? 'ambos' : tiene(n, /goma/) ? 'goma' : 'pelota' } })],
  [/^rotacion externa de cadera con goma y pelota/, () => ({ mov: 'rotacion_cadera_supino', p: { tipo: 'externa', objeto: 'ambos' } })],
  [/^rotacion externa en cuadrupeda/, () => ({ mov: 'rotacion_cuadrupedia', p: {} })],
  // ── Carpeta «Pierna» ──
  [/^extension de rodilla sentado con roller/, () => ({ mov: 'roller_rodilla', p: {} })],
  [/^extension unilateral de cuadriceps en fitball/, n => ({ mov: 'fitball_sentado', p: { goma: tiene(n, /goma/) ? 'si' : 'no' } })],
  [/^flexion de rodilla (prono|sentado|supino) con goma en pared/, n => ({ mov: 'goma_pared', p: { posicion: tiene(n, /prono/) ? 'prono' : tiene(n, /sentado/) ? 'sentado' : 'supino' } })],
  [/^gemelo unilateral (en )?escalon/, () => ({ mov: 'talones', p: { tipo: 'escalon', piernas: 'una', carga: 'mancuernas' } })],
  [/^sentadilla en pared \+ apretar aro/, () => ({ mov: 'sentadilla', p: { tipo: 'pared_iso', pelota: 'aro' } })],
  // ── Carpeta «Brazo» ──
  [/^biceps alterno sentado/, () => ({ mov: 'curl', p: { brazos: 'alterno', posicion: 'sentado' } })],
  [/^biceps (con goma|mancuerna) alterno/, n => ({ mov: 'curl', p: { brazos: 'alterno', carga: tiene(n, /goma/) ? 'polea' : 'mancuernas' } })],
  [/^biceps arana (alterno|unilateral)/, n => ({ mov: 'curl_banco', p: { tipo: 'arana', brazos: tiene(n, /unilateral/) ? 'una' : 'alterno' } })],
  [/^biceps scot/, n => ({ mov: 'curl_banco', p: { tipo: 'scott', brazos: 'alterno', carga: tiene(n, /goma/) ? 'goma' : 'mancuernas' } })],
  [/^patada de triceps/, n => ({ mov: 'patada_triceps', p: { brazos: tiene(n, /alterno/) ? 'alterno' : tiene(n, /unilateral/) ? 'una' : 'dos', carga: tiene(n, /goma/) ? 'goma' : 'mancuernas' } })],
]

/** Lo que propone el nombre (base + variante), o null si no hay animación fiel. */
export function animacionSugerida(nombre: string): AnimEjercicio | null {
  const [base, ...resto] = String(nombre || '').split('·')
  const n = norm(base), v = norm(resto.join(' '))
  for (const [re, f] of REGLAS) if (re.test(n)) {
    const r = f(n, v)
    if (!r) return null
    return { mov: r.mov, p: { ...paramsPorDefecto(r.mov), ...r.p } }
  }
  return null
}

/** La que vale para el ejercicio: la guardada o, si no hay, la sugerida. */
export function animacionDe(ej: { nombre?: string, animacion?: AnimEjercicio | null, [k: string]: any }, etiqueta?: ResolverEtiqueta): AnimEjercicio | null {
  const a = ej?.animacion
  if (a && a.mov === 'ninguno') return null
  if (a && MOVIMIENTOS[a.mov]) return { mov: a.mov, p: { ...paramsPorDefecto(a.mov), ...(a.p || {}) } }
  // Por el nombre (las hechas a medida) y, si no hay, el BORRADOR de sus etiquetas (lib/anim3d/generador).
  return animacionSugerida(ej?.nombre || '') || (etiqueta ? animacionAuto(ej, etiqueta) : null)
}
/** El borrador que sale de sus etiquetas (posición, anatomía, material, lado), o null. */
export function animacionAuto(ej: any, etiqueta: ResolverEtiqueta): AnimEjercicio | null {
  // Las máquinas del gimnasio aún no se dibujan: el borrador saldría con mancuernas o en el suelo.
  const n = norm(ej?.nombre || '')
  if ((/maquina|contractor|silla romana/.test(n) && !/^jalon al pecho en maquina/.test(n)) || SIN_ANIMACION.test(n)) return null
  const g = desdeEtiquetas(ej, etiqueta)
  return g ? { mov: g.mov, p: { ...paramsPorDefecto(g.mov), ...g.p } } : null
}
