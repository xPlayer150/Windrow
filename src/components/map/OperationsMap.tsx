import { memo, useMemo } from 'react'
import { CircleMarker, GeoJSON, LayerGroup, LayersControl, MapContainer, Marker, Polygon, Popup, TileLayer, Tooltip } from 'react-leaflet'
import type { FeatureCollection, LineString } from 'geojson'
import type { Depot } from '../../types/fleet'
import type { LngLat, RoadNetwork, ServiceArea } from '../../types/geo'
import type { BusStop } from '../../types/transit'
import { depotIcon, sampleDepotIcon } from './depotIcon'
import { MapLegend } from './MapLegend'
import { BASEMAP, MAP_COLORS } from './mapStyle'
import { FitToServiceArea, PlacementHandler } from './MapViewport'

interface OperationsMapProps {
  area: ServiceArea
  network: RoadNetwork | null
  depots: Depot[]
  busStops: BusStop[]
  placingDepot: boolean
  onPlaceDepot: (position: LngLat) => void
}

type SegmentProps = { id: string; name: string | null; roadClass: string; required: boolean }

function toFeatureCollection(network: RoadNetwork): FeatureCollection<LineString, SegmentProps> {
  const features: FeatureCollection<LineString, SegmentProps>['features'] = []
  for (const s of network.segments.values()) {
    features.push({
      type: 'Feature',
      properties: { id: s.id, name: s.name, roadClass: s.roadClass, required: s.required },
      geometry: { type: 'LineString', coordinates: s.geometry },
    })
  }
  return { type: 'FeatureCollection', features }
}

/** Road network drawn on canvas. Memoized so map pans do not rebuild GeoJSON. */
const RoadLayer = memo(function RoadLayer({ network }: { network: RoadNetwork }) {
  const data = useMemo(() => toFeatureCollection(network), [network])
  return (
    <GeoJSON
      key={network.loadedAt}
      data={data}
      style={(f) => ({
        color: MAP_COLORS.unscored,
        weight: f?.properties.required ? 3 : 1.5,
        opacity: f?.properties.required ? 0.85 : 0.45,
      })}
      onEachFeature={(f, layer) => {
        const p = f.properties as SegmentProps
        layer.bindTooltip(`${p.name ?? 'Unnamed road'} · ${p.roadClass}${p.required ? '' : ' · not required'}`, { sticky: true })
      }}
    />
  )
})

function OperationsMapInner({ area, network, depots, busStops, placingDepot, onPlaceDepot }: OperationsMapProps) {
  const boundary = useMemo(() => area.boundary.map(([lng, lat]) => [lat, lng] as [number, number]), [area])

  return (
    <div className="relative h-full w-full">
      <MapContainer center={area.center} zoom={area.defaultZoom} preferCanvas className="h-full w-full" zoomControl>
        <TileLayer url={BASEMAP.url} attribution={BASEMAP.attribution} />
        <FitToServiceArea area={area} />
        <PlacementHandler active={placingDepot} onPlace={onPlaceDepot} />

        <LayersControl position="topright">
          <LayersControl.Overlay checked name="Service area">
            <Polygon
              positions={boundary}
              pathOptions={{ color: MAP_COLORS.serviceArea, weight: 2, dashArray: '6 4', fillOpacity: 0.03 }}
              interactive={false}
            />
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Road network">
            <LayerGroup>{network ? <RoadLayer network={network} /> : null}</LayerGroup>
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Depots">
            <LayerGroup>
              {depots.map((d) => (
                <Marker key={d.id} position={[d.position[1], d.position[0]]} icon={d.isSample ? sampleDepotIcon : depotIcon}>
                  <Popup>
                    <strong>{d.name}</strong>
                    <br />
                    {d.isSample ? 'Sample location. Place a real depot from the configuration panel.' : 'Coordinator-placed depot'}
                  </Popup>
                </Marker>
              ))}
            </LayerGroup>
          </LayersControl.Overlay>

          <LayersControl.Overlay checked name="Bus stops (MiWay)">
            <LayerGroup>
              {busStops.map((s) => (
                <CircleMarker
                  key={s.id}
                  center={[s.position[1], s.position[0]]}
                  radius={3}
                  pathOptions={{ color: MAP_COLORS.busStop, weight: 1, fillOpacity: 0.8 }}
                >
                  <Tooltip>{s.name}</Tooltip>
                </CircleMarker>
              ))}
            </LayerGroup>
          </LayersControl.Overlay>
        </LayersControl>
      </MapContainer>

      <MapLegend />

      {placingDepot ? (
        <div className="absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-md bg-navy px-3 py-1.5 text-sm text-white shadow">
          Click the map to place a depot
        </div>
      ) : null}
    </div>
  )
}

export const OperationsMap = memo(OperationsMapInner)
