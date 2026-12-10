// Cálculo de totales, cupones y mensaje de WhatsApp (lógica pura).

export type GrupoSabores = { id: string; nombre: string; categoria_id: string; cantidad: number; orden?: number }
export type ProductoPrecio = { id: string; nombre: string; precio: number; adiciones_permitidas: string[]; grupos?: GrupoSabores[] }
/** Productos que se pueden elegir como sabor (p. ej. los rollos special y classic). */
export type SaborDisponible = { id: string; nombre: string; categoria_id: string }
export type AdicionPrecio = { id: string; nombre: string; tipo: 'extra' | 'salsa'; precio: number }

export type ItemSolicitado = {
  producto_id: string
  cantidad: number
  adiciones?: { adicion_id: string; cantidad?: number }[]
  sabores?: { grupo_id: string; producto_id: string; cantidad?: number }[]
  nota?: string
}

export type SaborCalculado = { grupo: string; nombre: string; cantidad: number }

export type ItemCalculado = {
  producto_id: string
  nombre: string
  precio_unitario: number
  cantidad: number
  adiciones: { adicion_id: string; nombre: string; tipo: 'extra' | 'salsa'; precio: number; cantidad: number }[]
  sabores: SaborCalculado[]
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
  saboresDisponibles: Map<string, SaborDisponible> = new Map(),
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
    const sabores = validarSabores(producto, s.sabores ?? [], saboresDisponibles)
    const precioUnitario = producto.precio + extras.reduce((t, e) => t + e.precio * e.cantidad, 0)
    return {
      producto_id: producto.id,
      nombre: producto.nombre,
      precio_unitario: precioUnitario,
      cantidad,
      adiciones: extras,
      sabores,
      nota: s.nota?.trim().slice(0, 200) || null,
      subtotal: precioUnitario * cantidad,
    }
  })
}

/** Revisa que cada grupo del combo tenga exactamente los sabores que pide y que existan. */
export function validarSabores(
  producto: ProductoPrecio,
  elegidos: NonNullable<ItemSolicitado['sabores']>,
  disponibles: Map<string, SaborDisponible>,
): SaborCalculado[] {
  const grupos = producto.grupos ?? []
  if (!grupos.length) {
    if (elegidos.length) throw new ErrorPedido(`${producto.nombre} no lleva sabores para elegir`)
    return []
  }
  if (elegidos.length > 40) throw new ErrorPedido('Demasiados sabores en un producto')
  const salida: SaborCalculado[] = []
  for (const g of [...grupos].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))) {
    let total = 0
    for (const e of elegidos.filter((x) => x.grupo_id === g.id)) {
      const sabor = disponibles.get(e.producto_id)
      if (!sabor || sabor.categoria_id !== g.categoria_id) throw new ErrorPedido(`Uno de los sabores de ${producto.nombre} ya no está disponible`)
      const cant = Math.floor(Number(e.cantidad ?? 1))
      if (!(cant >= 1 && cant <= g.cantidad)) throw new ErrorPedido('Cantidad de sabor no válida')
      total += cant
      const previo = salida.find((x) => x.grupo === g.nombre && x.nombre === sabor.nombre)
      if (previo) previo.cantidad += cant
      else salida.push({ grupo: g.nombre, nombre: sabor.nombre, cantidad: cant })
    }
    if (total !== g.cantidad) throw new ErrorPedido(`En ${producto.nombre}: ${g.nombre.toLowerCase()} (${g.cantidad})`)
  }
  if (elegidos.some((e) => !grupos.some((g) => g.id === e.grupo_id))) throw new ErrorPedido(`Revisa los sabores de ${producto.nombre}`)
  return salida
}

/** "Dragón Roll, 2× Tommy Roll" */
export function textoSabores(sabores: SaborCalculado[]): string {
  return sabores.map((s) => (s.cantidad > 1 ? `${s.cantidad}× ${s.nombre}` : s.nombre)).join(', ')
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

/** Emoji para cada plato según su nombre, para que el mensaje se lea de un vistazo. */
export function emojiDePlato(nombre: string): string {
  const n = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (/tempura|langostino|camaron|\bebi\b|furai|panko/.test(n)) return '🍤'
  if (/combo|bandeja|box|para \d|personas/.test(n)) return '🍱'
  if (/ceviche/.test(n)) return '🐟'
  if (/poke|bowl|arroz|yakimeshi/.test(n)) return '🍚'
  if (/gyoza|dumpling/.test(n)) return '🥟'
  if (/cerveza|coron|club colombia|aguila/.test(n)) return '🍺'
  if (/limonada|jugo|soda|gaseosa|\bagua\b|\bte\b|bebida|coca|cola/.test(n)) return '🥤'
  if (/edamame|spring|entrada/.test(n)) return '🥢'
  if (/nigiri|sashimi/.test(n)) return '🍙'
  return '🍣'
}

/**
 * Mensaje que el cliente envía al negocio por WhatsApp.
 * Usa *negritas* de WhatsApp y termina con los pasos para confirmar el pedido.
 */
export function mensajeWhatsApp(d: DatosMensaje): string {
  const lineas = d.items.flatMap((i) => {
    const extras = i.adiciones
      .map((a) => (a.tipo === 'extra' && a.cantidad > 1 ? `${a.cantidad}× ${a.nombre}` : a.nombre))
      .join(', ')
    return [
      `${emojiDePlato(i.nombre)} ${i.cantidad} × *${i.nombre}* — ${formatoPesos(i.subtotal)}`,
      ...(i.sabores?.length ? [`      🍣 Sabores: ${textoSabores(i.sabores)}`] : []),
      ...(extras ? [`      ↳ ${extras}`] : []),
      ...(i.nota ? [`      ✏️ ${i.nota}`] : []),
    ]
  })
  const direccion = d.direccion_detalle ? `${d.direccion} (${d.direccion_detalle})` : d.direccion
  const negocio = d.nombre_negocio.toUpperCase()
  return [
    `🍣🥢 *${negocio}* 🥢🍣`,
    '',
    `¡Hola! Soy *${d.cliente_nombre}* y quiero confirmar mi pedido *#${d.numero}* 🙌`,
    '',
    '🍱 *MI PEDIDO*',
    ...lineas,
    '',
    '🧾 *RESUMEN*',
    `Subtotal: ${formatoPesos(d.subtotal)}`,
    ...(d.descuento > 0 ? [`🎟️ Descuento${d.cupon_codigo ? ` (${d.cupon_codigo})` : ''}: -${formatoPesos(d.descuento)}`] : []),
    `🛵 Domicilio${d.franja !== 'Normal' ? ` (${d.franja})` : ''}: ${formatoPesos(d.domicilio)}`,
    `💰 *TOTAL A PAGAR: ${formatoPesos(d.total)}*`,
    '',
    '📍 *ENTREGA*',
    `Dirección: ${direccion}`,
    `Teléfono: ${d.cliente_telefono}`,
    `Tiempo estimado: ${d.tiempo_estimado_min} min después de confirmar ⏱️`,
    ...(d.observaciones ? [`📝 Observaciones: ${d.observaciones}`] : []),
    '',
    '✅ *¿QUÉ SIGUE?*',
    '1️⃣ Envía este mensaje tal como está (toca el botón Enviar ➤).',
    '2️⃣ Te respondemos por este chat para confirmar tu pedido y darte los datos de pago.',
    '3️⃣ Haz el pago y mándanos aquí la foto del comprobante 📸.',
    '4️⃣ ¡Listo! Preparamos tu sushi 🍣 y te avisamos cuando el domiciliario vaya en camino 🛵.',
    '',
    `Gracias por elegir ${d.nombre_negocio} 🧡`,
    '_Aprende · Prepara · Disfruta_',
  ].join('\n')
}

export function enlaceWhatsApp(numeroNegocio: string, mensaje: string): string {
  const digitos = numeroNegocio.replace(/\D/g, '')
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`
}
