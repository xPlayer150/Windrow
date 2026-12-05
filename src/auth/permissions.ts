import type { Role } from './types'

/**
 * What each role may do in the interface. The database enforces the parts that touch
 * stored data (profiles, roles, organizations) with row level security; these checks
 * shape the interface and are not a security boundary on their own.
 */
export type Permission =
  | 'view_operations' // map, plan, analytics, fleet status
  | 'run_simulation' // start, pause, reset, speed
  | 'export_maps'
  | 'edit_setup' // fleet size, depots, weights, weather, special instructions
  | 'manage_incidents' // mid-run incidents and plow availability
  | 'manage_team' // invite code, member roles

const GRANTS: Record<Role, readonly Permission[]> = {
  admin: ['view_operations', 'run_simulation', 'export_maps', 'edit_setup', 'manage_incidents', 'manage_team'],
  coordinator: ['view_operations', 'run_simulation', 'export_maps', 'edit_setup', 'manage_incidents'],
  viewer: ['view_operations', 'run_simulation', 'export_maps'],
}

export const can = (role: Role | null | undefined, permission: Permission): boolean => !!role && GRANTS[role].includes(permission)

export const ROLES: readonly Role[] = ['admin', 'coordinator', 'viewer']

export const ROLE_LABEL: Record<Role, string> = { admin: 'Administrator', coordinator: 'Coordinator', viewer: 'Viewer' }

export const ROLE_SUMMARY: Record<Role, string> = {
  admin: 'Everything a coordinator can do, plus managing the team and roles.',
  coordinator: 'Sets up operations, runs simulations and handles incidents.',
  viewer: 'Watches the map, plan, simulation and analytics. Cannot change the setup.',
}
