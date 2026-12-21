'use client'
import { enMeses } from '@/lib/revaloracion'
import { zonaDeVertebras } from '@/components/VertebrasElegir'
import { altaEnVald } from '@/lib/vald'
import { agendarHuecos, primerasFechas, semanasDeMeses } from '@/components/AgendaHuecos'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { guardarConsentimientos, TipoConsentimiento } from '@/lib/consentimientos'
import { registrarResultadoTest, testsPositivosDe, ladoOpuesto } from '@/lib/tests'
import { anadirALista, leerLista } from '@/lib/listasPaciente'
import { cargarBonosTipos, type BonoTipo } from '@/lib/bonos'
import { esAsignable, SOLO_VALORACION, esDeSesiones, caducidadDesde, engancharCitas } from '@/lib/bonoSesiones'
import { TIPOS_CLASE_FALLBACK, parseTiposClase, VIAS_CAPTACION_FALLBACK, parseListaSimple } from '@/lib/tipos'
import { useRouter } from 'next/navigation'
import { Ic } from '@/lib/icons'
import { subirFotoPaciente } from '@/lib/fotos'
import { comprimirImagen, MAX_FOTO_PACIENTE } from '@/lib/imagen'
import PasoPaciente from './components/PasoPaciente'
import PasoPacienteRevaloracion from './components/PasoPacienteRevaloracion'
import PasoAnamnesis from './components/PasoAnamnesis'
import PasoHistorial from './components/PasoHistorial'
import PasoCompletar from './components/PasoCompletar'
import PasoTests from './components/PasoTests'
import RegistrarVald, { altaValdDesdeForm, faltanParaVald } from './components/RegistrarVald'
import PasoPlan from './components/PasoPlan'
import PasoResumen from './components/PasoResumen'
import PasoGusta from './components/PasoGusta'
import { guardarPrefPaciente } from '@/lib/estiloEntreno'
import NotaAnamnesis from './components/NotaAnamnesis'
import { hoyISO, aISO } from '@/lib/fechas'

/**
 * Valoración y revaloración.
 *
 * Son el mismo acto —anamnesis, tests, y lo que salga de ahí mueve objetivos—
 * hecho en dos momentos distintos, así que comparten pasos y comparten el
 * `finalizar` que los guarda. Lo único que cambia es de dónde se parte:
 *
 *  - INICIAL: el paciente puede no existir todavía. Hay que crearlo, firmar los
 *    consentimientos, elegir bono y plan. Se pregunta todo porque no se sabe nada.
 *  - REVALORACIÓN: el paciente ya está, con su historial y sus tests abiertos. Ni
 *    se vuelve a firmar ni se abre otro bono; se pregunta qué ha cambiado.
 *
 * Partirlo en dos páginas habría duplicado el guardado, que es la parte que de
 * verdad importa: la que registra los tests y mueve los objetivos.
 */

/** Deportes de siempre; se suman a los de la biblioteca (antes la biblioteca los sustituia y quedaban pocos). */
const DEPORTES_BASE = ['Andar','Artes marciales','Atletismo','Bádminton','Baile','Baloncesto','Balonmano','Boxeo','Calistenia','Ciclismo','Ciclismo indoor','Crossfit','Equitación','Escalada','Esquí','Fútbol','Fútbol sala','Gimnasio','Golf','Hockey','Hyrox','Montaña','Natación','Paddle surf','Pádel','Patinaje','Pilates','Remo','Rugby','Running','Senderismo','Spinning','Surf','Taichí','Tenis','Tenis de mesa','Trail','Triatlón','Voleibol','Yoga']

type Modo = 'inicial' | 'revaloracion'

const STEPS_POR_MODO: Record<Modo, string[]> = {
  inicial: ['Paciente', 'Anamnesis', 'Historial', 'Tests', 'Plan', 'Resumen'],
  revaloracion: ['Paciente', 'Anamnesis', 'Completar', 'Tests', 'Cómo entrena', 'Resumen'],
}

const FORM_VACIO = {
  // Si se registra en VALD durante la valoración: el id que tendrá en SIE y su perfil de VALD.
  id_previo:'', vald_profile_id:'',
  paciente_id:'',desde_pendiente:false as boolean,nombre:'',apellidos:'',nombre_clinica:'',telefono:'',email:'',dni:'',fecha_nacimiento:'',sexo:'',altura_cm:'',peso_kg:'',como_nos_conocio:'',
  anamnesis:'',trabajo:'',tipo_jornada:'',objetivo1:'',objetivo2:'',objetivo3:'',deseo:'',borg:5,estres:5,
  hace_deporte:false as boolean,deportes:[] as string[],
  plantillas:false as boolean,tipo_plantilla:'' as string,pie_izq:'' as string,pie_der:'' as string,plantilla_izq:'' as string,plantilla_der:'' as string,
  medicacion:[] as any[],operaciones:[] as any[],alergias:[] as string[],intolerancias:[] as string[],
  patologias:[] as any[],molestias:[] as any[],dieta:'sin_restricciones',
  tipo_clase_def:'entrenamiento',bono:'',dias_asistencia:'',franja:'manana',notas_plan:'',programa_nombre:'',programa_progresion:'',
  horario_pref:{modo:'general',franja_general:'manana',franjas_dia:{} as Record<string,string>,alterno:'manana_tarde',hora_exacta:'',notas_horario:''},
}

export default function ValoracionPage() {
  const [modo, setModo] = useState<Modo>('inicial')
  const [step, setStep] = useState(1)
  const [pacientes, setPacientes] = useState<any[]>([])
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState(false)
  // La foto va aparte del formulario: un File no cabe en el borrador (localStorage).
  const [foto, setFoto] = useState<File|null>(null)
  const router = useRouter()
  const [testsLib, setTestsLib] = useState<any[]>([])
  const [etiquetasLib, setEtiquetasLib] = useState<any[]>([])
  const [testsValoracion, setTestsValoracion] = useState<any[]>([])
  const [testActivo, setTestActivo] = useState<number|null>(null)
  const [comoNosConocioOpts, setComoNosConocioOpts] = useState<string[]>(VIAS_CAPTACION_FALLBACK)
  const [tiposJornada, setTiposJornada] = useState<string[]>(['Sentado','Sedentario','De pie','Mixto','Esfuerzo físico','Conductor','Pantallas','Trabajo manual'])
  const [tiposPlantilla, setTiposPlantilla] = useState<string[]>(['Rígida','Semirrígida','Blanda','Descarga metatarsal','Propioceptiva','Personalizada'])
  const [deportesOpts, setDeportesOpts] = useState<string[]>(DEPORTES_BASE)
  const [tiposClaseOpts, setTiposClaseOpts] = useState<any[]>(TIPOS_CLASE_FALLBACK)
  /**
   * Los bonos salen de `bonos_tipos` como en el resto de la app (`lib/bonos.ts`).
   *
   * Aquí había una lista escrita a mano —reducido, esencial, progreso, avanzado…— más un
   * intento de leer una clave `ajustes.bonos_lista` que ya no escribe nadie: Ajustes →
   * Bonos guarda en la TABLA. Resultado: la valoración ofrecía bonos que no existían y no
   * ofrecía los que sí, como el individual o el de pareja.
   */
  const [bonosOpts, setBonosOpts] = useState<BonoTipo[]>([])
  const [medsBiblio, setMedsBiblio] = useState<any[]>([])
  const [patsBiblio, setPatsBiblio] = useState<any[]>([])
  const [molsBiblio, setMolsBiblio] = useState<any[]>([])
  const [opsBiblio, setOpsBiblio] = useState<any[]>([])
  const [alergiasBiblio, setAlergiasBiblio] = useState<any[]>([])
  const [intolBiblio, setIntolBiblio] = useState<any[]>([])
  const [firmaAceptada, setFirmaAceptada] = useState(false)
  const [imagenesAceptada, setImagenesAceptada] = useState(false)
  const [clinicaAceptada, setClinicaAceptada] = useState(false)
  const [firmaCanvas, setFirmaCanvas] = useState<string>('')
  // Lo que el paciente ya trae a la revaloración. Se lee al elegirlo y solo se
  // usa para enseñarlo: nada de esto se vuelve a guardar.
  /** Nombre y logo para el membrete del informe. Vienen de Ajustes → Clínica. */
  const [clinica, setClinica] = useState<{nombre?:string,logo?:string}>({})
  const [previo, setPrevio] = useState<any>(null)
  const [cargandoPrevio, setCargandoPrevio] = useState(false)
  const [form, setForm] = useState({...FORM_VACIO})

  const up = (k: string, v: any) => setForm(p=>({...p,[k]:v}))

  /* ── BORRADOR: LA VALORACION SE VA GUARDANDO SOLA ─────────────────────────────
     Antes nada se guardaba hasta "Finalizar": si la pantalla se cerraba, se recargaba
     o se cambiaba de pagina, se perdia todo. Asi se perdio la de Monica Cochon.
     Ahora cada cambio se copia en este dispositivo y, al volver, se ofrece seguir.
     Es por dispositivo (la tablet donde se esta haciendo), no se comparte. */
  const CLAVE_BORRADOR = 'sie-valoracion-borrador'
  const [borradorPend, setBorradorPend] = useState<any>(null)
  const hayContenido = !!(form.paciente_id || form.nombre || form.apellidos || form.anamnesis || testsValoracion.length > 0)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CLAVE_BORRADOR)
      if (!raw) return
      const b = JSON.parse(raw)
      // Mas de 14 dias: ya no es una valoracion a medias, es un resto.
      if (!b?.t || Date.now() - b.t > 14 * 864e5) { localStorage.removeItem(CLAVE_BORRADOR); return }
      setBorradorPend(b)
    } catch {}
  }, [])
  useEffect(() => {
    // Mientras se decide si recuperar el anterior, no se pisa.
    if (borradorPend || exito || !hayContenido) return
    const t = setTimeout(() => {
      try {
        localStorage.setItem(CLAVE_BORRADOR, JSON.stringify({
          t: Date.now(), modo, step, form, testsValoracion,
          firmaAceptada, imagenesAceptada, clinicaAceptada, firmaCanvas,
        }))
      } catch {}
    }, 500)
    return () => clearTimeout(t)
  }, [modo, step, form, testsValoracion, firmaAceptada, imagenesAceptada, clinicaAceptada, firmaCanvas, borradorPend, exito, hayContenido])
  /* LA FOTO TAMBIEN EN EL BORRADOR. Iba solo en memoria: si la tablet recargaba la página
     (pasa en el iPad al abrir la cámara o al dejarla un rato) el formulario se recuperaba
     del borrador pero la foto no, y se guardaba la valoración sin foto sin avisar (María
     Bóveda, 13/11). Se guarda ya reducida (600 px, unos 50-100 KB) aparte del borrador. */
  const CLAVE_FOTO = 'sie-valoracion-foto'
  function ponerFoto(f: File | null) {
    setFoto(f)
    if (!f) { try { localStorage.removeItem(CLAVE_FOTO) } catch {} ; return }
    comprimirImagen(f, MAX_FOTO_PACIENTE).then(c => {
      const lector = new FileReader()
      lector.onload = () => { try { localStorage.setItem(CLAVE_FOTO, String(lector.result)) } catch {} }
      lector.readAsDataURL(c)
    }).catch(() => {})
  }
  async function recuperarFoto() {
    try {
      const d = localStorage.getItem(CLAVE_FOTO)
      if (!d) return
      const blob = await (await fetch(d)).blob()
      setFoto(new File([blob], 'foto.jpg', { type: blob.type || 'image/jpeg' }))
    } catch {}
  }
  function recuperarBorrador() {
    const b = borradorPend
    if (!b) return
    recuperarFoto()
    setModo(b.modo || 'inicial'); setStep(b.step || 1)
    setForm({ ...FORM_VACIO, ...(b.form || {}) }); setTestsValoracion(b.testsValoracion || [])
    setFirmaAceptada(!!b.firmaAceptada); setImagenesAceptada(!!b.imagenesAceptada)
    setClinicaAceptada(!!b.clinicaAceptada); setFirmaCanvas(b.firmaCanvas || '')
    setBorradorPend(null)
  }
  function descartarBorrador() {
    if (!confirm('Se borrará la valoración a medias. No se puede deshacer.')) return
    try { localStorage.removeItem(CLAVE_BORRADOR); localStorage.removeItem(CLAVE_FOTO) } catch {}
    setBorradorPend(null)
  }

  /* DESDE LA FICHA: «Anotar» lleva aquí con ?paciente=ID&paso=Completar|Tests|Anamnesis.
     Se abre la revaloración de esa persona, ya elegida, en ese paso: la valoración es el
     sitio donde se apunta todo, y la ficha el sitio donde se mira. */
  const desdeFicha = useRef(false)
  useEffect(() => {
    if (desdeFicha.current || !pacientes.length) return
    const q = new URLSearchParams(window.location.search), pid = q.get('paciente')
    if (!pid) return
    const p = pacientes.find((x: any) => x.id === pid); if (!p) return
    desdeFicha.current = true
    setModo('revaloracion')
    elegirParaRevaloracion(p).then(() => { const i = STEPS_POR_MODO.revaloracion.indexOf(q.get('paso') || ''); setStep(i >= 0 ? i + 1 : 2) })
  }, [pacientes]) // eslint-disable-line react-hooks/exhaustive-deps

  const STEPS = STEPS_POR_MODO[modo]
  const esRevaloracion = modo === 'revaloracion'
  /* ALTA EN VALD SOLA, con lo del principio: al pasar del paso Paciente con nombre,
     apellidos, fecha de nacimiento y género, se registra ya en VALD. Así cuando toque el
     DynaMo ya está y no hay que escribir nada en su app. Una vez por valoración; si falla,
     queda el botón del paso Tests. */
  const valdIntentado = useRef(false)
  /* LO QUE YA HA ENTRADO DE ESTA VALORACION. Guardar no es un solo paso: si algo falla a
     medias, o se dice que no en el aviso de la firma, la pantalla se queda abierta para
     volver a pulsar Guardar. Y al volver a pulsar se metia TODO otra vez: dos valoraciones,
     las molestias y patologias repetidas, y el bono chocando con el que ya estaba. Aqui se
     apunta cada cosa que entra (con el paciente delante de la clave) y al reintentar solo
     se manda lo que falta. */
  const yaGuardado = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (step < 2 || esRevaloracion || (form.paciente_id && !form.desde_pendiente) || form.vald_profile_id || valdIntentado.current) return
    if (faltanParaVald(form).length) return
    valdIntentado.current = true
    altaValdDesdeForm(form, up).catch(() => {})
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Se traen TODOS los campos que la valoración puede reescribir. Traer menos era lo que
    // vaciaba la ficha de un pendiente: lo que no se cargaba se guardaba en blanco.
    supabase.from('pacientes').select('id,nombre,apellidos,nombre_clinica,telefono,email,dni,fecha_nacimiento,sexo,altura_cm,peso_kg,tipo_clase,como_nos_conocio,usa_plantillas,plantilla_izq,plantilla_der,pendiente_valoracion').eq('estado','activo').order('nombre').then(({data})=>setPacientes(data||[]))
    supabase.from('medicamentos_biblioteca').select('*').eq('activo',true).order('nombre').then(({data})=>setMedsBiblio(data||[]))
    supabase.from('patologias_biblioteca').select('*').eq('activo',true).order('nombre').then(({data})=>setPatsBiblio(data||[]))
    supabase.from('molestias_biblioteca').select('*').eq('activo',true).order('nombre').then(({data})=>setMolsBiblio(data||[]))
    supabase.from('operaciones_biblioteca').select('*').eq('activo',true).order('nombre').then(({data})=>setOpsBiblio(data||[]))
    supabase.from('alergias_biblioteca').select('*').eq('activo',true).order('nombre').then(({data})=>setAlergiasBiblio(data||[]))
    supabase.from('intolerancias_biblioteca').select('*').eq('activo',true).order('nombre').then(({data})=>setIntolBiblio(data||[]))
    supabase.from('deportes_biblioteca').select('nombre').eq('activo',true).order('nombre').then(({data})=>{ if(data&&data.length) setDeportesOpts(Array.from(new Set([...data.map((d:any)=>d.nombre), ...DEPORTES_BASE])).sort((a,b)=>a.localeCompare(b,'es'))) })
    supabase.from('plantillas_biblioteca').select('nombre').eq('activo',true).order('nombre').then(({data})=>{ if(data&&data.length) setTiposPlantilla(data.map((t:any)=>t.nombre)) })
    supabase.from('tests').select('*').order('nombre').then(({data})=>setTestsLib(data||[]))
    supabase.from('etiquetas').select('*').order('nombre').then(({data})=>setEtiquetasLib(data||[]))
    // AQUÍ SE VE TODO, sueltos incluidos: una valoración puede acabar en una
    // mensualidad o solo en la valoración, y esa decisión se toma en este paso.
    cargarBonosTipos(true, true).then(bs => {
      setBonosOpts(bs)
      // Sin bono por defecto escrito a mano: manda el primero que haya configurado, y si
      // no hay ninguno se queda vacío y el guardado avisa. Nunca un suelto: el defecto
      // de una valoración inicial es que el paciente se queda.
      const porDefecto = bs.find(b => esAsignable(b)) || bs[0]
      setForm(f => f.bono && bs.some(b => b.id === f.bono) ? f : { ...f, bono: porDefecto?.id || '' })
    })
    supabase.from('ajustes').select('clave,valor').then(({data})=>{
      if(data){
        const map: Record<string,string> = {}
        data.forEach((a:any)=>{map[a.clave]=a.valor||''})
        setComoNosConocioOpts(parseListaSimple(map.como_nos_conocio, VIAS_CAPTACION_FALLBACK))
        if(map.tipos_jornada) setTiposJornada(JSON.parse(map.tipos_jornada))
        setTiposClaseOpts(parseTiposClase(map.tipos_clase))
        setClinica({ nombre: map.clinica_nombre || '', logo: map.clinica_logo || '' })
      }
    })
  }, [])

  /**
   * Cambiar de pestaña vacía lo escrito. Es a propósito: media valoración inicial
   * arrastrada a una revaloración es peor que volver a empezar, porque no se ve.
   */
  function cambiarModo(m: Modo) {
    if (m === modo) return
    const algoEscrito = form.paciente_id || form.nombre || form.anamnesis || testsValoracion.length > 0
    if (algoEscrito && !confirm('Se perderá lo que llevas escrito en esta pestaña. ¿Cambiar?')) return
    ponerFoto(null); setModo(m); setStep(1); setForm({...FORM_VACIO, bono: bonosOpts[0]?.id || ''}); setTestsValoracion([]); setTestActivo(null)
    setPrevio(null); setFirmaCanvas(''); setFirmaAceptada(false); setImagenesAceptada(false); setClinicaAceptada(false)
  }

  function limpiarPaciente() {
    up('paciente_id',''); up('desde_pendiente',false)
    setPrevio(null); setTestsValoracion([]); setTestActivo(null)
  }

  /**
   * Elegir paciente en la revaloración: se trae su historial y sus tests abiertos.
   *
   * Los positivos se cargan EN BLANCO, con la nota de cuándo dieron positivo. Copiar
   * el resultado anterior como si fuera el de hoy sería inventarse una exploración.
   */
  async function elegirParaRevaloracion(p: any) {
    setForm(f=>({...f, paciente_id:p.id, desde_pendiente:false,
      nombre:p.nombre||'', apellidos:p.apellidos||'', nombre_clinica:p.nombre_clinica||'',
      telefono:p.telefono||'', email:p.email||'', dni:p.dni||'', fecha_nacimiento:p.fecha_nacimiento||'', sexo:p.sexo||'',
      altura_cm:p.altura_cm?String(p.altura_cm):'', peso_kg:p.peso_kg?String(p.peso_kg):'',
      plantillas:!!p.usa_plantillas, plantilla_izq:p.plantilla_izq||'', plantilla_der:p.plantilla_der||'',
    }))
    setCargandoPrevio(true)
    setTestsValoracion([]); setTestActivo(null)
    try {
      // Todo sale de las tablas del paciente, no del JSON de su última valoración: lo que
      // vale es lo que hay hoy en su ficha, no lo que se apuntó el día de la valoración.
      const [vals, pats, mols, meds, deps, alerg, intol, opers, positivos] = await Promise.all([
        // La ANTERIOR a hoy: si la de hoy ya se guardó y se vuelve a entrar, «lo de antes» no puede ser ella misma.
        supabase.from('valoraciones').select('*').eq('paciente_id',p.id).lt('fecha',new Date().toISOString().slice(0,10)).order('fecha',{ascending:false}).limit(10),
        supabase.from('patologias').select('*').eq('paciente_id',p.id),
        supabase.from('molestias').select('id,zona,eva,lado,activa,created_at,tipo,sensacion,observaciones').eq('paciente_id',p.id).eq('activa',true),
        supabase.from('medicamentos').select('id,nombre,frecuencia').eq('paciente_id',p.id),
        supabase.from('deportes_paciente').select('nombre').eq('paciente_id',p.id),
        leerLista(p.id,'alergias'),
        leerLista(p.id,'intolerancias'),
        leerLista(p.id,'operaciones'),
        testsPositivosDe(p.id),
      ])
      /* LA ANAMNESIS DE ANTES: la de la última valoración que la tenga. Una revaloración
         guardada con la anamnesis vacía la tapaba y parecía que no había ninguna (María da
         Barca, Jorge Teixeira, 21 dic). */
      const v0 = vals.data?.[0] || null
      const conAnam = (vals.data || []).find((x: any) => String(x.anamnesis || '').trim())
      const val = v0 ? { ...v0, anamnesis: String(v0.anamnesis || '').trim() ? v0.anamnesis : (conAnam?.anamnesis || ''), anamnesis_fecha: String(v0.anamnesis || '').trim() ? v0.fecha : conAnam?.fecha || null } : null
      /* LO DE ANTES, YA PUESTO (paso Anamnesis): trabajo, jornada y deportes salen rellenos
         para cambiar solo lo que haya cambiado. Las plantillas ya vienen de su ficha. */
      // Lo que quedó pendiente de la anterior: sale marcado al final, para hacerlo hoy o quitarlo.
      supabase.from('pacientes').select('reval_pendiente').eq('id', p.id).maybeSingle()
        .then(({ data }: any) => { if (data?.reval_pendiente) setForm(f => ({ ...f, reval_pendiente: data.reval_pendiente } as any)) })
      const depsAntes = (deps.data||[]).map((x:any)=>x.nombre)
      setForm(f=>({...f, trabajo: val?.trabajo || f.trabajo || '', tipo_jornada: val?.tipo_jornada || f.tipo_jornada || '',
        deportes: depsAntes, hace_deporte: depsAntes.length > 0 }))

      // Sin la biblioteca de tests no hay nombres que enseñar. Al elegir paciente
      // nada más entrar puede no haber llegado todavía, así que se pide.
      let lib = testsLib
      if (!lib.length) { const { data } = await supabase.from('tests').select('*'); lib = data || []; setTestsLib(lib) }

      const conNombre = positivos.map(r => {
        const t = lib.find((x:any)=>x.id===r.test_id)
        return { ...r, nombre: t?.nombre || 'Test', test: t }
      })
      setPrevio({
        valoracion: val,
        positivos: conNombre,
        patologias: (pats.data||[]).map((x:any)=>x.nombre + (x.lado&&x.lado!=='no_aplica'?` · ${x.lado}`:'') + (x.estado?` · ${x.estado}`:'')),
        molestias: (mols.data||[]).map((x:any)=>`${x.zona}${x.eva==null?'':` · EVA ${x.eva}`}`),
        // Para «¿Cómo va?» de cada molestia en la revaloración (SeguirMolestias).
        molestiasObj: mols.data||[],
        // Para cambiar su estado (y sus vértebras) en la revaloración (SeguirPatologias).
        // TODAS, también las resueltas: una resuelta puede haber vuelto.
        patologiasObj: (pats.data||[]),
        medicacionObj: meds.data||[], operacionesObj: opers, alergiasObj: alerg, intoleranciasObj: intol,
        medicacion: (meds.data||[]).map((x:any)=>x.nombre + (x.frecuencia?` · ${x.frecuencia}`:'')),
        deportes: (deps.data||[]).map((x:any)=>x.nombre),
        alergias: alerg.map((x:any)=>x.nombre),
        intolerancias: intol.map((x:any)=>x.nombre),
        operaciones: opers.map((x:any)=>x.nombre+(x.anio?` · ${x.anio}`:'')+(x.lado?` · ${x.lado}`:'')),
      })

      setTestsValoracion(conNombre.map((r:any) => {
        const t = r.test
        const rev = new Date(); rev.setMonth(rev.getMonth() + (t?.frecuencia_meses || 3))
        return {
          test_id: r.test_id, nombre: r.nombre, logica: t?.logica,
          ladoActivo: r.lado, frecuencia_meses: t?.frecuencia_meses || 3,
          previo: { fecha: r.fecha, lado: r.lado, items: r.items_resultado || [], banda: r.banda || null },
          lados: { [r.lado]: {
            items_resultado: (t?.items||[]).map((it:any)=>({...it,marcado:false,valor:''})),
            resultado: 'sin_realizar', observaciones: '',
            fecha_repeticion: aISO(rev),
          } },
        }
      }))
    } catch (e) {
      alert('No se pudo cargar el historial del paciente: ' + String(e))
    }
    setCargandoPrevio(false)
  }

  async function finalizar() {
    setGuardando(true)
    try {
      if (esRevaloracion && !form.paciente_id) { alert('Elige el paciente que se revalora'); setGuardando(false); return }
      if (!esRevaloracion && !form.bono) { alert('Elige el bono en el paso de Plan'); setGuardando(false); return }
      let pacienteId = form.paciente_id
      if (!pacienteId) {
        if (!form.nombre || !form.apellidos) { alert('Nombre y apellidos son obligatorios'); setGuardando(false); return }
        // Con el id reservado al registrarlo en VALD (RegistrarVald): así queda enlazado.
        const { data: p, error } = await supabase.from('pacientes').insert({ ...(form.id_previo ? { id: form.id_previo } : {}), vald_profile_id: form.vald_profile_id || null, nombre:form.nombre, apellidos:form.apellidos, nombre_clinica:form.nombre_clinica||null, telefono:form.telefono, email:form.email, dni:form.dni, fecha_nacimiento:form.fecha_nacimiento||null, sexo:form.sexo||null, altura_cm:form.altura_cm?parseInt(form.altura_cm):null, peso_kg:form.peso_kg?parseFloat(form.peso_kg):null, tipo_clase:form.tipo_clase_def, como_nos_conocio:form.como_nos_conocio||null, usa_plantillas:!!form.plantillas, plantilla_izq:form.plantillas?(form.plantilla_izq||null):null, plantilla_der:form.plantillas?(form.plantilla_der||null):null, estado:'activo' }).select().single()
        if (error || !p) { alert('Error al crear el paciente'); setGuardando(false); return }
        pacienteId = p.id
        // Ya existe: si algo de abajo falla y se vuelve a pulsar Guardar, no se intenta
        // crear otra vez (con el id reservado chocaría) sino que se sigue con este.
        up('paciente_id', p.id)
        // Que ya exista en VALD para cuando se le pase el DynaMo (ver lib/vald altaEnVald).
        altaEnVald(p.id)
      } else if (esRevaloracion) {
        // De la ficha solo se tocan las plantillas, que es lo único que el paso de
        // completar deja cambiar. Lo demás se edita en su ficha.
        //
        // El SEXO es la excepción, y solo cuando estaba vacío: es dato nuevo, los
        // pacientes de antes no lo tienen, y la revaloración es justo el momento en que se
        // vuelve a mirar la ficha entera. Si ya estaba puesto no se pisa.
        const updRe: any = { usa_plantillas:!!form.plantillas, plantilla_izq:form.plantillas?(form.plantilla_izq||null):null, plantilla_der:form.plantillas?(form.plantilla_der||null):null }
        if (form.sexo && !pacientes.find((x:any)=>x.id===pacienteId)?.sexo) updRe.sexo = form.sexo
        await supabase.from('pacientes').update(updRe).eq('id',pacienteId)
      } else {
        const upd: any = { pendiente_valoracion:false, ...(form.vald_profile_id ? { vald_profile_id: form.vald_profile_id } : {}) }
        // Se reescribe la ficha entera a propósito: es el momento de corregir el nombre que
        // se apuntó abreviado al coger la cita. Depende de que el paso 1 haya cargado TODOS
        // los campos del paciente al elegirlo — si carga menos, lo que falte se guarda vacío.
        if (form.desde_pendiente) Object.assign(upd, { nombre:form.nombre, apellidos:form.apellidos, nombre_clinica:form.nombre_clinica||null, telefono:form.telefono, email:form.email, dni:form.dni, fecha_nacimiento:form.fecha_nacimiento||null, sexo:form.sexo||null, altura_cm:form.altura_cm?parseInt(form.altura_cm):null, peso_kg:form.peso_kg?parseFloat(form.peso_kg):null, tipo_clase:form.tipo_clase_def, como_nos_conocio:form.como_nos_conocio||null, usa_plantillas:!!form.plantillas, plantilla_izq:form.plantillas?(form.plantilla_izq||null):null, plantilla_der:form.plantillas?(form.plantilla_der||null):null })
        /* ELEGIDO EN EL BUSCADOR (no desde un pendiente): antes no se guardaba NADA de lo que
           se tecleaba en el paso 1 (DNI, nombre de clínica, sexo, fecha de nacimiento…) y se
           perdía sin aviso (Mercedes Romay, 21 dic). Ahora se guarda lo que tenga algo escrito;
           lo vacío no se toca, así nunca se borra un dato que ya tenía la ficha. */
        else {
          const lleno = (v: any) => v != null && String(v).trim() !== ''
          const campos: [string, any][] = [['nombre', form.nombre], ['apellidos', form.apellidos], ['nombre_clinica', form.nombre_clinica], ['telefono', form.telefono],
            ['email', form.email], ['dni', form.dni], ['fecha_nacimiento', form.fecha_nacimiento], ['sexo', form.sexo], ['como_nos_conocio', form.como_nos_conocio],
            ['altura_cm', form.altura_cm ? parseInt(form.altura_cm) : null], ['peso_kg', form.peso_kg ? parseFloat(form.peso_kg) : null]]
          for (const [k, v] of campos) if (lleno(v)) upd[k] = v
        }
        const { error: errUpd } = await supabase.from('pacientes').update(upd).eq('id',pacienteId)
        if (errUpd) alert('Aviso: los datos del paciente no se han actualizado (' + errUpd.message + '). El resto de la valoración sí se ha guardado.')
      }
      // Los días por semana son los del bono elegido. Estaban en un mapa fijo aquí
      // dentro, así que un bono nuevo de Ajustes entraba siempre con 2 días.
      const bonoSel = bonosOpts.find(b => b.id === form.bono)
      /* LOS FALLOS SE MIRAN. Supabase no lanza: devuelve { error }. Este Promise.all no
         miraba nada, asi que si la fila de la valoracion (o una molestia, o el bono) no
         entraba, la pantalla decia "guardado" igual. */
      // Las consultas no salen hacia la base hasta que se esperan: se preparan todas,
      // y abajo solo se lanzan las que aun no habian entrado.
      /* DEPORTES: en la revaloración salen los que ya tenía (paso Anamnesis) y se pueden
         quitar o añadir. Se insertan solo los nuevos; los quitados se borran más abajo. */
      const depsYa: string[] = esRevaloracion ? (previo?.deportes || []) : []
      const depsNuevos: string[] = (form.hace_deporte && Array.isArray(form.deportes)) ? form.deportes.filter((d:string) => !depsYa.includes(d)) : []
      const consultas: any[] = [
        // El bono es cosa de la valoración inicial. Una revaloración abría uno nuevo
        // en paralelo al que el paciente ya estaba pagando.
        // Y SOLO SI HAY ALGO QUE ASIGNAR. Un suelto —una valoración a secas— no
        // crea bono: se cobra en el momento y ahí acaba. Abrirle una fila en
        // `bonos` le montaría una cuota mensual que nadie ha contratado.
        ...(esRevaloracion || form.bono === SOLO_VALORACION || !esAsignable(bonoSel) ? [] : [supabase.from('bonos').insert({ paciente_id:pacienteId, tipo:form.bono, dias_semana:bonoSel?.dias_semana||1, estado_pago:'pendiente', mes:new Date().getMonth()+1, anio:new Date().getFullYear(), fecha_inicio:hoyISO(), activo:true,
          // UN BONO DE SESIONES LLEVA SUS SESIONES Y SU CADUCIDAD. Sin esto se creaba como
          // una cuota y no descontaba ninguna cita (desde la ficha sí se hacía bien).
          ...(esDeSesiones(bonoSel) ? { sesiones_totales: bonoSel?.sesiones || null, caduca: caducidadDesde(hoyISO(), bonoSel?.caduca_meses) } : {}) }).select('id').single()]),
        supabase.from('valoraciones').insert({ paciente_id:pacienteId, fecha:hoyISO(), tipo:esRevaloracion?'revaloracion':'inicial', anamnesis:form.anamnesis, trabajo:form.trabajo, tipo_jornada:form.tipo_jornada, objetivos:[form.objetivo1,form.objetivo2,form.objetivo3].filter(Boolean), deseo:form.deseo, borg:form.borg, estres:form.estres, estado_general:JSON.stringify({operaciones:form.operaciones,alergias:form.alergias,intolerancias:form.intolerancias,dieta:form.dieta,plantillas:form.plantillas,tipo_plantilla:form.tipo_plantilla,pie_izq:form.pie_izq||null,pie_der:form.pie_der||null,plantilla_izq:form.plantilla_izq,plantilla_der:form.plantilla_der,hace_deporte:form.hace_deporte,deportes:form.deportes,notas_plan:form.notas_plan,programa_nombre:form.programa_nombre,programa_progresion:form.programa_progresion,dias_asistencia:form.dias_asistencia,franja:form.franja,horario_pref:form.horario_pref}), firma_imagen:firmaCanvas||null, consent_datos:firmaAceptada, consent_imagenes:imagenesAceptada, consent_fecha:(firmaAceptada||imagenesAceptada)?new Date().toISOString():null }),
        // `biblioteca_id` viaja desde el paso de historial. Sin él, lo que queda en la
        // ficha es solo el texto, y relacionar esa molestia con nada más obliga a comparar
        // nombres, que es lo que se separa solo en cuanto alguien teclea una variante.
        ...form.molestias.filter((m:any)=>m.zona).map((m:any)=>supabase.from('molestias').insert({ paciente_id:pacienteId, zona:m.zona, biblioteca_id:m.biblioteca_id||null, tipo:m.tipo, eva:m.eva, lado:m.lado||null, sensacion:m.cuando||null, observaciones:m.observaciones, activa:true })),
        ...form.patologias.map((p:any)=>supabase.from('patologias').insert({ paciente_id:pacienteId, nombre:p.nombre, biblioteca_id:p.biblioteca_id||null, lado:p.lado||null, estado:p.estado, descripcion:p.observaciones||'', informe_url:p.tiene_informe?'pendiente':null })),
        ...form.medicacion.map((m:any)=>supabase.from('medicamentos').insert({ paciente_id:pacienteId, nombre:m.nombre, frecuencia:m.frecuencia||'', observaciones:m.observaciones||'' })),
        // Si no ha contestado a ninguna de las dos no se abre fila: una escala con los
        // dos huecos vacíos no dice nada y ensucia la evolución con un punto muerto.
        ...((form.borg!=null||form.estres!=null) ? [supabase.from('escalas').insert({ paciente_id:pacienteId, fecha:hoyISO(), borg:form.borg, estres:form.estres })] : []),
        ...depsNuevos.map((d:string)=>supabase.from('deportes_paciente').insert({ paciente_id:pacienteId, nombre:d })),
      ]
      // Una clave por consulta, EN EL MISMO ORDEN que la lista de arriba.
      const conBono = !(esRevaloracion || form.bono === SOLO_VALORACION || !esAsignable(bonoSel))
      const claves: string[] = [
        ...(conBono ? ['bono'] : []),
        'valoracion',
        ...form.molestias.filter((m:any)=>m.zona).map((m:any)=>'molestia:'+JSON.stringify(m)),
        ...form.patologias.map((p:any)=>'patologia:'+JSON.stringify(p)),
        ...form.medicacion.map((m:any)=>'medicamento:'+JSON.stringify(m)),
        ...((form.borg!=null||form.estres!=null) ? ['escala'] : []),
        ...depsNuevos.map((d:string)=>'deporte:'+d),
      ].map(k => pacienteId + '|' + k)
      // Si las dos listas no casan es un fallo de programacion: mejor parar que guardar a ciegas.
      if (claves.length !== consultas.length) throw new Error('la lista de guardado no cuadra (' + claves.length + '/' + consultas.length + ')')
      const hechas = yaGuardado.current
      const faltan = consultas.map((q, i) => ({ q, k: claves[i] })).filter(x => !hechas.has(x.k))
      const resultados: any[] = await Promise.all(faltan.map(x => x.q))
      resultados.forEach((r:any, i:number) => { if (!r?.error) hechas.add(faltan[i].k) })
      const fallos = resultados.map((r:any) => r?.error?.message).filter(Boolean)
      // Las citas que ya tuviera desde hoy pasan a descontar de su bono de sesiones.
      const iBono = faltan.findIndex(x => x.k === pacienteId + '|bono')
      const bonoCreado = iBono >= 0 ? resultados[iBono]?.data?.id : null
      if (bonoCreado && esDeSesiones(bonoSel)) await engancharCitas(bonoCreado)
      if (fallos.length > 0) {
        alert('ATENCIÓN: parte de la valoración NO se ha guardado.\n\n' + fallos.join('\n') + '\n\nNo cierres esta pantalla: haz una captura y avisa.')
        setGuardando(false)
        return
      }
      // Alergias, intolerancias y operaciones van a SUS TABLAS, no solo al JSON de la
      // valoración. Antes se guardaban únicamente dentro de `estado_general` y por eso una
      // alergia apuntada aquí no aparecía en Salud: quedaba escrita donde nadie mira.
      // `anadirALista` no duplica lo que el paciente ya tenía, así que la revaloración puede
      // pasar por el mismo formulario sin repetirle nada.
      for (const [lista, entradas] of [
        ['alergias', form.alergias],
        ['intolerancias', form.intolerancias],
        ['operaciones', form.operaciones],
      ] as const) {
        if (!entradas || entradas.length === 0) continue
        const r = await anadirALista(pacienteId, lista, entradas as any)
        // Un fallo aquí no puede tumbar el resto: la valoración entera ya está guardada y
        // volver a lanzarla duplicaría todo lo demás. Se avisa y se sigue.
        if (!r.ok) alert(`Aviso: no se pudieron guardar las ${lista} (${r.error}). El resto de la valoración sí se ha guardado.`)
      }

      // Antes la firma y las casillas se quedaban en memoria y se perdían al terminar.
      // En la revaloración no hay nada que firmar: los consentimientos se dieron una vez
      // y siguen vigentes; volver a pedirlos crearía un segundo registro del mismo acto.
      if (!esRevaloracion && !hechas.has(pacienteId + '|consentimientos')) {
        const aceptados: TipoConsentimiento[] = [
          ...(firmaAceptada ? ['datos' as const] : []),
          ...(imagenesAceptada ? ['imagenes' as const] : []),
          ...(clinicaAceptada ? ['clinica' as const] : []),
        ]
        // Un consentimiento aceptado sin firma no vale como prueba: mejor avisar
        // que guardarlo en silencio, que es lo que pasaba antes.
        if (aceptados.length > 0 && !firmaCanvas) {
          const seguir = confirm('Has marcado consentimientos pero no hay firma dibujada.\n\nSin firma, el consentimiento no queda acreditado. ¿Guardar de todos modos?')
          if (!seguir) { setGuardando(false); return }
        }
        const rCons = await guardarConsentimientos(pacienteId, {
          aceptados, firmaDataUrl: firmaCanvas || null,
          nombre: `${form.nombre} ${form.apellidos}`.trim(), dni: form.dni || undefined,
        })
        if (!rCons.ok) alert('Aviso: no se pudieron registrar los consentimientos (' + rCons.error + '). El resto de la valoración sí se ha guardado.')
        else hechas.add(pacienteId + '|consentimientos')
      }

      // Antes esto solo insertaba la fila: un test positivo en la valoración inicial no
      // abría sus objetivos ni dejaba evento, y como la fila sí se guardaba nadie se
      // enteraba. Ahora pasa por la misma función que la ficha.
      for (const t of testsValoracion) {
        const lados = t.lados || {}
        // `k &&`: la clave vacía es "todavía no se ha elegido lado", no un resultado.
        const ladosConDato = Object.keys(lados).filter(k => k && lados[k] && lados[k].resultado && lados[k].resultado !== 'sin_realizar')
        // SOLO SE GUARDA LO QUE TIENE RESULTADO. Antes, un test añadido a mano y no
        // pasado se guardaba como 'sin_realizar': una fila que no dice nada y que en la
        // ficha se lee como un test con resultado desconocido. Lo que falta lo avisa el
        // resumen antes de guardar, que es donde todavía se puede arreglar.
        const aGuardar = ladosConDato
        for (const ladoKey of aGuardar) {
          const d = lados[ladoKey]
          if (!d) continue
          const kTest = pacienteId + '|test:' + t.test_id + ':' + ladoKey
          if (hechas.has(kTest)) continue
          // La fila ENTERA de la biblioteca, no un resumen. Con `{id, nombre, logica}`
          // bastaba mientras el veredicto salía de contar casillas; un test de puntuación
          // necesita además sus BANDAS, y sin ellas se habría guardado un "sin resultado"
          // sin que nada fallara.
          const lib = testsLib.find((x: any) => x.id === t.test_id)
          const r = await registrarResultadoTest(pacienteId, lib || { id: t.test_id, nombre: t.nombre, logica: t.logica }, {
            resultado: d.resultado, items: d.items_resultado || [],
            observaciones: d.observaciones, lado: ladoKey,
            fechaRepeticion: d.fecha_repeticion || null,
            contexto: esRevaloracion ? 'la revaloración' : 'la valoración inicial',
            otrosItems: lados[ladoOpuesto(ladoKey) || '']?.items_resultado || null,
          })
          if (!r.ok) alert(`Aviso: no se pudo guardar el test "${t.nombre || ''}" (${r.error}). El resto de la valoración sí se ha guardado.`)
          else hechas.add(kTest)
        }
      }
      // LAS CITAS, ya desde la valoracion: lo marcado en Plan, repetido cada semana los
      // meses elegidos. Lo "si hay hueco" no se agenda: queda en su horario preferido.
      let citasTxt = ''
      const hpf: any = form.horario_pref || {}
      const mesesCitas = hpf.meses ?? 1
      if (!esRevaloracion && mesesCitas > 0 && (hpf.huecos||[]).some((x:any)=>!x.espera)) {
        const rc = await agendarHuecos(pacienteId, primerasFechas(hpf.huecos), semanasDeMeses(mesesCitas), form.tipo_clase_def || undefined)
        citasTxt = rc.ok ? `${rc.texto} · ${mesesCitas} ${mesesCitas===1?'mes':'meses'}` : rc.texto
      }
      // LAS DESEADAS quedan en su ficha (pacientes.horario_deseado), para darselas
      // cuando haya sitio. Sin la columna no rompe: solo avisa en consola.
      const deseadasV = (hpf.huecos||[]).filter((x:any)=>x.espera)
      if (deseadasV.length) {
        const { error: eDes } = await supabase.from('pacientes').update({ horario_deseado: deseadasV }).eq('id', pacienteId)
        if (eDes) console.warn('horario_deseado:', eDes.message)
      }
      // LA FOTO, ya con el paciente creado (la ruta va por su id).
      if (foto) {
        const rf = await subirFotoPaciente(pacienteId, foto)
        if (!rf.ok) alert('Aviso: la foto no se ha guardado (' + rf.error + '). Se puede subir desde su ficha.')
        else setFoto(null)
      }
      // PRÓXIMA REVALORACIÓN (si se eligió: fecha o «sin fecha»).
      // DEPORTES QUE DEJA (revaloración): fuera de su ficha y al historial; y los nuevos, al historial.
      if (esRevaloracion) {
        const quitados = depsYa.filter(d => !(form.deportes || []).includes(d))
        if (quitados.length) {
          const { error: eD } = await supabase.from('deportes_paciente').delete().eq('paciente_id', pacienteId).in('nombre', quitados)
          if (eD) alert('Aviso: no se han podido quitar los deportes que deja (' + eD.message + '). Se puede hacer desde su ficha.')
          else await supabase.from('eventos_paciente').insert(quitados.map(d => ({ paciente_id: pacienteId, tipo: 'deporte', titulo: `Deja el deporte: ${d} (revaloración)`, fecha: hoyISO() })))
        }
        if (depsNuevos.length) await supabase.from('eventos_paciente').insert(depsNuevos.map(d => ({ paciente_id: pacienteId, tipo: 'deporte', titulo: `Nuevo deporte: ${d} (revaloración)`, fecha: hoyISO() })))
      }
      // CÓMO VAN SUS MOLESTIAS (paso Completar): igual que «Cómo estás» de la app, pero
      // marcado por quien revalora. Queda en su observación, en su historial y, si ya no
      // le molesta, se cierra (con su alerta).
      const segs: Record<string, any> = (form as any).seg_mols || {}
      for (const [mid, sg] of Object.entries(segs)) {
        if (!sg?.como) continue
        const m = (previo?.molestiasObj || []).find((x:any) => x.id === mid); if (!m) continue
        const hoyD = hoyISO(), dd = hoyD.slice(8,10) + '/' + hoyD.slice(5,7)
        const eva = sg.como === 'curada' ? 0 : (sg.eva ?? null)
        const txt = `${dd} · en la revaloración: ${sg.como === 'curada' ? 'ya no le molesta' : sg.como}${eva != null ? ` · ${eva}/10` : ''}${sg.nota?.trim() ? ` · «${sg.nota.trim()}»` : ''}`
        const { data: act } = await supabase.from('molestias').select('observaciones').eq('id', mid).maybeSingle()
        const upd: any = { observaciones: [ (act as any)?.observaciones, txt ].filter(Boolean).join('\n') }
        if (eva != null) upd.eva = eva
        if (sg.como === 'curada') upd.activa = false
        let { error: eM } = await supabase.from('molestias').update(sg.como === 'curada' ? { ...upd, resuelta_el: hoyD } : upd).eq('id', mid)
        if (eM && /resuelta_el/.test(eM.message)) ({ error: eM } = await supabase.from('molestias').update(upd).eq('id', mid))
        if (eM) { alert('Aviso: no se ha guardado cómo va «' + m.zona + '» (' + eM.message + ').'); continue }
        if (sg.como === 'curada') {
          const { data: al } = await supabase.from('molestias').select('alerta_id').eq('id', mid).maybeSingle()
          if ((al as any)?.alerta_id) await supabase.from('alertas_paciente').update({ activa: false, fecha_cierre: new Date().toISOString() }).eq('id', (al as any).alerta_id).eq('activa', true)
        }
        await supabase.from('eventos_paciente').insert({ paciente_id: pacienteId, tipo: 'molestia', titulo: 'Molestia: ' + m.zona + ' — ' + (sg.como === 'curada' ? 'ya no le molesta' : 'está ' + sg.como) + ' (revaloración)', descripcion: txt, fecha: hoyD })
      }
      // SUS PATOLOGÍAS (paso Completar): estado nuevo, vértebras y nota, si se tocaron.
      const segP: Record<string, any> = (form as any).seg_pats || {}
      for (const [pid2, sg] of Object.entries(segP)) {
        const pt = (previo?.patologiasObj || []).find((x:any) => x.id === pid2); if (!pt || !sg) continue
        const upd: any = {}
        if (sg.estado && sg.estado !== pt.estado) upd.estado = sg.estado
        if (sg.lado && sg.lado !== pt.lado) upd.lado = sg.lado
        if (Array.isArray(sg.vertebras)) { upd.vertebras = sg.vertebras.length ? sg.vertebras : null; const z = zonaDeVertebras(sg.vertebras); if (z) upd.zona = z }
        const hoyD = hoyISO(), dd = hoyD.slice(8,10) + '/' + hoyD.slice(5,7)
        if (sg.nota?.trim()) upd.descripcion = [pt.descripcion, `${dd} · en la revaloración: «${sg.nota.trim()}»`].filter(Boolean).join('\n')
        if (!Object.keys(upd).length) continue
        const { error: eP } = await supabase.from('patologias').update(upd).eq('id', pid2)
        if (eP) { alert('Aviso: no se ha guardado el cambio de «' + pt.nombre + '» (' + eP.message + ').'); continue }
        if (upd.estado) {
          const lbl: Record<string,string> = { activa:'Activa', cronica:'Crónica', resuelta:'Resuelta' }
          await supabase.from('eventos_paciente').insert({ paciente_id: pacienteId, tipo: upd.estado === 'resuelta' ? 'patologia_resuelta' : 'patologia', titulo: `Patología ${pt.nombre}: ${lbl[upd.estado] || upd.estado} (revaloración)`, descripcion: sg.nota?.trim() || null, fecha: hoyD })
        }
      }
      // CÓMO QUIERE ENTRENAR (paso de la revaloración): a su ficha, si se tocó.
      const prefRev = (form as any).pref_rev
      if (prefRev?._tocado && prefRev._de === pacienteId) {
        const { _de, _tocado, ...limpio } = prefRev
        const rp = await guardarPrefPaciente(pacienteId, { ...limpio, activo: true })
        if (!rp.ok) alert('Aviso: lo de cómo quiere entrenar no se ha guardado (' + rp.error + '). Se puede poner en su ficha.')
      }
      // LO QUE QUEDÓ PENDIENTE (o vacío si ya no queda nada): con su «!» junto al nombre.
      if ((form as any).reval_pendiente !== undefined) {
        const rp = (form as any).reval_pendiente
        const { error: ePe } = await supabase.from('pacientes').update({ reval_pendiente: rp && String(rp).trim() ? String(rp).trim() : null }).eq('id', pacienteId)
        if (ePe) alert('Aviso: lo que quedó pendiente no se ha guardado (' + ePe.message + '). ¿Falta ejecutar sql/reval-pendiente.sql?')
      }
      // Sin elegir: a 3 meses (antes no se guardaba nada y no salía en la agenda).
      const proxRev = ((form as any).proxima_revaloracion ?? enMeses(3)) as string | undefined
      if (proxRev !== undefined) {
        const { error: eRev } = await supabase.from('pacientes').update({ proxima_revaloracion: proxRev || null }).eq('id', pacienteId)
        if (eRev) alert('Aviso: la fecha de la próxima revaloración no se ha guardado (' + eRev.message + '). Se puede poner desde la lista de pacientes.')
      }
      await supabase.from('eventos_paciente').insert({ paciente_id:pacienteId, tipo:esRevaloracion?'revaloracion':'valoracion_inicial', titulo:esRevaloracion?'Revaloración':'Valoración inicial', descripcion:form.anamnesis||null, fecha:hoyISO() })
      // Ya no se salta solo a la ficha. Lo que toca justo después de valorar es ponerle
      // las citas y repartirle las sesiones, y si se encadenan dos valoraciones seguidas
      // hay que poder dejarlo para luego sin perder al paciente: no se marca nada, la
      // lista de pacientes ya avisa de quién se quedó sin citas.
      // Si al poner las citas hubo choques o fallos, se dice antes de irse a la ficha.
      if (citasTxt.startsWith('Error') || citasTxt.includes('⚠')) alert('Citas: ' + citasTxt)
      // Guardada de verdad: el borrador ya no hace falta.
      try { localStorage.removeItem(CLAVE_BORRADOR); localStorage.removeItem(CLAVE_FOTO) } catch {}
      setExito(true)
      // Guardada, directo a su ficha: la pantalla de «qué falta» ya no aportaba (las citas
      // van en el Plan y repartir sesiones se hace desde la ficha).
      router.push(`/pacientes/${pacienteId}`)
    } catch(e) { alert('Error al guardar: '+String(e)) }
    setGuardando(false)
  }

  const pct = Math.round((step/STEPS.length)*100)
  const paso = STEPS[step-1]
  // En la revaloración no se avanza sin paciente: los pasos siguientes se apoyan
  // en su historial, y el aviso va aquí y no al guardar.
  const bloqueado = esRevaloracion && step === 1 && !form.paciente_id

  // Mientras abre su ficha (finalizar ya ha mandado allí).
  if (exito) return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:'60vh',gap:12,padding:20}}>
      <div style={{color:'var(--g)'}}><Ic name="ok" size={44} strokeWidth={1.5}/></div>
      <div style={{fontSize:16,color:'var(--n)'}}>{esRevaloracion?'Revaloración guardada':'Valoración guardada'}</div>
      <div style={{fontSize:13,color:'var(--grl)'}}>Abriendo su ficha…</div>
    </div>
  )

  return (
    <>
      {borradorPend && (() => {
        const f = borradorPend.form || {}
        const quien = `${f.nombre||''} ${f.apellidos||''}`.trim() || pacientes.find((x:any)=>x.id===f.paciente_id)?.nombre || 'sin nombre'
        const cuando = new Date(borradorPend.t).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
        return (
          <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',marginBottom:12,padding:'10px 13px',
            borderRadius:8,background:'var(--ambl)',border:'1px solid var(--amb)',color:'#7A5800',fontSize:13}}>
            <Ic name="alerta" size={14}/>
            <span style={{flex:1,minWidth:220,lineHeight:1.5}}>
              <b>Hay una valoración sin terminar</b> · {quien} · {cuando}. Puedes seguir donde se quedó.
            </span>
            <button className="btn btn-s btn-sm" onClick={descartarBorrador}>Descartar</button>
            <button className="btn btn-p btn-sm" onClick={recuperarBorrador}>Seguir con ella</button>
          </div>
        )
      })()}

      {/* CABECERA LIMPIA (como Agenda y Pacientes): fija arriba, con el tipo de
          valoracion a la izquierda, los pasos en medio y Atras/Continuar a la derecha.
          Los botones siguen arriba y siempre en el mismo sitio: con el paciente delante
          se busca el boton en vez de mirarlo si cambia de sitio segun lo largo del paso. */}
      <div className="val-cab">
        <div className="ag-seg" title={esRevaloracion
          ? 'Paciente que ya tiene valoración: cómo está ahora y los tests que siguen abiertos. Ni firma ni bono nuevo.'
          : 'Primera valoración: se crea el paciente si no existe, firma y se elige bono y plan.'}>
          {([['inicial','Valoración'],['revaloracion','Revaloración']] as const).map(([m,label])=>(
            <button key={m} className={modo===m?'on':''} onClick={()=>cambiarModo(m)}>{label}</button>
          ))}
        </div>
        <div className="val-pasos" data-guia="val-pasos">
          {STEPS.map((s,i)=>{
            const idx=i+1; const cls=idx<step?'hecho':idx===step?'on':''
            return (
              <button key={s} className={`val-paso ${cls}`} disabled={idx>=step} onClick={()=>setStep(idx)}>
                <span className="val-num">{idx<step?'✓':idx}</span><span className="val-txt">{s}</span>
              </button>
            )
          })}
          <div className="val-barra"><div style={{width:`${pct}%`}}/></div>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:6,flexShrink:0}}>
          <button className="ag-hoy" onClick={()=>setStep(s=>Math.max(1,s-1))} style={{visibility:step===1?'hidden':'visible'}}>← Atrás</button>
          {step<STEPS.length
            ? <button className="ag-nueva" onClick={()=>setStep(s=>Math.min(STEPS.length,s+1))} disabled={bloqueado} title={bloqueado?'Elige antes el paciente':undefined}>Continuar →</button>
            : <span className="ag-resumen">Último paso</span>}
        </div>
      </div>

      <div className="valo">
      {paso==='Paciente'&&(esRevaloracion
        ? <PasoPacienteRevaloracion form={form} pacientes={pacientes} previo={previo} cargando={cargandoPrevio} onElegir={elegirParaRevaloracion} onLimpiar={limpiarPaciente}
            onIrATest={(p:any)=>{ const i = testsValoracion.findIndex((t:any)=>t.test_id===p.test_id && (t.previo?.lado||t.ladoActivo)===p.lado); const iT = STEPS.indexOf('Tests'); if (iT >= 0) setStep(iT + 1); if (i >= 0) setTestActivo(i) }}/>
        : <PasoPaciente foto={foto} setFoto={ponerFoto} form={form} up={up} pacientes={pacientes} comoNosConocioOpts={comoNosConocioOpts} firmaCanvas={firmaCanvas} setFirmaCanvas={setFirmaCanvas} firmaAceptada={firmaAceptada} setFirmaAceptada={setFirmaAceptada} imagenesAceptada={imagenesAceptada} setImagenesAceptada={setImagenesAceptada} clinicaAceptada={clinicaAceptada} setClinicaAceptada={setClinicaAceptada}/>)}
      {paso==='Anamnesis'&&<PasoAnamnesis form={form} up={up} tiposJornada={tiposJornada} deportesOpts={deportesOpts} tiposPlantilla={tiposPlantilla} modo={modo} previo={previo}/>}
      {paso==='Historial'&&<PasoHistorial form={form} up={up} etiquetasLib={etiquetasLib} medsBiblio={medsBiblio} alergiasBiblio={alergiasBiblio} intolBiblio={intolBiblio} opsBiblio={opsBiblio} patsBiblio={patsBiblio} molsBiblio={molsBiblio} setMedsBiblio={setMedsBiblio} setAlergiasBiblio={setAlergiasBiblio} setIntolBiblio={setIntolBiblio} setOpsBiblio={setOpsBiblio} setPatsBiblio={setPatsBiblio} setMolsBiblio={setMolsBiblio}/>}
      {paso==='Completar'&&<PasoCompletar form={form} up={up} etiquetasLib={etiquetasLib} deportesOpts={deportesOpts} tiposPlantilla={tiposPlantilla} yaTiene={previo||{}} medsBiblio={medsBiblio} alergiasBiblio={alergiasBiblio} intolBiblio={intolBiblio} opsBiblio={opsBiblio} patsBiblio={patsBiblio} molsBiblio={molsBiblio} setMedsBiblio={setMedsBiblio} setAlergiasBiblio={setAlergiasBiblio} setIntolBiblio={setIntolBiblio} setOpsBiblio={setOpsBiblio} setPatsBiblio={setPatsBiblio} setMolsBiblio={setMolsBiblio}/>}
      {/* Los archivados no se pueden pasar a nadie mas: fuera del paso de elegir. */}
      {paso==='Tests'&&<RegistrarVald form={form} up={up}/>}
      {paso==='Tests'&&<PasoTests testsLib={testsLib.filter((t:any)=>t.archivado_el == null)} etiquetasLib={etiquetasLib} testsValoracion={testsValoracion} setTestsValoracion={setTestsValoracion} testActivo={testActivo} setTestActivo={setTestActivo}
        paciente={{ id: form.paciente_id, sexo: form.sexo, fecha_nacimiento: form.fecha_nacimiento }}/>}
      {paso==='Cómo entrena'&&<PasoGusta form={form} up={up} modo={modo} previo={previo}/>}
      {paso==='Plan'&&<PasoPlan form={form} up={up} tiposClaseOpts={tiposClaseOpts} bonosOpts={bonosOpts}/>}
      {paso==='Resumen'&&<PasoResumen up={up} form={form} testsValoracion={testsValoracion} guardando={guardando} finalizar={finalizar} firmaAceptada={firmaAceptada} imagenesAceptada={imagenesAceptada} firmaCanvas={firmaCanvas} tiposClaseOpts={tiposClaseOpts} modo={modo} clinica={clinica}/>}
      </div>

      {/* La anamnesis acompaña en todos los pasos menos en el suyo. */}
      {paso!=='Anamnesis' && step>1 && <NotaAnamnesis valor={form.anamnesis} onCambio={v=>up('anamnesis',v)}/>}
    </>
  )
}
