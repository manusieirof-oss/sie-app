'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Ic } from '@/lib/icons'
import PlanesTab from './components/PlanesTab'
import GastosTab from './components/GastosTab'
import IngresosTab from './components/IngresosTab'
import ResumenTab from './components/ResumenTab'
import ImpuestosTab from './components/ImpuestosTab'
import RentabilidadTab from './components/RentabilidadTab'
import PrevisionTab from './components/PrevisionTab'
import SimuladorTab from './components/SimuladorTab'
import BeneficioTab from './components/BeneficioTab'
import CandadoFinanzas, { ModalCodigoFinanzas } from './components/CandadoFinanzas'
import InvitarFinanzas from './components/InvitarFinanzas'
import { cargarBonosTipos, BonoTipo, esVentaPuntual, ingresoDelMes, cuotasRecurrentes, unaCuotaPorPacienteYMes, cobrosDesde } from '@/lib/bonos'
import { mesISO } from '@/lib/fechas'
import { facturasDelAnio, type Factura } from '@/lib/facturado'
import type { PagoBono } from '@/lib/cuentaMes'
import { traerTodo } from '@/lib/paginar'

/**
 * `traerTodo` con la forma de una respuesta de Supabase, para que quepa en el
 * Promise.all de abajo junto a las demas y sus errores se cuenten igual.
 */
const todo = async (construir: (d: number, h: number) => PromiseLike<any>) => {
  const r = await traerTodo(construir)
  return { data: r.filas, error: r.error ? { message: r.error } : null }
}

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']


export default function FinanzasPage() {
  const [tab, setTab] = useState<'resumen'|'planes'|'gastos'|'ingresos'|'impuestos'|'beneficio'|'rentabilidad'|'prevision'|'simulador'>('resumen')
  // Desde Ajustes › Servicios («cambiar precio») se llega con ?tab=planes.
  useEffect(() => { try { const t = new URLSearchParams(window.location.search).get('tab'); if (t === 'planes') setTab('planes') } catch {} }, [])
  // Mes que se está mirando, 'YYYY-MM'. Arranca en el actual.
  const [mesRef, setMesRef] = useState(mesISO)
  const [planes, setPlanes] = useState<any[]>([])
  const [gastos, setGastos] = useState<any[]>([])
  const [bonos, setBonos] = useState<any[]>([])
  const [bonosHist, setBonosHist] = useState<any[]>([])
  const [bonosTipos, setBonosTipos] = useState<BonoTipo[]>([])
  // LO FACTURADO DE VERDAD. Ver lib/facturado: los bonos dicen lo que deberías
  // cobrar, las facturas lo que has cobrado. Para el "cobrado" del mes y para el
  // IVA del 303 manda esto.
  const [facturas, setFacturas] = useState<Factura[]>([])
  /** Ingresos que no vienen de una cuota: charlas, alquiler de sala, histórico. */
  const [ingresos, setIngresos] = useState<any[]>([])
  /**
   * Lo cobrado de cada bono, sea de la fecha que sea, y lo facturado sin bono.
   * Con esto el resumen cuenta cada cuota en SU mes aunque se cobrara antes.
   * Ver lib/cuentaMes.
   */
  const [pagos, setPagos] = useState<Record<string, PagoBono>>({})
  const [sueltas, setSueltas] = useState<{ fecha: string, total: number }[]>([])
  /** Desde que mes se cobra con la app. Lo de antes sin cobro aqui se cobro fuera. */
  const [desde, setDesde] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [fallos, setFallos] = useState<string[]>([])
  const [autorizado, setAutorizado] = useState<boolean|null>(null)
  // El código de 4 cifras: se pide cada vez que se entra en Finanzas (al salir se olvida).
  const [abierto, setAbierto] = useState(false)
  const [soyAdmin, setSoyAdmin] = useState(false)
  const [verCodigo, setVerCodigo] = useState(false)
  const [verInvitar, setVerInvitar] = useState(false)
  /** Invitado de 24 h: hasta cuándo. Entra sin código y solo mira. */
  const [invitadoHasta, setInvitadoHasta] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => { verificarAcceso() }, [])

  // Al cambiar de AÑO hay que releer las facturas: se cargan del año entero, así
  // que saltar de diciembre a enero dejaría la pestaña con las del año anterior.
  const anioRef = mesRef.slice(0, 4)
  useEffect(() => {
    if (!autorizado) return
    facturasDelAnio(Number(anioRef)).then(r => {
      if (!r.ok) { setFallos(f => [...f.filter(x => !x.startsWith('facturas')), `facturas: ${r.error}`]); return }
      setFacturas(r.filas)
    })
  }, [anioRef, autorizado])

  async function verificarAcceso() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.id) { router.push('/login'); return }
    const { data: perfil } = await supabase.from('perfiles').select('*').eq('user_id', user.id).maybeSingle()
    const tieneAcceso = perfil?.rol === 'admin' || perfil?.permisos?.finanzas === true
    setAutorizado(tieneAcceso)
    setSoyAdmin(perfil?.rol === 'admin' && !perfil?.invitado_hasta)
    if (perfil?.invitado_hasta) { setInvitadoHasta(perfil.invitado_hasta); setAbierto(true) }
    if (tieneAcceso) cargar()
  }

  async function cargar() {
    setLoading(true)
    setFallos([])
    const [rp, rg, ri, rb, rbh, rpg, rsu] = await Promise.all([
      supabase.from('planes').select('*').eq('activo', true).order('precio_base'),
      supabase.from('gastos').select('*').order('fecha', { ascending: false }),
      supabase.from('ingresos').select('*').order('fecha', { ascending: false }),
      supabase.from('bonos').select('*').eq('activo', true),
      // El histórico necesita el descuento: sin él, la evolución mensual cobra
      // de más y el mes en curso sale con dos cifras distintas según la gráfica.
      // Y necesita `paciente_id` para poder quitar los duplicados de abajo.
      // `sesiones_totales` es lo que distingue una venta puntual de una cuota.
      // Sin traerlo, todo parecería cuota y los bonos de sesiones se sumarían
      // como si se cobraran cada mes.
      // `id` para cruzarlo con su cobro.
      //
      // POR PAGINAS: son todos los bonos de la historia y pasan de las 1000 filas en
      // las que Supabase corta sin avisar. Cortado por `created_at`, lo que se perdia
      // eran justo los meses mas recientes. Lo mismo con los cobros de abajo: un cobro
      // que no llega es una cuota pagada que sale como pendiente.
      todo((d, h) => supabase.from('bonos').select('id,paciente_id,tipo,estado_pago,mes,anio,created_at,activo,descuento_tipo,descuento_valor,sesiones_totales').order('created_at').order('id').range(d, h)),
      todo((d, h) => supabase.from('v_bonos_pago').select('bono_id,neto_cobrado,fecha_cobro').gt('neto_cobrado', 0).order('bono_id').range(d, h)),
      // Solo lo que tiene factura, igual que "cobrado": un cobro sin factura no ha entrado.
      todo((d, h) => supabase.from('cobro_lineas').select('id, total, cobros!inner(anulado, facturas!inner(fecha_expedicion))')
        .is('bono_id', null).eq('cobros.anulado', false).order('id').range(d, h)),
    ])
    // Una consulta que falla no puede pintarse como "0 €". Se dice.
    const errores = ([['planes', rp], ['gastos', rg], ['ingresos', ri], ['bonos', rb], ['histórico de bonos', rbh],
      ['cobros por bono', rpg], ['cobros sin bono', rsu]] as const)
      .filter(([, r]) => r.error)
      .map(([nombre, r]) => `${nombre}: ${r.error!.message}`)
    setFallos(errores)
    setPlanes(rp.data || [])
    setGastos(rg.data || [])
    setIngresos(ri.data || [])
    setBonos(rb.data || [])
    const mapaPagos: Record<string, PagoBono> = {}
    ;(rpg.data || []).forEach((r: any) => { mapaPagos[r.bono_id] = { neto: Number(r.neto_cobrado), fecha: r.fecha_cobro } })
    setPagos(mapaPagos)
    setDesde(await cobrosDesde())
    setSueltas((rsu.data || []).map((r: any) => {
      const fac = Array.isArray(r.cobros?.facturas) ? r.cobros.facturas[0] : r.cobros?.facturas
      return { fecha: fac?.fecha_expedicion || '', total: Number(r.total || 0) }
    }).filter((x: any) => x.fecha))
    setBonosHist(unaCuotaPorPacienteYMes(rbh.data || [], new Set(Object.keys(mapaPagos))))
    setBonosTipos(await cargarBonosTipos(false, true))

    // Del año entero: Impuestos las reparte por trimestres y el Resumen por
    // meses, y así no hacen falta cinco consultas.
    const rf = await facturasDelAnio(Number(mesRef.slice(0, 4)))
    if (!rf.ok) errores.push(`facturas: ${rf.error}`)
    setFacturas(rf.filas)
    setFallos(errores)

    setLoading(false)
  }

  // El mes que se está mirando. Todo lo de abajo cuelga de aquí.
  //
  //   bonosMes → lo facturable de ESE mes, cuotas y ventas por igual. Va a
  //              Resumen, Planes y Rentabilidad.
  //   cuotas   → solo lo recurrente y vigente. Es lo único que sirve para
  //              PREVER: una venta puntual no se repite el mes que viene y
  //              meterla en la base de la previsión la infla a partir de la nada.
  //
  // `bonosMes` sale de `bonosHist` y no de `bonos`, porque `bonos` solo trae los
  // activos: un mes ya cerrado tiene sus cuotas desactivadas por la renovación y
  // se vería vacío.
  const [aSel, mSel] = mesRef.split('-').map(Number)
  const bonosMes = ingresoDelMes(bonosHist, mSel, aSel)
  const cuotas = cuotasRecurrentes(bonos)

  /**
   * Meses que se pueden mirar: desde el primero con datos hasta tres por
   * delante del actual.
   *
   * Los tres de delante no son relleno: son justamente para lo que hace falta
   * esto, que es ver lo que se va a facturar en septiembre mientras todavía
   * estamos en agosto.
   */
  const mesesDisponibles = (() => {
    const claves = new Set<string>()
    bonosHist.forEach((b: any) => { if (b.mes && b.anio) claves.add(`${b.anio}-${String(b.mes).padStart(2,'0')}`) })
    gastos.forEach((g: any) => { if (g.fecha) claves.add(g.fecha.slice(0,7)) })
    const hoy = new Date()
    for (let i = 0; i <= 3; i++) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() + i, 1)
      claves.add(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`)
    }
    claves.add(mesRef)
    return Array.from(claves).sort().reverse()
  })()

  const nombreMes = (clave: string) => {
    const [a, m] = clave.split('-').map(Number)
    return `${MESES[m-1]} ${a}`
  }

  if (autorizado === null) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'50vh'}}>
      <span style={{color:'var(--grl)',fontSize:12}}>Verificando acceso...</span>
    </div>
  )

  if (!autorizado) return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',height:'50vh',gap:10}}>
      <div style={{color:'var(--grl)'}}><Ic name="candado" size={40} strokeWidth={1.5}/></div>
      <div style={{fontSize:14,fontWeight:500,color:'var(--n)'}}>Acceso restringido</div>
      <div style={{fontSize:11,color:'var(--grl)'}}>No tienes permiso para ver el módulo de finanzas</div>
    </div>
  )

  if (!abierto) return <CandadoFinanzas onAbierto={() => setAbierto(true)}/>

  return (
    <div>
      {invitadoHasta && (
        <div style={{background:'#EEF4FB',border:'1px solid #C9DAF0',borderRadius:8,padding:'8px 14px',marginBottom:12,fontSize:11.5,color:'#2F4E78'}}>
          <b>Modo invitado:</b> solo para mirar, no se puede cambiar nada. Este acceso caduca el {new Date(invitadoHasta).toLocaleString('es-ES',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}.
        </div>
      )}
      <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:12,flexWrap:'wrap'}}>
        <div style={{display:'flex',gap:2,background:'var(--bl)',border:'1px solid var(--bd)',borderRadius:'var(--r)',padding:3,width:'fit-content'}}>
          {([['resumen','progreso','Resumen'],['planes','euro','Planes'],['gastos','recibo','Gastos'],['ingresos','dinero','Ingresos'],['impuestos','clinica','Impuestos'],['beneficio','caja','Beneficio'],['rentabilidad','sube','Rentabilidad'],['prevision','progreso','Previsión'],['simulador','idea','Simulador']] as const).map(([k,ic,l])=>(
            <button key={k} onClick={()=>setTab(k)}
              style={{fontSize:11,padding:'7px 14px',borderRadius:6,border:'none',cursor:'pointer',fontFamily:'system-ui',background:tab===k?'var(--w)':'transparent',color:tab===k?'var(--n)':'var(--grl)',fontWeight:tab===k?500:400,boxShadow:tab===k?'0 1px 3px rgba(0,0,0,.08)':'none',display:'flex',alignItems:'center',gap:5}}>
              <Ic name={ic} size={13}/> {l}
            </button>
          ))}
        </div>
        {/* El mes que se mira. Solo en las tres pestañas que hablan de un mes
            concreto: Impuestos va por trimestres, Gastos y Previsión llevan lo
            suyo. Un selector que no hace nada es peor que no tenerlo. */}
        {(tab === 'resumen' || tab === 'planes' || tab === 'rentabilidad') && (
          <select className="input" style={{width:'auto',padding:'6px 10px'}}
            value={mesRef} onChange={e=>setMesRef(e.target.value)}>
            {mesesDisponibles.map(m=><option key={m} value={m}>{nombreMes(m)}</option>)}
          </select>
        )}

        {/* Acceso al banco de pruebas. Va aquí y no en la navegación general
            porque solo tiene sentido para quien ya está mirando Finanzas. */}
        <Link href="/finanzas/prueba" style={{fontSize:10,color:'var(--grl)',textDecoration:'none',display:'inline-flex',alignItems:'center',gap:4}}>
          {/* "Ver con datos de 2026" se leía como un filtro de año, justo al
              lado del selector de mes. Lleva a datos inventados. */}
          <Ic name="progreso" size={11}/> Banco de pruebas
        </Link>
        {soyAdmin && (
          <button type="button" onClick={() => setVerCodigo(true)} title="Poner o cambiar el código de 4 cifras de Finanzas"
            style={{fontSize:10,color:'var(--grl)',background:'none',border:'none',cursor:'pointer',display:'inline-flex',alignItems:'center',gap:4,fontFamily:'inherit',padding:0}}>
            <Ic name="candado" size={11}/> Código
          </button>
        )}
        {verCodigo && <ModalCodigoFinanzas onCerrar={() => setVerCodigo(false)}/>}
        {soyAdmin && (
          <button type="button" onClick={() => setVerInvitar(true)} title="Dejar que alguien vea Finanzas 24 h, solo para mirar"
            style={{fontSize:10,color:'var(--grl)',background:'none',border:'none',cursor:'pointer',display:'inline-flex',alignItems:'center',gap:4,fontFamily:'inherit',padding:0}}>
            <Ic name="ojo" size={11}/> Invitar 24 h
          </button>
        )}
        {verInvitar && <InvitarFinanzas onCerrar={() => setVerInvitar(false)}/>}
      </div>

      {fallos.length > 0 && (
        <div style={{background:'var(--redl)',border:'1px solid var(--red)',borderRadius:8,padding:'10px 14px',marginBottom:12,fontSize:10,color:'var(--red)',lineHeight:1.6}}>
          <Ic name="alerta" size={12} style={{verticalAlign:'-2px',marginRight:4}}/>
          <strong>No se han podido leer todos los datos.</strong> Lo que ves debajo está incompleto:
          <ul style={{margin:'4px 0 0 16px',padding:0}}>{fallos.map(f=><li key={f}>{f}</li>)}</ul>
        </div>
      )}

      {/* EL AVISO DE CARGANDO NO PUEDE SUSTITUIR AL CONTENIDO.
          Cuando lo sustituía, cada vez que se guardaba un gasto la pestaña
          entera se desmontaba y volvía a montarse desde cero: se perdían el
          buscador, el mes elegido y el orden. Estabas filtrando por abril,
          corregías una línea y aparecías otra vez en «todos los meses».

          Ahora el aviso se pinta ENCIMA, sin tocar lo de abajo. Solo la
          primera carga —cuando todavía no hay nada que enseñar— muestra el
          texto a secas. */}
      {loading && gastos.length > 0 && (
        <div style={{fontSize:10,color:'var(--grl)',padding:'6px 0'}}>Actualizando…</div>
      )}
      {loading && gastos.length === 0 ? (
        <div style={{fontSize:11,color:'var(--grl)',padding:20}}>Cargando finanzas...</div>
      ) : (
        <>
          {tab==='resumen' && <ResumenTab planes={planes} gastos={gastos} bonos={bonosMes} ingresos={ingresos} bonosHist={bonosHist} mesRef={mesRef} facturas={facturas} pagos={pagos} sueltas={sueltas} cobrosDesde={desde}/>}
          {tab==='planes' && <PlanesTab planes={planes} bonos={bonosMes} bonosTipos={bonosTipos} recargar={cargar}/>}
          {tab==='gastos' && <GastosTab gastos={gastos} ingresos={ingresos} facturas={facturas} recargar={cargar} mesRef={mesRef}/>}
          {tab==='ingresos' && <IngresosTab ingresos={ingresos} recargar={cargar} mesRef={mesRef}/>}
          {tab==='impuestos' && <ImpuestosTab planes={planes} gastos={gastos} ingresos={ingresos} facturas={facturas}/>}
          {/* Beneficio usa el año del mes elegido: las facturas se cargan por año. */}
          {tab==='beneficio' && <BeneficioTab gastos={gastos} ingresos={ingresos} facturas={facturas} mesRef={mesRef}/>}
          {tab==='rentabilidad' && <RentabilidadTab planes={planes} gastos={gastos} bonos={bonosMes} ingresos={ingresos} facturas={facturas} bonosHist={bonosHist} mesRef={mesRef}/>}
          {tab==='prevision' && <PrevisionTab planes={planes} bonos={cuotas} ingresos={ingresos} mesRef={mesRef}/>}
          {tab==='simulador' && <SimuladorTab planes={planes} gastos={gastos} bonos={bonosMes} bonosHist={bonosHist} ingresos={ingresos} mesRef={mesRef}/>}
        </>
      )}
    </div>
  )
}
