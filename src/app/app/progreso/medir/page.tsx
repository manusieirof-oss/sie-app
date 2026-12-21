'use client'
import { useEffect } from 'react'

// Se movió a ¿Cómo estás? › Autovalórate › Fuerza (Manu, 21 dic): Progreso es solo para ver datos.
export default function Medir() {
  useEffect(() => { window.location.replace('/app/autovalorar/fuerza' + window.location.search.replace(/[?&]k=[^&]*/, '').replace(/^&/, '?')) }, [])
  return <div className="capp-cargando" aria-busy="true"/>
}
