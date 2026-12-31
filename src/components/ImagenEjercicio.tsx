'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { Ic } from '@/lib/icons'
import { figuraDe, figuraCompleta, urlPostura, urlMaterial } from '@/lib/cuerpo'
import FiguraMusculos from './FiguraMusculos'

// ---------------------------------------------------------------------------
// LA IMAGEN DE UN EJERCICIO, EN CUALQUIER SITIO: su foto; si no tiene, la figura
// con sus músculos (lib/cuerpo); y si tampoco, el icono de siempre.
//
// En el taller, el torno y las sesiones el ejercicio llega como un trozo del JSON de
// la sesión (nombre, foto, id) sin sus etiquetas. Las etiquetas del catálogo se traen
// UNA vez por página y se comparten entre todas las imágenes: si cada una preguntara,
// una sesión de doce ejercicios serían doce consultas.
// ---------------------------------------------------------------------------

type Catalogo = { etiquetas: any[], deEj: Record<string, string[]>, foto: Record<string, string> }
let pedido: Promise<Catalogo> | null = null
let listo: Catalogo | null = null

function catalogo(): Promise<Catalogo> {
  if (!pedido) pedido = (async () => {
    const [{ filas: et }, { filas: ejs }] = await Promise.all([
      traerTodo((d, h) => supabase.from('etiquetas').select('id,nombre,padre_id,categoria').order('id').range(d, h)),
      traerTodo((d, h) => supabase.from('ejercicios').select('id,etiquetas,imagen_url').order('id').range(d, h)),
    ])
    listo = { etiquetas: et, deEj: Object.fromEntries(ejs.map((e: any) => [e.id, e.etiquetas || []])),
      foto: Object.fromEntries(ejs.filter((e: any) => e.imagen_url).map((e: any) => [e.id, e.imagen_url])) }
    return listo
  })()
  return pedido
}

/* FOTO CAMBIADA. El catálogo se trae una vez por página y manda sobre lo que llega, así
   que al cambiar una foto en el taller se seguía viendo la vieja hasta recargar la página.
   Quien cambie una foto llama a esto: se corrige el catálogo y se avisa a todas las
   imágenes que estén en pantalla. */
export function fotoCambiada(ejercicioId: string, url: string | null) {
  if (listo) { if (url) listo.foto[ejercicioId] = url; else delete listo.foto[ejercicioId] }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('sie-foto', { detail: ejercicioId }))
}

export default function ImagenEjercicio({ src: srcSesion, ejercicioId, etiquetasEj, radio = 8, fondo = 'var(--bm)', icono = 26, relleno = false, alt = '', insignias: conInsignias = true }: {
  src?: string | null, ejercicioId?: string | null, etiquetasEj?: string[],
  radio?: number, fondo?: string, icono?: number,
  /** true: ocupa todo su hueco (mosaicos). false: cuadrado a todo lo ancho. */
  relleno?: boolean, alt?: string,
  /** false: sin la chapa del material. En el taller las esquinas son de los botones
   *  (anotar, evaluar) y la chapa los tapaba; allí la foto ya enseña el material. */
  insignias?: boolean,
}) {
  /* FOTO HEREDADA: una variante (de agarre, de material…) se queda con la foto del
     ejercicio del que salió, que vive en la carpeta de ESE ejercicio. Entonces la foto
     puede enseñar otro material, así que encima va la insignia del suyo. */
  /* LA FOTO DE LA BIBLIOTECA MANDA. Lo que llega (`src`) suele ser la copia que guardó
     la sesión al meter el ejercicio; si luego se cambió la foto en la biblioteca, en las
     sesiones, el taller y el torno seguía la vieja. Mientras carga el catálogo se ve la
     que llega. */
  const [cat, setCat] = useState<Catalogo | null>(listo)
  // Si cambian SU foto (fotoCambiada), se vuelve a pintar con la nueva.
  const [, setVersion] = useState(0)
  /* FOTO ROTA: si la URL no carga (archivo borrado o movido) se salía el icono de imagen
     rota del navegador. Se recuerda cuál falló y se pinta lo de sin foto (postura,
     músculos, material o icono). */
  const [rota, setRota] = useState<string | null>(null)
  useEffect(() => {
    if (!ejercicioId) return
    const f = (e: Event) => { if ((e as CustomEvent).detail === ejercicioId) setVersion(v => v + 1) }
    window.addEventListener('sie-foto', f); return () => window.removeEventListener('sie-foto', f)
  }, [ejercicioId])
  useEffect(() => { if (ejercicioId && !cat) catalogo().then(setCat).catch(() => {}) }, [ejercicioId]) // eslint-disable-line react-hooks/exhaustive-deps
  const srcBruta = (ejercicioId && cat?.foto[ejercicioId]) || srcSesion
  const src = srcBruta && srcBruta !== rota ? srcBruta : null
  const alFallar = () => setRota(srcBruta || null)
  const duenoFoto = src ? /\/ejercicios\/([^/]+)\//.exec(src)?.[1] : null
  const heredada = !!(src && ejercicioId && duenoFoto && duenoFoto !== ejercicioId)
  useEffect(() => { if ((!src || heredada) && !cat) catalogo().then(setCat).catch(() => {}) }, [src, heredada]) // eslint-disable-line react-hooks/exhaustive-deps
  const caja = relleno
    // display:block hace falta: la figura va en un <span>, que en línea ignora ancho y alto
    // y se queda en 0x0 (por eso el centro del rosco salía en blanco).
    ? { position: 'relative' as const, width: '100%', height: '100%', overflow: 'hidden', borderRadius: radio, display: 'block' }
    : { position: 'relative' as const, width: '100%', aspectRatio: '1 / 1', overflow: 'hidden', borderRadius: radio, display: 'block' }
  const ets = etiquetasEj || (ejercicioId && cat ? cat.deEj[ejercicioId] : undefined) || []
  // Sin foto, por orden: su postura, sus músculos, su material solo, y el icono.
  // El material va además como insignia en la esquina de la postura o los músculos.
  const { postura, materiales: mats } = cat ? figuraCompleta(ets, cat.etiquetas) : { postura: null, materiales: [] as string[] }
  const insignias = conInsignias && mats.length > 0 && (
    <span style={{ position: 'absolute', right: '5%', bottom: '5%', width: `${mats.length * 21}%`, display: 'flex', gap: '6%', zIndex: 2 }}>
      {mats.map(m => (
        <span key={m} style={{ flex: 1, aspectRatio: '1', borderRadius: '50%', background: '#fff', boxShadow: '0 1px 6px rgba(38,40,37,.18)',
          display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img src={urlMaterial(m)} alt={m} draggable={false} style={{ width: '64%', height: '64%', objectFit: 'contain' }}/>
        </span>
      ))}
    </span>
  )
  // Un dibujo en SVG (subido como ilustración) se ve entero y con aire; una foto llena.
  if (src && /\.svg(\?|$)/i.test(src)) return (
    <span style={{ ...caja, background: '#fff' }}>
      <img src={src} alt={alt} draggable={false} onError={alFallar} style={{ position: 'absolute', inset: '7%', width: '86%', height: '86%', objectFit: 'contain' }}/>
      {heredada && insignias}
    </span>
  )
  if (src && heredada && insignias) return (
    <span style={caja}>
      <img src={src} alt={alt} draggable={false} onError={alFallar} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}/>
      {insignias}
    </span>
  )
  if (src) return <img src={src} alt={alt} draggable={false} onError={alFallar} style={{ ...caja, objectFit: 'cover', display: 'block' }}/>
  if (postura) return (
    <span style={{ ...caja, background: '#fff' }} title="Imagen automática por su postura">
      <img src={urlPostura(postura)} alt={postura} draggable={false}
        style={{ position: 'absolute', inset: '9%', width: '82%', height: '82%', objectFit: 'contain' }}/>
      {insignias}
    </span>
  )
  if (cat && figuraDe(ets, cat.etiquetas)) return <span style={caja}><FiguraMusculos etiquetasEj={ets} etiquetas={cat.etiquetas}/>{insignias}</span>
  if (mats.length) return (
    <span style={{ ...caja, background: fondo }} title="Imagen automática por su material">
      <img src={urlMaterial(mats[0])} alt={mats[0]} draggable={false}
        style={{ position: 'absolute', inset: '24%', width: '52%', height: '52%', objectFit: 'contain', opacity: .85 }}/>
    </span>
  )
  return (
    <span style={{ ...caja, background: fondo, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--grl)' }}>
      <Ic name="fuerza" size={icono}/>
    </span>
  )
}
