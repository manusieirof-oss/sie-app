'use client'
// (31 dic) Sin animación propia: chocaba con el deslizamiento lateral entre pantallas
// (Navegacion), que ya hace entrar cada pantalla desde su lado.
export default function Plantilla({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
