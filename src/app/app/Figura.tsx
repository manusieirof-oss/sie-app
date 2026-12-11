// EL MUÑECO DE UN MOVIMIENTO: un cuerpo sencillo de perfil y el segmento que se mueve,
// con el lado derecho (verde) y el izquierdo (dorado) en su ángulo, y la zona hasta lo
// normal sombreada. Sirve para hombro, cadera, codo, rodilla, tobillo, cuello y tronco.
type T = { x: number, y: number, base: number, L: number }
const ART: Record<string, T> = {
  Hombro: { x: 50, y: 34, base: 90, L: 30 }, Codo: { x: 50, y: 56, base: 90, L: 24 }, Cadera: { x: 50, y: 70, base: 90, L: 34 },
  Rodilla: { x: 50, y: 92, base: 90, L: 24 }, Tobillo: { x: 50, y: 112, base: -90, L: 26 },
  Cuello: { x: 50, y: 28, base: -90, L: 18 }, Tronco: { x: 50, y: 70, base: -90, L: 40 },
}
const rad = (g: number) => (g * Math.PI) / 180
const pt = (a: T, ang: number, l = a.L) => [a.x + Math.cos(rad(ang)) * l, a.y + Math.sin(rad(ang)) * l]

// OJO: la normalidad se llama «norma» (no «ref»: en React «ref» es especial y rompía la pantalla).
export default function Figura({ zona, mov, der, izq, norma }: { zona: string, mov: string, der?: number | null, izq?: number | null, norma?: number | null }) {
  const a = ART[zona] || ART.Hombro
  // Hacia delante (+x) por defecto; la extensión, la flexión plantar y la flexión de rodilla, hacia atrás.
  const atras = /extensi|plantar/i.test(mov) || (zona === 'Rodilla' && /flexi/i.test(mov))
  const s = (a.base > 0 ? -1 : 1) * (atras ? -1 : 1)
  const ang = (v: number) => a.base + s * v
  const arco = (v: number) => { const [x1, y1] = pt(a, a.base, a.L + 6), [x2, y2] = pt(a, ang(v), a.L + 6); return `M${a.x} ${a.y}L${x1} ${y1}A${a.L + 6} ${a.L + 6} 0 ${v > 180 ? 1 : 0} ${s > 0 ? 1 : 0} ${x2} ${y2}Z` }
  const seg = (v: number, c: string, d?: string) => { const [x, y] = pt(a, ang(v)); return <line x1={a.x} y1={a.y} x2={x} y2={y} stroke={c} strokeWidth={4} strokeLinecap="round" strokeDasharray={d}/> }
  return (
    <svg viewBox="0 0 100 130" width="100%" height="100%" aria-hidden>
      {/* cuerpo de perfil, en gris */}
      <g stroke="#C9D6D4" strokeWidth={4} strokeLinecap="round" fill="none">
        <circle cx={50} cy={16} r={8}/><line x1={50} y1={26} x2={50} y2={70}/>
        {zona !== 'Hombro' && zona !== 'Codo' && <line x1={50} y1={34} x2={50} y2={64}/>}
        {zona !== 'Cadera' && zona !== 'Rodilla' && zona !== 'Tobillo' && <><line x1={50} y1={70} x2={50} y2={112}/></>}
        {(zona === 'Rodilla') && <line x1={50} y1={70} x2={50} y2={92}/>}
        {(zona === 'Tobillo') && <><line x1={50} y1={70} x2={50} y2={112}/><line x1={46} y1={114} x2={66} y2={114}/></>}
        {zona === 'Codo' && <line x1={50} y1={34} x2={50} y2={56}/>}
      </g>
      {norma != null && norma > 0 && <path d={arco(Math.min(norma, 200))} fill="#F2C14E" opacity={.22}/>}
      {izq != null && seg(izq, '#E0A12E', '5 3')}
      {der != null && seg(der, '#3F8F95')}
      <circle cx={a.x} cy={a.y} r={3.5} fill="#1F4A50"/>
    </svg>
  )
}
