'use client'
import { Fragment, useState } from 'react'
import { Ic } from '@/lib/icons'
import { supabase } from '@/lib/supabase'
import { leerAforos } from '@/lib/aforo'
import { CabezaGrupo, Tabla, BotonBorrar } from './Piezas'

// ---------------------------------------------------------------------------
// AJUSTES › CLÍNICA › DATOS (Manu, 28 dic): solo los datos del centro, cada bloque diciendo
// dónde se usa. Los festivos, cierres y vacaciones van en su propia pestaña (FestivosTab).
// ---------------------------------------------------------------------------

const DONDE: React.CSSProperties = { fontSize: 11.5, color: 'var(--grl)', marginTop: 3, lineHeight: 1.45 }

export default function ClinicaTab({ ajustes, set }: any) {
  const [subiendoLogo, setSubiendoLogo] = useState(false)

  /**
   * El logo. Va al bucket `fotos`, que es PÚBLICO a propósito: ahí viven las imágenes de
   * biblioteca, no datos personales. Y tiene que serlo, porque el informe se abre en una
   * ventana suelta para imprimir y una URL firmada caducaría.
   */
  async function subirLogo(file: File) {
    setSubiendoLogo(true)
    const ext = (file.name.split('.').pop() || 'png').toLowerCase()
    const path = `clinica/logo.${ext}`
    const { error } = await supabase.storage.from('fotos').upload(path, file, { upsert: true })
    if (error) { alert('No se pudo subir el logo: ' + error.message); setSubiendoLogo(false); return }
    const { data: { publicUrl } } = supabase.storage.from('fotos').getPublicUrl(path)
    // El `?v=` obliga al navegador a recargarlo (la ruta es la misma al reemplazarlo).
    set('clinica_logo', `${publicUrl}?v=${Date.now()}`)
    setSubiendoLogo(false)
  }

  // SALAS, CADA UNA CON SU AFORO (lib/aforo). La que no lo tenga usa el general.
  let salas: string[] = ['A', 'B']
  try { const s = ajustes.clinica_salas ? JSON.parse(ajustes.clinica_salas) : null; if (Array.isArray(s) && s.length) salas = s } catch {}
  const aforos = leerAforos(ajustes)
  const general = parseInt(ajustes.clinica_max_personas_sala || '6') || 6
  const setSalas = (arr: string[]) => set('clinica_salas', JSON.stringify(arr))
  const setAforo = (s: string, n: number) => set('clinica_aforo_salas', JSON.stringify({ ...aforos, [s]: n }))
  const [nuevaSala, setNuevaSala] = useState('')
  const anadirSala = () => {
    const n = nuevaSala.trim()
    if (!n || salas.includes(n)) return
    setSalas([...salas, n]); setNuevaSala('')
  }
  const campo = (k: string, label: string, def = '', extra: any = {}) => (
    <div className="field" style={extra.ancho ? { gridColumn: '1/-1' } : undefined}>
      <label>{label}</label>
      <input className="input" type={extra.type || 'text'} value={ajustes[k] || def} placeholder={extra.ph} inputMode={extra.im}
        onChange={e => set(k, e.target.value)}/>
      {extra.donde && <div style={DONDE}>{extra.donde}</div>}
    </div>)

  return (
    <>
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="clinica"/> Datos de la clínica</span></div>

      <CabezaGrupo t="El centro" ayuda="Cómo se llama y cómo os contactan."/>
      <div className="g2" style={{ marginBottom: 14 }}>
        {campo('clinica_nombre', 'Nombre', '', { ancho: true, ph: 'Centro Sieiro', donde: 'Sale en el informe de valoración, en el aviso de confidencialidad del equipo y en la app de clientes.' })}
        {campo('clinica_whatsapp', 'WhatsApp', '', { ph: '34600000000', im: 'tel', donde: 'Con el 34 delante. En la app, «Habla con nosotros» y «Prueba una clase» abren este WhatsApp.' })}
        {campo('clinica_instagram', 'Instagram', '', { ph: '@centrosieiro', donde: 'Para tenerlo a mano y, más adelante, enlazarlo desde la app y los informes.' })}
        {campo('clinica_facebook', 'Facebook', '', { ph: 'facebook.com/centrosieiro' })}
        {campo('clinica_web', 'Web', '', { ph: 'www.esieiro.es' })}
        {campo('clinica_coordenadas', 'Coordenadas', '', { ph: '42.4310, -8.6446', donde: 'Salen en el billete de tren de la app. En Google Maps, clic derecho sobre el centro y se copian los números.' })}
      </div>

      <CabezaGrupo t="Logo" ayuda="Sale en el membrete de los informes, en las facturas, en la app de clientes y en las animaciones 3D."/>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0 16px' }}>
        {ajustes.clinica_logo
          ? <img src={ajustes.clinica_logo} alt="Logo" style={{ maxHeight: 56, maxWidth: 180, objectFit: 'contain', background: 'var(--bl)', border: '1px solid var(--bd)', borderRadius: 6, padding: 4 }}/>
          : <div style={{ height: 56, width: 120, background: 'var(--bm)', border: '1.5px dashed var(--bd)', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--grl)' }}><Ic name="imagen" size={22}/></div>}
        <label style={{ cursor: 'pointer' }}>
          <div className="btn btn-s btn-sm">{subiendoLogo ? 'Subiendo…' : <><Ic name="subir" size={12}/> {ajustes.clinica_logo ? 'Cambiar' : 'Subir logo'}</>}</div>
          <input type="file" accept="image/*" style={{ display: 'none' }} disabled={subiendoLogo}
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) subirLogo(f) }}/>
        </label>
        {ajustes.clinica_logo && <BotonBorrar onClick={() => set('clinica_logo', '')} title="Quitar el logo"/>}
        <span style={{ fontSize: 11.5, color: 'var(--grl)', flex: 1 }}>Mejor con fondo transparente. Si tiene fondo blanco, la app se lo quita sola.</span>
      </div>

      <CabezaGrupo t="Horario de clases" ayuda="Con esto salen las horas a las que se pueden poner citas: en la agenda, la ficha, el torno y el móvil."/>
      <div className="g2" style={{ marginBottom: 16 }}>
        {campo('agenda_inicio', 'Hora de apertura', '08:00', { type: 'time' })}
        {campo('agenda_fin', 'Hora de cierre', '21:30', { type: 'time' })}
        {campo('clinica_duracion_clase', 'Duración de la clase (min)', '50', { type: 'number' })}
        {campo('clinica_tiempo_cambio', 'Cambio entre grupos (min)', '10', { type: 'number' })}
        {campo('clinica_pausa_inicio', 'Pausa del mediodía: desde', '12:30', { type: 'time' })}
        {campo('clinica_pausa_fin', 'Pausa del mediodía: hasta', '15:30', { type: 'time' })}
      </div>

      <CabezaGrupo t="Salas" ayuda="Las columnas de la agenda y dónde se pone cada cita. Cada sala con su máximo de personas: la agenda, el torno y el móvil avisan cuando se llena."/>
      <Tabla cols={'6px minmax(160px,240px) 170px 28px'} cabeceras={['Sala', 'Máximo de personas', '']} ancho={440}>
        {salas.map((s, i) => (<Fragment key={s}>
          <span style={{ alignSelf: 'stretch', background: 'var(--g)', borderRadius: 3 }}/>
          <div style={{ fontSize: 14, fontWeight: 600, padding: '10px 6px' }}>Sala {s}</div>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input className="input" type="number" min={1} style={{ fontSize: 13, padding: '4px 6px', width: 64, textAlign: 'center' }}
              value={aforos[s] ?? general} onChange={e => setAforo(s, parseInt(e.target.value) || general)}/>
            <span style={{ fontSize: 11.5, color: 'var(--grl)' }}>personas</span>
          </span>
          {salas.length > 1 ? <BotonBorrar onClick={() => { if (confirm(`¿Quitar la sala ${s}? Las citas que ya están en ella no se mueven.`)) setSalas(salas.filter((_, j) => j !== i)) }} title="Quitar sala"/> : <span/>}
        </Fragment>))}
      </Tabla>
      <div style={{ display: 'flex', gap: 6, marginTop: 8, maxWidth: 420 }}>
        <input className="input" value={nuevaSala} onChange={e => setNuevaSala(e.target.value)} placeholder="Nueva sala (ej. C o Box 1)" style={{ flex: 1, fontSize: 13 }}
          onKeyDown={e => { if (e.key === 'Enter') anadirSala() }}/>
        <button className="btn btn-t btn-sm" onClick={anadirSala}>+ Añadir</button>
      </div>
      <div style={DONDE}>Renombrar o quitar una sala no mueve las citas ya creadas en ella. Mejor añadir salas nuevas que renombrar las que ya tienen citas.</div>
    </div>

    {/* DATOS FISCALES · se copian DENTRO de cada factura al emitirla. Cambiarlos aquí no
        reescribe las facturas ya emitidas, a propósito: una factura dice lo que decía el día
        que se expidió. */}
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="recibo"/> Datos fiscales</span></div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Solo se usan en las <b>facturas</b>. Son los del obligado a expedir la factura (nombre, NIF y domicilio), no los del rótulo.
        Se copian dentro de cada factura al emitirla, así que cambiarlos aquí no altera las que ya existan.
      </div>
      {(!ajustes.fiscal_nif || !ajustes.fiscal_nombre) && (
        <div style={{ background: 'var(--ambl)', border: '1px solid var(--amb)', borderRadius: 6, padding: '8px 12px', marginBottom: 12, fontSize: 11.5, color: '#7A5800', lineHeight: 1.6 }}>
          <Ic name="alerta" size={11} style={{ verticalAlign: '-2px', marginRight: 4 }}/>
          Faltan datos. Una factura emitida con el nombre o el NIF en blanco <strong>no se puede corregir</strong>, solo rectificar.
        </div>
      )}
      <div className="g2">
        {campo('fiscal_nombre', 'Nombre y apellidos (o razón social)', '', { ancho: true })}
        {campo('fiscal_nif', 'NIF')}
        {campo('fiscal_cp', 'Código postal')}
        {campo('fiscal_direccion', 'Domicilio fiscal', '', { ancho: true })}
        {campo('fiscal_localidad', 'Localidad')}
        {campo('fiscal_provincia', 'Provincia')}
      </div>
    </div>
    </>
  )
}
