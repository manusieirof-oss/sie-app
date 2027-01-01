'use client'
import { useEffect, useRef, useState } from 'react'
import Carta from './Carta'
import { type Cromo, type Sello } from './cromos'
import { FUERZAS, EJECUCIONES } from './cromosFondo'
import { type Carta_ } from './SobreAnimado'

/* CÓMO FUNCIONA EL ÁLBUM (Manu, 1 ene): sale la primera vez que entra y se vuelve a ver con
   el «?» de arriba. En cinco pasos, con cromos de verdad: cómo se consiguen, los colores según
   las veces, el brillo, el fondo (tipo de fuerza) y el borde de la foto (ejecución). */
const CLAVE = 'capp_guia_album'
export const guiaVista = () => { try { return !!localStorage.getItem(CLAVE) } catch { return true } }

export default function GuiaAlbum({ base, sello, onCerrar, onDemo, soloDemo }: { base?: Cromo, sello?: Sello, onCerrar: () => void, onDemo?: (cartas: Carta_[]) => void, soloDemo?: boolean }) {
  const [paso, setPaso] = useState(0)
  const c = (o: Partial<Cromo>): Cromo => ({
    id: 'guia', nombre: base?.nombre || 'Sentadilla búlgara', imagen: base?.imagen || null, zona: base?.zona || 'Tren inferior',
    veces: 1, vistas: 1, primera: null, ultima: null, peso_max: null, reps_max: null, seg_max: null, metros_max: null,
    brilla: false, favorito: false, numero: base?.numero ?? 7, ...o,
  })
  const cerrar = () => { try { localStorage.setItem(CLAVE, '1') } catch {}; onCerrar() }
  const NIV: [string, Partial<Cromo>][] = [['Por conseguir', { veces: 0, vistas: 0 }], ['1 vez', { vistas: 1 }], ['2 veces', { vistas: 2 }],
    ['5 veces', { vistas: 5 }], ['10 veces', { vistas: 10 }], ['20 veces', { vistas: 20 }]]
  const pasos: { t: string, p: string, cartas: [string, Cromo][] }[] = [
    { t: 'Tu álbum', p: 'Cada ejercicio que haces bien en clase es un cromo. Te llegan en el sobre de cada miércoles.',
      cartas: [['', c({ vistas: 2 })], ['', c({ vistas: 5, numero: (base?.numero ?? 7) + 1 })], ['', c({ veces: 0, vistas: 0, numero: (base?.numero ?? 7) + 2 })]] },
    { t: 'Su color, según las veces', p: 'Cuantas más veces lo haces, mejor metal: sin color, bronce, plata, oro y diamante.',
      cartas: NIV.map(([n, o]) => [n, c(o)]) },
    { t: 'Brilla cuando mejoras', p: 'Si subes peso, repeticiones o tiempo, tu cromo brilla. Con el corazón lo guardas en favoritos.',
      cartas: [['Normal', c({ vistas: 10 })], ['Brilla', c({ vistas: 10, brilla: true })], ['Favorito', c({ vistas: 10, brilla: true, favorito: true })]] },
    { t: 'El fondo: cómo lo entrenas', p: 'El fondo cambia según el tipo de fuerza que más haces con ese ejercicio.',
      cartas: FUERZAS.map(f => [f.nombre, c({ vistas: 5, fuerzas: { [f.id]: 1 } })]) },
    { t: 'El borde de la foto', p: 'El borde de la foto cambia según cómo lo haces: concéntrico, excéntrico, explosivo, isométrico o pliométrico.',
      cartas: Object.entries(EJECUCIONES).map(([k, n]) => [n, c({ vistas: 10, fuerzas: { hiper: 1 }, ejecuciones: { [k]: 1 } })]) },
  ]
  // UN SOBRE DE PRUEBA para ver la animación con todos los tipos de cromo (no guarda nada).
  const demo: Carta_[] = [
    { cromo: c({ vistas: 10, brilla: true, fuerzas: { fmax: 1 }, ejecuciones: { explosivo: 1 } }), veces_antes: 1, vistas_antes: 9, brillaba: false },
    { cromo: c({ vistas: 20, brilla: true, fuerzas: { aguante: 1 }, ejecuciones: { iso: 1 }, numero: (base?.numero ?? 7) + 1 }), veces_antes: 1, vistas_antes: 19, brillaba: true },
    { cromo: c({ vistas: 5, fuerzas: { fuerza: 1 }, ejecuciones: { plio: 1 }, numero: (base?.numero ?? 7) + 2 }), veces_antes: 1, vistas_antes: 4, brillaba: false },
    { cromo: c({ vistas: 2, fuerzas: { hiper: 1 }, ejecuciones: { exc: 1 }, numero: (base?.numero ?? 7) + 3 }), veces_antes: 0, vistas_antes: 0, brillaba: false },
    { cromo: c({ vistas: 1, fuerzas: { fres: 1 }, ejecuciones: { con: 1 }, numero: (base?.numero ?? 7) + 4 }), veces_antes: 0, vistas_antes: 0, brillaba: false },
  ]
  // Desde «Probar» del próximo sobre: solo el sobre de prueba, sin la guía.
  const yaDemo = useRef(false)
  useEffect(() => { if (soloDemo && onDemo && !yaDemo.current) { yaDemo.current = true; onDemo(demo) } })
  if (soloDemo) return null
  const a = pasos[paso], ultimo = paso === pasos.length - 1
  return <div className="capp-guia-velo" role="dialog" aria-label="Cómo funciona el álbum">
    <div className="capp-guia" key={paso}>
      <button type="button" className="x" onClick={cerrar} aria-label="Cerrar">✕</button>
      <small className="cuenta">{paso + 1} de {pasos.length}</small>
      <h2>{a.t}</h2>
      <p>{a.p}</p>
      <div className={`cartas n${a.cartas.length}`}>{a.cartas.map(([n, cr], k) => <div key={k} className="cg" style={{ animationDelay: `${k * .07}s` }}>
        <Carta c={cr} sello={sello}/>{n && <small>{n}</small>}</div>)}</div>
      {ultimo && onDemo && <button type="button" className="capp-guia-demo" onClick={() => { cerrar(); onDemo(demo) }}>Ver cómo se abre un sobre (de prueba)</button>}
      <div className="pie">
        <div className="puntos">{pasos.map((_, k) => <i key={k} className={k === paso ? 'on' : ''}/>)}</div>
        {paso > 0 && <button type="button" className="capp-boton secundario" onClick={() => setPaso(paso - 1)}>Atrás</button>}
        <button type="button" className="capp-boton" onClick={() => ultimo ? cerrar() : setPaso(paso + 1)}>{ultimo ? '¡A coleccionar!' : 'Siguiente'}</button>
      </div>
    </div>
  </div>
}
