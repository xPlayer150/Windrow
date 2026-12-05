import type { Incident, OperationConfig } from '../../types/operation'
import { formatDuration, formatSimClock } from '../../utils/format'
import { snowSpeedFactor } from './conditions'
import type { ReplanDiff } from './replan'

/**
 * The parts of the operation config that change the plan mid-run. Comparing two
 * signatures tells Windrow which incidents happened.
 */
export interface IncidentSignature {
  closedRoads: string[]
  outOfService: string[]
  prioritizedRoads: string[]
  /** Prioritized areas: instruction id to label. */
  areas: Record<string, string>
  /** Simulated snowfall, cm/h; 0 when simulated weather is off. */
  snowRate: number
}

const uniqSorted = (xs: string[]) => [...new Set(xs)].sort()

export function incidentSignature(config: OperationConfig): IncidentSignature {
  const areas: Record<string, string> = {}
  for (const i of config.instructions) if (i.kind === 'focus_area' && i.area) areas[i.id] = i.target
  return {
    closedRoads: uniqSorted(config.instructions.filter((i) => i.kind === 'close_road').map((i) => i.target)),
    outOfService: uniqSorted(config.plows.filter((p) => !p.available).map((p) => p.id)),
    prioritizedRoads: uniqSorted(config.instructions.filter((i) => i.kind === 'prioritize_segment').map((i) => i.target)),
    areas,
    snowRate: config.simulatedWeather.enabled ? config.simulatedWeather.snowfallCmPerHour : 0,
  }
}

export const signatureKey = (s: IncidentSignature) => JSON.stringify(s)

const added = (a: string[], b: string[]) => b.filter((x) => !a.includes(x))

/** Incidents between two signatures, in a fixed order: closures, plows, snowfall, priorities. */
export function detectIncidents(prev: IncidentSignature, next: IncidentSignature, atMin: number, plowLabel: (id: string) => string): Incident[] {
  const out: Incident[] = []
  const push = (i: Omit<Incident, 'id' | 'createdAtMin'>) => out.push({ ...i, id: `inc-${atMin.toFixed(2)}-${out.length}`, createdAtMin: atMin })
  for (const name of added(prev.closedRoads, next.closedRoads)) push({ kind: 'road_closure', target: name, description: `Closed ${name}.` })
  for (const name of added(next.closedRoads, prev.closedRoads)) push({ kind: 'road_reopened', target: name, description: `Reopened ${name}.` })
  for (const id of added(prev.outOfService, next.outOfService)) push({ kind: 'plow_unavailable', plowId: id, description: `${plowLabel(id)} out of service.` })
  for (const id of added(next.outOfService, prev.outOfService)) push({ kind: 'plow_returned', plowId: id, description: `${plowLabel(id)} back in service.` })
  if (next.snowRate !== prev.snowRate) {
    push({
      kind: next.snowRate > prev.snowRate ? 'snowfall_increase' : 'snowfall_decrease',
      description: `Snowfall ${next.snowRate > prev.snowRate ? 'rose' : 'eased'} from ${prev.snowRate} to ${next.snowRate} cm/h.`,
      fromValue: prev.snowRate,
      toValue: next.snowRate,
    })
  }
  for (const name of added(prev.prioritizedRoads, next.prioritizedRoads)) push({ kind: 'priority_change', target: name, description: `Prioritized ${name}.` })
  for (const name of added(next.prioritizedRoads, prev.prioritizedRoads)) push({ kind: 'priority_change', target: name, description: `Removed priority on ${name}.` })
  for (const id of added(Object.keys(prev.areas), Object.keys(next.areas))) push({ kind: 'priority_change', areaId: id, target: next.areas[id], description: `Prioritized ${next.areas[id]}.` })
  for (const id of added(Object.keys(next.areas), Object.keys(prev.areas))) push({ kind: 'priority_change', target: prev.areas[id], description: `Removed priority on ${prev.areas[id]}.` })
  return out
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function list(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

export interface ExplainContext {
  plowLabel: (id: string) => string
  /** Segment ids an incident targets (a prioritized road or area). */
  segmentsFor: (incident: Incident) => string[]
}

/** Plain-language reasons for a replan, one sentence per line. */
export function explainReplan(incidents: Incident[], diff: ReplanDiff, ctx: ExplainContext): string[] {
  const lines: string[] = []
  const at = formatSimClock(diff.atMin)
  for (const inc of incidents) {
    switch (inc.kind) {
      case 'road_closure':
        lines.push(`${inc.target} closed at ${at}.`)
        break
      case 'road_reopened':
        lines.push(`${inc.target} reopened at ${at}. Its uncleared segments are back in the plan.`)
        break
      case 'plow_unavailable': {
        const h = diff.stopped.find((s) => s.plowId === inc.plowId)
        if (!h) {
          lines.push(`${ctx.plowLabel(inc.plowId!)} is out of service.`)
          break
        }
        const handed = [...h.handedTo].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${ctx.plowLabel(id)} (${n})`)
        const total = [...h.handedTo.values()].reduce((a, b) => a + b, 0) + h.dropped
        let line = `${ctx.plowLabel(h.plowId)} went out of service at ${at} after clearing ${plural(h.clearedCount, 'segment')}.`
        if (total === 0) line += ' It had no work left.'
        else if (handed.length) line += ` Its ${plural(total, 'remaining segment')} went to ${list(handed)}.`
        if (h.dropped) line += ` ${plural(h.dropped, 'segment')} could not be given to another plow.`
        lines.push(line)
        break
      }
      case 'plow_returned':
        lines.push(`${ctx.plowLabel(inc.plowId!)} is back in service at ${at} and takes a share of the remaining roads.`)
        break
      case 'snowfall_increase':
      case 'snowfall_decrease': {
        const from = snowSpeedFactor(inc.fromValue ?? 0).clearing
        const to = snowSpeedFactor(inc.toValue ?? 0).clearing
        const speed = from === to ? 'Plowing speed is unchanged' : `Plowing speed is now ${Math.round(to * 100)}% of normal (was ${Math.round(from * 100)}%)`
        lines.push(`${inc.description} ${speed}, and weather urgency was recalculated, so remaining roads were re-ranked.`)
        break
      }
      case 'priority_change': {
        const ids = ctx.segmentsFor(inc)
        const { before, after } = diff.firstStart(ids)
        let line = `${inc.description}`
        if (ids.length === 0) line += ' No road segments match.'
        else if (after !== null && before !== null && after < before) line += ` Work there now starts at ${formatSimClock(after)} instead of ${formatSimClock(before)}.`
        else if (after !== null) line += ` Work there starts at ${formatSimClock(after)}.`
        else line += ' Its segments are already cleared or in progress.'
        lines.push(line)
        break
      }
    }
  }
  if (diff.droppedClosed.length) lines.push(`${plural(diff.droppedClosed.length, 'planned segment')} on closed roads came off the routes. No plow will drive on them.`)
  const kept = diff.inProgress ? `Kept ${plural(diff.keptCleared, 'cleared segment')}, and ${plural(diff.inProgress, 'segment')} in progress will be finished.` : `Kept ${plural(diff.keptCleared, 'cleared segment')}.`
  lines.push(`${kept} Replanned ${plural(diff.remaining, 'remaining segment')} across ${plural(diff.plowsInService, 'plow')}; ${plural(diff.reassigned, 'segment')} changed plow.`)
  const delta = diff.completionAfter - diff.completionBefore
  if (Math.abs(delta) >= 1) {
    lines.push(`Estimated finish moves from ${formatSimClock(diff.completionBefore)} to ${formatSimClock(diff.completionAfter)} (${formatDuration(Math.abs(delta))} ${delta > 0 ? 'later' : 'sooner'}).`)
  } else lines.push(`Estimated finish stays at ${formatSimClock(diff.completionAfter)}.`)
  const newlyCut = diff.unreachable - diff.unreachableBefore
  if (newlyCut > 0) lines.push(`${plural(newlyCut, 'more segment')} can no longer be reached with the current closures and are left unassigned.`)
  else if (newlyCut < 0) lines.push(`${plural(-newlyCut, 'segment')} that couldn't be reached before can now be cleared.`)
  return lines
}
