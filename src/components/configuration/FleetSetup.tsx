import { Minus, Plus } from 'lucide-react'
import type { Dispatch } from 'react'
import { MAX_PLOWS, MIN_PLOWS } from '../../data/defaults'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import { Section } from '../common/Section'

export function FleetSetup({ plowCount, availableCount, dispatch }: { plowCount: number; availableCount: number; dispatch: Dispatch<ConfigAction> }) {
  const step = 'flex h-8 w-8 items-center justify-center rounded-md border border-ice text-navy hover:bg-frost disabled:opacity-40'
  return (
    <Section title="Fleet size" aside={`${availableCount} of ${plowCount} available`}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className={step}
          onClick={() => dispatch({ type: 'set_plow_count', count: plowCount - 1 })}
          disabled={plowCount <= MIN_PLOWS}
          aria-label="Remove a snowplow"
        >
          <Minus className="h-4 w-4" />
        </button>
        <output className="w-8 text-center text-lg font-semibold tabular-nums">{plowCount}</output>
        <button
          type="button"
          className={step}
          onClick={() => dispatch({ type: 'set_plow_count', count: plowCount + 1 })}
          disabled={plowCount >= MAX_PLOWS}
          aria-label="Add a snowplow"
        >
          <Plus className="h-4 w-4" />
        </button>
        <span className="text-sm text-slate">snowplows</span>
      </div>
      <p className="mt-2 text-xs text-slate">Set each plow's availability in the fleet panel on the right.</p>
    </Section>
  )
}
