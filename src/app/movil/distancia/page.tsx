'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import CaraPaciente from '@/components/CaraPaciente'
import { supabase } from '@/lib/supabase'
import { Ic } from '@/lib/icons'
import { nombreDe } from '@/lib/movil'

/**
 * A DISTANCIA (móvil del equipo, sql/app-104): los clientes con el entreno a distancia
 * activado. De cada uno, lo que lleva hecho esta semana y si os ha escrito sin contestar.
 * Tocando uno: su semana y el chat de cada ejercicio, con vídeos.
 */
const lunes = () => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10) }

export default function MovilDistancia() {
  const [lista, setLista] = useState<any[] | null>(null)
  useEffect(() => {
    (async () => {
      const { data: ps, error } = await supabase.from('pacientes').select('id,nombre,apellidos,nombre_clinica,foto_url').eq('a_distancia', true).order('nombre')
      if (error) { setLista([]); return }
      const ids = (ps || []).map(p => p.id)
      if (!ids.length) { setLista([]); return }
      const [{ data: ses }, { data: hechas }, { data: ms }] = await Promise.all([
        supabase.from('app_distancia_sesiones').select('paciente_id,dias').in('paciente_id', ids).eq('activa', true),
        supabase.from('app_entrenos').select('paciente_id').in('paciente_id', ids).eq('origen', 'distancia').gte('fecha', lunes()),
        supabase.from('app_mensajes').select('paciente_id,de,creado').in('paciente_id', ids).neq('de', 'app').order('creado', { ascending: false }).limit(500),
      ])
      setLista((ps || []).map(p => {
        const previstas = (ses || []).filter(s => s.paciente_id === p.id).reduce((t, s) => t + (s.dias || []).length, 0)
        const hechasN = (hechas || []).filter(h => h.paciente_id === p.id).length
        const ultimo = (ms || []).find(m => m.paciente_id === p.id)
        return { ...p, previstas, hechas: hechasN, sinContestar: ultimo?.de === 'cliente', ultimo: ultimo?.creado }
      }).sort((a, b) => Number(b.sinContestar) - Number(a.sinContestar) || String(b.ultimo || '').localeCompare(String(a.ultimo || ''))))
    })()
  }, [])
  return (
    <div className="m-pag">
      <Link href="/movil" className="m-volver"><Ic name="izq" size={18}/> Hoy</Link>
      <div className="m-cab"><div><h1>A distancia</h1><small>Clientes con entreno a distancia</small></div></div>
      {lista === null ? <div className="m-vacio">Cargando…</div>
        : !lista.length ? <div className="m-vacio">Nadie tiene aún el entreno a distancia. Se activa en su ficha (Entreno › Sesiones).</div>
        : <div className="m-lista">
          {lista.map(p => (
            <Link key={p.id} href={`/movil/distancia/${p.id}`} className="m-lista-it">
              <span className="m-av"><CaraPaciente p={p}/></span>
              <span className="m-lista-m"><b>{nombreDe(p)}</b>
                <small>Esta semana {p.hechas} de {p.previstas}{p.sinContestar ? ' · 💬 te ha escrito' : ''}</small></span>
              {p.sinContestar && <span style={{ width: 9, height: 9, borderRadius: 9, background: 'var(--red)' }}/>}
              <Ic name="der" size={15} style={{ color: 'var(--bm)' }}/>
            </Link>))}
        </div>}
    </div>
  )
}
