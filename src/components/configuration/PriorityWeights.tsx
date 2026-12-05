import type { Dispatch } from 'react'
import { CRITERION_LABELS, DEFAULT_WEIGHTS, toDisplayPercents } from '../../algorithms/priority/weights'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import { PRIORITY_CRITERIA, type PriorityWeights as Weights } from '../../types/priority'
import { BUTTON } from '../common/buttons'
import { InfoTip } from '../common/InfoTip'
import { Section } from '../common/Section'

interface PriorityWeightsProps {
  weights: Weights
  weatherInfluence: number
  dispatch: Dispatch<ConfigAction>
}

/**
 * Weighted Sum Model weights. Moving one slider rescales the others so the
 * total stays at 100%.
 */
export function PriorityWeights({ weights, weatherInfluence, dispatch }: PriorityWeightsProps) {
  const percents = toDisplayPercents(weights)
  const isDefault = PRIORITY_CRITERIA.every((k) => Math.abs(weights[k] - DEFAULT_WEIGHTS[k]) < 1e-9)

  return (
    <Section title="Priority weights" aside={isDefault ? 'Default' : 'Custom'} collapsible defaultOpen={false}>
      <div className="space-y-3">
        {PRIORITY_CRITERIA.map((key) => (
          <label key={key} className="block">
            <span className="flex justify-between text-sm">
              <span>{CRITERION_LABELS[key]}</span>
              <span className="tabular-nums font-medium">{percents[key]}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(weights[key] * 100)}
              onChange={(e) => dispatch({ type: 'set_weight', criterion: key, value: Number(e.target.value) / 100 })}
              className="mt-1 w-full accent-signal"
            />
          </label>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-ice pt-2 text-xs text-slate">
        <span className="flex items-center gap-1">
          Total <span className="tabular-nums font-medium text-navy">100%</span>
          <InfoTip label="About the weights" align="left">
            Moving one slider rescales the others so the total stays 100%. Starting weights are illustrative, not official municipal standards.
          </InfoTip>
        </span>
        <button type="button" className={BUTTON.link} onClick={() => dispatch({ type: 'reset_weights', weights: DEFAULT_WEIGHTS })} disabled={isDefault}>
          Reset weights
        </button>
      </div>

      <label className="mt-4 block">
        <span className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-1">
            Weather influence
            <InfoTip label="About weather influence" align="left">
              Operational priority = P × (1 + λ × urgency). At {weatherInfluence.toFixed(2)}, storm urgency can raise a road's priority by up to{' '}
              {Math.round(weatherInfluence * 100)}%.
            </InfoTip>
          </span>
          <span className="tabular-nums font-medium">{weatherInfluence.toFixed(2)}</span>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={weatherInfluence}
          onChange={(e) => dispatch({ type: 'set_weather_influence', value: Number(e.target.value) })}
          className="mt-1 w-full accent-signal"
        />
      </label>
    </Section>
  )
}
