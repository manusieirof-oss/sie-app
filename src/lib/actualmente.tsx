'use client'
import { COLOR_MOMENTO } from './momento'
import { LBL_ALERTA } from './alertas'

// ---------------------------------------------------------------------------
// «ACTUALMENTE»: lo que le pasa ahora y CAMBIA SU ENTRENO (dolor de hombro, viene de un
// esguince, hoy no puede saltar). Antes había dos cosas parecidas, el «momento» y las
// «alertas»; ahora es una sola (la tabla de alertas) con el nombre que usa el equipo.
// No es para consultas médicas ni recados: solo lo que adapta la sesión.
// Se ve con el dorado del antiguo momento y con una franja de cuánto tiempo lleva así.
// ---------------------------------------------------------------------------

/** Los tipos que se pueden poner ahora. Los antiguos (cita médica, duda…) se siguen viendo hasta cerrarlos. */
export const TIPOS_ACTUALMENTE: [string, string][] = [['dolor', 'Dolor / molestia'], ['lesion', 'Lesión'], ['otro', 'Otro que afecta al entreno']]

const DIA = 864e5
const ms = (f: string) => new Date(String(f).slice(0, 10) + 'T12:00:00').getTime()
const hoyMs = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.getTime() }

/** «lleva 5 días», «lleva 3 semanas», «lleva 2 meses». */
export function llevaTexto(desde?: string | null) {
  if (!desde) return ''
  const d = Math.max(0, Math.round((hoyMs() - ms(desde)) / DIA))
  if (d === 0) return 'desde hoy'
  if (d < 14) return `lleva ${d} día${d === 1 ? '' : 's'}`
  if (d < 60) return `lleva ${Math.round(d / 7)} semanas`
  return `lleva ${Math.round(d / 30.4)} meses`
}

const LADO_TXT: Record<string, string> = { izquierdo: 'izquierdo', derecho: 'derecho', bilateral: 'los dos lados' }
/** «Dolor lateral de hombro · derecho»: el nombre (de la biblioteca) y su lado si lo tiene. */
export const textoActualmente = (a: any) => {
  if (esDeApp(a)) return limpiarApp(a?.descripcion) + ' · 📱 desde la app'
  const n = (a?.descripcion || '').trim() || LBL_ALERTA[a?.tipo] || a?.tipo || ''
  return a?.lado ? `${n} · ${LADO_TXT[a.lado] || a.lado}` : n
}
/** LO QUE EL CLIENTE AVISA DESDE SU APP (sql/app-17): «Desde la app · Rodilla izquierdo · 6/10 · …».
 *  Sale igual que lo que apuntamos nosotros, con «📱 desde la app» para saber de dónde viene. */
export const esDeApp = (x: any) => /^Desde la app ·/.test(String(x?.descripcion || x?.observaciones || '').trim())
export const limpiarApp = (t: any) => String(t || '').trim().replace(/^Desde la app · /, '')

/** LA FRANJA: cuánto lleva así. Con fecha prevista de fin, hasta dónde va; sin ella, solo lo que lleva. */
export function FranjaActualmente({ a, ancho = 260, claro = false }: { a: any, ancho?: number, claro?: boolean }) {
  if (!a?.fecha_inicio) return null
  const ini = ms(a.fecha_inicio), hoy = hoyMs()
  const fin = a.fecha_fin_prevista ? ms(a.fecha_fin_prevista) : null
  // Sin fin: la franja se llena según lo que lleva (a los 3 meses, llena).
  const pct = fin && fin > ini ? Math.min(100, (hoy - ini) / (fin - ini) * 100) : Math.min(100, (hoy - ini) / (90 * DIA) * 100)
  const quedan = fin ? Math.ceil((fin - hoy) / (7 * DIA)) : null
  const col = claro ? '#F3DFA6' : COLOR_MOMENTO.texto
  return (
    <div style={{ maxWidth: ancho }}>
      <div style={{ height: 5, borderRadius: 3, background: claro ? 'rgba(243,223,166,.25)' : '#F1E8D0' }}>
        <div style={{ height: '100%', width: `${Math.max(4, pct)}%`, borderRadius: 3, background: claro ? '#F3DFA6' : COLOR_MOMENTO.raya }}/>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: col, marginTop: 2, gap: 8 }}>
        <span>{llevaTexto(a.fecha_inicio)}</span>
        {quedan != null && <span>{quedan > 0 ? `quedan ${quedan} sem.` : 'ya debería haber pasado'}</span>}
      </div>
    </div>
  )
}

/** Para el triangulito de la agenda: «Actualmente: Dolor lateral de hombro · derecho (lleva 3 semanas)». */
export function tituloActualmente(alertas: any[], pid: string) {
  const suyas = (alertas || []).filter(a => a.paciente_id === pid && a.activa !== false)
  if (!suyas.length) return ''
  return 'Actualmente: ' + suyas.map(a => `${textoActualmente(a)}${a.fecha_inicio ? ` (${llevaTexto(a.fecha_inicio)})` : ''}`).join(' · ')
}

/* LA LÍNEA DEL CICLO, debajo de «Actualmente»: en qué ciclo va, en qué fase y cuánto lleva
   de ella. Un tramo por fase (la actual, con su color; las pasadas, más claras) y una marca
   donde está hoy. Así en el taller se ve el plan de un vistazo, no solo cuando toca evaluar. */
export function LineaCiclo({ nombre, color, fases, actual, desde, hasta, ancho = 320 }: {
  nombre: string, color: string, fases: string[], actual: number, desde: string | null, hasta: string | null, ancho?: number
}) {
  const hoy = hoyMs()
  const ini = desde ? ms(desde) : null, fin = hasta ? ms(hasta) : null
  const pct = ini && fin && fin > ini ? Math.max(0, Math.min(1, (hoy - ini) / (fin - ini))) : null
  const dia = ini ? Math.max(1, Math.round((hoy - ini) / DIA) + 1) : null
  const total = ini && fin ? Math.max(1, Math.round((fin - ini) / DIA) + 1) : null
  return (
    <div style={{ maxWidth: ancho }}>
      <div style={{ fontSize: 12, color: 'var(--n)', marginBottom: 3 }}>
        <b style={{ fontWeight: 600, color }}>{nombre}</b> · Fase {actual + 1} de {fases.length}: {fases[actual]}
      </div>
      <div style={{ display: 'flex', gap: 3, height: 6 }}>
        {fases.map((_, k) => <span key={k} style={{ flex: 1, borderRadius: 3, background: color, opacity: k < actual ? .35 : k === actual ? 1 : .12, position: 'relative' }}>
          {k === actual && pct != null && <span style={{ position: 'absolute', left: `calc(${pct * 100}% - 1px)`, top: -3, width: 2, height: 12, borderRadius: 1, background: 'var(--n)' }}/>}
        </span>)}
      </div>
      {dia != null && <div style={{ fontSize: 10.5, color: 'var(--grl)', marginTop: 2 }}>
        Día {dia}{total ? ` de ${total}` : ''} de esta fase{!fin ? ' · sin fecha de fin' : ''}</div>}
    </div>
  )
}
