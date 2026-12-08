import { supabase } from '@/lib/supabase'

// PASAR DE PANTALLA SIN ESPERAR. Lo último que llegó de cada consulta se guarda en memoria
// mientras la app está abierta: al volver a una pantalla se pinta al momento con eso y,
// por detrás, se pide de nuevo y se actualiza. (Solo en memoria: al recargar, se pide todo.)
const mem: Record<string, any> = {}
export const guardado = (k: string): any => mem[k]
export async function rpc(k: string) {
  const r = await supabase.rpc(k)
  if (!r.error) mem[k] = r.data
  return r
}
