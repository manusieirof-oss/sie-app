'use client'
import { Fragment, useState } from 'react'
import { Ic } from '@/lib/icons'
import { DESCUENTOS_POR_DEFECTO, type Descuento } from '@/lib/tarifas'
import { CabezaGrupo, Tabla } from './Piezas'

// Los descuentos que aplicas a menudo, guardados para no teclearlos.
//
// AQUÍ YA NO HAY SERVICIOS. Estuvieron, en un JSON con el precio dentro, y eso
// hacía que Finanzas controlara la mitad de los precios y esta pantalla la otra
// mitad. Ahora todo lo que vendes está en Ajustes → Servicios y su precio en
// Finanzas → Planes.
//
// Un descuento NO es un servicio: no se vende, modifica lo que cuesta otra cosa.
// Por eso se queda aquí y no se fusionó con el catálogo.
//
// MISMA VISTA QUE SERVICIOS (Manu, 28 dic): un bloque por tipo de descuento, filas con el
// nombre, para quién es (descripción) y el valor.

const TIPOS: { id: string, t: string, ayuda: string, unidad: string, ej: string }[] = [
  { id: 'porcentaje', t: 'Porcentaje', ayuda: 'Un tanto por ciento menos sobre la cuota.', unidad: '%', ej: '10' },
  { id: 'fijo', t: 'Importe fijo', ayuda: 'Unos euros menos cada mes.', unidad: '€ menos', ej: '8' },
  { id: 'precio', t: 'Precio pactado', ayuda: 'Paga una cantidad cerrada y punto: evita los céntimos (en vez de un 12 % que deja 55,44 €, paga 55 €).', unidad: '€', ej: '55' },
]
const COLS = '6px minmax(240px,380px) 150px 28px'

export default function TarifasTab({ ajustes, set }: any) {
  const leer = <T,>(clave: string, porDefecto: T[]): T[] => {
    try { const v = ajustes[clave] ? JSON.parse(ajustes[clave]) : null; return Array.isArray(v) ? v : porDefecto }
    catch { return porDefecto }
  }
  const descuentos = leer<Descuento>('descuentos_lista', DESCUENTOS_POR_DEFECTO)
  const setDescuentos = (v: Descuento[]) => set('descuentos_lista', JSON.stringify(v))
  const pon = (i: number, p: Partial<Descuento>) => setDescuentos(descuentos.map((d, j) => j === i ? { ...d, ...p } : d))
  const [nuevo, setNuevo] = useState<Record<string, { nombre: string, valor: string }>>({})

  function añadir(tipo: string) {
    const n = nuevo[tipo] || { nombre: '', valor: '' }
    const nombre = n.nombre.trim(), valor = parseFloat(n.valor.replace(',', '.'))
    if (!nombre || isNaN(valor)) return
    setDescuentos([...descuentos, { nombre, tipo, valor }])
    setNuevo(p => ({ ...p, [tipo]: { nombre: '', valor: '' } }))
  }
  const inp: React.CSSProperties = { fontSize: 13, padding: '4px 6px' }

  return (
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="etiqueta"/> Descuentos</span></div>
      <div style={{ fontSize: 12, color: 'var(--gr)', marginBottom: 12, lineHeight: 1.5 }}>
        Los que aplicas a menudo, para no tener que teclearlos. Se usan al asignar el plan en la ficha (y entonces se mantienen cada mes)
        o sobre una línea suelta de un cobro (y entonces valen solo para ese cobro). El nombre del descuento sale en la factura.
      </div>
      {TIPOS.map(T => {
        const l = descuentos.map((d, i) => ({ d, i })).filter(x => x.d.tipo === T.id)
        const n = nuevo[T.id] || { nombre: '', valor: '' }
        return (
          <div key={T.id} style={{ marginBottom: 18 }}>
            <CabezaGrupo t={T.t} ayuda={T.ayuda}/>
            {l.length > 0 && (
              <Tabla cols={COLS} cabeceras={['Descuento y para quién', 'Valor', '']} ancho={520}>
                {l.map(({ d, i }) => (<Fragment key={i}>
                  <span style={{ alignSelf: 'stretch', background: 'var(--g)', borderRadius: 3 }}/>
                  <div style={{ padding: '8px 0', minWidth: 0 }}>
                    <input className="input" style={{ ...inp, fontWeight: 600, fontSize: 14, border: '1px solid transparent', background: 'transparent', width: '100%' }}
                      value={d.nombre} onChange={e => pon(i, { nombre: e.target.value })} title="Toca para cambiar el nombre"/>
                    <input className="input" style={{ ...inp, fontSize: 12, color: 'var(--gr)', border: '1px solid transparent', background: 'transparent', width: '100%' }}
                      value={d.desc || ''} placeholder="+ Para quién es (ej. amigos y familia del equipo)" onChange={e => pon(i, { desc: e.target.value })}/>
                  </div>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input className="input" style={{ ...inp, width: 70, textAlign: 'center', fontWeight: 600 }} value={String(d.valor)}
                      onChange={e => { const v = parseFloat(e.target.value.replace(',', '.')); if (!isNaN(v)) pon(i, { valor: v }) }}/>
                    <span style={{ fontSize: 11.5, color: 'var(--grl)' }}>{T.unidad}</span>
                  </span>
                  <button className="btn btn-t btn-sm" style={{ padding: '4px 7px' }} title="Quitar" onClick={() => { if (confirm(`¿Quitar «${d.nombre}»? Quien ya lo tenga en su plan lo sigue teniendo.`)) setDescuentos(descuentos.filter((_, j) => j !== i)) }}><Ic name="cerrar" size={11}/></button>
                </Fragment>))}
              </Tabla>
            )}
            <div style={{ display: 'flex', gap: 6, marginTop: 8, maxWidth: 480 }}>
              <input className="input" style={{ ...inp, flex: 1 }} placeholder={`Nuevo en ${T.t.toLowerCase()} (ej. Familiar)`} value={n.nombre}
                onChange={e => setNuevo(p => ({ ...p, [T.id]: { ...n, nombre: e.target.value } }))} onKeyDown={e => { if (e.key === 'Enter') añadir(T.id) }}/>
              <input className="input" style={{ ...inp, width: 80, textAlign: 'center' }} placeholder={T.ej} value={n.valor}
                onChange={e => setNuevo(p => ({ ...p, [T.id]: { ...n, valor: e.target.value } }))} onKeyDown={e => { if (e.key === 'Enter') añadir(T.id) }}/>
              <button className="btn btn-t btn-sm" onClick={() => añadir(T.id)}>+ Añadir</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
