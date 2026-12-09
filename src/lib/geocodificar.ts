// Ubicar una dirección escrita con servicios gratuitos de OpenStreetMap.
// 1) Si es nomenclatura colombiana, busca la esquina de las dos vías en Overpass.
// 2) Si no, búsqueda de texto en Photon (permite autocompletar, a diferencia de Nominatim).
// El pin siempre lo confirma el cliente: esto solo lo deja cerca.
import { leerDireccion, regexNombreOsm } from './nomenclatura'

export type Caja = { sur: number; oeste: number; norte: number; este: number }
export type ResultadoUbicacion = { lat: number; lng: number; precision: 'esquina' | 'aproximada'; etiqueta: string }

const OVERPASS = 'https://overpass-api.de/api/interpreter'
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

export async function buscarEsquina(texto: string, caja: Caja, senal?: AbortSignal): Promise<ResultadoUbicacion | null> {
  const dir = leerDireccion(texto)
  if (!dir) return null
  const b = `${caja.sur},${caja.oeste},${caja.norte},${caja.este}`
  const claves = '~"^(name|alt_name|official_name|old_name)$"'
  const consulta = `[out:json][timeout:10];
way["highway"][${claves}~"${regexNombreOsm(dir.via.tipo, dir.via.numero)}",i](${b})->.a;
way["highway"][${claves}~"${regexNombreOsm(dir.cruce.tipo, dir.cruce.numero)}",i](${b})->.b;
node(w.a)->.na;
node(w.b)->.nb;
node.na.nb;
out 1;`
  const resp = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: consulta }), signal: senal })
  if (!resp.ok) return null
  const datos = await resp.json()
  const nodo = datos?.elements?.[0]
  if (!nodo) return null
  return { lat: nodo.lat, lng: nodo.lon, precision: 'esquina', etiqueta: dir.normalizada }
}

async function buscarTexto(texto: string, caja: Caja, senal?: AbortSignal): Promise<ResultadoUbicacion | null> {
  const centroLat = (caja.sur + caja.norte) / 2
  const centroLng = (caja.oeste + caja.este) / 2
  const params = new URLSearchParams({
    q: `${texto}, Bogotá`,
    limit: '5',
    lang: 'es',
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
    lang: 'es',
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
