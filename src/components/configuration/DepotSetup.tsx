import { MapPin, Trash2 } from 'lucide-react'
import type { Dispatch } from 'react'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { Depot } from '../../types/fleet'
import { Section } from '../common/Section'
import { SourceTag } from '../common/SourceTag'

interface DepotSetupProps {
  depots: Depot[]
  placing: boolean
  onTogglePlacing: () => void
  dispatch: Dispatch<ConfigAction>
}

export function DepotSetup({ depots, placing, onTogglePlacing, dispatch }: DepotSetupProps) {
  return (
    <Section title="Depots" aside={depots.length}>
      <ul className="space-y-1.5">
        {depots.map((d) => (
          <li key={d.id} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate">{d.name}</span>
              <span className="block whitespace-nowrap text-xs tabular-nums text-steel">
                {d.position[1].toFixed(4)}, {d.position[0].toFixed(4)}
              </span>
            </span>
            {d.isSample ? <SourceTag kind="sample" /> : null}
            {depots.length > 1 ? (
              <button
                type="button"
                onClick={() => dispatch({ type: 'remove_depot', depotId: d.id })}
                className="rounded p-1 text-steel hover:bg-frost hover:text-blocked"
                aria-label={`Remove ${d.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onTogglePlacing}
        aria-pressed={placing}
        className={`mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium ${
          placing ? 'border-signal bg-signal text-white' : 'border-ice text-navy hover:bg-frost'
        }`}
      >
        <MapPin className="h-4 w-4" aria-hidden="true" />
        {placing ? 'Cancel placing' : 'Place depot on map'}
      </button>
      {depots.some((d) => d.isSample) ? <p className="mt-2 text-xs text-slate">Your first placed depot replaces the sample.</p> : null}
    </Section>
  )
}
