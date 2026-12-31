'use client'
// PASO ENTRE PANTALLAS (Manu, 31 dic): cada pantalla de la app entra con un pequeño
// deslizamiento, para que pasar de inicio a cómo estás o al álbum se note vivo.
export default function Plantilla({ children }: { children: React.ReactNode }) {
  return <div className="capp-trans">{children}</div>
}
