// Diagnóstico: qué tan bien ubican direcciones reales del norte de Bogotá los servicios gratuitos.
import { leerDireccion, regexNombreOsm } from '../src/lib/nomenclatura.ts'

const CAJA = { sur: 4.66, oeste: -74.1, norte: 4.8, este: -73.99 }
const UA = 'SushiEnCasaGO-diagnostico/1.0 (github.com/Tomashvii/SushiencasaGO)'
const DIRS = [
  'Calle 147 # 19-20', 'Cl 147 # 19 - 20', 'Carrera 19 # 147-20', 'Kr 7 # 155c - 20', 'Ak 7 # 155c 20', 'Calle 161 # 7-50',
  'Calle 140 # 11-45', 'Carrera 15 # 124-30', 'Av Carrera 15 # 127-03', 'Calle 127 # 7a-45', 'Cra 9 # 113-52', 'Calle 116 # 15-80',
  'Calle 153 # 9-20', 'Carrera 58 # 128-40', 'Calle 134 # 9-51', 'Carrera 11 # 93-46', 'Calle 100 # 19-61', 'Calle 145 # 21-15',
  'Calle 170 # 67-51', 'Carrera 45 # 175-60', 'Diagonal 127a # 17-34', 'Transversal 21 # 98-71', 'Calle 138 # 55-38', 'Carrera 72 # 152b-80',
  'Calle 152 # 58c-50', 'Calle 183 # 45-03', 'Cl 106 # 18a-30', 'Calle 122 # 18b-30', 'Calle 163a # 8h-15', 'Calle 187 # 15-20',
]
const espera = (ms) => new Promise((r) => setTimeout(r, ms))
async function http(url, init = {}) {
  const t0 = Date.now()
  try {
    const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(25000) })
    const txt = await r.text()
    return { ok: r.ok, status: r.status, ms: Date.now() - t0, json: (() => { try { return JSON.parse(txt) } catch { return null } })(), txt: txt.slice(0, 200) }
  } catch (e) {
    return { ok: false, status: 'ERR ' + e.name, ms: Date.now() - t0 }
  }
}
const b = `${CAJA.sur},${CAJA.oeste},${CAJA.norte},${CAJA.este}`
function consultaActual(dir) {
  const claves = '~"^(name|alt_name|official_name|old_name)$"'
  return `[out:json][timeout:10];
way["highway"][${claves}~"${regexNombreOsm(dir.via.tipo, dir.via.numero)}",i](${b})->.a;
way["highway"][${claves}~"${regexNombreOsm(dir.cruce.tipo, dir.cruce.numero)}",i](${b})->.b;
node(w.a)->.na;
node(w.b)->.nb;
node.na.nb;
out 1;`
}
function consultaNombre(dir) {
  return `[out:json][timeout:20];
way["highway"]["name"~"${regexNombreOsm(dir.via.tipo, dir.via.numero)}",i](${b})->.a;
way["highway"]["name"~"${regexNombreOsm(dir.cruce.tipo, dir.cruce.numero)}",i](${b})->.b;
node(w.a)->.na;
node(w.b)->.nb;
node.na.nb;
out 1;
.a out tags 3;
.b out tags 3;`
}
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
const res = {}
const sumar = (k, ok) => { res[k] ??= { ok: 0, n: 0 }; res[k].n++; if (ok) res[k].ok++ }
for (const d of DIRS) {
  const dir = leerDireccion(d)
  console.log(`\n=== ${d} → ${dir ? dir.normalizada : 'NO SE ENTIENDE'}`)
  if (!dir) { sumar('parser', false); continue }
  sumar('parser', true)
  // A) consulta actual en overpass-api.de
  for (const [nombre, consulta, url] of [['A actual@overpass-api', consultaActual(dir), OVERPASS[0]], ['B name@overpass-api', consultaNombre(dir), OVERPASS[0]], ['C name@private.coffee', consultaNombre(dir), OVERPASS[1]]]) {
    const r = await http(url, { method: 'POST', body: new URLSearchParams({ data: consulta }) })
    const nodos = r.json?.elements?.filter((e) => e.type === 'node') ?? []
    const vias = r.json?.elements?.filter((e) => e.type === 'way').map((e) => e.tags?.name) ?? []
    sumar(nombre, nodos.length > 0)
    console.log(`  ${nombre}: ${r.status} ${r.ms}ms nodo=${nodos[0] ? nodos[0].lat.toFixed(5) + ',' + nodos[0].lon.toFixed(5) : '—'} vias=${[...new Set(vias)].join(' | ')} ${r.ok ? '' : r.txt ?? ''}`)
    await espera(1500)
  }
  // D) Nominatim texto libre
  for (const [nombre, q] of [['D nominatim libre', `${d}, Bogotá, Colombia`], ['E nominatim normalizada', `${dir.via.avenida ? 'Avenida ' : ''}${dir.via.tipo} ${dir.via.numero} ${dir.cruce.numero}-${dir.placa ?? ''}, Bogotá`]]) {
    const p = new URLSearchParams({ q, format: 'jsonv2', limit: '1', countrycodes: 'co', viewbox: `${CAJA.oeste},${CAJA.norte},${CAJA.este},${CAJA.sur}`, bounded: '1', addressdetails: '1' })
    const r = await http(`https://nominatim.openstreetmap.org/search?${p}`)
    const f = r.json?.[0]
    sumar(nombre, !!f)
    console.log(`  ${nombre}: ${r.status} ${r.ms}ms ${f ? `${(+f.lat).toFixed(5)},${(+f.lon).toFixed(5)} [${f.addresstype}] ${f.display_name.slice(0, 80)}` : '—'}`)
    await espera(1200)
  }
  // F) Photon
  const p = new URLSearchParams({ q: `${d}, Bogotá`, limit: '1', lang: 'es', bbox: `${CAJA.oeste},${CAJA.sur},${CAJA.este},${CAJA.norte}` })
  const r = await http(`https://photon.komoot.io/api/?${p}`)
  const f = r.json?.features?.[0]
  sumar('F photon', !!f)
  console.log(`  F photon: ${r.status} ${r.ms}ms ${f ? `${f.geometry.coordinates[1].toFixed(5)},${f.geometry.coordinates[0].toFixed(5)} ${[f.properties.name, f.properties.street, f.properties.housenumber, f.properties.osm_value].join(' / ')}` : '—'}`)
  await espera(800)
}
console.log('\n=== RESUMEN')
for (const [k, v] of Object.entries(res)) console.log(`${k}: ${v.ok}/${v.n}`)
