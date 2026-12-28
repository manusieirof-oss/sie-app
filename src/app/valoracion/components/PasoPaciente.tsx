'use client'
import { useEffect, useState } from 'react'
import { TEXTO_DATOS, TEXTO_IMAGENES, TEXTO_CLINICA } from '@/lib/textosLegales'
import { Ic } from '@/lib/icons'
import BuscadorPacientes from '@/components/BuscadorPacientes'
import FirmaCanvas from '@/components/FirmaCanvas'

export default function PasoPaciente({ foto, setFoto, form, up, pacientes, comoNosConocioOpts, firmaCanvas, setFirmaCanvas, firmaAceptada, setFirmaAceptada, imagenesAceptada, setImagenesAceptada, clinicaAceptada, setClinicaAceptada }: any) {
  const [docAbierto, setDocAbierto] = useState<null|'datos'|'imagenes'|'clinica'>(null)

  return (
    <div className="g2">
      <div className="card">
        <div className="card-title">¿Es un paciente existente o nuevo?</div>
        {(() => {
          const pendientes = (pacientes||[]).filter((p:any)=>p.pendiente_valoracion)
          if (pendientes.length===0) return null
          /**
           * SE CARGA TODO LO QUE EL PACIENTE YA TIENE, no solo el nombre.
           *
           * Copiaba tres campos —nombre, apellidos y teléfono— y dejaba el resto en blanco.
           * Como al guardar una valoración que viene de un pendiente se escribe el
           * formulario ENTERO sobre el paciente, todo lo que no se hubiera cargado se
           * borraba: nombre de clínica, email, DNI, fecha de nacimiento, sexo, altura, peso
           * y cómo nos conoció. Sin aviso, y con la valoración dándose por buena.
           *
           * Escribirlo entero está bien —así se pueden corregir los datos y el nombre
           * abreviado de la cita—, pero entonces el formulario tiene que ser el reflejo
           * completo del paciente antes de tocarlo.
           */
          const elegir = (p:any) => {
            up('paciente_id',p.id); up('desde_pendiente',true)
            up('nombre',p.nombre||''); up('apellidos',p.apellidos||'')
            up('nombre_clinica',p.nombre_clinica||''); up('telefono',p.telefono||'')
            up('email',p.email||''); up('dni',p.dni||'')
            up('fecha_nacimiento',(p.fecha_nacimiento||'').slice(0,10)); up('sexo',p.sexo||'')
            up('altura_cm',p.altura_cm?String(p.altura_cm):''); up('peso_kg',p.peso_kg?String(p.peso_kg):'')
            up('como_nos_conocio',p.como_nos_conocio||'')
            if (p.tipo_clase) up('tipo_clase_def',p.tipo_clase)
            up('plantillas',!!p.usa_plantillas)
            up('plantilla_izq',p.plantilla_izq||''); up('plantilla_der',p.plantilla_der||'')
          }
          return (
            <div style={{marginBottom:12}}>
              <div style={{fontSize:9,fontWeight:600,color:'#8A6410',letterSpacing:.4,textTransform:'uppercase',marginBottom:6,display:'flex',alignItems:'center',gap:5}}><Ic name="alerta" size={11}/> Pendientes de valoración ({pendientes.length})</div>
              <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
                {pendientes.map((p:any)=>{
                  const sel = form.paciente_id===p.id
                  return (
                    <button key={p.id} onClick={()=>elegir(p)} style={{display:'flex',alignItems:'center',gap:6,padding:'6px 11px',borderRadius:99,cursor:'pointer',fontFamily:'inherit',fontSize:11,border:`1px solid ${sel?'var(--amb)':'var(--bd)'}`,background:sel?'var(--ambl)':'var(--w)',color:sel?'#8A6410':'var(--n)',fontWeight:sel?500:400}}>
                      {p.nombre} {p.apellidos}{p.telefono?<span style={{color:'var(--grl)',fontSize:9}}> · {p.telefono}</span>:null}
                    </button>
                  )
                })}
              </div>
              <div style={{fontSize:9,color:'var(--grl)',marginTop:6}}>Selecciona uno para completar su valoración; se le quitará el aviso de pendiente al terminar.</div>
            </div>
          )
        })()}
        {/* LA FOTO, aqui mismo: con el paciente delante es cuando se hace. Sin ella, en
            el taller y la agenda solo salen iniciales. Se sube al guardar la valoracion. */}
        <HacerFoto foto={foto} setFoto={setFoto}/>
        <div className="field"><label>Paciente existente (opcional)</label>
          <BuscadorPacientes
            pacientes={pacientes}
            valor={form.paciente_id}
            placeholder="Buscar por nombre, clínica o teléfono... o déjalo vacío si es nuevo"
            etiqueta={(p:any)=>p.pendiente_valoracion?'pendiente':null}
            onElegir={(p:any)=>{
              up('paciente_id',p.id); up('desde_pendiente',false)
              // Se rellena lo que ya se sabe para no volver a teclearlo.
              up('nombre',p.nombre||''); up('apellidos',p.apellidos||'')
              up('nombre_clinica',p.nombre_clinica||''); up('telefono',p.telefono||'')
              up('email',p.email||''); up('dni',p.dni||'')
              up('fecha_nacimiento',(p.fecha_nacimiento||'').slice(0,10)); up('sexo',p.sexo||'')
              up('altura_cm',p.altura_cm?String(p.altura_cm):''); up('peso_kg',p.peso_kg?String(p.peso_kg):'')
            }}
            onLimpiar={()=>{ up('paciente_id',''); up('desde_pendiente',false) }}/>
        </div>
        <div className="g2">
          <div className="field"><label>Nombre *</label><input className="input" value={form.nombre} onChange={e=>up('nombre',e.target.value)}/></div>
          <div className="field"><label>Apellidos</label><input className="input" value={form.apellidos} onChange={e=>up('apellidos',e.target.value)}/></div>
        </div>
        <div className="field"><label>Nombre clínica (opcional)</label><input className="input" value={form.nombre_clinica} onChange={e=>up('nombre_clinica',e.target.value)}/></div>
        <div className="g2">
          <div className="field"><label>Teléfono</label><input className="input" value={form.telefono} onChange={e=>up('telefono',e.target.value)}/></div>
          <div className="field"><label>Email</label><input className="input" value={form.email} onChange={e=>up('email',e.target.value)}/></div>
        </div>
        <div className="g2">
          <div className="field"><label>DNI</label><input className="input" value={form.dni} onChange={e=>up('dni',e.target.value)}/></div>
          <div className="field"><label>Fecha nacimiento</label><input className="input" type="date" value={form.fecha_nacimiento} onChange={e=>up('fecha_nacimiento',e.target.value)}/></div>
        </div>
        {/* SEXO. No está por completar la ficha: los tests con baremo —el fitness de
            mayores, por ejemplo— comparan cada medición con una norma que depende del sexo
            y de la edad, y sin este dato ese test no se puede interpretar ni registrar.
            Se dice para qué es, porque un campo sin motivo se acaba dejando en blanco. */}
        <div className="field">
          {/* Botones y no desplegable: con el desplegable se quedaba en «Sin indicar» sin
              verlo, y sin él no hay baremo ni alta en VALD. */}
          <label>Género <span className="subt">· lo usan los baremos de los tests y VALD</span></label>
          <div style={{display:'flex',gap:8}}>
            {[['mujer','Mujer'],['hombre','Hombre']].map(([v,t])=>(
              <button key={v} type="button" className={`chip-sel ${form.sexo===v?'on':''}`}
                onClick={()=>up('sexo',form.sexo===v?'':v)}>{t}</button>
            ))}
          </div>
        </div>
        <div className="g2">
          <div className="field"><label>Altura (cm)</label><input className="input" type="number" value={form.altura_cm} onChange={e=>up('altura_cm',e.target.value)}/></div>
          <div className="field"><label>Peso (kg)</label><input className="input" type="number" value={form.peso_kg} onChange={e=>up('peso_kg',e.target.value)}/></div>
        </div>
        <div className="field"><label>¿Cómo nos conoció?</label>
          {/* ESCRITO, CON SUGERENCIAS (Manu, 28 dic): como en los objetivos. Si ya está en la lista
              (o alguien lo dijo antes) sale para elegirlo; si no, se escribe y ya está. */}
          <input className="input" list="como-nos-conocio" value={form.como_nos_conocio} onChange={e=>up('como_nos_conocio',e.target.value)} placeholder="Instagram, un amigo, pasó por aquí…"/>
          <datalist id="como-nos-conocio">
            {Array.from(new Set([...(comoNosConocioOpts||[]), ...((pacientes||[]).map((x:any)=>String(x.como_nos_conocio||'').trim()).filter(Boolean))])).map((o:string)=>(<option key={o} value={o}/>))}
          </datalist>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Consentimientos</div>

        {/* FIRMA */}
        <div style={{marginBottom:12}}>
          <div style={{fontSize:9,fontWeight:600,color:'var(--grl)',letterSpacing:.4,textTransform:'uppercase',marginBottom:5}}>Firma del paciente</div>
          <FirmaCanvas valor={firmaCanvas} onCambio={setFirmaCanvas}/>
        </div>

        {/* CONSENTIMIENTO DATOS (obligatorio) */}
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:4}}>
          <span style={{fontSize:9,fontWeight:600,color:'var(--grl)',letterSpacing:.4,textTransform:'uppercase'}}>Protección de datos *</span>
          <button className="btn btn-t btn-sm" onClick={()=>setDocAbierto('datos')}><Ic name="informe" size={12}/> Leer documento</button>
        </div>
        <div onClick={()=>setFirmaAceptada((p:boolean)=>!p)} style={{display:'flex',alignItems:'center',gap:10,padding:'8px 10px',borderRadius:6,border:`1.5px solid ${firmaAceptada?'var(--g)':'var(--bd)'}`,background:firmaAceptada?'var(--gl)':'var(--w)',cursor:'pointer',marginBottom:12}}>
          <div style={{width:18,height:18,borderRadius:4,border:`2px solid ${firmaAceptada?'var(--g)':'var(--bd)'}`,background:firmaAceptada?'var(--g)':'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
            {firmaAceptada&&<span style={{color:'#fff',fontSize:11,fontWeight:700}}>✓</span>}
          </div>
          <span style={{fontSize:10,color:'var(--n)',fontWeight:300}}>He leído y acepto el tratamiento de mis datos personales</span>
        </div>

        {/* CONSENTIMIENTO IMÁGENES (opcional) */}
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:4}}>
          <span style={{fontSize:9,fontWeight:600,color:'var(--grl)',letterSpacing:.4,textTransform:'uppercase'}}>Imágenes para seguimiento de la readaptación (opcional)</span>
          <button className="btn btn-t btn-sm" onClick={()=>setDocAbierto('imagenes')}><Ic name="informe" size={12}/> Leer documento</button>
        </div>
        <div onClick={()=>setImagenesAceptada((p:boolean)=>!p)} style={{display:'flex',alignItems:'center',gap:10,padding:'8px 10px',borderRadius:6,border:`1.5px solid ${imagenesAceptada?'var(--g)':'var(--bd)'}`,background:imagenesAceptada?'var(--gl)':'var(--w)',cursor:'pointer'}}>
          <div style={{width:18,height:18,borderRadius:4,border:`2px solid ${imagenesAceptada?'var(--g)':'var(--bd)'}`,background:imagenesAceptada?'var(--g)':'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
            {imagenesAceptada&&<span style={{color:'#fff',fontSize:11,fontWeight:700}}>✓</span>}
          </div>
          <span style={{fontSize:10,color:'var(--n)',fontWeight:300}}>He leído y acepto el uso de imágenes para el seguimiento de mi readaptación</span>
        </div>

        {/* CONSENTIMIENTO DATOS DE SALUD (obligatorio: categoría especial, art. 9 RGPD) */}
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:4,marginTop:10}}>
          <span style={{fontSize:9,fontWeight:600,color:'var(--grl)',letterSpacing:.4,textTransform:'uppercase'}}>Datos de salud y documentación clínica *</span>
          <button className="btn btn-t btn-sm" onClick={()=>setDocAbierto('clinica')}><Ic name="informe" size={12}/> Leer documento</button>
        </div>
        <div onClick={()=>setClinicaAceptada((p:boolean)=>!p)} style={{display:'flex',alignItems:'center',gap:10,padding:'8px 10px',borderRadius:6,border:`1.5px solid ${clinicaAceptada?'var(--g)':'var(--bd)'}`,background:clinicaAceptada?'var(--gl)':'var(--w)',cursor:'pointer',marginBottom:8}}>
          <div style={{width:18,height:18,borderRadius:4,border:`2px solid ${clinicaAceptada?'var(--g)':'var(--bd)'}`,background:clinicaAceptada?'var(--g)':'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
            {clinicaAceptada&&<span style={{color:'#fff',fontSize:11,fontWeight:700}}>✓</span>}
          </div>
          <span style={{fontSize:10,color:'var(--n)',fontWeight:300}}>Consiento el tratamiento de mis datos de salud y la conservación de mis informes médicos</span>
        </div>

        {(firmaCanvas||firmaAceptada||imagenesAceptada||clinicaAceptada)&&<div style={{marginTop:8,fontSize:9,color:'var(--gd)',background:'var(--gl)',borderRadius:4,padding:'4px 8px'}}>✓ Consentimiento registrado · {new Date().toLocaleDateString('es-ES')}</div>}
      </div>

      {/* MODAL LECTURA DOCUMENTO */}
      {docAbierto && (
        <div className="modal-bg" onClick={e=>{if(e.target===e.currentTarget)setDocAbierto(null)}}>
          <div className="modal" style={{maxWidth:620,maxHeight:'80vh',display:'flex',flexDirection:'column'}}>
            <div className="modal-title">
              {docAbierto==='datos'?'Protección de datos':docAbierto==='clinica'?'Datos de salud y documentación clínica':'Uso de imágenes'}
              <button className="modal-close" onClick={()=>setDocAbierto(null)}>✕</button>
            </div>
            <div style={{overflowY:'auto',fontSize:11,lineHeight:1.7,color:'var(--n)',whiteSpace:'pre-wrap',padding:'4px 2px'}}>
              {docAbierto==='datos'?TEXTO_DATOS:docAbierto==='clinica'?TEXTO_CLINICA:TEXTO_IMAGENES}
            </div>
            <div style={{display:'flex',gap:8,marginTop:12,justifyContent:'flex-end'}}>
              <button className="btn btn-d btn-sm" onClick={()=>setDocAbierto(null)}>Cerrar</button>
              <button className="btn btn-p btn-sm" onClick={()=>{
                if(docAbierto==='datos')setFirmaAceptada(true); else if(docAbierto==='clinica')setClinicaAceptada(true); else setImagenesAceptada(true);
                setDocAbierto(null)
              }}>✓ He leído y acepto</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Circulo para hacer la foto. En tablet/movil abre la camara trasera; en el ordenador, elegir archivo. */
function HacerFoto({ foto, setFoto }: { foto: File|null, setFoto: (f: File|null) => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!foto) { setUrl(''); return }
    const u = URL.createObjectURL(foto); setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [foto])
  return (
    <div className="val-foto-fila">
      <label className="val-foto" title={foto ? 'Repetir la foto' : 'Hacer la foto'}>
        {url ? <img src={url} alt=""/> : <Ic name="camara" size={22}/>}
        <input type="file" accept="image/*" capture="environment" style={{display:'none'}}
          onChange={e => { const f = e.target.files?.[0]; if (f) setFoto(f); e.target.value = '' }}/>
      </label>
      <div>
        <div style={{fontSize:13.5,color:'var(--n)',fontWeight:500}}>{foto ? 'Foto hecha' : 'Hacer la foto'}</div>
        <div style={{fontSize:12,color:'var(--grl)'}}>{foto ? <>Se guarda al terminar · <button type="button" className="val-link" onClick={() => setFoto(null)}>quitar</button></> : 'Para reconocerle en el taller y la agenda'}</div>
      </div>
    </div>
  )
}
