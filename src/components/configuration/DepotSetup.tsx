import { MapPin, Trash2 } from 'lucide-react'
import type { Dispatch } from 'react'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { Depot } from '../../types/fleet'
import { BUTTON, ICON } from '../common/buttons'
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
                className={`${BUTTON.icon} hover:text-blocked`}
                aria-label={`Remove ${d.name}`}
              >
                <Trash2 className={ICON} aria-hidden="true" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onTogglePlacing}
        aria-pressed={placing}
        className={`mt-3 ${placing ? BUTTON.selected : BUTTON.secondary}`}
        title={depots.some((d) => d.isSample) ? 'Your first placed depot replaces the sample' : undefined}
      >
        <MapPin className={ICON} aria-hidden="true" />
        {placing ? 'Cancel' : 'Place depot'}
      </button>
    </Section>
  )
}
