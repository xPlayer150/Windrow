import { X } from 'lucide-react'
import { useState, type Dispatch, type FormEvent } from 'react'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { InstructionKind, SpecialInstruction } from '../../types/operation'
import { Section } from '../common/Section'
import { RoadCombobox, type RoadOption } from './RoadCombobox'

const INSTRUCTION_LABELS: Record<InstructionKind, string> = {
  close_road: 'Close a road',
  prioritize_segment: 'Prioritize a road',
  focus_area: 'Give an area extra attention',
  prioritize_facility: 'Prioritize access to a facility',
  plow_unavailable: 'Mark a snowplow unavailable',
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
    <Section title="Special instructions" aside={instructions.length || undefined}>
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
          <button type="submit" disabled={!target.trim()} className="h-8 rounded-md bg-navy px-3 text-sm font-medium text-white disabled:opacity-40">
            Add
          </button>
        </div>
      </form>
      {pickRoad ? (
        <p className="mt-2 text-xs text-slate">
          {roadSource === 'city'
            ? `${roads.length.toLocaleString()} streets from City of Mississauga open data.`
            : roadSource === 'osm'
              ? 'City street list unavailable. Showing roads from OpenStreetMap.'
              : 'Loading City street list. You can also load roads from the map.'}
        </p>
      ) : null}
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
                className="rounded p-0.5 text-steel hover:text-navy"
                aria-label="Remove instruction"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 text-xs text-slate">During a run, a change here replans from the current minute and keeps finished work.</p>
    </Section>
  )
}
