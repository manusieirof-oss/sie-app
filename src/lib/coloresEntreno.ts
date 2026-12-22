/* UN COLOR PARA CADA COSA, SIN REPETIR (Manu, 22 dic): estímulo, ejecución y lado. Los
   mismos en «Crear mi sesión» y en las gráficas de Progreso. */
export const COLORES: Record<string, string> = {
  // Estímulo (tipo de fuerza)
  'Fuerza máxima': '#FF4D4F', Potencia: '#FF922B', Hipertrofia: '#FCC419', 'Fuerza-resistencia': '#51CF66', Resistencia: '#339AF0',
  // Otras capacidades de las gráficas
  Fuerza: '#E64980', Aeróbico: '#0CA678', Movilidad: '#C0EB75', Estiramientos: '#D0BFFF', Masaje: '#FCC2D7',
  // Ejecución
  Concéntrico: '#F783AC', Excéntrico: '#845EF7', Isométrico: '#22B8CF', Explosivo: '#A9E34B', Pliométrico: '#C08457',
  // Lado
  Bilateral: '#ADB5BD', Unilateral: '#FFD8A8', Alterno: '#BAC8FF',
}
/** Letra blanca sobre los colores oscuros, oscura sobre los claros. */
export function letraSobre(c: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return '#173B40'
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150 ? '#fff' : '#173B40'
}
