// Ubicar una dirección escrita con servicios gratuitos de OpenStreetMap.
// 1) Si es nomenclatura colombiana, ubica el cruce sobre la vía con Overpass (cruce.ts).
//    Photon no acepta lang=es (responde 400): por eso no se manda.
// 2) Si no, búsqueda de texto en Photon (permite autocompletar, a diferencia de Nominatim).
// El pin siempre lo confirma el cliente: esto solo lo deja cerca.
import { leerDireccion, regexNombreOsm } from './nomenclatura'
import { indexarCalles, ubicarConIndice, ubicarCruce, type DatosCalles, type IndiceCalles } from './cruce'

let indiceCalles: Promise<IndiceCalles | null> | null = null
/** Descarga una sola vez el mapa de calles del norte de Bogotá (≈200 KB comprimido). */
export function cargarIndiceCalles(): Promise<IndiceCalles | null> {
  indiceCalles ??= fetch(`${import.meta.env.BASE_URL}datos/calles-norte.json`)
    .then((r) => (r.ok ? (r.json() as Promise<DatosCalles>) : null))
    .then((d) => (d ? indexarCalles(d) : null))
    .catch(() => {
      indiceCalles = null // se reintenta en la próxima búsqueda
      return null
    })
  return indiceCalles
}

export type Caja = { sur: number; oeste: number; norte: number; este: number }
export type ResultadoUbicacion = { lat: number; lng: number; precision: 'esquina' | 'aproximada'; etiqueta: string }

const NOMINATIM = 'https://nominatim.openstreetmap.org/search'
const PHOTON = 'https://photon.komoot.io/api/'

/** Caja por defecto: norte de Bogotá. */
export const CAJA_NORTE_BOGOTA: Caja = { sur: 4.66, oeste: -74.1, norte: 4.8, este: -73.99 }

export function cajaDeCobertura(cobertura: unknown): Caja | null {
  const puntos: number[][] = []
  const recorrer = (v: unknown) => {
    if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number') puntos.push(v as number[])
    else if (Array.isArray(v)) v.forEach(recorrer)
    else if (v && typeof v === 'object') Object.values(v).forEach(recorrer)
  }
  recorrer(cobertura)
  if (!puntos.length) return null
  const lngs = puntos.map((p) => p[0])
  const lats = puntos.map((p) => p[1])
  const margen = 0.01
  return { sur: Math.min(...lats) - margen, oeste: Math.min(...lngs) - margen, norte: Math.max(...lats) + margen, este: Math.max(...lngs) + margen }
}

/** Dirección con nomenclatura ("Calle 147 # 19-20") → punto sobre la vía, con cruce exacto o interpolado. */
export async function buscarEsquina(texto: string, caja: Caja, senal?: AbortSignal): Promise<ResultadoUbicacion | null> {
  const dir = leerDireccion(texto)
  if (!dir) return null
  const regexVia = regexNombreOsm(dir.via.tipo, dir.via.numero)
  // 1) Mapa de calles guardado en la app: instantáneo y sin depender de servidores externos
  const indice = await cargarIndiceCalles()
  let r = indice ? ubicarConIndice(dir, regexVia, indice) : null
  // 2) Si la calle es nueva o está fuera del archivo, se pregunta en vivo a Overpass
  if (!r) r = await ubicarCruce(dir, regexVia, caja, senal)
  if (r) return { lat: r.lat, lng: r.lng, precision: r.precision === 'esquina' ? 'esquina' : 'aproximada', etiqueta: dir.normalizada }
  return buscarEnNominatim(dir.normalizada, caja, senal)
}

/**
 * Respaldo con Nominatim: solo se acepta si encontró la casa o un lugar con esa placa,
 * no el centro de la calle entera (eso deja el pin a kilómetros).
 */
export async function buscarEnNominatim(texto: string, caja: Caja, senal?: AbortSignal): Promise<ResultadoUbicacion | null> {
  const params = new URLSearchParams({
    q: `${texto}, Bogotá, Colombia`,
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'co',
    viewbox: `${caja.oeste},${caja.norte},${caja.este},${caja.sur}`,
    bounded: '1',
  })
  try {
    const resp = await fetch(`${NOMINATIM}?${params}`, { signal: senal, headers: { 'Accept-Language': 'es' } })
    if (!resp.ok) return null
    const [f] = await resp.json()
    if (!f || f.category === 'highway' || /^(road|residential|secondary|tertiary|primary|trunk)$/.test(f.addresstype)) return null
    return { lat: Number(f.lat), lng: Number(f.lon), precision: 'aproximada', etiqueta: String(f.display_name).split(',').slice(0, 2).join(',') }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return null
  }
}

async function buscarTexto(texto: string, caja: Caja, senal?: AbortSignal): Promise<ResultadoUbicacion | null> {
  const centroLat = (caja.sur + caja.norte) / 2
  const centroLng = (caja.oeste + caja.este) / 2
  const params = new URLSearchParams({
    q: `${texto}, Bogotá`,
    limit: '5',
    lat: String(centroLat),
    lon: String(centroLng),
    bbox: `${caja.oeste},${caja.sur},${caja.este},${caja.norte}`,
  })
  const resp = await fetch(`${PHOTON}?${params}`, { signal: senal })
  if (!resp.ok) return null
  const datos = await resp.json()
  const f = datos?.features?.[0]
  if (!f) return null
  const [lng, lat] = f.geometry.coordinates
  const p = f.properties ?? {}
  const etiqueta = [p.name, p.street, p.housenumber, p.district || p.locality].filter(Boolean).join(', ')
  return { lat, lng, precision: 'aproximada', etiqueta }
}

export type Sugerencia = { id: string; lat: number; lng: number; titulo: string; detalle: string }

type PropiedadesPhoton = {
  osm_id?: number
  osm_type?: string
  name?: string
  street?: string
  housenumber?: string
  district?: string
  locality?: string
  city?: string
}

/** Arma el texto de una sugerencia de Photon: "Unicentro" · "Avenida Carrera 15, Usaquén". */
export function textoSugerencia(p: PropiedadesPhoton): { titulo: string; detalle: string } | null {
  const calle = [p.street, p.housenumber].filter(Boolean).join(' # ')
  const zona = p.district || p.locality || ''
  const titulo = p.name || calle
  if (!titulo) return null
  const detalle = [p.name ? calle : '', zona, p.city && p.city !== zona ? p.city : ''].filter(Boolean).join(', ')
  return { titulo, detalle }
}

/** Sugerencias para autocompletar mientras el cliente escribe (Photon, dentro de la zona de cobertura). */
export async function sugerirDirecciones(texto: string, caja: Caja = CAJA_NORTE_BOGOTA, senal?: AbortSignal): Promise<Sugerencia[]> {
  const limpio = texto.trim()
  if (limpio.length < 3) return []
  const params = new URLSearchParams({
    q: `${limpio}, Bogotá`,
    limit: '6',
    lat: String((caja.sur + caja.norte) / 2),
    lon: String((caja.oeste + caja.este) / 2),
    bbox: `${caja.oeste},${caja.sur},${caja.este},${caja.norte}`,
  })
  const resp = await fetch(`${PHOTON}?${params}`, { signal: senal })
  if (!resp.ok) return []
  const datos = await resp.json()
  const vistas = new Set<string>()
  const salida: Sugerencia[] = []
  for (const f of datos?.features ?? []) {
    const t = textoSugerencia(f.properties ?? {})
    const [lng, lat] = f.geometry?.coordinates ?? []
    if (!t || typeof lat !== 'number' || typeof lng !== 'number') continue
    const clave = `${t.titulo}|${t.detalle}`.toLowerCase()
    if (vistas.has(clave)) continue
    vistas.add(clave)
    salida.push({ id: `${f.properties?.osm_type ?? ''}${f.properties?.osm_id ?? salida.length}`, lat, lng, ...t })
    if (salida.length === 5) break
  }
  return salida
}

export async function ubicarDireccion(texto: string, caja: Caja = CAJA_NORTE_BOGOTA, senal?: AbortSignal): Promise<ResultadoUbicacion | null> {
  const limpio = texto.trim()
  if (limpio.length < 4) return null
  try {
    const esquina = await buscarEsquina(limpio, caja, senal)
    if (esquina) return esquina
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
  }
  try {
    return await buscarTexto(limpio, caja, senal)
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return null
  }
}
