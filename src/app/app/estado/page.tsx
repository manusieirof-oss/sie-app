'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Navegacion from '../Navegacion'
import { MeDuele } from '../AvisarApp'
import QR from '../QR'

// CUÉNTANOS CÓMO ESTÁS (sql/app-18). Sin hacer hincapié en dolores: lo que nos contó,
// para decir si va mejor, igual o peor (con cuánto y una nota) o que ya no le molesta, y
// marcar una zona nueva en el muñeco 3D. Todo llega a su ficha (Salud · Actualmente).

const COMO: [string, string, string][] = [['mejor', '↑', 'Mejor'], ['igual', '=', 'Igual'], ['peor', '↓', 'Peor'], ['curada', '✓', 'Ya estoy bien']]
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
      <b>{m.zona}{ladoTxt(m.lado)}</b>
      <small>Desde el {fecha(m.desde || new Date().toISOString())}{m.eva != null ? ` · la última vez ${m.eva}/10` : ''}</small>
      {ok ? <p className="ok">✓ {ok}</p> : <>
        <div className="capp-como">{COMO.map(([k, s, t]) => <button key={k} type="button" className={`c-${k}${como === k ? ' on' : ''}`} onClick={() => setComo(como === k ? '' : k)}><b>{s}</b>{t}</button>)}</div>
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
  const cargar = () => supabase.rpc('app_mis_molestias').then(({ data }) => setMols((data as any[]) || []))
  useEffect(() => { cargar() }, [])
  // Lo que sus tests dicen que mejore, sus patologías y operaciones (sql/app-27/28).
  const [salud, setSalud] = useState<any>(null)
  useEffect(() => { supabase.rpc('app_mi_salud').then(({ data, error }) => { if (!error) setSalud(data) }) }, [])
  // LAS CARPETAS: una cosa cada vez.
  const [carpeta, setCarpeta] = useState<'ultimo' | 'mejorar' | 'historial' | 'compartir'>('compartir')
  const CARPETAS: [typeof carpeta, string][] = [['compartir', 'Compartir'], ['ultimo', 'Momento actual'], ['mejorar', 'Mejorar'], ['historial', 'Historial']]
  return (
    <>
      <main className="capp-col capp-con-nav capp-estado2">
        <header className="capp-hola"><h1>¿Cómo estás?</h1></header>
        <div className="carpetas" role="tablist">{CARPETAS.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={carpeta === k} className={carpeta === k ? 'on' : ''} onClick={() => setCarpeta(k)}>{t}</button>)}</div>

        {carpeta === 'ultimo' && (mols === null ? <div className="capp-vacio">Un momento…</div> : <>
          {!nueva ? <button type="button" className="capp-estado-nueva" onClick={() => setNueva(true)}>＋ Contarnos algo nuevo</button>
            : <MeDuele onHecho={() => { cargar(); setTimeout(() => setNueva(false), 1800) }}/>}
          {mols.length > 0 ? <><h3>Lo último que nos contaste</h3>{mols.map(m => <Seguir key={m.id} m={m} onHecho={cargar}/>)}</>
            : <p className="vacio">No nos has contado ninguna molestia.</p>}
        </>)}

        {carpeta === 'mejorar' && <Mejorar salud={salud}/>}

        {carpeta === 'historial' && <Historial salud={salud}/>}

        {carpeta === 'compartir' && <Compartir/>}
      </main>
      <Navegacion/>
    </>
  )
}

/* COMPARTIR CON TU SANITARIO: un enlace y su QR para tu fisio, médico u otro entrenador.
   Ven tu historial, lo que entrenas (patrones, músculos, articulaciones), tu fuerza y tus
   tests. Caduca a los 30 días; lo puedes quitar cuando quieras (sql/app-28). */
function Compartir() {
  const [c, setC] = useState<{ token: string, caduca: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [verQR, setVerQR] = useState(false)
  const url = c ? `${window.location.origin}/app/ver?t=${c.token}` : ''
  async function crear() { setOcupado(true); const { data } = await supabase.rpc('app_compartir_crear'); setOcupado(false); if (data) setC(data as any) }
  async function quitar() { if (!confirm('¿Dejar de compartir? El enlace dejará de funcionar.')) return; await supabase.rpc('app_compartir_quitar'); setC(null) }
  if (!c) return <div className="compartir">
    <p className="tit">¿Te va a ver otro profesional?</p>
    <p>Crea un enlace y mándaselo a tu fisio, médico o entrenador. Verá un resumen de:</p>
    <ul className="que"><li><b>Tu entreno</b>: qué patrones, músculos y articulaciones trabajas y cómo.</li>
      <li><b>Lo que tienes que mejorar</b>: lo que hemos valorado en el centro.</li>
      <li><b>Tu historial</b>: patologías, operaciones y molestias.</li></ul>
    <button type="button" className="capp-boton" disabled={ocupado} onClick={crear}>{ocupado ? 'Creando…' : 'Crear enlace y QR'}</button>
  </div>
  return <div className="compartir">
    <p className="tit">Tu enlace está listo</p>
    <p className="enlace">{url.replace(/^https?:\/\//, '')}</p>
    <p className="vale">Válido hasta el {fecha(c.caduca)}</p>
    <div className="botones">
      {typeof navigator !== 'undefined' && (navigator as any).share
        ? <button type="button" className="capp-boton" onClick={() => (navigator as any).share({ title: 'Mi informe de entreno', url }).catch(() => {})}>Enviar</button>
        : null}
      <button type="button" className="capp-boton secundario" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1500) }) }}>{copiado ? '✓ Copiado' : 'Copiar enlace'}</button>
    </div>
    {verQR ? <div className="qr"><QR texto={url} tam={180}/></div>
      : <button type="button" className="verqr" onClick={() => setVerQR(true)}>Mostrar QR (si lo tienes delante)</button>}
    <button type="button" className="quitar" onClick={quitar}>Dejar de compartir</button>
  </div>
}

/* LO QUE TIENES QUE MEJORAR: al tocar una, su próxima valoración (si el centro la ha puesto)
   y, más adelante, valorarte tú con la cámara. */
function Mejorar({ salud }: { salud: any }) {
  const [abierta, setAbierta] = useState<number | null>(null)
  const xs: any[] = salud?.mejorar || []
  if (!xs.length) return <p className="vacio">Nada pendiente según tus tests.</p>
  const valDe = (test: string) => (salud?.valoraciones || []).find((v: any) => (v.tests || []).includes(test)) || (salud?.valoraciones || [])[0]
  return <>
    {xs.map((m: any, i: number) => {
      const v = abierta === i ? valDe(m.test) : null
      return <div key={i} className={'fila toca' + (abierta === i ? ' abierta' : '')} onClick={() => setAbierta(abierta === i ? null : i)}>
        <b>{m.texto}{m.lado && m.lado !== 'bilateral' ? ` · ${m.lado}` : ''}</b><small>{m.test || 'Test'} · {fecha(m.fecha)}</small>
        {abierta === i && <div className="mas">
          <p>{v ? <>📅 Próxima valoración en el centro: <b>{fecha(v.fecha)}</b></> : 'Aún no tienes fecha para volver a valorarlo. Pregúntalo en tu próxima clase.'}</p>
          <button type="button" className="capp-boton secundario" disabled>Valorarte tú con la cámara · muy pronto</button>
        </div>}
      </div>
    })}
    <p className="vacio">Lo han dicho tus tests. Lo trabajamos en tus clases.</p>
  </>
}

/* TU HISTORIAL, en carpetas: patologías, operaciones, medicación, alergias e intolerancias. */
function Historial({ salud }: { salud: any }) {
  const CARP: [string, string, (x: any) => string, (x: any) => string][] = [
    ['patologias', 'Patologías', x => `${x.nombre}${x.lado && x.lado !== 'bilateral' ? ` · ${x.lado}` : ''}`, x => x.estado || ''],
    ['operaciones', 'Operaciones', x => x.nombre, x => x.fecha ? fecha(x.fecha) : ''],
    ['medicacion', 'Medicación', x => x.nombre, x => x.frecuencia || ''],
    ['alergias', 'Alergias', x => x.nombre, () => ''],
    ['intolerancias', 'Intolerancias', x => x.nombre, () => ''],
  ]
  const [k, setK] = useState('patologias')
  const c = CARP.find(x => x[0] === k)!, xs: any[] = salud?.[k] || []
  return <>
    <div className="subcarpetas">{CARP.map(([id, t]) => <button key={id} type="button" className={k === id ? 'on' : ''} onClick={() => setK(id)}>{t}<em>{(salud?.[id] || []).length}</em></button>)}</div>
    <div className="hoja-carpeta">{xs.length ? xs.map((x: any, i: number) => <div key={i} className="fila"><b>{c[2](x)}</b>{c[3](x) && <small>{c[3](x)}</small>}</div>)
      : <p className="vacio">No hay nada apuntado.</p>}</div>
  </>
}
