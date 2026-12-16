'use client'
/**
 * CÓMO Y CUÁNDO LE MOLESTA. Antes eran seis opciones sueltas (en reposo, al moverse…) y
 * faltaba lo más habitual: «a veces», «por la mañana», «al día siguiente», «tirantez»…
 * Ahora van por grupos y se marcan varias. Se guarda como texto «A veces · Con carga ·
 * Tirantez» en el mismo campo (molestias.sensacion), así lo de antes se sigue leyendo.
 */
export const CUANDO_GRUPOS: [string, string[]][] = [
  ['Frecuencia', ['Siempre', 'A menudo', 'A veces', 'En ocasiones', 'Rara vez']],
  ['Momento', ['Al despertar', 'Por la mañana', 'Por la tarde', 'Por la noche', 'Al día siguiente', 'Tras estar sentado', 'Tras estar de pie']],
  ['Con qué', ['En reposo', 'Al moverse', 'Con carga', 'Al caminar', 'Al correr', 'En escaleras', 'Al agacharse', 'Al girar', 'Al levantar peso', 'Por encima de la cabeza', 'Durante el ejercicio', 'Después del ejercicio']],
  ['Cómo es', ['Punzante', 'Sordo', 'Pinchazo', 'Tirantez', 'Quemazón', 'Hormigueo', 'Irradia', 'Rigidez', 'Inestabilidad']],
]
export const leerCuando = (v?: string | null) => String(v || '').split(/\s*[·,]\s*/).map(x => x.trim()).filter(Boolean)

export default function ElegirCuando({ valor, onCambio }: { valor?: string | null, onCambio: (v: string) => void }) {
  const sel = leerCuando(valor)
  const conocidas = new Set(CUANDO_GRUPOS.flatMap(g => g[1]))
  const otras = sel.filter(x => !conocidas.has(x))
  const toca = (o: string) => onCambio((sel.includes(o) ? sel.filter(x => x !== o) : [...sel, o]).join(' · '))
  const chip = (o: string) => {
    const on = sel.includes(o)
    return <span key={o} onClick={() => toca(o)} style={{ fontSize: 11, padding: '3px 9px', borderRadius: 99, cursor: 'pointer',
      border: `1px solid ${on ? 'var(--g)' : 'var(--bd)'}`, background: on ? 'var(--g)' : 'var(--w)', color: on ? '#fff' : 'var(--gr)' }}>{o}</span>
  }
  return (
    <div style={{ display: 'grid', gap: 6, marginTop: 4 }}>
      {CUANDO_GRUPOS.map(([t, os]) => (
        <div key={t} style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 10.5, color: 'var(--grl)', width: 74, flex: 'none' }}>{t}</span>
          {os.map(chip)}
        </div>
      ))}
      {/* Lo apuntado antes con otro texto se conserva y se puede quitar. */}
      {otras.length > 0 && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 10.5, color: 'var(--grl)', width: 74, flex: 'none' }}>Otras</span>{otras.map(chip)}</div>}
    </div>
  )
}
