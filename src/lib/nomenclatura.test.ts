import { describe, expect, it } from 'vitest'
import { leerDireccion, regexNombreOsm } from './nomenclatura'

describe('leerDireccion', () => {
  it('lee la dirección del mockup', () => {
    const d = leerDireccion('Ak 7 #155c 20, Bogotá')
    expect(d?.via).toEqual({ tipo: 'Carrera', numero: '7', avenida: true })
    expect(d?.cruce).toEqual({ tipo: 'Calle', numero: '155C' })
    expect(d?.placa).toBe(20)
    expect(d?.normalizada).toBe('Avenida Carrera 7 # 155C - 20')
  })
  it.each([
    ['Calle 147 # 19-30', 'Calle', '147', 'Carrera', '19', 30],
    ['Cl 140 No. 11-45', 'Calle', '140', 'Carrera', '11', 45],
    ['cra 19 n° 150-20 apto 302', 'Carrera', '19', 'Calle', '150', 20],
    ['KR 54 #163A - 15', 'Carrera', '54', 'Calle', '163A', 15],
    ['Carrera 9 Bis # 117 - 20', 'Carrera', '9 Bis', 'Calle', '117', 20],
    ['Transversal 21 # 98-71', 'Transversal', '21', 'Calle', '98', 71],
    ['Dg 127a # 45-10', 'Diagonal', '127A', 'Carrera', '45', 10],
    ['Calle 161 7-20', 'Calle', '161', 'Carrera', '7', 20],
  ])('%s', (texto, tipo, via, tipoCruce, cruce, placa) => {
    const d = leerDireccion(texto)
    expect(d).not.toBeNull()
    expect(d!.via.tipo).toBe(tipo)
    expect(d!.via.numero).toBe(via)
    expect(d!.cruce.tipo).toBe(tipoCruce)
    expect(d!.cruce.numero).toBe(cruce)
    expect(d!.placa).toBe(placa)
  })
  it('devuelve null si no reconoce el formato', () => {
    expect(leerDireccion('Conjunto Los Pinos, Cedritos')).toBeNull()
  })
})

describe('regexNombreOsm', () => {
  it('acepta variantes de nombre en OSM', () => {
    const re = new RegExp(regexNombreOsm('Calle', '155C'), 'i')
    expect(re.test('Calle 155C')).toBe(true)
    expect(re.test('Calle 155 C')).toBe(true)
    expect(re.test('Calle 155')).toBe(false)
    const ak = new RegExp(regexNombreOsm('Carrera', '7'), 'i')
    expect(ak.test('Avenida Carrera 7')).toBe(true)
    expect(ak.test('Carrera 7')).toBe(true)
    expect(ak.test('Carrera 70')).toBe(false)
  })
})

describe('formas reales de escribir la dirección', () => {
  const casos: [string, string][] = [
    ['calle 147 19 20', 'Calle 147 # 19 - 20'],
    ['CL 147 #19 20 apto 301', 'Calle 147 # 19 - 20'],
    ['Cll 147 No 19-20', 'Calle 147 # 19 - 20'],
    ['calle 147 n 19-20', 'Calle 147 # 19 - 20'],
    ['KR 9 No. 113 - 52', 'Carrera 9 # 113 - 52'],
    ['Carrera 9 # 113 52 int 4', 'Carrera 9 # 113 - 52'],
    ['Calle 147 # 19', 'Calle 147 # 19'],
    ['calle147#19-20', 'Calle 147 # 19 - 20'],
    ['Autopista Norte # 150-20', 'Avenida Carrera 45 # 150 - 20'],
    ['Avenida Boyacá # 152-20', 'Avenida Carrera 72 # 152 - 20'],
    ['av 19 # 140-20', 'Avenida Carrera 19 # 140 - 20'],
    ['La septima # 150 - 30', 'Avenida Carrera 7 # 150 - 30'],
    ['Calle 147A Bis # 19-20', 'Calle 147A Bis # 19 - 20'],
    ['calle 163a # 8h-15', 'Calle 163A # 8H - 15'],
  ]
  for (const [texto, esperado] of casos) it(texto, () => expect(leerDireccion(texto)?.normalizada).toBe(esperado))
})
