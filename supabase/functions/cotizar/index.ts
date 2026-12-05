// POST { lat, lng, items?, cupon? } → cobertura, domicilio dinámico y totales calculados en el servidor.
import { clienteServicio, cors, cotizar, json, manejarError } from '../_shared/servidor.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
  try {
    const entrada = await req.json()
    const { config: _config, ...cotizacion } = await cotizar(clienteServicio(), entrada)
    return json(cotizacion)
  } catch (e) {
    return manejarError(e)
  }
})
