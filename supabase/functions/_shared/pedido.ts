// Cálculo de totales, cupones y mensaje de WhatsApp (lógica pura).

export type ProductoPrecio = { id: string; nombre: string; precio: number; adiciones_permitidas: string[] }
export type AdicionPrecio = { id: string; nombre: string; tipo: 'extra' | 'salsa'; precio: number }

export type ItemSolicitado = {
  producto_id: string
  cantidad: number
  adiciones?: { adicion_id: string; cantidad?: number }[]
  nota?: string
}

export type ItemCalculado = {
  producto_id: string
  nombre: string
  precio_unitario: number
  cantidad: number
  adiciones: { adicion_id: string; nombre: string; tipo: 'extra' | 'salsa'; precio: number; cantidad: number }[]
  nota: string | null
  subtotal: number
}

export type Cupon = {
  codigo: string
  tipo: 'porcentaje' | 'fijo'
  valor: number
  vigente_desde: string | null
  vigente_hasta: string | null
  usos_maximos: number | null
  usos: number
  activo: boolean
  incluye_domicilio: boolean
}

export class ErrorPedido extends Error {
  estado: number
  constructor(mensaje: string, estado = 400) {
    super(mensaje)
    this.estado = estado
  }
}

export const MAXIMO_LINEAS = 40

export function calcularItems(
  solicitados: ItemSolicitado[],
  productos: Map<string, ProductoPrecio>,
  adiciones: Map<string, AdicionPrecio>,
): ItemCalculado[] {
  if (!solicitados.length) throw new ErrorPedido('El carrito está vacío')
  if (solicitados.length > MAXIMO_LINEAS) throw new ErrorPedido('El pedido tiene demasiados productos distintos')
  return solicitados.map((s) => {
    const producto = productos.get(s.producto_id)
    if (!producto) throw new ErrorPedido('Uno de los productos ya no está disponible')
    const cantidad = Math.floor(Number(s.cantidad))
    if (!(cantidad >= 1 && cantidad <= 50)) throw new ErrorPedido('Cantidad no válida')
    if ((s.adiciones ?? []).length > 20) throw new ErrorPedido('Demasiadas adiciones en un producto')
    const extras = (s.adiciones ?? []).map((a) => {
      const adicion = adiciones.get(a.adicion_id)
      if (!adicion || !producto.adiciones_permitidas.includes(a.adicion_id)) {
        throw new ErrorPedido(`Una adición de ${producto.nombre} ya no está disponible`)
      }
      const cant = adicion.tipo === 'salsa' ? 1 : Math.floor(Number(a.cantidad ?? 1))
      if (!(cant >= 1 && cant <= 20)) throw new ErrorPedido('Cantidad de adición no válida')
      return { adicion_id: adicion.id, nombre: adicion.nombre, tipo: adicion.tipo, precio: adicion.precio, cantidad: cant }
    })
    const precioUnitario = producto.precio + extras.reduce((t, e) => t + e.precio * e.cantidad, 0)
    return {
      producto_id: producto.id,
      nombre: producto.nombre,
      precio_unitario: precioUnitario,
      cantidad,
      adiciones: extras,
      nota: s.nota?.trim().slice(0, 200) || null,
      subtotal: precioUnitario * cantidad,
    }
  })
}

/** Devuelve el motivo si el cupón no sirve, o null si es válido. */
export function motivoCuponInvalido(cupon: Cupon | null, ahora: Date): string | null {
  if (!cupon || !cupon.activo) return 'El cupón no existe o no está activo'
  if (cupon.vigente_desde && new Date(cupon.vigente_desde) > ahora) return 'El cupón todavía no está vigente'
  if (cupon.vigente_hasta && new Date(cupon.vigente_hasta) < ahora) return 'El cupón ya venció'
  if (cupon.usos_maximos !== null && cupon.usos >= cupon.usos_maximos) return 'El cupón ya alcanzó su límite de usos'
  return null
}

export function calcularDescuento(cupon: Cupon, subtotal: number, domicilio: number): number {
  const base = cupon.incluye_domicilio ? subtotal + domicilio : subtotal
  const descuento = cupon.tipo === 'porcentaje' ? Math.floor((base * Math.min(cupon.valor, 100)) / 100) : cupon.valor
  return Math.max(0, Math.min(descuento, base))
}

export function formatoPesos(valor: number): string {
  return '$' + Math.round(valor).toLocaleString('es-CO').replace(/,/g, '.')
}

export type DatosMensaje = {
  numero: number
  cliente_nombre: string
  cliente_telefono: string
  direccion: string
  direccion_detalle: string | null
  observaciones: string | null
  items: ItemCalculado[]
  subtotal: number
  descuento: number
  cupon_codigo: string | null
  domicilio: number
  franja: string
  total: number
  tiempo_estimado_min: number
  nombre_negocio: string
}

/** Mensaje que se abre en WhatsApp (formato del punto 4 de la cotización + detalle del pedido). */
export function mensajeWhatsApp(d: DatosMensaje): string {
  const lineas = d.items.map((i) => {
    const extras = i.adiciones
      .map((a) => (a.tipo === 'extra' && a.cantidad > 1 ? `${a.cantidad}× ${a.nombre}` : a.nombre))
      .join(', ')
    return `• ${i.cantidad} × ${i.nombre}${extras ? ` (${extras})` : ''}${i.nota ? ` — ${i.nota}` : ''}: ${formatoPesos(i.subtotal)}`
  })
  const direccion = d.direccion_detalle ? `${d.direccion} (${d.direccion_detalle})` : d.direccion
  return [
    `Hola ${d.cliente_nombre}, confirmamos tu pedido #${d.numero} ✅`,
    `🛵 Dirección de entrega: ${direccion}`,
    `⏰ Tiempo estimado: ${d.tiempo_estimado_min} minutos`,
    '',
    ...lineas,
    '',
    `Subtotal: ${formatoPesos(d.subtotal)}`,
    ...(d.descuento > 0 ? [`Descuento${d.cupon_codigo ? ` (${d.cupon_codigo})` : ''}: -${formatoPesos(d.descuento)}`] : []),
    `Domicilio${d.franja !== 'Normal' ? ` (${d.franja})` : ''}: ${formatoPesos(d.domicilio)}`,
    `Total: ${formatoPesos(d.total)}`,
    ...(d.observaciones ? ['', `📝 Observaciones: ${d.observaciones}`] : []),
    `📞 Teléfono: ${d.cliente_telefono}`,
    '',
    `¡Gracias por tu compra! ${d.nombre_negocio}`,
  ].join('\n')
}

export function enlaceWhatsApp(numeroNegocio: string, mensaje: string): string {
  const digitos = numeroNegocio.replace(/\D/g, '')
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`
}
