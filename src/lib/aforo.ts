// ---------------------------------------------------------------------------
// EL AFORO DE CADA SALA (Manu, 28 dic): una sala puede ser más grande que otra. En Ajustes ›
// Clínica cada sala lleva su máximo (`clinica_aforo_salas`, {"A":6,"B":4}); la que no lo
// tenga usa el general (`clinica_max_personas_sala`). Quien lee los ajustes llama a
// `ponerAforos` y luego `aforo(sala, general)` da el de cada sala.
// ---------------------------------------------------------------------------
let aforos: Record<string, number> = {}

export function leerAforos(map: Record<string, string | undefined>): Record<string, number> {
  try { const x = JSON.parse(map.clinica_aforo_salas || '{}'); return x && typeof x === 'object' ? x : {} } catch { return {} }
}
export function ponerAforos(map: Record<string, string | undefined>) { aforos = leerAforos(map) }
export function aforo(sala: string | null | undefined, general: number): number {
  const n = Number(aforos[String(sala ?? '')])
  return n > 0 ? n : general
}
