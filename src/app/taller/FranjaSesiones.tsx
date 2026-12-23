'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { aISO, desdeISO, hoyISO } from '@/lib/fechas'
import { useColoresSesion } from '@/lib/coloresSesion'
import { MOTIVOS_CAMBIO } from '@/lib/cambioSesion'
import { ponerEnCita, recolocarCitas } from '@/lib/cambiarCita'
import { seguirAlternando, ordenQueAlterna } from '@/lib/repartir'
import { rutaDeAsignacion } from '@/lib/asignarCita'
import { Ic } from '@/lib/icons'

// ---------------------------------------------------------------------------
// LA FRANJA DE SUS CLASES, EN EL TALLER. La misma tira que «Así quedaría» de la
// programación: una casilla por cita, del color de su sesión, con la inicial y el día.
// Hacia atrás dice qué hizo cada día (o que faltó); hacia delante, qué le toca.
// Tocar una de hoy o de las que vienen pone o cambia su sesión ahí mismo, sin salir
// del taller, con el motivo si ya llevaba otra (como al cambiarla desde la cita).
// Lo pasado no se toca: es lo que hizo.
//
// Quién cambia qué, igual que la Programación de la agenda: el nivel 2 solo la de hoy
// (mover sesiones entre días es planificar); desde el 3, cualquiera de las que vienen.
// ---------------------------------------------------------------------------

type Cita = { id: string, fecha: string, hora: string | null, estado: string | null, sesion_id: string | null, sesNombre: string | null, fija: boolean, estrella?: boolean, valora?: boolean }

async function ponerVacia(citaId: string, sesionId: string) {
  const { data, error } = await supabase.from('citas').update({ sesion_id: sesionId }).eq('id', citaId).select('id')
  if (error) return { ok: false as const, error: error.message }
  if (!data?.length) return { ok: false as const, error: 'la base de datos no ha guardado el cambio (permiso en la tabla de citas)' }
  return { ok: true as const, aviso: undefined as string | undefined }
}

const DIAS_ATRAS = 28, DIAS_ADELANTE = 28
/** El nombre corto para la casilla: sin «Sesión María ·», sin «(4/4)» ni «. Nivel…». */
const corto = (n: string) => n.replace(/\(.*?\)/g, '').split('·').pop()!.split(/\.\s*Nivel/i)[0].trim() || n
const fechaTxt = (f: string) => desdeISO(f).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })

export default function FranjaSesiones({ pacienteId, etiqueta, puedeHoy, puedeTodas, puedeBiblioteca, onCambio }: {
  pacienteId: string
  /** Nombre y hora, para la biblioteca y el calendario. */
  etiqueta: string
  /** Puede cambiar la sesión de hoy (nivel 2). */
  puedeHoy: boolean
  /** Puede cambiar la de cualquier día que viene (planificar, nivel 3). */
  puedeTodas: boolean
  puedeBiblioteca?: boolean
  /** Tras cambiar: el taller vuelve a leer la clase (por si es la de hoy). */
  onCambio?: () => void
}) {
  const router = useRouter()
  const colores = useColoresSesion(pacienteId)
  const [citas, setCitas] = useState<Cita[] | null>(null)
  const [suyas, setSuyas] = useState<{ id: string, nombre: string }[]>([])
  const [error, setError] = useState('')
  const [abierta, setAbierta] = useState<Cita | null>(null)
  const [elegida, setElegida] = useState<{ id: string, nombre: string } | null>(null)
  /** Si al poner otra sesión las siguientes iban alternando: cómo quedarían y si se recolocan. */
  const [alt, setAlt] = useState<{ cambia: Record<string, string>, citas: Cita[], n: number, texto: string, nombre: (id: string) => string } | null>(null)
  const [seguir, setSeguir] = useState(true)
  const [motivo, setMotivo] = useState('')
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  const tira = useRef<HTMLDivElement>(null)
  const hoy = hoyISO()

  async function cargar() {
    const d0 = new Date(), d1 = new Date()
    d0.setDate(d0.getDate() - DIAS_ATRAS); d1.setDate(d1.getDate() + DIAS_ADELANTE)
    const [{ data: cs, error: ec }, { data: ss }] = await Promise.all([
      // `sesiones:sesion_id`: citas tiene más de un enlace a sesiones; sin decir cuál, falla entera.
      supabase.from('citas').select('id,fecha,hora,estado,tipo,sesion_id,sesiones:sesion_id(nombre,fija,estrella)')
        .eq('paciente_id', pacienteId).gte('fecha', aISO(d0)).lte('fecha', aISO(d1)).neq('estado', 'cancelada')
        .order('fecha').order('hora'),
      supabase.from('sesiones').select('id,nombre,finalizada_en').eq('paciente_id', pacienteId).order('created_at', { ascending: false }),
    ])
    if (ec) { setError(ec.message); setCitas([]); return }
    setError('')
    // LAS VALORACIONES TAMBIÉN SALEN (Manu, 23 dic), con su propio aspecto: no llevan sesión.
    setCitas((cs || []).map((c: any) => {
      const s = Array.isArray(c.sesiones) ? c.sesiones[0] : c.sesiones
      const valora = /valora/i.test(c.tipo || '')
      return { id: c.id, fecha: c.fecha, hora: c.hora, estado: c.estado, sesion_id: valora ? null : c.sesion_id, sesNombre: valora ? null : s?.nombre || null, fija: !valora && !!s?.fija, estrella: !valora && !!s?.estrella, valora }
    }))
    setSuyas((ss || []).filter((x: any) => !x.finalizada_en).map((x: any) => ({ id: x.id, nombre: x.nombre })))
  }
  useEffect(() => { setAbierta(null); setCitas(null); cargar() }, [pacienteId]) // eslint-disable-line react-hooks/exhaustive-deps
  // Al abrir, la de hoy a la vista: lo de atrás queda a la izquierda y lo que viene a la derecha.
  useEffect(() => {
    if (!citas || !tira.current) return
    const el = tira.current.querySelector('[data-hoy="1"]') as HTMLElement | null
    if (el) tira.current.scrollLeft = el.offsetLeft - tira.current.clientWidth / 2 + el.clientWidth / 2
  }, [citas])

  const sePuede = (c: Cita) => !c.valora && (c.fecha === hoy ? puedeHoy : c.fecha > hoy && puedeTodas)
  function abrir(c: Cita) {
    if (!sePuede(c)) return
    setAbierta(a => a?.id === c.id ? null : c); setElegida(null); setAlt(null); setSeguir(true); setMotivo(''); setNota('')
  }

  /**
   * SEGUIR ALTERNANDO, como en la Programación de la agenda. Se miran TODAS sus citas
   * por delante (no solo las de la franja): si iban «A, B, A, B» y esta pasa a B, las
   * siguientes siguen desde B. Las de candado y las que llevan otra sesión no se tocan.
   */
  async function alternancia(c: Cita, nueva: { id: string, nombre: string }) {
    const { data } = await supabase.from('citas').select('id,fecha,hora,estado,tipo,sesion_id,sesiones:sesion_id(nombre,fija,estrella)')
      .eq('paciente_id', pacienteId).gte('fecha', c.fecha).not('estado', 'in', '(cancelada,falta)').order('fecha').order('hora')
    const todas: Cita[] = (data || []).filter((x: any) => !/valora/i.test(x.tipo || '')).map((x: any) => {
      const ss = Array.isArray(x.sesiones) ? x.sesiones[0] : x.sesiones
      return { id: x.id, fecha: x.fecha, hora: x.hora, estado: x.estado, sesion_id: x.sesion_id, sesNombre: ss?.nombre || null, fija: !!ss?.fija, estrella: !!ss?.estrella }
    })
    const despues = todas.filter(x => x.id !== c.id && (x.fecha > c.fecha || String(x.hora || '') > String(c.hora || '')))
    const orden = ordenQueAlterna([c, ...despues])
    if (orden.length < 2 || !orden.includes(nueva.id)) return null
    const cambia = seguirAlternando(despues, orden, nueva.id)
    const n = Object.keys(cambia).length
    if (!n) return null
    const nombre = (id: string) => id === nueva.id ? nueva.nombre : suyas.find(x => x.id === id)?.nombre || todas.find(x => x.sesion_id === id)?.sesNombre || 'Sesión'
    return { cambia, citas: despues, n, texto: orden.map(nombre).join(' → '), nombre }
  }
  async function poner(c: Cita, s: { id: string, nombre: string }) {
    // PRIMER TOQUE: si ya llevaba una (el porqué queda escrito) o si las siguientes iban
    // alternando (se ofrece recolocarlas), antes de guardar se pregunta.
    if (!elegida) {
      setGuardando(true)
      const a = await alternancia(c, s)
      setGuardando(false)
      if (c.sesion_id || a) { setElegida(s); setAlt(a); setSeguir(true); return }
    }
    const recolocar = !!alt && seguir
    if ((c.sesion_id || recolocar) && !motivo) return
    if (c.fija && !confirm('Esa cita lleva una sesión con candado (fuerza). ¿Cambiarla igualmente?')) return
    setGuardando(true)
    // Una cita vacía no es un cambio: se pone y ya (como «Elegir de sus sesiones» desde la cita).
    const r = c.sesion_id ? await ponerEnCita(pacienteId, c, s, { motivo, nota: nota || undefined }) : await ponerVacia(c.id, s.id)
    setGuardando(false)
    if (!r.ok) { alert('No se ha podido poner: ' + r.error); return }
    if (r.aviso) alert('Está puesta, pero no se ha podido apuntar el motivo:\n\n' + r.aviso)
    // Y las siguientes, para que sigan alternando desde la nueva.
    if (recolocar && alt) {
      setGuardando(true)
      const r2 = await recolocarCitas(pacienteId, Object.entries(alt.cambia).map(([id, sid]) => ({
        cita: alt.citas.find(x => x.id === id)!, nueva: { id: sid, nombre: alt.nombre(sid) } })), { motivo, nota: nota || undefined })
      setGuardando(false)
      if (!r2.ok) alert('La cita está cambiada, pero no se han podido recolocar las siguientes: ' + r2.error)
    }
    setAbierta(null); setElegida(null); setAlt(null)
    await cargar()
    onCambio?.()
  }
  function irA(destino: 'biblioteca' | 'ficha', c: Cita) {
    router.push(rutaDeAsignacion(destino, { pacienteId, citaId: c.id, etiqueta, volver: '/taller',
      antesId: c.sesion_id || undefined, antesNombre: c.sesNombre || undefined, motivo: motivo || undefined, nota: nota || undefined }))
  }

  if (citas === null) return <div className="fs-caja"><span className="fs-nota">Cargando sus clases…</span><style>{CSS}</style></div>
  if (error) return <div className="fs-caja"><span className="fs-nota" style={{ color: 'var(--red)' }}>No se han podido leer sus clases: {error}</span><style>{CSS}</style></div>
  if (citas.length === 0) return null

  // La leyenda: las sesiones que salen en la franja, con su color y su nombre entero.
  const enTira = Array.from(new Map(citas.filter(c => c.sesion_id).map(c => [c.sesion_id!, c.sesNombre || 'Sesión'])).entries())
  const marca = (id: string) => { const c = citas.find(x => x.sesion_id === id); return c?.fija ? (c.estrella ? 'estrella' : 'candado') : null }
  const faltas = citas.filter(c => c.fecha < hoy && c.estado === 'falta').length
  const nValora = citas.filter(c => c.valora).length

  return (
    <div className="fs-caja">
      <style>{CSS}</style>
      <div className="fs-cab">
        <b>Sus clases</b>
        {enTira.map(([id, n]) => <span key={id} className="fs-ley"><i style={{ background: colores[id] || 'var(--gm)' }}/>{n}{marca(id) && <Ic name={marca(id)!} size={11}/>}</span>)}
        {faltas > 0 && <span className="fs-ley"><i className="fs-hueco"/>{faltas} falta{faltas === 1 ? '' : 's'}</span>}
        {nValora > 0 && <span className="fs-ley"><i className="fs-val-i"/>Valoración</span>}
        <span className="fs-nota">{puedeTodas ? 'Toca hoy o una de las que vienen para poner o cambiar su sesión.' : puedeHoy ? 'Toca la de hoy para poner o cambiar su sesión.' : ''}</span>
      </div>
      <div className="fs-tira" ref={tira}>
        {citas.map((c, i) => {
          const pasada = c.fecha < hoy, falta = c.estado === 'falta', esHoy = c.fecha === hoy
          const col = c.sesion_id ? colores[c.sesion_id] || 'var(--gm)' : null
          const nuevoMes = i > 0 && citas[i - 1].fecha.slice(5, 7) !== c.fecha.slice(5, 7)
          const lleno = !!col && !falta
          return (
            <span key={c.id} className="fs-hueco-c">
              {nuevoMes && <em className="fs-mes">{desdeISO(c.fecha).toLocaleDateString('es-ES', { month: 'short' })}</em>}
              {c.valora ? (
                <span data-hoy={esHoy ? '1' : undefined} className={`fs-cita fs-val ${esHoy ? 'hoy' : ''}`} style={{ opacity: pasada ? .55 : 1 }}
                  title={`${fechaTxt(c.fecha)}${c.hora ? ' · ' + String(c.hora).slice(0, 5) : ''} · valoración${falta ? ' (faltó)' : ''}`}>
                  <span className="fs-dia">{esHoy ? 'hoy' : Number(c.fecha.slice(8))}</span>
                  <Ic name="lista" size={14}/>
                  <b style={{ textDecoration: falta ? 'line-through' : 'none' }}>Valoración</b>
                </span>
              ) : (
              <button type="button" data-hoy={esHoy ? '1' : undefined}
                className={`fs-cita ${esHoy ? 'hoy' : ''} ${abierta?.id === c.id ? 'abierta' : ''} ${sePuede(c) ? 'toca' : ''}`}
                onClick={() => abrir(c)}
                title={`${fechaTxt(c.fecha)}${c.hora ? ' · ' + String(c.hora).slice(0, 5) : ''} · ${falta ? 'faltó' : c.sesNombre || 'sin sesión'}${c.estrella ? ' · estrella' : c.fija ? ' · con candado' : ''}`}
                style={{ background: lleno ? col! : '#fff', borderColor: lleno ? col! : 'var(--bd)', borderStyle: falta || !col ? 'dashed' : 'solid',
                  opacity: pasada ? .55 : 1 }}>
                <span className="fs-dia" style={{ color: lleno ? 'rgba(255,255,255,.92)' : 'var(--grl)' }}>{esHoy ? 'hoy' : Number(c.fecha.slice(8))}</span>
                <b style={{ color: lleno ? '#fff' : 'var(--grl)', textDecoration: falta ? 'line-through' : 'none' }}>
                  {falta ? (c.sesNombre ? corto(c.sesNombre) : 'Faltó') : c.sesNombre ? corto(c.sesNombre) : esHoy ? '＋' : '·'}</b>
                {c.fija && !falta && <i className={`fs-cand ${c.estrella ? 'est' : ''}`} title={c.estrella ? 'Estrella: si falta, pasa a la siguiente clase' : 'Candado: se queda en su día'}><Ic name={c.estrella ? 'estrella' : 'candado'} size={12}/></i>}
              </button>
              )}
            </span>
          )
        })}
      </div>

      {abierta && (
        <div className="fs-menu">
          <div className="fs-menu-t">{abierta.fecha === hoy ? 'Hoy' : fechaTxt(abierta.fecha)}{abierta.hora ? ' · ' + String(abierta.hora).slice(0, 5) : ''}
            <span> · ahora: {abierta.sesNombre || 'sin sesión'}</span>
            <button type="button" className="fs-x" onClick={() => setAbierta(null)} aria-label="Cerrar">✕</button></div>
          {elegida ? <>
            <div className="fs-sub">Poner «{elegida.nombre}»{abierta.sesNombre ? ` en lugar de «${abierta.sesNombre}»` : ''}.</div>
            {alt && (
              <label className="fs-alt">
                <input type="checkbox" checked={seguir} onChange={e => setSeguir(e.target.checked)}/>
                <span>Recolocar las siguientes para seguir alternando ({alt.texto}): cambian {alt.n} cita{alt.n === 1 ? '' : 's'}. Las de candado no se tocan.</span>
              </label>
            )}
            {(abierta.sesion_id || (alt && seguir)) && <>
              <div className="fs-sub">¿Por qué se cambia?</div>
              <div className="fs-chips">{MOTIVOS_CAMBIO.map(m => (
                <button key={m.id} type="button" title={m.ayuda} className={motivo === m.id ? 'on' : ''} onClick={() => setMotivo(m.id)}>{m.nombre}</button>
              ))}</div>
              <input className="input" placeholder="Nota (opcional)" value={nota} onChange={e => setNota(e.target.value)}/>
            </>}
            <div className="fs-pie">
              <button type="button" className="btn btn-t btn-sm" onClick={() => { setElegida(null); setAlt(null); setMotivo('') }}>Atrás</button>
              <button type="button" className="btn btn-p btn-sm" disabled={((!!abierta.sesion_id || (!!alt && seguir)) && !motivo) || guardando} onClick={() => poner(abierta, elegida)}>{guardando ? 'Guardando…' : abierta.sesion_id ? 'Cambiar' : 'Poner'}</button>
            </div>
          </> : <>
            <div className="fs-sub">De sus sesiones</div>
            <div className="fs-chips">
              {suyas.filter(s => s.id !== abierta.sesion_id).map(s => (
                <button key={s.id} type="button" disabled={guardando} onClick={() => poner(abierta, s)}>
                  <i style={{ background: colores[s.id] || 'var(--gm)' }}/>{s.nombre}</button>
              ))}
              {suyas.filter(s => s.id !== abierta.sesion_id).length === 0 && <span className="fs-nota">No tiene otras sesiones.</span>}
            </div>
            {/* La biblioteca y el calendario completo son de quien planifica (como en la agenda). */}
            {puedeTodas && <div className="fs-pie" style={{ justifyContent: 'flex-start' }}>
              {puedeBiblioteca && <button type="button" className="btn btn-s btn-sm" onClick={() => irA('biblioteca', abierta)}><Ic name="biblioteca" size={12}/> De la biblioteca</button>}
              <button type="button" className="btn btn-s btn-sm" onClick={() => irA('ficha', abierta)}><Ic name="calendario" size={12}/> Calendario completo</button>
            </div>}
          </>}
        </div>
      )}
    </div>
  )
}

const CSS = `
  .fs-caja { margin:0 0 12px; display:flex; flex-direction:column; gap:6px }
  .fs-cab { display:flex; align-items:center; gap:10px; flex-wrap:wrap; font-size:12px; color:var(--gr) }
  .fs-cab b { font-size:13px; color:var(--n); font-weight:600 }
  .fs-ley { display:inline-flex; align-items:center; gap:5px }
  .fs-ley i, .fs-chips button i { width:10px; height:10px; border-radius:3px; display:inline-block; flex-shrink:0 }
  .fs-hueco { border:1px dashed var(--grl); background:#fff }
  .fs-nota { font-size:11.5px; color:var(--grl) }
  .fs-tira { display:flex; gap:3px; overflow-x:auto; padding:2px 2px 6px; scroll-behavior:smooth }
  .fs-hueco-c { display:flex; align-items:flex-end; gap:3px; flex-shrink:0 }
  .fs-mes { font-style:normal; font-size:10px; color:var(--grl); text-transform:capitalize; align-self:center; padding:0 4px }
  .fs-cita { position:relative; width:88px; min-height:62px; flex-shrink:0; border:1px solid var(--bd); border-radius:9px; padding:5px 6px 6px; display:flex; flex-direction:column; align-items:center; justify-content:flex-start; gap:2px; font-family:inherit; cursor:default }
  .fs-cita.toca { cursor:pointer }
  .fs-cita.toca:hover { transform:translateY(-1px) }
  .fs-cita.hoy { box-shadow:0 0 0 2px var(--n) }
  .fs-cita.abierta { box-shadow:0 0 0 2px var(--n), 0 4px 12px rgba(38,40,37,.2) }
  .fs-cita b { font-size:11.5px; font-weight:600; line-height:1.15; text-align:center; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; word-break:break-word }
  .fs-cita .fs-dia { font-size:10.5px; font-weight:500 }
  .fs-cand { position:absolute; top:-6px; right:-6px; width:20px; height:20px; border-radius:50%; background:#fff; color:var(--n); display:grid; place-items:center; box-shadow:0 1px 4px rgba(0,0,0,.25); line-height:0 }
  .fs-cand.est { background:#D4A24E; color:#fff }
  .fs-tira { padding-top:8px }
  .fs-ley svg { color:var(--gr) }
  .fs-cita.fs-val { background:repeating-linear-gradient(135deg,#2E3A46 0 8px,#36444F 8px 16px); border-color:#2E3A46; color:#fff }
  .fs-cita.fs-val b, .fs-cita.fs-val .fs-dia { color:#fff }
  .fs-cita.fs-val svg { color:#F2C14E }
  .fs-val-i { background:#2E3A46 !important }
  .fs-menu { background:#fff; border:1px solid var(--bd); border-radius:12px; padding:10px 12px; box-shadow:0 10px 28px rgba(38,40,37,.12); display:flex; flex-direction:column; gap:7px; max-width:620px }
  .fs-menu-t { font-size:13px; font-weight:600; color:var(--n); display:flex; align-items:center; gap:4px }
  .fs-menu-t span { font-weight:400; color:var(--gr) }
  .fs-x { margin-left:auto; width:28px; height:28px; border-radius:50%; border:1px solid var(--bd); background:#fff; cursor:pointer }
  .fs-sub { font-size:11.5px; color:var(--gr) }
  .fs-chips { display:flex; flex-wrap:wrap; gap:5px }
  .fs-chips button { display:inline-flex; align-items:center; gap:6px; font-family:inherit; font-size:12.5px; padding:6px 11px; border-radius:99px; border:1.5px solid var(--bd); background:#fff; cursor:pointer; color:var(--n) }
  .fs-chips button.on { background:var(--g); border-color:var(--g); color:#fff }
  .fs-alt { display:flex; gap:7px; align-items:flex-start; font-size:12px; color:var(--gr); cursor:pointer; line-height:1.4; background:var(--gl); border-radius:8px; padding:7px 9px }
  .fs-pie { display:flex; gap:6px; justify-content:flex-end; flex-wrap:wrap }
`
