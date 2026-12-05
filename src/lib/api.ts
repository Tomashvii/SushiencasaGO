import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Adicion, Categoria, ConfigDomicilio, Cotizacion, Producto } from './tipos'

export type Catalogo = { categorias: Categoria[]; productos: Producto[]; adiciones: Adicion[] }

export async function cargarCatalogo(): Promise<Catalogo> {
  const [cat, prod, adi] = await Promise.all([
    supabase.from('categorias').select('*').eq('visible', true).order('orden'),
    supabase
      .from('productos')
      .select('*, producto_adiciones(adicion_id)')
      .eq('visible', true)
      .eq('eliminado', false)
      .order('orden'),
    supabase.from('adiciones').select('*').eq('visible', true).eq('eliminado', false).order('orden'),
  ])
  for (const r of [cat, prod, adi]) if (r.error) throw r.error
  return {
    categorias: cat.data as Categoria[],
    productos: (prod.data ?? []).map(({ producto_adiciones, ...p }) => ({
      ...p,
      adiciones: (producto_adiciones as { adicion_id: string }[]).map((a) => a.adicion_id),
    })) as Producto[],
    adiciones: adi.data as Adicion[],
  }
}

export async function cargarConfig(): Promise<ConfigDomicilio> {
  const { data, error } = await supabase.from('config_domicilio').select('*').eq('id', 1).single()
  if (error) throw error
  return data as ConfigDomicilio
}

async function mensajeDeError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const cuerpo = await error.context.json()
      if (cuerpo?.error) return cuerpo.error
    } catch {
      /* respuesta sin JSON */
    }
  }
  return 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.'
}

export type ItemParaServidor = { producto_id: string; cantidad: number; adiciones: { adicion_id: string; cantidad: number }[]; nota?: string }

export async function cotizar(entrada: { lat?: number; lng?: number; items?: ItemParaServidor[]; cupon?: string | null }): Promise<Cotizacion> {
  const { data, error } = await supabase.functions.invoke('cotizar', { body: entrada })
  if (error) throw new Error(await mensajeDeError(error))
  return data as Cotizacion
}

export type PedidoCreado = { numero: number; total: number; tiempo_estimado_min: number; mensaje: string; whatsapp_url: string }

export async function crearPedido(entrada: {
  cliente: { nombre: string; telefono: string; direccion: string; direccion_detalle?: string; observaciones?: string }
  lat: number
  lng: number
  items: ItemParaServidor[]
  cupon?: string | null
}): Promise<PedidoCreado> {
  const { data, error } = await supabase.functions.invoke('crear-pedido', { body: entrada })
  if (error) throw new Error(await mensajeDeError(error))
  return data as PedidoCreado
}
