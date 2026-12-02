'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import ElegirMedida from '@/components/ElegirMedida'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { traerTodo } from '@/lib/paginar'
import { normalizar, contiene } from '@/lib/texto'
import { CATEGORIAS_ETIQUETA, categoriaDe, nivelDe, nombreConRama } from '@/lib/etiquetas'
import { TIPOS_MEDIDA, subirImagenEjercicio, leerDeCola, moverAFamilia, sacarDeFamilia, crearVariante, hacerPortada, eliminarEjercicio, usosDeEjercicio, similaresA, leerCola, leerGrupo, ponerEnComun, guardarCola, faltasAmasar, FALTAS_AMASAR } from '@/lib/ejercicios'
import ImagenEjercicio, { fotoCambiada } from '@/components/ImagenEjercicio'
import IconoEtiqueta from '@/components/IconoEtiqueta'
import CuerpoEtiquetas, { enMuneco } from '@/components/CuerpoEtiquetas'
import FiltroCuerpo from '@/components/FiltroCuerpo'
import { CARGAS, VOLUMENES, partesMedida, idMedida, type Carga, type Volumen } from '@/lib/medida'
import { EditorLista } from '@/app/entrenamiento/components/BibliotecaTab'
import { EditorTrabajo, EditorAnatomia, useConfigTrabajo, trabajoDe, anatomiaDe, idsAnatomia, trabajoVacio, anatomiaVacia, type TrabajoEj, type AnatomiaEj } from '@/components/TrabajoEjercicio'
import { C, R0, R1, HUECO, polar, quesito } from './geometria'

// Trozo de pantalla sacado de page.tsx tal cual (misma logica, mismos datos):
// el archivo grande se queda con el estado y este solo pinta. Lo que necesita le llega
// por props desde alli.

export default function CuerpoAmasar(p: any) {
  const { vistaArc, setVistaArc, infoDe, irFamilia, famAnt, famSig, vistos, completo, famNombre, QUESITOS, abierto, cargando, d, editor, encima, familiaAnillo, ficha, grupo, grupoEjs, nuevo, params, paso, preview, q, recien, resumen, resumenOn, rev, set, setAbierto, setD, setEncima, setFichaOn, setResumenOn, setRev, verFicha, volarA } = p
  return (<>{cargando ? <div className="muted" style={{ textAlign: 'center', padding: 60 }}>Preparando el barro…</div> : (
        <>
        {/* LA COLUMNA DE LA TANDA SE QUITÓ: junto al anillo de la familia no se sabía qué
            ejercicio era cuál. Para pasar de uno a otro están ‹ Siguiente › abajo, y arriba
            se dice en cuál vas («2 de 3»). */}
        <div className={`am-zona ${abierto || verFicha || (grupo && resumenOn) ? 'am-abierto' : ''}`}
>
          {/* SU FAMILIA, A LA IZQUIERDA, COMO ELEGIR PERSONAJE EN UNA RECREATIVA. Antes iban en
              anillo alrededor del rosco y se recolocaban: no se sabía cuál se había mirado.
              Ahora cada uno tiene SIEMPRE su casilla (por nombre), con su foto y su nombre
              entero; el que está en el rosco va enmarcado, los ya vistos en esta tanda llevan
              «visto» y los que tienen todo hecho, ✓. Tocar uno lo trae al rosco. */}
          {!nuevo && !grupo && familiaAnillo.length > 1 && (
            <div className="am-arcade">
              {/* DE FAMILIA EN FAMILIA (por nombre). */}
              {famNombre && (famAnt || famSig) && (
                <div className="am-famnav">
                  <button type="button" onClick={() => irFamilia(-1)} title={'Familia anterior: ' + famAnt}>‹ {famAnt}</button>
                  <button type="button" onClick={() => irFamilia(1)} title={'Familia siguiente: ' + famSig}>{famSig} ›</button>
                </div>
              )}
              <h3>{famNombre || 'Su familia'} <small>{familiaAnillo.length} · {familiaAnillo.filter((x: any) => vistos.has(x.id)).length} vistos · {familiaAnillo.filter(completo).length} completos</small></h3>
              {/* QUÉ SE VE DE CADA UNO: tocar cambia la información de todas las casillas. */}
              {(() => {
                const V = [['nombre', 'Nombre'], ['trabajo', 'Ejecución e intensidad'], ['anatomia', 'Anatomía ★'], ['medida', 'Cómo se mide'], ['falta', 'Lo que falta']] as const
                const i = Math.max(0, V.findIndex(v => v[0] === vistaArc)), sig = V[(i + 1) % V.length]
                // El mismo botón que el de vistas de la ficha del cliente (.btn-vista): lo que se ve
                // y un puntito por vista, encendido el actual.
                return <div style={{ margin: '-2px 0 10px' }}><button type="button" className="btn-vista" onClick={() => setVistaArc(sig[0])} title="Cambiar lo que se ve">
                  {V[i][1]}
                  <span style={{ display: 'inline-flex', gap: 2, marginLeft: 2 }}>{V.map((_, k) => <i key={k} style={{ width: 4, height: 4, borderRadius: '50%', background: 'currentColor', opacity: k === i ? 1 : .3 }}/>)}</span>
                </button></div>
              })()}
              <div className="am-rej am-velo" key={vistaArc}>
                {familiaAnillo.map((x: any) => {
                  const yo = x.id === params.id, visto = vistos.has(x.id), ok = completo(x)
                  return (
                    <div key={x.id} className={`am-pj ${yo ? 'yo' : ''} ${visto && !yo ? 'visto' : ''}`}
                      onClick={ev => { if (!yo) volarA(ev.currentTarget as HTMLElement, x.id) }}
                      title={yo ? `${x.nombre} · está en el rosco` : x.nombre}>
                      <div style={{ borderRadius: 10, overflow: 'hidden', position: 'relative' }}>
                        <ImagenEjercicio src={yo ? (preview || d.imagen_url) : x.imagen_url} etiquetasEj={yo ? d.etiquetas : x.etiquetas} ejercicioId={x.id} radio={0} fondo="var(--bl)" icono={18} insignias={false}/>
                      </div>
                      <div className="marcas">
                        {yo ? <span style={{ color: '#fff', background: 'var(--n)' }}>AQUÍ</span> : visto ? <span style={{ color: 'var(--gr)' }}>visto</span> : <i/>}
                        {ok ? <span style={{ color: '#fff', background: 'var(--g)' }}>✓</span> : <i/>}
                      </div>
                      <div className="nom" style={{ fontWeight: yo ? 600 : 400 }}>{yo ? (d.nombre || x.nombre) : x.nombre}</div>
                      {vistaArc !== 'nombre' && <div className="chips">
                        {infoDe(x).map((l: any, k: number) => l.raya ? <hr key={k}/>
                          : <span key={k} className={!l.c ? 'sin' : l.borde ? 'borde' : ''} style={!l.c ? undefined : l.borde ? { color: l.c, borderColor: l.c } : { background: l.c }}>{l.t}</span>)}
                      </div>}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <div className="am-rosco">
            <svg viewBox="0 0 600 600" style={{ width: '100%', height: '100%', overflow: 'visible', position: 'relative', zIndex: 2 }}>
              {QUESITOS.map((x: any, i: any) => {
                const a0 = -90 + i * paso + HUECO, a1 = -90 + (i + 1) * paso - HUECO
                const mid = (a0 + a1) / 2 * Math.PI / 180
                const fuera = encima === x.k || abierto === x.k ? 10 : 0
                return (
                  <path key={x.k} className="am-q" d={quesito(a0, a1)}
                    style={{ animationDelay: `${i * 55}ms`, transform: `translate(${Math.cos(mid) * fuera}px, ${Math.sin(mid) * fuera}px)` }}
                    fill={abierto === x.k ? 'var(--g)' : x.rev ? '#FBF1D3' : x.lleno ? 'var(--gl)' : '#fff'} fillOpacity={x.opcional && !x.lleno && abierto !== x.k ? .6 : 1}
                    stroke={x.rev ? '#E3BF5C' : x.lleno ? 'var(--gm)' : 'var(--bd)'} strokeWidth={1.2}
                    onMouseEnter={() => setEncima(x.k)} onMouseLeave={() => setEncima(null)}
                    onClick={() => { setFichaOn(false); setResumenOn(false); setAbierto(abierto === x.k ? null : x.k) }}/>
                )
              })}
            </svg>
            {/* Las etiquetas de cada quesito, en HTML encima del SVG: se maquetan mejor. */}
            {QUESITOS.map((x: any, i: any) => {
              const mid = (-90 + (i + .5) * paso) * Math.PI / 180
              const r = (R0 + R1) / 2 / 600 * 100
              const on = abierto === x.k
              const fuera = encima === x.k || on ? 1.6 : 0
              return (
                <div key={x.k} className="am-et" style={{ left: `${50 + Math.cos(mid) * (r + fuera)}%`, top: `${50 + Math.sin(mid) * (r + fuera)}%`,
                  color: on ? '#fff' : x.rev ? '#8A6410' : x.lleno ? 'var(--gd)' : 'var(--gr)', animationDelay: `${300 + i * 55}ms` }}>
                  <Ic name={x.ic} size={18}/>
                  <div style={{ fontSize: 12, marginTop: 2, lineHeight: 1.15 }}>{x.t}</div>
                  <div style={{ fontSize: 9.5, opacity: .75, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.sub}</div>
                </div>
              )
            })}
            {/* LA PELLA: su foto o la figura de sus músculos, que cambia con las etiquetas. */}
            <div className={`am-centro ${recien ? 'am-late' : ''}`}>
              {grupo ? (
                // Hasta cuatro de los elegidos en mosaico, y cuántos son.
                <div style={{ position: 'relative', width: '100%', height: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr' }}>
                  {grupoEjs.slice(0, 4).map((e: any, i: any) => (
                    <div key={e.id} style={{ position: 'relative', overflow: 'hidden',
                      gridColumn: (grupoEjs.length === 3 && i === 2) || grupoEjs.length === 1 ? '1 / 3' : undefined,
                      gridRow: grupoEjs.length <= 2 ? '1 / 3' : undefined }}>
                      <ImagenEjercicio src={e.imagen_url} etiquetasEj={e.etiquetas} ejercicioId={e.id} relleno radio={0} fondo="var(--bl)" icono={26}/>
                    </div>
                  ))}
                  <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', background: '#fff', borderRadius: 99,
                    padding: '8px 16px', fontSize: 20, color: 'var(--gd)', boxShadow: '0 4px 16px rgba(38,40,37,.18)' }}>{grupoEjs.length}</div>
                </div>
              ) : <ImagenEjercicio src={preview || d.imagen_url} etiquetasEj={d.etiquetas} ejercicioId={nuevo || grupo ? null : params.id} relleno radio={0} fondo="#fff" icono={60}/>}
            </div>
          </div>

          {q && (
            <div key={q.k} className="am-panel" style={q.k === 'etiquetas' ? { width: 'min(720px, 56vw)' } : undefined}>
              {/* La cabecera con "Hecho" se queda pegada arriba: con muchas etiquetas el
                  panel hace scroll y había que volver a subir para cerrarlo. */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, position: 'sticky', top: -18, zIndex: 3,
                background: '#fff', margin: '-18px -20px 12px', padding: '14px 20px 10px', borderRadius: '20px 20px 0 0',
                boxShadow: '0 6px 10px -8px rgba(38,40,37,.18)' }}>
                <span style={{ color: 'var(--g)', lineHeight: 0 }}><Ic name={q.ic} size={18}/></span>
                <span style={{ flex: 1, fontSize: 15 }}>{q.t}</span>
                <button className="btn btn-p btn-sm" onClick={() => setAbierto(null)}>Hecho</button>
              </div>
              {rev(q.k) && (
                <div style={{ background: '#FBF1D3', borderRadius: 14, padding: '10px 12px', marginBottom: 12, fontSize: 12.5, color: '#6E5010' }}>
                  {q.k === 'trabajo' && !d.portada_id ? 'Es una propuesta automática.' : 'Viene copiado del ejercicio del que salió.'} Cambia lo que no valga, o:
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button className="btn btn-p btn-sm" onClick={() => set('por_revisar', d.por_revisar.filter((x: any) => x !== q.k))}>Sí, vale todo</button>
                    <button className="btn btn-t btn-sm" onClick={() => q.k === 'trabajo'
                      ? setD((p: any) => ({ ...p, trabajo: trabajoVacio(), anatomia: anatomiaVacia(), por_revisar: p.por_revisar.filter((x: any) => x !== 'trabajo') }))
                      : setRev(q.k === 'ejecucion' ? 'items_ejecucion' : 'feedbacks', q.k, [])}>Empezar de cero</button>
                  </div>
                </div>
              )}
              {editor(q.k)}
            </div>
          )}
          {verFicha && ficha()}
          {grupo && resumenOn && !abierto && resumen()}
        </div>
        </>
      )}</>)
}
