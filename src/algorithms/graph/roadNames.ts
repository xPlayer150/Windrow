import type { RoadClass, RoadNetwork } from '../../types/geo'

const CLASS_RANK: Record<RoadClass, number> = {
  motorway: 0,
  trunk: 1,
  primary: 2,
  secondary: 3,
  tertiary: 4,
  unclassified: 5,
  residential: 6,
  service: 7,
}

export interface NamedRoad {
  name: string
  /** Most important class among the road's segments. */
  roadClass: RoadClass
  segmentIds: string[]
}

/** Groups segments by road name, sorted alphabetically. Unnamed segments are skipped. */
export function listNamedRoads(network: RoadNetwork): NamedRoad[] {
  const byName = new Map<string, NamedRoad>()
  for (const s of network.segments.values()) {
    if (!s.name) continue
    const road = byName.get(s.name)
    if (!road) {
      byName.set(s.name, { name: s.name, roadClass: s.roadClass, segmentIds: [s.id] })
    } else {
      road.segmentIds.push(s.id)
      if (CLASS_RANK[s.roadClass] < CLASS_RANK[road.roadClass]) road.roadClass = s.roadClass
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}
