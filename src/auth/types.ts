export type Role = 'admin' | 'coordinator' | 'viewer'

export interface Organization {
  id: string
  name: string
  /** Shared by an admin so colleagues can join this organization at sign-up. Admins only. */
  inviteCode?: string
}

export interface Profile {
  id: string
  email: string
  fullName: string
  jobTitle: string
  /** Small image as a data URL, or null to show initials. */
  avatarUrl: string | null
  role: Role
  organization: Organization
  /** ISO date the account was created. */
  createdAt: string
}

export interface Credentials {
  email: string
  password: string
}

export interface Registration extends Credentials {
  fullName: string
  jobTitle: string
  /** Create a new organization with this name (the user becomes its admin)... */
  organizationName?: string
  /** ...or join an existing one with its invite code (the user starts as a viewer). */
  inviteCode?: string
}

export interface ProfileUpdate {
  fullName?: string
  jobTitle?: string
  avatarUrl?: string | null
}

export type AuthMode = 'supabase' | 'demo'

/** Result of a sign-up: either signed in now, or waiting for the user to confirm their email. */
export type SignUpResult = { status: 'signed_in' } | { status: 'confirm_email'; email: string }

/** Plain-language error the UI can show as is. */
export class AuthError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}
