// EL PAISAJE DE CADA TRAMO DEL CIRCUITO (sin circuito: el parque). Antes era el fondo del
// inicio; ahora es el escenario de su célula (/app/celula). Colores sin «#» para la URL.
export const PAISAJES = [
  { cielo: ['5FB6E0', '9AD7EE', 'D8F1E4'], suelo: ['9BD39B', '6FB872'], deco: ['🌳', '🌼', '☁️'] },
  { cielo: ['5AAED6', '96D2E6', 'CFEBD8'], suelo: ['7DBE7A', '4E9A56'], deco: ['🌲', '🍄', '🌲'] },
  { cielo: ['7FB9E6', 'B5D8F2', 'E6F0F5'], suelo: ['C4CFD4', '98A9B1'], deco: ['🏔️', '🌨️', '⛰️'] },
  { cielo: ['4FC3EA', '9BE0F2', 'E8F7F7'], suelo: ['F2DFA6', 'E2C47E'], deco: ['🌴', '🐚', '☀️'] },
  { cielo: ['8EAEE3', 'BACDEF', 'E9EEF7'], suelo: ['BFC3CC', '9DA2AE'], deco: ['🏙️', '🚲', '🏢'] },
  { cielo: ['F08F6A', 'F6B992', 'FBE3CC'], suelo: ['9C7B68', '7A5C4C'], deco: ['🌋', '🔥', '🪨'] },
]
export const paisajeDe = (ti: number) => PAISAJES[Math.max(0, Math.min(ti, PAISAJES.length - 1))]
