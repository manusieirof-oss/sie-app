import type { AnimEjercicio } from './tipos'
import type { Visor } from './motor'
import { MOVIMIENTOS } from './movimientos'

/**
 * MINIATURAS DE LAS ANIMACIONES (fotos fijas).
 *
 * Un navegador no aguanta cientos de visores 3D a la vez (cada uno es un contexto
 * WebGL), así que las miniaturas son fotos: UN solo visor escondido va sacando la
 * foto de cada animación, de una en una, y se guardan en memoria mientras dure la
 * visita. La animación en movimiento solo se ve en el visor grande.
 */
const hechas = new Map<string, string>()
let visor: Promise<Visor> | null = null
let cola: Promise<unknown> = Promise.resolve()

function elVisor(): Promise<Visor> {
  return visor ||= (async () => {
    const { crearVisor } = await import('./motor')
    // Fuera de la pantalla pero con tamaño: el motor necesita medir la caja.
    const caja = document.createElement('div')
    caja.style.cssText = 'position:fixed;left:-10000px;top:0;width:240px;height:240px;pointer-events:none'
    document.body.appendChild(caja)
    return crearVisor(caja)
  })()
}

/** La foto de una animación (data URL PNG con fondo transparente), o null si no se puede. */
export function fotoAnimacion(anim: AnimEjercicio): Promise<string | null> {
  const clave = JSON.stringify(anim)
  const ya = hechas.get(clave)
  if (ya) return Promise.resolve(ya)
  const def = MOVIMIENTOS[anim.mov]
  if (!def) return Promise.resolve(null)
  // En fila: el visor es uno solo. Una pausa entre foto y foto para no trabar la página.
  const p = cola.then(async () => {
    if (hechas.has(clave)) return hechas.get(clave)!
    const v = await elVisor()
    await new Promise(r => setTimeout(r, 0))
    const url = v.foto(def.crear(anim.p || {}), anim.mov === 'masaje' ? 0 : .5)
    hechas.set(clave, url)
    return url
  }).catch(() => null)
  cola = p
  return p
}
