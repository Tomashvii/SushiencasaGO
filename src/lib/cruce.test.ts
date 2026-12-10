import { describe, expect, it } from 'vitest'
import { distanciaM, numeroDeNombre, ubicarEnVias, valorNumero, type Via } from './cruce'
import { leerDireccion } from './nomenclatura'

// Cuadrícula sintética: calles horizontales (lat crece con el número), carreras verticales (lng crece hacia el occidente = más negativo)
const LAT0 = 4.72
const LNG0 = -74.03
const PASO = 0.0009 // ~100 m
const calle = (n: number, nombre = `Calle ${n}`): Via => ({ nombre, tramos: [[{ lat: LAT0 + (n - 140) * PASO, lng: LNG0 + 0.002 }, { lat: LAT0 + (n - 140) * PASO, lng: LNG0 - 0.03 }]] })
const carrera = (n: number, nombre = `Carrera ${n}`): Via => ({ nombre, tramos: [[{ lat: LAT0 - 0.01, lng: LNG0 - (n - 7) * PASO }, { lat: LAT0 + 0.03, lng: LNG0 - (n - 7) * PASO }]] })

describe('numeración', () => {
  it('ordena como en Bogotá', () => {
    expect(valorNumero('155')).toBe(155)
    expect(valorNumero('155 Bis')! > 155).toBe(true)
    expect(valorNumero('155A')! > valorNumero('155 Bis')!).toBe(true)
    expect(valorNumero('155C')! < 156).toBe(true)
    expect(numeroDeNombre('Avenida Carrera 15')).toBe(15)
    expect(numeroDeNombre('Calle 155C')).toBeCloseTo(155.3)
    expect(numeroDeNombre('Calle 155 C')).toBeCloseTo(155.3)
    expect(numeroDeNombre('Autopista Norte')).toBeNull()
  })
})

describe('ubicarEnVias', () => {
  const cruces = [10, 11, 12, 13].map((n) => carrera(n))
  it('usa la esquina exacta y corre la placa hacia el cruce siguiente', () => {
    const r = ubicarEnVias(leerDireccion('Calle 147 # 11-20')!, [calle(147)], cruces)!
    expect(r.precision).toBe('esquina')
    const esquina = { lat: LAT0 + 7 * PASO, lng: LNG0 - 4 * PASO }
    expect(distanciaM(r, esquina)).toBeGreaterThan(15)
    expect(distanciaM(r, esquina)).toBeLessThan(25)
    expect(r.lng).toBeLessThan(esquina.lng) // hacia la carrera 12
  })
  it('interpola cuando el cruce no está en el mapa (11B entre 11 y 12)', () => {
    const r = ubicarEnVias(leerDireccion('Calle 147 # 11b-5')!, [calle(147)], [carrera(11), carrera(12)])!
    expect(r.precision).toBe('interpolada')
    const lng11 = LNG0 - 4 * PASO
    const lng12 = LNG0 - 5 * PASO
    expect(r.lng).toBeLessThan(lng11)
    expect(r.lng).toBeGreaterThan(lng12)
  })
  it('acepta "Avenida Carrera" como cruce y vías partidas en tramos', () => {
    const partida: Via = { nombre: 'Calle 147', tramos: [[calle(147).tramos[0][0], { lat: LAT0 + 7 * PASO, lng: LNG0 - 0.004 }], [{ lat: LAT0 + 7 * PASO, lng: LNG0 - 0.004 }, calle(147).tramos[0][1]]] }
    const r = ubicarEnVias(leerDireccion('Cl 147 # 12-00')!, [partida], [carrera(12, 'Avenida Carrera 12'), carrera(13)])!
    expect(r.precision).toBe('esquina')
    expect(distanciaM(r, { lat: LAT0 + 7 * PASO, lng: LNG0 - 5 * PASO })).toBeLessThan(2)
  })
  it('funciona con la vía en carrera y cruces en calle', () => {
    const r = ubicarEnVias(leerDireccion('Carrera 19 # 147-20')!, [carrera(19)], [146, 147, 148].map((n) => calle(n)))!
    expect(r.precision).toBe('esquina')
    expect(r.lat).toBeGreaterThan(LAT0 + 7 * PASO)
  })
  it('no inventa si no hay cruces cerca del número', () => {
    expect(ubicarEnVias(leerDireccion('Calle 147 # 40-20')!, [calle(147)], cruces)).toBeNull()
    expect(ubicarEnVias(leerDireccion('Calle 147 # 11-20')!, [], cruces)).toBeNull()
  })
})
