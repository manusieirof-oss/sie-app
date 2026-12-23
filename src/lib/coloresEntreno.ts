/* UN COLOR PARA CADA COSA, SIN REPETIR (Manu, 22 dic): estímulo, ejecución y lado. Los
   mismos en «Crear mi sesión» y en las gráficas de Progreso. */
export const COLORES: Record<string, string> = {
  // Tipo de fuerza (parte principal)
  'Fuerza máxima': '#BE0032', Explosiva: '#F38400', Hipertrofia: '#F3C300', 'Fuerza-resistencia': '#008856', Resistencia: '#0067A5',
  // Estímulo del calentamiento
  Movilidad: '#8DB600', 'Control motor / activación': '#F99379', 'Equilibrio / propiocepción': '#B3446C', Respiración: '#2E8B8B',
  // Método de estiramiento (vuelta a la calma)
  Estiramiento: '#C8A2C8', 'Liberación / masaje': '#F4C2C2',
  Estático: '#654522', Dinámico: '#DCD300', 'Isométrico (FNP)': '#5F9EA0', Balístico: '#F6A600',
  // Ejecución
  Concéntrico: '#E68FAC', Excéntrico: '#875692', Isométrico: '#A1CAF1', Explosivo: '#E25822', Pliométrico: '#882D17',
  // Lado
  Bilateral: '#848482', Unilateral: '#C2B280', Alterno: '#604E97',
  // Otras de las gráficas
  Fuerza: '#FF6F61', Aeróbico: '#20B2AA', Estiramientos: '#C8A2C8', Masaje: '#F4C2C2',
}
/** Letra blanca sobre los colores oscuros, oscura sobre los claros. */
export function letraSobre(c: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return '#173B40'
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150 ? '#fff' : '#173B40'
}
