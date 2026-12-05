import { Fragment, memo, useMemo } from 'react'
import { CircleMarker, Polyline, Tooltip } from 'react-leaflet'
import { routeLines } from '../../algorithms/routing/routeGeometry'
import type { RoadNetwork } from '../../types/geo'
import type { ClearingPlan } from '../../types/plan'

const toLatLng = (line: [number, number][]) => line.map(([lng, lat]) => [lat, lng] as [number, number])

interface RouteLayerProps {
  network: RoadNetwork
  plan: ClearingPlan
  colors: Map<string, string>
  labels: Map<string, string>
  /** When set, other routes fade so this one reads clearly. */
  selectedPlowId: string | null
  onSelectPlow: (id: string) => void
}

/** Planned plow routes: solid where the plow clears, dashed where it only travels. */
export const RouteLayer = memo(function RouteLayer({ network, plan, colors, labels, selectedPlowId, onSelectPlow }: RouteLayerProps) {
  const lines = useMemo(
    () => plan.routes.map((r) => ({ route: r, ...routeLines(network, r.steps) })),
    [network, plan],
  )
  // Draw the selected route last so it sits on top.
  const ordered = selectedPlowId ? [...lines.filter((l) => l.route.plowId !== selectedPlowId), ...lines.filter((l) => l.route.plowId === selectedPlowId)] : lines

  return (
    <>
      {ordered.map(({ route, service, deadhead }) => {
        const color = colors.get(route.plowId) ?? '#1f6feb'
        const dim = selectedPlowId !== null && selectedPlowId !== route.plowId
        const label = labels.get(route.plowId) ?? route.plowId
        const tip = `${label}: ${route.servicedSegmentIds.length} segments`
        const handlers = { click: () => onSelectPlow(route.plowId) }
        return (
          <Fragment key={route.plowId}>
            {deadhead.map((line, i) => (
              <Polyline
                key={`d${i}`}
                positions={toLatLng(line)}
                eventHandlers={handlers}
                pathOptions={{ color, weight: 2, opacity: dim ? 0.12 : 0.75, dashArray: '4 6' }}
              >
                <Tooltip sticky>{`${tip} · travel only`}</Tooltip>
              </Polyline>
            ))}
            {dim
              ? null
              : service.map((line, i) => (
                  <Polyline key={`c${i}`} positions={toLatLng(line)} interactive={false} pathOptions={{ color: '#ffffff', weight: 8, opacity: 0.9 }} />
                ))}
            {service.map((line, i) => (
              <Polyline key={`s${i}`} positions={toLatLng(line)} eventHandlers={handlers} pathOptions={{ color, weight: dim ? 2.5 : 5, opacity: dim ? 0.18 : 0.95 }}>
                <Tooltip sticky>{`${tip} · clearing`}</Tooltip>
              </Polyline>
            ))}
            {service[0] && !dim ? (
              <CircleMarker center={toLatLng([service[0][0]])[0]} radius={5} pathOptions={{ color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 }}>
                <Tooltip>{`${label} starts clearing here`}</Tooltip>
              </CircleMarker>
            ) : null}
          </Fragment>
        )
      })}
    </>
  )
})
