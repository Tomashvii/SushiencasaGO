// Genera public/datos/calles-norte.json: las vías con nomenclatura (Calle, Carrera, Diagonal, Transversal)
// del norte de Bogotá, con su geometría comprimida. Así la app ubica direcciones sin depender de servidores
// externos (Overpass se satura seguido). Entrada: GeoJSON (líneas) exportado con osmium desde Geofabrik.
// Uso: node scripts/generar-calles.mjs vias.geojson public/datos/calles-norte.json
import fs from 'node:fs'

const [entrada, salida] = process.argv.slice(2)
const NOMBRE = /^(Avenida |Av[.] )?(Calle|Carrera|Diagonal|Transversal) \d/i
const datos = JSON.parse(fs.readFileSync(entrada, 'utf8'))
const nombres = []
const indice = new Map()
const vias = []
const escala = 1e5 // ~1 m

// Simplificación Douglas-Peucker en metros (tolerancia 3 m) para pesar menos
function simplificar(puntos, tol = 3) {
  if (puntos.length < 3) return puntos
  const mx = 111320 * Math.cos((4.7 * Math.PI) / 180)
  const my = 110574
  const d = (p, a, b) => {
    const [px, py, ax, ay, bx, by] = [p[0] * mx, p[1] * my, a[0] * mx, a[1] * my, b[0] * mx, b[1] * my]
    const dx = bx - ax, dy = by - ay
    const l2 = dx * dx + dy * dy
    const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
  }
  let max = 0, idx = 0
  for (let i = 1; i < puntos.length - 1; i++) {
    const v = d(puntos[i], puntos[0], puntos.at(-1))
    if (v > max) (max = v), (idx = i)
  }
  if (max <= tol) return [puntos[0], puntos.at(-1)]
  return [...simplificar(puntos.slice(0, idx + 1), tol).slice(0, -1), ...simplificar(puntos.slice(idx), tol)]
}

for (const f of datos.features) {
  const nombre = f.properties?.name
  if (!nombre || !NOMBRE.test(nombre)) continue
  const lineas = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : []
  for (const linea of lineas) {
    const s = simplificar(linea)
    if (!indice.has(nombre)) indice.set(nombre, nombres.push(nombre) - 1)
    // [lng, lat] → enteros con deltas: [lat0, lng0, dlat1, dlng1, ...]
    const plano = []
    let plat = 0, plng = 0
    for (const [lng, lat] of s) {
      const ilat = Math.round(lat * escala), ilng = Math.round(lng * escala)
      plano.push(ilat - plat, ilng - plng)
      plat = ilat
      plng = ilng
    }
    vias.push([indice.get(nombre), plano])
  }
}
fs.mkdirSync(salida.replace(/\/[^/]+$/, ''), { recursive: true })
fs.writeFileSync(salida, JSON.stringify({ version: 1, generado: new Date().toISOString().slice(0, 10), fuente: '© OpenStreetMap (ODbL)', escala, nombres, vias }))
console.log(`${nombres.length} nombres, ${vias.length} tramos, ${(fs.statSync(salida).size / 1024).toFixed(0)} KB`)
