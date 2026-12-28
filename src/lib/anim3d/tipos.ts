/**
 * ANIMACIONES 3D DE LOS EJERCICIOS · tipos compartidos.
 *
 * Un ejercicio de la biblioteca guarda qué MOVIMIENTO hace y con qué PARÁMETROS
 * (`ejercicios.animacion = { mov, p }`). El movimiento sabe construir la animación
 * concreta: no es lo mismo una zancada atrás que una búlgara o una con deslizador
 * lateral, aunque compartan casi todo.
 *
 * Una animación son poses clave a lo largo de UNA repetición (t de 0 a 1). Entre
 * clave y clave el visor interpola. Los ángulos van en grados por hueso [x, y, z]:
 *   · x: dobla hacia delante/atrás. Muslo y brazo negativos = hacia delante;
 *     rodilla positiva = doblar; codo negativo = doblar.
 *   · z: abre hacia los lados. Lado D positivo, lado I negativo.
 * D es el lado +x del modelo (a la derecha de quien mira de frente).
 */

export type Angulos = [number, number, number]
export type Pose = Record<string, Angulos>          // incluye 'raiz' (la cadera, que mueve todo)

export interface Clave {
  t: number
  fase?: string                                      // lo que se lee en pantalla desde esta clave
  p: Pose
}

/** Lo que toca el suelo (o el banco) y no se mueve. Ver resuelve() en motor.ts. */
export interface Apoyo {
  a: string[]                                        // huesos clavados (se traslada el cuerpo)
  aY?: number                                        // a qué altura; si no, la de la primera pose
  b?: string[]                                       // segundo apoyo: se consigue inclinando el cuerpo
  bY?: number
  bEje?: 'x' | 'z'                                   // inclinarlo hacia delante (x, por defecto) o de lado (z)
}

export type TipoProp =
  | 'banco' | 'cajon' | 'silla' | 'pared' | 'esterilla'
  | 'mancuerna' | 'kettlebell' | 'disco' | 'barra' | 'deslizador' | 'cuna' | 'pelota' | 'banda' | 'baston' | 'camilla' | 'aro' | 'fitball' | 'balon' | 'taco' | 'roller' | 'cuerda' | 'goma' | 'polea' | 'rueda' | 'bosu' | 'espaldera' | 'saco'
  | 'maquina' | 'rodillo' | 'asa' | 'plataforma'

/**
 * Material y mobiliario.
 *  · en: un hueso → va pegado a él (una mancuerna en la mano).
 *  · entre: dos huesos → se coloca entre ambos cada fotograma (barra cogida con las dos manos).
 *  · bajo: un hueso → se coloca una vez debajo de él en la clave indicada (el banco
 *    bajo el pie de atrás en la búlgara) y ya no se mueve.
 *  · pos: fijo en el mundo.
 */
export interface Prop {
  tipo: TipoProp
  /** Máquina de gimnasio: cuál (asiento, extension, curl_sentado, remo, tumbado, prensa, multipower…). */
  modelo?: string
  en?: string
  entre?: [string, string]
  bajo?: string
  clave?: number
  pos?: [number, number, number]
  off?: [number, number, number]                     // desplazamiento (en el hueso o respecto al punto)
  rot?: [number, number, number]                     // grados
  desde?: string                                     // cuerda: hueso del que sale (va hasta un punto fijo delante)
  largo?: number
  hacia?: [number, number, number]                   // cuerda/goma: el anclaje, respecto a la mano en la primera clave                                     // cuerda: a qué distancia por delante se ancla
  hueco?: number                                     // para "bajo": cuánto queda entre el hueso y la superficie
  alto?: number                                      // altura del cajón/escalón (por defecto, la de un cajón)
  ancho?: number
  /** Recorrido a lo largo de la repetición (t 0–1): en un hueso, entre dos, o en un punto fijo. */
  ruta?: { t: number, en?: string, entre?: [string, string], pos?: [number, number, number], off?: [number, number, number] }[]
}

export interface Animacion {
  dur: number                                        // segundos por repetición
  claves: Clave[]
  apoyo?: Apoyo
  suelo?: boolean                                    // ejercicio tumbado/a cuatro patas: cámara alta y esterilla
  cam?: { alto?: number, dist?: number, y?: number }
  props?: Prop[]
  ik?: { pierna: 'D' | 'I', pie?: number, suelo?: boolean }[]  // piernas cuyo pie se queda clavado (pie = ángulo del pie en el mundo; suelo = clavado en el suelo, a la altura del tobillo de pie)
  musculos: [string, string][]                       // [id del músculo en el modelo, nombre]; los 2 primeros, principales
  desplaza?: number                                  // se desplaza (pose 'avance'): cada cuántas repeticiones vuelve al sitio
  /** Dónde tiene que acabar cada muñeca, respecto a un hueso del cuerpo (x hacia el lado D,
      y arriba, z al frente, en los ejes de ese hueso). El brazo se corrige para llegar,
      sea cual sea el muñeco (motor.ts, ikManos). Ej.: la barra apoyada en la espalda. */
  /** Un hueso que se gira lo justo (en su eje) para que un pie llegue a la altura del otro,
      el que apoya. Ej.: en la zancada lateral, la pierna estirada se abre hasta tocar el
      suelo, con las medidas del muñeco que haya (motor.ts, ajusta). */
  ajuste?: { hueso: string, eje: 'x' | 'z', pie: string, con: string, hasta?: number }
  /** Pie que no se mueve del sitio en toda la repetición (zancada lateral): se giran cadera (x, z) y rodilla para que el tobillo se quede donde empezó. */
  clavaPie?: 'D' | 'I'  // hasta: si la pose deja el pie más alto que esto, se respeta (lo levanta a propósito)
  manosEn?: Partial<Record<'D' | 'I', { h: string, off: [number, number, number] }>>
}

export interface Parametro {
  id: string
  nombre: string
  opciones: [string, string][]                       // [valor, etiqueta]
}

export interface Movimiento {
  id: string
  nombre: string
  params: Parametro[]
  crear: (p: Record<string, string>) => Animacion
}

/** Lo que se guarda en `ejercicios.animacion`. `mov: 'ninguno'` = sin animación a propósito. */
export interface AnimEjercicio {
  mov: string
  p?: Record<string, string>
}
