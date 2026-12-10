import { describe, expect, it } from 'vitest'
import { calcularDescuento, calcularItems, emojiDePlato, enlaceWhatsApp, textoSabores, ErrorPedido, formatoPesos, mensajeWhatsApp, motivoCuponInvalido, type Cupon } from './pedido.ts'

const productos = new Map([
  ['dragon', { id: 'dragon', nombre: 'Dragón Roll', precio: 27000, adiciones_permitidas: ['gyozas', 'soya', 'dinamita'] }],
  ['agua', { id: 'agua', nombre: 'Agua', precio: 5000, adiciones_permitidas: [] }],
])
const adiciones = new Map([
  ['gyozas', { id: 'gyozas', nombre: 'Gyozas (4u)', tipo: 'extra' as const, precio: 16000 }],
  ['soya', { id: 'soya', nombre: 'Salsa de soya', tipo: 'salsa' as const, precio: 0 }],
  ['dinamita', { id: 'dinamita', nombre: 'Salsa dinamita', tipo: 'salsa' as const, precio: 1500 }],
])

const cupon = (c: Partial<Cupon>): Cupon => ({
  codigo: 'X', tipo: 'porcentaje', valor: 10, vigente_desde: null, vigente_hasta: null, usos_maximos: null, usos: 0, activo: true, incluye_domicilio: false, ...c,
})

describe('calcularItems', () => {
  it('suma las adiciones al precio unitario (ejemplo del mockup: Dragón + gyozas + soya = 43.000)', () => {
    const [item] = calcularItems([{ producto_id: 'dragon', cantidad: 1, adiciones: [{ adicion_id: 'gyozas' }, { adicion_id: 'soya' }] }], productos, adiciones)
    expect(item.precio_unitario).toBe(43000)
    expect(item.subtotal).toBe(43000)
  })
  it('multiplica extras por su cantidad y el ítem por la suya', () => {
    const [item] = calcularItems([{ producto_id: 'dragon', cantidad: 2, adiciones: [{ adicion_id: 'gyozas', cantidad: 2 }, { adicion_id: 'dinamita', cantidad: 5 }] }], productos, adiciones)
    expect(item.precio_unitario).toBe(27000 + 32000 + 1500) // la salsa siempre cuenta una vez
    expect(item.subtotal).toBe(2 * 60500)
  })
  it('rechaza adiciones que no aplican al producto', () => {
    expect(() => calcularItems([{ producto_id: 'agua', cantidad: 1, adiciones: [{ adicion_id: 'gyozas' }] }], productos, adiciones)).toThrow(ErrorPedido)
  })
  it('rechaza productos inexistentes y carritos vacíos', () => {
    expect(() => calcularItems([{ producto_id: 'nada', cantidad: 1 }], productos, adiciones)).toThrow(ErrorPedido)
    expect(() => calcularItems([], productos, adiciones)).toThrow(ErrorPedido)
  })
  it('limita el tamaño del pedido para evitar abusos', () => {
    const muchas = Array.from({ length: 41 }, () => ({ producto_id: 'agua', cantidad: 1 }))
    expect(() => calcularItems(muchas, productos, adiciones)).toThrow(ErrorPedido)
    expect(() => calcularItems([{ producto_id: 'agua', cantidad: 51 }], productos, adiciones)).toThrow(ErrorPedido)
  })
  it('los errores de validación responden 400 por defecto', () => {
    expect(new ErrorPedido('x').estado).toBe(400)
    expect(new ErrorPedido('x', 429).estado).toBe(429)
  })
})

describe('cupones', () => {
  const ahora = new Date('2026-12-10T12:00:00Z')
  it('valida vigencia, estado y usos', () => {
    expect(motivoCuponInvalido(cupon({}), ahora)).toBeNull()
    expect(motivoCuponInvalido(null, ahora)).toMatch(/no existe/)
    expect(motivoCuponInvalido(cupon({ activo: false }), ahora)).toMatch(/no existe/)
    expect(motivoCuponInvalido(cupon({ vigente_hasta: '2026-12-01T00:00:00Z' }), ahora)).toMatch(/venció/)
    expect(motivoCuponInvalido(cupon({ vigente_desde: '2026-12-20T00:00:00Z' }), ahora)).toMatch(/todavía/)
    expect(motivoCuponInvalido(cupon({ usos_maximos: 3, usos: 3 }), ahora)).toMatch(/límite/)
  })
  it('calcula porcentaje y valor fijo sin pasar del subtotal', () => {
    expect(calcularDescuento(cupon({ valor: 10 }), 43000, 3000)).toBe(4300)
    expect(calcularDescuento(cupon({ tipo: 'fijo', valor: 5000 }), 43000, 3000)).toBe(5000)
    expect(calcularDescuento(cupon({ tipo: 'fijo', valor: 50000 }), 43000, 3000)).toBe(43000)
    expect(calcularDescuento(cupon({ tipo: 'fijo', valor: 50000, incluye_domicilio: true }), 43000, 3000)).toBe(46000)
  })
})

describe('WhatsApp', () => {
  it('arma el mensaje y el enlace wa.me', () => {
    const items = calcularItems([{ producto_id: 'dragon', cantidad: 1, adiciones: [{ adicion_id: 'gyozas' }, { adicion_id: 'soya' }] }], productos, adiciones)
    const texto = mensajeWhatsApp({
      numero: 3533, cliente_nombre: 'Angela Mendez', cliente_telefono: '3001234567', direccion: 'Ak 7 #155c 20, Bogotá', direccion_detalle: null,
      observaciones: null, items, subtotal: 43000, descuento: 0, cupon_codigo: null, domicilio: 2000, franja: 'Normal', total: 45000,
      tiempo_estimado_min: 30, nombre_negocio: 'Sushi en Casa',
    })
    expect(texto).toContain('¡Hola! Soy *Angela Mendez* y quiero confirmar mi pedido *#3533*')
    expect(texto).toContain('*TOTAL A PAGAR: $45.000*')
    expect(texto).toContain('✅ *¿QUÉ SIGUE?*')
    expect(texto).toContain('1️⃣ Envía este mensaje')
    expect(texto).toContain('Gyozas (4u)')
    const url = enlaceWhatsApp('+57 318 585 2545', texto)
    expect(url.startsWith('https://wa.me/573185852545?text=')).toBe(true)
  })
  it('elige un emoji según el plato', () => {
    expect(emojiDePlato('Ebi Furai Roll')).toBe('🍤')
    expect(emojiDePlato('Combo para 2')).toBe('🍱')
    expect(emojiDePlato('Dragon Roll')).toBe('🍣')
    expect(emojiDePlato('Limonada de coco')).toBe('🥤')
    expect(emojiDePlato('Agua')).toBe('🥤')
    expect(emojiDePlato('Té Hatsu')).toBe('🥤')
    expect(emojiDePlato('Aguacatado Roll')).toBe('🍣')
    expect(emojiDePlato('Coronita')).toBe('🍺')
    expect(emojiDePlato('Al Panko')).toBe('🍤')
    expect(emojiDePlato('Combo Familiar')).toBe('🍱')
    expect(emojiDePlato('Edamame')).toBe('🥢')
    expect(emojiDePlato('Poke Acevichado')).toBe('🍚')
  })
  it('formatea pesos colombianos con punto de miles', () => {
    expect(formatoPesos(1234567)).toBe('$1.234.567')
    expect(formatoPesos(500)).toBe('$500')
  })
})

describe('sabores de combos', () => {
  const combo = {
    id: 'pareja', nombre: 'Combo Pareja', precio: 47000, adiciones_permitidas: [],
    grupos: [
      { id: 'g1', nombre: 'Elige tu rollo special', categoria_id: 'special', cantidad: 1, orden: 1 },
      { id: 'g2', nombre: 'Elige tus rollos classic', categoria_id: 'classic', cantidad: 2, orden: 2 },
    ],
  }
  const disponibles = new Map([
    ['dragon', { id: 'dragon', nombre: 'Dragón Roll', categoria_id: 'special' }],
    ['tommy', { id: 'tommy', nombre: 'Tommy Roll', categoria_id: 'classic' }],
    ['futo', { id: 'futo', nombre: 'Futo Maki', categoria_id: 'classic' }],
  ])
  const prods = new Map([['pareja', combo]])
  const pedir = (sabores: { grupo_id: string; producto_id: string; cantidad?: number }[]) =>
    calcularItems([{ producto_id: 'pareja', cantidad: 1, sabores }], prods, new Map(), disponibles)

  it('acepta la combinación completa y suma repetidos', () => {
    const [i] = pedir([{ grupo_id: 'g1', producto_id: 'dragon' }, { grupo_id: 'g2', producto_id: 'tommy', cantidad: 2 }])
    expect(i.sabores).toEqual([
      { grupo: 'Elige tu rollo special', nombre: 'Dragón Roll', cantidad: 1 },
      { grupo: 'Elige tus rollos classic', nombre: 'Tommy Roll', cantidad: 2 },
    ])
    expect(i.subtotal).toBe(47000)
    expect(textoSabores(i.sabores)).toBe('Dragón Roll, 2× Tommy Roll')
  })
  it('rechaza grupos incompletos o pasados', () => {
    expect(() => pedir([{ grupo_id: 'g1', producto_id: 'dragon' }, { grupo_id: 'g2', producto_id: 'tommy' }])).toThrow(ErrorPedido)
    expect(() => pedir([{ grupo_id: 'g1', producto_id: 'dragon' }, { grupo_id: 'g2', producto_id: 'tommy', cantidad: 3 }])).toThrow(ErrorPedido)
  })
  it('rechaza sabores de otra categoría o inexistentes', () => {
    expect(() => pedir([{ grupo_id: 'g1', producto_id: 'tommy' }, { grupo_id: 'g2', producto_id: 'futo', cantidad: 2 }])).toThrow(ErrorPedido)
    expect(() => pedir([{ grupo_id: 'g1', producto_id: 'nope' }, { grupo_id: 'g2', producto_id: 'futo', cantidad: 2 }])).toThrow(ErrorPedido)
  })
  it('rechaza sabores en un plato que no los lleva', () => {
    const solo = new Map([['dragon', { id: 'dragon', nombre: 'Dragón Roll', precio: 27000, adiciones_permitidas: [] }]])
    expect(() => calcularItems([{ producto_id: 'dragon', cantidad: 1, sabores: [{ grupo_id: 'g1', producto_id: 'dragon' }] }], solo, new Map(), disponibles)).toThrow(ErrorPedido)
  })
  it('el mensaje de WhatsApp lista los sabores', () => {
    const items = pedir([{ grupo_id: 'g1', producto_id: 'dragon' }, { grupo_id: 'g2', producto_id: 'tommy' }, { grupo_id: 'g2', producto_id: 'futo' }])
    const texto = mensajeWhatsApp({ numero: 1, cliente_nombre: 'A', cliente_telefono: '300', direccion: 'x', direccion_detalle: null, observaciones: null, items, subtotal: 47000, descuento: 0, cupon_codigo: null, domicilio: 3000, franja: 'Normal', total: 50000, tiempo_estimado_min: 30, nombre_negocio: 'Sushi en Casa' })
    expect(texto).toContain('🍣 Sabores: Dragón Roll, Tommy Roll, Futo Maki')
  })
})
