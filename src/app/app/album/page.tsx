'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { rpc, guardado } from '../rapido'
import Navegacion from '../Navegacion'
import Ico from '../Ico'
import { Cromo, Sello, nivelDe, siguienteDe, tiempo, fecha, mejoras } from './cromos'
import Carta from './Carta'
import Historia from './Historia'
import SobreAnimado, { TipoSobre, TIPOS_SOBRE } from './SobreAnimado'
import Decorar, { aplicarDecorado } from './Decorar'
import { dondeEstoy } from '../circuito'
import { FUERZAS, EJECUCIONES, principal, fondoDe, elegirFondo } from './cromosFondo'

// EL ÁLBUM DE CROMOS. Una página por zona del cuerpo con los ejercicios que ha hecho en
// clase. Oscuro si nunca lo ha hecho bien; cromo cuando sí, con el color según las veces
// bien hecho (sin color, bronce, plata, oro, diamante); brilla si ha mejorado; lleva el
// sello del centro. Llega con el sobre de los miércoles. Datos: app_album() (sql/app-7-…).

type Filtro = 'todos' | 'favoritos' | 'brillan'
// Un icono para cada página del álbum (por su articulación).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const iconoZona = (z: string) => 'zona_' + (/tobillo|pie/i.test(z) ? 'pie' : /rodilla/i.test(z) ? 'rodilla' : /cadera|pelvis/i.test(z) ? 'cadera' : /hombro/i.test(z) ? 'hombro' : /codo/i.test(z) ? 'codo' : /mu[ñn]eca|mano|dedo/i.test(z) ? 'mano' : /cervical|cuello/i.test(z) ? 'cuello' : /columna|lumbar|dorsal|tor/i.test(z) ? 'columna' : 'cuerpo')

/** Qué le falta para que brille: color, hacerlo bien las veces de su color y mejorar. */
function brilloFalta(c: Cromo, umbral: number) {
  if (umbral < 2) return 'Para que brille, primero tiene que llegar a bronce (2 veces).'
  const falta: string[] = []
  if (c.veces < umbral) falta.push(`hacerlo bien ${umbral - c.veces} ${umbral - c.veces === 1 ? 'vez' : 'veces'} más`)
  if (!c.mejorado) falta.push('mejorar tu primera vez (más carga, repeticiones o tiempo)')
  return `Para que brille te falta ${falta.join(' y ')}.`
}

export default function Album() {
  const [cromos, setCromos] = useState<Cromo[] | null>(() => { const a = guardado('app_album'); return a ? ((a.cromos || []) as Cromo[]).map((c, i) => ({ ...c, numero: i + 1 })) : null })
  const [fuera, setFuera] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [abierto, setAbierto] = useState<Cromo | null>(null)
  // Al abrir un cromo se ve solo el cromo; al tocarlo, sus detalles.
  const [detalle, setDetalle] = useState(false)
  // El sobre de la semana: si hay uno esperando, y cuándo llega el siguiente.
  // UN SOBRE POR TIPO (paso 92): clínica, mi entreno, Entrena ya.
  const tiposDe = (a: any): TipoSobre[] => Array.isArray(a?.sobres) ? a.sobres : a?.sobre === true ? ['clinica'] : []
  const [sobres, setSobres] = useState<TipoSobre[]>(() => tiposDe(guardado('app_album')))
  const sobre = sobres.length > 0
  const [proximo, setProximo] = useState('')
  const [abriendo, setAbriendo] = useState<TipoSobre | null>(null)
  const yaSalto = useRef(false)
  const [sello, setSello] = useState<Sello | undefined>()
  const [fondoSel, setFondoSel] = useState<string | null>(null)
  // Tapas y sobres ganados en el circuito, y la hoja para elegirlos.
  const [ganados, setGanados] = useState<string[] | null>(() => { const c = guardado('app_circuito'); return c ? dondeEstoy(c.puntos).ganados : null })
  const [decorando, setDecorando] = useState(false)
  const [, setVer] = useState(0)
  useEffect(() => {
    rpc('app_circuito').then(({ data }) => { const g = data ? dondeEstoy((data as any).puntos).ganados : []; setGanados(g); aplicarDecorado(g) })
    return () => { try { document.body.dataset.tapa = ''; document.body.dataset.sobre = '' } catch {} }
  }, [])

  async function cargar() {
    const { data: a } = await rpc('app_album')
    if (!a) { setFuera(true); return }   // sin la parte 'album' (aún en pruebas)
    setCromos(((a?.cromos || []) as Cromo[]).map((c, i) => ({ ...c, numero: i + 1 })))
    const pend = tiposDe(a)
    setSobres(pend); setProximo(a?.proximo || ''); setSello(a?.sello || undefined)
    // EL SOBRE, EN GRANDE AL ENTRAR (Manu, 19 dic): ya no salta en el inicio; si hay uno
    // esperando, es lo primero que se ve en el álbum.
    // Solo la primera vez: los demás sobres esperan a que los toque.
    if (pend.length && !yaSalto.current && typeof window !== 'undefined') {
      yaSalto.current = true; setAbriendo(pend[0]); window.history.replaceState(null, '', '/app/album')
    }
  }
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (!data.session) setFuera(true); else cargar() })
  }, [])

  async function favorito(c: Cromo) {
    const { data } = await supabase.rpc('app_favorito', { ej: c.id })
    const f = data === true
    setCromos(cs => (cs || []).map(x => x.id === c.id ? { ...x, favorito: f } : x))
    setAbierto(a => a && a.id === c.id ? { ...a, favorito: f } : a)
  }

  const zonas = useMemo(() => {
    const g: Record<string, Cromo[]> = {}
    ;(cromos || []).filter(c => filtro === 'todos' || (filtro === 'favoritos' ? c.favorito : c.brilla))
      .forEach(c => { (g[c.zona] ||= []).push(c) })
    return Object.entries(g)
  }, [cromos, filtro])

  if (fuera) return <div className="capp-centro"><h1>Tu álbum</h1><p>Muy pronto podrás coleccionar tus ejercicios aquí.</p><p><a href="/app" style={{ color: 'var(--tinta)', fontWeight: 700 }}>Volver al inicio</a></p></div>
  if (!cromos) return <div className="capp-cargando" aria-busy="true"/>

  const tiene = cromos.filter(c => c.veces > 0).length

  return (
    <>
      <main className="capp-col capp-con-nav capp-alb">
        <div className="capp-alb-cab">
          <div className="capp-progreso" aria-label={`${tiene} de ${cromos.length} cromos`}><span style={{ width: `${cromos.length ? tiene / cromos.length * 100 : 0}%` }}/></div>
          <b>{tiene}/{cromos.length}</b>
        </div>

        {sobre ? (
          <div className="capp-sobres-pend">
            <b>{sobres.length === 1 ? '¡Tienes un sobre nuevo!' : `¡Tienes ${sobres.length} sobres nuevos!`}</b>
            <div>{sobres.map(t => (
              <button key={t} type="button" className={`capp-hay-sobre t-${t}`} onClick={() => setAbriendo(t)}>
                <span className="mini-sobre" aria-hidden/><span>{TIPOS_SOBRE[t].corto}</span>
              </button>))}</div>
          </div>
        ) : proximo && (
          <p className="capp-proximo2"><span className="mini-sobre" aria-hidden/>Próximo sobre · {new Date(proximo).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', '')}</p>
        )}

        <div className="capp-filtros" role="group" aria-label="Ver">
          {([['todos', 'todos'], ['favoritos', 'favoritos'], ['brillan', 'brillan']] as [Filtro, string][]).map(([k, t]) => (
            <button key={k} type="button" className={filtro === k ? 'on' : ''} aria-pressed={filtro === k} aria-label={k === 'todos' ? 'Todos' : k === 'favoritos' ? 'Favoritos' : 'Los que brillan'} onClick={() => setFiltro(k)}><Ico n={t}/></button>
          ))}
        </div>

        {cromos.length === 0 && <div className="capp-vacio">{sobre ? 'Abre tu sobre para empezar la colección.' : 'Tu colección empieza con los ejercicios que hagas en clase. Llegan en el sobre de cada miércoles.'}</div>}
        {cromos.length > 0 && zonas.length === 0 && <div className="capp-vacio">
          {filtro === 'favoritos' ? 'Aún no tienes favoritos. Abre un cromo y toca el corazón.' : 'Todavía no tienes cromos que brillen. Brilla cuando, con color, lo haces bien tantas veces como pide su color y has mejorado.'}
        </div>}

        {zonas.length > 0 && <div className="capp-rejilla capp-solo-cromos">
          {zonas.flatMap(([, lista]) => lista).map(c => <Carta key={c.id} c={c} sello={sello} onAbrir={() => { setAbierto(c); setDetalle(false) }}/>)}
        </div>}
      </main>

      {abierto && (() => {
        const sig = siguienteDe(abierto.vistas)
        const nivel = nivelDe(abierto.vistas)
        const marcas = [
          abierto.peso_max != null && ['Carga máxima', `${abierto.peso_max} kg`],
          abierto.reps_max != null && ['Más repeticiones', `${abierto.reps_max}`],
          abierto.seg_max != null && ['Tiempo máximo', tiempo(abierto.seg_max)],
          abierto.metros_max != null && ['Distancia máxima', `${abierto.metros_max} m`],
        ].filter(Boolean) as [string, string][]
        const cerrar = () => { setAbierto(null); setFondoSel(null); setDetalle(false) }
        /* EL CROMO A PANTALLA COMPLETA: se ve solo el cromo (se mueve con el móvil y lleva el
           sello). Al tocarlo se da la vuelta y por detrás están sus datos. */
        return (
          <div className="capp-cromo-velo" onClick={e => { if (e.target === e.currentTarget) cerrar() }} data-sin-deslizar>
            <button type="button" className="cerrar" onClick={cerrar} aria-label="Cerrar">✕</button>
            <div className={'capp-flip' + (detalle ? ' vuelta' : '')}>
              <div className="dentro">
                <div className="cara" onClick={() => setDetalle(true)}><Carta c={abierto} grande sello={sello} fondo={fondoSel}/></div>
                <div className="dorso" role="dialog" aria-label={abierto.nombre}>
                  <div className="cab">
                    <span><small>{abierto.zona}</small><b>{abierto.nombre}</b></span>
                    <button type="button" className={'ic' + (abierto.favorito ? ' on' : '')} onClick={() => favorito(abierto)} aria-label={abierto.favorito ? 'Quitar de favoritos' : 'Añadir a favoritos'}><Ico n="favorito"/></button>
                    <button type="button" className="ic" onClick={() => setDetalle(false)} aria-label="Dar la vuelta"><Ico n="girar"/></button>
                  </div>
                  <div className="datos">
                    <div><b>{abierto.vistas}</b><span>veces</span></div>
                    <div><b>{abierto.veces}</b><span>bien hechas</span></div>
                    {marcas.map(([l, v]) => <div key={l}><b>{v}</b><span>{l.toLowerCase()}</span></div>)}
                    {abierto.primera && <div><b>{new Date(abierto.primera + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' }).replace('.', '')}</b><span>desde</span></div>}
                  </div>
                  {(() => {
                    const base = nivel?.desde || 0
                    if (abierto.veces === 0) return <div className="niv"><span>Por conseguir</span><small>hazlo bien en clase</small></div>
                    if (!sig) return <div className="niv"><span>{nivel?.nombre}</span><small>nivel máximo</small></div>
                    return <div className="niv"><span>{nivel?.nombre}</span><div className="b"><i style={{ width: `${Math.round((100 * (abierto.vistas - base)) / Math.max(1, sig.desde - base))}%` }}/></div><small>{sig.nombre} · {sig.desde - abierto.vistas}</small></div>
                  })()}
                  {abierto.vistas > 0 && detalle && <Historia id={abierto.id} compacta/>}
                  {abierto.veces > 0 && Object.keys(abierto.fuerzas || {}).length > 0 && (() => {
                    const tot = Object.values(abierto.fuerzas || {}).reduce((s, n) => s + n, 0), actual = fondoSel || fondoDe(abierto)
                    return <div className="rep">
                      {FUERZAS.filter(f => abierto.fuerzas?.[f.id]).map(f => <div key={f.id} className="r"><span>{f.nombre}</span><div className="b"><i style={{ width: `${(100 * abierto.fuerzas![f.id]) / tot}%`, background: f.color }}/></div><em>{abierto.fuerzas![f.id]}</em></div>)}
                      {Object.keys(abierto.fuerzas || {}).length > 1 && <div className="capp-fondos">{FUERZAS.filter(f => abierto.fuerzas?.[f.id]).map(f =>
                        <button key={f.id} type="button" title={`Fondo: ${f.nombre}`} className={`f-${f.id}${actual === f.id ? ' on' : ''}`}
                          onClick={() => { elegirFondo(abierto.id, f.id); setFondoSel(f.id) }}><i className="patron"/></button>)}</div>}
                    </div>
                  })()}
                  {abierto.brilla && <p className="brilla">✦ Brilla · {mejoras(abierto).join(' · ')}</p>}
                </div>
              </div>
            </div>
            {!detalle && <p className="toca">Toca el cromo para darle la vuelta</p>}
          </div>
        )
      })()}
      {decorando && ganados && <div className="capp-velo" onClick={e => { if (e.target === e.currentTarget) setDecorando(false) }}>
        <div className="capp-hoja" role="dialog" aria-label="Decora tu álbum">
          <button type="button" className="cerrar" onClick={() => setDecorando(false)} aria-label="Cerrar">✕</button>
          <Decorar ganados={ganados} onCambio={() => setVer(v => v + 1)}/>
        </div>
      </div>}
      {abriendo && <SobreAnimado key={abriendo} tipo={abriendo} sello={sello} onFin={() => { setAbriendo(null); cargar() }}/>}
      <Navegacion/>
    </>
  )
}
