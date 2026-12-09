import { afterEach, describe, expect, it, vi } from 'vitest'
import { sugerirDirecciones, textoSugerencia } from './geocodificar'

const feature = (props: Record<string, unknown>, lng = -74.04, lat = 4.72) => ({ geometry: { coordinates: [lng, lat] }, properties: props })

afterEach(() => vi.unstubAllGlobals())

describe('textoSugerencia', () => {
  it('usa el nombre del lugar y la calle como detalle', () => {
    expect(textoSugerencia({ name: 'Unicentro', street: 'Avenida Carrera 15', housenumber: '124-30', district: 'Usaquén', city: 'Bogotá' })).toEqual({
      titulo: 'Unicentro',
      detalle: 'Avenida Carrera 15 # 124-30, Usaquén, Bogotá',
    })
  })
  it('sin nombre usa la calle como título', () => {
    expect(textoSugerencia({ street: 'Calle 147', locality: 'Cedritos' })).toEqual({ titulo: 'Calle 147', detalle: 'Cedritos' })
  })
  it('descarta resultados sin texto', () => {
    expect(textoSugerencia({})).toBeNull()
  })
})

describe('sugerirDirecciones', () => {
  it('no consulta con menos de 3 letras', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await sugerirDirecciones('ca')).toEqual([])
    expect(f).not.toHaveBeenCalled()
  })
  it('limita a la caja, quita duplicados y deja máximo 5', async () => {
    const features = [
      feature({ osm_type: 'N', osm_id: 1, name: 'Unicentro', district: 'Usaquén' }),
      feature({ osm_type: 'W', osm_id: 2, name: 'Unicentro', district: 'Usaquén' }),
      ...[3, 4, 5, 6, 7].map((i) => feature({ osm_type: 'N', osm_id: i, name: `Lugar ${i}` })),
    ]
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features }) })
    vi.stubGlobal('fetch', f)
    const r = await sugerirDirecciones('Unicentro')
    expect(r).toHaveLength(5)
    expect(r.filter((s) => s.titulo === 'Unicentro')).toHaveLength(1)
    const url = new URL(f.mock.calls[0][0])
    expect(url.searchParams.get('q')).toBe('Unicentro, Bogotá')
    expect(url.searchParams.get('bbox')).toBe('-74.1,4.66,-73.99,4.8')
  })
  it('devuelve vacío si el servicio falla', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    expect(await sugerirDirecciones('Calle 147')).toEqual([])
  })
})
