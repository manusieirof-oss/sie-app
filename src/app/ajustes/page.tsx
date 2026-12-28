'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { TIPOS_CLASE_FALLBACK, parseTiposClase, VIAS_CAPTACION_FALLBACK, parseListaSimple } from '@/lib/tipos'
import ClinicaTab from './components/ClinicaTab'
import ValoracionTab from './components/ValoracionTab'
import ServiciosTab from './components/ServiciosTab'
import TarifasTab from './components/TarifasTab'
import RecuperacionesTab from './components/RecuperacionesTab'
import FestivosTab from './components/FestivosTab'
import AppClientesTab from './components/AppClientesTab'
import RondasTab from './components/RondasTab'
import UsuariosTab from './components/UsuariosTab'
import CuentaTab from './components/CuentaTab'
import HorariosTab from './components/HorariosTab'
import EntrenadorTab from './components/EntrenadorTab'
import { Ic } from '@/lib/icons'

export default function AjustesPage() {
  const [tab, setTab] = useState<'clinica'|'valoracion'|'bonos'|'tarifas'|'recuperaciones'|'rondas'|'festivos'|'appcli'|'mantenimiento'|'usuarios'|'horarios'|'cuenta'|'sala'|'entrenador'>('clinica')
  const [perfilActual, setPerfilActual] = useState<any>(null)
  const [ajustes, setAjustes] = useState<Record<string,string>>({})
  const [guardando, setGuardando] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const [comoNosConocio, setComoNosConocio] = useState<string[]>(VIAS_CAPTACION_FALLBACK)
  const [tiposClase, setTiposClase] = useState<any[]>(TIPOS_CLASE_FALLBACK)
  const [tiposJornada, setTiposJornada] = useState<string[]>([])
  const [tiposPlantilla, setTiposPlantilla] = useState<string[]>([])
  const [deportesLista, setDeportesLista] = useState<string[]>([])
  const [nuevoComoNos, setNuevoComoNos] = useState('')
  const [nuevoJornada, setNuevoJornada] = useState('')
  const [nuevoPlantilla, setNuevoPlantilla] = useState('')
  const [nuevoDeporte, setNuevoDeporte] = useState('')

  useEffect(() => {
    cargar(); cargarPerfilActual()
    // ?tab=cuenta: el menú de la inicial lleva directo a «Mi cuenta».
    const t = new URLSearchParams(window.location.search).get('tab')
    if (t) setTab(t as any)
  }, [])

  // El entrenador solo entra aquí a cambiar su contraseña: los ajustes de la clínica
  // son cosa de dirección (la barra ya no le enseña Ajustes).
  const esDireccion = perfilActual?.rol === 'admin'
  const vista = perfilActual && !esDireccion ? 'cuenta' : tab

  async function cargarPerfilActual() {
    const { data: { user } } = await supabase.auth.getUser()
    if (user?.id) {
      const { data } = await supabase.from('perfiles').select('*').eq('user_id', user.id).maybeSingle()
      setPerfilActual(data)
    }
  }

  async function cargar() {
    const { data } = await supabase.from('ajustes').select('clave,valor')
    if (data) {
      const map: Record<string,string> = {}
      data.forEach(a => { map[a.clave] = a.valor || '' })
      setAjustes(map)
      setComoNosConocio(parseListaSimple(map.como_nos_conocio, VIAS_CAPTACION_FALLBACK))
      setTiposClase(parseTiposClase(map.tipos_clase))
      if (map.tipos_jornada) setTiposJornada(JSON.parse(map.tipos_jornada))
      else setTiposJornada(['Sentado','Sedentario','De pie','Mixto','Esfuerzo físico','Conductor','Pantallas','Trabajo manual'])
      if (map.tipos_plantilla) setTiposPlantilla(JSON.parse(map.tipos_plantilla))
      else setTiposPlantilla(['Rígida','Semirrígida','Blanda','Descarga metatarsal','Propioceptiva','Personalizada'])
      if (map.deportes_lista) setDeportesLista(JSON.parse(map.deportes_lista))
      else setDeportesLista(['Fútbol','Pádel','Tenis','Natación','Ciclismo','Running','CrossFit','Yoga','Pilates','Gimnasio','Golf','Baloncesto','Senderismo','Otro'])
    }
    setFoto(true)
  }

  function set(clave: string, valor: string) {
    setAjustes(p => ({ ...p, [clave]: valor }))
  }

  /* LO QUE HAY SIN GUARDAR (Manu, 28 dic). Antes «Guardar» reescribía TODOS los ajustes,
     también los que no habías tocado: si otra persona cambiaba algo a la vez (u otra
     pantalla, como los métodos), lo pisaba con lo viejo. Ahora se guarda solo lo que ha
     cambiado desde que se abrió, y si sales sin guardar te avisa. */
  const [original, setOriginal] = useState<Record<string, string>>({})
  const datosActuales = (): Record<string, string> => ({
    ...ajustes,
    como_nos_conocio: JSON.stringify(comoNosConocio),
    tipos_clase: JSON.stringify(tiposClase),
    tipos_jornada: JSON.stringify(tiposJornada),
    tipos_plantilla: JSON.stringify(tiposPlantilla),
    deportes_lista: JSON.stringify(deportesLista),
  })
  const cambiados = (): [string, string][] => {
    if (!Object.keys(original).length) return []
    return Object.entries(datosActuales()).map(([k, v]) => [k, String(v ?? '')] as [string, string]).filter(([k, v]) => (original[k] ?? '') !== v)
  }
  const nSinGuardar = cambiados().length
  // Al cargar: lo leído (con las listas ya puestas) es lo guardado.
  const [foto, setFoto] = useState(false)
  useEffect(() => { if (foto) { setOriginal(datosActuales()); setFoto(false) } }, [foto])
  useEffect(() => {
    if (!nSinGuardar) return
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [nSinGuardar])

  async function guardar() {
    setGuardando(true)
    const datos = Object.fromEntries(cambiados())
    // Decia «Guardado» aunque algun ajuste no entrara (sin conexion, o sin permiso de
    // direccion): al recargar volvia el valor de antes y parecia que se habia borrado.
    const fallos: string[] = []
    for (const [clave, valor] of Object.entries(datos)) {
      const { error } = await supabase.from('ajustes').upsert({ clave, valor: String(valor) }, { onConflict: 'clave' })
      if (error) fallos.push(`${clave}: ${error.message}`)
    }
    setGuardando(false)
    // Lo que sí ha entrado pasa a ser lo guardado.
    setOriginal(o => ({ ...o, ...Object.fromEntries(Object.entries(datos).filter(([k]) => !fallos.some(f => f.startsWith(k + ':')))) }))
    if (fallos.length) { alert(`ATENCIÓN: ${fallos.length} ${fallos.length === 1 ? 'ajuste NO se ha guardado' : 'ajustes NO se han guardado'}.\n\n${fallos.slice(0, 6).join('\n')}`); return }
    setGuardado(true)
    setTimeout(() => setGuardado(false), 2000)
  }

  return (
    <div>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:12}}>
        <div style={{display:'flex',gap:2,background:'var(--bl)',border:'1px solid var(--bd)',borderRadius:'var(--r)',padding:3}}>
          {(!perfilActual ? [] : !esDireccion ? [['cuenta','candado','Mi cuenta']] as const : [['clinica','clinica','Clínica'],['valoracion','entreno','Clases'],['bonos','etiqueta','Servicios'],['entrenador','regla','Entrenador'],['horarios','calendario','Horarios'],['cuenta','candado','Mi cuenta'],['usuarios','pacientes','Equipo']] as const).map(([k,ic,l])=>(
            <button key={k} onClick={()=>setTab(k as any)}
              style={{fontSize:11,padding:'7px 10px',borderRadius:6,border:'none',cursor:'pointer',fontFamily:'system-ui',background:padre(vista)===k?'var(--w)':'transparent',color:padre(vista)===k?'var(--n)':'var(--grl)',fontWeight:padre(vista)===k?500:400,boxShadow:padre(vista)===k?'0 1px 3px rgba(0,0,0,.08)':'none',display:'flex',alignItems:'center',gap:5}}>
              <Ic name={ic} size={13}/> {l}
            </button>
          ))}
        </div>
        {esDireccion && <button className="btn btn-p" onClick={guardar} disabled={guardando || (!nSinGuardar && !guardado)} title={nSinGuardar ? 'Hay cambios sin guardar' : 'No hay nada que guardar'}>
          {guardando?'Guardando…':guardado?'✓ Guardado':<><Ic name="guardar" size={13}/> {nSinGuardar ? `Guardar ${nSinGuardar} cambio${nSinGuardar === 1 ? '' : 's'}` : 'Guardar cambios'}</>}
        </button>}
      </div>

      {/* AGRUPADO (Manu, 24 dic): Recuperaciones y Rondas van dentro de Clínica; Descuentos dentro de Servicios. */}
      {padre(vista)==='clinica'&&<Subs vista={vista} setTab={setTab} ops={[['clinica','clinica','Datos'],['festivos','calendario','Festivos y vacaciones'],['recuperaciones','recuperar','Recuperaciones'],['appcli','telefono','App de clientes'],['rondas','checkbox','Rondas']]}/>}
      {(vista==='bonos'||vista==='tarifas')&&<Subs vista={vista} setTab={setTab} ops={[['bonos','etiqueta','Servicios'],['tarifas','euro','Descuentos']]}/>}
      {vista==='clinica'&&<ClinicaTab ajustes={ajustes} set={set}/>}
      {vista==='valoracion'&&<ValoracionTab ajustes={ajustes} set={set} comoNosConocio={comoNosConocio} setComoNosConocio={setComoNosConocio} tiposClase={tiposClase} setTiposClase={setTiposClase} tiposJornada={tiposJornada} setTiposJornada={setTiposJornada} tiposPlantilla={tiposPlantilla} setTiposPlantilla={setTiposPlantilla} deportesLista={deportesLista} setDeportesLista={setDeportesLista} nuevoComoNos={nuevoComoNos} setNuevoComoNos={setNuevoComoNos} nuevoJornada={nuevoJornada} setNuevoJornada={setNuevoJornada} nuevoPlantilla={nuevoPlantilla} setNuevoPlantilla={setNuevoPlantilla} nuevoDeporte={nuevoDeporte} setNuevoDeporte={setNuevoDeporte}/>}
      {vista==='bonos'&&<ServiciosTab/>}
      {vista==='tarifas'&&<TarifasTab ajustes={ajustes} set={set}/>}
      {vista==='recuperaciones'&&<RecuperacionesTab ajustes={ajustes} set={set}/>}
      {vista==='festivos'&&<FestivosTab ajustes={ajustes} set={set}/>}
      {vista==='appcli'&&<AppClientesTab ajustes={ajustes} set={set}/>}
      {vista==='usuarios'&&<UsuariosTab perfilActual={perfilActual}/>}
      {vista==='rondas'&&<RondasTab/>}
      {vista==='entrenador'&&<EntrenadorTab ajustes={ajustes} set={set}/>}
      {vista==='horarios'&&<HorariosTab/>}
      {vista==='cuenta'&&<CuentaTab perfilActual={perfilActual}/>}
    </div>
  )
}

/** La pestaña de arriba que se enciende: las agrupadas cuelgan de Clínica o de Servicios. */
const padre = (v: string) => ['recuperaciones','rondas','festivos','appcli'].includes(v) ? 'clinica' : v === 'tarifas' ? 'bonos' : v
function Subs({ vista, setTab, ops }: { vista: string, setTab: (t: any) => void, ops: [string, string, string][] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
      {ops.map(([k, ic, t]) => (
        <button key={k} type="button" className={`chip-sel ${vista === k ? 'on' : ''}`} onClick={() => setTab(k)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Ic name={ic} size={12}/> {t}</button>
      ))}
    </div>
  )
}
