import { redirect } from 'next/navigation'

// RETIRADA (Manu, 24 dic): las herramientas de montaje del catálogo ya no se usan; todo se
// crea y edita dentro de la app. «Limpiar» además podía borrar ejercicios nuevos. Quien
// entre con la dirección guardada vuelve a Ajustes.
export default function Retirada() { redirect('/ajustes') }
