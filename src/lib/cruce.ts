// Ubica una dirección colombiana ("Calle 147 # 19-20") con datos de OpenStreetMap.
// 1) Trae de Overpass la vía principal y las vías que la cruzan (con su geometría).
// 2) Si existe el cruce exacto, toma el punto donde se tocan (o donde más se acercan).
// 3) Si el cruce no está en el mapa (pasa mucho con 155C, 8H, etc.), interpola sobre la vía
//    entre los cruces vecinos (155 y 156, por ejemplo), porque la numeración es continua.
// 4) Corre la placa (los metros desde la esquina) hacia el cruce siguiente.
// Lógica pura (salvo consultarOverpass) para probarla con datos reales y con pruebas.
import type { DireccionColombiana, TipoVia } from './nomenclatura'

export type Punto = { lat: number; lng: number }
export type Via = { nombre: string; tramos: Punto[][] }
export type ResultadoCruce = Punto & { precision: 'esquina' | 'interpolada'; detalle: string }

/** Servidores públicos de Overpass: el principal se satura seguido, por eso hay respaldo. */
export const SERVIDORES_OVERPASS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]

/** "155C" → 155.3; "155 Bis" → 155.05; "155A Bis" → 155.15. Respeta el orden real de Bogotá. */
export function valorNumero(numero: string): number | null {
  const m = /^(\d{1,3})\s*([A-Ha-h])?\s*(bis)?\s*([A-Ha-h])?$/i.exec(numero.trim())
  if (!m) return null
  const letra = (m[2] ?? '').toUpperCase()
  return Number(m[1]) + (letra ? (letra.charCodeAt(0) - 64) / 10 : 0) + (m[3] ? 0.05 : 0)
}

const TIPOS_CRUCE: Record<TipoVia, string> = {
  Calle: '(Carrera|Transversal)',
  Diagonal: '(Carrera|Transversal)',
  Carrera: '(Calle|Diagonal)',
  Transversal: '(Calle|Diagonal)',
}

/** Lee el número de una vía de OSM: "Avenida Carrera 15" → 15; "Calle 155C" → 155.3; "Calle 155 C Bis" → 155.35 */
export function numeroDeNombre(nombre: string): number | null {
  const m = /(?:Calle|Carrera|Diagonal|Transversal)\s+(\d{1,3}\s?[A-Ha-h]?(?:\s?bis)?(?:\s?[A-Ha-h])?)\b/i.exec(nombre)
  return m ? valorNumero(m[1]) : null
}

export function consultaOverpass(dir: DireccionColombiana, caja: { sur: number; oeste: number; norte: number; este: number }, regexVia: string): string {
  const b = `${caja.sur},${caja.oeste},${caja.norte},${caja.este}`
  const tipos = TIPOS_CRUCE[dir.via.tipo]
  return `[out:json][timeout:20];
way["highway"]["name"~"${regexVia}",i](${b})->.via;
way["highway"]["name"~"^(Avenida |Av[.] )?${tipos} [0-9]",i](around.via:150)->.cruces;
.via out geom;
.cruces out geom;`
}

type Elemento = { type: string; tags?: { name?: string }; geometry?: { lat: number; lon: number }[] }

/** Agrupa los tramos de OSM por nombre de vía. */
export function viasDeRespuesta(elementos: Elemento[]): Via[] {
  const porNombre = new Map<string, Via>()
  for (const e of elementos) {
    if (e.type !== 'way' || !e.tags?.name || !e.geometry?.length) continue
    const v = porNombre.get(e.tags.name) ?? { nombre: e.tags.name, tramos: [] }
    v.tramos.push(e.geometry.map((g) => ({ lat: g.lat, lng: g.lon })))
    porNombre.set(e.tags.name, v)
  }
  return [...porNombre.values()]
}

// --- Geometría en metros (proyección local; en Bogotá basta) -------------------
const M_LAT = 110_574
const M_LNG = 111_320 * Math.cos((4.7 * Math.PI) / 180)
const aXY = (p: Punto) => ({ x: p.lng * M_LNG, y: p.lat * M_LAT })
const aPunto = (q: { x: number; y: number }): Punto => ({ lat: q.y / M_LAT, lng: q.x / M_LNG })

export function distanciaM(a: Punto, b: Punto): number {
  const p = aXY(a)
  const q = aXY(b)
  return Math.hypot(p.x - q.x, p.y - q.y)
}

/** Punto más cercano de un segmento a un punto. */
function cercanoEnSegmento(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
  return { x: a.x + t * dx, y: a.y + t * dy }
}

/** Punto de la vía A más cercano a la vía B, y la distancia entre ambas (0 si se cruzan). */
export function puntoDeCruce(a: Via, b: Via): { punto: Punto; distancia: number } | null {
  let mejor: { punto: Punto; distancia: number } | null = null
  for (const ta of a.tramos)
    for (const tb of b.tramos) {
      const A = ta.map(aXY)
      const B = tb.map(aXY)
      for (let i = 0; i < A.length - 1; i++)
        for (let j = 0; j < B.length - 1; j++) {
          // cruce exacto de segmentos
          const r = { x: A[i + 1].x - A[i].x, y: A[i + 1].y - A[i].y }
          const s = { x: B[j + 1].x - B[j].x, y: B[j + 1].y - B[j].y }
          const den = r.x * s.y - r.y * s.x
          if (den) {
            const t = ((B[j].x - A[i].x) * s.y - (B[j].y - A[i].y) * s.x) / den
            const u = ((B[j].x - A[i].x) * r.y - (B[j].y - A[i].y) * r.x) / den
            if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { punto: aPunto({ x: A[i].x + t * r.x, y: A[i].y + t * r.y }), distancia: 0 }
          }
          // si no se tocan, el par de puntos más cercano
          for (const [p, q] of [
            [cercanoEnSegmento(B[j], A[i], A[i + 1]), B[j]],
            [cercanoEnSegmento(B[j + 1], A[i], A[i + 1]), B[j + 1]],
            [A[i], cercanoEnSegmento(A[i], B[j], B[j + 1])],
            [A[i + 1], cercanoEnSegmento(A[i + 1], B[j], B[j + 1])],
          ]) {
            const d = Math.hypot(p.x - q.x, p.y - q.y)
            if (!mejor || d < mejor.distancia) mejor = { punto: aPunto(p), distancia: d }
          }
        }
    }
  return mejor
}

/** Proyecta un punto sobre la vía: devuelve el tramo y la posición (metros desde su inicio). */
function proyectar(via: Via, p: Punto) {
  const P = aXY(p)
  let mejor: { tramo: number; m: number; d: number } | null = null
  via.tramos.forEach((tramo, ti) => {
    let acumulado = 0
    const T = tramo.map(aXY)
    for (let i = 0; i < T.length - 1; i++) {
      const c = cercanoEnSegmento(P, T[i], T[i + 1])
      const d = Math.hypot(c.x - P.x, c.y - P.y)
      const m = acumulado + Math.hypot(c.x - T[i].x, c.y - T[i].y)
      if (!mejor || d < mejor.d) mejor = { tramo: ti, m, d }
      acumulado += Math.hypot(T[i + 1].x - T[i].x, T[i + 1].y - T[i].y)
    }
  })
  return mejor as { tramo: number; m: number; d: number } | null
}

/** Punto a "m" metros del inicio de un tramo. */
function puntoEnTramo(tramo: Punto[], m: number): Punto {
  const T = tramo.map(aXY)
  let resto = Math.max(0, m)
  for (let i = 0; i < T.length - 1; i++) {
    const l = Math.hypot(T[i + 1].x - T[i].x, T[i + 1].y - T[i].y)
    if (resto <= l || i === T.length - 2) {
      const t = l ? Math.min(1, resto / l) : 0
      return aPunto({ x: T[i].x + t * (T[i + 1].x - T[i].x), y: T[i].y + t * (T[i + 1].y - T[i].y) })
    }
    resto -= l
  }
  return tramo[0]
}

/** Avanza "metros" sobre la vía desde "desde" en dirección a "hacia". */
function avanzar(via: Via, desde: Punto, hacia: Punto, metros: number): Punto {
  const a = proyectar(via, desde)
  const b = proyectar(via, hacia)
  if (!a || !b || a.tramo !== b.tramo || a.m === b.m) return desde
  const destino = a.m + Math.sign(b.m - a.m) * Math.min(metros, Math.abs(b.m - a.m))
  return puntoEnTramo(via.tramos[a.tramo], destino)
}

/** Une todos los tramos de la vía principal en una sola "vía". */
function fusionar(vias: Via[], nombre: string): Via {
  return { nombre, tramos: vias.flatMap((v) => v.tramos) }
}

const MAX_SEPARACION_CRUCE = 60 // m: más lejos ya no es el mismo cruce

/**
 * Calcula la ubicación con la vía principal y sus cruces ya descargados.
 * viasPrincipales: los tramos con el nombre de la vía; cruces: las vías perpendiculares cercanas.
 */
export function ubicarEnVias(dir: DireccionColombiana, viasPrincipales: Via[], cruces: Via[]): ResultadoCruce | null {
  if (!viasPrincipales.length) return null
  const via = fusionar(viasPrincipales, viasPrincipales[0].nombre)
  const objetivo = valorNumero(dir.cruce.numero)
  if (objetivo === null) return null

  // Cada cruce numerado con su punto sobre la vía principal
  const puntos: { valor: number; punto: Punto; nombre: string }[] = []
  for (const c of cruces) {
    const valor = numeroDeNombre(c.nombre)
    if (valor === null || c.nombre === via.nombre) continue
    const r = puntoDeCruce(via, c)
    if (r && r.distancia <= MAX_SEPARACION_CRUCE) puntos.push({ valor, punto: r.punto, nombre: c.nombre })
  }
  if (!puntos.length) return null

  const placa = dir.placa ?? 0
  const exacto = puntos.filter((p) => Math.abs(p.valor - objetivo) < 0.001)
  // El cruce siguiente (para correr la placa) es el de número mayor más cercano.
  const siguiente = (desde: number) => puntos.filter((p) => p.valor > desde).sort((a, b) => a.valor - b.valor)[0]
  const anterior = (desde: number) => puntos.filter((p) => p.valor < desde).sort((a, b) => b.valor - a.valor)[0]

  if (exacto.length) {
    const esquina = exacto[0]
    const sig = siguiente(objetivo)
    const ant = anterior(objetivo)
    let punto = esquina.punto
    if (placa > 0 && sig) punto = avanzar(via, esquina.punto, sig.punto, placa)
    else if (placa > 0 && ant) {
      // Sin cruce siguiente: se corre en sentido contrario al anterior
      const atras = avanzar(via, esquina.punto, ant.punto, placa)
      punto = { lat: 2 * esquina.punto.lat - atras.lat, lng: 2 * esquina.punto.lng - atras.lng }
    }
    return { ...punto, precision: 'esquina', detalle: `${via.nombre} con ${esquina.nombre}` }
  }

  // Sin el cruce exacto: interpolar entre el anterior y el siguiente sobre la vía
  const ant = anterior(objetivo)
  const sig = siguiente(objetivo)
  if (ant && sig && sig.valor - ant.valor <= 6) {
    const pa = proyectar(via, ant.punto)
    const pb = proyectar(via, sig.punto)
    if (pa && pb && pa.tramo === pb.tramo) {
      const frac = (objetivo - ant.valor) / (sig.valor - ant.valor)
      const m = pa.m + frac * (pb.m - pa.m) + Math.sign(pb.m - pa.m) * Math.min(placa, Math.abs(pb.m - pa.m) * (1 - frac))
      return { ...puntoEnTramo(via.tramos[pa.tramo], m), precision: 'interpolada', detalle: `${via.nombre} entre ${ant.nombre} y ${sig.nombre}` }
    }
    const frac = (objetivo - ant.valor) / (sig.valor - ant.valor)
    return {
      lat: ant.punto.lat + frac * (sig.punto.lat - ant.punto.lat),
      lng: ant.punto.lng + frac * (sig.punto.lng - ant.punto.lng),
      precision: 'interpolada',
      detalle: `${via.nombre} entre ${ant.nombre} y ${sig.nombre}`,
    }
  }
  // Solo hay cruces de un lado y cerca: el más próximo sirve de aproximación
  const cercano = [...puntos].sort((a, b) => Math.abs(a.valor - objetivo) - Math.abs(b.valor - objetivo))[0]
  if (Math.abs(cercano.valor - objetivo) <= 2) return { ...cercano.punto, precision: 'interpolada', detalle: `${via.nombre} cerca de ${cercano.nombre}` }
  return null
}

/** Pregunta a Overpass probando los servidores en orden; cada uno con tiempo límite. */
export async function consultarOverpass(consulta: string, senal?: AbortSignal, servidores = SERVIDORES_OVERPASS, msPorServidor = 8000): Promise<Elemento[] | null> {
  for (const url of servidores) {
    if (senal?.aborted) throw new DOMException('cancelada', 'AbortError')
    // Tiempo límite por servidor sin AbortSignal.any (no existe en iPhone con iOS < 17.4)
    const control = new AbortController()
    const reloj = setTimeout(() => control.abort(), msPorServidor)
    const cancelar = () => control.abort()
    senal?.addEventListener('abort', cancelar)
    try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: consulta }), signal: control.signal })
      if (!r.ok) continue
      const datos = await r.json()
      // Overpass a veces responde 200 con un error de tiempo o de cupo en "remark"
      if (datos?.remark && /error|timed out|rate/i.test(datos.remark) && !datos.elements?.length) continue
      return datos.elements ?? []
    } catch (e) {
      if (senal?.aborted) throw e
    } finally {
      clearTimeout(reloj)
      senal?.removeEventListener('abort', cancelar)
    }
  }
  return null
}

const cache = new Map<string, Elemento[]>()

/** Ubica una dirección con nomenclatura en OSM. null si no hay datos suficientes o los servidores no responden. */
export async function ubicarCruce(
  dir: DireccionColombiana,
  regexVia: string,
  caja: { sur: number; oeste: number; norte: number; este: number },
  senal?: AbortSignal,
  servidores?: string[],
): Promise<ResultadoCruce | null> {
  const consulta = consultaOverpass(dir, caja, regexVia)
  // La misma vía y cruce se reusan mientras el cliente corrige la placa (19-2 → 19-20)
  let elementos = cache.get(consulta) ?? null
  if (!elementos) {
    elementos = await consultarOverpass(consulta, senal, servidores)
    if (!elementos) return null
    cache.set(consulta, elementos)
    if (cache.size > 30) cache.delete(cache.keys().next().value!)
  }
  const re = new RegExp(regexVia, 'i')
  const vias = viasDeRespuesta(elementos)
  return ubicarEnVias(
    dir,
    vias.filter((v) => re.test(v.nombre)),
    vias.filter((v) => !re.test(v.nombre)),
  )
}

// --- Datos locales (public/datos/calles-norte.json, generado desde OpenStreetMap) ---------

export type DatosCalles = { version: number; escala: number; nombres: string[]; vias: [number, number[]][] }

/** Índice por nombre: "Calle 147" → tramos. */
export type IndiceCalles = Map<string, Punto[][]>

export function indexarCalles(d: DatosCalles): IndiceCalles {
  const indice: IndiceCalles = new Map()
  for (const [i, plano] of d.vias) {
    const puntos: Punto[] = []
    let lat = 0
    let lng = 0
    for (let k = 0; k < plano.length; k += 2) {
      lat += plano[k]
      lng += plano[k + 1]
      puntos.push({ lat: lat / d.escala, lng: lng / d.escala })
    }
    const nombre = d.nombres[i]
    const lista = indice.get(nombre) ?? []
    lista.push(puntos)
    indice.set(nombre, lista)
  }
  return indice
}

const RE_TIPO_CRUCE: Record<TipoVia, RegExp> = {
  Calle: /^(Avenida |Av[.] )?(Carrera|Transversal) \d/i,
  Diagonal: /^(Avenida |Av[.] )?(Carrera|Transversal) \d/i,
  Carrera: /^(Avenida |Av[.] )?(Calle|Diagonal) \d/i,
  Transversal: /^(Avenida |Av[.] )?(Calle|Diagonal) \d/i,
}

/** Ubica la dirección con el índice local: sin red, instantáneo. */
export function ubicarConIndice(dir: DireccionColombiana, regexVia: string, indice: IndiceCalles): ResultadoCruce | null {
  const re = new RegExp(regexVia, 'i')
  const objetivo = valorNumero(dir.cruce.numero)
  if (objetivo === null) return null
  const principales: Via[] = []
  const cruces: Via[] = []
  for (const [nombre, tramos] of indice) {
    if (re.test(nombre)) principales.push({ nombre, tramos })
    else if (RE_TIPO_CRUCE[dir.via.tipo].test(nombre)) {
      const n = numeroDeNombre(nombre)
      if (n !== null && Math.abs(n - objetivo) <= 6) cruces.push({ nombre, tramos })
    }
  }
  return ubicarEnVias(dir, principales, cruces)
}
