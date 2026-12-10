// POST { cliente, lat, lng, items, cupon } → recalcula todo, guarda el pedido y devuelve el enlace de WhatsApp.
import { clienteServicio, cors, cotizar, ErrorPedido, ipDe, json, limitar, manejarError } from '../_shared/servidor.ts'
import { enlaceWhatsApp, mensajeWhatsApp } from '../_shared/pedido.ts'

type Cliente = { nombre?: string; telefono?: string; direccion?: string; direccion_detalle?: string; observaciones?: string }

function texto(valor: unknown, min: number, max: number, campo: string): string {
  const t = typeof valor === 'string' ? valor.trim() : ''
  if (t.length < min) throw new ErrorPedido(`Falta ${campo}`)
  return t.slice(0, max)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
  try {
    const db = clienteServicio()
    await limitar(db, `pedido:${ipDe(req)}`, 6, 600)
    const entrada = await req.json()
    const cliente: Cliente = entrada.cliente ?? {}
    const nombre = texto(cliente.nombre, 2, 80, 'tu nombre')
    const telefono = texto(cliente.telefono, 7, 20, 'tu teléfono').replace(/[^\d+ ]/g, '')
    if (telefono.replace(/\D/g, '').length < 7) throw new ErrorPedido('Revisa tu número de teléfono')
    const direccion = texto(cliente.direccion, 5, 200, 'la dirección de entrega')
    const detalle = typeof cliente.direccion_detalle === 'string' ? cliente.direccion_detalle.trim().slice(0, 120) || null : null
    const observaciones = typeof cliente.observaciones === 'string' ? cliente.observaciones.trim().slice(0, 500) || null : null
    if (entrada.lat === undefined || entrada.lng === undefined) throw new ErrorPedido('Marca tu dirección en el mapa')

    await limitar(db, `pedido-tel:${telefono.replace(/\D/g, '')}`, 4, 600)
    const c = await cotizar(db, entrada)
    if (!c.dentro_cobertura || !c.domicilio) throw new ErrorPedido('Tu dirección está fuera de nuestra zona de cobertura')
    if (!c.items.length) throw new ErrorPedido('El carrito está vacío')
    if (c.cupon && !c.cupon.valido) throw new ErrorPedido(c.cupon.motivo ?? 'El cupón no es válido')

    if (c.cupon?.valido) {
      const { data: usado, error } = await db.rpc('usar_cupon', { p_codigo: c.cupon.codigo })
      if (error) throw error
      if (!usado) throw new ErrorPedido('El cupón ya alcanzó su límite de usos')
    }

    const cuponUsado = c.cupon?.valido ? c.cupon.codigo : null
    const devolverCupon = async () => {
      if (cuponUsado) await db.rpc('devolver_cupon', { p_codigo: cuponUsado })
    }

    const { data: pedido, error: errorPedido } = await db
      .from('pedidos')
      .insert({
        cliente_nombre: nombre,
        cliente_telefono: telefono,
        direccion,
        direccion_detalle: detalle,
        observaciones,
        lat: Number(entrada.lat),
        lng: Number(entrada.lng),
        subtotal: c.subtotal,
        descuento: c.descuento,
        cupon_codigo: c.cupon?.valido ? c.cupon.codigo : null,
        domicilio_km: c.domicilio.km,
        domicilio_minutos: c.domicilio.minutos_ruta,
        fuente_distancia: c.domicilio.fuente,
        tarifa_base: c.domicilio.tarifa_base,
        franja: c.domicilio.franja,
        multiplicador: c.domicilio.multiplicador,
        domicilio_total: c.domicilio.domicilio,
        total: c.total,
        tiempo_estimado_min: c.domicilio.tiempo_estimado_min,
      })
      .select('id, numero')
      .single()
    if (errorPedido) {
      await devolverCupon()
      throw errorPedido
    }

    try {
    for (const item of c.items) {
      const { data: fila, error } = await db
        .from('pedido_items')
        .insert({
          pedido_id: pedido.id,
          producto_id: item.producto_id,
          nombre: item.nombre,
          precio_unitario: item.precio_unitario,
          cantidad: item.cantidad,
          nota: item.nota,
          // Solo se manda si hay sabores, para no fallar en una base sin la columna.
          ...(item.sabores.length ? { sabores: item.sabores } : {}),
          subtotal: item.subtotal,
        })
        .select('id')
        .single()
      if (error) throw error
      if (item.adiciones.length) {
        const { error: e2 } = await db.from('pedido_item_adiciones').insert(
          item.adiciones.map((a) => ({
            pedido_item_id: fila.id,
            adicion_id: a.adicion_id,
            nombre: a.nombre,
            tipo: a.tipo,
            precio: a.precio,
            cantidad: a.cantidad,
          })),
        )
        if (e2) throw e2
      }
    }
    } catch (e) {
      // Sin transacción entre llamadas: si falla un ítem se borra el pedido (los ítems caen en cascada).
      await db.from('pedidos').delete().eq('id', pedido.id)
      await devolverCupon()
      throw e
    }

    const mensaje = mensajeWhatsApp({
      numero: pedido.numero,
      cliente_nombre: nombre,
      cliente_telefono: telefono,
      direccion,
      direccion_detalle: detalle,
      observaciones,
      items: c.items,
      subtotal: c.subtotal,
      descuento: c.descuento,
      cupon_codigo: c.cupon?.valido ? c.cupon.codigo : null,
      domicilio: c.domicilio.domicilio,
      franja: c.domicilio.franja,
      total: c.total,
      tiempo_estimado_min: c.domicilio.tiempo_estimado_min,
      nombre_negocio: c.config.nombre_negocio,
    })

    return json({
      numero: pedido.numero,
      total: c.total,
      tiempo_estimado_min: c.domicilio.tiempo_estimado_min,
      mensaje,
      whatsapp_url: enlaceWhatsApp(c.config.whatsapp_numero, mensaje),
    })
  } catch (e) {
    return manejarError(e)
  }
})
