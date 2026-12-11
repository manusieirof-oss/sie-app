// LOS TESTS QUE EL CLIENTE PUEDE HACERSE CON LA CÁMARA (movilidad; ver sql/app-33) y cómo
// se dibuja cada movimiento en el muñeco de Progreso.
export const ZONAS_CAMARA: { test: string, zona: string, ico: string }[] = [
  { test: 'Hombro · movilidad', zona: 'Hombro', ico: 'zona_hombro' },
  { test: 'Cadera · movilidad', zona: 'Cadera', ico: 'zona_cadera' },
  { test: 'Rodilla · movilidad', zona: 'Rodilla', ico: 'zona_rodilla' },
  { test: 'Tobillo · movilidad', zona: 'Tobillo', ico: 'zona_pie' },
  { test: 'Codo · movilidad', zona: 'Codo', ico: 'zona_codo' },
  { test: 'Tronco · movilidad', zona: 'Tronco', ico: 'zona_cuerpo' },
  { test: 'Cervical · movilidad', zona: 'Cuello', ico: 'zona_cuello' },
]
export const esTestCamara = (nombre?: string | null) => ZONAS_CAMARA.some(z => z.test === nombre)
export const zonaDe = (test: string) => ZONAS_CAMARA.find(z => z.test === test)
