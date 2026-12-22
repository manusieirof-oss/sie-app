/* FIGURAS DE LOS RETOS (provisionales, 22 dic): luego irá la figura de cada entrenador. */
const L = (x1: number, y1: number, x2: number, y2: number, w = 13) => <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={w}/>
const H = (x: number, y: number) => <circle cx={x} cy={y} r={11} stroke="none"/>
const F: Record<string, JSX.Element> = {
  fuerza: <>{H(60, 30)}{L(60, 44, 58, 92, 16)}{L(58, 92, 38, 120)}{L(38, 120, 44, 152)}{L(58, 92, 80, 120)}{L(80, 120, 76, 152)}{L(60, 52, 34, 76, 11)}{L(34, 76, 22, 52, 10)}{L(60, 52, 86, 76, 11)}{L(86, 76, 98, 52, 10)}<line x1={6} y1={50} x2={114} y2={50} strokeWidth={6}/><rect x={0} y={36} width={10} height={28} rx={3} stroke="none"/><rect x={110} y={36} width={10} height={28} rx={3} stroke="none"/></>,
  espalda: <>{H(30, 70)}{L(42, 74, 86, 78, 16)}{L(44, 78, 40, 112, 11)}{L(86, 80, 90, 112, 12)}{L(90, 112, 118, 112, 11)}{L(42, 74, 6, 60, 10)}{L(86, 78, 120, 64, 11)}</>,
  reto: <>{H(70, 22)}{L(66, 36, 56, 84, 15)}{L(56, 84, 82, 104)}{L(82, 104, 74, 140)}{L(56, 84, 36, 108)}{L(36, 108, 14, 104)}{L(64, 46, 88, 64, 10)}{L(88, 64, 104, 48, 9)}{L(62, 46, 40, 60, 10)}{L(40, 60, 30, 80, 9)}</>,
  movilidad: <>{H(56, 22)}{L(56, 36, 58, 86, 15)}{L(58, 86, 30, 116)}{L(30, 116, 20, 150)}{L(58, 86, 96, 104)}{L(96, 104, 118, 96)}{L(56, 44, 34, 10, 10)}{L(56, 44, 82, 12, 10)}</>,
}
export const FIGURAS = Object.keys(F)
export default function FiguraReto({ f, color, className }: { f: string, color: string, className?: string }) {
  return <svg className={className} viewBox="0 0 120 160" fill={color} stroke={color} strokeLinecap="round" aria-hidden>{F[f] || F.fuerza}</svg>
}
/** Color de la figura según el fondo (claro sobre oscuro). */
export const colorFigura = (f: string) => f === 'fuerza' ? '#F2B33D' : f === 'reto' ? '#FFF3D6' : '#FFFFFF'
