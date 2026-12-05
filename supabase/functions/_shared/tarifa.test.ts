import { describe, expect, it } from 'vitest'
import {
  calcularDomicilio,
  dentroDeCobertura,
  distanciaRespaldo,
  franjaVigente,
  haversineKm,
  horaBogota,
  redondearHaciaArriba,
  tarifaPorRango,
  type Franja,
  type GeoJSONCobertura,
} from './tarifa.ts'

const rangos = [
  { km_desde: 0, km_hasta: 3, tarifa: 3000 },
  { km_desde: 3, km_hasta: 5, tarifa: 5000 },
  { km_desde: 5, km_hasta: 7, tarifa: 7000 },
  { km_desde: 7, km_hasta: 9, tarifa: 9000 },
]

const franjas: Franja[] = [
  { nombre: 'Almuerzo pico', dias: [1, 2, 3, 4, 5], incluye_festivos: false, hora_inicio: '12:00', hora_fin: '14:00', multiplicador: 1.25, factor_tiempo: 1.3, activa: true },
  { nombre: 'Noche pico', dias: [5, 6], incluye_festivos: false, hora_inicio: '19:00', hora_fin: '21:30', multiplicador: 1.3, factor_tiempo: 1.5, activa: true },
  { nombre: 'Domingo y festivo', dias: [0], incluye_festivos: true, hora_inicio: '12:00', hora_fin: '20:00', multiplicador: 1.2, factor_tiempo: 1.1, activa: true },
]

const sinManual = {
  recargo_manual_activo: false,
  recargo_manual_nombre: 'Lluvia',
  recargo_manual_multiplicador: 1.15,
  recargo_manual_factor_tiempo: 1.3,
  recargo_manual_hasta: null,
}

const config = { tarifa_minima: 3000, tarifa_maxima: 15000, redondeo: 500, valor_km_adicional: 1000, minutos_preparacion: 20 }

// Hora de Bogotá (UTC-5) expresada en UTC
const bogota = (iso: string) => new Date(iso + '-05:00')

describe('tarifaPorRango', () => {
  it('usa el rango que contiene los km (límite inferior incluido)', () => {
    expect(tarifaPorRango(0, rangos, 1000)).toBe(3000)
    expect(tarifaPorRango(2.99, rangos, 1000)).toBe(3000)
    expect(tarifaPorRango(3, rangos, 1000)).toBe(5000)
    expect(tarifaPorRango(8.5, rangos, 1000)).toBe(9000)
  })
  it('suma el valor por km adicional después del último rango', () => {
    expect(tarifaPorRango(9, rangos, 1000)).toBe(9000)
    expect(tarifaPorRango(10.2, rangos, 1000)).toBe(11000)
  })
  it('acepta un último rango abierto', () => {
    expect(tarifaPorRango(30, [...rangos, { km_desde: 9, km_hasta: null, tarifa: 12000 }], 1000)).toBe(12000)
  })
})

describe('franjaVigente', () => {
  it('es Normal fuera de hora pico', () => {
    expect(franjaVigente(bogota('2026-12-09T10:00:00'), franjas, [], sinManual).nombre).toBe('Normal')
  })
  it('detecta la noche pico de un viernes en hora de Bogotá', () => {
    const f = franjaVigente(bogota('2026-12-11T19:30:00'), franjas, [], sinManual)
    expect(f).toEqual({ nombre: 'Noche pico', multiplicador: 1.3, factor_tiempo: 1.5 })
  })
  it('la hora de fin no está incluida', () => {
    expect(franjaVigente(bogota('2026-12-11T21:30:00'), franjas, [], sinManual).nombre).toBe('Normal')
  })
  it('aplica la franja de festivo un lunes festivo', () => {
    // Lunes festivo a las 4 p. m.: fuera del almuerzo pico, dentro de la franja de festivo
    const f = franjaVigente(bogota('2027-01-11T16:00:00'), franjas, ['2027-01-11'], sinManual)
    expect(f.nombre).toBe('Domingo y festivo')
    expect(franjaVigente(bogota('2027-01-11T16:00:00'), franjas, [], sinManual).nombre).toBe('Normal')
  })
  it('si coinciden varias, gana el multiplicador más alto', () => {
    const f = franjaVigente(bogota('2027-01-11T13:00:00'), franjas, [], sinManual)
    expect(f.nombre).toBe('Almuerzo pico')
    const conFestivo = franjaVigente(bogota('2027-01-11T13:00:00'), [...franjas, { ...franjas[2], multiplicador: 1.4 }], ['2027-01-11'], sinManual)
    expect(conFestivo.multiplicador).toBe(1.4)
  })
  it('suma el recargo manual mientras esté vigente', () => {
    const ahora = bogota('2026-12-09T10:00:00')
    const manual = { ...sinManual, recargo_manual_activo: true, recargo_manual_hasta: bogota('2026-12-09T12:00:00').toISOString() }
    expect(franjaVigente(ahora, franjas, [], manual).nombre).toBe('Lluvia')
    expect(franjaVigente(bogota('2026-12-09T15:00:00'), franjas, [], manual).nombre).toBe('Normal')
  })
  it('soporta franjas que cruzan la medianoche', () => {
    const nocturna: Franja = { ...franjas[1], nombre: 'Madrugada', dias: [0, 1, 2, 3, 4, 5, 6], hora_inicio: '22:00', hora_fin: '02:00', multiplicador: 1.5 }
    expect(franjaVigente(bogota('2026-12-09T23:00:00'), [nocturna], [], sinManual).nombre).toBe('Madrugada')
    expect(franjaVigente(bogota('2026-12-09T01:00:00'), [nocturna], [], sinManual).nombre).toBe('Madrugada')
    expect(franjaVigente(bogota('2026-12-09T03:00:00'), [nocturna], [], sinManual).nombre).toBe('Normal')
  })
})

describe('horaBogota', () => {
  it('convierte UTC a la hora local de Bogotá', () => {
    expect(horaBogota(new Date('2026-12-12T02:00:00Z'))).toEqual({ dia: 5, minutos: 21 * 60, fechaISO: '2026-12-11' })
  })
})

describe('calcularDomicilio', () => {
  it('ejemplo del documento: 3,1 km un viernes 7:30 p. m. = 5.000 × 1,30 = 6.500', () => {
    const r = calcularDomicilio({ km: 3.1, minutos: 12, fuente: 'ors' }, config, rangos, { nombre: 'Noche pico', multiplicador: 1.3, factor_tiempo: 1.5 })
    expect(r.tarifa_base).toBe(5000)
    expect(r.domicilio).toBe(6500)
    expect(r.tiempo_estimado_min).toBe(38) // 20 de preparación + 12 × 1,5
  })
  it('redondea hacia arriba al múltiplo configurado', () => {
    const r = calcularDomicilio({ km: 4, minutos: 10, fuente: 'ors' }, config, rangos, { nombre: 'Almuerzo', multiplicador: 1.25, factor_tiempo: 1 })
    expect(r.domicilio).toBe(6500) // 6.250 → 6.500
  })
  it('respeta mínimo y tope', () => {
    const minimo = calcularDomicilio({ km: 1, minutos: 3, fuente: 'ors' }, { ...config, tarifa_minima: 4000 }, rangos, { nombre: 'Normal', multiplicador: 1, factor_tiempo: 1 })
    expect(minimo.domicilio).toBe(4000)
    const tope = calcularDomicilio({ km: 20, minutos: 40, fuente: 'ors' }, config, rangos, { nombre: 'Noche', multiplicador: 1.3, factor_tiempo: 1 })
    expect(tope.domicilio).toBe(15000)
  })
})

describe('redondearHaciaArriba', () => {
  it('no cambia valores exactos', () => {
    expect(redondearHaciaArriba(6500, 500)).toBe(6500)
    expect(redondearHaciaArriba(7800, 500)).toBe(8000)
  })
})

describe('cobertura y distancia', () => {
  const zona: GeoJSONCobertura = {
    type: 'Polygon',
    coordinates: [[[-74.05, 4.684], [-74.03, 4.69], [-74.024, 4.705], [-74.018, 4.72], [-74.01, 4.735], [-74.015, 4.752], [-74.02, 4.77], [-74.035, 4.782], [-74.045, 4.78], [-74.055, 4.77], [-74.07, 4.76], [-74.075, 4.735], [-74.068, 4.72], [-74.062, 4.705], [-74.055, 4.692], [-74.05, 4.684]]],
  }
  it('Cedritos (Calle 147 con Carrera 19) está dentro', () => {
    expect(dentroDeCobertura(zona, 4.7275, -74.044)).toBe(true)
  })
  it('el centro de Bogotá (Plaza de Bolívar) está fuera', () => {
    expect(dentroDeCobertura(zona, 4.5981, -74.0761)).toBe(false)
  })
  it('sin zona configurada acepta todo', () => {
    expect(dentroDeCobertura(null, 0, 0)).toBe(true)
  })
  it('respeta los huecos del polígono', () => {
    const conHueco: GeoJSONCobertura = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] }
    expect(dentroDeCobertura(conHueco, 5, 5)).toBe(false)
    expect(dentroDeCobertura(conHueco, 2, 2)).toBe(true)
  })
  it('haversine: Calle 100 a Calle 161 por la Carrera 7 son unos 6,5 km en línea recta', () => {
    const km = haversineKm(4.684, -74.034, 4.7425, -74.0268)
    expect(km).toBeGreaterThan(6)
    expect(km).toBeLessThan(7)
  })
  it('el respaldo multiplica por el factor de tortuosidad', () => {
    const d = distanciaRespaldo({ origen_lat: 4.7425, origen_lng: -74.0268, factor_haversine: 1.35, minutos_por_km: 3 }, 4.7275, -74.044)
    expect(d.fuente).toBe('haversine')
    expect(d.km).toBeCloseTo(haversineKm(4.7425, -74.0268, 4.7275, -74.044) * 1.35, 2)
  })
})
