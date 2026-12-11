'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import PestanasEntreno from '../PestanasEntreno'
import RegistroHecho from '../RegistroHecho'

// TU CAMINO (sql/app-23): para quien no viene al centro. Al empezar, 3 preguntas; luego su
// nivel de estrellas, la mini sesión de hoy con lo que tiene abierto, sus ejercicios (los de
// más estrellas, con candado) y «¿Te ayudamos?» para hablar con el centro o probar una clase.

const DONDE: [string, string, string][] = [['casa', '🏠', 'En casa'], ['gimnasio', '🏋️', 'Gimnasio'], ['fuera', '🌳', 'Al aire libre']]
const NIVEL: [number, string][] = [[1, 'Empiezo de cero'], [2, 'Algo hago'], [3, 'Bastante']]
const SUELE = ['Sentadillas', 'Flexiones', 'Plancha', 'Dominadas', 'Correr', 'Estiramientos', 'Nada aún']
const estrellas = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n))
// La sesión de hoy: siempre la misma durante el día, distinta cada día.
function deHoy(abiertos: any[], cuantos: number) {
  const dia = new Date().toISOString().slice(0, 10)
  let h = 0; for (const c of dia) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const l = [...abiertos].sort((a, b) => ((parseInt(a.id.slice(0, 8), 16) ^ h) >>> 0) - ((parseInt(b.id.slice(0, 8), 16) ^ h) >>> 0))
  return l.slice(0, cuantos)
}

export default function Camino() {
  const [d, setD] = useState<any>(() => guardado('app_camino'))
  const [opc, setOpc] = useState<any>(() => guardado('app_opciones') ?? null)
  const cargar = () => rpc('app_camino').then(({ data }) => setD(data ?? null))
  useEffect(() => { cargar(); rpc('app_opciones').then(({ data }) => setOpc(data || null)) }, [])
  const abiertos = useMemo(() => (d?.ejercicios || []).filter((e: any) => e.abierto), [d])
  if (d === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (d === null) return <div className="capp-centro"><h1>Tu camino</h1><p>Muy pronto.</p></div>
  if (!d.perfil) return <Empezar onHecho={cargar}/>

  const cuantos = Math.max(3, Math.min(6, Math.round((d.minutos || 8) / 2)))
  const hoy = deHoy(abiertos, cuantos)
  const wa = (txt: string) => opc?.whatsapp ? `https://wa.me/${String(opc.whatsapp).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(txt)}` : null
  const pct = d.nivel >= 5 ? 100 : Math.round(100 * (6 - d.para_subir) / 6)
  return (
    <>
      <main className="capp-col capp-con-nav capp-ses capp-camino">
        <PestanasEntreno/>
        <header className="capp-hola"><small>Tu camino</small><h1>{'⭐'.repeat(d.nivel)} Nivel {d.nivel}</h1></header>
        <div className="capp-camino-niv"><span className="b"><span style={{ width: pct + '%' }}/></span>
          <em>{d.nivel >= 5 ? '¡Nivel máximo!' : `${d.para_subir} ${d.para_subir === 1 ? 'sesión' : 'sesiones'} para el nivel ${d.nivel + 1}`}</em></div>

        <div className="capp-camino-hoy">
          <img src="/app-avatar/celula-mini.png" alt=""/>
          <div><b>Hoy: unos {hoy.length * 2} min</b><small>{hoy.map((e: any) => e.nombre).join(' · ') || 'Aún no hay ejercicios abiertos'}</small></div>
        </div>
        {hoy.length > 0 && <Link className="capp-cita-si" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
          href={`/app/entrenar/hacer?de=hoy&ejs=${hoy.map((e: any) => e.id).join(',')}`}>▶ Empezar</Link>}

        <section className="capp-sec">
          <h3>Tus ejercicios</h3>
          <div className="capp-camino-ejs">{(d.ejercicios || []).slice(0, 60).map((e: any) => (
            <div key={e.id} className={e.abierto ? '' : 'lock'}>
              <span>{e.imagen ? <img src={e.imagen} alt="" loading="lazy"/> : null}</span>{e.nombre}<i>{estrellas(Math.max(e.esf, e.ctrl))}</i>
            </div>))}</div>
          <p className="capp-camino-pista">Haz tus sesiones y se abren los de más estrellas.</p>
        </section>

        <section className="capp-sec">
          <h3>¿Te ayudamos?</h3>
          <div className="capp-estado-mol"><b>💬 Habla con nosotros</b><small>Te preparamos un entreno a tu medida.</small>
            {wa('Hola, uso la app y me gustaría que me preparaseis un entreno') && <a className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 8 }} href={wa('Hola, uso la app y me gustaría que me preparaseis un entreno')!} target="_blank" rel="noreferrer">Escribir al centro</a>}</div>
          <div className="capp-estado-mol"><b>🏢 Prueba una clase</b><small>Ven a conocernos y entrena con nosotros{opc?.centro ? ` en ${opc.centro}` : ''}.</small>
            {wa('Hola, me gustaría probar una clase') && <a className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 8 }} href={wa('Hola, me gustaría probar una clase')!} target="_blank" rel="noreferrer">Pedir cita</a>}</div>
          <div className="capp-estado-mol capp-camino-plus"><b>⭐ Versión completa (de pago)</b>
            <ul><li>Programa hecho por tu entrenador</li><li>Le mandas vídeos y te corrige</li><li>Comentarios y ajustes cada semana</li></ul>
            {wa('Hola, me interesa la versión completa de la app') && <a className="capp-boton" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 8 }} href={wa('Hola, me interesa la versión completa de la app')!} target="_blank" rel="noreferrer">Me interesa</a>}</div>
        </section>
        <RegistroHecho/>
      </main>
      <Navegacion/>
    </>
  )
}

function Empezar({ onHecho }: { onHecho: () => void }) {
  const [donde, setDonde] = useState('')
  const [nivel, setNivel] = useState(0)
  const [suele, setSuele] = useState<string[]>([])
  const [guardando, setGuardando] = useState(false)
  const listo = donde && nivel
  const vamos = async () => { setGuardando(true); await supabase.rpc('app_guardar_perfil_libre', { donde, nivel, suele }); setGuardando(false); onHecho() }
  return (
    <>
      <main className="capp-col capp-con-nav capp-ses">
        <PestanasEntreno/>
        <header className="capp-hola"><small>3 preguntas y tu célula te prepara el camino</small><h1>¡Hola! Empecemos</h1></header>
        <div className="capp-estado-mol"><b>¿Dónde vas a entrenar?</b>
          <div className="capp-camino-donde">{DONDE.map(([k, i, t]) => <button key={k} type="button" className={donde === k ? 'on' : ''} onClick={() => setDonde(k)}><i>{i}</i>{t}</button>)}</div></div>
        <div className="capp-estado-mol"><b>¿Cómo vas de ejercicio?</b>
          <div className="capp-avisar-op">{NIVEL.map(([k, t]) => <button key={k} type="button" className={nivel === k ? 'on' : ''} onClick={() => setNivel(k)}>{t}</button>)}</div></div>
        <div className="capp-estado-mol"><b>¿Qué sueles hacer?</b>
          <div className="capp-avisar-op">{SUELE.map(t => <button key={t} type="button" className={suele.includes(t) ? 'on' : ''} onClick={() => setSuele(suele.includes(t) ? suele.filter(x => x !== t) : [...suele, t])}>{t}</button>)}</div></div>
        <button type="button" className="capp-cita-si" disabled={!listo || guardando} onClick={vamos} style={{ opacity: listo ? 1 : .5 }}>¡Vamos!</button>
      </main>
      <Navegacion/>
    </>
  )
}
