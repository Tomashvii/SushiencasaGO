// Lógica pura del domicilio: sin dependencias de Deno ni del navegador,
// para usarla igual en las Edge Functions y en las pruebas (vitest).

export type Rango = { km_desde: number; km_hasta: number | null; tarifa: number }

export type Franja = {
  nombre: string
  dias: number[] // 0 = domingo ... 6 = sábado
  incluye_festivos: boolean
  hora_inicio: string // 'HH:MM' o 'HH:MM:SS'
  hora_fin: string
  multiplicador: number
  factor_tiempo: number
  activa: boolean
}

export type GeoJSONCobertura =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }
  | { type: 'Feature'; geometry: GeoJSONCobertura }
  | { type: 'FeatureCollection'; features: { geometry: GeoJSONCobertura }[] }

export type ConfigDomicilio = {
  origen_lat: number
  origen_lng: number
  cobertura: GeoJSONCobertura | null
  tarifa_minima: number
  tarifa_maxima: number
  redondeo: number
  valor_km_adicional: number
  factor_haversine: number
  minutos_por_km: number
  minutos_preparacion: number
  recargo_manual_activo: boolean
  recargo_manual_nombre: string | null
  recargo_manual_multiplicador: number
  recargo_manual_factor_tiempo: number
  recargo_manual_hasta: string | null
}

export type FranjaAplicada = { nombre: string; multiplicador: number; factor_tiempo: number }

export type Distancia = { km: number; minutos: number; fuente: 'ors' | 'haversine' | 'cache' }

export type CotizacionDomicilio = {
  km: number
  minutos_ruta: number
  fuente: Distancia['fuente']
  tarifa_base: number
  franja: string
  multiplicador: number
  factor_tiempo: number
  domicilio: number
  tiempo_estimado_min: number
}

const RADIO_TIERRA_KM = 6371

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (g: number) => (g * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.sqrt(a))
}

/** Estimación sin API: línea recta × factor de tortuosidad, y minutos por km. */
export function distanciaRespaldo(
  config: Pick<ConfigDomicilio, 'origen_lat' | 'origen_lng' | 'factor_haversine' | 'minutos_por_km'>,
  lat: number,
  lng: number,
): Distancia {
  const km = haversineKm(config.origen_lat, config.origen_lng, lat, lng) * config.factor_haversine
  return { km: redondearDecimales(km, 2), minutos: Math.round(km * config.minutos_por_km), fuente: 'haversine' }
}

function anilloContiene(anillo: number[][], lng: number, lat: number): boolean {
  let dentro = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]
    const [xj, yj] = anillo[j]
    const cruza = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    if (cruza) dentro = !dentro
  }
  return dentro
}

function poligonoContiene(poligono: number[][][], lng: number, lat: number): boolean {
  if (!poligono.length || !anilloContiene(poligono[0], lng, lat)) return false
  // Los anillos siguientes son huecos.
  return !poligono.slice(1).some((hueco) => anilloContiene(hueco, lng, lat))
}

/** true si el punto cae dentro de la zona. Sin zona configurada, todo está dentro. */
export function dentroDeCobertura(cobertura: GeoJSONCobertura | null, lat: number, lng: number): boolean {
  if (!cobertura) return true
  switch (cobertura.type) {
    case 'Polygon':
      return poligonoContiene(cobertura.coordinates, lng, lat)
    case 'MultiPolygon':
      return cobertura.coordinates.some((p) => poligonoContiene(p, lng, lat))
    case 'Feature':
      return dentroDeCobertura(cobertura.geometry, lat, lng)
    case 'FeatureCollection':
      return cobertura.features.some((f) => dentroDeCobertura(f.geometry, lat, lng))
    default:
      return false
  }
}

/** Bogotá es UTC-5 todo el año (sin horario de verano). */
export function horaBogota(fecha: Date): { dia: number; minutos: number; fechaISO: string } {
  const local = new Date(fecha.getTime() - 5 * 60 * 60 * 1000)
  return {
    dia: local.getUTCDay(),
    minutos: local.getUTCHours() * 60 + local.getUTCMinutes(),
    fechaISO: local.toISOString().slice(0, 10),
  }
}

function aMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + (m || 0)
}

function enHorario(minutos: number, inicio: string, fin: string): boolean {
  const a = aMinutos(inicio)
  const b = aMinutos(fin)
  if (a === b) return true // franja de todo el día
  return a < b ? minutos >= a && minutos < b : minutos >= a || minutos < b // cruza medianoche
}

/** Franja que aplica ahora: si varias coinciden gana el multiplicador más alto. */
export function franjaVigente(
  fecha: Date,
  franjas: Franja[],
  festivos: Iterable<string>,
  config: Pick<
    ConfigDomicilio,
    'recargo_manual_activo' | 'recargo_manual_nombre' | 'recargo_manual_multiplicador' | 'recargo_manual_factor_tiempo' | 'recargo_manual_hasta'
  >,
): FranjaAplicada {
  const { dia, minutos, fechaISO } = horaBogota(fecha)
  const esFestivo = new Set(festivos).has(fechaISO)
  const candidatas: FranjaAplicada[] = franjas
    .filter((f) => f.activa)
    .filter((f) => f.dias.includes(dia) || (f.incluye_festivos && esFestivo))
    .filter((f) => enHorario(minutos, f.hora_inicio, f.hora_fin))
    .map((f) => ({ nombre: f.nombre, multiplicador: Number(f.multiplicador), factor_tiempo: Number(f.factor_tiempo) }))

  const manualVigente =
    config.recargo_manual_activo && (!config.recargo_manual_hasta || new Date(config.recargo_manual_hasta) > fecha)
  if (manualVigente) {
    candidatas.push({
      nombre: config.recargo_manual_nombre || 'Recargo especial',
      multiplicador: Number(config.recargo_manual_multiplicador),
      factor_tiempo: Number(config.recargo_manual_factor_tiempo),
    })
  }

  return candidatas.reduce<FranjaAplicada>(
    (mejor, f) => (f.multiplicador > mejor.multiplicador ? f : mejor),
    { nombre: 'Normal', multiplicador: 1, factor_tiempo: 1 },
  )
}

/** Tarifa del rango que contiene los km; por encima del último rango suma el valor por km adicional. */
export function tarifaPorRango(km: number, rangos: Rango[], valorKmAdicional: number): number {
  if (!rangos.length) throw new Error('No hay rangos de tarifa configurados')
  const ordenados = [...rangos].sort((a, b) => a.km_desde - b.km_desde)
  const rango = ordenados.find((r) => km >= r.km_desde && (r.km_hasta === null || km < r.km_hasta))
  if (rango) return rango.tarifa
  const ultimo = ordenados[ordenados.length - 1]
  if (km < ordenados[0].km_desde) return ordenados[0].tarifa
  const limite = ultimo.km_hasta ?? ultimo.km_desde
  return ultimo.tarifa + Math.ceil(km - limite) * valorKmAdicional
}

export function redondearHaciaArriba(valor: number, paso: number): number {
  if (paso <= 0) return Math.round(valor)
  return Math.ceil(Math.round(valor) / paso) * paso
}

function redondearDecimales(valor: number, decimales: number): number {
  const f = 10 ** decimales
  return Math.round(valor * f) / f
}

/** domicilio = min(tope, max(mínimo, redondeo(tarifa_rango(km) × multiplicador))) */
export function calcularDomicilio(
  distancia: Distancia,
  config: Pick<ConfigDomicilio, 'tarifa_minima' | 'tarifa_maxima' | 'redondeo' | 'valor_km_adicional' | 'minutos_preparacion'>,
  rangos: Rango[],
  franja: FranjaAplicada,
): CotizacionDomicilio {
  const tarifaBase = tarifaPorRango(distancia.km, rangos, config.valor_km_adicional)
  const conRecargo = redondearHaciaArriba(tarifaBase * franja.multiplicador, config.redondeo)
  const tope = config.tarifa_maxima > 0 ? config.tarifa_maxima : Number.POSITIVE_INFINITY
  const domicilio = Math.min(tope, Math.max(config.tarifa_minima, conRecargo))
  return {
    km: redondearDecimales(distancia.km, 2),
    minutos_ruta: Math.round(distancia.minutos),
    fuente: distancia.fuente,
    tarifa_base: tarifaBase,
    franja: franja.nombre,
    multiplicador: franja.multiplicador,
    factor_tiempo: franja.factor_tiempo,
    domicilio,
    tiempo_estimado_min: Math.round(config.minutos_preparacion + distancia.minutos * franja.factor_tiempo),
  }
}

/** Clave de caché: coordenadas redondeadas a 4 decimales (~11 m). */
export function claveCache(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`
}
