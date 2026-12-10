// Diagnóstico v2: algoritmo nuevo (cruce.ts) contra direcciones reales del norte de Bogotá.
import { leerDireccion, regexNombreOsm } from '../src/lib/nomenclatura.ts'
import { consultaOverpass, ubicarCruce, SERVIDORES_OVERPASS } from '../src/lib/cruce.ts'

// Node no manda User-Agent y Overpass lo rechaza (429); los navegadores sí lo mandan.
const fetchOriginal = globalThis.fetch
globalThis.fetch = (url, init = {}) => fetchOriginal(url, { ...init, headers: { 'User-Agent': 'SushiEnCasaGO/1.0 (+https://github.com/Tomashvii/SushiencasaGO)', ...(init.headers ?? {}) } })
const CAJA = { sur: 4.66, oeste: -74.1, norte: 4.8, este: -73.99 }
const DIRS = process.argv[2] ? [process.argv[2]] : [
  'Calle 147 # 19-20', 'Cl 147 # 19 - 20', 'Carrera 19 # 147-20', 'Kr 7 # 155c - 20', 'Ak 7 # 155c 20', 'Calle 161 # 7-50',
  'Calle 140 # 11-45', 'Carrera 15 # 124-30', 'Av Carrera 15 # 127-03', 'Calle 127 # 7a-45', 'Cra 9 # 113-52', 'Calle 116 # 15-80',
  'Calle 153 # 9-20', 'Carrera 58 # 128-40', 'Calle 134 # 9-51', 'Carrera 11 # 93-46', 'Calle 100 # 19-61', 'Calle 145 # 21-15',
  'Calle 170 # 67-51', 'Carrera 45 # 175-60', 'Diagonal 127a # 17-34', 'Transversal 21 # 98-71', 'Calle 138 # 55-38', 'Carrera 72 # 152b-80',
  'Calle 152 # 58c-50', 'Calle 183 # 45-03', 'Cl 106 # 18a-30', 'Calle 122 # 18b-30', 'Calle 163a # 8h-15', 'Calle 187 # 15-20',
]
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

// 1) Estado de cada servidor con una consulta de muestra (muestra "remark")
const muestra = leerDireccion('Calle 147 # 19-20')
const q = consultaOverpass(muestra, CAJA, regexNombreOsm(muestra.via.tipo, muestra.via.numero))
console.log('Consulta de muestra:\n' + q)
for (const url of SERVIDORES_OVERPASS) {
  const t0 = Date.now()
  try {
    const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(20000) })
    const txt = await r.text()
    let j = null; try { j = JSON.parse(txt) } catch {}
    const nombres = [...new Set((j?.elements ?? []).map((e) => e.tags?.name))]
    console.log(`SERVIDOR ${url}: ${r.status} ${Date.now() - t0}ms elementos=${j?.elements?.length ?? '-'} remark=${j?.remark ?? ''} nombres=${nombres.slice(0, 15).join(' | ')} ${j ? '' : 'CUERPO:' + (txt.match(/<strong[^>]*>Error<\/strong>[^<]*/g) ?? [txt.slice(0, 200)]).join(' ; ')}`)
  } catch (e) { console.log(`SERVIDOR ${url}: ERR ${e.name} ${Date.now() - t0}ms`) }
}
// 2) Photon sin "lang" (lang=es da 400)
for (const texto of ['Unicentro', 'Calle 147 19-20', 'Conjunto Cedritos']) {
  const p = new URLSearchParams({ q: `${texto}, Bogotá`, limit: '3', bbox: `${CAJA.oeste},${CAJA.sur},${CAJA.este},${CAJA.norte}` })
  const r = await fetch(`https://photon.komoot.io/api/?${p}`, { headers: { 'User-Agent': 'SushiEnCasaGO-diagnostico' } })
  const j = await r.json().catch(() => null)
  console.log(`PHOTON "${texto}": ${r.status} ${(j?.features ?? []).map((f) => `${f.properties.name ?? ''} ${f.properties.street ?? ''} @${f.geometry.coordinates[1].toFixed(4)},${f.geometry.coordinates[0].toFixed(4)}`).join(' | ')}`)
  const r2 = await fetch(`https://photon.komoot.io/api/?q=Unicentro&lang=es`)
  if (texto === 'Unicentro') console.log(`PHOTON lang=es → ${r2.status} ${(await r2.text()).slice(0, 120)}`)
}
// 3) Algoritmo nuevo con cada dirección
let ok = 0, esquina = 0
const tiempos = []
for (const d of DIRS) {
  const dir = leerDireccion(d)
  const t0 = Date.now()
  const r = await ubicarCruce(dir, regexNombreOsm(dir.via.tipo, dir.via.numero), CAJA)
  tiempos.push(Date.now() - t0)
  if (r) ok++
  if (r?.precision === 'esquina') esquina++
  console.log(`DIR ${d.padEnd(26)} ${String(Date.now() - t0).padStart(5)}ms → ${r ? `${r.lat.toFixed(5)},${r.lng.toFixed(5)} [${r.precision}] ${r.detalle}` : 'NO UBICADA'}`)
  await espera(1200)
}
tiempos.sort((a, b) => a - b)
console.log(`\nRESUMEN: ubicadas ${ok}/${DIRS.length} (esquina ${esquina}) · mediana ${tiempos[Math.floor(tiempos.length / 2)]}ms · máx ${tiempos.at(-1)}ms`)
