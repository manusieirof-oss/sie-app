import * as THREE from 'three'
import type { Angulos, Animacion, Clave, Pose, Prop } from './tipos'

/**
 * EL VISOR 3D DE EJERCICIOS (sin React: el componente lo envuelve).
 *
 * El cuerpo es el del mapa corporal con esqueleto: `/anim/cuerpo-rig.json` trae la
 * malla, los huesos en las articulaciones y, por vértice, el peso de cada hueso y a
 * qué músculo pertenece (para encenderlo). Se genera fuera de la app (scripts de
 * modelado); aquí sólo se lee.
 *
 * Cada fotograma: pose interpolada entre claves → se coloca la raíz (cadera) para
 * que los apoyos no resbalen → cámara → render. La colocación de la raíz se calcula
 * una vez por animación (prepara) y luego sólo se interpola: así cuesta lo mismo una
 * sentadilla que una zancada con paso.
 */

export type Acabado = 'corporativo' | 'blanco' | 'cristal'
export type Vista = 'giro' | 'lado' | 'frente' | 'arriba'

export interface Rig {
  pos: string, nor: string, idx: string, si: string, sw: string, mid: string, mm: string
  musculos: string[]
  huesos: { n: string, p: number, x: [number, number, number] }[]
}

let rigCache: Promise<Rig> | null = null
// Exportados: el mapa de calor (mapaCalor.ts) usa el mismo cuerpo.
export const cargaRig = (): Promise<Rig> => (rigCache ||= fetch('/anim/cuerpo-rig.json').then(r => { if (!r.ok) throw new Error('No se pudo cargar el cuerpo 3D'); return r.json() as Promise<Rig> }))

export const dec = <T>(b: string, T: { new(buf: ArrayBuffer): T }) => {
  const s = atob(b), u = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return new T(u.buffer)
}
const rad = THREE.MathUtils.degToRad
const ez = (x: number) => x * x * (3 - 2 * x)
const VERDE = new THREE.Color('#5A969E')

/**
 * MOVIMIENTO REDONDO (Manu, 27 dic). Antes se iba de clave a clave con un «suavizado» que
 * frenaba a cero en CADA clave: la figura se paraba en cada postura intermedia y se veía a
 * trompicones. Ahora cada ángulo sigue una curva cúbica monótona (PCHIP) que PASA por las
 * claves sin pararse: solo frena donde el movimiento cambia de sentido (abajo del todo en la
 * sentadilla) o en una pausa (dos claves iguales), como un cuerpo de verdad. Y nunca se pasa
 * de la postura marcada (sin rebotes raros), porque es monótona entre clave y clave.
 * Si la repetición acaba como empieza, la curva enlaza el final con el principio sin parón.
 */
type Curvas = { nombres: string[], y: Record<string, number[][]>, m: Record<string, number[][]> }
const curvasCache = new WeakMap<Clave[], Curvas>()
function curvas(claves: Clave[]): Curvas {
  const ya = curvasCache.get(claves); if (ya) return ya
  const n = claves.length, T = claves.map(c => c.t)
  const nombres = Array.from(new Set(claves.flatMap(c => Object.keys(c.p))))
  const y: Curvas['y'] = {}, m: Curvas['m'] = {}
  // ¿Cierra en bucle? (la última clave es la primera, al final de la repetición)
  const igual = (pa: Pose, pb: Pose) => nombres.every(k => [0, 1, 2].every(c => Math.abs((pa[k]?.[c] || 0) - (pb[k]?.[c] || 0)) < 0.5))
  const bucle = n > 2 && T[0] <= 0.001 && T[n - 1] >= 0.999 && igual(claves[0].p, claves[n - 1].p)
  for (const k of nombres) {
    y[k] = [0, 1, 2].map(c => claves.map(cl => cl.p[k]?.[c] || 0))
    m[k] = y[k].map(v => {
      const h = T.slice(0, -1).map((t, i) => (T[i + 1] - t) || 1e-6)
      const d = h.map((hi, i) => (v[i + 1] - v[i]) / hi)
      const pend = (dA: number, dB: number, hA: number, hB: number) => {
        if (dA * dB <= 0) return 0
        const w1 = 2 * hB + hA, w2 = hB + 2 * hA
        return (w1 + w2) / (w1 / dA + w2 / dB)
      }
      const out = new Array(n).fill(0)
      for (let i = 1; i < n - 1; i++) out[i] = pend(d[i - 1], d[i], h[i - 1], h[i])
      if (bucle) { out[0] = pend(d[n - 2], d[0], h[n - 2], h[0]); out[n - 1] = out[0] }
      return out
    })
  }
  const r = { nombres, y, m }; curvasCache.set(claves, r); return r
}

/** Pose en el instante u (0–1) de la repetición, y el texto de fase vigente. */
export function poseEn(claves: Clave[], u: number): { p: Pose, fase: string } {
  let i = 0
  while (i < claves.length - 2 && u >= claves[i + 1].t) i++
  const a = claves[i], b = claves[i + 1] || a
  const p: Pose = {}
  if (b === a) {
    Object.keys(a.p).forEach(n => { p[n] = [...a.p[n]] as Angulos })
  } else {
    const h = (b.t - a.t) || 1e-6
    const s = Math.min(1, Math.max(0, (u - a.t) / h)), s2 = s * s, s3 = s2 * s
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2
    const C = curvas(claves)
    for (const n of C.nombres) {
      const Y = C.y[n], M = C.m[n]
      p[n] = [0, 1, 2].map(c => h00 * Y[c][i] + h10 * h * M[c][i] + h01 * Y[c][i + 1] + h11 * h * M[c][i + 1]) as Angulos
    }
  }
  // La fase sigue siendo la última que se escribió (las claves de pausa no la repiten).
  let fase = ''
  for (let j = 0; j <= i; j++) if (claves[j].fase) fase = claves[j].fase!
  return { p, fase }
}

export interface Visor {
  poner(anim: Animacion): void
  acabado(a: Acabado): void
  vista(v: Vista): void
  pausa(on: boolean): void
  velocidad(v: number): void
  soloMusculo(id: string | null): void
  /** Tocar el muñeco: avisa del hueso, el músculo y la altura de lo tocado (null = apagado). */
  elegir(cb: ((h: { hueso: string, musculo: string | null, x: number, y: number, z: number }) => void) | null): void
  /** Músculos encendidos fijos (sin parpadeo), en vez de los del ejercicio (null = los del ejercicio). */
  resaltar(ids: string[] | null): void
  ir(u: number): void                                // se para en ese punto de la repetición (0–1)
  /** Foto fija de la animación en el punto u (0–1), vista de tres cuartos. Devuelve un PNG
      (data URL, con fondo transparente). Para las miniaturas: un solo visor saca todas. */
  foto(anim: Animacion, u?: number): string
  /** El logo del centro pintado en el suelo del estudio (null = sin logo). */
  logo(url: string | null): void
  destruir(): void
}

export async function crearVisor(el: HTMLElement, eventos: { fase?: (t: string) => void, rep?: (n: number) => void, progreso?: (u: number) => void } = {}): Promise<Visor> {
  const RIG = await cargaRig()
  const W = () => el.clientWidth, H = () => el.clientHeight
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2)); r.setSize(W(), H(), false)
  r.domElement.style.cssText = 'display:block;width:100%;height:100%'
  el.prepend(r.domElement)
  const escena = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(30, W() / H(), 1, 2000)

  // ── Cuerpo con esqueleto ──
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(dec(RIG.pos, Float32Array), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(dec(RIG.nor, Float32Array), 3))
  geo.setIndex(new THREE.BufferAttribute(dec(RIG.idx, Uint16Array), 1))
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(dec(RIG.si, Uint16Array), 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(dec(RIG.sw, Float32Array), 4))
  geo.setAttribute('mid', new THREE.BufferAttribute(dec(RIG.mid, Float32Array), 1))
  geo.setAttribute('mm', new THREE.BufferAttribute(dec(RIG.mm, Float32Array), 1))
  const NM = RIG.musculos.length
  const uM = { value: new Array(NM).fill(0) }
  // Huesos encendidos (para zonas sin músculo en el modelo: pies, manos…). 'h:pieD' en resaltar().
  const uH = { value: new Array(RIG.huesos.length).fill(0) }
  const huesos = RIG.huesos.map(h => { const b = new THREE.Bone(); b.name = h.n; return b })
  const H0: Record<string, THREE.Vector3> = {}
  RIG.huesos.forEach((h, i) => {
    const b = huesos[i], p = h.p >= 0 ? RIG.huesos[h.p].x : [0, 0, 0]
    b.position.set(h.x[0] - p[0], h.x[1] - p[1], h.x[2] - p[2]); H0[h.n] = b.position.clone()
    if (h.p >= 0) huesos[h.p].add(b)
  })
  const hueso: Record<string, THREE.Bone> = Object.fromEntries(huesos.map(b => [b.name, b]))
  const raiz = hueso.cadera
  // Músculos: cada vértice sabe de qué músculo es; el shader lo enciende con uM.
  const VERT = `#include <common>
    #include <skinning_pars_vertex>
    attribute float mid; attribute float mm;
    uniform float uM[${NM}]; uniform float uH[${RIG.huesos.length}];
    varying vec3 vN; varying vec3 vV; varying float vAct;
    void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 mv = modelViewMatrix*vec4(transformed,1.);
      vN = normalize(normalMatrix*objectNormal); vV = normalize(-mv.xyz);
      vAct = max(uM[int(mid + .5)] * mm, uH[int(skinIndex.x + .5)] * skinWeight.x + uH[int(skinIndex.y + .5)] * skinWeight.y + uH[int(skinIndex.z + .5)] * skinWeight.z + uH[int(skinIndex.w + .5)] * skinWeight.w);
      gl_Position = projectionMatrix*mv; }`
  /* La zona que trabaja, en el mismo amarillo que las ilustraciones de los ejercicios (Manu,
     27 dic). Antes era un naranja rojizo. Se pasa a sRGB como el color plano: el shader no
     convierte la salida. */
  const ACT = new THREE.Color('#D4A24E').convertLinearToSRGB()
  /* `plano` (0–1): cuánto se aplana la luz. Con 1 el cuerpo es casi una silueta de un
     solo color, como los muñecos de las posturas (public/postura/*.svg); con 0, el
     modelado de siempre. */
  const solido = (color: string, plano = 0) => new THREE.ShaderMaterial({
    /* Con `plano`, el color se pasa tal cual (sRGB): el shader no convierte el color de
       salida y three guarda los colores en lineal, así que #5A969E salía casi negro. */
    uniforms: { uM, uH, base: { value: plano ? new THREE.Color(color).convertLinearToSRGB() : new THREE.Color(color) }, act: { value: ACT }, plano: { value: plano } },
    vertexShader: VERT,
    fragmentShader: `uniform vec3 base; uniform vec3 act; uniform float plano; varying vec3 vN; varying vec3 vV; varying float vAct;
      void main(){ vec3 n = normalize(vN), v = normalize(vV);
        vec3 l1 = normalize(vec3(-.5,.8,.6)), l2 = normalize(vec3(.7,.2,.4));
        float d = max(dot(n,l1),0.)*.5 + max(dot(n,l2),0.)*.2 + .44 + .06*n.y;
        d = mix(d, .93 + .07*max(dot(n,l1),0.), plano);
        float rim = pow(1.-max(dot(n,v),0.), 3.) * (1.-plano);
        vec3 c = mix(base, act, clamp(vAct,0.,1.)*.9);
        c = c*d + rim*vec3(.12,.2,.2)*(1.-vAct) + act*vAct*.35;
        float spec = pow(max(dot(reflect(-l1,n),v),0.), 24.)*.12;
        gl_FragColor = vec4(c + spec, 1.); }`,
  })
  const cristal = (lado: THREE.Side, a0: number, a1: number) => new THREE.ShaderMaterial({
    uniforms: { uM, uH, c: { value: VERDE }, act: { value: ACT }, a0: { value: a0 }, a1: { value: a1 } },
    vertexShader: VERT,
    fragmentShader: `uniform vec3 c; uniform vec3 act; uniform float a0; uniform float a1; varying vec3 vN; varying vec3 vV; varying float vAct;
      void main(){ vec3 n = normalize(vN);
        float f = pow(1.0-abs(dot(n,normalize(vV))), 2.2);
        float luz = 0.88 + 0.12*n.y;
        vec3 col = mix(mix(c*1.15, c*0.8, f)*luz, act, clamp(vAct,0.,1.)*.8);
        gl_FragColor = vec4(col, max(mix(a0,a1,f), vAct*.75)); }`,
    transparent: true, depthWrite: false, side: lado,
  })
  // El verde de los muñecos de las posturas, casi plano: que la animación y la foto de
  // postura se vean de la misma familia.
  const MAT = { corporativo: solido('#5A969E', .8), blanco: solido('#F3F5F4'), cristal: cristal(THREE.FrontSide, .2, .92) }
  const dentro = new THREE.SkinnedMesh(geo, cristal(THREE.BackSide, .06, .25))
  const fuera = new THREE.SkinnedMesh(geo, MAT.corporativo)
  // El esqueleto cuelga de su propio grupo: si colgara de una malla oculta, lo que
  // lleva en las manos desaparecería con ella.
  const esq = new THREE.Group(); esq.add(raiz); escena.add(esq, dentro, fuera)
  esq.updateMatrixWorld(true)
  const esqueleto = new THREE.Skeleton(huesos)
  dentro.bind(esqueleto); fuera.bind(esqueleto)
  dentro.frustumCulled = fuera.frustumCulled = false
  dentro.visible = false

  // ── Suelo ──
  const aro = new THREE.Mesh(new THREE.RingGeometry(14, 14.8, 64), new THREE.MeshBasicMaterial({ color: 0xD9D6CC, transparent: true, opacity: .9, depthWrite: false }))
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshBasicMaterial({ color: 0xD9D6CC, transparent: true, opacity: .45, depthWrite: false }))
  aro.rotation.x = sombra.rotation.x = -Math.PI / 2; escena.add(aro, sombra)
  const esterilla = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xD9D6CC, depthWrite: false }))
  esterilla.rotation.x = -Math.PI / 2; esterilla.position.y = .05; escena.add(esterilla)

  /* ── ESTUDIO BLANCO PERLA (como el taller de un juego de coches): un suelo claro que
     se funde con el fondo, con un brillo suave bajo la figura, y el logo del centro
     pintado en el suelo detrás. El fondo es el de la caja (CSS): blanco perla. */
  const brilloTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256
    const g = cv.getContext('2d')!, gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(.45, 'rgba(250,249,246,0.6)'); gr.addColorStop(1, 'rgba(244,243,239,0)')
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256)
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t
  })()
  const brillo = new THREE.Mesh(new THREE.CircleGeometry(95, 64), new THREE.MeshBasicMaterial({ map: brilloTex, transparent: true, depthWrite: false }))
  brillo.rotation.x = -Math.PI / 2; brillo.position.y = .01; brillo.renderOrder = -1; escena.add(brillo)
  let logoMesh: THREE.Mesh | null = null
  const centro = new THREE.Vector3()
  function colocaLogo() { if (logoMesh) logoMesh.position.set(centro.x, .03, centro.z - 32) }

  // ── Props ── Banco, cajón, pared y esterilla en el beige de las posturas; las pesas en gris.
  const mGris = new THREE.MeshLambertMaterial({ color: 0x6E7471 }), mMadera = new THREE.MeshLambertMaterial({ color: 0xD9D6CC })
  // Todo el material en gris (como se ve el resto); el fitball y las pelotas, gris translúcido.
  const mGrisT = new THREE.MeshLambertMaterial({ color: 0x8A908D, transparent: true, opacity: .55, depthWrite: false })
  const mTapiz = new THREE.MeshLambertMaterial({ color: 0xCFCBBF }), mPared = new THREE.MeshLambertMaterial({ color: 0xE4E1D8, transparent: true, opacity: .45, depthWrite: false })  // casi de cristal: si queda entre la cámara y el muñeco, se le sigue viendo
  const sol = new THREE.DirectionalLight(0xffffff, 1.2); sol.position.set(-40, 90, 60)
  escena.add(new THREE.HemisphereLight(0xffffff, 0xcfd8d6, 1.6), sol)
  const mPad = new THREE.MeshLambertMaterial({ color: 0x4E5452 })
  /** EL ARMAZÓN DE UNA MÁQUINA (fijo en el suelo, bajo la cadera). La persona mira a +z;
      `s` = altura del asiento (o del apoyo) que pide su postura. Piezas sencillas:
      base, columna, asiento, respaldo, torres detrás y la columna de pesas a un lado. */
  function hazMaquina(modelo: string, s: number): THREE.Object3D {
    const g = new THREE.Group()
    const caja = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0) => { const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); c.position.set(x, y, z); c.rotation.x = rx; g.add(c); return c }
    const cil = (r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), m); c.position.set(x, y, z); g.add(c); return c }
    const torres = (z = -34, alto = 175) => { [-1, 1].forEach(k => caja(6, alto, 6, mGris, k * 27, alto / 2, z)); caja(60, 6, 6, mGris, 0, alto, z) }
    const pesas = (x = 46, z = -26) => { caja(18, 64, 12, mPad, x, 34, z); cil(.8, 150, mGris, x - 5, 75, z); cil(.8, 150, mGris, x + 5, 75, z); caja(24, 4, 18, mGris, x, 2, z); caja(24, 4, 18, mGris, x, 150, z) }
    const asiento = (atras = -14, inclina = -8) => {
      caja(56, 3, 72, mGris, 0, 1.5, -6)
      caja(7, Math.max(1, s - 4), 7, mGris, 0, (s - 4) / 2, 4)
      caja(40, 6, 40, mPad, 0, s - 3, 6)
      const r = new THREE.Group(); r.position.set(0, s, atras); r.rotation.x = THREE.MathUtils.degToRad(inclina); g.add(r)
      const re = new THREE.Mesh(new THREE.BoxGeometry(38, 48, 6), mPad); re.position.y = 26; r.add(re)
    }
    switch (modelo) {
      case 'extension': asiento(-16, -12); torres(); pesas(); caja(6, 26, 6, mGris, 24, s - 13, 22); break
      case 'curl_sentado': asiento(-16, -14); torres(); pesas(); caja(40, 6, 14, mPad, 0, s + 17, 26); caja(6, 22, 6, mGris, 24, s + 6, 26); break
      case 'remo': asiento(-40, 0); torres(-50); pesas(46, -40); caja(30, 30, 6, mGrisT, 0, s + 32, 26); caja(5, s + 18, 5, mGris, 0, (s + 18) / 2, 32); break
      case 'talones_sentado': asiento(-60, 0); caja(40, 6, 16, mPad, 0, s + 18, 30); caja(6, s + 15, 6, mGris, 24, (s + 15) / 2, 30); caja(46, 6, 26, mGris, 0, 3, 46); break
      case 'tumbado': caja(40, 7, 120, mPad, 0, s - 3.5, 0); caja(8, s - 7, 8, mGris, 0, (s - 7) / 2, -30); caja(8, s - 7, 8, mGris, 0, (s - 7) / 2, 30); caja(50, 3, 90, mGris, 0, 1.5, 0); torres(-70); pesas(46, -60); break
      // PRENSA: asiento reclinado y dos raíles a 45° hacia delante y arriba (la plataforma va con los pies).
      case 'prensa': {
        caja(70, 4, 190, mGris, 0, 2, 50)
        caja(40, 6, 44, mPad, 0, s - 3, 0); caja(8, s - 6, 8, mGris, 0, (s - 6) / 2, 0)
        const r = new THREE.Group(); r.position.set(0, s, -10); r.rotation.x = THREE.MathUtils.degToRad(-52); g.add(r)
        const re = new THREE.Mesh(new THREE.BoxGeometry(38, 56, 6), mPad); re.position.y = 28; r.add(re)
        ;[-1, 1].forEach(k => { caja(5, 5, 160, mGris, k * 30, s + 12, 74, THREE.MathUtils.degToRad(45)); caja(6, s + 68, 6, mGris, k * 30, (s + 68) / 2, 130) })
        break
      }
      // HACK: respaldo inclinado y hombreras sobre raíles; la base inclinada bajo los pies.
      case 'prensa_h': {
        caja(70, 4, 170, mGris, 0, 2, 50)
        caja(40, 6, 44, mPad, 0, s - 3, 0); caja(8, s - 6, 8, mGris, 0, (s - 6) / 2, 0)
        const r = new THREE.Group(); r.position.set(0, s, -10); r.rotation.x = THREE.MathUtils.degToRad(-22); g.add(r)
        const re = new THREE.Mesh(new THREE.BoxGeometry(38, 56, 6), mPad); re.position.y = 28; r.add(re)
        ;[-1, 1].forEach(k => { caja(5, 5, 120, mGris, k * 30, s + 8, 80); caja(6, s + 10, 6, mGris, k * 30, (s + 10) / 2, 138) })
        break
      }
      case 'hack': {
        caja(70, 4, 150, mGris, 0, 2, -10)
        ;[-1, 1].forEach(k => { const b = caja(5, 200, 5, mGris, k * 30, 95, -40, THREE.MathUtils.degToRad(-20)); b.position.z = -45 })
        const r = new THREE.Group(); r.position.set(0, s * .2, -22); r.rotation.x = THREE.MathUtils.degToRad(-14); g.add(r)
        const re = new THREE.Mesh(new THREE.BoxGeometry(38, 80, 7), mGrisT); re.position.y = s; r.add(re)
        caja(56, 4, 40, mGris, 0, 4, 12, THREE.MathUtils.degToRad(12))
        break
      }
      // PARALELAS (fondos) y MÁQUINA DE DOMINADAS ASISTIDAS: barras fijas a la altura de las manos.
      case 'paralelas': [-1, 1].forEach(k => { caja(5, 5, 60, mGris, k * 25, 97, 6); caja(5, 97, 5, mGris, k * 25, 48, 34); caja(5, 97, 5, mGris, k * 25, 48, -22) }); caja(60, 3, 70, mGris, 0, 1.5, 6); break
      case 'dominadas': [-1, 1].forEach(k => caja(6, 205, 6, mGris, k * 34, 102, -16)); caja(80, 5, 5, mGris, 0, 200, 0); caja(74, 4, 36, mGris, 0, 2, -6); torres(-34, 205); pesas(52, -26); break
      case 'prensa_v': caja(46, 8, 120, mPad, 0, 4, -20); [-1, 1].forEach(k => caja(5, 170, 5, mGris, k * 32, 85, 26)); caja(70, 4, 40, mGris, 0, 2, 26); break
      case 'curl_pie': caja(50, 3, 50, mGris, 0, 1.5, 0); caja(6, 70, 6, mGris, 0, 35, 22); caja(30, 14, 6, mPad, 0, 62, 18); caja(36, 6, 14, mPad, 0, 100, 18); torres(-30, 150); pesas(40, -26); break
      case 'rack': [-1, 1].forEach(k => { caja(6, 200, 6, mGris, k * 62, 100, -10); caja(6, 200, 6, mGris, k * 62, 100, 30); caja(4, 4, 46, mGris, k * 62, 52, 10) }); caja(130, 3, 60, mGris, 0, 1.5, 10); break
      // CARDIO
      case 'cinta': caja(64, 12, 160, mPad, 0, 6, 10); [-1, 1].forEach(k => caja(4, 110, 4, mGris, k * 28, 55, 82)); caja(62, 6, 16, mGris, 0, 112, 82); break
      case 'bici': caja(50, 4, 90, mGris, 0, 2, 0); caja(5, s, 5, mGris, 0, s / 2, -6); caja(22, 5, 26, mPad, 0, s, -6); caja(5, s + 30, 5, mGris, 0, (s + 30) / 2, 40); caja(50, 4, 6, mGris, 0, s + 30, 44); cil(16, 8, mGrisT, 0, 26, 30).rotation.z = Math.PI / 2; break
      case 'eliptica': caja(50, 6, 150, mGris, 0, 3, 0); caja(6, 150, 6, mGris, 0, 75, 60); cil(18, 10, mGrisT, 0, 30, 70).rotation.z = Math.PI / 2; break
      case 'remo_ergo': caja(10, 6, 220, mGris, 0, 22, 40); [-80, 140].forEach(z => caja(40, 22, 6, mGris, 0, 11, z)); caja(30, 6, 30, mPad, 0, s, 0); cil(22, 14, mGrisT, 0, 40, 150).rotation.z = Math.PI / 2; caja(40, 4, 30, mGris, 0, 30, 105); break
      case 'escaladora': caja(70, 4, 80, mGris, 0, 2, 0); caja(56, 8, 30, mPad, 0, 6, 4); [-1, 1].forEach(k => { caja(4, 120, 4, mGris, k * 32, 60, 0); caja(4, 4, 40, mGris, k * 32, 118, 14) }); break
      // CURL SCOTT: asiento y el atril inclinado delante donde se apoyan los brazos.
      case 'scott': caja(50, 3, 60, mGris, 0, 1.5, 0); caja(6, s, 6, mGris, 0, s / 2, -4); caja(34, 5, 30, mPad, 0, s, -4); caja(6, s + 26, 6, mGris, 0, (s + 26) / 2, 26); caja(36, 4, 22, mPad, 0, s + 26, 26, THREE.MathUtils.degToRad(40)); break
      // BANCO ROMANO: a 45° (apoyo de cadera inclinado y pies abajo) o a 90° (horizontal).
      case 'romano45': caja(50, 3, 100, mGris, 0, 1.5, 0); caja(30, 6, 26, mPad, 0, s, 10, THREE.MathUtils.degToRad(-45)); caja(6, s, 6, mGris, 0, s / 2, 12); caja(40, 5, 8, mPad, 0, 18, -26); break
      case 'romano90': caja(50, 3, 120, mGris, 0, 1.5, -10); caja(34, 6, 40, mPad, 0, s, -6); caja(6, s, 6, mGris, 0, s / 2, -10); caja(40, 6, 8, mPad, 0, s - 2, -56); break
      case 'talones_pie': torres(-30, 190); pesas(46, -26); caja(56, 6, 30, mGris, 0, 3, 8); caja(56, 5, 8, mPad, 0, s, -6); break
      case 'multipower': [-1, 1].forEach(k => { caja(6, 215, 6, mGris, k * 62, 107, 0); caja(6, 4, 70, mGris, k * 62, 2, 0) }); caja(130, 6, 6, mGris, 0, 215, 0); break
      default: asiento(); torres(); pesas()
    }
    return g
  }
  function hazProp(p: Prop): THREE.Object3D {
    const g = new THREE.Group()
    const cil = (r: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), m)
    const caja = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    switch (p.tipo) {
      case 'mancuerna': { const b = cil(.55, 8, mGris); b.rotation.x = Math.PI / 2; g.add(b); [-1, 1].forEach(s => { const d = cil(2.3, 1.6, mGris); d.rotation.x = Math.PI / 2; d.position.z = s * 3.6; g.add(d) }); g.position.set(0, -3.6, 1.2); break }
      case 'kettlebell': { const b = new THREE.Mesh(new THREE.SphereGeometry(4.2, 20, 14), mGris); b.position.y = -4; g.add(b); const a = new THREE.Mesh(new THREE.TorusGeometry(2.4, .6, 8, 20, Math.PI), mGris); a.position.y = -.5; g.add(a); break }
      case 'disco': { const d = cil(6, 1.6, mGris); d.rotation.x = Math.PI / 2; g.add(d); break }
      case 'barra': { const b = cil(.6, 100, mGris); b.rotation.z = Math.PI / 2; g.add(b); [-1, 1].forEach(s => { const d = cil(9, 2.2, mGris); d.rotation.z = Math.PI / 2; d.position.x = s * 42; g.add(d) }); break }
      case 'banco': { const t = caja(14, 3, 60, mTapiz); t.position.y = -1.5; g.add(t); const pa = caja(10, 19, 8, mGris); pa.position.set(0, -12, 0); g.add(pa); const pb = caja(12, 1, 40, mGris); pb.position.y = -22; g.add(pb); break }
      case 'cajon': { const h = p.alto || 22, w = p.ancho || 36; const c = caja(w, h, 28, mMadera); c.position.y = -h / 2; g.add(c); break }
      case 'silla': { const s = caja(22, 2.5, 22, mMadera); s.position.y = -1.25; g.add(s); const re = caja(22, 22, 2, mMadera); re.position.set(0, 10, -11); g.add(re); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => { const l = caja(1.6, 21, 1.6, mGris); l.position.set(x * 10, -12, z * 10); g.add(l) }); break }
      case 'pared': { const w = caja(80, 110, 2, mPared); w.position.y = 55; g.add(w); break }
      case 'deslizador': { const d = cil(4.5, .8, mGris); g.add(d); break }
      case 'cuna': { const sh = new THREE.Shape(); sh.moveTo(-6, 0); sh.lineTo(6, 0); sh.lineTo(-6, 4); sh.closePath(); const w = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 10, bevelEnabled: false }), mMadera); w.rotation.y = Math.PI / 2; w.position.set(-5, 0, 0); g.add(w); break }
      case 'pelota': { g.add(new THREE.Mesh(new THREE.SphereGeometry(5, 20, 14), mGrisT)); break }
      // Camilla: tablero acolchado a lo largo (x) y patas; se estira hasta el suelo como el cajón.
      case 'camilla': { const t = caja(90, 4, 34, mMadera); t.position.y = -2; g.add(t); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => { const l = caja(2, 18, 2, mPared); l.position.set(x * 40, -13, z * 14); g.add(l) }); break }
      case 'fitball': { g.add(new THREE.Mesh(new THREE.SphereGeometry(13, 28, 20), mGrisT)); break }
      case 'balon': { g.add(new THREE.Mesh(new THREE.SphereGeometry(5, 20, 14), mGrisT)); break }
      case 'taco': { const t = caja(10, 6, 14, mMadera); t.position.y = -3; g.add(t); break }
      case 'roller': { const c = cil(5, 34, mGris); c.rotation.z = Math.PI / 2; c.position.y = -5; g.add(c); break }
      // Cuerda de combate: un cilindro de largo 1 que se estira de la mano al suelo (propsEntre).
      case 'cuerda': { g.add(cil(1.5, 1, new THREE.MeshLambertMaterial({ color: 0x24282A }))); break }
      // Goma anclada a la pared: como la cuerda, se estira de la mano a su anclaje.
      case 'goma': { g.add(cil(.7, 1, mGris)); break }
      // Polea: el cable (hijo 0, se estira de la mano al anclaje) y la torre (hijo 1, de pie
      // en el anclaje). El grupo se queda en el origen; propsEntre coloca cada pieza.
      case 'polea': {
        g.add(cil(.45, 1, new THREE.MeshLambertMaterial({ color: 0x24282A })))
        // La torre como la de los gimnasios: dos montantes finos con el carril de la roldana,
        // la columna de pesas abajo y un pie; algo transparente para que no tape a la persona.
        const t = new THREE.Group()
        ;[-1, 1].forEach(k => { const c = caja(3, 205, 3, mGrisT); c.position.set(k * 7, 102, 0); t.add(c) })
        const top = caja(18, 3, 6, mGrisT); top.position.y = 205; t.add(top)
        const pes = caja(12, 40, 8, mGrisT); pes.position.y = 22; t.add(pes)
        const pie = caja(22, 2, 26, mGrisT); pie.position.y = 1; t.add(pie)
        const r = cil(4, 2.4, mGris); r.rotation.x = Math.PI / 2; t.add(r); r.name = 'roldana'
        g.add(t); break
      }
      // Rueda abdominal: la rueda (eje a lo ancho) y el mango para las dos manos.
      // Bosu: media esfera sobre su base (la cúpula arriba), unos 24 cm de alto.
      case 'bosu': { const cu = new THREE.Mesh(new THREE.SphereGeometry(30, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mGrisT); cu.scale.y = .6; cu.position.y = 2; g.add(cu); const b = cil(30, 2, mGris); b.position.y = 1; g.add(b); break }
      // Espaldera: dos largueros y barrotes cada 15 cm, de pie en el suelo (y = 0).
      case 'espaldera': { [-1, 1].forEach(x => { const l = caja(3, 230, 3, mMadera); l.position.set(x * 40, 115, 0); g.add(l) }); for (let y = 15; y <= 225; y += 15) { const b = cil(1.4, 80, mMadera); b.rotation.z = Math.PI / 2; b.position.y = y; g.add(b) } break }
      // Saco de agua: un cilindro gordo a lo ancho, cogido por los dos extremos.
      case 'saco': { const c = cil(11, 60, mGrisT); c.rotation.z = Math.PI / 2; g.add(c); break }
      case 'rueda': { const w = cil(8, 5, mGris); w.rotation.z = Math.PI / 2; g.add(w); const m = cil(.6, 26, mGris); m.rotation.z = Math.PI / 2; g.add(m); break }
      case 'aro': { const r = new THREE.Mesh(new THREE.TorusGeometry(9, .9, 10, 32), mGris); g.add(r); break }
      case 'baston': { const b = cil(.6, 90, mMadera); b.rotation.z = Math.PI / 2; g.add(b); break }
      case 'banda': { const b = cil(.5, 1, mGris); b.rotation.z = Math.PI / 2; g.add(b); g.userData.estira = true; break }
      // MÁQUINAS DE GIMNASIO: el rodillo que empuja la pierna, el asa de la mano y la plataforma
      // de los pies se mueven con el cuerpo; el armazón (hazMaquina) se queda fijo.
      case 'rodillo': { const c = cil(3.6, 38, mPad); c.rotation.z = Math.PI / 2; g.add(c); break }
      case 'asa': { const c = cil(1.1, 13, mGris); g.add(c); break }
      case 'plataforma': { const c = caja(48, 2.5, 34, mGris); g.add(c); break }
    }
    return g
  }

  // ── Estado ──
  let anim: Animacion | null = null
  let tabla: { pos: THREE.Vector3, rx: number, rz: number, ik?: Record<string, number>, aj?: number, cl?: [number, number, number] }[] = []
  /** Hueso y cuánto sobresale el cuerpo por debajo de su articulación (para no atravesar el suelo). */
  const RADIOS: [string, number][] = [['cabeza', 9], ['manoD', 1.5], ['manoI', 1.5], ['antebrazoD', 3], ['antebrazoI', 3], ['piernaD', 3], ['piernaI', 3], ['pieD', 3.2], ['pieI', 3.2], ['cadera', 6], ['pecho', 7]]
  /* CONTACTOS CON EL SUELO: de cada hueso, los puntos de su piel más salientes (14
     direcciones), sacados de la malla al cargar. Se mueven con el hueso como si fuera
     rígido, que basta para saber qué toca el suelo. */
  const contactos: { b: THREE.Bone, p: THREE.Vector3[] }[] = (() => {
    const pos = geo.getAttribute('position'), si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight')
    const porHueso: number[][] = RIG.huesos.map(() => [])
    for (let i = 0; i < pos.count; i++) {
      let k = 0, w = sw.getX(i)
      if (sw.getY(i) > w) { k = 1; w = sw.getY(i) } if (sw.getZ(i) > w) { k = 2; w = sw.getZ(i) } if (sw.getW(i) > w) { k = 3; w = sw.getW(i) }
      if (w > .5) porHueso[[si.getX(i), si.getY(i), si.getZ(i), si.getW(i)][k]].push(i)
    }
    const dirs: THREE.Vector3[] = []
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) dirs.push(new THREE.Vector3(x, y, z).normalize())
    return RIG.huesos.map((h, bi) => {
      const vs = porHueso[bi]; if (!vs.length) return null
      const j = new THREE.Vector3(...h.x), v = new THREE.Vector3()
      const pts = dirs.map(d => { let best = -Infinity, bp = new THREE.Vector3(); for (const i of vs) { v.fromBufferAttribute(pos, i); const t = v.dot(d); if (t > best) { best = t; bp = v.clone() } } return bp.sub(j) })
      return { b: huesos[bi], p: pts }
    }).filter(Boolean) as { b: THREE.Bone, p: THREE.Vector3[] }[]
  })()
  /** Lo que avanza el cuerpo en una repetición (solo si la animación se desplaza) y en cuál va. */
  const avanceRep = new THREE.Vector3(); let vuelta = 0
  let props: { def: Prop, obj: THREE.Object3D }[] = []
  let t0 = performance.now() / 1000, pausado = false, tPausa = 0, vel = 1, vistaAct: Vista = 'giro', reps = -1, solo: string | null = null
  let angulo = 0, alto = 12, arrastre: { x: number, y: number } | null = null, ultimoArrastre = -99
  const objetivo = new THREE.Vector3(0, 43, 0)
  const _v = new THREE.Vector3()
  const media = (ns: string[]) => { const m = new THREE.Vector3(); ns.forEach(n => m.add(hueso[n].getWorldPosition(_v))); return m.divideScalar(ns.length) }

  /* LAS MANOS (Manu, 27 dic: «los apoyos y los agarres con la mano no se ven nada bien»).
     El cuerpo trae dedos (dedos, dedos2 y pulgar por mano). Si la mano lleva material
     (mancuerna, barra, kettlebell, cuerda, polea…) se cierra agarrándolo; si apoya en el
     suelo, el banco o la pared, se abre plana; si no, queda relajada. La palma mira hacia
     el cuerpo en reposo, así que doblar los dedos es girar en z (hacia dentro). */
  const manos: Record<'D' | 'I', 'agarre' | 'apoyo' | 'suelta'> = { D: 'suelta', I: 'suelta' }
  const DEDOS = { agarre: [-80, -95, -35], apoyo: [12, 8, 10], suelta: [-12, -18, -5] }
  function aplica(p: Pose) {
    huesos.forEach(b => { b.rotation.set(0, 0, 0); b.position.copy(H0[b.name]) })
    for (const [n, v] of Object.entries(p)) { const b = n === 'raiz' ? raiz : hueso[n]; if (b) b.rotation.set(rad(v[0]), rad(v[1]), rad(v[2])) }
    for (const L of ['D', 'I'] as const) {
      const d = DEDOS[manos[L]], s = L === 'D' ? 1 : -1
      ;(['dedos', 'dedos2', 'pulgar'] as const).forEach((n, k) => { const b = hueso[n + L]; if (b && !p[n + L]) b.rotation.set(0, 0, rad(d[k] * s)) })
    }
  }
  /** Qué hace cada mano en esta animación: agarra material, apoya, o va suelta. */
  function estadoManos(a: Animacion) {
    manos.D = manos.I = 'suelta'
    const ap = [...(a.apoyo?.a || []), ...(a.apoyo?.b || [])]
    for (const L of ['D', 'I'] as const) if (ap.includes('mano' + L)) manos[L] = 'apoyo'
    for (const pr of a.props || []) {
      const hs = [pr.en, pr.desde, ...(pr.entre || []), ...(pr.ruta || []).flatMap(q => [q.en, ...(q.entre || [])])]
      for (const L of ['D', 'I'] as const) if (hs.includes('mano' + L) && !['banco', 'cajon', 'silla', 'pared', 'esterilla', 'camilla', 'fitball', 'bosu', 'plataforma', 'taco', 'roller'].includes(pr.tipo)) manos[L] = 'agarre'
    }
  }

  /**
   * Coloca la raíz a lo largo de toda la repetición para que los apoyos no resbalen.
   * Se recorre en orden: el pie que apoya se queda donde está; si cambia de apoyo
   * (en una zancada con paso) el nuevo se queda donde ha caído. Si hay apoyo "b",
   * se busca la inclinación del cuerpo (hacia delante o de lado) que lo deja a su
   * altura. Al final se reparte el pequeño desfase para que el bucle cierre y se
   * centra el cuerpo en el origen.
   */
  /** Gira `ajuste.hueso` (búsqueda por bisección) hasta que su pie quede a la altura del otro. */
  function ajusta(a: Animacion): number | undefined {
    const J = a.ajuste; if (!J) return undefined
    const b = hueso[J.hueso], pie = hueso[J.pie], con = hueso[J.con]; if (!b || !pie || !con) return undefined
    const base = b.rotation[J.eje], _p = new THREE.Vector3(), _c = new THREE.Vector3()
    const dif = (v: number) => { b.rotation[J.eje] = v; esq.updateMatrixWorld(true); return pie.getWorldPosition(_p).y - con.getWorldPosition(_c).y }
    // Busca a un lado y a otro del ángulo de la pose el que deja el pie en el suelo.
    if (J.hasta != null && dif(base) > J.hasta) { dif(base); return base }
    let lo = base - rad(60), hi = base + rad(60), flo = dif(lo), fhi = dif(hi)
    if (flo * fhi > 0) { b.rotation[J.eje] = base; esq.updateMatrixWorld(true); return base }
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, fm = dif(m); if (fm * flo > 0) { lo = m; flo = fm } else hi = m }
    const v = (lo + hi) / 2; dif(v); return v
  }
  function prepara(a: Animacion) {
    if (a.clavaPie && modoClavo === null) { modoClavo = 'medir'; prepara(a); modoClavo = 'clavar'; prepara(a); modoClavo = null; return }
    estadoManos(a)
    const N = 160
    tabla = []
    const A = a.apoyo
    let plant: THREE.Vector3 | null = null, prev = H0.cadera.clone(), anclaPrev = ''
    for (let s = 0; s <= N; s++) {
      const u = s / N, { p } = poseEn(a.claves, u)
      aplica(p)
      const aj = ajusta(a)
      // 'alto' no es un hueso: sube o baja todo el cuerpo (ponerse de puntillas, saltar).
      const sube = p.alto?.[0] || 0
      // 'avance' tampoco es un hueso: desplaza todo el cuerpo (un paso, un salto al cajón).
      const av = p.avance || [0, 0, 0]
      if (!A) {
        const q = H0.cadera.clone(); q.y += sube; q.x += av[0]; q.z += av[2]
        // SIN APOYO (burpee, saltos…): la altura sale de la pose ('alto'), calculada para el
        // muñeco anterior. Con el nuevo el cuerpo atravesaba el suelo al agacharse o en la
        // plancha: si algún punto de la piel queda bajo el suelo, se sube lo justo. Nunca baja
        // (los saltos siguen en el aire).
        raiz.position.copy(q); esq.updateMatrixWorld(true)
        let bajo0 = 0
        for (const c of contactos) for (const qq of c.p) { const y = _v.copy(qq).applyMatrix4(c.b.matrixWorld).y; if (y < bajo0) bajo0 = y }
        q.y -= bajo0
        tabla.push({ pos: q, rx: 0, rz: 0, aj }); continue
      }
      const eje = A.bEje === 'z' ? 'z' : 'x'
      const base = eje === 'x' ? raiz.rotation.x : raiz.rotation.z
      const coloca = (d: number) => {
        if (eje === 'x') raiz.rotation.x = base + d; else raiz.rotation.z = base + d
        raiz.position.copy(prev)
        esq.updateMatrixWorld(true)
        const m = media(A.a)
        if (!plant || anclaPrev !== A.a.join()) plant = new THREE.Vector3(m.x, A.aY ?? m.y, m.z)
        raiz.position.x += plant.x - m.x; raiz.position.z += plant.z - m.z
        raiz.position.y += (A.aY ?? plant.y) - m.y
        esq.updateMatrixWorld(true)
        return A.b ? media(A.b).y - (A.bY ?? 0) : 0
      }
      let d = 0
      if (A.b) {
        let lo = -1, hi = 1, flo = coloca(lo), fhi = coloca(hi)
        if (flo * fhi > 0) { let best = 0, bv = Infinity; for (let x = -1; x <= 1; x += .05) { const v = Math.abs(coloca(x)); if (v < bv) { bv = v; best = x } } d = best }
        else { for (let it = 0; it < 20; it++) { const mid = (lo + hi) / 2, fm = coloca(mid); if (fm * flo > 0) { lo = mid; flo = fm } else hi = mid } d = (lo + hi) / 2 }
      }
      coloca(d)
      raiz.position.y += sube
      raiz.position.x += av[0]; raiz.position.z += av[2]
      // NADA ATRAVIESA EL SUELO: si algún punto del cuerpo (cabeza, manos, codos, rodillas,
      // tobillos) queda por debajo, se sube el cuerpo lo justo. Nunca baja.
      esq.updateMatrixWorld(true)
      // TUMBADO O EN EL SUELO, PIES QUE SE HUNDEN: si un pie que no es el apoyo atraviesa el
      // suelo (con el muñeco nuevo las espinillas son más largas), se dobla esa pierna lo justo
      // en vez de levantar todo el cuerpo (que lo dejaba flotando en el crunch).
      let ikS = ikPierna(a, s)
      const cl = clavaPie(a, s)
      if (a.suelo) for (const L of ['D', 'I']) {
        if (['pie', 'pierna', 'muslo'].some(h => A.a.includes(h + L) || A.b?.includes(h + L)) || a.ik?.some(k => k.pierna === L)) continue
        // De rodillas o sentado sobre los talones no se toca (la rodilla ya está en el suelo).
        if (hueso['pierna' + L].getWorldPosition(_v).y < 10) continue
        const pc = contactos.find(c => c.b.name === 'pie' + L); if (!pc) continue
        let mn = Infinity; for (const q of pc.p) { const y = _v.copy(q).applyMatrix4(pc.b.matrixWorld).y; if (y < mn) mn = y }
        if (mn >= 0 || mn < -12) continue
        const pe = hueso['pie' + L].getWorldPosition(new THREE.Vector3()); pe.y -= mn
        const r2 = piernaA(L, pe); if (r2) ikS = { ...(ikS || {}), ...r2 }
      }
      let bajo = 0
      // Puntos de la piel de verdad (contactos), no esferas: con el muñeco nuevo las esferas
      // de pecho y cabeza eran más gordas que el cuerpo y lo dejaban flotando tumbado.
      for (const c of contactos) { for (const q of c.p) { const y = _v.copy(q).applyMatrix4(c.b.matrixWorld).y; if (y < bajo) bajo = y } }
      raiz.position.y -= bajo
      anclaPrev = A.a.join()
      prev = raiz.position.clone()
      tabla.push({ pos: raiz.position.clone(), rx: eje === 'x' ? d : 0, rz: eje === 'z' ? d : 0, ik: ikS, aj, cl })
    }
    // Que el bucle cierre (en horizontal) y centrar en el origen.
    const des = tabla[N].pos.clone().sub(tabla[0].pos); des.y = 0
    if (a.desplaza) {
      // SE DESPLAZA (caminar, zancadas caminando…): no se cierra el bucle; cada repetición
      // sigue donde acabó la anterior y cada `desplaza` repeticiones vuelve al principio.
      avanceRep.copy(des)
      const c0 = tabla[0].pos.clone(); tabla.forEach(f => { f.pos.x -= c0.x; f.pos.z -= c0.z })
      return
    }
    avanceRep.set(0, 0, 0)
    tabla.forEach((f, i) => f.pos.addScaledVector(des, -i / N))
    const c = new THREE.Vector3(); tabla.forEach(f => c.add(f.pos)); c.divideScalar(tabla.length)
    tabla.forEach(f => { f.pos.x -= c.x; f.pos.z -= c.z })
  }
  /**
   * IK de pierna: el pie se queda clavado donde estaba al empezar (el de atrás en el
   * banco de la búlgara) y se calculan muslo y rodilla para llegar a él, sea cual sea
   * la altura de la cadera. Dos huesos en el plano de la pierna (ley del coseno).
   */
  const objetivosIk: Record<string, THREE.Vector3> = {}
  // Altura del tobillo de pie en el suelo (la del muñeco en reposo).
  const tobilloSuelo = RIG.huesos.find(h => h.n === 'pieD')?.x[1] ?? 3.8
  /* PIE CLAVADO (zancada lateral, Manu 28 dic): el pie de la pierna estirada se quedaba
     resbalando por el suelo al bajar, porque la pose dice ángulos y la cadera se mueve. Aquí
     se gira el muslo (adelante-atrás y de lado) para que el tobillo siga donde empezó, y si
     aun así se hundiría, se dobla un poco la rodilla. */
  const objetivoClavo = new THREE.Vector3()
  let modoClavo: 'medir' | 'clavar' | null = null, yClavo = 0
  function clavaPie(a: Animacion, s: number): [number, number, number] | undefined {
    const L = a.clavaPie; if (!L) return undefined
    const mu = hueso['muslo' + L], pi = hueso['pierna' + L], pe = hueso['pie' + L]
    const _x = new THREE.Vector3()
    const at = () => { esq.updateMatrixWorld(true); return pe.getWorldPosition(_x) }
    // 1.ª pasada: solo se mira dónde pisa abajo (con el ajuste de altura). 2.ª: se clava ahí.
    if (modoClavo === 'medir') { if (s === 80) { const q = at(); objetivoClavo.x = q.x; objetivoClavo.z = q.z } if (s === 0) yClavo = at().y; return undefined }
    if (s === 0) objetivoClavo.y = yClavo
    const T = objetivoClavo, h = 1e-3
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      for (let it = 0; it < 6; it++) {
        const p0 = at().clone(), ex = p0.x - T.x, ez = p0.z - T.z
        if (Math.hypot(ex, ez) < .05) break
        mu.rotation.x += h; const px = at().clone(); mu.rotation.x -= h
        mu.rotation.z += h; const pz = at().clone(); mu.rotation.z -= h
        const a11 = (px.x - p0.x) / h, a21 = (px.z - p0.z) / h, a12 = (pz.x - p0.x) / h, a22 = (pz.z - p0.z) / h
        const det = a11 * a22 - a12 * a21; if (Math.abs(det) < 1e-6) break
        const dx = (-ex * a22 + ez * a12) / det, dz = (-ez * a11 + ex * a21) / det
        mu.rotation.x += Math.max(-.3, Math.min(.3, dx)); mu.rotation.z += Math.max(-.3, Math.min(.3, dz))
      }
      // Si el tobillo queda bajo el suelo, la rodilla se dobla lo justo.
      if (at().y >= T.y - .05) break
      let lo = pi.rotation.x, hi = pi.rotation.x + rad(70)
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; pi.rotation.x = m; if (at().y < T.y) lo = m; else hi = m }
      pi.rotation.x = hi
    }
    esq.updateMatrixWorld(true)
    return [mu.rotation.x, mu.rotation.z, pi.rotation.x]
  }
  function ikPierna(a: Animacion, s: number): Record<string, number> | undefined {
    if (!a.ik?.length) return undefined
    const out: Record<string, number> = {}
    for (const k of a.ik) {
      const L = k.pierna, mu = hueso['muslo' + L], pi = hueso['pierna' + L], pe = hueso['pie' + L]
      if (s === 0) {
        objetivosIk[L] = pe.getWorldPosition(new THREE.Vector3())
        // En el suelo: a la altura del tobillo del otro pie (el que apoya), no donde caiga la pose.
        if (k.suelo) objetivosIk[L].y = tobilloSuelo
      }
      const T = objetivosIk[L], H = mu.getWorldPosition(new THREE.Vector3())
      const q = new THREE.Quaternion(); raiz.getWorldQuaternion(q)
      const d = T.clone().sub(H).applyQuaternion(q.invert())
      const L1 = H0['pierna' + L].length(), L2 = H0['pie' + L].length()
      const D = Math.min(L1 + L2 - .01, Math.max(Math.abs(L1 - L2) + .01, Math.hypot(d.y, d.z)))
      const thT = Math.atan2(-d.z, -d.y)
      const al = Math.acos((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))
      const be = Math.PI - Math.acos((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2))
      out['muslo' + L] = thT - al; out['pierna' + L] = be
      out['pie' + L] = rad(k.pie ?? 0) - (thT - al + be)
      mu.rotation.x = out['muslo' + L]; pi.rotation.x = be; pe.rotation.x = out['pie' + L]
    }
    esq.updateMatrixWorld(true)
    return out
  }
  /* ── MANOS QUE LLEGAN A SU SITIO (Manu, 27 dic) ──
     Los ejercicios se escribieron como ángulos, y con otros brazos u otros hombros la mano
     ya no llega: la mancuerna cogida a dos manos se quedaba flotando entre ellas y las
     manos que apoyan se hundían o flotaban sobre el suelo. Aquí, después de la pose, se
     corrige el brazo (hombro y codo, conservando hacia dónde dobla el codo) para que la
     muñeca llegue a su objetivo, calculado para el cuerpo que haya:
       · juntas: un solo objeto cogido con las dos manos (mancuerna, kettlebell, disco,
         balón…) → las dos manos se juntan en el centro, una a cada lado del objeto.
       · apoyo: la mano que apoya (apoyo a/b) se queda clavada en el suelo donde estaba al
         empezar, mientras está abajo; si la pose la levanta (bird dog), se suelta sola.
     Sirve para cualquier muñeco que tenga el mismo esqueleto. */
  const SOLO_OBJETO = ['mancuerna', 'kettlebell', 'disco', 'balon', 'pelota', 'aro']
  let manosJuntas = false, manosListas = false
  const clavoMano: Record<string, THREE.Vector3 | null> = { D: null, I: null }
  let alturaApoyoMano = 2.2
  const _s = new THREE.Vector3(), _e = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion()
  function giraHacia(b: THREE.Bone, desde: THREE.Vector3, hacia: THREE.Vector3) {
    // Gira el hueso (en el mundo) lo que lleva la dirección `desde` a `hacia`.
    _q.setFromUnitVectors(desde.clone().normalize(), hacia.clone().normalize())
    b.getWorldQuaternion(_q2); const qp = new THREE.Quaternion(); b.parent!.getWorldQuaternion(qp)
    b.quaternion.copy(qp.invert().multiply(_q).multiply(_q2))
    b.updateMatrixWorld(true)
  }
  function brazoA(L: string, T: THREE.Vector3, peso = 1) {
    const br = hueso['brazo' + L], ab = hueso['antebrazo' + L], ma = hueso['mano' + L]
    if (!br || !ab || !ma || peso <= 0) return
    br.getWorldPosition(_s); ab.getWorldPosition(_e); ma.getWorldPosition(_w)
    const obj = _w.clone().lerp(T, peso)
    const L1 = _e.distanceTo(_s), L2 = _w.distanceTo(_e)
    const st = obj.clone().sub(_s), d = Math.min(L1 + L2 - .01, Math.max(Math.abs(L1 - L2) + .01, st.length()))
    const dir = st.normalize()
    // Hacia dónde dobla el codo ahora (lo que se aparta de la línea hombro–muñeca).
    const pole = _e.clone().sub(_s); pole.addScaledVector(dir, -pole.dot(dir))
    if (pole.lengthSq() < 1e-6) pole.set(0, 0, -1).addScaledVector(dir, -dir.z)
    pole.normalize()
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a))
    const codo = _s.clone().addScaledVector(dir, a).addScaledVector(pole, h)
    giraHacia(br, _e.clone().sub(_s), codo.clone().sub(_s))
    ab.getWorldPosition(_e); ma.getWorldPosition(_w)
    const fin = _s.clone().addScaledVector(dir, d)
    giraHacia(ab, _w.clone().sub(_e), fin.sub(_e))
  }
  function ikManos() {
    if (!manosListas) return
    if (manosJuntas && hueso.manoD && hueso.manoI) {
      const wD = hueso.manoD.getWorldPosition(new THREE.Vector3()), wI = hueso.manoI.getWorldPosition(new THREE.Vector3())
      const m = wD.clone().add(wI).multiplyScalar(.5), lr = wD.clone().sub(wI)
      if (lr.lengthSq() < 1e-6) lr.set(1, 0, 0)
      lr.normalize()
      brazoA('D', m.clone().addScaledVector(lr, 2.4)); brazoA('I', m.clone().addScaledVector(lr, -2.4))
    }
    // Muñecas con sitio fijo respecto al cuerpo (la barra en la espalda…).
    const me = anim?.manosEn
    if (me) for (const L of ['D', 'I'] as const) {
      const o = me[L]; const b = o && hueso[o.h]; if (!b) continue
      brazoA(L, b.localToWorld(new THREE.Vector3(...o.off)))
    }
    for (const L of ['D', 'I']) {
      const c = clavoMano[L]; if (!c) continue
      const w = hueso['mano' + L].getWorldPosition(_t)
      // Clavada mientras está abajo; se suelta al levantarla (bird dog, toques en plancha).
      const peso = Math.min(1, Math.max(0, 1 - (w.y - alturaApoyoMano - 1.5) / 4))
      brazoA(L, c, peso)
    }
  }
  function preparaManos(a: Animacion) {
    manosListas = false
    manosJuntas = !!(a.props || []).some(pr => pr.entre && pr.entre.includes('manoD') && pr.entre.includes('manoI') && SOLO_OBJETO.includes(pr.tipo))
    clavoMano.D = clavoMano.I = null
    const A = a.apoyo
    if (A) {
      aplica(poseEn(a.claves, 0).p); colocaEn(0)
      for (const L of ['D', 'I']) {
        const enB = (A.b || []).includes('mano' + L), enA = A.a.includes('mano' + L)
        if (!enA && !enB) continue
        const y = enB ? (A.bY ?? 2.2) : (A.aY ?? 2.2)
        alturaApoyoMano = y
        const w = hueso['mano' + L].getWorldPosition(new THREE.Vector3())
        // Solo apoyos bajos (suelo, banco, pared): colgado de una barra lo resuelve la raíz.
        if (y < 40 && w.y < y + 4) clavoMano[L] = new THREE.Vector3(w.x, y, w.z)
      }
    }
    manosListas = true
  }
  /** Dobla una pierna (cadera y rodilla, en su plano) para que el tobillo llegue a T; el pie conserva su ángulo. */
  function piernaA(L: string, T: THREE.Vector3): Record<string, number> | null {
    const mu = hueso['muslo' + L], pi = hueso['pierna' + L], pe = hueso['pie' + L]; if (!mu || !pi || !pe) return null
    const H = mu.getWorldPosition(new THREE.Vector3()), q = new THREE.Quaternion(); raiz.getWorldQuaternion(q)
    const d = T.clone().sub(H).applyQuaternion(q.invert())
    const L1 = H0['pierna' + L].length(), L2 = H0['pie' + L].length()
    const D = Math.min(L1 + L2 - .01, Math.max(Math.abs(L1 - L2) + .01, Math.hypot(d.y, d.z)))
    const thT = Math.atan2(-d.z, -d.y)
    const al = Math.acos((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)), be = Math.PI - Math.acos((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2))
    const piePrev = pe.rotation.x + (mu.rotation.x + pi.rotation.x) - (thT - al + be)
    mu.rotation.x = thT - al; pi.rotation.x = be; pe.rotation.x = piePrev
    esq.updateMatrixWorld(true)
    return { ['muslo' + L]: thT - al, ['pierna' + L]: be, ['pie' + L]: piePrev }
  }
  function colocaEn(u: number) {
    const f = u * (tabla.length - 1), i = Math.min(tabla.length - 2, Math.floor(f)), k = f - i
    const A = tabla[i], B = tabla[i + 1]
    raiz.position.lerpVectors(A.pos, B.pos, k)
    if (anim?.desplaza) raiz.position.addScaledVector(avanceRep, vuelta % anim.desplaza)
    raiz.rotation.x += A.rx + (B.rx - A.rx) * k
    raiz.rotation.z += A.rz + (B.rz - A.rz) * k
    if (A.ik && B.ik) for (const n in A.ik) hueso[n].rotation.x = A.ik[n] + (B.ik[n] - A.ik[n]) * k
    if (anim?.ajuste && A.aj != null && B.aj != null && hueso[anim.ajuste.hueso]) hueso[anim.ajuste.hueso].rotation[anim.ajuste.eje] = A.aj + (B.aj - A.aj) * k
    if (anim?.clavaPie && A.cl && B.cl) { const L = anim.clavaPie
      hueso['muslo' + L].rotation.x = A.cl[0] + (B.cl[0] - A.cl[0]) * k
      hueso['muslo' + L].rotation.z = A.cl[1] + (B.cl[1] - A.cl[1]) * k
      hueso['pierna' + L].rotation.x = A.cl[2] + (B.cl[2] - A.cl[2]) * k }
    esq.updateMatrixWorld(true)
    ikManos()
  }

  /* NADA ATRAVIESA LOS MUEBLES (Manu, 28 dic): el banco, el cajón, la silla, la camilla…
     se tratan como el suelo. Si en algún momento un punto de la piel se mete en uno por
     arriba (hasta 10 de hondo), el cuerpo sube lo justo para quedar encima. No toca el
     material que se lleva en la mano ni las máquinas (su forma es más complicada). */
  const MUEBLES = ['banco', 'cajon', 'silla', 'camilla', 'taco', 'plataforma', 'bosu', 'fitball', 'roller']
  function sobreMuebles(a: Animacion) {
    const cajas: THREE.Box3[] = []
    for (const { def, obj } of props) {
      if (!MUEBLES.includes(def.tipo) || def.en || def.entre || def.desde || def.ruta) continue
      obj.updateMatrixWorld(true)
      obj.traverse(o => { if ((o as THREE.Mesh).isMesh) cajas.push(new THREE.Box3().setFromObject(o)) })
    }
    if (!cajas.length || !tabla.length) return
    const N = tabla.length - 1, w = new THREE.Vector3()
    for (let s = 0; s <= N; s++) {
      const u = s / N
      aplica(poseEn(a.claves, u).p); colocaEn(u)
      let sube = 0
      for (const c of contactos) for (const q of c.p) {
        w.copy(q).applyMatrix4(c.b.matrixWorld)
        for (const b of cajas) {
          if (w.x < b.min.x || w.x > b.max.x || w.z < b.min.z || w.z > b.max.z) continue
          const d = b.max.y - w.y
          if (d > 0 && d < 10 && d > sube) sube = d
        }
      }
      if (sube > 0) tabla[s].pos.y += sube
    }
  }
  function poner(a: Animacion) {
    anim = a; t0 = performance.now() / 1000; reps = -1; vuelta = 0
    props.forEach(p => p.obj.parent?.remove(p.obj)); props = []
    prepara(a)
    preparaManos(a)
    // Props: los "bajo" se colocan una vez, mirando la pose de su clave.
    for (const def of a.props || []) {
      let obj = hazProp(def)
      if (def.tipo === 'maquina' && def.bajo && hueso[def.bajo]) {
        const k = Math.max(0, Math.min(a.claves.length - 1, def.clave ?? 0)), u = a.claves[k].t
        aplica(poseEn(a.claves, u).p); colocaEn(u)
        const w = hueso[def.bajo].getWorldPosition(new THREE.Vector3()), off = def.off || [0, 0, 0]
        obj = hazMaquina(def.modelo || 'asiento', Math.max(4, w.y - (def.hueco ?? 8)))
        obj.position.set(w.x + off[0], 0, w.z + off[2])
        if (def.rot) obj.rotation.set(rad(def.rot[0]), rad(def.rot[1]), rad(def.rot[2]))
        escena.add(obj); props.push({ def, obj }); continue
      }
      if (def.entre && def.rot) obj.rotation.set(rad(def.rot[0]), rad(def.rot[1]), rad(def.rot[2]))
      if (def.en && hueso[def.en]) {
        hueso[def.en].add(obj); if (def.off) obj.position.add(new THREE.Vector3(...def.off)); if (def.rot) obj.rotation.set(rad(def.rot[0]), rad(def.rot[1]), rad(def.rot[2]))
        /* EN LA PALMA, no en la muñeca: las medidas del material se hicieron con la mano
           pequeña del primer muñeco (palma a 3,6 de la muñeca). Con la mano de verdad se baja
           lo que mida de más, para que la mancuerna quede dentro del puño. */
        const L = def.en.startsWith('mano') ? def.en.slice(4) : ''
        if (L && H0['dedos' + L]) obj.position.y -= Math.max(0, H0['dedos' + L].length() * .85 - 3.6)
      }
      else if (def.bajo && hueso[def.bajo]) {
        const k = Math.max(0, Math.min(a.claves.length - 1, def.clave ?? 0)), u = a.claves[k].t
        aplica(poseEn(a.claves, u).p); colocaEn(u)
        const w = hueso[def.bajo].getWorldPosition(new THREE.Vector3())
        const off = def.off || [0, 0, 0]
        const y = def.tipo === 'pared' || def.tipo === 'cuna' || def.tipo === 'bosu' || def.tipo === 'espaldera' ? 0 : Math.max(0, w.y - (def.hueco ?? 4))
        obj.position.set(w.x + off[0], y, w.z + off[2])
        if (def.tipo === 'cajon' && !def.alto) obj.scale.y = Math.max(.1, y / 22)
        if (def.tipo === 'banco') obj.scale.y = Math.max(.3, y / 22)
        if (def.tipo === 'camilla') obj.scale.y = Math.max(.3, y / 22)
        // La silla también llega al suelo (con las piernas de largo real, el asiento queda más alto).
        if (def.tipo === 'silla') obj.scale.y = Math.max(.3, y / 23.5)
        if (def.rot) obj.rotation.set(rad(def.rot[0]), rad(def.rot[1]), rad(def.rot[2]))
        escena.add(obj)
      } else { escena.add(obj); if (def.pos) obj.position.set(...def.pos) }
      props.push({ def, obj })
    }
    sobreMuebles(a)
    // Suelo y cámara según el ejercicio.
    aplica(poseEn(a.claves, 0).p); colocaEn(0)
    const c = media(['cadera', 'pecho'])
    esterilla.visible = !!a.suelo; esterilla.position.set(c.x, .05, c.z); esterilla.scale.set(34, 110, 1)
    brillo.position.set(c.x, .01, c.z); centro.set(c.x, 0, c.z); colocaLogo()
    // Sin el circulito ni la sombra bajo los pies (se veían como una peana): solo el brillo del estudio.
    aro.visible = sombra.visible = false
    alto = a.cam?.alto ?? 12
  }
  // Los props "entre" (barra con las dos manos, banda entre rodillas) se recolocan cada fotograma.
  const _a = new THREE.Vector3(), _b = new THREE.Vector3()
  /** Dónde está un hueso; si es una mano y se pide, el centro de su palma (entre muñeca y nudillos). */
  function palma(n: string, out: THREE.Vector3, enPalma = true) {
    hueso[n].getWorldPosition(out)
    const d = n.startsWith('mano') && enPalma ? hueso['dedos' + n.slice(4)] : null
    if (d) out.lerp(d.getWorldPosition(_v2), .8)
    return out
  }
  const _v2 = new THREE.Vector3()
  function propsEntre(u = 0) {
    for (const { def, obj } of props) {
      /* RUTA: el material va de un punto a otro a lo largo de la repetición (una pelota que
         sale de las manos, rebota en la pared o el suelo y vuelve). Cada punto es un hueso,
         el medio entre dos, o un punto fijo (respecto al centro del cuerpo al empezar). */
      if (def.ruta?.length) {
        const r = def.ruta
        let i = 0; while (i < r.length - 2 && u >= r[i + 1].t) i++
        const A = r[i], B = r[i + 1] || A, k = Math.min(1, Math.max(0, (u - A.t) / ((B.t - A.t) || 1)))
        const punto = (q: typeof A, out: THREE.Vector3) => {
          if (q.en && hueso[q.en]) hueso[q.en].getWorldPosition(out)
          else if (q.entre) { hueso[q.entre[0]].getWorldPosition(out); out.add(hueso[q.entre[1]].getWorldPosition(_v)).multiplyScalar(.5) }
          else out.set(...(q.pos || [0, 0, 0]))
          if (q.off) out.add(new THREE.Vector3(...q.off))
          return out
        }
        punto(A, _a); punto(B, _b); obj.position.lerpVectors(_a, _b, k)
        continue
      }
      /* CUERDA DE COMBATE: de la mano a un punto fijo del suelo, delante (+z). El punto
         se fija la primera vez, a la altura de esa mano; luego se estira cada fotograma. */
      if ((def.tipo === 'cuerda' || def.tipo === 'goma') && def.desde && hueso[def.desde]) {
        hueso[def.desde].getWorldPosition(_a)
        if (!obj.userData.ancla) obj.userData.ancla = def.hacia ? _a.clone().add(new THREE.Vector3(...def.hacia)) : new THREE.Vector3(_a.x, 1, _a.z + (def.largo || 230))
        _b.copy(obj.userData.ancla)
        const dir = _b.clone().sub(_a), L = dir.length(); dir.normalize()
        obj.position.copy(_a).add(_b).multiplyScalar(.5)
        obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
        obj.scale.set(1, L, 1)
        continue
      }
      if (def.tipo === 'polea' && def.desde && hueso[def.desde]) {
        hueso[def.desde].getWorldPosition(_a)
        if (!obj.userData.ancla) obj.userData.ancla = _a.clone().add(new THREE.Vector3(...(def.hacia || [0, 0, 80])))
        _b.copy(obj.userData.ancla)
        const cable = obj.children[0], torre = obj.children[1]
        const dir = _b.clone().sub(_a), L = dir.length(); dir.normalize()
        cable.position.copy(_a).add(_b).multiplyScalar(.5)
        cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
        cable.scale.set(1, L, 1)
        // La torre detrás del anclaje (más lejos de la persona), y la roldana a su altura.
        const atras = new THREE.Vector3(_b.x - _a.x, 0, _b.z - _a.z); if (atras.lengthSq() < 1) atras.set(0, 0, 1); atras.normalize().multiplyScalar(5)
        torre.position.set(_b.x + atras.x, 0, _b.z + atras.z)
        const rd = torre.getObjectByName('roldana'); if (rd) rd.position.set(-atras.x, _b.y, -atras.z)
        continue
      }
      if (!def.entre) continue
      // Cogido con las dos manos (barra): por las palmas, no por las muñecas (si no trae su propio ajuste).
      palma(def.entre[0], _a, !def.off); palma(def.entre[1], _b, !def.off)
      obj.position.copy(_a).add(_b).multiplyScalar(.5)
      // El bastón (pica) también se orienta de una mano a la otra: en diagonal a la espalda, o en la barra de dominadas.
      if (def.tipo === 'barra' || def.tipo === 'banda' || def.tipo === 'baston' || def.tipo === 'rueda' || def.tipo === 'saco' || def.tipo === 'rodillo') {
        // Orientada de una mano a la otra (la barra mide lo suyo; la banda, lo que haya).
        const dir = _b.clone().sub(_a), L = dir.length(); dir.normalize()
        obj.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir)
        if (def.tipo === 'banda') obj.scale.set(L, 1, 1)
        // Desde la muñeca, la barra queda en la palma.
        obj.position.add(new THREE.Vector3(0, -3.2, 1))
      }
      if (def.off) obj.position.add(new THREE.Vector3(...def.off))
    }
  }

  // ── Interacción: arrastrar gira la cámara ──
  let alElegir: ((h: { hueso: string, musculo: string | null, x: number, y: number, z: number }) => void) | null = null, fijos: string[] | null = null, bajo: { x: number, y: number } | null = null
  const abajo = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); arrastre = { x: e.clientX, y: e.clientY }; bajo = { x: e.clientX, y: e.clientY } }
  const mueve = (e: PointerEvent) => {
    if (!arrastre) return
    angulo -= (e.clientX - arrastre.x) * .008; alto = Math.max(-5, Math.min(80, alto + (e.clientY - arrastre.y) * .25))
    arrastre = { x: e.clientX, y: e.clientY }; ultimoArrastre = performance.now() / 1000; vistaAct = 'giro'
  }
  // TOCAR (sin arrastrar): qué hueso y qué músculo hay bajo el dedo.
  const ray = new THREE.Raycaster()
  const toca = (e: PointerEvent) => {
    if (!alElegir) return
    const rc = el.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -(e.clientY - rc.top) / rc.height * 2 + 1), cam)
    const hit = ray.intersectObject(fuera, false)[0]
    if (!hit?.face) return
    const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight'), v = hit.face.a
    let mejor = 0, peso = -1
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > peso) { peso = w; mejor = si.getComponent(v, k) } }
    const mm = geo.getAttribute('mm').getX(v), mid = Math.round(geo.getAttribute('mid').getX(v))
    alElegir({ hueso: huesos[mejor]?.name || '', musculo: mm > .3 ? RIG.musculos[mid] || null : null, x: hit.point.x, y: hit.point.y, z: hit.point.z })
  }
  const suelta = (e?: PointerEvent) => {
    if (e && e.type === 'pointerup' && bajo && Math.hypot(e.clientX - bajo.x, e.clientY - bajo.y) < 8) toca(e)
    arrastre = null; bajo = null
  }
  el.addEventListener('pointerdown', abajo); el.addEventListener('pointermove', mueve)
  el.addEventListener('pointerup', suelta); el.addEventListener('pointercancel', suelta)
  const ro = new ResizeObserver(() => { if (!W() || !H()) return; r.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix() })
  ro.observe(el)
  // No pinta si no se ve (fuera de pantalla u otra pestaña): un visor en marcha
  // a 60 fps sin que nadie lo mire hace ir a tirones al resto de la web.
  let aLaVista = true
  const io = new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting })
  io.observe(el)

  let tAnt = performance.now() / 1000, raf = 0, vivo = true
  function bucle() {
    if (!vivo) return
    raf = requestAnimationFrame(bucle)
    if (!anim || !aLaVista || document.hidden) return
    const ahora = performance.now() / 1000, dt = Math.min(.1, ahora - tAnt); tAnt = ahora
    const tt = ((pausado ? tPausa : ahora) - t0) * vel
    const ciclo = tt / anim.dur, u = ciclo - Math.floor(ciclo)
    const { p, fase } = poseEn(anim.claves, u)
    vuelta = Math.max(0, Math.floor(ciclo))
    aplica(p); colocaEn(u)
    // CUERPO VIVO: una respiración suave (el pecho sube y baja, la cabeza acompaña) encima
    // de cualquier movimiento, para que el muñeco no parezca una estatua. No toca los apoyos.
    const resp = Math.sin(ahora * 1.7)
    hueso.pecho.rotation.x -= rad(1.1 * resp); hueso.cabeza.rotation.x += rad(.5 * resp)
    esq.updateMatrixWorld(true)
    propsEntre(u)
    const n = Math.floor(ciclo); if (n !== reps) { reps = n; eventos.rep?.(n) }
    eventos.fase?.(fase); eventos.progreso?.(u)
    // Parpadeo de los músculos que trabaja: los dos principales, más fuerte.
    const pulso = .55 + .45 * Math.sin(ahora * 6)
    uM.value.fill(0)
    anim.musculos.forEach(([id], i) => { const k = RIG.musculos.indexOf(id); if (k >= 0 && (!solo || solo === id)) uM.value[k] = (solo ? 1 : i < 2 ? 1 : .55) * pulso })
    uH.value.fill(0)
    if (fijos) { uM.value.fill(0); fijos.forEach(id => { if (id.startsWith('h:')) { const k = RIG.huesos.findIndex(h => h.n === id.slice(2)); if (k >= 0) uH.value[k] = .95 } else { const k = RIG.musculos.indexOf(id); if (k >= 0) uM.value[k] = .95 } }) }
    // Cámara
    const c = media(['cadera', 'pecho'])
    objetivo.lerp(new THREE.Vector3(c.x, anim.suelo ? c.y : (anim.cam?.y ?? 45), c.z), .08)
    const suelo = !!anim.suelo
    if (vistaAct === 'giro') { if (!arrastre && ahora - ultimoArrastre > 3 && !pausado) angulo += dt * .45 }
    else {
      const angObj = vistaAct === 'frente' ? 0 : Math.PI / 2
      const altObj = vistaAct === 'arriba' ? 78 : vistaAct === 'frente' ? (suelo ? 20 : 6) : (suelo ? 8 : 6)
      // Por el camino corto hasta el ángulo pedido.
      const dA = ((angObj - angulo) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI
      angulo += dA * .08; alto += (altObj - alto) * .08
    }
    const d = (anim.cam?.dist ?? 245) * (cam.aspect < .8 ? 1.35 : 1)
    cam.position.set(objetivo.x + Math.sin(angulo) * Math.cos(rad(alto)) * d, objetivo.y + Math.sin(rad(alto)) * d, objetivo.z + Math.cos(angulo) * Math.cos(rad(alto)) * d)
    cam.lookAt(objetivo)
    r.render(escena, cam)
  }
  bucle()

  return {
    poner,
    acabado(a) { fuera.material = MAT[a]; dentro.visible = a === 'cristal' },
    vista(v) { vistaAct = v },
    pausa(on) { if (on === pausado) return; if (on) tPausa = performance.now() / 1000; else t0 += performance.now() / 1000 - tPausa; pausado = on },
    velocidad(v) { const ahora = performance.now() / 1000, u = (ahora - t0) * vel; vel = v; t0 = ahora - u / vel },
    soloMusculo(id) { solo = id },
    elegir(cb) { alElegir = cb },
    resaltar(ids) { fijos = ids },
    ir(u) { if (!anim) return; pausado = true; tPausa = t0 + u * anim.dur / vel },
    foto(a, u = .5) {
      poner(a)
      aplica(poseEn(a.claves, u).p); colocaEn(u); propsEntre(u)
      // Los dos músculos principales encendidos, sin parpadeo.
      uM.value.fill(0)
      a.musculos.forEach(([id], i) => { const k = RIG.musculos.indexOf(id); if (k >= 0 && i < 2) uM.value[k] = .9 })
      // Cámara de tres cuartos, colocada de golpe (sin el suavizado del bucle).
      const c = media(['cadera', 'pecho'])
      const o = new THREE.Vector3(c.x, a.suelo ? c.y : (a.cam?.y ?? 42), c.z)
      const ang = .6, al = rad(a.suelo ? 22 : 8), d = (a.cam?.dist ?? 245) * .95
      cam.position.set(o.x + Math.sin(ang) * Math.cos(al) * d, o.y + Math.sin(al) * d, o.z + Math.cos(ang) * Math.cos(al) * d)
      cam.lookAt(o)
      r.render(escena, cam)
      return r.domElement.toDataURL('image/png')
    },
    logo(url) {
      if (logoMesh) { escena.remove(logoMesh); logoMesh = null }
      if (!url) return
      const ld = new THREE.TextureLoader(); ld.setCrossOrigin('anonymous')
      ld.load(url, tex => {
        if (!vivo) return
        tex.colorSpace = THREE.SRGBColorSpace
        const img: any = tex.image, asp = img?.width && img?.height ? img.width / img.height : 1
        const ancho = asp >= 1 ? 36 : 36 * asp, alto = ancho / asp
        logoMesh = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .28, depthWrite: false }))
        logoMesh.rotation.x = -Math.PI / 2; logoMesh.renderOrder = 0; escena.add(logoMesh); colocaLogo()
      }, undefined, () => { /* sin logo si no se puede cargar */ })
    },
    destruir() {
      vivo = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
      el.removeEventListener('pointerdown', abajo); el.removeEventListener('pointermove', mueve)
      el.removeEventListener('pointerup', suelta); el.removeEventListener('pointercancel', suelta)
      r.dispose(); geo.dispose(); r.domElement.remove()
    },
  }
}
