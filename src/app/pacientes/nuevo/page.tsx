'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { cargarBonosTipos, BonoTipo } from '@/lib/bonos'
import { Ic } from '@/lib/icons'
import { cargarTiposClase, cargarViasCaptacion, iconTipoClase, TIPOS_CLASE_FALLBACK, VIAS_CAPTACION_FALLBACK } from '@/lib/tipos'
import { hoyISO } from '@/lib/fechas'
import { esDeSesiones, caducidadDesde } from '@/lib/bonoSesiones'

export default function NuevoPacientePage() {
  
  const router = useRouter()
  const [form, setForm] = useState({
    nombre: '', apellidos: '', dni: '', fecha_nacimiento: '',
    telefono: '', email: '', altura_cm: '', peso_kg: '',
    como_nos_conocio: '', tipo_clase: 'entrenamiento', notas: ''
  })
  const [bonosOpts, setBonosOpts] = useState<BonoTipo[]>([])
  const [tiposClase, setTiposClase] = useState<any[]>(TIPOS_CLASE_FALLBACK)
  const [viasCaptacion, setViasCaptacion] = useState<string[]>(VIAS_CAPTACION_FALLBACK)
  // El estado de pago no se elige al crear: un bono nace siempre pendiente y se
  // cobra desde la ficha, que es donde se emite la factura.
  const [bono, setBono] = useState({ tipo: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    cargarBonosTipos().then(data => {
      setBonosOpts(data)
      if (data.length) setBono(b => ({ ...b, tipo: data[0].id }))
    })
    // Las dos listas mandan desde Ajustes; aquí no se escriben a mano.
    cargarTiposClase().then(t => {
      setTiposClase(t)
      if (t.length) setForm(f => (f.tipo_clase ? f : { ...f, tipo_clase: t[0].valor }))
    })
    cargarViasCaptacion().then(setViasCaptacion)
  }, [])

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })) }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.nombre || !form.apellidos) { setError('Nombre y apellidos son obligatorios'); return }
    setSaving(true)
    setError('')
    const { data: pat, error: err } = await supabase.from('pacientes').insert({
      nombre: form.nombre, apellidos: form.apellidos, dni: form.dni || null,
      fecha_nacimiento: form.fecha_nacimiento || null, telefono: form.telefono || null,
      email: form.email || null, altura_cm: form.altura_cm ? parseInt(form.altura_cm) : null,
      peso_kg: form.peso_kg ? parseFloat(form.peso_kg) : null,
      como_nos_conocio: form.como_nos_conocio, tipo_clase: form.tipo_clase,
      notas: form.notas || null
    }).select().single()
    if (err || !pat) { setError('Error al guardar: ' + err?.message); setSaving(false); return }
    const tipoB = bonosOpts.find(b => b.id === bono.tipo)
    const { error: errB } = await supabase.from('bonos').insert({
      paciente_id: pat.id, tipo: bono.tipo,
      dias_semana: tipoB?.dias_semana || 1,
      estado_pago: 'pendiente', activo: true,
      mes: new Date().getMonth() + 1, anio: new Date().getFullYear(),
      fecha_inicio: hoyISO(),
      // Un bono de sesiones lleva sus sesiones y su caducidad: sin ellas no descontaba nada.
      ...(esDeSesiones(tipoB) ? { sesiones_totales: tipoB?.sesiones || null, caduca: caducidadDesde(hoyISO(), tipoB?.caduca_meses) } : {}),
    })
    // Antes un fallo aquí no se decía: el paciente se quedaba sin bono sin enterarse.
    if (errB) alert('El paciente se ha creado, pero el bono no: ' + errB.message + '\nPónselo desde su ficha.')
    router.push(`/pacientes/${pat.id}`)
  }

  return (
    <>
      <div className="topbar">
        <span className="topbar-title">Nuevo paciente</span>
        <span className="topbar-sep" />
        <span className="topbar-sub">Registro inicial</span>
        <div className="topbar-right">
          <button className="btn btn-s btn-sm" onClick={() => router.back()}>← Cancelar</button>
        </div>
      </div>
      <div className="content">
        {error && <div className="flash flash-err">{error}</div>}
        <form onSubmit={guardar}>
          <div className="g2">
            <div>
              <div className="card">
                <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--grl)', letterSpacing: '.7px', textTransform: 'uppercase', marginBottom: 12 }}>Datos personales</div>
                <div className="g2">
                  <div className="field"><label>Nombre *</label><input value={form.nombre} onChange={e => set('nombre', e.target.value)} placeholder="Nombre" required /></div>
                  <div className="field"><label>Apellidos *</label><input value={form.apellidos} onChange={e => set('apellidos', e.target.value)} placeholder="Apellidos" required /></div>
                  <div className="field"><label>DNI</label><input value={form.dni} onChange={e => set('dni', e.target.value)} placeholder="12345678A" /></div>
                  <div className="field"><label>F. Nacimiento</label><input type="date" value={form.fecha_nacimiento} onChange={e => set('fecha_nacimiento', e.target.value)} /></div>
                  <div className="field"><label>Teléfono</label><input value={form.telefono} onChange={e => set('telefono', e.target.value)} placeholder="+34 600 000 000" /></div>
                  <div className="field"><label>Email</label><input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="correo@email.com" /></div>
                  <div className="field"><label>Altura (cm)</label><input type="number" value={form.altura_cm} onChange={e => set('altura_cm', e.target.value)} placeholder="170" /></div>
                  <div className="field"><label>Peso (kg)</label><input type="number" step="0.1" value={form.peso_kg} onChange={e => set('peso_kg', e.target.value)} placeholder="70" /></div>
                </div>
                <div className="field"><label>¿Cómo nos conoció?</label>
                  <input list="como-nos-conocio" value={form.como_nos_conocio} onChange={e => set('como_nos_conocio', e.target.value)} placeholder="Instagram, un amigo, pasó por aquí…"/>
                  <datalist id="como-nos-conocio">{viasCaptacion.map(v => <option key={v} value={v}/>)}</datalist>
                </div>
                <div className="field"><label>Notas iniciales</label><textarea value={form.notas} onChange={e => set('notas', e.target.value)} rows={2} placeholder="Observaciones..." /></div>
              </div>
            </div>
            <div>
              <div className="card" style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--grl)', letterSpacing: '.7px', textTransform: 'uppercase', marginBottom: 12 }}>Tipo de clase</div>
                {tiposClase.map((t: any) => (
                  <div key={t.valor} onClick={() => set('tipo_clase', t.valor)}
                    style={{ border: `1.5px solid ${form.tipo_clase === t.valor ? 'var(--g)' : 'var(--bd)'}`, background: form.tipo_clase === t.valor ? 'var(--gl)' : 'var(--w)', borderRadius: 7, padding: '9px 12px', cursor: 'pointer', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ display: 'inline-flex', color: t.color || 'var(--g)' }}><Ic name={iconTipoClase(t.valor, t.icono)} size={17}/></span>
                    <div><div style={{ fontSize: 12, fontWeight: 400, color: 'var(--n)' }}>{t.nombre}</div>{t.duracion ? <div style={{ fontSize: 11, color: 'var(--gr)' }}>{t.duracion} min</div> : null}</div>
                    {form.tipo_clase === t.valor && <div style={{ marginLeft: 'auto', width: 16, height: 16, borderRadius: '50%', background: 'var(--g)', color: '#fff', fontSize: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</div>}
                  </div>
                ))}
              </div>
              <div className="card">
                <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--grl)', letterSpacing: '.7px', textTransform: 'uppercase', marginBottom: 12 }}>Bono</div>
                {bonosOpts.map((b) => (
                  <div key={b.id} onClick={() => setBono(bo => ({ ...bo, tipo: b.id }))}
                    style={{ border: `1.5px solid ${bono.tipo === b.id ? 'var(--g)' : 'var(--bd)'}`, background: bono.tipo === b.id ? 'var(--gl)' : 'var(--w)', borderRadius: 6, padding: '8px 11px', cursor: 'pointer', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1 }}><div style={{ fontSize: 11, fontWeight: 400, color: 'var(--n)' }}>{b.nombre}</div><div style={{ fontSize: 9, color: 'var(--grl)' }}>{b.descripcion}</div></div>
                    <div style={{ width: 16, height: 16, borderRadius: '50%', border: `1.5px solid ${bono.tipo === b.id ? 'var(--g)' : 'var(--bd)'}`, background: bono.tipo === b.id ? 'var(--g)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: '#fff' }}>{bono.tipo === b.id ? '✓' : ''}</div>
                  </div>
                ))}
                {/* El estado de pago ya no se elige aquí. Marcar "pagado" al crear
                    el paciente dejaba un bono cobrado sin cobro ni factura detrás.
                    El bono nace pendiente y se cobra desde su ficha, que es donde
                    se emite la factura. */}
                <div style={{ marginTop: 10, fontSize: 10, color: 'var(--grl)', lineHeight: 1.6 }}>
                  El bono se crea <strong>pendiente de cobro</strong>. Para cobrarlo y emitir la factura, entra en la ficha del paciente.
                </div>
              </div>
              <button type="submit" className="btn btn-p" style={{ width: '100%', justifyContent: 'center', padding: '10px 14px', fontSize: 13 }} disabled={saving}>
                {saving ? 'Guardando...' : '✓ Crear paciente'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </>
  )
}
