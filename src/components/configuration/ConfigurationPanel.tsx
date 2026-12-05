import { memo } from 'react'
import { SERVICE_AREAS } from '../../data/serviceAreas'
import type { Dispatch } from 'react'
import { CollapsedRail, PanelToggle } from '../common/PanelToggle'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { OperationConfig } from '../../types/operation'
import { DepotSetup } from './DepotSetup'
import { FleetSetup } from './FleetSetup'
import { PriorityWeights } from './PriorityWeights'
import { SimulatedWeatherControls } from './SimulatedWeatherControls'
import type { RoadOption } from './RoadCombobox'
import { SpecialInstructions } from './SpecialInstructions'

interface ConfigurationPanelProps {
  config: OperationConfig
  dispatch: Dispatch<ConfigAction>
  placingDepot: boolean
  onTogglePlacingDepot: () => void
  forecastFailed: boolean
  roads: RoadOption[]
  roadSource: 'city' | 'osm' | 'none'
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Viewers see the setup but can't change it. */
  readOnly?: boolean
  /** Full-screen tab on narrow screens. */
  fill?: boolean
  /** Shown at the top in full-screen mode, where the top bar has no room for the area picker. */
  onServiceAreaChange?: (id: string) => void
}

function ConfigurationPanelInner({
  config,
  dispatch,
  placingDepot,
  onTogglePlacingDepot,
  forecastFailed,
  roads,
  roadSource,
  collapsed,
  onToggleCollapsed,
  readOnly = false,
  fill = false,
  onServiceAreaChange,
}: ConfigurationPanelProps) {
  if (collapsed && !fill) return <CollapsedRail side="left" label="Operation setup" onToggle={onToggleCollapsed} />
  const available = config.plows.filter((p) => p.available).length
  return (
    <aside
      aria-label="Operation setup"
      className={fill ? 'flex min-h-0 w-full flex-1 flex-col bg-white' : 'flex w-[272px] shrink-0 flex-col border-r border-ice bg-white xl:w-[300px]'}
    >
      <div className="flex items-center justify-between border-b border-ice py-2.5 pl-4 pr-2">
        <h1 className="text-[15px] font-semibold">Operation setup</h1>
        {fill ? null : <PanelToggle side="left" collapsed={false} label="Operation setup" onToggle={onToggleCollapsed} />}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {readOnly ? (
          <p className="border-b border-ice bg-frost px-4 py-2.5 text-[13px] text-slate">View only. Your role can see the setup but not change it.</p>
        ) : null}
        {fill && onServiceAreaChange ? (
          <div className="border-b border-ice px-4 py-4 sm:hidden">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              Service area
              <select
                value={config.serviceAreaId}
                onChange={(e) => onServiceAreaChange(e.target.value)}
                className="h-9 rounded-md border border-ice bg-white px-2 text-sm font-normal"
              >
                {SERVICE_AREAS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}, {a.municipality}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
        <fieldset disabled={readOnly} className="contents">
          <FleetSetup plowCount={config.plows.length} availableCount={available} dispatch={dispatch} />
          <DepotSetup depots={config.depots} placing={placingDepot} onTogglePlacing={onTogglePlacingDepot} dispatch={dispatch} />
          <PriorityWeights weights={config.weights} weatherInfluence={config.weatherInfluence} dispatch={dispatch} />
          <SimulatedWeatherControls value={config.simulatedWeather} forecastFailed={forecastFailed} dispatch={dispatch} />
          <SpecialInstructions instructions={config.instructions} roads={roads} roadSource={roadSource} dispatch={dispatch} />
        </fieldset>
      </div>
    </aside>
  )
}

export const ConfigurationPanel = memo(ConfigurationPanelInner)
