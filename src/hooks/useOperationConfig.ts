import { useReducer } from 'react'
import { setWeight } from '../algorithms/priority/weights'
import { createDefaultConfig, makePlow, MAX_PLOWS, MIN_PLOWS } from '../data/defaults'
import type { Depot } from '../types/fleet'
import type { LngLat } from '../types/geo'
import type { OperationConfig, SpecialInstruction } from '../types/operation'
import type { PriorityCriterion, PriorityWeights } from '../types/priority'
import type { SimulatedWeather } from '../types/weather'

export type ConfigAction =
  | { type: 'set_service_area'; serviceAreaId: string }
  | { type: 'set_plow_count'; count: number }
  | { type: 'toggle_plow'; plowId: string }
  | { type: 'assign_plow_depot'; plowId: string; depotId: string }
  | { type: 'add_depot'; position: LngLat }
  | { type: 'remove_depot'; depotId: string }
  | { type: 'set_weight'; criterion: PriorityCriterion; value: number }
  | { type: 'reset_weights'; weights: PriorityWeights }
  | { type: 'set_weather_influence'; value: number }
  | { type: 'add_instruction'; instruction: Omit<SpecialInstruction, 'id' | 'createdAt'> }
  | { type: 'remove_instruction'; id: string }
  | { type: 'set_simulated_weather'; patch: Partial<SimulatedWeather> }

let idCounter = 0
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`

export function configReducer(state: OperationConfig, action: ConfigAction): OperationConfig {
  switch (action.type) {
    case 'set_service_area':
      return state.serviceAreaId === action.serviceAreaId ? state : createDefaultConfig(action.serviceAreaId)

    case 'set_plow_count': {
      const count = Math.min(MAX_PLOWS, Math.max(MIN_PLOWS, Math.round(action.count)))
      const depotId = state.depots[0]?.id ?? ''
      const plows = Array.from({ length: count }, (_, i) => state.plows[i] ?? makePlow(i, depotId))
      return { ...state, plows }
    }

    case 'toggle_plow':
      return { ...state, plows: state.plows.map((p) => (p.id === action.plowId ? { ...p, available: !p.available } : p)) }

    case 'assign_plow_depot':
      return { ...state, plows: state.plows.map((p) => (p.id === action.plowId ? { ...p, depotId: action.depotId } : p)) }

    case 'add_depot': {
      const placed = state.depots.filter((d) => !d.isSample).length
      const depot: Depot = { id: nextId('depot'), name: `Depot ${placed + 1}`, position: action.position, isSample: false }
      // The first real depot replaces the sample placeholder.
      const kept = state.depots.filter((d) => !d.isSample)
      const depots = [...kept, depot]
      const valid = new Set(depots.map((d) => d.id))
      const plows = state.plows.map((p) => (valid.has(p.depotId) ? p : { ...p, depotId: depot.id }))
      return { ...state, depots, plows }
    }

    case 'remove_depot': {
      if (state.depots.length <= 1) return state
      const depots = state.depots.filter((d) => d.id !== action.depotId)
      const fallback = depots[0].id
      const plows = state.plows.map((p) => (p.depotId === action.depotId ? { ...p, depotId: fallback } : p))
      return { ...state, depots, plows }
    }

    case 'set_weight':
      return { ...state, weights: setWeight(state.weights, action.criterion, action.value) }

    case 'reset_weights':
      return { ...state, weights: { ...action.weights } }

    case 'set_weather_influence':
      return { ...state, weatherInfluence: action.value }

    case 'add_instruction':
      return {
        ...state,
        instructions: [...state.instructions, { ...action.instruction, id: nextId('instr'), createdAt: new Date().toISOString() }],
      }

    case 'remove_instruction':
      return { ...state, instructions: state.instructions.filter((i) => i.id !== action.id) }

    case 'set_simulated_weather':
      return { ...state, simulatedWeather: { ...state.simulatedWeather, ...action.patch } }
  }
}

export function useOperationConfig() {
  return useReducer(configReducer, undefined, () => createDefaultConfig())
}

