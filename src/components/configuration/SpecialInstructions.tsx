import { X } from 'lucide-react'
import { useState, type Dispatch, type FormEvent } from 'react'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { InstructionKind, SpecialInstruction } from '../../types/operation'
import { BUTTON, ICON } from '../common/buttons'
import { InfoTip } from '../common/InfoTip'
import { Section } from '../common/Section'
import { RoadCombobox, type RoadOption } from './RoadCombobox'

const INSTRUCTION_LABELS: Record<InstructionKind, string> = {
  close_road: 'Close a road',
  prioritize_segment: 'Prioritize a road',
  focus_area: 'Give an area extra attention',
  prioritize_facility: 'Prioritize access to a facility',
  plow_unavailable: 'Mark a snowplow unavailable',
}

/** Button text names the action it takes. */
const ACTION_LABELS: Record<InstructionKind, string> = {
  close_road: 'Close road',
  prioritize_segment: 'Prioritize road',
  focus_area: 'Add focus area',
  prioritize_facility: 'Prioritize facility',
  plow_unavailable: 'Mark unavailable',
}

const TARGET_HINT: Record<InstructionKind, string> = {
  close_road: 'Road name',
  prioritize_segment: 'Road name',
  focus_area: 'Area or intersection',
  prioritize_facility: 'Facility name',
  plow_unavailable: 'Plow, e.g. Plow 02',
}

const ROAD_KINDS = new Set<InstructionKind>(['close_road', 'prioritize_segment'])

interface SpecialInstructionsProps {
  instructions: SpecialInstruction[]
  /** Named roads from the loaded network. Empty until roads are loaded. */
  roads: RoadOption[]
  roadSource: 'city' | 'osm' | 'none'
  dispatch: Dispatch<ConfigAction>
}

export function SpecialInstructions({ instructions, roads, roadSource, dispatch }: SpecialInstructionsProps) {
  const [kind, setKind] = useState<InstructionKind>('close_road')
  const [target, setTarget] = useState('')
  const pickRoad = ROAD_KINDS.has(kind)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!target.trim()) return
    dispatch({ type: 'add_instruction', instruction: { kind, target: target.trim(), note: '' } })
    setTarget('')
  }

  return (
    <Section
      title="Special instructions"
      aside={
        <span className="flex items-center gap-1">
          {instructions.length || null}
          <InfoTip label="About special instructions">
            During a run, a change here replans from the current minute and keeps finished work.{' '}
            {roadSource === 'city'
              ? `Road names: ${roads.length.toLocaleString()} streets from City of Mississauga open data.`
              : roadSource === 'osm'
                ? 'City street list unavailable; road names come from OpenStreetMap.'
                : 'The City street list is still loading.'}
          </InfoTip>
        </span>
      }
    >
      <form onSubmit={submit} className="space-y-2">
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as InstructionKind)
            setTarget('')
          }} className="h-8 w-full rounded-md border border-ice bg-white px-2 text-sm">
          {Object.entries(INSTRUCTION_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          {pickRoad ? (
            <RoadCombobox key={`${kind}-${instructions.length}`} options={roads} value={target} onChange={setTarget} placeholder={roads.length ? 'Search roads' : 'No roads yet'} />
          ) : (
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={TARGET_HINT[kind]}
              className="h-8 min-w-0 flex-1 rounded-md border border-ice px-2 text-sm placeholder:text-steel"
            />
          )}
        </div>
        <button type="submit" disabled={!target.trim()} className={`${BUTTON.secondary} w-full`}>
          {ACTION_LABELS[kind]}
        </button>
      </form>
      {instructions.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {instructions.map((i) => (
            <li key={i.id} className="flex items-start gap-2 rounded-md bg-frost px-2 py-1.5 text-sm">
              <span className="flex-1">
                <span className="text-slate">{INSTRUCTION_LABELS[i.kind]}:</span> {i.target}
              </span>
              <button
                type="button"
                onClick={() => dispatch({ type: 'remove_instruction', id: i.id })}
                className={BUTTON.icon}
                aria-label={`Remove: ${INSTRUCTION_LABELS[i.kind]} ${i.target}`}
              >
                <X className={ICON} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  )
}
