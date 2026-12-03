// ---------------------------------------------------------------------------
// LA SESIÓN A MEDIAS QUE PASA DE UNA VISTA A OTRA. Las formas de hacer sesiones (mapa de
// calor, torno y lista) son la misma sesión vista de otra manera: al pasar de una a otra
// se lleva lo hecho. Se guarda en este navegador (sessionStorage) hasta que la otra
// vista la recoge; nada va a la base hasta que se guarda como suya.
// ---------------------------------------------------------------------------
export type ParteBorrador = { nombre: string, orden: number, base?: any, ejercicios: any[] }
// `sesionId`: si se empezó editando una sesión que ya existe, para guardarla encima y no duplicarla.
export type SesionBorrador = { key: string, nombre: string, partes: ParteBorrador[], sesionId?: string | null }

/** Del borrador a partes como se guardan (para la hoja). */
export const deBorrador = (partes: ParteBorrador[]) => (partes || []).map(p => ({ ...(p.base || {}), nombre: p.nombre, ejercicios: p.ejercicios || [] }))

const clave = (pid: string) => `sie-borrador-sesion-${pid}`

/** Las partes de una sesión (como se guardan) a partes del borrador. */
export const aBorrador = (partes: any[]): ParteBorrador[] => (partes || []).map((p: any, i: number) => {
  const { ejercicios, nombre, ...base } = p || {}
  return { nombre: nombre || `Parte ${i + 1}`, orden: i, base, ejercicios: ejercicios || [] }
})

export function dejarBorrador(pid: string, sesiones: SesionBorrador[]) {
  try { sessionStorage.setItem(clave(pid), JSON.stringify(sesiones)) } catch { /* sin almacenamiento: se empieza vacío */ }
}
/** Lo recoge y lo quita (para que no vuelva a salir al entrar otra vez). */
export function recogerBorrador(pid: string): SesionBorrador[] | null {
  try {
    const t = sessionStorage.getItem(clave(pid)); if (!t) return null
    sessionStorage.removeItem(clave(pid))
    const l = JSON.parse(t); return Array.isArray(l) && l.length ? l : null
  } catch { return null }
}
