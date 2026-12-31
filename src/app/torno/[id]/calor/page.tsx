'use client'
import { fasesDelCiclo, aplicarCiclo } from '@/lib/faseMomento'
import { cargarHistoria } from '@/lib/historiaEjercicios'
import { catalogoEjercicios } from '@/lib/catalogoEjercicios'
import { Ic } from '@/lib/icons'
import CicloMesa from './CicloMesa'
import { Barra, Estructura, Mezcla, CSS_PIEZAS, VeloCaja, VeloZonas, Paso, etiquetasZona } from './PiezasSesion'
import { CSS_MESA } from './cssMesa'
import { leerMoldes, moldeMetodo, mesaDeMolde, type Moldes } from '@/lib/moldes'
import ComoEntrena from '@/app/pacientes/[id]/components/ComoEntrena'
import ProgramaPaciente from '@/components/ficha/ProgramaPaciente'
import MonedaObjetivo from '@/components/MonedaObjetivo'
import { configVacia, MIX_DEFECTO, type ConfigSes } from '@/lib/montarCalor'
import ModalEditarSesion from '@/app/entrenamiento/components/ModalEditarSesion'
import { guardarSesionTorno } from '@/lib/tornoGuardar'
import { VeloAgendaHuecos } from '@/components/AgendaHuecos'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { traerTodo } from '@/lib/paginar'
import { objetivosDePendientes } from '@/lib/propuestas'
import { trabajoPropio, pctConRitmo } from '@/lib/planCalor'
import CosasAMejorar from '@/app/pacientes/[id]/components/CosasAMejorar'
import { usePuede } from '@/lib/permisos'
import { categoriaDe } from '@/lib/etiquetas'
import { useConfigTrabajo } from '@/components/TrabajoEjercicio'
import { ZONAS, MUS_RIG, indices, calcularMapa } from '@/lib/mapaTrabajo'
import type { MapaCalor3D } from '@/lib/anim3d/mapaCalor'
import NebulosaPrograma, { type CitaNeb } from '@/components/ficha/NebulosaPrograma'
import {
  type PlanCalor, type Mesa, type Capa, type TipoFases, planVacio, mesaVacia, clonar,
  TRENES, ZPLAN, nombreZona, grupoDe, MIN_SESIONES_GRUPO, type TrabajoMedio, faseDe, citasDeFase, diasDe,
  CAPAS, itemsDe, activas, pctCapa, pctItem, ponPctItem, lista,
  LETRA, colSes, contenido, bloques, frecTxt, PROGS, CONDS, bajaEn, curva, lineaPrograma,
  minTxt, segTxt, fechaCorta,
} from '@/lib/planCalor'

// ---------------------------------------------------------------------------
// MONTAR CON EL MAPA DE CALOR — la mesa del torno.
//
// Cuatro cartas a la vista, sin cambiar de pantalla (lo que se edita sale en un "velo"
// translúcido encima): alcance (sus citas reales y el cubo), a qué apunta, lo que tiene
// frente a lo que pedimos, y el reparto en sus citas. Se prepara fase a fase.
// El plan se guarda solo (planes_calor). Crear las sesiones es el siguiente paso.
// ---------------------------------------------------------------------------

const COLF_BASE = ['#5A969E', '#E8A33D', '#8C6BB1', '#D9663A', '#3F7880', '#C9A227']
/* CON CICLO, TODAS LAS FASES DEL COLOR DEL CICLO: es el mismo ciclo (ni un color por fase ni
   tonos). Se fija en cada render (lo usan también los velos). */
let COLF = COLF_BASE
const TIPOSF: [TipoFases, string, string][] = [
  ['tiempo', 'Por tiempo', 'cada fase dura sus semanas; avanza con el calendario, se venga o no'],
  ['ses', 'Por sesiones', 'cada fase dura un número de citas'],
  ['eval', 'Por evaluación', 'se pasa de fase al lograr su objetivo o test; la duración es una estimación'],
]
type Velo = null | 'ajustes' | 'neb' | 'obj' | 'mov' | 'zon' | 'tiempo' | 'rank' | 'comp' | 'sesiones' | 'proy' | 'fases' | 'inicio'
const hoyISO = () => new Date().toISOString().slice(0, 10)

export default function CalorPage({ params }: { params: { id: string } }) {
  const pid = params.id
  const router = useRouter()
  const sp = useSearchParams()
  const cfg = useConfigTrabajo()

  // ---------------- datos ----------------
  const [pac, setPac] = useState<any>(null)
  const [citas, setCitas] = useState<{ id: string, fecha: string, hora: string | null }[] | null>(null)
  const [dur, setDur] = useState(50)
  const [tm, setTm] = useState<TrabajoMedio | null>(null)
  const tmViejo = useRef(false)
  const [objSuyos, setObjSuyos] = useState<string[]>([])
  const [objOtros, setObjOtros] = useState<string[]>([])
  /* LO QUE PIDIÓ en su última valoración (objetivos y deseo, escritos con sus palabras):
     a la vista en el bloque Objetivos sin abrirlo, para tenerlo en cuenta al hacer las sesiones. */
  const [pidio, setPidio] = useState<{ fecha: string, objetivos: string[], deseo: string } | null>(null)
  useEffect(() => {
    supabase.from('valoraciones').select('fecha,objetivos,deseo').eq('paciente_id', pid).order('fecha', { ascending: false }).limit(1)
      .then(({ data }: any) => { const v = data?.[0]; if (v) setPidio({ fecha: v.fecha, objetivos: (Array.isArray(v.objetivos) ? v.objetivos : []).filter(Boolean), deseo: v.deseo || '' }) })
  }, [pid])
  /* DE SUS TESTS: lo que salió mal y aún no es un objetivo suyo, traducido al objetivo de
     la biblioteca que lo trabaja (lib/propuestas). Salen aparte, resaltados, para que lo
     que pide un test llegue a los ejercicios sin crear antes el objetivo a mano. */
  const [objTests, setObjTests] = useState<{ nombre: string, porque: string[] }[]>([])
  /* CREAR SUS OBJETIVOS AQUÍ MISMO, desde las cosas a mejorar (los ítems de sus tests que
     no salieron bien), como en su ficha. El que se crea pasa a ser suyo en la mesa. */
  const puedeObj = usePuede()('valoracion')
  const [objIds, setObjIds] = useState<{ id: string, nombre: string }[]>([])
  // Sus objetivos con su foto, para pintarlos con la misma moneda que en la ficha.
  const [objMon, setObjMon] = useState<{ id: string, nombre: string, imagen_url?: string | null }[]>([])
  useEffect(() => {
    supabase.from('pacientes_objetivos').select('objetivo_id,logrado,nombre,objetivos(nombre,imagen_url)').eq('paciente_id', pid)
      .then(({ data }) => setObjMon((data || []).filter((r: any) => !r.logrado && r.objetivos).map((r: any) => ({ id: r.objetivo_id, nombre: r.nombre || r.objetivos.nombre, imagen_url: r.objetivos.imagen_url }))))
  }, [pid, objIds])
  async function recargarObjs() {
    const { data } = await supabase.from('pacientes_objetivos').select('objetivo_id,logrado,nombre,objetivos(nombre)').eq('paciente_id', pid)
    const abiertos = (data || []).filter((r: any) => !r.logrado && r.objetivos)
    const suyos = abiertos.map((r: any) => r.nombre || r.objetivos.nombre)
    setObjIds(abiertos.map((r: any) => ({ id: r.objetivo_id, nombre: r.nombre || r.objetivos.nombre })))
    setObjSuyos(suyos)
    setObjTests((await objetivosDePendientes(pid)).filter(o => !suyos.includes(o.nombre)))
  }
  const [ets, setEts] = useState<any[]>([])
  const [regs, setRegs] = useState<any[]>([])
  const [ejs, setEjs] = useState<Record<string, any>>({})
  const [plan, setPlan] = useState<PlanCalor | null>(null)
  const planId = useRef<string | null>(null)
  const [guardado, setGuardado] = useState<'' | 'guardando' | 'ok' | 'error'>('')
  const [citasAbiertas, setCitasAbiertas] = useState(false)

  const cargarCitas = useCallback(async () => {
    let q = supabase.from('citas').select('id,fecha,hora').eq('paciente_id', pid).gte('fecha', hoyISO()).neq('estado', 'cancelada').order('fecha').order('hora')
    const fin = sp.get('fin')
    if (fin) q = q.lte('fecha', fin)
    const { data } = await q
    setCitas(data || [])
  }, [pid, sp])

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const desde = new Date(Date.now() - 91 * 864e5).toISOString().slice(0, 10)
      const [p, aj, po, ob, et, rg, pl] = await Promise.all([
        supabase.from('pacientes').select('nombre,apellidos,nombre_clinica,fecha_nacimiento,sexo').eq('id', pid).maybeSingle(),
        supabase.from('ajustes').select('clave,valor').in('clave', ['clinica_duracion_clase', 'calor_trabajo_medio']),
        supabase.from('pacientes_objetivos').select('logrado,nombre,objetivos(nombre)').eq('paciente_id', pid),
        supabase.from('objetivos').select('nombre').order('nombre').limit(300),
        supabase.from('etiquetas').select('id,nombre,categoria,padre_id'),
        traerTodo((d, h) => supabase.from('registros_ejercicio').select('fecha,ejercicio_id,series,regimen,sesion_id,capacidad,lado').eq('paciente_id', pid).gte('fecha', desde).order('id').range(d, h)),
        supabase.from('planes_calor').select('id,datos').eq('paciente_id', pid).order('actualizado', { ascending: false }).limit(1),
      ])
      if (!vivo) return
      setPac(p.data)
      const a = Object.fromEntries((aj.data || []).map((x: any) => [x.clave, x.valor]))
      setDur(parseInt(a.clinica_duracion_clase || '50') || 50)
      // Media guardada; si no hay o tiene más de una semana, se recalcula (abajo, con las etiquetas cargadas)
      try { const t = JSON.parse(a.calor_trabajo_medio || ''); if (t?.v === 2) { setTm(t); tmViejo.current = Date.now() - +new Date(t.fecha) > 7 * 864e5 } else tmViejo.current = true } catch { tmViejo.current = true }
      const suyos = (po.data || []).filter((r: any) => !r.logrado && r.objetivos).map((r: any) => r.nombre || r.objetivos.nombre)
      setObjSuyos(suyos)
      const deTests = (await objetivosDePendientes(pid)).filter(o => !suyos.includes(o.nombre))
      setObjTests(deTests)
      recargarObjs()
      setObjOtros(Array.from(new Set((ob.data || []).map((r: any) => r.nombre))).filter((n: any) => !suyos.includes(n) && !deTests.some(t => t.nombre === n)).slice(0, 12) as string[])
      setEts(et.data || [])
      const filas = rg.filas || []
      const ids = Array.from(new Set(filas.map((r: any) => r.ejercicio_id).filter(Boolean)))
      const mapa: Record<string, any> = {}
      await cargarHistoria().catch(() => {})
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await supabase.from('ejercicios').select('id,nombre,trabajo,anatomia,tipo_medida,etiquetas').in('id', ids.slice(i, i + 200))
        ;(data || []).forEach((e: any) => { mapa[e.id] = e })
      }
      if (!vivo) return
      setEjs(mapa); setRegs(filas)
      if (pl.error) setGuardado('error')
      const fila = pl.data?.[0]
      planId.current = fila?.id || null
      // Si lleva ciclo, las fases son las suyas (con sus fechas). Si cambió algo, se guarda ya:
      // la pantalla de crear sesiones lee el plan guardado.
      const base: PlanCalor = fila?.datos?.v === 1 ? fila.datos : planVacio()
      const conCiclo = aplicarCiclo(base, await fasesDelCiclo(pid).catch(() => null))
      if (!vivo) return
      if (conCiclo !== base && planId.current) await supabase.from('planes_calor').update({ datos: conCiclo, actualizado: new Date().toISOString() }).eq('id', planId.current)
      setPlan(conCiclo)
    })()
    cargarCitas()
    // Al volver de la agenda (otra pestaña), se releen las citas
    const foco = () => cargarCitas()
    addEventListener('focus', foco)
    return () => { vivo = false; removeEventListener('focus', foco) }
  }, [pid, cargarCitas])

  // ---------------- trabajo real medio (de lo anotado en el taller) ----------------
  const idxMedio = useMemo(() => indices(ets), [ets])
  useEffect(() => {
    if (!ets.length || !tmViejo.current) return
    tmViejo.current = false
    ;(async () => {
      const desde = new Date(Date.now() - 91 * 864e5).toISOString().slice(0, 10)
      const { filas } = await traerTodo((d, h) => supabase.from('registros_ejercicio').select('paciente_id,fecha,ejercicio_id,series,regimen,sesion_id,capacidad,lado').gte('fecha', desde).order('id').range(d, h))
      const ids = Array.from(new Set((filas || []).map((r: any) => r.ejercicio_id).filter(Boolean))) as string[]
      const pids = Array.from(new Set((filas || []).map((r: any) => r.paciente_id).filter(Boolean))) as string[]
      const ej: Record<string, any> = {}, pa: Record<string, any> = {}
      await cargarHistoria().catch(() => {})
      for (let i = 0; i < ids.length; i += 200) { const { data } = await supabase.from('ejercicios').select('id,trabajo,anatomia,tipo_medida').in('id', ids.slice(i, i + 200)); (data || []).forEach((e: any) => { ej[e.id] = e }) }
      for (let i = 0; i < pids.length; i += 200) { const { data } = await supabase.from('pacientes').select('id,fecha_nacimiento,sexo').in('id', pids.slice(i, i + 200)); (data || []).forEach((p: any) => { pa[p.id] = p }) }
      // Una sesión = un paciente un día. Su trabajo / la duración de la clase.
      const ses: Record<string, any[]> = {}
      ;(filas || []).forEach((r: any) => { (ses[r.paciente_id + '|' + r.fecha] ||= []).push(r) })
      const todos: number[] = [], grupos: Record<string, number[]> = {}
      Object.entries(ses).forEach(([k, rs]) => {
        const seg = calcularMapa(rs, ej, idxMedio, cfg, { int: [], eje: [], combinada: false }).total
        const p = seg / 60 / dur * 100
        if (!(p > 0 && p <= 100)) return
        todos.push(p)
        const pac = pa[k.split('|')[0]]
        ;(grupos[grupoDe(pac?.fecha_nacimiento, pac?.sexo)] ||= []).push(p)
      })
      if (!todos.length) return
      const media = (l: number[]) => Math.round(l.reduce((n, v) => n + v, 0) / l.length)
      const t: TrabajoMedio = { v: 2, fecha: new Date().toISOString(), general: media(todos), n: todos.length,
        grupos: Object.fromEntries(Object.entries(grupos).map(([g, l]) => [g, { p: media(l), n: l.length }])) }
      setTm(t)
      await supabase.from('ajustes').upsert({ clave: 'calor_trabajo_medio', valor: JSON.stringify(t) }, { onConflict: 'clave' })
    })()
  }, [ets, idxMedio, cfg, dur])

  // ---------------- guardado automático ----------------
  const primera = useRef(true)
  useEffect(() => {
    if (!plan) return
    if (primera.current) { primera.current = false; return }
    setGuardado('guardando')
    const t = setTimeout(async () => {
      const ahora = new Date().toISOString()
      const r = planId.current
        ? await supabase.from('planes_calor').update({ datos: plan, actualizado: ahora }).eq('id', planId.current)
        : await supabase.from('planes_calor').insert({ paciente_id: pid, datos: { ...plan, inicio: plan.inicio || ahora.slice(0, 10) }, actualizado: ahora }).select('id').single()
      if (r.error) { setGuardado('error'); return }
      if (!planId.current) planId.current = (r.data as any)?.id || null
      setGuardado('ok')
    }, 900)
    return () => clearTimeout(t)
  }, [plan, pid])

  // ---------------- derivados ----------------
  const N = citas?.length || 0
  const dias = useMemo(() => diasDe(citas || []), [citas])
  const span = dias.length ? dias[dias.length - 1] + 1 : 7
  const porSemana = N / Math.max(1, span / 7)
  const porMes = N / Math.max(1, span / 30.4)
  // Trabajo real que cabe en su cita: la media de su grupo (edad y sexo) si hay datos; si no, la de la clínica
  const grupo = grupoDe(pac?.fecha_nacimiento, pac?.sexo)
  const gMedio = tm?.grupos[grupo]
  const usaGrupo = !!gMedio && gMedio.n >= MIN_SESIONES_GRUPO
  const pctGrupo = usaGrupo ? gMedio!.p : tm?.general || 40
  // SU RITMO: con su historial de los 3 últimos meses frente a su grupo (ver planCalor).
  const propio = useMemo(() => trabajoPropio(rs => calcularMapa(rs, ejs, idxMedio, cfg, { int: [], eje: [], combinada: false }).total, regs, dur),
    [regs, ejs, idxMedio, cfg, dur])
  // La elección de ritmo va con la configuración de las sesiones de la fase activa.
  const conRitmo = pctConRitmo(pctGrupo, propio, ((plan?.porFase[plan?.faseAct ?? 0] as any)?.ses?.ritmo) || 'auto')
  const pctTrabajo = conRitmo.pct
  const minSes = dur * pctTrabajo / 100

  const hayFases = !!plan?.fases.l.length
  const act = plan?.faseAct ?? 0
  const mesa: Mesa | null = plan?.porFase[act] || null
  const GI = useMemo(() => (plan && dias.length ? (hayFases ? citasDeFase(plan, dias, act) : dias.map((_, i) => i)) : []), [plan, dias, hayFases, act])
  const NF = Math.max(1, GI.length)
  const FF = GI.map(i => citas![i].fecha)
  const TOT = minSes * GI.length
  const porSemanaF = NF / Math.max(1, ((GI.length ? dias[GI[GI.length - 1]] - dias[GI[0]] : 0) + 1) / 7)

  // Una fase sin preparar: se pregunta cómo empezarla. Sin fases, la mesa arranca vacía.
  const [velo, setVelo] = useState<Velo>(null)
  /* AJUSTES DE LA SESIÓN (Manu, 29 dic): en el cuerpo, un botón con todo lo que se quiere que
     entrene y cómo: zonas, objetivos que trabaja, partes y tiempo, ejecución y lado, y cuántas
     sesiones. Se guarda en la mesa de la fase (mesa.ses) y lo usa el creador automático. */
  const [tabAj, setTabAj] = useState<'zonas' | 'obj' | 'estructura' | 'ejecucion' | 'sesiones' | 'montaje'>('zonas')
  const [tabRank, setTabRank] = useState<'rank' | 'comp'>('rank')
  const [ultimaSes] = useState<ConfigSes | null>(() => { try { const t = localStorage.getItem('calor_ses_ultima'); return t ? JSON.parse(t) : null } catch { return null } })
  /* MOLDES (Manu, 31 dic): una mesa nueva arranca del molde del centro (El taller › Moldes) o
     del molde que se elija; después se cambia solo lo de esta persona. */
  const [moldes, setMoldes] = useState<Moldes | null>(null)
  useEffect(() => { leerMoldes().then(setMoldes) }, [])
  const desdeMolde = (id: string): Mesa => {
    const g = id !== 'base' ? moldes?.lista.find(x => x.id === id) : null
    const m: any = mesaDeMolde(g ? g.datos : (moldes?.base || moldeMetodo(cfg.orden)), mesaVacia())
    m.molde = g ? { id: g.id, nombre: g.nombre } : { id: 'base', nombre: 'Molde del centro' }
    return m
  }
  useEffect(() => {
    if (!plan || mesa || !moldes) return
    if (!hayFases) { setPlan(p => { const q = clonar(p!); q.porFase[q.faseAct] = desdeMolde('base'); return q }); return }
    setVelo('inicio')
  }, [plan, mesa, hayFases, moldes]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Cambia la mesa de la fase activa. */
  const cambia = (fn: (m: Mesa) => void) => setPlan(p => {
    const q = clonar(p!)
    const m = q.porFase[q.faseAct] || desdeMolde('base')
    fn(m)
    m.nses = Math.max(1, Math.min(m.nses, Math.max(1, GI.length || 1))); m.rep = Math.max(1, Math.min(m.rep, m.nses))
    q.porFase[q.faseAct] = m
    return q
  })
  const cambiaPlan = (fn: (p: PlanCalor) => void) => setPlan(p => { const q = clonar(p!); fn(q); return q })
  const sesDe = (m: any): ConfigSes => m?.ses || ultimaSes || configVacia(cfg.orden)
  const cambiaSes = (fn: (s: ConfigSes) => void) => cambia(m => { const a: any = m; if (!a.ses) a.ses = clonar(ultimaSes || configVacia(cfg.orden)); fn(a.ses) })

  // ---------------- lo que hizo (3 meses) ----------------
  const idx = useMemo(() => indices(ets), [ets])
  const mapaHecho = useMemo(() => calcularMapa(regs, ejs, idx, cfg, { int: [], eje: [], combinada: false }), [regs, ejs, idx, cfg])
  const hechoZ = useMemo(() => {
    const s: Record<string, number> = {}
    ZPLAN.forEach(z => { s[z.k] = z.rig.reduce((n, g) => n + (mapaHecho.musculos[g] || 0), 0) + z.art.reduce((n, a) => n + (mapaHecho.zonas[a]?.seg || 0), 0) })
    return s // segundos
  }, [mapaHecho])
  const pct = (o: Record<string, number>) => { const t = Object.values(o).reduce((n, v) => n + v, 0) || 1; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / t * 100)])) as Record<string, number> }
  const hechoZpct = useMemo(() => pct(hechoZ), [hechoZ])
  /* LO QUE SE VE EN EL MUÑECO (Manu, 29 dic): se puede mirar solo una ejecución o una
     intensidad (isométricos, fuerza…). Solo cambia lo que enseña el cuerpo. */
  const [filtroCuerpo, setFiltroCuerpo] = useState<{ int: string[], eje: string[] }>({ int: [], eje: [] })
  const [munGrande, setMunGrande] = useState(false)
  const mapaVer = useMemo(() => filtroCuerpo.int.length || filtroCuerpo.eje.length ? calcularMapa(regs, ejs, idx, cfg, { int: filtroCuerpo.int, eje: filtroCuerpo.eje, combinada: false }) : mapaHecho, [mapaHecho, filtroCuerpo, regs, ejs, idx, cfg])
  const hechoZVerPct = useMemo(() => {
    if (mapaVer === mapaHecho) return hechoZpct
    // Sobre TODO lo que ha entrenado: así se ve qué parte de su trabajo fue, p. ej., concéntrico.
    const s: Record<string, number> = {}, tot = Object.values(hechoZ).reduce((n, v) => n + v, 0) || 1
    ZPLAN.forEach(z => { s[z.k] = z.rig.reduce((n, g) => n + (mapaVer.musculos[g] || 0), 0) + z.art.reduce((n, a) => n + (mapaVer.zonas[a]?.seg || 0), 0) })
    return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Math.round(v / tot * 100)])) as Record<string, number>
  }, [mapaVer, mapaHecho, hechoZpct, hechoZ])
  const pctFiltro = mapaVer === mapaHecho ? null : Math.round((mapaVer.total || 0) / Math.max(1, mapaHecho.total || 0) * 100)
  /* COMPENSAR, EN LA MISMA VISTA (Manu, 31 dic): marcas las zonas a compensar y, en otro color,
     se ve cuánto se llevaría cada una (lo menos trabajado, más). Se lleva a los ajustes de la sesión. */
  const [compOn, setCompOn] = useState(false)
  const [compSel, setCompSel] = useState<string[] | null>(null)
  const compSelR = compSel ?? (() => { const v = ZPLAN.map(z => hechoZpct[z.k] || 0).sort((a, b) => a - b), med = v[Math.floor(v.length / 2)] ?? 0; return ZPLAN.filter(z => (hechoZpct[z.k] || 0) <= med).map(z => z.k) })()
  const compPct = (k: string) => {
    const mx = Math.max(0, ...ZPLAN.map(z => hechoZpct[z.k] || 0)), w = (x: string) => mx - (hechoZpct[x] || 0) + 2
    const sum = compSelR.reduce((n, x) => n + w(x), 0)
    return compSelR.includes(k) && sum ? Math.round(w(k) / sum * 100) : 0
  }

  // Patrones (movimientos) y planos de la biblioteca, y lo hecho en cada uno
  const { patrones, planos } = useMemo(() => {
    const porId: Record<string, any> = {}; ets.forEach(e => { porId[e.id] = e })
    const subir = (e: any) => { const r: string[] = []; let x = e; const v = new Set(); while (x && !v.has(x.id)) { v.add(x.id); r.push(x.nombre); x = porId[x.padre_id] } return r }
    const raices = new Set(ets.filter(e => !e.padre_id).map(e => e.id))
    const pat = ets.filter(e => categoriaDe(ets, e) === 'patron' && !raices.has(e.id) && !subir(e).some(n => /alcance/i.test(n)) && !/^patr[oó]n/i.test(e.nombre))
    const pla = ets.filter(e => categoriaDe(ets, e) === 'plano_eje' && !raices.has(e.id))
    return { patrones: pat, planos: pla }
  }, [ets])
  const segEj = useMemo(() => { const s: Record<string, number> = {}; Object.values(mapaHecho.zonas).forEach(z => Object.entries(z.porEj).forEach(([k, v]) => { s[k] = (s[k] || 0) + v })); return s }, [mapaHecho])
  const hechoTags = (tags: any[]) => {
    const ids = new Set(tags.map(t => t.id)), s: Record<string, number> = {}
    tags.forEach(t => { s[t.nombre] = 0 })
    Object.entries(segEj).forEach(([eid, seg]) => {
      const mis = ((ejs[eid]?.etiquetas || []) as string[]).filter(i => ids.has(i))
      mis.forEach(i => { const n = tags.find(t => t.id === i).nombre; s[n] += seg / mis.length })
    })
    return s
  }
  const hechoM = useMemo(() => hechoTags(patrones), [patrones, segEj, ejs]) // eslint-disable-line react-hooks/exhaustive-deps
  const hechoP = useMemo(() => hechoTags(planos), [planos, segEj, ejs]) // eslint-disable-line react-hooks/exhaustive-deps
  const NOM_MOVS = patrones.map(p => p.nombre)
  const NOM_PLANOS = planos.map(p => p.nombre)

  // Etiquetas del cuerpo de cada zona del plan (músculos de la biblioteca; el pie, por articulación)
  const etZona = useMemo(() => etiquetasZona(ets), [ets])

  // ---------------- plan en zonas (para comparar y pintar) ----------------
  const planZona = (k: string) => (mesa && mesa.z.includes(k) ? Math.round(pctItem(mesa, 'zon', k)) : 0)

  // ---------------- cubo ----------------
  const linea = useMemo(() => (plan && dias.length && Object.values(plan.porFase).some(m => lista(m).length) ? lineaPrograma(plan, dias, porSemana) : null), [plan, dias, porSemana])
  // Para la nebulosa: cada cita con su fase (color) y la altura de la proyección.
  COLF = plan?.fases.tipo === 'ciclo' && plan.fases.ciclo?.color ? COLF_BASE.map(() => plan.fases.ciclo!.color!) : COLF_BASE
  const colFases = useMemo(() => Object.fromEntries((plan?.fases.l || []).map((f, k) => [f.n, parseInt(COLF[k % COLF.length].slice(1), 16)])) as Record<string, number>, [plan, COLF])
  const citasNeb: CitaNeb[] = useMemo(() => {
    if (!citas?.length || !plan) return []
    const vs = linea ? linea.v.filter(x => x != null) : []
    const lo = vs.length ? Math.min(...vs) : 1, hi = vs.length ? Math.max(...vs) : 1
    return citas.map((c, i) => {
      const k = hayFases ? faseDe(plan, dias, i) : -1
      const v = linea?.v[i]
      return { t: +new Date(c.fecha + 'T12:00:00'), alto: v == null || hi === lo ? 0.5 : 0.25 + 0.6 * (v - lo) / (hi - lo), grueso: 0.5, escala: 1,
        estado: 'programada', movida: false, cambioSesion: false, ses: k >= 0 ? plan.fases.l[k].n : '', objs: [], rojo: 0 }
    })
  }, [citas, plan, dias, linea, hayFases])

  // ---------------- cambio de fase ----------------
  const cambiaFase = (k: number) => { if (!plan || k === act) return; cambiaPlan(p => { p.faseAct = k }); if (!plan.porFase[k]) setVelo('inicio') }

  // ---------------- ajustes rápidos ----------------
  const preset = (v: string) => cambia(m => {
    Object.assign(m, mesaVacia())
    const movs = (l: string[]) => NOM_MOVS.filter(n => l.some(x => n.toLowerCase().includes(x)))
    if (v === 'piernas') { m.z = ['pierna', 'gluteo', 'core']; m.m = movs(['sentadilla', 'bisagra']); m.o = objSuyos.filter(o => /pierna|fuerza/i.test(o)).slice(0, 1); m.wi.zon = { pierna: 50, gluteo: 30, core: 20 }; m.nses = 4; m.rep = 2; m.prog = 0; m.proy.m = 15 }
    if (v === 'hombro') { m.z = ['brazo', 'espalda']; m.m = movs(['tracción horizontal', 'rotación']); m.o = objSuyos.filter(o => /hombro/i.test(o)).slice(0, 1); m.nses = 2; m.rep = 1; m.prog = 2 }
    if (v === 'general') { m.z = ZPLAN.map(z => z.k); m.m = movs(['empuje horizontal', 'tracción horizontal', 'sentadilla', 'bisagra']); m.nses = 3; m.rep = 3; m.prog = 1 }
    // EMPUJES y TIRONES: sesiones de un solo tipo de patrón (horizontal y vertical), con las
    // zonas que mueven. Dos sesiones distintas para no repetir.
    if (v === 'empujes') { m.z = ['pectoral', 'brazo', 'core']; m.m = movs(['empuje']); m.wi.zon = { pectoral: 45, brazo: 40, core: 15 }; m.nses = 2; m.rep = 1; m.prog = 0 }
    if (v === 'tirones') { m.z = ['espalda', 'brazo', 'core']; m.m = movs(['tracción', 'traccion']); m.wi.zon = { espalda: 55, brazo: 30, core: 15 }; m.nses = 2; m.rep = 1; m.prog = 0 }
    // FULL BODY: todo el cuerpo en cada sesión (rep 1: cada sesión lo reparte todo), con los
    // patrones básicos de tren superior e inferior.
    if (v === 'fullbody') { m.z = ZPLAN.map(z => z.k); m.m = movs(['empuje', 'tracción', 'sentadilla', 'bisagra', 'zancada']); m.nses = 2; m.rep = 1; m.prog = 1 }
    // COMPENSATORIO: lo que menos ha trabajado. Igual que «Compensar»: las zonas por debajo
    // de la mediana de lo que hizo en 3 meses y los 4 movimientos que menos, con más peso
    // cuanto menos hizo. Sus objetivos abiertos se mantienen.
    if (v === 'compensatorio') {
      const med = (o: Record<string, number>) => { const l = Object.values(o).sort((a, b) => a - b); return l[Math.floor(l.length / 2)] ?? 0 }
      const pc = (o: Record<string, number>) => { const t = Object.values(o).reduce((n, x) => n + x, 0) || 1; return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x / t * 100])) as Record<string, number> }
      const hz = pc(hechoZ), hm = pc(hechoM)
      const zs = ZPLAN.map(z => z.k).filter(k => (hz[k] || 0) <= med(hz))
      const ms = Object.keys(hm).sort((a, b) => hm[a] - hm[b]).slice(0, 4)
      const peso = (sel: string[], h: Record<string, number>) => { const mx = Math.max(0, ...Object.values(h)), w = (k: string) => mx - (h[k] || 0) + 2, t = sel.reduce((n, k) => n + w(k), 0) || 1; return Object.fromEntries(sel.map(k => [k, Math.round(w(k) / t * 100)])) }
      m.z = zs; m.m = ms; m.o = [...objSuyos]; m.wi.zon = peso(zs, hz); m.wi.mov = peso(ms, hm); m.nses = 2; m.rep = 1; m.prog = 0
    }
  })
  const PRESETS: [string, string][] = [['empujes', 'Empujes'], ['tirones', 'Tirones'], ['compensatorio', 'Compensatorio · lo que menos trabaja'], ['fullbody', 'Full body'],
    ['piernas', 'Fuerza de piernas · 2 días'], ['hombro', 'Hombro · movilidad y control']]

  // LA MESA EN TRES BLOQUES: cuál está abierto y, en Sesiones, automático o a mano.
  const hayCiclo = plan?.fases.tipo === 'ciclo'
  /* CREAR LAS SESIONES DE UNA FASE, desde el bloque Ciclo: se va directo al creador de esa
     fase (con sus reglas y sus citas). Si la fase aún no tiene nada preparado, parte de lo
     de la fase en la que está, o de todo el cuerpo. */
  /** ACTIVAR UNA FASE PREPARADA: sus sesiones (creadas sin citas) se ponen en las citas de
      la fase, por turnos (A, B, C…). Si aún no tiene citas, se abre la agenda para dárselas;
      al volver, se activa con el mismo botón. Las citas que ya llevan otra sesión se preguntan. */
  async function activarFase(k: number) {
    if (!plan) return
    const idx = citasDeFase(plan, dias, k)
    if (!idx.length) { setCitasAbiertas(true); return }
    const ids: string[] = (plan.porFase[k] as any)?.creadas || []
    if (!ids.length) { alert('No se encuentran las sesiones preparadas de esta fase: créalas otra vez.'); return }
    const { data: llevan } = await supabase.from('citas').select('id,sesion_id').in('id', idx.map(i => citas![i].id))
    const conOtra = (llevan || []).filter((c: any) => c.sesion_id && !ids.includes(c.sesion_id)).length
    const pisar = conOtra ? window.confirm(`${conOtra} de las ${idx.length} citas de esta fase ya tienen otra sesión. ¿Poner también ahí las nuevas? (Cancelar = solo en las libres)`) : false
    const libre = new Set((llevan || []).filter((c: any) => !c.sesion_id || pisar || ids.includes(c.sesion_id)).map((c: any) => c.id))
    for (let si = 0; si < ids.length; si++) {
      const en = idx.filter((_, j) => j % ids.length === si).map(i => citas![i].id).filter(id => libre.has(id))
      if (en.length) {
        const { error } = await supabase.from('citas').update({ sesion_id: ids[si] }).in('id', en)
        if (error) { alert('No se pudieron poner en sus citas: ' + error.message); return }
      }
    }
    const q = clonar(plan); q.estadoF[k] = 'creada'
    if (planId.current) await supabase.from('planes_calor').update({ datos: q, actualizado: new Date().toISOString() }).eq('id', planId.current)
    setPlan(q)
  }
  async function crearDeFase(k: number) {
    if (!plan) return
    const q = clonar(plan); q.faseAct = k
    if (!q.porFase[k]) {
      const base = plan.porFase[act] ? clonar(plan.porFase[act]) : (() => { const m = mesaVacia(); m.z = ZPLAN.map(z => z.k); m.nses = 3; m.rep = 1; return m })()
      q.porFase[k] = base
    }
    const ahora = new Date().toISOString()
    if (planId.current) await supabase.from('planes_calor').update({ datos: q, actualizado: ahora }).eq('id', planId.current)
    else { const r = await supabase.from('planes_calor').insert({ paciente_id: pid, datos: { ...q, inicio: q.inicio || ahora.slice(0, 10) }, actualizado: ahora }).select('id').single(); planId.current = (r.data as any)?.id || null }
    router.push(`/torno/${pid}/calor/sesiones${sp.get('desde') ? '?desde=' + sp.get('desde') : ''}`)
  }
  const [masAjustes, setMasAjustes] = useState(false)
  /* VER LAS SESIONES YA CREADAS DE UNA FASE: en la hoja, con pestañas (y columnas en la
     vista torno). Al guardar se guardan encima de las mismas sesiones. */
  const [verFase, setVerFase] = useState<null | { k: number, ids: string[], lista: { nombre: string, partes: any[] }[], ejs: any[] }>(null)
  async function verSesionesDe(k: number) {
    const ids: string[] = ((plan?.porFase[k] as any)?.creadas || []).filter(Boolean)
    if (!ids.length) { alert('No encuentro las sesiones de esta fase.'); return }
    const [{ data: ses }, r] = await Promise.all([
      supabase.from('sesiones').select('id,nombre,partes').in('id', ids),
      catalogoEjercicios(),
    ])
    const enOrden = ids.map(id => (ses || []).find((x: any) => x.id === id)).filter(Boolean) as any[]
    if (!enOrden.length) { alert('Las sesiones de esta fase ya no existen.'); return }
    setVerFase({ k, ids: enOrden.map(x => x.id), lista: enOrden.map(x => ({ nombre: x.nombre, partes: x.partes || [] })), ejs: r.filas || [] })
  }
  async function guardarVistas(l: { nombre: string, partes: any[] }[]) {
    if (!verFase) return false
    for (let i = 0; i < l.length; i++) {
      const id = verFase.ids[i]
      if (id) {
        const { error } = await supabase.from('sesiones').update({ nombre: l[i].nombre, partes: l[i].partes }).eq('id', id)
        if (error) { alert('No se ha podido guardar «' + l[i].nombre + '»: ' + error.message); return false }
      } else {
        const r = await guardarSesionTorno(pid, l[i].nombre, l[i].partes.map(({ nombre, ejercicios, ...base }: any) => ({ nombre, base, ejercicios: ejercicios || [] })) as any, () => [])
        if (r.ok === false) { alert('No se ha podido guardar «' + l[i].nombre + '»: ' + r.error); return false }
      }
    }
    return true
  }
  const hayCreadas = !!plan && Object.values(plan.estadoF || {}).includes('creada')
  const [abierto, setAbierto] = useState<number>(0)
  const [modoSes, setModoSes] = useState<'auto' | 'mano'>('auto')
  const yaAbierto = useRef(false)
  useEffect(() => {
    // Persona nueva (sin objetivos ni sesiones): se abre el primer paso. Si ya entrena y le
    // faltan sesiones, Sesiones. Si tiene todo, todo cerrado: se mira arriba y se abre lo que toque.
    if (yaAbierto.current || !plan || !citas) return
    yaAbierto.current = true
    setAbierto(hayCreadas ? 0 : objSuyos.length ? 3 : 1)
  }, [plan, citas]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!plan || !citas) return <div style={{ padding: 40, color: 'var(--grl)' }}>Cargando…</div>
  const nombre = (pac?.nombre_clinica || `${pac?.nombre || ''} ${pac?.apellidos || ''}`).trim()

  const sesAhora = mesa ? sesDe(mesa) : null
  const partesAhora = sesAhora ? (sesAhora.E.todas || Object.values(sesAhora.E)[0] || []) : []
  /* LAS HOJAS DEL MUÑECO (Manu, 31 dic): métodos, ejecución, estiramiento, movimientos y planos,
     con TODAS sus opciones: lo que lleva (3 meses) y lo que se le pide (de sus ajustes de la sesión). */
  const hojasLista = (() => {
    if (!cfg) return []
    const pInt: Record<string, number> = {}
    partesAhora.forEach((p: any) => (p.i || []).forEach((i: string) => { pInt[i] = (pInt[i] || 0) + p.p / Math.max(1, p.i.length) }))
    const pEje: Record<string, number> = {}
    Object.entries(pInt).forEach(([i, w]) => { const mx = ((sesAhora as any)?.MIX?.A?.eje?.[i] || MIX_DEFECTO[i] || {}) as Record<string, number>
      const t = Object.values(mx).reduce((n, v) => n + v, 0) || 1; Object.entries(mx).forEach(([e, v]) => { pEje[e] = (pEje[e] || 0) + w * v / t }) })
    const pMov = (n: string) => mesa && mesa.m.includes(n) ? pctItem(mesa, 'mov', n) : 0
    const lista = (t: string, items: { k: string, n: string, h: number, p: number }[]) => {
      const th = items.reduce((s, x) => s + x.h, 0) || 1, tp = items.reduce((s, x) => s + x.p, 0) || 1
      return { t, f: items.map(x => ({ ...x, h: x.h / th * 100, p: x.p / tp * 100 })).sort((a, b) => b.h - a.h || b.p - a.p) }
    }
    const ejeG = (est: boolean) => cfg.ejecuciones.filter((e: any) => (e.grupo === 'estiramiento') === est)
    const porEje = (mapaVer as any).porEje || {}, porInt = (mapaVer as any).porInt || {}
    return [
      lista('Métodos', cfg.intensidades.filter((i: any) => i.id !== 'lib').map((i: any) => ({ k: 'int:' + i.id, n: i.nombre, h: porInt[i.id] || 0, p: pInt[i.id] || 0 }))),
      lista('Ejecución', ejeG(false).map((e: any) => ({ k: 'eje:' + e.id, n: e.nombre, h: porEje[e.id] || 0, p: pEje[e.id] || 0 }))),
      lista('Estiramiento', ejeG(true).map((e: any) => ({ k: 'eje:' + e.id, n: e.nombre, h: porEje[e.id] || 0, p: pEje[e.id] || 0 }))),
      lista('Movimientos', NOM_MOVS.map(n => ({ k: 'tag:' + n, n, h: hechoM[n] || 0, p: pMov(n) }))),
      lista('Planos', NOM_PLANOS.map(n => ({ k: 'tag:' + n, n, h: hechoP[n] || 0, p: pMov(n) }))),
    ]
  })()
  const resumenAjustes = mesa ? [
    mesa.z.length ? `${mesa.z.length} ${mesa.z.length === 1 ? 'zona' : 'zonas'}` : 'todo el cuerpo',
    `${partesAhora.length} ${partesAhora.length === 1 ? 'parte' : 'partes'}`,
    `${mesa.nses} ${mesa.nses === 1 ? 'sesión' : 'sesiones distintas'}`,
  ].join(' · ') : ''
  return (
    <div className="mc">
      <style>{CSS_MESA + CSS_PIEZAS}</style>
      {/* ---------- barra ---------- */}
      {citasAbiertas && <VeloAgendaHuecos pacienteId={pid} nombre={nombre} onCerrar={() => { setCitasAbiertas(false); cargarCitas() }} onCambio={() => cargarCitas()}/>}
      {/* ===== LA MESA DEL PACIENTE: arriba cómo está (nebulosa y cuerpo) y debajo tres
          preguntas en orden: 1 Ciclo (¿en qué etapa y cuánto dura?), 2 Objetivos (¿qué
          mejorar?), 3 Sesiones (¿qué hace en cada clase?). Cerrados dicen cómo están en una
          línea; a una persona nueva se le abre el primero que falta. ===== */}
      <div className="mc-cab">
        <button className="btn btn-t btn-sm" onClick={() => { const d = sp.get('desde'); router.push(d === 'ficha' ? `/pacientes/${pid}?tab=entreno` : d === 'citas' ? `/torno/${pid}/citas` : '/torno') }}>← Taller</button>
        <b style={{ fontSize: 17 }}>{nombre}</b>
        <span style={{ flex: 1 }} />
        <span className="mc-guard">{guardado === 'guardando' ? 'Guardando…' : guardado === 'ok' ? 'Guardado' : ''}</span>
      </div>
      <div className="mc-panel">
        <div className="mc-estado">
        {!N ? <div className="mc-carta c1"><div style={{ padding: 30, textAlign: 'center', color: 'var(--gr)', fontSize: 13 }}>No tiene citas por delante{sp.get('fin') ? ' hasta esa fecha' : ''}. La nebulosa y el mapa se llenan al darle citas.
          <div style={{ marginTop: 12 }}><button className="btn btn-p btn-sm" onClick={() => setCitasAbiertas(true)}>＋ Ponerle citas</button></div></div></div> : <>
        {/* ---------- 1 · ALCANCE ---------- */}
        <div className="mc-carta c1">
          {/* LA NEBULOSA, la misma que en su ficha: un tramo por cita, cada fase de su color y
              el haz sube y baja con la proyección. Antes era un cubo distinto al de la ficha. */}
          {/* Los botones en FILAS, cada uno con su nombre, a la izquierda de la nebulosa. */}
          {/* Los botones flotan encima de la nebulosa (arriba a la izquierda): así se ve entera. */}
          {/* TRES BOTONES ARRIBA, como los del muñeco (Manu, 31 dic): icono grande y su nombre debajo. */}
          <div className="mc-lin" style={{ position: 'relative', zIndex: 3 }}>
            <span style={{ position: 'relative', flex: 1, display: 'flex' }}>
                <Pop grande titulo="Datos de la programación" filas={[
                ['Citas', `${N} × ${dur} min`], ['Duración de clase', 'de Ajustes'],
                ['Fechas', `${fechaCorta(citas[0].fecha)} → ${fechaCorta(citas[N - 1].fecha)}`],
                ['Trabajo real (clínica)', tm ? `${tm.general}% · ${tm.n} ses.` : 'calculando…'],
                [`Su grupo: ${grupo.replace('|', ', ').replace(/\?/g, 'sin dato')}`, gMedio ? `${gMedio.p}% · ${gMedio.n} ses.` : '—'],
                ['Suyo', propio ? `${propio.p}% · ${propio.n} clases` : 'aún sin clases'],
                ['Su ritmo', `${conRitmo.ritmo} (${conRitmo.fuente})`],
                ['Se usa', `${pctTrabajo}% de la clase`],
                ['Por sesión', segTxt(minSes)], ['Total', minTxt(minSes * N)],
              ]} />
            </span>
            <button className="mc-linb" style={{ ['--c' as any]: 'var(--g)' }} title="Mover, añadir o quitar citas sin salir del taller" onClick={() => router.push(`/torno/${pid}/citas?desde=mesa`)}><span className="ic"><Ic name="calendario" size={22}/></span><small>Programar citas</small></button>
            <button className="mc-linb" style={{ ['--c' as any]: 'var(--g)' }} title="Las fases y cómo caen en sus citas" onClick={() => setVelo('fases')}><span className="ic"><Ic name="lista" size={22}/></span><small>Etapas y fases</small></button>
          </div>
          <div style={{ position: 'relative', display: 'flex', flex: 1, minHeight: 0 }}>
          {/* La misma nebulosa y las mismas fechas (3 meses) que al abrirla en grande. */}
          <ProgramaPaciente pacienteId={pid} alerta={false} mini onAbrir={() => setVelo('neb')}/>
          </div>
        </div>

        </>}
        {/* ---------- 3 · LO QUE TIENE Y LO QUE PEDIMOS ---------- */}
        <Comparativa onAbrir={() => setMunGrande(true)} mesa={mesa} hechoZpct={hechoZVerPct} planZona={planZona} mapaHecho={mapaVer} cfg={cfg} filtro={filtroCuerpo} setFiltro={setFiltroCuerpo}
          pctFiltro={pctFiltro} hojas={hojasLista} minSes={minSes}
          compL={Object.fromEntries(Object.entries(sesAhora?.comp || {}).filter(([, v]: any) => v && typeof v === 'object'))}
          onCompL={mesa ? (o: Record<string, { h: number, t: number } | null>) => cambiaSes(x => { const c = { ...(x.comp || {}) }; Object.entries(o).forEach(([k, v]) => { if (v) c[k] = v; else delete c[k] }); x.comp = c }) : undefined}
          comp={{ on: compOn, sel: compSelR, pct: compPct, alternar: () => setCompOn(v => !v), marcar: (k: string) => setCompSel(compSelR.includes(k) ? compSelR.filter(x => x !== k) : [...compSelR, k]),
            llevar: () => { cambia(m => { m.z = compSelR; m.t = []; m.wi = { ...m.wi, zon: Object.fromEntries(compSelR.map(k => [k, compPct(k)])) } }); setCompOn(false); setTabAj('zonas'); setVelo('ajustes') } }} onAjustes={() => setVelo('ajustes')} resumenAj={resumenAjustes} />
        {munGrande && <div style={{ position: 'fixed', inset: 16, zIndex: 59, background: '#fff', borderRadius: 16, boxShadow: '0 10px 40px rgba(0,0,0,.18)', display: 'flex', flexDirection: 'column' }}>
          <Comparativa grande onCerrar={() => { setMunGrande(false); setFiltroCuerpo({ int: [], eje: [] }) }} mesa={mesa} hechoZpct={hechoZVerPct} planZona={planZona} mapaHecho={mapaVer} cfg={cfg} filtro={filtroCuerpo} setFiltro={setFiltroCuerpo}
          pctFiltro={pctFiltro} hojas={hojasLista} minSes={minSes}
          compL={Object.fromEntries(Object.entries(sesAhora?.comp || {}).filter(([, v]: any) => v && typeof v === 'object'))}
          onCompL={mesa ? (o: Record<string, { h: number, t: number } | null>) => cambiaSes(x => { const c = { ...(x.comp || {}) }; Object.entries(o).forEach(([k, v]) => { if (v) c[k] = v; else delete c[k] }); x.comp = c }) : undefined}
          comp={{ on: compOn, sel: compSelR, pct: compPct, alternar: () => setCompOn(v => !v), marcar: (k: string) => setCompSel(compSelR.includes(k) ? compSelR.filter(x => x !== k) : [...compSelR, k]),
            llevar: () => { cambia(m => { m.z = compSelR; m.t = []; m.wi = { ...m.wi, zon: Object.fromEntries(compSelR.map(k => [k, compPct(k)])) } }); setCompOn(false); setTabAj('zonas'); setVelo('ajustes') } }} onAjustes={() => setVelo('ajustes')} resumenAj={resumenAjustes} />
        </div>}

        </div>

        <Bloque n={1} ok={hayCiclo} titulo="Ciclo" pregunta="¿En qué etapa está y cuánto dura?" abierto={abierto === 1} onToggle={() => setAbierto(a => a === 1 ? 0 : 1)}
          resumen={hayCiclo ? <>{plan.fases.ciclo?.nombre}<small>Fase {act + 1} de {plan.fases.l.length} · {plan.fases.l[act]?.n}</small></> : <small>Sin ciclo</small>}>
          {/* El ciclo se elige y se pone aquí mismo; la nebulosa se tiñe al momento. */}
          {/* CADA FASE, EN EL BANNER: sus citas y fechas, y «Crear sesiones», que va directo al
              creador de esa fase (con sus reglas y sus citas). */}
          <CicloMesa pid={pid} onCambio={async () => { const fc = await fasesDelCiclo(pid).catch(() => null); setPlan(p => p ? aplicarCiclo(p, fc) : p) }}
            faseExtra={hayCiclo && hayFases ? (k, blanco) => {
              if (!plan.fases.l[k]) return null
              const idx = citasDeFase(plan, dias, k), ff = idx.map(i => citas![i].fecha), creada = plan.estadoF[k] === 'creada', listaF = plan.estadoF[k] === 'lista'
              return <div style={{ marginTop: 5, display: 'grid', gap: 4 }}>
                <div style={{ fontSize: 10.5, opacity: .9 }}>{idx.length} citas{ff.length ? ` · ${fechaCorta(ff[0])} → ${fechaCorta(ff[ff.length - 1])}` : ''}{creada ? ' · ✓ creadas' : listaF ? ' · sesiones listas, sin activar' : ''}</div>
                {(creada || listaF) && <button type="button" onClick={e => { e.stopPropagation(); verSesionesDe(k) }} title="Ver y retocar las sesiones de esta fase"
                  style={{ justifySelf: 'start', fontFamily: 'inherit', fontSize: 11, padding: '3px 10px', borderRadius: 99, cursor: 'pointer',
                    border: `1px solid ${blanco ? 'var(--g)' : '#fff'}`, background: blanco ? 'var(--g)' : '#fff', color: blanco ? '#fff' : 'var(--gd)' }}>Ver sesiones</button>}
                {/* LISTAS SIN CITAS: «Activar» las pone en las citas de la fase; si aún no tiene,
                    abre la agenda para darle citas (propone según lo suyo, o a mano) y luego se activa. */}
                {listaF && <button type="button" onClick={e => { e.stopPropagation(); activarFase(k) }} title={idx.length ? 'Poner estas sesiones en las citas de la fase' : 'Aún no tiene citas: dárselas y luego activar'}
                  style={{ justifySelf: 'start', fontFamily: 'inherit', fontSize: 11, padding: '3px 10px', borderRadius: 99, cursor: 'pointer', fontWeight: 600,
                    border: `1px solid ${blanco ? 'var(--g)' : '#fff'}`, background: blanco ? 'var(--g)' : '#fff', color: blanco ? '#fff' : 'var(--gd)' }}>{idx.length ? '▶ Activar' : '▶ Activar: darle citas'}</button>}
                <button type="button" onClick={e => { e.stopPropagation(); crearDeFase(k) }}
                  title={idx.length ? 'Crear las sesiones de esta fase, con lo que pide' : 'Sin citas todavía: se crean y quedan listas para activar'}
                  style={{ justifySelf: 'start', fontFamily: 'inherit', fontSize: 11, padding: '3px 10px', borderRadius: 99, cursor: 'pointer',
                    border: `1px solid ${blanco ? 'var(--gm)' : 'rgba(255,255,255,.7)'}`, background: blanco ? 'var(--gl)' : 'rgba(255,255,255,.15)', color: 'inherit' }}>
                  {creada || listaF ? 'Rehacer sesiones' : idx.length ? 'Crear sesiones' : 'Preparar sesiones'}</button>
              </div>
            } : undefined}/>
        </Bloque>

        {verFase && plan && <ModalEditarSesion
          sesion={{ paciente_id: pid, nombre: verFase.lista[0].nombre, descripcion: '', partes: verFase.lista[0].partes }}
          grupo={verFase.lista} faseId={(plan.fases.l[verFase.k] as any)?.id || null} ejercicios={verFase.ejs} etiquetas={ets} paraPaciente={pid}
          onGuardado={() => {}} onCerrar={() => setVerFase(null)} alGuardarGrupo={guardarVistas}/>}
        <Bloque n={2} ok={objSuyos.length > 0} titulo="Objetivos" pregunta="¿Qué queremos mejorar?" abierto={abierto === 2} onToggle={() => setAbierto(a => a === 2 ? 0 : 2)}
          resumen={objSuyos.length ? <>{objSuyos.length} objetivo{objSuyos.length === 1 ? '' : 's'}<small>{objSuyos.slice(0, 3).join(' · ')}{objSuyos.length > 3 ? '…' : ''}</small></> : <small>Sin objetivos todavía</small>}>
          {/* LOS OBJETIVOS, COMO EN SU FICHA: la misma moneda (esfera) con su nombre debajo. */}
          {(objMon.length > 0 || objTests.length > 0 || (pidio && pidio.objetivos.length > 0)) && <div className="obj-rej" style={{ marginBottom: 12 }}>
            {objMon.map(o => <div key={o.id} className="obj-mon-b" title={o.nombre}><MonedaObjetivo objetivo={o} tam="g"/><span className="obj-mon-g">{o.nombre}</span></div>)}
            {objTests.map(o => <div key={'t' + o.nombre} className="obj-mon-b" title={'De sus tests: ' + o.porque.join(' · ')}>
              <span className="obj-moneda g pide"><b>{o.nombre.trim().charAt(0).toUpperCase()}</b></span><span className="obj-mon-g">{o.nombre}</span><span style={{ fontSize: 10, color: '#7A5800' }}>de sus tests</span></div>)}
            {(pidio?.objetivos || []).filter(t => !objMon.some(o => o.nombre === t)).map((t, k) => <div key={'p' + k} className="obj-mon-b" title={t}>
              <span className="obj-moneda g pide"><b>{(t || '?').trim().charAt(0).toUpperCase()}</b></span><span className="obj-mon-g">{t}</span><span style={{ fontSize: 10, color: '#7B4E86' }}>lo que pidió</span></div>)}
          </div>}
          {puedeObj ? <CosasAMejorar pacienteId={pid} objetivos={objIds} puede={puedeObj} abiertoDeEntrada onCambio={recargarObjs}/>
            : <div className="mc-nota" style={{ marginTop: 0 }}>Los objetivos los pone quien valora.</div>}
        </Bloque>

        <Bloque n={3} ok={hayCreadas} titulo="Sesiones" pregunta="¿Qué hace en cada clase?" abierto={abierto === 3} onToggle={() => setAbierto(a => a === 3 ? 0 : 3)}
          resumen={hayCreadas ? <>Sesiones creadas<small>{N} citas por delante</small></> : <small>{N ? `${N} citas por delante, sin preparar` : 'Sin citas por delante'}</small>}>
          <div className="mc-modo">
            <button className={modoSes === 'auto' ? 'on' : ''} onClick={() => setModoSes('auto')}><b>Automático</b><span>Con los ajustes de la sesión (debajo)</span></button>
            <button className={modoSes === 'mano' ? 'on' : ''} onClick={() => setModoSes('mano')}><b>A mano</b><span>Taller (arrastrar), Lista o Lápiz</span></button>
          </div>
          {modoSes === 'mano' ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <button className="btn btn-p btn-sm" onClick={() => router.push(`/torno/${pid}?modo=sesion&desde=mesa`)}>Hacerla a mano</button>
              <span className="mc-nota" style={{ margin: 0, alignSelf: 'center' }}>Se abre en el taller; desde allí pasas a Lista con el botón de vistas.</span>
            </div>
          : !N ? <div style={{ marginTop: 12 }}><div style={{ padding: 30, textAlign: 'center', color: 'var(--gr)', fontSize: 13 }}>No tiene citas por delante{sp.get('fin') ? ' hasta esa fecha' : ''}. La nebulosa y el mapa se llenan al darle citas.
          <div style={{ marginTop: 12 }}><button className="btn btn-p btn-sm" onClick={() => setCitasAbiertas(true)}>＋ Ponerle citas</button></div></div></div> : <>
      {/* CON CICLO, LAS SESIONES SE CREAN DESDE CADA FASE (bloque Ciclo). Lo de siempre
          (fases, ajustes rápidos, a qué apunta, reparto) queda plegado en «Más ajustes». */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
        {hayCiclo
          ? <span className="mc-nota" style={{ margin: 0 }}>Las sesiones se crean desde cada fase, en el bloque <b>Ciclo</b>.</span>
          : <button className="btn btn-p btn-sm" disabled={!mesa} onClick={() => crearDeFase(act)}>Crear sesiones · {GI.length} citas{FF.length ? ` · ${fechaCorta(FF[0])} → ${fechaCorta(FF[FF.length - 1])}` : ''}</button>}
        <span style={{ flex: 1 }}/>
        <button className="btn btn-t btn-sm" onClick={() => setMasAjustes(v => !v)}>{masAjustes ? 'Menos ajustes ▴' : 'Más ajustes ▾'}</button>
      </div>
      {masAjustes && <>
      <div className="mc-top" style={{ borderBottom: 0, padding: '10px 0' }}>
        {hayFases && <div className="mc-fbar">{plan.fases.l.map((f, k) => {
          const c = COLF[k % COLF.length], n = citasDeFase(plan, dias, k).length
          const e = plan.estadoF[k] === 'creada' ? ['sesiones creadas', 'var(--gd)'] : plan.estadoF[k] === 'lista' ? ['listas, sin activar', '#C9A227'] : plan.porFase[k] && lista(plan.porFase[k]).length ? ['preparada', '#C9A227'] : ['sin preparar', 'var(--grl)']
          return <button key={k} className={'mc-fch' + (k === act ? ' on' : '')} style={{ color: c }} onClick={() => cambiaFase(k)}>
            <i style={{ background: c }} /><span><b>{f.n}</b><small>{n} citas · <span style={{ color: e[1] }}>{e[0]}</span></small></span></button>
        })}</div>}
        <span style={{ flex: 1 }} />
        <span className="mc-guard">{guardado === 'guardando' ? 'Guardando…' : guardado === 'ok' ? 'Guardado' : guardado === 'error' ? 'No se guarda: falta la tabla planes_calor (SQL)' : ''}</span>
        <button className="btn btn-p btn-sm" disabled={!mesa || !lista(mesa).length} title="Montar las sesiones de esta fase con la biblioteca"
          onClick={async () => {
            // Se guarda ya (sin esperar al guardado automático) y se pasa a ver las sesiones montadas
            const ahora = new Date().toISOString()
            if (planId.current) await supabase.from('planes_calor').update({ datos: plan, actualizado: ahora }).eq('id', planId.current)
            else { const r = await supabase.from('planes_calor').insert({ paciente_id: pid, datos: { ...plan, inicio: plan.inicio || ahora.slice(0, 10) }, actualizado: ahora }).select('id').single(); planId.current = (r.data as any)?.id || null }
            // Se pasa de dónde se vino: desde el planificador de citas, al crear vuelve allí.
            router.push(`/torno/${pid}/calor/sesiones${sp.get('desde') ? '?desde=' + sp.get('desde') : ''}`)
          }}>{/* Que quede claro para qué fase y en qué citas: se crean solo para esa. */}
            Crear sesiones{hayFases ? ' de ' + plan.fases.l[act].n : ''} · {GI.length} citas{FF.length ? ` · ${fechaCorta(FF[0])} → ${fechaCorta(FF[FF.length - 1])}` : ''}</button>
      </div>

          {/* El reparto en sus citas (sesiones y proyección) está ahora en Ajustes de la sesión. */}
          </>}
          </>}
        </Bloque>

        {/* AJUSTES DE LA SESIÓN (Manu, 31 dic): debajo de Sesiones, lo de cada persona. */}
        {mesa && <Bloque n={4} ok={!!(mesa as any).ses} titulo="Ajustes de la sesión" pregunta="¿Qué entrena, cómo y en cuántas sesiones?" abierto={false} onToggle={() => setVelo('ajustes')}
          resumen={<small>{resumenAjustes}</small>}><span /></Bloque>}
      </div>

      {/* =================== VELOS =================== */}
      {/* EN GRANDE, LA DE SU FICHA: con sus vistas y la barra de fechas para buscar. */}
      {velo === 'neb' && <div style={{ position: 'fixed', inset: 0, zIndex: 59, background: 'rgba(38,40,37,.35)', overflow: 'hidden' }}><ProgramaPaciente pacienteId={pid} alerta={false} grandeFijo onCerrar={() => setVelo(null)}/></div>}

      {velo === 'ajustes' && mesa && <VeloCaja titulo="Ajustes de la sesión" sub="qué entrena, cómo y en cuántas sesiones · se guarda solo" onCerrar={() => setVelo(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
          {/* DE QUÉ MOLDE PARTE y cambiarlo: lo que se toque aquí es solo de esta persona. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--gr)', flexShrink: 0 }}>
            <span>Parte de: <b style={{ color: 'var(--n)' }}>{(mesa as any).molde?.nombre || 'sus ajustes de antes'}</b> · lo que cambies aquí es solo suyo</span>
            <select className="input" style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5 }} value="" onChange={e => {
              const id = e.target.value; if (!id) return
              if (!confirm('Se cambian qué entrena, partes, ejecución y sesiones de esta fase por las del molde. ¿Seguir?')) return
              const n: any = desdeMolde(id)
              cambia(m => { const a: any = m; m.z = n.z; m.t = n.t; m.m = n.m; m.nses = n.nses; m.rep = n.rep; a.ses = n.ses; a.molde = n.molde })
            }}>
              <option value="">Usar otro molde…</option>
              <option value="base">Molde del centro</option>
              {(moldes?.lista || []).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
          </div>
          <div className="mc-seg" style={{ alignSelf: 'flex-start', flexWrap: 'wrap', flexShrink: 0 }}>
            {([['zonas', 'Qué entrena'], ['obj', 'Objetivos'], ['estructura', 'Partes y tiempo'], ['ejecucion', 'Ejecución y lado'], ['sesiones', 'Reparto en sus citas'], ['montaje', 'Cómo se monta']] as const).map(([k, t]) =>
              <button key={k} className={tabAj === k ? 'on' : ''} onClick={() => setTabAj(k)}>{t}</button>)}
          </div>
          <div key={tabAj} style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tabAj === 'montaje' && <>
            <div className="mc-lbl">Cómo le gusta entrenar (lo suyo, de su ficha)</div>
            <ComoEntrena pacienteId={pid}/>
            <div className="mc-nota" style={{ marginTop: 8 }}>El orden y montaje del centro (para todos) está en El taller › Moldes de entrenamiento › Molde del centro.</div>
          </>}
          {tabAj === 'zonas' && <>
            <VeloZonas mesa={mesa} etZona={etZona} cambia={cambia} />
            <button className="mc-ig" style={{ alignSelf: 'flex-start' }} onClick={() => setVelo('mov')}>Movimientos: patrones y planos ›</button>
          </>}
          {tabAj === 'obj' && <div style={{ flex: 1, minHeight: 340 }}>
            <Bolas suyos={objSuyos} deTests={objTests} otros={[...objOtros, ...mesa.extra]} sel={mesa.o}
              onToggle={o => cambia(m => { m.o = m.o.includes(o) ? m.o.filter(x => x !== o) : [...m.o, o] })}
              onNuevo={o => cambia(m => { m.extra.push(o); m.o.push(o) })} />
          </div>}
          {tabAj === 'estructura' && <Estructura partes={partesAhora} distintas={false} cfg={cfg} minSes={minSes}
            onCambia={pp => cambiaSes(x => { Object.keys(x.E).forEach(k => { x.E[k] = clonar(pp) }); x.E.todas = pp })} />}
          {tabAj === 'ejecucion' && sesAhora && <Mezcla mix={sesAhora.MIX.A || {}} cfg={cfg} usadas={new Set(partesAhora.flatMap(x => x.i))}
            onCambia={mx => cambiaSes(x => { for (let i = 0; i < Math.max(1, mesa.nses); i++) x.MIX[LETRA[i]] = clonar(mx) })} />}
          {/* REPARTO EN SUS CITAS (Manu, 31 dic): sesiones y proyección, aquí dentro. */}
          {tabAj === 'sesiones' && <>
            <div className="mc-lbl">Sesiones · {hayFases ? plan.fases.l[act].n + ' · ' : ''}{GI.length} citas{FF.length ? ` · ${fechaCorta(FF[0])} → ${fechaCorta(FF[FF.length - 1])}` : ''}</div>
            <VeloSesiones mesa={mesa} FF={FF} NF={NF} minSes={minSes} TOT={TOT} cambia={cambia} />
            <div className="mc-lbl" style={{ marginTop: 14 }}>Proyección · hacia dónde va la intensidad</div>
        <div className="mc-ctl">
              <div className="mc-f4"><div className="mc-seg">{PROGS.map(([t], k) => <button key={k} className={mesa.prog === k ? 'on' : ''} onClick={() => cambia(m => { m.prog = k as 0 | 1 | 2 })}>{t}</button>)}</div><span style={{ color: 'var(--grl)' }}>{PROGS[mesa.prog][1]}</span></div>
              <div className="mc-f4">{mesa.prog === 1 ? 'Se mantiene la intensidad. Si quieres subirla, lo haces tú en el torno.' : <>
                Mejorar <Num v={mesa.proy.m} on={v => cambia(m => { m.proy.m = v })} /> % en {hayFases ? 'la fase' : 'el ciclo'}
                {mesa.prog === 2 && <> · bajar <Num v={mesa.proy.baja} on={v => cambia(m => { m.proy.baja = v })} /> % cada <Num v={mesa.proy.val} on={v => cambia(m => { m.proy.val = v })} />
                  <select className="input" style={{ width: 'auto', padding: '4px 8px' }} value={mesa.proy.cond} onChange={e => cambia(m => { m.proy.cond = e.target.value as any })}>{CONDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></>}</>}</div>
              <GraficoProy mesa={mesa} NF={NF} porSemana={porSemanaF} alto={150} />
              <Tiras mesa={mesa} FF={FF} NF={NF} porSemana={porSemanaF} />
              <div className="mc-ley"><span style={{ color: '#E4572E' }}>— proyección</span><span style={{ color: 'var(--g)' }}>- - tendencia</span><span style={{ marginLeft: 'auto', color: 'var(--grl)' }}>el torno propondrá los pesos para seguirla</span></div>
            </div>
          </>}
          </div>
        </div>
      </VeloCaja>}

      {velo && mesa && velo === 'obj' && <VeloCaja titulo="Objetivos" sub="los de borde verde son suyos · toca para elegir" onCerrar={() => setVelo(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%' }}>
          {puedeObj && <div style={{ maxHeight: '42%', overflow: 'auto', flexShrink: 0 }}>
            <CosasAMejorar pacienteId={pid} objetivos={objIds} puede={puedeObj} abiertoDeEntrada onCambio={recargarObjs}/>
          </div>}
          <div style={{ flex: 1, minHeight: 320 }}>
            <Bolas suyos={objSuyos} deTests={objTests} otros={[...objOtros, ...mesa.extra]} sel={mesa.o}
              onToggle={o => cambia(m => { m.o = m.o.includes(o) ? m.o.filter(x => x !== o) : [...m.o, o] })}
              onNuevo={o => cambia(m => { m.extra.push(o); m.o.push(o) })} />
          </div>
        </div>
      </VeloCaja>}

      {velo && mesa && velo === 'mov' && <VeloCaja titulo="Movimientos" sub="toca los que quieras" onCerrar={() => setVelo(null)}>
        <div style={{ overflow: 'auto', height: '100%' }}>
          {[['Patrón', NOM_MOVS], ['Plano', NOM_PLANOS]].map(([t, arr]) => (arr as string[]).length > 0 && <div key={t as string} style={{ marginBottom: 16 }}>
            <div className="mc-lbl">{t}</div>
            <div className="mc-cuads">{(arr as string[]).map(x => <button key={x} className={'mc-cuad' + (mesa.m.includes(x) ? ' on' : '')} onClick={() => cambia(m => { m.m = m.m.includes(x) ? m.m.filter(y => y !== x) : [...m.m, x] })}>{x}</button>)}</div>
          </div>)}
          {!NOM_MOVS.length && <div className="mc-nota">No hay etiquetas de patrón en la biblioteca.</div>}
        </div>
      </VeloCaja>}

      {velo && mesa && velo === 'zon' && <VeloCaja titulo="Zonas" sub="primero el tren, luego la zona y, si quieres, sus etiquetas · si no concretas, se reparte" onCerrar={() => setVelo(null)}>
        <VeloZonas mesa={mesa} etZona={etZona} cambia={cambia} />
      </VeloCaja>}

      {velo && mesa && velo === 'tiempo' && <VeloCaja titulo="Tiempo de trabajo" sub={`${GI.length} sesiones · ${porSemanaF.toFixed(1).replace('.', ',')} por semana · ${Math.round(porMes)} por mes · ${segTxt(minSes)} de trabajo por sesión`} onCerrar={() => setVelo(null)}>
        {!activas(mesa).length ? <div className="mc-nota">Primero elige a qué apunta.</div> :
          <div style={{ overflow: 'auto', height: '100%' }}><table className="mc-tabla"><thead><tr><th></th><th>Por sesión</th><th>Por semana</th><th>Por mes</th><th>{hayFases ? 'Fase' : 'Ciclo'}</th></tr></thead><tbody>
            {activas(mesa).map(c => {
              const mc = minSes * pctCapa(mesa, c.k) / 100
              const col = (x: number) => <><td>{segTxt(x)}</td><td>{segTxt(x * porSemanaF)}</td><td>{segTxt(x * porMes)}</td><td>{segTxt(x * GI.length)}</td></>
              return [<tr key={c.k} className="cap"><td>{c.n} · {Math.round(pctCapa(mesa, c.k))}%</td>{col(mc)}</tr>,
                ...itemsDe(mesa, c.k).map(x => <tr key={c.k + x}><td>{c.k === 'zon' ? nombreZona(x) : x} <span style={{ color: 'var(--grl)', fontSize: 11 }}>{Math.round(pctItem(mesa, c.k, x))}%</span></td>{col(mc * pctItem(mesa, c.k, x) / 100)}</tr>)]
            })}
            <tr className="tot"><td>Total</td><td>{segTxt(minSes)}</td><td>{segTxt(minSes * porSemanaF)}</td><td>{segTxt(minSes * porMes)}</td><td>{segTxt(minSes * GI.length)}</td></tr>
          </tbody></table></div>}
      </VeloCaja>}


      {velo === 'sesiones' && mesa && <VeloCaja titulo="Sesiones" sub={`sobre sus ${GI.length} citas reales`} onCerrar={() => setVelo(null)}>
        <VeloSesiones mesa={mesa} FF={FF} NF={NF} minSes={minSes} TOT={TOT} cambia={cambia} />
      </VeloCaja>}

      {velo === 'proy' && mesa && <VeloCaja titulo="Proyección" sub="el patrón que sigue la intensidad" onCerrar={() => setVelo(null)}>
        <div className="mc-ctl">
          <div className="mc-f4"><div className="mc-seg">{PROGS.map(([t], k) => <button key={k} className={mesa.prog === k ? 'on' : ''} onClick={() => cambia(m => { m.prog = k as 0 | 1 | 2 })}>{t}</button>)}</div><span style={{ color: 'var(--grl)' }}>{PROGS[mesa.prog][1]}</span></div>
          <div className="mc-f4">{mesa.prog === 1 ? 'Se mantiene la intensidad. Si quieres subirla, lo haces tú en el torno.' : <>
            Mejorar <Num v={mesa.proy.m} on={v => cambia(m => { m.proy.m = v })} /> % en {hayFases ? 'la fase' : 'el ciclo'}
            {mesa.prog === 2 && <> · bajar <Num v={mesa.proy.baja} on={v => cambia(m => { m.proy.baja = v })} /> % cada <Num v={mesa.proy.val} on={v => cambia(m => { m.proy.val = v })} />
              <select className="input" style={{ width: 'auto', padding: '4px 8px' }} value={mesa.proy.cond} onChange={e => cambia(m => { m.proy.cond = e.target.value as any })}>{CONDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></>}</>}</div>
          <GraficoProy mesa={mesa} NF={NF} porSemana={porSemanaF} alto={150} />
          <Tiras mesa={mesa} FF={FF} NF={NF} porSemana={porSemanaF} />
          <div className="mc-ley"><span style={{ color: '#E4572E' }}>— proyección</span><span style={{ color: 'var(--g)' }}>- - tendencia</span><span style={{ marginLeft: 'auto', color: 'var(--grl)' }}>el torno propondrá los pesos para seguirla</span></div>
        </div>
      </VeloCaja>}

      {velo === 'fases' && <VeloCaja titulo="Etapas y fases" sub="como en los ciclos: cómo se pasa de una fase a la siguiente" onCerrar={() => setVelo(null)}>
        <VeloFases onProgramar={() => router.push(`/torno/${pid}/citas?desde=mesa`)} plan={plan} dias={dias} citas={citas} objetivos={[...objSuyos, ...objTests.map(o => o.nombre), ...objOtros]} cambiaPlan={cambiaPlan} />
      </VeloCaja>}

      {velo === 'inicio' && hayFases && <VeloCaja titulo={'Empezar ' + plan.fases.l[act].n} sub={`${GI.length} citas${FF.length ? ` · ${fechaCorta(FF[0])} → ${fechaCorta(FF[FF.length - 1])}` : ''} · ¿cómo la preparamos?`}
        onCerrar={() => { if (!plan.porFase[act]) cambiaPlan(p => { p.porFase[act] = desdeMolde('base') }); setVelo(null) }}>
        <div className="mc-inicio">
          <button className="mc-op" disabled={!(act > 0 && plan.porFase[act - 1])} onClick={() => { cambiaPlan(p => { p.porFase[act] = clonar(p.porFase[act - 1]) }); setVelo(null) }}>
            <b>Continuar desde {act > 0 ? plan.fases.l[act - 1].n : 'la anterior'}</b><span>Copia lo que preparaste en la fase anterior y lo retocas. La proyección arranca donde acabó.</span></button>
          <button className="mc-op" onClick={() => { cambiaPlan(p => { p.porFase[act] = desdeMolde('base') }); setVelo(null) }}>
            <b>Con el molde del centro</b><span>Arranca con los ajustes del centro (El taller › Moldes) y cambias solo lo de esta persona.</span></button>
          {(moldes?.lista || []).map(x => <button key={x.id} className="mc-op" onClick={() => { cambiaPlan(p => { p.porFase[act] = desdeMolde(x.id) }); setVelo(null) }}>
            <b>Con el molde «{x.nombre}»</b><span>Arranca con ese molde y lo retocas para esta persona.</span></button>)}
        </div>
      </VeloCaja>}
    </div>
  )
}

// =========================================================================
// PIEZAS
// =========================================================================


function Num({ v, on }: { v: number, on: (n: number) => void }) {
  return <input type="number" className="input" style={{ width: 62, padding: '4px 6px', textAlign: 'right', display: 'inline-block' }} value={v} onChange={e => on(Math.max(0, +e.target.value || 0))} />
}

/** Se cierra al pinchar fuera (Manu, 31 dic): el «Ver» del muñeco y los datos de la programación. */
function useFuera(abierto: boolean, cerrar: () => void) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!abierto) return
    const f = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) cerrar() }
    document.addEventListener('pointerdown', f); return () => document.removeEventListener('pointerdown', f)
  }, [abierto]) // eslint-disable-line react-hooks/exhaustive-deps
  return ref
}

function Pop({ titulo, filas, grande }: { titulo: string, filas: [string, string][], grande?: boolean }) {
  const [on, setOn] = useState(false)
  const ref = useFuera(on, () => setOn(false))
  return <span ref={ref} style={{ position: 'relative', display: grande ? 'flex' : 'inline-block', flex: grande ? 1 : undefined }}>
    {grande ? <button className={'mc-linb' + (on ? ' on' : '')} style={{ ['--c' as any]: 'var(--g)', width: '100%' }} title="Citas, duración y cuánto trabajo cabe en cada clase" onClick={() => setOn(!on)}><span className="ic"><Ic name="info" size={22}/></span><small>{titulo}</small></button>
      : <button className={'mc-alc-btn' + (on ? ' on' : '')} title="Citas, duración y cuánto trabajo cabe en cada clase" onClick={() => setOn(!on)}><Ic name="info" size={15}/> {titulo}</button>}
    {on && <div className="cb-btn cb-pop">{filas.map(([a, b]) => <div key={a} className="mc-dato"><span>{a}</span><b>{b}</b></div>)}</div>}
  </span>
}

/** Barra global: arrastrar un asa pasa tiempo solo entre las dos capas que separa. */
function BarraGlobal({ mesa, TOT, onCambia }: { mesa: Mesa, TOT: number, onCambia: (wc: Record<Capa, number>) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const a = activas(mesa)
  if (!a.length) return <div className="mc-gbar"><span style={{ margin: 'auto', fontSize: 11.5, color: 'var(--grl)' }}>Elige a qué apunta y aquí se reparte el tiempo</span></div>
  const ps = a.map(c => pctCapa(mesa, c.k))
  let acc = 0
  return <div className="mc-gbar" ref={ref}>
    {a.map((c, i) => { const p = ps[i]; acc += p; const izq = acc; return [
      <div key={c.k} className="mc-gseg" style={{ width: p + '%', background: c.c }}>{c.n} <b>{Math.round(p)}%</b> · {minTxt(TOT * p / 100)}</div>,
      i < a.length - 1 && <div key={c.k + 'a'} className="mc-asa" style={{ left: izq + '%' }} onPointerDown={e => {
        const el = e.currentTarget; el.setPointerCapture(e.pointerId)
        const ini = ps.slice(0, i).reduce((n, v) => n + v, 0), par = ps[i] + ps[i + 1]
        el.onpointermove = ev => {
          const r = ref.current!.getBoundingClientRect()
          const v = Math.max(5, Math.min(par - 5, (ev.clientX - r.left) / r.width * 100 - ini))
          const wc: any = { ...mesa.wc }; a.forEach((x, j) => { wc[x.k] = ps[j] }); wc[a[i].k] = v; wc[a[i + 1].k] = par - v
          onCambia(wc)
        }
        el.onpointerup = () => { el.onpointermove = null }
      }} />] })}
  </div>
}

/** Objetivos flotando: los suyos más grandes y con borde verde. */
function Bolas({ suyos, deTests = [], otros, sel, onToggle, onNuevo }: { suyos: string[], deTests?: { nombre: string, porque: string[] }[], otros: string[], sel: string[], onToggle: (o: string) => void, onNuevo: (o: string) => void }) {
  const caja = useRef<HTMLDivElement>(null)
  const [txt, setTxt] = useState('')
  // La clave es el texto: así marcar una bola no vuelve a lanzar la animación desde cero
  const clave = suyos.join('|') + '#' + deTests.map(t => t.nombre).join('|') + '#' + otros.join('|')
  const todos = useMemo(() => [
    ...suyos.map(n => ({ n, suyo: true, test: null as string[] | null })),
    ...deTests.map(t => ({ n: t.nombre, suyo: false, test: t.porque })),
    ...otros.map(n => ({ n, suyo: false, test: null as string[] | null })),
  ], [clave]) // eslint-disable-line react-hooks/exhaustive-deps
  const refs = useRef<(HTMLDivElement | null)[]>([])
  useEffect(() => {
    const C = caja.current
    if (!C) return
    const W = C.clientWidth, H = C.clientHeight
    const b = todos.map(o => { const r = o.suyo ? 62 : o.test ? 54 : 46; return { r, x: r + Math.random() * Math.max(1, W - 2 * r), y: 60 + r + Math.random() * Math.max(1, H - 60 - 2 * r), vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6 } })
    let an = 0
    const paso = () => {
      b.forEach(q => { q.x += q.vx; q.y += q.vy; if (q.x < q.r || q.x > W - q.r) q.vx *= -1; if (q.y < q.r + 50 || q.y > H - q.r) q.vy *= -1; q.x = Math.max(q.r, Math.min(W - q.r, q.x)); q.y = Math.max(q.r + 50, Math.min(H - q.r, q.y)) })
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
        const a = b[i], c = b[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy), m = a.r + c.r + 6
        if (d < m && d > 0) { const nx = dx / d, ny = dy / d, e = (m - d) / 2; a.x -= nx * e; a.y -= ny * e; c.x += nx * e; c.y += ny * e; [a.vx, c.vx] = [c.vx, a.vx]; [a.vy, c.vy] = [c.vy, a.vy] }
      }
      b.forEach((q, i) => { const el = refs.current[i]; if (el) el.style.transform = `translate(${q.x - q.r}px,${q.y - q.r}px)` })
      an = requestAnimationFrame(paso)
    }
    paso()
    return () => cancelAnimationFrame(an)
  }, [todos])
  return <div ref={caja} style={{ position: 'relative', height: '100%' }}>
    <div style={{ position: 'absolute', right: 0, top: 0, zIndex: 2, display: 'flex', gap: 6 }}>
      <input className="input" placeholder="Otro objetivo…" value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && txt.trim()) { onNuevo(txt.trim()); setTxt('') } }} />
      <button className="btn btn-p btn-sm" onClick={() => { if (txt.trim()) { onNuevo(txt.trim()); setTxt('') } }}>Añadir</button>
    </div>
    {todos.map((o, i) => <div key={o.n} ref={el => { refs.current[i] = el }} className={'mc-esf' + (o.suyo ? ' suyo' : '') + (o.test ? ' test' : '') + (sel.includes(o.n) ? ' on' : '')}
      title={o.test ? 'De sus tests: ' + o.test.join(' · ') : undefined}
      style={{ width: (o.suyo ? 124 : o.test ? 108 : 92), height: (o.suyo ? 124 : o.test ? 108 : 92) }} onClick={() => onToggle(o.n)}>{o.n}{o.suyo && <small>suyo</small>}{o.test && <small>de un test</small>}</div>)}
    {!todos.length && <div className="mc-nota" style={{ paddingTop: 60 }}>No tiene objetivos abiertos. Escribe uno arriba.</div>}
  </div>
}


/** Carta 3: el muñeco 3D en el centro y las zonas alrededor (superior a la izquierda, inferior a la derecha). */
const EJES_VER = ['conc', 'exc', 'excl', 'iso', 'expl', 'plio']
/* EL MUÑECO CON TRES LÍNEAS (Manu, 31 dic). Tres botones con su icono y su color: lo más
   entrenado (gris), lo que se le pide ahora (verde) y compensar (naranja). Cada uno pone o quita
   su barra en cada fila. Debajo, los puntitos pasan de hoja: zonas, métodos, ejecución,
   estiramiento, movimientos y planos. Compensar vale en todas: en zonas, como antes (marcar y
   llevar a los ajustes); en las listas, la barra naranja se arrastra y las demás se reparten. */
const COL_H = '#7E6FB4', COL_P = 'var(--g)', COL_C = '#E8A33D'
function Comparativa({ mesa, hechoZpct, planZona, mapaHecho, onAjustes, resumenAj, cfg, filtro, setFiltro, pctFiltro, comp, hojas, compL, onCompL, minSes, grande, onAbrir, onCerrar }: any) {
  /* EN GRANDE (Manu, 31 dic): al pinchar el muñeco se amplía, como la nebulosa, y aparece
     «Comparar»: a la derecha se elige una ejecución y/o intensidades, y el muñeco, las zonas y
     las hojas enseñan solo ese trabajo (el cruce). */
  const [cmp, setCmp] = useState(false)
  const nomE = (id: string) => cfg?.ejecuciones.find((e: any) => e.id === id)?.nombre || id
  const nomI = (id: string) => cfg?.intensidades.find((e: any) => e.id === id)?.nombre || id
  const textoVer = [...(filtro?.eje || []).map(nomE), ...(filtro?.int || []).map(nomI)].join(' · ') || 'todo'
  const [lin, setLin] = useState({ hecho: true, pide: false })
  const [hoja, setHoja] = useState(0)
  const HOJAS = ['Zonas', ...(hojas || []).map((h: any) => h.t)]
  const vista: 'hecho' | 'plan' = lin.pide && !lin.hecho ? 'plan' : 'hecho'
  const caja = useRef<HTMLDivElement>(null)
  const visor = useRef<MapaCalor3D | null>(null)
  const [listo, setListo] = useState(false)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const { crearMapaCalor } = await import('@/lib/anim3d/mapaCalor')
        if (!caja.current) return
        const v = await crearMapaCalor(caja.current)
        if (!vivo) { v.destruir(); return }
        visor.current = v; setListo(true)
      } catch { /* sin WebGL: quedan los datos */ }
    })()
    return () => { vivo = false; visor.current?.destruir(); visor.current = null }
  }, [])
  useEffect(() => {
    const v = visor.current
    if (!v) return
    if (vista === 'hecho') {
      const maxZ = Math.max(0, ...Object.values(mapaHecho.zonas).map((z: any) => z.seg)), maxM = Math.max(0, ...(Object.values(mapaHecho.musculos) as number[]))
      const zonas: Record<string, any> = {}
      ZONAS.forEach(z => { const s = mapaHecho.zonas[z.k]?.seg || 0; if (s > 0) zonas[z.k] = { v: s / maxZ, huesos: z.huesos, off: z.off } })
      v.poner({ zonas, musculos: Object.fromEntries(Object.entries(mapaHecho.musculos).map(([k, s]: any) => [k, maxM ? s / maxM : 0])) })
    } else {
      const mus: Record<string, number> = {}, zonas: Record<string, any> = {}
      const mx = Math.max(1, ...ZPLAN.map(z => planZona(z.k)))
      ZPLAN.forEach(z => { const p = planZona(z.k) / mx; if (!p) return; z.rig.forEach(g => { mus[g] = p }); z.art.forEach(a => { const Z = ZONAS.find(x => x.k === a); if (Z) zonas[a] = { v: p, huesos: Z.huesos, off: Z.off } }) })
      v.poner({ zonas, musculos: mus })
    }
  }, [vista, listo, mapaHecho, mesa]) // eslint-disable-line react-hooks/exhaustive-deps

  // Los números de cada fila, cada uno del color de su línea.
  const nums = (h: number, p: number, c: number | null) => <div className="cv">
    {lin.hecho && <b style={{ color: '#6A5AA6' }}>{Math.round(h)}%</b>}
    {lin.pide && <b style={{ color: 'var(--gd)' }}>{Math.round(p)}%</b>}
    {c != null && <b style={{ color: '#B7791F' }}>{Math.round(c)}%</b>}</div>

  // ---- ZONAS (como estaba) ----
  const zs = ZPLAN.map(z => ({ ...z, h: hechoZpct[z.k] || 0, p: planZona(z.k) }))
  const colZ = (t: string) => zs.filter(z => z.t === t).map(z => <div key={z.k} className="mc-call">
    <div className="cn"><b>{z.n}</b>{comp?.on && <label className="mc-compchk"><input type="checkbox" checked={comp.sel.includes(z.k)} onChange={() => comp.marcar(z.k)}/> compensar</label>}</div>
    {lin.hecho && <div className="cb"><i style={{ width: Math.min(100, z.h * 3.2) + '%', background: COL_H }} /></div>}
    {lin.pide && <div className="cb"><i style={{ width: Math.min(100, z.p * 3.2) + '%', background: COL_P }} /></div>}
    {comp?.on && <div className="cb"><i style={{ width: Math.min(100, comp.pct(z.k) * 3.2) + '%', background: COL_C }} /></div>}
    {nums(z.h, z.p, comp?.on ? comp.pct(z.k) : null)}</div>)

  // ---- LISTAS (métodos, ejecución…) ----
  const L = hoja > 0 ? hojas[hoja - 1] : null
  const f: { k: string, n: string, h: number, p: number }[] = L?.f || []
  const puesto = f.some(x => compL?.[x.k])
  const [borr, setBorr] = useState<Record<string, number> | null>(null)
  /* LA PROPUESTA DE COMPENSAR (Manu, 31 dic): lo justo para que, sumado a lo que ya lleva,
     todo quede igual: lo que más ha hecho baja (hasta 0) y lo que menos, sube. Se ajusta arrastrando. */
  const propuesta = (() => { const n = f.length || 1, o: Record<string, number> = {}
    f.forEach(x => { o[x.k] = Math.max(0, 200 / n - x.h) }); const t = Object.values(o).reduce((a, b) => a + b, 0) || 1
    Object.keys(o).forEach(k => { o[k] = o[k] / t * 100 }); return o })()
  const meta = (x: any) => borr ? borr[x.k] ?? 0 : puesto ? (compL?.[x.k]?.t ?? 0) : propuesta[x.k] ?? 0
  const esc = 100 / Math.max(35, ...f.map(x => Math.max(x.h, x.p)))
  const guardar = (v: Record<string, number>) => onCompL?.(Object.fromEntries(f.map(x => [x.k, { h: x.h, t: Math.round((v[x.k] ?? 0) * 10) / 10 }])))
  const mover = (k: string, v: number) => {
    const base = Object.fromEntries(f.map(x => [x.k, meta(x)])) as Record<string, number>
    v = Math.max(0, Math.min(100, v))
    const resto = 100 - base[k], otros = f.filter(x => x.k !== k)
    const nuevo: Record<string, number> = { [k]: v }
    otros.forEach(x => { nuevo[x.k] = resto > 0 ? base[x.k] * (100 - v) / resto : (100 - v) / Math.max(1, otros.length) })
    return nuevo
  }
  const arrastrar = (k: string) => (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget, rc = el.getBoundingClientRect(); el.setPointerCapture(e.pointerId)
    let cur = mover(k, (e.clientX - rc.left) / rc.width * 100 / esc); setBorr(cur)
    el.onpointermove = ev => { cur = mover(k, (ev.clientX - rc.left) / rc.width * 100 / esc); setBorr(cur) }
    el.onpointerup = () => { el.onpointermove = null; setBorr(null); guardar(cur) }
  }
  const filaL = (x: any) => { const m = meta(x)
    return <div key={x.k} className={'mc-call' + (x.h === 0 && x.p === 0 && !(comp?.on && m > 0) ? ' cero' : '')}>
      <div className="cn"><b>{x.n}</b></div>
      {lin.hecho && <div className="cb"><i style={{ width: Math.min(100, x.h * esc) + '%', background: COL_H }} /></div>}
      {lin.pide && <div className="cb"><i style={{ width: Math.min(100, x.p * esc) + '%', background: COL_P }} /></div>}
      {comp?.on && <div className="cb co" title="Arrastra para cambiarlo" onPointerDown={onCompL ? arrastrar(x.k) : undefined}><i style={{ width: Math.min(100, m * esc) + '%', background: COL_C }} /></div>}
      {nums(x.h, x.p, comp?.on ? m : null)}
      {comp?.on && <div className="cv" style={{ color: '#B7791F' }}>{segTxt(minSes * m / 100)} por sesión</div>}
    </div> }
  const mitad = Math.ceil(f.length / 2)

  const LINEAS = [
    { k: 'hecho', ic: 'stats', t: 'Lo más entrenado', c: COL_H, on: lin.hecho, fn: () => setLin(l => ({ ...l, hecho: !l.hecho })) },
    { k: 'pide', ic: 'objetivo', t: 'Lo que se le pide ahora', c: COL_P, on: lin.pide, fn: () => setLin(l => ({ ...l, pide: !l.pide })) },
    { k: 'comp', ic: 'cambio', t: 'Compensar', c: COL_C, on: !!comp?.on, fn: () => comp?.alternar() },
    ...(grande ? [{ k: 'cmp', ic: 'filtro', t: 'Comparar', c: 'var(--n)', on: cmp, fn: () => { if (cmp) setFiltro({ int: [], eje: [] }); setCmp(!cmp) } }] : []),
  ]
  return <div className="mc-carta c3" style={grande ? { height: '100%', minHeight: 0 } : undefined}>
    <div className="mc-lin">
      {LINEAS.map(b => <button key={b.k} className={'mc-linb' + (b.on ? ' on' : '')} style={{ ['--c' as any]: b.c }} onClick={b.fn}>
        <span className="ic"><Ic name={b.ic as any} size={22}/></span><small>{b.t}</small></button>)}
      {grande && <button className="btn-vista" style={{ alignSelf: 'flex-start' }} onClick={onCerrar}>Cerrar ✕</button>}
    </div>
    <div className="mc-hojas">
      {comp?.on && hoja === 0 && <button className="btn btn-p btn-sm" onClick={comp.llevar}>Llevarlo a los ajustes</button>}
      {/* «Ver» (filtrar el muñeco por ejecución o intensidad) quitado (Manu, 31 dic): ya lo dicen las hojas. */}
    </div>
    <div style={grande && cmp ? { flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 280px', gap: 18 } : { flex: 1, minHeight: 0, display: 'flex' }}>
    <div className="mc-comp" style={grande ? { gridTemplateColumns: '1fr minmax(260px, 30%) 1fr' } : undefined}>
      <div className="lado">{hoja === 0 ? colZ('sup') : f.slice(0, mitad).map(filaL)}</div>
      <div className="mc-centro" onClick={grande ? undefined : onAbrir} style={grande ? undefined : { cursor: 'zoom-in' }} title={grande ? undefined : 'Ampliar'}><button type="button" className="mc-hojab" onClick={() => { setHoja((hoja + 1) % HOJAS.length); setBorr(null) }} title="Pasar de hoja">
        {HOJAS[hoja]}<span style={{ display: 'inline-flex', gap: 2, marginLeft: 2 }}>{HOJAS.map((_, k) => <i key={k} style={{ width: 4, height: 4, borderRadius: '50%', background: 'currentColor', opacity: k === hoja ? 1 : .3 }}/>)}</span></button><div ref={caja} className="cuerpo" /></div>
      <div className="lado">{hoja === 0 ? colZ('inf') : f.slice(mitad).map(filaL)}</div>
    </div>
    {grande && cmp && cfg && <div className="mc-cmp">
      <div className="mc-lbl">Comparar: qué trabajo se ve</div>
      <div className="fila"><span>Ejecución</span>{EJES_VER.map(id => { const E = cfg.ejecuciones.find((e: any) => e.id === id); if (!E) return null; const on = filtro.eje[0] === id
        return <button key={id} className={on ? 'on' : ''} onClick={() => setFiltro({ ...filtro, eje: on ? [] : [id] })}>{E.nombre}</button> })}</div>
      <div className="fila"><span>Intensidad <small>(varias)</small></span>{cfg.intensidades.filter((i: any) => i.id !== 'lib').map((I: any) => { const on = filtro.int.includes(I.id)
        return <button key={I.id} className={on ? 'on' : ''} style={on ? { background: I.color, borderColor: I.color } : undefined}
          onClick={() => setFiltro({ ...filtro, int: on ? filtro.int.filter((x: string) => x !== I.id) : [...filtro.int, I.id] })}>{I.nombre}</button> })}</div>
      {(filtro.int.length > 0 || filtro.eje.length > 0) && <div className="tot"><b>{textoVer}</b>: {pctFiltro ?? 0}% de todo su trabajo <button onClick={() => setFiltro({ int: [], eje: [] })}>Ver todo</button></div>}
    </div>}
    </div>
    <div className="mc-ley">{lin.hecho && <span><i style={{ background: COL_H }} />lo más entrenado (3 meses)</span>}{lin.pide && <span><i style={{ background: COL_P }} />lo que se le pide ahora</span>}{comp?.on && <span><i style={{ background: COL_C }} />si compensamos</span>}</div>
  </div>
}



function VeloComp({ plan, dias, minSes, hechoZ, hechoM, objSuyos, nombreFase, onAplicar }: any) {
  const act = plan.faseAct
  const previas: number[] = plan.fases.l.length ? plan.fases.l.map((_: any, k: number) => k).filter((k: number) => k < act && plan.porFase[k]) : []
  const [prev, setPrev] = useState(previas.length > 0)
  // Base: lo hecho (en minutos) + lo planificado en fases anteriores si se marca
  const base = useMemo(() => {
    const z: Record<string, number> = {}, m: Record<string, number> = {}
    ZPLAN.forEach(x => { z[x.k] = (hechoZ[x.k] || 0) / 60 })
    Object.entries(hechoM as Record<string, number>).forEach(([k, v]) => { m[k] = v / 60 })
    if (prev) previas.forEach(k => {
      const pf: Mesa = plan.porFase[k], n = citasDeFase(plan, dias, k).length
      ;(['zon', 'mov'] as Capa[]).forEach(c => itemsDe(pf, c).forEach(x => { const v = minSes * n * pctCapa(pf, c) * pctItem(pf, c, x) / 1e4; const o = c === 'zon' ? z : m; o[x] = (o[x] || 0) + v }))
    })
    const pc = (o: Record<string, number>) => { const t = Object.values(o).reduce((n, v) => n + v, 0) || 1; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / t * 100)])) as Record<string, number> }
    return { z: pc(z), m: pc(m) }
  }, [prev, hechoZ, hechoM]) // eslint-disable-line react-hooks/exhaustive-deps
  const med = (o: Record<string, number>) => { const v = Object.values(o).sort((a, b) => a - b); return v[Math.floor(v.length / 2)] ?? 0 }
  const [selZ, setSelZ] = useState<string[]>(() => ZPLAN.filter(z => base.z[z.k] <= med(base.z)).map(z => z.k))
  const [selM, setSelM] = useState<string[]>(() => Object.keys(base.m).filter(k => base.m[k] <= med(base.m)).sort((a, b) => base.m[a] - base.m[b]).slice(0, 4))
  const [selO, setSelO] = useState<string[]>(objSuyos)
  const mxZ = Math.max(...Object.values(base.z), 0), mxM = Math.max(...Object.values(base.m), 0)
  const prop = (sel: string[], h: Record<string, number>, mx: number) => { const w = (k: string) => mx - (h[k] || 0) + 2, s = sel.reduce((n, k) => n + w(k), 0); return (k: string) => sel.includes(k) && s ? Math.round(w(k) / s * 100) : 0 }
  const pz = prop(selZ, base.z, mxZ), pm = prop(selM, base.m, mxM)
  const tg = (l: string[], set: (x: string[]) => void, k: string) => set(l.includes(k) ? l.filter(x => x !== k) : [...l, k])
  const fila = (on: boolean, nom: string, h: number, p: number, fn: () => void) => <label key={nom} className="mc-rkf" style={{ gridTemplateColumns: '22px 1fr 110px', cursor: 'pointer' }}>
    <input type="checkbox" checked={on} onChange={fn} />
    <div><div className="nm">{nom}</div><div className="br" style={{ background: 'none' }}><i style={{ width: Math.min(100, h * 3) + '%', background: '#B8BAB5' }} /></div><div className="br" style={{ background: 'none', marginTop: 2 }}><i style={{ width: p + '%', background: 'var(--g)' }} /></div></div>
    <div className="v">{h}% → <b style={{ display: 'inline', color: 'var(--gd)' }}>{p}%</b></div></label>
  return <div className="mc-ctl">
    <label className="mc-f4" style={{ cursor: 'pointer' }}><input type="checkbox" checked={prev} disabled={!previas.length} onChange={e => setPrev(e.target.checked)} /> Contar también lo planificado en fases anteriores
      <span style={{ color: 'var(--grl)' }}>{previas.length ? '(' + previas.map(k => plan.fases.l[k].n).join(', ') + ')' : '(no hay fases anteriores preparadas)'}</span></label>
    <div className="mc-ranks">
      <div className="rk"><h4>Zonas<span>hizo → propone</span></h4>{[...ZPLAN].sort((a, b) => base.z[a.k] - base.z[b.k]).map(z => fila(selZ.includes(z.k), z.n, base.z[z.k] || 0, pz(z.k), () => tg(selZ, setSelZ, z.k)))}</div>
      <div className="rk"><h4>Movimientos<span>hizo → propone</span></h4>{Object.keys(base.m).sort((a, b) => base.m[a] - base.m[b]).map(m => fila(selM.includes(m), m, base.m[m] || 0, pm(m), () => tg(selM, setSelM, m)))}
        {!Object.keys(base.m).length && <div className="mc-nota">No hay etiquetas de patrón.</div>}</div>
      <div className="rk"><h4>Objetivos<span>relacionar con</span></h4>
        {objSuyos.map((o: string) => <label key={o} className="mc-rkf" style={{ gridTemplateColumns: '22px 1fr', cursor: 'pointer' }}><input type="checkbox" checked={selO.includes(o)} onChange={() => tg(selO, setSelO, o)} /><div className="nm">{o}</div></label>)}
        {!objSuyos.length && <div className="mc-nota">No tiene objetivos abiertos.</div>}
        <div className="mc-nota" style={{ marginTop: 12 }}>Lo menos trabajado se lleva más tiempo. Al llevarlo, se carga en los ajustes de la sesión ({nombreFase}) y lo puedes retocar.</div>
        <button className="btn btn-p" style={{ marginTop: 14, width: '100%' }} onClick={() => onAplicar(selZ, Object.fromEntries(selZ.map(k => [k, pz(k)])), selM, Object.fromEntries(selM.map(k => [k, pm(k)])), selO)}>Llevarlo a los ajustes de la sesión</button></div>
    </div>
  </div>
}

function VeloSesiones({ mesa, FF, NF, minSes, TOT, cambia }: { mesa: Mesa, FF: string[], NF: number, minSes: number, TOT: number, cambia: (fn: (m: Mesa) => void) => void }) {
  const sesDe = (i: number) => i % mesa.nses
  const minItem = (x: { k: string, capa: Capa }) => TOT * pctCapa(mesa, x.capa) * pctItem(mesa, x.capa, x.k) / 1e4
  return <div className="mc-ctl">
    <div className="mc-f4">Sesiones distintas <Paso v={mesa.nses} min={1} max={NF} on={v => cambia(m => { m.nses = v; m.rep = Math.min(m.rep, v) })} />
      <span>{mesa.nses === 1 ? 'la misma en todas las citas' : mesa.nses === NF ? 'una distinta en cada cita' : `se turnan: ${LETRA.slice(0, mesa.nses).split('').join(', ')}…`}</span></div>
    <Letras FF={FF} NF={NF} sesDe={sesDe} />
    <div className="mc-f4">Repartir todo el trabajo cada <Paso v={mesa.rep} min={1} max={mesa.nses} on={v => cambia(m => { m.rep = v })} /> sesiones
      <span style={{ color: 'var(--grl)' }}>{mesa.rep === 1 ? '= todo en cada sesión' : ''}</span></div>
    {mesa.nses > 1 && <div className="mc-aviso"><span className="dot" />{mesa.rep === 1 ? <span>Cada sesión trabaja <b>todo</b> lo elegido, con ejercicios distintos en cada una.</span>
      : <span>Bloques: <b>{bloques(mesa).map(b => b.join('+')).join(' · ')}</b>. En cada bloque se hace todo el trabajo; cada cosa se hace <b>{frecTxt(mesa.rep)}</b>.</span>}</div>}
    <div className="mc-sescols">{Array.from({ length: mesa.nses }, (_, si) => {
      const fechas = FF.filter((_, i) => sesDe(i) === si), its = contenido(mesa, si)
      // Cada sesión se llena hasta el trabajo de la cita: lo que lleva se estira o encoge en proporción
      const sumB = its.reduce((n, x) => n + minItem(x), 0), t = (x: any) => sumB ? minItem(x) * minSes / sumB : 0
      return <div key={si} className="mc-sescol" style={{ borderTop: `4px solid ${colSes(si)}` }}>
        <h4 style={{ color: colSes(si) }}>Sesión {LETRA[si]} <span>· {fechas.length} veces</span></h4><div className="cu">{fechas.map(fechaCorta).join(' · ')}</div>
        {its.length ? (['obj', 'zon', 'mov'] as Capa[]).map(c => { const g = its.filter(x => x.capa === c); if (!g.length) return null
          return <div key={c}><div className="it gr">{c === 'obj' ? 'Objetivos' : c === 'zon' ? 'Zonas' : 'Movimientos'}<span>{segTxt(g.reduce((n, x) => n + t(x), 0))}</span></div>
            {g.map(x => <div key={x.k} className="it">{x.n}<span>{segTxt(t(x))}</span></div>)}</div> }) : <div className="mc-nota">Nada elegido aún</div>}
        <div className="it tot">Trabajo<span>{segTxt(its.length ? minSes : 0)}</span></div>
      </div>
    })}</div>
  </div>
}


function Letras({ FF, NF, sesDe }: { FF: string[], NF: number, sesDe: (i: number) => number }) {
  return <div className="mc-tira" style={{ gridTemplateColumns: `repeat(${NF},1fr)` }}>{FF.map((f, i) => <div key={i} className="ci" style={{ borderColor: colSes(sesDe(i)) + '66' }}><b style={{ color: colSes(sesDe(i)) }}>{LETRA[sesDe(i)]}</b><span>{NF > 14 ? f.slice(8, 10) : fechaCorta(f)}</span></div>)}</div>
}

function Tiras({ mesa, FF, NF, porSemana }: { mesa: Mesa, FF: string[], NF: number, porSemana: number }) {
  let n = 0
  return <>
    <div className="mc-tira mc-num" style={{ gridTemplateColumns: `repeat(${NF},1fr)` }}>{FF.map((_, i) => { const b = bajaEn(i, mesa.prog, mesa.proy, NF, porSemana); n++; return <div key={i} className={'ci' + (b ? ' desc' : '')}>{b ? '↓ ' + n : n}</div> })}</div>
    <Letras FF={FF} NF={NF} sesDe={i => i % mesa.nses} />
  </>
}

function GraficoProy({ mesa, NF, porSemana, alto }: { mesa: Mesa, NF: number, porSemana: number, alto: number }) {
  const W = 1200, H = 100, X = (i: number) => (i + 0.5) * W / NF, Y = (y: number) => H - 6 - y * (H - 14)
  const m = mesa.proy.m / 100, K = 0.5 / Math.max(m, 0.05), y = (v: number) => Math.max(0.08, Math.min(0.95, 0.35 + (v - 1) * K))
  const pts = Array.from({ length: NF }, (_, i) => curva(mesa.prog, i, NF, mesa.proy, porSemana))
  const pl = (a: number[][]) => a.map(q => q.join(',')).join(' ')
  return <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: alto, marginTop: 6 }}>
    <polyline points={pl(pts.map((c, i) => [X(i), Y(mesa.prog === 1 ? 0.35 : y(c.T))]))} fill="none" stroke="var(--g)" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
    <polyline points={pl(pts.map((c, i) => [X(i), Y(y(c.v))]))} fill="none" stroke="#E4572E" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
  </svg>
}

/* SUS CITAS EN MINICALENDARIOS, un mes al lado de otro como en el programador de citas:
   cada día con cita pintado del color de su fase. Antes era una tira con una casilla por
   cita y con muchas citas no se leía nada. */
/** Un bloque de la mesa: su número (✓ si está hecho), la pregunta y, cerrado, una línea de cómo está. */
function Bloque({ n, ok, titulo, pregunta, resumen, abierto, onToggle, children, fijo }: { n: number, ok: boolean, titulo: string, pregunta: string, resumen: React.ReactNode, abierto: boolean, onToggle: () => void, children: React.ReactNode, fijo?: React.ReactNode }) {
  return <div className={'mc-blq' + (abierto ? ' abierto' : '')}>
    <div className="mc-bh" onClick={onToggle}>
      <span className={'mc-num' + (ok ? ' ok' : '')}>{ok ? '✓' : n}</span>
      <div><div className="bt">{titulo}</div><div className="bq">{pregunta}</div></div>
      <div className="res">{resumen}</div>
      <span className="fl">{abierto ? '▴' : '▾'}</span>
    </div>
    {fijo}
    {abierto && <div className="mc-bb">{children}</div>}
  </div>
}

function MiniCalFases({ citas, fase, nombres, onProgramar }: { citas: { fecha: string }[], fase: (i: number) => number, nombres: string[], onProgramar: () => void }) {
  const porDia: Record<string, number> = {}
  citas.forEach((c, i) => { porDia[c.fecha] = fase(i) })
  const meses: Date[] = []
  if (citas.length) {
    const d = new Date(citas[0].fecha + 'T12:00:00'); d.setDate(1)
    const fin = new Date(citas[citas.length - 1].fecha + 'T12:00:00')
    while (d <= fin && meses.length < 12) { meses.push(new Date(d)); d.setMonth(d.getMonth() + 1) }
  }
  const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const hayFuera = Object.values(porDia).some(k => k < 0)
  return <div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '4px 0 10px', fontSize: 12 }}>
      {nombres.map((n, k) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: COLF[k % COLF.length] }} />{n}</span>)}
      {hayFuera && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--grl)' }}><i style={{ width: 10, height: 10, borderRadius: 3, border: '1px dashed var(--bd)' }} />sin fase</span>}
      <button className="mc-alc-btn" style={{ marginLeft: 'auto' }} onClick={onProgramar}><IcoCal /> Programar citas</button>
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
      {meses.map((m, mi) => {
        const y = m.getFullYear(), mm = m.getMonth(), primero = (new Date(y, mm, 1).getDay() + 6) % 7, n = new Date(y, mm + 1, 0).getDate()
        return <div key={mi} style={{ width: 196 }}>
          <div style={{ fontSize: 12.5, textAlign: 'center', marginBottom: 4, textTransform: 'capitalize' }}>{m.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 3 }}>
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => <div key={d} style={{ fontSize: 9.5, color: 'var(--grl)', textAlign: 'center' }}>{d}</div>)}
            {Array.from({ length: primero }, (_, i) => <div key={'v' + i} />)}
            {Array.from({ length: n }, (_, i) => {
              const f = iso(y, mm, i + 1), k = porDia[f]
              const tiene = k !== undefined, col = tiene && k >= 0 ? COLF[k % COLF.length] : ''
              return <div key={f} title={tiene ? (k >= 0 ? nombres[k] : 'sin fase') : undefined}
                style={{ height: 22, borderRadius: 6, fontSize: 10.5, display: 'grid', placeItems: 'center',
                  background: col || 'transparent', color: col ? '#fff' : tiene ? 'var(--gr)' : 'var(--grl)', border: tiene && !col ? '1px dashed var(--bd)' : 'none' }}>{i + 1}</div>
            })}
          </div>
        </div>
      })}
    </div>
  </div>
}

function VeloFases({ plan, dias, citas, objetivos, cambiaPlan, onProgramar }: any) {
  const F = plan.fases, uni = F.tipo === 'tiempo' ? 'semanas' : F.tipo === 'ses' ? 'citas' : 'citas (estimado)'
  const tot = F.l.reduce((n: number, f: any) => n + (+f.v || 0), 0), cab = F.tipo === 'tiempo' ? Math.ceil(((dias[dias.length - 1] || 0) + 1) / 7) : dias.length
  // Al mover o borrar una fase, lo preparado (y su estado) se mueve con ella
  const mover = (p: PlanCalor, k: number, a: 'del' | 'sub' | 'baj') => {
    const arr = p.fases.l.map((_, j) => [p.porFase[j], p.estadoF[j]] as const) as any[]
    const sw = (j: number) => { [p.fases.l[j], p.fases.l[k]] = [p.fases.l[k], p.fases.l[j]];[arr[j], arr[k]] = [arr[k], arr[j]] }
    if (a === 'del') { p.fases.l.splice(k, 1); arr.splice(k, 1) }
    if (a === 'sub') sw(k - 1)
    if (a === 'baj') sw(k + 1)
    p.porFase = {}; p.estadoF = {}
    arr.forEach(([pf, e], j) => { if (pf) p.porFase[j] = pf; if (e) p.estadoF[j] = e })
    p.faseAct = Math.min(p.faseAct, Math.max(0, p.fases.l.length - 1))
  }
  // Con ciclo, las fases son las suyas: aquí solo se ven (se cambian en el ciclo).
  if (F.tipo === 'ciclo') return <div className="mc-ctl">
    <div className="mc-nota" style={{ marginTop: 0 }}>Las fases son las de su ciclo «{F.ciclo?.nombre}». Se cambian en su ficha › Entreno › Ciclos.</div>
    <div>{F.l.map((f: any, k: number) => <div key={k} className="mc-fase" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
      <span className="dot" style={{ background: COLF[k % COLF.length] }} /><b style={{ fontWeight: 500 }}>{f.n}</b>
      <span style={{ fontSize: 12, color: 'var(--gr)' }}>{f.nunca ? (k < plan.faseAct ? 'superada' : 'cuando supere la anterior') : f.desde || f.hasta ? `${f.desde ? fechaCorta(f.desde) : '…'} → ${f.hasta ? fechaCorta(f.hasta) : '…'}` : 'la actual'}</span>
    </div>)}</div>
    <div className="mc-lbl" style={{ margin: '6px 0 0' }}>Cómo caen en sus citas</div>
    <MiniCalFases citas={citas} fase={(i: number) => faseDe(plan, dias, i)} nombres={F.l.map((f: any) => f.n)} onProgramar={onProgramar} />
  </div>
  return <div className="mc-ctl">
    <div className="mc-f4"><div className="mc-seg">{TIPOSF.map(([k, t]) => <button key={k} className={F.tipo === k ? 'on' : ''} onClick={() => cambiaPlan((p: PlanCalor) => { if (k === 'tiempo' && p.fases.tipo !== 'tiempo') p.fases.l.forEach(f => { f.v = Math.max(1, Math.round(f.v / 2)) }); p.fases.tipo = k })}>{t}</button>)}</div>
      <span style={{ color: 'var(--grl)' }}>{TIPOSF.find(x => x[0] === F.tipo)![2]}</span></div>
    <div>{F.l.map((f: any, k: number) => <div key={k} className="mc-fase">
      <span className="dot" style={{ background: COLF[k % COLF.length] }} />
      <input className="input" value={f.n} onChange={e => cambiaPlan((p: PlanCalor) => { p.fases.l[k].n = e.target.value })} />
      <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input className="input" type="number" min={1} value={f.v} style={{ width: 64, textAlign: 'right' }} onChange={e => cambiaPlan((p: PlanCalor) => { p.fases.l[k].v = Math.max(1, +e.target.value || 1) })} /><span style={{ fontSize: 12, color: 'var(--gr)' }}>{uni}</span></span>
      {F.tipo === 'eval' ? <select className="input" value={f.o || ''} onChange={e => cambiaPlan((p: PlanCalor) => { p.fases.l[k].o = e.target.value })}><option value="">— se pasa con… —</option>{objetivos.map((o: string) => <option key={o}>{o}</option>)}<option>Test de evaluación</option></select> : <span />}
      <span className="acc"><button disabled={k === 0} onClick={() => cambiaPlan((p: PlanCalor) => mover(p, k, 'sub'))}>↑</button><button disabled={k === F.l.length - 1} onClick={() => cambiaPlan((p: PlanCalor) => mover(p, k, 'baj'))}>↓</button><button onClick={() => cambiaPlan((p: PlanCalor) => mover(p, k, 'del'))}>✕</button></span>
    </div>)}
      <button className="mc-ig" style={{ margin: '10px 0 0', fontSize: 12.5, padding: '6px 14px' }} onClick={() => cambiaPlan((p: PlanCalor) => { p.fases.l.push({ n: 'Fase ' + (p.fases.l.length + 1), v: p.fases.tipo === 'tiempo' ? 1 : 2, o: '' }) })}>+ Añadir fase</button></div>
    {F.l.length > 0 && <>
      <div className="mc-lbl" style={{ margin: '6px 0 0' }}>Cómo caen en sus citas</div>
      <MiniCalFases citas={citas} fase={(i: number) => faseDe(plan, dias, i)} nombres={F.l.map((f: any) => f.n)} onProgramar={onProgramar} />
      <div className="mc-nota">{tot < cab ? `Quedan ${cab - tot} ${uni.split(' ')[0]} sin fase.` : tot > cab ? 'Las fases suman más que el ciclo: las últimas no caben en estas citas.' : 'Las fases cubren el ciclo entero.'}</div>
    </>}
    {!F.l.length && <div className="mc-nota">Sin fases, todo el ciclo se prepara de una vez. Añade fases para prepararlo por partes.</div>}
  </div>
}

// ---------------- iconos ----------------
const svg = (d: React.ReactNode) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>{d}</svg>
const IcoCal = () => svg(<><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>)
const IcoCapas = () => svg(<><path d="M12 3 3 8l9 5 9-5-9-5z" /><path d="m3 13 9 5 9-5" /></>)
const IcoReloj = () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>)
const IcoRank = () => svg(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />)
const IcoComp = () => svg(<path d="M7 4 3 8l4 4M3 8h13a5 5 0 0 1 0 10h-3M17 20l4-4-4-4" />)

// ---------------- estilos (prefijo mc- / cb- para no chocar con el resto de la app) ----------------

