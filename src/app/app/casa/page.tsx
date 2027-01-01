'use client'
import { leerMedias, vieneAReanudar } from '../entrenoMedias'
import SesionInfo from '../SesionInfo'
import { RETOS_ABIERTOS, tocaReto, type MiReto } from '../retos/datos'
import Entrenando, { type EjEntreno, type Resultado, type SerieHecha } from '../Entrenando'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { rpc, guardado as enMemoria } from '../rapido'
import { animacionDe, resolverEtiquetas } from '@/lib/anim3d/asignar'
import Link from 'next/link'
import Navegacion from '../Navegacion'
import AjustesEntreno from '../AjustesEntreno'
import Ico from '../Ico'
import Servicios from '../Servicios'
import { OCULTAR_SESIONES } from '../activas'
import RegistroHecho from '../RegistroHecho'

// 🏠 EN CASA (sql/app-21). Su semana: clases en el centro y sesiones cortas para casa que
// le pone el equipo. Cada ejercicio con su 3D; apunta cada serie por repeticiones o por
// segundos (como se le puso) y marca «Sesión hecha». Y «Mi casa»: su material, su tiempo
// y cuántas veces a la semana, para que le preparéis lo que le venga bien.

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ll = (x: any) => x !== '' && x != null
const porTiempo = (e: any) => ll(e.tiempo) && !ll(e.reps)
// Lo que lleva una sesión: cada serie, sus repeticiones (unos 3 s cada una) o su tiempo, y 30 s de descanso.
const minutosDe = (partes: any[]) => Math.max(1, Math.round((partes || []).flatMap((p: any) => p.ejercicios || []).reduce((t: number, e: any) => t + (Number(e.series) || 3) * ((porTiempo(e) ? Number(e.tiempo) || 30 : (Number(e.reps) || 10) * 3) + 30), 0) / 60))
const pauta = (e: any) => { const v = porTiempo(e) ? `${e.tiempo} s` : ll(e.reps) ? `${e.reps}` : ''; return [ll(e.series) && v ? `${e.series} × ${v}` : v, ll(e.peso) ? `${e.peso} kg` : ll(e.banda) ? `banda ${String(e.banda).toLowerCase()}` : ''].filter(Boolean).join(' · ') }

export default function EnCasa() {
  const [d, setD] = useState<any>(() => enMemoria('app_mi_casa'))
  const [dia, setDia] = useState(0)                    // 0 = hoy … 6
  const [abierta, setAbierta] = useState<any>(null)    // la sesión que está haciendo
  const [hechas, setHechas] = useState<Record<string, string[]>>({})   // ejercicio → valores de cada serie
  const [guardado, setGuardado] = useState(false)
  const [prefs, setPrefs] = useState(false)
  const [mias, setMias] = useState<any[]>([])
  // Vuelve de «Continuar» (entreno a medias): se abre esa sesión.
  useEffect(() => { const m = leerMedias(); if (!d || abierta || !m || !vieneAReanudar()) return; const s = [...(d.sesiones || []), ...mias].find((x: any) => x.nombre === m.nombre); if (s) setAbierta(s) }, [d, mias]) // eslint-disable-line react-hooks/exhaustive-deps
  const [progSes, setProgSes] = useState<string | null>(null)
  const [infoSes, setInfoSes] = useState<any | null>(null)
  // Se guarda solo al tocar; avisamos con «✓ Guardado» para que se vea.
  const [progOk, setProgOk] = useState<string | null>(null)
  async function programar(s: any, dias: number[], hora: string | null) {
    setMias(l => l.map(x => x.id === s.id ? { ...x, dias, hora } : x))
    const { error } = await supabase.rpc('app_programar_sesion', { sid: s.id, ds: dias, h: hora || '' })
    setProgOk(error ? 'No se ha podido guardar' : '✓ Guardado en tu calendario'); setTimeout(() => setProgOk(null), 2200)
  }
  /* ENTRENAMIENTO EN 4 CARPETAS (maqueta de Manu, 18 dic), como «Cómo estás»: sin «En
     casa» ni «A distancia». Arriba lo de hoy, una vez; debajo Sesiones, Meta, Servicios y
     Ajustes. ?v=meta (o servicios, ajustes) abre directamente esa. */
  const [abre, setAbre] = useState<string | null>(null)
  // ?abre=ajustes (desde «Hazme una sesión»): abre «Ajustar mi entrenamiento».
  useEffect(() => { const m = window.location.search.match(/[?&]abre=(\w+)/); if (m) setAbre(m[1]) }, [])
  type Pest = 'sesiones' | 'meta' | 'servicios' | 'ajustes'
  const [pest, setPest] = useState<Pest>(() => { try { const v = new URLSearchParams(window.location.search).get('v'); return (['meta', 'servicios', 'ajustes'].includes(v || '') ? v : 'sesiones') as Pest } catch { return 'sesiones' } })
  const cargar = () => rpc('app_mi_casa').then(({ data }) => setD(data ?? null))
  useEffect(() => { cargar(); supabase.rpc('app_mis_sesiones').then(({ data }) => setMias((data as any[]) || [])) }, [])
  const cambiarDias = async (s: any, d: number) => {
    const dias = (s.dias || []).includes(d) ? s.dias.filter((x: number) => x !== d) : [...(s.dias || []), d]
    setD((o: any) => ({ ...o, sesiones: o.sesiones.map((x: any) => x.id === s.id ? { ...x, dias } : x) }))
    await supabase.rpc('app_casa_dias', { aid: s.id, dias })
  }
  // Y LA HORA a la que la hará (sale en el inicio, en «Lo siguiente»).
  async function cambiarHora(s: any, hora: string) {
    setD((o: any) => ({ ...o, sesiones: o.sesiones.map((x: any) => x.id === s.id ? { ...x, hora } : x) }))
    await supabase.rpc('app_casa_hora', { aid: s.id, hora })
  }
  const res = useMemo(() => resolverEtiquetas(d?.etiquetas || []), [d])
  const animDe = (e: any) => { try { return e?.anim ? animacionDe(e.anim, res) : null } catch { return null } }

  /* (Los hooks van TODOS antes de los «return» de cargando: con ellos después, al llegar los
     datos React veía más hooks que la vez anterior y saltaba «Algo ha fallado en esta pantalla».) */
  // LO DE LA ÚLTIMA VEZ de cada ejercicio (para rellenar las series al entrenar).
  const [prog] = useState<any>(() => enMemoria('app_mi_progreso'))
  const [ultimo, setUltimo] = useState<Record<string, SerieHecha>>({})
  useEffect(() => {
    const leer = (dp: any) => {
      const u: Record<string, SerieHecha> = {}, f: Record<string, string> = {}
      for (const r of dp?.registros || []) {
        if (f[r.e] && f[r.e] >= r.f) continue
        const s0 = (Array.isArray(r.s) ? r.s : []).find((x: any) => x && (x.reps || x.segundos)); if (!s0) continue
        f[r.e] = r.f; u[r.e] = { reps: Number(s0.reps) || undefined, peso: Number(s0.peso) || undefined, segundos: Number(s0.segundos) || undefined }
      }
      setUltimo(u)
    }
    if (prog) leer(prog)
    rpc('app_mi_progreso').then(({ data }) => { if (data) leer(data) })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (d === undefined) return <div className="capp-cargando" aria-busy="true"/>
  if (d === null) return <div className="capp-centro"><h1>En casa</h1><p>Muy pronto podrás entrenar también en casa.</p><p><a href="/app" style={{ color: 'var(--tinta)', fontWeight: 700 }}>Volver</a></p></div>

  const hoy = new Date(); hoy.setHours(12, 0, 0, 0)
  const semana = Array.from({ length: 7 }, (_, i) => { const f = new Date(hoy); f.setDate(f.getDate() + i); return f })
  const diaSem = (f: Date) => ((f.getDay() + 6) % 7) + 1          // 1 lunes … 7 domingo
  const casaDe = (f: Date) => (d.sesiones || []).filter((s: any) => (s.dias || []).includes(diaSem(f)))
  const citasDe = (f: Date) => (d.citas || []).filter((c: any) => c.fecha === iso(f))
  const hecha = (f: Date, s: any) => (d.hechas || []).some((h: any) => h.fecha === iso(f) && h.sesion_id === s.sesion_id)
  const f = semana[dia]

  /** Guarda la sesión hecha (sql/app-21) y sus repes en la recámara (sql/app-39). */
  async function guardarEntreno(r: Resultado[]): Promise<string | null> {
    const items = r.map(x => ({ ejercicio_id: x.id, hecho: x.hecho, series: x.series }))
    const { data } = await supabase.rpc('app_guardar_casa', { aid: abierta.id, items })
    if (!data) return null
    const rirs = Object.fromEntries(r.filter(x => x.rir != null).map(x => [x.id, x.rir]))
    if (Object.keys(rirs).length) await supabase.rpc('app_entreno_feedback', { eid: data, esf: null, rirs })
    cargar()
    return String(data)
  }

  // ENTRENANDO: un ejercicio cada vez (Entrenando.tsx).
  if (abierta) {
    const ejs: EjEntreno[] = (abierta.partes || []).flatMap((p: any) => p.ejercicios || []).filter((e: any) => e.id).map((e: any) => ({
      id: e.id, nombre: e.nombre, imagen: e.imagen, anim: animDe(e),
      series: Math.max(1, Number(e.series) || 1), reps: porTiempo(e) ? null : Number(e.reps) || null, segundos: porTiempo(e) ? Number(e.tiempo) || 30 : null,
      peso: ll(e.peso) ? Number(e.peso) : null, banda: e.banda || null, prescripcion: { lado: e.lado, regimen: e.regimen, agarre: e.agarre },
    }))
    return <Entrenando nombre={abierta.nombre} ejercicios={ejs} ultimo={ultimo} logo={d.logo ?? null} onTerminar={guardarEntreno} onSalir={() => setAbierta(null)}/>
  }

  // ENTRENAMIENTO (maqueta de Manu y Blanca, 19 dic): la agenda de la semana arriba y dos
  // bloques: «Crea tus entrenamientos» (hacerlo tú) y «Cuenta con un profesional».
  const fila = (k: string, ico: string, t: string, extra?: string) => (
    <button type="button" className={`capp-ent-op ${abre === k ? 'on' : ''}`} onClick={() => setAbre(a => a === k ? null : k)}><i>{ico}</i><span>{t}{extra ? <small> {extra}</small> : null}</span><b>{abre === k ? '▾' : '›'}</b></button>)
  return (
    <>
      <main className="capp-col capp-con-nav capp-ses capp-entreno2">
        <header className="capp-hola capp-ent-cab"><h1>Entrenamiento</h1></header>
        <AgendaSemana d={d} mias={mias} logo={d.logo || null} onEmpezar={(s: any) => { setAbierta(s); setGuardado(false); setHechas({}) }}/>

        <section className="capp-ent-blq pro">
          <h3>Cuenta con un profesional</h3><p>Tu entrenador te prepara el plan y te sigue.</p>
          {!OCULTAR_SESIONES && (d.sesiones || []).length > 0 && <>
            {fila('suyas', '🏋️', 'Las sesiones de tu entrenador', `(${(d.sesiones || []).length})`)}
            {abre === 'suyas' && <div className="capp-ent-dentro">
              {(d.sesiones || []).map((s: any) => (
                <div key={s.id} className="capp-estado-mol">
                  <b>{s.nombre}</b><small><Ico n="i_cronometro"/> unos {minutosDe(s.partes)} min · te la preparó tu entrenador</small>
                  <div className="capp-casa-dias">{DIAS.map((x, i) => <button key={x} type="button" className={(s.dias || []).includes(i + 1) ? 'on' : ''} onClick={() => cambiarDias(s, i + 1)}>{x}</button>)}</div>
                  <label className="capp-casa-hora"><Ico n="hora"/> A qué hora <input type="time" value={s.hora || ''} onChange={e => cambiarHora(s, e.target.value)}/></label>
                  <button type="button" className="capp-boton" onClick={() => { setAbierta(s); setGuardado(false); setHechas({}) }}>Hacerla ahora</button>
                </div>))}
            </div>}
          </>}
          {fila('servicios', '⭐', 'Entrenamiento a distancia y clases')}
          {abre === 'servicios' && <div className="capp-ent-dentro"><Servicios/></div>}
        </section>
        <section className="capp-ent-blq">
          <h3>Crea tus entrenamientos</h3><p>Hazlos tú, a tu ritmo y con tu material.</p>
          {/* CUATRO CUADRADOS (Manu, 21 dic): arriba hazme / crear; abajo mis sesiones / ajustar.
              La meta de la semana sale de aquí (es programación: irá en otro bloque más adelante). */}
          <div className="capp-ent4">
            <Link href="/app/entrenar/hazme"><Ico n="i_brillo"/><b>Hazme una sesión a mi medida</b><small>Con tus ajustes</small></Link>
            <Link href="/app/entrenar/sesion"><Ico n="i_nota"/><b>Crear mi sesión con mis ejercicios</b><small>Tú eliges</small></Link>
            <button type="button" className={abre === 'mias' ? 'on' : ''} onClick={() => setAbre(a => a === 'mias' ? null : 'mias')}><Ico n="i_lista"/><b>Mis sesiones</b><small>{mias.length ? `${mias.length} guardadas` : 'Aún ninguna'}</small></button>
            <button type="button" className={abre === 'ajustes' ? 'on' : ''} onClick={() => setAbre(a => a === 'ajustes' ? null : 'ajustes')}><Ico n="i_medidor"/><b>Ajustar mi entrenamiento</b><small>Tiempo, dificultad y material</small></button>
          </div>
          {abre === 'mias' && <div className="capp-ent-dentro">
            {/* MIS SESIONES, más compactas y cada una con su color (21 dic). */}
            {mias.map((s: any, k: number) => (
              <div key={s.id}>
              {/* MIS SESIONES (22 dic): el nombre; debajo lo justo (min · ejercicios · días); y los botones en fila abajo. */}
              <div className="capp-mia capp-mia3" style={{ borderLeftColor: ['#F2B33D', '#8FC5A6', '#E0894A', '#A9B6D8', '#C792C8'][k % 5] }}>
                <b>{s.nombre}</b>
                <small>{[`${Math.max(1, (s.ejercicios || []).length * 2)} min`, `${(s.ejercicios || []).length} ejercicios`, (s.dias || []).length ? `${(s.dias as number[]).map(x => DIAS[x - 1]).join(' ')}${s.hora ? ` ${s.hora}` : ''}` : null].filter(Boolean).join(' · ')}</small>
                <span className="bots">
                  <button type="button" onClick={() => setInfoSes(s)} aria-label="Información"><Ico n="i_nota"/></button>
                  <button type="button" className={progSes === s.id ? 'on' : ''} onClick={() => setProgSes(progSes === s.id ? null : s.id)} aria-label="Días"><Ico n="i_calendario"/></button>
                  <Link href={`/app/entrenar/sesion?id=${s.id}`} aria-label="Editar" style={{ fontSize: '18px' }}>✎</Link>
                  <Link href={`/app/entrenar/hacer?de=${s.id}`} className="hacer">▶ Hacer</Link>
                </span>
              </div>
              {/* PROGRAMARLA (21 dic): qué días y a qué hora; sale en tu agenda de arriba. */}
              {progSes === s.id && <div className="capp-mia-prog">
                <small>¿Qué días la quieres hacer?</small>
                <div className="capp-casa-dias">{DIAS.map((x, i) => <button key={x} type="button" className={(s.dias || []).includes(i + 1) ? 'on' : ''}
                  onClick={() => programar(s, (s.dias || []).includes(i + 1) ? s.dias.filter((y: number) => y !== i + 1) : [...(s.dias || []), i + 1], s.hora)}>{x}</button>)}</div>
                <label className="capp-casa-hora"><Ico n="hora"/> A qué hora <input type="time" value={s.hora || ''} onChange={e => programar(s, s.dias || [], e.target.value)}/></label>
                <div className="pie"><span>{progOk || 'Se guarda solo. Puedes poner varias sesiones el mismo día.'}</span><button type="button" onClick={() => setProgSes(null)}>Listo</button></div>
              </div>}
              </div>))}
            {infoSes && <SesionInfo s={infoSes} onCerrar={() => setInfoSes(null)}/>}
            {!mias.length && <div className="capp-vacio">Aún no has creado ninguna. Prueba «Hazme una sesión» o crea la tuya.</div>}
          </div>}
          {abre === 'ajustes' && <div className="capp-ent-dentro"><AjustesEntreno/></div>}
        </section>

        <RegistroHecho/>
      </main>
      <Navegacion/>
    </>
  )
}

/* LA AGENDA DE LA SEMANA: los 7 días con lo que tiene (con el logo del centro lo que le
   prepara el centro, ✓ lo hecho). ‹ › para ir de semana en semana y «Ver el mes» para
   verlo en grande. Tocar un día enseña lo de ese día. */
function AgendaSemana({ d, mias = [], logo, onEmpezar }: { d: any, mias?: any[], logo: string | null, onEmpezar: (s: any) => void }) {
  const [agenda, setAgenda] = useState<any[]>(() => enMemoria('app_mi_agenda') || [])
  const [hechos, setHechos] = useState<{ fecha: string, donde: string }[]>([])
  const [off, setOff] = useState(0)
  const [mes, setMes] = useState(false)
  // Su reto (sql/app-84): sus días, dentro de sus semanas.
  const [reto, setReto] = useState<MiReto | null>(null)
  const hoyD = new Date(); hoyD.setHours(12, 0, 0, 0)
  const [sel, setSel] = useState(iso(hoyD))
  useEffect(() => {
    // 3 meses (sql/app-60); si aún no está el SQL, los 14 días de siempre.
    supabase.rpc('app_mi_agenda_larga').then(({ data, error }) => {
      if (!error) setAgenda((data as any[]) || [])
      else rpc('app_mi_agenda').then(({ data: d2, error: e2 }) => { if (!e2) setAgenda((d2 as any[]) || []) })
    })
    supabase.rpc('app_mi_semana').then(({ data, error }) => { if (!error) setHechos(((data as any)?.dias || [])) })
    supabase.rpc('app_mi_reto').then(({ data, error }) => { if (!error) setReto((data as any) || null) })
  }, [])
  const diaSem = (f: Date) => ((f.getDay() + 6) % 7) + 1
  const lunes = new Date(hoyD); lunes.setDate(lunes.getDate() - (diaSem(hoyD) - 1) + off * 7)
  const dias = Array.from({ length: 7 }, (_, k) => { const x = new Date(lunes); x.setDate(x.getDate() + k); return x })
  const deDia = (x: Date) => {
    const f = iso(x)
    const ag = agenda.filter((a: any) => a.fecha === f && !(OCULTAR_SESIONES && a.tipo === 'casa')).map((a: any) => OCULTAR_SESIONES ? { ...a, nombre: null } : a)
    const casa = OCULTAR_SESIONES || ag.some((a: any) => a.tipo === 'casa') || x < hoyD ? [] : (d.sesiones || []).filter((s: any) => (s.dias || []).includes(diaSem(x)))
    // Y las suyas que ha puesto en su calendario (Mis sesiones › 📅).
    const propias = x < hoyD ? [] : mias.filter((s: any) => (s.dias || []).includes(diaSem(x))).sort((a: any, b: any) => (a.hora || '99').localeCompare(b.hora || '99'))
    const conReto = RETOS_ABIERTOS && x >= hoyD && tocaReto(reto, x)
    return { centro: ag.filter((a: any) => a.tipo === 'centro'), casaAg: ag.filter((a: any) => a.tipo === 'casa'), casa, propias, conReto, hecho: hechos.some(h => h.fecha === f) }
  }
  const Marca = () => logo ? <img src={logo} alt="" className="logo"/> : <span className="logo txt">SIE</span>
  const celda = (x: Date, peq = false) => {
    const k = deDia(x), f = iso(x), hay = k.centro.length || k.casaAg.length || k.casa.length || k.propias.length || k.conReto
    return <button key={f} type="button" className={`d ${f === sel ? 'sel' : ''} ${f === iso(hoyD) ? 'hoy' : ''} ${x < hoyD ? 'pasado' : ''}`} onClick={() => { setSel(f); setMes(false) }}>
      {!peq && <small>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][diaSem(x) - 1]}</small>}<b>{x.getDate()}</b>
      <span className="ico">{k.hecho ? <em>✓</em> : hay ? <Marca/> : null}</span></button>
  }
  const xSel = new Date(sel + 'T12:00:00'), kSel = deDia(xSel)
  const tit = mes ? hoyD.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : `${dias[0].getDate()} – ${dias[6].getDate()} ${dias[6].toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}`
  // El mes: de lunes a domingo, con los huecos del principio.
  const pri = new Date(hoyD.getFullYear(), hoyD.getMonth(), 1, 12), ult = new Date(hoyD.getFullYear(), hoyD.getMonth() + 1, 0, 12)
  const celdasMes: (Date | null)[] = [...Array(diaSem(pri) - 1).fill(null), ...Array.from({ length: ult.getDate() }, (_, k) => new Date(hoyD.getFullYear(), hoyD.getMonth(), k + 1, 12))]
  return (
    <section className="capp-agenda7">
      <div className="cab">
        {!mes && <button type="button" onClick={() => setOff(o => o - 1)} aria-label="Semana anterior">‹</button>}
        <b>{tit}</b>
        {!mes && <button type="button" onClick={() => setOff(o => o + 1)} aria-label="Semana siguiente">›</button>}
        <button type="button" className="mes" onClick={() => setMes(m => !m)}>{mes ? 'Ver la semana' : 'Ver el mes'}</button>
      </div>
      {mes ? <div className="rej mesv">{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(l => <small key={l} className="cab-d">{l}</small>)}{celdasMes.map((x, k) => x ? celda(x, true) : <span key={'v' + k}/>)}</div>
        : <div className="rej">{dias.map(x => celda(x))}</div>}
      {/* HOY TE TOCA (Manu, 1 ene): si hoy hay algo, la tarjeta se ve mucho más. */}
      {(() => { const toca = sel === iso(hoyD) && !!(kSel.centro.length || kSel.casaAg.length || kSel.casa.length || kSel.propias.length || kSel.conReto); return (
      <div className={`dia${toca ? ' toca' : ''}`}>
        {toca && <span className="toca-et">{kSel.hecho ? '✓ Hoy ya entrenaste' : 'Hoy te toca entrenar'}</span>}
        {!toca && <small>{sel === iso(hoyD) ? 'Hoy · ' : ''}{xSel.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</small>}
        {kSel.centro.map((c: any, k: number) => <div key={'c' + k} className="it"><Marca/><span><b>Clase en el centro</b><small>{c.hora}{c.nombre ? ` · ${c.nombre}` : ''}</small></span></div>)}
        {[...kSel.casaAg.map((a: any) => (d.sesiones || []).find((s: any) => s.nombre === a.nombre) || a), ...kSel.casa].map((s: any, k: number) => (
          <div key={'k' + k} className="it"><Marca/><span><b>{s.nombre}</b><small>Te la preparó tu entrenador{s.hora ? ` · ${s.hora}` : ''}</small></span>
            {sel === iso(hoyD) && s.partes && <button type="button" onClick={() => onEmpezar(s)}>▶</button>}</div>))}
        {kSel.propias.map((s: any) => <div key={'p' + s.id} className="it"><Ico n="i_lista"/><span><b>{s.nombre}</b><small>Tu sesión{s.hora ? ` · ${s.hora}` : ''}</small></span>
          {sel === iso(hoyD) && <Link href={`/app/entrenar/hacer?de=${s.id}`} className="ir">▶</Link>}</div>)}
        {kSel.conReto && reto && <div className="it"><span aria-hidden style={{ fontSize: 20 }}>🏁</span><span><b>Reto · {reto.reto.titulo}</b><small>{reto.reto.minutos} min{reto.hora ? ` · ${reto.hora}` : ''}</small></span>
          {sel === iso(hoyD) && <Link href="/app/entrenar/hazme?reto=1" className="ir">▶</Link>}</div>}
        {kSel.hecho && !toca && <div className="it"><em className="ok">✓</em><span><b>Entrenaste este día</b></span></div>}
        {!kSel.centro.length && !kSel.casaAg.length && !kSel.casa.length && !kSel.propias.length && !kSel.conReto && !kSel.hecho && <div className="libre">Día libre{sel >= iso(hoyD) ? <> · <Link href="/app/entrenar/hoy"><Ico n="i_rayo"/> Entrena ya</Link></> : null}</div>}
      </div>) })()}
    </section>
  )
}

