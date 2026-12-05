import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, Polygon, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'

const icono = L.divIcon({
  className: '',
  html: '<div style="width:34px;height:34px;transform:translate(-50%,-100%);position:absolute"><svg viewBox="0 0 24 24" width="34" height="34"><path fill="#FF5733" stroke="#1A1A1A" stroke-width="1.2" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7z"/><circle cx="12" cy="9" r="2.6" fill="#1A1A1A"/></svg></div>',
  iconSize: [0, 0],
})

const iconoCocina = L.divIcon({
  className: '',
  html: '<div style="transform:translate(-50%,-50%);position:absolute;background:#1A1A1A;color:#F0E2D1;border-radius:999px;padding:2px 8px;font:500 11px Jost,sans-serif;white-space:nowrap">Cocina</div>',
  iconSize: [0, 0],
})

/** Convierte GeoJSON [lng, lat] a posiciones de Leaflet [lat, lng]. */
function anillosDe(cobertura: unknown): [number, number][][] {
  const g = cobertura as { type?: string; coordinates?: unknown; geometry?: unknown; features?: { geometry: unknown }[] } | null
  if (!g) return []
  if (g.type === 'Feature') return anillosDe(g.geometry)
  if (g.type === 'FeatureCollection') return (g.features ?? []).flatMap((f) => anillosDe(f.geometry))
  const convertir = (anillo: number[][]) => anillo.map(([lng, lat]) => [lat, lng] as [number, number])
  if (g.type === 'Polygon') return [(g.coordinates as number[][][])[0]].map(convertir)
  if (g.type === 'MultiPolygon') return (g.coordinates as number[][][][]).map((p) => convertir(p[0]))
  return []
}

function Centrar({ posicion }: { posicion: [number, number] | null }) {
  const mapa = useMap()
  useEffect(() => {
    if (posicion) mapa.setView(posicion, Math.max(mapa.getZoom(), 16), { animate: true })
  }, [posicion, mapa])
  return null
}

function ClicParaMover({ onMover }: { onMover: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onMover(e.latlng.lat, e.latlng.lng) })
  return null
}

export default function MapaPin({
  posicion,
  centroInicial,
  cobertura,
  cocina,
  onMover,
  alto = 'h-64',
}: {
  posicion: { lat: number; lng: number } | null
  centroInicial: { lat: number; lng: number }
  cobertura?: unknown
  cocina?: { lat: number; lng: number }
  onMover: (lat: number, lng: number) => void
  alto?: string
}) {
  const anillos = useMemo(() => anillosDe(cobertura), [cobertura])
  const pos: [number, number] | null = posicion ? [posicion.lat, posicion.lng] : null
  return (
    <div className={`overflow-hidden rounded-2xl ring-1 ring-carbon/20 ${alto}`}>
      <MapContainer center={[centroInicial.lat, centroInicial.lng]} zoom={13} className="h-full w-full" scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        {anillos.map((a, i) => (
          <Polygon key={i} positions={a} pathOptions={{ color: '#1A1A1A', weight: 1.5, fillColor: '#FF5733', fillOpacity: 0.08 }} />
        ))}
        {cocina && <Marker position={[cocina.lat, cocina.lng]} icon={iconoCocina} interactive={false} />}
        {pos && (
          <Marker
            position={pos}
            icon={icono}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const p = (e.target as L.Marker).getLatLng()
                onMover(p.lat, p.lng)
              },
            }}
          />
        )}
        <ClicParaMover onMover={onMover} />
        <Centrar posicion={pos} />
      </MapContainer>
    </div>
  )
}
