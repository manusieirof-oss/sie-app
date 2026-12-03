'use client'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import ExploradorEjercicios from '@/components/ExploradorEjercicios'
import { Ic } from '@/lib/icons'

// ---------------------------------------------------------------------------
// VISTA TORNO, dentro de la hoja de la sesión (la tercera vista, con Formulario y Hoja
// libre). Es la MISMA sesión: lo que se pone aquí está en el formulario y al revés.
//
//   - Izquierda: los ejercicios traídos de la biblioteca (solo de ahí), a mano.
//   - Derecha: las partes de la sesión. Se arrastra un ejercicio a una parte, o se toca
//     el ejercicio (queda "en la mano") y luego la parte: en tablet arrastrar falla.
//
// Series, repeticiones y demás se ajustan en Formulario, como siempre.
// ---------------------------------------------------------------------------

export default function VistaTorno({ partes, catalogo, etiquetas, banco, setBanco, fotoDe, meter, quitar, nuevaParte }: {
  partes: any[]
  catalogo: any[]
  etiquetas: any[]
  /** Ids de los ejercicios traídos a la izquierda (viven en la hoja: no se pierden al cambiar de vista). */
  banco: string[]
  setBanco: (f: (l: string[]) => string[]) => void
  fotoDe: (ej: any) => string
  meter: (ej: any, parte: number) => void
  quitar: (parte: number, ej: number) => void
  nuevaParte: () => void
}) {
  const [bibAbierta, setBibAbierta] = useState(false)
  const [sel, setSel] = useState<string[]>([])
  const [enMano, setEnMano] = useState<string | null>(null)
  const [sobre, setSobre] = useState<number | null>(null)
  const porId = (id: string) => catalogo.find((e: any) => e.id === id)
  const soltar = (id: string | null, i: number) => {
    const e = id && porId(id); if (!e) return
    meter(e, i); setEnMano(null); setSobre(null)
  }

  return (
    <div className="vt">
      <style>{CSS}</style>
      {/* IZQUIERDA: lo traído de la biblioteca. */}
      <div className="vt-col">
        <div className="vt-h">De la biblioteca</div>
        <button type="button" className="btn btn-s btn-sm" onClick={() => { setSel([]); setBibAbierta(true) }}>
          <Ic name="mas" size={12}/> Añadir desde la biblioteca
        </button>
        {enMano && <div className="vt-mano">En la mano: toca la parte donde ponerlo</div>}
        {!banco.length && <div className="vt-vacio">Trae ejercicios de la biblioteca y arrástralos a una parte.</div>}
        <div className="vt-banco">
          {banco.map(id => {
            const e = porId(id); if (!e) return null
            return <div key={id} className={`vt-ej ${enMano === id ? 'on' : ''}`} draggable
              onDragStart={ev => { ev.dataTransfer.setData('text/plain', id); setEnMano(null) }}
              onClick={() => setEnMano(m => m === id ? null : id)} title="Arrastra a una parte, o toca y luego toca la parte">
              <div className="vt-foto">{e.imagen_url ? <img src={e.imagen_url} alt="" draggable={false}/> : null}</div>
              <span>{e.nombre}</span>
              <button type="button" className="vt-x" aria-label="Quitar de aquí" onClick={ev => { ev.stopPropagation(); setBanco(l => l.filter(x => x !== id)) }}>×</button>
            </div>
          })}
        </div>
      </div>

      {/* DERECHA: las partes de esta sesión. */}
      <div className="vt-col">
        <div className="vt-h">La sesión</div>
        {partes.map((p: any, i: number) => (
          <div key={i} className={`vt-parte ${sobre === i ? 'vivo' : ''} ${enMano ? 'espera' : ''}`}
            onDragOver={ev => { ev.preventDefault(); if (sobre !== i) setSobre(i) }}
            onDragLeave={() => { if (sobre === i) setSobre(null) }}
            onDrop={ev => { ev.preventDefault(); soltar(ev.dataTransfer.getData('text/plain'), i) }}
            onClick={() => { if (enMano) soltar(enMano, i) }}>
            <div className="vt-pn">{p.nombre || `Parte ${i + 1}`} <small>{(p.ejercicios || []).length}</small></div>
            {!(p.ejercicios || []).length && <div className="vt-vacio" style={{ padding: '4px 0' }}>Suelta aquí</div>}
            {(p.ejercicios || []).map((ej: any, j: number) => (
              <div key={j} className="vt-fila">
                <div className="vt-mini">{fotoDe(ej) ? <img src={fotoDe(ej)} alt=""/> : null}</div>
                <span>{ej.nombre}</span>
                <button type="button" className="vt-x" aria-label="Quitar de la parte" onClick={ev => { ev.stopPropagation(); quitar(i, j) }}>×</button>
              </div>
            ))}
          </div>
        ))}
        <button type="button" className="vt-mas" onClick={nuevaParte}>+ Parte</button>
      </div>

      {bibAbierta && createPortal(
        <div className="modal-bg" style={{ zIndex: 200 }}>
          <div style={{ position: 'relative', width: 'min(1100px, 96vw)', height: '90vh', background: 'var(--w)', borderRadius: 18, overflow: 'hidden' }}>
            <div className="capa-bib">
              <div className="capa-bib-h">
                <span style={{ fontSize: 14, color: 'var(--n)', flex: 1 }}>Biblioteca <span style={{ fontSize: 13, color: 'var(--gr)' }}>· marca los que quieras</span></span>
                <button className="btn btn-p" disabled={!sel.length} onClick={() => {
                  setBanco(l => [...l, ...sel.filter(id => !l.includes(id))]); setSel([]); setBibAbierta(false)
                }}><Ic name="check" size={13}/> Añadir{sel.length ? ` ${sel.length}` : ''}</button>
                <button className="modal-close" aria-label="Cerrar biblioteca" onClick={() => setBibAbierta(false)}><Ic name="cerrar" size={16}/></button>
              </div>
              <div className="capa-bib-c">
                <ExploradorEjercicios ejercicios={catalogo} etiquetas={etiquetas} seleccion={sel} botonCrear={false}
                  onAlternar={(e: any) => setSel(l => l.includes(e.id) ? l.filter(x => x !== e.id) : [...l, e.id])}/>
              </div>
            </div>
          </div>
        </div>, document.body)}
    </div>
  )
}

const CSS = `
  .vt { display:grid; grid-template-columns:1fr 1.2fr; gap:14px; padding:14px; flex:1; overflow:hidden; min-height:0 }
  .vt-col { overflow-y:auto; min-height:0 }
  .vt-h { font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--grl); font-weight:600; margin-bottom:8px }
  .vt-vacio { font-size:12.5px; color:var(--grl); padding:12px 2px; line-height:1.5 }
  .vt-mano { font-size:12px; color:var(--gd); margin:8px 0 0 }
  .vt-banco { display:grid; grid-template-columns:repeat(auto-fill,minmax(110px,1fr)); gap:10px; margin-top:12px }
  .vt-ej { position:relative; background:#fff; border:1.5px solid var(--bd); border-radius:12px; overflow:hidden; cursor:grab; font-size:12px; text-align:center }
  .vt-ej.on { border-color:var(--g); box-shadow:0 0 0 2px var(--gm) }
  .vt-ej span { display:block; padding:6px 6px 8px; line-height:1.25 }
  .vt-foto { height:72px; background:var(--bl) } .vt-foto img { width:100%; height:100%; object-fit:cover }
  .vt-x { border:none; background:none; color:var(--grl); cursor:pointer; font-size:15px; padding:0 4px; line-height:1 }
  .vt-x:hover { color:var(--red) }
  .vt-ej .vt-x { position:absolute; top:2px; right:2px; background:rgba(255,255,255,.85); border-radius:99px }
  .vt-parte { border:1.5px dashed var(--bd); border-radius:12px; padding:9px 11px; margin-bottom:10px; background:#fff; transition:background .15s }
  .vt-parte.vivo, .vt-parte.espera:hover { background:var(--gl); border-color:var(--g); border-style:solid; cursor:pointer }
  .vt-pn { font-size:13px; font-weight:600; color:var(--gd); margin-bottom:4px } .vt-pn small { font-weight:400; color:var(--grl) }
  .vt-fila { display:flex; align-items:center; gap:8px; padding:4px 0; border-top:1px solid var(--bl); font-size:13px }
  .vt-fila span { flex:1 }
  .vt-mini { width:30px; height:30px; border-radius:7px; overflow:hidden; background:var(--bl); flex-shrink:0 } .vt-mini img { width:100%; height:100%; object-fit:cover }
  .vt-mas { font-family:inherit; font-size:13px; color:var(--gd); background:none; border:1.5px dashed var(--bd); border-radius:12px; padding:8px; width:100%; cursor:pointer }
  @media (max-width:760px) { .vt { grid-template-columns:1fr } }
`
