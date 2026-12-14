'use client'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ic } from '@/lib/icons'
import { ultimoValor } from '@/lib/metasVia'
import {
  resultadoDeTest, mide, unidadDe, valorDe, tieneBarra, evaluaItem, textoRegla, medicionesPendientes,
  esSuma, puntuacionDe, puntuacionesPendientes, bandaDe, rangoTotal,
  esBaremo, evaluarBaremo, edadEn, textoNorma, soloMide, conOtroLado, ladoOpuesto, asimetriaDe, esPatologia } from '@/lib/tests'
import { hoyISO, aISO } from '@/lib/fechas'
import CamaraTest, { protocoloDe, PorLado } from '@/components/CamaraTest'
import MovilTest from '@/components/MovilTest'

/**
 * Pasar un test, con el mismo aspecto que su ficha de la biblioteca.
 *
 * Antes esto era un acordeón dentro del paso 4 de la valoración: el test se desplegaba
 * bajo su fila, con la letra a 9-11 px y los ítems en cajas de 8 px de alto. Con el
 * paciente en la camilla y la tablet en la mano, era ilegible.
 *
 * La ficha de la biblioteca ya enseñaba bien un test —imagen grande, descripción,
 * ítems—, pero solo dejaba mirarlo. Aquí es la misma ficha con los ítems convertidos en
 * casillas: a la izquierda QUÉ es el test, a la derecha QUÉ salió.
 *
 * No guarda nada. Devuelve el estado por `onCambiar` y decide quien lo abre: la
 * valoración lo acumula hasta el final y la ficha lo registra en el momento. Que el
 * formulario guardara por su cuenta sería un segundo camino de escritura, y ya sabemos
 * cómo acaba eso.
 */

const NOMBRE_LADO: Record<string, string> = { bilateral: 'Bilateral', izquierdo: 'Izquierdo', derecho: 'Derecho' }
const LADOS_BILATERAL = [['bilateral', 'Bilateral']] as const
const LADOS_LATERAL = [['izquierdo', 'Izquierdo'], ['derecho', 'Derecho']] as const

/** El estado de un test que se está pasando: qué lado se mira y qué hay en cada uno. */
export type TestEnCurso = {
  ladoActivo?: string
  frecuencia_meses?: number
  lados?: Record<string, any>
  [k: string]: any
}

export function ladoVacio(test: any, meses?: number) {
  const rev = new Date(); rev.setMonth(rev.getMonth() + (meses ?? test?.frecuencia_meses ?? 3))
  return {
    items_resultado: (test?.items || []).map((it: any) => ({ ...it, marcado: false, valor: '' })),
    resultado: 'sin_realizar', observaciones: '',
    fecha_repeticion: aISO(rev),
  }
}

export default function ModalRealizarTest({ test, tv, onCambiar, onCerrar, pie, paciente, soloItems }: {
  /** La fila de la biblioteca: imagen, descripción, ítems, lógica. */
  test: any
  tv: TestEnCurso
  onCambiar: (tv: TestEnCurso) => void
  onCerrar: () => void
  /** Botonera propia de quien lo abre. Sin ella solo hay "Hecho". */
  pie?: React.ReactNode
  /**
   * Solo hace falta en los tests de BAREMO: la norma con la que se compara cada ítem
   * depende del sexo y la edad. Se pasa desde fuera —la ficha y la valoración ya lo
   * tienen— en vez de consultarlo aquí, porque este componente no escribe ni lee nada.
   */
  paciente?: { id?: string | null, sexo?: string | null, fecha_nacimiento?: string | null }
  /**
   * Enseñar SOLO estos ítems, por nombre.
   *
   * Un objetivo puede colgar de un ítem suelto de un test largo: en el taller lo
   * que toca es ese, y sacar los otros doce invita a rellenarlos por inercia. Los
   * demás siguen en el array —el índice no se toca, que es por donde se escribe—,
   * simplemente no se pintan.
   */
  soloItems?: string[]
}) {
  /**
   * En un test LATERAL no se elige lado por ti.
   *
   * Esto caía en 'izquierdo' cuando no había ninguno puesto, así que se podía rellenar y
   * guardar el test entero sin haber tocado nunca el selector: quedaba registrado como
   * izquierdo un lado que nadie decidió, y luego la meta salía del lado equivocado. Un
   * test de tobillo sin decir qué tobillo no es un dato incompleto, es un dato falso.
   *
   * Bilateral sí se resuelve solo: ahí no hay nada que elegir.
   */
  const ladosPermitidos = test?.tipo_lado === 'lateral' ? ['izquierdo','derecho'] : ['bilateral']
  // Si llega un lado que este test no tiene —un 'bilateral' en un test lateral— se ignora.
  // Antes se quedaba como lado activo sin pestaña encendida y acababa guardándose así.
  const ladoActivo: string = ladosPermitidos.includes(tv.ladoActivo || '')
    ? (tv.ladoActivo as string)
    : (test?.tipo_lado === 'lateral' ? '' : 'bilateral')
  const d = tv.lados?.[ladoActivo] || ladoVacio(test, tv.frecuencia_meses)
  const lados = test?.tipo_lado === 'lateral' ? LADOS_LATERAL : LADOS_BILATERAL
  const items = (test?.items || [])

  /* CON LA CÁMARA. Si el test tiene protocolo (lib/camara), se graba aquí mismo y lo
     medido se PASA AL TEST: rellena sus ítems en cada lado, y se guarda con el botón de
     siempre. Así vale igual en la ficha (guarda al momento) y en la valoración (acumula
     hasta el final), sin salir de la pantalla ni perder lo que ya estaba puesto. */
  const prot = protocoloDe(test)
  const esPat = (it: any) => !!it?.patologia || esPatologia(test, it?.nombre)
  // Ítems que rellena el DynaMo (vald_mapeo): al hacerlo con el dinamómetro se apuntan solos.
  const [deVald, setDeVald] = useState<string[]>([])
  useEffect(() => {
    if (!test?.id) return
    import('@/lib/supabase').then(({ supabase }) => supabase.from('vald_mapeo').select('item').eq('test_id', test.id)
      .then(({ data }) => setDeVald(Array.from(new Set((data || []).map((r: any) => String(r.item)))))))
  }, [test?.id])
  const [camara, setCamara] = useState(false)
  // EL MÓVIL como inclinómetro: en los de movilidad, para las rotaciones y lo que la cámara no ve bien.
  const [movil, setMovil] = useState(false)
  const deMovilidad = test?.capacidad === 'movilidad' || /movilidad|rango/i.test(String(test?.nombre || ''))
  function pasarDeCamara(r: PorLado) {
    const nuevos = { ...(tv.lados || {}) }
    for (const [l, { items: med, obs }] of Object.entries(r)) {
      const prev = nuevos[l] || ladoVacio(test, tv.frecuencia_meses)
      const base = prev.items_resultado?.length ? prev.items_resultado : items.map((it: any) => ({ ...it, marcado: false, valor: '' }))
      // Solo se pisa lo que la cámara ha medido; lo que ya estaba puesto a mano se queda.
      const it = base.map((x: any) => {
        const m = med.find((y: any) => y.nombre === x.nombre)
        if (!m) return x
        return { ...x, ...(m.valor !== '' ? { valor: m.valor } : {}), ...(m.marcado ? { marcado: true } : {}), ...(m.foto ? { foto: m.foto } : {}) }
      })
      nuevos[l] = { ...prev, items_resultado: it, observaciones: [prev.observaciones, obs].filter(Boolean).join(' · ') }
    }
    /* EL RESULTADO TAMBIÉN. Solo se pasaban los ítems y el lado quedaba «sin realizar»:
       en la ficha «Guardar resultado» decía que faltaba marcar el resultado, y en la
       valoración el test se descartaba al guardar. Se calcula como al tocar un ítem,
       cada lado con el otro para la asimetría. */
    for (const l of Object.keys(r)) {
      const op = ladoOpuesto(l)
      nuevos[l] = { ...nuevos[l], resultado: resultadoDeTest(test, conOtroLado(nuevos[l].items_resultado, op ? nuevos[op]?.items_resultado || null : null), 'positivo', ctx) }
    }
    const primero = Object.keys(r)[0]
    onCambiar({ ...tv, lados: nuevos, ladoActivo: primero || tv.ladoActivo })
    setCamara(false); setMovil(false)
  }

  function cambiarLado(k: string) {
    onCambiar({ ...tv, ladoActivo: k, lados: { ...(tv.lados || {}), [k]: tv.lados?.[k] || ladoVacio(test, tv.frecuencia_meses) } })
  }

  function actualizar(cambios: any) {
    onCambiar({ ...tv, lados: { ...(tv.lados || {}), [ladoActivo]: { ...d, ...cambios } } })
  }

  // Los ítems del lado, cayendo en la definición vigente del test si aún no se ha tocado.
  const base = d.items_resultado?.length ? d.items_resultado : items.map((it: any) => ({ ...it, marcado: false, valor: '' }))
  // ASIMETRÍA: lo que midió el otro lado, para saber cuál es el débil. `vista` es lo
  // que se evalúa y se pinta; `base` es lo que se guarda (el otro lado se pone al
  // registrar, que es cuando ya están los dos).
  const op = ladoOpuesto(ladoActivo)
  const otrosItems = op ? (tv.lados?.[op]?.items_resultado || null) : null
  const vista = conOtroLado(base, otrosItems)

  // Barras sin valor. El veredicto se sigue calculando igual, pero deja de anunciarse como
  // si estuviera el test entero mirado.
  // Solo lo que se ensena: si se pasa un item suelto, los otros no estan pendientes.
  const pendientes = medicionesPendientes(soloItems ? base.filter((it: any) => soloItems.includes(it?.nombre)) : base)

  // Con qué se compara este paciente. Solo lo usa el baremo; en el resto es inofensivo.
  const ctx = { sexo: paciente?.sexo || null, edad: edadEn(paciente?.fecha_nacimiento) }

  // LO DE LA VEZ ANTERIOR, para los items que solo miden. Es para lo que existen: un
  // test de fuerza no dice positivo o negativo, dice si ha mejorado. Se busca por lado
  // en los laterales, porque comparar la pierna derecha con la izquierda no dice nada.
  const [previos, setPrevios] = useState<Record<string, { valor: number | null, fecha: string | null }>>({})
  const conMedir = items.filter((it: any) => it?.regla === 'medir').map((it: any) => it.nombre).join('|')
  useEffect(() => {
    if (!paciente?.id || !test?.id || !conMedir || !ladoActivo) { setPrevios({}); return }
    let vivo = true
    const lado = test?.tipo_lado === 'lateral' ? ladoActivo : null
    Promise.all(conMedir.split('|').map(async (n: string) => [n, await ultimoValor(paciente.id as string, test.id, n, lado)] as const))
      .then(r => { if (vivo) setPrevios(Object.fromEntries(r)) })
    return () => { vivo = false }
  }, [paciente?.id, test?.id, conMedir, ladoActivo]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget && !camara && !movil) onCerrar() }}>
      {movil && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#F4F3EF', overflow: 'auto', padding: 16 }}>
          <div style={{ maxWidth: 980, margin: '0 auto' }}>
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 10 }}>📱 {test?.nombre}</div>
            <MovilTest test={test} accion={{ texto: 'Llevar los datos al test (luego pulsa Guardar)', hacer: pasarDeCamara }} onCerrar={() => setMovil(false)}/>
          </div>
        </div>
      )}
      {/* La cámara, a pantalla completa POR ENCIMA de todo (también de la barra de pilares):
          va al <body> para que ningún contenedor de la ficha la recorte ni la deje detrás. */}
      {camara && prot && typeof document !== 'undefined' && createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 5000, background: '#F4F3EF', overflow: 'auto', padding: 16 }}>
          <div style={{ maxWidth: 1200, margin: '0 auto' }}>
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 10 }}>📷 {test?.nombre}</div>
            <CamaraTest prot={prot} test={test} paciente={paciente} accion={{ texto: 'Llevar los datos al test (luego pulsa Guardar)', hacer: pasarDeCamara }} onCerrar={() => setCamara(false)}/>
          </div>
        </div>, document.body
      )}
      <div style={{ background: 'var(--w)', borderRadius: 'var(--rl)', width: '94vw', maxWidth: 900, maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '0 4px 32px rgba(38,40,37,.15)', overflow: 'hidden' }}>

        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--bd)', background: 'var(--bl)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 400, color: 'var(--n)' }}>{test?.nombre || tv.nombre}</div>
          {prot && <button className="btn btn-sm" onClick={() => setCamara(true)} title="Grabar el test con la cámara del iPad">📷 Con cámara</button>}
          {deMovilidad && <button className="btn btn-sm" onClick={() => setMovil(true)} title="Medir con el móvil o la tablet apoyado en el segmento (mejor para rotaciones)">📱 Con el móvil</button>}
          <button onClick={onCerrar} style={{ width: 28, height: 28, borderRadius: '50%', border: '1px solid var(--bd)', background: 'var(--w)', cursor: 'pointer', fontSize: 14, color: 'var(--gr)' }}>✕</button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
          {(deVald.length > 0 || prot) && (
            <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
              {deVald.length > 0 && !prot && <div style={{ fontSize: 12.5, background: '#EEF4FB', border: '1px solid #C9DAF0', borderRadius: 10, padding: '8px 12px', color: '#2F4E78' }}>
                📊 <b>Lo mide el DynaMo (VALD):</b> {deVald.join(', ')}. Al hacerlo con el dinamómetro se apunta solo y cuenta ese dato. Si lo escribes aquí a mano, cuenta lo que pongas.</div>}
              {prot && <div style={{ fontSize: 12.5, background: '#F3EEFA', border: '1px solid #DCCDEE', borderRadius: 10, padding: '8px 12px', color: '#4E3A78' }}>
                🎥 <b>Se mide con la cámara:</b> pulsa «📷 Con cámara» arriba y el programa de grabación lo mide. Si hace falta, puedes ponerlo a mano.{deVald.length > 0 ? ' Si lo mides con el DynaMo, se apunta solo.' : ''}</div>}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>

            {/* QUÉ ES EL TEST · igual que en la biblioteca */}
            <div>
              {test?.imagen_url
                ? <img src={test.imagen_url} alt={test.nombre} style={{ width: '100%', height: 240, objectFit: 'contain', background: 'var(--bm)', borderRadius: 8, border: '1px solid var(--bd)' }} />
                : <div style={{ width: '100%', height: 240, background: 'var(--bm)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--grl)' }}><Ic name="test" size={48} /></div>}
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', margin: '10px 0' }}>
                {test?.frecuencia_meses ? <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 99, background: 'var(--bm)', color: 'var(--gr)' }}>Revisión cada {test.frecuencia_meses} meses</span> : null}
                <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 99, background: 'var(--bm)', color: 'var(--gr)' }}>{test?.tipo_lado === 'lateral' ? 'Izq / Der' : 'Bilateral'}</span>
                {test?.video_url && <a href={test.video_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, padding: '3px 9px', borderRadius: 99, background: 'var(--gl)', color: 'var(--gd)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}><Ic name="play" size={11} /> Vídeo</a>}
              </div>
              {test?.descripcion && (
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--grl)', letterSpacing: .4, textTransform: 'uppercase', marginBottom: 5 }}>Cómo se hace</div>
                  <div style={{ fontSize: 13, color: 'var(--n)', fontWeight: 300, lineHeight: 1.65 }}>{test.descripcion}</div>
                </div>
              )}
            </div>

            {/* QUÉ SALIÓ */}
            <div>
              {/* PESTAÑAS DE LADO */}
              <div style={{ display: 'flex', gap: 3, background: 'var(--bl)', border: '1px solid var(--bd)', borderRadius: 'var(--rl)', padding: 3, marginBottom: 12, width: 'fit-content' }}>
                {lados.map(([k, l]) => {
                  const tiene = tv.lados?.[k] && tv.lados[k].resultado !== 'sin_realizar'
                  return (
                    <button key={k} onClick={() => cambiarLado(k)}
                      style={{ fontSize: 12, padding: '7px 16px', borderRadius: 6, border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: ladoActivo === k ? 'var(--w)' : 'transparent', color: ladoActivo === k ? 'var(--n)' : 'var(--grl)', fontWeight: ladoActivo === k ? 500 : 300, boxShadow: ladoActivo === k ? '0 1px 3px rgba(0,0,0,.08)' : 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                      {l}{tiene && <span style={{ width: 7, height: 7, borderRadius: '50%', background: tv.lados![k].resultado === 'positivo' ? 'var(--red)' : 'var(--g)' }} />}
                    </button>
                  )
                })}
              </div>

              {!ladoActivo ? (
                <div className="fila-p" style={{ borderLeftColor: '#E0C068' }}>
                  <span style={{ fontSize: 13, color: 'var(--gr)' }}>
                    Elige arriba <b>qué lado</b> estás midiendo. Este test se registra por separado
                    en cada uno, y sin decirlo el resultado no significa nada.
                  </span>
                </div>
              ) : esBaremo(test) ? (
                /* TEST CONTRA BAREMO.
                   Cada ítem se mide en su unidad y se compara con SU norma, que sale del
                   sexo y la edad del paciente. Lo que decide el test es cuántos quedan por
                   debajo. Si falta el sexo, la fecha de nacimiento o la fila de la tabla,
                   NO hay veredicto y se dice cuál falta: un "negativo" ahí sería decir que
                   está bien alguien a quien no se ha comparado con nada. */
                (() => {
                  const ev = evaluarBaremo(test, base, ctx)
                  const banda = ev.fallos === null ? null : bandaDe(test, ev.fallos)
                  const ponValor = (ii: number, x: string) => {
                    const its = [...base]; its[ii] = { ...its[ii], valor: x }
                    actualizar({ items_resultado: its, resultado: resultadoDeTest(test, its, 'positivo', ctx) })
                  }
                  return (
                    <>
                      <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--grl)', letterSpacing: .4, textTransform: 'uppercase', marginBottom: 6 }}>
                        Baremo · {ctx.sexo || 'sexo sin indicar'}{ctx.edad != null ? `, ${ctx.edad} años` : ', edad sin saber'}
                      </div>

                      {(!ctx.sexo || ctx.edad == null) && (
                        <div className="fila-p" style={{ borderLeftColor: '#E0C068', marginBottom: 8 }}>
                          <span style={{ fontSize: 12, color: 'var(--gr)' }}>
                            Este test se lee por <b>sexo y edad</b>, y a este paciente le falta
                            {!ctx.sexo ? ' el sexo' : ''}{!ctx.sexo && ctx.edad == null ? ' y' : ''}
                            {ctx.edad == null ? ' la fecha de nacimiento' : ''}. Complétalo en su ficha:
                            hasta entonces se puede anotar lo medido, pero no se puede registrar.
                          </span>
                        </div>
                      )}

                      {base.map((item: any, ii: number) => {
                    if (soloItems && soloItems.includes(item?.nombre) === false) return null
                        const f = ev.filas[ii]
                        const v = valorDe(item)
                        const col = f?.dentro === false ? 'var(--red)' : f?.dentro === true ? 'var(--g)' : 'var(--bd)'
                        return (
                          <div key={ii} style={{ padding: '11px 12px', borderRadius: 7, marginBottom: 5,
                            border: `1px solid ${col}`,
                            background: f?.dentro === false ? 'var(--redl)' : f?.dentro === true ? 'var(--gl)' : 'var(--w)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ flex: 1, fontSize: 13, color: esPat(item) ? '#A3245B' : 'var(--n)', fontWeight: v ? 400 : 300 }}>{esPat(item) && '🩺 '}{item.nombre}</span>
                              <input type="number" value={v} onChange={e => ponValor(ii, e.target.value)} placeholder="—"
                                style={{ width: 82, fontSize: 15, padding: '6px 7px', borderRadius: 5, textAlign: 'center', fontFamily: 'inherit',
                                  border: `1.5px solid ${f?.dentro === false ? 'var(--red)' : 'var(--bd)'}` }} />
                              <span style={{ fontSize: 12, color: 'var(--grl)', minWidth: 34 }}>{unidadDe(item).simbolo.trim()}</span>
                            </div>
                            <div style={{ fontSize: 10, marginTop: 4, color: f?.baremo ? (f.dentro === false ? 'var(--red)' : 'var(--gd)') : 'var(--red)' }}>
                              {f?.baremo
                                ? `${textoNorma(f.baremo, item)}${f.dentro === false ? ' · por debajo de la norma' : f.dentro === true ? ' · dentro' : ''}`
                                : 'Sin baremo para este paciente. Añade la condición en la biblioteca.'}
                            </div>
                          </div>
                        )
                      })}

                      <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 8,
                        border: `1.5px solid ${!banda ? 'var(--bd)' : banda.hallazgo ? 'var(--red)' : 'var(--gm)'}`,
                        background: !banda ? 'var(--bl)' : banda.hallazgo ? 'var(--redl)' : 'var(--gl)' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--grl)', letterSpacing: .4, textTransform: 'uppercase' }}>Fuera de norma</span>
                          <span style={{ fontSize: 28, fontWeight: 300, color: ev.fallos === null ? 'var(--grl)' : !banda ? 'var(--n)' : banda.hallazgo ? 'var(--red)' : 'var(--gd)' }}>
                            {ev.fallos === null ? '—' : ev.fallos}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--grl)' }}>de {base.length}</span>
                        </div>
                        <div style={{ fontSize: 13, marginTop: 3, color: !banda ? 'var(--grl)' : banda.hallazgo ? 'var(--red)' : 'var(--gd)' }}>
                          {ev.motivo
                            ? ev.motivo
                            : banda
                              ? `${banda.etiqueta} · ${banda.hallazgo ? '+ Positivo' : '− Negativo'}`
                              : `${ev.fallos} no cae en ninguna banda del test. Revísalas en la biblioteca: así no se puede registrar.`}
                        </div>
                      </div>
                    </>
                  )
                })()
              ) : esSuma(test) ? (
                /* TEST DE PUNTUACIÓN.
                   Aquí no se marca nada: cada ítem aporta su número y el veredicto sale
                   del total. Va en su propia rama y no dentro de la de siempre porque lo
                   que hay que ver es distinto —el total mandando, arriba y grande— y
                   porque las casillas y el atajo de "sin hallazgos" no pintan nada. */
                (() => {
                  const total = puntuacionDe(base)
                  const banda = bandaDe(test, total)
                  const faltan = puntuacionesPendientes(base)
                  const rango = rangoTotal(base)
                  const ponValor = (ii: number, x: string) => {
                    const its = [...base]; its[ii] = { ...its[ii], valor: x }
                    actualizar({ items_resultado: its, resultado: resultadoDeTest(test, its, 'positivo', ctx) })
                  }
                  return (
                    <>
                      <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--grl)', letterSpacing: .4, textTransform: 'uppercase', marginBottom: 6 }}>
                        Puntuación · {base.length} ítem{base.length === 1 ? '' : 's'}
                      </div>

                      {base.map((item: any, ii: number) => {
                    if (soloItems && soloItems.includes(item?.nombre) === false) return null
                        const min = Number(item.min ?? 0), max = Number(item.max ?? 10)
                        const v = valorDe(item)
                        const puesto = v !== ''
                        /* Escalas cortas —el FPI-6 va de -2 a +2— con botones y no con una
                           barra: con la tablet en la mano, acertar un -1 exacto arrastrando
                           el dedo es más difícil que pulsarlo, y aquí no hay valores
                           intermedios que buscar. */
                        const pocos = isFinite(min) && isFinite(max) && (max - min) <= 10
                        return (
                          <div key={ii} style={{ padding: '10px 12px', background: puesto ? 'var(--gl)' : 'var(--w)', borderRadius: 7, border: `1px solid ${puesto ? 'var(--gm)' : 'var(--bd)'}`, marginBottom: 5 }}>
                            <div style={{ fontSize: 13, color: esPat(item) ? '#A3245B' : 'var(--n)', fontWeight: puesto ? 400 : 300, marginBottom: 7 }}>{esPat(item) && '🩺 '}{item.nombre}</div>
                            {pocos ? (
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                                {Array.from({ length: max - min + 1 }, (_, k) => min + k).map(o => (
                                  <button key={o} onClick={() => ponValor(ii, String(o))}
                                    style={{ minWidth: 42, padding: '7px 0', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13,
                                      border: `1.5px solid ${String(o) === v ? 'var(--g)' : 'var(--bd)'}`,
                                      background: String(o) === v ? 'var(--g)' : 'var(--w)',
                                      color: String(o) === v ? '#fff' : 'var(--gr)' }}>
                                    {o > 0 ? '+' + o : String(o)}
                                  </button>
                                ))}
                                {puesto && (
                                  <button onClick={() => ponValor(ii, '')}
                                    style={{ fontSize: 10, color: 'var(--grl)', background: 'none', border: 'none', cursor: 'pointer', marginLeft: 4 }}>
                                    Borrar
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <input type="range" min={min} max={max} step={1}
                                  value={v === '' ? String((min + max) / 2) : v}
                                  onChange={e => ponValor(ii, e.target.value)}
                                  style={{ flex: 1, accentColor: 'var(--g)', cursor: 'pointer' }} />
                                <input type="number" value={v} onChange={e => ponValor(ii, e.target.value)} placeholder="—"
                                  style={{ width: 72, fontSize: 13, padding: '5px 7px', border: '1px solid var(--bd)', borderRadius: 5, textAlign: 'center', fontFamily: 'inherit' }} />
                              </div>
                            )}
                          </div>
                        )
                      })}

                      {/* EL TOTAL, QUE ES EL RESULTADO. Sin banda no hay veredicto: un
                          total que no cae en ninguna es un test mal configurado, y decir
                          "negativo" ahí sería inventárselo. */}
                      <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 8,
                        border: `1.5px solid ${!banda ? 'var(--bd)' : banda.hallazgo ? 'var(--red)' : 'var(--gm)'}`,
                        background: !banda ? 'var(--bl)' : banda.hallazgo ? 'var(--redl)' : 'var(--gl)' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--grl)', letterSpacing: .4, textTransform: 'uppercase' }}>Total</span>
                          <span style={{ fontSize: 28, fontWeight: 300, color: total === null ? 'var(--grl)' : !banda ? 'var(--n)' : banda.hallazgo ? 'var(--red)' : 'var(--gd)' }}>
                            {total === null ? '—' : total}
                          </span>
                          {rango && <span style={{ fontSize: 11, color: 'var(--grl)' }}>de {rango.min} a {rango.max}</span>}
                        </div>
                        <div style={{ fontSize: 13, marginTop: 3, color: !banda ? 'var(--grl)' : banda.hallazgo ? 'var(--red)' : 'var(--gd)' }}>
                          {faltan.length > 0
                            ? `Falta puntuar ${faltan.length} ítem${faltan.length === 1 ? '' : 's'}: ${faltan.join(', ')}`
                            : banda
                              ? `${banda.etiqueta} · ${banda.hallazgo ? '+ Positivo' : '− Negativo'}`
                              : `El total ${total} no cae en ninguna banda del test. Revísalas en la biblioteca: así no se puede registrar.`}
                        </div>
                      </div>
                    </>
                  )
                })()
              ) : items.length > 0 ? (
                <>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--grl)', letterSpacing: .4, textTransform: 'uppercase', marginBottom: 6 }}>
                    Ítems · {test?.logica === 'todos' ? 'todos marcados = positivo' : 'con uno basta = positivo'}
                  </div>
                  {base.map((item: any, ii: number) => {
                    if (soloItems && soloItems.includes(item?.nombre) === false) return null
                    /* ÍTEM CON BARRA: no se marca, se mide. El veredicto sale del número,
                       así que la casilla sobra y encima invitaba a contradecirlo. */
                    if (tieneBarra(item)) {
                      const hallazgo = evaluaItem(vista[ii])
                      const asim = asimetriaDe(vista[ii])
                      const v = valorDe(item)
                      const medir = item.regla === 'medir'
                      const sinLimite = medir && (item.max === undefined || item.max === null || item.max === '')
                      const min = Number(item.min ?? 0), max = Number(item.max ?? 100)
                      const prev = medir ? previos[item.nombre] : undefined
                      const dif = prev?.valor != null && v !== '' && isFinite(parseFloat(v)) ? parseFloat(v) - prev.valor : null
                      const mejora = dif == null || dif === 0 ? null : (item.mejor === 'menos' ? dif < 0 : dif > 0)
                      const col = hallazgo === true ? 'var(--red)' : hallazgo === false ? 'var(--g)' : 'var(--bd)'
                      const ponValor = (x: string) => ponCampos({ valor: x })
                      const ponCampos = (campos: any) => {
                        const its = [...base]; its[ii] = { ...its[ii], ...campos }
                        const nuevos: Record<string, any> = { ...(tv.lados || {}),
                          [ladoActivo]: { ...d, items_resultado: its, resultado: resultadoDeTest(test, conOtroLado(its, otrosItems), 'positivo', ctx) } }
                        // Con asimetría, este número cambia también el veredicto del OTRO
                        // lado: si este baja, el otro puede dejar de ser el débil.
                        const o = op ? tv.lados?.[op] : null
                        if (op && o?.items_resultado?.length && o.resultado && o.resultado !== 'sin_realizar')
                          nuevos[op] = { ...o, resultado: resultadoDeTest(test, conOtroLado(o.items_resultado, its), 'positivo', ctx) }
                        onCambiar({ ...tv, lados: nuevos })
                      }
                      return (
                        <div key={ii} style={{ padding: '12px 13px', background: hallazgo === true ? 'var(--redl)' : hallazgo === false ? 'var(--gl)' : 'var(--w)', borderRadius: 7, border: `1px solid ${col}`, marginBottom: 5 }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 9 }}>
                            <span style={{ flex: 1, fontSize: 13, color: esPat(item) ? '#A3245B' : 'var(--n)' }}>{esPat(item) && '🩺 '}{item.nombre}</span>
                            <span style={{ fontSize: 20, fontWeight: 300, color: v === '' ? 'var(--grl)' : col }}>
                              {v === '' ? '—' : v}
                            </span>
                            <span style={{ fontSize: 12, color: 'var(--grl)' }}>{unidadDe(item).simbolo.trim()}</span>
                          </div>
                          {!sinLimite && <>
                          <input type="range" min={min} max={max} step={item.paso ?? 1}
                            value={v === '' ? String((min + max) / 2) : v}
                            onChange={e => ponValor(e.target.value)}
                            style={{ width: '100%', accentColor: hallazgo === true ? 'var(--red)' : 'var(--g)', cursor: 'pointer' }} />
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                            <span style={{ fontSize: 10, color: 'var(--grl)' }}>{min}</span>
                            <span style={{ flex: 1, textAlign: 'center', fontSize: 10, color: hallazgo === true ? 'var(--red)' : 'var(--grl)' }}>
                              {textoRegla(item)}
                            </span>
                            <span style={{ fontSize: 10, color: 'var(--grl)' }}>{max}</span>
                          </div>
                          </>}
                          {/* Se puede teclear: con la tablet en la mano la barra es cómoda,
                              pero un 10,5 exacto con el dedo no se acierta. */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                            <input type="number" value={v} onChange={e => ponValor(e.target.value)}
                              placeholder="Escribir"
                              style={{ width: 90, fontSize: 12, padding: '5px 7px', border: '1px solid var(--bd)', borderRadius: 5, textAlign: 'center', fontFamily: 'inherit' }} />
                            {v !== '' && (
                              <button onClick={() => ponValor('')}
                                style={{ fontSize: 10, color: 'var(--grl)', background: 'none', border: 'none', cursor: 'pointer' }}>
                                Borrar
                              </button>
                            )}
                          </div>
                          {/* La comparacion con la vez anterior, que es lo que interesa de
                              una medida sin veredicto. Verde si mejora, rojo si empeora,
                              segun hacia donde se dijo en la biblioteca que es mejorar. */}
                          {medir && prev?.valor != null && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 9, padding: '7px 10px', borderRadius: 7, background: 'var(--bl)', fontSize: 12, color: 'var(--gr)' }}>
                              <span>La otra vez{prev.fecha ? ` · ${new Date(prev.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : ''}: <b style={{ color: 'var(--n)' }}>{prev.valor} {unidadDe(item).simbolo.trim()}</b></span>
                              <span style={{ flex: 1 }} />
                              {dif != null && (
                                <span style={{ fontWeight: 600, padding: '2px 9px', borderRadius: 99, fontSize: 12,
                                  background: mejora === null ? 'var(--w)' : mejora ? 'var(--gl)' : 'var(--redl)',
                                  color: mejora === null ? 'var(--gr)' : mejora ? 'var(--gd)' : 'var(--red)',
                                  border: `1px solid ${mejora === null ? 'var(--bd)' : mejora ? 'var(--gm)' : '#E8C4C4'}` }}>
                                  {dif === 0 ? '= igual' : `${dif > 0 ? '▲ +' : '▼ −'}${Math.round(Math.abs(dif) * 100) / 100} ${unidadDe(item).simbolo.trim()} · ${mejora ? 'mejora' : 'empeora'}`}
                                </span>
                              )}
                            </div>
                          )}
                          {/* LA DIFERENCIA CON EL OTRO LADO, si el ítem compara lados. */}
                          {medir && Number(item.asimetria) > 0 && v !== '' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 7, padding: '7px 10px', borderRadius: 7, background: 'var(--bl)', fontSize: 12, color: 'var(--gr)' }}>
                              {asim == null
                                ? <span>Falta medir el otro lado para comparar.</span>
                                : <>
                                  <span>Otro lado: <b style={{ color: 'var(--n)' }}>{vista[ii].otro} {unidadDe(item).simbolo.trim()}</b></span>
                                  <span style={{ flex: 1 }} />
                                  <span style={{ fontWeight: 600, padding: '2px 9px', borderRadius: 99, fontSize: 12,
                                    background: asim.hallazgo ? 'var(--redl)' : 'var(--gl)',
                                    color: asim.hallazgo ? 'var(--red)' : 'var(--gd)',
                                    border: `1px solid ${asim.hallazgo ? '#E8C4C4' : 'var(--gm)'}` }}>
                                    {Math.round(asim.pct)}% de diferencia · {asim.pct === 0 ? 'iguales' : asim.debil ? 'este es el débil' : 'este es el fuerte'}
                                  </span>
                                </>}
                            </div>
                          )}
                          {/* A MANO: positivo o negativo lo decide quien lo mira. Manda sobre
                              la asimetría. Sin marcar, decide la asimetría si la hay, y si no,
                              es solo una medida. Pulsar otra vez lo desmarca. */}
                          {medir && (
                            <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
                              {(['positivo', 'negativo'] as const).map(m => {
                                const on = item.manual === m
                                const rojo = m === 'positivo'
                                return (
                                  <button key={m} type="button" onClick={() => ponCampos({ manual: on ? undefined : m })}
                                    style={{ flex: 1, padding: '7px', borderRadius: 7, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 500,
                                      border: `1.5px solid ${on ? (rojo ? 'var(--red)' : 'var(--g)') : 'var(--bd)'}`,
                                      background: on ? (rojo ? 'var(--redl)' : 'var(--gl)') : 'var(--w)',
                                      color: on ? (rojo ? 'var(--red)' : 'var(--gd)') : 'var(--grl)' }}>
                                    {rojo ? '+ Positivo' : '− Negativo'}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                          {medir && paciente?.id && prev && prev.valor == null && (
                            <div style={{ marginTop: 7, fontSize: 11, color: 'var(--grl)' }}>Primera vez que se mide: la próxima se comparará con esta.</div>
                          )}
                        </div>
                      )
                    }
                    return (
                    <label key={ii} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', background: item.marcado ? 'var(--redl)' : 'var(--w)', borderRadius: 7, border: `1px solid ${item.marcado ? '#F5C8C8' : 'var(--bd)'}`, marginBottom: 5, cursor: 'pointer' }}>
                      <input type="checkbox" checked={!!item.marcado} onChange={e => {
                        const its = [...base]; its[ii] = { ...its[ii], marcado: e.target.checked }
                        actualizar({ items_resultado: its, resultado: resultadoDeTest(test, conOtroLado(its, otrosItems), 'positivo', ctx) })
                      }} style={{ width: 19, height: 19, accentColor: 'var(--red)', cursor: 'pointer', flexShrink: 0 }} />
                      <span style={{ flex: 1, fontSize: 13, color: esPat(item) ? '#A3245B' : 'var(--n)', fontWeight: item.marcado ? 400 : 300 }}>{esPat(item) && '🩺 '}{item.nombre}</span>
                      {mide(item) && item.marcado && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }} onClick={e => e.preventDefault()}>
                          <input type="number" value={valorDe(item)} onChange={e => {
                            const its = [...base]; its[ii] = { ...its[ii], valor: e.target.value }
                            actualizar({ items_resultado: its })
                          }} style={{ width: 62, fontSize: 13, padding: '5px 6px', border: '1px solid var(--red)', borderRadius: 5, background: 'var(--redl)', textAlign: 'center', fontFamily: 'inherit' }} placeholder="0" />
                          <span style={{ fontSize: 12, color: 'var(--red)' }}>{unidadDe(item).simbolo.trim()}</span>
                        </span>
                      )}
                    </label>
                    )
                  })}

                  <div style={{ padding: '9px 12px', borderRadius: 7, background: d.resultado === 'positivo' ? 'var(--redl)' : d.resultado === 'negativo' ? 'var(--gl)' : 'var(--bl)', border: `1px solid ${d.resultado === 'positivo' ? 'var(--red)' : d.resultado === 'negativo' ? 'var(--gm)' : 'var(--bd)'}`, fontSize: 12, fontWeight: 500, color: d.resultado === 'positivo' ? 'var(--red)' : d.resultado === 'negativo' ? 'var(--gd)' : 'var(--grl)', marginTop: 8 }}>
                    {soloMide(vista)
                      ? 'Medición · se guarda el número y se compara con la vez anterior'
                      : <>
                    {d.resultado === 'positivo' ? '+ Positivo' : d.resultado === 'negativo' ? '− Negativo' : 'Marca los ítems observados'}
                    {d.resultado !== 'sin_realizar' && (pendientes.length > 0 ? ' · con mediciones sin hacer' : ' · calculado automáticamente')}
                      </>}
                  </div>

                  {/* UNA BARRA SIN VALOR NO ES UN CERO.
                      `resultadoDeItems` la cuenta como no marcada, así que un test de tres
                      mediciones con una sola hecha decía "− Negativo · calculado
                      automáticamente" habiendo mirado un tercio. El aviso va aquí, que es
                      donde se decide dar el test por bueno. */}
                  {pendientes.length > 0 && d.resultado !== 'sin_realizar' && (
                    <div className="fila-p" style={{ borderLeftColor: '#E0C068', marginTop: 6 }}>
                      <span style={{ fontSize: 12, color: 'var(--gr)' }}>
                        Falta medir <b>{pendientes.join(', ')}</b>. El resultado de arriba solo
                        tiene en cuenta lo que sí has medido.
                      </span>
                    </div>
                  )}

                  {/* "No se lo hice" y "se lo hice y salió limpio" no son lo mismo: lo
                      segundo hay que decirlo a propósito. */}
                  {base.filter((it: any) => it.marcado).length === 0 && !base.some((it: any) => tieneBarra(it)) && (
                    <div onClick={() => actualizar({ resultado: d.resultado === 'negativo' ? 'sin_realizar' : 'negativo' })}
                      style={{ marginTop: 6, padding: '9px 12px', borderRadius: 7, border: `1.5px solid ${d.resultado === 'negativo' ? 'var(--g)' : 'var(--bd)'}`, background: d.resultado === 'negativo' ? 'var(--gl)' : 'var(--w)', cursor: 'pointer', textAlign: 'center', fontSize: 12, fontWeight: 500, color: d.resultado === 'negativo' ? 'var(--gd)' : 'var(--grl)' }}>
                      {d.resultado === 'negativo' ? '✓ Marcado como negativo' : 'Sin hallazgos · marcar como − Negativo'}
                    </div>
                  )}
                </>
              ) : (
                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  {(['positivo', 'negativo'] as const).map(v => (
                    <div key={v} onClick={() => actualizar({ resultado: d.resultado === v ? 'sin_realizar' : v })}
                      style={{ flex: 1, padding: '13px', borderRadius: 'var(--rl)', border: `2px solid ${d.resultado === v ? (v === 'positivo' ? 'var(--red)' : 'var(--g)') : 'var(--bd)'}`, background: d.resultado === v ? (v === 'positivo' ? 'var(--redl)' : 'var(--gl)') : 'var(--w)', cursor: 'pointer', textAlign: 'center' }}>
                      <div style={{ fontSize: 13, fontWeight: 500, color: d.resultado === v ? (v === 'positivo' ? 'var(--red)' : 'var(--gd)') : 'var(--grl)' }}>{v === 'positivo' ? '+ Positivo' : '− Negativo'}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="field" style={{ marginTop: 12 }}>
                <label>Observaciones · {NOMBRE_LADO[ladoActivo] || ladoActivo}</label>
                <textarea className="input" value={d.observaciones || ''} onChange={e => actualizar({ observaciones: e.target.value })} style={{ minHeight: 58, fontSize: 13 }} placeholder="Qué se ha visto, con qué carga, qué le dolía..." />
              </div>
              <div className="field">
                <label>Fecha de revisión</label>
                <input type="date" className="input" value={d.fecha_repeticion || ''} onChange={e => actualizar({ fecha_repeticion: e.target.value })} min={hoyISO()} />
              </div>
            </div>
          </div>
        </div>

        {/* SALIR SIN VEREDICTO NO PUEDE PASAR EN SILENCIO.
            Un test que sale limpio no marca ninguna casilla, así que es facilísimo
            cerrarlo creyendo que quedó registrado cuando en realidad no consta que se
            hiciera. Se sigue sin calcular el negativo solo —"no se lo hice" y "salió
            limpio" no son lo mismo—, pero ahora hay que decir cuál de las dos es. */}
        {ladoActivo && d.resultado === 'sin_realizar' && (
          <div style={{ padding: '10px 16px', borderTop: '1px solid var(--bd)', background: 'var(--ambl)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ flex: 1, minWidth: 200, fontSize: 12, color: '#8A6410' }}>
              Este lado todavía no tiene resultado. Si el test salió limpio, márcalo como negativo:
              si no, no quedará constancia de que se hizo.
            </span>
            <button className="btn btn-s btn-sm" onClick={() => actualizar({ resultado: 'negativo' })}>
              Salió limpio · − Negativo
            </button>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', alignItems: 'center', padding: '12px 16px', borderTop: '1px solid var(--bd)', flexShrink: 0 }}>
          {pie || <button className="btn btn-p" onClick={onCerrar}>Hecho</button>}
        </div>
      </div>
    </div>
  )
}
