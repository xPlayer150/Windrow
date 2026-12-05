/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Overpass API endpoint. Defaults to the public overpass-api.de instance. */
  readonly VITE_OVERPASS_URL?: string
  /** ArcGIS FeatureServer layer URL for MiWay Asset Bus Stops. */
  readonly VITE_MIWAY_BUS_STOPS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
