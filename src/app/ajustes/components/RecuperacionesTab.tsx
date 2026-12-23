'use client'
import { Ic } from '@/lib/icons'
import { leerTablaTexto, ROMANO } from '@/lib/fuerzaMes'

export default function RecuperacionesTab({ ajustes, set }: any) {
  return (
    <div className="card">
      <div className="card-title"><span className="ct-l"><Ic name="recuperar"/> Política de recuperaciones</span></div>
      <div style={{marginBottom:12}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'10px 12px',background:'var(--bl)',borderRadius:'var(--rl)',border:'1px solid var(--bd)'}}>
          <div>
            <div style={{fontSize:11,fontWeight:400,color:'var(--n)'}}>Permitir recuperaciones</div>
            <div style={{fontSize:9,color:'var(--grl)',fontWeight:300}}>Los pacientes pueden recuperar clases perdidas</div>
          </div>
          <button onClick={()=>set('recuperaciones_activas',ajustes.recuperaciones_activas==='true'?'false':'true')}
            style={{width:40,height:22,borderRadius:99,background:ajustes.recuperaciones_activas==='true'?'var(--g)':'var(--bm)',border:'none',cursor:'pointer',transition:'background .2s',position:'relative'}}>
            <div style={{width:16,height:16,borderRadius:'50%',background:'#fff',position:'absolute',top:3,transition:'left .2s',left:ajustes.recuperaciones_activas==='true'?'21px':'3px',boxShadow:'0 1px 3px rgba(0,0,0,.2)'}}/>
          </button>
        </div>
      </div>
      {/* LA FUERZA DEL MES (lib/fuerzaMes): en qué cita del mes va cada fuerza, según los días del bono. */}
      {(() => {
        const t = leerTablaTexto(ajustes.fuerza_mes)
        const poner = (d: number, k: number, v: string) => {
          const fila = [...(t[String(d)] || [])]; const n = Math.max(0, Math.floor(Number(v) || 0))
          if (n) fila[k] = n; else fila.length = Math.min(fila.length, k)
          set('fuerza_mes', JSON.stringify({ ...t, [d]: fila.filter(Boolean) }))
        }
        return (
          <div style={{marginBottom:12,padding:'10px 12px',background:'var(--bl)',borderRadius:'var(--rl)',border:'1px solid var(--bd)'}}>
            <div style={{fontSize:11,fontWeight:400,color:'var(--n)'}}>La fuerza del mes</div>
            <div style={{fontSize:9,color:'var(--grl)',fontWeight:300,marginBottom:8}}>En qué cita del mes va cada sesión de fuerza, según los días a la semana del bono. Se colocan desde Programar › «Fuerza del mes». Van con estrella: si falta, pasa a la siguiente clase, pero no al mes siguiente. Vacío = no lleva.</div>
            <table style={{borderCollapse:'collapse',fontSize:11}}>
              <thead><tr><th style={{textAlign:'left',padding:'2px 8px 2px 0',fontWeight:400}}>Días/semana</th>{[1,2,3].map(k=><th key={k} style={{fontWeight:400,padding:'2px 6px'}}>Fuerza {ROMANO[k]}<br/><small style={{color:'var(--grl)'}}>cita n.º</small></th>)}</tr></thead>
              <tbody>{[1,2,3,4,5].map(d=>(
                <tr key={d}><td style={{padding:'2px 8px 2px 0'}}>{d} día{d===1?'':'s'}</td>
                  {[0,1,2].map(k=><td key={k} style={{padding:'2px 6px'}}><input className="input" type="number" min={1} max={25} style={{width:58}}
                    value={(t[String(d)]||[])[k]??''} disabled={k>0 && !(t[String(d)]||[])[k-1]} onChange={e=>poner(d,k,e.target.value)}/></td>)}
                </tr>))}</tbody>
            </table>
          </div>
        )
      })()}
      {/* LAS SESIONES CORREN CON LAS CITAS (lib/correrSesiones). Cada centro decide. */}
      <div style={{marginBottom:12}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:'10px 12px',background:'var(--bl)',borderRadius:'var(--rl)',border:'1px solid var(--bd)'}}>
          <div>
            <div style={{fontSize:11,fontWeight:400,color:'var(--n)'}}>Las sesiones corren con las citas</div>
            <div style={{fontSize:9,color:'var(--grl)',fontWeight:300,lineHeight:1.5}}>
              Si falta, cancela o se borra una cita, su sesión pasa a la siguiente y empuja a las demás. Si se añade una clase suelta (recuperación, extra), tira de ellas. Si una cita cambia de día, coge la sesión que le toca. Las sesiones con candado 🔒 no se mueven.
            </div>
          </div>
          <button onClick={()=>set('sesiones_corren',ajustes.sesiones_corren==='true'?'false':'true')}
            style={{flexShrink:0,width:40,height:22,borderRadius:99,background:ajustes.sesiones_corren==='true'?'var(--g)':'var(--bm)',border:'none',cursor:'pointer',transition:'background .2s',position:'relative'}}>
            <div style={{width:16,height:16,borderRadius:'50%',background:'#fff',position:'absolute',top:3,transition:'left .2s',left:ajustes.sesiones_corren==='true'?'21px':'3px',boxShadow:'0 1px 3px rgba(0,0,0,.2)'}}/>
          </button>
        </div>
      </div>
      {/* SESION VIVA: a los cuantos dias avisa de que una sesion lleva mucho activa. */}
      <div className="field" style={{marginBottom:12}}>
        <label>Avisar cuando una sesión lleve activa (días)</label>
        <input className="input" type="number" min={7} value={ajustes.sesion_aviso_dias||'90'} onChange={e=>set('sesion_aviso_dias',e.target.value)} style={{maxWidth:120}}/>
        <div style={{fontSize:9,color:'var(--grl)',marginTop:3}}>En la ficha sale «⏱ N días» en la sesión. Solo avisa: finalizarla lo decides tú.</div>
      </div>
      {/* APP DE CLIENTES (sql/app-17): avisar de que no viene y de molestias. */}
      {([['app_falta_activa', 'App: pueden avisar de que no vienen', 'Desde su app. Su cita pasa a Cancelada (con aviso), como si llamaran al centro.'],
         ['app_molestia_activa', 'App: pueden avisar de molestias', 'Marcan la zona, cuánto les duele y qué les pasa. Os llega a su ficha (Salud · Actualmente).']] as const).map(([k, t, d]) => (
        <div key={k} style={{marginBottom:12}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:'10px 12px',background:'var(--bl)',borderRadius:'var(--rl)',border:'1px solid var(--bd)'}}>
            <div>
              <div style={{fontSize:11,fontWeight:400,color:'var(--n)'}}>{t}</div>
              <div style={{fontSize:9,color:'var(--grl)',fontWeight:300,lineHeight:1.5}}>{d}</div>
            </div>
            <button onClick={()=>set(k,ajustes[k]==='false'?'true':'false')}
              style={{flexShrink:0,width:40,height:22,borderRadius:99,background:ajustes[k]!=='false'?'var(--g)':'var(--bm)',border:'none',cursor:'pointer',transition:'background .2s',position:'relative'}}>
              <div style={{width:16,height:16,borderRadius:'50%',background:'#fff',position:'absolute',top:3,transition:'left .2s',left:ajustes[k]!=='false'?'21px':'3px',boxShadow:'0 1px 3px rgba(0,0,0,.2)'}}/>
            </button>
          </div>
        </div>
      ))}
      {ajustes.app_falta_activa!=='false'&&(
        <div className="field" style={{marginBottom:12}}>
          <label>App: hasta cuántas horas antes de la clase pueden avisar</label>
          <input className="input" type="number" min={0} value={ajustes.app_falta_horas??'2'} onChange={e=>set('app_falta_horas',e.target.value)} style={{maxWidth:120}}/>
          <div style={{fontSize:9,color:'var(--grl)',marginTop:3}}>0 = hasta la hora de la clase. Más tarde, la app les dice que llamen al centro.</div>
        </div>
      )}
      {ajustes.recuperaciones_activas==='true'&&(
        <div className="g2">
          <div className="field">
            <label>Plazo máximo para recuperar (días)</label>
            <input className="input" type="number" value={ajustes.recuperaciones_plazo_dias||'30'} onChange={e=>set('recuperaciones_plazo_dias',e.target.value)}/>
            <div style={{fontSize:9,color:'var(--grl)',marginTop:3}}>Si el paciente se da de baja, pierde las recuperaciones pendientes</div>
          </div>
          <div className="field">
            <label>Máximo recuperaciones por mes</label>
            <input className="input" type="number" value={ajustes.recuperaciones_max_mes||'0'} onChange={e=>set('recuperaciones_max_mes',e.target.value)}/>
            <div style={{fontSize:9,color:'var(--grl)',marginTop:3}}>0 = sin límite</div>
          </div>
          <div className="field" style={{gridColumn:'1/-1'}}>
            <label>Aviso mínimo para que la falta sea recuperable (horas)</label>
            <input className="input" type="number" value={ajustes.recuperaciones_aviso_horas||'0'} onChange={e=>set('recuperaciones_aviso_horas',e.target.value)}/>
            <div style={{fontSize:9,color:'var(--grl)',marginTop:3}}>0 = siempre recuperable independientemente del aviso</div>
          </div>
        </div>
      )}
    </div>
  )
}
