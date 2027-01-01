import type { Metadata, Viewport } from 'next'
import AvisoMedias from './AvisoMedias'
import { Bricolage_Grotesque, Atkinson_Hyperlegible } from 'next/font/google'
import './app.css'
import Instalar from './Instalar'
import Bienvenida from './Bienvenida'

// LA APP DE CLIENTES. Letra de titulares con carácter (Bricolage) y, para leer, una
// pensada para que se lea bien a cualquier edad y con la vista cansada (Atkinson).
const titulo = Bricolage_Grotesque({ subsets: ['latin'], weight: ['500', '700', '800'], variable: '--f-titulo' })
const texto = Atkinson_Hyperlegible({ subsets: ['latin'], weight: ['400', '700'], variable: '--f-texto' })

export const metadata: Metadata = {
  title: 'Mi entreno',
  // Se instala como una app (icono en el móvil, sin barra del navegador).
  manifest: '/app.webmanifest',
  appleWebApp: { capable: true, title: 'Mi entreno', statusBarStyle: 'default' },
  icons: { apple: '/app-icono-192.png' },
}
export const viewport: Viewport = { themeColor: '#1F4A50', width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover' }

// Modo claro u oscuro (./tema): se pone antes de pintar para que no parpadee.
const SCRIPT_TEMA = "try{document.documentElement.dataset.tema=localStorage.getItem('capp_tema')==='oscuro'?'oscuro':'claro'}catch(e){}"

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div className={`capp ${titulo.variable} ${texto.variable}`}><script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }}/>{children}<Instalar/><Bienvenida/><AvisoMedias/></div>
}
