/** [longitude, latitude] in WGS84 (EPSG:4326), matching GeoJSON order. */
export type LngLat = [lng: number, lat: number]

/** Bounding box as [west, south, east, north] in WGS84. */
export type BBox = [west: number, south: number, east: number, north: number]

export type ServiceAreaCategory = 'downtown' | 'neighbourhood' | 'growth_node' | 'employment' | 'special_purpose'

export interface ServiceArea {
  id: string
  name: string
  municipality: string
  /** Official Plan character-area type, used to group the area picker. */
  category: ServiceAreaCategory

  /** Map centre as [lat, lng] for Leaflet. */
  center: [lat: number, lng: number]
  defaultZoom: number
  bbox: BBox
  /** Largest boundary ring, closed, in [lng, lat] order. */
  boundary: LngLat[]
  /** Every outer ring of the area (most areas have one), in [lng, lat] order. */
  rings: LngLat[][]
}

/** OSM `highway=*` values Windrow treats as plowable roads. */
export type RoadClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'residential'
  | 'unclassified'
  | 'service'

/** Graph node: a road intersection or a segment end point. */
export interface RoadNode {
  id: string
  /** Source OSM node id, when the graph comes from OpenStreetMap. */
  osmId?: number
  position: LngLat
  /** Ids of segments that touch this node. */
  segmentIds: string[]
}

/** Graph edge: a road segment between two nodes. */
export interface RoadSegment {
  /** Stable id: `city-<SEG_ID>`, `w<osmWayId>-<n>` or the GeoJSON feature id. */
  id: string
  osmWayId?: number
  /** Road type as the source published it, e.g. City "MJRCOL" or OSM "secondary". */
  sourceClass?: string
  name: string | null
  fromNodeId: string
  toNodeId: string
  geometry: LngLat[]
  lengthMeters: number
  roadClass: RoadClass
  oneway: boolean
  lanes: number | null
  /** True when the segment must be serviced (cleared) in this operation. */
  required: boolean
}

export type RoadDataSource = 'geojson' | 'city' | 'openstreetmap' | 'sample'

export interface RoadNetwork {
  source: RoadDataSource
  serviceAreaId: string
  nodes: Map<string, RoadNode>
  segments: Map<string, RoadSegment>
  loadedAt: string
  /** Input features dropped because their geometry was missing or invalid. */
  skippedFeatures: number
}

/** 'essential' covers community services: social facilities and community centres. */
export type FacilityKind = 'hospital' | 'fire_station' | 'police' | 'ambulance_station' | 'school' | 'pharmacy' | 'clinic' | 'essential'

export interface Facility {
  id: string
  kind: FacilityKind
  name: string
  position: LngLat
}
