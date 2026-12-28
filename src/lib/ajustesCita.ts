// ---------------------------------------------------------------------------
// LO QUE CAMBIA UN DÍA, SIN TOCAR EL PLAN
//
// Un paciente con dieciséis citas hace ocho sesiones con los mismos objetivos, y
// cada pocas semanas se le cambia un ejercicio o dos —por varianza, o porque así
// se estimula mejor lo que se busca. Eso no es una sesión nueva ni una corrección
// de la vieja: es una desviación de UN DÍA.
//
// Hasta ahora había dos salidas y las dos mentían. Editar la sesión hacía que las
// citas ya hechas dijeran que se hizo algo que no se hizo —la sesión es una fila
// compartida por todas sus citas—; y no tocar nada obligaba a acordarse de memoria.
//
// TRES CAPAS QUE NO SE PISAN:
//
//   sesión  → el plan. Una, y no se mueve.
//   cita    → lo previsto para ese día. Solo la diferencia.
//   registro→ lo que de verdad se hizo. Ya existía, en `registros_ejercicio`.
//
// LA CLAVE ES `parte.ejercicio` por posición y no el `ejercicio_id`, porque el
// mismo ejercicio puede salir dos veces en la misma sesión y habría que decidir
// a cuál de las dos se refiere el ajuste. Si la sesión cambia de estructura, el
// ajuste que apunte a un hueco que ya no existe se ignora: peor sería aplicarlo
// al ejercicio que haya caído en esa posición.
// ---------------------------------------------------------------------------

/** Lo que se puede desviar un día. Todo lo demás es plan y no se toca aquí. */
export const CAMPOS_AJUSTABLES = [
  { id: 'variante',  nombre: 'Variante' },
  { id: 'series',    nombre: 'Series' },
  { id: 'reps',      nombre: 'Reps' },
  { id: 'peso',      nombre: 'Peso' },
  { id: 'tiempo',    nombre: 'Tiempo' },
  { id: 'descanso',  nombre: 'Descanso' },
  { id: 'regimen',   nombre: 'Régimen' },
  { id: 'capacidad', nombre: 'Capacidad' },
  { id: 'nota',      nombre: 'Nota' },
] as const

export type CampoAjustable = typeof CAMPOS_AJUSTABLES[number]['id']
/**
 * `sustituto`: ese dia se hace OTRO ejercicio en ese hueco (material ocupado, la sala
 * no da...). Se guarda aqui y no se toca la sesion: el plan sigue siendo el plan.
 */
export type Sustituto = { ejercicio_id: string, nombre: string, imagen_url?: string | null
  /** Variante de la rueda (lib/rotarVariantes): se queda lo prescrito (intensidad, reps…), no el peso. */
  rotada?: boolean }
export type AjusteEj = Partial<Record<CampoAjustable, string>> & { nombre?: string, sustituto?: Sustituto }
/**
 * EL MÉTODO DE UNA PARTE ESE DÍA (desde la franja de la parte en el taller): el modo,
 * vueltas, pausas y las series de todos sus ejercicios. Va por número de parte.
 */
export type AjusteParte = { modo?: string, vueltas?: string, transicion?: string, descanso?: string, minutos?: string, tipo_tiempo?: string, series?: string, grupos?: string, nombre?: string, propio?: any }
/**
 * `extras`: ejercicios AÑADIDOS solo ese día al final de una parte (la sesión se quedaba
 * corta). Van por número de parte y ya con sus series y reps: el plan no se toca.
 */
export type AjustesCita = { v: 1, ejercicios: Record<string, AjusteEj>, partes?: Record<string, AjusteParte>, extras?: Record<string, any[]>
  /** Vuelta de la rueda de variantes ya calculada para esta cita (lib/rotarVariantes). */
  rotado?: number }

export const clave = (pi: number, ei: number) => `${pi}.${ei}`

const txt = (x: unknown) => String(x ?? '').trim()

/** true si no hay ninguna desviación guardada. */
export function sinAjustes(a?: AjustesCita | null): boolean {
  return !a || ((!a.ejercicios || Object.keys(a.ejercicios).length === 0) && (!a.partes || Object.keys(a.partes).length === 0)
    && (!a.extras || Object.values(a.extras).every(l => !l?.length)))
}

/**
 * La sesión tal como toca ESE día: el plan con las desviaciones puestas.
 *
 * Devuelve una copia. La sesión que llega no se toca nunca, ni siquiera por
 * dentro: es el objeto que otras pantallas están enseñando a la vez.
 */
export function aplicarAjustes(sesion: any, ajustes?: AjustesCita | null): any {
  if (!sesion || sinAjustes(ajustes)) return sesion
  const partes = (sesion.partes || []).map((p0: any, pi: number) => {
    // Primero el método de la parte ese día; luego, encima, lo de cada ejercicio.
    const ap = ajustes!.partes?.[String(pi)]
    const p = ap ? { ...(ap.propio === undefined ? p0 : ap.propio ? { ...p0, propio: ap.propio } : (({ propio, ...r }: any) => r)(p0)),
      ...Object.fromEntries((['modo', 'vueltas', 'transicion', 'descanso', 'minutos', 'tipo_tiempo'] as const).filter(k => ap[k] !== undefined).map(k => [k, ap[k]])),
      ejercicios: (p0.ejercicios || []).map((e: any, i: number) => ({ ...e,
        // `series_hoy`: el taller respeta este número aunque la última vez hiciera otro.
        ...(ap.series ? { series: ap.series, series_hoy: true } : {}),
        // Superseries de ese día: la letra de grupo de cada ejercicio, por orden.
        ...(ap.grupos ? { grupo: ap.grupos[i] || ap.grupos[ap.grupos.length - 1] } : {}) })),
    } : p0
    return {
    ...p,
    ejercicios: (p.ejercicios || []).map((ej: any, ei: number) => {
      const a = (ajustes!.ejercicios || {})[clave(pi, ei)]
      if (!a) return ej
      const copia = { ...ej }
      // Otro ejercicio en ese hueco: lo prescrito era para el de antes (su peso, sus
      // reps, su nota). Se quita ANTES de aplicar los ajustes, para que lo ajustado
      // ese día al sustituto sí se quede.
      if (a.sustituto?.ejercicio_id) {
        // La variante de la rueda sigue con lo prescrito; solo el peso es del otro ejercicio.
        ;(a.sustituto.rotada ? ['peso'] : ['peso', 'reps', 'tiempo', 'capacidad', 'regimen', 'nota', 'objetivos']).forEach(k => { delete copia[k] })
      }
      CAMPOS_AJUSTABLES.forEach(c => {
        if (a[c.id] !== undefined) copia[c.id] = a[c.id]
      })
      if (a.sustituto?.ejercicio_id) {
        copia.ejercicio_id = a.sustituto.ejercicio_id
        copia.nombre = a.sustituto.nombre
        copia.imagen_url = a.sustituto.imagen_url || ''
        copia.variante = ''
        // Lo que habia en el plan, para poder decir "en lugar de".
        copia.sustituye = ej.nombre || ''
        // Y su foto, para enseñar en miniatura de qué se cambió (Manu, 23 dic).
        copia.sustituyeImg = ej.imagen_url || ''
        copia.sustituyeId = ej.ejercicio_id || ''
        if (a.sustituto.rotada) copia.varianteHoy = true
      }
      return copia
    }).concat(((ajustes!.extras || {})[String(pi)] || []).map((x: any) => ({ ...x, extra_hoy: true }))),
  }})
  return { ...sesion, partes }
}

/**
 * Qué cambió entre el plan y lo que se acaba de guardar desde una cita.
 *
 * Solo campos, y solo de ejercicios que siguen en su sitio. Añadir o quitar un
 * ejercicio un día concreto NO es un ajuste: eso es otra sesión, y mezclarlo
 * aquí haría que un ajuste pudiera contradecir al plan en vez de matizarlo.
 */
export function calcularAjustes(base: any, editada: any, previos?: AjustesCita | null): AjustesCita {
  // El método de las partes se cambia desde el taller, no aquí: se conserva tal cual.
  const out: AjustesCita = { v: 1, ejercicios: {}, ...(previos?.partes && Object.keys(previos.partes).length ? { partes: previos.partes } : {}),
    ...(previos?.extras && Object.keys(previos.extras).length ? { extras: previos.extras } : {}) }
  ;(base?.partes || []).forEach((p: any, pi: number) => {
    const pe = editada?.partes?.[pi]
    if (!pe) return
    ;(p.ejercicios || []).forEach((ej: any, ei: number) => {
      const ee = pe.ejercicios?.[ei]
      if (!ee) return
      // Si en esa posición hay otro ejercicio, no es un ajuste: es otra sesión.
      // SALVO que sea la sustitucion que ya se hizo ese dia en el taller: se conserva,
      // si no al tocar el dia desde la ficha se perdia el cambio de ejercicio.
      if (txt(ee.ejercicio_id) !== txt(ej.ejercicio_id)) {
        const prev = previos?.ejercicios?.[clave(pi, ei)]
        if (prev?.sustituto && txt(prev.sustituto.ejercicio_id) === txt(ee.ejercicio_id)) {
          out.ejercicios[clave(pi, ei)] = { nombre: ej.nombre || '', sustituto: prev.sustituto }
        }
        return
      }
      const dif: AjusteEj = {}
      CAMPOS_AJUSTABLES.forEach(c => {
        if (txt(ee[c.id]) !== txt(ej[c.id])) dif[c.id] = txt(ee[c.id])
      })
      if (Object.keys(dif).length > 0) {
        dif.nombre = ej.nombre || ''
        out.ejercicios[clave(pi, ei)] = dif
      }
    })
  })
  return out
}

/**
 * Los cambios en palabras, para el historial: "Press de banca · Bilateral → Unilateral".
 *
 * Se lee contra la sesión base para poder decir de qué a qué. Si el ajuste apunta
 * a un ejercicio que ya no está en esa posición, se usa el nombre que el propio
 * ajuste guardó el día que se hizo: enseñar el de ahora sería contar otra historia.
 */
export function resumenAjustes(base: any, ajustes?: AjustesCita | null) {
  if (sinAjustes(ajustes)) return []
  const nombreCampo = (id: string) => CAMPOS_AJUSTABLES.find(c => c.id === id)?.nombre || id
  const NOMBRE_P: Record<string, string> = { modo: 'Método', vueltas: 'Vueltas', transicion: 'Entre ejercicios', descanso: 'Descanso', minutos: 'Minutos', tipo_tiempo: 'Tipo', series: 'Series', grupos: 'Grupos' }
  const dePartes = Object.entries(ajustes!.partes || {}).map(([k, a]) => {
    const parte = base?.partes?.[Number(k)]
    return {
      clave: 'p' + k,
      nombre: (parte?.nombre || a.nombre || 'Parte') + ' (método)',
      cambios: Object.keys(NOMBRE_P).filter(c => (a as any)[c] !== undefined).map(c => ({
        campo: NOMBRE_P[c],
        de: c === 'series' ? txt(parte?.ejercicios?.[0]?.series)
          : c === 'grupos' ? (parte?.ejercicios || []).map((e: any) => e.grupo || 'A').join('') : txt(parte?.[c]),
        a: txt((a as any)[c]),
      })),
    }
  })
  return [...dePartes, ...Object.entries(ajustes!.ejercicios || {}).map(([k, a]) => {
    const [pi, ei] = k.split('.').map(Number)
    const ej = base?.partes?.[pi]?.ejercicios?.[ei]
    const mismo = ej && txt(ej.nombre) === txt(a.nombre)
    return {
      clave: k,
      nombre: (mismo ? ej.nombre : a.nombre) || 'Ejercicio',
      cambios: CAMPOS_AJUSTABLES
        .filter(c => a[c.id] !== undefined)
        .map(c => ({
          campo: nombreCampo(c.id),
          de: mismo ? txt(ej[c.id]) : '',
          a: txt(a[c.id]),
        })),
    }
  })]
}
