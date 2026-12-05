import type { FacilityKind } from '../../types/geo'
import type { PriorityTier } from '../../types/priority'

/** Road groups the map can highlight: the four priority tiers, plus roads the City does not plow. */
export type RoadGroup = PriorityTier | 'unscored'

export const ROAD_GROUPS: { id: RoadGroup; label: string }[] = [
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
  { id: 'unscored', label: 'Not plowed by City' },
]

export const FACILITY_KINDS: { id: FacilityKind; label: string }[] = [
  { id: 'hospital', label: 'Hospitals' },
  { id: 'fire_station', label: 'Fire stations' },
  { id: 'ambulance_station', label: 'Ambulance stations' },
  { id: 'police', label: 'Police' },
  { id: 'school', label: 'Schools' },
  { id: 'pharmacy', label: 'Pharmacies' },
  { id: 'clinic', label: 'Clinics' },
  { id: 'essential', label: 'Community services' },
]

export const ALL_ROAD_GROUPS: Record<RoadGroup, boolean> = { critical: true, high: true, medium: true, low: true, unscored: true }

/** Emergency services on by default; the denser categories start hidden to keep the map readable. */
export const DEFAULT_FACILITY_KINDS: Record<FacilityKind, boolean> = {
  hospital: true,
  fire_station: true,
  ambulance_station: true,
  police: true,
  school: false,
  pharmacy: false,
  clinic: false,
  essential: false,
}
