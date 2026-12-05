import { memo, useCallback, useMemo, useState } from 'react'
import { CircleMarker, GeoJSON, MapContainer, Marker, Polygon, Popup, TileLayer, Tooltip } from 'react-leaflet'
import type { FeatureCollection, LineString } from 'geojson'
import type { Depot } from '../../types/fleet'
import type { LngLat, RoadNetwork, ServiceArea } from '../../types/geo'
import type { BusStop } from '../../types/transit'
import type { StreetLines } from '../../services/geographic/cityStreets'
import { depotIcon, sampleDepotIcon } from './depotIcon'
import { MapLegend } from './MapLegend'
import { LayerPanel, type OverlayId } from './LayerPanel'
import { BASEMAPS, DEFAULT_BASEMAP, MAP_COLORS, type BasemapId } from './mapStyle'
import { FitToServiceArea, PlacementHandler } from './MapViewport'

interface OperationsMapProps {
  area: ServiceArea
  network: RoadNetwork | null
  depots: Depot[]
  busStops: BusStop[]
  /** Roads closed by special instructions, drawn on top of everything else. */
  closedRoads: StreetLines | null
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

/** Closed roads: a light casing under a dashed dark-red line, so closures read on any basemap. */
const ClosedRoadLayer = memo(function ClosedRoadLayer({ lines }: { lines: StreetLines }) {
  const key = useMemo(() => `${lines.features.length}-${lines.features.map((f) => f.properties.name).join('|')}`, [lines])
  return (
    <>
      <GeoJSON key={`casing-${key}`} data={lines} interactive={false} style={{ color: '#ffffff', weight: 9, opacity: 0.85, lineCap: 'round' }} />
      <GeoJSON
        key={`line-${key}`}
        data={lines}
        style={{ color: MAP_COLORS.blocked, weight: 6, opacity: 1, dashArray: '10 6', lineCap: 'butt' }}
        onEachFeature={(f, layer) => layer.bindTooltip(`Closed: ${f.properties.name}`, { sticky: true })}
      />
    </>
  )
})

const ALL_VISIBLE: Record<OverlayId, boolean> = { serviceArea: true, roads: true, closedRoads: true, depots: true, busStops: true }

function OperationsMapInner({ area, network, depots, busStops, closedRoads, placingDepot, onPlaceDepot }: OperationsMapProps) {
  const boundary = useMemo(() => area.boundary.map(([lng, lat]) => [lat, lng] as [number, number]), [area])
  const [basemapId, setBasemapId] = useState<BasemapId>(DEFAULT_BASEMAP)
  const [visible, setVisible] = useState(ALL_VISIBLE)
  const toggle = useCallback((id: OverlayId) => setVisible((v) => ({ ...v, [id]: !v[id] })), [])
  const basemap = BASEMAPS.find((b) => b.id === basemapId) ?? BASEMAPS[0]

  const empty: Partial<Record<OverlayId, string>> = {}
  if (!network) empty.roads = 'Not loaded'
  if (busStops.length === 0) empty.busStops = 'No data'
  if (!closedRoads || closedRoads.features.length === 0) empty.closedRoads = 'None'

  return (
    <div className="relative h-full w-full">
      <MapContainer center={area.center} zoom={area.defaultZoom} preferCanvas className="h-full w-full" zoomControl>
        <TileLayer key={basemap.id} url={basemap.url} attribution={basemap.attribution} maxNativeZoom={basemap.maxNativeZoom} maxZoom={19} />
        <FitToServiceArea area={area} />
        <PlacementHandler active={placingDepot} onPlace={onPlaceDepot} />

        {visible.serviceArea ? (
          <Polygon
            positions={boundary}
            pathOptions={{ color: MAP_COLORS.serviceArea, weight: 2, dashArray: '6 4', fillOpacity: 0.03 }}
            interactive={false}
          />
        ) : null}

        {visible.roads && network ? <RoadLayer network={network} /> : null}

        {visible.closedRoads && closedRoads ? <ClosedRoadLayer lines={closedRoads} /> : null}

        {visible.depots
          ? depots.map((d) => (
              <Marker key={d.id} position={[d.position[1], d.position[0]]} icon={d.isSample ? sampleDepotIcon : depotIcon}>
                <Popup>
                  <strong>{d.name}</strong>
                  <br />
                  {d.isSample ? 'Sample location. Place a real depot from the configuration panel.' : 'Coordinator-placed depot'}
                </Popup>
              </Marker>
            ))
          : null}

        {visible.busStops
          ? busStops.map((s) => (
              <CircleMarker
                key={s.id}
                center={[s.position[1], s.position[0]]}
                radius={3}
                pathOptions={{ color: MAP_COLORS.busStop, weight: 1, fillOpacity: 0.8 }}
              >
                <Tooltip>{s.name}</Tooltip>
              </CircleMarker>
            ))
          : null}
      </MapContainer>

      <LayerPanel basemap={basemapId} onBasemapChange={setBasemapId} visible={visible} onToggle={toggle} empty={empty} />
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
