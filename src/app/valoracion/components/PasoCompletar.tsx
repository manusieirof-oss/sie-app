'use client'
import { Ic } from '@/lib/icons'
import PasoHistorial from './PasoHistorial'
import { BloqueAlertas } from '@/app/taller/GestionCita'
import VertebrasElegir, { esDeColumna, textoVertebras } from '@/components/VertebrasElegir'

const COMO: [string, string, string, string][] = [['mejor', '↑ Mejor', '#2D7A3E', '#E2F1E5'], ['igual', '= Igual', '#5A6A6E', '#EEEDE8'], ['peor', '↓ Peor', '#B3261E', '#FBE3E1'], ['curada', '✓ Ya no le molesta', '#2E6E77', '#E6F2F3']]
const ladoTxt = (l?: string | null) => l === 'izquierdo' ? ' · izquierda' : l === 'derecho' ? ' · derecha' : l === 'bilateral' ? ' · las dos' : ''
const ESTADOS_PAT: [string, string][] = [['activa', 'Activa'], ['cronica', 'Crónica'], ['resuelta', 'Resuelta']]
/** Sus patologías: estado y vértebras. Lo marcado se guarda al terminar la revaloración. */
function SeguirPatologias({ pats, valor, onCambio }: { pats: any[], valor: Record<string, any>, onCambio: (v: Record<string, any>) => void }) {
  const pon = (id: string, k: string, v: any) => onCambio({ ...valor, [id]: { ...(valor[id] || {}), [k]: v } })
  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <div className="card-title"><span className="ct-l"><Ic name="patologia" /> Sus patologías</span></div>
      <div style={{ fontSize: 11.5, color: 'var(--gr)', marginBottom: 8 }}>Cambia el estado si ha cambiado y, en las de columna, marca las vértebras. Queda en su ficha al guardar la revaloración.</div>
      {pats.map((p: any) => {
        const v = valor[p.id] || {}, est = v.estado || p.estado, vert = v.vertebras ?? p.vertebras ?? []
        return (
          <div key={p.id} style={{ borderTop: '1px solid var(--bl)', padding: '9px 0' }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{p.nombre}{ladoTxt(p.lado)}{vert.length ? <span style={{ color: 'var(--gd)', fontWeight: 400 }}> · {textoVertebras(vert)}</span> : null}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
              {ESTADOS_PAT.map(([k, t]) => (
                <button key={k} type="button" onClick={() => pon(p.id, 'estado', k)}
                  style={{ padding: '6px 11px', borderRadius: 99, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${est === k ? 'var(--gd)' : 'var(--bd)'}`, background: est === k ? 'var(--gd)' : 'var(--w)', color: est === k ? '#fff' : 'var(--n)' }}>{t}</button>
              ))}
            </div>
            {esDeColumna(p.nombre, p.zona) && <VertebrasElegir valor={vert} onCambio={x => pon(p.id, 'vertebras', x)}/>}
            {(v.estado && v.estado !== p.estado) && <input className="input" value={v.nota || ''} onChange={e => pon(p.id, 'nota', e.target.value)} placeholder="Nota (opcional)" style={{ marginTop: 7, width: '100%' }}/>}
          </div>
        )
      })}
    </div>
  )
}
/** ¿Cómo van sus molestias? Lo marcado se guarda al terminar la revaloración. */
function SeguirMolestias({ mols, valor, onCambio }: { mols: any[], valor: Record<string, any>, onCambio: (v: Record<string, any>) => void }) {
  const pon = (id: string, k: string, v: any) => onCambio({ ...valor, [id]: { ...(valor[id] || {}), [k]: v } })
  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <div className="card-title"><span className="ct-l"><Ic name="alerta" /> ¿Cómo van sus molestias?</span></div>
      <div style={{ fontSize: 11.5, color: 'var(--gr)', marginBottom: 8 }}>Como en la app: mejor, igual, peor o ya no le molesta, con cuánto le molesta ahora (0-10). Queda en su ficha al guardar la revaloración.</div>
      {mols.map((m: any) => {
        const v = valor[m.id] || {}
        return (
          <div key={m.id} style={{ borderTop: '1px solid var(--bl)', padding: '9px 0' }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{m.zona}{ladoTxt(m.lado)}<span style={{ color: 'var(--grl)', fontWeight: 400 }}>{m.eva != null ? ` · la última vez ${m.eva}/10` : ''}</span></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
              {COMO.map(([k, t, fg, bg]) => (
                <button key={k} type="button" onClick={() => pon(m.id, 'como', v.como === k ? undefined : k)}
                  style={{ padding: '6px 11px', borderRadius: 99, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${v.como === k ? fg : 'var(--bd)'}`, background: v.como === k ? bg : 'var(--w)', color: v.como === k ? fg : 'var(--n)', fontWeight: v.como === k ? 600 : 400 }}>{t}</button>
              ))}
            </div>
            {v.como && v.como !== 'curada' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginTop: 7, alignItems: 'center' }}>
                <span style={{ fontSize: 11.5, color: 'var(--gr)', marginRight: 4 }}>Ahora:</span>
                {Array.from({ length: 11 }, (_, n) => (
                  <button key={n} type="button" onClick={() => pon(m.id, 'eva', v.eva === n ? undefined : n)}
                    style={{ width: 28, height: 28, borderRadius: 7, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', border: '1px solid var(--bd)', background: v.eva === n ? 'var(--gd)' : 'var(--w)', color: v.eva === n ? '#fff' : 'var(--n)' }}>{n}</button>
                ))}
              </div>
            )}
            {v.como && <input className="input" value={v.nota || ''} onChange={e => pon(m.id, 'nota', e.target.value)} placeholder="Nota (opcional)" style={{ marginTop: 7, width: '100%' }}/>}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Paso de la revaloración: completar información.
 *
 * Solo AÑADE. Lo que el paciente ya tiene se enseña —para eso está `yaTiene`—
 * pero no se toca desde aquí: editar una patología o dar de baja una molestia se
 * hace en su ficha, que es su sitio. Un paso de valoración que pudiera modificar
 * el historial sería un segundo camino para lo mismo, y acabarían discrepando.
 *
 * El aviso de "esto ya lo tiene" va dentro de cada buscador, no en el resumen
 * final: cuando ya has añadido el duplicado, avisar no sirve de nada.
 */
export default function PasoCompletar(props: any) {
  const { form, up, deportesOpts, tiposPlantilla, yaTiene = {} } = props
  const deportesYa: string[] = yaTiene.deportes || []
  // Los que ya practica no se ofrecen: volver a marcarlos solo crearía una fila
  // repetida en deportes_paciente.
  const deportesLibres = (deportesOpts || []).filter((d: string) => !deportesYa.includes(d))

  return (
    <div>
      <div style={{ background: 'var(--bl)', border: '1px solid var(--bd)', borderRadius: 'var(--rl)', padding: '10px 13px', marginBottom: 10, fontSize: 10, color: 'var(--gr)', display: 'flex', alignItems: 'flex-start', gap: 7 }}>
        <span style={{ color: 'var(--g)', flexShrink: 0, marginTop: 1 }}><Ic name="info" size={13} /></span>
        <span>Aquí se <strong style={{ fontWeight: 500 }}>añade</strong> lo que haya aparecido desde la última valoración y se marca cómo van sus molestias. Lo demás ya registrado se muestra en gris: para cambiarlo, su ficha.</span>
      </div>

      {/* CÓMO VAN SUS MOLESTIAS: mejor, igual, peor o ya no le molesta (como en la app). */}
      {(yaTiene.molestiasObj || []).length > 0 && <SeguirMolestias mols={yaTiene.molestiasObj} valor={form.seg_mols || {}} onCambio={(v: any) => up('seg_mols', v)}/>}
      {/* ACTUALMENTE (sus momentos): el mismo bloque que en la ficha y el taller. Se guarda al
          momento: añadir uno nuevo o cerrar el que ya no le pasa. */}
      {form.paciente_id && (
        <div className="card" style={{ marginBottom: 10 }}>
          <div className="card-title"><span className="ct-l"><Ic name="reloj" /> Actualmente · sus momentos</span></div>
          <div style={{ fontSize: 11.5, color: 'var(--gr)', marginBottom: 6 }}>Lo que le pasa ahora y cambia su entreno. Añade los nuevos y cierra los que ya no le pasan: se guarda al momento.</div>
          <BloqueAlertas pacienteId={form.paciente_id}/>
        </div>
      )}
      {/* SUS PATOLOGÍAS: cambiar el estado (activa, crónica, resuelta) y, si son de columna, las vértebras. */}
      {(yaTiene.patologiasObj || []).length > 0 && <SeguirPatologias pats={yaTiene.patologiasObj} valor={form.seg_pats || {}} onCambio={(v: any) => up('seg_pats', v)}/>}

      <PasoHistorial {...props} yaTiene={yaTiene} />

      <div className="g2" style={{ marginTop: 10 }}>
        <div className="card">
          <div className="card-title"><span className="ct-l"><Ic name="deporte" /> Deportes</span></div>
          {deportesYa.length > 0 && (
            <div style={{ marginBottom: 9 }}>
              <div style={{ fontSize: 9, color: 'var(--grl)', marginBottom: 4 }}>Ya practica</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {deportesYa.map((d: string) => (
                  <span key={d} style={{ fontSize: 10, padding: '3px 9px', borderRadius: 99, background: 'var(--bl)', border: '1px solid var(--bd)', color: 'var(--grl)' }}>{d}</span>
                ))}
              </div>
            </div>
          )}
          <div style={{ fontSize: 9, color: 'var(--grl)', marginBottom: 6 }}>Añadir alguno nuevo</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {deportesLibres.map((d: string) => {
              const sel = (form.deportes || []).includes(d)
              return (
                <span key={d} onClick={() => {
                  const ds = form.deportes || []
                  up('deportes', sel ? ds.filter((x: string) => x !== d) : [...ds, d])
                  up('hace_deporte', true)
                }} style={{ fontSize: 10, padding: '4px 10px', borderRadius: 99, border: `1px solid ${sel ? 'var(--g)' : 'var(--bd)'}`, background: sel ? 'var(--g)' : 'var(--w)', color: sel ? '#fff' : 'var(--gr)', cursor: 'pointer' }}>{d}</span>
              )
            })}
            {deportesLibres.length === 0 && <span style={{ fontSize: 10, color: 'var(--grl)' }}>Nada más que añadir de la lista.</span>}
          </div>
        </div>

        <div className="card">
          <div className="card-title"><span className="ct-l"><Ic name="plantillas" /> Plantillas</span></div>
          <div style={{ display: 'flex', gap: 8, marginBottom: form.plantillas ? 10 : 0 }}>
            {([['No', false], ['Sí', true]] as const).map(([l, v]) => (
              <span key={String(l)} onClick={() => up('plantillas', v)} style={{ flex: 1, padding: '8px', borderRadius: 6, border: `1.5px solid ${form.plantillas === v ? 'var(--g)' : 'var(--bd)'}`, background: form.plantillas === v ? 'var(--gl)' : 'var(--w)', color: form.plantillas === v ? 'var(--gd)' : 'var(--gr)', cursor: 'pointer', textAlign: 'center', fontSize: 11, fontWeight: form.plantillas === v ? 500 : 300 }}>{l}</span>
            ))}
          </div>
          {form.plantillas === true && (
            <div className="g2">
              <div className="field"><label>Pie izquierdo</label>
                <select className="input" value={form.plantilla_izq || ''} onChange={e => up('plantilla_izq', e.target.value)}>
                  <option value="">—</option>
                  {(tiposPlantilla || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="field"><label>Pie derecho</label>
                <select className="input" value={form.plantilla_der || ''} onChange={e => up('plantilla_der', e.target.value)}>
                  <option value="">—</option>
                  {(tiposPlantilla || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
          )}
          <div style={{ fontSize: 9, color: 'var(--grl)', marginTop: 8 }}>Esto sí sustituye a lo anterior: las plantillas son un dato del paciente, no una lista que crece.</div>
        </div>
      </div>
    </div>
  )
}
