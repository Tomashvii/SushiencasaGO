// Utilidades de servidor para las Edge Functions (Deno).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  calcularDomicilio,
  claveCache,
  dentroDeCobertura,
  distanciaRespaldo,
  franjaVigente,
  type ConfigDomicilio,
  type CotizacionDomicilio,
  type Distancia,
  type Franja,
  type Rango,
} from './tarifa.ts'
import {
  calcularDescuento,
  calcularItems,
  ErrorPedido,
  motivoCuponInvalido,
  type AdicionPrecio,
  type Cupon,
  type GrupoSabores,
  type SaborDisponible,
  type ItemCalculado,
  type ItemSolicitado,
  type ProductoPrecio,
} from './pedido.ts'

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(cuerpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...cors, 'Content-Type': 'application/json' } })
}

export function clienteServicio(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
}

/** IP del cliente según el proxy de Supabase. */
export function ipDe(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || 'desconocida'
}

/** Lanza ErrorPedido si la clave superó su cupo (máximo de solicitudes por ventana de segundos). */
export async function limitar(db: SupabaseClient, clave: string, maximo: number, segundos: number): Promise<void> {
  const { data, error } = await db.rpc('permitir_solicitud', { p_clave: clave, p_maximo: maximo, p_segundos: segundos })
  if (error) {
    // Si el control falla no se bloquea la venta; queda en el registro.
    console.error('limite de solicitudes no disponible', error)
    return
  }
  if (data === false) throw new ErrorPedido('Hiciste demasiadas solicitudes seguidas. Espera un momento e intenta de nuevo.', 429)
}

export type ConfigCompleta = ConfigDomicilio & { nombre_negocio: string; whatsapp_numero: string }

export async function cargarTarifas(db: SupabaseClient) {
  const [config, rangos, franjas, festivos] = await Promise.all([
    db.from('config_domicilio').select('*').eq('id', 1).single(),
    db.from('tarifa_rangos').select('km_desde, km_hasta, tarifa'),
    db.from('tarifa_franjas').select('*'),
    db.from('festivos').select('fecha'),
  ])
  for (const r of [config, rangos, franjas, festivos]) if (r.error) throw r.error
  const numeros = (r: Rango) => ({ km_desde: Number(r.km_desde), km_hasta: r.km_hasta === null ? null : Number(r.km_hasta), tarifa: r.tarifa })
  return {
    config: config.data as ConfigCompleta,
    rangos: (rangos.data as Rango[]).map(numeros),
    franjas: franjas.data as Franja[],
    festivos: (festivos.data as { fecha: string }[]).map((f) => f.fecha),
  }
}

const DIAS_CACHE = 30

/** Distancia por calle con openrouteservice; caché por coordenada; respaldo Haversine si falla. */
export async function obtenerDistancia(db: SupabaseClient, config: ConfigDomicilio, lat: number, lng: number): Promise<Distancia> {
  const clave = claveCache(lat, lng)
  const limite = new Date(Date.now() - DIAS_CACHE * 864e5).toISOString()
  const { data: enCache } = await db.from('distancias_cache').select('km, minutos').eq('clave', clave).gte('creado_en', limite).maybeSingle()
  if (enCache) return { km: Number(enCache.km), minutos: Number(enCache.minutos), fuente: 'cache' }

  const llave = Deno.env.get('ORS_API_KEY')
  if (llave) {
    try {
      const resp = await fetch('https://api.openrouteservice.org/v2/directions/driving-car', {
        method: 'POST',
        headers: { Authorization: llave, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ coordinates: [[config.origen_lng, config.origen_lat], [lng, lat]] }),
        signal: AbortSignal.timeout(6000),
      })
      if (resp.ok) {
        const datos = await resp.json()
        const resumen = datos?.routes?.[0]?.summary
        if (resumen && typeof resumen.distance === 'number') {
          const distancia: Distancia = { km: resumen.distance / 1000, minutos: (resumen.duration ?? 0) / 60, fuente: 'ors' }
          await db.from('distancias_cache').upsert({ clave, km: distancia.km, minutos: distancia.minutos, creado_en: new Date().toISOString() })
          return distancia
        }
      } else {
        console.warn('openrouteservice respondió', resp.status, await resp.text())
      }
    } catch (e) {
      console.warn('openrouteservice falló, se usa Haversine', e)
    }
  }
  return distanciaRespaldo(config, lat, lng)
}

export function validarCoordenadas(lat: unknown, lng: unknown): { lat: number; lng: number } {
  const la = Number(lat)
  const ln = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(ln) || Math.abs(la) > 90 || Math.abs(ln) > 180) {
    throw new ErrorPedido('Ubicación no válida: marca tu dirección en el mapa')
  }
  return { lat: la, lng: ln }
}

export type Cotizacion = {
  dentro_cobertura: boolean
  domicilio: CotizacionDomicilio | null
  items: ItemCalculado[]
  subtotal: number
  descuento: number
  cupon: { codigo: string; valido: boolean; motivo: string | null } | null
  total: number
  cotizado_en: string
}

async function cargarCatalogo(db: SupabaseClient, items: ItemSolicitado[]) {
  const idsProductos = [...new Set(items.map((i) => i.producto_id))]
  const buscar = (seleccion: string) => db.from('productos').select(seleccion).in('id', idsProductos)
  let r = await buscar('id, nombre, precio, visible, eliminado, producto_adiciones(adicion_id), producto_grupos(id, nombre, categoria_id, cantidad, orden)')
  // Base sin la migración de sabores: se sigue vendiendo sin grupos.
  if (r.error) r = await buscar('id, nombre, precio, visible, eliminado, producto_adiciones(adicion_id)')
  if (r.error) throw r.error
  // deno-lint-ignore no-explicit-any
  const productos = r.data as any[]
  const { data: adiciones, error: e2 } = await db.from('adiciones').select('id, nombre, tipo, precio, visible, eliminado')
  if (e2) throw e2
  const mapaProductos = new Map<string, ProductoPrecio>()
  for (const p of productos ?? []) {
    if (!p.visible || p.eliminado) continue
    mapaProductos.set(p.id, {
      id: p.id,
      nombre: p.nombre,
      precio: p.precio,
      adiciones_permitidas: (p.producto_adiciones as { adicion_id: string }[]).map((a) => a.adicion_id),
      grupos: (p.producto_grupos ?? []) as GrupoSabores[],
    })
  }
  const mapaAdiciones = new Map<string, AdicionPrecio>()
  for (const a of adiciones ?? []) if (a.visible && !a.eliminado) mapaAdiciones.set(a.id, a as AdicionPrecio)

  // Sabores: productos visibles de las categorías que usan los grupos de los combos pedidos
  const categorias = [...new Set([...mapaProductos.values()].flatMap((p) => (p.grupos ?? []).map((g) => g.categoria_id)))]
  const mapaSabores = new Map<string, SaborDisponible>()
  if (categorias.length) {
    const { data: sabores, error: e3 } = await db
      .from('productos')
      .select('id, nombre, categoria_id')
      .in('categoria_id', categorias)
      .eq('visible', true)
      .eq('eliminado', false)
    if (e3) throw e3
    for (const s of sabores ?? []) mapaSabores.set(s.id, s as SaborDisponible)
  }
  return { mapaProductos, mapaAdiciones, mapaSabores }
}

/** Cotización completa: siempre se recalcula en el servidor, nunca se confía en precios del cliente. */
export async function cotizar(
  db: SupabaseClient,
  entrada: { lat?: unknown; lng?: unknown; items?: ItemSolicitado[]; cupon?: string | null },
  ahora = new Date(),
): Promise<Cotizacion & { config: ConfigCompleta }> {
  const { config, rangos, franjas, festivos } = await cargarTarifas(db)

  let dentro = true
  let domicilio: CotizacionDomicilio | null = null
  if (entrada.lat !== undefined && entrada.lng !== undefined) {
    const { lat, lng } = validarCoordenadas(entrada.lat, entrada.lng)
    dentro = dentroDeCobertura(config.cobertura, lat, lng)
    if (dentro) {
      const distancia = await obtenerDistancia(db, config, lat, lng)
      domicilio = calcularDomicilio(distancia, config, rangos, franjaVigente(ahora, franjas, festivos, config))
    }
  }

  let items: ItemCalculado[] = []
  if (entrada.items?.length) {
    const { mapaProductos, mapaAdiciones, mapaSabores } = await cargarCatalogo(db, entrada.items)
    items = calcularItems(entrada.items, mapaProductos, mapaAdiciones, mapaSabores)
  }
  const subtotal = items.reduce((t, i) => t + i.subtotal, 0)
  const valorDomicilio = domicilio?.domicilio ?? 0

  let descuento = 0
  let cupon: Cotizacion['cupon'] = null
  const codigo = entrada.cupon?.trim().toUpperCase()
  if (codigo) {
    const { data } = await db.from('cupones').select('*').eq('codigo', codigo).maybeSingle()
    const motivo = motivoCuponInvalido(data as Cupon | null, ahora)
    cupon = { codigo, valido: !motivo, motivo }
    if (!motivo) descuento = calcularDescuento(data as Cupon, subtotal, valorDomicilio)
  }

  return {
    config,
    dentro_cobertura: dentro,
    domicilio,
    items,
    subtotal,
    descuento,
    cupon,
    total: Math.max(0, subtotal + valorDomicilio - descuento),
    cotizado_en: ahora.toISOString(),
  }
}

export function manejarError(e: unknown): Response {
  if (e instanceof ErrorPedido) return json({ error: e.message }, e.estado)
  if (e instanceof SyntaxError) return json({ error: 'Solicitud no válida' }, 400)
  console.error(e)
  return json({ error: 'No pudimos procesar la solicitud. Intenta de nuevo en un momento.' }, 500)
}

export { ErrorPedido }
