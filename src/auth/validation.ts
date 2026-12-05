import type { ProfileUpdate, Registration } from './types'

export type FieldErrors<K extends string> = Partial<Record<K, string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function emailError(email: string): string | undefined {
  if (!email.trim()) return 'Enter your email address.'
  if (!EMAIL.test(email.trim())) return 'Enter a valid email address, like name@city.ca.'
  return undefined
}

export const MIN_PASSWORD = 8

export function newPasswordError(password: string): string | undefined {
  if (!password) return 'Enter a password.'
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use at least one letter and one number.'
  return undefined
}

export function validateLogin(v: { email: string; password: string }): FieldErrors<'email' | 'password'> {
  const out: FieldErrors<'email' | 'password'> = {}
  const e = emailError(v.email)
  if (e) out.email = e
  if (!v.password) out.password = 'Enter your password.'
  return out
}

export type RegistrationField = 'fullName' | 'email' | 'password' | 'confirm' | 'organizationName' | 'inviteCode' | 'jobTitle'

export function validateRegistration(v: Registration & { confirm: string; joining: boolean }): FieldErrors<RegistrationField> {
  const out: FieldErrors<RegistrationField> = {}
  if (v.fullName.trim().length < 2) out.fullName = 'Enter your full name.'
  const e = emailError(v.email)
  if (e) out.email = e
  const p = newPasswordError(v.password)
  if (p) out.password = p
  if (!p && v.confirm !== v.password) out.confirm = 'Passwords do not match.'
  if (v.joining) {
    if (!/^[A-Z0-9]{4}-?[A-Z0-9]{4}$/i.test(v.inviteCode?.trim() ?? '')) out.inviteCode = 'Enter the 8-character invite code from your administrator.'
  } else if ((v.organizationName?.trim().length ?? 0) < 2) out.organizationName = 'Enter your organization or municipality.'
  if (v.jobTitle.length > 80) out.jobTitle = 'Keep the job title under 80 characters.'
  return out
}

export function validateProfile(v: Required<Pick<ProfileUpdate, 'fullName' | 'jobTitle'>>): FieldErrors<'fullName' | 'jobTitle'> {
  const out: FieldErrors<'fullName' | 'jobTitle'> = {}
  if (v.fullName.trim().length < 2) out.fullName = 'Enter your full name.'
  if (v.jobTitle.length > 80) out.jobTitle = 'Keep the job title under 80 characters.'
  return out
}

export const hasErrors = (e: object) => Object.keys(e).length > 0

/** "Aaron Smith" to "AS". */
export function initials(name: string, email = ''): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return email.slice(0, 2).toUpperCase() || '?'
}
