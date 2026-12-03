'use client'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import ExploradorEjercicios from '@/components/ExploradorEjercicios'
import { Ic } from '@/lib/icons'

// ---------------------------------------------------------------------------
// VISTA TORNO, dentro de la hoja de la sesión (la tercera vista, con Formulario y Hoja
// libre). Es la MISMA sesión: lo que se pone aquí está en el formulario y al revés.
//
//   - Izquierda: los ejercicios traídos de la biblioteca (solo de ahí).
//   - Derecha: la sesión, con sus partes una debajo de otra. Todo se arrastra:
//       · a una parte (encima de un ejercicio se pone delante de él);
//       · un poco más abajo, al hueco de debajo: PARTE NUEVA con ese ejercicio;
//       · un poco más a la derecha, al hueco de al lado: SESIÓN NUEVA (se guarda
//         a la vez que esta, como otra sesión suya);
//       · de vuelta a la izquierda: se quita.
//     En tablet arrastrar falla: también se puede tocar (queda "en la mano") y tocar
//     dónde ponerlo.
//
// Series, repeticiones y demás se ajustan en Formulario, como siempre.
// ---------------------------------------------------------------------------

export type SesionMas = { nombre: string, partes: any[] }
type Carga = { de: 'banco', id: string } | { de: 'ses', s: number, p: number, j: number }
type Sitio = { s: number | 'nueva', p: number | 'nueva', j?: number } | 'fuera'

export default function VistaTorno({ partes, setPartes, otras, setOtras, nombre, conOtras, catalogo, etiquetas, banco, setBanco, fotoDe, nuevoItem, marca }: {
  /** Lo que pide la fase de su ciclo: 'no' (✕ No hacer) o 'mas' (▲ Más). */
  marca?: (ej: any) => 'no' | 'mas' | null
  partes: any[]
  setPartes: (p: any[]) => void
  /** Sesiones nuevas hechas aquí al lado; se guardan con esta. */
  otras: SesionMas[]
  setOtras: (l: SesionMas[]) => void
  nombre: string
  /** Solo para un paciente: sin paciente no hay de quién hacer otra sesión. */
  conOtras: boolean
  catalogo: any[]
  etiquetas: any[]
  /** Ids de los ejercicios traídos a la izquierda (viven en la hoja: no se pierden al cambiar de vista). */
  banco: string[]
  setBanco: (f: (l: string[]) => string[]) => void
  fotoDe: (ej: any) => string
  /** El ejercicio de la biblioteca como fila de sesión, adaptado a lo que ya hay en la parte. */
  nuevoItem: (ej: any, enLaParte: any[]) => any
}) {
  const [bibAbierta, setBibAbierta] = useState(false)
  const [sel, setSel] = useState<string[]>([])
  const [carga, setCarga] = useState<Carga | null>(null)   // lo que se arrastra
  const [enMano, setEnMano] = useState<Carga | null>(null) // lo tocado (tablet)
  const [sobre, setSobre] = useState<string | null>(null)
  const viva = carga || enMano
  const porId = (id: string) => catalogo.find((e: any) => e.id === id)

  /* MOVER: todo pasa por aquí. Se trabaja sobre la lista de sesiones (esta + las nuevas)
     y al final se reparte: la primera es esta, el resto las de al lado. */
  function soltar(c: Carga | null, a: Sitio) {
    setCarga(null); setEnMano(null); setSobre(null)
    if (!c) return
    let ses: SesionMas[] = [{ nombre, partes }, ...otras].map(s => ({ ...s, partes: s.partes.map(p => ({ ...p, ejercicios: [...(p.ejercicios || [])] })) }))
    let item: any
    if (c.de === 'banco') {
      const e = porId(c.id); if (!e) return
      if (a === 'fuera') return
      item = e  // se convierte al saber en qué parte cae
    } else {
      item = ses[c.s]?.partes[c.p]?.ejercicios[c.j]; if (!item) return
      ses[c.s].partes[c.p].ejercicios.splice(c.j, 1)
      if (a !== 'fuera' && a.s === c.s && a.p === c.p && a.j != null && a.j > c.j) a = { ...a, j: a.j - 1 }
    }
    if (a !== 'fuera') {
      if (a.s === 'nueva') { ses.push({ nombre: `Sesión ${ses.length + 1}`, partes: [{ nombre: 'Parte 1', ejercicios: [] }] }); a = { s: ses.length - 1, p: 0 } }
      const s = ses[a.s as number]
      if (a.p === 'nueva') { s.partes.push({ nombre: `Parte ${s.partes.length + 1}`, ejercicios: [] }); a = { ...a, p: s.partes.length - 1 } }
      const parte = s.partes[a.p as number]
      const fila = c.de === 'banco' ? nuevoItem(item, parte.ejercicios) : item
      parte.ejercicios.splice(a.j ?? parte.ejercicios.length, 0, fila)
    }
    // Las sesiones nuevas que se quedan vacías desaparecen.
    const [esta, ...resto] = ses
    setPartes(esta.partes)
    setOtras(resto.filter(s => s.partes.some(p => p.ejercicios.length)))
  }

  // Lo que se arrastra y dónde cae. Funciones y no componentes: un componente definido
  // aquí dentro se desmontaría justo al empezar a arrastrar.
  // `aqui`: si con algo en la mano se toca este ejercicio de la sesión, lo de la mano va delante.
  const cogible = (c: Carga, aqui?: Sitio) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => { e.stopPropagation(); e.dataTransfer.setData('text/plain', 'x'); e.dataTransfer.effectAllowed = 'move'; setCarga(c); setEnMano(null) },
    onDragEnd: () => { setCarga(null); setSobre(null) },
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation()
      if (enMano && aqui && JSON.stringify(enMano) !== JSON.stringify(c)) { soltar(enMano, aqui); return }
      setEnMano(m => m && JSON.stringify(m) === JSON.stringify(c) ? null : c)
    },
  })
  const destino = (clave: string, a: Sitio) => ({
    onDragOver: (e: React.DragEvent) => { if (!carga) return; e.preventDefault(); e.stopPropagation(); if (sobre !== clave) setSobre(clave) },
    onDragLeave: (e: React.DragEvent) => { e.stopPropagation(); if (sobre === clave) setSobre(null) },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); soltar(carga, a) },
    onClick: (e: React.MouseEvent) => { if (!enMano) return; e.stopPropagation(); soltar(enMano, a) },
  })
  const esMano = (c: Carga) => !!enMano && JSON.stringify(enMano) === JSON.stringify(c)

  const columna = (s: SesionMas, si: number) => (
    <div key={si} className="vt-ses">
      {si === 0 ? <div className="vt-sn">{nombre || 'Esta sesión'}</div>
        : <input className="vt-sn vt-sni" value={s.nombre} onChange={e => setOtras(otras.map((o, k) => k === si - 1 ? { ...o, nombre: e.target.value } : o))}/>}
      {s.partes.map((p: any, pi: number) => (
        <div key={pi} {...destino(`${si}-${pi}`, { s: si, p: pi })} className={`vt-parte ${sobre === `${si}-${pi}` ? 'vivo' : ''} ${enMano ? 'espera' : ''}`}>
          <div className="vt-pn">{p.nombre || `Parte ${pi + 1}`} <small>{(p.ejercicios || []).length}</small></div>
          {!(p.ejercicios || []).length && <div className="vt-vacio" style={{ padding: '6px 0' }}>Suelta aquí</div>}
          {(p.ejercicios || []).map((ej: any, j: number) => {
            const c: Carga = { de: 'ses', s: si, p: pi, j }
            return <div key={j} {...cogible(c, { s: si, p: pi, j })} className={`vt-fila ${esMano(c) ? 'on' : ''} ${carga?.de === 'ses' && carga.s === si && carga.p === pi && carga.j === j ? 'fantasma' : ''}`}>
              {/* Encima de un ejercicio: va delante de él. */}
              <div {...destino(`${si}-${pi}-${j}`, { s: si, p: pi, j })} className={`vt-antes ${sobre === `${si}-${pi}-${j}` ? 'vivo' : ''}`}/>
              <div className="vt-mini">{fotoDe(ej) ? <img src={fotoDe(ej)} alt="" draggable={false}/> : null}</div>
              <span>{ej.nombre}</span>
              {marca?.(ej) === 'no' && <b title="No toca en esta fase" style={{ color: '#B4544F', fontSize: 12 }}>✕</b>}
              {marca?.(ej) === 'mas' && <b title="Encaja con lo que más se trabaja en esta fase" style={{ color: 'var(--gd)', fontSize: 12 }}>▲</b>}
              <button type="button" className="vt-x" aria-label="Quitar de la parte" onClick={e => { e.stopPropagation(); soltar(c, 'fuera') }}>×</button>
            </div>
          })}
        </div>
      ))}
      {/* Un poco más abajo: parte nueva. */}
      <div {...destino(`${si}-np`, { s: si, p: 'nueva' })} className={`vt-hueco ${viva ? 'listo' : ''} ${sobre === `${si}-np` ? 'vivo' : ''}`}
        onClick={e => { if (enMano) { e.stopPropagation(); soltar(enMano, { s: si, p: 'nueva' }); return }
          if (si === 0) setPartes([...partes, { nombre: `Parte ${partes.length + 1}`, ejercicios: [] }]) }}>
        + Parte nueva
      </div>
    </div>
  )

  return (
    <div className="vt">
      <style>{CSS}</style>
      {/* IZQUIERDA: lo traído de la biblioteca. Soltar aquí algo de la sesión lo quita. */}
      <div className={`vt-col vt-izq ${carga?.de === 'ses' && sobre === 'fuera' ? 'vivo' : ''}`} {...destino('fuera', 'fuera')}>
        <div className="vt-h">De la biblioteca</div>
        <button type="button" className="btn btn-s btn-sm" onClick={() => { setSel([]); setBibAbierta(true) }}>
          <Ic name="mas" size={12}/> Añadir desde la biblioteca
        </button>
        {enMano && <div className="vt-mano">En la mano: toca dónde ponerlo</div>}
        {carga?.de === 'ses' && <div className="vt-mano">Suéltalo aquí para quitarlo de la sesión</div>}
        {!banco.length && <div className="vt-vacio">Trae ejercicios de la biblioteca y arrástralos a la sesión.</div>}
        <div className="vt-banco">
          {banco.map(id => {
            const e = porId(id); if (!e) return null
            const c: Carga = { de: 'banco', id }
            return <div key={id} {...cogible(c)} className={`vt-ej ${esMano(c) ? 'on' : ''}`} title="Arrastra a la sesión, o toca y luego toca dónde">
              <div className="vt-foto">{e.imagen_url ? <img src={e.imagen_url} alt="" draggable={false}/> : null}</div>
              <span>{e.nombre}</span>
              <button type="button" className="vt-x" aria-label="Quitar de aquí" onClick={ev => { ev.stopPropagation(); setBanco(l => l.filter(x => x !== id)) }}>×</button>
            </div>
          })}
        </div>
      </div>

      {/* DERECHA: esta sesión y, al lado, las nuevas. */}
      <div className="vt-col">
        <div className="vt-h">La sesión</div>
        <div className="vt-fila-ses">
          {[{ nombre, partes }, ...otras].map(columna)}
          {conOtras && <div {...destino('ns', { s: 'nueva', p: 0 })} className={`vt-hueco vt-nses ${viva ? 'listo' : ''} ${sobre === 'ns' ? 'vivo' : ''}`}>
            + Sesión nueva<small>suelta aquí</small>
          </div>}
        </div>
        {otras.length > 0 && <div className="vt-vacio">Las sesiones nuevas se guardan a la vez que esta, como sesiones suyas. Sus series y repeticiones se ajustan luego, al abrirlas.</div>}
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
  .vt { display:grid; grid-template-columns:minmax(220px,1fr) 2fr; gap:14px; padding:14px; flex:1; overflow:hidden; min-height:0 }
  .vt-col { overflow:auto; min-height:0; border-radius:14px; transition:background .15s }
  .vt-izq.vivo { background:#fbece8 }
  .vt-h { font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--grl); font-weight:600; margin-bottom:8px }
  .vt-vacio { font-size:12.5px; color:var(--grl); padding:12px 2px; line-height:1.5 }
  .vt-mano { font-size:12px; color:var(--gd); margin:8px 0 0 }
  .vt-banco { display:grid; grid-template-columns:repeat(auto-fill,minmax(104px,1fr)); gap:10px; margin-top:12px }
  .vt-ej { position:relative; background:#fff; border:1.5px solid var(--bd); border-radius:12px; overflow:hidden; cursor:grab; font-size:12px; text-align:center; transition:transform .15s, box-shadow .15s }
  .vt-ej:hover { transform:translateY(-2px); box-shadow:0 4px 12px rgba(38,40,37,.1) }
  .vt-ej.on { border-color:var(--g); box-shadow:0 0 0 2px var(--gm) }
  .vt-ej span { display:block; padding:6px 6px 8px; line-height:1.25 }
  .vt-foto { height:70px; background:var(--bl) } .vt-foto img, .vt-mini img { width:100%; height:100%; object-fit:cover }
  .vt-x { border:none; background:none; color:var(--grl); cursor:pointer; font-size:15px; padding:0 4px; line-height:1 }
  .vt-x:hover { color:var(--red) }
  .vt-ej .vt-x { position:absolute; top:2px; right:2px; background:rgba(255,255,255,.85); border-radius:99px }
  .vt-fila-ses { display:flex; gap:12px; align-items:flex-start; padding-bottom:8px }
  .vt-ses { flex:0 0 300px; min-width:0 }
  .vt-sn { font-size:13.5px; font-weight:600; color:var(--n); margin:0 0 8px; padding:4px 2px }
  .vt-sni { width:100%; border:1px solid var(--bd); border-radius:8px; font-family:inherit; background:#fff }
  .vt-parte { border:1.5px solid var(--bd); border-radius:12px; padding:9px 11px; margin-bottom:8px; background:#fff; transition:background .15s, border-color .15s }
  .vt-parte.vivo, .vt-parte.espera:hover { background:var(--gl); border-color:var(--g) }
  .vt-parte.espera { cursor:pointer }
  .vt-pn { font-size:12.5px; font-weight:600; color:var(--gd); margin-bottom:4px } .vt-pn small { font-weight:400; color:var(--grl) }
  .vt-fila { position:relative; display:flex; align-items:center; gap:8px; padding:5px 4px; border-top:1px solid var(--bl); font-size:13px; cursor:grab; border-radius:8px; transition:background .12s, opacity .12s }
  .vt-fila:hover { background:var(--bl) }
  .vt-fila.on { background:var(--gl); box-shadow:inset 0 0 0 1.5px var(--g) }
  .vt-fila.fantasma { opacity:.35 }
  .vt-fila span { flex:1 }
  .vt-antes { position:absolute; left:0; right:0; top:-6px; height:14px; z-index:1 }
  .vt-antes.vivo::after { content:''; position:absolute; left:6px; right:6px; top:5px; height:3px; border-radius:3px; background:var(--g) }
  .vt-mini { width:30px; height:30px; border-radius:7px; overflow:hidden; background:var(--bl); flex-shrink:0 }
  .vt-hueco { font-size:12.5px; color:var(--grl); border:1.5px dashed var(--bd); border-radius:12px; padding:8px; text-align:center; cursor:pointer; transition:all .18s ease }
  .vt-hueco.listo { color:var(--gd); border-color:var(--g); padding:16px 8px; background:rgba(90,150,158,.04) }
  .vt-hueco.vivo { background:var(--gl); border-style:solid }
  .vt-nses { flex:0 0 150px; min-height:120px; display:flex; flex-direction:column; justify-content:center; gap:2px }
  .vt-nses small { font-size:11px; opacity:.8 }
  @media (max-width:760px) { .vt { grid-template-columns:1fr } }
`
