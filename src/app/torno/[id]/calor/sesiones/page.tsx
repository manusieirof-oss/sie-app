'use client'
import { ampliarPrevios } from '@/lib/ejercicios'
import { cargarHistoria } from '@/lib/historiaEjercicios'
import { catalogoEjercicios } from '@/lib/catalogoEjercicios'
import { sesionesAFaseCiclo } from '@/lib/faseMomento'
import ModalEditarSesion from '@/app/entrenamiento/components/ModalEditarSesion'
import { reglasDeFase, encajaEn, type ReglasFase } from '@/lib/reglasFase'
import { estiloFinal, leerPrefPaciente, hayGusta, textoGusta, type PrefPaciente } from '@/lib/estiloEntreno'
import { nivelDe, extrasNivel, nivelPersona as calcNivelPersona } from '@/lib/nivelEjercicio'
import Estrellas from '@/components/Estrellas'
import { apuntarHistorial, finalizarSesion } from '@/lib/sesionViva'
import { trabajoPropio, pctConRitmo, type EleccionRitmo } from '@/lib/planCalor'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { COLOR_EJECUCION } from '@/lib/trabajo'
import { condicionesDe, avisosDe, SIN_CONDICIONES, type Condiciones } from '@/lib/condiciones'
import { cargarReglas } from '@/lib/reglasClinicas'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { categoriaDe } from '@/lib/etiquetas'
import { useConfigTrabajo } from '@/components/TrabajoEjercicio'
import { indices, calcularMapa } from '@/lib/mapaTrabajo'
import { registrarSesion } from '@/lib/sesiones'
import {
  type PlanCalor, type Mesa, citasDeFase, diasDe, grupoDe, MIN_SESIONES_GRUPO, LETRA, colSes, bloques, segTxt, fechaCorta, clonar,
  itemsDe, pctItem, ponPctItem, nombreZona, ZPLAN,
} from '@/lib/planCalor'
import { sinMaterialDelCentro, rolDeParte, fraccionCentro, topeEjercicios,
  type ParteEst, type ConfigSes, type MixSes, type Ov, type Lado, type EjCat, type ParteMontada, type Ultima,
  configVacia, catalogo, montarSesion, alternativas, admite, aPartes, pideSesion, cubre, opcionesEje, MIX_DEFECTO, LADOS,
} from '@/lib/montarCalor'

// ---------------------------------------------------------------------------
// LAS SESIONES MONTADAS (torno → mapa de calor → "Crear sesiones").
//
// Una columna por sesión distinta (A, B, C…) de la fase activa, con sus partes y sus
// ejercicios sacados de la biblioteca. Se cambia un ejercicio (↻), se fija (📌), se quita,
// se rehace lo no fijado, se toca la ejecución o la lateralidad de uno, y con dos velos se
// ajusta la estructura y la mezcla de lateralidad/ejecución de una o varias sesiones.
// "Dar por buenas" crea las sesiones y las pone en sus citas.
// ---------------------------------------------------------------------------

const COLC = { obj: '#5A969E', zon: '#3F7880', mov: '#8FB9BE' } as const
const LATC: Record<string, string> = { Bilateral: '#6E716C', Unilateral: '#8C6BB1', Alterno: '#2F8F83' }
// Los colores de las ejecuciones son los de toda la app (lib/trabajo).
const EJEC = COLOR_EJECUCION
const hoyISO = () => new Date().toISOString().slice(0, 10)

export default function SesionesCalorPage({ params }: { params: { id: string } }) {
  const pid = params.id
  const router = useRouter()
  const cfg = useConfigTrabajo()

  // ---------------- datos ----------------
  const [plan, setPlan] = useState<PlanCalor | null>(null)
  const planId = useRef<string | null>(null)
  const [pac, setPac] = useState<any>(null)
  const [citas, setCitas] = useState<any[]>([])
  const [dur, setDur] = useState(50)
  const [tm, setTm] = useState<any>(null)
  const [ets, setEts] = useState<any[]>([])
  const [objsSuyos, setObjs] = useState<any[]>([])
  const [objLib, setObjLib] = useState<any[]>([])
  const [regs3, setRegs3] = useState<any[]>([])
  const [activas, setActivas] = useState<any[]>([])
  const [vinculos, setVinculos] = useState<Record<string, string[]>>({})
  /* LAS QUE YA TENÍA: al dar por buenas las nuevas se elige, UNA A UNA, si se finalizan
     (las nuevas las sustituyen) o se dejan activas. `fin[id]` = finalizarla. */
  const [fin, setFin] = useState<Record<string, boolean>>({})
  /* SUS CITAS, de las que se dejan activas: `mantiene[id]` = se quedan con ella (no se
     cambian por la nueva). Por defecto, las de candado o estrella se mantienen. */
  const [mantiene, setMantiene] = useState<Record<string, boolean>>({})
  const [ejs, setEjs] = useState<any[]>([])
  const [cargado, setCargado] = useState(false)
  const [veces, setVeces] = useState<Record<string, number>>({})
  const desde = useSearchParams().get('desde') || ''
  // SUS CONDICIONES (molestias, patologías, su momento, tests positivos): ver lib/condiciones.
  // Las reglas de Clínico llegan aparte; al llegar se vuelve a mirar.
  const [cond, setCond] = useState<Condiciones>(SIN_CONDICIONES)
  const [reglasV, setReglasV] = useState(0)
  useEffect(() => { condicionesDe(pid).then(setCond) }, [pid])
  useEffect(() => { cargarReglas(); const f = () => setReglasV(v => v + 1); window.addEventListener('sie-reglas', f); return () => window.removeEventListener('sie-reglas', f) }, [])
  /* LA ÚLTIMA CONFIGURACIÓN USADA (estructura, organización, mezcla): una mesa nueva
     arranca con ella y no con la de fábrica, para no volver a ponerla cada vez. Va en
     este navegador; si no hay, la de siempre. */
  const [ultima] = useState<ConfigSes | null>(() => { try { const t = localStorage.getItem('calor_ses_ultima'); return t ? JSON.parse(t) : null } catch { return null } })

  useEffect(() => {
    let vivo = true
    ;(async () => {
      // Cómo le gusta entrenar (ficha): llega a la vez que lo demás, antes de montar.
      leerPrefPaciente(pid).then(x => { if (vivo) setPref(x) })
      await cargarHistoria().catch(() => {})
      const [pl, p, ci, aj, et, po, ej, rg, ol, rr, sa, sl] = await Promise.all([
        supabase.from('planes_calor').select('id,datos').eq('paciente_id', pid).order('actualizado', { ascending: false }).limit(1),
        supabase.from('pacientes').select('nombre,apellidos,nombre_clinica,fecha_nacimiento,sexo').eq('id', pid).maybeSingle(),
        supabase.from('citas').select('id,fecha,hora,sesion_id').eq('paciente_id', pid).gte('fecha', hoyISO()).neq('estado', 'cancelada').order('fecha').order('hora'),
        supabase.from('ajustes').select('clave,valor').in('clave', ['clinica_duracion_clase', 'calor_trabajo_medio']),
        supabase.from('etiquetas').select('id,nombre,categoria,padre_id'),
        supabase.from('pacientes_objetivos').select('logrado,nombre,objetivo_id,objetivos(id,nombre,articulacion_id,etiquetas,movimientos,busca)').eq('paciente_id', pid),
        // Con desempate por id: si dos se llamaran igual, el corte entre páginas podía repetir uno y saltarse otro.
        catalogoEjercicios(),
        // Lo que ha hecho, para poder preferir lo nuevo o lo que menos hace.
        traerTodo((d, h) => supabase.from('registros_ejercicio').select('ejercicio_id,fecha').eq('paciente_id', pid).order('id').range(d, h)),
        // Los objetivos de la biblioteca: en la mesa se pueden elegir también los que no son
        // suyos (los «de sus tests» y otros), y hay que saber qué ejercicios los trabajan.
        supabase.from('objetivos').select('id,nombre,articulacion_id,etiquetas,movimientos,busca').eq('activo', true),
        // Sus clases de los 3 últimos meses, para su ritmo.
        traerTodo((d, h) => supabase.from('registros_ejercicio').select('fecha,ejercicio_id,series,regimen,sesion_id,capacidad,lado').eq('paciente_id', pid)
          .gte('fecha', new Date(Date.now() - 91 * 864e5).toISOString().slice(0, 10)).order('id').range(d, h)),
        // Sus sesiones activas: al crear las nuevas se pregunta qué hacer con ellas.
        supabase.from('sesiones').select('*').eq('paciente_id', pid).is('finalizada_en', null),
        // Las sesiones de la biblioteca, por el vínculo ejercicio → objetivo que guardan.
        traerTodo((d, h) => supabase.from('sesiones').select('partes').is('paciente_id', null).order('id').range(d, h)),
      ])
      if (!vivo) return
      planId.current = pl.data?.[0]?.id || null
      /* LO MONTADO SE QUEDA: al recargar se volvía a montar todo y cambiaban los ejercicios.
         Ahora lo elegido, lo cambiado a mano, lo fijado y la semilla van en el plan. */
      const d0: any = pl.data?.[0]?.datos, mt = d0?.porFase?.[d0?.faseAct]?.montado
      if (mt) {
        elegido.current = clonar(mt.elegido || {}); setOv(mt.ov || {}); setFijos(new Set(mt.fijos || []))
        if (mt.semilla) setSemilla(mt.semilla)
        restaurado.current = true
      }
      setPlan(pl.data?.[0]?.datos || null)
      setPac(p.data); setCitas(ci.data || [])
      const a = Object.fromEntries((aj.data || []).map((x: any) => [x.clave, x.valor]))
      setDur(parseInt(a.clinica_duracion_clase || '50') || 50)
      try { const t = JSON.parse(a.calor_trabajo_medio || ''); if (t?.v === 2) setTm(t) } catch { /* sin media: 40% */ }
      setEts(et.data || [])
      setObjs((po.data || []).filter((r: any) => !r.logrado && r.objetivos).map((r: any) => ({ ...r.objetivos, nombre: r.nombre || r.objetivos.nombre })))
      setEjs(ej.filas || [])
      setObjLib(ol.data || [])
      setRegs3(rr.filas || [])
      setActivas(sa.data || [])
      const vin: Record<string, string[]> = {}
      ;(sl.filas || []).forEach((s0: any) => (s0.partes || []).forEach((pt: any) => (pt.ejercicios || []).forEach((e: any) => {
        if (e?.ejercicio_id && Array.isArray(e.objetivos)) vin[e.ejercicio_id] = [...(vin[e.ejercicio_id] || []), ...e.objetivos]
      })))
      setVinculos(vin)
      // Días distintos en que hizo cada ejercicio (varias series el mismo día cuentan una vez).
      const dias: Record<string, Set<string>> = {}
      ;(rg.filas || []).forEach((r: any) => { if (r.ejercicio_id) (dias[r.ejercicio_id] ||= new Set()).add(r.fecha) })
      setVeces(Object.fromEntries(Object.entries(dias).map(([k, v]) => [k, v.size])))
      setCargado(true)
    })()
    return () => { vivo = false }
  }, [pid])

  // ---------------- la fase activa ----------------
  const act = plan?.faseAct ?? 0
  /* LO QUE PIDE ESTA FASE DEL CICLO (Qué se trabaja: ▲ Más / ✕ No hacer). Se lee de la
     fase y se pasa al montaje. Sin ciclo o sin nada marcado, no cambia nada. */
  const faseId = plan?.fases.tipo === 'ciclo' ? (plan.fases.l[act] as any)?.id || null : null
  const [reglas, setReglas] = useState<ReglasFase | null>(null)
  const [pref, setPref] = useState<PrefPaciente | null>(null)
  useEffect(() => {
    if (!faseId) { setReglas(null); return }
    let vivo = true
    // Las de la fase, o las personalizadas para él en su mesa.
    reglasDeFase(faseId, pid).then(r => { if (vivo) setReglas(r?.reglas || null) })
    return () => { vivo = false }
  }, [faseId])
  const mesa: Mesa | null = plan?.porFase[act] || null
  const dias = useMemo(() => diasDe(citas || []), [citas])
  const hayFases = !!plan?.fases.l.length
  const GI = plan && dias.length ? (hayFases ? citasDeFase(plan, dias, act) : dias.map((_, i) => i)) : []
  const FF = GI.map(i => citas[i].fecha)
  const g = tm?.grupos?.[grupoDe(pac?.fecha_nacimiento, pac?.sexo)]
  const pctGrupo = g && g.n >= MIN_SESIONES_GRUPO ? g.p : tm?.general || 40
  // SU RITMO (planCalor): su trabajo real por clase frente al de su grupo, o forzado a mano.
  const propio = useMemo(() => {
    if (!ejs.length || !ets.length) return null
    const porId = Object.fromEntries(ejs.map(e => [e.id, e])), ix = indices(ets)
    return trabajoPropio(rs => calcularMapa(rs, porId, ix, cfg, { int: [], eje: [], combinada: false }).total, regs3, dur)
  }, [regs3, ejs, ets, cfg, dur])
  /* LO QUE HIZO LA ÚLTIMA VEZ con cada ejercicio (de sus registros de 3 meses): la dosis
     sale de ahí, dentro del rango de la intensidad (montarCalor › dosisSuya). */
  const ultimaVez = useMemo(() => {
    const u: Record<string, Ultima> = {}, fecha: Record<string, string> = {}
    regs3.forEach((r: any) => {
      if (!r.ejercicio_id || (fecha[r.ejercicio_id] && fecha[r.ejercicio_id] >= r.fecha)) return
      const ss = (Array.isArray(r.series) ? r.series : []).filter((x: any) => ['peso', 'reps', 'segundos'].some(k => x?.[k] != null && String(x[k]).trim() !== ''))
      if (!ss.length) return
      const num = (v: any) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) && n > 0 ? n : null }
      const reps = ss.map((x: any) => num(x.reps)).filter(Boolean) as number[], seg = ss.map((x: any) => num(x.segundos)).filter(Boolean) as number[]
      const pesos = ss.map((x: any) => String(x.peso ?? '').trim()).filter(Boolean)
      fecha[r.ejercicio_id] = r.fecha
      u[r.ejercicio_id] = { series: ss.length, reps: reps.length ? Math.round(reps.reduce((a, b) => a + b, 0) / reps.length) : null,
        seg: seg.length ? Math.max(...seg) : null, peso: pesos.length ? pesos[pesos.length - 1] : null }
    })
    return u
  }, [regs3])
  /* LO QUE YA HACÍA: lo de sus sesiones activas y lo hecho en las 6 últimas semanas. Sale
     marcado en el montaje y sirve para decidir cuánto se parece a lo anterior. */
  const previos = useMemo(() => {
    const s6 = new Date(Date.now() - 42 * 864e5).toISOString().slice(0, 10)
    const l = new Set<string>()
    activas.forEach(a => (a.partes || []).forEach((pt: any) => (pt.ejercicios || []).forEach((e: any) => { if (e?.ejercicio_id) l.add(e.ejercicio_id) })))
    regs3.forEach((r: any) => { if (r.ejercicio_id && r.fecha >= s6) l.add(r.ejercicio_id) })
    // Con su familia y los muy parecidos: el rumano con mancuernas no es nuevo si hizo el de barra.
    return ampliarPrevios(l, ejs, ets)
  }, [activas, regs3, ejs, ets])
  /* DE DÓNDE VIENE EL «YA LO HACÍA»: en cuál de sus sesiones activas está, o cuándo lo
     hizo por última vez. Si no, es que hizo uno muy parecido (de su familia). */
  const dondePrevio = useMemo(() => {
    const m: Record<string, string> = {}
    regs3.forEach((r: any) => { if (r.ejercicio_id && (!m[r.ejercicio_id] || m[r.ejercicio_id] < r.fecha)) m[r.ejercicio_id] = r.fecha })
    const out: Record<string, string> = {}
    Object.entries(m).forEach(([id, f]) => { out[id] = 'lo hizo el ' + f.split('-').reverse().slice(0, 2).join('/') })
    activas.forEach(a => (a.partes || []).forEach((pt: any) => (pt.ejercicios || []).forEach((e: any) => { if (e?.ejercicio_id) out[e.ejercicio_id] = `está en «${a.nombre}»` })))
    return out
  }, [activas, regs3])
  /* NIVEL DE SUS EJERCICIOS: la media de esfuerzo y control de lo que ha hecho en 3 meses,
     cada ejercicio por los días que lo hizo (como en su ficha). */
  const nivelPersona = useMemo(() => {
    const dias: Record<string, Set<string>> = {}
    regs3.forEach((r: any) => { if (r.ejercicio_id) (dias[r.ejercicio_id] ||= new Set()).add(r.fecha) })
    const v = Object.fromEntries(Object.entries(dias).map(([k, d]) => [k, d.size]))
    return calcNivelPersona(v, id => { const e = ejs.find((x: any) => x.id === id); return e ? nivelDe(e, ets) : null })
  }, [regs3, ejs, ets])
  const eleccionRitmo: EleccionRitmo = ((mesa as any)?.ses?.ritmo) || 'auto'
  const conRitmo = pctConRitmo(pctGrupo, propio, eleccionRitmo)
  const pct = conRitmo.pct
  const minSes = dur * pct / 100
  const nombreFase = hayFases ? plan!.fases.l[act].n : 'Plan'

  // ---------------- catálogo de la biblioteca ----------------
  /* LOS OBJETIVOS CON LOS QUE SE MONTA: los suyos y los de la biblioteca que se marcaron
     en la mesa. Antes solo los suyos: un objetivo «de sus tests» o de otros marcado en la
     mesa pedía tiempo pero ningún ejercicio lo cubría. */
  const objs = useMemo(() => {
    const marcados = new Set(mesa?.o || [])
    return [...objsSuyos, ...objLib.filter(o => marcados.has(o.nombre) && !objsSuyos.some(x => x.nombre === o.nombre))]
  }, [objsSuyos, objLib, mesa])
  const cat: EjCat[] = useMemo(() => {
    if (!ets.length || !ejs.length) return []
    const idx = indices(ets)
    const raices = new Set(ets.filter(e => !e.padre_id).map(e => e.id))
    const tags = ets.filter(e => (categoriaDe(ets, e) === 'patron' || categoriaDe(ets, e) === 'plano_eje') && !raices.has(e.id))
    const porId: Record<string, any> = Object.fromEntries(ejs.map(e => [e.id, e]))
    // Sin lo que necesita máquinas que no hay en el centro (vino con los de gimnasio).
    return catalogo(sinMaterialDelCentro(ejs, ets), idx, Object.fromEntries(ets.map(e => [e.id, e.nombre])), new Set(tags.map(t => t.id)), objs, ets, vinculos)
      .map(c => ({ ...c, ...avisosDe(cond, ets, porId[c.id]) }))
  }, [ets, ejs, objs, cond, reglasV, vinculos]) // eslint-disable-line react-hooks/exhaustive-deps
  const apartados = cat.filter(c => c.evitar)

  // ---------------- configuración de las sesiones (se guarda en el plan) ----------------
  const ses: ConfigSes = (mesa as any)?.ses || ultima || configVacia(cfg.orden)
  /* LO QUE MANDA AL MONTAR: lo del centro (Ajustes) y, si lo tiene activado, lo suyo
     (ficha › Cómo le gusta entrenar). Lo cambiado aquí a mano en una parte manda sobre eso. */
  const estilo = estiloFinal(cfg.estilo, pref)
  // LO QUE LE GUSTA TRABAJAR (ficha y revaloración): solo con «Usar al crear sesiones».
  const gusta = pref?.activo && hayGusta(pref.gusta) ? pref.gusta! : null
  const explicito = (k: string) => estilo.dePaciente.includes(k as any) || (cfg.estilo as any)?.[k] !== undefined
  const conEstilo = (pp: ParteEst[]): ParteEst[] => pp.map((x, i) => {
    const rol = pp.length >= 3 ? (i === 0 ? 'inicio' : i === pp.length - 1 ? 'final' : 'centro') : pp.length === 2 ? (i === 0 ? 'centro' : 'final') : 'centro'
    const y = { ...x }
    if (rol === 'centro') {
      if (y.ritmo === undefined) y.ritmo = estilo.ritmo
      if (y.pareja === undefined) y.pareja = estilo.pareja || undefined
      if (!(y as any).orgMano && explicito('org')) y.org = estilo.org
    }
    if (rol === 'inicio' && explicito('movInicio')) {
      if (estilo.movInicio && !y.i.includes('mov')) y.i = [...y.i, 'mov']
      if (!estilo.movInicio && y.i.includes('mov') && y.i.length > 1) y.i = y.i.filter(z => z !== 'mov')
    }
    return y
  })
  const estDe = (L: string) => conEstilo(ses.E[L] || ses.E.todas)
  // Variedad: si no se ha elegido aquí «Parecido a lo anterior», la de sus preferencias o del centro.
  const igualFinal = ses.igual !== undefined ? ses.igual : estilo.variedad === 'poca' ? 75 : estilo.variedad === 'mucha' ? 0 : null
  const novFinal = ses.nov !== undefined ? !!ses.nov : estilo.variedad === 'mucha'
  // «Que no haga» de su ficha, sumado a lo que prohíbe la fase.
  const reglasM: ReglasFase | null = useMemo(() => {
    if (!estilo.no.length) return reglas
    return { mas: reglas?.mas || [], no: Array.from(new Set([...(reglas?.no || []), ...estilo.no])) }
  }, [reglas, JSON.stringify(estilo.no)]) // eslint-disable-line react-hooks/exhaustive-deps
  const guardaSes = (fn: (s: ConfigSes) => void, afecta: string[]) => {
    afecta.forEach(L => { const si = LETRA.indexOf(L); Object.keys(elegido.current).filter(k => k.startsWith(si + '-')).forEach(k => delete elegido.current[k]) })
    setPlan(p => {
      const q = clonar(p!); const m: any = q.porFase[q.faseAct]; const s = m.ses ? m.ses : (m.ses = clonar(ultima || configVacia(cfg.orden))); fn(s)
      try { localStorage.setItem('calor_ses_ultima', JSON.stringify(s)) } catch { /* sin almacenamiento: solo no se recuerda */ }
      return q
    })
  }
  /* GUARDAR SIN PERDER NADA. Se guardaba a los 0,9 s del último cambio, pero al volver a
     la mesa antes de ese tiempo el guardado se cancelaba: al volver, la estructura y la
     organización que se habían puesto aparecían como al principio. Ahora lo pendiente se
     guarda también al salir de la página y al pulsar «Volver a la mesa». */
  const pendiente = useRef<PlanCalor | null>(null)
  const guardarYa = async () => {
    const q = pendiente.current
    if (!q || !planId.current) return
    pendiente.current = null
    await supabase.from('planes_calor').update({ datos: q, actualizado: new Date().toISOString() }).eq('id', planId.current)
  }
  useEffect(() => {
    if (!plan || !planId.current) return
    pendiente.current = plan
    const t = setTimeout(guardarYa, 900)
    return () => clearTimeout(t)
  }, [plan]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { guardarYa() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------- montaje ----------------
  const elegido = useRef<Record<string, string[]>>({})
  const [ov, setOv] = useState<Record<string, Ov>>({})
  const [fijos, setFijos] = useState<Set<string>>(new Set())
  const [ver, setVer] = useState(0)
  const [semilla, setSemilla] = useState(() => Math.floor(Math.random() * 1000) + 1)
  const restaurado = useRef(false)
  // Al llegar lo que pide la fase (o cambiar de fase), se monta de nuevo con ello: lo
  // elegido antes no lo tenía en cuenta.
  const reglasAntes = useRef<string>('null')
  useEffect(() => {
    const k = JSON.stringify(reglasM)
    if (k === reglasAntes.current) return
    // Lo que pide la fase llega al abrir: si se ha recuperado lo montado, no se rehace.
    if (restaurado.current && reglasAntes.current === 'null') { reglasAntes.current = k; restaurado.current = false; return }
    reglasAntes.current = k; elegido.current = {}; setVer(v => v + 1)
  }, [reglasM])
  const mont: ParteMontada[][] = useMemo(() => {
    if (!mesa || !cat.length) return []
    // Una detrás de otra, con lo ya puesto en las anteriores: así no se repiten entre sesiones.
    const puestos = new Set<string>()
    const args: any[] = []
    const res = Array.from({ length: mesa.nses }, (_, si) => {
      const ar = ({
        m: mesa, si, partes: estDe(LETRA[si]), cat, cfg, minSes, mix: ses.MIX[LETRA[si]] || {}, elegido: elegido.current, ov, semilla,
        yaUsados: puestos, veces, novedad: novFinal, ultima: ultimaVez, previos, pctIgual: igualFinal, etiquetasLib: ets, reglas: reglasM, gusta, familiasDistintas: (ses as any).famDist !== false,
        // A su nivel = hasta dónde llega (su techo), no la media: lo suave no la baja.
        nivelPersona: (ses as any).aSuNivel !== false && nivelPersona ? nivelPersona.techo : null,
        maxNivel: ses.dif === 'baja' ? 2 : ses.dif === 'media' ? 3 : null,
        patologiasPac: cond.fuentes.patologias.filter((x: any) => x.estado !== 'resuelta').map((x: any) => String(x.nombre || '')),
      })
      args.push({ ...ar, yaUsados: new Set(puestos) })
      const r = montarSesion(ar)
      r.forEach(x => x.ejs.forEach(e => puestos.add(e.k)))
      return r
    })
    /* PARA REVISAR UN MONTAJE (consola): __calor.probar(0) vuelve a montar la sesión A sin
       tocar nada y devuelve, parte a parte, cuántos ejercicios quedan tras cada filtro. */
    if (typeof window !== 'undefined') (window as any).__calor = { args, cat, probar: (si: number) => { const d: any[] = []; montarSesion({ ...args[si], elegido: {}, yaUsados: new Set(args[si].yaUsados), debug: d }); return d } }
    return res
  }, [mesa, cat, cfg, minSes, ov, ver, semilla, ses, veces, ultimaVez, previos, reglasM, JSON.stringify(estilo), JSON.stringify(gusta), nivelPersona, cond]) // eslint-disable-line react-hooks/exhaustive-deps
  const sesDe = (i: number) => (mesa ? i % mesa.nses : 0)
  const catDe = (k: string) => cat.find(c => c.id === k)
  /* AVISOS DEL MONTAJE: lo que se ha pedido y no ha podido cumplirse, o ajustes que se pisan.
     Para que se entienda qué ha decidido el programa y por qué. */
  const avisos: string[] = useMemo(() => {
    const out: string[] = []
    if (!mesa || !mont.length) return out
    const famNombre = (id: string) => ets.find((e: any) => e.id === id)?.nombre || 'una familia'
    const cuantosSes: Record<string, number> = (mesa as any).cuantos || {}
    const famsPorSes: Record<string, Set<string>> = {}
    mont.forEach((M, si) => M.forEach((x, pi) => {
      const L = LETRA[si], nombreP = `${L} · ${x.p.n}`, n = M.length
      const rol = n >= 3 ? (pi === 0 ? 'inicio' : pi === n - 1 ? 'final' : 'centro') : n === 2 ? (pi === 0 ? 'centro' : 'final') : 'centro'
      if (ses.dif && ses.dif !== 'alta' && x.seg < minSes * 60 * x.p.p / 100 * 0.6) out.push(`${nombreP}: con dificultad ${ses.dif} no hay bastantes ejercicios para llenarla. Revisa las estrellas en la biblioteca o sube la dificultad.`)
      const meta = minSes * 60 * x.p.p / 100
      const propio = x.p.cuantos && Object.values(x.p.cuantos).some(v => v > 0)
      const cq: Record<string, number> = propio ? x.p.cuantos! : rol === 'centro' ? cuantosSes : {}
      const pedidos = Object.values(cq).reduce((a, b) => a + b, 0)
      x.ejs.forEach(e => (catDe(e.k)?.fams || []).forEach(f => (famsPorSes[f] ||= new Set()).add(L)))
      if (!x.ejs.length) { out.push(`${nombreP}: vacía. Ningún ejercicio admite su intensidad con lo que pide la fase, sus condiciones o el número por zona.`); return }
      if (pedidos > 0) {
        const puestos = x.ejs.filter(e => (catDe(e.k)?.zonas || []).some(z => cq[z])).length
        if (puestos < pedidos) out.push(x.seg >= meta * 0.9
          ? `${nombreP}: pediste ${pedidos} ejercicios por zona y solo caben ${puestos} en sus ${segTxt(meta / 60)}. Sube el % de la parte (Estructura) o baja el número.`
          : `${nombreP}: pediste ${pedidos} por zona y solo hay ${puestos} que cumplan (intensidad, fase o condiciones).`)
      }
      if (x.seg < meta * 0.75) out.push(x.ejs.length >= topeEjercicios(rolDeParte(pi, M.length))
        ? `${nombreP}: se queda en ${segTxt(x.seg / 60)} de ${segTxt(meta / 60)}: ya lleva ${x.ejs.length} ejercicios, el máximo. Sube las series o baja el % de la parte.`
        : `${nombreP}: se queda en ${segTxt(x.seg / 60)} de ${segTxt(meta / 60)}: no hay más ejercicios que encajen (intensidad, nivel, dificultad, sus condiciones o sin repetir).`)
      if (x.p.pareja && x.p.org !== 'ejercicio' && (x.p.g || 3) !== 2) out.push(`${nombreP}: descanso activo en ${x.p.org === 'circuito' ? 'circuito' : 'superserie'} de ${x.p.g || 3}: las parejas quedan partidas. Mejor «ejercicio a ejercicio» o grupos de 2.`)
      if (x.p.ritmo === 'bloques' && x.p.org === 'circuito') out.push(`${nombreP}: «por bloques» en circuito hace circuitos de una misma zona. Si buscas rotar zonas, usa «Mezclado».`)
      const mas = reglasM?.mas || []
      if (rol === 'centro' && mas.length) {
        const conMas = x.ejs.filter(e => { const c = catDe(e.k); return !!c && mas.some(k => encajaEn(c, k, c.int, ets)) }).length
        if (conMas / x.ejs.length < 0.5) out.push(`${nombreP}: la fase pide trabajar más lo de «▲ Más», pero solo ${conMas} de ${x.ejs.length} lo cubren. Faltan ejercicios aptos o las zonas pedidas no coinciden con la fase.`)
      }
    }))
    Object.entries(famsPorSes).filter(([, ls]) => ls.size > 1).slice(0, 3).forEach(([f, ls]) =>
      out.push(`«${famNombre(f)}» sale en ${Array.from(ls).join(', ')}: no quedan ejercicios distintos que cumplan lo pedido. Quita alguna restricción o cámbialo a mano (↻).`))
    if (hayFases && plan?.fases.tipo === 'ciclo' && !(reglas?.mas || []).length && !(reglas?.no || []).length)
      out.push('Esta fase del ciclo no tiene «▲ Más / ✕ No hacer»: se monta solo con las zonas y la estructura.')
    return out
  }, [mont, mesa, minSes, reglasM, reglas, ets]) // eslint-disable-line react-hooks/exhaustive-deps
  const [verAvisos, setVerAvisos] = useState(false)

  const rehacer = () => {
    // Al rehacer tampoco se trae uno que ya esté en otra sesión.
    const enUso = new Set(Object.values(elegido.current).flat())
    mont.forEach((s, si) => s.forEach((x, pi) => {
      const key = `${si}-${pi}`, l = elegido.current[key] || []
      /* SIN NADA FIJADO EN LA PARTE, SE MONTA DE NUEVO (aviso de Manu, 18 dic). Antes solo
         cambiaba cada ejercicio por uno parecido: el número de ejercicios, las zonas y lo
         decidido con los criterios de antes se quedaban como estaban, y los cambios de
         Zonas o de los criterios no se notaban nunca. */
      if (!l.some((_, ei) => fijos.has(`${key}-${ei}`))) { delete elegido.current[key]; return }
      l.forEach((k, ei) => {
        if (fijos.has(`${key}-${ei}`)) return
        const al = alternativas(cat, k, x.p, cfg, ets).filter(a => a.enc >= 50 && !l.includes(a.c.id) && !enUso.has(a.c.id))
          .sort((a, b) => !ses.nov ? 0 : (veces[a.c.id] || 0) - (veces[b.c.id] || 0))
        if (al.length) { const nuevo = al[Math.floor(Math.random() * Math.min(3, al.length))].c.id; enUso.delete(k); enUso.add(nuevo); l[ei] = nuevo }
      })
    }))
    // Semilla nueva: cada «Rehacer» da otra combinación, no la misma otra vez.
    setSemilla(Math.floor(Math.random() * 1000) + 1)
    setVer(v => v + 1)
  }

  // ---------------- velos ----------------
  const [velo, setVelo] = useState<null | 'estr' | 'mix' | 'cambiar' | 'crear' | 'zon'>(null)
  /* ZONAS: cuánto se trabaja cada una, con barras, como en la mesa. Aquí también, para no
     tener que volver a la mesa (sobre todo al venir desde una fase del ciclo). Al cerrar,
     se rehace lo no fijado para que se note el cambio. */
  const zonasTocadas = useRef(false)
  const [modoZonas, setModoZonas] = useState<'pct' | 'num'>('pct')
  const cambiaZonas = (fn: (m: Mesa) => void) => {
    zonasTocadas.current = true
    setPlan(p => { const q = clonar(p!); const m = q.porFase[q.faseAct]; if (m) { m.wi.zon ||= {}; fn(m) } return q })
  }
  // Cambiar cuántas sesiones distintas: lo elegido se vuelve a montar con el nuevo número.
  const cambiaNses = (n: number) => {
    elegido.current = {}
    setPlan(p => { const q = clonar(p!); const m = q.porFase[q.faseAct]; if (m) { m.nses = Math.max(1, Math.min(n, LETRA.length, GI.length || LETRA.length)); m.rep = Math.max(1, Math.min(m.rep, m.nses)) } return q })
  }
  const cerrarZonas = () => { setVelo(null); if (zonasTocadas.current) { zonasTocadas.current = false; setTimeout(() => rehacer(), 0) } }
  // Cambiar (ei ≥ 0) o AÑADIR (ei = -1) un ejercicio de una parte. `busca`: cualquiera de la biblioteca.
  const [cambio, setCambio] = useState<{ si: number, pi: number, ei: number } | null>(null)
  const [busca, setBusca] = useState('')
  const [selS, setSelS] = useState<string[]>([])
  const [menu, setMenu] = useState<null | { id: string, k: string, campo: 'eje' | 'lado' | 'series', ops: string[], x: number, y: number }>(null)
  useEffect(() => { const c = () => setMenu(null); addEventListener('click', c); return () => removeEventListener('click', c) }, [])

  // ---------------- crear ----------------
  const [creando, setCreando] = useState(false)
  // Las sesiones abiertas en la hoja (botón de vistas), o null.
  const [enHoja, setEnHoja] = useState<{ nombre: string, partes: any[] }[] | null>(null)
  /* DE LA HOJA AL MAPA DE CALOR, CON LO HECHO ALLÍ: cada parte se queda con los ejercicios
     que dejaste (en su orden) y, de cada uno, su lado, sus series y su ejecución. Lo que no
     cabe en la estructura de aquí (una parte o una sesión de más) se avisa. */
  function deHoja(l: { nombre: string, partes: any[] }[]) {
    if (!mesa) return
    const nOv: Record<string, Ov> = { ...ov }
    let fuera = 0
    l.forEach((s0, si) => {
      if (si >= mesa.nses) { fuera++; return }
      const est = estDe(LETRA[si])
      ;(s0.partes || []).forEach((pt: any, pi: number) => {
        if (pi >= est.length) { if ((pt.ejercicios || []).length) fuera++; return }
        const key = `${si}-${pi}`
        const ejs = (pt.ejercicios || []).filter((e: any) => cat.some(c => c.id === e.ejercicio_id))
        elegido.current[key] = ejs.map((e: any) => e.ejercicio_id)
        Object.keys(nOv).forEach(k => { if (k.startsWith(key + '-')) delete nOv[k] })
        ejs.forEach((e: any, j: number) => {
          const eje = cfg.ejecuciones.find(x => x.nombre === e.regimen || x.id === e.regimen)?.id
          nOv[`${key}-${j}`] = { k: e.ejercicio_id, ...(e.lado ? { lado: e.lado } : {}), ...(Number(e.series) > 0 ? { series: Number(e.series) } : {}), ...(eje ? { eje } : {}) }
        })
      })
    })
    setOv(nOv); setVer(v => v + 1)
    if (fuera) alert('Lo que pusiste en una parte o sesión de más no cabe en la estructura del mapa de calor: añade la parte aquí o guarda desde la hoja.')
  }
  const [error, setError] = useState('')
  /** Crea las sesiones y las pone en sus citas. `lista`: las retocadas en la hoja (en su
      orden); sin ella, las montadas aquí. Devuelve si ha ido bien. */
  async function crear(lista?: { nombre: string, partes: any[] }[]): Promise<boolean> {
    if (!mesa || !plan) return false
    const n = lista ? lista.length : mesa.nses
    setCreando(true); setError('')
    const ids: string[] = []
    for (let si = 0; si < n; si++) {
      const partes = lista ? lista[si].partes : aPartes(mont[si], cat, cfg, objs)
      const { data, error } = await supabase.from('sesiones').insert({
        paciente_id: pid, nombre: lista?.[si]?.nombre || `${nombreFase} · Sesión ${LETRA[si]}`, descripcion: 'Montada con el mapa de calor',
        duracion_min: dur, estado: 'lista', partes,
      }).select('id').single()
      if (error || !data) { setError('No se pudo crear la sesión ' + LETRA[si] + ': ' + (error?.message || '')); setCreando(false); return false }
      await apuntarHistorial(data.id, pid, 'inicio', 'Montada con el mapa de calor', 'Mapa de calor', partes)
      ids.push(data.id)
      const ob = Array.from(new Set(partes.flatMap((p: any) => p.ejercicios.flatMap((e: any) => e.objetivos || []))))
      if (ob.length) await supabase.from('sesiones_objetivos').insert(ob.map(objetivo_id => ({ sesion_id: data.id, objetivo_id })))
      const enCitas = GI.filter((_, j) => j % n === si)
        .filter(i => !(citas[i].sesion_id && idsQuedan.has(citas[i].sesion_id)))
        .map(i => citas[i].id)
      if (enCitas.length) {
        const { error: e2 } = await supabase.from('citas').update({ sesion_id: data.id }).in('id', enCitas)
        if (e2) { setError('La sesión ' + LETRA[si] + ' se creó pero no se pudo poner en sus citas: ' + e2.message); setCreando(false); return false }
      }
    }
    // Las que tenía, finalizadas si se pidió: lo hecho con ellas queda, y sus citas
    // por delante ya llevan las nuevas (las que no, se quedan libres para ponerles otra).
    for (const v of activas.filter(finDe)) {
      if (programar) {
        // La fase aún no ha empezado: se finaliza ese día (lib/sesionViva · finalizarProgramadas).
        const { error: ep } = await supabase.from('sesiones').update({ finalizar_desde: empiezaFase }).eq('id', v.id)
        if (ep) { setError(`Las nuevas están creadas, pero «${v.nombre}» no se ha podido dejar para finalizar: ${/finalizar_desde/.test(ep.message) ? 'falta el SQL (sesiones.finalizar_desde)' : ep.message}`); setCreando(false); return false }
        continue
      }
      const r = await finalizarSesion(v, pid, 'cerrar', 'Sustituida por las del mapa de calor')
      if (!r.ok) { setError(`Las nuevas están creadas, pero «${v.nombre}» no se ha podido finalizar: ${r.error}`); setCreando(false); return false }
    }
    await registrarSesion(pid, `Sesiones creadas con el mapa de calor (${nombreFase})`, `${ids.length} sesiones en ${GI.length} citas`)
    // Con ciclo, las sesiones nuevas van también a esa fase del ciclo.
    const faseCiclo = plan.fases.tipo === 'ciclo' ? plan.fases.l[act]?.id : null
    if (faseCiclo) {
      const rc = await sesionesAFaseCiclo(faseCiclo, ids)
      if (rc.ok === false) { setError('Las sesiones están creadas, pero no se pudieron meter en la fase del ciclo: ' + rc.error); setCreando(false); return false }
    }
    /* SIN CITAS TODAVÍA: se crean igual y quedan LISTAS en la fase; desde el ciclo se
       activan cuando tenga citas (aviso de Sara: preparar el ciclo antes de dar las citas). */
    const q = clonar(plan); q.estadoF[act] = GI.length ? 'creada' : 'lista'; (q.porFase[act] as any).creadas = ids
    if (planId.current) await supabase.from('planes_calor').update({ datos: q, actualizado: new Date().toISOString() }).eq('id', planId.current)
    // Creadas y puestas en sus citas: si se vino del planificador de citas, se vuelve allí a verlas.
    router.push(desde === 'citas' ? `/torno/${pid}/citas` : `/torno/${pid}/calor${desde ? '?desde=' + desde : ''}`)
    return true
  }

  // (Antes de los «return» de abajo: un hook después de ellos rompe la pantalla.)
  // Guarda lo montado en el plan (se guarda con él): así, al volver, sale igual.
  useEffect(() => {
    if (!mesa || !mont.length) return
    const snap = { elegido: elegido.current, ov, fijos: Array.from(fijos), semilla }
    if (JSON.stringify(snap) === JSON.stringify((mesa as any).montado || null)) return
    setPlan(p => { if (!p) return p; const q = clonar(p); const m: any = q.porFase[q.faseAct]; if (m) m.montado = clonar(snap); return q })
  }, [mont, fijos]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!cargado) return <div style={{ padding: 40, color: 'var(--grl)' }}>Montando las sesiones…</div>
  if (!plan || !mesa) return <div style={{ padding: 40 }}>No hay plan preparado. <button className="btn btn-s btn-sm" onClick={() => router.push(`/torno/${pid}/calor`)}>Ir a la mesa</button></div>
  if (!cat.length) return <div style={{ padding: 40 }}>La biblioteca está vacía.</div>
  const nombre = (pac?.nombre_clinica || `${pac?.nombre || ''} ${pac?.apellidos || ''}`).trim()
  const yaTienen = GI.filter(i => citas[i].sesion_id).length
  // Cuántas de estas citas lleva cada una de sus sesiones.
  const citasDe = (id: string) => GI.filter(i => citas[i].sesion_id === id).length
  /* QUÉ SE FINALIZA POR DEFECTO:
     · sin ciclo o en su primera fase: todas las que tenía, menos candado y estrella;
     · en la fase 2 o siguientes: solo las de la fase anterior (menos candado y estrella).
     Si la fase aún no ha empezado, se finalizan el día que empieza (no dejan sin sesión
     las citas que le quedan de la anterior). */
  const enCicloFase = plan?.fases.tipo === 'ciclo' && act > 0
  const deAnterior = new Set<string>(enCicloFase ? (((plan!.porFase[act - 1] as any)?.creadas || []) as string[]) : [])
  const finPorDefecto = (a: any) => !a.fija && (!enCicloFase || deAnterior.has(a.id))
  const finDe = (a: any) => fin[a.id] ?? finPorDefecto(a)
  // Finalizada ya no puede quedarse en sus citas; si se deja activa, se elige.
  const mantieneDe = (a: any) => !finDe(a) && (mantiene[a.id] ?? !!a.fija)
  const idsQuedan = new Set(activas.filter(mantieneDe).map(a => a.id))
  const quedan = GI.filter(i => citas[i].sesion_id && idsQuedan.has(citas[i].sesion_id)).length
  const empiezaFase = FF[0] || hoyISO()
  const programar = empiezaFase > hoyISO()

  // ---------------- piezas de pantalla ----------------
  const barra = (p: ParteEst[]) => <div className="ms-estr">{p.map((x, i) => <span key={i} style={{ flex: x.p, background: colInt(x.i[0]) }} title={`${x.n} ${x.p}%`}>{x.n} {x.p}%</span>)}</div>
  const colInt = (id: string) => cfg.intensidades.find(i => i.id === id)?.color || '#A9ABA6'
  const nomInt = (id: string) => cfg.intensidades.find(i => i.id === id)?.nombre || id
  const nomEje = (id?: string) => cfg.ejecuciones.find(e => e.id === id)?.nombre || ''

  return (
    <div className="ms">
      <style>{CSS}</style>
      <div className="ms-top">
        <button className="btn btn-t btn-sm" onClick={async () => { await guardarYa(); router.push(`/torno/${pid}/calor${desde ? '?desde=' + desde : ''}`) }}>← Volver a la mesa</button>
        <span className="ms-chip">{nombreFase} · {GI.length} citas{FF.length ? ` · ${fechaCorta(FF[0])} → ${fechaCorta(FF[FF.length - 1])}` : ''}</span>
        {/* Que se vea que la fase manda: lo que pide (▲ Más / ✕ No hacer). */}
        {reglas && ((reglas.mas || []).length > 0 || (reglas.no || []).length > 0) &&
          <span className="ms-chip" title="Lo que pide esta fase del ciclo (se edita en el ciclo)">Sigue lo que pide la fase{(reglas.mas || []).length ? ` · ▲ ${(reglas.mas || []).length}` : ''}{(reglas.no || []).length ? ` · ✕ ${(reglas.no || []).length}` : ''}</span>}
        {/* SUS PREFERENCIAS (ficha › Cómo le gusta entrenar), si las tiene activadas. */}
        {gusta && <span className="ms-chip" style={{ background: '#E6F2F3', color: '#1F5A62', fontWeight: 600 }}
          title="Lo que le gustaría trabajar más (su ficha). Llena el hueco que deja la fase, siempre detrás de sus condiciones y de lo que pide la fase.">♥ Le gusta: {textoGusta(gusta)}</span>}
        {(estilo.dePaciente.length > 0 || estilo.no.length > 0) && <span className="ms-chip" style={{ background: '#fbecec', color: 'var(--red)' }}
          title="De su ficha › Cómo le gusta entrenar">Sus preferencias{estilo.dePaciente.length ? ` · ${estilo.dePaciente.length} ajuste${estilo.dePaciente.length === 1 ? '' : 's'}` : ''}{estilo.no.length ? ` · ✕ ${estilo.no.length} que no haga` : ''}</span>}
        <span style={{ flex: 1 }} />
        <b style={{ fontSize: 15 }}>{nombre}</b>
        {/* LO NUEVO PRIMERO: prefiere lo que nunca ha hecho o lo que menos hace. Se guarda con
            la configuración, así que se queda puesto. Cambia lo que se elija a partir de ahora
            (rehacer para aplicarlo a lo ya montado). */}
        {/* PARECIDO A LO ANTERIOR: cuánto de la sesión nueva puede ser lo que ya hacía. */}
        {previos.size > 0 && (
          <select className="ms-igual" value={ses.igual == null ? '' : String(ses.igual)} title="Cuánto se parece a lo que ya hacía (sus sesiones activas y las 6 últimas semanas)"
            onChange={e => { const v = e.target.value === '' ? null : Number(e.target.value); guardaSes(sx => { sx.igual = v }, LETRA.slice(0, mesa.nses).split('')) }}>
            <option value="">Parecido a lo anterior: sin preferencia</option>
            <option value="0">Totalmente nuevas</option>
            <option value="25">25 % igual que lo anterior</option>
            <option value="50">50 % igual que lo anterior</option>
            <option value="75">75 % igual que lo anterior</option>
          </select>
        )}
        {/* FAMILIAS DISTINTAS ENTRE SESIONES: el pullover en una sola sesión (A, B y C distintas).
            Apagado, puede salir en varias con distinta forma. */}
        {mesa.nses > 1 && <label className="ms-nov" title="Que cada sesión trabaje ejercicios de familias distintas (no el mismo ejercicio con otra forma en A, B y C)">
          <input type="checkbox" checked={(ses as any).famDist !== false} onChange={e => { const v = e.target.checked; guardaSes(sx => { (sx as any).famDist = v }, LETRA.slice(0, mesa.nses).split('')) }}/>
          Familias distintas entre sesiones
        </label>}
        {/* A SU NIVEL: hasta 1 por encima del nivel de sus ejercicios (esfuerzo y control). */}
        {nivelPersona && <label className="ms-nov" title={`Hasta dónde llega (sus 3 ejercicios más exigentes): esfuerzo ${nivelPersona.techo.esf.toFixed(1)} · control ${nivelPersona.techo.ctrl.toFixed(1)}. Entrena de media a ${nivelPersona.media.esf.toFixed(1)} · ${nivelPersona.media.ctrl.toFixed(1)}. Propone hasta 1 por encima de lo que llega.`}>
          <input type="checkbox" checked={(ses as any).aSuNivel !== false} onChange={e => { const v = e.target.checked; guardaSes(sx => { (sx as any).aSuNivel = v }, LETRA.slice(0, mesa.nses).split('')) }}/>
          A su nivel <small style={{ color: 'var(--grl)' }}>llega a esf {nivelPersona.techo.esf.toFixed(1).replace('.', ',')} · ctrl {nivelPersona.techo.ctrl.toFixed(1).replace('.', ',')}</small>
        </label>}
        <label className="ms-nov" title="Prefiere los ejercicios que nunca ha hecho o que menos hace">
          <input type="checkbox" checked={!!ses.nov} onChange={e => { const v = e.target.checked; guardaSes(s => { s.nov = v }, []) }}/>
          Lo que menos ha hecho
        </label>
        {/* LA MISMA SESIÓN EN OTRA VISTA: lo montado pasa al torno para retocarlo arrastrando
            (y desde allí, a Lista). Se guarda allí con «Guardar como suyo». */}
        {/* LA MISMA SESIÓN EN LA HOJA: todas las montadas, con pestañas A·B·C… (y en la vista
            torno de la hoja, en columnas). Al guardar allí se crean y se ponen en sus citas. */}
        {/* AUTOMÁTICO | HOJA: las dos vistas de las mismas sesiones, y se ve en cuál estás. */}
        <span style={{ display: 'inline-flex', background: 'var(--bl)', borderRadius: 99, padding: 3, gap: 2 }}>
          <button type="button" className="chip-sel on" style={{ border: 0 }}>Automático</button>
          <button type="button" className="chip-sel" style={{ border: 0, background: 'transparent' }} title="Abrir estas sesiones en la hoja para retocarlas"
            onClick={async () => { await guardarYa(); setEnHoja(mont.map((M, si) => ({ nombre: `${nombreFase} · Sesión ${LETRA[si]}`, partes: aPartes(M, cat, cfg, objs) }))) }}>Hoja</button>
        </span>
        <button className="btn btn-s btn-sm" onClick={rehacer}>↻ Rehacer lo no fijado</button>
        <button className="btn btn-p btn-sm" onClick={() => setVelo('crear')}>Dar por buenas y asignar a sus citas</button>
      </div>
      <div className="ms-res">
        {/* CUÁNTAS SESIONES DISTINTAS, aquí mismo (antes solo en la mesa, en Más ajustes). */}
        <div><div className="k">Sesiones</div><b>{mesa.nses} distintas</b>
          <span style={{ display: 'inline-flex', gap: 4, marginLeft: 8, verticalAlign: 'middle' }}>
            <button type="button" className="btn btn-t btn-sm" style={{ padding: '0 9px' }} disabled={mesa.nses <= 1} title="Una sesión menos"
              onClick={() => cambiaNses(mesa.nses - 1)}>−</button>
            <button type="button" className="btn btn-t btn-sm" style={{ padding: '0 9px' }} disabled={mesa.nses >= Math.min(LETRA.length, GI.length || LETRA.length)} title="Una sesión más"
              onClick={() => cambiaNses(mesa.nses + 1)}>+</button>
          </span>{mesa.rep > 1 && <span className="g"> · reparte todo cada {mesa.rep}: {bloques(mesa).map(b => b.join('+')).join(' · ')}</span>}</div>
        <div><div className="k">Trabajo por sesión</div><b>{segTxt(minSes)}</b> <span className="g">de {dur} min</span>
          {/* SU RITMO: decide cuánto cabe. Auto = por su historial (con 4 clases o más) o su grupo. */}
          <div className="ms-ritmo" title={`Su grupo trabaja el ${pctGrupo}% de la clase${propio ? `; él, el ${propio.p}% (${propio.n} clases en 3 meses)` : '; él aún no tiene clases apuntadas'}. Se monta con el ${pct}%.`}>
            <span>Tiempo de trabajo</span>
            {(['auto', 'alto', 'medio', 'bajo'] as EleccionRitmo[]).map(r => (
              <button key={r} type="button" className={eleccionRitmo === r ? 'on' : ''}
                onClick={() => guardaSes(sx => { sx.ritmo = r }, LETRA.slice(0, mesa.nses).split(''))}>
                {r === 'auto' ? `Auto · ${conRitmo.fuente === 'a mano' ? '' : conRitmo.ritmo}` : r[0].toUpperCase() + r.slice(1)}</button>
            ))}
          </div>
          {/* DIFICULTAD: tope de estrellas de los ejercicios (esfuerzo y control). El «tiempo de
              trabajo» de arriba es cuánto trabaja en clase, no lo difícil que es. */}
          <div className="ms-ritmo" title="Tope de estrellas de los ejercicios (esfuerzo y control). Baja: hasta 2. Media: hasta 3. Alta: todos.">
            <span>Dificultad</span>
            {(['baja', 'media', 'alta'] as const).map(r => (
              <button key={r} type="button" className={(ses.dif || 'alta') === r ? 'on' : ''}
                onClick={() => guardaSes(sx => { sx.dif = r }, LETRA.slice(0, mesa.nses).split(''))}>
                {r === 'baja' ? 'Baja ≤2★' : r === 'media' ? 'Media ≤3★' : 'Alta'}</button>
            ))}
          </div>
        </div>
        <div style={{ minWidth: 220 }}><div className="k">Estructura</div>{barra(ses.E.todas)}{Object.keys(ses.E).length > 1 && <div className="ms-nota">+ {Object.keys(ses.E).length - 1} con estructura propia</div>}</div>
        <button className="btn btn-s btn-sm" onClick={() => { setSelS(LETRA.slice(0, mesa.nses).split('')); setVelo('estr') }}>Estructura e intensidades</button>
        <div style={{ minWidth: 160 }}><div className="k">Zonas</div>
          <span className="g" style={{ fontSize: 12 }}>{itemsDe(mesa, 'zon').map(z => ({ z, p: pctItem(mesa, 'zon', z) })).sort((a, b) => b.p - a.p).slice(0, 3).map(x => `${nombreZona(x.z)} ${Math.round(x.p)}%`).join(' · ') || 'Sin zonas'}</span></div>
        <button className="btn btn-s btn-sm" onClick={() => { setModoZonas(Object.values((mesa as any).cuantos || {}).some((v: any) => v > 0) ? 'num' : 'pct'); setVelo('zon') }}>Zonas</button>
        {/* LO QUE SE HA APARTADO Y POR QUÉ: que se vea que se ha tenido en cuenta. */}
        {(apartados.length > 0 || cond.momento || cond.fuentes.molestias.length > 0 || cond.fuentes.patologias.length > 0) && (
          <div className="ms-cond" title={apartados.map(c => `${c.nombre}: ${(c.avisos || []).filter(a => a.evitar).map(a => a.texto).join(' · ')}`).join('\n')}>
            <div className="k">Sus condiciones</div>
            <b>{apartados.length ? `${apartados.length} ejercicio${apartados.length === 1 ? '' : 's'} apartado${apartados.length === 1 ? '' : 's'}` : 'Nada que apartar'}</b>
            <span className="g">{[cond.momento, cond.fuentes.molestias.length ? `${cond.fuentes.molestias.length} molestia${cond.fuentes.molestias.length === 1 ? '' : 's'}` : '', cond.fuentes.patologias.length ? `${cond.fuentes.patologias.length} patología${cond.fuentes.patologias.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}</span>
          </div>
        )}
        <span className="ms-nota" style={{ marginLeft: 'auto' }}><b>↻</b> cambiar · <b>📌</b> fijar · toca ejecución o lateralidad para cambiarlas</span>
      </div>

      {avisos.length > 0 && <div style={{ margin: '8px 18px 0', background: 'var(--ambl, #FBF3E2)', border: '1px solid #D4A24E', borderRadius: 12, padding: '8px 12px', fontSize: 12.5, color: '#6B4E00' }}>
        <b>⚠ {avisos.length} aviso{avisos.length === 1 ? '' : 's'} del montaje</b>
        {avisos.length > 2 && <button type="button" onClick={() => setVerAvisos(v => !v)} style={{ marginLeft: 8, border: 0, background: 'none', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' }}>{verAvisos ? 'ver menos' : 'ver todos'}</button>}
        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{(verAvisos ? avisos : avisos.slice(0, 2)).map((t, i) => <li key={i}>{t}</li>)}</ul>
      </div>}
      <div className="ms-cols">
        {mont.map((M, si) => {
          const L = LETRA[si], tot = M.reduce((n, x) => n + x.seg, 0) / 60
          const pide = pideSesion(mesa, si, minSes)
          const fechas = FF.filter((_, i) => sesDe(i) === si)
          const cuenta: Record<string, number> = {}; let n = 0
          M.forEach(x => x.ejs.forEach(e => { cuenta[e.lado] = (cuenta[e.lado] || 0) + 1; n++ }))
          return <div key={si} className="ms-ses">
            <div className="cab" style={{ borderTopColor: colSes(si) }}>
              {/* ESFUERZO Y CONTROL MEDIOS de la sesión (sus ejercicios, por tiempo de trabajo). */}
              {(() => { let se = 0, sc = 0, w = 0; M.forEach(x => x.ejs.forEach(e => { const c = catDe(e.k); if (!c?.nivel?.esf) return; const xt = extrasNivel({ int: e.int, eje: e.eje, lado: e.lado }); se += (c.nivel.esf + xt.esf) * e.trabajo; sc += ((c.nivel.ctrl || 1) + xt.ctrl) * e.trabajo; w += e.trabajo }))
                return w ? <div style={{ float: 'right', fontSize: 12, color: 'var(--gr)' }} title="Media de los ejercicios de la sesión, con lo que suma cómo se hace hoy (estímulo, lateralidad, ejecución), por su tiempo de trabajo">
                  <b style={{ color: '#B8862F' }}>esfuerzo {(se / w).toFixed(1).replace('.', ',')}</b> · <b style={{ color: 'var(--gd)' }}>control {(sc / w).toFixed(1).replace('.', ',')}</b></div> : null })()}
              <h3 style={{ color: colSes(si) }}>Sesión {L} <small>{fechas.length} citas · {fechas.map(fechaCorta).slice(0, 3).join(' · ')}{fechas.length > 3 ? '…' : ''}</small></h3>
              {/* CUÁNTO SE PARECE A LO QUE YA HACÍA: para ver de un vistazo si es muy distinta. */}
              {previos.size > 0 && n > 0 && (() => { const r = M.reduce((t, x) => t + x.ejs.filter(e => e.repetido).length, 0)
                return <div className="ms-igualdad"><b>{Math.round(r / n * 100)} %</b> igual a lo que ya hacía · {r} de {n} ejercicios</div> })()}
              <div className="tiempo"><span>Trabajo</span><span className={'b' + (tot > minSes * 1.08 ? ' mas' : '')}><i style={{ width: Math.min(100, tot / minSes * 100) + '%' }} /></span><b>{segTxt(tot)}</b><span>/ {segTxt(minSes)}</span></div>
              {barra(estDe(L))}
              <button className="ms-mixbtn" onClick={() => { setSelS([L]); setVelo('mix') }}><span>Lateralidad y ejecución</span>
                <small>{ses.MIX[L]?.lat || ses.MIX[L]?.eje ? <b>a mano · </b> : ''}{Object.entries(cuenta).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v / (n || 1) * 100)}%`).join(' · ')}</small></button>
              <div className="cubre">{pide.map(({ el, min: min0 }) => {
                // Las zonas, en la parte principal: su objetivo es el % de ese tiempo y solo cuenta lo de ahí.
                const esZ = el.capa === 'zon', fC = fraccionCentro(estDe(L)), min = esZ ? min0 * fC : min0
                const h = M.reduce((s, x, pi) => s + (esZ && rolDeParte(pi, M.length) !== 'centro' ? 0 : x.ejs.reduce((t, e) => t + (catDe(e.k) && cubre(catDe(e.k)!, el) ? e.trabajo : 0), 0)), 0) / 60, r = min ? h / min : 1
                return <div key={el.capa + el.k} className="cb"><span><span style={{ color: COLC[el.capa] }}>● </span>{el.n}</span>
                  <span className="bb"><i style={{ width: Math.min(100, r * 50) + '%' }} /><u /></span>
                  <span className={'v ' + (r >= 0.8 ? 'ok' : 'no')}>{r >= 0.8 ? '✓ ' : ''}{segTxt(h)}</span></div>
              })}</div>
            </div>
            {M.map((x, pi) => {
              const g = Math.max(2, x.p.g || 3)
              return <div key={pi} className="parte">
                <div className="pn"><span>{x.p.n}{x.p.i.map(i => <i key={i} style={{ background: colInt(i) }}>{nomInt(i)}</i>)}
                  {(x.p.ritmo === 'bloques' || x.p.pareja) && <small style={{ color: 'var(--grl)', marginLeft: 6 }}>{[x.p.ritmo === 'bloques' ? 'por bloques' : '', x.p.pareja ? 'descanso activo' : ''].filter(Boolean).join(' · ')}</small>}</span><span>{segTxt(x.seg / 60)}
                  {/* AÑADIR a esta parte: de lo que admite su intensidad o buscando en toda la biblioteca. */}
                  <button type="button" title="Añadir un ejercicio a esta parte" style={{ marginLeft: 8, border: '1px solid var(--bd)', background: '#fff', borderRadius: 99, padding: '0 8px', cursor: 'pointer', fontFamily: 'inherit' }}
                    onClick={() => { setBusca(''); setCambio({ si, pi, ei: -1 }); setVelo('cambiar') }}>＋</button></span></div>
                {x.p.org !== 'ejercicio' && x.ejs.length > 1 && <div className="org">{x.p.org === 'superserie' ? `Superseries de ${g} en ${g}: seguidos, sin descanso entre ellos` : `Circuitos de ${g} ejercicios · ${Math.max(...x.ejs.map(e => e.series))} vueltas`}</div>}
                {!x.ejs.length && <div className="ms-nota" style={{ padding: '4px 6px' }}>Ningún ejercicio de la biblioteca admite esta intensidad.</div>}
                {x.ejs.map((e, ei) => {
                  const c = catDe(e.k)!, marca = x.p.org === 'superserie' ? String.fromCharCode(65 + Math.floor(ei / g)) + (ei % g + 1) : x.p.org === 'circuito' ? `${Math.floor(ei / g) + 1}.${ei % g + 1}` : ''
                  const borde = x.p.org !== 'ejercicio' ? (ei % g === 0 ? ' ss1' : ei % g === g - 1 || ei === x.ejs.length - 1 ? ' ss2' : ' ssm') : ''
                  return <div key={e.id} className={'ej' + (fijos.has(e.id) ? ' fijo' : '') + borde}>
                    {marca && <span className="marca">{marca}</span>}
                    <div className="img">{c.imagen_url ? <img src={c.imagen_url} alt="" /> : null}</div>
                    <div>
                      <div className="nm">{c.nombre}{e.lado === 'Unilateral' ? <span className="uni">×2</span> : e.lado === 'Alterno' ? <span className="uni" style={{ color: '#2F8F83' }}>×1,5</span> : null}</div>
                      <div className="dosis">{e.series} × {e.seg ? `${e.seg} s` : e.reps}{e.lado !== 'Bilateral' ? ' / lado' : ''}{e.peso ? ` · ${e.peso} kg` : ''} <span>· {segTxt(e.trabajo / 60)}</span>
                        {e.aSuMedida && <span className="medida" title="Series, repeticiones y peso de la última vez que lo hizo, dentro del rango de la intensidad">a su medida</span>}</div>
                      <div className="tags">
                        {e.eje && <button className="tag tq" style={{ background: EJEC[e.eje] || '#6E716C', borderColor: EJEC[e.eje] || '#6E716C', color: '#fff' }}
                          onClick={ev => { ev.stopPropagation(); const r = (ev.currentTarget as HTMLElement).getBoundingClientRect(); setMenu({ id: e.id, k: e.k, campo: 'eje', ops: opcionesEje(cfg, e.int), x: r.left, y: r.bottom + 4 }) }}>{nomEje(e.eje)} ▾</button>}
                        <button className="tag tq" style={{ borderColor: 'var(--n)', color: 'var(--n)' }}
                          onClick={ev => { ev.stopPropagation(); const r = (ev.currentTarget as HTMLElement).getBoundingClientRect(); setMenu({ id: e.id, k: e.k, campo: 'lado', ops: LADOS, x: r.left, y: r.bottom + 4 }) }}>{e.lado} ▾</button>
                        {/* SERIES (en circuito, las vueltas del grupo) y CÓMO SE MIDE. Las etiquetas de zona,
                            movimiento y objetivo se quitan: no se entendía para qué estaban. */}
                        <button className="tag tq" style={{ borderColor: 'var(--n)', color: 'var(--n)' }} title={x.p.org === 'circuito' ? 'Vueltas del circuito' : 'Series'}
                          onClick={ev => { ev.stopPropagation(); const r = (ev.currentTarget as HTMLElement).getBoundingClientRect(); setMenu({ id: e.id, k: e.k, campo: 'series', ops: ['1', '2', '3', '4', '5', '6'], x: r.left, y: r.bottom + 4 }) }}>{e.series} {x.p.org === 'circuito' ? 'vueltas' : 'series'} ▾</button>
                        <span className="tag" style={{ borderColor: 'var(--bd)', color: 'var(--gr)' }}>{e.seg ? 'por segundos' : 'por repeticiones'}</span>
                        {/* ESFUERZO Y CONTROL del ejercicio (1-5). */}
                        {c.nivel?.esf && (() => { const x = extrasNivel({ int: e.int, eje: e.eje, lado: e.lado })
                          return <span className="tag" title="Esfuerzo y control del ejercicio (rellenas) y lo que suma cómo se hace hoy (transparentes)" style={{ borderColor: 'var(--bd)', color: 'var(--gr)', display: 'inline-flex', gap: 6 }}>
                            <Estrellas base={c.nivel.esf} extra={x.esf} tipo="esf" /><Estrellas base={c.nivel.ctrl || 1} extra={x.ctrl} tipo="ctrl" /></span> })()}
                        {c.agarre && <span className="tag" style={{ borderColor: 'var(--bd)', color: 'var(--gr)' }}>agarre {c.agarre}</span>}
                        {/* Coincide con algo suyo: rojo si hay que evitarlo, ámbar si es su zona dolorida. */}
                        {e.repetido && <span className="tag rep" title="Está en sus sesiones activas o lo ha hecho en las 6 últimas semanas">ya lo hacía · {dondePrevio[e.k] || 'hizo uno muy parecido'}</span>}
                        {/* REPETIDO EN LAS NUEVAS: el mismo ejercicio en otra de las sesiones que se están montando. */}
                        {(() => { const otras = mont.map((M2, s2) => s2 !== si && M2.some(x2 => x2.ejs.some(e2 => e2.k === e.k)) ? LETRA[s2] : '').filter(Boolean)
                          return otras.length ? <span className="tag" style={{ borderColor: '#B05A5A', color: '#B05A5A' }} title="El mismo ejercicio está también en otra de las sesiones nuevas">también en {otras.join(', ')}</span> : null })()}
                        {(c.avisos || []).map((a, k) => <span key={'av' + k} className={'tag av' + (a.evitar ? ' ev' : '')} title={a.texto}>⚠ {a.texto}</span>)}
                      </div>
                    </div>
                    <div className="acc">
                      <button title="Cambiar por otro que cubra lo mismo" onClick={() => { setBusca(''); setCambio({ si, pi, ei }); setVelo('cambiar') }}>↻</button>
                      <button className={fijos.has(e.id) ? 'on' : ''} title="Fijar: no se cambia al rehacer" onClick={() => setFijos(f => { const n = new Set(f); n.has(e.id) ? n.delete(e.id) : n.add(e.id); return n })}>📌</button>
                      <button title="Quitar" onClick={() => { elegido.current[`${si}-${pi}`].splice(ei, 1); setVer(v => v + 1) }}>✕</button>
                    </div>
                  </div>
                })}
              </div>
            })}
          </div>
        })}
      </div>

      {menu && <div className="ms-menu" style={{ left: menu.x, top: menu.y }} onClick={e => e.stopPropagation()}>
        {menu.ops.map(o => <button key={o} style={menu.campo === 'eje' ? { borderLeft: `4px solid ${EJEC[o] || '#ccc'}` } : {}} onClick={() => {
          setOv(v => { const n = { ...v }, prev = n[menu.id]?.k === menu.k ? n[menu.id] : { k: menu.k }; n[menu.id] = { ...prev, [menu.campo]: menu.campo === 'series' ? Number(o) : o }; return n }); setMenu(null)
        }}>{menu.campo === 'eje' ? nomEje(o) : o}</button>)}
      </div>}

      {velo === 'cambiar' && cambio && (() => {
        const key = `${cambio.si}-${cambio.pi}`, x = mont[cambio.si][cambio.pi], anadir = cambio.ei < 0
        const k = anadir ? '' : elegido.current[key][cambio.ei], c = anadir ? null : catDe(k)!
        const enParte = new Set(elegido.current[key] || [])
        const q = busca.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        const sinTilde = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        // Buscando: cualquiera de la biblioteca. Sin buscar: los parecidos (cambiar) o los que admiten la intensidad de la parte (añadir).
        const lista: { c: EjCat, enc: number | null }[] = q
          ? cat.filter(e => e.id !== k && !enParte.has(e.id) && sinTilde(e.nombre).includes(q)).slice(0, 60).map(e => ({ c: e, enc: null }))
          : anadir ? cat.filter(e => !e.evitar && !enParte.has(e.id) && x.p.i.some(i => admite(e, i, cfg))).slice(0, 60).map(e => ({ c: e, enc: null }))
          : alternativas(cat, k, x.p, cfg, ets)
        const elegir = (id: string) => { (elegido.current[key] ||= []); if (anadir) elegido.current[key].push(id); else elegido.current[key][cambio.ei] = id; setVer(v => v + 1); setVelo(null) }
        return <Velo titulo={anadir ? 'Añadir a ' + x.p.n : 'Cambiar ' + c!.nombre} sub={`Sesión ${LETRA[cambio.si]} · ${x.p.n} (${x.p.i.map(nomInt).join(', ')})`} onCerrar={() => setVelo(null)} pie={false}>
          <input className="input" autoFocus placeholder="Buscar cualquier ejercicio de la biblioteca…" value={busca} onChange={e => setBusca(e.target.value)} style={{ width: '100%', maxWidth: 420, marginBottom: 8 }} />
          {!lista.length && <div className="ms-nota">No hay ninguno{q ? ' con ese nombre' : ''}.</div>}
          <div className="ms-alts">{lista.map(a => <button key={a.c.id} className="alt" onClick={() => elegir(a.c.id)}>
            <div className="img">{a.c.imagen_url ? <img src={a.c.imagen_url} alt="" /> : null}</div>
            <div>{a.enc != null && <div className="enc">{a.enc}% parecido</div>}<div className="nm">{a.c.nombre}</div>
              {(a.c.avisos || []).filter(v => v.evitar).map((v, j) => <div key={j} style={{ fontSize: 11, color: 'var(--red)' }}>⚠ {v.texto}</div>)}
              <div className="tags">{a.c.zonas.map(z => <span key={z} className="tag" style={{ borderColor: COLC.zon, color: COLC.zon }}>{z}</span>)}{a.c.movs.slice(0, 2).map(m => <span key={m} className="tag" style={{ borderColor: COLC.mov, color: COLC.mov }}>{m}</span>)}</div></div>
          </button>)}</div>
        </Velo>
      })()}

      {velo === 'estr' && <Velo titulo="Estructura e intensidades" sub="las partes de la sesión, cuánto tiempo lleva cada una y con qué intensidad" onCerrar={() => setVelo(null)}>
        <Selector mesa={mesa} sel={selS} setSel={setSelS} />
        <Estructura partes={estDe(selS[0] || 'A')} distintas={selS.some(L => JSON.stringify(estDe(L)) !== JSON.stringify(estDe(selS[0])))} cfg={cfg} minSes={minSes}
          onCambia={nuevas => guardaSes(s => { if (selS.length === mesa.nses) { s.E = { todas: nuevas } } else selS.forEach(L => { s.E[L] = clonar(nuevas) }) }, selS)} />
      </Velo>}

      {velo === 'zon' && (() => {
        const cuantos: Record<string, number> = (mesa as any).cuantos || {}
        const porNum = modoZonas === 'num'
        const fuera = ZPLAN.filter(z => !mesa.z.includes(z.k))
        return <Velo titulo="Zonas" sub="cuánto se trabaja cada zona · al cerrar se rehace lo no fijado" onCerrar={cerrarZonas}>
          <div style={{ display: 'inline-flex', background: 'var(--bl)', borderRadius: 99, padding: 3, gap: 2, marginBottom: 12 }}>
            <button type="button" className={'chip-sel' + (!porNum ? ' on' : '')} style={{ border: 0, ...(porNum ? { background: 'transparent' } : {}) }}
              onClick={() => { setModoZonas('pct'); cambiaZonas(m => { delete (m as any).cuantos }) }}>Por tiempo (%)</button>
            <button type="button" className={'chip-sel' + (porNum ? ' on' : '')} style={{ border: 0, ...(!porNum ? { background: 'transparent' } : {}) }}
              onClick={() => setModoZonas('num')}>Por número de ejercicios</button>
          </div>
          {!porNum ? <div style={{ display: 'grid', gap: 10, maxWidth: 620 }}>
            {itemsDe(mesa, 'zon').map(z => { const p = pctItem(mesa, 'zon', z)
              return <div key={z} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 48px 28px', gap: 10, alignItems: 'center' }}>
                <span style={{ fontSize: 13 }}>{nombreZona(z)}</span>
                <input type="range" min={0} max={100} value={p} style={{ background: `linear-gradient(to right,var(--g) ${p}%,var(--bl) ${p}%)` }}
                  onChange={e => cambiaZonas(m => ponPctItem(m, 'zon', z, +e.target.value))} />
                <b style={{ fontSize: 13, textAlign: 'right' }}>{Math.round(p)}%</b>
                <button type="button" title="Quitar esta zona" style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--red)', fontSize: 15 }}
                  onClick={() => cambiaZonas(m => { m.z = m.z.filter(k => k !== z); delete m.wi.zon[z] })}>✕</button>
              </div> })}
            {itemsDe(mesa, 'zon').length > 1 && <button className="btn btn-t btn-sm" style={{ justifySelf: 'start' }} onClick={() => cambiaZonas(m => { m.wi.zon = {} })}>Igualar</button>}
            {fuera.length > 0 && <div style={{ fontSize: 12.5, color: 'var(--gr)' }}>Añadir: {fuera.map(z => <button key={z.k} type="button" className="chip-sel" style={{ marginLeft: 6 }}
              onClick={() => cambiaZonas(m => { m.z = [...m.z, z.k] })}>+ {z.n}</button>)}</div>}
          </div> : <div style={{ display: 'grid', gap: 8, maxWidth: 420 }}>
            <div className="ms-nota" style={{ margin: 0 }}>Cuántos ejercicios <b>como mínimo</b> de cada zona en la parte principal de cada sesión. Primero pone esos y luego llena el tiempo con lo demás (el calentamiento y la vuelta a la calma van aparte).</div>
            {ZPLAN.map(z => { const n = cuantos[z.k] || 0
              const pon = (v: number) => cambiaZonas(m => { const c = { ...((m as any).cuantos || {}) }; if (v > 0) c[z.k] = v; else delete c[z.k]; (m as any).cuantos = c; if (v > 0 && !m.z.includes(z.k)) m.z = [...m.z, z.k] })
              return <div key={z.k} style={{ display: 'grid', gridTemplateColumns: '150px auto', gap: 10, alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: n ? 'var(--n)' : 'var(--grl)' }}>{z.n}</span>
                <span className="seg2"><button onClick={() => pon(Math.max(0, n - 1))}>−</button><button className={n ? 'on' : ''}>{n}</button><button onClick={() => pon(Math.min(8, n + 1))}>+</button></span>
              </div> })}
            <div style={{ fontSize: 12.5, color: 'var(--gr)' }}>Total: <b>{Object.values(cuantos).reduce((a, b) => a + b, 0)}</b> ejercicios en la parte principal</div>
          </div>}
        </Velo> })()}

      {velo === 'mix' && <Velo titulo="Lateralidad y ejecución" sub="qué parte de los ejercicios va de cada manera" onCerrar={() => setVelo(null)}>
        <Selector mesa={mesa} sel={selS} setSel={setSelS} />
        <Mezcla mix={ses.MIX[selS[0]] || {}} cfg={cfg} usadas={new Set(mont[LETRA.indexOf(selS[0])]?.flatMap(x => x.ejs.map(e => e.int)) || [])}
          onCambia={m => guardaSes(s => { selS.forEach(L => { s.MIX[L] = clonar(m) }) }, selS)} />
      </Velo>}

      {enHoja && enHoja.length > 0 && <ModalEditarSesion
        sesion={{ paciente_id: pid, nombre: enHoja[0].nombre, descripcion: '', partes: enHoja[0].partes }}
        grupo={enHoja} faseId={faseId} ejercicios={ejs} etiquetas={ets} paraPaciente={pid}
        onGuardado={() => {}} onCerrar={() => setEnHoja(null)}
        alGuardarGrupo={l => crear(l)} volver={{ texto: 'Automático', onVolver: l => { deHoja(l); setEnHoja(null) } }}/>}
      {velo === 'crear' && <Velo titulo="Dar por buenas" sub={GI.length ? `${mesa.nses} sesiones en ${GI.length} citas de ${nombreFase}` : `${mesa.nses} sesiones de ${nombreFase}, sin citas todavía: quedan listas y se activan desde el ciclo`} onCerrar={() => setVelo(null)} pie={false}>
        <div className="ms-ctl">
          <div className="ms-sescrear">{Array.from({ length: mesa.nses }, (_, si) => <div key={si} style={{ borderTopColor: colSes(si) }}>
            <b style={{ color: colSes(si) }}>{nombreFase} · Sesión {LETRA[si]}</b>
            <span>{mont[si].reduce((n, x) => n + x.ejs.length, 0)} ejercicios · {segTxt(mont[si].reduce((n, x) => n + x.seg, 0) / 60)}</span>
            <span>{FF.filter((_, i) => sesDe(i) === si).map(fechaCorta).join(' · ')}</span></div>)}</div>
          {yaTienen - quedan > 0 && <div className="ms-aviso">⚠ {yaTienen - quedan} de estas citas ya tienen una sesión puesta: se cambiará por la nueva.</div>}
          {quedan > 0 && <div className="ms-aviso" style={{ background: 'var(--gl)' }}>{quedan} cita{quedan === 1 ? '' : 's'} se queda{quedan === 1 ? '' : 'n'} con su sesión (abajo, «Mantener»).</div>}
          {/* ¿Y LAS QUE YA TENÍA? Una a una: finalizarla o dejarla activa. */}
          {activas.length > 0 && (
            <div className="ms-viejas">
              <b>Sus sesiones activas</b> <span style={{ color: 'var(--gr)', fontSize: 12 }}>
                {programar ? `· las que se finalicen lo harán el ${fechaCorta(empiezaFase)}, cuando empieza ${nombreFase}` : '· las finalizadas se pueden reactivar desde su ficha'}</span>
              {activas.map(a => { const f = finDe(a)
                return <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span style={{ flex: 1, minWidth: 0 }}>{a.nombre}{a.fija ? (a.estrella ? ' ★' : ' 🔒') : ''}{deAnterior.has(a.id) ? <small style={{ color: 'var(--grl)' }}> · fase anterior</small> : ''}</span>
                  {/* SUS CITAS: si se deja activa, ¿se queda en sus citas o entra la nueva? */}
                  {!f && citasDe(a.id) > 0 && (() => { const mt = mantieneDe(a)
                    return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--gr)' }}>{citasDe(a.id)} cita{citasDe(a.id) === 1 ? '' : 's'}:
                      <span style={{ display: 'inline-flex', background: 'var(--bl)', borderRadius: 99, padding: 2, gap: 2 }}>
                        <button type="button" className={'chip-sel' + (mt ? ' on' : '')} style={{ border: 0, ...(mt ? {} : { background: 'transparent' }) }} onClick={() => setMantiene(x => ({ ...x, [a.id]: true }))}>Mantener</button>
                        <button type="button" className={'chip-sel' + (!mt ? ' on' : '')} style={{ border: 0, ...(!mt ? {} : { background: 'transparent' }) }} onClick={() => setMantiene(x => ({ ...x, [a.id]: false }))}>Poner la nueva</button>
                      </span></span> })()}
                  <span style={{ display: 'inline-flex', background: 'var(--bl)', borderRadius: 99, padding: 2, gap: 2 }}>
                    <button type="button" className={'chip-sel' + (f ? ' on' : '')} style={{ border: 0, ...(f ? {} : { background: 'transparent' }) }} onClick={() => setFin(x => ({ ...x, [a.id]: true }))}>Finalizar</button>
                    <button type="button" className={'chip-sel' + (!f ? ' on' : '')} style={{ border: 0, ...(!f ? {} : { background: 'transparent' }) }} onClick={() => setFin(x => ({ ...x, [a.id]: false }))}>Dejar activa</button>
                  </span>
                </div> })}
            </div>
          )}
          {error && <div className="ms-aviso" style={{ background: '#FBE9E4' }}>{error}</div>}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn btn-s" onClick={() => setVelo(null)}>Seguir retocando</button>
            <button className="btn btn-p" disabled={creando} onClick={() => crear()}>{creando ? 'Creando…' : 'Crear y asignar'}</button>
          </div>
        </div>
      </Velo>}
    </div>
  )
}

// =========================================================================
function Velo({ titulo, sub, onCerrar, children, pie = true }: { titulo: string, sub?: string, onCerrar: () => void, children: React.ReactNode, pie?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onCerrar])
  return <div className="ms-velo">
    <div className="vh"><b>{titulo}</b>{sub && <span>{sub}</span>}<span style={{ flex: 1 }} /><button className="ms-x" onClick={onCerrar}>✕</button></div>
    <div className="vc">{children}</div>
    {pie && <div className="pie"><button className="btn btn-p" onClick={onCerrar}>Listo</button></div>}
  </div>
}

/** A qué sesiones se aplica: todas, por bloque, las que trabajan lo mismo, o sueltas. */
function Selector({ mesa, sel, setSel }: { mesa: Mesa, sel: string[], setSel: (l: string[]) => void }) {
  const todas = LETRA.slice(0, mesa.nses).split('')
  const grupos: [string, string[]][] = [['Todas', todas]]
  if (mesa.rep > 1) bloques(mesa).forEach((b, i) => grupos.push([`Bloque ${i + 1}`, b]))
  // sesiones con el mismo contenido (mismo reparto en la mesa)
  const por: Record<string, string[]> = {}
  todas.forEach((L, si) => { const f = pideSesion(mesa, si, 1).map(x => x.el.n).join(' · '); (por[f] ||= []).push(L) })
  Object.entries(por).filter(([, l]) => l.length > 1 && l.length < todas.length).forEach(([f, l]) => grupos.push([f, l]))
  const igual = (a: string[]) => a.length === sel.length && a.every(x => sel.includes(x))
  return <>
    <div className="ms-lbl" style={{ marginTop: 0 }}>Aplicar a</div>
    <div className="ms-tabs">{grupos.map(([n, l]) => <button key={n + l.join()} className={'tab' + (igual(l) ? ' on' : '')} onClick={() => setSel(l)}>{n} <small>{l.join('+')}</small></button>)}</div>
    <div className="ms-tabs">{todas.map((L, i) => { const on = sel.includes(L); return <button key={L} className={'tab' + (on ? ' on' : '')} style={on ? { background: colSes(i), borderColor: colSes(i) } : {}}
      onClick={() => setSel(on ? (sel.length > 1 ? sel.filter(x => x !== L) : sel) : [...sel, L])}>{on ? '✓ ' : ''}Sesión {L}</button> })}
      <span className="ms-nota" style={{ alignSelf: 'center' }}>toca para sumar o quitar sesiones</span></div>
  </>
}

/** Barra con asas: arrastrar una pasa % solo entre los dos tramos que separa (siempre suma 100). */
function Barra({ ent, cols, edit, onFin, alto = 40 }: { ent: [string, number, string?][], cols: (k: string) => string, edit: boolean, onFin: (v: Record<string, number>) => void, alto?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [vals, setVals] = useState<number[] | null>(null)
  const t = ent.reduce((n, [, v]) => n + v, 0) || 1
  const ps = vals || ent.map(([, v]) => v / t * 100)
  let acc = 0
  return <div className="ms-bar" ref={ref} style={{ height: alto }}>
    {ent.map(([k, , et], j) => { const p = ps[j]; acc += p; const izq = acc; return [
      <div key={k} className="sg" style={{ width: p + '%', background: cols(k) }}><b>{et || k}</b><span>{Math.round(p)}%</span></div>,
      edit && j < ent.length - 1 && <div key={k + 'a'} className="asa" style={{ left: izq + '%' }} onPointerDown={e => {
        const el = e.currentTarget; el.setPointerCapture(e.pointerId)
        const base = ent.map(([, v]) => v / t * 100), ini = base.slice(0, j).reduce((n, v) => n + v, 0), par = base[j] + base[j + 1]
        let cur = base
        el.onpointermove = ev => { const r = ref.current!.getBoundingClientRect(); const v = Math.max(0, Math.min(par, Math.round((ev.clientX - r.left) / r.width * 100 - ini))); cur = base.slice(); cur[j] = v; cur[j + 1] = par - v; setVals(cur) }
        el.onpointerup = () => { el.onpointermove = null; setVals(null); onFin(Object.fromEntries(ent.map(([k2], i) => [k2, Math.round(cur[i])]))) }
      }} />] })}
  </div>
}

function Estructura({ partes, distintas, cfg, minSes, onCambia }: { partes: ParteEst[], distintas: boolean, cfg: any, minSes: number, onCambia: (p: ParteEst[]) => void }) {
  const ed = (fn: (b: ParteEst[]) => void) => { const b = clonar(partes); fn(b); onCambia(b) }
  const ints = cfg.intensidades.filter((i: any) => i.id !== 'lib')
  const colI = (id: string) => cfg.intensidades.find((i: any) => i.id === id)?.color || '#A9ABA6'
  const [zonasDe, setZonasDe] = useState<number | null>(null)
  return <div className="ms-ctl">
    {distintas && <div className="ms-nota" style={{ color: '#C9A227' }}>Las elegidas tienen estructuras distintas: al tocar algo se igualan a la primera.</div>}
    <div className="ms-lbl">Reparto del tiempo · arrastra las asas blancas</div>
    <Barra ent={partes.map((p, i) => [String(i), p.p, `${p.n} · ${segTxt(minSes * p.p / 100)}`] as [string, number, string])} cols={k => colI(partes[+k].i[0])} edit
      onFin={v => ed(b => b.forEach((p, i) => { p.p = v[String(i)] }))} />
    <div className="ms-lbl">Partes</div>
    {partes.map((x, i) => <div key={i} className="ms-pcard">
      <div className="ms-pfila"><span className="dot" style={{ background: colI(x.i[0]) }} />
        <input className="input" value={x.n} onChange={e => ed(b => { b[i].n = e.target.value })} />
        <span className="ms-nota"><b style={{ color: 'var(--n)' }}>{x.p}%</b> · {segTxt(minSes * x.p / 100)}</span>
        <span className="ints">{ints.map((I: any) => { const on = x.i.includes(I.id); return <button key={I.id} className={on ? 'on' : ''} style={on ? { background: I.color } : {}}
          onClick={() => ed(b => { const y = b[i]; y.i = on ? y.i.filter(z => z !== I.id) : [...y.i, I.id]; if (!y.i.length) y.i = [I.id] })}>{I.nombre}</button> })}</span>
        <span className="acc2"><button disabled={i === 0} onClick={() => ed(b => { [b[i], b[i - 1]] = [b[i - 1], b[i]] })}>↑</button><button disabled={i === partes.length - 1} onClick={() => ed(b => { [b[i], b[i + 1]] = [b[i + 1], b[i]] })}>↓</button>
          <button disabled={partes.length < 2} onClick={() => ed(b => { const q = b[i].p; b.splice(i, 1); b[Math.max(0, i - 1)].p += q })}>✕</button></span>
      </div>
      <div className="ms-pfila2">Organización <span className="seg2">{([['ejercicio', 'Ejercicio a ejercicio'], ['superserie', 'Superserie'], ['circuito', 'Circuito']] as const).map(([k, t]) =>
        <button key={k} className={x.org === k ? 'on' : ''} onClick={() => ed(b => { b[i].org = k; (b[i] as any).orgMano = true })}>{t}</button>)}</span>
        {x.org !== 'ejercicio' && <> de <span className="seg2"><button onClick={() => ed(b => { b[i].g = Math.max(2, (b[i].g || 3) - 1) })}>−</button><button className="on">{x.g || 3}</button><button onClick={() => ed(b => { b[i].g = Math.min(6, (b[i].g || 3) + 1) })}>+</button></span> en {x.g || 3}</>}
        {/* SERIES DE LA PARTE (vueltas en circuito), para todos sus ejercicios. «Auto» = las de cada uno. */}
        <span style={{ marginLeft: 10 }}>{x.org === 'circuito' ? 'Vueltas' : 'Series'} <span className="seg2">
          <button onClick={() => ed(b => { const v = (b[i].s || 0) - 1; b[i].s = v > 0 ? v : undefined })}>−</button>
          <button className="on">{x.s || 'auto'}</button>
          <button onClick={() => ed(b => { b[i].s = Math.min(8, (b[i].s || 2) + 1) })}>+</button></span></span>
      </div>
      {/* RITMO DE LA PARTE: rotando zonas o por bloques; y el descanso activo entre principales. */}
      <div className="ms-pfila2">Ritmo <span className="seg2">{([['mezcla', 'Mezclado'], ['bloques', 'Por bloques']] as const).map(([k, t]) =>
        <button key={k} className={(x.ritmo || 'mezcla') === k ? 'on' : ''} title={k === 'mezcla' ? 'Va rotando zonas: pierna, abdomen, brazo…' : 'Primero todo lo de una zona y luego la siguiente'}
          onClick={() => ed(b => { b[i].ritmo = k })}>{t}</button>)}</span>
        <label style={{ marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} title="Detrás de cada ejercicio principal, uno corto de control o equilibrio (descanso activo)">
          <input type="checkbox" checked={!!x.pareja} onChange={e => ed(b => { b[i].pareja = e.target.checked || undefined })}/> Descanso activo</label>
        <label style={{ marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }} title="En las partes principales, los ejercicios con un esfuerzo parecido (a 1 del más exigente). Quitado, puede mezclar esfuerzos muy distintos.">
          <input type="checkbox" checked={x.parejaDif !== false} onChange={e => ed(b => { b[i].parejaDif = e.target.checked ? undefined : false })}/> Dificultad pareja</label>
        {/* NÚMERO POR ZONA EN ESTA PARTE (si no, vale el de Zonas para las principales). */}
        {(() => { const n = Object.entries(x.cuantos || {}).filter(([, v]) => v > 0)
          return <button type="button" className="chip-sel" style={{ marginLeft: 12 }} onClick={() => setZonasDe(zonasDe === i ? null : i)}>
            {n.length ? n.map(([k, v]) => `${v} ${nombreZona(k).toLowerCase()}`).join(' · ') : 'Número por zona'} {zonasDe === i ? '▴' : '▾'}</button> })()}
      </div>
      {zonasDe === i && <div className="ms-pfila2" style={{ flexWrap: 'wrap', gap: 10 }}>
        {ZPLAN.map(z => { const n = x.cuantos?.[z.k] || 0
          const pon = (v: number) => ed(b => { const c = { ...(b[i].cuantos || {}) }; if (v > 0) c[z.k] = v; else delete c[z.k]; b[i].cuantos = Object.keys(c).length ? c : undefined })
          return <span key={z.k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: n ? 'var(--n)' : 'var(--grl)' }}>{z.n}
            <span className="seg2"><button onClick={() => pon(Math.max(0, n - 1))}>−</button><button className={n ? 'on' : ''}>{n}</button><button onClick={() => pon(Math.min(8, n + 1))}>+</button></span></span> })}
      </div>}
    </div>)}
    <button className="ms-ch" onClick={() => ed(b => { const m = b.reduce((a, x) => (x.p > a.p ? x : a), b[0]), q = Math.min(10, Math.floor(m.p / 2)); m.p -= q; b.push({ n: 'Parte nueva', p: q, i: ['hiper'], org: 'ejercicio', g: 3 }) })}>+ Añadir parte</button>
    <div className="ms-nota">Cada parte llena su % del tiempo de trabajo con ejercicios: 2 series cada uno y 4 en fuerza. La intensidad decide la dosis y qué ejercicios caben. Ejecución y lateralidad se cambian en cada ejercicio y luego en el taller.</div>
  </div>
}

function Mezcla({ mix, cfg, usadas, onCambia }: { mix: MixSes, cfg: any, usadas: Set<string>, onCambia: (m: MixSes) => void }) {
  const ed = (fn: (m: MixSes) => void) => { const m = clonar(mix); fn(m); onCambia(m) }
  const nomE = (id: string) => cfg.ejecuciones.find((e: any) => e.id === id)?.nombre || id
  return <div className="ms-ctl">
    <div className="ms-lbl">Lateralidad</div>
    <div className="ms-mixrow"><b>Todos los ejercicios</b>
      <span className="seg2"><button className={mix.lat ? '' : 'on'} onClick={() => ed(m => { delete m.lat })}>Biblioteca</button><button className={mix.lat ? 'on' : ''} onClick={() => ed(m => { m.lat = { Bilateral: 60, Unilateral: 25, Alterno: 15 } })}>A mano</button></span>
      {mix.lat ? <Barra alto={32} ent={LADOS.map(l => [l, mix.lat![l] || 0] as [string, number])} cols={k => LATC[k]} edit onFin={v => ed(m => { m.lat = v })} /> : <span className="ms-nota">cada ejercicio con la de la biblioteca</span>}
    </div>
    <div className="ms-lbl">Ejecución por capacidad</div>
    {cfg.intensidades.filter((i: any) => i.id !== 'lib').map((I: any) => {
      const ops = opcionesEje(cfg, I.id), man = mix.eje?.[I.id], base = man || MIX_DEFECTO[I.id] || {}
      const ent = ops.map(o => [o, base[o] || 0, nomE(o)] as [string, number, string]).filter(([, v]) => man || v > 0)
      return <div key={I.id} className={'ms-mixrow' + (usadas.has(I.id) ? '' : ' apag')}>
        <span><b style={{ color: I.color }}>{I.nombre}</b>{!usadas.has(I.id) && <small>no está en esta sesión</small>}</span>
        {ops.length ? <>
          <span className="seg2"><button className={man ? '' : 'on'} onClick={() => ed(m => { if (m.eje) { delete m.eje[I.id]; if (!Object.keys(m.eje).length) delete m.eje } })}>Ajustes</button>
            <button className={man ? 'on' : ''} onClick={() => ed(m => { m.eje ||= {}; m.eje[I.id] = Object.fromEntries(ops.map(o => [o, (MIX_DEFECTO[I.id] || {})[o] || 0])) })}>A mano</button></span>
          {ent.length ? <Barra alto={32} ent={ent} cols={k => EJEC[k] || '#A9ABA6'} edit={!!man} onFin={v => ed(m => { m.eje![I.id] = v })} /> : <span className="ms-nota">—</span>}
        </> : <span className="ms-nota">sin ejecución</span>}
      </div>
    })}
    <div className="ms-nota">«Ajustes» usa la mezcla por defecto de cada capacidad. Arrastra las asas para repartir a mano. Tocar la etiqueta de un ejercicio manda sobre esto.</div>
  </div>
}

const CSS = `
  .ms-igual { font-family:inherit; font-size:12.5px; padding:5px 10px; border:1px solid var(--bd); border-radius:99px; background:#fff; color:var(--gr) }
  .ms-igualdad { font-size:12px; color:var(--gr); margin:2px 0 4px } .ms-igualdad b { color:var(--n) }
  .tag.rep { border-color:#8C6BB1; color:#8C6BB1; background:#F4EFFA } .dosis .medida { margin-left:6px; font-size:10px; padding:1px 7px; border-radius:99px; background:var(--gl); color:var(--gd) }
  .ms-ritmo { display:flex; align-items:center; gap:4px; margin-top:5px; flex-wrap:wrap } .ms-ritmo span { font-size:10px; text-transform:uppercase; letter-spacing:.05em; color:var(--grl); margin-right:2px }
  .ms-ritmo button { font-family:inherit; font-size:11.5px; padding:2px 9px; border-radius:99px; border:1px solid var(--bd); background:#fff; cursor:pointer; color:var(--gr) } .ms-ritmo button.on { background:var(--g); border-color:var(--g); color:#fff }
  .ms-viejas { display:flex; flex-direction:column; gap:6px; font-size:13px; background:var(--bl); border-radius:12px; padding:10px 12px } .ms-viejas label { display:flex; gap:7px; align-items:flex-start; cursor:pointer; color:var(--gr); line-height:1.4 }
  .ms-cond { min-width:180px } .ms-cond .k { font-size:10px; text-transform:uppercase; letter-spacing:.05em; color:var(--grl) } .ms-cond .g { display:block; font-size:12px; color:var(--gr) }
  .tag.av { border-color:#D9B85C; color:#7A5800; background:#FFF8E6 } .tag.av.ev { border-color:#C0504D; color:#C0504D; background:#FBEAEA }
  .ms-nov { display:inline-flex; align-items:center; gap:6px; font-size:12.5px; color:var(--gr); cursor:pointer; padding:5px 10px; border:1px solid var(--bd); border-radius:99px; background:#fff }
.ms{background:#fff;border-radius:14px;overflow:hidden}
.ms-top{display:flex;align-items:center;gap:10px;padding:10px 18px;border-bottom:1px solid var(--bd);flex-wrap:wrap}
.ms-chip{font-size:11.5px;padding:3px 10px;border-radius:99px;background:var(--gl);color:var(--gd)}
.ms-res{display:flex;gap:18px;padding:12px 18px;border-bottom:1px solid var(--bd);align-items:center;flex-wrap:wrap}
.ms-res .k{font-size:11px;color:var(--grl);text-transform:uppercase;letter-spacing:.05em}.ms-res b{font-size:15px}.ms-res .g{color:var(--gr)}
.ms-nota{font-size:11.5px;color:var(--grl);line-height:1.4}
.ms-lbl{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--grl);margin:14px 0 6px;font-weight:600}
.ms-estr{display:flex;gap:3px;margin-top:6px}
.ms-estr span{height:18px;border-radius:5px;display:flex;align-items:center;justify-content:center;font-size:9.5px;color:#fff;font-weight:600;overflow:hidden;white-space:nowrap;padding:0 4px}
.ms-cols{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(330px,1fr);gap:14px;padding:16px 18px;overflow-x:auto;align-items:start}
.ms-ses{border:1px solid var(--bd);border-radius:18px;background:#fff;overflow:hidden}
.ms-ses .cab{padding:12px 14px 10px;border-top:5px solid}
.ms-ses h3{margin:0;font-size:17px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.ms-ses h3 small{font-size:11px;color:var(--grl);font-weight:400}
.tiempo{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:11.5px;color:var(--gr)}
.tiempo .b{flex:1;height:8px;border-radius:8px;background:var(--bl);overflow:hidden}.tiempo .b i{display:block;height:100%;background:var(--g);border-radius:8px}.tiempo .b.mas i{background:#E8A33D}
.ms-mixbtn{display:flex;flex-direction:column;align-items:flex-start;gap:1px;width:100%;margin-top:8px;border:1px dashed var(--bd);border-radius:10px;background:#fff;padding:6px 10px;text-align:left;cursor:pointer;font-family:inherit}
.ms-mixbtn span{font-size:12px;font-weight:600;color:var(--gd)}.ms-mixbtn small{font-size:10.5px;color:var(--gr)}.ms-mixbtn:hover{border-color:var(--g)}
.cubre{margin-top:8px;display:flex;flex-direction:column;gap:3px}
.cb{display:grid;grid-template-columns:1fr 80px 80px;gap:6px;align-items:center;font-size:11.5px}
.cb .bb{height:5px;border-radius:4px;background:var(--bl);position:relative}.cb .bb i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--g)}
.cb .bb u{position:absolute;left:50%;top:-3px;bottom:-3px;width:2px;background:var(--n);opacity:.5}
.cb .v{text-align:right;color:var(--gr);white-space:nowrap}.cb .v.ok{color:var(--gd)}.cb .v.no{color:#C9A227}
.parte{border-top:1px solid var(--bd);padding:8px 10px 10px}
.parte .pn{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--grl);font-weight:600;margin:2px 4px 6px;display:flex;justify-content:space-between;gap:6px}
.parte .pn i{font-style:normal;font-weight:600;padding:1px 7px;border-radius:99px;color:#fff;text-transform:none;letter-spacing:0;font-size:10px;margin-left:6px}
.org{font-size:11px;color:var(--gd);background:var(--gl);border-radius:8px;padding:4px 8px;margin:0 4px 6px}
.ej{display:grid;grid-template-columns:48px 1fr auto;gap:10px;align-items:center;padding:7px 6px 7px 10px;border-radius:12px;position:relative}
.ej:hover{background:var(--bl)}.ej.fijo{background:var(--gl)}
.ej.ssm{border-left:3px solid var(--g);border-radius:0}.ej.ss1{border-left:3px solid var(--g);border-radius:0 12px 0 0;margin-top:4px}.ej.ss2{border-left:3px solid var(--g);border-radius:0 0 12px 0;margin-bottom:6px}
.marca{position:absolute;left:-2px;top:6px;font-size:10px;font-weight:700;color:#fff;background:var(--gd);border-radius:6px;padding:1px 5px;z-index:1}
.img{width:48px;height:48px;border-radius:10px;overflow:hidden;background:linear-gradient(135deg,#E7F1F2,#D3E6E8)}.img img{width:100%;height:100%;object-fit:cover}
.ej .nm{font-size:13px;font-weight:600;line-height:1.2}.ej .dosis{font-size:11.5px;color:var(--n);margin-top:2px}.ej .dosis span{color:var(--grl)}
.uni{font-size:10px;font-weight:700;color:#8C6BB1;margin-left:4px}
.tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}
.tag{font-size:10px;padding:1px 7px;border-radius:99px;border:1px solid;background:#fff}
.tag.tq{cursor:pointer;font-family:inherit}.tag.tq:hover{box-shadow:0 2px 6px rgba(0,0,0,.12)}
.acc{display:flex;flex-direction:column;gap:4px;opacity:.35;transition:.15s}.ej:hover .acc,.ej.fijo .acc{opacity:1}
.acc button{width:28px;height:28px;border-radius:8px;border:1px solid var(--bd);background:#fff;display:grid;place-items:center;color:var(--gr);font-size:13px;cursor:pointer}
.acc button.on{background:var(--g);border-color:var(--g);color:#fff}
.ms-menu{position:fixed;z-index:90;background:#fff;border:1px solid var(--bd);border-radius:10px;box-shadow:0 10px 26px rgba(38,40,37,.16);padding:4px;display:flex;flex-direction:column;min-width:170px}
.ms-menu button{border:0;background:#fff;text-align:left;padding:7px 10px;border-radius:7px;font-size:12.5px;cursor:pointer;font-family:inherit}.ms-menu button:hover{background:var(--bl)}
.ms-velo{position:fixed;inset:28px;z-index:60;background:rgba(255,255,255,.94);backdrop-filter:blur(4px);border:1px solid var(--bd);border-radius:22px;box-shadow:0 20px 60px rgba(38,40,37,.18);display:flex;flex-direction:column;padding:22px 26px}
.ms-velo .vh{display:flex;align-items:baseline;gap:12px;margin-bottom:6px}.ms-velo .vh b{font-size:20px}.ms-velo .vh span{color:var(--gr)}
.ms-velo .vc{flex:1;overflow:auto;min-height:0}.ms-velo .pie{display:flex;justify-content:flex-end;margin-top:12px}
.ms-x{width:30px;height:30px;border-radius:50%;border:1px solid var(--bd);background:#fff;cursor:pointer}
.ms-ctl{display:flex;flex-direction:column;gap:10px}
.ms-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
.ms-tabs .tab{padding:6px 14px;border-radius:99px;border:1.5px solid var(--bd);background:#fff;font-size:13px;cursor:pointer;font-family:inherit}
.ms-tabs .tab small{opacity:.7;font-size:11px}.ms-tabs .tab.on{color:#fff;background:var(--g);border-color:var(--g)}
.ms-bar{position:relative;border-radius:12px;overflow:hidden;display:flex;touch-action:none;user-select:none;flex:1;min-width:240px}
.ms-bar .sg{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-size:11px;line-height:1.15;white-space:nowrap;overflow:hidden;min-width:0}
.ms-bar .asa{position:absolute;top:0;bottom:0;width:18px;margin-left:-9px;cursor:ew-resize;display:grid;place-items:center;z-index:2}
.ms-bar .asa::after{content:'';width:5px;height:60%;border-radius:3px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.18)}
.ms-pcard{border-bottom:1px dashed var(--bd);padding:6px 0 10px}
.ms-pfila{display:grid;grid-template-columns:14px 1.2fr 110px 1.8fr 96px;gap:10px;align-items:center;padding:4px 0}
.ms-pfila .dot{width:12px;height:12px;border-radius:50%}
.ints{display:flex;gap:4px;flex-wrap:wrap}.ints button{font-size:11.5px;padding:3px 9px;border-radius:99px;border:1px solid var(--bd);background:#fff;cursor:pointer;font-family:inherit}.ints button.on{color:#fff;border-color:transparent}
.acc2{display:flex;gap:4px;justify-content:flex-end}.acc2 button{width:26px;height:26px;border-radius:8px;border:1px solid var(--bd);background:#fff;color:var(--gr);cursor:pointer}.acc2 button:disabled{opacity:.3}
.ms-pfila2{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding-left:24px;font-size:12px;color:var(--gr)}
.seg2{display:inline-flex;border:1px solid var(--bd);border-radius:9px;overflow:hidden}
.seg2 button{border:0;background:#fff;padding:4px 10px;font-size:11.5px;border-right:1px solid var(--bd);cursor:pointer;font-family:inherit;white-space:nowrap}.seg2 button:last-child{border-right:0}.seg2 button.on{background:var(--g);color:#fff}
.ms-ch{align-self:flex-start;padding:6px 12px;border-radius:99px;border:1px solid var(--bd);background:#fff;font-size:13px;cursor:pointer;font-family:inherit}
.ms-mixrow{display:grid;grid-template-columns:180px auto 1fr;gap:12px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--bd)}
.ms-mixrow small{display:block;font-size:10.5px;color:var(--grl)}.ms-mixrow.apag{opacity:.5}
.ms-alts{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;padding:8px 2px}
.ms-alts .alt{border:1.5px solid var(--bd);border-radius:14px;background:#fff;padding:12px;text-align:left;display:grid;grid-template-columns:56px 1fr;gap:10px;cursor:pointer;font-family:inherit}
.ms-alts .alt:hover{border-color:var(--g)}.ms-alts .img{width:56px;height:56px}.ms-alts .enc{font-size:11px;font-weight:700;color:var(--gd)}.ms-alts .nm{font-weight:600}
.ms-sescrear{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.ms-sescrear div{border:1px solid var(--bd);border-top:4px solid;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--gr)}
.ms-aviso{padding:10px 12px;border-radius:10px;background:#FFF4D6;font-size:13px}
`
