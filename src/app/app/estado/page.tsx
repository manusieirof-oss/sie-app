'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Navegacion from '../Navegacion'
import { MeDuele } from '../AvisarApp'
import QR from '../QR'
import Ico from '../Ico'
import Link from 'next/link'
import { ZONAS_CAMARA, esTestCamara } from '../autoTests'

// CUÉNTANOS CÓMO ESTÁS (sql/app-18). Sin hacer hincapié en dolores: lo que nos contó,
// para decir si va mejor, igual o peor (con cuánto y una nota) o que ya no le molesta, y
// marcar una zona nueva en el muñeco 3D. Todo llega a su ficha (Salud · Actualmente).

const COMO: [string, string, string][] = [['mejor', 'M5 12l7-7 7 7M12 5v14', 'Mejor'], ['igual', 'M5 9h14M5 15h14', 'Igual'], ['peor', 'M5 12l7 7 7-7M12 19V5', 'Peor'], ['curada', 'M5 12.5l4.5 4.5L19 7', 'Ya estoy bien']]
const Trazo = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d}/></svg>
const OJO = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z'
const OJO_NO = 'M3 3l18 18M10.6 5.1A9.9 9.9 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.5 4.5-1.2'
const fecha = (f: string) => new Date(f.slice(0, 10) + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
const ladoTxt = (l?: string | null) => l === 'izquierdo' ? ' izquierda' : l === 'derecho' ? ' derecha' : l === 'bilateral' ? ' (las dos)' : ''

function Seguir({ m, onHecho }: { m: any, onHecho: () => void }) {
  const [como, setComo] = useState('')
  const [eva, setEva] = useState<number | null>(m.eva ?? null)
  const [nota, setNota] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [ok, setOk] = useState('')
  async function enviar() {
    setEnviando(true)
    const { data } = await supabase.rpc('app_seguir_molestia', { mid: m.id, como, eva: como === 'curada' ? 0 : eva, nota: nota.trim() })
    setEnviando(false)
    if (data === 'ok') { setOk(como === 'curada' ? '¡Qué bien! Se lo decimos a tu entrenador.' : 'Gracias, ya lo tiene tu entrenador.'); setTimeout(onHecho, 1400) }
  }
  return (
    <div className="capp-estado-mol">
      {/* TRES CÍRCULOS (Manu, 1 ene): ↑ = ↓ y «Ya estoy bien» pequeño arriba a la derecha. */}
      <div className="tit"><b>{m.zona}{ladoTxt(m.lado)}</b>
        {!ok && <button type="button" className={`ya${como === 'curada' ? ' on' : ''}`} onClick={() => setComo(como === 'curada' ? '' : 'curada')}>✓ Ya estoy bien</button>}</div>
      <small>Desde el {fecha(m.desde || new Date().toISOString())}{m.eva != null ? ` · la última vez ${m.eva}/10` : ''}</small>
      {ok ? <p className="ok">✓ {ok}</p> : <>
        <div className="capp-como3">{COMO.filter(([k]) => k !== 'curada').map(([k, , t]) => <button key={k} type="button" aria-label={t} title={t} className={`c-${k}${como === k ? ' on' : ''}`} onClick={() => setComo(como === k ? '' : k)}>{k === 'mejor' ? '↑' : k === 'peor' ? '↓' : '='}</button>)}
          <em>{como === 'mejor' ? 'Mejor' : como === 'igual' ? 'Igual' : como === 'peor' ? 'Peor' : '¿Cómo va hoy?'}</em></div>
        {como && <>
          {como !== 'curada' && <><p style={{ margin: '4px 0' }}>¿Cuánto lo notas ahora? (0-10)</p>
            <div className="capp-avisar-eva">{Array.from({ length: 11 }, (_, n) => <button key={n} type="button" className={eva === n ? 'on' : ''} onClick={() => setEva(n)}>{n}</button>)}</div></>}
          <textarea className="capp-campo" rows={2} value={nota} onChange={e => setNota(e.target.value)} placeholder="Si quieres, cuéntanos algo más…"/>
          <button type="button" className="capp-boton" disabled={enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar'}</button>
        </>}
      </>}
    </div>
  )
}

export default function Estado() {
  const [mols, setMols] = useState<any[] | null>(null)
  const [nueva, setNueva] = useState(false)
  // «ME HA VUELTO»: las molestias que ya tenía curadas (sql/app-38).
  const [vuelve, setVuelve] = useState<null | 'elegir' | { zona: string, lado: string | null }>(null)
  const [pasadas, setPasadas] = useState<any[] | null>(null)
  useEffect(() => { supabase.rpc('app_mis_molestias_pasadas').then(({ data, error }) => { if (!error) setPasadas((data as any[]) || []) }) }, [])
  const cargar = () => supabase.rpc('app_mis_molestias').then(({ data }) => setMols((data as any[]) || []))
  useEffect(() => { cargar() }, [])
  // Lo que sus tests dicen que mejore, sus patologías y operaciones (sql/app-27/28).
  const [salud, setSalud] = useState<any>(null)
  useEffect(() => { supabase.rpc('app_mi_salud').then(({ data, error }) => { if (!error) setSalud(data) }) }, [])
  // LAS CARPETAS: una cosa cada vez.
  // Lo primero, cómo está ahora (Manu, 31 dic): quien menos se maneja ve ya sus problemas.
  const [carpeta, setCarpeta] = useState<'ultimo' | 'mejorar' | 'historial' | 'compartir'>('ultimo')
  const CARPETAS: [typeof carpeta, string][] = [['ultimo', 'Momento actual'], ['mejorar', 'Mejorar'], ['historial', 'Historial'], ['compartir', 'Compartir']]
  return (
    <>
      <main className="capp-col capp-con-nav capp-estado2">
        <div className="carpetas" role="tablist">{CARPETAS.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={carpeta === k} className={carpeta === k ? 'on' : ''} onClick={() => setCarpeta(k)}>{t}</button>)}</div>

        {carpeta === 'ultimo' && (mols === null ? <div className="capp-vacio">Un momento…</div> : <>
          {!nueva && !vuelve && <div className="capp-estado-dos">
            <button type="button" className="capp-boton" onClick={() => setNueva(true)}>+ Algo nuevo</button>
            {pasadas && pasadas.length > 0 && <button type="button" className="capp-boton secundario" onClick={() => setVuelve('elegir')}>↺ Me ha vuelto</button>}
          </div>}
          {nueva && <MeDuele onHecho={() => { cargar(); setTimeout(() => setNueva(false), 1800) }}/>}
          {vuelve === 'elegir' && <section className="capp-vuelve">
            <h3>¿Qué te ha vuelto?</h3>
            <p>Elige la molestia que ya tenías curada.</p>
            {(pasadas || []).map((p, i) => <button key={i} type="button" onClick={() => setVuelve({ zona: p.zona, lado: p.lado })}>
              <b>{p.zona}{p.lado && p.lado !== 'bilateral' ? ` · ${p.lado}` : ''}</b>
              {p.curada && <small>Curada el {new Date(p.curada + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</small>}</button>)}
            <button type="button" className="cancelar" onClick={() => setVuelve(null)}>Cancelar</button>
          </section>}
          {vuelve && vuelve !== 'elegir' && <MeDuele recaida inicial={vuelve} onHecho={() => { cargar(); supabase.rpc('app_mis_molestias_pasadas').then(({ data }) => setPasadas((data as any[]) || [])); setTimeout(() => setVuelve(null), 1800) }}/>}
          {mols.length > 0 ? <><h3>Lo último que nos contaste</h3>{mols.map(m => <Seguir key={m.id} m={m} onHecho={cargar}/>)}</>
            : <p className="vacio">No nos has contado ninguna molestia.</p>}
        </>)}

        {carpeta === 'mejorar' && <Mejorar salud={salud}/>}

        {carpeta === 'historial' && <Historial salud={salud}/>}

        {carpeta === 'compartir' && <Compartir salud={salud}/>}
      </main>
      <Navegacion/>
    </>
  )
}

/* COMPARTIR CON TU SANITARIO: un enlace (y su QR si se tiene delante) para tu fisio, médico
   u otro entrenador. Antes de crearlo eliges qué se ve (apartados y cosas sueltas de tu
   historial) y das tu consentimiento, que queda guardado con la fecha. Cada enlace nuevo
   anula el anterior. Caduca a los 30 días y lo puedes quitar cuando quieras (sql/app-31). */
const OCULTOS_K = 'capp_ocultar'
const leerOcultos = (): string[] => { try { return JSON.parse(localStorage.getItem(OCULTOS_K) || '[]') } catch { return [] } }
const guardarOcultos = (xs: string[]) => { try { localStorage.setItem(OCULTOS_K, JSON.stringify(xs)) } catch {} }
const HIST: [string, string][] = [['patologias', 'Patologías'], ['operaciones', 'Operaciones'], ['medicacion', 'Medicación'], ['alergias', 'Alergias'], ['intolerancias', 'Intolerancias']]

function Compartir({ salud }: { salud: any }) {
  const [c, setC] = useState<any>(undefined)
  const [paso, setPaso] = useState<'ver' | 'elegir'>('ver')
  const [secs, setSecs] = useState<string[]>([])      // apartados que NO se comparten
  const [items, setItems] = useState<string[]>([])    // cosas sueltas que no se comparten
  const [acepto, setAcepto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [verQR, setVerQR] = useState(false)
  const [centro, setCentro] = useState('el centro')
  useEffect(() => {
    supabase.rpc('app_compartir_actual').then(({ data }) => setC(data || null))
    supabase.rpc('app_opciones').then(({ data }) => { if ((data as any)?.centro) setCentro((data as any).centro) })
  }, [])
  const url = c?.token ? `${window.location.origin}/app/ver?t=${c.token}` : ''
  const texto = `Autorizo a ${centro} a mostrar, mediante este enlace, la información que he elegido (resumen de mi entreno, lo que tengo que mejorar y mi historial de salud, salvo lo que he ocultado) a la persona con la que lo comparta. Sé que cualquiera que tenga el enlace podrá verla hasta que caduque (30 días) y que puedo dejar de compartirlo cuando quiera desde la app.`
  const empezar = () => { setSecs([]); setItems(leerOcultos()); setAcepto(false); setPaso('elegir') }
  async function crear() {
    setOcupado(true)
    const { data } = await supabase.rpc('app_compartir_crear', { acepta: `${texto} [${new Date().toLocaleString('es-ES')}]`, ocultar: { secciones: secs, items } })
    setOcupado(false)
    if (data) { setC({ ...(data as any), acepta_el: new Date().toISOString() }); setPaso('ver'); setVerQR(false) }
  }
  async function quitar() { if (!confirm('¿Dejar de compartir? El enlace dejará de funcionar.')) return; await supabase.rpc('app_compartir_quitar'); setC(null) }
  const alterna = (xs: string[], x: string) => xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x]
  if (c === undefined) return <p className="vacio">Un momento…</p>

  if (paso === 'elegir') return <div className="compartir elegir">
    <p className="tit">¿Qué quieres compartir?</p>
    {([['entreno', 'Tu entreno', 'Patrones, músculos y articulaciones que trabajas'], ['mejorar', 'Lo que tienes que mejorar', 'Lo valorado en el centro'], ['historial', 'Tu historial', 'Patologías, operaciones, medicación, alergias…']] as [string, string, string][]).map(([k, t, d]) => (
      <label key={k} className="op"><input type="checkbox" checked={!secs.includes(k)} onChange={() => setSecs(alterna(secs, k))}/><span><b>{t}</b><small>{d}</small></span></label>
    ))}
    {!secs.includes('historial') && HIST.some(([k]) => (salud?.[k] || []).length) && <div className="sueltas">
      <small>Toca el ojo para no compartir algo concreto:</small>
      {HIST.flatMap(([k, t]) => (salud?.[k] || []).map((x: any) => {
        const id = `${k}|${x.nombre}`, oculto = items.includes(id)
        return <button key={id} type="button" className={'suelta' + (oculto ? ' oculto' : '')} onClick={() => setItems(alterna(items, id))}>
          <span className="ojo"><Ico n={oculto ? 'ojo_no' : 'ojo'}/></span><b>{x.nombre}</b><em>{t}</em></button>
      }))}
    </div>}
    <div className="privacidad">
      <b className="conico"><Ico n="privacidad"/> Tu privacidad</b>
      <ul><li>Solo se ve lo que has elegido.</li><li>El enlace caduca a los 30 días.</li><li>Puedes dejar de compartirlo en cualquier momento.</li><li>Responsable de tus datos: {centro}.</li></ul>
      <p className="txt">{texto}</p>
      <label className="acepto"><input type="checkbox" checked={acepto} onChange={e => setAcepto(e.target.checked)}/> Estoy de acuerdo</label>
    </div>
    <div className="botones">
      <button type="button" className="capp-boton secundario" onClick={() => setPaso('ver')}>Cancelar</button>
      <button type="button" className="capp-boton" disabled={!acepto || ocupado || secs.length === 3} onClick={crear}>{ocupado ? 'Creando…' : 'Aceptar y crear enlace'}</button>
    </div>
  </div>

  if (!c) return <div className="compartir">
    <p className="tit">¿Te va a ver otro profesional?</p>
    <p>Crea un enlace y mándaselo a tu fisio, médico o entrenador. Verá un resumen de:</p>
    <ul className="que"><li><b>Tu entreno</b>: qué patrones, músculos y articulaciones trabajas y cómo.</li>
      <li><b>Lo que tienes que mejorar</b>: lo que hemos valorado en el centro.</li>
      <li><b>Tu historial</b>: patologías, operaciones, medicación, alergias…</li></ul>
    <button type="button" className="capp-boton" onClick={empezar}>Elegir qué compartir</button>
  </div>

  return <div className="compartir">
    <p className="tit conico"><Ico n="compartir"/> Tu enlace está listo</p>
    <p className="enlace">{url.replace(/^https?:\/\//, '')}</p>
    <p className="vale">{c.acepta_el ? `Con tu consentimiento del ${fecha(c.acepta_el)} · ` : ''}válido hasta el {fecha(c.caduca)}</p>
    <div className="botones">
      <a className="capp-boton wa" href={`https://wa.me/?text=${encodeURIComponent('Te comparto mi informe de entreno: ' + url)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      {typeof navigator !== 'undefined' && (navigator as any).share
        ? <button type="button" className="capp-boton secundario" onClick={() => (navigator as any).share({ title: 'Mi informe de entreno', text: 'Te comparto mi informe de entreno', url }).catch(() => {})}>Otras apps</button> : null}
      <button type="button" className="capp-boton secundario" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1500) }) }}>{copiado ? '✓ Copiado' : 'Copiar enlace'}</button>
    </div>
    {verQR ? <div className="qr"><QR texto={url} tam={180}/></div>
      : <button type="button" className="verqr" onClick={() => setVerQR(true)}><Ico n="qr"/> Mostrar QR (si lo tienes delante)</button>}
    <button type="button" className="verqr" onClick={empezar}>Cambiar lo que se ve (crea un enlace nuevo)</button>
    <button type="button" className="quitar" onClick={quitar}>Dejar de compartir</button>
  </div>
}

/* LO QUE TIENES QUE MEJORAR: al tocar una, su próxima valoración (si el centro la ha puesto)
   y, más adelante, valorarte tú con la cámara. */
function Mejorar({ salud }: { salud: any }) {
  const [abierta, setAbierta] = useState<number | null>(null)
  const xs: any[] = salud?.mejorar || []
  const auto = <div className="autoval"><b>Autovalórate</b><p>Mide tu movilidad con la cámara y tu fuerza con 6 pruebas. Puedes hacerlo ahora o ponértelo para un día.</p>
    <div className="zonas">{ZONAS_CAMARA.map(z => <Link key={z.test} href={`/app/autovalorar?test=${encodeURIComponent(z.test)}`}><Ico n={z.ico}/>{z.zona}</Link>)}
      <Link href="/app/autovalorar/fuerza"><Ico n="pesas"/>Fuerza</Link></div></div>
  if (!xs.length) return <>{auto}<p className="vacio">Nada pendiente según tus tests.</p></>
  const valDe = (test: string) => (salud?.valoraciones || []).find((v: any) => (v.tests || []).includes(test)) || (salud?.valoraciones || [])[0]
  return <>
    {auto}
    {xs.map((m: any, i: number) => {
      const v = abierta === i ? valDe(m.test) : null
      return <div key={i} className={'fila toca' + (abierta === i ? ' abierta' : '')} onClick={() => setAbierta(abierta === i ? null : i)}>
        <b>{m.texto}{m.lado && m.lado !== 'bilateral' ? ` · ${m.lado}` : ''}</b><small>{m.test || 'Test'} · {fecha(m.fecha)}</small>
        {abierta === i && <div className="mas">
          <p>{v ? <><Ico n="i_calendario"/> Próxima valoración en el centro: <b>{fecha(v.fecha)}</b></> : 'Aún no tienes fecha para volver a valorarlo. Pregúntalo en tu próxima clase.'}</p>
          {esTestCamara(m.test) ? <Link href={`/app/autovalorar?test=${encodeURIComponent(m.test)}`} className="capp-boton conico" onClick={e => e.stopPropagation()}><Ico n="camara"/> Valorarlo ahora con la cámara</Link>
            : <p className="vacio">Este se valora en el centro.</p>}
        </div>}
      </div>
    })}
    <p className="vacio">Lo han dicho tus tests. Lo trabajamos en tus clases.</p>
  </>
}

/* TU HISTORIAL: una carpeta por tipo (se abre al tocarla) y, dentro, cada cosa con sus
   detalles al tocarla. El ojo la marca para NO compartirla cuando mandes tu enlace. */
function Historial({ salud }: { salud: any }) {
  const [abierta, setAbierta] = useState<string | null>(null)
  const [cosa, setCosa] = useState<string | null>(null)
  const [ocultos, setOcultos] = useState<string[]>(() => typeof window === 'undefined' ? [] : leerOcultos())
  const ojo = (id: string) => { const n = ocultos.includes(id) ? ocultos.filter(x => x !== id) : [...ocultos, id]; setOcultos(n); guardarOcultos(n) }
  const det = (k: string, x: any) => [
    x.lado && x.lado !== 'bilateral' ? `Lado: ${x.lado}` : '', x.zona ? `Zona: ${x.zona}` : '', x.estado ? `Estado: ${x.estado}` : '',
    x.fecha ? `Fecha: ${fecha(x.fecha)}` : '', x.frecuencia ? `Cuándo: ${x.frecuencia}` : '', x.nota || '',
  ].filter(Boolean)
  return <div className="archivador">
    {HIST.map(([k, t]) => {
      const xs: any[] = salud?.[k] || []
      return <div key={k} className={'carpeta' + (abierta === k ? ' abierta' : '')}>
        <button type="button" className="tapa" onClick={() => setAbierta(abierta === k ? null : k)}><Ico n="carpeta"/><span>{t}</span><em>{xs.length}</em><i>{abierta === k ? '▴' : '▾'}</i></button>
        {abierta === k && <div className="dentro">
          {!xs.length ? <p className="vacio">No hay nada apuntado.</p> : xs.map((x: any, i: number) => {
            const id = `${k}|${x.nombre}`, d = det(k, x), oc = ocultos.includes(id)
            return <div key={i} className={'cosa' + (oc ? ' oculta' : '')}>
              <div className="lin"><button type="button" className="nom" onClick={() => setCosa(cosa === id ? null : id)}>{x.nombre}{d.length ? <i>{cosa === id ? '▴' : '▾'}</i> : null}</button>
                <button type="button" className="ojo" onClick={() => ojo(id)} aria-label={oc ? 'No se comparte (tocar para compartir)' : 'Se comparte (tocar para no compartir)'}><Ico n={oc ? 'ojo_no' : 'ojo'}/></button></div>
              {cosa === id && d.length > 0 && <ul>{d.map((l, j) => <li key={j}>{l}</li>)}</ul>}
            </div>
          })}
          {xs.length > 0 && <p className="vacio leyenda"><Ico n="ojo"/> se comparte · <Ico n="ojo_no"/> no se comparte</p>}
        </div>}
      </div>
    })}
  </div>
}
