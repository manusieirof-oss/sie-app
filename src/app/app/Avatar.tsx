'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { rpc, guardado } from './rapido'
import { dondeEstoy, PREMIOS, decorQuitado, guardarDecorQuitado } from './circuito'
import { TAPAS, SOBRES } from './album/Decorar'
import { gruposMovs, cambiarMov } from './movimientos'
import { paisajeDe } from './paisajes'

// EL AVATAR: la célula SIE en 3D (public/app-avatar/celula.html), dentro de la app. Se le
// pasa su asistencia del último mes (su ánimo) y, en grande, sus medallas, sus objetivos y
// su ropa. Lo que no ha visto aún (una medalla nueva, un objetivo logrado) sale con su
// ceremonia la primera vez que la abre en grande; se recuerda en este móvil. Si tiene
// clase en unas horas, el ángel y el demonio. Datos: app_avatar() (sql/app-12-…).

const leer = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
const guardar = (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

export default function Avatar({ grande = false, escena = false }: { grande?: boolean, escena?: boolean }) {
  const [src, setSrc] = useState('')
  const [datos, setDatos] = useState<any>(null)
  // Prendas ganadas en el circuito (null = el circuito no está abierto para él: todo libre).
  const [premios, setPremios] = useState<string[] | null>(null)
  const marco = useRef<HTMLIFrameElement>(null)
  // El álbum: para los movimientos de deporte y de celebración (null = sin álbum).
  const [alb, setAlb] = useState<any>(() => guardado('app_album') ?? null)
  useEffect(() => { rpc('app_album').then(({ data }) => setAlb(data ?? null)) }, [])

  useEffect(() => {
    let puesto = false
    const poner = (data: any, c: any) => {
      setPremios(c ? dondeEstoy((c as any).puntos).ganados : null)
      setDatos(data)
      if (puesto) return
      puesto = true
      // El ángel y el demonio solo en grande, y una vez por cita (no cada vez que la abre).
      let cita = grande ? (data.cita || '') : ''
      try { const k = 'capp_dilema_' + new Date().toDateString() + cita; if (cita && localStorage.getItem(k)) cita = ''; else if (cita) localStorage.setItem(k, '1') } catch {}
      // En grande, el escenario del tramo del circuito en que va (antes, el fondo del inicio).
      const pa = paisajeDe(c ? dondeEstoy((c as any).puntos).ti : 0)
      const pais = `&cielo=${pa.cielo.join(',')}&suelo=${pa.suelo.join(',')}&deco=${encodeURIComponent(pa.deco.join(','))}`
      setSrc(`/app-avatar/celula.html?modo=app&pct=${data.pct}${grande ? '&panel=1' + pais + (c ? '&circ=1' : '') : escena ? '&mini=1&escena=1' : '&mini=1'}${cita ? `&cita=${encodeURIComponent(cita)}` : ''}`)
    }
    const a0 = guardado('app_avatar'), c0 = guardado('app_circuito')
    if (a0 && c0 !== undefined) poner(a0, c0)
    rpc('app_avatar').then(async ({ data }) => {
      if (!data) return
      const { data: c } = await rpc('app_circuito')
      poner(data, c)
    })
  }, [grande, escena])

  // DECORACIÓN (en grande): tapa del álbum, sobres y lo del escenario del inicio.
  const leerTxt = (k: string) => { try { return localStorage.getItem(k) || '' } catch { return '' } }
  const decoGrupos = () => {
    const g = premios || [], quitado = decorQuitado()
    return [
      { titulo: 'Tapa del álbum', uno: 'capp_tapa', items: TAPAS.map(t => ({ id: t.id, nombre: t.nombre, muestra: t.color, ganado: !t.id || g.includes(t.id), puesto: leerTxt('capp_tapa') === t.id })) },
      { titulo: 'Tus sobres', uno: 'capp_sobre', items: SOBRES.map(t => ({ id: t.id, nombre: t.nombre, muestra: t.color, ganado: !t.id || g.includes(t.id), puesto: leerTxt('capp_sobre') === t.id })) },
      { titulo: 'Tu escenario del inicio', items: PREMIOS.filter(p => p.tipo === 'decor').map(p => ({ id: p.id, nombre: p.nombre, emoji: p.emoji, img: p.img || null, ganado: g.includes(p.id), puesto: g.includes(p.id) && !quitado.includes(p.id) })) },
    ]
  }
  // El decorado ganado y puesto, para pintarlo en su escenario.
  const decorPuesto = () => { const g = premios || [], q = decorQuitado(); return PREMIOS.filter(p => p.tipo === 'decor' && g.includes(p.id) && !q.includes(p.id)).map(p => ({ emoji: p.emoji, img: p.img || null, sitio: p.sitio })) }
  const mandaDeco = () => {
    marco.current?.contentWindow?.postMessage({ tipo: 'sie-decor-datos', grupos: decoGrupos() }, location.origin)
    marco.current?.contentWindow?.postMessage({ tipo: 'sie-escenario', decor: decorPuesto() }, location.origin)
  }
  const mandaMovs = () => marco.current?.contentWindow?.postMessage({ tipo: 'sie-movs-datos', grupos: gruposMovs(premios, alb) }, location.origin)
  useEffect(() => { if (datos) mandaMovs() }, [alb, premios]) // eslint-disable-line react-hooks/exhaustive-deps

  // La célula avisa cuando está lista: entonces se le mandan sus cosas. Y guarda la ropa.
  useEffect(() => {
    if (!datos) return
    const oir = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== marco.current?.contentWindow) return
      if (e.data?.tipo === 'sie-ropa') guardar('capp_ropa', e.data.equipo)
      if (e.data?.tipo === 'sie-decor') {
        const gr = decoGrupos()[e.data.grupo], id = String(e.data.id ?? '')
        if (gr?.uno) { try { localStorage.setItem(gr.uno, id) } catch {} }
        else if (gr) { const q = decorQuitado(); guardarDecorQuitado(q.includes(id) ? q.filter(x => x !== id) : [...q, id]) }
        mandaDeco(); return
      }
      if (e.data?.tipo === 'sie-ir' && e.data.a === '/app/circuito') { window.location.href = '/app/circuito'; return }
      if (e.data?.tipo === 'sie-mov') { cambiarMov(String(e.data.id || '')); mandaMovs(); return }
      if (e.data?.tipo !== 'sie-listo') return
      mandaMovs()
      const vistasMed: string[] = leer('capp_med_vistas') || [], vistosObj: string[] = leer('capp_obj_vistos') || []
      const meds: string[] = datos.medallas || [], logrados = (datos.objetivos || []).filter((o: any) => o.hecho).map((o: any) => o.nombre)
      marco.current?.contentWindow?.postMessage({
        tipo: 'sie-datos', medallas: meds, objetivos: datos.objetivos || [], ropa: leer('capp_ropa'), premios,
        // Lo nuevo solo se celebra en grande; en la pequeña todo sale ya puesto.
        nuevasMed: grande ? meds.filter(m => !vistasMed.includes(m)) : [],
        nuevosObj: grande ? logrados.filter((n: string) => !vistosObj.includes(n)) : [],
      }, location.origin)
      if (grande) { guardar('capp_med_vistas', meds); guardar('capp_obj_vistos', logrados); mandaDeco() }
    }
    window.addEventListener('message', oir)
    return () => window.removeEventListener('message', oir)
  }, [datos, grande, premios, alb])

  if (!src) return null
  const pct = datos?.pct
  const animo = pct == null ? '' : pct >= 70 ? '¡En forma! Sigue así.' : pct >= 40 ? 'Ni fu ni fa: ven un poco más a clase.' : 'Se ha ido al sofá… ¡vuelve a clase!'
  const novedades = (datos?.medallas || []).filter((m: string) => !(leer('capp_med_vistas') || []).includes(m)).length
    + (datos?.objetivos || []).filter((o: any) => o.hecho && !(leer('capp_obj_vistos') || []).includes(o.nombre)).length
  if (grande) return (
    <section className="capp-avatar grande" aria-label="Tu célula">
      <iframe ref={marco} src={src} title="Tu célula SIE"/>
      <p><b>{pct}%</b> de asistencia este mes. {animo}</p>
    </section>
  )
  // En el escenario del inicio: solo la célula, sin fondo (se puede tocar y girar).
  if (escena) return <iframe ref={marco} src={src} title="Tu célula SIE" className="capp-j-cel"/>
  // En el inicio, pequeña y al final: se toca para verla en grande.
  return (
    <a href="/app/celula" className="capp-avatar-mini" aria-label="Ver tu célula">
      <iframe ref={marco} src={src} title="Tu célula SIE" loading="lazy" tabIndex={-1}/>
      <span><b>Tu célula</b>{pct}% de asistencia este mes. {animo}
        <em>{novedades ? `¡Tiene ${novedades} ${novedades === 1 ? 'novedad' : 'novedades'}! Ábrela` : 'Ver en grande'}</em></span>
    </a>
  )
}
