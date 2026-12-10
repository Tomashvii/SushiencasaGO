export type Categoria = { id: string; nombre: string; slug: string; orden: number; visible: boolean }

export type Adicion = {
  id: string
  nombre: string
  descripcion: string
  tipo: 'extra' | 'salsa'
  precio: number
  foto_url: string | null
  visible: boolean
  eliminado: boolean
  orden: number
}

export type Producto = {
  id: string
  categoria_id: string
  nombre: string
  descripcion: string
  precio: number
  foto_url: string | null
  visible: boolean
  eliminado: boolean
  orden: number
  adiciones: string[] // ids de adiciones permitidas
  grupos?: GrupoSabores[] // p. ej. combos: "Elige 2 rollos classic"
}

export type GrupoSabores = { id?: string; nombre: string; categoria_id: string; cantidad: number; orden: number }

export type Cupon = {
  id: string
  codigo: string
  descripcion: string
  tipo: 'porcentaje' | 'fijo'
  valor: number
  vigente_desde: string | null
  vigente_hasta: string | null
  usos_maximos: number | null
  usos: number
  activo: boolean
  incluye_domicilio: boolean
}

export type ConfigDomicilio = {
  id: number
  nombre_negocio: string
  whatsapp_numero: string
  origen_direccion: string
  origen_lat: number
  origen_lng: number
  cobertura: unknown
  tarifa_minima: number
  tarifa_maxima: number
  redondeo: number
  valor_km_adicional: number
  factor_haversine: number
  minutos_por_km: number
  minutos_preparacion: number
  recargo_manual_activo: boolean
  recargo_manual_nombre: string
  recargo_manual_multiplicador: number
  recargo_manual_factor_tiempo: number
  recargo_manual_hasta: string | null
}

export type TarifaRango = { id: string; km_desde: number; km_hasta: number | null; tarifa: number }

export type TarifaFranja = {
  id: string
  nombre: string
  dias: number[]
  incluye_festivos: boolean
  hora_inicio: string
  hora_fin: string
  multiplicador: number
  factor_tiempo: number
  activa: boolean
}

export type EstadoPedido = 'nuevo' | 'en_preparacion' | 'listo' | 'entregado' | 'cancelado'

export type PedidoItemAdicion = { id: string; nombre: string; tipo: 'extra' | 'salsa'; precio: number; cantidad: number }
export type PedidoItem = {
  id: string
  nombre: string
  precio_unitario: number
  cantidad: number
  nota: string | null
  subtotal: number
  sabores?: { grupo: string; nombre: string; cantidad: number }[]
  pedido_item_adiciones: PedidoItemAdicion[]
}

export type Pedido = {
  id: string
  numero: number
  cliente_nombre: string
  cliente_telefono: string
  direccion: string
  direccion_detalle: string | null
  observaciones: string | null
  lat: number
  lng: number
  subtotal: number
  descuento: number
  cupon_codigo: string | null
  domicilio_km: number
  domicilio_minutos: number
  fuente_distancia: string
  tarifa_base: number
  franja: string
  multiplicador: number
  domicilio_total: number
  total: number
  tiempo_estimado_min: number
  estado: EstadoPedido
  creado_en: string
  actualizado_en: string
  pedido_items?: PedidoItem[]
}

export type CotizacionDomicilio = {
  km: number
  minutos_ruta: number
  fuente: 'ors' | 'haversine' | 'cache'
  tarifa_base: number
  franja: string
  multiplicador: number
  factor_tiempo: number
  domicilio: number
  tiempo_estimado_min: number
}

export type Cotizacion = {
  dentro_cobertura: boolean
  domicilio: CotizacionDomicilio | null
  subtotal: number
  descuento: number
  cupon: { codigo: string; valido: boolean; motivo: string | null } | null
  total: number
  cotizado_en: string
}

export const ESTADOS: { valor: EstadoPedido; nombre: string }[] = [
  { valor: 'nuevo', nombre: 'Nuevo' },
  { valor: 'en_preparacion', nombre: 'En preparación' },
  { valor: 'listo', nombre: 'Listo' },
  { valor: 'entregado', nombre: 'Entregado' },
  { valor: 'cancelado', nombre: 'Cancelado' },
]
