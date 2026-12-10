// Factura en tirilla de 80 mm para imprimir desde la tablet de cocina.
import { jsPDF } from 'jspdf'
import type { Pedido } from './tipos'
import { pesos } from './formato'

const ANCHO = 80
const MARGEN = 5

export function generarFactura(pedido: Pedido, negocio = 'Sushi en Casa'): jsPDF {
  // Alto estimado según la cantidad de líneas
  const lineasItems = (pedido.pedido_items ?? []).reduce((t, i) => t + 1 + i.pedido_item_adiciones.length + (i.nota ? 1 : 0) + (i.sabores?.length ? 2 : 0), 0)
  const alto = 110 + lineasItems * 5 + (pedido.observaciones ? 12 : 0)
  const doc = new jsPDF({ unit: 'mm', format: [ANCHO, alto] })
  const derecha = ANCHO - MARGEN
  let y = 10

  const texto = (t: string, opciones: { tam?: number; negrita?: boolean; alinear?: 'left' | 'center' | 'right'; x?: number } = {}) => {
    doc.setFont('helvetica', opciones.negrita ? 'bold' : 'normal')
    doc.setFontSize(opciones.tam ?? 9)
    const x = opciones.x ?? (opciones.alinear === 'center' ? ANCHO / 2 : opciones.alinear === 'right' ? derecha : MARGEN)
    const lineas = doc.splitTextToSize(t, ANCHO - 2 * MARGEN) as string[]
    doc.text(lineas, x, y, { align: opciones.alinear ?? 'left' })
    return lineas.length
  }
  const salto = (mm = 4.5) => (y += mm)
  const raya = () => {
    doc.setLineDashPattern([1, 1], 0)
    doc.line(MARGEN, y, derecha, y)
    salto(4)
  }
  const fila = (izq: string, der: string, negrita = false) => {
    texto(izq, { negrita })
    texto(der, { negrita, alinear: 'right' })
    salto()
  }

  texto(negocio.toUpperCase(), { tam: 13, negrita: true, alinear: 'center' })
  salto(5)
  texto('Aprende · Prepara · Disfruta', { tam: 8, alinear: 'center' })
  salto(6)
  texto(`Pedido #${pedido.numero}`, { tam: 11, negrita: true })
  salto(5)
  texto(new Date(pedido.creado_en).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' }), { tam: 8 })
  salto(5)
  raya()
  y += (texto(`Cliente: ${pedido.cliente_nombre}`) - 1) * 4
  salto()
  texto(`Tel: ${pedido.cliente_telefono}`)
  salto()
  y += (texto(`Dirección: ${pedido.direccion}${pedido.direccion_detalle ? ` (${pedido.direccion_detalle})` : ''}`) - 1) * 4
  salto()
  raya()

  for (const item of pedido.pedido_items ?? []) {
    fila(`${item.cantidad} × ${item.nombre}`, pesos(item.subtotal), true)
    if (item.sabores?.length) {
      const sabores = item.sabores.map((s) => (s.cantidad > 1 ? `${s.cantidad}× ${s.nombre}` : s.nombre)).join(', ')
      y += (texto(`   Sabores: ${sabores}`, { tam: 8 }) - 1) * 4
      salto(4)
    }
    for (const a of item.pedido_item_adiciones) {
      const etiqueta = `   + ${a.cantidad > 1 ? `${a.cantidad}× ` : ''}${a.nombre}`
      texto(etiqueta, { tam: 8 })
      if (a.precio > 0) texto(pesos(a.precio * a.cantidad), { tam: 8, alinear: 'right' })
      salto(4)
    }
    if (item.nota) {
      texto(`   Nota: ${item.nota}`, { tam: 8 })
      salto(4)
    }
  }
  raya()
  fila('Subtotal', pesos(pedido.subtotal))
  if (pedido.descuento > 0) fila(`Descuento${pedido.cupon_codigo ? ` (${pedido.cupon_codigo})` : ''}`, `-${pesos(pedido.descuento)}`)
  fila(`Domicilio (${Number(pedido.domicilio_km).toFixed(1)} km${pedido.franja !== 'Normal' ? `, ${pedido.franja}` : ''})`, pesos(pedido.domicilio_total))
  salto(1)
  doc.setFontSize(12)
  fila('TOTAL', pesos(pedido.total), true)
  if (pedido.observaciones) {
    raya()
    y += (texto(`Observaciones: ${pedido.observaciones}`, { tam: 8 }) - 1) * 4
    salto()
  }
  raya()
  texto('¡Gracias por tu compra!', { alinear: 'center', negrita: true })
  return doc
}

export function descargarFactura(pedido: Pedido, negocio?: string) {
  generarFactura(pedido, negocio).save(`pedido-${pedido.numero}.pdf`)
}

export function imprimirFactura(pedido: Pedido, negocio?: string) {
  const doc = generarFactura(pedido, negocio)
  doc.autoPrint()
  const url = doc.output('bloburl')
  window.open(url, '_blank')
}
